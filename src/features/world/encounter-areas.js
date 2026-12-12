// Bộ loài theo khu: mỗi khu có cố định một nhóm họ Pokémon chính (tới ROSTER_SIZE họ). Chỗ trong bảng giống bảng gặp của game gốc
// (SLOT_WEIGHTS: họ đầu chừng 20%, họ cuối vài phần trăm), chiếm phần lớn lượt gặp ở khu đó; phần nhỏ còn lại là loài lạc của
// bảng chung (encounter-rules.js STRAY_SHARE). Khu ngoài trời là một sinh cảnh trong một khối AREA_BLOCK × AREA_BLOCK ô, nên hai
// cánh rừng xa nhau có bộ loài khác nhau; trong hang, khu là một sinh cảnh của một tầng (nền hang, vũng nước).
// Họ: cả dòng tiến hoá; ở mỗi chỗ ra con nào hợp cấp vùng (Pidgey gần nhà, Pidgeotto xa hơn).
// Mỗi họ có một vùng nhà: vùng cùng đời với nó, họ đời khác chia đều cho các vùng theo băm tên. Ở vùng nhà, họ nào cũng là họ chính
// của ít nhất một khu mà chính loài gốc hợp sinh cảnh và cấp, nên loài gốc nào cũng có chỗ để săn.
// Mọi thứ tính từ bản đồ và dữ liệu loài bằng hàm băm cố định: cùng bản đồ luôn ra cùng bộ loài, save không cần lưu gì.
import { ENVIRONMENTS, livesHere } from './encounter-rules.js';
import { REGION_GENERATIONS, findRegionSpawnWeight } from './spawn-weights.js';
import { findWildLevelRange } from '../pokemon/growth-rules.js';
import { BLOCKED, TILE } from './region-builder.js';
import { CAVE_THEMES, CAVE_WATER_BIOME } from './cave-builder.js';

// cạnh khối của khu ngoài trời (ô bản đồ, bằng 8 ô của bản thiết kế): đủ lớn để là một chỗ, đủ nhỏ để đi một quãng là sang khu khác
export const AREA_BLOCK = 32;
// chỗ trong bảng của họ thứ 1, 2, ... trong bộ (cộng lại 100, như tỉ lệ các ô trong bảng gặp của game gốc);
// khu phải nhận thêm họ để họ nào cũng có chỗ thì họ dư nhận chỗ nhỏ nhất
export const SLOT_WEIGHTS = [20, 15, 12, 10, 8, 8, 6, 6, 5, 4, 4, 2];
export const ROSTER_SIZE = SLOT_WEIGHTS.length;
const MAX_ZONE_LEVEL = 100;
const HASH_RANGE = 2 ** 32;

