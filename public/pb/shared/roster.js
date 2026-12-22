// The roster: every Pokémon of the game (roster.json, plus the legends and their Gigantamax forms), the trainers, the formats
// and the arenas, with the helpers the team builder and the battles use. The data is fetched once, when the module loads.
// PICK, TIER_MIN, TIER_ORDER, canGmax and moveInfo are not imported by any client module.

import { FIGHT_RELEASED, FIGHT_ARENAS } from './fights.js';
import { fillsGimmick, gimmickOk, tooManyGimmicks } from './balance.js';
import { GMAX, GMAX_DEX, GMAX_MOVE_NAME } from './gmax.js';
const [rosterList, trainers, history, bosses, legends] = await Promise.all([
    fetch('pb/roster.json').then((response) => response.json()),
    fetch('pb/trainers.json').then((response) => response.json()),
    fetch('pb/roster-history.json')
      .then((response) => response.json())
      .catch(() => ({})),
    fetch('pb/bosses.json')
      .then((response) => response.json())
      .catch(() => []),
    fetch('pb/legends.json')
      .then((response) => response.json())
      .catch(() => []),
  ]),
  // every Pokémon by key: the roster, then the legends; Gigantamax forms add gmax, gmaxDex and gmaxMove below
  INFO = Object.fromEntries(rosterList.map((mon) => [mon.key, mon])),
  ROSTER = rosterList.map((mon) => mon.key),
  LEGENDS = legends.map((legend) => legend.key);
for (const legend of legends) INFO[legend.key] = legend;
for (const [key, gmax] of Object.entries(GMAX))
  INFO[key] &&
    Object.assign(INFO[key], {
      gmax: gmax,
      gmaxDex: GMAX_DEX[key],
      gmaxMove: GMAX_MOVE_NAME[key],
    });
// the gimmick rule (balance.js): a strong legend takes the team's one gimmick slot, so no one else may Mega Evolve
const takesGimmick = (key) => fillsGimmick(INFO[key]),
  gimmickTaker = (keys) => keys.find(takesGimmick) || null,
  extraGimmicks = (team) => tooManyGimmicks(team, INFO),
  // the team's gimmick-taker that stops key from joining as a second one, or null
  blocksGimmick = (team, key) => (takesGimmick(key) && !team.includes(key) && team.find(takesGimmick)) || null,
  megaAllowed = (team, index) => gimmickOk(team, index, INFO),
  BOSS_INFO = Object.fromEntries(bosses.map((boss) => [boss.key, boss])),
  TRAINERS = trainers,
  // NEW: the Pokémon of the latest roster update, for NEW_DAYS days after it (key → its video or null); launch ones never count
  NEW_DAYS = 30,
  lastAdded = Object.entries(history)
    .filter(([key, entry]) => INFO[key] && !entry.launch)
    .map(([, entry]) => entry.added)
    .sort()
    .pop(),
  NEW = Object.fromEntries(
    Object.entries(history)
      .filter(
        ([key, entry]) =>
          INFO[key] && !entry.launch && entry.added === lastAdded && Date.now() - Date.parse(entry.added) < NEW_DAYS * 864e5,
      )
      .sort((a, b) => b[1].added.localeCompare(a[1].added))
      .map(([key, entry]) => [key, entry.video || null]),
  ),
  // the team size of each format
  FORMATS = {
    '3v3': 3,
    pick4: 6,
    '6v6': 6,
    dbl: 6,
    tag: 3,
    mono: 6,
    ffa: 3,
  },
  FORMAT_NAME = {
    '3v3': '3v3',
    '6v6': '6v6',
    dbl: 'Doubles',
    tag: 'Tag team',
    pick4: 'Pick 4',
    mono: 'Monotype',
    ffa: 'Free-for-all',
    royale: 'Battle Royale',
  },
  // how many fighters of the team go into a battle, where fewer than the team
  PICK = {
    pick4: 4,
  },
  // the types every member of the team shares (Monotype)
  sharedTypes = (keys, info = INFO) =>
    keys.length ? keys.map((key) => info[key]?.types || []).reduce((shared, types) => shared.filter((type) => types.includes(type))) : [],
  // the formats with more than one fighter out per side, and their kind
  DOUBLES = {
    dbl: 'solo',
    tag: 'tag',
    ffa: 'ffa',
  },
  // the arenas to pick, with the released fight arenas (and their x versions) in the middle
  ARENAS = [
    {
      key: 'mtsilver',
      name: 'Mt. Silver',
    },
    {
      key: 'mtsilver2',
      name: 'Mt. Silver Summit',
    },
    {
      key: 'stadium',
      name: 'Battle Stadium',
    },
    {
      key: 'stevencave',
      name: "Steven's Cave",
    },
    {
      key: 'championroom',
      name: 'Champion Room',
    },
    {
      key: 'nscastle',
      name: "N's Castle",
    },
    {
      key: 'lumiose',
      name: 'Lumiose City',
    },
    {
      key: 'indigo',
      name: 'Indigo Plateau',
    },
    {
      key: 'cerulean',
      name: 'Cerulean Cave',
    },
    {
      key: 'lumiconf',
      name: 'Lumiose Conference',
    },
    {
      key: 'aether',
      name: 'Aether Paradise',
    },
    {
      key: 'aetherdeck',
      name: 'Aether Paradise Deck',
    },
    {
      key: 'battletower',
      name: 'Battle Tower',
    },
    {
      key: 'unovaleague',
      name: 'Unova League',
    },
    {
      key: 'wyndon',
      name: 'Wyndon Stadium',
    },
    {
      key: 'sootoisle',
      name: 'Sootopolis Isle',
    },
    {
      key: 'areazero',
      name: 'Area Zero',
    },
    {
      key: 'spearpillar',
      name: 'Spear Pillar',
    },
    {
      key: 'distortionworld',
      name: 'Distortion World',
    },
    {
      key: 'route103',
      name: 'Route 103',
    },
    {
      key: 'route30',
      name: 'Route 30',
    },
    {
      key: 'belltower',
      name: 'Bell Tower',
    },
    {
      key: 'lilyvalley',
      name: 'Lily of the Valley Conference',
    },
    {
      key: 'silverconf',
      name: 'Silver Conference',
    },
    {
      key: 'prismtower',
      name: 'Prism Tower',
    },
    {
      key: 'lavaridge',
      name: 'Lavaridge Gym',
    },
    {
      key: 'mastery54',
      name: 'Tower of Mastery',
    },
    {
      key: 'snowbelle',
      name: 'Snowbelle Gym',
    },
    {
      key: 'skybattle',
      name: 'Sky Battle',
    },
    {
      key: 'cianwoodgym',
      name: 'Cianwood Gym',
    },
    {
      key: 'cyllage',
      name: 'Cyllage Gym',
    },
    ...new Map(
      FIGHT_RELEASED.flatMap((fight) => [FIGHT_ARENAS[fight], FIGHT_ARENAS[fight + 'x']])
        .filter(Boolean)
        .map((arena) => [arena.key, arena]),
    ).values(),
    {
      key: 'mtpyre2',
      name: 'Mt. Pyre Summit',
    },
    {
      key: 'mtchimney',
      name: 'Mt. Chimney',
    },
    {
      key: 'driftveil',
      name: 'Driftveil Gym',
    },
    {
      key: 'grassstadium',
      name: 'Grass Stadium',
    },
    {
      key: 'forestclearing',
      name: 'Forest Clearing',
    },
    {
      key: 'seasidedeck',
      name: 'Seaside Deck',
    },
    {
      key: 'volcaniccrater',
      name: 'Volcanic Crater',
    },
    {
      key: 'frozenrink',
      name: 'Frozen Rink',
    },
    {
      key: 'unownruins',
      name: 'Unown Ruins',
    },
  ],
  arenaName = (key) => ARENAS.find((arena) => arena.key === key)?.name || 'Random arena',
  canMega = (key) => !!(INFO[key]?.mega || INFO[key]?.gmax),
  canGmax = (key) => !!INFO[key]?.gmax,
  displayName = (key) => INFO[key]?.name || BOSS_INFO[key]?.name || key,
  // the name of a saved move id "key:Move Name"
  moveName = (id) => id.slice(id.indexOf(':') + 1),
  moveInfo = (key, id) => INFO[key]?.pool.find((move) => move.id === id) || null;
