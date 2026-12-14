// Màn trao đổi online: bảng offer chung và phòng trao đổi với bạn bè. Nghiệp vụ nằm ở features/trade/trade-service.js.
// Mọi chữ đến từ người chơi khác (tên, mã offer) đều được thoát HTML trước khi chèn vào giao diện.
(function () {
  const { SPECIES, ITEMS, TYPES } = PG;
  const UI = PG.UI;
  const { escapeHtml, portraitImg, itemIcon, nameMarks, uiIcon } = UI.markup;
  // Firestore Lite không có realtime listener nên hỏi lại trạng thái phòng định kỳ.
  // shortcut: mỗi lần hỏi tốn một lượt đọc Firestore, chuyển sang onSnapshot (Firestore SDK đầy đủ) nếu hạn mức đọc không đủ
  const ROOM_POLL_MS = 2000;
  const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;
  // dùng chung header, nút gạt và nút đóng của thẻ trainer (.tcard-* trong main.css) để các màn cùng một phong cách
  const TRADE_MODAL = 'wide tcard-modal trade-modal';

  let roomSession = null;   // phòng đang mở: { code, box, room, lastJson, timer, isBusy, isPolling }

  function stopRoomSession() {
    if (roomSession) clearInterval(roomSession.timer);
    roomSession = null;
  }

  function reportError(context, error) {
    console.warn(`Trade: ${context}.`, error);
    UI.toast(escapeHtml(error.message || PG.t('Something went wrong. Please try again.')));
  }

  function monChip(mon, { act = '', isOn = false } = {}) {
    const tag = act ? 'button' : 'div';
    const attributes = act ? `data-act="${act}" data-uid="${escapeHtml(mon.uid)}"` : '';
    return `<${tag} class="trade-chip ${isOn ? 'on' : ''}" style="--c:${TYPES[mon.types[0]].color}" ${attributes}>${portraitImg(mon.species, mon)}
      <span class="trade-info"><b>${escapeHtml(mon.name)}</b><small>Lv ${mon.level}${nameMarks(mon)}${mon.item ? itemIcon(mon.item) : ''}</small></span></${tag}>`;
  }

  // loài người đăng offer muốn nhận: viền đứt như tờ truy nã, vì chưa phải Pokémon cụ thể nào
  function speciesChip(speciesId, note) {
    return `<div class="trade-chip wanted" style="--c:${TYPES[SPECIES[speciesId].types[0]].color}">${portraitImg(speciesId)}<span class="trade-info"><b>${SPECIES[speciesId].name}</b><small>${note}</small></span></div>`;
  }

  function itemChip(id, count) {
    return `<div class="trade-chip">${itemIcon(id, 'large')}<span class="trade-info"><b>${ITEMS[id].name}</b><small>×${count}</small></span></div>`;
  }

  function moneyChip(amount, note = PG.t('Money'), cls = '') {
    return `<div class="trade-chip ${cls}"><span class="trade-coin">₽</span><span class="trade-info"><b>₽ ${amount.toLocaleString()}</b><small>${note}</small></span></div>`;
  }

  // phần người đăng offer muốn nhận: một giá tiền hoặc một loài Pokémon
  function wantChip(offer) {
    const price = PG.Trade.readPrice(offer);
    return price ? moneyChip(price, PG.t('price'), 'wanted') : speciesChip(offer.wantSpecies, PG.t('wanted'));
  }

  function describeReceived(mons, items, money = 0) {
    const names = [...mons.map((mon) => escapeHtml(mon.name)), ...Object.entries(items).map(([id, count]) => `${count}× ${ITEMS[id].name}`),
      ...(money ? [`₽ ${money.toLocaleString()}`] : [])];
    return names.join(', ') || PG.t('nothing');
  }

  function describeNotice(notice) {
    const partner = escapeHtml(notice.partnerName);
    if (notice.kind === 'broken') return PG.t('{partner} took your offer, but the Pokémon they sent could not be read.', { partner });
    if (notice.kind === 'traded') return PG.t('{partner} took your offer: {name} joined you!', { partner, name: escapeHtml(notice.mon.name) });
    if (notice.kind === 'sold') return PG.t('{partner} bought {name} for ₽ {money}.', { partner, name: escapeHtml(notice.soldName), money: notice.money.toLocaleString() });
    // không nhận gì mà phòng vẫn chốt được thì mình là người tặng
    if (!notice.mons.length && !Object.keys(notice.items).length && !notice.money && !notice.brokenCount) return PG.t('Your gift to {partner} was delivered.', { partner });
    const broken = notice.brokenCount ? ` ${PG.t('{count} Pokémon could not be read.', { count: notice.brokenCount })}` : '';
    return PG.t('Trade with {partner} complete: you got {received}.', { partner, received: describeReceived(notice.mons, notice.items, notice.money) }) + broken;
  }

  // Offer kèm Pokémon đọc được từ nó; offer có dữ liệu hỏng thì bỏ qua
  function readOfferMon(offer) {
    return { offer, mon: PG.Trade.readMon(offer.mon) };
  }

  function tradeHead(title, { toggle = '', closeAct = 'back', closeLabel = PG.t('Close') } = {}) {
    return `<div class="modal-head"><h2>${title}</h2>${toggle}
      <button class="tcard-close" data-act="${closeAct}" aria-label="${closeLabel}" title="${closeLabel}">${uiIcon('close')}</button></div>`;
  }

  function sectionHead(label, count = '') {
    return `<h3 class="tcard-head">${label}${count === '' ? '' : `<span>${count}</span>`}</h3>`;
  }

  // header và footer đứng yên, chỉ phần thân cuộn; footer chứa trạng thái và nút hành động chính
  function tradeView(head, body, foot = '') {
    return `${head}<div class="trade-body">${body}</div>${foot ? `<div class="trade-foot">${foot}</div>` : ''}`;
  }

  // màn đấu với bạn (pvp-ui.js) và màn Bạn bè (friends-ui.js) dùng chung khung header / thân cuộn / footer và các ô này
  Object.assign(UI.markup, { tradeHead, tradeView, sectionHead, itemChip, moneyChip, monChip });

  function tradeShell(tab, body, foot = '') {
    const tabs = [['board', PG.t('Offers')], ['friend', PG.t('Rooms')]];
    const toggle = `<div class="tcard-toggle">${tabs.map(([key, label]) => `<button class="${key === tab ? 'on' : ''}" data-act="tab" data-tab="${key}">${label}</button>`).join('')}</div>`;
    return tradeView(tradeHead(PG.t('Trade'), { toggle }), body, foot);
  }

  Object.assign(UI, {
    async openTrade(game, back) {
      if (!PG.Trade.isAvailable()) {
        let reason = PG.CloudSave.user
          ? PG.t('Your save is not synced with the cloud yet. Open the main menu to finish syncing, then try again.')
          : PG.t('Sign in with Google on the main menu to trade with other trainers.');
        if (!navigator.onLine) reason = PG.t('You are offline. Trading comes back when you reconnect.');
        const box = this.modal(tradeView(tradeHead(PG.t('Trade')), `<p>${reason}</p>`), { cls: 'tcard-modal trade-modal' });
        box.onclick = (ev) => { if (ev.target.closest('[data-act="back"]')) back(); };
        return;
      }
      const tab = this.tradeTab || 'board';
      const box = this.modal(tradeShell(tab, `<p class="muted">${PG.t('Checking your trades…')}</p>`), { cls: TRADE_MODAL });
      box.onclick = (ev) => { if (ev.target.closest('[data-act="back"]')) back(); };
      try {
        const notices = await PG.Trade.collectPendingTrades(game);
        notices.forEach((notice) => this.toast(describeNotice(notice)));
        if (notices.length) this.updateWorldHud(game);
      } catch (error) {
        reportError('could not collect finished trades', error);
      }
      if (!box.isConnected) return;
      if (tab === 'friend') this.showFriendTrade(game, back);
      else this.showOfferBoard(game, back);
    },

    // nút đóng và chuyển tab dùng chung cho hai tab; trả về true nếu đã xử lý
    handleTradeShell(button, game, back) {
      if (button.dataset.act === 'back') { back(); return true; }
      if (button.dataset.act !== 'tab') return false;
      if (button.dataset.tab === 'friend') this.showFriendTrade(game, back);
      else this.showOfferBoard(game, back);
      return true;
    },

    // ---------- bảng offer chung ----------
    async showOfferBoard(game, back) {
      this.tradeTab = 'board';
      const box = this.modal(tradeShell('board', `<p class="muted">${PG.t('Loading offers…')}</p>`), { cls: TRADE_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (button) this.handleTradeShell(button, game, back);
      };
      let myOffers, boardOffers;
      try {
        [myOffers, boardOffers] = await Promise.all([PG.Trade.listMyOffers(), PG.Trade.listBoard()]);
      } catch (error) {
        reportError('could not load offers', error);
        if (box.isConnected) box.innerHTML = tradeShell('board', `<p class="muted">${PG.t('Could not load the offer board. Check your connection and open it again.')}</p>`);
        return;
      }
      if (!box.isConnected) return;
      const mine = myOffers.filter((offer) => offer.status === 'open').map(readOfferMon).filter((entry) => entry.mon);
      const others = boardOffers.map(readOfferMon).filter((entry) => entry.mon);
      const ownedSpecies = new Set(PG.Trade.ownedMons(game).map((mon) => mon.baseSpecies));
      const canPost = mine.length < PG.Trade.MAX_OPEN_OFFERS;
      const offerRow = ({ offer, mon }, action, by = '') => `<div class="trade-offer">${by ? `<p class="trade-by">${by}</p>` : ''}
        ${monChip(mon)}<span class="trade-arrow">${uiIcon('trade')}</span>${wantChip(offer)}${action}</div>`;
      box.innerHTML = tradeShell('board', `
        ${sectionHead(PG.t('Your offers'), `${mine.length} / ${PG.Trade.MAX_OPEN_OFFERS}`)}
        ${mine.map((entry) => offerRow(entry, `<button class="btn sm" data-act="withdraw" data-id="${escapeHtml(entry.offer.id)}">${PG.t('Withdraw')}</button>`)).join('')
          || `<p class="muted small">${PG.t('No open offers. A Pokémon you post leaves your team until someone trades or you withdraw it.')}</p>`}
        ${sectionHead(PG.t('Offers from trainers'), others.length)}
        ${others.map((entry) => {
          const price = PG.Trade.readPrice(entry.offer);
          const canTrade = price ? game.state.money >= price : ownedSpecies.has(entry.offer.wantSpecies);
          return offerRow(entry, `<button class="btn sm" data-act="accept" data-id="${escapeHtml(entry.offer.id)}" ${canTrade ? '' : 'disabled'}>${price ? PG.t('Buy') : PG.t('Trade')}</button>`,
            PG.t('From {name}', { name: `<b>${escapeHtml(entry.offer.ownerName)}</b>` }));
        }).join('') || `<p class="muted small">${PG.t('No offers right now. Check back later.')}</p>`}`,
        `<p class="muted small">${canPost ? PG.t('Trade a Pokémon for one you want, or sell it for money.') : PG.t('You already have {count} open offers.', { count: PG.Trade.MAX_OPEN_OFFERS })}</p>
        <button class="btn primary" data-act="post" ${canPost ? '' : 'disabled'}>${PG.t('Post an offer')}</button>`);
      let isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled || this.handleTradeShell(button, game, back)) return;
        if (button.dataset.act === 'post') { this.showPostOffer(game, back); return; }
        if (button.dataset.act === 'accept') {
          const entry = others.find((candidate) => candidate.offer.id === button.dataset.id);
          if (entry) this.showAcceptOffer(game, back, entry);
          return;
        }
        if (button.dataset.act !== 'withdraw' || isBusy) return;
        isBusy = true;
        try {
          const result = await PG.Trade.closeOffer(game, button.dataset.id);
          // có thể vừa có người nhận offer ngay trước khi rút
          this.toast(result.kind === 'returned' ? PG.t('{name} came back to you.', { name: escapeHtml(result.mon.name) }) : describeNotice(result));
          this.updateWorldHud(game);
        } catch (error) {
          reportError('could not withdraw the offer', error);
        }
        this.showOfferBoard(game, back);
      };
    },

    showPostOffer(game, back) {
      const mons = PG.Trade.ownedMons(game);
      const speciesIds = Object.keys(SPECIES).filter((id) => !SPECIES[id].megaFrom).sort((a, b) => SPECIES[a].name.localeCompare(SPECIES[b].name));
      const box = this.modal(tradeView(tradeHead(PG.t('Post an offer'), { closeAct: 'cancel', closeLabel: PG.t('Back') }), `
        ${sectionHead(PG.t('In exchange for'))}
        <div class="trade-want">
          <div class="tcard-toggle"><button class="on" data-act="want-kind" data-kind="species">Pokémon</button><button data-act="want-kind" data-kind="price">${PG.t('Money')}</button></div>
          <select class="name-input" data-want><option value="">${PG.t('Choose a Pokémon…')}</option>
            ${speciesIds.map((id) => `<option value="${id}">${SPECIES[id].name}</option>`).join('')}</select>
          <input class="name-input" data-price type="number" min="1" max="9999999" step="1" inputmode="numeric" placeholder="${PG.t('Price in ₽')}" hidden>
        </div>
        ${sectionHead(PG.t('Pokémon you give'))}
        <div class="trade-grid">${mons.map((mon) => monChip(mon, { act: 'pick' })).join('')}</div>`,
        `<p class="muted small">${PG.t('Choose the Pokémon you give and what you want for it.')}</p><button class="btn primary" data-act="post">${PG.t('Post offer')}</button>`), { cls: TRADE_MODAL });
      let pickedMon = null, isSale = false, isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        if (button.dataset.act === 'cancel') { this.showOfferBoard(game, back); return; }
        if (button.dataset.act === 'pick') {
          pickedMon = mons.find((mon) => mon.uid === button.dataset.uid) || null;
          box.querySelectorAll('[data-act="pick"]').forEach((chip) => chip.classList.toggle('on', chip === button));
          return;
        }
        if (button.dataset.act === 'want-kind') {
          isSale = button.dataset.kind === 'price';
          box.querySelectorAll('[data-act="want-kind"]').forEach((tab) => tab.classList.toggle('on', tab === button));
          box.querySelector('[data-want]').hidden = isSale;
          box.querySelector('[data-price]').hidden = !isSale;
          return;
        }
        if (button.dataset.act !== 'post') return;
        const wantSpecies = isSale ? '' : box.querySelector('[data-want]').value;
        const price = isSale ? Math.floor(Number(box.querySelector('[data-price]').value || 0)) : 0;
        if (!pickedMon) { this.toast(PG.t('Choose the Pokémon you give.')); return; }
        if (!isSale && !wantSpecies) { this.toast(PG.t('Choose the Pokémon you want.')); return; }
        if (isSale && !(price > 0)) { this.toast(PG.t('Enter a price.')); return; }
        if (isBusy) return;
        isBusy = true;
        try {
          await PG.Trade.postOffer(game, pickedMon, wantSpecies, price);
          this.toast(isSale ? PG.t('{name} is up for sale.', { name: escapeHtml(pickedMon.name) }) : PG.t('{name} is up for trade.', { name: escapeHtml(pickedMon.name) }));
          this.updateWorldHud(game);
          this.showOfferBoard(game, back);
        } catch (error) {
          reportError('could not post the offer', error);
          isBusy = false;
        }
      };
    },

    showAcceptOffer(game, back, { offer, mon }) {
      const price = PG.Trade.readPrice(offer);
      const candidates = price ? [] : PG.Trade.ownedMons(game).filter((owned) => owned.baseSpecies === offer.wantSpecies);
      const giveSection = price
        ? `${sectionHead(PG.t('You pay'))}<div class="trade-grid">${moneyChip(price)}</div>`
        : `${sectionHead(PG.t('Choose the {name} you give', { name: SPECIES[offer.wantSpecies].name }))}
          <div class="trade-grid">${candidates.map((owned) => monChip(owned, { act: 'give' })).join('')}</div>`;
      const foot = price
        ? `<p class="muted small">${PG.t('You have ₽ {money}.', { money: game.state.money.toLocaleString() })}</p><button class="btn primary" data-act="confirm">${PG.t('Buy')}</button>`
        : `<p class="muted small">${PG.t('The trade happens as soon as you confirm.')}</p><button class="btn primary" data-act="confirm" disabled>${PG.t('Trade')}</button>`;
      const title = price ? PG.t('Buy from {name}', { name: escapeHtml(offer.ownerName) }) : PG.t('Trade with {name}', { name: escapeHtml(offer.ownerName) });
      const box = this.modal(tradeView(tradeHead(title, { closeAct: 'cancel', closeLabel: PG.t('Back') }),
        `${sectionHead(PG.t('You get'))}<div class="trade-grid">${monChip(mon)}</div>${giveSection}`, foot), { cls: TRADE_MODAL });
      let given = null, isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled) return;
        if (button.dataset.act === 'cancel') { this.showOfferBoard(game, back); return; }
        if (button.dataset.act === 'give') {
          given = candidates.find((owned) => owned.uid === button.dataset.uid) || null;
          box.querySelectorAll('[data-act="give"]').forEach((chip) => chip.classList.toggle('on', chip === button));
          box.querySelector('[data-act="confirm"]').disabled = !given;
          return;
        }
        if (button.dataset.act !== 'confirm' || (!price && !given) || isBusy) return;
        isBusy = true;
        try {
          const received = await PG.Trade.acceptOffer(game, offer.id, given);
          this.toast(price ? PG.t('You bought {name} for ₽ {money}!', { name: escapeHtml(received.name), money: price.toLocaleString() })
            : PG.t('You traded {given} for {received}!', { given: escapeHtml(given.name), received: escapeHtml(received.name) }));
          this.updateWorldHud(game);
        } catch (error) {
          reportError('could not accept the offer', error);
        }
        this.showOfferBoard(game, back);
      };
    },

    // ---------- phòng trao đổi với bạn bè ----------
    showFriendTrade(game, back) {
      this.tradeTab = 'friend';
      const box = this.modal(tradeShell('friend', `
        <p class="muted">${PG.t('Trade or gift Pokémon, items and money with a friend: one of you creates a room and shares its code, the other joins with it.')}</p>
        <div class="trade-friend">
          <section class="trade-panel">${sectionHead(PG.t('Create a room'))}<p class="muted small">${PG.t('Get a code to share with your friend.')}</p>
            <button class="btn primary" data-act="room-create">${PG.t('Create room')}</button></section>
          <section class="trade-panel">${sectionHead(PG.t('Join a room'))}<p class="muted small">${PG.t('Enter the code your friend shared.')}</p>
            <div class="trade-join"><input class="name-input" data-room-code maxlength="6" placeholder="${PG.t('Code')}" autocomplete="off" spellcheck="false">
              <button class="btn" data-act="room-join">${PG.t('Join')}</button></div></section>
        </div>`), { cls: TRADE_MODAL });
      let isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || this.handleTradeShell(button, game, back) || isBusy) return;
        const code = box.querySelector('[data-room-code]').value.trim().toUpperCase();
        if (button.dataset.act === 'room-join' && !ROOM_CODE_PATTERN.test(code)) { this.toast(PG.t('Enter the 6-character room code.')); return; }
        isBusy = true;
        try {
          if (button.dataset.act === 'room-create') this.openTradeRoom(game, back, await PG.Trade.createRoom(game));
          else if (button.dataset.act === 'room-join') { await PG.Trade.joinRoom(game, code); this.openTradeRoom(game, back, code); }
        } catch (error) {
          reportError('could not open the trade room', error);
        }
        isBusy = false;
      };
    },

    openTradeRoom(game, back, code) {
      stopRoomSession();
      const box = this.modal(tradeView(tradeHead(PG.t('Trade room'), { closeAct: 'room-leave', closeLabel: PG.t('Leave the trade room') }),
        `<p class="muted">${PG.t('Opening the trade room…')}</p>`), { cls: TRADE_MODAL });
      roomSession = { code, box, room: null, lastJson: '', isBusy: false, isPolling: false };
      roomSession.timer = setInterval(() => this.refreshTradeRoom(game, back), ROOM_POLL_MS);
      box.onclick = (ev) => this.handleTradeRoomClick(ev, game, back);
      this.refreshTradeRoom(game, back);
    },

    async refreshTradeRoom(game, back) {
      const session = roomSession;
      if (!session || session.isPolling) return;
      // màn phòng đã bị thay bằng màn khác: rời phòng để bạn kia không chờ mãi
      if (!session.box.isConnected) {
        stopRoomSession();
        PG.Trade.leaveRoom(session.code).catch((error) => console.warn('Trade: could not leave the room.', error));
        return;
      }
      session.isPolling = true;
      let room;
      try {
        room = await PG.Trade.readRoom(session.code);
      } catch (error) {
        console.warn('Trade: could not refresh the room, retrying.', error);
        return;
      } finally {
        session.isPolling = false;
      }
      if (roomSession !== session) return;
      if (!room) {
        stopRoomSession();
        this.toast(PG.t('Your friend left the trade.'));
        this.showFriendTrade(game, back);
        return;
      }
      if (room.status === 'done') {
        stopRoomSession();
        await this.finishTradeRoom(game, back, session.code);
        return;
      }
      const json = JSON.stringify(room);
      if (json === session.lastJson) return;
      session.lastJson = json;
      session.room = room;
      this.renderTradeRoom(game, session);
    },

    renderTradeRoom(game, session) {
      const room = session.room;
      const role = PG.Trade.roleIn(room), other = role === 'host' ? 'guest' : 'host';
      const myOffer = room[`${role}Offer`], theirOffer = room[`${other}Offer`];
      const isMyReady = room[`${role}Ready`], isTheirReady = room[`${other}Ready`];
      const owned = PG.Trade.ownedMons(game);
      const myUids = PG.Trade.offeredUids(myOffer);
      const myItems = PG.Trade.readItems(myOffer.items), theirItems = PG.Trade.readItems(theirOffer.items);
      const myMoney = PG.Trade.readMoney(myOffer), theirMoney = PG.Trade.readMoney(theirOffer);
      const theirMons = theirOffer.mons.map((json) => PG.Trade.readMon(json)).filter(Boolean);
      const isMyEmpty = !myOffer.mons.length && !Object.keys(myItems).length && !myMoney;
      const isTheirEmpty = !theirOffer.mons.length && !Object.keys(theirItems).length && !theirMoney;
      const canConfirm = !!room.guestUid && !isMyReady && !(isMyEmpty && isTheirEmpty);
      // một bên để trống là tặng quà: nút nói rõ mình đang tặng hay nhận
      let confirmLabel = PG.t('Confirm trade');
      if (isMyReady) confirmLabel = PG.t('Confirmed');
      else if (isTheirEmpty && !isMyEmpty) confirmLabel = PG.t('Send gift');
      else if (isMyEmpty && !isTheirEmpty) confirmLabel = PG.t('Accept gift');
      const offerList = (mons, items, money) => [...mons.map((mon) => monChip(mon)), ...Object.entries(items).map(([id, count]) => itemChip(id, count)),
        ...(money ? [moneyChip(money)] : [])].join('') || `<p class="muted small">${PG.t('Nothing yet.')}</p>`;
      const readyPill = (isReady) => isReady ? `<span class="trade-ready">${PG.t('Ready')}</span>` : '';
      const partner = `<b>${escapeHtml(room[`${other}Name`])}</b>`;
      const status = !room.guestUid ? PG.t('Share the code with your friend and wait for them to join.')
        : isMyReady ? PG.t('Waiting for {partner} to confirm…', { partner })
          : isTheirReady ? PG.t('{partner} is ready. Confirm to trade.', { partner })
            : PG.t('Trading with {partner}.', { partner });
      const itemRow = (id) => {
        const count = myItems[id] || 0, ownedCount = PG.Trade.bagCount(game, id);
        return `<div class="bag-item"><span class="icon">${itemIcon(id)}</span><span class="trade-info"><b>${ITEMS[id].name}</b><small>${PG.t('You have {count}', { count: ownedCount })}</small></span>
          <span class="trade-qty"><button class="btn xs" data-act="room-item" data-id="${id}" data-delta="-1" ${count ? '' : 'disabled'}>−</button><b>${count}</b>
          <button class="btn xs" data-act="room-item" data-id="${id}" data-delta="1" ${count < ownedCount ? '' : 'disabled'}>+</button></span></div>`;
      };
      const oldBody = session.box.querySelector('.trade-body');
      const scrollTop = oldBody ? oldBody.scrollTop : 0;
      session.box.innerHTML = tradeView(
        tradeHead(`${PG.t('Trade room')} <span class="trade-code">${session.code}</span>`, { closeAct: 'room-leave', closeLabel: PG.t('Leave the trade room') }), `
        ${room.guestUid ? '' : '<div class="friend-invites"></div>'}
        <div class="trade-sides">
          <section class="trade-panel get">${sectionHead(PG.t('You get'), readyPill(isTheirReady))}<div class="trade-grid">${offerList(theirMons, theirItems, theirMoney)}</div></section>
          <section class="trade-panel give">${sectionHead(PG.t('You give'), readyPill(isMyReady))}<div class="trade-grid">${offerList(owned.filter((mon) => myUids.includes(mon.uid)), myItems, myMoney)}</div></section>
        </div>
        ${sectionHead(PG.t('Choose what to give'))}
        <p class="muted small">${PG.t('Add any Pokémon, items or money, or nothing to just receive a gift. Changing your offer asks your friend to confirm again.')}</p>
        <div class="trade-grid">${owned.map((mon) => monChip(mon, { act: 'room-mon', isOn: myUids.includes(mon.uid) })).join('')}</div>
        <div class="bag">
          <div class="bag-item trade-money"><span class="icon trade-coin">₽</span><span class="trade-info"><b>${PG.t('Money')}</b><small>${PG.t('You have ₽ {money}', { money: game.state.money.toLocaleString() })}</small></span>
            <input class="name-input" data-room-money type="number" min="0" max="${game.state.money}" step="1" inputmode="numeric" placeholder="0" value="${myMoney || ''}">
            <button class="btn sm" data-act="room-money">${PG.t('Set')}</button></div>
          ${PG.Trade.tradeableItemIds(game).map(itemRow).join('')}</div>`,
        `<p class="muted small">${status}</p>
        <button class="btn primary" data-act="room-confirm" ${canConfirm ? '' : 'disabled'}>${confirmLabel}</button>`);
      session.box.querySelector('.trade-body').scrollTop = scrollTop;
      // chưa có ai vào: mời nhanh người cùng Wi-Fi hay bạn đang online; có người vào rồi thì rút các lời mời còn lại
      const invites = session.box.querySelector('.friend-invites');
      if (invites) this.mountInviteList(invites, 'trade', session.code);
      else UI.cancelRoomInvites('trade', session.code);
    },

    async handleTradeRoomClick(ev, game, back) {
      const button = ev.target.closest('[data-act]');
      const session = roomSession;
      if (!button || button.disabled || !session) return;
      if (button.dataset.act === 'room-leave') {
        stopRoomSession();
        this.cancelRoomInvites('trade', session.code);
        try {
          await PG.Trade.leaveRoom(session.code);
        } catch (error) {
          reportError('could not leave the room', error);
        }
        this.showFriendTrade(game, back);
        return;
      }
      if (!session.room || session.isBusy) return;
      const room = session.room, role = PG.Trade.roleIn(room), other = role === 'host' ? 'guest' : 'host';
      const owned = PG.Trade.ownedMons(game);
      const myOffer = room[`${role}Offer`];
      const myUids = PG.Trade.offeredUids(myOffer);
      const items = PG.Trade.readItems(myOffer.items);
      const money = PG.Trade.readMoney(myOffer);
      session.isBusy = true;
      try {
        if (button.dataset.act === 'room-confirm') {
          await PG.Trade.confirmRoom(game, session.code, role, room[`${other}Offer`]);
        } else if (button.dataset.act === 'room-mon') {
          const uid = button.dataset.uid;
          const nextUids = myUids.includes(uid) ? myUids.filter((offeredUid) => offeredUid !== uid) : [...myUids, uid];
          await PG.Trade.setRoomOffer(game, session.code, role, owned.filter((mon) => nextUids.includes(mon.uid)), items, money);
        } else if (button.dataset.act === 'room-item') {
          const id = button.dataset.id, count = (items[id] || 0) + Number(button.dataset.delta);
          if (count > 0) items[id] = count;
          else delete items[id];
          await PG.Trade.setRoomOffer(game, session.code, role, owned.filter((mon) => myUids.includes(mon.uid)), items, money);
        } else if (button.dataset.act === 'room-money') {
          const amount = Math.floor(Number(session.box.querySelector('[data-room-money]').value || 0));
          await PG.Trade.setRoomOffer(game, session.code, role, owned.filter((mon) => myUids.includes(mon.uid)), items, amount);
        }
      } catch (error) {
        reportError('the trade room could not be updated', error);
      }
      session.isBusy = false;
      this.refreshTradeRoom(game, back);
    },

    async finishTradeRoom(game, back, code) {
      try {
        const result = await PG.Trade.completeRoom(game, code);
        this.updateWorldHud(game);
        await this.message(describeNotice({ kind: 'room', ...result }), result.mons.length ? result.mons[0].species : undefined);
      } catch (error) {
        reportError('could not finish the trade', error);
      }
      this.showFriendTrade(game, back);
    },
  });
})();
