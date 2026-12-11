// More classic Gen 1-2 moves. Mọi chiêu khác và bảng học chiêu theo cấp nằm ở showdown-moves.js (tools/import-showdown-moves.mjs).
(function () {
  const { MOVES } = PG;

  Object.assign(MOVES, {
    slam:          { name: 'Slam',          type: 'normal',   power: 80,  kind: 'melee', range: 110 },
    slash:         { name: 'Slash',         type: 'normal',   power: 70,  kind: 'melee', critRatio: 2 },
    take_down:     { name: 'Take Down',     type: 'normal',   power: 90,  kind: 'dash', dashSpeed: 650, recoil: 0.25 },
    double_edge:   { name: 'Double-Edge',   type: 'normal',   power: 120, kind: 'dash', dashSpeed: 700, recoil: 0.33 },
    thief:         { name: 'Thief',         type: 'dark',     power: 60,  kind: 'melee' },
    mach_punch:    { name: 'Mach Punch',    type: 'fighting', power: 40,  kind: 'dash', dashSpeed: 1000 },
    brick_break:   { name: 'Brick Break',   type: 'fighting', power: 75,  kind: 'melee' },
    submission:    { name: 'Submission',    type: 'fighting', power: 80,  kind: 'dash', dashSpeed: 700, recoil: 0.25 },
    fire_punch:    { name: 'Fire Punch',    type: 'fire',     power: 75,  kind: 'melee', status: { kind: 'burn', chance: 0.1 } },
    ice_punch:     { name: 'Ice Punch',     type: 'ice',      power: 75,  kind: 'melee', status: { kind: 'freeze', chance: 0.1 } },
    thunder_punch: { name: 'Thunder Punch', type: 'electric', power: 75,  kind: 'melee', status: { kind: 'paralysis', chance: 0.1 } },
    flame_wheel:   { name: 'Flame Wheel',   type: 'fire',     power: 60,  kind: 'dash', dashSpeed: 800, status: { kind: 'burn', chance: 0.1 } },
    waterfall:     { name: 'Waterfall',     type: 'water',    power: 80,  kind: 'dash', dashSpeed: 750 },
    crabhammer:    { name: 'Crabhammer',    type: 'water',    power: 100, kind: 'melee', recharge: 1.2, critRatio: 2 },
    absorb:        { name: 'Absorb',        type: 'grass',    power: 30,  kind: 'projectile', speed: 420, size: 8, drain: 0.5 },
    blizzard:      { name: 'Blizzard',      type: 'ice',      power: 110, kind: 'area', radius: 150, recharge: 1.5, status: { kind: 'freeze', chance: 0.1 } },
    sludge:        { name: 'Sludge',        type: 'poison',   power: 65,  kind: 'projectile', speed: 440, size: 12, hazard: { kind: 'poison', dur: 1.5, r: 35, pct: 0.02 }, status: { kind: 'poison', chance: 0.3 } },
    bone_club:     { name: 'Bone Club',     type: 'ground',   power: 65,  kind: 'projectile', speed: 480, size: 12 },
    bonemerang:    { name: 'Bonemerang',    type: 'ground',   power: 80,  kind: 'projectile', speed: 440, size: 13, homing: true },
    peck:          { name: 'Peck',          type: 'flying',   power: 35,  kind: 'melee' },
    drill_peck:    { name: 'Drill Peck',    type: 'flying',   power: 80,  kind: 'dash', dashSpeed: 850 },
    fury_cutter:   { name: 'Fury Cutter',   type: 'bug',      power: 50,  kind: 'melee' },
    twineedle:     { name: 'Twineedle',     type: 'bug',      power: 45,  kind: 'projectile', speed: 560, size: 6, count: 2, spread: 0.1, status: { kind: 'poison', chance: 0.2 } },
    future_sight:  { name: 'Future Sight',  type: 'psychic',  power: 100, kind: 'strike', radius: 80, delay: 1.4 },
    dragon_claw:   { name: 'Dragon Claw',   type: 'dragon',   power: 80,  kind: 'melee' },
    dragon_breath: { name: 'Dragon Breath', type: 'dragon',   power: 60,  kind: 'projectile', speed: 480, size: 14, status: { kind: 'paralysis', chance: 0.3 } },
  });
})();
