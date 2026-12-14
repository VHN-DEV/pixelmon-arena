// Vẽ đúng quả bóng đã bắt Pokémon (mon.ball) bằng icon vật phẩm của nó (public/assets/items/<id>.png, tools/import-item-icons.mjs),
// dùng khi tung Pokémon ra hay thu về trong trận và ngoài bản đồ.

const ICON_PX = 30;    // icon vuông 30×30
const BALL_PX = 18;    // quả bóng chiếm 18×18 giữa icon
// nút giữa bóng trong icon (mọi quả bóng vẽ cùng một khuôn, tâm ở điểm ảnh 12,5; 18,5), tính từ tâm icon: đèn đỏ chớp ở đây khi bóng lắc
const BUTTON_X = 12.5 - ICON_PX / 2, BUTTON_Y = 18.5 - ICON_PX / 2;
const LIGHT_RADIUS = 6;   // điểm ảnh icon: quầng đỏ lan ra quá viền nút để vẫn thấy được khi bóng nhỏ trên bản đồ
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
// open: hai nửa tách ra, ánh sáng trắng lọt qua khe như lúc Pokémon bung ra hay bị hút vào;
// light: 0..1, đèn đỏ ở nút bóng sáng tới đâu (bóng đang lắc sau khi hút Pokémon vào)
export function drawBallSprite(ctx, ballId, x, y, size, { spin = 0, open = false, light = 0 } = {}) {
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
    if (light > 0) {
      const bx = BUTTON_X * scale, by = BUTTON_Y * scale, r = LIGHT_RADIUS * scale;
      const glow = ctx.createRadialGradient(bx, by, 0, bx, by, r);
      glow.addColorStop(0, `rgba(255,255,255,${light})`); glow.addColorStop(0.3, `rgba(255,64,64,${light})`); glow.addColorStop(1, 'rgba(255,30,30,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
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
