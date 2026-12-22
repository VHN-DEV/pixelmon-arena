// Summoning rings: Hoopa's golden rings (not the move Hyperspace Hole, which hits through one), as in the movie "Hoopa and the Clash
// of Ages". One button; the rings do what the moment needs (ringPlan), as Arceus's Multitype picks its type:
//  - redirect: an attack flying at Hoopa goes into a ring before it and comes out of another at its user's back, onto its user;
//  - rescue (Doubles, Tag team): an ally an attack is coming at drops through a ring and comes out of another behind Hoopa;
//  - banish (Hoopa Unbound only, a while after it comes out, then once in a long while): a ring opens behind the foe and pulls it
//    through, out of the battle for good, as Lugia is sent back to the sea in the movie (it counts as knocked out by Hoopa);
//  - summon: a legendary picked at random comes through a ring and fights beside Hoopa for a while (SUMMON_STAY_TICKS, at most
//    SUMMON_MOVES moves); each of its moves Hoopa sends into a ring before it and out of another behind the foe; then it backs into
//    a ring and is gone. Under Hoopa's control it fights weaker than it does on its own (SUMMON_POWER).
// Hoopa itself never goes through its rings: in the movie it cannot.
// Used by main.js: the keys whose sprites a battle with Hoopa loads, ringPlan (the button's word, a bot's choice) and startRingUse on
// a press. Depends on the engine's battle object (visual, fx, text, sfx, abort, threats, beams, hit, down; a move's own run, which
// hits through b.hit) and on its fighter class, reached through Hoopa's own fighter since engine.bundle.js does not export it.

/** The legendaries Hoopa Unbound calls through its rings in the movie (roster keys). */
export const SUMMON_KEYS = ['groudon', 'kyogre', 'rayquaza', 'lugia', 'dialga', 'palkia', 'giratina', 'regigigas', 'latios', 'latias', 'kyurem', 'reshiram', 'zekrom'];

/** A summoned legendary's Attack and Sp. Atk against its own: under Hoopa's control it is weaker. */
export const SUMMON_POWER = 0.6;
const SUMMON_STAY_TICKS = 600;   // (10 s; the engine runs 60 ticks a second)
const SUMMON_MOVES = 3;

/** Ticks the rings rest after each use, counted from its end (a summon's: once the legendary has gone back). */
export const RING_REST_TICKS = { summon: 1500, redirect: 480, rescue: 600, banish: 1500 };
/** Banishing: not before Hoopa has been out this long, nor again before this long. */
const BANISH_WAIT_TICKS = 2700;
export const BANISH_REST_TICKS = 5400;
const HOOPA_UNBOUND_DEX = '0720-0001';

/** Each use's word on the button and over Hoopa. */
export const RING_USES = { summon: 'Triệu hồi', redirect: 'Đổi hướng đòn', rescue: 'Cứu đồng đội', banish: 'Trục xuất' };

/** The mechanic's name and its description for the button and the team editor. */
export const SUMMONING_RINGS = {
  name: 'Vòng triệu hồi',
  desc: `Một nút, Hoopa tự dùng vòng vàng (cổng không gian) theo tình huống, như trong phim Hoopa and the Clash of Ages. Đòn tia hoặc cầu đang bay tới Hoopa: vòng nuốt đòn đó và trả ra từ vòng sau lưng kẻ tấn công. Đồng đội sắp trúng đòn (đấu đôi): kéo qua vòng về sau lưng Hoopa. Hoopa Unbound: trục xuất đối thủ qua vòng, đối thủ mất hẳn Pokémon đó (chỉ khi Hoopa đã ở trên sân ${BANISH_WAIT_TICKS / 60} giây, hồi ${BANISH_REST_TICKS / 60} giây). Còn lại: gọi một Pokémon huyền thoại ngẫu nhiên ở lại ${SUMMON_STAY_TICKS / 60} giây, đánh tối đa ${SUMMON_MOVES} chiêu; chiêu của nó đi vào một vòng nhỏ và ra từ vòng sau lưng đối thủ. Nó chỉ còn ${Math.round(SUMMON_POWER * 100)}% sức tấn công. Hồi ${RING_REST_TICKS.summon / 60} giây sau khi Pokémon được gọi rời đi, ${RING_REST_TICKS.redirect / 60}–${RING_REST_TICKS.rescue / 60} giây sau các cách khác. Hoopa không tự đi qua vòng được.`,
};

