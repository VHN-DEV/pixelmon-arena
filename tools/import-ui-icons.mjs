// Icon giao diện kiểu Pokémon -> public/assets/icons/:
//   - types/<hệ>.png: ký hiệu hệ màu trắng 64×64 (typeicons của Showdown trong D:\Projects\pokemon\assets\sprites), đặt trên nền màu hệ
//   - categories/<physical|special|status>.png: icon loại chiêu 32×14 của Showdown (thư mục categories cùng chỗ)
//   - badges/<tên>.png: 16 huy hiệu gym chính thức của Kanto và Johto, tải từ PokeAPI/sprites (sprites/badges/<số>.png);
//     huy hiệu game tự đặt (Tide, Grove...) không có ảnh gốc, giao diện dùng ký hiệu hệ của gym thay vào
//   - champion-ribbon.png: Champion Ribbon của PokeAPI/sprites, thay cho cúp vô địch
// Chạy từ thư mục gốc (phần PokeAPI cần mạng): node tools/import-ui-icons.mjs [thư-mục-sprites]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const SOURCE_DIR = process.argv[2] || 'D:/Projects/pokemon/assets/sprites';
const OUTPUT_DIR = path.join(ROOT, 'public/assets/icons');
const POKEAPI = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites';
const TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock',
  'ghost', 'dragon', 'dark', 'steel', 'fairy'];
const CATEGORIES = ['Physical', 'Special', 'Status'];
// tên huy hiệu (bỏ chữ Badge) -> số của PokeAPI: 1–8 Kanto, 9–16 Johto theo thứ tự gym trong game gốc
const BADGES = {
  boulder: 1, cascade: 2, thunder: 3, rainbow: 4, soul: 5, marsh: 6, volcano: 7, earth: 8,
  zephyr: 9, hive: 10, plain: 11, fog: 12, storm: 13, mineral: 14, glacier: 15, rising: 16,
};

async function download(url, file) {
  const response = await fetch(url);
  assert.ok(response.ok, `${url}: HTTP ${response.status}`);
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

for (const folder of ['types', 'categories', 'badges']) fs.mkdirSync(path.join(OUTPUT_DIR, folder), { recursive: true });
for (const type of TYPES) {
  const name = type[0].toUpperCase() + type.slice(1);
  fs.copyFileSync(path.join(SOURCE_DIR, 'typeicons', name + '.png'), path.join(OUTPUT_DIR, 'types', type + '.png'));
}
for (const category of CATEGORIES) {
  fs.copyFileSync(path.join(SOURCE_DIR, 'categories', category + '.png'), path.join(OUTPUT_DIR, 'categories', category.toLowerCase() + '.png'));
}
for (const [name, number] of Object.entries(BADGES)) {
  await download(`${POKEAPI}/badges/${number}.png`, path.join(OUTPUT_DIR, 'badges', name + '.png'));
}
await download(`${POKEAPI}/ribbons/generation-iii/champion-ribbon.png`, path.join(OUTPUT_DIR, 'champion-ribbon.png'));
console.log(`${TYPES.length} types + ${CATEGORIES.length} categories + ${Object.keys(BADGES).length} badges + 1 ribbon -> ${path.relative(ROOT, OUTPUT_DIR)}`);
