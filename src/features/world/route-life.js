// Ngoài trời sống động hơn (World gọi mỗi khung hình, World vẽ):
// - Pokémon hoang dã ở gần nhau đôi khi chơi với nhau: đuổi nhau, chào nhau hay đấu tập (pokemon-play.js); không con nào bị thương.
// - Huấn luyện viên NPC đi dạo trên đường cùng Pokémon của họ (Follower của follower.js, như Pokémon của người chơi): lúc cho ra đi
//   cùng, lúc thu vào bóng. Gặp Pokémon hoang dã vừa sức thì tới gần, ném bóng cho Pokémon của mình ra (nếu nó đang trong bóng),
//   đánh cho con hoang dã yếu đi rồi mới ném bóng bắt (route-hunt.js: lúc nào ném, bóng nào); thoát ra thì đánh tiếp rồi ném quả
//   khác, hết bóng thì thôi; Pokémon của mình gục thì thu về. Gặp huấn luyện viên khác thì đấu một trận nhỏ, con thua ngất và được chủ thu về.
// Chỉ để ngắm: người chơi không đấu với họ và đi xuyên qua được; Pokémon hoang dã đang chơi vẫn gặp được như thường.
import { drawBallSprite } from '../../rendering/ball-sprite.js';
import { drawNpc, findNpcWalkFrame } from './npc-sprites.js';
import { TILE } from './region-builder.js';
import { findTilePath } from './townsfolk-schedule.js';
import { FOOT_OFFSET, OUTDOOR_SCALE, findFacing } from './townsfolk.js';
import { extendTrail } from './follow-trail.js';
import { FAINT_SECONDS, HIT_SHARE, SPAR_ROUND_SECONDS, advanceScene, findPlayPose } from './pokemon-play.js';
import { LOWEST_PREY_HP, MAX_THROWS, findHitDamage, findHuntCatchChance, isWorthHunting, pickHuntBall, shouldThrow } from './route-hunt.js';
import { Follower, drawEmote, drawGlow, drawTintedMon, findFollowSpot, findHand, startPlay } from './follower.js';

const T = PG.CONFIG.TILE;
// Pokémon hoang dã chơi với nhau
const WILD_PLAY_CHECK_SECONDS = 1;   // mỗi chừng này giây xem có cặp nào bắt đầu chơi
const WILD_PLAY_CHANCE = 0.35;       // khả năng mỗi lần xem thì một cặp ở gần nhau bắt đầu chơi
const WILD_PLAY_RANGE = 4 * T;       // px: hai con gần nhau chừng này mới chơi với nhau
const PLAY_KINDS = ['chase', 'greet', 'spar'];
const SCENE_SPEED = 200;             // px/s: Pokémon hoang dã chạy tới chỗ của nó trong cảnh, theo kịp cú húc
const POSE_REACH_PX = 6;             // như follower.js: tới gần chỗ của cảnh chừng này thì làm động tác của cảnh
const FLEE_SPEED = 120, FLEE_SECONDS = 1.6;   // con thoát khỏi bóng chạy mất
// Huấn luyện viên trên đường
const ROUTE_TRAINERS = 3;            // số huấn luyện viên quanh người chơi cùng lúc
const SPAWN_TILES = [9, 19];         // xuất hiện cách người chơi chừng này ô, như Pokémon hoang dã (World.spawnRoamers)
const DESPAWN_TILES = 26;
const SPAWN_TRIES = 20;
const STROLL_TILES = 5;              // mỗi lần dạo đi tới một ô cách chừng này ô
const STROLL_TRIES = 6;
const WALK_SPEED = 48;               // px/giây, thong thả như người dân (townsfolk.js)
const WALK_FRAMES_PER_SECOND = 6;
const IDLE_SECONDS = [2, 5];
const PATH_STEP_COST = 1, GROUND_STEP_COST = 3;   // thích đi trên đường mòn hơn băng qua cỏ
const BUDDY_OUT_CHANCE = 0.6;        // mới xuất hiện đã cho Pokémon ra đi cùng
const SEND_OUT_CHANCE = 0.4, RECALL_CHANCE = 0.15;
const HUNT_RANGE = 6 * T, HUNT_CHANCE = 0.6, HUNT_REACH = 2.5 * T;   // thấy Pokémon hoang dã trong chừng này px thì đi lại gần tới HUNT_REACH
const HUNT_FIGHT_SHARE = 0.6;        // chỗ đấu nằm giữa huấn luyện viên và con hoang dã, gần con hoang dã hơn
const DUEL_RANGE = 12 * T, DUEL_CHANCE = 0.5, DUEL_REACH = 5 * T;   // thấy người kia trong chừng này px thì đi lại gần tới DUEL_REACH
const CATCH_BALLS = ['poke_ball', 'poke_ball', 'great_ball', 'ultra_ball'];
const ROUTE_NPCS = ['bugCatcher', 'bugCatcherGirl', 'camper', 'camperGirl', 'picnicker', 'hiker', 'hikerGirl', 'ranger', 'rangerScout', 'explorer', 'capKid', 'blackBelt', 'beautyGirl'];
const DIRECTIONS = ['down', 'left', 'right', 'up'];
const NO_STANDING_TILES = new Set([TILE.CAVE, TILE.DOOR_CENTER, TILE.DOOR_GYM, TILE.DOOR_MART, TILE.DOOR_LEAGUE, TILE.DOOR_HOUSE]);
const GIVE_UP_SECONDS = 12;          // đi mãi chưa tới con hoang dã, hay bóng của người kia mãi chưa ra: thôi
const EMOTE_SECONDS = 1.2;
const HEAD_Y = 24;                   // px trên giữa người: bong bóng biểu cảm của huấn luyện viên
const HEARING_PX = 260;              // như follower.js: tiếng ném bóng, bóng lắc nghe được trong chừng này px quanh người chơi
// Bóng bắt: bay tới, hút con hoang dã vào, rơi xuống lắc tối đa ba lần rồi khoá (hay vỡ ra)
const BALL_FLY_SECONDS = 0.5, ABSORB_SECONDS = 0.45, WOBBLE_SECONDS = 0.6, WOBBLES = 3, CLICK_SECONDS = 1.1, BURST_SECONDS = 0.3;
const BALL_SIZE = 8, BALL_ARC_PX = 26, WOBBLE_ANGLE = 0.5, FOOT_Y = 9;

