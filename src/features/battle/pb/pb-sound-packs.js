// Tiếng hiệu ứng của pixelmon-battle nằm trong vài tệp gộp cho bản web vừa giới hạn số tệp (công cụ đồng bộ,
// tools/pixelmon-battle/sound-pack.mjs): pb/audio/sfx-packs.json { "<tên>": [tệp, vị trí, độ dài] }, tệp thứ i là
// pb/audio/sfx.pack.<i>.bin. audio.js của họ tải từng tiếng bằng fetch("pb/audio/sfx/<tên>.mp3"), nên chỉ bọc fetch cho đúng các
// đường dẫn đó. Lấy đoạn byte của tiếng bằng Range; máy chủ bỏ qua Range (trả cả tệp) thì giữ cả tệp gộp cho các tiếng sau.
import { pbUrl } from './pb-runtime.js';

const SFX_PATH = /\/pb\/audio\/sfx\/([^/]+)\.mp3$/;
const INDEX_FILE = 'audio/sfx-packs.json';
const PARTIAL_CONTENT = 206;
const NOT_FOUND = 404;

/**
 * @param {typeof fetch} plainFetch  fetch gốc
 * @param {(file: string) => string} urlOf  đường dẫn trong pb/ -> URL
 * @param {string} baseUrl  gốc để hiểu đường dẫn tương đối (document.baseURI)
 * @returns {typeof fetch}  fetch trả tiếng hiệu ứng từ tệp gộp, mọi thứ khác như cũ
 */
export function createPackedSoundFetch(plainFetch, urlOf, baseUrl) {
  let indexLoading = null;
  const wholePages = new Map();   // URL tệp gộp -> Promise<ArrayBuffer> (khi máy chủ không hỗ trợ Range)
  const readIndex = () => (indexLoading ||= plainFetch(urlOf(INDEX_FILE))
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`${INDEX_FILE} ${response.status}`))))
    .catch((error) => {
      console.warn('[pb-sound]', error);
      indexLoading = null;   // (lần sau thử lại)
      return {};
    }));

  async function fetchSound(name) {
    const entry = (await readIndex())[name];
    if (!entry) return new Response(null, { status: NOT_FOUND });
    const [page, offset, length] = entry, url = urlOf(`audio/sfx.pack.${page}.bin`);
    if (!wholePages.has(url)) {
      const response = await plainFetch(url, { headers: { Range: `bytes=${offset}-${offset + length - 1}` } });
      if (response.status === PARTIAL_CONTENT) return new Response(await response.arrayBuffer());
      if (!response.ok) return response;
      wholePages.set(url, response.arrayBuffer().catch((error) => { wholePages.delete(url); throw error; }));
    }
    return new Response((await wholePages.get(url)).slice(offset, offset + length));
  }

  return (input, init) => {
    const match = typeof input === 'string' && new URL(input, baseUrl).pathname.match(SFX_PATH);
    return match ? fetchSound(decodeURIComponent(match[1])) : plainFetch(input, init);
  };
}

let installed = false;
export function installPackedSounds() {
  if (installed) return;
  installed = true;
  window.fetch = createPackedSoundFetch(window.fetch.bind(window), pbUrl, document.baseURI);
}
