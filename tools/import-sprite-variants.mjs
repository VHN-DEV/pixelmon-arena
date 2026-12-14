// Ngoại hình khác của từng loài (con cái khác con đực, như Pikachu cái đuôi hình trái tim; bản shiny khác màu, như Gyarados đỏ trong phim):
//   - public/assets/sprites/pokemon-variants/<id>/<biến thể>/  dải hoạt hình và icon.png (thiếu Faint thì game vẽ Faint của bản thường)
//   - src/data/pokemon/sprite-variants.js                     PG.SPRITE_VARIANTS: loài nào có biến thể nào, kèm khung hình của nó
// Nguồn: PMD SpriteCollab (github.com/PMDCollab/SpriteCollab, CC BY-NC 4.0), nơi sprite thường của pixelmon-battle được lấy ra, ghim ở một commit.
// Chỉ nhận biến thể của loài mà sheet dáng đứng (Idle-Anim.png, thiếu thì Walk-Anim.png như ACTIONS.idle) bản thường trên SpriteCollab giống từng byte với sprite thường game dùng (speciesSpriteDir)
// (cùng bản vẽ); không khớp thì bỏ qua và in ra, trừ loài có trong RECOLOURED_SHINY (bản shiny tự đổi màu từ sprite thường).
// File tải về được giữ ở thư mục tạm của máy để chạy lại không phải tải lại.
// Chạy từ thư mục gốc: node tools/import-sprite-variants.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ACTIONS, SHINY_KEY, exportSheets, hasFullSheets, speciesSpriteDir, downloadSpriteCollab as download, downloadSpriteSheets, loadTracker } from './pmd-sprites.mjs';
import { SHOWDOWN_SPECIES } from './roster-species.mjs';
import { findEntry, loadPokedex, toShowdownId } from './showdown-data.mjs';
import { readPng, writePng } from './png.mjs';

