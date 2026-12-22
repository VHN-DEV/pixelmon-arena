import test from 'node:test';
import assert from 'node:assert/strict';
import { findFormBase, listFormFamily, findLegalForm, listItemForms, listRememberedForms } from './form-rules.js';

// Bảng loài và món thu nhỏ theo dạng roster.js / game-data.js
const SPECIES = {
  rotom: { changeForms: ['rotom_heat', 'rotom_wash'] },
  rotom_heat: { formOf: 'rotom', formItem: 'microwave_oven' },
  rotom_wash: { formOf: 'rotom', formItem: 'washing_machine' },
  deoxys: { changeForms: ['deoxys_attack', 'deoxys_speed'] },
  deoxys_attack: { formOf: 'deoxys', formItem: 'meteorite' },
  deoxys_speed: { formOf: 'deoxys', formItem: 'meteorite' },
  arceus: { changeForms: ['arceus_fire', 'arceus_water'] },
  arceus_fire: { formOf: 'arceus', formItem: 'flame_plate' },
  arceus_water: { formOf: 'arceus', formItem: 'splash_plate' },
  silvally: { changeForms: ['silvally_fire'] },
  silvally_fire: { formOf: 'silvally', formItem: 'fire_memory' },
  kyurem: { changeForms: ['kyurem_black', 'kyurem_white'] },
  kyurem_black: { formOf: 'kyurem', formItem: 'dna_splicers', fusePartner: 'zekrom' },
  kyurem_white: { formOf: 'kyurem', formItem: 'dna_splicers', fusePartner: 'reshiram' },
  zekrom: {},
  oricorio: { changeForms: ['oricorio_pom_pom'], formItem: 'red_nectar' },
  oricorio_pom_pom: { formOf: 'oricorio', formItem: 'yellow_nectar' },
  keldeo: { changeForms: ['keldeo_resolute'] },
  keldeo_resolute: { formOf: 'keldeo', requiredMove: 'secret_sword' },
  pumpkaboo: { birthForms: [['pumpkaboo_small', 0.3]] },
  pumpkaboo_small: { formOf: 'pumpkaboo' },
  pikachu: {},
};
const ITEMS = {
  microwave_oven: { key: true, use: true }, washing_machine: { key: true, use: true }, meteorite: { key: true, use: true }, dna_splicers: { key: true, use: true },
  red_nectar: { use: true }, yellow_nectar: { use: true },
  flame_plate: { hold: true, use: true, remembered: true }, splash_plate: { hold: true, use: true, remembered: true },
  fire_memory: { hold: true }, leftovers: { hold: true },
};

test('a switchable form belongs to its base species; other species, even birth forms, stand alone', () => {
  assert.equal(findFormBase(SPECIES, 'rotom_heat'), 'rotom');
  assert.equal(findFormBase(SPECIES, 'rotom'), 'rotom');
  assert.equal(findFormBase(SPECIES, 'pumpkaboo_small'), 'pumpkaboo_small');
  assert.deepEqual(listFormFamily(SPECIES, 'rotom_wash'), ['rotom', 'rotom_heat', 'rotom_wash']);
  assert.deepEqual(listFormFamily(SPECIES, 'pikachu'), ['pikachu']);
});

test('a held-item form always matches the item it holds', () => {
  const silvally = (species, item) => findLegalForm(SPECIES, ITEMS, { species, item, moves: [] });
  assert.equal(silvally('silvally', 'fire_memory'), 'silvally_fire');
  assert.equal(silvally('silvally_fire', null), 'silvally');
  assert.equal(silvally('silvally_fire', 'leftovers'), 'silvally');
});

test('Arceus keeps the type picked among the Plates it has used; holding a Plate does not change it', () => {
  const arceus = (species, item, usedFormItems) => findLegalForm(SPECIES, ITEMS, { species, item, moves: [], usedFormItems });
  assert.equal(arceus('arceus', 'flame_plate', []), 'arceus');
  assert.equal(arceus('arceus_fire', null, ['flame_plate']), 'arceus_fire');
  assert.equal(arceus('arceus_fire', 'splash_plate', ['flame_plate', 'splash_plate']), 'arceus_fire');
  assert.equal(arceus('arceus_fire', 'flame_plate', []), 'arceus');
  assert.equal(arceus('arceus_water', null, ['flame_plate']), 'arceus');
  assert.deepEqual(listRememberedForms(SPECIES, ITEMS, 'arceus_fire', ['splash_plate']), ['arceus', 'arceus_water']);
  assert.equal(listRememberedForms(SPECIES, ITEMS, 'rotom', []), null);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'arceus', 'flame_plate'), ['arceus_fire']);
});

test('Keldeo is Resolute only while it knows Secret Sword', () => {
  const keldeo = (species, moves) => findLegalForm(SPECIES, ITEMS, { species, item: null, moves });
  assert.equal(keldeo('keldeo', ['secret_sword', 'surf']), 'keldeo_resolute');
  assert.equal(keldeo('keldeo_resolute', ['surf']), 'keldeo');
});

test('a fused form needs its partner inside; forms changed by key items or nectar stay as they are', () => {
  assert.equal(findLegalForm(SPECIES, ITEMS, { species: 'kyurem_black', item: null, moves: [], partner: 'zekrom' }), 'kyurem_black');
  assert.equal(findLegalForm(SPECIES, ITEMS, { species: 'kyurem_black', item: null, moves: [] }), 'kyurem');
  assert.equal(findLegalForm(SPECIES, ITEMS, { species: 'rotom_heat', item: 'leftovers', moves: [] }), 'rotom_heat');
  assert.equal(findLegalForm(SPECIES, ITEMS, { species: 'oricorio_pom_pom', item: null, moves: [] }), 'oricorio_pom_pom');
  assert.equal(findLegalForm(SPECIES, ITEMS, { species: 'pumpkaboo_small', item: null, moves: [] }), 'pumpkaboo_small');
});

test('a key item switches between its forms and back to the base, as often as you like', () => {
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'deoxys', 'meteorite'), ['deoxys_attack', 'deoxys_speed']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'deoxys_attack', 'meteorite'), ['deoxys', 'deoxys_speed']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'pikachu', 'meteorite'), []);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'silvally', 'fire_memory'), []);
});

test('Rotom enters the appliance it is given and leaves it when given the same one again', () => {
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'rotom', 'microwave_oven'), ['rotom_heat']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'rotom_heat', 'washing_machine'), ['rotom_wash']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'rotom_heat', 'microwave_oven'), ['rotom']);
});

test('a fused Pokémon can only be separated, not turned straight into the other fusion', () => {
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'kyurem', 'dna_splicers'), ['kyurem_black', 'kyurem_white']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'kyurem_black', 'dna_splicers'), ['kyurem']);
});

test('a nectar changes Oricorio into its own style only, including the base Baile style', () => {
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'oricorio', 'yellow_nectar'), ['oricorio_pom_pom']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'oricorio_pom_pom', 'red_nectar'), ['oricorio']);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'oricorio_pom_pom', 'yellow_nectar'), []);
  assert.deepEqual(listItemForms(SPECIES, ITEMS, 'oricorio', 'red_nectar'), []);
});