// bắt được: ba ngôi sao bung lên từ đỉnh bóng như màn bắt của người chơi (catch.css). px trên bản đồ: hướng bay [dx, dy] và cỡ, ngôi giữa to nhất
const STAR_FLIGHTS = [[-13, -9, 0.7], [0, -17, 1], [13, -9, 0.7]];
const STAR_RADIUS = 5, STAR_FLY_SHARE = 0.6, STAR_FADE_IN = 0.1, STAR_SPIN = 4;
// thanh máu nhỏ trên đầu hai con đang đấu (px trên bản đồ): thấy được huấn luyện viên chờ con hoang dã yếu đi mới ném bóng
const HP_BAR_W = 16, HP_BAR_H = 2, HP_BAR_LIFT = 4;

// ngôi sao năm cánh vàng, giữa trắng, quầng sáng vàng
function drawStar(ctx, x, y, r, turn) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(turn);
  ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = r;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5, reach = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd23a'; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const pickAny = (list) => list[Math.floor(Math.random() * list.length)];
const pickBetween = ([min, max]) => min + Math.random() * (max - min);

export class RouteLife {
  constructor(world) {
    this.world = world;
    this.plays = [];       // Pokémon hoang dã đang chơi với nhau: { scene, a, b } (startPlay)
    this.trainers = [];
    this.catches = [];     // bóng huấn luyện viên đang ném bắt Pokémon hoang dã
    this.checkT = 0;
    this.stepCostOf = (x, y) => this.findStepCost(x, y);
  }

  update(dt) {
    this.updateWildPlay(dt);
    if (!this.world.cave) {   // hang tối và hẹp: không có huấn luyện viên đi dạo
      this.spawnTrainers();
      for (const trainer of this.trainers) this.updateTrainer(trainer, dt);
    }
    for (const fling of [...this.catches]) this.updateCatch(fling, dt);
  }

  // ---------- Pokémon hoang dã chơi với nhau ----------

  updateWildPlay(dt) {
    const roamers = this.world.roamers;
    for (const play of [...this.plays]) {
      // một con đã gặp người chơi (vào trận) hay đã khuất xa: con kia thôi chơi
      if (!roamers.includes(play.a) || !roamers.includes(play.b) || advanceScene(play.scene, dt)) this.endWildPlay(play);
      else { this.moveRoamer(play.a, findPlayPose(play.scene, 'a'), dt); this.moveRoamer(play.b, findPlayPose(play.scene, 'b'), dt); }
    }
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = WILD_PLAY_CHECK_SECONDS;
    if (Math.random() > WILD_PLAY_CHANCE) return;
    const free = roamers.filter(r => !r.play && !r.mon.data.legendary);
    for (const a of free) {
      const b = free.find(other => other !== a && Math.hypot(other.x - a.x, other.y - a.y) < WILD_PLAY_RANGE);
      if (!b) continue;
      const play = startPlay(pickAny(PLAY_KINDS), a, b, (a.x + b.x) / 2, (a.y + b.y) / 2);
      if (!this.isOpenFor(play.scene, (x, y) => this.isWildGround(x, y))) continue;
      a.play = b.play = play;
      this.plays.push(play);
      return;
    }
  }