const ROOT = process.cwd();
const Pokedex = loadPokedex();
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon-variants');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/sprite-variants.js');
// biến thể -> đường dẫn con tính từ dạng (form) của loài trên SpriteCollab
const VARIANTS = { female: ['0000', '0002'], shiny: ['0001'], 'female-shiny': ['0001', '0002'] };
// dạng cái riêng (Meowstic-F, import-pixelmon-battle.mjs femaleForm): sheet thường là sheet cái của loài gốc, bản shiny là sheet cái shiny
// (<dex>/0000/0001/0002); loài gốc không còn biến thể cái vì con cái mang dạng đó
const FEMALE_FORME = 'F', FEMALE_SHINY_KEYS = ['0000', ...VARIANTS['female-shiny']], FEMALE_VARIANTS = new Set(['female', 'female-shiny']);
// Loài mà SpriteCollab không có bản vẽ game dùng (Charizard của pixelmon-battle là bản vẽ cũ, Wailord là bản phóng to riêng,
// Pyroar là bản vẽ lại v2 của pixelmon-battle) hoặc không có bản shiny (Simipour, Carracosta, Brute Bonnet, Iron Jugulis):
// bản shiny đổi màu từ sheet thường, chỉnh tay theo sprite shiny Gen 5. palette: màu thường -> màu shiny, phải có đủ mọi màu của sheet;
// hueShift thay cho palette khi sheet có quá nhiều màu để liệt kê (Simipour tô bóng mịn, hàng chục nghìn màu), xem shiftHue.
// Lửa giữ nguyên (nếu có): điểm ảnh mang màu trong flameColours cách một điểm flameCore không quá FLAME_RADIUS thì không đổi.
const RECOLOURED_SHINY = {
  charizard: {
    palette: {
      '802005': '3f3f47', d44a0c: '5f5f67', ff811b: '7f7787', ffac45: 'a39bab', // thân cam -> xám
      '002959': '5f1020', '005580': '971f37', '107fac': 'c8405a', // cánh và mắt xanh -> đỏ
      dec657: 'd1bc9a', fced91: 'f0e3ba', a67423: '9b946c', // bụng vàng -> kem
      '000000': '000000', ffffff: 'ffffff', b0b8c0: 'b0b8c0', c80100: 'c80100',
    },
    flameCore: 'c80100',
    flameColours: ['802005', 'd44a0c', 'ff811b', 'ffac45', 'fced91'],
  },
  wailord: {
    palette: {
      '7fcfff': 'cd9ce6', '1f9fe7': 'a473c5', '0067b7': '834293', '00509f': '6a2a80', '00407f': '5a2073', // thân xanh -> tím
      d7dfdf: 'd7dfdf', afb7bf: 'afb7bf', ffffff: 'ffffff', '7f8f97': '7f8f97', '000000': '000000', // bụng và mắt giữ nguyên
      f7afbf: 'f7afbf', d7778f: 'd7778f', ef8f9f: 'ef8f9f', c75f7f: 'c75f7f', '8f2f4f': '8f2f4f', '6f1f3f': '6f1f3f', // miệng giữ nguyên
    },
  },
  pyroar: {
    palette: {
      dc3a2f: 'c43c58', dc342d: 'c43656', de332c: 'c63555', a82b29: '972c47', '551515': '49162a', // bờm đỏ -> đỏ hồng
      f7cd4b: 'ecd073', e1ae2c: 'e9bd4b', e2ae2d: 'eabd4c', '95732e': 'b58f40', // bờm vàng -> vàng nhạt
      '634936': 'b59951', '483024': '7a6635', '37281e': '695e2f', '4d392b': '7f6f3c', '5e3820': '906e31', '594841': 'ab985c',
      '804e2b': 'a06a3d', '8e6147': 'ae7d59', // thân nâu -> vàng nâu
      dfc17b: 'f5df96', c09456: 'b9ac69', ac7b52: 'a59365', bd865f: 'b69e72', // mặt và chân -> kem
      '3c92a0': 'e71814', // mắt xanh -> đỏ
      '000000': '000000', e8e8f8: 'e8e8f8', '323334': '323334', '525252': '525252',
    },
  },
  simipour: { hueShift: { from: [165, 225], by: 38, minSaturation: 0.2, saturation: 0.6 } }, // lông xanh dương -> xanh tím
  carracosta: {
    palette: {
      '6a7887': '28464e', '2f3a45': '0e2124', '444c58': '132b2f', '536575': '194444', '202932': '001011', '021533': '000012', // mai xám -> xanh mòng két tối
      '4994d5': '517ba4', '3d76a1': '354d80', '6d96bb': '7090b8', '23486d': '122f4c', c5dbe6: 'accbd2', // thân xanh -> xanh tối
      '000000': '000000', de4860: 'de4860',
    },
  },
  brute_bonnet: {
    palette: {
      a82428: '3d3a99', cd3538: '504bb5', '7d1b20': '3c2068', e2585a: '535ee4', // mũ đỏ -> xanh tím
      ccd3c3: 'd2d3a9', a9b0a2: 'b5b384', '8d9488': '99976a', '99a094': 'a5a376', e8eee1: 'eeeec7', b9c0b0: 'bfc096', // mũ trắng -> kem
      '4b2e26': '3d342d', '35211b': '36261e', '664037': '514644', '80564a': '6b5c57', // thân nâu -> nâu xám
      '3f7c49': '3f7c49', '2c6238': '2c6238', '639e6a': '639e6a', '90c58c': '90c58c', '7d847a': '7d847a', // rêu giữ nguyên
      '000000': '000000', '120f12': '120f12', '1d181d': '1d181d',
    },
  },
  iron_jugulis: {
    palette: {
      '16171d': '57575e', '2a2c34': '8c8c96', '4b4e59': 'bebec4', // thân và cánh đen -> bạc
      '7cb8d8': '7cb8d8', '4a80aa': '4a80aa', '27496b': '27496b', e8f4fa: 'e8f4fa', ffffff: 'ffffff', // đầu xanh giữ nguyên
      c21f83: 'c21f83', '7d1255': '7d1255', f045a8: 'f045a8', ff6fd2: 'ff6fd2', ffaae6: 'ffaae6', '000000': '000000', // gai hồng giữ nguyên
    },
  },
};
const FLAME_RADIUS = 2;
const RECOLOUR_DIR = path.join(os.tmpdir(), 'pixelmon-recoloured');
// Ngoại hình (dạng chỉ khác hình, Showdown cosmeticFormes: Unown B, Vivillon Polar, Furfrou Heart...) -> PG.SPECIES_LOOKS, kèm sheet
// pokemon-variants/<id>/<ngoại hình>/ (bản shiny: <ngoại hình>-shiny/) khi SpriteCollab có đủ sheet cho mọi hành động; thiếu thì
// game vẽ ngoại hình đó trên bản đồ bằng ảnh Gen 5 (tools/import-pokemon-portraits.mjs).
// Minior ngoài trận luôn khoác vỏ thiên thạch như game gốc, màu lõi chỉ thấy trong trận và trên giao diện: không lấy sheet lõi.
const LOOKS_OFF_MAP = new Set(['minior']);
// Tên nhánh SpriteCollab khác tên Showdown: Vivillon Savanna là Savannah, Burmy Sandy là Sand. Alcremie mỗi màu kem có 7 kiểu kẹo,
// lấy kẹo dâu (Strawberry Sweet) như dạng gốc của nó
const TRACKER_LOOK_NAMES = { savanna: 'savannah', sandy: 'sand' };
const ALCREMIE_BASE_SWEET = 'strawberrysweet';

