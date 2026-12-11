// Ảnh chân dung Pokémon cho thẻ trận đấu -> public/assets/portraits/<id>.png, nét hơn icon của bộ sprite động.
// Nguồn: sprite Gen 5 96×96 của Showdown (ảnh trong trang Pokédex) trong dự án D:\Projects\pokemon (assets/sprites/gen5),
// có thể truyền đường dẫn khác làm tham số.
// Mỗi ảnh được cắt sát phần có hình (bỏ viền trong suốt) thành ô vuông rồi đưa về cùng một cỡ, để Pokémon nhỏ hay lớn đều lấp đầy khung.
// Chạy từ thư mục gốc: node tools/import-pokemon-portraits.mjs [thư-mục-nguồn]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readPng, writePng } from './png.mjs';

const ROOT = process.cwd();
const SOURCE_DIR = process.argv[2] || 'D:/Projects/pokemon/assets/sprites/gen5';
const SPECIES_DIR = path.join(ROOT, 'public/assets/sprites/pokemon');
const OUTPUT_DIR = path.join(ROOT, 'public/assets/portraits');
// khung chân dung trên HUD rộng 72 px CSS, gấp đôi cho màn hình mật độ điểm ảnh 2x
const PORTRAIT_SIZE = 144;
// chừa 4% mỗi cạnh để hình không chạm viền khung
const PADDING_RATIO = 0.04;
// điểm ảnh mờ hơn mức này coi như nền (bóng mờ, răng cưa) khi tìm khung cắt
const ALPHA_THRESHOLD = 16;
// lấy mẫu 4×4 điểm cho mỗi điểm ảnh đích rồi lấy trung bình: phóng ảnh pixel lên tỉ lệ lẻ mà mép điểm ảnh vẫn đều, không răng cưa lệch
const SAMPLES = 4;

// Tên file theo kiểu Showdown: dạng vùng miền giữ gạch nối (arcanine-hisui), tên ghép thì viết liền (mrmime, ironhands).
function sourceFile(id) {
  const candidates = [id.replace(/_/g, '-'), id.replace(/_/g, '')].map(name => path.join(SOURCE_DIR, name + '.png'));
  const found = candidates.find(file => fs.existsSync(file));
  assert.ok(found, `${id}: no image in ${SOURCE_DIR}`);
  return found;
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
const ids = fs.readdirSync(SPECIES_DIR, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
for (const id of ids) {
  writePng(path.join(OUTPUT_DIR, id + '.png'), PORTRAIT_SIZE, PORTRAIT_SIZE, portrait(readPng(sourceFile(id))));
}
console.log(`${ids.length} portraits -> ${path.relative(ROOT, OUTPUT_DIR)}`);
