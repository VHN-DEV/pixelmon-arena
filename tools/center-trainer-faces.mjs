// Căn giữa đầu nhân vật trong ảnh avatar 44×44 (assets/sprites/trainers/<key>_face.png, ảnh gốc của pixelmon-battle bị lệch tới ±7 ô).
// Ảnh nào đúng là một ô cắt từ <key>_art.png thì cắt lại từ ảnh art (giữ trọn hình); còn lại thì dịch ngang trong chính ảnh,
// nhưng không dịch tới mức để lộ chỗ thân hình bị ảnh gốc cắt ngang ở mép. Chạy lại lần nữa không đổi gì.
// Chạy: node tools/center-trainer-faces.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readPng, writePng } from './png.mjs';

const TRAINER_DIR = path.resolve('public/assets/sprites/trainers');
const FACE_SIZE = 44;
const CENTER = (FACE_SIZE - 1) / 2;
// số hàng tính từ đỉnh hình được coi là "đầu" khi tìm tâm
const HEAD_ROWS = 14;
// khoảng dịch tìm vị trí ô cắt trong ảnh art 80×80
const SEARCH_MIN = -10, SEARCH_MAX = 46;
const MIN_MATCHED_PIXELS = 100;

function pixelAt(image, x, y) {
  const index = (y * image.w + x) * 4;
  return image.rgba.subarray(index, index + 4);
}

function sameColor(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

// khung bao của phần hình (khác màu nền), hàng đỉnh và tâm ngang của phần đầu
function measureFigure(face, background) {
  let minX = FACE_SIZE, maxX = -1, top = -1;
  for (let y = 0; y < FACE_SIZE; y++) {
    for (let x = 0; x < FACE_SIZE; x++) {
      if (sameColor(pixelAt(face, x, y), background)) continue;
      if (top < 0) top = y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }
  }
  const isFigure = (x, y) => !sameColor(pixelAt(face, x, y), background);
  const seeds = [];
  for (let x = 0; x < FACE_SIZE; x++) if (isFigure(x, top)) seeds.push(x);
  return { minX, maxX, top, seeds, headCenter: headCenter(isFigure, FACE_SIZE, FACE_SIZE, top, seeds) };
}

// tâm ngang của đầu: vùng hình liền nhau (4 hướng) lan từ các ô ở hàng đỉnh, trong HEAD_ROWS hàng.
// Chỉ lấy vùng liền với đỉnh để bàn tay giơ cao ở bên cạnh (không dính vào đầu) không kéo lệch tâm
function headCenter(isFigure, width, height, top, seedXs) {
  const bottom = Math.min(height, top + HEAD_ROWS);
  const seen = new Set(seedXs.map((x) => top * width + x));
  const queue = seedXs.map((x) => [x, top]);
  let headMin = width, headMax = -1;
  while (queue.length) {
    const [x, y] = queue.pop();
    headMin = Math.min(headMin, x);
    headMax = Math.max(headMax, x);
    for (const [nextX, nextY] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nextX < 0 || nextX >= width || nextY < top || nextY >= bottom) continue;
      const key = nextY * width + nextX;
      if (seen.has(key) || !isFigure(nextX, nextY)) continue;
      seen.add(key);
      queue.push([nextX, nextY]);
    }
  }
  return (headMin + headMax) / 2;
}

// vị trí (dx, dy) mà mọi ô hình của avatar trùng đúng màu với ảnh art; null nếu avatar không cắt từ ảnh này
function findCropInArt(face, art, background) {
  for (let dy = SEARCH_MIN; dy <= SEARCH_MAX; dy++) {
    for (let dx = SEARCH_MIN; dx <= SEARCH_MAX; dx++) {
      let matches = true, compared = 0;
      for (let y = 0; y < FACE_SIZE && matches; y++) {
        for (let x = 0; x < FACE_SIZE; x++) {
          const facePixel = pixelAt(face, x, y);
          if (sameColor(facePixel, background)) continue;
          const artX = x + dx, artY = y + dy;
          const insideArt = artX >= 0 && artY >= 0 && artX < art.w && artY < art.h;
          const artPixel = insideArt && pixelAt(art, artX, artY);
          if (!insideArt || artPixel[3] === 0 || artPixel[0] !== facePixel[0] || artPixel[1] !== facePixel[1] || artPixel[2] !== facePixel[2]) {
            matches = false;
            break;
          }
          compared++;
        }
      }
      if (matches && compared > MIN_MATCHED_PIXELS) return { dx, dy };
    }
  }
  return null;
}

