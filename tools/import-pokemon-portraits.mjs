// Ảnh chân dung Pokémon cho thẻ trận đấu, đội hình và Pokédex -> public/assets/portraits/<id>.png, nét hơn icon của bộ sprite động;
// loài có ngoại hình riêng (public/assets/sprites/pokemon-variants/<id>/<biến thể>) có thêm <id>-<biến thể>.png, mỗi ngoại hình
// trong PG.SPECIES_LOOKS (Unown B, Vivillon Polar...; tools/import-sprite-variants.mjs, chạy trước công cụ này) có <id>-<khoá>.png;
// dạng Mega (public/assets/sprites/pokemon-mega/<id>, từ tools/import-mega-forms.mjs) làm như loài, bản shiny của nó là thư mục con shiny/.
// Nguồn: sprite Gen 5 96×96 của Showdown (ảnh trong trang Pokédex) trong dự án D:\Projects\pokemon (assets/sprites, thư mục gen5
// và gen5-shiny), có thể truyền đường dẫn thư mục sprites khác làm tham số.
// Mỗi ảnh được cắt sát phần có hình (bỏ viền trong suốt) thành ô vuông rồi đưa về cùng một cỡ, để Pokémon nhỏ hay lớn đều lấp đầy khung.
// Kèm bản động cho trận đấu và ảnh động trên giao diện: sprite Gen 5 động của Showdown (gen5ani; loài Showdown chưa có bản động,
// đa số từ Gen 6, thì lấy bản cùng phong cách trong assets/pokeapi), đổi thành lưới khung <name>.webp (mỗi khung khác nhau một ô,
// nén không mất chi tiết, chừng 1/5 dung lượng GIF) kèm <name>.json { w, h, cols, frames: [[ô, ms], ...] } là thứ tự khung và
// thời lượng từng khung; rendering/battle/battle-sprites.js vẽ lại từ đó.
// Loài và dạng Mega không có sheet PMD (roster.js, mega-forms.js không có sprite) đứng trên bản đồ bằng chính ảnh động này,
// nên có thêm bản shiny và ảnh quay lưng <name>-back.webp + .json (gen5ani-back) cho bản thường lẫn shiny.
// Dạng Gigantamax (<loài>_gmax, src/features/battle/max-move-rules.js) chỉ có trong trận nên chỉ có ảnh thường và shiny.
// Chạy từ thư mục gốc (chạy lại mỗi khi thêm loài hoặc biến thể): node tools/import-pokemon-portraits.mjs [thư-mục-sprites]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { readPng, writePng } from './png.mjs';
import { findEntry, loadPokedex, showdownSpriteName, toShowdownId } from './showdown-data.mjs';
import { GMAX_MOVES } from '../src/features/battle/max-move-rules.js';

const ROOT = process.cwd();
const SOURCE_DIR = process.argv[2] || 'D:/Projects/pokemon/assets/sprites';
const SPECIES_DIR = path.join(ROOT, 'public/assets/sprites/pokemon');
const VARIANTS_DIR = path.join(ROOT, 'public/assets/sprites/pokemon-variants');
const MEGA_DIR = path.join(ROOT, 'public/assets/sprites/pokemon-mega');
// ảnh thường và từng biến thể ngoại hình -> chỗ Showdown để sprite: shiny nằm ở thư mục riêng, con cái thêm hậu tố -f (pikachu-f.png)
const NORMAL_SOURCE = { folder: 'gen5', suffix: '' };
const VARIANT_SOURCES = {
  female: { folder: 'gen5', suffix: '-f' },
  shiny: { folder: 'gen5-shiny', suffix: '' },
  'female-shiny': { folder: 'gen5-shiny', suffix: '-f' },
};
const OUTPUT_DIR = path.join(ROOT, 'public/assets/portraits');
const ANIMATED_ROOTS = [SOURCE_DIR, path.join(SOURCE_DIR, '..', 'pokeapi')];
// thư mục ảnh động đặt tên như ảnh tĩnh, thêm "ani": gen5 -> gen5ani, gen5-shiny -> gen5ani-shiny
const animated = ({ folder, suffix }) => ({ folder: folder.replace('gen5', 'gen5ani'), suffix });
// ảnh động quay lưng: gen5ani -> gen5ani-back, gen5ani-shiny -> gen5ani-back-shiny
const backOf = ({ folder, suffix }) => ({ folder: folder.replace('gen5ani', 'gen5ani-back'), suffix });
// ngoại hình của loài không có sheet PMD: hậu tố tên file -> nguồn
// shortcut: chưa làm dáng con cái (Frillish, Jellicent cái) cho các loài này; thêm vào đây khi game có loài như vậy
const MAP_PORTRAIT_SOURCES = { '': NORMAL_SOURCE, '-shiny': VARIANT_SOURCES.shiny };
// khung chân dung trên HUD rộng 72 px CSS, gấp đôi cho màn hình mật độ điểm ảnh 2x
const PORTRAIT_SIZE = 144;
// chừa 4% mỗi cạnh để hình không chạm viền khung
const PADDING_RATIO = 0.04;
// điểm ảnh mờ hơn mức này coi như nền (bóng mờ, răng cưa) khi tìm khung cắt
const ALPHA_THRESHOLD = 16;
// lấy mẫu 4×4 điểm cho mỗi điểm ảnh đích rồi lấy trung bình: phóng ảnh pixel lên tỉ lệ lẻ mà mép điểm ảnh vẫn đều, không răng cưa lệch
const SAMPLES = 4;
// GIF ghi thời lượng khung bằng 0 hoặc quá ngắn: trình duyệt coi như 100 ms, ta làm giống vậy
const MIN_FRAME_MS = 20, DEFAULT_FRAME_MS = 100;
// độ nén WebP không mất chi tiết (0–6): cao nhất cho file nhỏ nhất, chỉ chậm lúc chạy công cụ
const WEBP_EFFORT = 6;

