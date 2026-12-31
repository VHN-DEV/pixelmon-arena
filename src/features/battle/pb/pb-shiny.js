// Pokémon shiny trong engine trận mới. Engine vẽ con shiny bằng assets.shiny[dex] nếu có; bản web không có 509 MB ảnh shiny của
// pixelmon-battle (pb/shiny.json để trống; APK có, tools/add-apk-shiny.mjs) nên tô màu shiny từ ảnh thường đã tải, theo bảng màu công cụ
// đồng bộ dựng từ chính ảnh shiny đó (pb/shiny-palettes.json, tools/pixelmon-battle/shiny-palette.mjs). Loài không có bảng màu
// (shiny không chỉ đổi màu) vẫn hiện màu thường.
import { pbUrl } from './pb-runtime.js';

const PALETTES_FILE = 'shiny-palettes.json';

let palettesLoading = null;
function loadPalettes() {
  palettesLoading ||= fetch(pbUrl(PALETTES_FILE))
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`${PALETTES_FILE} ${response.status}`))))
    .catch((error) => {
      console.warn('[pb-shiny]', error);
      palettesLoading = null;   // (lần sau thử lại)
      return {};
    });
  return palettesLoading;
}

/**
 * Sau createBattle, trước khi vẽ: ảnh shiny cho mọi con shiny. Engine đã ghi ở mỗi con shiny các dex nó có thể mang (dạng chính,
 * dạng phụ, Mega, Gmax: fighter.rkShinyDex) và chỉ đọc assets.shiny lúc vẽ, nên điền sau khi dựng trận vẫn kịp.
 * @param {object} assets  ảnh engine đã tải (loadRankedAssets), đã đưa vào createBattle
 * @param {{ rkShinyDex?: Set<string> }[]} fighters  mọi con của các đội (b.teams[].mons)
 */
export async function addShinySheets(assets, fighters) {
  const dexes = new Set(fighters.flatMap((fighter) => [...(fighter.rkShinyDex || [])]));
  if (!dexes.size) return;
  const palettes = await loadPalettes();
  assets.shiny ||= {};
  for (const dex of dexes) {
    const species = assets.species[dex], palette = palettes[dex];
    if (species && palette && !assets.shiny[dex]) assets.shiny[dex] = recolorSpecies(species, palette);
  }
}

function recolorSpecies(species, palette) {
  const swaps = new Map(Object.entries(palette).map(([from, to]) => [parseInt(from, 16), parseInt(to, 16)]));
  const recolored = new Map();   // (nhiều dáng dùng chung một tấm)
  const anims = Object.fromEntries(Object.entries(species.anims).map(([name, anim]) => {
    if (!anim.sheet) return [name, anim];
    if (!recolored.has(anim.sheet)) recolored.set(anim.sheet, recolorSheet(anim.sheet, swaps));
    return [name, { ...anim, sheet: recolored.get(anim.sheet) }];
  }));
  return { ...species, anims };
}

function recolorSheet(sheet, swaps) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: sheet.width, height: sheet.height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sheet, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height), pixels = image.data;
  for (let at = 0; at < pixels.length; at += 4) {
    if (!pixels[at + 3]) continue;
    const to = swaps.get((pixels[at] << 16) | (pixels[at + 1] << 8) | pixels[at + 2]);
    if (to === undefined) continue;
    pixels[at] = to >> 16;
    pixels[at + 1] = (to >> 8) & 0xff;
    pixels[at + 2] = to & 0xff;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
