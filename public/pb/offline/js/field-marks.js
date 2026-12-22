// The marks battles leave on a field, true to what the floor is made of. The engine marks every floor as if it were earth: cracks,
// craters, scorch marks, mounds of dug soil, dust, chips that come to rest. Water and lava cannot crack or hold a crater: there a
// heavy blow throws up a splash and waves, dust is spray, and whatever falls sinks; on ice a crack is the colour of ice, not of soil,
// and a blow heavy enough breaks through it.
// Used by field.js on the fields that have water, ice or lava. Hooks: b.decals.px (every mark the engine paints goes through it),
// b.decals.crater, crack and scorch, b.fx.add (particles), b.visual (what a move draws on the floor while it runs).
import { GROUND, isLiquid } from './field-grid.js';
import { DROPS } from './field-swim.js';

/** Moves of these types draw on the floor by breaking it (slabs, trenches, mounds, quake rings). */
const FLOOR_BREAKERS = new Set(['ground', 'rock', 'fighting', 'normal', 'steel']);
/** What moves of these types leave on the floor lies on water as well (foam, floes, frost). */
const FLOATING_TYPES = new Set(['water', 'ice']);
/** Other moves' drawings on the floor are looked at once past each of these ages, ticks, at 1 / this size; a mark has at least this many dark pixels. */
const MARK_TEST_AGES = [3, 10, 30];
const MARK_TEST_SCALE = 3;
const MARK_TEST_PIXELS = 4;
/** What is drawn on the floor may reach this far past its edge, px. */
const MARGIN_PX = 120;
/** Particles born this close to the floor come off it (dust, chips); higher, they come off a body, px. */
const OFF_FLOOR_Z = 12;
/** A crater's radius, or a crack's length, over this is the splash's size (1: a Pokémon falling in). */
const PER_SPLASH = { crater: 11, crack: 12 };
const MIN_SPLASH = 0.4;
const MAX_SPLASH = 2;
/** A crater this wide or wider breaks through ice (or planks, or thin rock), over this share of its radius, px. */
const BREAKING_RADIUS = 12;
const HOLE_SHARE = 1.1;

const SPRAY = { water: [[0, [240, 250, 255], 0.75], [1, [176, 218, 244], 0]], lava: [[0, [255, 190, 90], 0.6], [1, [90, 40, 30], 0]] };
const DUST_SHAPES = new Set(['pxpuff', 'pxball', 'glow', 'soft', 'fog', 'ring']);

/** What a move draws on ice by breaking it is washed over with this: slabs and cracks of ice, not of soil. [r, g, b, alpha 0..255] */
const ICE_WASH = [128, 190, 236, 196];

const luminance = ([r, g, b]) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/**
 * A mark's colour on ice: soil and soot turn to the blue-white of broken ice by how light they are; cool colours (frost) stay.
 * @param {number[]} colour [r, g, b]
 * @returns {number[]}
 */
export function iceMark(colour) {
  if (colour[2] >= colour[0]) return colour;
  const light = luminance(colour);
  return [84 + 154 * light, 138 + 112 * light, 188 + 67 * light];
}

/**
 * Whether a particle is soil, rock or their dust, by its colour: brown to tan, never fire's red and gold; greys count only for a
 * move that breaks the floor (else they are smoke), white never does (steam, foam).
 * @param {{ add?: boolean, stops?: [number, number[], number][] }} particle as given to the engine's fx.add (add: it glows)
 * @param {boolean} breaking the move under way breaks the floor
 */
export function isEarthy(particle, breaking) {
  const colour = particle.stops?.[0]?.[1];
  if (!colour || particle.add !== false) return false;
  const [r, g, b] = colour, warmth = r - b, light = luminance(colour);
  if (light > 0.9) return false;
  if (warmth > 18) return r >= g && warmth < 130;
  return breaking && Math.abs(warmth) < 50 && light > 0.1;
}

class FieldMarks {
  constructor(b, grid, liquid, breakFloor) {
    this.b = b;
    this.grid = grid;
    this.liquid = liquid;
    this.breakFloor = breakFloor;
    this.mask = document.createElement('canvas');    // opaque where the floor is liquid
    this.iceWash = document.createElement('canvas'); // ICE_WASH where the floor is ice
    this.layer = document.createElement('canvas');   // what a move draws on the floor, before the liquid is cut out of it
    this.layOut();
    this.hookParticles();
    this.hookVisuals();
  }

  /** The masks and the arena's layer of marks for the floor as it is: at the start, and when the arena has turned (its layer is a new one). */
  layOut() {
    const { width, height } = this.grid;
    Object.assign(this.mask, { width, height });
    Object.assign(this.iceWash, { width, height });
    this.tester = null;
    this.refresh({ x0: 0, y0: 0, x1: width, y1: height });
    this.hookDecals();
  }

