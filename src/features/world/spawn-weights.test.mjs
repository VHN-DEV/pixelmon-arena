import test from 'node:test';
import assert from 'node:assert/strict';
import { findRegionSpawnWeight, OTHER_GENERATION_WEIGHT } from './spawn-weights.js';

test('each region favours its own generation', () => {
  assert.equal(findRegionSpawnWeight(1, 1), 1);
  assert.equal(findRegionSpawnWeight(2, 1), OTHER_GENERATION_WEIGHT);
  assert.equal(findRegionSpawnWeight(2, 2), 1);
  assert.equal(findRegionSpawnWeight(7, 2), OTHER_GENERATION_WEIGHT);
  assert.ok(OTHER_GENERATION_WEIGHT > 0 && OTHER_GENERATION_WEIGHT < 1);
});

test('a region without a generation weighs every species the same', () => {
  assert.equal(findRegionSpawnWeight(4, 99), 1);
});
