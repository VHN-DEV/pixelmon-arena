// The floors of the arenas painted as one picture (engine patch 41-picture-arenas), as battle fields see them (field.js): what each is
// made of, what a heavy blow or a move's element does to it, and the arena's own air: leaves, embers, snow, and what shakes loose
// from its surroundings when a blow makes the ground tremble. On the Unown ruins the signs carved in the floor light up at a
// mystical move, as Unown answer such powers in the anime.
import { BREAK, FieldGrid, GROUND } from './field-grid.js';
import { splashAt } from './field-swim.js';

/**
 * A picture arena's floor.
 * @typedef {object} ArenaFloor
 * @property {'grass'|'water'|'ice'|'lava'|'stone'} kind  the battle field whose rules it follows (stone: none); its liquid: water, lava
 * @property {number} ground   the GROUND all of it is; bare: the GROUND of its spots that are not green in the picture
 * @property {{ [ground: number]: string }} [breaks]  what a heavy blow does (BREAK), by the ground it lands on
 * @property {number} [holes]  how many holes it takes before it holds; [closesAfter]: ticks after which a hole of lava has cooled over
 * @property {string[]} [erupts]  types whose strong moves break it as a crater does
 * @property {object} air      what drifts over it (AIR below)
 * @property {string} icon, label, color, help  for the tag over the arena
 */
/** @type {Record<string, ArenaFloor>} by the engine's arena key */
export const ARENA_FLOORS = {
  grassstadium: {
    kind: 'grass', ground: GROUND.GRASS, air: 'pollen', icon: '🌿', label: 'Sân cỏ', color: '#6ccf5a',
    help: 'Hệ Grass đứng trên cỏ hồi 1/16 HP mỗi 3 giây, chiêu Grass của chúng mạnh hơn 20%. Chiêu Fire đốt cỏ: lửa cháy 5 giây (Pokémon đứng trong lửa mất máu, có thể bị bỏng) rồi để lại đất cháy. Chiêu Water dập lửa.',
  },
  forestclearing: {
    kind: 'grass', ground: GROUND.GRASS, bare: GROUND.LAND, air: 'leaves', icon: '🌳', label: 'Bãi đất trong rừng', color: '#7fae4c',
    help: 'Các mảng cỏ bén lửa khi trúng chiêu Fire, nền đất thì không; chiêu Water dập lửa. Hệ Grass đứng trên cỏ hồi 1/16 HP mỗi 3 giây, chiêu Grass của chúng mạnh hơn 20%. Đòn mạnh làm rung cây, lá rụng xuống sân.',
  },
  seasidedeck: {
    kind: 'water', ground: GROUND.WOOD, breaks: { [GROUND.WOOD]: BREAK.PLANKS, [GROUND.SCORCHED]: BREAK.PLANKS }, holes: 5, erupts: ['ground', 'rock', 'fighting', 'steel'],
    air: 'sea', icon: '🌊', label: 'Sàn gỗ trên biển', color: '#4aa8f0',
    help: 'Sàn gỗ trên biển. Đòn nặng làm thủng ván (nhiều nhất 5 lỗ), bên dưới là nước: loài biết bơi xuống lặn né đòn, loài khác nhảy qua hoặc bơi vào. Chiêu Fire đốt cháy ván, chiêu Water dập lửa, chiêu Ice đóng băng lỗ thủng. Trong nước, chiêu Electric mạnh gấp rưỡi, chiêu Fire yếu đi một nửa.',
  },
  volcaniccrater: {
    kind: 'lava', ground: GROUND.LAND, breaks: { [GROUND.LAND]: BREAK.ROCK, [GROUND.CRUST]: BREAK.ROCK }, holes: 4, closesAfter: 600, erupts: ['ground', 'rock', 'fire'],
    air: 'embers', icon: '🌋', label: 'Nền đá trên nham thạch', color: '#ff7a30',
    help: 'Đòn nặng làm nền đá vỡ, nham thạch trào lên thành vũng trong 10 giây rồi nguội lại. Pokémon không phải hệ Fire, không bay mà rơi vào thì bị bỏng và mất máu tới khi ra khỏi. Chiêu Water và Ice làm nguội nham thạch ngay. Chiêu Fire mạnh hơn 20%.',
  },
  frozenrink: {
    kind: 'ice', ground: GROUND.ICE, air: 'snow', icon: '❄', label: 'Sàn băng', color: '#9fe0f8',
    help: 'Mặt băng trơn: Pokémon trúng đòn trượt xa hơn, hệ Ice trượt băng nhanh hơn. Đòn nổ mạnh làm vỡ băng, chiêu Fire khoét lỗ thành nước (ai biết bơi thì lặn né đòn được), chiêu Ice đóng băng lại.',
  },
  unownruins: {
    kind: 'stone', ground: GROUND.LAND, air: 'dust', glyphs: true, icon: '🏛', label: 'Phế tích Unown', color: '#c8b088',
    help: 'Nền gạch cổ khắc chữ Unown. Chiêu Psychic, Ghost, Fairy và Dragon làm các chữ phát sáng. Đòn mạnh làm rung cột đá, cát và đá vụn rơi xuống.',
  },
};