// Showdown đặt tên ảnh tĩnh của Unown ! và ? ngắn hơn ảnh động (unown-em.png, unown-exclamation.gif)
const SHORT_SUFFIXES = { '-exclamation': '-em', '-question': '-qm' };

// Tên file theo kiểu Showdown: loài lấy từ Pokédex Showdown (mrmime-galar, toxtricity-lowkey; spriteNames); dạng Mega đoán từ id:
// dạng giữ gạch nối (charizard-megax), tên ghép thì viết liền (mrmime, ironhands).
function findSourceFile(id, { folder, suffix }, roots = [SOURCE_DIR], extension = '.png') {
  const names = [spriteNames[id], id.replace(/_/g, '-'), id.replace(/_/g, '')].filter(Boolean);
  const suffixes = [suffix, SHORT_SUFFIXES[suffix]].filter(end => end !== undefined);
  return roots.flatMap(root => names.flatMap(name => suffixes.map(end => path.join(root, folder, name + end + extension)))).find(file => fs.existsSync(file));
}
function sourceFile(id, { folder, suffix }, roots = [SOURCE_DIR], extension = '.png') {
  const found = findSourceFile(id, { folder, suffix }, roots, extension);
  assert.ok(found, `${id}${suffix}: no ${extension} image in ${folder} of ${roots.join(', ')}`);
  return found;
}

// ảnh tĩnh đã cắt <name>.png và bản động <name>.webp + <name>.json
async function writePortraits(id, source, name) {
  writePng(path.join(OUTPUT_DIR, name + '.png'), PORTRAIT_SIZE, PORTRAIT_SIZE, portrait(readPng(sourceFile(id, source))));
  await writeAnimation(await animationFile(id, source), path.join(OUTPUT_DIR, name));
}

// GIF động của nguồn source (back: ảnh quay lưng); dạng chưa có bản động nào (Squawkabilly xanh, Poltchageist Artisan) hoặc GIF hỏng
// (Palkia Origin của pokeapi vỡ từ giữa hoạt ảnh) thì dùng ảnh tĩnh làm hoạt ảnh một khung: đứng yên trong trận, nhún khi đi trên bản đồ
async function animationFile(id, source, back = false) {
  const gif = findSourceFile(id, back ? backOf(animated(source)) : animated(source), ANIMATED_ROOTS, '.gif');
  const readable = gif && await sharp(gif, { animated: true }).metadata().then(() => true, () => false);
  if (gif && !readable) console.log(`${id}: broken GIF ${path.relative(path.dirname(SOURCE_DIR), gif)}, using the still image`);
  return readable ? gif : sourceFile(id, back ? { ...source, folder: source.folder.replace('gen5', 'gen5-back') } : source);
}

