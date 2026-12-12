// NPC trong nhà và trong gym: sprite đi bộ, bản gốc ở docs/trainers.
// Bộ OpenMon (file *_Animations.png): mỗi sheet 216x416 là lưới 4 x 4 nhân vật; mỗi nhân vật 3 khung (bước trái, đứng, bước phải)
// x 4 hướng (xuống, trái, phải, lên), mỗi khung 18 x 26 px. Vài nhân vật lẻ có sheet riêng với cỡ khung và thứ tự hướng khác.

export const NPC_SCALE = 1.7;   // cao gần bằng người chơi (sheet trainer 32px vẽ phóng 1,25 lần trong nhà)
const OPENMON_DIRECTIONS = ['down', 'left', 'right', 'up'];
const OPENMON = { frameW: 18, frameH: 26, framesPerDirection: 3, standFrame: 1, directions: OPENMON_DIRECTIONS, scale: 1 };
const SINGLE_32 = { frameW: 32, frameH: 32, framesPerDirection: 3, standFrame: 1, directions: ['down', 'left', 'up', 'right'], scale: 0.9 };

// scale: nhân thêm để người trong sheet cao ngang người bộ OpenMon
const SHEETS = {
  townspeople: { file: 'assets/sprites/npcs/townspeople.png', ...OPENMON },
  townspeople2: { file: 'assets/sprites/npcs/townspeople2.png', ...OPENMON },
  forest: { file: 'assets/sprites/npcs/forest.png', ...OPENMON },
  miners: { file: 'assets/sprites/npcs/miners.png', ...OPENMON },
  water: { file: 'assets/sprites/npcs/water.png', ...OPENMON },
  // y tá Trung tâm Pokémon: 4 khung (đứng, bước, đứng, bước) mỗi hướng, ô 26 x 36 (tool đổi từ ảnh JPG phóng to về pixel gốc)
  nurse: { file: 'assets/sprites/npcs/nurse.png', frameW: 26, frameH: 36, framesPerDirection: 4, standFrame: 0, directions: OPENMON_DIRECTIONS, scale: 0.8 },
  bride: { file: 'assets/sprites/npcs/bride.png', ...SINGLE_32 },
  groom: { file: 'assets/sprites/npcs/groom.png', ...SINGLE_32 },
  valet: { file: 'assets/sprites/npcs/valet.png', ...SINGLE_32, framesPerDirection: 1, standFrame: 0, directions: ['down'] },   // chỉ có dáng quay mặt xuống
};
const images = {};
const portraits = {};   // ảnh hộp thoại của từng nhân vật (createNpcPortrait), vẽ một lần

// Nhân vật: [sheet, cột, hàng] trong lưới 4 x 4 của sheet
export const NPCS = {
  blondBoy: ['townspeople', 0, 0], capBoy: ['townspeople', 0, 1], youngWoman: ['townspeople', 0, 2], oldManCane: ['townspeople', 0, 3],
  purpleGirl: ['townspeople', 1, 0], sunHatGirl: ['townspeople', 1, 1], baldOldMan: ['townspeople', 1, 2], farmer: ['townspeople', 1, 3],
  greyHairMan: ['townspeople', 2, 0], vestMan: ['townspeople', 2, 1], greenShirtMan: ['townspeople', 2, 2], strawHatWoman: ['townspeople', 2, 3],
  pinkHairGirl: ['townspeople', 3, 0], curlyGirl: ['townspeople', 3, 1], shopClerk: ['townspeople', 3, 2], grandma: ['townspeople', 3, 3],
  schoolKid: ['townspeople2', 0, 0], capKid: ['townspeople2', 0, 1], shopper: ['townspeople2', 0, 2], sunglassesGuide: ['townspeople2', 0, 3],
  rocker: ['townspeople2', 1, 0], blondeGirl: ['townspeople2', 1, 1], housekeeper: ['townspeople2', 1, 2], butler: ['townspeople2', 1, 3],
  chef: ['townspeople2', 2, 0], baker: ['townspeople2', 2, 1], lady: ['townspeople2', 2, 2], gentleman: ['townspeople2', 2, 3],
  suitMan: ['townspeople2', 3, 0], greenHairGirl: ['townspeople2', 3, 1], policeman: ['townspeople2', 3, 2], policeChief: ['townspeople2', 3, 3],
  picnicker: ['forest', 0, 0], bugCatcherGirl: ['forest', 0, 1], scientist: ['forest', 0, 2], camperGirl: ['forest', 0, 3],
  gardener: ['forest', 1, 0], bugCatcher: ['forest', 1, 1], scientistMan: ['forest', 1, 2], camper: ['forest', 1, 3],
  hiker: ['forest', 2, 0], lumberjack: ['forest', 2, 1], wildMan: ['forest', 2, 2], ranger: ['forest', 2, 3],
  hikerGirl: ['forest', 3, 0], woodcutter: ['forest', 3, 1], explorer: ['forest', 3, 2], rangerScout: ['forest', 3, 3],
  workerSign: ['miners', 0, 0], minerBlond: ['miners', 0, 1], minerGreen: ['miners', 0, 2], minerGirl: ['miners', 0, 3],
  workerShovel: ['miners', 1, 0], foreman: ['miners', 1, 1], minerRock: ['miners', 1, 2], workerGirl: ['miners', 1, 3],
  workerPlank: ['miners', 2, 0], diggerMan: ['miners', 2, 1], drillWorker: ['miners', 2, 2], workerHelmet: ['miners', 2, 3],
  workerBig: ['miners', 3, 0], lumberWorker: ['miners', 3, 1], flagGirl: ['miners', 3, 2], pickaxeGirl: ['miners', 3, 3],
  swimmerGirl: ['water', 0, 0], swimmer: ['water', 0, 1], tourist: ['water', 0, 2], beachBoy: ['water', 0, 3],
  sailorGirl: ['water', 1, 0], sailor: ['water', 1, 1], touristWoman: ['water', 1, 2], floatGirl: ['water', 1, 3],
  lifeguardGirl: ['water', 2, 0], lifeguard: ['water', 2, 1], blackBelt: ['water', 2, 2], diver: ['water', 2, 3],
  fisherman: ['water', 3, 0], fishermanSitting: ['water', 3, 1], beautyGirl: ['water', 3, 2], raincoatGirl: ['water', 3, 3],
  nurseJoy: ['nurse', 0, 0], bride: ['bride', 0, 0], groom: ['groom', 0, 0], valet: ['valet', 0, 0],
};

