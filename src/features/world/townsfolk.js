// Người dân thị trấn sống theo giờ như dân làng Stardew Valley: sáng ra khỏi nhà, dạo phố, ghé Mart và Trung tâm Pokémon,
// chiều tối về nhà; có hôm ở nhà cả ngày, có hôm đi vắng (nhà bỏ trống). Chỉ thị trấn quanh người chơi có người, sang thị trấn
// khác thì dựng dân thị trấn đó theo giờ lúc ấy. Ai đang ở trong một toà nhà thì interior.js vẽ và cho đi lại trong phòng.
// Lịch sinh hoạt và tìm đường (logic thuần, có test) ở townsfolk-schedule.js.
import { NPC_SCALE, createNpcPortrait, drawNpc, findNpcWalkFrame } from './npc-sprites.js';
import { TILE } from './region-builder.js';
import { followers } from './follower.js';
import { findResidentPlan, findTilePath, isBedtime, pickErrand } from './townsfolk-schedule.js';

const T = PG.CONFIG.TILE;
const HOURS_PER_DAY = 24;
const NOON_HOUR = 12, EVENING_HOUR = 17;   // câu chào buổi sáng, buổi chiều, buổi tối
const PEOPLE_PER_HOUSE = 3;
const TRAVELLERS_PER_TOWN = 4;       // thị trấn không có nhà dân (Liên đoàn): số huấn luyện viên ở trọ tại Trung tâm Pokémon
const TRAVELLER_SEED_OFFSET = 5000;  // seed của họ khác hẳn seed dân các nhà (houseVariant dưới 1000) để giờ giấc không trùng
const TIPS_PER_PERSON = 3;
const HOUSEMATE_STEP = 7;            // người tiếp theo trong nhà lấy nhân vật cách người trước chừng này để không ai trùng mặt
const ACTIVE_MARGIN = 14;            // người chơi cách mép thị trấn chừng này ô thì dân thị trấn đó mới có mặt
const WALK_SPEED = 48;               // px/giây: thong thả, chậm hơn nhiều so với người chơi đi bộ (165)
const WALK_FRAMES_PER_SECOND = 6;
const IDLE_SECONDS = [4, 10];        // đứng chơi một chỗ trên phố
const SHOP_SECONDS = [6, 14];        // ở trong Mart hay Trung tâm Pokémon (ngắn để phố ban ngày không vắng tanh)
const HOME_VISIT_SECONDS = [8, 18];  // ban ngày ghé về nhà một lát
const STEP_OUT_SECONDS = 0.4;        // vừa bước ra khỏi cửa thì đứng một nhịp rồi mới đi tiếp
const LAWN_STEP_COST = 3;            // bãi cỏ đắt hơn phố lát đá: người dân đi theo phố, chỉ băng qua cỏ khi gần hơn nhiều
const PLAYER_TILE_COST = 10;         // ô người chơi đang đứng: tìm đường vòng nếu được, thay vì đứng chờ mãi
const LAWN_STROLL_CHANCE = 0.25;     // phần lần dạo phố dừng chân trên bãi cỏ thay vì trên phố
const BODY_GAP = 20;                 // px: người dân không bước lại gần người chơi hơn chừng này, người chơi cũng không đi xuyên qua họ
const GIVE_UP_SECONDS = 2.5;         // người chơi chắn đường lâu quá thì bỏ đường đó, tính việc khác
const CHAT_RANGE_TILES = 2;          // đứng chơi gần người khác chừng này ô thì quay sang như đang trò chuyện
const TALK_REACH = 42;               // px: đứng gần chừng này thì nói chuyện được
// Ngoài trời người chơi vẽ 1:1, trong nhà phóng 1,25 lần đứng cạnh NPC cỡ NPC_SCALE: giữ đúng tỉ lệ người với người như trong nhà
export const OUTDOOR_SCALE = NPC_SCALE / 1.25;
export const FOOT_OFFSET = 13;              // chân người chơi (World.drawPlayer) và NPC (drawNpc) ở y + 13 lần tỉ lệ vẽ
const DIRECTIONS = ['down', 'left', 'right', 'up'];

