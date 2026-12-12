// Ngân sách dung lượng ảnh của game (gói APK mang đủ mọi ảnh, không tải thêm): ảnh Pokémon tính theo số loài và dạng Mega,
// phần còn lại có mức cố định. Thêm loài theo kế hoạch bổ sung đủ Pokémon vẫn qua; ảnh phình bất thường (lọt GIF hay ảnh chưa nén
// thay cho lưới WebP của tools/import-pokemon-portraits.mjs, sheet thừa) thì báo. Muốn nới mức nào thì sửa hằng số kèm lý do.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS_DIR = fileURLToPath(new URL('../public/assets/', import.meta.url));
// ảnh theo loài: sheet PMD cho bản đồ (thường, biến thể, Mega) và ảnh chân dung tĩnh + động
const POKEMON_DIRS = ['sprites/pokemon', 'sprites/pokemon-variants', 'sprites/pokemon-mega', 'portraits'];
// hiện chừng 58 KB mỗi loài hoặc dạng Mega (hồi còn ảnh GIF là chừng 170 KB); chừa khoảng 40%
const POKEMON_KB_PER_ENTRY = 80;
// sân đấu, bản đồ, vật phẩm, icon, phông chữ, trainer...: hiện chừng 11 MB
const OTHER_ASSETS_MB = 16;
const KB = 1024;

// dữ liệu game gắn vào window.PG như trong trình duyệt; PG.t chỉ cần trả chữ gốc
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
await import('../src/data/pokemon/roster.js');
await import('../src/data/pokemon/mega-forms.js');

function folderBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const file = path.join(dir, entry.name);
    return sum + (entry.isDirectory() ? folderBytes(file) : fs.statSync(file).size);
  }, 0);
}

const pokemonBytes = POKEMON_DIRS.reduce((sum, dir) => sum + folderBytes(path.join(ASSETS_DIR, dir)), 0);
const entries = Object.keys(PG.SPECIES).length + Object.keys(PG.MEGA_FORMS).length;

test('Pokémon images stay within their size budget per species and Mega form', () => {
  const perEntryKB = pokemonBytes / KB / entries;
  assert.ok(perEntryKB <= POKEMON_KB_PER_ENTRY,
    `${perEntryKB.toFixed(1)} KB per species/Mega (${entries} entries) is over the ${POKEMON_KB_PER_ENTRY} KB budget`);
});

test('the other game images stay within their size budget', () => {
  const otherMB = (folderBytes(ASSETS_DIR) - pokemonBytes) / KB / KB;
  assert.ok(otherMB <= OTHER_ASSETS_MB, `${otherMB.toFixed(1)} MB of non-Pokémon images is over the ${OTHER_ASSETS_MB} MB budget`);
});
