// Gộp 5.836 tiếng hiệu ứng của pixelmon-battle (audio/sfx/<tên>.mp3) thành vài tệp lớn cho bản web vừa giới hạn 20.000 tệp.
// Tệp gộp là các mp3 nối liền; bảng { "<tên>": [tệp, vị trí byte, độ dài] } để trận lấy lại đúng đoạn của một tiếng
// (src/features/battle/pb/pb-sound-packs.js). Hàm thuần, không đọc tệp, để test được.

/**
 * @param {{ name: string, bytes: Uint8Array }[]} sounds  theo thứ tự muốn xếp (tên gần nhau thường dùng cùng nhau)
 * @param {number} pageBytes  cỡ tối đa của một tệp gộp (một tiếng lớn hơn thì nằm riêng một tệp)
 * @returns {{ pages: Buffer[], index: Record<string, [number, number, number]> }}
 */
export function packSounds(sounds, pageBytes) {
  const pages = [], index = {};
  let parts = [], size = 0;
  const closePage = () => {
    if (!parts.length) return;
    pages.push(Buffer.concat(parts));
    parts = [];
    size = 0;
  };
  for (const { name, bytes } of sounds) {
    if (size && size + bytes.length > pageBytes) closePage();
    index[name] = [pages.length, size, bytes.length];
    parts.push(bytes);
    size += bytes.length;
  }
  closePage();
  return { pages, index };
}
