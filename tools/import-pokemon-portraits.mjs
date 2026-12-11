// Ảnh chân dung Pokémon cho thẻ trận đấu, đội hình và Pokédex -> public/assets/portraits/<id>.png, nét hơn icon của bộ sprite động;
// loài có ngoại hình riêng (public/assets/sprites/pokemon-variants/<id>/<biến thể>) có thêm <id>-<biến thể>.png;
// dạng Mega (public/assets/sprites/pokemon-mega/<id>, từ tools/import-mega-forms.mjs) làm như loài, bản shiny của nó là thư mục con shiny/.
// Nguồn: sprite Gen 5 96×96 của Showdown (ảnh trong trang Pokédex) trong dự án D:\Projects\pokemon (assets/sprites, thư mục gen5
// và gen5-shiny), có thể truyền đường dẫn thư mục sprites khác làm tham số.
// Mỗi ảnh được cắt sát phần có hình (bỏ viền trong suốt) thành ô vuông rồi đưa về cùng một cỡ, để Pokémon nhỏ hay lớn đều lấp đầy khung.
// Kèm bản động <id>.gif cho card trang chi tiết: sprite Gen 5 động của Showdown (gen5ani), chép nguyên vì GIF hiện bằng CSS là đủ;
// loài Showdown chưa có bản động (đa số từ Gen 6) thì lấy bản cùng phong cách trong assets/pokeapi.
// Chạy từ thư mục gốc (chạy lại mỗi khi thêm loài hoặc biến thể): node tools/import-pokemon-portraits.mjs [thư-mục-sprites]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readPng, writePng } from './png.mjs';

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
// khung chân dung trên HUD rộng 72 px CSS, gấp đôi cho màn hình mật độ điểm ảnh 2x
const PORTRAIT_SIZE = 144;
// chừa 4% mỗi cạnh để hình không chạm viền khung
const PADDING_RATIO = 0.04;
// điểm ảnh mờ hơn mức này coi như nền (bóng mờ, răng cưa) khi tìm khung cắt
const ALPHA_THRESHOLD = 16;
// lấy mẫu 4×4 điểm cho mỗi điểm ảnh đích rồi lấy trung bình: phóng ảnh pixel lên tỉ lệ lẻ mà mép điểm ảnh vẫn đều, không răng cưa lệch
const SAMPLES = 4;

// Tên file theo kiểu Showdown: dạng vùng miền giữ gạch nối (arcanine-hisui), tên ghép thì viết liền (mrmime, ironhands).
function sourceFile(id, { folder, suffix }, roots = [SOURCE_DIR], extension = '.png') {
  const candidates = roots.flatMap(root => [id.replace(/_/g, '-'), id.replace(/_/g, '')].map(name => path.join(root, folder, name + suffix + extension)));
  const found = candidates.find(file => fs.existsSync(file));
  assert.ok(found, `${id}${suffix}: no ${extension} image in ${folder} of ${roots.join(', ')}`);
  return found;
}

// ảnh tĩnh đã cắt và bản động chép nguyên, cùng tên <name>.png / <name>.gif
function writePortraits(id, source, name) {
  writePng(path.join(OUTPUT_DIR, name + '.png'), PORTRAIT_SIZE, PORTRAIT_SIZE, portrait(readPng(sourceFile(id, source))));
  fs.copyFileSync(sourceFile(id, animated(source), ANIMATED_ROOTS, '.gif'), path.join(OUTPUT_DIR, name + '.gif'));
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

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const subdirs = dir => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name) : [];
const ids = [...subdirs(SPECIES_DIR), ...subdirs(MEGA_DIR)];
for (const id of ids) {
  writePortraits(id, NORMAL_SOURCE, id);
}
let variantCount = 0;
for (const dir of [VARIANTS_DIR, MEGA_DIR]) for (const id of subdirs(dir)) for (const variant of subdirs(path.join(dir, id))) {
  // biến thể mới chưa khai báo: báo lỗi để thêm vào VARIANT_SOURCES, thay vì lặng lẽ thiếu ảnh
  assert.ok(VARIANT_SOURCES[variant], `${id}: unknown variant ${variant}, add it to VARIANT_SOURCES`);
  writePortraits(id, VARIANT_SOURCES[variant], `${id}-${variant}`);
  variantCount++;
}
console.log(`${ids.length} portraits + ${variantCount} variants (png + gif) -> ${path.relative(ROOT, OUTPUT_DIR)}`);
