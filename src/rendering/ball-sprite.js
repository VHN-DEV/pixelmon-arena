// Vẽ đúng quả bóng đã bắt Pokémon (mon.ball) bằng icon vật phẩm của nó (public/assets/items/<id>.png, tools/import-item-icons.mjs),
// dùng khi tung Pokémon ra hay thu về trong trận và ngoài bản đồ.

const ICON_PX = 30;    // icon vuông 30×30
const BALL_PX = 18;    // quả bóng chiếm 18×18 giữa icon
const ITEM_ICON_BASE = `${import.meta.env.BASE_URL}assets/items/`;
const images = {};

function ballImage(ballId) {
  if (!images[ballId]) {
    images[ballId] = new Image();
    images[ballId].addEventListener('error', () => console.error(`Ball sprite: could not load ${ballId}.png.`));
    images[ballId].src = `${ITEM_ICON_BASE}${ballId}.png`;
  }
  const image = images[ballId];
  return image.complete && image.naturalWidth > 0 ? image : null;
}

// Bóng ballId có tâm ở (x, y), đường kính size. spin: góc xoay khi đang bay;
// open: hai nửa tách ra, ánh sáng trắng lọt qua khe như lúc Pokémon bung ra hay bị hút vào
export function drawBallSprite(ctx, ballId, x, y, size, { spin = 0, open = false } = {}) {
  const image = ballImage(ballId), scale = size / BALL_PX, half = (ICON_PX / 2) * scale;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(spin);
  if (!image) {
    // ảnh chưa tải xong: hình tròn màu của bóng
    ctx.fillStyle = PG.ITEMS[ballId].color; ctx.strokeStyle = '#15151b'; ctx.lineWidth = size / 9;
    ctx.beginPath(); ctx.arc(0, 0, size / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (!open) {
    ctx.imageSmoothingEnabled = scale < 1;   // phóng to giữ cạnh pixel sắc, thu nhỏ thì làm mịn để không mất nút bóng
    ctx.drawImage(image, -half, -half, half * 2, half * 2);
  } else {
    const gap = size * 0.25;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.6);
    glow.addColorStop(0, 'rgba(255,255,255,0.95)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.ellipse(0, 0, size * 0.6, gap, 0, 0, Math.PI * 2); ctx.fill();
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.drawImage(image, 0, 0, ICON_PX, ICON_PX / 2, -half, -half - gap / 2, half * 2, half);
    ctx.drawImage(image, 0, ICON_PX / 2, ICON_PX, ICON_PX / 2, -half, gap / 2, half * 2, half);
  }
  ctx.restore();
}
