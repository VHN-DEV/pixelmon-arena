// Lưới an toàn cho kế hoạch bổ sung đủ Pokémon: loài và dạng Mega đã phát hành phải giữ nguyên id, số dex, tên, hệ, chỉ số gốc,
// điểm kinh nghiệm và tỉ lệ con cái. Save, Pokédex, chợ trao đổi và PvP dùng id; chỉ số là cân bằng của game
// (27 loài mang chỉ số pixelmon-battle đã chỉnh khác bản gốc, như Butterfree Sp. Atk 130 thay vì 90).
// Thêm loài mới không làm hỏng test này. Muốn đổi một giá trị đã phát hành thì phải được người dùng đồng ý,
// rồi mới sửa roster-snapshot.json bằng tay; không tạo lại file đó từ dữ liệu mới.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// dữ liệu game gắn vào window.PG như trong trình duyệt; PG.t chỉ cần trả chữ gốc
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
await import('./roster.js');
await import('./mega-forms.js');

const snapshot = JSON.parse(fs.readFileSync(new URL('./roster-snapshot.json', import.meta.url), 'utf8'));
const SPECIES_FIELDS = ['dex', 'name', 'types', 'base', 'exp', 'female'];
const MEGA_FIELDS = ['megaFrom', 'stone', 'primal', 'dex', 'name', 'types', 'base'];
// id mới theo cùng quy ước: chữ thường và số, các phần nối bằng "_" (raichu_alola, charizard_mega_x)
const ID_PATTERN = /^[a-z0-9]+(_[a-z0-9]+)*$/;

// chỉ lấy các trường bị khoá; qua JSON để trường không có (undefined) so khớp với trường vắng trong ảnh chụp
function pickLockedFields(entry, fields) {
  return JSON.parse(JSON.stringify(Object.fromEntries(fields.map(field => [field, entry[field]]))));
}

test('every shipped species keeps its id, dex number, name, types, base stats, XP yield and female ratio', () => {
  for (const [id, locked] of Object.entries(snapshot.species)) {
    assert.ok(PG.SPECIES[id], `${id} was removed or renamed`);
    assert.deepEqual(pickLockedFields(PG.SPECIES[id], SPECIES_FIELDS), locked, `${id} changed`);
  }
});

test('every shipped Mega and Primal form keeps its id, stone, dex number, name, types and base stats', () => {
  for (const [id, locked] of Object.entries(snapshot.megaForms)) {
    assert.ok(PG.MEGA_FORMS[id], `${id} was removed or renamed`);
    assert.deepEqual(pickLockedFields(PG.MEGA_FORMS[id], MEGA_FIELDS), locked, `${id} changed`);
  }
});

test('species and form ids follow the lowercase_with_underscores scheme', () => {
  const offScheme = [...Object.keys(PG.SPECIES), ...Object.keys(PG.MEGA_FORMS)].filter(id => !ID_PATTERN.test(id));
  assert.deepEqual(offScheme, []);
});
