// Ghi src/data/pokemon/pixelmon-battle-moves.js: số liệu và mô tả chiêu của engine cho từng chiêu pixelmon có trong engine
// (tools/pixelmon-battle/move-info.mjs). Công cụ đồng bộ gọi writeMoveInfoFile sau mỗi lần đồng bộ; chạy riêng thì đọc engine đã
// chép ở public/pb và dữ liệu Adventure của đúng bản đã đồng bộ (synced-files.json):
//   node tools/write-pb-move-info.mjs [--source <thư mục pixelmon-battle>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildMoveInfo } from './pixelmon-battle/move-info.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUTPUT_FILE = path.join(ROOT, 'src/data/pokemon/pixelmon-battle-moves.js');

/**
 * @param {object} engine  engine đã nạp (INFO, moveObj, rankedCooldown)
 * @param {Record<string, { pool?: object[] }>} adventureSpecies  adventure/species.json của bản đã đồng bộ
 * @param {Record<string, string>} moveKeys  PIXELMON_BATTLE_KEYS.moves
 * @returns {number} số chiêu đã ghi
 */
export function writeMoveInfoFile(engine, adventureSpecies, moveKeys) {
  const poolMoves = [...Object.values(engine.INFO), ...Object.values(adventureSpecies)].flatMap((species) => species.pool || []);
  const info = buildMoveInfo(moveKeys, poolMoves, (id) => engine.moveObj(id), (move) => engine.rankedCooldown(move));
  const sorted = Object.fromEntries(Object.entries(info).sort(([first], [second]) => first.localeCompare(second)));
  const header = [
    '// Sinh bởi tools/write-pb-move-info.mjs (công cụ đồng bộ gọi), đừng sửa tay.',
    '// Chiêu pixelmon -> số liệu engine đánh thật: hệ, loại, sức mạnh, hồi chiêu (cd: số khung, 60 một giây), tầm đánh, mô tả',
    '// (tiếng Anh; bản tiếng Việt ở src/i18n/move-desc-vi.js).',
  ].join('\n');
  // (một chiêu một dòng: gọn, mà lần đồng bộ sau vẫn thấy rõ chiêu nào đổi)
  const lines = Object.entries(sorted).map(([id, move]) => ` ${JSON.stringify(id)}: ${JSON.stringify(move)}`);
  fs.writeFileSync(OUTPUT_FILE, `${header}\nPG.PIXELMON_BATTLE_MOVES = {\n${lines.join(',\n')}\n};\n`);
  return Object.keys(sorted).length;
}

async function main() {
  const sourceIndex = process.argv.indexOf('--source');
  const source = sourceIndex > 0 ? process.argv[sourceIndex + 1] : process.env.PIXELMON_BATTLE_DIR || 'D:/Projects/pixelmon-battle';
  const { openSourceRepo } = await import('./pixelmon-battle/source-repo.mjs');
  const { installHeadlessEnvironment } = await import('./pixelmon-battle/headless-env.mjs');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/pixelmon-battle/synced-files.json'), 'utf8'));
  const repo = openSourceRepo(source, manifest.source.commit);
  installHeadlessEnvironment((sourcePath) => repo.readServedFile(sourcePath));
  const engine = await import(pathToFileURL(path.join(ROOT, 'public/pb/engine.bundle.js')).href);
  globalThis.window = globalThis;
  globalThis.PG = globalThis.PG || { t: (text) => text };
  await import(pathToFileURL(path.join(ROOT, 'src/data/pokemon/pixelmon-battle-keys.js')).href);
  const adventureSpecies = JSON.parse(repo.readServedFile('adventure/species.json'));
  const count = writeMoveInfoFile(engine, adventureSpecies, globalThis.PG.PIXELMON_BATTLE_KEYS.moves);
  console.log(`${count} chiêu -> ${path.relative(ROOT, OUTPUT_FILE)}`);
  // (engine để lại vòng lặp hẹn giờ trong môi trường giả)
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