  /** After the floor changed in a box: the liquid's mask and the ice's wash there again, and the marks on what is liquid now gone. */
  refresh(box) {
    const { grid, b } = this, marks = b.decals?.img?.data, stride = b.decals?.W;
    const x0 = Math.max(0, Math.floor(box.x0)), y0 = Math.max(0, Math.floor(box.y0));
    const w = Math.min(grid.width, Math.ceil(box.x1)) - x0, h = Math.min(grid.height, Math.ceil(box.y1)) - y0;
    if (w <= 0 || h <= 0) return;
    const context = this.mask.getContext('2d'), image = context.createImageData(w, h), ice = context.createImageData(w, h);
    grid.forEachIn(x0, y0, x0 + w, y0 + h, (column, row, index) => {
      const at = ((row - y0) * w + column - x0) * 4;
      if (grid.cells[index] === GROUND.ICE) ice.data.set(ICE_WASH, at);
      if (!isLiquid(grid.cells[index])) return;
      image.data[at + 3] = 255;
      if (marks && column < stride) marks[(row * stride + column) * 4 + 3] = 0;
    });
    context.putImageData(image, x0, y0);
    this.iceWash.getContext('2d').putImageData(ice, x0, y0);
    this.isEarth = !grid.cells.some(kind => isLiquid(kind) || kind === GROUND.ICE);
    if (marks) b.decals.dirty = true;
  }

  hookDecals() {
    const { b, grid, liquid } = this, marks = b.decals;
    if (!marks) return;
    const px = marks.px;
    marks.px = function (x, y, colour, alpha) {
      const kind = grid.at(x, y);
      if (!isLiquid(kind)) px.call(this, x, y, kind === GROUND.ICE ? iceMark(colour) : colour, alpha);
    };
    for (const name of ['crater', 'crack', 'scorch']) {
      const mark = marks[name], field = this;
      if (typeof mark !== 'function') continue;
      marks[name] = function (x, y, size, ...rest) {
        if (liquid.isAt(x, y)) {
          if (name !== 'scorch') liquid.splash(x, y, Math.min(MAX_SPLASH, Math.max(MIN_SPLASH, size / PER_SPLASH[name])));
          return undefined;
        }
        if (name === 'crater' && size >= BREAKING_RADIUS) field.breakFloor(x, y, size * HOLE_SHARE);
        return mark.call(this, x, y, size, ...rest);
      };
    }
  }

  hookParticles() {
    const { fx } = this.b, add = fx.add;
    fx.add = particle => add.call(fx, this.particleOn(particle));
  }

  /** A particle as this floor gives it: off ice, dust and chips are ice; off liquid, dust is spray and chips are drops; whatever falls goes under where it lands in liquid. */
  particleOn(particle) {
    const { x, y, z = 0, shape = 'px' } = particle, { liquid } = this;
    let given = particle;
    if (z <= OFF_FLOOR_Z && this.grid.at(x, y) === GROUND.ICE && isEarthy(particle, FLOOR_BREAKERS.has(this.b.actor?.lastMove?.type)))
      return { ...particle, stops: particle.stops.map(([at, colour, alpha]) => [at, iceMark(colour), alpha]) };
    if (z <= OFF_FLOOR_Z && liquid.isAt(x, y) && isEarthy(particle, FLOOR_BREAKERS.has(this.b.actor?.lastMove?.type))) {
      if (DUST_SHAPES.has(shape)) given = { ...particle, stops: SPRAY[liquid.medium] };
      else if (particle.grav) given = { ...particle, stops: DROPS[liquid.medium], shape: 'px', size1: 0.6 };
    }
    if (!(given.grav > 0) || given.kill) return given;
    const isDrop = given.stops === DROPS[liquid.medium], glows = given.add !== false;
    return {
      ...given,
      kill: falling => {
        if (falling.z > 0 || !liquid.isAt(falling.x, falling.y)) return false;
        if (isDrop || glows) liquid.swallow(falling.x, falling.y, falling.size);
        else liquid.sink(falling.x, falling.y, falling.size / 2);
        return true;
      },
    };
  }

