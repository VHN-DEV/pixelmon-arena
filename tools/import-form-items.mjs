// Món gắn với loài, dạng hay hệ thống mà game phần lớn chưa có -> src/data/base/form-items.js:
//   đá Mega của dạng Mega chưa có, Z-Crystal, Memory (Silvally), Drive (Genesect), mặt nạ của Ogerpon, Rusted Sword / Shield,
//   hoá thạch và kẹo của Milcery. Món đã có trong game (game-data.js, đá của mega-forms.js) được bỏ qua.
// Các trường ghi sẵn để sau này nối món vào loài / dạng: zType hay zMove (Z-Crystal), forme (dạng Showdown khi cầm món),
// fossilOf (loài hồi sinh từ hoá thạch). Món đổi sang dạng không chỉ có trong trận (Memory, Drive, mặt nạ của Ogerpon) cầm được (hold):
// cầm thì Pokémon mang dạng đó (roster.js formItem, features/pokemon/form-rules.js); Rusted Sword / Shield chờ dạng trong trận. Đá Mega không cần trường riêng: khi dạng Mega vào mega-forms.js
// (tools/import-mega-forms.mjs), features/pokemon/pokemon.js thay món ở đây bằng đá đầy đủ cùng id.
// Nguồn: items.js và pokedex.js của Showdown trong D:\Projects\pokemon (vendor/pokemon-showdown/dist/data);
// dữ liệu Showdown không ghi loài của hoá thạch và kẹo nên hai nhóm đó ghi tay ở dưới.
// Chạy từ thư mục gốc rồi chạy tools/import-item-icons.mjs để có icon:
//   node tools/import-form-items.mjs [thư-mục-data-showdown]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const OUT_DATA = path.join(ROOT, 'src/data/base/form-items.js');
// giá ở Poké Mart: đá Mega bằng giá đá của dạng đã có (MEGA_STONE_PRICE trong pokemon.js)
const PRICES = { mega: 10000, z: 10000, forme: 10000, typeForme: 5000, fossil: 5000, sweet: 500 };
// hoá thạch -> loài hồi sinh được; hoá thạch Galar là một nửa, ghép hai nửa ra một trong hai loài ghi ở đây
const FOSSILS = {
  'Helix Fossil': ['Omanyte'], 'Dome Fossil': ['Kabuto'], 'Old Amber': ['Aerodactyl'], 'Root Fossil': ['Lileep'],
  'Claw Fossil': ['Anorith'], 'Skull Fossil': ['Cranidos'], 'Armor Fossil': ['Shieldon'], 'Cover Fossil': ['Tirtouga'],
  'Plume Fossil': ['Archen'], 'Jaw Fossil': ['Tyrunt'], 'Sail Fossil': ['Amaura'],
  'Fossilized Bird': ['Dracozolt', 'Arctozolt'], 'Fossilized Fish': ['Dracovish', 'Arctovish'],
  'Fossilized Drake': ['Dracozolt', 'Dracovish'], 'Fossilized Dino': ['Arctozolt', 'Arctovish'],
};
// món của Showdown có thể lấy: chuẩn, đời cũ (Past), Legends: Z-A (Future), chưa phát (Unobtainable); bỏ CAP và món tự chế
const KEPT_STATUSES = new Set([undefined, 'Past', 'Future', 'Unobtainable']);

const require = createRequire(import.meta.url);
const { Items } = require(path.join(SHOWDOWN_DATA, 'items.js'));
const { Pokedex } = require(path.join(SHOWDOWN_DATA, 'pokedex.js'));

// vật phẩm đang có: nạp file dữ liệu như trình duyệt (chỉ cần window.PG; PG.t chỉ cần chữ tiếng Anh gốc)
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
for (const f of ['src/data/base/game-data.js', 'src/data/pokemon/mega-forms.js']) await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
const existing = new Set([...Object.keys(PG.ITEMS), ...Object.values(PG.MEGA_FORMS).map((form) => form.stone)]);

const slug = (name) => name.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const showdownId = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const quote = (text) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const typeName = (type) => type[0].toUpperCase() + type.slice(1).toLowerCase();
// tên loài gốc của một dạng Showdown ("Kommo-o-Totem" -> "Kommo-o"), bỏ trùng, nối bằng dấu phẩy
function speciesNames(formNames) {
  const names = formNames.map((formName) => {
    const entry = Pokedex[showdownId(formName)];
    assert.ok(entry, `${formName}: not in the Showdown Pokédex`);
    return entry.baseSpecies || entry.name;
  });
  return [...new Set(names)].join(', ');
}
// một món: các trường thường, rồi desc là lời gọi PG.t với chữ gốc và tham số (chữ hệ cũng qua PG.t để dịch)
// cầm được khi dạng của món là dạng ngoài trận (Showdown không ghi battleOnly: Silvally-Bug có, Zacian-Crowned không)
const holdForme = (formeName) => (Pokedex[showdownId(formeName)].battleOnly ? {} : { hold: true });
function entry(item, pocket, price, fields, text, params = {}) {
  const extra = Object.entries(fields).map(([key, value]) => `${key}: ${JSON.stringify(value)}, `).join('');
  const args = Object.entries(params).map(([key, value]) => `${key}: ${value.type ? `PG.t(${quote(value.type)})` : quote(value)}`).join(', ');
  return `  ${slug(item.name)}: { name: ${quote(item.name)}, pocket: '${pocket}', price: ${price}, ${extra}desc: PG.t(${quote(text)}${args ? `, { ${args} }` : ''}) },`;
}

