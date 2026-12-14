// Luật trứng Pokémon: thời gian ấp, IV của con nở ra, ghép cặp ở nhà trẻ, loài có thể nằm trong Mystery Egg.
// Không đụng tới PG hay save để test được bằng node (egg-rules.test.mjs); phần đọc / ghi save ở egg-service.js.

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// Ấp theo thời gian thực (kể cả lúc tắt game). Loài càng mạnh (tổng chỉ số gốc càng cao) ấp càng lâu,
// giống trứng 2 / 5 / 10 km của Pokémon GO.
export const HATCH_TIERS = [
  { maxBaseStatTotal: 479, durationMs: 30 * MINUTE_MS },
  { maxBaseStatTotal: 529, durationMs: 120 * MINUTE_MS },
  { maxBaseStatTotal: Infinity, durationMs: 480 * MINUTE_MS },
];
// Các loại lồng ấp như Pokémon GO. uses: số trứng ấp được rồi hỏng (null là không giới hạn); speed: ấp nhanh gấp mấy lần;
// lifetimeMs: hết hạn sau chừng này kể từ lúc lắp; isDaily: chỉ tự ấp quả trứng tặng mỗi ngày, không đặt trứng khác vào được.
// item: vật phẩm mua ở Poké Mart để lắp thêm một lồng loại này; không có item là lồng có sẵn từ đầu, mỗi loại một cái.
export const INCUBATOR_TYPES = {
  unlimited: { uses: null, speed: 1 },
  daily: { uses: null, speed: 1, isDaily: true },
  basic: { item: 'egg_incubator', uses: 3, speed: 1 },
  super: { item: 'super_incubator', uses: 3, speed: 1.5 },
  timed: { item: 'timed_incubator', uses: null, speed: 1, lifetimeMs: 7 * DAY_MS },
};
// Hai Pokémon hợp nhau ở nhà trẻ đẻ một quả trứng sau mỗi khoảng này; trứng chưa nhận thì không đẻ thêm
export const DAYCARE_EGG_MS = 30 * MINUTE_MS;
export const DAYCARE_CAPACITY = 2;
// Nhà trẻ nuôi Pokémon lớn lên như game gốc (thế hệ 2–7): mỗi bước người chơi đi, mỗi con ở đó được chừng này EXP
export const DAYCARE_EXP_PER_STEP = 1;
// Con nở ra ở cấp 1 như game gốc, để người chơi tự bồi dưỡng từ đầu
export const HATCH_LEVEL = 1;
// Phần thưởng đáng công ấp: con nở ra có ít nhất chừng này chỉ số IV hoàn hảo
export const GUARANTEED_PERFECT_IVS = 3;
// Trứng nhà trẻ: chừng này chỉ số IV (khác nhau) lấy từ bố hoặc mẹ, như game gốc
export const INHERITED_IV_COUNT = 3;
// bố hoặc mẹ cầm Destiny Knot thì con lấy chừng này chỉ số IV, như game gốc từ thế hệ 6
export const DESTINY_KNOT_IV_COUNT = 5;
// Tỉ lệ được Mystery Egg khi thắng lại một Thủ lĩnh Gym hoặc thắng trận xếp hạng (thắng Gym lần đầu và vô địch League thì chắc chắn có)
export const EGG_REWARD_CHANCE = { gymRematch: 0.25, rankedWin: 0.2 };

const MAX_IV = 31;
const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];
// Nhóm "Undiscovered": huyền thoại và loài không sinh sản được
const NO_BREEDING_GROUP = 'undiscovered';

export function sumBaseStats(baseStats) {
  return STAT_KEYS.reduce((total, stat) => total + baseStats[stat], 0);
}

// Vị trí trong HATCH_TIERS: 0 ấp nhanh nhất; giao diện vẽ trứng theo mức này (trứng 2 / 5 / 10 km)
export function findHatchTier(baseStats) {
  const total = sumBaseStats(baseStats);
  return HATCH_TIERS.findIndex((tier) => total <= tier.maxBaseStatTotal);
}

// Thời gian ấp trong một lồng có tốc độ speed (Super Incubator ấp nhanh hơn)
export function getHatchDurationMs(baseStats, speed = 1) {
  return Math.round(HATCH_TIERS[findHatchTier(baseStats)].durationMs / speed);
}

