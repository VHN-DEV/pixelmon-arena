import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHASE_RADIUS, FACE_GAP, FAINT_SECONDS, SPAR_ROUNDS, SPAR_ROUND_SECONDS, HIT_SHARE,
  advanceScene, createScene, findPlayPose,
} from './pokemon-play.js';

const at = (scene, t) => Object.assign(scene, { t });

test('a spar lasts whole rounds, plus the faint at the end when someone loses', () => {
  const friendly = createScene('spar', 0, 0, () => 0);
  assert.equal(friendly.duration, SPAR_ROUNDS[0] * SPAR_ROUND_SECONDS);
  const real = createScene('spar', 0, 0, () => 0.999, { loser: 'b' });
  assert.equal(real.duration, SPAR_ROUNDS[1] * SPAR_ROUND_SECONDS + FAINT_SECONDS);
  assert.equal(advanceScene(real, real.duration - 0.01), false);
  assert.equal(advanceScene(real, 0.02), true);
});

test('chasing Pokémon run round the middle and face the way they run', () => {
  const scene = createScene('chase', 100, 50, () => 0.5);
  for (let t = 0; t < scene.duration; t += 0.1) {
    for (const role of ['a', 'b']) {
      const p = findPlayPose(at(scene, t), role);
      assert.ok(Math.hypot(p.x - 100, p.y - 50) <= CHASE_RADIUS + 1e-9);
      assert.equal(p.anim, 'walk');
    }
  }
  // ở góc 0 (bên phải tâm) con bị đuổi đang chạy xuống rồi sang trái, nên chưa nhìn sang phải
  const a = findPlayPose(at(scene, 0.1), 'a');
  assert.equal(a.faceRight, false);
});

test('sparring Pokémon face each other and take turns to hit', () => {
  const scene = createScene('spar', 0, 0, () => 0);
  const a = findPlayPose(at(scene, 0.1), 'a'), b = findPlayPose(at(scene, 0.1), 'b');
  assert.ok(a.x < 0 && b.x > 0);
  assert.equal(a.faceRight, true);
  assert.equal(b.faceRight, false);
  assert.equal(a.anim, 'attack');
  assert.equal(b.anim, 'idle');
  // a lao tới, b bị húc: b lùi ra sau, tia loé giữa hai con
  const hit = (HIT_SHARE + 0.05) * SPAR_ROUND_SECONDS;
  const hurt = findPlayPose(at(scene, hit), 'b');
  assert.equal(hurt.anim, 'hurt');
  assert.ok(hurt.x > FACE_GAP);
  assert.ok(hurt.hitAt && hurt.hitAt.x > -FACE_GAP && hurt.hitAt.x < FACE_GAP);
  // lượt sau tới b húc
  assert.equal(findPlayPose(at(scene, SPAR_ROUND_SECONDS + 0.1), 'b').anim, 'attack');
  assert.equal(findPlayPose(at(scene, SPAR_ROUND_SECONDS + 0.1), 'a').anim, 'idle');
});

test('the loser faints at the end of a real fight while the winner cheers', () => {
  const scene = createScene('spar', 0, 0, () => 0, { loser: 'a' });
  const end = scene.duration - 0.1;
  assert.equal(findPlayPose(at(scene, end), 'a').anim, 'faint');
  assert.equal(findPlayPose(at(scene, end), 'b').emote, '♪');
});

test('big Pokémon stand further apart so they do not overlap', () => {
  const scene = createScene('greet', 0, 0, () => 0, { gap: 40 });
  assert.equal(findPlayPose(scene, 'a').x, -40);
  assert.equal(findPlayPose(scene, 'b').x, 40);
  assert.equal(createScene('greet', 0, 0, () => 0, { gap: 3 }).gap, FACE_GAP);
});
