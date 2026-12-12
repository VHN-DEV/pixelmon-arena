// Dựng một tầng hang động: vách đá bao quanh các khoang và hành lang tự nhiên (sinh từ seed, cùng seed luôn ra cùng hang),
// lối ra ngoài ở tầng đầu, thang lên xuống giữa các tầng, hồ ngầm hoặc vũng dung nham, tảng đá và pha lê.
// Chỉ có logic, không vẽ: world.js vẽ, cave-builder.test.mjs kiểm tra luôn đi bộ được từ chỗ vào tới thang và lối ra.
import { BLOCKED, TILE, hash2 } from './region-builder.js';

export const CAVE_WIDTH = 48, CAVE_HEIGHT = 36;
// Kiểu hang (region-blueprints.js caves[].theme): sinh cảnh của nền hang (world.js BIOMES) và loại vũng trong hang
export const CAVE_THEMES = {
  rock: { biome: 'cave', pool: TILE.WATER },
  ice: { biome: 'icecave', pool: TILE.WATER },
  magma: { biome: 'magmacave', pool: TILE.LAVA },
};
export const CAVE_WATER_BIOME = 'cavewater';

const BORDER = 2;               // viền vách đá ngoài cùng
const OPEN_CHANCE = 0.56;       // tỉ lệ ô trống lúc đầu, trước khi làm mượt thành khoang
const SMOOTHING_PASSES = 5;
const MIN_OPEN_SHARE = 0.3;     // khoang chính phải rộng ít nhất chừng này phần bản đồ, không thì sinh lại với seed khác
const MAX_ATTEMPTS = 20;
const CLEAR_OF_PATH = 2;        // vũng nước và tảng đá cách đường chính (chỗ vào tới thang) ít nhất chừng này ô
const LAKE_RADIUS = 6, POOL_RADIUS = 3;
const BOULDER_CHANCE = 0.06, CRYSTAL_CHANCE = 0.035;
const FLOOR_SEED_STEP = 7919;   // mỗi tầng một seed riêng
const NEIGHBOURS_4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// cave: { seed, theme, floors, lake } (region-builder.js map.caves); floor: 0 là tầng có lối ra ngoài, càng lớn càng sâu.
// Trả về ô, sinh cảnh từng ô, entry (đứng ở đây khi vào từ ngoài hoặc từ tầng trên xuống), fromBelow (khi leo từ tầng dưới lên).
export function buildCave(cave, floor) {
  const W = CAVE_WIDTH, H = CAVE_HEIGHT;
  const theme = CAVE_THEMES[cave.theme] || CAVE_THEMES.rock;
  let seed = cave.seed + floor * FLOOR_SEED_STEP, open = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !open; attempt++, seed++) open = carveChambers(W, H, seed);
  const idx = (x, y) => y * W + x;
  const tiles = new Uint8Array(W * H).fill(TILE.CAVE_WALL);
  for (let i = 0; i < W * H; i++) if (open[i]) tiles[i] = TILE.GRASS;   // nền hang là ô đi được thường; world.js vẽ theo sinh cảnh
  const isOpen = (x, y) => x >= 0 && y >= 0 && x < W && y < H && tiles[idx(x, y)] === TILE.GRASS;

  // chỗ vào: tầng đầu có lối ra ở mép dưới, hành lang nối thẳng lên khoang chính; tầng sâu hơn có thang leo lên tầng trên
  let entry;
  if (floor === 0) {
    // cột (rộng 2 ô) mà khoang chính xuống thấp nhất, gần giữa nhất
    const exitY = H - BORDER - 1;
    let exitX = -1, lowestY = -1, bestScore = -Infinity;
    for (let x = BORDER + 1; x < W - BORDER; x++) {
      for (let y = exitY - 1; y > BORDER; y--) {
        if (!isOpen(x, y) || !isOpen(x - 1, y)) continue;
        const score = y * W - Math.abs(x - W / 2);
        if (score > bestScore) { bestScore = score; exitX = x; lowestY = y; }
        break;
      }
    }
    for (let y = lowestY + 1; y < exitY; y++) { tiles[idx(exitX, y)] = TILE.GRASS; tiles[idx(exitX - 1, y)] = TILE.GRASS; }
    tiles[idx(exitX, exitY)] = TILE.CAVE; tiles[idx(exitX - 1, exitY)] = TILE.CAVE;
    entry = { x: exitX, y: exitY - 1 };
  } else {
    const ladder = pickLadderSpot(tiles, W, H, isOpen, (x, y) => hash2(x, y, seed + 5));
    tiles[idx(ladder.x, ladder.y)] = TILE.LADDER_UP;
    entry = { x: ladder.x, y: ladder.y + 1 };
  }

  // thang xuống tầng dưới: chỗ xa chỗ vào nhất, để phải đi hết hang
  let fromBelow = null, path = [idx(entry.x, entry.y)];
  if (floor < cave.floors - 1) {
    const distance = walkDistances(tiles, W, H, [idx(entry.x, entry.y)]);
    const ladder = pickLadderSpot(tiles, W, H, isOpen, (x, y) => distance[idx(x, y)]);
    tiles[idx(ladder.x, ladder.y)] = TILE.LADDER_DOWN;
    fromBelow = { x: ladder.x, y: ladder.y + 1 };
    path = shortestPath(tiles, W, H, idx(entry.x, entry.y), idx(fromBelow.x, fromBelow.y));
  }

  // hồ ngầm (hang có hồ) hoặc vũng dung nham (hang núi lửa), luôn tránh xa đường chính để không chặn lối đi bộ
  const clearance = walkDistances(tiles, W, H, path, true);
  const roomy = (i) => tiles[i] === TILE.GRASS && clearance[i] > CLEAR_OF_PATH;
  if (cave.lake) addPool(tiles, W, H, clearance, roomy, theme.pool, LAKE_RADIUS, seed + 11);
  if (theme.pool === TILE.LAVA) {
    addPool(tiles, W, H, clearance, roomy, TILE.LAVA, POOL_RADIUS, seed + 13);
    addPool(tiles, W, H, clearance, roomy, TILE.LAVA, POOL_RADIUS, seed + 17);
  }
  // tảng đá và pha lê nép sát vách
  for (let y = BORDER; y < H - BORDER; y++) for (let x = BORDER; x < W - BORDER; x++) {
    const i = idx(x, y);
    if (!roomy(i) || !NEIGHBOURS_4.some(([dx, dy]) => tiles[idx(x + dx, y + dy)] === TILE.CAVE_WALL)) continue;
    const roll = hash2(x, y, seed + 23);
    if (roll < BOULDER_CHANCE) tiles[i] = TILE.BOULDER;
    else if (roll < BOULDER_CHANCE + CRYSTAL_CHANCE && theme.pool !== TILE.LAVA) tiles[i] = TILE.CRYSTAL;
  }

  const biome = Array.from(tiles, t => (t === TILE.WATER ? CAVE_WATER_BIOME : theme.biome));
  return { W, H, tiles, biome, entry, fromBelow };
}

