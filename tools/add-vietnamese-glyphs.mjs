// Thêm các chữ tiếng Việt còn thiếu vào hai font pixel của game (Jersey 10 cho chữ thường, Jersey 15 cho tiêu đề).
// Font gốc là bản TTF mới nhất của github.com/scfried/soft-type-jersey (SIL OFL 1.1, không có Reserved Font Name
// nên bản sửa được giữ tên), để ở tools/font-source. Font gốc chỉ có dấu sắc, huyền, ngã, mũ và trăng nên trình duyệt
// vẽ các chữ như ả, ạ, ơ, ư, ấ bằng một font khác, chữ trông lệch hẳn so với phần còn lại.
// Tool vẽ mỗi chữ còn thiếu trên đúng lưới pixel của font: thân chữ và các dấu đã có lấy nguyên từ chính font,
// chỉ dấu hỏi, dấu nặng và cái móc của ơ/ư là vẽ tay trong FONTS bên dưới.
// Kết quả ghi đè public/assets/fonts/jersey-10.woff2 và jersey-15.woff2 (CSS không phải đổi).
// Chạy từ thư mục gốc: node tools/add-vietnamese-glyphs.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'tools/font-source');
const OUTPUT_DIR = path.join(ROOT, 'public/assets/fonts');

// Mọi chữ cái có dấu của tiếng Việt (chữ thường; chữ hoa lấy bằng toUpperCase)
const VIETNAMESE_LETTERS = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';

// Dấu ghép Unicode, có được khi tách một chữ bằng normalize('NFD')
const GRAVE = '̀';
const ACUTE = '́';
const CIRCUMFLEX = '̂';
const TILDE = '̃';
const BREVE = '̆';
const HOOK = '̉';
const HORN = '̛';
const DOT_BELOW = '̣';
const TONES = [GRAVE, ACUTE, TILDE, HOOK, DOT_BELOW];

// Font gốc làm sẵn chữ có dấu mũ / trăng (â, ă, ê, ô), nên chữ có thêm dấu thanh chỉ việc đặt dấu thanh chồng lên trên
const STACKING_MODIFIERS = [CIRCUMFLEX, BREVE];

// Dấu hỏi và dấu nặng vẽ tay theo nét của từng font: '#' là một pixel, hàng trên cùng viết trước.
// horn là cái móc của ơ/ư, tính bằng [cột, hàng] lệch sang phải / lên trên so với góc trên bên phải của thân chữ.
// stackShift: dấu thanh đặt chồng trên dấu mũ / trăng lệch sang phải bấy nhiêu pixel như cách viết tiếng Việt.
const FONTS = [
  {
    source: 'Jersey10-Regular.ttf',
    output: 'jersey-10.woff2',
    hook: { lower: ['###', '..#', '.#.'], upper: ['###', '..#', '.#.'] },
    dotBelow: ['##', '##'],
    horn: [[1, 1], [1, 2], [2, 2]],
    stackShift: 2,
  },
  {
    source: 'Jersey15-Regular.ttf',
    output: 'jersey-15.woff2',
    hook: { lower: ['###.', '..##', '.##.', '.##.'], upper: ['###.', '..##', '.##.', '.##.'] },
    dotBelow: ['###', '###', '###'],
    horn: [[1, 1], [2, 1], [1, 2], [2, 2], [2, 3], [3, 3]],
    stackShift: 3,
  },
];

// Chữ dùng để đo chiều cao: đỉnh chữ thường (không tính dấu) và đỉnh chữ hoa
const LOWERCASE_REFERENCE = 'x';
const UPPERCASE_REFERENCE = 'H';
// Dấu thanh lấy từ chữ a có dấu của font gốc
const TONE_SOURCES = { [GRAVE]: 'à', [ACUTE]: 'á', [TILDE]: 'ã' };
// Một hàng trống giữa chân chữ và dấu nặng
const DOT_BELOW_GAP_ROWS = 1;
// Dấu ngã chồng trên dấu mũ cần thêm một hàng trống để hai dấu không dính nhau
const STACKED_TILDE_GAP_ROWS = 1;

// ---------- đọc TTF ----------

