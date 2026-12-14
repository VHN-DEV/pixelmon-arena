// Bản web (npm run build, Cloudflare deploy) chỉ mang ảnh các loài trong web-roster.json (tools/pick-web-roster.mjs);
// bản APK và lúc dev mang đủ. Trên web, loài khác không liệt kê được như dạng Mega (pokemon.js): không gặp ngoài tự nhiên,
// không vào Pokédex, giải đấu hay trứng bí ẩn, nhưng vẫn tra được theo id, nên Pokémon loài đó trong save, trao đổi
// hay quà từ người chơi bản APK vẫn giữ nguyên, chỉ hiện hình Poké Ball thay ảnh. Nạp sau pokemon.js để bảng tiến hoá ngược đủ mọi loài.
import webRoster from '../../data/pokemon/web-roster.json';

if (import.meta.env.MODE === 'web') {
  const kept = new Set(webRoster);
  for (const id of Object.keys(PG.SPECIES)) if (!kept.has(id)) Object.defineProperty(PG.SPECIES, id, { enumerable: false });
  const MISSING_IMAGE = `${import.meta.env.BASE_URL}assets/items/poke_ball.png`;
  const orMissing = (findUrl) => (speciesId, mon) => (kept.has(speciesId) ? findUrl(speciesId, mon) : MISSING_IMAGE);
  PG.spriteUrl = orMissing(PG.spriteUrl);
  PG.portraitUrl = orMissing(PG.portraitUrl);
}