/** A picture's pixel this much greener than it is red is grass; each spot is what most of the spots this near are, px. */
const GREENER = 6;
const GREEN_REACH_PX = 2;

/**
 * The floor as a grid of grounds.
 * @param {ArenaFloor} floor
 * @param {ImageData} picture  the floor in the arena's picture, one px a cell
 * @returns {FieldGrid}
 */
export function buildArenaGrid(floor, picture) {
  const { width, height, data } = picture, grid = new FieldGrid(width, height, floor.ground);
  if (floor.bare !== undefined) {
    const greener = Int8Array.from(grid.cells, (cell, i) => (data[i * 4 + 1] - data[i * 4] > GREENER ? 1 : -1));
    for (let i = 0; i < greener.length; i++) {
      let votes = 0;
      const column = i % width, row = (i - column) / width;
      grid.forEachIn(column - GREEN_REACH_PX, row - GREEN_REACH_PX, column + GREEN_REACH_PX + 1, row + GREEN_REACH_PX + 1, (c, r, j) => (votes += greener[j]));
      if (votes < 0) grid.cells[i] = floor.bare;
    }
  }
  grid.measureDepth(floor.kind === 'water' ? GROUND.WOOD : floor.kind === 'ice' ? GROUND.ICE : -1);
  grid.keepLaid();
  return grid;
}

const LEAF = [[[0, [122, 176, 52], 1], [0.85, [104, 152, 44], 1], [1, [90, 130, 40], 0]], [[0, [204, 190, 70], 1], [0.85, [186, 160, 54], 1], [1, [150, 120, 40], 0]], [[0, [62, 128, 48], 1], [0.85, [52, 110, 42], 1], [1, [40, 90, 36], 0]]];
const POLLEN = [[[0, [255, 252, 224], 0], [0.2, [255, 250, 214], 0.85], [1, [255, 244, 180], 0]]];
const GLINT = [[[0, [255, 255, 255], 0], [0.5, [244, 253, 255], 0.95], [1, [200, 240, 255], 0]]];
const EMBER = [[[0, [255, 236, 150], 1], [0.4, [255, 150, 44], 0.95], [1, [150, 36, 16], 0]]];
const SNOW = [[[0, [255, 255, 255], 0], [0.1, [255, 255, 255], 0.95], [0.9, [240, 248, 255], 0.95], [1, [226, 240, 252], 0]]];
const DUST = [[[0, [226, 202, 146], 0], [0.3, [222, 196, 140], 0.3], [1, [206, 178, 122], 0]]];
const RUBBLE = [[[0, [176, 158, 128], 1], [0.9, [130, 114, 92], 1], [1, [110, 96, 78], 0]]];

/**
 * What drifts over each arena: `every` so many ticks one particle more (from: over all of it, or only round it), of one of these stops;
 * and what a tremble brings down: `loose` particles for each unit of the shake, and splashes in the liquid round the floor.
 */
