// ============================================
// ẢNH POKÉMON GEN 5 TRONG TRẬN ĐẤU
// ============================================
// Trận đấu vẽ ảnh động Gen 5 (assets/portraits/<id>.gif, Showdown gen5ani) ở kích thước thật, nên Pikachu
// vẫn nhỏ hơn Onix. Canvas chỉ vẽ được khung đầu của GIF, nên tách từng khung bằng ImageDecoder; trình duyệt
// chưa có ImageDecoder thì đứng ở khung đầu. Lúc GIF đang tải hoặc tải lỗi thì vẽ sprite PMD (PG.drawMon).
(function () {
  // Thân chính trong trận vẽ ở size 104: đúng 1 điểm ảnh gốc ra 1 điểm ảnh, nét nhất
  const NATIVE_SIZE = 104;
  // GIF ghi thời lượng khung bằng 0 hoặc quá ngắn: trình duyệt coi như 100 ms, ta làm giống vậy
  const MIN_FRAME_MS = 20, DEFAULT_FRAME_MS = 100;
  const cache = {};
  // Ảnh Gen 5 nhìn chéo về phía người xem nên không dò được miệng thật. Lấy hàng ngang ở vùng đầu (cách đỉnh thân
  // một phần chiều cao) và phóng từ mép trước của hàng đó
  const HEAD_DROP = 0.3;

  async function decodeFrames(entry, url) {
    const decoder = new ImageDecoder({ data: await (await fetch(url)).arrayBuffer(), type: 'image/gif' });
    await decoder.tracks.ready;
    const frames = [];
    for (let i = 0; i < decoder.tracks.selectedTrack.frameCount; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      const ms = (image.duration || 0) / 1000;   // VideoFrame.duration tính bằng micro giây
      frames.push({ bitmap: await createImageBitmap(image), ms: ms < MIN_FRAME_MS ? DEFAULT_FRAME_MS : ms });
      image.close();
    }
    decoder.close();
    entry.frames = frames;
    entry.total = frames.reduce((sum, f) => sum + f.ms, 0);
  }

  // Bắt đầu tải (gọi sớm lúc vào trận để khỏi thấy sprite PMD chớp qua). mon: con cụ thể, để đúng ngoại hình.
  PG.loadBattleMon = function (speciesId, mon) {
    const url = PG.portraitUrl(speciesId, mon).replace(/\.png$/, '.gif');
    if (cache[url]) return cache[url];
    const entry = cache[url] = { img: new Image(), ok: false, frames: null };
    entry.img.onload = () => {
      entry.ok = true;
      // không tách được khung thì vẫn còn ảnh tĩnh khung đầu, nên chỉ ghi cảnh báo
      if ('ImageDecoder' in window) decodeFrames(entry, url).catch((error) => console.warn('Không tách được khung GIF', url, error));
    };
    entry.img.src = url;
    return entry;
  };

  // Tìm vùng đầu trên khung đầu (ảnh quay trái) theo khung bao các điểm ảnh có màu.
  // Trả về { forward, up }: cách tâm ảnh về phía trước và cao hơn chân bao nhiêu điểm ảnh gốc (= đơn vị sân)
  function findHead(img) {
    const width = img.width, height = img.height;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(img, 0, 0);
    const pixels = context.getImageData(0, 0, width, height).data;
    let left = width, right = -1, top = height, bottom = -1;
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        if (pixels[(row * width + column) * 4 + 3] === 0) continue;
        left = Math.min(left, column); right = Math.max(right, column);
        top = Math.min(top, row); bottom = Math.max(bottom, row);
      }
    }
    if (right < 0) return null;
    const headRow = Math.round(top + (bottom - top) * HEAD_DROP);
    // mép trước của hàng đầu; hàng trống (giữa hai phần rời nhau) thì lấy mép khung bao
    let front = left;
    for (let column = 0; column < width; column++) {
      if (pixels[(headRow * width + column) * 4 + 3] > 0) { front = column; break; }
    }
    return { forward: width / 2 - front, up: height - headRow };
  }

  // Vùng đầu của Pokémon trên ảnh trận đấu (chỗ phóng đạn), null khi ảnh chưa tải xong
  PG.battleHead = function (speciesId, mon) {
    const entry = PG.loadBattleMon(speciesId, mon);
    if (!entry.ok) return null;
    if (entry.head === undefined) entry.head = findHead(entry.img);
    return entry.head;
  };

  // Vẽ như PG.drawMon: (x, y) là tâm, mặc định quay trái (flip: quay phải). Chân đặt ở y + size/4, đúng chỗ
  // sprite PMD cỡ thường đứng, để bóng và vòng nạp chiêu không lệch. still: đứng ở khung đầu (bị băng, đã gục).
  PG.drawBattleMon = function (ctx, speciesId, x, y, size, flip, mon, still) {
    const entry = PG.loadBattleMon(speciesId, mon);
    if (!entry.ok) return PG.drawMon(ctx, speciesId, x, y, size, flip, 'idle', still ? 0 : undefined, mon);
    let img = entry.img;
    if (entry.frames) {
      let ms = still ? 0 : performance.now() % entry.total, i = 0;
      while (i < entry.frames.length - 1 && ms >= entry.frames[i].ms) ms -= entry.frames[i++].ms;
      img = entry.frames[i].bitmap;
    }
    const k = size / NATIVE_SIZE, w = img.width * k, h = img.height * k;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(x, y + size / 4);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();
  };
})();
