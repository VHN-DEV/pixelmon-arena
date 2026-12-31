import test from 'node:test';
import assert from 'node:assert/strict';
import { filterUnlockedForms, canUseStellar, canSchool, canBattleBond, collectFormUnlocks, formUnlockAnswers, SCHOOLING_LEVEL, BATTLE_BOND_WINS } from './form-unlocks.js';
import { MAX_FRIENDSHIP } from './growth-rules.js';

// Bảng loài thu nhỏ theo dạng roster.js; khoá engine -> loài pixelmon như PG.PIXELMON_BATTLE_KEYS đảo ngược
const SPECIES = {
  rotom: {}, rotom_heat: { formOf: 'rotom', formItem: 'microwave_oven' }, rotom_wash: { formOf: 'rotom', formItem: 'washing_machine' },
  oricorio: { formItem: 'red_nectar' }, oricorio_pom_pom: { formOf: 'oricorio', formItem: 'yellow_nectar' }, oricorio_pau: { formOf: 'oricorio', formItem: 'pink_nectar' },
  arceus: {}, arceus_fire: { formOf: 'arceus', formItem: 'flame_plate' }, arceus_water: { formOf: 'arceus', formItem: 'splash_plate' },
  genesect: {}, genesect_douse: { formOf: 'genesect', formItem: 'douse_drive' },
  kyurem: {}, kyurem_black: { formOf: 'kyurem', formItem: 'dna_splicers', fusePartner: 'zekrom' },
  kyurem_white: { formOf: 'kyurem', formItem: 'dna_splicers', fusePartner: 'reshiram' },
  keldeo: {}, keldeo_resolute: { formOf: 'keldeo', requiredMove: 'secret_sword' },
  zygarde: {}, zygarde_10: { formOf: 'zygarde', formItem: 'zygarde_cube' },
};
const PIXELMON_ID = {
  rotom: 'rotom', rotomheat: 'rotom_heat', rotomwash: 'rotom_wash', oricorio: 'oricorio', oricoriopompom: 'oricorio_pom_pom', oricoriopau: 'oricorio_pau',
  arceus: 'arceus', arceusfire: 'arceus_fire', arceuswater: 'arceus_water', genesect: 'genesect', genesectdouse: 'genesect_douse',
  kyurem: 'kyurem', kyuremblack: 'kyurem_black', kyuremwhite: 'kyurem_white', keldeo: 'keldeo', keldeoresolute: 'keldeo_resolute',
  zygarde: 'zygarde', zygarde10: 'zygarde_10',
};
const contextWith = ({ bag = [], owned = [] } = {}) => ({
  speciesData: SPECIES, pixelmonIdOf: (key) => PIXELMON_ID[key], hasItemInBag: (id) => bag.includes(id), ownsSpecies: (id) => owned.includes(id),
});

test('each Rotom form needs its own appliance in the bag; the base and the current form are always there', () => {
  const family = ['rotom', 'rotomheat', 'rotomwash'];
  assert.deepEqual(filterUnlockedForms(family, 'rotom', {}, contextWith()), ['rotom']);
  assert.deepEqual(filterUnlockedForms(family, 'rotom', {}, contextWith({ bag: ['washing_machine'] })), ['rotom', 'rotomwash']);
  assert.deepEqual(filterUnlockedForms(family, 'rotomheat', {}, contextWith()), ['rotom', 'rotomheat']);
});

test('Oricorio dances the styles of the nectars in the bag or ever sipped, even back to Baile only with Red Nectar', () => {
  const family = ['oricorio', 'oricoriopompom', 'oricoriopau'];
  assert.deepEqual(filterUnlockedForms(family, 'oricoriopompom', {}, contextWith()), ['oricoriopompom']);
  assert.deepEqual(filterUnlockedForms(family, 'oricoriopompom', { usedFormItems: ['pink_nectar'] }, contextWith({ bag: ['red_nectar'] })), family);
});

test('Arceus counts only the Plates used on it; a held item counts for others (Genesect Drive)', () => {
  const arceus = ['arceus', 'arceusfire', 'arceuswater'];
  assert.deepEqual(filterUnlockedForms(arceus, 'arceus', { item: 'flame_plate' }, contextWith({ bag: ['splash_plate'] })), ['arceus']);
  assert.deepEqual(filterUnlockedForms(arceus, 'arceus', { usedFormItems: ['splash_plate'] }, contextWith()), ['arceus', 'arceuswater']);
  assert.deepEqual(filterUnlockedForms(['genesect', 'genesectdouse'], 'genesect', { item: 'douse_drive' }, contextWith()), ['genesect', 'genesectdouse']);
});

