// Color Change (Kecleon): hit by a move, it turns that move's type, as in the games, and its body takes the type's colour, as the anime's
// Kecleon blends into its surroundings. It is its own type again when it leaves the field.
// Used by main.js: installColorChange at the battle's start (wraps b.hit; its tick every frame).

const KECLEON_DEX = /^0352/;
/** How strongly its body is tinted with its new type's colour (the engine's heatTint, 0..1). */
const TINT = 0.38;

/** The info panel's line. */
export const COLOR_CHANGE_DESC = 'Color Change: trúng đòn nào Kecleon đổi sang hệ của đòn đó (như trong game), thân đổi màu theo hệ mới như Kecleon trong anime ngụy trang. Rút về thì trở lại hệ Normal. Tự động.';

/**
 * Runs Color Change in one battle.
 * @param {object} b the engine's battle
 * @param {Object<string, string>} typeColours each type's colour, '#rrggbb'
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installColorChange(b, typeColours) {
  const changed = new Map();   // Kecleon → the type it turned
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

  function tick() {
    for (const [f, type] of changed) {
      if (f.fainted || !b.fighters.includes(f)) { f.types = [...f.spec.types]; f.heatTint = 0; changed.delete(f); continue; }   // (left: its own type again)
      f.heatRgb = rgb(typeColours[type] || '#ffffff'); f.heatTint = TINT;   // (kept on: some moves reset the tint)
    }
  }

  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    const hp0 = target?.hp, result = hit.call(b, attacker, target, move, opts);
    if (target && KECLEON_DEX.test(target.spec?.dex || '') && target.hp < hp0 && target.hp > 0 && move?.type && target.types.join() !== move.type) {
      target.types = [move.type]; changed.set(target, move.type);
      b.text?.(target.x, target.y - (target.bodyH || 30) - 20, `COLOR CHANGE! ${target.name} TURNED ${move.type.toUpperCase()}!`, { kind: 'status', color: typeColours[move.type] || '#ffffff', life: 70 });
    }
    return result;
  };

  return { tick };
}
