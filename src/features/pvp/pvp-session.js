// Đấu với bạn qua mã phòng. Máy chủ (worker/index.js) chỉ chuyển tin giữa hai máy trong phòng; mỗi máy tự mô phỏng
// cả trận (lockstep): cùng seed, cùng hai đội và cùng lệnh từng bước thì hai máy ra cùng một trận.
// Chủ phòng là bên 'player' của trận, khách là bên 'enemy'; mỗi máy chỉ đổi góc nhìn (Battle.localSide).
import { isNativeApp } from '../../platform/native-app.js';
import { sanitizeProfile, sanitizeCommand, sanitizeBattleMon, sanitizeOrder } from './pvp-rules.js';
import { collectFormUnlocks } from '../pokemon/form-unlocks.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // bỏ I, O, 0, 1 cho khỏi đọc nhầm
const ROOM_CODE_LENGTH = 6;
// Bản cài Android, bản đủ trên GitHub Pages (chỉ có file tĩnh) và Vite lúc chạy thử (npm run dev) đều không có Worker:
// gọi thẳng máy chủ đã deploy trên Cloudflare
const DEPLOYED_SERVER_HOST = 'pixelmon.vhnam.workers.dev';
const USES_DEPLOYED_SERVER = isNativeApp || import.meta.env.DEV || location.hostname.endsWith('.github.io');
// Lệnh bấm ở bước n được dùng ở bước n + INPUT_DELAY_STEPS (100 ms) để kịp tới máy bên kia trước khi cần
const INPUT_DELAY_STEPS = 6;
const CHECKSUM_EVERY_STEPS = 60;     // mỗi giây so trạng thái hai máy một lần để phát hiện trận lệch nhau
const MAX_STEPS_AHEAD = 600;         // lệnh báo trước quá xa là bất thường: bỏ qua
const WAITING_NOTICE_MS = 400;       // chờ lệnh đối thủ lâu hơn chừng này thì báo cho người chơi
// Rớt mạng sau khi đã có đội của nhau: thử vào lại phòng mỗi RECONNECT_RETRY_MS, quá RECONNECT_GIVE_UP_MS thì bỏ trận.
// Máy chủ giữ chỗ lâu hơn một chút (RECONNECT_GRACE_MS trong worker/index.js).
const RECONNECT_RETRY_MS = 1500;
const RECONNECT_GIVE_UP_MS = 20_000;
const CLOSE_REJOIN_EXPIRED = 4010;   // khớp với worker/index.js: hết giờ giữ chỗ hoặc sai khoá
const COMMAND_HISTORY_STEPS = 120;   // lệnh đã gửi giữ lại 2 giây, để gửi lại phần máy kia lỡ mất lúc rớt mạng
const ROOM_KEY_BYTES = 12;           // khoá riêng của mỗi người trong phòng: chỉ chính người đó vào lại được chỗ của mình
const JOIN_MESSAGE = '{"t":"join"}'; // khớp với worker/index.js
const CLOSE_MESSAGES = {
  4001: PG.t('This room already has two players.'),
  4004: PG.t('No room with this code. Check the code with your friend.'),
  4009: PG.t('That code is taken. Create the room again.'),
};
// Hai máy phải chạy cùng một bản game thì mô phỏng mới khớp. Tên file bản build có mã hash nên đổi theo mỗi lần sửa code.
export const BUILD_ID = new URL(import.meta.url).pathname;
const EMPTY_COMMAND = Object.freeze({ x: 0, y: 0, held: [false, false, false, false], taps: [] });

function createTables() {
  return {
    species: PG.SPECIES, moves: PG.MOVES, items: PG.ITEMS, maxMoves: PG.CONFIG.MAX_MOVES, natures: PG.NATURES,
    statKeys: PG.STAT_KEYS, maxIv: PG.MAX_IV, partySize: PG.CONFIG.PARTY_SIZE, trainerKeys: PG.TRAINERS.map((trainer) => trainer.key),
  };
}

