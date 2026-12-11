// Màn đấu với bạn bằng mã phòng: tạo phòng / vào phòng, chọn đội, chờ bạn vào. Kết nối và lockstep ở features/pvp/pvp-session.js.
// Dùng chung khung của màn trao đổi (.trade-* trong trade.css) để các màn online cùng một phong cách.
(function () {
  const UI = PG.UI;
  const { escapeHtml, tradeHead, tradeView, sectionHead } = UI.markup;
  const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;
  const PVP_MODAL = 'wide tcard-modal trade-modal';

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

    enterFriendBattleRoom(game, room, team) {
      leaveWaitingRoom();
      const isHost = room.role === 'host';
      const box = this.modal(tradeView(tradeHead(PG.t('Friend Battle'), { closeAct: 'pvp-leave', closeLabel: PG.t('Leave the room') }), isHost
        ? `<p class="muted">${PG.t('Share this code with your friend:')}</p><p class="pvp-code">${room.code}</p>
          <p class="muted pvp-status">${PG.t('Opening the room…')}</p>`
        : `<p class="muted">${PG.t('Joining room {code}…', { code: `<b>${room.code}</b>` })}</p>`), { cls: PVP_MODAL });
      box.onclick = (ev) => {
        if (!ev.target.closest('[data-act="pvp-leave"]')) return;
        leaveWaitingRoom();
        this.openFriendBattle(game);
      };
      const profile = { name: game.state.playerName, trainer: game.state.trainer, team: team.map(mon => mon.toJSON()) };
      const current = PG.Pvp.connect({ code: room.code, role: room.role, profile }, {
        onWaiting: () => {
          const status = box.querySelector('.pvp-status');
          if (status) status.textContent = PG.t('Waiting for your friend to join…');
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
