// Cỡ Pokémon trên bản đồ so với nhân vật người, theo chiều cao thật của loài (species-facts.js, PG.SPECIES_HEIGHT_M).
// Không theo đúng tỉ lệ thật mà lấy căn bậc hai của tỉ lệ chiều cao: loài tí hon vẫn nhìn thấy, loài khổng lồ không lấp màn hình,
// mà thứ tự to nhỏ vẫn đúng: Pikachu (0,4 m) cao nửa người, Charizard (1,7 m) ngang người, Onix (8,8 m) hơn hai lần người.

// chiều cao nhân vật người trên bản đồ, tính theo mét
export const TRAINER_HEIGHT_M = 1.6;
// thấp nhất và cao nhất so với người: Joltik (0,1 m) vẫn thấy rõ, Wailord (14,5 m) không che hết khung nhìn
export const MIN_MAP_HEIGHT_RATIO = 0.35;
export const MAX_MAP_HEIGHT_RATIO = 2.6;

// Chiều cao Pokémon trên bản đồ chia cho chiều cao nhân vật người (1: cao bằng người)
export function findMapHeightRatio(heightM) {
  return Math.min(MAX_MAP_HEIGHT_RATIO, Math.max(MIN_MAP_HEIGHT_RATIO, Math.sqrt(heightM / TRAINER_HEIGHT_M)));
}