const RING_OPEN_TICKS = 16;
const MAX_ATTACK_TICKS = 300;   // (a move still running by then is cut short)
const RING_DISTANCE_PX = 80;    // (from Hoopa, towards its foe)
const SUMMON_HP = 1e6;          // (a summon never faints: recoil from its move would count a knock-out for Hoopa's side)
const RING_GOLD = '#ffcf3a', RING_GOLD_DARK = '#a8741a', RING_SHINE = '#fff6c8';
/** The hole, from its middle to its rim: deep hyperspace, violet, a pink light at the rim. */
const HOLE_STOPS = [[0, 'rgba(14, 4, 34, 0.95)'], [.55, 'rgba(48, 14, 96, 0.92)'], [.88, 'rgba(130, 60, 200, 0.85)'], [1, 'rgba(255, 160, 240, 0.7)']];
const SPARK_STOPS = [[0, [255, 255, 255], 1], [.4, [255, 220, 110], 1], [1, [255, 170, 40], 0]];

const angleTo = (a, c) => Math.atan2(c.y - a.y, c.x - a.x);
const canStrike = f => !!f && !f.fainted && !f.hidden;
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const inBounds = (b, x, y) => ({ x: Math.min(b.bounds.maxX - 20, Math.max(b.bounds.minX + 20, x)), y: Math.min(b.bounds.maxY - 10, Math.max(b.bounds.minY + 10, y)) });
// A ring is as big as what goes through it (its radius here):
/** a fighter: a little taller than its body */
const ringSize = f => Math.min(120, Math.max(10, (f.bodyH || 30) * .55));
/** a ball (a projectile of radius r): a rim around it */
const ballRingSize = r => r * 1.4 + 3;
/** a move whose size is not known (a beam, or a ball not yet out): by its power */
const moveRingSize = move => Math.min(30, Math.max(10, 8 + (move?.power || 60) * .1));
/** Ticks of nothing (a fighter held still while the rings work), as an action. */
const holdFor = ticks => (function* () { for (let i = 0; i < ticks; i++) yield; })();
function hold(f, ticks, pose = 'Idle') {
  f.action = holdFor(ticks); f.actionSerial = (f.actionSerial || 0) + 1;
  f.play?.(pose, { loop: true });   // (the engine plays Idle for a pose the sprite lacks)
}

/**
 * What Hoopa's rings would do now (the button shows it; a bot's press does it), or null.
 * @param {object} b the engine's battle
 * @param {object} hoopa Hoopa's fighter
 * @param {object} rg its rings' state (outSince: the tick it came out; banishAt: when it may banish again)
 * @param {object} foe the foe it faces, or null
 * @param {boolean} canSummon whether there is a legendary to call
 * @returns {{ use: string, foe?: object, threat?: object, ally?: object } | null}
 */
export function ringPlan(b, hoopa, rg, foe, canSummon) {
  const flying = t => t.kind === 'proj' ? Number.isFinite(t.obj?.x) : b.beams.some(bm => bm.owner === t.owner && bm.alive && !bm.hit);
  const live = t => (t.kind === 'proj' || t.kind === 'beam') && b.tick - t.t0 < 60 && t.owner && t.owner.side !== hoopa.side && t.owner.action && canStrike(t.owner) && t.owner.lastMove?.power > 0 && flying(t);
  const threat = b.threats.find(t => t.target === hoopa && live(t));
  if (threat) return { use: 'redirect', threat };
  const ally = b.fighters.find(x => x && x !== hoopa && x.side === hoopa.side && canStrike(x) && b.threats.some(t => t.target === x && live(t)));
  if (ally) return { use: 'rescue', ally };
  if (!foe) return null;
  const banishable = hoopa.spec?.dex === HOOPA_UNBOUND_DEX && rg.outSince != null && b.tick - rg.outSince >= BANISH_WAIT_TICKS && b.tick >= (rg.banishAt ?? 0);
  if (banishable) return { use: 'banish', foe };
  return canSummon ? { use: 'summon', foe } : null;
}

