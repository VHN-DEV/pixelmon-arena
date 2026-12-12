// Ảnh nền cho cảnh ở mặt trước Thẻ HLV: ảnh nền trận đấu nhìn ngang của Pokémon X/Y và ORAS (bộ gen6bgs của Pokémon Showdown)
// trong kho tài nguyên, thu nhỏ thành WebP ở public/assets/backgrounds/<tên>.webp (bỏ tiền tố bg-).
// 400x240 là đủ: cảnh lớn nhất trên Thẻ HLV cao 248px, ảnh vẽ kiểu pixel (image-rendering: pixelated) như phòng lab 344x192.
//
// Chạy từ thư mục gốc dự án: node tools/import-card-backgrounds.mjs [thư mục ảnh nguồn]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SOURCE_DIR = process.argv[2] || 'D:/Projects/pokemon/assets/sprites/gen6bgs';
const OUTPUT_DIR = 'public/assets/backgrounds';
const OUTPUT_WIDTH = 400;
const OUTPUT_HEIGHT = 240;
const WEBP_QUALITY = 82;

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const sources = fs.readdirSync(SOURCE_DIR).filter(file => /^bg-.+\.jpg$/.test(file));
let totalBytes = 0;
for (const file of sources) {
  const output = path.join(OUTPUT_DIR, `${file.slice('bg-'.length, -'.jpg'.length)}.webp`);
  const { size } = await sharp(path.join(SOURCE_DIR, file)).resize(OUTPUT_WIDTH, OUTPUT_HEIGHT, { fit: 'cover' }).webp({ quality: WEBP_QUALITY }).toFile(output);
  totalBytes += size;
}
console.log(`${sources.length} backgrounds, ${(totalBytes / 1024).toFixed(0)} KB in ${OUTPUT_DIR}`);
