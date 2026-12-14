// Hiệu ứng chiêu theo phong cách pixelmon-battle. Bộ công cụ được chuyển từ engine trận đấu của pixelmon-battle.com: hệ hạt pixel
// (px / pxball / pxpuff / glow / streak / shard / ring / crescent / star / rose), dải màu, ánh sáng cộng màu,
// tia thuôn, tia sét, vụ nổ khi trúng theo hệ và vết pixel trên sàn. Phần công thức phía sau lái mọi loại chiêu
// qua các hook mà trận đấu gọi (ra chiêu, đạn bay, vung đòn, lao tới, vùng, giáng đòn, trúng đòn, va chạm chiêu).
// Mọi thứ tính theo đơn vị pixelmon-battle: 1 đơn vị = 1 pixel sprite trận đấu (SPRITE_SCALE đơn vị màn hình), 60 tick mỗi giây.
(function () {
  // Gắn id cho mọi chiêu (kể cả chiêu learnsets.js thêm sau johto.js) để tra bảng hiệu ứng theo id
  for (const [id, m] of Object.entries(PG.MOVES)) m.id = id;
  const TAU = Math.PI * 2;
  const { W: ARENA_W, H: ARENA_H } = PG.ARENA;
  const SPRITE_SCALE = 104 / 50;               // sprite trận đấu vẽ ở cỡ 104 trên khung 50 pixel: 1 pixel sprite = 2,08 đơn vị màn hình
  // pixelmon-battle chạy hiệu ứng theo tick cố định 60 lần/giây; tốc độ và tuổi thọ hạt đều tính theo tick
  const TICKS_PER_SECOND = 60;
  // Khung hình bị trễ lâu chỉ bù tối đa 4 tick, tránh dồn tick làm game giật thêm
  const MAX_CATCHUP_TICKS = 4;
  // Trần số hạt để trận có nhiều chiêu cùng lúc không làm tụt khung hình
  const MAX_PARTICLES = 1500;
  // Vết ướt, băng giá, độc... trên sàn mờ dần: cứ 30 tick (0,5 giây) giữ lại 97,5% độ đậm.
  // Vết nứt, hố, cào, cháy là hư hại thật của nền nên giữ đến hết trận (lớp marks không mờ)
  const MARK_FADE_INTERVAL_TICKS = 30;
  const MARK_FADE_FACTOR = 0.975;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const random = {
    range: (a, b) => a + (b - a) * Math.random(),
    int: (a, b) => Math.floor(a + (b - a + 1) * Math.random()),
    chance: (p) => Math.random() < p,
    sign: () => (Math.random() < 0.5 ? -1 : 1),
  };
  const hexRgb = (h) => { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // ---------------------------------------------------------------- dải màu: [t, rgb, alpha] theo vòng đời của hạt
  const ramp = (stops) => stops.map(([t, h, a]) => [t, hexRgb(h), a]);
  const PALETTES = {
    fire: ramp([[0, '#ffffff', 1], [0.12, '#fff3a0', 1], [0.35, '#ffb02e', 1], [0.6, '#ff5a1f', 0.95], [0.85, '#b3201a', 0.7], [1, '#3a1410', 0]]),
    flame: ramp([[0, '#ffffff', 1], [0.1, '#fff4b0', 1], [0.28, '#ffc634', 1], [0.5, '#ff8420', 1], [0.72, '#e2401a', 0.95], [0.9, '#8a2214', 0.7], [1, '#3a1410', 0]]),
    flameCore: ramp([[0, '#ffffff', 1], [0.4, '#fff6c8', 1], [1, '#ffb030', 0]]),
    fireGlow: ramp([[0, '#ffd860', 0.9], [0.5, '#ff7a20', 0.5], [1, '#ff3000', 0]]),
    smoke: ramp([[0, '#5a4a44', 0], [0.2, '#4a3c38', 0.4], [1, '#2a2222', 0]]),
    ember: ramp([[0, '#fff8c0', 1], [0.4, '#ffa030', 1], [1, '#ff3010', 0]]),
    water: ramp([[0, '#ffffff', 1], [0.3, '#bff0ff', 1], [0.7, '#47b4ff', 0.9], [1, '#1d5fd6', 0]]),
    mist: ramp([[0, '#ffffff', 0], [0.25, '#e8f7ff', 0.28], [1, '#d0ecfa', 0]]),
    steam: ramp([[0, '#ffffff', 0], [0.15, '#f4fbff', 0.75], [1, '#dfeff8', 0]]),
    poison: ramp([[0, '#e0a0f0', 0.9], [0.5, '#a040a0', 0.8], [1, '#602060', 0]]),
    foam: ramp([[0, '#ffffff', 1], [0.6, '#d8f4ff', 0.8], [1, '#9fd8ff', 0]]),
    ice: ramp([[0, '#ffffff', 1], [0.4, '#dffaff', 1], [0.8, '#8fdcff', 0.8], [1, '#5ab0ff', 0]]),
    wind: ramp([[0, '#ffffff', 0.95], [0.5, '#dff6ff', 0.7], [1, '#a8e0ff', 0]]),
    dragon: ramp([[0, '#ffffff', 1], [0.25, '#c9b2ff', 1], [0.6, '#7b4dff', 0.9], [1, '#3a1aa0', 0]]),
    dragonGlow: ramp([[0, '#b49aff', 0.9], [1, '#5020ff', 0]]),
    dust: ramp([[0, '#b8a283', 0], [0.1, '#a89070', 0.75], [1, '#7a664e', 0]]),
    spark: ramp([[0, '#ffffff', 1], [0.5, '#fff6b0', 1], [1, '#ffc040', 0]]),
    white: ramp([[0, '#ffffff', 1], [1, '#ffffff', 0]]),
    aura: ramp([[0, '#ffffff', 0.9], [0.5, '#cfe6ff', 0.6], [1, '#6aa8ff', 0]]),
    rock: ramp([[0, '#8a7656', 1], [0.8, '#6d5b41', 1], [1, '#4d3f2c', 0]]),
    wood: ramp([[0, '#d9a86a', 1], [0.8, '#9a6a3a', 1], [1, '#5a3a1e', 0]]),
    elec: ramp([[0, '#ffffff', 1], [0.3, '#fff7a0', 1], [0.7, '#ffd81f', 0.9], [1, '#e89a00', 0]]),
    psy: ramp([[0, '#ffffff', 1], [0.3, '#ffc8f0', 1], [0.7, '#f070c8', 0.85], [1, '#a03090', 0]]),
    ghost: ramp([[0, '#e8d8ff', 1], [0.3, '#9a70e0', 1], [0.7, '#4a2a8a', 0.9], [1, '#1a0a30', 0]]),
    sludge: ramp([[0, '#f0c0ff', 1], [0.25, '#c060e0', 1], [0.7, '#8030a0', 0.95], [1, '#401050', 0]]),
    leaf: ramp([[0, '#e8ffb0', 1], [0.4, '#7ad040', 1], [0.8, '#3a9a28', 0.9], [1, '#1a5a18', 0]]),
    grassGlow: ramp([[0, '#d8ffa0', 0.9], [1, '#40c040', 0]]),
    solar: ramp([[0, '#ffffff', 1], [0.3, '#fffbd0', 1], [0.7, '#c8ff70', 0.9], [1, '#60d040', 0]]),
    dark: ramp([[0, '#d0c0d8', 0.9], [0.4, '#5a4060', 0.9], [1, '#1a1020', 0]]),
    hyper: ramp([[0, '#ffffff', 1], [0.3, '#ffe8c0', 1], [0.7, '#ff9a50', 0.9], [1, '#c04020', 0]]),
    star: ramp([[0, '#ffffff', 1], [0.4, '#fff4a0', 1], [1, '#ffc020', 0]]),
    bug: ramp([[0, '#f0ffb0', 1], [0.4, '#b8e040', 1], [1, '#5a8a10', 0]]),
    fight: ramp([[0, '#ffffff', 1], [0.3, '#ffd0a0', 1], [0.7, '#ff7a30', 0.9], [1, '#a03010', 0]]),
    // pixelmon-battle không có hệ Tiên: dùng màu hồng của Moonblast
    fairy: ramp([[0, '#ffffff', 1], [0.3, '#ffe0f4', 1], [0.7, '#ffafe6', 0.9], [1, '#c8509a', 0]]),
  };
  // tâm trắng nóng, rồi màu của hệ, rồi tối dần (VC của pixelmon-battle)
  const typeRamp = (rgb) => [[0, [255, 255, 255], 1], [0.35, rgb, 1], [1, rgb.map(v => (v * 0.35) | 0), 0]];
  const TYPE_RGB = {
    normal: [230, 225, 210], fire: [255, 150, 50], water: [90, 170, 255], electric: [255, 230, 80], grass: [120, 220, 90],
    ice: [170, 235, 255], fighting: [255, 120, 70], poison: [190, 90, 230], ground: [210, 170, 100], flying: [200, 225, 255],
    psychic: [255, 110, 190], bug: [170, 210, 60], rock: [200, 180, 130], ghost: [150, 110, 220], dragon: [120, 110, 255],
    dark: [120, 90, 120], steel: [210, 220, 235], fairy: [255, 170, 220],
  };
  // kiểu vụ nổ khi trúng của từng hệ (M8e của pixelmon-battle; hệ Tiên do mình thêm)
  const HIT_KIND = {
    fire: 'fire', water: 'water', electric: 'elec', ghost: 'ghost', poison: 'poison', grass: 'leaf', rock: 'rock', dark: 'dark',
    dragon: 'dragon', psychic: 'psychic', ice: 'ice', flying: 'wind', fairy: 'fairy',
  };
  const TYPE_PAL = {
    fire: PALETTES.fire, water: PALETTES.water, electric: PALETTES.elec, grass: PALETTES.leaf, ice: PALETTES.ice, fighting: PALETTES.fight, poison: PALETTES.sludge,
    flying: PALETTES.wind, psychic: PALETTES.psy, bug: PALETTES.bug, rock: PALETTES.rock, ghost: PALETTES.ghost, dragon: PALETTES.dragon, dark: PALETTES.dark, fairy: PALETTES.fairy,
  };
  const getTypeRgb = (type) => TYPE_RGB[type] || TYPE_RGB.normal;
  const getTypePalette = (type) => TYPE_PAL[type] || typeRamp(getTypeRgb(type));

  function sampleColorRamp(stops, t) {
    if (t <= stops[0][0]) return stops[0];
    for (let i = 1; i < stops.length; i++) {
      if (t > stops[i][0]) continue;
      const a = stops[i - 1], b = stops[i], k = (t - a[0]) / (b[0] - a[0]);
      return [t, a[1].map((v, j) => v + (b[1][j] - v) * k), a[2] + (b[2] - a[2]) * k];
    }
    return stops[stops.length - 1];
  }

  // ---------------------------------------------------------------- đốm sáng cộng màu (W của pixelmon-battle)
  const glowCache = new Map();
  function glowSprite(rgb) {
    // Làm tròn màu theo bước 16 để các màu gần nhau dùng chung một sprite, giữ bộ đệm nhỏ
    const roundedRgb = rgb.map(v => Math.min(255, Math.round(v / 16) * 16)), key = roundedRgb.join(',');
    const cached = glowCache.get(key);
    if (cached) return cached;
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const spriteContext = sprite.getContext('2d');
    const gradient = spriteContext.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, `rgba(${roundedRgb},1)`);
    gradient.addColorStop(0.35, `rgba(${roundedRgb},0.55)`);
    gradient.addColorStop(1, `rgba(${roundedRgb},0)`);
    spriteContext.fillStyle = gradient;
    spriteContext.fillRect(0, 0, 64, 64);
    glowCache.set(key, sprite);
    return sprite;
  }
  function drawGlow(ctx, x, y, r, rgb, a) {
    if (a <= 0.01 || r <= 0) return;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a, 0, 1);
    ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // hình tròn đặc ghép từ các hàng pixel (pxball của pixelmon-battle)
  function drawPixelCircle(ctx, x, y, r) {
    const cx = Math.round(x), cy = Math.round(y), n = Math.ceil(r);
    for (let d = -n; d <= n; d++) {
      const w = Math.sqrt(Math.max(0, r * r - d * d));
      if (w >= 0.5) ctx.fillRect(Math.round(cx - w), cy + d, Math.round(w * 2), 1);
    }
  }

  // ---------------------------------------------------------------- hệ hạt (danh sách hạt của pixelmon-battle)
  class ParticleSystem {
    constructor() { this.list = []; }
    add(o) {
      const p = Object.assign({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, drag: 0, grav: 0, life: 30, t: 0, size: 2, size1: null, stops: PALETTES.white,
        add: true, shape: 'px', rot: 0, vrot: 0, layer: 'top', bounce: 0, stretch: 1, onDie: null, glow: 0, turb: 0,
        seed: (this.list.length * 7.31) % 6.28,
      }, o);
      if (p.size1 == null) p.size1 = p.size;
      if (this.list.length >= MAX_PARTICLES) this.list.shift();
      this.list.push(p);
      return p;
    }
    update() {
      const keep = [];
      for (const p of this.list) {
        if (++p.t >= p.life) { if (p.onDie) p.onDie(p); continue; }
        if (p.step) p.step(p);   // phần mình thêm: lái hạt (hạt hút máu bay về người hút)
        const d = 1 - p.drag;
        p.vx *= d; p.vy *= d; p.vz *= d;
        p.x += p.vx; p.y += p.vy;
        if (p.turb) { p.x += Math.sin(p.t * 0.55 + p.seed) * p.turb; p.y += Math.cos(p.t * 0.47 + p.seed * 1.3) * p.turb; }
        if (p.grav) {
          p.vz -= p.grav; p.z += p.vz;
          if (p.z < 0) {
            p.z = 0;
            if (p.bounce > 0 && Math.abs(p.vz) > 0.3) { p.vz = -p.vz * p.bounce; p.vx *= 0.6; p.vy *= 0.6; }
            else { p.vz = 0; p.vx *= 0.8; p.vy *= 0.8; }
          }
        } else p.z += p.vz;
        p.rot += p.vrot;
        if (p.kill && p.kill(p)) { if (p.onDie) p.onDie(p); continue; }
        keep.push(p);
      }
      this.list = keep;
    }
    draw(ctx, layer) { for (const p of this.list) if (p.layer === layer) drawParticle(ctx, p); }
  }

  function drawParticle(ctx, p) {
    const k = p.t / p.life, [, c, a] = sampleColorRamp(p.stops, k);
    if (a <= 0.01) return;
    const l = p.size + (p.size1 - p.size) * k, x = p.x, y = p.y - p.z;
    ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
    ctx.globalAlpha = clamp(a, 0, 1);
    const col = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    switch (p.shape) {
      case 'px': {
        const h = Math.max(1, Math.round(l));
        ctx.fillStyle = col; ctx.fillRect(Math.round(x - h / 2), Math.round(y - h / 2), h, h);
        break;
      }
      case 'glow': { const h = l * 2; ctx.drawImage(glowSprite(c), x - h, y - h, h * 2, h * 2); break; }
      case 'pxball': ctx.fillStyle = col; drawPixelCircle(ctx, x, y, Math.max(0.6, l)); break;
      case 'pxpuff': {
        // cụm khói có khối: mảng tối lệch phía sau, màu chính, điểm sáng
        const h = Math.max(0.8, l);
        const tone = (q, light) => `rgb(${c.map(v => Math.round(light ? v + (255 - v) * q : v * q)).join(',')})`;
        ctx.fillStyle = tone(0.55, false); drawPixelCircle(ctx, x + h * 0.18, y + h * 0.22, h);
        ctx.fillStyle = col; drawPixelCircle(ctx, x, y, h * 0.88);
        ctx.fillStyle = tone(0.45, true); drawPixelCircle(ctx, x - h * 0.25, y - h * 0.28, h * 0.5);
        break;
      }
      case 'fog': { const h = l * 2; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(glowSprite(c), x - h, y - h * 0.6, h * 2, h * 1.2); break; }
      case 'streak': {
        const sp = Math.hypot(p.vx, p.vy - p.vz) || 1, len = Math.max(l, sp * p.stretch), ux = p.vx / sp, uy = (p.vy - p.vz) / sp;
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, l * 0.45); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
        break;
      }
      case 'shard':
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(l, 0); ctx.lineTo(0, l * 0.35); ctx.lineTo(-l, 0); ctx.lineTo(0, -l * 0.35); ctx.closePath(); ctx.fill();
        ctx.restore();
        break;
      case 'rose': {
        const pc = p.petal || [220, 40, 70], h = Math.max(1.2, l);
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot || 0); ctx.globalAlpha *= Math.max(0, 1 - k * k);
        ctx.fillStyle = `rgb(${pc.map(v => (v * 0.45) | 0)})`; ctx.beginPath(); ctx.arc(0, 0, h * 1.15, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgb(${pc})`;
        for (let i = 0; i < 5; i++) { const an = (i / 5) * TAU; ctx.beginPath(); ctx.arc(Math.cos(an) * h * 0.5, Math.sin(an) * h * 0.5, h * 0.55, 0, TAU); ctx.fill(); }
        ctx.fillStyle = `rgb(${pc.map(v => Math.min(255, v + 70))})`; ctx.beginPath(); ctx.arc(-h * 0.2, -h * 0.25, h * 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgb(${pc.map(v => (v * 0.6) | 0)})`; ctx.beginPath(); ctx.arc(0, 0, h * 0.28, 0, TAU); ctx.fill();
        ctx.restore();
        break;
      }
      case 'ring':
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.5, (p.width || 2) * (1 - k * 0.7));
        ctx.beginPath(); ctx.ellipse(x, y, l, l * (p.squash || 0.55), 0, 0, TAU); ctx.stroke();
        break;
      case 'crescent':
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(0, 0, l, -1.25, 1.25); ctx.arc(-l * 0.38, 0, l * 0.82, 1.1, -1.1, true); ctx.closePath(); ctx.fill();
        ctx.restore();
        break;
      case 'star':
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.fillStyle = col; ctx.beginPath();
        for (let i = 0; i < 8; i++) { const r = i % 2 ? l * 0.3 : l, an = (i / 8) * TAU; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); }
        ctx.closePath(); ctx.fill(); ctx.restore();
        break;
    }
    if (p.glow) {
      const h = l * p.glow;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a * 0.6, 0, 1);
      ctx.drawImage(glowSprite(c), x - h, y - h, h * 2, h * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------- tia và tia sét
  // Dải thuôn, gợn sóng từ (x0, y0) đến (x1, y1), mỗi lớp tô một lần { w, color, a, add } (Il của pixelmon-battle).
  function drawRibbon(ctx, x0, y0, x1, y1, layers, t = 0, wob = 0.15, freq = 0.35) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.5) return;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len, n = Math.max(2, Math.ceil(len / 3));
    for (const L of layers) {
      ctx.globalCompositeOperation = L.add ? 'lighter' : 'source-over'; ctx.globalAlpha = L.a; ctx.fillStyle = L.color;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n, taper = Math.min(1, (k * len) / (L.taper || 6));
        pts.push([x0 + ux * k * len, y0 + uy * k * len, (L.w * (1 + wob * Math.sin(t * 0.5 + k * len * freq + (L.phase || 0))) * (0.55 + 0.45 * taper)) / 2]);
      }
      ctx.beginPath();
      pts.forEach(([x, y, h], i) => (i ? ctx.lineTo(x - uy * h, y + ux * h) : ctx.moveTo(x - uy * h, y + ux * h)));
      for (let i = pts.length - 1; i >= 0; i--) { const [x, y, h] = pts[i]; ctx.lineTo(x + uy * h, y - ux * h); }
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x1, y1, pts[pts.length - 1][2], 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // đường sét gấp khúc, lệch mạnh nhất ở khoảng giữa (jl của pixelmon-battle)
  function createJaggedPath(x0, y0, x1, y1, n, amp) {
    const pts = [{ x: x0, y: y0 }], d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d, ny = (x1 - x0) / d;
    for (let i = 1; i < n; i++) {
      const k = i / n, o = random.range(-1, 1) * amp * Math.sin(k * Math.PI);
      pts.push({ x: x0 + (x1 - x0) * k + nx * o, y: y0 + (y1 - y0) * k + ny * o });
    }
    pts.push({ x: x1, y: y1 });
    return pts;
  }
  // các nét quầng sáng, màu và lõi trắng (v6 của pixelmon-battle)
  function drawBolt(ctx, pts, w, rgb, a) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'miter'; ctx.lineCap = 'square';
    const path = () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); };
    ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${(rgb[2] * 0.4) | 0},${0.45 * a})`; ctx.lineWidth = w * 3.2; path();
    ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`; ctx.lineWidth = w * 1.5; path();
    ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = Math.max(0.6, w * 0.6); path();
    ctx.restore();
  }

  // ---------------------------------------------------------------- vết trên sàn: một lớp pixel phủ lên sàn (lớp vết ướt / băng giá thì mờ dần)
  class GroundMarks {
    constructor(w, h) {
      this.width = w; this.height = h;
      this.canvas = document.createElement('canvas'); this.canvas.width = w; this.canvas.height = h;
      this.context = this.canvas.getContext('2d'); this.imageData = this.context.createImageData(w, h); this.dirty = false;
    }
    px(x, y, rgb, a) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= this.width || y >= this.height || a <= 0) return;
      const d = this.imageData.data, o = (y * this.width + x) * 4, old = d[o + 3] / 255, out = a + old * (1 - a);
      for (let i = 0; i < 3; i++) d[o + i] = (rgb[i] * a + d[o + i] * old * (1 - a)) / out;
      d[o + 3] = out * 255; this.dirty = true;
    }
    flush() { if (this.dirty) { this.context.putImageData(this.imageData, 0, 0); this.dirty = false; } }
    fade(k) { const d = this.imageData.data; for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = d[i] * k; this.dirty = true; }
    blob(x, y, r, rgb, a0, a1, jag = 0.35, sq = 0.7) {
      const bumps = Array.from({ length: 7 }, () => random.range(-jag, jag));
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const an = Math.atan2(dy, dx), m = 1 + bumps[Math.floor(((an + Math.PI) / TAU) * 7) % 7] * 0.6, f = Math.hypot(dx, dy / sq) / (r * m);
        if (f < 1 && Math.random() > f * f * 0.5) this.px(x + dx, y + dy, rgb, a1 + (a0 - a1) * (1 - f));
      }
    }
    scorch(x, y, r) {
      this.blob(x, y, r * 1.25, [58, 40, 30], 0.35, 0.12, 0.4); this.blob(x, y, r, [30, 20, 16], 0.85, 0.35, 0.35); this.blob(x, y, r * 0.45, [18, 12, 10], 0.7, 0.3, 0.3);
      for (let i = 0; i < r * 1.5; i++) { const an = random.range(0, TAU), d = random.range(0.8, 1.5) * r; this.px(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.7, [60, 44, 34], 0.6); }
      this.embers(x, y, r);
    }
    // tàn lửa cam còn đỏ trong lòng hố cháy (hố của pixelmon-battle)
    embers(x, y, r) {
      for (let i = 0; i < r * 1.2; i++) {
        const angle = random.range(0, TAU), distance = random.range(0, 0.6) * r;
        this.px(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.7, random.chance(0.5) ? [255, 150, 50] : [210, 70, 20], 0.9);
      }
    }
    // mảng đất bị xới: nâu, lấm chấm hạt đất sẫm và sáng, như sân pixelmon-battle sau nhiều đòn đánh
    dirt(x, y, r) {
      this.blob(x, y, r, [104, 70, 46], 0.7, 0.45, 0.5, 0.65);
      for (let i = 0; i < r * 2; i++) {
        const angle = random.range(0, TAU), distance = random.range(0, 1) * r;
        this.px(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.65, random.chance(0.6) ? [70, 44, 28] : [150, 112, 76], 0.8);
      }
    }
    crack(x, y, n, ang, depth = 0) {
      for (let i = 0; i < n; i++) {
        ang += random.range(-0.45, 0.45); x += Math.cos(ang); y += Math.sin(ang) * 0.75;
        this.px(x, y, [26, 20, 14], 0.95); this.px(x, y + 1, [140, 124, 100], 0.35);
        if (depth < 2 && random.chance(0.06)) this.crack(x, y, n * random.range(0.3, 0.55), ang + random.sign() * random.range(0.5, 1.1), depth + 1);
      }
    }
    crater(x, y, r) {
      this.dirt(x, y, r * 2);
      this.blob(x, y, r, [44, 34, 26], 0.55, 0.25, 0.25);
      for (let an = 0; an < TAU; an += 0.04) {
        const d = r * random.range(0.92, 1.08);
        this.px(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.7, [24, 18, 12], 0.85);
        if (Math.sin(an) > 0) this.px(x + Math.cos(an) * (d + 1), y + Math.sin(an) * (d + 1) * 0.7, [168, 150, 120], 0.45);
      }
      for (let i = 0; i < 6; i++) this.crack(x, y, r * random.range(0.8, 1.6), random.range(0, TAU));
      this.embers(x, y, r);
    }
    wet(x, y, r) { this.blob(x, y, r, [40, 52, 66], 0.5, 0.18, 0.45); this.blob(x + r * 0.1, y - r * 0.1, r * 0.35, [120, 170, 210], 0.25, 0.05, 0.3); }
    frost(x, y, r) {
      this.blob(x, y, r, [200, 232, 250], 0.45, 0.1, 0.4);
      for (let i = 0; i < r; i++) {
        const an = random.range(0, TAU), d = random.range(0, r), px = x + Math.cos(an) * d, py = y + Math.sin(an) * d * 0.7;
        this.px(px, py, [255, 255, 255], 0.9);
        if (random.chance(0.3)) { this.px(px + 1, py, [160, 220, 255], 0.8); this.px(px, py - 1, [160, 220, 255], 0.8); }
      }
    }
    claw(x, y, ang, len = 18) {
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      for (let r = -1; r <= 1; r++) {
        const cx = x + nx * r * 4, cy = y + ny * r * 4, n = Math.ceil(len);
        for (let i = 0; i <= n; i++) { const k = i / n - 0.5; this.px(cx + Math.cos(ang) * len * k, cy + Math.sin(ang) * len * k, [24, 16, 12], 0.8); }
      }
    }
  }

  // ---------------------------------------------------------------- dáng vẻ của từng chiêu
  const FIRE = { flame: PALETTES.flame, core: PALETTES.flameCore, ember: PALETTES.ember, rgb: [255, 150, 50] };
  const DRAGONFIRE = { flame: PALETTES.dragon, core: PALETTES.dragonGlow, ember: PALETTES.dragon, rgb: [150, 100, 255] };
  const PROJECTILE_LOOK = {
    ember: 'ember', fire_blast: 'fireball', flamethrower: 'flamethrower', dragon_rage: 'flame', dragon_breath: 'flame',
    water_gun: 'watergun', hydro_pump: 'jet', bubble_beam: 'bubble', octazooka: 'orb', water_pulse: 'waterpulse',
    thunder_shock: 'bolt', thunderbolt: 'thunderbolt', air_slash: 'airslash',
    hyper_beam: 'beam', solar_beam: 'beam', ice_beam: 'beam', aurora_beam: 'beam', psybeam: 'beam', signal_beam: 'beam', aeroblast: 'beam',
    shadow_ball: 'orb', dark_pulse: 'orb', dragon_pulse: 'dragonpulse', moonblast: 'moonblast', sludge: 'orb', acid: 'orb', confusion: 'confusion',
    absorb: 'drain', mega_drain: 'drain', giga_drain: 'drain', swift: 'star', razor_leaf: 'leaf',
    earth_power: 'earthpower',
    feint: 'feint', brine: 'brine', ice_shard: 'iceshard', inferno: 'inferno', mud_shot: 'rock', smack_down: 'rock',
    overheat: 'overheat', bug_buzz: 'sound', uproar: 'sound', electro_ball: 'electroball', tri_attack: 'triattack', leaf_storm: 'leafstorm', magical_leaf: 'leaf',
    flash_cannon: 'flashcannon', draco_meteor: 'meteor', seed_bomb: 'seedbomb',
    rock_throw: 'rock', stone_edge: 'stoneedge', ancient_power: 'rock', bone_club: 'rock', bonemerang: 'rock', mud_slap: 'rock',
    gust: 'wind', icy_wind: 'wind', fairy_wind: 'wind', poison_sting: 'needle', twineedle: 'needle',
  };
  const PROJECTILE_LOOK_BY_TYPE = { fire: 'fireball', water: 'water', electric: 'bolt', grass: 'leaf', rock: 'rock', ground: 'rock', flying: 'wind' };
  // kiểu và màu của quả cầu năng lượng (k8e / v8e của pixelmon-battle)
  const ORB = {
    shadow_ball: ['ghost', [140, 80, 225]], dark_pulse: ['dark', [140, 90, 170]],
    sludge: ['sludge', [190, 90, 230]], acid: ['sludge', [175, 85, 205]],
    octazooka: ['water', [70, 80, 110]],
  };
  // màu [viền ngoài, thân, lõi], dải màu hạt, ánh sáng, mảnh vụn dọc tia (theo Ice Beam của pixelmon-battle)
  const BEAM = {
    ice_beam: { c: ['#5ab8ff', '#9fe6ff', '#ffffff'], pal: PALETTES.ice, rgb: [150, 220, 255], bits: 'shard' },
    aurora_beam: { c: ['#ff7ad0', '#bff6ff', '#ffffff'], pal: PALETTES.aura, rgb: [190, 230, 255], bits: 'star' },
    hyper_beam: { c: ['#ff7a30', '#ffd8a0', '#ffffff'], pal: PALETTES.hyper, rgb: [255, 160, 70], bits: 'streak' },
    solar_beam: { c: ['#60d040', '#e6ff9a', '#ffffff'], pal: PALETTES.solar, rgb: [215, 255, 120], bits: 'glow' },
    psybeam: { c: ['#f070c8', '#ffc8f0', '#ffffff'], pal: PALETTES.psy, rgb: [255, 120, 220], bits: 'ring' },
    signal_beam: { c: ['#b8e040', '#ffd8f0', '#ffffff'], pal: PALETTES.bug, rgb: [200, 230, 120], bits: 'star' },
    aeroblast: { c: ['#a8e0ff', '#ffffff', '#ffffff'], pal: PALETTES.wind, rgb: [200, 240, 255], bits: 'streak' },
  };
  // Độ dài tối đa của thân tia (pixel sprite): tia trông như được bắn đi, không nối liền hai bên
  const BEAM_LEN = 70;
  // Thân tia Thunderbolt và dòng lửa Flamethrower dài tối đa chừng này (pixel sprite)
  const THUNDERBOLT_LENGTH = 60, FLAME_STREAM_LENGTH = 46, WATER_GUN_LENGTH = 34;
  // Flash Cannon: bề dày thân tia so với cỡ đạn
  const FLASH_CANNON_WIDTH = 2.2;
  // Draco Meteor: số khối rơi, cách nhau bao lâu, rơi mất bao lâu (tick); rơi từ độ cao và lệch ngang này (pixel sprite)
  const METEOR_SHOWER_COUNT = 5, METEOR_SHOWER_GAP_TICKS = 5, METEOR_FALL_TICKS = 14, METEOR_FALL_HEIGHT = 70, METEOR_DRIFT_X = -30;
  // Hurricane / Twister: số cột lốc, thời gian (tick), tốc độ quay quanh chỗ người ra chiêu (radian/tick), dáng phễu (pixel sprite)
  const TORNADO_COUNT = 2, TORNADO_LIFE = 40, TORNADO_GROW_TICKS = 8, TORNADO_FADE_TICKS = 10, TORNADO_ORBIT_SPEED = 0.08;
  const TORNADO_HEIGHT = 46, TORNADO_TOP_RADIUS = 14, TORNADO_RINGS = 12;
  const HURRICANE_COLOR = '235,245,255', TWISTER_COLOR = '170,140,255';
  // Dragon Pulse: bề dày thân rồng so với cỡ đạn, độ uốn lượn lớn nhất (pixel sprite), cỡ đầu rồng so với bề dày thân
  const DRAGON_PULSE_WIDTH = 1.1, DRAGON_PULSE_SWAY = 12, DRAGON_HEAD_SCALE = 1.7;
  // Moonblast: bề dày tia so với cỡ đạn; bông hoa nở ở chỗ trúng: thời gian (tick) và bán kính lớn nhất (pixel sprite)
  const MOONBLAST_WIDTH = 1.0, MOONBLAST_BLOOM_LIFE = 24, MOONBLAST_BLOOM_SIZE = 22;
  // Cột đá Stone Edge: trồi lên, đứng một lúc rồi lún xuống (tick)
  const STONE_SPIKE_LIFE = 34, STONE_SPIKE_RISE_TICKS = 4, STONE_SPIKE_SINK_TICKS = 8;
  // Vết nứt mạng nhện của Earthquake: lan hết trong chừng này tick, rồi mờ dần (vết vẫn còn trên sàn)
  const EARTHQUAKE_CRACK_COUNT = 8, EARTHQUAKE_CRACK_GROW_TICKS = 18, EARTHQUAKE_CRACK_LIFE = 50;

  // Vết nứt toả ra từ (x, y) như mạng nhện: mỗi nhánh chính đi xa gần hết bán kính, rẽ thêm nhánh con.
  // delay: số tick nhánh bắt đầu lan (nhánh con chờ nhánh chính lan tới chỗ rẽ). Sàn nhìn nghiêng nên trục y ép lại.
  function createSpiderCracks(x, y, radius) {
    const cracks = [];
    const walk = (startX, startY, angle, length, delay) => {
      const points = [{ x: startX, y: startY }];
      let px = startX, py = startY;
      for (let step = 0; step < length / 2; step++) {
        angle += random.range(-0.3, 0.3);
        px += Math.cos(angle) * 2; py += Math.sin(angle) * 1.2;
        points.push({ x: px, y: py });
      }
      cracks.push({ points, delay });
      return points;
    };
    for (let k = 0; k < EARTHQUAKE_CRACK_COUNT; k++) {
      const angle = (k / EARTHQUAKE_CRACK_COUNT) * TAU + random.range(-0.25, 0.25);
      const main = walk(x, y, angle, radius * random.range(0.6, 1), 0);
      for (let branch = 0; branch < 2; branch++) {
        const at = random.int(Math.floor(main.length * 0.3), main.length - 2);
        walk(main[at].x, main[at].y, angle + random.sign() * random.range(0.5, 1), radius * random.range(0.2, 0.4), (at / main.length) * EARTHQUAKE_CRACK_GROW_TICKS);
      }
    }
    return cracks;
  }

  // Vẽ các vết nứt đang lan: rãnh tối và đường sáng nóng bên trong, sáng tắt dần khi đã lan hết
  function drawSpiderCracks(ctx, cracks, age) {
    const fade = age > EARTHQUAKE_CRACK_LIFE - 20 ? (EARTHQUAKE_CRACK_LIFE - age) / 20 : 1;
    const glow = Math.max(0, 1 - Math.max(0, age - EARTHQUAKE_CRACK_GROW_TICKS) / 16);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const crack of cracks) {
      const grow = clamp((age - crack.delay) / EARTHQUAKE_CRACK_GROW_TICKS, 0, 1), count = Math.ceil(crack.points.length * grow);
      if (count < 2) continue;
      const trace = () => { ctx.beginPath(); ctx.moveTo(crack.points[0].x, crack.points[0].y); for (let i = 1; i < count; i++) ctx.lineTo(crack.points[i].x, crack.points[i].y); };
      trace(); ctx.strokeStyle = `rgba(26,20,14,${0.9 * fade})`; ctx.lineWidth = 2.2; ctx.stroke();
      if (glow > 0) { trace(); ctx.strokeStyle = `rgba(255,190,90,${0.85 * glow * fade})`; ctx.lineWidth = 0.8; ctx.stroke(); }
    }
    ctx.restore();
  }

  // Cột đá nhọn của Stone Edge đứng ở chân (x, y): viền tối, thân đá, mặt bên trái hứng sáng
  function drawStoneSpike(ctx, x, y, height, width, lean) {
    const tipX = x + lean * height, tipY = y - height;
    ctx.fillStyle = '#4d3f2c';
    ctx.beginPath(); ctx.moveTo(x - width - 1, y + 1); ctx.lineTo(tipX, tipY - 1); ctx.lineTo(x + width + 1, y + 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a7656';
    ctx.beginPath(); ctx.moveTo(x - width, y); ctx.lineTo(tipX, tipY); ctx.lineTo(x + width, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8b89a';
    ctx.beginPath(); ctx.moveTo(x - width, y); ctx.lineTo(tipX, tipY); ctx.lineTo(x - width * 0.1, y); ctx.closePath(); ctx.fill();
  }

  // Chân ảnh trận đấu nằm dưới toạ độ Pokémon bao nhiêu đơn vị sân (battle-engine vẽ ảnh 104 với tâm ở f.y - 8, chân thấp hơn 104/4)
  const SPRITE_FEET_OFFSET = 18;
  // Mục tiêu đứng sát quá thì vẫn tính như cách chừng này (đơn vị sân), để đường từ đầu không dốc đứng
  const MIN_AIM_DISTANCE = 120;

  // đầu Pokémon (chỗ phóng đạn) theo toạ độ sân, quay về phía nó đang nhìn; null khi ảnh chưa tải
  function getHeadPoint(f) {
    const head = PG.battleHead(f.mon.species, f.mon);
    if (!head) return null;
    const facing = Math.cos(f.facing) > 0 ? 1 : -1;
    return { x: f.x + facing * head.forward, y: f.y + SPRITE_FEET_OFFSET - head.up };
  }

  // vị trí viên đạn theo đơn vị pixelmon-battle: toạ độ, vận tốc mỗi tick, hướng bay, kích thước.
  // Đường bay thật đi ngang thân; hình vẽ lệch về phía đầu, độ lệch giảm dần tới 0 ở chỗ mục tiêu đứng lúc bắn
  // (bay quá thì lệch ngược), nên trông như bắn thẳng từ đầu tới thân mục tiêu.
  function getProjectileGeometry(pr) {
    const size = pr.size / SPRITE_SCALE;
    const fade = 1 - Math.hypot(pr.x - pr.ox, pr.y - pr.oy) / pr.aimDistance, fadeRate = Math.hypot(pr.vx, pr.vy) / pr.aimDistance;
    const x = pr.x + pr.headDx * fade, y = pr.y + pr.headDy * fade;
    const vx = pr.vx - pr.headDx * fadeRate, vy = pr.vy - pr.headDy * fadeRate;
    return {
      x: x / SPRITE_SCALE,
      y: y / SPRITE_SCALE,
      vx: vx / SPRITE_SCALE / TICKS_PER_SECOND,
      vy: vy / SPRITE_SCALE / TICKS_PER_SECOND,
      speed: Math.hypot(vx, vy) / SPRITE_SCALE / TICKS_PER_SECOND,
      angle: Math.atan2(vy, vx),
      size,
      // 6 = cỡ một cụm lửa Flamethrower của pixelmon-battle; các công thức phóng to/thu nhỏ hiệu ứng theo tỉ lệ này
      sizeScale: size / 6,
      // Quãng đã bay tính từ đầu, để vệt và tia không dài hơn đoạn đường viên đạn thực sự đi qua
      traveled: Math.hypot(x - pr.ox - pr.headDx, y - pr.oy - pr.headDy) / SPRITE_SCALE,
    };
  }

  function drawOrb(ctx, x, y, r, look, rgb) {
    const dk = rgb.map(v => (v * 0.4) | 0);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = look === 'water' ? 'rgba(10,40,110,0.9)' : 'rgba(20,10,30,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, r + 1.3, 0, TAU); ctx.fill();
    if (look === 'sludge') for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.6; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, r * 0.42 + 1.2, 0, TAU); ctx.fill(); }
    const c0 = look === 'ghost' ? [30, 10, 50] : look === 'dark' ? [40, 20, 50] : [255, 255, 255], c1 = look === 'ghost' ? [120, 60, 200] : rgb;
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, `rgb(${c0})`); g.addColorStop(0.45, `rgb(${c1})`); g.addColorStop(1, `rgb(${dk})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    if (look === 'sludge') {
      ctx.fillStyle = `rgb(${c1})`;
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.6; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, r * 0.42, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(240,200,255,0.85)'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, TAU); ctx.fill();
    } else if (look === 'water') {
      ctx.strokeStyle = 'rgba(230,248,255,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, -2.4, -1.2); ctx.stroke();
    }
    ctx.restore();
  }

  // tảng đá lồi lõm nhìn từ trên xuống, chiếu sáng từ góc trên bên trái
  function drawRockPx(ctx, x, y, r, rot, seed, fill = '#8a7656', lit = '#b8a283', edge = '#4d3f2c') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, d = r * (0.75 + (((i * 37 + seed) % 10) / 40)); ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
    ctx.closePath(); ctx.fillStyle = edge; ctx.fill();
    ctx.scale(0.8, 0.8); ctx.fillStyle = fill; ctx.fill();
    ctx.fillStyle = lit; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.35, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // Thiên thạch đang rơi chéo xuống điểm chạm đất: bóng trên sàn lớn dần, đuôi lửa cam rồi tím, khối đá cháy ở đầu
  function drawFallingMeteor(ctx, landX, landY, progress, seed) {
    const x = landX + METEOR_DRIFT_X * (1 - progress), y = landY - METEOR_FALL_HEIGHT * (1 - progress);
    ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.25 * progress})`;
    ctx.beginPath(); ctx.ellipse(landX, landY, 3 + progress * 4, 1.5 + progress * 2, 0, 0, TAU); ctx.fill();
    // hướng ngược về phía trời, nơi thiên thạch rơi tới
    const length = Math.hypot(METEOR_DRIFT_X, METEOR_FALL_HEIGHT), skyX = METEOR_DRIFT_X / length, skyY = -METEOR_FALL_HEIGHT / length;
    for (let k = 1; k <= 6; k++) drawGlow(ctx, x + skyX * k * 5, y + skyY * k * 5, 10 - k, k < 3 ? [255, 170, 90] : [170, 110, 255], 0.7 - k * 0.09);
    drawGlow(ctx, x, y, 12, [255, 190, 120], 0.8);
    drawRockPx(ctx, x, y, 5, progress * 6 + seed, seed, ...METEOR_ROCK);
  }

  // Một cột lốc hình phễu: các vòng elip hở xoay tròn, hẹp ở chân và loe rộng lên trên, uốn lắc theo thời gian
  function drawTornado(ctx, x, groundY, age, color) {
    const grow = Math.min(1, (age + 1) / TORNADO_GROW_TICKS), fade = Math.min(1, (TORNADO_LIFE - age) / TORNADO_FADE_TICKS);
    const height = TORNADO_HEIGHT * grow;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 1.6;
    for (let k = 0; k < TORNADO_RINGS; k++) {
      const t = k / (TORNADO_RINGS - 1), ringY = groundY - t * height, radiusX = 3 + t * t * TORNADO_TOP_RADIUS;
      const sway = Math.sin(age * 0.25 + t * 3) * 3 * t, start = age * 0.5 + k * 0.9;
      ctx.strokeStyle = `rgba(${color},${fade * (0.35 + 0.5 * t)})`;
      ctx.beginPath(); ctx.ellipse(x + sway, ringY, radiusX, radiusX * 0.3, 0, start, start + Math.PI * 1.3); ctx.stroke();
    }
    ctx.restore();
  }

  // Trái tim: hai nửa tròn phía trên và mũi nhọn phía dưới, tâm ở (x, y)
  function drawHeart(ctx, x, y, size, color) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.arc(x - size * 0.5, y - size * 0.2, size * 0.55, Math.PI, 0);
    ctx.arc(x + size * 0.5, y - size * 0.2, size * 0.55, Math.PI, 0);
    ctx.lineTo(x, y + size); ctx.closePath(); ctx.fill();
  }

  // Bông hoa năm cánh hồng (hai lớp cánh), trái tim đỏ ở giữa (Moonblast của pixelmon-battle). size: bán kính hoa
  function drawBloom(ctx, x, y, size, spin, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
    for (const [scale, color] of [[1, '#ff8fcf'], [0.62, '#ffd0ec']]) {
      ctx.fillStyle = color;
      for (let k = 0; k < 5; k++) {
        const angle = spin + (k * TAU) / 5, reach = size * 0.55 * scale;
        ctx.beginPath(); ctx.ellipse(Math.cos(angle) * reach, Math.sin(angle) * reach, reach, size * 0.3 * scale, angle, 0, TAU); ctx.fill();
      }
    }
    drawHeart(ctx, 0, -size * 0.08, size * 0.22, '#e0306a');
    ctx.restore();
  }

  // Thân rồng uốn lượn từ người bắn tới đầu tia, gai xanh sẫm dọc sống lưng, đầu rồng há miệng (Dragon Pulse của pixelmon-battle).
  // Vẽ trong hệ toạ độ đã xoay theo hướng bay: đầu tia ở gốc, thân kéo về phía x âm.
  function drawDragonPulse(ctx, length, width, tick) {
    const count = Math.max(2, Math.ceil(length / 4)), sway = Math.min(DRAGON_PULSE_SWAY, length * 0.12), points = [];
    for (let i = 0; i <= count; i++) {
      const k = i / count;
      points.push({ x: -length * (1 - k), y: sway * Math.sin(k * TAU + tick * 0.15) * Math.sin(k * Math.PI) });
    }
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [lineWidth, color] of [[width * 1.4, '#5a32c8'], [width, '#c8b8ff'], [width * 0.35, '#ffffff']]) {
      ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.beginPath();
      for (const point of points) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
    // gai trên sống lưng, chĩa về phía đuôi
    ctx.fillStyle = '#2a7a8a';
    for (let i = 2; i < points.length - 2; i += 3) {
      const point = points[i], next = points[i + 1], angle = Math.atan2(next.y - point.y, next.x - point.x);
      const dirX = Math.cos(angle), dirY = Math.sin(angle), edge = width * 0.6, tip = edge + width * 0.8;
      ctx.beginPath();
      ctx.moveTo(point.x + dirY * edge, point.y - dirX * edge);
      ctx.lineTo(point.x - dirX * width + dirY * tip, point.y - dirY * width - dirX * tip);
      ctx.lineTo(point.x + dirX * width * 0.6 + dirY * edge, point.y + dirY * width * 0.6 - dirX * edge);
      ctx.closePath(); ctx.fill();
    }
    // đầu rồng: sừng, lòng miệng, hàm trên, hàm dưới, mảng sáng trên đỉnh, răng, mắt
    const h = width * DRAGON_HEAD_SCALE;
    const polygon = (color, corners) => {
      ctx.fillStyle = color; ctx.beginPath();
      for (const [cornerX, cornerY] of corners) ctx.lineTo(cornerX * h, cornerY * h);
      ctx.closePath(); ctx.fill();
    };
    polygon('#3a1a90', [[-0.5, -0.45], [-1.3, -1.0], [-0.1, -0.55]]);
    polygon('#2a1060', [[-0.2, 0], [1.0, -0.1], [0.9, 0.4]]);
    polygon('#7b4dff', [[-0.9, -0.5], [0.2, -0.6], [1.1, -0.15], [0.2, -0.02], [-0.9, 0.1]]);
    polygon('#7b4dff', [[-0.8, 0.15], [0.2, 0.12], [0.9, 0.45], [-0.5, 0.55]]);
    polygon('#c9b2ff', [[-0.7, -0.45], [0.2, -0.55], [0.7, -0.3], [-0.6, -0.3]]);
    for (const toothX of [0.35, 0.6, 0.85]) {
      const edgeY = -0.03 - (toothX - 0.2) * 0.14;
      polygon('#ffffff', [[toothX - 0.06, edgeY], [toothX + 0.06, edgeY], [toothX, edgeY + 0.15]]);
    }
    ctx.fillStyle = '#fff6a0'; ctx.fillRect(-h * 0.15, -h * 0.38, h * 0.18, h * 0.12);
    ctx.restore();
  }

  const PROJECTILE_RECIPES = {
    // Flamethrower: dòng lửa của pixelmon-battle, phun dọc theo đường bay của viên đạn
    flame: {
      trail(fx, pr, geometry) {
        const P = pr.move.type === 'dragon' ? DRAGONFIRE : FIRE;
        for (let i = 0; i < 2; i++) {
          const a = geometry.angle + random.range(-0.25, 0.25), sp = random.range(0.2, 0.6) * geometry.speed, back = random.range(0, 1);
          fx.add({ x: geometry.x - geometry.vx * back, y: geometry.y - geometry.vy * back, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: random.int(9, 15), size: 1.2,
            size1: random.range(4.5, 6.5) * geometry.sizeScale, stops: P.flame, shape: i ? 'pxball' : 'pxpuff', add: false, turb: 0.35,
            onDie: (q) => { if (random.chance(0.07)) fx.add({ x: q.x, y: q.y, vx: q.vx * 0.08, vy: -0.35, life: random.int(18, 30), size: 3, size1: 7, stops: PALETTES.smoke, shape: 'pxpuff', add: false }); } });
        }
        fx.add({ x: geometry.x, y: geometry.y, vx: geometry.vx * 0.5, vy: geometry.vy * 0.5, life: 4, size: 2.5 * geometry.sizeScale, size1: 4 * geometry.sizeScale, stops: P.core, shape: 'glow' });
        if (random.chance(0.6)) {
          const a = geometry.angle + random.range(-0.6, 0.6), sp = random.range(1, 2.5);
          fx.add({ x: geometry.x, y: geometry.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: random.range(0.3, 1.2), grav: 0.08, life: random.int(14, 26), size: 1, stops: P.ember, shape: 'px', glow: 3 });
        }
        fx.light(geometry.x, geometry.y, 18 * geometry.sizeScale, P.rgb, 0.6);
      },
    },
    // Fire Blast / Ember: quả cầu trắng nóng bọc hai lớp sáng (Fire Blast của pixelmon-battle)
    fireball: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.45;
        drawGlow(ctx, geometry.x, geometry.y, r * 9, [255, 100, 20], 0.55); drawGlow(ctx, geometry.x, geometry.y, r * 4.2, [255, 220, 140], 1);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(geometry.x, geometry.y, r * (1 + 0.14 * Math.sin(pr.age)), 0, TAU); ctx.fill();
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x + random.range(-0.4, 0.4) * geometry.size, y: geometry.y + random.range(-0.4, 0.4) * geometry.size, vx: -geometry.vx * 0.15 + random.range(-0.3, 0.3), vy: -geometry.vy * 0.15 + random.range(-0.4, 0.1),
          life: random.int(10, 16), size: geometry.size * 0.35, size1: geometry.size * 0.8, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.8, 0.8), vy: random.range(-0.8, 0.4), vz: random.range(0.3, 1), grav: 0.08, life: random.int(14, 24), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
        fx.light(geometry.x, geometry.y, geometry.size * 4, [255, 130, 40], 0.7);
      },
    },
    water: {
      body(ctx, pr, geometry) {
        drawGlow(ctx, geometry.x, geometry.y, geometry.size * 2.5, [90, 180, 255], 0.6);
        ctx.fillStyle = '#47b4ff'; drawPixelCircle(ctx, geometry.x, geometry.y, geometry.size * 0.55);
        ctx.fillStyle = '#e8faff'; drawPixelCircle(ctx, geometry.x - geometry.size * 0.15, geometry.y - geometry.size * 0.15, geometry.size * 0.25);
      },
      trail(fx, pr, geometry) {
        for (let i = 0; i < 2; i++) fx.add({ x: geometry.x, y: geometry.y, z: 2, vx: -geometry.vx * 0.2 + random.range(-0.5, 0.5), vy: -geometry.vy * 0.2 + random.range(-0.5, 0.5), vz: random.range(0, 1), grav: 0.15, life: random.int(10, 18), size: random.range(1, 2), stops: PALETTES.water, shape: 'px', glow: 2 });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: geometry.vx * 0.1, vy: geometry.vy * 0.1, life: random.int(8, 14), size: geometry.size * 0.45, size1: geometry.size * 0.8, stops: PALETTES.foam, shape: 'pxball', add: false });
        fx.light(geometry.x, geometry.y, geometry.size * 3, [90, 180, 255], 0.5);
      },
    },
    // Hydro Pump: dải nước cuộn sau phần đầu sủi bọt
    jet: {
      body(ctx, pr, geometry, fx) {
        const w = geometry.size * 0.8, L = Math.min(geometry.traveled, BEAM_LEN), tx = geometry.x - Math.cos(geometry.angle) * L, ty = geometry.y - Math.sin(geometry.angle) * L;
        drawRibbon(ctx, tx, ty, geometry.x, geometry.y, [{ w: w * 2.2, color: '#1d5fd6', a: 0.35, add: true }, { w, color: '#47b4ff', a: 0.95 }, { w: w * 0.4, color: '#e8faff', a: 1 }], fx.tick, 0.2, 0.6);
        ctx.fillStyle = '#ffffff'; drawPixelCircle(ctx, geometry.x, geometry.y, w * 0.7);
      },
      trail(fx, pr, geometry) {
        for (let i = 0; i < 3; i++) {
          const a = geometry.angle + Math.PI + random.range(-1.2, 1.2), sp = random.range(0.6, 2);
          fx.add({ x: geometry.x, y: geometry.y, z: 3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: random.range(0.5, 2), grav: 0.2, life: random.int(14, 24), size: random.range(1, 2.2), stops: PALETTES.water, shape: 'px', glow: 2 });
        }
        fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.4, 0.4), vy: random.range(-0.6, 0), life: random.int(12, 20), size: geometry.size * 0.4, size1: geometry.size * 0.9, stops: PALETTES.foam, shape: 'pxball', add: false });
        if (pr.age % 4 === 0) fx.add({ x: geometry.x, y: geometry.y, life: random.int(20, 30), size: 3, size1: 9, stops: PALETTES.mist, shape: 'fog' });
        fx.light(geometry.x, geometry.y, 30, [90, 180, 255], 0.6);
      },
    },
    bubble: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.75;
        ctx.fillStyle = 'rgba(160,220,255,0.25)'; ctx.beginPath(); ctx.arc(geometry.x, geometry.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(216,244,255,0.95)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(geometry.x, geometry.y, r, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(geometry.x - r * 0.45), Math.round(geometry.y - r * 0.5), 1, 1);
      },
      trail(fx, pr, geometry) {
        if (pr.age % 3 === 0) fx.add({ x: geometry.x + random.range(-2, 2), y: geometry.y + random.range(-2, 2), vy: -random.range(0.1, 0.4), life: random.int(12, 20), size: 0.8, size1: 2, stops: PALETTES.foam, shape: 'ring', squash: 1, width: 0.8, add: false });
      },
    },
    bolt: {
      body(ctx, pr, geometry) {
        drawGlow(ctx, geometry.x, geometry.y, geometry.size * 3, [255, 230, 90], 0.8);
        ctx.fillStyle = '#fffbe0'; drawPixelCircle(ctx, geometry.x, geometry.y, geometry.size * 0.35);
      },
      trail(fx, pr, geometry) {
        const L = Math.min(geometry.traveled, 18 * geometry.sizeScale), tx = geometry.x - Math.cos(geometry.angle) * L, ty = geometry.y - Math.sin(geometry.angle) * L;
        if (pr.age % 2 === 0) fx.bolt(createJaggedPath(tx, ty, geometry.x, geometry.y, 6, 4 * geometry.sizeScale), 3, 1.4 * geometry.sizeScale);
        if (random.chance(0.5)) {
          const a = random.range(0, TAU), sp = random.range(1.5, 3.5);
          fx.add({ x: geometry.x, y: geometry.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.1, life: random.int(6, 10), size: 1.4, stops: PALETTES.elec, shape: 'streak', stretch: 2, glow: 2 });
        }
        fx.light(geometry.x, geometry.y, 30 * geometry.sizeScale, [255, 240, 120], 0.7);
      },
    },
    beam: {
      body(ctx, pr, geometry, fx) {
        const b = BEAM[pr.move.id] || BEAM.hyper_beam, w = geometry.size * 0.9, L = Math.min(geometry.traveled, BEAM_LEN);
        const tx = geometry.x - Math.cos(geometry.angle) * L, ty = geometry.y - Math.sin(geometry.angle) * L;
        drawRibbon(ctx, tx, ty, geometry.x, geometry.y, [{ w: w * 2.4, color: b.c[0], a: 0.3, add: true }, { w, color: b.c[1], a: 0.95 }, { w: w * 0.45, color: b.c[2], a: 1, add: true }], fx.tick, 0.1, 0.8);
        drawGlow(ctx, geometry.x, geometry.y, w * 4.4, b.rgb, 0.8); drawGlow(ctx, tx, ty, w * 2.4, b.rgb, 0.5);
      },
      trail(fx, pr, geometry) {
        const b = BEAM[pr.move.id] || BEAM.hyper_beam, L = Math.min(geometry.traveled, BEAM_LEN), d = random.range(0, L);
        const x = geometry.x - Math.cos(geometry.angle) * d, y = geometry.y - Math.sin(geometry.angle) * d;
        if (b.bits === 'shard') fx.add({ x, y, vx: random.range(-0.5, 0.5), vy: random.range(-0.5, 0.5), life: random.int(10, 18), size: random.range(1.5, 2.5), stops: b.pal, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), glow: 1.5 });
        else if (b.bits === 'star') fx.add({ x, y, vx: random.range(-1, 1), vy: random.range(-1, 0.5), life: random.int(10, 20), size: random.range(1.5, 3), size1: 0, stops: b.pal, shape: 'star', rot: random.range(0, 3) });
        else if (b.bits === 'glow') fx.add({ x, y, vx: random.range(-0.4, 0.4), vy: -random.range(0.2, 0.6), life: random.int(12, 20), size: random.range(1.5, 3), size1: 0.5, stops: b.pal, shape: 'glow' });
        else if (b.bits === 'ring') { if (pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, life: 12, size: geometry.size * 0.6, size1: geometry.size * 1.6, stops: b.pal, shape: 'ring', squash: 1, width: 1.2 }); }
        else { const a = geometry.angle + Math.PI + random.range(-0.5, 0.5), sp = random.range(1, 2.4); fx.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.08, life: random.int(8, 14), size: random.range(1.3, 2.4), stops: b.pal, shape: 'streak', stretch: 2.2 }); }
        fx.light(geometry.x, geometry.y, 26, b.rgb, 0.6); fx.light(x, y, L * 0.4, b.rgb, 0.3);
      },
    },
    orb: {
      body(ctx, pr, geometry) {
        const [look, rgb] = ORB[pr.move.id] || ['energy', getTypeRgb(pr.move.type)], r = geometry.size * 0.75;
        drawGlow(ctx, geometry.x, geometry.y, r * 3, rgb, 0.45);
        drawOrb(ctx, geometry.x, geometry.y, r, look, rgb);
      },
      trail(fx, pr, geometry) {
        const [look, rgb] = ORB[pr.move.id] || ['energy', getTypeRgb(pr.move.type)], r = geometry.size * 0.75;
        const ox = geometry.x + random.range(-r, r) * 0.6, oy = geometry.y + random.range(-r, r) * 0.6;
        if (look === 'ghost') fx.add({ x: ox, y: oy, vy: -random.range(0.4, 0.9), life: random.int(14, 22), size: 2, size1: 5, stops: PALETTES.ghost, shape: 'pxpuff', add: false });
        else if (look === 'dark') fx.add({ x: ox, y: oy, vx: -geometry.vx * 0.3, vy: -geometry.vy * 0.3, life: random.int(10, 16), size: 2, size1: 4, stops: PALETTES.dark, shape: 'pxpuff', add: false });
        else if (look === 'sludge') {
          if (pr.age % 2 === 0) fx.add({ x: ox, y: oy, z: 2, vx: -geometry.vx * 0.1, vy: -geometry.vy * 0.1, grav: 0.12, life: random.int(14, 22), size: random.range(1, 2), stops: PALETTES.sludge, shape: 'pxball', add: false });
        } else if (look === 'water') fx.add({ x: ox, y: oy, vy: -random.range(0.2, 0.5), life: random.int(14, 22), size: 2, size1: 4, stops: PALETTES.dark, shape: 'pxpuff', add: false });
        else {
          fx.add({ x: ox, y: oy, vx: -geometry.vx * 0.2, vy: -geometry.vy * 0.2, life: random.int(8, 14), size: 1.5, stops: typeRamp(rgb), shape: 'px', glow: 2 });
          if (pr.move.type === 'fairy' && pr.age % 3 === 0) fx.add({ x: ox, y: oy, vy: -0.3, life: 14, size: 2.5, size1: 0, stops: PALETTES.fairy, shape: 'star', rot: random.range(0, 3) });
          if (pr.move.type === 'dragon' && pr.age % 2 === 0) fx.add({ x: ox, y: oy, vx: random.range(-0.5, 0.5), vy: random.range(-0.5, 0.5), life: 14, size: 2, stops: PALETTES.dragon, shape: 'shard', rot: random.range(0, TAU), glow: 1.5 });
        }
        fx.light(geometry.x, geometry.y, r * 4, rgb, 0.5);
      },
    },
    drain: {
      body(ctx, pr, geometry) {
        drawGlow(ctx, geometry.x, geometry.y, geometry.size * 2.6, [140, 230, 90], 0.7);
        ctx.fillStyle = '#e8ffb0'; drawPixelCircle(ctx, geometry.x, geometry.y, geometry.size * 0.35);
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x + random.range(-2, 2), y: geometry.y + random.range(-2, 2), vx: random.range(-0.3, 0.3), vy: -random.range(0.1, 0.4), life: random.int(10, 18), size: random.range(1.5, 2.5), size1: 0.5, stops: PALETTES.grassGlow, shape: 'glow' });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.6, 0.6), vy: random.range(-0.6, 0.6), life: random.int(10, 16), size: 1, stops: PALETTES.leaf, shape: 'px', glow: 2 });
        fx.light(geometry.x, geometry.y, 20, [160, 255, 100], 0.45);
      },
    },
    star: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.9;
        drawGlow(ctx, geometry.x, geometry.y, r * 2.4, [255, 230, 120], 0.6);
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(pr.age * 0.3); ctx.fillStyle = '#fff4a0'; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const d = i % 2 ? r * 0.45 : r, a = (i / 10) * TAU - Math.PI / 2; ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
        ctx.closePath(); ctx.fill(); ctx.restore();
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) fx.add({ x: geometry.x + random.range(-2, 2), y: geometry.y + random.range(-2, 2), life: random.int(10, 16), size: 2, size1: 0, stops: PALETTES.star, shape: 'star', rot: random.range(0, 3) });
        fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.2 + random.range(-0.3, 0.3), vy: -geometry.vy * 0.2 + random.range(-0.3, 0.3), life: random.int(8, 12), size: 1, stops: PALETTES.star, shape: 'px', glow: 2 });
      },
    },
    leaf: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 1.1;
        if (pr.move.id === 'magical_leaf') drawGlow(ctx, geometry.x, geometry.y, r * 2.5, [210, 255, 170], 0.6);
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(pr.age * 0.6 + pr.seed);
        ctx.fillStyle = '#2f7a24'; ctx.beginPath(); ctx.ellipse(0, 0, r + 0.6, r * 0.45 + 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7ad040'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.45, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8ffb0'; ctx.fillRect(-r * 0.7, -0.5, r * 1.4, 1);
        ctx.restore();
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.4, 0.4), vy: random.range(-0.4, 0.4), life: random.int(10, 16), size: 1, stops: PALETTES.leaf, shape: 'px', glow: 1.5 });
        if (pr.move.id === 'magical_leaf' && pr.age % 3 === 0) fx.add({ x: geometry.x + random.range(-3, 3), y: geometry.y + random.range(-3, 3), vy: -0.2, life: random.int(12, 18), size: 2, size1: 0, stops: pr.age % 2 ? PALETTES.fairy : PALETTES.solar, shape: 'star', rot: random.range(0, 3) });
      },
    },
    rock: {
      body(ctx, pr, geometry) {
        const id = pr.move.id, r = geometry.size * 0.75, rot = pr.age * 0.15 + pr.seed;
        if (id === 'stone_edge') {
          ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(geometry.angle);
          ctx.fillStyle = '#4d3f2c'; ctx.beginPath(); ctx.moveTo(r * 1.8, 0); ctx.lineTo(0, r * 0.7); ctx.lineTo(-r * 1.2, 0); ctx.lineTo(0, -r * 0.7); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#b8aa88'; ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(0, -r * 0.5); ctx.lineTo(-r * 0.9, 0); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else if (id === 'bone_club' || id === 'bonemerang') {
          ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(pr.age * 0.5);
          ctx.fillStyle = '#5a5040'; ctx.fillRect(-r * 1.3, -1.5, r * 2.6, 3);
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 1.3, sy * 1.3, 2, 0, TAU); ctx.fill(); }
          ctx.fillStyle = '#f0ead8'; ctx.fillRect(-r * 1.3, -0.8, r * 2.6, 1.6);
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 1.3, sy * 1.3, 1.3, 0, TAU); ctx.fill(); }
          ctx.restore();
        } else if (id === 'mud_slap' || id === 'mud_shot') {
          ctx.fillStyle = '#4a3420'; drawPixelCircle(ctx, geometry.x, geometry.y, r + 0.8);
          ctx.fillStyle = '#7a5a30'; drawPixelCircle(ctx, geometry.x, geometry.y, r);
          ctx.fillStyle = '#a8865a'; drawPixelCircle(ctx, geometry.x - r * 0.3, geometry.y - r * 0.3, r * 0.35);
        } else {
          if (id === 'ancient_power') drawGlow(ctx, geometry.x, geometry.y, r * 3.5, [255, 230, 170], 0.6);
          drawRockPx(ctx, geometry.x, geometry.y, r, rot, Math.floor(pr.seed * 10));
        }
      },
      trail(fx, pr, geometry) {
        if (pr.move.id === 'mud_slap' || pr.move.id === 'mud_shot') {
          if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, z: 2, grav: 0.15, vx: -geometry.vx * 0.1, vy: -geometry.vy * 0.1, life: random.int(14, 22), size: random.range(1, 2), stops: PALETTES.rock, shape: 'pxball', add: false });
        } else if (pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.15, vy: -geometry.vy * 0.15, life: random.int(12, 20), size: 2, size1: 4, stops: PALETTES.dust, shape: 'pxball', add: false });
        if (pr.move.id === 'ancient_power') fx.light(geometry.x, geometry.y, 20, [255, 230, 170], 0.5);
      },
    },
    wind: {
      body(ctx, pr, geometry) {
        const col = pr.move.type === 'ice' ? '#c9f6ff' : pr.move.type === 'fairy' ? '#ffc2de' : '#f4fbff', r = geometry.size * 0.9;
        ctx.fillStyle = col; ctx.globalAlpha = 0.9;
        for (const o of [0, 1]) {
          ctx.save(); ctx.translate(geometry.x - Math.cos(geometry.angle) * o * r * 0.8, geometry.y - Math.sin(geometry.angle) * o * r * 0.8); ctx.rotate(geometry.angle);
          const l = r * (1 - o * 0.3);
          ctx.beginPath(); ctx.arc(0, 0, l, -1.25, 1.25); ctx.arc(-l * 0.38, 0, l * 0.82, 1.1, -1.1, true); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      },
      trail(fx, pr, geometry) {
        const a = geometry.angle + random.range(-0.3, 0.3), sp = geometry.speed * random.range(0.4, 0.8);
        fx.add({ x: geometry.x + random.range(-3, 3), y: geometry.y + random.range(-3, 3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.1, life: random.int(8, 12), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
        if (pr.move.type === 'ice' && pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.5, 0.5), vy: random.range(-0.5, 0.5), life: 14, size: 1.5, stops: PALETTES.ice, shape: 'shard', rot: random.range(0, TAU), glow: 1 });
        if (pr.move.type === 'fairy' && pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, vy: -0.3, life: 14, size: 2, size1: 0, stops: PALETTES.fairy, shape: 'star', rot: random.range(0, 3) });
      },
    },
    needle: {
      body(ctx, pr, geometry) {
        const L = geometry.size * 1.6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#8030a0'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(geometry.x - Math.cos(geometry.angle) * L, geometry.y - Math.sin(geometry.angle) * L); ctx.lineTo(geometry.x, geometry.y); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(geometry.x - Math.cos(geometry.angle) * L * 0.4, geometry.y - Math.sin(geometry.angle) * L * 0.4); ctx.lineTo(geometry.x, geometry.y); ctx.stroke();
      },
      trail(fx, pr, geometry) {
        if (pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, z: 1, grav: 0.1, life: random.int(12, 18), size: 1, stops: PALETTES.sludge, shape: 'px', add: false });
      },
    },
    // Thunderbolt: tia sét lớn nối từ phía người ra chiêu tới đầu đạn, chớp liên tục và rẽ nhánh
    thunderbolt: {
      body(ctx, pr, geometry) {
        drawGlow(ctx, geometry.x, geometry.y, geometry.size * 2.5, [255, 230, 90], 0.7);
        ctx.fillStyle = '#ffffff'; drawPixelCircle(ctx, geometry.x, geometry.y, geometry.size * 0.45);
      },
      trail(fx, pr, geometry) {
        const length = Math.min(geometry.traveled, THUNDERBOLT_LENGTH);
        const tailX = geometry.x - Math.cos(geometry.angle) * length, tailY = geometry.y - Math.sin(geometry.angle) * length;
        if (pr.age % 2 === 0 && length > 4) {
          const path = createJaggedPath(tailX, tailY, geometry.x, geometry.y, 10, 6);
          fx.bolt(path, 3, 2.4, [255, 240, 140]);
          const branchFrom = path[random.int(2, path.length - 3)];
          fx.fork(branchFrom.x, branchFrom.y, geometry.angle + random.sign() * random.range(0.6, 1.2), random.range(8, 16), 4, { life: 4 });
        }
        for (let i = 0; i < 2; i++) {
          const angle = random.range(0, TAU), speed = random.range(1.5, 3.5);
          fx.add({ x: geometry.x, y: geometry.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.1, life: random.int(6, 10), size: 1.4, stops: PALETTES.elec, shape: 'streak', stretch: 2, glow: 2 });
        }
        fx.light(geometry.x, geometry.y, 24, [255, 230, 90], 0.5);
        if (pr.age % 6 === 0) fx.light((tailX + geometry.x) / 2, (tailY + geometry.y) / 2, 40, [255, 240, 160], 0.25, 3);
      },
    },
    // Flamethrower: dòng lửa liền từ miệng tới đầu đạn (lõi vàng trắng, viền cam), lửa và tàn bay toả ra hai bên
    flamethrower: {
      body(ctx, pr, geometry, fx) {
        const length = Math.min(geometry.traveled, FLAME_STREAM_LENGTH);
        const tailX = geometry.x - Math.cos(geometry.angle) * length, tailY = geometry.y - Math.sin(geometry.angle) * length;
        drawRibbon(ctx, tailX, tailY, geometry.x, geometry.y, [
          { w: geometry.size * 1.4, color: '#ff5a10', a: 0.3, add: true },
          { w: geometry.size * 0.7, color: '#ffa030', a: 0.75, add: true },
          { w: geometry.size * 0.25, color: '#fff4c0', a: 0.95 },
        ], fx.tick, 0.25, 0.5);
      },
      trail(fx, pr, geometry) {
        PROJECTILE_RECIPES.flame.trail(fx, pr, geometry);
        const side = random.sign(), angle = geometry.angle + side * random.range(0.5, 1.1), speed = random.range(0.6, 1.4);
        fx.add({ x: geometry.x, y: geometry.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.2, life: random.int(10, 16), size: 2, size1: 6 * geometry.sizeScale, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
      },
    },
    // Stone Edge: đầu đá lướt sát sàn, cột đá nhọn trồi lên dọc đường đi
    stoneedge: {
      body(ctx, pr, geometry) {
        drawRockPx(ctx, geometry.x, geometry.y, geometry.size * 0.4, geometry.angle, 3, '#9a8a70', '#d8ccb4');
      },
      trail(fx, pr, geometry) {
        if (pr.age % 4 !== 0) return;
        const offset = random.range(-0.5, 0.5) * geometry.size;
        // 13: từ tâm thân xuống tới chân (pixel sprite), để cột đá mọc từ sàn
        const groundX = geometry.x - Math.sin(geometry.angle) * offset, groundY = geometry.y + Math.cos(geometry.angle) * offset + 13;
        fx.stoneSpike(groundX, groundY, random.range(14, 22), random.range(4, 6));
      },
    },
    // Air Slash: lưỡi gió hình trăng khuyết xoay tít, để lại vệt gió
    airslash: {
      body(ctx, pr, geometry) {
        const radius = geometry.size * 0.9;
        drawGlow(ctx, geometry.x, geometry.y, radius * 2.2, [200, 240, 255], 0.5);
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(pr.age * 0.5); ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(160,220,255,0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 1.1); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, radius, 0.2, Math.PI * 0.9); ctx.stroke();
        ctx.restore();
      },
      trail(fx, pr, geometry) {
        const angle = geometry.angle + Math.PI + random.range(-0.3, 0.3);
        fx.add({ x: geometry.x, y: geometry.y, vx: Math.cos(angle) * 2.5, vy: Math.sin(angle) * 2.5, drag: 0.1, life: random.int(8, 12), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
        if (pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, life: 8, size: geometry.size * 0.8, size1: geometry.size, stops: PALETTES.wind, shape: 'crescent', rot: pr.age * 0.5 });
      },
    },
    // Earth Power: luồng năng lượng chạy ngầm dưới sàn (vệt nứt nóng, đá và bụi bật lên), phun trào khi tới nơi (impact)
    earthpower: {
      trail(fx, pr, geometry) {
        // 13: từ tâm thân xuống tới chân (pixel sprite), để luồng chạy trên mặt sàn
        const groundX = geometry.x, groundY = geometry.y + 13;
        if (fx.marks) fx.marks.px(groundX, groundY, [60, 34, 20], 0.7);
        fx.add({ x: groundX, y: groundY, life: 10, size: 3, size1: 1, stops: PALETTES.fire, shape: 'glow', layer: 'ground' });
        if (pr.age % 2 === 0) fx.dustAt(groundX, groundY, 1, 1);
        if (pr.age % 3 === 0) fx.add({ x: groundX, y: groundY, z: 1, vx: random.range(-0.4, 0.4), vy: random.range(-0.2, 0.2), vz: random.range(1.5, 3), grav: 0.22, bounce: 0.3, life: random.int(20, 30), size: random.range(1, 2), stops: PALETTES.rock, shape: 'px', add: false });
        fx.light(groundX, groundY, 18, [255, 150, 60], 0.4);
      },
    },
    // Feint: mũi nhọn trắng chập chờn, bóng giả lắc sang hai bên để đánh lừa
    feint: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.6, side = Math.sin(pr.age * 0.8) * r * 1.4;
        const nx = -Math.sin(geometry.angle), ny = Math.cos(geometry.angle);
        for (const [offset, alpha] of [[side, 0.35], [0, pr.age % 4 < 2 ? 1 : 0.6]]) {
          ctx.save(); ctx.translate(geometry.x + nx * offset, geometry.y + ny * offset); ctx.rotate(geometry.angle); ctx.globalAlpha = alpha;
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(-r, r * 0.8); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r, -r * 0.8); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.3, vy: -geometry.vy * 0.3, drag: 0.1, life: random.int(5, 8), size: 1.2, stops: PALETTES.white, shape: 'streak', stretch: 3 });
      },
    },
    // Brine: khối nước mặn xanh sẫm, tinh thể muối trắng xoay quanh và rơi lại phía sau
    brine: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.6;
        drawGlow(ctx, geometry.x, geometry.y, r * 4, [60, 150, 220], 0.5);
        ctx.fillStyle = '#2a7ac8'; drawPixelCircle(ctx, geometry.x, geometry.y, r);
        ctx.fillStyle = '#8fd8ff'; drawPixelCircle(ctx, geometry.x - r * 0.3, geometry.y - r * 0.3, r * 0.4);
        ctx.fillStyle = '#ffffff';
        for (let k = 0; k < 4; k++) {
          const angle = pr.age * 0.25 + (k * TAU) / 4;
          ctx.fillRect(Math.round(geometry.x + Math.cos(angle) * r * 1.5), Math.round(geometry.y + Math.sin(angle) * r * 1.5), 1, 1);
        }
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x, y: geometry.y, z: 2, vx: -geometry.vx * 0.2 + random.range(-0.5, 0.5), vy: -geometry.vy * 0.2 + random.range(-0.5, 0.5), vz: random.range(0, 1), grav: 0.15, life: random.int(10, 18), size: random.range(1, 2), stops: PALETTES.water, shape: 'px', glow: 2 });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x + random.range(-3, 3), y: geometry.y + random.range(-3, 3), vy: 0.2, life: random.int(12, 20), size: 1.5, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
        fx.light(geometry.x, geometry.y, geometry.size * 3, [90, 180, 255], 0.5);
      },
    },
    // Ice Shard: chùm ba mảnh băng nhọn bay nhanh, vụn băng lấp lánh phía sau
    iceshard: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.55, nx = -Math.sin(geometry.angle), ny = Math.cos(geometry.angle);
        drawGlow(ctx, geometry.x, geometry.y, r * 4, [150, 220, 255], 0.45);
        // [lùi về sau, lệch sang bên, cỡ] của từng mảnh
        for (const [along, side, scale] of [[0, 0, 1], [-r * 1.6, r * 1.2, 0.7], [-r * 1.4, -r * 1.3, 0.6]]) {
          const length = r * scale;
          ctx.save(); ctx.translate(geometry.x + Math.cos(geometry.angle) * along + nx * side, geometry.y + Math.sin(geometry.angle) * along + ny * side); ctx.rotate(geometry.angle);
          ctx.fillStyle = '#5ab0ff'; ctx.beginPath(); ctx.moveTo(length * 2, 0); ctx.lineTo(0, length * 0.7); ctx.lineTo(-length * 1.2, 0); ctx.lineTo(0, -length * 0.7); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#e8faff'; ctx.beginPath(); ctx.moveTo(length * 1.6, 0); ctx.lineTo(0, -length * 0.45); ctx.lineTo(-length * 0.8, 0); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.1 + random.range(-0.4, 0.4), vy: -geometry.vy * 0.1 + random.range(-0.4, 0.4), life: random.int(10, 16), size: 1.5, stops: PALETTES.ice, shape: 'shard', rot: random.range(0, TAU), glow: 1 });
        fx.light(geometry.x, geometry.y, 14, [150, 220, 255], 0.4);
      },
    },
    // Inferno: quả cầu lửa lớn, sáu cụm lửa cuộn vòng quanh lõi, khói và tàn lửa dày phía sau
    inferno: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.45;
        drawGlow(ctx, geometry.x, geometry.y, r * 7, [255, 80, 20], 0.5);
        ctx.fillStyle = '#ff6a20';
        for (let k = 0; k < 6; k++) {
          const angle = pr.age * 0.4 + (k * TAU) / 6;
          drawPixelCircle(ctx, geometry.x + Math.cos(angle) * r * 2.2, geometry.y + Math.sin(angle) * r * 1.4, r * 0.55);
        }
        ctx.fillStyle = '#ffd860'; drawPixelCircle(ctx, geometry.x, geometry.y, r * 1.4);
        ctx.fillStyle = '#ffffff'; drawPixelCircle(ctx, geometry.x, geometry.y, r * 0.7);
      },
      trail(fx, pr, geometry) {
        for (let i = 0; i < 2; i++) fx.add({ x: geometry.x + random.range(-0.5, 0.5) * geometry.size, y: geometry.y + random.range(-0.5, 0.5) * geometry.size, vx: -geometry.vx * 0.15 + random.range(-0.3, 0.3), vy: -geometry.vy * 0.15 + random.range(-0.4, 0.1),
          life: random.int(12, 18), size: geometry.size * 0.4, size1: geometry.size * 0.9, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.35 });
        if (pr.age % 4 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.1, vy: -0.4, life: random.int(20, 30), size: 3, size1: 8, stops: PALETTES.smoke, shape: 'pxpuff', add: false });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.8, 0.8), vy: random.range(-0.8, 0.4), vz: random.range(0.3, 1), grav: 0.08, life: random.int(14, 24), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
        fx.light(geometry.x, geometry.y, geometry.size * 3.5, [255, 110, 30], 0.6);
      },
    },
    // Overheat: khối lửa trắng nóng rực, vòng nhiệt phập phồng quanh lõi, hơi nóng bốc lên dọc đường bay
    overheat: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.45, pulse = 1 + 0.12 * Math.sin(pr.age * 1.3);
        drawGlow(ctx, geometry.x, geometry.y, r * 6 * pulse, [255, 70, 10], 0.5);
        drawGlow(ctx, geometry.x, geometry.y, r * 3.5, [255, 200, 120], 0.9);
        ctx.strokeStyle = 'rgba(255,230,160,0.8)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(geometry.x, geometry.y, r * 2.2 * pulse, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#ffffff'; drawPixelCircle(ctx, geometry.x, geometry.y, r * 1.1);
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x + random.range(-0.4, 0.4) * geometry.size, y: geometry.y + random.range(-0.4, 0.4) * geometry.size, vx: -geometry.vx * 0.15 + random.range(-0.3, 0.3), vy: -geometry.vy * 0.15 + random.range(-0.4, 0.1),
          life: random.int(10, 16), size: geometry.size * 0.35, size1: geometry.size * 0.8, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x + random.range(-4, 4), y: geometry.y + random.range(-4, 4), vy: -random.range(0.8, 1.6), drag: 0.05, life: random.int(10, 16), size: 1.4, stops: PALETTES.fireGlow, shape: 'streak', stretch: 2.5, glow: 1 });
        fx.light(geometry.x, geometry.y, geometry.size * 3.5, [255, 120, 40], 0.6);
      },
    },
    // Bug Buzz / Uproar: sóng âm hình vòng cung nối nhau lan về phía trước (xanh sâu bọ hoặc trắng)
    sound: {
      body(ctx, pr, geometry) {
        const color = pr.move.type === 'bug' ? '184,224,64' : '255,255,255', r = geometry.size * 0.5;
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(geometry.angle); ctx.lineCap = 'round'; ctx.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          const phase = (pr.age * 0.12 + k / 3) % 1;
          ctx.strokeStyle = `rgba(${color},${1 - phase})`;
          ctx.beginPath(); ctx.arc(-r * 1.2, 0, r * (0.6 + phase * 1.6), -0.9, 0.9); ctx.stroke();
        }
        ctx.restore();
      },
      trail(fx, pr, geometry) {
        const bug = pr.move.type === 'bug';
        if (pr.age % 4 === 0) fx.add({ x: geometry.x, y: geometry.y, life: 14, size: geometry.size * 0.4, size1: geometry.size * 1.6, stops: bug ? PALETTES.bug : PALETTES.white, shape: 'ring', width: 1.2, squash: 1 });
        if (pr.age % 3 === 0) fx.add({ x: geometry.x + random.range(-5, 5), y: geometry.y + random.range(-5, 5), vx: random.range(-0.5, 0.5), vy: random.range(-0.5, 0.5), life: random.int(8, 12), size: bug ? 1 : 2, size1: 0, stops: bug ? PALETTES.bug : PALETTES.white, shape: bug ? 'px' : 'star', rot: random.range(0, 3) });
      },
    },
    // Electro Ball: quả cầu điện vàng, tia sét nhỏ lập loè quanh vỏ
    electroball: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.55;
        drawGlow(ctx, geometry.x, geometry.y, r * 4, [255, 230, 80], 0.6);
        ctx.fillStyle = '#ffd81f'; drawPixelCircle(ctx, geometry.x, geometry.y, r);
        ctx.fillStyle = '#fff7a0'; drawPixelCircle(ctx, geometry.x, geometry.y, r * 0.6);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8;
        for (let k = 0; k < 2; k++) {
          const angle = random.range(0, TAU);
          ctx.beginPath(); ctx.moveTo(geometry.x + Math.cos(angle) * r, geometry.y + Math.sin(angle) * r);
          ctx.lineTo(geometry.x + Math.cos(angle + 0.3) * r * 1.8, geometry.y + Math.sin(angle + 0.3) * r * 1.8);
          ctx.lineTo(geometry.x + Math.cos(angle - 0.1) * r * 2.4, geometry.y + Math.sin(angle - 0.1) * r * 2.4); ctx.stroke();
        }
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-1, 1), vy: random.range(-1, 1), drag: 0.1, life: random.int(6, 10), size: 1, stops: PALETTES.elec, shape: 'px', glow: 2 });
        if (pr.age % 6 === 0) fx.fork(geometry.x, geometry.y, geometry.angle + Math.PI + random.range(-0.8, 0.8), random.range(6, 10), 3, { life: 4 });
        fx.light(geometry.x, geometry.y, geometry.size * 3, [255, 230, 90], 0.5);
      },
    },
    // Tri Attack: ba quả cầu lửa, băng, điện xoay thành tam giác
    triattack: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.8;
        const points = TRI_ATTACK_COLORS.map((rgb, k) => {
          const angle = pr.age * 0.3 + (k * TAU) / 3;
          return { x: geometry.x + Math.cos(angle) * r, y: geometry.y + Math.sin(angle) * r, rgb };
        });
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(points[2].x, points[2].y);
        for (const point of points) ctx.lineTo(point.x, point.y);
        ctx.stroke();
        for (const point of points) {
          drawGlow(ctx, point.x, point.y, r * 1.4, point.rgb, 0.7);
          ctx.fillStyle = `rgb(${point.rgb})`; drawPixelCircle(ctx, point.x, point.y, r * 0.45);
        }
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) fx.add({ x: geometry.x + random.range(-3, 3), y: geometry.y + random.range(-3, 3), vx: -geometry.vx * 0.1, vy: -geometry.vy * 0.1, life: random.int(10, 16), size: 1, stops: typeRamp(TRI_ATTACK_COLORS[pr.age % 3]), shape: 'px', glow: 2 });
      },
    },
    // Leaf Storm: cơn lốc lá xanh cuộn xoắn quanh lõi gió
    leafstorm: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 1.3;
        drawGlow(ctx, geometry.x, geometry.y, r * 2, [150, 240, 110], 0.4);
        for (let k = 0; k < 8; k++) {
          const angle = pr.age * 0.35 + (k * TAU) / 8, radius = r * (0.4 + 0.6 * ((k * 3) % 8) / 8);
          ctx.save(); ctx.translate(geometry.x + Math.cos(angle) * radius, geometry.y + Math.sin(angle) * radius * 0.7); ctx.rotate(angle + 1.2);
          ctx.fillStyle = k % 2 ? '#3a9a28' : '#7ad040'; ctx.beginPath(); ctx.ellipse(0, 0, 3.2, 1.4, 0, 0, TAU); ctx.fill();
          ctx.restore();
        }
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x + random.range(-4, 4), y: geometry.y + random.range(-4, 4), vx: -geometry.vx * 0.2 + random.range(-0.6, 0.6), vy: -geometry.vy * 0.2 + random.range(-0.6, 0.6), drag: 0.04, life: random.int(14, 22), size: 2, stops: PALETTES.leaf, shape: 'shard', rot: random.range(0, TAU), vrot: 0.2, add: false });
        if (pr.age % 2 === 0) {
          const angle = geometry.angle + Math.PI + random.range(-0.4, 0.4), speed = geometry.speed * random.range(0.4, 0.8);
          fx.add({ x: geometry.x, y: geometry.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.1, life: random.int(8, 12), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
        }
      },
    },
    // Flash Cannon: thân tia bạc dày nối từ người bắn tới đầu tia, sọc xoắn trôi dọc thân như đang xoay, đầu tia loé sao trắng (theo pixelmon-battle)
    flashcannon: {
      body(ctx, pr, geometry, fx) {
        const width = geometry.size * FLASH_CANNON_WIDTH, half = width / 2, length = geometry.traveled;
        drawGlow(ctx, geometry.x, geometry.y, width * 1.2, [220, 230, 255], 0.35);
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(geometry.angle);
        ctx.fillStyle = 'rgba(210,225,245,0.35)'; ctx.fillRect(-length, -half * 1.5, length, width * 1.5);
        ctx.fillStyle = '#d6dde8'; ctx.fillRect(-length, -half, length, width);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-length, -half + 1, length, width * 0.25);
        ctx.fillStyle = '#98a2b2'; ctx.fillRect(-length, half - width * 0.25, length, width * 0.25);
        ctx.strokeStyle = '#7a8496'; ctx.lineWidth = 1.8;
        const spacing = width * 1.6;
        for (let stripe = -length + ((fx.tick * 1.5) % spacing); stripe + width * 0.7 < 0; stripe += spacing) {
          ctx.beginPath(); ctx.moveTo(stripe, -half); ctx.lineTo(stripe + width * 0.7, half); ctx.stroke();
        }
        ctx.fillStyle = '#ffffff'; ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const angle = fx.tick * 0.2 + (k * Math.PI) / 8, radius = k % 2 ? width * 0.35 : width;
          ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      },
      trail(fx, pr, geometry) {
        // mảnh bạc rơi lả tả dọc thân tia
        if (pr.age % 2 === 0) {
          const back = random.range(0, geometry.traveled);
          fx.add({ x: geometry.x - Math.cos(geometry.angle) * back, y: geometry.y - Math.sin(geometry.angle) * back, z: 4, vx: random.range(-0.4, 0.4), vy: random.range(-0.2, 0.2), vz: random.range(0, 0.6), grav: 0.15, life: random.int(16, 26), size: random.range(1.5, 2.5), stops: STEEL_STOPS, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), add: false });
        }
        fx.light(geometry.x, geometry.y, 18, [220, 230, 255], 0.3);
      },
    },
    // Draco Meteor: khối thiên thạch cháy tím cam lao tới, kéo đuôi lửa rồng; trúng thì mưa thiên thạch rơi quanh mục tiêu (impact)
    meteor: {
      body(ctx, pr, geometry) {
        const radius = geometry.size * 0.5;
        drawGlow(ctx, geometry.x, geometry.y, radius * 4, [170, 110, 255], 0.6);
        drawGlow(ctx, geometry.x, geometry.y, radius * 2, [255, 170, 90], 0.8);
        drawRockPx(ctx, geometry.x, geometry.y, radius, pr.age * 0.2 + pr.seed, Math.floor(pr.seed * 10), ...METEOR_ROCK);
      },
      trail(fx, pr, geometry) {
        for (let i = 0; i < 2; i++) fx.add({ x: geometry.x + random.range(-2, 2), y: geometry.y + random.range(-2, 2), vx: -geometry.vx * 0.2 + random.range(-0.3, 0.3), vy: -geometry.vy * 0.2 + random.range(-0.3, 0.3), life: random.int(10, 16), size: geometry.size * 0.35, size1: geometry.size * 0.7, stops: PALETTES.dragon, shape: 'pxpuff', add: false, turb: 0.3 });
        if (pr.age % 2 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.8, 0.8), vy: random.range(-0.8, 0.4), vz: random.range(0.3, 1), grav: 0.08, life: random.int(14, 24), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
        fx.light(geometry.x, geometry.y, geometry.size * 3, [170, 110, 255], 0.6);
      },
    },
    // Dragon Pulse: thân rồng tím uốn lượn nối từ người bắn, gai dọc sống lưng, đầu rồng há miệng lao tới mục tiêu (theo pixelmon-battle)
    dragonpulse: {
      body(ctx, pr, geometry, fx) {
        const width = geometry.size * DRAGON_PULSE_WIDTH;
        drawGlow(ctx, geometry.x, geometry.y, width * 3, [150, 100, 255], 0.5);
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(geometry.angle);
        // bay sang trái thì lật dọc để sừng vẫn ở phía trên
        if (Math.cos(geometry.angle) < 0) ctx.scale(1, -1);
        drawDragonPulse(ctx, geometry.traveled, width, fx.tick);
        ctx.restore();
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) {
          const back = random.range(0, geometry.traveled);
          fx.add({ x: geometry.x - Math.cos(geometry.angle) * back + random.range(-4, 4), y: geometry.y - Math.sin(geometry.angle) * back + random.range(-4, 4), vx: random.range(-0.5, 0.5), vy: random.range(-0.5, 0.5), life: random.int(10, 16), size: random.range(1.5, 2.5), stops: PALETTES.dragon, shape: 'shard', rot: random.range(0, TAU), glow: 1.5 });
        }
        fx.light(geometry.x, geometry.y, 24, [150, 100, 255], 0.5);
      },
    },
    // Moonblast: tia hồng thẳng lõi trắng, hạt hồng trôi dọc thân, đầu tia là bông hoa hồng xoay; trúng thì hoa nở to (impact)
    moonblast: {
      body(ctx, pr, geometry, fx) {
        const width = geometry.size * MOONBLAST_WIDTH, length = geometry.traveled;
        const tailX = geometry.x - Math.cos(geometry.angle) * length, tailY = geometry.y - Math.sin(geometry.angle) * length;
        ctx.save(); ctx.lineCap = 'round';
        for (const [lineWidth, color] of [[width * 1.8, 'rgba(255,143,208,0.35)'], [width, '#ffb6e6'], [width * 0.4, '#ffffff']]) {
          ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
          ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(geometry.x, geometry.y); ctx.stroke();
        }
        ctx.restore();
        drawGlow(ctx, geometry.x, geometry.y, width * 2, [255, 170, 220], 0.35);
        drawBloom(ctx, geometry.x, geometry.y, width * 2.2, fx.tick * 0.05, 1);
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) {
          const back = random.range(0, geometry.traveled);
          fx.add({ x: geometry.x - Math.cos(geometry.angle) * back, y: geometry.y - Math.sin(geometry.angle) * back, vx: random.range(-0.3, 0.3), vy: random.range(-0.3, 0.3), life: random.int(12, 20), size: random.range(1, 1.8), stops: PALETTES.fairy, shape: 'pxball', add: false });
        }
        fx.light(geometry.x, geometry.y, 24, [255, 170, 220], 0.5);
      },
    },
    // Seed Bomb: hạt giống vỏ nâu cứng xoay tròn, mầm xanh nhú ra, vụn lá rơi dọc đường; trúng thì nổ tung (impact)
    seedbomb: {
      body(ctx, pr, geometry) {
        const r = geometry.size * 0.75;
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.rotate(pr.age * 0.3 + pr.seed);
        ctx.fillStyle = '#3a2410'; ctx.beginPath(); ctx.ellipse(0, 0, r + 0.6, r * 0.8 + 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8a5a2a'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#c89a5a'; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.35, r * 0.25, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5ac83a'; ctx.beginPath(); ctx.ellipse(r * 0.9, 0, r * 0.5, r * 0.22, 0, 0, TAU); ctx.fill();
        ctx.restore();
      },
      trail(fx, pr, geometry) {
        if (pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: random.range(-0.4, 0.4), vy: random.range(-0.2, 0.4), life: random.int(10, 16), size: 1, stops: PALETTES.leaf, shape: 'px', add: false });
      },
    },
    // Water Gun: tia nước mảnh bắn thẳng, giọt nước rơi lả tả dọc đường
    watergun: {
      body(ctx, pr, geometry, fx) {
        const length = Math.min(geometry.traveled, WATER_GUN_LENGTH);
        const tailX = geometry.x - Math.cos(geometry.angle) * length, tailY = geometry.y - Math.sin(geometry.angle) * length;
        drawRibbon(ctx, tailX, tailY, geometry.x, geometry.y, [
          { w: geometry.size * 0.7, color: '#47b4ff', a: 0.9 },
          { w: geometry.size * 0.25, color: '#e8faff', a: 1 },
        ], fx.tick, 0.12, 0.8);
        ctx.fillStyle = '#e8faff'; drawPixelCircle(ctx, geometry.x, geometry.y, geometry.size * 0.4);
      },
      trail(fx, pr, geometry) {
        if (pr.age % 2 === 0) {
          const back = random.range(0, 3);
          fx.add({ x: geometry.x - geometry.vx * back, y: geometry.y - geometry.vy * back, z: 3, vx: random.range(-0.3, 0.3), vy: random.range(-0.2, 0.2), vz: random.range(0, 0.8), grav: 0.2, life: random.int(12, 20), size: random.range(1, 1.6), stops: PALETTES.water, shape: 'px', glow: 1.5 });
        }
        fx.light(geometry.x, geometry.y, 16, [90, 180, 255], 0.4);
      },
    },
    // Ember: đốm lửa nhỏ chập chờn, ba tàn lửa xoay quanh, tàn rơi lại phía sau
    ember: {
      body(ctx, pr, geometry) {
        const radius = geometry.size * 0.35 * (1 + 0.2 * Math.sin(pr.age * 0.9));
        drawGlow(ctx, geometry.x, geometry.y, radius * 6, [255, 120, 30], 0.6);
        ctx.fillStyle = '#ff9a30'; drawPixelCircle(ctx, geometry.x, geometry.y, radius * 1.3);
        ctx.fillStyle = '#fff2b0'; drawPixelCircle(ctx, geometry.x, geometry.y, radius * 0.6);
        ctx.fillStyle = '#ffd060';
        for (let k = 0; k < 3; k++) {
          const angle = pr.age * 0.35 + (k * TAU) / 3;
          ctx.fillRect(Math.round(geometry.x + Math.cos(angle) * radius * 3), Math.round(geometry.y + Math.sin(angle) * radius * 3), 1, 1);
        }
      },
      trail(fx, pr, geometry) {
        fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.1 + random.range(-0.3, 0.3), vy: -geometry.vy * 0.1 + random.range(-0.4, 0.1), vz: random.range(0.2, 0.8), grav: 0.06, life: random.int(10, 18), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
        if (pr.age % 3 === 0) fx.add({ x: geometry.x, y: geometry.y, vx: -geometry.vx * 0.15, vy: -geometry.vy * 0.15 - 0.2, life: random.int(8, 12), size: geometry.size * 0.25, size1: geometry.size * 0.5, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
        fx.light(geometry.x, geometry.y, geometry.size * 2.5, [255, 130, 40], 0.5);
      },
    },
    // Confusion: sóng niệm lực hồng, hai vòng elip xoay ngược chiều quanh lõi sáng
    confusion: {
      body(ctx, pr, geometry) {
        const radius = geometry.size * 0.7;
        drawGlow(ctx, geometry.x, geometry.y, radius * 2.5, [255, 110, 190], 0.6);
        ctx.save(); ctx.translate(geometry.x, geometry.y); ctx.lineWidth = 1.2;
        for (const [spin, color] of [[pr.age * 0.25, 'rgba(255,150,220,0.9)'], [-pr.age * 0.2, 'rgba(255,220,250,0.8)']]) {
          ctx.save(); ctx.rotate(spin); ctx.strokeStyle = color;
          ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.45, 0, 0, TAU); ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
        ctx.fillStyle = '#ffffff'; drawPixelCircle(ctx, geometry.x, geometry.y, radius * 0.3);
      },
      trail(fx, pr, geometry) {
        if (pr.age % 4 === 0) fx.add({ x: geometry.x, y: geometry.y, life: 14, size: geometry.size * 0.4, size1: geometry.size * 1.6, stops: PALETTES.psy, shape: 'ring', width: 1, squash: 1 });
        if (pr.age % 3 === 0) fx.add({ x: geometry.x + random.range(-3, 3), y: geometry.y + random.range(-3, 3), vy: -0.3, life: 14, size: 2, size1: 0, stops: PALETTES.psy, shape: 'star', rot: random.range(0, 3) });
        fx.light(geometry.x, geometry.y, geometry.size * 2.5, [255, 120, 220], 0.45);
      },
    },
    // Water Pulse: quả cầu nước phập phồng, toả các vòng sóng ra quanh mình
    waterpulse: {
      body(ctx, pr, geometry) {
        const radius = geometry.size * 0.55;
        drawGlow(ctx, geometry.x, geometry.y, radius * 3, [90, 180, 255], 0.5);
        drawOrb(ctx, geometry.x, geometry.y, radius * (1 + 0.15 * Math.sin(pr.age * 0.6)), 'water', [70, 160, 255]);
        ctx.lineWidth = 1;
        for (let ring = 0; ring < 2; ring++) {
          const phase = (pr.age * 0.06 + ring * 0.5) % 1;
          ctx.strokeStyle = `rgba(200,240,255,${0.8 * (1 - phase)})`;
          ctx.beginPath(); ctx.arc(geometry.x, geometry.y, radius * (1.3 + phase * 1.8), 0, TAU); ctx.stroke();
        }
      },
      trail(fx, pr, geometry) {
        if (pr.age % 5 === 0) fx.add({ x: geometry.x, y: geometry.y, life: 16, size: geometry.size * 0.6, size1: geometry.size * 2.2, stops: PALETTES.foam, shape: 'ring', width: 1.2, squash: 1, add: false });
        fx.add({ x: geometry.x, y: geometry.y, z: 2, vx: -geometry.vx * 0.2 + random.range(-0.5, 0.5), vy: -geometry.vy * 0.2 + random.range(-0.5, 0.5), vz: random.range(0, 1), grav: 0.15, life: random.int(10, 18), size: random.range(1, 2), stops: PALETTES.water, shape: 'px', glow: 2 });
        fx.light(geometry.x, geometry.y, geometry.size * 3, [90, 180, 255], 0.5);
      },
    },
  };

  const MELEE_LOOK = {
    tackle: 'tacklehit', struggle: 'tackle', slam: 'tackle', scratch: 'claw', slash: 'slash', metal_claw: 'claw', fury_cutter: 'claw',
    dragon_claw: 'dragonclaw', night_slash: 'nightslash', aqua_tail: 'aquatail', pursuit: 'claw', thief: 'claw', bite: 'fang', hyper_fang: 'fang', crunch: 'fang', fire_fang: 'fang',
    bug_bite: 'fang', leech_life: 'fang', peck: 'peck', karate_chop: 'chop', brick_break: 'chop', iron_tail: 'chop', crabhammer: 'chop',
    low_kick: 'kick', dynamic_punch: 'punch', fire_punch: 'punch', ice_punch: 'punch', thunder_punch: 'punch',
    vine_whip: 'vine', lick: 'tongue', wing_attack: 'wing', draining_kiss: 'kiss', play_rough: 'brawl',
    astonish: 'astonish', flail: 'flail', fury_swipes: 'furyswipes', pound: 'pound', assurance: 'assurance', knock_off: 'knockoff',
    ice_fang: 'fang', thunder_fang: 'fang', payback: 'payback', counter: 'counter', reversal: 'reversal', double_kick: 'doublekick',
    zen_headbutt: 'zenheadbutt', stomp: 'stomp', rapid_spin: 'rapidspin', dragon_tail: 'dragontail', iron_head: 'ironhead',
    endeavor: 'endeavor', covet: 'covet', flame_charge: 'flamecharge', double_hit: 'doublehit', retaliate: 'retaliate', heavy_slam: 'heavyslam',
    pluck: 'pluck', rock_smash: 'rocksmash', leaf_blade: 'leafblade', bind: 'bind', u_turn: 'uturn',
    gyro_ball: 'gyroball', fury_attack: 'furyattack', wrap: 'bind', false_swipe: 'slash', x_scissor: 'xscissor', nuzzle: 'nuzzle',
  };
  // mảnh bạc của Flash Cannon
  const STEEL_STOPS = ramp([[0, '#ffffff', 1], [0.5, '#c8d0dc', 1], [1, '#7a8496', 0]]);
  // khối đá cháy của Draco Meteor: [ruột, chỗ sáng, viền]
  const METEOR_ROCK = ['#6a3a9a', '#ffb070', '#2a1440'];
  // màu ba quả cầu của Tri Attack: lửa, băng, điện
  const TRI_ATTACK_COLORS = [[255, 120, 50], [150, 220, 255], [255, 230, 80]];
  // quả mọng Pluck mổ được
  const BERRY_STOPS = ramp([[0, '#ff6a96', 1], [0.8, '#c02a5a', 1], [1, '#601030', 0]]);
  // thời gian (tick) thân quấn của Bind siết quanh mục tiêu
  const BIND_LIFE = 24;
  // Gyro Ball: thời gian (tick) bánh răng xoay trên mục tiêu, số răng, bán kính (pixel sprite)
  const GYRO_BALL_LIFE = 18, GEAR_TEETH = 8, GEAR_RADIUS = 13;
  // Drill Peck: mũi khoan dài và bán kính đáy (pixel sprite), vẽ tối đa bao nhiêu tick (thôi vẽ khi hết lao)
  const DRILL_LENGTH = 18, DRILL_RADIUS = 7, DRILL_LIFE = 30;
  // lửa xanh trắng của Brave Bird
  const BRAVE_BIRD_STOPS = ramp([[0, '#bfe6ff', 0.9], [0.4, '#6ab4ff', 0.8], [1, '#1a3a9a', 0]]);
  // Hyper Voice / Disarming Voice: số vòng sóng âm, cách nhau bao nhiêu tick; thời gian tim bay của Disarming Voice
  const VOICE_WAVES = 4, VOICE_WAVE_GAP = 6, VOICE_HEART_LIFE = 30;
  // Sky Attack: chim ánh sáng chờ ở độ cao này (pixel sprite) rồi bổ nhào trong phần cuối thời gian chờ
  const SKY_ATTACK_HEIGHT = 90, SKY_ATTACK_DIVE_START = 0.6;

  // bánh răng thép của Gyro Ball: vành có răng xoay, mặt sáng, đốm loá và lỗ trục đứng yên
  function drawGear(ctx, x, y, radius, rotation, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
    ctx.save(); ctx.rotate(rotation); ctx.fillStyle = '#5a6272';
    for (let k = 0; k < GEAR_TEETH; k++) {
      ctx.save(); ctx.rotate((k * TAU) / GEAR_TEETH); ctx.fillRect(radius - 1, -2.5, 5, 5); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c8d0dc'; ctx.beginPath(); ctx.arc(0, 0, radius - 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-radius * 0.35, -radius * 0.35, radius * 0.25, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a4050'; ctx.beginPath(); ctx.arc(0, 0, radius * 0.3, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // mũi khoan của Drill Peck: nón xanh nhạt chĩa theo hướng lao, sọc trắng chéo chạy về mũi như đang xoáy
  function drawDrill(ctx, x, y, angle, age, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(DRILL_LENGTH, 0); ctx.lineTo(0, -DRILL_RADIUS); ctx.lineTo(0, DRILL_RADIUS); ctx.closePath();
    ctx.fillStyle = '#bfe4ff'; ctx.fill();
    ctx.strokeStyle = '#3a7ac8'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const along = ((k / 3 + age * 0.15) % 1) * DRILL_LENGTH * 0.8, half = DRILL_RADIUS * (1 - along / DRILL_LENGTH);
      ctx.beginPath(); ctx.moveTo(along, -half); ctx.lineTo(along + 3, half * 0.8); ctx.stroke();
    }
    ctx.restore();
  }

  // chim ánh sáng của Sky Attack đang chúc mỏ xuống: hai cánh dang, đuôi phía trên
  function drawSkyBird(ctx, x, y, size) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x, y + size);
    ctx.lineTo(x + size * 2.2, y - size * 0.8);
    ctx.lineTo(x + size * 0.4, y - size * 0.2);
    ctx.lineTo(x, y - size * 1.2);
    ctx.lineTo(x - size * 0.4, y - size * 0.2);
    ctx.lineTo(x - size * 2.2, y - size * 0.8);
    ctx.closePath(); ctx.fill();
  }
  // màu [răng, lợi] của hàm răng theo chiêu
  const FANG_COLORS = {
    fire_fang: ['#ffd890', 'rgba(120,30,10,0.9)'], ice_fang: ['#e8f8ff', 'rgba(40,90,140,0.9)'], thunder_fang: ['#fff6b0', 'rgba(110,90,10,0.9)'],
  };
  const DASH_LOOK = {
    spark: 'spark', flame_wheel: 'flame', swim: 'water', waterfall: 'water', outrage: 'dragon', faint_attack: 'shade',
    quick_attack: 'quickattack', close_combat: 'combat', thrash: 'thrash', sucker_punch: 'sucker', aerial_ace: 'aerial',
    hammer_arm: 'hammerarm', flare_blitz: 'flareblitz', superpower: 'superpower', shadow_sneak: 'shadowsneak',
    giga_impact: 'gigaimpact', fake_out: 'fakeout', last_resort: 'lastresort',
    body_slam: 'heavy', headbutt: 'heavy', take_down: 'takedown', double_edge: 'doubleedge', rollout: 'heavy', megahorn: 'heavy',
    submission: 'heavy', cross_chop: 'heavy',
    drill_peck: 'drillpeck', wood_hammer: 'woodhammer', dragon_rush: 'dragonrush', brave_bird: 'bravebird', power_whip: 'powerwhip',
  };
  const STRIKE_LOOK = {
    thunder: 'thunder', zap_cannon: 'thunder', sludge_bomb: 'sludge', dig: 'dig', psychic: 'psychic', future_sight: 'psychic',
    rock_slide: 'rockslide', night_shade: 'nightshade', sacred_fire: 'fireblast', fire_blast: 'fireblast', sky_attack: 'skyattack',
  };
  const STAT_RGB = { atk: [255, 122, 69], def: [90, 169, 255], spd: [123, 224, 123] };

  // điểm trên Pokémon theo đơn vị pixelmon-battle: tâm thân và chân
  const getBodyCenter = (f) => ({ x: f.x / SPRITE_SCALE, y: (f.y - 6) / SPRITE_SCALE });
  const getFeetPoint = (f) => ({ x: f.x / SPRITE_SCALE, y: (f.y + 22) / SPRITE_SCALE });

  // ---------------------------------------------------------------- nền cắt cảnh tuyệt chiêu (màn "duo" E9e của pixelmon-battle)
  const CUT_IN_STREAKS_PER_PANEL = 46;
  // Cỡ gốc của pixelmon-battle tính cho màn hình cao 720px; nhân theo chiều cao thật để giữ cùng tỉ lệ
  const CUT_IN_REFERENCE_HEIGHT = 720;
  // Số giả ngẫu nhiên [0, 1) cố định theo chỉ số: mỗi vệt tốc độ giữ cùng làn, độ dài và tốc độ qua mọi khung hình
  function hashNoise(index, salt, seed) {
    let hash = Math.imul(index, 374761393) ^ Math.imul(salt, 668265263) ^ Math.imul(seed, 1440662683);
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
  }
  // Làm tối màu mà vẫn giữ độ đậm: luỹ thừa 1.6 kéo kênh yếu xuống mạnh hơn kênh mạnh,
  // brightness là giá trị kênh mạnh nhất sau khi làm tối
  const deepenRgb = (rgb, brightness) => rgb.map(v => Math.round(Math.pow(v / 255, 1.6) * brightness));
  const mixWithWhite = (rgb, amount) => rgb.map(v => Math.round(v + (255 - v) * amount));
  const toRgba = (rgb, alpha = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
  // pixelmon-battle chỉ có bảng màu xanh (sync: nền #071a40, ô #0e3c8c); suy ra bảng tương ứng cho mọi hệ
  // từ màu chính của hệ, với màu nước ra gần đúng bảng sync
  function createCutInPalette(type) {
    const rgb = getTypeRgb(type);
    return {
      background: deepenRgb(rgb, 64),
      panel: deepenRgb(rgb, 140),
      streaks: [rgb, mixWithWhite(rgb, 0.3), mixWithWhite(rgb, 0.75), [255, 255, 255], deepenRgb(rgb, 208)],
      aura: rgb,
      divider: mixWithWhite(rgb, 0.85),
    };
  }

  // ---------------------------------------------------------------- lá chắn của huấn luyện viên
  // Vòm lưới lục giác xanh băng: ô gần điểm va sáng nhất, một gợn sáng lan ra từ đó rồi cả vòm mờ dần.
  const SHIELD_RGB = [150, 225, 255];
  const SHIELD_LIFE_TICKS = 30;         // vòm còn hiện nửa giây sau cú va cuối
  const SHIELD_FADE_IN_TICKS = 3;
  const SHIELD_CELL_SIZE = 4;           // bán kính một ô lục giác (pixel sprite)
  const SHIELD_RIPPLE_SPEED = 1.6;      // gợn sáng lan bao nhiêu pixel sprite mỗi tick
  const GUARD_SHIELD_RADIUS = 24;       // vòm Guard / Protect bao trọn Pokémon (sprite cỡ 50 pixel)

  // Lục giác đỉnh nhọn hướng lên, tâm (x, y)
  function traceHexagon(ctx, x, y, size) {
    ctx.beginPath();
    for (let corner = 0; corner < 6; corner++) {
      const angle = Math.PI / 6 + corner * Math.PI / 3;
      ctx.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
    }
    ctx.closePath();
  }

  // x, y, radius, impact: pixel sprite; age: số tick kể từ cú va gần nhất
  function drawHexShield(ctx, x, y, radius, impact, age) {
    const alpha = Math.min(1, (age + 1) / SHIELD_FADE_IN_TICKS) * (1 - age / SHIELD_LIFE_TICKS);
    if (alpha <= 0) return;
    const dome = ctx.createRadialGradient(x, y, radius * 0.3, x, y, radius);
    dome.addColorStop(0, `rgba(${SHIELD_RGB},0)`);
    dome.addColorStop(1, `rgba(${SHIELD_RGB},${0.4 * alpha})`);
    ctx.fillStyle = dome;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill();

    const columnStep = SHIELD_CELL_SIZE * Math.sqrt(3), rowStep = SHIELD_CELL_SIZE * 1.5;
    const rows = Math.ceil(radius / rowStep), columns = Math.ceil(radius / columnStep) + 1;
    const rippleRadius = age * SHIELD_RIPPLE_SPEED;
    ctx.lineWidth = 0.8;
    for (let row = -rows; row <= rows; row++) {
      const cellY = y + row * rowStep;
      const rowOffset = row % 2 === 0 ? 0 : columnStep / 2;   // hàng lẻ lệch nửa ô để các ô khít nhau
      for (let column = -columns; column <= columns; column++) {
        const cellX = x + column * columnStep + rowOffset;
        if (Math.hypot(cellX - x, cellY - y) > radius - SHIELD_CELL_SIZE * 0.6) continue;
        const distanceToImpact = Math.hypot(cellX - impact.x, cellY - impact.y);
        const nearImpact = Math.max(0, 1 - distanceToImpact / (radius * 1.6));
        const onRipple = Math.max(0, 1 - Math.abs(distanceToImpact - rippleRadius) / (SHIELD_CELL_SIZE * 1.5));
        traceHexagon(ctx, cellX, cellY, SHIELD_CELL_SIZE * 0.92);
        if (onRipple > 0) { ctx.fillStyle = `rgba(${SHIELD_RGB},${0.35 * onRipple * alpha})`; ctx.fill(); }
        ctx.strokeStyle = `rgba(225,248,255,${Math.min(1, alpha * (0.45 + 0.4 * nearImpact + 0.6 * onRipple))})`;
        ctx.stroke();
      }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(230,250,255,${0.85 * alpha})`;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.stroke();
    drawGlow(ctx, impact.x, impact.y, SHIELD_CELL_SIZE * 3, SHIELD_RGB, alpha);
  }

  // ---------------------------------------------------------------- các hook, gắn thêm vào BattleFx
  Object.assign(PG.BattleFx.prototype, {
    initMoveFx() {
      this.particleSystem = new ParticleSystem();
      this.lights = [];
      this.trainerShields = {};   // lá chắn đang hiện của từng trainer, theo phía 'player' | 'enemy'
      this.visuals = [];       // mảnh vẽ ngắn (sét, hàm răng, roi): { layer, life, age, draw(ctx, age) }
      this.jobs = [];      // bộ phát theo tick (vòng lặp chiêu của pixelmon-battle): { n, i, fn(i) }
      this.tickAccumulator = 0; this.tick = 0;
      const markWidth = Math.ceil(ARENA_W / SPRITE_SCALE), markHeight = Math.ceil(ARENA_H / SPRITE_SCALE);
      this.marks = this.arena.water ? null : new GroundMarks(markWidth, markHeight);    // nứt, hố, cào, cháy: giữ cả trận
      this.stains = this.arena.water ? null : new GroundMarks(markWidth, markHeight);   // ướt, băng giá, độc: khô / tan dần
    },

    add(o) { return this.particleSystem.add(o); },
    light(x, y, r, rgb, a, life = 1) { this.lights.push({ x, y, r, rgb, a, life, t: 0 }); },
    visual(layer, life, draw) {
      const visual = { layer, life, age: 0, draw };
      this.visuals.push(visual);
      return visual;
    },
    run(n, fn) { this.jobs.push({ n, i: 0, fn }); },
    bolt(pts, life = 8, w = 1.5, rgb = [255, 236, 120]) {
      this.visual('top', life, (ctx, age) => drawBolt(ctx, pts, w, rgb, (1 - age / life) * (age % 2 === 0 ? 1 : 0.7)));
    },
    // tia lửa điện ngắn có nhánh từ (x, y) (yh của pixelmon-battle)
    fork(x, y, ang, len, n = 5, o = {}) {
      const pts = [{ x, y }];
      for (let i = 1; i <= n; i++) {
        const k = i / n, off = i === n ? 0 : random.range(-1, 1) * len * 0.22;
        pts.push({ x: x + Math.cos(ang) * len * k - Math.sin(ang) * off, y: y + Math.sin(ang) * len * k + Math.cos(ang) * off });
      }
      this.bolt(pts, o.life ?? 7, o.w ?? 1.2, o.rgb ?? [255, 236, 120]);
    },
    // Cột đá nhọn của Stone Edge trồi khỏi sàn ở chân (x, y), đứng một lúc, lún xuống rồi vỡ vụn
    stoneSpike(x, y, height, width) {
      const lean = random.range(-0.25, 0.25);
      this.visual('top', STONE_SPIKE_LIFE, (ctx, age) => {
        const rise = Math.min(1, (age + 1) / STONE_SPIKE_RISE_TICKS);
        const sink = Math.min(1, (STONE_SPIKE_LIFE - age) / STONE_SPIKE_SINK_TICKS);
        drawStoneSpike(ctx, x, y, height * rise * sink, width, lean);
      });
      this.dustAt(x, y, 2, 0.9);
      for (let i = 0; i < 4; i++) {
        const angle = random.range(0, TAU), speed = random.range(0.6, 1.6);
        this.add({ x, y, z: 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(1.5, 3), grav: 0.22, bounce: 0.3, life: random.int(20, 32), size: random.range(1, 2), stops: PALETTES.rock, shape: 'px', add: false });
      }
      this.run(STONE_SPIKE_LIFE, (tick) => { if (tick === STONE_SPIKE_LIFE - STONE_SPIKE_SINK_TICKS) this.dustAt(x, y, 3, 1); });
    },

    updateMoveFx(dt) {
      this.tickAccumulator = Math.min(this.tickAccumulator + dt * TICKS_PER_SECOND, MAX_CATCHUP_TICKS);
      while (this.tickAccumulator >= 1) {
        this.tickAccumulator--; this.tick++;
        for (const j of this.jobs) j.fn(j.i++);
        this.jobs = this.jobs.filter(j => j.i < j.n);
        this.particleSystem.update();
        this.lights = this.lights.filter(l => ++l.t <= l.life);
        for (const v of this.visuals) v.age++;
        this.visuals = this.visuals.filter(v => v.age <= v.life);
        if (this.stains && this.tick % MARK_FADE_INTERVAL_TICKS === 0) this.stains.fade(MARK_FADE_FACTOR);
      }
    },

    // ---------- vụ nổ dùng chung (đơn vị pixelmon-battle) ----------
    // bụi tung lên từ sàn ($0 của pixelmon-battle)
    dustAt(x, y, n = 4, s = 1) {
      for (let i = 0; i < n; i++) {
        const a = random.range(0, TAU);
        this.add({ x: x + random.range(-3, 3), y: y + random.range(-2, 2), vx: Math.cos(a) * random.range(0.2, 0.9) * s, vy: Math.sin(a) * random.range(0.1, 0.5) * s - 0.1, drag: 0.05,
          life: random.int(18, 32), size: random.range(2, 3.5) * s, size1: random.range(5, 8) * s, stops: PALETTES.dust, shape: 'pxball', add: false, layer: 'ground' });
      }
    },
    // đòn trúng theo kiểu vụ nổ (vs của pixelmon-battle). ang: phun về phía trước thay vì toả đều
    hitAt(kind, x, y, s = 1, ang = null) {
      const dir = (h) => (ang == null ? random.range(0, TAU) : ang + random.range(-h, h));
      if (kind === 'fire') {
        for (let i = 0; i < 16 * s; i++) { const a = dir(1.4), v = random.range(1, 3.2) * s; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.08, life: random.int(12, 24), size: random.range(2, 4) * s, size1: 0.5, stops: PALETTES.fire, shape: 'glow' }); }
        for (let i = 0; i < 10 * s; i++) { const a = dir(1.2), v = random.range(1.5, 4); this.add({ x, y, z: 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: random.range(1, 3), grav: 0.18, drag: 0.03, life: random.int(20, 40), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 }); }
        for (let i = 0; i < 4 * s; i++) this.add({ x: x + random.range(-4, 4), y, vy: -random.range(0.2, 0.6), life: random.int(30, 50), size: random.range(3, 5) * s, size1: 9 * s, stops: PALETTES.smoke, shape: 'pxpuff', add: false });
        this.light(x, y, 34 * s, [255, 140, 40], 0.9, 10);
      } else if (kind === 'water') {
        for (let i = 0; i < 18 * s; i++) { const a = dir(1.3), v = random.range(1, 3.5) * s; this.add({ x, y: y + 8, z: 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: random.range(1, 3.5), grav: 0.22, life: random.int(18, 34), size: random.range(1, 2.2), stops: PALETTES.water, shape: 'px', glow: 2 }); }
        this.add({ x, y: y + 10, life: 16, size: 3, size1: 20 * s, stops: PALETTES.foam, shape: 'ring', layer: 'ground', width: 2 });
        for (let i = 0; i < 5; i++) this.add({ x: x + random.range(-5, 5), y: y + random.range(-5, 5), vx: random.range(-0.4, 0.4), vy: random.range(-0.6, 0), life: random.int(16, 28), size: 3, size1: 8, stops: PALETTES.foam, shape: 'pxball', add: false });
        this.light(x, y, 30 * s, [90, 180, 255], 0.8, 8);
      } else if (kind === 'ice') {
        for (let i = 0; i < 14 * s; i++) { const a = dir(1.5), v = random.range(1.2, 3.6); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.07, life: random.int(18, 30), size: random.range(2, 4), stops: PALETTES.ice, shape: 'shard', rot: a, vrot: random.range(-0.3, 0.3), glow: 0.8 }); }
        for (let i = 0; i < 8 * s; i++) this.add({ x: x + random.range(-8, 8), y: y + random.range(-8, 8), life: random.int(10, 24), size: random.range(1.5, 3), size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
        this.light(x, y, 26 * s, [160, 230, 255], 0.5, 8);
      } else if (kind === 'wind') {
        const h = ang ?? random.range(0, Math.PI);
        for (const o of [-0.8, 0.8]) { const a = h + o; this.add({ x: x - Math.cos(a) * 10, y: y - Math.sin(a) * 10, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: 8, size: 3, stops: PALETTES.wind, shape: 'streak', stretch: 5, glow: 1 }); }
        for (let i = 0; i < 10; i++) { const a = random.range(0, TAU), v = random.range(1, 3); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.1, life: random.int(10, 18), size: 1.5, stops: PALETTES.wind, shape: 'streak', stretch: 3 }); }
        this.light(x, y, 24, [200, 240, 255], 0.6, 6);
      } else if (kind === 'dragon') {
        for (let i = 0; i < 14 * s; i++) { const a = dir(1.3), v = random.range(1.2, 3.5); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.08, life: random.int(14, 26), size: random.range(2, 3.5), stops: PALETTES.dragon, shape: 'shard', rot: a, glow: 2 }); }
        this.light(x, y, 28 * s, [150, 100, 255], 0.55, 8);
      } else if (kind === 'elec') {
        for (let i = 0; i < 12 * s; i++) { const a = dir(1.6), v = random.range(2, 5) * s; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.15, life: random.int(6, 12), size: 1.6, stops: PALETTES.elec, shape: 'streak', stretch: 2.4, glow: 2 }); }
        for (let i = 0; i < 3; i++) this.fork(x, y, random.range(0, TAU), random.range(10, 18) * s, random.int(4, 7));
        this.add({ x, y, life: 8, size: 7 * s, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.light(x, y, 34 * s, [255, 230, 90], 0.9, 6);
      } else if (kind === 'psychic' || kind === 'fairy') {
        const pal = kind === 'fairy' ? PALETTES.fairy : PALETTES.psy;
        for (let i = 0; i < 3; i++) this.add({ x, y, life: 14 + i * 4, size: 3 + i * 3, size1: (16 + i * 8) * s, stops: pal, shape: 'ring', width: 2, squash: 1 });
        for (let i = 0; i < 10 * s; i++) { const a = dir(1.5), v = random.range(0.8, 2.4); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.08, life: random.int(14, 24), size: random.range(1.5, 3), size1: 0, stops: pal, shape: 'star', rot: a, glow: 1.5 }); }
        this.light(x, y, 30 * s, kind === 'fairy' ? [255, 170, 220] : [255, 120, 220], 0.7, 8);
      } else if (kind === 'ghost') {
        for (let i = 0; i < 12 * s; i++) { const a = dir(1.5), v = random.range(0.6, 2.2) * s; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.2, drag: 0.06, life: random.int(18, 30), size: random.range(2, 4), size1: 6, stops: PALETTES.ghost, shape: 'pxpuff', add: false }); }
        this.add({ x, y, life: 16, size: 4, size1: 22 * s, stops: PALETTES.ghost, shape: 'ring', width: 3, squash: 1 });
        this.light(x, y, 30 * s, [150, 100, 255], 0.6, 8);
      } else if (kind === 'poison') {
        for (let i = 0; i < 14 * s; i++) { const a = dir(1.4), v = random.range(1, 3) * s; this.add({ x, y, z: 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: random.range(1, 3), grav: 0.2, life: random.int(18, 30), size: random.range(1.5, 3), stops: PALETTES.sludge, shape: 'pxball', add: false }); }
        for (let i = 0; i < 5; i++) this.add({ x: x + random.range(-6, 6), y: y + random.range(-6, 6), vy: -random.range(0.2, 0.6), life: random.int(20, 34), size: 2, size1: 5, stops: PALETTES.poison, shape: 'pxpuff', add: false });
        this.light(x, y, 26 * s, [200, 90, 230], 0.5, 8);
      } else if (kind === 'leaf') {
        for (let i = 0; i < 12 * s; i++) { const a = dir(1.5), v = random.range(1, 3.2); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.06, life: random.int(20, 34), size: random.range(2, 3), stops: PALETTES.leaf, shape: 'shard', rot: a, vrot: random.range(-0.4, 0.4), add: false }); }
        this.light(x, y, 24 * s, [160, 255, 100], 0.45, 8);
      } else if (kind === 'rock' || kind === 'wood') {   // wood: dằm gỗ của thùng gỗ
        for (let i = 0; i < 16 * s; i++) { const a = dir(1.5), v = random.range(1.2, 3.6) * s; this.add({ x, y, z: 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: random.range(1.5, 4), grav: 0.22, bounce: 0.3, life: random.int(26, 44), size: random.range(1.5, 3), stops: PALETTES[kind], shape: 'px', add: false }); }
        for (let i = 0; i < 5; i++) this.add({ x: x + random.range(-5, 5), y: y + random.range(-5, 5), vx: random.range(-0.5, 0.5), vy: -random.range(0.1, 0.5), life: random.int(24, 36), size: 3, size1: 8, stops: PALETTES.dust, shape: 'pxball', add: false });
        this.add({ x, y, life: 8, size: 6 * s, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.light(x, y, 26 * s, [255, 230, 190], 0.6, 6);
      } else if (kind === 'dark') {
        for (let i = 0; i < 10 * s; i++) { const a = dir(1.4), v = random.range(1.5, 4) * s; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.12, life: random.int(8, 16), size: 2, stops: PALETTES.dark, shape: 'streak', stretch: 2.5, add: false }); }
        this.add({ x, y, life: 9, size: 6 * s, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.light(x, y, 22 * s, [200, 160, 255], 0.4, 6);
      } else {
        for (let i = 0; i < 10 * s; i++) { const a = dir(1.4), v = random.range(1.5, 4.5) * s; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.12, life: random.int(8, 16), size: 2, stops: PALETTES.spark, shape: 'streak', stretch: 2.5, glow: 1.5 }); }
        this.add({ x, y, life: 9, size: 6 * s, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.add({ x, y, life: 12, size: 2, size1: 16 * s, stops: PALETTES.white, shape: 'ring', width: 2, squash: 1 });
        this.light(x, y, 30 * s, [255, 240, 200], 0.9, 6);
      }
    },
    // vụ nổ một màu tại điểm cao h so với sàn (wM của pixelmon-battle)
    blast(x, y, h, rgb, s = 1) {
      const st = typeRamp(rgb), cy = y - h;
      this.add({ x, y: cy, life: 14, size: 6 * s, size1: 30 * s, stops: st, shape: 'glow' });
      this.add({ x, y: y + 2, life: 18, size: 4, size1: 36 * s, stops: PALETTES.white, shape: 'ring', layer: 'ground', width: 2.5, squash: 0.45 });
      for (let i = 0; i < 12; i++) { const a = random.range(0, TAU), v = random.range(1, 3.2) * s; this.add({ x, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 0.5, drag: 0.07, life: random.int(12, 22), size: random.range(2, 4.5) * s, size1: 0.4, stops: st, shape: 'glow' }); }
      this.light(x, cy, 52 * s, rgb, 0.65, 12);
    },
    // vết mà mỗi hệ để lại trên sàn (w8e của pixelmon-battle)
    markAt(type, x, y, s = 1) {
      const m = this.marks, stain = this.stains;
      if (!m) return;
      if (type === 'water') stain.wet(x, y, 12 * s);
      else if (type === 'ice') stain.frost(x, y, 11 * s);
      else if (type === 'poison') { stain.blob(x, y, 9 * s, [110, 40, 130], 0.75, 0.15); stain.blob(x + 4, y + 2, 4 * s, [150, 70, 170], 0.7, 0.1); }
      else if (type === 'grass') stain.blob(x, y, 8 * s, [60, 120, 40], 0.6, 0.1);
      else if (type === 'electric') { for (let i = 0; i < 4; i++) m.crack(x, y, 8 + i * 3, i * 1.6 + 0.3); m.scorch(x, y, 5 * s); }
      else { m.dirt(x, y, 14 * s); m.scorch(x, y, 8 * s); }
      if (type !== 'water' && type !== 'ice') this.dustAt(x, y, 3, 1);
    },
    drainMotes(target, attacker, stops) {
      const c = getBodyCenter(target);
      for (let i = 0; i < 10; i++) {
        const a = random.range(0, TAU), v = random.range(0.5, 1.5);
        this.add({ x: c.x + random.range(-5, 5), y: c.y + random.range(-5, 5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.08, life: 60, size: random.range(1.5, 2.5), size1: 1, stops, shape: 'glow',
          step: (p) => {
            const h = getBodyCenter(attacker), dx = h.x - p.x, dy = h.y - p.y, d = Math.hypot(dx, dy) || 1;
            p.vx += (dx / d) * 0.35; p.vy += (dy / d) * 0.35;
            if (d < 6) p.t = p.life;
          } });
      }
    },

    // ---------- hiệu ứng nhỏ trận đấu gọi trực tiếp (đơn vị màn hình) ----------
    dust(x, y, n = 4, s = 1) { this.dustAt(x / SPRITE_SCALE, y / SPRITE_SCALE, n, s); },
    splash(x, y) {
      for (let i = 0; i < 3; i++) this.add({ x: x / SPRITE_SCALE + random.range(-3, 3), y: y / SPRITE_SCALE, z: 1, vx: random.range(-0.5, 0.5), vy: random.range(-0.3, 0.3), vz: random.range(0.8, 2), grav: 0.16, life: random.int(14, 24), size: random.range(1, 2), stops: PALETTES.water, shape: 'px', glow: 1 });
    },
    leaves(x, y) {
      for (let i = 0; i < 2; i++) this.add({ x: x / SPRITE_SCALE + random.range(-3, 3), y: y / SPRITE_SCALE, z: 2, vx: random.range(-0.6, 0.6), vz: random.range(0.6, 1.4), grav: 0.08, life: random.int(18, 30), size: random.range(1.5, 2.5), stops: PALETTES.leaf, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), add: false });
    },
    // đòn trúng vật cản rắn: đá vụn (hoặc dằm gỗ) văng ra tại điểm chạm
    obstacleHit(o, x, y) { this.hitAt(o.kind === 'crate' ? 'wood' : 'rock', x / SPRITE_SCALE, y / SPRITE_SCALE, 0.7); },
    // vật cản vỡ tung: mảnh vụn, bụi, rung màn hình, để lại hố (đá) và mảnh vụn trên nền (giữ đến hết trận)
    obstacleBreak(o) {
      const x = o.x / SPRITE_SCALE, y = o.y / SPRITE_SCALE, r = o.r / SPRITE_SCALE, wood = o.kind === 'crate';
      this.hitAt(wood ? 'wood' : 'rock', x, y - r * 0.4, 1.8);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this.dustAt(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.5, 3, 1.4); }
      if (this.marks) {
        if (!wood) this.marks.crater(x, y, r * 0.8);
        for (let i = 0; i < 10; i++) this.marks.blob(x + random.range(-r, r), y + random.range(-r, r) * 0.5, random.int(1, 3), wood ? [150, 104, 60] : [128, 116, 98], 0.95, 0.7);
      }
      this.shake(wood ? 4 : 7);
    },
    // ---------- vật lý môi trường (nhận đơn vị màn hình) ----------
    // điểm ngẫu nhiên bên trong vùng tròn của địa hình, đổi sang đơn vị pixelmon-battle
    terrainPoint(o, spread = 0.7) {
      const a = random.range(0, TAU), d = Math.sqrt(Math.random()) * spread;
      return { x: (o.x + Math.cos(a) * o.r * d) / SPRITE_SCALE, y: (o.y + Math.sin(a) * o.r * d * 0.7) / SPRITE_SCALE };
    },
    terrainFreeze(o) {
      this.hitAt('ice', o.x / SPRITE_SCALE, o.y / SPRITE_SCALE, 1.4);
      for (let i = 0; i < 7; i++) { const p = this.terrainPoint(o); this.hitAt('ice', p.x, p.y, 0.45); }
      this.light(o.x / SPRITE_SCALE, o.y / SPRITE_SCALE, o.r / SPRITE_SCALE * 1.6, [170, 235, 255], 0.7, 14);
    },
    terrainMelt(o) {
      for (let i = 0; i < 6; i++) { const p = this.terrainPoint(o); this.terrainSteamAt(p.x, p.y, 3); }
      this.hitAt('water', o.x / SPRITE_SCALE, o.y / SPRITE_SCALE, 0.8);
    },
    terrainShatter(o) {
      this.hitAt('ice', o.x / SPRITE_SCALE, o.y / SPRITE_SCALE, 2.2);
      for (let i = 0; i < 6; i++) { const p = this.terrainPoint(o); this.hitAt('ice', p.x, p.y, 0.6); }
      this.hitAt('water', o.x / SPRITE_SCALE, o.y / SPRITE_SCALE, 1);
      this.shake(5);
    },
    terrainSteam(x, y, r = 30) {
      const n = Math.max(3, Math.round(r / 12));
      for (let i = 0; i < n; i++) this.terrainSteamAt((x + random.range(-r, r) * 0.7) / SPRITE_SCALE, (y + random.range(-r, r) * 0.4) / SPRITE_SCALE, 2);
    },
    // hơi nước bốc lên tại một điểm (đơn vị pixelmon-battle)
    terrainSteamAt(x, y, n) {
      for (let i = 0; i < n; i++) this.add({ x: x + random.range(-3, 3), y, vx: random.range(-0.2, 0.2), vy: -random.range(0.35, 0.9), drag: 0.01, life: random.int(30, 50), size: random.range(3, 5), size1: random.range(9, 14), stops: PALETTES.steam, shape: 'pxpuff', add: false });
    },
    terrainIgnite(o) {
      for (let i = 0; i < 6; i++) { const p = this.terrainPoint(o); this.hitAt('fire', p.x, p.y, 0.7); }
      this.light(o.x / SPRITE_SCALE, o.y / SPRITE_SCALE, o.r / SPRITE_SCALE * 1.8, [255, 140, 40], 0.9, 16);
    },
    terrainShock(o) {
      for (let i = 0; i < 4; i++) { const p = this.terrainPoint(o); this.hitAt('elec', p.x, p.y, 0.6); }
    },
    statusFx(x, y, kind) {
      x /= SPRITE_SCALE; y /= SPRITE_SCALE;
      if (kind === 'electric') this.hitAt('elec', x, y - 8, 0.4);
      else if (kind === 'freeze') this.hitAt('ice', x, y - 12, 0.7);   // đóng băng hoặc tan băng: mảnh băng bắn ra
      else if (kind === 'shiny') {   // shiny ra sân: sao lấp lánh quanh người trong khoảng một giây, kèm quầng sáng vàng
        for (let i = 0; i < 14; i++) this.add({ x: x + random.range(-18, 18), y: y - 14 + random.range(-18, 12), vy: -random.range(0.05, 0.3), life: random.int(40, 70), size: random.range(2.5, 4.5), size1: 0, stops: PALETTES.star, shape: 'star', rot: random.range(0, 3), vrot: random.range(-0.05, 0.05), glow: 1.5 });
        this.light(x, y - 14, 34, [255, 230, 120], 0.6, 20);
      }
      else if (kind === 'poison') for (let i = 0; i < 3; i++) this.add({ x: x + random.range(-6, 6), y: y + random.range(-4, 4), vy: -random.range(0.3, 0.7), life: random.int(20, 30), size: 1.5, size1: 4, stops: PALETTES.poison, shape: 'pxpuff', add: false });
      else {
        for (let i = 0; i < 3; i++) this.add({ x: x + random.range(-6, 6), y, vx: random.range(-0.3, 0.3), vy: -random.range(0.6, 1.2), life: random.int(14, 22), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
        this.add({ x, y, vy: -0.6, life: 14, size: 1.5, size1: 4, stops: PALETTES.flame, shape: 'pxpuff', add: false });
      }
    },
    // chiêu tụ lực được tung ra
    chargeBurst(f, mv, charge) {
      const c = getBodyCenter(f), st = typeRamp(getTypeRgb(mv.type)), n = 10 + charge * 12;
      for (let i = 0; i < n; i++) { const a = random.range(0, TAU), v = random.range(1.5, 4) * (0.8 + charge); this.add({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.12, life: random.int(8, 16), size: 2, stops: st, shape: 'streak', stretch: 2.5, glow: 1.5 }); }
      this.add({ x: c.x, y: c.y + 10, life: 16, size: 4, size1: 26 * (0.8 + charge), stops: st, shape: 'ring', layer: 'ground', width: 2.5 });
      this.light(c.x, c.y, 40, getTypeRgb(mv.type), 0.8, 8);
    },
    // hạt bốc lên trong lúc giữ nút tụ lực
    chargeMote(f, type, k) {
      const c = getFeetPoint(f);
      this.add({ x: c.x + random.range(-20, 20), y: c.y, vy: -random.range(1, 2) * (1 + k), life: random.int(10, 18), size: 1 + k, stops: typeRamp(getTypeRgb(type)), shape: 'px', glow: 2.5 });
    },
    faintFx(f) {
      const c = getFeetPoint(f);
      for (let i = 0; i < 8; i++) this.add({ x: c.x + random.range(-10, 10), y: c.y + random.range(-3, 3), vx: random.range(-0.4, 0.4), vy: -random.range(0.2, 0.6), life: random.int(30, 50), size: 4, size1: 10, stops: PALETTES.dust, shape: 'pxpuff', add: false });
      this.dustAt(c.x, c.y, 6, 1.3);
    },
    // Tàn lửa bốc lên từ hồ dung nham trang trí sàn đấu (toạ độ màn hình)
    emberAt(x, y) {
      this.add({ x: x / SPRITE_SCALE, y: y / SPRITE_SCALE, vx: random.range(-0.15, 0.15), vy: -random.range(0.3, 0.6), life: random.int(40, 60), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
    },
    confetti(n) {
      for (let i = 0; i < n; i++) {
        const rgb = [[255, 211, 77], [255, 107, 107], [107, 197, 255], [123, 224, 123], [255, 255, 255]][i % 5];
        this.add({ x: random.range(0, ARENA_W / SPRITE_SCALE), y: 14, vx: random.range(-0.6, 0.6), vy: random.range(0.6, 1.4), life: random.int(70, 110),
          size: 2, stops: [[0, rgb, 1], [0.8, rgb, 1], [1, rgb, 0]], shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), add: false, turb: 0.3 });
      }
    },
    sendOut(x, y) {
      PG.Audio.sfx('sendOut');
      x /= SPRITE_SCALE; y /= SPRITE_SCALE;
      for (let i = 0; i < 14; i++) { const a = random.range(0, TAU), v = random.range(1.5, 4); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.12, life: random.int(10, 18), size: 2, stops: PALETTES.spark, shape: 'streak', stretch: 2.5, glow: 1.5 }); }
      this.add({ x, y, life: 10, size: 4, size1: 22, stops: PALETTES.white, shape: 'glow' });
      // sao lấp lánh bung ra từ bóng như pixelmon-battle
      for (let i = 0; i < 12; i++) { const a = random.range(0, TAU), v = random.range(0.8, 2.4); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.06, life: random.int(14, 24), size: random.range(1.5, 3), size1: 0, stops: PALETTES.spark, shape: 'star', rot: a, glow: 1.5 }); }
      this.add({ x, y: y + 10, life: 18, size: 4, size1: 30, stops: PALETTES.white, shape: 'ring', layer: 'ground', width: 2.5 });
      this.light(x, y, 40, [255, 250, 230], 0.9, 10);
    },

    // ---------- chiêu ----------
    cast(f, target, mv, ang) {
      const c = getBodyCenter(f), rgb = getTypeRgb(mv.type);
      switch (mv.kind) {
        case 'projectile': {
          // lấy đà: hạt bị hút vào miệng, rồi loé sáng khi bắn
          const head = getHeadPoint(f), pal = getTypePalette(mv.type);
          const mx = head ? head.x / SPRITE_SCALE : c.x + Math.cos(ang) * 14, my = head ? head.y / SPRITE_SCALE : c.y + Math.sin(ang) * 14;
          for (let i = 0; i < 8; i++) { const a = random.range(0, TAU), d = random.range(10, 18); this.add({ x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d, vx: -Math.cos(a) * d / 10, vy: -Math.sin(a) * d / 10, life: 10, size: 1.5, size1: 0.5, stops: pal, shape: 'px', glow: 3 }); }
          this.add({ x: mx, y: my, life: 10, size: 3, size1: mv.power >= 100 ? 14 : 9, stops: typeRamp(rgb), shape: 'glow' });
          this.light(mx, my, 22, rgb, 0.8, 6);
          if (mv.power >= 110) this.shake(5);
          break;
        }
        case 'area': this.areaFx(f, mv); break;
        case 'buff': this.buffFx(f, mv); break;
        case 'debuff': this.debuffFx(f, target, mv, ang); break;
        case 'heal': this.healFx(f, mv); break;
        case 'none': {
          f.hop = 0.6;
          const p = getFeetPoint(f);
          for (let i = 0; i < 12; i++) this.add({ x: p.x + random.range(-6, 6), y: p.y, z: 2, vx: random.range(-0.8, 0.8), vy: random.range(-0.3, 0.3), vz: random.range(1, 2.5), grav: 0.16, life: random.int(18, 30), size: random.range(1, 2), stops: PALETTES.water, shape: 'px', glow: 1.5 });
          this.add({ x: p.x, y: p.y, life: 16, size: 3, size1: 16, stops: PALETTES.foam, shape: 'ring', layer: 'ground', width: 1.5 });
          break;
        }
        case 'strike': {
          // ngắm: ánh loé trên người ra chiêu, tia lửa tụ lại
          for (let i = 0; i < 6; i++) { const a = random.range(0, TAU); this.add({ x: c.x + Math.cos(a) * 14, y: c.y + Math.sin(a) * 14, vx: -Math.cos(a), vy: -Math.sin(a), life: 12, size: 1.5, stops: getTypePalette(mv.type), shape: 'px', glow: 2.5 }); }
          this.light(c.x, c.y, 26, rgb, 0.6, 8);
          break;
        }
      }
    },

    projectileSpawned(pr, target) {
      pr.look = PROJECTILE_LOOK[pr.move.id] || PROJECTILE_LOOK_BY_TYPE[pr.move.type] || 'orb';
      pr.age = 0; pr.acc = 0; pr.seed = Math.random() * 6; pr.ox = pr.x; pr.oy = pr.y;
      // hình viên đạn bắt đầu ở đầu người bắn (xem getProjectileGeometry)
      const head = target ? getHeadPoint(pr.owner) : null;
      pr.headDx = head ? head.x - pr.x : 0; pr.headDy = head ? head.y - pr.y : 0;
      pr.aimDistance = target ? Math.max(MIN_AIM_DISTANCE, Math.hypot(target.x - pr.x, target.y - pr.y)) : MIN_AIM_DISTANCE;
    },
    projectileTick(pr, dt) {
      const look = PROJECTILE_RECIPES[pr.look];
      pr.acc += dt * TICKS_PER_SECOND;
      while (pr.acc >= 1) { pr.acc--; pr.age++; look.trail(this, pr, getProjectileGeometry(pr)); }
    },
    drawProjectile(ctx, pr) {
      const look = PROJECTILE_RECIPES[pr.look];
      if (!look.body) return;
      ctx.save(); ctx.scale(SPRITE_SCALE, SPRITE_SCALE); ctx.imageSmoothingEnabled = false;
      look.body(ctx, pr, getProjectileGeometry(pr), this);
      ctx.restore();
    },

    // Một đòn cận chiến. hx, hy: điểm đòn rơi xuống (là mục tiêu nếu trúng).
    swing(f, mv, ang, hx, hy, connected) {
      const look = MELEE_LOOK[mv.id] || 'claw', rgb = getTypeRgb(mv.type), x = hx / SPRITE_SCALE, y = (hy - 6) / SPRITE_SCALE, c = getBodyCenter(f);
      const st = typeRamp(rgb);
      switch (look) {
        case 'claw': {
          // ba vết cào ngang mục tiêu, quầng màu dưới mép trắng
          const nx = -Math.sin(ang), ny = Math.cos(ang), d = ang + 0.9;
          const lines = [-1, 0, 1].map(i => ({ x: x + nx * i * 4, y: y + ny * i * 4 }));
          this.visual('top', 10, (ctx, age) => {
            const grow = Math.min(1, (age + 1) / 4), a = 1 - age / 10;
            ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
            for (const p of lines) {
              const x0 = p.x - Math.cos(d) * 11, y0 = p.y - Math.sin(d) * 11, x1 = x0 + Math.cos(d) * 22 * grow, y1 = y0 + Math.sin(d) * 22 * grow;
              ctx.strokeStyle = `rgba(${rgb},${0.5 * a})`; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
              ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
            }
            ctx.restore();
          });
          if (connected && this.marks) this.marks.claw(x, (hy + 22) / SPRITE_SCALE, d, 14);
          break;
        }
        case 'fang': {
          // hàm trên và hàm dưới đớp lại (jaw của pixelmon-battle)
          const [tooth, gum] = FANG_COLORS[mv.id] || ['#ffffff', mv.type === 'bug' ? 'rgba(50,70,10,0.9)' : 'rgba(40,20,50,0.9)'];
          const r = mv.id === 'hyper_fang' || mv.id === 'crunch' ? 9 : 7;
          this.visual('top', 12, (ctx, age) => {
            const shut = Math.min(1, age / 5), a = age < 8 ? 1 : 1 - (age - 8) / 4;
            ctx.save(); ctx.globalAlpha = a;
            for (const side of [-1, 1]) {
              const oy = y + side * (r + 3 - shut * (r + 0.5));
              ctx.fillStyle = gum; ctx.beginPath(); ctx.ellipse(x, oy, r * 1.3, 3, 0, side < 0 ? Math.PI : 0, side < 0 ? TAU : Math.PI); ctx.fill();
              ctx.fillStyle = tooth;
              for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * r * 0.45 - 1.4, oy); ctx.lineTo(x + i * r * 0.45, oy - side * 3.5); ctx.lineTo(x + i * r * 0.45 + 1.4, oy); ctx.fill(); }
            }
            ctx.restore();
          });
          if (mv.id === 'leech_life' && connected) this.drainMotes({ x: hx, y: hy }, f, typeRamp([255, 90, 110]));
          if (mv.id === 'thunder_fang') for (let i = 0; i < 3; i++) this.fork(x, y, random.range(0, TAU), random.range(8, 14), 4);
          if (mv.id === 'ice_fang' && connected && this.stains) this.stains.frost(x, (hy + 22) / SPRITE_SCALE, 6);
          break;
        }
        case 'peck':
          this.add({ x, y, life: 8, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: ang });
          for (let i = 0; i < 4; i++) { const a = ang + random.range(-0.4, 0.4); this.add({ x: x - Math.cos(a) * 10, y: y - Math.sin(a) * 10, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 6, size: 1.6, stops: PALETTES.wind, shape: 'streak', stretch: 3 }); }
          break;
        case 'chop': case 'kick': case 'wing': {
          // vầng trăng khuyết quét qua mục tiêu
          const lo = look === 'kick' ? 8 : 0, stops = look === 'wing' ? PALETTES.wind : st;
          for (let i = 0; i < 3; i++) this.add({ x: x - Math.cos(ang) * (6 - i * 4), y: y + lo - Math.sin(ang) * (6 - i * 4), vx: Math.cos(ang) * 0.8, vy: Math.sin(ang) * 0.8, life: 9 + i * 2, size: 10 - i * 2, size1: 13, stops, shape: 'crescent', rot: ang + (look === 'chop' ? -0.6 : 0) });
          if (look === 'kick') this.dustAt(x, (hy + 22) / SPRITE_SCALE, 5, 1);
          if (look === 'wing') for (let i = 0; i < 6; i++) { const a = ang + random.range(-1, 1); this.add({ x, y, vx: Math.cos(a) * random.range(1, 2.5), vy: Math.sin(a) * random.range(1, 2.5), drag: 0.08, life: random.int(14, 22), size: 2, stops: PALETTES.white, shape: 'shard', rot: a, vrot: 0.2, add: false }); }
          this.add({ x, y, life: 8, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          break;
        }
        case 'punch': {
          // nắm đấm trúng: loé sáng, vòng sóng và tia lửa văng về trước
          this.add({ x, y, life: 10, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 12, size: 3, size1: 18, stops: st, shape: 'ring', width: 2.5, squash: 1 });
          this.add({ x, y, life: 10, size: 4, size1: 12, stops: st, shape: 'glow' });
          this.light(x, y, 30, rgb, 0.8, 6);
          break;
        }
        case 'vine': case 'tongue': {
          // roi quất ra từ người ra chiêu rồi thu về
          const cols = look === 'vine' ? ['#1f4a18', '#3a9a28', '#a8e070'] : ['#6a1a3a', '#e0608a', '#ffc0d8'];
          const sx = c.x, sy = c.y, bend = random.sign() * 10;
          this.visual('top', 14, (ctx, age) => {
            const out = age < 6 ? (age + 1) / 6 : 1 - (age - 6) / 8, ex = sx + (x - sx) * out, ey = sy + (y - sy) * out;
            const qx = (sx + ex) / 2 - Math.sin(ang) * bend * out, qy = (sy + ey) / 2 + Math.cos(ang) * bend * out;
            ctx.save(); ctx.lineCap = 'round';
            [[3, cols[0]], [2, cols[1]], [0.8, cols[2]]].forEach(([w, col]) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(qx, qy, ex, ey); ctx.stroke(); });
            ctx.restore();
          });
          if (connected) this.add({ x, y, life: 8, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          break;
        }
        case 'dragonclaw': {
          // ba vết vuốt rồng to, quầng tím xanh, mảnh năng lượng rồng văng theo hướng cào
          const slash = ang + 0.9, normalX = -Math.sin(slash), normalY = Math.cos(slash);
          const lines = [-1, 0, 1].map(i => ({ x: x + normalX * i * 6, y: y + normalY * i * 6 }));
          this.visual('top', 14, (ctx, age) => {
            const grow = Math.min(1, (age + 1) / 4), alpha = age < 6 ? 1 : 1 - (age - 6) / 8;
            ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
            for (const line of lines) {
              const x0 = line.x - Math.cos(slash) * 17, y0 = line.y - Math.sin(slash) * 17;
              const x1 = x0 + Math.cos(slash) * 34 * grow, y1 = y0 + Math.sin(slash) * 34 * grow;
              for (const [width, color] of [[6, `rgba(110,70,255,${0.45 * alpha})`], [3, `rgba(170,150,255,${0.8 * alpha})`], [1.2, `rgba(255,255,255,${alpha})`]]) {
                ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
              }
            }
            ctx.restore();
          });
          for (let i = 0; i < 12; i++) {
            const angle = slash + random.range(-0.5, 0.5), speed = random.range(1.2, 3.2);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.08, life: random.int(14, 24), size: random.range(2, 3.5), stops: PALETTES.dragon, shape: 'shard', rot: angle, glow: 2 });
          }
          this.light(x, y, 40, [150, 100, 255], 0.8, 10);
          if (connected && this.marks) this.marks.claw(x, (hy + 22) / SPRITE_SCALE, slash, 20);
          break;
        }
        case 'nightslash': {
          // một nhát chém tối hình trăng khuyết cắt chéo qua mục tiêu, mép trắng sắc
          const tilt = ang - 0.7, centerX = x - Math.cos(ang) * 12, centerY = y - Math.sin(ang) * 12, radius = 20;
          this.visual('top', 12, (ctx, age) => {
            const sweep = Math.min(1, (age + 1) / 3), alpha = age < 5 ? 1 : 1 - (age - 5) / 7;
            const start = tilt - 1.3, end = start + 2.6 * sweep;
            ctx.save(); ctx.lineCap = 'round';
            for (const [width, color, extra] of [[7, `rgba(30,10,45,${0.85 * alpha})`, 0], [3.5, `rgba(150,90,220,${0.9 * alpha})`, 0], [1.2, `rgba(255,255,255,${alpha})`, 1.5]]) {
              ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(centerX, centerY, radius + extra, start, end); ctx.stroke();
            }
            ctx.restore();
          });
          for (let i = 0; i < 10; i++) {
            const angle = tilt + Math.PI / 2 + random.range(-0.6, 0.6), speed = random.range(1.5, 4);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(8, 16), size: 2, stops: PALETTES.dark, shape: 'streak', stretch: 2.5, add: false });
          }
          this.add({ x, y, life: 9, size: 7, size1: 1, stops: PALETTES.white, shape: 'star', rot: tilt });
          break;
        }
        case 'aquatail': {
          // đuôi nước quét vòng cung qua mục tiêu, nước bắn tung toé theo hướng quét
          const sweepStart = ang - 1.6, centerX = x - Math.cos(ang) * 14, centerY = y - Math.sin(ang) * 14, radius = 16;
          this.run(10, (i) => {
            const angle = sweepStart + (i / 10) * 3.2, pointX = centerX + Math.cos(angle) * radius, pointY = centerY + Math.sin(angle) * radius * 0.7;
            for (let k = 0; k < 3; k++) {
              const speed = random.range(1, 2.5);
              this.add({ x: pointX, y: pointY, z: 4, vx: Math.cos(angle + Math.PI / 2) * speed, vy: Math.sin(angle + Math.PI / 2) * speed * 0.7, vz: random.range(0.5, 2), grav: 0.18, life: random.int(14, 24), size: random.range(1, 2.2), stops: PALETTES.water, shape: 'px', glow: 2 });
            }
            this.add({ x: pointX, y: pointY, life: 10, size: 4, size1: 7, stops: PALETTES.foam, shape: 'pxball', add: false });
          });
          this.add({ x, y: y + 8, life: 16, size: 3, size1: 20, stops: PALETTES.foam, shape: 'ring', layer: 'ground', width: 2 });
          if (connected && this.stains) this.stains.wet(x, (hy + 22) / SPRITE_SCALE, 7);
          this.light(x, y, 30, [90, 180, 255], 0.7, 8);
          break;
        }
        case 'tacklehit': {
          // húc trọn người: chớp trắng, vòng sóng, vạch va chạm bắn về phía trước và bụi dưới chân mục tiêu
          this.add({ x, y, life: 9, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 12, size: 3, size1: 20, stops: PALETTES.white, shape: 'ring', width: 2.5, squash: 1 });
          for (let i = 0; i < 6; i++) {
            const angle = ang + random.range(-1.1, 1.1), speed = random.range(2.5, 4.5);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.15, life: random.int(5, 8), size: 1.6, stops: PALETTES.white, shape: 'streak', stretch: 3 });
          }
          if (connected) this.dustAt(x, (hy + 22) / SPRITE_SCALE, 4, 1);
          this.shake(3);
          break;
        }
        case 'slash': case 'leafblade': {
          // một đường chém dài sắc trắng (Leaf Blade: viền xanh lá), ánh loé chạy dọc lưỡi chém
          const tilt = ang + 0.8, half = 20, x0 = x - Math.cos(tilt) * half, y0 = y - Math.sin(tilt) * half;
          const edge = look === 'leafblade' ? '120,230,90' : '200,220,255';
          this.visual('top', 12, (ctx, age) => {
            const grow = Math.min(1, (age + 1) / 3), alpha = age < 5 ? 1 : 1 - (age - 5) / 7;
            const x1 = x0 + Math.cos(tilt) * half * 2 * grow, y1 = y0 + Math.sin(tilt) * half * 2 * grow;
            ctx.save(); ctx.lineCap = 'round';
            for (const [width, color] of [[4, `rgba(${edge},${0.5 * alpha})`], [1.4, `rgba(255,255,255,${alpha})`]]) {
              ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
            }
            ctx.restore();
          });
          this.run(6, (i) => {
            const along = (half * 2 * (i + 1)) / 6;
            this.add({ x: x0 + Math.cos(tilt) * along, y: y0 + Math.sin(tilt) * along, life: 6, size: 4, size1: 0, stops: PALETTES.white, shape: 'star', rot: tilt });
          });
          if (look === 'leafblade') {
            for (let i = 0; i < 6; i++) {
              const angle = tilt + random.range(-0.5, 0.5) + (random.chance(0.5) ? Math.PI : 0), speed = random.range(1, 2.5);
              this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.06, life: random.int(16, 24), size: 2, stops: PALETTES.leaf, shape: 'shard', rot: angle, vrot: 0.2, add: false });
            }
          }
          if (connected && this.marks) this.marks.claw(x, (hy + 22) / SPRITE_SCALE, tilt, 16);
          break;
        }
        case 'astonish': {
          // bóng ma bất ngờ ló ra doạ: khói tím bung, vòng sóng và ba vạch giật mình phía trên mục tiêu
          for (let i = 0; i < 8; i++) {
            const angle = random.range(0, TAU), speed = random.range(0.6, 1.8);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.2, drag: 0.06, life: random.int(16, 26), size: 3, size1: 7, stops: PALETTES.ghost, shape: 'pxpuff', add: false });
          }
          this.add({ x, y, life: 14, size: 4, size1: 22, stops: PALETTES.ghost, shape: 'ring', width: 2.5, squash: 1 });
          this.visual('top', 14, (ctx, age) => {
            const alpha = age < 8 ? 1 : 1 - (age - 8) / 6, pop = Math.min(1, (age + 1) / 3);
            ctx.save(); ctx.strokeStyle = `rgba(230,200,255,${alpha})`; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
            for (const offset of [-0.5, 0, 0.5]) {
              const angle = -Math.PI / 2 + offset, inner = 14, outer = 14 + 7 * pop;
              ctx.beginPath(); ctx.moveTo(x + Math.cos(angle) * inner, y - 6 + Math.sin(angle) * inner); ctx.lineTo(x + Math.cos(angle) * outer, y - 6 + Math.sin(angle) * outer); ctx.stroke();
            }
            ctx.restore();
          });
          this.light(x, y, 26, [150, 100, 255], 0.5, 8);
          break;
        }
        case 'flail':
          // vùng vẫy loạn xạ: các cú đập nhỏ loé ra khắp quanh mục tiêu
          this.run(14, (i) => {
            if (i % 2 !== 0) return;
            const hitX = x + random.range(-12, 12), hitY = y + random.range(-10, 8), angle = random.range(0, TAU);
            this.add({ x: hitX, y: hitY, life: 7, size: 5, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            this.add({ x: hitX, y: hitY, vx: Math.cos(angle) * 3, vy: Math.sin(angle) * 3, drag: 0.15, life: 6, size: 1.4, stops: PALETTES.white, shape: 'streak', stretch: 3 });
          });
          break;
        case 'furyswipes':
          // ba lượt cào liên tiếp, đổi chiều mỗi lượt
          this.run(12, (i) => {
            if (i % 4 !== 0) return;
            const slash = ang + (i % 8 === 0 ? 0.9 : -0.9), normalX = -Math.sin(slash), normalY = Math.cos(slash);
            const lines = [-1, 0, 1].map(k => ({ x: x + normalX * k * 4 + random.range(-3, 3), y: y + normalY * k * 4 + random.range(-3, 3) }));
            this.visual('top', 8, (ctx, age) => {
              const grow = Math.min(1, (age + 1) / 3), alpha = 1 - age / 8;
              ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = 1.3;
              for (const line of lines) {
                const x0 = line.x - Math.cos(slash) * 9, y0 = line.y - Math.sin(slash) * 9;
                ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(slash) * 18 * grow, y0 + Math.sin(slash) * 18 * grow); ctx.stroke();
              }
              ctx.restore();
            });
            this.add({ x, y, life: 6, size: 4, size1: 1, stops: PALETTES.white, shape: 'star', rot: slash });
          });
          if (connected && this.marks) this.marks.claw(x, (hy + 22) / SPRITE_SCALE, ang + 0.9, 12);
          break;
        case 'pound':
          // vỗ mạnh bằng lòng bàn tay: quầng trắng dẹt, hai vòng sóng nối tiếp và vạch vung tay phía sau
          this.add({ x, y, life: 8, size: 10, size1: 4, stops: PALETTES.white, shape: 'glow' });
          this.add({ x, y, life: 10, size: 3, size1: 16, stops: PALETTES.white, shape: 'ring', width: 2, squash: 1 });
          this.run(5, (i) => { if (i === 4) this.add({ x, y, life: 12, size: 6, size1: 24, stops: PALETTES.white, shape: 'ring', width: 1.5, squash: 1 }); });
          for (const offset of [-0.4, 0, 0.4]) {
            const angle = ang + Math.PI + offset;
            this.add({ x: x + Math.cos(angle) * 8, y: y + Math.sin(angle) * 8, vx: Math.cos(angle) * 2, vy: Math.sin(angle) * 2, drag: 0.1, life: 7, size: 1.4, stops: PALETTES.white, shape: 'streak', stretch: 3 });
          }
          break;
        case 'assurance':
          // cú đánh bóng tối hai nhịp: nhịp đầu loé tím, nhịp sau mạnh hơn
          this.run(7, (i) => {
            if (i !== 0 && i !== 6) return;
            const power = i === 0 ? 1 : 1.4;
            this.add({ x, y, life: 9, size: 6 * power, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            this.add({ x, y, life: 12, size: 3, size1: 16 * power, stops: PALETTES.dark, shape: 'ring', width: 2.5, squash: 1, add: false });
            for (let k = 0; k < 6; k++) {
              const angle = random.range(0, TAU), speed = random.range(1.5, 3.5) * power;
              this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(8, 14), size: 2, stops: PALETTES.dark, shape: 'streak', stretch: 2.5, add: false });
            }
          });
          this.light(x, y, 24, [200, 160, 255], 0.4, 10);
          break;
        case 'knockoff': {
          // vả ngang bằng bóng tối, một vật sáng văng khỏi mục tiêu rồi rơi nảy trên sàn
          this.add({ x: x - Math.cos(ang) * 4, y: y - Math.sin(ang) * 4, life: 10, size: 9, size1: 13, stops: PALETTES.dark, shape: 'crescent', rot: ang - 0.4, add: false });
          this.add({ x, y, life: 8, size: 7, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          const away = ang + random.range(-0.5, 0.5);
          this.add({ x, y, z: 6, vx: Math.cos(away) * 2.2, vy: Math.sin(away) * 1.4, vz: 3, grav: 0.25, bounce: 0.4, life: 34, size: 2.5, size1: 2.5, stops: PALETTES.star, shape: 'star', rot: 0, vrot: 0.3, glow: 1.5 });
          break;
        }
        case 'payback':
          // trả đòn: vòng bóng tối siết vào mục tiêu rồi bung ra
          this.add({ x, y, life: 7, size: 26, size1: 3, stops: PALETTES.dark, shape: 'ring', width: 2.5, squash: 1, add: false });
          this.run(8, (i) => {
            if (i !== 7) return;
            this.add({ x, y, life: 9, size: 8, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            for (let k = 0; k < 10; k++) {
              const angle = random.range(0, TAU), speed = random.range(2, 4.5);
              this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(8, 14), size: 2, stops: PALETTES.dark, shape: 'streak', stretch: 2.5, add: false });
            }
            this.light(x, y, 26, [200, 160, 255], 0.5, 8);
          });
          break;
        case 'counter':
          // phản đòn: chớp đỏ cam, tia va chạm bật ngược về phía người tấn công
          this.add({ x, y, life: 10, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 12, size: 3, size1: 20, stops: PALETTES.fight, shape: 'ring', width: 2.5, squash: 1 });
          for (let i = 0; i < 8; i++) {
            const angle = ang + Math.PI + random.range(-0.6, 0.6), speed = random.range(2.5, 4.5);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(7, 11), size: 1.8, stops: PALETTES.fight, shape: 'streak', stretch: 3, glow: 1 });
          }
          this.light(x, y, 30, [255, 110, 60], 0.7, 8);
          break;
        case 'reversal':
          // lật ngược thế trận: khí cam xoáy lên từ chân mục tiêu rồi loé
          this.run(14, (i) => {
            for (let k = 0; k < 2; k++) {
              const angle = i * 0.7 + k * Math.PI, radius = 12 - i * 0.5;
              this.add({ x: x + Math.cos(angle) * radius, y: y + 12 - i * 2 + Math.sin(angle) * radius * 0.4, vy: -0.4, life: random.int(10, 14), size: 2, size1: 0.5, stops: PALETTES.fight, shape: 'glow' });
            }
            if (i === 13) this.add({ x, y, life: 10, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          });
          this.light(x, y, 30, [255, 140, 60], 0.5, 14);
          break;
        case 'doublekick':
          // hai cú đá trăng khuyết nối tiếp, chiều ngược nhau
          this.run(7, (i) => {
            if (i !== 0 && i !== 6) return;
            const tilt = ang + (i === 0 ? -0.6 : 0.6);
            this.add({ x: x - Math.cos(ang) * 4, y: y + 6, vx: Math.cos(ang) * 0.8, vy: Math.sin(ang) * 0.8, life: 10, size: 9, size1: 13, stops: PALETTES.fight, shape: 'crescent', rot: tilt });
            this.add({ x, y, life: 8, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            this.dustAt(x, (hy + 22) / SPRITE_SCALE, 3, 1);
          });
          break;
        case 'zenheadbutt':
          // húc đầu bọc hào quang niệm lực: vòng hồng lan ra, sao niệm lực toả quanh
          for (let i = 0; i < 3; i++) this.add({ x, y, life: 12 + i * 4, size: 3 + i * 3, size1: 18 + i * 8, stops: PALETTES.psy, shape: 'ring', width: 2, squash: 1 });
          for (let i = 0; i < 8; i++) {
            const angle = random.range(0, TAU), speed = random.range(1, 2.6);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.08, life: random.int(14, 22), size: random.range(2, 3), size1: 0, stops: PALETTES.psy, shape: 'star', rot: angle, glow: 1.5 });
          }
          this.add({ x, y, life: 9, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.light(x, y, 32, [255, 120, 220], 0.7, 8);
          break;
        case 'stomp': {
          // bóng bàn chân lớn dần trên sàn, rồi dậm xuống: bụi toả vòng và sàn lõm
          const footX = x, footY = (hy + 22) / SPRITE_SCALE;
          this.visual('ground', 6, (ctx, age) => {
            ctx.fillStyle = `rgba(0,0,0,${0.15 + age * 0.06})`;
            ctx.beginPath(); ctx.ellipse(footX, footY, 4 + age * 1.6, 2 + age * 0.7, 0, 0, TAU); ctx.fill();
          });
          this.run(6, (i) => {
            if (i !== 5) return;
            this.add({ x, y, life: 9, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            this.add({ x: footX, y: footY, life: 16, size: 4, size1: 28, stops: PALETTES.dust, shape: 'ring', layer: 'ground', width: 3, add: false });
            this.dustAt(footX, footY, 6, 1.2);
            if (connected && this.marks) this.marks.crater(footX, footY, 4);
            this.shake(6);
          });
          break;
        }
        case 'rapidspin':
          // xoay tít tại chỗ: vệt gió cuộn quanh người dùng chiêu, rồi một cú va
          this.run(10, (i) => {
            for (let k = 0; k < 2; k++) {
              const angle = i * 0.9 + k * Math.PI, radius = 14;
              this.add({ x: c.x + Math.cos(angle) * radius, y: c.y + Math.sin(angle) * radius * 0.6, vx: -Math.sin(angle) * 3, vy: Math.cos(angle) * 1.8, life: 7, size: 1.5, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
            }
          });
          this.add({ x, y, life: 9, size: 7, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 12, size: 3, size1: 16, stops: PALETTES.white, shape: 'ring', width: 2, squash: 1 });
          break;
        case 'dragontail':
          // đuôi rồng quét vòng cung tím qua mục tiêu, mảnh năng lượng rồng văng theo hướng quét
          this.run(10, (i) => {
            const angle = ang - 1.6 + (i / 10) * 3.2, pointX = x - Math.cos(ang) * 14 + Math.cos(angle) * 16, pointY = y - Math.sin(ang) * 14 + Math.sin(angle) * 11;
            this.add({ x: pointX, y: pointY, life: 10, size: 3, size1: 6, stops: PALETTES.dragon, shape: 'glow' });
            const speed = random.range(1, 2.5);
            this.add({ x: pointX, y: pointY, vx: Math.cos(angle + Math.PI / 2) * speed, vy: Math.sin(angle + Math.PI / 2) * speed, drag: 0.08, life: random.int(12, 20), size: random.range(1.5, 2.5), stops: PALETTES.dragon, shape: 'shard', rot: angle, glow: 2 });
          });
          this.add({ x, y, life: 9, size: 8, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.light(x, y, 30, [150, 100, 255], 0.6, 10);
          break;
        case 'ironhead':
          // húc đầu thép: ánh kim loé chéo, vòng bạc và tia lửa kim loại
          this.add({ x, y, life: 10, size: 11, size1: 1, stops: PALETTES.white, shape: 'star', rot: 0.4 });
          this.add({ x, y, life: 12, size: 3, size1: 20, stops: PALETTES.white, shape: 'ring', width: 2.5, squash: 1 });
          for (let i = 0; i < 10; i++) {
            const angle = ang + random.range(-1.2, 1.2), speed = random.range(2, 4);
            this.add({ x, y, z: 3, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, vz: random.range(0.5, 2), grav: 0.2, life: random.int(10, 18), size: 1, stops: PALETTES.spark, shape: 'px', glow: 2 });
          }
          this.light(x, y, 30, [220, 230, 255], 0.8, 6);
          break;
        case 'endeavor':
          // gồng hết sức: giọt mồ hôi văng khỏi người dùng chiêu, rồi một cú nện trắng
          for (let i = 0; i < 6; i++) {
            const angle = -Math.PI / 2 + random.range(-1.2, 1.2), speed = random.range(1, 2);
            this.add({ x: c.x, y: c.y - 6, z: 4, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.5, vz: random.range(1, 2), grav: 0.2, life: random.int(14, 20), size: 1.5, stops: PALETTES.water, shape: 'px', add: false });
          }
          this.add({ x: x - Math.cos(ang) * 4, y, vx: Math.cos(ang), vy: Math.sin(ang), life: 10, size: 10, size1: 15, stops: PALETTES.white, shape: 'crescent', rot: ang });
          this.add({ x, y, life: 10, size: 10, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          if (connected) this.dustAt(x, (hy + 22) / SPRITE_SCALE, 4, 1);
          break;
        case 'covet':
          // làm nũng rồi giật đồ: sao hồng bay lên quanh mục tiêu, đốm vàng bay ngược về người dùng chiêu
          for (let i = 0; i < 6; i++) this.add({ x: x + random.range(-8, 8), y: y + random.range(-6, 6), vy: -random.range(0.3, 0.8), life: random.int(16, 24), size: random.range(2, 3), size1: 0, stops: PALETTES.fairy, shape: 'star', rot: random.range(0, 3), glow: 1 });
          this.add({ x, y, life: 9, size: 7, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          if (connected) this.drainMotes({ x: hx, y: hy }, f, PALETTES.star);
          break;
        case 'flamecharge':
          // lửa trùm quanh người dùng chiêu rồi bùng thành vòng ở chỗ va
          this.run(12, () => {
            const body = getBodyCenter(f);
            this.add({ x: body.x + random.range(-8, 8), y: body.y + random.range(-6, 10), vy: -random.range(0.5, 1.2), life: random.int(10, 16), size: 2, size1: 6, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.35 });
          });
          this.add({ x, y, life: 12, size: 3, size1: 18, stops: PALETTES.fire, shape: 'ring', width: 2.5, squash: 1 });
          this.light(c.x, c.y, 30, [255, 130, 40], 0.5, 12);
          if (connected && this.marks) this.marks.scorch(x, (hy + 22) / SPRITE_SCALE, 5);
          break;
        case 'doublehit':
          // hai cú quật trắng nối tiếp từ hai phía
          this.run(7, (i) => {
            if (i !== 0 && i !== 6) return;
            const side = i === 0 ? 1 : -1;
            this.add({ x: x - Math.cos(ang) * 3, y: y + side * 5, vx: Math.cos(ang) * 0.8, vy: Math.sin(ang) * 0.8, life: 10, size: 9, size1: 14, stops: PALETTES.white, shape: 'crescent', rot: ang + side * 0.9 });
            this.add({ x, y, life: 8, size: 7, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            this.add({ x, y, life: 10, size: 3, size1: 14, stops: PALETTES.white, shape: 'ring', width: 2, squash: 1 });
            this.shake(3);
          });
          break;
        case 'retaliate': {
          // trả thù cho đồng đội: khí đỏ bốc quanh người dùng chiêu, cú đánh loé đỏ trắng
          const red = typeRamp([255, 70, 60]);
          for (let i = 0; i < 8; i++) this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-4, 10), vy: -random.range(0.6, 1.4), life: random.int(10, 16), size: 2, size1: 0.5, stops: red, shape: 'glow' });
          this.add({ x, y, life: 10, size: 10, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 14, size: 3, size1: 22, stops: red, shape: 'ring', width: 2.5, squash: 1 });
          for (let i = 0; i < 6; i++) {
            const angle = ang + random.range(-0.8, 0.8), speed = random.range(2.5, 4.5);
            this.add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(6, 10), size: 1.8, stops: red, shape: 'streak', stretch: 3, glow: 1 });
          }
          this.light(x, y, 28, [255, 70, 60], 0.6, 8);
          break;
        }
        case 'heavyslam': {
          // thân nặng đè xuống: hai vòng sóng bạc lan trên sàn, đá văng, sàn nứt lõm
          const footX = x, footY = (hy + 22) / SPRITE_SCALE;
          this.add({ x, y, life: 10, size: 11, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          for (let i = 0; i < 2; i++) this.add({ x: footX, y: footY, life: 16 + i * 6, size: 4, size1: 30 + i * 12, stops: st, shape: 'ring', layer: 'ground', width: 3 });
          for (let i = 0; i < 8; i++) {
            const angle = random.range(0, TAU);
            this.add({ x: footX, y: footY, z: 1, vx: Math.cos(angle) * random.range(0.6, 1.4), vy: Math.sin(angle) * 0.6, vz: random.range(1.5, 3), grav: 0.22, bounce: 0.3, life: random.int(20, 30), size: random.range(1.5, 2.5), stops: PALETTES.rock, shape: 'px', add: false });
          }
          this.dustAt(footX, footY, 8, 1.4);
          if (connected && this.marks) {
            this.marks.crater(footX, footY, 6);
            for (let k = 0; k < 4; k++) this.marks.crack(footX, footY, random.range(6, 10), random.range(0, TAU));
          }
          this.shake(10);
          break;
        }
        case 'pluck':
          // mổ hai nhát nhanh, rồi một quả mọng nhỏ bật ngược về phía người dùng chiêu
          this.run(5, (i) => {
            if (i !== 0 && i !== 4) return;
            this.add({ x, y, life: 8, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: ang });
            for (let k = 0; k < 3; k++) {
              const angle = ang + random.range(-0.4, 0.4);
              this.add({ x: x - Math.cos(angle) * 10, y: y - Math.sin(angle) * 10, vx: Math.cos(angle) * 3, vy: Math.sin(angle) * 3, life: 6, size: 1.6, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
            }
          });
          if (connected) this.add({ x, y, z: 4, vx: -Math.cos(ang) * 1.2, vy: -Math.sin(ang) * 0.8, vz: 2.5, grav: 0.2, bounce: 0.3, life: 30, size: 2, stops: BERRY_STOPS, shape: 'pxball', add: false });
          break;
        case 'rocksmash':
          // đấm vỡ đá: chớp trắng, vòng cam, mảnh đá văng về phía trước và bụi
          this.add({ x, y, life: 9, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 12, size: 3, size1: 18, stops: PALETTES.fight, shape: 'ring', width: 2.5, squash: 1 });
          for (let i = 0; i < 8; i++) {
            const angle = ang + random.range(-1, 1), speed = random.range(1.5, 3);
            this.add({ x, y, z: 3, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(1, 2.5), grav: 0.22, bounce: 0.3, life: random.int(18, 28), size: random.range(1.5, 2.5), stops: PALETTES.rock, shape: 'px', add: false });
          }
          if (connected) this.dustAt(x, (hy + 22) / SPRITE_SCALE, 4, 1);
          break;
        case 'bind':
          // thân dài quấn chặt mục tiêu: ba vòng quấn phía trước người siết dần rồi buông
          this.visual('top', BIND_LIFE, (ctx, age) => {
            const squeeze = 1 - Math.min(1, age / 8) * 0.25, alpha = age < BIND_LIFE - 6 ? 1 : (BIND_LIFE - age) / 6;
            ctx.save();
            for (let k = 0; k < 3; k++) {
              const ringY = y - 6 + k * 6;
              ctx.lineWidth = 2.2; ctx.strokeStyle = `rgba(170,140,90,${alpha})`;
              ctx.beginPath(); ctx.ellipse(x, ringY, 12 * squeeze, 4 * squeeze, 0, 0, Math.PI); ctx.stroke();
              ctx.lineWidth = 0.8; ctx.strokeStyle = `rgba(255,240,200,${alpha})`;
              ctx.beginPath(); ctx.ellipse(x, ringY - 0.6, 12 * squeeze, 4 * squeeze, 0, 0.3, Math.PI - 0.3); ctx.stroke();
            }
            ctx.restore();
          });
          this.add({ x, y, life: 8, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          break;
        case 'uturn':
          // lượn chữ U vòng ra sau mục tiêu rồi quay về: nét xanh sâu bọ vẽ dần theo đường cong
          this.visual('top', 16, (ctx, age) => {
            const grow = Math.min(1, (age + 1) / 8), alpha = age < 10 ? 1 : 1 - (age - 10) / 6;
            const start = ang - Math.PI / 2, end = start + Math.PI * grow;
            ctx.save(); ctx.lineCap = 'round';
            for (const [width, color] of [[4, `rgba(150,210,40,${0.7 * alpha})`], [1.4, `rgba(240,255,190,${alpha})`]]) {
              ctx.strokeStyle = color; ctx.lineWidth = width;
              ctx.beginPath(); ctx.ellipse(x, y, 16, 11, 0, start, end); ctx.stroke();
            }
            ctx.restore();
          });
          this.add({ x, y, life: 9, size: 8, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          break;
        case 'gyroball': {
          // bánh răng thép xoay tít ép vào mục tiêu, tia lửa bắn ra từ chỗ cọ xát
          this.visual('top', GYRO_BALL_LIFE, (ctx, age) => {
            const alpha = age < GYRO_BALL_LIFE - 5 ? 1 : (GYRO_BALL_LIFE - age) / 5;
            drawGear(ctx, x, y, GEAR_RADIUS, age * 0.5, alpha);
          });
          this.run(GYRO_BALL_LIFE, (i) => {
            if (i % 2) return;
            const angle = random.range(0, TAU);
            this.add({ x: x + Math.cos(angle) * GEAR_RADIUS, y: y + Math.sin(angle) * GEAR_RADIUS, vx: -Math.sin(angle) * 2.5, vy: Math.cos(angle) * 2.5, drag: 0.1, life: random.int(6, 10), size: 1.4, stops: PALETTES.spark, shape: 'streak', stretch: 2, glow: 1.5 });
          });
          break;
        }
        case 'furyattack':
          // sừng đâm liên tiếp ba nhát vào những chỗ khác nhau trên mục tiêu
          this.run(9, (i) => {
            if (i % 3) return;
            const hitX = x + random.range(-6, 6), hitY = y + random.range(-6, 6);
            this.add({ x: hitX, y: hitY, life: 7, size: 6, size1: 1, stops: PALETTES.white, shape: 'star', rot: ang });
            this.add({ x: hitX - Math.cos(ang) * 10, y: hitY - Math.sin(ang) * 10, vx: Math.cos(ang) * 3, vy: Math.sin(ang) * 3, life: 5, size: 2, stops: PALETTES.white, shape: 'streak', stretch: 4 });
            this.shake(2);
          });
          break;
        case 'xscissor': {
          // hai nhát chém xanh sâu bọ bắt chéo thành chữ X, nhát thứ hai trễ một chút
          for (const [tilt, delay] of [[ang + 0.8, 0], [ang - 0.8, 3]]) {
            const x0 = x - Math.cos(tilt) * 16, y0 = y - Math.sin(tilt) * 16;
            this.visual('top', 14 + delay, (ctx, age) => {
              const local = age - delay;
              if (local < 0) return;
              const grow = Math.min(1, (local + 1) / 3), alpha = local < 5 ? 1 : 1 - (local - 5) / 9;
              const x1 = x0 + Math.cos(tilt) * 32 * grow, y1 = y0 + Math.sin(tilt) * 32 * grow;
              ctx.save(); ctx.lineCap = 'round';
              for (const [width, color] of [[5, `rgba(150,210,40,${0.6 * alpha})`], [1.6, `rgba(240,255,200,${alpha})`]]) {
                ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
              }
              ctx.restore();
            });
          }
          this.add({ x, y, life: 10, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: ang });
          this.add({ x, y, life: 14, size: 3, size1: 20, stops: PALETTES.bug, shape: 'ring', width: 2, squash: 1 });
          if (connected && this.marks) for (const tilt of [ang + 0.8, ang - 0.8]) this.marks.claw(x, (hy + 22) / SPRITE_SCALE, tilt, 14);
          break;
        }
        case 'nuzzle':
          // cọ má mang điện: đốm vàng lập loè sát mục tiêu, tia điện nhỏ toả ra, ánh hồng của má
          this.run(12, (i) => {
            if (i % 3) return;
            const sparkX = x + random.range(-6, 6), sparkY = y + random.range(-5, 5);
            this.add({ x: sparkX, y: sparkY, life: 8, size: 3, size1: 0.5, stops: PALETTES.elec, shape: 'glow' });
            this.fork(sparkX, sparkY, random.range(0, TAU), random.range(6, 10), 3, { life: 4 });
          });
          this.add({ x, y, life: 12, size: 2, size1: 8, stops: typeRamp([255, 120, 140]), shape: 'glow' });
          this.light(x, y, 22, [255, 230, 90], 0.5, 10);
          break;
        case 'kiss':
          for (let i = 0; i < 5; i++) this.add({ x: x + random.range(-6, 6), y: y + random.range(-6, 6), vy: -random.range(0.3, 0.8), life: random.int(16, 26), size: random.range(2, 3.5), size1: 0, stops: PALETTES.fairy, shape: 'star', rot: random.range(0, 3), glow: 1.5 });
          this.add({ x, y, life: 12, size: 3, size1: 12, stops: PALETTES.fairy, shape: 'glow' });
          if (connected) this.drainMotes({ x: hx, y: hy }, f, PALETTES.fairy);
          break;
        case 'brawl':
          // đám bụi ẩu đả với ngôi sao và nắm đấm bật ra
          this.run(16, (i) => {
            this.add({ x: x + random.range(-10, 10), y: y + random.range(-8, 8), vx: random.range(-0.4, 0.4), vy: random.range(-0.4, 0.2), life: random.int(14, 22), size: 4, size1: 8, stops: PALETTES.dust, shape: 'pxpuff', add: false });
            if (i % 3 === 0) this.add({ x: x + random.range(-12, 12), y: y + random.range(-10, 6), life: 10, size: 4, size1: 0, stops: PALETTES.fairy, shape: 'star', rot: random.range(0, 3) });
          });
          break;
        default: // tackle (húc)
          this.add({ x, y, life: 9, size: 8, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x, y, life: 12, size: 3, size1: 18, stops: PALETTES.white, shape: 'ring', width: 2.5, squash: 1 });
          if (mv.id === 'slam') this.dustAt(x, (hy + 22) / SPRITE_SCALE, 5, 1.2);
      }
    },

    // vệt và bóng mờ khi Pokémon lao tới
    dashTick(f, mv, dt) {
      f.ghostT = (f.ghostT || 0) - dt;
      if (f.ghostT <= 0) { f.ghostT = 0.035; this.ghosts.push({ species: f.mon.species, mon: f.mon, x: f.x, y: f.y, flip: Math.cos(f.facing) > 0, t: 0.25, max: 0.25 }); }
      f.dashAcc = (f.dashAcc || 0) + dt * TICKS_PER_SECOND;
      const look = DASH_LOOK[mv.id] || 'quick';
      while (f.dashAcc >= 1) {
        f.dashAcc--;
        const c = getBodyCenter(f), p = getFeetPoint(f), back = Math.atan2(-f.dash.vy, -f.dash.vx), tick = this.tick;
        const a = back + random.range(-0.3, 0.3);
        this.add({ x: c.x + random.range(-6, 6), y: c.y + random.range(-6, 6), vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, drag: 0.1, life: random.int(6, 10), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
        if (look === 'heavy') this.dustAt(p.x, p.y, 1, 1.2);
        else if (tick % 3 === 0) this.dustAt(p.x, p.y, 1, 0.8);
        if (look === 'spark') {
          const s = random.range(0, TAU); this.add({ x: c.x, y: c.y, vx: Math.cos(s) * 2.5, vy: Math.sin(s) * 2.5, drag: 0.15, life: random.int(5, 9), size: 1.4, stops: PALETTES.elec, shape: 'streak', stretch: 2, glow: 2 });
          if (tick % 3 === 0) this.fork(c.x, c.y, random.range(0, TAU), random.range(8, 14), 4, { life: 4 });
          this.light(c.x, c.y, 30, [255, 230, 90], 0.6);
        } else if (look === 'flame') {
          const s = tick * 0.6;
          for (const o of [0, Math.PI]) this.add({ x: c.x + Math.cos(s + o) * 12, y: c.y + Math.sin(s + o) * 8, vx: Math.cos(a), vy: Math.sin(a) - 0.3, life: random.int(10, 16), size: 2, size1: 5, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
          this.light(c.x, c.y, 34, [255, 140, 40], 0.6);
        } else if (look === 'water') {
          for (let i = 0; i < 2; i++) this.add({ x: p.x + random.range(-6, 6), y: p.y, z: 2, vx: Math.cos(a) * random.range(0.5, 1.5), vy: Math.sin(a) * random.range(0.5, 1.5), vz: random.range(1, 2.5), grav: 0.18, life: random.int(14, 24), size: random.range(1, 2), stops: PALETTES.water, shape: 'px', glow: 1.5 });
          this.add({ x: c.x, y: c.y + 6, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6, life: 12, size: 3, size1: 6, stops: PALETTES.foam, shape: 'pxball', add: false });
        } else if (look === 'dragon' || look === 'dragonrush') {
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(a), vy: Math.sin(a) - 0.2, life: random.int(12, 18), size: 2.5, size1: 6, stops: PALETTES.dragon, shape: 'pxpuff', add: false });
          this.light(c.x, c.y, 30, [150, 100, 255], 0.5);
        } else if (look === 'shade') {
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vy: -0.3, life: random.int(14, 22), size: 3, size1: 7, stops: PALETTES.ghost, shape: 'pxpuff', add: false });
        } else if (look === 'quickattack') {
          // vệt tốc độ trắng dài phía sau và ánh trắng quanh thân
          for (let i = 0; i < 2; i++) this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(back) * 4, vy: Math.sin(back) * 4, drag: 0.1, life: random.int(6, 9), size: 1.6, stops: PALETTES.white, shape: 'streak', stretch: 6 });
          this.light(c.x, c.y, 26, [255, 255, 255], 0.4);
        } else if (look === 'combat') {
          // khí thế giao đấu: vệt cam và bụi dày
          this.add({ x: c.x + random.range(-6, 6), y: c.y + random.range(-6, 6), vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, drag: 0.1, life: random.int(6, 10), size: 1.8, stops: PALETTES.fight, shape: 'streak', stretch: 2.5, glow: 1 });
          this.dustAt(p.x, p.y, 1, 1.1);
        } else if (look === 'thrash') {
          // xông bừa: bụi tung mù mịt, thỉnh thoảng loé sao
          this.dustAt(p.x, p.y, 2, 1.3);
          if (tick % 6 === 0) this.add({ x: c.x + random.range(-10, 10), y: c.y + random.range(-10, 4), life: 10, size: 4, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
        } else if (look === 'sucker') {
          // lẩn trong bóng tối mà lao tới
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6 - 0.2, life: random.int(12, 18), size: 3, size1: 7, stops: PALETTES.dark, shape: 'pxpuff', add: false });
        } else if (look === 'aerial') {
          // lướt gió: vệt gió xanh nhạt và chấm sáng
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(back) * 3.5, vy: Math.sin(back) * 3.5, drag: 0.1, life: random.int(7, 11), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 4 });
          if (tick % 4 === 0) this.add({ x: c.x + random.range(-10, 10), y: c.y + random.range(-10, 10), life: 10, size: 2.5, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
        } else if (look === 'takedown') {
          // lao cắm đầu: bụi dày dưới chân
          this.dustAt(p.x, p.y, 2, 1.2);
        } else if (look === 'doubleedge') {
          // liều mạng: bụi dày và quầng cam trắng bám quanh thân
          this.dustAt(p.x, p.y, 1, 1.3);
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, drag: 0.1, life: random.int(6, 10), size: 1.8, stops: PALETTES.hyper, shape: 'streak', stretch: 3, glow: 1.5 });
          this.light(c.x, c.y, 30, [255, 200, 120], 0.45);
        } else if (look === 'hammerarm') {
          // vung tay lấy đà: vệt cam phía sau
          this.add({ x: c.x + random.range(-6, 6), y: c.y + random.range(-6, 6), vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, drag: 0.1, life: random.int(6, 10), size: 1.8, stops: PALETTES.fight, shape: 'streak', stretch: 2.5, glow: 1 });
        } else if (look === 'flareblitz') {
          // lửa trùm kín người lao tới, tàn lửa bay theo
          for (let i = 0; i < 2; i++) this.add({ x: c.x + random.range(-10, 10), y: c.y + random.range(-10, 8), vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2 - 0.4, life: random.int(10, 16), size: 3, size1: 8, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.35 });
          if (tick % 2 === 0) this.add({ x: c.x, y: c.y, vx: random.range(-1, 1), vy: random.range(-1, 0.5), vz: random.range(0.5, 1.5), grav: 0.08, life: random.int(14, 24), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
          this.light(c.x, c.y, 40, [255, 130, 40], 0.7);
        } else if (look === 'superpower') {
          // dồn hết sức: khí đỏ cam bốc quanh thân, bụi dày dưới chân
          this.add({ x: c.x + random.range(-10, 10), y: c.y + random.range(-8, 10), vy: -random.range(0.5, 1.2), life: random.int(10, 16), size: 2.5, size1: 0.5, stops: PALETTES.fight, shape: 'glow' });
          this.dustAt(p.x, p.y, 1, 1.2);
          this.light(c.x, c.y, 34, [255, 110, 60], 0.5);
        } else if (look === 'shadowsneak') {
          // cái bóng trườn trên sàn đi trước
          this.add({ x: p.x + random.range(-6, 6), y: p.y + random.range(-2, 2), life: random.int(14, 22), size: 4, size1: 7, stops: PALETTES.ghost, shape: 'pxpuff', add: false, layer: 'ground' });
        } else if (look === 'gigaimpact') {
          // năng lượng tím và cam cuộn quanh thân, bụi dày dưới chân
          for (let k = 0; k < 2; k++) {
            const angle = tick * 0.7 + k * Math.PI;
            this.add({ x: c.x + Math.cos(angle) * 10, y: c.y + Math.sin(angle) * 7, vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2, life: random.int(8, 12), size: 2.5, size1: 0.5, stops: k ? PALETTES.dragon : PALETTES.hyper, shape: 'glow' });
          }
          this.dustAt(p.x, p.y, 1, 1.3);
          this.light(c.x, c.y, 30, [200, 120, 255], 0.4);
        } else if (look === 'lastresort' && tick % 2 === 0) {
          // tàn sáng đủ màu các hệ bay theo sau
          const colors = Object.values(TYPE_RGB), color = colors[random.int(0, colors.length - 1)];
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, drag: 0.08, life: random.int(12, 18), size: 2.5, size1: 0, stops: typeRamp(color), shape: 'star', rot: random.range(0, 3), glow: 1.5 });
        } else if (look === 'drillpeck') {
          // mỏ xoay như mũi khoan: mũi khoan bám trước thân suốt lúc lao (vẽ một lần cho mỗi cú lao), hai vệt gió xoắn quanh thân
          if (!f.dash.drillShown) {
            f.dash.drillShown = true;
            const dash = f.dash;
            this.visual('top', DRILL_LIFE, (ctx, age) => {
              if (f.dash !== dash) return;
              const body = getBodyCenter(f), heading = Math.atan2(dash.vy, dash.vx);
              drawDrill(ctx, body.x + Math.cos(heading) * 8, body.y + Math.sin(heading) * 8, heading, age, 1);
            });
          }
          for (const offset of [0, Math.PI]) {
            const spin = tick * 0.9 + offset;
            this.add({ x: c.x + Math.cos(spin) * 9, y: c.y + Math.sin(spin) * 6, vx: Math.cos(back) * 2, vy: Math.sin(back) * 2, drag: 0.1, life: random.int(6, 9), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 2.5 });
          }
        } else if (look === 'woodhammer') {
          // thân hoá gỗ lao tới: lá xanh và vụn gỗ bay ngược ra sau, bụi dưới chân
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, life: random.int(12, 18), size: 1.8, stops: tick % 2 ? PALETTES.leaf : PALETTES.wood, shape: 'shard', rot: random.range(0, TAU), vrot: 0.2, add: false });
          this.dustAt(p.x, p.y, 1, 1.1);
        } else if (look === 'bravebird') {
          // lửa xanh trắng trùm kín thân như con chim bốc cháy
          for (let i = 0; i < 2; i++) this.add({ x: c.x + random.range(-10, 10), y: c.y + random.range(-10, 8), vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2 - 0.3, life: random.int(8, 12), size: 3, size1: 0.5, stops: BRAVE_BIRD_STOPS, shape: 'glow' });
          this.light(c.x, c.y, 30, [140, 200, 255], 0.35);
        } else if (look === 'powerwhip' && tick % 2 === 0) {
          // lá xanh văng theo dây roi đang vung
          this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 8), vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, drag: 0.05, life: random.int(14, 20), size: 2, stops: PALETTES.leaf, shape: 'shard', rot: random.range(0, TAU), vrot: 0.25, add: false });
        } else if (look === 'heavy' && tick % 2 === 0) {
          this.add({ x: c.x + random.range(-6, 6), y: c.y + random.range(-6, 6), vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, drag: 0.1, life: random.int(6, 10), size: 1.6, stops: typeRamp(getTypeRgb(mv.type)), shape: 'streak', stretch: 2.5, glow: 1 });
        }
      }
    },
    dashHit(f, target, mv) {
      const c = getBodyCenter(target), p = getFeetPoint(target), look = DASH_LOOK[mv.id] || 'quick';
      this.add({ x: c.x, y: c.y, life: 9, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
      this.add({ x: p.x, y: p.y, life: 18, size: 4, size1: look === 'heavy' ? 40 : 26, stops: PALETTES.white, shape: 'ring', layer: 'ground', width: 2.5 });
      if (look === 'heavy') { this.dustAt(p.x, p.y, 8, 1.3); this.shake(8); }
      if (look === 'spark') for (let i = 0; i < 4; i++) this.fork(c.x, c.y, random.range(0, TAU), random.range(12, 20), 5);
      const forward = Math.atan2(target.y - f.y, target.x - f.x);
      if (look === 'quickattack') {
        // chớp trắng và vệt tốc độ bắn tiếp về phía trước
        for (let i = 0; i < 8; i++) { const angle = forward + random.range(-0.5, 0.5), speed = random.range(2.5, 5); this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(6, 10), size: 1.6, stops: PALETTES.white, shape: 'streak', stretch: 3 }); }
        this.light(c.x, c.y, 26, [255, 255, 255], 0.55, 6);
      } else if (look === 'combat') {
        // loạt đấm đá dồn dập quanh mục tiêu
        this.run(18, (i) => {
          if (i % 2 !== 0) return;
          const hitX = c.x + random.range(-10, 10), hitY = c.y + random.range(-10, 8);
          this.add({ x: hitX, y: hitY, life: 8, size: 7, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x: hitX, y: hitY, life: 10, size: 2, size1: 12, stops: PALETTES.fight, shape: 'ring', width: 2, squash: 1 });
          this.light(hitX, hitY, 24, [255, 140, 60], 0.7, 4);
          if (i % 4 === 0) this.shake(4);
        });
      } else if (look === 'thrash') {
        // đám bụi ẩu đả lớn, sao loé và sóng chấn động
        this.run(20, (i) => {
          this.add({ x: c.x + random.range(-14, 14), y: c.y + random.range(-10, 10), vx: random.range(-0.5, 0.5), vy: random.range(-0.5, 0.2), life: random.int(14, 24), size: 5, size1: 10, stops: PALETTES.dust, shape: 'pxpuff', add: false });
          if (i % 4 === 0) this.add({ x: c.x + random.range(-14, 14), y: c.y + random.range(-12, 6), life: 10, size: 6, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
        });
        this.add({ x: p.x, y: p.y, life: 20, size: 6, size1: 44, stops: PALETTES.dust, shape: 'ring', layer: 'ground', width: 3, add: false });
        this.shake(10);
      } else if (look === 'sucker') {
        // bóng tối hút vào mục tiêu rồi bung ra
        this.run(10, (i) => {
          if (i < 6) for (let k = 0; k < 3; k++) { const angle = random.range(0, TAU); this.add({ x: c.x + Math.cos(angle) * 20, y: c.y + Math.sin(angle) * 20, vx: -Math.cos(angle) * 2.6, vy: -Math.sin(angle) * 2.6, life: 7, size: 1.6, stops: PALETTES.dark, shape: 'streak', stretch: 2.5, add: false }); }
          if (i === 6) {
            this.add({ x: c.x, y: c.y, life: 10, size: 9, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
            this.add({ x: c.x, y: c.y, life: 14, size: 3, size1: 22, stops: PALETTES.dark, shape: 'ring', width: 3, squash: 1, add: false });
          }
        });
      } else if (look === 'aerial') {
        // hai nhát chém gió bắt chéo hình chữ X
        this.visual('top', 12, (ctx, age) => {
          const grow = Math.min(1, (age + 1) / 3), alpha = age < 5 ? 1 : 1 - (age - 5) / 7;
          ctx.save(); ctx.lineCap = 'round';
          for (const tilt of [forward + 0.8, forward - 0.8]) {
            const x0 = c.x - Math.cos(tilt) * 14, y0 = c.y - Math.sin(tilt) * 14, x1 = x0 + Math.cos(tilt) * 28 * grow, y1 = y0 + Math.sin(tilt) * 28 * grow;
            for (const [width, color] of [[4, `rgba(160,220,255,${0.6 * alpha})`], [1.3, `rgba(255,255,255,${alpha})`]]) {
              ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
            }
          }
          ctx.restore();
        });
        this.add({ x: c.x, y: c.y, life: 14, size: 3, size1: 22, stops: PALETTES.wind, shape: 'ring', width: 2, squash: 1 });
      } else if (look === 'takedown') {
        // va sầm: vạch va chạm toả rộng, bụi tung mù
        for (let i = 0; i < 10; i++) {
          const angle = random.range(0, TAU), speed = random.range(2.5, 5);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, drag: 0.15, life: random.int(6, 10), size: 1.6, stops: PALETTES.white, shape: 'streak', stretch: 3 });
        }
        this.dustAt(p.x, p.y, 8, 1.3);
        this.shake(8);
      } else if (look === 'doubleedge') {
        // va chạm liều mạng: chớp lớn, hai vòng sóng, tia lửa giật ngược về người ra chiêu
        this.add({ x: c.x, y: c.y, life: 12, size: 13, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.add({ x: c.x, y: c.y, life: 14, size: 4, size1: 30, stops: PALETTES.hyper, shape: 'ring', width: 3, squash: 1 });
        this.dustAt(p.x, p.y, 10, 1.5);
        const self = getBodyCenter(f);
        for (let i = 0; i < 8; i++) {
          const angle = forward + Math.PI + random.range(-0.8, 0.8), speed = random.range(1.5, 3.5);
          this.add({ x: self.x, y: self.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(8, 14), size: 1.6, stops: PALETTES.spark, shape: 'streak', stretch: 2.5, glow: 1.5 });
        }
        this.light(c.x, c.y, 44, [255, 200, 120], 0.8, 8);
        this.shake(12);
      } else if (look === 'hammerarm') {
        // nắm đấm nện thẳng từ trên xuống: ánh cam rơi xuống, sàn lõm và nứt
        this.run(6, (i) => {
          this.add({ x: c.x, y: c.y - 20 + i * 4, life: 4, size: 6, size1: 4, stops: PALETTES.fight, shape: 'glow' });
          if (i !== 5) return;
          this.add({ x: c.x, y: c.y, life: 10, size: 10, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
          this.add({ x: p.x, y: p.y, life: 18, size: 4, size1: 34, stops: PALETTES.dust, shape: 'ring', layer: 'ground', width: 3, add: false });
          this.dustAt(p.x, p.y, 6, 1.2);
          if (this.marks) {
            this.marks.crater(p.x, p.y, 5);
            for (let k = 0; k < 4; k++) this.marks.crack(p.x, p.y, random.range(6, 10), random.range(0, TAU));
          }
          this.shake(10);
        });
      } else if (look === 'flareblitz') {
        // nổ lửa lớn khi va vào, để lại vết cháy
        this.hitAt('fire', c.x, c.y, 2, forward);
        this.blast(p.x, p.y, 14, [255, 140, 40], 1.3);
        if (this.marks) this.marks.scorch(p.x, p.y, 7);
        this.shake(12);
      } else if (look === 'superpower') {
        // va chạm dồn toàn lực: chớp lớn, vòng cam rộng, bụi và sàn lõm
        this.add({ x: c.x, y: c.y, life: 16, size: 4, size1: 36, stops: PALETTES.fight, shape: 'ring', width: 3, squash: 1 });
        this.dustAt(p.x, p.y, 10, 1.5);
        if (this.marks) this.marks.crater(p.x, p.y, 6);
        this.light(c.x, c.y, 34, [255, 110, 60], 0.5, 8);
        this.shake(12);
      } else if (look === 'shadowsneak') {
        // bóng tối trồi lên từ sàn ngay dưới mục tiêu
        for (let i = 0; i < 10; i++) this.add({ x: p.x + random.range(-8, 8), y: p.y + random.range(-3, 3), vy: -random.range(0.6, 1.6), drag: 0.04, life: random.int(16, 26), size: 3, size1: 7, stops: PALETTES.ghost, shape: 'pxpuff', add: false });
        this.add({ x: c.x, y: c.y, life: 14, size: 4, size1: 22, stops: PALETTES.ghost, shape: 'ring', width: 2.5, squash: 1 });
        this.light(c.x, c.y, 28, [150, 100, 255], 0.5, 8);
      } else if (look === 'gigaimpact') {
        // va chạm cực mạnh: hai vòng tím cam lan rộng, tia văng tứ phía, sàn nứt lõm
        this.add({ x: c.x, y: c.y, life: 16, size: 4, size1: 40, stops: PALETTES.dragon, shape: 'ring', width: 3, squash: 1 });
        this.add({ x: c.x, y: c.y, life: 20, size: 4, size1: 54, stops: PALETTES.hyper, shape: 'ring', width: 2, squash: 1 });
        for (let i = 0; i < 10; i++) {
          const angle = random.range(0, TAU), speed = random.range(2.5, 5);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, drag: 0.1, life: random.int(8, 14), size: 2, stops: PALETTES.hyper, shape: 'streak', stretch: 3, glow: 1 });
        }
        this.dustAt(p.x, p.y, 10, 1.6);
        if (this.marks) {
          this.marks.crater(p.x, p.y, 7);
          for (let k = 0; k < 5; k++) this.marks.crack(p.x, p.y, random.range(8, 12), random.range(0, TAU));
        }
        this.light(c.x, c.y, 36, [200, 120, 255], 0.5, 10);
        this.shake(14);
      } else if (look === 'fakeout') {
        // vỗ tay đánh úp: hai đốm trắng khép vào trước mặt mục tiêu, loé sáng, vạch giật mình trên đầu
        this.run(5, (i) => {
          if (i < 4) {
            for (const side of [-1, 1]) {
              const distance = 14 - i * 3.5;
              this.add({ x: c.x - Math.sin(forward) * side * distance, y: c.y + Math.cos(forward) * side * distance, life: 4, size: 3, size1: 1, stops: PALETTES.white, shape: 'glow' });
            }
            return;
          }
          this.add({ x: c.x, y: c.y, life: 12, size: 3, size1: 18, stops: PALETTES.white, shape: 'ring', width: 2.5, squash: 1 });
          for (const tilt of [-0.7, 0, 0.7]) {
            const angle = -Math.PI / 2 + tilt;
            this.add({ x: c.x + Math.cos(angle) * 12, y: c.y - 8 + Math.sin(angle) * 6, vx: Math.cos(angle) * 1.2, vy: Math.sin(angle) * 1.2, drag: 0.15, life: 12, size: 1.4, stops: PALETTES.white, shape: 'streak', stretch: 2.5 });
          }
          this.shake(4);
        });
      } else if (look === 'lastresort') {
        // dồn mọi chiêu vào một cú: vòng vàng và sao đủ màu các hệ toả ra
        const colors = Object.values(TYPE_RGB);
        for (let i = 0; i < 14; i++) {
          const angle = (i / 14) * TAU, speed = random.range(2, 3.5);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, drag: 0.08, life: random.int(14, 22), size: random.range(2, 3), size1: 0, stops: typeRamp(colors[i % colors.length]), shape: 'star', rot: angle, glow: 1.5 });
        }
        this.add({ x: c.x, y: c.y, life: 16, size: 4, size1: 34, stops: PALETTES.star, shape: 'ring', width: 3, squash: 1 });
        this.light(c.x, c.y, 34, [255, 240, 180], 0.5, 8);
        this.shake(10);
      } else if (look === 'drillpeck') {
        // mũi khoan xoáy đâm vào mục tiêu: vòng gió và vụn gió văng ra phía trước
        this.add({ x: c.x, y: c.y, life: 12, size: 3, size1: 18, stops: PALETTES.wind, shape: 'ring', width: 2, squash: 1 });
        for (let i = 0; i < 8; i++) {
          const angle = forward + random.range(-1.2, 1.2), speed = random.range(2, 4);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(6, 10), size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 3 });
        }
        this.shake(6);
      } else if (look === 'woodhammer') {
        // búa gỗ nện xuống: vụn gỗ và lá văng tung, vòng xanh trên sàn, sàn lõm nứt
        this.add({ x: c.x, y: c.y, life: 12, size: 12, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.add({ x: p.x, y: p.y, life: 20, size: 4, size1: 40, stops: PALETTES.leaf, shape: 'ring', layer: 'ground', width: 3 });
        for (let i = 0; i < 12; i++) {
          const angle = random.range(0, TAU), speed = random.range(1.2, 3);
          this.add({ x: c.x, y: c.y, z: 3, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(1, 2.5), grav: 0.2, bounce: 0.3, life: random.int(20, 30), size: random.range(1.5, 2.5), stops: i % 3 ? PALETTES.wood : PALETTES.leaf, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), add: false });
        }
        this.dustAt(p.x, p.y, 8, 1.4);
        if (this.marks) {
          this.marks.crater(p.x, p.y, 6);
          for (let k = 0; k < 4; k++) this.marks.crack(p.x, p.y, random.range(6, 10), random.range(0, TAU));
        }
        this.shake(12);
      } else if (look === 'dragonrush') {
        // rồng lao sầm vào: vòng tím lan rộng, mảnh năng lượng rồng văng tứ phía, sàn lõm
        this.add({ x: c.x, y: c.y, life: 16, size: 4, size1: 38, stops: PALETTES.dragon, shape: 'ring', width: 3, squash: 1 });
        for (let i = 0; i < 10; i++) {
          const angle = random.range(0, TAU), speed = random.range(2, 4);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, drag: 0.08, life: random.int(12, 20), size: random.range(1.5, 2.5), stops: PALETTES.dragon, shape: 'shard', rot: angle, vrot: 0.2, glow: 1.5 });
        }
        this.dustAt(p.x, p.y, 8, 1.4);
        if (this.marks) this.marks.crater(p.x, p.y, 6);
        this.light(c.x, c.y, 34, [150, 100, 255], 0.55, 10);
        this.shake(12);
      } else if (look === 'bravebird') {
        // chim lửa xanh đâm sầm: nổ xanh trắng, lông vũ trắng bay lả tả, tia giật ngược về người ra chiêu
        this.blast(c.x, c.y, 10, [140, 200, 255], 1);
        for (let i = 0; i < 10; i++) {
          const angle = random.range(0, TAU), speed = random.range(0.8, 2);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.5, drag: 0.04, life: random.int(28, 40), size: 2, stops: PALETTES.white, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.15, 0.15), add: false, turb: 0.2 });
        }
        const self = getBodyCenter(f);
        for (let i = 0; i < 6; i++) {
          const angle = forward + Math.PI + random.range(-0.8, 0.8), speed = random.range(1.5, 3);
          this.add({ x: self.x, y: self.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.12, life: random.int(8, 12), size: 1.6, stops: BRAVE_BIRD_STOPS, shape: 'streak', stretch: 2.5 });
        }
        this.light(c.x, c.y, 44, [140, 200, 255], 0.7, 10);
        this.shake(12);
      } else if (look === 'powerwhip') {
        // dây roi xanh dày quất một vòng cung qua mục tiêu, lá văng
        const swingStart = forward - Math.PI * 0.75;
        this.visual('top', 14, (ctx, age) => {
          const grow = Math.min(1, (age + 1) / 4), alpha = age < 8 ? 1 : 1 - (age - 8) / 6;
          ctx.save(); ctx.lineCap = 'round';
          for (const [width, color] of [[5, `rgba(40,120,30,${alpha})`], [3, `rgba(110,200,60,${alpha})`], [1, `rgba(220,255,180,${alpha})`]]) {
            ctx.strokeStyle = color; ctx.lineWidth = width;
            ctx.beginPath(); ctx.arc(c.x, c.y, 16, swingStart, swingStart + Math.PI * 1.5 * grow); ctx.stroke();
          }
          ctx.restore();
        });
        for (let i = 0; i < 8; i++) {
          const angle = random.range(0, TAU), speed = random.range(1, 2.5);
          this.add({ x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 0.06, life: random.int(16, 24), size: 2, stops: PALETTES.leaf, shape: 'shard', rot: angle, vrot: 0.2, add: false });
        }
        this.shake(8);
      }
    },

    areaFx(f, mv) {
      const c = getBodyCenter(f), p = getFeetPoint(f), Rr = mv.radius / SPRITE_SCALE, rgb = getTypeRgb(mv.type);
      this.add({ x: p.x, y: p.y, life: 24, size: 6, size1: Rr, stops: typeRamp(rgb), shape: 'ring', layer: 'ground', width: 3 });
      switch (mv.id) {
        case 'fire_spin':
          this.run(36, (i) => {
            for (let k = 0; k < 4; k++) {
              const a = i * 0.35 + (k * TAU) / 4, rr = Rr * (0.35 + 0.6 * ((i + k * 9) % 36) / 36);
              this.add({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr * 0.6, vx: -Math.sin(a) * 1.5, vy: Math.cos(a) * 0.9 - 0.3, life: random.int(10, 16), size: 2, size1: 6, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
            }
            if (i % 2 === 0) this.add({ x: c.x + random.range(-Rr, Rr) * 0.7, y: c.y + random.range(-Rr, Rr) * 0.4, vz: random.range(0.5, 1.5), grav: 0.06, life: random.int(18, 28), size: 1, stops: PALETTES.ember, shape: 'px', glow: 3 });
            if (i % 8 === 0 && this.marks) this.marks.scorch(p.x + random.range(-Rr, Rr) * 0.6, p.y + random.range(-Rr, Rr) * 0.35, random.range(3, 5));
            this.light(c.x, c.y, Rr, [255, 130, 40], 0.5);
          });
          break;
        case 'surf':
          this.run(30, (i) => {
            const rr = Rr * (1 - Math.pow(1 - (i + 1) / 30, 2));
            for (let k = 0; k < 6; k++) {
              const a = random.range(0, TAU);
              this.add({ x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr * 0.6, z: 3, vx: Math.cos(a) * 0.8, vy: Math.sin(a) * 0.5, vz: random.range(1, 2.5), grav: 0.18, life: random.int(14, 24), size: random.range(1, 2.2), stops: PALETTES.water, shape: 'px', glow: 2 });
            }
            if (i % 2 === 0) { const a = random.range(0, TAU); this.add({ x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr * 0.6, life: random.int(14, 22), size: 3, size1: 7, stops: PALETTES.foam, shape: 'pxball', add: false }); }
            if (i % 6 === 0) this.add({ x: p.x, y: p.y, life: 14, size: rr * 0.9, size1: rr, stops: PALETTES.foam, shape: 'ring', layer: 'ground', width: 2 });
            if (i === 29 && this.stains) for (let k = 0; k < 4; k++) this.stains.wet(p.x + random.range(-Rr, Rr) * 0.6, p.y + random.range(-Rr, Rr) * 0.35, random.range(6, 10));
          });
          break;
        case 'earthquake': {
          // sàn nứt toác thành mạng nhện từ chân người ra chiêu, đá và bụi bật lên ở đầu các vết nứt đang lan
          this.shake(18);
          if (this.marks) this.marks.crater(p.x, p.y, 8);
          const cracks = createSpiderCracks(p.x, p.y, Rr);
          this.visual('ground', EARTHQUAKE_CRACK_LIFE, (ctx, age) => drawSpiderCracks(ctx, cracks, age));
          // nhánh con lan muộn nhất tới tick GROW * 2, nên chạy đủ để kịp in vết xuống sàn
          this.run(EARTHQUAKE_CRACK_GROW_TICKS * 2 + 1, (i) => {
            if (i % 8 === 0) this.add({ x: p.x, y: p.y, life: 20, size: 6, size1: Rr * (0.6 + i / 60), stops: PALETTES.dust, shape: 'ring', layer: 'ground', width: 3, add: false });
            if (i % 6 === 0) this.shake(10);
            for (const crack of cracks) {
              const grow = (i - crack.delay) / EARTHQUAKE_CRACK_GROW_TICKS;
              if (grow <= 0 || grow > 1 || i % 3 !== 0) continue;
              const tip = crack.points[Math.floor(grow * (crack.points.length - 1))];
              this.add({ x: tip.x, y: tip.y, z: 1, vx: random.range(-0.4, 0.4), vy: random.range(-0.2, 0.2), vz: random.range(2, 4), grav: 0.22, bounce: 0.3, life: random.int(26, 40), size: random.range(1.5, 3), stops: PALETTES.rock, shape: 'px', add: false });
              this.dustAt(tip.x, tip.y, 1, 1.2);
            }
            // vết nứt lan hết thì in hẳn xuống sàn, còn lại tới cuối trận
            if (i === EARTHQUAKE_CRACK_GROW_TICKS * 2 && this.marks) {
              for (const crack of cracks) for (const point of crack.points) this.marks.px(point.x, point.y, [26, 20, 14], 0.95);
            }
          });
          break;
        }
        case 'bulldoze':
          // sóng đất lan ra ba lớp, đá nảy lên dọc mép sóng
          this.shake(10);
          this.run(24, (i) => {
            if (i % 8 === 0) this.add({ x: p.x, y: p.y, life: 22, size: 6, size1: Rr, stops: PALETTES.dust, shape: 'ring', layer: 'ground', width: 4, add: false });
            const angle = random.range(0, TAU), radius = Rr * ((i % 8) + 1) / 8;
            const edgeX = p.x + Math.cos(angle) * radius, edgeY = p.y + Math.sin(angle) * radius * 0.6;
            this.add({ x: edgeX, y: edgeY, z: 1, vx: Math.cos(angle) * 0.5, vy: Math.sin(angle) * 0.3, vz: random.range(1.5, 3), grav: 0.22, bounce: 0.3, life: random.int(20, 32), size: random.range(1.5, 2.5), stops: PALETTES.rock, shape: 'px', add: false });
            this.dustAt(edgeX, edgeY, 1, 1.1);
          });
          break;
        case 'incinerate':
          // sóng lửa bung ra thành vòng, để lại vệt cháy sém dọc mép sóng
          this.run(16, (i) => {
            const radius = (Rr * (i + 1)) / 16;
            for (let k = 0; k < 5; k++) {
              const angle = random.range(0, TAU);
              this.add({ x: p.x + Math.cos(angle) * radius, y: p.y - 4 + Math.sin(angle) * radius * 0.6, vy: -random.range(0.3, 0.8), life: random.int(10, 16), size: 2, size1: 6, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
            }
            if (i % 4 === 3 && this.marks) {
              const angle = random.range(0, TAU);
              this.marks.scorch(p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius * 0.6, random.range(3, 5));
            }
            this.light(c.x, c.y, Rr * 0.8, [255, 130, 40], 0.4);
          });
          break;
        case 'lava_plume':
          // dung nham phun lên quanh chân, rơi xuống cháy sém sàn, khói đen bốc theo
          this.shake(6);
          this.run(24, (i) => {
            if (i % 2 === 0) {
              const angle = random.range(0, TAU), distance = random.range(0.2, 0.9) * Rr;
              const ventX = p.x + Math.cos(angle) * distance, ventY = p.y + Math.sin(angle) * distance * 0.6;
              for (let k = 0; k < 3; k++) this.add({ x: ventX, y: ventY, z: 1, vx: random.range(-0.6, 0.6), vy: random.range(-0.3, 0.3), vz: random.range(2.5, 4), grav: 0.2, life: random.int(20, 30), size: random.range(1.5, 2.5), stops: PALETTES.fire, shape: 'pxball', glow: 2 });
              this.add({ x: ventX, y: ventY - 4, vy: -0.5, life: random.int(24, 34), size: 3, size1: 8, stops: PALETTES.smoke, shape: 'pxpuff', add: false });
              if (this.marks) this.marks.scorch(ventX, ventY, random.range(3, 5));
            }
            this.light(c.x, c.y, Rr * 0.8, [255, 100, 30], 0.4);
          });
          break;
        case 'explosion':
          // nổ tung: quả cầu lửa lớn, sóng trắng trên sàn, đá văng, khói dày cuộn lên, hố cháy sém
          this.shake(22);
          this.blast(p.x, p.y, 12, [255, 170, 80], 1.4);
          this.add({ x: p.x, y: p.y, life: 26, size: 8, size1: Rr, stops: PALETTES.white, shape: 'ring', layer: 'ground', width: 4 });
          for (let i = 0; i < 16; i++) {
            const angle = random.range(0, TAU), speed = random.range(2, 4);
            this.add({ x: p.x, y: p.y, z: 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(2, 4), grav: 0.2, bounce: 0.3, life: random.int(24, 36), size: random.range(1.5, 3), stops: PALETTES.rock, shape: 'px', add: false });
          }
          this.run(20, (i) => {
            if (i % 2 !== 0) return;
            for (let k = 0; k < 3; k++) {
              const angle = random.range(0, TAU), distance = random.range(0, Rr * 0.5);
              this.add({ x: c.x + Math.cos(angle) * distance, y: c.y + Math.sin(angle) * distance * 0.6, vx: Math.cos(angle) * 0.6, vy: -random.range(0.3, 0.9), life: random.int(30, 45), size: 5, size1: 12, stops: PALETTES.smoke, shape: 'pxpuff', add: false });
            }
          });
          if (this.marks) { this.marks.crater(p.x, p.y, 10); this.marks.scorch(p.x, p.y, 14); }
          break;
        case 'discharge':
          // sét phóng ra mọi hướng từ thân người ra chiêu, lấp loé suốt chiêu
          this.run(30, (i) => {
            if (i % 3 === 0) {
              for (let k = 0; k < 4; k++) {
                const angle = random.range(0, TAU), length = Rr * random.range(0.6, 1);
                const endX = c.x + Math.cos(angle) * length, endY = c.y + Math.sin(angle) * length * 0.6;
                this.bolt(createJaggedPath(c.x, c.y, endX, endY, 8, 5), 4, 1.6, [255, 240, 140]);
                this.add({ x: endX, y: endY, life: 8, size: 5, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
              }
            }
            if (i % 10 === 0) this.add({ x: p.x, y: p.y, life: 16, size: 6, size1: Rr, stops: PALETTES.elec, shape: 'ring', layer: 'ground', width: 2 });
            this.light(c.x, c.y, Rr * random.range(0.6, 0.9), [255, 230, 90], 0.5);
          });
          break;
        case 'hurricane': case 'twister': {
          // lốc xoáy hình phễu quay vòng quanh chỗ người ra chiêu đứng (Hurricane: gió trắng, Twister: tím)
          const tornadoColor = mv.id === 'twister' ? TWISTER_COLOR : HURRICANE_COLOR;
          const tornadoBase = (k, age) => {
            const angle = (k * TAU) / TORNADO_COUNT + age * TORNADO_ORBIT_SPEED, orbit = Rr * 0.55;
            return { x: p.x + Math.cos(angle) * orbit, y: p.y + Math.sin(angle) * orbit * 0.6 };
          };
          for (let k = 0; k < TORNADO_COUNT; k++) {
            this.visual('top', TORNADO_LIFE, (ctx, age) => {
              const base = tornadoBase(k, age);
              drawTornado(ctx, base.x, base.y, age, tornadoColor);
            });
          }
          this.run(TORNADO_LIFE, (i) => {
            if (i % 3 === 0) {
              for (let k = 0; k < TORNADO_COUNT; k++) {
                const base = tornadoBase(k, i);
                this.dustAt(base.x, base.y, 1, 1);
              }
            }
            const pal = mv.id === 'twister' ? PALETTES.dragon : PALETTES.wind;
            for (let k = 0; k < 3; k++) {
              const a = i * 0.5 + (k * TAU) / 3, rr = Rr * (0.25 + 0.7 * (((i * 7 + k * 13) % 40) / 40));
              this.add({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr * 0.6, vx: -Math.sin(a) * 3, vy: Math.cos(a) * 1.8 - 0.4, life: random.int(8, 12), size: 1.6, stops: pal, shape: 'streak', stretch: 3, glow: mv.id === 'twister' ? 1.5 : 0 });
            }
            if (i % 4 === 0 && mv.id === 'hurricane') this.add({ x: c.x + random.range(-Rr, Rr) * 0.6, y: c.y + random.range(-Rr, Rr) * 0.4, vx: random.range(-2, 2), vy: random.range(-2, 1), drag: 0.05, life: random.int(20, 30), size: 2, stops: PALETTES.white, shape: 'shard', rot: random.range(0, TAU), vrot: 0.3, add: false });
            this.light(c.x, c.y, Rr * 0.8, mv.id === 'twister' ? [150, 100, 255] : [200, 240, 255], 0.3);
          });
          break;
        }
        case 'hyper_voice': case 'disarming_voice': {
          // vòng sóng âm nối nhau lan ra từ người hét (Disarming Voice: hồng, trái tim bay toả ra)
          const fairy = mv.id === 'disarming_voice', stops = fairy ? PALETTES.fairy : PALETTES.white;
          this.run(VOICE_WAVES * VOICE_WAVE_GAP, (i) => {
            if (i % VOICE_WAVE_GAP) return;
            this.add({ x: c.x, y: c.y, life: 18, size: 6, size1: Rr, stops, shape: 'ring', width: 2.5, squash: 1 });
            if (!fairy) this.shake(3);
          });
          if (fairy) {
            const hearts = Array.from({ length: 8 }, (_, k) => ({ angle: (k * TAU) / 8 + random.range(-0.2, 0.2), size: random.range(1.6, 2.4) }));
            this.visual('top', VOICE_HEART_LIFE, (ctx, age) => {
              const k = age / VOICE_HEART_LIFE, reach = Rr * 0.9 * Math.sqrt(k);
              ctx.globalAlpha = 1 - k * k;
              for (const heart of hearts) drawHeart(ctx, c.x + Math.cos(heart.angle) * reach, c.y + Math.sin(heart.angle) * reach * 0.6, heart.size, '#ff6fa8');
              ctx.globalAlpha = 1;
            });
          }
          this.light(c.x, c.y, Rr * 0.8, fairy ? [255, 170, 220] : [255, 255, 255], 0.35, 16);
          break;
        }
        case 'petal_dance':
          this.run(36, (i) => {
            for (let k = 0; k < 2; k++) {
              const a = i * 0.4 + k * Math.PI, rr = Rr * (0.2 + 0.75 * (i / 36));
              this.add({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr * 0.6, vx: -Math.sin(a) * 1.5, vy: Math.cos(a) * 0.9 - 0.2, drag: 0.04, life: random.int(18, 26), size: random.range(1.8, 2.6), shape: 'rose', petal: random.chance(0.5) ? [255, 130, 180] : [255, 200, 220], rot: random.range(0, TAU), vrot: 0.15, add: false });
            }
            if (i % 3 === 0) this.add({ x: c.x + random.range(-Rr, Rr) * 0.6, y: c.y + random.range(-Rr, Rr) * 0.4, vx: random.range(-1, 1), vy: random.range(-1, 0.5), life: 20, size: 2, stops: PALETTES.leaf, shape: 'shard', rot: random.range(0, TAU), vrot: 0.3, add: false });
          });
          break;
        case 'powder_snow': case 'blizzard': {
          const big = mv.id === 'blizzard' ? 1.4 : 1;
          this.run(30, (i) => {
            for (let k = 0; k < 3 * big; k++) { const a = random.range(0, TAU), v = random.range(1.5, 3.5) * big; this.add({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, drag: 0.04, life: random.int(18, 28), size: random.range(1.5, 3), stops: PALETTES.ice, shape: 'shard', rot: a, vrot: random.range(-0.3, 0.3), glow: 0.8 }); }
            if (i % 2 === 0) this.add({ x: c.x + random.range(-Rr, Rr) * 0.7, y: c.y + random.range(-Rr, Rr) * 0.4, vx: random.range(-1, 1), life: random.int(30, 50), size: 6, size1: 14 * big, stops: PALETTES.mist, shape: 'fog' });
            if (i % 3 === 0) this.add({ x: c.x + random.range(-Rr, Rr) * 0.7, y: c.y + random.range(-Rr, Rr) * 0.4, life: random.int(10, 20), size: 2.5, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
            if (i % 10 === 9 && this.stains) this.stains.frost(p.x + random.range(-Rr, Rr) * 0.6, p.y + random.range(-Rr, Rr) * 0.35, random.range(5, 9));
            this.light(c.x, c.y, Rr * 0.8, [160, 230, 255], 0.35);
          });
          break;
        }
        case 'dazzling_gleam':
          this.run(20, (i) => {
            if (i % 5 === 0) this.add({ x: c.x, y: c.y, life: 18, size: 6, size1: Rr, stops: PALETTES.fairy, shape: 'ring', width: 2.5, squash: 1 });
            for (let k = 0; k < 3; k++) { const a = random.range(0, TAU), v = random.range(1.5, 3.5); this.add({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, drag: 0.06, life: random.int(14, 22), size: random.range(2, 3.5), size1: 0, stops: PALETTES.fairy, shape: 'star', rot: a, glow: 1.5 }); }
            this.light(c.x, c.y, Rr, [255, 200, 235], 0.6);
          });
          break;
        default:
          this.hitAt(HIT_KIND[mv.type] || 'spark', c.x, c.y, 1.6);
      }
    },

    buffFx(f, mv) {
      const c = getBodyCenter(f), p = getFeetPoint(f), rgb = STAT_RGB[Object.keys(mv.boosts)[0]] || [127, 220, 127], st = typeRamp(rgb);
      this.add({ x: p.x, y: p.y, life: 22, size: 6, size1: 26, stops: st, shape: 'ring', layer: 'ground', width: 2.5 });
      this.run(18, (i) => {
        if (i % 2 === 0) this.add({ x: c.x + random.range(-14, 14), y: p.y - random.range(0, 6), vy: -random.range(1.6, 2.8), drag: 0.02, life: random.int(12, 18), size: 1.8, stops: st, shape: 'streak', stretch: 3, glow: 1.5 });
      });
      if (mv.id === 'harden') {
        this.add({ x: c.x, y: c.y, life: 16, size: 18, size1: 20, stops: PALETTES.aura, shape: 'ring', width: 2, squash: 1 });
        for (let i = 0; i < 6; i++) this.add({ x: c.x + random.range(-12, 12), y: c.y + random.range(-12, 12), life: random.int(10, 18), size: 3, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
      } else if (mv.id === 'bulk_up') {
        this.run(20, () => this.add({ x: c.x + random.range(-14, 14), y: p.y, vy: -random.range(0.8, 1.4), life: random.int(12, 18), size: 2.5, size1: 5, stops: PALETTES.fight, shape: 'pxpuff', add: false, turb: 0.3 }));
      } else if (mv.id === 'agility') {
        this.run(16, () => { const y = c.y + random.range(-14, 14); this.add({ x: c.x + 20, y, vx: -4, life: 8, size: 1.4, stops: PALETTES.wind, shape: 'streak', stretch: 3 }); });
      } else if (mv.id === 'swords_dance') {
        this.run(24, (i) => {
          if (i % 2) return;
          const a = i * 0.55;
          this.add({ x: c.x + Math.cos(a) * 16, y: c.y + Math.sin(a) * 10, life: 8, size: 6, size1: 7, stops: PALETTES.aura, shape: 'crescent', rot: a + Math.PI / 2 });
        });
        this.add({ x: c.x, y: c.y - 10, life: 14, size: 8, size1: 0, stops: PALETTES.white, shape: 'star', rot: 0 });
      }
      this.light(c.x, c.y, 30, rgb, 0.6, 10);
    },

    debuffFx(f, target, mv, ang) {
      const c = getBodyCenter(f), t = getBodyCenter(target), tp = getFeetPoint(target), d = Math.hypot(t.x - c.x, t.y - c.y) || 1;
      if (mv.id === 'growl') {
        // vòng âm thanh lăn về phía mục tiêu
        this.run(12, (i) => {
          if (i % 4) return;
          this.add({ x: c.x + Math.cos(ang) * 10, y: c.y + Math.sin(ang) * 10, vx: Math.cos(ang) * 3, vy: Math.sin(ang) * 3, life: 18, size: 3, size1: 12, stops: PALETTES.white, shape: 'ring', width: 1.5, squash: 1 });
        });
      } else if (mv.id === 'sand_attack') {
        for (let i = 0; i < 24; i++) {
          const a = ang + random.range(-0.3, 0.3), v = random.range(3, 5.5);
          this.add({ x: c.x + Math.cos(ang) * 10, y: c.y + Math.sin(ang) * 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.06, life: random.int(14, 24), size: random.range(1, 2.5), size1: 3, stops: PALETTES.dust, shape: i % 3 ? 'px' : 'pxball', add: false });
        }
      } else if (mv.id === 'string_shot') {
        const bend = random.sign() * 8;
        this.visual('top', 24, (ctx, age) => {
          const out = Math.min(1, (age + 1) / 6), a = age < 16 ? 1 : 1 - (age - 16) / 8;
          const ex = c.x + (t.x - c.x) * out, ey = c.y + (t.y - c.y) * out;
          ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#f4f4ec'; ctx.lineWidth = 1;
          for (const o of [-1, 1]) { ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.quadraticCurveTo((c.x + ex) / 2 + o * bend * (t.y - c.y) / d, (c.y + ey) / 2 - o * bend * (t.x - c.x) / d, ex, ey); ctx.stroke(); }
          ctx.restore();
        });
      } else if (mv.id === 'charm') {
        for (let i = 0; i < 8; i++) this.add({ x: t.x + random.range(-10, 10), y: t.y + random.range(-10, 6), vy: -random.range(0.3, 0.8), life: random.int(18, 28), size: random.range(2, 3.5), size1: 0, stops: PALETTES.fairy, shape: 'star', rot: random.range(0, 3), glow: 1.5 });
        this.add({ x: c.x, y: c.y, life: 14, size: 4, size1: 14, stops: PALETTES.fairy, shape: 'glow' });
      } else if (mv.id === 'cotton_spore') {
        for (let i = 0; i < 10; i++) {
          const v = random.range(1, 2);
          this.add({ x: c.x + random.range(-6, 6), y: c.y + random.range(-6, 6), vx: ((t.x - c.x) / d) * v, vy: ((t.y - c.y) / d) * v, life: Math.round(d / v) + random.int(0, 10), size: 2, size1: 3.5, stops: PALETTES.foam, shape: 'pxpuff', add: false, turb: 0.5 });
        }
      }
      // mục tiêu bị giảm chỉ số: vệt đỏ rơi xuống, vòng thu hẹp lại
      this.add({ x: tp.x, y: tp.y, life: 20, size: 26, size1: 6, stops: typeRamp([255, 107, 107]), shape: 'ring', layer: 'ground', width: 2.5 });
      this.run(16, (i) => {
        if (i % 2 === 0) this.add({ x: t.x + random.range(-12, 12), y: t.y - 16, vy: random.range(1.4, 2.2), life: random.int(10, 14), size: 1.8, stops: typeRamp([255, 107, 107]), shape: 'streak', stretch: 3, glow: 1 });
      });
    },

    healFx(f, mv) {
      const c = getBodyCenter(f), p = getFeetPoint(f);
      const stops = mv.id === 'synthesis' || mv.id === 'morning_sun' ? PALETTES.solar : mv.id === 'moonlight' ? PALETTES.aura : mv.id === 'milk_drink' ? PALETTES.white : PALETTES.grassGlow;
      if (mv.id === 'moonlight' || mv.id === 'morning_sun') {
        // cột sáng chiếu từ trên xuống
        const rgbL = mv.id === 'moonlight' ? '#cfe6ff' : '#fffbd0';
        this.visual('top', 28, (ctx, age) => {
          ctx.globalAlpha = Math.min(1, (age + 1) / 6) * (1 - age / 28) * 0.6;
          drawRibbon(ctx, c.x, c.y - 90, c.x, p.y, [{ w: 26, color: rgbL, a: 0.25, add: true }, { w: 12, color: '#ffffff', a: 0.35, add: true }], this.tick, 0.1, 0.2);
          ctx.globalAlpha = 1;
        });
      }
      this.add({ x: p.x, y: p.y, life: 24, size: 28, size1: 8, stops, shape: 'ring', layer: 'ground', width: 2.5 });
      this.run(24, (i) => {
        this.add({ x: c.x + random.range(-14, 14), y: p.y - random.range(0, 8), vy: -random.range(0.6, 1.2), life: random.int(18, 28), size: random.range(1.5, 3), size1: 0.5, stops, shape: 'glow' });
        if (i % 4 === 0) this.add({ x: c.x + random.range(-12, 12), y: c.y + random.range(-10, 10), vy: -0.5, life: 14, size: 2.5, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
      });
      this.light(c.x, c.y, 34, [180, 255, 160], 0.6, 20);
    },

    strikeSpawned(s) {
      s.look = STRIKE_LOOK[s.move.id] || 'generic';
      s.big = s.move.ult ? 1.6 : 1;
      s.ox = s.owner.x; s.oy = s.owner.y;
      if (s.look === 'rockslide') s.rocks = [0, 1, 2, 3].map(() => ({ dx: random.range(-0.6, 0.6) * s.r, dy: random.range(-0.5, 0.5) * s.r, lag: random.range(0, 0.15), size: random.range(6, 10) * s.big, seed: random.int(0, 9) }));
      const x = s.x / SPRITE_SCALE, y = s.y / SPRITE_SCALE, r = s.r / SPRITE_SCALE, n = Math.ceil(s.max * TICKS_PER_SECOND);
      this.run(n, (i) => {
        if (s.t <= 0) return;
        const k = i / n;
        switch (s.look) {
          case 'thunder':   // mây giông tụ lại trên điểm sẽ giáng đòn
            this.add({ x: x + random.range(-1, 1) * r * 0.5, y: y - 70 + random.range(-6, 6), vx: random.range(-0.2, 0.2), life: random.int(20, 30), size: 5, size1: 9 * s.big, stops: [[0, [70, 70, 90], 0], [0.3, [60, 60, 80], 0.85], [1, [40, 40, 56], 0]], shape: 'pxpuff', add: false });
            if (random.chance(0.08 + k * 0.2)) this.fork(x + random.range(-r, r) * 0.4, y - 64, Math.PI / 2 + random.range(-0.5, 0.5), random.range(8, 14), 4, { life: 4 });
            break;
          case 'dig':
            if (i % 3 === 0) this.dustAt(x + random.range(-6, 6), y + random.range(-3, 3), 1, 0.8 + k);
            break;
          case 'psychic':
            if (i % 8 === 0) this.add({ x, y, life: 16, size: r, size1: r * 0.3, stops: PALETTES.psy, shape: 'ring', layer: 'ground', width: 2 });
            break;
          case 'nightshade':
            if (i % 2 === 0) this.add({ x: x + random.range(-r, r) * 0.5, y: y + random.range(-r, r) * 0.3, vy: -0.2, life: random.int(14, 22), size: 3, size1: 6, stops: PALETTES.ghost, shape: 'pxpuff', add: false, layer: 'ground' });
            break;
          case 'fireblast': {
            const fy = y - (1 - k) * 150;
            this.add({ x: x + random.range(-3, 3), y: fy, vx: random.range(-0.4, 0.4), vy: -random.range(0.4, 1), life: random.int(8, 14), size: 2, size1: 5, stops: PALETTES.flame, shape: 'pxpuff', add: false });
            this.light(x, fy, 30 * s.big, [255, 130, 40], 0.7);
            break;
          }
          case 'skyattack':   // ánh sáng tụ lại trên cao, nơi chim sẽ bổ nhào xuống
            this.add({ x: x + random.range(-6, 6), y: y - SKY_ATTACK_HEIGHT + random.range(-6, 6), vx: random.range(-0.3, 0.3), vy: random.range(-0.3, 0.3), life: random.int(10, 16), size: 2 * s.big, size1: 0.5, stops: PALETTES.star, shape: 'glow' });
            this.light(x, y - SKY_ATTACK_HEIGHT, 30, [255, 240, 180], 0.6 * k);
            break;
          case 'generic': {
            // năng lượng của hệ dồn vào điểm sẽ giáng đòn
            const a = random.range(0, TAU), d = r * random.range(0.7, 1.1);
            this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.6, vx: -Math.cos(a) * d / 14, vy: (-Math.sin(a) * d * 0.6) / 14, life: 14, size: 2 * s.big, size1: 0.5, stops: getTypePalette(s.move.type), shape: 'px', glow: 2.5 });
            this.light(x, y, r * k, getTypeRgb(s.move.type), 0.4 * k);
            break;
          }
        }
      });
    },

    strikeLand(s) {
      const x = s.x / SPRITE_SCALE, y = s.y / SPRITE_SCALE, r = s.r / SPRITE_SCALE, b = s.big, type = s.move.type, rgb = getTypeRgb(type);
      switch (s.look) {
        case 'thunder':
          this.bolt(createJaggedPath(x + random.range(-10, 10), y - 160, x, y, 10, 10), 10, 2.6 * b);
          for (let i = 0; i < 2; i++) this.bolt(createJaggedPath(x + random.range(-20, 20), y - 120, x + random.range(-6, 6), y, 8, 8), 6, 1.4 * b);
          this.screenFlash('#fffbe0', 0.55);
          this.hitAt('elec', x, y - 6, 1.6 * b);
          this.add({ x, y, life: 18, size: 4, size1: 26 * b, stops: PALETTES.elec, shape: 'ring', layer: 'ground', width: 2.5 });
          this.markAt('electric', x, y, b);
          this.shake(11);
          break;
        case 'fireblast':
          this.hitAt('fire', x, y - 6, 2 * b);
          this.add({ x, y, life: 22, size: 6, size1: r, stops: PALETTES.fireGlow, shape: 'ring', layer: 'ground', width: 3 });
          if (this.marks) this.marks.scorch(x, y, 9 * b);
          this.shake(9);
          break;
        case 'sludge':
          this.hitAt('poison', x, y - 4, 1.8 * b);
          this.markAt('poison', x, y, 1.2 * b);
          this.shake(5);
          break;
        case 'dig':
          for (let i = 0; i < 18 * b; i++) { const a = random.range(0, TAU); this.add({ x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 3, z: 2, vx: Math.cos(a) * random.range(0.5, 1.8), vy: Math.sin(a) * random.range(0.3, 1), vz: random.range(3, 5), grav: 0.22, bounce: 0.3, life: random.int(30, 44), size: random.range(1.5, 3), stops: PALETTES.rock, shape: 'px', add: false }); }
          this.dustAt(x, y, 10, 1.4 * b);
          if (this.marks) this.marks.crater(x, y, 8 * b);
          this.shake(10);
          break;
        case 'psychic':
          for (let i = 0; i < 3; i++) this.add({ x, y: y - 6, life: 16 + i * 6, size: 4 + i * 4, size1: r * (1.1 + i * 0.3), stops: PALETTES.psy, shape: 'ring', width: 2.5, squash: 1 });
          this.hitAt('psychic', x, y - 6, 1.6 * b);
          this.screenFlash('#f85888', 0.2);
          break;
        case 'rockslide':
          for (const rk of s.rocks) {
            const rx = x + rk.dx / SPRITE_SCALE, ry = y + rk.dy / SPRITE_SCALE;
            this.hitAt('rock', rx, ry, 0.9);
            if (this.marks) this.marks.crater(rx, ry, rk.size * 0.5);
          }
          this.shake(10);
          break;
        case 'skyattack':
          // bổ nhào trúng đất: chớp vàng trắng, vòng gió rộng, lông vũ bay lả tả, sàn lõm
          this.hitAt('wind', x, y - 6, 1.2 * b);
          this.blast(x, y, 8, [255, 230, 150], b);
          this.add({ x, y, life: 22, size: 6, size1: r * 1.2, stops: PALETTES.wind, shape: 'ring', layer: 'ground', width: 3 });
          for (let i = 0; i < 10; i++) {
            const angle = random.range(0, TAU), speed = random.range(0.8, 2);
            this.add({ x, y: y - 6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.6, drag: 0.04, life: random.int(28, 40), size: 2, stops: PALETTES.white, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.15, 0.15), add: false, turb: 0.2 });
          }
          if (this.marks) this.marks.crater(x, y, 7 * b);
          this.shake(11);
          break;
        case 'nightshade':
          this.run(20, () => this.add({ x: x + random.range(-r, r) * 0.4, y: y + random.range(-4, 4), vy: -random.range(1, 2.2), life: random.int(18, 28), size: 4, size1: 8, stops: PALETTES.ghost, shape: 'pxpuff', add: false }));
          this.hitAt('ghost', x, y - 6, 1.6 * b);
          break;
        default:
          this.blast(x, y, 6, rgb, 1.6 * b);
          this.hitAt(HIT_KIND[type] || 'spark', x, y - 6, 1.6 * b);
          this.markAt(type, x, y, b);
          this.shake(8);
      }
      if (s.move.ult) {
        for (let i = 0; i < 3; i++) this.add({ x, y, life: 20 + i * 6, size: 6 + i * 6, size1: r * (1 + i * 0.35), stops: typeRamp(rgb), shape: 'ring', layer: 'ground', width: 3 });
        this.blast(x, y, 10, rgb, 2.2);
        this.screenFlash('#ffffff', 0.4);
        this.shake(14);
      }
    },

    // Hai chiêu va nhau. cancel: cả hai bị huỷ (nổ lớn); nếu không, chiêu thắng xuyên qua.
    clash(x, y, win, lose, cancel) {
      x /= SPRITE_SCALE; y /= SPRITE_SCALE;
      if (cancel) {
        this.hitAt('spark', x, y, 2);
        this.blast(x, y, 0, [255, 240, 200], 1.2);
        this.add({ x, y: y + 12, life: 18, size: 4, size1: 40, stops: PALETTES.white, shape: 'ring', layer: 'ground', width: 3 });
        this.screenFlash('#ffffff', 0.35);
        this.shake(12);
        this.hitStop = Math.max(this.hitStop, 0.07);
      } else {
        this.hitAt(HIT_KIND[win.type] || 'spark', x, y, 1.2);
        this.add({ x, y, life: 12, size: 2, size1: 18, stops: typeRamp(getTypeRgb(win.type)), shape: 'ring', width: 2, squash: 1 });
        this.shake(5);
      }
    },

    // Chiêu va vào lá chắn của trainer. side: phía của trainer; shield { x, y, r } và hitX, hitY: đơn vị sân đấu.
    // Trúng liên tiếp thì làm mới vòm đang hiện thay vì chồng thêm lớp mới.
    trainerShield(side, shield, hitX, hitY, type) {
      const x = shield.x / SPRITE_SCALE, y = shield.y / SPRITE_SCALE, radius = shield.r / SPRITE_SCALE;
      const angle = Math.atan2(hitY / SPRITE_SCALE - y, hitX / SPRITE_SCALE - x);
      const impact = { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
      this.hitAt(HIT_KIND[type] || 'spark', impact.x, impact.y, 0.7, angle);
      this.light(impact.x, impact.y, radius, SHIELD_RGB, 0.7, 10);
      const current = this.trainerShields[side];
      if (current && this.visuals.includes(current)) {
        current.age = 0;
        current.impact = impact;
        return;
      }
      const visual = this.visual('top', SHIELD_LIFE_TICKS, (ctx, age) => drawHexShield(ctx, x, y, radius, visual.impact, age));
      visual.impact = impact;
      this.trainerShields[side] = visual;
    },

    // Guard / Protect: vòm lục giác như lá chắn trainer, bám theo Pokémon và mờ dần tới lúc hết đỡ. seconds: thời gian đỡ
    guardShield(f, seconds) {
      const life = Math.round(seconds * TICKS_PER_SECOND);
      this.visual('top', life, (ctx, age) => {
        const c = getBodyCenter(f);
        drawHexShield(ctx, c.x, c.y, GUARD_SHIELD_RADIUS, { x: c.x, y: c.y - GUARD_SHIELD_RADIUS }, age * SHIELD_LIFE_TICKS / life);
      });
    },

    // Sát thương đã trúng. contact = đòn cận chiến/lao tới.
    impact(target, mv, eff, contact, attacker) {
      const c = getBodyCenter(target), big = mv.power >= 90;
      const s = mv.ult ? 2 : contact || big ? 1.4 : (mv.count || 1) > 1 ? 0.6 : 1;
      const ang = attacker ? Math.atan2(target.y - attacker.y, target.x - attacker.x) : null;
      this.hitAt(HIT_KIND[mv.type] || 'spark', c.x, c.y, s, ang);
      if (eff > 1) {
        this.add({ x: c.x, y: c.y, life: 16, size: 4, size1: 34, stops: PALETTES.spark, shape: 'ring', width: 2.5, squash: 1 });
        this.add({ x: c.x, y: c.y, life: 10, size: 10, size1: 1, stops: PALETTES.white, shape: 'star', rot: random.range(0, 1) });
        this.shake(8);
      }
      if ((big || eff > 1) && !mv.ult) { const p = getFeetPoint(target); this.markAt(mv.type, p.x, p.y, 0.8); }
      this.shake(contact ? 6 : big ? 5 : 3);
      const feet = getFeetPoint(target);
      switch (mv.id) {
        case 'earth_power':
          // đất phun trào ngay dưới chân mục tiêu
          this.blast(feet.x, feet.y, 10, [255, 150, 60], 0.8);
          this.hitAt('rock', feet.x, feet.y - 4, 1);
          break;
        case 'moonblast': {
          // bông hoa hồng nở bung ở chỗ trúng, vòng hồng trên sàn và tim bay lên
          this.visual('top', MOONBLAST_BLOOM_LIFE, (ctx, age) => {
            const k = age / MOONBLAST_BLOOM_LIFE;
            drawBloom(ctx, c.x, c.y, MOONBLAST_BLOOM_SIZE * Math.min(1, 0.4 + k * 2), age * 0.04, 1 - k * k);
          });
          this.add({ x: feet.x, y: feet.y, life: 26, size: 6, size1: 34, stops: PALETTES.fairy, shape: 'ring', layer: 'ground', width: 2.5 });
          const hearts = Array.from({ length: 6 }, () => ({ x: c.x + random.range(-24, 24), y: c.y + random.range(-10, 14), size: random.range(1.6, 2.6) }));
          const heartLife = MOONBLAST_BLOOM_LIFE + 10;
          this.visual('top', heartLife, (ctx, age) => {
            ctx.globalAlpha = 1 - age / heartLife;
            for (const heart of hearts) drawHeart(ctx, heart.x, heart.y - age * 0.5, heart.size, '#ff6fa8');
            ctx.globalAlpha = 1;
          });
          break;
        }
        case 'seed_bomb':
          // hạt nổ tung: chớp xanh, vụn vỏ nâu và lá văng ra, đất dưới chân bị xới
          this.blast(c.x, c.y, 8, [120, 200, 60], 0.8);
          for (let i = 0; i < 8; i++) {
            const angle = random.range(0, TAU), speed = random.range(1.2, 2.6);
            this.add({ x: c.x, y: c.y, z: 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(0.8, 2), grav: 0.2, bounce: 0.3, life: random.int(18, 28), size: random.range(1.2, 2), stops: i % 2 ? PALETTES.wood : PALETTES.leaf, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), add: false });
          }
          if (this.marks) this.marks.dirt(feet.x, feet.y, 10);
          break;
        case 'flash_cannon':
          // mảnh bạc vỡ bắn tung quanh mục tiêu
          for (let i = 0; i < 10; i++) {
            const angle = random.range(0, TAU), speed = random.range(1.5, 3);
            this.add({ x: c.x, y: c.y, z: 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(0.5, 2), grav: 0.2, bounce: 0.3, life: random.int(16, 26), size: random.range(1.5, 2.5), stops: STEEL_STOPS, shape: 'shard', rot: random.range(0, TAU), vrot: random.range(-0.3, 0.3), add: false });
          }
          break;
        case 'draco_meteor':
          // mưa thiên thạch: từng khối đá cháy rơi chéo từ trời xuống quanh mục tiêu, nổ tung và để lại hố
          for (let k = 0; k < METEOR_SHOWER_COUNT; k++) {
            const startTick = k * METEOR_SHOWER_GAP_TICKS, landX = feet.x + random.range(-28, 28), landY = feet.y + random.range(-12, 12);
            this.run(startTick + METEOR_FALL_TICKS + 1, (i) => {
              if (i === startTick) this.visual('top', METEOR_FALL_TICKS, (ctx, age) => drawFallingMeteor(ctx, landX, landY, age / METEOR_FALL_TICKS, k));
              if (i !== startTick + METEOR_FALL_TICKS) return;
              this.blast(landX, landY, 6, [170, 110, 255], 0.6);
              this.dustAt(landX, landY, 4, 1.2);
              if (this.marks) this.marks.crater(landX, landY, 4);
              this.shake(5);
            });
          }
          break;
        case 'inferno':
          // lửa cuộn thành cột quanh mục tiêu, để lại vết cháy
          this.run(18, (i) => {
            for (let k = 0; k < 2; k++) {
              const angle = i * 0.8 + k * Math.PI;
              this.add({ x: feet.x + Math.cos(angle) * 10, y: feet.y - i * 1.4 + Math.sin(angle) * 4, vy: -0.6, life: random.int(10, 16), size: 2, size1: 6, stops: PALETTES.flame, shape: 'pxpuff', add: false, turb: 0.3 });
            }
          });
          if (this.marks) this.marks.scorch(feet.x, feet.y, 8);
          this.light(c.x, c.y, 32, [255, 120, 40], 0.45, 18);
          break;
        case 'brine':
          // muối trắng lấp lánh rơi xuống, sàn ướt
          for (let i = 0; i < 6; i++) this.add({ x: c.x + random.range(-8, 8), y: c.y + random.range(-8, 4), vy: 0.3, life: random.int(14, 22), size: 2, size1: 0, stops: PALETTES.white, shape: 'star', rot: random.range(0, 3) });
          if (this.stains) this.stains.wet(feet.x, feet.y, 10);
          break;
        case 'mud_shot':
          // bùn văng tung toé, để lại vũng bùn dưới chân
          for (let i = 0; i < 10; i++) {
            const angle = random.range(0, TAU), speed = random.range(1, 2.5);
            this.add({ x: c.x, y: c.y, z: 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, vz: random.range(1, 2.5), grav: 0.2, life: random.int(14, 22), size: random.range(1.5, 2.5), stops: PALETTES.rock, shape: 'pxball', add: false });
          }
          if (this.stains) this.stains.blob(feet.x, feet.y, 9, [74, 52, 32], 0.7, 0.15);
          break;
        case 'smack_down':
          // đá đập mục tiêu dúi xuống đất: vệt rơi thẳng đứng, vòng bụi và sàn lõm
          for (let i = 0; i < 5; i++) this.add({ x: c.x + random.range(-6, 6), y: c.y - 12, vy: random.range(3, 4.5), life: random.int(5, 8), size: 1.6, stops: PALETTES.white, shape: 'streak', stretch: 3 });
          this.add({ x: feet.x, y: feet.y, life: 16, size: 4, size1: 26, stops: PALETTES.dust, shape: 'ring', layer: 'ground', width: 3, add: false });
          this.dustAt(feet.x, feet.y, 6, 1.2);
          if (this.marks) this.marks.crater(feet.x, feet.y, 4);
          this.shake(6);
          break;
      }
      if (mv.drain && attacker && mv.id !== 'leech_life' && mv.id !== 'draining_kiss') this.drainMotes(target, attacker, PALETTES.grassGlow);
    },

    // ---------- vẽ ----------
    // lớp sàn: vết trận đấu, vũng sáng và hạt sát đất (nằm dưới Pokémon)
    drawDecals(ctx) {
      ctx.save(); ctx.scale(SPRITE_SCALE, SPRITE_SCALE); ctx.imageSmoothingEnabled = false;
      for (const layer of [this.stains, this.marks]) if (layer) { layer.flush(); ctx.drawImage(layer.canvas, 0, 0); }
      for (const l of this.lights) drawGlow(ctx, l.x, l.y + 10, l.r * 1.2, l.rgb, l.a * 0.35 * (1 - l.t / (l.life + 1)));
      this.particleSystem.draw(ctx, 'ground');
      for (const v of this.visuals) if (v.layer === 'ground') v.draw(ctx, v.age);
      ctx.restore();
    },

    // Vùng nguy hiểm của đòn giáng chưa rơi (đơn vị màn hình: đúng vòng trúng đòn thật), cùng bóng của thứ đang rơi.
    drawStrikeGround(ctx, s) {
      const k = 1 - s.t / s.max, rgb = getTypeRgb(s.move.type);
      ctx.save();
      ctx.fillStyle = `rgba(${rgb},${0.08 + k * 0.18})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
      ctx.setLineDash([3 * SPRITE_SCALE, 2 * SPRITE_SCALE]); ctx.lineDashOffset = -this.tick * 0.5;
      ctx.strokeStyle = `rgba(${rgb},0.9)`; ctx.lineWidth = SPRITE_SCALE; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,255,255,${0.4 + 0.5 * k})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * k, 0, TAU); ctx.stroke();
      if (s.look === 'fireblast' || s.look === 'rockslide') {
        const list = s.look === 'rockslide' ? s.rocks : [{ dx: 0, dy: 0, lag: 0, size: 10 * s.big }];
        for (const rk of list) {
          const kk = clamp((k - rk.lag) / (1 - rk.lag), 0, 1);
          ctx.fillStyle = `rgba(0,0,0,${0.15 + kk * 0.3})`;
          ctx.beginPath(); ctx.ellipse(s.x + rk.dx, s.y + rk.dy, rk.size * SPRITE_SCALE * (0.4 + kk * 0.8), rk.size * SPRITE_SCALE * (0.2 + kk * 0.35), 0, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    },

    // Phần trên không của đòn giáng đang chờ rơi (vẽ trên Pokémon).
    drawStrikeAir(ctx, s) {
      const k = 1 - s.t / s.max, x = s.x / SPRITE_SCALE, y = s.y / SPRITE_SCALE;
      ctx.save(); ctx.scale(SPRITE_SCALE, SPRITE_SCALE); ctx.imageSmoothingEnabled = false;
      if (s.look === 'fireblast') {
        const fy = y - (1 - k) * 150, r = 4 * s.big;
        drawGlow(ctx, x, fy, r * 9, [255, 100, 20], 0.55); drawGlow(ctx, x, fy, r * 4.2, [255, 220, 140], 1);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, fy, r, 0, TAU); ctx.fill();
      } else if (s.look === 'sludge') {
        const ox = s.ox / SPRITE_SCALE, oy = s.oy / SPRITE_SCALE, px = ox + (x - ox) * k, py = oy + (y - oy) * k - Math.sin(Math.PI * k) * 70;
        drawGlow(ctx, px, py, 16, [190, 90, 230], 0.45);
        drawOrb(ctx, px, py, 6 * s.big, 'sludge', [190, 90, 230]);
      } else if (s.look === 'skyattack') {
        // chim bọc ánh sáng lơ lửng trên cao, tới phần cuối mới bổ nhào xuống điểm giáng đòn
        const dive = Math.max(0, (k - SKY_ATTACK_DIVE_START) / (1 - SKY_ATTACK_DIVE_START)), birdY = y - SKY_ATTACK_HEIGHT * (1 - dive * dive);
        drawGlow(ctx, x, birdY, 18 * s.big, [255, 230, 150], 0.6);
        drawSkyBird(ctx, x, birdY, 6 * s.big);
      } else if (s.look === 'rockslide') {
        for (const rk of s.rocks) {
          const kk = clamp((k - rk.lag) / (1 - rk.lag), 0, 1);
          if (kk > 0) drawRockPx(ctx, x + rk.dx / SPRITE_SCALE, y + rk.dy / SPRITE_SCALE - (1 - kk) * 160, rk.size, this.tick * 0.1 + rk.dx, rk.seed);
        }
      }
      ctx.restore();
    },

    drawAnims(ctx) {
      ctx.save(); ctx.scale(SPRITE_SCALE, SPRITE_SCALE); ctx.imageSmoothingEnabled = false;
      for (const v of this.visuals) if (v.layer === 'top') v.draw(ctx, v.age);
      ctx.restore();
    },

    drawParticles(ctx) {
      ctx.save(); ctx.scale(SPRITE_SCALE, SPRITE_SCALE); ctx.imageSmoothingEnabled = false;
      this.particleSystem.draw(ctx, 'top');
      for (const l of this.lights) drawGlow(ctx, l.x, l.y, l.r, l.rgb, l.a * (1 - l.t / (l.life + 1)));
      ctx.restore();
    },

    // Nền cắt cảnh tuyệt chiêu theo màn "duo" của pixelmon-battle: hai ô chéo, vệt tốc độ chạy dọc ngược chiều nhau,
    // quầng sáng toả từ đường chia, đường chia phát sáng, mép màn hình tối dần và chớp trắng lúc mở.
    // ticks: số tick (60/giây) từ lúc cắt cảnh bắt đầu. Ô bên phía Pokémon ra chiêu sáng hơn ô còn lại.
    drawUltimateBackdrop(ctx, width, height, type, ticks, attackerOnLeft) {
      const palette = createCutInPalette(type);
      const unit = height / CUT_IN_REFERENCE_HEIGHT;
      const centerX = width / 2;
      const slant = width * 0.06;   // đường chia nghiêng: lệch 6% chiều rộng giữa mép trên và mép dưới
      const gap = 10 * unit;        // khe giữa hai ô để lộ màu nền tối
      const fadeAlpha = ctx.globalAlpha;   // độ mờ khi cắt cảnh khép lại, do drawCinematic đặt
      const panels = [
        { side: -1, polygon: [[0, 0], [centerX + slant - gap, 0], [centerX - slant - gap, height], [0, height]] },
        { side: 1, polygon: [[centerX + slant + gap, 0], [width, 0], [width, height], [centerX - slant + gap, height]] },
      ];
      const tracePolygon = (polygon) => {
        ctx.beginPath();
        polygon.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
      };

      ctx.save();
      ctx.fillStyle = toRgba(palette.background);
      ctx.fillRect(0, 0, width, height);
      panels.forEach((panel, panelIndex) => {
        const isLeftPanel = panel.side < 0;
        ctx.save();
        tracePolygon(panel.polygon);
        ctx.clip();
        ctx.fillStyle = toRgba(isLeftPanel === attackerOnLeft ? palette.panel : palette.background);
        ctx.fillRect(0, 0, width, height);
        // Vệt tốc độ dày 5px: ô trái chạy xuống, ô phải chạy lên (tốc độ gốc 40–90px mỗi tick)
        for (let i = 0; i < CUT_IN_STREAKS_PER_PANEL; i++) {
          const length = (120 + 420 * hashNoise(i, 2, 61 + panelIndex)) * unit;
          const speed = (40 + 50 * hashNoise(i, 3, 61)) * unit;
          const travel = height + length;
          const offset = (hashNoise(i, 4, 61 + panelIndex) * travel + ticks * speed) % travel;
          const x = hashNoise(i, 1, 61 + panelIndex) * width;
          const y = isLeftPanel ? offset - length : height - offset;
          ctx.globalAlpha = fadeAlpha * (0.18 + 0.3 * hashNoise(i, 6, 61));
          ctx.fillStyle = toRgba(palette.streaks[i % palette.streaks.length]);
          ctx.fillRect(x, y, 5 * unit, length);
        }
        ctx.globalAlpha = fadeAlpha;
        // Quầng sáng cộng màu từ đường chia ra mép ô, nhịp nhẹ theo thời gian
        const aura = ctx.createLinearGradient(centerX, 0, isLeftPanel ? 0 : width, 0);
        aura.addColorStop(0, toRgba(palette.aura, 0.55 + 0.15 * Math.sin(ticks * 0.7)));
        aura.addColorStop(0.35, toRgba(palette.aura, 0));
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        // Viền tối quanh từng ô
        tracePolygon(panel.polygon);
        ctx.lineWidth = 10 * unit;
        ctx.strokeStyle = '#0a0a12';
        ctx.stroke();
      });

      // Đường chia phát sáng, độ dày nhịp theo thời gian
      const dividerColor = toRgba(palette.divider);
      ctx.beginPath();
      ctx.moveTo(centerX + slant, 0);
      ctx.lineTo(centerX - slant, height);
      ctx.strokeStyle = dividerColor;
      ctx.lineWidth = (10 + 4 * Math.sin(ticks * 0.8)) * unit;
      ctx.shadowColor = dividerColor;
      ctx.shadowBlur = 30 * unit;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Mép màn hình tối dần để mắt dồn vào giữa
      const vignetteRadius = Math.max(width, height);
      const vignette = ctx.createRadialGradient(centerX, height / 2, vignetteRadius * 0.28, centerX, height / 2, vignetteRadius * 0.66);
      vignette.addColorStop(0, 'rgba(0,0,10,0)');
      vignette.addColorStop(1, 'rgba(0,0,10,0.4)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // Chớp trắng trong 3 tick đầu, như lúc pixelmon-battle cắt sang màn này
      if (ticks < 3) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - ticks / 3)})`;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    },
  });
})();
