// The battle field's floor as a grid, one cell a pixel: what each spot of the floor is (land, water, ice, lava, cooled crust,
// grass, scorched grass), the layout each field starts with, and the changes moves make to it (Ice freezes water, Fire melts ice
// and crust, Water cools lava, a heavy blow breaks planks and rock on the picture arenas: arena-floor.js). Pure: no DOM, no engine, so its rules are testable. field.js keeps one grid per battle,
// field-paint.js draws it.

/** What a spot of the floor is. */
export const GROUND = Object.freeze({ LAND: 0, WATER: 1, ICE: 2, LAVA: 3, CRUST: 4, GRASS: 5, SCORCHED: 6, WOOD: 7 });

/** What a heavy blow does to a floor that breaks: planks and ice give way to the water under them, rock to the lava. */
export const BREAK = Object.freeze({ PLANKS: 'planks', ROCK: 'rock', ICE: 'shatter' });

/** Whether a GROUND is liquid: nothing cracks it, marks it or rests on it. */
export const isLiquid = kind => kind === GROUND.WATER || kind === GROUND.LAVA;

/** What a move's element turns the floor it lands on into: [from, to] pairs. */
const CHANGES_BY_ELEMENT = {
  ice: [[GROUND.WATER, GROUND.ICE], [GROUND.LAVA, GROUND.CRUST]],
  fire: [[GROUND.ICE, GROUND.WATER], [GROUND.CRUST, GROUND.LAVA]],
  thaw: [[GROUND.ICE, GROUND.WATER]],   // fire off the lava field: Groudon's rock in the sea stays rock
  water: [[GROUND.LAVA, GROUND.CRUST]],
  magma: [[GROUND.WATER, GROUND.CRUST]],   // Groudon's heat boils the water away; its magma cools into rock
  [BREAK.PLANKS]: [[GROUND.WOOD, GROUND.WATER], [GROUND.SCORCHED, GROUND.WATER]],
  [BREAK.ICE]: [[GROUND.ICE, GROUND.WATER]],
  [BREAK.ROCK]: [[GROUND.LAND, GROUND.LAVA], [GROUND.CRUST, GROUND.LAVA]],
};

/** The planks of the Seaside Deck, along its floor's longer side, measured in its picture (678 px across them): joint n is
 *  first + each * n + grow * n * n px from the floor's far side, for they are drawn a little wider near you. */
const PLANKS = { across: 678, first: 9, each: 20.6, grow: 0.075 };
const jointAt = n => PLANKS.first + PLANKS.each * n + PLANKS.grow * n * n;
/** The plank at a distance from the far side, px of the picture. */
const plankAt = distance => Math.floor((Math.sqrt(PLANKS.each ** 2 + 4 * PLANKS.grow * (distance - PLANKS.first)) - PLANKS.each) / (2 * PLANKS.grow));

/** How far apart the samples are when a ray or a ring is searched, in px. */
const SEARCH_STEP_PX = 2;
/** Water deeper than this is deep everywhere, px. */
const MAX_DEPTH_PX = 64;

/** The water field's islands, as fractions of the floor: the trainers' two, then the small ones between (a zig-zag a Pokémon
 *  that cannot swim can hop across, as Pokémon leap from platform to platform in the anime). r: radius at a 480 px high floor.
 *  The engine fights on a 480 x 240 floor, or 960 x 480 when a team has a giant (Onix, Lugia); on both, Pokémon come out 70 px
 *  from the sides (Doubles: at 0.3 and 0.7 of the height; on an upright arena 80 px, at 0.28 and 0.72), so the trainers' islands
 *  reach at least minReach px in. */
const HOME_ISLAND = { x: 24 / 960, rx: 136, ry: 162, wobbleScale: 0.5, minReach: 116 };
const MIDDLE_ISLANDS = [
  { x: 0.27, y: 0.34, r: 50 },
  { x: 0.39, y: 0.66, r: 48 },
  { x: 0.5, y: 0.47, r: 52 },
  { x: 0.61, y: 0.32, r: 48 },
  { x: 0.73, y: 0.64, r: 50 },
];
/** The lava field's river: its middle line swings this far either side of the floor's middle (fraction of the width). */
const LAVA_RIVER = { swing: 0.07, halfWidth: 30, bridges: [0.24, 0.76], bridgeHalf: 22 };
const LAVA_POOLS = [
  { x: 0.28, y: 0.22, r: 30 },
  { x: 0.33, y: 0.8, r: 26 },
  { x: 0.7, y: 0.2, r: 28 },
  { x: 0.74, y: 0.78, r: 32 },
];

