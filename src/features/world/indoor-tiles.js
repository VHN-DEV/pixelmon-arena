// Gạch vẽ trong nhà: bộ "4th gen Indoor Tileset" của Akizakura16 (qua dự án Pokémon Burning Scales), ghép sẵn thành
// public/assets/map/indoor-gen4.png bằng tools/pack-indoor-atlas.mjs; toạ độ từng khung ở indoor-atlas.js.
// Phòng (interior.js, gym-system.js) dùng ô 40px nên mỗi ô 32px của ảnh phóng lên đúng một ô phòng.
import { INDOOR_ATLAS } from './indoor-atlas.js';

export { INDOOR_ATLAS };
const SHEET_URL = 'assets/map/indoor-gen4.png';
export const INDOOR_SCALE = 1.25;

const sheet = new Image();
sheet.addEventListener('error', () => console.error(`Indoor tiles: could not load ${SHEET_URL}; rooms are drawn in flat colours instead.`));
sheet.src = SHEET_URL;

export function isIndoorSheetReady() {
  return sheet.complete && sheet.naturalWidth > 0;
}

// Vẽ khung [x, y, w, h] của ảnh, góc trên-trái tại (px, py) theo toạ độ phòng
export function drawIndoorRect(ctx, [x, y, w, h], px, py) {
  ctx.drawImage(sheet, x, y, w, h, px, py, w * INDOOR_SCALE, h * INDOOR_SCALE);
}

// Lát mẫu [x, y, w, h] kín vùng (px, py, width, height) theo toạ độ phòng. Mặc định mẫu neo vào góc phòng (0, 0)
// nên nhiều vùng lát riêng rẽ (từng ô tường trong gym) vẫn nối liền nhau; anchorToRoom = false thì mẫu bắt đầu tại (px, py).
export function fillIndoorPattern(ctx, [x, y, w, h], px, py, width, height, anchorToRoom = true) {
  const tileW = w * INDOOR_SCALE, tileH = h * INDOOR_SCALE;
  const startX = anchorToRoom ? px - (((px % tileW) + tileW) % tileW) : px;
  const startY = anchorToRoom ? py - (((py % tileH) + tileH) % tileH) : py;
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, width, height); ctx.clip();
  for (let ty = startY; ty < py + height; ty += tileH) {
    for (let tx = startX; tx < px + width; tx += tileW) ctx.drawImage(sheet, x, y, w, h, tx, ty, tileW, tileH);
  }
  ctx.restore();
}

// Quầy đỏ của Trung tâm Pokémon (cao COUNTER_HEIGHT px phòng): hai đầu bo tròn, khúc giữa lặp lại cho đủ dài width
export const COUNTER_HEIGHT = INDOOR_ATLAS.counterRedMiddle[3] * INDOOR_SCALE;
export function drawIndoorCounter(ctx, px, py, width) {
  const capW = INDOOR_ATLAS.counterRedLeft[2] * INDOOR_SCALE;
  fillIndoorPattern(ctx, INDOOR_ATLAS.counterRedMiddle, px + capW, py, width - capW * 2, COUNTER_HEIGHT, false);
  drawIndoorRect(ctx, INDOOR_ATLAS.counterRedLeft, px, py);
  drawIndoorRect(ctx, INDOOR_ATLAS.counterRedRight, px + width - capW, py);
}
