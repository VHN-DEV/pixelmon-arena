import test from 'node:test';
import assert from 'node:assert/strict';
import { createPackedSoundFetch } from './pb-sound-packs.js';

const BASE = 'https://game.test/sub/';
const urlOf = (file) => BASE + 'pb/' + file;
const PAGE = Uint8Array.from([10, 11, 12, 13, 14, 15]);
const INDEX = { hit: [0, 2, 3] };

// máy chủ giả: honoursRange quyết định có trả đúng đoạn (206) hay cả tệp (200); ghi lại mọi lần gọi
function fakeServer(honoursRange) {
  const calls = [];
  const plainFetch = async (url, init = {}) => {
    calls.push(url);
    if (url.endsWith('sfx-packs.json')) return Response.json(INDEX);
    if (url.endsWith('sfx.pack.0.bin')) {
      const range = init.headers?.Range?.match(/bytes=(\d+)-(\d+)/);
      if (honoursRange && range) return new Response(PAGE.slice(+range[1], +range[2] + 1), { status: 206 });
      return new Response(PAGE);
    }
    return new Response('other', { status: 200 });
  };
  return { calls, fetch: createPackedSoundFetch(plainFetch, urlOf, BASE) };
}

const bytesOf = async (response) => [...new Uint8Array(await response.arrayBuffer())];

test('a packed sound comes back as its own bytes, with or without Range support', async () => {
  for (const honoursRange of [true, false]) {
    const server = fakeServer(honoursRange);
    assert.deepEqual(await bytesOf(await server.fetch('pb/audio/sfx/hit.mp3')), [12, 13, 14]);
  }
});

test('without Range support the whole page is downloaded only once', async () => {
  const server = fakeServer(false);
  await server.fetch('pb/audio/sfx/hit.mp3');
  await server.fetch('pb/audio/sfx/hit.mp3');
  assert.equal(server.calls.filter((url) => url.endsWith('.bin')).length, 1);
});

test('unknown sounds are not found and other requests go through untouched', async () => {
  const server = fakeServer(true);
  assert.equal((await server.fetch('pb/audio/sfx/missing.mp3')).status, 404);
  assert.equal(await (await server.fetch('pb/audio/music/clash.mp3')).text(), 'other');
  assert.ok(server.calls.includes('pb/audio/music/clash.mp3'));
});
