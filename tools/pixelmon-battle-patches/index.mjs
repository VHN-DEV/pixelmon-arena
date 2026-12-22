// Bản vá riêng của pixelmon cho engine của pixelmon-battle, áp theo thứ tự này lên engine đã dựng của kho đó
// (tools/sync-pixelmon-battle.mjs). Kho pixelmon-battle và trang web của nó không đổi; chiêu mới vẫn làm bên đó.
//
// Mỗi bản vá { name, summary, prelude?, edits } theo đúng kiểu engine/patches của pixelmon-battle:
// - prelude: tệp mã đọc được, đặt lên đầu engine (hàm và dữ liệu của bản vá);
// - edits: [{ find, replace }] trong mã đã thu gọn của engine, mỗi find phải có đúng một chỗ lúc áp.
// Khi pixelmon-battle cập nhật mà một find không còn khớp, công cụ đồng bộ dừng và báo tên bản vá.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PATCHES_DIR = path.dirname(fileURLToPath(import.meta.url));
const fileOf = (...parts) => path.join(PATCHES_DIR, ...parts);

export default [
  {
    name: '01-packed-images',
    summary: 'Ảnh trận và ảnh chân dung đã gộp thành tấm lớn (bản web giới hạn số tệp): engine cắt lại từng ảnh khi tải.',
    prelude: [fileOf('01-packed-images', 'prelude.js')],
    edits: (await import('./01-packed-images/edits.mjs')).default,
  },
];
