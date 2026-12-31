import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeProfile, sanitizeCommand, sanitizePlayerName, sanitizeOrder } from './pvp-rules.js';

const tables = {
  species: {
    pichu: { name: 'Pichu', learnset: [[1, 'thunder_shock']], evolutions: [{ into: 'pikachu' }] },
    pikachu: { name: 'Pikachu', learnset: [[1, 'spark'], [10, 'quick_attack'], [40, 'thunder']], tms: ['surf'] },
    venusaur_mega: { name: 'Mega Venusaur', megaFrom: 'venusaur' },
  },
  moves: { spark: {}, quick_attack: {}, thunder_shock: {}, thunder: {}, hydro_pump: {}, surf: {} },
  items: { oran_berry: { hold: true }, potion: { use: true } },
  maxMoves: 4,
  natures: { hardy: {}, timid: {} },
  statKeys: ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'],
  maxIv: 31,
  partySize: 6,
  trainerKeys: ['red', 'leaf'],
};

test('fills missing IVs, nature and gender with fixed values so both phones build the same Pokémon', () => {
  const profile = sanitizeProfile({ name: 'Nam', trainer: 'leaf', team: [{ species: 'pikachu', level: 30, moves: ['spark'], ivs: { hp: 31, atk: 99 }, nature: 'bogus' }] }, tables);
  assert.deepEqual(profile.team[0].ivs, { hp: 31, atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 });
  assert.equal(profile.team[0].nature, 'hardy');
  assert.equal(profile.team[0].gender, null);
  assert.equal(profile.team[0].look, null, 'the original look, not a random one');
  assert.equal(profile.team[0].friendship, 0);
  assert.equal(profile.trainer, 'leaf');
});

test('carries friendship (0-100) so a Pokémon at full friendship can Mega Evolve without a stone on both phones', () => {
  const read = (friendship) => sanitizeProfile({ name: 'x', team: [{ species: 'pikachu', level: 5, moves: ['spark'], friendship }] }, tables).team[0].friendship;
  assert.equal(read(100), 100);
  assert.equal(read(42.36), 42.4);
  assert.equal(read(250), 100);
  assert.equal(read('max'), 0);
});

test('drops broken Pokémon, caps the team and rejects a team with nothing usable', () => {
  const good = { species: 'pikachu', level: 5, moves: ['spark'] };
  const profile = sanitizeProfile({ name: 'x', trainer: 'nobody', team: [good, { species: 'missingno', level: 5, moves: ['spark'] }, ...Array(9).fill(good)] }, tables);
  assert.equal(profile.team.length, 5);   // 6 đầu tiên, bỏ 1 con không có thật
  assert.equal(profile.trainer, 'red');
  assert.equal(sanitizeProfile({ name: 'x', team: [{ species: 'venusaur_mega', level: 50, moves: ['spark'] }] }, tables), null);
  assert.equal(sanitizeProfile({ name: 'x', team: 'pikachu' }, tables), null);
});

test('keeps only moves the species line learns by its level', () => {
  const read = (level, moves) => sanitizeProfile({ name: 'x', team: [{ species: 'pikachu', level, moves }] }, tables).team[0].moves;
  // chiêu của loài khác và chiêu chưa tới cấp bị bỏ; chiêu của dạng trước khi tiến hoá vẫn giữ
  assert.deepEqual(read(30, ['hydro_pump', 'thunder', 'quick_attack', 'thunder_shock']), ['quick_attack', 'thunder_shock']);
  // không còn chiêu hợp lệ nào thì lấy các chiêu mới nhất học được tới cấp đó
  assert.deepEqual(read(5, ['hydro_pump']), ['thunder_shock', 'spark']);
  // chiêu dạy bằng đĩa TM giữ ở mọi cấp
  assert.deepEqual(read(5, ['surf', 'spark']), ['surf', 'spark']);
});

test('a battle order must use every team slot once, or the team keeps its own order', () => {
  assert.deepEqual(sanitizeOrder([2, 0, 1], 3), [2, 0, 1]);
  assert.deepEqual(sanitizeOrder([0, 0, 1], 3), [0, 1, 2]);
  assert.deepEqual(sanitizeOrder([0, 1], 3), [0, 1, 2]);
  assert.deepEqual(sanitizeOrder([0, 1, 5], 3), [0, 1, 2]);
  assert.deepEqual(sanitizeOrder([1.5, 0, 1], 3), [0, 1, 2]);
  assert.deepEqual(sanitizeOrder('0,1,2', 3), [0, 1, 2]);
});

test('strips HTML characters from player names', () => {
  assert.equal(sanitizePlayerName('<img src=x onerror=alert(1)>'), 'img src=x on');
  assert.equal(sanitizePlayerName('Nam Võ'), 'Nam Võ');
  assert.equal(sanitizePlayerName(' <> '), 'Trainer');
  assert.equal(sanitizePlayerName(42), 'Trainer');
});

test('commands keep only known actions and a stick no longer than 1', () => {
  const command = sanitizeCommand({ x: 1, y: 1, held: [true, 'yes', false], taps: ['move0', 'ball', 'forfeit', 'constructor'], switchTo: 2 }, 6);
  assert.deepEqual(command, { x: 0.707, y: 0.707, held: [true, false, false, false], taps: ['move0', 'forfeit'], switchTo: 2 });
  assert.deepEqual(sanitizeCommand(null, 6), { x: 0, y: 0, held: [false, false, false, false], taps: [] });
  assert.equal(sanitizeCommand({ switchTo: 6 }, 6).switchTo, undefined);
  assert.equal(Object.is(sanitizeCommand({ x: -0.0001 }, 6).x, 0), true);   // -0 thành 0
  assert.equal(sanitizeCommand({ x: NaN, y: Infinity }, 6).x, 0);
});

test('a form keeps the moves its line learned before evolving, like the game does', () => {
  const formTables = {
    ...tables,
    species: {
      ...tables.species,
      pikachu: { ...tables.species.pikachu, birthForms: [['pikachu_cap', 0.1]] },
      pikachu_cap: { name: 'Pikachu', formOf: 'pikachu', learnset: [[1, 'spark']] },
    },
  };
  const profile = sanitizeProfile({ name: 'Nam', trainer: 'red', team: [{ species: 'pikachu_cap', level: 20, moves: ['thunder_shock', 'spark'] }] }, formTables);
  assert.deepEqual(profile.team[0].moves, ['thunder_shock', 'spark']);
});

test('the form unlocks sent with a team keep only real item and species ids, once each', () => {
  const team = [{ species: 'pikachu', level: 5, moves: ['spark'], battleWins: 120 }];
  const profile = sanitizeProfile({ name: 'x', team, unlocks: { items: ['oran_berry', 'oran_berry', 'nope', 7], species: ['pichu', '<b>'] } }, tables);
  assert.deepEqual(profile.unlocks, { items: ['oran_berry'], species: ['pichu'] });
  assert.equal(profile.team[0].battleWins, 120);
  assert.deepEqual(sanitizeProfile({ name: 'x', team, unlocks: 'all' }, tables).unlocks, { items: [], species: [] });
});
