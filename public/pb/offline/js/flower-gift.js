// Flower Gift (Cherrim), as in the games: in harsh sunlight it opens into its Sunshine Form, and its Attack and Sp. Def are 1.5 times as
// high. The form change is main.js's signature mechanic (SIGS.cherrim: auto, by the weather); this module gives the boost.
// Used by main.js: FLOWER_GIFT_DESC, installFlowerGift (wraps b.hit).
import { weatherOf } from './weather.js';

const CHERRIM_DEX = /^0421/;
const SUN_BOOST = 1.5;

/** The info panel's line. */
export const FLOWER_GIFT_DESC = 'Flower Gift: trời nắng thì Cherrim nở hoa (dạng Sunshine) như trong game, Atk và Sp. Def tăng 50%; hết nắng thì khép cánh lại. Cần có người gọi nắng (Sunny Day, Drought…). Tự động.';

/**
 * Gives Cherrim its Attack and Sp. Def in sun in one battle.
 * @param {object} b the engine's battle
 */
export function installFlowerGift(b) {
  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    if (!move || weatherOf(b) !== 'sun') return hit.call(b, attacker, target, move, opts);
    const undo = [];
    const scale = (f, stat) => { f.st[stat] *= SUN_BOOST; undo.push(() => { f.st[stat] /= SUN_BOOST; }); };
    if (CHERRIM_DEX.test(attacker?.spec?.dex || '') && move.cat === 'phys') scale(attacker, 'atk');
    if (CHERRIM_DEX.test(target?.spec?.dex || '') && move.cat === 'spec') scale(target, 'spd');
    try { return hit.call(b, attacker, target, move, opts); } finally { undo.forEach(f => f()); }
  };
}
