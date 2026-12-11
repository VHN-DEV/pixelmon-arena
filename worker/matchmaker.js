// Máy chủ đấu xếp hạng: một Durable Object chung cho cả game. Giữ điểm rank của từng tài khoản Google (SQLite),
// ghép người chờ theo điểm, hết hạn chờ thì cho đấu bot, và làm trọng tài theo luật trong ranked-referee.js.
// Trận đấu vẫn diễn ra trong phòng PvpRoom (worker/index.js) với mã phòng là mã trận ở đây.
import { DurableObject } from 'cloudflare:workers';
import { verifyFirebaseToken, findGoogleSigningKey } from './firebase-auth.js';
import {
  pairQueuedPlayers, decideMatchOutcome, findDeadlineAfterReport, resolveDispute, carryIntoSeason, MAX_MATCH_MS, MAX_RANKED_REMATCHES, REMATCH_WINDOW_MS,
} from './ranked-referee.js';
import {
  START_POINTS, findTierIndex, calculatePointChange, applyPointChange, findSeason, findSeasonEnd,
} from '../src/features/pvp/ranked-rules.js';

// Không phải bí mật: mã dự án Firebase cũng nằm trong bản build của game
const FIREBASE_PROJECT_ID = 'pixelmon-arena';
const QUEUE_CHECK_MS = 2000;          // còn người chờ thì cứ chừng này xét ghép lại một lần
const MAX_MESSAGE_LENGTH = 8192;      // tin dài nhất là lời đăng nhập kèm token khoảng 1 KB
const MATCH_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MATCH_ID_LENGTH = 16;           // cũng là mã phòng đấu: dài để không ai đoán được mà vào phòng
const MAX_BUILD_LENGTH = 200;         // mã bản game là đường dẫn file build, cỡ 30 ký tự; cắt bớt cho attachment nhỏ
// Mã đóng kết nối; ranked-session.js đổi ra lời giải thích cho người chơi
const CLOSE_SIGN_IN_FAILED = 4401;
// Báo cáo kết quả lưu trong bảng matches (cột số nguyên): thua 0, thắng 1, hoà / trận không đánh xong 2
const REPORT_CODES = { loss: 0, win: 1, draw: 2 };
const REPORTS_BY_CODE = ['loss', 'win', 'draw'];

// Kết quả máy người chơi gửi: { result: 'win' | 'loss' | 'draw' }; bản game cũ gửi { won: true / false }
function readReport(message) {
  if (Object.hasOwn(REPORT_CODES, message.result)) return message.result;
  if (typeof message.won === 'boolean') return message.won ? 'win' : 'loss';
  return null;
}

function sendJson(socket, message) {
  try {
    socket.send(JSON.stringify(message));
  } catch (error) {
    // máy kia vừa ngắt: điểm vẫn đã lưu, lần sau vào Ranked sẽ thấy
    console.warn('Ranked: could not send to a closed socket.', error);
  }
}

// Phần gửi về game: điểm, bậc cao nhất trong mùa, mùa và lúc kết thúc, mùa trước và rank cuối mùa đó (0 nếu chưa có).
// Chuỗi thắng và uy tín chỉ máy chủ dùng.
function describeRank(record) {
  const { points, bestTier, season, lastSeason, lastTier } = record;
  return { points, bestTier, season, seasonEnd: findSeasonEnd(season), lastSeason, lastTier };
}

function createMatchId() {
  const values = crypto.getRandomValues(new Uint32Array(MATCH_ID_LENGTH));
  return Array.from(values, (value) => MATCH_ID_ALPHABET[value % MATCH_ID_ALPHABET.length]).join('');
}

function parseMessage(text) {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE_LENGTH) return null;
  try {
    const message = JSON.parse(text);
    return message !== null && typeof message === 'object' ? message : null;
  } catch (error) {
    console.warn('Ranked: ignored a message that is not JSON.', error);
    return null;
  }
}

