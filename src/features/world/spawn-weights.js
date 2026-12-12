// Trọng số gặp Pokémon hoang dã theo vùng: mỗi vùng ưu tiên loài cùng đời với nó (Kanto: Gen 1, Johto: Gen 2),
// loài đời khác vẫn gặp nhưng hiếm hơn. World.pickWildSpecies nhân trọng số này vào cơ hội gặp từng loài.

// id vùng (PG.REGIONS) -> đời Pokémon của vùng đó
export const REGION_GENERATIONS = { 1: 1, 2: 2 };
// loài khác đời với vùng chỉ còn chừng này phần cơ hội gặp so với loài cùng đời
export const OTHER_GENERATION_WEIGHT = 0.25;

// generation: đời của loài (roster.js, gen); vùng chưa ghi đời thì mọi loài như nhau
export function findRegionSpawnWeight(generation, regionId) {
  const home = REGION_GENERATIONS[regionId];
  return !home || generation === home ? 1 : OTHER_GENERATION_WEIGHT;
}
