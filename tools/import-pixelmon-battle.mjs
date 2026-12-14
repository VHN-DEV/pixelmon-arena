// Builds the Pokémon roster from the pixelmon-battle download (tools/pixelmon-battle-source/: only the files this tool and bake-pixelmon-battle-arenas.mjs read)
// plus SHOWDOWN_SPECIES (roster-species.mjs), which pixelmon-battle lacks: their stats and types come from the Showdown data in D:\Projects\pokemon:
//   - src/data/pokemon/roster.js         PG.SPECIES: stats, types, habitats, sprite metadata
//     (tiến hoá do tools/import-evolution-data.mjs sinh ra; bảng học chiêu và đĩa TM do tools/import-showdown-moves.mjs sinh ra: chạy lại công cụ đó sau khi thêm loài)
//   - public/assets/sprites/pokemon/<id>/ one animated strip per action (idle, walk, attack, shoot, charge, hurt)
//     and icon.png (still, for the UI); faint.png only for species pixelmon-battle has a Faint animation for
// Run from the project root: node tools/import-pixelmon-battle.mjs [showdown-data-dir]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { exportSheets, speciesSpriteDir } from './pmd-sprites.mjs';
import { SHOWDOWN_SPECIES } from './roster-species.mjs';
import { loadPokedex, findEntry, findFemaleRatio, isLegendary, isMythical, findEvolutionTargets, findGeneration } from './showdown-data.mjs';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'tools/pixelmon-battle-source');
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/roster.js');
const Pokedex = loadPokedex(process.argv[2]);

// ---------------------------------------------------------------- species data
// bỏ dấu và dấu nháy trước: Flabébé -> flabebe, Farfetch’d -> farfetchd (id món Leek đang chờ)
const slug = (name) => name.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// Huyền thoại chỉ gặp ở một nơi, ở vùng cấp cao: Kyogre ngoài biển (khi bơi), Groudon trên núi đá
const LEGEND_SPAWN = { kyogre: { habitat: ['ocean'], minLv: 50 }, groudon: { habitat: ['rock'], minLv: 50 } };
// Where each type spawns wild (biomes from world.js; 'ocean' = while swimming).
const HABITAT = {
  normal: ['grass'], fire: ['rock', 'sand'], water: ['water', 'ocean'], grass: ['grass', 'forest'], electric: ['grass', 'rock'],
  ice: ['water', 'rock'], fighting: ['rock', 'grass'], poison: ['forest', 'sand'], ground: ['sand', 'rock'], flying: ['grass', 'forest'],
  psychic: ['grass', 'forest'], bug: ['forest', 'grass'], rock: ['rock'], ghost: ['forest'], dragon: ['water', 'rock'],
  dark: ['forest', 'rock'], steel: ['rock'], fairy: ['grass', 'forest'],
};

// ---------------------------------------------------------------- đặc điểm sinh thái (features/world/encounter-rules.js)
// activity: giờ hoạt động. Hệ Ma, Bóng tối tính hai dấu hiệu đêm, mỗi đặc tính trong danh sách tính một dấu hiệu;
// bên nào nhiều dấu hiệu hơn thì loài hoạt động giờ đó, bằng nhau là lúc nào cũng ra.
const NIGHT_TYPES = ['ghost', 'dark'], NIGHT_TYPE_SIGNS = 2;
const NIGHT_ABILITIES = new Set(['Insomnia', 'Infiltrator', 'Frisk', 'Illuminate', 'Bad Dreams']);
const DAY_ABILITIES = new Set(['Chlorophyll', 'Solar Power', 'Leaf Guard', 'Flower Gift', 'Harvest', 'Drought', 'Early Bird', 'Keen Eye', 'Big Pecks', 'Swarm', 'Flower Veil']);
// đặc tính không nói lên giờ của loài: dơi, cú, mèo, bướm đêm, đom đóm, dế, Clefairy dưới trăng; chim, bướm ngày, loài của mặt trời
const ACTIVITY_OVERRIDES = {
  night: ['zubat', 'golbat', 'crobat', 'woobat', 'swoobat', 'noibat', 'noivern', 'hoothoot', 'noctowl', 'cleffa', 'clefairy', 'clefable',
    'meowth', 'persian', 'gligar', 'gliscor', 'venonat', 'venomoth', 'oddish', 'gloom', 'volbeat', 'illumise', 'kricketot', 'kricketune', 'lunatone'],
  day: ['caterpie', 'metapod', 'butterfree', 'pidgey', 'pidgeotto', 'pidgeot', 'taillow', 'swellow', 'starly', 'staravia', 'staraptor',
    'pidove', 'tranquill', 'unfezant', 'espeon', 'solrock', 'larvesta', 'volcarona', 'roserade', 'lucario', 'cutiefly', 'ribombee'],
};
// aquatic: chỉ sống dưới nước, không lên cạn (cá, cá voi: nhóm trứng Water 2; sứa, cá ngựa, đuối... ghi tay); phải là hệ Nước
// (Inkay thuộc Water 2 nhưng bay lơ lửng trên cạn)
const AQUATIC_EGG_GROUP = 'Water 2';
const AQUATIC_SPECIES = new Set(['tentacool', 'tentacruel', 'horsea', 'seadra', 'kingdra', 'lapras', 'mantyke', 'mantine', 'clamperl', 'huntail',
  'gorebyss', 'frillish', 'jellicent', 'skrelp', 'dragalge', 'kyogre', 'manaphy', 'phione']);
