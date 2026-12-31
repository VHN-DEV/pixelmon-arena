// Đọc kho pixelmon-battle đúng như một bản đã commit (mặc định HEAD), vì phiên làm việc bên đó có thể đang sửa dở trong thư mục,
// hay để đồng bộ lại đúng bản đã đồng bộ trước (commit cũ hơn HEAD).
// - Tệp không khác bản đó: đọc thẳng từ đĩa cho nhanh.
// - Tệp đang sửa, đã xoá hay đổi sau bản đó: lấy nội dung ở bản đó. Tệp mới chưa commit: coi như không có.
// - Engine: dựng từ thư mục engine/ của bản đó (chép tạm ra ngoài) bằng chính engine/build.js của kho đó.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GIT_MAX_BUFFER = 512 * 1024 * 1024;
// pixelmon-battle phục vụ src/ trước rồi mới tới public/ (scripts/dev-server.js của kho đó)
const SERVED_ROOTS = ['src', 'public'];

// Windows đôi khi không khởi động nổi git (0xC0000142) sau hàng nghìn lần gọi liền nhau: thử lại vài lần
const GIT_START_FAILED = 0xc0000142;
const GIT_START_ATTEMPTS = 3;
// mã git thoát khi đường dẫn không có trong bản đó
const GIT_FATAL = 128;

function runGit(repoDir, args, options = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return execFileSync('git', ['-C', repoDir, ...args], { maxBuffer: GIT_MAX_BUFFER, ...options });
    } catch (error) {
      if (error.status !== GIT_START_FAILED || attempt === GIT_START_ATTEMPTS) throw error;
    }
  }
}

// Đường dẫn (tính từ gốc kho, dấu "/") của mọi tệp trên đĩa khác bản commit: đang sửa, đã xoá, đổi tên, mới thêm (cả chưa commit)
function listChangedPaths(repoDir, commit) {
  const names = (args) => runGit(repoDir, args, { encoding: 'utf8' }).split('\0').filter(Boolean);
  return new Set([...names(['diff', '--name-only', '--no-renames', '-z', commit]), ...names(['ls-files', '--others', '--exclude-standard', '-z'])]);
}

function readAtCommit(repoDir, commit, repoPath) {
  try {
    return runGit(repoDir, ['show', `${commit}:${repoPath}`], { stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (error) {
    // tệp không có trong bản đó thì git báo lỗi
    if (error.status === GIT_FATAL) return null;
    throw error;
  }
}

/**
 * @param {string} repoDir  thư mục kho pixelmon-battle
 * @param {string} [commit]  bản commit cần đọc
 */
export function openSourceRepo(repoDir, commit = 'HEAD') {
  if (!fs.existsSync(path.join(repoDir, 'engine', 'build.js'))) {
    throw new Error(`${repoDir} không phải kho pixelmon-battle (thiếu engine/build.js)`);
  }
  const headCommit = runGit(repoDir, ['rev-parse', '--verify', `${commit}^{commit}`], { encoding: 'utf8' }).trim();
  const changedPaths = listChangedPaths(repoDir, headCommit);

  // Nội dung một tệp ở bản đó theo đường dẫn tính từ gốc kho ("public/roster.json"), null nếu bản đó không có
  function readRepoFile(repoPath) {
    if (changedPaths.has(repoPath)) return readAtCommit(repoDir, headCommit, repoPath);
    const file = path.join(repoDir, repoPath);
    return fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
  }

  // Đường dẫn kho của một đường dẫn trang ("roster.json", "offline/js/field.js"), như dev-server của kho đó tìm
  function findServedPath(servedPath) {
    for (const root of SERVED_ROOTS) {
      const repoPath = `${root}/${servedPath}`;
      const exists = changedPaths.has(repoPath) ? readAtCommit(repoDir, headCommit, repoPath) !== null : fs.existsSync(path.join(repoDir, repoPath));
      if (exists) return repoPath;
    }
    return null;
  }

  function readServedFile(servedPath) {
    const repoPath = findServedPath(servedPath);
    return repoPath ? readRepoFile(repoPath) : null;
  }

  // Engine đã vá của bản đó: chép engine/ của bản đó ra thư mục tạm rồi chạy build.js ở đó
  function buildEngineAtHead() {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelmon-battle-engine-'));
    try {
      const archive = runGit(repoDir, ['archive', '--format=tar', headCommit, 'engine']);
      execFileSync('tar', ['-x', '-C', tempDir], { input: archive, maxBuffer: GIT_MAX_BUFFER });
      const requireFromTemp = createRequire(path.join(tempDir, 'engine', 'build.js'));
      return requireFromTemp('./build.js').buildEngine();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  // Tên ở gốc trang (thư mục và tệp ngay trong src/ và public/ ở bản đó)
  function listServedRootNames() {
    const output = runGit(repoDir, ['ls-tree', '-z', '--name-only', headCommit, ...SERVED_ROOTS.map((root) => `${root}/`)], { encoding: 'utf8' });
    return [...new Set(output.split('\0').filter(Boolean).map((line) => line.split('/').pop()))].sort();
  }

  // Mọi tệp ở bản đó dưới một thư mục (đường dẫn kho, như "public/assets/fx"), đường dẫn tính từ gốc kho
  function listRepoFiles(repoFolder) {
    const output = runGit(repoDir, ['ls-tree', '-z', '-r', '--name-only', headCommit, `${repoFolder}/`], { encoding: 'utf8' });
    return output.split('\0').filter(Boolean);
  }

  return { repoDir, headCommit, changedPaths, readRepoFile, findServedPath, readServedFile, buildEngineAtHead, listServedRootNames, listRepoFiles };
}
