// Kết nối tới máy chủ Bạn bè (worker/social-hub.js) suốt lúc mở game, khi đã đăng nhập Google và có mạng.
// Giữ trạng thái mới nhất máy chủ gửi về (bạn bè, lời mời kết bạn, quà chờ nhận, người ở gần) để giao diện vẽ lại,
// và chuyển lời mời đấu / trao đổi tới giao diện để hỏi người chơi ở bất kỳ đâu trong game.
// Rớt mạng thì tự kết nối lại; vào lại máy chủ gửi lại toàn bộ trạng thái nên không lỡ gì.
import { createServerUrl } from '../pvp/pvp-session.js';
import { STICKERS, MAX_MESSAGE_CHARS, normalizeFriendCode } from './social-rules.js';

const REQUEST_TIMEOUT_MS = 10_000;
const RECONNECT_DELAYS_MS = [2000, 5000, 10_000, 30_000];
const CLOSE_SIGN_IN_FAILED = 4401;

const ERROR_MESSAGES = {
  'not-found': PG.t('No trainer has this friend code.'),
  self: PG.t('That is your own friend code.'),
  'already-friends': PG.t('You are already friends.'),
  'my-list-full': PG.t('Your friend list is full.'),
  'their-list-full': PG.t("That trainer's friend list is full."),
  'not-friends': PG.t('You are not friends with this trainer.'),
  'no-request': PG.t('This friend request is no longer there.'),
  'bad-message': PG.t('This message cannot be sent.'),
  'too-fast': PG.t('Slow down a little before sending again.'),
  'bad-gift': PG.t('This gift cannot be sent.'),
  'their-gifts-full': PG.t('Your friend has too many unopened gifts. Try again later.'),
  'no-gift': PG.t('This gift was already opened.'),
  offline: PG.t('This trainer is not in the game right now.'),
  'bad-invite': PG.t('This invitation cannot be sent.'),
};
const FALLBACK_ERROR = PG.t('Could not reach the friends server. Check your connection and try again.');

function readText(value) {
  return typeof value === 'string' ? value : '';
}

// Trạng thái từ máy chủ: chỉ giữ trường đúng kiểu để giao diện không vỡ vì dữ liệu lạ
function readState(message) {
  const friends = Array.isArray(message.friends) ? message.friends : [];
  const gifts = Array.isArray(message.gifts) ? message.gifts : [];
  const me = message.me && typeof message.me === 'object' ? message.me : {};
  return {
    me: { code: readText(me.code), name: readText(me.name) },
    friends: friends.filter((friend) => friend && readText(friend.uid)).map((friend) => ({
      uid: friend.uid, name: readText(friend.name), trainer: readText(friend.trainer),
      status: ['friend', 'sent', 'received'].includes(friend.status) ? friend.status : 'sent',
      online: friend.online === true, unread: Number.isInteger(friend.unread) ? friend.unread : 0, lastAt: Number(friend.lastAt) || 0,
    })),
    gifts: gifts.filter((gift) => gift && readText(gift.id)).map((gift) => ({
      id: gift.id, from: readText(gift.from), fromName: readText(gift.fromName), payload: readText(gift.payload), at: Number(gift.at) || 0,
    })),
  };
}

function readPlayers(list) {
  return (Array.isArray(list) ? list : []).filter((player) => player && readText(player.uid))
    .map((player) => ({ uid: player.uid, name: readText(player.name), trainer: readText(player.trainer) }));
}

function readChatMessage(message) {
  if (!message || typeof message !== 'object') return null;
  const isSticker = message.kind === 'sticker' && STICKERS.includes(message.body);
  if (!isSticker && message.kind !== 'text') return null;
  return { id: Number(message.id) || 0, from: readText(message.from), kind: message.kind, body: readText(message.body).slice(0, MAX_MESSAGE_CHARS), at: Number(message.at) || 0 };
}

