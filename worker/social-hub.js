// Máy chủ Bạn bè: một Durable Object chung cho cả game. Mỗi người chơi đang mở game (đã đăng nhập Google) giữ một kết nối ở đây
// để thấy bạn nào đang online, nhận tin nhắn, quà, lời mời kết bạn và lời mời đấu / trao đổi ngay lập tức.
// Dữ liệu lưu ở worker/social-store.js. "Ở gần" là các máy cùng mạng (cùng địa chỉ ra Internet, social-rules.js findNetworkKey):
// worker/index.js đọc địa chỉ của máy rồi chuyển vào đây qua NETWORK_HEADER.
import { DurableObject } from 'cloudflare:workers';
import { verifyFirebaseToken, findGoogleSigningKey } from './firebase-auth.js';
import { SocialStore, SocialError } from './social-store.js';
import { INVITE_KINDS, ROOM_CODE_PATTERN, normalizeFriendCode, cleanName } from '../src/features/social/social-rules.js';

export const NETWORK_HEADER = 'X-Pixelmon-Network';
// Không phải bí mật: mã dự án Firebase cũng nằm trong bản build của game
const FIREBASE_PROJECT_ID = 'pixelmon-arena';
const MAX_MESSAGE_LENGTH = 32768;       // tin dài nhất là quà: tối đa MAX_GIFT_PAYLOAD_CHARS cùng phần bọc ngoài
const CLOSE_SIGN_IN_FAILED = 4401;      // social-session.js đổi ra lời giải thích cho người chơi
const MIN_MESSAGE_GAP_MS = 400;         // gửi tin nhanh hơn chừng này là spam
const MAX_ID_LENGTH = 128;

function sendJson(socket, message) {
  try {
    socket.send(JSON.stringify(message));
  } catch (error) {
    // máy kia vừa ngắt: lần vào sau sẽ nhận lại toàn bộ trạng thái
    console.warn('Social: could not send to a closed socket.', error);
  }
}

function parseMessage(text) {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE_LENGTH) return null;
  try {
    const message = JSON.parse(text);
    return message !== null && typeof message === 'object' ? message : null;
  } catch (error) {
    console.warn('Social: ignored a message that is not JSON.', error);
    return null;
  }
}

function readId(value) {
  return typeof value === 'string' && value && value.length <= MAX_ID_LENGTH ? value : '';
}

