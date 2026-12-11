// Real-time arena battle. Both sides move freely; moves have hitboxes you can dodge.
// After each move a fighter is "tired" for MOVE_COOLDOWN_BASE * (1 + TIREDNESS_FACTOR * missingHp%).
(function () {
  const { CONFIG, MOVES } = PG;
  const ARENA_W = PG.ARENA.W, ARENA_H = PG.ARENA.H;
  const RADIUS = 30;
  const LUNGE_SPEED = 1100;
  // Arena-fighter mechanics
  const ROLL_TIME = 0.3, ROLL_SPEED = 620, ROLL_CD = 0.85;   // dodge roll: invulnerable while rolling
  const CHARGE_FULL = 0.8;                                     // hold a move this long for a full charge
  // Each type's ultimate (unlocked when the special meter is full). look: which strike visuals to borrow.
  const ULTS = {
    normal: ['Breakneck Blitz', 'generic'], fire: ['Inferno Overdrive', 'fire_blast'], water: ['Hydro Vortex', 'generic'],
    grass: ['Bloom Doom', 'generic'], electric: ['Gigavolt Havoc', 'thunder'], ice: ['Subzero Slammer', 'generic'],
    fighting: ['All-Out Pummeling', 'generic'], poison: ['Acid Downpour', 'sludge_bomb'], ground: ['Tectonic Rage', 'dig'],
    flying: ['Supersonic Skystrike', 'generic'], psychic: ['Shattered Psyche', 'psychic'], bug: ['Savage Spin-Out', 'generic'],
    rock: ['Continental Crush', 'rock_slide'], ghost: ['Never-Ending Nightmare', 'night_shade'], dragon: ['Devastating Drake', 'generic'],
    dark: ['Black Hole Eclipse', 'night_shade'], steel: ['Corkscrew Crash', 'generic'], fairy: ['Twinkle Tackle', 'generic'],
  };
  const INTRO_TIME = 1.5;
  // Trận mô phỏng theo bước cố định, không theo tần số màn hình, để hai máy (PvP) chạy ra cùng kết quả
  const STEP_SECONDS = 1 / 60;
  const MAX_STEP_DEBT_SECONDS = 0.25;
  const MOVE_SLOTS = [0, 1, 2, 3];
  const TAP_ACTIONS = ['move0', 'move1', 'move2', 'move3', 'bond', 'mega', 'dodge', 'ult', 'switch', 'run'];
  // Lệnh người chơi trong một bước { x, y, held: [4 bool], taps: [hành động] } là JSON thuần, gửi qua mạng được.
  // Đây là nguồn lệnh từ bàn phím / cảm ứng của máy này; PvP sẽ thêm nguồn lệnh cùng dạng nhận từ đối thủ.
  let pendingSwitchTo = null;   // nút đổi nhanh trên HUD: số thứ tự con muốn đổi trong đội, đi kèm lệnh của bước kế tiếp
  const localControls = {
    read() {
      const I = PG.Input, a = I.axis(), switchTo = pendingSwitchTo;
      pendingSwitchTo = null;
      return { x: a.x, y: a.y, held: MOVE_SLOTS.map(i => I.held('move' + i)), taps: TAP_ACTIONS.filter(action => I.consume(action)), switchTo };
    },
    discard() { PG.Input.clear(); pendingSwitchTo = null; },
  };
  // Chữ, màu và âm thanh khi vùng nguy hiểm gây sát thương
  const HAZARD_LOOK = {
    poison: { icon: '☠', color: '#c86cd8', sfx: 'poison' },
    fire: { icon: '🔥', color: '#ff8c3a', sfx: 'burn' },
    electric: { icon: '⚡', color: '#ffe14a', sfx: 'hit' },
  };
  const THROW_T = 0.6, RECALL_T = 0.5;   // Poké Ball flight when sending out; red-beam recall
  // Bóng đặc biệt như trong phim: hệ số bắt khi đúng hoàn cảnh lấy theo bản gốc, sai hoàn cảnh thì chỉ như Poké Ball.
  // Trận ở đây diễn ra liên tục nên "lượt đầu" và "số lượt" của bản gốc được đổi thành số giây.
  // Bóng chỉ ném ở màn bắt sau khi hạ Pokémon hoang dã, nên thời gian là lúc trận vừa đánh xong.
  const QUICK_BALL_SECONDS = 5;          // Quick Ball: mấy giây đầu sau màn giới thiệu
  const TIMER_BALL_FULL_SECONDS = 30;    // Timer Ball tăng dần tới ×4 sau ngần này giây
  const FAST_BALL_MIN_SPEED = 100;       // Fast Ball: loài có chỉ số Tốc gốc từ mức này
  const BERRY_EAT_HP_RATIO = 0.5;        // quả mọng được ăn khi máu còn từ một nửa trở xuống
  // Trạng thái như trong phim: chiêu có status { kind, chance } gây ra khi trúng (tỉ lệ của bản gốc), vùng độc/lửa trên sàn cũng có thể gây.
  // Trận diễn ra liên tục nên "mỗi lượt" của bản gốc đổi thành mỗi STATUS_TICK_SECONDS giây; độc mất máu gấp đôi bỏng như bản gốc.
  const STATUS_TICK_SECONDS = 2;
  const STATUS_LOOK = {
    poison: { label: PG.t('PSN'), message: (name) => PG.t('{name} was poisoned!', { name }), color: '#a040c0', tickRatio: 1 / 16, icon: '☠', fx: 'poison', sfx: 'poison' },
    burn: { label: PG.t('BRN'), message: (name) => PG.t('{name} was burned!', { name }), color: '#e0562a', tickRatio: 1 / 32, icon: '🔥', fx: 'fire', sfx: 'burn' },
    freeze: { label: PG.t('FRZ'), message: (name) => PG.t('{name} was frozen solid!', { name }), color: '#3aa8e0', fx: 'freeze' },
    paralysis: { label: PG.t('PAR'), message: (name) => PG.t('{name} is paralyzed! It may be unable to move!', { name }), color: '#e8c020', fx: 'electric' },
    sleep: { label: PG.t('SLP'), message: (name) => PG.t('{name} fell asleep!', { name }), color: '#8a90b0' },
    // lú lẫn không phải trạng thái chính (không ghi vào mon.status): đi cùng độc / bỏng… được, mất khi về bóng
    confusion: { label: PG.t('CNF'), message: (name) => PG.t('{name} became confused!', { name }), color: '#d070c0' },
  };
  // hệ Điện không bị tê liệt như bản gốc (từ Gen 6)
  const STATUS_IMMUNE_TYPES = { poison: ['poison', 'steel'], burn: ['fire'], freeze: ['ice'], paralysis: ['electric'], sleep: [], confusion: [] };
  // ánh tím (độc) / đỏ (bỏng) trên người Pokémon trong chốc lát sau mỗi lần mất máu
  const STATUS_TINT = { poison: 'sepia(1) hue-rotate(240deg) saturate(2.5)', burn: 'sepia(1) hue-rotate(-30deg) saturate(3)' };
  const STATUS_TINT_SECONDS = 0.4;
  const HAZARD_STATUS = { poison: 'poison', fire: 'burn' };   // vùng độc làm trúng độc, nền lửa làm bỏng
  const HAZARD_STATUS_CHANCE = 0.1;      // cơ hội mỗi lần vùng nguy hiểm gây sát thương
  const BURN_CONTACT_POWER = 0.5;        // bỏng: đòn cận chiến chỉ còn một nửa sức (bản gốc: đòn vật lý)
  const FREEZE_MIN_SECONDS = 2, FREEZE_MAX_SECONDS = 4;   // băng tự tan sau khoảng này; trúng chiêu hệ Lửa thì tan ngay
  const FREEZE_IMMUNE_SECONDS = 4;       // vừa tan băng thì chưa bị đóng băng lại, để không bị khoá cứng liên tục
  const randomFreezeTime = (rng) => FREEZE_MIN_SECONDS + rng() * (FREEZE_MAX_SECONDS - FREEZE_MIN_SECONDS);
  // Tê liệt, ngủ, lú lẫn: số liệu theo Guide của pbranked (trận thời gian thực nên đổi lượt thành giây như các trạng thái khác)
  const PARALYSIS_SPEED = 0.55;          // tê liệt: chạy còn 55% tốc độ, kéo dài tới khi được chữa
  const PARALYSIS_FAIL_CHANCE = 0.22;    // tê liệt: chừng này phần lần ra chiêu bị cứng người, chiêu không ra
  const PARALYSIS_STOP_SECONDS = 0.67;   // cứng người thì đứng khựng chừng này
  const SLEEP_MIN_SECONDS = 2.5, SLEEP_MAX_SECONDS = 5;       // ngủ: không làm gì được, tự tỉnh sau khoảng này
  const SLEEP_SNORE_SECONDS = 1;         // đang ngủ thì cứ chừng này giây hiện chữ Z một lần
  const CONFUSE_MIN_SECONDS = 2.5, CONFUSE_MAX_SECONDS = 5;   // lú lẫn kéo dài khoảng này
  const CONFUSE_SELF_HIT_CHANCE = 1 / 3; // lú lẫn: chừng này phần đòn tấn công tự đánh vào mình
  const CONFUSE_SELF_HIT_POWER = 40;     // tự đánh mình: như đòn Vật lý 40 sức không hệ của bản gốc
  const randomSleepTime = (rng) => SLEEP_MIN_SECONDS + rng() * (SLEEP_MAX_SECONDS - SLEEP_MIN_SECONDS);
  const randomConfuseTime = (rng) => CONFUSE_MIN_SECONDS + rng() * (CONFUSE_MAX_SECONDS - CONFUSE_MIN_SECONDS);
  const CRIT_CHANCE = 1 / 20, CRIT_MULT = 1.5;   // chí mạng (pbranked): 1 trong 20 đòn, mạnh gấp rưỡi
  // Chống kéo dài trận (pbranked): mỗi con hồi máu 2 lần mỗi trận, tăng chỉ số 2 lần mỗi lần ra sân;
  // tự đổi Pokémon cách nhau 10 giây và con vừa ra phải ở sân ít nhất 4 giây
  const HEAL_USES_PER_BATTLE = 2;
  const BUFF_USES_PER_STINT = 2;
  const SWITCH_WAIT_SECONDS = 10, MIN_FIELD_SECONDS = 4;
  const BALL_RULES = {
    net_ball: (battle, mon) => (mon.types.includes('water') || mon.types.includes('bug') ? 3.5 : 1),
    nest_ball: (battle, mon) => Math.max(1, (41 - mon.level) / 10),
    dusk_ball: (battle) => (battle.opts.tod && battle.opts.tod.period === 'night' ? 3 : 1),
    quick_ball: (battle) => (battle.time <= INTRO_TIME + QUICK_BALL_SECONDS ? 5 : 1),
    timer_ball: (battle) => 1 + 3 * Math.min(1, Math.max(0, battle.time - INTRO_TIME) / TIMER_BALL_FULL_SECONDS),
    repeat_ball: (battle, mon) => (battle.opts.hasCaught && battle.opts.hasCaught(mon.species) ? 3.5 : 1),
    level_ball: (battle, mon) => {
      const levelRatio = battle.player.mon.level / mon.level;
      if (levelRatio >= 4) return 8;
      if (levelRatio >= 2) return 4;
      return levelRatio > 1 ? 2 : 1;
    },
    lure_ball: (battle) => (battle.opts.arena === 'ocean' ? 3 : 1),
    fast_ball: (battle, mon) => (mon.data.base.spd >= FAST_BALL_MIN_SPEED ? 4 : 1),
  };
  // Lá chắn của huấn luyện viên: chiêu đánh tới chỗ trainer đứng thì bị chặn lại (trainer không có máu, chỉ là hình ảnh).
  const TRAINER_SHIELD_RADIUS = 52;      // đủ bao trọn hình trainer cao 96 px
  const TRAINER_SHIELD_LIFT = 42;        // tâm lá chắn ở giữa thân, cao hơn chân trainer
  // Chế độ tự đánh (mặc định): Pokémon của người chơi tự di chuyển và né như AI, chỉ tung chiêu khi được ra lệnh.
  // Muốn điều khiển thẳng thì bật Hợp nhất (như Satoshi và Gekkouga).
  const PARTNER_AI_SKILL = 0.6;          // từ 0.5 trở lên AI mới biết lăn né
  const PARTNER_CLOSE_IN = 70;           // lệnh cận chiến / lao tới / đòn vùng: áp sát tới khoảng này để ra đòn
  // Bong bóng lời huấn luyện viên (cỡ chữ theo pixel màn hình để điện thoại vẫn đọc được)
  const BUBBLE_TIME = 1.4, BUBBLE_POP_TIME = 0.12, BUBBLE_FADE_TIME = 0.2;
  const BUBBLE_FONT = 17, BUBBLE_MIN_FONT = 13;
  const TRAINER_HEAD_LIFT = 90;          // đỉnh đầu trainer (hình 32 px × 3) cách chân chừng này
  // Camera áp sát khi hai Pokémon lại gần nhau (chỉ là cách vẽ trên máy này, không thuộc mô phỏng trận)
  const CAM_ZOOM = 1.35;                 // độ phóng to nhất, lúc hai bên đứng sát nhau
  const CAM_NEAR = 200, CAM_FAR = 420;   // khoảng cách trên sân: gần hơn NEAR là phóng hết cỡ, xa hơn FAR là nhìn toàn sân
  const CAM_EASE = 3;                    // tốc độ bám theo mỗi giây, để camera trôi mượt chứ không giật
  const CAM_LIFT = 30;                   // nhắm vào giữa thân Pokémon thay vì chân
  // "Camera êm" (tab Options): không rung màn hình, không phóng to, cho người dễ chóng mặt. Riêng máy này, nhớ cho lần sau.
  let calmCamera = false;
  try { calmCamera = localStorage.getItem('pg-calm-camera') === 'on'; } catch (e) { /* storage blocked: default off */ }
  PG.calmCamera = () => calmCamera;
  PG.setCalmCamera = (on) => { calmCamera = on; try { localStorage.setItem('pg-calm-camera', on ? 'on' : 'off'); } catch (e) { /* not remembered */ } };
  // Trận với trainer có giới hạn giờ (hoang dã thì không): số Pokémon của đội đông hơn + 1 phút,
  // 3 con 4 phút, 6 con 7 phút. Phần tư cuối là đấu sinh tử: mọi đòn mạnh dần, tới SUDDEN_DEATH_MAX lần lúc hết giờ.
  const SECONDS_PER_TEAM_SLOT = 60;
  const SUDDEN_DEATH_SHARE = 0.25;
  const SUDDEN_DEATH_MAX = 4;
  // Pokémon kiệt sức ngã gục (FAINT_FALL_T giây), nằm yên một lúc rồi huấn luyện viên mới thu về bằng tia đỏ
  const FAINT_FALL_T = 0.8, FAINT_LIE_T = 0.4;
  const FAINT_TILT = 1.4;                  // góc nằm nghiêng (rad, gần 80°)
  const AFTER_FAINT_T = FAINT_FALL_T + FAINT_LIE_T + RECALL_T;   // thu về xong mới tung Pokémon kế tiếp

  function stageMult(s) { return s >= 0 ? (2 + s) / 2 : 2 / (2 - s); }

  function isContact(mv) { return mv.kind === 'melee' || mv.kind === 'dash'; }

  // Đối thủ cách dist có nằm trong tầm chiêu không; chiêu tăng/giảm chỉ số, hồi máu thì dùng ở đâu cũng được.
  function isMoveInRange(mv, dist) {
    if (mv.kind === 'melee') return dist < (mv.range || 80) + RADIUS * 2 + CONFIG.MELEE_LUNGE;
    if (mv.kind === 'area') return dist < mv.radius + RADIUS;
    if (mv.kind === 'dash') return dist < 320;
    if (mv.kind === 'projectile' || mv.kind === 'strike') return dist < 520;
    return true;
  }

  // Contact-focused Pokemon (most damaging moves are melee/dash) get a speed bonus to close the gap.
  function isBrawler(mon) {
    const dmg = mon.moves.map(id => MOVES[id]).filter(m => m.power > 0);
    return dmg.length > 0 && dmg.filter(isContact).length * 2 > dmg.length;
  }

  // mv is optional: contact moves are cheaper than the base cooldown, recharge moves dearer.
  function moveCooldown(mon, mv) {
    const missing = (mon.maxHp - Math.max(0, mon.hp)) / mon.maxHp;
    const base = CONFIG.MOVE_COOLDOWN_BASE * (1 + CONFIG.TIREDNESS_FACTOR * missing);
    if (!mv) return base;
    return base * (mv.recharge || 1) * (isContact(mv) ? CONFIG.CONTACT_COOLDOWN_MULT : 1);
  }

  // Which of two clashing attacks wins: 'a', 'b', or null (they cancel out).
  // Type matchup decides first (Water beats Fire); otherwise a clearly stronger attack (1.5x) wins.
  function clashWinner(ma, scaleA, mb, scaleB) {
    const ea = PG.effectiveness(ma.type, [mb.type]), eb = PG.effectiveness(mb.type, [ma.type]);
    if (ea > eb) return 'a';
    if (eb > ea) return 'b';
    const pa = ma.power * scaleA, pb = mb.power * scaleB;
    if (pa >= pb * 1.5) return 'a';
    if (pb >= pa * 1.5) return 'b';
    return null;
  }

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Vật cản rắn (đá tảng, thùng gỗ) chặn đường đi, đạn, đòn cận chiến và đòn vùng; nhận đủ sát thương thì vỡ.
  // hpPerRadius: máu = bán kính × hệ số (đá 26-42 px có khoảng 100-170 máu, thùng gỗ ~15 px khoảng 75 máu);
  // minPower: chiêu yếu hơn chỉ làm bụi bay, không sứt mẻ; weakTo: hệ phá nhanh gấp WEAKNESS_MULT lần, kể cả chiêu yếu.
  const OBSTACLE_RULES = {
    rock: { hpPerRadius: 4, minPower: 60, weakTo: ['fighting', 'ground'] },
    crate: { hpPerRadius: 5, minPower: 0, weakTo: ['fire', 'fighting'] },
  };
  const isSolid = (o) => !!OBSTACLE_RULES[o.kind];
  const WEAKNESS_MULT = 2;
  const HEAVY_POWER = 60;                  // chiêu từ mức này trở lên đủ mạnh để đập vỡ mặt băng
  const SOLID_BLOCK_SHRINK = 0.85;         // đòn sượt qua mép đá vẫn lọt qua
  const OBSTACLE_SHAKE_TIME = 0.25;        // đá rung lên khi trúng đòn
  const OBSTACLE_CRACK_LINES = 5;          // số vết nứt khi đá sắp vỡ
  // Vật lý môi trường: nước gặp Băng thì đóng băng, băng gặp Lửa thì tan, gặp đòn mạnh hệ Giác đấu/Đất/Đá/Thép thì vỡ;
  // cỏ gặp Lửa thì cháy; nước gặp Điện thì nhiễm điện; chiêu Nước/Băng dập tắt lửa.
  const FREEZE_TIME = 0.5, MELT_TIME = 0.6;        // thời gian băng lan ra / tan hết (giây)
  const ICE_GRIP = 0.15;                           // độ bám trên băng (1 = bình thường): tăng tốc / phanh chậm, trượt đi
  const ICE_DAMPING = 0.985;                       // giảm tốc mỗi khung trên băng (ngoài băng là 0.9)
  const ICE_BREAKER_TYPES = ['fighting', 'ground', 'rock', 'steel'];
  const WATER_SHOCK = { kind: 'electric', dur: 2.5, pct: 0.03 };   // nước nhiễm điện: 3% máu mỗi 0,5 giây
  const GRASS_FIRE = { kind: 'fire', dur: 4, pct: 0.02 };          // cỏ cháy thành vùng lửa

  // Bờ hồ không tròn đều: bán kính dao động theo vài sóng sin có pha ngẫu nhiên (méo nhẹ, chỗ lồi chỗ lõm như vũng nước thật).
  const POOL_SQUASH = 0.75;                 // hồ nhìn nghiêng nên dẹt theo chiều dọc
  const POOL_OUTLINE_POINTS = 48;
  function makePoolWobble(rng) {
    return [[2, 0.08, 0.16], [3, 0.05, 0.12], [5, 0.03, 0.06]].map(([k, minAmp, maxAmp]) =>
      ({ k, amp: minAmp + rng() * (maxAmp - minAmp), phase: rng() * Math.PI * 2 }));
  }
  function poolRadiusAt(o, angle) {
    let k = 1;
    for (const w of o.wobble || []) k += w.amp * Math.sin(w.k * angle + w.phase);
    return o.r * k;
  }
  const poolSquash = (o) => (o.ry || o.r * POOL_SQUASH) / o.r;
  function insidePool(o, x, y) {
    const dx = x - o.x, dy = (y - o.y) / poolSquash(o);
    return Math.hypot(dx, dy) < poolRadiusAt(o, Math.atan2(dy, dx));
  }
  // Vẽ đường bờ hồ (grow: nới rộng ra bao nhiêu px, để vẽ bờ cát quanh mặt nước).
  function tracePool(ctx, o, grow = 0) {
    const squash = poolSquash(o);
    ctx.beginPath();
    for (let i = 0; i < POOL_OUTLINE_POINTS; i++) {
      const a = (i / POOL_OUTLINE_POINTS) * Math.PI * 2, rr = poolRadiusAt(o, a) + grow;
      ctx.lineTo(o.x + Math.cos(a) * rr, o.y + Math.sin(a) * (rr * squash + grow * (1 - squash)));
    }
    ctx.closePath();
  }

  // Vật thể vẽ sẵn của sàn pbranked (src/data/arenas/pbranked-arena-props.js) thành vật cản thật. Sàn có đá / thùng gỗ
  // riêng thì bỏ đá ngẫu nhiên của chặng đấu; vật cản ngẫu nhiên đè lên vật thể của sàn cũng bị bỏ.
  function withArenaProps(arenaKey, obstacles) {
    const props = (PG.PBRANKED_ARENA_PROPS[arenaKey] || []).map((p) => {
      const hp = isSolid(p) ? p.r * OBSTACLE_RULES[p.kind].hpPerRadius : 0;
      return Object.assign({}, p, { seed: Math.random() * 10, hp, maxHp: hp, hitT: 0, wobble: null });
    });
    if (!props.length) return obstacles;
    const arenaHasSolids = props.some(isSolid);
    const kept = obstacles.filter((o) => !(arenaHasSolids && isSolid(o)) && !props.some((p) => Math.hypot(p.x - o.x, p.y - o.y) < p.r + o.r));
    return [...kept, ...props];
  }

  // Ảnh vật thể sàn pbranked, tải một lần; vẽ chân vật thể tại (o.x, o.y), giữ nét pixel khi phóng to.
  const propImages = {};
  function drawPropSprite(ctx, sprite, o) {
    if (!propImages[sprite.src]) { propImages[sprite.src] = new Image(); propImages[sprite.src].src = sprite.src; }
    const img = propImages[sprite.src];
    if (!img.complete || !img.naturalWidth) return;   // chưa tải xong thì khung sau mới vẽ
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, o.x - sprite.ox, o.y - sprite.oy, sprite.w, sprite.h);
    ctx.imageSmoothingEnabled = smoothing;
  }

  // Place terrain features for a tournament stage, keeping both start spots and the middle lane clear.
  function makeObstacles(rng, kinds, count, existing = []) {
    const out = [];
    const clear = [[180, ARENA_H / 2], [ARENA_W - 180, ARENA_H / 2]];
    const counts = { rock: 6, pool: 4, grass: 5 };
    for (const kind of kinds) {
      let tries = 0, placed = 0;
      const n = count || (kinds.length > 1 ? Math.ceil(counts[kind] / 2) + 1 : counts[kind]);
      while (placed < n && tries++ < 200) {
        const r = kind === 'rock' ? 26 + rng() * 16 : 55 + rng() * 30;
        const x = 90 + rng() * (ARENA_W - 180), y = 80 + rng() * (ARENA_H - 150);
        if (clear.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < r + 90)) continue;
        if ([...existing, ...out].some(o => Math.hypot(o.x - x, o.y - y) < o.r + r + (kind === 'rock' || o.kind === 'rock' ? 50 : 10))) continue;
        const hp = isSolid({ kind }) ? r * OBSTACLE_RULES[kind].hpPerRadius : 0;
        out.push({ kind, x, y, r, seed: Math.random() * 10, hp, maxHp: hp, hitT: 0, wobble: kind === 'pool' ? makePoolWobble(rng) : null });
        placed++;
      }
    }
    return out;
  }

  // Projectile power by distance travelled.
  function falloff(dist) {
    if (dist <= CONFIG.FALLOFF_NEAR) return 1;
    const k = Math.min(1, (dist - CONFIG.FALLOFF_NEAR) / (CONFIG.FALLOFF_FAR - CONFIG.FALLOFF_NEAR));
    return 1 - k * (1 - CONFIG.FALLOFF_MIN);
  }

  class Fighter {
    constructor(mon, side, x, y, rng) {
      this.mon = mon;
      this.side = side; // 'player' | 'enemy'
      this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.grip = 1;        // độ bám mặt đất (< 1 khi đứng trên băng)
      this.facing = side === 'player' ? 0 : Math.PI;
      this.cd = 0; this.cdMax = 1;
      this.stages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
      this.dash = null;     // { vx, vy, t, move, hit, reach, lunge }
      this.flash = 0;       // hit flash
      this.stagger = 0;     // can't move or attack while > 0 (after taking a contact hit)
      this.hop = 0;         // little jump (Splash)
      this.faintT = 0;
      this.brawler = isBrawler(mon);
      // purely visual animation state
      this.spawnT = 0.45;                 // pop-out when sent into battle
      this.castT = 0; this.castAng = 0;   // lunge toward the target when using a move
      this.hitT = 0; this.hitAng = 0;     // recoil when hit
      this.flipK = side === 'player' ? -1 : 1; // eased facing: -1 faces right, 1 faces left
      this.phase = Math.random() * 10;    // idle breathing offset
      // arena-fighter state
      this.roll = null; this.rollCd = 0;          // dodge roll { t, vx, vy }
      this.charge = null;                         // holding a move to charge it { i, t }
      this.command = null;                        // chế độ tự đánh: chiêu đang chờ đủ tầm và hết mệt { i, charge }
      this.combo = 0; this.comboT = 0;            // consecutive hits landed
      this.meter = mon._meter || 0;               // special meter (0-100), kept when switching out
      this.statusT = STATUS_TICK_SECONDS;         // tới lần mất máu kế tiếp vì độc/bỏng
      this.frozenT = mon.status === 'freeze' ? randomFreezeTime(rng) : 0;   // còn bao lâu nữa thì tan băng
      this.freezeImmuneT = 0;
      this.sleepT = mon.status === 'sleep' ? randomSleepTime(rng) : 0;     // còn bao lâu nữa thì tỉnh
      this.confusedT = 0;   // còn lú lẫn bao lâu (mất khi về bóng: Fighter mới mỗi lần ra sân)
      this.buffUses = 0;    // số lần dùng chiêu tăng chỉ số trong lần ra sân này
      this.enteredAt = 0;   // battle.time lúc ra sân (bringIn ghi lại), để tính thời gian tối thiểu ở sân
    }
    get speed() {
      return (150 + this.mon.spd * 1.1) * stageMult(this.stages.spd) * (this.brawler ? CONFIG.BRAWLER_SPEED : 1) * (this.terrain || 1)
        * (this.charge ? 0.6 : 1) * (this.mon.status === 'paralysis' ? PARALYSIS_SPEED : 1);
    }
    get atk() { return this.mon.atk * stageMult(this.stages.atk); }
    get def() { return this.mon.def * stageMult(this.stages.def); }
    get spAtk() { return this.mon.spAtk * stageMult(this.stages.spAtk); }
    get spDef() { return this.mon.spDef * stageMult(this.stages.spDef); }
  }

  class Battle {
    // opts: { kind: 'wild'|'gym', party: Pokemon[], enemies: Pokemon[], gym, aiSkill, onEnd(result) , ui }
    constructor(opts) {
      this.opts = opts;
      // Cùng seed + cùng chuỗi lệnh thì trận diễn ra y hệt: cần cho PvP (hai máy cùng mô phỏng một trận)
      this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 32);
      this.rng = seededRand(this.seed);
      // thời gian khung hình chưa mô phỏng; bắt đầu từ nửa bước để khung 60 Hz lệch vài phần nghìn giây vẫn đúng một bước
      this.stepDebt = STEP_SECONDS / 2;
      // Đấu với bạn (PvP): bên 'enemy' cũng do người điều khiển, lệnh hai bên đến qua opts.lockstep (pvp-session.js).
      // Hai máy mô phỏng cùng một trận; localSide là bên của người đang cầm máy này (giao diện, màu vòng, kết quả).
      // Trận xếp hạng với bot cũng theo luật PvP nhưng không có enemyControls: bên kia do AI đánh.
      this.pvp = !!opts.pvp;
      this.localSide = opts.localSide || 'player';
      // Trạng thái riêng của người điều khiển mỗi bên: nguồn lệnh, Hợp nhất (điều khiển thẳng Pokémon),
      // đã tiến hoá Mega chưa (mỗi trận một lần như game gốc), AI di chuyển cho Pokémon khi tự đánh
      const createSide = (controls) => ({ controls, bond: false, megaUsed: false, ai: { think: 0, moveDelay: 0.6, strafe: 1, strafeT: 0 } });
      this.sides = { player: createSide(opts.controls || localControls), enemy: createSide(opts.enemyControls || null) };
      this.kind = opts.kind;
      this.party = opts.party;
      this.enemies = opts.enemies;
      // tải trước ảnh Gen 5 của cả hai đội và dạng Mega của con cầm đá, để lúc ra sân hay tiến hoá hiện đúng hình ngay
      for (const m of [...this.party, ...this.enemies]) PG.loadBattleMon(m.species, m);
      for (const m of this.pvp ? [...this.party, ...this.enemies] : this.party) if (m.megaForm()) PG.loadBattleMon(m.megaForm(), m);
      this.enemyIndex = 0;
      this.aiSkill = opts.aiSkill || 0.45;
      this.projectiles = [];
      this.strikes = [];
      this.hazards = [];        // lingering poison pools / burning ground
      this.texts = [];
      this.pp = new Map();      // mon uid -> { moveId: uses left }
      this.healUses = new Map(); // mon uid -> số lần đã dùng chiêu hồi máu trong trận (moveLocked)
      this.lastSwitchAt = { player: -Infinity, enemy: -Infinity };   // battle.time lần tự đổi Pokémon gần nhất mỗi bên
      for (const m of [...opts.party, ...opts.enemies]) m._meter = 0;
      this.cinematic = null;    // ultimate cut-in { t, max, name, by, color }
      this.introT = INTRO_TIME; // 'VS' splash; nobody can act until it ends
      this.overT = 0;           // time since the battle ended, for the result banner
      this.participants = new Set();
      this.state = 'fight'; // fight | choose | over
      this.time = 0;
      this.timeLimit = this.kind === 'wild' ? 0 : (Math.max(this.party.length, this.enemies.length) + 1) * SECONDS_PER_TEAM_SLOT;   // giây, 0 = không giới hạn
      this.ai = { think: 0, moveDelay: 0.6, strafe: 1, strafeT: 0 };   // AI của đối thủ máy
      this.bubbles = {};        // lời huấn luyện viên theo phía: { text, from, until }
      this.cam = { z: 1, x: ARENA_W / 2, y: ARENA_H / 2 };   // độ phóng và điểm nhìn của camera, xem updateCamera
      this.result = null;

      const lead = this.party.find(m => !m.fainted);
      this.player = new Fighter(lead, 'player', 180, ARENA_H / 2, this.rng);
      this.participants.add(lead);
      this.enemy = new Fighter(this.enemies[0], 'enemy', ARENA_W - 180, ARENA_H / 2, this.rng);
      this.boostEnemy(this.enemy);
      this.player.cd = 0.5; this.player.cdMax = 0.5;
      // đối thủ máy chờ lâu hơn một chút trước đòn đầu; đấu với bạn thì hai bên như nhau
      this.enemy.cd = this.enemy.cdMax = this.pvp ? this.player.cd : 1.0;
      this.stage = opts.stage || null; // tournament stage: { name, theme, terrain: ['rock'|'pool'|'grass'] }
      this.obstacles = this.stage ? makeObstacles(this.rng, this.stage.terrain || []) : [];
      // gym and tournament battles are played in a stadium: stands, a match-up banner and a couple of boulders
      this.stadium = this.kind === 'gym';
      this.fx = new PG.BattleFx(this.stage ? this.stage.theme : this.kind === 'gym' ? 'gym:' + opts.gym.type : (opts.arena || 'grass'),
        Object.assign({}, opts.tod, { stadium: this.stadium && (opts.tournament ? '#c9a227' : true), rng: this.rng }));
      this.obstacles = withArenaProps(this.fx.arenaKey, this.obstacles);
      this.debris = [];   // vật cản đã vỡ còn để lại đá vụn trên sàn
      if (this.stadium && !this.fx.arena.water && !this.obstacles.some(isSolid)) this.obstacles.push(...makeObstacles(this.rng, ['rock'], 2, this.obstacles));
      // Trainers stand at the ends of the field (a wild Pokémon has none) and send their Pokémon out in Poké Balls.
      const trainerAt = (key, side) => key && { key, side, x: side === 'player' ? 44 : ARENA_W - 44, y: ARENA_H / 2 + RADIUS * 0.8, throwAt: -9 };
      this.trainers = { player: trainerAt(opts.trainer, 'player'), enemy: this.kind === 'gym' ? trainerAt(opts.enemyTrainer || PG.trainerFor(opts.gym.leader, opts.trainer), 'enemy') : null };
      this.recalls = [];   // Pokémon going back into their ball: { species, x, y, flipK, tr, t }
      this.sendOut(this.player);
      this.sendOut(this.enemy);
      this.legendary = this.kind === 'wild' && !!this.enemy.mon.data.legendary;
      const enemyName = this.enemy.mon.name;
      if (this.legendary) this.log(PG.t('A legendary {name} appeared!', { name: enemyName }));
      else if (this.kind !== 'wild') this.log(PG.t('{trainer} sent out {name}!', { trainer: opts.gym.leader, name: enemyName }));
      else if (this.enemy.mon.shiny) this.log(PG.t('A wild shiny {name} appeared!', { name: enemyName }));
      else this.log(PG.t('A wild {name} appeared!', { name: enemyName }));
    }

    gainMeter(f, amount) {
      if (!f || f.mon.fainted) return;
      const was = f.meter;
      f.meter = Math.min(100, f.meter + amount);
      f.mon._meter = f.meter;
      if (was < 100 && f.meter >= 100) {
        this.floatText(f.x, f.y - 92, PG.t('ULTIMATE READY!'), '#ffcb05', 'big');
        PG.Audio.sfx('levelUp');
      }
    }


    // Dodge roll in a direction (or away from the opponent when standing still).
    startRoll(f, dx, dy) {
      if (f.roll || f.rollCd > 0 || f.dash || f.stagger > 0 || f.mon.fainted) return false;
      // a roll costs stamina (DODGE_TIREDNESS of the tiredness bar), so it needs that much left: too tired, no dodge
      const full = moveCooldown(f.mon), cost = full * CONFIG.DODGE_TIREDNESS;
      if (f.cd + cost > full + 1e-6) {
        if (f === this.player && !(f.tiredMsgT > this.time)) { this.floatText(f.x, f.y - 60, PG.t('Too tired to dodge!'), '#ff9a9a'); f.tiredMsgT = this.time + 0.8; }
        return false;
      }
      if (!dx && !dy) {
        // no direction held: sidestep (perpendicular to the opponent), toward the roomier side of the arena
        const o = f === this.player ? this.enemy : this.player, a = Math.atan2(o.y - f.y, o.x - f.x);
        const side = f.y + Math.cos(a) * 60 > ARENA_H / 2 ? -1 : 1;
        dx = -Math.sin(a) * side; dy = Math.cos(a) * side;
      }
      const l = Math.hypot(dx, dy) || 1;
      f.roll = { t: ROLL_TIME, vx: (dx / l) * ROLL_SPEED, vy: (dy / l) * ROLL_SPEED };
      f.rollCd = ROLL_CD; f.charge = null;
      // rolling is tiring: it eats into the move cooldown bar, so dodges can't be spammed for free
      f.cdMax = f.cd > 0 ? Math.max(f.cdMax, f.cd + cost) : full;
      f.cd = Math.max(0, f.cd) + cost;
      this.fx.dust(f.x, f.y + 22, 6, 1.2);
      PG.Audio.sfx('throwBall');
      return true;
    }

    // Ultimate: a huge type-based strike with a cinematic cut-in. Needs a full meter.
    useUltimate(f) {
      const target = f === this.player ? this.enemy : this.player;
      if (f.meter < 100 || f.roll || f.dash || f.stagger > 0 || f.mon.fainted || target.mon.fainted) return false;
      const type = f.mon.types[0], [name, look] = ULTS[type] || ULTS.normal;
      // chiêu tối thượng không có chiêu gốc để lấy loại, nên dùng chỉ số tấn công cao hơn của con này
      const mv = { id: look, name, type, power: 150, kind: 'strike', radius: 155, delay: 0.6, ult: true, special: f.mon.spAtk > f.mon.atk,
        hazard: type === 'fire' || type === 'poison' ? { kind: type, dur: 3, r: 110, pct: 0.02 } : undefined };
      f.meter = 0; f.mon._meter = 0; f.charge = null;
      f.cd = f.cdMax = 1.2;
      f.castT = 0.22; f.castAng = Math.atan2(target.y - f.y, target.x - f.x);   // ảnh Gen 5 không có động tác bắn: lao tới như dùng chiêu
      const s = { owner: f, move: mv, x: target.x, y: target.y, r: mv.radius, t: mv.delay, max: mv.delay };
      this.fx.strikeSpawned(s);
      this.strikes.push(s);
      this.cinematic = { t: 1.3, max: 1.3, name, by: f, type, color: PG.TYPES[type].color };
      this.fx.screenFlash(PG.TYPES[type].color, 0.45);
      this.fx.shake(10);
      PG.Audio.sfx('badge');
      this.trainerSay(f.side, `${name}!`);
      return true;
    }

    // Người chơi bấm nút chiêu. Hợp nhất: tung ngay như điều khiển tay. Tự đánh: huấn luyện viên hô lệnh,
    // Pokémon nhớ lệnh (lệnh mới thay lệnh cũ) và tung chiêu khi đủ tầm, hết mệt (followCommand).
    orderMove(f, i, charge) {
      if (this.sides[f.side].bond) { this.useMove(f, i, charge); return; }
      f.command = { i, charge };
      this.trainerSay(f.side, `${MOVES[f.mon.moves[i]].name}!`);
    }

    followCommand(f) {
      const command = f.command, target = this.opponentOf(f);
      if (!command || f.cd > 0 || f.charge || f.dash || f.roll || f.stagger > 0 || target.mon.fainted) return;
      if (!isMoveInRange(MOVES[f.mon.moves[command.i]], Math.hypot(target.x - f.x, target.y - f.y))) return;
      f.command = null;
      this.useMove(f, command.i, command.charge);
    }

    // Hợp nhất như Satoshi và Gekkouga: người chơi điều khiển thẳng Pokémon. Tắt thì Pokémon lại tự đánh, chờ lệnh.
    toggleBond(p) {
      const side = this.sides[p.side];
      side.bond = !side.bond;
      p.command = null;
      this.trainerSay(p.side, side.bond ? PG.t("{name}, let's fight as one!", { name: p.mon.name }) : PG.t("{name}, I'm counting on you!", { name: p.mon.name }));
      this.floatText(p.x, p.y - 70, side.bond ? PG.t('BOND!') : PG.t('AUTO'), side.bond ? '#5ec8ff' : '#e0e0e0', 'big');
      if (side.bond) { this.fx.screenFlash('#5ec8ff', 0.3); PG.Audio.sfx('levelUp'); }
    }

    // Chiêu thứ i của f với tới đối thủ ngay lúc này không: nút chiêu sáng viền khi vừa hết mệt vừa trong tầm
    moveInRange(f, i) {
      const target = this.opponentOf(f);
      const id = f.mon.moves[i];
      return !this.moveLocked(f, id) && isMoveInRange(MOVES[id], Math.hypot(target.x - f.x, target.y - f.y));
    }

    // Nút Mega bấm được: đang đánh, chưa dùng trong trận này và Pokémon trên sân cầm đúng đá Mega của nó
    canMega(f = this.me) {
      const mon = f.mon;
      return this.state === 'fight' && this.introT <= 0 && !this.sides[f.side].megaUsed && !mon.fainted && !!mon.megaForm();
    }

    // Tiến hoá Mega như trong phim: huấn luyện viên hô, Pokémon loé sáng rồi bung ra trong hình mới, giữ nguyên chỉ số tăng/giảm đang có
    megaEvolve(p) {
      const before = p.mon.name;
      if (!this.canMega(p) || !p.mon.megaEvolve()) return;
      this.sides[p.side].megaUsed = true;
      p.spawnT = 0.45;
      this.trainerSay(p.side, PG.t('{name}, Mega Evolve!', { name: before }));
      this.floatText(p.x, p.y - 70, PG.t('MEGA EVOLUTION!'), '#ff7ae0', 'big');
      this.fx.screenFlash('#ffd6fb', 0.45);
      this.fx.statusFx(p.x, p.y, 'shiny');
      PG.Audio.sfx('levelUp');
      this.log(PG.t('{name} has Mega Evolved into {form}!', { name: before, form: p.mon.data.name }));
    }

    // Lời huấn luyện viên trong bong bóng trên đầu (Pokémon hoang dã không có trainer thì thôi).
    // Hô lại đúng câu đang hiện thì chỉ kéo dài thêm, không bật lại bong bóng.
    trainerSay(side, text) {
      if (!this.trainers[side]) return;
      const current = this.bubbles[side];
      const isRepeat = current && current.text === text && this.time < current.until;
      this.bubbles[side] = { text, from: isRepeat ? current.from : this.time, until: this.time + BUBBLE_TIME };
    }

    // Tournament opponents can start with stat stages already raised.
    boostEnemy(f) {
      for (const [k, v] of Object.entries(this.opts.enemyStages || {})) f.stages[k] = v;
    }

    log(msg) { this.opts.ui.toast(msg); }

    // style: undefined (labels), 'dmg' (damage numbers) or 'big' (heavy / super-effective hits)
    // Gây trạng thái nếu Pokémon chưa có trạng thái chính nào và không miễn nhiễm (mỗi lúc chỉ một: độc, bỏng, băng, tê liệt, ngủ)
    // (hệ Độc/Thép không trúng độc, hệ Lửa không bỏng, hệ Băng không đóng băng, hệ Điện không tê liệt, như bản gốc).
    // Lú lẫn tính riêng: có thể đi cùng trạng thái chính.
    inflictStatus(f, kind) {
      const mon = f.mon;
      if (mon.fainted || f.summon) return;
      if (STATUS_IMMUNE_TYPES[kind].some(type => mon.types.includes(type))) return;
      if (kind === 'confusion') {
        if (f.confusedT > 0) return;
        f.confusedT = randomConfuseTime(this.rng);
      } else {
        if (mon.status) return;
        if (kind === 'freeze' && f.freezeImmuneT > 0) return;
        mon.status = kind;
        f.statusT = STATUS_TICK_SECONDS;
        if (kind === 'freeze') { f.frozenT = randomFreezeTime(this.rng); f.dash = null; f.charge = null; }
        if (kind === 'sleep') { f.sleepT = randomSleepTime(this.rng); f.statusT = SLEEP_SNORE_SECONDS; f.dash = null; f.charge = null; }
      }
      const look = STATUS_LOOK[kind];
      if (look.fx) this.fx.statusFx(f.x, f.y + 10, look.fx);
      this.floatText(f.x, f.y - 60, look.label, look.color, 'big');
      this.log(look.message(mon.name));
    }

    wakeUp(f) {
      f.mon.status = null;
      f.sleepT = 0; f.stagger = 0;
      this.log(PG.t('{name} woke up!', { name: f.mon.name }));
    }

    thaw(f) {
      f.mon.status = null;
      f.frozenT = 0; f.stagger = 0;
      f.freezeImmuneT = FREEZE_IMMUNE_SECONDS;
      this.fx.statusFx(f.x, f.y + 10, 'freeze');
      this.log(PG.t('{name} thawed out!', { name: f.mon.name }));
    }

    // Mỗi khung: trúng độc/bỏng mất máu theo nhịp; đóng băng thì đứng im (dùng stagger: không đi, không đánh) tới khi tan
    // Ngủ cũng đứng im như đóng băng. Tê liệt không mất máu (chỉ chậm lại và hay cứng người: speed, useMove). Lú lẫn đếm ngược riêng.
    updateStatus(f, dt) {
      f.freezeImmuneT = Math.max(0, f.freezeImmuneT - dt);
      if (f.mon.fainted || f.summon || this.state !== 'fight') return;
      if (f.confusedT > 0) {
        f.confusedT -= dt;
        if (f.confusedT <= 0) this.log(PG.t('{name} snapped out of its confusion!', { name: f.mon.name }));
      }
      const kind = f.mon.status;
      if (!kind) return;
      if (kind === 'freeze') {
        f.frozenT -= dt;
        if (f.frozenT <= 0) this.thaw(f);
        else f.stagger = Math.max(f.stagger, f.frozenT);
        return;
      }
      if (kind === 'sleep') {
        f.sleepT -= dt;
        if (f.sleepT <= 0) { this.wakeUp(f); return; }
        f.stagger = Math.max(f.stagger, f.sleepT);
        f.statusT -= dt;
        if (f.statusT <= 0) { f.statusT = SLEEP_SNORE_SECONDS; this.floatText(f.x + 14, f.y - 50, 'Z', STATUS_LOOK.sleep.color); }
        return;
      }
      if (kind === 'paralysis') return;
      f.statusT -= dt;
      if (f.statusT > 0) return;
      f.statusT = STATUS_TICK_SECONDS;
      const look = STATUS_LOOK[kind];
      const damage = Math.max(1, Math.floor(f.mon.maxHp * look.tickRatio));
      f.mon.hp = Math.max(0, f.mon.hp - damage);
      PG.Audio.sfx(look.sfx);
      this.floatText(f.x + (Math.random() - 0.5) * 16, f.y - 30, `-${damage} ${look.icon}`, look.color);
      this.fx.statusFx(f.x, f.y + 10, look.fx);
      if (f.mon.fainted) this.onFaint(f);
    }

    // Quả mọng đang cầm: Pokémon tự ăn khi máu còn một nửa trở xuống, hoặc ngay khi dính trạng thái mà quả chữa được (như Pokémon của Ash trong phim), ăn xong là hết
    eatBerry(f) {
      const mon = f.mon, berry = mon.item && PG.ITEMS[mon.item].berry;
      if (!berry || mon.fainted) return;
      if (berry.cures ? !berry.cures.includes(mon.status) : mon.hp > mon.maxHp * BERRY_EAT_HP_RATIO) return;
      this.log(PG.t('{name} ate its {item}!', { name: mon.name, item: PG.ITEMS[mon.item].name }));
      mon.item = null;
      PG.Audio.sfx('heal');
      if (berry.cures) {
        if (mon.status === 'freeze') this.thaw(f);
        else mon.status = null;
        return;
      }
      const healAmount = berry.healHp || Math.floor(mon.maxHp * berry.healRatio);
      const healed = Math.min(mon.maxHp - mon.hp, healAmount);
      mon.hp += healed;
      this.floatText(f.x, f.y - 30, `+${healed}`, '#7fdc7f');
    }

    floatText(x, y, text, color, style) { this.texts.push({ x, y, text, color, style, t: 1.1 }); }

    // ---------- actions ----------
    // Remaining PP per move for a Pokémon, for this battle only (refilled every battle).
    ppOf(mon) {
      let pp = this.pp.get(mon.uid);
      if (!pp) { pp = {}; this.pp.set(mon.uid, pp); }
      for (const id of mon.moves) if (pp[id] === undefined) pp[id] = PG.movePP(MOVES[id]);
      return pp;
    }
    // f (không bắt buộc): tính cả chiêu đã hết lượt dùng (moveLocked); hết sạch thì Pokémon dùng Struggle
    outOfPP(mon, f) { const pp = this.ppOf(mon); return mon.moves.every(id => pp[id] <= 0 || (f && this.moveLocked(f, id))); }

    // Chiêu hồi máu đã dùng đủ số lần của trận, hoặc chiêu tăng chỉ số đã dùng đủ số lần của lượt ra sân này
    moveLocked(f, id) {
      const kind = MOVES[id].kind;
      if (kind === 'heal') return (this.healUses.get(f.mon.uid) || 0) >= HEAL_USES_PER_BATTLE;
      if (kind === 'buff') return f.buffUses >= BUFF_USES_PER_STINT;
      return false;
    }

    // Lú lẫn: tự đánh vào mình bằng đòn Vật lý 40 sức không hệ, mất lượt ra chiêu như đã dùng chiêu
    hurtItself(f, mv) {
      const L = f.mon.level;
      const base = (((2 * L) / 5 + 2) * CONFUSE_SELF_HIT_POWER * f.atk / f.def) / 50 + 2;
      const dmg = Math.max(1, Math.round(base * (0.85 + this.rng() * 0.15)));
      f.mon.hp = Math.max(0, f.mon.hp - dmg);
      f.flash = 0.2;
      f.cdMax = f.cd = moveCooldown(f.mon, mv);
      this.floatText(f.x, f.y - 60, PG.t('It hurt itself in confusion!'), STATUS_LOOK.confusion.color);
      this.floatText(f.x, f.y - 35, '-' + dmg, '#ff9a9a', 'dmg');
      PG.Audio.sfx('hit', 1, true);
      if (f.mon.fainted) this.onFaint(f);
    }

    // charge: 0-1 from holding the move button (stronger, bigger, slower to recover).
    useMove(f, idx, charge = 0) {
      const target = f === this.player ? this.enemy : this.player;
      let id = f.mon.moves[idx];
      if (!id || f.cd > 0 || f.dash || f.roll || f.stagger > 0 || f.mon.fainted || target.mon.fainted) return false;
      const pp = this.ppOf(f.mon), struggling = this.outOfPP(f.mon, f);
      if (struggling) id = 'struggle';
      else if (pp[id] <= 0 || this.moveLocked(f, id)) {
        if (f === this.player) this.floatText(f.x, f.y - 50, pp[id] <= 0 ? PG.t('No PP left!') : PG.t('Used up!'), '#ff8080');
        return false;
      }
      // tê liệt: đôi khi cứng người, chiêu không ra (không mất PP) và đứng khựng một chút
      if (f.mon.status === 'paralysis' && this.rng() < PARALYSIS_FAIL_CHANCE) {
        f.stagger = Math.max(f.stagger, PARALYSIS_STOP_SECONDS);
        this.fx.statusFx(f.x, f.y + 10, 'electric');
        this.floatText(f.x, f.y - 50, PG.t('Fully paralyzed!'), STATUS_LOOK.paralysis.color);
        return false;
      }
      // lú lẫn: đòn tấn công có thể quay sang đánh chính mình (không mất PP)
      if (f.confusedT > 0 && MOVES[id].power > 0 && this.rng() < CONFUSE_SELF_HIT_CHANCE) { this.hurtItself(f, MOVES[id]); return true; }
      if (!struggling) pp[id]--;
      let mv = MOVES[id];
      const ang = Math.atan2(target.y - f.y, target.x - f.x);
      f.facing = ang;
      f.castT = 0.22; f.castAng = ang;
      f.cdMax = f.cd = moveCooldown(f.mon, mv) * (1 + 0.35 * charge);
      if (charge > 0.15 && mv.power > 0) {
        // a charged move: up to +60% power, bigger hitboxes
        mv = Object.assign({}, mv, {
          power: Math.round(mv.power * (1 + 0.6 * charge)), charged: charge,
          size: mv.size ? mv.size * (1 + 0.5 * charge) : mv.size, radius: mv.radius ? mv.radius * (1 + 0.25 * charge) : mv.radius,
          range: (mv.range || 80) * (1 + 0.3 * charge),
          name: charge >= 0.99 ? PG.t('MAX {move}', { move: mv.name }) : PG.t('Charged {move}', { move: mv.name }),
        });
        this.fx.chargeBurst(f, mv, charge);
        this.fx.shake(3 + charge * 5);
      }
      f.lastMove = { name: mv.name };   // giao diện hiện thành nhãn dưới thẻ bên này (ui.js); mỗi lần tung là một vật mới
      this.floatText(f.x, f.y - 50, mv.name, '#fff');   // chữ trắng viền đen như HUD; màu hệ đã có ở nút chiêu và hiệu ứng
      this.fx.cast(f, target, mv, ang);
      PG.Audio.sfx('move', mv);

      switch (mv.kind) {
        case 'melee': {
          const reach = (mv.range || 80) + RADIUS * 2;
          const d = Math.hypot(target.x - f.x, target.y - f.y);
          // đá tảng nằm trong tầm vung về phía đối thủ thì cú đánh trúng đá chứ không trúng đối thủ
          const swingLen = Math.min(d, reach);
          const wall = this.solidBetween(f.x, f.y, f.x + Math.cos(ang) * swingLen, f.y + Math.sin(ang) * swingLen);
          if (wall) {
            const contact = this.solidContactPoint(wall, f.x, f.y);
            this.fx.swing(f, mv, ang, contact.x, contact.y, true);
            this.hitObstacle(wall, mv, contact.x, contact.y);
          } else if (d <= reach) {
            this.fx.swing(f, mv, ang, target.x, target.y, true);
            this.hit(f, target, mv);
          } else if (d <= reach + CONFIG.MELEE_LUNGE) {
            // Leap in and strike once within reach.
            f.dash = { vx: Math.cos(ang) * LUNGE_SPEED, vy: Math.sin(ang) * LUNGE_SPEED, t: (d - reach) / LUNGE_SPEED + 0.08, move: mv, hit: false, reach, lunge: true };
          } else {
            this.fx.swing(f, mv, ang, f.x + Math.cos(ang) * reach * 0.7, f.y + Math.sin(ang) * reach * 0.7, false);
          }
          // cú vung tới chỗ trainer đối phương đứng: lá chắn bật lên cho thấy, không chặn gì (cú vung chỉ trúng Pokémon)
          if (!wall) this.shieldTrainers(f.x + Math.cos(ang) * swingLen, f.y + Math.sin(ang) * swingLen, RADIUS * 0.5, mv, f.side);
          break;
        }
        case 'dash': {
          const sp = mv.dashSpeed || 800;
          f.dash = { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, t: 0.32, move: mv, hit: false, reach: RADIUS * 2.1 };
          break;
        }
        case 'projectile': {
          const n = mv.count || 1, spread = mv.spread || 0;
          for (let i = 0; i < n; i++) {
            const a = ang + (n > 1 ? (i - (n - 1) / 2) * spread : 0);
            const pr = {
              owner: f, move: mv, x: f.x + Math.cos(a) * RADIUS, y: f.y + Math.sin(a) * RADIUS,
              vx: Math.cos(a) * mv.speed, vy: Math.sin(a) * mv.speed, size: mv.size || 10, life: 2.5,
              homing: mv.homing, powerScale: 1 / Math.sqrt(n), dist: 0, touched: new Set(),
            };
            this.fx.projectileSpawned(pr);
            this.projectiles.push(pr);
          }
          break;
        }
        case 'area': {
          // the blast also knocks away incoming projectiles it beats or ties
          for (const pr of this.projectiles) {
            if (pr.owner === f || pr.life <= 0 || Math.hypot(pr.x - f.x, pr.y - f.y) > mv.radius) continue;
            if (clashWinner(mv, 1, pr.move, pr.powerScale) !== 'b') { pr.life = 0; this.fx.clash(pr.x, pr.y, mv, pr.move, false); }
          }
          // xét che chắn trước: đá hứng trọn đợt sóng rồi mới vỡ, đối thủ nấp sau vẫn an toàn
          const shielded = this.solidBetween(f.x, f.y, target.x, target.y);
          this.hitObstaclesInRadius(f.x, f.y, mv.radius, mv);
          this.shieldTrainers(f.x, f.y, mv.radius, mv);
          this.applyElement(mv, f.x, f.y, mv.radius, f, null);
          if (Math.hypot(target.x - f.x, target.y - f.y) <= mv.radius + RADIUS && !shielded) this.hit(f, target, mv);
          break;
        }
        case 'strike': {
          const s = { owner: f, move: mv, x: target.x, y: target.y, r: mv.radius, t: mv.delay, max: mv.delay };
          this.fx.strikeSpawned(s);
          this.strikes.push(s);
          break;
        }
        case 'buff': {
          f.buffUses++;
          f.stages[mv.stat] = Math.max(-4, Math.min(4, f.stages[mv.stat] + mv.stages));
          this.floatText(f.x, f.y - 30, `${mv.stat.toUpperCase()} ↑`, '#7fdc7f');
          break;
        }
        case 'debuff': {
          target.stages[mv.stat] = Math.max(-4, Math.min(4, target.stages[mv.stat] + mv.stages));
          this.floatText(target.x, target.y - 30, `${mv.stat.toUpperCase()} ↓`, '#ff8080');
          break;
        }
        case 'heal': {
          this.healUses.set(f.mon.uid, (this.healUses.get(f.mon.uid) || 0) + 1);
          const amt = Math.round(f.mon.maxHp * mv.amount);
          f.mon.hp = Math.min(f.mon.maxHp, f.mon.hp + amt);
          this.floatText(f.x, f.y - 30, `+${amt}`, '#7fdc7f');
          break;
        }
        case 'none':
          this.floatText(f.x, f.y - 30, PG.t('But nothing happened!'), '#ccc');
          break;
      }
      return true;
    }

    hit(attacker, target, mv, scale = 1) {
      if (target.mon.fainted || target.summon) return;
      // dodge roll: invulnerable
      if (target.roll) { this.floatText(target.x, target.y - 60, PG.t('Dodged!'), '#bfe6ff'); return; }
      const contact = isContact(mv);
      if (contact && attacker.mon.status === 'burn') scale *= BURN_CONTACT_POWER;
      // combos: hits landed in quick succession build a damage bonus (up to +40%)
      attacker.combo = attacker.comboT > 0 ? attacker.combo + 1 : 1;
      attacker.comboT = 1.6;
      target.combo = 0; target.comboT = 0;
      scale *= 1 + Math.min(0.4, 0.06 * (attacker.combo - 1));
      scale *= this.suddenDeath;   // phần tư cuối của trận có giới hạn giờ: đòn mạnh dần
      const crit = this.rng() < CRIT_CHANCE;
      if (crit) scale *= CRIT_MULT;
      const eff = PG.effectiveness(mv.type, target.mon.types);
      const stab = attacker.mon.types.includes(mv.type) ? 1.5 : 1;
      const L = attacker.mon.level;
      // như bản gốc: chiêu Vật lý lấy Attack đánh vào Defense, chiêu Đặc biệt lấy Sp. Atk đánh vào Sp. Def
      const statRatio = mv.special ? attacker.spAtk / target.spDef : attacker.atk / target.def;
      const base = (((2 * L) / 5 + 2) * mv.power * statRatio) / 50 + 2;
      const dmg = eff === 0 ? 0 : Math.max(1, Math.round(base * stab * eff * scale * (0.85 + this.rng() * 0.15)));
      target.mon.hp = Math.max(0, target.mon.hp - dmg);
      target.flash = 0.2;
      // special meter: dealing and taking damage both charge it
      this.gainMeter(attacker, 2 + (dmg / target.mon.maxHp) * 55);
      this.gainMeter(target, (dmg / target.mon.maxHp) * 35);
      if (attacker.combo >= 2) this.floatText(attacker.x, attacker.y - 78, PG.t('{count} HIT COMBO!', { count: attacker.combo }), '#ffcb05', attacker.combo >= 4 ? 'big' : undefined);
      target.hitT = 0.3; target.hitAng = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      // knockback; contact hits push less but stagger, so a brawler can follow up
      const ang = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      const kb = (contact ? 150 : 260) * (mv.ult ? 1.6 : 1);
      target.vx += Math.cos(ang) * kb; target.vy += Math.sin(ang) * kb;
      if (contact) this.applyElement(mv, target.x, target.y + 12, RADIUS, attacker, null);
      if (contact && dmg > 0) {
        target.stagger = Math.max(target.stagger, CONFIG.CONTACT_STAGGER);
        target.dash = null;
        this.fx.hitStop = 0.06;
      }
      this.fx.impact(target, mv, eff, contact, attacker);
      PG.Audio.sfx('hit', eff, contact);
      let col = '#ffe14a';
      if (eff > 1) { col = '#ff9d2e'; this.floatText(target.x, target.y - 70, PG.t('Super effective!'), col); }
      else if (eff === 0) { this.floatText(target.x, target.y - 70, PG.t('No effect...'), '#aaa'); }
      else if (eff < 1) { col = '#bbb'; this.floatText(target.x, target.y - 70, PG.t('Not very effective'), col); }
      if (crit && dmg > 0) this.floatText(target.x, target.y - 92, PG.t('Critical hit!'), '#ff5a5a');
      const heavy = eff > 1 || dmg >= target.mon.maxHp * 0.3;
      if (heavy || mv.ult) this.fx.cheer(mv.ult ? 1 : 0.5);
      this.floatText(target.x + (Math.random() - 0.5) * 20, target.y - 35, '-' + dmg, col, heavy ? 'big' : 'dmg');
      if (mv.recoil && dmg > 0 && !attacker.mon.fainted) {
        const self = Math.max(1, Math.round(dmg * mv.recoil));
        attacker.mon.hp = Math.max(0, attacker.mon.hp - self);
        this.floatText(attacker.x, attacker.y - 35, '-' + self, '#ff9a9a', 'dmg');
        if (attacker.mon.fainted) this.onFaint(attacker);
      }
      if (mv.drain && dmg > 0) {
        const heal = Math.max(1, Math.round(dmg * mv.drain));
        attacker.mon.hp = Math.min(attacker.mon.maxHp, attacker.mon.hp + heal);
        this.floatText(attacker.x, attacker.y - 35, '+' + heal, '#7fdc7f');
      }
      if (dmg > 0 && target.mon.status === 'freeze' && mv.type === 'fire') this.thaw(target);
      else if (dmg > 0 && mv.status && this.rng() < mv.status.chance) this.inflictStatus(target, mv.status.kind);
      if (target.mon.fainted) this.onFaint(target);
    }

    onFaint(f) {
      PG.Audio.sfx('faint');
      f.mon.status = null;
      this.fx.cheer(1);
      f.faintT = FAINT_FALL_T + FAINT_LIE_T;
      f.fallDir = Math.cos(f.hitAng) >= 0 ? 1 : -1;   // ngã theo hướng bị đánh văng
      this.fx.faintFx(f);
      this.log(PG.t('{name} fainted!', { name: f.mon.name }));
      if (this.pvp) {
        // đấu với bạn: không có XP; con khoẻ kế tiếp tự ra sân để không ai phải chờ người kia chọn
        if (!this.teamOf(f.side).some(m => !m.fainted)) this.queuePending(() => this.finish(this.wipeOutResult()), 1.2, 0);
        else this.queuePending(() => this.sendNextInOrder(f.side), AFTER_FAINT_T, f.side === 'enemy' ? 1 : 2);
        return;
      }
      if (f.side === 'enemy') {
        this.awardXp(f.mon);
        this.enemyIndex++;
        if (this.enemyIndex < this.enemies.length) this.queuePending(() => this.sendNextEnemy(), AFTER_FAINT_T, 1);
        else this.queuePending(() => this.finish(this.wipeOutResult()), 1.2, 0);
      } else {
        const left = this.party.filter(m => !m.fainted);
        if (!left.length) this.queuePending(() => this.finish(this.wipeOutResult()), 1.2, 0);
        else this.queuePending(() => this.promptSwitch(true), AFTER_FAINT_T, 2);
      }
    }

    sendNextEnemy() {
      const next = this.enemies[this.enemyIndex];
      if (!next || !this.enemy.mon.fainted) return;
      this.enemy = new Fighter(next, 'enemy', ARENA_W - 180, ARENA_H / 2, this.rng);
      this.ai.recent = [];   // a fresh Pokémon, a fresh move history
      this.boostEnemy(this.enemy);
      this.enemy.cd = this.enemy.cdMax = 1.2;
      this.resetArena();
      this.sendOut(this.enemy);
      this.log(PG.t('{trainer} sent out {name}!', { trainer: this.opts.gym.leader, name: next.name }));
    }

    // A trainer's Pokémon comes out of a thrown Poké Ball (after `delay` s); a wild one just appears.
    sendOut(f, delay = 0) {
      if (!this.trainers[f.side]) { this.fx.sendOut(f.x, f.y); if (this.introT <= 0) this.shinyEntrance(f); return; }
      f.summon = { t: -delay };
    }

    // Pokémon shiny lấp lánh khi vừa ra sân, như trong phim và game gốc
    shinyEntrance(f) {
      if (!f.mon.shiny) return;
      this.fx.statusFx(f.x, f.y, 'shiny');
      PG.Audio.sfx('shiny');
    }

    // The trainer calls a Pokémon back in a red beam (a fainted one from where it lies); the fighter stays hidden from then on.
    recall(f) {
      const tr = this.trainers[f.side];
      if (!tr || f.hidden || f.summon) return;
      f.hidden = true;
      this.recalls.push({ species: f.mon.species, mon: f.mon, x: f.x, y: f.y, flipK: f.flipK, tr, t: 0, fainted: f.mon.fainted, tilt: f.mon.fainted ? f.fallDir * FAINT_TILT : 0 });
      PG.Audio.sfx('sendOut');
    }

    // Several things can faint at once (e.g. both Pokémon in the same instant), so follow-up actions
    // queue up instead of overwriting each other. Lower order runs first: battle end, enemy send-out, your switch.
    queuePending(fn, delay, order) {
      this.pendingList = this.pendingList || [];
      this.pendingList.push({ fn, order });
      this.pendingList.sort((a, b) => a.order - b.order);
      this.pendingT = Math.max(this.pending ? this.pendingT : 0, delay);
      this.pending = () => {
        const list = this.pendingList; this.pendingList = [];
        for (const item of list) { if (this.state === 'over') break; item.fn(); }
      };
    }

    // After a faint, send both fighters back to their starting spots and clear leftover
    // projectiles/strikes so the incoming Pokémon isn't hit the instant it appears.
    resetArena() {
      for (const [f, x] of [[this.player, 180], [this.enemy, ARENA_W - 180]]) {
        if (f.mon.fainted) continue;
        f.x = x; f.y = ARENA_H / 2;
        f.vx = 0; f.vy = 0;
        f.dash = null; f.stagger = 0;
        f.facing = f.side === 'player' ? 0 : Math.PI;
      }
      this.projectiles = [];
      this.strikes = [];
      this.hazards = [];
    }

    awardXp(defeated) {
      const total = defeated.xpYield(this.kind === 'gym');
      // Everyone who fought this battle shares the XP, including those who fainted along the way.
      const fought = [...this.participants];
      if (!fought.length) return;
      const each = Math.max(1, Math.floor(total / fought.length));
      // điểm nỗ lực không chia: mỗi con được trọn phần như game gốc, nên lên cấp nhờ chiến đấu tăng chỉ số nhiều hơn nhờ kẹo
      const effort = defeated.effortYield();
      for (const m of fought) this.opts.ui.queueXp(m, each, effort);
      // Exp. Share holders anywhere in the party get the same share without fighting.
      for (const m of this.opts.fullParty || this.party) {
        if (m.item === 'exp_share' && !m.fainted && !fought.includes(m)) this.opts.ui.queueXp(m, each, effort);
      }
      if (!this.player.mon.fainted) this.floatText(this.player.x, this.player.y - 80, PG.t('+{amount} XP', { amount: each }), '#7cc4ff');
    }

    // Còn bao lâu nữa bên này mới được tự đổi Pokémon (0: đổi được ngay). Đổi vì con trên sân ngất thì không phải chờ.
    switchWaitLeft(side) {
      return Math.max(0, this.lastSwitchAt[side] + SWITCH_WAIT_SECONDS - this.time, this[side].enteredAt + MIN_FIELD_SECONDS - this.time);
    }

    // Báo cho người chơi trên máy này còn phải chờ bao lâu mới đổi được
    sayWaitToSwitch(side) {
      const f = this[side];
      if (f === this.me) this.floatText(f.x, f.y - 50, PG.t('Switch in {seconds}s', { seconds: Math.ceil(this.switchWaitLeft(side)) }), '#ffcb05');
    }

    promptSwitch(forced) {
      if (this.state === 'over') return;
      const options = this.party.filter(m => !m.fainted && m !== this.player.mon);
      if (!options.length) { if (!forced) this.log(PG.t('No other Pokémon can fight!')); return; }
      if (!forced && this.switchWaitLeft('player') > 0) { this.sayWaitToSwitch('player'); return; }
      this.state = 'choose';
      this.opts.ui.chooseFighter(this.party, this.player.mon, forced, (mon) => {
        if (!mon) { this.state = 'fight'; return; }
        if (!forced) this.lastSwitchAt.player = this.time;
        this.bringIn('player', mon);
        this.log(PG.t('Go, {name}!', { name: mon.name }));
        this.state = 'fight';
      });
    }

    // Thu con đang ở bên side về và thả mon ra. Con cũ đã ngất thì cả sân về chỗ xuất phát, đối thủ chờ một chút mới đánh tiếp.
    bringIn(side, mon) {
      const old = this[side], hasFainted = old.mon.fainted;
      this.recall(old);
      const fighter = new Fighter(mon, side, hasFainted ? (side === 'player' ? 180 : ARENA_W - 180) : old.x, hasFainted ? ARENA_H / 2 : old.y, this.rng);
      fighter.cd = fighter.cdMax = CONFIG.SWITCH_COOLDOWN;
      fighter.enteredAt = this.time;
      this[side] = fighter;
      if (hasFainted) {
        const foe = this.opponentOf(fighter);
        this.resetArena();
        foe.cd = Math.max(foe.cd, 1.0);
        foe.cdMax = Math.max(foe.cdMax, foe.cd);
      }
      if (side === 'player') this.participants.add(mon);
      this.sendOut(fighter, hasFainted ? 0 : RECALL_T);
    }

    // Đấu với bạn: con khoẻ đầu tiên theo thứ tự đội ra thay con vừa ngất
    sendNextInOrder(side) {
      const next = this.teamOf(side).find(m => !m.fainted);
      if (!next || !this[side].mon.fainted || this.state === 'over') return;
      this.bringIn(side, next);
      this.log(PG.t('{trainer} sent out {name}!', { trainer: this.ownerName(side), name: next.name }));
    }

    // Đổi Pokémon theo lệnh (số thứ tự trong đội): nút đổi nhanh trên HUD, hoặc lệnh của bạn khi đấu với bạn.
    // Trận không dừng chờ ai chọn nên lệnh có thể đã lỡ thời: bỏ qua.
    switchTo(side, index) {
      const current = this[side], mon = this.teamOf(side)[index];
      if (this.state !== 'fight' || !mon || mon.fainted || mon === current.mon || current.mon.fainted || current.summon) return;
      if (this.switchWaitLeft(side) > 0) { this.sayWaitToSwitch(side); return; }
      this.lastSwitchAt[side] = this.time;
      this.bringIn(side, mon);
      this.log(PG.t('{trainer} sent out {name}!', { trainer: this.ownerName(side), name: mon.name }));
    }

    forfeit(side) {
      if (!this.pvp) return;
      this.log(PG.t('{trainer} gave up the battle.', { trainer: this.ownerName(side) }));
      this.finish(side === 'player' ? 'lose' : 'win');
    }

    // Màn bắt (catch-ui.js) gọi sau khi trận hoang dã thắng: Pokémon đã gục (0 máu) nên được hệ số máu cao nhất.
    // Legendaries are much harder to catch; better balls multiply the odds and a Master Ball never fails.
    // berryRate: hệ số của quả vừa cho Pokémon hoang dã ăn trước lần ném này (treat.catchRate trong game-data.js), 1 nếu không cho ăn
    resolveCatch(ballType = 'poke_ball', berryRate = 1) {
      const m = this.enemy.mon;
      const rule = BALL_RULES[ballType];
      const mult = (rule ? rule(this, m) : PG.ITEMS[ballType].ball) * berryRate;
      if (mult === Infinity) return true;
      const hpFactor = 1 - (2 / 3) * (m.hp / m.maxHp);
      const levelFactor = Math.max(0.35, 1 - m.level / 80);
      const rarity = m.data.legendary ? 0.15 : m.data.rare ? 0.5 : 1;
      const base = m.data.legendary ? 0.12 * rarity : 0.12;
      const chance = Math.min(0.95, (base + hpFactor * 0.85 * levelFactor * rarity) * mult);
      return this.rng() < chance;
    }

    run() {
      if (this.kind !== 'wild') { this.log(PG.t("You can't run from a gym battle!")); return; }
      this.log(PG.t('Got away safely!'));
      this.finish('run');
    }

    // Một bên hết Pokémon. Hai con cuối cùng cùng gục (trúng đòn của nhau cùng lúc, hay vừa hạ đối thủ thì gục vì độc / bỏng
    // trong lúc chờ chốt trận) thì cả hai đội cùng hết: hoà.
    wipeOutResult() {
      const playerLeft = this.party.some(m => !m.fainted), enemyLeft = this.enemies.some(m => !m.fainted);
      return !playerLeft && !enemyLeft ? 'draw' : enemyLeft ? 'lose' : 'win';
    }

    // Hết giờ: đội còn nhiều phần trăm máu hơn (tính cả đội) thắng, bằng nhau thì hoà. Nhân chéo số nguyên thay cho phép chia
    // để hai máy đấu với nhau chắc chắn ra cùng một kết quả.
    timeUp() {
      const hpOf = (team) => team.reduce(([hp, max], m) => [hp + m.hp, max + m.maxHp], [0, 0]);
      const [playerHp, playerMax] = hpOf(this.party), [enemyHp, enemyMax] = hpOf(this.enemies);
      const playerScore = playerHp * enemyMax, enemyScore = enemyHp * playerMax;
      const result = playerScore > enemyScore ? 'win' : playerScore < enemyScore ? 'lose' : 'draw';
      this.floatText(ARENA_W / 2, ARENA_H / 2, PG.t('TIME UP!'), '#ffcb05', 'big');
      this.queuePending(() => this.finish(result), 1.2, 0);
    }

    // Vừa vào phần tư cuối: báo một lần để hai bên biết đòn đánh sẽ mạnh dần
    announceSuddenDeath() {
      this.suddenDeathShown = true;
      this.floatText(ARENA_W / 2, ARENA_H / 2, PG.t('SUDDEN DEATH!'), '#ff5a5a', 'big');
    }

    finish(result) {
      if (this.state === 'over') return;
      this.state = 'over';
      for (const mon of [...this.party, ...this.enemies]) if (mon.status === 'freeze' || mon.status === 'sleep') mon.status = null;
      this.result = result;
      // trainers call back whoever is still standing
      this.recall(this.player);
      this.recall(this.enemy);
      // dạng Mega chỉ có trong trận: trở lại loài gốc trước khi tính XP, tiến hoá và lưu
      for (const mon of this.party) mon.revertMega();
      if (this.localResult === 'win') PG.Audio.sfx('victory');
      else if (this.localResult === 'lose') PG.Audio.sfx('defeat');
      this.opts.onEnd(result, this);
    }

    // ---------- simulation ----------
    // Mỗi khung hình: đổi kiểu vẽ (chỉ riêng máy này, không phải lệnh trận) rồi chạy đủ số bước cố định cho thời gian đã trôi.
    // Đấu với bạn: chỉ chạy bước kế tiếp khi đã có lệnh của cả hai bên cho bước đó (lockstep.prepareStep).
    update(frameDt) {
      if (PG.Input.consume('pixel')) { PG.setBattlePixel(!PG.battlePixel()); this.log(PG.battlePixel() ? PG.t('Pixel-art battle view') : PG.t('Smooth battle view')); }
      const lockstep = this.opts.lockstep;
      // chờ lệnh đối thủ lâu thì không dồn quá nhiều bước, để lúc lệnh tới không phải chạy bù một mạch
      this.stepDebt = Math.min(this.stepDebt + frameDt, MAX_STEP_DEBT_SECONDS);
      while (this.stepDebt >= STEP_SECONDS) {
        if (lockstep && !lockstep.prepareStep(this)) break;
        this.stepDebt -= STEP_SECONDS;
        this.step(STEP_SECONDS);
        if (lockstep) lockstep.finishStep(this);
      }
      this.updateCamera(frameDt);
    }

    // Camera của riêng máy này (không thuộc mô phỏng nên đấu với bạn hai máy không cần khớp): hai Pokémon áp sát thì
    // phóng to dần vào giữa hai con; tách xa, ngất hay hết trận thì lùi về nhìn toàn sân.
    updateCamera(dt) {
      const p = this.player, e = this.enemy, cam = this.cam;
      const fighting = !calmCamera && this.state === 'fight' && this.introT <= 0 && !p.mon.fainted && !e.mon.fainted;
      const near = fighting ? Math.min(1, Math.max(0, (CAM_FAR - Math.hypot(p.x - e.x, p.y - e.y)) / (CAM_FAR - CAM_NEAR))) : 0;
      const ease = 1 - Math.exp(-CAM_EASE * dt);
      cam.z += (1 + (CAM_ZOOM - 1) * near - cam.z) * ease;
      cam.x += ((p.x + e.x) / 2 - cam.x) * ease;
      cam.y += ((p.y + e.y) / 2 - CAM_LIFT - cam.y) * ease;
    }

    step(dt) {
      // brief freeze-frame on heavy contact hits
      if (this.fx.hitStop > 0) { this.fx.hitStop -= dt; dt *= 0.15; }
      // ultimate cut-in: the world slows right down
      if (this.cinematic) { this.cinematic.t -= dt; if (this.cinematic.t <= 0) this.cinematic = null; else dt *= 0.18; }
      this.time += dt;
      this.fx.update(dt);
      for (const r of this.recalls) r.t += dt;
      this.recalls = this.recalls.filter(r => r.t < RECALL_T);
      if (this.pending) {
        this.pendingT -= dt;
        if (this.pendingT <= 0) { const p = this.pending; this.pending = null; p(); }
      }
      if (this.state === 'over') { this.overT += dt; return; }
      if (!this.pending && this.state === 'fight') {
        if (this.enemy.mon.fainted && this.enemy.faintT <= 0) {
          if (!this.enemies.some(m => !m.fainted)) this.finish(this.wipeOutResult());
          else if (this.pvp) this.sendNextInOrder('enemy');
          else { this.enemyIndex = this.enemies.findIndex(m => !m.fainted); this.sendNextEnemy(); }
        } else if (this.player.mon.fainted && this.player.faintT <= 0) {
          if (!this.party.some(m => !m.fainted)) this.finish(this.wipeOutResult());
          else if (this.pvp) this.sendNextInOrder('player');
          else this.promptSwitch(true);
        } else if (this.timeLimit && this.introT <= 0 && this.fightTime >= this.timeLimit) this.timeUp();
        else if (this.suddenDeath > 1 && !this.suddenDeathShown) this.announceSuddenDeath();
      }
      // Bên do người điều khiển: người chơi, và cả bên kia khi đấu với người (không có nguồn lệnh thì bên kia là AI)
      const commanded = [this.player, this.enemy].filter(f => this.sides[f.side].controls);
      this.updateFx(dt);
      if (this.introT > 0) {
        this.introT -= dt;
        for (const f of commanded) this.sides[f.side].controls.discard();
        // Pokémon không ai thả (hoang dã) đứng sẵn trên sân từ đầu: lấp lánh lúc màn VS vừa tắt cho người chơi thấy
        if (this.introT <= 0) for (const f of [this.player, this.enemy]) if (!this.trainers[f.side]) this.shinyEntrance(f);
        return;
      }
      if (this.state !== 'fight') return;

      const summoning = this.player.summon || this.enemy.summon;   // nobody acts while a Poké Ball is in the air
      const canAct = (f) => this.state === 'fight' && !f.mon.fainted && !this.pending && !summoning;
      for (const f of commanded) {
        const controls = this.sides[f.side].controls;
        if (!canAct(f)) { controls.discard(); continue; }
        if (this.applyCommand(f, controls.read(), dt)) return;   // bỏ chạy / đầu hàng: trận đã xong
      }

      if (!this.sides.enemy.controls && canAct(this.enemy)) this.updateAI(dt, this.enemy, this.player, this.ai, this.aiSkill, false);
      // chỉ khi Hợp nhất người chơi mới tự đi; bình thường Pokémon tự di chuyển và chờ lệnh
      for (const f of commanded) {
        if (!this.sides[f.side].bond && canAct(f)) this.updateAI(dt, f, this.opponentOf(f), this.sides[f.side].ai, PARTNER_AI_SKILL, true);
      }

      for (const f of [this.player, this.enemy]) {
        if (f.summon) {
          // ball in the air: the trainer throws it, it lands and pops open
          const s = f.summon;
          if (s.t <= 0 && s.t + dt > 0) { this.trainers[f.side].throwAt = this.time; PG.Audio.sfx('throwBall'); }
          s.t += dt;
          if (s.t < THROW_T) continue;
          f.summon = null; f.spawnT = 0.45; this.fx.sendOut(f.x, f.y); this.shinyEntrance(f);
        }
        f.cd = Math.max(0, f.cd - dt);
        f.flash = Math.max(0, f.flash - dt);
        f.stagger = Math.max(0, f.stagger - dt);
        f.hop = Math.max(0, f.hop - dt);
        f.spawnT = Math.max(0, f.spawnT - dt);
        f.castT = Math.max(0, f.castT - dt);
        f.hitT = Math.max(0, f.hitT - dt);
        f.rollCd = Math.max(0, f.rollCd - dt);
        f.comboT = Math.max(0, f.comboT - dt); if (f.comboT <= 0) f.combo = 0;
        this.updateStatus(f, dt);
        this.eatBerry(f);
        if (f.roll && !f.mon.fainted) {
          f.x += f.roll.vx * dt; f.y += f.roll.vy * dt; f.roll.t -= dt;
          this.fx.ghosts.push({ species: f.mon.species, mon: f.mon, x: f.x, y: f.y, flip: f.flipK < 0, t: 0.18, max: 0.18 });
          if (f.roll.t <= 0) { f.vx = f.roll.vx * 0.2; f.vy = f.roll.vy * 0.2; f.roll = null; }
          f.x = Math.max(RADIUS, Math.min(ARENA_W - RADIUS, f.x)); f.y = Math.max(RADIUS + 20, Math.min(ARENA_H - RADIUS, f.y));
          continue;
        }
        // turn around smoothly instead of snapping
        const wantFlip = Math.cos(f.facing) > 0 ? -1 : 1;
        f.flipK += (wantFlip - f.flipK) * Math.min(1, dt * 14);
        if (f.mon.fainted) {
          const lying = f.faintT > 0;
          f.faintT = Math.max(0, f.faintT - dt); f.vx *= 0.8; f.vy *= 0.8;
          if (lying && f.faintT <= 0) this.recall(f);   // không có huấn luyện viên (Pokémon hoang dã) thì nằm lại đó
          continue;
        }
        if (f.dash) {
          const dash = f.dash, t = f === this.player ? this.enemy : this.player;
          // dashes curve slightly toward the target so a small sidestep doesn't fully dodge them
          if (!t.mon.fainted) {
            const cur = Math.atan2(dash.vy, dash.vx), sp = Math.hypot(dash.vx, dash.vy);
            let diff = Math.atan2(t.y - f.y, t.x - f.x) - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const turn = Math.max(-3 * dt, Math.min(3 * dt, diff));
            dash.vx = Math.cos(cur + turn) * sp; dash.vy = Math.sin(cur + turn) * sp;
          }
          f.x += dash.vx * dt; f.y += dash.vy * dt;
          f.facing = Math.atan2(dash.vy, dash.vx);
          dash.t -= dt;
          this.fx.dashTick(f, dash.move, dt);
          // lao qua chỗ trainer đối phương: lá chắn bật một lần mỗi cú lao, chỉ là hình ảnh
          if (!dash.shieldShown) dash.shieldShown = this.shieldTrainers(f.x, f.y, RADIUS, dash.move, f.side);
          if (!dash.hit && !t.mon.fainted && Math.hypot(t.x - f.x, t.y - f.y) < dash.reach && !this.solidBetween(f.x, f.y, t.x, t.y)) {
            dash.hit = true;
            if (dash.lunge) this.fx.swing(f, dash.move, Math.atan2(t.y - f.y, t.x - f.x), t.x, t.y, true);
            else this.fx.dashHit(f, t, dash.move);
            this.hit(f, t, dash.move);
            dash.t = 0;
          }
          if (dash.t <= 0) {
            if (dash.lunge && !dash.hit) this.fx.swing(f, dash.move, f.facing, f.x + Math.cos(f.facing) * dash.reach * 0.7, f.y + Math.sin(f.facing) * dash.reach * 0.7, false);
            if (f.dash === dash) f.dash = null;
            f.vx = dash.vx * 0.15; f.vy = dash.vy * 0.15;
          }
        } else {
          f.x += f.vx * dt; f.y += f.vy * dt;
          // Pokémon do AI lái (kể cả của người chơi khi tự đánh) giảm tốc dần; Hợp nhất thì vận tốc theo đúng cần điều khiển
          if (this.state !== 'fight' || !this.sides[f.side].bond) { const damping = f.grip < 1 ? ICE_DAMPING : 0.9; f.vx *= damping; f.vy *= damping; }
        }
        if (Math.abs(f.vx) > 5) f.facing = Math.atan2(f.vy, f.vx);
        f.x = Math.max(RADIUS, Math.min(ARENA_W - RADIUS, f.x));
        f.y = Math.max(RADIUS + 20, Math.min(ARENA_H - RADIUS, f.y));
      }
      this.applyTerrain();
      for (const o of this.obstacles) {
        if (o.hitT > 0) o.hitT = Math.max(0, o.hitT - dt);
        if (o.iceFrom) o.iceT += dt;
      }
      // keep fighters from overlapping
      const dx = this.enemy.x - this.player.x, dy = this.enemy.y - this.player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < RADIUS * 1.8 && !this.player.mon.fainted && !this.enemy.mon.fainted) {
        const push = (RADIUS * 1.8 - d) / 2;
        this.player.x -= (dx / d) * push; this.player.y -= (dy / d) * push;
        this.enemy.x += (dx / d) * push; this.enemy.y += (dy / d) * push;
      }

      this.updateProjectiles(dt);
      this.updateStrikes(dt);
      this.updateHazards(dt);
    }

    // Lệnh trong một bước của người điều khiển bên f: Hợp nhất thì đi theo cần điều khiển; chiêu bấm để dùng, giữ để gồng
    // (thả ra thì tung); còn lại là các nút. Trả về true khi trận vừa kết thúc vì bỏ chạy hay đầu hàng.
    applyCommand(f, cmd, dt) {
      const side = this.sides[f.side], taps = new Set(cmd.taps);
      const axis = f.stagger > 0 ? { x: 0, y: 0 } : cmd;
      if (!f.dash && side.bond) {
        f.vx += (axis.x * f.speed - f.vx) * Math.min(1, dt * 12 * f.grip);
        f.vy += (axis.y * f.speed - f.vy) * Math.min(1, dt * 12);
      }
      for (let i = 0; i < 4; i++) {
        const tapped = taps.has('move' + i);
        if (f.charge || !MOVES[f.mon.moves[i]]) continue;   // empty slot: nothing to use or charge
        // đang mệt thì chưa gồng được: lệnh vẫn được ghi nhận (Hợp nhất thì useMove tự từ chối như trước)
        if (cmd.held[i] && f.cd <= 0 && !f.roll && f.stagger <= 0 && !f.dash) f.charge = { i, t: 0, full: false };
        else if (tapped) this.orderMove(f, i, 0);
      }
      if (f.charge) {
        f.charge.t += dt;
        if (f.charge.t >= CHARGE_FULL + 0.15 && !f.charge.full) { f.charge.full = true; PG.Audio.sfx('shake'); }
        if (!cmd.held[f.charge.i]) {
          const lvl = Math.max(0, Math.min(1, (f.charge.t - 0.15) / CHARGE_FULL));
          const i = f.charge.i; f.charge = null;
          this.orderMove(f, i, lvl);
        }
      }
      if (!side.bond) this.followCommand(f);
      if (taps.has('bond')) this.toggleBond(f);
      if (taps.has('mega')) this.megaEvolve(f);
      // dodge roll, ultimate
      if (taps.has('dodge')) this.startRoll(f, axis.x, axis.y);
      if (taps.has('ult')) { if (!this.useUltimate(f) && f.meter < 100) this.floatText(f.x, f.y - 60, PG.t('Meter {percent}%', { percent: Math.floor(f.meter) }), '#aaa'); }
      if (taps.has('switch')) this.promptSwitch(false);
      // đấu với bạn: đổi Pokémon theo lệnh vì máy bên kia không mở được bảng chọn của máy này
      if (Number.isInteger(cmd.switchTo)) this.switchTo(f.side, cmd.switchTo);
      if (taps.has('forfeit')) { this.forfeit(f.side); return true; }
      if (taps.has('run')) { this.run(); return true; }
      return false;
    }

    opponentOf(f) { return f === this.player ? this.enemy : this.player; }
    teamOf(side) { return side === 'player' ? this.party : this.enemies; }
    ownerName(side) { return side === 'player' ? (this.opts.playerName || PG.t('You')) : this.opts.gym ? this.opts.gym.leader : PG.t('Wild'); }
    // Góc nhìn của máy này: Pokémon của mình, của đối thủ, Hợp nhất của mình, kết quả của mình
    get me() { return this.localSide === 'player' ? this.player : this.enemy; }
    get foe() { return this.opponentOf(this.me); }
    get bond() { return this.sides[this.localSide].bond; }
    get localResult() {
      if (this.localSide === 'player') return this.result;
      return { win: 'lose', lose: 'win' }[this.result] || this.result;
    }
    // thời gian đã đánh, tính từ lúc hết màn mở đầu VS; đồng hồ HUD và luật hết giờ đọc từ đây
    get fightTime() { return Math.max(0, this.time - INTRO_TIME); }
    // số giây còn lại, null khi trận không giới hạn giờ (hoang dã)
    get timeLeft() { return this.timeLimit ? Math.max(0, this.timeLimit - this.fightTime) : null; }
    // hệ số sát thương của đấu sinh tử: 1 trước phần tư cuối, tăng đều tới SUDDEN_DEATH_MAX lúc hết giờ
    get suddenDeath() {
      if (!this.timeLimit) return 1;
      const progress = (this.fightTime / this.timeLimit - (1 - SUDDEN_DEATH_SHARE)) / SUDDEN_DEATH_SHARE;
      return 1 + (SUDDEN_DEATH_MAX - 1) * Math.min(1, Math.max(0, progress));
    }

    // ---------- vật cản rắn ----------
    // Vật cản rắn gần điểm đầu nhất chắn đoạn thẳng (ax, ay) → (bx, by), hoặc null.
    solidBetween(ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay, lengthSq = dx * dx + dy * dy || 1;
      let nearest = null, nearestT = Infinity;
      for (const o of this.obstacles) {
        if (!isSolid(o)) continue;
        // điểm trên đoạn thẳng gần tâm vật cản nhất
        const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / lengthSq));
        const gap = Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y);
        if (gap < o.r * SOLID_BLOCK_SHRINK && t < nearestT) { nearest = o; nearestT = t; }
      }
      return nearest;
    }

    // Điểm trên mép vật cản quay về phía (x, y): nơi cú đánh chạm vào.
    solidContactPoint(o, x, y) {
      const a = Math.atan2(y - o.y, x - o.x);
      return { x: o.x + Math.cos(a) * o.r, y: o.y + Math.sin(a) * o.r };
    }

    // Đòn vùng làm sứt mẻ mọi vật cản rắn mà nó phủ tới.
    hitObstaclesInRadius(x, y, radius, mv) {
      for (const o of this.obstacles) {
        if (isSolid(o) && Math.hypot(o.x - x, o.y - y) < radius + o.r * 0.5) this.hitObstacle(o, mv, o.x, o.y - o.r * 0.3);
      }
    }

    // Một đòn trúng vật cản. Chỉ sứt mẻ khi chiêu đủ mạnh hoặc thuộc hệ khắc chế vật cản đó; hết máu thì vỡ.
    hitObstacle(o, mv, x, y, scale = 1) {
      this.fx.obstacleHit(o, x, y);
      const rules = OBSTACLE_RULES[o.kind], weak = rules.weakTo.includes(mv.type);
      if (!o.maxHp || (!weak && mv.power < rules.minPower)) return;
      o.hp -= mv.power * scale * (weak ? WEAKNESS_MULT : 1);
      o.hitT = OBSTACLE_SHAKE_TIME;
      if (o.hp <= 0) this.breakObstacle(o);
    }

    breakObstacle(o) {
      this.obstacles = this.obstacles.filter(other => other !== o);
      if (o.rubble) this.debris.push(o);
      this.fx.obstacleBreak(o);
      PG.Audio.sfx('boom');
      this.floatText(o.x, o.y - o.r - 12, PG.t('Smashed!'), '#e8dcc0', 'big');
    }

    // Stage terrain: boulders block fighters; pools and tall grass change speed by type.
    applyTerrain() {
      for (const f of [this.player, this.enemy]) {
        let mult = 1, grip = 1;
        for (const o of this.obstacles) {
          const d = Math.hypot(f.x - o.x, f.y - o.y);
          if (isSolid(o)) {
            const min = o.r + RADIUS * 0.8;
            if (d < min) {
              const a = Math.atan2(f.y - o.y, f.x - o.x);
              f.x = o.x + Math.cos(a) * min; f.y = o.y + Math.sin(a) * min;
              if (f.dash) {
                // lao (hoặc nhảy vào đánh) đâm sầm vào đá: đá nhận đòn đó, cú lao dừng lại
                if (!f.dash.hit) {
                  f.dash.hit = true;
                  const contact = this.solidContactPoint(o, f.x, f.y);
                  this.hitObstacle(o, f.dash.move, contact.x, contact.y);
                }
                f.dash.t = 0;
              }
            }
          } else if (o.kind === 'pool' ? insidePool(o, f.x, f.y) : d < o.r) {
            // mặt nước đã đóng băng không làm chậm nhưng trơn trượt; cỏ đã cháy thành tro thì như nền thường
            if (o.kind === 'pool' && o.frozen) { grip = ICE_GRIP; continue; }
            if (o.kind === 'grass' && o.burnt) continue;
            const types = f.mon.types;
            if (o.kind === 'pool') mult = types.includes('water') ? 1.15 : types.includes('flying') ? 1 : 0.7;
            if (o.kind === 'grass') mult = types.includes('grass') || types.includes('bug') ? 1.15 : 0.85;
            // splashes and flying blades while moving through it
            if (Math.hypot(f.vx, f.vy) > 60 && Math.random() < 0.18) {
              if (o.kind === 'pool') this.fx.splash(f.x, f.y + 22);
              else this.fx.leaves(f.x, f.y + 18);
            }
          }
        }
        f.terrain = mult;
        f.grip = grip;
      }
    }

    // ---------- vật lý môi trường ----------
    // Chiêu mv phủ vùng tròn (x, y, radius) gây phản ứng với nước, băng, cỏ và vùng lửa trong đó.
    // owner: bên ra chiêu (vùng lửa / điện chỉ hại bên kia, như hazard). touched: địa hình đạn đã chạm (mỗi thứ một lần).
    applyElement(mv, x, y, radius, owner, touched) {
      for (const o of this.obstacles) {
        if ((o.kind !== 'pool' && o.kind !== 'grass') || Math.hypot(o.x - x, o.y - y) > radius + o.r) continue;
        if (touched) { if (touched.has(o)) continue; touched.add(o); }
        if (o.kind === 'pool') this.reactPool(o, mv, x, y, owner);
        else this.reactGrass(o, mv, owner);
      }
      if (mv.type === 'water' || mv.type === 'ice') this.douseFire(x, y, radius);
    }

    reactPool(o, mv, x, y, owner) {
      if (!o.frozen) {
        if (mv.type === 'ice') {
          o.frozen = true; o.iceT = 0; o.iceFrom = { x, y };
          // băng không dẫn điện: mặt nước đang nhiễm điện thì hết điện
          this.hazards = this.hazards.filter(z => !(z.kind === 'electric' && Math.hypot(z.x - o.x, z.y - o.y) < o.r));
          this.fx.terrainFreeze(o);
          PG.Audio.sfx('clash');
          this.floatText(o.x, o.y - 24, PG.t('Frozen!'), '#bfefff');
        } else if (mv.type === 'electric') {
          const zone = this.addHazard(o.x, o.y, { hazard: Object.assign({ r: o.r }, WATER_SHOCK) }, owner);
          zone.pool = o;   // điện chạy khắp mặt nước, theo đúng đường bờ
          this.fx.terrainShock(o);
        } else if (mv.type === 'fire') {
          this.fx.terrainSteam(x, y, RADIUS);
        }
        return;
      }
      const melts = mv.type === 'fire';
      const shatters = ICE_BREAKER_TYPES.includes(mv.type) && mv.power >= HEAVY_POWER;
      if (!melts && !shatters) return;
      o.frozen = false; o.iceT = 0;
      if (melts) { this.fx.terrainMelt(o); PG.Audio.sfx('burn'); this.floatText(o.x, o.y - 24, PG.t('Melted!'), '#9fd8ff'); }
      else { this.fx.terrainShatter(o); PG.Audio.sfx('boom'); this.floatText(o.x, o.y - 24, PG.t('Shattered!'), '#dff6ff', 'big'); }
    }

    reactGrass(o, mv, owner) {
      if (mv.type !== 'fire' || o.burnt) return;
      o.burnt = true;
      this.addHazard(o.x, o.y, { hazard: Object.assign({ r: o.r * 0.9 }, GRASS_FIRE) }, owner);
      this.fx.terrainIgnite(o);
      PG.Audio.sfx('burn');
      this.floatText(o.x, o.y - 24, PG.t('Ablaze!'), '#ff9d2e');
    }

    // Nước / băng dập tắt các vùng lửa mà nó phủ tới, bốc hơi nước.
    douseFire(x, y, radius) {
      const doused = this.hazards.filter(z => z.kind === 'fire' && Math.hypot(z.x - x, z.y - y) < z.r + radius);
      if (!doused.length) return;
      this.hazards = this.hazards.filter(z => !doused.includes(z));
      for (const z of doused) this.fx.terrainSteam(z.x, z.y, z.r);
    }

    updateProjectiles(dt) {
      for (const pr of this.projectiles) {
        const target = pr.owner === this.player ? this.enemy : this.player;
        if (pr.homing && !target.mon.fainted) {
          const want = Math.atan2(target.y - pr.y, target.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          let diff = want - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turn = Math.max(-2.2 * dt, Math.min(2.2 * dt, diff));
          const sp = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(cur + turn) * sp; pr.vy = Math.sin(cur + turn) * sp;
        }
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        pr.dist += Math.hypot(pr.vx, pr.vy) * dt;
        // đạn bay ngang mặt nước / bãi cỏ cũng gây phản ứng (Ice Beam đóng băng hồ trên đường bay)
        this.applyElement(pr.move, pr.x, pr.y, pr.size, pr.owner, pr.touched);
        pr.life -= dt;
        this.fx.projectileTick(pr, dt);
        // a dashing Pokémon slips through projectiles
        // boulders stop projectiles
        const rock = this.obstacles.find(o => isSolid(o) && Math.hypot(o.x - pr.x, o.y - pr.y) < o.r + pr.size * 0.5);
        if (rock) {
          pr.life = 0;
          this.hitObstacle(rock, pr.move, pr.x, pr.y, pr.powerScale * falloff(pr.dist));
          continue;
        }
        if (!target.mon.fainted && !target.dash && !target.roll && Math.hypot(target.x - pr.x, target.y - pr.y) < RADIUS + pr.size) {
          this.hit(pr.owner, target, pr.move, pr.powerScale * falloff(pr.dist));
          if (pr.move.hazard) this.addHazard(target.x, target.y + 12, pr.move, pr.owner);
          pr.life = 0;
        }
        // Chỉ chặn đạn đã bay quá mục tiêu, để lá chắn không bao giờ đỡ đòn thay cho Pokémon đứng sát trainer.
        const hasPassedTarget = (target.x - pr.x) * pr.vx + (target.y - pr.y) * pr.vy < 0;
        if (pr.life > 0 && hasPassedTarget && this.shieldTrainers(pr.x, pr.y, pr.size, pr.move)) pr.life = 0;
        if (pr.x < -50 || pr.y < -50 || pr.x > ARENA_W + 50 || pr.y > ARENA_H + 50) pr.life = 0;
      }
      this.resolveClashes();
      this.projectiles = this.projectiles.filter(p => p.life > 0);
    }

    // Chiêu (vòng tròn x, y, radius) chạm lá chắn của trainer nào thì lá chắn đó bật lên. Trả về true nếu có lá chắn bị chạm.
    // ownerSide: bỏ qua trainer phe này (đòn cận chiến xuất phát sát trainer nhà mình)
    shieldTrainers(x, y, radius, mv, ownerSide) {
      let isBlocked = false;
      for (const tr of [this.trainers.player, this.trainers.enemy]) {
        if (!tr || tr.side === ownerSide) continue;
        const shield = { x: tr.x, y: tr.y - TRAINER_SHIELD_LIFT, r: TRAINER_SHIELD_RADIUS };
        if (Math.hypot(x - shield.x, y - shield.y) > shield.r + radius) continue;
        this.fx.trainerShield(tr.side, shield, x, y, mv.type);
        isBlocked = true;
      }
      if (isBlocked) PG.Audio.sfx('shield');
      return isBlocked;
    }

    // Opposing projectiles that meet in mid-air clash: the type that beats the other survives
    // (weakened) and keeps flying; an even match explodes and both are cancelled.
    resolveClashes() {
      const list = this.projectiles;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.life <= 0) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (b.life <= 0 || b.owner === a.owner) continue;
          if (Math.hypot(a.x - b.x, a.y - b.y) > a.size + b.size) continue;
          const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
          const w = clashWinner(a.move, a.powerScale, b.move, b.powerScale);
          if (w) {
            const [win, lose] = w === 'a' ? [a, b] : [b, a];
            lose.life = 0;
            win.powerScale *= 0.75;
            this.fx.clash(x, y, win.move, lose.move, false);
            PG.Audio.sfx('hit', 1, false);
            this.floatText(x, y - 24, PG.t('{move} wins!', { move: win.move.name }), PG.TYPES[win.move.type].color);
            if (lose === a) break;
          } else {
            a.life = 0; b.life = 0;
            this.fx.clash(x, y, a.move, b.move, true);
            PG.Audio.sfx('clash');
            this.floatText(x, y - 24, PG.t('BOOM!'), '#ffd84a', 'big');
            break;
          }
        }
      }
    }

    // ---------- hazard zones ----------
    addHazard(x, y, mv, owner) {
      const h = mv.hazard;
      // lửa rơi xuống mặt nước (chưa đóng băng) thì tắt ngay, chỉ bốc hơi
      if (h.kind === 'fire' && this.obstacles.some(o => o.kind === 'pool' && !o.frozen && insidePool(o, x, y))) {
        this.fx.terrainSteam(x, y, h.r);
        return;
      }
      // overlapping zones of the same kind merge instead of stacking damage
      const near = this.hazards.find(z => z.kind === h.kind && z.side === owner.side && Math.hypot(z.x - x, z.y - y) < z.r);
      if (near) { near.t = Math.max(near.t, h.dur); return near; }
      const zone = { x, y, r: h.r, kind: h.kind, pct: h.pct, t: h.dur, max: h.dur, tick: 0.5, side: owner.side, seed: Math.random() * 10 };
      this.hazards.push(zone);
      return zone;
    }

    updateHazards(dt) {
      for (const z of this.hazards) {
        z.t -= dt; z.tick -= dt;
        if (z.tick > 0) continue;
        z.tick = 0.5;
        const victim = z.side === 'player' ? this.enemy : this.player;
        if (!victim || victim.mon.fainted || victim.dash) continue;
        if (victim.mon.types.includes(z.kind)) continue; // Poison / Fire types shrug it off
        if (z.kind === 'electric' && victim.mon.types.includes('ground')) continue;   // hệ Đất không bị điện giật
        if (z.pool ? !insidePool(z.pool, victim.x, victim.y) : Math.hypot(victim.x - z.x, victim.y - z.y) > z.r + RADIUS * 0.4) continue;
        const dmg = Math.max(1, Math.round(victim.mon.maxHp * z.pct));
        victim.mon.hp = Math.max(0, victim.mon.hp - dmg);
        victim.flash = 0.08;
        const look = HAZARD_LOOK[z.kind];
        PG.Audio.sfx(look.sfx);
        this.floatText(victim.x + (Math.random() - 0.5) * 16, victim.y - 30, `-${dmg} ${look.icon}`, look.color);
        this.fx.statusFx(victim.x, victim.y + 10, z.kind);
        if (HAZARD_STATUS[z.kind] && this.rng() < HAZARD_STATUS_CHANCE) this.inflictStatus(victim, HAZARD_STATUS[z.kind]);
        if (victim.mon.fainted) this.onFaint(victim);
      }
      this.hazards = this.hazards.filter(z => z.t > 0);
    }

    drawHazards(ctx) {
      for (const z of this.hazards) {
        const fade = Math.min(1, z.t / 0.5, (z.max - z.t) / 0.2 + 0.2);
        const t = this.time;
        ctx.save();
        ctx.globalAlpha = fade;
        if (z.kind === 'poison') {
          const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
          g.addColorStop(0, 'rgba(120,40,140,0.75)'); g.addColorStop(0.7, 'rgba(160,64,160,0.55)'); g.addColorStop(1, 'rgba(160,64,160,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(220,130,230,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 20;
          ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * 0.92, z.r * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          // popping bubbles
          for (let i = 0; i < 6; i++) {
            const k = (t * 0.9 + i / 6 + z.seed) % 1, a = i * 2.4 + z.seed;
            const bx = z.x + Math.cos(a) * z.r * 0.55, by = z.y + Math.sin(a) * z.r * 0.3;
            ctx.strokeStyle = `rgba(230,160,240,${1 - k})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(bx, by - k * 6, 2 + k * 5, 0, Math.PI * 2); ctx.stroke();
          }
        } else if (z.kind === 'electric') {
          // mặt nước nhiễm điện: ánh vàng chập chờn và các tia điện ngắn chạy trên mặt nước
          if (z.pool) { tracePool(ctx, z.pool); ctx.clip(); }
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r * 1.3);
          g.addColorStop(0, `rgba(255,240,120,${0.22 + 0.12 * Math.sin(t * 31)})`); g.addColorStop(1, 'rgba(255,240,120,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * 1.3, z.r, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,250,180,0.9)'; ctx.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            if (Math.sin(t * 23 + i * 1.7 + z.seed) < 0) continue;   // mỗi tia lúc có lúc tắt
            const a = Math.random() * Math.PI * 2, len = z.r * (0.4 + Math.random() * 0.5);
            let x = z.x + Math.cos(a) * z.r * 0.3, y = z.y + Math.sin(a) * z.r * 0.2;
            ctx.beginPath(); ctx.moveTo(x, y);
            for (let k = 1; k <= 4; k++) { x += Math.cos(a) * len / 4 + (Math.random() - 0.5) * 10; y += Math.sin(a) * len * 0.6 / 4 + (Math.random() - 0.5) * 8; ctx.lineTo(x, y); }
            ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        } else {
          const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
          g.addColorStop(0, 'rgba(60,20,10,0.55)'); g.addColorStop(1, 'rgba(60,20,10,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 + z.seed, rr = z.r * (0.35 + ((i * 37) % 10) / 16);
            const fx2 = z.x + Math.cos(a) * rr * 0.8, fy = z.y + Math.sin(a) * rr * 0.5;
            const fl = 0.8 + Math.sin(t * 14 + i * 3) * 0.25;
            ctx.fillStyle = 'rgba(255,120,30,0.75)';
            ctx.beginPath(); ctx.moveTo(fx2 - 6, fy); ctx.quadraticCurveTo(fx2, fy - 22 * fl, fx2 + 6, fy); ctx.fill();
            ctx.fillStyle = 'rgba(255,220,90,0.8)';
            ctx.beginPath(); ctx.moveTo(fx2 - 3, fy); ctx.quadraticCurveTo(fx2, fy - 12 * fl, fx2 + 3, fy); ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();
      }
    }

    updateStrikes(dt) {
      for (const s of this.strikes) {
        s.t -= dt;
        if (s.t <= 0) {
          const target = s.owner === this.player ? this.enemy : this.player;
          this.fx.strikeLand(s);
          this.shieldTrainers(s.x, s.y, s.r, s.move);
          if (s.move.power >= 90) PG.Audio.sfx('boom');
          if (s.move.hazard) this.addHazard(s.x, s.y, s.move, s.owner);
          const shielded = this.solidBetween(s.x, s.y, target.x, target.y);
          this.hitObstaclesInRadius(s.x, s.y, s.r, s.move);
          this.applyElement(s.move, s.x, s.y, s.r, s.owner, null);
          if (Math.hypot(target.x - s.x, target.y - s.y) < s.r + RADIUS * 0.5 && !shielded) this.hit(s.owner, target, s.move);
        }
      }
      this.strikes = this.strikes.filter(s => s.t > 0);
    }

    updateFx(dt) {
      for (const t of this.texts) { t.t -= dt; t.y -= 30 * dt; }
      this.texts = this.texts.filter(t => t.t > 0);
    }

    // ---------- AI ----------
    // e: Pokémon do AI lái, p: đối thủ của nó. isPartner: Pokémon của người chơi ở chế độ tự đánh — dùng chung phần né
    // và di chuyển, nhưng chỉ tung chiêu theo lệnh (followCommand), không tự chọn chiêu, gồng hay tung tuyệt chiêu.
    updateAI(dt, e, p, ai, skill, isPartner) {
      if (e.dash || e.roll || e.stagger > 0) return;
      const dist = Math.hypot(p.x - e.x, p.y - e.y);
      const toP = Math.atan2(p.y - e.y, p.x - e.x);
      const smart = skill >= 0.5; // gym leaders, tournament trainers, legendaries

      // ---------- reflexes: dodge roll ----------
      ai.reactT = Math.max(0, (ai.reactT || 0) - dt);
      ai.rollHeat = Math.max(0, (ai.rollHeat || 0) - dt / 3);   // recent rolls, wearing off over ~3s
      if (smart && ai.reactT <= 0) {
        let threat = null;
        for (const pr of this.projectiles) {
          if (pr.owner === e) continue;
          const sp = Math.hypot(pr.vx, pr.vy) || 1, rx = e.x - pr.x, ry = e.y - pr.y;
          const along = (rx * pr.vx + ry * pr.vy) / sp, perp = (rx * pr.vy - ry * pr.vx) / sp;
          if (along > 0 && along < 170 && Math.abs(perp) < RADIUS + pr.size + 6) threat = { kind: 'shot', power: pr.move ? pr.move.power : 60, dx: -pr.vy / sp * Math.sign(perp || 1), dy: pr.vx / sp * Math.sign(perp || 1) };
        }
        for (const st of this.strikes) {
          if (st.owner === e) continue;
          if (Math.hypot(e.x - st.x, e.y - st.y) < st.r + RADIUS && st.t < 0.32) threat = { kind: 'strike', power: st.move.power, ult: st.move.ult, dx: e.x - st.x, dy: e.y - st.y };
        }
        if (p.dash && dist < 170) threat = { kind: 'dash', power: p.dash.move ? p.dash.move.power : 60, dx: -Math.sin(toP), dy: Math.cos(toP) };
        if (threat) {
          ai.reactT = 0.25;
          // Rolling costs tiredness, so good trainers only spend it on hits worth avoiding: big moves and
          // ultimates, rarely weak pokes, almost never twice in a row, and not when already exhausted.
          const worth = threat.ult ? 1 : Math.min(1, Math.max(0.15, ((threat.power || 60) - 30) / 70));
          const tooTired = e.cd > moveCooldown(e.mon) * (1 - CONFIG.DODGE_TIREDNESS);   // startRoll would refuse anyway
          const chance = skill * 0.9 * worth / (1 + ai.rollHeat * 3);
          if (!tooTired && e.rollCd <= 0 && this.rng() < chance && this.startRoll(e, threat.dx, threat.dy)) ai.rollHeat += 1;
        }
      }
      if (e.roll) return;

      // ---------- ultimate: fire it when you are tired, stunned or cornered ----------
      if (!isPartner && e.meter >= 100 && !p.roll && e.cd <= 0 && (p.cd > 0.4 || p.stagger > 0 || this.rng() < 0.01 + skill * 0.01)) {
        if (this.useUltimate(e)) return;
      }

      // ---------- charging a move ---------- (người chơi tự gồng bằng nút, AI không thả hộ)
      if (e.charge && !isPartner) {
        e.charge.t += dt;
        if (e.charge.t >= e.charge.hold || dist < 110) {
          const lvl = Math.max(0, Math.min(1, (e.charge.t - 0.15) / CHARGE_FULL)), i = e.charge.i;
          e.charge = null;
          this.useMove(e, i, lvl);
        }
      }

      const moves = e.mon.moves.map(id => MOVES[id]);
      const hasRanged = moves.some(m => ['projectile', 'strike'].includes(m.kind) && m.power > 0);
      const hasMelee = moves.some(m => ['melee', 'dash', 'area'].includes(m.kind) && m.power > 0);
      const punish = smart && (p.cd > 0.5 || p.stagger > 0);
      let preferred = hasRanged && (!hasMelee || e.mon.hp < e.mon.maxHp * 0.4) ? 260 : 90;
      if (punish) preferred = hasMelee ? 70 : 200;           // move in for the punish
      else if (smart && e.cd > 0.6 && !e.brawler) preferred = Math.max(preferred, 230); // back off while tired
      const command = isPartner && e.command && MOVES[e.mon.moves[e.command.i]];
      if (command && ['melee', 'dash', 'area'].includes(command.kind)) preferred = PARTNER_CLOSE_IN;

      let mx = 0, my = 0;
      // approach / keep distance
      if (dist > preferred + 40) { mx += Math.cos(toP); my += Math.sin(toP); }
      else if (dist < preferred - 40) { mx -= Math.cos(toP); my -= Math.sin(toP); }
      // strafe around the player
      ai.strafeT -= dt;
      if (ai.strafeT <= 0) { ai.strafe = this.rng() < 0.5 ? -1 : 1; ai.strafeT = 1 + this.rng() * 2; }
      mx += Math.cos(toP + Math.PI / 2) * ai.strafe * 0.6;
      my += Math.sin(toP + Math.PI / 2) * ai.strafe * 0.6;

      // dodge incoming projectiles and telegraphed strikes (better AI dodges more reliably)
      for (const pr of this.projectiles) {
        if (pr.owner === e) continue;
        const rx = e.x - pr.x, ry = e.y - pr.y;
        const sp = Math.hypot(pr.vx, pr.vy) || 1;
        const along = (rx * pr.vx + ry * pr.vy) / sp;
        if (along <= 0 || along > 260) continue;
        const perp = (rx * pr.vy - ry * pr.vx) / sp;
        if (Math.abs(perp) < RADIUS + pr.size + 15 && this.rng() < skill + 0.2) {
          const side = perp >= 0 ? 1 : -1;
          mx += (pr.vy / sp) * side * 2.5; my += (-pr.vx / sp) * side * 2.5;
        }
      }
      for (const s of this.strikes) {
        if (s.owner === e) continue;
        const d = Math.hypot(e.x - s.x, e.y - s.y);
        if (d < s.r + RADIUS && s.t < s.max * (0.4 + skill * 0.6)) {
          const a = Math.atan2(e.y - s.y, e.x - s.x);
          mx += Math.cos(a) * 3; my += Math.sin(a) * 3;
        }
      }
      // step out of the player's poison pools / burning ground
      for (const z of this.hazards) {
        if (z.side === e.side) continue;
        const d = Math.hypot(e.x - z.x, e.y - z.y);
        if (d < z.r + RADIUS * 0.6) { const a = Math.atan2(e.y - z.y, e.x - z.x); mx += Math.cos(a) * 2.5; my += Math.sin(a) * 2.5; }
      }
      // avoid walls
      if (e.x < 80) mx += 1; if (e.x > ARENA_W - 80) mx -= 1;
      if (e.y < 100) my += 1; if (e.y > ARENA_H - 80) my -= 1;

      const ml = Math.hypot(mx, my);
      const spd = e.speed * (0.75 + skill * 0.25);
      if (ml > 0.1) {
        e.vx += ((mx / ml) * spd - e.vx) * Math.min(1, dt * 8 * e.grip);
        e.vy += ((my / ml) * spd - e.vy) * Math.min(1, dt * 8);
      }

      // attack decisions
      if (isPartner || e.charge) return;
      if (e.cd > 0) { ai.think = (punish ? 0.02 : 0.15) + (1 - skill) * 0.6 * this.rng(); return; }
      ai.think -= dt;
      if (ai.think > 0) return;
      const [best, bestScore] = this.chooseMove(e, p, dist, skill);
      if (this.outOfPP(e.mon, e)) { if (dist < 200) this.useMove(e, 0); else ai.think = 0.25; return; } // Struggle
      if (best >= 0 && bestScore > 4) {
        const m = MOVES[e.mon.moves[best]];
        // smart trainers charge strong attacks when you are far away or too tired to punish them
        if (smart && !e.charge && m.power >= 60 && (dist > 260 || p.cd > 0.8) && this.rng() < skill * 0.7) {
          e.charge = { i: best, t: 0, hold: 0.35 + skill * 0.7 };
          this.rememberMove(e.mon.moves[best]);
          return;
        }
        if (!e.charge && this.useMove(e, best)) this.rememberMove(e.mon.moves[best]);
        if (punish) ai.think = 0.05;
      } else ai.think = 0.25;
    }

    // Pick the enemy's next move: [index, score] (-1 when nothing is worth using).
    // Moves are scored by power, type match-up, STAB and range, then the pick is a weighted draw among the
    // good options, so even top trainers mix it up instead of spamming their single strongest move.
    // Repeating the last move (and the same style: contact vs. ranged) is discouraged.
    chooseMove(e, p, dist, skill) {
      const ai = this.ai, recent = ai.recent || [], pp = this.ppOf(e.mon);
      const lastKind = recent.length ? MOVES[recent[recent.length - 1]].kind : null;
      const contact = (k) => k === 'melee' || k === 'dash';
      const opts = [];
      e.mon.moves.forEach((id, i) => {
        if (pp[id] <= 0 || this.moveLocked(e, id)) return;
        const m = MOVES[id];
        let score;
        if (m.kind === 'heal') score = e.mon.hp < e.mon.maxHp * 0.45 ? 120 : 0;
        else if (m.kind === 'buff') score = e.stages[m.stat] < 2 && dist > 200 ? 35 : 5;
        else if (m.kind === 'debuff') score = p.stages[m.stat] > -2 ? 25 : 3;
        else if (m.kind === 'none') score = 1;
        else {
          const eff = PG.effectiveness(m.type, p.mon.types);
          const stab = e.mon.types.includes(m.type) ? 1.5 : 1;
          score = m.power * eff * stab * (m.count ? 1.2 : 1) / Math.sqrt(m.recharge || 1);
          if (!isMoveInRange(m, dist)) score *= 0.05;
          if (lastKind && m.power > 0 && contact(m.kind) !== contact(lastKind)) score *= 1.15;   // switch styles
        }
        // don't repeat yourself: the last move is less attractive, a third time in a row much less
        const n = recent.length;
        if (n && recent[n - 1] === id) score *= n >= 2 && recent[n - 2] === id ? 0.25 : 0.55;
        else if (n >= 2 && recent[n - 2] === id) score *= 0.8;
        score *= 0.85 + this.rng() * 0.3;
        opts.push({ i, score });
      });
      if (!opts.length) return [-1, 0];
      const top = Math.max(...opts.map(o => o.score));
      // weighted draw among moves close to the best (sharper trainers keep the cut-off tighter)
      const pool = opts.filter(o => o.score >= top * (0.35 + skill * 0.25) && o.score > 4);
      if (!pool.length) return [-1, top];
      let r = this.rng() * pool.reduce((a, o) => a + o.score, 0);
      for (const o of pool) { r -= o.score; if (r <= 0) return [o.i, o.score]; }
      return [pool[0].i, pool[0].score];
    }

    rememberMove(id) {
      const ai = this.ai;
      (ai.recent = ai.recent || []).push(id);
      if (ai.recent.length > 3) ai.recent.shift();
    }

    // ---------- rendering ----------
    drawWorld(ctx, vw, vh, L) {
      const fx = this.fx;
      ctx.fillStyle = fx.arena.out;
      ctx.fillRect(0, 0, vw, vh);
      ctx.save();
      ctx.translate(L.x, L.y);
      ctx.scale(L.scale, L.scale);
      if (fx.stadium) PG.Stadium.draw(ctx, fx.stadium, ARENA_W, ARENA_H, this.time, fx.cheerT);

      // ground layer: arena, marks, telegraphs
      fx.drawArena(ctx);
      fx.drawDecals(ctx);
      this.drawTerrain(ctx, false);
      for (const s of this.strikes) fx.drawStrikeGround(ctx, s);
      this.drawHazards(ctx);
      fx.drawGhosts(ctx);

      this.drawTerrain(ctx, true);
      this.drawTrainers(ctx);
      fx.drawLighting(ctx, [this.player, this.enemy]); // night / dusk for outdoor battles
      for (const f of [this.player, this.enemy].sort((a, b) => a.y - b.y)) this.drawFighter(ctx, f);
      this.drawSummons(ctx);

      // air layer: attacks, particles, ambient
      for (const pr of this.projectiles) fx.drawProjectile(ctx, pr);
      for (const s of this.strikes) fx.drawStrikeAir(ctx, s);
      fx.drawAnims(ctx);
      fx.drawParticles(ctx);
      fx.drawAmbient(ctx);

      fx.drawFlash(ctx);
      ctx.restore();
    }

    // Floating labels and damage numbers (big, chunky and outlined, like an arcade fighter).
    drawTexts(ctx) {
      for (const t of this.texts) {
        const age = 1.1 - t.t;
        const pop = t.style && age < 0.14 ? 1.9 - (age / 0.14) * 0.9 : 1;
        const px = t.style === 'big' ? 34 : t.style === 'dmg' ? 26 : 17;
        ctx.save();
        ctx.translate(t.x, t.y); ctx.scale(pop, pop);
        // nhãn thường dùng font pixel của giao diện (đã tải sẵn), không in đậm vì nét pixel in đậm giả bị nhoè
        ctx.font = t.style ? `900 ${px}px "Arial Black", Impact, system-ui, sans-serif` : `${px}px "Jersey 10", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = t.style ? 6 : 4;
        ctx.strokeStyle = t.style ? '#2a1640' : 'rgba(0,0,0,0.75)';
        ctx.globalAlpha = Math.min(1, t.t * 2);
        if (t.style) { ctx.fillStyle = '#2a1640'; ctx.fillText(t.text, 2, 3); }   // hard drop shadow
        ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
    }

    // Where the field sits on screen. Stadiums leave room for the stands (they may run off the edges).
    // Camera phóng to (cam.z > 1) thì điểm nhìn trượt từ giữa sân về giữa hai Pokémon, khung nhìn giữ trong sân + khán đài
    // để không lộ khoảng trống ngoài sân. cam.z = 1 thì đúng bố cục toàn sân như cũ.
    layout(vw, vh) {
      const st = this.fx.stadium, top = st ? PG.Stadium.TOP : 0, bot = st ? PG.Stadium.BOT : 0;
      const cam = this.cam, k = (cam.z - 1) / (CAM_ZOOM - 1);
      const scale = Math.min(vw / ARENA_W, (vh - 10) / (ARENA_H + (st ? 110 : 0))) * cam.z;
      const midY = (ARENA_H + bot - top) / 2;   // giữa sân + khán đài: tâm khung hình lúc nhìn toàn sân
      // khung rộng hơn sân thì đặt giữa, hẹp hơn thì cho trượt nhưng không ra quá mép
      const keepInside = (c, half, lo, hi) => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, c)));
      const cx = keepInside(ARENA_W / 2 + (cam.x - ARENA_W / 2) * k, vw / 2 / scale, 0, ARENA_W);
      const cy = keepInside(midY + (cam.y - midY) * k, vh / 2 / scale, -top, ARENA_H + bot);
      const [sx, sy] = calmCamera ? [0, 0] : this.fx.shakeOffset();
      // HUD che phía trên và dưới (UI đo hudInsets). Cả sân + khán đài lọt khoảng trống giữa hai phần đó (cầm dọc) thì đặt
      // giữa khoảng trống, không thì giữa màn hình như cũ (nằm ngang, máy tính: HUD đè lên khán đài)
      const ins = this.hudInsets, fullH = (ARENA_H + top + bot) * scale / cam.z;
      const screenMidY = ins && fullH <= vh - ins.top - ins.bottom ? (ins.top + vh - ins.bottom) / 2 : vh / 2;
      return { scale, x: vw / 2 - (cx - sx) * scale, y: screenMidY - (cy - sy) * scale };
    }

    // Battles are drawn in two passes: the world (arena, crowd, Pokémon, effects) at a low resolution and
    // scaled up with hard pixel edges for a pixel-art look, then text (name tags, damage numbers, banner,
    // cut-ins) sharp on top. P toggles the pixel look.
    draw(ctx, vw, vh) {
      const L = this.layout(vw, vh), P = PG.battlePixel();
      this.tagQueue = [];
      if (P > 1) {
        const W = Math.ceil(vw / P), H = Math.ceil(vh / P);
        const c = this.pixCanvas || (this.pixCanvas = document.createElement('canvas'));
        if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
        const g = c.getContext('2d');
        g.setTransform(1 / P, 0, 0, 1 / P, 0, 0);
        this.drawWorld(g, vw, vh, L);
        ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, W * P, H * P); ctx.restore();
      } else this.drawWorld(ctx, vw, vh, L);
      ctx.save();
      ctx.translate(L.x, L.y); ctx.scale(L.scale, L.scale);
      if (this.fx.stadium) {
        const title = this.opts.tournament ? PG.region().leagueName : this.opts.gym.name;
        PG.Stadium.drawTitle(ctx, ARENA_W, `${title}  ·  ${this.player.mon.name} vs ${this.enemy.mon.name}`.toUpperCase());
      }
      for (const [f, hop, col] of this.tagQueue) this.drawTag(ctx, f, hop, col);
      this.drawTexts(ctx);
      ctx.restore();
      this.drawTrainerBubbles(ctx, L, vw);

      if (this.cinematic) this.drawCinematic(ctx, vw, vh);
      if (this.introT > 0) this.drawIntro(ctx, vw, vh);
      if (this.state === 'over') this.drawResult(ctx, vw, vh);
    }

    // Màn cắt cảnh tuyệt chiêu: cận cảnh Pokémon và tên chiêu, tô theo màu hệ của chiêu.
    drawCinematic(ctx, vw, vh) {
      const c = this.cinematic, k = 1 - c.t / c.max;
      const ease = Math.min(1, k / 0.18), out = Math.min(1, c.t / 0.2);
      const a = Math.min(ease, out), P = CUTIN_PAL[c.type] || CUTIN_PAL.normal, left = c.by.side === 'player';
      ctx.save();
      // Nền kiểu pbranked hiện ngay cùng chớp trắng và chỉ mờ đi lúc cắt cảnh khép lại; hiệu ứng tính theo tick 60/giây
      ctx.globalAlpha = out;
      this.fx.drawUltimateBackdrop(ctx, vw, vh, c.type, (c.max - c.t) * 60, left);
      ctx.globalAlpha = a;
      // letterbox bars with a type-coloured edge
      const bar = vh * 0.13 * a;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, vw, bar); ctx.fillRect(0, vh - bar, vw, bar);
      ctx.fillStyle = P[0]; ctx.fillRect(0, bar - 4, vw, 4); ctx.fillRect(0, vh - bar, vw, 4);
      // Pokémon trượt vào trên nửa nền phía mình
      const size = Math.min(vh * 0.5, 340);
      const slide = (1 - Math.min(1, k / 0.22)) * vw * 0.45 * (left ? -1 : 1);
      const cx = (left ? vw * 0.28 : vw * 0.72) + slide, cy = vh * 0.46;
      PG.drawBattleMon(ctx, c.by.mon.species, cx, cy, size * (1 + 0.06 * Math.sin(k * 30)), left, c.by.mon);
      // slanted banner with the move name, sweeping in from the opposite side
      const title = c.name.toUpperCase(), ty = Math.max(vh * 0.3, Math.min(vh * 0.64, vh - 240));
      let fs = Math.min(66, vw / 12);
      ctx.font = `900 italic ${Math.round(fs)}px system-ui, sans-serif`;
      while (ctx.measureText(title).width > vw * 0.86 && fs > 18) { fs -= 2; ctx.font = `900 italic ${Math.round(fs)}px system-ui, sans-serif`; }
      const tw = ctx.measureText(title).width, sweep = (1 - Math.min(1, Math.max(0, k - 0.08) / 0.2)) * vw * (left ? 1 : -1);
      const tx = vw / 2 + sweep;
      ctx.save(); ctx.translate(tx, ty - fs * 0.35); ctx.transform(1, 0, -0.25, 1, 0, 0);
      ctx.fillStyle = hexA(P[2], 0.85); ctx.fillRect(-tw / 2 - 40, -fs * 0.75, tw + 80, fs * 1.3);
      ctx.fillStyle = P[0]; ctx.fillRect(-tw / 2 - 40, -fs * 0.75, 10, fs * 1.3); ctx.fillRect(tw / 2 + 30, -fs * 0.75, 10, fs * 1.3);
      ctx.restore();
      const tg = ctx.createLinearGradient(0, ty - fs, 0, ty);
      tg.addColorStop(0, P[1]); tg.addColorStop(1, P[0]);
      ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
      ctx.strokeText(title, tx, ty); ctx.fillStyle = tg; ctx.fillText(title, tx, ty);
      // shine sweeping across the letters
      const u = Math.min(0.92, (k * 1.6) % 1.2);
      const sh = ctx.createLinearGradient(tx - tw / 2, 0, tx + tw / 2, 0);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(u, 'rgba(255,255,255,0)');
      sh.addColorStop(u + 0.04, 'rgba(255,255,255,0.75)'); sh.addColorStop(u + 0.08, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh; ctx.fillText(title, tx, ty);
      ctx.font = `800 ${Math.round(Math.min(22, vw / 36))}px system-ui, sans-serif`;
      const sub = PG.t("{name}'S {type} ULTIMATE", { name: c.by.mon.name.toUpperCase(), type: PG.TYPES[c.type].name.toUpperCase() });
      ctx.lineWidth = 5; ctx.strokeText(sub, tx, ty - fs * 1.05); ctx.fillStyle = P[1]; ctx.fillText(sub, tx, ty - fs * 1.05);
      ctx.restore();
    }

    // 'VS' splash: two team bands slide in from the sides.
    drawIntro(ctx, vw, vh) {
      const t = INTRO_TIME - this.introT;
      const slide = Math.min(1, t / 0.35), ease = 1 - Math.pow(1 - slide, 3);
      const fade = Math.min(1, this.introT / 0.3);
      const bandH = Math.min(120, vh * 0.2);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, vw, vh);
      const sides = [
        { y: vh / 2 - bandH - 6, dir: -1, col: '#2b7de0', mon: this.player.mon, title: this.opts.playerName || PG.t('You') },
        { y: vh / 2 + 6, dir: 1, col: '#d93c3c', mon: this.enemy.mon, title: this.opts.tournament || this.opts.quickMatch || this.pvp ? this.opts.gym.leader : this.kind === 'gym' ? PG.t('Leader {name}', { name: this.opts.gym.leader }) : this.legendary ? PG.t('★ Legendary Pokémon ★') : PG.t('Wild Pokémon') },
      ];
      for (const sd of sides) {
        const off = (1 - ease) * vw * sd.dir;
        ctx.save();
        ctx.translate(off, 0);
        const g = ctx.createLinearGradient(0, 0, vw, 0);
        g.addColorStop(sd.dir < 0 ? 0 : 1, sd.col); g.addColorStop(sd.dir < 0 ? 1 : 0, hexA(sd.col, 0.15));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-40, sd.y + bandH); ctx.lineTo(vw + 40, sd.y + bandH - 30); ctx.lineTo(vw + 40, sd.y - 30); ctx.lineTo(-40, sd.y); ctx.closePath();
        ctx.fill();
        const sx = sd.dir < 0 ? vw * 0.22 : vw * 0.78;
        PG.drawBattleMon(ctx, sd.mon.species, sx, sd.y + bandH / 2 - 14, bandH * 1.05, sd.dir < 0, sd.mon);
        ctx.textAlign = sd.dir < 0 ? 'left' : 'right';
        const tx = sd.dir < 0 ? sx + bandH * 0.6 : sx - bandH * 0.6;
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.font = `600 ${Math.round(bandH * 0.14)}px system-ui, sans-serif`;
        ctx.fillText(sd.title, tx, sd.y + bandH * 0.36);
        ctx.fillStyle = '#fff';
        ctx.font = `900 ${Math.round(bandH * 0.3)}px system-ui, sans-serif`;
        ctx.fillText(`${sd.mon.name}  Lv${sd.mon.level}`, tx, sd.y + bandH * 0.7);
        ctx.restore();
      }
      if (this.stage) {
        ctx.save();
        ctx.globalAlpha = fade * Math.min(1, t / 0.5);
        ctx.font = `800 ${Math.round(bandH * 0.18)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.lineJoin = 'round';
        const label = PG.t('Stage: {name}', { name: this.stage.name });
        ctx.strokeText(label, vw / 2, vh / 2 + bandH * 1.45);
        ctx.fillStyle = '#ffe680'; ctx.fillText(label, vw / 2, vh / 2 + bandH * 1.45);
        ctx.restore();
      }
      const vsK = Math.max(0, Math.min(1, (t - 0.25) / 0.2));
      const vsScale = vsK < 1 ? 2.5 - vsK * 1.5 : 1 + Math.sin(t * 10) * 0.03;
      ctx.globalAlpha = fade * vsK;
      ctx.translate(vw / 2, vh / 2); ctx.scale(vsScale, vsScale); ctx.rotate(-0.08);
      ctx.font = `900 italic ${Math.round(bandH * 0.6)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1a1a1a';
      ctx.strokeText('VS', 0, 0);
      ctx.fillStyle = '#ffcb05'; ctx.fillText('VS', 0, 0);
      ctx.restore();
    }

    // Result banner shown in the moment between the battle ending and the results screen.
    drawResult(ctx, vw, vh) {
      const spec = {
        win: [this.opts.tournament ? PG.t('MATCH WON!') : this.opts.gymTrainer || this.opts.quickMatch || this.pvp ? PG.t('VICTORY!') : this.kind === 'gym' ? PG.t('GYM CLEARED!') : PG.t('VICTORY!'), '#ffcb05'],
        // thua Pokémon hoang dã thì người chơi bỏ chạy chứ không hiện thua trận
        lose: this.kind === 'wild' ? [PG.t('GOT AWAY!'), '#9ec5ff'] : [PG.t('DEFEATED'), '#ff5a5a'],
        run: [PG.t('GOT AWAY!'), '#9ec5ff'],
        draw: [PG.t('DRAW!'), '#e6edf5'],
      }[this.localResult];
      if (!spec) return;
      const k = Math.min(1, this.overT / 0.3);
      const scale = k < 1 ? 0.6 + k * 0.5 : 1.1 - Math.min(0.1, (this.overT - 0.3) * 0.3);
      const bandH = Math.min(110, vh * 0.18);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, vh / 2 - bandH / 2, vw, bandH);
      ctx.fillStyle = spec[1];
      ctx.fillRect(0, vh / 2 - bandH / 2, vw, 3); ctx.fillRect(0, vh / 2 + bandH / 2 - 3, vw, 3);
      ctx.translate(vw / 2, vh / 2); ctx.scale(scale, scale);
      ctx.font = `900 italic ${Math.round(bandH * 0.55)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
      ctx.strokeText(spec[0], 0, 0);
      ctx.fillStyle = spec[1]; ctx.fillText(spec[0], 0, 0);
      ctx.restore();
    }

    // Vết nứt trên vật cản sâu và nhiều dần theo sát thương đã nhận (cố định theo seed, không nhấp nháy).
    drawObstacleDamage(ctx, o) {
      const damage = o.maxHp ? 1 - o.hp / o.maxHp : 0;
      if (damage <= 0) return;
      const crackRand = seededRand(o.seed * 1000 + 99);
      const crackCount = Math.ceil(damage * OBSTACLE_CRACK_LINES);
      ctx.strokeStyle = 'rgba(30,24,18,0.85)'; ctx.lineWidth = 2; ctx.lineJoin = 'miter';
      for (let i = 0; i < crackCount; i++) {
        let x = o.x + (crackRand() - 0.5) * o.r * 1.1, y = o.y - o.r * (0.75 - crackRand() * 0.3);
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (crackRand() - 0.5) * o.r * 0.45; y += o.r * (0.12 + crackRand() * 0.16); ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }

    // Lớp băng trên mặt nước: lan ra từ chỗ trúng chiêu khi đóng băng, mờ dần khi tan.
    drawIce(ctx, o) {
      if (!o.iceFrom) return;   // chưa từng đóng băng
      const progress = o.frozen ? Math.min(1, o.iceT / FREEZE_TIME) : Math.max(0, 1 - o.iceT / MELT_TIME);
      if (progress <= 0) return;
      const rx = o.r, ry = o.r * poolSquash(o);
      ctx.save();
      tracePool(ctx, o); ctx.clip();
      if (o.frozen && progress < 1) { ctx.beginPath(); ctx.arc(o.iceFrom.x, o.iceFrom.y, progress * rx * 2.2, 0, Math.PI * 2); ctx.clip(); }
      ctx.globalAlpha = o.frozen ? 1 : progress;
      const g = ctx.createRadialGradient(o.x - rx * 0.3, o.y - ry * 0.35, 4, o.x, o.y, rx);
      g.addColorStop(0, 'rgba(240,252,255,0.95)'); g.addColorStop(0.6, 'rgba(190,232,250,0.9)'); g.addColorStop(1, 'rgba(140,200,240,0.88)');
      ctx.fillStyle = g; ctx.fillRect(o.x - rx, o.y - ry, rx * 2, ry * 2);
      // vết rạn trên mặt băng (cố định theo seed)
      const R = seededRand(o.seed * 1000 + 31);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        let x = o.x + (R() - 0.5) * rx * 1.4, y = o.y + (R() - 0.5) * ry * 1.4;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 3; k++) { x += (R() - 0.5) * rx * 0.5; y += (R() - 0.5) * ry * 0.5; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      // vệt sáng lướt qua mặt băng
      const glint = o.x - rx * 1.3 + ((this.time * 0.35 + o.seed) % 1.6) * rx * 1.6;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.moveTo(glint, o.y - ry); ctx.lineTo(glint + 14, o.y - ry); ctx.lineTo(glint - 10, o.y + ry); ctx.lineTo(glint - 24, o.y + ry); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = `rgba(230,248,255,${0.9 * progress})`; ctx.lineWidth = 2.5;
      tracePool(ctx, o); ctx.stroke();
    }

    // Bãi cỏ đã cháy: nền tro đen, gốc cỏ cháy và than hồng còn âm ỉ.
    drawAsh(ctx, o) {
      const R = seededRand(o.seed * 1000 + 53), rx = o.r, ry = o.r * 0.8;
      const g = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, rx);
      g.addColorStop(0, 'rgba(30,24,20,0.8)'); g.addColorStop(0.7, 'rgba(50,40,32,0.55)'); g.addColorStop(1, 'rgba(50,40,32,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 34; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.85;
        ctx.fillStyle = R() < 0.3 ? '#6b5f55' : '#1e1814';
        ctx.fillRect(o.x + Math.cos(a) * rx * d, o.y + Math.sin(a) * ry * d - 4, 2, 4 + R() * 3);
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.7, glow = 0.35 + 0.35 * Math.sin(this.time * 3 + i * 2.1);
        ctx.fillStyle = `rgba(255,110,40,${glow})`;
        ctx.beginPath(); ctx.arc(o.x + Math.cos(a) * rx * d, o.y + Math.sin(a) * ry * d, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // rocks: true draws boulders and crates, false draws flat ground features (pools, tall grass, rubble).
    drawTerrain(ctx, rocks) {
      const t = this.time;
      if (!rocks) for (const o of this.debris) drawPropSprite(ctx, o.rubble, o);
      for (const o of this.obstacles) {
        if (isSolid(o) !== rocks) continue;
        const R = seededRand(o.seed * 1000 + 7);
        if (o.kind === 'pool' && o.painted) {
          this.drawIce(ctx, o);   // mặt nước đã có sẵn trong ảnh nền, chỉ phủ lớp băng
        } else if (o.kind === 'pool') {
          const rx = o.r, ry = o.r * POOL_SQUASH;
          // wet sand rim and stones, following the uneven shore
          ctx.save(); ctx.translate(0, 3); ctx.fillStyle = '#b9a47a'; tracePool(ctx, o, 10); ctx.fill();
          ctx.translate(0, 1); ctx.fillStyle = '#8f7d58'; tracePool(ctx, o, 4); ctx.fill(); ctx.restore();
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + R() * 0.3, shore = poolRadiusAt(o, a);
            const sx = o.x + Math.cos(a) * (shore + 7), sy = o.y + Math.sin(a) * (shore * POOL_SQUASH + 6) + 2;
            ctx.fillStyle = R() < 0.5 ? '#9a958c' : '#b8b2a6';
            ctx.beginPath(); ctx.ellipse(sx, sy, 4 + R() * 3, 3 + R() * 2, R() * 3, 0, Math.PI * 2); ctx.fill();
          }
          // water: deep in the middle, shallow at the edge
          const g = ctx.createRadialGradient(o.x - rx * 0.25, o.y - ry * 0.3, 4, o.x, o.y, rx);
          g.addColorStop(0, '#1f5fa8'); g.addColorStop(0.65, '#3a86d0'); g.addColorStop(1, '#7cc4f0');
          ctx.fillStyle = g; tracePool(ctx, o); ctx.fill();
          ctx.save(); tracePool(ctx, o); ctx.clip();
          // drifting caustic ripples
          ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            const yy = o.y - ry + (((t * 12 + i * ry * 0.5) % (ry * 2)));
            ctx.beginPath();
            for (let x = o.x - rx; x <= o.x + rx; x += 8) ctx.lineTo(x, yy + Math.sin(x / 14 + t * 2 + i) * 3);
            ctx.stroke();
          }
          // expanding ripple rings
          for (let i = 0; i < 2; i++) {
            const k = (t * 0.5 + i * 0.5 + o.seed) % 1;
            ctx.strokeStyle = `rgba(255,255,255,${0.45 * (1 - k)})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(o.x + (i ? rx * 0.3 : -rx * 0.25), o.y + (i ? -ry * 0.2 : ry * 0.2), 6 + k * 26, (6 + k * 26) * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
          }
          // shine (inside the shore)
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.ellipse(o.x, o.y, rx - 6, ry - 6, 0, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
          ctx.lineCap = 'butt';
          ctx.restore();
          // lily pads (only where there is water under them)
          for (let i = 0; i < 2; i++) {
            const lx = o.x + (R() - 0.5) * rx * 1.1, ly = o.y + (R() - 0.5) * ry * 1.0 + Math.sin(t + i) * 1.5;
            if (!insidePool(o, lx, ly)) continue;
            ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.arc(lx, ly, 8, 0.35, Math.PI * 2 - 0.35); ctx.lineTo(lx, ly); ctx.fill();
            ctx.fillStyle = '#5fbf5e'; ctx.beginPath(); ctx.arc(lx - 2, ly - 2, 3, 0, Math.PI * 2); ctx.fill();
            if (i === 0) { ctx.fillStyle = '#ff9ec7'; ctx.beginPath(); ctx.arc(lx + 2, ly - 3, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(lx + 2, ly - 3, 1.2, 0, Math.PI * 2); ctx.fill(); }
          }
          this.drawIce(ctx, o);
        } else if (o.kind === 'grass' && o.burnt) {
          this.drawAsh(ctx, o);
        } else if (o.kind === 'grass') {
          const rx = o.r, ry = o.r * 0.8;
          const g = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, rx);
          g.addColorStop(0, 'rgba(34,92,34,0.75)'); g.addColorStop(0.8, 'rgba(46,112,40,0.45)'); g.addColorStop(1, 'rgba(46,112,40,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          // blades, back to front so nearer ones overlap
          const blades = [];
          for (let i = 0; i < 55; i++) {
            const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.9;
            blades.push({ x: o.x + Math.cos(a) * rx * d, y: o.y + Math.sin(a) * ry * d, h: 12 + R() * 14, c: ['#2f7d32', '#3f9a3c', '#5cb84a', '#7ccf5a'][Math.floor(R() * 4)], ph: R() * 6 });
          }
          blades.sort((a, b) => a.y - b.y);
          for (const bl of blades) {
            const sw = Math.sin(t * 2.2 + bl.ph + bl.x * 0.05) * 3;
            ctx.fillStyle = bl.c;
            ctx.beginPath(); ctx.moveTo(bl.x - 3, bl.y); ctx.quadraticCurveTo(bl.x - 1 + sw * 0.5, bl.y - bl.h * 0.6, bl.x + sw, bl.y - bl.h); ctx.quadraticCurveTo(bl.x + 1 + sw * 0.5, bl.y - bl.h * 0.5, bl.x + 3, bl.y); ctx.fill();
          }
          for (let i = 0; i < 4; i++) {
            const fx2 = o.x + (R() - 0.5) * rx * 1.3, fy = o.y + (R() - 0.5) * ry * 1.2 - 10;
            ctx.fillStyle = ['#ffe066', '#ff9ec7', '#ffffff'][i % 3];
            for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) { ctx.beginPath(); ctx.arc(fx2 + ox, fy + oy, 1.8, 0, Math.PI * 2); ctx.fill(); }
          }
        } else if (o.sprite) {
          ctx.save();
          if (o.hitT > 0) ctx.translate(Math.sin(t * 70) * 3 * (o.hitT / OBSTACLE_SHAKE_TIME), 0);
          drawPropSprite(ctx, o.sprite, o);
          this.drawObstacleDamage(ctx, o);
          ctx.restore();
        } else {
          const r = o.r;
          // đá vừa trúng đòn thì rung ngang
          ctx.save();
          if (o.hitT > 0) ctx.translate(Math.sin(t * 70) * 3 * (o.hitT / OBSTACLE_SHAKE_TIME), 0);
          // soft shadow and pebbles
          ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(o.x + 6, o.y + r * 0.55, r * 1.12, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 4; i++) {
            const a = R() * Math.PI * 2;
            ctx.fillStyle = '#8b8172'; ctx.beginPath(); ctx.ellipse(o.x + Math.cos(a) * (r + 10), o.y + r * 0.45 + Math.sin(a) * 8, 3 + R() * 2, 2 + R() * 1.5, 0, 0, Math.PI * 2); ctx.fill();
          }
          // body with light from the top-left
          const pts = [];
          for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, rr = r * (0.82 + R() * 0.22); pts.push([o.x + Math.cos(a) * rr, o.y - r * 0.25 + Math.sin(a) * rr * 0.82]); }
          const g = ctx.createLinearGradient(o.x - r, o.y - r, o.x + r, o.y + r * 0.6);
          g.addColorStop(0, '#e6dfcc'); g.addColorStop(0.55, '#bdb39b'); g.addColorStop(1, '#7f7563');
          ctx.fillStyle = g; ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#4a4236'; ctx.lineWidth = 2.5; ctx.stroke();
          // top facet highlight
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath(); ctx.moveTo(pts[5][0], pts[5][1]); ctx.lineTo(pts[6][0], pts[6][1]); ctx.lineTo(o.x, o.y - r * 0.35); ctx.closePath(); ctx.fill();
          // moss and cracks
          ctx.fillStyle = 'rgba(110,158,78,0.8)';
          ctx.beginPath(); ctx.ellipse(o.x - r * 0.15, o.y - r * 0.85, r * 0.45, r * 0.16, -0.2, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 3; i++) {   // patches of moss
            ctx.fillStyle = i % 2 ? 'rgba(150,190,100,0.7)' : 'rgba(96,140,70,0.65)';
            ctx.beginPath(); ctx.ellipse(o.x + (R() - 0.5) * r * 1.1, o.y - r * 0.25 + (R() - 0.5) * r * 0.9, r * (0.12 + R() * 0.16), r * (0.08 + R() * 0.08), R() * 3, 0, Math.PI * 2); ctx.fill();
          }
          ctx.strokeStyle = 'rgba(40,34,26,0.6)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(o.x + r * 0.2, o.y - r * 0.5); ctx.lineTo(o.x + r * 0.05, o.y - r * 0.15); ctx.lineTo(o.x + r * 0.28, o.y + r * 0.1); ctx.stroke();
          this.drawObstacleDamage(ctx, o);
          ctx.restore();
        }
      }
      ctx.lineWidth = 1;
    }

    drawFighter(ctx, f) {
      if (f.hidden || f.summon) return;
      ctx.save();
      const fk = f.mon.fainted ? Math.min(1, 1 - (f.faintT - FAINT_LIE_T) / FAINT_FALL_T) : 0;   // tiến độ ngã gục
      const sideCol = f.side === this.localSide ? '#50aaff' : '#ff5a5a';   // xanh: Pokémon của mình, đỏ: của đối thủ
      const baseY = f.y + RADIUS * 0.8;
      const hop = f.hop > 0 ? Math.abs(Math.sin(f.hop * Math.PI * 3)) * 26 : 0;

      // shadow, team ring, and a ring segment that fills as the move cooldown recovers
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath(); ctx.ellipse(f.x, baseY, RADIUS * (1 - hop / 80), RADIUS * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = hexA(sideCol, 0.35); ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(f.x, baseY, RADIUS + 6, RADIUS * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      const ready = f.cd <= 0 && !f.mon.fainted;
      const prog = ready || f.mon.fainted ? 1 : 1 - f.cd / f.cdMax;
      ctx.strokeStyle = ready ? '#ffffff' : sideCol; ctx.lineWidth = ready ? 3.5 : 3;
      if (ready) { ctx.shadowColor = sideCol; ctx.shadowBlur = 10; }
      ctx.beginPath(); ctx.ellipse(f.x, baseY, RADIUS + 6, RADIUS * 0.42, 0, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;

      const size = 104;
      if (f.mon.data.legendary && !f.mon.fainted) {
        // pulsing golden aura behind legendaries
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
        const g = ctx.createRadialGradient(f.x, f.y - 8, 10, f.x, f.y - 8, 70 + pulse * 10);
        g.addColorStop(0, `rgba(255,220,120,${0.35 + pulse * 0.2})`); g.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, f.y - 8, 80, 0, Math.PI * 2); ctx.fill();
      }
      // Hợp nhất: quầng nước xanh cuộn quanh Pokémon của người chơi
      if (this.sides[f.side].bond && !f.mon.fainted) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
        const g = ctx.createRadialGradient(f.x, f.y - 8, 12, f.x, f.y - 8, 64 + pulse * 8);
        g.addColorStop(0, `rgba(94,200,255,${0.3 + pulse * 0.2})`); g.addColorStop(1, 'rgba(94,200,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, f.y - 8, 72, 0, Math.PI * 2); ctx.fill();
      }
      // ultimate ready: a shimmering rainbow aura
      if (f.meter >= 100 && !f.mon.fainted) {
        const t = this.time;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = `hsla(${(t * 220 + i * 120) % 360},90%,65%,0.55)`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(f.x, f.y - 6, 46 + Math.sin(t * 5 + i) * 4, 52 + Math.cos(t * 4 + i) * 4, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
      this.drawBody(ctx, f, size, baseY, hop, fk);
      // charging a move: a ring that fills, flashing white when fully charged
      if (f.charge && !fk && MOVES[f.mon.moves[f.charge.i]]) {
        const k = Math.min(1, Math.max(0, (f.charge.t - 0.15) / CHARGE_FULL));
        const col = PG.TYPES[MOVES[f.mon.moves[f.charge.i]].type].color, full = k >= 1;
        ctx.strokeStyle = full ? (Math.floor(this.time * 12) % 2 ? '#ffffff' : col) : hexA(col, 0.9); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(f.x, f.y - 8, 50, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
        if (Math.random() < 0.5) this.fx.chargeMote(f, MOVES[f.mon.moves[f.charge.i]].type, k);
        ctx.lineWidth = 1;
      }
      if (fk > 0) { ctx.restore(); return; }

      // dizzy stars while staggered (bị băng giữ thì không)
      if (f.stagger > 0 && f.mon.status !== 'freeze') {
        for (let i = 0; i < 3; i++) {
          const a = this.time * 7 + (i / 3) * Math.PI * 2;
          const x = f.x + Math.cos(a) * 24, y = f.y - 48 + Math.sin(a) * 7;
          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          for (let k = 0; k < 10; k++) { const r = k % 2 ? 2.5 : 6, ang = a + (k / 10) * Math.PI * 2; ctx.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r); }
          ctx.fill();
        }
      }

      this.tagQueue.push([f, hop, sideCol]);   // drawn sharp, after the pixel pass
      ctx.restore();
    }

    drawTag(ctx, f, hop, sideCol) {
      ctx.save();
      // overhead HP bar with name tag
      const bw = 84, bx = f.x - bw / 2, by = f.y - 66 - hop;
      ctx.fillStyle = 'rgba(10,12,18,0.72)';
      ctx.beginPath(); ctx.roundRect(bx - 3, by - 3, bw + 6, 12, 6); ctx.fill();
      const hpPct = Math.max(0, f.mon.hp / f.mon.maxHp);
      ctx.fillStyle = hpPct > 0.5 ? '#4cd964' : hpPct > 0.2 ? '#ffcc00' : '#ff3b30';
      if (hpPct > 0) { ctx.beginPath(); ctx.roundRect(bx, by, Math.max(6, bw * hpPct), 6, 3); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      if (hpPct > 0) ctx.fillRect(bx + 2, by + 1, Math.max(0, bw * hpPct - 4), 1.5);
      // name plate: type dots, name, level badge
      ctx.font = 'bold 11px system-ui, sans-serif';
      const name = f.mon.name, lv = `${f.mon.level}`;
      const nw = ctx.measureText(name).width;
      ctx.font = 'bold 9px system-ui, sans-serif';
      const lw = ctx.measureText(lv).width + 8;
      const dots = f.mon.types.length * 8;
      const pw = dots + nw + lw + 16, px = f.x - pw / 2, py = by - 19;
      ctx.fillStyle = 'rgba(10,12,18,0.78)';
      ctx.beginPath(); ctx.roundRect(px, py, pw, 14, 7); ctx.fill();
      ctx.strokeStyle = hexA(sideCol, 0.8); ctx.lineWidth = 1.5; ctx.stroke();
      f.mon.types.forEach((t, i) => {
        ctx.fillStyle = PG.TYPES[t].color;
        ctx.beginPath(); ctx.arc(px + 8 + i * 8, py + 7, 3, 0, Math.PI * 2); ctx.fill();
      });
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(name, px + 5 + dots, py + 7.5);
      ctx.fillStyle = sideCol; ctx.beginPath(); ctx.roundRect(px + pw - lw - 3, py + 2.5, lw, 9, 4.5); ctx.fill();
      ctx.font = 'bold 9px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(lv, px + pw - lw / 2 - 3, py + 7.5);
      const status = STATUS_LOOK[f.mon.status];
      if (status) {
        const sw = ctx.measureText(status.label).width + 8;
        ctx.fillStyle = status.color; ctx.beginPath(); ctx.roundRect(px + pw + 3, py + 2, sw, 10, 5); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(status.label, px + pw + 3 + sw / 2, py + 7.5);
      }
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }

    // The Pokémon itself: pop-out entry, breathing, walk bounce and lean, smooth turning,
    // attack lunge, hit recoil, a soft type-coloured glow, and the faint topple.
    drawBody(ctx, f, size, baseY, hop, fk) {
      const t = this.time + f.phase;
      const speed = Math.hypot(f.vx, f.vy);
      const moving = speed > 30 && !f.mon.fainted;
      const low = f.mon.hp / f.mon.maxHp <= 0.25;
      // breathing (faster panting when low on HP)
      const breathe = Math.sin(t * (low ? 7 : 2.6)) * (low ? 0.045 : 0.03);
      let sx = 1 - breathe * 0.5, sy = 1 + breathe;
      let ox = 0, oy = -hop, rot = 0;
      if (moving) {
        const k = Math.min(1, speed / 220);
        oy -= Math.abs(Math.sin(t * 13)) * 6 * k;
        rot += Math.max(-0.14, Math.min(0.14, f.vx / 1500));
        sy *= 1 + Math.abs(Math.cos(t * 13)) * 0.04 * k;
      }
      if (f.dash) { sx *= 1.12; sy *= 0.9; rot += Math.cos(f.facing) * 0.18; }
      if (f.roll) { rot += (1 - f.roll.t / ROLL_TIME) * Math.PI * 2 * (f.roll.vx >= 0 ? 1 : -1); sx *= 0.82; sy *= 0.82; oy += 6; }
      if (f.castT > 0) {
        // anticipation then lunge toward the target
        const k = f.castT / 0.22, push = Math.sin((1 - k) * Math.PI) * 12;
        ox += Math.cos(f.castAng) * push; oy += Math.sin(f.castAng) * push * 0.5;
        sx *= 1 + Math.sin((1 - k) * Math.PI) * 0.1; sy *= 1 - Math.sin((1 - k) * Math.PI) * 0.06;
      }
      if (f.hitT > 0) {
        const k = f.hitT / 0.3;
        ox += Math.cos(f.hitAng) * 10 * k; oy += Math.sin(f.hitAng) * 4 * k;
        rot += Math.cos(f.hitAng) * 0.25 * k;
        sx *= 1 + 0.15 * k; sy *= 1 - 0.15 * k;
      }
      const frozen = f.mon.status === 'freeze' && !fk;
      if (f.stagger > 0 && !frozen) ox += Math.sin(this.time * 40) * 3;
      let pop = 1;
      if (f.spawnT > 0) {
        // grow out of the ball with a little overshoot
        const k = 1 - f.spawnT / 0.45;
        pop = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
      }
      if (f.mon.fainted) {
        // ảnh Gen 5 không có hoạt ảnh gục: đổ nghiêng quanh chân, nhanh dần như rơi tự do, chạm đất nảy nhẹ rồi nằm yên
        const fall = fk < 0.75 ? (fk / 0.75) ** 2 : 1 - Math.sin(((fk - 0.75) / 0.25) * Math.PI) * 0.06;
        sx = 1; sy = 1 - fall * 0.1; ox = 0; oy = 0; rot = f.fallDir * FAINT_TILT * fall;
      }

      ctx.save();
      ctx.translate(f.x + ox, baseY + oy);
      ctx.rotate(rot);
      ctx.scale(sx * pop * f.flipK, sy * pop);
      if (f.flash > 0) ctx.filter = 'brightness(2.5)';
      else if (f.spawnT > 0.15) ctx.filter = `brightness(${1 + (f.spawnT - 0.15) * 6})`;
      else if (fk > 0) ctx.filter = `grayscale(${fk}) brightness(${1 - fk * 0.4})`;
      else if (frozen) ctx.filter = 'grayscale(0.5) brightness(1.3) sepia(0.4) hue-rotate(160deg)';
      else if (STATUS_TINT[f.mon.status] && f.statusT > STATUS_TICK_SECONDS - STATUS_TINT_SECONDS) ctx.filter = STATUS_TINT[f.mon.status];
      if (!fk) {
        // soft type-coloured rim light
        ctx.shadowColor = hexA(PG.TYPES[f.mon.types[0]].color, 0.85);
        ctx.shadowBlur = 14;
      }
      // bị băng giữ hoặc đã gục: đứng im ở khung đầu
      PG.drawBattleMon(ctx, f.mon.species, 0, -(baseY - (f.y - 8)), size, false, f.mon, frozen || f.mon.fainted);
      ctx.restore();
      if (frozen) this.drawIceBlock(ctx, f, size, baseY + oy);

      // sweat drop when panting
      if (low && !fk && f.mon.hp > 0) {
        const k = (t * 1.2) % 1;
        ctx.fillStyle = `rgba(150,200,255,${1 - k})`;
        const dx = f.x + 26 * -f.flipK, dy = f.y - 40 + k * 14 - hop;
        ctx.beginPath(); ctx.arc(dx, dy, 3.5, 0, Math.PI * 2); ctx.lineTo(dx, dy - 8); ctx.fill();
      }
    }

    // Khối băng trong suốt bọc lấy Pokémon đang đóng băng, có vệt sáng chéo
    drawIceBlock(ctx, f, size, baseY) {
      const w = size * 0.7, h = size * 0.78, x = f.x - w / 2, y = baseY - h + 4;
      ctx.save();
      ctx.fillStyle = 'rgba(170,225,255,0.38)';
      ctx.strokeStyle = 'rgba(235,250,255,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + w * 0.18, y + h * 0.3); ctx.lineTo(x + w * 0.38, y + h * 0.1); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * 0.5); ctx.lineTo(x + w * 0.55, y + h * 0.15); ctx.stroke();
      ctx.restore();
    }

    // Bong bóng lời huấn luyện viên, mũi chỉ xuống đầu trainer; vẽ theo pixel màn hình và không tràn ra ngoài khung hình.
    drawTrainerBubbles(ctx, L, vw) {
      const fontSize = Math.round(Math.max(BUBBLE_MIN_FONT, BUBBLE_FONT * L.scale));
      for (const side of ['player', 'enemy']) {
        const bubble = this.bubbles[side], tr = this.trainers[side];
        if (!bubble || !tr || this.time >= bubble.until) continue;
        ctx.save();
        ctx.font = `900 italic ${fontSize}px system-ui, sans-serif`;
        const width = ctx.measureText(bubble.text).width + fontSize * 1.4, height = fontSize * 1.8, tail = fontSize * 0.6;
        const tipX = L.x + tr.x * L.scale, tipY = L.y + (tr.y - TRAINER_HEAD_LIFT) * L.scale;
        const centerX = Math.max(width / 2 + 4, Math.min(vw - width / 2 - 4, tipX)), bottom = tipY - tail;
        const tailX = Math.max(centerX - width / 2 + height / 2, Math.min(centerX + width / 2 - height / 2, tipX));
        // bật ra từ mũi bong bóng, mờ dần lúc sắp tắt
        const pop = 0.5 + 0.5 * Math.min(1, (this.time - bubble.from) / BUBBLE_POP_TIME);
        ctx.globalAlpha = Math.min(1, (bubble.until - this.time) / BUBBLE_FADE_TIME);
        ctx.translate(tipX, tipY); ctx.scale(pop, pop); ctx.translate(-tipX, -tipY);
        ctx.beginPath();
        ctx.roundRect(centerX - width / 2, bottom - height, width, height, height / 2);
        ctx.moveTo(tailX - tail, bottom - 1); ctx.lineTo(tipX, tipY); ctx.lineTo(tailX + tail, bottom - 1);
        // viền vẽ trước rồi tô trắng đè lên, để chỗ nối đuôi với thân bong bóng liền một khối
        ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#1b1f2e'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.fillStyle = '#1b1f2e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(bubble.text, centerX, bottom - height / 2 + 1);
        ctx.restore();
      }
    }

    // Trainers at the ends of the field (overworld sheet, 3x), in their step frame just after a throw.
    drawTrainers(ctx) {
      const S = 3;
      for (const tr of [this.trainers.player, this.trainers.enemy]) {
        const img = tr && PG.trainerImg(tr.key);
        if (!img) continue;
        const frame = (tr.side === 'player' ? 0 : 3) + (this.time - tr.throwAt < 0.3 ? 1 : 0);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.ellipse(tr.x, tr.y - 2, 9 * S, 3.5 * S, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.imageSmoothingEnabled = false;
        const fh = img.naturalHeight;   // khung cao 32px, riêng AZ và Roxie 48px: giữ chân cùng một chỗ, người cao mọc lên trên
        ctx.drawImage(img, frame * 32, 0, 32, fh, tr.x - 16 * S, tr.y + S - fh * S, 32 * S, fh * S);
        ctx.restore();
      }
    }

    // Poké Balls arcing from a trainer's hand onto the field, and red recall beams back into it.
    drawSummons(ctx) {
      const hand = (tr) => [tr.x + (tr.side === 'player' ? 24 : -24), tr.y - 48];
      for (const f of [this.player, this.enemy]) {
        const s = f.summon;
        if (!s || s.t < 0) continue;
        const k = s.t / THROW_T, [hx, hy] = hand(this.trainers[f.side]);
        this.drawBall(ctx, { x: hx + (f.x - hx) * k, y: hy + (f.y - hy) * k, z: Math.sin(k * Math.PI) * 110, spin: k * 14 * (f.side === 'player' ? 1 : -1) });
      }
      for (const r of this.recalls) {
        const k = r.t / RECALL_T, [hx, hy] = hand(r.tr), m = k * k;
        const x = r.x + (hx - r.x) * m, y = r.y - 8 + (hy - r.y + 8) * m;   // pulled into the ball, shrinking
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - k) * 4);
        ctx.lineCap = 'round'; ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 16;
        ctx.strokeStyle = 'rgba(235,20,30,0.75)'; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = '#ff9a9a'; ctx.lineWidth = 4; ctx.stroke();
        ctx.restore();
        // the Pokémon turns red: drawn on a scratch canvas and painted over
        const tc = this.tintCv || (this.tintCv = document.createElement('canvas')), g = tc.getContext('2d');
        tc.width = tc.height = 200;
        // Pokémon đã ngã thì giữ nguyên tư thế gục (nằm nghiêng: xoay quanh chân, thấp hơn tâm hình 32 px) khi bị kéo về
        if (r.tilt) { g.translate(100, 142); g.rotate(r.tilt); g.translate(-100, -142); }
        PG.drawBattleMon(g, r.species, 100, 110, 104, r.flipK < 0, r.mon, r.fainted);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,45,45,0.8)'; g.fillRect(0, 0, 200, 200);
        ctx.drawImage(tc, x - 100 * (1 - k), y - 110 * (1 - k), 200 * (1 - k), 200 * (1 - k));
        this.drawBall(ctx, { x: hx, y: hy });
      }
    }

    // Poké Ball trainer thả Pokémon ra sân
    drawBall(ctx, b) {
      const x = b.x, y = b.y - (b.z || 0), rot = b.spin || 0;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = PG.ITEMS.poke_ball.color; ctx.beginPath(); ctx.arc(0, 0, 12, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  // [chính, sáng, tối] theo hệ: viền letterbox, quầng sáng và băng tên chiêu của màn cắt cảnh tuyệt chiêu
  const CUTIN_PAL = {
    normal: ['#c8c8a0', '#ffffff', '#6d6d4e'], fire: ['#ff6a00', '#ffe066', '#7a1400'], water: ['#3f8cff', '#bfe3ff', '#0b2a6b'],
    grass: ['#5fcf4a', '#e6ffb0', '#1d5a14'], electric: ['#ffd400', '#fffbe0', '#5a4a00'], ice: ['#7fe0ff', '#ffffff', '#1d5f7a'],
    fighting: ['#e0402c', '#ffd2a0', '#5a0e06'], poison: ['#b04cd0', '#f0b8ff', '#3a0f4a'], ground: ['#d8a84a', '#fff0c0', '#5a3a10'],
    flying: ['#9db4ff', '#ffffff', '#2c3f8a'], psychic: ['#ff5c9a', '#ffd6e8', '#6a0f3a'], bug: ['#a8c020', '#f0ffa0', '#3a4a00'],
    rock: ['#b8a038', '#f5e6b0', '#4a3f15'], ghost: ['#8a6cc8', '#e0d0ff', '#1e1238'], dragon: ['#7a4cff', '#d8c8ff', '#1c0a5a'],
    dark: ['#6a5040', '#d0b8a8', '#0c0806'], steel: ['#b8c0d8', '#ffffff', '#3a4258'], fairy: ['#ff8fc8', '#ffe6f3', '#6a1a48'],
  };

  function hexA(hex, a) {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
  }

  PG.Battle = Battle;
  Battle.localControls = localControls;   // pvp-session.js đọc bàn phím / cảm ứng qua đây rồi gửi lệnh cho máy bên kia
  Battle.requestSwitch = (index) => { pendingSwitchTo = index; };   // nút đổi nhanh trên HUD
  PG.moveCooldown = moveCooldown;
})();
