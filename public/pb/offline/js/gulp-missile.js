// Gulp Missile (Cramorant). In the games Surf or Dive makes it catch prey; here any Water move it uses does (its moves vary). Above half
// its HP it catches an Arrokuda, at half or less a Pikachu, drawn in its beak. Hit by a foe's move while it holds one, it spits it at the
// attacker: a quarter of the attacker's max HP, and the Arrokuda lowers its Defense, the Pikachu paralyses it. Leaving the field, it
// drops the prey.
// Used by main.js: PREY_KEYS (loaded with a battle that has a Cramorant) and GULP_DESC, installGulpMissile (wraps b.hit; its tick every
// frame). The prey is drawn from a fighter of the engine's own class, made from its spec and never on the field (as hyperspace-hole.js).

const CRAMORANT_DEX = /^0845/;
/** The prey: roster keys, the one caught above half its HP first. */
export const PREY_KEYS = ['arrokuda', 'pikachu'];
const SPIT_SHARE = 1 / 4;
const PREY_SCALE = 0.9;

/** The info panel's line. */
export const GULP_DESC = 'Gulp Missile: Cramorant dùng chiêu Water là ngậm mồi (trong game là Surf hoặc Dive): còn trên 50% máu thì ngậm Arrokuda, từ 50% trở xuống thì ngậm Pikachu. Bị đối thủ đánh trúng khi đang ngậm mồi thì phun mồi vào kẻ đánh: mất 1/4 HP, Arrokuda làm giảm Def, Pikachu làm tê liệt. Tự động.';

/**
 * Runs Gulp Missile in one battle.
 * @param {object} b the engine's battle
 * @param {Object<string, object>} preySpecs the prey's fighter specs by roster key (PREY_KEYS), their sprites loaded; one missing is not drawn
 * @returns {{ tick: () => void }} tick: once per engine tick
 */
export function installGulpMissile(b, preySpecs) {
  const holding = new Map();       // Cramorant → { key, prey (its drawn fighter, or null) }
  const lastWater = new WeakMap();  // Cramorant → the tick its latest Water move began, when last looked at
  const visualOf = new WeakSet();

  const isCramorant = f => CRAMORANT_DEX.test(f?.spec?.dex || '');
  const waterAt = f => Math.max(-1, ...f.moves.filter(m => m.type === 'water').map(m => (f.lastUsed?.[m.name] <= b.tick ? f.lastUsed[m.name] : -1)));

  function tick() {
    for (const f of b.fighters) {
      if (!isCramorant(f) || f.hidden || f.fainted) continue;
      const at = waterAt(f), before = lastWater.get(f);
      lastWater.set(f, at);
      if (before != null && at > before && !holding.has(f)) gulp(f);
      if (!visualOf.has(f)) { visualOf.add(f); b.visual({ layer: 'depth', owner: 'arena', y: () => f.y + 1, draw: ctx => drawPrey(ctx, f) }); }
    }
    for (const f of holding.keys()) if (f.fainted || !b.fighters.includes(f)) holding.delete(f);   // (left the field: the prey is gone)
  }

  function gulp(f) {
    const key = f.hp / f.maxHp > .5 ? PREY_KEYS[0] : PREY_KEYS[1], spec = preySpecs[key];
    const prey = spec ? new f.constructor(b, spec, f.side) : null;
    if (prey) Object.assign(prey, { think() {}, baseScale: prey.scale });   // (never acts; its real-size scale kept)
    holding.set(f, { key, prey });
    b.text?.(f.x, f.y - (f.bodyH || 30) - 16, `${f.name} CAUGHT ${key === 'pikachu' ? 'A PIKACHU' : 'AN ARROKUDA'}!`, { kind: 'status', color: '#9ad8ff', life: 70 });
  }

  function spit(f, attacker) {
    const { key } = holding.get(f);
    holding.delete(f);
    b.chip(attacker, Math.max(1, Math.round(attacker.maxHp * SPIT_SHARE)));
    if (key === 'pikachu') b.applyStatus?.(b, attacker, 'par'); else b.changeStage(attacker, 'def', -1);
    b.text?.(f.x, f.y - (f.bodyH || 30) - 16, 'GULP MISSILE!', { kind: 'status', color: '#ffd870', life: 60 });
    const dx = attacker.x - f.x, dy = attacker.y - f.y, c = key === 'pikachu' ? [255, 220, 60] : [120, 170, 220];
    for (let i = 0; i < 10; i++) b.fx?.add({ x: f.x, y: f.y - (f.bodyH || 30) * .7, vx: dx / 14 + (Math.random() - .5), vy: dy / 14 - 1 + Math.random(), drag: .02, life: 16, size: 5, size1: 2, stops: [[0, [255, 255, 255], 1], [1, c, 0]], shape: 'shard', add: false });
  }

  // the prey in its beak: its fighter put there for the draw (as commander.js draws Tatsugiri)
  function drawPrey(ctx, f) {
    const h = holding.get(f);
    if (!h?.prey || f.hidden || f.fainted) return;
    const head = f.pt?.('head') || { x: f.x, y: f.y - (f.bodyH || 30) * .8 }, p = h.prey;
    Object.assign(p, { x: head.x + (Math.cos(f.ang || 0) >= 0 ? 6 : -6), y: head.y + 4, z: 0, dir: f.dir, scale: p.baseScale * PREY_SCALE });
    p.animT = (p.animT || 0) + 1;   // (its idle animation runs on; not p.update, which would move it)
    p.draw(ctx, b.scratch);
  }

  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    const hp0 = target?.hp, result = hit.call(b, attacker, target, move, opts);
    if (holding.has(target) && target.hp < hp0 && target.hp > 0 && attacker && attacker !== target && attacker.side !== target.side && !attacker.fainted) spit(target, attacker);
    return result;
  };

  return { tick };
}
