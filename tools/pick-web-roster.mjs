// Chọn các loài có trong bản web -> src/data/pokemon/web-roster.json (xem tools/web-assets.mjs: gói Free của Cloudflare chỉ nhận
// 20.000 file, ảnh đủ mọi loài là hơn 28.000). Bản web chỉ mang ảnh các loài này; loài khác vẫn đọc được từ save hay trao đổi
// với bản APK nhưng không gặp trên web (features/pokemon/web-roster.js).
// Cách chọn: luôn theo cả họ (tiến hoá, dạng, Mega, ghép), để Pokémon trên web không tiến hoá ra loài thiếu ảnh;
//   1. họ có loài mà code game gọi đích danh (starter, gym, sticker, thử thách Thẻ HLV...);
//   2. rồi theo độ đủ của hoạt ảnh trên dòng chính (bỏ qua dạng Mega và dạng phụ): đủ mọi hành động kèm ngã, đủ mọi hành động,
//      thiếu ở vài loài, chỉ có ảnh Gen 5; cùng mức thì số Pokédex nhỏ trước;
//   cho tới khi assets của bản web đạt WEB_FILE_TARGET file, chừa phần còn lại tới giới hạn cho ảnh thêm sau này.
// Chạy lại khi thêm loài hay ảnh: node tools/pick-web-roster.mjs (web-roster.test.mjs báo khi danh sách không còn khớp).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLOUDFLARE_FREE_FILE_LIMIT, countFiles, listSpeciesAssets, pixelmonBattleFilesOffWeb } from './web-assets.mjs';
import { GMAX_MOVES } from '../src/features/battle/max-move-rules.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ASSETS_DIR = path.join(ROOT, 'public/assets');
export const WEB_ROSTER_FILE = path.join(ROOT, 'src/data/pokemon/web-roster.json');
// chừa chừng 5.000 file dưới giới hạn cho ảnh và loài thêm sau này; ảnh Gigantamax của các họ đã có trên web
// và icon Max Soup, Dynamax Band (86 file) lấy từ phần chừa đó
// để bản web không mất loài người chơi có thể đã bắt; tệp engine trận mới mà bản web mang (public/pb) cũng lấy từ phần chừa đó
const PB_DIR = path.join(ROOT, 'public/pb');
const PB_WEB_FILES = fs.existsSync(PB_DIR) ? countFiles(PB_DIR) - pixelmonBattleFilesOffWeb().length : 0;
const WEB_FILE_TARGET = CLOUDFLARE_FREE_FILE_LIMIT - 5000 + 86 + PB_WEB_FILES;
// hành động của sheet PMD mà một loài cần để coi là đủ hoạt ảnh trên bản đồ (roster.js sprite)
const FULL_ANIMS = ['idle', 'walk', 'attack', 'hurt', 'charge', 'shoot'];
// chỗ không tính là code game gọi loài: chính dữ liệu loài, bản dịch, test, và màn trận engine pixelmon-battle (khoá loài của
// engine, không phải loài của pixelmon)
const NOT_GAME_CODE = /[\\/]data[\\/]pokemon[\\/]|[\\/]i18n[\\/]|\.test\.|[\\/]battle[\\/]pb[\\/]/;

// dữ liệu game gắn vào window.PG như trong trình duyệt; PG.t chỉ cần trả chữ gốc
globalThis.window = globalThis;
globalThis.PG = globalThis.PG || { t: (text) => text };
for (const file of ['roster.js', 'evolution-data.js', 'mega-forms.js']) await import(pathToFileURL(path.join(ROOT, 'src/data/pokemon', file)).href);
// loài thường, dạng Mega và dạng Gigantamax (pokemon.js tạo lúc chạy, đi cùng loài gốc như dạng Mega) chung một bảng: dạng nào cũng có ảnh riêng
const GMAX_FORMS = Object.fromEntries(Object.keys(GMAX_MOVES).map((id) => [id + '_gmax', { ...PG.SPECIES[id], megaFrom: id, sprite: undefined }]));
export const ALL_SPECIES = { ...PG.SPECIES, ...PG.MEGA_FORMS, ...GMAX_FORMS };