  endWildPlay(play) {
    this.plays = this.plays.filter(other => other !== play);
    for (const r of [play.a, play.b]) this.releaseRoamer(r);
  }

  // con hoang dã lại đi lang thang như thường (World.update)
  releaseRoamer(r) {
    Object.assign(r, { play: null, pose: null, vx: 0, vy: 0, timer: 0 });
  }

  // Con hoang dã đi tới chỗ của nó trong cảnh; vx, vy là vận tốc thật để World.drawRoamer vẽ dáng đi và hướng nhìn
  moveRoamer(r, pose, dt) {
    r.pose = pose;
    const dx = pose.x - r.x, dy = pose.y - r.y, distance = Math.hypot(dx, dy), step = Math.min(distance, SCENE_SPEED * dt);
    if (distance === 0 || dt === 0) { r.vx = r.vy = 0; return; }
    r.x += (dx / distance) * step; r.y += (dy / distance) * step;
    r.vx = (dx / distance) * (step / dt); r.vy = (dy / distance) * (step / dt);
  }

  // Cả hai chỗ đứng hai bên tâm cảnh (và vòng chạy đuổi) đều đứng được (canStand(x, y))
  isOpenFor(scene, canStand) {
    const reach = scene.gap * 1.5;
    return [[-reach, 0], [0, 0], [reach, 0], [0, -reach * 0.6], [0, reach * 0.6]].every(([dx, dy]) => canStand(scene.x + dx, scene.y + dy));
  }

  // Chỗ Pokémon hoang dã đi được (như World.update): đất liền, ngoài thị trấn, ngoài đường mòn
  isWildGround(x, y) {
    const world = this.world, tx = Math.floor(x / T), ty = Math.floor(y / T);
    return world.inBounds(tx, ty) && world.walkable(tx, ty) && world.biome[world.idx(tx, ty)] !== 'town' && world.tile(tx, ty) !== TILE.PATH;
  }

  // ---------- huấn luyện viên trên đường ----------

  // Ô huấn luyện viên đi được: đất liền ngoài thị trấn, không phải cửa nhà, miệng hang
  isRouteTile(tx, ty) {
    const world = this.world;
    return world.inBounds(tx, ty) && world.walkable(tx, ty) && world.biome[world.idx(tx, ty)] !== 'town' && !NO_STANDING_TILES.has(world.tile(tx, ty));
  }

  findStepCost(tx, ty) {
    if (!this.isRouteTile(tx, ty)) return Infinity;
    return this.world.tile(tx, ty) === TILE.PATH ? PATH_STEP_COST : GROUND_STEP_COST;
  }

  spawnTrainers() {
    const world = this.world, p = world.player, ptx = p.x / T, pty = p.y / T;
    // đi khuất xa thì thôi, trừ khi đang dở trận đấu hay đang bắt Pokémon (người kia vẫn chờ)
    this.trainers = this.trainers.filter(trainer => trainer.task || Math.hypot(trainer.x / T - ptx, trainer.y / T - pty) < DESPAWN_TILES);
    for (let tries = 0; this.trainers.length < ROUTE_TRAINERS && tries < SPAWN_TRIES; tries++) {
      const angle = Math.random() * Math.PI * 2, distance = pickBetween(SPAWN_TILES);
      const tx = Math.floor(ptx + Math.cos(angle) * distance), ty = Math.floor(pty + Math.sin(angle) * distance);
      if (!this.isRouteTile(tx, ty)) continue;
      const mon = world.makeWild(tx, ty);
      if (!mon || mon.data.legendary) continue;
      this.trainers.push(this.createTrainer(tx, ty, mon));
    }
  }

  // trainer: { npc, x, y (px, giữa người như người dân), dir, walk, moving, state ('idle' | 'walking' | 'hunt' | 'duel'), timer, path,
  // task (việc đang làm: bắt Pokémon hay đấu), buddy (Follower: Pokémon của họ; phase null là đang trong bóng), trail, emote, emoteT }
  createTrainer(tx, ty, mon) {
    const trainer = { npc: pickAny(ROUTE_NPCS), x: (tx + 0.5) * T, y: (ty + 0.5) * T, dir: pickAny(DIRECTIONS), walk: 0, moving: false,
      state: 'idle', timer: pickBetween(IDLE_SECONDS), path: [], task: null, emote: null, emoteT: 0 };
    trainer.trail = [{ x: trainer.x, y: trainer.y }];
    trainer.buddy = new Follower(mon);
    mon.ball = pickAny(CATCH_BALLS);
    if (Math.random() < BUDDY_OUT_CHANCE) trainer.buddy.snapTo(this.world, trainer, trainer.x, trainer.y);
    else trainer.buddy.phase = null;
    return trainer;
  }

