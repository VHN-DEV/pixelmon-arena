// Weather in battle. The engine keeps it in b.rk.weather = { kind: 'sun' | 'rain' | 'sand' | 'hail', until, at } (ticks; Doubles
// use b.weather14), written by the weather moves (Rain Dance, Sunny Day, Sandstorm, Hail) and four abilities (Drought, Drizzle,
// Sand Stream, Snow Warning). It already boosts Fire / Water, speeds up Swift Swim and its kin, makes Rock types bulkier in sand and
// Ice types in hail, wears down the rest in sand and hail every 3 s, sharpens Thunder and Blizzard, and turns Weather Ball and Solar Beam.
// This module adds what a weather team needs on top, so a player can build around a weather:
//  - the setter abilities on the species the engine's own data leaves without (its legends, the Asterra / pmd species);
//  - the abilities it lacks: Primal weather (Desolate Land, Primordial Sea), Delta Stream, Air Lock, Orichalcum Pulse, Sand Spit;
//  - weather feeding moves' side effects: in rain an Ice move freezes more often, and for longer (WEATHER_SYNERGY, FREEZE_TICKS).
// A weather outlasts the Pokémon that called it: a rain setter can fall and leave the rain to the Ice type that comes in after it.
// Used by main.js: grantWeatherAbility on each fighter's spec before the fight, installWeather (wraps b.hit and b.freeze; its tick
// runs every frame, its status feeds the weather tag over the arena), weatherOf for Forecast and Ice Face.

/** How long a weather from an ability or a move lasts, in ticks (the engine's own: five turns of 3.6 s). */
const WEATHER_TICKS = 1080;

/** Orichalcum Pulse: Koraidon's Attack in sun, against its own. */
const ORICHALCUM_ATTACK = 4 / 3;

/**
 * Weather only its holder keeps up, while it is out, which no other weather replaces (the last of them to come out holds the sky).
 * kind: the weather it brings (Delta Stream: none, it blows the others away); fails: the type of move that fails under it.
 */
const STRONG_WEATHER = {
  'Desolate Land': { kind: 'sun', fails: 'water', start: 'THE SUNLIGHT TURNED EXTREMELY HARSH!', fail: 'THE WATER EVAPORATED!', color: '#ff9a40' },
  'Primordial Sea': { kind: 'rain', fails: 'fire', start: 'A HEAVY RAIN BEGAN TO FALL!', fail: 'THE FIRE FIZZLED OUT!', color: '#6aa8ff' },
  'Delta Stream': { kind: null, start: 'MYSTERIOUS STRONG WINDS PROTECT FLYING TYPES!', color: '#a8f0d8' },
};

/** Every weather ability a spec is given (the engine runs the first four itself; this module the rest). */
const WEATHER_ABILITIES = new Set(['Drought', 'Drizzle', 'Sand Stream', 'Snow Warning', 'Air Lock', 'Orichalcum Pulse', 'Sand Spit', ...Object.keys(STRONG_WEATHER)]);

/**
 * A weather's push on a move's side effect: once per move use that lands, one more roll for the status it brings.
 * By weather, then by the move's type.
 */
export const WEATHER_SYNERGY = {
  rain: { ice: { status: 'frz', chance: 0.2, text: 'THE RAIN FROZE ON IT!' }, electric: { status: 'par', chance: 0.1, text: 'THE RAIN CARRIED THE SHOCK!' } },
  hail: { ice: { status: 'frz', chance: 0.1, text: 'THE HAIL FROZE ON IT!' } },
  sun: { fire: { status: 'brn', chance: 0.1, text: 'THE SUN FED THE FLAMES!' } },
};

/** How long a freeze lasts in each weather, in ticks (the engine's own: 100): longer on a wet or icy field, shorter in the sun. */
export const FREEZE_TICKS = { rain: 160, hail: 140, sun: 50 };

