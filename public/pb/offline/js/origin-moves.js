// Dialga's and Palkia's Origin Formes use their signature moves their own way, as Legends: Arceus gives the Origin Formes their own
// animations of them. No film shows those, so they are drawn after the anime's word on the moves:
//  - Roar of Time: a great clock rises behind Dialga, its hands running back, and colour drains from the world as time stops; Dialga
//    roars a beam of time that seals the foe in adamant crystal, then time snaps forward and the crystal bursts;
//  - Spacial Rend: the space round the foe curls into a globe of lines; Palkia rears and slashes, three cuts slice space through the
//    foe (each side slipping along the cut, the void showing through), then space snaps back and the cuts burst.
// Used by main.js (withOriginMoves on each form's spec). Depends on the engine's battle (visual, fx, sfx, hit, threat, abort, camWide)
// and fighter (play, pt, face, freezeFrame), as hyperspace-hole.js does.

const TAU = Math.PI * 2;
const clamp01 = t => Math.max(0, Math.min(1, t));
const easeOut = t => 1 - (1 - clamp01(t)) ** 3;
/** 0 before tick `from`, 1 after `to`, straight between. */
const between = (t, from, to) => clamp01((t - from) / (to - from));
const angleTo = (a, c) => Math.atan2(c.y - a.y, c.x - a.x);
const canStrike = f => !!f && !f.fainted && !f.hidden;
const middleOf = f => ({ x: f.x, y: f.y - f.z - f.bodyH * 0.5 });
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
/** Before the mouth, where the engine starts a beam. */
function mouthOf(f) {
  const head = f.pt('head');
  return { x: head.x + Math.cos(f.ang) * 4 * f.scale, y: head.y + Math.sin(f.ang) * 2 * f.scale + 1.5 * f.scale };
}
/** Draw it behind the body when the fighter faces away. */
const frontOf = f => f.y + (Math.sin(f.ang) < -0.45 ? -0.6 : 0.6);
/** The camera framing both fighters, as the engine's big moves do (pad: px round them; top: px more above). */
const framing = (f, foe, pad, top = 0) => ({
  x: (f.x + foe.x) / 2, y: (f.y - f.bodyH * 0.5 + foe.y - foe.bodyH * 0.5) / 2, owner: f,
  l: Math.abs(f.x - foe.x) / 2 + Math.max(f.radius, foe.radius) + pad,
  t: Math.abs(f.y - foe.y) / 2 + Math.max(f.bodyH, foe.bodyH) * 0.7 + pad + top,
  b: Math.abs(f.y - foe.y) / 2 + Math.max(f.bodyH, foe.bodyH) * 0.5 + pad,
});

/** Each Origin Forme's own runs of its signature move (windup: ticks to the attack, for the bots' timing). */
const ORIGIN_RUNS = {
  '0483-0001': { 'Roar of Time': { run: roarOfTime, windup: 56, pbOwnSize: true } },
  '0484-0001': { 'Spacial Rend': { run: spacialRend, windup: 30, pbOwnSize: true } },
};

/**
 * A fighter spec with its Origin Forme's own signature move, if it is Dialga's or Palkia's Origin Forme.
 * @param {object} spec  a fighter spec of the engine's ({ dex, moves })
 * @returns {object} the same spec when it has no such move, else a copy whose move runs the Origin's animation
 */
export function withOriginMoves(spec) {
  const own = ORIGIN_RUNS[spec?.dex];
  if (!own || !spec.moves?.some(m => own[m.name])) return spec;
  return { ...spec, moves: spec.moves.map(m => (own[m.name] ? { ...m, ...own[m.name] } : m)) };
}

// ---------- shared ----------

/**
 * Runs a move's script; `cleanup` once when it ends, however it ends: the engine drops an aborted fighter's action without
 * finishing it, so an arena watcher sees that the action is gone (the engine's own moves holding a foe do the same).
 */
function* guarded(b, f, cleanup, script) {
  const action = f.action;
  let over = false;
  const end = () => { if (!over) { over = true; cleanup(); } };
  b.visual({ layer: 'ground', owner: 'arena', update: () => { if (!over && f.action === action && !f.fainted) return false; end(); return true; } });
  try { yield* script; } finally { end(); }
}

/** Holds a fighter where it is, out of action, as the engine holds a foe its move has caught; release() lets it go. */
function holdStill(b, f) {
  const hold = { done: false, x: f.x, y: f.y };
  b.abort(f);
  Object.assign(f, { stagger: 0, scripted: true, ghost: true, vz: 0, actionIsMove: false, actionSerial: (f.actionSerial || 0) + 1 });
  f.action = (function* () { while (!hold.done) { f.kvx = f.kvy = 0; f.x = hold.x; f.y = hold.y; yield; } })();
  hold.release = () => {
    if (hold.done) return;
    hold.done = true;
    Object.assign(f, { scripted: false, ghost: false, tilt: 0, freezeFrame: null });
  };
  return hold;
}

/** Stops every particle where it is (on) or lets them go on (off): time stopped. */
function freezeParticles(b, on) {
  for (const p of b.fx.list) {
    if (!on) { if (p.stilled) { Object.assign(p, p.stilled); p.stilled = null; } continue; }
    if (p.stilled) { p.t -= 1; continue; }   // (nor do they age)
    p.stilled = { vx: p.vx, vy: p.vy, vz: p.vz, grav: p.grav, turb: p.turb };
    p.vx = p.vy = p.vz = p.grav = p.turb = 0;
  }
}

/** Specks of light drawn in to a point. */
function inflow(b, at, reach, stops, size) {
  const a = Math.random() * TAU, d = reach * (0.6 + Math.random() * 0.4);
  b.fx.add({ x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d * 0.7, vx: -Math.cos(a) * d / 10, vy: -Math.sin(a) * d * 0.7 / 10, life: 10, size, stops, shape: 'streak', stretch: 2.6, glow: 1 });
}

