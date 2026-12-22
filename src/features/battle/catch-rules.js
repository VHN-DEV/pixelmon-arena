// Tỉ lệ bắt Pokémon hoang dã, dùng chung cho trận cũ (battle-engine.js) và trận engine pixelmon-battle (pb/pb-battle.js):
// máu còn ít, cấp thấp thì dễ bắt; huyền thoại khó hơn nhiều; bóng tốt nhân thêm; tối đa MAX_CATCH_CHANCE, chỉ Master Ball chắc chắn.
// Bóng đặc biệt như trong phim: hệ số bắt khi đúng hoàn cảnh lấy theo bản gốc, sai hoàn cảnh thì chỉ như Poké Ball.
// Trận ở đây diễn ra liên tục nên "lượt đầu" và "số lượt" của bản gốc được đổi thành số giây đã đánh.
export const MAX_CATCH_CHANCE = 0.95;         // không gì chắc chắn, trừ Master Ball
const QUICK_BALL_SECONDS = 5;                 // Quick Ball: mấy giây đầu sau màn giới thiệu
const TIMER_BALL_FULL_SECONDS = 30;           // Timer Ball tăng dần tới ×4 sau ngần này giây
const FAST_BALL_MIN_SPEED = 100;              // Fast Ball: loài có chỉ số Tốc gốc từ mức này
// Heavy Ball: [cân nặng tối thiểu (kg, species-facts.js), hệ số], xét từ nặng nhất; nhẹ hơn 100 kg thì như Poké Ball
const HEAVY_BALL_TIERS = [[300, 4], [200, 3], [100, 2]];
// Ultra Beast như Ultra Sun / Ultra Moon: mọi bóng trừ Beast Ball (và Master Ball) chỉ còn 1/10 tác dụng
const ULTRA_BEAST_OTHER_BALL = 0.1;

// Mỗi rule nhận { enemyMon, playerMon, fightSeconds, battleOpts } và trả hệ số của bóng đó
const BALL_RULES = {
  net_ball: ({ enemyMon }) => (enemyMon.types.includes('water') || enemyMon.types.includes('bug') ? 3.5 : 1),
  nest_ball: ({ enemyMon }) => Math.max(1, (41 - enemyMon.level) / 10),
  dusk_ball: ({ battleOpts }) => (battleOpts.tod && battleOpts.tod.period === 'night' ? 3 : 1),
  quick_ball: ({ fightSeconds }) => (fightSeconds <= QUICK_BALL_SECONDS ? 5 : 1),
  timer_ball: ({ fightSeconds }) => 1 + 3 * Math.min(1, Math.max(0, fightSeconds) / TIMER_BALL_FULL_SECONDS),
  repeat_ball: ({ enemyMon, battleOpts }) => (battleOpts.hasCaught && battleOpts.hasCaught(enemyMon.species) ? 3.5 : 1),
  level_ball: ({ enemyMon, playerMon }) => {
    const levelRatio = playerMon.level / enemyMon.level;
    if (levelRatio >= 4) return 8;
    if (levelRatio >= 2) return 4;
    return levelRatio > 1 ? 2 : 1;
  },
  lure_ball: ({ battleOpts }) => (battleOpts.arena === 'ocean' ? 3 : 1),
  fast_ball: ({ enemyMon }) => (enemyMon.data.base.spd >= FAST_BALL_MIN_SPEED ? 4 : 1),
  heavy_ball: ({ enemyMon }) => {
    const tier = HEAVY_BALL_TIERS.find(([minKg]) => (PG.SPECIES_WEIGHT_KG[enemyMon.species] || 0) >= minKg);
    return tier ? tier[1] : 1;
  },
  // cùng loài với Pokémon đang ra sân của mình nhưng khác giới tính
  love_ball: ({ enemyMon, playerMon }) => {
    const isOppositeGender = playerMon.gender && enemyMon.gender && playerMon.gender !== enemyMon.gender;
    return playerMon.baseSpecies === enemyMon.baseSpecies && isOppositeGender ? 8 : 1;
  },
  moon_ball: ({ enemyMon }) => ((enemyMon.data.evolutions || []).some((evolution) => evolution.item === 'moon_stone') ? 4 : 1),
  dive_ball: ({ battleOpts }) => (battleOpts.arena === 'ocean' ? 3.5 : 1),
  dream_ball: ({ enemyMon }) => (enemyMon.status === 'sleep' ? 4 : 1),
  beast_ball: ({ enemyMon }) => (PG.ULTRA_BEASTS.includes(enemyMon.species) ? 5 : 0.1),
};

/**
 * @param {object} catchContext
 * @param {object} catchContext.enemyMon      Pokémon hoang dã (PG.Pokemon), máu và trạng thái đúng như lúc ném
 * @param {object} catchContext.playerMon     Pokémon của người chơi đang ra sân
 * @param {string} catchContext.ballType      mã bóng ('poke_ball'...)
 * @param {number} catchContext.berryRate     hệ số của quả vừa cho ăn (1 khi không cho ăn)
 * @param {number} catchContext.fightSeconds  số giây đã đánh, tính từ lúc hết màn giới thiệu
 * @param {object} catchContext.battleOpts    tuỳ chọn của trận: tod, arena, hasCaught, ownsItem
 * @returns {number} xác suất bắt được, 0..1
 */
export function calculateCatchChance({ enemyMon, playerMon, ballType, berryRate, fightSeconds, battleOpts }) {
  const rule = BALL_RULES[ballType];
  let multiplier = (rule ? rule({ enemyMon, playerMon, fightSeconds, battleOpts }) : PG.ITEMS[ballType].ball) * berryRate;
  if (multiplier === Infinity) return 1;
  // Catching Charm của người chơi: mọi quả bóng dễ bắt hơn một chút (key-items.js)
  if (battleOpts.ownsItem?.('catching_charm')) multiplier *= PG.ITEMS.catching_charm.catchMultiplier;
  if (PG.ULTRA_BEASTS.includes(enemyMon.species) && ballType !== 'beast_ball') multiplier *= ULTRA_BEAST_OTHER_BALL;
  const hpFactor = 1 - (2 / 3) * (enemyMon.hp / enemyMon.maxHp);
  const levelFactor = Math.max(0.35, 1 - enemyMon.level / 80);
  const rarity = enemyMon.data.legendary ? 0.15 : enemyMon.data.rare ? 0.5 : 1;
  const base = enemyMon.data.legendary ? 0.12 * rarity : 0.12;
  return Math.min(MAX_CATCH_CHANCE, (base + hpFactor * 0.85 * levelFactor * rarity) * multiplier);
}
