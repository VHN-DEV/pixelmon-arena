// Màn đấu với bạn bằng mã phòng: tạo phòng / vào phòng, chọn đội, chờ bạn vào. Kết nối và lockstep ở features/pvp/pvp-session.js.
// Dùng chung khung của màn trao đổi (.trade-* trong trade.css) để các màn online cùng một phong cách.
(function () {
  const UI = PG.UI;
  const { escapeHtml, tradeHead, tradeView, sectionHead, portraitImg, typeBadge } = UI.markup;
  const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;
  const PVP_MODAL = 'wide tcard-modal trade-modal';
  // Màn xem đội trước trận: hết chừng này giây thì tự sẵn sàng với thứ tự đang chọn
  const PREVIEW_SECONDS = 20;

  // Thẻ Pokémon ở màn xem đội: hình, tên, cấp và hệ; không lộ đồ đang cầm, như xem đội ở game gốc
  function previewChip(mon, act = '') {
    const tag = act ? 'button' : 'div';
    return `<${tag} class="trade-chip" style="--c:${PG.TYPES[mon.types[0]].color}"${act ? ` data-act="${act}"` : ''}>${portraitImg(mon.species, mon)}
      <span class="trade-info"><b>${escapeHtml(mon.name)}</b><small>Lv ${mon.level} ${mon.types.map(typeBadge).join('')}</small></span></${tag}>`;
  }

  let connection = null;   // phòng đang chờ (chưa vào trận); vào trận rồi thì bootstrap giữ

  function leaveWaitingRoom() {
    if (connection) connection.close();
    connection = null;
  }

  Object.assign(UI, {
    openFriendBattle(game) {
      leaveWaitingRoom();
      if (!PG.Pvp.isAvailable()) {
        this.showFriendBattleMessage(game, PG.t('You are offline. Friend battles come back when you reconnect.'));
        return;
      }
      const box = this.modal(tradeView(tradeHead(PG.t('Friend Battle')), `
        <p class="muted">${PG.t('Battle a friend in real time: one of you creates a room and shares its code, the other joins with it. Both teams fight at full health. Nothing is won or lost.')}</p>
        <div class="trade-friend">
          <section class="trade-panel">${sectionHead(PG.t('Create a room'))}<p class="muted small">${PG.t('Get a code to share with your friend.')}</p>
            <button class="btn primary" data-act="pvp-create">${PG.t('Create room')}</button></section>
          <section class="trade-panel">${sectionHead(PG.t('Join a room'))}<p class="muted small">${PG.t('Enter the code your friend shared.')}</p>
            <div class="trade-join"><input class="name-input" data-room-code maxlength="6" placeholder="${PG.t('Code')}" autocomplete="off" spellcheck="false">
              <button class="btn" data-act="pvp-join">${PG.t('Join')}</button></div></section>
        </div>`), { cls: PVP_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        if (button.dataset.act === 'back') { this.closeModal(); return; }
        const code = box.querySelector('[data-room-code]').value.trim().toUpperCase();
        if (button.dataset.act === 'pvp-create') this.chooseFriendBattleTeam(game, { role: 'host', code: PG.Pvp.createRoomCode() });
        else if (button.dataset.act === 'pvp-join') {
          if (!ROOM_CODE_PATTERN.test(code)) { this.toast(PG.t('Enter the 6-character room code.')); return; }
          this.chooseFriendBattleTeam(game, { role: 'guest', code });
        }
      };
    },

    chooseFriendBattleTeam(game, room) {
      this.choosePvpTeam(game, {
        confirm: room.role === 'host' ? PG.t('Create room') : PG.t('Join room'),
        onDone: (team) => this.enterFriendBattleRoom(game, room, team),
        onCancel: () => this.openFriendBattle(game),
      });
    },

    // Đấu với bạn và xếp hạng: mang 1 tới 6 con, theo thứ tự trong đội. Con đầu ra sân trước, ngất thì con kế tiếp tự ra.
    choosePvpTeam(game, { confirm, onDone, onCancel }) {
      const party = game.state.party;
      if (party.length === 1) { onDone(party); return; }
      this.pickTeam({
        head: `<h2>${PG.t('Choose your team')}</h2>
          <p class="muted">${PG.t('Bring 1 to {count} Pokémon. When one faints, the next in line comes out.', { count: party.length })}</p>`,
        list: party.map(mon => ({ id: mon.species, mon, name: mon.name, level: mon.level })),
        min: 1, max: party.length, picked: party.map((_, i) => i), confirm, cancel: PG.t('Back'),
        onDone: (chosen) => onDone(chosen.map(it => it.mon)),
        onCancel,
      });
    },

    // room.inviteUid (tuỳ chọn): bạn được mời từ màn Bạn bè, gửi lời mời ngay khi phòng mở xong
    enterFriendBattleRoom(game, room, team) {
      leaveWaitingRoom();
      const isHost = room.role === 'host';
      const box = this.modal(tradeView(tradeHead(PG.t('Friend Battle'), { closeAct: 'pvp-leave', closeLabel: PG.t('Leave the room') }), isHost
        ? `<p class="muted">${PG.t('Share this code with your friend:')}</p><p class="pvp-code">${room.code}</p>
          <p class="muted pvp-status">${PG.t('Opening the room…')}</p><div class="friend-invites"></div>`
        : `<p class="muted">${PG.t('Joining room {code}…', { code: `<b>${room.code}</b>` })}</p>`), { cls: PVP_MODAL });
      box.onclick = (ev) => {
        if (!ev.target.closest('[data-act="pvp-leave"]')) return;
        leaveWaitingRoom();
        this.cancelRoomInvites('battle', room.code);
        this.openFriendBattle(game);
      };
      const profile = { name: game.state.playerName, trainer: game.state.trainer, team: team.map(mon => mon.toJSON()), unlocks: PG.Pvp.formUnlocks(game) };
      const current = PG.Pvp.connect({ code: room.code, role: room.role, profile }, {
        onWaiting: () => {
          const status = box.querySelector('.pvp-status');
          if (status) status.textContent = PG.t('Waiting for your friend to join…');
          // phòng đã mở thì mới mời: người được mời vào phòng trước chủ phòng sẽ bị từ chối
          const invites = box.querySelector('.friend-invites');
          if (invites) this.mountInviteList(invites, 'battle', room.code);
          if (room.inviteUid) this.sendRoomInvite(room.inviteUid, 'battle', room.code).catch((error) => this.toast(escapeHtml(error.message)));
        },
        onPreview: (teams, chooseOrder) => {
          this.cancelRoomInvites('battle', room.code);
          return this.previewPvpTeams(teams).then(chooseOrder);
        },
        onReady: (setup) => {
          connection = null;   // từ đây bootstrap giữ kết nối cho tới hết trận
          game.beginPvpBattle(setup, current);
        },
        onError: (message) => {
          if (game.battle && game.battle.pvp) { game.stopPvpBattle(message); return; }
          connection = null;
          this.showFriendBattleMessage(game, message);
        },
        onClosed: (reason) => {
          if (game.battle && game.battle.pvp) { game.handlePvpClosed(reason); return; }
          connection = null;
          this.showFriendBattleMessage(game, reason === 'left' ? PG.t('Your friend left the room.') : PG.t('Could not reach the battle server. Check your connection and try again.'));
        },
      });
      connection = current;
    },

    // Trước trận PvP (với bạn, xếp hạng kể cả với bot): xem đội đối thủ và xếp thứ tự ra sân. Chạm Pokémon theo thứ tự muốn ra,
    // con chưa chạm ra sau theo thứ tự trong đội. Hết PREVIEW_SECONDS thì tự sẵn sàng. Trả về thứ tự (chỉ số trong đội own);
    // sau đó màn này báo đang chờ đối thủ tới khi trận bắt đầu (bootstrap đóng nó).
    previewPvpTeams({ own, opponent, opponentName }) {
      return new Promise((resolve) => {
        const picked = [];
        const order = () => [...picked, ...own.map((_, i) => i).filter((i) => !picked.includes(i))];
        const box = this.modal(tradeView(`<div class="modal-head"><h2>${PG.t('Team preview')}</h2></div>`, `
          <p class="muted">${PG.t('Tap your Pokémon in the order you want them to battle. The rest follow in team order.')}</p>
          <section class="trade-panel">${sectionHead(PG.t("{name}'s team", { name: escapeHtml(opponentName) }), opponent.length)}
            <div class="trade-grid">${opponent.map((mon) => previewChip(mon)).join('')}</div></section>
          <section class="trade-panel pvp-order">${sectionHead(PG.t('Your battle order'), own.length)}
            <div class="trade-grid">${own.map((mon) => previewChip(mon, 'pvp-order')).join('')}</div></section>`,
          `<p class="muted pvp-status"></p><button class="btn" data-act="pvp-order-reset">${PG.t('Reset')}</button>
          <button class="btn primary" data-act="pvp-ready">${PG.t('Ready')}</button>`), { cls: `${PVP_MODAL} pvp-preview` });
        const chips = [...box.querySelectorAll('[data-act="pvp-order"]')], status = box.querySelector('.pvp-status');
        const deadline = Date.now() + PREVIEW_SECONDS * 1000;
        let isReady = false, timer = 0;
        const render = () => {
          const current = order();
          chips.forEach((chip, i) => { chip.dataset.order = current.indexOf(i) + 1; chip.classList.toggle('on', picked.includes(i)); });
          status.textContent = isReady ? PG.t('Waiting for {name}…', { name: opponentName })
            : PG.t('Battle starts in {seconds}s', { seconds: Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) });
        };
        const ready = () => {
          if (isReady) return;
          isReady = true;
          clearInterval(timer);
          box.querySelectorAll('.trade-foot .btn, [data-act="pvp-order"]').forEach((button) => { button.disabled = true; });
          render();
          resolve(order());
        };
        // màn này bị thay giữa chừng (đối thủ rời phòng thì màn báo lỗi hiện thay) cũng tính là sẵn sàng, để không treo
        timer = setInterval(() => { if (!box.isConnected || Date.now() >= deadline) ready(); else render(); }, 250);
        render();
        box.onclick = (ev) => {
          if (isReady) return;
          const chip = ev.target.closest('[data-act="pvp-order"]');
          if (chip) {
            const i = chips.indexOf(chip), at = picked.indexOf(i);
            if (at >= 0) picked.splice(at, 1);
            else picked.push(i);
            render();
          } else if (ev.target.closest('[data-act="pvp-order-reset"]')) { picked.length = 0; render(); }
          else if (ev.target.closest('[data-act="pvp-ready"]')) ready();
        };
      });
    },

    // message là chữ của game (không đến từ người chơi khác) nhưng vẫn thoát HTML cho chắc
    showFriendBattleMessage(game, message) {
      const box = this.modal(tradeView(tradeHead(PG.t('Friend Battle')), `<p>${escapeHtml(message)}</p>`,
        '<button class="btn primary" data-act="pvp-again">OK</button>'), { cls: PVP_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        if (button.dataset.act === 'back') this.closeModal();
        else if (button.dataset.act === 'pvp-again') this.openFriendBattle(game);
      };
    },

    // Nút bỏ chạy giữa trận với bạn là đầu hàng: hỏi lại cho khỏi bấm nhầm. Trận vẫn chạy trong lúc hỏi.
    confirmPvpForfeit(onConfirm) {
      const box = this.modal(tradeView(tradeHead(PG.t('Give up?'), { closeAct: 'pvp-keep', closeLabel: PG.t('Keep battling') }),
        `<p>${PG.t('Your opponent wins if you give up.')}</p>`,
        `<button class="btn" data-act="pvp-keep">${PG.t('Keep battling')}</button><button class="btn primary" data-act="pvp-forfeit">${PG.t('Give up')}</button>`), { cls: PVP_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        this.closeModal();
        if (button.dataset.act === 'pvp-forfeit') onConfirm();
      };
    },
  });
})();