/** Sparks flying out of a point. */
function burstSparks(b, at, count, stops, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, v = speed * (0.5 + Math.random());
    b.fx.add({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, drag: 0.07, life: 14 + Math.floor(Math.random() * 12), size: 1.4 + Math.random(), stops, shape: 'streak', stretch: 3, glow: 1 });
  }
}

function glow(ctx, x, y, r, rgb, a) {
  if (!(a > 0.005) || !(r > 0)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(rgb, a)); g.addColorStop(1, rgba(rgb, 0));
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

/** A four-pointed glint. */
function sparkle(ctx, x, y, r, turn, a, rgb = [255, 255, 255]) {
  if (a <= 0.01) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.fillStyle = rgba(rgb, a);
  for (const [w, h] of [[r * 0.16, r], [r, r * 0.16]]) { ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(0, -h); ctx.lineTo(w, 0); ctx.lineTo(0, h); ctx.fill(); }
  ctx.restore();
}

/**
 * Draws what is already on the canvas inside the path `clip` (world px) again, moved by (dx, dy) and scaled by `zoom` about (cx, cy):
 * space itself bent or slipped.
 */
function shiftSpace(ctx, clip, dx, dy, zoom = 1, cx = 0, cy = 0) {
  ctx.save();
  ctx.beginPath(); clip(ctx); ctx.clip();
  const toWorld = ctx.getTransform().inverse();
  ctx.translate(cx + dx, cy + dy); ctx.scale(zoom, zoom); ctx.translate(-cx, -cy);
  ctx.transform(toWorld.a, toWorld.b, toWorld.c, toWorld.d, toWorld.e, toWorld.f);
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.restore();
}

/** Bits of a burst thing flying off under gravity and fading, kept after the move (a visual of the arena's). */
function flingBits(b, bits, life, gravity, drawBit) {
  b.visual({
    layer: 'top', owner: 'arena', life,
    update: () => { for (const p of bits) { p.x += p.vx; p.y += p.vy; p.vy += gravity; p.vx *= 0.98; p.rot += p.vr; } },
    draw: (ctx, frame, age) => { const a = clamp01((life - age) / 12); for (const p of bits) drawBit(ctx, p, a); },
  });
}

// ---------- Roar of Time ----------

const ROAR = { chargeTicks: 56, beamPxPerTick: 18, beamMaxTicks: 40, sealTicks: 8, stillTicks: 36, resumeTicks: 10, afterTicks: 28 };
const ROAR_SHOUT_TICKS = 18;      // (each ring of its roar spreads this long)
const ORB_RADIUS_PX = 7;          // (at full charge, a 48 px tall Dialga; the orb grows with its body)
const BEAM_HALF_WIDTH_PX = 11;
const STILL_FADE_PX = 170;        // (from the clock's rim, where time is not stopped, to grey)
const CRYSTAL_SHARDS = 18;
const CRYSTAL_MIN_HALF_WIDTH_PX = 16, CRYSTAL_MIN_HEIGHT_PX = 50;   // (a small foe's crystal still shows)
const TIME_DEEP = [18, 36, 110], TIME_BLUE = [70, 130, 255], TIME_CYAN = [150, 215, 255], TIME_WHITE = [235, 248, 255];
const TIME_SPECKS = [[0, [255, 255, 255], 1], [0.4, TIME_CYAN, 1], [1, TIME_BLUE, 0]];

/** Where Origin Dialga's Adamant Crystal shines: on its chest, just above the body's middle (measured on its frames). */
function chestOf(f) {
  const head = f.pt('head'), center = f.pt('center');
  return { x: center.x + (head.x - center.x) * 0.12, y: center.y + (head.y - center.y) * 0.12 };
}
/** The clock standing behind Dialga, its rim on the ground. */
const clockOf = f => { const r = Math.max(30, f.bodyH * 0.78); return { x: f.x - Math.cos(f.ang) * f.radius * 0.35, y: f.y - r, r }; };

function* roarOfTime(b, dialga, foe) {
  const st = { dial: 0, hand: 0, grey: 0, gem: 0, orb: 0, beam: 0, len: 0, ang: 0, from: null, rings: [], shouts: [], seal: 0, crack: 0, crystal: null, gone: false };
  const hold = { foe: null };
  const gone = () => st.gone;
  b.visual({ layer: 'depth', y: () => dialga.y - 2, update: gone, draw: ctx => drawClock(ctx, clockOf(dialga), st) });
  b.visual({ layer: 'depth', y: () => frontOf(dialga), update: gone, draw: (ctx, frame) => !dialga.hidden && drawTimeCharge(ctx, dialga, st, frame) });
  b.visual({ layer: 'top', update: gone, draw: ctx => drawStilledWorld(ctx, clockOf(dialga), st.grey) });
  b.visual({ layer: 'top', update: gone, draw: (ctx, frame) => drawTimeBeam(ctx, st, dialga.bodyH / 48, frame) });
  const cleanup = () => {
    st.gone = true;
    hold.foe?.release();
    freezeParticles(b, false);
    b.loopStop(`rotO${dialga.side}`);
    if (b.camWide?.owner === dialga) b.camWide = null;
  };
  yield* guarded(b, dialga, cleanup, roarScript(b, dialga, foe, this, st, hold));
}

function* roarScript(b, dialga, foe, move, st, hold) {
  const s = dialga.bodyH / 48;
  dialga.face(angleTo(dialga, foe));
  b.threat(dialga, foe, 'beam');
  if (canStrike(foe)) b.camWide = framing(dialga, foe, 30, dialga.bodyH * 0.5);
  dialga.play('Charge', { loop: true });
  b.sfx('og11m_time_charge', 0.9, dialga.x, 0.7); b.sfx('mf4_rumble', 0.5, dialga.x, 0.8);
  b.loopStart(`rotO${dialga.side}`, 'm8_rumble_loop', 0.35, dialga.x);
  for (let t = 0; t < ROAR.chargeTicks; t++) {
    const p = (t + 1) / ROAR.chargeTicks;
    st.dial = easeOut(between(t, 0, 20)); st.grey = 0.8 * between(t, 10, 50); st.gem = easeOut(between(t, 4, 34));
    st.orb = between(t, 16, ROAR.chargeTicks);   // (it grows steadily)
    st.hand -= 0.04 + 0.36 * p * p;   // (time running back, faster and faster)
    if (canStrike(foe)) dialga.face(angleTo(dialga, foe));
    if (t === 30) dialga.play('RearUp', { holdFrom: 2, holdTo: 3 });
    if (t % 2 === 0) inflow(b, st.orb > 0 ? mouthOf(dialga) : chestOf(dialga), 30 * s, TIME_SPECKS, 1.5 * Math.min(2, s));
    if (t % 12 === 0) b.sfx('og11m_tick', 0.5, dialga.x, 0.7 + p * 0.5);
    const chest = chestOf(dialga);
    b.addLight(chest.x, chest.y, 60 * s, TIME_BLUE, 0.3 * st.gem, 1);
    b.shakeAdd(0.006 + 0.018 * p);
    yield;
  }
  if (!canStrike(foe)) return yield* roarFades(dialga, st);
  if (!(yield* roarBeam(b, dialga, foe, st))) return yield* roarFades(dialga, st);
  yield* timeStops(b, dialga, foe, st, hold);
  const kbAng = angleTo(dialga, foe), sparkAt = middleOf(foe);
  hold.foe.release(); hold.foe = null;
  const fxBefore = b.fx.list.length;
  b.hit(dialga, foe, move, { frac: 1, kb: 6, kbAng, launch: 3.2, hitstop: 16, shake: 1.2, punch: 0.34, fx: 'spark' });
  b.fx.list.length = Math.min(b.fx.list.length, fxBefore);   // (the crystal's own burst in place of the engine's)
  crystalBursts(b, st.crystal, foe, s);
  burstSparks(b, sparkAt, 24, TIME_SPECKS, 4);
  st.seal = 0; st.crystal = null;
  yield* roarFades(dialga, st);
}

/** The roar: the beam runs from Dialga's mouth to the foe; false when the foe is gone before it gets there. */
function* roarBeam(b, dialga, foe, st) {
  dialga.play('RearUp', { holdFrom: 4, holdTo: 10 });   // (its mouth wide open)
  b.sfx('cry_dialga', 0.95, dialga.x, 0.9); b.sfx('og11mb_rot_roar', 0.8, dialga.x, 0.9); b.sfx('mf_beam_fire', 0.6, dialga.x, 0.75);
  b.flash([170, 205, 255], 0.14, 6); b.punch(0.22); b.shakeAdd(0.8);
  st.beam = 1;
  for (let t = 0; t < ROAR.beamMaxTicks; t++) {
    if (!canStrike(foe)) return false;
    st.from = mouthOf(dialga);
    const to = middleOf(foe), dist = Math.hypot(to.x - st.from.x, to.y - st.from.y);
    st.ang = angleTo(st.from, to); st.len = Math.min(dist, st.len + ROAR.beamPxPerTick);
    if (t % 4 === 0) st.rings.push(0);
    st.rings = st.rings.map(u => u + ROAR.beamPxPerTick / Math.max(40, dist)).filter(u => u < 1);
    if (t % 6 === 0 && t < 18) st.shouts.push(0);
    st.shouts = st.shouts.map(a => a + 1).filter(a => a < ROAR_SHOUT_TICKS);
    st.hand -= 0.5;
    b.shakeAdd(0.03);
    if (st.len >= dist - 0.5) return true;
    yield;
  }
  return canStrike(foe);
}

/** Time stops: the foe sealed in adamant crystal and every speck in the air still; then time snaps forward, the crystal cracking. */
function* timeStops(b, dialga, foe, st, hold) {
  hold.foe = holdStill(b, foe);
  foe.play(foe.sp?.anims?.Hurt ? 'Hurt' : 'Idle'); foe.freezeFrame = 0;
  st.crystal = crystalShape(foe);
  b.sfx('og11m_timestop', 1, foe.x, 1); b.sfx('og11mb_rot_freeze', 0.7, foe.x, 0.95); b.flash([200, 220, 255], 0.12, 4);
  b.loopStop(`rotO${dialga.side}`);
  for (let t = 0; t < ROAR.sealTicks; t++) {
    st.seal = (t + 1) / ROAR.sealTicks; st.beam = 1 - st.seal * 0.5;
    st.shouts = st.shouts.map(a => a + 1).filter(a => a < ROAR_SHOUT_TICKS);
    yield;
  }
  const pose = dialga.animT;
  for (let t = 0; t < ROAR.stillTicks; t++) {
    freezeParticles(b, true);
    dialga.animT = pose;   // (Dialga too stands still: only its clock ticks on)
    st.beam = Math.max(0, st.beam - 0.06); st.orb = Math.max(0, st.orb - 0.04); st.shouts = [];
    if (t % 9 === 0) { st.hand += TAU / 60; b.sfx('og11m_tick', 0.75, foe.x, 0.75 - t * 0.004); b.shakeAdd(0.05); }
    st.crack = 0.25 * between(t, ROAR.stillTicks - 12, ROAR.stillTicks);
    b.dimT = Math.max(b.dimT || 0, 0.3);
    yield;
  }
  b.sfx('og11m_timeresume', 1, foe.x, 1);
  const grey = st.grey;
  for (let t = 0; t < ROAR.resumeTicks; t++) {
    freezeParticles(b, true);
    st.hand += 0.5 + t * 0.12;   // (the hands race forward)
    st.crack = 0.25 + 0.75 * (t + 1) / ROAR.resumeTicks;
    st.grey = grey * (1 - (t + 1) / ROAR.resumeTicks);   // (colour floods back as time runs again)
    yield;
  }
  freezeParticles(b, false);
}

/** After the blow (or with no foe left): colour comes back, the clock fades away. */
function* roarFades(dialga, st) {
  dialga.play('Idle', { loop: true });
  const from = { grey: st.grey, dial: st.dial, gem: st.gem, orb: st.orb };
  for (let t = 1; t <= ROAR.afterTicks; t++) {
    const k = 1 - t / ROAR.afterTicks;
    st.grey = from.grey * k; st.dial = from.dial * k; st.gem = from.gem * k; st.orb = from.orb * k; st.beam = 0;
    st.hand += 0.06 * k;
    yield;
  }
}

/** The crystal round a fighter: a long six-sided gem from the ground up, a little bigger than the body. */
function crystalShape(f) {
  const hw = Math.max(f.radius * 1.25, f.bodyH * 0.42, CRYSTAL_MIN_HALF_WIDTH_PX) + 6, h = Math.max(f.bodyH * 1.2 + 12, CRYSTAL_MIN_HEIGHT_PX), x = f.x, y = f.y - f.z + 3;
  const pts = [[x, y - h], [x + hw, y - h * 0.74], [x + hw * 0.9, y - h * 0.1], [x, y + hw * 0.16], [x - hw * 0.9, y - h * 0.1], [x - hw, y - h * 0.74]];
  const cracks = Array.from({ length: 7 }, (_, i) => {
    let a = i / 7 * TAU + Math.random() * 0.6, px = x, py = y - h * 0.5;
    return Array.from({ length: 4 }, () => { a += (Math.random() - 0.5) * 0.9; px += Math.cos(a) * hw * 0.3; py += Math.sin(a) * hw * 0.3; return [px, py]; });
  });
  return { x, y, hw, h, pts, cracks };
}

/** Dialga's chest crystal and the orb before its mouth, growing as it charges. */
function drawTimeCharge(ctx, dialga, st, frame) {
  const s = dialga.bodyH / 48;
  if (st.gem > 0.01) {
    const p = chestOf(dialga);
    glow(ctx, p.x, p.y, (12 + 12 * st.gem) * s, TIME_CYAN, 0.55 * st.gem);
    sparkle(ctx, p.x, p.y, (4 + 8 * st.gem) * s, frame * 0.03, st.gem);
  }
  if (st.orb > 0.01) {
    const p = mouthOf(dialga), r = ORB_RADIUS_PX * s * st.orb * (1 + 0.06 * Math.sin(frame * 0.5));
    glow(ctx, p.x, p.y, r * 3.4, TIME_BLUE, 0.55);
    for (const [k, rgb, a] of [[1, TIME_BLUE, 0.85], [0.74, TIME_CYAN, 0.95], [0.42, TIME_WHITE, 1]]) {
      ctx.fillStyle = rgba(rgb, a); ctx.beginPath(); ctx.arc(p.x, p.y, r * k, 0, TAU); ctx.fill();
    }
    sparkle(ctx, p.x, p.y, r * 2.4, -frame * 0.05, 0.8 * st.orb);
  }
}

/** The great clock behind Dialga: rims, minute marks, adamant hour gems, a gear ring turning against the hands. */
function drawClock(ctx, c, st) {
  if (st.dial <= 0.01) return;
  const r = c.r * (0.55 + 0.45 * easeOut(st.dial)), w = Math.max(1, r / 40);
  const at = (a, d) => [c.x + Math.sin(a) * d, c.y - Math.cos(a) * d];   // (a: from 12 o'clock, clockwise)
  ctx.save();
  ctx.globalAlpha = st.dial;
  glow(ctx, c.x, c.y, r * 1.45, TIME_BLUE, 0.3 + 0.2 * st.gem);
  ctx.fillStyle = rgba(TIME_DEEP, 0.2); ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.fill();
  for (const [k, lw, rgb, a] of [[1, 2.4, TIME_CYAN, 0.95], [0.93, 0.8, TIME_WHITE, 0.6], [0.64, 1, TIME_BLUE, 0.85]]) {
    ctx.strokeStyle = rgba(rgb, a); ctx.lineWidth = lw * w; ctx.beginPath(); ctx.arc(c.x, c.y, r * k, 0, TAU); ctx.stroke();
  }
  ctx.strokeStyle = rgba(TIME_WHITE, 0.8);
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * TAU, long = i % 5 === 0;
    ctx.lineWidth = (long ? 1.2 : 0.6) * w;
    ctx.beginPath(); ctx.moveTo(...at(a, r * 0.89)); ctx.lineTo(...at(a, r * (long ? 0.8 : 0.85))); ctx.stroke();
  }
  for (let i = 0; i < 12; i++) sparkle(ctx, ...at(i / 12 * TAU, r * 0.72), r * 0.06, i / 12 * TAU, 0.9, TIME_CYAN);
  ctx.fillStyle = rgba(TIME_CYAN, 0.7);
  for (let i = 0; i < 24; i++) {   // (the gear ring)
    const a = i / 24 * TAU - st.hand * 0.2, [x, y] = at(a, r * 0.6);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillRect(-w * 0.9, -w * 1.6, w * 1.8, w * 3.2); ctx.restore();
  }
  ctx.lineCap = 'round';
  ctx.shadowColor = rgba(TIME_CYAN, 1); ctx.shadowBlur = 6;
  for (const [a, len, lw, rgb] of [[st.hand / 12, 0.42, 3.6, TIME_CYAN], [st.hand, 0.62, 2.4, TIME_WHITE]]) {
    ctx.strokeStyle = rgba(rgb, 1); ctx.lineWidth = lw * w;
    ctx.beginPath(); ctx.moveTo(...at(a + Math.PI, r * 0.1)); ctx.lineTo(...at(a, r * len)); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  sparkle(ctx, c.x, c.y, r * 0.1, 0, 1, TIME_WHITE);
  ctx.restore();
}

/** The world outside the clock loses its colour, a cold blue over it: time stopped there. */
function drawStilledWorld(ctx, clock, k) {
  if (k <= 0.01) return;
  ctx.save();
  const m = ctx.getTransform(), p = m.transformPoint(new DOMPoint(clock.x, clock.y)), zoom = Math.hypot(m.a, m.b);
  const r0 = clock.r * 1.05 * zoom, r1 = (clock.r + STILL_FADE_PX) * zoom;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const [op, rgb, a] of [['saturation', [128, 128, 128], k], ['source-over', [40, 70, 150], 0.22 * k]]) {
    const g = ctx.createRadialGradient(p.x, p.y, r0, p.x, p.y, r1);
    g.addColorStop(0, rgba(rgb, 0)); g.addColorStop(1, rgba(rgb, a));
    ctx.globalCompositeOperation = op; ctx.fillStyle = g; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  ctx.restore();
}

/** The beam of time with clock rims running along it, the rings of the roar, the crystal and its cracks. */
function drawTimeBeam(ctx, st, s, frame) {
  if (st.beam > 0.01 && st.len > 4 && st.from) {
    const w = BEAM_HALF_WIDTH_PX * s * st.beam, len = st.len;
    ctx.save(); ctx.translate(st.from.x, st.from.y); ctx.rotate(st.ang);
    const haze = ctx.createLinearGradient(0, -w * 2.2, 0, w * 2.2);
    [[0, 0], [0.3, 0.35], [0.5, 0.55], [0.7, 0.35], [1, 0]].forEach(([at, a]) => haze.addColorStop(at, rgba(at === 0.5 ? TIME_CYAN : TIME_BLUE, a)));
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = haze; ctx.fillRect(0, -w * 2.2, len, w * 4.4);
    ctx.globalCompositeOperation = 'source-over';
    const body = ctx.createLinearGradient(0, -w, 0, w);
    [[0, TIME_BLUE], [0.3, TIME_CYAN], [0.5, TIME_WHITE], [0.7, TIME_CYAN], [1, TIME_BLUE]].forEach(([at, rgb]) => body.addColorStop(at, rgba(rgb, 0.92)));
    ctx.fillStyle = body; ctx.beginPath();
    for (let i = 0; i <= 24; i++) ctx.lineTo(len * i / 24, -w * (0.8 + 0.12 * Math.sin(i * 1.7 - frame * 0.6)));
    for (let i = 24; i >= 0; i--) ctx.lineTo(len * i / 24, w * (0.8 + 0.12 * Math.sin(i * 1.3 + frame * 0.55)));
    ctx.fill();
    ctx.fillStyle = rgba(TIME_WHITE, 1); ctx.fillRect(0, -w * 0.22, len, w * 0.44);
    for (const u of st.rings) {   // (clock rims riding the beam)
      ctx.strokeStyle = rgba(TIME_WHITE, 0.85 * Math.min(1, (1 - u) * 3)); ctx.lineWidth = Math.max(1, w * 0.16);
      ctx.beginPath(); ctx.ellipse(u * len, 0, w * 0.32, w * 1.35, 0, 0, TAU); ctx.stroke();
    }
    glow(ctx, len, 0, w * 3, TIME_CYAN, 0.6 * st.beam);
    ctx.restore();
  }
  if (st.from) for (const age of st.shouts) {   // (the roar's rings, spreading towards the foe)
    const k = age / ROAR_SHOUT_TICKS;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(TIME_CYAN, 0.9 * (1 - k)); ctx.lineWidth = 3 * s * (1 - k);
    ctx.beginPath(); ctx.arc(st.from.x, st.from.y, (6 + 90 * easeOut(k)) * s, st.ang - 0.9, st.ang + 0.9); ctx.stroke();
    ctx.restore();
  }
  if (st.crystal && st.seal > 0.01) drawCrystal(ctx, st.crystal, st.seal, st.crack, frame);
}

/** The adamant crystal round the foe, grown from the ground up (k), cracking (crack). */
function drawCrystal(ctx, cr, k, crack, frame) {
  const outline = () => { ctx.beginPath(); cr.pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath(); };
  ctx.save();
  ctx.beginPath(); ctx.rect(cr.x - cr.hw - 4, cr.y + cr.hw, cr.hw * 2 + 8, -(cr.h + cr.hw * 1.2) * easeOut(k)); ctx.clip();
  glow(ctx, cr.x, cr.y - cr.h * 0.5, cr.h * 0.8, TIME_CYAN, 0.25);
  const fill = ctx.createLinearGradient(cr.x - cr.hw, 0, cr.x + cr.hw, 0);
  [[0, TIME_CYAN, 0.42], [0.45, TIME_WHITE, 0.2], [1, TIME_BLUE, 0.45]].forEach(([at, rgb, a]) => fill.addColorStop(at, rgba(rgb, a)));
  outline(); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = rgba(TIME_WHITE, 0.45); ctx.lineWidth = 0.8;
  const [top, , rightLow, bottom, leftLow] = cr.pts, mid = [cr.x, cr.y - cr.h * 0.42];
  for (const p of [rightLow, bottom, leftLow, top]) { ctx.beginPath(); ctx.moveTo(...mid); ctx.lineTo(...p); ctx.stroke(); }
  outline(); ctx.strokeStyle = rgba(TIME_WHITE, 0.9); ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = rgba(TIME_WHITE, 0.55 + 0.25 * Math.sin(frame * 0.2)); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cr.x - cr.hw * 0.55, cr.y - cr.h * 0.68); ctx.lineTo(cr.x - cr.hw * 0.3, cr.y - cr.h * 0.22); ctx.stroke();
  if (crack > 0) {
    ctx.strokeStyle = rgba([255, 255, 255], 0.95); ctx.lineWidth = 1.2;
    for (const line of cr.cracks) {
      const n = Math.ceil(line.length * crack);
      ctx.beginPath(); ctx.moveTo(cr.x, cr.y - cr.h * 0.5); line.slice(0, n).forEach(([x, y]) => ctx.lineTo(x, y)); ctx.stroke();
    }
  }
  ctx.restore();
}

