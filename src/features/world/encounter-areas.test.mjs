import test from 'node:test';
import assert from 'node:assert/strict';
import { AREA_BLOCK, ROSTER_SIZE, SLOT_WEIGHTS, assignAreaRosters, collectEncounterAreas, findAreaKey, groupWildFamilies } from './encounter-areas.js';
import { STRAY_SHARE, findEncounterTable } from './encounter-rules.js';
import { TILE } from './region-builder.js';

// loài mẫu: vài họ đời 1 và đời 3, loài nước, loài đá, một huyền thoại, một Mythical và một dạng
const SPECIES = {
  rattata: { types: ['normal'], habitat: ['grass'], gen: 1, evolutions: [{ into: 'raticate', level: 20 }] },
  raticate: { types: ['normal'], habitat: ['grass'], gen: 1 },
  pidgey: { types: ['normal', 'flying'], habitat: ['grass', 'forest'], gen: 1, activity: 'day' },
  sentret: { types: ['normal'], habitat: ['grass', 'forest'], gen: 2 },
  zigzagoon: { types: ['normal'], habitat: ['grass'], gen: 3 },
  poochyena: { types: ['dark'], habitat: ['grass'], gen: 3 },
  magikarp: { types: ['water'], habitat: ['water', 'ocean'], gen: 1, aquatic: true },
  psyduck: { types: ['water'], habitat: ['water'], gen: 1 },
  geodude: { types: ['rock', 'ground'], habitat: ['rock'], gen: 1 },
  mewtwo: { types: ['psychic'], habitat: ['rock', 'grass'], gen: 1, legendary: true },
  mew: { types: ['psychic'], habitat: ['grass'], gen: 1, legendary: true, mythical: true },
  rattata_small: { types: ['normal'], habitat: ['grass'], gen: 1, formOf: 'rattata' },
  cosmog: { types: ['psychic'], habitat: ['rock'], gen: 7, legendary: true, evolutions: [{ into: 'cosmoem' }] },
  cosmoem: { types: ['psychic'], habitat: ['rock'], gen: 7 },
};
const BANDS = { rattata: [2, 19], raticate: [20, 100] };
const levelBandOf = id => BANDS[id] || [2, 100];
const area = (key, biome, terrains, minLevel, maxLevel) => [key, { key, biome, terrains: new Set(terrains), minLevel, maxLevel }];
const AREAS = new Map([
  area('near', 'grass', ['ground', 'tallgrass'], 5, 10),
  area('far', 'grass', ['ground'], 30, 40),
  area('lake', 'water', ['water'], 5, 10),
  area('hill', 'rock', ['ground'], 5, 10),
]);
const assign = (regionId = 1) => assignAreaRosters(SPECIES, AREAS, { regionId, regionIds: [1, 2], seed: 7, levelBandOf });
const rootsIn = (rosters, key) => (rosters.get(key) || []).map(family => family.root);

test('a family is a whole evolution line; legendaries, Mythicals and forms are not wild families', () => {
  const families = Object.fromEntries(groupWildFamilies(SPECIES).map(family => [family.root, family.members]));
  assert.deepEqual(families.rattata, ['rattata', 'raticate']);
  for (const id of ['raticate', 'mewtwo', 'mew', 'rattata_small', 'cosmog']) assert.equal(families[id], undefined, id);
  assert.deepEqual(families.cosmoem, ['cosmoem'], 'a species whose only pre-evolution is legendary starts its own family');
});

test('every family of the region is a main family of some area that suits it', () => {
  const rosters = assign(1);
  const placed = new Set([...rosters.values()].flat().map(family => family.root));
  for (const root of ['rattata', 'pidgey', 'magikarp', 'psyduck', 'geodude']) assert.ok(placed.has(root), root);
  assert.deepEqual(rootsIn(rosters, 'lake').sort(), ['magikarp', 'psyduck'], 'only water dwellers live in the lake');
  assert.ok(!rootsIn(rosters, 'hill').includes('rattata'), 'a grass family is not a main family on the rocks');
  assert.ok(rootsIn(rosters, 'far').includes('rattata'), 'Rattata\'s line reaches the far meadow as Raticate');
});

test('a crowded map still gives the base species itself a main slot, not only its evolution', () => {
  // 20 họ cỏ khác lấp đầy cả hai khu: Rattata phải được phủ ở khu gần, nơi chính nó ra được, chứ không chỉ Raticate ở khu xa
  const crowd = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`filler${i}`, { types: ['normal'], habitat: ['grass'], gen: 1 }]));
  const species = { rattata: SPECIES.rattata, raticate: SPECIES.raticate, ...crowd };
  const areas = new Map([area('near', 'grass', ['ground'], 5, 10), area('far', 'grass', ['ground'], 30, 40)]);
  for (let seed = 1; seed <= 20; seed++) {
    const rosters = assignAreaRosters(species, areas, { regionId: 1, regionIds: [1], seed, levelBandOf });
    assert.ok(rootsIn(rosters, 'near').includes('rattata'), `seed ${seed}`);
  }
});

