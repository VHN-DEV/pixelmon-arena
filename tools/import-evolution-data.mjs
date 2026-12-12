// Dạng tiến hoá và các cách tiến hoá của các loài trong game -> src/data/pokemon/evolution-data.js:
//   - PG.EVOLUTION_STAGES: dạng thật của loài (1, 2, 3; 0 là loài không thuộc dòng tiến hoá nào), quyết định cấp gặp ngoài tự nhiên
//     (features/pokemon/growth-rules.js, findWildLevelBand)
//   - PG.EVOLUTIONS: loài -> mọi nhánh tiến hoá của nó thành loài có trong game, mỗi nhánh { into, ...điều kiện }:
//     { level } tự tiến hoá khi tới cấp đó: dạng 1 ở Lv 30, dạng 2 ở Lv 55;
//     { item } chỉ tiến hoá khi dùng vật phẩm đó từ túi (đá tiến hoá, món trao đổi; trao đổi không cần món gì thì Linking Cord);
//     { items } như item nhưng món nào trong số đó cũng được (kẹo của Milcery);
//     { friendship } tự tiến hoá khi lên cấp lúc đủ thân thiết (growth-rules.js, EVOLVE_FRIENDSHIP);
//     thêm { time: 'day' | 'night' } nếu nhánh không dùng vật phẩm chỉ xảy ra vào giờ đó,
//     và { gender: 'male' | 'female' } nếu chỉ một giới tiến hoá theo nhánh này (Gallade, Froslass);
//     { atkVsDef: 1 | -1 | 0 } khi Tấn công lớn hơn / nhỏ hơn / bằng Phòng thủ (Tyrogue); { natures } chỉ các tính cách đó (Toxel);
//     { moveType } khi biết một chiêu hệ đó (Sylveon); { extra } nhánh xuất hiện kèm nhánh tiến hoá chính (Shedinja cạnh Ninjask).
// Nguồn: evos/evoType/evoItem/evoCondition trong dữ liệu Showdown của D:\Projects\pokemon (vendor/pokemon-showdown/dist/data/pokedex.js);
// loài đích tìm như tools/showdown-data.mjs (bỏ qua dạng giữa game chưa có, dạng vùng miền chỉ từ dạng cùng vùng).
// Thêm loài mới vào game thì chạy lại công cụ này. Gặp cách tiến hoá chưa hiểu, hay hai nhánh cùng điều kiện, thì công cụ dừng.
// Chạy từ thư mục gốc: node tools/import-evolution-data.mjs [thư-mục-data-showdown]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { loadPokedex, findEntry, findEvolutionTargets } from './showdown-data.mjs';

