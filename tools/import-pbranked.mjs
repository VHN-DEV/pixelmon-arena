// Builds the Pokémon roster from the pbranked download (tools/pbranked-source/: only the files this tool and bake-pbranked-arenas.mjs read)
// plus SHOWDOWN_SPECIES (roster-species.mjs), which pbranked lacks: their stats and types come from the Showdown data in D:\Projects\pokemon:
//   - src/data/pokemon/roster.js         PG.SPECIES: stats, types, habitats, sprite metadata
//     (tiến hoá do tools/import-evolution-data.mjs sinh ra; bảng học chiêu và đĩa TM do tools/import-showdown-moves.mjs sinh ra: chạy lại công cụ đó sau khi thêm loài)
//   - public/assets/sprites/pokemon/<id>/ one animated strip per action (idle, walk, attack, shoot, charge, hurt)
//     and icon.png (still, for the UI); faint.png only for species pbranked has a Faint animation for
// Run from the project root: node tools/import-pbranked.mjs [showdown-data-dir]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { exportSheets, speciesSpriteDir } from './pmd-sprites.mjs';
import { SHOWDOWN_SPECIES } from './roster-species.mjs';
import { loadPokedex, findEntry, findFemaleRatio, isLegendary, findEvolutionTargets, findGeneration } from './showdown-data.mjs';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'tools/pbranked-source');
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/roster.js');
const Pokedex = loadPokedex(process.argv[2]);

// ---------------------------------------------------------------- species data
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// Huyền thoại chỉ gặp ở một nơi, ở vùng cấp cao: Kyogre ngoài biển (khi bơi), Groudon trên núi đá
const LEGEND_SPAWN = { kyogre: { habitat: ['ocean'], minLv: 50 }, groudon: { habitat: ['rock'], minLv: 50 } };
// Where each type spawns wild (biomes from world.js; 'ocean' = while swimming).
const HABITAT = {
  normal: ['grass'], fire: ['rock', 'sand'], water: ['water', 'ocean'], grass: ['grass', 'forest'], electric: ['grass', 'rock'],
  ice: ['water', 'rock'], fighting: ['rock', 'grass'], poison: ['forest', 'sand'], ground: ['sand', 'rock'], flying: ['grass', 'forest'],
  psychic: ['grass', 'forest'], bug: ['forest', 'grass'], rock: ['rock'], ghost: ['forest'], dragon: ['water', 'rock'],
  dark: ['forest', 'rock'], steel: ['rock'], fairy: ['grass', 'forest'],
};

// Tỉ lệ cái lấy theo Showdown (findFemaleRatio), trừ các loài ghi ở đây.
// Meowstic để nửa nửa: Showdown tách Meowstic cái thành một dạng riêng, game này dùng ngoại hình cái (import-sprite-variants.mjs).
const FEMALE_RATIO_OVERRIDES = { meowstic: 0.5 };
// XP của loài đã phát hành không đổi khi nó có thêm dạng tiến hoá trong game (src/data/pokemon/roster-snapshot.test.mjs):
// Magmar, Porygon2, Dusclops có trước Magmortar, Porygon-Z, Dusknoir nên vẫn cho XP như loài không tiến hoá
const EXP_OVERRIDES = { magmar: 208, porygon2: 216, dusclops: 191 };
const femaleRatioOf = (id, entry) => id in FEMALE_RATIO_OVERRIDES ? FEMALE_RATIO_OVERRIDES[id] : findFemaleRatio(entry);

function wildLevel(bst, nfe) {
  if (nfe || bst < 400) return 2;
  return bst < 470 ? 5 : bst < 510 ? 10 : bst < 545 ? 16 : bst < 580 ? 24 : 30;
}

// Một loài Showdown viết lại theo dạng pbranked mà phần dựng bên dưới đọc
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

fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const lines = [];
for (const [i, x] of roster.entries()) {
  const id = ids[i], s = x.stats, bst = Object.values(s).reduce((a, b) => a + b, 0);

  // loài Showdown chưa có sheet PMD đủ thì không có sprite: game vẽ nó bằng ảnh động Gen 5 (tools/import-pokemon-portraits.mjs)
  const spriteDir = await speciesSpriteDir(ROOT, x.name, x.dex);
  assert.ok(spriteDir || SHOWDOWN_SPECIES.includes(x.name), `${id}: no sprite sheets`);
  const sprite = spriteDir ? exportSheets(spriteDir, path.join(OUT_SPRITES, id), id) : undefined;

  const entry = findEntry(Pokedex, x.name), legendary = isLegendary(Pokedex, entry), evo = evolvesInGame(entry);
  const sp = {
    dex: x.num, name: x.name, types: x.types, gen: findGeneration(entry),
    // đủ 6 chỉ số như bản gốc; trong game khoá spd là Tốc độ (s.spe), Sp. Def của nguồn (s.spd) thành spDef
    base: { hp: s.hp, atk: s.atk, def: s.def, spAtk: s.spa, spDef: s.spd, spd: s.spe },
    exp: EXP_OVERRIDES[id] ?? Math.round(bst * (legendary ? 0.5 : evo ? 0.22 : 0.42)),
    ...(femaleRatioOf(id, entry) !== 0.5 && { female: femaleRatioOf(id, entry) }),
    habitat: LEGEND_SPAWN[id] ? LEGEND_SPAWN[id].habitat : [...new Set(x.types.flatMap(t => HABITAT[t]))],
    minLv: LEGEND_SPAWN[id] ? LEGEND_SPAWN[id].minLv : legendary ? 40 : wildLevel(bst, evo),
    ...(legendary ? { legendary: true } : bst >= 570 && { rare: true }),
    sprite,
  };
  lines.push(`  ${id}: ${JSON.stringify(sp)},`);
}

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-pbranked.mjs from tools/pbranked-source/roster.json: edit the tool, not this file.
// sprite.<action>: [frameW, frameH, frame durations in 1/60 s] of a one-row strip facing down-left;
// sprite.vis: visible height and sprite.cy: offset of its middle from the frame centre (sheet pixels, idle).
// Không có sprite: SpriteCollab chưa có sheet PMD đủ, game vẽ loài đó bằng ảnh động Gen 5 (assets/portraits, cả ảnh quay lưng -back).
// female: tỉ lệ cái (null: không có giới tính); không có trường này là nửa đực nửa cái.
// gen: đời Pokémon (dạng vùng miền theo vùng của nó), để mỗi vùng ưu tiên loài cùng đời (features/world/spawn-weights.js).
// Tiến hoá: src/data/pokemon/evolution-data.js (tools/import-evolution-data.mjs).
// Bảng học chiêu và đĩa TM không nằm ở đây: src/data/pokemon/showdown-moves.js (tools/import-showdown-moves.mjs).
window.PG = window.PG || {};

PG.SPECIES = {
${lines.join('\n')}
};
`);

// ---------------------------------------------------------------- self-check
const SPECIES = Object.fromEntries(ids.map(id => [id, true]));
for (const id of Object.keys(FEMALE_RATIO_OVERRIDES)) assert.ok(SPECIES[id], `gender override: unknown species ${id}`);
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
