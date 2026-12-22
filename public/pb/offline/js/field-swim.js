// Swimming on a battle field, as in the anime: a Pokémon in the water floats with part of its body under the surface (seen faintly
// through it) and foam along its waterline, rising and falling with the waves; when it dives only its dark shape shows, and it bursts out in a splash. And the
// splashes themselves: a geyser and a runner's spray (the atlas public/assets/fx/water-splash.png, cut from XxAlexsmashxX's Blastoise
// sheet by tools/sprites/water-splash.js) with drops flying off.
// Drawing and particles only: field.js decides who is in the water, how deep, and when they dive; field-marks.js makes the waves.

/** How much of the body under the surface still shows through it. */
const UNDERWATER_ALPHA = 0.55;
/** Deeper than this part of its body, a swimmer shows only as a shape under the surface. */
const HIDDEN_DEPTH_OF_BODY = 1.45;

/** The drops a splash throws up, by what it is a splash of. */
export const DROPS = {
  water: [[0, [240, 252, 255], 1], [0.5, [150, 214, 250], 0.9], [1, [90, 160, 230], 0]],
  lava: [[0, [255, 236, 150], 1], [0.5, [255, 140, 40], 0.9], [1, [140, 40, 20], 0]],
};
const SURFACE_LINE = { water: '238, 248, 255', lava: '255, 214, 140' };
const WATER_TINT = { water: '40, 120, 200', lava: '230, 90, 20' };
/** The foam at a waterline: rows of it, each shifted and fainter ([dx, dy, strength]), and how much of it is gaps (-2 none, 2 all). */
const FOAM_ROWS = [[-2, 0, 0.6], [2, 0, 0.6], [0, 0, 0.95], [-1, 1, 0.5], [1, 1, 0.5]];
const FOAM_GAPS = -0.6;
/** The surface line across a body is drawn in steps this wide, px. */
const LAP_STEP_PX = 3;
/** The reflection of one standing on the water: how clear, and how high beside the body. */
const REFLECTION_ALPHA = 0.3;
const REFLECTION_SQUASH = 0.55;
/** A diver's shadow on the surface: its colour, how dark it gets, how flat it lies, and how far the waves pull its rows sideways, px. */
const DIVE_SHADOW = { water: 'rgb(6, 16, 40)', lava: 'rgb(70, 14, 4)' };
const DIVE_SHADOW_ALPHA = 0.72;
const DIVE_SHADOW_SQUASH = 0.5;
const DIVE_SHADOW_SWAY_PX = 1.6;

/** A splash this big or bigger throws up a geyser, not only drops; its height beside the sheet's, for a size of 1. */
const GEYSER_MIN_SIZE = 0.7;
const GEYSER_SCALE = 0.58;
const GEYSER_MAX_SCALE = 1.15;
/** How long each of the geyser's frames shows, ticks: swelling, column, burst, crown, breaking up, drops. */
const GEYSER_TICKS = [2, 5, 5, 6, 5, 6];
const GEYSER_LIFE = GEYSER_TICKS.reduce((sum, ticks) => sum + ticks, 0);
/** From this frame on (the crown) the water falls back, pulled down this much, px a tick². */
const GEYSER_FALLS_FROM = 3;
const GEYSER_FALL = 0.07;
/** A runner with this radius throws up spray as big as the sheet draws it, px. */
const SPRAY_BODY_RADIUS = 30;

/** The splash art; until it is loaded (or if it cannot be), splashes are drops only. */
const art = { image: null, pieces: null };
/** Loads the splash art, once. */
export async function loadSplashArt() {
  if (art.image) return;
  art.image = new Image();
  art.image.src = 'pb/assets/fx/water-splash.png';
  try {
    const pieces = await (await fetch('pb/assets/fx/water-splash.json')).json();
    await art.image.decode();
    art.pieces = pieces;
  } catch { /* drops only */ }
}

/** One piece of the art with its pivot at a point. scaleX < 0 mirrors it. */
function drawPiece(context, [sx, sy, w, h, pivotX, pivotY], x, y, scaleX, scaleY, alpha) {
  context.save();
  context.globalAlpha = alpha;
  context.imageSmoothingEnabled = false;
  context.translate(x, y);
  context.scale(scaleX, scaleY);
  context.drawImage(art.image, sx, sy, w, h, -pivotX, -pivotY, w, h);
  context.restore();
}

