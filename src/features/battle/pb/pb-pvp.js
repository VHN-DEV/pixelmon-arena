// Đấu PvP (với bạn, xếp hạng với người) bằng engine của pixelmon-battle: hai máy chạy cùng một trận theo lockstep (pvp-session.js),
// cùng seed, cùng hai đội và cùng lệnh từng nhịp. Ở đây: lệnh nhận từ máy kia qua bộ lọc (dữ liệu qua mạng không đáng tin, lệnh của
// mình cũng qua để hai máy có cùng một lệnh), và Math.random theo seed cho các mô-đun trận còn tung số ngẫu nhiên (field.js, pb-forms.js).

// mỗi nhịp mỗi bên tối đa chừng này lệnh (bấm nhanh hơn 60 lần mỗi giây là bất thường)
const MAX_INPUTS_PER_STEP = 8;
const MOVE_NAME_MAX_LENGTH = 40;
const STEER_DIRECTIONS = 8;   // 0 = đứng, 1–8 = tám hướng (pb-screen.js steer)
// lệnh không kèm gì: Guard, Dodge, nút Mega / Đổi dạng (form), vòng của Hoopa (rings), đầu hàng (forfeit)
const PLAIN_KINDS = new Set(['guard', 'dodge', 'form', 'rings', 'forfeit']);

/**
 * Lệnh một nhịp của một bên: chỉ giữ lệnh màn trận gửi được, đúng dạng.
 * @param {unknown} raw  mảng lệnh nhận được
 * @param {number} teamSize  số con của bên đó (đổi sang con không có là lệnh hỏng)
 * @returns {object[]}
 */
export function sanitizePbInputs(raw, teamSize) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_INPUTS_PER_STEP).map((input) => sanitizeInput(input, teamSize)).filter(Boolean);
}

function sanitizeInput(input, teamSize) {
  if (input === null || typeof input !== 'object') return null;
  const { kind } = input;
  if (PLAIN_KINDS.has(kind)) return { kind };
  if (kind === 'move' && typeof input.name === 'string' && input.name.length <= MOVE_NAME_MAX_LENGTH) {
    return input.cancel === true ? { kind, name: input.name, cancel: true } : { kind, name: input.name };
  }
  if (kind === 'switch' && Number.isInteger(input.to) && input.to >= 0 && input.to < teamSize) return { kind, to: input.to };
  if (kind === 'manual') return { kind, on: input.on === true };
  if (kind === 'steer' && Number.isInteger(input.dir) && input.dir >= 0 && input.dir <= STEER_DIRECTIONS) return { kind, dir: input.dir };
  return null;
}

/** Số ngẫu nhiên 0..1 theo seed (mulberry32): cùng seed thì hai máy ra cùng dãy số. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chạy fn với Math.random là random (null: Math.random thật). Trận chạy đồng bộ nên không mã nào khác gọi Math.random giữa chừng. */
export function runSeeded(random, fn) {
  if (!random) return fn();
  const realRandom = Math.random;
  Math.random = random;
  try {
    return fn();
  } finally {
    Math.random = realRandom;
  }
}
