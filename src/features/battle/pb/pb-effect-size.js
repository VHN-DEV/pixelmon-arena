// Hiệu ứng chiêu to dần theo cấp (đã duyệt: "chỉ hình ảnh"): hạt, hình vẽ của chiêu, ánh sáng, chớp và rung màn hình nhân theo
// cấp của Pokémon tung chiêu: khoảng 70% ở Lv 1, như pixelmon-battle ở Lv 50, 130% ở Lv 100. Engine không đọc những thứ này khi tính
// trúng đòn hay tầm đánh, nên cách chơi không đổi. Gắn từ ngoài engine lên trận (như pb-held-items.js), không vá engine: engine cũng tự
// bọc fx.add, visual và addLight như vậy (chiêu đổi màu hiệu ứng) rồi trả lại đúng hàm đang gắn.

const PIVOT_LEVEL = 50;   // cấp giữ đúng cỡ hiệu ứng gốc
const SCALE_SPAN = 0.3;   // Lv 100 to thêm 30%, Lv 1 nhỏ đi gần 30%
const MAX_LEVEL = 100;

// Hình vẽ của chiêu phóng quanh tâm của chính nó (khung bao đo ở lần vẽ trước) nên đạn, vụ nổ vẫn ở đúng chỗ trúng đòn. Hình dài
// (tia, luồng lửa nối người tung với mục tiêu) phóng quanh tâm sẽ lệch hai đầu, nên chỉ vẽ nét dày hơn; hình phủ cả sân (thời tiết,
// địa hình) giữ nguyên.
const LONG_SHARE = 0.25;    // cạnh dài hơn 1/4 bề ngang sân là hình dài
const THIN_ASPECT = 3;      // cạnh dài gấp 3 cạnh ngắn (và dài hơn SHORT_SHARE sân) cũng là hình dài
const SHORT_SHARE = 0.1;
const FIELD_SHARE = 0.6;    // rộng hơn 60% sân là phủ sân
const RAMP = 0.3;           // mỗi lần vẽ tiến 30% về cỡ đích: hiệu ứng lớn dần lúc hiện, đổi kiểu không giật
const SCALE_EPSILON = 0.005;

/** Hệ số cỡ hiệu ứng của Pokémon cấp `level`. */
export const effectScaleOf = (level) => 1 + SCALE_SPAN * (Math.min(MAX_LEVEL, Math.max(1, level)) - PIVOT_LEVEL) / PIVOT_LEVEL;

/**
 * Cách vẽ một hình theo khung bao vừa đo: 'whole' phóng cả hình, 'thin' chỉ làm nét dày hơn, 'off' để nguyên.
 * @param {number[]} box [trái, trên, phải, dưới] theo toạ độ sân
 * @param {number} fieldWidth bề ngang sân
 */
export function shapeKind([left, top, right, bottom], fieldWidth) {
  const long = Math.max(right - left, bottom - top), short = Math.min(right - left, bottom - top);
  if (long > FIELD_SHARE * fieldWidth) return 'off';
  if (long > LONG_SHARE * fieldWidth || (long > SHORT_SHARE * fieldWidth && long > THIN_ASPECT * Math.max(short, 1))) return 'thin';
  return 'whole';
}

// ── Bút đo: chuyển mọi lệnh vẽ sang canvas thật, ghi khung bao của những gì vẽ ra (cùng cách bút lửa của engine đo, pbFlameBrush).
// Lệnh vẽ hay gặp viết riêng, không tạo mảng mỗi lần gọi: hình vẽ hạt từng ô gọi hàng trăm lệnh mỗi khung hình. ──
const IDENTITY = [1, 0, 0, 1, 0, 0];
const resetBox = (box) => { box[0] = box[1] = Infinity; box[2] = box[3] = -Infinity; return box; };
function widenPoint(box, m, x, y, margin = 0) {
  const px = m[0] * x + m[2] * y + m[4], py = m[1] * x + m[3] * y + m[5];
  if (px - margin < box[0]) box[0] = px - margin;
  if (py - margin < box[1]) box[1] = py - margin;
  if (px + margin > box[2]) box[2] = px + margin;
  if (py + margin > box[3]) box[3] = py + margin;
}
function widenRect(box, m, x, y, w, h) {
  widenPoint(box, m, x, y);
  widenPoint(box, m, x + w, y);
  widenPoint(box, m, x, y + h);
  widenPoint(box, m, x + w, y + h);
}
const times = ([a, b, c, d, e, f], A, B, C, D, E, F) => [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];

