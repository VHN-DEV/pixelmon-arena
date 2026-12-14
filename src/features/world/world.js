// Open world: procedural tile map, towns, gyms, roaming wild Pokemon, player movement.
import { findWildLevelBand, rollWildLevel } from '../pokemon/growth-rules.js';
import {
  AUTOTILES, BOULDER_SPRITES, BUILDING_SPRITES, CAVE_MOUTH_SPRITES, CAVE_ROCK_SPRITES, CRYSTAL_SPRITES, GROUND_TILES, HOUSE_SPRITES,
  LADDER_PIECE, LAMP_HEAD_HEIGHT, LAMP_SPRITE, TREE_SPRITES,
  drawAutotile, drawBuildingSprite, drawSheetRect, drawSpriteAtFoot, drawTallGrassFront, drawTile, isTileSheetReady,
} from './overworld-tiles.js';
import { buildCave } from './cave-builder.js';
import { BLOCKED, DOORS, HOME_SPAWN_OFFSET, TILE, buildRegion, hash2 } from './region-builder.js';
import { REGION_BLUEPRINTS } from './region-blueprints.js';
import { findEncounterTable, rollEncounter } from './encounter-rules.js';
import { assignAreaRosters, collectEncounterAreas, findAreaKey } from './encounter-areas.js';
import { OverworldWeather } from './overworld-weather.js';
import { WEATHER, findWeather } from './weather-rules.js';
import { TRAINER_HEIGHT_M, findMapHeightRatio } from '../pokemon/size-rules.js';
import { Townsfolk } from './townsfolk.js';
import { drawEmote, drawHitSpark, followers } from './follower.js';
import { RouteLife } from './route-life.js';

