// Icon app Android: quả Poké Ball pixel của logo (public/assets/ui/pixel-ball.svg, chữ "O" trong PIXELMON) trên nền xanh navy
// của logo, có quầng sáng sau bóng và bóng đổ dưới bóng. Ghi đè icon mặc định của Capacitor trong android/app/src/main/res:
//   - mipmap-*/ic_launcher_background.png, ic_launcher_foreground.png: hai lớp của icon thích ứng (Android 8 trở lên), 108dp
//   - mipmap-*/ic_launcher.png, ic_launcher_round.png: icon kiểu cũ 48dp (Android 7), ô vuông bo góc và hình tròn
//   - drawable-*/splash_logo.png: quả bóng giữa màn hình chờ lúc mở app (drawable/splash.xml vẽ nền navy rồi đặt ảnh này ở giữa),
//     cỡ gần bằng bóng trong icon ở màn hình chờ của Android 12 trở lên để lúc chuyển từ icon sang ảnh này không bị nhảy
// Bóng phóng theo số nguyên lần mỗi mật độ màn hình để từng ô pixel sắc nét, không nhoè.
// Chạy từ thư mục gốc: node tools/make-app-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const ROOT = process.cwd();
const BALL_SVG = path.join(ROOT, 'public/assets/ui/pixel-ball.svg');
const RES_DIR = path.join(ROOT, 'android/app/src/main/res');
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const BALL_PIXELS = 16;          // pixel-ball.svg là lưới 16 x 16
const ADAPTIVE_DP = 108;         // lớp icon thích ứng; launcher chỉ hiện 72dp ở giữa, cắt tròn hay bo góc tuỳ máy
const ADAPTIVE_BALL_DP = 44;     // nằm gọn trong vùng an toàn 66dp, chiếm chừng 60% phần hiện ra
const LEGACY_DP = 48;
const LEGACY_BALL_DP = 28;
const LEGACY_INSET_DP = 2;       // icon kiểu cũ chừa viền trong suốt như icon hệ thống
const LEGACY_CORNER_SHARE = 0.22;
const SPLASH_BALL_DP = 116;
const SPLASH_CANVAS_SHARE = 2;   // ảnh màn hình chờ rộng gấp đôi bóng để quầng sáng và bóng đổ không bị cắt
// nền: navy sáng ở giữa hơi lệch lên, tối dần ra mép (màu viền chữ logo #1d2456, #0b0f2a)
const BACKGROUND_STOPS = [[0, '#3d4bb0'], [0.55, '#1f2766'], [1, '#0d1130']];
const BACKGROUND_CENTER_Y = 0.42;
const BACKGROUND_RADIUS = 0.72;
const HALO = { color: '#7d8cff', opacity: 0.55, radiusShare: 0.55, blurShare: 0.06 };   // radius theo cỡ bóng, blur theo cỡ icon
const SHADOW = { opacity: 0.45, widthShare: 0.36, heightShare: 0.07, dropShare: 0.04, blurShare: 0.035 };   // theo cỡ bóng

// Các ô màu của quả bóng: [x, y, rộng, cao, màu] theo ô pixel
function readBallRects() {
  const svg = fs.readFileSync(BALL_SVG, 'utf8');
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-fA-F]{6})"\/>/g)]
    .map(([, x, y, width, height, fill]) => [Number(x), Number(y), Number(width), Number(height), fill]);
  assert.ok(rects.length > 0, `${BALL_SVG}: không đọc được ô màu nào`);
  return rects;
}

// Bóng phóng pixelScale lần (số nguyên) đặt giữa ô vuông cỡ size px
function ballLayer(rects, size, pixelScale) {
  const ballSize = BALL_PIXELS * pixelScale, offset = Math.round((size - ballSize) / 2);
  const shadow = `<filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${ballSize * SHADOW.blurShare}"/></filter>
    <ellipse cx="${size / 2}" cy="${offset + ballSize * (1 + SHADOW.dropShare)}" rx="${ballSize * SHADOW.widthShare}" ry="${ballSize * SHADOW.heightShare}"
      fill="#000" opacity="${SHADOW.opacity}" filter="url(#shadow)"/>`;
  const pixels = rects.map(([x, y, width, height, fill]) =>
    `<rect x="${offset + x * pixelScale}" y="${offset + y * pixelScale}" width="${width * pixelScale}" height="${height * pixelScale}" fill="${fill}"/>`).join('');
  return `${shadow}<g shape-rendering="crispEdges">${pixels}</g>`;
}

