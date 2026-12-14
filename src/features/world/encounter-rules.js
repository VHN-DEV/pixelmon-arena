// Tỉ lệ gặp Pokémon hoang dã. Mỗi nơi có một bảng loài với tỉ lệ cộng lại đúng 100%, nhân từ các yếu tố:
//   - môi trường (sinh cảnh nơi gặp): loài bản địa, loài được ưu tiên, loài lạc tới; môi trường khắc nghiệt thì loài không sống nổi là 0%;
//   - địa hình chỗ gặp: cỏ cao, đất trống, mặt nước (đang bơi);
//   - giờ trong ngày (bình minh, sáng, trưa, chiều, hoàng hôn, đêm) theo giờ hoạt động của loài; trong hang không có ngày đêm;
//   - thời tiết: hệ và đặc tính ưa thời tiết đó ra nhiều hơn, vài hệ trốn đi khi trời xấu;
//   - vùng: loài cùng đời với vùng hay gặp hơn (spawn-weights.js);
//   - độ hiếm: huyền thoại, loài mạnh hiếm gặp; Mythical không gặp ngoài tự nhiên.
// Dạng chọn lúc sinh ra (Meowstic cái, cỡ Pumpkaboo) không có dòng riêng: loài gốc ra rồi con đó tự mang dạng của nó.
// Cấp vùng chỉ lọc loài (minLv, khoảng cấp theo dạng tiến hoá), không đổi tỉ lệ. Đặc điểm của loài (habitat, activity, aquatic, likes)
// do tools/import-pixelmon-battle.mjs sinh trong roster.js. World.pickWildSpecies (world.js) gọi findEncounterTable rồi rollEncounter.
// Nơi thuộc một khu (encounter-areas.js) thì bộ loài của khu chiếm phần lớn bảng, bảng chung ở trên chỉ còn phần loài lạc (STRAY_SHARE).
import { findRegionSpawnWeight } from './spawn-weights.js';
import { findWeatherSpawnWeight, WEATHER_TYPE_WEIGHT } from './weather-rules.js';
import { findWildLevelRange } from '../pokemon/growth-rules.js';

// Môi trường của từng sinh cảnh (world.js BIOMES; thêm sinh cảnh có Pokémon hoang dã thì thêm vào đây, thị trấn không có):
//   natives: môi trường sống (species.habitat) bản địa ở đây; favours: hệ được ưu tiên, gặp FAVOURED_TYPE_WEIGHT lần, ở đâu trong sinh cảnh cũng ra;
//   lethal: hệ không sống nổi ở đây (trừ loài có hệ được ưu tiên, như Volcanion Lửa-Nước ở núi lửa): 0%.
// Loài không bản địa, không bị lethal thì vẫn lạc tới với tỉ lệ cực thấp (STRAY_WEIGHT).
export const ENVIRONMENTS = {
  grass: { natives: ['grass'] },
  forest: { natives: ['forest'] },
  deepforest: { natives: ['forest'], favours: ['bug', 'ghost', 'dark'] },
  sand: { natives: ['sand', 'water'] },
  desert: { natives: ['sand'], favours: ['ground', 'rock'], lethal: ['water', 'ice'] },
  rock: { natives: ['rock'] },
  snow: { natives: ['rock'], favours: ['ice'], lethal: ['grass', 'bug'] },
  swamp: { natives: ['water', 'forest'], favours: ['poison'] },
  volcano: { natives: ['rock'], favours: ['fire'], lethal: ['water', 'ice', 'grass', 'bug'] },
  water: { natives: ['water'] },
  ocean: { natives: ['ocean'] },
  cave: { natives: ['rock'], favours: ['rock', 'ground', 'steel', 'poison'] },
  icecave: { natives: ['rock'], favours: ['ice', 'rock'], lethal: ['grass', 'bug'] },
  magmacave: { natives: ['rock'], favours: ['fire', 'rock', 'ground'], lethal: ['water', 'ice', 'grass', 'bug'] },
  cavewater: { natives: ['water'], favours: ['water'] },
};
export const FAVOURED_TYPE_WEIGHT = 3;
// loài lạc chỗ: chừng 1/100 cơ hội của loài bản địa (cả trăm loài lạc cộng lại chỉ vài phần trăm bảng). Huyền thoại không đi lạc.
export const STRAY_WEIGHT = 0.01;

// Địa hình: 'ground' (đất trống, Pokémon đi lại), 'tallgrass' (cỏ cao, đầm), 'water' (đang bơi).
// Cỏ cao: con nhỏ nấp được, loài cao hơn TALL_GRASS_HEIGHT_M ít gặp hơn; hệ Cỏ, Bọ, Thường hay ở trong cỏ.
export const TALL_GRASS_TYPES = ['grass', 'bug', 'normal'], TALL_GRASS_TYPE_WEIGHT = 1.5;
export const TALL_GRASS_HEIGHT_M = 1.5, TALL_GRASS_BIG_WEIGHT = 0.3;
// Mặt nước: chỉ loài hệ Nước bơi được; loài bay bay ngang qua thì ít; loài khác chìm (0%). Cá (aquatic) không lên cạn.
export const FLYER_OVER_WATER_WEIGHT = 0.1;