(function () {
  const { CONFIG, SPECIES } = PG;
  const T = CONFIG.TILE;

  // Khoảng cấp loài này gặp được ngoài tự nhiên theo dạng tiến hoá của nó (growth-rules.js)
  function wildLevelBand(speciesId) {
    const evolution = SPECIES[speciesId].evolves;
    return findWildLevelBand(PG.EVOLUTION_STAGES[speciesId], evolution && evolution.level);
  }
  // Bộ loài theo khu của từng vùng (encounter-areas.js): mã vùng -> Map khu -> bộ loài. Dựng một lần khi dựng bản đồ vùng;
  // các tầng hang dùng bộ của vùng chứa hang
  const regionRosters = {};

  // Overworld camera: the classic flat top-down view, or an optional 2.5D view (tilted ground, things stand up). V toggles it.
  PG.VIEW = { d25: false };
  try { PG.VIEW.d25 = localStorage.getItem('pg-view2') === '2.5d'; } catch (e) { /* storage blocked: default view */ }
  const CHUNK = 12;           // 2.5D view: the flat ground is cached in CHUNK x CHUNK tile canvases
  // Cỡ Pokémon trên map: nhân vật người (cao TRAINER_HEIGHT_M) hiện ra cao khoảng TRAINER_VISIBLE_PX (trung vị các sheet trainer)
  const TRAINER_VISIBLE_PX = 25;
  const ROAMER_FOOT_Y = 9;              // chân Pokémon hoang dã đứng ở r.y + 9, trên bóng (r.y + 8)
  const ROAMER_SHADOW_PER_HEIGHT = 0.45; // bề ngang bóng theo chiều cao hiện ra
  const ROAMER_POSE_REACH = 6;          // px: tới gần chỗ của nó trong cảnh chơi chừng này thì làm động tác (như follower.js)
  // Pokémon chở người bơi: cao 1-1.4 lần người (con nhỏ vẫn chở được, con khổng lồ không nuốt mất người);
  // người ngồi với mép cắt chân cao hơn giữa con chở SWIMMER_SADDLE lần chiều cao của nó
  const MIN_SWIMMER_RATIO = 1, MAX_SWIMMER_RATIO = 1.4, SWIMMER_SADDLE = 0.3;
  // Nước nông (ô nước sát bờ, depth 1): người chơi tự lội được, chậm hơn đi bộ; nước ngập tới đầu gối (px dưới giữa người)
  const WALK_SPEED = 165, WADE_SPEED = 110, SWIM_SPEED = 140, BIKE_SPEED = 300;
  const WADE_WATERLINE_Y = 6;
  // nước nông tô sáng hơn nước sâu để người chơi thấy chỗ lội được
  const SHALLOW_WATER_TINT = 'rgba(170,230,255,0.28)';
  const TILE_COLOR = {
    [TILE.WATER]: '#3a7bd5', [TILE.SAND]: '#e8d8a0', [TILE.GRASS]: '#7cc860', [TILE.TALL]: '#4fa04a',
    [TILE.TREE]: '#2f7a3a', [TILE.ROCK]: '#a89a84', [TILE.BOULDER]: '#a89a84', [TILE.PATH]: '#d9c08c',
    [TILE.TOWN]: '#cfc6b4', [TILE.BUILDING]: '#cfc6b4', [TILE.DOOR_CENTER]: '#cfc6b4', [TILE.DOOR_GYM]: '#cfc6b4', [TILE.DOOR_MART]: '#cfc6b4', [TILE.DOOR_LEAGUE]: '#cfc6b4', [TILE.DOOR_HOUSE]: '#cfc6b4',
    [TILE.BRIDGE]: '#a0703c', [TILE.LAVA]: '#e8542a', [TILE.MARSH]: '#5d6b3a', [TILE.CLIFF]: '#6b6258',
    [TILE.CAVE]: '#1c1714', [TILE.CAVE_WALL]: '#4a3f37', [TILE.LADDER_DOWN]: '#1c1714', [TILE.LADDER_UP]: '#8a6a3a', [TILE.CRYSTAL]: '#6fc8e8',
  };
  // Màu phẳng của đất nền riêng (BIOMES ground) thay cho màu cỏ: lúc ảnh gạch chưa nạp và trên bản đồ thu nhỏ
  const GROUND_COLOR = { sand: '#e8d8a0', rock: '#a89a84', snow: '#eef3f7', ash: '#7a4b3c', cavefloor: '#8c7568' };
  // Autotile (overworld-tiles.js) vẽ cho từng loại ô; ô cỏ, cỏ cao, cây, tảng đá chỉ có nền của sinh cảnh
  // (tảng đá vẫn nằm liền với nền đá xung quanh nhờ TERRAIN_JOINS.rock).
  const TOWN_TILES = [TILE.TOWN, TILE.BUILDING, ...DOORS];
  const TERRAIN_OF_TILE = {
    [TILE.WATER]: 'water', [TILE.BRIDGE]: 'water', [TILE.SAND]: 'sand', [TILE.ROCK]: 'rock', [TILE.PATH]: 'path',
    [TILE.LAVA]: 'lava', [TILE.MARSH]: 'marsh', [TILE.CLIFF]: 'cliff',
    // nhà đứng trên bãi cỏ: chỉ phố, lối đi và cửa được lát đá
    ...Object.fromEntries([TILE.TOWN, ...DOORS].map(t => [t, 'town'])),
  };
  // Ô lân cận thuộc nhóm này thì không vẽ mép ở phía đó. Cát coi nước là liền (mép cát của nước nối vào),
  // đường đất nối thẳng vào cầu và thị trấn (thị trấn vẫn có viền lát ở phía giáp đường).
  // Tuyết và tro núi lửa chỉ là đất nền của sinh cảnh: liền nhau theo sinh cảnh, không theo loại ô.
  const TERRAIN_JOINS = {
    water: new Set([TILE.WATER, TILE.BRIDGE]),
    sand: new Set([TILE.SAND, TILE.WATER, TILE.BRIDGE]),
    rock: new Set([TILE.ROCK, TILE.BOULDER]),
    path: new Set([TILE.PATH, TILE.BRIDGE, ...TOWN_TILES]),
    town: new Set(TOWN_TILES),
    lava: new Set([TILE.LAVA]),
    marsh: new Set([TILE.MARSH]),
    cliff: new Set([TILE.CLIFF]),
    snow: new Set(),
    ash: new Set(),
    cavefloor: new Set(),
    cavewall: new Set([TILE.CAVE_WALL]),
  };

  // Sinh cảnh (region-builder.js): tên vùng trên HUD, ký hiệu hệ trên HUD (hudType), sàn trận đấu (arena, mặc định trùng tên sinh cảnh),
  // đất nền riêng phủ lên cỏ (ground, AUTOTILES), cây và cỏ cao mọc ở đó. Pokémon gặp được ở từng sinh cảnh: encounter-rules.js (ENVIRONMENTS).
  const BIOMES = {
    grass: { label: PG.t('Meadow'), hudType: 'grass', trees: 'meadow' },
    forest: { label: PG.t('Forest'), hudType: 'bug', trees: 'forest' },
    deepforest: { label: PG.t('Deep Forest'), hudType: 'ghost', arena: 'forest', trees: 'forest' },
    sand: { label: PG.t('Beach'), hudType: 'ground', ground: 'sand', trees: 'palm' },
    desert: { label: PG.t('Desert'), hudType: 'ground', arena: 'sand', ground: 'sand', trees: 'cactus', tallGrass: 'dryGrass' },
    rock: { label: PG.t('Mountains'), hudType: 'rock', ground: 'rock', trees: 'smallPine' },
    snow: { label: PG.t('Snowfield'), hudType: 'ice', ground: 'snow', trees: 'snow', tallGrass: 'frostedGrass' },
    swamp: { label: PG.t('Marsh'), hudType: 'poison', arena: 'forest', trees: 'dead', tallGrass: 'reeds' },
    volcano: { label: PG.t('Volcano'), hudType: 'fire', ground: 'ash', trees: 'dead', tallGrass: 'dryGrass' },
    water: { label: PG.t('Lakeside'), hudType: 'water', trees: 'meadow' },
    ocean: { label: PG.t('Sea'), hudType: 'water', arena: 'ocean', trees: 'palm' },
    town: {},
    // Hang động (cave-builder.js; tên trên HUD là tên hang): vách hang (wall, AUTOTILES), đá nép vách (rocks, CAVE_ROCK_SPRITES).
    // Trong hang luôn tối như đêm (lightingAt) nên gặp nhiều loài ban đêm, và mỗi bước trên nền hang đều có thể gặp Pokémon.
    cave: { hudType: 'rock', arena: 'cave', ground: 'cavefloor', wall: 'cavewall', rocks: 'rock' },
    icecave: { hudType: 'ice', arena: 'snow', ground: 'snow', wall: 'cavewall', rocks: 'ice' },
    magmacave: { hudType: 'fire', arena: 'volcano', ground: 'ash', wall: 'cavewall', rocks: 'magma' },
    cavewater: { },   // hồ ngầm: Pokémon gặp khi bơi trong hang
  };
  const FLOWER_SHARE = { grass: 0.03, town: 0.12 };   // phần ô cỏ nền có hoa theo sinh cảnh
  // Dung nham phát sáng ban đêm: mỗi ô (cách một ô) là một đốm sáng; chỉ xét các ô trong chừng này ô quanh người chơi
  const LAVA_LIGHT_RANGE = 22, LAVA_LIGHT_RADIUS = 56, LAVA_LIGHT_STRENGTH = 0.3;   // nhiều ô dung nham chồng sáng lên nhau nên mỗi ô chỉ soi nhẹ
  // Hang động: cấp Pokémon hoang dã tăng chừng này mỗi tầng sâu hơn; mỗi bước trên nền hang có chừng này cơ hội gặp Pokémon
  const CAVE_FLOOR_LEVEL_STEP = 4, CAVE_ENCOUNTER_CHANCE = 0.04;
  // Nhà dân: số kiểu nhà chọn theo vị trí cửa (houseVariant: sàn, thảm, giường ở interior.js; người ở và câu mẹo ở townsfolk.js)
  const HOUSE_VARIANTS = 1000, HOUSE_VARIANT_SALT = 31;
  const ROAMERS = 14, CAVE_ROAMERS = 6;   // số Pokémon hoang dã đi lại quanh người chơi; hang hẹp nên ít hơn
  // Trong hang luôn tối, tầng càng sâu càng tối. Pokémon hệ Lửa hay Điện trong đội soi sáng rộng quanh người chơi (như Pikachu, Charmander trong phim)
  const CAVE_DARKNESS = 0.8, CAVE_DARKNESS_PER_FLOOR = 0.05;
  const NIGHT_SHADE = '12,20,52', CAVE_SHADE = '4,4,10';
  const LIGHT_TYPES = new Set(['fire', 'electric']);
  const PLAYER_LIGHT_RADIUS = 150, CAVE_DIM_LIGHT_RADIUS = 100, CAVE_BRIGHT_LIGHT_RADIUS = 250;
  const FOLLOWER_LIGHT_RADIUS = 60;   // Pokémon hệ Lửa, Điện (LIGHT_TYPES) đi theo người chơi tự toả một vòng sáng nhỏ trong hang tối, ban đêm
  const CRYSTAL_LIGHT_RADIUS = 64, DAYLIGHT_RADIUS = 120;   // pha lê toả sáng nhẹ; ánh sáng ban ngày lọt vào ở lối ra
  const PASSAGES = new Set([TILE.CAVE, TILE.LADDER_DOWN, TILE.LADDER_UP]);   // bước lên là đi qua: vào/ra hang, lên/xuống tầng
  // Thời tiết bay hạt (mưa, tuyết, cát) thì bướm, đom đóm, lá rơi không ra
  const ROUGH_WEATHER = new Set(['rain', 'storm', 'snow', 'sandstorm']);
  // Bụi bốc lên dưới chân theo loại đất (TERRAIN_OF_TILE, hoặc đất nền của sinh cảnh khi đứng trên ô cỏ)
  const FOOTSTEP_DUST = { path: '#d8c49a', rock: '#d8c49a', sand: '#e8d6a0', snow: '#ffffff', ash: '#8a6a5e', marsh: '#7d8a5a' };
  const groundOf = (biome) => BIOMES[biome] && BIOMES[biome].ground;

  // Overworld sheet of the chosen trainer; null until it has loaded (or if it failed), then the drawn kid is used.
  function trainerSheet() {
    const key = PG.game && PG.game.state.trainer;
    return key ? PG.trainerImg(key) : null;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  class World {
    // regionId: 1 = Kanto, 2 = Johto (see PG.REGIONS).
    // cave: một tầng hang (map.caves của region-builder.js, thêm floor và baseLevel: cấp vùng trước miệng hang); null là ngoài trời
    constructor(regionId = 1, cave = null) {
      this.region = PG.REGIONS[regionId];
      this.gyms = this.region.gyms;
      this.seed = this.region.seed;
      this.roamers = [];
      this.player = { x: 0, y: 0, dir: 'down', walk: 0, immune: 0, lastTile: -1, onDoor: false };
      this.spawnRng = Math.random;
      this.weather = 'clear';   // thời tiết nơi người chơi đứng (weather-rules.js), cập nhật mỗi khung hình
      this.weatherView = new OverworldWeather();
      this.cave = cave;
      this.generate();
      this.minimap = this.renderMinimap();
      this.townsfolk = cave ? null : new Townsfolk(this);   // người dân thị trấn đi lại theo giờ
      this.life = new RouteLife(this);   // Pokémon hoang dã chơi với nhau, huấn luyện viên dắt Pokémon đi dạo trên đường
      // street lamps beside every building door (purely decorative)
      this.lamps = [];
      for (const b of this.buildings) for (const dx of b.kind === 'house' ? [] : [-1.4, 1.4]) {
        const lx = (b.doorX + 0.5 + dx) * T, ly = (b.doorY + 1.15) * T;
        const lampX = Math.floor(lx / T), lampY = Math.floor(ly / T);
        if (this.biome[this.idx(lampX, lampY)] === 'town' && this.walkable(lampX, lampY)) this.lamps.push({ x: lx, y: ly });
      }
      this.puffs = [];   // footstep dust / grass rustle
      this.stepT = 0;
    }

    idx(x, y) { return y * this.W + x; }
    inBounds(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
    tile(x, y) { return this.inBounds(x, y) ? this.tiles[this.idx(x, y)] : this.cave ? TILE.CAVE_WALL : TILE.TREE; }

    // Bản đồ dựng từ bản thiết kế vẽ tay của vùng (region-builder.js, region-blueprints.js)
    generate() {
      if (this.cave) return this.generateCave();
      const map = buildRegion(this.region, REGION_BLUEPRINTS[this.region.id]);
      Object.assign(this, {
        W: map.W, H: map.H, tiles: map.tiles, biome: map.biome,
        towns: map.towns, buildings: map.buildings, caves: map.caves, gymSpots: map.gymSpots, league: map.league,
        center: map.home,   // cấp Pokémon hoang dã tăng theo khoảng cách tới nhà (zoneLevel); thua trận thì về đây
      });
      this.player.x = (map.home.x + HOME_SPAWN_OFFSET.x + 0.5) * T;
      this.player.y = (map.home.y + HOME_SPAWN_OFFSET.y + 0.5) * T;
      this.computeWaterDepth();
      const areas = collectEncounterAreas(this, (x, y) => !!this.townAt(x, y), (x, y) => this.zoneLevel(x, y),
        (cave, floor) => this.caveZoneLevel(this.zoneLevel(cave.x, cave.y + 1), floor));
      regionRosters[this.region.id] = assignAreaRosters(SPECIES, areas, {
        regionId: this.region.id, regionIds: Object.keys(PG.REGIONS).map(Number), seed: this.seed, levelBandOf: wildLevelBand,
      });
    }

    // Một tầng hang (cave-builder.js): không có thị trấn; người chơi đứng ở chỗ vào của tầng
    generateCave() {
      const map = buildCave(this.cave, this.cave.floor);
      Object.assign(this, {
        W: map.W, H: map.H, tiles: map.tiles, biome: map.biome,
        towns: [], buildings: [], caves: [], gymSpots: [], league: null, center: map.entry,
        entry: map.entry, fromBelow: map.fromBelow,
      });
      this.player.x = (map.entry.x + 0.5) * T;
      this.player.y = (map.entry.y + 0.5) * T;
      this.computeWaterDepth();
    }

    // Distance (in tiles, capped at 3) from each water tile to the nearest land; used for shallow/deep shading.
    computeWaterDepth() {
      this.depth = new Uint8Array(this.W * this.H);
      for (let y = 0; y < this.H; y++) {
        for (let x = 0; x < this.W; x++) {
          if (this.tile(x, y) !== TILE.WATER) continue;
          let d = 3;
          for (let r = 1; r < 3 && d === 3; r++) {
            for (let oy = -r; oy <= r && d === 3; oy++) {
              for (let ox = -r; ox <= r; ox++) {
                const t = this.tile(x + ox, y + oy);
                if (t !== TILE.WATER && t !== TILE.BRIDGE) { d = r; break; }
              }
            }
          }
          this.depth[this.idx(x, y)] = d;
        }
      }
    }

    townAt(tx, ty) {
      return this.towns.find(t => Math.abs(tx - t.x) <= t.w / 2 + 1 && Math.abs(ty - t.y) <= t.h / 2 + 1);
    }

    // Kiểu nhà dân có cửa ở ô (doorX, doorY), cố định theo vị trí: interior.js chọn sàn, thảm, giường; townsfolk.js chọn người ở
    houseVariant(doorX, doorY) {
      return Math.floor(hash2(doorX, doorY, HOUSE_VARIANT_SALT) * HOUSE_VARIANTS);
    }

    // Name of the area the player is standing in, for the HUD.
    areaName(tx, ty) {
      if (this.cave) {
        const floorLabel = this.cave.floor ? `B${this.cave.floor}F` : '1F';
        return { name: `${this.cave.name} ${floorLabel}`, biome: this.biome[this.idx(tx, ty)], type: BIOMES[this.biome[this.idx(tx, ty)]].hudType, level: this.zoneLevel(tx, ty) };
      }
      const town = this.townAt(tx, ty);
      if (town) return { name: town.name, level: null };
      const biome = this.biome[this.idx(tx, ty)];
      // name đã dịch chỉ để hiển thị; nơi nào cần phân loại thì dùng biome. type: hệ làm ký hiệu vùng trên HUD
      const info = BIOMES[biome] || {};
      return { name: info.label || PG.t('Route'), biome, type: info.hudType, level: this.zoneLevel(tx, ty) };
    }

    // Sinh cảnh quyết định thời tiết ở ô (tx, ty): trong thị trấn là sinh cảnh bao quanh thị trấn (region-builder.js)
    weatherBiomeAt(tx, ty) {
      const town = this.townAt(tx, ty);
      return town ? town.biome : this.biome[this.idx(tx, ty)];
    }

    // Thời tiết của sân khi trận hoang dã bắt đầu lúc này (battle-engine.js WEATHER_RULES), null là trời quang
    battleWeather() {
      return WEATHER[this.weather].battle;
    }

    // Sàn trận đấu hợp với nơi đứng (battle-fx.js THEMES)
    arenaAt(tx, ty) {
      const biome = this.biome[this.idx(tx, ty)];
      return (BIOMES[biome] && BIOMES[biome].arena) || biome;
    }

    // Wild level grows with distance from the starting town.
    zoneLevel(tx, ty) {
      if (this.cave) return this.caveZoneLevel(this.cave.baseLevel, this.cave.floor);
      const d = Math.hypot(tx - this.center.x, ty - this.center.y);
      if (this.region.id === 1) return Math.max(2, Math.min(this.region.maxZone, Math.round(2 + d * 0.5)));
      // Johto: wild levels follow the nearest gym, so the area around each gym suits that gym's challenge.
      let best = null, bd = Infinity;
      this.gymSpots.forEach((g, i) => { const dd = Math.hypot(tx - g.x, ty - g.y); if (dd < bd) { bd = dd; best = i; } });
      if (best === null) return Math.max(2, Math.round(2 + d * 0.3));
      const team = this.gyms[best].team, gymLv = team.reduce((a, [, l]) => a + l, 0) / team.length - 3;
      return Math.max(2, Math.min(this.region.maxZone, Math.round(3 + (gymLv - 3) * (d / (d + bd + 0.001)))));
    }

    // cấp của tầng floor trong hang có cấp ở miệng hang là baseLevel: mỗi tầng sâu hơn mạnh hơn một bậc
    caveZoneLevel(baseLevel, floor) {
      return Math.min(this.region.maxZone, baseLevel + floor * CAVE_FLOOR_LEVEL_STEP);
    }

    // swim: có Pokémon chở người chơi qua nước sâu (game.canSwim); wade: người chơi tự lội được chỗ nước nông
    walkable(tx, ty, swim, wade) {
      const t = this.tile(tx, ty);
      if (t === TILE.WATER) return swim || (wade && this.isShallowWater(tx, ty));
      return !BLOCKED.has(t);
    }

    collides(px, py, r, swim, wade) {
      const x0 = Math.floor((px - r) / T), x1 = Math.floor((px + r) / T);
      const y0 = Math.floor((py - r) / T), y1 = Math.floor((py + r) / T);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!this.walkable(x, y, swim, wade)) return true;
      return false;
    }

    // Ô nước sát bờ (cách đất liền một ô, computeWaterDepth): người lội được, Pokémon không sợ nước cũng xuống được (follower.js)
    isShallowWater(tx, ty) {
      return this.tile(tx, ty) === TILE.WATER && this.depth[this.idx(tx, ty)] === 1;
    }

    // Loài gặp ở sinh cảnh biome, vùng cấp zoneLevel, địa hình terrain ('ground', 'tallgrass', 'water'), theo bảng tỉ lệ của
    // encounter-rules.js (môi trường, địa hình, giờ, thời tiết, vùng, độ hiếm). null ở nơi không có Pokémon hoang dã (thị trấn).
    // Huyền thoại không theo dạng tiến hoá: luôn ở Lv 95-100 (makeWild).
    // (tx, ty): ô gặp, để biết khu và bộ loài của khu (encounter-areas.js)
    pickWildSpecies(biome, zoneLevel, terrain = 'ground', tx = 0, ty = 0) {
      const place = { biome, terrain, zoneLevel, regionId: this.region.id, weather: this.weather, hour: this.hour };
      const rosters = regionRosters[this.region.id], roster = rosters && rosters.get(findAreaKey(this.cave, tx, ty, biome));
      return rollEncounter(findEncounterTable(SPECIES, place, wildLevelBand, PG.SPECIES_HEIGHT_M, roster), this.spawnRng);
    }

    // biome: override the tile's biome (e.g. 'ocean' while swimming); terrain: địa hình chỗ gặp (pickWildSpecies).
    makeWild(tx, ty, biome, terrain) {
      biome = biome || this.biome[this.idx(tx, ty)];
      const zoneLevel = this.zoneLevel(tx, ty);
      const id = this.pickWildSpecies(biome, zoneLevel, terrain, tx, ty);
      if (!id) return null;
      // legendaries are always formidable, wherever they turn up: Lv 95-100
      const [lo, hi] = CONFIG.LEGENDARY_LEVEL;
      const level = SPECIES[id].legendary ? lo + Math.floor(this.spawnRng() * (hi - lo + 1)) : rollWildLevel(zoneLevel, wildLevelBand(id), this.spawnRng);
      // nơi sinh ra quyết định ngoại hình (look-rules.js): hoạ tiết Vivillon, biển Đông của Shellos ở nửa phải bản đồ, áo của Burmy
      return new PG.Pokemon(id, level, { birthPlace: { biome, regionId: this.region.id, east: tx >= this.W / 2 } });
    }

    spawnRoamers() {
      const p = this.player;
      const ptx = p.x / T, pty = p.y / T;
      this.roamers = this.roamers.filter(r => Math.hypot(r.x / T - ptx, r.y / T - pty) < 26);
      let attempts = 0;
      const maxRoamers = this.cave ? CAVE_ROAMERS : ROAMERS;
      while (this.roamers.length < maxRoamers && attempts++ < 40) {
        const ang = this.spawnRng() * Math.PI * 2;
        const dist = 9 + this.spawnRng() * 10;
        const tx = Math.floor(ptx + Math.cos(ang) * dist), ty = Math.floor(pty + Math.sin(ang) * dist);
        if (!this.inBounds(tx, ty) || !this.walkable(tx, ty)) continue;
        const t = this.tile(tx, ty);
        if (this.biome[this.idx(tx, ty)] === 'town' || t === TILE.PATH || t === TILE.BRIDGE || DOORS.has(t) || PASSAGES.has(t)) continue;
        const mon = this.makeWild(tx, ty);
        if (!mon) continue;
        this.roamers.push({ mon, x: (tx + 0.5) * T, y: (ty + 0.5) * T, vx: 0, vy: 0, timer: 0, bob: this.spawnRng() * 6 });
      }
    }

    update(dt, game) {
      this.hour = this.cave ? null : PG.timeOfDay(game.time).phase * 24;   // giờ trong ngày cho loài hoang dã (pickWildSpecies); hang không có ngày đêm
      this.hasLight = !!(this.cave && this.lightBearer(game.state.party));
      const p = this.player;
      p.immune = Math.max(0, p.immune - dt);
      const a = PG.Input.axis();
      const swim = game.canSwim();
      if (p.swimming || p.wading) p.biking = false;
      const speed = p.swimming ? SWIM_SPEED : p.wading ? WADE_SPEED : p.biking ? BIKE_SPEED : WALK_SPEED;
      p.moving = !!(a.x || a.y);
      if (a.x || a.y) {
        const nx = p.x + a.x * speed * dt;
        // không đi xuyên qua người dân (townsfolk.js)
        if (!this.collides(nx, p.y, 11, swim, true) && !this.townsfolk?.blocksPlayer(nx, p.y)) p.x = nx;
        // vướng nước sâu mà không có Pokémon chở: nói cách qua
        else if (!swim && this.tile(Math.floor((nx + a.x * 12) / T), Math.floor(p.y / T)) === TILE.WATER) this.waterHint();
        const ny = p.y + a.y * speed * dt;
        if (!this.collides(p.x, ny, 11, swim, true) && !this.townsfolk?.blocksPlayer(p.x, ny)) p.y = ny;
        else if (!swim && this.tile(Math.floor(p.x / T), Math.floor((ny + a.y * 12) / T)) === TILE.WATER) this.waterHint();
        p.walk += dt * (p.biking ? 14 : 10);
        this.stepT -= dt;
        if (this.stepT <= 0) {
          this.stepT = p.biking ? 0.07 : 0.14;
          const gt = this.tile(Math.floor(p.x / T), Math.floor((p.y + 10) / T));
          const dust = FOOTSTEP_DUST[gt === TILE.GRASS ? groundOf(this.biome[this.idx(Math.floor(p.x / T), Math.floor((p.y + 10) / T))]) : TERRAIN_OF_TILE[gt]];
          if (dust) this.puffs.push({ x: p.x + (Math.random() - 0.5) * 8, y: p.y + 11, vx: -a.x * 20, vy: -6, t: 0.5, max: 0.5, kind: 'dust', col: dust });
          if (gt === TILE.TALL) for (let i = 0; i < 2; i++) this.puffs.push({ x: p.x + (Math.random() - 0.5) * 14, y: p.y + 4, vx: (Math.random() - 0.5) * 50, vy: -40 - Math.random() * 30, t: 0.6, max: 0.6, kind: 'leaf', col: Math.random() < 0.5 ? '#4c9f45' : '#79c55e' });
        }
        if (Math.abs(a.x) > Math.abs(a.y)) p.dir = a.x > 0 ? 'right' : 'left';
        else p.dir = a.y > 0 ? 'down' : 'up';
      }

      const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
      const tIdx = this.idx(tx, ty);
      const t = this.tile(tx, ty);
      // từ bờ bước xuống nước nông thì tự lội; ra chỗ sâu thì cưỡi Pokémon, và cưỡi tiếp qua chỗ nông tới khi lên bờ
      p.swimming = t === TILE.WATER && (p.swimming || !this.isShallowWater(tx, ty));
      p.wading = t === TILE.WATER && !p.swimming;
      this.weather = findWeather(this.weatherBiomeAt(tx, ty), game.time, this.seed, PG.timeOfDay(game.time).period === 'night');
      this.weatherView.update(dt, this.weather);
      this.hintT = Math.max(0, (this.hintT || 0) - dt);
      if (p.swimming) this.swimmer = game.swimmer();

      // Buildings: step onto the door to use it.
      if (DOORS.has(t) || PASSAGES.has(t)) {
        if (!p.onDoor) {
          p.onDoor = true;
          if (PASSAGES.has(t)) { this.usePassage(game, t, tx, ty); return; }
          p.y = (ty + 1.5) * T; // step back out so it doesn't retrigger
          const door = { x: tx, y: ty };   // toà nhà nào: kiểu nhà dân và người dân đang ở trong (interior.js)
          if (t === TILE.DOOR_CENTER) game.enterBuilding('center', door);
          else if (t === TILE.DOOR_MART) game.enterBuilding('mart', door);
          else if (t === TILE.DOOR_LEAGUE) game.enterBuilding('league', door);
          else if (t === TILE.DOOR_HOUSE) game.enterBuilding('house', door);
          else {
            const b = this.buildings.find(b => b.doorX === tx && b.doorY === ty);
            game.enterGym(b.gymIndex);
          }
          return;
        }
      } else p.onDoor = false;

      // Tall grass hidden encounters.
      if (tIdx !== p.lastTile) {
        p.lastTile = tIdx;
        // out on open water: ocean Pokémon, or lake Pokémon on a lake or river
        if (t === TILE.WATER && p.immune <= 0 && Math.random() < 0.06) {
          const swimBiome = this.cave ? 'cavewater' : this.biome[tIdx] === 'water' ? 'water' : 'ocean';
          const mon = this.makeWild(tx, ty, swimBiome, 'water');
          if (mon) { game.startWildBattle(mon, null); return; }
        }
        // trong hang Pokémon ẩn trong bóng tối: bước nào trên nền hang cũng có thể gặp
        if (this.cave && t === TILE.GRASS && p.immune <= 0 && Math.random() < CAVE_ENCOUNTER_CHANCE) {
          const mon = this.makeWild(tx, ty);
          if (mon) { game.startWildBattle(mon, null); return; }
        }
        if ((t === TILE.TALL || t === TILE.MARSH) && p.immune <= 0 && Math.random() < 0.05) {
          const mon = this.makeWild(tx, ty, null, 'tallgrass');
          if (mon) { game.startWildBattle(mon, null); return; }
        }
      }

      if (this.townsfolk) this.townsfolk.update(dt, game);
      followers.update(dt, this, game);   // Pokémon đi theo người chơi (gọi ra từ thanh đội hình)
      this.spawnRoamers();
      this.life.update(dt);
      for (const r of this.roamers) {
        r.bob += dt * 4;
        // đang chơi với con khác hay bị huấn luyện viên bắt (r.play): route-life.js dời nó, không đi lang thang
        if (!r.play) this.wander(r, dt);
        if (p.immune <= 0 && Math.hypot(r.x - p.x, r.y - p.y) < 26) {
          this.roamers = this.roamers.filter(o => o !== r);
          game.startWildBattle(r.mon, r);
          return;
        }
      }
    }

    wander(r, dt) {
      r.timer -= dt;
      if (r.timer <= 0) {
        r.timer = 1 + Math.random() * 2.5;
        if (Math.random() < 0.35) { r.vx = 0; r.vy = 0; }
        else {
          const ang = Math.random() * Math.PI * 2;
          r.vx = Math.cos(ang) * 50; r.vy = Math.sin(ang) * 50;
        }
      }
      const nx = r.x + r.vx * dt, ny = r.y + r.vy * dt;
      const ntx = Math.floor(nx / T), nty = Math.floor(ny / T);
      const nt = this.tile(ntx, nty);
      if (this.walkable(ntx, nty) && this.biome[this.idx(ntx, nty)] !== 'town' && nt !== TILE.PATH) { r.x = nx; r.y = ny; }
      else r.timer = 0;
    }

    // Miệng hang, lối ra và thang trong hang: game đổi sang tầng hang khác hoặc ra lại ngoài trời (bootstrap.js)
    usePassage(game, t, tx, ty) {
      if (!this.cave) {
        this.player.y = (ty + 1.5) * T;   // lúc ra khỏi hang thì đứng trước miệng hang
        game.enterCave(this.caves.find(c => c.x === tx && c.y === ty), 0, 'entry');
      } else if (t === TILE.CAVE) game.leaveCave();
      else if (t === TILE.LADDER_DOWN) game.enterCave(this.cave, this.cave.floor + 1, 'entry');
      else game.enterCave(this.cave, this.cave.floor - 1, 'fromBelow');
    }

    // Người dân đang đi ngoài phố: Pokémon đi theo người chơi (follower.js) né họ
    findBodies() { return this.townsfolk ? this.townsfolk.findStreetPeople() : []; }

    // Pokémon trong đội soi sáng hang: con hệ Lửa hoặc Điện đầu tiên chưa ngất, hoặc undefined
    lightBearer(party) {
      return party.find(m => !m.fainted && m.types.some(type => LIGHT_TYPES.has(type)));
    }

    // Ánh sáng lúc time: ngoài trời theo giờ trong ngày (PG.timeOfDay), trong hang luôn tối, tầng càng sâu càng tối
    lightingAt(time) {
      if (!this.cave) return PG.timeOfDay(time);
      return { ...PG.timeOfDay(time), dark: CAVE_DARKNESS + this.cave.floor * CAVE_DARKNESS_PER_FLOOR, warm: 0, period: 'night', ...TIME_OF_DAY.night };
    }

    // Vật đứng trên ô (cây, tảng đá, pha lê), vẽ xen theo chiều sâu với nhân vật; null nếu ô phẳng
    tileStander(ctx, t, x, y) {
      if (t === TILE.TREE) return () => this.drawTree(ctx, x, y);
      if (t === TILE.BOULDER) return () => this.drawBoulder(ctx, x, y);
      if (t === TILE.CRYSTAL) return () => this.drawCrystal(ctx, x, y);
      return null;
    }

    // ---------- rendering ----------
    draw(ctx, vw, vh, time) {
      this.view25 = PG.VIEW.d25;
      if (this.view25) return this.draw25(ctx, vw, vh, time);
      const p = this.player;
      const camX = Math.round(Math.max(0, Math.min(this.W * T - vw, p.x - vw / 2)));
      const camY = Math.round(Math.max(0, Math.min(this.H * T - vh, p.y - vh / 2)));
      this.cam = { x: camX, y: camY };
      const x0 = Math.max(0, Math.floor(camX / T) - 1), y0 = Math.max(0, Math.floor(camY / T) - 1);
      const x1 = Math.min(this.W - 1, Math.ceil((camX + vw) / T)), y1 = Math.min(this.H - 1, Math.ceil((camY + vh) / T) + 1);

      ctx.save();
      ctx.imageSmoothingEnabled = false;   // gạch pixel art: phóng to giữ cạnh sắc
      ctx.translate(-camX, -camY);
      // Mặt đất vẽ sẵn theo từng khối CHUNK x CHUNK ô: mỗi ô autotile tốn 5 lần vẽ ảnh, vẽ lại cả màn mỗi khung hình quá nặng trên điện thoại
      const C = CHUNK * T;
      for (let cy = Math.floor(y0 / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++) {
        for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) ctx.drawImage(this.groundChunk(cx, cy), cx * C, cy * C);
      }
      this.drawWaterGlints(ctx, x0, y0, x1, y1, time);

      // Everything with height is depth-sorted by its base y.
      const ents = [];
      for (let y = y0; y <= y1 + 1 && y < this.H; y++) {
        for (let x = x0; x <= x1; x++) {
          const draw = this.tileStander(ctx, this.tile(x, y), x, y);
          if (draw) ents.push({ y: (y + 1) * T, draw });
        }
      }
      for (const c of this.caves) ents.push({ y: (c.y + 1) * T, draw: () => this.drawCaveMouth(ctx, c) });
      for (const b of this.buildings) {
        if ((b.x + b.w) * T < camX - 40 || b.x * T > camX + vw + 40 || (b.y + b.h) * T < camY - 40 || b.y * T > camY + vh + 80) continue;
        ents.push({ y: (b.y + b.h) * T, draw: () => this.drawBuilding(ctx, b) });
      }
      const tod = this.lightingAt(time);
      for (const l of this.lamps) {
        if (l.x < camX - 40 || l.x > camX + vw + 40 || l.y < camY - 80 || l.y > camY + vh + 40) continue;
        ents.push({ y: l.y + 4, draw: () => this.drawLamp(ctx, l.x, l.y) });
      }
      for (const r of this.roamers) ents.push({ y: r.y + 12, draw: () => this.drawRoamer(ctx, r, time) });
      for (const e of this.life.findEntities(ctx)) ents.push({ y: e.footY, draw: e.draw });
      for (const person of this.townsfolk ? this.townsfolk.findStreetPeople() : []) ents.push({ y: person.y + 12, draw: () => this.townsfolk.drawPerson(ctx, person) });
      for (const member of followers.findVisible(this)) ents.push({ y: member.y + 12, draw: () => member.draw(ctx) });
      ents.push({ y: p.y + 12, draw: () => this.drawPlayerInPlace(ctx, time) });
      ents.sort((a, b) => a.y - b.y);
      for (const e of ents) e.draw();

      this.drawPuffs(ctx, time);
      this.drawCritters(ctx, camX, camY, vw, vh, time, tod);
      this.drawClouds(ctx, camX, camY, vw, vh, time);
      ctx.restore();
      followers.drawEffects(ctx, this);   // bóng, tia thu về: trên toạ độ màn hình như toScreen
      this.life.drawEffects(ctx);
      this.drawLighting(ctx, camX, camY, vw, vh, time, tod);
      this.weatherView.draw(ctx, vw, vh, this.cam, time, tod.dark);
    }

    // ---------- 2.5D view ----------
    // The ground is a tilted plane: rows further away shrink toward a horizon above the screen and are
    // foreshortened. Trees, buildings, lamps and characters stand upright on it, scaled by distance.
    // Gameplay is unchanged: everything still lives on the same flat tile map.
    setupView(vw, vh) {
      const Ys = vh * 0.6, Yh = -1.63 * Ys, Hgt = Ys - Yh, D = Hgt / 0.72;   // 0.72 = ground squash at the player
      const sTop = -Yh / Hgt, sBot = (vh - Yh) / Hgt;
      const ahead = D * (1 / sTop - 1), behind = D * (1 - 1 / sBot);
      const p = this.player, half = vw / 2;
      const fx = Math.max(half, Math.min(this.W * T - half, p.x));
      const fz = Math.max(ahead * 0.55, Math.min(this.H * T - behind, p.y));
      this.view = { vw, vh, Yh, Hgt, D, fx, fz, sTop, ahead, behind };
    }

    // World point on the ground -> screen position and scale.
    project(wx, wy) {
      const v = this.view, s = v.D / (v.D + v.fz - wy);
      return { x: v.vw / 2 + (wx - v.fx) * s, y: v.Yh + v.Hgt * s, s };
    }

    // Screen position (and scale) of a world point, in whichever view is active. hgt lifts it off the ground.
    toScreen(wx, wy, hgt = 0) {
      if (!this.view25) return { x: wx - this.cam.x, y: wy - hgt - this.cam.y, s: 1 };
      const p = this.project(wx, wy); p.y -= hgt * p.s; return p;
    }

    // Run draw() so that world point (x, y) lands on its projected spot, standing upright and scaled.
    standAt(ctx, x, y, draw) {
      if (!this.view25) return draw();
      const pr = this.project(x, y);
      if (pr.s <= 0) return;
      ctx.save(); ctx.translate(pr.x, pr.y); ctx.scale(pr.s, pr.s); ctx.translate(-x, -y); draw(); ctx.restore();
    }

    // One cached canvas of flat ground (static: water sparkles are drawn on top each frame).
    // Drawn in flat colours until the tile sheet has loaded, then redrawn once with the tiles.
    groundChunk(cx, cy) {
      const chunks = this.chunks || (this.chunks = new Map());
      const key = cx + ',' + cy;
      let c = chunks.get(key);
      if (c) { chunks.delete(key); chunks.set(key, c); }   // keep the map in least-recently-used order
      else {
        c = { cv: document.createElement('canvas'), tiled: null };
        c.cv.width = c.cv.height = CHUNK * T;
        chunks.set(key, c);
        if (chunks.size > 72) chunks.delete(chunks.keys().next().value);
      }
      const tiled = isTileSheetReady();
      if (c.tiled !== tiled) {
        const g = c.cv.getContext('2d'), C = CHUNK * T;
        g.imageSmoothingEnabled = false;
        g.save(); g.translate(-cx * C, -cy * C);
        for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) this.drawGround(g, x, y, tiled);
        g.restore();
        c.tiled = tiled;
      }
      return c.cv;
    }

    draw25(ctx, vw, vh, time) {
      this.setupView(vw, vh);
      const v = this.view, p = this.player;
      const halfTop = vw / 2 / v.sTop + T;
      const gx0 = Math.floor((v.fx - halfTop) / T) * T, gx1 = Math.ceil((v.fx + halfTop) / T) * T;
      const gy0 = Math.floor((v.fz - v.ahead) / T - 1) * T, gy1 = Math.ceil((v.fz + v.behind) / T + 1) * T;
      this.cam = { x: gx0, y: gy0 };

      // flat ground, composed from cached chunks...
      const G = this.groundCanvas || (this.groundCanvas = document.createElement('canvas'));
      if (G.width < gx1 - gx0 || G.height < gy1 - gy0) { G.width = Math.max(G.width, gx1 - gx0); G.height = Math.max(G.height, gy1 - gy0); }
      const g = G.getContext('2d'), C = CHUNK * T;
      g.imageSmoothingEnabled = false;
      for (let cy = Math.floor(gy0 / C); cy <= Math.floor((gy1 - 1) / C); cy++)
        for (let cx = Math.floor(gx0 / C); cx <= Math.floor((gx1 - 1) / C); cx++)
          g.drawImage(this.groundChunk(cx, cy), cx * C - gx0, cy * C - gy0);
      g.save(); g.translate(-gx0, -gy0);
      this.drawWaterGlints(g, gx0 / T, gy0 / T, gx1 / T, gy1 / T, time);
      g.restore();
      // ...painted onto the screen as a tilted plane, a thin band of rows at a time
      const band = 2;
      for (let sy = 0; sy < vh; sy += band) {
        const s0 = (sy - v.Yh) / v.Hgt, s1 = (sy + band - v.Yh) / v.Hgt;
        const w0 = v.fz + v.D - v.D / s0, w1 = v.fz + v.D - v.D / s1, half = vw / (s0 + s1);
        ctx.drawImage(G, v.fx - half - gx0, w0 - gy0, half * 2, w1 - w0, 0, sy, vw, band + 0.6);
      }

      // everything with height stands up, sorted far to near
      const ents = [];
      const onScreen = (ax, ay, w, h) => { const pr = this.project(ax, ay); return pr.s > 0 && pr.x > -w * pr.s && pr.x < vw + w * pr.s && pr.y > -8 && pr.y - h * pr.s < vh; };
      for (let y = gy0 / T; y < gy1 / T + 2; y++) {
        for (let x = gx0 / T; x < gx1 / T; x++) {
          const draw = this.tileStander(ctx, this.tile(x, y), x, y);
          if (!draw) continue;
          const ax = (x + 0.5) * T, ay = (y + 1) * T;
          if (!onScreen(ax, ay, 40, 70)) continue;
          ents.push({ ax, ay, draw });
        }
      }
      for (const c of this.caves) {
        const ax = (c.x + 0.5) * T, ay = (c.y + 1) * T;
        if (onScreen(ax, ay, 40, 40)) ents.push({ ax, ay, draw: () => this.drawCaveMouth(ctx, c) });
      }
      for (const b of this.buildings) {
        const ax = (b.x + b.w / 2) * T, ay = (b.y + b.h) * T;
        if (onScreen(ax, ay, b.w * T, b.h * T + 20)) ents.push({ ax, ay, draw: () => this.drawBuilding(ctx, b) });
      }
      const tod = this.lightingAt(time);
      for (const l of this.lamps) if (onScreen(l.x, l.y, 20, 45)) ents.push({ ax: l.x, ay: l.y + 3, draw: () => this.drawLamp(ctx, l.x, l.y) });
      for (const r of this.roamers) if (onScreen(r.x, r.y, 60, 80)) ents.push({ ax: r.x, ay: r.y + 8, draw: () => this.drawRoamer(ctx, r, time) });
      for (const e of this.life.findEntities(ctx)) if (onScreen(e.x, e.footY, 60, 80)) ents.push({ ax: e.x, ay: e.footY, draw: e.draw });
      for (const person of this.townsfolk ? this.townsfolk.findStreetPeople() : []) {
        if (onScreen(person.x, person.y, 30, 60)) ents.push({ ax: person.x, ay: person.y + 12, draw: () => this.townsfolk.drawPerson(ctx, person) });
      }
      for (const member of followers.findVisible(this)) if (onScreen(member.x, member.y, 60, 80)) ents.push({ ax: member.x, ay: member.y + 8, draw: () => member.draw(ctx) });
      ents.push({ ax: p.x, ay: p.y + 12, draw: () => this.drawPlayerInPlace(ctx, time) });
      ents.sort((a, b) => a.ay - b.ay);
      ctx.imageSmoothingEnabled = false;
      for (const e of ents) this.standAt(ctx, e.ax, e.ay, e.draw);
      followers.drawEffects(ctx, this);
      this.life.drawEffects(ctx);
      ctx.imageSmoothingEnabled = true;   // ánh sáng và sương phía sau cần làm mờ

      this.drawPuffs(ctx, time);
      this.drawCritters(ctx, gx0, gy0, gx1 - gx0, gy1 - gy0, time, tod);
      this.drawClouds(ctx, gx0, gy0, gx1 - gx0, gy1 - gy0, time);
      // distance haze: the far rows fade into the sky (không có trời trong hang)
      if (!this.cave) {
        const hz = ctx.createLinearGradient(0, 0, 0, vh * 0.32);
        hz.addColorStop(0, `rgba(205,228,250,${0.42 * (1 - tod.dark)})`); hz.addColorStop(1, 'rgba(205,228,250,0)');
        ctx.fillStyle = hz; ctx.fillRect(0, 0, vw, vh * 0.32);
      }
      this.drawLighting(ctx, gx0, gy0, vw, vh, time, tod);
      this.weatherView.draw(ctx, vw, vh, { x: v.fx, y: v.fz }, time, tod.dark);
    }

    // ---------- atmosphere ----------
    drawLamp(ctx, x, y) {
      if (isTileSheetReady()) drawSpriteAtFoot(ctx, LAMP_SPRITE, x, y + 2);
    }

    drawPuffs(ctx, time) {
      const dt = Math.min(0.05, time - (this.lastFxTime ?? time)); this.lastFxTime = time;
      for (const f of this.puffs) {
        f.t -= dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.kind === 'leaf') f.vy += 160 * dt;
        const k = Math.max(0, f.t / f.max);
        this.standAt(ctx, f.x, f.y, () => {
          ctx.globalAlpha = k * 0.8;
          ctx.fillStyle = f.col;
          if (f.kind === 'dust') { ctx.beginPath(); ctx.arc(f.x, f.y, 3 + (1 - k) * 5, 0, Math.PI * 2); ctx.fill(); }
          else { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(time * 8 + f.x); ctx.fillRect(-2.5, -1, 5, 2); ctx.restore(); }
        });
      }
      ctx.globalAlpha = 1;
      this.puffs = this.puffs.filter(f => f.t > 0);
    }

    // Butterflies over meadows, falling leaves in forests, fireflies at night. Stateless: each
    // ~6x6-tile cell may own one critter whose path is a function of time, so nothing needs updating.
    drawCritters(ctx, camX, camY, vw, vh, time, tod) {
      if (this.cave || ROUGH_WEATHER.has(this.weather)) return;
      const C = 6 * T;
      const cx0 = Math.floor(camX / C) - 1, cy0 = Math.floor(camY / C) - 1;
      const cx1 = Math.floor((camX + vw) / C) + 1, cy1 = Math.floor((camY + vh) / C) + 1;
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const h = hash2(cx, cy, 31);
        if (h < 0.35) continue;
        const bx = (cx + 0.2 + hash2(cx, cy, 5) * 0.6) * C, by = (cy + 0.2 + hash2(cx, cy, 9) * 0.6) * C;
        const tx = Math.floor(bx / T), ty = Math.floor(by / T);
        if (!this.inBounds(tx, ty)) continue;
        const biome = this.biome[this.idx(tx, ty)], tile = this.tile(tx, ty);
        if (tile === TILE.WATER || biome === 'town') continue;
        const ph = h * 100;
        if (tod.dark > 0.2) {
          // fireflies
          for (let i = 0; i < 3; i++) {
            const x = bx + Math.sin(time * 0.7 + ph + i * 2) * 40 + Math.sin(time * 1.9 + i) * 10, y = by + Math.cos(time * 0.6 + ph + i) * 30;
            const a = (0.5 + 0.5 * Math.sin(time * 3 + ph + i * 1.7)) * Math.min(1, tod.dark * 2);
            this.standAt(ctx, x, y + 20, () => {
              const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
              g.addColorStop(0, `rgba(230,255,140,${a})`); g.addColorStop(1, 'rgba(230,255,140,0)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
            });
          }
        } else if ((biome === 'forest' || biome === 'deepforest') && h > 0.55) {
          // a falling leaf drifting down through the cell
          const k = ((time * 0.12 + h) % 1);
          const x = bx + Math.sin(time * 1.5 + ph) * 18, y = by - 60 + k * 140;
          this.standAt(ctx, x, by + 80, () => {
            ctx.globalAlpha = Math.min(1, (1 - k) * 3) * 0.9;
            ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(time * 2 + ph));
            ctx.fillStyle = h > 0.8 ? '#d9822b' : '#c9a227'; ctx.beginPath(); ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore(); ctx.globalAlpha = 1;
          });
        } else if (biome === 'grass' || biome === 'water') {
          // butterfly: lazy figure-of-eight with flapping wings
          const x = bx + Math.sin(time * 0.5 + ph) * 50, y = by + Math.sin(time * 1.0 + ph) * 22 - 14;
          const flap = Math.abs(Math.sin(time * 14 + ph)) * 4 + 1;
          const col = ['#ffd23f', '#ff9ec7', '#ffffff', '#9fd0ff'][Math.floor(h * 40) % 4];
          this.standAt(ctx, x, y + 18, () => {
            ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(x, y + 18, 3, 1.2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.ellipse(x - flap / 2 - 1, y, flap / 2 + 0.5, 3, -0.3, 0, Math.PI * 2); ctx.ellipse(x + flap / 2 + 1, y, flap / 2 + 0.5, 3, 0.3, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#333'; ctx.fillRect(x - 0.5, y - 2.5, 1, 5);
          });
        }
      }
    }

    // Time-of-day overlay: tinted darkness with holes cut out for lights (you, doors, lamps).
    drawLighting(ctx, camX, camY, vw, vh, time, tod) {
      if (tod.warm > 0.01) {
        ctx.fillStyle = `rgba(255,140,60,${tod.warm})`;
        ctx.globalCompositeOperation = 'soft-light'; ctx.fillRect(0, 0, vw, vh);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (tod.dark < 0.02) return;
      const lc = this.lightCanvas || (this.lightCanvas = document.createElement('canvas'));
      const W = Math.ceil(vw / 2), H = Math.ceil(vh / 2); // half resolution is plenty for soft light
      if (lc.width !== W || lc.height !== H) { lc.width = W; lc.height = H; }
      const g = lc.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      g.fillStyle = `rgba(${this.cave ? CAVE_SHADE : NIGHT_SHADE},${tod.dark})`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-out';
      const light = (wx, wy, r, a, hgt = 0) => {
        const sp = this.toScreen(wx, wy, hgt), x = sp.x / 2, y = sp.y / 2, rr = r * sp.s / 2;
        if (x < -rr || y < -rr || x > W + rr || y > H + rr) return;
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
      };
      const p = this.player;
      const playerLight = !this.cave ? PLAYER_LIGHT_RADIUS : this.hasLight ? CAVE_BRIGHT_LIGHT_RADIUS : CAVE_DIM_LIGHT_RADIUS;
      light(p.x, p.y + 12, playerLight, 0.85, 18);
      for (const member of followers.findVisible(this)) if (this.lightBearer([member.mon])) light(member.x, member.y, FOLLOWER_LIGHT_RADIUS, 0.85);
      for (const l of this.lamps) light(l.x, l.y, 130, 0.9, LAMP_HEAD_HEIGHT);
      for (const b of this.buildings) light((b.doorX + 0.5) * T, (b.doorY + 0.6) * T, 90, 0.7);
      for (const r of this.roamers) if (r.mon.data.legendary) light(r.x, r.y + 8, 110, 0.8, 14);
      const lava = this.tilesNear(p, TILE.LAVA, true);
      for (const [x, y] of lava) light((x + 0.5) * T, (y + 0.5) * T, LAVA_LIGHT_RADIUS, LAVA_LIGHT_STRENGTH);
      const crystals = this.cave ? this.tilesNear(p, TILE.CRYSTAL) : [];
      for (const [x, y] of crystals) light((x + 0.5) * T, (y + 0.5) * T, CRYSTAL_LIGHT_RADIUS, 0.55);
      if (this.cave) for (const [x, y] of this.tilesNear(p, TILE.CAVE)) light((x + 0.5) * T, (y + 1) * T, DAYLIGHT_RADIUS, 0.95);
      ctx.drawImage(lc, 0, 0, vw, vh);
      // warm glow around lamp heads
      ctx.globalCompositeOperation = 'lighter';
      for (const l of this.lamps) {
        const sp = this.toScreen(l.x, l.y, LAMP_HEAD_HEIGHT), x = sp.x, y = sp.y, R = 40 * sp.s;
        if (sp.s <= 0 || x < -60 || y < -60 || x > vw + 60 || y > vh + 60) continue;
        const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, `rgba(255,200,110,${0.5 * tod.dark})`); gr.addColorStop(1, 'rgba(255,200,110,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
      }
      // quầng màu toả ra từ các ô: đỏ cam trên dung nham, xanh lam quanh pha lê
      const glow = (tiles, radius, rgb, strength) => {
        for (const [x, y] of tiles) {
          const sp = this.toScreen((x + 0.5) * T, (y + 0.5) * T), R = radius * sp.s;
          if (sp.s <= 0 || sp.x < -R || sp.y < -R || sp.x > vw + R || sp.y > vh + R) continue;
          const gr = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R);
          gr.addColorStop(0, `rgba(${rgb},${strength * tod.dark})`); gr.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sp.x, sp.y, R, 0, Math.PI * 2); ctx.fill();
        }
      };
      glow(lava, LAVA_LIGHT_RADIUS * 0.6, '255,120,50', 0.35);
      glow(crystals, CRYSTAL_LIGHT_RADIUS * 0.5, '110,200,255', 0.5);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Ô loại tile quanh người chơi (trong LAVA_LIGHT_RANGE ô), cho ánh sáng trong bóng tối. sparse: cách một ô lấy một ô
    // (dung nham liền mảng: đủ sáng mà đỡ tốn)
    tilesNear(p, tile, sparse = false) {
      const cx = Math.floor(p.x / T), cy = Math.floor(p.y / T), out = [];
      for (let y = cy - LAVA_LIGHT_RANGE; y <= cy + LAVA_LIGHT_RANGE; y++) {
        for (let x = cx - LAVA_LIGHT_RANGE; x <= cx + LAVA_LIGHT_RANGE; x++) {
          if ((!sparse || (x + y) % 2 === 0) && this.inBounds(x, y) && this.tile(x, y) === tile) out.push([x, y]);
        }
      }
      return out;
    }

    variant(x, y) { return hash2(x, y, 7); }

    // Mặt đất một ô, ba lớp: cỏ nền, đất nền của sinh cảnh (tuyết, tro, cát, đá: liền nhau theo sinh cảnh, mép mờ vào cỏ ở ranh giới),
    // rồi địa hình của chính ô đó. tiled=false: ảnh gạch chưa nạp xong (hoặc nạp lỗi) thì tô màu phẳng.
    drawGround(ctx, x, y, tiled) {
      const t = this.tile(x, y);
      const px = x * T, py = y * T;
      const ground = groundOf(this.biome[this.idx(x, y)]);
      if (!tiled) {
        ctx.fillStyle = this.flatColor(x, y);
        ctx.fillRect(px, py, T, T);
        return;
      }
      // cỏ nền dưới mọi ô: mép cát, đường, đá, bờ nước trong bộ gạch mờ dần vào cỏ
      drawTile(ctx, this.grassTileAt(x, y), px, py);
      if (ground) {
        const joins = TERRAIN_JOINS[ground];
        drawAutotile(ctx, AUTOTILES[ground], px, py, (dx, dy) => this.groundAt(x + dx, y + dy) === ground || joins.has(this.tile(x + dx, y + dy)));
      }
      const terrain = t === TILE.CAVE_WALL ? BIOMES[this.biomeNear(x, y)].wall : TERRAIN_OF_TILE[t];
      if (terrain && terrain !== ground) {
        const joins = TERRAIN_JOINS[terrain];
        drawAutotile(ctx, AUTOTILES[terrain], px, py, (dx, dy) => joins.has(this.tile(x + dx, y + dy)));
      }
      if (this.isShallowWater(x, y)) { ctx.fillStyle = SHALLOW_WATER_TINT; ctx.fillRect(px, py, T, T); }
      if (t === TILE.BRIDGE) this.drawBridge(ctx, x, y, px, py);
      else if (t === TILE.TALL) drawTile(ctx, this.tallGrassTileAt(x, y), px, py);
      else if (t === TILE.LADDER_DOWN || t === TILE.LADDER_UP) this.drawLadder(ctx, t, px, py);
      else if (t === TILE.CAVE && this.cave) this.drawDaylight(ctx, px, py);
    }

    // Sinh cảnh của ô gần nhất trong bản đồ: vật ngoài rìa (2.5D nhìn thấy) vẽ theo sinh cảnh bên trong
    biomeNear(x, y) {
      return this.biome[this.idx(Math.min(this.W - 1, Math.max(0, x)), Math.min(this.H - 1, Math.max(0, y)))];
    }

    // Thang trong hang: xuống là hố tối có đầu thang nhô lên, lên là thang dựng dẫn vào lỗ tối phía trên
    drawLadder(ctx, t, px, py) {
      const [lx, ly, lw] = LADDER_PIECE;
      ctx.fillStyle = '#0b0806';
      if (t === TILE.LADDER_DOWN) {
        ctx.beginPath(); ctx.ellipse(px + T / 2, py + T / 2 + 2, 14, 11, 0, 0, Math.PI * 2); ctx.fill();
        drawSheetRect(ctx, [lx, ly, lw, 12], px, py + 4);
      } else {
        ctx.beginPath(); ctx.ellipse(px + T / 2, py + 6, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
        drawSheetRect(ctx, [lx, ly, lw, 26], px, py + 6);
      }
    }

    // Lối ra trong hang: ánh sáng ban ngày hắt vào từ phía dưới
    drawDaylight(ctx, px, py) {
      const light = ctx.createLinearGradient(0, py, 0, py + T);
      light.addColorStop(0, 'rgba(255,244,214,0)'); light.addColorStop(1, 'rgba(255,244,214,0.8)');
      ctx.fillStyle = light; ctx.fillRect(px, py, T, T);
    }

    // Đất nền của sinh cảnh ở ô (x, y); ngoài bản đồ coi như liền với ô bên cạnh để không vẽ mép ở rìa
    groundAt(x, y) {
      return this.inBounds(x, y) ? groundOf(this.biome[this.idx(x, y)]) : undefined;
    }

    // Màu phẳng của một ô: màu loại ô, riêng ô cỏ, cỏ cao, cây lấy màu đất nền của sinh cảnh (tuyết, tro...)
    flatColor(x, y) {
      const t = this.tile(x, y), ground = groundOf(this.biome[this.idx(x, y)]);
      return ground && (t === TILE.GRASS || t === TILE.TALL || t === TILE.TREE) ? GROUND_COLOR[ground] : TILE_COLOR[t];
    }

    tallGrassTileAt(x, y) {
      const info = BIOMES[this.biome[this.idx(x, y)]];
      return GROUND_TILES[(info && info.tallGrass) || 'tallGrass'];
    }

    // Cỏ nền: phần lớn trơn, thỉnh thoảng một búi cỏ; đồng cỏ có ô hoa, bãi cỏ trong thị trấn nhiều hoa hơn.
    grassTileAt(x, y) {
      const h = this.variant(x, y), biome = this.biome[this.idx(x, y)];
      if (h < (FLOWER_SHARE[biome] || 0)) return GROUND_TILES.grassFlowers;
      if (h > 0.9) return GROUND_TILES.grassTuft;
      return GROUND_TILES.grass;
    }

    // Lấp lánh trên mặt nước sâu, vẽ mỗi khung hình đè lên mặt đất đã cache.
    drawWaterGlints(ctx, x0, y0, x1, y1, time) {
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.H - 1, y1); y++) {
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.W - 1, x1); x++) {
          const i = this.idx(x, y);
          if (this.tiles[i] === TILE.LAVA) { this.drawLavaGlow(ctx, x, y, time); continue; }
          if (this.tiles[i] !== TILE.WATER || this.depth[i] < 2) continue;
          const gv = hash2(x, y, 13);
          if (gv <= 0.78) continue;
          const tw = Math.pow(Math.max(0, Math.sin(time * 2.6 + gv * 40)), 6);
          if (tw <= 0.05) continue;
          const gx = x * T + 6 + gv * 20, gy = y * T + 8 + (gv * 53 % 1) * 16;
          ctx.fillStyle = `rgba(255,255,255,${tw * 0.9})`;
          ctx.beginPath(); ctx.moveTo(gx, gy - 3); ctx.lineTo(gx + 1, gy); ctx.lineTo(gx, gy + 3); ctx.lineTo(gx - 1, gy); ctx.closePath(); ctx.fill();
          ctx.fillRect(gx - 3, gy - 0.5, 6, 1);
        }
      }
    }

    // Dung nham sủi bọt: vài đốm sáng phồng lên rồi vỡ, mỗi ô một nhịp riêng.
    drawLavaGlow(ctx, x, y, time) {
      const gv = hash2(x, y, 19);
      if (gv <= 0.6) return;
      const k = (time * 0.5 + gv * 7) % 1;   // vòng đời một bọt: phồng to dần rồi tắt
      const gx = x * T + 8 + gv * 16, gy = y * T + 8 + (gv * 37 % 1) * 16;
      ctx.fillStyle = `rgba(255,226,120,${(1 - k) * 0.85})`;
      ctx.beginPath(); ctx.arc(gx, gy, 1.5 + k * 3, 0, Math.PI * 2); ctx.fill();
    }

    // Cầu gỗ: ván nằm ngang cho cầu đi dọc, xoay 90° cho cầu đi ngang; viền tối ở phía giáp nước.
    drawBridge(ctx, x, y, px, py) {
      const vertical = this.tile(x, y - 1) === TILE.BRIDGE || this.tile(x, y + 1) === TILE.BRIDGE || this.tile(x, y - 1) === TILE.PATH;
      if (vertical) drawTile(ctx, GROUND_TILES.bridgeDeck, px, py);
      else {
        ctx.save();
        ctx.translate(px + T / 2, py + T / 2); ctx.rotate(Math.PI / 2);
        drawTile(ctx, GROUND_TILES.bridgeDeck, -T / 2, -T / 2);
        ctx.restore();
      }
      ctx.fillStyle = '#4a2d14';
      if (vertical) {
        if (this.tile(x - 1, y) === TILE.WATER) ctx.fillRect(px, py, 3, T);
        if (this.tile(x + 1, y) === TILE.WATER) ctx.fillRect(px + T - 3, py, 3, T);
      } else {
        if (this.tile(x, y - 1) === TILE.WATER) ctx.fillRect(px, py, T, 3);
        if (this.tile(x, y + 1) === TILE.WATER) ctx.fillRect(px, py + T - 3, T, 3);
      }
    }

    // Búi cỏ cao đã nằm trong mặt đất (drawGround); đây vẽ lại nửa dưới đè lên chân ai đang đứng trong cỏ.
    drawTallGrass(ctx, px, py) {
      if (isTileSheetReady()) drawTallGrassFront(ctx, this.tallGrassTileAt(px / T, py / T), px, py);
    }

    drawTree(ctx, x, y) {
      const footX = (x + 0.5) * T, footY = (y + 1) * T;
      if (!isTileSheetReady()) {
        ctx.fillStyle = this.biome[this.idx(x, y)] === 'snow' ? '#9fb8c8' : TILE_COLOR[TILE.TREE];
        ctx.beginPath(); ctx.arc(footX, footY - T * 0.6, T * 0.55, 0, Math.PI * 2); ctx.fill();
        return;
      }
      drawSpriteAtFoot(ctx, this.treeSpriteAt(x, y), footX, footY);
    }

    // Loại cây theo sinh cảnh (BIOMES trees): đồng cỏ cây tròn nhỏ xen thông, rừng cây lá rộng xen cây thay lá, núi thông nhỏ,
    // tuyết cây phủ tuyết, bãi biển cây cọ, sa mạc xương rồng, đầm lầy và núi lửa cây chết. Cùng loại mọc thành cụm 4x4 ô để rừng không lốm đốm màu.
    treeSpriteAt(x, y) {
      const h = this.variant(x, y), info = BIOMES[this.biomeNear(x, y)];
      let group = TREE_SPRITES[(info && info.trees) || 'meadow'];
      if (group === TREE_SPRITES.meadow && h > 0.93) group = TREE_SPRITES.pine;
      else if (group === TREE_SPRITES.forest && hash2(x >> 2, y >> 2, 17) > 0.9) group = TREE_SPRITES.autumn;
      return group[Math.floor(hash2(x >> 2, y >> 2, 21) * group.length)];
    }

    drawBoulder(ctx, x, y) {
      if (!isTileSheetReady()) return;   // mặt đất màu phẳng đã đánh dấu ô đá
      const sprites = this.cave ? CAVE_ROCK_SPRITES[BIOMES[this.biomeNear(x, y)].rocks] : BOULDER_SPRITES;
      drawSpriteAtFoot(ctx, sprites[Math.floor(this.variant(x, y) * sprites.length)], (x + 0.5) * T, (y + 1) * T);
    }

    drawCrystal(ctx, x, y) {
      if (!isTileSheetReady()) return;
      drawSpriteAtFoot(ctx, CRYSTAL_SPRITES[Math.floor(this.variant(x, y) * CRYSTAL_SPRITES.length)], (x + 0.5) * T, (y + 1) * T);
    }

    // Miệng hang ngoài trời (map.caves): đứng trên ô hang, vào là tới tầng đầu của hang
    drawCaveMouth(ctx, cave) {
      const footX = (cave.x + 0.5) * T, footY = (cave.y + 1) * T;
      if (isTileSheetReady()) drawSpriteAtFoot(ctx, CAVE_MOUTH_SPRITES[cave.theme] || CAVE_MOUTH_SPRITES.rock, footX, footY);
      else { ctx.fillStyle = TILE_COLOR[TILE.CAVE]; ctx.beginPath(); ctx.arc(footX, footY - T / 2, T / 2, 0, Math.PI * 2); ctx.fill(); }
    }

    drawBuilding(ctx, b) {
      const centerX = (b.x + b.w / 2) * T, bottomY = (b.y + b.h) * T;
      const sprite = b.kind === 'house' ? HOUSE_SPRITES[Math.floor(hash2(b.x, b.y, 29) * HOUSE_SPRITES.length)] : BUILDING_SPRITES[b.kind];
      if (isTileSheetReady()) drawBuildingSprite(ctx, sprite, centerX, bottomY);
      else { ctx.fillStyle = TILE_COLOR[TILE.BUILDING]; ctx.fillRect(b.x * T, b.y * T, b.w * T, b.h * T); }
      // Poké Center và Mart đã có biển hiệu trong ảnh; gym và League cần biển tên để phân biệt
      if (b.kind !== 'gym' && b.kind !== 'league') return;
      const label = b.kind === 'gym' ? this.gyms[b.gymIndex].name.toUpperCase() : 'POKéMON LEAGUE';
      ctx.font = 'bold 11px system-ui, sans-serif';
      const plateWidth = ctx.measureText(label).width + 14, plateY = (b.y - 0.2) * T;
      ctx.fillStyle = 'rgba(30,34,48,0.85)';
      roundRect(ctx, centerX - plateWidth / 2, plateY - 8, plateWidth, 16, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, centerX, plateY + 0.5);
      ctx.textBaseline = 'alphabetic';
    }

    waterHint() {
      if (this.hintT > 0) return;
      this.hintT = 8;
      PG.UI.toast(PG.t('The water is too deep to wade. A big Water-type Pokémon, or one that knows Surf or Swim, could carry you.'));
    }

    // Người chơi theo chỗ đứng: cưỡi Pokémon trên nước sâu, lội chỗ nước nông, còn lại đi bộ / đạp xe
    drawPlayerInPlace(ctx, time) {
      if (this.player.swimming) this.drawSwimmer(ctx, time);
      else if (this.player.wading) this.drawWader(ctx, time);
      else this.drawPlayer(ctx, time);
    }

    // Hai vòng gợn sóng loang ra quanh (x, y), bề ngang từ width tới width + spread
    drawRipples(ctx, x, y, time, width, spread) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const k = ((time * 0.8 + i * 0.5) % 1);
        ctx.globalAlpha = 1 - k;
        ctx.beginPath(); ctx.ellipse(x, y, width + k * spread, (width + k * spread) * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    // Tự lội chỗ nước nông: nước ngập tới đầu gối, gợn sóng quanh chân
    drawWader(ctx, time) {
      const p = this.player, x = Math.round(p.x), y = Math.round(p.y);
      this.drawRipples(ctx, x, y + WADE_WATERLINE_Y, time, 9, p.moving ? 10 : 5);
      ctx.save();
      ctx.beginPath(); ctx.rect(x - 20, y - 40, 40, 40 + WADE_WATERLINE_Y); ctx.clip();   // phần dưới mực nước bị che
      this.drawPlayer(ctx, time);
      ctx.restore();
    }

    // Riding a Pokémon across the water: ripples, the swimmer, and the trainer on its back.
    drawSwimmer(ctx, time) {
      const p = this.player, x = Math.round(p.x), y = Math.round(p.y);
      const bob = Math.sin(time * 4) * 2;
      this.drawRipples(ctx, x, y + 10, time, 14, 18);
      const mountH = TRAINER_VISIBLE_PX * Math.min(MAX_SWIMMER_RATIO, Math.max(MIN_SWIMMER_RATIO, this.swimmer ? mapHeightRatio(this.swimmer) : 0));
      if (this.swimmer) PG.drawMon(ctx, this.swimmer, x, y + 4 + bob, monSizeForHeight(this.swimmer, mountH), p.dir === 'right');
      ctx.save();
      ctx.translate(0, -2 - mountH * SWIMMER_SADDLE + bob); // mép cắt chân (y + 6) ngồi trên lưng con chở (giữa ở y + 4)
      ctx.beginPath(); ctx.rect(x - 20, y - 40, 40, 46); ctx.clip(); // hide the legs
      this.drawPlayer(ctx, time);
      ctx.restore();
    }

    // Bicycle under the trainer, with pedalling legs. crank: pedal angle.
    drawBike(ctx, x, y, dir, crank) {
      const side = dir === 'left' || dir === 'right';
      const s = dir === 'left' ? -1 : 1;
      ctx.lineCap = 'round';
      if (side) {
        // wheels
        ctx.strokeStyle = '#222'; ctx.lineWidth = 2.2;
        for (const wx of [x - 10, x + 10]) { ctx.beginPath(); ctx.arc(wx, y + 8, 5.5, 0, Math.PI * 2); ctx.stroke(); }
        ctx.strokeStyle = '#9aa3b5'; ctx.lineWidth = 0.8;
        for (const wx of [x - 10, x + 10]) for (let k = 0; k < 3; k++) {
          const a = crank * 1.5 + k * Math.PI / 3;
          ctx.beginPath(); ctx.moveTo(wx - Math.cos(a) * 5, y + 8 - Math.sin(a) * 5); ctx.lineTo(wx + Math.cos(a) * 5, y + 8 + Math.sin(a) * 5); ctx.stroke();
        }
        // frame, seat, handlebar
        ctx.strokeStyle = '#e03a3a'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x - 10 * s, y + 8); ctx.lineTo(x - 2 * s, y + 1); ctx.lineTo(x + 7 * s, y + 1); ctx.lineTo(x + 10 * s, y + 8);
        ctx.moveTo(x - 2 * s, y + 1); ctx.lineTo(x, y + 8); ctx.lineTo(x - 10 * s, y + 8); ctx.moveTo(x, y + 8); ctx.lineTo(x + 7 * s, y + 1); ctx.stroke();
        ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 7 * s, y + 1); ctx.lineTo(x + 8 * s, y - 4); ctx.lineTo(x + 5 * s, y - 5); ctx.stroke();
        ctx.fillStyle = '#222'; ctx.fillRect(x - 5 * s - 2.5, y - 1, 5, 2);
        // pedalling legs
        ctx.strokeStyle = '#2b3a67'; ctx.lineWidth = 3.5;
        for (const ph of [0, Math.PI]) {
          const px = x + Math.cos(crank + ph) * 3, py = y + 8 + Math.sin(crank + ph) * 3;
          ctx.beginPath(); ctx.moveTo(x - 2 * s, y - 1); ctx.lineTo(x + 2 * s, y + 4); ctx.lineTo(px, py); ctx.stroke();
        }
      } else {
        // seen from the front/back: one wheel, handlebar across
        ctx.strokeStyle = '#222'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(x, y + 9, 2.5, 5.5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#e03a3a'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y - 1); ctx.stroke();
        ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - 8, dir === 'down' ? y - 3 : y - 1); ctx.lineTo(x + 8, dir === 'down' ? y - 3 : y - 1); ctx.stroke();
        ctx.fillStyle = '#2b3a67';
        const lift = Math.sin(crank) * 2.5;
        ctx.fillRect(x - 6, y + 1 + lift, 3.5, 7);
        ctx.fillRect(x + 2.5, y + 1 - lift, 3.5, 7);
      }
      ctx.lineCap = 'butt'; ctx.lineWidth = 1;
    }

    drawPlayer(ctx, time) {
      const p = this.player;
      const x = Math.round(p.x), y = Math.round(p.y);
      const biking = !!p.biking;
      const step = p.moving && !biking ? Math.sin(p.walk) : 0;
      const bob = biking ? -4 : p.moving ? Math.abs(Math.cos(p.walk)) * -1.5 : 0;
      const dir = p.dir;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y + 12, biking && (dir === 'left' || dir === 'right') ? 15 : 9, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      if (biking) this.drawBike(ctx, x, y, dir, p.moving ? p.walk : 0);
      const sheet = trainerSheet();
      if (sheet) {
        // stand, step, stand, other step
        const f = { right: 0, left: 3, down: 6, up: 9 }[dir] + (p.moving && !biking ? [0, 1, 0, 2][Math.floor(p.walk / (Math.PI / 2)) & 3] : 0);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        // khung rộng 32px, cao theo sheet (đa số 32px, AZ và Roxie 48px): giữ chân cùng một chỗ, người cao mọc lên trên
        const fh = sheet.naturalHeight;
        ctx.drawImage(sheet, f * 32, 0, 32, fh, x - 16, y + 13 - fh + bob, 32, fh);
        ctx.restore();
      } else {
        if (!biking) {
          // legs
          ctx.fillStyle = '#2b3a67';
          ctx.fillRect(x - 5, y + 3 + bob, 4, 7 + step * 1.5);
          ctx.fillRect(x + 1, y + 3 + bob, 4, 7 - step * 1.5);
          ctx.fillStyle = '#2a2a2a';
          ctx.fillRect(x - 5, y + 9 + bob + step * 1.5, 4, 3);
          ctx.fillRect(x + 1, y + 9 + bob - step * 1.5, 4, 3);
        }
        // backpack visible from behind / side
        if (dir === 'up') { ctx.fillStyle = '#e3a72f'; roundRect(ctx, x - 6, y - 6 + bob, 12, 10, 3); ctx.fill(); }
        // body
        ctx.fillStyle = '#3b6fd8';
        roundRect(ctx, x - 7, y - 6 + bob, 14, 11, 4); ctx.fill();
        if (dir === 'down') { ctx.fillStyle = '#fff'; ctx.fillRect(x - 0.5, y - 5 + bob, 1, 9); }
        if (dir === 'left' || dir === 'right') {
          const s = dir === 'left' ? 1 : -1;
          ctx.fillStyle = '#e3a72f'; roundRect(ctx, x + s * 5 - 3, y - 5 + bob, 6, 9, 2); ctx.fill();
        }
        // arms
        ctx.fillStyle = '#f6d2ad';
        ctx.fillRect(x - 9, y - 4 + bob - step * 1.5, 3, 7);
        ctx.fillRect(x + 6, y - 4 + bob + step * 1.5, 3, 7);
        // head
        ctx.fillStyle = '#3a2a1f';
        ctx.beginPath(); ctx.arc(x, y - 12 + bob, 7.5, 0, Math.PI * 2); ctx.fill();
        if (dir !== 'up') {
          ctx.fillStyle = '#f6d2ad';
          const fx = dir === 'left' ? -1.5 : dir === 'right' ? 1.5 : 0;
          ctx.beginPath(); ctx.arc(x + fx, y - 11 + bob, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#222';
          if (dir === 'down') { ctx.fillRect(x - 3, y - 11 + bob, 1.6, 2.4); ctx.fillRect(x + 1.5, y - 11 + bob, 1.6, 2.4); }
          else ctx.fillRect(x + fx * 2.3 - 0.8, y - 11 + bob, 1.6, 2.4);
        }
        // cap
        ctx.fillStyle = '#e03a3a';
        ctx.beginPath(); ctx.arc(x, y - 14 + bob, 7.8, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - 3, y - 20 + bob, 6, 3);
        ctx.fillStyle = '#c42d2d';
        if (dir === 'down') ctx.fillRect(x - 7, y - 15 + bob, 14, 3);
        else if (dir === 'left') ctx.fillRect(x - 11, y - 15 + bob, 9, 3);
        else if (dir === 'right') ctx.fillRect(x + 2, y - 15 + bob, 9, 3);
      }
      // legs hidden by tall grass
      const tx = Math.floor(p.x / T), ty = Math.floor((p.y + 8) / T);
      if (this.tile(tx, ty) === TILE.TALL) this.drawTallGrass(ctx, tx * T, ty * T);
      if (p.immune > 0 && Math.floor(p.immune * 8) % 2 === 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y - 2, 19, 0, Math.PI * 2); ctx.stroke();
      }
    }

    drawRoamer(ctx, r, time) {
      // đang chơi (route-life.js) và đã tới chỗ của nó trong cảnh: làm động tác, nhìn hướng của cảnh
      const pose = r.pose && Math.hypot(r.pose.x - r.x, r.pose.y - r.y) < ROAMER_POSE_REACH ? r.pose : null;
      const moving = !pose && Math.abs(r.vx) + Math.abs(r.vy) > 1;
      const hop = (moving ? -Math.abs(Math.sin(r.bob * 1.6)) * 5 : Math.sin(r.bob) * 1.2) - (pose ? pose.lift : 0);
      // to nhỏ theo chiều cao thật của loài so với người; chân đứng trên bóng
      const h = TRAINER_VISIBLE_PX * mapHeightRatio(r.mon.species), mid = r.y + ROAMER_FOOT_Y - h / 2;
      const shadowW = h * ROAMER_SHADOW_PER_HEIGHT;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(r.x, r.y + 8, shadowW + hop * 0.4, shadowW * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      if (r.mon.data.legendary) {
        // a legendary sighting glows and sparkles so it stands out
        const pulse = 0.5 + 0.5 * Math.sin(time * 4);
        const g = ctx.createRadialGradient(r.x, mid, 4, r.x, mid, 40);
        g.addColorStop(0, `rgba(255,220,120,${0.45 + pulse * 0.25})`); g.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(r.x, mid, 40, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff6c2';
        for (let i = 0; i < 3; i++) {
          const a = time * 2 + i * 2.1, sx = r.x + Math.cos(a) * 24, sy = mid - 4 + Math.sin(a * 1.3) * 18;
          ctx.fillRect(sx - 1, sy - 4, 2, 8); ctx.fillRect(sx - 4, sy - 1, 8, 2);
        }
      }
      const anim = pose ? pose.anim : moving ? 'walk' : 'idle', back = moving && -r.vy > Math.abs(r.vx); // đi lên: quay lưng (nếu có ảnh)
      const flip = pose ? pose.faceRight : r.vx > 0, animT = pose && pose.animT !== null ? pose.animT : undefined;
      PG.drawMon(ctx, r.mon.species, r.x, mid + hop, monSizeForHeight(r.mon.species, h, anim, r.mon), flip, anim, animT, r.mon, back);
      if (pose && pose.hitAt) drawHitSpark(ctx, pose.hitAt.x, mid, pose.hitAt.k);
      const tx = Math.floor(r.x / T), ty = Math.floor((r.y + 8) / T);
      if (this.tile(tx, ty) === TILE.TALL) this.drawTallGrass(ctx, tx * T, ty * T);
      // level pill
      const label = 'Lv' + r.mon.level;
      ctx.font = 'bold 10px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(20,24,32,0.7)';
      roundRect(ctx, r.x - tw / 2, r.y + 16, tw, 13, 6.5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(label, r.x, r.y + 26);
      // "!" when the player is close
      if (Math.hypot(r.x - this.player.x, r.y - this.player.y) < 110) {
        const by = r.y + ROAMER_FOOT_Y - h - 16 + Math.sin(time * 6) * 2; // ngay trên đầu
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5;
        roundRect(ctx, r.x - 7, by - 9, 14, 16, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e03a3a'; ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText('!', r.x, by + 4);
      } else if (r.pose && r.pose.emote) drawEmote(ctx, r.x, r.y + ROAMER_FOOT_Y - h - 4, r.pose.emote);   // ♪ ♥ khi chơi, ! khi bị nhắm bắt
    }

    // Soft cloud shadows drifting across the map.
    drawClouds(ctx, camX, camY, vw, vh, time) {
      if (this.cave) return;
      const span = this.W * T + 800;
      ctx.fillStyle = 'rgba(20,40,60,0.07)';
      for (let i = 0; i < 9; i++) {
        const cx = ((i * 977 + time * (10 + i)) % span) - 400;
        const cy = (i * 1361) % (this.H * T);
        if (cx < camX - 300 || cx > camX + vw + 300 || cy < camY - 200 || cy > camY + vh + 200) continue;
        ctx.beginPath();
        if (this.view25) {
          const pr = this.project(cx, cy), k = pr.s, q = k * 0.72;
          if (pr.s <= 0) continue;
          ctx.ellipse(pr.x, pr.y, 170 * k, 70 * q, 0, 0, Math.PI * 2);
          ctx.ellipse(pr.x + 90 * k, pr.y + 25 * q, 110 * k, 55 * q, 0, 0, Math.PI * 2);
          ctx.ellipse(pr.x - 80 * k, pr.y + 20 * q, 100 * k, 50 * q, 0, 0, Math.PI * 2);
        } else {
          ctx.ellipse(cx, cy, 170, 70, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + 90, cy + 25, 110, 55, 0, 0, Math.PI * 2);
          ctx.ellipse(cx - 80, cy + 20, 100, 50, 0, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    renderMinimap() {
      const c = document.createElement('canvas');
      c.width = this.W; c.height = this.H;
      const g = c.getContext('2d');
      const img = g.createImageData(this.W, this.H);
      const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
      for (let i = 0; i < this.tiles.length; i++) {
        let col = this.flatColor(i % this.W, Math.floor(i / this.W));
        if (this.tiles[i] === TILE.BUILDING) col = '#e05050';
        if (this.tiles[i] === TILE.DOOR_MART) col = '#3d7be0';
        if (this.tiles[i] === TILE.DOOR_LEAGUE) col = '#ffd700';
        const [r, gg, b] = hex(col);
        img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    drawMinimap(ctx, x, y, scale, badges) {
      const mw = this.W * scale, mh = this.H * scale;
      // khung và bo góc do CSS của .hud-minimap lo
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.minimap, x, y, mw, mh);
      ctx.restore();
      ctx.save();
      this.gymSpots.forEach((g, i) => {
        ctx.fillStyle = badges.includes(this.gyms[i].id) ? '#ffd700' : PG.TYPES[this.gyms[i].type].color;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x + g.x * scale, y + g.y * scale, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      // League: a gold star, dimmed until every badge is earned (trong hang không có)
      if (this.league) {
        const all = this.gyms.every(g => badges.includes(g.id));
        ctx.fillStyle = all ? '#ffd700' : '#9a8a55'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? 2.5 : 6, a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
          ctx.lineTo(x + this.league.x * scale + Math.cos(a) * r, y + this.league.y * scale + Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      const px = x + (this.player.x / T) * scale, py = y + (this.player.y / T) * scale;
      const ang = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[this.player.dir];
      ctx.translate(px, py); ctx.rotate(ang);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#e03a3a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  // PG.drawMon: Pokémon điển hình cao bằng size / MON_TYPICAL_SIZE lần sheet, con khổng lồ cao tối đa MON_GIANT_CAP * size;
  // loài chưa có sheet PMD (vẽ bằng ảnh Gen 5) cao đúng MON_TYPICAL_FILL * size như Pokémon điển hình
  const MON_TYPICAL_SIZE = 50, MON_GIANT_CAP = 1.3, MON_TYPICAL_FILL = 0.5;

  // Tỉ lệ chiều cao trên map so với người, theo chiều cao thật của loài
  function mapHeightRatio(speciesId) {
    return findMapHeightRatio(PG.SPECIES_HEIGHT_M[speciesId] ?? TRAINER_HEIGHT_M);
  }

  // size truyền cho PG.drawMon để Pokémon hiện ra cao đúng heightPx (đảo ngược công thức k trong PG.drawMon)
  function monSizeForHeight(speciesId, heightPx, anim = 'idle', mon) {
    const sprite = PG.spriteForAnim(speciesId, anim, mon).sprite;
    if (!sprite) return heightPx / MON_TYPICAL_FILL;
    return heightPx * Math.max(MON_TYPICAL_SIZE / sprite.vis, 1 / MON_GIANT_CAP);
  }

  // follower.js vẽ Pokémon đi theo cùng cỡ với Pokémon hoang dã
  PG.mapMonHeight = (speciesId) => TRAINER_VISIBLE_PX * mapHeightRatio(speciesId);
  PG.mapMonSize = monSizeForHeight;

  // Seconds one play of an animation lasts (durations are in 1/60 s).
  PG.monAnimLength = (speciesId, anim, mon) => PG.spriteForAnim(speciesId, anim, mon).sprite[anim][2].reduce((a, b) => a + b, 0) / 60;

  // Draws an animated Pokemon centred at (x, y), facing left (flip: right), or a typed blob until its sheet loads.
  // anim: 'idle' | 'walk' loop; with t (seconds since it started) 'attack' | 'shoot' | 'charge' | 'hurt' | 'faint' play once (faint: only species whose sprite has it).
  // mon (tuỳ chọn): con Pokémon cụ thể, để vẽ đúng ngoại hình của nó (con cái khác con đực)
  // back (tuỳ chọn): đang đi lên; chỉ loài vẽ bằng ảnh Gen 5 mới có ảnh quay lưng
  PG.drawMon = function (ctx, speciesId, x, y, size, flip, anim = 'idle', t, mon, back) {
    const { variant, sprite: spr } = PG.spriteForAnim(speciesId, anim, mon);
    // chưa có sheet PMD: ảnh động Gen 5 (battle-sprites.js), mọi hành động như nhau; ảnh đang tải thì vẽ vòng màu hệ ở dưới
    if (!spr && PG.drawMapPortrait(ctx, speciesId, x, y, size * MON_TYPICAL_FILL, flip, back, mon)) return;
    const s = spr ? PG.getSprite(speciesId, anim, variant) : {};
    if (!s.ok && spr && anim !== 'idle') return PG.drawMon(ctx, speciesId, x, y, size, flip, 'idle', undefined, mon); // still loading: stand
    if (s.ok) {
      const [fw, fh, durs] = spr[anim];
      const total = durs.reduce((a, b) => a + b, 0);
      let tick = t == null ? Math.floor(performance.now() * 0.06) % total : Math.min(total - 1, Math.floor(t * 60)), f = 0;
      while (tick >= durs[f]) tick -= durs[f++];
      // a typical Pokemon fills about half of size; giants (Wailord...) are capped
      const k = Math.min(size / MON_TYPICAL_SIZE, size * MON_GIANT_CAP / spr.vis);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(x, y - spr.cy * k);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(s.img, f * fw, 0, fw, fh, -fw * k / 2, -fh * k / 2, fw * k, fh * k);
      ctx.restore();
    } else {
      const sp = SPECIES[speciesId];
      ctx.fillStyle = PG.TYPES[sp.types[0]].color;
      ctx.beginPath(); ctx.arc(x, y, size * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = sp.types[1] ? PG.TYPES[sp.types[1]].color : 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(size * 0.22)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(sp.name.slice(0, 2), x, y);
      ctx.textBaseline = 'alphabetic';
    }
  };

  // Day/night: one full day every CONFIG.DAY_LENGTH seconds of play, starting mid-morning.
  // dark = night overlay strength, warm = sunrise/sunset tint.
  PG.timeOfDay = function (time) {
    const days = time / (CONFIG.DAY_LENGTH || 720) + 0.3;   // ngày thứ mấy (day: người dân mỗi ngày một lịch, townsfolk.js) và giờ
    const day = Math.floor(days), phase = days % 1; // 0 = midnight, 0.5 = noon
    const sun = Math.cos((phase - 0.5) * Math.PI * 2);
    const dark = Math.max(0, Math.min(0.5, (0.12 - sun) * 0.42));
    const warm = Math.max(0, 1 - Math.abs(sun) * 3.2) * 0.22;
    // period dùng cho luật chơi (Dusk Ball), label đã dịch chỉ để hiển thị
    const period = sun > 0.25 ? 'day' : sun > -0.25 ? (phase < 0.5 ? 'dawn' : 'dusk') : 'night';
    return { day, phase, dark, warm, period, label: TIME_OF_DAY[period].label, icon: TIME_OF_DAY[period].icon };
  };
  const TIME_OF_DAY = {
    day: { label: PG.t('Day'), icon: '☀️' },
    dawn: { label: PG.t('Dawn'), icon: '🌅' },
    dusk: { label: PG.t('Dusk'), icon: '🌇' },
    night: { label: PG.t('Night'), icon: '🌙' },
  };

  PG.World = World;
  PG.TILE = TILE;
})();
