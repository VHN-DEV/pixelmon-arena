// Màn tiêu đề: cảnh động sau menu chính. Hai Pokémon ngẫu nhiên đấu minh hoạ trên một sàn đấu,
// dùng chung bộ vẽ sàn (BattleFx) và hiệu ứng chiêu với trận thật. Chỉ để trang trí, không đụng dữ liệu game.
(function () {
  const { W: ARENA_W, H: ARENA_H } = PG.ARENA;
  const FIGHTER_SIZE = 104;           // cùng cỡ sprite với trận thật
  const FIGHTER_Y = ARENA_H * 0.55;
  const SECONDS_BETWEEN_ATTACKS = 1.6;
  const SECONDS_PER_DUEL = 14;        // hết lượt này thì đổi cặp Pokémon và sàn đấu
  const HIT_DISTANCE = 30;            // đạn bay tới gần mục tiêu chừng này thì tính là trúng
  const PROJECTILE_LIFE = 2.5;        // đạn bắn chệch (chiêu nhiều viên) tự biến mất sau chừng này giây
  const CAMERA_ZOOM = 1.35;           // phóng thêm so với vừa khít màn hình
  const MAX_HALF_GAP = 180;           // mỗi Pokémon cách giữa sân tối đa chừng này đơn vị sàn (màn hình rộng)
  const VISIBLE_GAP_SHARE = 0.32;     // trên màn hẹp: mỗi Pokémon cách giữa 32% bề rộng đang thấy
  const DEMO_THEMES = ['grass', 'forest', 'sand', 'rock', 'water', 'town', 'shrine', 'snow', 'volcano'];
  // Chỉ dùng chiêu đánh từ xa mà Pokémon đứng yên vẫn đẹp: bắn đạn và giáng đòn từ trên xuống
  const DEMO_MOVE_KINDS = ['projectile', 'strike'];

  const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];
  const isDemoMove = (id) => PG.MOVES[id] && PG.MOVES[id].power > 0 && DEMO_MOVE_KINDS.includes(PG.MOVES[id].kind);
  // loài không có sheet PMD (vẽ bằng ảnh Gen 5) không có hành động nào: đứng yên
  const hasAnimation = (speciesId, anim) => !!PG.SPECIES[speciesId].sprite?.[anim];

  // Ưu tiên chiêu Pokémon học được; không có thì lấy chiêu cùng hệ, cuối cùng là chiêu bất kỳ
  function pickDemoMove(speciesId) {
    const species = PG.SPECIES[speciesId];
    const learned = species.learnset.map(([, id]) => id).filter(isDemoMove);
    if (learned.length) return PG.MOVES[pickRandom(learned)];
    const allDemoMoves = Object.keys(PG.MOVES).filter(isDemoMove);
    const sameType = allDemoMoves.filter(id => species.types.includes(PG.MOVES[id].type));
    return PG.MOVES[pickRandom(sameType.length ? sameType : allDemoMoves)];
  }

  // Đối tượng "fighter" tối giản: chỉ những trường mà hook hiệu ứng chiêu đọc tới
  function createFighter(speciesId, x, facing) {
    return { x, y: FIGHTER_Y, facing, hop: 0, mon: { species: speciesId, name: PG.SPECIES[speciesId].name }, action: null };
  }

  class TitleScene {
    constructor() {
      this.startDuel();
    }

    startDuel() {
      const speciesIds = Object.keys(PG.SPECIES);
      this.fx = new PG.BattleFx(pickRandom(DEMO_THEMES), {});
      this.fighters = [
        createFighter(pickRandom(speciesIds), ARENA_W / 2 - MAX_HALF_GAP, 0),
        createFighter(pickRandom(speciesIds), ARENA_W / 2 + MAX_HALF_GAP, Math.PI),
      ];
      // Nạp trước các sprite sắp dùng để khỏi hiện hình tròn giữ chỗ trong khung hình đầu
      for (const fighter of this.fighters) {
        for (const anim of ['idle', 'shoot', 'attack', 'hurt']) if (hasAnimation(fighter.mon.species, anim)) PG.getSprite(fighter.mon.species, anim);
      }
      this.projectiles = [];
      this.strikes = [];
      this.attackerIndex = 0;
      this.attackTimer = 1;
      this.duelTimer = SECONDS_PER_DUEL;
    }

    update(dt) {
      this.fx.update(dt);
      this.duelTimer -= dt;
      // Chỉ đổi cặp đấu khi không còn đòn nào đang bay, để hiệu ứng không bị cắt ngang
      if (this.duelTimer <= 0 && !this.projectiles.length && !this.strikes.length) {
        this.startDuel();
        return;
      }
      this.attackTimer -= dt;
      if (this.attackTimer <= 0 && this.duelTimer > 0) {
        this.attack();
        this.attackTimer = SECONDS_BETWEEN_ATTACKS;
      }
      for (const fighter of this.fighters) this.updateAction(fighter, dt);
      this.updateProjectiles(dt);
      this.updateStrikes(dt);
    }

    updateAction(fighter, dt) {
      if (!fighter.action) return;
      fighter.action.t += dt;
      if (fighter.action.t >= PG.monAnimLength(fighter.mon.species, fighter.action.anim)) fighter.action = null;
    }

    playAction(fighter, anim) {
      fighter.action = hasAnimation(fighter.mon.species, anim) ? { anim, t: 0 } : null;
    }

    attack() {
      const attacker = this.fighters[this.attackerIndex];
      const target = this.fighters[1 - this.attackerIndex];
      this.attackerIndex = 1 - this.attackerIndex;
      const move = pickDemoMove(attacker.mon.species);
      const angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      this.playAction(attacker, move.kind === 'projectile' ? 'shoot' : 'attack');
      this.fx.cast(attacker, target, move, angle);
      if (move.kind === 'strike') {
        const strike = { owner: attacker, target, move, x: target.x, y: target.y, r: move.radius, t: move.delay, max: move.delay };
        this.fx.strikeSpawned(strike);
        this.strikes.push(strike);
        return;
      }
      // Chiêu nhiều viên toả theo góc như trong trận thật
      const count = move.count || 1, spread = move.spread || 0;
      for (let i = 0; i < count; i++) {
        const shotAngle = angle + (count > 1 ? (i - (count - 1) / 2) * spread : 0);
        const projectile = {
          owner: attacker, target, move,
          x: attacker.x + Math.cos(shotAngle) * HIT_DISTANCE, y: attacker.y + Math.sin(shotAngle) * HIT_DISTANCE,
          vx: Math.cos(shotAngle) * move.speed, vy: Math.sin(shotAngle) * move.speed,
          size: move.size || 10, life: PROJECTILE_LIFE, powerScale: 1, dist: 0,
        };
        this.fx.projectileSpawned(projectile);
        this.projectiles.push(projectile);
      }
    }

    updateProjectiles(dt) {
      for (const projectile of this.projectiles) {
        projectile.x += projectile.vx * dt;
        projectile.y += projectile.vy * dt;
        projectile.life -= dt;
        this.fx.projectileTick(projectile, dt);
        const { target } = projectile;
        if (Math.hypot(target.x - projectile.x, target.y - projectile.y) < HIT_DISTANCE) {
          projectile.life = 0;
          this.hit(projectile.owner, target, projectile.move);
        }
      }
      this.projectiles = this.projectiles.filter(projectile => projectile.life > 0);
    }

    updateStrikes(dt) {
      for (const strike of this.strikes) {
        strike.t -= dt;
        if (strike.t > 0) continue;
        this.fx.strikeLand(strike);
        this.hit(strike.owner, strike.target, strike.move);
      }
      this.strikes = this.strikes.filter(strike => strike.t > 0);
    }

    hit(attacker, target, move) {
      this.playAction(target, 'hurt');
      this.fx.impact(target, move, 1, false, attacker);
    }

    draw(ctx, viewWidth, viewHeight) {
      const fx = this.fx;
      // Cận cảnh: phủ kín màn hình rồi phóng thêm. Màn hình hẹp (cửa sổ dọc, điện thoại) không thu nhỏ cảnh
      // mà kéo hai Pokémon lại gần nhau để cả hai vẫn nằm trong khung
      const scale = Math.max(viewWidth / ARENA_W, viewHeight / ARENA_H) * CAMERA_ZOOM;
      const halfGap = Math.min(MAX_HALF_GAP, (viewWidth / scale) * VISIBLE_GAP_SHARE);
      this.fighters[0].x = ARENA_W / 2 - halfGap;
      this.fighters[1].x = ARENA_W / 2 + halfGap;
      const [shakeX, shakeY] = fx.shakeOffset();
      ctx.fillStyle = fx.arena.out;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      ctx.save();
      // Điểm giữa hai Pokémon nằm ở 55% chiều cao màn hình, giữa logo phía trên và nút phía dưới
      ctx.translate(viewWidth / 2 - (ARENA_W / 2 - shakeX) * scale, viewHeight * 0.55 - (FIGHTER_Y - shakeY) * scale);
      ctx.scale(scale, scale);
      fx.drawArena(ctx);
      fx.drawDecals(ctx);
      for (const strike of this.strikes) fx.drawStrikeGround(ctx, strike);
      for (const fighter of this.fighters) this.drawFighter(ctx, fighter);
      for (const projectile of this.projectiles) fx.drawProjectile(ctx, projectile);
      for (const strike of this.strikes) fx.drawStrikeAir(ctx, strike);
      fx.drawAnims(ctx);
      fx.drawParticles(ctx);
      fx.drawFlash(ctx);
      ctx.restore();
      // Tối dần ở trên và dưới để logo và nút đọc rõ trên nền động
      const shade = ctx.createLinearGradient(0, 0, 0, viewHeight);
      shade.addColorStop(0, 'rgba(6,8,20,0.78)');
      shade.addColorStop(0.35, 'rgba(6,8,20,0.2)');
      shade.addColorStop(0.6, 'rgba(6,8,20,0.3)');
      shade.addColorStop(1, 'rgba(6,8,20,0.88)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    drawFighter(ctx, fighter) {
      const isLeftFighter = fighter === this.fighters[0];
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(fighter.x, fighter.y + 22, 30, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      const action = fighter.action;
      // Sprite mặc định nhìn sang trái; Pokémon bên trái lật lại để nhìn đối thủ
      PG.drawMon(ctx, fighter.mon.species, fighter.x, fighter.y - 8, FIGHTER_SIZE, isLeftFighter,
        action ? action.anim : 'idle', action ? action.t : undefined);
    }
  }

  PG.TitleScene = TitleScene;
})();
