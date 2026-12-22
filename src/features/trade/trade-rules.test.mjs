import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTradedMon, sanitizeTradedItems, sanitizeTradedMoney } from './trade-rules.js';

const tables = {
  species: { pikachu: { name: 'Pikachu' }, venusaur_mega: { name: 'Mega Venusaur', megaFrom: 'venusaur' } },
  moves: { spark: {}, quick_attack: {}, tackle: {}, growl: {}, tail_whip: {} },
  items: {
    oran_berry: { hold: true },
    potion: { use: true },
    venusaurite: { mega: { venusaur: 'venusaur_mega' } },
    bicycle: { key: true },
    master_ball: { ball: 255 },
  },
  maxMoves: 4,
};

const validMon = {
  uid: 'p123', species: 'pikachu', level: 12, xp: 999999, hp: -5, moves: ['spark', 'quick_attack'],
  nickname: '<img onerror=alert(1)>', item: 'oran_berry', shiny: true, gmaxFactor: true, gender: 'female', nature: 'timid',
  ivs: { hp: 31 }, evs: { atk: 252 }, status: 'burn', ball: 'master_ball',
};

test('keeps the valid fields and drops uid, nickname, hp, xp and status', () => {
  assert.deepEqual(sanitizeTradedMon(validMon, tables), {
    species: 'pikachu', level: 12, moves: ['spark', 'quick_attack'], item: 'oran_berry',
    shiny: true, gmaxFactor: true, gender: 'female', nature: 'timid', ivs: { hp: 31 }, evs: { atk: 252 }, ball: 'master_ball',
  });
});

test('carries the look (Unown letter, Furfrou trim and when it grows back) for the Pokémon to check', () => {
  const mon = sanitizeTradedMon({ ...validMon, look: 'heart', lookUntil: 1800000000000 }, tables);
  assert.equal(mon.look, 'heart');
  assert.equal(mon.lookUntil, 1800000000000);
  assert.equal(sanitizeTradedMon({ ...validMon, look: null }, tables).look, null);
  const bad = sanitizeTradedMon({ ...validMon, look: { evil: true }, lookUntil: 'soon' }, tables);
  assert.equal('look' in bad, false);
  assert.equal('lookUntil' in bad, false);
});

test('keeps the ball it was caught in only if it is a real ball', () => {
  assert.equal(sanitizeTradedMon({ ...validMon, ball: 'potion' }, tables).ball, undefined);
  assert.equal(sanitizeTradedMon({ ...validMon, ball: 'toString' }, tables).ball, undefined);
});

test('reads a JSON string and rejects broken JSON', () => {
  assert.equal(sanitizeTradedMon(JSON.stringify(validMon), tables).species, 'pikachu');
  assert.equal(sanitizeTradedMon('{not json', tables), null);
  assert.equal(sanitizeTradedMon('null', tables), null);
});

test('rejects unknown, inherited and Mega species', () => {
  for (const species of ['mewthree', '__proto__', 'constructor', 'venusaur_mega', undefined]) {
    assert.equal(sanitizeTradedMon({ ...validMon, species }, tables), null, String(species));
  }
});

test('rejects levels outside 1..100', () => {
  for (const level of [0, 101, 5.5, '10', null]) {
    assert.equal(sanitizeTradedMon({ ...validMon, level }, tables), null, String(level));
  }
});

test('keeps only known moves, without repeats, up to the move limit', () => {
  const moves = ['spark', 'spark', 'hyper_beam', 'toString', 'quick_attack', 'tackle', 'growl', 'tail_whip'];
  assert.deepEqual(sanitizeTradedMon({ ...validMon, moves }, tables).moves, ['spark', 'quick_attack', 'tackle', 'growl']);
  assert.equal(sanitizeTradedMon({ ...validMon, moves: ['hyper_beam'] }, tables), null);
  assert.equal(sanitizeTradedMon({ ...validMon, moves: 'spark' }, tables), null);
});

