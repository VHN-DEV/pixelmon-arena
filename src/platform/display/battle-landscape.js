// ============================================
// XOAY NGANG KHI VÀO TRẬN
// ============================================
// Điện thoại cầm dọc thì sân đấu chỉ còn một dải nhỏ giữa màn hình. Vào trận thì bật toàn màn hình rồi khoá
// ngang (Chrome Android cho phép, nhưng cần một lần chạm vừa xong); rời trận thì trả lại như cũ. Trình duyệt
// không cho khoá (iPhone, hoặc trận tự nổ ra khi đang đi trong cỏ) thì hiện nút nhắc xoay ngang, chạm vào để thử lại.
(function () {
  const hud = document.getElementById('battle-hud');
  const touchScreen = matchMedia('(pointer: coarse)');
  let inBattle = false, locked = false, enteredFullscreen = false;

  function leaveFullscreen() {
    if (enteredFullscreen && document.fullscreenElement) {
      document.exitFullscreen().catch((error) => console.warn('Không thoát được toàn màn hình', error));
    }
    enteredFullscreen = false;
  }

  async function lockLandscape() {
    if (!touchScreen.matches || locked || !screen.orientation?.lock || !document.documentElement.requestFullscreen) return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        enteredFullscreen = true;
      }
      await screen.orientation.lock('landscape');
      locked = true;
    } catch (error) {
      // bị từ chối thì thôi toàn màn hình, nút nhắc xoay ngang vẫn còn để chạm thử lại
      console.info('Không khoá được màn hình ngang:', error.message);
      leaveFullscreen();
    }
  }

  function restore() {
    if (locked) screen.orientation.unlock();
    locked = false;
    leaveFullscreen();
  }

  const hint = document.createElement('button');
  hint.className = 'rotate-hint';
  hint.innerHTML = '<span aria-hidden="true">⟳</span> Turn your phone sideways for a wider view';
  hint.addEventListener('click', lockLandscape);
  hud.after(hint);   // CSS chỉ hiện nút khi #battle-hud đang mở và máy đang cầm dọc

  // #battle-hud mất lớp hidden là vào trận, có lại là rời trận (mọi đường kết thúc trận đều ẩn HUD này)
  new MutationObserver(() => {
    const now = !hud.classList.contains('hidden');
    if (now === inBattle) return;
    inBattle = now;
    if (now) lockLandscape(); else restore();
  }).observe(hud, { attributes: true, attributeFilter: ['class'] });
})();
