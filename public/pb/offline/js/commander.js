// Commander - Tatsugiri and Dondozo (Scarlet / Violet). In the games, in a Double Battle, Tatsugiri jumps into its ally Dondozo's mouth
// and commands it from there: Dondozo's stats rise by two stages, and its Order Up adds one more by Tatsugiri's form.
// Here a side has one Pokémon out at a time, so the pair works as a team member and its partner on the bench: while Dondozo is out and
// its team's Tatsugiri still stands (benched, so in its mouth), Dondozo gets +2 to every stat and +1 more by Tatsugiri's form (Curly:
// Attack, Droopy: Defense, Stretchy: Speed), and Tatsugiri shows in its mouth. It ends as Dondozo leaves the field (its stat stages
// reset then, the engine's own rule); Tatsugiri sent out fights on its own.
// Used by main.js: installCommander at the battle's start, its tick every frame.
// shortcut: Doubles (both out side by side) is not handled, upgrade by hiding Tatsugiri in Dondozo's mouth there

const DONDOZO_DEX = '0977';
const TATSUGIRI_DEX = /^0978/;

/** Stat stages Commander gives Dondozo, and the one more each Tatsugiri form adds (by dex; Curly, the plain one, and its Mega: Attack). */
const COMMAND_STAGES = 2;
const FORM_STAT = { '0978-0001': 'spe', '0978-0002': 'def' };
const STATS = ['atk', 'def', 'spa', 'spd', 'spe'];
const STAT_NAME = { atk: 'ATTACK', def: 'DEFENSE', spe: 'SPEED' };
const IN_MOUTH_SCALE = 1.6;   // (Tatsugiri is 0.3 m tall: drawn a little larger in Dondozo's mouth, to be seen)

/** The info panel's line for both Pokémon. */
export const COMMANDER_DESC = 'Commander: khi Dondozo ra sân mà Tatsugiri cùng đội còn đứng được, Tatsugiri nhảy vào miệng Dondozo chỉ huy (như trong Scarlet / Violet): Dondozo +2 mọi chỉ số, thêm +1 theo kiểu Tatsugiri (Curly: Atk, Droopy: Def, Stretchy: Spe). Hết khi Dondozo rời sân. Tự động.';

/**
 * Pairs each team's Dondozo with its Tatsugiri and runs Commander for them in one battle.
 * @param {object} b the engine's battle
 * @param {object[][]} teams each team's fighters (b.teams[i].mons, or a place's list)
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installCommander(b, teams) {
  const pairs = teams.flatMap(mons => {
    const dondozo = mons.find(f => f?.spec?.dex === DONDOZO_DEX), tatsugiri = mons.find(f => TATSUGIRI_DEX.test(f?.spec?.dex || ''));
    return dondozo && tatsugiri ? [{ dondozo, tatsugiri, formStat: FORM_STAT[tatsugiri.spec.dex] || 'atk', on: false }] : [];
  });
  for (const pair of pairs) {
    b.visual({ layer: 'depth', owner: 'arena', y: () => pair.dondozo.y + 1, draw: ctx => { if (pair.on) drawInMouth(ctx, b, pair); } });
  }

  function tick() {
    for (const pair of pairs) {
      const { dondozo: d, tatsugiri: t } = pair;
      const commanding = b.fighters.includes(d) && !d.hidden && !d.fainted && !t.fainted && !b.fighters.includes(t);
      if (commanding && !pair.on) command(pair);
      pair.on = commanding;
    }
  }

  function command({ dondozo: d, formStat }) {
    for (const stat of STATS) b.changeStage(d, stat, COMMAND_STAGES + (stat === formStat ? 1 : 0));
    const y = d.y - (d.bodyH || 30) - 14;
    b.text?.(d.x, y - 18, 'COMMANDER!', { kind: 'status', color: '#ffb070', life: 70 });
    b.text?.(d.x, y, `TATSUGIRI JUMPED INTO ITS MOUTH! ${STAT_NAME[formStat]} ROSE DRASTICALLY!`, { kind: 'status', color: '#ffd8a0', life: 90 });
    b.sfx?.('mega_xy_chime', .5, d.x, 1.6);
  }

  return { tick };
}

// Tatsugiri drawn at Dondozo's mouth: its own fighter (benched, so hidden) put there for the draw, then put back
function drawInMouth(ctx, b, { dondozo: d, tatsugiri: t }) {
  const head = d.pt?.('head') || { x: d.x, y: d.y - (d.bodyH || 30) * .8 };
  const kept = { x: t.x, y: t.y, z: t.z, hidden: t.hidden, alpha: t.alpha, dir: t.dir, scale: t.scale };
  Object.assign(t, { x: head.x + (Math.cos(d.ang || 0) >= 0 ? 4 : -4), y: head.y + 6, z: 0, hidden: false, alpha: 1, dir: d.dir, scale: (t.scale || 1) * IN_MOUTH_SCALE });
  try { t.draw(ctx, b.scratch); } finally { Object.assign(t, kept); }
}
