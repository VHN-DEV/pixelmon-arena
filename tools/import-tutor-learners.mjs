// Ghi src/data/pokemon/tutor-learners.js: với mỗi chiêu người dạy chiêu dạy (src/data/pokemon/move-tutors.js), các loài pixelmon học
// được chiêu đó từ người dạy chiêu theo Showdown, như game gốc: bảng chiêu Showdown của loài, của loài gốc (dạng), hay của loài
// tiến hoá trước nó có nguồn "T" (người dạy chiêu, đời nào cũng được). Chạy lại khi đổi danh sách chiêu của người dạy:
//   node tools/import-tutor-learners.mjs [showdown-data-dir]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUTPUT_FILE = path.join(ROOT, 'src/data/pokemon/tutor-learners.js');
const SHOWDOWN_DATA = process.argv[2] || 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';
const TUTOR_SOURCE = /^\d+T$/;

const { Learnsets } = createRequire(import.meta.url)(path.join(SHOWDOWN_DATA, 'learnsets.js'));
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
for (const file of ['base/game-data.js', 'pokemon/roster.js', 'regions/johto.js', 'pokemon/learnsets.js', 'pokemon/showdown-moves.js', 'pokemon/move-tutors.js']) {
  await import(pathToFileURL(path.join(ROOT, 'src/data', file)).href);
}
const { SPECIES, MOVES, MOVE_TUTORS } = globalThis.PG;

const showdownId = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const prevoOf = {};
for (const [id, species] of Object.entries(SPECIES)) for (const rule of species.evolutions || []) prevoOf[rule.into] ||= id;
// loài, loài gốc của dạng và các loài tiến hoá trước
function familyOf(id) {
  const ids = [];
  for (let current = id; current && !ids.includes(current); current = prevoOf[current]) ids.push(current, ...(SPECIES[current].formOf ? [SPECIES[current].formOf] : []));
  return ids;
}
const tutorMovesOf = (id) => {
  const moves = new Set();
  for (const member of familyOf(id)) {
    for (const [move, sources] of Object.entries(Learnsets[showdownId(member)]?.learnset || {})) if (sources.some((source) => TUTOR_SOURCE.test(source))) moves.add(move);
  }
  return moves;
};

const taught = [...new Set(Object.values(MOVE_TUTORS).flatMap((table) => table.towns.flat()))].sort();
const learners = Object.fromEntries(taught.map((id) => [id, []]));
for (const id of Object.keys(SPECIES).sort()) {
  const moves = tutorMovesOf(id);
  for (const move of taught) if (moves.has(showdownId(MOVES[move].name))) learners[move].push(id);
}
const header = [
  '// Sinh bởi tools/import-tutor-learners.mjs, đừng sửa tay.',
  '// Chiêu người dạy chiêu dạy -> các loài học được nó từ người dạy chiêu (Showdown, nguồn "T", tính cả loài gốc và loài tiến hoá trước).',
].join('\n');
const lines = taught.map((move) => ` ${JSON.stringify(move)}: ${JSON.stringify(learners[move])}`);
fs.writeFileSync(OUTPUT_FILE, `${header}\nPG.TUTOR_LEARNERS = {\n${lines.join(',\n')}\n};\n`);
console.log(taught.map((move) => `${move} ${learners[move].length}`).join(', '));
