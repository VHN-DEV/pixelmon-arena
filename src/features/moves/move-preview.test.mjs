import test from 'node:test';
import assert from 'node:assert/strict';
import { planPreview, holdDummy, DUMMY_HP } from './move-preview.js';

const defaultsOf = (key) => ({ magikarpNM: ['magikarp:Splash', 'magikarp:Tackle'], snorlax: ['snorlax:Body Slam'] }[key] || []);

test('a preview uses the move on a still dummy from the first second on', () => {
  const plan = planPreview({ fighter: 'pikachu', level: 30, moveId: 'magneton:Thunderbolt', otherMoves: ['pikachu:Quick Attack', 'magneton:Thunderbolt'],
    dummy: 'magikarpNM', counterDummy: 'snorlax', defaultsOf });
  assert.equal(plan.counterKey, null);
  assert.deepEqual(plan.teams[0].moves, [['magneton:Thunderbolt', 'pikachu:Quick Attack']]);
  assert.deepEqual(plan.teams[0].monBoons, [['lv:30']]);
  assert.deepEqual(plan.teams[1].mons, ['magikarpNM']);
  assert.ok(plan.inputsByFrame.get(0).some((input) => input.side === 1 && input.kind === 'manual' && input.on));
  assert.ok(!plan.inputsByFrame.get(30).some((input) => input.kind === 'move'));
  assert.ok(plan.inputsByFrame.get(60).some((input) => input.side === 0 && input.kind === 'move' && input.name === 'Thunderbolt'));
});

test('a reactive move gets a Snorlax dummy that attacks, unless the fighter is a Snorlax', () => {
  const plan = planPreview({ fighter: 'lucario', level: 50, moveId: 'x:Counter', otherMoves: [], dummy: 'magikarpNM', counterDummy: 'snorlax', defaultsOf });
  assert.equal(plan.counterKey, 'snorlax');
  assert.deepEqual(plan.teams[1].moves, [['bruteBonnet:Crunch', 'kyogre:Ice Beam', 'snorlax:Body Slam']]);
  const dummyAttacks = [...plan.inputsByFrame.values()].flat().filter((input) => input.side === 1 && input.kind === 'move');
  assert.ok(dummyAttacks.length > 0 && dummyAttacks.every((input) => input.at >= 90 && input.name === 'Crunch'));
  assert.equal(planPreview({ fighter: 'snorlax', level: 50, moveId: 'x:Protect', otherMoves: [], dummy: 'magikarpNM', counterDummy: 'snorlax', defaultsOf }).counterKey, null);
});

test('the dummy never runs out of HP, both heal below half, and an attacking dummy answers each new action once', () => {
  const user = { side: 0, hp: 10, maxHp: 100, x: 0, y: 0, action: 'a1' };
  const dummy = { side: 1, hp: 50, maxHp: 80, x: 200, y: 0, rkKey: 'snorlax', moves: [{ name: 'Crunch' }] };
  const battle = { frame: 5, fighters: [user, dummy] };
  const inputs = holdDummy(battle, [], 'snorlax');
  assert.equal(dummy.maxHp, DUMMY_HP);
  assert.equal(user.hp, 100);
  assert.equal(dummy.x, 50);
  assert.deepEqual(inputs, [{ at: 5, side: 1, kind: 'move', name: 'Crunch' }]);
  assert.deepEqual(holdDummy(battle, [], 'snorlax'), []);
});
