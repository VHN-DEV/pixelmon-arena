import test from 'node:test';
import assert from 'node:assert/strict';
import { findEncounterTable, rollEncounter, findTimeSlot, STRAY_WEIGHT } from './encounter-rules.js';

// loài mẫu: đủ các kiểu sống
const SPECIES = {
  rattata: { types: ['normal'], habitat: ['grass'], gen: 1 },
  hoothoot: { types: ['normal', 'flying'], habitat: ['grass', 'forest'], gen: 2, activity: 'night' },
  pidgey: { types: ['normal', 'flying'], habitat: ['grass', 'forest'], gen: 1, activity: 'day' },
  magikarp: { types: ['water'], habitat: ['water', 'ocean'], gen: 1, aquatic: true, likes: ['rain'] },
  psyduck: { types: ['water'], habitat: ['water', 'ocean'], gen: 1 },
  vulpix: { types: ['fire'], habitat: ['rock', 'sand'], gen: 1 },
  bulbasaur: { types: ['grass', 'poison'], habitat: ['grass', 'forest', 'sand'], gen: 1 },
  snorunt: { types: ['ice'], habitat: ['water', 'rock'], gen: 3 },
  volcanion: { types: ['fire', 'water'], habitat: ['rock', 'sand', 'water', 'ocean'], gen: 6, legendary: true, mythical: true },
  moltres: { types: ['fire', 'flying'], habitat: ['rock', 'sand', 'grass', 'forest'], gen: 1, legendary: true },
  onix: { types: ['rock', 'ground'], habitat: ['rock', 'sand'], gen: 1, minLv: 10 },
  rattata_small: { types: ['normal'], habitat: ['grass'], gen: 1, formOf: 'rattata' },
};
const HEIGHTS = { onix: 8.8, rattata: 0.3 };
const anyLevel = () => [1, 100];
const place = (overrides) => ({ biome: 'grass', terrain: 'ground', zoneLevel: 20, regionId: 1, weather: 'clear', hour: 9, ...overrides });
const table = (overrides) => Object.fromEntries(findEncounterTable(SPECIES, place(overrides), anyLevel, HEIGHTS).map(row => [row.id, row.chance]));
const total = (rows) => Object.values(rows).reduce((a, b) => a + b, 0);

test('every place adds up to 100%', () => {
  for (const overrides of [{}, { biome: 'volcano' }, { biome: 'ocean', terrain: 'water' }, { biome: 'cave', hour: null }, { hour: 2, weather: 'storm' }]) {
    assert.ok(Math.abs(total(table(overrides)) - 1) < 1e-9, JSON.stringify(overrides));
  }
});

test('towns have no wild Pokémon', () => {
  assert.deepEqual(findEncounterTable(SPECIES, place({ biome: 'town' }), anyLevel, HEIGHTS), []);
  assert.equal(rollEncounter([], Math.random), null);
});

test('species out of place still stray in, but very rarely', () => {
  const meadow = table({});
  assert.ok(meadow.vulpix > 0 && meadow.snorunt > 0, 'a fire and an ice Pokémon can wander into a meadow');
  assert.ok(meadow.vulpix < meadow.rattata * STRAY_WEIGHT * 1.01);
  assert.ok(meadow.moltres > 0);
  assert.equal(table({ biome: 'water' }).moltres, undefined, 'legendaries do not stray');
});

test('harsh places keep out what cannot survive there', () => {
  const volcano = table({ biome: 'volcano' });
  assert.equal(volcano.snorunt, undefined);
  assert.equal(volcano.bulbasaur, undefined);
  assert.equal(volcano.psyduck, undefined);
  assert.ok(volcano.vulpix > volcano.onix, 'fire is at home on a volcano');
  assert.ok(volcano.rattata > 0, 'a normal Pokémon can still wander up a volcano');
  const sea = table({ biome: 'ocean', terrain: 'water' });
  assert.deepEqual(Object.keys(sea).sort(), ['hoothoot', 'magikarp', 'pidgey', 'psyduck'], 'only swimmers, and birds flying over');
  assert.ok(sea.magikarp > sea.pidgey * 5);
  assert.equal(table({ biome: 'water' }).magikarp, undefined, 'fish never walk on land');
});

test('mythicals and forms picked at birth have no row of their own, and level gates stay', () => {
  assert.equal(table({ biome: 'volcano' }).volcanion, undefined);
  assert.equal(table({}).rattata_small, undefined);
  assert.equal(table({ biome: 'rock', zoneLevel: 5 }).onix, undefined);
  assert.ok(table({ biome: 'rock', zoneLevel: 10 }).onix > 0);
});

test('the time of day changes who is out', () => {
  assert.equal(findTimeSlot(4.9), 'night');
  assert.equal(findTimeSlot(5), 'dawn');
  assert.equal(findTimeSlot(12), 'noon');
  assert.equal(findTimeSlot(18), 'dusk');
  assert.equal(findTimeSlot(23), 'night');
  assert.equal(findTimeSlot(null), 'cave');
  // Johto: Hoothoot (Gen 2) ở nhà, Pidgey (Gen 1) là khách, nên ban đêm cách biệt rõ nhất
  const morning = table({ hour: 9 }), night = table({ hour: 23, regionId: 2 }), dusk = table({ hour: 18 });
  assert.ok(morning.pidgey > morning.hoothoot * 10);
  assert.ok(night.hoothoot > night.pidgey * 10);
  assert.ok(dusk.hoothoot > morning.hoothoot && dusk.pidgey > table({ hour: 23 }).pidgey, 'dawn and dusk mix both');
  assert.ok(night.pidgey > 0, 'off-hours is rare, never impossible');
});

test('weather brings out the Pokémon that like it and sends others to cover', () => {
  const rain = table({ biome: 'sand', terrain: 'water', weather: 'rain' }), clear = table({ biome: 'sand', terrain: 'water' });
  assert.ok(rain.magikarp > clear.magikarp, 'Swift Swim likes rain');
  const storm = table({ weather: 'storm' }), calm = table({});
  assert.ok(storm.pidgey / storm.rattata < calm.pidgey / calm.rattata, 'birds hide from storms');
});

test('tall grass hides small Pokémon better than big ones', () => {
  const grass = table({ biome: 'rock', terrain: 'tallgrass', zoneLevel: 20 }), open = table({ biome: 'rock', zoneLevel: 20 });
  assert.ok(grass.onix / grass.vulpix < open.onix / open.vulpix);
});

test('the home generation of a region is the most common', () => {
  const kanto = table({ regionId: 1, hour: 23 }), johto = table({ regionId: 2, hour: 23 });
  assert.ok(johto.hoothoot / johto.rattata > kanto.hoothoot / kanto.rattata);
});

test('rollEncounter follows the table', () => {
  const rows = [{ id: 'a', chance: 0.25 }, { id: 'b', chance: 0.75 }];
  assert.equal(rollEncounter(rows, () => 0.1), 'a');
  assert.equal(rollEncounter(rows, () => 0.3), 'b');
  assert.equal(rollEncounter(rows, () => 0.9999999999), 'b');
});
