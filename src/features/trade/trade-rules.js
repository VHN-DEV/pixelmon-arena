// Kiểm tra dữ liệu trao đổi nhận từ người chơi khác. Dữ liệu này đọc từ Firestore nên không đáng tin:
// chỉ giữ những trường hợp lệ, để một bản ghi lỗi hay cố tình sửa không làm hỏng save hoặc giao diện.
import { findLegalForm } from '../pokemon/form-rules.js';

const MAX_LEVEL = 100;
const MAX_ITEM_COUNT = 999;
const MAX_TRADED_MONEY = 9999999;   // khớp với giới hạn tiền trong firestore.rules
const GENDERS = ['male', 'female', null];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Chỉ nhận khoá có thật trong bảng dữ liệu, không nhận khoá kế thừa như "constructor" hay "__proto__".
function hasEntry(table, id) {
  return typeof id === 'string' && Object.hasOwn(table, id);
}

export function isTradeableItem(items, id) {
  return hasEntry(items, id) && !items[id].key;
}

// Pokémon nhận được (chuỗi JSON hoặc object) -> dữ liệu sạch cho Pokemon.fromJSON, hoặc null nếu không dùng được.
// tables: { species, moves, items, maxMoves }.
// Không giữ uid (bên nhận tự tạo uid mới), biệt danh, máu, trạng thái và XP: Pokémon đến nơi khoẻ mạnh, ở đầu cấp của nó.
// Dạng đổi được phải hợp lệ (form-rules.js): Arceus mang hệ của một Plate nó đã dùng (usedFormItems đi theo nó); dạng ghép
// (Kyurem-Black) mang theo Pokémon ghép vào (fusedWith, đọc như một Pokémon trao đổi nhưng không lồng thêm), thiếu hay sai loài
// thì về loài gốc.
export function sanitizeTradedMon(raw, tables) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch (error) {
      return null;
    }
  }
  if (!isPlainObject(data)) return null;
  // dạng Mega chỉ tồn tại trong trận, không bao giờ được lưu
  if (!hasEntry(tables.species, data.species) || tables.species[data.species].megaFrom) return null;
  if (!Number.isInteger(data.level) || data.level < 1 || data.level > MAX_LEVEL) return null;
  const moves = Array.isArray(data.moves) ? [...new Set(data.moves)].filter((id) => hasEntry(tables.moves, id)) : [];
  if (!moves.length) return null;
  const heldItem = hasEntry(tables.items, data.item) && (tables.items[data.item].hold || tables.items[data.item].mega) ? data.item : null;
  const partner = isPlainObject(data.fusedWith) ? sanitizeTradedMon({ ...data.fusedWith, fusedWith: null }, tables) : null;
  // món đổi dạng dùng hết (mật hoa, Plate) con này đã dùng: chỉ nhận món đổi dạng có thật, không phải đồ quan trọng
  const usedFormItems = Array.isArray(data.usedFormItems)
    ? [...new Set(data.usedFormItems)].filter((id) => hasEntry(tables.items, id) && tables.items[id].forms && !tables.items[id].key) : [];
  const species = findLegalForm(tables.species, tables.items, { species: data.species, item: heldItem, moves, partner: partner?.species, usedFormItems });
  return {
    species,
    level: data.level,
    moves: moves.slice(0, tables.maxMoves),
    item: heldItem,
    shiny: data.shiny === true,
    gmaxFactor: data.gmaxFactor === true,
    // không hợp lệ thì để trống: Pokemon tự tung lại giới tính, tính cách, IV như với save cũ
    gender: GENDERS.includes(data.gender) ? data.gender : undefined,
    nature: typeof data.nature === 'string' ? data.nature : undefined,
    ivs: isPlainObject(data.ivs) ? data.ivs : undefined,
    // điểm nỗ lực là công luyện của Pokémon nên đi theo nó; Pokemon tự cắt về giới hạn hợp lệ (growth-rules.js, createEvs)
    evs: isPlainObject(data.evs) ? data.evs : undefined,
    // quả bóng đã bắt nó đi theo nó (thả về tự nhiên thì trả lại bóng này); không phải bóng thật thì Pokemon lấy Poké Ball
    ball: hasEntry(tables.items, data.ball) && tables.items[data.ball].ball ? data.ball : undefined,
    ...(tables.species[species].fusePartner && { fusedWith: partner }),
    ...(usedFormItems.length && { usedFormItems }),
    // ngoại hình (chữ của Unown, hoạ tiết Vivillon, kiểu tỉa của Furfrou và lúc lông mọc lại): Pokemon chỉ giữ khoá hợp lệ của loài
    // (look-rules.js readLook); thiếu thì tự tung như con mới bắt
    ...((typeof data.look === 'string' || data.look === null) && { look: data.look }),
    ...(Number.isFinite(data.lookUntil) && { lookUntil: data.lookUntil }),
  };
}

// Vật phẩm nhận được { id: số lượng } -> chỉ giữ món có thật, không phải đồ quan trọng (key), số lượng nguyên dương.
export function sanitizeTradedItems(raw, items) {
  const clean = {};
  if (!isPlainObject(raw)) return clean;
  for (const [id, count] of Object.entries(raw)) {
    if (!isTradeableItem(items, id)) continue;
    if (!Number.isInteger(count) || count < 1 || count > MAX_ITEM_COUNT) continue;
    clean[id] = count;
  }
  return clean;
}

// Tiền trong phần đưa ở phòng trao đổi: số nguyên 1..MAX_TRADED_MONEY; thiếu, âm, lẻ hay sai kiểu thì coi như không đưa tiền.
export function sanitizeTradedMoney(raw) {
  return Number.isInteger(raw) && raw > 0 && raw <= MAX_TRADED_MONEY ? raw : 0;
}
