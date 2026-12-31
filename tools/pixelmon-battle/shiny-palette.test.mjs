import test from 'node:test';
import assert from 'node:assert/strict';
import { derivePalette } from './shiny-palette.mjs';

// điểm ảnh RGBA từ danh sách [r, g, b, a]
const pixels = (...list) => Uint8Array.from(list.flat());
const GREEN = [0x40, 0xa0, 0x40, 255], GOLD = [0xe0, 0xc0, 0x20, 255], BLACK = [0, 0, 0, 255], CLEAR = [0, 0, 0, 0];
const OUTLINE = [0x1a, 0x10, 0x18, 255];

test('a shiny sheet that only recolours gives the colour swaps, leaving unchanged colours out', () => {
  const normal = pixels(GREEN, GREEN, BLACK, CLEAR), shiny = pixels(GOLD, GOLD, BLACK, CLEAR);
  assert.deepEqual(derivePalette([{ normal, shiny }]), { '40a040': 'e0c020' });
});

test('a sheet whose shape or colours do not follow one palette gives none', () => {
  assert.equal(derivePalette([{ normal: pixels(GREEN, GREEN, CLEAR, CLEAR), shiny: pixels(GOLD, CLEAR, GOLD, GOLD) }]), null);
  assert.equal(derivePalette([{ normal: pixels(GREEN, GREEN), shiny: pixels(GOLD, BLACK) }]), null);
});

test('pixels the shiny sheet adds where the normal one is clear (a baked outline) do not matter', () => {
  assert.deepEqual(derivePalette([{ normal: pixels(GREEN, CLEAR, CLEAR), shiny: pixels(GOLD, BLACK, BLACK) }]), { '40a040': 'e0c020' });
});

test('identical sheets give no palette', () => {
  assert.equal(derivePalette([{ normal: pixels(GREEN, BLACK), shiny: pixels(GREEN, BLACK) }]), null);
});

test("the engine's outline colour is never swapped, even where the shiny sheet lacks the outline", () => {
  assert.deepEqual(derivePalette([{ normal: pixels(GREEN, OUTLINE, OUTLINE, OUTLINE), shiny: pixels(GOLD, CLEAR, CLEAR, GOLD) }]), { '40a040': 'e0c020' });
});