// Người dân: nhân vật (npc-sprites.js) và tên hiện trên hộp thoại. Dân phố đủ mọi lứa tuổi; tên riêng giữ tiếng Anh, không dịch
const RESIDENTS = [
  ['grandma', 'Granny Mae'], ['oldManCane', 'Old Walter'], ['youngWoman', 'Lena'], ['farmer', 'Farmer Joe'],
  ['strawHatWoman', 'Rosa'], ['greyHairMan', 'Harold'], ['vestMan', 'Victor'], ['pinkHairGirl', 'Pia'],
  ['curlyGirl', 'Coco'], ['blondBoy', 'Timmy'], ['capBoy', 'Max'], ['lady', 'Madame Iris'],
  ['gentleman', 'Sir Edmund'], ['baker', 'Baker Ben'], ['schoolKid', 'Sam'], ['sunHatGirl', 'Daisy'],
  ['bride', 'Emma'], ['groom', 'Liam'],
];
// Huấn luyện viên đến dự giải Liên đoàn
const TRAVELLERS = [
  ['blackBelt', 'Black Belt Ken'], ['beautyGirl', 'Bella'], ['hiker', 'Hiker Gus'], ['camperGirl', 'Ivy'],
  ['rocker', 'Rex'], ['explorer', 'Nico'], ['rangerScout', 'Ranger Ava'], ['swimmerGirl', 'Marina'],
];
// Mẹo của người dân: mỗi người TIPS_PER_PERSON câu liền nhau trong danh sách, kể lần lượt
const TIPS = [
  PG.t('Caves are pitch dark. A Fire- or Electric-type Pokémon in your party lights the way.'),
  PG.t('Rain brings Water-type Pokémon out, and snowfields are full of Ice types.'),
  PG.t('Some Pokémon only come out at night. Try the tall grass after dark!'),
  PG.t('Ghost-type Pokémon love the fog over the marshes.'),
  PG.t('The deeper you go into a cave, the stronger the wild Pokémon get.'),
  PG.t('Leave two Pokémon at the Day Care in the Poké Center. Sometimes they find an Egg!'),
  PG.t('Gym trainers guard the way to their leader. Beat them first!'),
  PG.t('My Pokémon likes this sofa more than its Poké Ball.'),
  PG.t('Electric-type Pokémon love thunderstorms.'),
  PG.t('On sunny days, Fire- and Grass-type Pokémon are easier to find.'),
  PG.t('In a sandstorm, Ground-, Rock- and Steel-type Pokémon come out to play.'),
  PG.t("The weather changes a few times a day. If you don't like it, wait a while!"),
  PG.t('A Dusk Ball works best at night or deep in a cave.'),
  PG.t('Throw a Quick Ball right at the start of a battle.'),
  PG.t('The longer a battle lasts, the better a Timer Ball works.'),
  PG.t('A Net Ball is great for catching Water- and Bug-type Pokémon.'),
  PG.t('Some Pokémon only evolve during the day, others only at night.'),
  PG.t('Eggs keep warming up in real time, even while you are away.'),
  PG.t('Too many Pokémon? Store them in the PC at the Poké Center.'),
  PG.t('Lost? Open the Town Map to see where you are.'),
  PG.t('I saw a Pokémon with odd colors once. It sparkled when it appeared!'),
];
const TRAVELLER_TIPS = [
  PG.t('I trained for months for this tournament. My Pokémon are ready!'),
  PG.t('Everyone here dreams of becoming Champion. Me too!'),
  PG.t('Heal your team at the counter before every match.'),
  PG.t('A team with many different types is hard to beat.'),
  PG.t('I lost in the first round last time. Not this time!'),
  PG.t('Stock up on Potions before your match. You will need them.'),
];
// Câu mở đầu: theo thời tiết khi ở ngoài phố, trời quang thì chào theo giờ; trong nhà thì theo nơi đang ở
const WEATHER_REMARKS = {
  sun: [PG.t('Whew, the sun is blazing today!')],
  rain: [PG.t('What a downpour! I forgot my umbrella.')],
  storm: [PG.t('Did you hear that thunder? Stay safe out there!')],
  snow: [PG.t('Brr! Look at all this snow!')],
  sandstorm: [PG.t('Ugh, sand in my eyes again!')],
  fog: [PG.t('I can barely see my own feet in this fog.')],
};
const GREETINGS = {
  morning: [PG.t('Good morning! Lovely day for a walk.'), PG.t('Morning! I always take a stroll before breakfast.')],
  afternoon: [PG.t('Good afternoon!'), PG.t('Phew, what a busy day.')],
  evening: [PG.t('Good evening! I should head home soon.'), PG.t('The sky is so pretty at sunset.')],
};
const PLACE_REMARKS = {
  home: [PG.t('Oh, a visitor! Make yourself at home.'), PG.t('Welcome! Sorry about the mess.')],
  mart: [PG.t("Potions are on sale today. I'm stocking up!"), PG.t('I can never decide which Poké Ball to buy.')],
  center: [PG.t('Nurse Joy healed my Pokémon in no time.'), PG.t('I love the quiet hum of the healing machine.')],
};
const SLEEP_TALK = [PG.t('Zzz… zzz…'), PG.t('Mmh… five more minutes…'), PG.t('Zzz… Pikachu, use Thunderbolt… zzz…'), PG.t('Zzz… so many Poké Balls… zzz…')];
const TALK_PROMPT = { id: 'talk', icon: 'talk', label: PG.t('Talk') };

