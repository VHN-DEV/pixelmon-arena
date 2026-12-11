// Đấu xếp hạng: kết nối máy chủ ghép trận (worker/matchmaker.js) bằng tài khoản Google, xếp hàng chờ, báo kết quả trận.
// Ghép được người thì trận diễn ra như đấu với bạn (pvp-session.js) trong phòng có mã là mã trận.
// Chờ lâu không có ai thì máy chủ cho đấu bot: game dựng một trainer máy ngang cấp mang tên như người chơi thật.
import { createServerUrl, BUILD_ID } from './pvp-session.js';
import { RANK_TIERS, FIRST_SEASON, findTierIndex, findSeason, findSeasonEnd, findSeasonNumber } from './ranked-rules.js';

const RESULT_WAIT_MS = 10_000;     // chờ máy chủ chốt điểm (cần cả kết quả máy đối thủ) lâu nhất chừng này
const CLOSE_MESSAGES = {
  4401: PG.t('Could not confirm your Google sign-in. Check your connection, or sign out and in again, then retry.'),
};
const CONNECTION_LOST_MESSAGE = PG.t('Lost the connection to the ranked server. Check your connection and try again.');
// Tên cho bot, trông như tên người chơi tự đặt (tối đa 12 ký tự như ô nhập tên)
const BOT_PLAYER_NAMES = [
  'Minh', 'Linh', 'Alex', 'Kai', 'Mia', 'Leo', 'Yuki', 'Sam', 'Nova', 'Ryu', 'Ava', 'Tuan',
  'Hana', 'Max', 'Zoe', 'Bao', 'Ken', 'Luna', 'Duc', 'Ivy', 'Quang', 'Theo', 'Nina', 'Huy',
];

const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

// Tên bậc hiện trên màn hình: ranked-rules.js dùng chung với máy chủ nên không dịch được ở đó.
// Tên loại bóng giữ tiếng Anh (tên vật phẩm), riêng Beginner là chữ thường nên được dịch.
function translateTierName(tier) {
  const ball = tier.ballName === 'Beginner' ? PG.t('Beginner') : tier.ballName;
  return tier.level ? PG.t('{ball} Rank {level}', { ball, level: tier.level }) : PG.t('{ball} Rank', { ball });
}

// Điểm máy chủ gửi về: { points, bestTier, change, match? }
// season, seasonEnd: mùa của điểm này và lúc mùa kết thúc (thiếu thì theo đồng hồ máy này).
// lastSeason, lastTier: mùa trước người này có đánh và rank lúc mùa đó kết thúc; lastSeason 0 là chưa có.
function readRank(message) {
  const readTier = (value) => (Number.isInteger(value) ? Math.max(0, Math.min(RANK_TIERS.length - 1, value)) : 0);
  const points = Number.isInteger(message.points) && message.points >= 0 ? message.points : 0;
  const season = Number.isInteger(message.season) && message.season >= FIRST_SEASON ? message.season : findSeason(Date.now());
  const hasLastSeason = Number.isInteger(message.lastSeason) && message.lastSeason >= FIRST_SEASON && message.lastSeason < season;
  return {
    points, bestTier: readTier(message.bestTier), season, seasonEnd: findSeasonEnd(season),
    lastSeason: hasLastSeason ? message.lastSeason : 0, lastTier: hasLastSeason ? readTier(message.lastTier) : 0,
    change: Number.isInteger(message.change) ? message.change : 0, match: typeof message.match === 'string' ? message.match : null,
  };
}

// Một lần vào Ranked. Giao diện gắn onMatch({ match, role }), onBot({ match }), onClosed(message).
class RankedSession {
  constructor() {
    this.socket = null;
    this.rank = null;
    this.pendingOpen = null;            // { resolve, reject } trong lúc đăng nhập
    this.resultWaiters = new Map();     // mã trận -> hàm nhận điểm mới
    this.isClosed = false;
    this.onMatch = () => {};
    this.onBot = () => {};
    this.onClosed = () => {};
  }

  isOpen() {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN && this.rank !== null;
  }

