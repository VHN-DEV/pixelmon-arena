// Gộp các ảnh PNG của một thư mục (ảnh trận của một loài) thành vài tấm lớn kèm bảng vị trí.
// Lý do: một loài trong engine của pixelmon-battle cần 35–100 tệp ảnh, mà bản web chỉ được 20.000 tệp (Cloudflare Free).
// Lúc chạy, bản vá pixelmon của engine (tools/pixelmon-battle-patches/01-packed-images) cắt lại từng ảnh từ tấm gộp,
// nên engine vẫn thấy đúng những ảnh nó hỏi.
// Ảnh giữ PNG không nén mất: engine đọc màu từng điểm ảnh của sheet Offsets để tìm đầu, tay, tâm của Pokémon.
import sharp from 'sharp';

// Một tấm không quá 4096x4096: trình duyệt trên điện thoại cũ không vẽ được canvas lớn hơn
export const MAX_PAGE_SIZE = 4096;
const PNG_COMPRESSION_LEVEL = 9;

// Ảnh lớn hơn một tấm (vài sheet của Wailord, Zygarde tới 6192x5200) không gộp được: giữ thành tệp riêng
export const fitsInPage = (image, pageSize = MAX_PAGE_SIZE) => image.width <= pageSize && image.height <= pageSize;

/**
 * Xếp các ảnh thành hàng trong tấm rộng tối đa pageSize; đầy tấm thì sang tấm mới.
 * Mặc định xếp ảnh cao trước cho ít chỗ trống; keepOrder giữ đúng thứ tự đưa vào (ảnh chân dung: loài trên web ở các tấm đầu).
 * @param {{ name: string, width: number, height: number }[]} images  ảnh nào cũng vừa một tấm (fitsInPage)
 * @param {{ pageSize?: number, keepOrder?: boolean }} [options]
 * @returns {{ pages: { width: number, height: number }[], places: Map<string, [number, number, number, number, number]> }}
 *   places: tên ảnh -> [tấm, x, y, rộng, cao]
 */
export function planPages(images, { pageSize = MAX_PAGE_SIZE, keepOrder = false } = {}) {
  const tooLarge = images.find((image) => !fitsInPage(image, pageSize));
  if (tooLarge) throw new Error(`${tooLarge.name} (${tooLarge.width}x${tooLarge.height}) lớn hơn một tấm ${pageSize}x${pageSize}`);
  const byHeight = (first, second) => second.height - first.height || second.width - first.width || first.name.localeCompare(second.name);
  const sorted = keepOrder ? [...images] : [...images].sort(byHeight);
  const pages = [];
  const places = new Map();
  if (!sorted.length) return { pages, places };
  let page = null;
  let rowX = 0;
  let rowY = 0;
  let rowHeight = 0;
  const startPage = () => {
    page = { width: 0, height: 0 };
    pages.push(page);
    rowX = 0;
    rowY = 0;
    rowHeight = 0;
  };
  startPage();
  for (const image of sorted) {
    if (rowX + image.width > pageSize) {
      rowY += rowHeight;
      rowX = 0;
      rowHeight = 0;
    }
    if (rowY + image.height > pageSize) startPage();
    places.set(image.name, [pages.length - 1, rowX, rowY, image.width, image.height]);
    rowX += image.width;
    rowHeight = Math.max(rowHeight, image.height);
    page.width = Math.max(page.width, rowX);
    page.height = Math.max(page.height, rowY + rowHeight);
  }
  return { pages, places };
}

/**
 * @param {{ name: string, bytes: Buffer }[]} files  các ảnh PNG của thư mục
 * @param {{ pageSize?: number, keepOrder?: boolean }} [options]  như planPages
 * @returns {Promise<{ pageImages: Buffer[], index: { pages: number, images: Record<string, number[]> }, oversized: string[] }>}
 *   oversized: tên các ảnh quá lớn, người gọi giữ chúng thành tệp riêng
 */
export async function packImages(files, options = {}) {
  const measured = await Promise.all(files.map(async (file) => {
    const { width, height } = await sharp(file.bytes).metadata();
    return { name: file.name, width, height, bytes: file.bytes };
  }));
  const images = measured.filter((image) => fitsInPage(image, options.pageSize));
  const oversized = measured.filter((image) => !fitsInPage(image, options.pageSize)).map((image) => image.name);
  const { pages, places } = planPages(images, options);
  const pageImages = await Promise.all(pages.map((page, pageIndex) => {
    const layers = images
      .filter((image) => places.get(image.name)[0] === pageIndex)
      // trộn kiểu mặc định "over" lên nền trong suốt: điểm nhìn thấy giữ nguyên màu (kiểu "source" của libvips xoá cả phần
      // ngoài ảnh đặt vào, nên ảnh sau xoá mất ảnh trước); điểm trong suốt có thể đổi màu ẩn, engine bỏ qua điểm alpha 0
      .map((image) => ({ input: image.bytes, left: places.get(image.name)[1], top: places.get(image.name)[2] }));
    const canvas = sharp({ create: { width: page.width, height: page.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
    return canvas.composite(layers).png({ compressionLevel: PNG_COMPRESSION_LEVEL }).toBuffer();
  }));
  const index = { pages: pages.length, images: Object.fromEntries([...places].sort(([first], [second]) => first.localeCompare(second))) };
  return { pageImages, index, oversized };
}
