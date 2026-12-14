// Ghép những ô gạch và đồ đạc trong nhà mà game dùng thành một ảnh nhỏ public/assets/map/indoor-gen4.png, kèm bảng toạ độ
// src/features/world/indoor-atlas.js. Nguồn: bộ "4th gen Indoor Tileset" của Akizakura16, lấy từ dự án Pokémon Burning Scales
// (github.com/Benitex/Pokemon-Burning-Scales, commit 0f77b0ad, Graphics/Tilesets/"Poke Centre interior.png" và
// "Interior general.PNG"), tải về docs/map/gen4-indoor/. Ảnh gốc cao 8288px, quá giới hạn texture của vài máy Android,
// nên chỉ chép những khung dùng tới. Chạy lại: node tools/pack-indoor-atlas.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, writePng } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'docs/map/gen4-indoor');
const OUT_IMAGE = path.join(ROOT, 'public/assets/map/indoor-gen4.png');
const OUT_DATA = path.join(ROOT, 'src/features/world/indoor-atlas.js');
const SHEETS = { center: 'Poke Centre interior.png', general: 'Interior general.PNG' };
const ATLAS_WIDTH = 512;
const GAP = 2;   // khoảng trống giữa các khung để vẽ phóng to không lấn sang khung bên cạnh

// tên: [ảnh nguồn, x, y, rộng, cao] trong ảnh gốc; khung là danh sách nhiều phần thì các phần xếp chồng từ trên xuống
const PIECES = {
  // sàn: một ô 32px lát lặp lại (ô không có bóng đổ của mỗi khối sàn)
  floorCenter: ['center', 96, 96, 32, 32],
  floorSteel: ['general', 0, 800, 32, 32],
  floorPlate: ['general', 0, 960, 32, 32],
  floorNavy: ['general', 0, 1120, 32, 32],
  floorPinkCircle: ['general', 0, 1248, 32, 32],
  floorPink: ['general', 0, 1376, 32, 32],
  floorParquet: ['general', 0, 1504, 32, 32],
  floorChecker: ['general', 0, 1632, 32, 32],
  floorYellow: ['general', 0, 1760, 32, 32],
  floorWood: ['general', 0, 1888, 32, 32],
  floorStone: ['general', 0, 2080, 32, 32],
  floorSlats: ['general', 0, 2208, 32, 32],
  floorMint: ['general', 0, 2336, 32, 32],
  floorPurple: ['general', 0, 2464, 32, 32],
  floorIce: ['general', 0, 2560, 32, 32],
  floorScales: ['general', 128, 2560, 32, 32],
  floorPlanks: ['general', 0, 2656, 32, 32],
  floorTan: ['general', 128, 2688, 32, 32],
  floorGrass: ['general', 192, 2784, 32, 32],
  // tường sau: mặt tường cao 2 ô lát lặp lại theo chiều ngang
  wallCenter: ['center', 128, 0, 96, 64],
  wallMart: ['general', 0, 128, 32, 64],
  wallOlive: ['general', 128, 128, 32, 64],
  wallHouse: ['general', 0, 384, 128, 64],
  wallWood: ['general', 96, 448, 64, 64],
  wallTech: ['general', 0, 544, 160, 64],
  // Trung tâm Pokémon
  alcove: ['center', 0, 0, 96, 96],
  pokeballFloor: ['center', 128, 96, 128, 128],
  doormat: ['center', 20, 168, 56, 24],
  healMachine: ['center', 162, 288, 62, 80],   // máy hồi máu khay 6 quả bóng (đứng sau quầy, cạnh y tá)
  pcTerminal: ['center', 160, 402, 32, 46],
  globeTerminal: ['center', 192, 396, 32, 52],
  register: ['center', 130, 385, 28, 30],
  flowers: ['center', 130, 426, 28, 22],
  benchRed: ['center', 162, 242, 94, 46],
  sofaSideL: ['center', 0, 224, 32, 96],    // ghế dài nhìn nghiêng, quay mặt sang phải
  sofaSideR: ['center', 32, 224, 32, 96],   // ... quay mặt sang trái
  glassTable: ['center', 130, 486, 62, 50],
  stoolBlue: ['center', 194, 489, 30, 23],
  stoolYellow: ['center', 194, 520, 30, 23],
  vending: ['center', 224, 480, 32, 64],
  magazineRack: ['center', 2, 533, 62, 43],
  treeSmall: ['center', 98, 528, 30, 80],
  treeRound: ['center', 130, 548, 28, 60],
  treeTall: ['center', 160, 546, 32, 62],
  mapPoster: ['center', 197, 576, 52, 16],
  // quầy đỏ thẳng: cắt từ quầy vòng của Trung tâm, mép sau (18px) ghép với mặt quầy phía trước (42px), bỏ lỗ giữa vòng
  counterRedLeft: [['center', 0, 336, 32, 18], ['center', 0, 468, 32, 42]],
  counterRedMiddle: [['center', 48, 336, 16, 18], ['center', 48, 468, 16, 42]],
  counterRedRight: [['center', 96, 336, 32, 18], ['center', 96, 468, 32, 42]],
  // Poké Mart
  martCounter: ['general', 32, 6320, 224, 80],
  fridgeShop: ['general', 0, 7808, 64, 62],
  shelfShop: ['general', 66, 7808, 62, 64],
  shelfShop2: ['general', 130, 7808, 62, 64],
  shelfDark: ['general', 194, 7814, 58, 58],
  // nhà dân
  window: ['general', 96, 4432, 64, 32],
  mirror: ['general', 64, 4435, 31, 27],
  paintingA: ['general', 36, 4244, 56, 24],
  paintingB: ['general', 132, 4244, 54, 26],
  shelfGreen: ['general', 2, 4502, 62, 58],
  bookshelf: ['general', 98, 4497, 60, 62],
  shelfNarrow: ['general', 162, 4498, 30, 62],
  tvCabinet: ['general', 66, 4596, 62, 60],
  dresser: ['general', 66, 4680, 46, 56],
  fridge: ['general', 227, 4694, 29, 42],
  kitchen: ['general', 32, 4736, 126, 62],
  bedPink: ['general', 32, 4816, 50, 80],
  bedBlue: ['general', 128, 4824, 96, 72],
  bedBrown: ['general', 128, 4920, 96, 72],
  sofaBlueLong: ['general', 64, 5030, 96, 58],
  sofaOrange: ['general', 160, 5042, 96, 46],
  armchair: ['general', 64, 5090, 32, 62],
  loveseat: ['general', 128, 5104, 64, 48],
  tv: ['general', 64, 5156, 30, 28],
  chairRed: ['general', 68, 5184, 24, 32],
  tableWood: ['general', 2, 6786, 92, 62],
  rugBrown: ['general', 0, 3040, 96, 96],
  rugGreen: ['general', 0, 3136, 96, 96],
  rugPink: ['general', 0, 3242, 96, 76],
  rugBlue: ['general', 96, 3232, 96, 96],
  // sảnh Liên đoàn
  emblemLeague: ['general', 128, 6624, 128, 96],
  ropeRed: ['general', 6, 7218, 90, 42],
};

