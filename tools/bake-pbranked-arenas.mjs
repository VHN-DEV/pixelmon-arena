// Chụp các sàn đấu 2D của pbranked thành ảnh nền cho trận đấu của game.
// Sàn của pbranked không có file ảnh: engine của họ (docs/pbranked/engine.bundle.js) vẽ từng sàn bằng code.
// Công cụ này chạy chính engine đó trong Edge/Chrome không giao diện, dựng một trận giả cho mỗi sàn,
// ẩn trainer và Pokémon của họ, đặt camera cho sân của họ vừa khung sân 900x560 của game rồi lưu
// public/assets/arenas/<key>.webp (1800x1120, gấp đôi để nét trên màn hình mật độ cao).
//
// Chạy từ thư mục gốc dự án: node tools/bake-pbranked-arenas.mjs [key ...]
// Biến môi trường BROWSER_PATH: đường dẫn tới msedge/chrome nếu không nằm ở chỗ mặc định.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'docs/pbranked');
const OUTPUT_DIR = path.join(ROOT, 'public/assets/arenas');
const SERVER_PORT = 5198;
const DEBUG_PORT = 9338;
// Kích thước ảnh = sân của game (900x560) nhân 2
const OUTPUT_WIDTH = 1800;
const OUTPUT_HEIGHT = 1120;
// Lề quanh sân của pbranked được giữ lại trong khung (đơn vị: pixel thế giới của pbranked),
// để thấy viền đường đá / hàng rào bao quanh sân
const SIDE_MARGIN = 15;
const WEBP_QUALITY = 0.9;

const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const CONTENT_TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.html': 'text/html' };

function findBrowser() {
  const browserPath = BROWSER_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (!browserPath) throw new Error('Không tìm thấy Edge/Chrome. Đặt BROWSER_PATH tới file chạy của trình duyệt.');
  return browserPath;
}

// Máy chủ tĩnh chỉ đọc cho thư mục pbranked: engine của họ tải tài nguyên theo đường dẫn tính từ gốc trang
function startSourceServer() {
  const server = http.createServer((request, response) => {
    const urlPath = decodeURIComponent(request.url.split('?')[0]);
    if (urlPath === '/bake.html') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><body></body>');
      return;
    }
    const filePath = path.join(SOURCE_DIR, urlPath);
    if (!filePath.startsWith(SOURCE_DIR)) {
      response.writeHead(403);
      response.end();
      return;
    }
    fs.readFile(filePath, (error, data) => {
      // Bản tải pbranked thiếu một số file phụ (portrait, NPC...): engine tự bỏ qua khi gặp 404
      if (error) {
        response.writeHead(404);
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': CONTENT_TYPES[path.extname(filePath)] || 'application/octet-stream' });
      response.end(data);
    });
  });
  return new Promise((resolve) => server.listen(SERVER_PORT, () => resolve(server)));
}

// Kết nối DevTools Protocol tới tab đầu tiên của trình duyệt
async function connectToBrowser(browserProcess) {
  for (let attempt = 0; attempt < 40; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    try {
      const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
      const page = targets.find((target) => target.type === 'page');
      if (!page) continue;
      const socket = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
      return createDevtoolsClient(socket);
    } catch {
      // Trình duyệt chưa mở xong cổng debug: thử lại
    }
  }
  browserProcess.kill();
  throw new Error(`Không kết nối được tới trình duyệt qua cổng ${DEBUG_PORT}`);
}

function createDevtoolsClient(socket) {
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    const details = reply.result?.exceptionDetails;
    if (details) throw new Error(details.exception?.description || details.text);
    return reply.result.result.value;
  };
  return { send, evaluate, close: () => socket.close() };
}

// Chạy trong trang: nạp engine, tạo trận giả và trả về ảnh WebP (base64) của một sàn
const PAGE_SETUP = `(async () => {
  const engine = await import('/engine.bundle.js');
  const species = engine.ROSTER.slice(0, 2);
  window.bakeAssets = await engine.loadRankedAssets(species);
  await engine.loadTrainers(['red', 'blue']);
  window.bakeEngine = engine;
  window.bakeSpecies = species;
  return engine.ARENAS.map((arena) => arena.key);
})()`;