/** A seeded random number generator (mulberry32): the same seed gives the same layout. */
function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class FieldGrid {
  /**
   * @param {number} width the floor's width, px
   * @param {number} height the floor's height, px
   * @param {number} fill the GROUND every cell starts as
   */
  constructor(width, height, fill) {
    this.width = Math.ceil(width);
    this.height = Math.ceil(height);
    this.cells = new Uint8Array(this.width * this.height).fill(fill);
    // how deep the water is at each cell, px: its distance from the shore of the basin as laid (measureDepth); ice and floes keep
    // the depth of the water under them
    this.depths = new Float32Array(this.width * this.height);
    this.laid = null;      // the cells as the floor was laid, once keepLaid is called
    this.gone = false;     // the floor is away (Giratina's world lies in its place): plain land until it is back
  }

  /** Remembers the floor as it is now as the one it was laid as: where cells differ from it, moves changed it. */
  keepLaid() {
    this.laid = this.cells.slice();
  }

  /** The GROUND at a point; a point off the floor counts as its nearest edge. */
  at(x, y) {
    return this.gone ? GROUND.LAND : this.cells[this.indexOf(x, y)];
  }

  /** How deep the water is at a point, px (0 on the land the floor was laid with). */
  depthAt(x, y) {
    return this.depths[this.indexOf(x, y)];
  }

  /**
   * Turns the floor, as it is now, to the arena's other layout: to stand upright, its left end at the bottom, or back.
   * @param {number} width the turned floor's width, px
   * @param {number} height px; more than the width: upright
   */
  turn(width, height) {
    const old = { ...this }, upright = height > width;
    this.width = Math.ceil(width);
    this.height = Math.ceil(height);
    this.cells = new Uint8Array(this.width * this.height);
    this.depths = new Float32Array(this.width * this.height);
    if (old.laid) this.laid = new Uint8Array(this.cells.length);
    for (let row = 0, i = 0; row < this.height; row++) {
      const down = (row + 0.5) / this.height, x = Math.floor((upright ? 1 - down : down) * old.width);
      for (let column = 0; column < this.width; column++, i++) {
        const across = (column + 0.5) / this.width, from = Math.floor((upright ? across : 1 - across) * old.height) * old.width + x;
        this.cells[i] = old.cells[from];
        this.depths[i] = old.depths[from];
        if (old.laid) this.laid[i] = old.laid[from];
      }
    }
  }

  indexOf(x, y) {
    const column = Math.min(this.width - 1, Math.max(0, Math.floor(x)));
    const row = Math.min(this.height - 1, Math.max(0, Math.floor(y)));
    return row * this.width + column;
  }

  /**
   * Measures the water's depth once the floor is laid: each water cell's distance to the nearest other cell (two-pass chamfer),
   * capped at MAX_DEPTH_PX; cells of `deepKind` (a frozen lake: ice over deep water) count as deep throughout.
   * @param {number} [deepKind]
   */
  measureDepth(deepKind = -1) {
    const { width, height, cells, depths } = this;
    for (let i = 0; i < cells.length; i++) depths[i] = cells[i] === GROUND.WATER || cells[i] === deepKind ? MAX_DEPTH_PX : 0;
    if (deepKind >= 0) return;
    const relax = (i, j, step) => { if (depths[j] + step < depths[i]) depths[i] = depths[j] + step; };
    for (let row = 0; row < height; row++)
      for (let column = 0; column < width; column++) {
        const i = row * width + column;
        if (column > 0) relax(i, i - 1, 1);
        if (row > 0) { relax(i, i - width, 1); if (column > 0) relax(i, i - width - 1, 1.41); if (column < width - 1) relax(i, i - width + 1, 1.41); }
      }
    for (let row = height - 1; row >= 0; row--)
      for (let column = width - 1; column >= 0; column--) {
        const i = row * width + column;
        if (column < width - 1) relax(i, i + 1, 1);
        if (row < height - 1) { relax(i, i + width, 1); if (column < width - 1) relax(i, i + width + 1, 1.41); if (column > 0) relax(i, i + width - 1, 1.41); }
      }
  }

  /**
   * Sets every cell inside a blob (an ellipse whose edge wobbles) to a GROUND.
   * @param {{ x: number, y: number, rx: number, ry: number, wobble?: number[] }} blob wobble: [amount, lobes, phase] pairs, flat
   * @param {number} kind the GROUND
   */
  fillBlob(blob, kind) {
    const { x, y, rx, ry, wobble = [] } = blob;
    const reach = Math.max(rx, ry) * 1.3;
    this.forEachIn(x - reach, y - reach, x + reach, y + reach, (column, row, index) => {
      const dx = (column + 0.5 - x) / rx, dy = (row + 0.5 - y) / ry, angle = Math.atan2(dy, dx);
      let edge = 1;
      for (let i = 0; i < wobble.length; i += 3) edge += wobble[i] * Math.sin(angle * wobble[i + 1] + wobble[i + 2]);
      if (dx * dx + dy * dy < edge * edge) this.cells[index] = kind;
    });
  }

  /**
   * What a move's element does to the floor in a circle: Ice freezes water, Fire melts ice and crust, Water and Ice cool lava, Groudon's
   * magma makes rock of water, a heavy blow (BREAK) makes a hole.
   * @param {number} x
   * @param {number} y
   * @param {number} radius px
   * @param {'ice'|'fire'|'thaw'|'water'|'magma'|'planks'|'rock'|'shatter'} element
   * @returns {{ x0: number, y0: number, x1: number, y1: number, count: number } | null} the box of the cells changed, if any
   */
  change(x, y, radius, element) {
    const pairs = CHANGES_BY_ELEMENT[element];
    if (!pairs || this.gone) return null;
    const isInside = element === BREAK.PLANKS ? this.brokenPlanks(x, y, radius) : element === BREAK.ROCK || element === BREAK.ICE ? jaggedHole(x, y, radius) : (column, row) => (column + 0.5 - x) ** 2 + (row + 0.5 - y) ** 2 <= radius * radius;
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, count: 0 };
    this.forEachIn(x - radius, y - radius, x + radius, y + radius, (column, row, index) => {
      if (!isInside(column, row)) return;
      const pair = pairs.find(([from]) => from === this.cells[index]);
      if (!pair) return;
      this.cells[index] = pair[1];
      box.x0 = Math.min(box.x0, column); box.y0 = Math.min(box.y0, row);
      box.x1 = Math.max(box.x1, column + 1); box.y1 = Math.max(box.y1, row + 1);
      box.count++;
    });
    return box.count ? box : null;
  }

  /** The outline of a hole in a deck: whole planks gone, each broken off at its own length. */
  brokenPlanks(x, y, radius) {
    const upright = this.height > this.width, scale = Math.min(this.width, this.height) / PLANKS.across;
    return (column, row) => {
      const at = (upright ? column : row) + 0.5, plank = plankAt(at / scale), across = jointAt(plank + 0.5) * scale - (upright ? x : y), along = upright ? row + 0.5 - y : column + 0.5 - x;
      if (Math.abs(across) > radius) return false;
      const jag = Math.sin(plank * 12.9898 + (along > 0 ? 78.233 : 0) + Math.floor(x)) * 43758.5453, splinters = 2.5 * Math.sin(at * 1.9 + plank * 5) + 1.5 * Math.sin(at * 4.3 + plank);
      return Math.abs(along) < Math.sqrt(radius * radius - across * across) * (0.65 + 0.6 * (jag - Math.floor(jag))) + 2 + splinters;
    };
  }

  /** Sets every cell of one GROUND in a circle to another (a grass fire burning out: GRASS → SCORCHED). */
  replaceIn(x, y, radius, from, to) {
    this.forEachIn(x - radius, y - radius, x + radius, y + radius, (column, row, index) => {
      if (this.cells[index] === from && (column + 0.5 - x) ** 2 + (row + 0.5 - y) ** 2 <= radius * radius) this.cells[index] = to;
    });
  }

  /**
   * The nearest point whose ground is accepted, searched in rings outward.
   * @param {number} x
   * @param {number} y
   * @param {(kind: number, x: number, y: number) => boolean} accepts
   * @param {number} maxRadius px
   * @returns {{ x: number, y: number } | null}
   */
  nearest(x, y, accepts, maxRadius) {
    if (accepts(this.at(x, y), x, y)) return { x, y };
    for (let radius = SEARCH_STEP_PX; radius <= maxRadius; radius += SEARCH_STEP_PX) {
      const samples = Math.ceil((2 * Math.PI * radius) / SEARCH_STEP_PX);
      for (let i = 0; i < samples; i++) {
        const angle = (i / samples) * 2 * Math.PI, px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
        if (px >= 0 && py >= 0 && px < this.width && py < this.height && accepts(this.at(px, py), px, py)) return { x: px, y: py };
      }
    }
    return null;
  }

  /**
   * How far along a direction the ground is accepted again after a stretch that is not (the far side of a gap: a hop's landing).
   * @param {number} x
   * @param {number} y
   * @param {number} dx unit direction
   * @param {number} dy
   * @param {number} maxDistance px
   * @param {(kind: number, x: number, y: number) => boolean} accepts
   * @returns {number | null} px, or null when the far side is out of reach (or there is no gap)
   */
  reachAcross(x, y, dx, dy, maxDistance, accepts) {
    let crossing = false;
    for (let distance = SEARCH_STEP_PX; distance <= maxDistance; distance += SEARCH_STEP_PX) {
      const px = x + dx * distance, py = y + dy * distance;
      if (px < 0 || py < 0 || px >= this.width || py >= this.height) return null;
      if (!accepts(this.at(px, py), px, py)) crossing = true;
      else if (crossing) return distance;
    }
    return null;
  }

  /** Calls visit(column, row, index) for every cell in a box (clipped to the floor). */
  forEachIn(x0, y0, x1, y1, visit) {
    const c0 = Math.max(0, Math.floor(x0)), r0 = Math.max(0, Math.floor(y0));
    const c1 = Math.min(this.width, Math.ceil(x1)), r1 = Math.min(this.height, Math.ceil(y1));
    for (let row = r0; row < r1; row++) for (let column = c0; column < c1; column++) visit(column, row, row * this.width + column);
  }
}