const MeasuringBrush = {
  start(target, lineScale) {
    Object.assign(this, { target, lineScale, matrix: IDENTITY, absolute: false });
    this.saved.length = 0;
    resetBox(this.path);
    resetBox(this.box);
    return this;
  },
  save() { this.target.save(); this.saved.push(this.matrix); },
  restore() { this.target.restore(); this.matrix = this.saved.pop() || this.matrix; },
  translate(x, y) { this.target.translate(x, y); this.matrix = times(this.matrix, 1, 0, 0, 1, x, y); },
  scale(x, y) { this.target.scale(x, y); this.matrix = times(this.matrix, x, 0, 0, y, 0, 0); },
  rotate(angle) {
    this.target.rotate(angle);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    this.matrix = times(this.matrix, cos, sin, -sin, cos, 0, 0);
  },
  transform(a, b, c, d, e, f) { this.target.transform(a, b, c, d, e, f); this.matrix = times(this.matrix, a, b, c, d, e, f); },
  setTransform(...args) { this.target.setTransform(...args); this.absolute = true; },
  resetTransform() { this.target.resetTransform(); this.absolute = true; },
  beginPath() { this.target.beginPath(); resetBox(this.path); },
  moveTo(x, y) { this.target.moveTo(x, y); widenPoint(this.path, this.matrix, x, y); },
  lineTo(x, y) { this.target.lineTo(x, y); widenPoint(this.path, this.matrix, x, y); },
  quadraticCurveTo(cx, cy, x, y) {
    this.target.quadraticCurveTo(cx, cy, x, y);
    widenPoint(this.path, this.matrix, cx, cy);
    widenPoint(this.path, this.matrix, x, y);
  },
  bezierCurveTo(ax, ay, bx, by, x, y) {
    this.target.bezierCurveTo(ax, ay, bx, by, x, y);
    widenPoint(this.path, this.matrix, ax, ay);
    widenPoint(this.path, this.matrix, bx, by);
    widenPoint(this.path, this.matrix, x, y);
  },
  arcTo(ax, ay, bx, by, r) {
    this.target.arcTo(ax, ay, bx, by, r);
    widenPoint(this.path, this.matrix, ax, ay);
    widenPoint(this.path, this.matrix, bx, by);
  },
  arc(x, y, r, from, to, back) { this.target.arc(x, y, r, from, to, back); widenRect(this.path, this.matrix, x - r, y - r, 2 * r, 2 * r); },
  ellipse(x, y, rx, ry, turn, from, to, back) {
    this.target.ellipse(x, y, rx, ry, turn, from, to, back);
    const w = turn ? Math.max(rx, ry) : rx, h = turn ? w : ry;
    widenRect(this.path, this.matrix, x - w, y - h, 2 * w, 2 * h);
  },
  rect(x, y, w, h) { this.target.rect(x, y, w, h); widenRect(this.path, this.matrix, x, y, w, h); },
  roundRect(x, y, w, h, radii) { this.target.roundRect(x, y, w, h, radii); widenRect(this.path, this.matrix, x, y, w, h); },
  fill(a, b) {
    if (a === undefined) this.target.fill();
    else if (b === undefined) this.target.fill(a);
    else this.target.fill(a, b);
    if (typeof a !== 'object') this.paintPath(0);   // (fill(Path2D) không đo được)
  },
  stroke(path) {
    if (path !== undefined) return this.target.stroke(path);
    this.target.stroke();
    this.paintPath(this.target.lineWidth / 2);
  },
  paintPath(margin) {
    if (this.path[0] > this.path[2]) return;
    widenPoint(this.box, IDENTITY, this.path[0], this.path[1], margin);
    widenPoint(this.box, IDENTITY, this.path[2], this.path[3], margin);
  },
  fillRect(x, y, w, h) { this.target.fillRect(x, y, w, h); widenRect(this.box, this.matrix, x, y, w, h); },
  strokeRect(x, y, w, h) { this.target.strokeRect(x, y, w, h); widenRect(this.box, this.matrix, x, y, w, h); },
  drawImage(image, a, b, c, d, e, f, g, h) {
    if (e !== undefined) {
      this.target.drawImage(image, a, b, c, d, e, f, g, h);
      widenRect(this.box, this.matrix, e, f, g, h);
    } else if (c !== undefined) {
      this.target.drawImage(image, a, b, c, d);
      widenRect(this.box, this.matrix, a, b, c, d);
    } else {
      this.target.drawImage(image, a, b);
      widenRect(this.box, this.matrix, a, b, image.width || 0, image.height || 0);
    }
  },
  fillText(text, x, y, maxWidth) {
    if (maxWidth === undefined) this.target.fillText(text, x, y);
    else this.target.fillText(text, x, y, maxWidth);
    widenPoint(this.box, this.matrix, x, y);
  },
  strokeText(text, x, y, maxWidth) {
    if (maxWidth === undefined) this.target.strokeText(text, x, y);
    else this.target.strokeText(text, x, y, maxWidth);
    widenPoint(this.box, this.matrix, x, y);
  },
  get lineWidth() { return this.target.lineWidth / this.lineScale; },
  set lineWidth(width) { this.target.lineWidth = width * this.lineScale; },
  // bút lửa của engine (pbFlameBrush) có thêm những thứ này; hình lửa vẽ qua bút đo vẫn tới đúng bút lửa
  get fuel() { return this.target.fuel; },
  get screen() { return this.target.screen; },
  get fire() { return this.target.fire; },
  over(draw) { return this.target.over(draw); },
  burn(image, w, h, x, y) { this.target.burn(image, w, h, x, y); widenRect(this.box, this.matrix, x, y, w, h); },
};
const newBrush = () => Object.assign(Object.create(MeasuringBrush), { saved: [], path: resetBox([]), box: resetBox([]) });
let brushReady = false;
function completeBrush() {
  if (brushReady) return;
  brushReady = true;
  const prototype = globalThis.CanvasRenderingContext2D?.prototype || {};
  for (const name of Object.getOwnPropertyNames(prototype)) {
    if (name in MeasuringBrush || name === 'constructor') continue;
    const { value } = Object.getOwnPropertyDescriptor(prototype, name);
    if (typeof value === 'function') MeasuringBrush[name] = function (...args) { return this.target[name](...args); };
    else Object.defineProperty(MeasuringBrush, name, { get() { return this.target[name]; }, set(to) { this.target[name] = to; } });
  }
}

