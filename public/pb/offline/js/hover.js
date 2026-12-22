// Floating Pokémon, as in the anime: the ones that drift above the ground instead of walking on it (the Gastly line, Magnemite,
// Porygon, Bronzor, the lake trio, the Tapus, Unown…) and the winged ones that are always in the air (Venomoth, Cutiefly…)
// are lifted off the ground and bob there. Only their look: one that floats here but is not Flying-type and has no Levitate is
// still hit by Ground moves, as in the games (Earthquake on Magnemite).
// The ones that fly, and walk when knocked down (Flying types, Latios, Dialga…: engine patch 31-flight), and those the engine itself lifts
// (`soar`, `hover`: Reshiram, Mew, Rayquaza…) are left as they are.
// Used by main.js: installHover at the battle's start (its tick every frame).

/** National Pokédex numbers of the species that float, in every form. */
const FLOATERS = new Set([
  // ghosts and spirits
  92, 93, 200, 429, 353, 355, 477, 425, 478, 562, 592, 593, 608, 609, 679, 680, 681, 708, 854, 855, 885, 886, 1012, 1013,
  // gas, magnets, machines and stones
  81, 82, 462, 109, 110, 137, 233, 474, 343, 344, 337, 338, 374, 375, 436, 437, 479, 599, 600, 601, 602, 603, 604, 707, 774, 989,
  // psychic and mythical floaters
  150, 151, 201, 251, 358, 433, 362, 292, 455, 385, 386, 480, 481, 482, 488, 491, 494, 577, 578, 579, 720, 785, 786, 787,
  788, 789, 790, 793, 798, 800, 803, 804, 890, 898, 955,
  // legendaries and a Paradox that Scarlet and Violet float over water: Diancie, Regidrago, Scream Tail, Chi-Yu, Pecharunt
  719, 895, 985, 1004, 1025,
  // always on the wing
  12, 15, 49, 269, 313, 314, 329, 742, 743, 873,
]);

/** Single forms that float when the species' other forms stand: Giratina's Origin Forme, Meloetta's Aria Forme. */
const FLOATING_FORMS = new Set(['0487o', '0487-0001', '0487-0003', '0648']);

/** Single forms that stand when the species' other forms float: Calyrex on Glastrier, the Ice Rider. */
const STANDING_FORMS = new Set(['0898-0001']);

/** How high they float, px (the engine's own floaters: Mew 10, Castform 10, Claydol 8), and for a big one the share of its body that
 *  shows it is off the ground (Giratina's Origin Forme, Eternatus; a flier's is 0.4: engine patch 31-flight). */
const HOVER_HEIGHT = 12, HOVER_OF_BODY = 0.3;

/** @param {string} dex a spec's sprite id ('0479', '0479-0002', '0094m') */
export const floats = dex => FLOATING_FORMS.has(dex) || (FLOATERS.has(parseInt(dex, 10)) && !STANDING_FORMS.has(dex));

/**
 * Lifts the floaters as they come out (and as they change form: a new spec).
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installHover(b) {
  const seen = new WeakSet();
  function tick() {
    for (const f of b.fighters) {
      const spec = f?.spec;
      if (!spec || seen.has(spec)) continue;
      seen.add(spec);
      if (spec.dex && !f.flies && !spec.soar && !spec.hover && floats(spec.dex)) spec.hover = Math.max(HOVER_HEIGHT, f.bodyH * HOVER_OF_BODY);
    }
  }
  return { tick };
}