/** The crystal bursts: shards fly, a ring of light runs over the ground. */
function crystalBursts(b, cr, foe, s) {
  b.sfx('og11mb_rot_blast', 1, cr.x, 0.85); b.sfx('mf_b_boom', 0.8, cr.x, 0.8); b.sfx('og11_quake_sub', 0.7, cr.x);
  b.sfx('shatter', 0.6, cr.x, 0.9); b.sfx('skull_impact', 0.6, cr.x, 0.8);
  b.flash([190, 225, 255], 0.2, 7);
  b.decals.crater(foe.x, foe.y + 2, Math.round(10 + 4 * s));
  const shards = Array.from({ length: CRYSTAL_SHARDS }, (_, i) => {
    const a = i / CRYSTAL_SHARDS * TAU + Math.random() * 0.3, v = 2 + Math.random() * 2.5;
    return { x: cr.x + Math.cos(a) * cr.hw * 0.6, y: cr.y - cr.h * 0.5 + Math.sin(a) * cr.h * 0.35, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - 1.6, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.5, r: (3 + Math.random() * 4) * Math.min(2, Math.max(1, s)) };
  });
  flingBits(b, shards, 44, 0.16, (ctx, p, a) => {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.moveTo(0, -p.r); ctx.lineTo(p.r * 0.55, p.r * 0.5); ctx.lineTo(-p.r * 0.45, p.r * 0.35); ctx.closePath();
    ctx.fillStyle = rgba(TIME_CYAN, 0.7); ctx.fill(); ctx.strokeStyle = rgba(TIME_WHITE, 0.95); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();
  });
  b.visual({
    layer: 'ground', owner: 'arena', life: 24,
    draw: (ctx, frame, age) => {
      const k = age / 24;
      ctx.strokeStyle = rgba(TIME_CYAN, 0.9 * (1 - k)); ctx.lineWidth = 4 * s * (1 - k);
      ctx.beginPath(); ctx.ellipse(foe.x, foe.y + 1, (10 + 90 * easeOut(k)) * s, (4 + 32 * easeOut(k)) * s, 0, 0, TAU); ctx.stroke();
    },
  });
}