function readFont(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const tables = {};
  const tableCount = view.getUint16(4);
  for (let i = 0; i < tableCount; i++) {
    const recordAt = 12 + i * 16;
    const tag = buffer.toString('latin1', recordAt, recordAt + 4);
    const offset = view.getUint32(recordAt + 8), length = view.getUint32(recordAt + 12);
    tables[tag] = buffer.subarray(offset, offset + length);
  }
  const tableView = (tag) => new DataView(tables[tag].buffer, tables[tag].byteOffset, tables[tag].byteLength);
  const isLongLoca = tableView('head').getInt16(50) === 1;
  const glyphCount = tableView('maxp').getUint16(4);
  const locaView = tableView('loca');
  const loca = [];
  for (let i = 0; i <= glyphCount; i++) loca.push(isLongLoca ? locaView.getUint32(i * 4) : locaView.getUint16(i * 2) * 2);
  const metricCount = tableView('hhea').getUint16(34);
  const advances = [];
  for (let i = 0; i < glyphCount; i++) advances.push(tableView('hmtx').getUint16(Math.min(i, metricCount - 1) * 4));
  return { tables, tableView, glyphCount, metricCount, loca, advances, cmap: readCmap(tableView('cmap')) };
}

function readCmap(view) {
  const map = new Map();
  const subtableCount = view.getUint16(2);
  for (let i = 0; i < subtableCount; i++) {
    const at = view.getUint32(4 + i * 8 + 4);
    if (view.getUint16(at) !== 4) continue;
    const segmentCount = view.getUint16(at + 6) / 2;
    const endCodes = at + 14, startCodes = endCodes + segmentCount * 2 + 2;
    const deltas = startCodes + segmentCount * 2, rangeOffsets = deltas + segmentCount * 2;
    for (let segment = 0; segment < segmentCount; segment++) {
      const start = view.getUint16(startCodes + segment * 2), end = view.getUint16(endCodes + segment * 2);
      const delta = view.getInt16(deltas + segment * 2), rangeOffset = view.getUint16(rangeOffsets + segment * 2);
      for (let code = start; code <= end && code !== 0xffff; code++) {
        let glyph = rangeOffset ? view.getUint16(rangeOffsets + segment * 2 + rangeOffset + (code - start) * 2) : code;
        if (glyph) glyph = (glyph + delta) & 0xffff;
        if (glyph) map.set(code, glyph);
      }
    }
  }
  assert.ok(map.size, 'font has no format 4 cmap');
  return map;
}

// Đường viền của một glyph (mỗi đường là mảng điểm [x, y]); glyph ghép được gộp từ các glyph con
function glyphContours(font, glyph, offsetX = 0, offsetY = 0) {
  const glyf = font.tableView('glyf');
  const start = font.loca[glyph];
  if (start === font.loca[glyph + 1]) return [];
  const contourCount = glyf.getInt16(start);
  if (contourCount < 0) {
    const contours = [];
    let at = start + 10, flags;
    do {
      flags = glyf.getUint16(at);
      const part = glyf.getUint16(at + 2);
      const areWords = Boolean(flags & 1);
      const dx = areWords ? glyf.getInt16(at + 4) : glyf.getInt8(at + 4);
      const dy = areWords ? glyf.getInt16(at + 6) : glyf.getInt8(at + 5);
      assert.ok(!(flags & 0xc8), 'scaled glyph components are not supported');
      contours.push(...glyphContours(font, part, offsetX + dx, offsetY + dy));
      at += areWords ? 8 : 6;
    } while (flags & 0x20);
    return contours;
  }
  const endPoints = [];
  for (let i = 0; i < contourCount; i++) endPoints.push(glyf.getUint16(start + 10 + i * 2));
  const pointCount = endPoints[contourCount - 1] + 1;
  let at = start + 10 + contourCount * 2;
  at += 2 + glyf.getUint16(at);
  const flags = [];
  while (flags.length < pointCount) {
    const flag = glyf.getUint8(at++);
    flags.push(flag);
    if (flag & 8) for (let repeat = glyf.getUint8(at++); repeat > 0; repeat--) flags.push(flag);
  }
  const coordinates = { x: [], y: [] };
  for (const [axis, shortBit, sameBit] of [['x', 2, 16], ['y', 4, 32]]) {
    let value = 0;
    for (const flag of flags) {
      if (flag & shortBit) value += flag & sameBit ? glyf.getUint8(at++) : -glyf.getUint8(at++);
      else if (!(flag & sameBit)) { value += glyf.getInt16(at); at += 2; }
      coordinates[axis].push(value);
    }
  }
  assert.ok(flags.every((flag) => flag & 1), 'pixel fonts only have straight edges');
  const contours = [];
  let first = 0;
  for (const last of endPoints) {
    const points = [];
    for (let i = first; i <= last; i++) points.push([coordinates.x[i] + offsetX, coordinates.y[i] + offsetY]);
    contours.push(points);
    first = last + 1;
  }
  return contours;
}