// likes: thời tiết loài ra nhiều hơn, theo đặc tính của nó
const WEATHER_ABILITIES = {
  rain: ['Swift Swim', 'Rain Dish', 'Hydration', 'Dry Skin'],
  sun: ['Chlorophyll', 'Solar Power', 'Leaf Guard', 'Flower Gift', 'Harvest', 'Protosynthesis', 'Drought', 'Orichalcum Pulse'],
  sandstorm: ['Sand Veil', 'Sand Rush', 'Sand Force', 'Sand Spit', 'Sand Stream'],
  snow: ['Snow Cloak', 'Ice Body', 'Slush Rush', 'Snow Warning'],
};

function findActivity(id, types, abilities) {
  for (const [activity, ids] of Object.entries(ACTIVITY_OVERRIDES)) if (ids.includes(id)) return activity;
  const night = types.filter(t => NIGHT_TYPES.includes(t)).length * NIGHT_TYPE_SIGNS + abilities.filter(a => NIGHT_ABILITIES.has(a)).length;
  const day = abilities.filter(a => DAY_ABILITIES.has(a)).length;
  return night > day ? 'night' : day > night ? 'day' : undefined;
}

// Dạng chọn lúc Pokémon sinh ra (bắt gặp, nở, tặng, hay tiến hoá thành loài đó: pokemon.js), không gặp ngoài tự nhiên như loài riêng:
//   - dạng cái riêng (Showdown ghi forme "F": Meowstic, Indeedee, Basculegion, Oinkologne): Showdown để loài gốc toàn đực, game để
//     loài gốc nửa đực nửa cái và con cái mang dạng cái (femaleForm);
//   - BIRTH_FORMES: dạng ngẫu nhiên kèm tỉ lệ (birthForms), phần còn lại là dạng gốc: cỡ Pumpkaboo như bản X/Y (nhỏ 30%, vừa 40%,
//     lớn 20%, siêu lớn 10%); Basculin sọc đỏ hay xanh, Tatsugiri ba dáng, Squawkabilly bốn màu chia đều; Sinistea, Poltchageist
//     đồ thật (Antique, Artisan) hiếm hơn đồ giả; Maushold bốn con, Dudunsparce ba khúc 1% như bản gốc.
const BIRTH_FORMES = {
  Pumpkaboo: { 'Pumpkaboo (Small)': 0.3, 'Pumpkaboo (Large)': 0.2, 'Pumpkaboo (Super)': 0.1 },
  Gourgeist: { 'Gourgeist (Small)': 0.3, 'Gourgeist (Large)': 0.2, 'Gourgeist (Super)': 0.1 },
  Basculin: { 'Basculin (Blue-Striped)': 0.5 },
  Tatsugiri: { 'Tatsugiri (Droopy)': 1 / 3, 'Tatsugiri (Stretchy)': 1 / 3 },
  Squawkabilly: { 'Squawkabilly (Blue)': 0.25, 'Squawkabilly (Yellow)': 0.25, 'Squawkabilly (White)': 0.25 },
  Sinistea: { 'Sinistea (Antique)': 0.1 }, Polteageist: { 'Polteageist (Antique)': 0.1 },
  Poltchageist: { 'Poltchageist (Artisan)': 0.1 }, Sinistcha: { 'Sinistcha (Masterpiece)': 0.1 },
  Maushold: { 'Maushold (Four)': 0.01 }, Dudunsparce: { 'Dudunsparce (Three-Segment)': 0.01 },
};
const FEMALE_FORME = 'F';
// Dạng đổi được ngoài trận (Showdown changesFrom, không phải battleOnly) cũng không gặp như loài riêng (formOf). Cách đổi
// (features/pokemon/form-rules.js):
//   - formItem: món đưa về dạng này: món cầm (Plate, Memory, Griseous Core...: Showdown requiredItem), đồ quan trọng hay mật hoa
//     (forms của món trong game-data.js); loài gốc cũng có formItem khi món ghi tên nó (Red Nectar: Oricorio điệu Baile);
//   - fusePartner: dạng ghép với Pokémon khác, Pokémon đó vào trong và ra lại khi về dạng gốc (Showdown không ghi nên ghi tay);
//   - requiredMove: dạng khi biết chiêu đó (Keldeo biết Secret Sword); changeForms: các dạng đổi được của loài gốc.
const FUSION_PARTNERS = {
  'Kyurem-Black': 'Zekrom', 'Kyurem-White': 'Reshiram', 'Necrozma-Dusk-Mane': 'Solgaleo', 'Necrozma-Dawn-Wings': 'Lunala',
  'Calyrex-Ice': 'Glastrier', 'Calyrex-Shadow': 'Spectrier',
};
// món trong game (game-data.js, form-items.js), để đọc forms của đồ quan trọng và kiểm tra món cầm có thật; PG.t trả lại chữ gốc
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
for (const file of ['src/data/base/game-data.js', 'src/data/base/form-items.js']) await import('file:///' + path.join(ROOT, file).replace(/\\/g, '/'));
const { ITEMS } = PG;
// tên Showdown của dạng -> món đổi sang nó (cuộn bí kíp của Kubfu là món tiến hoá, không phải món đổi dạng)
const itemOfForme = {};
for (const [itemId, item] of Object.entries(ITEMS)) if (!item.evolution) for (const name of item.forms || []) itemOfForme[name] = itemId;
const isChangeForme = (entry) => Boolean(entry.changesFrom && !entry.battleOnly);
// XP của loài đã phát hành không đổi khi nó có thêm dạng tiến hoá trong game (src/data/pokemon/roster-snapshot.test.mjs):
// Magmar, Porygon2, Dusclops có trước Magmortar, Porygon-Z, Dusknoir nên vẫn cho XP như loài không tiến hoá
const EXP_OVERRIDES = { magmar: 208, porygon2: 216, dusclops: 191 };

