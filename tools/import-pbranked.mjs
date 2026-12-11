// Builds the Pokémon roster from the pbranked download (tools/pbranked-source/: only the files this tool and bake-pbranked-arenas.mjs read)
// plus SHOWDOWN_SPECIES, which pbranked lacks: their stats, types and movepool come from the Showdown data in D:\Projects\pokemon:
//   - src/data/pokemon/roster.js         PG.SPECIES: stats, types, learnsets, habitats, evolutions, sprite metadata
//   - public/assets/sprites/pokemon/<id>/ one animated strip per action (idle, walk, attack, shoot, charge, hurt)
//     and icon.png (still, for the UI); faint.png only for species pbranked has a Faint animation for
// Run from the project root: node tools/import-pbranked.mjs [showdown-data-dir]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { exportSheets, speciesSpriteDir, SHOWDOWN_SPECIES } from './pmd-sprites.mjs';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'tools/pbranked-source');
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/roster.js');
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';

// The game's moves: load the data scripts the way the browser does (they only need window.PG).
globalThis.window = globalThis;
// dữ liệu game gọi PG.t lúc nạp; công cụ chỉ cần chữ tiếng Anh gốc
globalThis.PG = { t: (text) => text };
for (const f of ['src/data/base/game-data.js', 'src/data/regions/johto.js', 'src/data/pokemon/learnsets.js']) {
  await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
}
const { MOVES } = PG;

// ---------------------------------------------------------------- species data
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const LEGENDARY = new Set([144, 145, 146, 382, 383, 639, 640, 721, 1017]);
// Huyền thoại chỉ gặp ở một nơi, ở vùng cấp cao: Kyogre ngoài biển (khi bơi), Groudon trên núi đá
const LEGEND_SPAWN = { kyogre: { habitat: ['ocean'], minLv: 50 }, groudon: { habitat: ['rock'], minLv: 50 } };
// pbranked has no evolution data: lines where both ends are in the roster (by id).
// [into, level] tiến hoá khi lên cấp; [into, 'item_id'] chỉ tiến hoá bằng vật phẩm đó (như trong phim: Pikachu cần Thunder Stone).
const EVOLVES = {
  bulbasaur: ['venusaur', 32], squirtle: ['blastoise', 36], pikachu: ['raichu', 'thunder_stone'], machoke: ['machamp', 40],
  graveler: ['golem', 36], magneton: ['magnezone', 40], onix: ['steelix', 40], rhydon: ['rhyperior', 48],
  scyther: ['scizor', 40], electabuzz: ['electivire', 45], magikarp: ['gyarados', 20], dragonair: ['dragonite', 55],
  sneasel: ['weavile', 40], ursaring: ['ursaluna', 45], piloswine: ['mamoswine', 40], lairon: ['aggron', 42],
  feebas: ['milotic', 30], bisharp: ['kingambit', 52], duraludon: ['archaludon', 45],
};
// Where each type spawns wild (biomes from world.js; 'ocean' = while swimming).
const HABITAT = {
  normal: ['grass'], fire: ['rock', 'sand'], water: ['water', 'ocean'], grass: ['grass', 'forest'], electric: ['grass', 'rock'],
  ice: ['water', 'rock'], fighting: ['rock', 'grass'], poison: ['forest', 'sand'], ground: ['sand', 'rock'], flying: ['grass', 'forest'],
  psychic: ['grass', 'forest'], bug: ['forest', 'grass'], rock: ['rock'], ghost: ['forest'], dragon: ['water', 'rock'],
  dark: ['forest', 'rock'], steel: ['rock'], fairy: ['grass', 'forest'],
};

