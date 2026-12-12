// Cắt sheet sprite kiểu PMD (AnimData.xml + <Tên>-Anim.png) thành các dải game vẽ: dùng chung cho import-pbranked.mjs và import-sprite-variants.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readPng, writePng } from './png.mjs';

// PMD SpriteCollab (github.com/PMDCollab/SpriteCollab, CC BY-NC 4.0) ghim ở một commit, dùng chung cho mọi công cụ đọc tracker.json hay tải sheet.
// Dời mốc ghim thì sheet có thể đổi (import-sprite-variants.mjs so từng byte với sprite thường game dùng): chạy lại tools/roster-census.mjs và các import-*, rồi xem lại ảnh.
export const SPRITECOLLAB_COMMIT = '939768a8b2b7576c22434c8fdccc88749e1e5b5e';
const SPRITECOLLAB_URL = `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/${SPRITECOLLAB_COMMIT}/`;
// File tải về giữ ở thư mục tạm của máy để chạy lại không phải tải lại (tracker.json khoảng 10 MB)
export const SPRITECOLLAB_CACHE_DIR = path.join(os.tmpdir(), 'pixelmon-spritecollab', SPRITECOLLAB_COMMIT);

// Đường dẫn file SpriteCollab đã tải về máy; null nếu SpriteCollab không có file đó (tracker liệt kê cả anim chỉ là CopyOf, không có sheet riêng)
export async function downloadSpriteCollab(relPath) {
  const file = path.join(SPRITECOLLAB_CACHE_DIR, relPath);
  if (fs.existsSync(file)) return file;
  const res = await fetch(SPRITECOLLAB_URL + relPath);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${relPath}: HTTP ${res.status}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

// Loài lấy sprite thường từ chỗ khác thay cho tools/pbranked-source: pbranked dùng Gyarados đỏ (bản shiny) làm Gyarados thường,
// game lấy bản xanh của SpriteCollab (cùng commit với import-sprite-variants.mjs) để bản đỏ thành shiny như trong phim.
// Loài pbranked không có (SHOWDOWN_SPECIES) cũng lấy sheet SpriteCollab cùng commit đó.
const SPRITE_OVERRIDES = {
  gyarados: 'tools/sprite-overrides/gyarados', kyogre: 'tools/sprite-overrides/kyogre', groudon: 'tools/sprite-overrides/groudon',
  charmander: 'tools/sprite-overrides/charmander', chikorita: 'tools/sprite-overrides/chikorita',
  cyndaquil: 'tools/sprite-overrides/cyndaquil', totodile: 'tools/sprite-overrides/totodile',
  bayleef: 'tools/sprite-overrides/bayleef', quilava: 'tools/sprite-overrides/quilava', croconaw: 'tools/sprite-overrides/croconaw',
};

// Loài pbranked không có: import-pbranked.mjs lấy chỉ số, hệ, chiêu từ dữ liệu Showdown (tên như Pokédex Showdown -> số dex),
// sheet sprite ở tools/sprite-overrides/<id> như trên
export const SHOWDOWN_SPECIES = { Kyogre: 382, Groudon: 383, Charmander: 4, Chikorita: 152, Cyndaquil: 155, Totodile: 158,
  Bayleef: 153, Quilava: 156, Croconaw: 159 };

// Thư mục sheet sprite thường của một loài (dex: thư mục của nó trong pbranked)
export function speciesSpriteDir(root, id, dex) {
  return path.join(root, SPRITE_OVERRIDES[id] || path.join('tools/pbranked-source/assets/sprites', dex));
}

// Sheets exported per species, with the pbranked animations to use, first available wins.
export const ACTIONS = { idle: ['Idle', 'Walk'], walk: ['Walk'], attack: ['Attack'], shoot: ['Shoot', 'Attack'], charge: ['Charge', 'Shoot', 'Attack'], hurt: ['Hurt'] };
// Sheets only some species have; the game falls back when one is missing (no Faint: held Hurt frame and a tilt, as pbranked does).
export const OPTIONAL_ACTIONS = { faint: ['Faint'] };

// Bounding box of the opaque pixels in one frame, in frame coordinates; null if the frame is empty.
function bbox(png, fx, fy, fw, fh) {
  let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    if (png.rgba[((fy + y) * png.w + fx + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

// ---------------------------------------------------------------- AnimData.xml
// Returns get(name) -> { file, fw, fh, durations } or null; CopyOf entries resolve to the anim they copy.
function readAnims(dir) {
  const xml = fs.readFileSync(path.join(dir, 'AnimData.xml'), 'utf8');
  const tag = (s, t) => (s.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1];
  const anims = {};
  for (const [, body] of xml.matchAll(/<Anim>([\s\S]*?)<\/Anim>/g)) {
    anims[tag(body, 'Name')] = { copyOf: tag(body, 'CopyOf'), fw: +tag(body, 'FrameWidth'), fh: +tag(body, 'FrameHeight'),
      durations: [...body.matchAll(/<Duration>(\d+)<\/Duration>/g)].map(m => +m[1]) };
  }
  const get = (name) => {
    const a = anims[name];
    if (!a) return null;
    if (a.copyOf) return get(a.copyOf);
    const file = [`${name}-Anim.png`, `v2${name}-Anim.png`].map(f => path.join(dir, f)).find(f => fs.existsSync(f));
    return file && { ...a, name, file };
  };
  return get;
}

// Writes one strip per action and icon.png from srcDir into outDir; returns the sprite metadata for roster.js.
// label: names the species in assertion messages.
export function exportSheets(srcDir, outDir, label) {
  const get = readAnims(srcDir);
  fs.mkdirSync(outDir, { recursive: true });
  const sprite = {};
  for (const [key, names] of Object.entries({ ...ACTIONS, ...OPTIONAL_ACTIONS })) {
    const a = names.map(get).find(Boolean);
    if (!a && OPTIONAL_ACTIONS[key]) continue;
    assert.ok(a, `${label}: no ${names.join('/')} sprite`);
    const png = readPng(a.file);
    assert.ok(png.w % a.fw === 0 && png.h % a.fh === 0, `${label} ${a.name}: sheet ${png.w}x${png.h} vs frame ${a.fw}x${a.fh}`);
    assert.equal(png.w / a.fw, a.durations.length, `${label} ${a.name}: frame count`);
    const rows = png.h / a.fh;
    assert.ok(rows === 1 || rows === 8, `${label} ${a.name}: ${rows} rows`);
    // Keep only the row the game draws: 7 (facing down-left; mirrored to face right) or the single one.
    const row = rows === 8 ? 7 : 0;
    writePng(path.join(outDir, key + '.png'), png.w, a.fh, png.rgba.subarray(row * a.fh * png.w * 4, (row + 1) * a.fh * png.w * 4));
    sprite[key] = [a.fw, a.fh, a.durations];
    if (key !== 'idle') continue;
    // The Pokémon's visible height and how far its middle sits from the frame centre
    // (frames are centred on where it stands).
    const side = bbox(png, 0, row * a.fh, a.fw, a.fh);
    assert.ok(side, `${label}: empty idle frame`);
    sprite.vis = side.y1 - side.y0 + 1;
    sprite.cy = (side.y0 + side.y1 + 1) / 2 - a.fh / 2;
    // UI icon: first idle frame facing the viewer, trimmed to the Pokémon and squared.
    const b = bbox(png, 0, 0, a.fw, a.fh);
    const n = Math.max(b.x1 - b.x0, b.y1 - b.y0) + 3, ox = Math.floor((n - (b.x1 - b.x0 + 1)) / 2), oy = Math.floor((n - (b.y1 - b.y0 + 1)) / 2);
    const icon = Buffer.alloc(n * n * 4);
    for (let y = b.y0; y <= b.y1; y++) png.rgba.copy(icon, ((y - b.y0 + oy) * n + ox) * 4, (y * png.w + b.x0) * 4, (y * png.w + b.x1 + 1) * 4);
    writePng(path.join(outDir, 'icon.png'), n, n, icon);
  }
  return sprite;
}