// ---------- glyph thành ô pixel và ngược lại ----------
// Một chữ là tập các ô "cột,hàng"; hàng 0 nằm ngay trên đường chân chữ, hàng âm là phần đuôi dưới chân chữ.

const pixelKey = (column, row) => `${column},${row}`;
const pixelList = (pixels) => [...pixels].map((key) => key.split(',').map(Number));

function isInside(contours, x, y) {
  let winding = 0;
  for (const points of contours) {
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y) === (y2 <= y)) continue;
      if (x1 + ((y - y1) * (x2 - x1)) / (y2 - y1) > x) winding += y2 > y1 ? 1 : -1;
    }
  }
  return winding !== 0;
}

function glyphPixels(font, glyph, pixelSize) {
  const contours = glyphContours(font, glyph);
  const pixels = new Set();
  const points = contours.flat();
  if (!points.length) return pixels;
  assert.ok(points.every(([x, y]) => x % pixelSize === 0 && y % pixelSize === 0), `glyph ${glyph} is off the pixel grid`);
  const columns = points.map(([x]) => x / pixelSize), rows = points.map(([, y]) => y / pixelSize);
  for (let row = Math.min(...rows); row < Math.max(...rows); row++) {
    for (let column = Math.min(...columns); column < Math.max(...columns); column++) {
      if (isInside(contours, (column + 0.5) * pixelSize, (row + 0.5) * pixelSize)) pixels.add(pixelKey(column, row));
    }
  }
  return pixels;
}

// Khung bao của một nhóm ô: tâm theo chiều ngang (tính cả bề rộng ô) và hàng thấp nhất / cao nhất
function measure(pixels) {
  const list = pixelList(pixels);
  const columns = list.map(([column]) => column), rows = list.map(([, row]) => row);
  const left = Math.min(...columns), right = Math.max(...columns);
  return { left, right, bottom: Math.min(...rows), top: Math.max(...rows), center: (left + right + 1) / 2, width: right - left + 1 };
}

const pixelsWhere = (pixels, keep) => new Set([...pixels].filter((key) => keep(...key.split(',').map(Number))));

// Dấu vẽ tay dạng chuỗi thành tập ô, hàng dưới cùng là hàng 0
function shapeFromRows(rows) {
  const pixels = new Set();
  rows.forEach((line, index) => [...line].forEach((cell, column) => { if (cell === '#') pixels.add(pixelKey(column, rows.length - 1 - index)); }));
  return pixels;
}

// Đặt một dấu vào chữ: dấu được dời để tâm ngang trùng center và hàng thấp nhất của dấu nằm ở bottom
function placeMark(target, mark, center, bottom) {
  const size = measure(mark);
  const shiftColumns = Math.round(center - size.width / 2) - size.left, shiftRows = bottom - size.bottom;
  for (const [column, row] of pixelList(mark)) target.add(pixelKey(column + shiftColumns, row + shiftRows));
}