// Tỉ lệ cái của từng loài, theo pokedex của Pokémon Showdown (gender/genderRatio); loài không có ở đây là nửa đực nửa cái.
// Meowstic để nửa nửa: Showdown tách Meowstic cái thành một dạng riêng, game này dùng ngoại hình cái (import-sprite-variants.mjs).
const FEMALE_RATIO = {
  0: ['nidoking', 'tauros', 'hitmontop', 'gallade', 'braviary', 'grimmsnarl'],
  0.125: ['bulbasaur', 'venusaur', 'charizard', 'squirtle', 'blastoise', 'jolteon', 'omastar', 'aerodactyl', 'snorlax', 'meganium',
    'typhlosion', 'typhlosion_hisui', 'feraligatr', 'espeon', 'umbreon', 'sceptile', 'blaziken', 'swampert', 'cradily', 'armaldo',
    'relicanth', 'torterra', 'infernape', 'empoleon', 'lucario', 'togekiss', 'serperior', 'samurott', 'samurott_hisui', 'simipour',
    'carracosta', 'archeops', 'zoroark', 'chesnaught', 'delphox', 'greninja', 'tyrantrum', 'aurorus', 'sylveon', 'decidueye',
    'decidueye_hisui', 'incineroar', 'rillaboom', 'cinderace', 'inteleon'],
  0.25: ['arcanine', 'arcanine_hisui', 'alakazam', 'machoke', 'machamp', 'electabuzz', 'magmar', 'hariyama', 'electivire', 'conkeldurr'],
  0.75: ['clefable', 'ninetales', 'ninetales_alola', 'delcatty', 'luvdisc', 'comfey'],
  0.875: ['pyroar'],
  1: ['nidoqueen', 'jynx', 'wormadam', 'froslass', 'floette_eternal', 'tinkaton', 'ogerpon'],
};
const GENDERLESS = new Set(['magneton', 'starmie', 'articuno', 'articuno_galar', 'zapdos', 'zapdos_galar', 'moltres', 'moltres_galar',
  'porygon2', 'shedinja', 'solrock', 'claydol', 'metagross', 'bronzong', 'magnezone', 'klinklang', 'golurk', 'terrakion', 'virizion',
  'kyogre', 'groudon', 'volcanion', 'buzzwole', 'pheromosa', 'falinks', 'dracovish', 'great_tusk', 'scream_tail', 'brute_bonnet', 'flutter_mane',
  'slither_wing', 'sandy_shocks', 'iron_bundle', 'iron_hands', 'iron_jugulis', 'iron_moth', 'iron_thorns', 'roaring_moon', 'iron_valiant']);
const femaleRatioOf = (id) => GENDERLESS.has(id) ? null : +(Object.entries(FEMALE_RATIO).find(([, list]) => list.includes(id)) || [0.5])[0];

const MOVE_BY_NAME = {};
for (const [id, m] of Object.entries(MOVES)) if (id !== 'struggle') MOVE_BY_NAME[norm(m.name)] = id;
const power = (id) => MOVES[id].power;

// Level-up moves: pbranked's movepool where the game has the move, topped up with same-type moves, weakest first.
function learnset(x, prevoIsWater) {
  const pool = [...new Set(x.pool.map(p => MOVE_BY_NAME[norm(p.name)]).filter(Boolean))];
  let dmg = pool.filter(id => power(id) > 0);
  const status = pool.filter(id => !power(id)).sort().slice(0, 2);
  const ofType = (t) => Object.keys(MOVES).filter(id => MOVES[id].type === t && power(id) > 0 && id !== 'struggle' && id !== 'swim').sort((a, b) => power(a) - power(b) || a.localeCompare(b));
  for (const t of x.types) {
    if (dmg.some(id => MOVES[id].type === t)) continue;
    const list = ofType(t);
    if (list.length) dmg.push(list[0], list.find(id => power(id) >= 80) || list[list.length - 1]);
  }
  if (!dmg.some(id => power(id) <= 50)) dmg.push(ofType(x.types[0]).find(id => power(id) <= 50) || 'tackle');
  dmg = [...new Set(dmg)].sort((a, b) => power(a) - power(b) || a.localeCompare(b));
  if (dmg.length > 7) dmg = [0, 1, 2, 3, 4, 5, 6].map(i => dmg[Math.round(i * (dmg.length - 1) / 6)]);
  const out = dmg.map((id, i) => [i < 2 ? 1 : Math.round(6 + (i - 2) * 44 / Math.max(1, dmg.length - 3)), id]);
  status.forEach((id, i) => out.push([12 + i * 12, id]));
  if (x.types.includes('water') && !prevoIsWater) out.push([10, 'swim']); // Swim also carries you across water
  return out.sort((a, b) => a[0] - b[0]);
}

function wildLevel(bst, nfe) {
  if (nfe || bst < 400) return 2;
  return bst < 470 ? 5 : bst < 510 ? 10 : bst < 545 ? 16 : bst < 580 ? 24 : 30;
}

