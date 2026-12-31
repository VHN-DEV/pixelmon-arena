import test from 'node:test';
import assert from 'node:assert/strict';
import { mapTrackFor, townTrack } from './map-music.js';

test('outdoors the track follows the biome, and caves and buildings have their own', () => {
  assert.equal(mapTrackFor({ biome: 'grass' }), 'route');
  assert.equal(mapTrackFor({ biome: 'rock' }), 'route');
  assert.equal(mapTrackFor({ biome: 'deepforest' }), 'woods');
  assert.equal(mapTrackFor({ biome: 'ocean' }), 'water');
  assert.equal(mapTrackFor({ biome: 'swamp' }), 'marsh');
  assert.equal(mapTrackFor({ cave: true, biome: 'magmacave' }), 'cave');
  assert.equal(mapTrackFor({ interiorKind: 'mart' }), 'center');
  assert.equal(mapTrackFor({ interiorKind: 'gym' }), 'gym');
  assert.equal(mapTrackFor({ interiorKind: 'league' }), 'league');
});

test('a house plays the theme of its town', () => {
  const town = { name: 'Cherrygrove City', biome: 'ocean' };
  assert.equal(mapTrackFor({ interiorKind: 'house', town }), townTrack(town));
});

test('towns get a theme by their character, as approved', () => {
  assert.equal(townTrack({ name: 'Olivine City', biome: 'ocean' }), 'town_saltreach');
  assert.equal(townTrack({ name: 'Cianwood Town', biome: 'sand' }), 'town_pearlcove');
  assert.equal(townTrack({ name: 'Cinnabar Island', biome: 'volcano' }), 'town_emberfall');
  assert.equal(townTrack({ name: 'Blackthorn City', biome: 'snow' }), 'town_mistral');
  assert.equal(townTrack({ name: 'Azalea Town', biome: 'forest' }), 'town_thornwick');
  assert.equal(townTrack({ name: 'Pallet Town', biome: 'grass' }), 'town');
  assert.ok(['town_corriden', 'town_ironvale'].includes(townTrack({ name: 'Goldenrod City', biome: 'grass' })));
  assert.equal(townTrack({ name: 'Goldenrod City', biome: 'grass' }), townTrack({ name: 'Goldenrod City', biome: 'grass' }));
});
