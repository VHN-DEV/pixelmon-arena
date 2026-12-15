// Icon vật phẩm cho túi đồ, cửa hàng và màn xem Pokémon -> public/assets/items/<id>.png, mọi icon 30×30 như icon PokeAPI.
// Nguồn trong tools/item-icons-source/:
//   - showdown-itemicons-sheet.png: sheet icon của Pokémon Showdown (ô 24×24, 16 ô mỗi hàng), lấy từ D:\Projects\pokemon\assets\sprites;
//     ô cắt ra được thêm viền trong suốt 3 px để bằng cỡ icon PokeAPI
//   - pokeapi/<tên>.png: toàn bộ icon pixel của PokeAPI/sprites (sprites/items ở commit d7b009d, bỏ ảnh vẽ mịn lớn hơn 64 px);
//     game chỉ chép những món Showdown không có (thuốc, Rare Candy, Exp. Share, Bicycle), chép nguyên;
//     thêm vài vật phẩm chìa khoá chỉ dùng làm icon giao diện (bản đồ, túi, Pokédex, lưu, âm thanh, rời nhà)
//   - pokeapi-art/<tên>.png: ảnh vẽ mịn của PokeAPI/sprites (sprites/items ở nhánh master) cho món bản pixel không có (Linking Cord, Peat Block),
//     thu nhỏ vừa ô 30×30 như ảnh Pokémon GO
//   - pogo/<tên>.png: ảnh vẽ mịn của Pokémon GO (PokeMiners/pogo_assets, Images/Items) cho món game gốc không có,
//     thu nhỏ vừa ô 30×30; bản lớn của các lồng ấp nằm ở public/assets/eggs cho màn Trứng
//   - rotom/<tên>.png: đồ điện cho Rotom nhập vào (game gốc không có icon cho chúng): ảnh Gen 5 của dạng Rotom trong đồ đó
//     (D:\Projects\pokemon\assets\sprites\gen5, rotom-heat cho lò vi sóng...) cắt sát hình, thu nhỏ vừa ô 30×30
// Món trong src/data/base/game-data.js chưa có trong các bảng dưới thì tự tìm theo tên tiếng Anh (findIconByName),
// để thêm vật phẩm mới thường không phải ghi tay số ô hay tên file.
// Chạy từ thư mục gốc: node tools/import-item-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readPng, writePng } from './png.mjs';

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'tools/item-icons-source');
const OUTPUT_DIR = path.join(ROOT, 'public/assets/items');
const SHEET_CELL = 24;
const SHEET_COLUMNS = 16;
const ICON_SIZE = 30;
const PADDING = (ICON_SIZE - SHEET_CELL) / 2;
const SHOWDOWN_DATA = 'D:/Projects/pokemon/vendor/pokemon-showdown/dist/data';

