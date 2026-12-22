// The surface of a battle field's water (or lava) in motion. Two things move it, as on a real lake:
// - waves that answer what happens on it: a wave simulation over the liquid cells (the wave equation on a grid). Whatever presses the
//   surface (a rock falling in, a swimmer, a drop) sends rings out, which cross each other and come back off the shores;
// - the wind's waves: rows of wavelets drifting across it, over a slow swell.
// Drawn as light and shade on the slopes of both, plus foam washing up and down the shores. No engine and no imports: WaveSurface is
// plain arithmetic (tested in tests/field), SurfaceView draws it. field.js keeps one of each per battle.

/** The simulation's cell, floor px. */
const SIM_CELL_PX = 2;
/** How strongly a cell pulls on its neighbours along x and y each tick. The floor is seen at a slant, so a ring is an ellipse half as
 *  high as it is wide: the pull along y is (1/2)² of the pull along x. Their sum must stay under 1 (stability). */
const PULL_X = 0.34;
const PULL_Y = 0.085;
/** Where something fell in, the water bobs up and down this often, ticks, dying away over so many ticks: that is what sends out ring
 *  after ring. The bobbing spot's radius beside the thing's, and its least, px. */
const BOB_PERIOD = 13;
const BOB_FADE = 15;
const BOB_LIFE = 44;
const BOB_SPOT = 0.35;
const MIN_BOB_SPOT = 4;
/** A surface with every slower and lower movement than this is still. */
const STILL = 0.004;
const FLAT = 1e-5;

export class WaveSurface {
  /**
   * @param {number} width the floor's width, px
   * @param {number} height px
   * @param {{ damping?: number, pull?: number }} [liquid] damping: the share of its speed a wave keeps a tick; pull: how fast waves
   *   run beside water's (lava: slower)
   */
  constructor(width, height, { damping = 0.982, pull = 1 } = {}) {
    this.columns = Math.ceil(width / SIM_CELL_PX) + 2;   // (a border of closed cells all round: no bounds to check)
    this.rows = Math.ceil(height / SIM_CELL_PX) + 2;
    this.damping = damping;
    this.pull = pull;
    const size = this.columns * this.rows;
    this.level = new Float32Array(size);
    this.speed = new Float32Array(size);
    this.open = new Uint8Array(size);                    // 1 where there is liquid
    this.moving = false;
    this.bobs = [];                                      // { x, y, radius, depth, age }: see drop
  }

  indexOf(x, y) {
    const column = Math.min(this.columns - 2, Math.max(1, Math.floor(x / SIM_CELL_PX) + 1));
    const row = Math.min(this.rows - 2, Math.max(1, Math.floor(y / SIM_CELL_PX) + 1));
    return row * this.columns + column;
  }

  /**
   * Where the liquid is, again, in a box (the floor changed there).
   * @param {{ x0: number, y0: number, x1: number, y1: number }} box floor px
   * @param {(x: number, y: number) => boolean} isLiquidAt
   */
  setBasin(box, isLiquidAt) {
    const { columns, rows } = this;
    const c0 = Math.max(1, Math.floor(box.x0 / SIM_CELL_PX) + 1), c1 = Math.min(columns - 2, Math.ceil(box.x1 / SIM_CELL_PX) + 1);
    const r0 = Math.max(1, Math.floor(box.y0 / SIM_CELL_PX) + 1), r1 = Math.min(rows - 2, Math.ceil(box.y1 / SIM_CELL_PX) + 1);
    for (let row = r0; row <= r1; row++)
      for (let column = c0; column <= c1; column++) {
        const i = row * columns + column, liquid = isLiquidAt((column - 0.5) * SIM_CELL_PX, (row - 0.5) * SIM_CELL_PX);
        this.open[i] = liquid ? 1 : 0;
        if (!liquid) this.level[i] = this.speed[i] = 0;
      }
  }

  /**
   * Something presses the surface down: a ring of waves runs out from there.
   * @param {number} x
   * @param {number} y
   * @param {number} radius px along x (half along y)
   * @param {number} depth how far down its middle goes, px (negative: the surface heaves up)
   */
  press(x, y, radius, depth) {
    const reach = Math.max(1, radius / SIM_CELL_PX), reachY = Math.max(1, reach / 2), centre = this.indexOf(x, y);
    const column = centre % this.columns, row = (centre - column) / this.columns;
    for (let dr = -Math.ceil(reachY); dr <= reachY; dr++)
      for (let dc = -Math.ceil(reach); dc <= reach; dc++) {
        const distance = Math.hypot(dc / reach, dr / reachY), c = column + dc, r = row + dr;
        if (distance > 1 || c < 1 || r < 1 || c > this.columns - 2 || r > this.rows - 2) continue;
        const i = r * this.columns + c;
        if (this.open[i]) this.level[i] -= (depth * (1 + Math.cos(Math.PI * distance))) / 2;
      }
    this.moving = true;
  }

