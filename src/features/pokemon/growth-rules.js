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

// Vitamin, lông vũ (amount dương) hay quả mọng giảm điểm nỗ lực (amount âm) đổi điểm nỗ lực của một chỉ số.
// Cộng thì vẫn giữ giới hạn 252 mỗi chỉ số, 510 tổng; trừ thì không xuống dưới 0. Trả về object mới.
export function changeEffort(evs, stat, amount) {
  if (amount > 0) return addEffort(evs, { [stat]: amount });
  return { ...evs, [stat]: Math.max(0, evs[stat] + amount) };
}

// Đồ cầm luyện điểm nỗ lực như game gốc (game-data.js): Power Weight, Power Bracer... (power: { stat, amount }) cộng thêm
// amount điểm vào chỉ số của nó mỗi lần nhận; Macho Brace (effortMultiplier) nhân đôi điểm nhận được.
export function boostEffortYield(effortYield, heldItem) {
  if (!heldItem || !(heldItem.power || heldItem.effortMultiplier)) return effortYield;
  const boosted = {};
  for (const stat of STAT_KEYS) boosted[stat] = (effortYield[stat] || 0) * (heldItem.effortMultiplier || 1);
  if (heldItem.power) boosted[heldItem.power.stat] += heldItem.power.amount;
  return boosted;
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

// ---------- Tiến hoá: các nhánh của mỗi loài nằm ở evolution-data.js (tools/import-evolution-data.mjs)
// nhánh tiến hoá theo thân thiết (Crobat, Espeon) cần chừng này độ thân thiết lúc lên cấp; game gốc cần 160/255
export const EVOLVE_FRIENDSHIP = 70;

// Nhánh tiến hoá mà Pokémon mon ({ level, friendship, gender, atk, def, nature, moveTypes }) đi được, null nếu không có nhánh nào hợp;
// nhánh đứng trước được chọn trước. Nhánh extra (Shedinja) không tự đi: nó xuất hiện kèm nhánh chính (ui.js).
// item: vật phẩm vừa dùng từ túi, null khi vừa lên cấp (nhánh cần vật phẩm chỉ đi khi dùng đúng vật phẩm đó, hay một trong
// các món items như kẹo của Milcery). period: giờ trong ngày (PG.timeOfDay), cho nhánh chỉ xảy ra ban ngày hay ban đêm.
export function findEvolution(rules, mon, item, period) {
  return (rules || []).find((rule) => !rule.extra && (rule.items || [rule.item || null]).includes(item)
    && (!rule.level || mon.level >= rule.level)
    && (!rule.friendship || mon.friendship >= EVOLVE_FRIENDSHIP)
    && (!rule.time || rule.time === period)
    && (!rule.gender || rule.gender === mon.gender)
    && (rule.atkVsDef === undefined || Math.sign(mon.atk - mon.def) === rule.atkVsDef)
    && (!rule.natures || rule.natures.includes(mon.nature))
    && (!rule.moveType || mon.moveTypes.includes(rule.moveType))) || null;
}

// Dạng của Pokémon vừa sinh ra (bắt gặp, nở, tặng) hay vừa tiến hoá thành loài species (roster.js), null là giữ loài đó:
// con cái của loài có dạng cái riêng mang dạng cái (Meowstic, Indeedee); loài có dạng ngẫu nhiên (birthForms: cỡ Pumpkaboo,
// Maushold bốn con) chọn theo roll, số trong [0, 1).
export function findBirthForm(species, gender, roll) {
  if (gender === 'female' && species.femaleForm) return species.femaleForm;
  for (const [form, chance] of species.birthForms || []) {
    roll -= chance;
    if (roll < 0) return form;
  }
  return null;
}

// Một phần Pokémon hoang dã yếu hơn hẳn cấp vùng, xuống tới nửa cấp vùng (vẫn trong khoảng cấp của dạng tiến hoá),
// để đi xa vẫn gặp con cấp thấp mà bắt
export const WILD_LOW_LEVEL_CHANCE = 0.3;
export const WILD_LOW_LEVEL_SHARE = 0.5;

// random: hàm trả số trong [0, 1) như Math.random
export function rollWildLevel(zoneLevel, band, random) {
  const range = findWildLevelRange(zoneLevel, band);
  if (!range) return null;
  let [low, high] = range;
  if (random() < WILD_LOW_LEVEL_CHANCE) {
    low = Math.max(MIN_WILD_LEVEL, band[0], Math.min(low, Math.floor(zoneLevel * WILD_LOW_LEVEL_SHARE)));
  }
  return low + Math.floor(random() * (high - low + 1));
}

// ---------- Độ thân thiết giữa Pokémon và người chơi: 0–100, mỗi lần chỉ tăng vài phần mười nên rất khó lên tối đa.
// Thân thiết tối đa thì Pokémon có dạng Mega tiến hoá Mega được mà không cần đá.
export const MAX_FRIENDSHIP = 100;
// tăng bao nhiêu mỗi lần: xoa đầu, chơi cùng, cùng thắng một trận (cho ăn quả thì theo từng loại quả, xem game-data.js)
export const FRIENDSHIP_GAINS = { pet: 0.3, play: 0.6, battle: 0.2 };
const MINUTE_MS = 60 * 1000;
// phải chờ chừng này giữa hai lần xoa đầu / chơi cùng một con, để không bấm liên tục cho đầy
export const CARE_COOLDOWN_MS = { pet: 5 * MINUTE_MS, play: 20 * MINUTE_MS };
// làm tròn tới 0,1 để cộng nhiều lần số lẻ không sinh sai số (0,1 + 0,2 = 0,30000000000000004)
const FRIENDSHIP_STEPS = 10;

function roundFriendship(value) {
  return Math.round(value * FRIENDSHIP_STEPS) / FRIENDSHIP_STEPS;
}

// Độ thân thiết đọc từ save: số 0..100 làm tròn 0,1; thiếu hay sai kiểu thì 0
export function readFriendship(saved) {
  if (typeof saved !== 'number' || !Number.isFinite(saved)) return 0;
  return roundFriendship(Math.max(0, Math.min(MAX_FRIENDSHIP, saved)));
}

export function addFriendship(current, amount) {
  return readFriendship(current + amount);
}

// Còn phải chờ bao lâu (ms) mới chăm kiểu kind được nữa; lastAt là lúc chăm lần trước (không có thì 0: làm ngay được)
export function findCareWaitMs(kind, lastAt, now) {
  if (!Number.isFinite(lastAt)) return 0;
  return Math.max(0, lastAt + CARE_COOLDOWN_MS[kind] - now);
}

// Lúc chăm gần nhất { pet, play } đọc từ save: chỉ giữ số hợp lệ
export function readCareTimes(saved) {
  const careAt = {};
  for (const kind of Object.keys(CARE_COOLDOWN_MS)) {
    if (saved && Number.isFinite(saved[kind])) careAt[kind] = saved[kind];
  }
  return careAt;
}
