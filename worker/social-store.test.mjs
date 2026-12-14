import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SocialStore, SocialError } from './social-store.js';
import { KEPT_MESSAGES, MAX_WAITING_GIFTS } from '../src/features/social/social-rules.js';

// Bộ nhớ giả giống ctx.storage của Durable Object: get một khoá hay một mảng khoá, put một khoá hay một object nhiều khoá
function createStorage() {
  const data = new Map();
  const copy = (value) => (value === undefined ? undefined : structuredClone(value));
  return {
    data,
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

async function createStoreWithPlayers(...uids) {
  let clock = 1000, seed = 0;
  const store = new SocialStore(createStorage(), {
    now: () => clock++,
    randomValues: (count) => Uint32Array.from({ length: count }, () => seed++),
  });
  for (const uid of uids) await store.saveProfile(uid, { name: uid.toUpperCase(), trainer: 'red' });
  return store;
}

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (error) => error instanceof SocialError && error.code === code);
}

test('every player gets their own friend code that finds them', async () => {
  const store = await createStoreWithPlayers('ash', 'misty');
  const ash = await store.readProfile('ash'), misty = await store.readProfile('misty');
  assert.notEqual(ash.code, misty.code);
  assert.equal(await store.findUidByCode(misty.code), 'misty');
  // vào lại thì giữ mã cũ, chỉ đổi tên
  await store.saveProfile('ash', { name: 'Satoshi', trainer: 'red' });
  assert.deepEqual(await store.readProfile('ash'), { ...ash, name: 'Satoshi' });
});

test('a friend request waits until the other player accepts it', async () => {
  const store = await createStoreWithPlayers('ash', 'misty');
  assert.equal(await store.requestFriend('ash', 'misty'), 'sent');
  assert.equal((await store.describeFor('misty', new Set())).friends[0].status, 'received');
  await rejectsWith(store.readChat('ash', 'misty'), 'not-friends');
  assert.equal(await store.acceptFriend('misty', 'ash'), 'friend');
  const ashView = await store.describeFor('ash', new Set(['misty']));
  assert.deepEqual(ashView.friends.map(({ uid, name, status, online }) => ({ uid, name, status, online })),
    [{ uid: 'misty', name: 'MISTY', status: 'friend', online: true }]);
});

test('asking someone who already asked you makes you friends at once', async () => {
  const store = await createStoreWithPlayers('ash', 'brock');
  await store.requestFriend('brock', 'ash');
  assert.equal(await store.requestFriend('ash', 'brock'), 'friend');
});

test('bad friend requests are refused', async () => {
  const store = await createStoreWithPlayers('ash', 'misty');
  await rejectsWith(store.requestFriend('ash', 'ash'), 'self');
  await rejectsWith(store.requestFriend('ash', 'nobody'), 'not-found');
  await rejectsWith(store.acceptFriend('ash', 'misty'), 'no-request');
});

test('friends chat, unread messages count up until read, and only the latest messages are kept', async () => {
  const store = await createStoreWithPlayers('ash', 'misty');
  await store.requestFriend('ash', 'misty');
  await store.acceptFriend('misty', 'ash');
  await store.say('ash', 'misty', 'text', ' hello ');
  await store.say('ash', 'misty', 'sticker', 'pikachu');
  await rejectsWith(store.say('ash', 'misty', 'sticker', 'missingno'), 'bad-message');
  assert.equal((await store.describeFor('misty', new Set())).friends[0].unread, 2);
  assert.deepEqual((await store.readChat('misty', 'ash')).map((message) => message.body), ['hello', 'pikachu']);
  await store.markRead('misty', 'ash');
  assert.equal((await store.describeFor('misty', new Set())).friends[0].unread, 0);
  for (let i = 0; i < KEPT_MESSAGES + 5; i++) await store.say('misty', 'ash', 'text', `m${i}`);
  const chat = await store.readChat('ash', 'misty');
  assert.equal(chat.length, KEPT_MESSAGES);
  assert.equal(chat.at(-1).body, `m${KEPT_MESSAGES + 4}`);
});

test('removing a friend removes both sides and the chat', async () => {
  const store = await createStoreWithPlayers('ash', 'misty');
  await store.requestFriend('ash', 'misty');
  await store.acceptFriend('misty', 'ash');
  await store.say('ash', 'misty', 'text', 'bye');
  await store.removeFriend('misty', 'ash');
  assert.deepEqual((await store.describeFor('ash', new Set())).friends, []);
  assert.equal([...store.storage.data.keys()].some((key) => key.startsWith('chat:')), false);
});

test('gifts wait for the friend, who claims each one once', async () => {
  const store = await createStoreWithPlayers('ash', 'misty', 'brock');
  await store.requestFriend('ash', 'misty');
  await store.acceptFriend('misty', 'ash');
  await rejectsWith(store.sendGift('brock', 'misty', '{}'), 'not-friends');
  await rejectsWith(store.sendGift('ash', 'misty', ''), 'bad-gift');
  const gift = await store.sendGift('ash', 'misty', '{"money":100}');
  const waiting = (await store.describeFor('misty', new Set())).gifts;
  assert.deepEqual(waiting.map(({ id, fromName, payload }) => ({ id, fromName, payload })), [{ id: gift.id, fromName: 'ASH', payload: '{"money":100}' }]);
  assert.equal((await store.claimGift('misty', gift.id)).payload, '{"money":100}');
  await rejectsWith(store.claimGift('misty', gift.id), 'no-gift');
  for (let i = 0; i < MAX_WAITING_GIFTS; i++) await store.sendGift('ash', 'misty', '{}');
  await rejectsWith(store.sendGift('ash', 'misty', '{}'), 'their-gifts-full');
});