// Lấy ngẫu nhiên count phần tử khác nhau trong list
function pickDistinct(list, count, random) {
  const remaining = list.slice();
  const picked = [];
  while (picked.length < count && remaining.length) {
    picked.push(remaining.splice(Math.floor(random() * remaining.length), 1)[0]);
  }
  return picked;
}

// IV của con nở ra: ngẫu nhiên 0–31; trứng nhà trẻ lấy inheritedCount chỉ số từ bố hoặc mẹ (parentIvs).
// Các chỉ số không thừa hưởng được nâng lên 31 cho đủ GUARANTEED_PERFECT_IVS, nên bố mẹ càng tốt thì con càng
// nhiều chỉ số hoàn hảo (tối đa cả 6): đó là cái lợi của việc phối giống so với Mystery Egg.
export function createEggIvs(parentIvs = [], random = Math.random, inheritedCount = INHERITED_IV_COUNT) {
  const ivs = {};
  for (const stat of STAT_KEYS) ivs[stat] = Math.floor(random() * (MAX_IV + 1));
  const inheritedStats = parentIvs.length ? pickDistinct(STAT_KEYS, inheritedCount, random) : [];
  for (const stat of inheritedStats) {
    const parent = parentIvs[Math.floor(random() * parentIvs.length)];
    ivs[stat] = parent[stat];
  }
  const freeStats = STAT_KEYS.filter((stat) => !inheritedStats.includes(stat));
  const perfectCount = freeStats.filter((stat) => ivs[stat] === MAX_IV).length;
  const imperfectStats = freeStats.filter((stat) => ivs[stat] < MAX_IV);
  for (const stat of pickDistinct(imperfectStats, GUARANTEED_PERFECT_IVS - perfectCount, random)) ivs[stat] = MAX_IV;
  return ivs;
}

export function countPerfectIvs(ivs) {
  return STAT_KEYS.filter((stat) => ivs[stat] === MAX_IV).length;
}

// Chiêu của con ở nhà trẻ sau khi nó lên cấp và tự học move: người chơi không ở đó để chọn, nên như game gốc
// đủ maxMoves chiêu thì quên chiêu cũ nhất (đầu danh sách). Trả về mảng mới
export function addDaycareMove(moves, move, maxMoves) {
  if (moves.includes(move)) return moves;
  return [...moves, move].slice(-maxMoves);
}

// Hai Pokémon ({ species, gender }) đẻ được trứng khi là một đực một cái, chung ít nhất một nhóm trứng
// và không con nào thuộc nhóm không sinh sản. Loài không có giới tính không đẻ được (game không có Ditto).
export function canBreed(first, second, eggGroups) {
  if (!first || !second) return false;
  const genders = [first.gender, second.gender].sort();
  if (genders[0] !== 'female' || genders[1] !== 'male') return false;
  const firstGroups = eggGroups[first.species] || [];
  const secondGroups = eggGroups[second.species] || [];
  if (firstGroups.includes(NO_BREEDING_GROUP) || secondGroups.includes(NO_BREEDING_GROUP)) return false;
  return firstGroups.some((group) => secondGroups.includes(group));
}

// Loài nở ra từ trứng nhà trẻ: dạng đầu tiên trong dòng tiến hoá của mẹ. prevoOf: loài -> loài nó tiến hoá từ.
export function findBaseSpecies(speciesId, prevoOf) {
  let id = speciesId;
  while (prevoOf[id]) id = prevoOf[id];
  return id;
}

// Loài có thể nằm trong Mystery Egg: dạng đầu tiên của dòng tiến hoá và không phải huyền thoại
export function listMysteryEggSpecies(species) {
  const evolvedForms = new Set(Object.values(species).flatMap((entry) => (entry.evolutions || []).map((evolution) => evolution.into)));
  // dạng chọn lúc sinh ra (formOf: cỡ Pumpkaboo, Maushold bốn con) nở từ trứng của loài gốc
  return Object.keys(species).filter((id) => !species[id].legendary && !species[id].formOf && !evolvedForms.has(id));
}
