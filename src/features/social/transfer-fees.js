// Phí chuyển đồ cho người chơi khác: tặng quà cho bạn bè, phòng trao đổi và bảng offer đều tính theo cùng một bảng giá.
// Ai đưa đi thứ gì thì trả phí cho thứ đó, nên cày tài khoản phụ rồi dồn đồ sang tài khoản chính tốn nhiều tiền,
// còn thỉnh thoảng tặng bạn một món thì vẫn rẻ. Phí đi theo giá trị của món đồ.

// Pokémon: theo cấp; con shiny hay huyền thoại (kể cả loài chỉ có qua sự kiện) đắt gấp RARE_MON_FEE_MULTIPLIER
export const FEE_PER_MON_LEVEL = 200;
export const RARE_MON_FEE_MULTIPLIER = 3;
// Vật phẩm: một phần giá bán ở shop; món không bán ở shop tính như giá UNPRICED_ITEM_PRICE
export const ITEM_FEE_SHARE = 0.2;
export const UNPRICED_ITEM_PRICE = 1000;
// Tiền: mất một phần số tiền đưa đi
export const MONEY_FEE_SHARE = 0.1;

function isRareMon(mon, speciesTable) {
  const species = speciesTable[mon.species];
  return mon.shiny === true || Boolean(species && (species.legendary || species.mythical));
}

// mon: { species, level, shiny, fusedWith? } (Pokémon hay dữ liệu toJSON của nó). Dạng ghép (Kyurem-Black) mang theo cả con ghép vào.
export function findMonFee(mon, speciesTable) {
  const fee = FEE_PER_MON_LEVEL * mon.level * (isRareMon(mon, speciesTable) ? RARE_MON_FEE_MULTIPLIER : 1);
  return fee + (mon.fusedWith ? findMonFee(mon.fusedWith, speciesTable) : 0);
}

export function findItemFee(itemsTable, id, count) {
  const price = itemsTable[id].price || UNPRICED_ITEM_PRICE;
  return Math.ceil(price * ITEM_FEE_SHARE * count);
}

export function findMoneyFee(amount) {
  return Math.ceil(amount * MONEY_FEE_SHARE);
}

// Phí cho cả phần đưa đi { mons, items: { id: số lượng }, money }; tables: { species, items }
export function findTransferFee({ mons = [], items = {}, money = 0 }, tables) {
  const monFees = mons.reduce((sum, mon) => sum + findMonFee(mon, tables.species), 0);
  const itemFees = Object.entries(items).reduce((sum, [id, count]) => sum + findItemFee(tables.items, id, count), 0);
  return monFees + itemFees + findMoneyFee(money);
}
