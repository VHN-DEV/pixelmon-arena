// Bảng đổi tên loài và chiêu của pixelmon sang mã của engine pixelmon-battle (công cụ đồng bộ ghi ra
// src/data/pokemon/pixelmon-battle-keys.js). Hàm thuần, không đọc tệp, để test được.

// "Mr. Mime", "Rotom (Heat)", "Farfetch’d" -> "mrmime", "rotomheat", "farfetchd": so tên không phụ thuộc dấu và cách viết dạng
export function normalizeName(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

// Dạng của pixelmon mà tên không trùng engine (duyệt ngày 2026-12-30). Engine có hình riêng của dạng đó, là loài hay skin (skin là
// cùng Pokémon vẽ khác, đội đấu dùng thẳng khoá của nó); Maushold gốc của engine là nhà bốn con, Gourgeist gốc của engine là cỡ nhỏ.
// Dạng không có hình riêng ở đâu mà cùng hệ với dạng gốc thì mượn hình dạng gốc. Loài không có hình nào vẫn đánh bằng trận cũ.
export const SPECIES_KEY_FIXES = {
  meowstic_f: 'meowsticfemale', indeedee_f: 'indeedeefemale', basculegion_f: 'basculegionfemale', calyrex_ice: 'calyrexicerider',
  basculin_blue_striped: 'basculinblue', tatsugiri_stretchy: 'tatsugiristretchy', tatsugiri_droopy: 'tatsugiridroopy',
  genesect_douse: 'genesectdouse', genesect_shock: 'genesectshock', genesect_burn: 'genesectburn', genesect_chill: 'genesectchill',
  maushold: 'mausholdthree', maushold_four: 'maushold', gourgeist: 'gourgeistP', gourgeist_small: 'gourgeist',
  // mượn hình dạng gốc
  gourgeist_large: 'gourgeistP', gourgeist_super: 'gourgeistP', sinistea_antique: 'sinistea', polteageist_antique: 'polteageist',
  poltchageist_artisan: 'poltchageist', sinistcha_masterpiece: 'sinistcha', dudunsparce_three_segment: 'dudunsparce', oinkologne_f: 'oinkologne',
};

/**
 * Loài của pixelmon -> khoá loài của engine: bảng SPECIES_KEY_FIXES trước, rồi trùng tên; loài gốc (không phải một dạng) thì trùng
 * số Pokédex.
 * @param {Record<string, { name: string, dex: number, formOf?: string }>} pixelmonSpecies
 * @param {{ key: string, name: string, num?: number, dex?: string }[]} engineSpecies  loài đấu hạng rồi tới loài Adventure
 * @returns {{ keys: Record<string, string>, missing: string[] }}
 */
export function matchSpecies(pixelmonSpecies, engineSpecies) {
  const byName = new Map();
  const byDex = new Map();
  for (const species of engineSpecies) {
    const name = normalizeName(species.name);
    if (!byName.has(name)) byName.set(name, species.key);
    const dex = Number(species.num ?? species.dex);
    if (!byDex.has(dex)) byDex.set(dex, species.key);
  }
  const keys = {};
  const missing = [];
  for (const [id, species] of Object.entries(pixelmonSpecies)) {
    const key = SPECIES_KEY_FIXES[id] || byName.get(normalizeName(species.name)) || (!species.formOf ? byDex.get(Number(species.dex)) : undefined);
    if (key) keys[id] = key;
    else missing.push(id);
  }
  return { keys, missing };
}

// Tên chiêu của pixelmon viết khác engine: "Faint Attack" là lỗi chính tả của Feint Attack
const MOVE_NAME_FIXES = { faintattack: 'feintattack' };
const fixMoveName = (name) => MOVE_NAME_FIXES[name] || name;

/**
 * Chiêu của pixelmon -> mã chiêu "chủ:Tên" của engine. Một chiêu có nhiều bản theo loài chủ (sức mạnh, hồi chiêu khác nhau),
 * nên chọn bản mà Adventure của pixelmon-battle hay giao cho loài nhất; chiêu Adventure không dùng thì lấy bản nhiều loài
 * đấu hạng dùng chung nhất. Chiêu không có trong engine thì không có trong bảng: pixelmon khoá chiêu đó.
 * @param {Record<string, { name?: string }>} pixelmonMoves
 * @param {string[]} adventurePoolIds  mọi mã chiêu trong pool của mọi loài Adventure (lặp lại theo số loài dùng)
 * @param {Record<string, { id?: string, name: string }[]>} kits  bộ chiêu của từng loài đấu hạng: chủ -> chiêu
 * @param {(move: object) => string} variantOf  dấu vân tay một bản chiêu (bỏ chủ), để gom các chủ dùng chung một bản
 * @returns {{ moves: Record<string, string>, locked: string[] }}
 */
export function chooseMoveIds(pixelmonMoves, adventurePoolIds, kits, variantOf) {
  const poolUse = new Map();
  // tên chiêu đúng cách viết của engine (để ghép mã "chủ:Tên")
  const kitNames = new Map();
  for (const id of adventurePoolIds) {
    const name = normalizeName(id.slice(id.indexOf(':') + 1));
    if (!poolUse.has(name)) poolUse.set(name, new Map());
    const counts = poolUse.get(name);
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  // tên chiêu -> bản chiêu -> các chủ dùng bản đó
  const kitVariants = new Map();
  for (const [owner, moves] of Object.entries(kits)) {
    for (const move of moves) {
      const name = normalizeName(move.name);
      kitNames.set(name, move.name);
      if (!kitVariants.has(name)) kitVariants.set(name, new Map());
      const variants = kitVariants.get(name);
      const variant = variantOf(move);
      if (!variants.has(variant)) variants.set(variant, []);
      variants.get(variant).push(owner);
    }
  }
  const mostUsedPoolId = (name) => {
    const counts = poolUse.get(name);
    if (!counts) return null;
    return [...counts].sort(([firstId, firstCount], [secondId, secondCount]) => secondCount - firstCount || firstId.localeCompare(secondId))[0][0];
  };
  const mostSharedKitId = (name) => {
    const variants = kitVariants.get(name);
    if (!variants) return null;
    const owners = [...variants.values()].sort((first, second) => second.length - first.length || first[0].localeCompare(second[0]))[0];
    const firstOwner = [...owners].sort()[0];
    return `${firstOwner}:${kitNames.get(name)}`;
  };
  const moves = {};
  const locked = [];
  for (const [id, move] of Object.entries(pixelmonMoves)) {
    const name = fixMoveName(normalizeName(move.name || id));
    const engineId = mostUsedPoolId(name) || mostSharedKitId(name);
    if (engineId) moves[id] = engineId;
    else locked.push(id);
  }
  return { moves, locked };
}