const ROOT = process.cwd();
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/evolution-data.js');
// cấp tự tiến hoá theo dạng của loài trước khi tiến hoá
const EVOLVE_LEVEL_BY_STAGE = { 1: 30, 2: 55 };
const LINKING_CORD = 'linking_cord';
// Cách tiến hoá của Showdown được tính là tiến hoá theo cấp: lên cấp thường, lên cấp khi biết chiêu (Mamoswine),
// lên cấp kèm điều kiện đặc biệt (Kingambit)
const LEVEL_EVO_TYPES = new Set([undefined, 'levelMove', 'levelExtra', 'other']);
// tiến hoá khi cầm món đồ rồi lên cấp (Weavile): trong game này dùng thẳng món đó từ túi
const ITEM_EVO_TYPES = new Set(['useItem', 'levelHold', 'trade']);
const FRIENDSHIP_EVO_TYPE = 'levelFriendship';
// điều kiện giờ của Showdown -> giờ trong ngày của game (PG.timeOfDay period)
const TIME_CONDITIONS = { 'during the day': 'day', 'at night': 'night' };
const GENDERS = { M: 'male', F: 'female' };
// Tyrogue: điều kiện Showdown -> dấu của (Tấn công - Phòng thủ) lúc lên cấp
const STAT_CONDITIONS = { 'with an Atk stat > its Def stat': 1, 'with an Atk stat < its Def stat': -1, 'with an Atk stat equal to its Def stat': 0 };
// Sylveon: đủ thân thiết (bản gốc là hai bậc Affection) và biết một chiêu hệ Tiên
const MOVE_TYPE_CONDITIONS = { 'with a Fairy-type move and two levels of Affection': 'fairy' };
// Toxel thành dạng Toxtricity theo tính cách như game gốc (Showdown không ghi điều kiện này).
// Wurmple: game gốc chọn ngẫu nhiên theo chỉ số ẩn; ở đây tính cách tăng công / Tốc độ thành Silcoon, tính cách tăng thủ và tính cách
// không đổi chỉ số thành Cascoon (12/13 trên 25, gần nửa nửa như bản gốc)
const NATURE_EVOLUTIONS = {
  Toxtricity: ['hardy', 'brave', 'adamant', 'naughty', 'docile', 'impish', 'lax', 'hasty', 'jolly', 'naive', 'rash', 'sassy', 'quirky'],
  'Toxtricity-Low-Key': ['lonely', 'bold', 'relaxed', 'timid', 'serious', 'modest', 'mild', 'quiet', 'bashful', 'calm', 'gentle', 'careful'],
  Silcoon: ['lonely', 'brave', 'adamant', 'naughty', 'modest', 'mild', 'quiet', 'rash', 'timid', 'hasty', 'jolly', 'naive'],
  Cascoon: ['bold', 'relaxed', 'impish', 'lax', 'calm', 'gentle', 'sassy', 'careful', 'hardy', 'docile', 'serious', 'bashful', 'quirky'],
};
// Cosmoem thành Solgaleo ở bản Sun, Lunala ở bản Moon; game này chỉ có một bản nên theo giờ: ban ngày Solgaleo, ban đêm Lunala.
// Lycanroc dáng hoàng hôn: bản gốc chỉ có từ Rockruff đặc biệt (đặc tính Own Tempo) tiến hoá lúc chiều tối; game chưa có đặc tính
// nên Rockruff nào tiến hoá lúc hoàng hôn cũng thành dáng này (EXTRA_TARGETS)
const TIME_EVOLUTIONS = { Solgaleo: 'day', Lunala: 'night', 'Lycanroc-Dusk': 'dusk' };
const EXTRA_TARGETS = { Rockruff: ['Lycanroc-Dusk'] };
// Kubfu đọc cuộn bí kíp thì tiến hoá (Showdown ghi là cách khác): dùng cuộn từ túi như đá tiến hoá, cuộn là đồ quan trọng nên không mất
const ITEM_CONDITIONS = { 'Use a Scroll of Darkness': 'scroll_of_darkness', 'Use a Scroll of Waters': 'scroll_of_waters' };
// Milcery cầm kẹo rồi xoay vòng thì tiến hoá (Showdown ghi là cách khác); game không có xoay vòng nên dùng một viên kẹo bất kỳ từ túi
// như đá tiến hoá, kẹo mất. Màu kem của Alcremie theo giờ lúc tiến hoá (features/pokemon/look-rules.js)
const SWEET_CONDITION = 'spin while holding a Sweet';
const isSweet = (item) => / Sweet$/.test(item.name);
// Nhánh xuất hiện cùng nhánh chính chứ không thay nó: Nincada thành Ninjask, đội còn chỗ và có Poké Ball thì có thêm Shedinja
const EXTRA_EVOLUTIONS = new Set(['Shedinja']);
// Đích tiến hoá Showdown ghi nhưng không thành nhánh riêng: Burmy cái thành Wormadam theo áo của nó (lá, cát, rác: nơi đánh trận cuối);
// nhánh chỉ ghi Wormadam, pokemon.js (withEvolvedForm) đổi sang dạng theo áo (features/pokemon/look-rules.js)
const WILD_ONLY_FORMES = new Set(['Wormadam-Sandy', 'Wormadam-Trash']);
// Nhánh được xét trước các nhánh khác của cùng loài: Eevee đủ thân thiết và biết chiêu hệ Tiên thành Sylveon, không thành Espeon/Umbreon (từ Gen 8)
const FIRST_BRANCHES = new Set(['Sylveon']);

