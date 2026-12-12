// ============================================
// ẢNH POKÉMON GEN 5 TRONG TRẬN ĐẤU VÀ ẢNH ĐỘNG TRÊN GIAO DIỆN
// ============================================
// Trận đấu vẽ ảnh động Gen 5 (Showdown gen5ani) ở kích thước thật, nên Pikachu vẫn nhỏ hơn Onix.
// tools/import-pokemon-portraits.mjs đổi mỗi GIF thành lưới khung assets/portraits/<tên>.webp (mỗi khung khác nhau
// một ô w×h, cols ô một hàng) kèm <tên>.json { w, h, cols, frames: [[ô, ms], ...] } theo thứ tự chạy, nhỏ hơn GIF
// chừng 5 lần. Lúc ảnh đang tải hoặc tải lỗi thì trận đấu vẽ sprite PMD (PG.drawMon).
(function () {
  // Thân chính trong trận vẽ ở size 104: đúng 1 điểm ảnh gốc ra 1 điểm ảnh, nét nhất
  const NATIVE_SIZE = 104;
  const sheets = {};
  // Ảnh Gen 5 nhìn chéo về phía người xem nên không dò được miệng thật. Lấy hàng ngang ở vùng đầu (cách đỉnh thân
  // một phần chiều cao) và phóng từ mép trước của hàng đó
  const HEAD_DROP = 0.3;

  // Tải lưới khung của một ảnh chân dung (base: đường dẫn không đuôi). Trả về ngay { ok, ready }; ok = true khi
  // đã có cả ảnh lẫn JSON, ready là Promise xong cùng lúc (lỗi nếu thiếu file).
  PG.loadPortraitSheet = function (base) {
    if (sheets[base]) return sheets[base];
    const sheet = sheets[base] = { img: new Image(), ok: false };
    const image = new Promise((resolve, reject) => {
      sheet.img.onload = resolve; sheet.img.onerror = reject;
      sheet.img.src = base + '.webp';
    });
    sheet.ready = Promise.all([fetch(base + '.json').then(response => response.json()), image]).then(([meta]) => {
      Object.assign(sheet, meta, { ok: true, total: meta.frames.reduce((sum, [, ms]) => sum + ms, 0) });
      return sheet;
    });
    // tải lỗi thì sheet.ok giữ false: trận đấu vẽ sprite PMD, giao diện hiện ảnh tĩnh
    sheet.ready.catch((error) => console.warn('Không tải được ảnh động', base, error));
    return sheet;
  };

  // Ô đang hiện ở thời điểm ms (quá một vòng thì quay lại từ đầu)
  function cellAt(sheet, ms) {
    let left = ms % sheet.total, i = 0;
    while (i < sheet.frames.length - 1 && left >= sheet.frames[i][1]) left -= sheet.frames[i++][1];
    return sheet.frames[i][0];
  }

  // Vẽ ô cell của lưới vào (dx, dy, dw, dh)
  function drawCell(ctx, sheet, cell, dx, dy, dw, dh) {
    const sx = (cell % sheet.cols) * sheet.w, sy = Math.floor(cell / sheet.cols) * sheet.h;
    ctx.drawImage(sheet.img, sx, sy, sheet.w, sheet.h, dx, dy, dw, dh);
  }

  // Bắt đầu tải (gọi sớm lúc vào trận để khỏi thấy sprite PMD chớp qua). mon: con cụ thể, để đúng ngoại hình.
  PG.loadBattleMon = function (speciesId, mon) {
    return PG.loadPortraitSheet(PG.portraitUrl(speciesId, mon).replace(/\.png$/, ''));
  };

  // Khung bao các điểm ảnh có màu ở khung đầu: { left, right, top, bottom, pixels }; null nếu khung trống
  function firstFrameBox(sheet) {
    const width = sheet.w, height = sheet.h;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    drawCell(context, sheet, sheet.frames[0][0], 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    let left = width, right = -1, top = height, bottom = -1;
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        if (pixels[(row * width + column) * 4 + 3] === 0) continue;
        left = Math.min(left, column); right = Math.max(right, column);
        top = Math.min(top, row); bottom = Math.max(bottom, row);
      }
    }
    return right < 0 ? null : { left, right, top, bottom, pixels };
  }

  // Tìm vùng đầu trên khung đầu (ảnh quay trái) theo khung bao các điểm ảnh có màu.
  // Trả về { forward, up }: cách tâm ảnh về phía trước và cao hơn chân bao nhiêu điểm ảnh gốc (= đơn vị sân)
  function findHead(sheet) {
    const box = firstFrameBox(sheet);
    if (!box) return null;
    const { left, top, bottom, pixels } = box, width = sheet.w, height = sheet.h;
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
    const sheet = PG.loadBattleMon(speciesId, mon);
    if (!sheet.ok) return null;
    if (sheet.head === undefined) sheet.head = findHead(sheet);
    return sheet.head;
  };

  // Vẽ như PG.drawMon: (x, y) là tâm, mặc định quay trái (flip: quay phải). Chân đặt ở y + size/4, đúng chỗ
  // sprite PMD cỡ thường đứng, để bóng và vòng nạp chiêu không lệch. still: đứng ở khung đầu (bị băng, đã gục).
  PG.drawBattleMon = function (ctx, speciesId, x, y, size, flip, mon, still) {
    const sheet = PG.loadBattleMon(speciesId, mon);
    if (!sheet.ok) return PG.drawMon(ctx, speciesId, x, y, size, flip, 'idle', still ? 0 : undefined, mon);
    const k = size / NATIVE_SIZE, w = sheet.w * k, h = sheet.h * k;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(x, y + size / 4);
    if (flip) ctx.scale(-1, 1);
    drawCell(ctx, sheet, still ? sheet.frames[0][0] : cellAt(sheet, performance.now()), -w / 2, -h, w, h);
    ctx.restore();
  };

  // Pokémon chưa có sheet PMD (SPECIES[id].sprite rỗng) trên bản đồ, gọi từ PG.drawMon: ảnh động Gen 5 thu phóng cho phần có hình
  // cao heightPx, giữa phần có hình ở (x, y). Ảnh trước nhìn sang trái (flip: sang phải); back: ảnh quay lưng khi đi lên, gốc nhìn
  // sang phải nên lật ngược lại. Trả về false khi ảnh chưa tải xong, để bên gọi vẽ tạm.
  PG.drawMapPortrait = function (ctx, speciesId, x, y, heightPx, flip, back, mon) {
    const sheet = PG.loadPortraitSheet(PG.portraitUrl(speciesId, mon).replace(/\.png$/, back ? '-back' : ''));
    if (!sheet.ok) return false;
    if (sheet.box === undefined) sheet.box = firstFrameBox(sheet);
    if (!sheet.box) return true;
    const { top, bottom } = sheet.box;
    const k = heightPx / (bottom - top + 1), w = sheet.w * k, h = sheet.h * k;
    const middle = (top + bottom + 1) / 2 - sheet.h / 2; // phần có hình lệch khỏi giữa ô bao nhiêu điểm ảnh gốc
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(x, y - middle * k);
    if (back ? !flip : flip) ctx.scale(-1, 1);
    drawCell(ctx, sheet, cellAt(sheet, performance.now()), -w / 2, -h / 2, w, h);
    ctx.restore();
    return true;
  };

  // Ảnh động cho thẻ <img class="animated"> của giao diện (UI.markup.animatedPortraitImg): mỗi ô được vẽ ra một
  // ảnh PNG riêng (blob URL, làm một lần cho mỗi ảnh), rồi đổi src theo thời lượng từng khung, nên CSS của <img>
  // giữ nguyên. Ảnh bị gỡ khỏi trang thì dừng; tải lỗi thì hiện ảnh tĩnh still.
  const cellUrls = {};
  function loadCellUrls(sheet) {
    const cellCount = Math.max(...sheet.frames.map(([cell]) => cell)) + 1;
    const canvas = document.createElement('canvas');
    canvas.width = sheet.w; canvas.height = sheet.h;
    const context = canvas.getContext('2d');
    const urls = [];
    for (let cell = 0; cell < cellCount; cell++) {
      context.clearRect(0, 0, sheet.w, sheet.h);
      drawCell(context, sheet, cell, 0, 0, sheet.w, sheet.h);
      urls.push(new Promise(resolve => canvas.toBlob(resolve)).then(blob => URL.createObjectURL(blob)));
    }
    return Promise.all(urls);
  }
  PG.animatePortraitImg = function (img, base, still) {
    img.onload = null;
    const sheet = PG.loadPortraitSheet(base);
    (cellUrls[base] ||= sheet.ready.then(loadCellUrls)).then((urls) => {
      let i = 0;
      const show = () => {
        if (!img.isConnected) return;
        const [cell, ms] = sheet.frames[i];
        img.src = urls[cell];
        i = (i + 1) % sheet.frames.length;
        setTimeout(show, ms);
      };
      show();
    }, () => { img.src = still; });
  };
})();
