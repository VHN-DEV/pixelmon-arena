// Dạng nào Pokémon của người chơi được dùng trong trận (engine pixelmon-battle), theo danh sách người dùng duyệt ngày 2026-12-22.
// Đối thủ (hoang dã, NPC, bot) luôn có mọi dạng, không qua đây.
//   - Dạng pixelmon cũng có (Rotom-Heat, Oricorio Pom-Pom, Genesect-Douse, Arceus-Fire...): cần món của dạng đó (formItem) trong túi,
//     đang cầm, hay con này đã dùng (usedFormItems: mật hoa đã hút, Plate đã dùng); Arceus chỉ tính Plate đã dùng. Dạng ghép
//     (Kyurem-Black) cần thêm Pokémon ghép (Zekrom) trong đội hay PC.
//   - Dạng chỉ có trong trận: điều kiện trong BATTLE_ONLY_UNLOCKS, dạng không có ở đó thì mở sẵn (Castform, Eiscue, Palafin...).
//   - Dạng con đang mang luôn dùng được; dạng không cần món (Rotom gốc) cũng vậy.
// Hàm thuần: khoá loài là khoá của engine, pixelmonIdOf đổi sang loài pixelmon để đọc formItem / fusePartner.
import { MAX_FRIENDSHIP } from './growth-rules.js';

// Dạng chỉ có trong trận của engine (pixelmon không có loài đó) và điều kiện mở
const BATTLE_ONLY_UNLOCKS = {
  zaciancrownedsword: { item: 'rusted_sword' },
  zamazentacrownedshield: { item: 'rusted_shield' },
  zygardecomplete: { item: 'zygarde_cube' },          // Power Construct
  necrozmaultra: { item: 'ultranecrozium_z' },        // Ultra Burst
  meloettapirouette: { move: 'relic_song' },
  darmanitanzen: { locked: true },                    // món riêng trên bản đồ, có từ GĐ 8
  keldeoresolute: { open: true },                     // như trong phim, không cần Secret Sword
};
// Họ chỉ tính món đã dùng (Plate dùng lên Arceus thì mất, Arceus nhớ hệ đó mãi)
const USED_ITEM_ONLY_SPECIES = new Set(['arceus']);
// Terapagos: Terastal tự có khi ra sân; Stellar cần Tera Orb
export const STELLAR_ITEM = 'tera_orb';
// Wishiwashi chỉ thành đàn cá (Schooling) từ cấp này, như trong game
export const SCHOOLING_LEVEL = 20;
// Ash-Greninja (Battle Bond): thân thiết tối đa và thắng chừng này trận khi có mặt trên sân
export const BATTLE_BOND_WINS = 100;

/**
 * Các dạng trong họ mà Pokémon này được đổi sang trong trận (giữ thứ tự của họ).
 * @param {string[]} familyKeys  khoá engine của cả họ (pb-form-families.js)
 * @param {string} currentKey     khoá engine của dạng đang mang
 * @param {{ item?: string|null, moves?: string[], usedFormItems?: string[] }} mon
 * @param {{ speciesData: object, pixelmonIdOf: (key: string) => string|undefined, hasItemInBag: (id: string) => boolean,
 *   ownsSpecies: (id: string) => boolean }} context
 * @returns {string[]}
 */
export function filterUnlockedForms(familyKeys, currentKey, mon, context) {
  return familyKeys.filter((key) => key === currentKey || isFormUnlocked(key, mon, context));
}

function isFormUnlocked(key, mon, context) {
  const battleOnly = BATTLE_ONLY_UNLOCKS[key];
  if (battleOnly) {
    if (battleOnly.open) return true;
    if (battleOnly.locked) return false;
    if (battleOnly.move) return Boolean(mon.moves?.includes(battleOnly.move));
    return hasFormItem(battleOnly.item, mon, context);
  }
  const speciesId = context.pixelmonIdOf(key);
  const species = speciesId && context.speciesData[speciesId];
  // dạng còn lại chỉ engine có (Castform nắng, Eiscue Noice, Terapagos Terastal...): mở sẵn như danh sách đã duyệt
  if (!species) return true;
  if (species.fusePartner && !context.ownsSpecies(species.fusePartner)) return false;
  if (!species.formItem) return true;
  if (USED_ITEM_ONLY_SPECIES.has(species.formOf)) return Boolean(mon.usedFormItems?.includes(species.formItem));
  return hasFormItem(species.formItem, mon, context);
}

// Món trong túi, đang cầm, hay con này đã dùng
function hasFormItem(itemId, mon, context) {
  return context.hasItemInBag(itemId) || mon.item === itemId || Boolean(mon.usedFormItems?.includes(itemId));
}

/**
 * Những món và Pokémon ghép mà các luật trên hỏi tới, người chơi này có. Đấu PvP gửi kèm đội để máy bên kia xét dạng của họ
 * y như chính máy họ xét (formUnlockContext).
 * @returns {{ items: string[], species: string[] }}
 */
export function collectFormUnlocks(speciesData, hasItemInBag, ownsSpecies) {
  const items = new Set([STELLAR_ITEM]), partners = new Set();
  for (const unlock of Object.values(BATTLE_ONLY_UNLOCKS)) if (unlock.item) items.add(unlock.item);
  for (const species of Object.values(speciesData)) {
    if (species.formItem) items.add(species.formItem);
    if (species.fusePartner) partners.add(species.fusePartner);
  }
  return { items: [...items].filter(hasItemInBag), species: [...partners].filter(ownsSpecies) };
}

/** Túi đồ và Pokémon đã có của một người chơi từ collectFormUnlocks, cho context của filterUnlockedForms. */
export const formUnlockAnswers = (unlocks) => ({
  hasItemInBag: (id) => unlocks.items.includes(id),
  ownsSpecies: (id) => unlocks.species.includes(id),
});

/** Terapagos hoá Stellar được không (cần Tera Orb trong túi). */
export const canUseStellar = (context) => context.hasItemInBag(STELLAR_ITEM);

/** Wishiwashi thành đàn cá được không. */
export const canSchool = (mon) => mon.level >= SCHOOLING_LEVEL;

/** Greninja dùng Battle Bond (Ash-Greninja) được không. */
export const canBattleBond = (mon) => mon.friendship >= MAX_FRIENDSHIP && (mon.battleWins || 0) >= BATTLE_BOND_WINS;