export class Matchmaker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // players: điểm, bậc cao nhất đạt được trong mùa (game phát thưởng mốc theo bậc này), số trận thắng liên tiếp, và các cột
    // thêm sau lần chạy đầu: số trận với người, số lần tranh chấp không được xử thắng (ranked-referee.js), mùa của điểm đang lưu,
    // mùa trước đó người này có đánh và rank lúc mùa đó kết thúc (game phát thưởng cuối mùa theo rank này).
    // matches: chỉ trận chưa chốt, chốt xong thì xoá. host_report / guest_report: REPORT_CODES, NULL chưa báo.
    // deadline: lúc phải xét lại trận này. pair_matches: các trận đã chốt giữa hai tài khoản trong REMATCH_WINDOW_MS.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players (uid TEXT PRIMARY KEY, points INTEGER NOT NULL, best_tier INTEGER NOT NULL, streak INTEGER NOT NULL)`);
    const playerColumns = this.sql.exec('PRAGMA table_info(players)').toArray().map((column) => column.name);
    // người chơi có từ trước khi thêm cột season thuộc mùa hiện tại, để không bị xoá điểm ngay lúc cập nhật máy chủ
    const addedColumns = { played: 0, disputes: 0, season: findSeason(Date.now()), last_season: 0, last_tier: 0 };
    for (const [column, value] of Object.entries(addedColumns)) {
      if (!playerColumns.includes(column)) this.sql.exec(`ALTER TABLE players ADD COLUMN ${column} INTEGER NOT NULL DEFAULT ${value}`);
    }
    this.sql.exec('CREATE TABLE IF NOT EXISTS pair_matches (pair TEXT NOT NULL, settled_at INTEGER NOT NULL)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, host_uid TEXT NOT NULL, guest_uid TEXT, is_bot INTEGER NOT NULL,
      host_report INTEGER, guest_report INTEGER, created_at INTEGER NOT NULL, deadline INTEGER NOT NULL)`);
  }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    // Hibernation API: người đang trong trận giữ kết nối để báo kết quả mà không tốn thời gian chạy của máy chủ.
    // Trạng thái từng kết nối nằm trong attachment để còn nguyên sau khi Durable Object ngủ dậy.
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid: null, points: 0, queuedAt: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, text) {
    const message = parseMessage(text);
    if (!message) return;
    const state = socket.deserializeAttachment();
    if (!state.uid) {
      // tin đầu tiên phải là đăng nhập
      if (message.t === 'auth') await this.signIn(socket, message.token);
      else socket.close(CLOSE_SIGN_IN_FAILED, 'Sign in first');
      return;
    }
    if (message.t === 'queue' && !state.queuedAt) {
      // bản game cũ không gửi build: các máy cũ vẫn ghép được với nhau
      const build = typeof message.build === 'string' ? message.build.slice(0, MAX_BUILD_LENGTH) : '';
      socket.serializeAttachment({ ...state, points: this.readPlayer(state.uid).points, queuedAt: Date.now(), build });
      this.matchQueuedPlayers();
    } else if (message.t === 'cancel') {
      socket.serializeAttachment({ ...state, queuedAt: 0 });
    } else if (message.t === 'result' && typeof message.match === 'string' && readReport(message)) {
      this.recordReport(state.uid, message.match, readReport(message));
    }
    this.scheduleAlarm();
  }

  webSocketClose(socket) {
    this.disconnect(socket);
  }

  webSocketError(socket) {
    this.disconnect(socket);
  }

  // Ngắt kết nối là rời hàng chờ (queuedPlayers bỏ qua kết nối không còn mở). Trận đang dở vẫn được chốt theo hạn.
  disconnect(socket) {
    try {
      socket.close(1000, 'Left ranked');
    } catch (error) {
      console.warn('Ranked: socket was already closed.', error);
    }
    this.scheduleAlarm();
  }

  async alarm() {
    this.matchQueuedPlayers();
    this.settleDueMatches();
    this.scheduleAlarm();
  }

  async signIn(socket, token) {
    let uid;
    try {
      uid = await verifyFirebaseToken(token, { projectId: FIREBASE_PROJECT_ID, findKey: findGoogleSigningKey });
    } catch (error) {
      console.warn('Ranked: rejected a sign-in token.', error.message);
      socket.close(CLOSE_SIGN_IN_FAILED, 'Sign-in failed');
      return;
    }
    socket.serializeAttachment({ uid, points: 0, queuedAt: 0 });
    sendJson(socket, { t: 'rank', ...describeRank(this.readPlayer(uid)) });
  }

  // Điểm của mùa hiện tại: người chưa đánh trận nào trong mùa này bắt đầu lại từ đầu (không cần dọn bảng lúc sang mùa)
  readPlayer(uid) {
    const season = findSeason(Date.now());
    const row = this.sql.exec(`SELECT points, best_tier, streak, played, disputes, season, last_season, last_tier
      FROM players WHERE uid = ?`, uid).toArray()[0];
    if (!row) return { points: START_POINTS, bestTier: findTierIndex(START_POINTS), streak: 0, played: 0, disputes: 0, season, lastSeason: 0, lastTier: 0 };
    const record = {
      points: row.points, bestTier: row.best_tier, streak: row.streak, played: row.played, disputes: row.disputes,
      season: row.season, lastSeason: row.last_season, lastTier: row.last_tier,
    };
    return carryIntoSeason(record, season);
  }

  writePlayer(uid, { points, streak, played, disputes }) {
    const current = this.readPlayer(uid);
    const record = { ...current, points, streak, played, disputes, bestTier: Math.max(current.bestTier, findTierIndex(points)) };
    this.sql.exec(`INSERT INTO players (uid, points, best_tier, streak, played, disputes, season, last_season, last_tier)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET points = excluded.points, best_tier = excluded.best_tier, streak = excluded.streak,
        played = excluded.played, disputes = excluded.disputes, season = excluded.season,
        last_season = excluded.last_season, last_tier = excluded.last_tier`,
    uid, record.points, record.bestTier, record.streak, record.played, record.disputes, record.season, record.lastSeason, record.lastTier);
    return describeRank(record);
  }

  queuedPlayers() {
    return this.ctx.getWebSockets()
      .filter((socket) => socket.readyState === WebSocket.OPEN)
      .map((socket) => ({ socket, ...socket.deserializeAttachment() }))
      .filter((entry) => entry.uid && entry.queuedAt);
  }

  matchQueuedPlayers() {
    const now = Date.now();
    const { pairs, bots } = pairQueuedPlayers(this.queuedPlayers(), now);
    for (const [host, guest] of pairs) {
      const id = this.createMatch(host, guest.uid, now);
      sendJson(host.socket, { t: 'match', match: id, role: 'host' });
      sendJson(guest.socket, { t: 'match', match: id, role: 'guest' });
    }
    for (const player of bots) sendJson(player.socket, { t: 'bot', match: this.createMatch(player, null, now) });
  }

  // Tạo trận và đưa người chơi ra khỏi hàng chờ. guestUid null là đấu bot.
  createMatch(host, guestUid, now) {
    const id = createMatchId();
    this.sql.exec(`INSERT INTO matches (id, host_uid, guest_uid, is_bot, host_report, guest_report, created_at, deadline)
      VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`, id, host.uid, guestUid, guestUid ? 0 : 1, now, now + MAX_MATCH_MS);
    for (const entry of this.queuedPlayers()) {
      if (entry.uid === host.uid || entry.uid === guestUid) entry.socket.serializeAttachment({ uid: entry.uid, points: entry.points, queuedAt: 0 });
    }
    return id;
  }

  readMatch(row) {
    const readStoredReport = (code) => (code === null ? null : REPORTS_BY_CODE[code] || null);
    return {
      id: row.id, hostUid: row.host_uid, guestUid: row.guest_uid, isBot: row.is_bot === 1,
      hostReport: readStoredReport(row.host_report), guestReport: readStoredReport(row.guest_report), createdAt: row.created_at, deadline: row.deadline,
    };
  }

  // Mỗi người chỉ báo một lần cho trận của chính mình. report: 'win' | 'loss' | 'draw'
  recordReport(uid, matchId, report) {
    const row = this.sql.exec('SELECT * FROM matches WHERE id = ?', matchId).toArray()[0];
    if (!row) return;
    const match = this.readMatch(row);
    const column = uid === match.hostUid && match.hostReport === null ? 'host_report'
      : uid === match.guestUid && match.guestReport === null ? 'guest_report' : null;
    if (!column) return;
    const deadline = findDeadlineAfterReport(match, Date.now());
    this.sql.exec(`UPDATE matches SET ${column} = ?, deadline = ? WHERE id = ?`, REPORT_CODES[report], deadline, matchId);
    this.settleDueMatches();
  }

  settleDueMatches() {
    const now = Date.now();
    for (const row of this.sql.exec('SELECT * FROM matches').toArray()) {
      const match = this.readMatch(row);
      const outcome = decideMatchOutcome(match, now);
      if (outcome) this.settleMatch(match, outcome);
    }
  }

  settleMatch(match, outcome) {
    this.sql.exec('DELETE FROM matches WHERE id = ?', match.id);
    if (match.isBot) {
      this.settlePlayer(match.hostUid, match.id, outcome === 'void' ? null : outcome === 'host', { isBot: true });
      return;
    }
    const winner = outcome === 'dispute' ? resolveDispute(this.readPlayer(match.hostUid), this.readPlayer(match.guestUid)) : outcome;
    const isRanked = this.countRecentRematches(match.hostUid, match.guestUid) < MAX_RANKED_REMATCHES;
    for (const side of ['host', 'guest']) {
      const hasWon = winner === 'void' || !isRanked ? null : winner === side;
      // tranh chấp tính cho bên không được xử thắng (cả hai bên nếu không xử được)
      const isDisputed = outcome === 'dispute' && winner !== side;
      this.settlePlayer(side === 'host' ? match.hostUid : match.guestUid, match.id, hasWon, { isDisputed });
    }
  }

  // Số trận hai tài khoản này đã chốt với nhau trong REMATCH_WINDOW_MS (chưa tính trận đang chốt), rồi ghi thêm trận này
  countRecentRematches(hostUid, guestUid) {
    const now = Date.now(), pair = [hostUid, guestUid].sort().join('|');
    this.sql.exec('DELETE FROM pair_matches WHERE settled_at < ?', now - REMATCH_WINDOW_MS);
    const count = this.sql.exec('SELECT COUNT(*) AS count FROM pair_matches WHERE pair = ?', pair).toArray()[0].count;
    this.sql.exec('INSERT INTO pair_matches (pair, settled_at) VALUES (?, ?)', pair, now);
    return count;
  }

  // Cộng / trừ điểm và nối / ngắt chuỗi thắng của một người. hasWon null: trận không tính điểm.
  // Trận bot không đụng tới chuỗi thắng và số trận: máy chủ không kiểm chứng được kết quả.
  settlePlayer(uid, matchId, hasWon, { isBot = false, isDisputed = false } = {}) {
    const player = this.readPlayer(uid);
    const change = hasWon === null ? 0 : calculatePointChange(player.points, player.streak, hasWon, isBot);
    const streak = hasWon === null || isBot ? player.streak : hasWon ? player.streak + 1 : 0;
    const record = {
      points: applyPointChange(player.points, change), streak,
      played: isBot ? player.played : player.played + 1,
      disputes: player.disputes + (isDisputed ? 1 : 0),
    };
    this.notifyPlayer(uid, { match: matchId, change, ...this.writePlayer(uid, record) });
  }

  // Báo điểm mới cho mọi kết nối của tài khoản đó (thường chỉ một)
  notifyPlayer(uid, rank) {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.deserializeAttachment().uid === uid) sendJson(socket, { t: 'rank', ...rank });
    }
  }

  // Còn người chờ thì xét lại sau QUEUE_CHECK_MS; không thì thức dậy đúng hạn chốt gần nhất của các trận còn mở
  scheduleAlarm() {
    const hasQueue = this.queuedPlayers().length > 0;
    const nextDeadline = this.sql.exec('SELECT MIN(deadline) AS next FROM matches').toArray()[0].next;
    const wakeAt = hasQueue ? Math.min(Date.now() + QUEUE_CHECK_MS, nextDeadline ?? Infinity) : nextDeadline;
    if (wakeAt === null || wakeAt === undefined) this.ctx.storage.deleteAlarm();
    else this.ctx.storage.setAlarm(wakeAt);
  }
}
