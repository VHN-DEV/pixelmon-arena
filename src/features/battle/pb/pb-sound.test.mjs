import test from 'node:test';
import assert from 'node:assert/strict';
import { battleTracksFor } from './pb-sound.js';

test('battle music follows the kind of battle, as approved', () => {
  assert.deepEqual(battleTracksFor({ kind: 'wild' }, false), ['battle_wild']);
  assert.equal(battleTracksFor({ kind: 'wild' }, true), null);   // legendary: the Apex battle track
  assert.deepEqual(battleTracksFor({ kind: 'gym', gym: { id: 'pewter' } }, false), ['battle_leader', 'battle_trainer']);
  assert.deepEqual(battleTracksFor({ kind: 'gym', tournament: true, gym: { id: null } }, false), ['battle_leader', 'battle_trainer']);
  assert.deepEqual(battleTracksFor({ kind: 'gym', gymTrainer: true, gym: { id: null } }, false), ['battle_trainer']);
  assert.deepEqual(battleTracksFor({ kind: 'gym', quickMatch: true, gym: { id: null } }, false), ['battle_trainer']);
});
