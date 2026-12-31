// Người dạy chiêu ở Trung tâm Pokémon (dữ liệu: src/data/pokemon/move-tutors.js). Hàm thuần, không đụng PG hay DOM.

/** Thị trấn của một vùng theo thứ tự trong bảng người dạy: quê nhà, các thị trấn có Gym, thị trấn Liên đoàn. */
export const tutorTownNames = (region) => [region.home, ...region.gyms.map((gym) => gym.city), region.leagueTown];

/**
 * Người dạy chiêu ở thị trấn townName của vùng region.
 * @returns {{ moves: string[], price: number } | null}  price: giá một lần dạy
 */
export function findTutor(region, tutors, townName) {
  const table = tutors[region.id];
  const index = table ? tutorTownNames(region).indexOf(townName) : -1;
  if (index < 0 || !table.towns[index]) return null;
  return { moves: table.towns[index], price: table.price.base + table.price.step * index };
}

/** Học được chiêu này từ người dạy: loài (dạng gốc khi đang Mega) có trong danh sách học được và chưa biết chiêu đó. */
export const canLearnFromTutor = (mon, moveId, learners) => !mon.moves.includes(moveId) && Boolean(learners[moveId]?.includes(mon.baseSpecies || mon.species));
