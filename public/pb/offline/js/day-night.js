// Day and night in battle - a rule of this game, not of the main games (there, no move or ability turns the time of day). It follows
// the movies' legends of light and dark: Lunala, Necrozma (it swallows the light, as in Ultra Sun / Ultra Moon) and Darkrai bring the
// night as they come out; Solgaleo and Ultra Necrozma (its burst of light) a blazing day. Either lasts TIME_TICKS, as a weather does,
// and outlasts the Pokémon that brought it; the last to come out sets it.
// Night: Dark and Ghost moves hit harder; day: Psychic and Fairy moves (TIME_BOOST). The arena darkens at night, warms by day.
// Used by main.js: installDayNight (wraps b.hit; its tick every frame, its status for the tag over the arena) and timeSetterOf for
// the info panel.

/** How long a day or a night lasts once brought, in ticks (as long as a weather: 18 s). */
const TIME_TICKS = 1080;

/** The legends that turn the sky as they come out, by dex (the first match wins: Ultra Necrozma before Necrozma). */
const TIME_SETTERS = [
  { dex: /^0800-0003/, time: 'day', name: 'Blinding Light', text: 'A BLINDING LIGHT FILLED THE SKY!',
    desc: 'Ultra Necrozma bùng nổ ánh sáng: vừa ra sân là trời sáng rực 18 giây. Ban ngày chiêu Psychic và Fairy mạnh hơn 20%.' },
  { dex: /^0792/, time: 'night', name: 'Nightfall', text: 'NIGHT FELL OVER THE ARENA!',
    desc: 'Lunala, Pokémon "gọi trăng": vừa ra sân là màn đêm buông xuống 18 giây. Ban đêm chiêu Dark và Ghost mạnh hơn 20%.' },
  { dex: /^0791/, time: 'day', name: 'Daybreak', text: 'THE SUN BLAZED OVER THE ARENA!',
    desc: 'Solgaleo, Pokémon "nuốt mặt trời": vừa ra sân là trời sáng rực 18 giây. Ban ngày chiêu Psychic và Fairy mạnh hơn 20%.' },
  { dex: /^0800/, time: 'night', name: 'Light Devour', text: 'NECROZMA SWALLOWED THE LIGHT!',
    desc: 'Necrozma hút hết ánh sáng như trong Ultra Sun / Ultra Moon: vừa ra sân là trời tối 18 giây. Ban đêm chiêu Dark và Ghost mạnh hơn 20%.' },
  { dex: /^0491/, time: 'night', name: 'Dark Night', text: 'A PITCH-BLACK NIGHT FELL!',
    desc: 'Darkrai, Pokémon của bóng tối và ác mộng như trong phim: vừa ra sân là màn đêm buông xuống 18 giây. Ban đêm chiêu Dark và Ghost mạnh hơn 20%.' },
];

/** What each time of day boosts: the move types, and how much their attacker's Attack / Sp. Atk counts. */
export const TIME_BOOST = { night: { types: ['dark', 'ghost'], power: 1.2 }, day: { types: ['psychic', 'fairy'], power: 1.2 } };

const TIME_TAG = {
  night: { icon: '🌙', label: 'Ban đêm', color: '#a8b8ff', shade: [10, 14, 48], alpha: 0.62,
    help: 'Ban đêm: chiêu Dark và Ghost mạnh hơn 20%. Lunala, Necrozma, Darkrai gọi màn đêm khi ra sân; Solgaleo, Ultra Necrozma đem trời sáng lại.' },
  day: { icon: '🌞', label: 'Ban ngày', color: '#ffd870', shade: [255, 214, 120], alpha: 0.14,
    help: 'Ban ngày rực rỡ: chiêu Psychic và Fairy mạnh hơn 20%. Solgaleo, Ultra Necrozma đem trời sáng khi ra sân; Lunala, Necrozma, Darkrai gọi màn đêm.' },
};

/**
 * The time setter a species is, by its dex.
 * @param {string} dex the species' dex ('0792', '0800-0003'…)
 * @returns {{ time: 'day'|'night', name: string, text: string, desc: string } | null}
 */
export function timeSetterOf(dex) {
  return (dex && TIME_SETTERS.find(s => s.dex.test(dex))) || null;
}

/**
 * Runs day and night in one battle: wraps b.hit (the boost) and draws the arena's shade.
 * @param {object} b the engine's battle
 * @returns {{ tick: () => void, status: () => ({ icon: string, label: string, seconds: number, color: string, help: string } | null) }}
 *   tick: once per engine tick; status: the time of day to show over the arena, null when none was brought
 */
export function installDayNight(b) {
  const onField = new Map();   // fighter out → the setter it was when last seen (a Mega / Ultra Burst change counts as coming out)
  let time = null;             // { kind, until }: the time of day brought, while it lasts
  let shade = 0, shadeKind = 'night';   // (the arena's tint fades in and out over a second)

  function bring(f, setter) {
    time = { kind: setter.time, until: b.tick + TIME_TICKS };
    shadeKind = setter.time;
    const y = f.y - (f.bodyH || 30) - 14, color = TIME_TAG[setter.time].color;
    b.text?.(f.x, y - 18, `${setter.name.toUpperCase()}!`, { kind: 'status', color, life: 70 });
    b.text?.(f.x, y, setter.text, { kind: 'status', color, life: 80 });
  }

  function tick() {
    const fighters = b.fighters.filter(f => f && !f.hidden && !f.fainted);
    for (const f of fighters) {
      const setter = timeSetterOf(f.spec?.dex);
      if (onField.get(f) !== setter) { onField.set(f, setter); if (setter) bring(f, setter); }
    }
    for (const f of [...onField.keys()]) if (!fighters.includes(f)) onField.delete(f);
    if (time && time.until <= b.tick) time = null;
    shade += ((time ? 1 : 0) - shade) * 0.05;
  }

  // the arena's tint under the fighters (the ground layer), so they stand out of the dark
  b.visual({ layer: 'ground', owner: 'arena', draw: ctx => {
    if (shade < 0.01 || !b.bounds) return;
    const { minX, maxX, minY, maxY } = b.bounds, tag = TIME_TAG[shadeKind], margin = 800;
    ctx.save();
    ctx.fillStyle = `rgba(${tag.shade.join(',')},${(tag.alpha * shade).toFixed(3)})`;
    ctx.fillRect(minX - margin, minY - margin, maxX - minX + margin * 2, maxY - minY + margin * 2);
    ctx.restore();
  } });

  const hit = b.hit;
  b.hit = (attacker, target, move, opts) => {
    const boost = time && TIME_BOOST[time.kind];
    if (!boost || !move || !attacker?.st || !boost.types.includes(move.type) || (move.cat !== 'phys' && move.cat !== 'spec')) return hit.call(b, attacker, target, move, opts);
    const stat = move.cat === 'phys' ? 'atk' : 'spa';
    attacker.st[stat] *= boost.power;   // (the damage is worked out from it; put back right after)
    try { return hit.call(b, attacker, target, move, opts); } finally { attacker.st[stat] /= boost.power; }
  };

  function status() {
    if (!time) return null;
    const tag = TIME_TAG[time.kind];
    return { icon: tag.icon, label: tag.label, color: tag.color, help: tag.help, seconds: Math.max(0, Math.ceil((time.until - b.tick) / 60)) };
  }

  return { tick, status };
}
