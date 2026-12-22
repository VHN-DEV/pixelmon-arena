// Luật đồ cầm trong trận: các trường mô tả món trong PG.ITEMS (src/data/base/game-data.js) đổi thành hệ số cho battle-engine.js.
// Module thuần (không đụng PG hay DOM) để test bằng node --test.
// holder: { species, canEvolve } của Pokémon cầm món (species là loài gốc, không tính dạng Mega).

// "Cuối mỗi lượt" của bản gốc ở trận thời gian thực là chừng này giây, khoảng hai lần ra chiêu (Leftovers, Black Sludge, Sticky Barb, Flame Orb...)
export const HELD_ITEM_TICK_SECONDS = 4;
// Gem: đòn đầu tiên đúng hệ mạnh hơn rồi viên đá vỡ, như bản gốc từ thế hệ 6
export const GEM_POWER = 1.3;
// đá thời tiết (Damp Rock, Heat Rock...): thời tiết do Pokémon cầm nó gọi kéo dài 8 lượt thay vì 5
export const WEATHER_ROCK_DURATION = 8 / 5;
// Quick Claw: thỉnh thoảng hồi sức nhanh gấp đôi sau một chiêu (bản gốc: thỉnh thoảng được ra đòn trước)
export const QUICK_CLAW_COOLDOWN = 0.5;
// vật phẩm tăng sức một hệ (Charcoal, Flame Plate, Sea Incense...): +20% như bản gốc, trừ khi món ghi boostPower riêng
const DEFAULT_TYPE_BOOST = 1.2;
// Metronome: dùng liền một chiêu thì mỗi lần mạnh thêm 20%, tối đa gấp đôi
const METRONOME_STEP = 0.2;
const METRONOME_MAX = 2;

// damageBoost.moves: đòn nào được món tăng sức (Life Orb: mọi đòn; Muscle Band: đòn Vật lý; Wise Glasses: đòn Đặc biệt; Expert Belt: đòn khắc hệ)
const DAMAGE_BOOST_APPLIES = {
  all: () => true,
  physical: (move) => !move.special,
  special: (move) => Boolean(move.special),
  superEffective: (move, effectiveness) => effectiveness > 1,
};

// Món có tác dụng với Pokémon đang cầm không: món riêng của loài (forSpecies: Light Ball cho Pikachu...), Eviolite chỉ cho loài còn tiến hoá được
function worksFor(item, holder) {
  if (item.forSpecies && !item.forSpecies.includes(holder.species)) return false;
  if (item.needsEvolution && !holder.canEvolve) return false;
  return true;
}

// Hệ số một chỉ số trong trận: Choice Band (Attack ×1,5), Choice Scarf (Speed ×1,5), Assault Vest (Sp. Def ×1,5), Eviolite,
// Light Ball, Iron Ball và đồ luyện điểm nỗ lực (Speed ×0,5)...
export function findStatMultiplier(item, stat, holder) {
  if (!item || !item.statMultipliers || !item.statMultipliers[stat] || !worksFor(item, holder)) return 1;
  return item.statMultipliers[stat];
}

// Hệ số sức đòn từ món của bên đánh. move: { type, special }; effectiveness: hệ số khắc hệ của đòn;
// repeatCount: số lần dùng liền chiêu này tính cả lần này (Metronome). Gem tính riêng vì vỡ sau một lần.
export function findPowerMultiplier(item, move, holder, effectiveness, repeatCount) {
  if (!item || !worksFor(item, holder)) return 1;
  let multiplier = 1;
  if (item.boostType === move.type || (item.boostTypes && item.boostTypes.includes(move.type))) multiplier *= item.boostPower || DEFAULT_TYPE_BOOST;
  const boost = item.damageBoost;
  if (boost && DAMAGE_BOOST_APPLIES[boost.moves](move, effectiveness)) multiplier *= boost.multiplier;
  if (item.metronome && repeatCount > 1) multiplier *= Math.min(METRONOME_MAX, 1 + METRONOME_STEP * (repeatCount - 1));
  return multiplier;
}