/**
 * Uses Hoopa's rings as `plan` says (ringPlan).
 * @param {object} b the engine's battle
 * @param {object} hoopa Hoopa's fighter
 * @param {object} plan what to do (ringPlan)
 * @param {{ spec?: object, typeColor: (type: string) => string }} opts spec: the legendary to call (a summon; its sprites loaded);
 *   typeColor: a type's colour ('#rrggbb')
 * @returns {{ kind: string, label: string, done: boolean }} the use, done once it is over
 */
export function startRingUse(b, hoopa, plan, { spec, typeColor }) {
  b.text?.(hoopa.x, hoopa.y - (hoopa.bodyH || 30) - 12, `${RING_USES[plan.use]}!`, { kind: 'status', color: '#ffe6a0', life: 50 });
  b.sfx?.('og11ma_glint', .6, hoopa.x, .6);
  if (plan.use === 'summon') return startSummon(b, hoopa, plan.foe, spec, typeColor);
  const use = { kind: plan.use, label: RING_USES[plan.use], done: false };
  const life = plan.use === 'redirect' ? redirect(b, hoopa, plan.threat, typeColor) : plan.use === 'rescue' ? rescue(b, hoopa, plan.ally) : banish(b, hoopa, plan.foe);
  b.visual({ layer: 'top', update: () => { if (b.done || b.over || life.next().done) { life.return(); use.done = true; } return use.done; }, draw: () => {} });
  return use;
}

// ---------- the rings ----------

/** A ring, drawn among the fighters by its foot's y until it is gone: x, y its foot; size its radius; lift: the height of its
 * middle when it floats (null: it stands on the ground); facing: the way things go through it (an angle on the ground); open 0..1. */
function addRing(b, x, y, size, lift = null, facing = 0) {
  const ring = { x, y, size, lift, open: 0, gone: false, t: 0, shownOpen: 0, squash: squashOf(facing) };
  b.visual({ layer: 'depth', y: () => ring.y - 1, update: () => { ring.t++; sparkle(b, ring); return ring.gone || b.done; }, draw: ctx => drawRing(ctx, ring) });
  return ring;
}
/** The middle of a ring's hole. */
const middleOf = ring => ({ x: ring.x, y: ring.lift != null ? ring.y - ring.lift : ring.y - ring.size * .95 });
/** A ring's radius as drawn: it springs open fast and settles (ease-out). */
const drawnRadius = ring => ring.size * (1 - (1 - ring.open) ** 3);
/** A round ring stands upright, so the battle's camera (from the front, above) sees it as an ellipse: as wide as tall when things
 * go through it towards or away from the camera, narrowest (EDGE_SQUASH of its height) when they go across the field. */
const EDGE_SQUASH = .55;
const squashOf = facing => EDGE_SQUASH + (1 - EDGE_SQUASH) * Math.abs(Math.sin(facing));

// Golden sparks fly off the hoop while it opens or closes
function sparkle(b, ring) {
  if (ring.open === ring.shownOpen || ring.open <= 0) { ring.shownOpen = ring.open; return; }
  ring.shownOpen = ring.open;
  const r = drawnRadius(ring), mid = { x: ring.x, y: ring.lift != null ? ring.y - ring.lift : ring.y - r * .95 };
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * Math.PI * 2, v = .6 + Math.random() * .8, cos = Math.cos(a) * ring.squash;
    b.fx?.add({ x: mid.x + cos * r, y: mid.y + Math.sin(a) * r, vx: cos * v, vy: Math.sin(a) * v, life: 16, size: Math.max(3, ring.size * .16), size1: 0, stops: SPARK_STOPS, shape: 'star', glow: 2, add: true });
  }
}

