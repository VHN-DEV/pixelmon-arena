// Dạng đổi được ngoài trận: Rotom đổi thiết bị, Arceus theo Plate đã dùng, Kyurem ghép với Zekrom, Keldeo biết Secret Sword...
// Dữ liệu dạng trong roster.js (tools/import-pixelmon-battle.mjs): changeForms trên loài gốc; formItem, fusePartner, requiredMove trên dạng
// (loài gốc cũng có formItem khi món đưa về nó: Red Nectar đưa Oricorio về điệu Baile).
// Hàm thuần, nhận bảng loài và bảng món làm tham số: dùng chung cho Pokemon (pokemon.js), trao đổi và đấu với bạn (trade-rules.js).

// Loài gốc của dạng đổi được (Rotom của Rotom-Heat); loài khác, kể cả dạng chọn lúc sinh ra (Pumpkaboo nhỏ), là chính nó
export function findFormBase(species, id) {
  const base = species[id].formOf;
  return base && species[base].changeForms?.includes(id) ? base : id;
}

// Loài gốc và các dạng đổi được của nó, loài gốc đứng đầu; loài không đổi dạng được chỉ có chính nó
export function listFormFamily(species, id) {
  const base = findFormBase(species, id);
  return [base, ...(species[base].changeForms || [])];
}

// Các dạng chọn được của họ có dạng theo món đã dùng (Arceus: Plate dùng lên nó thì mất, nó nhớ hệ đó mãi): loài gốc và dạng của
// mỗi món trong usedFormItems; null nếu họ này không đổi dạng theo cách đó
export function listRememberedForms(species, items, id, usedFormItems = []) {
  const family = listFormFamily(species, id);
  if (!family.some(form => items[species[form].formItem]?.remembered)) return null;
  return family.filter(form => form === family[0] || usedFormItems.includes(species[form].formItem));
}

// Dạng hợp lệ của một con Pokémon mon: { species, item, moves, partner, usedFormItems } (partner: loài của Pokémon đang ghép vào, nếu có).
//   - dạng ghép (Kyurem-Black) cần đúng Pokémon ghép (Zekrom), thiếu thì về loài gốc;
//   - họ có dạng theo món đã dùng (Arceus) giữ dạng người chơi chọn nếu đã mở (listRememberedForms), không thì về loài gốc;
//     Plate đang cầm chỉ làm chiêu cùng hệ mạnh hơn;
//   - họ có dạng theo món cầm (Silvally và Memory, Giratina và Griseous Core...) luôn mang dạng của món đang cầm,
//     không cầm món nào của họ thì là loài gốc; họ có dạng theo chiêu (Keldeo) cũng vậy với chiêu đang biết;
//   - dạng đổi bằng đồ quan trọng hay mật hoa thì giữ nguyên: đổi lúc nào là việc của người chơi.
export function findLegalForm(species, items, mon) {
  const family = listFormFamily(species, mon.species);
  const { fusePartner } = species[mon.species];
  if (fusePartner) return mon.partner === fusePartner ? mon.species : family[0];
  const rememberedForms = listRememberedForms(species, items, mon.species, mon.usedFormItems);
  if (rememberedForms) return rememberedForms.includes(mon.species) ? mon.species : family[0];
  const heldForms = family.filter(id => items[species[id].formItem]?.hold);
  if (heldForms.length) return heldForms.find(id => species[id].formItem === mon.item) || family[0];
  const moveForms = family.filter(id => species[id].requiredMove);
  if (moveForms.length) return moveForms.find(id => mon.moves.includes(species[id].requiredMove)) || family[0];
  return mon.species;
}

// Các dạng con Pokémon đang là loài id đổi sang được khi dùng món itemId từ túi:
//   - đồ quan trọng (đồ điện cho Rotom, Meteorite, DNA Splicers...) dùng mãi: sang các dạng của món đó, và về loài gốc khi đang ở
//     một dạng của món đó; dạng ghép chỉ tách ra được (về loài gốc), không sang thẳng dạng ghép khác như bản gốc;
//   - mật hoa (dùng một lần) đổi sang đúng dạng của nó, kể cả loài gốc; Plate cũng vậy với Arceus (con đó nhớ hệ, Pokemon.itemForms);
//   - món cầm không dùng từ túi: cầm vào là đổi (findLegalForm).
export function listItemForms(species, items, id, itemId) {
  const item = items[itemId];
  if (!item?.use) return [];
  const family = listFormFamily(species, id), base = family[0];
  const isCurrentFormItem = species[id].formItem === itemId;
  if (species[id].fusePartner) return item.key && isCurrentFormItem ? [base] : [];
  return family.filter(form => form !== id && (species[form].formItem === itemId || (item.key && isCurrentFormItem && form === base)));
}
