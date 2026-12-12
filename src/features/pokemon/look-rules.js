// Ngoại hình của Pokémon: dạng chỉ khác hình, không khác hệ, chỉ số hay chiêu (Showdown cosmeticFormes), làm như shiny và dáng cái.
// Bảng ngoại hình của từng loài: PG.SPECIES_LOOKS { base: tên dáng gốc, looks: { khoá: tên } } (tools/import-sprite-variants.mjs),
// khoá viết liền như tên ảnh Showdown (icysnow, rubycream). Module thuần (không đụng PG hay DOM) để test bằng node --test.
// Mỗi con lưu ngoại hình của nó (look, null là dáng gốc) và giữ khi tiến hoá: Scatterbug mang sẵn hoạ tiết của Vivillon sau này,
// Flabébé giữ màu hoa tới Florges. Cách mỗi dòng loài có ngoại hình, như game gốc:
//   random   ngẫu nhiên lúc sinh ra: chữ của Unown, màu hoa của Flabébé, màu lõi của Minior
//   pattern  hoạ tiết cánh Vivillon theo nơi sinh ra (sinh cảnh và vùng)
//   sea      Shellos, Gastrodon biển Tây hay biển Đông theo nửa bản đồ nơi sinh ra
//   cloak    áo của Burmy theo nơi sinh ra, rồi theo nơi đánh trận gần nhất
//   season   Deerling, Sawsbuck theo mùa của tháng thật, không lưu
//   trim     Furfrou chỉ đổi kiểu khi được tỉa lông (thợ tỉa ở Trung tâm Pokémon), lông mọc lại sau TRIM_DAYS ngày
//   cream    màu kem của Alcremie theo giờ lúc Milcery tiến hoá; Alcremie gặp ngoài tự nhiên có màu ngẫu nhiên
export const LOOK_RULES = {
  unown: 'random', flabebe: 'random', floette: 'random', florges: 'random', minior: 'random',
  scatterbug: 'pattern', spewpa: 'pattern', vivillon: 'pattern',
  shellos: 'sea', gastrodon: 'sea',
  burmy: 'cloak',
  deerling: 'season', sawsbuck: 'season',
  furfrou: 'trim',
  alcremie: 'cream',
};
// loài chưa lộ ngoại hình mang sẵn ngoại hình của loài sau trong dòng (Scatterbug, Spewpa: hoạ tiết của Vivillon)
const LOOK_TABLE_OF = { scatterbug: 'vivillon', spewpa: 'vivillon' };

