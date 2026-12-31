// Đồng bộ trận đấu của pixelmon-battle sang pixelmon (thư mục public/pb/), theo bản đã commit (HEAD) của kho đó:
//   - engine.bundle.js: engine dựng bằng engine/build.js của họ, cộng bản vá riêng của pixelmon (tools/pixelmon-battle-patches/);
//   - các mô-đun cơ chế trận (thời tiết, sàn đấu, Tera, đổi dạng...) và mô-đun dùng chung mà chúng cần;
//   - dữ liệu (roster.json, adventure/species.json...) và ảnh: ảnh trận của từng loài và ảnh chân dung được gộp thành tấm lớn
//     (pb/packs.json) cho bản web vừa giới hạn 20.000 tệp; hiệu ứng, trainer, sân đấu chép nguyên;
//   - bảng kiểu (CSS) của màn trận, đổi để dùng trong shadow root của pixelmon, cùng font nó dùng.
// Mọi đường dẫn trong mã của họ được đổi sang pb/ (tools/pixelmon-battle/path-rewrite.mjs).
// Ghi thêm:
//   - src/data/pokemon/pixelmon-battle-keys.js: loài và chiêu của pixelmon -> mã của engine (chiêu không có thì bị khoá);
//   - src/data/pokemon/pixelmon-battle-moves.js: số liệu và mô tả chiêu của engine cho màn chiêu (tools/write-pb-move-info.mjs);
//   - tools/pixelmon-battle/synced-files.json: tệp nào thuộc loài nào trên web, để bản build web bỏ ảnh loài không có trên web;
//   - pb/shiny-palettes.json: bảng đổi màu shiny của từng loài (tools/pixelmon-battle/shiny-palette.mjs), thay cho 509 MB ảnh shiny;
//   - âm thanh: nhạc trận, nhạc Adventure chép nguyên; 5.836 tiếng hiệu ứng gộp thành vài tệp (pb/audio/sfx-packs.json,
//     tools/pixelmon-battle/sound-pack.mjs).
// Chạy: node tools/sync-pixelmon-battle.mjs [--source <thư mục pixelmon-battle>] [--commit <bản>] [--only id1,id2]
//   (mặc định nguồn là biến PIXELMON_BATTLE_DIR hay D:/Projects/pixelmon-battle, bản HEAD của nó; --commit đồng bộ lại một bản cũ hơn,
//   như bản ghi trong synced-files.json; --only chỉ lấy vài loài khi thử)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openSourceRepo } from './pixelmon-battle/source-repo.mjs';
import { createPathRewriter, OUTPUT_PREFIX } from './pixelmon-battle/path-rewrite.mjs';
import { packImages } from './pixelmon-battle/folder-pack.mjs';
import { installHeadlessEnvironment, toSourcePath } from './pixelmon-battle/headless-env.mjs';
import { matchSpecies, chooseMoveIds, SPECIES_KEY_FIXES } from './pixelmon-battle/key-map.mjs';
import { scopeForShadowRoot } from './pixelmon-battle/css-scope.mjs';
import { derivePalette } from './pixelmon-battle/shiny-palette.mjs';
import { packSounds } from './pixelmon-battle/sound-pack.mjs';
import { writeMoveInfoFile } from './write-pb-move-info.mjs';
import sharp from 'sharp';
import PIXELMON_PATCHES from './pixelmon-battle-patches/index.mjs';
import { mergeEngineInfo, buildFormFamilies, buildPmdMegas, listBattleFormKeys, buildFormsTable } from '../src/features/battle/pb/pb-form-families.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUTPUT_DIR = path.join(ROOT, 'public', OUTPUT_PREFIX);
const KEYS_FILE = path.join(ROOT, 'src/data/pokemon/pixelmon-battle-keys.js');
const MANIFEST_FILE = path.join(ROOT, 'tools/pixelmon-battle/synced-files.json');
const WEB_ROSTER_FILE = path.join(ROOT, 'src/data/pokemon/web-roster.json');
const DEFAULT_SOURCE = process.env.PIXELMON_BATTLE_DIR || 'D:/Projects/pixelmon-battle';

