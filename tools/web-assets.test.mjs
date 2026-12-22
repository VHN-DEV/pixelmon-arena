import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prunePixelmonBattleFiles } from './web-assets.mjs';

test('the web build drops off-web battle engine files and the images on their packed pages', () => {
  const pbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-'));
  const files = ['sprites/25.pack.0.png', 'sprites/25.pack.1.png', 'sprites/150.pack.0.png', 'sounds/mew.ogg'];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(pbDir, file)), { recursive: true });
    fs.writeFileSync(path.join(pbDir, file), '');
  }
  fs.writeFileSync(path.join(pbDir, 'packs.json'), JSON.stringify({
    'pb/sprites/25': { pages: 2, images: { 'a.png': [0, 0, 0, 8, 8], 'b.png': [1, 0, 0, 8, 8] } },
    'pb/sprites/150': { pages: 1, images: { 'c.png': [0, 0, 0, 8, 8] } },
  }));

  const removed = prunePixelmonBattleFiles(pbDir, ['sprites/25.pack.1.png', 'sprites/150.pack.0.png', 'sounds/mew.ogg']);

  assert.equal(removed, 3);
  assert.deepEqual(files.filter((file) => fs.existsSync(path.join(pbDir, file))), ['sprites/25.pack.0.png']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pbDir, 'packs.json'), 'utf8')), {
    'pb/sprites/25': { pages: 2, images: { 'a.png': [0, 0, 0, 8, 8] } },
  });
  fs.rmSync(pbDir, { recursive: true });
});
