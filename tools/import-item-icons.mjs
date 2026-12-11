// Icon vật phẩm cho túi đồ, cửa hàng và màn xem Pokémon -> public/assets/items/<id>.png, mọi icon 30×30 như icon PokeAPI.
// Nguồn trong tools/item-icons-source/:
//   - showdown-itemicons-sheet.png: sheet icon của Pokémon Showdown (ô 24×24, 16 ô mỗi hàng), lấy từ D:\Projects\pokemon\assets\sprites;
//     ô cắt ra được thêm viền trong suốt 3 px để bằng cỡ icon PokeAPI
//   - pokeapi/<tên>.png: toàn bộ icon pixel của PokeAPI/sprites (sprites/items ở commit d7b009d, bỏ ảnh vẽ mịn lớn hơn 64 px);
//     game chỉ chép những món Showdown không có (thuốc, Rare Candy, Exp. Share, Bicycle), chép nguyên;
//     thêm vài vật phẩm chìa khoá chỉ dùng làm icon giao diện (bản đồ, túi, Pokédex, lưu, âm thanh, rời nhà)
// Chạy từ thư mục gốc: node tools/import-item-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readPng, writePng } from './png.mjs';

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'tools/item-icons-source');
const OUTPUT_DIR = path.join(ROOT, 'public/assets/items');
const SHEET_CELL = 24;
const SHEET_COLUMNS = 16;
const ICON_SIZE = 30;
const PADDING = (ICON_SIZE - SHEET_CELL) / 2;

// id vật phẩm trong game -> số thứ tự ô trên sheet (trường spritenum trong items.js của Showdown)
const SHEET_ICONS = {
  poke_ball: 345, great_ball: 174, ultra_ball: 521, master_ball: 276,
  net_ball: 304, nest_ball: 303, dusk_ball: 115, quick_ball: 372, timer_ball: 494, repeat_ball: 401, heal_ball: 188,
  level_ball: 246, lure_ball: 264, fast_ball: 137,
  oran_berry: 319, sitrus_berry: 448, pecha_berry: 333, rawst_berry: 381, aspear_berry: 13, lum_berry: 262,
  thunder_stone: 492,
};
// id vật phẩm trong game -> tên file PokeAPI
const POKEAPI_ICONS = {
  potion: 'potion', super_potion: 'super-potion', hyper_potion: 'hyper-potion', max_potion: 'max-potion', revive: 'revive',
  antidote: 'antidote', burn_heal: 'burn-heal', full_heal: 'full-heal',
  rare_candy: 'rare-candy', exp_share: 'exp-share', bicycle: 'bicycle',
  // chỉ làm icon giao diện: Town Map cho bản đồ, Seal Bag cho Túi, Poké Radar (giống máy Pokédex) cho Pokédex,
  // Journal cho Lưu (mục "Report" của game gốc), GB Sounds cho âm thanh, Escape Rope cho rời nhà, Explorer Kit cho phiêu lưu
  town_map: 'town-map', seal_bag: 'seal-bag', poke_radar: 'poke-radar', journal: 'journal', gb_sounds: 'gb-sounds',
  escape_rope: 'escape-rope', explorer_kit: 'explorer-kit',
  // thẻ huấn luyện viên: Pokémon Box cho số Pokémon đang có, Relic Crown cho số lần vô địch League
  pokemon_box: 'pokemon-box', relic_crown: 'relic-crown',
};

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
const sheet = readPng(path.join(SOURCE_DIR, 'showdown-itemicons-sheet.png'));
for (const [id, cellIndex] of Object.entries(SHEET_ICONS)) {
  const left = (cellIndex % SHEET_COLUMNS) * SHEET_CELL;
  const top = Math.floor(cellIndex / SHEET_COLUMNS) * SHEET_CELL;
  assert.ok(top + SHEET_CELL <= sheet.h, `${id}: cell ${cellIndex} is outside the sheet`);
  const icon = Buffer.alloc(ICON_SIZE * ICON_SIZE * 4);
  for (let y = 0; y < SHEET_CELL; y++) {
    const from = ((top + y) * sheet.w + left) * 4;
    sheet.rgba.copy(icon, ((y + PADDING) * ICON_SIZE + PADDING) * 4, from, from + SHEET_CELL * 4);
  }
  assert.ok(icon.some((value, i) => i % 4 === 3 && value > 0), `${id}: cell ${cellIndex} is empty`);
  writePng(path.join(OUTPUT_DIR, id + '.png'), ICON_SIZE, ICON_SIZE, icon);
}
for (const [id, name] of Object.entries(POKEAPI_ICONS)) {
  fs.copyFileSync(path.join(SOURCE_DIR, 'pokeapi', name + '.png'), path.join(OUTPUT_DIR, id + '.png'));
}
console.log(`${Object.keys(SHEET_ICONS).length + Object.keys(POKEAPI_ICONS).length} icons -> ${path.relative(ROOT, OUTPUT_DIR)}`);
