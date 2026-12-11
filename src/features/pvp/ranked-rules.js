// Luật đấu xếp hạng dùng chung cho máy chủ (worker/matchmaker.js tính điểm) và game (hiện bậc, phát thưởng mốc).
// Thang rank, điểm thắng / thua và thưởng chuỗi thắng theo đấu xếp hạng của Pokémon TCG Pocket (mùa A4,
// bảng ở https://www.serebii.net/tcgpocket/rankedmatch/seasona4.shtml): thắng luôn +10, thua bị trừ nhiều hơn khi rank cao.

export const START_POINTS = 0;
const WIN_POINTS = 10;
// Thưởng thêm theo số trận thắng liên tiếp tính cả trận này: 2 trận +3, 3 trận +6, 4 trận +9, từ 5 trận +12
const WIN_STREAK_BONUS = [0, 0, 3, 6, 9, 12];
// Trận với bot không có người thứ hai xác nhận kết quả (máy tự báo) nên chỉ tính nửa điểm
const BOT_MATCH_SHARE = 0.5;

// Beginner, Poké Ball, Great Ball, Ultra Ball mỗi loại chia Rank 1–4, trên cùng là Master Ball Rank.
// ranks: điểm cần để lên từng rank. lossPoints: điểm bị trừ khi thua ở loại bóng đó (Beginner thua không mất điểm).
// emblem: ảnh public/assets/ranks/<emblem>.png, huy hiệu mùa A4 lấy từ trang Serebii ở trên
// rồi xoá chữ "A4" trên tấm biển (tô lại bằng màu nền của biển) vì game không chia mùa.
// reward: thưởng mốc, một lần mỗi mùa ở lần đầu lên Rank 1 của mỗi loại bóng (balls/items: mã trong PG.ITEMS, money: ₽).
// seasonMoney, seasonItems: thưởng cuối mùa theo rank lúc mùa kết thúc; tiền theo từng rank, vật phẩm theo loại bóng.
const RANK_BALLS = [
  {
    name: 'Beginner', emblem: 'beginner', ranks: [0, 20, 50, 95], lossPoints: 0, reward: null,
    seasonMoney: [500, 1000, 1500, 2000], seasonItems: { balls: { poke_ball: 5 } },
  },
  {
    name: 'Poké Ball', emblem: 'pokeball', ranks: [145, 195, 245, 300], lossPoints: 5, reward: { money: 2000, balls: { poke_ball: 10 } },
    seasonMoney: [3000, 3500, 4000, 4500], seasonItems: { balls: { great_ball: 5 } },
  },
  {
    name: 'Great Ball', emblem: 'greatball', ranks: [355, 420, 490, 600], lossPoints: 5, reward: { money: 5000, balls: { great_ball: 10 } },
    seasonMoney: [6000, 7000, 8000, 9000], seasonItems: { balls: { ultra_ball: 5 } },
  },
  {
    name: 'Ultra Ball', emblem: 'ultraball', ranks: [710, 860, 1010, 1225], lossPoints: 7, reward: { money: 10000, balls: { ultra_ball: 10 } },
    seasonMoney: [12000, 14000, 16000, 18000], seasonItems: { balls: { ultra_ball: 10 }, items: { rare_candy: 1 } },
  },
  {
    name: 'Master Ball', emblem: 'masterball', ranks: [1450], lossPoints: 10, reward: { money: 50000, balls: { master_ball: 1 }, items: { rare_candy: 3 } },
    seasonMoney: [30000], seasonItems: { balls: { master_ball: 1 }, items: { rare_candy: 3 } },
  },
];
// ball: loại bóng, ranked-ui.js tô màu thẻ rank theo nó (rank-<ball> trong pvp.css).
// ballName, level: để game dịch tên bậc (ranked-session.js); level null với Master Ball Rank
export const RANK_TIERS = RANK_BALLS.flatMap((ball) => ball.ranks.map((minPoints, index) => {
  const isSingleRank = ball.ranks.length === 1;
  return {
    name: isSingleRank ? `${ball.name} Rank` : `${ball.name} Rank ${index + 1}`,
    ballName: ball.name,
    level: isSingleRank ? null : index + 1,
    ball: ball.emblem,
    emblem: isSingleRank ? ball.emblem : `${ball.emblem}${index + 1}`,
    minPoints,
    lossPoints: ball.lossPoints,
    reward: index === 0 ? ball.reward : null,
    seasonReward: { money: ball.seasonMoney[index], ...ball.seasonItems },
  };
}));

// Mốc trận bot thôi tính điểm (calculatePointChange)
const BOT_POINT_CEILING = RANK_TIERS.find((tier) => tier.ball === 'greatball').minPoints;

export function findTierIndex(points) {
  let index = 0;
  while (index + 1 < RANK_TIERS.length && points >= RANK_TIERS[index + 1].minPoints) index++;
  return index;
}

// Điểm cộng (dương) hoặc trừ (âm) sau một trận. winStreak: số trận thắng liên tiếp ngay trước trận này.
export function calculatePointChange(points, winStreak, hasWon, isBotMatch) {
  const change = hasWon
    ? WIN_POINTS + WIN_STREAK_BONUS[Math.min(winStreak + 1, WIN_STREAK_BONUS.length - 1)]
    : 0 - RANK_TIERS[findTierIndex(points)].lossPoints;
  if (!isBotMatch) return change;
  // trận bot chỉ tính dưới Great Ball Rank 1 và không đưa điểm vượt mốc đó: rank cao chỉ lên được nhờ thắng người thật
  if (points >= BOT_POINT_CEILING) return 0;
  return Math.min(Math.round(change * BOT_MATCH_SHARE), BOT_POINT_CEILING - points);
}

// Mùa xếp hạng: mỗi tháng dương lịch (giờ UTC) là một mùa. Sang mùa mới thì điểm, rank và thưởng mốc tính lại từ đầu
// (máy chủ: carryIntoSeason trong worker/ranked-referee.js; game: giveRankRewards trong bootstrap.js).
// Mã mùa là số tháng kể từ năm 0 (năm × 12 + tháng); mùa 1 là tháng ra mắt đấu xếp hạng, 12/2026.
export const FIRST_SEASON = 2026 * 12 + 11;

export function findSeason(now) {
  const date = new Date(now);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

// Lúc mùa kết thúc (ms): 0 giờ UTC ngày đầu tháng sau
export function findSeasonEnd(season) {
  return Date.UTC(Math.floor(season / 12), (season % 12) + 1, 1);
}

// Số thứ tự mùa hiện cho người chơi: Season 1, Season 2…
export function findSeasonNumber(season) {
  return season - FIRST_SEASON + 1;
}

// Điểm không bao giờ âm
export function applyPointChange(points, change) {
  return Math.max(0, points + change);
}
