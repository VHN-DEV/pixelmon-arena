// Huấn luyện viên NPC săn Pokémon hoang dã có tính toán như người chơi (logic thuần, có test; route-life.js dùng):
// - chỉ săn con không mạnh hơn Pokémon của mình quá nhiều;
// - cho Pokémon của mình đánh cho con hoang dã yếu đi, máu còn ít mới ném bóng, và đánh nhẹ tay vì Pokémon ngất thì không bắt được;
// - Pokémon của mình sắp gục (ít máu, hay không chịu nổi cú húc mạnh nhất của con hoang dã) thì liều ném luôn; nó gục thì thu về,
//   con hoang dã chạy mất;
// - chọn bóng theo con mồi (con hiếm hay cấp cao dùng Ultra Ball); thoát ra thì đánh tiếp rồi ném quả khác, hết bóng thì thôi.

export const HUNT_LEVEL_MARGIN = 5;     // không săn con cao hơn Pokémon của mình quá chừng này cấp
export const THROW_AT_HP = 0.35;        // máu con hoang dã còn chừng này (phần) thì ném bóng
export const RISKY_BUDDY_HP = 0.3;      // Pokémon của mình còn ít máu hơn thì ném luôn, không đánh tiếp
export const MAX_THROWS = 3;            // số bóng mỗi lần săn
export const LOWEST_PREY_HP = 0.05;     // đánh nhẹ tay: con hoang dã không bao giờ ngất
const HIT_DAMAGE = 0.22;                // phần máu mất mỗi cú húc khi hai con cùng cấp
const LEVEL_EDGE = [0.5, 2];            // chênh cấp nhân sát thương, giới hạn trong khoảng này
const HIT_SPREAD = 0.4;                 // sát thương dao động ±20%
const ULTRA_LEVEL = 30, GREAT_LEVEL = 15;
// tỉ lệ bắt như trận của người chơi (Battle.catchChance) nhưng gọn: máu càng thấp càng dễ, con hiếm khó gấp đôi
const BASE_CATCH = 0.12, HP_CATCH = 0.6, RARE_CATCH = 0.5, MAX_CATCH = 0.95;

export function isWorthHunting(buddyLevel, preyLevel) {
  return preyLevel <= buddyLevel + HUNT_LEVEL_MARGIN;
}

// Phần máu (0..1) bên bị húc mất sau một cú húc; random() trong [0, 1)
export function findHitDamage(attackerLevel, defenderLevel, random) {
  const edge = Math.min(LEVEL_EDGE[1], Math.max(LEVEL_EDGE[0], attackerLevel / defenderLevel));
  return HIT_DAMAGE * edge * (1 - HIT_SPREAD / 2 + random() * HIT_SPREAD);
}

// worstHit: phần máu Pokémon của mình mất nếu con hoang dã húc mạnh nhất (findHitDamage với random() = 1)
export function shouldThrow(preyHp, buddyHp, worstHit = 0) {
  return preyHp <= THROW_AT_HP || buddyHp <= Math.max(RISKY_BUDDY_HP, worstHit);
}

export function pickHuntBall(preyLevel, isRare) {
  if (isRare || preyLevel >= ULTRA_LEVEL) return 'ultra_ball';
  return preyLevel >= GREAT_LEVEL ? 'great_ball' : 'poke_ball';
}

// ballRate: hệ số của bóng (ITEMS[id].ball: Poké Ball 1, Great Ball 1.6, Ultra Ball 2.4)
export function findHuntCatchChance(preyHp, ballRate, isRare) {
  const hpPart = (1 - (2 / 3) * preyHp) * HP_CATCH;
  return Math.min(MAX_CATCH, (BASE_CATCH + hpPart) * ballRate * (isRare ? RARE_CATCH : 1));
}
