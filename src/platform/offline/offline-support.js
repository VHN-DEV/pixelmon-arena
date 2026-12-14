// Chơi offline: đăng ký service worker (public/sw.js) để game mở được khi mất mạng,
// và báo cho người chơi khi mất mạng / có mạng lại (các tính năng online như trao đổi, lưu cloud tạm dừng).
// Chỉ bật ở bản build: lúc dev, Vite phục vụ file kiểu khác và không nên bị lưu đệm.
// Bản Android không cần: mọi file đã nằm sẵn trong APK.
import { isNativeApp } from '../native-app.js';

(function () {
  async function registerServiceWorker() {
    try {
      // đường dẫn tương đối: trên GitHub Pages game nằm trong thư mục con (/pixelmon-arena/), không ở gốc domain
      await navigator.serviceWorker.register('./sw.js');
      const registration = await navigator.serviceWorker.ready;
      // file đã tải trước khi service worker hoạt động: nhờ nó lưu lại để lần mở offline đầu tiên vẫn đủ
      const urls = performance.getEntriesByType('resource').map((entry) => entry.name);
      registration.active.postMessage({ type: 'cache-urls', urls: [location.href, ...urls] });
    } catch (error) {
      console.warn('Offline play unavailable: the service worker could not be registered.', error);
    }
  }

  if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeApp) window.addEventListener('load', registerServiceWorker);

  // màn tiêu đề vẽ lại để ẩn/hiện nút tài khoản Google; có mạng lại thì lần vẽ lại này cũng đồng bộ cloud
  function refreshTitleScreen() {
    if (PG.game.scene === 'title' && !PG.UI.modalOpen) PG.game.showTitle();
  }

  const OFFLINE_MESSAGE = PG.t('You are offline. Trading and cloud saves pause until you reconnect.');
  window.addEventListener('load', () => { if (!navigator.onLine) PG.UI.toast(OFFLINE_MESSAGE); });
  window.addEventListener('offline', () => { PG.UI.toast(OFFLINE_MESSAGE); refreshTitleScreen(); });
  window.addEventListener('online', () => { PG.UI.toast(PG.t('Back online.')); refreshTitleScreen(); });
})();
