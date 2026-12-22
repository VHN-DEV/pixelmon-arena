// Battle fields, as the anime's Pokémon League fields a roulette picks before a battle: water with a few islands, ice, lava, rock,
// grass. A field changes a battle as weather does: where each Pokémon can stand (water and lava hold back those that cannot swim,
// fly or walk on lava: they hop the gaps, wade the shallows, and swim back to the shore when knocked in), how hard moves hit, and
// moves change the field (Ice freezes water into floes, Fire melts ice and crust and burns grass, Water cools lava). Swimmers swim
// half under and dive to dodge; Suicune and its kind run on the water; Groudon boils away the water it steps on, its magma cooling into rock.
// The water answers all of it (field-liquid.js): splashes, waves, wakes; a heavy blow breaks through ice.
// The arenas painted as one picture (engine patch 41) are battle fields too: their floor is the picture itself, of grass, planks, ice or
// rock (arena-floor.js), which burns, breaks through to the water or the lava under it, and lights up.
// Used by main.js: installField once the battle is made on FIELD_ARENA or on one of those, its tick each engine tick, its status for the field tag.
// Hooks into the engine's own: b.terrain (each fighter each tick, after it moves), b.hit, b.frost / b.wet / b.fireAt / b.impactAt
// (where moves touch the ground), b.props.onFrost (slippery ground), b.sootoisle.isWater (the engine splashes on water instead of
// cracking it), a fighter's underground flag (every hit but Earthquake's misses it), the Silver Conference's rocks (the boulders).
import { ArenaAir, buildArenaGrid } from './arena-floor.js';
import { BREAK, GROUND, buildFieldGrid, isLiquid } from './field-grid.js';
import { canDive, canSwim, fliesOver, makesLand, runsOnWater, shunsWater, walksOnLava } from './field-fit.js';
import { FIELDS, FIELD_RULES as RULES } from './field-data.js';
import { FieldLiquid } from './field-liquid.js';
import { installFieldMarks } from './field-marks.js';
import { drawFieldMotion, paintField, paintOnPicture, pickSparkles } from './field-paint.js';
import { drawSwimming, loadSplashArt, sprayBehind } from './field-swim.js';

/** Higher than this, a Pokémon is off the ground (a hop, a jump) and may pass over anything, px. */
const AIRBORNE_Z = 2;
/** How high a Pokémon that crosses water in the air, but walks on land, glides over it (hover.js's floaters' height), px. */
const GLIDE_HEIGHT = 12;
/** The engine's own pull down on a jump (vz lost a tick). */
const ENGINE_GRAVITY = 0.3;
/** A hop lands this far past the edge of the far shore, px. */
const HOP_OVERSHOOT_PX = 8;
/** A Pokémon coming down from a leap over water or lava steers to ground this near, px. */
const LANDING_REACH_PX = 70;
/** How far a Pokémon in the water or lava looks for the shore, px. */
const SHORE_SEARCH_PX = 240;
/** A diver: this much of its body under the surface; one that is attacking rises to this much. */
const DIVE_DEPTH_OF_BODY = 1.8;
const ACTING_DEPTH_OF_BODY = 0.14;
/** A Pokémon this big (the engine's radius, px) makes a splash of size 1; heavier ones bigger, lighter ones smaller, within limits. */
const SPLASH_BODY_RADIUS = 15;
const splashOf = f => Math.min(1.5, Math.max(0.7, (f.radius || SPLASH_BODY_RADIUS) / SPLASH_BODY_RADIUS));
/** A flier lower than this over the water beats rings into it, this often: px, ticks. */
const DOWNWASH_HEIGHT = 60;
const DOWNWASH_EVERY_TICKS = 14;
/** A runner's steps on the water, this often, ticks; its spray is full at this speed, px a tick, and follows the speed this fast. */
const STEP_EVERY_TICKS = 6;
const FULL_SPRAY_SPEED = 1;
const SPRAY_EASE = 0.15;
/** How fast a swimmer's depth follows where it should be, a tick. */
const DEPTH_EASE = 0.2;
/** Only threats younger than this make a swimmer dive (the engine keeps old ones in its list), ticks. */
const FRESH_THREAT_TICKS = 30;
/** A flier plunging into the water to dive: how fast it comes down, px a tick, and how long it may take, ticks. */
const PLUNGE_SPEED = 3;
const PLUNGE_MAX_TICKS = 30;
/** Groudon boils the water round it this often, ticks. */
const LAND_MAKING_EVERY_TICKS = 3;
/** A boulder hit by a Pokémon thrown faster than this breaks. */
const BOULDER_BREAK_SPEED = 3;
const REPAINT_EVERY_TICKS = 4;
/** An explosion's radius over this is the splash's size on water or lava. */
const IMPACT_PER_SPLASH = 18;
/** Fire playing on water gives off a puff of steam this often, ticks. */
const STEAM_EVERY_TICKS = 5;
const SPARKLE_COUNT = 260;
/** A move that shocks many times (Thunderbolt) draws its arcs on the water this often at most, ticks. */
const SHOCK_GAP_TICKS = 12;
/** At most one sound of a kind this often, ticks. */
const SOUND_GAP_TICKS = 20;

const FLAME = [[0, [255, 244, 170], 1], [0.4, [255, 150, 40], 0.95], [1, [120, 40, 20], 0]];
const STEAM = [[0, [244, 244, 244], 0.55], [1, [214, 214, 214], 0]];
const ROCK_CHIPS = [[0, [204, 172, 130], 1], [1, [118, 94, 70], 0]];
const ICE_CHIPS = [[0, [255, 255, 255], 1], [1, [150, 215, 255], 0]];
const WOOD_CHIPS = [[0, [214, 172, 118], 1], [1, [112, 74, 48], 0]];
const BUBBLE = [[0, [255, 230, 140], 1], [1, [255, 110, 40], 0]];

/** Fire thaws ice over a smaller circle than it scorches (a Flamethrower cuts a channel, not a lake). */
const THAW_SHARE = 0.6;
/** What burns when Fire strikes it. */
const BURNS = new Set([GROUND.GRASS, GROUND.WOOD]);
/** A picture arena's floor breaks into holes of this size at least and at most, px, and not again for so many ticks; a move that breaks it
 *  as a crater does has at least this reach (landingRadius: power 85 and more), and opens a hole this share of it wide. */
