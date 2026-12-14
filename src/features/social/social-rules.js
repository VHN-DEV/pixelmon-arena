// Luật của danh sách bạn bè dùng chung cho game và máy chủ (worker/social-hub.js): mã kết bạn, tin nhắn, sticker,
// lời mời đấu / trao đổi và cách nhận ra hai máy đang ở cùng một mạng.

export const FRIEND_CODE_LENGTH = 8;
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // bỏ O/0, I/1/L để đọc mã cho nhau không nhầm
const FRIEND_CODE_PATTERN = new RegExp(`^[${FRIEND_CODE_ALPHABET}]{${FRIEND_CODE_LENGTH}}$`);

export const MAX_FRIENDS = 100;
export const MAX_MESSAGE_CHARS = 200;
export const MAX_NAME_CHARS = 24;
export const KEPT_MESSAGES = 100;           // mỗi cặp bạn chỉ giữ chừng này tin gần nhất
export const MAX_WAITING_GIFTS = 20;        // quà chưa nhận của một người; đầy thì phải nhận bớt mới nhận thêm được
export const MAX_GIFT_PAYLOAD_CHARS = 24000;   // 6 Pokémon cỡ 2 KB mỗi con cùng vật phẩm và tiền
export const INVITE_KINDS = ['battle', 'trade'];
export const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;

// Sticker là ảnh động của Pokémon; chỉ gửi được loài trong danh sách này
export const STICKERS = [
  'pikachu', 'eevee', 'bulbasaur', 'charmander', 'squirtle', 'jigglypuff', 'snorlax', 'psyduck',
  'gengar', 'mew', 'togepi', 'piplup', 'lucario', 'sylveon', 'mimikyu', 'gardevoir',
];

// randomValues: FRIEND_CODE_LENGTH số ngẫu nhiên (crypto.getRandomValues)
export function createFriendCode(randomValues) {
  return Array.from(randomValues, (value) => FRIEND_CODE_ALPHABET[value % FRIEND_CODE_ALPHABET.length]).join('');
}

// Mã người chơi gõ vào: bỏ khoảng trắng và gạch nối, viết hoa; không đúng dạng thì ''
export function normalizeFriendCode(text) {
  const code = String(text ?? '').replace(/[\s-]/g, '').toUpperCase();
  return FRIEND_CODE_PATTERN.test(code) ? code : '';
}

// Tên hiện cho bạn bè: chỉ một dòng, bỏ ký tự điều khiển, cắt cho vừa
export function cleanName(text) {
  return String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_NAME_CHARS);
}

// Tin nhắn chữ: một dòng, bỏ ký tự điều khiển, gộp khoảng trắng, cắt về MAX_MESSAGE_CHARS; rỗng thì không gửi
export function cleanMessageText(text) {
  return String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE_CHARS);
}

// Tin hợp lệ { kind: 'text' | 'sticker', body } hoặc null
export function readMessage(kind, body) {
  if (kind === 'sticker') return STICKERS.includes(body) ? { kind, body } : null;
  if (kind !== 'text') return null;
  const text = cleanMessageText(body);
  return text ? { kind, body: text } : null;
}

// Khoá chung của một cặp người chơi, không phụ thuộc ai là người gửi
export function findPairKey(uidA, uidB) {
  return uidA < uidB ? `${uidA}|${uidB}` : `${uidB}|${uidA}`;
}

// Hai máy cùng một mạng (cùng Wi-Fi) ra Internet bằng cùng một địa chỉ IPv4 công khai. Với IPv6 mỗi máy có địa chỉ riêng
// nhưng chung 64 bit đầu của mạng nhà. Trả về '' nếu không đọc được địa chỉ.
export function findNetworkKey(ip) {
  const address = String(ip ?? '').trim().toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(address)) return address;
  const mappedIpv4 = address.match(/^::ffff:(\d{1,3}(\.\d{1,3}){3})$/);
  if (mappedIpv4) return mappedIpv4[1];
  if (!address.includes(':')) return '';
  const [head, tail = ''] = address.split('::');
  const headGroups = head ? head.split(':') : [];
  const tailGroups = tail ? tail.split(':') : [];
  const missing = address.includes('::') ? 8 - headGroups.length - tailGroups.length : 0;
  const groups = [...headGroups, ...Array(Math.max(0, missing)).fill('0'), ...tailGroups];
  if (groups.length !== 8 || !groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return '';
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':');
}
