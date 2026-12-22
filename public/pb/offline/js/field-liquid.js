// A battle field's water (or lava) as a body of liquid that answers everything that happens on it, as real water does: a thing that
// falls in throws up drops and sinks, rings run out and come back off the shores, a beam cuts a furrow, a quake shakes the whole
// surface, a burrower coming up makes it boil, electricity crawls over it.
// It moves the waves (field-waves.js) and throws the splashes (field-swim.js). Used by field.js (Pokémon and moves) and field-marks.js
// (particles and marks); the engine's own falling rocks and burrow mouths ask it through b.pbWater (engine patch 23-field-water).
import { GROUND, isLiquid } from './field-grid.js';
import { DROPS, splashAt } from './field-swim.js';
import { SurfaceView, WaveSurface } from './field-waves.js';

/** Lava is thick: its waves run slowly and die soon. */
const LAVA_WAVES = { damping: 0.93, pull: 0.3 };
/** Blows closer together than this, in time and place, make one splash: ticks, px. */
const SPLASH_GAP_TICKS = 8;
const SPLASH_GAP_PX = 26;
/** A splash of size 1 presses the surface this far across and down, px. */
const SPLASH_REACH_PX = 22;
const SPLASH_DEPTH_PX = 5;
/** At most this many small things throw up drops in one tick; the rest only make rings. */
const PLOPS_PER_TICK = 5;
/** A quake shakes the surface in this many places a tick for each unit of the engine's shake; a Ground move's counts this many times. */
const QUAKE_PRESSES = 10;
const QUAKE_GROUND_MOVE = 3;
/** Shakes weaker than this do not reach the water. */
const QUAKE_MIN_SHAKE = 0.2;
/** A beam presses its furrow this often, ticks, every this far along its line, px, and throws drops up from this share of the spots. */
const FURROW_EVERY_TICKS = 3;
const FURROW_STEP_PX = 9;
const FURROW_DROPS = 0.3;
/** Electricity on the surface: arcs, how far they reach, px, and how long they last, ticks. */
const SHOCK = { arcs: 7, reach: 62, life: 18, stepPx: 7 };

export class FieldLiquid {
  /**
   * @param {object} b the engine's battle
   * @param {import('./field-grid.js').FieldGrid} grid
   * @param {'water'|'lava'} medium
   * @param {'water'|'hole'|'lava'} [look]  of its surface (field-waves.js)
   */
  constructor(b, grid, medium, look = medium) {
    this.b = b;
    this.grid = grid;
    this.medium = medium;
    this.look = look;
    this.splashes = [];        // the last splashes: { x, y, tick }
    this.mouths = new Map();   // burrow mouths open in the liquid: 'x,y' → { x, y, radius, seenAt }
    this.plops = { tick: -1, count: 0 };
    this.quake = 0;
    this.layOut();
    b.pbWater = { sink: (x, y, size) => this.sink(x, y, size), boil: (x, y, radius) => this.boil(x, y, radius) };
    const shakeAdd = b.shakeAdd;
    if (shakeAdd) b.shakeAdd = (amount, ...rest) => {
      if (amount >= QUAKE_MIN_SHAKE) this.quake += amount * (b.actor?.lastMove?.type === 'ground' ? QUAKE_GROUND_MOVE : 1);
      return shakeAdd.call(b, amount, ...rest);
    };
  }

  /** A still surface for the floor as it is: at the start, and when the arena has turned. */
  layOut() {
    const { width, height } = this.grid;
    this.waves = new WaveSurface(width, height, this.medium === 'lava' ? LAVA_WAVES : {});
    this.view = new SurfaceView(this.waves, width, height, this.look);
    this.refresh({ x0: 0, y0: 0, x1: width, y1: height });
  }

  isAt(x, y) {
    return isLiquid(this.grid.at(x, y));
  }

  /** After the floor changed in a box. */
  refresh(box) {
    const isLiquidAt = (x, y) => this.isAt(x, y);
    this.waves.setBasin(box, isLiquidAt);
    this.exists = this.grid.cells.some(isLiquid);
    if (this.exists) this.view.measureShore(isLiquidAt);
  }

  draw(context, frame) {
    if (this.exists) this.view.draw(context, frame);
  }

  /** How high the surface lifts a swimmer at a point, px. */
  liftAt(x, y, frame) {
    return Math.max(-3, Math.min(3, this.waves.levelAt(x, y))) + Math.sin(frame * 0.055 + x * 0.05 + y * 0.03) * 0.9;
  }

  tick() {
    if (!this.exists) return;
    const { b, grid } = this;
    if (this.quake > 0.05) {
      for (let i = 0; i < Math.min(24, this.quake * QUAKE_PRESSES); i++)
        this.waves.press(Math.random() * grid.width, Math.random() * grid.height, 8 + Math.random() * 10, (Math.random() - 0.4) * 2.4);
      this.quake *= 0.86;
    }
    for (const [key, mouth] of this.mouths) {
      if (b.tick - mouth.seenAt > 3) { this.mouths.delete(key); continue; }
      const angle = Math.random() * Math.PI * 2, x = mouth.x + Math.cos(angle) * mouth.radius, y = mouth.y + Math.sin(angle) * mouth.radius * 0.5;
      this.waves.press(x, y, 6, 1.2);
      if (b.tick % 2 === 0) b.fx?.add({ x, y, z: 1, vx: Math.cos(angle) * 0.4, vz: 0.6 + Math.random(), grav: 0.14, life: 30, size: 1.4 + Math.random(), stops: DROPS[this.medium], shape: 'px', add: false });
    }
    if (b.tick % FURROW_EVERY_TICKS === 0) for (const beam of b.beams || []) if (beam.alive && beam.owner) this.furrow(beam);
    this.waves.step();
  }