// Ô pixel thành các hình chữ nhật: gộp ô liền nhau trên một hàng, rồi gộp các hàng giống hệt nhau nằm chồng lên nhau
function pixelsToRectangles(pixels) {
  const byRow = new Map();
  for (const [column, row] of pixelList(pixels)) {
    if (!byRow.has(row)) byRow.set(row, []);
    byRow.get(row).push(column);
  }
  const rectangles = [];
  const openRuns = new Map();
  for (const row of [...byRow.keys()].sort((a, b) => a - b)) {
    const columns = byRow.get(row).sort((a, b) => a - b);
    const runs = [];
    for (const column of columns) {
      const last = runs[runs.length - 1];
      if (last && column === last.right + 1) last.right = column;
      else runs.push({ left: column, right: column });
    }
    for (const run of runs) {
      const key = `${run.left},${run.right}`;
      const open = openRuns.get(key);
      if (open && open.top === row - 1) open.top = row;
      else {
        const rectangle = { left: run.left, right: run.right, bottom: row, top: row };
        rectangles.push(rectangle);
        openRuns.set(key, rectangle);
      }
    }
  }
  return rectangles;
}

// ---------- ghép chữ ----------

function findGlyph(font, letter) {
  const glyph = font.cmap.get(letter.codePointAt(0));
  assert.ok(glyph, `the font has no ${letter}`);
  return glyph;
}

function composeLetter(font, config, letter, metrics) {
  const [base, ...marks] = [...letter.normalize('NFD')];
  const isUpper = base !== base.toLowerCase();
  const caseKey = isUpper ? 'upper' : 'lower';
  const letterTop = metrics.top[caseKey];
  const modifier = marks.find((mark) => !TONES.includes(mark));
  const tone = marks.find((mark) => TONES.includes(mark));
  const isStacked = STACKING_MODIFIERS.includes(modifier);

  // Thân chữ: chữ có dấu mũ / trăng lấy nguyên từ font, còn lại bỏ hết phần trên đỉnh chữ (chấm của chữ i)
  const startGlyph = findGlyph(font, isStacked ? (base + modifier).normalize('NFC') : base);
  const pixels = isStacked ? glyphPixels(font, startGlyph, metrics.pixelSize)
    : pixelsWhere(glyphPixels(font, startGlyph, metrics.pixelSize), (column, row) => row <= letterTop);
  let advanceColumns = font.advances[startGlyph] / metrics.pixelSize;

  if (modifier === HORN) {
    // móc mọc ra từ hàng cao nhất mà thân chữ chạm tới cột ngoài cùng bên phải; chữ rộng thêm cho móc khỏi chạm chữ sau
    const body = measure(pixels);
    const anchorRow = Math.max(...pixelList(pixels).filter(([column]) => column === body.right).map(([, row]) => row));
    for (const [dx, dy] of config.horn) pixels.add(pixelKey(body.right + dx, anchorRow + dy));
    advanceColumns = Math.max(advanceColumns, measure(pixels).right + 2);
  }

  // Vị trí dấu thanh của chữ này: lấy theo dấu sắc của chính chữ đó trong font gốc (á, é, í, ó, ú, ý và chữ hoa)
  const acute = measure(pixelsWhere(glyphPixels(font, findGlyph(font, (base + ACUTE).normalize('NFC')), metrics.pixelSize), (column, row) => row > letterTop));

  if (tone === DOT_BELOW) {
    const dot = shapeFromRows(config.dotBelow);
    const dotSize = measure(dot);
    const dotLeft = Math.round(acute.center - dotSize.width / 2);
    // dấu nặng nằm dưới phần thấp nhất của thân chữ ngay trên nó (chữ y có đuôi nên dấu xuống thấp hơn)
    const lowestRows = pixelList(pixels).filter(([column]) => column >= dotLeft && column < dotLeft + dotSize.width).map(([, row]) => row);
    const dotTop = Math.min(0, ...lowestRows) - DOT_BELOW_GAP_ROWS - 1;
    placeMark(pixels, dot, acute.center, dotTop - dotSize.top + dotSize.bottom);
  } else if (tone && isStacked) {
    // dấu thanh chồng trên dấu mũ / trăng: dùng cỡ dấu của chữ thường cho đỡ cao, ngã thì bỏ hai đuôi một pixel
    const modifierMark = measure(pixelsWhere(pixels, (column, row) => row > letterTop));
    const toneMark = toneShape(font, config, tone, 'lower', metrics);
    const mark = tone === TILDE ? pixelsWhere(toneMark, (column, row) => pixelList(toneMark).filter(([, r]) => r === row).length > 1) : toneMark;
    const gapRows = tone === TILDE ? STACKED_TILDE_GAP_ROWS : 0;
    const center = modifierMark.center + (tone === TILDE ? 0 : config.stackShift);
    placeMark(pixels, mark, center, modifierMark.top + 1 + gapRows);
  } else if (tone) {
    const bottom = tone === TILDE ? metrics.tildeBottom[caseKey] : acute.bottom;
    placeMark(pixels, toneShape(font, config, tone, caseKey, metrics), acute.center, bottom);
  }
  return { pixels, advance: advanceColumns * metrics.pixelSize };
}

