// Balance rules shared by the client and the server. POWER, CATEGORY and TYPE override a move's base power, category or type
// (no client module imports them). A strong legendary "fills the gimmick": it counts like a Mega, so a team may hold only one,
// and a team that has one may Mega Evolve only that legendary.

const POWER = {
    'Shadow Sneak': 40,
    'Rapid Spin': 50,
    'Heavy Slam': 80,
    Explosion: 750,
    'Self-Destruct': 600,
    'Hyper Beam': 300,
    'Solar Beam': 240,
    'Pay Day': 85,
  },
  CATEGORY = {
    'Hyper Beam': 'spec',
  },
  TYPE = {
    'Hyper Voice': 'normal',
  },
  // a legendary or mythical (LEGEND_NUMS, by dex number) with a base stat total of at least GIMMICK_BST, unless in GIMMICK_FREE
  GIMMICK_BST = 600,
  statTotal = (stats) => (stats ? Object.values(stats).reduce((total, value) => total + (+value || 0), 0) : 0),
  GIMMICK_FREE = new Set(['regigigasRG']),
  LEGEND_NUMS = new Set([
    144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 480, 481, 482, 483, 484, 485,
    486, 487, 488, 489, 490, 491, 492, 493, 494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647, 648, 649, 716, 717, 718, 719, 720, 721,
    772, 773, 785, 786, 787, 788, 789, 790, 791, 792, 800, 801, 802, 807, 808, 809, 888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898,
    905, 1001, 1002, 1003, 1004, 1007, 1008, 1014, 1015, 1016, 1017, 1024, 1025,
  ]),
  isLegend = (entry) => LEGEND_NUMS.has(+entry?.num),
  fillsGimmick = (entry) => !!entry && isLegend(entry) && !GIMMICK_FREE.has(entry.key) && statTotal(entry.stats) >= GIMMICK_BST,
  gimmickMons = (team, info) => team.filter((species) => fillsGimmick(info[species])),
  // the gimmick-filling Pokémon of a team when there are more than one (the team is refused), else null
  tooManyGimmicks = (team, info) => {
    const heavy = gimmickMons(team, info);
    return heavy.length > 1 ? heavy : null;
  },
  // whether team[index] may Mega Evolve: the team has no gimmick-filling Pokémon, or that Pokémon is the only one
  gimmickOk = (team, index, info) => {
    const heavy = team.filter((species) => fillsGimmick(info[species]));
    return !heavy.length || (heavy.length === 1 && heavy[0] === team[index]);
  };
import { gimmickForm } from './gmax.js';
/**
 * A side's Mega Evolution choice, checked: { kind: 'mega', mon, form? } when side.gimmick names a Pokémon of the team that
 * canMega() allows and gimmickOk() accepts, else null. form is the Mega form gimmickForm() resolves, if any.
 */
const teamGimmick = (side, info, canMega) => {
  const gimmick = side?.gimmick,
    species = Number.isInteger(gimmick?.mon) ? side.mons[gimmick.mon] : null;
  if (gimmick?.kind !== 'mega' || !species || !canMega(species) || !gimmickOk(side.mons, gimmick.mon, info)) return null;
  const form = gimmickForm(species, gimmick.form, info);
  return {
    kind: 'mega',
    mon: gimmick.mon,
    ...(form
      ? {
          form: form,
        }
      : {}),
  };
};
export {
  CATEGORY,
  GIMMICK_BST,
  GIMMICK_FREE,
  LEGEND_NUMS,
  POWER,
  TYPE,
  fillsGimmick,
  gimmickMons,
  gimmickOk,
  isLegend,
  statTotal,
  teamGimmick,
  tooManyGimmicks,
};
