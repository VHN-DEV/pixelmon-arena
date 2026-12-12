import test from 'node:test';
import assert from 'node:assert/strict';
import { BIOME_WEATHER, WEATHER, WEATHER_SPELL_SECONDS, WEATHER_TYPE_WEIGHT, findWeather, findWeatherSpawnWeight } from './weather-rules.js';
import { BIOME_OF_CODE } from './region-builder.js';

const SEED = 1337;
const SPELLS = 400;

// Tỉ lệ từng kiểu thời tiết của một sinh cảnh qua nhiều đợt
function countWeather(biome) {
  const counts = {};
  for (let spell = 0; spell < SPELLS; spell++) {
    const kind = findWeather(biome, spell * WEATHER_SPELL_SECONDS, SEED);
    counts[kind] = (counts[kind] || 0) + 1;
  }
  return counts;
}

test('every outdoor biome has weather, and every weather kind is known', () => {
  for (const biome of new Set(Object.values(BIOME_OF_CODE))) assert.ok(BIOME_WEATHER[biome], biome);
  for (const table of Object.values(BIOME_WEATHER)) for (const kind of Object.keys(table)) assert.ok(WEATHER[kind], kind);
});

test('weather holds for a whole spell and is the same every time it is asked', () => {
  const start = 7 * WEATHER_SPELL_SECONDS;
  const kind = findWeather('grass', start, SEED);
  assert.equal(findWeather('grass', start + WEATHER_SPELL_SECONDS - 1, SEED), kind);
  assert.equal(findWeather('grass', start, SEED), kind);
});

test('each biome shows its own weather: snow in the snow, sandstorms in the desert, never snow on the beach', () => {
  const snow = countWeather('snow'), desert = countWeather('desert'), beach = countWeather('sand');
  assert.ok(snow.snow > SPELLS / 3, `snow ${snow.snow}`);
  assert.ok(desert.sandstorm > SPELLS / 5, `sandstorm ${desert.sandstorm}`);
  assert.equal(beach.snow, undefined);
  assert.equal(findWeather('town', 0, SEED), 'clear');
});

test('there is no harsh sun at night', () => {
  const sunny = Array.from({ length: SPELLS }, (_, spell) => spell * WEATHER_SPELL_SECONDS).find(time => findWeather('volcano', time, SEED) === 'sun');
  assert.equal(findWeather('volcano', sunny, SEED, true), 'clear');
});

test('weather favours its types for wild Pokémon', () => {
  assert.equal(findWeatherSpawnWeight('rain', ['water']), WEATHER_TYPE_WEIGHT);
  assert.equal(findWeatherSpawnWeight('snow', ['ice', 'flying']), WEATHER_TYPE_WEIGHT);
  assert.equal(findWeatherSpawnWeight('sun', ['water']), 1);
  assert.equal(findWeatherSpawnWeight('clear', ['normal']), 1);
});
