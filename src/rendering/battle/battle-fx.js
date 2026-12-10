// Hình ảnh trận đấu: sàn đấu theo chủ đề, cảnh vật động, khán giả, ánh sáng, rung và loé màn hình.
// Hiệu ứng của chiêu (theo phong cách pbranked) nằm ở move-effects.js và được gắn thêm vào BattleFx.
// Purely cosmetic: nothing in here affects damage, hitboxes or timing.
(function () {
  const TAU = Math.PI * 2;
  const ARENA_W = 900, ARENA_H = 560;
  const SPECT_H = 56;   // onlookers' bench below the field in outdoor battles

  // ---------- helpers ----------
  function rgba(hex, a) {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
  }
  function shade(hex, amt) {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const out = c.map(v => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)));
    return `rgb(${out[0]},${out[1]},${out[2]})`;
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  const typeColor = (t) => PG.TYPES[t].color;

  function strokePts(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
  function glow(ctx, x, y, r, color, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }

  // ---------- arenas ----------
  // theme: gym type ('gym:rock') or wild biome ('grass' | 'forest' | 'sand' | 'rock' | 'water' | 'town'), or one of their
  // alternate looks ('shrine' | 'snow' | 'volcano').
  const THEMES = {
    grass:  { name: 'meadow',   base: '#6cbc57', edge: '#3f7f34', out: '#1f3a1c' },
    forest: { name: 'forest',   base: '#4b8a45', edge: '#1f4a24', out: '#122716' },
    sand:   { name: 'beach',    base: '#e6d29a', edge: '#3f8fd0', out: '#1e3f5c' },
    rock:   { name: 'mountain', base: '#9b917c', edge: '#5c5446', out: '#26231d' },
    water:  { name: 'lake',     base: '#62b36c', edge: '#3a83c9', out: '#173048' },
    town:   { name: 'plaza',    base: '#c8b48c', edge: '#7c6a4c', out: '#2a2419' },
    league: { name: 'league',   base: '#2a1f4a', edge: '#c9a227', out: '#0e0a1c' },
    ocean:  { name: 'ocean',    base: '#2f73b8', edge: '#1b4a7d', out: '#0d2440' },
    shrine: { name: 'shrine',   base: '#c9a77a', edge: '#6b3f26', out: '#2a1810' },
    snow:   { name: 'snow',     base: '#d6e2ec', edge: '#8fa6bb', out: '#1c2836' },
    volcano:{ name: 'volcano',  base: '#4a3a36', edge: '#24160f', out: '#160c0a' },
  };
  const AMBIENT = {
    meadow: 'petal', forest: 'firefly', beach: 'spray', mountain: 'dust', lake: 'firefly', plaza: 'petal', gym: 'sparkle', ocean: 'spray', league: 'sparkle',
    shrine: 'maple', snow: 'snow', volcano: 'ember',
  };
  // Sàn 2D của pbranked đã chụp thành ảnh (tools/bake-pbranked-arenas.mjs): mỗi trận chọn ngẫu nhiên một sàn hợp chủ đề.
  // Chủ đề không có trong bảng (biển khi đang bơi, hồ bơi của gym hệ Nước) giữ sàn vẽ bằng code: pbranked không có sàn nước.
  const PBRANKED_ARENAS = {
    grass: ['route30', 'route103', 'lilyvalley'],
    forest: ['ilexshrine'],
    shrine: ['belltower', 'templesinnoh'],
    sand: ['sootoisle', 'shamouti'],
    rock: ['stadium', 'stevencave', 'cerulean', 'silverconf'],
    snow: ['mtsilver', 'mtsilver2', 'snowpyramid'],
    volcano: ['ceriseisland'],
    water: ['route103', 'sootorim'],
    town: ['lumiose', 'towerroof53', 'celadon55'],
    // silverconf có sẵn tảng đá trong ảnh: không dùng cho League vì dễ lẫn với đá vật cản thật của trận đấu
    league: ['lumiconf', 'unovaleague', 'wyndon', 'indigo', 'lilyvalley'],
    'gym:normal': ['battletower'], 'gym:fire': ['ceriseisland'], 'gym:grass': ['celadon55'], 'gym:electric': ['flarelabs'],
    'gym:ice': ['snowpyramid'], 'gym:fighting': ['pyramidhall'], 'gym:poison': ['silph51'], 'gym:ground': ['viridiangym'],
    'gym:flying': ['towerroof53'], 'gym:psychic': ['aether'], 'gym:bug': ['ilexshrine'], 'gym:rock': ['stadium'],
    'gym:ghost': ['spearpillar', 'areazero'], 'gym:dragon': ['distortionworld'], 'gym:dark': ['nscastle', 'nsroom'],
    'gym:steel': ['championroom'], 'gym:fairy': ['aetherdeck'],
  };
  const backdropImages = {};   // giữ ảnh đã tải để trận sau vẽ được ngay khung đầu
  function pbrankedBackdrop(themeKey) {
    const keys = PBRANKED_ARENAS[themeKey];
    if (!keys) return null;
    const key = pick(keys);
    if (!backdropImages[key]) { backdropImages[key] = new Image(); backdropImages[key].src = `assets/arenas/${key}.webp`; }
    return backdropImages[key];
  }

  // stadium: gym / tournament battles get stands around the field (stadium.js) instead of the top band.
  function buildArena(themeKey, stadium) {
    const S = 2; // render at 2x so it stays crisp on high-DPI screens
    const cv = document.createElement('canvas');
    cv.width = ARENA_W * S; cv.height = ARENA_H * S;
    const c = cv.getContext('2d');
    c.scale(S, S);
    const R = seeded(hashStr(themeKey));
    const isGym = themeKey.startsWith('gym:');
    const gymType = isGym ? themeKey.slice(4) : null;
    const th = isGym ? { name: 'gym', base: shade(typeColor(gymType), -0.15), edge: shade(typeColor(gymType), -0.55), out: '#14161d' } : (THEMES[themeKey] || THEMES.grass);

    c.fillStyle = th.base;
    c.fillRect(0, 0, ARENA_W, ARENA_H);

    const dots = (n, fn) => { for (let i = 0; i < n; i++) fn(R() * ARENA_W, R() * ARENA_H, i); };
    const floor = isGym && gymType === 'water' ? 'ocean' : th.name;   // the water gym is a pool
    switch (floor) {
      case 'meadow': {
        for (let x = 0; x < ARENA_W; x += 90) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x, 0, 45, ARENA_H); }
        dots(260, (x, y) => {
          c.strokeStyle = R() < 0.5 ? 'rgba(40,100,30,0.55)' : 'rgba(150,220,110,0.5)'; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(x - 3, y + 4); c.lineTo(x - 1, y - 3); c.moveTo(x, y + 4); c.lineTo(x + 2, y - 4); c.moveTo(x + 3, y + 4); c.lineTo(x + 5, y - 2); c.stroke();
        });
        dots(45, (x, y) => { c.fillStyle = pick(['#fff', '#ffe066', '#ff9ec7', '#c7b3ff']); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; c.beginPath(); c.arc(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5, 2, 0, TAU); c.fill(); } c.fillStyle = '#f7b500'; c.beginPath(); c.arc(x, y, 1.6, 0, TAU); c.fill(); });
        break;
      }
      case 'forest': {
        dots(14, (x, y) => { c.fillStyle = 'rgba(110,80,40,0.28)'; c.beginPath(); c.ellipse(x, y, 40 + R() * 50, 20 + R() * 25, R() * 3, 0, TAU); c.fill(); });
        dots(170, (x, y) => { c.fillStyle = pick(['#c9782e', '#a5512a', '#d9a441', '#6a9a3a']); c.save(); c.translate(x, y); c.rotate(R() * TAU); c.beginPath(); c.ellipse(0, 0, 4, 2, 0, 0, TAU); c.fill(); c.restore(); });
        // canopy shadows around the border
        for (let i = 0; i < 70; i++) {
          const t = i / 70, side = i % 4;
          const x = side < 2 ? t * ARENA_W : (side === 2 ? -10 : ARENA_W + 10);
          const y = side === 0 ? -15 : side === 1 ? ARENA_H + 15 : t * ARENA_H;
          c.fillStyle = `rgba(10,40,15,${0.35 + R() * 0.25})`;
          c.beginPath(); c.arc(x + (R() - 0.5) * 60, y + (R() - 0.5) * 20, 40 + R() * 35, 0, TAU); c.fill();
        }
        break;
      }
      case 'beach': {
        for (let y = 30; y < ARENA_H; y += 22) {
          c.strokeStyle = 'rgba(160,130,70,0.25)'; c.lineWidth = 2; c.beginPath();
          for (let x = 0; x <= ARENA_W; x += 10) c.lineTo(x, y + Math.sin(x / 40 + y) * 4);
          c.stroke();
        }
        dots(30, (x, y) => { c.fillStyle = pick(['#fff3e0', '#ffccbc', '#f8bbd0']); c.beginPath(); c.arc(x, y, 5, Math.PI, TAU); c.fill(); c.strokeStyle = 'rgba(120,80,60,0.5)'; c.lineWidth = 1; c.stroke(); });
        // shoreline along the top
        c.fillStyle = '#3f8fd0'; c.beginPath(); c.moveTo(0, 0);
        for (let x = 0; x <= ARENA_W; x += 15) c.lineTo(x, 26 + Math.sin(x / 55) * 8);
        c.lineTo(ARENA_W, 0); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 4; c.beginPath();
        for (let x = 0; x <= ARENA_W; x += 15) c.lineTo(x, 26 + Math.sin(x / 55) * 8);
        c.stroke();
        break;
      }
      case 'mountain': {
        // flagstone slabs
        for (let y = 0; y < ARENA_H; y += 56) {
          const off = (y / 56) % 2 ? 40 : 0;
          for (let x = -off; x < ARENA_W; x += 80) {
            c.fillStyle = shade('#9b917c', (R() - 0.5) * 0.18);
            c.beginPath(); c.roundRect(x + 2, y + 2, 76, 52, 8); c.fill();
          }
        }
        dots(16, (x, y) => { c.strokeStyle = 'rgba(40,35,25,0.45)'; c.lineWidth = 1.5; const pts = []; let px = x, py = y; for (let k = 0; k < 5; k++) { pts.push([px, py]); px += (R() - 0.5) * 40; py += (R() - 0.5) * 40; } strokePts(c, pts); });
        dots(90, (x, y) => { c.fillStyle = pick(['#6f6758', '#b9ae97', '#857b68']); c.beginPath(); c.ellipse(x, y, 3 + R() * 4, 2 + R() * 3, R() * 3, 0, TAU); c.fill(); });
        break;
      }
      case 'lake': {
        dots(200, (x, y) => { c.strokeStyle = 'rgba(40,100,40,0.45)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x + 2, y - 4); c.stroke(); });
        // water strip along the bottom with lily pads
        c.fillStyle = '#3a83c9'; c.beginPath(); c.moveTo(0, ARENA_H);
        for (let x = 0; x <= ARENA_W; x += 15) c.lineTo(x, ARENA_H - 30 + Math.sin(x / 70) * 8);
        c.lineTo(ARENA_W, ARENA_H); c.fill();
        for (let i = 0; i < 9; i++) {
          const x = 40 + R() * (ARENA_W - 80), y = ARENA_H - 14 + R() * 8;
          c.fillStyle = '#3f9a4a'; c.beginPath(); c.arc(x, y, 9, 0.4, TAU - 0.4); c.lineTo(x, y); c.fill();
          if (R() < 0.4) { c.fillStyle = '#ffb3d1'; c.beginPath(); c.arc(x + 2, y - 2, 3, 0, TAU); c.fill(); }
        }
        dots(10, (x, y) => { c.fillStyle = 'rgba(70,140,210,0.35)'; c.beginPath(); c.ellipse(x, y, 24 + R() * 20, 9 + R() * 6, 0, 0, TAU); c.fill(); });
        break;
      }
      case 'league': {
        // championship dirt field: scuffed, stained and pebbly (the chalk lines are worn, see below)
        c.fillStyle = '#8c6e4c'; c.fillRect(0, 0, ARENA_W, ARENA_H);
        dots(150, (x, y) => { c.fillStyle = R() < 0.5 ? 'rgba(58,40,22,0.16)' : 'rgba(186,154,110,0.14)'; c.beginPath(); c.ellipse(x, y, 20 + R() * 70, 10 + R() * 34, R() * 3, 0, TAU); c.fill(); });
        dots(520, (x, y) => { c.fillStyle = R() < 0.6 ? 'rgba(70,50,30,0.55)' : 'rgba(205,180,140,0.6)'; c.fillRect(x, y, 2 + R() * 2, 2 + R() * 2); });
        dots(18, (x, y) => {
          c.strokeStyle = 'rgba(48,34,20,0.45)'; c.lineWidth = 1.5;
          let px = x, py = y; c.beginPath(); c.moveTo(px, py);
          for (let k = 0; k < 5; k++) { px += (R() - 0.5) * 40; py += (R() - 0.5) * 24; c.lineTo(px, py); }
          c.stroke();
        });
        // bleached sun patches
        dots(5, (x, y) => { const g = c.createRadialGradient(x, y, 0, x, y, 140); g.addColorStop(0, 'rgba(230,205,160,0.18)'); g.addColorStop(1, 'rgba(230,205,160,0)'); c.fillStyle = g; c.fillRect(x - 140, y - 140, 280, 280); });
        break;
      }
      case 'ocean': {
        // deep water with patches of halftone dots and streaks of foam
        const deep = c.createLinearGradient(0, 0, ARENA_W, ARENA_H);
        deep.addColorStop(0, '#2659bd'); deep.addColorStop(1, '#183f8f');
        c.fillStyle = deep; c.fillRect(0, 0, ARENA_W, ARENA_H);
        for (let y = 0; y < ARENA_H; y += 9) for (let x = (y / 9) % 2 ? 4.5 : 0; x < ARENA_W; x += 9) {
          const k = Math.sin(x / 150 + 1.3) * Math.cos(y / 120) * 0.5 + 0.5 - 0.4;
          if (k <= 0) continue;
          c.fillStyle = 'rgba(130,180,255,0.32)'; c.beginPath(); c.arc(x, y, Math.min(3.4, k * 6), 0, TAU); c.fill();
        }
        dots(80, (x, y) => { c.fillStyle = 'rgba(225,238,255,0.5)'; c.fillRect(x, y, 10 + R() * 28, 2); });
        break;
      }
      case 'plaza': {
        for (let y = 0; y < ARENA_H; y += 20) {
          const off = (y / 20) % 2 ? 20 : 0;
          for (let x = -off; x < ARENA_W; x += 40) { c.fillStyle = shade('#c8b48c', (R() - 0.5) * 0.12); c.fillRect(x + 1, y + 1, 38, 18); }
        }
        break;
      }
      case 'shrine': {
        // temple courtyard: flagstones under fallen maple leaves, the temple front along the top
        for (let y = 56; y < ARENA_H; y += 50) {
          const off = ((y - 56) / 50) % 2 ? 35 : 0;
          for (let x = -off; x < ARENA_W; x += 70) { c.fillStyle = shade('#c9a77a', (R() - 0.5) * 0.16); c.beginPath(); c.roundRect(x + 2, y + 2, 66, 46, 5); c.fill(); }
        }
        dots(240, (x, y) => {
          c.fillStyle = pick(['#d9542b', '#e8792e', '#f2a93b', '#b8382a']);
          c.save(); c.translate(x, y); c.rotate(R() * TAU);
          for (let k = -1; k <= 1; k++) { c.beginPath(); c.ellipse(0, 0, 5, 2.2, k * 0.9, 0, TAU); c.fill(); }
          c.restore();
        });
        c.fillStyle = '#3a2418'; c.fillRect(0, 0, ARENA_W, 58);                                      // shadowed hall
        for (let x = 24; x < ARENA_W; x += 110) { c.fillStyle = '#b8322a'; c.fillRect(x, 16, 12, 42); } // red pillars
        c.fillStyle = '#4a2e20'; c.fillRect(0, 0, ARENA_W, 18);                                       // roof
        for (let x = 0; x < ARENA_W; x += 12) { c.fillStyle = '#5e3a28'; c.fillRect(x, 0, 6, 16); }
        c.fillStyle = '#9a8468'; c.fillRect(0, 56, ARENA_W, 8);                                       // stone step
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 64, ARENA_W, 5);
        break;
      }
      case 'snow': {
        // packed snow with drifts and icy patches
        dots(18, (x, y) => { c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(x, y, 40 + R() * 60, 14 + R() * 20, 0, 0, TAU); c.fill(); });
        dots(12, (x, y) => { c.fillStyle = 'rgba(140,175,210,0.25)'; c.beginPath(); c.ellipse(x, y, 30 + R() * 40, 10 + R() * 14, 0, 0, TAU); c.fill(); });
        dots(180, (x, y) => { c.fillStyle = 'rgba(120,150,185,0.4)'; c.fillRect(x, y, 2, 2); });
        break;
      }
      case 'volcano': {
        // cooled basalt split by glowing cracks
        dots(26, (x, y) => { c.fillStyle = shade('#4a3a36', (R() - 0.5) * 0.3); c.beginPath(); c.ellipse(x, y, 40 + R() * 50, 20 + R() * 25, R() * 3, 0, TAU); c.fill(); });
        c.lineJoin = 'round';
        dots(20, (x, y) => {
          const pts = []; let px = x, py = y;
          for (let k = 0; k < 6; k++) { pts.push([px, py]); px += (R() - 0.5) * 60; py += (R() - 0.5) * 40; }
          c.strokeStyle = 'rgba(255,110,20,0.35)'; c.lineWidth = 6; strokePts(c, pts);
          c.strokeStyle = '#ffb347'; c.lineWidth = 1.6; strokePts(c, pts);
        });
        dots(140, (x, y) => { c.fillStyle = pick(['#2a201d', '#5e4a44']); c.fillRect(x, y, 3, 2); });
        break;
      }
      case 'gym': {
        const tile = 60;
        for (let y = 0; y < ARENA_H; y += tile) for (let x = 0; x < ARENA_W; x += tile) {
          c.fillStyle = ((x + y) / tile) % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
          c.fillRect(x, y, tile, tile);
        }
        // polished sheen
        const sheen = c.createLinearGradient(0, 0, ARENA_W, ARENA_H);
        sheen.addColorStop(0, 'rgba(255,255,255,0.12)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
        c.fillStyle = sheen; c.fillRect(0, 0, ARENA_W, ARENA_H);
        // emblem
        const col = typeColor(gymType);
        c.save(); c.translate(ARENA_W / 2, ARENA_H / 2);
        c.fillStyle = rgba(col, 0.35); c.beginPath(); c.arc(0, 0, 110, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 110, 0, TAU); c.stroke();
        c.lineWidth = 10; c.beginPath(); c.moveTo(-110, 0); c.lineTo(-36, 0); c.moveTo(36, 0); c.lineTo(110, 0); c.stroke();
        c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill();
        c.restore();
        // corner floodlights
        for (const [x, y] of [[0, 0], [ARENA_W, 0], [0, ARENA_H], [ARENA_W, ARENA_H]]) {
          const g = c.createRadialGradient(x, y, 0, x, y, 260);
          g.addColorStop(0, 'rgba(255,250,220,0.28)'); g.addColorStop(1, 'rgba(255,250,220,0)');
          c.fillStyle = g; c.fillRect(0, 0, ARENA_W, ARENA_H);
        }
        break;
      }
    }

    // gyms and the League: spectator stands along the top edge
    if (!stadium && (isGym || th.name === 'league')) {
      const sg = c.createLinearGradient(0, 0, 0, 44);
      sg.addColorStop(0, '#0c0e16'); sg.addColorStop(1, '#22283a');
      c.fillStyle = sg; c.fillRect(0, 0, ARENA_W, 44);
      c.fillStyle = 'rgba(255,255,255,0.06)';
      for (let y = 12; y < 44; y += 11) c.fillRect(0, y, ARENA_W, 2);
      c.fillStyle = isGym ? typeColor(gymType) : '#c9a227';
      c.fillRect(0, 42, ARENA_W, 4);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 46, ARENA_W, 6);
    }
    // battle-court chalk: border, halfway line, centre circle, team spawn rings
    // (in stadiums the chalk is drawn on its own layer and scuffed, so it looks played on)
    const worn = stadium && floor !== 'ocean';
    const chalk = worn ? document.createElement('canvas') : cv;
    if (worn) { chalk.width = cv.width; chalk.height = cv.height; }
    const k2 = worn ? chalk.getContext('2d') : c;
    if (worn) k2.scale(S, S);
    k2.strokeStyle = 'rgba(255,255,255,0.55)'; k2.lineWidth = 4;
    k2.strokeRect(10, 10, ARENA_W - 20, ARENA_H - 20);
    k2.beginPath(); k2.moveTo(ARENA_W / 2, 10); k2.lineTo(ARENA_W / 2, ARENA_H - 10); k2.stroke();
    if (!isGym || worn) { k2.beginPath(); k2.arc(ARENA_W / 2, ARENA_H / 2, 70, 0, TAU); k2.stroke(); }
    if (worn) {
      k2.strokeStyle = 'rgba(255,255,255,0.75)';
      for (const x of [10, ARENA_W - 10]) { k2.beginPath(); k2.arc(x, ARENA_H / 2, 120, x < ARENA_W / 2 ? -Math.PI / 2 : Math.PI / 2, x < ARENA_W / 2 ? Math.PI / 2 : Math.PI * 1.5); k2.stroke(); }
      k2.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) { k2.fillStyle = `rgba(0,0,0,${0.3 + R() * 0.7})`; k2.beginPath(); k2.ellipse(R() * ARENA_W, R() * ARENA_H, 4 + R() * 22, 3 + R() * 10, R() * 3, 0, TAU); k2.fill(); }
      c.globalAlpha = 0.85; c.drawImage(chalk, 0, 0, ARENA_W, ARENA_H); c.globalAlpha = 1;
    }
    for (const [x, col] of [[180, '#4aa3ff'], [ARENA_W - 180, '#ff5a5a']]) {
      c.fillStyle = rgba(col, 0.12); c.strokeStyle = rgba(col, 0.55); c.lineWidth = 3;
      c.beginPath(); c.ellipse(x, ARENA_H / 2 + 24, 60, 22, 0, 0, TAU); c.fill(); c.stroke();
    }
    // raised rim
    c.strokeStyle = stadium ? '#1b2033' : rgba(/^#/.test(th.edge) ? th.edge : '#333333', 0.9); c.lineWidth = 10;
    c.strokeRect(0, 0, ARENA_W, ARENA_H);
    // vignette
    const vg = c.createRadialGradient(ARENA_W / 2, ARENA_H / 2, ARENA_H * 0.35, ARENA_W / 2, ARENA_H / 2, ARENA_W * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = vg; c.fillRect(0, 0, ARENA_W, ARENA_H);
    return { canvas: cv, name: th.name, water: floor === 'ocean', out: stadium ? '#0b0e18' : th.out, accent: isGym ? typeColor(gymType) : th.name === 'league' ? '#ffd700' : '#ffffff' };
  }

  // ---------- the per-battle effects system ----------
  class BattleFx {
    // opts.dark / opts.warm: time-of-day lighting for outdoor battles
    constructor(theme, opts = {}) {
      this.theme = theme;
      this.arena = buildArena(theme, !!opts.stadium);
      // gym / tournament battles: stands full of people around the field (opts.stadium may name the accent colour)
      this.stadium = opts.stadium ? PG.Stadium.create(typeof opts.stadium === 'string' ? opts.stadium : this.arena.accent) : null;
      this.dark = opts.dark || 0;
      this.warm = opts.warm || 0;
      this.cheerT = 0;
      this.live = buildLive(theme, this.arena, !!opts.stadium);
      this.backdrop = pbrankedBackdrop(theme);
      // Ảnh pbranked đã có cảnh vật riêng: bỏ cỏ, bụi cây, đá... vẽ thêm của sàn cũ, chỉ giữ pháo hoa của League
      if (this.backdrop) this.live.items = this.live.items.filter(it => it.k === 'pyro');
      // outdoor battles: onlookers on a bench below the field (stadiums have stands; nobody watches out at sea)
      this.spectators = null;
      if (!opts.stadium && this.arena.name !== 'ocean') {
        this.spectators = [];
        for (let x = 26; x < ARENA_W - 20; x += rand(30, 44)) if (Math.random() > 0.2) this.spectators.push({ key: pick(PG.TRAINERS).key, x, ph: rand(0, 6) });
      }
      this.ghosts = [];   // dash afterimages
      this.shakeAmt = 0;
      this.flash = null;  // { color, a }
      this.hitStop = 0;
      this.time = 0;
      this.ambient = [];
      const kind = AMBIENT[this.arena.name];
      for (let i = 0; i < 22; i++) this.ambient.push(this.newAmbient(kind, true));
      // Hạt, ánh sáng và vết trên sàn của hiệu ứng chiêu (move-effects.js)
      this.initMoveFx();
    }

    // ---------- core ----------
    shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
    screenFlash(color, a) { this.flash = { color, a }; }

    update(dt) {
      this.time += dt;
      this.updateMoveFx(dt);
      for (const g of this.ghosts) g.t -= dt;
      this.ghosts = this.ghosts.filter(g => g.t > 0);
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 40);
      if (this.flash) { this.flash.a -= dt * 2.5; if (this.flash.a <= 0) this.flash = null; }
      this.hitStop = Math.max(0, this.hitStop - dt);
      this.cheerT = Math.max(0, this.cheerT - dt);
      const kind = AMBIENT[this.arena.name];
      for (const m of this.ambient) {
        m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt;
        if (kind === 'firefly') { m.vx += Math.sin(m.t * 1.7 + m.s) * 12 * dt; m.vy += Math.cos(m.t * 1.3 + m.s) * 12 * dt; }
        if (m.x < -20 || m.x > ARENA_W + 20 || m.y < -20 || m.y > ARENA_H + 20) Object.assign(m, this.newAmbient(kind, false));
      }
    }

    newAmbient(kind, anywhere) {
      const x = anywhere ? Math.random() * ARENA_W : -10, y = Math.random() * ARENA_H;
      const s = Math.random() * 10;
      switch (kind) {
        case 'petal':   return { kind, x, y, vx: rand(20, 45), vy: rand(4, 16), t: 0, s, color: pick(['#ffd1e8', '#fff', '#ffe9a8']) };
        case 'firefly': return { kind, x: Math.random() * ARENA_W, y, vx: rand(-10, 10), vy: rand(-10, 10), t: 0, s, color: '#e9ff8a' };
        case 'spray':   return { kind, x, y, vx: rand(60, 110), vy: rand(-4, 4), t: 0, s, color: '#ffffff' };
        case 'dust':    return { kind, x, y, vx: rand(10, 30), vy: rand(-6, 6), t: 0, s, color: '#e8dcc0' };
        case 'maple':   return { kind, x, y, vx: rand(15, 35), vy: rand(15, 30), t: 0, s, color: pick(['#e8622c', '#f39c32', '#c8402a', '#f5c242']) };
        case 'snow':    return { kind, x: Math.random() * ARENA_W, y: anywhere ? y : -10, vx: rand(-12, 12), vy: rand(25, 55), t: 0, s, color: '#ffffff' };
        default:        return { kind, x: Math.random() * ARENA_W, y: anywhere ? y : ARENA_H + 10, vx: rand(-5, 5), vy: rand(-30, -12), t: 0, s, color: kind === 'ember' ? pick(['#ff8c00', '#ffd23f']) : this.arena.accent };
      }
    }

    // ---------- drawing ----------
    shakeOffset() {
      if (this.shakeAmt <= 0) return [0, 0];
      return [rand(-this.shakeAmt, this.shakeAmt) * 0.6, rand(-this.shakeAmt, this.shakeAmt) * 0.6];
    }

    drawArena(ctx) {
      // Trong lúc ảnh pbranked còn đang tải thì tạm vẽ sàn cũ
      const backdropReady = this.backdrop && this.backdrop.complete && this.backdrop.naturalWidth > 0;
      ctx.drawImage(backdropReady ? this.backdrop : this.arena.canvas, 0, 0, ARENA_W, ARENA_H);
      drawLive(ctx, this.live, this.time, this);
      this.drawSpectators(ctx);
    }

    // Onlookers seated behind a bench back below the field, seen from behind (back frame of a trainer sheet).
    // They fidget, and jump up when the crowd cheers.
    drawSpectators(ctx) {
      if (!this.spectators) return;
      const y = ARENA_H, cheer = Math.min(1, this.cheerT);
      ctx.save(); ctx.imageSmoothingEnabled = false;
      for (const s of this.spectators) {
        const img = PG.trainerImg(s.key);
        if (!img) continue;
        const bob = Math.abs(Math.sin(this.time * (1.5 + cheer * 10) + s.ph)) * (1 + cheer * 6);
        ctx.drawImage(img, 9 * 32, 0, 32, 26, s.x - 32, y - 8 - bob, 64, 52);
      }
      ctx.restore();
      ctx.fillStyle = '#5e3f27'; ctx.fillRect(0, y + 36, ARENA_W, 10);  // bench back, hiding their legs
      ctx.fillStyle = '#8a6240'; ctx.fillRect(0, y + 36, ARENA_W, 2);
      ctx.fillStyle = '#3e2a1a'; ctx.fillRect(0, y + 46, ARENA_W, 5);   // seat and legs
      for (let x = 40; x < ARENA_W; x += 160) ctx.fillRect(x, y + 46, 8, SPECT_H - 46);
      if (this.dark > 0.03) { ctx.fillStyle = `rgba(10,18,48,${Math.min(0.6, this.dark * 1.15)})`; ctx.fillRect(0, y, ARENA_W, SPECT_H); }
    }

    // The crowd roars on big moments (super-effective hits, KOs, ultimates).
    cheer(amount = 0.6) {
      if (!this.live.crowd && !this.stadium && !this.spectators) return;
      this.cheerT = Math.min(2.5, this.cheerT + amount * 2);
      if (amount >= 0.6 && (this.live.crowd || this.stadium)) this.confetti(18);
      PG.Audio.sfx('cheer', amount);
    }

    // Night / dusk lighting for outdoor battles: darken the ground but keep a spotlight on each fighter.
    drawLighting(ctx, fighters) {
      if (this.warm > 0.01) {
        ctx.save(); ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = `rgba(255,140,60,${this.warm * 1.4})`; ctx.fillRect(0, 0, ARENA_W, ARENA_H); ctx.restore();
      }
      if (this.dark < 0.03) return;
      const lc = this.lightCv || (this.lightCv = document.createElement('canvas'));
      lc.width = ARENA_W / 2; lc.height = ARENA_H / 2;
      const g = lc.getContext('2d');
      g.fillStyle = `rgba(10,18,48,${Math.min(0.6, this.dark * 1.15)})`; g.fillRect(0, 0, lc.width, lc.height);
      g.globalCompositeOperation = 'destination-out';
      for (const f of fighters) {
        if (!f || f.mon.fainted) continue;
        const gr = g.createRadialGradient(f.x / 2, (f.y + 10) / 2, 4, f.x / 2, (f.y + 10) / 2, 70);
        gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(f.x / 2, (f.y + 10) / 2, 70, 0, TAU); g.fill();
      }
      ctx.drawImage(lc, 0, 0, ARENA_W, ARENA_H);
      // moonlight from the top-right corner
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const mg = ctx.createRadialGradient(ARENA_W - 60, -40, 10, ARENA_W - 60, -40, 520);
      mg.addColorStop(0, `rgba(150,180,255,${0.22 * this.dark * 2})`); mg.addColorStop(1, 'rgba(150,180,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      ctx.restore();
    }

    drawAmbient(ctx) {
      if (this.arena.name === 'league') {
        // two sweeping stadium spotlights
        ctx.globalCompositeOperation = 'lighter';
        for (const [sx, ph] of [[60, 0], [ARENA_W - 60, Math.PI]]) {
          const a = Math.PI / 2 + Math.sin(this.time * 0.6 + ph) * 0.55;
          const ex = sx + Math.cos(a) * 700, ey = -40 + Math.sin(a) * 700;
          const g = ctx.createLinearGradient(sx, -40, ex, ey);
          g.addColorStop(0, 'rgba(255,240,190,0.34)'); g.addColorStop(1, 'rgba(255,240,190,0)');
          ctx.fillStyle = g;
          const nx = -Math.sin(a), ny = Math.cos(a);
          ctx.beginPath(); ctx.moveTo(sx - nx * 6, -40 - ny * 6); ctx.lineTo(ex - nx * 120, ey - ny * 120); ctx.lineTo(ex + nx * 120, ey + ny * 120); ctx.lineTo(sx + nx * 6, -40 + ny * 6); ctx.closePath(); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      for (const m of this.ambient) {
        if (m.kind === 'firefly' || m.kind === 'sparkle' || m.kind === 'ember') {
          const a = 0.35 + 0.35 * Math.sin(m.t * 3 + m.s);
          ctx.globalCompositeOperation = 'lighter';
          glow(ctx, m.x, m.y, 7, m.color, a);
          ctx.globalCompositeOperation = 'source-over';
        } else if (m.kind === 'petal' || m.kind === 'maple') {
          ctx.fillStyle = rgba(m.color, 0.8);
          ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.t * 2 + m.s); ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 2, 0, 0, TAU); ctx.fill(); ctx.restore();
        } else if (m.kind === 'snow') {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath(); ctx.arc(m.x + Math.sin(m.t * 2 + m.s) * 6, m.y, 2.4, 0, TAU); ctx.fill();
        } else if (m.kind === 'spray') {
          ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - 18, m.y); ctx.stroke();
        } else {
          ctx.fillStyle = rgba(m.color, 0.35);
          ctx.beginPath(); ctx.arc(m.x, m.y, 2, 0, TAU); ctx.fill();
        }
      }
    }

    drawGhosts(ctx) {
      for (const g of this.ghosts) {
        ctx.globalAlpha = 0.35 * (g.t / g.max);
        PG.drawMon(ctx, g.species, g.x, g.y - 8, 96, g.flip);
      }
      ctx.globalAlpha = 1;
    }

    drawFlash(ctx) {
      if (!this.flash) return;
      ctx.fillStyle = rgba(this.flash.color, this.flash.a);
      ctx.fillRect(-50, -50, ARENA_W + 100, ARENA_H + 100);
    }
  }

  // ---------- live arena decor ----------
  // Precomputed (seeded) decor for each arena; drawLive animates it every frame.
  function buildLive(theme, arena, stadium) {
    const R = seeded(hashStr(theme + ':live'));
    const isGym = theme.startsWith('gym:'), type = isGym ? theme.slice(4) : null;
    const L = { name: arena.name, type, items: [] };
    const rand = (a, b) => a + R() * (b - a);
    if (!stadium && (isGym || arena.name === 'league')) {
      L.crowd = [];
      const cols = ['#e2524a', '#3d7be0', '#f5b800', '#7be07b', '#b28cff', '#ffffff', '#ff9ec7', '#6bc5ff'];
      for (let row = 0; row < 3; row++) for (let x = 8 + row * 6; x < ARENA_W; x += 13 + R() * 5) {
        L.crowd.push({ x, y: 13 + row * 11, c: cols[Math.floor(R() * cols.length)], ph: R() * 6, sp: 3 + R() * 3, sign: R() < 0.12 });
      }
      L.banners = [];
      for (let i = 0; i < 7; i++) L.banners.push({ x: 70 + i * ((ARENA_W - 140) / 6), ph: R() * 6 });
    }
    const edge = (n, f) => { for (let i = 0; i < n; i++) f(i); };
    switch (isGym ? type : arena.name) {
      // ---- outdoor arenas ----
      case 'meadow': case 'plaza':
        edge(70, () => L.items.push({ k: 'blade', x: R() * ARENA_W, y: R() < 0.5 ? rand(14, 30) : rand(ARENA_H - 22, ARENA_H - 8), h: rand(10, 20), ph: R() * 6, c: R() < 0.5 ? '#3f8f3d' : '#6cbf54' }));
        edge(8, () => L.items.push({ k: 'bush', x: R() < 0.5 ? rand(10, 60) : rand(ARENA_W - 60, ARENA_W - 10), y: rand(60, ARENA_H - 60), r: rand(18, 30), ph: R() * 6 }));
        break;
      case 'forest':
        edge(5, (i) => L.items.push({ k: 'ray', x: 120 + i * 170 + rand(-40, 40), w: rand(40, 80), ph: R() * 6 }));
        edge(50, () => L.items.push({ k: 'blade', x: R() * ARENA_W, y: R() < 0.5 ? rand(18, 34) : rand(ARENA_H - 24, ARENA_H - 10), h: rand(10, 18), ph: R() * 6, c: '#2f6b33' }));
        break;
      case 'beach':
        L.items.push({ k: 'waves' });
        break;
      case 'lake':
        L.items.push({ k: 'lakeshine' });
        edge(16, () => L.items.push({ k: 'reed', x: R() * ARENA_W, y: ARENA_H - rand(26, 34), h: rand(18, 30), ph: R() * 6 }));
        break;
      case 'mountain':
        edge(7, () => L.items.push({ k: 'crag', x: R() < 0.5 ? rand(0, 40) : rand(ARENA_W - 40, ARENA_W), y: rand(40, ARENA_H - 30), r: rand(20, 36) }));
        break;
      case 'shrine':
        for (const [x, y] of [[90, 112], [ARENA_W - 90, 112], [90, ARENA_H - 64], [ARENA_W - 90, ARENA_H - 64]]) L.items.push({ k: 'lantern', x, y, ph: R() * 6 });
        for (const x of [30, ARENA_W - 30]) L.items.push({ k: 'mapletree', x, y: ARENA_H - 8, r: 34, ph: R() * 6 });
        break;
      case 'snow':
        edge(40, () => L.items.push({ k: 'sparkle', x: R() * ARENA_W, y: rand(20, ARENA_H - 10), ph: R() * 6 }));
        edge(6, () => L.items.push({ k: 'crag', x: R() < 0.5 ? rand(0, 40) : rand(ARENA_W - 40, ARENA_W), y: rand(40, ARENA_H - 30), r: rand(20, 32), snow: true }));
        break;
      case 'volcano':
        edge(6, (i) => L.items.push({ k: 'lava', x: i < 3 ? rand(40, 110) : rand(ARENA_W - 110, ARENA_W - 40), y: 90 + (i % 3) * rand(120, 150), rx: rand(26, 40), ry: rand(12, 18), ph: R() * 6 }));
        edge(5, () => L.items.push({ k: 'crag', x: R() < 0.5 ? rand(0, 40) : rand(ARENA_W - 40, ARENA_W), y: rand(40, ARENA_H - 30), r: rand(20, 32) }));
        break;
      case 'ocean':
        // floating Poké Ball rafts, bobbing buoys and foam streaks drifting past
        for (const [x, y, r] of [[118, 92, 54], [ARENA_W - 128, ARENA_H - 86, 60], [ARENA_W - 104, 74, 38]]) L.items.push({ k: 'raft', x, y, r, ph: R() * 6 });
        edge(7, (i) => L.items.push({ k: 'buoy', x: rand(40, ARENA_W - 40), y: i % 2 ? rand(30, 110) : rand(ARENA_H - 110, ARENA_H - 30), ph: R() * 6 }));
        edge(28, () => L.items.push({ k: 'streak', x: R() * ARENA_W, y: R() * ARENA_H, w: rand(14, 44), sp: rand(12, 34) }));
        break;
      // ---- gyms by type ----
      case 'fire': {
        // glowing lava pools hugging the edges, clear of the fighting lanes
        edge(6, (i) => L.items.push({ k: 'lava', x: i < 3 ? rand(40, 110) : rand(ARENA_W - 110, ARENA_W - 40), y: 120 + (i % 3) * rand(110, 140), rx: rand(26, 40), ry: rand(12, 18), ph: R() * 6 }));
        edge(4, (i) => L.items.push({ k: 'torch', x: i < 2 ? 26 : ARENA_W - 26, y: i % 2 ? ARENA_H - 40 : 80 }));
        break;
      }
      case 'water':
        // floating Poké Ball rafts, bobbing buoys and foam streaks drifting past
        for (const [x, y, r] of [[118, 92, 54], [ARENA_W - 128, ARENA_H - 86, 60], [ARENA_W - 104, 74, 38]]) L.items.push({ k: 'raft', x, y, r, ph: R() * 6 });
        edge(7, (i) => L.items.push({ k: 'buoy', x: rand(40, ARENA_W - 40), y: i % 2 ? rand(30, 110) : rand(ARENA_H - 110, ARENA_H - 30), ph: R() * 6 }));
        edge(28, () => L.items.push({ k: 'streak', x: R() * ARENA_W, y: R() * ARENA_H, w: rand(14, 44), sp: rand(12, 34) }));
        break;
      case 'electric': {
        edge(8, () => { const pts = [[R() < 0.5 ? 0 : ARENA_W, rand(70, ARENA_H - 20)]]; for (let k = 0; k < 5; k++) { const [x, y] = pts[pts.length - 1]; pts.push(k % 2 ? [x, y + rand(-80, 80)] : [x + (x < ARENA_W / 2 ? 1 : -1) * rand(50, 140), y]); } L.items.push({ k: 'circuit', pts, ph: R() }); });
        break;
      }
      case 'ice':
        edge(40, () => L.items.push({ k: 'sparkle', x: R() * ARENA_W, y: rand(60, ARENA_H - 10), ph: R() * 6 }));
        edge(8, () => L.items.push({ k: 'frost', x: R() * ARENA_W, y: rand(70, ARENA_H - 20), r: rand(30, 70) }));
        break;
      case 'ghost': case 'dark':
        edge(10, () => L.items.push({ k: 'fog', x: R() * ARENA_W, y: rand(70, ARENA_H), r: rand(70, 140), sp: rand(6, 16), ph: R() * 6 }));
        edge(6, (i) => L.items.push({ k: 'candle', x: i < 3 ? 20 : ARENA_W - 20, y: 90 + (i % 3) * 170, ph: R() * 6 }));
        break;
      case 'poison':
        edge(4, (i) => L.items.push({ k: 'vat', x: i % 2 ? ARENA_W - 40 : 40, y: i < 2 ? 90 : ARENA_H - 50, ph: R() * 6 }));
        break;
      case 'psychic':
        L.items.push({ k: 'runes' });
        break;
      case 'grass': case 'bug':
        edge(10, (i) => L.items.push({ k: 'planter', x: i < 5 ? 18 : ARENA_W - 18, y: 80 + (i % 5) * 100, ph: R() * 6 }));
        break;
      case 'steel':
        edge(4, (i) => L.items.push({ k: 'gear', x: i % 2 ? ARENA_W - 34 : 34, y: i < 2 ? 88 : ARENA_H - 40, r: rand(22, 30), dir: i % 2 ? 1 : -1 }));
        break;
      case 'flying':
        edge(5, () => L.items.push({ k: 'cloud', y: rand(80, ARENA_H - 60), sp: rand(18, 40), ph: R() * ARENA_W, r: rand(60, 110) }));
        break;
      case 'dragon':
        edge(4, (i) => L.items.push({ k: 'torch', x: i < 2 ? 26 : ARENA_W - 26, y: i % 2 ? ARENA_H - 40 : 80, col: '#b28cff' }));
        edge(2, (i) => L.items.push({ k: 'statue', x: i ? ARENA_W - 60 : 60, y: ARENA_H / 2 }));
        break;
      case 'ground': case 'rock':
        edge(6, () => L.items.push({ k: 'crag', x: R() < 0.5 ? rand(0, 40) : rand(ARENA_W - 40, ARENA_W), y: rand(70, ARENA_H - 30), r: rand(18, 30) }));
        break;
      case 'fighting':
        L.items.push({ k: 'mats' });
        break;
    }
    if (arena.name === 'league') L.items.push({ k: 'pyro' });
    return L;
  }

  function drawLive(ctx, L, t, fx) {
    for (const it of L.items) {
      switch (it.k) {
        case 'blade': {
          const sw = Math.sin(t * 2 + it.ph) * 3;
          ctx.strokeStyle = it.c; ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(it.x, it.y); ctx.quadraticCurveTo(it.x + sw * 0.4, it.y - it.h * 0.6, it.x + sw, it.y - it.h); ctx.stroke();
          ctx.lineCap = 'butt';
          break;
        }
        case 'bush': {
          const b = Math.sin(t * 1.5 + it.ph) * 1.5;
          ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(it.x, it.y + it.r * 0.7, it.r, it.r * 0.35, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#3f8f3d'; ctx.beginPath(); ctx.arc(it.x + b, it.y, it.r, 0, TAU); ctx.fill();
          ctx.fillStyle = '#5aae4c'; ctx.beginPath(); ctx.arc(it.x - it.r * 0.3 + b, it.y - it.r * 0.3, it.r * 0.6, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ff9ec7'; ctx.beginPath(); ctx.arc(it.x + it.r * 0.3 + b, it.y - it.r * 0.2, 3, 0, TAU); ctx.arc(it.x - it.r * 0.1 + b, it.y + it.r * 0.3, 3, 0, TAU); ctx.fill();
          break;
        }
        case 'ray': {
          const a = 0.07 + 0.05 * Math.sin(t * 0.6 + it.ph);
          const g = ctx.createLinearGradient(it.x, 0, it.x + 160, ARENA_H);
          g.addColorStop(0, `rgba(255,250,200,${a})`); g.addColorStop(1, 'rgba(255,250,200,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(it.x, 0); ctx.lineTo(it.x + it.w, 0); ctx.lineTo(it.x + it.w + 200, ARENA_H); ctx.lineTo(it.x + 200, ARENA_H); ctx.closePath(); ctx.fill();
          break;
        }
        case 'waves': {
          for (let i = 0; i < 2; i++) {
            const k = (t * 0.25 + i * 0.5) % 1, y = 22 + Math.sin(k * Math.PI) * 18;
            ctx.strokeStyle = `rgba(255,255,255,${0.7 * Math.sin(k * Math.PI)})`; ctx.lineWidth = 3;
            ctx.beginPath(); for (let x = 0; x <= ARENA_W; x += 15) ctx.lineTo(x, y + Math.sin(x / 55 + i) * 8); ctx.stroke();
          }
          break;
        }
        case 'lakeshine': {
          ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
          for (let i = 0; i < 10; i++) { const x = ((i * 97 + t * 20) % (ARENA_W + 60)) - 30, y = ARENA_H - 18 + Math.sin(t * 2 + i) * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18, y); ctx.stroke(); }
          break;
        }
        case 'reed': {
          const sw = Math.sin(t * 1.8 + it.ph) * 3;
          ctx.strokeStyle = '#4f7d36'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(it.x, it.y + it.h); ctx.quadraticCurveTo(it.x + sw * 0.5, it.y + it.h * 0.4, it.x + sw, it.y); ctx.stroke();
          ctx.fillStyle = '#7a5530'; ctx.beginPath(); ctx.ellipse(it.x + sw, it.y + 4, 2.5, 6, 0, 0, TAU); ctx.fill();
          break;
        }
        case 'crag': {
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(it.x + 4, it.y + it.r * 0.6, it.r, it.r * 0.35, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#7d715e'; ctx.beginPath(); ctx.moveTo(it.x - it.r, it.y + it.r * 0.5); ctx.lineTo(it.x - it.r * 0.5, it.y - it.r * 0.6); ctx.lineTo(it.x + it.r * 0.2, it.y - it.r); ctx.lineTo(it.x + it.r, it.y + it.r * 0.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = it.snow ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.moveTo(it.x - it.r * 0.5, it.y - it.r * 0.6); ctx.lineTo(it.x + it.r * 0.2, it.y - it.r); ctx.lineTo(it.x, it.y - it.r * 0.2); ctx.closePath(); ctx.fill();
          break;
        }
        case 'lantern': {
          // stone lantern with a flickering light
          const fl = 1 + Math.sin(t * 9 + it.ph) * 0.12;
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(it.x + 3, it.y + 30, 16, 5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#8d8578'; ctx.fillRect(it.x - 5, it.y + 4, 10, 24); ctx.fillRect(it.x - 12, it.y + 26, 24, 5);
          ctx.fillStyle = '#a39b8c'; ctx.fillRect(it.x - 10, it.y - 12, 20, 16);
          ctx.fillStyle = '#6f685c'; ctx.beginPath(); ctx.moveTo(it.x - 16, it.y - 12); ctx.lineTo(it.x + 16, it.y - 12); ctx.lineTo(it.x, it.y - 26); ctx.closePath(); ctx.fill();
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          glow(ctx, it.x, it.y - 4, 34 * fl, '#ffb347', 0.4);
          ctx.fillStyle = '#ffd27a'; ctx.fillRect(it.x - 5, it.y - 8, 10, 8);
          ctx.restore();
          break;
        }
        case 'mapletree': {
          const sw = Math.sin(t * 1.2 + it.ph) * 2;
          ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(it.x, it.y, it.r * 1.1, it.r * 0.35, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#5a3a26'; ctx.fillRect(it.x - 5, it.y - it.r * 0.8, 10, it.r * 0.8);
          for (const [dx, dy, k, col] of [[-0.5, -1, 0.7, '#c8402a'], [0.5, -1.1, 0.7, '#e8792e'], [0, -1.5, 0.8, '#f2a93b']]) {
            ctx.fillStyle = col; ctx.beginPath(); ctx.arc(it.x + dx * it.r + sw, it.y + dy * it.r, it.r * k, 0, TAU); ctx.fill();
          }
          break;
        }
        case 'streak': {
          const x = ((it.x + t * it.sp) % (ARENA_W + 60)) - 30;
          ctx.fillStyle = 'rgba(225,238,255,0.55)'; ctx.fillRect(x, it.y, it.w, 2);
          break;
        }
        case 'raft': {
          const b = Math.sin(t * 1.6 + it.ph) * 2, x = it.x, y = it.y + b, rx = it.r, ry = it.r * 0.55;
          ctx.strokeStyle = 'rgba(200,225,255,0.35)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(x, it.y + 8, rx * 1.18 + Math.sin(t * 2 + it.ph) * 3, ry * 1.2, 0, 0, TAU); ctx.stroke();
          ctx.fillStyle = 'rgba(8,24,60,0.4)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 9, rx, ry, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#6b4426'; ctx.beginPath(); ctx.ellipse(x, y + 5, rx, ry, 0, 0, TAU); ctx.fill();   // side of the raft
          ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.clip();
          ctx.fillStyle = '#9a6a3c'; ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
          for (let py = y - ry; py < y + ry; py += 8) { ctx.fillStyle = '#b07d4a'; ctx.fillRect(x - rx, py, rx * 2, 5); ctx.fillStyle = '#6b4426'; ctx.fillRect(x - rx, py + 6, rx * 2, 1.5); }
          ctx.strokeStyle = 'rgba(240,215,180,0.7)'; ctx.lineWidth = 2;   // Poké Ball emblem
          ctx.beginPath(); ctx.ellipse(x, y, rx * 0.36, ry * 0.36, 0, 0, TAU); ctx.moveTo(x - rx * 0.36, y); ctx.lineTo(x + rx * 0.36, y); ctx.stroke();
          ctx.fillStyle = 'rgba(240,215,180,0.7)'; ctx.beginPath(); ctx.ellipse(x, y, 5, 3, 0, 0, TAU); ctx.fill();
          ctx.restore();
          for (let i = 0; i < 22; i++) {                     // red-and-white checked rim
            ctx.strokeStyle = i % 2 ? '#ffffff' : '#d93a3a'; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.ellipse(x, y, rx - 2, ry - 2, 0, (i / 22) * TAU, ((i + 1) / 22) * TAU); ctx.stroke();
          }
          break;
        }
        case 'buoy': {
          const b = Math.sin(t * 2.2 + it.ph) * 2.5, x = it.x, y = it.y + b;
          ctx.strokeStyle = 'rgba(200,225,255,0.4)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(x, it.y + 6, 11 + Math.sin(t * 3 + it.ph) * 2, 4, 0, 0, TAU); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
          ctx.fillStyle = '#d93a3a'; ctx.beginPath(); ctx.arc(x, y, 7, Math.PI, 0); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x - 4, y - 5, 2, 2);
          break;
        }
        case 'swell': {
          ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3;
          for (let i = 0; i < 6; i++) { const y = ((i * 100 + t * 25) % (ARENA_H + 40)) - 20; ctx.beginPath(); for (let x = 0; x <= ARENA_W; x += 14) ctx.lineTo(x, y + Math.sin(x / 50 + t + i) * 7); ctx.stroke(); }
          break;
        }
        case 'lava': {
          const a = 0.7 + 0.3 * Math.sin(t * 2.2 + it.ph);
          ctx.fillStyle = 'rgba(40,14,6,0.75)';                       // scorched rocky rim
          ctx.beginPath(); ctx.ellipse(it.x, it.y, it.rx + 7, it.ry + 5, 0, 0, Math.PI * 2); ctx.fill();
          const g = ctx.createRadialGradient(it.x, it.y, 2, it.x, it.y, it.rx);
          g.addColorStop(0, `rgba(255,236,150,${a})`); g.addColorStop(0.45, `rgba(255,140,30,${a})`); g.addColorStop(1, 'rgba(190,40,10,0.95)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(it.x, it.y, it.rx, it.ry, 0, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.globalCompositeOperation = 'lighter';       // heat glow
          ctx.fillStyle = `rgba(255,100,20,${0.12 * a})`;
          ctx.beginPath(); ctx.ellipse(it.x, it.y, it.rx * 1.8, it.ry * 2.2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          const b = (t * 0.7 + it.ph) % 1;                             // a bubble that swells and pops
          ctx.strokeStyle = `rgba(255,230,160,${0.8 * (1 - b)})`; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(it.x + Math.sin(it.ph * 7) * it.rx * 0.4, it.y, 2 + b * 5, 0, Math.PI * 2); ctx.stroke();
          if (Math.random() < 0.03) fx.emberAt(it.x + (Math.random() - 0.5) * it.rx, it.y);
          break;
        }
        case 'torch': {
          const fl = 1 + Math.sin(t * 13 + it.x) * 0.15, col = it.col || '#ff8c00';
          ctx.fillStyle = '#3a3040'; ctx.fillRect(it.x - 4, it.y, 8, 22);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          glow(ctx, it.x, it.y - 6, 40, col, 0.45);
          ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(it.x, it.y - 6, 7 * fl, 13 * fl, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.ellipse(it.x, it.y - 3, 3, 6 * fl, 0, 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        case 'lane':
          ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; ctx.setLineDash([18, 12]); ctx.lineDashOffset = -t * 20;
          ctx.beginPath(); ctx.moveTo(14, it.y); ctx.lineTo(ARENA_W - 14, it.y); ctx.stroke(); ctx.setLineDash([]);
          break;
        case 'ripple': {
          const k = (t * 0.4 + it.ph) % 1;
          ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - k)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(it.x, it.y, 6 + k * 50, (6 + k * 50) * 0.5, 0, 0, TAU); ctx.stroke();
          break;
        }
        case 'circuit': {
          ctx.strokeStyle = 'rgba(30,30,0,0.35)'; ctx.lineWidth = 4; ctx.beginPath(); it.pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.stroke();
          ctx.strokeStyle = 'rgba(248,208,48,0.35)'; ctx.lineWidth = 2; ctx.stroke();
          // a pulse travelling along the line
          let total = 0; const segs = [];
          for (let i = 1; i < it.pts.length; i++) { const d = Math.hypot(it.pts[i][0] - it.pts[i - 1][0], it.pts[i][1] - it.pts[i - 1][1]); segs.push(d); total += d; }
          let pos = ((t * 0.35 + it.ph) % 1) * total;
          for (let i = 1; i < it.pts.length; i++) {
            if (pos <= segs[i - 1]) { const k = pos / segs[i - 1]; const x = it.pts[i - 1][0] + (it.pts[i][0] - it.pts[i - 1][0]) * k, y = it.pts[i - 1][1] + (it.pts[i][1] - it.pts[i - 1][1]) * k; ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, 14, '#f8d030', 0.9); ctx.restore(); break; }
            pos -= segs[i - 1];
          }
          break;
        }
        case 'sparkle': {
          const tw = Math.pow(Math.max(0, Math.sin(t * 2.5 + it.ph)), 8);
          if (tw > 0.05) { ctx.fillStyle = `rgba(255,255,255,${tw})`; ctx.fillRect(it.x - 4, it.y - 0.75, 8, 1.5); ctx.fillRect(it.x - 0.75, it.y - 4, 1.5, 8); }
          break;
        }
        case 'frost': {
          const g = ctx.createRadialGradient(it.x, it.y, 2, it.x, it.y, it.r);
          g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(it.x, it.y, it.r, it.r * 0.6, 0, 0, TAU); ctx.fill();
          break;
        }
        case 'fog': {
          const x = ((it.x + t * it.sp) % (ARENA_W + it.r * 2)) - it.r;
          const g = ctx.createRadialGradient(x, it.y, 4, x, it.y, it.r);
          g.addColorStop(0, `rgba(170,150,210,${0.12 + 0.05 * Math.sin(t + it.ph)})`); g.addColorStop(1, 'rgba(170,150,210,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, it.y, it.r, it.r * 0.45, 0, 0, TAU); ctx.fill();
          break;
        }
        case 'candle': {
          const fl = 1 + Math.sin(t * 11 + it.ph) * 0.2;
          ctx.fillStyle = '#e8e0d0'; ctx.fillRect(it.x - 4, it.y, 8, 16);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          glow(ctx, it.x, it.y - 4, 30, '#b28cff', 0.4);
          ctx.fillStyle = '#c9b0ff'; ctx.beginPath(); ctx.ellipse(it.x, it.y - 4, 3 * fl, 7 * fl, 0, 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        case 'vat': {
          ctx.fillStyle = '#3a2a40'; roundRectPath(ctx, it.x - 24, it.y - 10, 48, 30, 6); ctx.fill();
          ctx.fillStyle = '#8a3a9a'; ctx.beginPath(); ctx.ellipse(it.x, it.y - 8, 22, 7, 0, 0, TAU); ctx.fill();
          for (let i = 0; i < 3; i++) { const k = (t * 0.8 + i / 3 + it.ph) % 1; ctx.strokeStyle = `rgba(220,150,240,${1 - k})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(it.x - 10 + i * 10, it.y - 10 - k * 14, 2 + k * 4, 0, TAU); ctx.stroke(); }
          break;
        }
        case 'runes': {
          ctx.save(); ctx.translate(ARENA_W / 2, ARENA_H / 2 + 10);
          ctx.strokeStyle = `rgba(248,88,136,${0.35 + 0.15 * Math.sin(t * 2)})`; ctx.lineWidth = 3;
          ctx.rotate(t * 0.3); ctx.beginPath(); ctx.arc(0, 0, 130, 0, TAU); ctx.stroke();
          ctx.font = 'bold 18px system-ui'; ctx.fillStyle = 'rgba(255,180,220,0.55)'; ctx.textAlign = 'center';
          for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate(i / 12 * TAU); ctx.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i], 0, -138); ctx.restore(); }
          ctx.rotate(-t * 0.7); ctx.strokeStyle = 'rgba(248,88,136,0.3)'; ctx.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * TAU; ctx.lineTo(Math.cos(a) * 90, Math.sin(a) * 90); } ctx.stroke();
          ctx.restore();
          break;
        }
        case 'planter': {
          const sw = Math.sin(t * 1.6 + it.ph) * 2;
          ctx.fillStyle = '#6b4a2a'; ctx.fillRect(it.x - 12, it.y, 24, 18);
          ctx.fillStyle = '#3f8f3d';
          for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(it.x - 8 + i * 5 + sw, it.y - 6 - (i % 2) * 5, 5, 9, (i - 1.5) * 0.4, 0, TAU); ctx.fill(); }
          break;
        }
        case 'gear': {
          ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(t * 0.8 * it.dir);
          ctx.fillStyle = '#8a92a6';
          ctx.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? it.r : it.r + 7; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#5d6577'; ctx.beginPath(); ctx.arc(0, 0, it.r * 0.45, 0, TAU); ctx.fill();
          ctx.restore();
          break;
        }
        case 'cloud': {
          const x = ((it.ph + t * it.sp) % (ARENA_W + it.r * 3)) - it.r * 1.5;
          ctx.fillStyle = 'rgba(30,40,70,0.12)';
          ctx.beginPath(); ctx.ellipse(x, it.y, it.r, it.r * 0.4, 0, 0, TAU); ctx.ellipse(x + it.r * 0.6, it.y + 10, it.r * 0.6, it.r * 0.3, 0, 0, TAU); ctx.fill();
          break;
        }
        case 'statue': {
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(it.x + 4, it.y + 40, 26, 8, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#5a4a7a'; roundRectPath(ctx, it.x - 18, it.y + 10, 36, 30, 4); ctx.fill();
          ctx.fillStyle = '#7a6a9a';
          ctx.beginPath(); ctx.moveTo(it.x - 14, it.y + 12); ctx.quadraticCurveTo(it.x - 20, it.y - 30, it.x, it.y - 44); ctx.quadraticCurveTo(it.x + 10, it.y - 30, it.x + 4, it.y - 20); ctx.lineTo(it.x + 16, it.y + 12); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(it.x + 2, it.y - 36, 2.5, 0, TAU); ctx.fill();
          break;
        }
        case 'mats':
          ctx.strokeStyle = 'rgba(80,40,20,0.35)'; ctx.lineWidth = 3;
          for (let x = 60; x < ARENA_W; x += 120) { ctx.beginPath(); ctx.moveTo(x, 52); ctx.lineTo(x, ARENA_H - 10); ctx.stroke(); }
          for (let y = 140; y < ARENA_H; y += 120) { ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(ARENA_W - 10, y); ctx.stroke(); }
          break;
        case 'pyro': {
          for (const sx of [40, ARENA_W - 40]) for (const sy of [70, ARENA_H - 30]) {
            if ((Math.floor(t * 1.3 + sx) % 4) === 0 || fx.cheerT > 0.5) {
              ctx.save(); ctx.globalCompositeOperation = 'lighter';
              const fl = 0.8 + Math.random() * 0.4;
              ctx.fillStyle = 'rgba(255,140,40,0.65)'; ctx.beginPath(); ctx.ellipse(sx, sy - 22 * fl, 8, 24 * fl, 0, 0, TAU); ctx.fill();
              ctx.fillStyle = 'rgba(255,240,180,0.8)'; ctx.beginPath(); ctx.ellipse(sx, sy - 14 * fl, 4, 12 * fl, 0, 0, TAU); ctx.fill();
              ctx.restore();
            }
          }
          break;
        }
      }
    }
    ctx.lineWidth = 1;
    // crowd in the stands: they bob, and jump with arms up when they cheer
    if (L.crowd) {
      const ch = Math.min(1, fx.cheerT);
      for (const c of L.crowd) {
        const bob = Math.abs(Math.sin(t * c.sp + c.ph)) * (1.2 + ch * 5);
        const y = c.y - bob;
        ctx.fillStyle = c.c; ctx.beginPath(); ctx.arc(c.x, y + 6, 4.2, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#e8c4a0'; ctx.beginPath(); ctx.arc(c.x, y, 3, 0, TAU); ctx.fill();
        if (ch > 0.15 && Math.sin(c.ph * 7) > -0.3) { ctx.strokeStyle = '#e8c4a0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(c.x - 3, y + 3); ctx.lineTo(c.x - 6, y - 5); ctx.moveTo(c.x + 3, y + 3); ctx.lineTo(c.x + 6, y - 5); ctx.stroke(); }
        if (c.sign) { ctx.fillStyle = fx.arena.accent; ctx.fillRect(c.x - 7, y - 12 - bob, 14, 7); }
      }
      // banners hanging from the stands
      for (const b of L.banners) {
        const sw = Math.sin(t * 2 + b.ph) * 4;
        ctx.fillStyle = fx.arena.accent;
        ctx.beginPath(); ctx.moveTo(b.x - 12, 44); ctx.lineTo(b.x + 12, 44); ctx.lineTo(b.x + sw * 0.6, 74); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(b.x + sw * 0.2, 54, 4, 0, TAU); ctx.fill();
      }
      ctx.lineWidth = 1;
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  PG.BattleFx = BattleFx;
  PG.ARENA = { W: ARENA_W, H: ARENA_H, SPECT_H };
})();