const groups = { mega: [], z: [], memory: [], drive: [], forme: [], fossil: [], sweet: [] };
for (const item of Object.values(Items).sort((a, b) => a.name.localeCompare(b.name))) {
  if (!KEPT_STATUSES.has(item.isNonstandard) || existing.has(slug(item.name))) continue;
  if (item.megaStone) {
    groups.mega.push(entry(item, 'mega', PRICES.mega, {}, 'Mega Stone of {species}: held, it lets {species} Mega Evolve.',
      { species: speciesNames(Object.keys(item.megaStone)) }));
  } else if (item.zMove && item.zMoveType) {
    groups.z.push(entry(item, 'z', PRICES.z, { zType: item.zMoveType.toLowerCase() },
      'Z-Crystal: held, it turns a {type}-type move into a Z-Move once per battle.', { type: { type: typeName(item.zMoveType) } }));
  } else if (item.zMove) {
    groups.z.push(entry(item, 'z', PRICES.z, { zMove: { name: item.zMove, from: item.zMoveFrom, users: item.itemUser } },
      'Z-Crystal: held by {species}, it turns {move} into the Z-Move {zmove} once per battle.',
      { species: speciesNames(item.itemUser), move: item.zMoveFrom, zmove: item.zMove }));
  } else if (item.onMemory) {
    groups.memory.push(entry(item, 'battle', PRICES.typeForme, { ...holdForme(item.forcedForme), forme: item.forcedForme },
      'Held by {species}, it turns {species} into the {type} type.', { species: speciesNames([item.forcedForme]), type: { type: item.onMemory } }));
  } else if (item.onDrive) {
    groups.drive.push(entry(item, 'battle', PRICES.typeForme, { ...holdForme(item.forcedForme), forme: item.forcedForme },
      'Held by {species}, it makes its Techno Blast {type}-type.', { species: speciesNames([item.forcedForme]), type: { type: item.onDrive } }));
  } else if (item.itemUser && item.itemUser.length === 1 && Pokedex[showdownId(item.itemUser[0])].forme) {
    // mặt nạ của Ogerpon, Rusted Sword / Shield: cầm thì đổi sang dạng đó
    const forme = Pokedex[showdownId(item.itemUser[0])];
    groups.forme.push(entry(item, 'battle', PRICES.forme, { ...holdForme(forme.name), forme: forme.name },
      'Held by {species}, it changes {species} into its {form} Form.', { species: forme.baseSpecies, form: forme.forme }));
  } else if (FOSSILS[item.name]) {
    const species = FOSSILS[item.name];
    groups.fossil.push(species.length === 1
      ? entry(item, 'items', PRICES.fossil, { fossilOf: species.map(slug) }, 'A fossil of an ancient Pokémon that can be restored into {species}.', { species: species[0] })
      : entry(item, 'items', PRICES.fossil, { fossilOf: species.map(slug) },
        'Half of an ancient Pokémon\'s fossil. Joined with another half, it can be restored into {species}.', { species: species.join(', ') }));
  } else if (/ Sweet$/.test(item.name)) {
    // dùng từ túi như đá tiến hoá (tools/import-evolution-data.mjs), kẹo mất; màu kem theo giờ (features/pokemon/look-rules.js)
    groups.sweet.push(entry(item, 'items', PRICES.sweet, { use: true, evolution: true },
      'A sweet that Milcery loves. Give it to Milcery and it evolves into Alcremie, its cream coloured by the time of day.'));
  }
}
const missingFossils = Object.keys(FOSSILS).filter((name) => !existing.has(slug(name)) && !groups.fossil.some((line) => line.includes(`name: ${quote(name)}`)));
assert.deepEqual(missingFossils, [], 'fossils not found in Showdown items.js');

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-form-items.mjs from Showdown items.js: edit the tool, not this file.
// Món gắn với loài, dạng hay hệ thống phần lớn chưa có trong game. Chúng được bán và nằm trong túi nhưng chưa làm gì,
// trừ khi ghi khác (hold: cầm thì đổi dạng, features/pokemon/form-rules.js). Thêm loài / dạng / hệ thống thì nối vào:
//   - Đá Mega: khi dạng Mega vào mega-forms.js, pokemon.js thay món ở đây bằng đá cầm được, cùng id.
//   - Z-Crystal (ngăn z): cần hệ thống Z-Move. zType: hệ chiêu đổi thành Z-Move; zMove: { name, from, users } của Z-Move riêng.
//   - Memory, Drive, mặt nạ Ogerpon (đã nối), Rusted Sword / Shield (chờ dạng trong trận): forme là dạng (tên Showdown) khi cầm.
//   - Hoá thạch: fossilOf là loài hồi sinh được; cần chỗ hồi sinh hoá thạch.
//   - Kẹo (đã nối): dùng cho Milcery thì nó tiến hoá thành Alcremie (evolution-data.js items), màu kem theo giờ lúc tiến hoá.
window.PG = window.PG || {};

(function () {
  const FORM_ITEMS = {
${Object.values(groups).flat().join('\n')}
  };
  for (const [id, item] of Object.entries(FORM_ITEMS)) if (!PG.ITEMS[id]) PG.ITEMS[id] = item;
})();
`);
console.log(Object.entries(groups).map(([name, lines]) => `${lines.length} ${name}`).join(', '), '->', path.relative(ROOT, OUT_DATA));
