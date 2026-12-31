import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoveInfo, reachOf } from './move-info.mjs';

test('move info comes from the pool, falls back to the engine move, and borrows a description by name', () => {
  const pool = [
    { id: 'magneton:Thunderbolt', name: 'Thunderbolt', type: 'electric', cat: 'spec', power: 90, cd: 300, reach: 'long', desc: 'Bolts.' },
    { id: 'other:Surf', name: 'Surf', type: 'water', cat: 'spec', power: 90, cd: 280, reach: 'mid', desc: 'A wave.' },
  ];
  const engineMoves = { 'kyogre:Surf': { type: 'water', cat: 'spec', power: 95, range: [0, 150] }, 'x:Glare': { type: 'normal', cat: 'status', power: 0, range: [0, 400] } };
  const info = buildMoveInfo(
    { thunderbolt: 'magneton:Thunderbolt', surf: 'kyogre:Surf', glare: 'x:Glare', gone: 'x:Nothing' },
    pool,
    (id) => engineMoves[id] || null,
    (move) => move.power * 3,
  );
  assert.deepEqual(info.thunderbolt, { type: 'electric', cat: 'spec', power: 90, cd: 300, reach: 'long', desc: 'Bolts.' });
  assert.deepEqual(info.surf, { type: 'water', cat: 'spec', power: 95, cd: 285, reach: 'mid', desc: 'A wave.' });
  assert.deepEqual(info.glare, { type: 'normal', cat: 'status', power: 0, cd: 0, reach: null });
  assert.equal(info.gone, undefined);
});

test('reach follows how far the move goes, and status moves have none', () => {
  assert.equal(reachOf('phys', 110), 'close');
  assert.equal(reachOf('spec', 170), 'mid');
  assert.equal(reachOf('spec', 190), 'long');
  assert.equal(reachOf('status', 400), null);
});
