// Each form its own moves: when a Pokémon changes form in battle (main.js's form changes) its four moves change with it, worked out
// from the four it came out with. The user's rule (2026-12-21), for every family whose forms differ in type, and for Kyurem:
//  - a move that is one form's own in the games swaps for the other form's (FORM_MOVE_ROWS: Glaciate → Freeze Shock, Hyperspace Hole
//    → Hyperspace Fury, Iron Head → Behemoth Blade, Giratina's Shadow Force drawn for each form);
//  - an attack of a type the new form lost becomes one of the type it gained (Arceus Fire: Hyper Beam → Overheat, Rotom Heat: Shadow
//    Ball → Overheat), the new form's own default moves first, then the nearest in power;
//  - an attack of the category the new form's stats no longer favour becomes one of the other (Black Kyurem: Dragon Pulse → Dragon
//    Claw, Darmanitan Zen: Flare Blitz → Fire Blast);
//  - a move whose type is the held item's takes the form's (withFormTypedMoves: Arceus's Judgment its Plate's, Silvally's Multi-Attack
//    its Memory's, Ogerpon's Ivy Cudgel its mask's).
// Attacks of the other types stay. Pure: species records as roster.json and adventure/species.json have them.

/** One move in each form of a family, by species key (a skin counts as its base form): a member's swaps for the form it turns into. */
export const FORM_MOVE_ROWS = [
  { kyurem: 'pbLegendMoves:Glaciate', kyuremblack: 'pbLegendMoves:Freeze Shock', kyuremwhite: 'pbLegendMoves:Ice Burn' },
  { kyurem: 'regiceRG:Blizzard', kyuremblack: 'zekrom:Fusion Bolt', kyuremwhite: 'reshiram:Fusion Flare' },
  { kyurem: 'rkGrim:Scary Face', kyuremblack: 'zekrom:Fusion Bolt', kyuremwhite: 'reshiram:Fusion Flare' },
  { hoopa: 'pbLegendMoves:Hyperspace Hole', hoopaunbound: 'pbLegendMoves:Hyperspace Fury' },
  { zacian: 'aegislash:Iron Head', zaciancrownedsword: 'pbLegendMoves:Behemoth Blade' },   // (as Sword and Shield turn it, wielding the sword)
  { zamazenta: 'aegislash:Iron Head', zamazentacrownedshield: 'pbLegendMoves:Behemoth Bash' },
  { giratina: 'giratinaDW:Shadow Force', giratinaorigin: 'giratinaODW:Shadow Force' },
];

/** The info panel's word on it, after the form change's own. */
export const FORM_MOVES_TEXT =
  'Chiêu đổi theo dạng: chiêu thuộc hệ dạng mới mất đi thành chiêu tương đương của hệ nó có thêm, chiêu riêng của từng dạng đổi cho nhau, các chiêu hệ khác giữ nguyên.';

/** Moves whose type is the held item's, so the form's: each one's type in a form of these types. */
const FORM_TYPED_MOVES = {
  Judgment: types => types[0],                       // (Arceus: its Plate)
  'Multi-Attack': types => types[0],                 // (Silvally: its Memory)
  'Ivy Cudgel': types => types[types.length - 1],    // (Ogerpon: its mask, the type beside its Grass)
};
/** Moves whose type follows the form or the weather by themselves (withFormTypedMoves; Weather Ball: the engine's). */
const TYPE_FOLLOWING_MOVES = new Set([...Object.keys(FORM_TYPED_MOVES), 'Weather Ball']);
/** The holder of the legendaries' own moves (engine patch 07-legend-moves): a member's signature move is never traded away. */
const SIGNATURE_HOLDER = 'pbLegendMoves:';
/** A form favours an attack category when that attack stat is at least this many times the other. */
const FAVOURED_STAT_RATIO = 1.2;

const moveName = id => id.slice(id.indexOf(':') + 1);
const baseKey = species => species.skinOf || species.key;
const sameTypes = (a, b) => a.types.length === b.types.length && a.types.every(t => b.types.includes(t));

/**
 * The attack category a form's stats favour.
 * @param {{ atk: number, spa: number }} stats
 * @returns {'phys'|'spec'|null} null when neither attack stat is clearly the higher
 */
export function favouredCategory({ atk, spa }) {
  if (atk >= spa * FAVOURED_STAT_RATIO) return 'phys';
  if (spa >= atk * FAVOURED_STAT_RATIO) return 'spec';
  return null;
}