  /** What a move draws on the floor by breaking or burning it (slabs, trenches, a Fire Blast's burn) shows only where the floor is solid. */
  hookVisuals() {
    const { b } = this, visual = b.visual;
    b.visual = effect => {
      const type = b.actor?.lastMove?.type;
      if (effect.layer !== 'ground' || !effect.draw || FLOATING_TYPES.has(type)) return visual.call(b, effect);
      const draw = effect.draw;
      let marks = FLOOR_BREAKERS.has(type), looked = 0;
      effect.draw = (context, frame, age, ...rest) => {
        const paint = inner => draw.call(effect, inner, frame, age, ...rest);
        if (this.isEarth || this.grid.gone) return paint(context);
        if (!marks && age >= MARK_TEST_AGES[looked]) { looked++; marks = this.paintsDark(paint); }
        return marks ? this.drawOnSolid(context, paint) : paint(context);
      };
      return visual.call(b, effect);
    };
  }

  /** Whether a drawing on the floor is a mark (soot, soil, a hole: opaque and dark) and not light or a shadow. Looked at small. */
  paintsDark(paint) {
    const { grid } = this, width = Math.ceil(grid.width / MARK_TEST_SCALE), height = Math.ceil(grid.height / MARK_TEST_SCALE);
    const context = (this.tester ??= Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true }));
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.save();
    context.scale(1 / MARK_TEST_SCALE, 1 / MARK_TEST_SCALE);
    paint(context);
    context.restore();
    const { data } = context.getImageData(0, 0, width, height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 110 && data[i] < 75 && data[i + 1] < 70 && data[i + 2] < 80) dark++;
    return dark >= MARK_TEST_PIXELS;
  }

  /** A drawing on the floor, only where the floor is solid; on ice it is ice that breaks. */
  drawOnSolid(context, draw) {
    const { width, height } = this.grid;
    const onFloor = inner => {
      inner.save(); draw(inner); inner.restore();
      inner.globalAlpha = 1;
      inner.globalCompositeOperation = 'source-atop';
      inner.imageSmoothingEnabled = false;
      inner.drawImage(this.iceWash, 0, 0);
    };
    this.drawMasked(context, onFloor, 'destination-out', { x0: -MARGIN_PX, y0: -MARGIN_PX, x1: width + MARGIN_PX, y1: height + MARGIN_PX });
  }

  /** A drawing under the surface, only where there is liquid. box: what of the floor it covers, px. */
  drawInLiquid(context, draw, box) {
    this.drawMasked(context, draw, 'destination-in', box);
  }

  /** Draws into a layer the size of the screen, cuts it by the liquid's mask, and puts what is left on the screen. */
  drawMasked(context, draw, cut, box) {
    const { layer, mask } = this, { width, height } = context.canvas, transform = context.getTransform();
    if (layer.width !== width || layer.height !== height) { layer.width = width; layer.height = height; }
    const corner = transform.transformPoint({ x: box.x0, y: box.y0 }), far = transform.transformPoint({ x: box.x1, y: box.y1 });
    const x = Math.max(0, Math.floor(corner.x)), y = Math.max(0, Math.floor(corner.y)), w = Math.min(width, Math.ceil(far.x)) - x, h = Math.min(height, Math.ceil(far.y)) - y;
    if (w <= 0 || h <= 0) return;
    const inner = layer.getContext('2d');
    inner.save();
    inner.setTransform(1, 0, 0, 1, 0, 0);
    inner.clearRect(x, y, w, h);
    inner.beginPath(); inner.rect(x, y, w, h); inner.clip();
    inner.setTransform(transform);
    inner.save();
    draw(inner);
    inner.restore();
    inner.globalAlpha = 1;
    inner.globalCompositeOperation = cut;
    inner.imageSmoothingEnabled = false;
    inner.drawImage(mask, 0, 0);
    inner.restore();
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(layer, x, y, w, h, x, y, w, h);
    context.restore();
  }
}

/**
 * Makes a battle's marks on the floor follow what the floor is made of.
 * @param {object} b the engine's battle
 * @param {import('./field-grid.js').FieldGrid} grid the field's floor
 * @param {import('./field-liquid.js').FieldLiquid} liquid its water or lava
 * @param {(x: number, y: number, radius: number) => void} breakFloor a heavy blow lands there: the floor breaks if it can
 * @returns {{ refresh: (box: { x0: number, y0: number, x1: number, y1: number }) => void,
 *   layOut: () => void, drawInLiquid: (context: CanvasRenderingContext2D, draw: (context: CanvasRenderingContext2D) => void, box: object) => void }}
 *   refresh: call it when the floor changed in a box; layOut: when the arena turned; drawInLiquid: draws something under the surface, within a box, cut off at the shore
 */
export function installFieldMarks(b, grid, liquid, breakFloor) {
  const marks = new FieldMarks(b, grid, liquid, breakFloor);
  return { refresh: box => marks.refresh(box), layOut: () => marks.layOut(), drawInLiquid: (context, draw, box) => marks.drawInLiquid(context, draw, box) };
}