// Hoopa's ring as in the movie: a round golden hoop lit from the top left, in a golden glow, around a hole into hyperspace where a
// violet swirl turns and specks of light fall into the dark middle
function drawRing(ctx, ring) {
  const r = drawnRadius(ring);
  if (r < 1) return;
  const y = ring.lift != null ? ring.y - ring.lift : ring.y - r * .95, w = Math.min(7, Math.max(2.5, ring.size * .17)), t = ring.t;
  // (drawn round about (0, 0), then squashed into the ellipse the camera sees; the hoop's lines are stroked unsquashed, even)
  const onRing = draw => { ctx.save(); ctx.translate(ring.x, y); ctx.scale(ring.squash, 1); draw(); ctx.restore(); };
  ctx.save();
  onRing(() => {
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, r * .85, 0, 0, r + w * 3.5);
    glow.addColorStop(0, 'rgba(255, 190, 70, 0)'); glow.addColorStop(.35, `rgba(255, 190, 70, ${.32 + .08 * Math.sin(t * .15)})`); glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, r + w * 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const hole = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    HOLE_STOPS.forEach(([at, color]) => hole.addColorStop(at, color));
    ctx.fillStyle = hole;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    if (r <= 5) return;
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, r * .13); ctx.strokeStyle = 'rgba(180, 110, 255, 0.32)';
    for (let arm = 0; arm < 3; arm++) {   // (three arms of the swirl, winding into the middle)
      ctx.beginPath();
      for (let k = 0; k <= 14; k++) {
        const q = k / 14, a = t * .06 + arm * Math.PI * 2 / 3 + q * 4, d = r * (1 - q * .85);
        ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.stroke();
    }
    const speck = Math.max(1, r * .07);
    for (let i = 0; i < 6; i++) {   // (specks of light, each falling in from the rim to the middle, then again)
      const q = (i / 6 + t * .008) % 1, a = i * 2.4 + q * 3, d = r * .9 * (1 - q);
      ctx.fillStyle = `rgba(255, 235, 255, ${Math.sin(q * Math.PI)})`;
      ctx.fillRect(Math.cos(a) * d - speck / 2, Math.sin(a) * d - speck / 2, speck, speck);
    }
  });
  onRing(() => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); });
  ctx.lineWidth = w; ctx.strokeStyle = RING_GOLD_DARK; ctx.stroke();
  ctx.lineWidth = w * .6; ctx.strokeStyle = RING_GOLD; ctx.stroke();
  onRing(() => { ctx.beginPath(); ctx.arc(0, 0, r - w * .1, Math.PI * 1.05, Math.PI * 1.6); });   // (the shine on its top left)
  ctx.lineWidth = w * .25; ctx.lineCap = 'round'; ctx.strokeStyle = RING_SHINE; ctx.stroke();
  ctx.restore();
}

/** A burst of energy in `rgb` from `from` to `to` over `ticks` (an attack going into, or out of, a ring of radius `size`). */
function streak(b, from, to, rgb, ticks = 8, count = 3, size = 16) {
  for (let i = 0; i < count; i++) {
    const k = .8 + Math.random() * .4;
    b.fx?.add({ x: from.x, y: from.y, vx: (to.x - from.x) / ticks * k, vy: (to.y - from.y) / ticks * k, life: ticks, size: size * .3, size1: size * .12, stops: [[0, [255, 255, 255], 1], [.4, rgb, 1], [1, rgb, 0]], shape: 'px', glow: 2, add: true });
  }
}

// ---------- summon ----------

/**
 * Opens a ring and brings a legendary through it to fight beside Hoopa for a while.
 * @returns {{ kind: 'summon', label: string, ally: object, done: boolean }} the summon: its fighter, and whether it has gone back
 */
