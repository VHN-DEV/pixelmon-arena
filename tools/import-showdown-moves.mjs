// Nhập chiêu và bảng học chiêu theo cấp từ dữ liệu Pokémon Showdown (D:\Projects\pokemon) vào src/data/pokemon/showdown-moves.js:
//   - PG.MOVES: mọi chiêu thật (cả chiêu đời cũ đã bị bỏ) mà trận đấu thời gian thực chạy được. Chiêu game đã có
//     (game-data.js, johto.js, learnsets.js) giữ nguyên cách chỉnh tay; chỉ chiêu mới được tự xếp loại ở đây.
//   - PG.SPECIES[id].learnset: chiêu học theo cấp của đời game mới nhất có loài đó (thường là Gen 9).
//   - PG.TM_MOVES: chiêu có đĩa TM ở Gen 9; PG.SPECIES[id].tms: chiêu loài đó học được bằng đĩa TM (pokemon.js tạo vật phẩm đĩa)
//   - PG.SPECIES[id].formMoves: chiêu nhận khi đổi sang dạng đổi được đó (Rotom-Heat: Overheat)
// Hiệu ứng phụ của đòn (khựng, đổi chỉ số) lấy cho cả chiêu mới lẫn chiêu chỉnh tay (SIDE_EFFECTS trong file sinh ra).
// Chiêu trạng thái cần cơ chế game chưa có (bẫy trên sân, Substitute...) bị bỏ qua: không vào MOVES
// và không vào bảng học chiêu. Chạy từ thư mục gốc: node tools/import-showdown-moves.mjs [showdown-data-dir]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'src/data/pokemon/showdown-moves.js');
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const require = createRequire(import.meta.url);
const { Moves } = require(path.join(SHOWDOWN_DATA, 'moves.js'));
const { Learnsets } = require(path.join(SHOWDOWN_DATA, 'learnsets.js'));

// Nạp dữ liệu game như trình duyệt (chỉ cần window.PG; PG.t trả lại chữ tiếng Anh gốc)
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
for (const f of ['src/data/base/game-data.js', 'src/data/pokemon/roster.js', 'src/data/pokemon/evolution-data.js', 'src/data/regions/johto.js', 'src/data/pokemon/learnsets.js']) {
  await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
}
const { MOVES, SPECIES } = PG;

const showdownId = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const slug = (name) => name.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
// Chiêu đã có mà id không trùng id Showdown: tên đời Gen 2 (Faint Attack) và Swim (chiêu riêng của game, không có trong Showdown)
const RENAMED = { feintattack: 'faint_attack' };
const OWN_MOVES = ['swim'];

// Chỉ số Showdown -> khoá trong game (Showdown: spd là Sp. Def, spe là Speed). Độ chính xác/né tránh không có trong game.
const STAT = { atk: 'atk', def: 'def', spa: 'spAtk', spd: 'spDef', spe: 'spd' };
// Trạng thái Showdown -> trạng thái trong game (trúng độc nặng là trúng độc kèm toxic: true, mất máu tăng dần)
const STATUS = { psn: 'poison', tox: 'poison', brn: 'burn', frz: 'freeze', par: 'paralysis', slp: 'sleep' };
// Chiêu tự hồi máu: như Recover của game (30% máu, hồi chiêu lâu, ít lượt)
const SELF_HEALS = new Set(['recover', 'softboiled', 'milkdrink', 'slackoff', 'roost', 'healorder', 'shoreup', 'synthesis', 'moonlight',
  'morningsun', 'rest', 'wish', 'strengthsap', 'lifedew', 'junglehealing', 'lunarblessing']);
// Chiêu che chắn: chặn hết đòn trong chốc lát (kind 'protect' trong battle-engine.js). Các bản có thêm hiệu ứng (King's Shield...) chưa có.
const PROTECTS = new Set(['protect', 'detect']);
// Chiêu gọi thời tiết (WEATHER_RULES trong battle-engine.js); Snowscape tính như mưa đá vì pixelmon-battle chỉ có mưa đá
const WEATHERS = { raindance: 'rain', sunnyday: 'sun', sandstorm: 'sand', hail: 'hail', snowscape: 'hail' };
// Chiêu tăng chỉ số cho phe mình (trong trận 1 đấu 1 là chính người dùng)
const SELF_TARGETS = new Set(['self', 'allies', 'allySide', 'adjacentAllyOrSelf']);

