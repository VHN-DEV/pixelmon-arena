// Kiểm tra dữ liệu nhận từ máy đối thủ khi đấu với bạn: hồ sơ (tên, trainer, đội) và lệnh từng bước.
// Dữ liệu đi qua mạng nên không đáng tin. Hai máy chạy cùng các hàm này trên cùng dữ liệu (kể cả dữ liệu của chính mình)
// nên ra cùng kết quả: trận mô phỏng ở hai nơi vẫn khớp nhau.
import { sanitizeTradedMon } from '../trade/trade-rules.js';
import { readFriendship } from '../pokemon/growth-rules.js';

// Nút gửi được qua mạng. Ném bóng không dùng được với Pokémon của trainer; đổi Pokémon gửi bằng switchTo;
// bỏ chạy thành đầu hàng (forfeit) sau khi người chơi xác nhận.
export const PVP_TAP_ACTIONS = ['move0', 'move1', 'move2', 'move3', 'bond', 'mega', 'dodge', 'guard', 'ult', 'forfeit'];
const MOVE_SLOT_COUNT = 4;
const PLAYER_NAME_MAX_LENGTH = 12;   // khớp với ô nhập tên trong intro-ui.js
// tên hiện trong thông báo dựng bằng HTML: bỏ ký tự đặc biệt của HTML và ký tự điều khiển
const UNSAFE_NAME_CHARACTERS = /[<>&"'`\u0000-\u001f\u007f]/g;
const DEFAULT_PLAYER_NAME = 'Trainer';
const NEUTRAL_NATURE = 'hardy';      // không tăng giảm chỉ số nào
const AXIS_STEPS = 1000;             // cần điều khiển làm tròn 3 chữ số cho tin gửi đi gọn
const MAX_UNLOCK_IDS = 300;          // món / loài mở dạng gửi kèm hồ sơ: nhiều hơn là bất thường

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizePlayerName(raw) {
  const name = typeof raw === 'string' ? raw.replace(UNSAFE_NAME_CHARACTERS, '').trim().slice(0, PLAYER_NAME_MAX_LENGTH) : '';
  return name || DEFAULT_PLAYER_NAME;
}

// Một Pokémon trong đội: như Pokémon nhận khi trao đổi (bỏ biệt danh, máu, trạng thái), cộng thêm giới tính, tính cách,
// độ thân thiết (thân thiết tối đa hoá Mega được không cần đá) và đủ IV. Thiếu thì lấy giá trị cố định chứ không tung ngẫu nhiên, để hai máy dựng ra đúng một con.
// Chiêu chỉ giữ những chiêu loài này học được tới cấp hiện tại hoặc học được bằng đĩa TM (save hay game bị sửa có thể gắn chiêu của loài khác);
// không còn chiêu nào thì lấy các chiêu mới nhất của loài như Pokémon mới bắt.
// tables: { species, moves, items, maxMoves, natures, statKeys, maxIv, partySize, trainerKeys }
export function sanitizeBattleMon(raw, tables) {
  const mon = sanitizeTradedMon(raw, tables);
  if (!mon) return null;
  const learnable = findLearnableMoves(tables.species, mon.species, mon.level);
  const taught = tables.species[mon.species].tms || [];
  const knownMoves = mon.moves.filter((id) => learnable.includes(id) || taught.includes(id));
  const moves = knownMoves.length ? knownMoves : learnable.slice(-tables.maxMoves);
  if (!moves.length) return null;
  const ivs = {};
  for (const stat of tables.statKeys) {
    const value = mon.ivs ? mon.ivs[stat] : undefined;
    ivs[stat] = Number.isInteger(value) && value >= 0 && value <= tables.maxIv ? value : 0;
  }
  return {
    ...mon,
    moves,
    ivs,
    gender: mon.gender === undefined ? null : mon.gender,
    look: mon.look === undefined ? null : mon.look,
    nature: typeof mon.nature === 'string' && Object.hasOwn(tables.natures, mon.nature) ? mon.nature : NEUTRAL_NATURE,
    friendship: readFriendship(raw.friendship),
    // số trận thắng khi có mặt trên sân: Battle Bond của Greninja cần (form-unlocks.js)
    battleWins: Number.isInteger(raw.battleWins) && raw.battleWins > 0 ? raw.battleWins : 0,
  };
}

// Món và Pokémon ghép mở dạng trong trận của người gửi (form-unlocks.js collectFormUnlocks): chỉ giữ mã có thật, không trùng
function readIdList(raw, table) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw)].filter((id) => typeof id === 'string' && Object.hasOwn(table, id)).slice(0, MAX_UNLOCK_IDS);
}

