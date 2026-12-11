import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeProfile, sanitizeCommand, sanitizePlayerName } from './pvp-rules.js';

const tables = {
  species: { pikachu: { name: 'Pikachu' }, venusaur_mega: { name: 'Mega Venusaur', megaFrom: 'venusaur' } },
  moves: { spark: {}, quick_attack: {} },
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
  assert.equal(profile.trainer, 'leaf');
});

test('drops broken Pokémon, caps the team and rejects a team with nothing usable', () => {
  const good = { species: 'pikachu', level: 5, moves: ['spark'] };
  const profile = sanitizeProfile({ name: 'x', trainer: 'nobody', team: [good, { species: 'missingno', level: 5, moves: ['spark'] }, ...Array(9).fill(good)] }, tables);
  assert.equal(profile.team.length, 5);   // 6 đầu tiên, bỏ 1 con không có thật
  assert.equal(profile.trainer, 'red');
  assert.equal(sanitizeProfile({ name: 'x', team: [{ species: 'venusaur_mega', level: 50, moves: ['spark'] }] }, tables), null);
  assert.equal(sanitizeProfile({ name: 'x', team: 'pikachu' }, tables), null);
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