// ---------- Spacial Rend ----------

const REND = { chargeTicks: 30, bladeTicks: 8, cutGapTicks: 6, tearTicks: 14, flareTicks: 4, closeTicks: 26 };
/** The three cuts: their tilt (radians from level) and length against the first. */
const REND_CUTS = [{ tilt: -0.62, size: 1 }, { tilt: 0.55, size: 1 }, { tilt: 0.04, size: 1.35 }];
const CUT_OPEN_TICKS = 6;
const SPACE_SHARDS = 16;
const SPACE_PINK = [255, 110, 210], SPACE_PALE = [255, 215, 245], SPACE_WHITE = [255, 250, 255], VOID_DEEP = [10, 4, 28], VOID_VIOLET = [64, 20, 110];
const SPACE_SPECKS = [[0, [255, 255, 255], 1], [0.4, [255, 170, 230], 1], [1, SPACE_PINK, 0]];

/** The Lustrous pearl on Origin Palkia's shoulder, the one the sprite shows: just above the body's middle (measured on its frames). */
function pearlOf(f) {
  const head = f.pt('head'), center = f.pt('center');
  return { x: center.x, y: center.y + (head.y - center.y) * 0.4 };
}
/** The globe of bent space round the foe. */
const globeOf = foe => ({ ...middleOf(foe), r: Math.max(50, foe.bodyH * 0.9 + foe.radius * 0.6) });