/**
 * Whether a Pokémon's moves change when it turns from one form into the other: the two differ in type, or a row of FORM_MOVE_ROWS
 * holds both (Kyurem, Giratina).
 * @param {object} from  species record of the form it is in
 * @param {object} to    species record of the form it turns into
 * @returns {boolean}
 */
export function changesMovesWithForm(from, to) {
  return !sameTypes(from, to) || FORM_MOVE_ROWS.some(row => row[baseKey(from)] && row[baseKey(to)]);
}

/**
 * A member's moves in another of its forms.
 * @param {string[]} ids   its moves (ids "holder:Move name") in the form it came out in
 * @param {object} from    species record of that form ({ key, skinOf?, types, stats, pool })
 * @param {object} to      species record of the form it turns into ({ key, skinOf?, types, stats, pool, defaults })
 * @returns {string[]} its moves in that form, in the same order; the same array when nothing changes
 */
export function formMoves(ids, from, to) {
  if (!ids || baseKey(from) === baseKey(to) || !changesMovesWithForm(from, to)) return ids;
  const swapped = swapOwnMoves(ids, from, to);
  const used = new Set([...ids, ...swapped.filter(Boolean)].map(moveName));
  return ids.map((id, i) => swapped[i] ?? matchToForm(id, from, to, used));
}

/** Each move's swap by FORM_MOVE_ROWS (the move itself when its swap is in the set already), or undefined: no row holds it. */
function swapOwnMoves(ids, from, to) {
  const taken = new Set(ids.map(moveName));
  return ids.map(id => {
    const row = FORM_MOVE_ROWS.find(r => r[baseKey(from)] && moveName(r[baseKey(from)]) === moveName(id));
    if (!row) return undefined;
    const swap = row[baseKey(to)];
    if (!swap || swap === id) return id;
    if (moveName(swap) === moveName(id)) return swap;   // (the same move drawn for that form: Giratina's Shadow Force)
    if (taken.has(moveName(swap))) return id;   // (Blizzard and Scary Face both turn into Fusion Bolt: the first one does)
    taken.add(moveName(swap));
    return swap;
  });
}

/** A move as the new form would have it: of the type it gained for one it lost, of the category its stats favour; `used`: names taken. */
function matchToForm(id, from, to, used) {
  const move = from.pool?.find(m => m.id === id);
  if (!move || !(move.power > 0) || move.cat === 'status' || TYPE_FOLLOWING_MOVES.has(move.name) || id.startsWith(SIGNATURE_HOLDER)) return id;
  const lost = from.types.filter(t => !to.types.includes(t)), gained = to.types.filter(t => !from.types.includes(t));
  const type = lost.includes(move.type) ? gained[0] : move.type;
  const favoured = favouredCategory(to.stats);
  const cat = favoured && favoured !== favouredCategory(from.stats) ? favoured : move.cat;
  if (!type || (type === move.type && cat === move.cat)) return id;   // (a type lost with none gained: Shaymin back on land keeps Air Slash)
  const own = new Set(to.defaults || []);
  const [best] = (to.pool || [])
    .filter(m => m.type === type && m.cat === cat && m.power > 0 && !used.has(m.name))
    .sort((a, b) => own.has(b.id) - own.has(a.id) || Math.abs(a.power - move.power) - Math.abs(b.power - move.power) || (b.reach === move.reach) - (a.reach === move.reach));
  if (!best) return id;
  used.add(best.name);
  return best.id;
}

/**
 * A spec whose moves of the held item's type (FORM_TYPED_MOVES) are of its form's type: Judgment of Arceus's Plate, Multi-Attack of
 * Silvally's Memory, Ivy Cudgel of Ogerpon's mask (the engine colours a move by its type too).
 * @param {object} spec  a fighter spec of the engine's ({ types, moves })
 * @returns {object} the same spec when those moves are of that type already (or it has none), else a copy
 */
export function withFormTypedMoves(spec) {
  if (!spec?.types?.length || !spec.moves) return spec;
  const typeOf = m => FORM_TYPED_MOVES[m.name]?.(spec.types) ?? m.type;
  if (spec.moves.every(m => typeOf(m) === m.type)) return spec;
  return { ...spec, moves: spec.moves.map(m => (typeOf(m) === m.type ? m : { ...m, type: typeOf(m) })) };
}
