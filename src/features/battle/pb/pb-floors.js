// Sân có luật nền của engine trận mới (field.js của pixelmon-battle: cỏ bén lửa, băng trơn, nham thạch, ván gỗ trên nước, đá chắn
// đường) chọn theo nơi trận diễn ra, như đã duyệt: trận hoang dã ở nơi hợp sân luôn đánh trên sân ảnh có nền (hoặc sân nước khi đang
// bơi), gym theo hệ đánh trên sân luật kiểu Silver Conference, mỗi vòng League giữ sân của vòng trên sân luật cùng tên và trận chung
// kết quay một trong năm sân như anime. Nơi khác giữ sân ảnh theo chủ đề như cũ (pickArena).

/** Năm sân luật trên nền Silver Conference (field-data.js FIELDS). */
export const FIELD_KINDS = ['grass', 'water', 'ice', 'lava', 'rock'];

// trận hoang dã, theo chủ đề nơi đứng (bootstrap startWildBattle: sinh cảnh, 'ocean' khi đang bơi); sân ảnh có nền ở arena-floor.js
const WILD_FLOORS = {
  grass: { arena: 'grassstadium' },
  forest: { arena: 'forestclearing' },
  water: { arena: 'seasidedeck' },
  ocean: { field: 'water' },
  snow: { arena: 'frozenrink' },
  volcano: { arena: 'volcaniccrater' },
  shrine: { arena: 'unownruins' },
};
// gym (thủ lĩnh và trainer trong gym) theo hệ của gym
const GYM_FIELDS = { water: 'water', ice: 'ice', fire: 'lava', rock: 'rock', ground: 'rock', grass: 'grass' };
// sân League theo vòng (Grass Field, Lakeside Pools, Rocky Ground, Forest Clearing; data/regions), cả trận nhanh trên sân League
const STAGE_FLOORS = { grass: { field: 'grass' }, water: { field: 'water' }, rock: { field: 'rock' }, forest: { arena: 'forestclearing' } };
const FINAL_STAGE_THEME = 'league';

/**
 * Sân nền cho một trận.
 * @param {string} theme chủ đề trận (PbBattle fx.theme): sinh cảnh, 'gym:<hệ>' hay chủ đề sân League
 * @param {boolean} onStage trận trên sân League (giải đấu, trận nhanh): chủ đề là của sân, không phải của nơi đứng
 * @param {() => number} rng
 * @returns {{ arena: string } | { field: string } | null} arena: sân ảnh có nền; field: sân luật (FIELD_KINDS); null: sân như cũ
 */
export function pickFloor(theme, onStage, rng) {
  if (theme.startsWith('gym:')) {
    const field = GYM_FIELDS[theme.slice('gym:'.length)];
    return field ? { field } : null;
  }
  if (!onStage) return WILD_FLOORS[theme] || null;
  if (theme === FINAL_STAGE_THEME) return { field: FIELD_KINDS[Math.floor(rng() * FIELD_KINDS.length)] };
  return STAGE_FLOORS[theme] || null;
}
