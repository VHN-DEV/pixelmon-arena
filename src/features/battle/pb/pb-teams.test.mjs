import test from 'node:test';
import assert from 'node:assert/strict';
import { botLevelFor, buildEngineTeam, speciesMissingFromEngine, resultForWinner } from './pb-teams.js';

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
  assert.equal(resultForWinner(0), 'win');
  assert.equal(resultForWinner(1), 'lose');
  assert.equal(resultForWinner(-1), 'draw');
});
