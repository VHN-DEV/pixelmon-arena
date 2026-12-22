// ---- pixelmon: ảnh đã gộp
// Công cụ đồng bộ (tools/sync-pixelmon-battle.mjs) gộp ảnh trận của mỗi loài, và ảnh chân dung, thành vài tấm lớn để bản web
// vừa giới hạn số tệp. pb/packs.json ghi mỗi thư mục đã gộp: { "<thư mục>": { pages, images: { "<tên ảnh>": [tấm, x, y, rộng, cao] } } };
// tấm thứ i là "<thư mục>.pack.<i>.png". Khi engine tải một ảnh trong thư mục đã gộp (hàm tải ảnh của nó, bản vá này),
// ảnh được cắt ra từ tấm gộp thành một canvas cùng kích thước. Ảnh không có trong bảng thì tải như cũ.
const pixelmonPackList = { promise: null, pagePromises: new Map() };

function pixelmonLoadPlainImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('failed to load ' + url));
    image.src = url;
  });
}

function pixelmonReadPackList() {
  pixelmonPackList.promise ||= fetch('pb/packs.json')
    .then((response) => (response.ok ? response.json() : {}))
    .catch((error) => {
      console.warn('[pixelmon] pb/packs.json không đọc được, ảnh trận tải từng tệp', error);
      return {};
    });
  return pixelmonPackList.promise;
}

function pixelmonLoadPackPage(folder, page) {
  const pageUrl = `${folder}.pack.${page}.png`;
  if (!pixelmonPackList.pagePromises.has(pageUrl)) pixelmonPackList.pagePromises.set(pageUrl, pixelmonLoadPlainImage(pageUrl));
  return pixelmonPackList.pagePromises.get(pageUrl);
}

// Cắt một ảnh khỏi tấm gộp; canvas mang thêm complete/naturalWidth như một Image đã tải xong cho mã nào hỏi tới
function pixelmonCutImage(pageImage, [, x, y, width, height]) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(pageImage, x, y, width, height, 0, 0, width, height);
  return Object.assign(canvas, { complete: true, naturalWidth: width, naturalHeight: height });
}

// Lời hứa trả ảnh nếu url nằm trong pb/ (cắt từ tấm gộp, hoặc tải như cũ khi không gộp), null với url ngoài pb/
globalThis.pixelmonPackedImage = (url) => {
  const path = String(url).replace(/^\.?\//, '');
  if (!path.startsWith('pb/')) return null;
  const slash = path.lastIndexOf('/');
  const folder = path.slice(0, slash);
  const name = path.slice(slash + 1);
  return pixelmonReadPackList().then((packs) => {
    const place = packs[folder]?.images?.[name];
    if (!place) return pixelmonLoadPlainImage(url);
    return pixelmonLoadPackPage(folder, place[0]).then((pageImage) => pixelmonCutImage(pageImage, place));
  });
};

// Hết trận thì bỏ các tấm gộp đã giữ (engine giữ bản đã cắt của riêng nó), để máy yếu không giữ hàng trăm MB ảnh
globalThis.pixelmonReleasePackedImages = () => pixelmonPackList.pagePromises.clear();
