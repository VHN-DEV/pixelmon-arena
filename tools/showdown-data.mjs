// Dữ liệu loài suy ra từ Pokédex của Showdown (D:\Projects\pokemon), dùng chung cho các công cụ import-*,
// để thêm loài mới chỉ cần thêm tên loài, không phải ghi tay bảng giới tính, huyền thoại hay tiến hoá.
import path from 'node:path';
import { createRequire } from 'node:module';

export const DEFAULT_SHOWDOWN_DATA = 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const require = createRequire(import.meta.url);

export function loadPokedex(showdownDataDir = DEFAULT_SHOWDOWN_DATA) {
  return require(path.join(showdownDataDir, 'pokedex.js')).Pokedex;
}

export const toShowdownId = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Tên ảnh trong kho sprite Showdown: "charizard-megax", "mrmime-galar", "toxtricity-lowkey"
export function showdownSpriteName(entry) {
  const base = toShowdownId(entry.baseSpecies || entry.name);
  return entry.forme ? `${base}-${toShowdownId(entry.forme)}` : base;
}

// Mục Showdown của một loài trong game theo tên: game ghi dạng vùng miền "Raichu (Alola)", Showdown ghi "Raichu-Alola"
export function findEntry(pokedex, name) {
  return pokedex[toShowdownId(name.replace(/ \((.+)\)$/, '-$1'))];
}

// Tỉ lệ cái của loài; null là loài không có giới tính
export function findFemaleRatio(entry) {
  if (entry.gender === 'N') return null;
  if (entry.gender) return entry.gender === 'F' ? 1 : 0;
  return entry.genderRatio ? entry.genderRatio.F : 0.5;
}

// Thẻ Showdown tính là huyền thoại trong game (Ultra Beast và Paradox không tính)
const LEGENDARY_TAGS = ['Sub-Legendary', 'Restricted Legendary', 'Mythical'];

// Dạng của loài (Articuno-Galar) không ghi thẻ riêng nên lấy thẻ của loài gốc
const tagsOf = (pokedex, entry) => entry.tags || (entry.baseSpecies && pokedex[toShowdownId(entry.baseSpecies)].tags) || [];
export function isLegendary(pokedex, entry) {
  return tagsOf(pokedex, entry).some((tag) => LEGENDARY_TAGS.includes(tag));
}
// Mythical (Mew, Celebi...) chỉ có qua sự kiện, không gặp ngoài tự nhiên
export const isMythical = (pokedex, entry) => tagsOf(pokedex, entry).includes('Mythical');

// số dex cuối của mỗi đời (Gen 1 tới 1, Gen 2 tới 251...)
const GENERATION_LAST_DEX = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
// dạng vùng miền thuộc đời của vùng đó (Raichu-Alola là Gen 7), như Showdown
const REGIONAL_FORME_GENERATION = { Alola: 7, Galar: 8, Hisui: 8, Paldea: 9 };

// Vùng của dạng vùng miền (Alola, Galar, Hisui, Paldea); undefined với loài và dạng khác
const findFormeRegion = (entry) => Object.keys(REGIONAL_FORME_GENERATION).find((name) => (entry.forme || '').startsWith(name));

// Đời Pokémon của loài hay dạng: theo số dex, dạng vùng miền theo vùng
export function findGeneration(entry) {
  const region = findFormeRegion(entry);
  return region ? REGIONAL_FORME_GENERATION[region] : GENERATION_LAST_DEX.findIndex((lastDex) => entry.num <= lastDex) + 1;
}

// Các mục Showdown trong game mà entry tiến hoá thành, theo evos của Showdown:
//   - dạng giữa game chưa có thì đi tiếp xuống (chưa có Ivysaur thì Bulbasaur lên thẳng Venusaur);
//   - game không có vùng Alola, Galar, Hisui, Paldea nên dạng vùng miền chỉ tiến hoá từ dạng cùng vùng
//     (Pikachu không lên Raichu-Alola, Quilava không lên Typhlosion-Hisui): các dạng đó chỉ gặp ngoài tự nhiên.
// inGame(entry): mục Showdown đó có trong game không
export function findEvolutionTargets(pokedex, entry, inGame) {
  const targets = [];
  const visit = (from) => {
    for (const name of from.evos || []) {
      const into = pokedex[toShowdownId(name)];
      if (findFormeRegion(into) && into.forme !== entry.forme) continue;
      if (inGame(into)) targets.push(into);
      else visit(into);
    }
  };
  visit(entry);
  return targets;
}
