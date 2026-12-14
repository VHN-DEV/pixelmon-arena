import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// social-hub.js nhập 'cloudflare:workers' và firebase-auth.js: test-loader.mjs thay bằng bản giả trước khi nạp
register('./test-loader.mjs', import.meta.url);
const { SocialHub } = await import('./social-hub.js');

const OPEN = 1, CLOSED = 3;

class FakeSocket {
  constructor() {
    this.readyState = OPEN;
    this.received = [];
    this.attachment = null;
  }
  send(text) { this.received.push(JSON.parse(text)); }
  serializeAttachment(value) { this.attachment = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.attachment); }
  close() { this.readyState = CLOSED; }
  last(type) { return this.received.filter((message) => message.t === type).at(-1); }
}

function createStorage() {
  const data = new Map();
  const copy = (value) => (value === undefined ? undefined : structuredClone(value));
  return {
    async get(keys) {
      if (Array.isArray(keys)) return new Map(keys.filter((key) => data.has(key)).map((key) => [key, copy(data.get(key))]));
      return copy(data.get(keys));
    },
    async put(keyOrEntries, value) {
      if (typeof keyOrEntries === 'string') data.set(keyOrEntries, copy(value));
      else for (const [key, entry] of Object.entries(keyOrEntries)) data.set(key, copy(entry));
    },
    async delete(key) { data.delete(key); },
  };
}

function createHub() {
  const sockets = [];
  const ctx = { storage: createStorage(), acceptWebSocket: (socket) => sockets.push(socket), getWebSockets: () => sockets };
  return new SocialHub(ctx, {});
}

// Như SocialHub.fetch (Node không tạo được Response 101 / WebSocketPair): nhận kết nối từ một mạng rồi chào bằng token giả
async function join(hub, uid, network = '') {
  const socket = new FakeSocket();
  hub.ctx.acceptWebSocket(socket);
  socket.serializeAttachment({ uid: null, network, name: '', trainer: '', lastSayAt: 0 });
  await hub.webSocketMessage(socket, JSON.stringify({ t: 'hello', token: `test:${uid}`, name: uid.toUpperCase(), trainer: 'red' }));
  return socket;
}

let nextRid = 1;
async function ask(hub, socket, message) {
  const rid = String(nextRid++);
  await hub.webSocketMessage(socket, JSON.stringify({ ...message, rid }));
  return socket.received.find((reply) => reply.rid === rid);
}

async function makeFriends(hub, ash, misty) {
  const code = misty.last('state').me.code;
  await ask(hub, ash, { t: 'add', code });
  await ask(hub, misty, { t: 'accept', uid: 'ash' });
}

test('a bad token is turned away before anything else', async () => {
  const hub = createHub();
  const socket = new FakeSocket();
  hub.ctx.acceptWebSocket(socket);
  socket.serializeAttachment({ uid: null, network: '', name: '', trainer: '', lastSayAt: 0 });
  await hub.webSocketMessage(socket, JSON.stringify({ t: 'hello', token: 'forged' }));
  assert.equal(socket.readyState, CLOSED);
});

test('players on the same network see each other nearby and can become friends with a tap', async () => {
  const hub = createHub();
  const ash = await join(hub, 'ash', '203.0.113.7');
  const misty = await join(hub, 'misty', '203.0.113.7');
  const brock = await join(hub, 'brock', '198.51.100.1');
  assert.deepEqual(ash.last('nearby').players.map((player) => player.uid), ['misty']);
  assert.equal(brock.last('nearby').players.length, 0);
  assert.equal((await ask(hub, brock, { t: 'add', uid: 'ash' })).error, 'not-found');   // không cùng mạng thì không thấy uid
  assert.equal((await ask(hub, ash, { t: 'add', uid: 'misty' })).status, 'sent');
  assert.equal(misty.last('state').friends[0].status, 'received');
  await ask(hub, misty, { t: 'accept', uid: 'ash' });
  assert.deepEqual(ash.last('state').friends.map(({ uid, status, online }) => ({ uid, status, online })), [{ uid: 'misty', status: 'friend', online: true }]);
});

test('friends chat live, unread messages count up, and spam is slowed down', async () => {
  const hub = createHub();
  const ash = await join(hub, 'ash'), misty = await join(hub, 'misty');
  await makeFriends(hub, ash, misty);
  const sent = await ask(hub, ash, { t: 'say', uid: 'misty', kind: 'text', body: 'Pikachu, I choose you!' });
  assert.equal(sent.t, 'done');
  assert.equal(misty.last('message').message.body, 'Pikachu, I choose you!');
  assert.equal(misty.last('message').with, 'ash');
  assert.equal(misty.last('state').friends[0].unread, 1);
  assert.equal((await ask(hub, ash, { t: 'say', uid: 'misty', kind: 'text', body: 'again' })).error, 'too-fast');
  await ask(hub, misty, { t: 'read', uid: 'ash' });
  assert.equal(misty.last('state').friends[0].unread, 0);
  assert.equal((await ask(hub, misty, { t: 'history', uid: 'ash' })).messages.length, 1);
});

test('invitations reach friends and nearby players, and answers come back', async () => {
  const hub = createHub();
  const ash = await join(hub, 'ash', 'home'), misty = await join(hub, 'misty'), brock = await join(hub, 'brock', 'home'), gary = await join(hub, 'gary');
  await makeFriends(hub, ash, misty);
  await ask(hub, ash, { t: 'invite', uid: 'misty', kind: 'battle', code: 'ABC123' });
  assert.deepEqual(misty.last('invite'), { t: 'invite', uid: 'ash', name: 'ASH', trainer: 'red', kind: 'battle', code: 'ABC123' });
  await ask(hub, misty, { t: 'answer', uid: 'ash', kind: 'battle', code: 'ABC123', accept: true });
  assert.equal(ash.last('answer').accept, true);
  await ask(hub, ash, { t: 'invite', uid: 'brock', kind: 'trade', code: 'XYZ789' });
  assert.equal(brock.last('invite').kind, 'trade');
  assert.equal((await ask(hub, ash, { t: 'invite', uid: 'gary', kind: 'battle', code: 'ABC123' })).error, 'not-friends');
  assert.equal((await ask(hub, ash, { t: 'invite', uid: 'misty', kind: 'battle', code: 'bad' })).error, 'bad-invite');
  assert.equal((await ask(hub, ash, { t: 'invite', uid: 'nobody', kind: 'battle', code: 'ABC123' })).error, 'offline');
});

test('leaving the game shows you offline to friends and gone from nearby', async () => {
  const hub = createHub();
  const ash = await join(hub, 'ash', 'home'), misty = await join(hub, 'misty', 'home');
  await makeFriends(hub, ash, misty);
  misty.readyState = CLOSED;
  await hub.webSocketClose(misty);
  assert.equal(ash.last('state').friends[0].online, false);
  assert.equal(ash.last('nearby').players.length, 0);
});

test('a gift waits on the server until the friend opens it', async () => {
  const hub = createHub();
  const ash = await join(hub, 'ash'), misty = await join(hub, 'misty');
  await makeFriends(hub, ash, misty);
  const sent = await ask(hub, ash, { t: 'gift', uid: 'misty', payload: '{"money":500}' });
  assert.equal(misty.last('state').gifts[0].id, sent.id);
  const opened = await ask(hub, misty, { t: 'claim', id: sent.id });
  assert.equal(opened.gift.payload, '{"money":500}');
  assert.equal(misty.last('state').gifts.length, 0);
  assert.equal((await ask(hub, misty, { t: 'claim', id: sent.id })).error, 'no-gift');
});
