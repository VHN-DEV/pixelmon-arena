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

/** Loài pixelmon nào trong danh sách engine chưa có (trận có loài đó phải đánh bằng engine cũ). */
export function speciesMissingFromEngine(mons, speciesKeys) {
  return mons.filter((mon) => !speciesKeys[mon.species]).map((mon) => mon.species);
}

/**
 * Một đội cho engine.
 * @param {{ species: string, level: number, hp: number, maxHp: number, moves: string[], shiny?: boolean }[]} mons  chỉ con còn đánh được
 * @param {{ name: string, trainer: string|null, keys: { species: Record<string,string>, moves: Record<string,string> },
 *   bot?: boolean, aiSkill?: number, wild?: boolean }} options
 */
export function buildEngineTeam(mons, { name, trainer, keys, bot = false, aiSkill = LOWEST_AI_SKILL, wild = false }) {
  return {
    name,
    trainer: trainer || null,
    mons: mons.map((mon) => keys.species[mon.species]),
    moves: mons.map((mon) => engineMoveIds(mon.moves, keys.moves)),
    monBoons: mons.map((mon) => [`lv:${mon.level}`]),
    monHp: mons.map((mon) => mon.hp / mon.maxHp),
    shiny: mons.map((mon) => Boolean(mon.shiny)),
    bot,
    ...(bot ? { level: botLevelFor(aiSkill) } : {}),
    ...(wild ? { boons: [WILD_BOON] } : {}),
  };
}

/** Bên thắng theo engine (0: người chơi, 1: đối thủ, còn lại: hoà) -> kết quả trận của pixelmon. */
export function resultForWinner(winnerSide) {
  if (winnerSide === 0) return 'win';
  if (winnerSide === 1) return 'lose';
  return 'draw';
}