const AIR = {
  pollen: { every: 14, stops: POLLEN, make: () => ({ z: 4 + Math.random() * 30, vx: 0.15 + Math.random() * 0.2, vz: 0.03, life: 200, size: 1, shape: 'px' }), loose: 0 },
  leaves: { every: 26, stops: LEAF, make: () => fallingFrom(50 + Math.random() * 40, 0.4, { vx: (Math.random() - 0.3) * 0.5, size: 1.8 + Math.random(), shape: 'shard', rot: Math.random() * 6, vrot: 0.05 }), loose: 26 },
  sea: { every: 4, round: true, stops: GLINT, make: () => ({ life: 34, size: 1.5, shape: 'px' }), loose: 0, splashes: 'water' },
  embers: { every: 9, stops: EMBER, make: () => ({ z: 2, vx: (Math.random() - 0.5) * 0.4, vz: 0.35 + Math.random() * 0.5, life: 110, size: 1.6, size1: 0.6, shape: 'px', add: true }), loose: 10, splashes: 'lava' },
  snow: { every: 5, stops: SNOW, make: () => fallingFrom(70 + Math.random() * 50, 0.5, { vx: 0.12 + Math.random() * 0.2, size: 1 + Math.random(), shape: 'px' }), loose: 40 },
  dust: { every: 22, stops: DUST, make: () => ({ z: 3, vx: 0.35 + Math.random() * 0.3, vz: 0.04, life: 150, size: 3, size1: 8, shape: 'pxpuff' }), loose: 0, rubble: 14 },
};
/** A particle that comes down from a height at a speed, and is gone when it touches the ground. */
function fallingFrom(height, speed, more) {
  return { z: height, vz: -speed, life: Math.round(height / speed), ...more };
}

/** How far round the floor its surroundings reach, px. */
const ROUND_PX = 46;
/** A shake weaker than this brings nothing down; a tremble answers at most this often, ticks, and as if no stronger than this. */
const TREMBLE_FROM = 0.3;
const TREMBLE_GAP_TICKS = 45;
const TREMBLE_MOST = 1;

/** The types whose moves light the Unown signs, and the light, [r, g, b]; how long a sign glows, ticks. */
const GLYPH_LIGHTS = { psychic: [255, 130, 220], ghost: [170, 120, 255], fairy: [255, 190, 230], dragon: [120, 160, 255] };
const GLYPH_GLOW_TICKS = 150;
/** The signs are cut darker than the bricks: a pixel is one of theirs when this share of the pixels round it (within reach px on a floor
 *  720 px long: farther than the thin joints between the bricks are wide) are darker than this (0..255). */
const GLYPH_DARK = 145;
const GLYPH_SHARE = 0.6;
const GLYPH_REACH = { px: 2, floor: 720 };
/** Strokes no farther apart than this, px on that floor, are one sign; one smaller than this, or this near the floor's left or right side, is rubble or moss. */
const GLYPH_GAP_PX = 4;
const GLYPH_LEAST_PX = 300;
const GLYPH_FROM_SIDE_PX = 38;

/** What lives over a picture arena besides the battle. */
export class ArenaAir {
  /**
   * @param {object} b the engine's battle
   * @param {ArenaFloor} floor
   */
  constructor(b, floor) {
    this.b = b;
    this.air = AIR[floor.air];
    this.hasGlyphs = !!floor.glyphs;
    this.trembledAt = -1e9;
    this.glow = null;      // { colour, since }
    const { shakeAdd } = b;
    if (shakeAdd) b.shakeAdd = (amount, ...rest) => { if (amount >= TREMBLE_FROM) this.tremble(Math.min(TREMBLE_MOST, amount)); return shakeAdd.call(b, amount, ...rest); };
  }

  /** The floor's picture as it is laid now: at the start, and when the arena has turned. */
  layOut(picture) {
    this.glyphs = this.hasGlyphs ? glyphsOf(picture) : null;
    this.lit = null;
  }

  /** A place over the floor, or only round it. */
  place(onlyRound) {
    const { W, H } = this.b, x = -ROUND_PX + Math.random() * (W + 2 * ROUND_PX), y = -ROUND_PX + Math.random() * (H + 2 * ROUND_PX);
    if (!onlyRound || x < -8 || x > W + 8 || y < -8 || y > H + 12) return { x, y };
    return Math.random() < 0.5 ? { x: x < W / 2 ? -10 - Math.random() * ROUND_PX : W + 10 + Math.random() * ROUND_PX, y } : { x, y: y < H / 2 ? -10 - Math.random() * ROUND_PX : H + 14 + Math.random() * ROUND_PX };
  }

  drop(stops, more, onlyRound) {
    this.b.fx?.add({ ...this.place(onlyRound), add: false, stops: stops[Math.floor(Math.random() * stops.length)], ...more });
  }

  tick() {
    const { every, stops, make, round } = this.air;
    if (this.b.tick % every === 0) this.drop(stops, make(), round);
  }

