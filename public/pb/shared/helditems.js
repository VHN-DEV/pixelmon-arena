// Held items: what a team may bring, and which Pokémon may hold what. Each item once per team; a team brings one item, or two
// when it has 6 Pokémon or more. The Mega Evolving Pokémon and Pokémon that already carry their own item hold nothing.

const HELD = {
    choiceband: {
      name: 'Choice Band',
      text: 'Attack x2, but it is locked into the first move it uses until it switches out.',
    },
    choicespecs: {
      name: 'Choice Specs',
      text: 'Sp. Atk x2, but it is locked into the first move it uses until it switches out.',
    },
    choicescarf: {
      name: 'Choice Scarf',
      text: 'Speed x2 (it walks twice as fast), but it is locked into the first move it uses until it switches out.',
    },
    lifeorb: {
      name: 'Life Orb',
      text: 'Its moves hit 25% harder; each move that does damage costs it 5% of its max HP.',
    },
    expertbelt: {
      name: 'Expert Belt',
      text: 'Super-effective moves hit 20% harder.',
    },
    assaultvest: {
      name: 'Assault Vest',
      text: 'Sp. Def x1.5, but it cannot use status moves.',
    },
    eviolite: {
      name: 'Eviolite',
      text: 'Defense and Sp. Def x1.5. Only for a Pokémon that can still evolve.',
    },
    sitrusberry: {
      name: 'Sitrus Berry',
      text: 'Heals 25% of its max HP when it drops below half. Once a battle.',
    },
    lumberry: {
      name: 'Lum Berry',
      text: 'Cures its status (burn, poison, paralysis, sleep, freeze, confusion) once a battle.',
    },
    whiteherb: {
      name: 'White Herb',
      text: 'The first time its stats are lowered, they go back to normal. Once a battle.',
    },
    flameorb: {
      name: 'Flame Orb',
      text: 'Burns its holder 3 seconds after it comes in (not a Fire type).',
    },
    toxicorb: {
      name: 'Toxic Orb',
      text: 'Poisons its holder 3 seconds after it comes in (not a Poison or Steel type).',
    },
    boosterenergy: {
      name: 'Booster Energy',
      text: 'Protosynthesis / Quark Drive without sun or Electric Terrain: its best stat +30% (Speed +50%) until it switches out. Used up. Only for a paradox Pokémon.',
    },
    shedshell: {
      name: 'Shed Shell',
      text: 'It can always switch out: Shadow Tag, Arena Trap, Fire Spin, Whirlpool, Sand Tomb, Spirit Shackle and No Retreat do not hold it. The usual switch wait still applies.',
    },
    fieldhourglass: {
      name: 'Field Hourglass',
      text: 'Weather and screens it sets last 60% longer: rain, sun, sandstorm and hail (its moves or Drizzle, Drought, Sand Stream, Snow Warning) 18 s -> 29 s; Reflect, Light Screen and Aurora Veil 12 s -> 19 s.',
    },
  },
  HELD_KEYS = Object.keys(HELD),
  heldName = (key) => HELD[key]?.name || '',
  CHOICE = new Set(['choiceband', 'choicespecs', 'choicescarf']),
  heldLimit = (teamSize) => (teamSize >= 6 ? 2 : 1),
  // items no longer in the game: an old team that still has one is accepted, the item is just dropped
  RETIRED = new Set(['amuletcoin']),
  // a saved list of items with the unknown ones replaced by null
  liveItems = (items) => (Array.isArray(items) ? items.map((key) => (key != null && HELD[key] ? key : null)) : items);
/** Why the Pokémon at index can't hold any item (null if it can): it Mega Evolves, or it holds its own item already. */
function cantHold(species, index, megaIndex, info) {
  return megaIndex != null && index === megaIndex
    ? `${info[species]?.name || species} has Mega Evolution on for the battle, so it can't hold an item.`
    : info[species]?.item
      ? `${info[species].name} already holds its ${info[species].item}.`
      : null;
}
const PARADOX = new Set(['Protosynthesis', 'Quark Drive']),
  // why an item is useless on that Pokémon (null if not): Eviolite needs one that can evolve, Booster Energy a paradox one
  cantUse = (species, item, info) =>
    item === 'eviolite' && !info[species]?.nfe
      ? `${info[species]?.name || species} is fully evolved: Eviolite only works on a Pok\xE9mon that can still evolve.`
      : item === 'boosterenergy' && !PARADOX.has(info[species]?.ability)
        ? `${info[species]?.name || species} has neither Protosynthesis nor Quark Drive: Booster Energy only works on a paradox Pok\xE9mon.`
        : null;
/**
 * Checks a team's items (one per slot, null for none): { items } with the cleaned list, or { error } with the message to show.
 */
function cleanItems(items, team, megaIndex, info) {
  const clean = team.map(() => null);
  if (items == null)
    return {
      items: clean,
    };
  if (!Array.isArray(items) || items.length > team.length)
    return {
      error: 'Those items do not fit this team.',
    };
  let count = 0;
  const seen = new Set();
  for (let index = 0; index < team.length; index++) {
    const item = items[index];
    if (item == null || item === '' || RETIRED.has(item)) continue;
    if (typeof item != 'string' || !HELD[item])
      return {
        error: 'That item is not in the game.',
      };
    const problem = cantHold(team[index], index, megaIndex, info) || cantUse(team[index], item, info);
    if (problem)
      return {
        error: problem,
      };
    if (seen.has(item))
      return {
        error: `Only one ${HELD[item].name} a team: each item can be brought once.`,
      };
    (seen.add(item), (clean[index] = item), count++);
  }
  const limit = heldLimit(team.length);
  return count > limit
    ? {
        error: `A team of ${team.length} can bring ${limit} item${limit > 1 ? 's' : ''}.`,
      }
    : {
        items: clean,
      };
}
const anyHeld = (items) => Array.isArray(items) && items.some(Boolean);
export { CHOICE, HELD, HELD_KEYS, PARADOX, RETIRED, anyHeld, cantHold, cantUse, cleanItems, heldLimit, heldName, liveItems };
