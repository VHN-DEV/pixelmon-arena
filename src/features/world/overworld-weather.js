// Thời tiết trên bản đồ ngoài trời, chỉ để vẽ (luật ở weather-rules.js): mưa, giông có chớp, tuyết, bão cát, nắng gắt, sương mù.
// Hạt nằm trong toạ độ màn hình nhưng trôi ngược theo camera, nên khi người chơi đi thì mưa, tuyết đứng yên so với mặt đất.
// Thời tiết mới hiện dần sau khi cái cũ tan hết (FADE_SECONDS), như BattleAtmosphere trong trận.

const TAU = Math.PI * 2;
const rand = (min, max) => min + Math.random() * (max - min);
const FADE_SECONDS = 2.5;
const REFERENCE_AREA = 960 * 640;      // số hạt ghi dưới đây cho màn cỡ này; màn lớn hơn thì nhiều hạt hơn
const FIELD_MARGIN = 60;               // hạt sinh cả ngoài mép màn một chút để mép không trống khi gió thổi

const RAIN = { count: 170, speed: [900, 1250], length: [12, 22], wind: -0.22, alpha: 0.45 };
const STORM_DROPS = 1.6;               // giông: dày hơn mưa thường chừng này lần
const LIGHTNING_GAP = [5, 13], LIGHTNING_FADE = 3.2;   // giây giữa hai lần chớp; độ sáng chớp tắt dần mỗi giây
const SNOW = { count: 150, speed: [35, 75], size: [1.4, 3.2], sway: 18 };
const SAND = { count: 160, speed: [520, 860], length: [18, 40], alpha: 0.5 };
const FOG_PUFFS = 8, FOG_DRIFT = 14, FOG_RADIUS = 260;
// Trời u ám khi mưa, giông, mù: phủ màu xám xanh đậm chừng này lên cả màn
const OVERCAST = { rain: 0.14, storm: 0.24, snow: 0.05, sandstorm: 0.08, fog: 0.06 };
const OVERCAST_COLOR = '38,46,62';
// Màn màu phủ cả màn hình theo thời tiết (màu, độ đậm khi thời tiết dày nhất)
const VEILS = {
  sandstorm: ['196,146,86', 0.34], fog: ['226,232,238', 0.2], snow: ['235,242,250', 0.08], sun: ['255,214,130', 0.1],
};

let fogSprite = null;   // tạo lúc cần lần đầu (cần document)
function getFogSprite() {
  if (fogSprite) return fogSprite;
  fogSprite = document.createElement('canvas');
  fogSprite.width = fogSprite.height = FOG_RADIUS * 2;
  const g = fogSprite.getContext('2d'), puff = g.createRadialGradient(FOG_RADIUS, FOG_RADIUS, 0, FOG_RADIUS, FOG_RADIUS, FOG_RADIUS);
  puff.addColorStop(0, 'rgba(240,244,248,0.55)'); puff.addColorStop(0.6, 'rgba(236,240,246,0.25)'); puff.addColorStop(1, 'rgba(236,240,246,0)');
  g.fillStyle = puff; g.fillRect(0, 0, FOG_RADIUS * 2, FOG_RADIUS * 2);
  return fogSprite;
}

export class OverworldWeather {
  constructor() {
    this.kind = 'clear';   // thời tiết đang vẽ (có thể còn đang tan)
    this.level = 0;        // độ dày, 0 tới 1
    this.particles = [];
    this.flash = 0;        // độ sáng của tia chớp đang loé
    this.nextBolt = rand(...LIGHTNING_GAP);
    this.field = { w: 960, h: 640 };
    this.lastCam = null;
  }

  // kind: thời tiết nơi người chơi đứng (weather-rules.js)
  update(dt, kind) {
    if (kind !== this.kind && this.level <= 0) { this.kind = kind; this.particles = []; }
    const target = kind === this.kind && kind !== 'clear' ? 1 : 0;
    const step = dt / FADE_SECONDS;
    this.level = target > this.level ? Math.min(target, this.level + step) : Math.max(target, this.level - step);
    this.flash = Math.max(0, this.flash - dt * LIGHTNING_FADE);
    if (this.kind === 'storm' && this.level > 0.5 && (this.nextBolt -= dt) <= 0) {
      this.flash = 1;
      this.nextBolt = rand(...LIGHTNING_GAP);
    }
    const { w, h } = this.field;
    for (const p of this.particles) {
      p.y += p.speed * dt;
      if (this.kind === 'rain' || this.kind === 'storm') p.x += p.speed * RAIN.wind * dt;
      else if (this.kind === 'snow') p.x += Math.sin(p.y / 40 + p.phase) * SNOW.sway * dt;
      else if (this.kind === 'sandstorm') { p.x += p.speed * dt; p.y -= p.speed * dt * 0.97; }   // cát bay ngang, hơi chúi xuống
      p.x = wrap(p.x, w); p.y = wrap(p.y, h);
    }
  }