// Chiêu sát thương tính theo cách khác (cân nặng, cấp, máu còn lại, đòn phản...) có basePower 0: lấy một mức trung bình
const FALLBACK_POWER = 60;
// Chiêu nhiều đòn: 2–5 đòn tính trung bình 3; chiêu đánh cố định nhiều hơn 3 đòn (Population Bomb) cũng chỉ tính 3
const MULTI_HIT_AVERAGE = 3;
// Cỡ hình tầm xa theo sức mạnh, giống các chiêu chỉnh tay (Ember 40 ≈ 9, Thunderbolt 90 ≈ 13, Hydro Pump 110 ≈ 20)
const projectileSize = (power) => Math.min(18, Math.round(6 + power / 12));
// Bán kính chiêu vùng theo sức mạnh, giống Powder Snow 40 ≈ 110, Surf 85 ≈ 145, Earthquake 90 ≈ 150
const areaRadius = (power) => Math.min(160, Math.round(100 + power / 2));
const ratio = ([numerator, denominator]) => +(numerator / denominator).toFixed(2);

function boostsOf(boosts) {
  const out = {};
  for (const [stat, stages] of Object.entries(boosts || {})) if (STAT[stat]) out[STAT[stat]] = stages;
  return Object.keys(out).length ? out : null;
}

// Trạng thái chiêu gây ra: chiêu trạng thái thì chắc chắn, chiêu đánh thì theo tỉ lệ hiệu ứng phụ (lấy hiệu ứng trạng thái đầu tiên)
function statusOf(m) {
  if (m.category === 'Status') {
    if (m.status) return { kind: STATUS[m.status], chance: 1, ...(m.status === 'tox' && { toxic: true }) };
    return m.volatileStatus === 'confusion' ? { kind: 'confusion', chance: 1 } : null;
  }
  for (const s of m.secondaries || (m.secondary ? [m.secondary] : [])) {
    const kind = s.status ? STATUS[s.status] : s.volatileStatus === 'confusion' ? 'confusion' : null;
    if (kind) return { kind, chance: (s.chance || 100) / 100, ...(s.status === 'tox' && { toxic: true }) };
  }
  return null;
}

// Hiệu ứng phụ khi đòn trúng: làm khựng (flinch), đổi chỉ số đối thủ (foeStats: Psychic giảm Sp. Def 10%), đổi chỉ số mình
// (selfStats: chắc chắn như Close Combat tự giảm Def / Sp. Def, hoặc theo tỉ lệ như Charge Beam). Độ chính xác / né tránh không có nên bỏ.
function sideEffectsOf(m) {
  const out = {};
  for (const s of m.secondaries || (m.secondary ? [m.secondary] : [])) {
    const chance = (s.chance || 100) / 100;
    if (s.volatileStatus === 'flinch') out.flinch = chance;
    const foe = boostsOf(s.boosts), self = boostsOf(s.self && s.self.boosts);
    if (foe) out.foeStats = { chance, boosts: foe };
    if (self) out.selfStats = { chance, boosts: self };
  }
  const self = boostsOf((m.self && m.self.boosts) || (m.selfBoost && m.selfBoost.boosts));
  if (self) out.selfStats = { chance: 1, boosts: self };
  return out;
}

// Chiêu trạng thái: hồi máu, gây trạng thái (bắn ra, né được), tăng chỉ số mình, giảm chỉ số đối thủ. null: game chưa có cơ chế
function statusMove(id, m) {
  if (SELF_HEALS.has(id)) return { kind: 'heal', amount: 0.3, recharge: 2, pp: 5 };
  if (PROTECTS.has(id)) return { kind: 'protect' };
  if (WEATHERS[id]) return { kind: 'weather', weather: WEATHERS[id] };
  const status = statusOf(m);
  if (status) return { kind: 'projectile', speed: 420, size: 10, status, ...(m.flags.powder && { powder: true }) };
  const boosts = boostsOf(m.boosts);
  if (!boosts) return null;
  if (SELF_TARGETS.has(m.target)) return { kind: 'buff', boosts };
  // chiêu chỉ nhắm đồng đội (Coaching) hay tăng chỉ số đối thủ (Decorate) không có nghĩa trong trận 1 đấu 1
  if (m.target === 'adjacentAlly' || Object.values(boosts).some(stages => stages > 0)) return null;
  return { kind: 'debuff', boosts };
}