function toneShape(font, config, tone, caseKey, metrics) {
  if (tone === HOOK) return shapeFromRows(config.hook[caseKey]);
  const source = caseKey === 'upper' ? TONE_SOURCES[tone].toUpperCase() : TONE_SOURCES[tone];
  return pixelsWhere(glyphPixels(font, findGlyph(font, source), metrics.pixelSize), (column, row) => row > metrics.top[caseKey]);
}

function measureFont(font) {
  // cạnh pixel: ước chung lớn nhất của mọi toạ độ trong vài chữ thường gặp
  const greatestDivisor = (a, b) => (b ? greatestDivisor(b, a % b) : a);
  const coordinates = [...'aoHx.'].flatMap((letter) => glyphContours(font, findGlyph(font, letter)).flat(2));
  const pixelSize = coordinates.map(Math.abs).reduce(greatestDivisor);
  const top = {
    lower: measure(glyphPixels(font, findGlyph(font, LOWERCASE_REFERENCE), pixelSize)).top,
    upper: measure(glyphPixels(font, findGlyph(font, UPPERCASE_REFERENCE), pixelSize)).top,
  };
  const tildeBottom = {};
  for (const [caseKey, letter] of [['lower', 'ã'], ['upper', 'Ã']]) {
    tildeBottom[caseKey] = measure(pixelsWhere(glyphPixels(font, findGlyph(font, letter), pixelSize), (column, row) => row > top[caseKey])).bottom;
  }
  return { pixelSize, top, tildeBottom };
}

// ---------- ghi TTF ----------

