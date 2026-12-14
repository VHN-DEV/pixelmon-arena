// Pokémon đi theo người chơi. Chạm ô Pokémon trong thanh đội hình ngoài bản đồ (ui.js): người chơi tung đúng quả bóng đã bắt nó
// (mon.ball) ra trước mặt, bóng mở ra và Pokémon bung ra rồi đi theo sau. Chạm lần nữa: giơ bóng bắn tia đỏ thu nó về như trong trận
// (battle-engine.js). Chỉ một con ở ngoài một lúc; chạm con khác thì thu con đang ở ngoài về rồi tung con kia ra.
// Nó theo người chơi cả vào nhà, cửa hàng và gym (interior.js, gym-system.js), và vẫn ở ngoài khi mở lại game (bootstrap.js lưu uid của nó).
// place: World, hoặc drawProxy của phòng trong nhà / gym: { player, tile, drawTallGrass, collides, toScreen, spriteScale, findBodies }.
// Trong phòng người và Pokémon vẽ to hơn spriteScale lần cho vừa ô phòng; findBodies (nếu có) là người đi lại ở đó, Pokémon né họ.
import { drawBallSprite } from '../../rendering/ball-sprite.js';
import { TILE } from './region-builder.js';
import { extendTrail, findTrailPoint } from './follow-trail.js';

// Nhịp ném và thu như trong trận, quãng đường và cỡ thu theo bản đồ (người cao khoảng 25 px, sân trận to gấp 3)
const THROW_T = 0.5, THROW_ARC_HEIGHT = 24, BALL_SPIN_SPEED = 20, SPARKLES = 3, SPARKLE_GAP_T = 0.05;
const OPEN_BALL_T = 8 / 60, SPAWN_T = 16 / 60;
const RECALL_T = 0.8, RECALL_BEAM_SHARE = 0.2, RECALL_STRAIGHTEN_SHARE = 0.06, RECALL_PULL_START = 0.45;
const BALL_SIZE = 8;                 // đường kính quả bóng trên bản đồ, px
const BEAM_SCALE = 1 / 3;            // tia đỏ của trận (PG.drawRecallBeam) vẽ cho sân to gấp 3 bản đồ
// Pokémon đi sau người chơi FOLLOW_GAP px dọc lối đã đi, con to đứng xa thêm GAP_PER_HEIGHT lần chiều cao hiện ra
// để khi đứng trước mặt (lúc vừa tung ra) đầu nó không che người chơi
const FOLLOW_GAP = 18, GAP_PER_HEIGHT = 0.8, TRAIL_SPARE = 16;
const FOLLOW_MAX_SPEED = 360;        // px/s, nhanh hơn xe đạp (300) nên không bị bỏ lại
const WALK_MIN_SPEED = 20;           // px/s: chậm hơn thì coi như đứng yên
const FLIP_MIN_SIDEWAYS = 0.2;       // đi gần như thẳng lên xuống (ngang ít hơn chừng này lần dọc) thì giữ hướng nhìn cũ
const TELEPORT_PX = 64;              // người chơi dời chỗ xa thế trong một khung hình (ra khỏi nhà, vào hang): Pokémon ra đứng ngay sau
const BODY_GAP = 20;                 // px: người đi ngang qua đẩy Pokémon ra xa chừng này, như người dân không đi xuyên người chơi
const LANDING_CLEARANCE = 10;        // bóng rơi chỗ trống đủ rộng chứ không vào cây, nước
// chân, bóng đổ và cú nhảy khi đi như Pokémon hoang dã (world.js drawRoamer)
const FOOT_Y = 9, SHADOW_Y = 8, SHADOW_PER_HEIGHT = 0.45, HOP_PX = 5, BOB_SPEED = 4;
const FACING = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
const HAND = { down: [7, 5], up: [-7, 1], left: [-8, 3], right: [8, 3] };   // tay cầm bóng ngang bụng, so với giữa người chơi
const PLAYER_FOOT_Y = 12;            // chân người chơi dưới giữa người (bóng đổ của World.drawPlayer)
// Dưới nước: con bơi ngập chừng này phần chiều cao, con lội chỗ nông ngập ít hơn; con biết bay lơ lửng trên mặt nước
const SWIM_DEPTH_SHARE = 0.4, WADE_DEPTH_SHARE = 0.2, HOVER_PX = 6;
const RETURN_FROM_BALL_SECONDS = 0.4;   // người chơi lên bờ được chừng này giây thì con đã vào bóng mới ra lại (không nhấp nháy ở mép nước)
const RED = 'rgba(255,40,40,0.65)', WHITE = '#fff';

