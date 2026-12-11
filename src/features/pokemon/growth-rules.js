// Luật nuôi dưỡng Pokémon: điểm nỗ lực (EV), công thức chỉ số, cấp Pokémon hoang dã theo dạng tiến hoá.
// Module thuần (không đụng PG hay DOM) để test bằng node --test; pokemon.js, world.js và giao diện dùng lại.

// đủ 6 chỉ số như bản gốc; khoá spd là Tốc độ, Sp. Atk/Sp. Def là spAtk/spDef
export const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];
export const MAX_LEVEL = 100;
export const MAX_IV = 31;

// ---------- Điểm nỗ lực (EV) như game gốc
// Mỗi Pokémon bị hạ trong trận cho điểm nỗ lực vào một chỉ số; kẹo chỉ cho XP, không cho điểm nỗ lực.
// Vì vậy cùng một cấp, con luyện bằng chiến đấu có chỉ số cao hơn con lên cấp bằng kẹo.
export const MAX_EV_PER_STAT = 252;
export const MAX_EV_TOTAL = 510;
// công thức gốc: cứ 4 điểm nỗ lực thêm 1 điểm chỉ số ở cấp 100
const EVS_PER_STAT_POINT = 4;
// loài càng mạnh (tổng chỉ số gốc) cho càng nhiều điểm, 1 tới 3 như game gốc
const EFFORT_YIELD_TIERS = [
  { maxBaseTotal: 329, points: 1 },
  { maxBaseTotal: 479, points: 2 },
  { maxBaseTotal: Infinity, points: 3 },
];

// Điểm nỗ lực đọc từ save (hoặc dữ liệu nhận qua mạng): số nguyên 0..252 mỗi chỉ số, tổng không quá 510.
// Thiếu hay sai kiểu thì là 0; tổng lố thì cắt bớt ở các chỉ số sau.
export function createEvs(saved) {
  const evs = {};
  let total = 0;
  for (const stat of STAT_KEYS) {
    const value = saved && Number.isInteger(saved[stat]) ? Math.max(0, Math.min(MAX_EV_PER_STAT, saved[stat])) : 0;
    evs[stat] = Math.min(value, MAX_EV_TOTAL - total);
    total += evs[stat];
  }
  return evs;
}

export function countEvs(evs) {
  return STAT_KEYS.reduce((total, stat) => total + evs[stat], 0);
}

// Cộng điểm nỗ lực vừa kiếm được, giữ giới hạn từng chỉ số và tổng. Trả về object mới.
export function addEffort(evs, effortYield) {
  const next = { ...evs };
  let room = MAX_EV_TOTAL - countEvs(evs);
  for (const stat of STAT_KEYS) {
    const gain = Math.min(effortYield[stat] || 0, MAX_EV_PER_STAT - next[stat], room);
    if (gain <= 0) continue;
    next[stat] += gain;
    room -= gain;
  }
  return next;
}

// Điểm nỗ lực một loài cho khi bị hạ: dồn vào chỉ số gốc cao nhất của loài (bằng nhau thì lấy chỉ số đứng trước),
// nên hạ Machamp thì tăng Tấn công, hạ Alakazam thì tăng Tấn công đặc biệt.
export function calculateEffortYield(baseStats) {
  const baseTotal = STAT_KEYS.reduce((total, stat) => total + baseStats[stat], 0);
  const bestStat = STAT_KEYS.reduce((best, stat) => (baseStats[stat] > baseStats[best] ? stat : best));
  const tier = EFFORT_YIELD_TIERS.find((entry) => baseTotal <= entry.maxBaseTotal);
  return { [bestStat]: tier.points };
}

// Công thức của game gốc: IV và điểm nỗ lực cộng vào gấp đôi chỉ số gốc của loài
export function calculateStat(base, level, iv, ev = 0) {
  return Math.floor(((2 * base + iv + Math.floor(ev / EVS_PER_STAT_POINT)) * level) / 100) + 5;
}

export function calculateHp(base, level, iv, ev = 0) {
  return Math.floor(((2 * base + iv + Math.floor(ev / EVS_PER_STAT_POINT)) * level) / 100) + level + 10;
}

// Phần trăm IV so với tối đa (6 × 31), để người chơi so nhanh con nào đáng giữ lại bồi dưỡng
export function calculateIvPercent(ivs) {
  const total = STAT_KEYS.reduce((sum, stat) => sum + ivs[stat], 0);
  return Math.round((total / (STAT_KEYS.length * MAX_IV)) * 100);
}

// ---------- Cấp Pokémon hoang dã theo dạng tiến hoá
// Dạng 1 gặp ở Lv 2–33, dạng 2 ở Lv 33–55, dạng 3 từ Lv 55, vì tới các mốc đó Pokémon đã tự tiến hoá.
// Loài không thuộc dòng tiến hoá nào (dạng 0: Lapras, Absol...) gặp ở mọi cấp.
export const MIN_WILD_LEVEL = 2;
export const STAGE_LEVEL_BANDS = { 1: [MIN_WILD_LEVEL, 33], 2: [33, 55], 3: [55, MAX_LEVEL] };
// cấp hoang dã lệch quanh cấp của vùng chừng này, để cùng một vùng có con cấp cao con cấp thấp cho người chơi chọn
export const WILD_LEVEL_SPREAD = 4;

// Khoảng cấp [thấp, cao] loài có thể có ngoài tự nhiên. evolveLevel: cấp loài tự tiến hoá (nếu tiến hoá theo cấp),
// từ cấp đó trở lên ngoài tự nhiên nó đã ở dạng sau.
export function findWildLevelBand(stage, evolveLevel) {
  const [low, high] = STAGE_LEVEL_BANDS[stage] || [MIN_WILD_LEVEL, MAX_LEVEL];
  return [low, evolveLevel ? Math.min(high, evolveLevel - 1) : high];
}

// Khoảng cấp gặp được loài có khoảng band ở vùng cấp zoneLevel; null nếu loài không xuất hiện ở vùng này
export function findWildLevelRange(zoneLevel, band) {
  const low = Math.max(MIN_WILD_LEVEL, zoneLevel - WILD_LEVEL_SPREAD, band[0]);
  const high = Math.min(zoneLevel + WILD_LEVEL_SPREAD, band[1]);
  return low <= high ? [low, high] : null;
}

// random: hàm trả số trong [0, 1) như Math.random
export function rollWildLevel(zoneLevel, band, random) {
  const range = findWildLevelRange(zoneLevel, band);
  if (!range) return null;
  const [low, high] = range;
  return low + Math.floor(random() * (high - low + 1));
}