const HOLE_PX = [15, 27];
const HOLE_GAP_TICKS = 150;
const STRONG_REACH_PX = 32;
const STRONG_HOLE_SHARE = 0.7;
/** A mark the engine stamps on an arena's ground reaches this far, px: a hole under it is painted again. */
const STAMP_REACH_PX = 52;
/** A move's reach on the floor where it lands, px, by its power. */
const landingRadius = move => Math.min(38, Math.max(18, 18 + (move.power || 40) / 6));
/** A share of a fighter's max HP, at least 1. */
const shareOf = (f, share) => Math.max(1, Math.round(f.maxHp * share));
const unionBox = (a, b) => (!a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/** How a fighter gets about, from its species and its own types (not the types a move gave it: Soak does not teach to swim) and the
 *  engine's flags. Read each time: a Mega or form change can change it. */
function traitsOf(f) {
  const types = f.spec?.types || f.types || [], mon = { types, dex: f.spec?.dex };
  return {
    swims: canSwim(mon), dives: canDive(mon), runs: runsOnWater(mon), shuns: shunsWater(mon), makesLand: makesLand(mon), onLava: walksOnLava(mon),
    skates: types.includes('ice'), flies: !!(f.flies || f.spec?.soar || f.spec?.hover || f.spec?.levitate || fliesOver(mon)),
  };
}

/** One that walks on land but crosses water in the air (Gengar, Hawlucha…) glides low over a field's water or lava instead of setting
 *  foot in it; one that swims (Gyarados) stays in the water. */
const shouldGlide = ({ flies, spec }) => !flies && !spec.soar && !spec.hover && fliesOver(spec) && !canSwim(spec);

class BattleField {
  constructor(b, kind, floor) {
    this.b = b;
    this.kind = kind;
    this.floor = floor;                // a picture arena's floor (arena-floor.js), none on the fields laid on FIELD_ARENA
    this.grid = floor ? buildArenaGrid(floor, this.arenaPicture()) : buildFieldGrid(kind, b.W, b.H, (Math.random() * 2 ** 31) >>> 0);
    this.holes = [];                   // broken in a picture arena's floor: { x, y, r, until } (until: a hole of lava has cooled)
    this.nextHoleAt = 0;
    this.states = new WeakMap();      // fighter → its state on the field (see stateOf)
    this.seenThreats = new WeakSet();  // the engine's threats, and the foes' moves (their action), a swimmer has answered
    this.fires = [];                   // grass fires: { x, y, r, until }
    this.sparkles = pickSparkles(this.grid, SPARKLE_COUNT, 7);
    this.hooked = new WeakSet();       // the fighters (and specs) given their hooks on the field
    this.dirty = null;                 // the floor's box to paint again
    this.paintedAt = 0;
    this.soundAt = {};
    this.setUpArena();
    this.hookMovement();
    this.hookHits();
    this.hookGround();
  }

  /** The arena under the field: the floor painted, the Silver Conference's rocks kept as boulders (rock) or cleared, the water's splashes. */
  setUpArena() {
    const { b } = this;
    if (b.silverconf && this.kind === 'rock') { this.boulders = b.silverconf.rocks; this.broken = new Set(); }
    this.placeBoulders();
    if (this.kind === 'water' || this.kind === 'ice') b.sootoisle ??= { isWater: (x, y) => this.grid.at(x, y) === GROUND.WATER };
    if (b.ground && !this.floor) paintField(b.ground, this.grid, this.kind);
    if (this.kind === 'water' || this.kind === 'ice' || this.kind === 'lava') {
      loadSplashArt();
      this.liquid = new FieldLiquid(b, this.grid, this.kind === 'lava' ? 'lava' : 'water', this.floor?.ground === GROUND.WOOD ? 'hole' : undefined);
      this.marks = installFieldMarks(b, this.grid, this.liquid, (x, y, radius) => this.breakFloor(x, y, radius));
    }
    if (this.floor) { this.air = new ArenaAir(b, this.floor); this.takeArena(); }
    b.visual?.({ layer: 'ground', owner: 'arena', draw: (context, frame) => {
      if (this.grid.gone) return;
      this.liquid?.draw(context, frame);
      drawFieldMotion(context, frame, this.grid, this.sparkles, this.fires);
      this.air?.draw(context, frame);
    } });
  }

  /** A picture arena's floor as the engine has painted it: the picture, before any move. */
  arenaPicture() {
    const { W, H, pa: { clean } } = this.b, pad = Math.round((clean.width - W) / 2);
    return clean.getContext('2d').getImageData(pad, pad, W, H);
  }

  /** Follows the picture arena the engine shows: a new one when the phone was turned, none while Giratina's world lies in its place. What
   *  moves have done to the floor is painted on it again. */
  takeArena() {
    const { b, grid } = this, arena = b.pa;
    if (!arena && !grid.gone) for (const f of b.fighters) if (f) { this.endDive(f, this.stateOf(f), false); this.states.delete(f); }
    grid.gone = !arena;
    if (!arena || arena === this.arena) return;
    this.arena = arena;
    const picture = this.arenaPicture(), { scar } = arena;
    this.sheet = { picture, painted: new Uint8Array(grid.cells.length) };
    this.air.layOut(picture);
    this.liquid?.layOut();
    this.marks?.layOut();
    this.dirty = { x0: 0, y0: 0, x1: grid.width, y1: grid.height };
    this.repaint();
    // (the engine's stamp where a blow lands: none on water or lava, and none left over a hole beside it)
    arena.scar = (x, y, ...rest) => {
      if (isLiquid(grid.at(x, y))) return;
      scar.call(arena, x, y, ...rest);
      if (this.liquid?.exists) this.markDirty({ x0: x - STAMP_REACH_PX, y0: y - STAMP_REACH_PX, x1: x + STAMP_REACH_PX, y1: y + STAMP_REACH_PX });
    };
  }

  placeBoulders() {
    const arena = this.b.silverconf;
    if (!arena) return;
    arena.rocks = this.boulders || [];
    if (this.boulders) arena.test = { heat: 0, steam: 0, broken: this.broken };   // (the arena draws a broken rock as rubble)
  }

  /**
   * The arena went to its other layout, the phone having been turned (engine patch 28-turn-arena): the floor goes with it, as the moves have left it.
   * @param {(spot: { x: number, y: number }) => { x: number, y: number }} turned where a place of the old arena is on the new one
   */
  turn(turned) {
    const { b, grid, kind } = this;
    for (const thing of [...this.fires, ...this.holes, ...this.boulders || []]) Object.assign(thing, turned(thing));
    this.placeBoulders();
    grid.turn(b.W, b.H);
    this.sparkles = pickSparkles(grid, SPARKLE_COUNT, 7);
    this.states = new WeakMap();   // (their moves were given up, and with them their dives and leaps)
    this.dirty = null;
    if (this.floor) return this.takeArena();
    if (b.ground) paintField(b.ground, grid, kind);
    this.liquid?.layOut();
    this.marks?.layOut();
  }

  /** A fighter's state: safe (its last spot it may stand on), depth and medium (how sunk it is drawn), bob (how high the waves lift it), onSurface (it stands on the water), spray (how strong a runner's spray is, 0..1), landing (where its leap comes down), dive, timers. */
  stateOf(f) {
    let state = this.states.get(f);
    if (!state) this.states.set(f, (state = { safe: null, depth: 0, medium: 'water', bob: 0, spray: 0, onSurface: false, landing: null, dive: null, plunge: null, action: null, actionAt: 0, floundering: false, wasAirborne: false }));
    return state;
  }

  /** Whether a fighter may stand on a spot of the floor: water only for swimmers, runners and waders in the shallows (none of those that shun it); lava only for those who walk on it. */
  mayStand(f, traits, kind, x, y) {
    if (kind === GROUND.WATER) return traits.swims || traits.runs || (!traits.shuns && this.grid.depthAt(x, y) <= f.bodyH * RULES.wadeDepthOfBody);
    if (kind === GROUND.LAVA) return traits.onLava;
    return true;
  }

  hookMovement() {
    const { b } = this, terrain = b.terrain;
    b.terrain = f => { terrain?.(f); this.keepOnField(f); };
    const onFrost = b.props?.onFrost?.bind(b.props);
    if (onFrost) b.props.onFrost = (x, y) => onFrost(x, y) || this.grid.at(x, y) === GROUND.ICE;   // (ice: knocked back, it slides on)
  }

  /** The engine's terrain hook, each fighter each tick after it has moved: keeps it where it may stand. */
  keepOnField(f) {
    if (!f || f.hidden || f.fainted || f.scripted) return;
    const traits = traitsOf(f), state = this.stateOf(f);
    if (f.underground && !state.dive) return;   // (the engine's own Dig or Dive: under the floor, it comes up where it will)
    if (this.boulders) this.pushOutOfBoulders(f);
    if (f.z > AIRBORNE_Z) { state.wasAirborne = true; if (!traits.flies) this.steerLanding(f, traits, state); return; }
    state.landing = null;
    if (traits.makesLand) this.makeLand(f, state);
    const kind = this.grid.at(f.x, f.y);
    if (this.mayStand(f, traits, kind, f.x, f.y)) return this.walkOn(f, traits, state, kind);
    if (traits.flies) return this.liftOff(f);
    const safe = state.safe, safeStill = safe && this.mayStand(f, traits, this.grid.at(safe.x, safe.y), safe.x, safe.y);
    const knocked = Math.hypot(f.kvx || 0, f.kvy || 0) > RULES.thrownSpeed;
    if (state.wasAirborne && !knocked && this.leapBack(f, traits, state)) return;
    const thrown = knocked || state.wasAirborne || state.floundering;
    state.wasAirborne = false;
    if (thrown || !safeStill) return this.flounder(f, traits, state, kind);
    if (!this.tryHop(f, traits, state)) { f.x = safe.x; f.y = safe.y; }
  }

  /** In the air: a leap comes down where it was aimed, or, when it would end in water or lava, on the nearest ground; a Pokémon knocked out of the air falls where it falls. */
  steerLanding(f, traits, state) {
    if (Math.hypot(f.kvx || 0, f.kvy || 0) > RULES.thrownSpeed) { state.landing = null; return; }
    if (!state.landing && (f.vz || 0) <= 0 && !this.mayStand(f, traits, this.grid.at(f.x, f.y), f.x, f.y))
      state.landing = this.grid.nearest(f.x, f.y, (kind, x, y) => this.mayStand(f, traits, kind, x, y), LANDING_REACH_PX);
    if (!state.landing) return;
    const speed = f.vz || 0, lands = f.z + speed <= AIRBORNE_Z;
    const ticksLeft = lands ? 1 : Math.max(1, (speed + Math.sqrt(speed * speed + 2 * ENGINE_GRAVITY * f.z)) / ENGINE_GRAVITY);
    f.x += (state.landing.x - f.x) / ticksLeft; f.y += (state.landing.y - f.y) / ticksLeft;
  }

  /** On ground it may stand on: remembered as safe; faster or slower by what the ground is to it. Coming down in water, a splash. */
  walkOn(f, traits, state, kind) {
    if (state.wasAirborne && kind === GROUND.WATER) this.liquid?.splash(f.x, f.y, splashOf(f) * (traits.runs ? 0.6 : 1));
    state.safe = { x: f.x, y: f.y };
    state.wasAirborne = false;
    state.floundering = false;
    state.shore = null;
    if (f.action) return;
    const inWater = kind === GROUND.WATER;
    const change = inWater && traits.runs ? RULES.runSpeedBonus
      : inWater && traits.dives ? RULES.swimSpeedBonus
      : inWater && traits.swims ? -RULES.paddleSlowdown
      : inWater ? -RULES.wadeSlowdown
      : kind === GROUND.ICE && traits.skates ? RULES.swimSpeedBonus : 0;
    if (change) { f.x += (f.mvx || 0) * change; f.y += (f.mvy || 0) * change; }
  }

  /** A flier that came down on water or lava (knocked out of the air) takes to the air again. */
  liftOff(f) {
    if (f.flies && !f.flying && !f.action) f.setFlying?.(true);
  }

  /**
   * A fighter's own hooks on the field, once each: drawn sunk when it swims; a flier does not set down where it cannot stand (the
   * engine's wish to land waits for land, except in a cut-in: a Mega Evolution lands it); one that swims too (Lugia) bursts out of
   * the water as it takes off; one that walks but can cross water in the air glides.
   */
  hookFighter(f) {
    if (f.spec && !this.hooked.has(f.spec) && this.liquid && shouldGlide(f)) f.spec.hover = GLIDE_HEIGHT;
    if (f.spec) this.hooked.add(f.spec);
    if (this.hooked.has(f)) return;
    this.hooked.add(f);
    if (this.liquid && f.spec && runsOnWater(f.spec)) sprayBehind(this.b, f, fighter => this.stateOf(fighter).spray);
    if (this.marks) drawSwimming(f, fighter => this.swimOf(fighter), this.marks.drawInLiquid);
    const setFlying = f.setFlying, field = this;
    if (typeof setFlying !== 'function') return;
    f.setFlying = function (on) {
      const kind = field.grid.at(this.x, this.y), traits = traitsOf(this);
      if (!on && this.flying && !field.b.cinematic && !field.mayStand(this, traits, kind, this.x, this.y)) return;
      if (on && !this.flying && this.z <= AIRBORNE_Z + 4) field.liquid?.splash(this.x, this.y, splashOf(this) * 1.3);
      return setFlying.call(this, on);
    };
  }

  /**
   * Walking into water or lava it cannot cross: a hop to the far side when it is within reach, as Pokémon leap from platform to
   * platform in the anime. The hop is the engine's own jump (vz); steerLanding brings it down just past the far edge.
   * @returns {boolean} it hopped
   */
  tryHop(f, traits, state) {
    const speed = Math.hypot(f.mvx || 0, f.mvy || 0);
    if (f.action || speed < 0.35 || this.b.tick < (state.hopReadyAt || 0)) return false;
    const dx = f.mvx / speed, dy = f.mvy / speed, { safe } = state;
    const gap = this.grid.reachAcross(safe.x, safe.y, dx, dy, RULES.hopRangePx, (kind, x, y) => this.mayStand(f, traits, kind, x, y));
    if (gap == null) return false;
    state.hopReadyAt = this.b.tick + RULES.hopCooldownTicks;
    f.x = safe.x; f.y = safe.y;
    f.vz = RULES.hopLiftSpeed;
    const past = { x: safe.x + dx * (gap + HOP_OVERSHOOT_PX), y: safe.y + dy * (gap + HOP_OVERSHOOT_PX) };
    state.landing = this.mayStand(f, traits, this.grid.at(past.x, past.y), past.x, past.y) ? past : { x: safe.x + dx * gap, y: safe.y + dy * gap };
    f.sx = 0.85; f.sy = 1.2;
    return true;
  }

  /**
   * Its own lunge at a foe came down in water or lava: it kicks off and leaps back to the nearest ground.
   * @returns {boolean} it leapt
   */
  leapBack(f, traits, state) {
    if (this.b.tick < (state.hopReadyAt || 0)) return false;
    const landing = this.grid.nearest(f.x, f.y, (kind, x, y) => this.mayStand(f, traits, kind, x, y), LANDING_REACH_PX);
    if (!landing) return false;
    state.hopReadyAt = this.b.tick + RULES.hopCooldownTicks;
    state.landing = landing;
    f.vz = RULES.hopLiftSpeed;
    f.z = AIRBORNE_Z + 1;
    this.liquid?.splash(f.x, f.y, splashOf(f) * 0.6);
    return true;
  }

  /** Knocked (or set down) where it cannot stand: it struggles to the nearest shore; lava burns it on the way. */
  flounder(f, traits, state, kind) {
    const medium = kind === GROUND.LAVA ? 'lava' : 'water';
    if (!state.floundering) { state.floundering = true; state.shore = null; this.fallIn(f, state, medium); }
    const accepts = (k, x, y) => this.mayStand(f, traits, k, x, y), shore = state.shore;
    if (!shore || !accepts(this.grid.at(shore.x, shore.y), shore.x, shore.y)) state.shore = this.grid.nearest(f.x, f.y, accepts, SHORE_SEARCH_PX);
    if (!state.shore) { if (state.safe) { f.x = state.safe.x; f.y = state.safe.y; } return; }
    const dx = state.shore.x - f.x, dy = state.shore.y - f.y, distance = Math.hypot(dx, dy) || 1;
    const step = Math.min(distance, RULES.flounderSpeedPx);
    f.x += (dx / distance) * step; f.y += (dy / distance) * step;
    f.mvx = (f.mvx || 0) * 0.5; f.mvy = (f.mvy || 0) * 0.5; f.kvx = (f.kvx || 0) * 0.6; f.kvy = (f.kvy || 0) * 0.6;
    if (this.b.tick % 5 === 0) this.liquid?.press(f.x + (Math.random() - 0.5) * f.radius, f.y, f.radius, 1.6);   // (its thrashing)
    if (medium === 'lava' && this.b.tick - state.lavaHurtAt >= RULES.lavaTickTicks) { state.lavaHurtAt = this.b.tick; this.b.chip?.(f, shareOf(f, RULES.lavaTickShare)); }
  }

  fallIn(f, state, medium) {
    const { b } = this, y = f.y - (f.bodyH || 30) - 14;
    this.liquid?.splash(f.x, f.y, splashOf(f));
    if (medium === 'water') {
      b.text?.(f.x, y, 'IT FELL INTO THE WATER!', { kind: 'status', color: '#8fd0ff', life: 60 });
      return;
    }
    b.chip?.(f, shareOf(f, RULES.lavaEntryShare));
    if (!f.status) b.applyStatus?.(b, f, 'brn');
    state.lavaHurtAt = b.tick;
    b.text?.(f.x, y, 'BURNED BY THE LAVA!', { kind: 'status', color: '#ff9a50', life: 70 });
  }

  /** Groudon: the water round its feet (and where it is stepping) boils away in clouds of steam, its magma cooling into rock. */
  makeLand(f, state) {
    if (this.b.tick < (state.landAt || 0)) return;
    state.landAt = this.b.tick + LAND_MAKING_EVERY_TICKS;
    const radius = f.radius * RULES.landMakerRadiusOfBody * (/PRIMAL/i.test(f.name || '') ? RULES.primalLandMakerScale : 1);
    const ahead = { x: f.x + (f.mvx || 0) * 8, y: f.y + (f.mvy || 0) * 8 };
    const box = unionBox(this.grid.change(f.x, f.y, radius, 'magma'), this.grid.change(ahead.x, ahead.y, radius, 'magma'));
    if (!box) return;
    this.markDirty(box);
    this.puff(ahead.x, ahead.y, radius, STEAM, 4);
    this.sound('steam', 'steam', 0.5, f.x);
  }

  /** Each tick, before the engine steps: swimming, diving, fires, the floor's effects on whoever stands on it, repainting. */
  tick() {
    if (this.floor) this.takeArena();
    if (this.grid.gone) return;
    this.air?.tick();
    for (const f of this.b.fighters) {
      if (!f) continue;
      this.hookFighter(f);
      const state = this.stateOf(f);
      if (f.hidden || f.fainted) { this.endDive(f, state, false); state.depth = 0; continue; }
      if (f.action !== state.action) { state.action = f.action; state.actionAt = this.b.tick; }
      const traits = traitsOf(f);
      this.updateDive(f, traits, state);
      this.updateDepth(f, traits, state);
      this.applyFloor(f, traits, state);
    }
    this.tickFires();
    this.tickHoles();
    this.tickLava();
    this.liquid?.tick();
    if (this.dirty && this.b.tick - this.paintedAt >= REPAINT_EVERY_TICKS) this.repaint();
  }

  /** The floor drawn again where it changed, and its water, marks and waves with it. */
  repaint() {
    if (this.floor) paintOnPicture([this.arena.ground, this.arena.clean], this.grid, this.kind, this.sheet, this.dirty);
    else paintField(this.b.ground, this.grid, this.kind, this.dirty);
    this.marks?.refresh(this.dirty);
    this.liquid?.refresh(this.dirty);
    this.dirty = null;
    this.paintedAt = this.b.tick;
  }

  /** How a fighter is drawn sunk, for drawSwimming. */
  swimOf(f) {
    const state = this.states.get(f);
    return state && (state.depth > 0.5 || state.onSurface) ? state : null;
  }

  /** How deep a fighter floats: swimmers half under, divers below, waders to the water's depth, those knocked in struggling; runners on top. */
  updateDepth(f, traits, state) {
    const kind = this.grid.at(f.x, f.y), onSurface = f.z <= AIRBORNE_Z;
    const inWater = onSurface && kind === GROUND.WATER, inLava = onSurface && kind === GROUND.LAVA && state.floundering;
    let target = 0;
    if (state.dive) target = f.bodyH * DIVE_DEPTH_OF_BODY;
    else if (inWater && !traits.runs && !(traits.flies && !traits.swims && !state.floundering))   // (a flier skims over it)
      target = traits.swims || state.floundering
        ? f.bodyH * (f.action ? ACTING_DEPTH_OF_BODY : traits.swims && !traits.dives ? RULES.paddleDepthOfBody : RULES.swimDepthOfBody)
        : Math.min(this.grid.depthAt(f.x, f.y), f.bodyH * RULES.wadeDepthOfBody);
    else if (inLava) target = f.bodyH * RULES.swimDepthOfBody;
    state.medium = inLava ? 'lava' : 'water';
    state.depth += (target - state.depth) * DEPTH_EASE;
    if (!target && state.depth < 0.5) state.depth = 0;
    state.bob = inWater && !state.dive && this.liquid ? this.liquid.liftAt(f.x, f.y, this.b.frame ?? this.b.tick) : 0;
    state.onSurface = inWater && traits.runs && state.depth <= 0.5;
    const spray = inWater && traits.runs ? Math.min(1, Math.hypot(f.mvx || 0, f.mvy || 0) / FULL_SPRAY_SPEED) : 0;
    state.spray += (spray - state.spray) * SPRAY_EASE;
    if (kind === GROUND.WATER) this.stirWater(f, traits, state, inWater);
  }

  /** The waves a Pokémon makes: a swimmer's wake, a runner's steps and spray, the beat of a low flier's wings. */
  stirWater(f, traits, state, inWater) {
    const { b, liquid } = this, speed = Math.hypot(f.mvx || 0, f.mvy || 0);
    if (!liquid) return;
    if (!inWater || (traits.flies && !traits.swims)) {
      if (f.flying && f.z < DOWNWASH_HEIGHT && b.tick % DOWNWASH_EVERY_TICKS === 0) liquid.press(f.x, f.y, f.radius * 1.6, 1.6 * (1 - f.z / DOWNWASH_HEIGHT));
      return;
    }
    if (traits.runs) {
      if (speed > 0.4 && b.tick % STEP_EVERY_TICKS === 0) liquid.press(f.x, f.y, f.radius * 0.6, 1.6);
      return;
    }
    if (speed > 0.3 && b.tick % 2 === 0) liquid.press(f.x, f.y, f.radius * (state.dive ? 1.3 : 0.9), Math.min(1.6, speed * (state.dive ? 0.3 : 0.7)));
  }

  /** A swimmer in deep water dives under an attack coming at it and comes up when it is over, or in the shallows; now and then it
   *  dives with no attack coming, swims along under the water, and comes up after a while or to use a move. One in the air that
   *  swims too (Lugia) plunges from there, and bursts out of the water back into the air. */
  updateDive(f, traits, state) {
    const { b } = this, overWater = this.grid.at(f.x, f.y) === GROUND.WATER, inWater = f.z <= AIRBORNE_Z && overWater, depth = this.grid.depthAt(f.x, f.y);
    if (state.dive) {
      const { owner, ownerAction, minUntil } = state.dive, attackOver = owner && b.tick >= minUntil && owner.action !== ownerAction;
      const tooShallow = depth < RULES.diveMinDepthPx / 2;
      if (b.tick >= state.dive.until || attackOver || tooShallow || f.action || !inWater || f.frozen > 0) this.endDive(f, state, true);
      else if (b.tick % 9 === 0) this.liquid?.press(f.x + (Math.random() - 0.5) * f.radius, f.y + (Math.random() - 0.5) * 6, 5, -0.9);   // (its bubbles)
      return;
    }
    if (state.plunge) return this.plungeOn(f, state, inWater, overWater);
    if (!traits.dives || traits.runs || !overWater || depth < RULES.diveMinDepthPx || f.action || f.frozen > 0 || b.tick < (state.diveReadyAt || 0)) return;
    if (!inWater && !f.flying) return;
    const attacker = this.attackerOf(f);
    if (!attacker && Math.random() >= RULES.roamDiveChance) return;   // (now and then it dives of its own accord)
    if (inWater) return this.startDive(f, state, attacker, false);
    state.plunge = { attacker, until: b.tick + PLUNGE_MAX_TICKS };
    f.setFlying?.(false);
  }

  /** Falling out of the air into the water, to dive there; given up when it takes too long, or land or a move comes first. */
  plungeOn(f, state, inWater, overWater) {
    const { attacker, until } = state.plunge;
    if (f.action || !overWater || this.b.tick > until) { state.plunge = null; return; }
    if (!inWater) { f.z = Math.max(0, f.z - PLUNGE_SPEED); return; }
    state.plunge = null;
    this.startDive(f, state, attacker, true);
  }

  /** attacker: whose attack it dives under; none when it dives of its own accord. */
  startDive(f, state, attacker, fromAir) {
    const { b } = this, longest = attacker ? RULES.diveMaxTicks : RULES.roamDiveTicks;
    state.dive = { owner: attacker, ownerAction: attacker?.action, minUntil: b.tick + RULES.diveMinTicks, until: b.tick + longest, fromAir };
    f.underground = true;
    f.ghost = true;
    this.liquid?.splash(f.x, f.y, splashOf(f) * (fromAir ? 1.3 : 0.8));
    if (attacker) b.text?.(f.x, f.y - (f.bodyH || 30) * 0.5 - 20, 'DIVE!', { kind: 'status', color: '#8fd0ff', life: 45 });
  }

  /** The foe whose attack is coming at a fighter, each attack once: from the engine's threats, or a foe that has just begun one at it. */
  attackerOf(f) {
    const { b } = this;
    const threat = (b.threats || []).find(t => t.target === f && t.owner && t.owner !== f && !this.seenThreats.has(t) && b.tick >= t.t0 && b.tick - t.t0 < FRESH_THREAT_TICKS);
    if (threat) { this.seenThreats.add(threat); return threat.owner; }
    const foe = b.fighters.find(other => other && other.side !== f.side && other.action && other.lastMove?.power > 0 && !this.seenThreats.has(other.action) &&
      b.tick - this.stateOf(other).actionAt < FRESH_THREAT_TICKS && (!b.doubles || (other.foe ?? other.opp) === f));
    if (foe) this.seenThreats.add(foe.action);
    return foe;
  }

  /** Back up from a dive: bursting out of the water in a column of spray, or quietly when it left the field. */
  endDive(f, state, burst) {
    if (!state.dive) return;
    const { fromAir } = state.dive;
    state.dive = null;
    state.diveReadyAt = this.b.tick + RULES.diveCooldownTicks;
    f.underground = false;
    f.ghost = false;
    if (!burst) return;
    this.liquid?.splash(f.x, f.y, splashOf(f) * 1.5);
    this.b.shakeAdd?.(0.15);
    if (fromAir && !f.action) f.setFlying?.(true);
  }

  /** What the floor does to whoever stands on it: grass heals Grass types, grass fires burn. */
  applyFloor(f, traits, state) {
    const { b } = this, grounded = f.z <= AIRBORNE_Z && !traits.flies, kind = this.grid.at(f.x, f.y);
    if (this.kind === 'grass' && grounded && kind === GROUND.GRASS && f.types?.includes('grass') && f.hp < f.maxHp && b.tick % RULES.grassHealTicks === 0) {
      const heal = Math.min(f.maxHp - f.hp, shareOf(f, RULES.grassHealShare));
      f.hp += heal;
      f.hpChip = Math.max(f.hpChip ?? f.hp, f.hp);
      b.text?.(f.x, f.y - 30, '+' + heal, { kind: 'dmg', life: 40, color: '#7aff8a' });
    }
    if (!grounded || traits.onLava || b.tick - (state.fireHurtAt ?? -1e9) < RULES.fireHurtTicks) return;
    if (!this.fires.some(fire => Math.hypot(f.x - fire.x, f.y - fire.y) < fire.r)) return;
    state.fireHurtAt = b.tick;
    b.chip?.(f, shareOf(f, RULES.fireHurtShare));
    if (!f.status && (b.rng?.chance ? b.rng.chance(RULES.fireBurnChance) : Math.random() < RULES.fireBurnChance)) b.applyStatus?.(b, f, 'brn');
  }

  hookHits() {
    const { b } = this, hit = b.hit;
    b.hit = (attacker, target, move, opts) => {
      if (!move || !target) return hit.call(b, attacker, target, move, opts);
      if (this.boulders && this.blocksShot(attacker, target, move, opts)) return;
      const factor = this.damageFactor(attacker, target, move), hpBefore = target.hp;
      const result = hit.call(b, attacker, target, move, factor === 1 ? opts : { ...opts, mul14: (opts?.mul14 ?? 1) * factor });
      if (!opts?.dry14 && target.hp < hpBefore) {
        this.touchGround(target.x, target.y, landingRadius(move), move.type);
        this.air?.answer(move.type);
        if (target.z <= AIRBORNE_Z) this.stirByHit(target, move);
      }
      return result;
    };
  }

  /** A blow on a Pokémon in the water: the water round it heaves, harder the stronger the move; electricity runs out over it. */
  stirByHit(target, move) {
    this.liquid?.press(target.x, target.y, target.radius * 1.4, Math.min(4, (move.power || 20) / 28));
    if (move.type === 'electric' && this.b.tick - (this.shockedAt ?? -1e9) > SHOCK_GAP_TICKS) { this.shockedAt = this.b.tick; this.liquid?.shock(target.x, target.y); }
  }

  /** How the field changes a move's damage. */
  damageFactor(attacker, target, move) {
    const inWater = target.z <= AIRBORNE_Z && this.grid.at(target.x, target.y) === GROUND.WATER;
    let factor = 1;
    if (inWater && move.type === 'electric') factor *= RULES.waterShockBoost;
    if (inWater && move.type === 'fire') factor *= RULES.waterFireDamping;
    if (this.kind === 'lava' && move.type === 'fire') factor *= RULES.lavaFireBoost;
    if (this.kind === 'grass' && move.type === 'grass' && attacker?.types?.includes('grass') && this.grid.at(attacker.x, attacker.y) === GROUND.GRASS) factor *= RULES.grassBoost;
    if (this.kind === 'rock' && (target.types?.includes('rock') || target.types?.includes('ground'))) factor *= RULES.rockBulk;
    return factor;
  }

  /** The engine's own calls where moves touch the ground: Ice leaves frost, Water puddles, Fire scorch marks; explosions. */
  hookGround() {
    const { b } = this;
    const after = (name, then) => {
      const original = b[name];
      if (typeof original === 'function') b[name] = (x, y, r, ...rest) => { const out = original.call(b, x, y, r, ...rest); then(x, y, r || 0); return out; };
    };
    const wet = b.wet;
    if (typeof wet === 'function') b.wet = (x, y, ...rest) => (isLiquid(this.grid.at(x, y)) ? undefined : wet.call(b, x, y, ...rest));   // (no puddle on a lake)
    after('frost', (x, y, r) => this.touchGround(x, y, Math.max(12, r * 1.6), 'ice'));
    after('wet', (x, y, r) => this.touchGround(x, y, Math.max(12, r * 1.6), 'water'));
    after('fireAt', (x, y, r) => this.touchGround(x, y, Math.max(10, r), 'fire'));
    if (this.boulders) after('impactAt', (x, y, r) => r >= RULES.boulderSmashImpactPx && this.smashBouldersNear(x, y, r));
    if (this.liquid) after('impactAt', (x, y, r) => this.liquid.isAt(x, y) && this.liquid.splash(x, y, Math.min(2, r / IMPACT_PER_SPLASH)));
  }

  /** A move of a type landing on the floor: Ice freezes water, Fire melts ice and crust and lights grass, Water cools lava and puts fires out; Fighting, Ground and Rock break boulders. */
  touchGround(x, y, radius, type) {
    if (type === 'ice' || type === 'fire' || type === 'water') {
      const box = type === 'fire' && this.kind !== 'lava' ? this.grid.change(x, y, radius * THAW_SHARE, 'thaw') : this.grid.change(x, y, radius, type);
      if (box) { this.markDirty(box); this.changeEffects(x, y, radius, type); }
      else if (type === 'fire' && this.grid.at(x, y) === GROUND.WATER && this.b.tick % STEAM_EVERY_TICKS === 0) this.puff(x, y, radius * 0.6, STEAM, 3);   // (fire on water hisses)
    }
    if (type === 'fire') this.ignite(x, y, radius);
    if (type === 'water') this.douse(x, y, radius);
    if (radius >= STRONG_REACH_PX && this.floor?.erupts?.includes(type)) this.breakFloor(x, y, radius * STRONG_HOLE_SHARE);
    if (this.boulders && (type === 'fighting' || type === 'ground' || type === 'rock')) this.smashBouldersNear(x, y, radius * 0.6);
  }

  /** A heavy blow goes through ice: a hole with water in it, the broken ice thrown up. So it does through a picture arena's planks, and
   *  through its rock to the lava; that floor holds once it has its share of holes. */
  breakFloor(x, y, radius) {
    const { b, floor } = this, ground = this.grid.at(x, y), how = ground === GROUND.ICE ? BREAK.ICE : floor?.breaks?.[ground];
    if (!how) return;
    if (how !== BREAK.ICE) {
      if (this.holes.length >= floor.holes || b.tick < this.nextHoleAt) return;
      radius = Math.min(HOLE_PX[1], Math.max(HOLE_PX[0], radius));
    }
    const box = this.grid.change(x, y, radius, how);
    if (!box) return;
    if (how !== BREAK.ICE) {
      this.nextHoleAt = b.tick + HOLE_GAP_TICKS;
      this.holes.push({ x, y, r: radius, until: floor.closesAfter ? b.tick + floor.closesAfter : Infinity });
    }
    this.markDirty(box);
    this.repaint();
    this.liquid.splash(x, y, Math.min(1.6, radius / IMPACT_PER_SPLASH));
    const [chips, shape, sound] = how === BREAK.PLANKS ? [WOOD_CHIPS, 'shard', 'rock'] : how === BREAK.ROCK ? [ROCK_CHIPS, 'px', 'rock'] : [ICE_CHIPS, 'shard', 'freeze'];
    this.burst(x, y, chips, 14, shape);
    this.sound('ice', sound, 0.6, x);
  }

  /** The lava that came up through a picture arena's rock cools over after a while, or at once under Water or Ice. */
  tickHoles() {
    for (const hole of this.holes.filter(({ until }) => this.b.tick >= until)) {
      this.holes.splice(this.holes.indexOf(hole), 1);
      const box = this.grid.change(hole.x, hole.y, hole.r * 1.5, 'water');
      if (!box) continue;
      this.markDirty(box);
      this.puff(hole.x, hole.y, hole.r, STEAM, 6);
    }
  }

  changeEffects(x, y, radius, type) {
    if (type === 'ice' && this.kind !== 'lava') {
      this.puff(x, y, radius, ICE_CHIPS, 6, 'shard');
      this.sound('ice', 'freeze', 0.5, x);
      return;
    }
    this.puff(x, y, radius, STEAM, 6);
    this.sound('steam', this.kind === 'lava' && type !== 'fire' ? 'lm17_sizzle' : 'steam', 0.5, x);
  }

  /** Fire on grass (or a deck's planks): a blaze that burns for a while, then leaves scorched earth. */
  ignite(x, y, radius) {
    if (!BURNS.has(this.grid.at(x, y))) return;
    const near = this.fires.find(fire => Math.hypot(x - fire.x, y - fire.y) < fire.r);
    if (near) { near.until = this.b.tick + RULES.fireBurnTicks; return; }
    this.fires.push({ x, y, r: radius * 1.1, until: this.b.tick + RULES.fireBurnTicks });
    this.sound('fire', 'flame_start', 0.5, x);
  }

  douse(x, y, radius) {
    for (const fire of this.fires.filter(fire => Math.hypot(x - fire.x, y - fire.y) < radius + fire.r)) {
      this.burnOut(fire);
      this.puff(fire.x, fire.y, fire.r, STEAM, 6);
    }
  }

  burnOut(fire) {
    this.fires.splice(this.fires.indexOf(fire), 1);
    for (const ground of BURNS) this.grid.replaceIn(fire.x, fire.y, fire.r, ground, GROUND.SCORCHED);
    this.markDirty({ x0: fire.x - fire.r, y0: fire.y - fire.r, x1: fire.x + fire.r, y1: fire.y + fire.r });
  }

  tickFires() {
    for (const fire of [...this.fires]) {
      if (this.b.tick >= fire.until) { this.burnOut(fire); continue; }
      for (let i = 0; i < 2; i++) {
        const angle = Math.random() * Math.PI * 2, reach = Math.sqrt(Math.random()) * fire.r;
        this.b.fx?.add({ x: fire.x + Math.cos(angle) * reach, y: fire.y + Math.sin(angle) * reach * 0.8, z: 0, vx: (Math.random() - 0.5) * 0.3, vy: -0.1,
          vz: 0.6 + Math.random() * 1.2, life: 16 + Math.floor(Math.random() * 14), size: 2 + Math.random() * 1.5, size1: 0.4, stops: FLAME, shape: 'px', add: true });
      }
    }
  }

  /** Lava bubbles now and then, popping on its surface. */
  tickLava() {
    if (this.kind !== 'lava' || this.b.tick % 6) return;
    const spot = this.sparkles[Math.floor(Math.random() * this.sparkles.length)];
    if (!spot || this.grid.at(spot.x, spot.y) !== GROUND.LAVA) return;
    this.b.fx?.add({ x: spot.x, y: spot.y, life: 18, size: 2, size1: 7, stops: BUBBLE, shape: 'ring', layer: 'ground', width: 1, add: true });
    for (let i = 0; i < 3; i++)
      this.b.fx?.add({ x: spot.x, y: spot.y, z: 1, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.4, vz: 1 + Math.random() * 1.5, grav: 0.12,
        life: 18, size: 1.5, stops: BUBBLE, shape: 'px', add: true });
  }

  /** Rock field: a boulder stands in the way of whoever walks into it; a Pokémon thrown into it hard breaks it. */
  pushOutOfBoulders(f) {
    if (f.z > 10) return;
    this.boulders.forEach((rock, index) => {
      if (this.broken.has(index)) return;
      const reach = rock.r * 0.9 + f.radius * 0.3, dx = f.x - rock.x, dy = (f.y - rock.y) * 2;   // (its foot is an ellipse half as deep as wide)
      const distance = Math.hypot(dx, dy) / reach;
      if (distance >= 1 || distance < 0.01) return;
      if (Math.hypot(f.kvx || 0, f.kvy || 0) > BOULDER_BREAK_SPEED) { this.smashBoulder(index); f.kvx *= 0.5; f.kvy *= 0.5; return; }
      f.x = rock.x + dx / distance; f.y = rock.y + dy / 2 / distance;
    });
  }

  /** Rock field: a boulder between a ranged move's user and its target takes the hit and breaks (melee moves go round it). */
  blocksShot(attacker, target, move, opts) {
    if (!attacker || attacker.melee || opts?.dry14 || !(move.power > 0) || (attacker.z > 20 && target.z > 20)) return false;
    const ax = attacker.x, ay = attacker.y, dx = target.x - ax, dy = target.y - ay, length2 = dx * dx + dy * dy || 1;
    const index = this.boulders.findIndex((rock, i) => {
      if (this.broken.has(i)) return false;
      const along = ((rock.x - ax) * dx + (rock.y - ay) * dy) / length2;
      return along > 0.12 && along < 0.88 && Math.hypot(ax + dx * along - rock.x, ay + dy * along - rock.y) < rock.r * 0.8;
    });
    if (index < 0) return false;
    this.smashBoulder(index);
    const rock = this.boulders[index];
    this.b.text?.(rock.x, rock.y - rock.r - 24, 'THE ROCK TOOK THE HIT!', { kind: 'status', color: '#e8c890', life: 60 });
    return true;
  }

  smashBouldersNear(x, y, radius) {
    this.boulders.forEach((rock, index) => { if (!this.broken.has(index) && Math.hypot(x - rock.x, y - rock.y) < radius + rock.r * 0.6) this.smashBoulder(index); });
  }

  smashBoulder(index) {
    const rock = this.boulders[index];
    this.broken.add(index);
    this.burst(rock.x, rock.y - rock.r * 0.4, ROCK_CHIPS, 18, 'px');
    this.b.sfx?.('rock', 0.8, rock.x);
    this.b.shakeAdd?.(0.3);
  }

  /** Chips flying out of something broken, bouncing where they land. */
  burst(x, y, stops, count, shape) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, speed = 1 + Math.random() * 2.6;
      this.b.fx?.add({ x, y, z: 6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: 1.5 + Math.random() * 3,
        grav: 0.22, bounce: 0.3, life: 40 + Math.floor(Math.random() * 40), size: 2 + Math.random() * 2, stops, shape, rot: angle, vrot: 0.2, add: false });
    }
  }

  /** A few particles rising in a circle: steam, ice chips. */
  puff(x, y, radius, stops, count, shape = 'pxpuff') {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, reach = Math.random() * radius;
      this.b.fx?.add({ x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach * 0.6, vx: (Math.random() - 0.5) * 0.4, vy: -0.3 - Math.random() * 0.5,
        life: 30 + Math.floor(Math.random() * 20), size: 3, size1: shape === 'pxpuff' ? 11 : 0.5, stops, shape, add: false });
    }
  }

  sound(group, name, volume, x) {
    if (this.b.tick - (this.soundAt[group] ?? -1e9) < SOUND_GAP_TICKS) return;
    this.soundAt[group] = this.b.tick;
    this.b.sfx?.(name, volume, x);
  }

  markDirty(box) {
    this.dirty = unionBox(this.dirty, box);
  }

  status() {
    if (this.grid.gone) return null;
    if (this.floor) return { kind: this.kind, icon: this.floor.icon, label: this.floor.label, seconds: null, color: this.floor.color, help: this.floor.help };
    const field = FIELDS[this.kind];
    return { kind: this.kind, icon: field.icon, label: field.name, seconds: null, color: field.color, help: field.help };
  }
}

/**
 * Lays a field over a battle and runs its rules.
 * @param {object} b the engine's battle, made on FIELD_ARENA, or on the floor's arena
 * @param {'water'|'ice'|'lava'|'rock'|'grass'|'stone'} kind
 * @param {import('./arena-floor.js').ArenaFloor} [floor] a picture arena's own floor
 * @returns {{ tick: () => void, turn: (turned: (spot: { x: number, y: number }) => { x: number, y: number }) => void,
 *   status: () => ({ kind: string, icon: string, label: string, seconds: null, color: string, help: string }) }}
 *   tick: once per engine tick, before it steps; turn: the arena has just turned; status: the field for the tag over the arena
 */
export function installField(b, kind, floor) {
  const field = new BattleField(b, kind, floor);
  return { tick: () => field.tick(), turn: turned => field.turn(turned), status: () => field.status() };
}