function encodeSimpleGlyph(rectangles, pixelSize) {
  // mỗi hình chữ nhật là một đường viền 4 điểm theo chiều kim đồng hồ (đường viền ngoài của TrueType)
  const points = rectangles.flatMap(({ left, right, bottom, top }) => {
    const x0 = left * pixelSize, x1 = (right + 1) * pixelSize, y0 = bottom * pixelSize, y1 = (top + 1) * pixelSize;
    return [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
  });
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const headerSize = 10 + rectangles.length * 2 + 2;
  const data = Buffer.alloc(headerSize + points.length * 5);
  data.writeInt16BE(rectangles.length, 0);
  data.writeInt16BE(Math.min(...xs), 2);
  data.writeInt16BE(Math.min(...ys), 4);
  data.writeInt16BE(Math.max(...xs), 6);
  data.writeInt16BE(Math.max(...ys), 8);
  rectangles.forEach((rectangle, index) => data.writeUInt16BE(index * 4 + 3, 10 + index * 2));
  data.writeUInt16BE(0, headerSize - 2);
  const ON_CURVE = 1;
  let at = headerSize;
  for (let i = 0; i < points.length; i++) data.writeUInt8(ON_CURVE, at++);
  let previous = 0;
  for (const x of xs) { data.writeInt16BE(x - previous, at); at += 2; previous = x; }
  previous = 0;
  for (const y of ys) { data.writeInt16BE(y - previous, at); at += 2; previous = y; }
  return { data, xMin: Math.min(...xs), yMin: Math.min(...ys), xMax: Math.max(...xs), yMax: Math.max(...ys), pointCount: points.length, contourCount: rectangles.length };
}

// cmap định dạng 4 (mọi chữ trong font đều nằm trong vùng 0000-FFFF): mỗi đoạn là các mã liền nhau có glyph liền nhau
function buildCmap(map) {
  const codes = [...map.keys()].sort((a, b) => a - b);
  assert.ok(codes.every((code) => code < 0xffff), 'characters outside the BMP are not supported');
  const segments = [];
  for (const code of codes) {
    const last = segments[segments.length - 1];
    if (last && code === last.end + 1 && map.get(code) === map.get(last.end) + 1) last.end = code;
    else segments.push({ start: code, end: code, delta: map.get(code) - code });
  }
  segments.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const segmentCount = segments.length;
  const searchRange = 2 ** Math.floor(Math.log2(segmentCount)) * 2;
  const subtable = Buffer.alloc(16 + segmentCount * 8);
  subtable.writeUInt16BE(4, 0);
  subtable.writeUInt16BE(subtable.length, 2);
  subtable.writeUInt16BE(segmentCount * 2, 6);
  subtable.writeUInt16BE(searchRange, 8);
  subtable.writeUInt16BE(Math.floor(Math.log2(segmentCount)), 10);
  subtable.writeUInt16BE(segmentCount * 2 - searchRange, 12);
  segments.forEach((segment, index) => {
    subtable.writeUInt16BE(segment.end, 14 + index * 2);
    subtable.writeUInt16BE(segment.start, 16 + segmentCount * 2 + index * 2);
    subtable.writeUInt16BE(segment.delta & 0xffff, 16 + segmentCount * 4 + index * 2);
  });
  // hai bản ghi Unicode (nền 0 / 3) cùng trỏ vào một bảng con
  const header = Buffer.alloc(20);
  header.writeUInt16BE(2, 2);
  for (const [index, platform, encoding] of [[0, 0, 3], [1, 3, 1]]) {
    header.writeUInt16BE(platform, 4 + index * 8);
    header.writeUInt16BE(encoding, 6 + index * 8);
    header.writeUInt32BE(header.length, 8 + index * 8);
  }
  return Buffer.concat([header, subtable]);
}

const padToFour = (buffer) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4)]);

function tableChecksum(buffer) {
  const padded = padToFour(buffer);
  let sum = 0;
  for (let at = 0; at < padded.length; at += 4) sum = (sum + padded.readUInt32BE(at)) >>> 0;
  return sum;
}