test('keeps a held item only if it can be held', () => {
  assert.equal(sanitizeTradedMon({ ...validMon, item: 'venusaurite' }, tables).item, 'venusaurite');
  assert.equal(sanitizeTradedMon({ ...validMon, item: 'potion' }, tables).item, null);
  assert.equal(sanitizeTradedMon({ ...validMon, item: 'master_key' }, tables).item, null);
});

test('leaves bad gender, nature and IVs for the Pokémon to roll again', () => {
  const mon = sanitizeTradedMon({ ...validMon, gender: 'robot', nature: 5, ivs: null, shiny: 'yes' }, tables);
  assert.equal(mon.gender, undefined);
  assert.equal(mon.nature, undefined);
  assert.equal(mon.ivs, undefined);
  assert.equal(mon.shiny, false);
});

test('items: keeps real non-key items with whole positive counts', () => {
  const raw = { oran_berry: 3, potion: 0, venusaurite: 1.5, bicycle: 1, master_key: 2, __proto__: { potion: 9 }, constructor: 1 };
  assert.deepEqual(sanitizeTradedItems(raw, tables.items), { oran_berry: 3 });
  assert.deepEqual(sanitizeTradedItems(null, tables.items), {});
  assert.deepEqual(sanitizeTradedItems(['potion'], tables.items), {});
  assert.deepEqual(sanitizeTradedItems({ potion: 1000 }, tables.items), {});
});

test('money: keeps whole positive amounts up to the limit', () => {
  assert.equal(sanitizeTradedMoney(1500), 1500);
  for (const raw of [undefined, null, 0, -5, 1.5, '1500', NaN, 10000000]) assert.equal(sanitizeTradedMoney(raw), 0);
});

test('Arceus keeps only a type from a Plate it has used, and a fused form keeps only the right partner', () => {
  const formTables = {
    ...tables,
    species: {
      ...tables.species,
      arceus: { name: 'Arceus', changeForms: ['arceus_fire'] }, arceus_fire: { name: 'Arceus', formOf: 'arceus', formItem: 'flame_plate' },
      kyurem: { name: 'Kyurem', changeForms: ['kyurem_black'] },
      kyurem_black: { name: 'Kyurem', formOf: 'kyurem', formItem: 'dna_splicers', fusePartner: 'zekrom' }, zekrom: { name: 'Zekrom' },
    },
    items: { ...tables.items, flame_plate: { hold: true, use: true, remembered: true, forms: ['Arceus-Fire'] }, dna_splicers: { key: true, use: true, forms: ['Kyurem-Black'] } },
  };
  const arceus = { ...validMon, species: 'arceus_fire', usedFormItems: ['flame_plate'] };
  assert.equal(sanitizeTradedMon(arceus, formTables).species, 'arceus_fire');
  assert.deepEqual(sanitizeTradedMon(arceus, formTables).usedFormItems, ['flame_plate']);
  assert.equal(sanitizeTradedMon({ ...arceus, usedFormItems: ['dna_splicers', 'constructor', 'oran_berry'] }, formTables).species, 'arceus');
  assert.equal(sanitizeTradedMon({ ...arceus, usedFormItems: 'flame_plate' }, formTables).usedFormItems, undefined);
  assert.equal(sanitizeTradedMon({ ...validMon, species: 'arceus', item: 'flame_plate' }, formTables).species, 'arceus');

  const zekrom = { ...validMon, species: 'zekrom' };
  const fused = sanitizeTradedMon({ ...validMon, species: 'kyurem_black', fusedWith: zekrom }, formTables);
  assert.equal(fused.species, 'kyurem_black');
  assert.equal(fused.fusedWith.species, 'zekrom');
  assert.equal(sanitizeTradedMon({ ...validMon, species: 'kyurem_black' }, formTables).species, 'kyurem');
  assert.equal(sanitizeTradedMon({ ...validMon, species: 'kyurem_black', fusedWith: validMon }, formTables).species, 'kyurem');
  assert.equal(sanitizeTradedMon({ ...validMon, fusedWith: zekrom }, formTables).fusedWith, undefined);
});
