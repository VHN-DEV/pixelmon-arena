// The battle games' big moments: the trainers' VS opening at the start, and a cut-in (the Pokémon's portrait in a band sliding in
// from its side) when a Pokémon Mega Evolves, Gigantamaxes, undergoes Primal Reversion or Battle Bond, uses its signature
// mechanic (Ultra Burst, Multitype…) or its signature move (Psystrike, Pyro Ball…). This module says when; engine patch
// 20-battle-cut-ins draws them (b.pbVersus, b.pbCutIns).
// Used by main.js: installCutIns at the battle's start (its tick every frame), showCutIn from useSig.
import { SIGNATURE_MOVES } from './signature-moves.js';

/** The engine's Mega sequences log each change (b.megaLog: side, the form's name, gmax for G-Max); the title each one shows. */
function megaTitle(entry) {
  if (entry.gmax) return 'GIGANTAMAX!';
  if (/^PRIMAL /.test(entry.name)) return 'PRIMAL REVERSION!';
  if (/^ASH-/.test(entry.name)) return 'BATTLE BOND!';
  return 'MEGA EVOLUTION!';
}

/**
 * Shows a cut-in for fighter f taking a form.
 * @param {object} b the battle
 * @param {object} f the fighter
 * @param {string} title what it does, shown over the name ('ULTRA BURST!')
 * @param {object} [spec] the form it takes (its name and portrait), its own by default
 */
export function showCutIn(b, f, title, spec = f.spec) {
  const team = b.teams.find(t => t.side === f.side);
  (b.pbCutIns ||= []).push({
    side: f.side, title, name: spec.name.toUpperCase(), frame: b.frame,
    dex: [spec.pdex, spec.dex, f.spec.pdex, f.spec.dex],   // (a form with no portrait loaded shows the Pokémon's own)
    color: (b.teamMode && team?.color) || f.spec.color || '#3a6ae8',
  });
}

/**
 * Turns the VS opening on (two sides only: not in a Free-for-all) and watches for the cut-ins the engine's own moments call for:
 * its Mega sequences, and a fighter beginning a move that is its species' own.
 * @param {object} b the battle
 * @param {{ versus: boolean }} options
 * @returns {{ tick(): void }}
 */
export function installCutIns(b, { versus }) {
  b.pbVersus = versus;
  let megasSeen = b.megaLog?.length || 0;
  const movesSeen = new WeakMap();   // fighter → Map(signature move → the tick it last began)
  return {
    tick() {
      const log = b.megaLog || [];
      for (; megasSeen < log.length; megasSeen++) {
        const entry = log[megasSeen], f = b.fighters.find(x => x?.megaing && x.side === entry.side);
        if (f) showCutIn(b, f, megaTitle(entry), b.speciesTable[f.spec.mega] || { name: entry.name });   // (the form it takes)
      }
      // a signature move begun by its owner: lastUsed holds the tick each move began (as Dancer reads it, dancer.js); only one
      // begun this tick or the last counts, not a cooldown the engine shifts nor a move from before the fighter was first seen
      for (const f of b.fighters) {
        if (!f || f.hidden || f.fainted) continue;
        const dex = parseInt(f.spec?.dex, 10), marks = movesSeen.get(f) || new Map();
        movesSeen.set(f, marks);
        for (const [name, at] of Object.entries(f.lastUsed || {})) {
          if (!SIGNATURE_MOVES[name]?.includes(dex)) continue;
          const before = marks.get(name);
          marks.set(name, at);
          if (at !== before && at <= b.tick && at >= b.tick - 1) showCutIn(b, f, `${name.toUpperCase()}!`);
        }
      }
    },
  };
}