function* spacialRend(b, palkia, foe) {
  const st = { pearl: 0, globe: 0, spin: 0, center: globeOf(foe), blade: null, cuts: [], gone: false };
  const hold = { foe: null };
  const gone = () => st.gone;
  b.visual({ layer: 'depth', y: () => frontOf(palkia), update: gone, draw: (ctx, frame) => !palkia.hidden && drawPearl(ctx, palkia, st.pearl, frame) });
  b.visual({ layer: 'top', update: gone, draw: (ctx, frame) => drawRend(ctx, st, palkia.bodyH / 48, frame) });
  const cleanup = () => {
    st.gone = true;
    hold.foe?.release();
    if (b.camWide?.owner === palkia) b.camWide = null;
  };
  yield* guarded(b, palkia, cleanup, rendScript(b, palkia, foe, this, st, hold));
}

function* rendScript(b, palkia, foe, move, st, hold) {
  const s = palkia.bodyH / 48;
  palkia.face(angleTo(palkia, foe));
  b.threat(palkia, foe, 'proj');
  if (canStrike(foe)) b.camWide = framing(palkia, foe, 30);
  palkia.play('Charge', { loop: true });
  b.sfx('og11ma_void', 0.6, palkia.x, 0.8); b.sfx('mf_e_space_crack', 0.45, foe.x, 0.9); b.sfx('d18th_psy_grip', 0.35, foe.x, 0.7);
  for (let t = 0; t < REND.chargeTicks; t++) {
    const p = (t + 1) / REND.chargeTicks;
    st.pearl = easeOut(between(t, 0, 18)); st.globe = easeOut(between(t, 4, REND.chargeTicks)); st.spin += 0.03 + 0.05 * p;
    if (canStrike(foe)) { palkia.face(angleTo(palkia, foe)); st.center = globeOf(foe); }
    if (t === REND.chargeTicks - 16) palkia.play('Attack', { holdFrom: 6, holdTo: 8 });   // (it rears, to lunge as it slashes)
    if (t % 2 === 0) inflow(b, pearlOf(palkia), 20 * s, SPACE_SPECKS, 1.3 * Math.min(2, s));
    b.dimT = Math.max(b.dimT || 0, 0.45 * p);
    b.shakeAdd(0.006 + 0.012 * p);
    yield;
  }
  if (!canStrike(foe)) return yield* rendCloses(palkia, st);
  b.sfx('cry_palkia', 0.9, palkia.x, 1); b.sfx('og11ma_rend_slash', 0.9, palkia.x, 1);
  const start = { x: palkia.x + Math.cos(palkia.ang) * palkia.radius, y: palkia.y - palkia.bodyH * 0.55 };
  for (let t = 1; t <= REND.bladeTicks; t++) {   // (a crescent of space flies from its claws)
    st.blade = { from: start, to: st.center, k: t / REND.bladeTicks };
    yield;
  }
  st.blade = null;
  if (!canStrike(foe)) return yield* rendCloses(palkia, st);
  hold.foe = holdStill(b, foe);
  foe.play(foe.sp?.anims?.Hurt ? 'Hurt' : 'Idle'); foe.freezeFrame = 0;
  yield* cutSpace(b, foe, st, s);
  const kbAng = angleTo(palkia, foe);
  hold.foe.release(); hold.foe = null;
  const fxBefore = b.fx.list.length;
  b.hit(palkia, foe, move, { frac: 1, highCrit: true, kb: 5, kbAng, hitstop: 14, shake: 1, punch: 0.3, fx: 'spark' });
  b.fx.list.length = Math.min(b.fx.list.length, fxBefore);   // (space's own burst in place of the engine's)
  spaceBursts(b, st.center, s);
  yield* rendCloses(palkia, st);
}

