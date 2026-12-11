import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  RANK_TIERS, START_POINTS, FIRST_SEASON, findTierIndex, calculatePointChange, applyPointChange, findSeason, findSeasonEnd, findSeasonNumber,
} from './ranked-rules.js';

test('ranks follow the TCG Pocket ladder, from Beginner Rank 1 to Master Ball Rank', () => {
  const nameAt = (points) => RANK_TIERS[findTierIndex(points)].name;
  assert.equal(nameAt(START_POINTS), 'Beginner Rank 1');
  assert.equal(nameAt(19), 'Beginner Rank 1');
  assert.equal(nameAt(20), 'Beginner Rank 2');
  assert.equal(nameAt(144), 'Beginner Rank 4');
  assert.equal(nameAt(145), 'Poké Ball Rank 1');
  assert.equal(nameAt(709), 'Great Ball Rank 4');
  assert.equal(nameAt(1449), 'Ultra Ball Rank 4');
  assert.equal(nameAt(1450), 'Master Ball Rank');
  assert.equal(nameAt(99999), 'Master Ball Rank');
  assert.equal(RANK_TIERS.length, 17);
  // mỗi rank có ảnh huy hiệu riêng, và chỉ Rank 1 của mỗi loại bóng (trừ Beginner) có thưởng
  assert.equal(new Set(RANK_TIERS.map(tier => tier.emblem)).size, 17);
  for (const { emblem } of RANK_TIERS) assert.ok(existsSync(new URL(`../../../public/assets/ranks/${emblem}.png`, import.meta.url)), emblem);
  assert.deepEqual(RANK_TIERS.filter(tier => tier.reward).map(tier => tier.name),
    ['Poké Ball Rank 1', 'Great Ball Rank 1', 'Ultra Ball Rank 1', 'Master Ball Rank']);
});

test('a win gives 10 points plus the win-streak bonus', () => {
  assert.equal(calculatePointChange(0, 0, true, false), 10);
  assert.equal(calculatePointChange(0, 1, true, false), 13);
  assert.equal(calculatePointChange(0, 2, true, false), 16);
  assert.equal(calculatePointChange(0, 3, true, false), 19);
  assert.equal(calculatePointChange(0, 4, true, false), 22);
  assert.equal(calculatePointChange(0, 30, true, false), 22);
});

test('a loss costs nothing in Beginner and more at higher ranks', () => {
  assert.equal(calculatePointChange(100, 3, false, false), 0);
  assert.equal(calculatePointChange(145, 0, false, false), -5);
  assert.equal(calculatePointChange(600, 0, false, false), -5);
  assert.equal(calculatePointChange(710, 0, false, false), -7);
  assert.equal(calculatePointChange(2000, 0, false, false), -10);
});

test('bot matches stop counting at Great Ball Rank 1', () => {
  assert.equal(calculatePointChange(350, 0, true, true), 5);
  assert.equal(calculatePointChange(352, 0, true, true), 3);
  assert.equal(calculatePointChange(355, 0, true, true), 0);
  assert.equal(calculatePointChange(800, 0, false, true), 0);
});

test('a bot match counts half', () => {
  assert.equal(calculatePointChange(0, 0, true, true), 5);
  assert.equal(calculatePointChange(0, 0, false, true), 0);
  assert.equal(calculatePointChange(200, 0, false, true), -2);
});

test('every rank has an end-of-season reward that grows with the rank', () => {
  const money = RANK_TIERS.map((tier) => tier.seasonReward.money);
  assert.ok(money.every((amount, index) => index === 0 || amount > money[index - 1]), money.join(','));
  assert.deepEqual(RANK_TIERS[0].seasonReward, { money: 500, balls: { poke_ball: 5 } });
  assert.deepEqual(RANK_TIERS[RANK_TIERS.length - 1].seasonReward, { money: 30000, balls: { master_ball: 1 }, items: { rare_candy: 3 } });
});

test('each calendar month (UTC) is one season, starting with December 2026 as Season 1', () => {
  assert.equal(findSeason(Date.UTC(2026, 11, 11)), FIRST_SEASON);
  assert.equal(findSeasonNumber(findSeason(Date.UTC(2026, 11, 31, 23, 59, 59, 999))), 1);
  assert.equal(findSeasonNumber(findSeason(Date.UTC(2027, 0, 1))), 2);
  assert.equal(findSeasonNumber(findSeason(Date.UTC(2028, 0, 15))), 14);
  assert.equal(findSeasonEnd(FIRST_SEASON), Date.UTC(2027, 0, 1));
  assert.equal(findSeasonEnd(findSeason(Date.UTC(2027, 5, 9))), Date.UTC(2027, 6, 1));
});

test('points never go below zero', () => {
  assert.equal(applyPointChange(3, -5), 0);
  assert.equal(applyPointChange(140, 10), 150);
});