  /**
   * Something falls in: the surface goes down there, comes back up past flat and bobs till it is still, sending out ring after ring.
   * @param {number} x
   * @param {number} y
   * @param {number} radius the thing's, px
   * @param {number} depth how far the first dip goes, px
   */
  drop(x, y, radius, depth) {
    this.bobs.push({ x, y, radius: Math.max(MIN_BOB_SPOT, radius * BOB_SPOT), depth, age: 0 });
    this.moving = true;
  }

  /** One tick of the waves. Closed cells (the shore) send them back. */
  step() {
    if (!this.moving) return;
    for (const bob of this.bobs) {
      this.press(bob.x, bob.y, bob.radius, bob.depth * 0.5 * Math.sin((bob.age / BOB_PERIOD) * Math.PI * 2 + 0.6) * Math.exp(-bob.age / BOB_FADE));
      bob.age++;
    }
    this.bobs = this.bobs.filter(bob => bob.age < BOB_LIFE);
    const { level, speed, open, columns, rows, damping } = this, pullX = PULL_X * this.pull, pullY = PULL_Y * this.pull;
    let most = 0;
    for (let row = 1; row < rows - 1; row++)
      for (let i = row * columns + 1, end = i + columns - 2; i < end; i++) {
        if (!open[i]) continue;
        const h = level[i];
        speed[i] = (speed[i] + pullX * (open[i - 1] * (level[i - 1] - h) + open[i + 1] * (level[i + 1] - h)) +
          pullY * (open[i - columns] * (level[i - columns] - h) + open[i + columns] * (level[i + columns] - h))) * damping;
      }
    for (let i = 0; i < level.length; i++) {
      if (!open[i]) continue;
      level[i] = (level[i] + speed[i]) * 0.996;   // (settles back to flat: a press takes water out, and it would stay low)
      const size = Math.abs(level[i]) + Math.abs(speed[i]);
      if (size < FLAT) level[i] = speed[i] = 0;   // (numbers fading towards nothing are slow to compute with)
      else if (size > most) most = size;
    }
    if (most < STILL && !this.bobs.length) { level.fill(0); speed.fill(0); this.moving = false; }
  }

  /** How high the surface stands at a point, px. */
  levelAt(x, y) {
    return this.level[this.indexOf(x, y)];
  }
}

/** The wind's waves come from tiles of smooth noise that repeat without a seam, this many cells a side (shade() reads them by bits). */
const TILE = 256;
/** A sine over 256 steps. */
const SINES = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i / 256) * Math.PI * 2));
/** On floors with more pixels than this the surface is drawn in 2 px cells. */
const FINE_PIXELS = 200000;
/** The surface is drawn again every 2 frames, or every 3 or 4 on a device that takes longer over it than these, ms. */
const REDRAW_EVERY_FRAMES = 2;
const SLOW_MS = [5, 9];
/** How the waves made by what happens on the surface catch the light, beside the wind's: their crests all round a ring (thin lines),
 *  their sides turned to the light, and the brightest they get. */
const CREST_LIGHT = 2.2;
const SIDE_LIGHT = 0.35;
const MOST_LIGHT = 1.7;
/** Foam is looked for this far from a shore, px. */
const SHORE_REACH_PX = 14;

/** How each liquid looks: shades from dark to light as [r, g, b, alpha]; limits: the slopes where one shade passes to the next;
 *  wind: how steep the wind's waves are; drift: how fast they go, cells a frame; foam: the two tones of a shore's foam (null: none). */
export const LOOKS = {
  water: {
    shades: [[10, 48, 118, 0.34], [18, 72, 146, 0.2], [0, 0, 0, 0], [150, 214, 242, 0.24], [196, 236, 252, 0.5], [246, 253, 255, 0.88]],
    limits: [-0.95, -0.5, 0.48, 0.86, 1.22],
    wind: 1, drift: 0.16, foam: [[250, 254, 255, 0.92], [206, 240, 250, 0.42]], caustics: [222, 250, 250, 0.34],
  },
  // the sea in a hole of a deck: in its shade, no shore for the waves to wash up
  hole: {
    shades: [[8, 38, 96, 0.4], [14, 58, 124, 0.24], [0, 0, 0, 0], [120, 196, 232, 0.2], [170, 224, 248, 0.38], [232, 248, 255, 0.7]],
    limits: [-0.95, -0.5, 0.48, 0.86, 1.22],
    wind: 0.8, drift: 0.12, foam: null, caustics: null,
  },
  lava: {
    shades: [[96, 22, 10, 0.5], [150, 40, 12, 0.3], [0, 0, 0, 0], [255, 196, 84, 0.3], [255, 226, 130, 0.5], [255, 248, 208, 0.85]],
    limits: [-0.9, -0.5, 0.55, 0.95, 1.35],
    wind: 0.95, drift: 0.035, foam: null, caustics: null,
  },
};