/** The info panel's line for the abilities this module runs (the engine's four have the site's own). */
export const WEATHER_ABILITY_TEXT = {
  'Desolate Land': 'Turns the sunlight extremely harsh while it is out: Water moves fail, and no other weather can take over.',
  'Primordial Sea': 'Brings a heavy rain while it is out: Fire moves fail, and no other weather can take over.',
  'Delta Stream': 'Raises strong winds while it is out: Flying types lose their weaknesses, and any other weather is blown away.',
  'Air Lock': 'While it is out, weather has no effect.',
  'Orichalcum Pulse': 'Makes the sunlight harsh when it comes in; its Attack is a third higher in sun.',
  'Sand Spit': 'Whips up a sandstorm when it is hit.',
};

const WEATHER_TAG = {
  sun: { icon: '☀', label: 'Nắng gắt', strong: 'Nắng cực gắt', color: '#ffb050' },
  rain: { icon: '🌧', label: 'Mưa', strong: 'Mưa rất lớn', color: '#7ab8ff' },
  sand: { icon: '🌪', label: 'Bão cát', color: '#e0c080' },
  hail: { icon: '❄', label: 'Mưa đá', color: '#bfefff' },
  wind: { icon: '💨', label: 'Gió mạnh', color: '#a8f0d8' },
};
const WEATHER_HELP = {
  sun: 'Nắng gắt: chiêu Fire mạnh hơn 50%, chiêu Water yếu đi một nửa. Chiêu Fire có thêm 10% gây bỏng. Pokémon bị đóng băng tan nhanh. Solar Beam bắn ngay, Chlorophyll tăng tốc.',
  rain: 'Mưa: chiêu Water mạnh hơn 50%, chiêu Fire yếu đi một nửa. Chiêu Ice có thêm 20% đóng băng và băng giữ lâu hơn. Chiêu Electric có thêm 10% gây tê liệt. Thunder chắc trúng, Swift Swim tăng tốc.',
  sand: 'Bão cát: cứ 3 giây trừ 1/16 HP mọi Pokémon không phải hệ Rock / Ground / Steel. Hệ Rock chịu chiêu đặc biệt tốt hơn. Sand Rush tăng tốc, Sand Force tăng sức.',
  hail: 'Mưa đá: cứ 3 giây trừ 1/16 HP mọi Pokémon không phải hệ Ice. Hệ Ice chịu chiêu vật lý tốt hơn. Chiêu Ice có thêm 10% đóng băng và băng giữ lâu hơn. Blizzard chắc trúng, Slush Rush tăng tốc.',
  wind: 'Gió mạnh (Delta Stream): hệ Flying không còn điểm yếu, mọi thời tiết khác bị thổi tan khi nó còn trên sân.',
  strong: ' Thời tiết cực mạnh: chiêu {fails} thất bại hoàn toàn, không thời tiết nào thay được khi Pokémon gọi ra nó còn trên sân.',
  airLock: 'Air Lock: thời tiết mất mọi tác dụng khi Pokémon này còn trên sân.',
};

/**
 * The weather out, as the engine's own Weather Ball reads it.
 * @param {object} b the engine's battle
 * @returns {'sun'|'rain'|'sand'|'hail'|null}
 */
export function weatherOf(b) {
  return b.rk?.weather?.until > b.tick ? b.rk.weather.kind : b.weather14?.until > b.tick ? b.weather14.kind : null;
}

/**
 * Gives a fighter spec (and its Mega / Primal specs) the weather ability its species has, when the engine's data left it out.
 * The specs are the engine's cached ones, so this holds for every battle after.
 * @param {object} spec the fighter's spec (b.speciesTable entry)
 * @param {object} info the species' roster entry (ability, megaAbility, altMegaAbility)
 * @param {object} speciesTable b.speciesTable, to reach the Mega / Primal specs
 */
export function grantWeatherAbility(spec, info, speciesTable) {
  const give = (s, ability) => {
    if (!s || s.rkAbility || !WEATHER_ABILITIES.has(ability)) return;
    s.rkAbility = ability; s.abilityName = ability.toUpperCase();
  };
  give(spec, info?.ability);
  give(speciesTable[spec?.mega], info?.megaAbility);
  give(speciesTable[spec?.megaAlt], info?.altMegaAbility);
}

/**
 * Runs the weather this module adds in one battle: wraps b.hit (failing moves, Delta Stream, Orichalcum Pulse, Sand Spit, the
 * weather's extra side effects) and b.freeze (how long a freeze lasts).
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void, status: () => ({ kind: string, icon: string, label: string, seconds: ?number, color: string, help: string } | null) }}
 *   tick: once per engine tick, before it steps; status: the weather to show over the arena
 */
