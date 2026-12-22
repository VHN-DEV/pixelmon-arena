// Draws a battle field's floor in the arena's pixel-art style: painted once into the arena's ground canvas (so the engine's own
// craters, scorch marks and puddles land on top of it, as on any floor), again where a move changes it, plus what moves every frame
// (glints on the ice, the lava's glow, grass fires; the water's surface is field-waves.js's). A picture arena keeps its picture: only
// what moves changed on its floor is painted over it (paintOnPicture). Used by field.js; the floor is field-grid.js's FieldGrid.
import { GROUND } from './field-grid.js';

/** How far from a change of ground the shading looks (foam, sand rims, lava crust), px. */
const EDGE_REACH_PX = 24;
/** The stone curb drawn round the field's edge, px. */
const CURB_PX = 3;
/** A grass fire has one tongue of flame for this much of its area, px². */
const FLAME_AREA_PX2 = 42;
/** Water this deep (from the basin's shore, px) is painted darkest. */
const DEEP_WATER_PX = 48;

const PALETTE = {
  foam: [236, 250, 255], shallowLight: [150, 222, 232], shallow: [112, 200, 224], mid: [62, 150, 210], deep: [38, 104, 182],
  deeper: [30, 82, 158],
  coldShallow: [92, 158, 202], coldDeep: [40, 86, 142],
  wetSand: [198, 178, 128], sand: [232, 212, 160], sandLight: [244, 228, 184], turf: [100, 172, 70], turfDark: [80, 146, 58],
  turfLight: [134, 200, 92], cliff: [150, 110, 72], cliffDark: [112, 80, 52], cliffLight: [178, 136, 92],
  ice: [196, 232, 248], iceLight: [228, 246, 255], iceCrack: [146, 196, 226], iceRim: [248, 253, 255],
  lavaCore: [255, 214, 96], lavaHot: [255, 136, 36], lavaEdge: [204, 64, 24], lavaCrust: [86, 30, 22],
  basalt: [74, 64, 68], basaltDark: [54, 46, 52], basaltLight: [100, 88, 92], heated: [150, 62, 36], ember: [214, 84, 34],
  crust: [48, 42, 48], crustDark: [34, 30, 36], crustCrack: [128, 44, 26],
  grass: [98, 172, 66], grassDark: [74, 144, 52], grassLight: [138, 206, 92], grassShade: [58, 120, 44],
  ash: [76, 62, 50], ashDark: [54, 44, 36], ashSpeck: [116, 108, 98], singed: [140, 126, 54],
  curb: [190, 184, 172], curbShade: [138, 132, 124],
  plankEnd: [66, 42, 30], plankEndDark: [40, 26, 22], iceEnd: [120, 172, 216], rockEnd: [46, 30, 32],
};
const FLOWERS = [[250, 250, 244], [252, 222, 88], [244, 150, 180]];