// Một loài Showdown viết lại theo dạng pbranked mà phần dựng bên dưới đọc (pool: chiêu loài học được, chỉ cần tên;
// id chiêu Showdown là tên viết liền không dấu nên norm() vẫn khớp)
const require = createRequire(import.meta.url);
const { Pokedex } = require(path.join(SHOWDOWN_DATA, 'pokedex.js'));
const { Learnsets } = require(path.join(SHOWDOWN_DATA, 'learnsets.js'));
function showdownEntry(name) {
  const id = norm(name), p = Pokedex[id];
  assert.ok(p && Learnsets[id], `${name}: not in the Showdown data`);
  return { name: p.name, num: p.num, dex: String(p.num).padStart(4, '0'), types: p.types.map(t => t.toLowerCase()), stats: p.baseStats,
    pool: Object.keys(Learnsets[id].learnset).map(move => ({ name: move })) };
}

// ---------------------------------------------------------------- build
const roster = [...JSON.parse(fs.readFileSync(path.join(SRC, 'roster.json'), 'utf8')), ...Object.keys(SHOWDOWN_SPECIES).map(showdownEntry)];
const ids = roster.map(x => slug(x.name));
assert.equal(new Set(ids).size, ids.length, 'duplicate species ids');
const typesOf = Object.fromEntries(roster.map((x, i) => [ids[i], x.types]));
const prevo = Object.fromEntries(Object.entries(EVOLVES).map(([from, [into]]) => [into, from]));

fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const lines = [];
roster.forEach((x, i) => {
  const id = ids[i], s = x.stats, bst = Object.values(s).reduce((a, b) => a + b, 0);

  const sprite = exportSheets(speciesSpriteDir(ROOT, id, x.dex), path.join(OUT_SPRITES, id), id);

  const evo = EVOLVES[id];
  const from = prevo[id];
  const sp = {
    dex: x.num, name: x.name, types: x.types,
    // đủ 6 chỉ số như bản gốc; trong game khoá spd là Tốc độ (s.spe), Sp. Def của nguồn (s.spd) thành spDef
    base: { hp: s.hp, atk: s.atk, def: s.def, spAtk: s.spa, spDef: s.spd, spd: s.spe },
    exp: Math.round(bst * (LEGENDARY.has(x.num) ? 0.5 : evo ? 0.22 : 0.42)),
    learnset: learnset(x, from && typesOf[from].includes('water')),
    ...(evo && { evolves: typeof evo[1] === 'string' ? { item: evo[1], into: evo[0] } : { level: evo[1], into: evo[0] } }),
    ...(femaleRatioOf(id) !== 0.5 && { female: femaleRatioOf(id) }),
    habitat: LEGEND_SPAWN[id] ? LEGEND_SPAWN[id].habitat : [...new Set(x.types.flatMap(t => HABITAT[t]))],
    minLv: LEGEND_SPAWN[id] ? LEGEND_SPAWN[id].minLv : LEGENDARY.has(x.num) ? 40 : wildLevel(bst, !!evo),
    ...(LEGENDARY.has(x.num) ? { legendary: true } : bst >= 570 && { rare: true }),
    sprite,
  };
  lines.push(`  ${id}: ${JSON.stringify(sp)},`);
});

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-pbranked.mjs from tools/pbranked-source/roster.json: edit the tool, not this file.
// sprite.<action>: [frameW, frameH, frame durations in 1/60 s] of a one-row strip facing down-left;
// sprite.vis: visible height and sprite.cy: offset of its middle from the frame centre (sheet pixels, idle).
// female: tỉ lệ cái (null: không có giới tính); không có trường này là nửa đực nửa cái.
window.PG = window.PG || {};

PG.SPECIES = {
${lines.join('\n')}
};
`);

// ---------------------------------------------------------------- self-check
const SPECIES = Object.fromEntries(ids.map(id => [id, true]));
for (const [from, [into]] of Object.entries(EVOLVES)) assert.ok(SPECIES[from] && SPECIES[into], `evolution ${from} -> ${into}`);
for (const id of [...Object.values(FEMALE_RATIO).flat(), ...GENDERLESS]) assert.ok(SPECIES[id], `gender table: unknown species ${id}`);
for (const line of lines) for (const [, m] of line.matchAll(/\[\d+,"([a-z_]+)"\]/g)) assert.ok(MOVES[m], `unknown move ${m}`);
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
