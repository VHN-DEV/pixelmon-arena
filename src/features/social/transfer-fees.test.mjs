import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMonFee, findItemFee, findMoneyFee, findTransferFee } from './transfer-fees.js';

const species = { pidgey: {}, mewtwo: { legendary: true }, mew: { mythical: true }, kyurem_black: { legendary: true }, reshiram: { legendary: true } };
const items = { potion: { price: 200 }, master_ball: { price: 50000 }, odd_keystone: {} };

test('a Pokémon costs more the higher its level, three times as much when shiny or legendary', () => {
  assert.equal(findMonFee({ species: 'pidgey', level: 10, shiny: false }, species), 2000);
  assert.equal(findMonFee({ species: 'pidgey', level: 10, shiny: true }, species), 6000);
  assert.equal(findMonFee({ species: 'mewtwo', level: 70, shiny: false }, species), 42000);
  assert.equal(findMonFee({ species: 'mew', level: 5, shiny: false }, species), 3000);
});

test('a fused Pokémon also pays for the Pokémon fused into it', () => {
  const fused = { species: 'kyurem_black', level: 50, shiny: false, fusedWith: { species: 'reshiram', level: 50, shiny: false } };
  assert.equal(findMonFee(fused, species), 60000);
});

test('items cost a share of their shop price, money a share of the amount, always rounded up', () => {
  assert.equal(findItemFee(items, 'potion', 3), 120);
  assert.equal(findItemFee(items, 'odd_keystone', 1), 200);
  assert.equal(findMoneyFee(1000), 100);
  assert.equal(findMoneyFee(5), 1);
  assert.equal(findMoneyFee(0), 0);
});

test('the fee for a whole gift adds up every Pokémon, item and the money', () => {
  const gift = { mons: [{ species: 'pidgey', level: 3, shiny: false }], items: { master_ball: 1, potion: 5 }, money: 2000 };
  assert.equal(findTransferFee(gift, { species, items }), 600 + 10000 + 200 + 200);
  assert.equal(findTransferFee({}, { species, items }), 0);
});