/** Three cuts through space, one after another, each opening on the void; then they flare as space is torn. */
function* cutSpace(b, foe, st, s) {
  const c = st.center, reach = Math.max(48, foe.bodyH + foe.radius * 0.8);
  const total = REND_CUTS.length * REND.cutGapTicks + REND.tearTicks;
  for (let t = 0; t < total; t++) {
    const i = t / REND.cutGapTicks;
    if (Number.isInteger(i) && REND_CUTS[i]) {
      const cut = REND_CUTS[i];
      st.cuts.push({ x: c.x + (Math.random() - 0.5) * 6, y: c.y + (Math.random() - 0.5) * 6, ang: cut.tilt, len: reach * cut.size, open: 0, age: 0, stars: starsFor(), flare: 0 });
      b.sfx('og11m_rift_tear', 0.7, foe.x, 1 - i * 0.1); b.sfx('mf_e_space_crack', 0.5, foe.x, 1.1 + i * 0.1);
      b.shakeAdd(0.35); b.flash([255, 200, 240], 0.08, 3);
    }
    for (const cut of st.cuts) { cut.age++; cut.open = easeOut(between(cut.age, 1, CUT_OPEN_TICKS)); }
    st.spin += 0.05;
    b.dimT = Math.max(b.dimT || 0, 0.45);
    yield;
  }
  b.sfx('og11ma_rend_snap', 1, foe.x, 1); b.sfx('lg13r3d_void_boom', 0.8, foe.x, 0.9);
  for (let t = 1; t <= REND.flareTicks; t++) {
    for (const cut of st.cuts) { cut.flare = t / REND.flareTicks; cut.open = 1 + 0.5 * cut.flare; }
    yield;
  }
}