  updateTrainer(trainer, dt) {
    trainer.emoteT = Math.max(0, trainer.emoteT - dt);
    trainer.moving = false;
    if (trainer.state === 'walking') this.walkAlong(trainer, dt);
    else if (trainer.state === 'idle') {
      trainer.timer -= dt;
      if (trainer.timer <= 0) this.pickActivity(trainer);
    } else if (trainer.state === 'hunt') this.updateHunt(trainer, dt);
    else if (trainer.state === 'duel' && trainer.task.host === trainer) this.updateDuel(trainer.task, dt);
    this.updateBuddy(trainer, dt);
  }

  // Pokémon của huấn luyện viên đi sau họ dọc lối họ đi, hay tới chỗ của nó trong trận đấu
  updateBuddy(trainer, dt) {
    const buddy = trainer.buddy;
    if (!buddy.phase) return;
    extendTrail(trainer.trail, trainer.x, trainer.y, buddy.gapFor() * 2);
    const target = buddy.pose || findFollowSpot(buddy, trainer, trainer.trail, buddy.gapFor());
    if (buddy.update(dt, target) === 'recalled') buddy.phase = null;
  }

  pickActivity(trainer) {
    const isBuddyOut = trainer.buddy.phase === 'out' && !trainer.buddy.stowed;
    // săn cả khi Pokémon còn trong bóng: tới gần con hoang dã rồi mới ném bóng cho nó ra đấu
    const prey = (isBuddyOut || !trainer.buddy.phase) && Math.random() < HUNT_CHANCE && this.findPrey(trainer);
    if (prey) return this.startHunt(trainer, prey);
    const rival = isBuddyOut && Math.random() < DUEL_CHANCE && this.findRival(trainer);
    if (rival) return this.startDuel(trainer, rival);
    if (!trainer.buddy.phase && Math.random() < SEND_OUT_CHANCE) {
      trainer.buddy.throwOut(this.world, trainer);
      return this.rest(trainer);
    }
    if (isBuddyOut && Math.random() < RECALL_CHANCE) {
      trainer.buddy.startRecall();
      return this.rest(trainer);
    }
    this.stroll(trainer);
  }

  rest(trainer, seconds = pickBetween(IDLE_SECONDS)) {
    Object.assign(trainer, { state: 'idle', timer: seconds, task: null, path: [] });
  }

  cheer(actor, emote) {
    Object.assign(actor, { emote, emoteT: EMOTE_SECONDS });
  }

  // Dạo tới một ô gần đó theo đường mòn (findTilePath như người dân)
  stroll(trainer) {
    const start = { x: Math.floor(trainer.x / T), y: Math.floor(trainer.y / T) };
    for (let i = 0; i < STROLL_TRIES; i++) {
      const goal = { x: start.x + Math.round((Math.random() * 2 - 1) * STROLL_TILES), y: start.y + Math.round((Math.random() * 2 - 1) * STROLL_TILES) };
      if (!this.isRouteTile(goal.x, goal.y)) continue;
      const path = findTilePath(this.stepCostOf, start, goal);
      if (!path || !path.length) continue;
      Object.assign(trainer, { state: 'walking', path });
      return;
    }
    this.rest(trainer);
  }

  walkAlong(trainer, dt) {
    const next = trainer.path[0];
    if (!next) return this.rest(trainer);
    if (this.stepToward(trainer, (next.x + 0.5) * T, (next.y + 0.5) * T, dt)) trainer.path.shift();
  }

  // Bước về (x, y); true khi đã tới nơi
  stepToward(trainer, x, y, dt) {
    const dx = x - trainer.x, dy = y - trainer.y, distance = Math.hypot(dx, dy), step = Math.min(distance, WALK_SPEED * dt);
    if (distance > 0) {
      trainer.x += (dx / distance) * step; trainer.y += (dy / distance) * step;
      trainer.dir = findFacing(dx, dy);
      trainer.walk += dt * WALK_FRAMES_PER_SECOND;
      trainer.moving = true;
    }
    return step >= distance;
  }

