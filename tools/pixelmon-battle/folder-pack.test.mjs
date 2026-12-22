import test from 'node:test';
import assert from 'node:assert/strict';
import { planPages } from './folder-pack.mjs';

const images = [
  { name: 'a.png', width: 60, height: 40 },
  { name: 'b.png', width: 50, height: 30 },
  { name: 'c.png', width: 30, height: 30 },
  { name: 'd.png', width: 70, height: 50 },
];

test('images are packed tallest first in rows, a full page starts a new one', () => {
  const { pages, places } = planPages(images, { pageSize: 100 });
  assert.deepEqual(Object.fromEntries(places), {
    'd.png': [0, 0, 0, 70, 50],
    'a.png': [0, 0, 50, 60, 40],
    'b.png': [1, 0, 0, 50, 30],
    'c.png': [1, 50, 0, 30, 30],
  });
  assert.deepEqual(pages, [{ width: 70, height: 90 }, { width: 80, height: 30 }]);
});

test('keepOrder packs in the order given; an image bigger than a page is refused', () => {
  const { places } = planPages(images, { pageSize: 100, keepOrder: true });
  assert.deepEqual(places.get('a.png'), [0, 0, 0, 60, 40]);
  assert.throws(() => planPages([{ name: 'huge.png', width: 101, height: 10 }], { pageSize: 100 }), /huge\.png/);
});