// Khung giờ theo giờ trong ngày (0–24, world.js: phase × 24), mỗi khung bắt đầu từ giờ ghi kèm; trước 5 giờ là đêm.
// Khớp PG.timeOfDay: bình minh 5–7 giờ, ban ngày 7–17 giờ, hoàng hôn 17–19 giờ.
export const TIME_SLOTS = [[0, 'night'], [5, 'dawn'], [7, 'morning'], [11, 'noon'], [14, 'afternoon'], [17, 'dusk'], [19, 'night']];
// Mức ra ngoài theo khung giờ của loài ngày (activity 'day'), loài đêm ('night') và loài lúc nào cũng ra (any).
// Bình minh, hoàng hôn là lúc giao ca nên gặp cả hai; giữa trưa nắng gắt, đêm khuya phần lớn loài ít ra hơn.
// cave: trong hang luôn tối, loài ngày hiếm khi vào sâu.
export const ACTIVITY_BY_SLOT = {
  day: { dawn: 0.5, morning: 1, noon: 1, afternoon: 1, dusk: 0.5, night: 0.03, cave: 0.1 },
  night: { dawn: 0.5, morning: 0.03, noon: 0.03, afternoon: 0.03, dusk: 0.6, night: 1, cave: 1 },
  any: { dawn: 0.8, morning: 1, noon: 0.9, afternoon: 1, dusk: 0.8, night: 0.5, cave: 1 },
};

// Thời tiết xấu làm vài hệ trốn đi (chim, bọ tránh giông; lửa tránh mưa; cỏ, bọ, lửa tránh tuyết...), trừ loài ưa thời tiết đó
export const WEATHER_HINDERS = {
  rain: ['fire'], storm: ['fire', 'bug', 'flying'], snow: ['grass', 'bug', 'fire'], sandstorm: ['bug', 'grass', 'water'], sun: ['ice'],
};
export const HINDERED_WEIGHT = 0.4;
// giông cũng là mưa với loài ưa mưa (Swift Swim...)
const WEATHER_LIKED_AS = { storm: 'rain' };

// Độ hiếm: huyền thoại chừng một trong vài trăm lượt gặp; loài mạnh (tổng chỉ số ≥ 570) hiếm hơn hẳn
export const LEGENDARY_WEIGHT = 0.004, RARE_WEIGHT = 0.12;

export function findTimeSlot(hour) {
  if (hour === null || hour === undefined) return 'cave';
  let slot = TIME_SLOTS[0][1];
  for (const [start, name] of TIME_SLOTS) if (hour >= start) slot = name;
  return slot;
}

// Hệ số môi trường của loài s ở môi trường env, địa hình terrain (chưa tính cỡ trong cỏ cao): 0 là không thể có mặt ở đó,
// STRAY_WEIGHT lạc tới, FLYER_OVER_WATER_WEIGHT bay ngang mặt nước, 1 bản địa, FAVOURED_TYPE_WEIGHT hệ được ưu tiên
function findHabitatWeight(s, env, terrain) {
  const swimming = terrain === 'water';
  if (s.aquatic && !swimming) return 0;
  if (swimming && !s.types.includes('water')) return s.types.includes('flying') && !s.legendary ? FLYER_OVER_WATER_WEIGHT : 0;
  const favoured = !!env.favours && s.types.some(type => env.favours.includes(type));
  if (!favoured && env.lethal && s.types.some(type => env.lethal.includes(type))) return 0;
  return favoured ? FAVOURED_TYPE_WEIGHT : s.habitat.some(h => env.natives.includes(h)) ? 1 : s.legendary ? 0 : STRAY_WEIGHT;
}

// Loài sống ở đây (bản địa hay hệ được ưu tiên), không phải lạc tới hay bay ngang: encounter-areas.js chọn bộ loài của khu trong số này
export function livesHere(s, env, terrain) {
  return findHabitatWeight(s, env, terrain) >= 1;
}

// Hệ số môi trường + địa hình của loài s ở môi trường env; 0 là không thể có mặt ở đó
function findPlaceWeight(s, env, terrain, heightM) {
  let weight = findHabitatWeight(s, env, terrain);
  if (terrain === 'tallgrass') {
    if (s.types.some(type => TALL_GRASS_TYPES.includes(type))) weight *= TALL_GRASS_TYPE_WEIGHT;
    if (heightM > TALL_GRASS_HEIGHT_M) weight *= TALL_GRASS_BIG_WEIGHT;
  }
  return weight;
}

function findWeatherWeight(s, weather) {
  const likes = s.likes && s.likes.includes(WEATHER_LIKED_AS[weather] || weather);
  const favoured = likes || findWeatherSpawnWeight(weather, s.types) > 1;
  if (favoured) return WEATHER_TYPE_WEIGHT;
  return (WEATHER_HINDERS[weather] || []).some(type => s.types.includes(type)) ? HINDERED_WEIGHT : 1;
}

