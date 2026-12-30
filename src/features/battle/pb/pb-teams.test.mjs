import test from 'node:test';
import assert from 'node:assert/strict';
import { botLevelFor, buildEngineTeam, speciesMissingFromEngine, resultForWinner, megaLabelOf, findEngineGimmick, GMAX_LABEL, stagesForEngine } from './pb-teams.js';

const keys = {
  species: { magikarp: 'magikarpNM', pikachu: 'pikachu' },
  moves: { tackle: 'tackle', thunderbolt: 'thunderbolt', quick_attack: 'quickattack', iron_tail: 'irontail', thunder: 'thunder' },
};

test('AI skill 0.35..0.97 spreads over bot levels 1..5 and clamps outside that range', () => {
  assert.equal(botLevelFor(0.35), 1);
  assert.equal(botLevelFor(0.66), 3);
  assert.equal(botLevelFor(0.97), 5);
  assert.equal(botLevelFor(0.1), 1);
  assert.equal(botLevelFor(1.5), 5);
});

test('a team carries engine keys, level boons, HP ratio and shiny; moves without an effect are dropped, 4 at most', () => {
  const mons = [
    { species: 'magikarp', level: 7, hp: 10, maxHp: 20, moves: ['tackle', 'splash'], shiny: true },
    { species: 'pikachu', level: 30, hp: 50, maxHp: 50, moves: ['thunderbolt', 'quick_attack', 'iron_tail', 'thunder', 'tackle'] },
  ];
  const team = buildEngineTeam(mons, { name: 'You', trainer: 'red', keys });
  assert.deepEqual(team, {
    name: 'You',
    trainer: 'red',
    mons: ['magikarpNM', 'pikachu'],
    moves: [['tackle'], ['thunderbolt', 'quickattack', 'irontail', 'thunder']],
    monBoons: [['lv:7'], ['lv:30']],
    monHp: [0.5, 1],
    shiny: [true, false],
    bot: false,
  });
});

test('only a bot team gets a bot level, only a wild team gets the wild boon', () => {
  const mons = [{ species: 'pikachu', level: 5, hp: 1, maxHp: 1, moves: [] }];
  const wild = buildEngineTeam(mons, { name: 'Pikachu', trainer: null, keys, bot: true, aiSkill: 0.35, wild: true });
  assert.equal(wild.level, 1);
  assert.deepEqual(wild.boons, ['wild']);
  assert.deepEqual(wild.moves, [[]]);
  const trainer = buildEngineTeam(mons, { name: 'Blue', trainer: 'blue', keys, bot: true, aiSkill: 0.97 });
  assert.equal(trainer.level, 5);
  assert.equal('boons' in trainer, false);
});

test('species the engine lacks are listed; the winner side maps to the battle result', () => {
  assert.deepEqual(speciesMissingFromEngine([{ species: 'pikachu' }, { species: 'missingno' }], keys.species), ['missingno']);
  // con đã hoá Mega ngoài trận vào trận bằng loài gốc
  assert.deepEqual(speciesMissingFromEngine([{ species: 'pikachu_mega', baseSpecies: 'pikachu' }], keys.species), []);
  assert.deepEqual(buildEngineTeam([{ species: 'pikachu_mega', baseSpecies: 'pikachu', level: 5, hp: 1, maxHp: 1, moves: [] }], { name: 'You', trainer: 'red', keys }).mons, ['pikachu']);
  assert.equal(resultForWinner(0), 'win');
  assert.equal(resultForWinner(1), 'lose');
  assert.equal(resultForWinner(-1), 'draw');
});

test('pixelmon Mega, Primal and G-Max forms map to the engine stone, a PMD-only Mega, or nothing', () => {
  const info = {
    charizard: { name: 'Charizard', mega: 'charizardX', megaLabel: 'Mega X', altMega: 'charizardYMega', altMegaLabel: 'Mega Y', gmax: {} },
    kyogre: { name: 'KYOGRE', mega: 'kyogreP', megaLabel: 'Primal' },
    greninja: { name: 'Greninja', mega: 'greninjaAsh', megaLabel: 'Ash-Greninja', altMega: 'greninjaJJM', altMegaLabel: 'Mega', bond: true },
    mewtwo: { name: 'Mewtwo' }, mewtwomegay: { name: 'Mewtwo (Mega Y)' },
  };
  const pmdMegas = { mewtwo: ['mewtwomegay'] };
  assert.equal(megaLabelOf('Mega Charizard X', 'Charizard'), 'megax');
  assert.equal(megaLabelOf('Primal Kyogre', 'Kyogre'), 'primal');
  assert.deepEqual(findEngineGimmick('megax', 'charizard', info, pmdMegas), { form: '' });
  assert.deepEqual(findEngineGimmick('megay', 'charizard', info, pmdMegas), { form: 'alt' });
  assert.deepEqual(findEngineGimmick(GMAX_LABEL, 'charizard', info, pmdMegas), { form: GMAX_LABEL });
  assert.deepEqual(findEngineGimmick('primal', 'kyogre', info, pmdMegas), { form: '' });
  assert.deepEqual(findEngineGimmick('mega', 'greninja', info, pmdMegas), { form: 'alt' });
  assert.deepEqual(findEngineGimmick('megay', 'mewtwo', info, pmdMegas), { pmdKey: 'mewtwomegay' });
  assert.equal(findEngineGimmick('megax', 'mewtwo', info, pmdMegas), null);
  assert.equal(findEngineGimmick(GMAX_LABEL, 'kyogre', info, pmdMegas), null);
});

test('tournament stat stages take the engine keys: speed is spe, Sp. Def is spd', () => {
  assert.deepEqual(stagesForEngine({ atk: 1, def: 1, spd: 1 }), { atk: 1, def: 1, spe: 1 });
  assert.deepEqual(stagesForEngine({ spAtk: 2, spDef: -1 }), { spa: 2, spd: -1 });
  assert.deepEqual(stagesForEngine(undefined), {});
});
