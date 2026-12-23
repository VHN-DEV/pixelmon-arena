import test from 'node:test';
import assert from 'node:assert/strict';
import { pickFloor, FIELD_KINDS } from './pb-floors.js';

const never = () => assert.fail('no spin expected');

test('wild battles get the floor arena of the place, or the water field when swimming', () => {
  assert.deepEqual(pickFloor('grass', false, never), { arena: 'grassstadium' });
  assert.deepEqual(pickFloor('forest', false, never), { arena: 'forestclearing' });
  assert.deepEqual(pickFloor('water', false, never), { arena: 'seasidedeck' });
  assert.deepEqual(pickFloor('ocean', false, never), { field: 'water' });
  assert.deepEqual(pickFloor('snow', false, never), { arena: 'frozenrink' });
  assert.deepEqual(pickFloor('volcano', false, never), { arena: 'volcaniccrater' });
  assert.deepEqual(pickFloor('shrine', false, never), { arena: 'unownruins' });
  for (const theme of ['sand', 'rock', 'cave', 'town']) assert.equal(pickFloor(theme, false, never), null, theme);
});

test('gyms fight on the field of their type, other types keep their arena', () => {
  assert.deepEqual(pickFloor('gym:water', false, never), { field: 'water' });
  assert.deepEqual(pickFloor('gym:fire', false, never), { field: 'lava' });
  assert.deepEqual(pickFloor('gym:ground', false, never), { field: 'rock' });
  assert.equal(pickFloor('gym:psychic', false, never), null);
});

test('League rounds keep their stage on the matching floor and the final spins one of the five fields', () => {
  assert.deepEqual(pickFloor('grass', true, never), { field: 'grass' });
  assert.deepEqual(pickFloor('water', true, never), { field: 'water' });
  assert.deepEqual(pickFloor('rock', true, never), { field: 'rock' });
  assert.deepEqual(pickFloor('forest', true, never), { arena: 'forestclearing' });
  assert.equal(pickFloor('sand', true, never), null);
  assert.deepEqual(pickFloor('league', true, () => 0), { field: FIELD_KINDS[0] });
  assert.deepEqual(pickFloor('league', true, () => 0.999), { field: FIELD_KINDS.at(-1) });
});
