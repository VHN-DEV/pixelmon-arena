// Dựng bản đồ một vùng từ bản thiết kế vẽ tay (region-blueprints.js): mỗi ký tự là một khối CELL x CELL ô mang một sinh cảnh,
// code điền chi tiết (mép sinh cảnh uốn lượn, cỏ cao, cây, đá, vách núi, dung nham), dựng thị trấn rồi nối chúng bằng đường đi.
// Chỉ có logic, không vẽ: world.js vẽ, region-builder.test.mjs kiểm tra mọi cửa đều đi bộ tới được từ nhà.

export const TILE = {
  WATER: 0, SAND: 1, GRASS: 2, TALL: 3, TREE: 4, ROCK: 5, BOULDER: 6,
  PATH: 7, TOWN: 8, BUILDING: 9, DOOR_CENTER: 10, DOOR_GYM: 11, BRIDGE: 12, DOOR_MART: 13, DOOR_LEAGUE: 14,
  LAVA: 15, MARSH: 16, CLIFF: 17,
  // hang động (cave-builder.js): CAVE là miệng hang ngoài trời và lối ra trong hang, CAVE_WALL vách hang, CRYSTAL khối pha lê
  CAVE: 18, CAVE_WALL: 19, LADDER_DOWN: 20, LADDER_UP: 21, CRYSTAL: 22,
  DOOR_HOUSE: 23,
};
export const DOORS = new Set([TILE.DOOR_CENTER, TILE.DOOR_GYM, TILE.DOOR_MART, TILE.DOOR_LEAGUE, TILE.DOOR_HOUSE]);
// Không đi bộ qua được; nước thì bơi qua được khi có Pokémon biết Swim (World.walkable)
export const BLOCKED = new Set([TILE.WATER, TILE.TREE, TILE.BOULDER, TILE.BUILDING, TILE.LAVA, TILE.CLIFF, TILE.CAVE_WALL, TILE.CRYSTAL]);

export const CELL = 4;
// Ký tự bản thiết kế -> sinh cảnh. '^' và 'A' là đỉnh núi (phần lớn là vách đá) của núi đá và núi tuyết.
export const BIOME_OF_CODE = {
  '~': 'ocean', '=': 'water', s: 'sand', '.': 'grass', f: 'forest', F: 'deepforest',
  m: 'rock', '^': 'rock', '*': 'snow', A: 'snow', d: 'desert', w: 'swamp', v: 'volcano',
};
// Ký tự đánh dấu tâm thị trấn (ô đó là đồng cỏ): H nhà, L Liên đoàn, thị trấn gym thứ i là GYM_MARKERS[i]
export const GYM_MARKERS = '0123456789JKNPQR';
export const HOME_MARKER = 'H';
export const LEAGUE_MARKER = 'L';

// Số ô chắn đường của mỗi loại nhà (rộng, cao); cửa ở giữa hàng dưới cùng. Sprite trong overworld-tiles.js vẽ khớp đúng chừng này ô.
export const BUILDING_FOOTPRINT = { center: [3, 3], mart: [3, 3], gym: [4, 4], league: [5, 5], house: [3, 3] };
const DOOR_OF_BUILDING = { center: TILE.DOOR_CENTER, mart: TILE.DOOR_MART, gym: TILE.DOOR_GYM, league: TILE.DOOR_LEAGUE, house: TILE.DOOR_HOUSE };

// Kích thước thị trấn (ô) và chỗ đặt từng nhà, tính từ tâm thị trấn. Hàng ngang qua tâm luôn để trống làm phố chính.
const TOWN_LAYOUTS = {
  home: { w: 16, h: 11, buildings: [['center', -2, -4], ['mart', 3, -4], ['house', -7, -4], ['house', -7, 1], ['house', 3, 1]] },
  gym: { w: 14, h: 11, buildings: [['center', -6, -4], ['mart', -6, 1], ['gym', 1, -4], ['house', -2, 1], ['house', 2, 1]] },
  league: { w: 16, h: 11, buildings: [['center', -7, -4], ['mart', -7, 1], ['league', 0, -5]] },
};
const MAIN_STREET_ROWS = 2;     // phố chính rộng chừng này hàng, hàng dưới cùng đi qua tâm thị trấn
// Người chơi bắt đầu (và về lại khi thua) ở ô này so với tâm thị trấn nhà
export const HOME_SPAWN_OFFSET = { x: 0, y: 3 };

