// Độ phân giải khung vẽ của engine trận mới (duyệt "Tự điều chỉnh"): Đẹp luôn đầy đủ, Mượt luôn một nửa, Tự động bắt đầu đầy đủ rồi
// giảm dần khi máy không giữ được khoảng 50 khung/giây. Engine vẫn vẽ theo khung đầy đủ: kích thước khung vẽ, setTransform/getTransform,
// bóng và lọc mờ được đổi qua lại từ ngoài, nên cả chỗ engine vẽ theo màn hình (bảng VS, khung dex, vệt cát) vẫn đúng chỗ. Không dùng
// tham số scale của makeView: nó chỉ đổi setTransform, chỗ đọc canvas.width/getTransform sẽ lệch.

export const QUALITIES = ['auto', 'sharp', 'smooth'];
// các bậc độ phân giải, bậc 0 đầy đủ; Mượt là bậc cuối (thử máy chậm: 15–18 khung/giây đầy đủ, 51 khi một nửa)
export const SCALES = [1, 0.75, 0.5];
const LAST_LEVEL = SCALES.length - 1;
const TARGET_FPS = 50;
const WINDOW_MS = 2000;
const SHADOW_PROPS = ['shadowBlur', 'shadowOffsetX', 'shadowOffsetY'];

/** Bậc kế tiếp của chế độ Tự động sau một lần đo: chậm thì xuống một bậc, không lên lại (tránh nhảy qua lại). */
export const nextAutoLevel = (level, fps) => (fps < TARGET_FPS ? Math.min(level + 1, LAST_LEVEL) : level);

// shortcut: máy tự giới hạn khung hình (chế độ tiết kiệm pin 30 khung/giây) cũng xuống tới một nửa; người chơi chọn Đẹp nếu muốn
// Tự động nhớ bậc đã chọn cho các trận sau trong lần chơi này (trận đầu bắt đầu ở đầy đủ)
let autoLevel = 0;

export class PbResolution {
  constructor(canvas, quality) {
    this.quality = quality;
    this.ctx = canvas.getContext('2d');
    this.view = scaleCanvas(canvas);
    this.windowStart = null;
    this.lastFrame = null;
    this.gaps = [];
    this.view.setScale(SCALES[this.levelOf()]);
  }

  levelOf() {
    if (this.quality === 'sharp') return 0;
    if (this.quality === 'smooth') return LAST_LEVEL;
    return autoLevel;
  }

  /** Mỗi khung hình trước khi vẽ. measuring: trận đang hiện (kể cả màn mở đầu; không lúc nạp, chờ chọn Pokémon hay đã có kết quả). */
  beforeDraw(now, measuring) {
    this.measure(now, measuring);
    this.ctx.resetTransform();   // gốc là khung đầy đủ: ở độ phân giải gốc engine không tự đặt lại
  }

  measure(now, measuring) {
    if (this.quality !== 'auto' || autoLevel === LAST_LEVEL) return;
    const last = this.lastFrame;
    this.lastFrame = now;
    if (!measuring || this.windowStart == null) {
      this.windowStart = measuring ? now : null;
      this.gaps = [];
      return;
    }
    this.gaps.push(now - last);
    if (now - this.windowStart < WINDOW_MS) return;
    // trung vị khoảng cách giữa hai khung: một lần khựng (nạp ảnh, đổi tab) không tính là máy chậm
    const median = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1];
    autoLevel = nextAutoLevel(autoLevel, 1000 / median);
    this.windowStart = now;
    this.gaps = [];
    this.view.setScale(SCALES[autoLevel]);
  }
}

// Khung vẽ thật = khung engine thấy × scale. Engine đọc và đặt mọi thứ theo khung đầy đủ.
function scaleCanvas(canvas) {
  const ctx = canvas.getContext('2d'), proto = CanvasRenderingContext2D.prototype;
  const realWidth = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
  const realHeight = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'height');
  let scale = 1, width = canvas.width, height = canvas.height;
  // (gán kích thước luôn xoá khung vẽ, kể cả khi bằng cũ, như khung vẽ thường)
  const fit = () => {
    realWidth.set.call(canvas, Math.round(width * scale));
    realHeight.set.call(canvas, Math.round(height * scale));
  };
  Object.defineProperty(canvas, 'width', { configurable: true, get: () => width, set: (value) => { width = value; fit(); } });
  Object.defineProperty(canvas, 'height', { configurable: true, get: () => height, set: (value) => { height = value; fit(); } });
  // (engine đưa vào setTransform sáu số hay DOMMatrix lấy từ getTransform)
  ctx.setTransform = (a, b, c, d, e, f) => {
    const m = typeof a === 'object' ? a : { a, b, c, d, e, f };
    proto.setTransform.call(ctx, m.a * scale, m.b * scale, m.c * scale, m.d * scale, m.e * scale, m.f * scale);
  };
  ctx.resetTransform = () => proto.setTransform.call(ctx, scale, 0, 0, scale, 0, 0);
  ctx.getTransform = () => {
    const m = proto.getTransform.call(ctx);
    return new DOMMatrix([m.a / scale, m.b / scale, m.c / scale, m.d / scale, m.e / scale, m.f / scale]);
  };
  // bóng và lọc mờ tính theo điểm ảnh thật, không theo phép biến đổi
  for (const prop of SHADOW_PROPS) {
    const real = Object.getOwnPropertyDescriptor(proto, prop);
    Object.defineProperty(ctx, prop, { configurable: true, get: () => real.get.call(ctx) / scale, set: (value) => real.set.call(ctx, value * scale) });
  }
  const realFilter = Object.getOwnPropertyDescriptor(proto, 'filter');
  const scalePx = (value, k) => String(value).replace(/([\d.]+)px/g, (_, px) => `${Number(px) * k}px`);
  if (realFilter) {
    Object.defineProperty(ctx, 'filter', {
      configurable: true, get: () => scalePx(realFilter.get.call(ctx), 1 / scale), set: (value) => realFilter.set.call(ctx, scalePx(value, scale)),
    });
  }
  return {
    setScale(value) {
      if (value === scale) return;
      scale = value;
      // shortcut: đổi bậc xoá hình đang có một khung (vẽ lại ngay sau đó); getImageData trên khung vẽ chính vẫn theo điểm ảnh thật
      fit();
      // hình nhỏ phóng to theo khối cho sắc nét như ảnh pixel; đầy đủ thì thu nhỏ mượt như trước
      canvas.style.imageRendering = scale < 1 ? 'pixelated' : '';
    },
  };
}
