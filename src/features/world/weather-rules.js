// Thời tiết ngoài trời: mỗi sinh cảnh có kiểu thời tiết riêng, đổi theo từng đợt WEATHER_SPELL_SECONDS giây chơi.
// Chỉ có luật: world.js hỏi thời tiết nơi người chơi đứng, overworld-weather.js vẽ, trận hoang dã mang thời tiết đó vào sân.
import { hash2 } from './region-builder.js';

// Một đợt thời tiết dài 1/3 ngày chơi (CONFIG.DAY_LENGTH 720 giây): đủ lâu để thấy, đủ ngắn để mỗi buổi một khác
export const WEATHER_SPELL_SECONDS = 240;

// Trọng số các kiểu thời tiết của từng sinh cảnh (region-builder.js). Thị trấn dùng sinh cảnh bao quanh nó (town.biome).
export const BIOME_WEATHER = {
  grass: { clear: 5, sun: 2, rain: 2, storm: 0.5, fog: 0.5 },
  forest: { clear: 4, rain: 3, fog: 2, storm: 0.5 },
  deepforest: { clear: 2, fog: 4, rain: 3 },
  sand: { clear: 5, sun: 3, rain: 1.5, storm: 0.5 },
  desert: { clear: 3, sun: 4, sandstorm: 4 },
  rock: { clear: 5, fog: 2, rain: 1, sandstorm: 1 },
  snow: { snow: 5, clear: 2, fog: 1 },
  swamp: { fog: 4, rain: 4, clear: 2 },
  volcano: { sun: 5, clear: 2, sandstorm: 1 },
  water: { clear: 4, rain: 3, fog: 2, sun: 1 },
  ocean: { clear: 4, rain: 2, storm: 2, sun: 2 },
};

// battle: thời tiết của sân khi trận hoang dã bắt đầu ở đây (battle-engine.js WEATHER_RULES), null là trời quang.
// favours: hệ Pokémon ra ngoài nhiều hơn trong thời tiết này (gặp nhiều hơn WEATHER_TYPE_WEIGHT lần).
export const WEATHER = {
  clear: { battle: null, favours: [] },
  sun: { battle: 'sun', favours: ['fire', 'grass'] },
  rain: { battle: 'rain', favours: ['water', 'bug'] },
  storm: { battle: 'rain', favours: ['water', 'electric'] },
  snow: { battle: 'hail', favours: ['ice'] },
  sandstorm: { battle: 'sand', favours: ['ground', 'rock', 'steel'] },
  fog: { battle: null, favours: ['ghost', 'psychic', 'fairy'] },
};
export const WEATHER_TYPE_WEIGHT = 2;

const BIOME_SEEDS = Object.fromEntries(Object.keys(BIOME_WEATHER).map((biome, i) => [biome, i + 1]));

// Thời tiết của sinh cảnh biome lúc time (giây chơi). Cùng vùng (seed), cùng đợt thì luôn ra cùng kết quả, nên lưu game không cần lưu thời tiết.
// night: ban đêm thì không có nắng gắt, đợt nắng thành trời quang.
export function findWeather(biome, time, seed, night = false) {
  const kind = pickWeather(biome, time, seed);
  return night && kind === 'sun' ? 'clear' : kind;
}

function pickWeather(biome, time, seed) {
  const table = BIOME_WEATHER[biome];
  if (!table) return 'clear';
  const spell = Math.floor(time / WEATHER_SPELL_SECONDS);
  const entries = Object.entries(table);
  let roll = hash2(spell, BIOME_SEEDS[biome], seed) * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [kind, weight] of entries) {
    roll -= weight;
    if (roll < 0) return kind;
  }
  return entries[entries.length - 1][0];
}

export function findWeatherSpawnWeight(weather, types) {
  return types.some(type => WEATHER[weather].favours.includes(type)) ? WEATHER_TYPE_WEIGHT : 1;
}
