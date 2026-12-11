// Builds the Pokémon roster from the pbranked download (tools/pbranked-source/: only the files this tool and bake-pbranked-arenas.mjs read):
//   - src/data/pokemon/roster.js         PG.SPECIES: stats, types, learnsets, habitats, evolutions, sprite metadata
//   - public/assets/sprites/pokemon/<id>/ one animated strip per action (idle, walk, attack, shoot, charge, hurt)
//     and icon.png (still, for the UI); faint.png only for species pbranked has a Faint animation for
// Run from the project root: node tools/import-pbranked.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'tools/pbranked-source');
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites/pokemon');
const OUT_DATA = path.join(ROOT, 'src/data/pokemon/roster.js');

// The game's moves: load the data scripts the way the browser does (they only need window.PG).
globalThis.window = globalThis;
for (const f of ['src/data/base/game-data.js', 'src/data/regions/johto.js', 'src/data/pokemon/learnsets.js']) {
  await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
}
const { MOVES } = PG;

// ---------------------------------------------------------------- PNG (8-bit RGBA / palette only)
function readPng(file) {
  const buf = fs.readFileSync(file);
  let pos = 8, w, h, depth, ctype, plte, trns;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; assert.equal(data[12], 0, 'interlaced PNG'); }
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break; // some files carry extra bytes after it
    pos += 12 + len;
  }
  assert.equal(depth, 8, `${file}: bit depth ${depth}`);
  const bpp = { 6: 4, 2: 3, 3: 1 }[ctype];
  assert.ok(bpp, `${file}: colour type ${ctype}`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[y * stride + x] = (line[x] + pred) & 255;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    if (ctype === 6) px.copy(rgba, i * 4, i * 4, i * 4 + 4);
    else if (ctype === 2) { px.copy(rgba, i * 4, i * 3, i * 3 + 3); rgba[i * 4 + 3] = 255; }
    else { const k = px[i]; plte.copy(rgba, i * 4, k * 3, k * 3 + 3); rgba[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255; }
  }
  return { w, h, rgba };
}