// Chiêu sát thương xếp vào các kiểu đánh của game:
//   hai lượt (Fly, Dig, Solar Blade) và đòn đến sau (Future Sight) -> strike: giáng xuống chỗ đối thủ sau một lúc, né được
//   trúng mọi đối thủ quanh mình (Earthquake, Heat Wave) -> area
//   chạm người -> dash nếu là đòn ưu tiên, đòn có phản lực hay đòn rất mạnh; còn lại melee
//   hệ Siêu Linh không phải dạng đạn/sóng (Psychic, Extrasensory) -> strike như Psychic của game
//   còn lại -> projectile; chiêu nhiều đòn bắn nhiều viên
function attackMove(m) {
  const hits = Array.isArray(m.multihit) ? MULTI_HIT_AVERAGE : Math.min(m.multihit || 1, MULTI_HIT_AVERAGE);
  const power = (m.basePower || FALLBACK_POWER) * hits;
  let shape;
  if (m.flags.charge || m.flags.futuremove) shape = { kind: 'strike', radius: 75, delay: m.flags.futuremove ? 1.4 : 1 };
  else if (m.target === 'allAdjacent' || m.target === 'allAdjacentFoes') shape = { kind: 'area', radius: areaRadius(power) };
  else if (m.flags.contact) shape = m.priority > 0 || m.recoil || power >= 100 ? { kind: 'dash', dashSpeed: m.priority > 0 ? 1000 : 800 } : { kind: 'melee' };
  else if (m.type === 'Psychic' && !m.flags.bullet && !m.flags.pulse) shape = { kind: 'strike', radius: 80, delay: 0.7 };
  else shape = { kind: 'projectile', speed: m.priority > 0 ? 650 : 480, size: projectileSize(power), ...(hits > 1 && { count: hits, spread: 0.12 }) };
  // phải nghỉ lâu: chiêu cần nạp lại như Hyper Beam; chiêu rất mạnh hay chiêu vùng mạnh, trừ khi đã có cái giá riêng là tự giảm chỉ số
  const effects = sideEffectsOf(m);
  const paysWithStats = effects.selfStats && effects.selfStats.chance === 1 && Object.values(effects.selfStats.boosts).some(stages => stages < 0);
  const recharge = m.flags.recharge ? 1.6 : !paysWithStats && (power >= 110 || (shape.kind === 'area' && power >= 85)) ? 1.4 : null;
  const status = statusOf(m);
  return {
    power, ...shape,
    ...(m.category === 'Special' && { special: true }),
    ...(recharge && { recharge }),
    ...(m.drain && { drain: ratio(m.drain) }),
    // tự nổ (Explosion): người dùng mất máu bằng sát thương gây ra thay vì ngất luôn
    ...((m.recoil || m.selfdestruct) && { recoil: m.recoil ? ratio(m.recoil) : 1 }),
    ...(status && { status }),
    ...effects,
    // tỉ lệ chí mạng nhân lên; chiêu luôn chí mạng (Frost Breath) nhân đủ để chắc chắn
    ...((m.willCrit || m.critRatio > 1) && { critRatio: m.willCrit ? 20 : m.critRatio }),
  };
}

// ---------------------------------------------------------------- chiêu
const ourId = {};   // id Showdown -> id trong game
for (const id of Object.keys(MOVES)) {
  if (OWN_MOVES.includes(id)) continue;
  const sid = Object.keys(RENAMED).find(key => RENAMED[key] === id) || showdownId(id);
  assert.ok(Moves[sid], `${id}: not a Showdown move`);
  ourId[sid] = id;
}

const added = {}, skipped = [];
for (const [sid, m] of Object.entries(Moves)) {
  // chỉ chiêu thật của các game chính: bỏ chiêu Z/Max/G-Max, chiêu của Let's Go, CAP và chiêu chưa ra
  if (m.num <= 0 || m.isZ || m.isMax || (m.isNonstandard && m.isNonstandard !== 'Past' && m.isNonstandard !== 'Unobtainable')) continue;
  if (ourId[sid]) continue;
  const shape = m.category === 'Status' ? statusMove(sid, m) : attackMove(m);
  if (!shape) { skipped.push(m.name); continue; }
  const id = slug(m.name);
  assert.ok(!MOVES[id] && !added[id], `${m.name}: id ${id} already taken`);
  added[id] = { name: m.name, type: m.type.toLowerCase(), ...(shape.power === undefined && { power: 0 }), ...shape };
  ourId[sid] = id;
}
for (const move of Object.values(added)) assert.ok(PG.TYPES[move.type], `${move.name}: unknown type ${move.type}`);

// chiêu chỉnh tay (game-data.js, johto.js, learnsets.js) giữ sức mạnh và kiểu đánh, chỉ thêm hiệu ứng phụ của bản gốc
const sideEffects = {};
for (const [sid, id] of Object.entries(ourId)) {
  if (added[id] || Moves[sid].category === 'Status') continue;
  const effects = sideEffectsOf(Moves[sid]);
  if (Object.keys(effects).length) sideEffects[id] = effects;
}

