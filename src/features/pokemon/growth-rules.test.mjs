import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAT_KEYS, MAX_EV_PER_STAT, MAX_EV_TOTAL, createEvs, countEvs, addEffort, calculateEffortYield, calculateStat, calculateHp,
  calculateIvPercent, findWildLevelBand, findWildLevelRange, rollWildLevel, WILD_LEVEL_SPREAD, WILD_LOW_LEVEL_SHARE,
  readFriendship, addFriendship, findCareWaitMs, MAX_FRIENDSHIP, FRIENDSHIP_GAINS, CARE_COOLDOWN_MS,
  changeEffort, boostEffortYield, findEvolution, EVOLVE_FRIENDSHIP, findBirthForm,
} from './growth-rules.js';

const zeroEvs = () => createEvs();

test('saved effort points are cleaned: whole numbers 0..252, at most 510 in all', () => {
  assert.deepEqual(createEvs(), { hp: 0, atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 });
  assert.deepEqual(createEvs({ hp: -5, atk: 1.5, def: '9', spAtk: 999 }), { hp: 0, atk: 0, def: 0, spAtk: 252, spDef: 0, spd: 0 });
  const tooMany = createEvs({ hp: 252, atk: 252, def: 252 });
  assert.equal(countEvs(tooMany), MAX_EV_TOTAL);
  assert.equal(tooMany.def, MAX_EV_TOTAL - 2 * MAX_EV_PER_STAT);
});

test('effort points stop at 252 per stat and 510 in all', () => {
  let evs = zeroEvs();
  for (let i = 0; i < 200; i++) evs = addEffort(evs, { atk: 3 });
  assert.equal(evs.atk, MAX_EV_PER_STAT);
  for (let i = 0; i < 200; i++) evs = addEffort(evs, { spd: 3, hp: 2 });
  assert.equal(countEvs(evs), MAX_EV_TOTAL);
  for (const stat of STAT_KEYS) assert.ok(evs[stat] <= MAX_EV_PER_STAT);
  const before = { ...evs };
  addEffort(evs, { def: 3 });
  assert.deepEqual(evs, before, 'addEffort returns a new object');
});

test('vitamins and feathers add effort within the caps, berries take it away without going below 0', () => {
  const evs = { ...zeroEvs(), atk: 248 };
  assert.equal(changeEffort(evs, 'atk', 10).atk, MAX_EV_PER_STAT);
  assert.equal(changeEffort(evs, 'def', 1).def, 1);
  assert.equal(changeEffort(evs, 'atk', -10).atk, 238);
  assert.equal(changeEffort(zeroEvs(), 'spd', -10).spd, 0);
  const full = { hp: 252, atk: 252, def: 6, spAtk: 0, spDef: 0, spd: 0 };
  assert.equal(countEvs(changeEffort(full, 'spd', 10)), MAX_EV_TOTAL);
  assert.equal(evs.atk, 248, 'changeEffort returns a new object');
});

test('power items add 8 effort to their stat and Macho Brace doubles what is earned', () => {
  assert.deepEqual(boostEffortYield({ atk: 3 }, null), { atk: 3 });
  assert.deepEqual(boostEffortYield({ atk: 3 }, { hold: true }), { atk: 3 });
  const withWeight = boostEffortYield({ atk: 3 }, { power: { stat: 'hp', amount: 8 } });
  assert.equal(withWeight.hp, 8);
  assert.equal(withWeight.atk, 3);
  const withBrace = boostEffortYield({ spd: 2 }, { effortMultiplier: 2 });
  assert.equal(withBrace.spd, 4);
  assert.equal(withBrace.atk, 0);
});

test('a defeated species gives effort to its best base stat, stronger species give more', () => {
  const machamp = { hp: 90, atk: 130, def: 80, spAtk: 65, spDef: 85, spd: 55 };
  const magikarp = { hp: 20, atk: 10, def: 55, spAtk: 15, spDef: 20, spd: 80 };
  const ampharosLike = { hp: 60, atk: 60, def: 60, spAtk: 80, spDef: 70, spd: 70 };
  assert.deepEqual(calculateEffortYield(machamp), { atk: 3 });
  assert.deepEqual(calculateEffortYield(magikarp), { spd: 1 });
  assert.deepEqual(calculateEffortYield(ampharosLike), { spAtk: 2 });
  assert.deepEqual(calculateEffortYield({ hp: 50, atk: 50, def: 50, spAtk: 50, spDef: 50, spd: 50 }), { hp: 1 });
});