/** Gắn lên trận engine `b` vừa dựng. */
export function attachEffectSize(b) {
  completeBrush();
  const { visual: makeVisual, addLight, shakeAdd, flash } = b, addParticle = b.fx.add;
  let updating = null;   // chủ của hình đang cập nhật: hạt, hình con nó tạo ra cũng theo cấp chủ
  const scaleOf = (owner) => (owner && typeof owner === 'object' && owner.level ? effectScaleOf(owner.level) : 1);
  const scaleNow = () => scaleOf(b.actor || updating);
  const sizeVisual = (visual, owner) => {
    const scale = scaleOf(owner);
    if (scale === 1) return;
    wrapMember(visual, 'update', (raw) => function (...args) {
      const outer = updating;
      updating = owner;
      try { return raw.apply(this, args); } finally { updating = outer; }
    });
    wrapMember(visual, 'draw', (raw) => drawSized(raw, scale, b.W));
  };
  b.visual = function (visual) {
    const owner = visual?.owner ?? b.actor ?? updating;   // (không gán owner: engine huỷ hình theo owner khi chiêu bị ngắt)
    const made = makeVisual.call(this, visual);
    sizeVisual(made, owner);
    return made;
  };
  b.fx.add = function (options) {
    const particle = addParticle.call(this, options), scale = scaleNow();
    if (scale !== 1) {
      particle.size *= scale;
      particle.size1 *= scale;
      if (particle.width) particle.width *= scale;
    }
    return particle;
  };
  b.addLight = function (x, y, radius, rgb, alpha, life) {
    const scale = scaleNow();
    return addLight.call(this, x, y, radius * scale, rgb, Math.min(1, alpha * scale), life);
  };
  b.shakeAdd = function (amount) { return shakeAdd.call(this, amount * scaleNow()); };
  b.flash = function (rgb, alpha, ticks) { return flash.call(this, rgb, Math.min(1, alpha * scaleNow()), ticks); };
}

// Bọc một hàm của hình, kể cả khi engine gán hàm khác về sau (vd. sóng Surf thay hàm vẽ giữa chừng)
function wrapMember(visual, name, wrap) {
  let wrapped = visual[name] && wrap(visual[name]);
  Object.defineProperty(visual, name, {
    configurable: true, enumerable: true,
    get: () => wrapped,
    set: (to) => { wrapped = to && wrap(to); },
  });
}

// Hàm vẽ phóng quanh tâm hình: lần đầu vẽ cỡ gốc để đo, từ lần sau lớn dần tới cỡ đích
function drawSized(raw, scale, fieldWidth) {
  const state = { anchor: null, current: 1, kind: 'whole' };
  const drawn = function (ctx, ...args) {
    if (state.kind === 'off') return raw.call(this, ctx, ...args);
    if (state.anchor) state.current += ((state.kind === 'whole' ? scale : 1) - state.current) * RAMP;
    const { anchor, current } = state, moved = anchor && Math.abs(current - 1) > SCALE_EPSILON;
    if (moved) {
      ctx.save();
      ctx.translate(anchor[0], anchor[1]);
      ctx.scale(current, current);
      ctx.translate(-anchor[0], -anchor[1]);
    }
    const brush = (state.brush ||= newBrush()).start(ctx, state.kind === 'thin' ? scale : 1);
    try {
      return raw.call(this, brush, ...args);
    } finally {
      if (moved) ctx.restore();
      learnShape(state, brush, fieldWidth);
    }
  };
  drawn.toString = () => raw.toString();   // engine tìm hình theo mã hàm vẽ (Key Stone, drawBall)
  return drawn;
}

function learnShape(state, brush, fieldWidth) {
  if (brush.absolute) { state.kind = 'off'; return; }   // hình tự đặt lại phép biến đổi: vẽ theo màn hình, không phóng được
  const box = brush.box;
  if (box[0] > box[2]) return;   // lần này không vẽ gì đo được: giữ tâm cũ
  const kind = shapeKind(box, fieldWidth);
  if (kind !== 'whole' && state.kind !== 'off') state.kind = kind === 'off' ? 'off' : 'thin';   // (một khi dài ra thì giữ kiểu nét dày)
  state.anchor = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
}