function addGlyphs(font, newGlyphs, pixelSize) {
  assert.equal(font.metricCount, font.glyphCount, 'every glyph must have its own advance width');
  const encoded = newGlyphs.map((glyph) => ({ ...glyph, ...encodeSimpleGlyph(pixelsToRectangles(glyph.pixels), pixelSize) }));
  const tables = { ...font.tables };
  const totalGlyphs = font.glyphCount + encoded.length;

  // glyf và loca (loca ghi dạng 4 byte cho đơn giản)
  const glyphData = [font.tables.glyf.subarray(0, font.loca[font.glyphCount]), ...encoded.map((glyph) => padToFour(glyph.data))];
  tables.glyf = Buffer.concat(glyphData);
  const loca = Buffer.alloc((totalGlyphs + 1) * 4);
  font.loca.forEach((offset, index) => loca.writeUInt32BE(offset, index * 4));
  let offset = font.loca[font.glyphCount];
  encoded.forEach((glyph, index) => { offset += padToFour(glyph.data).length; loca.writeUInt32BE(offset, (font.glyphCount + index + 1) * 4); });
  tables.loca = loca;

  const metrics = Buffer.alloc(encoded.length * 4);
  encoded.forEach((glyph, index) => { metrics.writeUInt16BE(glyph.advance, index * 4); metrics.writeInt16BE(glyph.xMin, index * 4 + 2); });
  tables.hmtx = Buffer.concat([font.tables.hmtx, metrics]);

  tables.head = Buffer.from(font.tables.head);
  tables.head.writeInt16BE(1, 50);
  tables.head.writeInt16BE(Math.min(tables.head.readInt16BE(36), ...encoded.map((glyph) => glyph.xMin)), 36);
  tables.head.writeInt16BE(Math.min(tables.head.readInt16BE(38), ...encoded.map((glyph) => glyph.yMin)), 38);
  tables.head.writeInt16BE(Math.max(tables.head.readInt16BE(40), ...encoded.map((glyph) => glyph.xMax)), 40);
  tables.head.writeInt16BE(Math.max(tables.head.readInt16BE(42), ...encoded.map((glyph) => glyph.yMax)), 42);

  tables.hhea = Buffer.from(font.tables.hhea);
  tables.hhea.writeUInt16BE(Math.max(tables.hhea.readUInt16BE(10), ...encoded.map((glyph) => glyph.advance)), 10);
  tables.hhea.writeInt16BE(Math.min(tables.hhea.readInt16BE(12), ...encoded.map((glyph) => glyph.xMin)), 12);
  tables.hhea.writeInt16BE(Math.min(tables.hhea.readInt16BE(14), ...encoded.map((glyph) => glyph.advance - glyph.xMax)), 14);
  tables.hhea.writeInt16BE(Math.max(tables.hhea.readInt16BE(16), ...encoded.map((glyph) => glyph.xMax)), 16);
  tables.hhea.writeUInt16BE(totalGlyphs, 34);

  tables.maxp = Buffer.from(font.tables.maxp);
  tables.maxp.writeUInt16BE(totalGlyphs, 4);
  tables.maxp.writeUInt16BE(Math.max(tables.maxp.readUInt16BE(6), ...encoded.map((glyph) => glyph.pointCount)), 6);
  tables.maxp.writeUInt16BE(Math.max(tables.maxp.readUInt16BE(8), ...encoded.map((glyph) => glyph.contourCount)), 8);

  const cmap = new Map(font.cmap);
  encoded.forEach((glyph, index) => cmap.set(glyph.codePoint, font.glyphCount + index));
  tables.cmap = buildCmap(cmap);

  // post bản 3: bỏ tên glyph (web không cần), khỏi phải đặt tên cho các glyph mới
  tables.post = Buffer.from(font.tables.post.subarray(0, 32));
  tables.post.writeUInt32BE(0x00030000, 0);

  // OS/2: chữ cuối cùng có trong font và bit "Latin Extended Additional" (khối chữ Việt) của ulUnicodeRange1
  const LATIN_EXTENDED_ADDITIONAL_BIT = 29;
  tables['OS/2'] = Buffer.from(font.tables['OS/2']);
  tables['OS/2'].writeUInt16BE(Math.max(...cmap.keys()), 66);
  tables['OS/2'].writeUInt32BE((tables['OS/2'].readUInt32BE(42) | (1 << LATIN_EXTENDED_ADDITIONAL_BIT)) >>> 0, 42);
  return writeSfnt(tables);
}

function writeSfnt(tables) {
  const tags = Object.keys(tables).sort();
  const headerSize = 12 + tags.length * 16;
  const header = Buffer.alloc(headerSize);
  const entrySelector = Math.floor(Math.log2(tags.length));
  header.writeUInt32BE(0x00010000, 0);
  header.writeUInt16BE(tags.length, 4);
  header.writeUInt16BE(2 ** entrySelector * 16, 6);
  header.writeUInt16BE(entrySelector, 8);
  header.writeUInt16BE(tags.length * 16 - 2 ** entrySelector * 16, 10);
  tables.head.writeUInt32BE(0, 8);
  let offset = headerSize;
  tags.forEach((tag, index) => {
    const at = 12 + index * 16;
    header.write(tag, at, 'latin1');
    header.writeUInt32BE(tableChecksum(tables[tag]), at + 4);
    header.writeUInt32BE(offset, at + 8);
    header.writeUInt32BE(tables[tag].length, at + 12);
    offset += padToFour(tables[tag]).length;
  });
  const font = Buffer.concat([header, ...tags.map((tag) => padToFour(tables[tag]))]);
  // checkSumAdjustment của bảng head: theo đặc tả là 0xB1B0AFBA trừ tổng kiểm của cả file
  const CHECKSUM_MAGIC = 0xb1b0afba;
  const headOffset = header.readUInt32BE(12 + tags.indexOf('head') * 16 + 8);
  const checksumAdjustment = (CHECKSUM_MAGIC - tableChecksum(font)) >>> 0;
  font.writeUInt32BE(checksumAdjustment, headOffset + 8);
  tables.head.writeUInt32BE(checksumAdjustment, 8);
  return { font, tables, tags };
}