function wildLevel(bst, nfe) {
  if (nfe || bst < 400) return 2;
  return bst < 470 ? 5 : bst < 510 ? 10 : bst < 545 ? 16 : bst < 580 ? 24 : 30;
}

// Một loài Showdown viết lại theo dạng pixelmon-battle mà phần dựng bên dưới đọc
function showdownEntry(name) {
  const p = findEntry(Pokedex, name);
  assert.ok(p, `${name}: not in the Showdown data`);
  return { name, num: p.num, dex: String(p.num).padStart(4, '0'), types: p.types.map(t => t.toLowerCase()), stats: p.baseStats };
}

// ---------------------------------------------------------------- build
const roster = [...JSON.parse(fs.readFileSync(path.join(SRC, 'roster.json'), 'utf8')), ...SHOWDOWN_SPECIES.map(showdownEntry)];
const ids = roster.map(x => slug(x.name));
assert.equal(new Set(ids).size, ids.length, 'duplicate species ids');
// Loài tiến hoá được thành loài khác trong game (nhánh và điều kiện: tools/import-evolution-data.mjs -> evolution-data.js)
const gameEntries = new Set(roster.map(x => findEntry(Pokedex, x.name)));
const evolvesInGame = (entry) => findEvolutionTargets(Pokedex, entry, (target) => gameEntries.has(target)).length > 0;
// dạng chọn lúc sinh ra: loài gốc -> dạng cái, loài gốc -> [[dạng, tỉ lệ]], dạng -> loài gốc của nó
const femaleFormOf = {}, birthFormsOf = {}, formOf = {};
for (const x of roster) {
  const entry = findEntry(Pokedex, x.name);
  if (entry.forme === FEMALE_FORME) { femaleFormOf[slug(entry.baseSpecies)] = slug(x.name); formOf[slug(x.name)] = slug(entry.baseSpecies); }
}
for (const [base, formes] of Object.entries(BIRTH_FORMES)) {
  birthFormsOf[slug(base)] = Object.entries(formes).map(([name, chance]) => [slug(name), chance]);
  for (const name of Object.keys(formes)) formOf[slug(name)] = slug(base);
}
// dạng đổi được: dạng -> món / Pokémon ghép / chiêu, loài gốc -> các dạng; loài gốc mà món ghi tên cũng có món
const formItemOf = {}, fusePartnerOf = {}, requiredMoveOf = {}, changeFormsOf = {};
for (const x of roster) {
  const entry = findEntry(Pokedex, x.name), id = slug(x.name), heldItem = entry.requiredItem || entry.requiredItems?.[0];
  const formItem = heldItem ? slug(heldItem) : itemOfForme[entry.name];
  if (formItem) formItemOf[id] = formItem;
  if (!isChangeForme(entry)) continue;
  const base = slug(entry.changesFrom);
  formOf[id] = base;
  (changeFormsOf[base] ||= []).push(id);
  if (FUSION_PARTNERS[entry.name]) fusePartnerOf[id] = slug(FUSION_PARTNERS[entry.name]);
  if (entry.requiredMove) requiredMoveOf[id] = slug(entry.requiredMove);
  assert.ok(formItem || entry.requiredMove, `${x.name}: no item or move changes into it (add it to an item's forms in game-data.js)`);
  assert.ok(!heldItem || ITEMS[formItem]?.hold, `${x.name}: held item ${formItem} is not a holdable item`);
}
for (const [id, partner] of Object.entries(fusePartnerOf)) assert.ok(ids.includes(partner), `${id}: fusion partner ${partner} is not in the roster`);
for (const [form, base] of Object.entries(formOf)) assert.ok(ids.includes(form) && ids.includes(base), `${form} / ${base}: add both to roster-species.mjs`);
const femaleRatioOf = (id, entry) => femaleFormOf[id] ? 0.5 : findFemaleRatio(entry);

fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const lines = [];
for (const [i, x] of roster.entries()) {
  const id = ids[i], s = x.stats, bst = Object.values(s).reduce((a, b) => a + b, 0);

  // loài Showdown chưa có sheet PMD đủ thì không có sprite: game vẽ nó bằng ảnh động Gen 5 (tools/import-pokemon-portraits.mjs)
  const spriteDir = await speciesSpriteDir(ROOT, x.name, x.dex);
  assert.ok(spriteDir || SHOWDOWN_SPECIES.includes(x.name), `${id}: no sprite sheets`);
  const sprite = spriteDir ? exportSheets(spriteDir, path.join(OUT_SPRITES, id), id) : undefined;

  const entry = findEntry(Pokedex, x.name), legendary = isLegendary(Pokedex, entry), evo = evolvesInGame(entry);
  const abilities = Object.values(entry.abilities), activity = findActivity(id, x.types, abilities);
  const aquatic = x.types.includes('water') && (entry.eggGroups.includes(AQUATIC_EGG_GROUP) || AQUATIC_SPECIES.has(id));
  const likes = Object.keys(WEATHER_ABILITIES).filter(weather => WEATHER_ABILITIES[weather].some(a => abilities.includes(a)));
  const sp = {
    dex: x.num, name: x.name, types: x.types, gen: findGeneration(entry),
    // đủ 6 chỉ số như bản gốc; trong game khoá spd là Tốc độ (s.spe), Sp. Def của nguồn (s.spd) thành spDef
    base: { hp: s.hp, atk: s.atk, def: s.def, spAtk: s.spa, spDef: s.spd, spd: s.spe },
    exp: EXP_OVERRIDES[id] ?? Math.round(bst * (legendary ? 0.5 : evo ? 0.22 : 0.42)),
    ...(femaleRatioOf(id, entry) !== 0.5 && { female: femaleRatioOf(id, entry) }),
    habitat: LEGEND_SPAWN[id] ? LEGEND_SPAWN[id].habitat : [...new Set(x.types.flatMap(t => HABITAT[t]))],
    minLv: LEGEND_SPAWN[id] ? LEGEND_SPAWN[id].minLv : legendary ? 40 : wildLevel(bst, evo),
    ...(legendary ? { legendary: true, ...(isMythical(Pokedex, entry) && { mythical: true }) } : bst >= 570 && { rare: true }),
    ...(activity && { activity }), ...(aquatic && { aquatic }), ...(likes.length && { likes }),
    ...(femaleFormOf[id] && { femaleForm: femaleFormOf[id] }), ...(birthFormsOf[id] && { birthForms: birthFormsOf[id] }),
    ...(formOf[id] && { formOf: formOf[id] }), ...(changeFormsOf[id] && { changeForms: changeFormsOf[id] }),
    ...(formItemOf[id] && { formItem: formItemOf[id] }), ...(fusePartnerOf[id] && { fusePartner: fusePartnerOf[id] }),
    ...(requiredMoveOf[id] && { requiredMove: requiredMoveOf[id] }),
    sprite,
  };
  lines.push(`  ${id}: ${JSON.stringify(sp)},`);
}

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-pixelmon-battle.mjs from tools/pixelmon-battle-source/roster.json: edit the tool, not this file.
// sprite.<action>: [frameW, frameH, frame durations in 1/60 s] of a one-row strip facing down-left;
// sprite.vis: visible height and sprite.cy: offset of its middle from the frame centre (sheet pixels, idle).
// Không có sprite: SpriteCollab chưa có sheet PMD đủ, game vẽ loài đó bằng ảnh động Gen 5 (assets/portraits, cả ảnh quay lưng -back).
// female: tỉ lệ cái (null: không có giới tính); không có trường này là nửa đực nửa cái.
// gen: đời Pokémon (dạng vùng miền theo vùng của nó), để mỗi vùng ưu tiên loài cùng đời (features/world/spawn-weights.js).
// mythical: chỉ có qua sự kiện, không gặp ngoài tự nhiên. activity: 'day' | 'night', giờ loài hay ra (không có là lúc nào cũng ra);
// aquatic: chỉ sống dưới nước; likes: thời tiết loài ra nhiều hơn (features/world/encounter-rules.js).
// Dạng chọn lúc sinh ra (features/pokemon/growth-rules.js findBirthForm): femaleForm: con cái mang dạng này; birthForms: [[dạng, tỉ lệ]],
// còn lại là loài này; formOf: dạng của loài nào (không gặp ngoài tự nhiên như loài riêng).
// Dạng đổi được (features/pokemon/form-rules.js): changeForms: các dạng của loài gốc; formItem: món cầm, đồ quan trọng hay mật hoa
// đưa về dạng này; fusePartner: Pokémon ghép vào; requiredMove: dạng khi biết chiêu này.
// Tiến hoá: src/data/pokemon/evolution-data.js (tools/import-evolution-data.mjs).
// Bảng học chiêu và đĩa TM không nằm ở đây: src/data/pokemon/showdown-moves.js (tools/import-showdown-moves.mjs).
window.PG = window.PG || {};