// Nơi đã chia khu (encounter-areas.js): bộ loài của khu chiếm phần lớn lượt gặp, loài lạc của bảng chung chỉ còn chừng này
export const STRAY_SHARE = 0.05;

// Bảng gặp ở một nơi: [{ id, chance }], chance cộng lại bằng 1; [] nếu ở đó không có Pokémon hoang dã (thị trấn).
// species: PG.SPECIES; place: { biome, terrain, zoneLevel, regionId, weather, hour } (hour null trong hang);
// levelBandOf(id): khoảng cấp theo dạng tiến hoá (growth-rules.js findWildLevelBand); heights: chiều cao từng loài (m), PG.SPECIES_HEIGHT_M.
// roster: bộ loài của khu chứa nơi này ([{ members, weight }], encounter-areas.js), không có thì chỉ dùng bảng chung.
// Có bộ loài: huyền thoại giữ đúng cơ hội như bảng chung; phần còn lại chia STRAY_SHARE cho bảng chung (loài lạc), còn lại cho bộ loài.
// Lúc này không họ nào trong bộ ra được (sai cấp, sai giờ, đang bơi mà bộ toàn loài trên cạn) thì dùng bảng chung.
export function findEncounterTable(species, place, levelBandOf, heights, roster = null) {
  const rows = findGeneralTable(species, place, levelBandOf, heights);
  const main = roster ? findRosterRows(species, place, roster, levelBandOf, heights) : [];
  if (!main.length) return rows;
  const legendaryShare = rows.reduce((sum, row) => sum + (species[row.id].legendary ? row.chance : 0), 0);
  const chances = new Map(rows.map(row => [row.id, species[row.id].legendary ? row.chance : row.chance * STRAY_SHARE]));
  const mainTotal = main.reduce((sum, row) => sum + row.weight, 0);
  const mainShare = (1 - legendaryShare) * (1 - STRAY_SHARE);
  for (const row of main) chances.set(row.id, (chances.get(row.id) || 0) + row.weight / mainTotal * mainShare);
  return [...chances].map(([id, chance]) => ({ id, chance }));
}

// Phần bộ loài: mỗi họ chia chỗ của nó (weight) cho các loài trong họ ra được ở đây lúc này, nhân giờ, thời tiết, độ hiếm và địa hình
// (chỉ phần làm ít đi: con to trong cỏ cao, loài không sống ở địa hình này; hệ được ưu tiên không cộng thêm để giữ đúng chỗ trong bảng)
function findRosterRows(species, place, roster, levelBandOf, heights) {
  const env = ENVIRONMENTS[place.biome];
  if (!env) return [];
  const slot = findTimeSlot(place.hour);
  const rows = [];
  for (const { members, weight } of roster) {
    const here = [];
    for (const id of members) {
      const s = species[id];
      if ((s.minLv || 1) > place.zoneLevel || !findWildLevelRange(place.zoneLevel, levelBandOf(id))) continue;
      const factor = Math.min(1, findPlaceWeight(s, env, place.terrain, heights[id] || 0)) * (s.rare ? RARE_WEIGHT : 1)
        * ACTIVITY_BY_SLOT[s.activity || 'any'][slot] * findWeatherWeight(s, place.weather);
      if (factor > 0) here.push({ id, factor });
    }
    for (const { id, factor } of here) rows.push({ id, weight: weight * factor / here.length });
  }
  return rows;
}

// Bảng chung của một nơi (mọi loài hợp nơi đó), chance cộng lại bằng 1
function findGeneralTable(species, place, levelBandOf, heights) {
  const env = ENVIRONMENTS[place.biome];
  if (!env) return [];
  const slot = findTimeSlot(place.hour);
  const rows = [];
  for (const [id, s] of Object.entries(species)) {
    if (s.mythical || s.formOf || (s.minLv || 1) > place.zoneLevel) continue;
    if (!s.legendary && !findWildLevelRange(place.zoneLevel, levelBandOf(id))) continue;
    const weight = findPlaceWeight(s, env, place.terrain, heights[id] || 0)
      * (s.legendary ? LEGENDARY_WEIGHT : s.rare ? RARE_WEIGHT : 1)
      * ACTIVITY_BY_SLOT[s.activity || 'any'][slot]
      * findWeatherWeight(s, place.weather)
      * findRegionSpawnWeight(s.gen, place.regionId);
    if (weight > 0) rows.push({ id, chance: weight });
  }
  const total = rows.reduce((sum, row) => sum + row.chance, 0);
  for (const row of rows) row.chance /= total;
  return rows;
}

// Chọn một loài theo bảng; random: hàm trả số trong [0, 1). null nếu bảng rỗng.
export function rollEncounter(table, random) {
  if (!table.length) return null;
  let roll = random();
  for (const row of table) {
    roll -= row.chance;
    if (roll < 0) return row.id;
  }
  return table[table.length - 1].id;   // sai số làm tròn
}
