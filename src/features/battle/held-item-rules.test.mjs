import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findStatMultiplier, findPowerMultiplier, findCritMultiplier, findEffectiveness, findTickHpRatio, shouldEndure,
  findCooldownMultiplier, QUICK_CLAW_COOLDOWN, shouldEatResistBerry, findExtraCritChance,
} from './held-item-rules.js';

const anyone = { species: 'pikachu', canEvolve: true };
const fullyEvolved = { species: 'raichu', canEvolve: false };

// bảng khắc hệ thu nhỏ đủ cho test, cùng cách nhân như PG.effectiveness
const CHART = { ground: { flying: 0, electric: 2, grass: 0.5 }, normal: { ghost: 0 }, fire: { grass: 2 } };
const effectivenessOf = (moveType, types) => types.reduce((product, type) => product * (CHART[moveType][type] ?? 1), 1);

test('stat items only work for their species, and Eviolite only before the last evolution', () => {
  assert.equal(findStatMultiplier(null, 'atk', anyone), 1);
  assert.equal(findStatMultiplier({ statMultipliers: { atk: 1.5 } }, 'atk', anyone), 1.5);
  assert.equal(findStatMultiplier({ statMultipliers: { atk: 1.5 } }, 'spAtk', anyone), 1);
  const lightBall = { statMultipliers: { atk: 2, spAtk: 2 }, forSpecies: ['pikachu'] };
  assert.equal(findStatMultiplier(lightBall, 'spAtk', anyone), 2);
  assert.equal(findStatMultiplier(lightBall, 'spAtk', fullyEvolved), 1);
  const eviolite = { statMultipliers: { def: 1.5, spDef: 1.5 }, needsEvolution: true };
  assert.equal(findStatMultiplier(eviolite, 'def', anyone), 1.5);
  assert.equal(findStatMultiplier(eviolite, 'def', fullyEvolved), 1);
});

test('attack items boost the right moves', () => {
  const ember = { type: 'fire', special: true }, tackle = { type: 'normal' };
  assert.equal(findPowerMultiplier({ boostType: 'fire' }, ember, anyone, 1, 1), 1.2);
  assert.equal(findPowerMultiplier({ boostType: 'fire' }, tackle, anyone, 1, 1), 1);
  assert.equal(findPowerMultiplier({ boostType: 'normal', boostPower: 1.1 }, tackle, anyone, 1, 1), 1.1);
  assert.equal(findPowerMultiplier({ boostTypes: ['fire', 'dragon'], forSpecies: ['raichu'] }, ember, anyone, 1, 1), 1);
  assert.equal(findPowerMultiplier({ damageBoost: { multiplier: 1.3, moves: 'all' } }, tackle, anyone, 1, 1), 1.3);
  assert.equal(findPowerMultiplier({ damageBoost: { multiplier: 1.1, moves: 'physical' } }, ember, anyone, 1, 1), 1);
  assert.equal(findPowerMultiplier({ damageBoost: { multiplier: 1.1, moves: 'special' } }, ember, anyone, 1, 1), 1.1);
  assert.equal(findPowerMultiplier({ damageBoost: { multiplier: 1.2, moves: 'superEffective' } }, ember, anyone, 2, 1), 1.2);
  assert.equal(findPowerMultiplier({ damageBoost: { multiplier: 1.2, moves: 'superEffective' } }, ember, anyone, 1, 1), 1);
});

test('Metronome grows 20% per repeated use up to double', () => {
  const metronome = { metronome: true }, tackle = { type: 'normal' };
  assert.equal(findPowerMultiplier(metronome, tackle, anyone, 1, 1), 1);
  assert.equal(findPowerMultiplier(metronome, tackle, anyone, 1, 3), 1.4);
  assert.equal(findPowerMultiplier(metronome, tackle, anyone, 1, 12), 2);
});

