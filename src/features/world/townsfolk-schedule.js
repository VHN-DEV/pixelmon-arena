// Lịch sinh hoạt và đường đi của người dân thị trấn (townsfolk.js dùng). Chỉ có logic thuần, không vẽ, không đụng PG:
// townsfolk-schedule.test.mjs kiểm tra.
import { hash2 } from './region-builder.js';

// Mỗi người dậy ra phố và về nhà ở một giờ riêng (cố định như thói quen), để cả phố không cùng lúc ùa ra hay biến mất
const WAKE_HOUR_EARLIEST = 6.5, WAKE_HOUR_SPREAD = 2.5;
const HOME_HOUR_EARLIEST = 17.5, HOME_HOUR_SPREAD = 3.5;
// Mỗi ngày vài người ở nhà cả ngày, vài người đi vắng khỏi thị trấn (nhà bỏ trống), như dân làng Stardew Valley
const REST_DAY_CHANCE = 0.15, AWAY_DAY_CHANCE = 0.1;
const WAKE_SALT = 5, HOME_SALT = 9, DAY_SALT = 71;
// Lúc đang ra phố: dạo phố là chính, thỉnh thoảng ghé Mart, Trung tâm Pokémon hoặc về nhà một lát
const ERRAND_WEIGHTS = [['stroll', 0.6], ['mart', 0.15], ['center', 0.15], ['home', 0.1]];
const NEIGHBOUR_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const MAX_PATH_NODES = 2000;   // thị trấn lớn nhất chỉ vài trăm ô; quá chừng này là không có đường

// Người dân có seed (số nguyên) muốn ở đâu vào ngày dayIndex, giờ hour (0-24):
// 'home' trong nhà, 'out' ngoài phố, 'away' đi vắng khỏi thị trấn
export function findResidentPlan(seed, dayIndex, hour) {
  const wakeHour = WAKE_HOUR_EARLIEST + hash2(seed, 0, WAKE_SALT) * WAKE_HOUR_SPREAD;
  const homeHour = HOME_HOUR_EARLIEST + hash2(seed, 0, HOME_SALT) * HOME_HOUR_SPREAD;
  if (hour < wakeHour || hour >= homeHour) return 'home';
  const dayRoll = hash2(seed, dayIndex, DAY_SALT);
  if (dayRoll < REST_DAY_CHANCE) return 'home';
  if (dayRoll < REST_DAY_CHANCE + AWAY_DAY_CHANCE) return 'away';
  return 'out';
}

// Việc kế tiếp lúc ra phố theo roll trong [0, 1): 'stroll', 'mart', 'center' hoặc 'home'
export function pickErrand(roll) {
  let total = 0;
  for (const [errand, weight] of ERRAND_WEIGHTS) {
    total += weight;
    if (roll < total) return errand;
  }
  return 'stroll';
}

// Đường rẻ nhất trên lưới ô (4 hướng) từ start tới goal. stepCost(x, y): giá bước vào ô, Infinity là không đi được.
// Trả về các ô phải bước qua (không gồm start, gồm goal): [] khi đã đứng ở goal, null khi không tới được.
// shortcut: Dijkstra quét danh sách mở tuyến tính, đủ nhanh cho thị trấn và căn phòng vài trăm ô; vùng lớn hơn cần hàng đợi ưu tiên.
export function findTilePath(stepCost, start, goal) {
  const keyOf = (x, y) => `${x},${y}`;
  const startNode = { x: start.x, y: start.y, cost: 0, from: null };
  const bestByKey = new Map([[keyOf(start.x, start.y), startNode]]);
  const open = [startNode], closed = new Set();
  while (open.length) {
    let cheapest = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[cheapest].cost) cheapest = i;
    const node = open.splice(cheapest, 1)[0];
    const nodeKey = keyOf(node.x, node.y);
    if (closed.has(nodeKey)) continue;
    closed.add(nodeKey);
    if (node.x === goal.x && node.y === goal.y) return unwindPath(node);
    if (closed.size > MAX_PATH_NODES) return null;
    for (const [dx, dy] of NEIGHBOUR_STEPS) {
      const x = node.x + dx, y = node.y + dy, cost = node.cost + stepCost(x, y);
      if (!Number.isFinite(cost)) continue;
      const known = bestByKey.get(keyOf(x, y));
      if (known && known.cost <= cost) continue;
      const next = { x, y, cost, from: node };
      bestByKey.set(keyOf(x, y), next);
      open.push(next);
    }
  }
  return null;
}

function unwindPath(node) {
  const path = [];
  for (let step = node; step.from; step = step.from) path.push({ x: step.x, y: step.y });
  return path.reverse();
}
