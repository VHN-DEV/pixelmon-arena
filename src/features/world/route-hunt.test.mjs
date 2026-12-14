import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HUNT_LEVEL_MARGIN, RISKY_BUDDY_HP, THROW_AT_HP,
  findHitDamage, findHuntCatchChance, isWorthHunting, pickHuntBall, shouldThrow,
} from './route-hunt.js';

test('trainers leave alone wild Pokémon much stronger than their own', () => {
  assert.equal(isWorthHunting(10, 10 + HUNT_LEVEL_MARGIN), true);
  assert.equal(isWorthHunting(10, 11 + HUNT_LEVEL_MARGIN), false);
});

test('a stronger Pokémon hits harder, within limits', () => {
  const even = findHitDamage(10, 10, () => 0.5);
  assert.ok(findHitDamage(20, 10, () => 0.5) > even);
  assert.ok(findHitDamage(10, 20, () => 0.5) < even);
  assert.equal(findHitDamage(100, 1, () => 0.5), findHitDamage(40, 10, () => 0.5));   // level edge capped
});

test('they throw once the wild one is weak, or when their own is about to fall', () => {
  assert.equal(shouldThrow(1, 1), false);
  assert.equal(shouldThrow(THROW_AT_HP, 1), true);
  assert.equal(shouldThrow(0.8, RISKY_BUDDY_HP), true);
  // their own would not survive the wild one's hardest hit
  assert.equal(shouldThrow(0.8, 0.4, findHitDamage(13, 8, () => 1)), true);
  assert.equal(shouldThrow(0.8, 0.4, findHitDamage(8, 13, () => 1)), false);
});

test('the ball fits the prey', () => {
  assert.equal(pickHuntBall(5, false), 'poke_ball');
  assert.equal(pickHuntBall(20, false), 'great_ball');
  assert.equal(pickHuntBall(5, true), 'ultra_ball');
  assert.equal(pickHuntBall(40, false), 'ultra_ball');
});

test('lower HP and better balls catch more often, never for certain', () => {
  assert.ok(findHuntCatchChance(0.2, 1, false) > findHuntCatchChance(1, 1, false));
  assert.ok(findHuntCatchChance(0.5, 2, false) > findHuntCatchChance(0.5, 1, false));
  assert.ok(findHuntCatchChance(0.5, 1, true) < findHuntCatchChance(0.5, 1, false));
  assert.ok(findHuntCatchChance(0, 100, false) < 1);
});