// GIF -> lưới khung WebP: khung trùng nhau (hoạt ảnh đi tới rồi lùi lại) dùng chung một ô, khung liền nhau giống nhau thì gộp thời lượng
async function writeAnimation(gifFile, outBase) {
  const gif = sharp(gifFile, { animated: true });
  const { width: w, height, pageHeight, pages = 1, delay = [] } = await gif.metadata();
  const h = pageHeight || height;
  const rgba = await gif.ensureAlpha().raw().toBuffer();
  const cellOf = new Map(), cells = [], frames = [];
  for (let i = 0; i < pages; i++) {
    const pixels = rgba.subarray(i * w * h * 4, (i + 1) * w * h * 4);
    const key = pixels.toString('base64');
    if (!cellOf.has(key)) { cellOf.set(key, cells.length); cells.push(pixels); }
    const cell = cellOf.get(key), ms = delay[i] >= MIN_FRAME_MS ? delay[i] : DEFAULT_FRAME_MS, last = frames[frames.length - 1];
    if (last && last[0] === cell) last[1] += ms;
    else frames.push([cell, ms]);
  }
  // lưới gần vuông để cạnh ảnh không vượt giới hạn của WebP (16383 px) dù GIF có cả trăm khung
  const cols = Math.ceil(Math.sqrt(cells.length * h / w)), rows = Math.ceil(cells.length / cols);
  const grid = Buffer.alloc(cols * w * rows * h * 4);
  cells.forEach((pixels, cell) => {
    const left = (cell % cols) * w, top = Math.floor(cell / cols) * h;
    for (let y = 0; y < h; y++) pixels.copy(grid, ((top + y) * cols * w + left) * 4, y * w * 4, (y + 1) * w * 4);
  });
  await sharp(grid, { raw: { width: cols * w, height: rows * h, channels: 4 } }).webp({ lossless: true, effort: WEBP_EFFORT }).toFile(outBase + '.webp');
  fs.writeFileSync(outBase + '.json', JSON.stringify({ w, h, cols, frames }));
}

function opaqueBounds({ w, h, rgba }) {
  let left = w, top = h, right = -1, bottom = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rgba[(y * w + x) * 4 + 3] <= ALPHA_THRESHOLD) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  assert.ok(right >= 0, 'image is fully transparent');
  return { left, top, right: right + 1, bottom: bottom + 1 };
}

// Cắt ô vuông quanh khung hình rồi đổi cỡ; trộn màu theo alpha (premultiplied) để mép hình không bị viền tối.
function portrait(image) {
  const box = opaqueBounds(image);
  const side = Math.max(box.right - box.left, box.bottom - box.top) * (1 + 2 * PADDING_RATIO);
  const originX = (box.left + box.right - side) / 2, originY = (box.top + box.bottom - side) / 2;
  const step = side / PORTRAIT_SIZE;
  const out = Buffer.alloc(PORTRAIT_SIZE * PORTRAIT_SIZE * 4);
  for (let y = 0; y < PORTRAIT_SIZE; y++) for (let x = 0; x < PORTRAIT_SIZE; x++) {
    let red = 0, green = 0, blue = 0, alpha = 0;
    for (let sy = 0; sy < SAMPLES; sy++) for (let sx = 0; sx < SAMPLES; sx++) {
      const srcX = Math.floor(originX + (x + (sx + 0.5) / SAMPLES) * step);
      const srcY = Math.floor(originY + (y + (sy + 0.5) / SAMPLES) * step);
      if (srcX < 0 || srcY < 0 || srcX >= image.w || srcY >= image.h) continue;
      const i = (srcY * image.w + srcX) * 4, a = image.rgba[i + 3];
      red += image.rgba[i] * a; green += image.rgba[i + 1] * a; blue += image.rgba[i + 2] * a; alpha += a;
    }
    const o = (y * PORTRAIT_SIZE + x) * 4;
    if (alpha) { out[o] = Math.round(red / alpha); out[o + 1] = Math.round(green / alpha); out[o + 2] = Math.round(blue / alpha); }
    out[o + 3] = Math.round(alpha / (SAMPLES * SAMPLES));
  }
  return out;
}

