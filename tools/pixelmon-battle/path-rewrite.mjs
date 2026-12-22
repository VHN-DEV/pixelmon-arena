// Đổi đường dẫn trong mã của pixelmon-battle để chạy được dưới thư mục pb/ của pixelmon.
// pixelmon-battle phục vụ mọi thứ ở gốc trang ("/assets/…", "assets/…", "/roster.json"), nhưng pixelmon đã có thư mục
// assets/portraits, assets/sprites, assets/fonts riêng với tệp khác hẳn, và bản build của pixelmon dùng base "./"
// (chạy được ở thư mục con của GitHub Pages và trong APK). Nên:
// - đường dẫn gốc "/<tên>…" và đường dẫn tương đối "assets/…" thành "pb/…", tính theo trang index.html của pixelmon;
// - import giữa các mô-đun ("/shared/audio.js") thành đường dẫn tương đối theo chính tệp đó ("../../shared/audio.js"),
//   vì trình duyệt không nhận tên mô-đun kiểu "pb/…".
// Chỉ đổi chuỗi trong dấu nháy bắt đầu bằng đúng một tên ở gốc trang của pixelmon-battle, nên "/" dùng vào việc khác
// (split('/'), biểu thức chính quy) giữ nguyên. Cách lọc này giống scripts/build-pages.js của pixelmon-battle.
import path from 'node:path';

export const OUTPUT_PREFIX = 'pb/';

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @param {string[]} rootNames  tên ở gốc trang của pixelmon-battle (thư mục và tệp trong src/ và public/ của kho đó)
 * @param {string[]} assetDirs  thư mục dữ liệu mà mã của họ còn gọi bằng đường dẫn tương đối ("assets/fx/…")
 */
export function createPathRewriter(rootNames, assetDirs) {
  const rootAlternatives = rootNames.map(escapeRegExp).join('|');
  const assetAlternatives = assetDirs.map(escapeRegExp).join('|');
  // "/<tên>" rồi tới "/", dấu nháy, "?" hay "#": một đường dẫn gốc của trang
  const quotedRootPath = new RegExp(`(["'\`])\\/(?=(?:${rootAlternatives})(?:[/"'\`?#]))`, 'g');
  // "assets/…" không có "/" đầu: trình duyệt tính theo trang, nên cũng phải vào pb/
  const quotedRelativePath = new RegExp(`(["'\`])(?=(?:${assetAlternatives})\\/)`, 'g');
  // url(/assets/…) hay url(assets/…) trong chuỗi CSS (FontFace, style)
  const cssUrl = new RegExp(`url\\((["']?)\\/?(?=(?:${rootAlternatives})[/"')?#])`, 'g');
  // import tĩnh và import() động có tên mô-đun là đường dẫn gốc
  const moduleSpecifier = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])\/([^"'\n]+)\2/g;

  const countMatches = (code, pattern) => (code.match(pattern) || []).length;

  function rewriteAssetPaths(code) {
    return code
      .replace(quotedRootPath, `$1${OUTPUT_PREFIX}`)
      .replace(quotedRelativePath, `$1${OUTPUT_PREFIX}`)
      .replace(cssUrl, `url($1${OUTPUT_PREFIX}`);
  }

  /**
   * @param {string} code
   * @param {string} servedPath  đường dẫn trang của chính tệp này ở pixelmon-battle ("offline/js/field.js")
   */
  function rewriteModule(code, servedPath) {
    const moduleDir = path.posix.dirname(servedPath);
    const withRelativeImports = code.replace(moduleSpecifier, (match, keyword, quote, target) => {
      const relative = path.posix.relative(moduleDir, target);
      const specifier = relative.startsWith('.') ? relative : `./${relative}`;
      return `${keyword}${quote}${specifier}${quote}`;
    });
    return rewriteAssetPaths(withRelativeImports);
  }

  // Số chỗ sẽ đổi, để công cụ đồng bộ in ra và test giữ cho khỏi lệch bất ngờ
  function countRewrites(code) {
    return countMatches(code, quotedRootPath) + countMatches(code, quotedRelativePath) + countMatches(code, cssUrl);
  }

  return { rewriteAssetPaths, rewriteModule, countRewrites };
}
