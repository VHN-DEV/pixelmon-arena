// Luật của máy chủ đấu xếp hạng (worker/matchmaker.js): ghép ai với ai, và chốt kết quả trận từ báo cáo của hai máy.
// Tách riêng khỏi Durable Object để chạy test bằng node (worker/ranked-referee.test.mjs).

// Chênh điểm cho phép khi ghép: lúc đầu chỉ người gần điểm, chờ càng lâu càng nới rộng
const BASE_POINT_GAP = 100;
const POINT_GAP_PER_SECOND = 10;
// Chờ chừng này mà chưa có ai thì đấu với bot (trainer máy ngang cấp, game dựng ở máy người chơi)
export const BOT_AFTER_MS = 30_000;
// Trận lâu nhất có thể; quá hạn mà vẫn không ai báo kết quả thì chốt theo những gì đã có
export const MAX_MATCH_MS = 30 * 60_000;
// Một bên đã báo kết quả thì chờ bên kia thêm chừng này (hai máy xong trận cùng lúc nên thường chỉ vài giây)
export const REPORT_GRACE_MS = 60_000;
// shortcut: thắng bot do chính máy người chơi báo nên máy chủ không kiểm chứng được; chỉ chặn báo thắng ngay khi vừa vào trận
// (cộng nửa điểm, chốt sớm nhất sau chừng này). Muốn chặn hẳn phải mô phỏng trận bot trên máy chủ.
export const MIN_BOT_MATCH_MS = 20_000;

// queued: [{ uid, points, queuedAt, ... }] những người đang chờ. Trả về { pairs: [[chủ phòng, khách]], bots: [người đấu bot] }.
// Người chờ lâu nhất được ghép trước, với người gần điểm nhất trong khoảng cho phép.
export function pairQueuedPlayers(queued, now) {
  const waiting = [...queued].sort((a, b) => a.queuedAt - b.queuedAt);
  const pairs = [], bots = [], taken = new Set();
  for (const player of waiting) {
    if (taken.has(player)) continue;
    const allowedGap = BASE_POINT_GAP + POINT_GAP_PER_SECOND * Math.floor((now - player.queuedAt) / 1000);
    let best = null;
    for (const other of waiting) {
      // cùng một tài khoản mở hai nơi thì không tự đấu với mình
      if (other === player || taken.has(other) || other.uid === player.uid) continue;
      const gap = Math.abs(other.points - player.points);
      if (gap <= allowedGap && (!best || gap < Math.abs(best.points - player.points))) best = other;
    }
    if (best) {
      taken.add(player).add(best);
      pairs.push([player, best]);
    } else if (now - player.queuedAt >= BOT_AFTER_MS) {
      taken.add(player);
      bots.push(player);
    }
  }
  return { pairs, bots };
}

// Hạn chốt mới sau khi một bên báo kết quả. match: { isBot, createdAt, deadline }
export function findDeadlineAfterReport(match, now) {
  if (match.isBot) return Math.max(now, match.createdAt + MIN_BOT_MATCH_MS);
  return Math.min(match.deadline, now + REPORT_GRACE_MS);
}

// Kết quả trận: 'host' / 'guest' thắng (bot là 'guest'), 'void' không tính, null chưa chốt được.
// match: { isBot, hostReport, guestReport, deadline }; báo cáo là true (tôi thắng), false (tôi thua) hoặc null (chưa báo).
export function decideMatchOutcome(match, now) {
  const { isBot, hostReport, guestReport } = match;
  const hasBothReports = !isBot && hostReport !== null && guestReport !== null;
  if (!hasBothReports && now < match.deadline) return null;
  // đấu bot mà tới hạn vẫn không báo (thoát game giữa trận để khỏi thua) thì tính thua
  if (isBot) return hostReport === true ? 'host' : 'guest';
  // hai máy nói ngược nhau (cùng nhận thắng hoặc cùng nhận thua): không biết ai đúng nên không tính
  if (hasBothReports) return hostReport === guestReport ? 'void' : hostReport ? 'host' : 'guest';
  // chỉ một bên báo (bên kia rời trận / mất mạng): tin bên còn lại
  if (hostReport !== null) return hostReport ? 'host' : 'guest';
  if (guestReport !== null) return guestReport ? 'guest' : 'host';
  return 'void';
}