// Mô-đun trận mà màn trận của pixelmon dùng (như src/offline/js/main.js của họ); mô-đun chúng import được lấy theo
const MODULE_ENTRIES = [
  'shared/roster.js', 'shared/helditems.js', 'shared/itemicons.js', 'shared/abilities.js', 'shared/audio.js', 'shared/balance.js',
  'offline/js/hyperspace-hole.js', 'offline/js/weather.js', 'offline/js/day-night.js', 'offline/js/commander.js', 'offline/js/tera.js',
  'offline/js/color-change.js', 'offline/js/shields-down.js', 'offline/js/hover.js', 'offline/js/field.js', 'offline/js/field-fit.js',
  'offline/js/map-data.js', 'offline/js/defense.js', 'offline/js/hunger-switch.js', 'offline/js/gulp-missile.js', 'offline/js/dancer.js',
  'offline/js/drive.js', 'offline/js/cut-ins.js', 'offline/js/flower-gift.js', 'offline/js/form-moves.js', 'offline/js/distortion-world.js',
  'offline/js/origin-moves.js', 'offline/js/signature-moves.js', 'adventure/catch.js',
];
// 3D không mang sang pixelmon
const SKIPPED_MODULE_PREFIXES = ['view3d/'];
const ENGINE_FILE = 'engine.bundle.js';
// Dữ liệu engine và các mô-đun đọc
const DATA_FILES = [
  'roster.json', 'trainers.json', 'legends.json', 'bosses.json', 'roster-history.json', 'shiny.json',
  'adventure/species.json', 'adventure/anims.json', 'assets/sprites/anims.json', 'audio/manifest.json',
];
// Thư mục chép nguyên (ít tệp): hiệu ứng chiêu tải lúc tung chiêu nên không dò trước được
const WHOLE_FOLDERS = ['assets/fx', 'assets/trainers', 'assets/npcs', 'assets/arena', 'assets/fonts', 'audio/music', 'adventure/audio'];
// Tiếng hiệu ứng: gộp theo thứ tự tên thành tệp chừng này byte (trận lấy từng tiếng bằng Range; máy chủ không hỗ trợ thì tải cả tệp)
const SFX_FOLDER = 'audio/sfx';
const SFX_PAGE_BYTES = 2 * 1024 * 1024;
// Bảng kiểu của trang đấu bot của pixelmon-battle (src/index.html), đúng thứ tự trang đó nạp: màn trận của pixelmon dùng nguyên
// giao diện đó, trong một shadow root (tools/pixelmon-battle/css-scope.mjs); @font-face gom vào một tệp cho tài liệu chính
const STYLESHEETS = ['styles/style.css', 'styles/looks/broadcast.css', 'styles/phone.css', 'offline/css/main.css'];
const FONT_FACES_FILE = 'styles/fonts.css';
const CSS_ROOT_URL = /url\((["']?)\/([^"')]+)\1\)/g;
// Thư mục mà đường dẫn tương đối ("assets/…") trong mã của họ trỏ tới
const RELATIVE_ASSET_DIRS = ['adventure', 'api', 'assets', 'audio', 'baked2', 'branding', 'bundles', 'faces', 'fonts', 'models3d', 'sprites', 'vendor', 'view3d'];
// Ảnh trận của một loài: mỗi thư mục con của assets/sprites hay baked2 (trừ shiny, chỉ vào APK) gộp thành một bộ tấm
const SPECIES_FOLDER = /^(assets\/sprites|baked2)\/(?!shiny\/)[^/]+$/;
// Ảnh chân dung: một thư mục rất nhiều tệp nhỏ, gộp theo thứ tự tên để ảnh một loài nằm chung một tấm
const PORTRAIT_FOLDER = 'assets/portraits';
const PORTRAIT_PAGE_SIZE = 1024;
const PACK_CONCURRENCY = 6;
const MODULE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])\/([^"'\n]+)\1/g;

function parseArgs(argv) {
  const options = { source: DEFAULT_SOURCE, commit: 'HEAD', only: null };
  for (let index = 0; index < argv.length; index++) {
    if (argv[index] === '--source') options.source = argv[++index];
    else if (argv[index] === '--commit') options.commit = argv[++index];
    else if (argv[index] === '--only') options.only = new Set(argv[++index].split(','));
    else throw new Error(`Không hiểu tham số ${argv[index]}`);
  }
  return options;
}

function writeOutput(servedPath, content) {
  const file = path.join(OUTPUT_DIR, servedPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function applyPixelmonPatches(code) {
  for (const patch of PIXELMON_PATCHES) {
    patch.edits.forEach(({ find, replace }, index) => {
      const at = code.indexOf(find);
      const problem = at === -1 ? 'không thấy' : code.indexOf(find, at + 1) !== -1 ? 'thấy nhiều hơn một chỗ' : null;
      if (problem) throw new Error(`Bản vá pixelmon ${patch.name}, sửa ${index + 1}/${patch.edits.length}: ${problem} đoạn cần sửa`);
      code = code.slice(0, at) + replace + code.slice(at + find.length);
    });
  }
  const preludes = PIXELMON_PATCHES.flatMap((patch) => (patch.prelude || []).map((file) => fs.readFileSync(file, 'utf8')));
  return `${preludes.join('\n')}\n${code}`;
}

// Engine của HEAD + bản vá pixelmon, đường dẫn đã sang pb/ (prelude của pixelmon viết sẵn đường dẫn pb/ nên thêm sau khi đổi)
function syncEngine(repo, rewriter) {
  const engine = repo.buildEngineAtHead();
  const patched = applyPixelmonPatches(rewriter.rewriteAssetPaths(engine));
  writeOutput(ENGINE_FILE, patched);
  return { bytes: Buffer.byteLength(patched), rewrites: rewriter.countRewrites(engine) };
}

// Các mô-đun trận và mọi mô-đun chúng import (tĩnh hay import() với đường dẫn cố định), trừ engine và 3D
function syncModules(repo, rewriter) {
  const pending = [...MODULE_ENTRIES];
  const done = new Set();
  while (pending.length) {
    const servedPath = pending.pop();
    if (done.has(servedPath)) continue;
    done.add(servedPath);
    const source = repo.readServedFile(servedPath);
    if (!source) throw new Error(`pixelmon-battle (HEAD) không có mô-đun ${servedPath}`);
    const code = source.toString('utf8');
    for (const [, , target] of code.matchAll(MODULE_IMPORT)) {
      const skipped = target === ENGINE_FILE || SKIPPED_MODULE_PREFIXES.some((prefix) => target.startsWith(prefix));
      if (!skipped) pending.push(target);
    }
    writeOutput(servedPath, rewriter.rewriteModule(code, servedPath));
  }
  return [...done].sort();
}

function syncDataFiles(repo) {
  for (const servedPath of DATA_FILES) {
    const bytes = repo.readServedFile(servedPath);
    if (!bytes) throw new Error(`pixelmon-battle (HEAD) không có ${servedPath}`);
    // ảnh shiny riêng (509 MB) không chép: engine coi như không có, pb-shiny.js tô màu shiny từ ảnh thường theo shiny-palettes.json
    const content = servedPath === 'shiny.json' ? JSON.stringify({ ...JSON.parse(bytes), dex: {} }) : bytes;
    writeOutput(servedPath, content);
  }
}

// url(/x) trong CSS -> đường dẫn tương đối với chính tệp CSS, để trò chơi chạy được dưới thư mục con (GitHub Pages, APK)
function relativizeCssUrls(css, servedPath, referenced) {
  return css.replace(CSS_ROOT_URL, (match, quote, target) => {
    referenced.add(target);
    return `url(${quote}${path.posix.relative(path.posix.dirname(servedPath), target)}${quote})`;
  });
}

// Bảng kiểu đã đổi cho shadow root, tệp @font-face, và font / ảnh chúng trỏ tới (chưa chép thì chép)
function syncStylesheets(repo) {
  const referenced = new Set();
  let fontFaces = '';
  for (const servedPath of STYLESHEETS) {
    const source = repo.readServedFile(servedPath);
    if (!source) throw new Error(`pixelmon-battle (HEAD) không có ${servedPath}`);
    const scoped = scopeForShadowRoot(source.toString('utf8'));
    writeOutput(servedPath, relativizeCssUrls(scoped.css, servedPath, referenced));
    fontFaces += relativizeCssUrls(scoped.fontFaces, FONT_FACES_FILE, referenced);
  }
  writeOutput(FONT_FACES_FILE, fontFaces);
  for (const target of referenced) {
    if (fs.existsSync(path.join(OUTPUT_DIR, target))) continue;
    const bytes = repo.readServedFile(target);
    if (bytes) writeOutput(target, bytes);
  }
}

function syncWholeFolders(repo) {
  let count = 0;
  for (const folder of WHOLE_FOLDERS) {
    for (const repoPath of repo.listRepoFiles(`public/${folder}`)) {
      writeOutput(repoPath.slice('public/'.length), repo.readRepoFile(repoPath));
      count++;
    }
  }
  return count;
}

function syncSoundEffects(repo) {
  const sounds = repo.listRepoFiles(`public/${SFX_FOLDER}`).filter((file) => file.endsWith('.mp3')).sort()
    .map((repoPath) => ({ name: path.posix.basename(repoPath, '.mp3'), bytes: repo.readRepoFile(repoPath) }));
  const { pages, index } = packSounds(sounds, SFX_PAGE_BYTES);
  pages.forEach((page, number) => writeOutput(`${SFX_FOLDER}.pack.${number}.bin`, page));
  writeOutput(`${SFX_FOLDER}-packs.json`, JSON.stringify(index));
  return pages.length;
}

// Dữ liệu loài, chiêu của pixelmon (gắn vào PG như trong trình duyệt; PG.t chỉ cần trả chữ gốc)
async function loadPixelmonData() {
  globalThis.window = globalThis;
  globalThis.PG = globalThis.PG || { t: (text) => text };
  const files = ['base/game-data.js', 'regions/johto.js', 'pokemon/roster.js', 'pokemon/mega-forms.js', 'pokemon/learnsets.js', 'pokemon/showdown-moves.js'];
  for (const file of files) await import(pathToFileURL(path.join(ROOT, 'src/data', file)).href);
  return { species: globalThis.PG.SPECIES, moves: globalThis.PG.MOVES };
}

// Một đội một con để engine tải ảnh của loài đó
function makeLoadTeam(key) {
  return { name: 'pixelmon', trainer: 'red', mons: [key], moves: [[]], monBoons: [['ownmoves']], gimmick: null, bot: true, level: 3 };
}

// Hỏi engine (chạy trong Node) mỗi loài cần những tệp nào: loài trên web trước, để tệp dùng chung thuộc về web.
// Dạng chỉ có trong trận (đổi dạng, Mega PMD, lõi Minior, huyền thoại vòng của Hoopa...) tính là tệp của loài đó
async function discoverSpeciesFiles(engine, speciesKeys, webSpecies, requests, formKeysOf) {
  const filesBySpecies = new Map();
  const ordered = Object.entries(speciesKeys).sort(([first], [second]) => Number(webSpecies.has(second)) - Number(webSpecies.has(first)));
  for (const [id, key] of ordered) {
    const before = requests.length;
    await engine.loadRankedAssets([...engine.battleKeys([makeLoadTeam(key)]), ...formKeysOf(key)]);
    filesBySpecies.set(id, requests.slice(before).filter((request) => request.found).map((request) => request.sourcePath));
  }
  return filesBySpecies;
}

// Bảng chiêu: mã chiêu trong pool của loài Adventure, và bộ chiêu của từng loài đấu hạng (từ một trận dựng thử)
async function readEngineMoves(engine, adventureSpecies) {
  const poolIds = Object.values(adventureSpecies).flatMap((species) => (species.pool || []).map((move) => move.id).filter(Boolean));
  const teams = [makeLoadTeam('bulbasaur'), { ...makeLoadTeam('charmeleon'), trainer: 'blue' }];
  await engine.loadRankedAssets(engine.battleKeys(teams));
  await engine.loadTrainers(['red', 'blue']);
  const battle = engine.createBattle(await engine.loadRankedAssets([]), 1, teams, engine.DEFAULT_ARENA);
  const kits = Object.fromEntries(Object.entries(battle.speciesTable).map(([owner, spec]) => [owner, spec?.moves || []]));
  return { poolIds, kits };
}

const moveVariant = (move) => JSON.stringify(move, (key, value) => (key === 'id' || key === 'owner' ? undefined : value));

async function runLimited(items, limit, task) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Gộp ảnh: thư mục ảnh loài (mỗi thư mục một bộ tấm 4096) và ảnh chân dung (tấm 1024, giữ thứ tự: loài trên web trước).
 * @returns {Promise<{ packs: Record<string, object>, writtenFiles: { file: string, folder: string, names: string[] }[] }>}
 *   writtenFiles: mỗi tệp đã ghi kèm thư mục gốc và tên các ảnh nằm trong nó
 */
async function packFolders(repo, folderFiles, portraitFiles) {
  const packs = {};
  const writtenFiles = [];
  const writePack = async (folder, names, options) => {
    const files = names.map((name) => ({ name, bytes: repo.readServedFile(`${folder}/${name}`) })).filter((file) => file.bytes);
    const { pageImages, index, oversized } = await packImages(files, options);
    pageImages.forEach((bytes, page) => {
      writeOutput(`${folder}.pack.${page}.png`, bytes);
      const namesOnPage = Object.keys(index.images).filter((name) => index.images[name][0] === page);
      writtenFiles.push({ file: `${folder}.pack.${page}.png`, folder, names: namesOnPage });
    });
    for (const name of oversized) {
      writeOutput(`${folder}/${name}`, files.find((file) => file.name === name).bytes);
      writtenFiles.push({ file: `${folder}/${name}`, folder, names: [name] });
    }
    if (index.pages) packs[OUTPUT_PREFIX + folder] = index;
  };
  await runLimited([...folderFiles], PACK_CONCURRENCY, ([folder, names]) => writePack(folder, [...names].sort()));
  if (portraitFiles.length) await writePack(PORTRAIT_FOLDER, portraitFiles, { pageSize: PORTRAIT_PAGE_SIZE, keepOrder: true });
  return { packs, writtenFiles };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const repo = openSourceRepo(options.source, options.commit);
  console.log(`pixelmon-battle ${repo.headCommit.slice(0, 9)} (${repo.changedPaths.size} tệp trên đĩa khác bản này, lấy theo bản này)`);
  const rewriter = createPathRewriter(repo.listServedRootNames(), RELATIVE_ASSET_DIRS);

  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  const engineInfo = syncEngine(repo, rewriter);
  const modules = syncModules(repo, rewriter);
  syncDataFiles(repo);
  const wholeFolderFiles = syncWholeFolders(repo);
  const soundPages = syncSoundEffects(repo);
  syncStylesheets(repo);
  console.log(`engine ${(engineInfo.bytes / 1e6).toFixed(1)} MB (${engineInfo.rewrites} đường dẫn đổi sang pb/), ${modules.length} mô-đun, ${wholeFolderFiles} tệp hiệu ứng/trainer/sân/nhạc, tiếng hiệu ứng gộp thành ${soundPages} tệp`);

  const pixelmon = await loadPixelmonData();
  const { requests } = installHeadlessEnvironment((sourcePath) => repo.readServedFile(sourcePath));
  const engine = await import(pathToFileURL(path.join(OUTPUT_DIR, ENGINE_FILE)).href);
  // chỉ ảnh engine tải qua hàm tải ảnh của nó (bản vá 01-packed-images) mới cắt được từ tấm gộp; ảnh mã của họ tạo thẳng
  // bằng new Image (đầu Dodrio, Dugtrio...) phải để tệp riêng
  const loaderPaths = new Set();
  const loadPackedImage = globalThis.pixelmonPackedImage;
  globalThis.pixelmonPackedImage = (url) => {
    loaderPaths.add(toSourcePath(url));
    return loadPackedImage(url);
  };
  const adventureSpecies = JSON.parse(repo.readServedFile('adventure/species.json'));
  // (bản "boss" của một loài là trận đặc biệt của Adventure, chỉ 3 chiêu riêng: không dùng cho Pokémon thường)
  const engineSpecies = [...Object.values(engine.INFO).filter((species) => !species.boss), ...Object.values(adventureSpecies).filter((species) => !species.skinOf)];
  const unknownFixes = Object.values(SPECIES_KEY_FIXES).filter((key) => !engine.INFO[key] && !adventureSpecies[key]);
  if (unknownFixes.length) throw new Error(`SPECIES_KEY_FIXES trỏ tới loài engine không có: ${unknownFixes.join(', ')}`);
  const speciesMatch = matchSpecies(pixelmon.species, engineSpecies);
  const { poolIds, kits } = await readEngineMoves(engine, adventureSpecies);
  const moveMatch = chooseMoveIds(pixelmon.moves, poolIds, kits, moveVariant);

  const formTables = await readFormTables(engine, adventureSpecies);
  const formKeysOf = (key) => listBattleFormKeys(key, formTables);
  writeOutput('forms.json', JSON.stringify(buildFormsTable(formTables, [...new Set(Object.values(speciesMatch.keys))], { extraKeys: formTables.extraKeys, engineKeys: new Set(Object.keys(engine.INFO)) })));

  const webSpecies = new Set(JSON.parse(fs.readFileSync(WEB_ROSTER_FILE, 'utf8')));
  const wantedKeys = Object.fromEntries(Object.entries(speciesMatch.keys).filter(([id]) => !options.only || options.only.has(id)));
  const baseRequestCount = requests.length;
  const filesBySpecies = await discoverSpeciesFiles(engine, wantedKeys, webSpecies, requests, formKeysOf);
  const sharedFiles = requests.slice(0, baseRequestCount).filter((request) => request.found).map((request) => request.sourcePath);

  // tệp -> có loài trên web cần không; rồi chia tệp thành thư mục ảnh loài, ảnh chân dung, tệp chép nguyên
  const webNeeded = new Map(sharedFiles.map((file) => [file, true]));
  for (const [id, files] of filesBySpecies) for (const file of files) webNeeded.set(file, webNeeded.get(file) || webSpecies.has(id));
  const folderFiles = new Map();
  const portraitFiles = [];
  const plainFiles = [];
  for (const file of webNeeded.keys()) {
    const folder = path.posix.dirname(file);
    const isPackable = loaderPaths.has(file) && file.endsWith('.png');
    if (isPackable && SPECIES_FOLDER.test(folder)) {
      if (!folderFiles.has(folder)) folderFiles.set(folder, new Set());
      folderFiles.get(folder).add(path.posix.basename(file));
    } else if (isPackable && folder === PORTRAIT_FOLDER) portraitFiles.push(path.posix.basename(file));
    else if (!fs.existsSync(path.join(OUTPUT_DIR, file))) plainFiles.push(file);
  }
  for (const file of plainFiles) writeOutput(file, repo.readServedFile(file));
  // ảnh chân dung loài trên web xếp trước: bản web bỏ được nguyên các tấm sau
  portraitFiles.sort((first, second) => Number(webNeeded.get(`${PORTRAIT_FOLDER}/${second}`)) - Number(webNeeded.get(`${PORTRAIT_FOLDER}/${first}`)) || first.localeCompare(second));
  const { packs, writtenFiles } = await packFolders(repo, folderFiles, portraitFiles);
  writeOutput('packs.json', JSON.stringify(packs));
  const palettes = await buildShinyPalettes(repo, folderFiles);
  writeOutput('shiny-palettes.json', JSON.stringify(palettes));

  writeKeysFile(speciesMatch.keys, moveMatch.moves, portraitDexes(speciesMatch.keys, engine.INFO, adventureSpecies));
  writeMoveInfoFile(engine, adventureSpecies, moveMatch.moves);
  writeManifest(repo, { webNeeded, plainFiles, writtenFiles });
  console.log(`loài: ${Object.keys(speciesMatch.keys).length} có trong engine, ${speciesMatch.missing.length} chưa có (${speciesMatch.missing.slice(0, 12).join(', ')}…)`);
  console.log(`chiêu: ${Object.keys(moveMatch.moves).length} có hiệu ứng, ${moveMatch.locked.length} bị khoá`);
  console.log(`shiny: ${Object.keys(palettes).length} loài có bảng màu`);
  console.log(`ảnh: ${folderFiles.size} thư mục loài + ${portraitFiles.length} chân dung gộp thành ${writtenFiles.length} tệp; ${plainFiles.length} tệp chép nguyên`);
}

// Họ dạng, Mega PMD của engine (pb-form-families.js), và khoá cơ chế riêng của một loài gọi thêm trong trận (mô-đun đã chép sang):
// lõi của Minior, huyền thoại vòng của Hoopa triệu hồi, mồi của Cramorant
async function readFormTables(engine, adventureSpecies) {
  const moduleOf = (file) => import(pathToFileURL(path.join(OUTPUT_DIR, 'offline/js', file)).href);
  const [{ CORE_KEYS }, { SUMMON_KEYS }, { PREY_KEYS }] = await Promise.all(['shields-down.js', 'hyperspace-hole.js', 'gulp-missile.js'].map(moduleOf));
  const { info, rosterKeys, skins } = mergeEngineInfo(engine.INFO, adventureSpecies);
  const extraKeys = { minior: CORE_KEYS, hoopa: SUMMON_KEYS, hoopaunbound: SUMMON_KEYS, cramorant: PREY_KEYS };
  return { info, familyOf: buildFormFamilies(info, skins), pmdMegas: buildPmdMegas(info, rosterKeys), extraKeys };
}

// Loài có ảnh chân dung "Normal" của pixelmon-battle: loài pixelmon -> số dex của engine (tên tệp ảnh chân dung)
function portraitDexes(speciesKeys, engineInfo, adventureSpecies) {
  const dexes = {};
  for (const [id, key] of Object.entries(speciesKeys)) {
    const species = engineInfo[key] || adventureSpecies[key];
    if (species?.faces?.includes('Normal')) dexes[id] = species.dex;
  }
  return dexes;
}

function writeKeysFile(speciesKeys, moveIds, portraits) {
  const sortKeys = (object) => Object.fromEntries(Object.entries(object).sort(([first], [second]) => first.localeCompare(second)));
  const data = { species: sortKeys(speciesKeys), moves: sortKeys(moveIds), portraits: sortKeys(portraits) };
  const header = [
    '// Sinh bởi tools/sync-pixelmon-battle.mjs, đừng sửa tay.',
    '// Loài và chiêu của pixelmon -> mã của engine pixelmon-battle. Loài không có trong species thì chưa vào được engine mới;',
    '// chiêu không có trong moves thì engine chưa có hiệu ứng: bị khoá, không chọn được. portraits: loài có ảnh chân dung của engine.',
  ].join('\n');
  fs.writeFileSync(KEYS_FILE, `${header}\nPG.PIXELMON_BATTLE_KEYS = ${JSON.stringify(data, null, 1)};\n`);
}

// Bản build web bỏ tệp chỉ loài ngoài web cần (tools/web-assets.mjs đọc tệp này).
// Một tấm gộp ở lại nếu có ảnh nào trong nó loài trên web cần; ảnh của tấm bị bỏ cũng bị bỏ khỏi pb/packs.json.
// Bảng màu shiny của mọi loài có ảnh thường đã chép ở đây và ảnh shiny ở nguồn (baked2/shiny/<dex>/<Tên>.png, cùng cỡ với
// baked2/<dex>/<Tên>.png hay assets/sprites/<dex>/<Tên>-Anim.png)
const SHINY_FOLDER = 'public/baked2/shiny';
async function buildShinyPalettes(repo, folderFiles) {
  const rgbaOf = async (bytes) => {
    const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, size: `${info.width}x${info.height}` };
  };
  const queue = Object.keys(JSON.parse(repo.readServedFile('shiny.json')).dex || {}).sort();
  const shinyFiles = new Map();   // dex -> ảnh shiny của nó (một lần liệt kê cả thư mục, không gọi git cho từng loài)
  for (const repoPath of repo.listRepoFiles(SHINY_FOLDER)) {
    const [dex, file] = repoPath.slice(SHINY_FOLDER.length + 1).split('/');
    if (file?.endsWith('.png')) shinyFiles.set(dex, [...(shinyFiles.get(dex) || []), repoPath]);
  }
  const palettes = {};
  await Promise.all(Array.from({ length: PACK_CONCURRENCY }, async () => {
    for (let dex; (dex = queue.shift()); ) {
      const baked = folderFiles.has(`baked2/${dex}`);
      if (!baked && !folderFiles.has(`assets/sprites/${dex}`)) continue;
      const pairs = [];
      for (const repoPath of shinyFiles.get(dex) || []) {
        const name = path.posix.basename(repoPath, '.png');
        const normalBytes = repo.readServedFile(baked ? `baked2/${dex}/${name}.png` : `assets/sprites/${dex}/${name}-Anim.png`);
        const shinyBytes = repo.readRepoFile(repoPath);
        if (!normalBytes || !shinyBytes) continue;
        const [normal, shiny] = await Promise.all([rgbaOf(normalBytes), rgbaOf(shinyBytes)]);
        if (normal.size === shiny.size) pairs.push({ normal: normal.data, shiny: shiny.data });
      }
      const palette = derivePalette(pairs);
      if (palette) palettes[dex] = palette;
    }
  }));
  return Object.fromEntries(Object.entries(palettes).sort(([first], [second]) => first.localeCompare(second)));
}

function writeManifest(repo, { webNeeded, plainFiles, writtenFiles }) {
  const packedNotOnWeb = writtenFiles
    .filter(({ folder, names }) => !names.some((name) => webNeeded.get(`${folder}/${name}`)))
    .map(({ file }) => file);
  const plainNotOnWeb = plainFiles.filter((file) => !webNeeded.get(file));
  const manifest = {
    source: { commit: repo.headCommit, patches: PIXELMON_PATCHES.map((patch) => patch.name) },
    notOnWeb: [...packedNotOnWeb, ...plainNotOnWeb].sort(),
  };
  fs.writeFileSync(MANIFEST_FILE, `${JSON.stringify(manifest, null, 1)}\n`);
}

await main();
