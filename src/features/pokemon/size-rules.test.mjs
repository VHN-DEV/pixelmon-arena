import test from 'node:test';
import assert from 'node:assert/strict';
import { findMapHeightRatio, TRAINER_HEIGHT_M, MIN_MAP_HEIGHT_RATIO, MAX_MAP_HEIGHT_RATIO } from './size-rules.js';

test('map size follows real height next to the trainer', () => {
  assert.equal(findMapHeightRatio(TRAINER_HEIGHT_M), 1);
  const pikachu = findMapHeightRatio(0.4), charizard = findMapHeightRatio(1.7), tyranitar = findMapHeightRatio(2), onix = findMapHeightRatio(8.8);
  assert.ok(pikachu > 0.3 && pikachu < 0.4);   // Pikachu: about a third of the trainer, as in the anime
  assert.ok(Math.abs(charizard - 1) < 0.1);    // Charizard: about as tall as the trainer
  assert.ok(pikachu < charizard && charizard < tyranitar && tyranitar < onix);
  assert.ok(onix > 3);
});

test('tiny and giant species stay on screen', () => {
  assert.equal(findMapHeightRatio(0.1), MIN_MAP_HEIGHT_RATIO);   // Joltik
  assert.equal(findMapHeightRatio(14.5), MAX_MAP_HEIGHT_RATIO);  // Wailord
  assert.equal(findMapHeightRatio(20), MAX_MAP_HEIGHT_RATIO);    // Eternatus
});