// id vật phẩm trong game -> số thứ tự ô trên sheet (trường spritenum trong items.js của Showdown)
const SHEET_ICONS = {
  poke_ball: 345, great_ball: 174, ultra_ball: 521, master_ball: 276,
  net_ball: 304, nest_ball: 303, dusk_ball: 115, quick_ball: 372, timer_ball: 494, repeat_ball: 401, heal_ball: 188,
  level_ball: 246, lure_ball: 264, fast_ball: 137,
  oran_berry: 319, sitrus_berry: 448, pecha_berry: 333, rawst_berry: 381, aspear_berry: 13, lum_berry: 262,
  thunder_stone: 492, fire_stone: 142, water_stone: 529, leaf_stone: 241, moon_stone: 295,
  // vật phẩm tiến hoá (src/data/pokemon/evolution-data.js)
  metal_coat: 286, protector: 367, electirizer: 119, razor_claw: 382, prism_scale: 365, metal_alloy: 761,
  cheri_berry: 63, chesto_berry: 65,
  // vật phẩm cầm tăng sức chiêu một hệ
  silk_scarf: 444, charcoal: 61, mystic_water: 300, miracle_seed: 292, magnet: 273, never_melt_ice: 305, black_belt: 32,
  poison_barb: 343, soft_sand: 456, sharp_beak: 436, twisted_spoon: 520, silver_powder: 447, hard_stone: 187, spell_tag: 461,
  dragon_fang: 106, black_glasses: 35, fairy_feather: 754,
};
// id vật phẩm trong game -> tên file PokeAPI
const POKEAPI_ICONS = {
  potion: 'potion', super_potion: 'super-potion', hyper_potion: 'hyper-potion', max_potion: 'max-potion', revive: 'revive',
  antidote: 'antidote', burn_heal: 'burn-heal', ice_heal: 'ice-heal', awakening: 'awakening', paralyze_heal: 'paralyze-heal', full_heal: 'full-heal',
  // đĩa TM: một hình cho mỗi hệ, mọi đĩa cùng hệ dùng chung (ITEMS[id].icon)
  tm_normal: 'tm-normal', tm_fire: 'tm-fire', tm_water: 'tm-water', tm_grass: 'tm-grass', tm_electric: 'tm-electric', tm_ice: 'tm-ice',
  tm_fighting: 'tm-fighting', tm_poison: 'tm-poison', tm_ground: 'tm-ground', tm_flying: 'tm-flying', tm_psychic: 'tm-psychic', tm_bug: 'tm-bug',
  tm_rock: 'tm-rock', tm_ghost: 'tm-ghost', tm_dragon: 'tm-dragon', tm_dark: 'tm-dark', tm_steel: 'tm-steel', tm_fairy: 'tm-fairy',
  rare_candy: 'rare-candy', exp_share: 'exp-share', bicycle: 'bicycle',
  // lông vũ: từ Scarlet/Violet tên tiếng Anh là "Feather", PokeAPI còn giữ tên cũ "Wing"
  health_feather: 'health-wing', muscle_feather: 'muscle-wing', resist_feather: 'resist-wing',
  genius_feather: 'genius-wing', clever_feather: 'clever-wing', swift_feather: 'swift-wing',
  // quả cho ăn: tăng độ thân thiết, giúp bắt Pokémon hoang dã (treat trong game-data.js)
  nanab_berry: 'nanab-berry', razz_berry: 'razz-berry', golden_razz_berry: 'golden-razz-berry',
  // trứng (features/eggs); lồng ấp lấy từ Pokémon GO, xem POGO_ICONS
  mystery_egg: 'mystery-egg',
  // chỉ làm icon giao diện: Town Map cho bản đồ, Seal Bag cho Túi, Poké Radar (giống máy Pokédex) cho Pokédex,
  // Journal cho Lưu (mục "Report" của game gốc), GB Sounds cho âm thanh, Escape Rope cho rời nhà, Explorer Kit cho phiêu lưu
  town_map: 'town-map', seal_bag: 'seal-bag', poke_radar: 'poke-radar', journal: 'journal', gb_sounds: 'gb-sounds',
  escape_rope: 'escape-rope', explorer_kit: 'explorer-kit',
  // thẻ huấn luyện viên: Pokémon Box cho số Pokémon đang có, Relic Crown cho số lần vô địch League
  pokemon_box: 'pokemon-box', relic_crown: 'relic-crown',
  // vật phẩm chìa khoá (src/data/base/key-items.js) mà tên file PokeAPI khác tên món
  adventure_guide: 'adventure-rules', contest_costume: 'contest-costume--jacket', legendary_clue: 'legendary-clue-question', ss_ticket: 'ss-ticket',
};
// id vật phẩm trong game -> tên file trong pogo/
const POGO_ICONS = { egg_incubator: 'egg-incubator', super_incubator: 'super-incubator', timed_incubator: 'timed-incubator' };
// id vật phẩm trong game -> ảnh lớn hơn ô icon (đường dẫn trong item-icons-source/), thu nhỏ như ảnh Pokémon GO:
// Exp. Candy của PokeAPI vẽ ở cỡ 64×64; Linking Cord, Peat Block chỉ có ảnh vẽ mịn
const SHRUNK_ICONS = {
  exp_candy_xs: 'pokeapi/exp-candy-xs', exp_candy_s: 'pokeapi/exp-candy-s', exp_candy_m: 'pokeapi/exp-candy-m',
  exp_candy_l: 'pokeapi/exp-candy-l', exp_candy_xl: 'pokeapi/exp-candy-xl',
  linking_cord: 'pokeapi-art/linking-cord', peat_block: 'pokeapi-art/peat-block',
  microwave_oven: 'rotom/microwave-oven', washing_machine: 'rotom/washing-machine', refrigerator: 'rotom/refrigerator',
  electric_fan: 'rotom/electric-fan', lawn_mower: 'rotom/lawn-mower',
  // Max Soup nấu từ nấm Max nên mượn hình nấm; Dynamax Band chỉ là icon nút Gigantamax trong trận (ui.js), không phải món trong túi
  max_soup: 'pokeapi/max-mushrooms', dynamax_band: 'pokeapi/dynamax-band',
};

// Icon PokeAPI nhỏ hơn ô ICON_SIZE (findIconByName): id -> tên file trong pokeapi/, đặt nguyên giữa ô
const PADDED_ICONS = {};
function padToIcon(image) {
  const icon = Buffer.alloc(ICON_SIZE * ICON_SIZE * 4);
  const left = Math.floor((ICON_SIZE - image.w) / 2), top = Math.floor((ICON_SIZE - image.h) / 2);
  for (let y = 0; y < image.h; y++) image.rgba.copy(icon, ((top + y) * ICON_SIZE + left) * 4, y * image.w * 4, (y + 1) * image.w * 4);
  return icon;
}

