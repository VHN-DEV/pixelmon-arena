// Nhạc bản đồ: bài nào trong 34 bài Adventure của pixelmon-battle (pb/adventure/audio) phát ở nơi người chơi đứng (GĐ 3, đã duyệt).
// Như Adventure chọn theo nơi (themeOf ở src/adventure/ow.js của họ): sinh cảnh ngoài trời, hang, trong nhà, thị trấn; ngày đêm
// cùng một bài (Adventure không có bài đêm). Thị trấn các vùng hiện có chọn bài thị trấn theo đặc điểm. Hàm thuần, để test được.

// sinh cảnh ngoài trời (world.js BIOMES) -> bài; sinh cảnh không có ở đây là đường đi (route)
const BIOME_TRACKS = {
  forest: 'woods', deepforest: 'woods',
  sand: 'water', water: 'water', ocean: 'water',
  desert: 'desert', snow: 'snow', swamp: 'marsh', volcano: 'volcano',
};
const ROUTE_TRACK = 'route';
const CAVE_TRACK = 'cave';
// trong nhà: Trung tâm và cửa hàng (như Adventure), nhà thi đấu, hội trường League; nhà dân phát bài của thị trấn
const INTERIOR_TRACKS = { center: 'center', mart: 'center', gym: 'gym', league: 'league' };
// thị trấn theo sinh cảnh bao quanh (region-builder.js town.biome): biển, núi lửa, núi tuyết, đầm lầy, rừng
const TOWN_BY_BIOME = {
  ocean: ['town_saltreach', 'town_pearlcove'], sand: ['town_saltreach', 'town_pearlcove'], water: ['town_pearlcove', 'town_pearlcove'],
  volcano: ['town_emberfall', 'town_emberfall'], rock: ['town_mistral', 'town_mistral'], snow: ['town_mistral', 'town_mistral'],
  swamp: ['town_fenmoor', 'town_fenmoor'], forest: ['town_thornwick', 'town_thornwick'], deepforest: ['town_thornwick', 'town_thornwick'],
};
const CITY_TRACKS = ['town_corriden', 'town_ironvale'];
const TOWN_TRACK = 'town';
// thành phố lớn theo tên như trong game: "Saffron City" là thành phố, "Pallet Town" là thị trấn
const CITY_NAME = /\bCity$/i;

// số cố định theo tên (cùng thị trấn luôn cùng bài)
function nameHash(name) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/** Bài của một thị trấn: theo sinh cảnh bao quanh (thành phố lớn lấy bài đầu của cặp), rồi thành phố lớn, còn lại bài chung. */
export function townTrack(town) {
  const isCity = CITY_NAME.test(town.name || '');
  const byBiome = TOWN_BY_BIOME[town.biome];
  if (byBiome) return byBiome[isCity ? 0 : 1];
  return isCity ? CITY_TRACKS[nameHash(town.name) % CITY_TRACKS.length] : TOWN_TRACK;
}

/**
 * @param {{ interiorKind?: string|null, town?: { name: string, biome: string }|null, cave?: boolean, biome?: string }} place
 *   nơi đứng: trong nhà (loại nhà, thị trấn của nó), trong hang, trong thị trấn, hay sinh cảnh ngoài trời
 * @returns {string} tên bài trong pb/adventure/audio
 */
export function mapTrackFor({ interiorKind = null, town = null, cave = false, biome = '' }) {
  if (interiorKind) return INTERIOR_TRACKS[interiorKind] || (town ? townTrack(town) : TOWN_TRACK);
  if (cave) return CAVE_TRACK;
  if (town) return townTrack(town);
  return BIOME_TRACKS[biome] || ROUTE_TRACK;
}
