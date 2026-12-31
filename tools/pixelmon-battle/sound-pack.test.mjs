import test from 'node:test';
import assert from 'node:assert/strict';
import { packSounds } from './sound-pack.mjs';

const sound = (name, ...bytes) => ({ name, bytes: Uint8Array.from(bytes) });

test('sounds are laid end to end and each one can be cut back out of its page', () => {
  const sounds = [sound('a', 1, 2, 3), sound('b', 4, 5), sound('c', 6, 7, 8, 9)];
  const { pages, index } = packSounds(sounds, 5);
  assert.deepEqual(index, { a: [0, 0, 3], b: [0, 3, 2], c: [1, 0, 4] });
  for (const { name, bytes } of sounds) {
    const [page, offset, length] = index[name];
    assert.deepEqual([...pages[page].subarray(offset, offset + length)], [...bytes]);
  }
});

test('a sound bigger than a page gets a page of its own', () => {
  const { pages, index } = packSounds([sound('small', 1), sound('big', 1, 2, 3, 4, 5, 6), sound('next', 7)], 4);
  assert.equal(pages.length, 3);
  assert.deepEqual(index.big, [1, 0, 6]);
  assert.deepEqual(index.next, [2, 0, 1]);
});