test('crit items, effectiveness changes and per-tick HP', () => {
  assert.equal(findCritMultiplier({ critMultiplier: 2 }, anyone), 2);
  assert.equal(findCritMultiplier({ critMultiplier: 3, forSpecies: ['chansey'] }, anyone), 1);
  assert.equal(findEffectiveness(null, 'ground', ['electric'], effectivenessOf), 2);
  assert.equal(findEffectiveness({ airBalloon: true }, 'ground', ['electric'], effectivenessOf), 0);
  assert.equal(findEffectiveness({ grounded: true }, 'ground', ['flying', 'electric'], effectivenessOf), 2);
  assert.equal(findEffectiveness({ ringTarget: true }, 'normal', ['ghost'], effectivenessOf), 1);
  assert.equal(findEffectiveness({ ringTarget: true }, 'ground', ['flying', 'grass'], effectivenessOf), 0.5);
  const leftovers = { tick: { hpRatio: 1 / 16 } };
  const blackSludge = { tick: { hpRatio: 1 / 16, nonPoisonHpRatio: -1 / 8 } };
  assert.equal(findTickHpRatio(null, ['normal']), 0);
  assert.equal(findTickHpRatio(leftovers, ['normal']), 1 / 16);
  assert.equal(findTickHpRatio(blackSludge, ['poison']), 1 / 16);
  assert.equal(findTickHpRatio(blackSludge, ['normal']), -1 / 8);
});

test('the extra crit roll for the new engine adds up to the item multiplier, capped at a sure crit', () => {
  // engine mới: lần tung thêm q rồi lần tung gốc c, tổng là q + (1 - q) * c
  const total = (base, multiplier) => { const extra = findExtraCritChance(base, multiplier); return extra + (1 - extra) * base; };
  assert.equal(findExtraCritChance(1 / 20, 1), 0);
  assert.ok(Math.abs(total(1 / 20, 2) - 1 / 10) < 1e-12);
  assert.ok(Math.abs(total(1 / 20, 3) - 3 / 20) < 1e-12);
  assert.ok(Math.abs(total(1 / 8, 4) - 1 / 2) < 1e-12);
  assert.equal(findExtraCritChance(1 / 8, 8), 1);
  assert.equal(findExtraCritChance(1 / 8, 16), 1);
});

test('Focus Sash holds at full HP only, Focus Band by chance, and Quick Claw sometimes halves the cooldown', () => {
  const sash = { endure: { fullHp: true } }, band = { endure: { chance: 0.1 } };
  assert.equal(shouldEndure(sash, 100, 100, 150, 0.5), true);
  assert.equal(shouldEndure(sash, 99, 100, 150, 0.5), false);
  assert.equal(shouldEndure(sash, 100, 100, 50, 0.5), false, 'a hit that does not knock out needs no help');
  assert.equal(shouldEndure(band, 40, 100, 60, 0.05), true);
  assert.equal(shouldEndure(band, 40, 100, 60, 0.5), false);
  assert.equal(findCooldownMultiplier({ quickClawChance: 0.2 }, 0.1), QUICK_CLAW_COOLDOWN);
  assert.equal(findCooldownMultiplier({ quickClawChance: 0.2 }, 0.9), 1);
  assert.equal(findCooldownMultiplier({ cooldownMultiplier: 1.2 }, 0.9), 1.2);
  assert.equal(findCooldownMultiplier(null, 0.1), 1);
});

test('quả giảm sát thương chỉ được ăn khi trúng đòn khắc hệ đúng hệ, Chilan với mọi đòn hệ Thường', () => {
  const occa = { resist: 'fire' }, chilan = { resist: 'normal', anyHit: true };
  assert.equal(shouldEatResistBerry(occa, 'fire', 2), true);
  assert.equal(shouldEatResistBerry(occa, 'fire', 1), false);
  assert.equal(shouldEatResistBerry(occa, 'water', 2), false);
  assert.equal(shouldEatResistBerry(chilan, 'normal', 1), true);
  assert.equal(shouldEatResistBerry(chilan, 'normal', 0), false);
  assert.equal(shouldEatResistBerry(undefined, 'fire', 2), false);
});
