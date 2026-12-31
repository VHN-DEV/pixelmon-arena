// Màn đấu xếp hạng: bậc rank và điểm, chọn đội, chờ ghép trận. Kết nối máy chủ ở features/pvp/ranked-session.js.
// Trận diễn ra như đấu với bạn (pvp-session.js) hoặc với bot; phần sau trận (điểm, XP, thưởng mốc) ở bootstrap.js.
// Dùng chung khung của màn trao đổi (.trade-*) và thẻ bậc rank trong pvp.css.
(function () {
  const UI = PG.UI;
  const { escapeHtml, tradeHead, tradeView, sectionHead, itemChip, moneyChip } = UI.markup;
  const RANK_EMBLEM_BASE = `${import.meta.env.BASE_URL}assets/ranks/`;
  const RANKED_MODAL = 'wide tcard-modal trade-modal';
  // bảng kết quả trận / lên rank: cùng khung nhưng hẹp hơn
  const RANK_POPUP_MODAL = 'tcard-modal trade-modal rank-popup';
  // "Đã tìm thấy đối thủ" hiện một lúc trước trận với bot, như lúc vào phòng với người thật
  const BOT_START_DELAY_MS = 1200;
  // Đối thủ không vào phòng trong chừng này (đóng game đúng lúc được ghép) thì thôi, tìm trận khác
  const ROOM_READY_TIMEOUT_MS = 15_000;

  // Khi đang ở màn này (chưa vào trận): kết nối máy chủ xếp hạng, phòng trận đã ghép, đồng hồ. Vào trận rồi thì bootstrap giữ.
  let session = null;
  let room = null;
  let searchTimer = 0;
  let startTimer = 0;

  function stopTimers() {
    clearInterval(searchTimer);
    clearTimeout(startTimer);
    searchTimer = 0;
    startTimer = 0;
  }

  function leaveRanked() {
    stopTimers();
    if (room) room.close();
    room = null;
    if (session) session.close();
    session = null;
  }

  // Giao kết nối cho bootstrap lúc vào trận. Mất kết nối giữa trận thì lúc báo kết quả sẽ tự kết nối lại.
  function handOverSession() {
    stopTimers();
    const handed = session;
    session = null;
    room = null;
    handed.onClosed = () => {};
    return handed;
  }

  // Huy hiệu của rank (ảnh vẽ mịn, không phải pixel art); size: lớp cỡ trong pvp.css
  function rankEmblem(tier, size = 'large') {
    return `<img class="rank-emblem ${size}" src="${RANK_EMBLEM_BASE}${tier.emblem}.png" alt="">`;
  }

  // Thẻ rank: huy hiệu, tên rank, điểm và thanh tới rank kế tiếp. change: điểm vừa được / mất sau trận, null thì không hiện.
  function rankCard(points, change = null) {
    const tiers = PG.Ranked.tiers, tierIndex = PG.Ranked.findTierIndex(points), tier = tiers[tierIndex], next = tiers[tierIndex + 1];
    const progress = next ? Math.round((100 * (points - tier.minPoints)) / (next.minPoints - tier.minPoints)) : 100;
    const changeTag = change === null ? ''
      : `<span class="rank-change ${change > 0 ? 'up' : change < 0 ? 'down' : ''}">${change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '±0'}</span>`;
    return `<section class="trade-panel rank-card rank-${tier.ball}">
      ${rankEmblem(tier)}
      <span class="rank-tier">${tier.name}</span>
      <b class="rank-points">${points.toLocaleString()}${changeTag}</b><small class="muted">${PG.t('rank points')}</small>
      <div class="bar rank-bar"><div style="width:${progress}%"></div></div>
      <small class="muted">${next ? PG.t('{points} points to {rank}', { points: (next.minPoints - points).toLocaleString(), rank: next.name }) : PG.t('Top rank reached')}</small>
    </section>`;
  }

  // Bảng một nút (kết quả trận, lên rank); nút chính bấm được bằng Enter
  function showPopup(ui, title, body, button) {
    return new Promise((resolve) => {
      const box = ui.modal(tradeView(tradeHead(title, { closeAct: 'popup-ok', closeLabel: button }), body,
        `<button class="btn primary" data-act="popup-ok" data-enter>${button}</button>`), { cls: RANK_POPUP_MODAL });
      box.onclick = (ev) => { if (ev.target.closest('[data-act="popup-ok"]')) { ui.closeModal(); resolve(); } };
    });
  }

  // Bảng thưởng: huy hiệu lớn nảy ra trên quầng sáng, dòng nhỏ (label) trên tên rank, rồi các ô phần thưởng
  function showRewardPopup(ui, title, label, tier, reward) {
    const { money, balls, items } = reward;
    const chips = [...Object.entries({ ...balls, ...items }).map(([id, count]) => itemChip(id, count)), ...(money ? [moneyChip(money)] : [])];
    return showPopup(ui, title, `
      <section class="rank-up rank-${tier.ball}">
        ${rankEmblem(tier, 'hero')}
        <small>${label}</small>
        <b>${tier.name}</b>
      </section>
      ${sectionHead(PG.t('Rewards'))}
      <div class="trade-grid">${chips.join('')}</div>`, PG.t('Collect'));
  }

  function formatReward(reward) {
    const parts = Object.entries({ ...reward.balls, ...reward.items }).map(([id, count]) => `${PG.ITEMS[id].name} ×${count}`);
    if (reward.money) parts.push(`₽${reward.money.toLocaleString()}`);
    return parts.join(', ');
  }

  // "Season 1 · ends Jan 1": ngày kết thúc theo giờ máy người chơi (mùa đổi lúc 0 giờ UTC)
  function formatSeason(rank) {
    const date = new Date(rank.seasonEnd).toLocaleDateString(PG.lang, { day: 'numeric', month: 'short' });
    return PG.t('Season {number} · ends {date}', { number: PG.Ranked.findSeasonNumber(rank.season), date });
  }

  function formatWait(ms) {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  Object.assign(UI, {
    async openRanked(game) {
      leaveRanked();
      if (!PG.Ranked.isAvailable()) {
        this.showRankedMessage(game, navigator.onLine
          ? PG.t('Sign in with Google on the main menu to play ranked battles. Your rank is kept with your account.')
          : PG.t('You are offline. Ranked battles come back when you reconnect.'));
        return;
      }
      const box = this.modal(tradeView(tradeHead(PG.t('Ranked Battle')), `<p class="muted">${PG.t('Connecting…')}</p>`), { cls: RANKED_MODAL });
      box.onclick = (ev) => { if (ev.target.closest('[data-act="back"]')) { leaveRanked(); this.closeModal(); } };
      const current = PG.Ranked.connect();
      session = current;
      let rank;
      try {
        rank = await current.open();
      } catch (error) {
        if (session !== current) return;   // người chơi đã đóng màn này
        leaveRanked();
        this.showRankedMessage(game, error.message);
        return;
      }
      if (session !== current) return;
      current.onClosed = (message) => { leaveRanked(); this.showRankedMessage(game, message); };
      await game.giveRankRewards(rank);
      if (session === current) this.showRankView(game);
    },

    showRankView(game) {
      const rank = session.rank, tiers = PG.Ranked.tiers;
      // mốc thưởng kế tiếp: bậc đầu tiên trên bậc cao nhất từng đạt
      const milestone = tiers.find((candidate, index) => index > rank.bestTier && candidate.reward);
      const box = this.modal(tradeView(tradeHead(PG.t('Ranked Battle')), `
        ${sectionHead(PG.t('Your rank'), formatSeason(rank))}
        ${rankCard(rank.points)}
        ${milestone ? `<p class="muted small">${PG.t('Reach {rank} to get {reward}.', { rank: milestone.name, reward: formatReward(milestone.reward) })}</p>` : ''}
        <p class="muted small">${PG.t('If the season ended now, you would get {reward}.', { reward: formatReward(tiers[PG.Ranked.findTierIndex(rank.points)].seasonReward) })}</p>
        <p class="muted">${PG.t('Battle trainers near your rank in real time. Each win gives 10 rank points, plus a bonus for 2 or more wins in a row. A loss costs nothing in Beginner ranks and a few points from Poké Ball Rank up. Your Pokémon earn XP in every ranked battle, and both teams fight at full health.')}</p>`,
      `<button class="btn primary" data-act="ranked-find">${PG.t('Find a match')}</button>`), { cls: RANKED_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        if (button.dataset.act === 'back') { leaveRanked(); this.closeModal(); return; }
        if (button.dataset.act !== 'ranked-find') return;
        this.choosePvpTeam(game, {
          confirm: PG.t('Find a match'),
          onDone: (team) => this.searchRankedMatch(game, team),
          onCancel: () => { if (session) this.showRankView(game); },
        });
      };
    },

    searchRankedMatch(game, team) {
      if (!session) return;   // mất kết nối trong lúc chọn đội: đã báo lỗi rồi
      const startedAt = Date.now();
      const box = this.modal(tradeView(tradeHead(PG.t('Ranked Battle'), { closeAct: 'ranked-cancel', closeLabel: PG.t('Stop searching') }),
        `<p class="muted pvp-status">${PG.t('Looking for an opponent near your rank…')}</p><p class="pvp-code">0:00</p>`,
        `<button class="btn" data-act="ranked-cancel">${PG.t('Cancel')}</button>`), { cls: RANKED_MODAL });
      const clock = box.querySelector('.pvp-code');
      searchTimer = setInterval(() => { clock.textContent = formatWait(Date.now() - startedAt); }, 1000);
      box.onclick = (ev) => {
        if (!ev.target.closest('[data-act="ranked-cancel"]') || !session) return;
        stopTimers();
        session.cancel();
        this.showRankView(game);
      };
      // Đã ghép xong thì không huỷ được nữa: trận với bot bỏ dở tính là thua, trận với người đối thủ đang vào phòng
      const showOpponentFound = () => {
        stopTimers();
        box.querySelector('.trade-body').innerHTML = `<p class="pvp-status">${PG.t('Opponent found! Getting the battle ready…')}</p>`;
        box.querySelectorAll('[data-act="ranked-cancel"]').forEach((button) => button.remove());
      };
      session.onMatch = ({ match, role }) => {
        showOpponentFound();
        this.enterRankedRoom(game, team, match, role);
      };
      session.onBot = ({ match }) => {
        showOpponentFound();
        startTimer = setTimeout(() => game.beginRankedBotBattle({ session: handOverSession(), match, team }), BOT_START_DELAY_MS);
      };
      session.queue();
    },

    // Vào phòng trận đã ghép (mã phòng là mã trận), như đấu với bạn
    enterRankedRoom(game, team, match, role) {
      const profile = { name: game.state.playerName, trainer: game.state.trainer, team: team.map(mon => mon.toJSON()), unlocks: PG.Pvp.formUnlocks(game) };
      const isInBattle = () => Boolean(game.battle && game.battle.pvp);
      // Trận đã ghép mà không đánh được (đối thủ không vào phòng, mất kết nối trước khi bắt đầu): báo "không đánh xong"
      // để đối thủ không tự nhận thắng một mình được, rồi mới đóng kết nối xếp hạng
      const fail = (message) => {
        const unfinished = session;
        session = null;
        leaveRanked();
        if (unfinished) {
          unfinished.onClosed = () => {};
          unfinished.reportResult(match, 'draw').then(() => unfinished.close());
        }
        this.showRankedMessage(game, message);
      };
      const current = PG.Pvp.connect({ code: match, role, profile }, {
        onWaiting: () => {},
        // đối thủ đã vào phòng: thôi đếm giờ chờ, sang xem đội
        onPreview: (teams, chooseOrder) => { clearTimeout(startTimer); this.previewPvpTeams(teams).then(chooseOrder); },
        onReady: (setup) => game.beginPvpBattle(setup, current, { session: handOverSession(), match, team }),
        onError: (message) => { if (isInBattle()) game.stopPvpBattle(message); else fail(message); },
        onClosed: (reason) => {
          if (isInBattle()) { game.handlePvpClosed(reason); return; }
          fail(reason === 'left' ? PG.t('Your opponent left before the battle started. Find another match.')
            : PG.t('Could not reach the battle server. Check your connection and try again.'));
        },
      });
      room = current;
      startTimer = setTimeout(() => fail(PG.t('Your opponent did not show up. Find another match.')), ROOM_READY_TIMEOUT_MS);
    },

    // message là chữ của game (không đến từ người chơi khác) nhưng vẫn thoát HTML cho chắc
    showRankedMessage(game, message) {
      const box = this.modal(tradeView(tradeHead(PG.t('Ranked Battle')), `<p>${escapeHtml(message)}</p>`,
        '<button class="btn primary" data-act="ranked-again">OK</button>'), { cls: RANKED_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        if (button.dataset.act === 'ranked-again' && PG.Ranked.isAvailable()) this.openRanked(game);
        else this.closeModal();
      };
    },

    // Sau trận xếp hạng: rank, điểm mới và số điểm vừa được / mất
    showRankChange(rank) {
      return showPopup(this, PG.t('Ranked result'), `${sectionHead(PG.t('Your rank'))}${rankCard(rank.points, rank.change)}`, PG.t('Continue'));
    },

    // Lần đầu lên Rank 1 của một loại bóng: huy hiệu mới và phần thưởng (đã cộng vào túi trước khi hiện)
    async showRankRewards(tiers) {
      for (const tier of tiers) await showRewardPopup(this, PG.t('Rank up!'), PG.t('New rank reached'), tier, tier.reward);
    },

    // Mùa trước đã kết thúc: rank cuối cùng và thưởng cuối mùa (đã cộng vào túi trước khi hiện)
    showSeasonReward(season, tier) {
      return showRewardPopup(this, PG.t('Season {number} results', { number: PG.Ranked.findSeasonNumber(season) }), PG.t('Final rank'), tier, tier.seasonReward);
    },
  });
})();