let tintCanvas = null;

// Pokémon xuống nước thế nào: hệ Nước bơi cả chỗ sâu; hệ Băng hay biết bay đi trên mặt nước; hệ sợ nước (Lửa, Đất, Đá)
// không xuống nước; còn lại chỉ lội chỗ nước nông. 'swim' | 'surface' | 'none' | 'wade'
function findWaterMode(mon) {
  const types = mon.types;
  if (types.includes('water')) return 'swim';
  if (types.includes('ice') || types.includes('flying')) return 'surface';
  if (PG.effectiveness('water', types) > 1) return 'none';
  return 'wade';
}

// điểm cách a một phần k quãng tới b trên màn hình, độ phóng to s cũng chuyển dần
function lerpSpot(a, b, k) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s: a.s + (b.s - a.s) * k };
}

// Pokémon phủ màu color mức amount (0..1), thu nhỏ còn scale quanh (x, y): vẽ lên canvas nháp, phủ màu rồi vẽ lại.
// glow: quầng đỏ như lúc bị thu về trong trận
function drawTintedMon(ctx, mon, x, y, size, flip, anim, back, color, amount, scale, glow) {
  const box = Math.ceil(size * 2), g = (tintCanvas ||= document.createElement('canvas')).getContext('2d');
  tintCanvas.width = tintCanvas.height = box;
  if (glow) g.filter = `grayscale(${amount}) brightness(${1 + 0.4 * amount})`;   // giữ sáng tối để vẫn nhận ra Pokémon dưới màu đỏ
  PG.drawMon(g, mon.species, box / 2, box / 2, size, flip, anim, undefined, mon, back);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = amount; g.fillStyle = color; g.fillRect(0, 0, box, box);
  ctx.save();
  if (glow) { ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 8 * amount; }
  ctx.drawImage(tintCanvas, x - (box / 2) * scale, y - (box / 2) * scale, box * scale, box * scale);
  ctx.restore();
}