// Mọi chiêu loài speciesId (kể cả các dạng trước khi tiến hoá) học được tới cấp level, không trùng, theo thứ tự học.
// Cùng cách game tính chiêu học được (fullLearnset trong pokemon.js).
function findLearnableMoves(species, speciesId, level) {
  const evolvedFrom = {};
  for (const [id, entry] of Object.entries(species)) for (const evolution of entry.evolutions || []) evolvedFrom[evolution.into] = id;
  // dạng không có nhánh tiến hoá riêng (Maushold bốn con, Silvally hệ Lửa) tiến hoá từ loài trước của loài gốc, như PREVO trong pokemon.js
  for (const [id, entry] of Object.entries(species)) if (entry.formOf && !evolvedFrom[id] && evolvedFrom[entry.formOf]) evolvedFrom[id] = evolvedFrom[entry.formOf];
  const chain = [];
  for (let id = speciesId; id; id = evolvedFrom[id]) chain.unshift(id);
  const moves = [];
  for (const id of chain) {
    for (const [moveLevel, move] of species[id].learnset || []) if (moveLevel <= level && !moves.includes(move)) moves.push(move);
  }
  return moves;
}

// Hồ sơ một người chơi { name, trainer, team }: đội 1 tới partySize con hợp lệ, không có con nào thì null.
export function sanitizeProfile(raw, tables) {
  if (!isPlainObject(raw) || !Array.isArray(raw.team)) return null;
  const team = raw.team.slice(0, tables.partySize).map((mon) => sanitizeBattleMon(mon, tables)).filter(Boolean);
  if (!team.length) return null;
  return {
    name: sanitizePlayerName(raw.name),
    trainer: tables.trainerKeys.includes(raw.trainer) ? raw.trainer : tables.trainerKeys[0],
    team,
    unlocks: { items: readIdList(raw.unlocks?.items, tables.items), species: readIdList(raw.unlocks?.species, tables.species) },
  };
}

// Thứ tự ra sân chọn ở màn xem đội (chỉ số trong đội): phải dùng mỗi chỗ trong đội đúng một lần, sai thì giữ thứ tự trong đội
export function sanitizeOrder(raw, size) {
  const teamOrder = Array.from({ length: size }, (_, i) => i);
  if (!Array.isArray(raw) || raw.length !== size || new Set(raw).size !== size) return teamOrder;
  return raw.every((i) => Number.isInteger(i) && i >= 0 && i < size) ? raw.slice() : teamOrder;
}

function readAxis(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

// Lệnh một bước { x, y, held: [4 bool], taps: [...], switchTo? }. Cần điều khiển dài quá 1 thì thu về 1 (đi chéo không nhanh hơn).
// Dùng Math.sqrt chứ không dùng Math.hypot: sqrt cho cùng kết quả trên mọi trình duyệt.
export function sanitizeCommand(raw, partySize) {
  const source = isPlainObject(raw) ? raw : {};
  let x = readAxis(source.x), y = readAxis(source.y);
  const length = Math.sqrt(x * x + y * y);
  if (length > 1) { x /= length; y /= length; }
  const held = [];
  for (let i = 0; i < MOVE_SLOT_COUNT; i++) held.push(Array.isArray(source.held) && source.held[i] === true);
  const command = {
    // "|| 0" đổi -0 thành 0: -0 qua JSON thành 0, máy gửi và máy nhận phải có cùng một số
    x: Math.round(x * AXIS_STEPS) / AXIS_STEPS || 0,
    y: Math.round(y * AXIS_STEPS) / AXIS_STEPS || 0,
    held,
    taps: Array.isArray(source.taps) ? PVP_TAP_ACTIONS.filter((action) => source.taps.includes(action)) : [],
  };
  if (Number.isInteger(source.switchTo) && source.switchTo >= 0 && source.switchTo < partySize) command.switchTo = source.switchTo;
  return command;
}
