import test from 'node:test';
import assert from 'node:assert/strict';
import { TRAIL_STEP, extendTrail, findTrailPoint } from './follow-trail.js';

const near = (point, x, y) => Math.abs(point.x - x) < 1e-9 && Math.abs(point.y - y) < 1e-9;

test('the follower walks the path the player took, round corners instead of across them', () => {
  const trail = [];
  // đi sang phải 100 px rồi rẽ xuống 100 px
  for (let x = 0; x <= 100; x += 2) extendTrail(trail, x, 0, 1000);
  for (let y = 2; y <= 100; y += 2) extendTrail(trail, 100, y, 1000);
  // cách 30 px dọc đường: vẫn ở đoạn đi xuống, cùng cột với người chơi
  assert.ok(near(findTrailPoint(trail, 100, 100, 30), 100, 70));
  // cách 150 px: đã vòng qua góc, đứng trên đoạn đi ngang chứ không cắt chéo
  assert.ok(near(findTrailPoint(trail, 100, 100, 150), 50, 0));
});

test('a trail shorter than the gap keeps the follower at its oldest point', () => {
  const trail = [{ x: 10, y: 10 }];
  extendTrail(trail, 20, 10, 1000);
  assert.ok(near(findTrailPoint(trail, 22, 10, 50), 10, 10));
  assert.ok(near(findTrailPoint([], 5, 6, 50), 5, 6));
});

test('points closer than a step are skipped and old points are dropped once far behind', () => {
  const trail = [];
  extendTrail(trail, 0, 0, 40);
  extendTrail(trail, TRAIL_STEP / 2, 0, 40);
  assert.equal(trail.length, 1);
  for (let x = TRAIL_STEP; x <= 400; x += TRAIL_STEP) extendTrail(trail, x, 0, 40);
  // chỉ giữ vừa đủ 40 px phía sau cộng một điểm, và điểm cách 40 px vẫn tìm đúng
  assert.ok(trail.length <= 40 / TRAIL_STEP + 2, `kept ${trail.length} points`);
  assert.ok(near(findTrailPoint(trail, 400, 0, 40), 360, 0));
});