// Dấu vân tay trạng thái trận (FNV-1a). Số đổi ra chữ giống nhau trên mọi trình duyệt nên hai máy khớp thì dấu khớp.
function calculateChecksum(battle) {
  const values = [battle.time, battle.state];
  for (const fighter of [battle.player, battle.enemy]) {
    values.push(fighter.mon.species, fighter.mon.hp, fighter.x, fighter.y, fighter.vx, fighter.vy, fighter.cd, fighter.meter);
  }
  for (const mon of [...battle.party, ...battle.enemies]) values.push(mon.hp);
  values.push(battle.projectiles.length, battle.strikes.length, battle.hazards.length);
  const text = values.join('|');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Địa chỉ máy chủ phòng đấu: website đã build (kể cả wrangler dev) dùng chính nơi đang mở
export function createServerUrl(path) {
  if (USES_DEPLOYED_SERVER) return `wss://${DEPLOYED_SERVER_HOST}${path}`;
  const protocol = location.protocol === 'http:' ? 'ws:' : 'wss:';
  return `${protocol}//${location.host}${path}`;
}

// Lệnh của người cầm máy này khi đấu PvP (với bạn, hoặc xếp hạng kể cả với bot), cùng dạng với localControls trong battle-engine.js.
// Đổi Pokémon và bỏ chạy cần người chơi chọn / xác nhận trên máy này trước (giao diện gắn onSwitchRequest / onForfeitRequest),
// rồi mới thành lệnh switchTo / forfeit. Lệnh đi qua cùng bộ lọc với lệnh nhận từ máy kia.
class LocalPvpInput {
  constructor(partySize) {
    this.partySize = partySize;
    this.pendingSwitch = null;
    this.pendingTaps = [];
    this.onSwitchRequest = () => {};
    this.onForfeitRequest = () => {};
  }

  // Người chơi chọn con để đổi / xác nhận đầu hàng: thành lệnh ở lần đọc kế tiếp
  queueSwitch(index) { this.pendingSwitch = index; }
  queueForfeit() { this.pendingTaps.push('forfeit'); }

  read() {
    const raw = PG.Battle.localControls.read();
    if (raw.taps.includes('switch')) this.onSwitchRequest();
    if (raw.taps.includes('run')) this.onForfeitRequest();
    const command = sanitizeCommand({ ...raw, taps: [...raw.taps, ...this.pendingTaps], switchTo: this.pendingSwitch ?? raw.switchTo }, this.partySize);
    this.pendingTaps = [];
    this.pendingSwitch = null;
    return command;
  }

  discard() { PG.Battle.localControls.discard(); }
}

// Lệnh từng bước của cả hai bên. Battle.update hỏi prepareStep trước mỗi bước: chưa có lệnh đối thủ thì trận đứng chờ.
class LockstepMatch {
  constructor(connection, localSide, partySize) {
    this.connection = connection;
    this.localSide = localSide;
    this.remoteSide = localSide === 'player' ? 'enemy' : 'player';
    this.partySize = partySize;
    this.step = 0;
    this.sampledStep = -1;
    this.commands = { player: new Map(), enemy: new Map() };   // bước -> lệnh
    this.sent = new Map();   // bước -> lệnh của mình đã gửi, COMMAND_HISTORY_STEPS bước gần nhất
    this.current = { player: EMPTY_COMMAND, enemy: EMPTY_COMMAND };
    this.checksums = { local: new Map(), remote: new Map() };  // bước -> dấu vân tay
    this.waitingSince = 0;
    this.input = new LocalPvpInput(partySize);
    // engine của trận: đọc lệnh máy này, lọc lệnh máy kia, dấu vân tay trạng thái; mặc định là trận cũ, trận engine mới tự thay (useEngine)
    this.engine = {
      read: () => this.input.read(),
      sanitize: (command) => sanitizeCommand(command, partySize),
      checksum: calculateChecksum,
      empty: EMPTY_COMMAND,
    };
    this.onDesync = () => {};
    // Battle đọc lệnh của từng bên qua đây (cùng dạng với localControls trong battle-engine.js)
    this.controls = {
      player: { read: () => this.current.player, discard: () => {} },
      enemy: { read: () => this.current.enemy, discard: () => {} },
    };
  }

  // Trận engine mới (pb-battle.js) dùng lệnh và dấu vân tay của nó; gọi trước bước đầu tiên
  useEngine(engine) { this.engine = engine; }

  isWaiting() {
    return this.waitingSince > 0 && performance.now() - this.waitingSince > WAITING_NOTICE_MS;
  }

  prepareStep(battle) {
    // trận xong rồi thì không ai đọc lệnh nữa: chạy tiếp cho hết màn kết quả
    if (battle.state === 'over') return true;
    if (this.sampledStep !== this.step) {
      this.sampledStep = this.step;
      this.sendLocalCommand(this.step + INPUT_DELAY_STEPS);
    }
    const isEarly = this.step < INPUT_DELAY_STEPS;   // mấy bước đầu chưa ai kịp gửi lệnh
    const local = isEarly ? this.engine.empty : this.commands[this.localSide].get(this.step);
    const remote = isEarly ? this.engine.empty : this.commands[this.remoteSide].get(this.step);
    if (remote === undefined || local === undefined) {
      if (!this.waitingSince) this.waitingSince = performance.now();
      return false;
    }
    this.waitingSince = 0;
    this.current[this.localSide] = local;
    this.current[this.remoteSide] = isEarly ? remote : this.engine.sanitize(remote);
    this.commands[this.localSide].delete(this.step);
    this.commands[this.remoteSide].delete(this.step);
    return true;
  }

  finishStep(battle) {
    if (this.step % CHECKSUM_EVERY_STEPS === 0 && battle.state !== 'over') {
      const checksum = this.engine.checksum(battle);
      this.checksums.local.set(this.step, checksum);
      this.connection.send({ t: 'sum', s: this.step, h: checksum });
      this.compareChecksum(this.step);
    }
    this.step++;
  }

  sendLocalCommand(step) {
    const command = this.engine.read();
    this.commands[this.localSide].set(step, command);
    this.sent.set(step, command);
    this.sent.delete(step - COMMAND_HISTORY_STEPS);
    this.connection.send({ t: 'cmd', s: step, c: command });
  }

  // Sau khi một bên vào lại phòng: gửi lại các lệnh từ bước máy kia đang chờ (lệnh trùng thì máy kia bỏ qua)
  resendFrom(step) {
    for (const [sentStep, command] of this.sent) if (sentStep >= step) this.connection.send({ t: 'cmd', s: sentStep, c: command });
  }

  receiveCommand(message) {
    const step = message.s;
    if (!Number.isInteger(step) || step < this.step || step > this.step + MAX_STEPS_AHEAD) return;
    if (this.commands[this.remoteSide].has(step)) return;
    // lọc lúc dùng (prepareStep): lệnh có thể tới trước khi trận engine mới nạp xong và gọi useEngine
    this.commands[this.remoteSide].set(step, message.c ?? null);
  }

  receiveChecksum(message) {
    if (!Number.isInteger(message.s) || !Number.isInteger(message.h)) return;
    this.checksums.remote.set(message.s, message.h);
    this.compareChecksum(message.s);
  }

  compareChecksum(step) {
    const local = this.checksums.local.get(step), remote = this.checksums.remote.get(step);
    if (local === undefined || remote === undefined) return;
    this.checksums.local.delete(step);
    this.checksums.remote.delete(step);
    if (local !== remote) this.onDesync();
  }
}

// Một lần vào phòng. handlers: { onWaiting(), onPreview(teams, chooseOrder), onReady(setup), onError(message), onClosed(reason) }
// Có đội của nhau thì hai bên xem đội (onPreview) và mỗi bên gửi thứ tự ra sân của mình; có đủ hai thứ tự mới vào trận.
class PvpConnection {
  constructor({ code, role, profile, handlers }) {
    this.code = code;
    this.role = role;
    this.profile = profile;
    this.handlers = handlers;
    this.seed = null;
    this.peerProfile = null;
    this.prepared = null;    // hai đội đã qua bộ lọc, chờ thứ tự ra sân
    this.ownOrder = null;    // { order }: đã chọn / đã nhận thứ tự
    this.peerOrder = null;
    this.match = null;
    this.isClosed = false;
    this.key = Array.from(crypto.getRandomValues(new Uint8Array(ROOM_KEY_BYTES)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    this.reconnecting = false;   // đang thử vào lại phòng: giao diện báo "đang kết nối lại"
    this.reconnectUntil = 0;
    this.retryTimer = 0;
    this.openSocket(false);
  }

  // isRejoin: vào lại chỗ cũ sau khi rớt mạng: không xin ghép cặp nữa, chỉ báo máy kia gửi lại phần mình lỡ
  openSocket(isRejoin) {
    const socket = new WebSocket(createServerUrl(`/pvp/${this.code}?role=${this.role}&key=${this.key}${isRejoin ? '&rejoin=1' : ''}`));
    socket.onopen = () => {
      if (isRejoin) { this.reconnecting = false; this.sendResume(false); return; }
      socket.send(JOIN_MESSAGE);
      if (this.role === 'host') this.handlers.onWaiting();
    };
    socket.onmessage = (event) => this.handleMessage(event.data);
    // kết nối cũ báo đóng muộn sau khi đã mở kết nối mới thì bỏ qua
    socket.onclose = (event) => { if (socket === this.socket) this.handleClose(event); };
    this.socket = socket;
  }

  send(message) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  close() {
    this.isClosed = true;
    clearTimeout(this.retryTimer);
    this.socket.close(1000, 'Left the room');
  }

  handleMessage(text) {
    let message;
    try {
      message = JSON.parse(text);
    } catch (error) {
      console.warn('PvP: ignored a message that is not JSON.', error);
      return;
    }
    if (message === null || typeof message !== 'object') return;
    if (message.t === 'paired') this.handlePaired(message);
    else if (message.t === 'hello') { this.peerProfile = message; this.startMatch(); }
    else if (message.t === 'order' && !this.peerOrder) { this.peerOrder = { order: message.order }; this.beginMatch(); }
    else if (message.t === 'cmd' && this.match) this.match.receiveCommand(message);
    else if (message.t === 'sum' && this.match) this.match.receiveChecksum(message);
    else if (message.t === 'resume') this.handleResume(message);
    else if (message.t === 'left') this.finishConnection('left');
  }

  // Sau khi một bên vào lại: mỗi bên báo bước mình đang chờ, bên kia gửi lại thứ tự ra sân và các lệnh từ bước đó
  sendResume(isReply) {
    this.send({ t: 'resume', s: this.match ? this.match.step : 0, reply: isReply });
  }

  handleResume(message) {
    if (this.ownOrder) this.send({ t: 'order', order: this.ownOrder.order });
    if (this.match && Number.isInteger(message.s)) this.match.resendFrom(message.s);
    if (message.reply !== true) this.sendResume(true);
  }

  handlePaired(message) {
    if (!Number.isInteger(message.seed) || this.seed !== null) return;
    this.seed = message.seed >>> 0;
    this.send({ t: 'hello', build: BUILD_ID, name: this.profile.name, trainer: this.profile.trainer, team: this.profile.team, unlocks: this.profile.unlocks });
    this.startMatch();
  }

  // Có seed và lời chào của bạn thì cho xem đội: hai đội đi qua cùng bộ lọc trên cả hai máy
  startMatch() {
    if (this.seed === null || !this.peerProfile || this.prepared) return;
    if (this.peerProfile.build !== BUILD_ID) {
      this.fail(PG.t('You and your friend are on different versions of the game. Both of you reload the page, then try again.'));
      return;
    }
    const tables = createTables();
    // đội của mình cũng đi qua JSON như đội bạn nhận được, để hai máy có cùng dữ liệu
    const ownProfile = sanitizeProfile(JSON.parse(JSON.stringify(this.profile)), tables);
    const peerProfile = sanitizeProfile(this.peerProfile, tables);
    if (!ownProfile || !peerProfile) {
      this.fail(PG.t("Your friend's team could not be read. Ask them to update the game and try again."));
      return;
    }
    this.prepared = { partySize: tables.partySize, ownProfile, peerProfile };
    const createTeam = (profile) => profile.team.map((data) => PG.Pokemon.fromJSON(data));
    this.handlers.onPreview({ own: createTeam(ownProfile), opponent: createTeam(peerProfile), opponentName: peerProfile.name },
      (order) => this.chooseOrder(order));
  }

  chooseOrder(order) {
    if (this.ownOrder || this.isClosed) return;
    this.ownOrder = { order };
    this.send({ t: 'order', order });
    this.beginMatch();
  }

  // Đủ thứ tự ra sân của hai bên thì dựng trận. Thứ tự của mình cũng qua bộ lọc như của bạn để hai máy ra cùng hai đội.
  beginMatch() {
    if (!this.prepared || !this.ownOrder || !this.peerOrder || this.match) return;
    const { partySize, ownProfile, peerProfile } = this.prepared;
    const createTeam = (profile, order) => sanitizeOrder(order, profile.team.length).map((i) => PG.Pokemon.fromJSON(profile.team[i]));
    const own = { ...ownProfile, team: createTeam(ownProfile, this.ownOrder.order) };
    const peer = { ...peerProfile, team: createTeam(peerProfile, this.peerOrder.order) };
    const isHost = this.role === 'host';
    const localSide = isHost ? 'player' : 'enemy';
    this.match = new LockstepMatch(this, localSide, partySize);
    this.handlers.onReady({ seed: this.seed, localSide, match: this.match, host: isHost ? own : peer, guest: isHost ? peer : own });
  }

  fail(message) {
    this.handlers.onError(message);
    this.close();
  }

  handleClose(event) {
    if (event.code === CLOSE_REJOIN_EXPIRED) { this.reconnecting = false; this.finishConnection('closed'); return; }
    if (CLOSE_MESSAGES[event.code]) { this.isClosed = true; this.handlers.onError(CLOSE_MESSAGES[event.code]); return; }
    // đã có đội của nhau (đang xem đội hay đang đánh) mà rớt mạng: thử vào lại chỗ cũ trước khi bỏ trận
    if (this.prepared && !this.isClosed) { this.reconnect(); return; }
    // bạn rời phòng thì máy chủ báo 'left' trước; tự dưng mất kết nối là do mạng (của mình hoặc máy chủ)
    this.finishConnection('closed');
  }

  reconnect() {
    if (!this.reconnecting) { this.reconnecting = true; this.reconnectUntil = Date.now() + RECONNECT_GIVE_UP_MS; }
    if (Date.now() >= this.reconnectUntil) { this.reconnecting = false; this.finishConnection('closed'); return; }
    this.retryTimer = setTimeout(() => { if (!this.isClosed) this.openSocket(true); }, RECONNECT_RETRY_MS);
  }

  finishConnection(reason) {
    if (this.isClosed) return;
    this.isClosed = true;
    this.handlers.onClosed(reason);
    this.socket.close(1000, 'Left the room');
  }
}

PG.Pvp = {
  isAvailable() { return navigator.onLine; },

  createRoomCode() {
    const values = crypto.getRandomValues(new Uint32Array(ROOM_CODE_LENGTH));
    return Array.from(values, (value) => ROOM_CODE_ALPHABET[value % ROOM_CODE_ALPHABET.length]).join('');
  },

  // profile: { name, trainer, team: [dữ liệu Pokemon.toJSON()], unlocks: formUnlocks }; role: 'host' tạo phòng, 'guest' vào phòng.
  // code: mã phòng với bạn, hoặc mã trận xếp hạng (ranked-session.js)
  connect({ code, role, profile }, handlers) {
    return new PvpConnection({ code, role, profile, handlers });
  },

  // Món và Pokémon ghép mở dạng trong trận mà người chơi có (form-unlocks.js): gửi kèm đội trong profile, máy kia xét dạng của
  // họ như chính máy họ xét (trận engine mới, pb-forms.js)
  formUnlocks(game) {
    return collectFormUnlocks(PG.SPECIES, (id) => game.ownsItem(id), (id) => game.ownsSpecies(id));
  },

  // Trận xếp hạng với bot: không có máy kia nhưng lệnh vẫn đi như đấu với người (xem LocalPvpInput)
  createLocalInput(partySize) {
    return new LocalPvpInput(partySize);
  },

  // Bản sao đầy máu của đội, qua cùng bộ lọc như đội gửi cho máy kia: trận với bot giống hệt trận với người, đội thật không đổi gì
  createBattleTeam(team) {
    const tables = createTables();
    return team.map((mon) => sanitizeBattleMon(mon.toJSON(), tables)).filter(Boolean).map((data) => PG.Pokemon.fromJSON(data));
  },
};
