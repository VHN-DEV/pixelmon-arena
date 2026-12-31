import test from 'node:test';
import assert from 'node:assert/strict';
import { findTutor, canLearnFromTutor, tutorTownNames } from './tutors.js';

// nạp dữ liệu như trình duyệt (chỉ cần window.PG; PG.t trả lại chữ tiếng Anh gốc)
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
for (const file of ['base/game-data.js', 'pokemon/roster.js', 'regions/johto.js', 'pokemon/learnsets.js', 'pokemon/showdown-moves.js',
  'pokemon/pixelmon-battle-moves.js', 'pokemon/move-tutors.js', 'pokemon/tutor-learners.js']) await import(`../../data/${file}`);
const { REGIONS, MOVE_TUTORS, MOVES, PIXELMON_BATTLE_MOVES, TUTOR_LEARNERS } = PG;

test('every town of every region has a tutor whose moves work in the new battles and have learners', () => {
  for (const region of Object.values(REGIONS)) {
    const towns = tutorTownNames(region);
    assert.equal(MOVE_TUTORS[region.id].towns.length, towns.length, `${region.name}: one move list per town`);
    for (const town of towns) {
      const tutor = findTutor(region, MOVE_TUTORS, town);
      assert.ok(tutor.moves.length >= 3 && tutor.moves.length <= 4, `${town} teaches 3 or 4 moves`);
      for (const move of tutor.moves) {
        assert.ok(MOVES[move] && PIXELMON_BATTLE_MOVES[move], `${town}: ${move} has an effect in the new engine`);
        assert.ok(TUTOR_LEARNERS[move]?.length, `${town}: some species can learn ${move} from a tutor`);
      }
    }
  }
});

test('prices rise town by town, and a town without a tutor has none', () => {
  const kanto = REGIONS[1];
  const prices = tutorTownNames(kanto).map((town) => findTutor(kanto, MOVE_TUTORS, town).price);
  assert.deepEqual(prices, [...prices].sort((first, second) => first - second));
  assert.equal(prices[0], 500);
  assert.equal(findTutor(kanto, MOVE_TUTORS, 'Nowhere Town'), null);
});

test('a Pokémon learns from a tutor only a move its species can learn and it does not know yet', () => {
  const learners = { thunder_punch: ['pikachu', 'charizard'] };
  assert.equal(canLearnFromTutor({ species: 'pikachu', moves: ['thunderbolt'] }, 'thunder_punch', learners), true);
  assert.equal(canLearnFromTutor({ species: 'pikachu', moves: ['thunder_punch'] }, 'thunder_punch', learners), false);
  assert.equal(canLearnFromTutor({ species: 'bulbasaur', moves: [] }, 'thunder_punch', learners), false);
  // Mega Charizard X học như Charizard
  assert.equal(canLearnFromTutor({ species: 'charizard_mega_x', baseSpecies: 'charizard', moves: [] }, 'thunder_punch', learners), true);
});