/** The water thrown up: a column that rises, bursts, spreads into a crown and falls back in pieces. */
function geyserAt(b, x, y, size, medium) {
  const frames = art.pieces?.[medium === 'lava' ? 'splashLava' : 'splash'];
  if (!frames) return;
  const scale = Math.min(GEYSER_MAX_SCALE, size * GEYSER_SCALE), side = Math.random() < 0.5 ? -1 : 1;
  b.visual?.({
    layer: 'depth', owner: 'arena', life: GEYSER_LIFE, y: () => y + 1,
    draw: (context, frame, age) => {
      let index = 0, since = age;
      while (index < frames.length - 1 && since >= GEYSER_TICKS[index]) since -= GEYSER_TICKS[index++];
      const rising = index === 1 ? 0.45 + 0.55 * Math.min(1, since / (GEYSER_TICKS[1] - 1)) : 1;
      const falling = index >= GEYSER_FALLS_FROM ? GEYSER_FALL * (age - GEYSER_TICKS[0] - GEYSER_TICKS[1] - GEYSER_TICKS[2]) ** 2 * scale : 0;
      const alpha = index === frames.length - 1 ? 1 - since / GEYSER_TICKS[index] : 1;
      drawPiece(context, frames[index], x, y + falling, side * scale, rising * scale, Math.max(0, alpha));
    },
  });
}

/**
 * A splash: drops thrown up, and a geyser when it is big.
 * @param {object} b the engine's battle
 * @param {number} x
 * @param {number} y
 * @param {number} size 1 for a Pokémon falling in, more for one bursting out, under 0.7 for small things (drops only)
 * @param {'water'|'lava'} [medium]
 */
export function splashAt(b, x, y, size, medium = 'water') {
  if (size >= GEYSER_MIN_SIZE) geyserAt(b, x, y, size, medium);
  for (let i = 0; i < Math.round(12 * size); i++) {
    const angle = Math.random() * Math.PI * 2, speed = 0.6 + Math.random() * 1.8 * size;
    b.fx?.add({ x, y, z: 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.5, vz: 1.6 + Math.random() * 3.2 * size, grav: 0.2,
      life: 60, size: 1.3 + Math.random() * 1.3, stops: DROPS[medium], shape: 'px', add: false });
  }
}

/**
 * The spray a Pokémon running on the water throws up behind it, for as long as it runs. Done once per fighter.
 * @param {object} b the engine's battle
 * @param {object} fighter
 * @param {(fighter: object) => number} strengthOf how strong the spray is now, 0 (none) to 1
 */
export function sprayBehind(b, fighter, strengthOf) {
  let toRight = true;
  b.visual?.({
    layer: 'depth', owner: 'arena', y: () => fighter.y - 0.5,   // (behind it: its legs are never hidden)
    draw: (context, frame) => {
      const strength = strengthOf(fighter), frames = art.pieces?.wake;
      if (!frames || strength < 0.05 || fighter.hidden) return;
      if (Math.abs(fighter.mvx || 0) > 0.1) toRight = fighter.mvx > 0;
      const side = toRight ? 1 : -1, scale = (fighter.radius / SPRAY_BODY_RADIUS) * (0.6 + 0.4 * strength);
      drawPiece(context, frames[(frame >> 2) % 2], fighter.x - side * fighter.radius * 0.35, fighter.y + 1, side * scale, scale, Math.min(1, strength * 1.2));
    },
  });
}

/** How far the surface laps up (-) or down (+) a body at a point along its waterline, whole px. */
const lapAt = (x, frame) => Math.round(Math.sin(x * 0.21 + frame * 0.07) * 1.1 + Math.sin(x * 0.083 - frame * 0.045) * 0.9);

/** Clips a drawing to what is above (or below) the lapping surface line, across `reach` px on both sides of x. */
function clipAtSurface(context, x, line, reach, frame, above) {
  const end = line + (above ? -800 : 400);
  context.beginPath();
  context.moveTo(x - reach, end);
  for (let at = -reach; at < reach; at += LAP_STEP_PX) {
    const y = line + lapAt(x + at, frame);
    context.lineTo(x + at, y); context.lineTo(x + at + LAP_STEP_PX, y);
  }
  context.lineTo(x + reach, end);
  context.clip();
}