  /** The ground shakes: leaves, snow or sand come down, the sea or the lava round the floor leaps. */
  tremble(amount) {
    const { b, air } = this;
    if (b.tick - this.trembledAt < TREMBLE_GAP_TICKS) return;
    this.trembledAt = b.tick;
    for (let i = 0; i < air.loose * amount; i++) this.drop(air.stops, air.make());
    for (let i = 0; i < (air.rubble || 0) * amount; i++) {
      this.drop(RUBBLE, { z: 20 + Math.random() * 30, vx: (Math.random() - 0.5) * 0.6, grav: 0.2, bounce: 0.3, life: 60, size: 1.4 + Math.random(), shape: 'px' }, true);
      this.drop(DUST, { z: 4, vz: 0.2, life: 60, size: 4, size1: 12, shape: 'pxpuff' }, true);
    }
    if (air.splashes) for (let i = 0; i < 1 + Math.round(2 * amount); i++) { const { x, y } = this.place(true); splashAt(b, x, y, 0.7 + amount * 0.5, air.splashes); }
  }

  /** A move of a type has struck: the signs answer the mystical ones. */
  answer(type) {
    const colour = GLYPH_LIGHTS[type];
    if (!this.glyphs || !colour) return;
    if (this.glow?.colour !== colour) this.lit = null;
    this.glow = { colour, since: this.b.tick };
  }

  /** The signs alight, breathing as they fade; drawn on the floor. */
  draw(context, frame) {
    if (!this.glow || !this.glyphs) return;
    const age = this.b.tick - this.glow.since;
    if (age >= GLYPH_GLOW_TICKS) { this.glow = null; return; }
    this.lit ??= tinted(this.glyphs, this.glow.colour);
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.imageSmoothingEnabled = false;
    context.globalAlpha = Math.min(1, age / 8) * (1 - age / GLYPH_GLOW_TICKS) * (0.75 + 0.25 * Math.sin(frame * 0.18));
    context.drawImage(this.lit, 0, 0);
    context.restore();
  }
}

/** The signs in the floor's picture, white with a soft rim, the rest clear. */
function glyphsOf({ width, height, data }) {
  const scale = Math.max(width, height) / GLYPH_REACH.floor, reach = Math.max(1, Math.round(GLYPH_REACH.px * scale));
  const clamp = (value, most) => Math.min(most, Math.max(0, value)), isDark = new Uint8Array(width * height), sign = new Uint8Array(width * height);
  for (let i = 0; i < isDark.length; i++) isDark[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11 < GLYPH_DARK ? 1 : 0;
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    let dark = 0;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) dark += isDark[clamp(y + dy, height - 1) * width + clamp(x + dx, width - 1)];
    sign[i] = dark >= GLYPH_SHARE * (2 * reach + 1) ** 2 ? 1 : 0;
  }
  dropRubble(sign, width, height, scale);
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), context = canvas.getContext('2d'), image = context.createImageData(width, height);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    let near = 9;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (sign[clamp(y + dy, height - 1) * width + clamp(x + dx, width - 1)]) near = Math.min(near, Math.hypot(dx, dy));
    if (near > 2.5) continue;
    image.data.fill(255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = near === 0 ? 235 : near < 1.5 ? 110 : 45;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Clears what is too small, or too near the sides, to be a sign. */
function dropRubble(mask, width, height, scale) {
  const seen = new Uint8Array(mask.length), side = GLYPH_FROM_SIDE_PX * scale, gap = Math.round(GLYPH_GAP_PX * scale);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const spot = [start];
    let nearSide = false;
    seen[start] = 1;
    for (let n = 0; n < spot.length; n++) {
      const x = spot[n] % width, y = (spot[n] - x) / width;
      nearSide ||= x < side || x > width - side;
      for (let row = Math.max(0, y - gap); row <= Math.min(height - 1, y + gap); row++)
        for (let column = Math.max(0, x - gap); column <= Math.min(width - 1, x + gap); column++) { const i = row * width + column; if (mask[i] && !seen[i]) { seen[i] = 1; spot.push(i); } }
    }
    if (nearSide || spot.length < GLYPH_LEAST_PX * scale * scale) for (const i of spot) mask[i] = 0;
  }
}

function tinted(mask, [r, g, b]) {
  const canvas = Object.assign(document.createElement('canvas'), { width: mask.width, height: mask.height }), context = canvas.getContext('2d');
  context.drawImage(mask, 0, 0);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = `rgb(${r}, ${g}, ${b})`;
  context.fillRect(0, 0, mask.width, mask.height);
  return canvas;
}
