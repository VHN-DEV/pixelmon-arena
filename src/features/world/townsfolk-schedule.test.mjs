import test from 'node:test';
import assert from 'node:assert/strict';
import { findResidentPlan, findTilePath, isBedtime, pickErrand } from './townsfolk-schedule.js';

const SEEDS = Array.from({ length: 200 }, (_, i) => 1000 + i * 37);
const DAYS = Array.from({ length: 30 }, (_, day) => day);

test('everyone is home at night and out of town only by day', () => {
  for (const seed of SEEDS) for (const day of DAYS) {
    assert.equal(findResidentPlan(seed, day, 3), 'home');
    assert.equal(findResidentPlan(seed, day, 23), 'home');
  }
});

test('people sleep only at home, at night, and go to bed at different hours', () => {
  const bedHours = new Set();
  for (const seed of SEEDS) {
    assert.ok(isBedtime(seed, 3) && !isBedtime(seed, 13), `seed ${seed}`);
    for (let hour = 0; hour < 24; hour += 0.25) {
      if (isBedtime(seed, hour)) for (const day of DAYS) assert.equal(findResidentPlan(seed, day, hour), 'home');
    }
    for (let hour = 12; hour < 24; hour += 0.25) if (isBedtime(seed, hour)) { bedHours.add(hour); break; }
  }
  assert.ok(bedHours.size >= 5, `only ${bedHours.size} different bedtimes`);
});

test('most people are out at midday, but some stay home or are away', () => {
  const plans = SEEDS.flatMap(seed => DAYS.map(day => findResidentPlan(seed, day, 13)));
  const share = (plan) => plans.filter(p => p === plan).length / plans.length;
  assert.ok(share('out') > 0.6, `out ${share('out')}`);
  assert.ok(share('home') > 0.05 && share('home') < 0.3, `home ${share('home')}`);
  assert.ok(share('away') > 0.03 && share('away') < 0.2, `away ${share('away')}`);
});

test('people leave home and come back at different hours', () => {
  const firstOutHour = (seed) => {
    for (let hour = 0; hour < 24; hour += 0.25) if (findResidentPlan(seed, 0, hour) !== 'home') return hour;
    return null;
  };
  const hours = new Set(SEEDS.map(firstOutHour).filter(hour => hour !== null));
  assert.ok(hours.size >= 5, `only ${hours.size} different hours`);
});

test('errands cover every kind and stay in range', () => {
  assert.equal(pickErrand(0), 'stroll');
  assert.equal(pickErrand(0.999), 'home');
  const kinds = new Set(Array.from({ length: 100 }, (_, i) => pickErrand(i / 100)));
  assert.deepEqual([...kinds].sort(), ['center', 'home', 'mart', 'stroll']);
});

// Lưới chữ: '#' tường, '.' phố (giá 1), ',' cỏ (giá 3)
function gridCost(rows) {
  return (x, y) => {
    const cell = rows[y] && rows[y][x];
    if (cell === '.') return 1;
    if (cell === ',') return 3;
    return Infinity;
  };
}

test('path goes round walls and prefers the paved street', () => {
  const cost = gridCost([
    '..#..',
    '.,,,.',
    '.###.',
    '.....',
  ]);
  const path = findTilePath(cost, { x: 1, y: 1 }, { x: 3, y: 1 });
  assert.deepEqual(path, [{ x: 2, y: 1 }, { x: 3, y: 1 }]);   // băng qua cỏ khi phố vòng xa hơn nhiều
  const around = findTilePath(cost, { x: 0, y: 3 }, { x: 4, y: 3 });
  assert.equal(around.length, 4);
  for (const step of around) assert.notEqual(cost(step.x, step.y), Infinity);
  const streetOnly = findTilePath(cost, { x: 0, y: 1 }, { x: 4, y: 1 });
  assert.ok(streetOnly.every(step => step.y !== 1 || step.x === 4), 'kept to the street instead of the lawn');
});

test('path is empty at the goal and null when the goal is walled off', () => {
  const cost = gridCost(['..#..']);
  assert.deepEqual(findTilePath(cost, { x: 0, y: 0 }, { x: 0, y: 0 }), []);
  assert.equal(findTilePath(cost, { x: 0, y: 0 }, { x: 4, y: 0 }), null);
});