/** Little-endian RGBA, as an ImageData's bytes read as 32-bit numbers. */
const packed = ([r, g, b, a]) => ((Math.round(a * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;

/** A tile of smooth noise around 0, features about `across` x `down` cells, that repeats without a seam. */
function noiseTile(across, down, seed) {
  const gridX = Math.round(TILE / across), gridY = Math.round(TILE / down), knots = new Float32Array(gridX * gridY), tile = new Float32Array(TILE * TILE);
  let state = seed;
  for (let i = 0; i < knots.length; i++) { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; knots[i] = (state / 4294967296) * 2 - 1; }
  const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const gx = (x / TILE) * gridX, gy = (y / TILE) * gridY, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = ease(gx - x0), fy = ease(gy - y0);
      const knot = (c, r) => knots[(r % gridY) * gridX + (c % gridX)];
      const top = knot(x0, y0) + (knot(x0 + 1, y0) - knot(x0, y0)) * fx, bottom = knot(x0, y0 + 1) + (knot(x0 + 1, y0 + 1) - knot(x0, y0 + 1)) * fx;
      tile[y * TILE + x] = top + (bottom - top) * fy;
    }
  return tile;
}

/** The slopes of a tile towards the light (up and to the left): above 0 is lit. */
function litSlopes(tile, strength) {
  const slopes = new Float32Array(tile.length);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const down = tile[((y + 1) & (TILE - 1)) * TILE + x], right = tile[y * TILE + ((x + 1) & (TILE - 1))], here = tile[y * TILE + x];
      slopes[y * TILE + x] = ((down - here) * 1 + (right - here) * 0.6) * strength;
    }
  return slopes;
}

export class SurfaceView {
  /**
   * @param {WaveSurface} waves
   * @param {number} width the floor's width, px
   * @param {number} height px
   * @param {'water'|'hole'|'lava'} look
   */
  constructor(waves, width, height, look) {
    this.waves = waves;
    this.look = LOOKS[look];
    this.cell = width * height > FINE_PIXELS ? 2 : 1;     // floor px a drawn cell
    this.columns = Math.ceil(width / this.cell);
    this.rows = Math.ceil(height / this.cell);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.columns;
    this.canvas.height = this.rows;
    this.context = this.canvas.getContext('2d');
    this.image = this.context.createImageData(this.columns, this.rows);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.shore = new Float32Array(this.columns * this.rows);   // px to the nearest shore, 0 on land, up to SHORE_REACH_PX
    const fine = this.cell === 1 ? 1.3 : 1;
    this.chop = litSlopes(noiseTile(17 * fine, 6.5 * fine, 11), 2.1 * fine * this.look.wind);
    this.cross = litSlopes(noiseTile(26 * fine, 9 * fine, 29), 2.5 * fine * this.look.wind);
    this.swell = noiseTile(64, 32, 47);
    this.web = [noiseTile(12 * fine, 8 * fine, 61), noiseTile(15 * fine, 7 * fine, 83)];
    this.shades = this.look.shades.map(packed);
    this.foam = this.look.foam?.map(packed);
    this.caustics = this.look.caustics && packed(this.look.caustics);
    this.drawnAt = -REDRAW_EVERY_FRAMES;
    this.cost = 0;                                             // how long drawing it takes here, ms, smoothed
  }

  /** The distance of every drawn cell to the shore (two-pass chamfer), after the liquid changed somewhere. */
  measureShore(isLiquidAt) {
    const { shore, columns, rows, cell } = this, diagonal = cell * 1.41;
    for (let row = 0, i = 0; row < rows; row++) for (let column = 0; column < columns; column++, i++) shore[i] = isLiquidAt((column + 0.5) * cell, (row + 0.5) * cell) ? SHORE_REACH_PX : 0;
    const relax = (i, j, step) => { if (shore[j] + step < shore[i]) shore[i] = shore[j] + step; };
    for (let row = 1; row < rows; row++)
      for (let i = row * columns + 1, end = i + columns - 2; i < end; i++) { relax(i, i - 1, cell); relax(i, i - columns, cell); relax(i, i - columns - 1, diagonal); relax(i, i - columns + 1, diagonal); }
    for (let row = rows - 2; row >= 0; row--)
      for (let i = row * columns + columns - 2, end = row * columns; i > end; i--) { relax(i, i + 1, cell); relax(i, i + columns, cell); relax(i, i + columns + 1, diagonal); relax(i, i + columns - 1, diagonal); }
  }

  /** The surface as it is now, over the floor. context: in floor px. */
  draw(context, frame) {
    const wait = REDRAW_EVERY_FRAMES + SLOW_MS.filter(ms => this.cost > ms).length;
    if (frame - this.drawnAt >= wait || frame < this.drawnAt) {
      const start = performance.now();
      this.drawnAt = frame;
      this.shade(frame);
      this.cost += (performance.now() - start - this.cost) * 0.1;
    }
    const smoothing = context.imageSmoothingEnabled;
    context.imageSmoothingEnabled = false;
    context.drawImage(this.canvas, 0, 0, this.columns * this.cell, this.rows * this.cell);
    context.imageSmoothingEnabled = smoothing;
  }

  /** The light on the simulated waves, for each of their cells (above 0: bright). */
  lightRipples() {
    const { level, open, columns, rows, moving } = this.waves;
    this.ripple ??= new Float32Array(level.length);
    const { ripple } = this;
    if (!moving) { if (this.rippled) ripple.fill(0); this.rippled = false; return ripple; }
    this.rippled = true;
    for (let row = 1; row < rows - 1; row++)
      for (let i = row * columns + 1, end = i + columns - 2; i < end; i++) {
        if (!open[i]) continue;
        const h = level[i], left = open[i - 1] ? level[i - 1] : h, right = open[i + 1] ? level[i + 1] : h;
        const up = open[i - columns] ? level[i - columns] : h, down = open[i + columns] ? level[i + columns] : h;
        // (rows are twice as far apart as columns, so a ring is steeper along y: that side counts for less)
        const light = (2 * h - left - right + (2 * h - up - down) * 0.4) * CREST_LIGHT + (down - up + (right - left) * 0.6) * SIDE_LIGHT;
        ripple[i] = light / (1 + Math.abs(light) / MOST_LIGHT);
      }
    return ripple;
  }

  /** Every cell's shade: the light on its slope, foam by the shore, the web of light over the shallows. */
  shade(frame) {
    const { pixels, shore, columns, rows, waves, chop, cross, swell, web, shades, foam, caustics } = this;
    const { level } = waves, time = frame * this.look.drift, ripple = this.lightRipples(), [webA, webB] = web;
    const [limit0, limit1, limit2, limit3, limit4] = this.look.limits, [shade0, shade1, shade2, shade3, shade4, shade5] = shades;
    const chopX = Math.floor(time), chopPart = time - chopX, crossX = Math.floor(time * 0.62), crossY = Math.floor(time * 0.4);
    const swellX = Math.floor(time * 0.9), webX = Math.floor(time * 0.7), toSim = this.cell === 1 ? 1 : 0;   // (cell >> toSim: its simulation cell)
    for (let row = 0, i = 0; row < rows; row++) {
      const chopRow = (row & 255) << 8, crossRow = ((row + crossY) & 255) << 8, swellRow = ((row >> 1) & 255) << 8, simRow = ((row >> toSim) + 1) * waves.columns + 1;
      for (let column = 0; column < columns; column++, i++) {
        const distance = shore[i];
        if (distance === 0) { pixels[i] = 0; continue; }
        const sim = simRow + (column >> toSim), rolling = swell[swellRow | (((column >> 1) - swellX) & 255)];
        const lit = chop[chopRow | ((column - chopX) & 255)], litNext = chop[chopRow | ((column - chopX - 1) & 255)];
        const slope = (lit + (litNext - lit) * chopPart + cross[crossRow | ((column + crossX) & 255)]) * (1.1 + rolling * 0.75) + rolling * 0.12 + ripple[sim];
        if (distance < SHORE_REACH_PX && foam) {
          // (the wash: its front runs up and back, each stretch of the shore in its own time, and higher with a wave coming in)
          const front = 3.1 + 1.9 * SINES[(frame * 1.43 + rolling * 367) & 255] + level[sim] * 1.4;
          if (distance < front) { pixels[i] = distance > front - 1.5 ? foam[0] : foam[1]; continue; }
          if (slope < limit3) {
            const between = webA[chopRow | ((column + webX) & 255)] - webB[crossRow | ((column - webX) & 255)];
            if (between < 0.07 && between > -0.07) { pixels[i] = caustics; continue; }
          }
        }
        pixels[i] = slope < limit2 ? (slope >= limit1 ? shade2 : slope >= limit0 ? shade1 : shade0) : slope < limit3 ? shade3 : slope < limit4 ? shade4 : shade5;
      }
    }
    this.context.putImageData(this.image, 0, 0);
  }
}
