// Bản APK: chép ảnh shiny gốc của pixelmon-battle (509 MB, không commit, quá giới hạn tệp của web) vào dist/pb sau vite build,
// đúng bản đã đồng bộ (tools/pixelmon-battle/synced-files.json), cùng pb/shiny.json đầy đủ để engine tự tải chúng.
// Không có kho pixelmon-battle thì bỏ qua: APK tô màu shiny từ ảnh thường như web (src/features/battle/pb/pb-shiny.js).
// Chạy (npm run apk gọi sẵn): node tools/add-apk-shiny.mjs [--source <thư mục pixelmon-battle>]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST_PB = path.join(ROOT, 'dist', 'pb');
const MANIFEST_FILE = path.join(ROOT, 'tools/pixelmon-battle/synced-files.json');
const sourceFlag = process.argv.indexOf('--source');
const SOURCE = sourceFlag >= 0 ? process.argv[sourceFlag + 1] : process.env.PIXELMON_BATTLE_DIR || 'D:/Projects/pixelmon-battle';
const SHINY_FOLDER = 'public/baked2/shiny';
const TAR_NAME = 'apk-shiny.tar';
const GIT_MAX_BUFFER = 64 * 1024 * 1024;

if (!fs.existsSync(path.join(DIST_PB, 'shiny.json'))) throw new Error('chưa có dist/pb: chạy vite build trước');
if (!fs.existsSync(path.join(SOURCE, '.git'))) {
  console.warn(`add-apk-shiny: không thấy kho pixelmon-battle ở ${SOURCE}, APK tô màu shiny từ ảnh thường`);
  process.exit(0);
}
const { commit } = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8')).source;
const git = (args, options = {}) => execFileSync('git', ['-C', SOURCE, ...args], { maxBuffer: GIT_MAX_BUFFER, ...options });

// public/baked2/shiny/... -> dist/pb/baked2/shiny/... (tar chạy trong dist/pb với đường dẫn tương đối: tar của Git Bash hiểu "D:" là máy khác)
git(['archive', '--format=tar', '-o', path.join(DIST_PB, TAR_NAME), commit, SHINY_FOLDER]);
execFileSync('tar', ['-xf', TAR_NAME, '--strip-components=1'], { cwd: DIST_PB });
fs.rmSync(path.join(DIST_PB, TAR_NAME));
const shiny = git(['show', `${commit}:public/shiny.json`]);
fs.writeFileSync(path.join(DIST_PB, 'shiny.json'), shiny);
console.log(`add-apk-shiny: ${Object.keys(JSON.parse(shiny).dex).length} loài shiny gốc (pixelmon-battle ${commit.slice(0, 9)}) -> dist/pb`);
