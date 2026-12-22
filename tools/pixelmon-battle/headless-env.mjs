// Môi trường giả để chạy engine của pixelmon-battle trong Node, không cần trình duyệt.
// Công cụ đồng bộ dùng nó để hỏi engine xem mỗi loài cần tải những tệp nào; test dùng nó để đánh thử trận không có hình.
// - fetch và Image đọc tệp qua readFile(path) do người gọi đưa vào (đường dẫn đã bỏ "/" đầu và tiền tố "pb/" của pixelmon).
// - Canvas không vẽ gì; Image chỉ đọc kích thước ở đầu tệp PNG.
// - Mọi đường dẫn được hỏi tới đều ghi vào requests để người gọi biết engine đã cần những gì.
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;
const FALLBACK_IMAGE_SIZE = 64;
// màn hình giả: dọc như điện thoại, để engine chọn bố cục mặc định của nó
const SCREEN_WIDTH = 1080;
const SCREEN_HEIGHT = 1920;
const FRAME_MS = 16;

function noop() {}

// Đường dẫn engine hỏi -> đường dẫn tệp trong kho nguồn (bỏ tên miền, query, "/" đầu và tiền tố pb/ của pixelmon)
export function toSourcePath(url) {
  return String(url)
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/[?#].*$/, '')
    .replace(/^\.?\//, '')
    .replace(/^pb\//, '');
}

function createFakeContext(canvas) {
  const blankPixels = (width, height) => ({ width, height, data: new Uint8ClampedArray(Math.max(1, width * height * 4)) });
  const methods = {
    canvas,
    measureText: (text) => ({ width: String(text).length * 6 }),
    getImageData: (x, y, width, height) => blankPixels(width, height),
    createImageData: (width, height) => blankPixels(width, height),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false,
  };
  // mọi lệnh vẽ khác (fillRect, drawImage...) không làm gì
  return new Proxy(methods, {
    get: (target, key) => (key in target ? target[key] : noop),
    set: (target, key, value) => { target[key] = value; return true; },
  });
}

function createFakeElement(tag) {
  const isCanvas = String(tag).toLowerCase() === 'canvas';
  // engine kiểm tra "instanceof HTMLCanvasElement" trước khi vẽ thêm tư thế cho Pokémon
  const element = Object.create(isCanvas ? globalThis.HTMLCanvasElement.prototype : Object.prototype);
  Object.assign(element, {
    tagName: String(tag).toUpperCase(),
    style: {},
    width: 300,
    height: 150,
    children: [],
    dataset: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild: noop,
    append: noop,
    remove: noop,
    setAttribute: noop,
    addEventListener: noop,
    removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 150 }),
    toDataURL: () => 'data:,',
  });
  element.getContext = () => {
    element.fakeContext ||= createFakeContext(element);
    return element.fakeContext;
  };
  return element;
}

function readPngSize(bytes) {
  const isPng = bytes.length >= 24 && bytes.toString('ascii', 1, 4) === 'PNG';
  if (!isPng) return [FALLBACK_IMAGE_SIZE, FALLBACK_IMAGE_SIZE];
  return [bytes.readUInt32BE(PNG_WIDTH_OFFSET), bytes.readUInt32BE(PNG_HEIGHT_OFFSET)];
}

/**
 * Cài DOM giả và fetch giả vào globalThis. Gọi một lần trước khi import engine.
 * @param {(sourcePath: string) => Buffer | null} readFile  nội dung tệp theo đường dẫn trong kho nguồn, null nếu không có
 * @returns {{ requests: { url: string, sourcePath: string, found: boolean, kind: 'fetch' | 'image' }[] }}
 */
export function installHeadlessEnvironment(readFile) {
  const requests = [];
  const load = (url, kind) => {
    const sourcePath = toSourcePath(url);
    const bytes = readFile(sourcePath);
    requests.push({ url: String(url), sourcePath, found: Boolean(bytes), kind });
    return bytes;
  };

  globalThis.HTMLCanvasElement = class {};
  globalThis.HTMLImageElement = class {};
  globalThis.window = globalThis;
  globalThis.document = {
    createElement: createFakeElement,
    body: createFakeElement('body'),
    documentElement: createFakeElement('html'),
    fonts: { add: noop, load: async () => [], ready: Promise.resolve() },
    addEventListener: noop,
    querySelector: () => null,
    getElementById: () => null,
    hidden: false,
  };
  globalThis.addEventListener = noop;
  globalThis.removeEventListener = noop;
  globalThis.devicePixelRatio = 1;
  globalThis.innerWidth = SCREEN_WIDTH;
  globalThis.innerHeight = SCREEN_HEIGHT;
  globalThis.matchMedia = () => ({ matches: false, addEventListener: noop, removeEventListener: noop });
  globalThis.FontFace = class { load() { return Promise.resolve(this); } };
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      const canvas = createFakeElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    }
  };
  globalThis.ImageData = class {
    constructor(dataOrWidth, width, height) {
      const hasData = typeof dataOrWidth !== 'number';
      this.width = hasData ? width : dataOrWidth;
      this.height = hasData ? height : width;
      this.data = hasData ? dataOrWidth : new Uint8ClampedArray(this.width * this.height * 4);
    }
  };
  globalThis.requestAnimationFrame = (callback) => setTimeout(() => callback(Date.now()), FRAME_MS);
  globalThis.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  globalThis.Image = class {
    set src(url) {
      this.currentSrc = String(url);
      const bytes = load(url, 'image');
      setTimeout(() => {
        if (!bytes) {
          this.onerror?.(new Error(`missing ${url}`));
          return;
        }
        [this.width, this.height] = readPngSize(bytes);
        this.naturalWidth = this.width;
        this.naturalHeight = this.height;
        this.complete = true;
        this.onload?.();
      }, 0);
    }
    get src() { return this.currentSrc; }
    decode() { return Promise.resolve(); }
  };
  globalThis.fetch = async (url) => {
    const bytes = load(url, 'fetch');
    return bytes ? new Response(bytes) : new Response('not found', { status: 404 });
  };
  return { requests };
}
