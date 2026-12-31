// Walk-in building interiors (Poké Center, Poké Mart, Pokémon League lobby, town houses). The player walks around and uses
// stations: the nurse counter heals, the PC manages storage, the Pokédex terminal shows progress, the groomer trims Furfrou.
// Vẽ bằng bộ gạch Gen 4 (indoor-tiles.js); ảnh chưa nạp xong thì chỉ tô sàn và tường màu phẳng.
// Người dân đang ở trong toà nhà (townsfolk.js: ở nhà, đi mua sắm, ghé Trung tâm) đi lại trong phòng, ra vào bằng cửa.
import {
  COUNTER_HEIGHT, INDOOR_ATLAS, INDOOR_SCALE,
  drawIndoorCounter, drawIndoorRect, fillIndoorPattern, isIndoorSheetReady,
} from './indoor-tiles.js';
import { NPC_SCALE, createNpcPortrait, drawLyingNpc, drawNpc, findNpcWalkFrame } from './npc-sprites.js';
import { findFacing } from './townsfolk.js';
import { findTilePath } from './townsfolk-schedule.js';
import { followers } from './follower.js';
import { drawBallSprite } from '../../rendering/ball-sprite.js';
import { findTutor } from '../moves/tutors.js';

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
  // tâm 6 khay của máy hồi máu (px trong khung ảnh healMachine), 2 cột x 3 hàng, xếp từ trái sang phải, trên xuống dưới
  const HEAL_BALL_SLOTS = [[21.5, 27.5], [33.5, 27.5], [21.5, 35.5], [33.5, 35.5], [21.5, 43.5], [33.5, 43.5]];
  const HEAL_BALL_SIZE = 7;             // px phòng: quả bóng nhỏ vừa khay
  // Người dân trong phòng: đi từ ô này sang ô khác (lưới COLS x ROWS), ra vào ở ô cửa giữa tường dưới
  const DOOR_CELL = { x: 7, y: ROWS - 1 };
  const PERSON_WALK_SPEED = 60;         // px/giây trong phòng, thong thả như ngoài phố
  const PERSON_WALK_FRAMES_PER_SECOND = 6;
  const PERSON_IDLE_SECONDS = [3, 7];   // đứng một chỗ (bên bếp, cạnh kệ hàng...) rồi đi chỗ khác
  const PERSON_BODY_GAP = 26;           // px: người dân không bước sát người chơi hơn chừng này, người chơi cũng không đi xuyên qua
  const PERSON_GIVE_UP_SECONDS = 2.5;   // bị chắn đường lâu quá thì đi chỗ khác (trừ lúc ra cửa: chờ người chơi tránh)
  const PERSON_CROWD_COST = 8;          // giá bước qua ô có người đang đứng: tìm đường vòng nếu được
  const PERSON_FOOT_Y = 22;             // chân NPC dưới điểm giữa thân (drawNpc với NPC_SCALE), dùng để vẽ theo chiều sâu
  const TALK_PROMPT_LIFT = 0.3;         // mũi tên gợi ý vẽ trên đầu người dân như trên một chỗ dùng
  const PROMPT_ARROW_TIP = 1.15;        // ô: mũi tên gợi ý nhọn xuống ở trên chỗ dùng chừng này (draw)
  // px: người nằm thì mũi tên chỉ vào ngực (lệch về phía chân, ngay trên giữa người) cho khỏi lẫn với người nằm cạnh
  const SLEEPER_PROMPT_TOWARD_FEET = 11, SLEEPER_PROMPT_ABOVE = 4;
  // Nhân viên sau quầy: thỉnh thoảng nhìn quanh (hay nhìn ra khách nhất), quay sang người chơi đứng gần
  const STAFF_GLANCE_SECONDS = [3, 7];
  const STAFF_GLANCES = ['down', 'down', 'left', 'right'];
  const STAFF_NOTICE_TILES = 3.5;
  // người dạy chiêu trong Trung tâm Pokémon: chỗ đứng (ô phòng), chỗ người chơi đứng nói chuyện ngay dưới, chân chặn đường như đồ đạc
  const TUTOR_SPOT = [1.5, 3.3];
  const TUTOR_NPC = 'gentleman';
  const TUTOR_TALK_GAP = 1.1;
  const TUTOR_FOOT_WIDTH = 0.7;
  const TUTOR_FOOT_TOP = 0.2;
  const TUTOR_FOOT_HEIGHT = 0.45;
  // Chỗ nằm ngủ trên đồ đạc, tính theo ô từ góc trên-trái món đó: giữa người nằm, đầu quay về đâu (gối), và phần ảnh chăn
  // (cột ảnh từ..tới trong khung atlas) vẽ đè lên người. Giường đôi nằm hai người; giường xanh gối bên phải, giường nâu bên trái.
  const SLEEP_PLACES = {
    bedBlue: { head: 'right', blanket: [0, 68], spots: [[2.3, 0.95], [2.3, 1.75]] },
    bedBrown: { head: 'left', blanket: [28, 96], spots: [[0.7, 0.95], [0.7, 1.75]] },
    sofaBlueLong: { head: 'left', spots: [[0.8, 1.12]] },
    benchRed: { head: 'left', spots: [[0.75, 0.38]] },
  };
  const SLEEPING_BAG = { w: 48, h: 26, headShare: 0.4 };   // px; phần đầu túi để hở cho thấy mặt người ngủ
  const SLEEPING_BAG_COLORS = [['#3f8f4f', '#5fb06c'], ['#c8642e', '#e38a4f'], ['#4a6fc0', '#6d90db'], ['#8a4fb0', '#a874cc']];
  const LYING_HALF_LENGTH = 22;   // px: nửa chiều dài người nằm (khung 26 px x NPC_SCALE), để đặt chữ Zzz trên đầu
  const SNORE_RISE = 22;          // px chữ z bay lên trước khi tan
  const randomBetween = ([min, max]) => min + Math.random() * (max - min);
  const pickAny = (items) => items[Math.floor(Math.random() * items.length)];
  const isStanding = (roomPerson) => !roomPerson.path.length || roomPerson.wait > 0 || roomPerson.isTalking;
  // mỗi nhà một kiểu: sàn, thảm, giường
  const HOUSE_FLOORS = ['floorPlanks', 'floorParquet', 'floorWood'];
  const HOUSE_RUGS = ['rugPink', 'rugBlue', 'rugGreen', 'rugBrown'];
  const HOUSE_BEDS = ['bedBlue', 'bedBrown'];

  // Mọi toạ độ tính theo ô phòng. solid: vùng không đi qua được. counters: quầy đỏ [x, y, rộng] (cao COUNTER_DEPTH ô).
  // staff: người sau quầy [x, y, NPC] (npc-sprites.js). floorDecor: thảm và hoa văn nằm dưới mọi thứ [tên, x, y].
  // wallDecor: treo trên tường. furniture: đồ đạc đứng trên sàn [tên, x, y] (góc trên-trái), vẽ theo chiều sâu.
  // behindCounter: đồ đứng trên sàn sau quầy (máy hồi máu), vẽ trước quầy nên quầy che phần chân.
  // onCounter: đồ đặt trên mặt quầy, vẽ ngay sau quầy. stations: chỗ dùng được.
  // sleepingBags: chỗ trải túi ngủ [x, y] (giữa người nằm) cho khách ở trọ, ngoài chỗ nằm trên đồ đạc (SLEEP_PLACES).
  const LAYOUTS = {
    // Bố cục như Trung tâm Pokémon của game gốc: quầy giữa phòng thẳng hốc tường của y tá và cửa ra, máy hồi máu đứng sau quầy
    // bên trái y tá; bà trông nhà trẻ và thợ tỉa lông đứng hai đầu quầy; máy PC và máy Pokédex sát tường bên phải quầy,
    // giá tạp chí bên trái; hai bên sảnh là chỗ ngồi đối xứng nhau qua tấm thảm Poké Ball.
    center: {
      title: PG.t('Poké Center'),
      floorTiles: 'floorCenter', wallTiles: 'wallCenter',
      floor: ['#f4ead8', '#efe3cc'], wall: '#f6e9c0', trim: '#e2524a',
      solid: [],
      counters: [[2.5, 2.6, 10]],
      staff: [[7.5, 2.3, 'nurseJoy'], [3.3, 2.3, 'grandma'], [11.1, 2.3, 'lady']],
      floorDecor: [['alcove', 6, 0], ['pokeballFloor', 6, 5], ['doormat', 6.6, 9.2]],
      wallDecor: [],
      behindCounter: [['healMachine', 4.15, 0.55]],
      onCounter: [['register', 9.2, 2.35], ['flowers', 10.05, 2.75]],
      furniture: [
        ['magazineRack', 0.55, 1.55], ['pcTerminal', 12.55, 1.45], ['globeTerminal', 13.5, 1.3],
        ['sofaSideL', 0.6, 5], ['glassTable', 1.65, 5.9], ['sofaSideR', 3.7, 5],
        ['benchRed', 10.9, 5.4], ['stoolBlue', 11.3, 7.1], ['stoolYellow', 12.45, 7.1],
        ['treeTall', 4.6, 7.5], ['treeTall', 9.6, 7.5],
      ],
      stations: [
        { id: 'heal', x: 7.5, y: 5, label: PG.t('Heal your Pokémon'), icon: '✚' },
        { id: 'pc', x: 13.05, y: 3.5, label: PG.t('Use the PC (storage)'), icon: '🖥' },
        { id: 'dex', x: 14, y: 3.5, label: PG.t('Check the Pokédex'), icon: '📖' },
        // nhà trẻ: gửi hai Pokémon để chúng đẻ trứng (ui/egg-ui.js)
        { id: 'daycare', x: 3.3, y: 5, label: PG.t('Day Care (leave Pokémon, get Eggs)'), icon: '🥚' },
        // thợ tỉa lông Furfrou (ui/groomer-ui.js)
        { id: 'groom', x: 11.1, y: 5, label: PG.t('Furfrou grooming'), icon: '✂' },
      ],
      // huấn luyện viên ở trọ (Thị trấn Liên đoàn, townsfolk.js) ngủ trên ghế băng và trong túi ngủ ở góc sảnh
      sleepingBags: [[1.9, 8.4], [3.4, 8.4], [12.5, 8.5]],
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
      staff: [[7.5, 2.3, 'valet'], [3.1, 2.3, 'nurseJoy'], [12.8, 2.3, 'shopClerk']],
      floorDecor: [['emblemLeague', 5.5, 5.2], ['doormat', 6.6, 9.2]],
      wallDecor: [],
      behindCounter: [['healMachine', 0.65, 0.55]],
      onCounter: [['register', 13.4, 2.35]],
      furniture: [['ropeRed', 2.6, 6.2], ['ropeRed', 9.6, 6.2], ['treeTall', 0.5, 6.9], ['treeTall', 13.5, 6.9]],
      stations: [
        { id: 'league', x: 7.5, y: 5, label: PG.t('League reception'), icon: '🏆' },
        { id: 'heal', x: 3.1, y: 5, label: PG.t('Heal your Pokémon'), icon: '✚' },
        { id: 'shop', x: 12.8, y: 5, label: PG.t('Shop (Poké Balls & items)'), icon: '🛒' },
      ],
    },
    // Nhà dân: bếp, tủ lạnh, TV, kệ sách, giường; ban đêm người nhà ngủ trên giường đôi và sofa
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
    // door: ô cửa ngoài trời ({ x, y }) của toà nhà, chọn kiểu nhà dân (World.houseVariant) và người dân đang ở trong; null khi không vào
    // từ cửa (về lại sảnh Liên đoàn sau giải đấu)
    constructor(kind, game, door = null) {
      this.kind = kind;
      this.L = LAYOUTS[kind];
      this.stations = this.L.stations.slice();
      this.floorTiles = this.L.floorTiles;
      this.floorDecor = this.L.floorDecor;
      this.furniture = this.L.furniture;
      if (kind === 'league') this.L = { ...this.L, title: PG.region().leagueName };
      if (kind === 'house') {
        const variant = door ? game.world.houseVariant(door.x, door.y) : 0;
        this.floorTiles = HOUSE_FLOORS[variant % HOUSE_FLOORS.length];
        this.floorDecor = [...this.L.floorDecor, [HOUSE_RUGS[variant % HOUSE_RUGS.length], 6, 3.6]];
        this.furniture = [...this.L.furniture, [HOUSE_BEDS[variant % HOUSE_BEDS.length], 11.5, 2.1]];
      }
      this.building = door ? game.world.buildings.find(b => b.doorX === door.x && b.doorY === door.y) || null : null;
      this.townsfolk = this.building ? game.world.townsfolk : null;
      // Region portal at the Poké Center: Kanto → Johto once you are Kanto Champion, Johto → Kanto always.
      if (kind === 'center' && game && (PG.currentRegion === 2 || (game.state.champions && game.state.champions[1]))) {
        const to = PG.currentRegion === 1 ? 2 : 1;
        this.stations.push({ id: 'portal', to, x: 10, y: 6.2, icon: '🌀', label: PG.t('Portal to {region} ({town})', { region: PG.REGIONS[to].name, town: PG.REGIONS[to].home }) });
      }
      // người dạy chiêu của thị trấn (data/pokemon/move-tutors.js, ui/moves-ui.js) đứng ở góc sảnh bên trái, dưới giá tạp chí
      const town = kind === 'center' && this.building ? game.world.townAt(this.building.doorX, this.building.doorY) : null;
      this.tutor = town ? findTutor(PG.region(), PG.MOVE_TUTORS, town.name) : null;
      const [tutorX, tutorY] = TUTOR_SPOT;
      if (this.tutor) this.stations.push({ id: 'tutor', x: tutorX, y: tutorY + TUTOR_TALK_GAP, label: PG.t('Move Tutor (learn a move)'), icon: '📜' });
      // đồ đạc chặn đường bằng phần dưới khung (quầy Mart có vùng chặn riêng); quầy chặn cả mặt trước
      this.solids = [
        ...this.L.solid,
        ...(this.tutor ? [[tutorX - TUTOR_FOOT_WIDTH / 2, tutorY + TUTOR_FOOT_TOP, TUTOR_FOOT_WIDTH, TUTOR_FOOT_HEIGHT]] : []),
        ...this.L.counters.map(([x, y, width]) => [x, y + 0.2, width, COUNTER_DEPTH - 0.4]),
        ...this.furniture.filter(([name]) => name !== 'martCounter').map(([name, x, y]) => {
          const [, , w, h] = INDOOR_ATLAS[name], tilesW = w / ATLAS_TILE, tilesH = h / ATLAS_TILE;
          return [x, y + tilesH * (1 - FURNITURE_SOLID_SHARE), tilesW, tilesH * FURNITURE_SOLID_SHARE];
        }),
      ];
      // ô người dân đi qua được: giữa ô không vướng tường hay đồ đạc, và không ở sau quầy (chỗ của y tá, người bán hàng)
      const counterFronts = [...this.L.counters, ...this.L.solid];
      const isBehindCounter = (x, y) => counterFronts.some(([rx, ry, rw]) => x + 0.5 > rx && x + 0.5 < rx + rw && y + 0.5 < ry);
      this.isOpenCell = (x, y) => x >= 0 && x < COLS && y >= WALL_BOTTOM && y < ROWS
        && !this.solidAt((x + 0.5) * TS, (y + 0.5) * TS) && !isBehindCounter(x, y);
      // ô đứng chơi: thêm điều kiện không khuất sau phần trên của đồ đạc hay quầy (giường, kệ cao che mất người); hàng cửa chỉ để ra vào
      const coverRects = [
        ...this.L.counters.map(([x, y, width]) => [x, y, width, COUNTER_DEPTH]),
        ...this.furniture.map(([name, x, y]) => {
          const [, , w, h] = INDOOR_ATLAS[name];
          return [x, y, w / ATLAS_TILE, h / ATLAS_TILE];
        }),
      ];
      const isCovered = (x, y) => coverRects.some(([rx, ry, rw, rh]) => x + 0.5 > rx && x + 0.5 < rx + rw && y + 0.5 > ry && y + 0.5 < ry + rh);
      this.standCells = [];
      for (let y = WALL_BOTTOM; y < DOOR_CELL.y; y++) for (let x = 0; x < COLS; x++) {
        if (this.isOpenCell(x, y) && !isCovered(x, y)) this.standCells.push({ x, y });
      }
      this.sleepSpots = this.findSleepSpots();
      // người đã ở sẵn trong phòng lúc bước vào thì đứng đâu đó trong phòng, tới giờ ngủ thì đang nằm ngủ; người vào sau đi vào từ cửa
      this.roomPeople = new Map();
      for (const person of this.townsfolk ? this.townsfolk.findPeopleInside(this.building) : []) {
        const roomPerson = this.createRoomPerson(this.pickStandCell());
        this.roomPeople.set(person, roomPerson);
        if (this.isBedtimeFor(person)) {
          roomPerson.sleepSpot = this.pickSleepSpot();
          if (roomPerson.sleepSpot) this.fallAsleep(roomPerson);
        }
      }
      this.staff = [...this.L.staff, ...(this.tutor ? [[tutorX, tutorY, TUTOR_NPC]] : [])]
        .map(([x, y, npc]) => ({ x, y, npc, dir: 'down', timer: randomBetween(STAFF_GLANCE_SECONDS) }));
      // giữa máy hồi máu: y tá quay sang máy trong lúc hồi máu
      const healMachine = (this.L.behindCounter || []).find(([name]) => name === 'healMachine');
      this.healMachineX = healMachine ? healMachine[1] + INDOOR_ATLAS.healMachine[2] / ATLAS_TILE / 2 : null;
      this.p = { x: 7.5 * TS, y: 8.6 * TS, dir: 'up', walk: 0, moving: false };
      this.time = 0;
      this.near = null;
      this.healT = 0;          // healing machine animation
      this.cooldown = 0.3;     // ignore input for a moment after entering
      this.hudInsetTop = 0;    // đáy thanh HUD trên cùng (ui.js đo), phòng vẽ bên dưới để không bị che
      // cho Pokémon đi theo (follower.js): vẽ to như người chơi cho vừa ô phòng, bóng rơi chỗ trống, né người dân đang thức
      this.drawProxy = {
        player: this.p, tile: () => -1, drawTallGrass() {}, spriteScale: INDOOR_SCALE,
        collides: (x, y) => this.solidAt(x, y),
        toScreen: (x, y, lift = 0) => ({ x, y: y - lift * INDOOR_SCALE, s: INDOOR_SCALE }),
        findBodies: () => [...this.roomPeople.values()].filter(roomPerson => !roomPerson.isAsleep),
      };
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
        if (!this.solidAt(nx, p.y) && !this.isPersonInWay(nx, p.y)) p.x = nx;
        if (!this.solidAt(p.x, ny) && !this.isPersonInWay(p.x, ny)) p.y = ny;
        p.walk += dt * 12;
        if (Math.abs(a.x) > Math.abs(a.y)) p.dir = a.x > 0 ? 'right' : 'left';
        else p.dir = a.y > 0 ? 'down' : 'up';
      }
      // leaving through the door
      if (p.y > H - TS * 0.35) { game.enterWorld(); return; }
      this.updatePeople(dt);
      this.updateStaff(dt);
      followers.update(dt, this.drawProxy, game);   // Pokémon đi theo người chơi vào nhà

      // chỗ dùng hoặc người dân gần nhất trong tầm với (máy PC và máy Pokédex đứng sát nhau)
      this.near = null;
      let nearest = REACH;
      for (const s of this.stations) {
        const distance = Math.hypot(s.x * TS - p.x, s.y * TS - p.y);
        if (distance < nearest) { nearest = distance; this.near = s; }
      }
      for (const [person, roomPerson] of this.roomPeople) {
        const distance = roomPerson.isAsleep ? this.findSleeperDistance(roomPerson) : Math.hypot(roomPerson.x - p.x, roomPerson.y - p.y);
        // hai người cùng giường cách người chơi bằng nhau: tới lượt người lâu chưa được hỏi chuyện, nên nói được cả với người nằm phía trong
        const isTurn = distance === nearest && this.near && this.near.roomPerson && roomPerson.lastTalkAt < this.near.roomPerson.lastTalkAt;
        if (distance >= nearest && !isTurn) continue;
        nearest = distance;
        this.near = { id: 'talk', person, roomPerson, ...this.findTalkPromptSpot(roomPerson), icon: 'talk', label: PG.t('Talk') };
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
          PG.Audio.sfx('partyHeal');
          setTimeout(() => UI.toast(PG.t('Your Pokémon are fully healed! We hope to see you again!')), 1500);
          break;
        case 'pc': game.openPC(); break;
        case 'dex': UI.openDex(game); break;
        case 'daycare': UI.openDaycare(game); break;
        case 'groom': UI.openGroomer(game); break;
        case 'tutor': UI.openTutor(game, this.tutor); break;
        case 'shop': game.openMart(); break;
        case 'league': game.openLeague(); break;
        case 'talk': {
          // người dân dừng lại, quay sang nhìn người chơi trong lúc nói; người đang ngủ thì vẫn nằm, nói mớ
          const { person, roomPerson } = st;
          if (!roomPerson.isAsleep) roomPerson.dir = findFacing(this.p.x - roomPerson.x, this.p.y - roomPerson.y);
          roomPerson.isTalking = true;
          roomPerson.lastTalkAt = this.time;
          this.cooldown = 0.6;
          PG.UI.setInteriorPrompt(null);   // nút Nói chuyện không nằm chồng trên hộp thoại
          const lines = this.townsfolk.findLines(person, this.building, roomPerson.isAsleep);
          PG.Dialogue.say(lines, person.name, createNpcPortrait(person.npc)).then(() => { roomPerson.isTalking = false; this.cooldown = 0.3; });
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

    // Thua hết đội (bootstrap.js endBattle): người chơi được đưa tới trước quầy y tá và y tá hồi máu cho cả đội như game gốc
    healAfterWhiteout(game) {
      const station = this.stations.find(s => s.id === 'heal');
      Object.assign(this.p, { x: station.x * TS, y: station.y * TS, dir: 'up' });
      this.use(station, game);
    }

    // ---------- người dân trong phòng ----------

    // roomPerson: chỗ đứng (px, giữa thân như người chơi), hướng nhìn, các ô sắp bước, thời gian còn đứng yên
    createRoomPerson(cell) {
      return {
        x: (cell.x + 0.5) * TS, y: (cell.y + 0.5) * TS, dir: 'down', path: [], walk: 0, wait: 0,
        timer: randomBetween(PERSON_IDLE_SECONDS), isLeaving: false, isTalking: false, lastTalkAt: 0, sleepSpot: null, isAsleep: false,
      };
    }

    // Ai vừa vào toà nhà thì hiện ở cửa rồi đi vào; ai hết việc (townsfolk.js đặt wantsOut) thì đi ra cửa rồi mới ra phố
    updatePeople(dt) {
      if (!this.townsfolk) return;
      for (const person of this.townsfolk.findPeopleInside(this.building)) {
        if (this.roomPeople.has(person)) continue;
        const roomPerson = this.createRoomPerson(DOOR_CELL);
        this.roomPeople.set(person, roomPerson);
        this.walkRoomPerson(roomPerson, this.pickStandCell());
      }
      for (const [person, roomPerson] of this.roomPeople) {
        if (person.inside !== this.building) {
          this.roomPeople.delete(person);
          continue;
        }
        if (roomPerson.isTalking) continue;
        const isBedtime = this.isBedtimeFor(person);
        if (roomPerson.isAsleep) {
          if (!isBedtime) this.wakeUp(roomPerson);
          continue;
        }
        if (person.wantsOut && !roomPerson.isLeaving) {
          roomPerson.isLeaving = true;
          this.walkRoomPerson(roomPerson, DOOR_CELL);
        }
        // tới giờ ngủ thì đi tới bên giường (sofa, túi ngủ) còn trống; hết chỗ thì thức đi lại trong phòng
        if (isBedtime && !roomPerson.sleepSpot && !roomPerson.isLeaving) {
          roomPerson.sleepSpot = this.pickSleepSpot();
          if (roomPerson.sleepSpot) this.walkRoomPerson(roomPerson, roomPerson.sleepSpot.approach);
        }
        if (roomPerson.path.length) this.stepRoomPerson(roomPerson, dt);
        else if (roomPerson.isLeaving) {
          this.roomPeople.delete(person);
          this.townsfolk.leaveBuilding(person);
        } else if (roomPerson.sleepSpot) this.fallAsleep(roomPerson);
        else {
          roomPerson.timer -= dt;
          if (roomPerson.timer <= 0) this.walkRoomPerson(roomPerson, this.pickStandCell());
        }
      }
    }

    // Người nhà (khách trọ ở Trung tâm) đang ở chỗ mình ở và đã tới giờ ngủ
    isBedtimeFor(person) {
      return person.inside === person.home && this.townsfolk.isSleepTime(person);
    }

    // Chỗ nằm ngủ trong phòng: trên giường, sofa, ghế băng (SLEEP_PLACES) và túi ngủ trải sàn (sleepingBags). x, y: giữa người nằm
    // (ô phòng); approach: ô đứng gần nhất, đi tới đó rồi mới nằm lên; footY: vẽ ngay sau món đồ đó theo chiều sâu;
    // bounds: khung món đồ (px), đứng sát khung là với tới người nằm trên đó.
    findSleepSpots() {
      // theo thứ tự SLEEP_PLACES: ai đi ngủ trước thì được nằm giường
      const onFurniture = Object.entries(SLEEP_PLACES).flatMap(([name, place]) => this.furniture.filter(([itemName]) => itemName === name).flatMap(([, furnitureX, furnitureY]) => {
        const rect = INDOOR_ATLAS[name], footY = furnitureY * TS + rect[3] * INDOOR_SCALE + 1;
        const bounds = { left: furnitureX * TS, top: furnitureY * TS, right: furnitureX * TS + rect[2] * INDOOR_SCALE, bottom: footY - 1 };
        const blanket = place.blanket && {
          rect: [rect[0] + place.blanket[0], rect[1], place.blanket[1] - place.blanket[0], rect[3]],
          x: (furnitureX + place.blanket[0] / ATLAS_TILE) * TS, y: furnitureY * TS,
        };
        return place.spots.map(([x, y]) => ({ x: furnitureX + x, y: furnitureY + y, head: place.head, blanket, footY, bounds }));
      }));
      const bags = (this.L.sleepingBags || []).map(([x, y], i) => ({
        x, y, head: 'left', bagColors: SLEEPING_BAG_COLORS[i % SLEEPING_BAG_COLORS.length], footY: y * TS + SLEEPING_BAG.h / 2,
        bounds: { left: x * TS - SLEEPING_BAG.w / 2, top: y * TS - SLEEPING_BAG.h / 2, right: x * TS + SLEEPING_BAG.w / 2, bottom: y * TS + SLEEPING_BAG.h / 2 },
      }));
      const distanceTo = (spot, cell) => Math.hypot(cell.x + 0.5 - spot.x, cell.y + 0.5 - spot.y);
      return [...onFurniture, ...bags].map(spot => ({
        ...spot, approach: this.standCells.reduce((best, cell) => (distanceTo(spot, cell) < distanceTo(spot, best) ? cell : best)),
      }));
    }

    // Chỗ vẽ mũi tên gợi ý (theo ô như một chỗ dùng): trên đầu người đứng, trên ngực người nằm
    findTalkPromptSpot(roomPerson) {
      if (!roomPerson.isAsleep) return { x: roomPerson.x / TS, y: roomPerson.y / TS + TALK_PROMPT_LIFT };
      const headSign = roomPerson.sleepSpot.head === 'left' ? -1 : 1;
      return {
        x: (roomPerson.x - headSign * SLEEPER_PROMPT_TOWARD_FEET) / TS,
        y: (roomPerson.y - SLEEPER_PROMPT_ABOVE) / TS + PROMPT_ARROW_TIP,
      };
    }

    // Người chơi cách chỗ nằm (cả cái giường, sofa hay túi ngủ) bao xa: đứng sát giường là nói chuyện được với mọi người nằm trên đó
    findSleeperDistance(roomPerson) {
      const { left, top, right, bottom } = roomPerson.sleepSpot.bounds, p = this.p;
      return Math.hypot(Math.max(left - p.x, 0, p.x - right), Math.max(top - p.y, 0, p.y - bottom));
    }

    pickSleepSpot() {
      const taken = new Set([...this.roomPeople.values()].map(roomPerson => roomPerson.sleepSpot));
      return this.sleepSpots.find(spot => !taken.has(spot)) || null;
    }

    fallAsleep(roomPerson) {
      const spot = roomPerson.sleepSpot;
      Object.assign(roomPerson, { isAsleep: true, x: spot.x * TS, y: spot.y * TS, path: [], snorePhase: Math.random() });
    }

    // Sáng ra: dậy, đứng lên cạnh giường rồi đi lại như thường (hay ra cửa nếu tới giờ ra phố)
    wakeUp(roomPerson) {
      const cell = roomPerson.sleepSpot.approach;
      Object.assign(roomPerson, {
        isAsleep: false, sleepSpot: null, x: (cell.x + 0.5) * TS, y: (cell.y + 0.5) * TS, dir: 'down', timer: randomBetween(PERSON_IDLE_SECONDS),
      });
    }

    // Nhân viên: y tá nhìn máy lúc đang hồi máu, ai cũng quay sang người chơi đứng gần, còn lại thì thỉnh thoảng nhìn quanh
    updateStaff(dt) {
      for (const member of this.staff) {
        const dx = this.p.x - member.x * TS, dy = this.p.y - member.y * TS;
        if (member.npc === 'nurseJoy' && this.healT > 0 && this.healMachineX !== null) member.dir = this.healMachineX < member.x ? 'left' : 'right';
        else if (Math.hypot(dx, dy) < STAFF_NOTICE_TILES * TS) member.dir = findFacing(dx, dy);
        else {
          member.timer -= dt;
          if (member.timer > 0) continue;
          member.timer = randomBetween(STAFF_GLANCE_SECONDS);
          member.dir = pickAny(STAFF_GLANCES);
        }
      }
    }

    // Ô đứng còn trống: không trùng chỗ người khác đang đứng hay đang đi tới, để hai người không chồng lên nhau
    pickStandCell() {
      const taken = new Set();
      for (const roomPerson of this.roomPeople.values()) {
        const end = roomPerson.path[roomPerson.path.length - 1] || { x: Math.floor(roomPerson.x / TS), y: Math.floor(roomPerson.y / TS) };
        taken.add(`${end.x},${end.y}`);
      }
      const freeCells = this.standCells.filter(cell => !taken.has(`${cell.x},${cell.y}`));
      const cells = freeCells.length ? freeCells : this.standCells;
      return cells[Math.floor(Math.random() * cells.length)];
    }

    // Tìm đường tới ô goal, vòng qua chỗ người khác đang đứng; không có đường thì đứng thêm một lúc rồi chọn chỗ khác
    walkRoomPerson(roomPerson, goal) {
      const start = { x: Math.floor(roomPerson.x / TS), y: Math.floor(roomPerson.y / TS) };
      const standingCells = new Set();
      for (const other of this.roomPeople.values()) {
        if (other !== roomPerson && isStanding(other)) standingCells.add(`${Math.floor(other.x / TS)},${Math.floor(other.y / TS)}`);
      }
      const cellCost = (x, y) => {
        if (!this.isOpenCell(x, y)) return Infinity;
        return standingCells.has(`${x},${y}`) ? PERSON_CROWD_COST : 1;
      };
      roomPerson.path = findTilePath(cellCost, start, goal) || [];
      roomPerson.timer = randomBetween(PERSON_IDLE_SECONDS);
      roomPerson.wait = 0;
    }

    // Đi sang giữa ô kế tiếp; người chơi, Pokémon đi theo hoặc người đang đứng chắn đường thì đứng chờ (người ra cửa chỉ chờ người chơi và Pokémon,
    // đi lướt qua người khác, để người vào và người ra ở ô cửa hẹp không chờ nhau mãi)
    stepRoomPerson(roomPerson, dt) {
      const next = roomPerson.path[0];
      const dx = (next.x + 0.5) * TS - roomPerson.x, dy = (next.y + 0.5) * TS - roomPerson.y, distance = Math.hypot(dx, dy);
      const stepLength = Math.min(distance, PERSON_WALK_SPEED * dt);
      const ratio = distance > 0 ? stepLength / distance : 0;
      const nextX = roomPerson.x + dx * ratio, nextY = roomPerson.y + dy * ratio;
      if (distance > 0) roomPerson.dir = findFacing(dx, dy);
      const isBlocked = this.isTooCloseToPlayer(roomPerson, nextX, nextY)
        || followers.isInWay(this.drawProxy, roomPerson.x, roomPerson.y, nextX, nextY, PERSON_BODY_GAP)   // Pokémon đi theo người chơi
        || (!roomPerson.isLeaving && this.isTooCloseToStandingPerson(roomPerson, nextX, nextY));
      if (isBlocked) {
        roomPerson.wait += dt;
        // lùi về giữa ô đang đứng rồi chọn chỗ khác; đang ra cửa thì cứ chờ người chơi tránh
        if (roomPerson.wait > PERSON_GIVE_UP_SECONDS && !roomPerson.isLeaving) {
          roomPerson.path = [{ x: Math.floor(roomPerson.x / TS), y: Math.floor(roomPerson.y / TS) }];
          roomPerson.wait = 0;
        }
        return;
      }
      roomPerson.x = nextX;
      roomPerson.y = nextY;
      roomPerson.wait = 0;
      roomPerson.walk += dt * PERSON_WALK_FRAMES_PER_SECOND;
      if (stepLength >= distance) roomPerson.path.shift();
    }

    // Bước tới (x, y) có làm người đó sát người chơi hơn PERSON_BODY_GAP không (đã sát thì vẫn được bước ra xa)
    isTooCloseToPlayer(roomPerson, x, y) {
      const after = Math.hypot(x - this.p.x, y - this.p.y);
      return after < PERSON_BODY_GAP && after < Math.hypot(roomPerson.x - this.p.x, roomPerson.y - this.p.y);
    }

    isTooCloseToStandingPerson(roomPerson, x, y) {
      for (const other of this.roomPeople.values()) {
        if (other === roomPerson || !isStanding(other)) continue;
        const after = Math.hypot(x - other.x, y - other.y);
        if (after < PERSON_BODY_GAP && after < Math.hypot(roomPerson.x - other.x, roomPerson.y - other.y)) return true;
      }
      return false;
    }

    // Người chơi bước tới (x, y) có đâm vào người dân không
    isPersonInWay(x, y) {
      for (const roomPerson of this.roomPeople.values()) {
        const after = Math.hypot(x - roomPerson.x, y - roomPerson.y);
        if (after < PERSON_BODY_GAP && after < Math.hypot(this.p.x - roomPerson.x, this.p.y - roomPerson.y)) return true;
      }
      return false;
    }

    // ---------- drawing ----------
    draw(ctx, vw, vh, game) {
      // phòng nằm gọn giữa thanh HUD trên cùng và thanh đội hình
      const top = this.hudInsetTop ? this.hudInsetTop + HUD_GAP : 0;
      // chừa chỗ cho thanh đội hình: ở đáy, hoặc ở mép phải khi điện thoại xoay ngang
      const bottom = this.hudInsetBottom ? this.hudInsetBottom + HUD_GAP : 0, right = this.hudInsetRight ? this.hudInsetRight + HUD_GAP : 0;
      const scale = Math.min((vw - right) / W, (vh - top - bottom - 10) / H);
      const ox = (vw - right - W * scale) / 2, oy = top + (vh - top - bottom - H * scale) / 2;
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
      for (const { x, y, npc, dir } of this.staff) pieces.push({ footY: y * TS + 22, draw: () => drawNpc(ctx, npc, x * TS, y * TS, dir) });
      for (const [x, y, width] of L.counters) {
        pieces.push({ footY: (y + COUNTER_DEPTH) * TS, draw: () => this.drawCounter(ctx, x, y, width, tiled, game) });
      }
      if (tiled) {
        for (const [name, x, y] of this.furniture) {
          const rect = INDOOR_ATLAS[name];
          pieces.push({ footY: y * TS + rect[3] * INDOOR_SCALE, draw: () => drawIndoorRect(ctx, rect, x * TS, y * TS) });
        }
      }
      for (const [person, roomPerson] of this.roomPeople) {
        if (roomPerson.isAsleep) {
          pieces.push({ footY: roomPerson.sleepSpot.footY, draw: () => this.drawSleeper(ctx, person.npc, roomPerson, tiled) });
          continue;
        }
        const isStepping = roomPerson.path.length > 0 && roomPerson.wait === 0 && !roomPerson.isTalking;
        const frame = isStepping ? findNpcWalkFrame(person.npc, roomPerson.walk) : undefined;
        pieces.push({ footY: roomPerson.y + PERSON_FOOT_Y, draw: () => drawNpc(ctx, person.npc, roomPerson.x, roomPerson.y, roomPerson.dir, NPC_SCALE, frame) });
      }
      for (const member of followers.findVisible(this.drawProxy)) pieces.push({ footY: member.y + 12, draw: () => member.draw(ctx) });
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
      followers.drawEffects(ctx, this.drawProxy);   // bóng tung ra, tia thu về

      // station highlight
      if (this.near) {
        const s = this.near, bob = Math.sin(this.time * 5) * 3;
        ctx.fillStyle = '#ffcb05'; ctx.strokeStyle = '#5a4300'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(s.x * TS, (s.y - PROMPT_ARROW_TIP) * TS + bob); ctx.lineTo(s.x * TS - 8, (s.y - 1.45) * TS + bob); ctx.lineTo(s.x * TS + 8, (s.y - 1.45) * TS + bob); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // Người nằm ngủ: túi ngủ hoặc đồ đạc bên dưới, người nằm, chăn (hay nửa trên túi ngủ) đắp ngang người, chữ z bay lên trên đầu
    drawSleeper(ctx, npc, roomPerson, tiled) {
      const spot = roomPerson.sleepSpot, x = roomPerson.x, y = roomPerson.y, headSign = spot.head === 'left' ? -1 : 1;
      const bag = SLEEPING_BAG, bagLeft = x - bag.w / 2, bagTop = y - bag.h / 2;
      if (spot.bagColors) {
        ctx.fillStyle = spot.bagColors[0];
        roundRect(ctx, bagLeft, bagTop, bag.w, bag.h, 9); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
      }
      drawLyingNpc(ctx, npc, x, y, spot.head);
      if (spot.bagColors) {
        // nửa túi phía chân phủ lên người, chừa phần đầu
        const coverWidth = bag.w * (1 - bag.headShare), coverLeft = headSign < 0 ? bagLeft + bag.w - coverWidth : bagLeft;
        ctx.fillStyle = spot.bagColors[1];
        roundRect(ctx, coverLeft, bagTop, coverWidth, bag.h, 9); ctx.fill();
        ctx.strokeStyle = spot.bagColors[0]; ctx.lineWidth = 2; ctx.stroke();
      } else if (spot.blanket && tiled) drawIndoorRect(ctx, spot.blanket.rect, spot.blanket.x, spot.blanket.y);
      this.drawSnore(ctx, x + headSign * LYING_HALF_LENGTH * 0.6, y - bag.h / 2, roomPerson.snorePhase);
    }

    // Ba chữ z nối nhau bay lên rồi tan, mỗi người một nhịp
    drawSnore(ctx, x, y, phase) {
      ctx.save();
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(30,40,70,0.8)';
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i++) {
        const t = (this.time * 0.5 + phase + i / 3) % 1;
        ctx.globalAlpha = Math.min(1, (1 - t) * 1.5);
        const zx = x + Math.sin(t * Math.PI * 2) * 4 + t * 6, zy = y - t * SNORE_RISE;
        ctx.strokeText('z', zx, zy);
        ctx.fillText('z', zx, zy);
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

    // Quầy đỏ cùng những thứ đứng sau quầy (máy hồi máu) và đặt trên mặt quầy (máy tính tiền, lọ hoa, trứng nhà trẻ)
    drawCounter(ctx, x, y, width, tiled, game) {
      if (!tiled) {
        ctx.fillStyle = this.L.trim; roundRect(ctx, x * TS, (y + 0.3) * TS, width * TS, (COUNTER_DEPTH - 0.3) * TS, 8); ctx.fill();
        ctx.fillStyle = '#fff'; roundRect(ctx, x * TS, y * TS, width * TS, 0.4 * TS, 6); ctx.fill();
        return;
      }
      const isOnThisCounter = (itemX) => itemX >= x && itemX < x + width;
      for (const [name, itemX, itemY] of this.L.behindCounter || []) {
        if (!isOnThisCounter(itemX)) continue;
        drawIndoorRect(ctx, INDOOR_ATLAS[name], itemX * TS, itemY * TS);
        if (name === 'healMachine') this.drawHealBalls(ctx, itemX, itemY, game);
      }
      drawIndoorCounter(ctx, x * TS, y * TS, width * TS);
      for (const [name, itemX, itemY] of this.L.onCounter) {
        if (isOnThisCounter(itemX)) drawIndoorRect(ctx, INDOOR_ATLAS[name], itemX * TS, itemY * TS);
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

    // Lúc hồi máu: y tá đặt từng quả bóng của đội (đúng loại bóng đã bắt) vào khay máy, rồi cả khay nhấp nháy sáng tới khi xong
    drawHealBalls(ctx, machineX, machineY, game) {
      if (this.healT <= 0) return;
      const party = game.state.party;
      const shown = Math.min(party.length, HEAL_BALL_SLOTS.length, Math.floor((HEAL_SECONDS - this.healT) / HEAL_BALL_SECONDS) + 1);
      const isAllPlaced = shown === Math.min(party.length, HEAL_BALL_SLOTS.length);
      const isGlowing = isAllPlaced && Math.sin(this.time * 18) > 0;
      for (let i = 0; i < shown; i++) {
        const [slotX, slotY] = HEAL_BALL_SLOTS[i];
        const ballX = machineX * TS + slotX * INDOOR_SCALE, ballY = machineY * TS + slotY * INDOOR_SCALE;
        drawBallSprite(ctx, party[i].ball || 'poke_ball', ballX, ballY, HEAL_BALL_SIZE);
        if (!isGlowing) continue;
        ctx.fillStyle = 'rgba(255,249,196,0.75)';
        ctx.beginPath(); ctx.arc(ballX, ballY, HEAL_BALL_SIZE * 0.6, 0, Math.PI * 2); ctx.fill();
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