function startSummon(b, hoopa, foe, spec, typeColor) {
  const dir = foe.x >= hoopa.x ? 1 : -1;
  const ally = summoned(b, hoopa, spec, foe);
  const gate = addRing(b, Math.min(b.bounds.maxX - 40, Math.max(b.bounds.minX + 40, hoopa.x + dir * RING_DISTANCE_PX)), hoopa.y + 6, ringSize(ally), null, angleTo(hoopa, foe));
  Object.assign(ally, { x: gate.x, y: gate.y, alpha: 0 });
  ally.face(angleTo(ally, foe));
  const summon = { kind: 'summon', label: ally.name, ally, done: false };
  hoopa.face?.(angleTo(hoopa, gate));
  hold(hoopa, RING_OPEN_TICKS + 6, 'Charge');
  const life = summonLife(b, hoopa, ally, spec, foe, gate, typeColor);
  const finish = () => { life.return(); ally.hidden = true; gate.gone = true; summon.done = true; return true; };
  // the legendary, drawn among the fighters wherever its moves take it
  b.visual({
    layer: 'depth', y: () => ally.y,
    update: () => {
      if (b.done || b.over) return finish();
      ally.update(); creditHoopa(b, ally, hoopa);
      return life.next().done ? finish() : false;
    },
    draw: ctx => { if (ally.alpha > 0 && !ally.hidden) { ally.drawShadow(ctx); ally.draw(ctx, b.scratch); } },
  });
  return summon;
}

/** A legendary's fighter on Hoopa's side, off the field (not one of b.fighters: its moves are run from here), weaker under Hoopa. */
function summoned(b, hoopa, spec, foe) {
  const f = new hoopa.constructor(b, spec, hoopa.side);
  Object.assign(f, { foe, hp: SUMMON_HP, maxHp: SUMMON_HP, hpShown: SUMMON_HP, hpChip: SUMMON_HP, think() {} });
  f.st.atk *= SUMMON_POWER; f.st.spa *= SUMMON_POWER;
  return f;
}

// Its life: out of the ring, up to SUMMON_MOVES moves sent through rings while its time lasts, then back into a ring
function* summonLife(b, hoopa, ally, spec, foe, gate, typeColor) {
  for (let i = 1; i <= RING_OPEN_TICKS; i++) { gate.open = i / RING_OPEN_TICKS; yield; }
  appear(b, ally, gate);
  const until = b.tick + SUMMON_STAY_TICKS;
  const target = () => canStrike(foe) && b.fighters.includes(foe) ? foe : (foe = b.fighters.find(x => x && x.side !== hoopa.side && canStrike(x)) || null);
  for (let moves = 0, wait = 12; ;) {
    gate.open = Math.max(0, gate.open - 1 / 12);   // (the ring it came through closes behind it)
    const t = target();
    if (!t || hoopa.fainted || !b.fighters.includes(hoopa) || moves >= SUMMON_MOVES || b.tick >= until) break;
    if (wait > 0) { wait--; ally.face(angleTo(ally, t)); yield; continue; }
    const move = readyMove(b, ally, t);
    if (!move) { wait = 10; continue; }
    yield* warpMove(b, hoopa, ally, spec, move, t, typeColor);
    moves++; wait = 40;
  }
  gate.gone = true;
  yield* leave(b, ally, target());
}

// The legendary steps out of the ring
function appear(b, ally, ring) {
  ally.alpha = 1; ally.appearT = 16;
  b.text?.(ring.x, ring.y - (ally.bodyH || 30) - 16, `${ally.name}!`, { kind: 'status', color: '#ffd86a', life: 60 });
  b.sfx?.('mega_xy_chime', .5, ring.x, .9);
}