// dựng lại cả thư mục để không sót file của loài hay định dạng cũ
fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const subdirs = dir => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name) : [];
// loài và dạng Mega không có sheet PMD: đọc roster.js và mega-forms.js như trình duyệt (chỉ cần window.PG)
globalThis.window = globalThis;
globalThis.PG = {};
for (const file of ['src/data/pokemon/roster.js', 'src/data/pokemon/mega-forms.js', 'src/data/pokemon/sprite-variants.js']) await import(pathToFileURL(path.join(ROOT, file)).href);
const mapPortraitIds = [PG.SPECIES, PG.MEGA_FORMS].flatMap(table => Object.keys(table).filter(id => !table[id].sprite));
const Pokedex = loadPokedex();
const spriteNames = Object.fromEntries(Object.entries(PG.SPECIES).map(([id, species]) => [id, showdownSpriteName(findEntry(Pokedex, species.name))]));
// ảnh Showdown của dạng Gigantamax theo mục <loài>gmax của Pokédex: charizard-gmax, toxtricity-lowkeygmax
const gmaxIds = Object.keys(GMAX_MOVES).map((id) => {
  spriteNames[id + '_gmax'] = showdownSpriteName(Pokedex[toShowdownId(findEntry(Pokedex, PG.SPECIES[id].name).name) + 'gmax']);
  return id + '_gmax';
});
const ids = [...subdirs(SPECIES_DIR), ...mapPortraitIds, ...subdirs(MEGA_DIR)];
for (const id of ids) {
  await writePortraits(id, NORMAL_SOURCE, id);
}
let variantCount = 0;
const isLookVariant = (id, variant) => Boolean(PG.SPECIES_LOOKS[id]?.looks[variant.replace(/-shiny$/, '')]);
for (const dir of [VARIANTS_DIR, MEGA_DIR]) for (const id of subdirs(dir)) for (const variant of subdirs(path.join(dir, id))) {
  if (isLookVariant(id, variant)) continue;   // làm cùng mọi ngoại hình ở dưới
  // biến thể mới chưa khai báo: báo lỗi để thêm vào VARIANT_SOURCES, thay vì lặng lẽ thiếu ảnh
  assert.ok(VARIANT_SOURCES[variant], `${id}: unknown variant ${variant}, add it to VARIANT_SOURCES`);
  // Gen 5 chưa vẽ con cái khác ở loài có dáng cái riêng từ đời sau (Eevee đuôi khác từ Gen 8): lấy ảnh không hậu tố -f
  const source = findSourceFile(id, VARIANT_SOURCES[variant]) ? VARIANT_SOURCES[variant] : { ...VARIANT_SOURCES[variant], suffix: '' };
  await writePortraits(id, source, `${id}-${variant}`);
  variantCount++;
}
for (const id of mapPortraitIds) for (const [suffix, source] of Object.entries(MAP_PORTRAIT_SOURCES)) {
  if (suffix) await writePortraits(id, source, id + suffix);
  await writeAnimation(await animationFile(id, source, true), path.join(OUTPUT_DIR, id + suffix + '-back'));
}
for (const id of gmaxIds) for (const [suffix, source] of Object.entries(MAP_PORTRAIT_SOURCES)) await writePortraits(id, source, id + suffix);
// Ngoại hình (sprite-variants.js PG.SPECIES_LOOKS): <id>-<khoá>[-shiny] từ ảnh Showdown <loài>-<khoá> (unown-b, vivillon-icysnow);
// ngoại hình không có sheet PMD mà vẫn hiện trên bản đồ (Furfrou tỉa lông) đứng trên bản đồ bằng ảnh này nên có thêm ảnh quay lưng
let lookCount = 0;
const mapLooks = [];
for (const [id, table] of Object.entries(PG.SPECIES_LOOKS)) for (const key of Object.keys(table.looks)) {
  for (const [suffix, source] of Object.entries(MAP_PORTRAIT_SOURCES)) {
    const name = `${id}-${key}${suffix}`, lookSource = { ...source, suffix: `-${key}` };
    await writePortraits(id, lookSource, name);
    lookCount++;
    if (table.onMap === false || PG.SPRITE_VARIANTS[id]?.[`${key}${suffix}`]) continue;
    await writeAnimation(await animationFile(id, lookSource, true), path.join(OUTPUT_DIR, name + '-back'));
    mapLooks.push(name);
  }
}
console.log(`${ids.length} portraits + ${gmaxIds.length} Gigantamax forms + ${variantCount} variants + ${lookCount} looks (png + webp + json), ${mapPortraitIds.length} species and ${mapLooks.length} looks drawn on the map from them (+ shiny, back) -> ${path.relative(ROOT, OUTPUT_DIR)}`);
