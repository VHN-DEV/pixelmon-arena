import test from 'node:test';
import assert from 'node:assert/strict';
import { GMAX_MOVES, findMaxPower, toMaxMove } from './max-move-rules.js';

const flamethrower = { name: 'Flamethrower', type: 'fire', power: 90, kind: 'projectile', special: true, speed: 500, status: { kind: 'burn', chance: 0.1 } };
const crossChop = { name: 'Cross Chop', type: 'fighting', power: 100, kind: 'melee', critRatio: 2, recoil: 0 };
const neverCalled = () => assert.fail('rng is only for moves that pick a status');

test('Max Move power follows the original table, lower for Fighting and Poison', () => {
  assert.equal(findMaxPower(40, 'normal'), 90);
  assert.equal(findMaxPower(90, 'fire'), 130);
  assert.equal(findMaxPower(120, 'water'), 140);
  assert.equal(findMaxPower(150, 'dragon'), 150);
  assert.equal(findMaxPower(100, 'fighting'), 90);
  assert.equal(findMaxPower(60, 'poison'), 80);
});

test('a move becomes the Max Move of its type, keeping its shape but not its own side effects', () => {
  const move = toMaxMove(flamethrower, null, neverCalled);
  assert.equal(move.name, 'Max Flare');
  assert.equal(move.power, 130);
  assert.equal(move.maxWeather, 'sun');
  assert.equal(move.kind, 'projectile');
  assert.equal(move.status, undefined);
  assert.deepEqual(toMaxMove(crossChop, null, neverCalled).selfStats, { chance: 1, boosts: { atk: 1 } });
});

test('status moves become Max Guard', () => {
  const move = toMaxMove({ name: 'Swords Dance', type: 'normal', power: 0, kind: 'buff', boosts: { atk: 2 } }, null, neverCalled);
  assert.equal(move.name, 'Max Guard');
  assert.equal(move.kind, 'protect');
});

test('only moves of the G-Max type become the signature G-Max move', () => {
  assert.equal(toMaxMove(flamethrower, GMAX_MOVES.charizard, neverCalled).name, 'G-Max Wildfire');
  assert.equal(toMaxMove({ ...flamethrower, type: 'dragon', name: 'Dragon Pulse' }, GMAX_MOVES.charizard, neverCalled).name, 'Max Wyrmwind');
  assert.equal(toMaxMove({ ...flamethrower, power: 40 }, GMAX_MOVES.cinderace, neverCalled).power, 160);
});

test('G-Max Befuddle picks one of its statuses with the battle rng', () => {
  const move = toMaxMove({ name: 'Bug Buzz', type: 'bug', power: 90, kind: 'area' }, GMAX_MOVES.butterfree, () => 0.99);
  assert.deepEqual(move.status, { kind: 'sleep', chance: 1 });
  assert.equal(move.foeStats, undefined);
});