// One of its moves, through Hoopa's rings: a ring opens before it and another behind the foe, and the move comes out of the second.
// A far one (a beam, a ball, a wave) goes in and out as energy, sent from its copy at the far ring that no one sees; a close one (a
// charge, a blow) it makes itself: it goes into the ring and comes out of the other (only Hoopa cannot pass through its rings)
function* warpMove(b, hoopa, ally, spec, move, foe, typeColor) {
  const close = move.cat === 'phys' && (move.range?.[1] ?? 999) <= 180;
  const d = angleTo(ally, foe), body = ally.bodyH || 30, rgb = rgbOf(typeColor(move.type) || '#ffffff');
  const head = ally.pt?.('head') ?? { x: ally.x + Math.cos(d) * ally.radius * .8, y: ally.y - body * .75 };
  const size = close ? ringSize(ally) : moveRingSize(move), lift = close ? null : Math.max(10, ally.y - head.y);
  const reach = close ? ally.radius + size * .6 : Math.abs(head.x - ally.x) + size + 6;
  const near = addRing(b, ally.x + Math.cos(d) * reach, ally.y + 3, size, lift, d);
  const back = foe.radius + size + 14, farAt = inBounds(b, foe.x + Math.cos(d) * back, foe.y + Math.sin(d) * back * .4);
  const far = addRing(b, farAt.x, farAt.y, size, lift, d);
  // its copy: at the far ring, facing back at the foe (a far move's: its mouth at the ring, as the legendary's head is from it)
  const copy = summoned(b, hoopa, spec, foe);
  copy.st = { ...ally.st };
  Object.assign(copy, { x: close ? far.x : far.x + (head.x - ally.x), y: far.y + 1, alpha: 0 });
  copy.face(d + Math.PI);
  const shown = b.visual({ layer: 'depth', y: () => copy.y, update: () => shown.over || b.done, draw: ctx => { if (copy.alpha > 0 && !copy.hidden) { copy.drawShadow(ctx); copy.draw(ctx, b.scratch); } } });
  try {
    b.sfx?.('og11ma_glint', .5, near.x, 1.4);
    for (let i = 1; i <= 8; i++) { near.open = far.open = i / 8; ally.face(d); yield; }
    if (close) for (let i = 1; i <= 8; i++) {   // (into the near ring, out of the far one)
      ally.alpha = 1 - i / 8; ally.sx = ally.sy = 1 - .5 * i / 8; copy.alpha = i / 8; yield;
    }
    else ally.play?.('Attack', { loop: true });
    ally.lastUsed[move.name] = copy.lastUsed[move.name] = b.tick;
    Object.assign(copy, { lastMove: move, actionIsMove: true, actionSerial: (copy.actionSerial || 0) + 1, action: b.pbRunMove(copy, move) });
    for (let i = 0; i < MAX_ATTACK_TICKS && copy.action; i++) {
      copy.update(); creditHoopa(b, copy, hoopa);
      if (!close) {
        const ball = b.threats.find(t => t.owner === copy && t.kind === 'proj' && Number.isFinite(t.obj?.r))?.obj;
        if (ball) near.size = far.size += (ballRingSize(ball.r) - far.size) * .25;   // (the rings fit the ball once it is out)
      }
      if (!close && i % 2 === 0) {   // (its energy pours into the near ring, and out of the far one)
        streak(b, ally.pt?.('head') ?? head, middleOf(near), rgb, 8, 3, near.size);
        streak(b, middleOf(far), { x: (far.x + foe.x) / 2, y: middleOf(far).y }, rgb, 6, 1, far.size);
      }
      yield;
    }
    if (copy.action) b.abort(copy);
    if (close) for (let i = 1; i <= 8; i++) {   // (back the way it came: into the far ring, out of the near one)
      copy.x += (far.x - copy.x) * .35; copy.y += (far.y + 1 - copy.y) * .35; copy.alpha = 1 - i / 8; ally.alpha = i / 8; ally.sx = ally.sy = .5 + .5 * i / 8; yield;
    }
    ally.play?.('Idle', { loop: true });
    for (let i = 1; i <= 8; i++) { near.open = far.open = 1 - i / 8; yield; }
  } finally {
    near.gone = far.gone = shown.over = true;
    ally.alpha = 1; ally.sx = ally.sy = 1;
  }
}

