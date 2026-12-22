// Dancer (Oricorio): when another Pokémon out begins a dance move, Oricorio dances it too, at once, as in the games - its own copy, at its
// own foe. A dance Oricorio copies does not set off another Oricorio's (no endless dance-off).
// Used by main.js: installDancer at the battle's start, its tick every frame.

const ORICORIO_DEX = /^0741/;
/** The dance moves the engine has (the games' dance-flagged moves). */
const DANCE_MOVES = new Set(['Dragon Dance', 'Petal Dance', 'Swords Dance', 'Fiery Dance', 'Quiver Dance', 'Feather Dance']);
/** How long a copy may wait for Oricorio to be free, in ticks (it may be mid-move when the dance begins). */
const WAIT_TICKS = 90;

/**
 * Runs Dancer in one battle.
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installDancer(b) {
  const seen = new WeakMap();    // fighter → Map(dance move → the tick it last began)
  const waiting = new Map();     // Oricorio → { move, until }
  const copies = new WeakMap();  // Oricorio → the tick its copy began (not a dance for others to copy)

  function tick() {
    const out = b.fighters.filter(f => f && !f.hidden && !f.fainted);
    for (const d of out) {
      const marks = seen.get(d) || new Map();
      seen.set(d, marks);
      for (const name of Object.keys(d.lastUsed || {})) {   // (every move it began, its own four or not)
        if (!DANCE_MOVES.has(name)) continue;
        const at = d.lastUsed[name] <= b.tick ? d.lastUsed[name] : -1, before = marks.get(name);
        marks.set(name, at);
        const move = d.moves?.find(m => m.name === name) || (d.lastMove?.name === name ? d.lastMove : null);
        if (before === undefined && at < b.tick - 1) continue;   // (first look: an old dance is not a new one)
        if (!move?.run || at < 0 || at === before || copies.get(d) === at) continue;
        for (const o of out) if (o !== d && ORICORIO_DEX.test(o.spec?.dex || '')) waiting.set(o, { move, until: b.tick + WAIT_TICKS });
      }
    }
    for (const [o, w] of waiting) {
      if (b.tick > w.until || o.fainted || o.hidden || !b.fighters.includes(o)) { waiting.delete(o); continue; }
      if (o.action || o.frozen > 0 || o.stagger > 0) continue;
      waiting.delete(o);
      dance(o, w.move);
    }
  }

  function dance(o, move) {
    const foe = o.opp || b.fighters.find(f => f && f.side !== o.side && !f.fainted && !f.hidden);
    if (foe) o.face?.(Math.atan2(foe.y - o.y, foe.x - o.x));
    o.lastUsed[move.name] = b.tick; o.lastMove = move; o.actionIsMove = true;
    o.actionSerial = (o.actionSerial || 0) + 1;
    o.action = b.pbRunMove(o, move);
    copies.set(o, b.tick);
    (seen.get(o) || seen.set(o, new Map()).get(o)).set(move.name, b.tick);
    b.text?.(o.x, o.y - (o.bodyH || 30) - 16, `DANCER! ${o.name} DANCED ${move.name.toUpperCase()} TOO!`, { kind: 'status', color: '#ffb0e0', life: 70 });
  }

  return { tick };
}