// Hang tự nhiên bằng automat tế bào: ô trống ngẫu nhiên, làm mượt vài lượt (ô nhiều vách quanh thành vách, ít vách thành trống),
// rồi chỉ giữ khoang lớn nhất. Trả về mảng ô trống (1/0), hoặc null nếu khoang chính quá nhỏ.
function carveChambers(W, H, seed) {
  const inside = (x, y) => x >= BORDER && y >= BORDER && x < W - BORDER && y < H - BORDER;
  let open = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) open[y * W + x] = inside(x, y) && hash2(x, y, seed) < OPEN_CHANCE ? 1 : 0;
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    const next = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      let walls = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !open[(y + dy) * W + x + dx]) walls++;
      next[y * W + x] = walls > 4 ? 0 : walls < 4 ? 1 : open[y * W + x];
    }
    open = next;
  }
  // khoang lớn nhất
  const region = new Int32Array(W * H).fill(-1);
  let best = -1, bestSize = 0;
  for (let start = 0; start < W * H; start++) {
    if (!open[start] || region[start] !== -1) continue;
    const stack = [start];
    let size = 0;
    region[start] = start;
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i - x) / W;
      size++;
      for (const [dx, dy] of NEIGHBOURS_4) {
        const n = (y + dy) * W + x + dx;
        if (open[n] && region[n] === -1) { region[n] = start; stack.push(n); }
      }
    }
    if (size > bestSize) { bestSize = size; best = start; }
  }
  if (bestSize < W * H * MIN_OPEN_SHARE) return null;
  for (let i = 0; i < W * H; i++) open[i] = region[i] === best ? 1 : 0;
  return open;
}

// Chỗ đặt thang: ô trống có ô trống ngay dưới (đứng đó khi tới) và vách ngay trên (thang dựa vách); chọn ô có score lớn nhất
function pickLadderSpot(tiles, W, H, isOpen, score) {
  let best = null, bestScore = -Infinity;
  for (let y = BORDER + 1; y < H - BORDER - 1; y++) for (let x = BORDER; x < W - BORDER; x++) {
    if (!isOpen(x, y) || !isOpen(x, y + 1) || tiles[(y - 1) * W + x] !== TILE.CAVE_WALL) continue;
    const s = score(x, y);
    if (s > bestScore && s !== Infinity) { bestScore = s; best = { x, y }; }
  }
  return best;
}

// Số bước đi bộ từ các ô starts tới mọi ô (ô không tới được: Infinity). throughAll: tính cả qua ô không đi được (đo khoảng cách thuần)
function walkDistances(tiles, W, H, starts, throughAll = false) {
  const distance = new Float64Array(W * H).fill(Infinity);
  const queue = [...starts];
  for (const i of starts) distance[i] = 0;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head], x = i % W, y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS_4) {
      const nx = x + dx, ny = y + dy, n = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || distance[n] !== Infinity) continue;
      if (!throughAll && BLOCKED.has(tiles[n])) continue;
      distance[n] = distance[i] + 1;
      queue.push(n);
    }
  }
  return distance;
}

// Các ô trên một đường đi bộ ngắn nhất từ from tới to
function shortestPath(tiles, W, H, from, to) {
  const distance = walkDistances(tiles, W, H, [to]);
  const path = [from];
  for (let i = from; i !== to;) {
    const x = i % W, y = (i - x) / W;
    i = NEIGHBOURS_4.map(([dx, dy]) => (y + dy) * W + x + dx).find(n => distance[n] === distance[i] - 1);
    path.push(i);
  }
  return path;
}

// Một vũng (nước hoặc dung nham) quanh ô rộng rãi nhất, mép lượn theo nhiễu
function addPool(tiles, W, H, clearance, roomy, poolTile, radius, seed) {
  let center = -1;
  for (let i = 0; i < W * H; i++) if (roomy(i) && (center === -1 || clearance[i] + hash2(i, 0, seed) > clearance[center] + hash2(center, 0, seed))) center = i;
  if (center === -1) return;
  const cx = center % W, cy = (center - cx) / W;
  for (let y = cy - radius; y <= cy + radius; y++) for (let x = cx - radius; x <= cx + radius; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const i = y * W + x, reach = radius * (0.7 + 0.5 * hash2(x >> 1, y >> 1, seed));
    if (roomy(i) && Math.hypot(x - cx, y - cy) <= reach) tiles[i] = poolTile;
  }
}