// Màu (hex) sau khi xoay sắc độ HSL thêm `by` độ và nhân độ bão hoà với `saturation`;
// màu có sắc độ ngoài khoảng from hoặc bão hoà dưới minSaturation (xám, trắng, đen) giữ nguyên
function shiftHue(colour, { from: [lo, hi], by, minSaturation, saturation }) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(colour.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return colour;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = ((max === r ? (g - b) / d % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  if (h < lo || h > hi || s < minSaturation) return colour;
  const h2 = (h + by) % 360, c = (1 - Math.abs(2 * l - 1)) * s * saturation, x = c * (1 - Math.abs(h2 / 60 % 2 - 1)), m = l - c / 2;
  const rgb = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h2 / 60)];
  return rgb.map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
assert.equal(shiftHue('ff0000', { from: [0, 10], by: 120, minSaturation: 0, saturation: 1 }), '00ff00');
assert.equal(shiftHue('3366cc', { from: [210, 230], by: 180, minSaturation: 0, saturation: 1 }), 'cc9933');
assert.equal(shiftHue('808080', { from: [0, 360], by: 90, minSaturation: 0, saturation: 1 }), '808080');

// Ghi AnimData.xml và mọi sheet của srcDir, đã đổi màu theo recolour, vào outDir; trả về outDir
function recolourSheets(srcDir, outDir, { palette, hueShift, flameCore, flameColours = [] }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const file of fs.readdirSync(srcDir)) {
    if (!file.endsWith('.png')) { fs.copyFileSync(path.join(srcDir, file), path.join(outDir, file)); continue; }
    const png = readPng(path.join(srcDir, file)), out = Buffer.from(png.rgba);
    const colourAt = (x, y) => {
      const i = (y * png.w + x) * 4;
      return png.rgba[i + 3] ? png.rgba.readUIntBE(i, 3).toString(16).padStart(6, '0') : null;
    };
    const nearFlame = (x, y) => {
      for (let dy = -FLAME_RADIUS; dy <= FLAME_RADIUS; dy++) for (let dx = -FLAME_RADIUS; dx <= FLAME_RADIUS; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < png.w && ny < png.h && colourAt(nx, ny) === flameCore) return true;
      }
      return false;
    };
    for (let y = 0; y < png.h; y++) for (let x = 0; x < png.w; x++) {
      const colour = colourAt(x, y);
      if (!colour) continue;
      const shiny = palette ? palette[colour] : shiftHue(colour, hueShift);
      assert.ok(shiny, `${srcDir} ${file}: colour ${colour} is not in the shiny palette`);
      if (flameColours.includes(colour) && nearFlame(x, y)) continue;
      out.writeUIntBE(parseInt(shiny, 16), (y * png.w + x) * 4, 3);
    }
    writePng(path.join(outDir, file), png.w, png.h, out);
  }
  return outDir;
}

