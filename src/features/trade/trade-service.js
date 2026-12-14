// Trao đổi giữa người chơi qua Firestore, cần đăng nhập Google (platform/cloud/cloud-save.js).
// - Bảng offer chung (offers/{id}): đăng một Pokémon kèm loài muốn nhận (ai có loài đó thì nhận offer)
//   hoặc kèm giá tiền (ai đủ tiền thì mua).
//   Pokémon đăng lên rời khỏi save ngay, nằm trong offer cho tới khi có người nhận hoặc chủ rút lại.
// - Phòng với bạn bè (rooms/{mã}): mỗi bên chọn tuỳ ý Pokémon, vật phẩm và tiền để đưa (để trống cũng được, tức là nhận quà),
//   cả hai xác nhận thì đổi.
// Luôn ghi Firestore trong transaction trước, xong mới đổi save trên máy và lưu ngay. Nhờ vậy lỗi mạng giữa chừng
// không làm ai mất Pokémon: hoặc chưa có gì thay đổi, hoặc phần còn lại được nhận ở lần mở màn trao đổi sau.
// Luật quyền ghi nằm ở firestore.rules.
// Ai đưa đi Pokémon, vật phẩm hay tiền thì trả phí chuyển cho phần đó (social/transfer-fees.js), như khi tặng quà cho bạn bè.
// Tặng quà cho bạn bè (social/social-session.js) cũng đổi save qua các hàm ở đây.
import { sanitizeTradedMon, sanitizeTradedItems, sanitizeTradedMoney, isTradeableItem } from './trade-rules.js';
import { findTransferFee, findMonFee, findMoneyFee } from '../social/transfer-fees.js';