const mix = (a, b, t) => {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const smoothstep = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** A number in [0, 1) fixed for a pixel and a seed. */
const hash = (x, y, seed) => {
  let t = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
/** Smooth value noise in [0, 1): features about `size` px across. */
const noise = (x, y, size, seed) => {
  const gx = x / size, gy = y / size, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = smoothstep(gx - x0), fy = smoothstep(gy - y0);
  const top = hash(x0, y0, seed) + (hash(x0 + 1, y0, seed) - hash(x0, y0, seed)) * fx;
  const bottom = hash(x0, y0 + 1, seed) + (hash(x0 + 1, y0 + 1, seed) - hash(x0, y0 + 1, seed)) * fx;
  return top + (bottom - top) * fy;
};
/** A thin line where a noise field crosses its middle: cracks in ice and rock. */
const isCrack = (x, y, size, seed, width) => Math.abs(noise(x, y, size, seed) - 0.5) < width;

/**
 * Distance from each cell of a box to the nearest cell of another ground (two-pass chamfer), capped at EDGE_REACH_PX.
 * The box is widened by the reach first, so values near its sides are right.
 */
function edgeDistances(grid, box) {
  const x0 = Math.max(0, box.x0 - EDGE_REACH_PX), y0 = Math.max(0, box.y0 - EDGE_REACH_PX);
  const x1 = Math.min(grid.width, box.x1 + EDGE_REACH_PX), y1 = Math.min(grid.height, box.y1 + EDGE_REACH_PX);
  const w = x1 - x0, h = y1 - y0, distance = new Float32Array(w * h).fill(EDGE_REACH_PX);
  const kindAt = (column, row) => grid.cells[row * grid.width + column];
  for (let row = y0; row < y1; row++)
    for (let column = x0; column < x1; column++) {
      const kind = kindAt(column, row);
      const differs = (column > 0 && kindAt(column - 1, row) !== kind) || (column < grid.width - 1 && kindAt(column + 1, row) !== kind) ||
        (row > 0 && kindAt(column, row - 1) !== kind) || (row < grid.height - 1 && kindAt(column, row + 1) !== kind);
      if (differs) distance[(row - y0) * w + column - x0] = 0.5;
    }
  const relax = (i, j, step) => { if (distance[j] + step < distance[i]) distance[i] = distance[j] + step; };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x > 0) relax(i, i - 1, 1);
      if (y > 0) { relax(i, i - w, 1); if (x > 0) relax(i, i - w - 1, 1.41); if (x < w - 1) relax(i, i - w + 1, 1.41); }
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (x < w - 1) relax(i, i + 1, 1);
      if (y < h - 1) { relax(i, i + w, 1); if (x < w - 1) relax(i, i + w + 1, 1.41); if (x > 0) relax(i, i + w - 1, 1.41); }
    }
  return (column, row) => distance[(row - y0) * w + column - x0];
}

/** Water: light over the shallows (where a big Pokémon wades), darker as the basin deepens; its waves and foam move (field-waves.js). depth: px. */
function waterColour(x, y, edge, depth, cold) {
  const n = noise(x, y, 18, 1) * 0.6 + noise(x, y, 6, 2) * 0.4;
  if (edge < 1.5) return mix(PALETTE.foam, PALETTE.shallowLight, hash(x, y, 3) * 0.6);
  if (cold) return mix(PALETTE.coldShallow, PALETTE.coldDeep, smoothstep((edge - 1.5) / 10) * 0.8 + n * 0.2);
  const deep = Math.min(1, depth / DEEP_WATER_PX);
  if (deep < 0.1) return mix(PALETTE.shallowLight, PALETTE.shallow, n);
  let colour = mix(PALETTE.shallow, PALETTE.mid, smoothstep(deep * 1.4));
  if (deep > 0.5) colour = mix(colour, PALETTE.deep, (deep - 0.5) * 1.6 + n * 0.25);
  if (noise(x, y * 2.2, 22, 4) > 0.72) colour = mix(colour, PALETTE.deeper, 0.35 * deep);
  return colour;
}

/** An island: a sandy rim, turf on top, and an earth bank on its near (lower) side where it meets the water. */
function islandColour(grid, x, y, edge) {
  const n = noise(x, y, 9, 11);
  const waterBelow = [2, 4, 6].some(dy => grid.at(x, y + dy) === GROUND.WATER);
  if (waterBelow && edge < 7) {
    const band = (y + Math.floor(noise(x, y, 5, 12) * 3)) % 3;
    return band === 0 ? PALETTE.cliffDark : band === 1 ? PALETTE.cliff : mix(PALETTE.cliff, PALETTE.cliffLight, n);
  }
  if (edge < 2) return PALETTE.wetSand;
  if (edge < 6 + noise(x, y, 7, 13) * 3) return mix(PALETTE.sand, PALETTE.sandLight, hash(x, y, 14) > 0.85 ? 0.8 : n * 0.4);
  let colour = mix(PALETTE.turfDark, PALETTE.turf, n);
  if (hash(x, y, 15) > 0.9 && y % 2 === 0) colour = PALETTE.turfLight;
  return colour;
}

