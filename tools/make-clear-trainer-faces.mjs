// Ảnh mặt trainer không nền cho khung avatar pixel: khung pixel đã có nền riêng (màu theo khung, hình Poké Ball mờ) nên mặt phải trong suốt.
// Ảnh gốc <key>_face.png (44×44, nền một màu) giữ nguyên cho khung CSS, thanh trận đấu và màn mở đầu; tool ghi thêm <key>_face_clear.png,
// trong đó mọi ô trùng màu nền thành trong suốt. Màu nền lấy ở góc trên-trái như tools/center-trainer-faces.mjs.
// Chạy lại sau tools/center-trainer-faces.mjs: node tools/make-clear-trainer-faces.mjs
import fs from 'node:fs';
import path from 'node:path';
import { readPng, writePng } from './png.mjs';

const TRAINER_DIR = path.resolve('public/assets/sprites/trainers');
const FACE_SUFFIX = '_face.png';
const CLEAR_SUFFIX = '_face_clear.png';
const CHANNELS = 4;

const faceFiles = fs.readdirSync(TRAINER_DIR).filter((file) => file.endsWith(FACE_SUFFIX));
for (const file of faceFiles) {
  const face = readPng(path.join(TRAINER_DIR, file));
  const background = face.rgba.subarray(0, CHANNELS);
  const rgba = Buffer.from(face.rgba);
  for (let index = 0; index < rgba.length; index += CHANNELS) {
    const isBackground = background.every((value, channel) => rgba[index + channel] === value);
    if (isBackground) rgba.fill(0, index, index + CHANNELS);
  }
  writePng(path.join(TRAINER_DIR, file.slice(0, -FACE_SUFFIX.length) + CLEAR_SUFFIX), face.w, face.h, rgba);
}
console.log(`${faceFiles.length} clear trainer faces`);
