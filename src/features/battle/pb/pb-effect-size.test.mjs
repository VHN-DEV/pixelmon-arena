import test from 'node:test';
import assert from 'node:assert/strict';
import { effectScaleOf, shapeKind, attachEffectSize } from './pb-effect-size.js';

const FIELD_WIDTH = 400;

test('effects are about 70% at Lv 1, unchanged at Lv 50 and 130% at Lv 100, clamped outside 1..100', () => {
  assert.ok(Math.abs(effectScaleOf(1) - 0.706) < 1e-9);
  assert.equal(effectScaleOf(50), 1);
  assert.ok(Math.abs(effectScaleOf(100) - 1.3) < 1e-9);
  assert.equal(effectScaleOf(150), effectScaleOf(100));
  assert.equal(effectScaleOf(0), effectScaleOf(1));
});

test('compact shapes grow whole, long ones only get thicker lines, field-wide ones stay as they are', () => {
  assert.equal(shapeKind([90, 90, 130, 130], FIELD_WIDTH), 'whole');            // vụ nổ 40×40
  assert.equal(shapeKind([0, 95, 30, 100], FIELD_WIDTH), 'whole');              // vết chém ngắn
  assert.equal(shapeKind([50, 95, 260, 110], FIELD_WIDTH), 'thin');             // tia nối hai Pokémon
  assert.equal(shapeKind([50, 50, 110, 60], FIELD_WIDTH), 'thin');              // luồng dài, hẹp
  assert.equal(shapeKind([0, 0, FIELD_WIDTH, 300], FIELD_WIDTH), 'off');        // thời tiết phủ sân
});

// trận giả với đúng những hàm engine có mà phần này bọc
function fakeBattle() {
  return {
    W: FIELD_WIDTH, actor: null, visuals: [],
    fx: { add(particle) { particle.size1 ??= particle.size; return particle; } },
    visual(visual) { visual.owner = visual.owner ?? this.actor; this.visuals.push(visual); return visual; },
    addLight(...light) { this.light = light; },
    shakeAdd(amount) { this.shake = amount; },
    flash(rgb, alpha) { this.flashAlpha = alpha; },
  };
}

function recordingCanvas() {
  const calls = [];
  const record = (name) => (...args) => calls.push([name, ...args]);
  return { calls, save: record('save'), restore: record('restore'), translate: record('translate'), scale: record('scale'), fillRect: record('fillRect') };
}

test('particles, lights, flashes and shakes of a Lv 100 move are scaled up; a Lv 50 one is left alone', () => {
  const b = fakeBattle();
  attachEffectSize(b);
  b.actor = { level: 100 };
  assert.equal(b.fx.add({ size: 10 }).size1, 13);
  b.addLight(0, 0, 10, [255, 255, 255], 0.5, 20);
  assert.deepEqual(b.light.slice(2, 5).map((value) => (Array.isArray(value) ? value : Math.round(value * 100) / 100)), [13, [255, 255, 255], 0.65]);
  b.shakeAdd(0.5);
  b.flash([255, 255, 255], 0.9);
  assert.ok(Math.abs(b.shake - 0.65) < 1e-9);
  assert.equal(b.flashAlpha, 1);   // (không sáng quá hết cỡ)
  b.actor = { level: 50 };
  assert.equal(b.fx.add({ size: 10 }).size, 10);
});

test('a drawn shape grows around its own centre, gradually, keeping the engine checks on its draw code', () => {
  const b = fakeBattle();
  attachEffectSize(b);
  b.actor = { level: 100 };
  const draw = (ctx) => ctx.fillRect(90, 90, 20, 20);
  const visual = b.visual({ layer: 'top', draw });
  b.actor = null;
  assert.equal(visual.owner.level, 100);
  assert.equal(visual.draw.toString(), draw.toString());

  const first = recordingCanvas();
  visual.draw(first, 0, 0);
  assert.deepEqual(first.calls, [['fillRect', 90, 90, 20, 20]]);   // lần đầu: vẽ cỡ gốc để đo

  const scales = [];
  for (let frame = 1; frame < 30; frame++) {
    const ctx = recordingCanvas();
    visual.draw(ctx, frame, frame);
    assert.deepEqual(ctx.calls.find(([name]) => name === 'translate'), ['translate', 100, 100]);
    scales.push(ctx.calls.find(([name]) => name === 'scale')[1]);
  }
  assert.ok(scales[0] > 1 && scales[0] < 1.3);
  assert.ok(scales.every((scale, i) => i === 0 || scale >= scales[i - 1]));
  assert.ok(Math.abs(scales.at(-1) - 1.3) < 0.001);
});

test('particles a shape adds while it updates follow its owner, without giving nested shapes an owner', () => {
  const b = fakeBattle();
  attachEffectSize(b);
  b.actor = { level: 100 };
  let spark = null, nested = null;
  const visual = b.visual({ layer: 'top', update: () => { spark = b.fx.add({ size: 10 }); nested = b.visual({ layer: 'top' }); } });
  b.actor = null;
  visual.update(1);
  assert.equal(spark.size, 13);
  assert.equal(nested.owner, null);   // engine huỷ hình theo owner khi chiêu bị ngắt: không đổi chuyện đó
});

test('a long shape keeps its ends and only draws thicker lines', () => {
  const b = fakeBattle();
  attachEffectSize(b);
  b.actor = { level: 100 };
  const widths = [];
  const visual = b.visual({ layer: 'top', draw: (ctx) => { ctx.lineWidth = 2; widths.push(ctx.lineWidth); ctx.fillRect(50, 95, 210, 15); } });
  for (let frame = 0; frame < 20; frame++) {
    const ctx = recordingCanvas();
    visual.draw(ctx, frame, frame);
    if (frame > 0) assert.equal(ctx.calls.some(([name]) => name === 'scale'), false);
    if (frame > 0) assert.ok(Math.abs(ctx.lineWidth - 2.6) < 1e-9);
  }
  assert.ok(widths.every((width) => width === 2));   // hàm vẽ vẫn đọc lại đúng nét nó đặt
});