/**
 * The moves a Pokémon battles with: the player's choice (currentMoves) topped up from its defaults and pool to the number it
 * needs, or its defaults when there is no choice.
 */
function legalMoves(key, moves) {
  const info = INFO[key];
  if (!info) return [];
  const current = currentMoves(key, moves),
    wanted = Math.min(4, info.pool.length);
  if (current.length && current.length < wanted)
    for (const id of [...info.defaults, ...info.pool.map((move) => move.id)]) {
      if (current.length >= wanted) break;
      !current.includes(id) && info.pool.some((move) => move.id === id) && current.push(id);
    }
  return current.length === wanted
    ? current
    : info.defaults.length
      ? info.defaults.slice(0, 4)
      : info.pool.slice(0, wanted).map((move) => move.id);
}
/** The valid move ids of a saved move list; an entry that is no id is looked up by its move name. */
function currentMoves(key, moves) {
  const info = INFO[key];
  if (!info || !Array.isArray(moves)) return [];
  const ids = new Set(info.pool.map((move) => move.id));
  return [
    ...new Set(
      moves
        .filter((move) => typeof move == 'string')
        .map((move) => (ids.has(move) ? move : info.pool.find((option) => option.name === moveName(move))?.id)),
    ),
  ].filter(Boolean);
}
const movesWanted = (key) => Math.min(4, INFO[key]?.pool.length || 4),
  // the lowest rating of each tier
  TIER_MIN = {
    Bronze: -1 / 0,
    Silver: 1300,
    Gold: 1450,
    Platinum: 1600,
    Diamond: 1750,
    Master: 1900,
  },
  TIER_ORDER = Object.keys(TIER_MIN);
export {
  ARENAS,
  BOSS_INFO,
  DOUBLES,
  FORMATS,
  FORMAT_NAME,
  INFO,
  LEGENDS,
  NEW,
  PICK,
  ROSTER,
  TIER_MIN,
  TIER_ORDER,
  TRAINERS,
  arenaName,
  blocksGimmick,
  canGmax,
  canMega,
  currentMoves,
  displayName,
  extraGimmicks,
  gimmickTaker,
  legalMoves,
  megaAllowed,
  moveInfo,
  moveName,
  movesWanted,
  sharedTypes,
  takesGimmick,
};