/** A strip of the body where the surface cuts it, for its foam: one canvas, used again by every swimmer. */
let foamStrip = null;

/** Foam along the waterline, as wide as the body is where the surface cuts it (its sprite's own outline there), lapping and broken. */
function drawWaterline(context, fighter, line, reach, medium, drawSprite) {
  const width = Math.ceil(reach * 2), left = Math.round(fighter.x - reach), top = Math.round(line), frame = fighter.b?.frame ?? 0;
  foamStrip ??= document.createElement('canvas');
  if (foamStrip.width < width) { foamStrip.width = width; foamStrip.height = 1; }
  const strip = foamStrip.getContext('2d');
  strip.save();
  strip.clearRect(0, 0, foamStrip.width, 1);
  strip.translate(-left, 1 - top);
  drawSprite(strip);
  strip.restore();
  strip.globalCompositeOperation = 'source-in';
  strip.fillStyle = `rgb(${SURFACE_LINE[medium]})`;
  strip.fillRect(0, 0, width, 1);
  strip.globalCompositeOperation = 'destination-out';
  for (let x = 0; x < width; x += 2) if (Math.sin((x + left) * 0.55 + frame * 0.06) + Math.sin((x + left) * 0.23 - frame * 0.04) < FOAM_GAPS) strip.fillRect(x, 0, 2, 1);
  strip.globalCompositeOperation = 'source-over';
  context.save();
  context.imageSmoothingEnabled = false;
  const alpha = fighter.alpha ?? 1;
  for (const [dx, dy, strength] of FOAM_ROWS) {
    context.globalAlpha = strength * alpha;
    for (let x = 0; x < width; x += LAP_STEP_PX) context.drawImage(foamStrip, x, 0, LAP_STEP_PX, 1, left + x + dx, top + dy + lapAt(left + x, frame), LAP_STEP_PX, 1);
  }
  context.restore();
}

/** Its own shape on a canvas of its own, for a diver's shadow: used again by every diver. */
let shadowCanvas = null;

/** A diver seen from above through deep water, as in the anime: only its dark shape on the surface, lying flat, swaying with the waves.
 *  strength: 0 (none) to 1. */
function drawDiveShadow(context, fighter, line, reach, medium, frame, strength, drawSprite) {
  const size = Math.ceil(reach * 2), feet = Math.ceil(reach * 1.5), left = Math.round(fighter.x - reach);
  shadowCanvas ??= document.createElement('canvas');
  if (shadowCanvas.width < size) shadowCanvas.width = shadowCanvas.height = size;
  const shape = shadowCanvas.getContext('2d');
  shape.save();
  shape.clearRect(0, 0, shadowCanvas.width, shadowCanvas.height);
  shape.translate(-left, feet - Math.round(fighter.y));
  drawSprite(shape);
  shape.restore();
  shape.save();
  shape.globalCompositeOperation = 'source-in';
  shape.fillStyle = DIVE_SHADOW[medium];
  shape.fillRect(0, 0, shadowCanvas.width, shadowCanvas.height);
  shape.restore();
  context.save();
  context.imageSmoothingEnabled = false;
  context.globalAlpha = DIVE_SHADOW_ALPHA * strength * (fighter.alpha ?? 1);
  const top = Math.round(line + (fighter.bodyH * 0.5 - feet) * DIVE_SHADOW_SQUASH), rowHeight = 1 / DIVE_SHADOW_SQUASH;   // (its middle on the surface line)
  for (let row = 0; row * rowHeight < feet + fighter.bodyH * 0.4; row++) {
    const sway = Math.sin(row * 0.35 + frame * 0.09) * DIVE_SHADOW_SWAY_PX;
    context.drawImage(shadowCanvas, 0, row * rowHeight, size, rowHeight, left + sway, top + row, size, 1);
  }
  context.restore();
}

/** The sprite drawn sunk by `depth`, riding the waves (`bob`: how high they lift it): its top above the surface line; its bottom seen
 *  through the water below it, fainter the deeper it goes, then only a dark shape; never over the shore (drawInLiquid cuts it). */
