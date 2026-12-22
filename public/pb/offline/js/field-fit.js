// How well a Pokémon suits a battle field, by its types and how it gets about: for the lead pick after the field roulette (your
// cards' notes) and the bots' leads. Pure: field.js applies the same rules in battle from the fighters' own flags.

// Who can go into the water, as the games show it. The lists hold National Pokédex numbers, a species' forms together, from:
// - Scarlet and Violet, where each Pokémon let out over water swims, flies, or has to be put on a float (serebii.net/scarletviolet/swim.shtml);
// - the Pokédex where an entry says more than that (Beartic "swims through frigid seas", Sudowoodo "hates water");
// - for a species that is not in those games, whether it learns Surf, which carries a trainer over water.
// A Water type swims and a Flying type flies unless it is listed below as one that does not.

/** Not Water types, but at home in it: they swim and dive as Water types do. The Dratini line and Lugia, sea creatures (Dragalge,
 *  Dhelmise, Stunfisk, the fossils of the sea, the Clobbopus line), Galarian Slowpoke's line, Hisuian Qwilfish's, Clodsire's, Eelektross's. */
const SEA_DEX = [79, 80, 147, 148, 149, 194, 199, 211, 249, 345, 346, 347, 348, 602, 603, 604, 614, 618, 691, 781, 852, 853, 875, 904, 980];
/** Land Pokémon that swim, on the surface only: Pikachu's and Pawmot's lines, Eevee's (all but Flareon), Azurill, Raticate, Slakoth,
 *  Linoone, Avalugg's line, Gholdengo, Koraidon; and those that learn Surf (Nidoking, Kangaskhan, Lickitung, Miltank, Stoutland…). */
const PADDLER_DEX = [20, 25, 26, 31, 34, 108, 115, 133, 135, 172, 196, 197, 241, 263, 264, 287, 295, 298, 463, 470, 471, 507, 508, 531, 621, 626, 659, 660,
  674, 675, 676, 694, 695, 700, 712, 713, 773, 780, 862, 921, 922, 923, 1000, 1007];
/** Water types the games put on a float, or that hover over it: Rotom, Palkia, Arceus, Volcanion, Urshifu, Iron Bundle. */
const NON_SWIMMER_DEX = [479, 484, 493, 721, 892, 991];
const SWIMMERS = new Set([...SEA_DEX, ...PADDLER_DEX]), PADDLERS = new Set(PADDLER_DEX), NON_SWIMMERS = new Set(NON_SWIMMER_DEX);
/** Species that stand and run on the water's surface and never sink into it (their Pokédex entries, and the fourth film for Suicune):
 *  Clefable ("its bouncy step lets it even walk on water"), Suicune, Surskit (skates on it), Keldeo (water jets from its hooves), Walking Wake. */
const SURFACE_RUNNERS = new Set([36, 245, 283, 647, 1009]);
/** Species that will not set foot in water, besides the Fire types: Golem ("hates rain and humidity"), Sudowoodo ("hates water"), Bonsly. */
const WATER_HATERS = new Set([76, 185, 438]);
/** Groudon, which "expanded the lands by evaporating water with intense heat" (Pokédex): water it steps on boils away into land,
 *  and it walks on lava as Fire types do. */
const LAND_MAKERS = new Set([383]);
/** Not Flying types, but the games fly them over water: Jigglypuff, Geodude, Gengar, Heracross, Metagross, Latios, Dialga, Giratina, Zekrom, Lunala, Malamar… */
const AIRBORNE = new Set([39, 40, 70, 71, 74, 94, 174, 182, 205, 214, 334, 376, 380, 381, 402, 476, 483, 484, 487, 493, 546, 547, 643, 644, 648, 669, 670, 671, 686, 687, 703, 719,
  724, 791, 792, 841, 868, 895, 938, 965, 966, 969, 970, 985, 1004, 1008, 1016, 1025]);
/** Flying types that cannot fly: Doduo, Dodrio, Natu, Archen, Vullaby; and Galarian Zapdos, which runs (its form's sprite id). */
const FLIGHTLESS = new Set([84, 85, 177, 566, 629]);
const FLIGHTLESS_FORMS = new Set(['0145ga']);

const dexOf = mon => parseInt(mon.dex, 10);
/**
 * @param {{ types: string[], dex?: string|number }} mon its own types: one turned into a Water type by a move still cannot swim
 * @returns {boolean} it swims
 */
