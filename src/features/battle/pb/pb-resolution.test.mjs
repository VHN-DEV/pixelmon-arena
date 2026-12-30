import test from 'node:test';
import assert from 'node:assert/strict';
import { nextAutoLevel, SCALES } from './pb-resolution.js';

test('Auto keeps the resolution while the device holds about 50 fps', () => {
  assert.equal(nextAutoLevel(0, 58), 0);
  assert.equal(nextAutoLevel(1, 50), 1);
});

test('Auto steps down one level at a time while it is slow, never below the last level', () => {
  assert.equal(nextAutoLevel(0, 30), 1);
  assert.equal(nextAutoLevel(1, 40), 2);
  assert.equal(SCALES[nextAutoLevel(SCALES.length - 1, 10)], 0.5);
});