export function installWeather(b) {
  const abilityOf = f => f?.spec?.rkAbility;
  const onField = new Map();      // fighter out → its ability when last seen (a Mega or Primal change counts as coming out)
  const rolled = new WeakMap();   // attacker → the move use its weather roll was for
  const told = new WeakMap();     // attacker → the move use whose failing was told
  let sky = null;                 // the holder of the strong weather, if one is out
  let airLock = false;            // an Air Lock holder is out
  let heldOff = null;             // the weather Air Lock holds off: { kind, left }

  const strongWeather = () => (sky ? STRONG_WEATHER[abilityOf(sky)] : null);
  const windBlowing = () => !airLock && abilityOf(sky) === 'Delta Stream';
  const setWeather = kind => { b.rk.weather = { kind, until: b.tick + WEATHER_TICKS, at: b.tick }; };
  const announce = (f, ability, text, color) => {
    const y = f.y - (f.bodyH || 30) - 14;
    b.text?.(f.x, y - 18, `${ability.toUpperCase()}!`, { kind: 'status', color, life: 70 });
    b.text?.(f.x, y, text, { kind: 'status', color, life: 80 });
  };

  function comeOut(f) {
    const ability = abilityOf(f), strong = STRONG_WEATHER[ability];
    if (strong) { sky = f; announce(f, ability, strong.start, strong.color); return; }
    if (ability === 'Air Lock') announce(f, ability, 'THE EFFECTS OF WEATHER DISAPPEARED!', '#d8e8ff');
    if (ability === 'Orichalcum Pulse' && !strongWeather()) { setWeather('sun'); announce(f, ability, 'THE SUNLIGHT TURNED HARSH!', WEATHER_TAG.sun.color); }
  }

  // the strong weather stays as long as its holder: refreshed every tick, it lapses two ticks after it leaves
  function holdStrongWeather() {
    const strong = strongWeather();
    if (!strong || airLock) return;
    b.rk.weather = strong.kind ? { kind: strong.kind, until: b.tick + 2, at: b.rk.weather?.strong ? b.rk.weather.at : b.tick, strong: true } : null;
  }

  // Air Lock: the weather is put aside while it is out, and comes back with the time it had left
  // shortcut: Doubles' weather (b.weather14) is not held off, upgrade when Air Lock matters there
  function holdOffWeather() {
    const w = b.rk.weather;
    if (airLock) {
      if (w?.until > b.tick) { if (!w.strong) heldOff = { kind: w.kind, left: w.until - b.tick }; b.rk.weather = null; }
      return;
    }
    if (heldOff && !(w?.until > b.tick)) b.rk.weather = { kind: heldOff.kind, until: b.tick + heldOff.left, at: b.tick };
    heldOff = null;
  }

  // strong winds: streaks blowing across the arena, as the engine has no picture of them
  function drawWinds() {
    if (b.tick % 3 || !b.bounds) return;
    const { minX, maxX, minY, maxY } = b.bounds, y = minY + Math.random() * (maxY - minY);
    const life = Math.ceil((maxX - minX + 40) / 11);
    b.fx?.add({ x: minX - 20, y, vx: 9 + Math.random() * 4, vy: -.4, life, size: 2, size1: 1, stops: [[0, [200, 255, 235], 0], [.3, [200, 255, 235], .55], [1, [200, 255, 235], 0]], shape: 'streak', add: true, width: 2 });
  }

  function tick() {
    const fighters = b.fighters.filter(f => f && !f.hidden && !f.fainted);
    for (const f of fighters) if (onField.get(f) !== abilityOf(f)) { onField.set(f, abilityOf(f)); comeOut(f); }
    for (const f of [...onField.keys()]) if (!fighters.includes(f)) onField.delete(f);
    if (sky && (!onField.has(sky) || !STRONG_WEATHER[abilityOf(sky)])) sky = fighters.find(f => STRONG_WEATHER[abilityOf(f)]) || null;   // (another holder still out takes over)
    airLock = fighters.some(f => abilityOf(f) === 'Air Lock');
    holdStrongWeather();
    holdOffWeather();
    if (windBlowing()) drawWinds();
  }

  // a move's side effect, pushed by the weather: one roll per move use, only on a hit that landed
  function rollSynergy(attacker, target, move) {
    const kind = airLock ? null : weatherOf(b), boost = WEATHER_SYNERGY[kind]?.[move.type];
    if (!boost || target.fainted || target.hp <= 0 || (boost.status === 'frz' ? target.frozen > 0 || target.types.includes('ice') : target.status)) return;
    if (attacker?.action) { if (rolled.get(attacker) === attacker.action) return; rolled.set(attacker, attacker.action); }
    if (!(b.rng?.chance ? b.rng.chance(boost.chance) : Math.random() < boost.chance)) return;
    const landed = boost.status === 'frz' ? (b.freeze(target), target.frozen > 0) : b.applyStatus?.(b, target, boost.status);
    if (landed) b.text?.(target.x, target.y - (target.bodyH || 30) - 40, boost.text, { kind: 'status', color: WEATHER_TAG[kind].color, life: 70 });
  }

  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    if (!move || !target) return hit.call(b, attacker, target, move, opts);
    const strong = !airLock && strongWeather();
    if (strong?.fails === move.type && move.power > 0) {   // (the whole move fails; told once a move use)
      if (!attacker?.action || told.get(attacker) !== attacker.action) {
        if (attacker?.action) told.set(attacker, attacker.action);
        b.text?.(target.x, target.y - (target.bodyH || 30) - 20, strong.fail, { kind: 'status', color: strong.color, life: 60 });
      }
      return;
    }
    // damage scaled through the stats it is worked out from, put back right after
    const undo = [];
    const scale = (f, stat, k) => { f.st[stat] *= k; undo.push(() => { f.st[stat] /= k; }); };
    const flyingWeakness = windBlowing() && target.types.includes('flying') ? b.typeEff(move.type, ['flying']) : 1;
    if (flyingWeakness > 1) scale(target, move.cat === 'phys' ? 'def' : 'spd', flyingWeakness);   // (Delta Stream: the weakness is gone)
    if (!airLock && weatherOf(b) === 'sun' && move.cat === 'phys' && abilityOf(attacker) === 'Orichalcum Pulse') scale(attacker, 'atk', ORICHALCUM_ATTACK);
    const hp0 = target.hp;
    let result;
    try { result = hit.call(b, attacker, target, move, opts); } finally { undo.forEach(f => f()); }
    if (target.hp < hp0) {
      if (abilityOf(target) === 'Sand Spit' && !strongWeather() && weatherOf(b) !== 'sand') { setWeather('sand'); announce(target, 'Sand Spit', 'A SANDSTORM KICKED UP!', WEATHER_TAG.sand.color); }
      rollSynergy(attacker, target, move);
    }
    return result;
  };

  const freeze = b.freeze;
  b.freeze = f => {
    const wasFrozen = f.frozen > 0, ticks = !airLock && FREEZE_TICKS[weatherOf(b)];
    freeze.call(b, f);
    if (!wasFrozen && f.frozen > 0 && ticks) f.frozen = ticks;
  };

  function status() {
    if (windBlowing()) return { kind: 'wind', ...WEATHER_TAG.wind, seconds: null, help: WEATHER_HELP.wind };
    const kind = weatherOf(b);
    if (!kind || airLock) return airLock ? { kind: 'lock', icon: '🔒', label: 'Air Lock', seconds: null, color: '#d8e8ff', help: WEATHER_HELP.airLock } : null;
    const w = b.rk?.weather?.until > b.tick ? b.rk.weather : b.weather14, tag = WEATHER_TAG[kind] || { icon: '', label: kind, color: '#fff' };
    const strong = w?.strong && strongWeather();
    return {
      kind, icon: tag.icon, color: tag.color,
      label: strong ? tag.strong : tag.label,
      seconds: strong ? null : Math.max(0, Math.ceil((w.until - b.tick) / 60)),
      help: (WEATHER_HELP[kind] || '') + (strong ? WEATHER_HELP.strong.replace('{fails}', strong.fails === 'water' ? 'Water' : 'Fire') : ''),
    };
  }

  return { tick, status };
}
