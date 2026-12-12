import test from 'node:test';
import assert from 'node:assert/strict';
import { groupDexEntries, findEntryStatus, countDex, filterDex, pageOf, normalizeSearch, GENERATION_REGIONS } from './dex-rules.js';

const species = {
  bulbasaur: { dex: 1, gen: 1, name: 'Bulbasaur', types: ['grass', 'poison'] },
  raichu: { dex: 26, gen: 1, name: 'Raichu', types: ['electric'] },
  raichu_alola: { dex: 26, gen: 7, name: 'Raichu (Alola)', types: ['electric', 'psychic'] },
  flabebe: { dex: 669, gen: 6, name: 'Flabébé', types: ['fairy'] },
  mewtwo: { dex: 150, gen: 1, name: 'Mewtwo', types: ['psychic'], legendary: true },
  charmander: { dex: 4, gen: 1, name: 'Charmander', types: ['fire'] },
};
const typeNames = { grass: 'Cỏ', poison: 'Độc', electric: 'Điện', psychic: 'Siêu linh', fairy: 'Tiên', fire: 'Lửa' };
const entries = groupDexEntries(species);
const ids = list => list.map(entry => entry.id);

test('one entry per Pokédex number, the first form is the base', () => {
  assert.deepEqual(ids(entries), ['bulbasaur', 'charmander', 'raichu', 'mewtwo', 'flabebe']);
  assert.deepEqual(entries.find(entry => entry.dex === 26).forms, ['raichu', 'raichu_alola']);
  assert.equal(GENERATION_REGIONS.length, 9);
});

test('seeing or catching any form counts for the species', () => {
  const raichu = entries.find(entry => entry.dex === 26);
  assert.equal(findEntryStatus(raichu, new Set(['raichu_alola']), new Set()), 'seen');
  assert.equal(findEntryStatus(raichu, new Set(), new Set(['raichu_alola'])), 'caught');
  assert.equal(findEntryStatus(raichu, new Set(['bulbasaur']), new Set()), 'unknown');
  const stats = countDex(entries, species, new Set(['raichu', 'charmander']), new Set(['raichu_alola', 'mewtwo']));
  assert.deepEqual(stats, { total: 5, caught: 2, seen: 3, legendTotal: 1, legendCaught: 1 });
});

test('filters by status and generation of the base form', () => {
  const seen = new Set(['bulbasaur', 'charmander']), caught = new Set(['bulbasaur']);
  const pick = filter => ids(filterDex(entries, species, filter, seen, caught, typeNames));
  assert.deepEqual(pick({ status: 'caught' }), ['bulbasaur']);
  assert.deepEqual(pick({ status: 'seen' }), ['charmander']);
  assert.deepEqual(pick({ status: 'missing' }), ['raichu', 'mewtwo', 'flabebe']);
  assert.deepEqual(pick({ legendary: true }), ['mewtwo']);
  assert.deepEqual(pick({ legendary: true, status: 'caught' }), [], 'combines with the status');
  assert.deepEqual(pick({ gen: 6 }), ['flabebe']);
  assert.deepEqual(pick({ gen: 7 }), [], 'Alolan Raichu sits under Raichu, a Kanto Pokémon');
});

test('search by name without accents, by type in either language, or by number; never reveals unseen Pokémon', () => {
  const seen = new Set(['bulbasaur', 'raichu', 'flabebe', 'charmander']), caught = new Set();
  const find = query => ids(filterDex(entries, species, { query }, seen, caught, typeNames));
  assert.deepEqual(find('flabebe'), ['flabebe']);
  assert.deepEqual(find('  CHAR '), ['charmander']);
  assert.deepEqual(find('lua'), ['charmander']);
  assert.deepEqual(find('fire'), ['charmander']);
  assert.deepEqual(find('#26'), ['raichu']);
  assert.deepEqual(find('150'), ['mewtwo'], 'a number finds the entry even when unseen, like the games');
  assert.deepEqual(find('mewtwo'), [], 'unseen names stay hidden');
  assert.deepEqual(find('alola'), [], 'an unseen form does not give itself away');
  assert.deepEqual(find('sieu'), [], 'Psychic only on the unseen Alolan form');
  assert.equal(normalizeSearch('Đá Lửa'), 'da lua');
});

test('pages clamp to the available range', () => {
  const list = Array.from({ length: 100 }, (_, i) => i);
  assert.deepEqual(pageOf(list, 1, 48).items.length, 48);
  assert.deepEqual([pageOf(list, 3, 48).items.length, pageOf(list, 3, 48).pages], [4, 3]);
  assert.equal(pageOf(list, 9, 48).page, 3);
  assert.equal(pageOf(list, 0, 48).page, 1);
  assert.deepEqual(pageOf([], 1, 48), { items: [], page: 1, pages: 1 });
});
