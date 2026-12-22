// Chia XP khi hạ một Pokémon, dùng chung cho trận cũ (battle-engine.js) và trận engine pixelmon-battle (pb/pb-battle.js).
// Mọi con đã ra sân trong trận chia đều phần XP, kể cả con đã ngất giữa chừng; con cầm Exp. Share ở bất kỳ đâu trong đội
// (còn đứng được, chưa đánh) nhận cùng một phần. Điểm nỗ lực không chia: mỗi con được trọn phần như game gốc, nên lên cấp nhờ
// chiến đấu tăng chỉ số nhiều hơn nhờ kẹo. Con cầm Lucky Egg (heldItem.xpMultiplier) nhận thêm; Exp. Charm nhân cho cả đội.
// XP cộng ngay giữa trận (giveXp) nên Pokémon lên cấp ngay; cuối trận chỉ tổng kết phần đã tăng.

/**
 * @param {{ defeated: object, participants: object[], party: object[], isTrainerBattle: boolean, charmMultiplier: number,
 *   giveXp: (mon: object, xp: number, effort: object) => void }} options
 * @returns {((mon: object) => number) | null} phần XP của một con (để hiện "+N XP"), null nếu không ai đánh
 */
export function shareBattleXp({ defeated, participants, party, isTrainerBattle, charmMultiplier, giveXp }) {
  if (!participants.length) return null;
  const each = Math.max(1, Math.floor(defeated.xpYield(isTrainerBattle) / participants.length));
  const effort = defeated.effortYield();
  const shareFor = (mon) => Math.floor(each * ((mon.heldItem && mon.heldItem.xpMultiplier) || 1) * charmMultiplier);
  for (const mon of participants) giveXp(mon, shareFor(mon), effort);
  for (const mon of party) {
    if (mon.item === 'exp_share' && !mon.fainted && !participants.includes(mon)) giveXp(mon, shareFor(mon), effort);
  }
  return shareFor;
}
