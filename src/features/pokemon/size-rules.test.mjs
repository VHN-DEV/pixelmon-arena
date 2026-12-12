import test from 'node:test';
import assert from 'node:assert/strict';
import { findMapHeightRatio, TRAINER_HEIGHT_M, MIN_MAP_HEIGHT_RATIO, MAX_MAP_HEIGHT_RATIO } from './size-rules.js';

test('map size follows real height next to the trainer', () => {
  assert.equal(findMapHeightRatio(TRAINER_HEIGHT_M), 1);
  assert.equal(findMapHeightRatio(0.4), 0.5);   // Pikachu: half the trainer
  const pikachu = findMapHeightRatio(0.4), charizard = findMapHeightRatio(1.7), tyranitar = findMapHeightRatio(2), onix = findMapHeightRatio(8.8);
  assert.ok(pikachu < charizard && charizard < tyranitar && tyranitar < onix);
  assert.ok(onix > 2);
});

test('tiny and giant species stay on screen', () => {
  assert.equal(findMapHeightRatio(0.1), MIN_MAP_HEIGHT_RATIO);   // Joltik
  assert.equal(findMapHeightRatio(14.5), MAX_MAP_HEIGHT_RATIO);  // Wailord
  assert.equal(findMapHeightRatio(20), MAX_MAP_HEIGHT_RATIO);    // Eternatus
});