/** The outline of a hole in rock or ice: jagged all round, no two alike. */
function jaggedHole(x, y, radius) {
  return (column, row) => {
    const dx = column + 0.5 - x, dy = row + 0.5 - y, angle = Math.atan2(dy, dx);
    return Math.hypot(dx, dy) < radius * (0.88 + 0.14 * Math.sin(angle * 3 + x) + 0.08 * Math.sin(angle * 7 + y));
  };
}

/** Three random lobes for a blob's edge, so no two islands or pools are the same shape; scale: how deep they cut. */
const wobbleOf = (random, scale = 1) =>
  [(0.1 + random() * 0.06) * scale, 3, random() * 6.3, (0.06 + random() * 0.04) * scale, 5, random() * 6.3, 0.03 * scale, 9, random() * 6.3];

/** The water field: water, the trainers' islands at both ends (where their Pokémon come out) and five small ones between. */
function layWater(grid, random) {
  const { width, height } = grid, scale = height / 480;
  const fromSide = HOME_ISLAND.x * width, wobbleDepth = 0.145;   // (the deepest an island's edge dips in, halved lobes)
  const rx = Math.max(HOME_ISLAND.rx * scale, (HOME_ISLAND.minReach - fromSide) / (1 - wobbleDepth));
  for (const x of [fromSide, width - fromSide])
    grid.fillBlob({ x, y: height / 2, rx, ry: HOME_ISLAND.ry * scale, wobble: wobbleOf(random, HOME_ISLAND.wobbleScale) }, GROUND.LAND);
  for (const island of MIDDLE_ISLANDS) {
    const r = island.r * scale * (0.94 + random() * 0.12);
    const x = (island.x + (random() - 0.5) * 0.02) * width, y = (island.y + (random() - 0.5) * 0.04) * height;
    grid.fillBlob({ x, y, rx: r, ry: r * 0.82, wobble: wobbleOf(random) }, GROUND.LAND);
  }
}

