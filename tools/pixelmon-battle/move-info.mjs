// Số liệu chiêu của engine cho màn chiêu của pixelmon (thẻ chiêu, hộp quên chiêu): hệ, loại, sức mạnh, hồi chiêu, tầm đánh và
// mô tả, đúng như engine đánh (không phải số của pixelmon). Lấy từ pool chiêu của các loài engine và Adventure (đã có sẵn mô tả,
// tầm đánh); chiêu không loài nào có trong pool thì hỏi engine (moveObj) và không có mô tả.

// Tầm đánh như trang chọn chiêu của pixelmon-battle (tools/species/add-engine-moves.js reachOf): xa nhất tới đâu
const CLOSE_REACH_MAX = 115;
const MID_REACH_MAX = 180;
export const reachOf = (cat, far) => (cat === 'status' ? null : far <= CLOSE_REACH_MAX ? 'close' : far <= MID_REACH_MAX ? 'mid' : 'long');

/**
 * @param {Record<string, string>} moveKeys  chiêu pixelmon -> mã chiêu engine "chủ:Tên"
 * @param {{ id?: string, name: string, type: string, cat: string, power: number, cd: number, reach: string|null, desc?: string }[]} poolMoves
 *   chiêu trong pool của mọi loài (lặp lại cũng được; bản gặp trước được giữ)
 * @param {(engineId: string) => { type: string, cat: string, power: number, range: number[] } | null} moveObjOf
 * @param {(move: object) => number} cooldownOf  hồi chiêu engine dùng (số khung, 60 một giây)
 * @returns {Record<string, { type: string, cat: string, power: number, cd: number, reach: string|null, desc?: string }>}
 */
export function buildMoveInfo(moveKeys, poolMoves, moveObjOf, cooldownOf) {
  const byId = new Map();
  const descByName = new Map();
  for (const move of poolMoves) {
    if (move.id && !byId.has(move.id)) byId.set(move.id, move);
    if (move.desc && !descByName.has(move.name)) descByName.set(move.name, move.desc);
  }
  const info = {};
  for (const [id, engineId] of Object.entries(moveKeys)) {
    const name = engineId.slice(engineId.indexOf(':') + 1);
    const pooled = byId.get(engineId);
    const move = pooled || moveObjOf(engineId);
    if (!move) continue;
    const entry = pooled
      ? { type: move.type, cat: move.cat, power: move.power || 0, cd: move.cd, reach: move.reach ?? null }
      : { type: move.type, cat: move.cat, power: move.power || 0, cd: cooldownOf(move), reach: reachOf(move.cat, move.range?.[1] ?? 0) };
    // (bản khác của cùng chiêu thường cùng một câu mô tả: chỉ khác loài chủ)
    const desc = pooled?.desc || descByName.get(name);
    info[id] = desc ? { ...entry, desc } : entry;
  }
  return info;
}