const Pokedex = loadPokedex(process.argv[2]);

// Các loài và vật phẩm trong game: nạp file dữ liệu như trình duyệt (chỉ cần window.PG)
globalThis.window = globalThis;
// dữ liệu game gọi PG.t lúc nạp; công cụ chỉ cần chữ tiếng Anh gốc
globalThis.PG = { t: (text) => text };
for (const f of ['src/data/base/game-data.js', 'src/data/base/form-items.js', 'src/data/regions/johto.js', 'src/data/pokemon/roster.js']) await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));

// bỏ dấu nháy trước để "King's Rock" thành kings_rock như id trong game-data.js
const toItemId = (name) => name.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function findSpeciesEntry(name) {
  const entry = findEntry(Pokedex, name);
  assert.ok(entry, `${name}: not in the Showdown Pokédex`);
  return entry;
}
const entries = Object.fromEntries(Object.entries(PG.SPECIES).map(([id, species]) => [id, findSpeciesEntry(species.name)]));
const idOfEntry = new Map(Object.entries(entries).map(([id, entry]) => [entry, id]));

// Đếm ngược về dạng đầu theo prevo; loài không có prevo lẫn evos là loài không tiến hoá (0)
function findStage(entry) {
  if (!entry.prevo && !(entry.evos && entry.evos.length)) return 0;
  let stage = 1;
  for (let prevo = entry.prevo; prevo; prevo = findSpeciesEntry(prevo).prevo) stage++;
  return stage;
}

function findRule(fromId, into, stages) {
  const rule = { into: idOfEntry.get(into) };
  if (into.evoCondition === SWEET_CONDITION) {
    rule.items = Object.keys(PG.ITEMS).filter((id) => isSweet(PG.ITEMS[id]));
    assert.ok(rule.items.length && rule.items.every((id) => PG.ITEMS[id].evolution), `${fromId} -> ${rule.into}: the Sweets must be evolution items (import-form-items.mjs)`);
  } else if (ITEM_EVO_TYPES.has(into.evoType) || into.evoCondition in ITEM_CONDITIONS) {
    rule.item = ITEM_CONDITIONS[into.evoCondition] || (into.evoItem ? toItemId(into.evoItem) : LINKING_CORD);
    assert.ok(PG.ITEMS[rule.item] && PG.ITEMS[rule.item].evolution, `${fromId} -> ${rule.into}: add the evolution item ${rule.item} to game-data.js`);
  } else if (into.evoType === FRIENDSHIP_EVO_TYPE) {
    rule.friendship = true;
  } else if (into.evoCondition in MOVE_TYPE_CONDITIONS) {
    Object.assign(rule, { friendship: true, moveType: MOVE_TYPE_CONDITIONS[into.evoCondition] });
  } else if (LEVEL_EVO_TYPES.has(into.evoType)) {
    rule.level = EVOLVE_LEVEL_BY_STAGE[stages[fromId]];
    assert.ok(rule.level, `${fromId} -> ${rule.into}: no evolve level for stage ${stages[fromId]}`);
  } else {
    throw new Error(`${fromId} -> ${rule.into}: no rule for Showdown evoType "${into.evoType}"`);
  }
  // vật phẩm dùng từ túi lúc nào cũng được, nên chỉ nhánh tự tiến hoá mới đợi đúng giờ
  const time = TIME_CONDITIONS[into.evoCondition] || TIME_EVOLUTIONS[into.name];
  if (time && !rule.item && !rule.items) rule.time = time;
  // chỉ ghi giới tính khi loài trước có cả đực lẫn cái (Nidorina luôn là cái nên lên Nidoqueen không cần ghi)
  // roster.js không ghi female khi nửa nửa; null là không có giới tính
  const femaleRatio = 'female' in PG.SPECIES[fromId] ? PG.SPECIES[fromId].female : 0.5;
  if (GENDERS[into.gender] && femaleRatio > 0 && femaleRatio < 1) rule.gender = GENDERS[into.gender];
  if (into.evoCondition in STAT_CONDITIONS) rule.atkVsDef = STAT_CONDITIONS[into.evoCondition];
  if (NATURE_EVOLUTIONS[into.name]) rule.natures = NATURE_EVOLUTIONS[into.name];
  if (EXTRA_EVOLUTIONS.has(into.name)) rule.extra = true;
  return rule;
}