// ảnh avatar mới: ô x của ảnh mới lấy từ ô (x - shift) của nguồn; ngoài nguồn hoặc trong suốt thì là màu nền
function buildFace(source, offsetX, offsetY, shift, background) {
  const rgba = Buffer.alloc(FACE_SIZE * FACE_SIZE * 4);
  for (let y = 0; y < FACE_SIZE; y++) {
    for (let x = 0; x < FACE_SIZE; x++) {
      const sourceX = x - shift + offsetX, sourceY = y + offsetY;
      const inside = sourceX >= 0 && sourceY >= 0 && sourceX < source.w && sourceY < source.h;
      const pixel = inside ? pixelAt(source, sourceX, sourceY) : null;
      rgba.set(pixel && pixel[3] > 0 ? pixel : background, (y * FACE_SIZE + x) * 4);
    }
  }
  return rgba;
}

const faceFiles = fs.readdirSync(TRAINER_DIR).filter((file) => file.endsWith('_face.png'));
const report = [];
for (const file of faceFiles) {
  const key = file.slice(0, -'_face.png'.length);
  const facePath = path.join(TRAINER_DIR, file);
  const face = readPng(facePath);
  assert.equal(face.w, FACE_SIZE, `${file} is not ${FACE_SIZE}px wide`);
  const background = Buffer.from(pixelAt(face, 0, 0));
  const figure = measureFigure(face, background);
  const artPath = path.join(TRAINER_DIR, `${key}_art.png`);
  const art = fs.existsSync(artPath) ? readPng(artPath) : null;
  const crop = art && findCropInArt(face, art, background);
  // cắt từ art thì đo đầu ngay trên ảnh art (đủ cả phần ảnh avatar đang cắt mất), để chạy lại vẫn ra cùng kết quả
  const head = crop
    ? headCenter((x, y) => pixelAt(art, x, y)[3] > 0, art.w, art.h, figure.top + crop.dy, figure.seeds.map((x) => x + crop.dx)) - crop.dx
    : figure.headCenter;
  const wantedShift = Math.round(CENTER - head);
  if (wantedShift === 0) continue;

  let shift = wantedShift, rgba;
  if (crop) rgba = buildFace(art, crop.dx, crop.dy, shift, background);
  else {
    // hình chạm mép nào thì đã bị cắt ở mép đó: không kéo mép ấy vào trong.
    // Mép còn trống thì chừa lại ít nhất 1 ô trống, để hình không bị cắt và lần chạy sau không coi mép ấy là đã cắt
    const touchesLeft = figure.minX === 0, touchesRight = figure.maxX === FACE_SIZE - 1;
    if (shift > 0) shift = touchesLeft ? 0 : touchesRight ? shift : Math.min(shift, FACE_SIZE - 2 - figure.maxX);
    else shift = touchesRight ? 0 : touchesLeft ? shift : -Math.min(-shift, figure.minX - 1);
    if (shift === 0) { report.push(`${key}: ${wantedShift} wanted, cannot move`); continue; }
    rgba = buildFace(face, 0, 0, shift, background);
  }
  writePng(facePath, FACE_SIZE, FACE_SIZE, rgba);
  report.push(`${key}: ${shift > 0 ? '+' : ''}${shift}${crop ? ' (from art)' : ''}${shift !== wantedShift ? ` of ${wantedShift}` : ''}`);
}
console.log(report.length ? report.join('\n') : 'every face is already centered');
