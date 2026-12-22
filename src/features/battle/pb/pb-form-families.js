// Họ dạng đổi được trong trận của engine pixelmon-battle (FORMS, FORM_BASE, Mega PMD trong src/offline/js/main.js của kho đó) và các
// khoá engine một trận cần tải thêm cho chúng. Hàm thuần, không đụng PG hay DOM: công cụ đồng bộ (tools/sync-pixelmon-battle.mjs:
// chép ảnh của các dạng chỉ có trong trận, ghi pb/forms.json) và màn trận (pb-forms.js) dùng chung.
// "info" ở đây là bảng loài của engine: INFO của engine (loài đấu hạng, huyền thoại) thêm loài Adventure (mergeEngineInfo).

// Mỗi họ: các dạng đổi qua lại trong trận, dạng đầu là dạng gốc (Aegislash: Stance Change của chính engine, không ở đây)
export const FORM_FAMILIES = [
  ['deoxys', 'deoxysattack', 'deoxysdefense', 'deoxysspeed'], ['rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow'],
  ['meloetta', 'meloettapirouette'], ['darmanitan', 'darmanitanzen'], ['castform', 'castformsunny', 'castformrainy', 'castformsnowy'],
  ['oricorio', 'oricoriopompom', 'oricoriopau', 'oricoriosensu'], ['shaymin', 'shayminsky'], ['landorus', 'landorustherian'],
  ['enamorus', 'enamorustherian'], ['tornadus', 'tornadustherian'], ['thundurus', 'thundurustherian'],
  ['dialga', 'dialgaorigin'], ['palkia', 'palkiaorigin'], ['giratina', 'giratinaorigin'], ['hoopa', 'hoopaunbound'], ['palafin', 'palafinhero'],
  ['eiscue', 'eiscuenoice'], ['zygarde10', 'zygarde', 'zygardecomplete'], ['kyurem', 'kyuremblack', 'kyuremwhite'], ['necrozma', 'necrozmaultra'],
  ['terapagos', 'terapagosterastal'], ['morpeko', 'morpekohangry'], ['cherrim', 'cherrimsunshine'],
  ['genesect', 'genesectdouse', 'genesectshock', 'genesectburn', 'genesectchill'], ['keldeo', 'keldeoresolute'],
  ['zacian', 'zaciancrownedsword'], ['zamazenta', 'zamazentacrownedshield'],
  ['deoxysaltcolor', 'deoxysattackaltcolor', 'deoxysdefensealtcolor', 'deoxysspeedaltcolor'],
];
// Họ đổi theo hệ (Plate của Arceus, Memory của Silvally): mọi khoá bắt đầu bằng tên loài, trừ skin
const TYPE_FORM_SPECIES = ['arceus', 'silvally'];