export const canSwim = mon => SWIMMERS.has(dexOf(mon)) || (mon.types.includes('water') && !NON_SWIMMERS.has(dexOf(mon)));
/** @returns {boolean} it swims under the water too, not only on it */
export const canDive = mon => canSwim(mon) && !PADDLERS.has(dexOf(mon));
/** @returns {boolean} it stands and runs on the water's surface */
export const runsOnWater = mon => SURFACE_RUNNERS.has(dexOf(mon));
/** @returns {boolean} it keeps out of the water, even where it is shallow: a Fire type that does not swim, or one of WATER_HATERS */
export const shunsWater = mon => !canSwim(mon) && (WATER_HATERS.has(dexOf(mon)) || (mon.types.includes('fire') && !mon.types.includes('water')));
/** @returns {boolean} it turns water it steps on into land */
export const makesLand = mon => LAND_MAKERS.has(dexOf(mon));
/** @returns {boolean} it crosses water in the air: a Flying type that can fly, or one of AIRBORNE */
export const fliesOver = mon => (mon.types.includes('flying') || AIRBORNE.has(dexOf(mon))) && !FLIGHTLESS.has(dexOf(mon)) && !FLIGHTLESS_FORMS.has(mon.dex);
/** @returns {boolean} it walks on lava: Fire-type, or Groudon */
export const walksOnLava = mon => mon.types.includes('fire') || makesLand(mon);

/**
 * Each field's reasons a Pokémon does well or badly on it, in order: [points, test, note]. A test gets { types, swims, dives,
 * flies, runs, shuns, makesLand }. The notes are what the lead pick shows under a card.
 */
const REASONS = {
  water: [
    [3, m => m.runs, 'Chạy trên mặt nước'],
    [3, m => m.dives && m.flies, 'Bay lượn và lặn né đòn'],
    [3, m => m.dives, 'Bơi và lặn né đòn'],
    [2, m => m.makesLand, 'Làm nước bốc hơi thành đá'],
    [2, m => m.flies, 'Bay qua mặt nước'],
    [1, m => m.swims, 'Bơi trên mặt nước, không lặn'],
    [-3, m => m.shuns, 'Sợ nước, chỉ đứng trên đảo'],
    [-2, () => true, 'Đứng trên đảo, lội chậm chỗ nông'],
  ],
  ice: [
    [2, m => m.types.includes('ice'), 'Trượt băng nhanh hơn'],
    [1, m => m.types.includes('fire'), 'Khoét lỗ trên mặt băng'],
    [0, () => true, 'Dễ trượt xa khi trúng đòn'],
  ],
  lava: [
    [3, m => m.types.includes('fire'), 'Đi trên nham thạch, chiêu Fire mạnh hơn'],
    [2, m => m.makesLand, 'Đi trên nham thạch'],
    [1, m => m.flies, 'Bay qua nham thạch'],
    [1, m => m.types.includes('water'), 'Làm nguội nham thạch'],
    [-1, () => true, 'Phải tránh dòng nham thạch'],
  ],
  rock: [
    [2, m => m.types.includes('rock') || m.types.includes('ground'), 'Chịu đòn tốt hơn'],
    [1, m => m.types.includes('fighting'), 'Đập vỡ đá chắn'],
    [0, () => true, 'Nấp sau đá để chặn chiêu bắn xa'],
  ],
  grass: [
    [2, m => m.types.includes('grass'), 'Hồi máu trên cỏ, chiêu Grass mạnh hơn'],
    [1, m => m.types.includes('fire'), 'Đốt cháy cỏ'],
    [0, () => true, 'Sân cỏ thường'],
  ],
};

/** Smaller pushes on top of the reasons, not named on the card. */
const EXTRA_POINTS = {
  water: m => (m.types.includes('electric') ? 1 : 0) + (m.types.includes('ice') ? 1 : 0),
  lava: m => (m.types.includes('ice') ? -1 : 0),
};

/**
 * How well a Pokémon suits a field.
 * @param {'water'|'ice'|'lava'|'rock'|'grass'} kind
 * @param {{ types: string[], dex?: string|number, flies?: boolean }} mon flies: it floats (Levitate, a floater); fliesOver knows the rest
 * @returns {{ score: number, note: string, good: boolean, bad: boolean }} score: higher suits it better; note: the main reason
 */
export function fieldFit(kind, mon) {
  const reasons = REASONS[kind];
  if (!reasons) return { score: 0, note: '', good: false, bad: false };
  const traits = { types: mon.types, swims: canSwim(mon), dives: canDive(mon), runs: runsOnWater(mon), shuns: shunsWater(mon), makesLand: makesLand(mon),
    flies: fliesOver(mon) || (!!mon.flies && !mon.types.includes('flying')) };
  const [points, , note] = reasons.find(([, test]) => test(traits));
  const score = points + (EXTRA_POINTS[kind]?.(traits) ?? 0);
  return { score, note, good: points > 0, bad: points < 0 };
}

/**
 * A team with the Pokémon that suits the field best moved to the front (the one that goes out first); the rest keep their order.
 * @param {string[]} keys the team's roster keys
 * @param {'water'|'ice'|'lava'|'rock'|'grass'} kind
 * @param {(key: string) => { types: string[], dex?: string|number, flies?: boolean }} monOf
 * @returns {string[]}
 */
export function leadForField(keys, kind, monOf) {
  if (keys.length < 2) return [...keys];
  let best = 0;
  keys.forEach((key, i) => { if (fieldFit(kind, monOf(key)).score > fieldFit(kind, monOf(keys[best])).score) best = i; });
  return [keys[best], ...keys.filter((key, i) => i !== best)];
}
