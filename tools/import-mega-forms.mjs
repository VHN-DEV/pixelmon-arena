// Dạng Mega cho các loài trong game (Mega Charizard X, Mega Gengar...), tiến hoá khi Pokémon cầm đúng đá Mega; cùng cách đó là
// dạng Nguyên thuỷ (Primal Kyogre, Primal Groudon: primal: true, "đá" là Blue Orb / Red Orb, tự trở về nguyên thuỷ khi ra trận):
//   - public/assets/sprites/pokemon-mega/<id>/   dải hoạt hình và icon.png như sprite thường; bản shiny trong <id>/shiny/
//   - public/assets/items/<đá>.png               icon đá Mega 30×30, cắt từ sheet icon Showdown giống tools/import-item-icons.mjs
//   - src/data/pokemon/mega-forms.js             PG.MEGA_FORMS: loài gốc, đá, tên, hệ, chỉ số và khung hình của từng dạng
// Nguồn: tên, hệ, chỉ số và đá lấy từ dữ liệu Showdown trong D:\Projects\pokemon (vendor/pokemon-showdown/dist/data);
// sprite động lấy từ PMD SpriteCollab (CC BY-NC 4.0), cùng commit với tools/import-sprite-variants.mjs.
// Chỉ nhận dạng Mega mà SpriteCollab có đủ sheet game cần (ACTIONS); dạng còn thiếu (Mega Garchomp, Mega Venusaur...) bị bỏ qua và in ra.
// Id dạng Mega đặt theo tên file sprite của Showdown (charizard-megax -> charizard_megax) để tools/import-pokemon-portraits.mjs tìm được ảnh.
// Chạy từ thư mục gốc, rồi chạy tools/import-pokemon-portraits.mjs để có chân dung:
//   node tools/import-mega-forms.mjs [thư-mục-data-showdown]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ACTIONS, OPTIONAL_ACTIONS, exportSheets } from './pmd-sprites.mjs';
import { readPng, writePng } from './png.mjs';

const ROOT = process.cwd();
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const SPRITECOLLAB_COMMIT = '939768a8b2b7576c22434c8fdccc88749e1e5b5e';
const SOURCE_URL = `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/${SPRITECOLLAB_COMMIT}/`;
// dùng chung thư mục tải với import-sprite-variants.mjs để khỏi tải lại tracker.json (khoảng 10 MB)
const CACHE_DIR = path.join(os.tmpdir(), 'pixelmon-spritecollab', SPRITECOLLAB_COMMIT);
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon-mega');
const OUT_ICONS = path.join(ROOT, 'public/assets/items');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/mega-forms.js');
const ICON_SHEET = path.join(ROOT, 'tools/item-icons-source/showdown-itemicons-sheet.png');
const SHEET_CELL = 24;
const SHEET_COLUMNS = 16;
const ICON_SIZE = 30;
const ANIM_NAMES = [...new Set(Object.values({ ...ACTIONS, ...OPTIONAL_ACTIONS }).flat())];
// nhánh con của một dạng trên SpriteCollab chứa bản shiny
const SHINY_KEY = '0001';

const require = createRequire(import.meta.url);
const { Items } = require(path.join(SHOWDOWN_DATA, 'items.js'));
const { Pokedex } = require(path.join(SHOWDOWN_DATA, 'pokedex.js'));

