import test from 'node:test';
import assert from 'node:assert/strict';
import { BIOME_OF_CODE, BLOCKED, CELL, DOORS, GYM_MARKERS, HOME_SPAWN_OFFSET, TILE, buildRegion } from './region-builder.js';
import { REGION_BLUEPRINTS } from './region-blueprints.js';

// Vùng giả có đủ trường buildRegion đọc; số gym bằng số gym thật của vùng (Kanto 8, Johto 16)
const REGIONS = {
  1: { seed: 1337, home: 'Home Town', leagueTown: 'Indigo Plateau', gyms: GYM_MARKERS.slice(0, 8).split('').map(m => ({ city: `City ${m}` })) },
  2: { seed: 2002, home: 'New Bark Town', leagueTown: 'Silver Town', gyms: GYM_MARKERS.split('').map(m => ({ city: `City ${m}` })) },
};

for (const [id, region] of Object.entries(REGIONS)) {
  const blueprint = REGION_BLUEPRINTS[id];
  const map = buildRegion(region, blueprint);

  test(`region ${id}: blueprint rows are the same width and mark every town once`, () => {
    for (const row of blueprint.rows) assert.equal(row.length, blueprint.rows[0].length);
    const text = blueprint.rows.join('');
    for (const marker of ['H', 'L', ...GYM_MARKERS.slice(0, region.gyms.length)]) assert.equal(text.split(marker).length - 1, 1, `marker ${marker}`);
    assert.equal(map.W, blueprint.rows[0].length * CELL);
    assert.equal(map.H, blueprint.rows.length * CELL);
  });

  test(`region ${id}: every door can be reached on foot from the starting spot`, () => {
    const start = (map.home.y + HOME_SPAWN_OFFSET.y) * map.W + map.home.x + HOME_SPAWN_OFFSET.x;
    assert.ok(!BLOCKED.has(map.tiles[start]), 'start tile is walkable');
    const seen = new Uint8Array(map.W * map.H);
    const queue = [start];
    seen[start] = 1;
    while (queue.length) {
      const i = queue.pop(), x = i % map.W, y = (i - x) / map.W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, j = ny * map.W + nx;
        if (nx < 0 || ny < 0 || nx >= map.W || ny >= map.H || seen[j] || BLOCKED.has(map.tiles[j])) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
    // Poké Center và Mart ở mọi thị trấn, một gym ở mỗi thị trấn gym, một sảnh Liên đoàn; nhà dân cũng vào được
    assert.equal(map.buildings.filter(b => b.kind !== 'house').length, 2 * (region.gyms.length + 2) + region.gyms.length + 1);
    for (const b of map.buildings) {
      assert.ok(DOORS.has(map.tiles[b.doorY * map.W + b.doorX]), `${b.kind} door tile`);
      assert.ok(seen[(b.doorY + 1) * map.W + b.doorX], `${b.kind} at ${b.doorX},${b.doorY} is reachable`);
    }
    // mỗi hang trong bản thiết kế có một miệng hang, đứng ngay trước nó là tới được
    assert.equal(map.caves.length, Object.keys(blueprint.caves).length);
    for (const cave of map.caves) {
      assert.equal(map.tiles[cave.y * map.W + cave.x], TILE.CAVE, `${cave.name} mouth tile`);
      assert.ok(seen[(cave.y + 1) * map.W + cave.x], `${cave.name} at ${cave.x},${cave.y} is reachable`);
    }
  });

  test(`region ${id}: buildings stay inside their town and never overlap`, () => {
    const used = new Set();
    for (const b of map.buildings) {
      const town = map.towns.find(t => Math.abs(b.x + b.w / 2 - t.x) <= t.w / 2 && Math.abs(b.y + b.h / 2 - t.y) <= t.h / 2);
      assert.ok(town, `${b.kind} at ${b.x},${b.y} is in a town`);
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        assert.ok(!used.has(y * map.W + x), `${b.kind} at ${b.x},${b.y} overlaps another building`);
        used.add(y * map.W + x);
      }
    }
    assert.equal(map.gymSpots.filter(Boolean).length, region.gyms.length);
    for (const town of map.towns) assert.ok(Object.values(BIOME_OF_CODE).includes(town.biome), `${town.name} lies in ${town.biome}`);
  });

  test(`region ${id}: every door leads along paved tiles to its town's main street`, () => {
    for (const b of map.buildings) {
      const town = map.towns.find(t => Math.abs(b.x + b.w / 2 - t.x) <= t.w / 2 && Math.abs(b.y + b.h / 2 - t.y) <= t.h / 2);
      const start = (b.doorY + 1) * map.W + b.doorX, seen = new Set([start]), queue = [start];
      let reachesStreet = false;
      while (queue.length && !reachesStreet) {
        const i = queue.pop(), x = i % map.W, y = (i - x) / map.W;
        reachesStreet = y === town.y;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = (y + dy) * map.W + x + dx;
          if (!seen.has(j) && map.tiles[j] === TILE.TOWN) { seen.add(j); queue.push(j); }
        }
      }
      assert.equal(map.tiles[start], TILE.TOWN, `${b.kind} at ${b.doorX},${b.doorY} has paving in front of its door`);
      assert.ok(reachesStreet, `${b.kind} at ${b.doorX},${b.doorY} is paved to the main street`);
    }
  });

  test(`region ${id}: every biome of the legend appears, with its signature ground`, () => {
    const biomes = new Set(map.biome);
    for (const biome of new Set(Object.values(BIOME_OF_CODE))) assert.ok(biomes.has(biome), biome);
    const tiles = new Set(map.tiles);
    for (const tile of [TILE.LAVA, TILE.MARSH, TILE.CLIFF, TILE.BRIDGE]) assert.ok(tiles.has(tile), `tile ${tile}`);
  });
}