class SocialClient {
  constructor() {
    this.game = null;
    this.socket = null;
    this.isWanted = false;            // người chơi đã đăng nhập: giữ kết nối
    this.isConnected = false;         // đã đăng nhập xong với máy chủ và có trạng thái
    this.state = { me: { code: '', name: '' }, friends: [], gifts: [] };
    this.nearby = [];
    this.pending = new Map();         // rid -> { resolve, reject, timer }
    this.nextRequestId = 1;
    this.retryCount = 0;
    this.retryTimer = 0;
    this.listeners = new Set();
    this.stickers = STICKERS;
    this.maxMessageChars = MAX_MESSAGE_CHARS;
    // giao diện gắn vào: lời mời đấu / trao đổi tới, câu trả lời, lời mời bị rút, tin nhắn mới
    this.onInvite = () => {};
    this.onAnswer = () => {};
    this.onUninvite = () => {};
    this.onMessage = () => {};
    window.addEventListener('online', () => this.connect());
  }

  isAvailable() {
    return navigator.onLine && Boolean(PG.CloudSave.user);
  }

  // Gọi mỗi lần đăng nhập / đăng xuất (bootstrap.js)
  start(game) {
    this.game = game;
    this.isWanted = true;
    this.connect();
  }

  stop() {
    this.isWanted = false;
    clearTimeout(this.retryTimer);
    if (this.socket) this.socket.close(1000, 'Signed out');
    this.socket = null;
    this.isConnected = false;
    this.state = { me: { code: '', name: '' }, friends: [], gifts: [] };
    this.nearby = [];
    this.emitChange();
  }

  // fn() được gọi mỗi khi trạng thái đổi; trả về hàm huỷ đăng ký
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emitChange() {
    for (const fn of [...this.listeners]) fn();
  }

  async connect() {
    if (!this.isWanted || !this.isAvailable() || this.socket) return;
    clearTimeout(this.retryTimer);
    const socket = new WebSocket(createServerUrl('/social'));
    this.socket = socket;
    socket.onopen = async () => {
      try {
        const token = await PG.CloudSave.getIdToken();
        const profile = this.game ? this.game.state : {};
        socket.send(JSON.stringify({ t: 'hello', token, name: profile.playerName || '', trainer: profile.trainer || '' }));
      } catch (error) {
        console.warn('Friends: could not get a Google sign-in token.', error);
        socket.close(1000, 'No token');
      }
    };
    socket.onmessage = (event) => this.handleMessage(event.data);
    socket.onclose = (event) => this.handleClose(socket, event);
  }

