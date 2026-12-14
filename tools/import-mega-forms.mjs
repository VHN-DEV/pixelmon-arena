// Dạng Mega cho các loài trong game (Mega Charizard X, Mega Gengar...), tiến hoá khi Pokémon cầm đúng đá Mega; cùng cách đó là
// dạng Nguyên thuỷ (Primal Kyogre, Primal Groudon: primal: true, "đá" là Blue Orb / Red Orb, tự trở về nguyên thuỷ khi ra trận):
//   - public/assets/sprites/pokemon-mega/<id>/   dải hoạt hình và icon.png như sprite thường; bản shiny trong <id>/shiny/
//   - public/assets/items/<đá>.png               icon đá Mega 30×30, cắt từ sheet icon Showdown giống tools/import-item-icons.mjs
//   - src/data/pokemon/mega-forms.js             PG.MEGA_FORMS: loài gốc, đá, tên, hệ, chỉ số và khung hình của từng dạng
// Nguồn: tên, hệ, chỉ số và đá lấy từ dữ liệu Showdown trong D:\Projects\pokemon (vendor/pokemon-showdown/dist/data);
// sprite động lấy từ PMD SpriteCollab (CC BY-NC 4.0), cùng commit với tools/import-sprite-variants.mjs.
// Dạng Mega mà SpriteCollab chưa có đủ sheet game cần (ACTIONS; Mega Venusaur, các Mega mới của Legends Z-A...) không có trường sprite:
// game vẽ nó bằng ảnh động Gen 5 như loài chưa có sheet PMD (tools/import-pokemon-portraits.mjs làm cả ảnh shiny và ảnh quay lưng).
// Loài gốc tìm theo tên Showdown (Meowstic-F là meowstic_f); loài gốc chưa có trong game (Floette-Eternal...) thì bỏ qua và in ra.
// Một viên đá có thể dùng cho nhiều dạng (Meowsticite cho Meowstic đực và cái, Tatsugirinite cho ba dạng Tatsugiri).
// Id dạng Mega đặt theo tên file sprite của Showdown (charizard-megax -> charizard_megax) để tools/import-pokemon-portraits.mjs tìm được ảnh.
// Chạy từ thư mục gốc, rồi chạy tools/import-form-items.mjs (bỏ đá tạm của dạng mới), tools/import-species-facts.mjs (cỡ trên bản đồ)
// và tools/import-pokemon-portraits.mjs (chân dung):
//   node tools/import-mega-forms.mjs [thư-mục-data-showdown]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ACTIONS, SHINY_KEY, exportSheets, downloadSpriteSheets, hasFullSheets, loadTracker } from './pmd-sprites.mjs';
import { readPng, writePng } from './png.mjs';
import { findEntry, showdownSpriteName } from './showdown-data.mjs';

const ROOT = process.cwd();
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon-mega');
const OUT_ICONS = path.join(ROOT, 'public/assets/items');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/mega-forms.js');
const ICON_SHEET = path.join(ROOT, 'tools/item-icons-source/showdown-itemicons-sheet.png');
const SHEET_CELL = 24;
const SHEET_COLUMNS = 16;
const ICON_SIZE = 30;

const require = createRequire(import.meta.url);
const { Items } = require(path.join(SHOWDOWN_DATA, 'items.js'));
const { Pokedex } = require(path.join(SHOWDOWN_DATA, 'pokedex.js'));

