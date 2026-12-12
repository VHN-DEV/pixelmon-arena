// Walk-in building interiors (Poké Center, Poké Mart, Pokémon League lobby, town houses). The player walks around and uses
// stations: the nurse counter heals, the PC manages storage, the Pokédex terminal shows progress.
// Vẽ bằng bộ gạch Gen 4 (indoor-tiles.js); ảnh chưa nạp xong thì chỉ tô sàn và tường màu phẳng.
import {
  COUNTER_HEIGHT, INDOOR_ATLAS, INDOOR_SCALE,
  drawIndoorCounter, drawIndoorRect, fillIndoorPattern, isIndoorSheetReady,
} from './indoor-tiles.js';
import { drawNpc } from './npc-sprites.js';

(function () {
  const TS = 40;                 // tile size inside buildings
  const COLS = 15, ROWS = 10;
  const W = COLS * TS, H = ROWS * TS;
  const R = 11;                  // player collision radius
  const REACH = 58;              // how close you must be to use a station
  const WALL_BOTTOM = 2;         // mặt tường sau cao 2 ô, sàn bắt đầu từ hàng 2
  const COUNTER_DEPTH = COUNTER_HEIGHT / TS;
  const FURNITURE_SOLID_SHARE = 0.6;   // chỉ phần dưới đồ đạc chặn đường, phần trên che người đứng sau
  const ATLAS_TILE = TS / INDOOR_SCALE; // một ô 32px trong ảnh gạch bằng một ô phòng
  const HUD_GAP = 6;             // khoảng hở giữa thanh HUD trên cùng và mép trên phòng
  const HEAL_SECONDS = 1.6;
  const HEAL_BALL_SECONDS = 0.18;      // mỗi quả Poké Ball đặt lên máy hồi máu cách nhau chừng này

  // Lời người dân trong nhà: mẹo về thế giới, mỗi nhà một câu cố định theo vị trí nhà
  const HOUSE_TIPS = [
    PG.t('Caves are pitch dark. A Fire- or Electric-type Pokémon in your party lights the way.'),
    PG.t('Rain brings Water-type Pokémon out, and snowfields are full of Ice types.'),
    PG.t('Some Pokémon only come out at night. Try the tall grass after dark!'),
    PG.t('Ghost-type Pokémon love the fog over the marshes.'),
    PG.t('The deeper you go into a cave, the stronger the wild Pokémon get.'),
    PG.t('Leave two Pokémon at the Day Care in the Poké Center. Sometimes they find an Egg!'),
    PG.t('Gym trainers guard the way to their leader. Beat them first!'),
    PG.t('My Pokémon likes this sofa more than its Poké Ball.'),
  ];
  // Người dân (npc-sprites.js): dân phố đủ mọi lứa tuổi
  const RESIDENTS = [
    'grandma', 'oldManCane', 'youngWoman', 'farmer', 'strawHatWoman', 'greyHairMan', 'vestMan', 'pinkHairGirl',
    'curlyGirl', 'blondBoy', 'capBoy', 'lady', 'gentleman', 'baker', 'schoolKid', 'sunHatGirl', 'bride', 'groom',
  ];
  // mỗi nhà một kiểu: sàn, thảm, giường
  const HOUSE_FLOORS = ['floorPlanks', 'floorParquet', 'floorWood'];
  const HOUSE_RUGS = ['rugPink', 'rugBlue', 'rugGreen', 'rugBrown'];
  const HOUSE_BEDS = ['bedBlue', 'bedBrown'];

  // Mọi toạ độ tính theo ô phòng. solid: vùng không đi qua được. counters: quầy đỏ [x, y, rộng] (cao COUNTER_DEPTH ô).
  // staff: người sau quầy [x, y, NPC] (npc-sprites.js). floorDecor: thảm và hoa văn nằm dưới mọi thứ [tên, x, y].
  // wallDecor: treo trên tường. furniture: đồ đạc đứng trên sàn [tên, x, y] (góc trên-trái), vẽ theo chiều sâu.
  // onCounter: đồ đặt trên mặt quầy, vẽ ngay sau quầy. stations: chỗ dùng được.
  const LAYOUTS = {
    center: {
      title: PG.t('Poké Center'),
      floorTiles: 'floorCenter', wallTiles: 'wallCenter',
      floor: ['#f4ead8', '#efe3cc'], wall: '#f6e9c0', trim: '#e2524a',
      solid: [],
      counters: [[1.5, 2.6, 10]],
      staff: [[7.5, 2.3, 'nurseJoy'], [3, 2.3, 'grandma']],
      floorDecor: [['alcove', 6, 0], ['pokeballFloor', 6, 5], ['doormat', 6.6, 9.2]],
      wallDecor: [],
      onCounter: [['healMachine', 4.8, 1.4], ['register', 9.3, 2.35], ['flowers', 10.4, 2.75]],
      furniture: [
        ['treeRound', 0.6, 0.9], ['pcTerminal', 12.1, 1.45], ['globeTerminal', 13.3, 1.3],
        ['sofaSideL', 0.6, 5], ['glassTable', 1.65, 5.9], ['sofaSideR', 3.7, 5],
        ['benchRed', 11.4, 5.4], ['stoolBlue', 11.8, 7.1], ['stoolYellow', 12.9, 7.1],
        ['treeTall', 5, 7.5], ['treeTall', 10, 7.5],
      ],
      stations: [
        { id: 'heal', x: 7.5, y: 5, label: PG.t('Heal your Pokémon'), icon: '✚' },
        { id: 'pc', x: 12.6, y: 3.5, label: PG.t('Use the PC (storage)'), icon: '🖥' },
        { id: 'dex', x: 13.8, y: 3.5, label: PG.t('Check the Pokédex'), icon: '📖' },
        // nhà trẻ: gửi hai Pokémon để chúng đẻ trứng (ui/egg-ui.js)
        { id: 'daycare', x: 3, y: 5, label: PG.t('Day Care (leave Pokémon, get Eggs)'), icon: '🥚' },
      ],
    },
    mart: {
      title: PG.t('Poké Mart'),
      floorTiles: 'floorTan', wallTiles: 'wallMart',
      floor: ['#f2dfb4', '#ead5a6'], wall: '#efe6cf', trim: '#3d7be0',
      solid: [[0.5, 2.6, 7, 1.4]],   // thân quầy Mart (phần trên khung ảnh là hai đầu quầy áp vào tường)
      counters: [],
      staff: [[3.5, 1.95, 'shopClerk']],
      floorDecor: [['doormat', 6.6, 9.2]],
      wallDecor: [],
      onCounter: [],
      furniture: [
        ['martCounter', 0.5, 1.6], ['vending', 8.1, 0.25], ['fridgeShop', 9.4, 0.3], ['fridgeShop', 11.5, 0.3],
        ['shelfShop', 7.3, 3.4], ['shelfShop2', 9.6, 3.4], ['shelfDark', 11.9, 3.5],
        ['shelfShop2', 7.3, 6.2], ['shelfShop', 9.6, 6.2], ['shelfDark', 11.9, 6.3],
        ['treeRound', 0.6, 7.6], ['treeRound', 13.5, 7.6],
      ],
      stations: [
        { id: 'shop', x: 3.5, y: 4.6, label: PG.t('Shop (Poké Balls & items)'), icon: '🛒' },
      ],
    },
    // Sảnh Liên đoàn: quầy lễ tân mở bảng giải đấu, hai bên là quầy hồi máu và quầy bán hàng
    league: {
      title: PG.t('Pokémon League'),
      floorTiles: 'floorSteel', wallTiles: 'wallTech',
      floor: ['#dfe6f0', '#d3dcea'], wall: '#4a4f5c', trim: '#d4a017',
      solid: [],
      counters: [[5, 2.6, 5], [0.5, 2.6, 3.4], [11.1, 2.6, 3.4]],
      staff: [[7.5, 2.3, 'valet'], [2.2, 2.3, 'nurseJoy'], [12.8, 2.3, 'shopClerk']],
      floorDecor: [['emblemLeague', 5.5, 5.2], ['doormat', 6.6, 9.2]],
      wallDecor: [],
      onCounter: [['healMachine', 0.9, 1.4], ['register', 13.4, 2.35]],
      furniture: [['ropeRed', 2.6, 6.2], ['ropeRed', 9.6, 6.2], ['treeTall', 0.5, 6.9], ['treeTall', 13.5, 6.9]],
      stations: [
        { id: 'league', x: 7.5, y: 5, label: PG.t('League reception'), icon: '🏆' },
        { id: 'heal', x: 2.2, y: 5, label: PG.t('Heal your Pokémon'), icon: '✚' },
        { id: 'shop', x: 12.8, y: 5, label: PG.t('Shop (Poké Balls & items)'), icon: '🛒' },
      ],
    },
    // Nhà dân: bếp, tủ lạnh, TV, kệ sách, giường; một người dân trong nhà kể một mẹo
    house: {
      title: PG.t('House'),
      floorTiles: 'floorPlanks', wallTiles: 'wallHouse',
      floor: ['#d8b98c', '#cfae80'], wall: '#e8d8b8', trim: '#8a5a32',
      solid: [],
      counters: [],
      staff: [],
      floorDecor: [['doormat', 6.6, 9.2]],
      wallDecor: [['window', 5.6, 0.45], ['paintingA', 11.9, 0.6]],
      onCounter: [],
      furniture: [
        ['kitchen', 0.6, 0.85], ['fridge', 4.6, 1.5], ['tvCabinet', 7.3, 0.9], ['bookshelf', 9.4, 0.8],
        ['tableWood', 1.6, 4.4], ['sofaBlueLong', 6.5, 4.6], ['dresser', 12.8, 5], ['treeTall', 0.6, 7.4], ['treeRound', 13.5, 7.6],
      ],
      stations: [],
    },
  };

  class Interior {
    // variant: số cố định theo từng nhà dân (vị trí cửa), chọn sàn, thảm, giường, người dân và câu mẹo
    constructor(kind, game, variant = 0) {
      this.kind = kind;
      this.L = LAYOUTS[kind];
      this.stations = this.L.stations.slice();
      this.floorTiles = this.L.floorTiles;
      this.floorDecor = this.L.floorDecor;
      this.furniture = this.L.furniture;
      this.residents = [];
      if (kind === 'league') this.L = { ...this.L, title: PG.region().leagueName };
      if (kind === 'house') {
        this.floorTiles = HOUSE_FLOORS[variant % HOUSE_FLOORS.length];
        this.floorDecor = [...this.L.floorDecor, [HOUSE_RUGS[variant % HOUSE_RUGS.length], 6, 3.6]];
        this.furniture = [...this.L.furniture, [HOUSE_BEDS[variant % HOUSE_BEDS.length], 11.5, 2.1]];
        const resident = { npc: RESIDENTS[variant % RESIDENTS.length], x: 4.9, y: 6.6, tip: HOUSE_TIPS[variant % HOUSE_TIPS.length] };
        this.residents.push(resident);
        this.stations.push({ id: 'talk', resident, x: resident.x, y: resident.y + 0.3, icon: '💬', label: PG.t('Talk') });
      }
      // Region portal at the Poké Center: Kanto → Johto once you are Kanto Champion, Johto → Kanto always.
      if (kind === 'center' && game && (PG.currentRegion === 2 || (game.state.champions && game.state.champions[1]))) {
        const to = PG.currentRegion === 1 ? 2 : 1;
        this.stations.push({ id: 'portal', to, x: 10.4, y: 6.3, icon: '🌀', label: PG.t('Portal to {region} ({town})', { region: PG.REGIONS[to].name, town: PG.REGIONS[to].home }) });
      }
      // đồ đạc chặn đường bằng phần dưới khung (quầy Mart có vùng chặn riêng); quầy chặn cả mặt trước; người dân chặn chỗ đứng
      this.solids = [
        ...this.L.solid,
        ...this.L.counters.map(([x, y, width]) => [x, y + 0.2, width, COUNTER_DEPTH - 0.4]),
        ...this.furniture.filter(([name]) => name !== 'martCounter').map(([name, x, y]) => {
          const [, , w, h] = INDOOR_ATLAS[name], tilesW = w / ATLAS_TILE, tilesH = h / ATLAS_TILE;
          return [x, y + tilesH * (1 - FURNITURE_SOLID_SHARE), tilesW, tilesH * FURNITURE_SOLID_SHARE];
        }),
        ...this.residents.map(r => [r.x - 0.35, r.y - 0.2, 0.7, 0.5]),
      ];
      this.p = { x: 7.5 * TS, y: 8.6 * TS, dir: 'up', walk: 0, moving: false };
      this.time = 0;
      this.near = null;
      this.healT = 0;          // healing machine animation
      this.cooldown = 0.3;     // ignore input for a moment after entering
      this.hudInsetTop = 0;    // đáy thanh HUD trên cùng (ui.js đo), phòng vẽ bên dưới để không bị che
      this.drawProxy = { player: this.p, tile: () => -1, drawTallGrass() {} };
    }

    solidAt(x, y) {
      if (x < TS * 0.5 + R || x > W - TS * 0.5 - R || y > H - TS * 0.5 - R || y < WALL_BOTTOM * TS + R * 0.6) {
        // side/bottom walls, except the doorway in the bottom wall
        const inDoor = x > 6.5 * TS && x < 8.5 * TS && y > H - TS;
        if (!inDoor) return true;
      }
      for (const [rx, ry, rw, rh] of this.solids) {
        if (x + R > rx * TS && x - R < (rx + rw) * TS && y + R * 0.6 > ry * TS && y - R * 0.6 < (ry + rh) * TS) return true;
      }
      return false;
    }

    update(dt, game) {
      this.time += dt;
      this.healT = Math.max(0, this.healT - dt);
      this.cooldown = Math.max(0, this.cooldown - dt);
      const I = PG.Input, p = this.p;
      const a = I.axis();
      p.moving = !!(a.x || a.y);
      if (p.moving) {
        const sp = 170;
        const nx = p.x + a.x * sp * dt, ny = p.y + a.y * sp * dt;
        if (!this.solidAt(nx, p.y)) p.x = nx;
        if (!this.solidAt(p.x, ny)) p.y = ny;
        p.walk += dt * 12;
        if (Math.abs(a.x) > Math.abs(a.y)) p.dir = a.x > 0 ? 'right' : 'left';
        else p.dir = a.y > 0 ? 'down' : 'up';
      }
      // leaving through the door
      if (p.y > H - TS * 0.35) { game.enterWorld(); return; }

      // chỗ dùng gần nhất trong tầm với (máy PC và máy Pokédex đứng sát nhau)
      this.near = null;
      let nearest = REACH;
      for (const s of this.stations) {
        const distance = Math.hypot(s.x * TS - p.x, s.y * TS - p.y);
        if (distance < nearest) { nearest = distance; this.near = s; }
      }
      PG.UI.setInteriorPrompt(this.near && this.healT <= 0 ? this.near : null);
      if (I.consume('interact') && this.near && this.cooldown <= 0) this.use(this.near, game);
    }

    use(st, game) {
      const UI = PG.UI;
      switch (st.id) {
        case 'heal':
          if (this.healT > 0) return;
          this.healT = HEAL_SECONDS;
          game.healParty();
          PG.Audio.sfx('heal');
          setTimeout(() => UI.toast(PG.t('Your Pokémon are fully healed! We hope to see you again!')), 1500);
          break;
        case 'pc': game.openPC(); break;
        case 'dex': UI.openDex(game); break;
        case 'daycare': UI.openDaycare(game); break;
        case 'shop': game.openMart(); break;
        case 'league': game.openLeague(); break;
        case 'talk': {
          // người dân quay sang nhìn người chơi trong lúc nói
          const resident = st.resident;
          resident.dir = Math.abs(this.p.x - resident.x * TS) > Math.abs(this.p.y - resident.y * TS)
            ? (this.p.x > resident.x * TS ? 'right' : 'left') : (this.p.y > resident.y * TS ? 'down' : 'up');
          this.cooldown = 0.6;
          PG.Dialogue.say([resident.tip]).then(() => { resident.dir = 'down'; this.cooldown = 0.3; });
          break;
        }
        case 'portal': {
          const R = PG.REGIONS[st.to], here = PG.region();
          const first = st.to === 2 && !(game.state.stash && game.state.stash[2]);
          const names = { town: R.home, region: R.name, home: here.name };
          PG.Dialogue.choose(
            first
              ? PG.t("A shimmering portal hums behind the counter. Travel to {town} in the {region} region? Your {home} Pokémon will stay behind here, and you'll pick a new partner in {region}.", names)
              : PG.t('A shimmering portal hums behind the counter. Travel to {town} in the {region} region? Your {home} Pokémon will stay in {home}; your {region} team is waiting for you.', names),
            [PG.t('Yes, go to {region}!', names), PG.t('Not now')], 'Nurse Joy',
          ).then(pick => { if (pick === 0) game.travel(st.to); });
          break;
        }
      }
    }

    // ---------- drawing ----------
    draw(ctx, vw, vh, game) {
      // phòng nằm gọn dưới thanh HUD trên cùng
      const top = this.hudInsetTop ? this.hudInsetTop + HUD_GAP : 0;
      const scale = Math.min(vw / W, (vh - top - 10) / H);
      const ox = (vw - W * scale) / 2, oy = top + (vh - top - H * scale) / 2;
      ctx.fillStyle = '#15171f';
      ctx.fillRect(0, 0, vw, vh);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.imageSmoothingEnabled = false;
      const L = this.L, tiled = isIndoorSheetReady();

      this.drawRoom(ctx, tiled);
      if (tiled) {
        for (const [name, x, y] of this.floorDecor) drawIndoorRect(ctx, INDOOR_ATLAS[name], x * TS, y * TS);
        for (const [name, x, y] of L.wallDecor) drawIndoorRect(ctx, INDOOR_ATLAS[name], x * TS, y * TS);
      } else {
        // chưa có ảnh: thảm lối ra tô màu để vẫn thấy cửa
        ctx.fillStyle = L.trim; ctx.fillRect(6.6 * TS, H - TS * 0.8, 1.8 * TS, TS * 0.8);
      }
      const portal = this.stations.find(s => s.id === 'portal');
      if (portal) this.drawPortal(ctx, portal.x * TS, portal.y * TS);

      // người, quầy, đồ đạc và người chơi vẽ theo chiều sâu: chân càng thấp càng vẽ sau
      const pieces = [];
      for (const [x, y, npc] of L.staff) pieces.push({ footY: y * TS + 22, draw: () => drawNpc(ctx, npc, x * TS, y * TS) });
      for (const [x, y, width] of L.counters) {
        pieces.push({ footY: (y + COUNTER_DEPTH) * TS, draw: () => this.drawCounter(ctx, x, y, width, tiled, game) });
      }
      if (tiled) {
        for (const [name, x, y] of this.furniture) {
          const rect = INDOOR_ATLAS[name];
          pieces.push({ footY: y * TS + rect[3] * INDOOR_SCALE, draw: () => drawIndoorRect(ctx, rect, x * TS, y * TS) });
        }
      }
      for (const r of this.residents) pieces.push({ footY: r.y * TS + 22, draw: () => drawNpc(ctx, r.npc, r.x * TS, r.y * TS, r.dir) });
      const p = this.p;
      pieces.push({
        footY: p.y + 12,
        draw: () => {
          ctx.save();
          ctx.translate(p.x, p.y); ctx.scale(1.25, 1.25); ctx.translate(-p.x, -p.y);
          game.world.drawPlayer.call(this.drawProxy, ctx, this.time);
          ctx.restore();
        },
      });
      pieces.sort((a, b) => a.footY - b.footY);
      for (const piece of pieces) piece.draw();

      // station highlight
      if (this.near) {
        const s = this.near, bob = Math.sin(this.time * 5) * 3;
        ctx.fillStyle = '#ffcb05'; ctx.strokeStyle = '#5a4300'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(s.x * TS, (s.y - 1.15) * TS + bob); ctx.lineTo(s.x * TS - 8, (s.y - 1.45) * TS + bob); ctx.lineTo(s.x * TS + 8, (s.y - 1.45) * TS + bob); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // Sàn, mặt tường sau (2 ô), tường hai bên và tường dưới chừa cửa
    drawRoom(ctx, tiled) {
      const L = this.L;
      if (tiled) {
        fillIndoorPattern(ctx, INDOOR_ATLAS[this.floorTiles], 0, WALL_BOTTOM * TS, W, H - WALL_BOTTOM * TS);
        fillIndoorPattern(ctx, INDOOR_ATLAS[L.wallTiles], 0, 0, W, WALL_BOTTOM * TS);
      } else {
        for (let y = WALL_BOTTOM; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          ctx.fillStyle = L.floor[(x + y) & 1];
          ctx.fillRect(x * TS, y * TS, TS, TS);
        }
        ctx.fillStyle = L.wall; ctx.fillRect(0, 0, W, WALL_BOTTOM * TS);
      }
      // side and bottom walls
      ctx.fillStyle = '#1c1e26';
      ctx.fillRect(0, WALL_BOTTOM * TS, TS * 0.5, H); ctx.fillRect(W - TS * 0.5, WALL_BOTTOM * TS, TS * 0.5, H);
      ctx.fillRect(0, H - TS * 0.5, 6.5 * TS, TS * 0.5); ctx.fillRect(8.5 * TS, H - TS * 0.5, W - 8.5 * TS, TS * 0.5);
    }

    // Quầy đỏ cùng những thứ đặt trên mặt quầy (máy hồi máu, máy tính tiền, lọ hoa, trứng nhà trẻ)
    drawCounter(ctx, x, y, width, tiled, game) {
      if (!tiled) {
        ctx.fillStyle = this.L.trim; roundRect(ctx, x * TS, (y + 0.3) * TS, width * TS, (COUNTER_DEPTH - 0.3) * TS, 8); ctx.fill();
        ctx.fillStyle = '#fff'; roundRect(ctx, x * TS, y * TS, width * TS, 0.4 * TS, 6); ctx.fill();
        return;
      }
      drawIndoorCounter(ctx, x * TS, y * TS, width * TS);
      for (const [name, itemX, itemY] of this.L.onCounter) {
        if (itemX < x || itemX >= x + width) continue;
        drawIndoorRect(ctx, INDOOR_ATLAS[name], itemX * TS, itemY * TS);
        if (name === 'healMachine') this.drawHealBalls(ctx, itemX, itemY, game);
      }
      if (this.kind === 'center' && PG.Eggs.isDaycareEggReady(game.state.daycare, Date.now())) this.drawEgg(ctx, 3.9 * TS, 3.25 * TS);
    }

    // A swirling region portal.
    drawPortal(ctx, x, y) {
      const t = this.time;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 26, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(x, y, 2, x, y, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, 'rgba(150,120,255,0.85)'); g.addColorStop(1, 'rgba(60,40,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 24, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = ['#b9a8ff', '#7fd3ff', '#ffffff'][i];
        ctx.beginPath(); ctx.ellipse(x, y, 20 - i * 5, 26 - i * 6, 0, t * (2 + i) + i, t * (2 + i) + i + 4); ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const a = t * 1.5 + i * 1.26, r = 24 + Math.sin(t * 3 + i) * 4;
        ctx.fillStyle = 'rgba(220,210,255,0.8)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 1.2, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Lúc hồi máu: từng quả Poké Ball của đội hiện lên khay máy (2 hàng x 3), nhấp nháy sáng cho tới khi xong
    drawHealBalls(ctx, machineX, machineY, game) {
      if (this.healT <= 0) return;
      const shown = Math.min(game.state.party.length, Math.floor((HEAL_SECONDS - this.healT) / HEAL_BALL_SECONDS) + 1);
      const glow = Math.sin(this.time * 18) > 0;
      for (let i = 0; i < shown; i++) {
        const bx = (machineX + 0.28 + (i % 3) * 0.22) * TS, by = (machineY + 1.2 + Math.floor(i / 3) * 0.22) * TS;
        ctx.fillStyle = glow ? '#fff9c4' : '#e33';
        ctx.beginPath(); ctx.arc(bx, by, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Quả trứng nhỏ màu kem chấm xanh như trứng trong game gốc
    drawEgg(ctx, x, y) {
      ctx.fillStyle = '#fdf6e3'; ctx.strokeStyle = '#8a7f62'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, y, 7, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7cb342';
      for (const [dx, dy, r] of [[-2, -3, 2.2], [3, 1, 1.8], [-1, 4, 1.5]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  }

  PG.Interior = Interior;
})();