// ---------- WOFF2 ----------
// Không dùng phép biến đổi glyf/loca của WOFF2 (loại 3 = giữ nguyên), chỉ nén brotli cả khối bảng.
// Thứ tự bảng trong khối nén theo thư mục bảng; loca đặt ngay sau glyf như bộ mã hoá chuẩn của Google.
const WOFF2_KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep'];
const WOFF2_ARBITRARY_TAG = 63;
const WOFF2_NULL_TRANSFORM_FOR_GLYF = 3 << 6;

function encodeBase128(value) {
  const bytes = [value & 0x7f];
  for (value = Math.floor(value / 128); value > 0; value = Math.floor(value / 128)) bytes.unshift((value & 0x7f) | 0x80);
  return Buffer.from(bytes);
}

function writeWoff2({ font, tables, tags }) {
  const order = tags.filter((tag) => tag !== 'loca');
  if (tags.includes('loca')) order.splice(order.indexOf('glyf') + 1, 0, 'loca');
  const directory = Buffer.concat(order.map((tag) => {
    const knownIndex = WOFF2_KNOWN_TAGS.indexOf(tag);
    const transform = tag === 'glyf' || tag === 'loca' ? WOFF2_NULL_TRANSFORM_FOR_GLYF : 0;
    const flags = Buffer.from([(knownIndex >= 0 ? knownIndex : WOFF2_ARBITRARY_TAG) | transform]);
    const tagBytes = knownIndex >= 0 ? Buffer.alloc(0) : Buffer.from(tag, 'latin1');
    return Buffer.concat([flags, tagBytes, encodeBase128(tables[tag].length)]);
  }));
  const compressed = zlib.brotliCompressSync(Buffer.concat(order.map((tag) => tables[tag])), {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: zlib.constants.BROTLI_MAX_QUALITY, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT },
  });
  const WOFF2_HEADER_SIZE = 48;
  const header = Buffer.alloc(WOFF2_HEADER_SIZE);
  const body = padToFour(Buffer.concat([directory, compressed]));
  header.write('wOF2', 0, 'latin1');
  header.writeUInt32BE(0x00010000, 4);
  header.writeUInt32BE(WOFF2_HEADER_SIZE + body.length, 8);
  header.writeUInt16BE(order.length, 12);
  header.writeUInt32BE(font.length, 16);
  header.writeUInt32BE(compressed.length, 20);
  header.writeUInt16BE(1, 24);
  return Buffer.concat([header, body]);
}

// ---------- chạy ----------

for (const config of FONTS) {
  const font = readFont(fs.readFileSync(path.join(SOURCE_DIR, config.source)));
  const metrics = measureFont(font);
  const letters = [...VIETNAMESE_LETTERS, ...VIETNAMESE_LETTERS.toUpperCase()];
  const missing = letters.filter((letter) => !font.cmap.has(letter.codePointAt(0)));
  const newGlyphs = missing.map((letter) => ({ codePoint: letter.codePointAt(0), ...composeLetter(font, config, letter, metrics) }));
  const sfnt = addGlyphs(font, newGlyphs, metrics.pixelSize);
  // đọc lại font vừa ghi: mọi chữ tiếng Việt phải trỏ tới một glyph, chữ cũ giữ nguyên glyph cũ
  const written = readFont(sfnt.font);
  assert.equal(written.glyphCount, font.glyphCount + newGlyphs.length);
  for (const letter of letters) assert.ok(written.cmap.get(letter.codePointAt(0)), `${letter} is not mapped`);
  for (const [code, glyph] of font.cmap) assert.equal(written.cmap.get(code), glyph);
  const woff2 = writeWoff2(sfnt);
  fs.writeFileSync(path.join(OUTPUT_DIR, config.output), woff2);
  console.log(`${config.output}: +${missing.length} letters (${missing.join('')}), ${woff2.length} bytes`);
}