test('effort points raise stats like the original games (4 points = 1 stat at Lv 100)', () => {
  assert.equal(calculateStat(100, 100, 31, 0), 236);
  assert.equal(calculateStat(100, 100, 31, 252), 299);
  assert.equal(calculateHp(100, 100, 31, 252), 404);
  assert.equal(calculateStat(100, 50, 31), calculateStat(100, 50, 31, 0));
  // cùng cấp, con có điểm nỗ lực (luyện bằng chiến đấu) mạnh hơn con lên cấp bằng kẹo
  assert.ok(calculateStat(80, 30, 15, 120) > calculateStat(80, 30, 15, 0));
});

test('IV percent compares a Pokémon with a perfect one', () => {
  assert.equal(calculateIvPercent({ hp: 31, atk: 31, def: 31, spAtk: 31, spDef: 31, spd: 31 }), 100);
  assert.equal(calculateIvPercent({ hp: 0, atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 }), 0);
  assert.equal(calculateIvPercent({ hp: 31, atk: 31, def: 31, spAtk: 0, spDef: 0, spd: 0 }), 50);
});

test('wild level bands follow the evolution stage', () => {
  assert.deepEqual(findWildLevelBand(1), [2, 33]);
  assert.deepEqual(findWildLevelBand(2), [33, 55]);
  assert.deepEqual(findWildLevelBand(3), [55, 100]);
  assert.deepEqual(findWildLevelBand(0), [2, 100], 'species that never evolve appear at any level');
  // tự tiến hoá ở Lv 30 thì ngoài tự nhiên không gặp dạng này từ Lv 30
  assert.deepEqual(findWildLevelBand(1, 30), [2, 29]);
  assert.deepEqual(findWildLevelBand(2, 55), [33, 54]);
});

test('a species only appears in areas whose levels reach its band', () => {
  assert.equal(findWildLevelRange(10, [55, 100]), null);
  assert.deepEqual(findWildLevelRange(10, [2, 29]), [10 - WILD_LEVEL_SPREAD, 10 + WILD_LEVEL_SPREAD]);
  assert.deepEqual(findWildLevelRange(31, [33, 54]), [33, 35]);
  assert.deepEqual(findWildLevelRange(3, [2, 100]), [2, 7]);
  for (let run = 0; run < 100; run++) {
    const level = rollWildLevel(31, [33, 54], Math.random);
    assert.ok(level >= 33 && level <= 35);
  }
  assert.equal(rollWildLevel(10, [55, 100], Math.random), null);
  // lần gieo đầu chọn kiểu cấp (thường hay thấp hẳn), lần sau chọn cấp trong khoảng đó
  const rolls = (...values) => () => values.shift();
  assert.equal(rollWildLevel(20, [2, 100], rolls(0.5, 0)), 20 - WILD_LEVEL_SPREAD);
  assert.equal(rollWildLevel(20, [2, 100], () => 0.999), 20 + WILD_LEVEL_SPREAD);
  // cấp thấp hẳn: xuống tới nửa cấp vùng, nhưng không dưới khoảng cấp của dạng tiến hoá
  assert.equal(rollWildLevel(20, [2, 100], rolls(0, 0)), 20 * WILD_LOW_LEVEL_SHARE);
  assert.equal(rollWildLevel(40, [33, 54], rolls(0, 0)), 33);
  assert.equal(rollWildLevel(3, [2, 100], rolls(0, 0)), 2);
  for (let run = 0; run < 200; run++) {
    const level = rollWildLevel(40, [2, 100], Math.random);
    assert.ok(level >= 40 * WILD_LOW_LEVEL_SHARE && level <= 40 + WILD_LEVEL_SPREAD);
  }
});

test('friendship stays between 0 and 100 in steps of 0.1', () => {
  assert.equal(readFriendship(undefined), 0);
  assert.equal(readFriendship('50'), 0);
  assert.equal(readFriendship(-3), 0);
  assert.equal(readFriendship(250), MAX_FRIENDSHIP);
  assert.equal(readFriendship(12.345), 12.3);
  assert.equal(addFriendship(0.1, 0.2), 0.3);
  let friendship = 0;
  for (let i = 0; i < 10; i++) friendship = addFriendship(friendship, FRIENDSHIP_GAINS.pet);
  assert.equal(friendship, 3);
  assert.equal(addFriendship(99.9, 0.6), MAX_FRIENDSHIP);
});

test('petting and playing wait for their cooldown', () => {
  assert.equal(findCareWaitMs('pet', undefined, 1000), 0);
  assert.equal(findCareWaitMs('pet', 1000, 1000), CARE_COOLDOWN_MS.pet);
  assert.equal(findCareWaitMs('play', 1000, 1000 + CARE_COOLDOWN_MS.play), 0);
  assert.equal(findCareWaitMs('play', 1000, 1000 + CARE_COOLDOWN_MS.play - 5), 5);
});

