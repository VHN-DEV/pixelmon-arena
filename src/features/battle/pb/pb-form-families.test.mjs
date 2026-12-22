import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeEngineInfo, buildFormFamilies, buildPmdMegas, listBattleFormKeys, buildFormsTable } from './pb-form-families.js';

const move = (id, type) => ({ id, name: id.split(':')[1], type, cat: 'spec', power: 80, cd: 300, reach: 'long', desc: 'long text' });
const RANKED = {
  rotom: { key: 'rotom', name: 'Rotom', num: 479, types: ['electric', 'ghost'] },
  charizard: { key: 'charizard', name: 'Charizard', num: 6, mega: 'charizardX' },
};
const ADVENTURE = {
  rotomheat: { key: 'rotomheat', name: 'Rotom (Heat)', num: 479, types: ['electric', 'fire'], pool: [move('torkoal:Overheat', 'fire')], defaults: ['torkoal:Overheat'], icon: 'x' },
  rotomNM: { key: 'rotomNM', name: 'Rotom', num: 479, skinOf: 'rotom', pool: [] },
  mewtwo: { key: 'mewtwo', name: 'Mewtwo', num: 150, pool: [move('mewtwo:Psystrike', 'psychic')] },
  mewtwomegay: { key: 'mewtwomegay', name: 'Mewtwo (Mega Y)', num: 150, pool: [] },
  charizardmegax: { key: 'charizardmegax', name: 'Charizard (Mega X)', num: 6, pool: [] },
  minior: { key: 'minior', name: 'Minior', num: 774, pool: [] },
  miniorred: { key: 'miniorred', name: 'Minior (Red)', num: 774, pool: [] },
};

function tables() {
  const { info, rosterKeys, skins } = mergeEngineInfo(RANKED, ADVENTURE);
  return { info, familyOf: buildFormFamilies(info, skins), pmdMegas: buildPmdMegas(info, rosterKeys) };
}

test('form families, a skin of the base form, and pmd-only Megas', () => {
  const { info, familyOf, pmdMegas } = tables();
  assert.deepEqual(familyOf.rotom, ['rotom', 'rotomheat']);
  assert.deepEqual(familyOf.rotomNM, ['rotomNM', 'rotomheat']);
  assert.deepEqual(pmdMegas.mewtwo, ['mewtwomegay']);
  assert.equal(pmdMegas.charizard, undefined, 'the engine has a stone for Charizard');
  assert.deepEqual(listBattleFormKeys('rotomNM', { info, familyOf, pmdMegas }), ['rotomheat']);
  assert.deepEqual(listBattleFormKeys('minior', { info, familyOf, pmdMegas, extraKeys: { minior: ['miniorred', 'miniorblue'] } }), ['miniorred']);
});

test('the forms table keeps only what battles need', () => {
  const table = buildFormsTable(tables(), ['rotom', 'mewtwo'], { engineKeys: new Set(Object.keys(RANKED)) });
  assert.deepEqual(Object.keys(table.info).sort(), ['mewtwo', 'mewtwomegay', 'rotomheat']);
  assert.deepEqual(table.familyOf, { rotom: ['rotom', 'rotomheat'], rotomheat: ['rotom', 'rotomheat'] });
  assert.deepEqual(table.pmdMegas, { mewtwo: ['mewtwomegay'] });
  // a form changes moves with its pool (form-moves.js): kept, each move with only the fields it reads
  assert.deepEqual(table.info.rotomheat.pool, [{ id: 'torkoal:Overheat', name: 'Overheat', type: 'fire', cat: 'spec', power: 80, reach: 'long' }]);
  assert.deepEqual(table.info.rotomheat.defaults, ['torkoal:Overheat']);
  assert.equal(table.info.rotomheat.icon, undefined);
  assert.equal(table.info.mewtwo.pool, undefined, 'no form family: no pool');
  assert.equal(table.info.mewtwo.adv, true);
});
