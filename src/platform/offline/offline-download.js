// Nút "Download for offline play": tải sẵn mọi file của game (danh sách offline-files.json tạo lúc build, xem vite.config.mjs)
// vào bộ nhớ đệm mà service worker (public/sw.js) dùng khi mất mạng, để chơi offline vẫn đủ hình.
// Tải lại sau khi bị ngắt chỉ tải tiếp phần còn thiếu.
import { isNativeApp } from '../native-app.js';

(function () {
  const CACHE_NAME = 'pixelmon-v1';             // phải trùng CACHE_NAME trong public/sw.js
  const DOWNLOAD_HEADER = 'x-offline-download';  // phải trùng DOWNLOAD_HEADER trong public/sw.js
  const LIST_URL = 'offline-files.json';
  const PARALLEL_DOWNLOADS = 6;

  let job = null;   // lần tải gần nhất: { done, total, failed, error, isRunning, promise, onProgress }

  async function readFileList() {
    const response = await fetch(LIST_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not get the list of game files.');
    const list = await response.json();
    if (!list || !Array.isArray(list.files) || !Number.isFinite(list.totalBytes)) throw new Error('The list of game files is damaged.');
    return list;
  }

  async function findMissingUrls(list) {
    const cache = await caches.open(CACHE_NAME);
    const stored = new Set((await cache.keys()).map((request) => request.url));
    return list.files.map((file) => new URL(file, document.baseURI).href).filter((url) => !stored.has(url));
  }

  async function downloadMissing(current) {
    const urls = await findMissingUrls(await readFileList());
    current.total = urls.length;
    current.onProgress(current);
    // xin trình duyệt giữ bộ nhớ đệm khi máy thiếu dung lượng (không được thì vẫn tải bình thường)
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch((error) => console.warn('Offline download: persistent storage was not granted.', error));
    }
    const cache = await caches.open(CACHE_NAME);
    const downloadNext = async () => {
      while (urls.length) {
        const url = urls.shift();
        try {
          await cache.add(new Request(url, { headers: { [DOWNLOAD_HEADER]: '1' } }));
        } catch (error) {
          current.failed++;
          console.warn('Offline download: could not store', url, error);
        }
        current.done++;
        current.onProgress(current);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, downloadNext));
  }

  PG.OfflineDownload = {
    // chỉ có ở bản build, nơi có service worker và danh sách file; bản Android đã có sẵn mọi file nên ẩn nút
    isSupported: import.meta.env.PROD && 'caches' in window && 'serviceWorker' in navigator && !isNativeApp,

    get job() {
      return job;
    },

    // Trả về { total, missing, totalBytes }: số file của game, số file chưa có trên máy, tổng dung lượng.
    async readStatus() {
      const list = await readFileList();
      return { total: list.files.length, missing: (await findMissingUrls(list)).length, totalBytes: list.totalBytes };
    },

    // Bắt đầu tải phần còn thiếu; đang tải thì chỉ đổi nơi nhận tiến độ. onProgress(job) sau mỗi file và khi xong.
    // Promise luôn hoàn tất: tải dừng giữa chừng (mất mạng, không đọc được danh sách) thì lỗi nằm ở job.error.
    start(onProgress) {
      if (job && job.isRunning) {
        job.onProgress = onProgress;
        return job.promise;
      }
      const current = { done: 0, total: 0, failed: 0, isRunning: true, onProgress };
      job = current;
      current.promise = downloadMissing(current).catch((error) => {
        current.error = error;
        console.warn('Offline download stopped.', error);
      }).finally(() => {
        current.isRunning = false;
        current.onProgress(current);
      });
      return current.promise;
    },
  };
})();