function iceColour(x, y, edge) {
  const n = noise(x, y, 22, 21) * 0.6 + noise(x, y, 7, 22) * 0.4;
  if (edge < 2) return PALETTE.iceRim;
  let colour = mix(PALETTE.ice, PALETTE.iceLight, smoothstep(n * 1.2 - 0.1));
  if (isCrack(x, y, 34, 23, 0.008)) colour = mix(colour, PALETTE.iceCrack, 0.75);
  if (hash(x, y, 25) > 0.996) colour = PALETTE.iceRim;
  return colour;
}

function lavaColour(x, y, edge) {
  if (edge < 1.5) return PALETTE.lavaCrust;
  if (edge < 4) return mix(PALETTE.lavaEdge, PALETTE.lavaHot, (edge - 1.5) / 2.5);
  const flow = noise(x * 0.6, y * 1.6, 16, 31) * 0.7 + noise(x, y, 5, 32) * 0.3;
  let colour = mix(PALETTE.lavaHot, PALETTE.lavaCore, smoothstep(flow * 1.4 - 0.2));
  if (isCrack(x, y, 24, 33, 0.02)) colour = mix(colour, PALETTE.lavaEdge, 0.6);
  return colour;
}

function basaltColour(x, y, edge) {
  const n = noise(x, y, 12, 41) * 0.7 + noise(x, y, 4, 42) * 0.3;
  let colour = mix(PALETTE.basaltDark, PALETTE.basalt, n);
  if (hash(x, y, 43) > 0.97) colour = PALETTE.basaltLight;
  if (isCrack(x, y, 26, 44, 0.014)) colour = edge < 14 ? PALETTE.ember : PALETTE.basaltDark;
  if (edge < 5) colour = mix(PALETTE.heated, colour, edge / 5);
  return colour;
}

function crustColour(x, y) {
  let colour = mix(PALETTE.crustDark, PALETTE.crust, noise(x, y, 8, 51));
  if (isCrack(x, y, 14, 52, 0.02)) colour = PALETTE.crustCrack;
  return colour;
}

function grassColour(x, y) {
  let colour = mix(PALETTE.grassDark, PALETTE.grass, noise(x, y, 10, 61) * 0.7 + noise(x, y, 3, 62) * 0.3);
  if (noise(x, y, 26, 63) < 0.28) colour = mix(colour, PALETTE.grassShade, 0.45);
  if (hash(x, y, 64) > 0.9 && y % 2 === 0) colour = PALETTE.grassLight;
  if (hash(x, y, 65) > 0.9975) colour = FLOWERS[Math.floor(hash(x, y, 66) * FLOWERS.length)];
  return colour;
}

/** Burnt grass: ash, ragged at its rim where singed grass meets the green. */
function scorchedColour(x, y, edge) {
  if (edge < 7 && noise(x, y, 5, 73) * 7 > edge + 1) return mix(PALETTE.singed, PALETTE.grassDark, hash(x, y, 74) * 0.5);
  let colour = mix(PALETTE.ashDark, PALETTE.ash, noise(x, y, 7, 71));
  if (hash(x, y, 72) > 0.96) colour = PALETTE.ashSpeck;
  return colour;
}

/** The colour of one pixel of a field's floor. */
function colourOf(field, grid, x, y, edge) {
  switch (grid.at(x, y)) {
    case GROUND.WATER: return waterColour(x, y, edge, grid.depthAt(x, y), field === 'ice');
    case GROUND.ICE: return iceColour(x, y, edge);
    case GROUND.LAVA: return lavaColour(x, y, edge);
    case GROUND.CRUST: return crustColour(x, y);
    case GROUND.GRASS: return grassColour(x, y);
    case GROUND.SCORCHED: return scorchedColour(x, y, edge);
    default: return field === 'lava' ? basaltColour(x, y, edge) : islandColour(grid, x, y, edge);
  }
}