// ---------------------------------------------------------------- bảng học chiêu
const prevo = {};
for (const [id, rules] of Object.entries(PG.EVOLUTIONS)) for (const rule of rules) prevo[rule.into] = id;
const isAttack = (id) => (MOVES[id] || added[id]).power > 0;
const SWIM_LEVEL = 10;   // Swim còn chở người chơi qua nước (world.js): loài hệ Nước học ở cấp 10, trừ khi dạng trước đã học
// Loài chỉ học theo cấp chiêu game chưa chạy được: Abra chỉ có Teleport, cho nó Confusion (Kadabra học lúc tiến hoá) để có chiêu đánh;
// Ditto chỉ có Transform, Smeargle chỉ có Sketch: tạm một đòn Thường yếu cho tới khi game có hai chiêu đó
const LEVEL_UP_FALLBACK = { abra: 'confusion', ditto: 'pound', smeargle: 'tackle' };

// dạng chọn lúc sinh ra mà Showdown không có bảng chiêu riêng (Pumpkaboo nhỏ, Maushold bốn con) học như loài gốc (roster.js formOf)
const learnsetEntryOf = (id) => Learnsets[showdownId(id)]?.learnset ? Learnsets[showdownId(id)] : Learnsets[showdownId(SPECIES[id].formOf || id)];
const hasLevelUpMoves = (learnset) => Object.values(learnset).some(sources => sources.some(src => /^\dL\d+$/.test(src)));
// Dạng đổi được (roster.js changeForms của loài gốc) học cả chiêu của loài gốc như Showdown cho phép (Kyurem-Black biết mọi chiêu của Kyurem);
// bảng riêng chỉ ghi chiêu nhận lúc đổi dạng ("9R": Overheat của Rotom-Heat) thì là formMoves, không phải bảng chiêu theo cấp
const isChangeForm = (id) => Boolean(SPECIES[id].formOf && SPECIES[SPECIES[id].formOf].changeForms?.includes(id));
const ownLearnset = (id) => Learnsets[showdownId(id)]?.learnset || {};
function learnsetsOf(id) {
  if (!isChangeForm(id)) return [learnsetEntryOf(id).learnset];
  const own = ownLearnset(id), base = learnsetEntryOf(SPECIES[id].formOf).learnset;
  return hasLevelUpMoves(own) ? [own, base] : [base];
}
const formMoves = {};
for (const id of Object.keys(SPECIES)) {
  const moves = Object.entries(ownLearnset(id)).filter(([sid, sources]) => ourId[sid] && sources.some(src => /^\dR$/.test(src))).map(([sid]) => ourId[sid]);
  if (isChangeForm(id) && moves.length) formMoves[id] = moves;
}
// Chiêu học theo cấp của một bảng Showdown: đời game mới nhất có bảng chiêu theo cấp ("9L36": Gen 9, cấp 36; cấp 0 là chiêu học lúc tiến hoá)
function addLevelUpMoves(learnset, levelOf) {
  let gen = 0;
  for (const sources of Object.values(learnset)) for (const src of sources) if (/^\dL\d+$/.test(src)) gen = Math.max(gen, +src[0]);
  for (const [sid, sources] of Object.entries(learnset)) {
    if (!ourId[sid]) continue;
    for (const src of sources) {
      if (!src.startsWith(gen + 'L')) continue;
      const level = +src.slice(2);   // 0: học lúc tiến hoá (Pokemon.evolve chỉ dạy chiêu này và chiêu đúng cấp)
      levelOf.set(ourId[sid], Math.min(level, levelOf.get(ourId[sid]) ?? Infinity));
    }
  }
}
const learnsets = {};
for (const [id, s] of Object.entries(SPECIES)) {
  const entry = learnsetEntryOf(id);
  assert.ok(entry && entry.learnset, `${id}: no Showdown learnset`);
  const levelOf = new Map();
  for (const learnset of learnsetsOf(id)) addLevelUpMoves(learnset, levelOf);
  // chiêu nhận lúc đổi sang dạng này học lại được từ cấp 1 (màn Moves), để Rotom-Heat quên Overheat vẫn nhớ lại được
  for (const move of formMoves[id] || []) levelOf.set(move, 1);
  const list = [...levelOf].map(([move, level]) => [level, move]);
  if (s.types.includes('water') && !(prevo[id] && SPECIES[prevo[id]].types.includes('water'))) list.push([SWIM_LEVEL, 'swim']);
  if (!list.length && LEVEL_UP_FALLBACK[id]) list.push([1, LEVEL_UP_FALLBACK[id]]);
  list.sort((a, b) => a[0] - b[0]);
  assert.ok(list.length, `${id}: no usable level-up moves`);
  // Pokémon mới gặp ở cấp thấp phải có chiêu: chiêu đầu tiên học từ cấp 1, và có chiêu gây sát thương từ cấp 1 (trừ loài như Magikarp chỉ có Splash)
  list[0][0] = Math.min(list[0][0], 1);
  const firstAttack = list.find(([, move]) => isAttack(move) && move !== 'swim');
  if (firstAttack && !list.some(([level, move]) => level <= 1 && isAttack(move))) firstAttack[0] = 1;
  learnsets[id] = list.sort((a, b) => a[0] - b[0]);
}