function bakeArenaScript(arenaKey) {
  return `(async () => {
    const engine = window.bakeEngine, species = window.bakeSpecies;
    await engine.loadArena(${JSON.stringify(arenaKey)});
    const teams = [{ name: 'A', trainer: 'red', mons: [species[0]] }, { name: 'B', trainer: 'blue', mons: [species[1]] }];
    const battle = engine.createBattle(window.bakeAssets, 1, teams, ${JSON.stringify(arenaKey)});
    // createBattle lặng lẽ thay sàn không hợp lệ bằng sàn mặc định: báo lỗi thay vì lưu nhầm ảnh
    if (battle.theme !== ${JSON.stringify(arenaKey)}) throw new Error('engine dùng sàn ' + battle.theme);
    // Cho cảnh chạy vài khung để hiệu ứng nền (lá rơi, tia nắng...) bắt đầu xuất hiện
    for (let frame = 0; frame < 30; frame++) battle.step();
    for (const fighter of battle.fighters) if (fighter) fighter.hidden = true;
    // Game tự vẽ trainer của mình: đẩy trainer của pbranked ra ngoài khung hình
    for (const team of battle.teams) if (team.tr) Object.assign(team.tr, { x: -5000, y: -5000 });
    Object.assign(engine.LAYOUT, { W: ${OUTPUT_WIDTH}, H: ${OUTPUT_HEIGHT} });
    const canvas = document.createElement('canvas');
    const drawView = engine.makeView(canvas, battle, { hud: false });
    // Mỗi sàn pbranked có kích thước sân riêng (440x200 tới 800x400): thu phóng sao cho cả sân lọt khung
    const zoom = Math.min(${OUTPUT_WIDTH} / (battle.W + ${SIDE_MARGIN * 2}), ${OUTPUT_HEIGHT} / (battle.H + ${SIDE_MARGIN * 2}));
    Object.assign(battle.cam, { x: battle.W / 2, y: battle.H / 2, zoom, z: zoom, ox: 0, oy: 0, trauma: 0, punch: 0 });
    drawView();
    return { field: [battle.W, battle.H], webp: canvas.toDataURL('image/webp', ${WEBP_QUALITY}).split(',')[1] };
  })()`;
}

async function main() {
  if (!fs.existsSync(path.join(SOURCE_DIR, 'engine.bundle.js'))) throw new Error(`Thiếu ${SOURCE_DIR}/engine.bundle.js (bản tải pbranked)`);
  const requestedKeys = process.argv.slice(2);
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const server = await startSourceServer();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-arenas-'));
  const browserProcess = spawn(findBrowser(), [
    '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profileDir}`, 'about:blank',
  ]);
  const devtools = await connectToBrowser(browserProcess);
  const failures = [];
  try {
    await devtools.send('Page.navigate', { url: `http://localhost:${SERVER_PORT}/bake.html` });
    await new Promise((resolve) => setTimeout(resolve, 800));
    const allKeys = await devtools.evaluate(PAGE_SETUP);
    const arenaKeys = requestedKeys.length ? requestedKeys : allKeys;
    for (const arenaKey of arenaKeys) {
      try {
        const { field, webp } = await devtools.evaluate(bakeArenaScript(arenaKey));
        const outputPath = path.join(OUTPUT_DIR, `${arenaKey}.webp`);
        fs.writeFileSync(outputPath, Buffer.from(webp, 'base64'));
        console.log(`${arenaKey}: sân ${field.join('x')} -> ${path.relative(ROOT, outputPath)} (${Math.round(fs.statSync(outputPath).size / 1024)} KB)`);
      } catch (error) {
        failures.push(arenaKey);
        console.error(`${arenaKey}: lỗi khi chụp - ${error.message.split('\n')[0]}`);
      }
    }
  } finally {
    devtools.close();
    browserProcess.kill();
    server.close();
  }
  if (failures.length) {
    console.error(`Không chụp được ${failures.length} sàn: ${failures.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
