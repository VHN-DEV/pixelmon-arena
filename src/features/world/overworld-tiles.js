// Gạch vẽ bản đồ ngoài trời, lấy từ bộ "Public Tiles" 32px của chaoticcherrycake (bản gốc ở docs/map).
// Mọi toạ độ là pixel trong ảnh public/assets/map/public-tiles-32.png (lưới 8 cột x 32px).
// Các khối địa hình trong ảnh nằm lệch nửa ô (lưới 16px), nên ghi toạ độ pixel thay vì số ô.

const SHEET_URL = 'assets/map/public-tiles-32.png';
const QUARTER = 16;   // autotile ghép mỗi ô 32px từ 4 mảnh 16px

const sheet = new Image();
sheet.addEventListener('error', () => console.error(`Overworld tiles: could not load ${SHEET_URL}; the map is drawn in flat colours instead.`));
sheet.src = SHEET_URL;

export function isTileSheetReady() {
  return sheet.complete && sheet.naturalWidth > 0;
}

// Ô 32x32 vẽ nguyên khối: [x, y]
export const GROUND_TILES = {
  grass: [96, 2240],
  grassTuft: [64, 2272],
  grassFlowers: [128, 2240],
  tallGrass: [160, 2784],      // búi cỏ cao nền trong suốt, đặt lên cỏ thường
  frostedGrass: [224, 2720],   // búi cỏ phủ sương của đồng tuyết
  dryGrass: [224, 2304],       // cỏ khô của sa mạc và núi lửa
  reeds: [160, 2816],          // lau sậy của đầm lầy
  bridgeDeck: [32, 8800],      // ván cầu tàu nằm ngang, dùng cho cầu đi theo chiều dọc
};

// Autotile: island = góc trên-trái khối đảo 64x64 (4x4 mảnh: góc ngoài, mép, phần giữa), inner = ô 32x32 chứa 4 góc lõm.
// innerAtCenter: góc lõm vẽ dồn vào giữa ô inner (mảnh trên-trái của ô inner dùng cho góc dưới-phải), thay vì ở 4 góc ô.
export const AUTOTILES = {
  sand: { island: [16, 2000], inner: [208, 2000], innerAtCenter: true },
  path: { island: [16, 2192], inner: [112, 2192], innerAtCenter: true },
  rock: { island: [16, 2544], inner: [208, 2512], innerAtCenter: true },
  town: { island: [112, 2960], inner: [208, 2960], innerAtCenter: true },
  water: { island: [16, 4016], inner: [208, 4016], innerAtCenter: false },
  snow: { island: [16, 2736], inner: [112, 2768], innerAtCenter: true },
  ash: { island: [16, 3152], inner: [208, 3152], innerAtCenter: true },      // đất đỏ núi lửa
  lava: { island: [16, 4560], inner: [208, 4560], innerAtCenter: true },     // hồ dung nham viền đá
  marsh: { island: [112, 4560], inner: [208, 4624], innerAtCenter: true },   // vũng lầy nước đục
  cliff: { island: [112, 5104], inner: [208, 5136], innerAtCenter: true },   // khối núi đá nhô cao, mép dưới là vách
  cavefloor: { island: [112, 5552], inner: [208, 5600], innerAtCenter: true },  // nền đất hang sáng màu cho nổi trên vách (chỉ dùng phần giữa)
  cavewall: { island: [112, 5424], inner: [208, 5456], innerAtCenter: true },   // vách hang đá xếp lớp
};

