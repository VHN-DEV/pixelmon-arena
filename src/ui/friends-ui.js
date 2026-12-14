// Màn Bạn bè (nghiệp vụ ở features/social/social-session.js): danh sách bạn, lời mời kết bạn, người chơi ở gần (cùng Wi-Fi),
// quà chờ nhận, trò chuyện có sticker và tặng quà có phí chuyển.
// Lời mời đấu / trao đổi từ bạn bè hay người ở gần hiện thành một thẻ nhỏ ở đầu màn hình, ở bất kỳ đâu trong game,
// và phòng chờ đấu / phòng trao đổi có danh sách mời nhanh (mountInviteList).
// Mọi chữ đến từ người chơi khác (tên, tin nhắn) đều được thoát HTML trước khi chèn vào giao diện.
(function () {
  const { ITEMS } = PG;
  const UI = PG.UI;
  const { escapeHtml, tradeHead, tradeView, sectionHead, itemChip, moneyChip, monChip, portraitImg, itemIcon, uiIcon } = UI.markup;
  const FRIENDS_MODAL = 'wide tcard-modal trade-modal friends-modal';
  const INVITE_SECONDS = 30;          // lời mời không ai trả lời trong chừng này thì tự từ chối
  const TRAINER_KEYS = new Set(PG.TRAINERS.map((trainer) => trainer.key));

  let screen = null;                  // màn Bạn bè đang mở: { box, onChange }; trạng thái đổi thì gọi onChange
  let openChat = null;                // khung chat đang mở: { uid, list }
  const inviteMounts = new Set();     // danh sách mời nhanh đang hiện: { el, render }
  const sentInvites = new Map();      // mã phòng -> Map(uid -> 'sent' | 'declined' | 'accepted')
  let banner = null;                  // thẻ lời mời đang hiện: { el, invite, timer }

  function reportError(context, error) {
    console.warn(`Friends: ${context}.`, error);
    UI.toast(escapeHtml(error.message || PG.t('Something went wrong. Please try again.')));
  }

  // Mặt trainer của người chơi khác (khoá trainer lạ thì hình người mặc định)
  function faceImg(trainer) {
    return TRAINER_KEYS.has(trainer) ? `<img src="${PG.trainerUrl(trainer, true)}" alt="">` : `<span class="friend-blank">${uiIcon('user')}</span>`;
  }

  // Ô một người chơi: mặt, tên, dòng phụ; số tròn đỏ ở góc là việc đang chờ (tin chưa đọc)
  function playerChip(player, note, { act = 'friend', badge = 0, isOnline = false } = {}) {
    return `<button class="trade-chip friend-chip" data-act="${act}" data-uid="${escapeHtml(player.uid)}">${faceImg(player.trainer)}
      <span class="trade-info"><b>${escapeHtml(player.name || PG.t('Trainer'))}</b><small>${isOnline ? '<i class="friend-online"></i>' : ''}${note}</small></span>
      ${badge ? `<span class="friend-badge">${badge > 99 ? '99+' : badge}</span>` : ''}</button>`;
  }

  function tabLabel(label, count) {
    return `${label}${count ? ` <span class="dot-new">${count}</span>` : ''}`;
  }

  function describeGiftContents({ monData, items, money }) {
    const parts = [];
    if (monData.length) parts.push(PG.t('{count} Pokémon', { count: monData.length }));
    const itemCount = Object.values(items).reduce((sum, count) => sum + count, 0);
    if (itemCount) parts.push(PG.t('{count} items', { count: itemCount }));
    if (money) parts.push(`₽ ${money.toLocaleString()}`);
    return parts.join(' · ') || PG.t('Empty');
  }

  function receivedList(mons, items, money) {
    const names = [...mons.map((mon) => escapeHtml(mon.name)), ...Object.entries(items).map(([id, count]) => `${count}× ${ITEMS[id].name}`),
      ...(money ? [`₽ ${money.toLocaleString()}`] : [])];
    return names.join(', ') || PG.t('nothing');
  }

  // Màn mới thay màn cũ; onChange chạy mỗi khi trạng thái Bạn bè đổi, cho tới khi màn bị thay
  function showScreen(html, onChange = null) {
    const box = UI.modal(html, { cls: FRIENDS_MODAL });
    screen = { box, onChange };
    openChat = null;
    return box;
  }

  PG.Social.subscribe(() => {
    UI.refreshSocialBadge();
    if (screen && !screen.box.isConnected) screen = null;
    if (screen && screen.onChange) screen.onChange();
    for (const mount of [...inviteMounts]) {
      if (mount.el.isConnected) mount.render();
      else inviteMounts.delete(mount);
    }
  });

  PG.Social.onMessage = (uid, message) => {
    if (!openChat || openChat.uid !== uid || !openChat.list.isConnected) return;
    openChat.append(message);
    PG.Social.markRead(uid);
  };

  PG.Social.onInvite = (invite) => UI.showInviteBanner(invite);
  PG.Social.onUninvite = (invite) => {
    if (banner && banner.invite.uid === invite.uid && banner.invite.code === invite.code) UI.hideInviteBanner();
  };
  PG.Social.onAnswer = (answer) => {
    const invited = sentInvites.get(answer.code);
    if (!invited || !invited.has(answer.uid)) return;
    invited.set(answer.uid, answer.accept ? 'accepted' : 'declined');
    // một người đã nhận lời thì phòng đủ người: rút lời mời gửi những người khác
    if (answer.accept) {
      for (const [uid, status] of invited) {
        if (status !== 'sent') continue;
        invited.delete(uid);
        PG.Social.uninvite(uid, answer.kind, answer.code).catch((error) => console.warn('Friends: could not withdraw an invitation.', error));
      }
    }
    for (const mount of inviteMounts) if (mount.el.isConnected) mount.render();
  };

  Object.assign(UI, {
    // Chấm đỏ trên nút Menu khi có lời mời kết bạn, tin chưa đọc hay quà chờ nhận (không bật thông báo đè lên bản đồ)
    refreshSocialBadge() {
      const menuButton = document.getElementById('hud-menu');
      if (menuButton) menuButton.classList.toggle('has-news', PG.Social.badgeCount() > 0);
    },

    // Màn chưa dùng được (chưa đăng nhập, mất mạng, đang kết nối): báo lý do, kết nối xong thì tự mở màn Bạn bè
    friendsUnavailable(game, back) {
      let reason = PG.t('Connecting to the friends server…');
      if (!PG.CloudSave.user) reason = PG.t('Sign in with Google on the main menu to add friends, chat and send gifts.');
      else if (!navigator.onLine) reason = PG.t('You are offline. Friends come back when you reconnect.');
      const box = showScreen(tradeView(tradeHead(PG.t('Friends')), `<p class="muted">${reason}</p>`), () => {
        if (PG.Social.isConnected) this.openFriends(game, back);
      });
      box.onclick = (ev) => { if (ev.target.closest('[data-act="back"]')) back(); };
    },

    openFriends(game, back, tab = this.friendsTab || 'friends') {
      if (!PG.Social.isConnected) { this.friendsUnavailable(game, back); return; }
      this.friendsTab = tab;
      const tabs = [['friends', PG.t('Friends')], ['requests', PG.t('Requests')], ['gifts', PG.t('Gifts')]];
      const toggle = () => {
        const counts = { requests: PG.Social.friendsByStatus('received').length, gifts: PG.Social.state.gifts.length };
        return `<div class="tcard-toggle">${tabs.map(([key, label]) => `<button class="${key === tab ? 'on' : ''}" data-act="tab" data-tab="${key}">${tabLabel(label, counts[key])}</button>`).join('')}</div>`;
      };
      const foot = tab === 'requests'
        ? `<input class="name-input" data-friend-code maxlength="12" placeholder="${PG.t('Friend code')}" autocomplete="off" spellcheck="false">
          <button class="btn primary" data-act="add-code">${PG.t('Add')}</button>`
        : '';
      const box = showScreen(tradeView(tradeHead(PG.t('Friends'), { toggle: toggle() }), '', foot), () => {
        if (!PG.Social.isConnected) { this.friendsUnavailable(game, back); return; }
        render();
      });
      const render = () => {
        box.querySelector('.tcard-toggle').outerHTML = toggle();
        const body = box.querySelector('.trade-body'), scrollTop = body.scrollTop;
        body.innerHTML = tab === 'friends' ? this.friendListBody() : tab === 'requests' ? this.friendRequestsBody() : this.friendGiftsBody();
        body.scrollTop = scrollTop;
      };
      render();
      let isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled) return;
        const uid = button.dataset.uid;
        switch (button.dataset.act) {
          case 'back': back(); return;
          case 'tab': this.openFriends(game, back, button.dataset.tab); return;
          case 'copy-code': this.copyFriendCode(); return;
          case 'friend': this.openFriendChat(game, back, uid); return;
          case 'request': this.showFriendRequest(game, back, uid); return;
          case 'nearby': this.showNearbyPlayer(game, back, uid); return;
          case 'gift': this.showGift(game, back, button.dataset.id); return;
          case 'add-code': {
            const input = box.querySelector('[data-friend-code]');
            if (isBusy) return;
            isBusy = true;
            try {
              const status = await PG.Social.addByCode(input.value);
              input.value = '';
              this.toast(status === 'friend' ? PG.t('You are now friends!') : PG.t('Friend request sent.'));
            } catch (error) {
              reportError('could not add a friend', error);
            }
            isBusy = false;
            return;
          }
          default:
        }
      };
    },

    friendListBody() {
      const friends = PG.Social.friendsByStatus('friend')
        .sort((a, b) => Number(b.online) - Number(a.online) || b.unread - a.unread || b.lastAt - a.lastAt);
      const code = PG.Social.state.me.code;
      return `
        <div class="friend-code-card">
          <span class="trade-info"><small>${PG.t('Your friend code')}</small><b class="friend-code">${code.slice(0, 4)} ${code.slice(4)}</b></span>
          <button class="btn" data-act="copy-code" aria-label="${PG.t('Copy')}" title="${PG.t('Copy')}">${uiIcon('copy')}</button>
        </div>
        ${sectionHead(PG.t('Friends'), `${friends.length}`)}
        <div class="trade-grid">${friends.map((friend) => playerChip(friend, friend.online ? PG.t('Online') : PG.t('Offline'), { badge: friend.unread, isOnline: friend.online })).join('')
          || `<p class="muted small">${PG.t('No friends yet. Share your friend code, or add a trainer near you in Requests.')}</p>`}</div>`;
    },

    friendRequestsBody() {
      const known = new Set(PG.Social.state.friends.map((friend) => friend.uid));
      const nearby = PG.Social.nearby.filter((player) => !known.has(player.uid));
      const received = PG.Social.friendsByStatus('received'), sent = PG.Social.friendsByStatus('sent');
      return `
        ${sectionHead(PG.t('Requests for you'), received.length || '')}
        <div class="trade-grid">${received.map((player) => playerChip(player, PG.t('Wants to be friends'), { act: 'request' })).join('')
          || `<p class="muted small">${PG.t('No new requests.')}</p>`}</div>
        ${sectionHead(PG.t('Near you'), nearby.length || '')}
        <div class="trade-grid">${nearby.map((player) => playerChip(player, PG.t('On your Wi-Fi'), { act: 'nearby' })).join('')
          || `<p class="muted small">${PG.t('Trainers playing on the same Wi-Fi show up here.')}</p>`}</div>
        ${sent.length ? `${sectionHead(PG.t('Sent'), sent.length)}
          <div class="trade-grid">${sent.map((player) => playerChip(player, PG.t('Waiting for an answer'), { act: 'request' })).join('')}</div>` : ''}
        <p class="muted small friend-hint">${PG.t('Enter a friend code below to send a request.')}</p>`;
    },

    friendGiftsBody() {
      const gifts = PG.Social.state.gifts;
      return `${sectionHead(PG.t('Gifts for you'), gifts.length || '')}
        <div class="trade-grid">${gifts.map((gift) => {
          const friend = PG.Social.findFriend(gift.from);
          return `<button class="trade-chip friend-chip" data-act="gift" data-id="${escapeHtml(gift.id)}">${faceImg(friend ? friend.trainer : '')}
            <span class="trade-info"><b>${escapeHtml(gift.fromName || PG.t('Trainer'))}</b><small>${describeGiftContents(PG.Trade.readGift(gift.payload))}</small></span>
            <span class="friend-gift-mark">${uiIcon('gift')}</span></button>`;
        }).join('') || `<p class="muted small">${PG.t('No gifts waiting. Gifts from friends wait here until you open them.')}</p>`}</div>`;
    },

    async copyFriendCode() {
      try {
        await navigator.clipboard.writeText(PG.Social.state.me.code);
        this.toast(PG.t('Friend code copied.'));
      } catch (error) {
        reportError('could not copy the friend code', error);
      }
    },

    // Thẻ xác nhận nhỏ trong màn Bạn bè: thông tin một người chơi và các nút; nút "cancel" quay lại danh sách
    showPlayerCard(game, back, player, note, buttons, onAction) {
      const box = showScreen(tradeView(tradeHead(escapeHtml(player.name || PG.t('Trainer')), { closeAct: 'cancel', closeLabel: PG.t('Back') }),
        `<div class="friend-card">${faceImg(player.trainer)}<p>${note}</p></div>`, buttons));
      let isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || isBusy) return;
        if (button.dataset.act === 'cancel') { this.openFriends(game, back); return; }
        isBusy = true;
        try {
          await onAction(button.dataset.act);
        } catch (error) {
          reportError('could not update the friend list', error);
        }
        this.openFriends(game, back);
      };
    },

    showFriendRequest(game, back, uid) {
      const player = PG.Social.findFriend(uid);
      if (!player) { this.openFriends(game, back); return; }
      const isReceived = player.status === 'received';
      this.showPlayerCard(game, back, player,
        isReceived ? PG.t('{name} wants to be your friend.', { name: `<b>${escapeHtml(player.name)}</b>` }) : PG.t('Your request is waiting for {name} to answer.', { name: `<b>${escapeHtml(player.name)}</b>` }),
        isReceived ? `<button class="btn" data-act="decline">${PG.t('Decline')}</button><button class="btn primary" data-act="accept">${PG.t('Accept')}</button>`
          : `<button class="btn" data-act="withdraw">${PG.t('Withdraw request')}</button>`,
        async (act) => {
          if (act === 'accept') { await PG.Social.accept(uid); this.toast(PG.t('You are now friends!')); } else await PG.Social.remove(uid);
        });
    },

    showNearbyPlayer(game, back, uid) {
      const player = PG.Social.nearby.find((nearbyPlayer) => nearbyPlayer.uid === uid);
      if (!player) { this.openFriends(game, back); return; }
      this.showPlayerCard(game, back, player, PG.t('{name} is playing on the same Wi-Fi as you.', { name: `<b>${escapeHtml(player.name)}</b>` }),
        `<button class="btn primary" data-act="add">${PG.t('Add friend')}</button>`,
        async () => {
          const status = await PG.Social.addNearby(uid);
          this.toast(status === 'friend' ? PG.t('You are now friends!') : PG.t('Friend request sent.'));
        });
    },

    // ---------- quà chờ nhận ----------
    showGift(game, back, giftId) {
      const gift = PG.Social.state.gifts.find((waiting) => waiting.id === giftId);
      if (!gift) { this.openFriends(game, back, 'gifts'); return; }
      const { monData, brokenCount, items, money } = PG.Trade.readGift(gift.payload);
      const mons = monData.map((data) => PG.Pokemon.fromJSON(data));
      const canOpen = PG.Trade.isAvailable();
      const box = showScreen(tradeView(tradeHead(PG.t('Gift from {name}', { name: escapeHtml(gift.fromName) }), { closeAct: 'cancel', closeLabel: PG.t('Back') }), `
        ${sectionHead(PG.t('Inside'))}
        <div class="trade-grid">${[...mons.map((mon) => monChip(mon)), ...Object.entries(items).map(([id, count]) => itemChip(id, count)), ...(money ? [moneyChip(money)] : [])].join('')
          || `<p class="muted small">${PG.t('Nothing that can be opened.')}</p>`}</div>
        ${brokenCount ? `<p class="muted small">${PG.t('{count} Pokémon could not be read.', { count: brokenCount })}</p>` : ''}`,
      `<p class="muted small">${canOpen ? PG.t('Open it to put everything in your bag and team.') : PG.t('Finish syncing your save with the cloud on the main menu first.')}</p>
        <button class="btn primary" data-act="open-gift" ${canOpen ? '' : 'disabled'}>${PG.t('Open')}</button>`));
      let isBusy = false;
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled || isBusy) return;
        if (button.dataset.act === 'cancel') { this.openFriends(game, back, 'gifts'); return; }
        isBusy = true;
        try {
          const received = await PG.Social.claimGift(game, giftId);
          this.updateWorldHud(game);
          await this.message(PG.t('You got {received} from {name}!', { received: receivedList(received.mons, received.items, received.money), name: escapeHtml(received.fromName) }),
            received.mons.length ? received.mons[0].species : undefined);
        } catch (error) {
          reportError('could not open the gift', error);
        }
        this.openFriends(game, back, 'gifts');
      };
    },

    // ---------- trò chuyện ----------
    async openFriendChat(game, back, uid) {
      const friend = PG.Social.findFriend(uid);
      if (!friend) { this.openFriends(game, back); return; }
      const status = () => {
        const current = PG.Social.findFriend(uid);
        return current && current.online ? `<i class="friend-online"></i>${PG.t('Online')}` : PG.t('Offline');
      };
      const box = showScreen(`${tradeHead(`<span class="friend-head">${faceImg(friend.trainer)}<span class="trade-info"><b>${escapeHtml(friend.name)}</b><small data-friend-status>${status()}</small></span></span>`, { closeAct: 'cancel', closeLabel: PG.t('Back') })}
        <div class="friend-actions">
          <button class="btn" data-act="invite-battle" aria-label="${PG.t('Battle')}" title="${PG.t('Battle')}">${uiIcon('swords')}<span>${PG.t('Battle')}</span></button>
          <button class="btn" data-act="invite-trade" aria-label="${PG.t('Trade')}" title="${PG.t('Trade')}">${uiIcon('trade')}<span>${PG.t('Trade')}</span></button>
          <button class="btn" data-act="give" aria-label="${PG.t('Gift')}" title="${PG.t('Gift')}">${uiIcon('gift')}<span>${PG.t('Gift')}</span></button>
          <button class="btn" data-act="unfriend" aria-label="${PG.t('Remove friend')}" title="${PG.t('Remove friend')}">${uiIcon('user-x')}</button>
        </div>
        <div class="trade-body"><div class="chat-list"><p class="muted small">${PG.t('Loading messages…')}</p></div></div>
        <div class="chat-stickers" hidden>${PG.Social.stickers.map((id) => `<button class="chat-sticker" data-act="sticker" data-id="${id}">${portraitImg(id)}</button>`).join('')}</div>
        <div class="trade-foot chat-foot">
          <button class="btn" data-act="stickers" aria-label="${PG.t('Stickers')}" title="${PG.t('Stickers')}">${uiIcon('smile')}</button>
          <input class="name-input" data-chat-input maxlength="${PG.Social.maxMessageChars}" placeholder="${PG.t('Message')}" autocomplete="off">
          <button class="btn primary" data-act="send" aria-label="${PG.t('Send')}" title="${PG.t('Send')}">${uiIcon('send')}</button>
        </div>`, () => {
        const current = PG.Social.findFriend(uid);
        if (!current || current.status !== 'friend') { this.openFriends(game, back); return; }
        const statusLine = box.querySelector('[data-friend-status]');
        if (statusLine) statusLine.innerHTML = status();
      });
      const list = box.querySelector('.chat-list'), body = box.querySelector('.trade-body'), input = box.querySelector('[data-chat-input]');
      const shown = new Set();
      const bubble = (message) => {
        const isMine = message.from !== uid;
        const content = message.kind === 'sticker' ? portraitImg(message.body) : escapeHtml(message.body);
        return `<div class="chat-msg ${isMine ? 'mine' : ''} ${message.kind === 'sticker' ? 'sticker' : ''}">${content}</div>`;
      };
      const append = (message) => {
        if (shown.has(message.id)) return;
        shown.add(message.id);
        if (list.querySelector('.muted')) list.innerHTML = '';   // bỏ dòng "đang tải" / "chào bạn"

        list.insertAdjacentHTML('beforeend', bubble(message));
        body.scrollTop = body.scrollHeight;
      };
      openChat = { uid, list, append };
      const send = async (kind, text) => {
        try {
          await PG.Social.say(uid, kind, text);
          if (kind === 'text') input.value = '';
        } catch (error) {
          reportError('could not send the message', error);
        }
      };
      input.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || !input.value.trim()) return;
        ev.preventDefault();
        send('text', input.value);
      });
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        switch (button.dataset.act) {
          case 'cancel': this.openFriends(game, back); return;
          case 'stickers': box.querySelector('.chat-stickers').hidden = !box.querySelector('.chat-stickers').hidden; return;
          case 'sticker': box.querySelector('.chat-stickers').hidden = true; send('sticker', button.dataset.id); return;
          case 'send': if (input.value.trim()) send('text', input.value); return;
          case 'give': this.openGiftComposer(game, back, uid); return;
          case 'unfriend': this.confirmUnfriend(game, back, uid); return;
          case 'invite-battle': this.inviteToBattle(game, uid); return;
          case 'invite-trade': this.inviteToTrade(game, back, uid); return;
          default:
        }
      };
      try {
        const messages = await PG.Social.history(uid);
        if (!list.isConnected) return;
        // tin tới trong lúc tải cũng nằm trong lịch sử: vẽ lại từ đầu theo đúng thứ tự
        shown.clear();
        list.innerHTML = messages.length ? '' : `<p class="muted small">${PG.t('Say hi to {name}!', { name: escapeHtml(friend.name) })}</p>`;
        messages.forEach(append);
        PG.Social.markRead(uid);
      } catch (error) {
        reportError('could not load messages', error);
      }
    },

    confirmUnfriend(game, back, uid) {
      const friend = PG.Social.findFriend(uid);
      if (!friend) { this.openFriends(game, back); return; }
      this.showPlayerCard(game, back, friend, PG.t('Remove {name} from your friends? Your chat with them is deleted too.', { name: `<b>${escapeHtml(friend.name)}</b>` }),
        `<button class="btn primary" data-act="remove">${PG.t('Remove friend')}</button>`, () => PG.Social.remove(uid));
    },

    // Mời một bạn đang online: mở phòng như nút Tạo phòng, rồi gửi lời mời kèm mã phòng
    inviteToBattle(game, uid) {
      const friend = PG.Social.findFriend(uid);
      if (!friend || !friend.online) { this.toast(PG.t('{name} is not in the game right now.', { name: escapeHtml(friend ? friend.name : '') })); return; }
      this.chooseFriendBattleTeam(game, { role: 'host', code: PG.Pvp.createRoomCode(), inviteUid: uid });
    },

    async inviteToTrade(game, back, uid) {
      const friend = PG.Social.findFriend(uid);
      if (!friend || !friend.online) { this.toast(PG.t('{name} is not in the game right now.', { name: escapeHtml(friend ? friend.name : '') })); return; }
      if (!PG.Trade.isAvailable()) { this.toast(PG.t('Finish syncing your save with the cloud on the main menu first.')); return; }
      try {
        const code = await PG.Trade.createRoom(game);
        this.openTradeRoom(game, back, code);
        await this.sendRoomInvite(uid, 'trade', code);
      } catch (error) {
        reportError('could not invite to trade', error);
      }
    },

    // ---------- tặng quà ----------
    openGiftComposer(game, back, uid) {
      const friend = PG.Social.findFriend(uid);
      if (!friend) { this.openFriends(game, back); return; }
      if (!PG.Trade.isAvailable()) { this.toast(PG.t('Finish syncing your save with the cloud on the main menu first.')); return; }
      const owned = PG.Trade.ownedMons(game);
      const pickedUids = new Set(), items = {};
      let money = 0, isBusy = false;
      // thân và đáy để trống, render() điền vào (đáy rỗng thì tradeView bỏ hẳn nên đặt sẵn một dòng)
      const box = showScreen(tradeView(tradeHead(PG.t('Gift for {name}', { name: escapeHtml(friend.name) }), { closeAct: 'cancel', closeLabel: PG.t('Back') }), '', '<p></p>'));
      const gift = () => ({ mons: owned.filter((mon) => pickedUids.has(mon.uid)), items: { ...items }, money });
      const render = () => {
        const fee = PG.Trade.transferFee(gift());
        const isEmpty = !pickedUids.size && !Object.keys(items).length && !money;
        const canPay = game.state.money >= money + fee;
        const itemRow = (id) => {
          const count = items[id] || 0, ownedCount = PG.Trade.bagCount(game, id);
          return `<div class="bag-item"><span class="icon">${itemIcon(id)}</span><span class="trade-info"><b>${ITEMS[id].name}</b><small>${PG.t('You have {count}', { count: ownedCount })}</small></span>
            <span class="trade-qty"><button class="btn xs" data-act="gift-item" data-id="${id}" data-delta="-1" ${count ? '' : 'disabled'}>−</button><b>${count}</b>
            <button class="btn xs" data-act="gift-item" data-id="${id}" data-delta="1" ${count < ownedCount ? '' : 'disabled'}>+</button></span></div>`;
        };
        const body = box.querySelector('.trade-body'), scrollTop = body.scrollTop;
        body.innerHTML = `
          <p class="muted small">${PG.t('Gifts cost a transfer fee, paid by you: more for higher levels, shiny and legendary Pokémon, valuable items and more money.')}</p>
          ${sectionHead('Pokémon', pickedUids.size || '')}
          <div class="trade-grid">${owned.map((mon) => monChip(mon, { act: 'gift-mon', isOn: pickedUids.has(mon.uid) })).join('')}</div>
          ${sectionHead(PG.t('Items and money'))}
          <div class="bag">
            <div class="bag-item trade-money"><span class="icon trade-coin">₽</span><span class="trade-info"><b>${PG.t('Money')}</b><small>${PG.t('You have ₽ {money}', { money: game.state.money.toLocaleString() })}</small></span>
              <input class="name-input" data-gift-money type="number" min="0" max="${game.state.money}" step="1" inputmode="numeric" placeholder="0" value="${money || ''}">
              <button class="btn sm" data-act="gift-money">${PG.t('Set')}</button></div>
            ${PG.Trade.tradeableItemIds(game).map(itemRow).join('')}</div>`;
        body.scrollTop = scrollTop;
        box.querySelector('.trade-foot').innerHTML = `<p class="muted small">${PG.t('Transfer fee')} <b class="friend-fee ${canPay ? '' : 'short'}">₽ ${fee.toLocaleString()}</b></p>
          <button class="btn primary" data-act="send-gift" ${isEmpty || !canPay ? 'disabled' : ''}>${PG.t('Send gift')}</button>`;
      };
      render();
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled || isBusy) return;
        switch (button.dataset.act) {
          case 'cancel': this.openFriendChat(game, back, uid); return;
          case 'gift-mon': {
            const monUid = button.dataset.uid;
            if (pickedUids.has(monUid)) pickedUids.delete(monUid);
            else pickedUids.add(monUid);
            render();
            return;
          }
          case 'gift-item': {
            const id = button.dataset.id, count = (items[id] || 0) + Number(button.dataset.delta);
            if (count > 0) items[id] = count;
            else delete items[id];
            render();
            return;
          }
          case 'gift-money': {
            const amount = Math.floor(Number(box.querySelector('[data-gift-money]').value || 0));
            money = Math.max(0, Math.min(amount, game.state.money));
            render();
            return;
          }
          case 'send-gift': {
            isBusy = true;
            try {
              const fee = await PG.Social.sendGift(game, uid, gift());
              this.updateWorldHud(game);
              this.toast(PG.t('Gift sent to {name}. Transfer fee: ₽ {fee}.', { name: escapeHtml(friend.name), fee: fee.toLocaleString() }));
              this.openFriendChat(game, back, uid);
            } catch (error) {
              reportError('could not send the gift', error);
              isBusy = false;
            }
            return;
          }
          default:
        }
      };
    },

    // ---------- lời mời đấu / trao đổi ----------
    async sendRoomInvite(uid, kind, code) {
      if (!sentInvites.has(code)) sentInvites.set(code, new Map());
      sentInvites.get(code).set(uid, 'sent');
      for (const mount of inviteMounts) if (mount.el.isConnected) mount.render();
      try {
        await PG.Social.invite(uid, kind, code);
      } catch (error) {
        sentInvites.get(code).delete(uid);
        for (const mount of inviteMounts) if (mount.el.isConnected) mount.render();
        throw error;
      }
    },

    // Rời phòng: rút những lời mời chưa ai trả lời
    cancelRoomInvites(kind, code) {
      const invited = sentInvites.get(code);
      if (!invited) return;
      sentInvites.delete(code);
      for (const [uid, status] of invited) {
        if (status === 'sent') PG.Social.uninvite(uid, kind, code).catch((error) => console.warn('Friends: could not withdraw an invitation.', error));
      }
    },

    // Danh sách mời nhanh trong phòng chờ: người cùng Wi-Fi và bạn bè đang online. el là thẻ rỗng trong phòng; tự vẽ lại khi trạng thái đổi.
    mountInviteList(el, kind, code) {
      const render = () => {
        if (!PG.Social.isConnected) { el.innerHTML = ''; return; }
        const players = new Map();
        for (const player of PG.Social.nearby) players.set(player.uid, { ...player, note: PG.t('On your Wi-Fi') });
        for (const friend of PG.Social.friendsByStatus('friend')) {
          if (friend.online && !players.has(friend.uid)) players.set(friend.uid, { ...friend, note: PG.t('Friend') });
        }
        const invited = sentInvites.get(code) || new Map();
        const statusNote = { sent: PG.t('Invited'), declined: PG.t('Declined'), accepted: PG.t('Joining…') };
        el.innerHTML = `${sectionHead(PG.t('Invite quickly'), players.size || '')}
          <div class="trade-grid">${[...players.values()].map((player) => playerChip(player, statusNote[invited.get(player.uid)] || player.note, { act: 'invite-player', isOnline: true })).join('')
            || `<p class="muted small">${PG.t('Trainers on your Wi-Fi and friends who are online show up here.')}</p>`}</div>`;
      };
      el.onclick = async (ev) => {
        const button = ev.target.closest('[data-act="invite-player"]');
        if (!button) return;
        ev.stopPropagation();
        const status = (sentInvites.get(code) || new Map()).get(button.dataset.uid);
        if (status === 'sent' || status === 'accepted') return;
        try {
          await this.sendRoomInvite(button.dataset.uid, kind, code);
        } catch (error) {
          reportError('could not send the invitation', error);
        }
      };
      inviteMounts.add({ el, render });
      render();
    },

    // Thẻ lời mời ở đầu màn hình, không đóng màn đang mở; đang trong trận thì tự từ chối để không làm phiền
    showInviteBanner(invite) {
      const game = PG.Social.game;
      if (!game || (game.battle && game.battle.state !== 'over')) {
        PG.Social.answer(invite, false).catch((error) => console.warn('Friends: could not answer an invitation.', error));
        return;
      }
      if (banner) this.answerBanner(false);
      const kindText = invite.kind === 'battle' ? PG.t('invites you to battle') : PG.t('invites you to trade');
      const el = document.createElement('div');
      el.className = 'invite-banner';
      el.style.setProperty('--invite-seconds', `${INVITE_SECONDS}s`);
      el.innerHTML = `<div class="invite-card">${faceImg(invite.trainer)}
        <span class="trade-info"><b>${escapeHtml(invite.name || PG.t('Trainer'))}</b><small>${kindText}</small></span>
        <button class="btn" data-act="decline">${PG.t('Decline')}</button><button class="btn primary" data-act="accept">${PG.t('Accept')}</button>
        <i class="invite-timer"></i></div>`;
      document.body.appendChild(el);
      banner = { el, invite, timer: setTimeout(() => this.answerBanner(false), INVITE_SECONDS * 1000) };
      el.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (button) this.answerBanner(button.dataset.act === 'accept');
      };
    },

    hideInviteBanner() {
      if (!banner) return;
      clearTimeout(banner.timer);
      banner.el.remove();
      banner = null;
    },

    async answerBanner(isAccepted) {
      if (!banner) return;
      const { invite } = banner;
      this.hideInviteBanner();
      const game = PG.Social.game;
      if (isAccepted && invite.kind === 'trade' && !PG.Trade.isAvailable()) {
        this.toast(PG.t('Finish syncing your save with the cloud on the main menu first.'));
        isAccepted = false;
      }
      try {
        await PG.Social.answer(invite, isAccepted);
      } catch (error) {
        console.warn('Friends: could not answer an invitation.', error);
      }
      if (!isAccepted) return;
      const back = () => this.closeModal();
      if (invite.kind === 'battle') {
        this.choosePvpTeam(game, {
          confirm: PG.t('Join room'),
          onDone: (team) => this.enterFriendBattleRoom(game, { role: 'guest', code: invite.code }, team),
          onCancel: back,
        });
        return;
      }
      try {
        await PG.Trade.joinRoom(game, invite.code);
        this.openTradeRoom(game, back, invite.code);
      } catch (error) {
        reportError('could not join the trade room', error);
      }
    },
  });
})();