  // Đường thẳng từ (x0, y0) tới (x1, y1) toàn ô huấn luyện viên đi được (đi thẳng tới, không cần tìm đường)
  isClearLine(x0, y0, x1, y1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (T / 2));
    for (let i = 1; i < steps; i++) {
      if (!this.isRouteTile(Math.floor((x0 + ((x1 - x0) * i) / steps) / T), Math.floor((y0 + ((y1 - y0) * i) / steps) / T))) return false;
    }
    return true;
  }

  // ---------- bắt Pokémon hoang dã ----------

  findPrey(trainer) {
    return this.world.roamers.find(r => !r.play && !r.mon.data.legendary && isWorthHunting(trainer.buddy.mon.level, r.mon.level)
      && Math.hypot(r.x - trainer.x, r.y - trainer.y) < HUNT_RANGE && this.isClearLine(trainer.x, trainer.y, r.x, r.y));
  }

  // Con hoang dã đứng lại nhìn (World.update không cho nó đi lang thang khi có play), huấn luyện viên đi lại gần
  startHunt(trainer, prey) {
    // preyHp, buddyHp: phần máu còn lại (0..1) của con hoang dã và Pokémon của huấn luyện viên; throws: số bóng đã ném
    const task = { kind: 'hunt', prey, stage: 'approach', play: null, waitT: 0, preyHp: 1, buddyHp: 1, throws: 0 };
    Object.assign(trainer, { state: 'hunt', task, path: [] });
    prey.play = task;
    this.moveRoamer(prey, { x: prey.x, y: prey.y, lift: 0, anim: 'idle', animT: null, faceRight: trainer.x > prey.x, emote: '!', hitAt: null }, 0);
    this.cheer(trainer, '!');
  }

  updateHunt(trainer, dt) {
    const task = trainer.task, prey = task.prey, buddy = trainer.buddy;
    if (task.stage === 'throw') return;   // bóng đang bay, lắc (updateCatch)
    // người chơi đã gặp nó trước (vào trận), hay Pokémon của huấn luyện viên đang đấu mà về bóng: thôi
    if (!this.world.roamers.includes(prey) || (task.stage !== 'approach' && buddy.phase !== 'out')) return this.endHunt(trainer);
    if (task.stage === 'approach') {
      const dx = prey.x - trainer.x, dy = prey.y - trainer.y;
      task.waitT += dt;
      if (task.waitT > GIVE_UP_SECONDS) return this.endHunt(trainer);
      if (Math.hypot(dx, dy) > HUNT_REACH) return this.stepToward(trainer, prey.x, prey.y, dt);
      trainer.dir = findFacing(dx, dy);
      // tới gần rồi mới ném bóng cho Pokémon của mình ra đấu, chờ nó ra hẳn
      if (!buddy.phase) { buddy.throwOut(this.world, trainer); return this.cheer(trainer, '!'); }
      if (buddy.phase !== 'out') return;
      // Pokémon của huấn luyện viên đứng bên phía huấn luyện viên, con hoang dã bên kia; đấu tới khi huấn luyện viên thôi (Infinity)
      const buddyIsLeft = trainer.x <= prey.x;
      const play = buddyIsLeft ? startPlay('spar', buddy, prey, 0, 0) : startPlay('spar', prey, buddy, 0, 0);
      Object.assign(play.scene, { x: trainer.x + dx * HUNT_FIGHT_SHARE, y: trainer.y + dy * HUNT_FIGHT_SHARE, duration: Infinity });
      if (!this.isOpenFor(play.scene, (x, y) => this.isRouteTile(Math.floor(x / T), Math.floor(y / T)))) return this.endHunt(trainer);
      Object.assign(task, { stage: 'fight', play, buddyRole: buddyIsLeft ? 'a' : 'b', preyRole: buddyIsLeft ? 'b' : 'a', hits: 0, round: 0 });
      return;
    }
    const scene = task.play.scene;
    if (task.stage === 'lost') {
      if (advanceScene(scene, dt)) return this.loseHunt(trainer);
    } else {
      advanceScene(scene, dt);
      // mỗi lượt một bên húc trúng (lượt chẵn vai 'a', như findPlayPose); máu mất theo chênh cấp, con hoang dã không bao giờ ngất
      const hitsDue = Math.floor(scene.t / SPAR_ROUND_SECONDS - HIT_SHARE) + 1;
      for (; task.hits < hitsDue; task.hits++) {
        const isBuddyHit = (task.hits % 2 === 0 ? 'a' : 'b') === task.buddyRole;
        if (isBuddyHit) task.preyHp = Math.max(LOWEST_PREY_HP, task.preyHp - findHitDamage(buddy.mon.level, prey.mon.level, Math.random));
        else task.buddyHp = Math.max(0, task.buddyHp - findHitDamage(prey.mon.level, buddy.mon.level, Math.random));
      }
      // hết mỗi lượt huấn luyện viên tính tiếp: Pokémon của mình gục thì thua; con hoang dã đủ yếu (hay mình sắp gục) thì ném bóng
      const round = Math.floor(scene.t / SPAR_ROUND_SECONDS);
      if (round > task.round) {
        task.round = round;
        if (task.buddyHp <= 0) {
          Object.assign(scene, { loser: task.buddyRole, duration: scene.t + FAINT_SECONDS });   // ngất tại chỗ (findPlayPose)
          task.stage = 'lost';
        } else if (shouldThrow(task.preyHp, task.buddyHp, findHitDamage(prey.mon.level, buddy.mon.level, () => 1))) {
          buddy.pose = { ...findPlayPose(scene, task.buddyRole), anim: 'idle', animT: null, hitAt: null };   // đứng chờ bóng lắc
          task.stage = 'throw';
          return this.throwBall(trainer, prey);
        }
      }
    }
    buddy.pose = findPlayPose(scene, task.buddyRole);
    this.moveRoamer(prey, findPlayPose(scene, task.preyRole), dt);
  }

  // Pokémon của huấn luyện viên gục: chủ thu nó về, con hoang dã chạy mất
  loseHunt(trainer) {
    const prey = trainer.task.prey;
    trainer.buddy.pose = null;
    trainer.buddy.startRecall();
    this.releaseRoamer(prey);
    this.flee(prey, trainer);
    this.cheer(trainer, '...');
    this.rest(trainer);
  }

  flee(prey, trainer) {
    const away = Math.atan2(prey.y - trainer.y, prey.x - trainer.x);
    Object.assign(prey, { vx: Math.cos(away) * FLEE_SPEED, vy: Math.sin(away) * FLEE_SPEED, timer: FLEE_SECONDS });
  }

  endHunt(trainer) {
    const prey = trainer.task.prey;
    if (prey.play === trainer.task) this.releaseRoamer(prey);
    trainer.buddy.pose = null;
    this.rest(trainer);
  }

  // Ném bóng vào con hoang dã đã yếu: bóng chọn theo con mồi, máu càng thấp càng dễ bắt; lúc ném đã định bắt được hay không,
  // như trận thật lắc bóng rồi mới biết
  throwBall(trainer, prey) {
    const task = trainer.task, isRare = !!prey.mon.data.rare, ball = pickHuntBall(prey.mon.level, isRare);
    const isCaught = Math.random() < findHuntCatchChance(task.preyHp, PG.ITEMS[ball].ball, isRare);
    task.throws++;
    this.catches.push({ trainer, prey, ball, stage: 'fly', t: 0, from: findHand(trainer), isCaught,
      wobbles: isCaught ? WOBBLES : 1 + Math.floor(Math.random() * (WOBBLES - 1)), shakes: 0 });
    this.sfx('throwBall', prey);
  }

  sfx(name, spot) {
    const player = this.world.player;
    if (Math.hypot(spot.x - player.x, spot.y - player.y) < HEARING_PX) PG.Audio.sfx(name);
  }

  updateCatch(fling, dt) {
    fling.t += dt;
    const { prey, trainer } = fling;
    if (fling.stage === 'fly' && fling.t >= BALL_FLY_SECONDS) {
      // bóng chạm: con hoang dã bị hút vào, không ai gặp được nó nữa
      this.world.roamers = this.world.roamers.filter(r => r !== prey);
      Object.assign(fling, { stage: 'absorb', t: 0 });
    } else if (fling.stage === 'absorb' && fling.t >= ABSORB_SECONDS) Object.assign(fling, { stage: 'wobble', t: 0 });
    else if (fling.stage === 'wobble') {
      const shakes = Math.floor(fling.t / WOBBLE_SECONDS);
      if (shakes > fling.shakes) { fling.shakes = shakes; this.sfx('shake', prey); }
      if (shakes < fling.wobbles) return;
      Object.assign(fling, { stage: fling.isCaught ? 'click' : 'burst', t: 0 });
      this.sfx(fling.isCaught ? 'caught' : 'breakFree', prey);
      if (fling.isCaught) {
        this.cheer(trainer, '♪');
        this.cheer(trainer.buddy, '♥');
        return;
      }
      // thoát ra: con hoang dã hiện lại chỗ bóng; còn bóng thì Pokémon của huấn luyện viên đánh tiếp rồi ném quả khác,
      // hết bóng thì nó chạy mất
      this.world.roamers.push(prey);
      this.releaseRoamer(prey);
      const task = trainer.task;
      if (task.throws < MAX_THROWS && trainer.buddy.phase === 'out') {
        prey.play = task;
        trainer.buddy.pose = null;
        Object.assign(task, { stage: 'approach', waitT: 0 });
        this.cheer(trainer, '!');
        return;
      }
      this.flee(prey, trainer);
      this.cheer(trainer, '...');
    } else if ((fling.stage === 'click' && fling.t >= CLICK_SECONDS) || (fling.stage === 'burst' && fling.t >= BURST_SECONDS)) {
      this.catches = this.catches.filter(other => other !== fling);
      if (trainer.task?.stage !== 'throw') return;   // đã quay lại đánh tiếp
      trainer.buddy.pose = null;
      this.rest(trainer);
    }
  }

  // ---------- hai huấn luyện viên đấu nhau ----------

  findRival(trainer) {
    return this.trainers.find(other => other !== trainer && other.state !== 'hunt' && other.state !== 'duel'
      && (other.buddy.phase === 'out' || !other.buddy.phase) && !other.buddy.stowed
      && Math.hypot(other.x - trainer.x, other.y - trainer.y) < DUEL_RANGE && this.isClearLine(trainer.x, trainer.y, other.x, other.y));
  }

  startDuel(host, guest) {
    const task = { kind: 'duel', host, guest, play: null, waitT: 0 };
    for (const [trainer, other] of [[host, guest], [guest, host]]) {
      Object.assign(trainer, { state: 'duel', task, path: [], dir: findFacing(other.x - trainer.x, other.y - trainer.y) });
      if (!trainer.buddy.phase) trainer.buddy.throwOut(this.world, trainer);
      this.cheer(trainer, '!');
    }
  }

  updateDuel(task, dt) {
    const { host, guest } = task;
    if (!task.play) {
      task.waitT += dt;
      if (task.waitT > GIVE_UP_SECONDS) return this.endDuel(task, null);
      // người rủ đấu đi lại gần, người kia đứng chờ nhìn sang
      const dx = guest.x - host.x, dy = guest.y - host.y;
      guest.dir = findFacing(-dx, -dy);
      if (Math.hypot(dx, dy) > DUEL_REACH) return this.stepToward(host, guest.x, guest.y, dt);
      host.dir = findFacing(dx, dy);
      if (host.buddy.phase !== 'out' || guest.buddy.phase !== 'out') return;   // bóng còn đang bay
      const left = host.x <= guest.x ? host : guest, right = left === host ? guest : host;
      const play = startPlay('spar', left.buddy, right.buddy, (host.x + guest.x) / 2, (host.y + guest.y) / 2, { loser: Math.random() < 0.5 ? 'a' : 'b' });
      if (!this.isOpenFor(play.scene, (x, y) => this.isRouteTile(Math.floor(x / T), Math.floor(y / T)))) return this.endDuel(task, null);
      Object.assign(task, { play, left, right });
      return;
    }
    if (!advanceScene(task.play.scene, dt)) {
      task.left.buddy.pose = findPlayPose(task.play.scene, 'a');
      task.right.buddy.pose = findPlayPose(task.play.scene, 'b');
      return;
    }
    this.endDuel(task, task.play.scene.loser === 'a' ? task.left : task.right);
  }

  // Hết trận: chủ con thua thu nó về, người thắng vui mừng; rồi ai lại đi đường nấy
  endDuel(task, loser) {
    for (const trainer of [task.host, task.guest]) {
      trainer.buddy.pose = null;
      this.rest(trainer);
      if (!loser) continue;
      if (trainer === loser) {
        trainer.buddy.startRecall();
        this.cheer(trainer, '...');
      } else {
        this.cheer(trainer, '♪');
        this.cheer(trainer.buddy, '♪');
      }
    }
  }

  // ---------- vẽ ----------

  // Huấn luyện viên và Pokémon đi cùng họ, để World vẽ xen theo chiều sâu: { x, footY, draw }
  findEntities(ctx) {
    const list = [];
    for (const trainer of this.trainers) {
      list.push({ x: trainer.x, footY: trainer.y + 12, draw: () => this.drawTrainer(ctx, trainer) });
      const buddy = trainer.buddy;
      if (buddy.phase && buddy.isVisible(this.world)) list.push({ x: buddy.x, footY: buddy.y + 12, draw: () => buddy.draw(ctx) });
    }
    return list;
  }

  drawTrainer(ctx, trainer) {
    const frame = trainer.moving ? findNpcWalkFrame(trainer.npc, trainer.walk) : undefined;
    // drawNpc đặt chân ở y + 13 lần tỉ lệ: dời lên để chân đứng cùng hàng với chân người chơi (như người dân)
    drawNpc(ctx, trainer.npc, Math.round(trainer.x), Math.round(trainer.y + FOOT_OFFSET * (1 - OUTDOOR_SCALE)), trainer.dir, OUTDOOR_SCALE, frame);
    if (trainer.emoteT > 0) drawEmote(ctx, trainer.x, trainer.y - HEAD_Y, trainer.emote);
  }

  // Bóng tung ra, tia thu về của Pokémon huấn luyện viên và bóng ném bắt Pokémon hoang dã: trên toạ độ màn hình (World.toScreen)
  drawEffects(ctx) {
    for (const trainer of this.trainers) if (trainer.buddy.phase) trainer.buddy.drawEffects(ctx, this.world);
    for (const fling of this.catches) this.drawCatch(ctx, fling);
    for (const trainer of this.trainers) {
      const task = trainer.task;
      if (task?.kind !== 'hunt' || (task.stage !== 'fight' && task.stage !== 'lost')) continue;
      this.drawHpBar(ctx, task.prey, task.preyHp, 1);
      this.drawHpBar(ctx, trainer.buddy, task.buddyHp, this.world.spriteScale || 1);
    }
  }

  // thanh máu trên đầu con mon (roamer hay Follower: x, y, mon), màu như thanh máu trong trận
  drawHpBar(ctx, who, hp, scale) {
    const at = this.world.toScreen(who.x, who.y + FOOT_Y, PG.mapMonHeight(who.mon.species) * scale + HP_BAR_LIFT);
    const w = HP_BAR_W * at.s, h = HP_BAR_H * at.s, x = at.x - w / 2, y = at.y - h;
    ctx.fillStyle = 'rgba(16,19,28,0.85)';
    ctx.fillRect(x - at.s, y - at.s, w + 2 * at.s, h + 2 * at.s);
    ctx.fillStyle = hp > 0.5 ? '#4cd964' : hp > 0.2 ? '#ffcc00' : '#ff3b30';
    ctx.fillRect(x, y, w * hp, h);
  }

  drawCatch(ctx, fling) {
    const world = this.world, prey = fling.prey, h = PG.mapMonHeight(prey.mon.species);
    const at = (x, y, lift) => world.toScreen(x, y, lift);
    const body = at(prey.x, prey.y + FOOT_Y, h / 2), ground = at(prey.x, prey.y + FOOT_Y, BALL_SIZE / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (fling.stage === 'fly') {
      const from = at(fling.from.x, fling.from.y, fling.from.lift), k = Math.min(1, fling.t / BALL_FLY_SECONDS);
      const x = from.x + (body.x - from.x) * k, y = from.y + (body.y - from.y) * k - Math.sin(k * Math.PI) * BALL_ARC_PX * body.s;
      drawBallSprite(ctx, fling.ball, x, y, BALL_SIZE * body.s, { spin: fling.t * 20 });
    } else if (fling.stage === 'absorb') {
      // con hoang dã trắng loá, co lại vào bóng đang mở
      const k = Math.min(1, fling.t / ABSORB_SECONDS), size = PG.mapMonSize(prey.mon.species, h, 'idle', prey.mon) * body.s;
      if (k < 1) drawTintedMon(ctx, prey.mon, body.x, body.y, size, prey.vx > 0, 'idle', false, '#fff', Math.min(1, k * 3), 1 - k, false);
      drawBallSprite(ctx, fling.ball, body.x, body.y - h * 0.4 * body.s, BALL_SIZE * body.s, { open: true });
    } else if (fling.stage === 'wobble') {
      // rơi xuống đất, lắc qua lắc lại ở nửa đầu mỗi nhịp
      // đèn đỏ ở nút sáng dần khi bóng nghiêng, tắt khi bóng đứng yên ở nửa sau nhịp
      const k = (fling.t % WOBBLE_SECONDS) / WOBBLE_SECONDS, angle = k < 0.5 ? Math.sin(k * 2 * Math.PI * 2) * WOBBLE_ANGLE : 0;
      drawBallSprite(ctx, fling.ball, ground.x, ground.y, BALL_SIZE * ground.s, { spin: angle, light: k < 0.5 ? Math.sin(k * 2 * Math.PI) : 0 });
    } else if (fling.stage === 'click') {
      drawBallSprite(ctx, fling.ball, ground.x, ground.y, BALL_SIZE * ground.s);
      // ba ngôi sao bung ra từ đỉnh bóng, vừa bay vừa xoay, chậm dần rồi mờ đi
      const k = Math.min(1, fling.t / CLICK_SECONDS), go = 1 - (1 - Math.min(1, k / STAR_FLY_SHARE)) ** 3;
      ctx.globalAlpha = k < STAR_FADE_IN ? k / STAR_FADE_IN : k > STAR_FLY_SHARE ? (1 - k) / (1 - STAR_FLY_SHARE) : 1;
      const top = ground.y - (BALL_SIZE / 2) * ground.s;
      for (const [dx, dy, size] of STAR_FLIGHTS) {
        drawStar(ctx, ground.x + dx * go * ground.s, top + dy * go * ground.s, STAR_RADIUS * size * ground.s * (0.3 + 0.7 * go), Math.sign(dx || 1) * go * STAR_SPIN);
      }
    } else {
      // vỡ ra: bóng mở, ánh trắng loé
      const k = fling.t / BURST_SECONDS;
      drawBallSprite(ctx, fling.ball, ground.x, ground.y, BALL_SIZE * ground.s, { open: true });
      drawGlow(ctx, body.x, body.y, h * (0.5 + k * 0.6) * body.s, `rgba(255,255,255,${0.9 * (1 - k)})`, 'rgba(255,255,255,0)');
    }
    ctx.restore();
  }
}