function writePng(file, w, h, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

// Bounding box of the opaque pixels in one frame, in frame coordinates; null if the frame is empty.
function bbox(png, fx, fy, fw, fh) {
  let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    if (png.rgba[((fy + y) * png.w + fx + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

// ---------------------------------------------------------------- AnimData.xml
// Returns get(name) -> { file, fw, fh, durations } or null; CopyOf entries resolve to the anim they copy.
function readAnims(dir) {
  const xml = fs.readFileSync(path.join(dir, 'AnimData.xml'), 'utf8');
  const tag = (s, t) => (s.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1];
  const anims = {};
  for (const [, body] of xml.matchAll(/<Anim>([\s\S]*?)<\/Anim>/g)) {
    anims[tag(body, 'Name')] = { copyOf: tag(body, 'CopyOf'), fw: +tag(body, 'FrameWidth'), fh: +tag(body, 'FrameHeight'),
      durations: [...body.matchAll(/<Duration>(\d+)<\/Duration>/g)].map(m => +m[1]) };
  }
  const get = (name) => {
    const a = anims[name];
    if (!a) return null;
    if (a.copyOf) return get(a.copyOf);
    const file = [`${name}-Anim.png`, `v2${name}-Anim.png`].map(f => path.join(dir, f)).find(f => fs.existsSync(f));
    return file && { ...a, name, file };
  };
  return get;
}

// ---------------------------------------------------------------- species data
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const LEGENDARY = new Set([144, 145, 146, 639, 640, 721, 1017]);
// pbranked has no evolution data: lines where both ends are in the roster (by id).
const EVOLVES = {
  bulbasaur: ['venusaur', 32], squirtle: ['blastoise', 36], pikachu: ['raichu', 30], machoke: ['machamp', 40],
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

// ---------------------------------------------------------------- build
// Sheets exported per species, with the pbranked animations to use, first available wins.
const ACTIONS = { idle: ['Idle', 'Walk'], walk: ['Walk'], attack: ['Attack'], shoot: ['Shoot', 'Attack'], charge: ['Charge', 'Shoot', 'Attack'], hurt: ['Hurt'] };
// Sheets only some species have; the game falls back when one is missing (no Faint: held Hurt frame and a tilt, as pbranked does).
const OPTIONAL_ACTIONS = { faint: ['Faint'] };
const roster = JSON.parse(fs.readFileSync(path.join(SRC, 'roster.json'), 'utf8'));
const ids = roster.map(x => slug(x.name));
assert.equal(new Set(ids).size, ids.length, 'duplicate species ids');
const typesOf = Object.fromEntries(roster.map((x, i) => [ids[i], x.types]));
const prevo = Object.fromEntries(Object.entries(EVOLVES).map(([from, [into]]) => [into, from]));

fs.rmSync(OUT_SPRITES, { recursive: true, force: true });
const lines = [];
roster.forEach((x, i) => {
  const id = ids[i], s = x.stats, bst = Object.values(s).reduce((a, b) => a + b, 0);
  const get = readAnims(path.join(SRC, 'assets/sprites', x.dex));

  const dir = path.join(OUT_SPRITES, id);
  fs.mkdirSync(dir, { recursive: true });
  const sprite = {};
  for (const [key, names] of Object.entries({ ...ACTIONS, ...OPTIONAL_ACTIONS })) {
    const a = names.map(get).find(Boolean);
    if (!a && OPTIONAL_ACTIONS[key]) continue;
    assert.ok(a, `${id}: no ${names.join('/')} sprite`);
    const png = readPng(a.file);
    assert.ok(png.w % a.fw === 0 && png.h % a.fh === 0, `${id} ${a.name}: sheet ${png.w}x${png.h} vs frame ${a.fw}x${a.fh}`);
    assert.equal(png.w / a.fw, a.durations.length, `${id} ${a.name}: frame count`);
    const rows = png.h / a.fh;
    assert.ok(rows === 1 || rows === 8, `${id} ${a.name}: ${rows} rows`);
    // Keep only the row the game draws: 7 (facing down-left; mirrored to face right) or the single one.
    const row = rows === 8 ? 7 : 0;
    writePng(path.join(dir, key + '.png'), png.w, a.fh, png.rgba.subarray(row * a.fh * png.w * 4, (row + 1) * a.fh * png.w * 4));
    sprite[key] = [a.fw, a.fh, a.durations];
    if (key !== 'idle') continue;
    // The Pokémon's visible height and how far its middle sits from the frame centre
    // (frames are centred on where it stands).
    const side = bbox(png, 0, row * a.fh, a.fw, a.fh);
    assert.ok(side, `${id}: empty idle frame`);
    sprite.vis = side.y1 - side.y0 + 1;
    sprite.cy = (side.y0 + side.y1 + 1) / 2 - a.fh / 2;
    // UI icon: first idle frame facing the viewer, trimmed to the Pokémon and squared.
    const b = bbox(png, 0, 0, a.fw, a.fh);
    const n = Math.max(b.x1 - b.x0, b.y1 - b.y0) + 3, ox = Math.floor((n - (b.x1 - b.x0 + 1)) / 2), oy = Math.floor((n - (b.y1 - b.y0 + 1)) / 2);
    const icon = Buffer.alloc(n * n * 4);
    for (let y = b.y0; y <= b.y1; y++) png.rgba.copy(icon, ((y - b.y0 + oy) * n + ox) * 4, (y * png.w + b.x0) * 4, (y * png.w + b.x1 + 1) * 4);
    writePng(path.join(dir, 'icon.png'), n, n, icon);
  }

  const evo = EVOLVES[id];
  const from = prevo[id];
  const sp = {
    dex: x.num, name: x.name, types: x.types,
    // the game has one attack and one defence stat: the better attack, the average defence
    base: { hp: s.hp, atk: Math.max(s.atk, s.spa), def: Math.round((s.def + s.spd) / 2), spd: s.spe },
    exp: Math.round(bst * (LEGENDARY.has(x.num) ? 0.5 : evo ? 0.22 : 0.42)),
    learnset: learnset(x, from && typesOf[from].includes('water')),
    ...(evo && { evolves: { level: evo[1], into: evo[0] } }),
    habitat: [...new Set(x.types.flatMap(t => HABITAT[t]))],
    minLv: LEGENDARY.has(x.num) ? 40 : wildLevel(bst, !!evo),
    ...(LEGENDARY.has(x.num) ? { legendary: true } : bst >= 570 && { rare: true }),
    sprite,
  };
  lines.push(`  ${id}: ${JSON.stringify(sp)},`);
});

fs.writeFileSync(OUT_DATA, `// Generated by tools/import-pbranked.mjs from tools/pbranked-source/roster.json: edit the tool, not this file.
// sprite.<action>: [frameW, frameH, frame durations in 1/60 s] of a one-row strip facing down-left;
// sprite.vis: visible height and sprite.cy: offset of its middle from the frame centre (sheet pixels, idle).
window.PG = window.PG || {};

PG.SPECIES = {
${lines.join('\n')}
};
`);

// ---------------------------------------------------------------- self-check
const SPECIES = Object.fromEntries(ids.map(id => [id, true]));
for (const [from, [into]] of Object.entries(EVOLVES)) assert.ok(SPECIES[from] && SPECIES[into], `evolution ${from} -> ${into}`);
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
