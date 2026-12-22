// Terapagos (Scarlet / Violet: The Indigo Disk) in battle. Its form changes are main.js's signature mechanic (SIGS.terapagos: Tera
// Shift turns it Terastal as it comes out, Terastallize on a press turns it Stellar); this module runs what those forms do:
//  - Tera Shell (Terastal Form): at full HP every hit on it lands as not very effective;
//  - Stellar Form: its moves hit 20% harder, and Teraform Zero clears the weather and the terrains as it takes the form.
// The Stellar Form has no sprites of its own (PMD SpriteCollab has none): it keeps the Terastal look with a starry glow, and takes the
// Stellar Form's stats (stellarSpec).
// Used by main.js: stellarSpec for the form's spec, installTera (wraps b.hit; its tick every frame).

const TERASTAL_DEX = '1024-0001';
/** The Stellar Form's base stats (the games'). */
const STELLAR_BASE = { hp: 160, atk: 105, def: 110, spa: 130, spd: 110, spe: 85 };
/** How much harder a Stellar Terapagos's moves hit: its attacking stat counts this much more. */
const STELLAR_POWER = 1.2;
const NOT_VERY_EFFECTIVE = 0.5;
/** Its heights in the games, in metres: the Stellar Form is drawn from the Terastal sprite, made that much taller (the engine's pbFit) */
const TERASTAL_HEIGHT_M = 0.3, STELLAR_HEIGHT_M = 1.7;
const STAR_COLOURS = [[255, 120, 150], [255, 220, 90], [110, 210, 255], [170, 120, 255], [255, 255, 255]];

/** The info panel's line for Terapagos. */
export const TERA_DESC = 'Tera Shift: vừa ra sân Terapagos hoá dạng Terastal. Tera Shell: còn đầy máu thì mọi đòn đánh vào chỉ như đòn yếu hệ. Nút Terastallize (một lần mỗi trận): hoá dạng Stellar (HP 160, SpA 130), mọi chiêu mạnh hơn 20%, và Teraform Zero xoá thời tiết, địa hình trên sân. Dạng Stellar chưa có hình riêng nên giữ hình Terastal, phủ ánh sao.';

/**
 * The Stellar Form's spec: the Terastal one's look, the Stellar Form's stats and ability.
 * @param {object} terastal the Terastal Form's fighter spec
 * @returns {object} a spec for megaEvolve
 */
export function stellarSpec(terastal) {
  return { ...terastal, name: 'TERAPAGOS (STELLAR)', base: STELLAR_BASE, stellar: true, rkAbility: 'Teraform Zero', abilityName: 'TERAFORM ZERO',
    rkGiant: STELLAR_HEIGHT_M / TERASTAL_HEIGHT_M };
}

/**
 * Runs Tera Shell, the Stellar boost and Teraform Zero in one battle.
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installTera(b) {
  const stellar = new WeakSet();   // (fighters seen Stellar: Teraform Zero once, as each takes the form)
  const told = new WeakMap();      // attacker → the move use Tera Shell was told for

  function tick() {
    for (const f of b.fighters) {
      if (!f?.spec?.stellar || f.hidden || f.fainted) continue;
      if (!stellar.has(f)) { stellar.add(f); teraformZero(f); }
      if (b.tick % 5 === 0) sparkle(f);
    }
  }

  // Teraform Zero: the weather and the terrains are gone
  function teraformZero(f) {
    if (b.rk) b.rk.weather = null;
    b.weather14 = null;
    for (const t of b.rkTerrains || []) if (t.until > b.tick) t.until = b.tick;
    const y = f.y - (f.bodyH || 30) - 14;
    b.text?.(f.x, y - 18, 'TERAFORM ZERO!', { kind: 'status', color: '#d8c8ff', life: 70 });
    b.text?.(f.x, y, 'THE WEATHER AND TERRAIN VANISHED!', { kind: 'status', color: '#ffffff', life: 80 });
  }

  function sparkle(f) {
    const a = Math.random() * Math.PI * 2, r = (f.bodyH || 30) * .6, c = STAR_COLOURS[Math.floor(Math.random() * STAR_COLOURS.length)];
    b.fx?.add({ x: f.x + Math.cos(a) * r, y: f.y - (f.bodyH || 30) * .5 + Math.sin(a) * r * .6, vx: 0, vy: -.4, life: 26, size: 3.5, size1: 1, stops: [[0, c, 1], [1, c, 0]], shape: 'star', glow: 2, add: true });
  }

  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    if (!move || !target || !(move.power > 0)) return hit.call(b, attacker, target, move, opts);
    const undo = [];
    const scale = (f, stat, k) => { f.st[stat] *= k; undo.push(() => { f.st[stat] /= k; }); };
    if (attacker?.spec?.stellar && (move.cat === 'phys' || move.cat === 'spec')) scale(attacker, move.cat === 'phys' ? 'atk' : 'spa', STELLAR_POWER);
    const shell = target.spec?.dex === TERASTAL_DEX && !target.spec.stellar && target.hp >= target.maxHp ? b.typeEff(move.type, target.types) / NOT_VERY_EFFECTIVE : 0;
    if (shell > 1) {   // (Tera Shell: worked out as not very effective, through its defense)
      scale(target, move.cat === 'phys' ? 'def' : 'spd', shell);
      if (!attacker?.action || told.get(attacker) !== attacker.action) {
        if (attacker?.action) told.set(attacker, attacker.action);
        b.text?.(target.x, target.y - (target.bodyH || 30) - 20, 'TERA SHELL!', { kind: 'status', color: '#9ae8ff', life: 60 });
      }
    }
    try { return hit.call(b, attacker, target, move, opts); } finally { undo.forEach(f => f()); }
  };

  return { tick };
}
