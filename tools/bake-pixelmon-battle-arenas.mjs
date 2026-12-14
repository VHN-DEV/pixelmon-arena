// Chụp các sàn đấu 2D của pixelmon-battle thành ảnh nền cho trận đấu của game.
// Sàn của pixelmon-battle không có file ảnh: engine của họ (tools/pixelmon-battle-source/engine.bundle.js) vẽ từng sàn bằng code.
// Công cụ này chạy chính engine đó trong Edge/Chrome không giao diện, dựng một trận giả cho mỗi sàn,
// ẩn trainer và Pokémon của họ, đặt camera cho sân của họ vừa khung sân 900x560 của game rồi lưu
// public/assets/arenas/<key>.webp (1800x1120, gấp đôi để nét trên màn hình mật độ cao).
// Đá và thùng gỗ nằm trong vùng đấu được tách khỏi ảnh nền thành hình riêng (public/assets/arenas/props/) để game
// tự vẽ, cho chúng chặn đòn và vỡ được; vị trí của chúng (và của vũng nước) ghi vào src/data/arenas/pixelmon-battle-arena-props.js.
//
// Chạy từ thư mục gốc dự án: node tools/bake-pixelmon-battle-arenas.mjs [key ...]
// Biến môi trường BROWSER_PATH: đường dẫn tới msedge/chrome nếu không nằm ở chỗ mặc định.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
// Chỉ chứa những file engine tải khi chụp (dùng chung với tools/import-pixelmon-battle.mjs), không phải cả bản tải pixelmon-battle
const SOURCE_DIR = path.join(ROOT, 'tools/pixelmon-battle-source');
const OUTPUT_DIR = path.join(ROOT, 'public/assets/arenas');
const PROPS_DIR = path.join(OUTPUT_DIR, 'props');
const PROPS_URL = 'assets/arenas/props';
const PROPS_DATA_FILE = path.join(ROOT, 'src/data/arenas/pixelmon-battle-arena-props.js');
const PROPS_DATA_PREFIX = 'PG.PIXELMON_BATTLE_ARENA_PROPS = ';
const SERVER_PORT = 5198;
const DEBUG_PORT = 9338;
// Kích thước ảnh = sân của game (900x560) nhân 2
const OUTPUT_WIDTH = 1800;
const OUTPUT_HEIGHT = 1120;
const IMAGE_PX_PER_GAME_UNIT = 2;   // ảnh 1800x1120 phủ sân 900x560 của game
// Lề quanh sân của pixelmon-battle được giữ lại trong khung (đơn vị: pixel thế giới của pixelmon-battle),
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

// Máy chủ tĩnh chỉ đọc cho thư mục pixelmon-battle: engine của họ tải tài nguyên theo đường dẫn tính từ gốc trang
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
      // Bản tải pixelmon-battle thiếu một số file phụ (portrait, NPC...): engine tự bỏ qua khi gặp 404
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