const stages = {};
for (const [id, entry] of Object.entries(entries)) stages[id] = findStage(entry);
// Dạng ngẫu nhiên lúc sinh ra (roster.js birthForms: Maushold bốn con) không là nhánh riêng: con tiến hoá thành loài gốc rồi tung dạng
// (pokemon.js); chỉ dạng tiến hoá từ dạng (Pumpkaboo nhỏ -> Gourgeist nhỏ) mới có nhánh riêng
const isBirthForm = (id) => (PG.SPECIES[PG.SPECIES[id].formOf]?.birthForms || []).some(([form]) => form === id);
const evolutions = {};
for (const [id, entry] of Object.entries(entries)) {
  const inGame = (target) => idOfEntry.has(target) && !WILD_ONLY_FORMES.has(target.name) && !(isBirthForm(idOfEntry.get(target)) && !PG.SPECIES[id].formOf);
  const extra = (EXTRA_TARGETS[entry.name] || []).map(name => findSpeciesEntry(name)).filter(inGame);
  const rules = [...findEvolutionTargets(Pokedex, entry, inGame), ...extra]
    .sort((a, b) => FIRST_BRANCHES.has(b.name) - FIRST_BRANCHES.has(a.name)).map((into) => findRule(id, into, stages));
  if (!rules.length) continue;
  // hai nhánh cùng điều kiện thì game không biết chọn nhánh nào (Tyrogue, Wurmple...): cần thêm điều kiện riêng cho loài đó
  const conditions = rules.map(({ into, ...condition }) => JSON.stringify(condition));
  assert.equal(new Set(conditions).size, conditions.length, `${id}: two evolutions with the same condition ${conditions}`);
  evolutions[id] = rules;
}

const stageLines = Object.entries(stages).map(([id, stage]) => `  ${id}: ${stage},`);
const evolutionLines = Object.entries(evolutions).map(([id, rules]) => `  ${id}: ${JSON.stringify(rules)},`);
fs.writeFileSync(OUT_DATA, `// Generated by tools/import-evolution-data.mjs from the Showdown Pokédex: edit the tool, not this file.
// EVOLUTION_STAGES: dạng tiến hoá thật của loài (1, 2, 3); 0 là loài không thuộc dòng tiến hoá nào.
// EVOLUTIONS: loài -> mọi nhánh tiến hoá { into, ...điều kiện } (pokemon.js gắn vào SPECIES[id].evolutions):
//   { level } tự tiến hoá khi tới cấp đó; { item } chỉ tiến hoá khi dùng vật phẩm đó từ túi, { items } một trong các món đó;
//   { friendship } tự tiến hoá khi lên cấp lúc đủ thân thiết; time: chỉ vào giờ đó (day, dusk, night); gender: chỉ giới đó;
//   atkVsDef: dấu của Tấn công - Phòng thủ; natures: chỉ các tính cách đó; moveType: biết chiêu hệ đó;
//   extra: không thay nhánh chính mà xuất hiện thêm cạnh nó (Shedinja). Nhánh đứng trước được xét trước.
window.PG = window.PG || {};

PG.EVOLUTION_STAGES = {
${stageLines.join('\n')}
};

PG.EVOLUTIONS = {
${evolutionLines.join('\n')}
};
`);
console.log(`${stageLines.length} stages, ${evolutionLines.length} species that evolve -> ${path.relative(ROOT, OUT_DATA)}`);
