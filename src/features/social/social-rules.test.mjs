import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FRIEND_CODE_LENGTH, MAX_MESSAGE_CHARS, createFriendCode, normalizeFriendCode, cleanName, readMessage, findPairKey, findNetworkKey,
} from './social-rules.js';

test('friend codes are easy to read aloud and typed codes are tidied up', () => {
  const code = createFriendCode(new Uint32Array(FRIEND_CODE_LENGTH).map((_, i) => i * 7));
  assert.equal(code.length, FRIEND_CODE_LENGTH);
  assert.doesNotMatch(code, /[O0I1L]/);
  assert.equal(normalizeFriendCode(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `), code);
  assert.equal(normalizeFriendCode('ABCD'), '');
  assert.equal(normalizeFriendCode('ABCDEFG0'), '');
  assert.equal(normalizeFriendCode(null), '');
});

test('messages are one tidy line, stickers only from the list', () => {
  assert.deepEqual(readMessage('text', '  hi\n\nthere  '), { kind: 'text', body: 'hi there' });
  assert.equal(readMessage('text', '   '), null);
  assert.equal(readMessage('text', 'x'.repeat(500)).body.length, MAX_MESSAGE_CHARS);
  assert.deepEqual(readMessage('sticker', 'pikachu'), { kind: 'sticker', body: 'pikachu' });
  assert.equal(readMessage('sticker', 'missingno'), null);
  assert.equal(readMessage('html', '<b>'), null);
  assert.equal(cleanName('Ash\u0000Ketchum'.padEnd(40, '!')).length, 24);
});

test('a pair of players has one key whoever sends', () => {
  assert.equal(findPairKey('b', 'a'), findPairKey('a', 'b'));
});

test('devices on the same home network share a network key', () => {
  assert.equal(findNetworkKey('203.0.113.7'), '203.0.113.7');
  assert.equal(findNetworkKey('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(findNetworkKey('2001:db8:85a3:12::8a2e:370:7334'), '2001:db8:85a3:12');
  assert.equal(findNetworkKey('2001:0db8:85a3:0012:1111:2222:3333:4444'), findNetworkKey('2001:db8:85a3:12::1'));
  assert.equal(findNetworkKey('2001:db8::1'), '2001:db8:0:0');
  assert.equal(findNetworkKey(''), '');
  assert.equal(findNetworkKey('not an ip'), '');
});
