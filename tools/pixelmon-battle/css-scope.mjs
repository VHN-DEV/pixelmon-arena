// CSS của pixelmon-battle -> CSS cho màn trận của pixelmon, nằm trong một shadow root để hai bộ CSS không đè nhau.
// Trang của pixelmon-battle gắn lớp và biến lên <html data-look> và <body class="myfight…" data-screen>; trong shadow root
// không có hai thẻ đó nên màn trận dựng hai khung thay thế (pb-screen.js): .pb-html thay <html> (và :root), .pb-body thay <body>.
// @font-face không có tác dụng trong shadow root (trình duyệt chỉ nhận font khai báo ở tài liệu chính) nên được tách riêng.
// Chỉ đổi phần bộ chọn của mỗi rule; khai báo bên trong giữ nguyên.

const ROOT_SELECTOR = '.pb-html';
const BODY_SELECTOR = '.pb-body';
// @-rule mà bên trong là các rule có bộ chọn (còn lại: @keyframes, @font-face... bên trong không phải bộ chọn)
const RULE_GROUPS = /^@(media|supports|container|layer|document|scope)\b/i;

export function scopeSelector(selector) {
  return selector
    .replace(/:root\b/g, ROOT_SELECTOR)
    .replace(/(^|[\s,>+~(])html\b/g, `$1${ROOT_SELECTOR}`)
    .replace(/(^|[\s,>+~(])body\b/g, `$1${BODY_SELECTOR}`);
}

/**
 * @param {string} css
 * @returns {{ css: string, fontFaces: string }} css đã đổi bộ chọn (không còn @font-face), và các @font-face tách ra
 */
export function scopeForShadowRoot(css) {
  let output = '';
  let fontFaces = '';
  // mỗi khối đang mở: 'rules' (bên trong là rule có bộ chọn), 'other' (khai báo, khung hình động...), 'font' (@font-face)
  const blocks = [];
  let prelude = '';
  let index = 0;
  const inRules = () => blocks.length === 0 || blocks[blocks.length - 1] === 'rules';
  const write = (text) => {
    if (blocks.includes('font')) fontFaces += text;
    else output += text;
  };
  while (index < css.length) {
    const char = css[index];
    // chú thích và chuỗi chép nguyên (dấu ngoặc trong đó không phải khối)
    if (char === '/' && css[index + 1] === '*') {
      const end = css.indexOf('*/', index + 2);
      const stop = end === -1 ? css.length : end + 2;
      if (inRules()) prelude += css.slice(index, stop);
      else write(css.slice(index, stop));
      index = stop;
      continue;
    }
    if (char === '"' || char === "'") {
      let stop = index + 1;
      while (stop < css.length && css[stop] !== char) stop += css[stop] === '\\' ? 2 : 1;
      const text = css.slice(index, stop + 1);
      if (inRules()) prelude += text;
      else write(text);
      index = stop + 1;
      continue;
    }
    if (char === '{') {
      if (inRules()) {
        // (chú thích đứng trước một @-rule nằm chung phần đầu này)
        const head = prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim();
        const kind = /^@font-face\b/i.test(head) ? 'font' : head.startsWith('@') ? (RULE_GROUPS.test(head) ? 'rules' : 'other') : 'other';
        const scoped = head.startsWith('@') ? prelude : scopeSelector(prelude);
        blocks.push(kind);
        write(`${scoped}{`);
      } else {
        blocks.push('other');
        write(char);
      }
      prelude = '';
      index++;
      continue;
    }
    if (char === '}') {
      if (inRules()) {
        write(prelude);
        prelude = '';
      }
      write(char);
      blocks.pop();
      index++;
      continue;
    }
    // @import / @charset ở mức rule: kết thúc bằng ";" không có khối
    if (char === ';' && inRules()) {
      write(`${prelude};`);
      prelude = '';
      index++;
      continue;
    }
    if (inRules()) prelude += char;
    else write(char);
    index++;
  }
  output += prelude;
  return { css: output, fontFaces };
}
