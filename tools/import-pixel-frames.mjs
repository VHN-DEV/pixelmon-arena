// Khung avatar pixel (Standard, Poké Ball, Regis, Mega...) lấy từ module khung của chính tác giả game, gói trong trang xem thử
// docs/frames-preview/preview.html (phần <style> và module Frames đã build). Tool chạy module đó trong node và ghi:
//   - public/assets/frames/<id>.css   CSS riêng một khung: viền và hình trang trí vẽ sẵn thành SVG, hoạt ảnh lấp lánh.
//                                     Game chỉ tải file này khi khung hiện ra (ui.js), vì đủ 51 khung nặng chừng 1,5 MB.
//   - src/styles/pixel-frames.css      CSS chung của .tr-face (cỡ, bo góc, màu viền và màu nền theo khung) lấy từ <style> của preview
// Mỗi khung chạy module một lần riêng: module gốc dùng chung biến --fx giữa các khung đã tạo, chạy riêng thì file nào cũng đủ phần,
// rồi biến được đổi tên theo khung (--fx-<id>-<số>) để các file tải cùng lúc không đè nhau.
// Chạy từ thư mục gốc: node tools/import-pixel-frames.mjs [đường-dẫn-preview.html]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const PREVIEW_FILE = process.argv[2] || path.join(ROOT, 'docs/frames-preview/preview.html');
const OUT_FRAMES = path.join(ROOT, 'public/assets/frames');
const OUT_BASE_CSS = path.join(ROOT, 'src/styles/pixel-frames.css');
// phần cuối script của preview là lưới xem thử, game không cần
const PREVIEW_GRID_START = 'var F = a.Frames';
// cỡ khung trong preview; game đặt --s theo từng chỗ hiện avatar (main.css, cạnh --size)
const PREVIEW_SIZE_DECLARATION = '.tr-face{--s: 40;';
const PREVIEW_TINT_SELECTOR = '.tr-face[data-tint]';

const html = fs.readFileSync(PREVIEW_FILE, 'utf8');
const previewCss = html.slice(html.indexOf('<style>') + '<style>'.length, html.indexOf('</style>'));
const scriptText = html.slice(html.lastIndexOf('<script>') + '<script>'.length, html.lastIndexOf('</script>'));
assert.ok(scriptText.includes(PREVIEW_GRID_START), `${PREVIEW_FILE} has no Frames module`);
const moduleText = scriptText.slice(0, scriptText.indexOf(PREVIEW_GRID_START));

// Chạy module trong một môi trường mới; document giả chỉ gom chữ của các thẻ <style> module tạo ra
function runFramesModule() {
  const styleElements = [];
  const fakeDocument = {
    head: { append: (...elements) => styleElements.push(...elements) },
    createElement: () => ({ textContent: '', append(textNode) { this.textContent += textNode.textContent; } }),
    createTextNode: (text) => ({ textContent: text }),
    addEventListener() {},
  };
  const context = { document: fakeDocument };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(moduleText, context);
  return { frames: context.Frames, readCss: () => styleElements.map(element => element.textContent).join('\n') };
}

// Tách CSS thành các khối ngoài cùng (luật thường, @media, @keyframes)
function splitTopLevelBlocks(css) {
  const blocks = [];
  let depth = 0;
  let blockStart = 0;
  for (let index = 0; index < css.length; index++) {
    if (css[index] === '{') depth++;
    if (css[index] === '}') {
      depth--;
      if (depth === 0) {
        blocks.push(css.slice(blockStart, index + 1).trim());
        blockStart = index + 1;
      }
    }
  }
  assert.equal(depth, 0, 'unbalanced braces in the preview CSS');
  return blocks;
}

// Giá trị các biến của :root trong preview (khai báo sau đè khai báo trước); giá trị có thể chứa url("data:...;base64,...")
function readRootVariables(blocks) {
  const variables = {};
  for (const block of blocks.filter(text => text.startsWith(':root'))) {
    for (const [, name, value] of block.matchAll(/(--[\w-]+)\s*:\s*((?:"[^"]*"|'[^']*'|[^;}"'])+)/g)) variables[name] = value.trim();
  }
  return variables;
}

const firstRun = runFramesModule();
const frameList = firstRun.frames.LIST;
const moduleBaseCss = firstRun.readCss();
const tintedFrameIds = frameList.filter(frame => frame.tint).map(frame => frame.id);

// CSS chung: mọi khối nói tới .tr-face, kèm biến màu của preview mà các khối đó dùng mà không tự khai báo
const previewBlocks = splitTopLevelBlocks(previewCss);
let faceCss = previewBlocks.filter(block => block.includes('.tr-face') || block.startsWith('@keyframes frS')).join('\n');
assert.ok(faceCss.includes(PREVIEW_SIZE_DECLARATION) && faceCss.includes(PREVIEW_TINT_SELECTOR), 'the .tr-face rules changed: update this tool');
faceCss = faceCss.replace(PREVIEW_SIZE_DECLARATION, '.tr-face{');
// preview đánh dấu khung tô màu nền bằng thuộc tính data-tint; game chỉ ghi data-frame nên chọn theo danh sách khung tint của module
faceCss = faceCss.replaceAll(PREVIEW_TINT_SELECTOR, `.tr-face:is(${tintedFrameIds.map(id => `[data-frame="${id}"]`).join(',')})`);
const usedVariables = new Set([...faceCss.matchAll(/var\((--[\w-]+)/g)].map(match => match[1]));
const declaredVariables = new Set([...faceCss.matchAll(/(--[\w-]+)\s*:/g)].map(match => match[1]));
const rootVariables = readRootVariables(previewBlocks);
const borrowedVariables = [...usedVariables].filter(name => !declaredVariables.has(name)).map(name => {
  assert.ok(rootVariables[name], `the preview does not define ${name}`);
  return `${name}: ${rootVariables[name]};`;
});

fs.writeFileSync(OUT_BASE_CSS, `/* Generated by tools/import-pixel-frames.mjs from docs/frames-preview/preview.html: edit the tool, not this file.
   Khung avatar pixel: .tr-face[data-frame=<id>] > .fr; CSS riêng từng khung ở public/assets/frames/<id>.css. */
.tr-face { ${borrowedVariables.join(' ')} }
${faceCss}
${moduleBaseCss}
`);

fs.mkdirSync(OUT_FRAMES, { recursive: true });
let totalBytes = 0;
for (const { id } of frameList) {
  const run = runFramesModule();
  const cssBefore = run.readCss();
  run.frames.valid(id);
  const frameCss = run.readCss().slice(cssBefore.length).replace(/--fx(\d+)/g, `--fx-${id}-$1`);
  assert.ok(frameCss.includes(`data-frame="${id}"`), `no CSS was made for frame ${id}`);
  fs.writeFileSync(path.join(OUT_FRAMES, `${id}.css`), frameCss);
  totalBytes += frameCss.length;
}
console.log(`${frameList.length} frames, ${(totalBytes / 1024 / 1024).toFixed(2)} MB of frame CSS; tinted: ${tintedFrameIds.length}`);
