// Dấu chân người chơi cho Pokémon đi theo (follower.js): Pokémon đi đúng lối người chơi vừa qua nên không cắt góc xuyên cây, nhà.
// Mảng điểm { x, y }, cũ nhất ở đầu, mới nhất ở cuối.

export const TRAIL_STEP = 4;   // px giữa hai điểm liền nhau

// Thêm chỗ người chơi đang đứng khi đã cách điểm mới nhất từ TRAIL_STEP trở lên,
// rồi bỏ các điểm cũ nằm xa hơn keepLength (tính dọc đường đi) để mảng không dài mãi
export function extendTrail(trail, x, y, keepLength) {
  const last = trail[trail.length - 1];
  if (last && Math.hypot(x - last.x, y - last.y) < TRAIL_STEP) return;
  trail.push({ x, y });
  let length = 0;
  for (let i = trail.length - 1; i > 0; i--) {
    length += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y);
    if (length > keepLength) { trail.splice(0, i - 1); return; }
  }
}

// Điểm cách người chơi (x, y) đúng gap px tính dọc đường đã đi; đường ngắn hơn gap thì là điểm cũ nhất
export function findTrailPoint(trail, x, y, gap) {
  let headX = x, headY = y, left = gap;
  for (let i = trail.length - 1; i >= 0; i--) {
    const point = trail[i], distance = Math.hypot(point.x - headX, point.y - headY);
    if (distance > 0 && distance >= left) {
      const k = left / distance;
      return { x: headX + (point.x - headX) * k, y: headY + (point.y - headY) * k };
    }
    left -= distance; headX = point.x; headY = point.y;
  }
  return { x: headX, y: headY };
}
