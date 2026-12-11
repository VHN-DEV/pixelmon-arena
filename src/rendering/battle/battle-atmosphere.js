// Không khí của trận: thời tiết (mưa, nắng gắt, bão cát, mưa đá) và ánh sáng theo giờ (bình minh, ngày, hoàng hôn, đêm).
// Chỉ là hình ảnh: hạt dùng Math.random, không đụng bộ số ngẫu nhiên của trận, nên hai máy PvP vẫn mô phỏng như nhau.
// Vẽ trong toạ độ sân. Sân nhìn chéo từ trên xuống, nên hạt rơi có điểm chạm sàn (x, y) và độ cao h: trên màn hình nó ở y - h.
// drawGround nằm dưới Pokémon (gợn nước, đá nằm trên sân, bóng đá rơi), drawAir nằm trên cùng (màu trời, hạt, ánh sáng giờ).
(function () {
  const ARENA_W = PG.ARENA.W, ARENA_H = PG.ARENA.H;
  const TAU = Math.PI * 2;
  const rand = (min, max) => min + Math.random() * (max - min);
  const WEATHER_FADE_SECONDS = 0.8;   // thời tiết đến và tan dần trong chừng này giây
  const EDGE = 60;                    // hạt sinh ra cả ngoài mép sân một chút để mép sân không trống

  // Mưa: hạt rơi nhanh, xiên nhẹ theo gió; ba lớp dày / mảnh khác nhau cho có chiều sâu
  const RAIN_DROPS = 260, RAIN_HEIGHT = 420, RAIN_SPEED = [1150, 1550], RAIN_WIND = -0.17;
  const RAIN_LAYERS = [
    { share: 0.45, width: 1, length: [10, 16], alpha: 0.22 },
    { share: 0.35, width: 1.4, length: [16, 24], alpha: 0.36 },
    { share: 0.2, width: 2, length: [24, 34], alpha: 0.5 },
  ];
  const SPLASH_LIFE = 0.42, SPLASH_CHANCE = 0.55;   // phần hạt chạm sàn có bắn tia và gợn vòng
  const MAX_SPLASHES = 90;
  // Mây trôi che sân (mưa, mưa đá): vệt tối mềm, rất chậm
  const CLOUD_SHADOWS = 4, CLOUD_SHADOW_SPEED = [18, 34];
  // Mưa đá: rơi nhanh, nảy một lần rồi vỡ; một số viên nằm lại trên sân rồi tan
  const HAIL_STONES = 95, HAIL_HEIGHT = 380, HAIL_SPEED = [620, 820], HAIL_WIND = 0.12, HAIL_GRAVITY = 2600;
  const HAIL_BOUNCE = 0.27, HAIL_REST_CHANCE = 0.45, HAIL_MELT_SECONDS = 2.6, MAX_RESTING_HAIL = 70;
  const SHARD_LIFE = 0.35;
  // Bão cát: mây bụi lớn trôi nhanh theo gió và hạt cát bay ngang, lượn theo luồng gió
  const DUST_CLOUDS = 10, DUST_SPEED = [190, 330], SAND_GRAINS = 280, GRAIN_SPEED = [520, 920];
  // Nắng gắt: dải sáng chiếu chéo từ góc trên bên trái, bụi lấp lánh trôi trong nắng
  const SUN_RAYS = 6, SUN_MOTES = 46;
  // Ánh sáng giờ: tod.dark (0 tới 0.5) và tod.warm (0 tới 0.22) của PG.timeOfDay; đêm thì quanh Pokémon và đạn sáng hơn
  const NIGHT_DARKNESS = 1.15, NIGHT_TINT = 1.4;
  // Hoàng hôn: WARM_PEAK là tod.warm lớn nhất; màu nhân cam cho cả sân, tím lạnh cho phía xa mặt trời, quầng nắng phía mặt trời
  const WARM_PEAK = 0.22, WARM_STRENGTH = 0.7, WARM_TINT = [255, 168, 112], SHADE_TINT = [176, 160, 214], SUN_SIDE_GLOW = 0.4;
  const MASK_SCALE = 0.5;             // mặt nạ bóng tối vẽ ở nửa độ phân giải: đủ mịn vì mép sáng rất mềm

  // Màu nhân (multiply) cho cả sân: lerp từ trắng (không đổi gì) tới màu đích theo độ mạnh k
  function multiplyColor(rgb, k) {
    const mix = (channel) => Math.round(255 - (255 - channel) * Math.max(0, Math.min(1, k)));
    return `rgb(${mix(rgb[0])},${mix(rgb[1])},${mix(rgb[2])})`;
  }

  function createCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    return canvas;
  }

  // Viên đá: lõi trắng, mép xanh nhạt, chấm sáng lệch lên trên như có khối
  function createHailSprite() {
    const size = 16, canvas = createCanvas(size, size), g = canvas.getContext('2d'), c = size / 2;
    const body = g.createRadialGradient(c - 2, c - 2, 0.5, c, c, c - 1);
    body.addColorStop(0, '#ffffff'); body.addColorStop(0.45, '#eef8ff'); body.addColorStop(0.85, '#b9d9ef'); body.addColorStop(1, 'rgba(150,190,220,0)');
    g.fillStyle = body; g.beginPath(); g.arc(c, c, c - 1, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(c - 2.5, c - 2.5, 1.6, 0, TAU); g.fill();
    return canvas;
  }

  // Đám bụi: nhiều quầng tròn chồng lệch nhau thành mảng bụi méo, không tròn đều
  function createDustSprite() {
    const width = 320, height = 150, canvas = createCanvas(width, height), g = canvas.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const x = rand(width * 0.22, width * 0.78), y = rand(height * 0.35, height * 0.65), r = rand(45, 80);
      const puff = g.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, 'rgba(214,176,120,0.42)'); puff.addColorStop(0.6, 'rgba(206,166,108,0.2)'); puff.addColorStop(1, 'rgba(200,160,100,0)');
      g.fillStyle = puff; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    return canvas;
  }

  // Vệt tối mềm của mây trôi qua sân
  function createShadowSprite() {
    const size = 256, canvas = createCanvas(size, size), g = canvas.getContext('2d'), c = size / 2;
    const shadow = g.createRadialGradient(c, c, 0, c, c, c);
    shadow.addColorStop(0, 'rgba(10,16,30,0.26)'); shadow.addColorStop(0.55, 'rgba(10,16,30,0.14)'); shadow.addColorStop(1, 'rgba(10,16,30,0)');
    g.fillStyle = shadow; g.fillRect(0, 0, size, size);
    return canvas;
  }

  let sprites = null;   // tạo lúc cần lần đầu (cần document)
  function getSprites() {
    if (!sprites) sprites = { hail: createHailSprite(), dust: createDustSprite(), shadow: createShadowSprite() };
    return sprites;
  }

  const randomGroundX = () => rand(-EDGE, ARENA_W + EDGE);
  const randomGroundY = () => rand(-EDGE * 0.5, ARENA_H + EDGE * 0.5);
  const wrapX = (x, margin) => (x > ARENA_W + margin ? x - ARENA_W - margin * 2 : x < -margin ? x + ARENA_W + margin * 2 : x);

  class BattleAtmosphere {
    // tod: giờ trong ngày của trận (PG.timeOfDay), null nếu trận trong nhà hay không theo giờ
    constructor(tod) {
      this.tod = tod || null;
      this.time = 0;
      this.kind = null;      // thời tiết đang vẽ (có thể còn đang tan sau khi trận hết thời tiết)
      this.level = 0;        // độ dày của thời tiết đang vẽ, 0 tới 1
      this.splashes = [];
      this.shards = [];
      this.restingHail = [];
      this.particles = {};   // hạt của từng loại thời tiết, tạo lần đầu gặp
      this.mask = null;
    }

    // weatherKind: thời tiết của trận lúc này ('rain' | 'sun' | 'sand' | 'hail' | null)
    update(dt, weatherKind) {
      this.time += dt;
      // đổi thời tiết: tan hết cái cũ rồi mới hiện cái mới
      if (weatherKind && this.kind !== weatherKind && this.level <= 0) this.kind = weatherKind;
      const target = weatherKind && weatherKind === this.kind ? 1 : 0;
      const step = dt / WEATHER_FADE_SECONDS;
      this.level = target > this.level ? Math.min(target, this.level + step) : Math.max(target, this.level - step);
      if (this.level <= 0 && !weatherKind) this.kind = null;
      if (this.kind) this.updateWeather(this.kind, dt);
      this.updateGroundBits(dt);
    }

    ensureParticles(kind) {
      if (this.particles[kind]) return this.particles[kind];
      let list;
      if (kind === 'rain') {
        list = Array.from({ length: RAIN_DROPS }, (_, i) => {
          const layer = i / RAIN_DROPS < RAIN_LAYERS[0].share ? 0 : i / RAIN_DROPS < RAIN_LAYERS[0].share + RAIN_LAYERS[1].share ? 1 : 2;
          return { x: randomGroundX(), y: randomGroundY(), h: rand(0, RAIN_HEIGHT), speed: rand(...RAIN_SPEED), length: rand(...RAIN_LAYERS[layer].length), layer };
        });
        list.shadows = this.createCloudShadows();
      } else if (kind === 'hail') {
        list = Array.from({ length: HAIL_STONES }, () => this.createHailstone(rand(0, HAIL_HEIGHT)));
        list.shadows = this.createCloudShadows();
      } else if (kind === 'sand') {
        list = Array.from({ length: SAND_GRAINS }, () => ({
          x: rand(-EDGE, ARENA_W + EDGE), y: rand(-EDGE, ARENA_H), speed: rand(...GRAIN_SPEED), length: rand(5, 13),
          phase: rand(0, TAU), sway: rand(14, 40), light: Math.random() < 0.6,
        }));
        list.clouds = Array.from({ length: DUST_CLOUDS }, () => ({
          x: rand(-200, ARENA_W + 200), y: rand(-40, ARENA_H + 20), scale: rand(0.9, 1.8), speed: rand(...DUST_SPEED),
          alpha: rand(0.35, 0.7), phase: rand(0, TAU),
        }));
      } else {
        list = Array.from({ length: SUN_MOTES }, () => ({
          x: rand(0, ARENA_W), y: rand(0, ARENA_H), vx: rand(6, 18), vy: rand(-14, -4), size: rand(0.8, 2), phase: rand(0, TAU),
        }));
      }
      this.particles[kind] = list;
      return list;
    }

    createCloudShadows() {
      return Array.from({ length: CLOUD_SHADOWS }, () => ({ x: rand(0, ARENA_W), y: rand(0, ARENA_H), scale: rand(2.2, 3.4), speed: rand(...CLOUD_SHADOW_SPEED) }));
    }

    createHailstone(height) {
      return { x: randomGroundX(), y: randomGroundY(), h: height, fall: rand(...HAIL_SPEED), size: rand(2.4, 4.4), bounced: false };
    }

    // Chỉ một phần hạt hoạt động theo độ dày level, để thời tiết dày dần lúc đến và thưa dần lúc tan
    updateWeather(kind, dt) {
      const list = this.ensureParticles(kind), active = Math.round(list.length * this.level);
      for (const shadow of list.shadows || []) shadow.x = wrapX(shadow.x + shadow.speed * dt, 260);
      if (kind === 'rain') {
        for (let i = 0; i < active; i++) {
          const drop = list[i];
          drop.h -= drop.speed * dt;
          drop.x += drop.speed * RAIN_WIND * dt;
          if (drop.h > 0) continue;
          if (Math.random() < SPLASH_CHANCE) this.addSplash(drop.x, drop.y, drop.layer);
          Object.assign(drop, { x: randomGroundX(), y: randomGroundY(), h: RAIN_HEIGHT + rand(0, 80) });
        }
      } else if (kind === 'hail') {
        for (let i = 0; i < active; i++) {
          const stone = list[i];
          if (stone.bounced) stone.fallSpeed += HAIL_GRAVITY * dt;
          stone.h -= (stone.bounced ? stone.fallSpeed : stone.fall) * dt;
          stone.x += stone.fall * HAIL_WIND * dt;
          if (stone.h > 0) continue;
          if (!stone.bounced) {
            // chạm sàn lần đầu: nảy lên một chút, văng vài mảnh băng
            stone.bounced = true; stone.h = 0.01; stone.fallSpeed = -stone.fall * HAIL_BOUNCE;
            this.addShards(stone.x, stone.y, 2);
            continue;
          }
          this.addShards(stone.x, stone.y, 4);
          if (Math.random() < HAIL_REST_CHANCE && this.restingHail.length < MAX_RESTING_HAIL) {
            this.restingHail.push({ x: stone.x, y: stone.y, size: stone.size * 0.8, t: 0 });
          }
          Object.assign(stone, this.createHailstone(HAIL_HEIGHT + rand(0, 80)));
        }
      } else if (kind === 'sand') {
        for (let i = 0; i < active; i++) {
          const grain = list[i];
          grain.x += grain.speed * dt;
          grain.y += Math.sin(this.time * 5 + grain.phase) * grain.sway * dt;
          if (grain.x > ARENA_W + EDGE) { grain.x = -EDGE - rand(0, 80); grain.y = rand(-EDGE, ARENA_H); }
        }
        for (const cloud of list.clouds) {
          cloud.x += cloud.speed * dt;
          if (cloud.x > ARENA_W + 260 * cloud.scale) { cloud.x = -260 * cloud.scale; cloud.y = rand(-40, ARENA_H + 20); }
        }
      } else {
        for (const mote of list) {
          mote.x += mote.vx * dt; mote.y += mote.vy * dt;
          if (mote.y < -10 || mote.x > ARENA_W + 10) { mote.x = rand(-10, ARENA_W * 0.8); mote.y = ARENA_H + rand(0, 20); }
        }
      }
    }

    addSplash(x, y, layer) {
      if (this.splashes.length >= MAX_SPLASHES) return;
      // tia nước: vài giọt nhỏ bắn lên và rơi xuống quanh điểm chạm
      const droplets = Array.from({ length: layer === 2 ? 3 : 2 }, () => ({ angle: rand(0, TAU), speed: rand(30, 70), lift: rand(40, 90) }));
      this.splashes.push({ x, y, t: 0, size: 0.7 + layer * 0.35, droplets });
    }

    addShards(x, y, count) {
      for (let i = 0; i < count; i++) {
        const angle = rand(0, TAU);
        this.shards.push({ x, y, vx: Math.cos(angle) * rand(40, 110), vy: Math.sin(angle) * rand(20, 50), z: 0, vz: rand(60, 140), t: 0 });
      }
    }

    updateGroundBits(dt) {
      for (const splash of this.splashes) splash.t += dt;
      this.splashes = this.splashes.filter(splash => splash.t < SPLASH_LIFE);
      for (const shard of this.shards) {
        shard.t += dt; shard.x += shard.vx * dt; shard.y += shard.vy * dt;
        shard.vz -= HAIL_GRAVITY * 0.5 * dt; shard.z = Math.max(0, shard.z + shard.vz * dt);
      }
      this.shards = this.shards.filter(shard => shard.t < SHARD_LIFE);
      for (const stone of this.restingHail) stone.t += dt;
      this.restingHail = this.restingHail.filter(stone => stone.t < HAIL_MELT_SECONDS);
    }

    // ---------- lớp sàn ----------
    drawGround(ctx) {
      if (!this.splashes.length && !this.shards.length && !this.restingHail.length && this.kind !== 'hail') return;
      ctx.save();
      // gợn vòng (elip vì sân nhìn chéo) và giọt bắn lên của mưa
      ctx.lineWidth = 1;
      for (const splash of this.splashes) {
        const k = splash.t / SPLASH_LIFE, radius = (2 + 9 * k) * splash.size;
        ctx.strokeStyle = `rgba(215,232,255,${0.55 * (1 - k)})`;
        ctx.beginPath(); ctx.ellipse(splash.x, splash.y, radius, radius * 0.42, 0, 0, TAU); ctx.stroke();
        ctx.fillStyle = `rgba(225,238,255,${0.8 * (1 - k)})`;
        for (const drop of splash.droplets) {
          const travel = drop.speed * splash.t, height = drop.lift * splash.t - 260 * splash.t * splash.t;
          if (height < 0) continue;
          ctx.fillRect(splash.x + Math.cos(drop.angle) * travel - 0.75, splash.y + Math.sin(drop.angle) * travel * 0.42 - height - 0.75, 1.5, 1.5);
        }
      }
      // đá nằm trên sân tan dần; bóng của đá đang rơi đậm dần khi gần sàn
      const hail = getSprites().hail;
      for (const stone of this.restingHail) {
        const alpha = 1 - stone.t / HAIL_MELT_SECONDS;
        ctx.globalAlpha = alpha * 0.9;
        ctx.drawImage(hail, stone.x - stone.size, stone.y - stone.size * 0.7, stone.size * 2, stone.size * 1.4);
      }
      ctx.globalAlpha = 1;
      if (this.kind === 'hail') {
        const list = this.ensureParticles('hail'), active = Math.round(list.length * this.level);
        for (let i = 0; i < active; i++) {
          const stone = list[i], near = 1 - Math.min(1, stone.h / HAIL_HEIGHT);
          ctx.fillStyle = `rgba(20,30,50,${0.22 * near * this.level})`;
          ctx.beginPath(); ctx.ellipse(stone.x, stone.y, stone.size * (0.6 + 0.5 * near), stone.size * 0.35, 0, 0, TAU); ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(235,248,255,0.9)';
      for (const shard of this.shards) ctx.fillRect(shard.x - 0.8, shard.y - shard.z - 0.8, 1.6, 1.6);
      ctx.restore();
    }

    // ---------- lớp trời ----------
    // lights: những chỗ còn sáng khi trời tối [{ x, y, r }] (Pokémon, đạn đang bay)
    drawAir(ctx, lights) {
      if (this.kind && this.level > 0) {
        ctx.save();
        if (this.kind === 'rain') this.drawRain(ctx);
        else if (this.kind === 'hail') this.drawHail(ctx);
        else if (this.kind === 'sand') this.drawSand(ctx);
        else this.drawSun(ctx);
        ctx.restore();
      }
      if (this.tod) this.drawTimeOfDay(ctx, lights);
    }

    // phủ màu nhân lên cả sân: trời âm u, ánh cát, hơi lạnh...
    gradeScene(ctx, rgb, strength) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = multiplyColor(rgb, strength * this.level);
      ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
      ctx.globalCompositeOperation = 'source-over';
    }

    drawCloudShadows(ctx, list) {
      const shadow = getSprites().shadow;
      ctx.globalAlpha = this.level;
      for (const cloud of list.shadows) {
        const size = 256 * cloud.scale;
        ctx.drawImage(shadow, cloud.x - size / 2, cloud.y - size * 0.3, size, size * 0.6);
      }
      ctx.globalAlpha = 1;
    }

    drawRain(ctx) {
      const list = this.ensureParticles('rain'), active = Math.round(list.length * this.level);
      this.gradeScene(ctx, [150, 165, 192], 1);
      this.drawCloudShadows(ctx, list);
      // màn mưa xa mờ hơn ở phía trên sân
      const haze = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      haze.addColorStop(0, `rgba(170,185,210,${0.16 * this.level})`); haze.addColorStop(0.6, 'rgba(170,185,210,0)');
      ctx.fillStyle = haze; ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE);
      for (let layer = 0; layer < RAIN_LAYERS.length; layer++) {
        const look = RAIN_LAYERS[layer];
        ctx.strokeStyle = `rgba(205,222,255,${look.alpha * this.level})`;
        ctx.lineWidth = look.width;
        ctx.beginPath();
        for (let i = 0; i < active; i++) {
          const drop = list[i];
          if (drop.layer !== layer) continue;
          const headX = drop.x, headY = drop.y - drop.h;
          // vệt mưa dài theo hướng rơi (xiên theo gió)
          ctx.moveTo(headX, headY); ctx.lineTo(headX - RAIN_WIND * drop.length, headY - drop.length);
        }
        ctx.stroke();
      }
    }

    drawHail(ctx) {
      const list = this.ensureParticles('hail'), active = Math.round(list.length * this.level), hail = getSprites().hail;
      this.gradeScene(ctx, [196, 214, 236], 1);
      this.drawCloudShadows(ctx, list);
      const haze = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      haze.addColorStop(0, `rgba(225,238,250,${0.22 * this.level})`); haze.addColorStop(0.5, 'rgba(225,238,250,0)');
      ctx.fillStyle = haze; ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE);
      ctx.globalAlpha = this.level;
      for (let i = 0; i < active; i++) {
        const stone = list[i], x = stone.x, y = stone.y - stone.h, size = stone.size;
        // vệt mờ phía sau viên đá đang rơi nhanh
        if (!stone.bounced) {
          ctx.strokeStyle = 'rgba(230,244,255,0.28)'; ctx.lineWidth = size * 0.9;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - HAIL_WIND * 14, y - 14); ctx.stroke();
        }
        ctx.drawImage(hail, x - size, y - size, size * 2, size * 2);
      }
      ctx.globalAlpha = 1;
    }

    drawSand(ctx) {
      const list = this.ensureParticles('sand'), active = Math.round(list.length * this.level), dust = getSprites().dust;
      this.gradeScene(ctx, [236, 204, 152], 1);
      // bụi dày ở phía xa (trên sân), mỏng dần về gần
      const haze = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      haze.addColorStop(0, `rgba(214,174,112,${0.42 * this.level})`); haze.addColorStop(1, `rgba(214,174,112,${0.12 * this.level})`);
      ctx.fillStyle = haze; ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
      for (const cloud of list.clouds) {
        const width = 320 * cloud.scale, height = 150 * cloud.scale * (0.9 + 0.1 * Math.sin(this.time * 1.3 + cloud.phase));
        ctx.globalAlpha = cloud.alpha * this.level;
        ctx.drawImage(dust, cloud.x - width / 2, cloud.y - height / 2, width, height);
      }
      ctx.globalAlpha = 1;
      for (const light of [true, false]) {
        ctx.strokeStyle = light ? `rgba(248,226,178,${0.75 * this.level})` : `rgba(158,118,70,${0.6 * this.level})`;
        ctx.lineWidth = light ? 1.3 : 1;
        ctx.beginPath();
        for (let i = 0; i < active; i++) {
          const grain = list[i];
          if (grain.light !== light) continue;
          const drift = Math.cos(this.time * 5 + grain.phase) * grain.sway * 0.04;
          ctx.moveTo(grain.x, grain.y); ctx.lineTo(grain.x - grain.length, grain.y - drift * grain.length);
        }
        ctx.stroke();
      }
    }

    drawSun(ctx) {
      const level = this.level, time = this.time;
      // ánh nắng ấm và gắt hơn
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = `rgba(255,200,130,${0.55 * level})`;
      ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
      ctx.globalCompositeOperation = 'lighter';
      // quầng sáng từ phía mặt trời (góc trên bên trái)
      const sunX = -120, sunY = -160;
      const bloom = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, ARENA_W * 0.9);
      bloom.addColorStop(0, `rgba(255,232,170,${0.42 * level})`); bloom.addColorStop(0.45, `rgba(255,214,140,${0.12 * level})`); bloom.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = bloom; ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
      // dải sáng chiếu chéo, rộng hẹp và đậm nhạt chậm rãi như nắng xuyên qua tán lá
      for (let i = 0; i < SUN_RAYS; i++) {
        const angle = 0.62 + i * 0.075 + Math.sin(time * 0.23 + i * 1.7) * 0.012;
        const spread = 0.018 + 0.01 * Math.sin(time * 0.4 + i * 2.3);
        const alpha = (0.055 + 0.03 * Math.sin(time * 0.5 + i * 1.1)) * level;
        const length = ARENA_W * 1.6;
        const ray = ctx.createLinearGradient(sunX, sunY, sunX + Math.cos(angle) * length, sunY + Math.sin(angle) * length);
        ray.addColorStop(0, `rgba(255,236,190,${alpha})`); ray.addColorStop(0.55, `rgba(255,226,170,${alpha * 0.55})`); ray.addColorStop(1, 'rgba(255,226,170,0)');
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(sunX + Math.cos(angle - spread) * length, sunY + Math.sin(angle - spread) * length);
        ctx.lineTo(sunX + Math.cos(angle + spread) * length, sunY + Math.sin(angle + spread) * length);
        ctx.closePath(); ctx.fill();
      }
      // bụi lấp lánh trong nắng
      for (const mote of this.ensureParticles('sun')) {
        const twinkle = 0.5 + 0.5 * Math.sin(time * 2.4 + mote.phase);
        ctx.fillStyle = `rgba(255,240,200,${0.55 * twinkle * level})`;
        ctx.beginPath(); ctx.arc(mote.x, mote.y, mote.size, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Bình minh / hoàng hôn: ánh cam chiếu ngang từ phía mặt trời. Đêm: cả sân tối xanh, quanh Pokémon và đạn còn sáng.
    drawTimeOfDay(ctx, lights) {
      const { dark, warm, phase } = this.tod;
      ctx.save();
      if (warm > 0.01) {
        const glow = Math.min(1, warm / WARM_PEAK);
        // nắng chiều xuyên qua nhiều lớp khí: cả sân ngả cam, xanh lá trầm xuống (multiply rõ hơn soft-light trên nền cỏ)
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = multiplyColor(WARM_TINT, glow * WARM_STRENGTH);
        ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
        // buổi sáng mặt trời ở bên trái sân, buổi chiều ở bên phải: phía mặt trời rực cam, phía kia chìm trong bóng tím lạnh
        const fromLeft = phase < 0.5, sunX = fromLeft ? -EDGE : ARENA_W + EDGE, farX = fromLeft ? ARENA_W + EDGE : -EDGE;
        const shade = ctx.createLinearGradient(sunX, 0, farX, 0);
        shade.addColorStop(0.35, '#ffffff'); shade.addColorStop(1, multiplyColor(SHADE_TINT, glow));
        ctx.fillStyle = shade; ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
        const sideLight = ctx.createLinearGradient(sunX, 0, (sunX + farX) / 2, 0);
        sideLight.addColorStop(0, `rgba(255,150,60,${SUN_SIDE_GLOW * glow})`); sideLight.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = sideLight; ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
      }
      if (dark > 0.01) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = multiplyColor([118, 134, 196], dark * NIGHT_TINT);
        ctx.fillRect(-EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(this.buildNightMask(Math.min(0.75, dark * NIGHT_DARKNESS), lights), -EDGE, -EDGE, ARENA_W + EDGE * 2, ARENA_H + EDGE * 2);
      }
      ctx.restore();
    }

    buildNightMask(darkness, lights) {
      const width = Math.ceil((ARENA_W + EDGE * 2) * MASK_SCALE), height = Math.ceil((ARENA_H + EDGE * 2) * MASK_SCALE);
      if (!this.mask) this.mask = createCanvas(width, height);
      const g = this.mask.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, width, height);
      g.fillStyle = `rgba(6,10,30,${darkness})`;
      g.fillRect(0, 0, width, height);
      // khoét chỗ sáng: mép rất mềm để không thành vòng tròn cứng
      g.globalCompositeOperation = 'destination-out';
      g.setTransform(MASK_SCALE, 0, 0, MASK_SCALE, EDGE * MASK_SCALE, EDGE * MASK_SCALE);
      for (const light of lights) {
        const glow = g.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.r);
        glow.addColorStop(0, 'rgba(0,0,0,0.8)'); glow.addColorStop(0.5, 'rgba(0,0,0,0.4)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(light.x, light.y, light.r, 0, TAU); g.fill();
      }
      return this.mask;
    }
  }

  PG.BattleAtmosphere = BattleAtmosphere;
})();