// loài của pixelmon-battle, cộng loài lấy từ Showdown (import-pixelmon-battle.mjs): chỉ cần tên và thư mục dex
const roster = [...JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/pixelmon-battle-source/roster.json'), 'utf8')),
  ...SHOWDOWN_SPECIES.map(name => ({ name, dex: String(findEntry(Pokedex, name).num).padStart(4, '0') }))];
// bỏ dấu và dấu nháy trước: Flabébé -> flabebe, Farfetch’d -> farfetchd (id món Leek đang chờ)
const slug = (name) => name.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const tracker = await loadTracker();
const child = (node, keys) => keys.reduce((n, k) => n && n.subgroups && n.subgroups[k], node);
const hasSprite = (node) => node && node.sprite_files && 'Idle' in node.sprite_files;
const femaleFormBases = new Set(roster.map(x => findEntry(Pokedex, x.name)).filter(e => e.forme === FEMALE_FORME).map(e => e.baseSpecies));

fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const found = {}, skipped = [];
for (const x of roster) {
  const id = slug(x.name), dex = x.dex.slice(0, 4), species = tracker[dex];
  if (RECOLOURED_SHINY[id]) {
    const sheets = recolourSheets(await speciesSpriteDir(ROOT, x.name, x.dex), path.join(RECOLOUR_DIR, id, 'shiny'), RECOLOURED_SHINY[id]);
    found[id] = { shiny: exportSheets(sheets, path.join(OUT_SPRITES, id, 'shiny'), `${id} shiny`, true) };
    continue;
  }
  const entry = findEntry(Pokedex, x.name);
  if (entry.forme === FEMALE_FORME) {
    const node = child(species, FEMALE_SHINY_KEYS);
    if (hasSprite(node)) found[id] = { shiny: exportSheets(await downloadSpriteSheets(node, [dex, ...FEMALE_SHINY_KEYS]), path.join(OUT_SPRITES, id, 'shiny'), `${id} shiny`, true) };
    continue;
  }
  const wanted = Object.entries(VARIANTS).filter(([variant, keys]) => species && !(FEMALE_VARIANTS.has(variant) && femaleFormBases.has(entry.name)) &&
    Object.keys(species.subgroups || {}).some(form => hasSprite(child(species, [form, ...keys]))));
  if (!wanted.length) continue;
  // dạng (form) trên SpriteCollab có bản thường giống hệt sprite thường của loài này
  const ourDir = await speciesSpriteDir(ROOT, x.name, x.dex);
  // loài không có sheet PMD: bản shiny lấy ảnh Gen 5 (tools/import-pokemon-portraits.mjs), không có sheet biến thể
  if (!ourDir) continue;
  const sheet = ACTIONS.idle.map(name => `${name}-Anim.png`).find(file => fs.existsSync(path.join(ourDir, file)));
  if (!sheet) { skipped.push(`${id}: its sprite has no ${ACTIONS.idle.join('/')}-Anim.png to compare`); continue; }
  const ours = fs.readFileSync(path.join(ourDir, sheet));
  let form = null;
  for (const key of Object.keys(species.subgroups)) {
    const keys = key === '0000' ? [dex] : [dex, key];
    if (!hasSprite(key === '0000' ? species : child(species, [key]))) continue;
    const theirs = await download(['sprite', ...keys, sheet].join('/'));
    if (theirs && fs.readFileSync(theirs).equals(ours)) { form = key; break; }
  }
  if (!form) { skipped.push(`${id}: no SpriteCollab form matches the game's sprite`); continue; }
  for (const [variant, keys] of wanted) {
    const node = child(species, [form, ...keys]);
    if (!hasSprite(node)) continue;
    const sprite = exportSheets(await downloadSpriteSheets(node, [dex, form, ...keys]), path.join(OUT_SPRITES, id, variant), `${id} ${variant}`, true);
    (found[id] ||= {})[variant] = sprite;
  }
}