const sources = Object.fromEntries(Object.entries(SHEETS).map(([name, file]) => [name, readPng(path.join(SOURCE_DIR, file))]));

// Ô trống của bộ gạch vẽ dấu X đỏ; khung cắt ngang qua ô đó (quầy Mart) phải thấy trong suốt chứ không thấy dấu X
const TILE = 32, PLACEHOLDER_CELL = { sheet: 'center', column: 3, row: 0 };
const cellRow = (image, column, row, line) => {
  const from = ((row * TILE + line) * image.w + column * TILE) * 4;
  return image.rgba.subarray(from, from + TILE * 4);
};
const placeholder = sources[PLACEHOLDER_CELL.sheet];
for (const image of Object.values(sources)) {
  for (let row = 0; row < image.h / TILE; row++) for (let column = 0; column < image.w / TILE; column++) {
    let same = true;
    for (let line = 0; line < TILE && same; line++) same = cellRow(image, column, row, line).equals(cellRow(placeholder, PLACEHOLDER_CELL.column, PLACEHOLDER_CELL.row, line));
    if (same && image !== placeholder) for (let line = 0; line < TILE; line++) cellRow(image, column, row, line).fill(0);
  }
}

const parts = piece => (Array.isArray(piece[0]) ? piece : [piece]);
const sizeOf = piece => ({ w: Math.max(...parts(piece).map(p => p[3])), h: parts(piece).reduce((sum, p) => sum + p[4], 0) });

// xếp theo hàng: khung cao trước, hết chỗ ngang thì xuống hàng mới
const order = Object.keys(PIECES).sort((a, b) => sizeOf(PIECES[b]).h - sizeOf(PIECES[a]).h || a.localeCompare(b));
const placed = {};
let x = 0, y = 0, rowH = 0;
for (const name of order) {
  const { w, h } = sizeOf(PIECES[name]);
  if (x + w > ATLAS_WIDTH) { x = 0; y += rowH + GAP; rowH = 0; }
  placed[name] = [x, y, w, h];
  x += w + GAP; rowH = Math.max(rowH, h);
}
const atlasH = y + rowH;
const atlas = Buffer.alloc(ATLAS_WIDTH * atlasH * 4);
for (const [name, [ax, ay]] of Object.entries(placed)) {
  let offsetY = 0;
  for (const [sheet, sx, sy, w, h] of parts(PIECES[name])) {
    const src = sources[sheet];
    for (let row = 0; row < h; row++) {
      const from = ((sy + row) * src.w + sx) * 4;
      src.rgba.copy(atlas, ((ay + offsetY + row) * ATLAS_WIDTH + ax) * 4, from, from + w * 4);
    }
    offsetY += h;
  }
}
writePng(OUT_IMAGE, ATLAS_WIDTH, atlasH, atlas);

const lines = Object.keys(PIECES).map(name => `  ${name}: [${placed[name].join(', ')}],`);
fs.writeFileSync(OUT_DATA, `// Generated by tools/pack-indoor-atlas.mjs from the 4th gen Indoor Tileset (Akizakura16): edit the tool, not this file.
// [x, y, rộng, cao] của từng khung trong public/assets/map/indoor-gen4.png (ô gốc 32px).
export const INDOOR_ATLAS = {
${lines.join('\n')}
};
`);
console.log(`${Object.keys(PIECES).length} pieces -> ${ATLAS_WIDTH}x${atlasH}`);