// Hệ số tỉ lệ chí mạng: Scope Lens, Leek cho Farfetch'd, Lucky Punch cho Chansey...
export function findCritMultiplier(item, holder) {
  return item && item.critMultiplier && worksFor(item, holder) ? item.critMultiplier : 1;
}

// Engine pixelmon-battle tung chí mạng một lần với tỉ lệ gốc của nó (baseChance): món tăng tỉ lệ được tung thêm một lần trước,
// với tỉ lệ này, để tổng cộng đúng bằng tỉ lệ gốc × multiplier (tối đa là chắc chắn chí mạng).
export function findExtraCritChance(baseChance, multiplier) {
  const wanted = Math.min(1, baseChance * multiplier);
  return wanted <= baseChance ? 0 : (wanted - baseChance) / (1 - baseChance);
}

// Hệ số khắc hệ khi bên trúng đòn cầm món: Air Balloon (đòn hệ Đất không trúng), Iron Ball (hệ Bay vẫn trúng đòn hệ Đất),
// Ring Target (bỏ mọi miễn nhiễm do hệ). effectivenessOf(moveType, types) là PG.effectiveness.
export function findEffectiveness(item, moveType, defenderTypes, effectivenessOf) {
  if (item && item.airBalloon && moveType === 'ground') return 0;
  let types = defenderTypes;
  if (item && item.grounded && moveType === 'ground') types = types.filter((type) => type !== 'flying');
  if (item && item.ringTarget) types = types.filter((type) => effectivenessOf(moveType, [type]) !== 0);
  return effectivenessOf(moveType, types);
}

// Phần máu tối đa hồi (dương) hay mất (âm) mỗi HELD_ITEM_TICK_SECONDS giây: Leftovers hồi 1/16; Black Sludge hồi 1/16 cho hệ Độc
// nhưng làm hệ khác mất 1/8; Sticky Barb làm mất 1/8. Không có thì 0.
export function findTickHpRatio(item, holderTypes) {
  const tick = item && item.tick;
  if (!tick) return 0;
  if (tick.nonPoisonHpRatio !== undefined && !holderTypes.includes('poison')) return tick.nonPoisonHpRatio;
  return tick.hpRatio;
}

// Focus Sash (máu đầy thì chắc chắn trụ lại 1 máu), Focus Band (10% trụ lại): đòn gây damage sát thương có bị chặn ở 1 máu không.
// roll: số ngẫu nhiên 0..1 của trận.
export function shouldEndure(item, hp, maxHp, damage, roll) {
  if (!item || !item.endure || damage < hp) return false;
  if (item.endure.fullHp) return hp === maxHp;
  return roll < item.endure.chance;
}

// Hệ số thời gian hồi sức sau một chiêu: Lagging Tail, Full Incense chậm hơn; Quick Claw thỉnh thoảng nhanh gấp đôi.
// roll: số ngẫu nhiên 0..1 của trận.
export function findCooldownMultiplier(item, roll) {
  if (!item) return 1;
  if (item.quickClawChance && roll < item.quickClawChance) return QUICK_CLAW_COOLDOWN;
  return item.cooldownMultiplier || 1;
}

// quả giảm sát thương (Occa, Passho... Chilan): đòn bị cắt còn phần này
export const RESIST_BERRY_DAMAGE = 0.5;

// Quả giảm sát thương có được ăn khi trúng đòn này không: đúng hệ ghi ở berry.resist và đòn khắc hệ (Chilan: mọi đòn hệ Thường, anyHit).
// berry: trường berry của món (có thể không có); effectiveness: hệ số khắc hệ của đòn.
export function shouldEatResistBerry(berry, moveType, effectiveness) {
  if (!berry || berry.resist !== moveType || effectiveness === 0) return false;
  return Boolean(berry.anyHit) || effectiveness > 1;
}