PG.SPECIES = {
${lines.join('\n')}
};
`);

// ---------------------------------------------------------------- self-check
const SPECIES = Object.fromEntries(ids.map(id => [id, true]));
// Every species named in hand-written data (teams, starters, rivals) must exist.
const refFiles = ['src/data/base/game-data.js', 'src/data/regions/johto.js', 'src/data/gyms/johto-gyms.js', 'src/features/gyms/gym-system.js', 'src/features/world/interior.js'];
for (const f of refFiles) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const [, id] of src.matchAll(/\['([a-z_0-9]+)', \d+\]/g)) assert.ok(SPECIES[id], `${f}: unknown species ${id}`);
  for (const [, list] of src.matchAll(/(?:STARTERS = |starters: |team: )\[('[^\]]*')\]/g)) {
    for (const [, id] of list.matchAll(/'([a-z_0-9]+)'/g)) assert.ok(SPECIES[id], `${f}: unknown species ${id}`);
  }
  for (const [, id] of src.matchAll(/drawMon\(ctx, '([a-z_0-9]+)'/g)) assert.ok(SPECIES[id], `${f}: unknown species ${id}`);
}
console.log(`${ids.length} species -> ${path.relative(ROOT, OUT_DATA)}, sprites -> ${path.relative(ROOT, OUT_SPRITES)}`);
console.log('Now run node tools/import-showdown-moves.mjs for learnsets and TMs.');