/** Space closes over the cuts, the globe fades, Palkia stands. */
function* rendCloses(palkia, st) {
  palkia.play('Idle', { loop: true });
  const globe = st.globe, pearl = st.pearl;
  for (let t = 1; t <= REND.closeTicks; t++) {
    const k = 1 - t / REND.closeTicks;
    for (const cut of st.cuts) { cut.open = Math.min(cut.open, 1.5 * k * k); cut.flare *= 0.8; }
    st.globe = globe * k; st.pearl = pearl * k; st.spin += 0.02;
    yield;
  }
}

/** Stars of the void, in a cut's own frame (u: along it, -1 … 1; v: across, -1 … 1). */
const starsFor = () => Array.from({ length: 7 }, () => ({ u: (Math.random() - 0.5) * 1.6, v: (Math.random() - 0.5) * 1.4, r: 0.5 + Math.random() }));

/** Space bursts where the cuts were: pieces of it fly off, the void in them; a pink ring. */
function spaceBursts(b, c, s) {
  b.sfx('mf_b_boom', 0.7, c.x, 1); b.sfx('shatter', 0.5, c.x, 1.2);
  b.flash([255, 205, 240], 0.22, 6);
  b.fx.add({ x: c.x, y: c.y, life: 20, size: 8, size1: 90 * Math.min(2, s), stops: [[0, [255, 255, 255], 0.9], [1, SPACE_PINK, 0]], shape: 'ring', width: 3 });
  burstSparks(b, c, 20, SPACE_SPECKS, 4);
  const pieces = Array.from({ length: SPACE_SHARDS }, (_, i) => {
    const a = i / SPACE_SHARDS * TAU + Math.random() * 0.4, v = 1.6 + Math.random() * 2.4;
    return { x: c.x + Math.cos(a) * 8, y: c.y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.75, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.3, r: (4 + Math.random() * 5) * Math.min(2, Math.max(1, s)) };
  });
  flingBits(b, pieces, 40, 0.03, (ctx, p, a) => {   // (space has little weight)
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.moveTo(-p.r, -p.r * 0.3); ctx.lineTo(p.r * 0.2, -p.r * 0.7); ctx.lineTo(p.r * 0.8, p.r * 0.4); ctx.lineTo(-p.r * 0.3, p.r * 0.6); ctx.closePath();
    ctx.fillStyle = rgba(VOID_VIOLET, 0.9); ctx.fill(); ctx.strokeStyle = rgba(SPACE_PINK, 1); ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  });
}

/** Palkia's pearl glowing. */
function drawPearl(ctx, palkia, k, frame) {
  if (k <= 0.01) return;
  const s = Math.min(2.2, palkia.bodyH / 48), p = pearlOf(palkia), r = (2.4 + 1.6 * k + 0.6 * Math.sin(frame * 0.3)) * s;
  glow(ctx, p.x, p.y, r * 7, [255, 140, 220], 0.5 * k);
  ctx.fillStyle = rgba(SPACE_PALE, 0.9 * k); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
  sparkle(ctx, p.x, p.y, r * 2.6, frame * 0.04, 0.8 * k);
}

