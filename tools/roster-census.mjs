// Kiểm kê roster so với toàn bộ loài và dạng (forme) chính thức trong dữ liệu Showdown của D:\Projects\pokemon,
// để theo dõi kế hoạch bổ sung đủ Pokémon. Với mỗi nhóm dạng in ra:
//   - số mục Showdown có, số game đã có;
//   - số mục có sheet PMD đủ cho bản đồ trên SpriteCollab (commit ghim SPRITECOLLAB_COMMIT, đủ mọi hành động trong ACTIONS), và bản shiny của nó;
//   - số mục có ảnh Gen 5 tĩnh (ảnh chân dung) và ảnh Gen 5 động (ảnh trong trận) trong kho sprite Showdown;
//   - số mục thiếu sheet PMD nhưng có ảnh Gen 5 động, dùng tạm trên bản đồ.
// Kèm ba danh sách: loài còn thiếu trong các dòng tiến hoá game đã có (đợt 3a của kế hoạch),
// loài gốc chưa có trong game mà SpriteCollab chưa có sheet PMD đủ, và mục thiếu cả sheet PMD lẫn ảnh động
// (trên bản đồ chỉ còn ảnh tĩnh nhún, hoặc mượn ảnh của loài gốc).
// Chỉ đọc, không ghi file nào trong repo. Chạy lại mỗi khi dời mốc ghim Showdown hoặc SpriteCollab.
// Chạy từ thư mục gốc: node tools/roster-census.mjs [thư-mục-data-showdown] [thư-mục-sprites-showdown]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { BASE_FORM_KEY, FEMALE_KEY, SHINY_KEY, findTrackerKeys, findTrackerNode, hasFullSheets, loadTracker } from './pmd-sprites.mjs';
import { findGeneration } from './showdown-data.mjs';

const ROOT = process.cwd();
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const SHOWDOWN_SPRITES = process.argv[3] || 'D:/Projects/pokemon/assets/sprites';
// ảnh động Gen 5 của loài Showdown chưa có (đa số từ Gen 6) nằm ở kho PokéAPI cạnh đó, như tools/import-pokemon-portraits.mjs
const ANIMATED_ROOTS = [SHOWDOWN_SPRITES, path.join(SHOWDOWN_SPRITES, '..', 'pokeapi')];
// không phải Pokémon chính thức: CAP, MissingNo (số dex 0 hay âm) và Pokéstar (phim trong game)
const UNOFFICIAL_TAG = 'Pokestar';
const REGIONAL_FORME = /^(Alola|Galar|Hisui|Paldea)/;

// thứ tự in các nhóm, như bảng trong kế hoạch
const GROUPS = ['base', 'regional', 'mega', 'primal', 'switchable', 'battle-only', 'other', 'cosmetic', 'gigantamax', 'totem'];
const GROUP_LABELS = {
  base: 'Loài gốc', regional: 'Dạng vùng miền', mega: 'Mega', primal: 'Primal',
  switchable: 'Đổi dạng ngoài trận', 'battle-only': 'Chỉ đổi trong trận', other: 'Dạng khác (giới tính, cỡ...)',
  cosmetic: 'Dạng trang trí', gigantamax: 'Gigantamax', totem: 'Totem',
};

const require = createRequire(import.meta.url);
const { Pokedex } = require(path.join(SHOWDOWN_DATA, 'pokedex.js'));
const toShowdownId = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Loài và dạng Mega game đã có: nạp file dữ liệu như trình duyệt (chỉ cần window.PG); id game "raichu_alola" ứng với id Showdown "raichualola"
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
for (const file of ['src/data/pokemon/roster.js', 'src/data/pokemon/mega-forms.js']) {
  await import('file:///' + path.join(ROOT, file).replace(/\\/g, '/'));
}
const gameIds = new Set([...Object.keys(PG.SPECIES), ...Object.keys(PG.MEGA_FORMS)].map(id => id.replace(/_/g, '')));

function isOfficial(entry) {
  return entry.num > 0 && !(entry.tags || []).includes(UNOFFICIAL_TAG);
}

function findGroup(entry) {
  if (entry.isCosmeticForme) return 'cosmetic';
  const forme = entry.forme;
  if (!forme) return 'base';
  if (forme.startsWith('Mega')) return 'mega';
  if (forme === 'Primal') return 'primal';
  if (forme.includes('Gmax')) return 'gigantamax';
  if (forme.includes('Totem')) return 'totem';
  // Darmanitan-Galar-Zen là dạng trong trận dù có chữ Galar: xét battleOnly trước vùng miền
  if (entry.battleOnly) return 'battle-only';
  if (REGIONAL_FORME.test(forme)) return 'regional';
  if (entry.changesFrom) return 'switchable';
  return 'other';
}