test('an evolution branch needs its item, level, friendship, time of day and gender', () => {
  const scyther = [{ into: 'scizor', item: 'metal_coat' }, { into: 'kleavor', item: 'black_augurite' }];
  const mon = { level: 5, friendship: 0, gender: 'male' };
  assert.equal(findEvolution(scyther, mon, null), null);
  assert.equal(findEvolution(scyther, mon, 'black_augurite').into, 'kleavor');
  assert.equal(findEvolution(scyther, mon, 'fire_stone'), null);
  assert.equal(findEvolution(undefined, mon, null), null);

  // Milcery: viên kẹo nào cũng được, nhưng không tự tiến hoá khi lên cấp
  const milcery = [{ into: 'alcremie', items: ['strawberry_sweet', 'love_sweet'] }];
  assert.equal(findEvolution(milcery, mon, 'love_sweet').into, 'alcremie');
  assert.equal(findEvolution(milcery, mon, 'fire_stone'), null);
  assert.equal(findEvolution(milcery, mon, null), null);

  const kirlia = [{ into: 'gardevoir', level: 30 }, { into: 'gallade', item: 'dawn_stone', gender: 'male' }];
  assert.equal(findEvolution(kirlia, { level: 29 }, null), null);
  assert.equal(findEvolution(kirlia, { level: 30 }, null).into, 'gardevoir');
  assert.equal(findEvolution(kirlia, { level: 5, gender: 'female' }, 'dawn_stone'), null);
  assert.equal(findEvolution(kirlia, { level: 5, gender: 'male' }, 'dawn_stone').into, 'gallade');

  const eevee = [{ into: 'espeon', friendship: true, time: 'day' }, { into: 'umbreon', friendship: true, time: 'night' }];
  const friend = { level: 5, friendship: EVOLVE_FRIENDSHIP };
  assert.equal(findEvolution(eevee, { ...friend, friendship: EVOLVE_FRIENDSHIP - 0.1 }, null, 'day'), null);
  assert.equal(findEvolution(eevee, friend, null, 'day').into, 'espeon');
  assert.equal(findEvolution(eevee, friend, null, 'night').into, 'umbreon');
  assert.equal(findEvolution(eevee, friend, null, 'dusk'), null);

  // Sylveon đứng trước: đủ thân thiết mà biết chiêu hệ Tiên thì thành Sylveon dù là ban ngày
  const withSylveon = [{ into: 'sylveon', friendship: true, moveType: 'fairy' }, ...eevee];
  assert.equal(findEvolution(withSylveon, { ...friend, moveTypes: ['normal', 'fairy'] }, null, 'day').into, 'sylveon');
  assert.equal(findEvolution(withSylveon, { ...friend, moveTypes: ['normal'] }, null, 'day').into, 'espeon');

  const tyrogue = [{ into: 'hitmonlee', level: 30, atkVsDef: 1 }, { into: 'hitmonchan', level: 30, atkVsDef: -1 }, { into: 'hitmontop', level: 30, atkVsDef: 0 }];
  assert.equal(findEvolution(tyrogue, { level: 30, atk: 50, def: 40 }, null).into, 'hitmonlee');
  assert.equal(findEvolution(tyrogue, { level: 30, atk: 40, def: 50 }, null).into, 'hitmonchan');
  assert.equal(findEvolution(tyrogue, { level: 30, atk: 45, def: 45 }, null).into, 'hitmontop');

  const toxel = [{ into: 'toxtricity', level: 30, natures: ['hardy'] }, { into: 'toxtricity_low_key', level: 30, natures: ['timid'] }];
  assert.equal(findEvolution(toxel, { level: 30, nature: 'timid' }, null).into, 'toxtricity_low_key');

  // Shedinja không thay Ninjask
  const nincada = [{ into: 'ninjask', level: 30 }, { into: 'shedinja', level: 30, extra: true }];
  assert.equal(findEvolution(nincada, { level: 30 }, null).into, 'ninjask');
});

test('a newborn female takes the female form, other forms follow their chances, the rest stay the base species', () => {
  const meowstic = { femaleForm: 'meowstic_f' };
  assert.equal(findBirthForm(meowstic, 'female', 0.99), 'meowstic_f');
  assert.equal(findBirthForm(meowstic, 'male', 0), null);
  const pumpkaboo = { birthForms: [['pumpkaboo_small', 0.3], ['pumpkaboo_large', 0.2], ['pumpkaboo_super', 0.1]] };
  assert.equal(findBirthForm(pumpkaboo, null, 0), 'pumpkaboo_small');
  assert.equal(findBirthForm(pumpkaboo, null, 0.35), 'pumpkaboo_large');
  assert.equal(findBirthForm(pumpkaboo, null, 0.55), 'pumpkaboo_super');
  assert.equal(findBirthForm(pumpkaboo, null, 0.61), null);
  assert.equal(findBirthForm({}, 'female', 0), null);
});
