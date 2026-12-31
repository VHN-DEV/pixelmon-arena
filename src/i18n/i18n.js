// Ngôn ngữ của game: PG.t('Party') trả về câu theo ngôn ngữ đang chọn.
// Tên riêng (Pokémon, chiêu, vật phẩm, địa danh, người, huy hiệu) giữ tiếng Anh nên không đưa qua PG.t.
import { translate } from './translate.js';
import VI from './vi.js';
import MOVE_DESC_VI from './move-desc-vi.js';

window.PG = window.PG || {};

// mô tả chiêu của engine trận mới nằm riêng một tệp (sinh từ dữ liệu engine, dịch tay)
const DICTIONARIES = { vi: { ...MOVE_DESC_VI, ...VI } };
const LANGUAGE_STORAGE_KEY = 'pixelmon-language';

PG.LANGUAGES = { en: 'English', vi: 'Tiếng Việt' };

function findStartLanguage() {
  const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (saved in PG.LANGUAGES) return saved;
  // Lần đầu mở game thì theo ngôn ngữ của máy
  return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

PG.lang = findStartLanguage();
document.documentElement.lang = PG.lang;

PG.t = (text, params) => translate(DICTIONARIES[PG.lang], text, params);

// Nhiều chữ đã vẽ sẵn (HUD, màn tiêu đề, canvas) nên nạp lại trang thay vì vẽ lại từng chỗ; người gọi lưu game trước
PG.setLanguage = (lang) => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  location.reload();
};