// FNV-1a 32 bit: số cố định cho một chuỗi, để chọn và xếp họ "ngẫu nhiên" mà lần nào cũng như nhau
function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// trộn hai số băm thành một (bước cuối của MurmurHash3): băm tên khu và tên họ một lần rồi trộn, khỏi băm chuỗi ghép cho từng cặp
function mixHashes(a, b) {
  let hash = Math.imul(a ^ Math.imul(b, 0x9e3779b1), 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}
// muối cho từng lần chọn, để thứ tự phủ, rút và xếp chỗ không trùng nhau
const COVER_SALT = 1, FILL_SALT = 2, RANK_SALT = 3;

// Khu chứa chỗ gặp: cave là tầng hang đang ở (world.js: { id, floor, ... }) hay null ngoài trời; biome: sinh cảnh của lượt gặp
// (đang bơi thì là hồ, biển hay nước trong hang)
export function findAreaKey(cave, tx, ty, biome) {
  return cave ? `cave ${cave.id}/${cave.floor}:${biome}` : `${Math.floor(tx / AREA_BLOCK)},${Math.floor(ty / AREA_BLOCK)}:${biome}`;
}

// Các khu có Pokémon hoang dã của một vùng: Map key -> { key, biome, terrains: Set, minLevel, maxLevel }.
// map: bản đồ vùng { W, H, tiles, biome, caves } (region-builder.js); isTown(x, y): ô thuộc thị trấn; zoneLevel(x, y): cấp vùng;
// caveZoneLevel(cave, floor): cấp của một tầng hang. Cách gặp giống world.js: bơi trên nước, cỏ cao và đầm, Pokémon đi lại trên đất trống.
export function collectEncounterAreas(map, isTown, zoneLevel, caveZoneLevel) {
  const areas = new Map();
  const note = (key, biome, terrain, level) => {
    if (!ENVIRONMENTS[biome]) return;
    const area = areas.get(key);
    if (!area) { areas.set(key, { key, biome, terrains: new Set([terrain]), minLevel: level, maxLevel: level }); return; }
    area.terrains.add(terrain);
    area.minLevel = Math.min(area.minLevel, level);
    area.maxLevel = Math.max(area.maxLevel, level);
  };
  for (let y = 0; y < map.H; y++) {
    for (let x = 0; x < map.W; x++) {
      const i = y * map.W + x, tile = map.tiles[i], biome = map.biome[i];
      if (isTown(x, y)) continue;
      if (tile === TILE.WATER) {
        const swimBiome = biome === 'water' ? 'water' : 'ocean';
        note(findAreaKey(null, x, y, swimBiome), swimBiome, 'water', zoneLevel(x, y));
      } else if (tile === TILE.TALL || tile === TILE.MARSH) note(findAreaKey(null, x, y, biome), biome, 'tallgrass', zoneLevel(x, y));
      else if (!BLOCKED.has(tile) && tile !== TILE.PATH && tile !== TILE.BRIDGE) note(findAreaKey(null, x, y, biome), biome, 'ground', zoneLevel(x, y));
    }
  }
  for (const cave of map.caves) {
    const theme = CAVE_THEMES[cave.theme] || CAVE_THEMES.rock;
    for (let floor = 0; floor < cave.floors; floor++) {
      const level = caveZoneLevel(cave, floor), at = { id: cave.id, floor };
      note(findAreaKey(at, 0, 0, theme.biome), theme.biome, 'ground', level);
      // hang có hồ (cave-builder.js addPool): vũng nước bơi được, trừ hang dung nham
      if (cave.lake && theme.pool === TILE.WATER) note(findAreaKey(at, 0, 0, CAVE_WATER_BIOME), CAVE_WATER_BIOME, 'water', level);
    }
  }
  return areas;
}

// Các họ gặp được ngoài tự nhiên: [{ root, members, gen }], members là loài gốc và mọi loài nó tiến hoá thành.
// Huyền thoại gặp riêng (encounter-rules.js LEGENDARY_WEIGHT); Mythical không gặp ngoài tự nhiên; dạng (formOf) do con Pokémon tự mang.
export function groupWildFamilies(species) {
  const isWild = id => !!species[id] && !species[id].legendary && !species[id].mythical && !species[id].formOf;
  const evolvesInto = new Set(Object.keys(species).filter(isWild).flatMap(id => (species[id].evolutions || []).map(evolution => evolution.into)));
  const families = [];
  for (const root of Object.keys(species)) {
    if (!isWild(root) || evolvesInto.has(root)) continue;
    const members = [], queue = [root];
    while (queue.length) {
      const id = queue.shift();
      if (members.includes(id) || !isWild(id)) continue;
      members.push(id);
      queue.push(...(species[id].evolutions || []).map(evolution => evolution.into));
    }
    families.push({ root, members, gen: species[root].gen });
  }
  return families;
}

// Vùng nhà của họ: vùng cùng đời; đời chưa có vùng thì chia đều theo băm tên loài gốc
function findHomeRegion(family, regionIds) {
  const own = regionIds.find(id => REGION_GENERATIONS[id] === family.gen);
  return own !== undefined ? own : regionIds[hashString(family.root) % regionIds.length];
}

// Bộ loài của từng khu trong vùng regionId: Map key -> [{ root, members, weight }] (họ xếp theo chỗ trong bảng, weight là SLOT_WEIGHTS).
// areas: collectEncounterAreas; regionIds: mã mọi vùng (PG.REGIONS); seed: hạt của vùng; levelBandOf(id): khoảng cấp theo dạng tiến hoá.
export function assignAreaRosters(species, areas, { regionId, regionIds, seed, levelBandOf }) {
  const families = groupWildFamilies(species);
  const order = text => hashString(`${seed}:${text}`);
  const familyHash = new Map(families.map(family => [family, order(family.root)]));
  const areaHash = new Map([...areas.values()].map(area => [area, order(area.key)]));
  const pairOrder = (area, family, salt) => mixHashes(areaHash.get(area) ^ salt, familyHash.get(family));
  // levelCount.get(id)[z]: số cấp vùng từ 1 tới z mà loài id ra được (cấp tối thiểu, khoảng cấp theo dạng tiến hoá)
  const levelCount = new Map();
  for (const family of families) {
    for (const id of family.members) {
      const counts = new Uint16Array(MAX_ZONE_LEVEL + 1), band = levelBandOf(id), minLevel = species[id].minLv || 1;
      for (let zone = 1; zone <= MAX_ZONE_LEVEL; zone++) {
        const appears = minLevel <= zone && !!findWildLevelRange(zone, band);
        counts[zone] = counts[zone - 1] + (appears ? 1 : 0);
      }
      levelCount.set(id, counts);
    }
  }
  // loài sống ở mỗi kiểu khu (sinh cảnh + các địa hình, không tính lạc tới), tính một lần cho mọi khu cùng kiểu
  const residents = new Map();
  const residentsOf = area => {
    const kind = `${area.biome}:${[...area.terrains].sort().join()}`;
    if (!residents.has(kind)) {
      const env = ENVIRONMENTS[area.biome], terrains = [...area.terrains];
      residents.set(kind, new Set([...levelCount.keys()].filter(id => terrains.some(terrain => livesHere(species[id], env, terrain)))));
    }
    return residents.get(kind);
  };
  const areaResidents = new Map([...areas.values()].map(area => [area, residentsOf(area)]));
  // loài hợp khu: vừa ra được ở cấp của khu, vừa sống ở đó; họ hợp khu: có loài hợp
  const speciesFits = (id, area) => {
    const counts = levelCount.get(id);
    return counts[area.maxLevel] > counts[area.minLevel - 1] && areaResidents.get(area).has(id);
  };
  const fits = (family, area) => family.members.some(id => speciesFits(id, area));
  const areaList = [...areas.values()];
  const candidates = new Map(areaList.map(area => [area.key, []]));
  const homeAreas = new Map();
  for (const family of families) {
    const fitting = areaList.filter(area => fits(family, area));
    for (const area of fitting) candidates.get(area.key).push(family);
    // khu để phủ: nơi chính loài gốc ra được, để loài gốc có chỗ săn; loài gốc không hợp khu nào thì khu hợp loài khác trong họ
    const rootAreas = fitting.filter(area => speciesFits(family.root, area));
    if (fitting.length && findHomeRegion(family, regionIds) === regionId) homeAreas.set(family, rootAreas.length ? rootAreas : fitting);
  }

  const rosters = new Map(areaList.map(area => [area.key, []]));
  // 1. phủ đủ: họ ít khu hợp nhất được xếp trước, vào khu hợp đang có ít họ nhất
  const homeFamilies = [...homeAreas.keys()].sort((a, b) => homeAreas.get(a).length - homeAreas.get(b).length || familyHash.get(a) - familyHash.get(b));
  for (const family of homeFamilies) {
    let best = null;
    for (const area of homeAreas.get(family)) {
      const load = rosters.get(area.key).length, tie = pairOrder(area, family, COVER_SALT);
      if (!best || load < best.load || (load === best.load && tie < best.tie)) best = { area, load, tie };
    }
    rosters.get(best.area.key).push(family);
  }
  // 2. lấp đầy tới ROSTER_SIZE: rút không lặp theo trọng số (Efraimidis–Spirakis), họ cùng đời với vùng nặng hơn
  for (const area of areaList) {
    const roster = rosters.get(area.key);
    const picks = candidates.get(area.key).filter(family => !roster.includes(family)).map(family => ({
      family, key: -Math.log((pairOrder(area, family, FILL_SALT) + 1) / (HASH_RANGE + 1)) / findRegionSpawnWeight(family.gen, regionId),
    })).sort((a, b) => a.key - b.key);
    roster.push(...picks.slice(0, Math.max(0, ROSTER_SIZE - roster.length)).map(pick => pick.family));
  }
  // 3. chỗ trong bảng: họ cùng đời với vùng lên trước, trong mỗi nhóm theo thứ tự băm
  const result = new Map();
  for (const area of areaList) {
    const ranked = rosters.get(area.key).map(family => ({
      family, rank: (findRegionSpawnWeight(family.gen, regionId) === 1 ? 0 : 1) + pairOrder(area, family, RANK_SALT) / HASH_RANGE,
    })).sort((a, b) => a.rank - b.rank);
    if (ranked.length) {
      result.set(area.key, ranked.map(({ family }, i) => ({
        root: family.root, members: family.members, weight: SLOT_WEIGHTS[Math.min(i, SLOT_WEIGHTS.length - 1)],
      })));
    }
  }
  return result;
}