// Hoạ tiết Vivillon theo sinh cảnh nơi Scatterbug sinh ra (tên hoạ tiết gợi đúng khí hậu đó), mỗi vùng một hoạ tiết:
// [Kanto, Johto], vùng sau lặp lại từ đầu. meadow là dáng gốc. Đủ 18 hoạ tiết của game gốc (trừ Fancy, Poké Ball chỉ có qua sự kiện).
const PATTERNS_BY_BIOME = {
  grass: ['meadow', 'savanna'],
  forest: ['garden', 'continental'],
  deepforest: ['jungle', 'jungle'],
  sand: ['archipelago', 'archipelago'],
  desert: ['sandstorm', 'sandstorm'],
  rock: ['highplains', 'tundra'],
  snow: ['icysnow', 'polar'],
  swamp: ['monsoon', 'monsoon'],
  volcano: ['sun', 'sun'],
  water: ['river', 'river'],
  ocean: ['marine', 'ocean'],
  town: ['modern', 'elegant'],
};
const EAST_SEA = 'east';
// Đất (sinh cảnh, hay chủ đề sân đấu của battle-fx.js) -> áo của Burmy: cát, đá, hang thì áo cát; trong nhà (sân gym 'gym:<hệ>',
// sảnh giải đấu) và phố xá thì áo rác; còn lại (cỏ, rừng, nước, tuyết...) áo lá là dáng gốc
const SANDY_GROUNDS = new Set(['sand', 'desert', 'rock', 'cave', 'icecave', 'magmacave', 'volcano']);
const TRASH_GROUNDS = new Set(['town', 'league']);
const INDOOR_GROUND_PREFIX = 'gym';
// Mùa theo tháng thật (getMonth: 0 là tháng 1): Xuân tháng 3–5 là dáng gốc, Hạ 6–8, Thu 9–11, Đông 12–2
const SEASON_BY_MONTH = ['winter', 'winter', null, null, null, 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
// Màu kem của Alcremie theo buổi lúc tiến hoá (PG.timeOfDay period; rạng sáng tính như ban ngày). Game gốc còn tuỳ chiều và lâu
// mau khi xoay vòng; game không có xoay vòng nên chọn trong các màu của buổi đó theo số cố định của từng con. null: Vanilla Cream.
// Rainbow Swirl chỉ có lúc hoàng hôn như bản gốc.
const CREAMS_BY_PERIOD = {
  day: [null, 'rubycream', 'caramelswirl', 'rubyswirl'],
  night: ['matchacream', 'mintcream', 'lemoncream', 'saltedcream'],
  dusk: ['rainbowswirl'],
};
export const TRIM_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

// Bảng ngoại hình cho loài speciesId (Scatterbug dùng bảng của Vivillon); undefined nếu loài không có ngoại hình
export function findLookTable(lookTables, speciesId) {
  return lookTables[LOOK_TABLE_OF[speciesId] || speciesId];
}

const isLookOf = (table, look) => Boolean(table) && typeof look === 'string' && Object.hasOwn(table.looks, look);

// Ngoại hình đọc từ save hay dữ liệu nhận qua mạng: chỉ giữ khoá có trong bảng của loài, không hợp lệ thì dáng gốc (null)
export function readLook(lookTables, speciesId, saved) {
  return isLookOf(findLookTable(lookTables, speciesId), saved) ? saved : null;
}

// Áo của Burmy khi ở đất ground (sinh cảnh hay chủ đề sân đấu); null là áo lá
export function findCloak(ground) {
  if (typeof ground !== 'string') return null;
  if (SANDY_GROUNDS.has(ground)) return 'sandy';
  return TRASH_GROUNDS.has(ground) || ground.startsWith(INDOOR_GROUND_PREFIX) ? 'trash' : null;
}

export function findSeason(date) {
  return SEASON_BY_MONTH[date.getMonth()];
}

// Màu kem khi Milcery tiến hoá lúc period; roll: số cố định của con đó trong [0, 1)
export function findCream(period, roll) {
  const creams = CREAMS_BY_PERIOD[period] || CREAMS_BY_PERIOD.day;
  return creams[Math.floor(roll * creams.length)];
}

// Ngoại hình của con vừa sinh ra (bắt gặp, nở, tặng). place: { biome, regionId, east } nơi nó sinh ra; không có (trứng, quà tặng)
// thì loài theo nơi sinh mang dáng gốc. random: hàm như Math.random. Dáng gốc cũng là một lựa chọn khi chọn ngẫu nhiên.
export function rollBirthLook(lookTables, speciesId, place, random) {
  const table = findLookTable(lookTables, speciesId);
  if (!table) return null;
  const keys = Object.keys(table.looks);
  const patterns = place && PATTERNS_BY_BIOME[place.biome];
  const pickAny = () => [null, ...keys][Math.floor(random() * (keys.length + 1))];
  const look = {
    random: pickAny,
    cream: pickAny,
    pattern: () => patterns && patterns[(place.regionId - 1) % patterns.length],
    sea: () => place?.east && EAST_SEA,
    cloak: () => findCloak(place?.biome),
  }[LOOK_RULES[speciesId]]?.();
  return isLookOf(table, look) ? look : null;
}

// Ngoại hình đang hiện của con mon ({ look, lookUntil }) khi mang hình loài speciesId, lúc now (Date); null là dáng gốc.
// Chỉ loài có ảnh ngoại hình mới hiện (Scatterbug chưa lộ hoạ tiết); Furfrou hết hạn tỉa thì về dáng tự nhiên.
export function findLook(lookTables, speciesId, mon, now) {
  const table = lookTables[speciesId];
  if (!table) return null;
  if (LOOK_RULES[speciesId] === 'season') return findSeason(now);
  if (LOOK_RULES[speciesId] === 'trim' && !(now.getTime() < mon.lookUntil)) return null;
  return isLookOf(table, mon.look) ? mon.look : null;
}

// Ngoại hình sau khi tiến hoá thành loài into lúc period: Alcremie lấy màu kem theo giờ, loài khác giữ ngoại hình đang có
export function findEvolvedLook(into, look, period, roll) {
  return LOOK_RULES[into] === 'cream' ? findCream(period, roll) : look;
}

// Lúc (ms) lông Furfrou vừa tỉa lúc now mọc lại
export function findTrimEnd(now) {
  return now + TRIM_DAYS * DAY_MS;
}
