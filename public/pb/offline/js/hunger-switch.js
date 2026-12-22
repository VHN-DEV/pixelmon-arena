// Hunger Switch (Morpeko): it switches between Full Belly Mode and Hangry Mode by itself while it is out, as in the games each turn - the
// switch is main.js's signature mechanic (SIGS.morpeko: auto, quick, every HUNGER_TICKS). Its signature move Aura Wheel is not in the
// engine, so its mode gives the boost Aura Wheel's type would: Full Belly, Electric moves; Hangry, Dark moves.
// Used by main.js: HUNGER_TICKS and HUNGER_DESC, installHungerSwitch (wraps b.hit).

/** Ticks between two switches while it is out (a turn of the engine's: 3.6 s). */
export const HUNGER_TICKS = 216;
const MORPEKO_DEX = /^0877/, HANGRY_DEX = '0877-0001';
/** How much harder a move of its mode's type hits: its attacking stat counts this much more. */
const MODE_POWER = 1.2;

/** The info panel's line. */
export const HUNGER_DESC = 'Hunger Switch: Morpeko tự đổi qua lại giữa no bụng và đói bụng mỗi 3,6 giây khi còn trên sân, như trong game. No bụng thì chiêu Electric mạnh hơn 20%, đói bụng (Hangry) thì chiêu Dark mạnh hơn 20%, như chiêu Aura Wheel của nó. Tự động.';

/**
 * Gives Morpeko's moves of its mode's type their boost in one battle.
 * @param {object} b the engine's battle
 */
export function installHungerSwitch(b) {
  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    const dex = attacker?.spec?.dex || '', boosted = dex === HANGRY_DEX ? 'dark' : 'electric';
    if (!MORPEKO_DEX.test(dex) || move?.type !== boosted || (move.cat !== 'phys' && move.cat !== 'spec')) return hit.call(b, attacker, target, move, opts);
    const stat = move.cat === 'phys' ? 'atk' : 'spa';
    attacker.st[stat] *= MODE_POWER;   // (the damage is worked out from it; put back right after)
    try { return hit.call(b, attacker, target, move, opts); } finally { attacker.st[stat] /= MODE_POWER; }
  };
}