// ---------------------------------------------------------------- đĩa TM
// chiêu có đĩa TM ở Gen 9 ("9M") mà game chạy được; loài dùng được đĩa nếu học được chiêu đó bằng TM ở bất kỳ đời nào ("8M", "7M"...)
const tmSet = new Set();
for (const { learnset } of Object.values(Learnsets)) {
  for (const [sid, sources] of Object.entries(learnset || {})) if (ourId[sid] && sources.includes('9M')) tmSet.add(ourId[sid]);
}
const tmMoves = [...tmSet].sort();
const tmIndex = new Map(tmMoves.map((move, i) => [move, i]));
const tms = {};
for (const id of Object.keys(SPECIES)) {
  const list = learnsetsOf(id).flatMap(learnset => Object.entries(learnset))
    .filter(([sid, sources]) => tmIndex.has(ourId[sid]) && sources.some(src => /^\dM$/.test(src)))
    .map(([sid]) => tmIndex.get(ourId[sid]));
  tms[id] = [...new Set(list)].sort((a, b) => a - b);
}

// ---------------------------------------------------------------- ghi file
const lines = [
  '// Generated by tools/import-showdown-moves.mjs from the Pokémon Showdown data: edit the tool, not this file.',
  '// Chiêu mới tự xếp loại theo dữ liệu Showdown (kiểu chiêu xem game-data.js); bảng học chiêu theo cấp thay cho bảng trong roster.js.',
  '(function () {',
  '  Object.assign(PG.MOVES, {',
  ...Object.entries(added).map(([id, m]) => `    ${id}: ${JSON.stringify(m)},`),
  '  });',
  '  // hiệu ứng phụ (khựng, đổi chỉ số) cho chiêu chỉnh tay',
  '  const SIDE_EFFECTS = {',
  ...Object.entries(sideEffects).map(([id, effects]) => `    ${id}: ${JSON.stringify(effects)},`),
  '  };',
  '  for (const [id, effects] of Object.entries(SIDE_EFFECTS)) Object.assign(PG.MOVES[id], effects);',
  '  const LEARNSETS = {',
  ...Object.entries(learnsets).map(([id, list]) => `    ${id}: ${JSON.stringify(list)},`),
  '  };',
  '  for (const [id, learnset] of Object.entries(LEARNSETS)) PG.SPECIES[id].learnset = learnset;',
  `  PG.TM_MOVES = ${JSON.stringify(tmMoves)};`,
  '  // số thứ tự trong PG.TM_MOVES cho gọn file',
  '  const TMS = {',
  ...Object.entries(tms).map(([id, list]) => `    ${id}: ${JSON.stringify(list)},`),
  '  };',
  '  for (const [id, list] of Object.entries(TMS)) PG.SPECIES[id].tms = list.map(i => PG.TM_MOVES[i]);',
  '  // chiêu Pokémon nhận khi đổi sang dạng này, thay chỗ chiêu của dạng cũ (Rotom-Heat: Overheat; features/pokemon/pokemon.js changeForm)',
  `  const FORM_MOVES = ${JSON.stringify(formMoves)};`,
  '  for (const [id, moves] of Object.entries(FORM_MOVES)) PG.SPECIES[id].formMoves = moves;',
  '})();',
  '',
];
fs.writeFileSync(OUT, lines.join('\n'));
console.log(`${Object.keys(added).length} new moves (${Object.keys(MOVES).length} kept as tuned), ${skipped.length} skipped: ${skipped.join(', ')}`);
console.log(`learnsets for ${Object.keys(learnsets).length} species, ${tmMoves.length} TMs`);