const BORDER = 2;               // viền ngoài cùng bản đồ: cây hoặc vách đá để không đi ra ngoài
const TOWN_SURROUNDINGS = 6;    // xét sinh cảnh trong chừng này ô quanh thị trấn để biết thị trấn nằm giữa vùng nào
const OPEN_WATER_BIOMES = new Set(['ocean', 'water']);
const EDGE_WARP = 7;            // biên độ (ô) uốn mép giữa các khối sinh cảnh để không lộ lưới 4x4
const ROCKY_BIOMES = new Set(['rock', 'snow', 'volcano', 'desert']);   // viền bản đồ ở đây là vách đá thay vì cây
const CAVE_SEED_STEP = 131;     // mỗi hang một seed riêng theo ký hiệu của nó

// Chi phí đi qua từng loại ô khi vạch đường nối hai thị trấn: đường mòn ưu tiên cỏ, vòng qua rừng, chỉ bắc cầu hay xẻ núi khi phải.
const ROUTE_COST = {
  [TILE.PATH]: 1, [TILE.BRIDGE]: 1, [TILE.TOWN]: 1, [TILE.GRASS]: 3, [TILE.SAND]: 3, [TILE.TALL]: 4, [TILE.ROCK]: 4,
  [TILE.TREE]: 7, [TILE.MARSH]: 7, [TILE.BOULDER]: 8, [TILE.WATER]: 12, [TILE.CLIFF]: 30, [TILE.LAVA]: 60,
};
const ROUTE_WIGGLE = 8;         // chi phí cộng thêm theo nhiễu mượt: đường men theo chỗ nhiễu thấp nên uốn lượn thay vì thẳng tắp

export function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function valueNoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y, seed) {
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < 4; o++) {
    v += amp * valueNoise(x * f, y * f, seed + o * 101);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return v / norm;
}

// Một ô trong khối sinh cảnh code. Các ngưỡng nhiễu quyết định mật độ: dense = cụm cây, patch = bãi cỏ cao,
// ridge = vách đá / hồ dung nham / vũng lầy, scatter = vật lẻ tẻ (cây cọ, tảng đá, xương rồng).
function fillTile(code, x, y, seed) {
  const dense = fbm(x / 5, y / 5, seed + 900);
  const patch = fbm(x / 4, y / 4, seed + 300);
  const ridge = fbm(x / 6, y / 6, seed + 700);
  const scatter = hash2(x, y, seed);
  switch (code) {
    case '~': case '=': return TILE.WATER;
    case 's': return scatter > 0.97 ? TILE.TREE : TILE.SAND;
    case 'f': return dense > 0.5 ? TILE.TREE : patch > 0.5 ? TILE.TALL : TILE.GRASS;
    case 'F': return dense > 0.4 ? TILE.TREE : TILE.TALL;
    case 'm': return ridge > 0.66 ? TILE.CLIFF : scatter > 0.985 ? TILE.TREE : scatter > 0.94 ? TILE.BOULDER : TILE.ROCK;
    case '^': return ridge > 0.42 ? TILE.CLIFF : TILE.ROCK;
    case '*': return dense > 0.62 ? TILE.TREE : patch > 0.64 ? TILE.TALL : TILE.GRASS;
    case 'A': return ridge > 0.42 ? TILE.CLIFF : TILE.GRASS;
    case 'd': return scatter > 0.975 ? TILE.TREE : scatter > 0.95 ? TILE.BOULDER : patch > 0.68 ? TILE.TALL : TILE.SAND;
    case 'w': return ridge > 0.56 ? TILE.MARSH : patch > 0.45 ? TILE.TALL : scatter > 0.95 ? TILE.TREE : TILE.GRASS;
    case 'v': return ridge > 0.64 ? TILE.LAVA : ridge < 0.32 ? TILE.CLIFF : scatter > 0.985 ? TILE.TREE : scatter > 0.95 ? TILE.BOULDER : TILE.GRASS;
    default: return patch > 0.6 ? TILE.TALL : scatter > 0.985 ? TILE.TREE : TILE.GRASS;   // '.' đồng cỏ, và ô đánh dấu thị trấn
  }
}

