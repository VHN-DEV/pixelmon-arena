// Ảnh theo loài của bản web: gói Workers Free của Cloudflare chỉ nhận 20.000 file mỗi bản deploy, nên bản web chỉ mang ảnh
// của các loài trong src/data/pokemon/web-roster.json (tools/pick-web-roster.mjs). Bản APK mang đủ mọi ảnh.
// Dùng ở vite.config.mjs (xoá ảnh khỏi bản build web), tools/pick-web-roster.mjs và test ngân sách file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CLOUDFLARE_FREE_FILE_LIMIT = 20000;
// tệp của engine trận mới (public/pb, tools/sync-pixelmon-battle.mjs ghi danh sách) mà chỉ loài ngoài web cần
const PIXELMON_BATTLE_MANIFEST = fileURLToPath(new URL('./pixelmon-battle/synced-files.json', import.meta.url));
// thư mục mà mỗi mục con là một loài (sheet PMD), và thư mục ảnh chân dung mà tên file bắt đầu bằng id loài
const SPECIES_DIRS = ['sprites/pokemon', 'sprites/pokemon-variants', 'sprites/pokemon-mega'];
const PORTRAIT_DIR = 'portraits';

// Id loài của một mục trong assets/<dir>: thư mục sheet mang đúng id; ảnh chân dung là <id>[-biến thể][-back].<đuôi>
// (id loài không có dấu "-", roster-snapshot.test.mjs giữ quy ước đó)
function speciesOfEntry(dir, name) {
  return dir === PORTRAIT_DIR ? name.split(/[-.]/)[0] : name;
}

// Mọi mục ảnh theo loài trong thư mục assets: [{ dir, name, species, path }]
export function listSpeciesAssets(assetsDir) {
  return [...SPECIES_DIRS, PORTRAIT_DIR].flatMap((dir) => {
    const full = path.join(assetsDir, dir);
    if (!fs.existsSync(full)) return [];
    return fs.readdirSync(full).map((name) => ({ dir, name, species: speciesOfEntry(dir, name), path: path.join(full, name) }));
  });
}

// Số file trong một file hay thư mục
export function countFiles(target) {
  if (!fs.statSync(target).isDirectory()) return 1;
  return fs.readdirSync(target).reduce((sum, name) => sum + countFiles(path.join(target, name)), 0);
}

// Xoá khỏi assetsDir ảnh của mọi loài không có trong keptIds (bản build web); trả về số file đã xoá
export function pruneSpeciesAssets(assetsDir, keptIds) {
  const kept = new Set(keptIds);
  let removed = 0;
  for (const entry of listSpeciesAssets(assetsDir)) {
    if (kept.has(entry.species)) continue;
    removed += countFiles(entry.path);
    fs.rmSync(entry.path, { recursive: true });
  }
  return removed;
}

// Đường dẫn (trong pb/) các tệp engine trận mới mà bản web bỏ
export function pixelmonBattleFilesOffWeb() {
  return fs.existsSync(PIXELMON_BATTLE_MANIFEST) ? JSON.parse(fs.readFileSync(PIXELMON_BATTLE_MANIFEST, 'utf8')).notOnWeb : [];
}

// Xoá khỏi pbDir (bản build web) các tệp đó, và khỏi pb/packs.json mọi ảnh nằm trên tấm gộp đã xoá; trả về số tệp đã xoá
export function prunePixelmonBattleFiles(pbDir, offWeb) {
  for (const file of offWeb) fs.rmSync(path.join(pbDir, file), { force: true });
  const removed = new Set(offWeb);
  const packsFile = path.join(pbDir, 'packs.json');
  const packs = JSON.parse(fs.readFileSync(packsFile, 'utf8'));
  // khoá của packs.json là thư mục kèm "pb/", tấm thứ i của nó là "<thư mục>.pack.<i>.png"
  for (const [folder, pack] of Object.entries(packs)) {
    const pageOf = (page) => `${folder.replace(/^pb\//, '')}.pack.${page}.png`;
    for (const [name, [page]] of Object.entries(pack.images)) if (removed.has(pageOf(page))) delete pack.images[name];
    if (!Object.keys(pack.images).length) delete packs[folder];
  }
  fs.writeFileSync(packsFile, JSON.stringify(packs));
  return offWeb.length;
}
