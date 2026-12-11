// Luật của máy chủ đấu xếp hạng (worker/matchmaker.js): ghép ai với ai, và chốt kết quả trận từ báo cáo của hai máy.
// Tách riêng khỏi Durable Object để chạy test bằng node (worker/ranked-referee.test.mjs).
import { START_POINTS, findTierIndex } from '../src/features/pvp/ranked-rules.js';

// Chênh điểm cho phép khi ghép: lúc đầu chỉ người gần điểm, chờ càng lâu càng nới rộng, nhưng không quá MAX_POINT_GAP
// (rank cao không ghép được với tài khoản mới tạo để "nuôi" điểm)
const BASE_POINT_GAP = 100;
const POINT_GAP_PER_SECOND = 10;
const MAX_POINT_GAP = 300;
// Chờ chừng này mà chưa có ai thì đấu với bot (trainer máy ngang cấp, game dựng ở máy người chơi)
export const BOT_AFTER_MS = 30_000;
// Trận lâu nhất có thể; quá hạn mà vẫn không ai báo kết quả thì chốt theo những gì đã có
export const MAX_MATCH_MS = 30 * 60_000;
// Một bên đã báo kết quả thì chờ bên kia thêm chừng này (hai máy xong trận cùng lúc nên thường chỉ vài giây)
export const REPORT_GRACE_MS = 60_000;
// Trận với người dài nhất có thể: vào phòng + giới hạn giờ của trận (tối đa 7 phút) + lúc kết thúc. Một bên báo trước lúc này
// (báo thắng ngay đầu trận) thì vẫn chờ báo cáo của bên kia tới lúc này mới tin một mình bên đó.
export const LONGEST_BATTLE_MS = 9 * 60_000;
// shortcut: thắng bot do chính máy người chơi báo nên máy chủ không kiểm chứng được; chỉ chặn báo thắng ngay khi vừa vào trận
// và chỉ cho điểm ở rank thấp (BOT_POINT_CEILING trong ranked-rules.js). Muốn chặn hẳn phải mô phỏng trận bot trên máy chủ.
export const MIN_BOT_MATCH_MS = 20_000;
// Hai tài khoản đấu nhau quá chừng này trận trong REMATCH_WINDOW_MS thì các trận sau không tính điểm
// (chống một người dùng hai tài khoản cố tình thắng thua cho nhau)
export const MAX_RANKED_REMATCHES = 3;
export const REMATCH_WINDOW_MS = 24 * 60 * 60_000;
// Tài khoản hay báo kết quả trái với đối thủ: từ chừng này lần tranh chấp và chiếm từ 1/4 số trận trở lên
const MIN_DISPUTES = 4;
const DISPUTE_SHARE = 4;

// queued: [{ uid, points, queuedAt, ... }] những người đang chờ. Trả về { pairs: [[chủ phòng, khách]], bots: [người đấu bot] }.
// Người chờ lâu nhất được ghép trước, với người gần điểm nhất trong khoảng cho phép.
// Chỉ ghép người cùng bản game (build): khác bản thì hai máy mô phỏng lệch nhau. Không có ai cùng bản thì tới hạn đấu bot.
export function pairQueuedPlayers(queued, now) {
  const waiting = [...queued].sort((a, b) => a.queuedAt - b.queuedAt);
  const pairs = [], bots = [], taken = new Set();
  for (const player of waiting) {
    if (taken.has(player)) continue;
    const allowedGap = Math.min(MAX_POINT_GAP, BASE_POINT_GAP + POINT_GAP_PER_SECOND * Math.floor((now - player.queuedAt) / 1000));
    let best = null;
    for (const other of waiting) {
      // cùng một tài khoản mở hai nơi thì không tự đấu với mình
      if (other === player || taken.has(other) || other.uid === player.uid || other.build !== player.build) continue;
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
  return Math.min(match.deadline, Math.max(now + REPORT_GRACE_MS, match.createdAt + LONGEST_BATTLE_MS));
}

// Bên thắng theo một báo cáo: 'win' là bên báo, 'loss' là bên kia, 'draw' (hoà, hoặc trận không đánh xong được) là không ai
function findClaimedWinner(report, side, otherSide) {
  if (report === 'win') return side;
  if (report === 'loss') return otherSide;
  return 'void';
}

// Kết quả trận: 'host' / 'guest' thắng (bot là 'guest'), 'void' không tính, 'dispute' hai bên cãi nhau (matchmaker.js
// xử bằng resolveDispute), null chưa chốt được.
// match: { isBot, hostReport, guestReport, deadline }; báo cáo là 'win', 'loss', 'draw' hoặc null (chưa báo).
export function decideMatchOutcome(match, now) {
  const { isBot, hostReport, guestReport } = match;
  const hasBothReports = !isBot && hostReport !== null && guestReport !== null;
  if (!hasBothReports && now < match.deadline) return null;
  // đấu bot mà tới hạn vẫn không báo (thoát game giữa trận để khỏi thua) thì tính thua
  if (isBot) return hostReport === null ? 'guest' : findClaimedWinner(hostReport, 'host', 'guest');
  if (!hasBothReports) {
    // chỉ một bên báo (bên kia rời trận / mất mạng): tin bên còn lại
    if (hostReport !== null) return findClaimedWinner(hostReport, 'host', 'guest');
    if (guestReport !== null) return findClaimedWinner(guestReport, 'guest', 'host');
    return 'void';
  }
  // nhận thua thì luôn tin (không ai nói dối để mình thua); cả hai cùng nhận thua thì không tính
  if (hostReport === 'loss' || guestReport === 'loss') {
    if (hostReport === guestReport) return 'void';
    return hostReport === 'loss' ? 'guest' : 'host';
  }
  if (hostReport === 'draw' && guestReport === 'draw') return 'void';
  // ít nhất một bên nhận thắng mà bên kia không chịu
  return 'dispute';
}

// Bản ghi người chơi trong mùa season: sang mùa mới thì điểm, rank cao nhất và chuỗi thắng tính lại từ đầu, còn uy tín
// (played, disputes) giữ qua các mùa. Mùa cũ được ghi lại cùng rank lúc kết thúc (lastSeason, lastTier) để game phát
// thưởng cuối mùa. record: { points, bestTier, streak, played, disputes, season, lastSeason, lastTier }
export function carryIntoSeason(record, season) {
  if (record.season === season) return record;
  return {
    ...record, points: START_POINTS, bestTier: findTierIndex(START_POINTS), streak: 0, season,
    lastSeason: record.season, lastTier: findTierIndex(record.points),
  };
}

// Tài khoản hay cãi kết quả. record: { played, disputes } của tài khoản đó (số trận với người, số lần tranh chấp không được xử thắng)
export function isDisputeProne({ played, disputes }) {
  return disputes >= MIN_DISPUTES && disputes * DISPUTE_SHARE >= played;
}

// Tranh chấp: người chơi thật thà hiếm khi gặp, kẻ nói dối thì gặp ở mọi trận thua. Đúng một bên có tiếng hay cãi
// thì bên đó thua; còn lại không biết ai đúng nên không tính. Trả về 'host', 'guest' hoặc 'void'.
export function resolveDispute(host, guest) {
  const isHostProne = isDisputeProne(host), isGuestProne = isDisputeProne(guest);
  if (isHostProne === isGuestProne) return 'void';
  return isHostProne ? 'guest' : 'host';
}
