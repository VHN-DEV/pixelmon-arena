// Màn bắt Pokémon hoang dã: mở bằng nút Bóng ngay trong trận (Battle.promptCatch), trận dừng chờ.
// Chọn loại bóng đang có (mỗi ô ghi tỉ lệ bắt lúc này, theo máu còn lại) rồi ném; thoát ra thì quay lại đánh tiếp, quay lại trận cũng được.
// Tỉ lệ bắt do trận tính (Battle.catchChance / resolveCatch); màn này chỉ hiển thị và trừ bóng qua game.useBall.
// Trước khi ném có thể cho Pokémon ăn một quả (treat trong game-data.js): lần ném kế tiếp dễ bắt hơn, ném xong là hết tác dụng.
// Dùng chung khung của màn trao đổi và bảng kết quả rank (.trade-*, .rank-popup); phần riêng ở catch.css.
(function () {
  const UI = PG.UI;
  const { ITEMS, TYPES } = PG;
  const { escapeHtml, portraitImg, itemIcon, nameMarks, hpColor, tradeHead, tradeView, sectionHead } = UI.markup;
  const CATCH_MODAL = 'tcard-modal trade-modal rank-popup catch-modal';
  // nhịp lắc của bóng giống lúc còn ném trong trận: mỗi lần lắc 0,6 giây, bắt được thì lắc đủ 3 lần
  const SHAKE_MS = 600;
  const CATCH_SHAKES = 3;
  const MAX_FAILED_SHAKES = 3;
  const RESULT_DELAY_MS = 300;   // lắc xong chờ một nhịp rồi mới báo kết quả
  const ESCAPED_RETURN_MS = 1400;   // thoát ra: để đọc lời báo rồi mới quay lại trận

  function berryChip(id, count, isOn) {
    return `<button class="trade-chip ${isOn ? 'on' : ''}" data-act="berry" data-berry="${id}" title="${escapeHtml(ITEMS[id].desc)}">${itemIcon(id, 'large')}
      <span class="trade-info"><b>${ITEMS[id].name}</b><small>×${count} · ×${ITEMS[id].treat.catchRate.toLocaleString(PG.lang)}</small></span></button>`;
  }

  // chance: tỉ lệ bắt của bóng này lúc này (0..1)
  function ballChip(id, count, isOn, chance) {
    return `<button class="trade-chip ${isOn ? 'on' : ''}" data-act="pick" data-ball="${id}" title="${escapeHtml(ITEMS[id].desc)}">${itemIcon(id, 'large')}
      <span class="trade-info"><b>${ITEMS[id].name}</b><small>×${count} · <em class="catch-odds">${Math.round(chance * 100)}%</em></small></span></button>`;
  }

  Object.assign(UI, {
    // Trả về promise: 'caught' khi đã bắt được (người chơi bấm Tiếp tục), 'escaped' khi Pokémon thoát khỏi bóng, 'back' khi quay lại trận không ném.
    openCatchScreen(game, battle) {
      const mon = battle.enemy.mon;
      const name = escapeHtml(mon.name);
      const ownedBalls = () => PG.BALL_IDS.filter(id => game.ballCount(id) > 0);
      let selectedBall = ownedBalls()[0] || null;
      const items = game.state.items;
      const ownedBerries = () => Object.keys(ITEMS).filter(id => ITEMS[id].treat && items[id] > 0);
      // quả Pokémon đang ăn, có tác dụng cho lần ném kế tiếp; giữ trên trận để quay lại trận rồi mở lại vẫn còn
      let activeBerry = battle.catchBerry || null;
      const berryRate = () => (activeBerry ? ITEMS[activeBerry].treat.catchRate : 1);
      const hp = mon.hp / mon.maxHp;
      let isThrowing = false;
      let isCaught = false;

      return new Promise((resolve) => {
        const box = this.modal(tradeView(tradeHead(PG.t('Catch {name}', { name }), { closeAct: 'leave', closeLabel: PG.t('Back to the battle') }), `
          <section class="catch-stage" style="--c:${TYPES[mon.types[0]].color}">
            <div class="catch-target">${portraitImg(mon.species, mon)}</div>
            <b>${name}${nameMarks(mon)}</b>
            <small>Lv ${mon.level}</small>
            <div class="catch-hp"><span class="bar"><span style="width:${hp * 100}%;background:${hpColor(hp)}"></span></span><small>HP ${mon.hp}/${mon.maxHp}</small></div>
            <p class="catch-note">${PG.t('The lower its HP, the easier {name} is to catch. Pick a ball and throw it.', { name })}</p>
          </section>
          <div class="catch-balls"></div>
          <div class="catch-berries"></div>`,
        `<button class="btn" data-act="leave">${PG.t('Back to the battle')}</button>
          <button class="btn primary" data-act="throw" data-enter>${PG.t('Throw')}</button>`), { cls: CATCH_MODAL });
        const target = box.querySelector('.catch-target');
        const note = box.querySelector('.catch-note');
        const throwButton = box.querySelector('[data-act="throw"]');
        const leaveButtons = box.querySelectorAll('[data-act="leave"]');

        const renderBalls = () => {
          const balls = ownedBalls();
          if (!balls.includes(selectedBall)) selectedBall = balls[0] || null;
          const total = balls.reduce((sum, id) => sum + game.ballCount(id), 0);
          box.querySelector('.catch-balls').innerHTML = `${sectionHead(PG.t('Poké Balls'), total)}
            <div class="trade-grid">${balls.length
              ? balls.map(id => ballChip(id, game.ballCount(id), id === selectedBall, battle.catchChance(id, berryRate()))).join('')
              : `<p class="muted">${PG.t('Out of Poké Balls! Buy more at the Poké Mart.')}</p>`}</div>`;
          throwButton.disabled = !selectedBall;
          renderBerries();
        };

        const renderBerries = () => {
          // quả đang có tác dụng vẫn hiện (sáng viền) dù vừa ăn viên cuối, để người chơi biết lần ném tới được cộng
          const berries = activeBerry && !ownedBerries().includes(activeBerry) ? [activeBerry, ...ownedBerries()] : ownedBerries();
          const section = box.querySelector('.catch-berries');
          if (!section) return;
          section.innerHTML = berries.length || activeBerry ? `${sectionHead(PG.t('Berries'), berries.reduce((sum, id) => sum + items[id], 0))}
            <div class="trade-grid">${berries.map(id => berryChip(id, items[id], id === activeBerry)).join('')}</div>` : '';
        };

        // cho ăn: trừ quả ngay, quả có tác dụng tới hết lần ném kế tiếp; đang có quả tác dụng thì không cho ăn thêm
        const feedBerry = (id) => {
          if (activeBerry || !(items[id] > 0)) return;
          items[id]--;
          activeBerry = battle.catchBerry = id;
          PG.Audio.sfx('heal');
          note.textContent = PG.t('{name} ate the {item}! The next throw is ×{rate} likelier to catch it.', { name: mon.name, item: ITEMS[id].name, rate: ITEMS[id].treat.catchRate.toLocaleString(PG.lang) });
          renderBalls();
        };

        const setBusy = (isBusy) => {
          isThrowing = isBusy;
          throwButton.disabled = isBusy || !selectedBall;
          leaveButtons.forEach(button => { button.disabled = isBusy; });
        };

        // Pokémon vừa bắt: Heal Ball hồi máu, Friend Ball thân thiết sẵn; nhớ quả bóng để thả về tự nhiên thì nhận lại đúng quả đó
        const keepCaught = (ballType) => {
          PG.Audio.sfx('caught');
          if (ballType === 'heal_ball') mon.heal();
          if (ITEMS[ballType].catchFriendship) mon.friendship = Math.max(mon.friendship, ITEMS[ballType].catchFriendship);
          mon.ball = ballType;
        };

        const showResult = (ballType) => {
          target.classList.remove('shaking');
          if (isCaught) {
            keepCaught(ballType);
            target.classList.add('caught');
            // ba ngôi sao bung lên trên quả bóng như lúc bắt được trong game
            target.insertAdjacentHTML('beforeend', '<span class="catch-stars"><i></i><i></i><i></i></span>');
            note.textContent = PG.t('Gotcha! {name} was caught!', { name: mon.name });
            // đã bắt được: chỉ còn nút Tiếp tục (nút đóng cũng là Tiếp tục), không ném hay bỏ đi nữa
            const closeButton = box.querySelector('.tcard-close');
            closeButton.dataset.act = 'done';
            closeButton.disabled = false;
            box.querySelector('.catch-balls').remove();
            box.querySelector('.catch-berries').remove();
            box.querySelector('.trade-foot').innerHTML = `<button class="btn primary" data-act="done" data-enter>${PG.t('Continue')}</button>`;
            return;
          }
          // thoát ra: như mất một lượt, quay lại trận đánh tiếp (Battle.promptCatch bắt chờ rồi mới ném lại)
          PG.Audio.sfx('breakFree');
          target.innerHTML = portraitImg(mon.species, mon);
          note.textContent = PG.t('Oh no! {name} broke free!', { name: mon.name });
          setTimeout(() => { this.closeModal(); resolve('escaped'); }, ESCAPED_RETURN_MS);
        };

        const throwBall = () => {
          if (isThrowing || !selectedBall) return;
          const ballType = selectedBall;
          setBusy(true);
          game.useBall(ballType);
          PG.Audio.sfx('throwBall');
          isCaught = battle.resolveCatch(ballType, berryRate());
          activeBerry = battle.catchBerry = null;
          const shakes = isCaught ? CATCH_SHAKES : 1 + Math.floor(battle.rng() * MAX_FAILED_SHAKES);
          // trận của engine pixelmon-battle: bảng đóng lại, quả bóng bay ra sân rồi lắc ngay trên sân (pb/pb-battle.js throwOnField)
          if (battle.throwOnField) {
            this.closeModal();
            battle.throwOnField(ballType, { caught: isCaught, shakes }).then(() => {
              if (isCaught) keepCaught(ballType);
              else PG.Audio.sfx('breakFree');
              resolve(isCaught ? 'caught' : 'escaped');
            });
            return;
          }
          // đèn ở nút bóng chớp đỏ theo mỗi lần lắc (catch.css)
          target.innerHTML = `<span class="catch-ball">${itemIcon(ballType, 'large')}<i class="catch-ball-light"></i></span>`;
          target.style.setProperty('--shake-ms', `${SHAKE_MS}ms`);
          target.classList.add('shaking');
          note.textContent = '…';
          for (let i = 0; i < shakes; i++) setTimeout(() => PG.Audio.sfx('shake'), i * SHAKE_MS);
          setTimeout(() => showResult(ballType), shakes * SHAKE_MS + RESULT_DELAY_MS);
        };

        box.onclick = (ev) => {
          const button = ev.target.closest('[data-act]');
          if (!button || button.disabled) return;
          switch (button.dataset.act) {
            case 'pick':
              if (isThrowing) return;
              selectedBall = button.dataset.ball;
              renderBalls();
              return;
            case 'throw':
              throwBall();
              return;
            case 'berry':
              if (isThrowing) return;
              feedBerry(button.dataset.berry);
              return;
            case 'leave':
              if (isThrowing) return;
              this.closeModal();
              resolve('back');
              return;
            case 'done':
              this.closeModal();
              resolve('caught');
              return;
          }
        };

        renderBalls();
      });
    },
  });
})();