  /** Presses the surface: rings run out. depth: px (negative heaves it up). */
  press(x, y, radius, depth) {
    if (this.isAt(x, y)) this.waves.press(x, y, radius, depth);
  }

  /**
   * A heavy thing hits the liquid: a splash, waves, its sound.
   * @param {number} x
   * @param {number} y
   * @param {number} size 1: as a Pokémon falling in
   */
  splash(x, y, size) {
    const { b, medium } = this;
    this.splashes = this.splashes.filter(s => b.tick - s.tick < SPLASH_GAP_TICKS);
    if (this.splashes.some(s => Math.hypot(s.x - x, s.y - y) < SPLASH_GAP_PX && s.size >= size * 0.8)) return;
    this.splashes.push({ x, y, size, tick: b.tick });
    splashAt(b, x, y, size, medium);
    this.waves.drop(x, y, SPLASH_REACH_PX * (0.4 + size * 0.6), SPLASH_DEPTH_PX * Math.min(1.5, size));
    b.sfx?.(medium === 'lava' ? 'lm17_sizzle' : 'splash', Math.min(0.8, 0.45 * size), x, 1.25 - 0.2 * size);
  }

  /**
   * A small thing (a rock chip, a drop) reaches the floor: on liquid it goes under with a plop.
   * @param {number} x
   * @param {number} y
   * @param {number} size its radius, px
   * @returns {boolean} it sank
   */
  sink(x, y, size) {
    if (!this.isAt(x, y)) return false;
    this.waves.drop(x, y, size, Math.min(2.6, 0.5 + size * 0.5));
    const { plops, b } = this;
    if (plops.tick !== b.tick) { plops.tick = b.tick; plops.count = 0; }
    if (plops.count++ < PLOPS_PER_TICK) splashAt(b, x, y, Math.min(0.6, 0.14 + size * 0.1), this.medium);
    return true;
  }

  /** A drop or an ember falls in: a small ring, nothing thrown up. */
  swallow(x, y, size) {
    this.waves.press(x, y, 4, Math.min(0.8, size * 0.3));
  }

  /**
   * The mouth of a burrow, where one comes up through the liquid: it boils there instead of a heap of soil.
   * @returns {boolean} there is liquid
   */
  boil(x, y, radius) {
    if (!this.isAt(x, y)) return false;
    const key = `${Math.round(x)},${Math.round(y)}`, mouth = this.mouths.get(key);
    if (mouth) { mouth.seenAt = this.b.tick; mouth.radius = radius; return true; }
    this.mouths.set(key, { x, y, radius, seenAt: this.b.tick });
    this.splash(x, y, 0.8);
    return true;
  }

  /** The engine's beam passing low over the liquid: it cuts a furrow along the line under it and throws drops to both sides. */
  furrow({ owner, ang, len }) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let at = FURROW_STEP_PX * 2; at < len; at += FURROW_STEP_PX) {
      const x = owner.x + dx * at, y = owner.y + dy * at;
      if (!this.isAt(x, y)) continue;
      this.waves.press(x, y, 9, 1.4);
      if (Math.random() > FURROW_DROPS) continue;
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random());
      this.b.fx?.add({ x, y, z: 1, vx: dx * 0.8 - dy * side, vy: (dy * 0.8 + dx * side) * 0.5, vz: 1 + Math.random() * 1.8, grav: 0.18,
        life: 40, size: 1.2 + Math.random(), stops: DROPS[this.medium], shape: 'px', add: false });
    }
  }

  /** An Electric move on a Pokémon in the water: arcs crawl out over the surface, stopping at the shores and the ice. */
  shock(x, y) {
    if (this.grid.at(x, y) !== GROUND.WATER) return;
    let arcs = [], drawnAt = -1;
    this.b.visual?.({
      layer: 'ground', owner: 'arena', life: SHOCK.life,
      draw: (context, frame, age) => {
        if (frame >> 1 !== drawnAt) { drawnAt = frame >> 1; arcs = this.shockArcs(x, y, SHOCK.reach * Math.min(1, 0.3 + age / 8)); }
        const fade = 1 - age / SHOCK.life;
        context.save();
        context.globalCompositeOperation = 'lighter';
        context.lineJoin = 'round';
        for (const [width, colour, alpha] of [[3.5, 'rgb(90, 150, 255)', 0.35], [1.2, 'rgb(255, 246, 170)', 0.95]]) {
          context.lineWidth = width; context.strokeStyle = colour; context.globalAlpha = alpha * fade;
          for (const arc of arcs) { context.beginPath(); arc.forEach(([px, py], i) => (i ? context.lineTo(px, py) : context.moveTo(px, py))); context.stroke(); }
        }
        context.restore();
      },
    });
  }

  /** Jagged lines from a point outward over the water, each up to `reach` px. */
  shockArcs(x, y, reach) {
    return Array.from({ length: SHOCK.arcs }, (_, i) => {
      const arc = [[x, y]];
      let angle = ((i + Math.random() * 0.7) / SHOCK.arcs) * Math.PI * 2, px = x, py = y;
      for (let at = 0; at < reach; at += SHOCK.stepPx) {
        angle += (Math.random() - 0.5) * 1.5;
        px += Math.cos(angle) * SHOCK.stepPx; py += Math.sin(angle) * SHOCK.stepPx * 0.5;
        if (this.grid.at(px, py) !== GROUND.WATER) break;
        arc.push([px, py]);
      }
      return arc;
    });
  }
}