const randomBetween = ([min, max]) => min + Math.random() * (max - min);
const pickAny = (lines) => lines[Math.floor(Math.random() * lines.length)];
const doorFront = (building) => ({ x: building.doorX, y: building.doorY + 1 });
const isOnStreet = (person) => person.state === 'walking' || person.state === 'idle' || person.state === 'talking';
// Hướng nhìn theo độ lệch (dx, dy): trục lệch nhiều hơn quyết định
export function findFacing(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

// person: { npc, name, tips, talks (số lần đã kể mẹo), seed, home (toà nhà), state ('inside' | 'away' | 'walking' | 'idle' | 'talking'), inside (toà nhà đang ở),
// x, y (px, giữa thân như người chơi), dir, walk, path (các ô sắp bước), arrival (việc lúc tới nơi), timer, wait, wantsOut }
export class Townsfolk {
  constructor(world) {
    this.world = world;
    this.town = null;
    this.people = [];
    this.near = null;   // người dân đứng cạnh người chơi, nói chuyện được
    this.stepCostOf = (x, y) => this.findStepCost(x, y);
  }

  // Gọi mỗi khung hình ngoài trời (World.update) và cả lúc người chơi ở trong nhà (bootstrap.js): phố vẫn sống khi không nhìn thấy
  update(dt, game) {
    const clock = PG.timeOfDay(game.time), player = this.world.player;
    this.clock = clock;   // giờ lúc này cho câu chào và giờ ngủ (findRemark, isSleepTime)
    this.playerTile = game.scene === 'world' ? { x: Math.floor(player.x / T), y: Math.floor(player.y / T) } : null;
    this.syncTown(clock);
    for (const person of this.people) this.updatePerson(person, dt, game, this.findPlan(person, clock));
    if (game.scene === 'world') this.updateTalkPrompt();
  }

  findPlan(person, clock) {
    return findResidentPlan(person.seed, clock.day, clock.phase * HOURS_PER_DAY);
  }

  // Dân của thị trấn người chơi đang ở gần; sang thị trấn khác thì dựng dân thị trấn đó theo giờ hiện tại
  syncTown(clock) {
    const player = this.world.player, tileX = player.x / T, tileY = player.y / T;
    const town = this.world.towns.find(t => Math.abs(tileX - t.x) <= t.w / 2 + ACTIVE_MARGIN && Math.abs(tileY - t.y) <= t.h / 2 + ACTIVE_MARGIN) || null;
    if (town === this.town) return;
    this.town = town;
    this.people = [];
    this.near = null;
    if (!town) return;
    this.mapTown(town);
    this.people = this.createPeople(clock);
  }

  // Ranh giới, các toà nhà, ô phố, ô cỏ và hai đầu phố chính của thị trấn (region-builder.js makeTown)
  mapTown(town) {
    const left = town.x - Math.floor(town.w / 2), top = town.y - Math.floor(town.h / 2);
    const right = left + town.w - 1, bottom = top + town.h - 1;
    this.bounds = { left, top, right, bottom };
    this.buildings = this.world.buildings.filter(b => b.doorX >= left && b.doorX <= right && b.doorY >= top && b.doorY <= bottom);
    this.pavedTiles = [];
    this.lawnTiles = [];
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const tile = this.world.tile(x, y);
      if (tile === TILE.TOWN) this.pavedTiles.push({ x, y });
      else if (tile === TILE.GRASS) this.lawnTiles.push({ x, y });
    }
    // người đi vắng ra vào thị trấn ở hai đầu phố chính
    this.streetEnds = [{ x: left, y: town.y }, { x: right, y: town.y }];
  }

  // Giá bước vào ô (x, y) khi tìm đường trong thị trấn; cửa và nhà không đi qua (vào nhà thì walkTo thêm ô cửa ở cuối)
  findStepCost(x, y) {
    const { left, top, right, bottom } = this.bounds;
    if (x < left || x > right || y < top || y > bottom) return Infinity;
    const tile = this.world.tile(x, y);
    const cost = tile === TILE.TOWN ? 1 : tile === TILE.GRASS ? LAWN_STEP_COST : Infinity;
    const isPlayerTile = this.playerTile && x === this.playerTile.x && y === this.playerTile.y;
    return isPlayerTile ? cost * PLAYER_TILE_COST : cost;
  }

  // Mỗi nhà dân PEOPLE_PER_HOUSE người, chọn theo kiểu nhà (World.houseVariant); cả thị trấn không ai trùng mặt ai
  createPeople(clock) {
    const usedNpcs = new Set();
    const pickResident = (start) => {
      for (let offset = 0; offset < RESIDENTS.length; offset++) {
        const resident = RESIDENTS[(start + offset) % RESIDENTS.length];
        if (!usedNpcs.has(resident)) {
          usedNpcs.add(resident);
          return resident;
        }
      }
      return RESIDENTS[start % RESIDENTS.length];   // thị trấn đông hơn số nhân vật thì đành trùng
    };
    const createPerson = ([npc, name], seed, home, tips) => {
      const person = {
        npc, name, seed, home,
        tips: Array.from({ length: TIPS_PER_PERSON }, (_, k) => tips[(seed * TIPS_PER_PERSON + k) % tips.length]),
        talks: 0, inside: null, lastBuilding: null, state: 'idle', x: 0, y: 0, dir: 'down', walk: 0,
        path: [], arrival: null, timer: 0, wait: 0, wantsOut: false,
      };
      this.placeByPlan(person, this.findPlan(person, clock));
      return person;
    };
    const houses = this.buildings.filter(b => b.kind === 'house');
    const center = this.buildings.find(b => b.kind === 'center');
    // Thị trấn Liên đoàn không có nhà dân: huấn luyện viên đến dự giải ở trọ tại Trung tâm Pokémon, ban ngày ra phố như người dân
    if (!houses.length && center) {
      const start = this.world.houseVariant(center.doorX, center.doorY);
      return Array.from({ length: TRAVELLERS_PER_TOWN }, (_, i) =>
        createPerson(TRAVELLERS[(start + i) % TRAVELLERS.length], TRAVELLER_SEED_OFFSET + start + i, center, TRAVELLER_TIPS));
    }
    return houses.flatMap(house => {
      const variant = this.world.houseVariant(house.doorX, house.doorY);
      return Array.from({ length: PEOPLE_PER_HOUSE }, (_, member) =>
        createPerson(pickResident(variant + member * HOUSEMATE_STEP), variant * PEOPLE_PER_HOUSE + member, house, TIPS));
    });
  }

  // Lúc dân thị trấn vừa có mặt: ai ở nhà thì trong nhà, ai ra phố thì đứng sẵn đâu đó trên phố, ai đi vắng thì không có
  placeByPlan(person, plan) {
    if (plan === 'home') {
      person.state = 'inside';
      person.inside = person.home;
      return;
    }
    if (plan === 'away') {
      person.state = 'away';
      return;
    }
    this.standOn(person, this.pickStrollTile());
    this.startIdle(person);
  }

  updatePerson(person, dt, game, plan) {
    if (person.state === 'away') {
      if (plan !== 'away') this.comeBack(person, plan);
    } else if (person.state === 'inside') this.updateInside(person, dt, game, plan);
    else if (person.state === 'walking') this.walk(person, dt, game);
    else if (person.state === 'idle') {
      person.timer -= dt;
      if (person.timer <= 0) this.startErrand(person, plan);
    }
    // 'talking': đứng yên tới khi người chơi nói xong (talk)
  }

  // Người đi vắng về lại thị trấn từ một đầu phố chính
  comeBack(person, plan) {
    this.standOn(person, this.streetEnds[Math.floor(Math.random() * this.streetEnds.length)]);
    this.startErrand(person, plan);
  }

  // Trong nhà, Mart hay Trung tâm: hết giờ thì ra, trừ khi đã về nhà buổi tối. Toà nhà người chơi đang đứng trong thì interior.js
  // dắt người đó ra tới cửa rồi mới gọi leaveBuilding, để không biến mất giữa phòng.
  updateInside(person, dt, game, plan) {
    person.timer -= dt;
    const staysHome = person.inside === person.home && plan === 'home';
    if (person.timer > 0 || staysHome) return;
    if (game.scene === 'interior' && game.interior && game.interior.building === person.inside) person.wantsOut = true;
    else this.leaveBuilding(person);
  }

  // Người đang ở trong toà nhà building (interior.js vẽ họ trong phòng)
  findPeopleInside(building) {
    return this.people.filter(person => person.state === 'inside' && person.inside === building);
  }

  // Bước ra từ ô cửa xuống trước cửa, đứng một nhịp rồi tính việc tiếp (interior.js gọi khi người đó đi tới thảm cửa)
  leaveBuilding(person) {
    const building = person.inside;
    person.inside = null;
    person.wantsOut = false;
    this.standOn(person, { x: building.doorX, y: building.doorY });
    person.path = [doorFront(building)];
    person.arrival = { pause: STEP_OUT_SECONDS };
    person.state = 'walking';
  }

  // Việc kế tiếp theo lịch: về nhà, rời thị trấn, hoặc (đang ra phố) dạo phố / ghé Mart / Trung tâm / nhà
  startErrand(person, plan) {
    if (plan === 'home') {
      this.walkTo(person, doorFront(person.home), { enter: person.home });
      return;
    }
    if (plan === 'away') {
      this.walkTo(person, this.findNearestStreetEnd(person), { leaveTown: true });
      return;
    }
    const errand = pickErrand(Math.random());
    const building = errand === 'home' ? person.home : this.buildings.find(b => b.kind === errand);
    // vừa ở trong đó ra thì không quay vào ngay
    if (building && building !== person.lastBuilding) this.walkTo(person, doorFront(building), { enter: building });
    else this.walkTo(person, this.pickStrollTile(), null);
  }

  walkTo(person, goal, arrival) {
    const start = { x: Math.floor(person.x / T), y: Math.floor(person.y / T) };
    const path = findTilePath(this.stepCostOf, start, goal);
    if (!path) {
      this.startIdle(person);   // không có đường: đứng chơi rồi tính lại
      return;
    }
    // vào nhà: bước thêm lên ô cửa, khuất sau mái nhà rồi mới vào trong
    if (arrival && arrival.enter) path.push({ x: arrival.enter.doorX, y: arrival.enter.doorY });
    Object.assign(person, { path, arrival, state: 'walking', wait: 0 });
  }

  // Đi từ giữa ô này sang giữa ô kế tiếp trên đường; người chơi hoặc Pokémon đi theo người chơi chắn đường thì đứng chờ
  walk(person, dt, game) {
    const next = person.path[0];
    if (!next) {
      this.arrive(person);
      return;
    }
    const dx = (next.x + 0.5) * T - person.x, dy = (next.y + 0.5) * T - person.y, distance = Math.hypot(dx, dy);
    const stepLength = Math.min(distance, WALK_SPEED * dt);
    const ratio = distance > 0 ? stepLength / distance : 0;
    const nextX = person.x + dx * ratio, nextY = person.y + dy * ratio;
    if (distance > 0) person.dir = findFacing(dx, dy);
    if (game.scene === 'world' && (this.isTooCloseToPlayer(person, nextX, nextY)
      || followers.isInWay(this.world, person.x, person.y, nextX, nextY, BODY_GAP))) {
      this.waitForPlayer(person, dt);
      return;
    }
    person.x = nextX;
    person.y = nextY;
    person.wait = 0;
    person.walk += dt * WALK_FRAMES_PER_SECOND;
    if (stepLength >= distance) person.path.shift();
  }

  // Chờ người chơi (hay Pokémon của họ) tránh đường; lâu quá thì lùi về giữa ô đang đứng và tính việc khác
  waitForPlayer(person, dt) {
    person.wait += dt;
    if (person.wait < GIVE_UP_SECONDS) return;
    person.wait = 0;
    person.path = [{ x: Math.floor(person.x / T), y: Math.floor(person.y / T) }];
    person.arrival = null;
  }

  // Bước tới (x, y) có làm người dân sát người chơi hơn BODY_GAP không (đã sát rồi thì vẫn được bước ra xa)
  isTooCloseToPlayer(person, x, y) {
    const player = this.world.player;
    const after = Math.hypot(x - player.x, y - player.y);
    return after < BODY_GAP && after < Math.hypot(person.x - player.x, person.y - player.y);
  }

  arrive(person) {
    const arrival = person.arrival;
    person.arrival = null;
    if (arrival && arrival.enter) this.enterBuilding(person, arrival.enter);
    else if (arrival && arrival.leaveTown) person.state = 'away';
    else this.startIdle(person, arrival && arrival.pause);
  }

  enterBuilding(person, building) {
    Object.assign(person, { state: 'inside', inside: building, lastBuilding: building });
    person.timer = randomBetween(building === person.home ? HOME_VISIT_SECONDS : SHOP_SECONDS);
  }

  // Đứng chơi một lúc, quay sang người đứng gần (như đang trò chuyện) hoặc nhìn quanh
  startIdle(person, seconds = randomBetween(IDLE_SECONDS)) {
    person.state = 'idle';
    person.timer = seconds;
    person.dir = this.findChatPartnerFacing(person) || DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
  }

  findChatPartnerFacing(person) {
    let partner = null, nearest = CHAT_RANGE_TILES * T;
    for (const other of this.people) {
      if (other === person || !isOnStreet(other)) continue;
      const distance = Math.hypot(other.x - person.x, other.y - person.y);
      if (distance <= nearest) {
        nearest = distance;
        partner = other;
      }
    }
    return partner ? findFacing(partner.x - person.x, partner.y - person.y) : null;
  }

  pickStrollTile() {
    const tiles = this.lawnTiles.length && Math.random() < LAWN_STROLL_CHANCE ? this.lawnTiles : this.pavedTiles;
    return tiles[Math.floor(Math.random() * tiles.length)];
  }

  findNearestStreetEnd(person) {
    const distanceTo = (end) => Math.hypot((end.x + 0.5) * T - person.x, (end.y + 0.5) * T - person.y);
    return this.streetEnds.reduce((best, end) => (distanceTo(end) < distanceTo(best) ? end : best));
  }

  standOn(person, tile) {
    person.x = (tile.x + 0.5) * T;
    person.y = (tile.y + 0.5) * T;
  }

  // ---------- người chơi ----------

  // Người dân đang ngoài phố (World vẽ xen theo chiều sâu với nhà, cây và người chơi)
  findStreetPeople() {
    return this.people.filter(isOnStreet);
  }

  // Người chơi không đi xuyên qua người dân; đã lỡ đứng sát thì vẫn bước ra được
  blocksPlayer(x, y) {
    const player = this.world.player;
    return this.people.some(person => {
      if (!isOnStreet(person)) return false;
      const after = Math.hypot(x - person.x, y - person.y);
      return after < BODY_GAP && after < Math.hypot(player.x - person.x, player.y - person.y);
    });
  }

  updateTalkPrompt() {
    const player = this.world.player;
    let nearest = TALK_REACH;
    this.near = null;
    for (const person of this.people) {
      if (!isOnStreet(person) || person.state === 'talking') continue;   // đang nói thì không hiện lại nút Nói chuyện
      const distance = Math.hypot(person.x - player.x, person.y - player.y);
      if (distance < nearest) {
        nearest = distance;
        this.near = person;
      }
    }
    PG.UI.setWorldPrompt(this.near ? TALK_PROMPT : null);
  }

  // Nói chuyện với người dân đứng cạnh: người đó dừng lại, quay sang người chơi, nói xong lại đi tiếp việc đang làm
  talk() {
    const person = this.near;
    if (!person || person.state === 'talking') return;
    const resumeState = person.state, player = this.world.player;
    person.state = 'talking';
    person.dir = findFacing(player.x - person.x, player.y - person.y);
    PG.Dialogue.say(this.findLines(person, null), person.name, createNpcPortrait(person.npc)).then(() => { person.state = resumeState; });
  }

  // Lời khi người chơi bắt chuyện (building: toà nhà đang đứng trong, null là ngoài phố): đang ngủ thì nói mớ; thức thì một câu
  // mở đầu rồi tới mẹo kế tiếp của người đó, nên lần sau nói khác lần trước
  findLines(person, building, isAsleep = false) {
    if (isAsleep) return [pickAny(SLEEP_TALK)];
    const tip = person.tips[person.talks++ % person.tips.length];
    return [this.findRemark(building), tip];
  }

  findRemark(building) {
    if (building) return pickAny(PLACE_REMARKS[building.kind === 'house' ? 'home' : building.kind]);
    const weatherRemarks = WEATHER_REMARKS[this.world.weather];
    if (weatherRemarks) return pickAny(weatherRemarks);
    const hour = this.clock.phase * HOURS_PER_DAY;
    return pickAny(hour < NOON_HOUR ? GREETINGS.morning : hour < EVENING_HOUR ? GREETINGS.afternoon : GREETINGS.evening);
  }

  // Người này đã tới giờ ngủ chưa (interior.js cho người đang ở nhà lên giường, sáng ra thì dậy)
  isSleepTime(person) {
    return isBedtime(person.seed, this.clock.phase * HOURS_PER_DAY);
  }

  drawPerson(ctx, person) {
    const isStepping = person.state === 'walking' && person.wait === 0;
    const frame = isStepping ? findNpcWalkFrame(person.npc, person.walk) : undefined;
    // drawNpc đặt chân ở y + 13 lần tỉ lệ: dời lên để chân đứng cùng hàng với chân người chơi
    drawNpc(ctx, person.npc, Math.round(person.x), Math.round(person.y + FOOT_OFFSET * (1 - OUTDOOR_SCALE)), person.dir, OUTDOOR_SCALE, frame);
  }
}
