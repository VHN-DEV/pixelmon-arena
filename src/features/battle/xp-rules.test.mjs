import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareBattleXp } from './xp-rules.js';

const defeated = { xpYield: (isTrainer) => (isTrainer ? 150 : 100), effortYield: () => ({ atk: 1 }) };
const mon = (extra = {}) => ({ fainted: false, item: null, heldItem: null, ...extra });

test('XP chia đều cho con đã đánh, Lucky Egg và Exp. Charm nhân thêm, Exp. Share nhận phần dù không đánh', () => {
  const fighter = mon(), lucky = mon({ heldItem: { xpMultiplier: 1.5 } }), sharer = mon({ item: 'exp_share' }), resting = mon();
  const given = new Map();
  const shareFor = shareBattleXp({
    defeated, participants: [fighter, lucky], party: [fighter, lucky, sharer, resting], isTrainerBattle: true, charmMultiplier: 2,
    giveXp: (target, xp, effort) => given.set(target, [xp, effort]),
  });
  assert.deepEqual(given.get(fighter), [150, { atk: 1 }]);
  assert.deepEqual(given.get(lucky), [225, { atk: 1 }]);
  assert.deepEqual(given.get(sharer), [150, { atk: 1 }]);
  assert.equal(given.has(resting), false);
  assert.equal(shareFor(fighter), 150);
});

test('chưa con nào ra sân thì không ai nhận XP', () => {
  let calls = 0;
  const shareFor = shareBattleXp({ defeated, participants: [], party: [mon({ item: 'exp_share' })], isTrainerBattle: false, charmMultiplier: 1, giveXp: () => calls++ });
  assert.equal(shareFor, null);
  assert.equal(calls, 0);
});