  handleClose(socket, event) {
    if (socket !== this.socket) return;   // kết nối cũ đã được thay
    this.socket = null;
    this.isConnected = false;
    this.nearby = [];
    for (const [rid, waiter] of this.pending) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error(FALLBACK_ERROR));
      this.pending.delete(rid);
    }
    this.emitChange();
    if (!this.isWanted) return;
    // đăng nhập bị từ chối thì thử lại thưa hơn: thường do token hết hạn, Firebase sẽ tự lấy token mới
    const step = event.code === CLOSE_SIGN_IN_FAILED ? RECONNECT_DELAYS_MS.length - 1 : Math.min(this.retryCount, RECONNECT_DELAYS_MS.length - 1);
    this.retryCount += 1;
    this.retryTimer = setTimeout(() => this.connect(), RECONNECT_DELAYS_MS[step]);
  }

  handleMessage(text) {
    let message;
    try {
      message = JSON.parse(text);
    } catch (error) {
      console.warn('Friends: ignored a message that is not JSON.', error);
      return;
    }
    if (message === null || typeof message !== 'object') return;
    switch (message.t) {
      case 'state':
        this.state = readState(message);
        this.isConnected = true;
        this.retryCount = 0;
        this.emitChange();
        break;
      case 'nearby':
        this.nearby = readPlayers(message.players);
        this.emitChange();
        break;
      case 'message': {
        const chatMessage = readChatMessage(message.message);
        if (chatMessage && readText(message.with)) this.onMessage(message.with, chatMessage);
        break;
      }
      case 'invite':
      case 'answer':
      case 'uninvite': {
        const invite = { uid: readText(message.uid), name: readText(message.name), trainer: readText(message.trainer), kind: message.kind, code: readText(message.code), accept: message.accept === true };
        if (!invite.uid || !['battle', 'trade'].includes(invite.kind)) break;
        if (message.t === 'invite') this.onInvite(invite);
        else if (message.t === 'answer') this.onAnswer(invite);
        else this.onUninvite(invite);
        break;
      }
      case 'done':
      case 'fail':
        this.settle(message);
        break;
      default:
        break;
    }
  }

  settle(message) {
    const waiter = this.pending.get(message.rid);
    if (!waiter) return;
    this.pending.delete(message.rid);
    clearTimeout(waiter.timer);
    if (message.t === 'done') waiter.resolve(message);
    else waiter.reject(new Error(ERROR_MESSAGES[message.error] || FALLBACK_ERROR));
  }

  // Gửi một yêu cầu và chờ máy chủ trả lời ('done' kèm dữ liệu, hoặc 'fail' thành lỗi có lời giải thích)
  request(message) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN || !this.isConnected) return Promise.reject(new Error(FALLBACK_ERROR));
    const rid = String(this.nextRequestId++);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(rid);
        reject(new Error(FALLBACK_ERROR));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(rid, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ ...message, rid }));
    });
  }

  // ---------- bạn bè ----------
  friendsByStatus(status) {
    return this.state.friends.filter((friend) => friend.status === status);
  }

  findFriend(uid) {
    return this.state.friends.find((friend) => friend.uid === uid) || null;
  }

  // Số việc chờ người chơi: lời mời kết bạn tới, tin chưa đọc, quà chưa nhận
  badgeCount() {
    const unread = this.state.friends.reduce((sum, friend) => sum + (friend.status === 'friend' ? friend.unread : 0), 0);
    return this.friendsByStatus('received').length + unread + this.state.gifts.length;
  }

  async addByCode(text) {
    const code = normalizeFriendCode(text);
    if (!code) throw new Error(PG.t('A friend code has 8 letters and numbers.'));
    return (await this.request({ t: 'add', code })).status;
  }

  async addNearby(uid) {
    return (await this.request({ t: 'add', uid })).status;
  }

  accept(uid) { return this.request({ t: 'accept', uid }); }
  remove(uid) { return this.request({ t: 'remove', uid }); }

  // ---------- tin nhắn ----------
  async history(uid) {
    const reply = await this.request({ t: 'history', uid });
    return (Array.isArray(reply.messages) ? reply.messages : []).map(readChatMessage).filter(Boolean);
  }

  say(uid, kind, body) { return this.request({ t: 'say', uid, kind, body }); }

  markRead(uid) {
    const friend = this.findFriend(uid);
    if (friend && friend.unread) this.request({ t: 'read', uid }).catch((error) => console.warn('Friends: could not mark messages read.', error));
  }

  // ---------- quà ----------
  // gift: { mons (Pokémon trong save), items: { id: số lượng }, money }. Máy chủ giữ quà xong mới lấy đồ và phí ra khỏi save.
  async sendGift(game, uid, gift) {
    const { payload, fee } = PG.Trade.prepareGift(game, gift);
    await this.request({ t: 'gift', uid, payload });
    PG.Trade.takeGiftFromSave(game, gift, fee);
    return fee;
  }

  // shortcut: máy chủ xoá quà ngay khi trả về; nếu mất mạng đúng lúc đó thì quà mất. Giữ quà tới khi máy báo đã lưu nếu có người gặp.
  async claimGift(game, giftId) {
    const reply = await this.request({ t: 'claim', id: giftId });
    const gift = reply.gift && typeof reply.gift === 'object' ? reply.gift : {};
    return { fromName: readText(gift.fromName), ...PG.Trade.receiveGift(game, readText(gift.payload)) };
  }

  // ---------- lời mời đấu / trao đổi (mã phòng đã mở sẵn) ----------
  invite(uid, kind, code) { return this.request({ t: 'invite', uid, kind, code }); }
  answer(invite, accept) { return this.request({ t: 'answer', uid: invite.uid, kind: invite.kind, code: invite.code, accept }); }
  uninvite(uid, kind, code) { return this.request({ t: 'uninvite', uid, kind, code }); }
}

PG.Social = new SocialClient();
