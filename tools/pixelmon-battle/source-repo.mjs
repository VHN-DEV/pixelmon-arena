// Đọc kho pixelmon-battle đúng như bản đã commit (HEAD), vì phiên làm việc bên đó có thể đang sửa dở trong thư mục.
// - Tệp không khác HEAD: đọc thẳng từ đĩa cho nhanh.
// - Tệp đang sửa hay đã xoá: lấy nội dung ở HEAD. Tệp mới chưa commit: coi như không có.
// - Engine: dựng từ thư mục engine/ của HEAD (chép tạm ra ngoài) bằng chính engine/build.js của kho đó.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GIT_MAX_BUFFER = 512 * 1024 * 1024;
// pixelmon-battle phục vụ src/ trước rồi mới tới public/ (scripts/dev-server.js của kho đó)
const SERVED_ROOTS = ['src', 'public'];

function runGit(repoDir, args, options = {}) {
  return execFileSync('git', ['-C', repoDir, ...args], { maxBuffer: GIT_MAX_BUFFER, ...options });
}

// Đường dẫn (tính từ gốc kho, dấu "/") của mọi tệp khác HEAD: đang sửa, đã xoá, đổi tên, mới thêm
function listChangedPaths(repoDir) {
  const output = runGit(repoDir, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { encoding: 'utf8' });
  const fields = output.split('\0').filter(Boolean);
  const changed = new Set();
  for (let index = 0; index < fields.length; index++) {
    const status = fields[index].slice(0, 2);
    changed.add(fields[index].slice(3));
    // đổi tên hay chép: trường kế tiếp là tên cũ
    if (status.includes('R') || status.includes('C')) changed.add(fields[++index]);
  }
  return changed;
}

function readAtHead(repoDir, repoPath) {
  try {
    return runGit(repoDir, ['show', `HEAD:${repoPath}`], { stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (error) {
    // tệp chưa từng commit thì git báo lỗi: với HEAD tệp này không tồn tại
    if (error.status) return null;
    throw error;
  }
}

/**
 * @param {string} repoDir  thư mục kho pixelmon-battle
 */
export function openSourceRepo(repoDir) {
  if (!fs.existsSync(path.join(repoDir, 'engine', 'build.js'))) {
    throw new Error(`${repoDir} không phải kho pixelmon-battle (thiếu engine/build.js)`);
  }
  const headCommit = runGit(repoDir, ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const changedPaths = listChangedPaths(repoDir);

  // Nội dung một tệp ở HEAD theo đường dẫn tính từ gốc kho ("public/roster.json"), null nếu HEAD không có
  function readRepoFile(repoPath) {
    if (changedPaths.has(repoPath)) return readAtHead(repoDir, repoPath);
    const file = path.join(repoDir, repoPath);
    return fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
  }

  // Đường dẫn kho của một đường dẫn trang ("roster.json", "offline/js/field.js"), như dev-server của kho đó tìm
  function findServedPath(servedPath) {
    for (const root of SERVED_ROOTS) {
      const repoPath = `${root}/${servedPath}`;
      const exists = changedPaths.has(repoPath) ? readAtHead(repoDir, repoPath) !== null : fs.existsSync(path.join(repoDir, repoPath));
      if (exists) return repoPath;
    }
    return null;
  }

  function readServedFile(servedPath) {
    const repoPath = findServedPath(servedPath);
    return repoPath ? readRepoFile(repoPath) : null;
  }

  // Engine đã vá của HEAD: chép engine/ của HEAD ra thư mục tạm rồi chạy build.js ở đó
  function buildEngineAtHead() {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelmon-battle-engine-'));
    try {
      const archive = runGit(repoDir, ['archive', '--format=tar', 'HEAD', 'engine']);
      execFileSync('tar', ['-x', '-C', tempDir], { input: archive, maxBuffer: GIT_MAX_BUFFER });
      const requireFromTemp = createRequire(path.join(tempDir, 'engine', 'build.js'));
      return requireFromTemp('./build.js').buildEngine();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  // Tên ở gốc trang (thư mục và tệp ngay trong src/ và public/ ở HEAD)
  function listServedRootNames() {
    const output = runGit(repoDir, ['ls-tree', '-z', '--name-only', 'HEAD', ...SERVED_ROOTS.map((root) => `${root}/`)], { encoding: 'utf8' });
    return [...new Set(output.split('\0').filter(Boolean).map((line) => line.split('/').pop()))].sort();
  }

  // Mọi tệp ở HEAD dưới một thư mục (đường dẫn kho, như "public/assets/fx"), đường dẫn tính từ gốc kho
  function listRepoFiles(repoFolder) {
    const output = runGit(repoDir, ['ls-tree', '-z', '-r', '--name-only', 'HEAD', `${repoFolder}/`], { encoding: 'utf8' });
    return output.split('\0').filter(Boolean);
  }

  return { repoDir, headCommit, changedPaths, readRepoFile, findServedPath, readServedFile, buildEngineAtHead, listServedRootNames, listRepoFiles };
}
