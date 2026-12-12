import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findCloak, findCream, findEvolvedLook, findLook, findSeason, findTrimEnd, readLook, rollBirthLook, TRIM_DAYS,
} from './look-rules.js';

// bảng ngoại hình thật (tools/import-sprite-variants.mjs) để bắt tên hoạ tiết gõ sai
globalThis.window = globalThis;
globalThis.PG = globalThis.PG || {};
await import('../../data/pokemon/sprite-variants.js');
const tables = PG.SPECIES_LOOKS;
const BIOMES = ['grass', 'forest', 'deepforest', 'sand', 'desert', 'rock', 'snow', 'swamp', 'volcano', 'water', 'ocean', 'town'];
const always = (value) => () => value;

test('Vivillon takes the pattern of the place where its Scatterbug was born, and every pattern is found somewhere', () => {
  const born = (biome, regionId) => rollBirthLook(tables, 'scatterbug', { biome, regionId }, Math.random);
  assert.equal(born('snow', 1), 'icysnow');
  assert.equal(born('snow', 2), 'polar');
  assert.equal(born('grass', 1), null, 'meadows give the Meadow pattern');
  assert.equal(rollBirthLook(tables, 'scatterbug', undefined, Math.random), null, 'an egg or a gift has the Meadow pattern');
  const found = new Set(BIOMES.flatMap((biome) => [born(biome, 1), born(biome, 2)]));
  assert.deepEqual([...found].filter(Boolean).sort(), Object.keys(tables.vivillon.looks).sort());
});

test('random looks include the original look', () => {
  assert.equal(rollBirthLook(tables, 'unown', null, always(0)), null);
  assert.equal(rollBirthLook(tables, 'unown', null, always(0.999)), 'question');
  assert.equal(rollBirthLook(tables, 'florges', null, always(0.5)) in tables.florges.looks, true);
  assert.equal(rollBirthLook(tables, 'pikachu', null, always(0.5)), null, 'species without looks');
});

test('Shellos and Burmy look like the place they were born', () => {
  assert.equal(rollBirthLook(tables, 'shellos', { biome: 'water', east: true }, Math.random), 'east');
  assert.equal(rollBirthLook(tables, 'gastrodon', { biome: 'water', east: false }, Math.random), null);
  assert.equal(rollBirthLook(tables, 'burmy', { biome: 'desert' }, Math.random), 'sandy');
  assert.equal(rollBirthLook(tables, 'burmy', { biome: 'forest' }, Math.random), null);
});

test('Burmy wears the cloak of the ground it last battled on', () => {
  assert.equal(findCloak('sand'), 'sandy');
  assert.equal(findCloak('cave'), 'sandy');
  assert.equal(findCloak('gym:fire'), 'trash');
  assert.equal(findCloak('league'), 'trash');
  assert.equal(findCloak('grass'), null);
  assert.equal(findCloak(undefined), null);
});

test('Deerling and Sawsbuck follow the real season, whatever was saved', () => {
  assert.equal(findSeason(new Date(2026, 11, 12)), 'winter');
  assert.equal(findSeason(new Date(2026, 3, 1)), null, 'spring is the original look');
  assert.equal(findSeason(new Date(2026, 6, 1)), 'summer');
  assert.equal(findSeason(new Date(2026, 9, 1)), 'autumn');
  assert.equal(findLook(tables, 'sawsbuck', { look: 'summer' }, new Date(2026, 0, 5)), 'winter');
});

test('a Furfrou trim grows back after a few days', () => {
  const now = new Date(2026, 11, 12);
  const trimmed = { look: 'heart', lookUntil: findTrimEnd(now.getTime()) };
  assert.equal(findLook(tables, 'furfrou', trimmed, now), 'heart');
  assert.equal(findLook(tables, 'furfrou', trimmed, new Date(now.getTime() + TRIM_DAYS * 24 * 3600 * 1000)), null);
  assert.equal(findLook(tables, 'furfrou', { look: 'heart' }, now), null, 'never trimmed');
});

test('saved looks are kept only when the species really has them', () => {
  assert.equal(readLook(tables, 'unown', 'b'), 'b');
  assert.equal(readLook(tables, 'unown', 'zz'), null);
  assert.equal(readLook(tables, 'unown', '__proto__'), null);
  assert.equal(readLook(tables, 'spewpa', 'polar'), 'polar', 'Spewpa carries the pattern of its Vivillon');
  assert.equal(findLook(tables, 'spewpa', { look: 'polar' }, new Date()), null, 'but does not show it');
  assert.equal(findLook(tables, 'vivillon', { look: 'polar' }, new Date()), 'polar');
});

test('Alcremie cream depends on the time Milcery evolves', () => {
  assert.equal(findCream('dusk', 0.7), 'rainbowswirl');
  assert.equal(findCream('night', 0), 'matchacream');
  assert.equal(findCream('dawn', 0), null, 'dawn counts as day: Vanilla Cream');
  assert.equal(findEvolvedLook('alcremie', null, 'day', 0.3), 'rubycream');
  assert.equal(findEvolvedLook('gastrodon', 'east', 'day', 0.3), 'east');
  const creams = new Set(['day', 'night', 'dusk'].flatMap((period) => [0, 0.25, 0.5, 0.75].map((roll) => findCream(period, roll))));
  assert.deepEqual([...creams].filter(Boolean).sort(), Object.keys(tables.alcremie.looks).sort());
});