// Các loài phải đi cùng loài id: tiến hoá, dạng của nó, dạng Mega, dạng lúc sinh, dạng đổi được và loài ghép vào
export function listLinkedSpecies(id) {
  const s = ALL_SPECIES[id];
  return [
    ...(PG.EVOLUTIONS[id] || []).map((evolution) => evolution.into),
    s.formOf, s.megaFrom, s.femaleForm, s.fusePartner,
    ...(s.birthForms || []).map(([form]) => form),
    ...(s.changeForms || []),
  ].filter((other) => other && ALL_SPECIES[other]);
}

// Gom loài thành họ theo listLinkedSpecies (nối cả hai chiều)
function groupFamilies() {
  const parent = Object.fromEntries(Object.keys(ALL_SPECIES).map((id) => [id, id]));
  const root = (id) => (parent[id] === id ? id : (parent[id] = root(parent[id])));
  for (const id of Object.keys(ALL_SPECIES)) for (const other of listLinkedSpecies(id)) parent[root(id)] = root(other);
  const families = new Map();
  for (const id of Object.keys(ALL_SPECIES)) families.set(root(id), [...(families.get(root(id)) || []), id]);
  return [...families.values()];
}

// Loài mà code game gọi đích danh bằng id trong chuỗi ('pikachu', "bulbasaur")
export function listNamedSpecies() {
  const named = new Set();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(file); continue; }
      if (!file.endsWith('.js') || NOT_GAME_CODE.test(file)) continue;
      for (const [, word] of fs.readFileSync(file, 'utf8').matchAll(/['"`]([a-z0-9_]+)['"`]/g)) if (Object.hasOwn(ALL_SPECIES, word)) named.add(word);
    }
  };
  walk(path.join(ROOT, 'src'));
  return named;
}

// Mức hoạt ảnh của họ (nhỏ là đủ hơn), chỉ xét dòng chính: dạng Mega và dạng phụ thiếu sheet vẫn vẽ bằng ảnh Gen 5 như bản APK
function animationTier(family) {
  const main = family.filter((id) => !ALL_SPECIES[id].megaFrom && !ALL_SPECIES[id].formOf);
  const isFull = (id) => FULL_ANIMS.every((anim) => ALL_SPECIES[id].sprite?.[anim]);
  if (main.every((id) => isFull(id) && ALL_SPECIES[id].sprite.faint)) return 1;
  if (main.every(isFull)) return 2;
  return main.some(isFull) ? 3 : 4;
}

// Số file public/ mà bản web mang khi giữ các loài keptIds
export function countWebFiles(keptIds) {
  const kept = new Set(keptIds);
  const speciesEntries = listSpeciesAssets(ASSETS_DIR);
  const speciesFiles = speciesEntries.reduce((sum, entry) => sum + countFiles(entry.path), 0);
  const keptFiles = speciesEntries.filter((entry) => kept.has(entry.species)).reduce((sum, entry) => sum + countFiles(entry.path), 0);
  return countFiles(path.join(ROOT, 'public')) - speciesFiles + keptFiles - pixelmonBattleFilesOffWeb().length;
}

function pickWebRoster() {
  const named = listNamedSpecies();
  const filesOf = new Map();
  for (const entry of listSpeciesAssets(ASSETS_DIR)) filesOf.set(entry.species, (filesOf.get(entry.species) || 0) + countFiles(entry.path));
  const familyFiles = (family) => family.reduce((sum, id) => sum + (filesOf.get(id) || 0), 0);
  const minDex = (family) => Math.min(...family.map((id) => ALL_SPECIES[id].dex));
  const rank = (family) => (family.some((id) => named.has(id)) ? 0 : animationTier(family));
  const families = groupFamilies().sort((a, b) => rank(a) - rank(b) || minDex(a) - minDex(b));
  let files = countWebFiles([]);
  const kept = [];
  for (const family of families) {
    const extra = familyFiles(family);
    if (rank(family) > 0 && files + extra > WEB_FILE_TARGET) continue;
    files += extra;
    kept.push(...family);
  }
  return { kept: kept.sort(), files, families: families.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { kept, files } = pickWebRoster();
  fs.writeFileSync(WEB_ROSTER_FILE, JSON.stringify(kept, null, 0).replace(/","/g, '",\n"').replace(/^\[/, '[\n').replace(/\]$/, '\n]\n'));
  const regular = kept.filter((id) => PG.SPECIES[id]).length;
  console.log(`web roster: ${regular} species and ${kept.length - regular} Mega and Gigantamax forms of ${Object.keys(ALL_SPECIES).length}, ${files} asset files (target ${WEB_FILE_TARGET})`);
}