function drawSunk(fighter, context, drawSprite, { depth, medium, bob = 0 }, drawInLiquid) {
  const line = fighter.y - bob * 0.5, height = fighter.z, alpha = fighter.alpha, hiddenDepth = fighter.bodyH * HIDDEN_DEPTH_OF_BODY;
  const reach = fighter.bodyH * 2, box = { x0: fighter.x - reach, y0: line, x1: fighter.x + reach, y1: line + reach };
  const deep = Math.min(1, depth / hiddenDepth), frame = fighter.b?.frame ?? 0;
  fighter.z = height - depth * (1 - deep * 0.35) + bob;
  try {
    if (depth < hiddenDepth) {
      context.save(); clipAtSurface(context, Math.round(fighter.x), Math.round(line), Math.ceil(reach), frame, true); drawSprite(context); context.restore();
    }
    drawInLiquid(context, inner => {
      fighter.alpha = alpha * UNDERWATER_ALPHA * (1 - deep);
      if (deep < 1) {
        inner.save(); clipAtSurface(inner, Math.round(fighter.x), Math.round(line), Math.ceil(reach), frame, false); drawSprite(inner);
        inner.globalAlpha = 1; inner.globalCompositeOperation = 'source-atop'; inner.fillStyle = `rgba(${WATER_TINT[medium]}, 0.55)`;
        inner.fillRect(box.x0, line - 3, reach * 2, reach); inner.restore();
        fighter.alpha = alpha;
        drawWaterline(inner, fighter, line, reach, medium, drawSprite);
      }
    }, { ...box, y0: line - 4 });
    if (deep > 0.5) {
      fighter.alpha = alpha; fighter.z = 0;
      drawInLiquid(context, inner => drawDiveShadow(inner, fighter, line, reach, medium, frame, (deep - 0.5) * 2, drawSprite), { ...box, y0: line - reach });
    }
  } finally {
    fighter.z = height; fighter.alpha = alpha;
  }
}

/** One standing on the surface: whole, its feet on the water, its reflection in the water under them. */
function drawOnSurface(fighter, context, drawSprite, { bob }, drawInLiquid) {
  const height = fighter.z, alpha = fighter.alpha, line = fighter.y, reach = fighter.bodyH * 2;
  try {
    drawInLiquid(context, inner => {
      fighter.alpha = alpha * REFLECTION_ALPHA;
      inner.translate(0, line * (1 + REFLECTION_SQUASH));
      inner.scale(1, -REFLECTION_SQUASH);
      drawSprite(inner);
    }, { x0: fighter.x - reach, y0: line - 2, x1: fighter.x + reach, y1: line + reach });
    fighter.alpha = alpha;
    fighter.z = height + bob;
    drawSprite(context);
  } finally {
    fighter.z = height; fighter.alpha = alpha;
  }
}

/**
 * Makes a fighter draw sunk in the water (or lava) whenever swimOf gives it a depth, and drop its shadow then; or on the surface.
 * Done once per fighter; the engine's own sinking (Dig, Dive: fighter.sink) is drawn as the engine draws it.
 * @param {object} fighter the engine's fighter
 * @param {(fighter: object) => { depth: number, medium: 'water'|'lava', bob?: number, onSurface?: boolean } | null} swimOf depth: px under the surface; bob: px the waves lift it; onSurface: it stands on the water
 * @param {(context: CanvasRenderingContext2D, draw: (context: CanvasRenderingContext2D) => void, box: object) => void} drawInLiquid
 *   draws something only where the liquid is (field-marks.js)
 */
export function drawSwimming(fighter, swimOf, drawInLiquid) {
  if (fighter.pbFieldSwim) return;
  fighter.pbFieldSwim = true;
  const draw = fighter.draw, drawShadow = fighter.drawShadow;
  const sunk = self => { const swim = swimOf(self); return swim && !(self.sink > 0) ? swim : null; };
  fighter.drawShadow = function (context) {
    const swim = sunk(this);
    if (!swim || swim.onSurface) drawShadow.call(this, context);
  };
  fighter.draw = function (context, scratch) {
    const swim = sunk(this);
    if (!swim || this.hidden || this.skyHide) return draw.call(this, context, scratch);
    (swim.onSurface ? drawOnSurface : drawSunk)(this, context, inner => draw.call(this, inner, scratch), swim, drawInLiquid);
  };
}
