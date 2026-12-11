// Icon giao diện kiểu Pokémon -> public/assets/icons/:
//   - types/<hệ>.png: ký hiệu hệ màu trắng 64×64 (typeicons của Showdown trong D:\Projects\pokemon\assets\sprites), đặt trên nền màu hệ
//   - categories/<physical|special|status>.png: icon loại chiêu 32×14 của Showdown (thư mục categories cùng chỗ)
//   - badges/<tên>.png: 16 huy hiệu gym chính thức của Kanto và Johto, tải từ PokeAPI/sprites (sprites/badges/<số>.png);
//     huy hiệu game tự đặt (Tide, Grove...) không có ảnh gốc, giao diện dùng ký hiệu hệ của gym thay vào
//   - champion-ribbon.png: Champion Ribbon của PokeAPI/sprites, thay cho cúp vô địch
//   - menu/<tên>.png: 18 icon 32×32 viền đậm của menu game PokéCatch Online (pokecatch-online.app), nằm dạng base64 trong boot.js
//     của trang đó. 6 cái (Poké Ball, bản đồ, trứng, hộp xu, kẹo tim, bùa lấp lánh) là ảnh vật phẩm chính thức lấy từ PokeRogue,
//     12 cái còn lại không có trong bộ sprite công khai nào nên có thể là tranh riêng của tác giả PokéCatch
// Chạy từ thư mục gốc (phần PokeAPI và PokéCatch cần mạng): node tools/import-ui-icons.mjs [thư-mục-sprites]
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

const POKECATCH_BOOT = 'https://pokecatch-online.app/boot.js';
// nhãn tiếng Pháp của mục trong menu PokéCatch -> tên file của game
const MENU_ICONS = {
  'Aventure': 'adventure', 'Progression': 'progress', 'Équipe/PC': 'team', 'Pokédex': 'pokedex', 'Collection': 'collection',
  'Apparences': 'appearance', 'Cadres': 'frames', 'Méga-Gemmes': 'mega-gems', 'Cinématiques': 'cutscenes', 'Activités': 'activities',
  'Pension': 'day-care', 'Casino': 'casino', 'Event': 'event', 'Souterrain': 'underground', 'Social': 'social', 'Amis': 'friends',
  'Boutique': 'shop', 'Succès': 'achievements',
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

// menu PokéCatch: mỗi mục là <img src="data:image/png;base64,..."> rồi <span class="l">nhãn</span>
const bootResponse = await fetch(POKECATCH_BOOT);
assert.ok(bootResponse.ok, `${POKECATCH_BOOT}: HTTP ${bootResponse.status}`);
const boot = await bootResponse.text();
const navStart = boot.indexOf('id="tabs"');
const nav = boot.slice(navStart, boot.indexOf('</nav>', navStart));
const MENU_ENTRY = /<img src="data:image\/png;base64,([^"]+)"[^>]*><\/span><span class="l">([^<]+)<\/span>/g;
fs.mkdirSync(path.join(OUTPUT_DIR, 'menu'), { recursive: true });
const savedMenuIcons = new Set();
for (const [, base64, label] of nav.matchAll(MENU_ENTRY)) {
  if (!MENU_ICONS[label]) continue;
  fs.writeFileSync(path.join(OUTPUT_DIR, 'menu', MENU_ICONS[label] + '.png'), Buffer.from(base64, 'base64'));
  savedMenuIcons.add(label);
}
const missingMenuIcons = Object.keys(MENU_ICONS).filter((label) => !savedMenuIcons.has(label));
assert.deepEqual(missingMenuIcons, [], 'PokéCatch menu entries not found');
console.log(`${TYPES.length} types + ${CATEGORIES.length} categories + ${Object.keys(BADGES).length} badges + 1 ribbon + ${savedMenuIcons.size} menu icons -> ${path.relative(ROOT, OUTPUT_DIR)}`);