(function () {
  const MAX_OPEN_OFFERS = 3;
  // shortcut: bảng chỉ đọc tối đa 100 offer đang mở (không sắp xếp phía server để khỏi cần composite index), thêm phân trang khi có nhiều người chơi
  const BOARD_LIMIT = 100;
  const ROOM_CODE_LENGTH = 6;
  const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // bỏ O/0, I/1/L để đọc mã cho nhau không nhầm
  const ROOM_CREATE_ATTEMPTS = 5;

  function firestore() {
    return PG.CloudSave.firestore();
  }

  function currentUid() {
    return PG.CloudSave.user.uid;
  }

  function dataTables() {
    return { species: PG.SPECIES, moves: PG.MOVES, items: PG.ITEMS, maxMoves: PG.CONFIG.MAX_MOVES };
  }

  function trainerName(game) {
    return game.state.playerName || 'Trainer';
  }

  function serializeMon(mon) {
    return JSON.stringify(mon.toJSON());
  }

  // Pokémon của vùng đang chơi (đội và Box); đội của vùng kia nằm trong stash, không đem ra đổi
  function ownedMons(game) {
    return [...game.state.party, ...game.state.box];
  }

  function removeMon(game, mon) {
    const state = game.state;
    const partyIndex = state.party.indexOf(mon);
    if (partyIndex >= 0) state.party.splice(partyIndex, 1);
    else state.box.splice(state.box.indexOf(mon), 1);
    // đội không được trống: đưa con đầu tiên trong Box lên đội
    if (!state.party.length && state.box.length) state.party.push(state.box.shift());
  }

  function receiveMon(game, monData) {
    const mon = PG.Pokemon.fromJSON(monData);
    game.receivePokemon(mon);
    return mon;
  }

  // Bóng nằm trong state.balls, món khác trong state.items
  function bagCount(game, id) {
    const pocket = PG.ITEMS[id].ball ? game.state.balls : game.state.items;
    return pocket[id] || 0;
  }

  function changeBagCount(game, id, delta) {
    const pocket = PG.ITEMS[id].ball ? game.state.balls : game.state.items;
    pocket[id] = (pocket[id] || 0) + delta;
  }

  function assertKeepsOnePokemon(game, givingCount) {
    if (ownedMons(game).length - givingCount < 1) throw new Error(PG.t('Keep at least one Pokémon with you.'));
  }

  // mons: Pokémon trong save hoặc dữ liệu đọc từ phần đưa (species, level, shiny, fusedWith)
  function transferFee(gift) {
    return findTransferFee(gift, { species: PG.SPECIES, items: PG.ITEMS });
  }

  function assertCanPay(game, total) {
    if (game.state.money < total) throw new Error(PG.t('You need ₽ {money} for this, including the transfer fee.', { money: total.toLocaleString() }));
  }

  // Phí của phần mình đưa trong phòng trao đổi, tính lại từ chính dữ liệu đã gửi lên; Pokémon hỏng dữ liệu không tính phí
  function roomOfferFee(offer) {
    const tables = dataTables();
    const mons = offer.mons.map((json) => sanitizeTradedMon(json, tables)).filter(Boolean);
    return transferFee({ mons, items: sanitizeTradedItems(offer.items, PG.ITEMS), money: sanitizeTradedMoney(offer.money) });
  }

  function toRecord(snapshot) {
    return { id: snapshot.id, ...snapshot.data() };
  }

  function createRoomCode() {
    const randomValues = crypto.getRandomValues(new Uint32Array(ROOM_CODE_LENGTH));
    return Array.from(randomValues, (value) => ROOM_CODE_ALPHABET[value % ROOM_CODE_ALPHABET.length]).join('');
  }

  function otherRole(role) {
    return role === 'host' ? 'guest' : 'host';
  }

  function isOfferEmpty(offer) {
    return !offer.mons.length && !Object.keys(offer.items).length && !sanitizeTradedMoney(offer.money);
  }

  function parseMonUid(json) {
    try {
      return JSON.parse(json).uid;
    } catch (error) {
      console.warn('Trade room: one of your offered Pokémon could not be read.', error);
      return null;
    }
  }

  const Trade = {
    MAX_OPEN_OFFERS,
    bagCount,
    ownedMons,
    transferFee,
    roomOfferFee,

    // Chỉ trao đổi khi save đã khớp với cloud. Nếu không, chọn lại bản lưu khác có thể làm Pokémon đã đổi quay về.
    isAvailable() {
      return !!(PG.CloudSave.user && PG.CloudSave.isSynced);
    },

    tradeableItemIds(game) {
      return Object.keys(PG.ITEMS).filter((id) => isTradeableItem(PG.ITEMS, id) && bagCount(game, id) > 0);
    },

    // Pokémon trong offer hoặc phòng của người khác, để hiển thị; null nếu dữ liệu không hợp lệ
    readMon(json) {
      const monData = sanitizeTradedMon(json, dataTables());
      return monData ? PG.Pokemon.fromJSON(monData) : null;
    },

    readItems(raw) {
      return sanitizeTradedItems(raw, PG.ITEMS);
    },

    readMoney(offer) {
      return sanitizeTradedMoney(offer.money);
    },

    // giá của offer bán trên bảng; 0 nếu offer đổi lấy Pokémon
    readPrice(offer) {
      return sanitizeTradedMoney(offer.price);
    },

    // uid các Pokémon của mình đang nằm trong phần mình đưa ở phòng trao đổi
    offeredUids(offer) {
      return offer.mons.map(parseMonUid).filter(Boolean);
    },

    // ---------- bảng offer chung ----------
    async listBoard() {
      const { db, api } = firestore();
      const snapshot = await api.getDocs(api.query(api.collection(db, 'offers'), api.where('status', '==', 'open'), api.limit(BOARD_LIMIT)));
      return snapshot.docs.map(toRecord)
        .filter((offer) => offer.ownerUid !== currentUid() && (this.readPrice(offer) > 0 || Object.hasOwn(PG.SPECIES, offer.wantSpecies)))
        .sort((a, b) => b.createdAt - a.createdAt);
    },

    async listMyOffers() {
      const { db, api } = firestore();
      const snapshot = await api.getDocs(api.query(api.collection(db, 'offers'), api.where('ownerUid', '==', currentUid())));
      return snapshot.docs.map(toRecord);
    },

    // Đổi lấy một loài (wantSpecies, price = 0) hoặc bán lấy tiền (price > 0), đúng một trong hai.
    async postOffer(game, mon, wantSpecies, price = 0) {
      if (price !== 0) {
        if (sanitizeTradedMoney(price) !== price) throw new Error(PG.t('Enter a price from ₽ 1 to ₽ 9,999,999.'));
      } else if (!Object.hasOwn(PG.SPECIES, wantSpecies)) {
        throw new Error(PG.t('Choose the Pokémon you want.'));
      }
      assertKeepsOnePokemon(game, 1);
      // phí chuyển trả lúc đăng; rút offer về thì được trả lại
      const fee = findMonFee(mon, PG.SPECIES);
      assertCanPay(game, fee);
      const openOffers = (await this.listMyOffers()).filter((offer) => offer.status === 'open');
      if (openOffers.length >= MAX_OPEN_OFFERS) throw new Error(PG.t('You can have up to {count} offers at a time.', { count: MAX_OPEN_OFFERS }));
      const { db, api } = firestore();
      await api.addDoc(api.collection(db, 'offers'), {
        ownerUid: currentUid(), ownerName: trainerName(game), mon: serializeMon(mon),
        species: mon.baseSpecies, level: mon.level, shiny: mon.shiny, ...(price ? { price } : { wantSpecies }), status: 'open', createdAt: Date.now(),
      });
      removeMon(game, mon);
      game.state.money -= fee;
      game.save();
    },

    // Nhận offer đang mở: đưa mon của mình (offer đổi) hoặc trả tiền (offer bán, mon = null). Trả về Pokémon nhận được.
    async acceptOffer(game, offerId, mon = null) {
      const { db, api } = firestore();
      const ref = api.doc(db, 'offers', offerId);
      let receivedData = null, price = 0, fee = 0;
      await api.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists() || snapshot.data().status !== 'open') throw new Error(PG.t('This offer is no longer available.'));
        const offer = snapshot.data();
        price = this.readPrice(offer);
        if (!price && (!mon || offer.wantSpecies !== mon.baseSpecies)) throw new Error(PG.t('This trainer wants a different Pokémon.'));
        fee = price ? findMoneyFee(price) : findMonFee(mon, PG.SPECIES);
        assertCanPay(game, price + fee);
        receivedData = sanitizeTradedMon(offer.mon, dataTables());
        if (!receivedData) throw new Error(PG.t('This offer has broken Pokémon data.'));
        const update = { status: 'taken', takerUid: currentUid(), takerName: trainerName(game) };
        if (!price) update.takerMon = serializeMon(mon);
        transaction.update(ref, update);
      });
      game.state.money -= price + fee;
      if (!price) removeMon(game, mon);
      const received = receiveMon(game, receivedData);
      game.save();
      return received;
    },

    // Đóng offer của mình: còn mở thì lấy lại Pokémon đã đăng; đã có người nhận thì lấy Pokémon họ đưa, hoặc tiền nếu là offer bán.
    // Trả về { kind, mon, money, soldName, partnerName }; kind là 'returned', 'traded', 'sold'
    // hoặc 'broken' (Pokémon người kia đưa có dữ liệu hỏng, mon là null).
    async closeOffer(game, offerId) {
      const { db, api } = firestore();
      const ref = api.doc(db, 'offers', offerId);
      let offer = null;
      await api.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error(PG.t('This offer is already closed.'));
        offer = snapshot.data();
        transaction.delete(ref);
      });
      const isTraded = offer.status === 'taken';
      const partnerName = offer.takerName || '';
      const price = this.readPrice(offer);
      if (isTraded && price) {
        game.state.money += price;
        game.save();
        const soldMon = this.readMon(offer.mon);
        return { kind: 'sold', money: price, soldName: soldMon ? soldMon.name : PG.t('your Pokémon'), partnerName };
      }
      const monData = sanitizeTradedMon(isTraded ? offer.takerMon : offer.mon, dataTables());
      const mon = monData ? receiveMon(game, monData) : null;
      // không ai nhận: Pokémon quay về và phí chuyển đã trả lúc đăng được trả lại
      if (!isTraded && monData) game.state.money += findMonFee(monData, PG.SPECIES);
      game.save();
      let kind = isTraded ? 'traded' : 'returned';
      if (isTraded && !mon) kind = 'broken';
      return { kind, mon, partnerName };
    },

    // ---------- phòng trao đổi với bạn bè ----------
    async createRoom(game) {
      const { db, api } = firestore();
      const emptyOffer = { mons: [], items: {} };
      for (let attempt = 0; attempt < ROOM_CREATE_ATTEMPTS; attempt++) {
        const code = createRoomCode();
        const ref = api.doc(db, 'rooms', code);
        const isCreated = await api.runTransaction(db, async (transaction) => {
          if ((await transaction.get(ref)).exists()) return false;
          transaction.set(ref, {
            hostUid: currentUid(), hostName: trainerName(game), guestUid: null, guestName: null,
            hostOffer: emptyOffer, guestOffer: emptyOffer, hostReady: false, guestReady: false,
            status: 'open', hostClaimed: false, guestClaimed: false, createdAt: Date.now(),
          });
          return true;
        });
        if (isCreated) return code;
      }
      throw new Error(PG.t('Could not create a trade room. Please try again.'));
    },

    async joinRoom(game, code) {
      const { db, api } = firestore();
      const ref = api.doc(db, 'rooms', code);
      await api.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error(PG.t('No trade room has this code.'));
        const room = snapshot.data();
        if (room.hostUid === currentUid()) throw new Error(PG.t('This is your own room. Give the code to your friend.'));
        if (room.status !== 'open') throw new Error(PG.t('This trade is already finished.'));
        if (room.guestUid === currentUid()) return;
        if (room.guestUid) throw new Error(PG.t('This trade room is full.'));
        transaction.update(ref, { guestUid: currentUid(), guestName: trainerName(game) });
      });
    },

    async readRoom(code) {
      const { db, api } = firestore();
      const snapshot = await api.getDoc(api.doc(db, 'rooms', code));
      return snapshot.exists() ? snapshot.data() : null;
    },

    roleIn(room) {
      return room.hostUid === currentUid() ? 'host' : 'guest';
    },

    // Đổi phần mình đưa. Bên kia phải xác nhận lại, nên cả hai cờ sẵn sàng đều tắt.
    async setRoomOffer(game, code, role, mons, items, money = 0) {
      assertKeepsOnePokemon(game, mons.length);
      for (const [id, count] of Object.entries(items)) {
        if (!isTradeableItem(PG.ITEMS, id) || count < 1 || count > bagCount(game, id)) throw new Error(PG.t('You do not have that many of this item.'));
      }
      if (!Number.isInteger(money) || money < 0 || money > game.state.money) throw new Error(PG.t('Enter an amount of money you have.'));
      assertCanPay(game, money + transferFee({ mons, items, money }));
      const offer = { mons: mons.map(serializeMon), items };
      if (money) offer.money = money;   // không đưa tiền thì không ghi khoá money
      const { db, api } = firestore();
      await api.updateDoc(api.doc(db, 'rooms', code), {
        [`${role}Offer`]: offer,
        hostReady: false,
        guestReady: false,
      });
    },

    // Xác nhận đúng phần bên kia mà người chơi đang thấy (seenOtherOffer). Bên kia vừa đổi thì dừng để xem lại.
    // Người xác nhận sau cùng chốt phòng (status 'done').
    async confirmRoom(game, code, role, seenOtherOffer) {
      const { db, api } = firestore();
      const ref = api.doc(db, 'rooms', code);
      const other = otherRole(role);
      await api.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error(PG.t('Your friend left the trade.'));
        const room = snapshot.data();
        if (room.status !== 'open') return;
        if (!room.guestUid) throw new Error(PG.t('Wait for your friend to join.'));
        if (JSON.stringify(room[`${other}Offer`]) !== JSON.stringify(seenOtherOffer)) throw new Error(PG.t('Your friend changed their offer. Check it again.'));
        if (isOfferEmpty(room.hostOffer) && isOfferEmpty(room.guestOffer)) throw new Error(PG.t('Add something to trade first.'));
        const myOffer = room[`${role}Offer`];
        assertCanPay(game, sanitizeTradedMoney(myOffer.money) + roomOfferFee(myOffer));
        const update = { [`${role}Ready`]: true };
        if (room[`${other}Ready`]) update.status = 'done';
        transaction.update(ref, update);
      });
    },

    // Phòng đã chốt: đánh dấu đã nhận (bên nhận sau cùng xoá phòng), rồi đổi đồ trong save.
    // Trả về { mons, items, money, brokenCount, partnerName }: những gì nhận được và số Pokémon bị bỏ vì dữ liệu hỏng.
    async completeRoom(game, code) {
      const { db, api } = firestore();
      const ref = api.doc(db, 'rooms', code);
      let room = null, role = null;
      await api.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error(PG.t('This trade room is gone.'));
        room = snapshot.data();
        role = this.roleIn(room);
        if (room.status !== 'done') throw new Error(PG.t('This trade is not finished yet.'));
        if (room[`${role}Claimed`]) throw new Error(PG.t('You already received this trade.'));
        if (room[`${otherRole(role)}Claimed`]) transaction.delete(ref);
        else transaction.update(ref, { [`${role}Claimed`]: true });
      });
      const myOffer = room[`${role}Offer`], theirOffer = room[`${otherRole(role)}Offer`];
      const fee = roomOfferFee(myOffer);
      const givenUids = this.offeredUids(myOffer);
      for (const mon of ownedMons(game).filter((owned) => givenUids.includes(owned.uid))) removeMon(game, mon);
      for (const [id, count] of Object.entries(sanitizeTradedItems(myOffer.items, PG.ITEMS))) {
        changeBagCount(game, id, -Math.min(count, bagCount(game, id)));
      }
      // shortcut: vật phẩm và tiền không bị giữ lại lúc xác nhận; ai chốt xong mà đóng game trước khi nhận rồi tiêu bớt
      // thì chỉ bị trừ phần còn lại. Giữ cọc khi xác nhận (như Pokémon trên bảng offer) nếu có người lợi dụng.
      game.state.money -= Math.min(sanitizeTradedMoney(myOffer.money) + fee, game.state.money);
      const tables = dataTables();
      const validMons = theirOffer.mons.map((json) => sanitizeTradedMon(json, tables)).filter(Boolean);
      const brokenCount = theirOffer.mons.length - validMons.length;
      if (brokenCount) console.warn(`Trade room ${code}: skipped ${brokenCount} Pokémon with broken data.`);
      const mons = validMons.map((monData) => receiveMon(game, monData));
      const items = sanitizeTradedItems(theirOffer.items, PG.ITEMS);
      for (const [id, count] of Object.entries(items)) changeBagCount(game, id, count);
      const money = sanitizeTradedMoney(theirOffer.money);
      game.state.money += money;
      game.save();
      return { mons, items, money, brokenCount, partnerName: room[`${otherRole(role)}Name`] || PG.t('your friend') };
    },

    // Rời phòng chưa chốt thì xoá phòng. Phòng đã chốt thì giữ lại để hai bên nhận đồ.
    async leaveRoom(code) {
      const { db, api } = firestore();
      const ref = api.doc(db, 'rooms', code);
      await api.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists() && snapshot.data().status === 'open') transaction.delete(ref);
      });
    },

    // ---------- quà cho bạn bè (social/social-session.js) ----------
    // Kiểm tra quà { mons, items, money } (Pokémon trong save) trước khi gửi; trả về { payload, fee }: chuỗi JSON gửi đi và phí chuyển
    prepareGift(game, { mons, items, money }) {
      const ownedUids = new Set(ownedMons(game).map((mon) => mon.uid));
      if (!mons.every((mon) => ownedUids.has(mon.uid))) throw new Error(PG.t('That Pokémon is no longer with you.'));
      assertKeepsOnePokemon(game, mons.length);
      for (const [id, count] of Object.entries(items)) {
        if (!isTradeableItem(PG.ITEMS, id) || !Number.isInteger(count) || count < 1 || count > bagCount(game, id)) throw new Error(PG.t('You do not have that many of this item.'));
      }
      if (!Number.isInteger(money) || money < 0) throw new Error(PG.t('Enter an amount of money you have.'));
      if (!mons.length && !Object.keys(items).length && !money) throw new Error(PG.t('Choose something to give.'));
      const fee = transferFee({ mons, items, money });
      assertCanPay(game, money + fee);
      const payload = JSON.stringify({ mons: mons.map(serializeMon), items, ...(money ? { money } : {}) });
      return { payload, fee };
    },

    // Máy chủ đã nhận quà: lúc này mới lấy đồ và phí ra khỏi save
    takeGiftFromSave(game, { mons, items, money }, fee) {
      for (const mon of mons) removeMon(game, mon);
      for (const [id, count] of Object.entries(items)) changeBagCount(game, id, -count);
      game.state.money -= money + fee;
      game.save();
    },

    // Quà nhận từ bạn bè (chuỗi JSON từ máy người khác): chỉ giữ phần hợp lệ, như đồ trao đổi
    readGift(payload) {
      let raw = null;
      try {
        raw = JSON.parse(payload);
      } catch (error) {
        console.warn('Gift: could not read a gift.', error);
      }
      const gift = raw !== null && typeof raw === 'object' ? raw : {};
      const tables = dataTables();
      const monList = Array.isArray(gift.mons) ? gift.mons : [];
      const monData = monList.map((json) => sanitizeTradedMon(json, tables)).filter(Boolean);
      return { monData, brokenCount: monList.length - monData.length, items: sanitizeTradedItems(gift.items, PG.ITEMS), money: sanitizeTradedMoney(gift.money) };
    },

    // Cho quà vào save; trả về { mons, items, money, brokenCount }
    receiveGift(game, payload) {
      const { monData, brokenCount, items, money } = this.readGift(payload);
      if (brokenCount) console.warn(`Gift: skipped ${brokenCount} Pokémon with broken data.`);
      const mons = monData.map((data) => receiveMon(game, data));
      for (const [id, count] of Object.entries(items)) changeBagCount(game, id, count);
      game.state.money += money;
      game.save();
      return { mons, items, money, brokenCount };
    },

    // Mở màn trao đổi: nhận những gì còn chờ (offer đã có người nhận, phòng đã chốt mà chưa nhận)
    // và dọn phòng cũ chưa chốt (tab bị đóng giữa chừng). Trả về danh sách thông báo cho người chơi.
    async collectPendingTrades(game) {
      const { db, api } = firestore();
      const notices = [];
      for (const offer of (await this.listMyOffers()).filter((record) => record.status === 'taken')) {
        notices.push(await this.closeOffer(game, offer.id));
      }
      const roomQueries = ['hostUid', 'guestUid'].map((field) => api.getDocs(api.query(api.collection(db, 'rooms'), api.where(field, '==', currentUid()))));
      const rooms = (await Promise.all(roomQueries)).flatMap((snapshot) => snapshot.docs);
      for (const roomSnapshot of rooms) {
        const room = roomSnapshot.data();
        if (room.status === 'open') {
          await this.leaveRoom(roomSnapshot.id);
        } else if (!room[`${this.roleIn(room)}Claimed`]) {
          notices.push({ kind: 'room', ...(await this.completeRoom(game, roomSnapshot.id)) });
        }
      }
      return notices;
    },
  };

  PG.Trade = Trade;
})();