function npcImage(name) {
  if (!images[name]) {
    const image = new Image();
    image.addEventListener('error', () => console.error(`NPC sprites: could not load ${SHEETS[name].file}.`));
    image.src = SHEETS[name].file;
    images[name] = image;
  }
  const image = images[name];
  return image.complete && image.naturalWidth > 0 ? image : null;
}
// nạp sẵn mọi sheet (vài chục KB mỗi cái) để NPC không hiện muộn lúc vừa bước vào nhà
Object.keys(SHEETS).forEach(npcImage);

// Góc trên-trái của khung frame, hướng dir (sheet không có hướng đó thì quay xuống) của nhân vật id trong sheet
function findFrameOrigin(id, dir, frame) {
  const [sheetName, column, row] = NPCS[id];
  const sheet = SHEETS[sheetName], directionRow = Math.max(0, sheet.directions.indexOf(dir));
  return [(column * sheet.framesPerDirection + frame) * sheet.frameW, (row * sheet.directions.length + directionRow) * sheet.frameH];
}

// Ảnh nhân vật id đứng quay mặt ra (data URL, cỡ một khung) cho khung ảnh hộp thoại; null khi sheet chưa nạp xong
export function createNpcPortrait(id) {
  if (portraits[id]) return portraits[id];
  const sheet = SHEETS[NPCS[id][0]], image = npcImage(NPCS[id][0]);
  if (!image) return null;
  const canvas = document.createElement('canvas');
  canvas.width = sheet.frameW;
  canvas.height = sheet.frameH;
  const [sourceX, sourceY] = findFrameOrigin(id, 'down', sheet.standFrame);
  canvas.getContext('2d').drawImage(image, sourceX, sourceY, sheet.frameW, sheet.frameH, 0, 0, sheet.frameW, sheet.frameH);
  portraits[id] = canvas.toDataURL();
  return portraits[id];
}

// Khung đang bước theo nhịp walk (tăng dần khi đi, mỗi đơn vị một khung): đứng, bước một chân, đứng, bước chân kia như người chơi.
// Sheet 4 khung đã xếp sẵn theo nhịp đó; sheet 1 khung thì đứng yên.
export function findNpcWalkFrame(id, walk) {
  const sheet = SHEETS[NPCS[id][0]], step = Math.floor(walk) & 3;
  if (sheet.framesPerDirection === 3) return [sheet.standFrame, 0, sheet.standFrame, 2][step];
  return step % sheet.framesPerDirection;
}

// Vẽ NPC id quay mặt dir (sheet không có hướng đó thì quay xuống); (x, y) là giữa thân như người chơi (World.drawPlayer),
// chân ở y + 13 * scale. frame: khung trong hướng đó (mặc định đứng yên). Sheet chưa nạp thì chưa vẽ gì.
export function drawNpc(ctx, id, x, y, dir = 'down', scale = NPC_SCALE, frame) {
  const sheet = SHEETS[NPCS[id][0]], image = npcImage(NPCS[id][0]);
  if (!image) return;
  const [sourceX, sourceY] = findFrameOrigin(id, dir, frame ?? sheet.standFrame);
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 12, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(sheet.scale, sheet.scale);
  ctx.drawImage(image, sourceX, sourceY, sheet.frameW, sheet.frameH, -sheet.frameW / 2, 13 / sheet.scale - sheet.frameH, sheet.frameW, sheet.frameH);
  ctx.restore();
}

// Vẽ NPC id nằm ngủ: dáng đứng quay mặt ra xoay ngang, đầu về phía headSide ('left' | 'right'); (x, y) là giữa khung ảnh, không có bóng
export function drawLyingNpc(ctx, id, x, y, headSide, scale = NPC_SCALE) {
  const sheet = SHEETS[NPCS[id][0]], image = npcImage(NPCS[id][0]);
  if (!image) return;
  const [sourceX, sourceY] = findFrameOrigin(id, 'down', sheet.standFrame);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(headSide === 'left' ? -Math.PI / 2 : Math.PI / 2);
  ctx.scale(scale * sheet.scale, scale * sheet.scale);
  ctx.drawImage(image, sourceX, sourceY, sheet.frameW, sheet.frameH, -sheet.frameW / 2, -sheet.frameH / 2, sheet.frameW, sheet.frameH);
  ctx.restore();
}
