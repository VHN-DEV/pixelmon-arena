// Shields Down (Minior), as in the games: above half its HP it is a Meteor, armoured (the Meteor Form's stats) and no status condition
// takes hold of it; at half or less its shell breaks and its Core comes out (the Core Form's stats: strong and fast), back to a Meteor
// if healed above half. The Core's colour is the skin picked for it (a core colour), or one at random.
// The form changes are main.js's signature mechanic (SIGS.minior, auto); this module gives the Meteor's spec and keeps status off it.
// Used by main.js: CORE_KEYS and meteorSpec at the battle's start, installShieldsDown (its tick every frame).

/** The Meteor Form's base stats (the games'); the species data holds the Core Form's. */
const METEOR_BASE = { hp: 60, atk: 60, def: 100, spa: 60, spd: 100, spe: 60 };

/** Minior's Core colours, as roster keys (pmd-sprites). */
export const CORE_KEYS = ['miniorred', 'miniororange', 'minioryellow', 'miniorgreen', 'miniorblue', 'miniorindigo', 'miniorviolet'];

/** The info panel's line. */
export const SHIELDS_DOWN_DESC = 'Shields Down: trên 50% máu Minior là thiên thạch, vỏ cứng (Def/SpD 100) và không bị trạng thái (độc, bỏng, tê, ngủ…). Xuống 50% thì vỏ vỡ, lộ lõi màu (Atk/SpA 100, Spe 120), hồi lên trên 50% lại thành thiên thạch. Màu lõi theo skin đã chọn. Tự động.';

/**
 * The Meteor Form's spec, from Minior's own (its Meteor look, dex 0774).
 * @param {object} spec Minior's fighter spec
 * @returns {object} a spec for megaEvolve
 */
export function meteorSpec(spec) {
  return { ...spec, base: METEOR_BASE, meteor: true };
}

/**
 * Keeps status conditions off Minior while it is a Meteor.
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installShieldsDown(b) {
  function tick() {
    for (const f of b.fighters) {
      if (!f?.spec?.meteor || !f.status || f.fainted) continue;
      if (f.status === 'slp') { f.sleepT = 0; f.play?.('Idle', { loop: true }); }   // (woken, as the engine wakes one it cures)
      f.status = null; f.statusT = 0; f.toxic = false;
      b.text?.(f.x, f.y - (f.bodyH || 30) - 20, 'SHIELDS DOWN: ITS SHELL KEPT IT OFF!', { kind: 'status', color: '#e8d8b0', life: 60 });
    }
  }
  return { tick };
}
