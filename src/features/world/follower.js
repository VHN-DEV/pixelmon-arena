// Pokémon ra khỏi bóng đi theo người ngoài bản đồ. Chạm ô Pokémon trong thanh đội hình (ui.js): người chơi tung đúng quả bóng đã bắt nó
// (mon.ball) ra trước mặt, bóng mở ra và Pokémon bung ra rồi đi theo sau. Chạm lần nữa: giơ bóng bắn tia đỏ thu nó về như trong trận
// (battle-engine.js). Ra được tới MAX_OUT con một lúc, đi nối đuôi nhau sau người chơi; chạm thêm con nữa thì con ra lâu nhất về bóng
// nhường chỗ. Người chơi đứng yên một lúc thì chúng tản ra chơi quanh đó: đi loanh quanh, đuổi nhau, đấu tập (pokemon-play.js).
// Chúng theo người chơi cả vào nhà, cửa hàng và gym (interior.js, gym-system.js), và vẫn ở ngoài khi mở lại game (bootstrap.js lưu uid).
// Lớp Follower là một Pokémon đi theo một người bất kỳ: huấn luyện viên NPC trên đường (route-trainers.js) cũng dùng nó.
// place: World, hoặc drawProxy của phòng trong nhà / gym: { player, tile, drawTallGrass, collides, toScreen, spriteScale, findBodies }.
// Trong phòng người và Pokémon vẽ to hơn spriteScale lần cho vừa ô phòng; findBodies (nếu có) là người đi lại ở đó, Pokémon né họ.
import { drawBallSprite } from '../../rendering/ball-sprite.js';
import { TILE } from './region-builder.js';
import { extendTrail, findTrailPoint } from './follow-trail.js';
import { advanceScene, createScene, findPlayPose } from './pokemon-play.js';

// Nhịp ném và thu như trong trận, quãng đường và cỡ thu theo bản đồ (người cao khoảng 25 px, sân trận to gấp 3)
const THROW_T = 0.5, THROW_ARC_HEIGHT = 24, BALL_SPIN_SPEED = 20, SPARKLES = 3, SPARKLE_GAP_T = 0.05;
const OPEN_BALL_T = 8 / 60, SPAWN_T = 16 / 60;
const RECALL_T = 0.8, RECALL_BEAM_SHARE = 0.2, RECALL_STRAIGHTEN_SHARE = 0.06, RECALL_PULL_START = 0.45;
const BALL_SIZE = 8;                 // đường kính quả bóng trên bản đồ, px
const BEAM_SCALE = 1 / 3;            // tia đỏ của trận (PG.drawRecallBeam) vẽ cho sân to gấp 3 bản đồ
// Pokémon đi sau người chơi FOLLOW_GAP px dọc lối đã đi, con to đứng xa thêm GAP_PER_HEIGHT lần chiều cao hiện ra
// để khi đứng trước mặt (lúc vừa tung ra) đầu nó không che người chơi; con sau nối đuôi con trước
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
const HAND = { down: [7, 5], up: [-7, 1], left: [-8, 3], right: [8, 3] };   // tay cầm bóng ngang bụng, so với giữa người
const PLAYER_FOOT_Y = 12;            // chân người chơi dưới giữa người (bóng đổ của World.drawPlayer)
// Dưới nước: con bơi ngập chừng này phần chiều cao, con lội chỗ nông ngập ít hơn; con biết bay lơ lửng trên mặt nước
const SWIM_DEPTH_SHARE = 0.4, WADE_DEPTH_SHARE = 0.2, HOVER_PX = 6;
const RETURN_FROM_BALL_SECONDS = 0.4;   // người chơi lên bờ được chừng này giây thì con đã vào bóng mới ra lại (không nhấp nháy ở mép nước)
const HEARING_PX = 260;              // tiếng ném, thu bóng của người khác nghe được trong chừng này px quanh người chơi
// Chơi khi người chơi đứng yên
const MAX_OUT = 3;            // số Pokémon của người chơi ra ngoài cùng lúc
const PLAY_AFTER_SECONDS = 1.5;      // người chơi đứng yên chừng này giây thì Pokémon tản ra chơi
const PLAY_RADIUS = 60;              // px quanh người chơi
const PLAY_MIN_PX = 22;              // chỗ chơi không sát người chơi quá
const PLAY_SPOT_TRIES = 8;
const WANDER_SECONDS = [1.5, 3.5];   // đi tới một chỗ rồi đứng ngó nghiêng chừng này giây trước khi tính trò khác
const WANDER_SPEED = 55;             // px/s: đi thong thả khi chơi
const PAIR_CHANCE = 0.55;            // phần lần tính trò mà rủ con khác chơi chung
const PLAY_KINDS = ['chase', 'greet', 'spar'];
const CHEER_CHANCE = 0.3, EMOTE_SECONDS = 1;
const POSE_REACH_PX = 6;             // tới gần chỗ của cảnh chừng này thì làm động tác của cảnh, xa hơn thì còn đang chạy tới
const RED = 'rgba(255,40,40,0.65)', WHITE = '#fff';
const EMOTE_COLORS = { '♥': '#e8457a', '♪': '#3a7be0', '!': '#e03a3a', '...': '#555' };

