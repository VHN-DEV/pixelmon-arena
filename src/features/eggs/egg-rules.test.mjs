import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHatchDurationMs, HATCH_TIERS, INCUBATOR_TYPES, createEggIvs, countPerfectIvs, GUARANTEED_PERFECT_IVS, DESTINY_KNOT_IV_COUNT, INHERITED_IV_COUNT,
  canBreed, findBaseSpecies, listMysteryEggSpecies, addDaycareMove,
} from './egg-rules.js';

// Dãy số "ngẫu nhiên" cố định để kết quả lặp lại được
function sequence(...values) {
  let index = 0;
  return () => values[index++ % values.length];
}

const base = (total) => ({ hp: total - 5, atk: 1, def: 1, spAtk: 1, spDef: 1, spd: 1 });

test('stronger species take longer to hatch, and a Super Incubator hatches faster', () => {
  assert.equal(getHatchDurationMs(base(318)), HATCH_TIERS[0].durationMs);
  assert.equal(getHatchDurationMs(base(479)), HATCH_TIERS[0].durationMs);
  assert.equal(getHatchDurationMs(base(480)), HATCH_TIERS[1].durationMs);
  assert.equal(getHatchDurationMs(base(600)), HATCH_TIERS[2].durationMs);
  assert.equal(getHatchDurationMs(base(600), INCUBATOR_TYPES.super.speed), HATCH_TIERS[2].durationMs / 1.5);
});

test('a hatched Pokémon always has at least the guaranteed perfect IVs, even from weak parents', () => {
  const weak = { hp: 0, atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
  for (let run = 0; run < 200; run++) {
    for (const ivs of [createEggIvs(), createEggIvs([weak, weak])]) {
      assert.ok(countPerfectIvs(ivs) >= GUARANTEED_PERFECT_IVS);
      for (const value of Object.values(ivs)) assert.ok(Number.isInteger(value) && value >= 0 && value <= 31);
    }
  }
});

test('a Day Care egg can pass on perfect IVs beyond the guaranteed ones', () => {
  const perfect = { hp: 31, atk: 31, def: 31, spAtk: 31, spDef: 31, spd: 31 };
  // mọi IV tự tung ra là 0: ba chỉ số thừa hưởng từ bố mẹ toàn 31, ba chỉ số còn lại được đảm bảo 31
  const ivs = createEggIvs([perfect, perfect], sequence(0));
  assert.equal(countPerfectIvs(ivs), 6);
  assert.equal(countPerfectIvs(createEggIvs([], sequence(0))), GUARANTEED_PERFECT_IVS);
});

test('a parent holding a Destiny Knot passes on 5 IVs instead of 3', () => {
  const parent = { hp: 17, atk: 17, def: 17, spAtk: 17, spDef: 17, spd: 17 };
  const countInherited = (ivs) => Object.values(ivs).filter((value) => value === 17).length;
  assert.equal(countInherited(createEggIvs([parent, parent], sequence(0))), INHERITED_IV_COUNT);
  assert.equal(countInherited(createEggIvs([parent, parent], sequence(0), DESTINY_KNOT_IV_COUNT)), DESTINY_KNOT_IV_COUNT);
});

test('only a male and a female sharing an egg group can breed', () => {
  const groups = { pikachu: ['field', 'fairy'], eevee: ['field'], magikarp: ['water-2', 'dragon'], mewtwo: ['undiscovered'], magneton: ['mineral'] };
  assert.equal(canBreed({ species: 'pikachu', gender: 'female' }, { species: 'eevee', gender: 'male' }, groups), true);
  assert.equal(canBreed({ species: 'pikachu', gender: 'male' }, { species: 'eevee', gender: 'male' }, groups), false);
  assert.equal(canBreed({ species: 'pikachu', gender: 'female' }, { species: 'magikarp', gender: 'male' }, groups), false);
  assert.equal(canBreed({ species: 'mewtwo', gender: 'female' }, { species: 'mewtwo', gender: 'male' }, groups), false);
  assert.equal(canBreed({ species: 'magneton', gender: null }, { species: 'magneton', gender: 'female' }, groups), false);
  assert.equal(canBreed({ species: 'pikachu', gender: 'female' }, null, groups), false);
  assert.equal(canBreed({ species: 'unknown', gender: 'female' }, { species: 'eevee', gender: 'male' }, groups), false);
});

test('a Day Care egg hatches into the first form of the mother line', () => {
  assert.equal(findBaseSpecies('venusaur', { venusaur: 'bulbasaur' }), 'bulbasaur');
  assert.equal(findBaseSpecies('magikarp', { gyarados: 'magikarp' }), 'magikarp');
});

test('Mystery Eggs hold first forms only, never legendaries nor forms picked at birth', () => {
  const species = {
    bulbasaur: { evolutions: [{ into: 'venusaur', level: 30 }] }, venusaur: {}, mewtwo: { legendary: true }, onix: {}, onix_small: { formOf: 'onix' },
    scyther: { evolutions: [{ into: 'scizor', item: 'metal_coat' }, { into: 'kleavor', item: 'black_augurite' }] }, scizor: {}, kleavor: {},
  };
  assert.deepEqual(listMysteryEggSpecies(species), ['bulbasaur', 'onix', 'scyther']);
});

test('a Pokémon raised at the Day Care forgets its oldest move to learn a new one', () => {
  assert.deepEqual(addDaycareMove(['tackle', 'growl'], 'ember', 4), ['tackle', 'growl', 'ember']);
  assert.deepEqual(addDaycareMove(['scratch', 'growl', 'ember', 'smokescreen'], 'dragon_rage', 4), ['growl', 'ember', 'smokescreen', 'dragon_rage']);
  assert.deepEqual(addDaycareMove(['scratch', 'ember'], 'ember', 4), ['scratch', 'ember']);
});