test('rosters are fixed for a map, hold at most ROSTER_SIZE families when nothing forces more, and use the slot weights in order', () => {
  assert.deepEqual([...assign(1)], [...assign(1)]);
  for (const roster of assign(1).values()) {
    assert.ok(roster.length <= ROSTER_SIZE);
    assert.deepEqual(roster.map(family => family.weight), SLOT_WEIGHTS.slice(0, roster.length));
  }
});

test('families of the region\'s own generation take the top slots', () => {
  const near = assign(1).get('near');
  const firstOther = near.findIndex(family => SPECIES[family.root].gen !== 1);
  assert.ok(firstOther === -1 || near.slice(firstOther).every(family => SPECIES[family.root].gen !== 1));
});

test('area keys: a biome in a block outdoors, a biome on a cave floor underground', () => {
  assert.equal(findAreaKey(null, 0, AREA_BLOCK - 1, 'grass'), findAreaKey(null, AREA_BLOCK - 1, 0, 'grass'));
  assert.notEqual(findAreaKey(null, 0, 0, 'grass'), findAreaKey(null, AREA_BLOCK, 0, 'grass'));
  assert.notEqual(findAreaKey(null, 0, 0, 'grass'), findAreaKey(null, 0, 0, 'forest'));
  assert.notEqual(findAreaKey({ id: 'a', floor: 0 }, 0, 0, 'cave'), findAreaKey({ id: 'a', floor: 1 }, 0, 0, 'cave'));
});

test('areas are collected from the map the way encounters happen there, caves floor by floor', () => {
  const W = AREA_BLOCK * 2, H = AREA_BLOCK;
  const map = { W, H, tiles: new Uint8Array(W * H).fill(TILE.GRASS), biome: new Array(W * H).fill('grass'), caves: [
    { id: 'a', x: 1, y: 1, theme: 'rock', floors: 2, lake: true },
    { id: 'c', x: 2, y: 2, theme: 'magma', floors: 1, lake: true },
  ] };
  const lake = AREA_BLOCK + 3;
  map.tiles[lake] = TILE.WATER; map.biome[lake] = 'water';
  map.tiles[5] = TILE.TALL;
  map.biome[6] = 'town';
  const areas = collectEncounterAreas(map, (x, y) => x === 7 && y === 0, x => 2 + Math.floor(x / 8), (cave, floor) => 20 + floor * 4);
  const near = areas.get(findAreaKey(null, 0, 0, 'grass'));
  assert.deepEqual([...near.terrains].sort(), ['ground', 'tallgrass']);
  assert.deepEqual([near.minLevel, near.maxLevel], [2, 5]);
  assert.deepEqual([...areas.get(findAreaKey(null, lake, 0, 'water')).terrains], ['water']);
  assert.equal(areas.get(findAreaKey({ id: 'a', floor: 1 }, 0, 0, 'cave')).minLevel, 24);
  assert.ok(areas.has(findAreaKey({ id: 'a', floor: 1 }, 0, 0, 'cavewater')), 'a rock cave with a lake has water to swim in');
  assert.ok(!areas.has(findAreaKey({ id: 'c', floor: 0 }, 0, 0, 'cavewater')), 'a magma cave has lava, not water');
});

test('with a roster, its families take most encounters; legendaries keep their chance; strays still turn up', () => {
  const heights = {};
  const place = { biome: 'grass', terrain: 'ground', zoneLevel: 8, regionId: 1, weather: 'clear', hour: 9 };
  const general = Object.fromEntries(findEncounterTable(SPECIES, place, levelBandOf, heights).map(row => [row.id, row.chance]));
  const roster = [{ root: 'rattata', members: ['rattata', 'raticate'], weight: 20 }, { root: 'zigzagoon', members: ['zigzagoon'], weight: 15 }];
  const rows = Object.fromEntries(findEncounterTable(SPECIES, place, levelBandOf, heights, roster).map(row => [row.id, row.chance]));
  assert.ok(Math.abs(Object.values(rows).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'adds up to 100%');
  assert.equal(rows.mewtwo, general.mewtwo, 'a legendary keeps the same small chance');
  const othersShare = 1 - general.mewtwo;
  assert.ok(Math.abs(rows.rattata + rows.zigzagoon - othersShare * (1 - STRAY_SHARE) - (general.rattata + general.zigzagoon) * STRAY_SHARE) < 1e-9);
  assert.ok(rows.rattata > rows.zigzagoon, 'the bigger slot is met more often');
  assert.ok(rows.pidgey > 0 && rows.pidgey < STRAY_SHARE, 'a species outside the roster still strays in');
  assert.equal(rows.raticate, undefined, 'only the member that fits the level appears');
});

test('a roster with nothing to show here falls back to the general table', () => {
  const place = { biome: 'water', terrain: 'water', zoneLevel: 8, regionId: 1, weather: 'clear', hour: 9 };
  const general = findEncounterTable(SPECIES, place, levelBandOf, {});
  assert.deepEqual(findEncounterTable(SPECIES, place, levelBandOf, {}, [{ root: 'rattata', members: ['rattata', 'raticate'], weight: 20 }]), general);
});
