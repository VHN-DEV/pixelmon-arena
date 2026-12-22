// Smart defence: a Pokémon watches the move coming at it and dodges or guards, as a trained one does in the anime.
// The engine has both already (its AI sidesteps a move it sees coming, by its style's `dodge`; a guard takes 65% off a hit and
// is ready again 3 s later), but on their own its Pokémon answer about one move in four and seldom guard. For the bots, and for
// your Pokémon while it fights on Auto, this module:
//  - makes the quick ones dodge more: a style's dodge from the Pokémon's Speed;
//  - guards with sense as a move is about to land: more against what it cannot sidestep (a sure-hit move, a beam), a strong or
//    super-effective move, and when its HP is low; never against a move it is immune to.
// A bot's level (Dễ … Rất khó) sets how well it reads the fight; your Pokémon reads it as a 'Vừa' bot.
// Used by main.js: installDefense at the battle's start (its tick every frame).

/** How well a bot reads the fight, by its level (1 Dễ … 5 Rất khó); your Pokémon on Auto: 1. */
const SKILL_BY_LEVEL = [0.5, 0.75, 1, 1.2, 1.4];

/** The chance to guard a move about to land, before what the move is and how the Pokémon stands. */
const GUARD_CHANCE = 0.35;

/** The highest dodge and guard chances (the engine caps a dodge at 0.78). */
const MAX_DODGE = 0.75, MAX_GUARD = 0.9;

/** How near a melee attacker or a projectile is when its hit is about to land (the engine's own auto-guard reads the same). */
const MELEE_REACH = 36, PROJECTILE_REACH = 70;

/**
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installDefense(b) {
  // (each place in the battle with its fighter out, as the engine pairs them)
  const places = () => (b.rk.doubles ? b.rk.seats : b.rk.sides).map((side, i) => [side, b.fighters[i]]);
  const skillOf = side => (side.bot ? SKILL_BY_LEVEL[(side.level || 3) - 1] : 1) ?? 1;
  const rolled = new WeakMap();   // defender → (attacker → the attacker's move, by actionSerial, already answered)

  /** A style that dodges by the fighter's Speed: never below the style the engine gave it. */
  function sharpen(f, skill) {
    const style = f.style, dodge = Math.min(MAX_DODGE, (0.3 + (f.spec.base?.spe || 80) / 250) * skill);
    f.style = { ...style, dodge: Math.max(style.dodge || 0, dodge), sharpened: true };
  }

  /** Whether the attacker's move is about to land on the defender. */
  function landing(t, f) {
    if (Math.hypot(t.x - f.x, t.y - f.y) < (t.radius || 16) + (f.radius || 16) + MELEE_REACH) return true;
    if (b.threats.some(th => th.owner === t && th.target === f && Number.isFinite(th.obj?.x) && Math.hypot(th.obj.x - f.x, th.obj.y - f.y) < PROJECTILE_REACH)) return true;
    return b.beams.some(x => x.alive && x.owner === t);
  }

  /** The chance that the defender guards this move, or 0 when it would be a waste. */
  function guardChance(f, move, skill) {
    if (!move || move.cat === 'status') return 0;
    const eff = b.typeEff(move.type, f.types);
    if (eff === 0 || (move.type === 'ground' && f.spec.levitate)) return 0;   // (it cannot hurt: no need)
    let p = GUARD_CHANCE * skill;
    if (eff > 1) p *= 1.5;
    if ((move.power || 0) >= 100) p *= 1.3;
    if (move.sureHit) p *= 1.5;   // (it cannot be sidestepped)
    if (move.beam) p *= 1.2;
    if (f.hp / f.maxHp < 0.4) p *= 1.4;
    return Math.min(MAX_GUARD, p);
  }

  function tick() {
    if (b.phase !== 'fight' || b.over) return;
    for (const [side, f] of places()) {
      if (!side || !f || f.hidden || f.fainted || (side.manual && !side.bot)) continue;   // (your Pokémon on Manual: yours to steer)
      const skill = skillOf(side);
      if (f.style && !f.style.sharpened) sharpen(f, skill);
      if ((side.noAutoGuard && !side.bot) || b.tick < (side.guardReady || 0) || side.wantGuard != null) continue;
      if (f.action) continue;   // (its own move, or a dodge under way: a guard would cut it short)
      const seen = rolled.get(f) || rolled.set(f, new WeakMap()).get(f);
      for (const t of b.fighters) {
        if (!t || t.side === f.side || t.hidden || t.fainted || !t.action || !t.actionIsMove || seen.get(t) === t.actionSerial) continue;
        if (!landing(t, f)) continue;
        seen.set(t, t.actionSerial);   // (one look a move: not a fresh roll every tick)
        if (b.rng.chance(guardChance(f, t.lastMove, skill))) { side.wantGuard = b.tick; break; }
      }
    }
  }
  return { tick };
}
