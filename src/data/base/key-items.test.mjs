import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// nạp dữ liệu như trình duyệt (chỉ cần window.PG; PG.t trả lại chữ tiếng Anh gốc)
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
await import('./game-data.js');
await import('./form-items.js');
const earlierIds = new Set(Object.keys(PG.ITEMS));
await import('./key-items.js');
const keyItemIds = Object.keys(PG.ITEMS).filter((id) => !earlierIds.has(id));

test('key-items.js only adds new key items, each with an icon', () => {
  // Object.assign ghi đè món trùng id mà không báo, nên đếm số món mới phải bằng số món trong file
  const keyItemCount = readFileSync(new URL('./key-items.js', import.meta.url), 'utf8').match(/^ {2}\w+: \{ name:/gm).length;
  assert.equal(keyItemIds.length, keyItemCount, 'a key item reuses the id of an older item');
  for (const id of keyItemIds) {
    assert.ok(PG.ITEMS[id].key && PG.ITEMS[id].pocket === 'key', `${id} is not a key item`);
    assert.ok(existsSync(new URL(`../../../public/assets/items/${id}.png`, import.meta.url)), `${id} has no icon (node tools/import-item-icons.mjs)`);
  }
});

test('findOwnedBike prefers the Bicycle and finds the other bikes', () => {
  assert.equal(PG.findOwnedBike({}), null);
  assert.equal(PG.findOwnedBike({ mach_bike: 1 }), 'mach_bike');
  assert.equal(PG.findOwnedBike({ acro_bike: 1, bicycle: 1 }), 'bicycle');
});