// hai vòng gợn sóng loang ra quanh mực nước (x, y) của Pokémon đang bơi / lội, bề ngang từ width; phase: nhịp riêng của con đó
function drawRipples(ctx, x, y, phase, width) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) {
    const k = (phase * 0.2 + i * 0.5) % 1, radius = width * (1 + k * 0.8);
    ctx.globalAlpha = 1 - k;
    ctx.beginPath(); ctx.ellipse(x, y, radius, radius * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// quầng sáng tròn (x, y) bán kính radius, giữa màu inner, viền tan vào outer
function drawGlow(ctx, x, y, radius, inner, outer) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, inner); glow.addColorStop(1, outer);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

class Follower {
  constructor() {
    this.mon = null;      // Pokémon đang ở ngoài, cả lúc bóng còn bay và lúc đang bị thu về
    this.phase = null;    // 'throw' | 'out' | 'recall'
    this.t = 0;           // giây từ đầu giai đoạn
    this.next = null;     // Pokémon tung ra ngay sau khi thu xong con đang ở ngoài
    this.trail = [];
    // stowed: tạm vào bóng vì người chơi xuống chỗ nước con này không xuống được; landT: giây đứng được trên bờ từ lúc đó
    Object.assign(this, { x: 0, y: 0, flip: false, back: false, moving: false, bob: 0, spawnT: 0, openBallT: 0, world: null, stowed: false, landT: 0 });
  }

  isOut(mon) { return !!mon && this.mon === mon; }

  // Chạm ô Pokémon trong thanh đội hình (ngoài trời hay trong nhà). Bóng đang bay hay đang thu về thì chờ xong đã.
  toggle(game, mon) {
    if (this.phase === 'throw' || this.phase === 'recall') return;
    const place = game.scene === 'interior' && game.interior ? game.interior.drawProxy : game.world;
    // đang tạm ở trong bóng: thu về luôn, không cần tia đỏ
    if (this.stowed) {
      const next = mon === this.mon ? null : mon;
      this.clear();
      if (next) this.throwOut(place, next);
      return;
    }
    if (!this.mon || this.world !== place) return this.throwOut(place, mon);
    this.next = mon === this.mon ? null : mon;
    this.phase = 'recall'; this.t = 0;
    const p = place.player, dx = this.x - p.x, dy = this.y - p.y;
    if (!p.moving) p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');   // quay về phía Pokémon, giơ bóng ra
    PG.Audio.sfx('recall');
  }

  // Tung bóng ra trước mặt người chơi (chỗ trống gần nhất nếu trước mặt là cây, nước)
  throwOut(place, mon) {
    const p = place.player, scale = place.spriteScale || 1, gap = this.gapFor(mon) * scale;
    const dir = [p.dir, ...Object.keys(FACING)].find(d => !place.collides(p.x + FACING[d][0] * gap, p.y + FACING[d][1] * gap, LANDING_CLEARANCE * scale, false));
    const [fx, fy] = dir ? FACING[dir] : [0, 0];
    Object.assign(this, { mon, phase: 'throw', t: 0, next: null, world: place, x: p.x + fx * gap, y: p.y + fy * gap, moving: false, spawnT: 0, openBallT: 0, stowed: false });
    this.from = this.handOf(p, scale);
    this.trail = [{ x: this.x, y: this.y }];   // đường đi bắt đầu từ chỗ bóng rơi, nên Pokémon đi từ đó vòng ra sau người chơi
    this.lastX = p.x; this.lastY = p.y;
    PG.Audio.sfx('throwBall');
  }

  clear() { Object.assign(this, { mon: null, phase: null, next: null, trail: [], stowed: false }); }

  // Mở lại game: con đang đi theo lúc lưu ra đứng sẵn sau người chơi, không tung bóng lại (update đặt chỗ vì chưa gắn với place nào)
  restore(mon) {
    this.clear();
    if (mon) Object.assign(this, { mon, phase: 'out', world: null });
  }

  // uid con sẽ ở ngoài khi xong hoạt cảnh đang chạy (đang thu về để đổi con thì là con sắp ra), để lưu vào save; null nếu không có
  get savedUid() {
    const mon = this.phase === 'recall' ? this.next : this.mon;
    return mon ? mon.uid : null;
  }

  // khoảng cách đi sau: con càng to càng đứng xa để không đè lên người chơi
  gapFor(mon) { return FOLLOW_GAP + PG.mapMonHeight(mon.species) * GAP_PER_HEIGHT; }

  // tay cầm bóng: điểm trên mặt đất dưới tay và độ cao lift (place.toScreen nhân theo cỡ ở đó), để chiếu đúng chỗ cả ở góc nhìn 2.5D;
  // scale: người chơi vẽ to hơn trong phòng
  handOf(p, scale) {
    const [hx, hy] = HAND[p.dir];
    return { x: p.x + hx * scale, y: p.y + PLAYER_FOOT_Y * scale, lift: PLAYER_FOOT_Y - hy };
  }

  // gọi mỗi khung hình từ World.update, Interior.update hay GymInterior.update
  update(dt, place, game) {
    if (!this.mon) return;
    // rời đội (gửi vào Box, trao đổi, sang vùng khác) hay ngất trong trận: về bóng luôn
    if (!game.state.party.includes(this.mon) || this.mon.fainted) return this.clear();
    const p = place.player, scale = place.spriteScale || 1;
    if (place !== this.world || Math.hypot(p.x - this.lastX, p.y - this.lastY) > TELEPORT_PX * scale) {
      // vừa vào nhà, ra khỏi nhà, vào hang hay qua ô dịch chuyển: Pokémon đứng ngay sau người chơi, bỏ qua hoạt cảnh dở dang
      if (this.phase === 'recall') return this.clear();
      Object.assign(this, { world: place, phase: 'out', x: p.x, y: p.y, trail: [{ x: p.x, y: p.y }], spawnT: 0, openBallT: 0, stowed: false });
    }
    this.lastX = p.x; this.lastY = p.y;
    this.t += dt; this.bob += dt * BOB_SPEED;
    this.spawnT = Math.max(0, this.spawnT - dt); this.openBallT = Math.max(0, this.openBallT - dt);
    const gap = this.gapFor(this.mon) * scale;
    extendTrail(this.trail, p.x, p.y, gap + TRAIL_SPARE * scale);
    this.moving = false;
    if (this.phase === 'throw' && this.t >= THROW_T) {
      Object.assign(this, { phase: 'out', t: 0, spawnT: SPAWN_T, openBallT: OPEN_BALL_T });
    } else if (this.phase === 'recall' && this.t >= RECALL_T) {
      const next = this.next;
      this.clear();
      if (next && game.state.party.includes(next) && !next.fainted) this.throwOut(place, next);
    } else if (this.phase === 'out') {
      const target = findTrailPoint(this.trail, p.x, p.y, gap);
      if (this.stowed) return this.waitInBall(dt, place, target);
      const dx = target.x - this.x, dy = target.y - this.y, distance = Math.hypot(dx, dy);
      const step = Math.min(distance, FOLLOW_MAX_SPEED * scale * dt), before = { x: this.x, y: this.y };
      if (step > 0) { this.x += (dx / distance) * step; this.y += (dy / distance) * step; }
      // bước tới chỗ nước không xuống được: tạm vào bóng, đi theo người chơi trong bóng tới khi lên bờ
      if (!this.canStandAt(place, this.x, this.y)) {
        Object.assign(this, { stowed: true, landT: 0, x: before.x, y: before.y, moving: false });
        PG.Audio.sfx('recall');
        return;
      }
      this.moving = step > WALK_MIN_SPEED * scale * dt;
      this.stepAsideFrom(place, scale, before);
      if (!this.moving) return;
      if (Math.abs(dx) > Math.abs(dy) * FLIP_MIN_SIDEWAYS) this.flip = dx > 0;   // ảnh nhìn sang trái, lật khi đi sang phải
      this.back = -dy > Math.abs(dx);                              // đi lên: quay lưng (nếu có ảnh)
    }
  }

  // Đang tạm trong bóng: đi theo người chơi; chỗ đứng sau người chơi (target) là chỗ con này đứng được đủ lâu thì bung ra lại ở đó
  waitInBall(dt, place, target) {
    this.x = target.x; this.y = target.y;
    this.landT = this.canStandAt(place, target.x, target.y) ? this.landT + dt : 0;
    if (this.landT < RETURN_FROM_BALL_SECONDS) return;
    Object.assign(this, { stowed: false, spawnT: SPAWN_T, openBallT: OPEN_BALL_T });
  }

  // Pokémon đứng được ở (x, y) không: trên cạn luôn được, dưới nước theo cách xuống nước của nó (findWaterMode).
  // place trong nhà không có nước (tile luôn khác TILE.WATER)
  canStandAt(place, x, y) {
    const T = PG.CONFIG.TILE, tx = Math.floor(x / T), ty = Math.floor((y + SHADOW_Y) / T);
    if (place.tile(tx, ty) !== TILE.WATER) return true;
    const mode = findWaterMode(this.mon);
    return mode === 'swim' || mode === 'surface' || (mode === 'wade' && place.isShallowWater(tx, ty));
  }

  // Dáng đứng ở chỗ hiện tại: null trên cạn; dưới nước 'swim' (bơi), 'wade' (lội), 'ice' (đi trên mặt nước đóng băng), 'hover' (bay là là)
  findWaterLook(place) {
    const T = PG.CONFIG.TILE;
    if (place.tile(Math.floor(this.x / T), Math.floor((this.y + SHADOW_Y) / T)) !== TILE.WATER) return null;
    const mode = findWaterMode(this.mon);
    if (mode !== 'surface') return mode;
    return this.mon.types.includes('ice') ? 'ice' : 'hover';
  }

  // Người đi lại (người dân ngoài phố, trong nhà) không đi xuyên Pokémon: ai tới gần quá thì Pokémon lùi ra cách BODY_GAP,
  // Pokémon cũng vòng qua người đứng trên lối đi; chỗ lùi ra là tường, đồ đạc thì đứng lại chỗ trước bước này (before)
  stepAsideFrom(place, scale, before) {
    for (const body of place.findBodies ? place.findBodies() : []) {
      const dx = this.x - body.x, dy = this.y - body.y, distance = Math.hypot(dx, dy), gap = BODY_GAP * scale;
      if (distance >= gap || distance === 0) continue;
      const x = body.x + (dx / distance) * gap, y = body.y + (dy / distance) * gap;
      if (!place.collides(x, y, 0, false)) { this.x = x; this.y = y; }
      else { this.x = before.x; this.y = before.y; this.moving = false; }
    }
  }

  // Bước tới (x, y) có làm người ở (fromX, fromY) sát Pokémon đang đứng ở place hơn gap không (đã sát thì vẫn được bước ra xa);
  // người dân trong phòng dùng để chờ Pokémon tránh như chờ người chơi
  isInWay(place, fromX, fromY, x, y, gap) {
    if (!this.isVisible(place)) return false;
    const after = Math.hypot(x - this.x, y - this.y);
    return after < gap && after < Math.hypot(fromX - this.x, fromY - this.y);
  }

  // Pokémon có đang đứng ở place không (bóng còn bay thì chưa; đang tạm trong bóng vì người chơi xuống nước thì không)
  isVisible(place) {
    return !!this.mon && this.phase !== 'throw' && place === this.world && !this.stowed;
  }

  // 0 → 1: Pokémon đang bị thu về co lại tới đâu
  recallPull() { return Math.max(0, (this.t / RECALL_T - RECALL_PULL_START) / (1 - RECALL_PULL_START)); }

  // Pokémon (đứng, đi hay đang bung ra) và bóng đổ, vẽ xen theo chiều sâu; lúc bị thu về thì drawEffects vẽ nó đè lên trên
  draw(ctx, place) {
    const mon = this.mon, h = PG.mapMonHeight(mon.species), anim = this.moving ? 'walk' : 'idle', scale = place.spriteScale || 1;
    const hop = this.moving ? -Math.abs(Math.sin(this.bob * 1.6)) * HOP_PX : Math.sin(this.bob) * 1.2;
    const water = this.findWaterLook(place);
    const mid = this.y + FOOT_Y - h / 2 - (water === 'hover' ? HOVER_PX : 0), size = PG.mapMonSize(mon.species, h, anim, mon);
    const shadowW = h * SHADOW_PER_HEIGHT * (this.phase === 'recall' ? 1 - this.recallPull() : 1);
    ctx.save();
    ctx.translate(this.x, this.y); ctx.scale(scale, scale); ctx.translate(-this.x, -this.y);
    if (water !== 'swim' && water !== 'wade') {
      // hệ Băng làm mặt nước dưới chân đóng thành mảng băng; trên cạn và lúc bay là là thì là bóng đổ
      ctx.fillStyle = water === 'ice' ? 'rgba(228,246,255,0.9)' : 'rgba(0,0,0,0.25)';
      const iceGrow = water === 'ice' ? 1.4 : 1;
      ctx.beginPath(); ctx.ellipse(this.x, this.y + SHADOW_Y, Math.max(0, shadowW * iceGrow + hop * 0.4), shadowW * iceGrow * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    }
    // bơi hay lội: phần dưới mực nước bị che, gợn sóng quanh mực nước
    const waterline = water === 'swim' || water === 'wade' ? this.y + FOOT_Y - h * (water === 'swim' ? SWIM_DEPTH_SHARE : WADE_DEPTH_SHARE) : null;
    if (waterline !== null) { ctx.beginPath(); ctx.rect(this.x - h * 2, waterline - h * 3, h * 4, h * 3); ctx.clip(); }
    if (this.spawnT > 0 && this.phase === 'out') {
      // vừa bung ra: bóng trắng mờ rồi hiện dần màu thật như trong trận
      ctx.globalAlpha = 1 - (this.spawnT / SPAWN_T) * 0.8;
      drawTintedMon(ctx, mon, this.x, mid + hop, size, this.flip, anim, this.back, WHITE, this.spawnT / SPAWN_T, 1, false);
    } else if (this.phase === 'out') PG.drawMon(ctx, mon.species, this.x, mid + hop, size, this.flip, anim, undefined, mon, this.back);
    ctx.restore();
    if (waterline !== null) drawRipples(ctx, this.x, waterline, this.bob, h * 0.35);
    const T = PG.CONFIG.TILE, tx = Math.floor(this.x / T), ty = Math.floor((this.y + SHADOW_Y) / T);
    if (place.tile(tx, ty) === TILE.TALL) place.drawTallGrass(ctx, tx * T, ty * T);
  }

  // Bóng bay, bóng mở, tia đỏ, Pokémon đang bị thu về và ánh loé: vẽ đè lên mọi thứ khác, trên toạ độ màn hình
  // (World.toScreen) để tay người chơi và Pokémon chiếu đúng chỗ của từng người cả ở góc nhìn 2.5D
  drawEffects(ctx, world) {
    if (!this.mon || world !== this.world) return;
    const at = (spot) => world.toScreen(spot.x, spot.y, spot.lift), scale = world.spriteScale || 1;
    const ball = this.mon.ball, h = PG.mapMonHeight(this.mon.species), footY = this.y + FOOT_Y * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (this.phase === 'throw') {
      const from = at(this.from), to = at({ x: this.x, y: footY, lift: BALL_SIZE / 2 });
      const ballAt = (t) => {
        const k = Math.min(1, t / THROW_T), b = lerpSpot(from, to, k);
        b.y -= Math.sin(k * Math.PI) * THROW_ARC_HEIGHT * b.s;
        return b;
      };
      // vệt lấp lánh trắng nhỏ dần sau bóng
      ctx.fillStyle = WHITE;
      for (let i = 1; i <= SPARKLES; i++) {
        const past = this.t - i * SPARKLE_GAP_T;
        if (past < 0) break;
        const b = ballAt(past), size = 2 * b.s * (1 - i / (SPARKLES + 1));
        ctx.globalAlpha = 1 - i / (SPARKLES + 1);
        ctx.fillRect(b.x - size / 2, b.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      const b = ballAt(this.t);
      drawBallSprite(ctx, ball, b.x, b.y, BALL_SIZE * b.s, { spin: this.t * BALL_SPIN_SPEED * (to.x < from.x ? -1 : 1) });
    }
    if (this.openBallT > 0) {
      const o = at({ x: this.x, y: footY, lift: BALL_SIZE * 1.5 });
      drawBallSprite(ctx, ball, o.x, o.y, BALL_SIZE * o.s, { open: true });
    }
    if (this.spawnT > 0) {
      // ánh trắng loé ra chỗ Pokémon bung ra
      const k = 1 - this.spawnT / SPAWN_T, c = at({ x: this.x, y: footY, lift: h / 2 });
      drawGlow(ctx, c.x, c.y, h * (0.5 + k * 0.6) * c.s, `rgba(255,255,255,${0.9 * (1 - k)})`, 'rgba(255,255,255,0)');
    }
    if (this.phase === 'recall') this.drawRecall(ctx, at(this.handOf(world.player, scale)), at({ x: this.x, y: footY, lift: h / 2 }), h);
    ctx.restore();
  }

  // Thu về như trong trận: tia gấp khúc bay tới Pokémon, chạm vào thì duỗi thẳng; Pokémon đỏ rực, co lại thành cầu sáng
  // bị kéo theo tia vào bóng, bóng loé lên khi đóng. hand, body: chỗ trên màn hình (có s là độ phóng to ở đó)
  drawRecall(ctx, hand, body, h) {
    const k = this.t / RECALL_T, pull = this.recallPull(), travel = pull * pull;
    const reach = Math.min(1, k / RECALL_BEAM_SHARE);
    const jaggedness = 1 - Math.min(1, Math.max(0, (k - RECALL_BEAM_SHARE) / RECALL_STRAIGHTEN_SHARE));
    const redness = Math.min(1, Math.max(0, (k - RECALL_BEAM_SHARE * 0.6) / 0.15));
    const pos = lerpSpot(body, hand, travel), end = lerpSpot(hand, pos, reach);
    // tia của trận (PG.drawRecallBeam) thu nhỏ lại cho bản đồ
    const beamScale = BEAM_SCALE * hand.s;
    ctx.save(); ctx.translate(hand.x, hand.y); ctx.scale(beamScale, beamScale);
    PG.drawRecallBeam(ctx, 0, 0, (end.x - hand.x) / beamScale, (end.y - hand.y) / beamScale, this.t, jaggedness);
    ctx.restore();
    const mon = this.mon;
    if (pull < 1) drawTintedMon(ctx, mon, pos.x, pos.y, PG.mapMonSize(mon.species, h, 'idle', mon) * pos.s, this.flip, 'idle', this.back, RED, redness, 1 - pull, true);
    // cầu sáng đỏ chạy theo tia vào bóng khi Pokémon co lại
    if (pull > 0 && travel < 1) drawGlow(ctx, pos.x, pos.y, 6 * pos.s * Math.min(1, pull * 3) * (1 - travel * 0.6), 'rgba(255,255,255,1)', 'rgba(255,30,30,0)');
    drawBallSprite(ctx, mon.ball, hand.x, hand.y, BALL_SIZE * hand.s, { open: k < 0.95 });
    const flash = Math.max(0, (k - 0.85) / 0.15);
    if (flash > 0) drawGlow(ctx, hand.x, hand.y, 11 * hand.s, `rgba(255,255,255,${Math.sin(flash * Math.PI)})`, 'rgba(255,60,60,0)');
  }
}

export const follower = new Follower();
PG.follower = follower;   // ui.js: chạm ô đội hình gọi PG.follower.toggle
