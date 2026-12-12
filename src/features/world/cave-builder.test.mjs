import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKED, TILE } from './region-builder.js';
import { CAVE_THEMES, buildCave } from './cave-builder.js';
import { REGION_BLUEPRINTS } from './region-blueprints.js';

const SEED = 1337;
const MIN_LAKE_TILES = 20;

// Các ô đi bộ tới được từ ô (x, y)
function reachableFrom(map, x, y) {
  const seen = new Uint8Array(map.W * map.H), queue = [y * map.W + x];
  seen[queue[0]] = 1;
  while (queue.length) {
    const i = queue.pop(), cx = i % map.W, cy = (i - cx) / map.W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, j = ny * map.W + nx;
      if (nx < 0 || ny < 0 || nx >= map.W || ny >= map.H || seen[j] || BLOCKED.has(map.tiles[j])) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

for (const [regionId, blueprint] of Object.entries(REGION_BLUEPRINTS)) {
  for (const [marker, info] of Object.entries(blueprint.caves)) {
    const cave = { ...info, seed: SEED + marker.charCodeAt(0) };
    test(`region ${regionId} ${info.name}: every floor leads on foot from where you arrive to the way out and the ladders`, () => {
      for (let floor = 0; floor < cave.floors; floor++) {
        const map = buildCave(cave, floor), at = (x, y) => map.tiles[y * map.W + x];
        const seen = reachableFrom(map, map.entry.x, map.entry.y);
        assert.ok(!BLOCKED.has(at(map.entry.x, map.entry.y)), `floor ${floor} entry is walkable`);
        const wayBack = floor === 0 ? TILE.CAVE : TILE.LADDER_UP;
        assert.equal(at(map.entry.x, map.entry.y + (floor === 0 ? 1 : -1)), wayBack, `floor ${floor} way back sits next to the entry`);
        assert.equal(map.fromBelow === null, floor === cave.floors - 1, `floor ${floor} has a ladder down unless it is the deepest`);
        if (map.fromBelow) {
          assert.equal(at(map.fromBelow.x, map.fromBelow.y - 1), TILE.LADDER_DOWN);
          assert.ok(seen[map.fromBelow.y * map.W + map.fromBelow.x], `floor ${floor} ladder down is reachable`);
        }
      }
    });
  }
}

test('caves are the same every time, have lakes when asked, and lava in magma caves', () => {
  const lakeCave = { seed: SEED, theme: 'rock', floors: 1, lake: true };
  assert.deepEqual(buildCave(lakeCave, 0).tiles, buildCave(lakeCave, 0).tiles);
  const count = (map, tile) => map.tiles.filter(t => t === tile).length;
  assert.ok(count(buildCave(lakeCave, 0), TILE.WATER) >= MIN_LAKE_TILES);
  assert.ok(count(buildCave({ seed: SEED, theme: 'magma', floors: 1 }, 0), TILE.LAVA) > 0);
  assert.equal(buildCave({ seed: SEED, theme: 'ice', floors: 1 }, 0).biome[0], CAVE_THEMES.ice.biome);
});