// Thu ảnh lớn về ô ICON_SIZE giữ tỉ lệ, đặt giữa ô: mỗi điểm ảnh mới là trung bình vùng ảnh gốc nó phủ,
// màu tính theo độ đục để viền trong suốt không làm tối mép hình
function shrinkToIcon(image) {
  const scale = Math.max(image.w, image.h) / ICON_SIZE;
  const width = Math.round(image.w / scale), height = Math.round(image.h / scale);
  const left = Math.floor((ICON_SIZE - width) / 2), top = Math.floor((ICON_SIZE - height) / 2);
  const icon = Buffer.alloc(ICON_SIZE * ICON_SIZE * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0];
      const fromX = Math.floor(x * scale), toX = Math.min(image.w, Math.floor((x + 1) * scale));
      const fromY = Math.floor(y * scale), toY = Math.min(image.h, Math.floor((y + 1) * scale));
      for (let sourceY = fromY; sourceY < toY; sourceY++) {
        for (let sourceX = fromX; sourceX < toX; sourceX++) {
          const i = (sourceY * image.w + sourceX) * 4, alpha = image.rgba[i + 3];
          for (let channel = 0; channel < 3; channel++) sum[channel] += image.rgba[i + channel] * alpha;
          sum[3] += alpha;
        }
      }
      if (!sum[3]) continue;
      const out = ((top + y) * ICON_SIZE + left + x) * 4;
      for (let channel = 0; channel < 3; channel++) icon[out + channel] = Math.round(sum[channel] / sum[3]);
      icon[out + 3] = Math.round(sum[3] / ((toX - fromX) * (toY - fromY)));
    }
  }
  return icon;
}

// Icon cho món chưa có trong các bảng trên, theo thứ tự: ô sheet Showdown của món cùng tên (spritenum trong items.js),
// icon pixel PokeAPI (tên viết thường nối bằng gạch ngang, như hp-up), ảnh vẽ mịn PokeAPI cùng tên (thu nhỏ như Linking Cord)
const { Items: SHOWDOWN_ITEMS } = createRequire(import.meta.url)(path.join(SHOWDOWN_DATA, 'items.js'));
function findIconByName(id, name) {
  const plainName = name.toLowerCase().replace(/é/g, 'e').replace(/'/g, '');
  const showdownItem = SHOWDOWN_ITEMS[plainName.replace(/[^a-z0-9]/g, '')];
  if (showdownItem && Number.isInteger(showdownItem.spritenum)) { SHEET_ICONS[id] = showdownItem.spritenum; return; }
  const fileName = plainName.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const pokeapiFile = path.join(SOURCE_DIR, 'pokeapi', fileName + '.png');
  if (fs.existsSync(pokeapiFile)) {
    // icon PokeAPI đời mới vẽ ở 64×64 thì thu về ô như Exp. Candy; icon nhỏ hơn ô (Meteorite 24×24) thì đặt giữa ô
    const { w, h } = readPng(pokeapiFile);
    if (w > ICON_SIZE || h > ICON_SIZE) SHRUNK_ICONS[id] = 'pokeapi/' + fileName;
    else if (w < ICON_SIZE || h < ICON_SIZE) PADDED_ICONS[id] = fileName;
    else POKEAPI_ICONS[id] = fileName;
    return;
  }
  if (fs.existsSync(path.join(SOURCE_DIR, 'pokeapi-art', fileName + '.png'))) { SHRUNK_ICONS[id] = 'pokeapi-art/' + fileName; return; }
  assert.fail(`${id} (${name}): no icon on the Showdown sheet or in pokeapi/, pokeapi-art/; add one to a table above`);
}

// vật phẩm trong game: nạp game-data.js như trình duyệt (chỉ cần window.PG; PG.t trả lại chữ tiếng Anh gốc)
globalThis.window = globalThis;
globalThis.PG = { t: (text) => text };
// form-items.js: đá Mega, Z-Crystal, Memory... của loài / dạng chưa có (tools/import-form-items.mjs); key-items.js: vật phẩm chìa khoá
for (const f of ['src/data/base/game-data.js', 'src/data/base/form-items.js', 'src/data/base/key-items.js']) await import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
const mappedIds = new Set([SHEET_ICONS, POKEAPI_ICONS, POGO_ICONS, SHRUNK_ICONS].flatMap(Object.keys));
for (const [id, item] of Object.entries(PG.ITEMS)) {
  if (!mappedIds.has(id)) findIconByName(id, item.name);
}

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
for (const [id, name] of Object.entries(PADDED_ICONS)) {
  writePng(path.join(OUTPUT_DIR, id + '.png'), ICON_SIZE, ICON_SIZE, padToIcon(readPng(path.join(SOURCE_DIR, 'pokeapi', name + '.png'))));
}
for (const [id, name] of Object.entries(POGO_ICONS)) {
  writePng(path.join(OUTPUT_DIR, id + '.png'), ICON_SIZE, ICON_SIZE, shrinkToIcon(readPng(path.join(SOURCE_DIR, 'pogo', name + '.png'))));
}
for (const [id, source] of Object.entries(SHRUNK_ICONS)) {
  writePng(path.join(OUTPUT_DIR, id + '.png'), ICON_SIZE, ICON_SIZE, shrinkToIcon(readPng(path.join(SOURCE_DIR, source + '.png'))));
}
const iconCount = [SHEET_ICONS, POKEAPI_ICONS, PADDED_ICONS, POGO_ICONS, SHRUNK_ICONS].reduce((sum, table) => sum + Object.keys(table).length, 0);
console.log(`${iconCount} icons -> ${path.relative(ROOT, OUTPUT_DIR)}`);