/**
 * Paints a field's floor (or a box of it) into the arena's ground canvas.
 * @param {HTMLCanvasElement} ground the arena's ground (b.ground): the floor plus an equal margin on every side
 * @param {import('./field-grid.js').FieldGrid} grid
 * @param {string} field the field kind ('rock' keeps the arena's own floor and is not painted)
 * @param {{ x0: number, y0: number, x1: number, y1: number }} [box] floor px, the whole floor when left out
 */
export function paintField(ground, grid, field, box = { x0: 0, y0: 0, x1: grid.width, y1: grid.height }) {
  if (field === 'rock') return;
  const pad = Math.round((ground.width - grid.width) / 2), context = ground.getContext('2d');
  const x0 = Math.max(0, Math.floor(box.x0)), y0 = Math.max(0, Math.floor(box.y0));
  const x1 = Math.min(grid.width, Math.ceil(box.x1)), y1 = Math.min(grid.height, Math.ceil(box.y1));
  if (x1 <= x0 || y1 <= y0) return;
  const edgeAt = edgeDistances(grid, { x0, y0, x1, y1 }), image = context.createImageData(x1 - x0, y1 - y0), data = image.data;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const border = Math.min(x, y, grid.width - 1 - x, grid.height - 1 - y);
      const colour = border < CURB_PX ? (border === CURB_PX - 1 ? PALETTE.curbShade : PALETTE.curb) : colourOf(field, grid, x, y, edgeAt(x, y));
      const i = ((y - y0) * (x1 - x0) + x - x0) * 4;
      data[i] = colour[0]; data[i + 1] = colour[1]; data[i + 2] = colour[2]; data[i + 3] = 255;
    }
  context.putImageData(image, x0 + pad, y0 + pad);
}

/** On a picture's floor, the thickness of what was broken shows on a hole's far side, this deep, px; its rim is splintered or heated this wide. */
const BROKEN_EDGE_PX = 4;
const RIM_PX = 6;
/** What a hole's far side shows, by the ground it was broken in. */
const EDGE_COLOURS = { [GROUND.WOOD]: PALETTE.plankEnd, [GROUND.SCORCHED]: PALETTE.plankEndDark, [GROUND.ICE]: PALETTE.iceEnd, [GROUND.LAND]: PALETTE.rockEnd, [GROUND.CRUST]: PALETTE.rockEnd };

/**
 * Paints what moves have changed on a picture arena's floor over its picture, and the picture back where the floor is as it was laid.
 * Other pixels are left alone: the engine's own marks stay on them.
 * @param {HTMLCanvasElement[]} canvases  the arena's ground and its clean copy (the floor plus an equal margin on every side)
 * @param {import('./field-grid.js').FieldGrid} grid  with its laid floor kept (keepLaid)
 * @param {string} field  the field kind
 * @param {{ picture: ImageData, painted: Uint8Array }} floor  the floor's picture, and which cells are painted over now (kept up to date here)
 * @param {{ x0: number, y0: number, x1: number, y1: number }} [box]
 */