/** The lava field: rock, a lava river winding down the middle with two rock bridges over it, and four pools. */
function layLava(grid, random) {
  const { width, height } = grid, scale = height / 480, phase = random() * 6.3;
  const middleAt = row => width / 2 + Math.sin((row / height) * Math.PI * 1.6 + phase) * LAVA_RIVER.swing * width;
  const onBridge = row => LAVA_RIVER.bridges.some(at => Math.abs(row - at * height) < LAVA_RIVER.bridgeHalf * scale);
  for (let row = 0; row < height; row++) {
    if (onBridge(row)) continue;
    const half = LAVA_RIVER.halfWidth * scale * (1 + 0.25 * Math.sin(row * 0.05 + phase * 2)), middle = middleAt(row);
    grid.forEachIn(middle - half, row, middle + half, row + 1, (column, r, index) => (grid.cells[index] = GROUND.LAVA));
  }
  for (const pool of LAVA_POOLS) {
    const r = pool.r * scale * (0.9 + random() * 0.2);
    grid.fillBlob({ x: pool.x * width, y: pool.y * height, rx: r, ry: r * 0.78, wobble: wobbleOf(random) }, GROUND.LAVA);
  }
}

/**
 * The floor a field starts with; on an upright arena (a phone held upright) the trainers' ends are the top and the bottom.
 * @param {'water'|'ice'|'lava'|'rock'|'grass'} kind
 * @param {number} width the floor's width, px
 * @param {number} height px
 * @param {number} seed the same seed gives the same islands and pools
 * @returns {FieldGrid}
 */
export function buildFieldGrid(kind, width, height, seed) {
  const random = seededRandom(seed);
  const fill = { water: GROUND.WATER, ice: GROUND.ICE, grass: GROUND.GRASS }[kind] ?? GROUND.LAND;
  const upright = height > width;
  const grid = new FieldGrid(upright ? height : width, upright ? width : height, fill);
  if (kind === 'water') layWater(grid, random);
  if (kind === 'lava') layLava(grid, random);
  if (upright) grid.turn(width, height);
  grid.measureDepth(kind === 'ice' ? GROUND.ICE : -1);
  return grid;
}