// Ngoại hình của từng loài: { base: tên dáng gốc, looks: { khoá: tên } }, khoá là tên Showdown viết liền (icysnow, rubycream)
const lookTables = {}, gen5Looks = [];
for (const x of roster) {
  const id = slug(x.name), entry = findEntry(Pokedex, x.name), species = tracker[x.dex.slice(0, 4)];
  if (!entry.cosmeticFormes) continue;
  const looks = Object.fromEntries(entry.cosmeticFormes.map((name) => {
    const forme = name.slice(entry.name.length + 1);
    return [toShowdownId(forme), forme.replace(/-/g, ' ')];
  }));
  lookTables[id] = { base: entry.baseForme.replace(/-/g, ' '), looks, ...(LOOKS_OFF_MAP.has(id) && { onMap: false }) };
  if (LOOKS_OFF_MAP.has(id)) continue;
  for (const key of Object.keys(looks)) {
    const names = [key, key + ALCREMIE_BASE_SWEET, TRACKER_LOOK_NAMES[key]];
    const form = Object.keys(species.subgroups).find((k) => names.includes(toShowdownId(species.subgroups[k].name || '')));
    const node = form && species.subgroups[form];
    if (!hasFullSheets(node)) { gen5Looks.push(`${id} ${key}`); continue; }
    found[id] ||= {};
    found[id][key] = exportSheets(await downloadSpriteSheets(node, [x.dex.slice(0, 4), form]), path.join(OUT_SPRITES, id, key), `${id} ${key}`);
    const shiny = child(node, [SHINY_KEY]);
    if (hasFullSheets(shiny)) found[id][key + '-shiny'] = exportSheets(await downloadSpriteSheets(shiny, [x.dex.slice(0, 4), form, SHINY_KEY]), path.join(OUT_SPRITES, id, key + '-shiny'), `${id} ${key} shiny`);
    else gen5Looks.push(`${id} ${key} shiny`);
  }
}
// tự kiểm: Unown đủ 27 chữ ngoài chữ A, Vivillon 17 hoạ tiết ngoài Meadow, mọi ngoại hình đều có tên
assert.equal(Object.keys(lookTables.unown.looks).length, 27);
assert.equal(lookTables.vivillon.base, 'Meadow');
assert.ok(Object.values(lookTables).every((table) => table.base && Object.values(table.looks).every(Boolean)));

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-sprite-variants.mjs: edit the tool, not this file.
// <id>: { <biến thể>: sprite }: dải trong public/assets/sprites/pokemon-variants/<id>/<biến thể>/, sprite cùng dạng với sprite thường trong roster.js
// (khung hình riêng; hành động biến thể không có thì vẽ bằng sprite thường). Biến thể còn là ngoại hình (<khoá>, <khoá>-shiny) có đủ sheet.
window.PG = window.PG || {};

PG.SPRITE_VARIANTS = {
${Object.entries(found).map(([id, variants]) => `  ${id}: ${JSON.stringify(variants)},`).join('\n')}
};

// Ngoại hình (dạng chỉ khác hình, không khác hệ hay chỉ số): <id>: { base: tên dáng gốc, looks: { <khoá>: tên } };
// onMap: false là trên bản đồ vẫn vẽ dáng gốc (Minior khoác vỏ). Cách mỗi loài có ngoại hình: features/pokemon/look-rules.js
PG.SPECIES_LOOKS = {
${Object.entries(lookTables).map(([id, table]) => `  ${id}: ${JSON.stringify(table)},`).join('\n')}
};
`);
for (const line of skipped) console.log('skipped', line);
console.log(`looks drawn from Gen 5 images on the map: ${gen5Looks.join(', ')}`);
console.log(`${Object.keys(found).length} species with variants, ${Object.keys(lookTables).length} with looks -> ${path.relative(ROOT, OUT_DATA)}, sprites -> ${path.relative(ROOT, OUT_SPRITES)}`);
