import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTradedMon, sanitizeTradedItems, sanitizeTradedMoney } from './trade-rules.js';

const tables = {
  species: { pikachu: { name: 'Pikachu' }, venusaur_mega: { name: 'Mega Venusaur', megaFrom: 'venusaur' } },
  moves: { spark: {}, quick_attack: {}, tackle: {}, growl: {}, tail_whip: {} },
  items: {
    oran_berry: { hold: true },
    potion: { use: true },
    venusaurite: { mega: 'venusaur_mega' },
    bicycle: { key: true },
    master_ball: { ball: 255 },
  },
  maxMoves: 4,
};

const validMon = {
  uid: 'p123', species: 'pikachu', level: 12, xp: 999999, hp: -5, moves: ['spark', 'quick_attack'],
  nickname: '<img onerror=alert(1)>', item: 'oran_berry', shiny: true, gender: 'female', nature: 'timid',
  ivs: { hp: 31 }, evs: { atk: 252 }, status: 'burn', ball: 'master_ball',
};

test('keeps the valid fields and drops uid, nickname, hp, xp and status', () => {
  assert.deepEqual(sanitizeTradedMon(validMon, tables), {
    species: 'pikachu', level: 12, moves: ['spark', 'quick_attack'], item: 'oran_berry',
    shiny: true, gender: 'female', nature: 'timid', ivs: { hp: 31 }, evs: { atk: 252 }, ball: 'master_ball',
  });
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