export class SocialHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new SocialStore(ctx.storage);
  }

  async fetch(request) {
    const [client, server] = Object.values(new WebSocketPair());
    // Hibernation API: người chơi chỉ mở game mà không làm gì thì không tốn thời gian chạy của máy chủ.
    // Ai, ở mạng nào nằm trong attachment để còn nguyên sau khi Durable Object ngủ dậy.
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid: null, network: request.headers.get(NETWORK_HEADER) || '', name: '', trainer: '', lastSayAt: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, text) {
    const message = parseMessage(text);
    if (!message) return;
    const state = socket.deserializeAttachment();
    if (!state.uid) {
      // tin đầu tiên phải là lời chào kèm token đăng nhập
      if (message.t === 'hello') await this.signIn(socket, state, message);
      else socket.close(CLOSE_SIGN_IN_FAILED, 'Sign in first');
      return;
    }
    const rid = readId(message.rid);
    try {
      const reply = await this.handle(socket, state, message);
      sendJson(socket, { t: 'done', rid, ...reply });
    } catch (error) {
      const code = error instanceof SocialError ? error.code : 'server';
      if (code === 'server') console.error('Social: request failed.', error);
      sendJson(socket, { t: 'fail', rid, error: code });
    }
  }

  // chờ báo xong cho bạn bè và người ở gần rồi mới kết thúc sự kiện, để máy chủ không dừng giữa chừng
  async webSocketClose(socket) {
    await this.disconnect(socket);
  }

  async webSocketError(socket) {
    await this.disconnect(socket);
  }

  async disconnect(socket) {
    const { uid, network } = socket.deserializeAttachment() || {};
    try {
      socket.close(1000, 'Left');
    } catch (error) {
      console.warn('Social: socket was already closed.', error);
    }
    if (!uid || this.socketsOf(uid).length) return;   // còn mở game ở máy khác thì vẫn online
    await this.pushToFriends(uid);
    this.pushNearby(network);
  }

  async signIn(socket, state, message) {
    let uid;
    try {
      uid = await verifyFirebaseToken(message.token, { projectId: FIREBASE_PROJECT_ID, findKey: findGoogleSigningKey });
    } catch (error) {
      console.warn('Social: rejected a sign-in token.', error.message);
      socket.close(CLOSE_SIGN_IN_FAILED, 'Sign-in failed');
      return;
    }
    const profile = await this.store.saveProfile(uid, { name: message.name, trainer: message.trainer });
    socket.serializeAttachment({ ...state, uid, name: profile.name, trainer: profile.trainer });
    await this.pushState(uid);
    await this.pushToFriends(uid);
    this.pushNearby(state.network);
  }

  // Một yêu cầu của người chơi đã đăng nhập; trả về phần thêm vào tin trả lời 'done'
  async handle(socket, state, message) {
    const { uid } = state;
    const other = readId(message.uid);
    switch (message.t) {
      case 'add': {
        // thêm bằng mã kết bạn, hoặc chạm vào người chơi ở gần (cùng mạng thì mới thấy uid của nhau)
        const target = message.code ? await this.store.findUidByCode(normalizeFriendCode(message.code)) : this.findNearbyUid(state, other);
        if (!target) throw new SocialError('not-found');
        const status = await this.store.requestFriend(uid, target);
        await this.pushState(uid, target);
        return { status };
      }
      case 'accept':
        await this.store.acceptFriend(uid, other);
        await this.pushState(uid, other);
        return {};
      case 'remove':
        await this.store.removeFriend(uid, other);
        await this.pushState(uid, other);
        return {};
      case 'history':
        return { messages: await this.store.readChat(uid, other) };
      case 'say': {
        const now = Date.now();
        if (now - state.lastSayAt < MIN_MESSAGE_GAP_MS) throw new SocialError('too-fast');
        socket.serializeAttachment({ ...state, lastSayAt: now });
        const sent = await this.store.say(uid, other, message.kind, message.body);
        for (const target of [...this.socketsOf(uid), ...this.socketsOf(other)]) {
          sendJson(target, { t: 'message', with: target.deserializeAttachment().uid === uid ? other : uid, message: sent });
        }
        await this.pushState(other);
        return { message: sent };
      }
      case 'read':
        await this.store.markRead(uid, other);
        await this.pushState(uid);
        return {};
      case 'gift': {
        const gift = await this.store.sendGift(uid, other, message.payload);
        await this.pushState(other);
        return { id: gift.id };
      }
      case 'claim': {
        const gift = await this.store.claimGift(uid, readId(message.id));
        await this.pushState(uid);
        return { gift };
      }
      case 'invite':
      case 'answer':
      case 'uninvite':
        await this.relayInvite(state, other, message);
        return {};
      default:
        throw new SocialError('unknown');
    }
  }

  // Lời mời đấu / trao đổi (kèm mã phòng đã mở), câu trả lời, và rút lời mời: chuyển thẳng cho người kia, không lưu lại.
  // Chỉ mời được bạn bè hay người cùng mạng đang mở game.
  async relayInvite(state, other, message) {
    const kind = INVITE_KINDS.includes(message.kind) ? message.kind : '';
    const code = typeof message.code === 'string' && ROOM_CODE_PATTERN.test(message.code) ? message.code : '';
    if (!kind || !code) throw new SocialError('bad-invite');
    const targets = this.socketsOf(other);
    if (!targets.length) throw new SocialError('offline');
    const isNearby = targets.some((target) => state.network && target.deserializeAttachment().network === state.network);
    if (!isNearby) await this.store.requireFriends(state.uid, other);
    const relayed = { t: message.t, uid: state.uid, name: state.name, trainer: state.trainer, kind, code };
    if (message.t === 'answer') relayed.accept = message.accept === true;
    for (const target of targets) sendJson(target, relayed);
  }

  findNearbyUid(state, other) {
    if (!state.network || !other) return null;
    const isNearby = this.openSockets().some((socket) => {
      const attachment = socket.deserializeAttachment();
      return attachment.uid === other && attachment.network === state.network;
    });
    return isNearby ? other : null;
  }

  openSockets() {
    return this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN);
  }

  socketsOf(uid) {
    return this.openSockets().filter((socket) => socket.deserializeAttachment().uid === uid);
  }

  onlineUids() {
    return new Set(this.openSockets().map((socket) => socket.deserializeAttachment().uid).filter(Boolean));
  }

  // Gửi trạng thái mới nhất (bạn bè, lời mời, quà) cho từng người trong uids đang mở game
  async pushState(...uids) {
    const online = this.onlineUids();
    for (const uid of uids) {
      const sockets = this.socketsOf(uid);
      if (!sockets.length) continue;
      const state = await this.store.describeFor(uid, online);
      for (const socket of sockets) sendJson(socket, { t: 'state', ...state });
    }
  }

  // Ai đó vào hay rời game: bạn bè đang online của họ thấy chấm online đổi
  async pushToFriends(uid) {
    const friends = await this.store.readFriends(uid);
    await this.pushState(...Object.keys(friends).filter((other) => friends[other].status === 'friend'));
  }

  // Danh sách người ở gần (cùng mạng, đang mở game) cho mọi máy trong mạng đó
  pushNearby(network) {
    if (!network) return;
    const sockets = this.openSockets().filter((socket) => socket.deserializeAttachment().network === network);
    const players = new Map();
    for (const socket of sockets) {
      const { uid, name, trainer } = socket.deserializeAttachment();
      if (uid) players.set(uid, { uid, name: cleanName(name), trainer });
    }
    for (const socket of sockets) {
      const { uid } = socket.deserializeAttachment();
      if (uid) sendJson(socket, { t: 'nearby', players: [...players.values()].filter((player) => player.uid !== uid) });
    }
  }
}
