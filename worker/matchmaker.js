// Máy chủ đấu xếp hạng: một Durable Object chung cho cả game. Giữ điểm rank của từng tài khoản Google (SQLite),
// ghép người chờ theo điểm, hết hạn chờ thì cho đấu bot, và làm trọng tài: chỉ cộng trừ điểm khi kết quả hai máy báo về khớp nhau.
// Trận đấu vẫn diễn ra trong phòng PvpRoom (worker/index.js) với mã phòng là mã trận ở đây.
import { DurableObject } from 'cloudflare:workers';
import { verifyFirebaseToken, findGoogleSigningKey } from './firebase-auth.js';
import { pairQueuedPlayers, decideMatchOutcome, findDeadlineAfterReport, MAX_MATCH_MS } from './ranked-referee.js';
import { START_POINTS, findTierIndex, calculatePointChange, applyPointChange } from '../src/features/pvp/ranked-rules.js';

// Không phải bí mật: mã dự án Firebase cũng nằm trong bản build của game
const FIREBASE_PROJECT_ID = 'pixelmon-arena';
const QUEUE_CHECK_MS = 2000;          // còn người chờ thì cứ chừng này xét ghép lại một lần
const MAX_MESSAGE_LENGTH = 8192;      // tin dài nhất là lời đăng nhập kèm token khoảng 1 KB
const MATCH_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MATCH_ID_LENGTH = 16;           // cũng là mã phòng đấu: dài để không ai đoán được mà vào phòng
// Mã đóng kết nối; ranked-session.js đổi ra lời giải thích cho người chơi
const CLOSE_SIGN_IN_FAILED = 4401;

function sendJson(socket, message) {
  try {
    socket.send(JSON.stringify(message));
  } catch (error) {
    // máy kia vừa ngắt: điểm vẫn đã lưu, lần sau vào Ranked sẽ thấy
    console.warn('Ranked: could not send to a closed socket.', error);
  }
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
    // players: điểm, bậc cao nhất từng đạt (game phát thưởng mốc theo bậc này) và số trận thắng liên tiếp. matches: chỉ trận chưa chốt, chốt xong thì xoá.
    // host_report / guest_report: 1 báo thắng, 0 báo thua, NULL chưa báo. deadline: lúc phải xét lại trận này.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players (uid TEXT PRIMARY KEY, points INTEGER NOT NULL, best_tier INTEGER NOT NULL, streak INTEGER NOT NULL)`);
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
      socket.serializeAttachment({ ...state, points: this.readPlayer(state.uid).points, queuedAt: Date.now() });
      this.matchQueuedPlayers();
    } else if (message.t === 'cancel') {
      socket.serializeAttachment({ ...state, queuedAt: 0 });
    } else if (message.t === 'result' && typeof message.match === 'string' && typeof message.won === 'boolean') {
      this.recordReport(state.uid, message.match, message.won);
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
    sendJson(socket, { t: 'rank', ...this.readPlayer(uid) });
  }

  readPlayer(uid) {
    const row = this.sql.exec('SELECT points, best_tier, streak FROM players WHERE uid = ?', uid).toArray()[0];
    return row ? { points: row.points, bestTier: row.best_tier, streak: row.streak } : { points: START_POINTS, bestTier: findTierIndex(START_POINTS), streak: 0 };
  }

  writePlayer(uid, points, streak) {
    const bestTier = Math.max(this.readPlayer(uid).bestTier, findTierIndex(points));
    this.sql.exec(`INSERT INTO players (uid, points, best_tier, streak) VALUES (?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET points = excluded.points, best_tier = excluded.best_tier, streak = excluded.streak`, uid, points, bestTier, streak);
    return { points, bestTier };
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
    const readReport = (value) => (value === null ? null : value === 1);
    return {
      id: row.id, hostUid: row.host_uid, guestUid: row.guest_uid, isBot: row.is_bot === 1,
      hostReport: readReport(row.host_report), guestReport: readReport(row.guest_report), createdAt: row.created_at, deadline: row.deadline,
    };
  }

  // Mỗi người chỉ báo một lần cho trận của chính mình
  recordReport(uid, matchId, hasWon) {
    const row = this.sql.exec('SELECT * FROM matches WHERE id = ?', matchId).toArray()[0];
    if (!row) return;
    const match = this.readMatch(row);
    const column = uid === match.hostUid && match.hostReport === null ? 'host_report'
      : uid === match.guestUid && match.guestReport === null ? 'guest_report' : null;
    if (!column) return;
    const deadline = findDeadlineAfterReport(match, Date.now());
    this.sql.exec(`UPDATE matches SET ${column} = ?, deadline = ? WHERE id = ?`, hasWon ? 1 : 0, deadline, matchId);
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
    const hasWon = (side) => (outcome === 'void' ? null : outcome === side);
    this.settlePlayer(match.hostUid, match.id, hasWon('host'), match.isBot);
    if (!match.isBot) this.settlePlayer(match.guestUid, match.id, hasWon('guest'), false);
  }

  // Cộng / trừ điểm và nối / ngắt chuỗi thắng của một người. hasWon null: trận bị huỷ, không đổi gì.
  settlePlayer(uid, matchId, hasWon, isBot) {
    const player = this.readPlayer(uid);
    const change = hasWon === null ? 0 : calculatePointChange(player.points, player.streak, hasWon, isBot);
    const streak = hasWon === null ? player.streak : hasWon ? player.streak + 1 : 0;
    this.notifyPlayer(uid, { match: matchId, change, ...this.writePlayer(uid, applyPointChange(player.points, change), streak) });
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