export function paintOnPicture(canvases, grid, field, { picture, painted }, box = { x0: 0, y0: 0, x1: grid.width, y1: grid.height }) {
  const { width, height, cells, laid } = grid;
  const x0 = Math.max(0, Math.floor(box.x0) - RIM_PX), y0 = Math.max(0, Math.floor(box.y0) - RIM_PX), x1 = Math.min(width, Math.ceil(box.x1) + RIM_PX), y1 = Math.min(height, Math.ceil(box.y1) + RIM_PX);
  if (x1 <= x0 || y1 <= y0) return;
  const edgeAt = edgeDistances(grid, { x0, y0, x1, y1 }), changes = [];
  const base = (i) => [picture.data[i * 4], picture.data[i * 4 + 1], picture.data[i * 4 + 2]];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * width + x, changed = cells[i] !== laid[i];
      const colour = changed ? changedColour(field, grid, x, y, edgeAt(x, y), base(i), laid[i]) : edgeAt(x, y) < RIM_PX ? rimColour(grid, x, y, base(i)) : null;
      if (colour) changes.push([x, y, colour]);
      else if (painted[i]) changes.push([x, y, base(i)]);
      painted[i] = colour ? 1 : 0;
    }
  for (const canvas of canvases) {
    const pad = Math.round((canvas.width - width) / 2), context = canvas.getContext('2d'), image = context.getImageData(x0 + pad, y0 + pad, x1 - x0, y1 - y0);
    for (const [x, y, colour] of changes) image.data.set(colour, ((y - y0) * (x1 - x0) + x - x0) * 4);
    context.putImageData(image, x0 + pad, y0 + pad);
  }
}

/** A changed spot of a picture's floor. */
function changedColour(field, grid, x, y, edge, base, laid) {
  const kind = grid.at(x, y);
  if (kind === GROUND.SCORCHED && laid === GROUND.WOOD) return charred(x, y, edge, base);
  if (kind === GROUND.CRUST) return isCrack(x, y, 14, 52, 0.02) ? PALETTE.crustCrack : mix(base, PALETTE.crustDark, 0.55 + 0.2 * noise(x, y, 6, 86));   // (the rock's own grain, darker)
  if (kind === GROUND.WATER || kind === GROUND.LAVA)
    for (let up = 1; up <= BROKEN_EDGE_PX; up++) {
      const above = y >= up ? grid.at(x, y - up) : kind;
      if (above !== kind) return mix(EDGE_COLOURS[above] || PALETTE.plankEnd, [0, 0, 0], (up / BROKEN_EDGE_PX) * 0.35 + hash(x, y, 81) * 0.15);
    }
  if (kind === GROUND.WATER && laid !== GROUND.ICE) return mix(mix(PALETTE.deeper, PALETTE.mid, smoothstep(edge / 16)), PALETTE.deeper, noise(x, y * 2, 12, 87) * 0.4);   // (the sea, in the deck's shade)
  return colourOf(field, grid, x, y, edge);
}

/** Burnt planks: the wood's own grain gone to charcoal, brown at the rim, a few embers in it. */
function charred(x, y, edge, base) {
  const light = (base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11) / 255, coal = [18 + light * 52, 15 + light * 42, 15 + light * 38];
  if (hash(x, y, 82) > 0.988) return PALETTE.ember;
  return edge < 5 && noise(x, y, 5, 83) * 6 > edge ? mix(base, [70, 42, 26], 0.6) : coal;
}

/** The floor beside a spot moves changed: splintered or frosted at a hole, red-hot at lava, singed at a burnt patch; null when nothing near has changed. */
function rimColour(grid, x, y, base) {
  const { width, height, cells, laid } = grid;
  for (let reach = 1; reach <= RIM_PX; reach++)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const column = x + dx * reach, row = y + dy * reach, i = row * width + column;
      if (column < 0 || row < 0 || column >= width || row >= height || cells[i] === laid[i]) continue;
      const t = 1 - reach / (RIM_PX + 1);
      if (cells[i] === GROUND.LAVA) return mix(base, [226, 92, 34], t * 0.75);
      if (cells[i] === GROUND.SCORCHED) return noise(x, y, 4, 84) < t ? mix(base, [58, 44, 30], 0.55) : null;
      if (cells[i] !== GROUND.WATER || reach > 2) return null;
      return laid[y * width + x] === GROUND.ICE ? PALETTE.iceRim : mix(base, hash(x, y, 85) > 0.4 ? [70, 44, 30] : [224, 188, 138], 0.6);
    }
  return null;
}