// Ký tự biome ở khối (cx, cy), kẹp vào trong bản thiết kế; ô đánh dấu thị trấn tính là đồng cỏ
function codeAt(rows, cx, cy) {
  const row = rows[Math.min(rows.length - 1, Math.max(0, cy))];
  const code = row[Math.min(row.length - 1, Math.max(0, cx))];
  return code in BIOME_OF_CODE ? code : '.';
}

function findMarkers(rows) {
  const markers = {};
  rows.forEach((row, cy) => [...row].forEach((code, cx) => {
    if (!(code in BIOME_OF_CODE)) markers[code] = { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 };
  }));
  return markers;
}

// region: { seed, home, leagueTown, gyms: [{ city }] } (PG.REGIONS); blueprint: { rows, routes } (region-blueprints.js)
export function buildRegion(region, blueprint) {
  const { rows } = blueprint;
  const caves = blueprint.caves || {};
  // khối có ký hiệu miệng hang mang sinh cảnh quanh hang (caves[].code), không thành đồng cỏ như khối thị trấn
  const terrainRows = rows.map(row => [...row].map(code => (caves[code] ? caves[code].code : code)).join(''));
  const W = rows[0].length * CELL, H = rows.length * CELL, seed = region.seed;
  const map = { W, H, tiles: new Uint8Array(W * H), biome: new Array(W * H), towns: [], buildings: [], gymSpots: [] };
  const idx = (x, y) => y * W + x;
  const inside = (x, y) => x >= BORDER && y >= BORDER && x < W - BORDER && y < H - BORDER;
  const tileAt = (x, y) => map.tiles[idx(x, y)];
  const setTile = (x, y, t) => { map.tiles[idx(x, y)] = t; };

  // 1. địa hình: khối sinh cảnh có mép uốn lượn, chi tiết theo nhiễu
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const warpX = (fbm(x / 11, y / 11, seed + 11) - 0.5) * EDGE_WARP, warpY = (fbm(x / 11, y / 11, seed + 23) - 0.5) * EDGE_WARP;
      const code = codeAt(terrainRows, Math.floor((x + warpX) / CELL), Math.floor((y + warpY) / CELL));
      map.biome[idx(x, y)] = BIOME_OF_CODE[code];
      setTile(x, y, fillTile(code, x, y, seed));
    }
  }
  // 2. đất liền chạm biển thành bãi cát
  const landToBeach = new Set(['grass', 'forest', 'deepforest']);
  const beach = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!landToBeach.has(map.biome[idx(x, y)])) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.biome[idx(x + dx, y + dy)] === 'ocean')) beach.push(idx(x, y));
  }
  for (const i of beach) { map.tiles[i] = TILE.SAND; map.biome[i] = 'sand'; }
  // 3. viền bản đồ chặn lối ra ngoài (biển thì để nguyên)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (inside(x, y) || tileAt(x, y) === TILE.WATER) continue;
    setTile(x, y, ROCKY_BIOMES.has(map.biome[idx(x, y)]) ? TILE.CLIFF : TILE.TREE);
  }

  // 4. thị trấn
  const markers = findMarkers(rows);
  const makeTown = (marker, layout, name, gymIndex) => {
    const { x: cx, y: cy } = markers[marker];
    const { w, h, buildings } = TOWN_LAYOUTS[layout];
    const x0 = cx - Math.floor(w / 2), y0 = cy - Math.floor(h / 2);
    map.towns.push({ x: cx, y: cy, w, h, name, biome: surroundingBiome(x0, y0, w, h) });
    // thị trấn là bãi cỏ (không có cỏ cao), dọn một vòng quanh thị trấn: không để cây, vách đá hay dung nham sát mép
    for (let y = y0 - 1; y <= y0 + h; y++) for (let x = x0 - 1; x <= x0 + w; x++) {
      if (!inside(x, y)) continue;
      if (x >= x0 && y >= y0 && x < x0 + w && y < y0 + h) { setTile(x, y, TILE.GRASS); map.biome[idx(x, y)] = 'town'; }
      else if (BLOCKED.has(tileAt(x, y)) && tileAt(x, y) !== TILE.WATER) setTile(x, y, TILE.GRASS);
    }
    // phố chính lát đá: hai hàng qua tâm chạy hết bề ngang thị trấn (nhà dãy trên mở cửa ra phố)
    for (let x = x0; x < x0 + w; x++) for (let y = cy - MAIN_STREET_ROWS + 1; y <= cy; y++) setTile(x, y, TILE.TOWN);
    const firstBuilding = map.buildings.length;
    for (const [kind, dx, dy] of buildings) placeBuilding(cx + dx, cy + dy, kind, kind === 'gym' ? gymIndex : null);
    for (const building of map.buildings.slice(firstBuilding)) paveDoorPath(building, cy);
    if (layout === 'gym') map.gymSpots[gymIndex] = { x: cx + 3, y: cy };
    return { x: cx, y: cy };
  };
  // Lối lát đá từ cửa ra phố chính. Nhà dãy dưới quay cửa xuống dưới: lối đi ngang sang cạnh nhà (phía gần tâm thị trấn) rồi lên phố.
  const paveDoorPath = (building, streetY) => {
    const frontY = building.doorY + 1;
    if (frontY <= streetY) return;   // cửa nhìn thẳng ra phố
    const centerX = map.towns[map.towns.length - 1].x;
    const sideX = building.doorX < centerX ? building.x + building.w : building.x - 1;
    for (let x = building.doorX; x !== sideX; x += Math.sign(sideX - x)) setTile(x, frontY, TILE.TOWN);
    for (let y = frontY; y > streetY; y--) setTile(sideX, y, TILE.TOWN);
  };
  // Sinh cảnh trên cạn gặp nhiều nhất quanh thị trấn (thời tiết trong thị trấn theo nó); thị trấn giữa biển thì là biển
  const surroundingBiome = (x0, y0, w, h) => {
    const counts = {};
    for (let y = y0 - TOWN_SURROUNDINGS; y < y0 + h + TOWN_SURROUNDINGS; y++) for (let x = x0 - TOWN_SURROUNDINGS; x < x0 + w + TOWN_SURROUNDINGS; x++) {
      const biome = inside(x, y) && map.biome[idx(x, y)];
      if (biome && biome !== 'town') counts[biome] = (counts[biome] || 0) + (OPEN_WATER_BIOMES.has(biome) ? 0 : 1);
    }
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || 'grass';
  };
  const placeBuilding = (x, y, kind, gymIndex) => {
    const [w, h] = BUILDING_FOOTPRINT[kind];
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setTile(xx, yy, TILE.BUILDING);
    const doorX = x + Math.floor(w / 2), doorY = y + h - 1;
    setTile(doorX, doorY, DOOR_OF_BUILDING[kind]);
    map.buildings.push({ x, y, w, h, kind, gymIndex, doorX, doorY });
  };
  map.home = makeTown(HOME_MARKER, 'home', region.home, null);
  region.gyms.forEach((gym, i) => makeTown(GYM_MARKERS[i], 'gym', gym.city, i));
  map.league = makeTown(LEAGUE_MARKER, 'league', region.leagueTown, null);

  // 4b. miệng hang ở giữa khối ký hiệu, dọn trống quanh đó; đường đi nối tới ô ngay trước miệng hang
  map.caves = [];
  for (const [marker, cave] of Object.entries(caves)) {
    const { x, y } = markers[marker];
    for (let yy = y - 1; yy <= y + 2; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
      if (BLOCKED.has(tileAt(xx, yy)) && tileAt(xx, yy) !== TILE.WATER) setTile(xx, yy, TILE.GRASS);
    }
    setTile(x, y, TILE.CAVE);
    markers[marker] = { x, y: y + 1 };
    map.caves.push({ ...cave, id: marker, x, y, seed: seed + marker.charCodeAt(0) * CAVE_SEED_STEP });
  }

  // 5. đường nối các thị trấn: rẻ nhất theo ROUTE_COST, rộng 2 ô; qua nước thành cầu
  for (const [from, to] of blueprint.routes) {
    for (const i of findRoute(map, markers[from], markers[to], seed)) {
      const x = i % W, y = (i - x) / W;
      // trong thị trấn chỉ lát đá một ô theo đường giữa tới phố chính, không xẻ đường đất qua bãi cỏ
      if (map.biome[i] === 'town') { if (tileAt(x, y) === TILE.GRASS) setTile(x, y, TILE.TOWN); continue; }
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const tx = x + ox, ty = y + oy;
        if (!inside(tx, ty)) continue;
        const t = tileAt(tx, ty);
        if (t === TILE.TOWN || t === TILE.BUILDING || t === TILE.CAVE || DOORS.has(t) || map.biome[idx(tx, ty)] === 'town') continue;
        setTile(tx, ty, t === TILE.WATER || t === TILE.BRIDGE ? TILE.BRIDGE : TILE.PATH);
      }
    }
  }
  return map;
}

