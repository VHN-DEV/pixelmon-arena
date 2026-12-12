// Logo giữa màn hình chờ lúc mở app Android: đúng logo "PIXELMON ARENA" của màn hình tiêu đề (ui.js gameLogo, CSS và font Jersey
// của game), có quầng sáng xanh phía sau, nền trong suốt. Ghi android/app/src/main/res/drawable-*/splash_logo.png, mỗi mật độ màn
// hình một ảnh cùng cỡ theo dp; drawable/splash.xml vẽ nền navy rồi đặt ảnh này ở giữa.
// Font chỉ vẽ được trong trình duyệt nên script mở Chromium của playwright-core (dự án D:\Projects\pokemon có sẵn), tự phục vụ
// file của game, không cần chạy vite.
// Chạy từ thư mục gốc: node tools/make-splash-logo.mjs [đường-dẫn-playwright-core/index.mjs]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const PLAYWRIGHT = process.argv[2] || 'D:/Projects/pokemon/node_modules/playwright-core/index.mjs';
const RES_DIR = path.join(ROOT, 'android/app/src/main/res');
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const ORIGIN = 'http://splash.local';
const LOGO_FONT_PX = 60;          // dp: logo rộng chừng 270dp, vừa màn hình điện thoại dọc (360dp trở lên) với lề hai bên
const GLOW = { color: 'rgba(125, 140, 255, 0.42)', blurPx: 18 };   // quầng sáng như sau quả bóng trên icon app
const MIME = { '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };

// giống ui.js gameLogo('Arena') trên màn hình tiêu đề
const LOGO_HTML = '<h1 class="logo"><span class="logo-word"><span>Pixelm</span><i class="logo-o"></i><span>n</span></span><span class="logo-sub">Arena</span></h1>';
const PAGE_HTML = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/src/styles/main.css">
<style>
  html, body { background: none !important; height: auto; overflow: visible; }
  #splash { position: relative; display: inline-flex; padding: 28px 36px; isolation: isolate; }
  #splash::before { content: ''; position: absolute; inset: 18% 8%; z-index: -1; border-radius: 50%;
    background: radial-gradient(closest-side, ${GLOW.color}, transparent); filter: blur(${GLOW.blurPx}px); }
  #splash .logo { font-size: ${LOGO_FONT_PX}px; }
  #splash .logo-o { animation: none; }
</style></head><body><div id="splash">${LOGO_HTML}</div></body></html>`;

// Trang ảo: /src/... lấy từ mã nguồn, còn lại (font, ảnh) từ public/ như vite phục vụ
async function serveGameFiles(route) {
  const urlPath = decodeURIComponent(new URL(route.request().url()).pathname);
  if (urlPath === '/') return route.fulfill({ contentType: 'text/html', body: PAGE_HTML });
  const file = path.join(ROOT, urlPath.startsWith('/src/') ? '' : 'public', urlPath);
  if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ contentType: MIME[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
}

const { chromium } = await import(pathToFileURL(PLAYWRIGHT).href);
const browser = await chromium.launch();
try {
  for (const [folder, density] of Object.entries(DENSITIES)) {
    const page = await browser.newPage({ deviceScaleFactor: density });
    await page.route(`${ORIGIN}/**`, serveGameFiles);
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.fonts.check('60px "Jersey 15"')), 'font Jersey 15 chưa nạp được');
    const dir = path.join(RES_DIR, `drawable-${folder}`);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'splash_logo.png');
    await page.locator('#splash').screenshot({ path: file, omitBackground: true, animations: 'disabled' });
    const box = await page.locator('#splash').boundingBox();
    console.log(`${folder}: ${Math.round(box.width * density)} x ${Math.round(box.height * density)} px (${Math.round(box.width)} x ${Math.round(box.height)} dp)`);
    await page.close();
  }
} finally {
  await browser.close();
}