// Sprite cây: ô 64 rộng; footY = chân gốc cây trong sprite, đặt trùng mép dưới ô bản đồ.
// Mỗi hàng cây trong ảnh có 4 sắc; bỏ sắc vàng nhạt ở cột đầu vì đứng cạnh cỏ trông lốm đốm.
const GREEN_SHADES = [64, 128, 192];
const treeRow = (y, h, footY, columns = GREEN_SHADES) => columns.map(x => ({ x, y, w: 64, h, footY }));
export const TREE_SPRITES = {
  meadow: [...treeRow(64, 64, 61), ...treeRow(192, 64, 60)],
  forest: [...treeRow(576, 96, 83), ...treeRow(672, 96, 90)],
  autumn: treeRow(320, 64, 56, [0, 64, 128]),
  pine: [...treeRow(384, 96, 89), ...treeRow(480, 96, 83)],
  // cây tuyết = cây thông hoặc cây tán rộng, phủ thêm lớp tuyết vẽ sẵn cùng khuôn ở snowY
  snow: [...treeRow(384, 96, 89).map(tree => ({ ...tree, snowY: tree.y + 640 })), ...treeRow(576, 96, 83, [64, 192]).map(tree => ({ ...tree, snowY: tree.y + 544 }))],
  palm: [{ x: 0, y: 1344, w: 64, h: 64, footY: 52 }, { x: 128, y: 1344, w: 64, h: 64, footY: 50 }],
  cactus: [{ x: 192, y: 1280, w: 64, h: 64, footY: 56 }],
  dead: [{ x: 64, y: 1472, w: 64, h: 64, footY: 55 }, { x: 128, y: 1472, w: 64, h: 64, footY: 58 }],
  smallPine: [{ x: 0, y: 1280, w: 32, h: 64, footY: 56 }, { x: 32, y: 1280, w: 32, h: 64, footY: 56 }],
};

export const BOULDER_SPRITES = [{ x: 0, y: 6272, w: 32, h: 32, footY: 30 }, { x: 32, y: 6272, w: 32, h: 32, footY: 30 }];

// Hang động (cave-builder.js), theo kiểu hang: miệng hang ngoài trời, đá nép vách trong hang; pha lê phát sáng; một đoạn thang gỗ
export const CAVE_MOUTH_SPRITES = {
  rock: { x: 205, y: 6440, w: 40, h: 40, footY: 39 },
  ice: { x: 140, y: 6440, w: 40, h: 40, footY: 39 },
};
export const CAVE_ROCK_SPRITES = {
  rock: [{ x: 0, y: 6305, w: 32, h: 31, footY: 30 }, { x: 0, y: 6338, w: 32, h: 30, footY: 29 }, { x: 64, y: 6304, w: 32, h: 32, footY: 31 }],
  ice: [{ x: 0, y: 6305, w: 32, h: 31, footY: 30 }, { x: 8, y: 6377, w: 15, h: 15, footY: 14 }, { x: 42, y: 6378, w: 15, h: 15, footY: 14 }],
  magma: [{ x: 65, y: 6338, w: 30, h: 29, footY: 28 }, { x: 136, y: 6313, w: 16, h: 16, footY: 15 }],
};
export const CRYSTAL_SPRITES = [
  { x: 201, y: 6282, w: 15, h: 15, footY: 14 }, { x: 232, y: 6276, w: 16, h: 25, footY: 24 }, { x: 169, y: 6377, w: 15, h: 16, footY: 15 },
];
export const LADDER_PIECE = [0, 9408, 32, 32];   // hai thanh thang: [x, y, rộng, cao]
export const LAMP_SPRITE = { x: 64, y: 9088, w: 32, h: 64, footY: 62 };
export const LAMP_HEAD_HEIGHT = 42;   // đèn sáng ở độ cao này phía trên chân cột

// Nhà: số ô chắn đường của mỗi loại nằm ở BUILDING_FOOTPRINT (region-builder.js), cửa ở giữa hàng dưới cùng.
// bodyCenterX/bodyBottomY: tâm và đáy thân nhà trong sprite (không tính bóng đổ), để thân nhà khớp đúng các ô đó.
export const BUILDING_SPRITES = {
  center: { x: 0, y: 11520, w: 96, h: 128, bodyCenterX: 47, bodyBottomY: 96 },
  mart: { x: 96, y: 11520, w: 96, h: 128, bodyCenterX: 44, bodyBottomY: 96 },
  gym: { x: 0, y: 17024, w: 128, h: 160, bodyCenterX: 57, bodyBottomY: 118 },
  league: { x: 32, y: 17344, w: 192, h: 192, bodyCenterX: 95, bodyBottomY: 160 },
};
// Nhà dân trang trí trong thị trấn: mái đỏ, mái xanh dương, nhà mái tôn xanh lá
export const HOUSE_SPRITES = [
  { x: 0, y: 12256, w: 96, h: 128, bodyCenterX: 46, bodyBottomY: 95 },
  { x: 96, y: 12256, w: 128, h: 128, bodyCenterX: 56, bodyBottomY: 96 },
  { x: 0, y: 12384, w: 96, h: 128, bodyCenterX: 46, bodyBottomY: 95 },
  { x: 96, y: 12384, w: 128, h: 128, bodyCenterX: 56, bodyBottomY: 96 },
  { x: 0, y: 12704, w: 96, h: 128, bodyCenterX: 40, bodyBottomY: 97 },
  { x: 96, y: 12704, w: 128, h: 128, bodyCenterX: 48, bodyBottomY: 97 },
];

