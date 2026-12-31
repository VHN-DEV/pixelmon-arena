import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePbInputs, seededRandom, runSeeded } from './pb-pvp.js';

test('inputs from the other phone keep only the battle screen commands, in their own shape', () => {
  const raw = [
    { kind: 'move', name: 'Thunderbolt', cancel: true, extra: 1 }, { kind: 'move', name: 7 }, { kind: 'switch', to: 2 }, { kind: 'switch', to: 3 },
    { kind: 'steer', dir: 8 }, { kind: 'steer', dir: 1.5 }, { kind: 'manual', on: 'yes' }, { kind: 'forfeit', side: 0 }, { kind: 'mega' }, null,
  ];
  assert.deepEqual(sanitizePbInputs(raw.slice(0, 8), 3), [
    { kind: 'move', name: 'Thunderbolt', cancel: true }, { kind: 'switch', to: 2 }, { kind: 'steer', dir: 8 }, { kind: 'manual', on: false }, { kind: 'forfeit' },
  ]);
  assert.deepEqual(sanitizePbInputs(raw, 3).at(-1), { kind: 'forfeit' }, 'at most 8 inputs a step');
  assert.deepEqual(sanitizePbInputs('move', 3), []);
});

test('the seeded random gives both phones the same numbers, and Math.random comes back afterwards', () => {
  const a = seededRandom(42), b = seededRandom(42);
  const numbers = Array.from({ length: 5 }, () => a());
  assert.deepEqual(numbers, Array.from({ length: 5 }, () => b()));
  assert.ok(numbers.every((n) => n >= 0 && n < 1));
  const realRandom = Math.random;
  const rolled = runSeeded(seededRandom(42), () => [Math.random(), Math.random()]);
  assert.deepEqual(rolled, numbers.slice(0, 2));
  assert.equal(Math.random, realRandom);
  assert.throws(() => runSeeded(seededRandom(1), () => { throw new Error('boom'); }));
  assert.equal(Math.random, realRandom, 'restored after an error too');
});