// A* trên lưới 4 hướng; trả về các chỉ số ô từ from tới to. Nhà và viền bản đồ không đi qua.
function findRoute(map, from, to, seed) {
  const { W, H, tiles } = map;
  const start = from.y * W + from.x, goal = to.y * W + to.x;
  const cost = new Float64Array(W * H).fill(Infinity);
  const cameFrom = new Int32Array(W * H).fill(-1);
  const heap = new MinHeap();
  cost[start] = 0;
  heap.push(start, 0);
  while (heap.size) {
    const current = heap.pop();
    if (current === goal) break;
    const x = current % W, y = (current - x) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < BORDER || ny < BORDER || nx >= W - BORDER || ny >= H - BORDER) continue;
      const next = ny * W + nx, step = ROUTE_COST[tiles[next]];
      if (step === undefined) continue;   // nhà, cửa
      const total = cost[current] + step + fbm(nx / 9, ny / 9, seed + 77) * ROUTE_WIGGLE;
      if (total >= cost[next]) continue;
      cost[next] = total;
      cameFrom[next] = current;
      heap.push(next, total + Math.abs(nx - to.x) + Math.abs(ny - to.y));
    }
  }
  const route = [];
  for (let i = goal; i !== -1; i = cameFrom[i]) route.push(i);
  return route.reverse();
}

class MinHeap {
  constructor() { this.items = []; this.priorities = []; }
  get size() { return this.items.length; }
  push(item, priority) {
    const { items, priorities } = this;
    let i = items.length;
    items.push(item); priorities.push(priority);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (priorities[parent] <= priority) break;
      items[i] = items[parent]; priorities[i] = priorities[parent];
      i = parent;
    }
    items[i] = item; priorities[i] = priority;
  }
  pop() {
    const { items, priorities } = this;
    const top = items[0], lastItem = items.pop(), lastPriority = priorities.pop();
    if (items.length) {
      let i = 0;
      for (;;) {
        const left = i * 2 + 1, right = left + 1;
        let smallest = i, smallestPriority = lastPriority;
        if (left < items.length && priorities[left] < smallestPriority) { smallest = left; smallestPriority = priorities[left]; }
        if (right < items.length && priorities[right] < smallestPriority) smallest = right;
        if (smallest === i) break;
        items[i] = items[smallest]; priorities[i] = priorities[smallest];
        i = smallest;
      }
      items[i] = lastItem; priorities[i] = lastPriority;
    }
    return top;
  }
}
