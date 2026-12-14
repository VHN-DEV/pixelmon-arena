// Dữ liệu của danh sách bạn bè trên máy chủ (worker/social-hub.js), lưu trong bộ nhớ khoá-giá trị của Durable Object:
//   profile:{uid}  -> { code, name, trainer }      hồ sơ ai cũng thấy được khi kết bạn
//   code:{mã}      -> uid                          tra mã kết bạn ra tài khoản
//   friends:{uid}  -> { [uid bạn]: { status, since, unread, lastAt } }
//                     status: 'friend' | 'sent' (mình đã mời) | 'received' (người kia mời mình)
//   chat:{cặp}     -> { nextId, messages: [{ id, from, kind, body, at }] }   KEPT_MESSAGES tin gần nhất
//   gifts:{uid}    -> [{ id, from, fromName, payload, at }]   quà chờ người này nhận; payload là chuỗi JSON do máy người tặng gửi,
//                     máy người nhận tự kiểm tra lại (trade-rules.js) như đồ trao đổi
// Durable Object chỉ chạy một việc một lúc và chặn việc khác trong lúc chờ bộ nhớ, nên đọc-sửa-ghi ở đây không bị chen ngang.
import {
  MAX_FRIENDS, KEPT_MESSAGES, MAX_WAITING_GIFTS, MAX_GIFT_PAYLOAD_CHARS, FRIEND_CODE_LENGTH,
  createFriendCode, cleanName, readMessage, findPairKey,
} from '../src/features/social/social-rules.js';

const CODE_ATTEMPTS = 8;
const GIFT_ID_LENGTH = 16;
const GIFT_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const DEFAULT_NAME = 'Trainer';

// Lỗi người chơi gây ra (mã sai, chưa là bạn...): gửi mã lỗi về cho game dịch ra lời
export class SocialError extends Error {
  constructor(code) {
    super(code);
    this.name = 'SocialError';
    this.code = code;
  }
}

function randomValuesOf(count) {
  return crypto.getRandomValues(new Uint32Array(count));
}

export class SocialStore {
  // storage: ctx.storage của Durable Object (get / put / delete); now và randomValues thay được khi test
  constructor(storage, { now = () => Date.now(), randomValues = randomValuesOf } = {}) {
    this.storage = storage;
    this.now = now;
    this.randomValues = randomValues;
  }

  async readProfile(uid) {
    return (await this.storage.get(`profile:${uid}`)) || null;
  }

  async findUidByCode(code) {
    return (await this.storage.get(`code:${code}`)) || null;
  }

  // Mỗi lần vào game: cập nhật tên và hình trainer; lần đầu thì cấp mã kết bạn
  async saveProfile(uid, { name, trainer }) {
    const current = await this.readProfile(uid);
    const code = current ? current.code : await this.claimCode(uid);
    const profile = { code, name: cleanName(name) || DEFAULT_NAME, trainer: cleanName(trainer) };
    await this.storage.put(`profile:${uid}`, profile);
    return profile;
  }

