// Cắt sheet sprite kiểu PMD (AnimData.xml + <Tên>-Anim.png) thành các dải game vẽ: dùng chung cho import-pixelmon-battle.mjs và import-sprite-variants.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readPng, writePng } from './png.mjs';
import { findEntry, loadPokedex, toShowdownId } from './showdown-data.mjs';
import { SHOWDOWN_SPECIES } from './roster-species.mjs';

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

// tracker.json của SpriteCollab: khoá là số dex 4 chữ số; nút loài giữ sheet của dạng gốc, nhánh con 0000 là dạng gốc
// (trong đó 0000 bản thường, 0001 bản shiny; con cái là nhánh 0002 của từng bản), các nhánh khác là dạng có tên (Alola, Mega_X...)
const TRACKER_DEX_DIGITS = 4;
export const BASE_FORM_KEY = '0000', SHINY_KEY = '0001', FEMALE_KEY = '0002';
// dạng con cái của Showdown ghi "-F" (Meowstic-F, Indeedee-F)
const FEMALE_FORME = 'f';

let trackerCache;
export async function loadTracker() {
  return trackerCache ||= JSON.parse(fs.readFileSync(await downloadSpriteCollab('tracker.json'), 'utf8'));
}

// Đường nhánh (các khoá) của một mục Pokédex Showdown trong tracker.json: loài theo số dex, dạng theo tên nhánh con
// (bỏ dấu, không phân biệt hoa thường); null nếu SpriteCollab không có
export function findTrackerKeys(tracker, entry) {
  const dex = String(entry.num).padStart(TRACKER_DEX_DIGITS, '0');
  if (!tracker[dex]) return null;
  if (!entry.forme) return [dex];
  const wanted = toShowdownId(entry.forme);
  if (wanted === FEMALE_FORME) return [dex, BASE_FORM_KEY, BASE_FORM_KEY, FEMALE_KEY];
  const named = Object.entries(tracker[dex].subgroups || {}).filter(([, form]) => form.name);
  // tên SpriteCollab có khi dài hơn (Pikachu-Original là "Original_Cap"), nên khớp đúng tên trước rồi mới khớp phần đầu
  const match = named.find(([, form]) => toShowdownId(form.name) === wanted)
    || named.find(([, form]) => toShowdownId(form.name).startsWith(wanted) || wanted.startsWith(toShowdownId(form.name)));
  return match ? [dex, match[0]] : null;
}

// Nút của một đường nhánh; null nếu không có
export function findTrackerNode(tracker, keys) {
  return (keys && keys.slice(1).reduce((node, key) => node?.subgroups?.[key], tracker[keys[0]])) || null;
}

// Đủ sheet cho mọi hành động game vẽ (mỗi hành động có ít nhất một tên anim trong ACTIONS)
export function hasFullSheets(node) {
  const anims = Object.keys(node?.sprite_files || {});
  return Object.values(ACTIONS).every(names => names.some(name => anims.includes(name)));
}

// Tải AnimData.xml và các sheet game dùng của một nút về cùng một thư mục; trả về thư mục đó
export async function downloadSpriteSheets(node, keys) {
  const dir = ['sprite', ...keys].join('/');
  await downloadSpriteCollab(dir + '/AnimData.xml');
  for (const name of ANIM_NAMES) if (name in node.sprite_files) await downloadSpriteCollab(`${dir}/${name}-Anim.png`);
  return path.join(SPRITECOLLAB_CACHE_DIR, dir);
}

// Loài lấy sheet thường trên SpriteCollab thay cho tools/pixelmon-battle-source: pixelmon-battle dùng Gyarados đỏ (bản shiny) làm Gyarados thường,
// game lấy bản xanh để bản đỏ thành shiny như trong phim. Loài pixelmon-battle không có (SHOWDOWN_SPECIES, roster-species.mjs) cũng lấy ở đó.
const SPRITECOLLAB_NORMAL_SPRITES = ['Gyarados'];

let pokedex;
// Thư mục sheet sprite thường của một loài (name: tên loài trong game; dex: thư mục của nó trong pixelmon-battle).
// Loài lấy sheet SpriteCollab thì tải về máy lần đầu (SPRITECOLLAB_CACHE_DIR); null nếu SpriteCollab chưa có đủ sheet
// (loài đó đứng trên bản đồ bằng ảnh động Gen 5, tools/import-pokemon-portraits.mjs).
export async function speciesSpriteDir(root, name, dex) {
  if (!SPRITECOLLAB_NORMAL_SPRITES.includes(name) && !SHOWDOWN_SPECIES.includes(name)) return path.join(root, 'tools/pixelmon-battle-source/assets/sprites', dex);
  const entry = findEntry(pokedex ||= loadPokedex(), name);
  assert.ok(entry, `${name}: not in the Showdown data`);
  const tracker = await loadTracker(), keys = findTrackerKeys(tracker, entry), node = findTrackerNode(tracker, keys);
  return hasFullSheets(node) ? downloadSpriteSheets(node, keys) : null;
}

// Sheets exported per species, with the pixelmon-battle animations to use, first available wins.
export const ACTIONS = { idle: ['Idle', 'Walk'], walk: ['Walk'], attack: ['Attack'], shoot: ['Shoot', 'Attack'], charge: ['Charge', 'Shoot', 'Attack'], hurt: ['Hurt'] };
// Sheets only some species have; the game falls back when one is missing (no Faint: held Hurt frame and a tilt, as pixelmon-battle does).
export const OPTIONAL_ACTIONS = { faint: ['Faint'] };
// Tên anim SpriteCollab cần tải cho mọi hành động trên
const ANIM_NAMES = [...new Set(Object.values({ ...ACTIONS, ...OPTIONAL_ACTIONS }).flat())];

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
// label: names the species in assertion messages. variant: sheet của biến thể ngoại hình (sprite-variants.js), chỉ bắt buộc idle;
// thiếu hành động nào thì game vẽ hành động đó bằng sprite thường (pokemon.js spriteForAnim).
export function exportSheets(srcDir, outDir, label, variant = false) {
  const get = readAnims(srcDir);
  fs.mkdirSync(outDir, { recursive: true });
  const sprite = {};
  for (const [key, names] of Object.entries({ ...ACTIONS, ...OPTIONAL_ACTIONS })) {
    const a = names.map(get).find(Boolean);
    if (!a && OPTIONAL_ACTIONS[key]) continue;
    if (!a && variant && key !== 'idle') { console.log(`${label}: no ${names.join('/')} sprite, drawn with the normal one`); continue; }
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
