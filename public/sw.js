// Service worker: cho game mở và chơi được khi mất mạng.
// - Trang (index.html): lấy từ mạng trước để bản cập nhật tới ngay; mất mạng thì dùng bản đã lưu.
// - File khác cùng domain (JS, CSS, hình): trả bản đã lưu ngay rồi tải bản mới ở nền cho lần sau.
// - Firebase/Firestore ở domain khác: không đụng tới, luôn đi qua mạng (mất mạng thì tính năng online tắt).
// shortcut: chỉ lưu những file đã từng tải, nên Pokémon chưa gặp lúc online sẽ thiếu hình khi offline; lưu sẵn toàn bộ (~70 MB) nếu cần
const CACHE_NAME = 'pixelmon-v1';
// trang của game, tính từ chỗ đặt sw.js: gốc domain trên Cloudflare, /pixelmon-arena/ trên GitHub Pages
const PAGE_KEY = './';
// file tĩnh cùng domain không đổi theo Origin; bỏ qua Vary để script module (gửi kèm Origin) vẫn khớp bản đã lưu
const MATCH_OPTIONS = { ignoreVary: true };
// file do nút "Download for offline play" tải: trang tự lưu nên service worker để yên, tránh ghi hai lần
const DOWNLOAD_HEADER = 'x-offline-download';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.add(PAGE_KEY)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

// Trang gửi danh sách file đã tải trước khi service worker kịp hoạt động, để lần mở offline đầu tiên vẫn đủ file.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'cache-urls' && Array.isArray(event.data.urls)) event.waitUntil(storeUrls(event.data.urls));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has(DOWNLOAD_HEADER)) return;
  if (url.pathname.endsWith('/offline-files.json')) return;   // danh sách file luôn lấy bản mới nhất
  if (request.mode === 'navigate') event.respondWith(fetchPageFirst(request));
  else event.respondWith(fetchCachedFirst(request, event));
});

// Game chỉ có một trang nên mọi lần mở trang đều lưu chung dưới PAGE_KEY.
async function fetchPageFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.status === 200) await cache.put(PAGE_KEY, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(PAGE_KEY, MATCH_OPTIONS);
    if (cached) return cached;
    throw error;
  }
}

async function fetchCachedFirst(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, MATCH_OPTIONS);
  const refresh = fetch(request).then(async (response) => {
    if (response.status === 200) await cache.put(request, response.clone());
    return response;
  });
  if (!cached) return refresh;
  // mất mạng thì không tải lại được: vẫn dùng bản đã lưu, chỉ ghi chú cho người debug
  event.waitUntil(refresh.catch((error) => console.debug('Offline cache: kept the stored copy of', request.url, error)));
  return cached;
}

async function storeUrls(urls) {
  const cache = await caches.open(CACHE_NAME);
  for (const url of urls) {
    if (typeof url !== 'string' || new URL(url).origin !== self.location.origin || await cache.match(url, MATCH_OPTIONS)) continue;
    try {
      await cache.add(url);
    } catch (error) {
      console.warn('Offline cache: could not store', url, error);
    }
  }
}
