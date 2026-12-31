// Bảng đổi màu shiny của một loài cho engine trận mới: ảnh shiny của pixelmon-battle (baked2/shiny, 509 MB) là ảnh thường tô lại
// màu, cùng cỡ và cùng chỗ. So từng điểm ảnh của hai tấm ra bảng màu thường -> màu shiny (vài chục màu), để trận tô màu shiny từ ảnh
// thường lúc tải (src/features/battle/pb/pb-shiny.js) mà không phải chép ảnh shiny. Hàm thuần, không đọc tệp, để test được.

// tỉ lệ điểm ảnh không theo một bảng màu (một màu thường ra nhiều màu shiny, hình khác nhau) quá mức này: không phải chỉ đổi màu
const MAX_CONFLICT_SHARE = 0.02;
const RGB_HEX_DIGITS = 6;
// màu viền engine vẽ quanh mọi sprite (A35 trong engine.bundle.js): có sẵn trong ảnh thường đã nướng nhưng có thể thiếu ở ảnh shiny
// (Gyarados), và không được đổi màu
const ENGINE_OUTLINE = 0x1a1018;

const hex = (rgb) => rgb.toString(16).padStart(RGB_HEX_DIGITS, '0');

/**
 * @param {{ normal: Uint8Array, shiny: Uint8Array }[]} pairs  điểm ảnh RGBA của từng cặp tấm cùng cỡ
 * @returns {Record<string, string> | null}  màu thường -> màu shiny ("rrggbb"), chỉ màu có đổi; null nếu không phải chỉ đổi màu
 */
export function derivePalette(pairs) {
  const votes = new Map();   // màu thường -> (màu shiny -> số điểm ảnh)
  let opaque = 0, conflicts = 0;
  for (const { normal, shiny } of pairs) {
    for (let at = 0; at < normal.length; at += 4) {
      // chỉ điểm có màu ở ảnh thường mới cần tô; ảnh shiny đã nướng (baked2) còn có thêm viền ở chỗ ảnh thường trong suốt
      if (normal[at + 3] === 0) continue;
      const from = (normal[at] << 16) | (normal[at + 1] << 8) | normal[at + 2];
      if (from === ENGINE_OUTLINE) continue;
      opaque++;
      if (shiny[at + 3] === 0) { conflicts++; continue; }
      const to = (shiny[at] << 16) | (shiny[at + 1] << 8) | shiny[at + 2];
      let counts = votes.get(from);
      if (!counts) votes.set(from, (counts = new Map()));
      counts.set(to, (counts.get(to) || 0) + 1);
    }
  }
  const palette = {};
  for (const [from, counts] of votes) {
    let best = from, bestCount = -1, total = 0;
    for (const [to, count] of counts) {
      total += count;
      if (count > bestCount) [best, bestCount] = [to, count];
    }
    conflicts += total - bestCount;
    if (best !== from) palette[hex(from)] = hex(best);
  }
  return opaque && conflicts <= opaque * MAX_CONFLICT_SHARE && Object.keys(palette).length ? palette : null;
}
