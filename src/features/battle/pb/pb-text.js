// Chữ engine trận mới vẽ lên sân (bảng tên, câu thông báo, CHIẾN!, chữ khi bắt Pokémon) bằng tiếng Việt khi chơi tiếng Việt.
// Engine (của pixelmon-battle) vẽ chữ tiếng Anh thẳng lên canvas, nên bọc fillText/strokeText/measureText của chính context
// canvas sân: dịch câu trước khi vẽ (từ điển pb-text-vi.js) và đổi font, vì Rubik, Barlow Condensed và Press Start 2P của engine
// thiếu chữ có dấu. Chữ to dùng Nunito đậm nghiêng, chữ pixel nhỏ dùng Jersey 10 của pixelmon (lựa chọn đã duyệt).
// Đo chữ cũng qua bản dịch nên ô chữ, chỗ co chữ cho vừa của engine tính theo câu tiếng Việt.
import { EXACT_VI, STATS_VI, STAT_CHANGES_VI, STAT_CHIPS_VI, PATTERNS_VI } from './pb-text-vi.js';

const CACHE_LIMIT = 5000;   // số câu khác nhau giữ bản dịch (đồng hồ, % HP đổi liên tục nhưng ít), quá thì xoá làm lại
const FONT_DIR = 'assets/fonts/';
// bộ chữ Việt của Nunito (thiếu trong bản latin engine mang theo) và Nunito nghiêng; vùng mã theo Google Fonts
const VIETNAMESE_RANGE = 'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB';
const LATIN_RANGE = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const NUNITO_FACES = [
  ['nunito-vietnamese-wght-normal.woff2', 'normal', VIETNAMESE_RANGE],
  ['nunito-latin-wght-italic.woff2', 'italic', LATIN_RANGE],
  ['nunito-vietnamese-wght-italic.woff2', 'italic', VIETNAMESE_RANGE],
];
const TEXT_FONT = 'Nunito, sans-serif';
const PIXEL_FONT = '"Jersey 10", sans-serif';
const BEYOND_LATIN1 = /[^\x00-\xff]/;   // tên người chơi gõ có dấu: font engine không có, cũng đổi font
const STAT_CHIP = /^([A-Z]{3})([+-]\d+)$/;

const escapeRegExp = (text) => text.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const PATTERNS = PATTERNS_VI.map(([from, to]) => {
  const slots = [];
  const source = from.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? (slots.push(part), '(.+?)') : escapeRegExp(part))).join('');
  return { match: new RegExp(`^${source}$`), slots, to };
});
const STAT_CHANGES = Object.keys(STAT_CHANGES_VI).sort((a, b) => b.length - a.length);   // "HARSHLY FELL" trước "FELL"

let typeLabels = null;
// nhãn hệ trên bảng tên (ELECTRIC → ĐIỆN), theo tên hệ đã dịch của pixelmon
function typeLabelOf(text) {
  if (!typeLabels) {
    typeLabels = new Map(Object.entries(globalThis.PG?.TYPES || {}).map(([id, type]) => [id.toUpperCase(), type.name.toUpperCase()]));
  }
  return typeLabels.get(text) || null;
}

// "PIKACHU'S ATTACK AND SP. ATK ROSE SHARPLY!" → "TẤN CÔNG VÀ TẤN CÔNG ĐB CỦA PIKACHU TĂNG MẠNH!"
function statChangeOf(text) {
  const bang = text.endsWith('!') ? '!' : '';
  const body = bang ? text.slice(0, -1) : text;
  const change = STAT_CHANGES.find((key) => body.endsWith(` ${key}`));
  if (!change) return null;
  const head = body.slice(0, -change.length - 1);
  const cut = head.lastIndexOf('\'S ');
  const stats = (cut < 0 ? head : head.slice(cut + 3)).split(/, | AND | & /).map((stat) => STATS_VI[stat]);
  if (stats.includes(undefined)) return null;
  const list = stats.length > 1 ? `${stats.slice(0, -1).join(', ')} VÀ ${stats.at(-1)}` : stats[0];
  return `${list}${cut < 0 ? '' : ` CỦA ${head.slice(0, cut)}`} ${STAT_CHANGES_VI[change]}${bang}`;
}

function patternOf(text) {
  for (const { match, slots, to } of PATTERNS) {
    const found = match.exec(text);
    if (found) return slots.reduce((out, slot, i) => out.replace(`{${slot}}`, found[i + 1]), to);
  }
  return null;
}

/** Câu tiếng Việt cho một chuỗi engine vẽ, hoặc null khi giữ nguyên (tên riêng, số, đồng hồ, câu chưa có trong từ điển). */
export function translateEngineText(text) {
  if (!/[A-Za-z]/.test(text)) return null;
  if (Object.hasOwn(EXACT_VI, text)) return EXACT_VI[text];
  const chip = STAT_CHIP.exec(text);
  if (chip) return STAT_CHIPS_VI[chip[1]] ? `${STAT_CHIPS_VI[chip[1]]}${chip[2]}` : null;
  return typeLabelOf(text) || statChangeOf(text) || patternOf(text);
}

/** Font thay cho câu đã dịch: chữ pixel (Press Start 2P) sang Jersey 10, còn lại sang Nunito, giữ nghiêng, độ đậm, cỡ. */
export function vietnameseFontOf(font) {
  const size = /\d+(?:\.\d+)?px(?:\/\S+)?\s+/.exec(font);
  if (!size) return font;
  const families = font.slice(size.index + size[0].length);
  return font.slice(0, size.index + size[0].length) + (/\bPixel\b/.test(families) ? PIXEL_FONT : TEXT_FONT);
}

let fontsAdded = null;
/** Thêm Nunito chữ Việt và Nunito nghiêng vào trang (một lần), chờ tải xong để câu đầu tiên vẽ đúng font. Lỗi tải không chặn trận. */
export function loadVietnameseFonts() {
  if (globalThis.PG?.lang !== 'vi') return Promise.resolve();
  fontsAdded ||= Promise.all(NUNITO_FACES.map(([file, style, unicodeRange]) => {
    const face = new FontFace('Nunito', `url(${new URL(FONT_DIR + file, document.baseURI).href}) format("woff2")`, { style, weight: '200 1000', unicodeRange });
    document.fonts.add(face);
    return face.load();
  })).catch((error) => console.warn('Vietnamese battle fonts failed to load; the battle uses fallback fonts.', error));
  return fontsAdded;
}

/** Bọc context canvas sân để vẽ chữ tiếng Việt; không làm gì khi chơi tiếng Anh. */
export function attachEngineText(ctx) {
  if (globalThis.PG?.lang !== 'vi') return;
  const translated = new Map();
  const fonts = new Map();
  const translate = (text) => {
    let vi = translated.get(text);
    if (vi !== undefined) return vi;
    if (translated.size > CACHE_LIMIT) translated.clear();
    vi = translateEngineText(text);
    if (!vi && BEYOND_LATIN1.test(text)) vi = text;
    translated.set(text, vi);
    return vi;
  };
  for (const method of ['fillText', 'strokeText', 'measureText']) {
    const raw = ctx[method];
    ctx[method] = function (text, ...rest) {
      const vi = typeof text === 'string' ? translate(text) : null;
      if (!vi) return raw.call(this, text, ...rest);
      const font = this.font;
      if (!fonts.has(font)) fonts.set(font, vietnameseFontOf(font));
      this.font = fonts.get(font);
      try {
        return raw.call(this, vi, ...rest);
      } finally {
        this.font = font;
      }
    };
  }
}