test('Kyurem fuses only with DNA Splicers and the partner it owns', () => {
  const family = ['kyurem', 'kyuremblack', 'kyuremwhite'];
  assert.deepEqual(filterUnlockedForms(family, 'kyurem', {}, contextWith({ owned: ['zekrom'] })), ['kyurem']);
  assert.deepEqual(filterUnlockedForms(family, 'kyurem', {}, contextWith({ bag: ['dna_splicers'], owned: ['zekrom'] })), ['kyurem', 'kyuremblack']);
});

test('battle-only forms follow the approved list; ones not on it are open', () => {
  const context = contextWith({ bag: ['rusted_sword'] });
  assert.deepEqual(filterUnlockedForms(['zacian', 'zaciancrownedsword'], 'zacian', {}, context), ['zacian', 'zaciancrownedsword']);
  assert.deepEqual(filterUnlockedForms(['zygarde10', 'zygarde', 'zygardecomplete'], 'zygarde', {}, context), ['zygarde']);
  assert.deepEqual(filterUnlockedForms(['meloetta', 'meloettapirouette'], 'meloetta', { moves: ['relic_song'] }, context), ['meloetta', 'meloettapirouette']);
  assert.deepEqual(filterUnlockedForms(['meloetta', 'meloettapirouette'], 'meloetta', { moves: ['sing'] }, context), ['meloetta']);
  assert.deepEqual(filterUnlockedForms(['darmanitan', 'darmanitanzen'], 'darmanitan', {}, context), ['darmanitan']);
  assert.deepEqual(filterUnlockedForms(['keldeo', 'keldeoresolute'], 'keldeo', { moves: [] }, context), ['keldeo', 'keldeoresolute']);
  assert.deepEqual(filterUnlockedForms(['eiscue', 'eiscuenoice'], 'eiscue', {}, context), ['eiscue', 'eiscuenoice']);
});

test('Stellar needs a Tera Orb, Schooling a level, Battle Bond full friendship and enough wins', () => {
  assert.equal(canUseStellar(contextWith()), false);
  assert.equal(canUseStellar(contextWith({ bag: ['tera_orb'] })), true);
  assert.equal(canSchool({ level: SCHOOLING_LEVEL - 1 }), false);
  assert.equal(canSchool({ level: SCHOOLING_LEVEL }), true);
  assert.equal(canBattleBond({ friendship: MAX_FRIENDSHIP, battleWins: BATTLE_BOND_WINS - 1 }), false);
  assert.equal(canBattleBond({ friendship: MAX_FRIENDSHIP - 1, battleWins: BATTLE_BOND_WINS }), false);
  assert.equal(canBattleBond({ friendship: MAX_FRIENDSHIP, battleWins: BATTLE_BOND_WINS }), true);
});

test('PvP: only the unlock items and fusion partners the player has travel with the team, and give the same forms on the other phone', () => {
  const bag = ['washing_machine', 'tera_orb', 'potion', 'dna_splicers'];
  const unlocks = collectFormUnlocks(SPECIES, (id) => bag.includes(id), (id) => ['zekrom', 'pikachu'].includes(id));
  assert.deepEqual(unlocks.items.sort(), ['dna_splicers', 'tera_orb', 'washing_machine']);
  assert.deepEqual(unlocks.species, ['zekrom']);
  const remote = { speciesData: SPECIES, pixelmonIdOf: (key) => PIXELMON_ID[key], ...formUnlockAnswers(unlocks) };
  const local = contextWith({ bag, owned: ['zekrom', 'pikachu'] });
  for (const [family, current] of [[['rotom', 'rotomheat', 'rotomwash'], 'rotom'], [['kyurem', 'kyuremblack', 'kyuremwhite'], 'kyurem']]) {
    assert.deepEqual(filterUnlockedForms(family, current, {}, remote), filterUnlockedForms(family, current, {}, local));
  }
  assert.equal(canUseStellar(remote), true);
});