// Tên dạng khi tên loài không có phần trong ngoặc ("Rotom (Heat)" thì là Heat)
const FORM_BASE_LABELS = {
  meloetta: 'Aria', aegislash: 'Shield', darmanitan: 'Standard', oricorio: 'Baile', shaymin: 'Land', landorus: 'Incarnate', enamorus: 'Incarnate',
  tornadus: 'Incarnate', thundurus: 'Incarnate', dialga: 'Altered', palkia: 'Altered', giratina: 'Altered', hoopa: 'Confined', palafin: 'Zero',
  eiscue: 'Ice Face', zygarde10: '10%', zygarde: '50%', morpeko: 'Full Belly', morpekohangry: 'Hangry', cherrim: 'Overcast',
  cherrimsunshine: 'Sunshine', genesect: 'No Drive', genesectdouse: 'Douse', genesectshock: 'Shock', genesectburn: 'Burn', genesectchill: 'Chill',
  keldeo: 'Ordinary', zacian: 'Hero', zaciancrownedsword: 'Crowned', zamazenta: 'Hero', zamazentacrownedshield: 'Crowned',
};
const DEFAULT_FORM_LABEL = 'Normal';
// thẻ Mega / Nguyên thuỷ của Pokémon PMD ("Mewtwo (Mega Y)")
const MEGA_CARD_NAME = /\((Mega|Primal)\b/;
const REGION_NAME = /\((Alola|Galar|Hisui|Paldea)/;
// Rayquaza không cần đá: mang Dragon Ascent là tiến hoá Mega được (dạng Mega của nó chỉ có ở loài PMD)
const DRAGON_ASCENT_MEGA = 'rayquazamega';
const DRAGON_ASCENT_SPECIES = /^rayquaza(?!mega)/;

/**
 * Bảng loài đầy đủ như trang của pixelmon-battle: INFO của engine, thêm loài Adventure engine chưa có (adv: true).
 * @param {Record<string, object>} rankedInfo  INFO engine xuất ra
 * @param {Record<string, object>} adventureSpecies  pb/adventure/species.json
 * @returns {{ info: Record<string, object>, rosterKeys: string[], skins: Record<string, string[]> }}
 *   rosterKeys: loài không phải skin; skins: loài gốc -> các skin của nó (cùng một Pokémon, vẽ khác)
 */
export function mergeEngineInfo(rankedInfo, adventureSpecies) {
  const info = { ...rankedInfo };
  const rosterKeys = Object.keys(rankedInfo).filter((key) => !rankedInfo[key].skinOf);
  for (const species of Object.values(adventureSpecies)) {
    if (info[species.key]) continue;
    info[species.key] = { ...species, adv: true };
    if (!species.skinOf) rosterKeys.push(species.key);
  }
  const skins = {};
  for (const species of Object.values(adventureSpecies)) {
    if (species.skinOf && info[species.skinOf]) (skins[species.skinOf] ||= []).push(species.key);
  }
  return { info, rosterKeys, skins };
}

/**
 * Khoá engine -> cả họ dạng của nó (thứ tự như FORM_FAMILIES); skin của dạng gốc đổi dạng như dạng gốc.
 * @returns {Record<string, string[]>}
 */
export function buildFormFamilies(info, skins) {
  const typeFamilies = TYPE_FORM_SPECIES.map((species) => [species, ...Object.keys(info).filter((key) => key.startsWith(species) && key !== species && !info[key].skinOf)]);
  const familyOf = {};
  for (const family of [...FORM_FAMILIES, ...typeFamilies]) {
    const present = family.filter((key) => info[key]);
    if (present.length < 2) continue;
    for (const key of present) familyOf[key] = present;
    for (const skin of skins[present[0]] || []) familyOf[skin] ||= [skin, ...present.slice(1)];
  }
  return familyOf;
}

/** Tên một dạng trên nút đổi dạng: Heat, Origin, Hero... */
export function formLabel(key, info) {
  return FORM_BASE_LABELS[key] || info[key]?.name.match(/\((.+)\)/)?.[1] || DEFAULT_FORM_LABEL;
}

export const isMegaCard = (key, info) => MEGA_CARD_NAME.test(info[key]?.name || '');

/**
 * Dạng Mega / Nguyên thuỷ chỉ có ở loài PMD (engine không có đá cho loài đó: Mega Mewtwo Y, Mega Darkrai...), theo nhóm cùng số
 * Pokédex và vùng: khoá loài -> các khoá dạng Mega đó. Trang trận chạy chúng như cơ chế đặc trưng một lần mỗi trận (MEGA_SIG).
 * @returns {Record<string, string[]>}
 */
export function buildPmdMegas(info, rosterKeys) {
  const regionOf = (key) => info[key].name.match(REGION_NAME)?.[1] || '';
  const groups = {};
  for (const key of rosterKeys) (groups[`${info[key].num}|${regionOf(key)}`] ||= []).push(key);
  const megasOf = {};
  for (const keys of Object.values(groups)) {
    const plain = keys.filter((key) => !isMegaCard(key, info));
    const hasEngineStone = keys.some((key) => info[key].mega && !isMegaCard(key, info));
    const megas = keys.filter((key) => isMegaCard(key, info));
    if (!plain.length || hasEngineStone || !megas.length) continue;
    for (const key of plain) megasOf[key] = megas;
  }
  return megasOf;
}

/** Rayquaza tiến hoá Mega nhờ Dragon Ascent: khoá dạng Mega của nó, null nếu không phải Rayquaza hay engine không có dạng đó. */
export function findDragonAscentMega(key, info) {
  return DRAGON_ASCENT_SPECIES.test(key) && info[DRAGON_ASCENT_MEGA] ? DRAGON_ASCENT_MEGA : null;
}

/**
 * Khoá engine một Pokémon có thể cần trong trận ngoài chính nó: các dạng cùng họ, dạng Mega PMD, dạng Mega nhờ Dragon Ascent, và
 * extraKeys của cơ chế riêng (lõi của Minior). Công cụ đồng bộ chép ảnh của chúng cùng ảnh loài đó.
 * @param {string} key
 * @param {{ info: object, familyOf: object, pmdMegas: object, extraKeys?: Record<string, string[]> }} tables
 * @returns {string[]}
 */
export function listBattleFormKeys(key, { info, familyOf, pmdMegas, extraKeys = {} }) {
  const base = info[key]?.skinOf || key;
  const keys = [...(familyOf[key] || []), ...(pmdMegas[base] || []), findDragonAscentMega(key, info), ...(extraKeys[base] || [])];
  return [...new Set(keys.filter((other) => other && other !== key && info[other]))];
}

// Phần một loài Adventure màn trận đọc (tên, hệ, chỉ số, ability, Mega); loài trong họ dạng thêm pool và defaults (form-moves.js đổi
// chiêu theo dạng), mỗi chiêu chỉ những trường nó dùng
const SPECIES_FIELDS = ['key', 'name', 'num', 'types', 'stats', 'ability', 'megaAbility', 'altMegaAbility', 'mega', 'megaLabel', 'altMega', 'altMegaLabel', 'gmax', 'bond', 'skinOf', 'adv'];
const FAMILY_FIELDS = ['defaults'];
const MOVE_FIELDS = ['id', 'name', 'type', 'cat', 'power', 'reach'];
const pickFields = (object, fields) => Object.fromEntries(fields.filter((field) => object[field] !== undefined).map((field) => [field, object[field]]));

/**
 * Bảng dạng cho màn trận của pixelmon (pb/forms.json, công cụ đồng bộ ghi): chỉ phần các loài của pixelmon cần, để trận không phải
 * tải cả adventure/species.json (13 MB, phần lớn là pool chiêu). Loài có sẵn trong INFO của engine không chép lại.
 * @param {{ info: object, familyOf: object, pmdMegas: object }} tables  bảng đầy đủ (mergeEngineInfo, buildFormFamilies, buildPmdMegas)
 * @param {string[]} fightingKeys  khoá engine của các loài pixelmon
 * @param {{ extraKeys?: Record<string, string[]>, otherKeys?: string[], engineKeys: Set<string> }} options
 *   extraKeys: như listBattleFormKeys; otherKeys: khoá trận nào cũng có thể gọi (huyền thoại vòng của Hoopa, mồi của Cramorant)
 * @returns {{ info: Record<string, object>, familyOf: Record<string, string[]>, pmdMegas: Record<string, string[]> }}
 */
export function buildFormsTable(tables, fightingKeys, { extraKeys = {}, otherKeys = [], engineKeys }) {
  const { info, familyOf, pmdMegas } = tables;
  const formKeysOf = Object.fromEntries(fightingKeys.map((key) => [key, listBattleFormKeys(key, { ...tables, extraKeys })]));
  const keys = new Set([...fightingKeys, ...Object.values(formKeysOf).flat(), ...otherKeys].filter((key) => info[key]));
  const table = { info: {}, familyOf: {}, pmdMegas: {} };
  for (const key of keys) {
    if (familyOf[key]) table.familyOf[key] = familyOf[key];
    const base = info[key].skinOf || key;
    if (pmdMegas[base]) table.pmdMegas[base] = pmdMegas[base];
    if (engineKeys.has(key)) continue;
    const species = pickFields(info[key], familyOf[key] ? [...SPECIES_FIELDS, ...FAMILY_FIELDS] : SPECIES_FIELDS);
    if (familyOf[key]) species.pool = (info[key].pool || []).map((move) => pickFields(move, MOVE_FIELDS));
    table.info[key] = species;
  }
  return table;
}