// It goes back: a ring opens behind it, it backs into it and the ring closes
function* leave(b, ally, foe) {
  const away = foe ? angleTo(foe, ally) : Math.PI - (ally.ang ?? 0);
  const exit = addRing(b, ally.x + Math.cos(away) * ally.radius * .5, ally.y - 1, ringSize(ally), null, away);
  b.sfx?.('og11ma_glint', .5, exit.x, 1.2);
  for (let i = 1; i <= 14; i++) { exit.open = i / 14; yield; }
  const from = ally.x;
  for (let i = 1; i <= 18; i++) {
    const k = i / 18;
    ally.x = from + (exit.x - from) * k; ally.alpha = 1 - k; ally.sx = ally.sy = 1 - .6 * k;
    yield;
  }
  ally.hidden = true;
  for (let i = 1; i <= 12; i++) { exit.open = 1 - i / 12; yield; }
  exit.gone = true;
}

// The attacking move that would hurt the foe most and has cooled down: power, type matchup, same-type bonus and attack over defense
function readyMove(b, ally, foe) {
  const score = m => m.power * b.typeEff(m.type, foe.types) * (ally.types.includes(m.type) ? 1.5 : 1)
    * (m.cat === 'phys' ? ally.st.atk / foe.st.def : ally.st.spa / foe.st.spd);
  const ready = m => !(ally.lastUsed[m.name] > b.tick - (m.cooldown || 0));
  return ally.moves.filter(m => m.power > 0 && m.run && (m.cat === 'phys' || m.cat === 'spec') && ready(m)).sort((x, y) => score(y) - score(x))[0] || null;
}

// The summon fights for Hoopa: a hit it lands, and the foe's anger, count as Hoopa's
function creditHoopa(b, ally, hoopa) {
  for (const f of b.fighters) {
    if (f?.lastHitBy === ally) f.lastHitBy = hoopa;
    if (f?.foe === ally) f.foe = hoopa;
  }
}

// ---------- redirect, rescue, banish ----------

// An attack flying at Hoopa goes into a ring before it and comes out of another at its user's back, onto its user (the damage of its
// move, from Hoopa); one that lands first, or a move cut short, is not caught
function* redirect(b, hoopa, threat, typeColor) {
  const foe = threat.owner, move = foe.lastMove, d = angleTo(hoopa, foe), body = hoopa.bodyH || 30;
  const ball = threat.kind === 'proj' ? threat.obj : null, beam = !ball && b.beams.find(bm => bm.owner === foe && bm.alive);
  const size = Number.isFinite(ball?.r) ? ballRingSize(ball.r) : moveRingSize(move), x = hoopa.x + Math.cos(d) * (hoopa.radius + size + 10);
  // (the ring floats where the attack flies: a ball's y is where it is drawn; a beam's, on its line at the ring)
  const flightY = ball ? ball.y : beam ? beam.y0 + Math.tan(beam.ang) * (x - beam.x0) : hoopa.y - body * .5;
  const near = addRing(b, x, hoopa.y + 3, size, Math.max(size * .6, hoopa.y + 3 - flightY), d);
  hold(hoopa, 70, 'Charge');
  let far = null;
  try {
    for (let i = 1; i <= 6; i++) { near.open = i / 6; yield; }
    let caught = threat.kind === 'beam';
    for (let i = 0; i < 45 && !caught && foe.action && canStrike(foe); i++) {
      const o = threat.obj, at = middleOf(near);
      if (Number.isFinite(o?.x) && Math.hypot(o.x - at.x, (o.y ?? at.y) - at.y) < size + (o.r ?? 8)) caught = true;
      else yield;
    }
    if (!caught || !canStrike(foe)) return;
    b.abort(foe);   // (its ball or beam is gone into the ring)
    b.sfx?.('og11ma_glint', .7, near.x, 1.6);
    const back = foe.radius + size + 14, farAt = inBounds(b, foe.x + Math.cos(d) * back, foe.y + Math.sin(d) * back * .4);
    far = addRing(b, farAt.x, farAt.y, size, (foe.bodyH || 30) * .5, d);
    for (let i = 1; i <= 8; i++) { far.open = i / 8; yield; }
    const rgb = rgbOf(typeColor(move.type) || '#ffffff'), from = middleOf(far), to = { x: foe.x, y: foe.y - (foe.bodyH || 30) * .5 };
    for (let i = 0; i < 6; i++) { streak(b, from, to, rgb, 6, 4, size); yield; }
    if (canStrike(foe)) b.hit(hoopa, foe, move, { frac: 1, kb: 4, kbAng: angleTo(far, foe), hitstop: 12, shake: .8, punch: .2 });
    for (let i = 1; i <= 10; i++) { near.open = far.open = 1 - i / 10; yield; }
  } finally {
    near.gone = true; if (far) far.gone = true;
  }
}