export function drawTile(ctx, [x, y], px, py) {
  ctx.drawImage(sheet, x, y, 32, 32, px, py, 32, 32);
}

// Một khung chữ nhật bất kỳ của ảnh gạch: [x, y, rộng, cao], vẽ nguyên cỡ tại (px, py)
export function drawSheetRect(ctx, [x, y, w, h], px, py) {
  ctx.drawImage(sheet, x, y, w, h, px, py, w, h);
}

// Vẽ sprite sao cho điểm (footX, footY) của bản đồ là chân sprite (giữa, footY trong sprite); cây tuyết vẽ thêm lớp tuyết.
export function drawSpriteAtFoot(ctx, sprite, footX, footY) {
  const left = Math.round(footX - sprite.w / 2), top = Math.round(footY - sprite.footY);
  ctx.drawImage(sheet, sprite.x, sprite.y, sprite.w, sprite.h, left, top, sprite.w, sprite.h);
  if (sprite.snowY) ctx.drawImage(sheet, sprite.x, sprite.snowY, sprite.w, sprite.h, left, top, sprite.w, sprite.h);
}

export function drawBuildingSprite(ctx, sprite, footprintCenterX, footprintBottomY) {
  ctx.drawImage(sheet, sprite.x, sprite.y, sprite.w, sprite.h, footprintCenterX - sprite.bodyCenterX, footprintBottomY - sprite.bodyBottomY, sprite.w, sprite.h);
}

// Phần dưới của búi cỏ cao (tile: một ô cỏ cao trong GROUND_TILES), vẽ đè lên chân nhân vật đang đứng trong cỏ.
export function drawTallGrassFront(ctx, [x, y], px, py) {
  const top = 24;   // chỉ che phần chân: búi cỏ dày, che cao hơn thì nhân vật gần như biến mất
  ctx.drawImage(sheet, x, y + top, 32, 32 - top, px, py + top, 32, 32 - top);
}

// Ghép một ô autotile từ 4 mảnh 16px. isSame(dx, dy): ô lân cận có cùng loại địa hình không.
// Mỗi mảnh xét 3 ô lân cận phía nó (ngang, dọc, chéo): khác cả hai phía là góc ngoài, khác một phía là mép,
// giống hết là phần giữa, chỉ khác ô chéo là góc lõm.
export function drawAutotile(ctx, autotile, px, py, isSame) {
  for (const signY of [-1, 1]) {
    for (const signX of [-1, 1]) {
      const sameHorizontal = isSame(signX, 0);
      const sameVertical = isSame(0, signY);
      const quarterX = signX < 0 ? 0 : 1;
      const quarterY = signY < 0 ? 0 : 1;
      let sourceX, sourceY;
      if (sameHorizontal && sameVertical && !isSame(signX, signY)) {
        const [innerX, innerY] = autotile.inner;
        sourceX = innerX + (autotile.innerAtCenter ? 1 - quarterX : quarterX) * QUARTER;
        sourceY = innerY + (autotile.innerAtCenter ? 1 - quarterY : quarterY) * QUARTER;
      } else {
        const [islandX, islandY] = autotile.island;
        // cột/hàng mảnh trong khối đảo 4x4: 0 và 3 là mép ngoài, 1 và 2 là phía trong
        const column = sameHorizontal ? 1 + quarterX : quarterX * 3;
        const row = sameVertical ? 1 + quarterY : quarterY * 3;
        sourceX = islandX + column * QUARTER;
        sourceY = islandY + row * QUARTER;
      }
      ctx.drawImage(sheet, sourceX, sourceY, QUARTER, QUARTER, px + quarterX * QUARTER, py + quarterY * QUARTER, QUARTER, QUARTER);
    }
  }
}