// Quầng sáng sau bóng; blurSize: cỡ dùng để tính độ nhoè (cỡ icon, hay cỡ icon tương ứng ở màn hình chờ)
function haloLayer(size, ballSize, blurSize = size) {
  return `<filter id="halo" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blurSize * HALO.blurShare}"/></filter>
    <circle cx="${size / 2}" cy="${size / 2}" r="${ballSize * HALO.radiusShare}" fill="${HALO.color}" opacity="${HALO.opacity}" filter="url(#halo)"/>`;
}

function backgroundLayer(size, ballSize) {
  const stops = BACKGROUND_STOPS.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join('');
  return `<radialGradient id="sky" cx="50%" cy="${BACKGROUND_CENTER_Y * 100}%" r="${BACKGROUND_RADIUS * 100}%">${stops}</radialGradient>
    <rect width="${size}" height="${size}" fill="url(#sky)"/>${haloLayer(size, ballSize)}`;
}

const svgOf = (size, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`);
// số lần phóng nguyên gần nhất để bóng rộng chừng ballDp ở mật độ density
const pixelScaleFor = (ballDp, density) => Math.max(1, Math.round(ballDp * density / BALL_PIXELS));

async function writeIcons() {
  const rects = readBallRects();
  for (const [folder, density] of Object.entries(DENSITIES)) {
    const dir = path.join(RES_DIR, `mipmap-${folder}`);
    assert.ok(fs.existsSync(dir), `${dir} không có: chạy npx cap add android trước`);
    const adaptiveSize = Math.round(ADAPTIVE_DP * density), adaptiveScale = pixelScaleFor(ADAPTIVE_BALL_DP, density);
    await sharp(svgOf(adaptiveSize, backgroundLayer(adaptiveSize, BALL_PIXELS * adaptiveScale))).png().toFile(path.join(dir, 'ic_launcher_background.png'));
    await sharp(svgOf(adaptiveSize, ballLayer(rects, adaptiveSize, adaptiveScale))).png().toFile(path.join(dir, 'ic_launcher_foreground.png'));
    const legacySize = Math.round(LEGACY_DP * density), legacyScale = pixelScaleFor(LEGACY_BALL_DP, density);
    const inset = Math.round(LEGACY_INSET_DP * density), inner = legacySize - 2 * inset;
    const legacyBody = backgroundLayer(legacySize, BALL_PIXELS * legacyScale) + ballLayer(rects, legacySize, legacyScale);
    const masks = {
      'ic_launcher.png': `<rect x="${inset}" y="${inset}" width="${inner}" height="${inner}" rx="${inner * LEGACY_CORNER_SHARE}"/>`,
      'ic_launcher_round.png': `<circle cx="${legacySize / 2}" cy="${legacySize / 2}" r="${inner / 2}"/>`,
    };
    for (const [file, mask] of Object.entries(masks)) {
      await sharp(svgOf(legacySize, legacyBody)).composite([{ input: svgOf(legacySize, mask), blend: 'dest-in' }]).png().toFile(path.join(dir, file));
    }
    // màn hình chờ: nền trong suốt, độ nhoè quầng sáng như icon có bóng cùng cỡ để trông giống icon phóng to
    const splashScale = pixelScaleFor(SPLASH_BALL_DP, density), splashBall = BALL_PIXELS * splashScale;
    const splashSize = splashBall * SPLASH_CANVAS_SHARE, splashDir = path.join(RES_DIR, `drawable-${folder}`);
    fs.mkdirSync(splashDir, { recursive: true });
    const splashBody = haloLayer(splashSize, splashBall, splashBall * ADAPTIVE_DP / ADAPTIVE_BALL_DP) + ballLayer(rects, splashSize, splashScale);
    await sharp(svgOf(splashSize, splashBody)).png().toFile(path.join(splashDir, 'splash_logo.png'));
    console.log(`${folder}: ${adaptiveSize}px (bóng x${adaptiveScale}), kiểu cũ ${legacySize}px (bóng x${legacyScale}), màn hình chờ bóng x${splashScale}`);
  }
}

await writeIcons();