// Các loài và hệ trong game: nạp file dữ liệu như trình duyệt (chỉ cần window.PG)
globalThis.window = globalThis;
// dữ liệu game gọi PG.t lúc nạp; công cụ chỉ cần chữ tiếng Anh gốc
globalThis.PG = { t: (text) => text };
for (const f of ['src/data/base/game-data.js', 'src/data/regions/johto.js', 'src/data/pokemon/roster.js']) await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
// tên Showdown của loài (Meowstic-F, Tatsugiri-Droopy) -> id loài trong game
const speciesIdByShowdownName = Object.fromEntries(Object.entries(PG.SPECIES).map(([id, s]) => [findEntry(Pokedex, s.name).name, id]));

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const showdownId = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Tải AnimData.xml và các sheet game dùng của một nút SpriteCollab, cắt thành dải vào outDir; trả về metadata sprite
async function exportNode(node, keys, outDir, label) {
  return exportSheets(await downloadSpriteSheets(node, keys), outDir, label);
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

const tracker = await loadTracker();
const sheet = readPng(ICON_SHEET);
fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const lines = [], gen5Only = [], missingBase = [];
// [đá, tên loài gốc, tên dạng]: đá Mega ghi sẵn các cặp; quả cầu nguyên thuỷ chỉ ghi loài dùng nó, dạng là <loài>-Primal
const formsByItem = (item) => item.megaStone ? Object.entries(item.megaStone)
  : item.isPrimalOrb ? item.itemUser.map(baseName => [baseName, baseName + '-Primal']) : [];
for (const item of Object.values(Items)) {
  for (const [baseName, megaName] of formsByItem(item)) {
    const from = speciesIdByShowdownName[baseName];
    if (!from) { missingBase.push(`${megaName} from ${baseName}`); continue; }
    const mega = Pokedex[showdownId(megaName)];
    assert.ok(mega, `${megaName}: not in the Showdown Pokédex`);
    // tên dạng trên SpriteCollab: "Mega", "Mega_X", "Primal"...
    const formName = mega.forme.replace(/-/g, '_');
    const species = tracker[String(mega.num).padStart(4, '0')];
    const [formKey, node] = Object.entries(species.subgroups).find(([, sub]) => sub.name === formName) || [];
    const id = showdownSpriteName(mega).replace(/-/g, '_');
    const keys = [String(mega.num).padStart(4, '0'), formKey];
    const sprite = hasFullSheets(node) ? await exportNode(node, keys, path.join(OUT_SPRITES, id), id) : null;
    if (!sprite) gen5Only.push(megaName);
    const shinyNode = sprite && node.subgroups[SHINY_KEY];
    const shinySprite = hasFullSheets(shinyNode) ? await exportNode(shinyNode, [...keys, SHINY_KEY], path.join(OUT_SPRITES, id, 'shiny'), id + ' shiny') : null;
    // chữ sau "Mega" trong tên dạng: X, Y của Charizard, Z của các Mega mới; dạng như "Droopy-Mega" thì tên loài gốc đã ghi dạng
    const megaLetter = /^Mega-?(.*)$/.exec(mega.forme)?.[1];
    const stone = slug(item.name);
    writeStoneIcon(sheet, stone, item.spritenum);
    const s = mega.baseStats;
    const form = {
      megaFrom: from, stone, stoneName: item.name,
      ...(item.isPrimalOrb && { primal: true }),
      dex: mega.num, name: item.isPrimalOrb ? `Primal ${PG.SPECIES[from].name}` : `Mega ${PG.SPECIES[from].name}${megaLetter ? ' ' + megaLetter : ''}`,
      types: mega.types.map(t => t.toLowerCase()),
      // khoá spd của game là Tốc độ (s.spe), Sp. Def của Showdown (s.spd) thành spDef, như tools/import-pixelmon-battle.mjs
      base: { hp: s.hp, atk: s.atk, def: s.def, spAtk: s.spa, spDef: s.spd, spd: s.spe },
      ...(sprite && { sprite }), ...(shinySprite && { shinySprite }),
    };
    lines.push(`  ${id}: ${JSON.stringify(form)},`);
  }
}

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-mega-forms.mjs from Showdown data and PMD SpriteCollab: edit the tool, not this file.
// megaFrom: loài hoá Mega khi cầm đá stone (primal: dạng Nguyên thuỷ, stone là quả cầu); sprite như trong roster.js, sheet ở public/assets/sprites/pokemon-mega/<id>/,
// không có sprite thì vẽ bằng ảnh động Gen 5 (public/assets/portraits); shinySprite: bản shiny trong thư mục con shiny/.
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
  if (form.sprite) {
    for (const key of Object.keys(ACTIONS)) assert.ok(form.sprite[key], `${id}: no ${key} sprite`);
    assert.ok(fs.existsSync(path.join(OUT_SPRITES, id, 'icon.png')), `${id}: no icon.png`);
  }
  assert.ok(fs.existsSync(path.join(OUT_ICONS, form.stone + '.png')), `${id}: no ${form.stone} icon`);
}
// một viên đá dùng cho nhiều dạng thì mỗi loài gốc chỉ một dạng, để Pokémon cầm đá biết hoá thành dạng nào
const formsByStone = Object.groupBy(Object.values(PG.MEGA_FORMS), form => form.stone);
for (const [stone, forms] of Object.entries(formsByStone)) {
  assert.equal(new Set(forms.map(form => form.megaFrom)).size, forms.length, `${stone}: two forms for the same species`);
}
console.log(`${lines.length} Mega forms -> ${path.relative(ROOT, OUT_DATA)}, sprites -> ${path.relative(ROOT, OUT_SPRITES)}`);
console.log(`drawn from Gen 5 images (SpriteCollab has no full sprite yet): ${gen5Only.join(', ')}`);
console.log(`skipped (base species not in the game): ${missingBase.join(', ')}`);
