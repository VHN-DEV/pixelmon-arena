// Genesect's Drives, as in the movie and the games: the Drive in its back cannon sets the type of its Techno Blast - Douse Water, Shock
// Electric, Burn Fire, Chill Ice. The engine has no Techno Blast, so the Drive turns its Normal-type moves (its Hyper Beam: a beam from
// that cannon) into the Drive's type. Changing Drives is main.js's signature mechanic (SIGS.genesect: a press picks the Drive whose type
// hits the foe hardest, its look the Drive's colour); this module makes the moves take the type.
// Used by main.js: DRIVE_DESC, driveType (the pick) and installDrive (wraps b.hit).

/** Each Drive's type, by the dex of the Genesect that carries it (pmd-sprites). */
const DRIVE_TYPE = { '0649-0001': 'water', '0649-0002': 'electric', '0649-0003': 'fire', '0649-0004': 'ice' };

/** The info panel's line. */
export const DRIVE_DESC = 'Drive: Genesect lắp băng Drive vào khẩu pháo sau lưng như trong phim, chiêu hệ Normal (như Hyper Beam, thay cho Techno Blast) mang hệ của băng: Douse (Water), Shock (Electric), Burn (Fire), Chill (Ice). Bấm để lắp băng có hệ đánh đối thủ mạnh nhất. Hồi 5 giây.';

/**
 * The type a Genesect's Drive gives its Normal-type moves.
 * @param {object} spec the fighter's spec
 * @returns {string|null} the type, or null without a Drive
 */
export function driveType(spec) {
  return DRIVE_TYPE[spec?.dex] || null;
}

/**
 * Makes a Genesect's Normal-type moves take its Drive's type in one battle.
 * @param {object} b the engine's battle
 */
export function installDrive(b) {
  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    const type = move?.type === 'normal' && move.power > 0 ? driveType(attacker?.spec) : null;
    return hit.call(b, attacker, target, type ? { ...move, type } : move, opts);   // (a copy: the move itself is shared)
  };
}