// Chạy trong trang (chèn vào bằng toString, nên chỉ được dùng tham số của nó): tách các vật thể nằm trong vùng đấu
// khỏi cảnh pixelmon-battle. Trả về danh sách vật thể theo toạ độ sân của game, hình cắt sát và mã hoá PNG base64.
function extractPropsInPage(battle, arenaKey, scale, gameWidth, gameHeight) {
  const toGame = (x, y) => ({ x: gameWidth / 2 + (x - battle.W / 2) * scale, y: gameHeight / 2 + (y - battle.H / 2) * scale });
  // Vẽ vật thể bằng chính hàm vẽ của pixelmon-battle lên canvas riêng rồi cắt sát phần có hình; điểm neo là chân vật thể
  const capture = (draw, x, y) => {
    const size = 200, anchorX = 100, anchorY = 150;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const g = canvas.getContext('2d');
    g.translate(anchorX - x, anchorY - y);
    draw(g);
    const pixels = g.getImageData(0, 0, size, size).data;
    let minX = size, minY = size, maxX = -1, maxY = -1;
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        if (!pixels[(py * size + px) * 4 + 3]) continue;
        minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
    }
    if (maxX < 0) throw new Error('vật thể không vẽ ra pixel nào');
    const width = maxX - minX + 1, height = maxY - minY + 1;
    const crop = document.createElement('canvas');
    crop.width = width; crop.height = height;
    crop.getContext('2d').drawImage(canvas, minX, minY, width, height, 0, 0, width, height);
    return { png: crop.toDataURL('image/png').split(',')[1], ox: (anchorX - minX) * scale, oy: (anchorY - minY) * scale, w: width * scale, h: height * scale };
  };
  const props = [];
  if (arenaKey === 'silverconf') {
    const arena = battle.silverconf, realFx = arena.test;
    arena.rocks.forEach((rock, index) => {
      const sprite = capture((g) => arena.drawRock(g, 0, index), rock.x, rock.y);
      arena.test = { heat: 0, broken: new Set([index]) };   // hình đá đã vỡ của pixelmon-battle
      const rubble = capture((g) => arena.drawRock(g, 0, index), rock.x, rock.y);
      arena.test = realFx;
      props.push(Object.assign({ kind: 'rock', r: rock.r * scale, sprite, rubble }, toGame(rock.x, rock.y)));
    });
    arena.rocks = [];
  }
  if (arenaKey === 'stadium') {
    for (const crate of battle.props.crates) {
      const sprite = capture((g) => battle.props.draw(g, [crate]), crate.x, crate.y);
      props.push(Object.assign({ kind: 'crate', r: sprite.w * 0.45, sprite }, toGame(crate.x, crate.y)));
    }
    battle.props.crates = [];
  }
  if (arenaKey === 'stevencave') {
    // vũng nước giữ nguyên trong ảnh: game chỉ cần vị trí để đóng băng / làm nhiễm điện
    for (const puddle of battle.cave.puddles) {
      props.push(Object.assign({ kind: 'pool', painted: true, r: puddle.rx * scale, ry: puddle.ry * scale }, toGame(puddle.x, puddle.y)));
    }
  }
  return props;
}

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
    // Game tự vẽ trainer của mình: đẩy trainer của pixelmon-battle ra ngoài khung hình
    for (const team of battle.teams) if (team.tr) Object.assign(team.tr, { x: -5000, y: -5000 });
    Object.assign(engine.LAYOUT, { W: ${OUTPUT_WIDTH}, H: ${OUTPUT_HEIGHT} });
    const canvas = document.createElement('canvas');
    const drawView = engine.makeView(canvas, battle, { hud: false });
    // Mỗi sàn pixelmon-battle có kích thước sân riêng (440x200 tới 800x400): thu phóng sao cho cả sân lọt khung
    const zoom = Math.min(${OUTPUT_WIDTH} / (battle.W + ${SIDE_MARGIN * 2}), ${OUTPUT_HEIGHT} / (battle.H + ${SIDE_MARGIN * 2}));
    Object.assign(battle.cam, { x: battle.W / 2, y: battle.H / 2, zoom, z: zoom, ox: 0, oy: 0, trauma: 0, punch: 0 });
    const props = (${extractPropsInPage.toString()})(battle, ${JSON.stringify(arenaKey)}, zoom / ${IMAGE_PX_PER_GAME_UNIT}, ${OUTPUT_WIDTH / IMAGE_PX_PER_GAME_UNIT}, ${OUTPUT_HEIGHT / IMAGE_PX_PER_GAME_UNIT});
    drawView();
    return { field: [battle.W, battle.H], webp: canvas.toDataURL('image/webp', ${WEBP_QUALITY}).split(',')[1], props };
  })()`;
}

// Dữ liệu vật thể đã ghi từ lần chụp trước: chụp lại vài sàn thì giữ nguyên phần của các sàn khác
function readArenaProps() {
  if (!fs.existsSync(PROPS_DATA_FILE)) return {};
  const source = fs.readFileSync(PROPS_DATA_FILE, 'utf8');
  const start = source.indexOf(PROPS_DATA_PREFIX);
  if (start < 0) throw new Error(`${PROPS_DATA_FILE} không có dòng ${PROPS_DATA_PREFIX}`);
  return JSON.parse(source.slice(start + PROPS_DATA_PREFIX.length, source.lastIndexOf(';')));
}

function writeArenaProps(arenaProps) {
  const roundNumbers = (key, value) => (typeof value === 'number' ? Math.round(value * 10) / 10 : value);
  const sortedProps = Object.fromEntries(Object.keys(arenaProps).sort().map((key) => [key, arenaProps[key]]));
  fs.mkdirSync(path.dirname(PROPS_DATA_FILE), { recursive: true });
  fs.writeFileSync(PROPS_DATA_FILE, [
    '// Sinh tự động bởi tools/bake-pixelmon-battle-arenas.mjs: đừng sửa tay, chạy lại công cụ.',
    '// Vật thể trong vùng đấu của các sàn pixelmon-battle, theo toạ độ sân 900x560 của game: đá và thùng gỗ (game tự vẽ bằng',
    '// sprite, chặn đòn, vỡ được) và vũng nước đã có trong ảnh nền (painted: game chỉ phủ lớp băng / điện lên).',
    '// sprite / rubble: ảnh cắt sát, vẽ tại (x - ox, y - oy) với kích thước w x h.',
    `${PROPS_DATA_PREFIX}${JSON.stringify(sortedProps, roundNumbers, 2)};`,
    '',
  ].join('\n'));
}

// Lưu hình của từng vật thể thành file PNG và thay dữ liệu ảnh bằng đường dẫn
function saveProps(arenaKey, props) {
  fs.mkdirSync(PROPS_DIR, { recursive: true });
  return props.map((prop, index) => {
    const saved = Object.assign({}, prop);
    for (const part of ['sprite', 'rubble']) {
      if (!prop[part]) continue;
      const { png, ...placement } = prop[part];
      const fileName = `${arenaKey}-${prop.kind}-${index}${part === 'rubble' ? '-rubble' : ''}.png`;
      fs.writeFileSync(path.join(PROPS_DIR, fileName), Buffer.from(png, 'base64'));
      saved[part] = Object.assign({ src: `${PROPS_URL}/${fileName}` }, placement);
    }
    return saved;
  });
}

async function main() {
  if (!fs.existsSync(path.join(SOURCE_DIR, 'engine.bundle.js'))) throw new Error(`Thiếu ${SOURCE_DIR}/engine.bundle.js (bản tải pixelmon-battle)`);
  const requestedKeys = process.argv.slice(2);
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const server = await startSourceServer();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-arenas-'));
  const browserProcess = spawn(findBrowser(), [
    '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profileDir}`, 'about:blank',
  ]);
  const devtools = await connectToBrowser(browserProcess);
  const failures = [];
  const arenaProps = readArenaProps();
  try {
    await devtools.send('Page.navigate', { url: `http://localhost:${SERVER_PORT}/bake.html` });
    await new Promise((resolve) => setTimeout(resolve, 800));
    const allKeys = await devtools.evaluate(PAGE_SETUP);
    const arenaKeys = requestedKeys.length ? requestedKeys : allKeys;
    for (const arenaKey of arenaKeys) {
      try {
        const { field, webp, props } = await devtools.evaluate(bakeArenaScript(arenaKey));
        const outputPath = path.join(OUTPUT_DIR, `${arenaKey}.webp`);
        fs.writeFileSync(outputPath, Buffer.from(webp, 'base64'));
        if (props.length) arenaProps[arenaKey] = saveProps(arenaKey, props);
        else delete arenaProps[arenaKey];
        const propNote = props.length ? `, ${props.length} vật thể` : '';
        console.log(`${arenaKey}: sân ${field.join('x')} -> ${path.relative(ROOT, outputPath)} (${Math.round(fs.statSync(outputPath).size / 1024)} KB${propNote})`);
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
  writeArenaProps(arenaProps);
  if (failures.length) {
    console.error(`Không chụp được ${failures.length} sàn: ${failures.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