// Mọi mục chính thức: loài, dạng có mục riêng, và dạng trang trí chỉ ghi tên trong cosmeticFormes của loài gốc (không có số dex riêng)
function listOfficialEntries() {
  const entries = [];
  for (const [id, entry] of Object.entries(Pokedex)) {
    if (entry.isCosmeticForme || !isOfficial(entry)) continue;
    entries.push({ id, entry });
    for (const name of entry.cosmeticFormes || []) {
      const forme = name.slice(entry.name.length + 1);
      entries.push({ id: toShowdownId(name), entry: { num: entry.num, name, baseSpecies: entry.name, forme, isCosmeticForme: true } });
    }
  }
  return entries;
}

// Đường nhánh bản shiny cạnh bản thường: dạng gốc ở 0000/0001, con cái ở 0000/0001/0002, dạng có tên ở <dạng>/0001
function findShinyKeys(keys) {
  if (!keys) return null;
  if (keys.length === 1) return [keys[0], BASE_FORM_KEY, SHINY_KEY];
  // con cái là đường 4 khoá <dex>/0000/0000/0002 (findTrackerKeys); dạng có tên chỉ 2 khoá, khoá dạng có thể cũng là 0002
  if (keys.length === 4) return [keys[0], BASE_FORM_KEY, SHINY_KEY, FEMALE_KEY];
  return [...keys, SHINY_KEY];
}

// Tên ảnh trong kho sprite Showdown: "charizard-megax", "vivillon-icysnow"
function showdownSpriteName(entry) {
  const base = toShowdownId(entry.baseSpecies || entry.name);
  return entry.forme ? `${base}-${toShowdownId(entry.forme)}` : base;
}

function hasStillSprite(entry) {
  return fs.existsSync(path.join(SHOWDOWN_SPRITES, 'gen5', showdownSpriteName(entry) + '.png'));
}

function hasAnimatedSprite(entry) {
  return ANIMATED_ROOTS.some(root => fs.existsSync(path.join(root, 'gen5ani', showdownSpriteName(entry) + '.gif')));
}

// Loài còn thiếu trong các dòng tiến hoá game đã có: đi lên dạng trước và xuống mọi nhánh tiến hoá của từng loài trong game
function findMissingLineMembers() {
  const missing = new Set();
  const visit = (id) => {
    const entry = Pokedex[id];
    if (!entry) return;
    const relatives = [entry.prevo, ...(entry.evos || [])].filter(Boolean).map(toShowdownId);
    for (const relative of relatives) {
      if (gameIds.has(relative) || missing.has(relative) || !isOfficial(Pokedex[relative])) continue;
      missing.add(relative);
      visit(relative);
    }
  };
  for (const id of gameIds) visit(id);
  return [...missing].sort((a, b) => Pokedex[a].num - Pokedex[b].num);
}

const tracker = await loadTracker();
const rows = Object.fromEntries(GROUPS.map(group => [group, { total: 0, inGame: 0, pmdSheets: 0, pmdShiny: 0, gen5Still: 0, gen5Animated: 0, gifOnMap: 0 }]));
const newSpeciesWithoutSheets = [];
const withoutMapAnimation = [];
for (const { id, entry } of listOfficialEntries()) {
  const group = findGroup(entry);
  const row = rows[group];
  const keys = findTrackerKeys(tracker, entry), node = findTrackerNode(tracker, keys);
  const inGame = gameIds.has(id);
  const fullSheets = hasFullSheets(node);
  row.total++;
  if (inGame) row.inGame++;
  if (fullSheets) row.pmdSheets++;
  if (hasFullSheets(findTrackerNode(tracker, findShinyKeys(keys)))) row.pmdShiny++;
  const animated = hasAnimatedSprite(entry);
  if (hasStillSprite(entry)) row.gen5Still++;
  if (animated) row.gen5Animated++;
  if (!fullSheets && animated) row.gifOnMap++;
  if (!fullSheets && !animated) withoutMapAnimation.push(entry.name);
  if (group === 'base' && !inGame && !fullSheets) newSpeciesWithoutSheets.push(entry.name);
}

console.log(`Showdown: ${SHOWDOWN_DATA}`);
console.log(`Game: ${PG.SPECIES ? Object.keys(PG.SPECIES).length : 0} loài và dạng trong roster.js, ${Object.keys(PG.MEGA_FORMS).length} dạng Mega/Primal\n`);
console.table(Object.fromEntries(GROUPS.map(group => [GROUP_LABELS[group], rows[group]])));

const lineMembers = findMissingLineMembers();
const byGeneration = {};
for (const id of lineMembers) {
  const generation = 'Gen ' + findGeneration(Pokedex[id]);
  byGeneration[generation] = (byGeneration[generation] || 0) + 1;
}
console.log(`\nĐợt 3a: ${lineMembers.length} loài còn thiếu trong các dòng tiến hoá game đã có`, byGeneration);
console.log(lineMembers.map(id => Pokedex[id].name).join(', '));
console.log(`\nLoài gốc chưa có trong game và chưa có sheet PMD đủ trên SpriteCollab: ${newSpeciesWithoutSheets.length}`);
console.log(newSpeciesWithoutSheets.join(', '));
console.log(`\nThiếu cả sheet PMD lẫn ảnh Gen 5 động: ${withoutMapAnimation.length}`);
console.log(withoutMapAnimation.join(', '));
