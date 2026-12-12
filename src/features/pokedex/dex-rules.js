// Pokédex theo loài như National Dex của game gốc: mỗi số Pokédex là một mục, các dạng cùng số (vùng miền, đổi dạng, cỡ, con cái...)
// nằm trong mục đó. Thấy hay bắt dạng nào thì tính cho cả loài. Lọc theo tình trạng và thế hệ, tìm theo tên, số hoặc hệ, chia trang.
// Module thuần: nhận bảng loài (PG.SPECIES) và danh sách đã thấy / đã bắt dạng Set, không đọc PG.

// số thẻ mỗi trang: chia hết cho 2, 3, 4, 6 và 8 cột nên trang đầy không lẻ hàng ở hầu hết bề rộng màn hình
export const DEX_PAGE_SIZE = 48;

// vùng đất của thế hệ 1–9 (tên nơi chốn giữ tiếng Anh như trong game)
export const GENERATION_REGIONS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea'];

// tìm theo hệ khi gõ từ 2 chữ trở lên ("lử" hay "fi" là Lửa / Fire), 1 chữ thì quá nhiều hệ trùng
const MIN_TYPE_QUERY = 2;

const STATUS_FILTERS = {
  all: () => true,
  caught: (status) => status === 'caught',
  seen: (status) => status === 'seen',
  missing: (status) => status === 'unknown',
};

// Chữ để so khi tìm: thường, bỏ dấu (gõ "lua" vẫn ra Lửa, "flabebe" ra Flabébé)
export function normalizeSearch(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
}

// [{ dex, id, forms }] theo số Pokédex; id là mục đầu tiên của số đó trong bảng (dạng gốc), forms gồm cả id
export function groupDexEntries(species) {
  const byDex = new Map();
  for (const [id, entry] of Object.entries(species)) {
    const group = byDex.get(entry.dex);
    if (group) group.forms.push(id);
    else byDex.set(entry.dex, { dex: entry.dex, id, forms: [id] });
  }
  return [...byDex.values()].sort((a, b) => a.dex - b.dex);
}

// Tình trạng của một dạng hay cả mục: 'caught', 'seen' hoặc 'unknown' (chưa thấy lần nào)
export function findFormStatus(id, seen, caught) {
  return caught.has(id) ? 'caught' : seen.has(id) ? 'seen' : 'unknown';
}
export function findEntryStatus(entry, seen, caught) {
  if (entry.forms.some(id => caught.has(id))) return 'caught';
  return entry.forms.some(id => seen.has(id)) ? 'seen' : 'unknown';
}

// Số liệu hoàn thành: seen gồm cả loài đã bắt
export function countDex(entries, species, seen, caught) {
  const statuses = entries.map(entry => findEntryStatus(entry, seen, caught));
  const legendary = entries.map(entry => Boolean(species[entry.id].legendary));
  return {
    total: entries.length,
    caught: statuses.filter(status => status === 'caught').length,
    seen: statuses.filter(status => status !== 'unknown').length,
    legendTotal: legendary.filter(Boolean).length,
    legendCaught: statuses.filter((status, i) => legendary[i] && status === 'caught').length,
  };
}

// Các mục hợp bộ lọc { status, gen (0: mọi thế hệ), legendary (chỉ loài huyền thoại, cả thần thoại), query }. Gõ số thì tìm đúng số Pokédex; gõ chữ thì tìm trong tên và hệ
// của những dạng đã thấy, để Pokédex không lộ loài chưa gặp. typeNames: { fire: 'Lửa', ... } tên hệ theo ngôn ngữ đang dùng.
export function filterDex(entries, species, { status = 'all', gen = 0, legendary = false, query = '' }, seen, caught, typeNames) {
  const text = normalizeSearch(query);
  const number = /^#?\d+$/.test(text) ? Number(text.replace('#', '')) : null;
  const types = text.length >= MIN_TYPE_QUERY && number === null
    ? Object.keys(typeNames).filter(type => type.startsWith(text) || normalizeSearch(typeNames[type]).startsWith(text))
    : [];
  return entries.filter(entry => {
    const base = species[entry.id];
    if (gen && base.gen !== gen) return false;
    if (legendary && !base.legendary) return false;
    if (!STATUS_FILTERS[status](findEntryStatus(entry, seen, caught))) return false;
    if (!text) return true;
    if (number !== null) return entry.dex === number;
    return entry.forms
      .filter(id => seen.has(id) || caught.has(id))
      .some(id => normalizeSearch(species[id].name).includes(text) || species[id].types.some(type => types.includes(type)));
  });
}

// Trang page (đếm từ 1, ngoài khoảng thì kéo về trang gần nhất) của list
export function pageOf(list, page, size = DEX_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: list.slice((current - 1) * size, current * size), page: current, pages };
}
