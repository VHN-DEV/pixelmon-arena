// Cỡ Pokémon trên bản đồ so với nhân vật người, theo chiều cao thật của loài (species-facts.js, PG.SPECIES_HEIGHT_M).
// Gần đúng tỉ lệ thật như trong phim (tỉ lệ chiều cao mũ SIZE_EXPONENT, chỉ nén nhẹ): Pikachu (0,4 m) tới ngang đùi người (~1/3),
// Charizard (1,7 m) ngang người, Snorlax (2,1 m) hơn người, Onix (8,8 m) cao gấp 3,5 lần người; loài tí hon vẫn nhìn thấy,
// loài khổng lồ không lấp màn hình.

// chiều cao nhân vật người trên bản đồ, tính theo mét
export const TRAINER_HEIGHT_M = 1.6;
// 1 là đúng tỉ lệ thật; nhỏ hơn 1 thì nén chênh lệch lại cho loài tí hon và khổng lồ còn vừa màn hình
export const SIZE_EXPONENT = 0.75;
// thấp nhất và cao nhất so với người: Joltik (0,1 m) vẫn thấy rõ, Wailord (14,5 m) không che hết khung nhìn
export const MIN_MAP_HEIGHT_RATIO = 0.3;
export const MAX_MAP_HEIGHT_RATIO = 4;

// Chiều cao Pokémon trên bản đồ chia cho chiều cao nhân vật người (1: cao bằng người)
export function findMapHeightRatio(heightM) {
  return Math.min(MAX_MAP_HEIGHT_RATIO, Math.max(MIN_MAP_HEIGHT_RATIO, (heightM / TRAINER_HEIGHT_M) ** SIZE_EXPONENT));
}