let tintCanvas = null;
const pickBetween = ([min, max]) => min + Math.random() * (max - min);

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
export function drawTintedMon(ctx, mon, x, y, size, flip, anim, back, color, amount, scale, glow) {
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
export function drawGlow(ctx, x, y, radius, inner, outer) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, inner); glow.addColorStop(1, outer);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

// Bong bóng biểu cảm trên đầu (♥ ♪ ! ...), đáy bóng ở (x, y)
export function drawEmote(ctx, x, y, glyph) {
  ctx.save();
  ctx.fillStyle = WHITE; ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(x, y - 9, 8, 7.5, 0, 0, Math.PI * 2); ctx.moveTo(x - 2, y - 2); ctx.lineTo(x, y + 2); ctx.lineTo(x + 2, y - 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = EMOTE_COLORS[glyph] || '#333';
  ctx.font = `bold ${glyph === '...' ? 9 : 11}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(glyph, x, y - 9);
  ctx.restore();
}

// Tia loé chỗ hai Pokémon húc nhau, k 0 → 1 tàn dần
export function drawHitSpark(ctx, x, y, k) {
  ctx.save();
  ctx.strokeStyle = `rgba(255,236,140,${1 - k})`; ctx.lineWidth = 2;
  const inner = 2 + k * 4, outer = 6 + k * 6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.3;
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner); ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
  }
  ctx.stroke();
  ctx.restore();
}

// Tay cầm bóng của owner (người chơi hay NPC): điểm trên mặt đất dưới tay và độ cao lift (place.toScreen nhân theo cỡ ở đó), để chiếu
// đúng chỗ cả ở góc nhìn 2.5D; scale: người vẽ to hơn trong phòng
export function findHand(owner, scale = 1) {
  const [hx, hy] = HAND[owner.dir] || HAND.down;
  return { x: owner.x + hx * scale, y: owner.y + PLAYER_FOOT_Y * scale, lift: PLAYER_FOOT_Y - hy };
}

// Một Pokémon ra khỏi bóng đi theo owner ({ x, y, dir }: người chơi hay huấn luyện viên NPC)
export class Follower {
  constructor(mon) {
    this.mon = mon;
    this.phase = null;    // 'throw' | 'out' | 'recall'
    this.t = 0;           // giây từ đầu giai đoạn
    this.next = null;     // Pokémon của người chơi tung ra ngay sau khi thu xong con này
    // stowed: tạm vào bóng vì chủ xuống chỗ nước con này không xuống được; landT: giây đứng được trên bờ từ lúc đó.
    // pose: chỗ và động tác trong cảnh chơi (pokemon-play.js), null khi không chơi; emote, emoteT: bong bóng biểu cảm đang hiện
    Object.assign(this, { x: 0, y: 0, flip: false, back: false, moving: false, bob: Math.random() * 6, spawnT: 0, openBallT: 0,
      place: null, owner: null, stowed: false, landT: 0, pose: null, emote: null, emoteT: 0 });
  }

  // Tung bóng ra trước mặt owner (chỗ trống gần nhất nếu trước mặt là cây, nước)
  throwOut(place, owner) {
    const scale = place.spriteScale || 1, gap = this.gapFor() * scale;
    const dir = [owner.dir, ...Object.keys(FACING)].find(d => !place.collides(owner.x + FACING[d][0] * gap, owner.y + FACING[d][1] * gap, LANDING_CLEARANCE * scale, false));
    const [fx, fy] = dir ? FACING[dir] : [0, 0];
    Object.assign(this, { phase: 'throw', t: 0, next: null, place, owner, x: owner.x + fx * gap, y: owner.y + fy * gap, moving: false, spawnT: 0, openBallT: 0, stowed: false, pose: null });
    this.from = findHand(owner, scale);
    this.sfx('throwBall');
  }

  // Giơ bóng bắn tia đỏ thu về; chủ đứng yên thì quay về phía Pokémon
  startRecall() {
    const owner = this.owner, dx = this.x - owner.x, dy = this.y - owner.y;
    Object.assign(this, { phase: 'recall', t: 0, pose: null });
    if (!owner.moving) owner.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    this.sfx('recall');
  }

  // Đứng ngay ở (x, y) của place (chủ vừa vào nhà, ra khỏi nhà, qua ô dịch chuyển), bỏ hoạt cảnh dở dang; mở lại game cũng vậy
  snapTo(place, owner, x, y) {
    Object.assign(this, { place, owner, phase: 'out', x, y, spawnT: 0, openBallT: 0, stowed: false, pose: null });
  }

  // tiếng chỉ kêu khi ở gần người chơi (huấn luyện viên NPC ở xa ném bóng thì không nghe)
  sfx(name) {
    const player = this.place.player;
    if (this.owner === player || Math.hypot(this.x - player.x, this.y - player.y) < HEARING_PX) PG.Audio.sfx(name);
  }

  // khoảng cách đi sau: con càng to càng đứng xa để không đè lên chủ
  gapFor() { return FOLLOW_GAP + PG.mapMonHeight(this.mon.species) * GAP_PER_HEIGHT; }

  // Mỗi khung hình: đi về target ({ x, y }: chỗ trên lối chủ đã đi, chỗ chơi hay chỗ trong cảnh chơi), nhanh nhất speed px/s.
  // Trả về 'recalled' khi vừa thu xong vào bóng (người gọi bỏ nó đi)
  update(dt, target, speed = FOLLOW_MAX_SPEED) {
    const place = this.place, scale = place.spriteScale || 1;
    this.t += dt; this.bob += dt * BOB_SPEED;
    this.spawnT = Math.max(0, this.spawnT - dt); this.openBallT = Math.max(0, this.openBallT - dt);
    this.emoteT = Math.max(0, this.emoteT - dt);
    this.moving = false;
    if (this.phase === 'throw' && this.t >= THROW_T) {
      Object.assign(this, { phase: 'out', t: 0, spawnT: SPAWN_T, openBallT: OPEN_BALL_T });
      return null;
    }
    if (this.phase === 'recall' && this.t >= RECALL_T) return 'recalled';
    if (this.phase !== 'out') return null;
    if (this.stowed) return this.waitInBall(dt, target);
    const dx = target.x - this.x, dy = target.y - this.y, distance = Math.hypot(dx, dy);
    const step = Math.min(distance, speed * scale * dt), before = { x: this.x, y: this.y };
    if (step > 0) { this.x += (dx / distance) * step; this.y += (dy / distance) * step; }
    // bước tới chỗ nước không xuống được: tạm vào bóng, đi theo chủ trong bóng tới khi lên bờ
    if (!this.canStandAt(this.x, this.y)) {
      Object.assign(this, { stowed: true, landT: 0, x: before.x, y: before.y, moving: false, pose: null });
      this.sfx('recall');
      return null;
    }
    this.moving = step > WALK_MIN_SPEED * scale * dt;
    if (!this.pose) this.stepAsideFrom(scale, before);
    if (!this.moving) return null;
    if (Math.abs(dx) > Math.abs(dy) * FLIP_MIN_SIDEWAYS) this.flip = dx > 0;   // ảnh nhìn sang trái, lật khi đi sang phải
    this.back = -dy > Math.abs(dx);                              // đi lên: quay lưng (nếu có ảnh)
    return null;
  }

  // Đang tạm trong bóng: đi theo chủ; chỗ đứng sau chủ (target) là chỗ con này đứng được đủ lâu thì bung ra lại ở đó
  waitInBall(dt, target) {
    this.x = target.x; this.y = target.y;
    this.landT = this.canStandAt(target.x, target.y) ? this.landT + dt : 0;
    if (this.landT < RETURN_FROM_BALL_SECONDS) return null;
    Object.assign(this, { stowed: false, spawnT: SPAWN_T, openBallT: OPEN_BALL_T });
    return null;
  }

  // Pokémon đứng được ở (x, y) không: trên cạn luôn được, dưới nước theo cách xuống nước của nó (findWaterMode).
  // place trong nhà không có nước (tile luôn khác TILE.WATER)
  canStandAt(x, y) {
    const T = PG.CONFIG.TILE, tx = Math.floor(x / T), ty = Math.floor((y + SHADOW_Y) / T);
    if (this.place.tile(tx, ty) !== TILE.WATER) return true;
    const mode = findWaterMode(this.mon);
    return mode === 'swim' || mode === 'surface' || (mode === 'wade' && this.place.isShallowWater(tx, ty));
  }

  // Dáng đứng ở chỗ hiện tại: null trên cạn; dưới nước 'swim' (bơi), 'wade' (lội), 'ice' (đi trên mặt nước đóng băng), 'hover' (bay là là)
  findWaterLook() {
    const T = PG.CONFIG.TILE;
    if (this.place.tile(Math.floor(this.x / T), Math.floor((this.y + SHADOW_Y) / T)) !== TILE.WATER) return null;
    const mode = findWaterMode(this.mon);
    if (mode !== 'surface') return mode;
    return this.mon.types.includes('ice') ? 'ice' : 'hover';
  }

  // Người đi lại (người dân ngoài phố, trong nhà) không đi xuyên Pokémon: ai tới gần quá thì Pokémon lùi ra cách BODY_GAP,
  // Pokémon cũng vòng qua người đứng trên lối đi; chỗ lùi ra là tường, đồ đạc thì đứng lại chỗ trước bước này (before)
  stepAsideFrom(scale, before) {
    const place = this.place;
    for (const body of place.findBodies ? place.findBodies() : []) {
      const dx = this.x - body.x, dy = this.y - body.y, distance = Math.hypot(dx, dy), gap = BODY_GAP * scale;
      if (distance >= gap || distance === 0) continue;
      const x = body.x + (dx / distance) * gap, y = body.y + (dy / distance) * gap;
      if (!place.collides(x, y, 0, false)) { this.x = x; this.y = y; }
      else { this.x = before.x; this.y = before.y; this.moving = false; }
    }
  }

  // Bước tới (x, y) có làm người ở (fromX, fromY) sát Pokémon đang đứng ở place hơn gap không (đã sát thì vẫn được bước ra xa);
  // người dân dùng để chờ Pokémon tránh như chờ người chơi
  isInWay(place, fromX, fromY, x, y, gap) {
    if (!this.isVisible(place)) return false;
    const after = Math.hypot(x - this.x, y - this.y);
    return after < gap && after < Math.hypot(fromX - this.x, fromY - this.y);
  }

  // Pokémon có đang đứng ở place không (bóng còn bay thì chưa; đang tạm trong bóng vì chủ xuống nước, hay Pokémon của NPC đang
  // ở trong bóng (phase null) thì không)
  isVisible(place) {
    return !!this.phase && this.phase !== 'throw' && place === this.place && !this.stowed;
  }

  // 0 → 1: Pokémon đang bị thu về co lại tới đâu
  recallPull() { return Math.max(0, (this.t / RECALL_T - RECALL_PULL_START) / (1 - RECALL_PULL_START)); }

  // đang làm động tác của cảnh chơi (đã tới chỗ của cảnh), không phải còn chạy tới
  isPosing() {
    return !!this.pose && Math.hypot(this.pose.x - this.x, this.pose.y - this.y) < POSE_REACH_PX * (this.place.spriteScale || 1);
  }

  // Pokémon (đứng, đi hay đang bung ra) và bóng đổ, vẽ xen theo chiều sâu; lúc bị thu về thì drawEffects vẽ nó đè lên trên
  draw(ctx) {
    const place = this.place, mon = this.mon, h = PG.mapMonHeight(mon.species), scale = place.spriteScale || 1;
    const pose = this.isPosing() ? this.pose : null;
    const anim = pose && pose.anim !== 'walk' ? pose.anim : this.moving ? 'walk' : 'idle';
    const flip = pose ? pose.faceRight : this.flip, back = pose ? false : this.back;
    const hop = (this.moving ? -Math.abs(Math.sin(this.bob * 1.6)) * HOP_PX : Math.sin(this.bob) * 1.2) - (pose ? pose.lift : 0);
    const water = this.findWaterLook();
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
    ctx.save();
    // bơi hay lội: phần dưới mực nước bị che, gợn sóng quanh mực nước
    const waterline = water === 'swim' || water === 'wade' ? this.y + FOOT_Y - h * (water === 'swim' ? SWIM_DEPTH_SHARE : WADE_DEPTH_SHARE) : null;
    if (waterline !== null) { ctx.beginPath(); ctx.rect(this.x - h * 2, waterline - h * 3, h * 4, h * 3); ctx.clip(); }
    if (this.spawnT > 0 && this.phase === 'out') {
      // vừa bung ra: bóng trắng mờ rồi hiện dần màu thật như trong trận
      ctx.globalAlpha = 1 - (this.spawnT / SPAWN_T) * 0.8;
      drawTintedMon(ctx, mon, this.x, mid + hop, size, flip, anim, back, WHITE, this.spawnT / SPAWN_T, 1, false);
    } else if (this.phase === 'out') PG.drawMon(ctx, mon.species, this.x, mid + hop, size, flip, anim, pose ? pose.animT ?? undefined : undefined, mon, back);
    ctx.restore();
    const emote = pose ? pose.emote : this.emoteT > 0 ? this.emote : null;
    if (emote && this.phase === 'out') drawEmote(ctx, this.x, mid + hop - h / 2 - 3, emote);
    ctx.restore();
    if (waterline !== null) drawRipples(ctx, this.x, waterline, this.bob, h * 0.35);
    if (pose && pose.hitAt) drawHitSpark(ctx, pose.hitAt.x, this.y + (FOOT_Y - h / 2) * scale, pose.hitAt.k);
    const T = PG.CONFIG.TILE, tx = Math.floor(this.x / T), ty = Math.floor((this.y + SHADOW_Y) / T);
    if (place.tile(tx, ty) === TILE.TALL) place.drawTallGrass(ctx, tx * T, ty * T);
  }

  // Bóng bay, bóng mở, tia đỏ, Pokémon đang bị thu về và ánh loé: vẽ đè lên mọi thứ khác, trên toạ độ màn hình
  // (World.toScreen) để tay chủ và Pokémon chiếu đúng chỗ của từng người cả ở góc nhìn 2.5D
  drawEffects(ctx, place) {
    if (place !== this.place) return;
    const at = (spot) => place.toScreen(spot.x, spot.y, spot.lift), scale = place.spriteScale || 1;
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
    if (this.phase === 'recall') this.drawRecall(ctx, at(findHand(this.owner, scale)), at({ x: this.x, y: footY, lift: h / 2 }), h);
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

// Chỗ follower đi tới: điểm cách owner gap px dọc lối owner đã đi (trail). Owner đứng yên mà Pokémon đã đứng gần hơn thế thì cứ đứng
// đó (trả về chính nó), không đi lại đè lên chủ (lối mới bắt đầu thì điểm cũ nhất là ngay chỗ chủ đứng)
export function findFollowSpot(follower, owner, trail, gap) {
  if (!owner.moving && Math.hypot(follower.x - owner.x, follower.y - owner.y) <= gap) return follower;
  return findTrailPoint(trail, owner.x, owner.y, gap);
}

// Hai Pokémon a, b (Follower hay Pokémon hoang dã) chơi một cảnh quanh (x, y); gap theo bề ngang hai con cho khỏi đè lên nhau
export function startPlay(kind, a, b, x, y, options = {}) {
  const gap = (PG.mapMonHeight(a.mon.species) + PG.mapMonHeight(b.mon.species)) * 0.35;
  return { scene: createScene(kind, x, y, Math.random, { gap, ...options }), a, b };
}

// Các Pokémon người chơi đang cho ra ngoài, theo thứ tự ra (con đầu đi sát người chơi nhất)
class PartyFollowers {
  constructor() {
    this.members = [];
    this.trail = [];       // lối người chơi đã đi, cả nhóm đi theo
    this.place = null;
    this.idleT = 0;        // giây người chơi đứng yên
    this.plays = [];       // cảnh chơi đang diễn: { scene, a, b } (startPlay)
    this.lastX = 0; this.lastY = 0;
  }

  isOut(mon) { return !!mon && this.members.some(member => member.mon === mon); }

  // Chạm ô Pokémon trong thanh đội hình (ngoài trời hay trong nhà). Bóng đang bay hay đang thu về thì chờ xong đã.
  toggle(game, mon) {
    const place = game.scene === 'interior' && game.interior ? game.interior.drawProxy : game.world;
    const member = this.members.find(m => m.mon === mon);
    if (member) {
      if (member.phase !== 'out') return;
      if (member.stowed) return this.remove(member);   // đang tạm trong bóng: thu về luôn, không cần tia đỏ
      this.endPlayOf(member);
      return member.startRecall();
    }
    if (this.members.length < MAX_OUT) return this.throwOut(place, mon);
    // đủ con ở ngoài rồi: con ra lâu nhất về bóng, xong thì tung con này ra
    const oldest = this.members.find(m => m.phase === 'out' && !m.next);
    if (!oldest) return;
    if (oldest.stowed) { this.remove(oldest); return this.throwOut(place, mon); }
    this.endPlayOf(oldest);
    oldest.startRecall();
    oldest.next = mon;
  }

  throwOut(place, mon) {
    const member = new Follower(mon);
    member.throwOut(place, place.player);
    if (place !== this.place) this.trail = [{ x: member.x, y: member.y }];   // đường đi bắt đầu từ chỗ bóng rơi
    this.place = place;
    this.lastX = place.player.x; this.lastY = place.player.y;
    this.members.push(member);
  }

  remove(member) {
    this.endPlayOf(member);
    this.members = this.members.filter(m => m !== member);
  }

  // Mở lại game: các con đang ở ngoài lúc lưu ra đứng sẵn sau người chơi, không tung bóng lại (update đặt chỗ vì chưa gắn với place nào)
  restore(mons) {
    this.members = mons.slice(0, MAX_OUT).map(mon => Object.assign(new Follower(mon), { phase: 'out' }));
    this.place = null; this.plays = [];
  }

  // uid các con sẽ ở ngoài khi xong hoạt cảnh đang chạy (đang thu về để đổi con thì là con sắp ra), để lưu vào save
  get savedUids() {
    return this.members.map(m => (m.phase === 'recall' ? m.next : m.mon)).filter(Boolean).map(mon => mon.uid);
  }

  // gọi mỗi khung hình từ World.update, Interior.update hay GymInterior.update
  update(dt, place, game) {
    // rời đội (gửi vào Box, trao đổi, sang vùng khác) hay ngất trong trận: về bóng luôn
    for (const member of this.members) if (!game.state.party.includes(member.mon) || member.mon.fainted) this.remove(member);
    if (!this.members.length) return;
    const p = place.player, scale = place.spriteScale || 1;
    if (place !== this.place || Math.hypot(p.x - this.lastX, p.y - this.lastY) > TELEPORT_PX * scale) {
      // vừa vào nhà, ra khỏi nhà, vào hang hay qua ô dịch chuyển: các con đứng ngay sau người chơi, bỏ hoạt cảnh dở dang
      for (const member of this.members) if (member.phase === 'recall') this.remove(member);
      for (const member of this.members) member.snapTo(place, p, p.x, p.y);
      Object.assign(this, { place, trail: [{ x: p.x, y: p.y }], plays: [] });
    }
    this.lastX = p.x; this.lastY = p.y;
    this.idleT = p.moving ? 0 : this.idleT + dt;
    if (p.moving) for (const member of this.members) { this.endPlayOf(member); member.wander = null; }
    const gaps = [];
    for (const member of this.members) gaps.push((gaps.length ? gaps[gaps.length - 1] : 0) + member.gapFor() * scale);
    extendTrail(this.trail, p.x, p.y, gaps[gaps.length - 1] + TRAIL_SPARE * scale);
    if (this.idleT > PLAY_AFTER_SECONDS) this.updatePlay(dt, place);
    this.members.forEach((member, i) => {
      const target = member.pose || member.wander || findFollowSpot(member, p, this.trail, gaps[i]);
      const speed = member.wander && !member.pose ? WANDER_SPEED : FOLLOW_MAX_SPEED;
      if (member.update(dt, target, speed) !== 'recalled') return;
      this.remove(member);
      if (member.next && game.state.party.includes(member.next) && !member.next.fainted) this.throwOut(place, member.next);
    });
  }

  // Người chơi đứng yên: mỗi con đã ra hẳn thì lúc đi loanh quanh, lúc rủ con khác đuổi nhau, chào nhau hay đấu tập
  updatePlay(dt, place) {
    for (const play of this.plays) {
      if (advanceScene(play.scene, dt)) this.endPlay(play);
      else { play.a.pose = findPlayPose(play.scene, 'a'); play.b.pose = findPlayPose(play.scene, 'b'); }
    }
    const free = this.members.filter(m => m.phase === 'out' && !m.stowed && !m.pose);
    for (const member of free) {
      member.playT = (member.playT ?? 0) - dt;
      if (member.playT > 0 || member.pose) continue;
      member.playT = pickBetween(WANDER_SECONDS);
      const partner = free.find(other => other !== member && !other.pose);
      const kind = PLAY_KINDS[Math.floor(Math.random() * PLAY_KINDS.length)];
      const spot = partner && Math.random() < PAIR_CHANCE && this.findPlaySpot(place, member, partner);
      if (spot) {
        const play = startPlay(kind, member, partner, spot.x, spot.y);
        this.plays.push(play);
        member.pose = findPlayPose(play.scene, 'a'); partner.pose = findPlayPose(play.scene, 'b');
        partner.playT = member.playT;
        continue;
      }
      member.wander = this.findPlaySpot(place, member) || member.wander;
      if (Math.random() < CHEER_CHANCE) Object.assign(member, { emote: Math.random() < 0.5 ? '♪' : '♥', emoteT: EMOTE_SECONDS });
    }
  }

  // Chỗ trống quanh người chơi cho member chơi (cùng partner thì đủ rộng cho cả hai đứng hai bên), đi thẳng tới được không vướng
  // cây, tường, quầy (Pokémon không tự tìm đường vòng khi chơi); null nếu quanh đó chật quá
  findPlaySpot(place, member, partner) {
    const p = place.player, scale = place.spriteScale || 1;
    const halfWidth = partner ? (PG.mapMonHeight(member.mon.species) + PG.mapMonHeight(partner.mon.species)) * 0.6 * scale : 0;
    for (let i = 0; i < PLAY_SPOT_TRIES; i++) {
      const angle = Math.random() * Math.PI * 2, distance = (PLAY_MIN_PX + Math.random() * (PLAY_RADIUS - PLAY_MIN_PX)) * scale;
      const x = p.x + Math.cos(angle) * distance, y = p.y + Math.sin(angle) * distance;
      const isOpen = [-halfWidth, 0, halfWidth].every(dx => !place.collides(x + dx, y, LANDING_CLEARANCE * scale, false)
        && member.canStandAt(x + dx, y) && (!partner || partner.canStandAt(x + dx, y)));
      const isReachable = [0.33, 0.66].every(k => !place.collides(member.x + (x - member.x) * k, member.y + (y - member.y) * k, 0, false));
      if (isOpen && isReachable) return { x, y };
    }
    return null;
  }

  endPlay(play) {
    this.plays = this.plays.filter(other => other !== play);
    for (const member of [play.a, play.b]) Object.assign(member, { pose: null, wander: { x: member.x, y: member.y } });
  }

  endPlayOf(member) {
    const play = this.plays.find(other => other.a === member || other.b === member);
    if (play) this.endPlay(play);
  }

  // Các con đang đứng ở place, để vẽ xen theo chiều sâu
  findVisible(place) { return this.members.filter(member => member.isVisible(place)); }

  drawEffects(ctx, place) { for (const member of this.members) member.drawEffects(ctx, place); }

  isInWay(place, fromX, fromY, x, y, gap) {
    return this.members.some(member => member.isInWay(place, fromX, fromY, x, y, gap));
  }
}

export const followers = new PartyFollowers();
PG.followers = followers;   // ui.js: chạm ô đội hình gọi PG.followers.toggle
