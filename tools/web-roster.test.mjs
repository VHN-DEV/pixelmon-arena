// Danh sách loài của bản web (src/data/pokemon/web-roster.json, tools/pick-web-roster.mjs) phải: giữ trọn cả họ, để Pokémon trên web
// không tiến hoá hay đổi dạng ra loài thiếu ảnh; có mọi loài code game gọi đích danh (starter, gym, sticker...); và giữ bản web
// dưới giới hạn file của gói Free Cloudflare. Hỏng test nào thì chạy lại: node tools/pick-web-roster.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ALL_SPECIES, WEB_ROSTER_FILE, countWebFiles, listLinkedSpecies, listNamedSpecies } from './pick-web-roster.mjs';
import { CLOUDFLARE_FREE_FILE_LIMIT } from './web-assets.mjs';

// file vite tạo thêm ngoài public/: index.html, bundle JS/CSS, offline-files.json; dư nhiều cho chắc
const BUILD_OUTPUT_FILES = 50;
const kept = new Set(JSON.parse(fs.readFileSync(WEB_ROSTER_FILE, 'utf8')));

test('every species on the web roster still exists', () => {
  for (const id of kept) assert.ok(ALL_SPECIES[id], `${id} is not a species any more`);
});

test('the web roster keeps whole families', () => {
  for (const id of Object.keys(ALL_SPECIES)) {
    for (const other of listLinkedSpecies(id)) assert.equal(kept.has(other), kept.has(id), `${id} and ${other} must both be on the web or both off`);
  }
});

test('every species the game code names is on the web', () => {
  for (const id of listNamedSpecies()) assert.ok(kept.has(id), `${id} is used by the game but not on the web`);
});

test("the web build stays under Cloudflare's free file limit", () => {
  const files = countWebFiles([...kept]) + BUILD_OUTPUT_FILES;
  assert.ok(files <= CLOUDFLARE_FREE_FILE_LIMIT, `about ${files} files, over the ${CLOUDFLARE_FREE_FILE_LIMIT} limit`);
});
