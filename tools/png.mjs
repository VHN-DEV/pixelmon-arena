// Đọc/ghi PNG không cần thư viện, cho các tool trong thư mục này (ảnh 8 bit RGBA / RGB / xám, bảng màu 1/2/4/8 bit, không xen kẽ).
import fs from 'node:fs';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

export function readPng(file) {
  const buf = fs.readFileSync(file);
  let pos = 8, w, h, depth, ctype, plte, trns;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; assert.equal(data[12], 0, 'interlaced PNG'); }
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break; // some files carry extra bytes after it
    pos += 12 + len;
  }
  // bảng màu được phép ít hơn 8 bit (sprite shiny Gen 5 của Showdown dùng 4 bit); khi đó vài điểm ảnh chung một byte
  assert.ok(depth === 8 || (ctype === 3 && [1, 2, 4].includes(depth)), `${file}: bit depth ${depth}`);
  const bpp = { 6: 4, 2: 3, 3: 1, 0: 1 }[ctype];
  assert.ok(bpp, `${file}: colour type ${ctype}`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = Math.ceil(w * bpp * depth / 8), px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[y * stride + x] = (line[x] + pred) & 255;
    }
  }
  // ảnh RGB có tRNS: đúng một màu (3 số 16 bit) là trong suốt; ảnh xám (Unown Gen 5 của Showdown): một mức xám (1 số 16 bit)
  const transparentRgb = ctype === 2 && trns ? [trns.readUInt16BE(0), trns.readUInt16BE(2), trns.readUInt16BE(4)] : null;
  const transparentGray = ctype === 0 && trns ? trns.readUInt16BE(0) : null;
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    if (ctype === 6) px.copy(rgba, i * 4, i * 4, i * 4 + 4);
    else if (ctype === 2) {
      px.copy(rgba, i * 4, i * 3, i * 3 + 3);
      const isTransparent = transparentRgb && transparentRgb.every((value, channel) => px[i * 3 + channel] === value);
      rgba[i * 4 + 3] = isTransparent ? 0 : 255;
    }
    else if (ctype === 0) {
      rgba.fill(px[i], i * 4, i * 4 + 3);
      rgba[i * 4 + 3] = px[i] === transparentGray ? 0 : 255;
    }
    else {
      const y = Math.floor(i / w), bit = (i % w) * depth;
      const k = (px[y * stride + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
      plte.copy(rgba, i * 4, k * 3, k * 3 + 3); rgba[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255;
    }
  }
  return { w, h, rgba };
}

export function writePng(file, w, h, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
