import test from 'node:test';
import assert from 'node:assert/strict';
import { PbHeldItems } from './pb-held-items.js';

globalThis.PG = { MOVES: {} };

const LOCKED = 1e9;
const leppa = { name: 'Leppa Berry', berry: { restorePp: 10 } };

// con của engine vừa dùng Recover lần thứ 2 ở nhịp 500: engine khoá cả hai chiêu hồi máu
function setUp() {
  const fighter = {
    side: 0, action: null, moves: [{ name: 'Recover' }, { name: 'Roost' }, { name: 'Tackle' }],
    lastUsed: { Recover: LOCKED, Roost: LOCKED, Tackle: 300 }, rkUses: { Recover: { t: 500, c: 2 } }, rkHeals: 2,
  };
  const status = [{ name: 'Recover', heal: true }, { name: 'Roost', heal: true }, { name: 'Tackle' }]
    .map((move) => ({ ...move, locked: fighter.lastUsed[move.name] >= LOCKED }));
  const floats = [];
  const items = new PbHeldItems({ E: { moveStatus: () => status }, floatText: (f, text) => floats.push(text) });
  items.b = {};
  const state = { fighter, mon: { item: 'leppa_berry', heldItem: leppa } };
  return { fighter, items, state, floats };
}

test('Leppa Berry gives used-up heal moves back once, as when the Pokémon came out, and is eaten', () => {
  const { fighter, items, state, floats } = setUp();
  items.eatBerry(state, leppa);
  assert.equal(fighter.lastUsed.Recover, 500);   // hồi chiêu chạy tiếp từ lần dùng cuối
  assert.equal(fighter.lastUsed.Roost, -1e9);
  assert.equal(fighter.lastUsed.Tackle, 300);
  assert.deepEqual(fighter.rkUses.Recover, { t: 500, c: 0 });
  assert.equal(fighter.rkHeals, 0);
  assert.equal(state.mon.item, null);
  assert.deepEqual(floats, ['Leppa Berry']);
});

test('Leppa Berry waits while the Pokémon is still using a move', () => {
  const { fighter, items, state } = setUp();
  fighter.action = 'move';
  items.eatBerry(state, leppa);
  assert.equal(fighter.lastUsed.Recover, LOCKED);
  assert.equal(state.mon.item, 'leppa_berry');
});