  async claimCode(uid) {
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      const code = createFriendCode(this.randomValues(FRIEND_CODE_LENGTH));
      if (await this.storage.get(`code:${code}`)) continue;
      await this.storage.put(`code:${code}`, uid);
      return code;
    }
    throw new Error('Could not find a free friend code.');
  }

  async readFriends(uid) {
    return (await this.storage.get(`friends:${uid}`)) || {};
  }

  async writeFriends(entries) {
    await this.storage.put(Object.fromEntries(entries.map(([uid, friends]) => [`friends:${uid}`, friends])));
  }

  async requireFriends(uid, other) {
    const mine = await this.readFriends(uid);
    if (!mine[other] || mine[other].status !== 'friend') throw new SocialError('not-friends');
    return mine;
  }

  // Mời kết bạn. Người kia đã mời mình trước thì thành bạn luôn. Trả về trạng thái mới của mình với người kia.
  async requestFriend(uid, target) {
    if (uid === target) throw new SocialError('self');
    if (!(await this.readProfile(target))) throw new SocialError('not-found');
    const mine = await this.readFriends(uid), theirs = await this.readFriends(target);
    const status = mine[target] && mine[target].status;
    if (status === 'friend') throw new SocialError('already-friends');
    if (status === 'sent') return 'sent';
    if (status === 'received') return this.acceptFriend(uid, target);
    if (Object.keys(mine).length >= MAX_FRIENDS) throw new SocialError('my-list-full');
    if (Object.keys(theirs).length >= MAX_FRIENDS) throw new SocialError('their-list-full');
    const since = this.now();
    mine[target] = { status: 'sent', since, unread: 0, lastAt: since };
    theirs[uid] = { status: 'received', since, unread: 0, lastAt: since };
    await this.writeFriends([[uid, mine], [target, theirs]]);
    return 'sent';
  }

  async acceptFriend(uid, other) {
    const mine = await this.readFriends(uid), theirs = await this.readFriends(other);
    if (!mine[other] || mine[other].status !== 'received') throw new SocialError('no-request');
    const since = this.now();
    mine[other] = { status: 'friend', since, unread: 0, lastAt: since };
    theirs[uid] = { status: 'friend', since, unread: 0, lastAt: since };
    await this.writeFriends([[uid, mine], [other, theirs]]);
    return 'friend';
  }

  // Từ chối lời mời, rút lời mời đã gửi, hay xoá bạn: cả hai bên cùng mất nhau, tin nhắn cũng xoá.
  // Quà đã gửi vẫn chờ người nhận như cũ.
  async removeFriend(uid, other) {
    const mine = await this.readFriends(uid), theirs = await this.readFriends(other);
    delete mine[other];
    delete theirs[uid];
    await this.writeFriends([[uid, mine], [other, theirs]]);
    await this.storage.delete(`chat:${findPairKey(uid, other)}`);
  }

  async readChat(uid, other) {
    await this.requireFriends(uid, other);
    const chat = await this.storage.get(`chat:${findPairKey(uid, other)}`);
    return chat ? chat.messages : [];
  }

  async say(uid, other, kind, body) {
    const mine = await this.requireFriends(uid, other);
    const content = readMessage(kind, body);
    if (!content) throw new SocialError('bad-message');
    const key = `chat:${findPairKey(uid, other)}`;
    const chat = (await this.storage.get(key)) || { nextId: 1, messages: [] };
    const message = { id: chat.nextId, from: uid, ...content, at: this.now() };
    chat.nextId += 1;
    chat.messages = [...chat.messages, message].slice(-KEPT_MESSAGES);
    const theirs = await this.readFriends(other);
    theirs[uid] = { ...theirs[uid], unread: (theirs[uid].unread || 0) + 1, lastAt: message.at };
    mine[other] = { ...mine[other], lastAt: message.at };
    await this.storage.put(key, chat);
    await this.writeFriends([[uid, mine], [other, theirs]]);
    return message;
  }

  async markRead(uid, other) {
    const mine = await this.readFriends(uid);
    if (!mine[other] || !mine[other].unread) return;
    mine[other] = { ...mine[other], unread: 0 };
    await this.writeFriends([[uid, mine]]);
  }

  async sendGift(uid, other, payload) {
    await this.requireFriends(uid, other);
    if (typeof payload !== 'string' || !payload || payload.length > MAX_GIFT_PAYLOAD_CHARS) throw new SocialError('bad-gift');
    const gifts = (await this.storage.get(`gifts:${other}`)) || [];
    if (gifts.length >= MAX_WAITING_GIFTS) throw new SocialError('their-gifts-full');
    const sender = await this.readProfile(uid);
    const id = Array.from(this.randomValues(GIFT_ID_LENGTH), (value) => GIFT_ID_ALPHABET[value % GIFT_ID_ALPHABET.length]).join('');
    const gift = { id, from: uid, fromName: sender ? sender.name : DEFAULT_NAME, payload, at: this.now() };
    await this.storage.put(`gifts:${other}`, [...gifts, gift]);
    return gift;
  }

  // Nhận quà: quà rời khỏi máy chủ ngay, máy người nhận cho vào save
  async claimGift(uid, giftId) {
    const gifts = (await this.storage.get(`gifts:${uid}`)) || [];
    const gift = gifts.find((waiting) => waiting.id === giftId);
    if (!gift) throw new SocialError('no-gift');
    await this.storage.put(`gifts:${uid}`, gifts.filter((waiting) => waiting !== gift));
    return gift;
  }

  // Mọi thứ game cần để vẽ màn Bạn bè. onlineUids: Set uid đang kết nối
  async describeFor(uid, onlineUids) {
    const profile = await this.readProfile(uid);
    const friends = await this.readFriends(uid);
    const uids = Object.keys(friends);
    const profiles = uids.length ? await this.storage.get(uids.map((other) => `profile:${other}`)) : new Map();
    const list = uids.map((other) => {
      const friendProfile = profiles.get(`profile:${other}`) || { name: DEFAULT_NAME, trainer: '' };
      const entry = friends[other];
      return {
        uid: other, name: friendProfile.name, trainer: friendProfile.trainer, status: entry.status,
        online: entry.status === 'friend' && onlineUids.has(other), unread: entry.unread || 0, lastAt: entry.lastAt || entry.since,
      };
    });
    const gifts = (await this.storage.get(`gifts:${uid}`)) || [];
    return { me: { code: profile ? profile.code : '', name: profile ? profile.name : DEFAULT_NAME }, friends: list, gifts };
  }
}