  // Kết nối và đăng nhập; trả về điểm hiện tại { points, bestTier }
  async open() {
    let token;
    try {
      token = await PG.CloudSave.getIdToken();
    } catch (error) {
      console.warn('Ranked: could not get a Google sign-in token.', error);
      throw new Error(CLOSE_MESSAGES[4401]);
    }
    this.isClosed = false;
    this.rank = null;
    const socket = new WebSocket(createServerUrl('/ranked'));
    this.socket = socket;
    socket.onopen = () => socket.send(JSON.stringify({ t: 'auth', token }));
    socket.onmessage = (event) => this.handleMessage(event.data);
    socket.onclose = (event) => this.handleClose(socket, event);
    return new Promise((resolve, reject) => { this.pendingOpen = { resolve, reject }; });
  }

  // kèm mã bản game để máy chủ chỉ ghép với người cùng bản
  queue() { this.send({ t: 'queue', build: BUILD_ID }); }
  cancel() { this.send({ t: 'cancel' }); }

  send(message) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  // Báo kết quả trận của mình; trả về điểm mới, hoặc null nếu máy chủ chưa chốt kịp (đối thủ chưa báo, mất mạng).
  // Kết nối đã mất giữa trận thì kết nối lại để báo.
  // result: 'win', 'loss', hoặc 'draw' (hoà, hay trận không đánh xong: lệch nhau giữa hai máy, đối thủ không vào phòng).
  async reportResult(match, result) {
    if (!this.isOpen()) {
      try {
        await this.open();
      } catch (error) {
        console.warn('Ranked: could not reconnect to report the result.', error);
        return null;
      }
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.finishWaiting(match, null), RESULT_WAIT_MS);
      this.resultWaiters.set(match, (rank) => { clearTimeout(timer); resolve(rank); });
      this.send({ t: 'result', match, result });
    });
  }

  finishWaiting(match, rank) {
    const resolve = this.resultWaiters.get(match);
    if (!resolve) return;
    this.resultWaiters.delete(match);
    resolve(rank);
  }

  close() {
    this.isClosed = true;
    for (const match of [...this.resultWaiters.keys()]) this.finishWaiting(match, null);
    if (this.socket) this.socket.close(1000, 'Left ranked');
  }

  handleMessage(text) {
    let message;
    try {
      message = JSON.parse(text);
    } catch (error) {
      console.warn('Ranked: ignored a message that is not JSON.', error);
      return;
    }
    if (message === null || typeof message !== 'object') return;
    if (message.t === 'rank') {
      this.rank = readRank(message);
      if (this.pendingOpen) { this.pendingOpen.resolve(this.rank); this.pendingOpen = null; }
      if (this.rank.match) this.finishWaiting(this.rank.match, this.rank);
    } else if (typeof message.match !== 'string') {
      return;
    } else if (message.t === 'match' && (message.role === 'host' || message.role === 'guest')) {
      this.onMatch({ match: message.match, role: message.role });
    } else if (message.t === 'bot') {
      this.onBot({ match: message.match });
    }
  }

  handleClose(socket, event) {
    if (socket !== this.socket) return;   // kết nối cũ đã được thay bằng kết nối mới
    const message = CLOSE_MESSAGES[event.code] || CONNECTION_LOST_MESSAGE;
    if (this.pendingOpen) { this.pendingOpen.reject(new Error(message)); this.pendingOpen = null; return; }
    for (const match of [...this.resultWaiters.keys()]) this.finishWaiting(match, null);
    if (!this.isClosed) this.onClosed(message);
  }
}

PG.Ranked = {
  tiers: RANK_TIERS.map((tier) => ({ ...tier, name: translateTierName(tier) })),
  findTierIndex,
  firstSeason: FIRST_SEASON,
  findSeasonNumber,

  // Cần mạng và tài khoản Google: điểm rank gắn với tài khoản, lưu trên máy chủ
  isAvailable() { return navigator.onLine && Boolean(PG.CloudSave.user); },

  connect() { return new RankedSession(); },

  // Đối thủ bot: trainer máy ngang cấp đội mình như trận nhanh, nhưng mang tên như người chơi thật
  createBotOpponent(team, playerTrainerKey) {
    return { ...PG.QuickMatch.createOpponent(team, playerTrainerKey), name: pickRandom(BOT_PLAYER_NAMES) };
  },
};