/** Spots for the moving details, picked once: glints on ice, glowing spots on lava. */
export function pickSparkles(grid, count, seed) {
  const spots = [];
  for (let i = 0; spots.length < count && i < count * 20; i++) {
    const x = Math.floor(hash(i, 1, seed) * grid.width), y = Math.floor(hash(i, 2, seed) * grid.height);
    if (Math.min(x, y, grid.width - x, grid.height - y) > 8) spots.push({ x, y, phase: Math.floor(hash(i, 3, seed) * 400) });
  }
  return spots;
}

/**
 * What moves on the floor, drawn every frame over it (the engine's ground layer): glints on the ice, the lava's glow,
 * the glow of grass fires.
 * @param {CanvasRenderingContext2D} context in floor px
 * @param {number} frame the battle's frame
 * @param {import('./field-grid.js').FieldGrid} grid
 * @param {{ x: number, y: number, phase: number }[]} sparkles from pickSparkles
 * @param {{ x: number, y: number, r: number }[]} fires the grass fires burning
 */
export function drawFieldMotion(context, frame, grid, sparkles, fires) {
  context.save();
  for (const spot of sparkles) {
    const kind = grid.at(spot.x, spot.y), age = (frame + spot.phase) % 220;
    if (kind === GROUND.ICE && age < 16) {
      context.fillStyle = `rgba(240, 252, 255, ${(0.7 * (1 - Math.abs(age - 8) / 8)).toFixed(2)})`;
      context.fillRect(spot.x, spot.y, 1, 1);
    }
  }
  context.globalCompositeOperation = 'lighter';
  const glow = (x, y, radius, rgb, alpha) => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };
  for (const spot of sparkles)
    if (grid.at(spot.x, spot.y) === GROUND.LAVA) glow(spot.x, spot.y, 22, '255, 120, 40', 0.1 + 0.07 * Math.sin(frame * 0.05 + spot.phase));
  for (const fire of fires) glow(fire.x, fire.y, fire.r * 1.6, '255, 140, 50', 0.22 + 0.08 * Math.sin(frame * 0.3 + fire.x));
  context.globalCompositeOperation = 'source-over';
  for (const fire of fires) drawFlames(context, frame, fire);
  context.restore();
}

/** A grass fire's flames: pixel tongues of fire all over it, each flickering on its own (red, orange, a yellow heart). */
function drawFlames(context, frame, fire) {
  const count = Math.round((fire.r * fire.r) / FLAME_AREA_PX2), seed = Math.floor(fire.x * 7 + fire.y * 13);
  const tongues = [];
  for (let i = 0; i < count; i++) {
    const angle = hash(i, 1, seed) * Math.PI * 2, reach = Math.sqrt(hash(i, 2, seed)) * fire.r * 0.9;
    tongues.push({ x: Math.round(fire.x + Math.cos(angle) * reach), y: Math.round(fire.y + Math.sin(angle) * reach * 0.7), phase: hash(i, 3, seed) * 6.3 });
  }
  tongues.sort((a, b) => a.y - b.y);
  for (const { x, y, phase } of tongues) {
    const height = Math.round(7 + 7 * Math.abs(Math.sin(frame * 0.22 + phase)) + 2 * Math.sin(frame * 0.61 + phase * 2));
    const lean = Math.round(Math.sin(frame * 0.13 + phase));
    context.fillStyle = 'rgb(214, 58, 22)';
    context.fillRect(x - 2, y - height, 4, height);
    context.fillRect(x - 1 + lean, y - height - 2, 2, 2);
    context.fillStyle = 'rgb(255, 150, 40)';
    context.fillRect(x - 1, y - Math.round(height * 0.75), 2, Math.round(height * 0.75));
    context.fillStyle = 'rgb(255, 236, 140)';
    context.fillRect(x - 1, y - Math.round(height * 0.35), 2, Math.round(height * 0.35));
  }
}