  // Vẽ đè lên cả màn hình. cam: góc trên-trái camera trong toạ độ thế giới (hạt trôi ngược theo nó); dark: bóng tối ban đêm 0 tới 0.5.
  draw(ctx, vw, vh, cam, time, dark) {
    if (this.level <= 0 && this.flash <= 0) { this.lastCam = { ...cam }; return; }
    this.fitField(vw, vh);
    if (this.lastCam) {
      const dx = cam.x - this.lastCam.x, dy = cam.y - this.lastCam.y;
      for (const p of this.particles) { p.x = wrap(p.x - dx, this.field.w); p.y = wrap(p.y - dy, this.field.h); }
    }
    this.lastCam = { ...cam };
    const k = this.level, nightDim = 1 - dark;
    ctx.save();
    const overcast = (OVERCAST[this.kind] || 0) * k * nightDim;
    if (overcast > 0) { ctx.fillStyle = `rgba(${OVERCAST_COLOR},${overcast})`; ctx.fillRect(0, 0, vw, vh); }
    const veil = VEILS[this.kind];
    if (veil) { ctx.fillStyle = `rgba(${veil[0]},${veil[1] * k * nightDim})`; ctx.fillRect(0, 0, vw, vh); }
    if (this.kind === 'sun') this.drawSunRays(ctx, vw, vh, time, k * nightDim);
    if (this.kind === 'fog') this.drawFog(ctx, vw, vh, cam, time, k);
    ctx.lineCap = 'round';
    for (const p of this.particles) {
      const x = p.x - FIELD_MARGIN, y = p.y - FIELD_MARGIN;
      if (this.kind === 'rain' || this.kind === 'storm') {
        ctx.strokeStyle = `rgba(200,220,255,${RAIN.alpha * k * (0.5 + 0.5 * nightDim)})`; ctx.lineWidth = p.width;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.length * RAIN.wind, y - p.length); ctx.stroke();
      } else if (this.kind === 'snow') {
        ctx.fillStyle = `rgba(255,255,255,${0.9 * k})`;
        ctx.beginPath(); ctx.arc(x, y, p.size, 0, TAU); ctx.fill();
      } else if (this.kind === 'sandstorm') {
        ctx.strokeStyle = `rgba(150,104,52,${SAND.alpha * k})`; ctx.lineWidth = p.width;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.length, y + p.length * 0.12); ctx.stroke();
      }
    }
    if (this.flash > 0) { ctx.fillStyle = `rgba(235,240,255,${0.55 * this.flash * this.flash})`; ctx.fillRect(0, 0, vw, vh); }
    ctx.restore();
  }

  // Ô hạt phủ cả màn (cộng lề); số hạt theo diện tích màn
  fitField(vw, vh) {
    const w = vw + FIELD_MARGIN * 2, h = vh + FIELD_MARGIN * 2;
    const resized = Math.abs(w - this.field.w) > 1 || Math.abs(h - this.field.h) > 1;
    this.field = { w, h };
    const spec = { rain: RAIN, storm: RAIN, snow: SNOW, sandstorm: SAND }[this.kind];
    if (!spec || (this.particles.length && !resized)) return;
    const count = Math.round(spec.count * (this.kind === 'storm' ? STORM_DROPS : 1) * Math.min(2, Math.max(0.5, (vw * vh) / REFERENCE_AREA)));
    this.particles = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(0, h), speed: rand(...spec.speed), phase: rand(0, TAU),
      length: spec.length ? rand(...spec.length) : 0, size: spec.size ? rand(...spec.size) : 0, width: rand(1, 1.8),
    }));
  }

  // Nắng gắt: vài dải sáng chéo từ góc trên bên trái, khẽ lay
  drawSunRays(ctx, vw, vh, time, strength) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const offset = (i / 4) * vw * 1.4 - vw * 0.2, sway = Math.sin(time * 0.3 + i * 1.7) * 30;
      const ray = ctx.createLinearGradient(offset + sway, 0, offset + sway + vh * 0.6, vh);
      ray.addColorStop(0, `rgba(255,236,170,${0.16 * strength})`); ray.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(offset + sway, 0); ctx.lineTo(offset + sway + 70, 0); ctx.lineTo(offset + sway + 70 + vh * 0.7, vh); ctx.lineTo(offset + sway + vh * 0.7, vh);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Sương mù: các mảng sương lớn trôi chậm, gắn với mặt đất
  drawFog(ctx, vw, vh, cam, time, strength) {
    const sprite = getFogSprite(), span = FOG_RADIUS * 2;
    const tileW = vw + span, tileH = vh + span;
    ctx.globalAlpha = strength;
    for (let i = 0; i < FOG_PUFFS; i++) {
      const baseX = ((i * 0.37) % 1) * tileW + time * FOG_DRIFT * (1 + (i % 3) * 0.3), baseY = ((i * 0.61) % 1) * tileH;
      const x = wrap(baseX - cam.x, tileW) - span / 2 - FOG_RADIUS, y = wrap(baseY - cam.y, tileH) - span / 2 - FOG_RADIUS;
      ctx.drawImage(sprite, x, y);
    }
    ctx.globalAlpha = 1;
  }
}

function wrap(value, size) {
  return ((value % size) + size) % size;
}
