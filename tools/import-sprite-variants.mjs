// Ngoại hình khác của từng loài (con cái khác con đực, như Pikachu cái đuôi hình trái tim; bản shiny khác màu, như Gyarados đỏ trong phim):
//   - public/assets/sprites/pokemon-variants/<id>/<biến thể>/  dải hoạt hình và icon.png (thiếu Faint thì game vẽ Faint của bản thường)
//   - src/data/pokemon/sprite-variants.js                     PG.SPRITE_VARIANTS: loài nào có biến thể nào, kèm khung hình của nó
// Nguồn: PMD SpriteCollab (github.com/PMDCollab/SpriteCollab, CC BY-NC 4.0), nơi sprite thường của pbranked được lấy ra, ghim ở một commit.
// Chỉ nhận biến thể của loài mà sheet dáng đứng (Idle-Anim.png, thiếu thì Walk-Anim.png như ACTIONS.idle) bản thường trên SpriteCollab giống từng byte với sprite thường game dùng (speciesSpriteDir)
// (cùng bản vẽ); không khớp thì bỏ qua và in ra, trừ loài có trong RECOLOURED_SHINY (bản shiny tự đổi màu từ sprite thường).
// File tải về được giữ ở thư mục tạm của máy để chạy lại không phải tải lại.
// Chạy từ thư mục gốc: node tools/import-sprite-variants.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ACTIONS, OPTIONAL_ACTIONS, exportSheets, speciesSpriteDir } from './pmd-sprites.mjs';
import { readPng, writePng } from './png.mjs';

const ROOT = process.cwd();
const SPRITECOLLAB_COMMIT = '939768a8b2b7576c22434c8fdccc88749e1e5b5e';
const SOURCE_URL = `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/${SPRITECOLLAB_COMMIT}/`;
const CACHE_DIR = path.join(os.tmpdir(), 'pixelmon-spritecollab', SPRITECOLLAB_COMMIT);
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon-variants');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/sprite-variants.js');
// biến thể -> đường dẫn con tính từ dạng (form) của loài trên SpriteCollab
const VARIANTS = { female: ['0000', '0002'], shiny: ['0001'], 'female-shiny': ['0001', '0002'] };
const ANIM_NAMES = [...new Set(Object.values({ ...ACTIONS, ...OPTIONAL_ACTIONS }).flat())];
// Loài mà SpriteCollab không có bản vẽ game dùng (Charizard của pbranked là bản vẽ cũ, Wailord là bản phóng to riêng,
// Pyroar là bản vẽ lại v2 của pbranked):
// bản shiny đổi màu từ sheet thường. palette: màu thường -> màu shiny, chỉnh tay theo sprite shiny Gen 5; phải có đủ mọi màu của sheet.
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
};
const FLAME_RADIUS = 2;
const RECOLOUR_DIR = path.join(os.tmpdir(), 'pixelmon-recoloured');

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

// Tải AnimData.xml và các sheet game dùng của một nút trên SpriteCollab về cùng một thư mục; trả về thư mục đó
async function downloadSprite(node, keys) {
  const dir = ['sprite', ...keys].join('/');
  await download(dir + '/AnimData.xml');
  for (const name of ANIM_NAMES) if (name in node.sprite_files) await download(`${dir}/${name}-Anim.png`);
  return path.join(CACHE_DIR, dir);
}

// Ghi AnimData.xml và mọi sheet của srcDir, đã đổi màu theo recolour, vào outDir; trả về outDir
function recolourSheets(srcDir, outDir, { palette, flameCore, flameColours = [] }) {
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
      assert.ok(palette[colour], `${srcDir} ${file}: colour ${colour} is not in the shiny palette`);
      if (flameColours.includes(colour) && nearFlame(x, y)) continue;
      out.writeUIntBE(parseInt(palette[colour], 16), (y * png.w + x) * 4, 3);
    }
    writePng(path.join(outDir, file), png.w, png.h, out);
  }
  return outDir;
}

const roster = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/pbranked-source/roster.json'), 'utf8'));
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const tracker = JSON.parse(fs.readFileSync(await download('tracker.json'), 'utf8'));
const child = (node, keys) => keys.reduce((n, k) => n && n.subgroups && n.subgroups[k], node);
const hasSprite = (node) => node && node.sprite_files && 'Idle' in node.sprite_files;

fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const found = {}, skipped = [];
for (const x of roster) {
  const id = slug(x.name), dex = x.dex.slice(0, 4), species = tracker[dex];
  if (RECOLOURED_SHINY[id]) {
    const sheets = recolourSheets(speciesSpriteDir(ROOT, id, x.dex), path.join(RECOLOUR_DIR, id, 'shiny'), RECOLOURED_SHINY[id]);
    found[id] = { shiny: exportSheets(sheets, path.join(OUT_SPRITES, id, 'shiny'), `${id} shiny`) };
    continue;
  }
  const wanted = Object.entries(VARIANTS).filter(([, keys]) => species &&
    Object.keys(species.subgroups || {}).some(form => hasSprite(child(species, [form, ...keys]))));
  if (!wanted.length) continue;
  // dạng (form) trên SpriteCollab có bản thường giống hệt sprite thường của loài này
  const ourDir = speciesSpriteDir(ROOT, id, x.dex), sheet = ACTIONS.idle.map(name => `${name}-Anim.png`).find(file => fs.existsSync(path.join(ourDir, file)));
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
    const sprite = exportSheets(await downloadSprite(node, [dex, form, ...keys]), path.join(OUT_SPRITES, id, variant), `${id} ${variant}`);
    (found[id] ||= {})[variant] = sprite;
  }
}

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-sprite-variants.mjs: edit the tool, not this file.
// <id>: { <biến thể>: sprite }: dải trong public/assets/sprites/pokemon-variants/<id>/<biến thể>/, sprite cùng dạng với sprite thường trong roster.js
// (khung hình riêng; hành động biến thể không có thì vẽ bằng sprite thường).
window.PG = window.PG || {};

PG.SPRITE_VARIANTS = {
${Object.entries(found).map(([id, variants]) => `  ${id}: ${JSON.stringify(variants)},`).join('\n')}
};
`);
for (const line of skipped) console.log('skipped', line);
console.log(`${Object.keys(found).length} species with variants -> ${path.relative(ROOT, OUT_DATA)}, sprites -> ${path.relative(ROOT, OUT_SPRITES)}`);
