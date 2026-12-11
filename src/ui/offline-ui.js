// Mục "Offline play" trong tab Options của menu (ui.js): cho biết game đã lưu đủ file trên máy chưa,
// và nút tải sẵn mọi file để chơi offline vẫn đủ hình. Phần tải nằm ở platform/offline/offline-download.js.
(function () {
  const UI = PG.UI;
  const { uiIcon } = UI.markup;

  // Mục này nằm trong menu nên có thể đã được vẽ lại hoặc đã đóng: mỗi lần cập nhật đều tìm lại trong trang.
  function paintPanel(text, percent, canDownload) {
    const status = document.querySelector('[data-offline-status]');
    if (!status) return;
    status.textContent = text;
    document.querySelector('[data-offline-bar]').style.width = `${percent}%`;
    document.querySelector('[data-act="offline-download"]').disabled = !canDownload;
  }

  function paintJob(job) {
    const percent = job.total ? (job.done / job.total) * 100 : 0;
    if (job.isRunning) paintPanel(job.total ? `Downloading… ${job.done} / ${job.total} files` : 'Preparing the download…', percent, false);
    else if (job.error) paintPanel('The download stopped. Check your connection and try again.', percent, true);
    else if (job.failed) paintPanel(`${job.failed} files could not be downloaded. Try again to get the rest.`, percent, true);
    else paintPanel('All set: the whole game is saved on this device for offline play.', 100, false);
  }

  Object.assign(UI, {
    offlinePanel() {
      if (!PG.OfflineDownload.isSupported) return '';
      return `<div class="sound-panel">
        <h4>${uiIcon('download')} Offline play</h4>
        <div class="bar" style="flex-basis: 100%"><div data-offline-bar style="width: 0%"></div></div>
        <small class="muted" data-offline-status style="flex: 1; min-width: 180px">Checking the game files on this device…</small>
        <button class="btn sm" data-act="offline-download" disabled>${uiIcon('download')} Download for offline play</button>
      </div>`;
    },

    // Gọi sau khi menu vẽ xong tab Options: điền trạng thái, hoặc nối lại tiến độ nếu đang tải.
    async refreshOfflinePanel() {
      const download = PG.OfflineDownload;
      if (!download.isSupported) return;
      if (download.job && download.job.isRunning) {
        download.job.onProgress = paintJob;
        paintJob(download.job);
        return;
      }
      if (!navigator.onLine) {
        paintPanel('Connect to the internet to check and download the game files.', 0, false);
        return;
      }
      try {
        const { total, missing, totalBytes } = await download.readStatus();
        const saved = total - missing;
        if (!missing) paintPanel(`All ${total} game files are saved on this device.`, 100, false);
        else paintPanel(`${saved} of ${total} files saved. Download the rest (about ${Math.round(totalBytes / 1e6)} MB for the whole game) to play offline with every picture.`, (saved / total) * 100, true);
      } catch (error) {
        console.warn('Offline download: could not check the game files.', error);
        paintPanel('Could not check the game files. Try again later.', 0, false);
      }
    },

    startOfflineDownload() {
      PG.OfflineDownload.start(paintJob).then(() => {
        const job = PG.OfflineDownload.job;
        if (!job.error && !job.failed) this.toast('The whole game is saved for offline play.');
      });
    },
  });
})();
