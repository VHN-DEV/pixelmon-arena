// Đội của pixelmon -> đội của engine pixelmon-battle (createBattle). Hàm thuần, không đụng PG hay DOM, để test được.
// Hình dạng đội theo đúng Adventure của pixelmon-battle (src/offline/js/adventure-offline.js mine / foeTeam):
// cấp từng con là boon 'lv:N' (engine tính chỉ số theo cấp), máu đang có là monHp (tỉ lệ 0..1), Pokémon hoang dã có boon 'wild'.

// Độ khéo AI của pixelmon chạy từ Pokémon hoang dã thường (0.35) tới huyền thoại (CONFIG.LEGENDARY_AI_SKILL 0.97)
const LOWEST_AI_SKILL = 0.35;
const HIGHEST_AI_SKILL = 0.97;
// Engine có 5 mức bot: Dễ, Thường, Vừa, Khó, Rất khó
const BOT_LEVEL_COUNT = 5;
const MAX_MOVES = 4;
export const WILD_BOON = 'wild';
// tình trạng của engine -> của pixelmon và ngược lại (Pokémon giữ tình trạng sau trận; quả mọng chữa đúng tình trạng)
export const STATUS_FROM_ENGINE = { psn: 'poison', brn: 'burn', par: 'paralysis', slp: 'sleep' };
export const STATUS_TO_ENGINE = Object.fromEntries(Object.entries(STATUS_FROM_ENGINE).map(([engine, pixelmon]) => [pixelmon, engine]));
// bậc chỉ số của pixelmon (battle-engine.js: spd là Tốc độ) -> của engine (spd là Phòng thủ ĐB, spe là Tốc độ)
const STAGE_TO_ENGINE = { atk: 'atk', def: 'def', spAtk: 'spa', spDef: 'spd', spd: 'spe' };

/** Bậc chỉ số theo khoá của engine, như đối thủ giải đấu mang vào sân (Tournament.matchStages); khoá lạ bỏ qua. */
export function stagesForEngine(stages = {}) {
  return Object.fromEntries(Object.entries(stages).filter(([key]) => STAGE_TO_ENGINE[key]).map(([key, value]) => [STAGE_TO_ENGINE[key], value]));
}

/** Độ khéo AI của pixelmon (0.35..0.97) -> mức bot của engine (1..5), chia đều khoảng đó. */
export function botLevelFor(aiSkill) {
  const share = (aiSkill - LOWEST_AI_SKILL) / (HIGHEST_AI_SKILL - LOWEST_AI_SKILL);
  return Math.min(BOT_LEVEL_COUNT, Math.max(1, 1 + Math.round(share * (BOT_LEVEL_COUNT - 1))));
}

/**
 * Chiêu của một con -> mã chiêu của engine. Chiêu engine chưa có hiệu ứng thì bị khoá (không đưa vào trận).
 * Không còn chiêu nào thì trả mảng rỗng: engine tự cho chiêu theo cấp của loài đó.
 */
export function engineMoveIds(moves, moveKeys) {
  return moves.map((id) => moveKeys[id]).filter(Boolean).slice(0, MAX_MOVES);
}

// Loài vào trận: con đã hoá Mega ngoài trận vào trận bằng loài gốc rồi tự hoá Mega khi ra sân (engine dựng dạng Mega từ loài gốc)
const fightingSpecies = (mon) => mon.baseSpecies || mon.species;

/** Loài pixelmon nào trong danh sách engine chưa có (trận có loài đó phải đánh bằng engine cũ). */
export function speciesMissingFromEngine(mons, speciesKeys) {
  return mons.map(fightingSpecies).filter((species) => !speciesKeys[species]);
}

/**
 * Một đội cho engine.
 * @param {{ species: string, baseSpecies?: string, level: number, hp: number, maxHp: number, moves: string[], shiny?: boolean }[]} mons
 *   chỉ con còn đánh được
 * @param {{ name: string, trainer: string|null, keys: { species: Record<string,string>, moves: Record<string,string> },
 *   bot?: boolean, aiSkill?: number, wild?: boolean }} options
 */
export function buildEngineTeam(mons, { name, trainer, keys, bot = false, aiSkill = LOWEST_AI_SKILL, wild = false }) {
  return {
    name,
    trainer: trainer || null,
    mons: mons.map((mon) => keys.species[fightingSpecies(mon)]),
    moves: mons.map((mon) => engineMoveIds(mon.moves, keys.moves)),
    monBoons: mons.map((mon) => [`lv:${mon.level}`]),
    monHp: mons.map((mon) => mon.hp / mon.maxHp),
    shiny: mons.map((mon) => Boolean(mon.shiny)),
    bot,
    ...(bot ? { level: botLevelFor(aiSkill) } : {}),
    ...(wild ? { boons: [WILD_BOON] } : {}),
  };
}

// Nhãn dạng Mega mặc định của engine khi loài không ghi megaLabel
const DEFAULT_MEGA_LABEL = 'Mega';
export const GMAX_LABEL = 'gmax';
const normalizeLabel = (text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, '');

/** Nhãn dạng Mega của pixelmon, bỏ tên loài gốc: "Mega Charizard X" -> "megax", "Primal Kyogre" -> "primal". */
export function megaLabelOf(formName, baseName) {
  return normalizeLabel(formName.replace(baseName, ''));
}

/**
 * Engine làm dạng Mega / Nguyên thuỷ / Gigantamax này thế nào:
 *   { form: '' | 'alt' | 'gmax' }  đá của engine (đội mang trong gimmicks: '' dạng Mega đầu, 'alt' dạng thứ hai);
 *   { pmdKey }                       dạng Mega chỉ loài PMD có (Mega Mewtwo Y): cơ chế một lần mỗi trận của trang trận;
 *   null                             engine không có dạng đó.
 * @param {string} label   megaLabelOf, hay GMAX_LABEL
 * @param {string} baseKey khoá engine của loài gốc
 * @param {Record<string, object>} info  bảng loài engine (pb-form-families.js mergeEngineInfo)
 * @param {Record<string, string[]>} pmdMegas  khoá loài -> dạng Mega PMD (buildPmdMegas)
 */
export function findEngineGimmick(label, baseKey, info, pmdMegas) {
  const species = info[baseKey];
  if (!species) return null;
  if (label === GMAX_LABEL) return species.gmax ? { form: GMAX_LABEL } : null;
  if (species.mega && normalizeLabel(species.megaLabel || DEFAULT_MEGA_LABEL) === label) return { form: '' };
  if (species.altMega && normalizeLabel(species.altMegaLabel || DEFAULT_MEGA_LABEL) === label) return { form: 'alt' };
  const pmdKey = (pmdMegas[species.skinOf || baseKey] || []).find((key) => normalizeLabel(info[key].name.match(/\((.+)\)/)?.[1] || '') === label);
  return pmdKey ? { pmdKey } : null;
}

/** Bên thắng theo engine (0: người chơi, 1: đối thủ, còn lại: hoà) -> kết quả trận của pixelmon. */
export function resultForWinner(winnerSide) {
  if (winnerSide === 0) return 'win';
  if (winnerSide === 1) return 'lose';
  return 'draw';
}