/** The globe of bent space, the flying crescent, and the cuts. */
function drawRend(ctx, st, s, frame) {
  const c = st.center;
  if (st.globe > 0.01) drawGlobe(ctx, c, c.r * (0.7 + 0.3 * st.globe), st.globe, st.spin, frame);
  if (st.blade) drawBlade(ctx, st.blade, s);
  for (const cut of st.cuts) if (cut.open > 0.01 || cut.age < 4) drawCut(ctx, cut, s);
}

/** Space round the foe swells like a lens and shows its lines, a globe turning. */
function drawGlobe(ctx, c, r, k, spin, frame) {
  shiftSpace(ctx, cx => cx.arc(c.x, c.y, r * 0.96, 0, TAU), 0, 0, 1 + 0.07 * k * (1 + 0.3 * Math.sin(frame * 0.25)), c.x, c.y);
  ctx.save();
  const tint = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
  tint.addColorStop(0, rgba(VOID_VIOLET, 0)); tint.addColorStop(1, rgba(SPACE_PINK, 0.16 * k));
  ctx.fillStyle = tint; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(SPACE_PINK, 0.32 * k); ctx.lineWidth = 0.8;
  for (let j = -3; j <= 3; j++) {   // (its latitudes)
    const lat = j / 4 * Math.PI / 2, rx = r * Math.cos(lat);
    ctx.beginPath(); ctx.ellipse(c.x, c.y + r * Math.sin(lat), rx, rx * 0.25, 0, 0, TAU); ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {   // (its meridians, turning)
    const rx = r * Math.abs(Math.sin(spin + i * Math.PI / 6));
    ctx.beginPath(); ctx.ellipse(c.x, c.y, Math.max(0.5, rx), r, 0, 0, TAU); ctx.stroke();
  }
  ctx.strokeStyle = rgba(SPACE_PALE, 0.55 * k); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.stroke();
  ctx.restore();
}

/** The crescent flying from Palkia to the foe, a fading trail behind. */
function drawBlade(ctx, blade, s) {
  const { from, to, k } = blade, e = easeOut(k), x = from.x + (to.x - from.x) * e, y = from.y + (to.y - from.y) * e;
  const ang = Math.atan2(to.y - from.y, to.x - from.x), r = (14 + 16 * k) * s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(SPACE_PINK, 0.5); ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(from.x + (to.x - from.x) * Math.max(0, e - 0.35), from.y + (to.y - from.y) * Math.max(0, e - 0.35)); ctx.lineTo(x, y); ctx.stroke();
  glow(ctx, x, y, r * 1.6, SPACE_PINK, 0.5);
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.arc(0, 0, r, -1.25, 1.25); ctx.arc(-r * 0.35, 0, r * 0.9, 1.1, -1.1, true); ctx.closePath();
  ctx.fillStyle = rgba(SPACE_PALE, 0.95); ctx.fill();
  ctx.strokeStyle = rgba(SPACE_PINK, 1); ctx.lineWidth = 1.5 * s; ctx.stroke();
  ctx.restore();
}

/** A cut through space: first a flash of a line, then the two sides slip along it and it opens on the void, stars in it. */
function drawCut(ctx, cut, s) {
  const dx = Math.cos(cut.ang), dy = Math.sin(cut.ang), nx = -dy, ny = dx, L = cut.len, open = Math.min(cut.open, 1.5);
  const at = (u, v) => [cut.x + dx * L * u + nx * v, cut.y + dy * L * u + ny * v];
  const width = u => open * L * 0.16 * (1 - u * u) ** 0.8;
  if (open > 0.01) {   // (one side of space slips along the cut)
    const slip = open * Math.min(6, L * 0.06);
    shiftSpace(ctx, cx => { for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; cx.lineTo(...at(-Math.cos(a) * 1.1, Math.sin(a) * L * 0.55)); } }, dx * slip, dy * slip);
  }
  ctx.save();
  const lens = () => {
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) { const u = -1 + i / 10; ctx.lineTo(...at(u, -width(u))); }
    for (let i = 20; i >= 0; i--) { const u = -1 + i / 10; ctx.lineTo(...at(u, width(u))); }
    ctx.closePath();
  };
  if (open > 0.01) {
    lens();
    const deep = ctx.createLinearGradient(...at(0, -width(0)), ...at(0, width(0)));
    deep.addColorStop(0, rgba(VOID_VIOLET, 0.95)); deep.addColorStop(0.5, rgba(VOID_DEEP, 1)); deep.addColorStop(1, rgba(VOID_VIOLET, 0.95));
    ctx.fillStyle = deep; ctx.fill();
    ctx.fillStyle = rgba(SPACE_WHITE, 0.9);
    for (const star of cut.stars) { const [x, y] = at(star.u * 0.8, star.v * width(star.u * 0.8)); ctx.fillRect(x, y, star.r, star.r); }
    ctx.shadowColor = rgba(SPACE_PINK, 1); ctx.shadowBlur = 8 + 10 * cut.flare;
    lens(); ctx.strokeStyle = rgba(SPACE_PINK, 1); ctx.lineWidth = (1.8 + 2 * cut.flare) * s; ctx.stroke();
    ctx.shadowBlur = 0; ctx.strokeStyle = rgba(SPACE_WHITE, 0.9); ctx.lineWidth = 0.8 * s; ctx.stroke();
  }
  if (cut.age < 4) {   // (the slash itself, a line of light past both ends)
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(SPACE_WHITE, 1 - cut.age / 4); ctx.lineWidth = 3 * s * (1 - cut.age / 4);
    ctx.beginPath(); ctx.moveTo(...at(-1.25, 0)); ctx.lineTo(...at(1.25, 0)); ctx.stroke();
  }
  if (cut.flare > 0) glow(ctx, cut.x, cut.y, L * 0.9, SPACE_PALE, 0.5 * cut.flare);
  ctx.restore();
}