// An ally an attack is coming at drops through a ring at its feet (nothing can hit it meanwhile) and comes out of another behind Hoopa
function* rescue(b, hoopa, ally) {
  b.abort(ally); hold(ally, 50); hold(hoopa, 50, 'Charge');
  const size = ringSize(ally), under = addRing(b, ally.x, ally.y - 1, size, null, angleTo(ally, hoopa));
  let out = null;
  try {
    for (let i = 1; i <= 8; i++) { under.open = i / 8; yield; }
    ally.underground = true;
    for (let i = 1; i <= 10; i++) { ally.alpha = 1 - i / 10; ally.sx = ally.sy = 1 - .5 * i / 10; yield; }
    for (let i = 1; i <= 6; i++) { under.open = 1 - i / 6; yield; }
    const foe = b.fighters.find(x => x && x.side !== hoopa.side && canStrike(x)), away = foe ? angleTo(foe, hoopa) : 0;
    const at = inBounds(b, hoopa.x + Math.cos(away) * 70, hoopa.y + Math.sin(away) * 30);
    Object.assign(ally, at);
    out = addRing(b, at.x, at.y - 1, size, null, away);
    for (let i = 1; i <= 8; i++) { out.open = i / 8; yield; }
    ally.underground = false;
    for (let i = 1; i <= 10; i++) { ally.alpha = i / 10; ally.sx = ally.sy = .5 + .5 * i / 10; yield; }
    for (let i = 1; i <= 8; i++) { out.open = 1 - i / 8; yield; }
  } finally {
    under.gone = true; if (out) out.gone = true;
    ally.underground = false; ally.alpha = 1; ally.sx = ally.sy = 1;
  }
}

// A ring opens behind the foe and pulls it through: it is out of the battle for good, knocked out by Hoopa (no fall, it is gone)
function* banish(b, hoopa, foe) {
  b.abort(foe); hold(foe, 60); hold(hoopa, 60, 'Charge');
  foe.underground = true;   // (nothing can hit it as it goes)
  const d = angleTo(hoopa, foe), gate = addRing(b, foe.x + Math.cos(d) * foe.radius * .6, foe.y - 1, ringSize(foe) * 1.1, null, d);
  try {
    for (let i = 1; i <= 16; i++) { gate.open = i / 16; yield; }
    b.sfx?.('og11ma_glint', .8, gate.x, .5);
    const from = foe.x;
    for (let i = 1; i <= 24; i++) {
      const k = (i / 24) ** 2;
      foe.x = from + (gate.x - from) * k; foe.alpha = 1 - k; foe.sx = foe.sy = 1 - .7 * k;
      yield;
    }
    foe.hidden = true;
    for (let i = 1; i <= 12; i++) { gate.open = 1 - i / 12; yield; }
    b.text?.(gate.x, gate.y - (foe.bodyH || 30) - 16, `${foe.name} BỊ TRỤC XUẤT!`, { kind: 'status', color: '#ffd86a', life: 80 });
    foe.underground = false; foe.hp = foe.hpShown = 0;
    const quiet = b.quietText12;
    b.quietText12 = true;   // (the engine's own "FAINTED!" is not what happened)
    try { b.down(hoopa, foe); } finally { b.quietText12 = quiet; }
  } finally {
    gate.gone = true;
  }
}