// Các loài và hệ trong game: nạp file dữ liệu như trình duyệt (chỉ cần window.PG)
globalThis.window = globalThis;
// dữ liệu game gọi PG.t lúc nạp; công cụ chỉ cần chữ tiếng Anh gốc
globalThis.PG = { t: (text) => text };
for (const f of ['src/data/base/game-data.js', 'src/data/regions/johto.js', 'src/data/pokemon/roster.js']) await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
const speciesIdByName = Object.fromEntries(Object.entries(PG.SPECIES).map(([id, s]) => [s.name, id]));

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const showdownId = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Đường dẫn file đã tải; null nếu SpriteCollab không có file đó (tracker liệt kê cả anim chỉ là CopyOf, không có sheet riêng)
async function download(relPath) {
  const file = path.join(CACHE_DIR, relPath);
  if (fs.existsSync(file)) return file;
  const res = await fetch(SOURCE_URL + relPath);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${relPath}: HTTP ${res.status}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

// Nút SpriteCollab có đủ sheet cho mọi hành động bắt buộc không (mỗi hành động cần ít nhất một anim trong danh sách của nó)
const hasAllActions = (node) => !!node && Object.values(ACTIONS).every(names => names.some(name => name in node.sprite_files));

// Tải AnimData.xml và các sheet game dùng của một nút về cùng một thư mục, cắt thành dải vào outDir; trả về metadata sprite
async function exportNode(node, keys, outDir, label) {
  const dir = ['sprite', ...keys].join('/');
  await download(dir + '/AnimData.xml');
  for (const name of ANIM_NAMES) if (name in node.sprite_files) await download(`${dir}/${name}-Anim.png`);
  return exportSheets(path.join(CACHE_DIR, dir), outDir, label);
}

// Icon 30×30 của ô cellIndex trên sheet icon Showdown, thêm viền trong suốt cho bằng cỡ icon PokeAPI
function writeStoneIcon(sheet, id, cellIndex) {
  const left = (cellIndex % SHEET_COLUMNS) * SHEET_CELL, top = Math.floor(cellIndex / SHEET_COLUMNS) * SHEET_CELL;
  const padding = (ICON_SIZE - SHEET_CELL) / 2;
  assert.ok(top + SHEET_CELL <= sheet.h, `${id}: cell ${cellIndex} is outside the sheet`);
  const icon = Buffer.alloc(ICON_SIZE * ICON_SIZE * 4);
  for (let y = 0; y < SHEET_CELL; y++) {
    const from = ((top + y) * sheet.w + left) * 4;
    sheet.rgba.copy(icon, ((y + padding) * ICON_SIZE + padding) * 4, from, from + SHEET_CELL * 4);
  }
  assert.ok(icon.some((value, i) => i % 4 === 3 && value > 0), `${id}: cell ${cellIndex} is empty`);
  writePng(path.join(OUT_ICONS, id + '.png'), ICON_SIZE, ICON_SIZE, icon);
}

const tracker = JSON.parse(fs.readFileSync(await download('tracker.json'), 'utf8'));
const sheet = readPng(ICON_SHEET);
fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const lines = [], skipped = [];
// [đá, tên loài gốc, tên dạng]: đá Mega ghi sẵn các cặp; quả cầu nguyên thuỷ chỉ ghi loài dùng nó, dạng là <loài>-Primal
const formsByItem = (item) => item.megaStone ? Object.entries(item.megaStone)
  : item.isPrimalOrb ? item.itemUser.map(baseName => [baseName, baseName + '-Primal']) : [];
for (const item of Object.values(Items)) {
  for (const [baseName, megaName] of formsByItem(item)) {
    const from = speciesIdByName[baseName];
    if (!from) continue;
    const mega = Pokedex[showdownId(megaName)];
    assert.ok(mega, `${megaName}: not in the Showdown Pokédex`);
    // tên dạng trên SpriteCollab: "Mega", "Mega_X", "Primal"...
    const formName = mega.forme.replace(/-/g, '_');
    const species = tracker[String(mega.num).padStart(4, '0')];
    const [formKey, node] = Object.entries(species.subgroups).find(([, sub]) => sub.name === formName) || [];
    if (!hasAllActions(node)) { skipped.push(megaName); continue; }
    const id = `${from}_${showdownId(mega.forme)}`;
    const keys = [String(mega.num).padStart(4, '0'), formKey];
    const sprite = await exportNode(node, keys, path.join(OUT_SPRITES, id), id);
    const shinyNode = node.subgroups[SHINY_KEY];
    const shinySprite = hasAllActions(shinyNode) ? await exportNode(shinyNode, [...keys, SHINY_KEY], path.join(OUT_SPRITES, id, 'shiny'), id + ' shiny') : null;
    const stone = slug(item.name);
    writeStoneIcon(sheet, stone, item.spritenum);
    const s = mega.baseStats;
    const form = {
      megaFrom: from, stone, stoneName: item.name,
      ...(item.isPrimalOrb && { primal: true }),
      dex: mega.num, name: item.isPrimalOrb ? `Primal ${baseName}` : `Mega ${baseName}${mega.forme.replace(/^Mega-?/, ' ').trimEnd()}`,
      types: mega.types.map(t => t.toLowerCase()),
      // khoá spd của game là Tốc độ (s.spe), Sp. Def của Showdown (s.spd) thành spDef, như tools/import-pbranked.mjs
      base: { hp: s.hp, atk: s.atk, def: s.def, spAtk: s.spa, spDef: s.spd, spd: s.spe },
      sprite, ...(shinySprite && { shinySprite }),
    };
    lines.push(`  ${id}: ${JSON.stringify(form)},`);
  }
}

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-mega-forms.mjs from Showdown data and PMD SpriteCollab: edit the tool, not this file.
// megaFrom: loài hoá Mega khi cầm đá stone (primal: dạng Nguyên thuỷ, stone là quả cầu); sprite như trong roster.js, sheet ở public/assets/sprites/pokemon-mega/<id>/;
// shinySprite: bản shiny trong thư mục con shiny/ (không có trường này thì dạng Mega đó chưa có bản shiny).
window.PG = window.PG || {};

PG.MEGA_FORMS = {
${lines.join('\n')}
};
`);

// ---------------------------------------------------------------- self-check
delete PG.MEGA_FORMS;
await import('file:///' + OUT_DATA.replace(/\\/g, '/'));
for (const [id, form] of Object.entries(PG.MEGA_FORMS)) {
  assert.ok(PG.SPECIES[form.megaFrom], `${id}: unknown species ${form.megaFrom}`);
  assert.ok(!PG.SPECIES[id], `${id}: clashes with a species id`);
  assert.ok(form.types.every(t => t in PG.TYPES), `${id}: unknown type in ${form.types}`);
  assert.equal(Object.keys(form.base).length, 6, `${id}: needs 6 base stats`);
  for (const key of Object.keys(ACTIONS)) assert.ok(form.sprite[key], `${id}: no ${key} sprite`);
  assert.ok(fs.existsSync(path.join(OUT_SPRITES, id, 'icon.png')), `${id}: no icon.png`);
  assert.ok(fs.existsSync(path.join(OUT_ICONS, form.stone + '.png')), `${id}: no ${form.stone} icon`);
}
console.log(`${lines.length} Mega forms -> ${path.relative(ROOT, OUT_DATA)}, sprites -> ${path.relative(ROOT, OUT_SPRITES)}`);
console.log(`skipped (SpriteCollab has no full sprite yet): ${skipped.join(', ')}`);
