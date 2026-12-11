// Màn bắt Pokémon hoang dã: mở sau khi người chơi hạ được nó (trong trận không còn ném bóng).
// Chọn loại bóng đang có rồi ném; trượt thì Pokémon thoát ra và còn bóng thì ném tiếp được, hoặc bỏ đi.
// Tỉ lệ bắt do trận tính (Battle.resolveCatch, công thức cũ); màn này chỉ hiển thị và trừ bóng qua game.useBall.
// Dùng chung khung của màn trao đổi và bảng kết quả rank (.trade-*, .rank-popup); phần riêng ở catch.css.
(function () {
  const UI = PG.UI;
  const { ITEMS, TYPES } = PG;
  const { escapeHtml, portraitImg, itemIcon, nameMarks, tradeHead, tradeView, sectionHead } = UI.markup;
  const CATCH_MODAL = 'tcard-modal trade-modal rank-popup catch-modal';
  // nhịp lắc của bóng giống lúc còn ném trong trận: mỗi lần lắc 0,6 giây, bắt được thì lắc đủ 3 lần
  const SHAKE_MS = 600;
  const CATCH_SHAKES = 3;
  const MAX_FAILED_SHAKES = 3;
  const RESULT_DELAY_MS = 300;   // lắc xong chờ một nhịp rồi mới báo kết quả

  function ballChip(id, count, isOn) {
    return `<button class="trade-chip ${isOn ? 'on' : ''}" data-act="pick" data-ball="${id}" title="${escapeHtml(ITEMS[id].desc)}">${itemIcon(id, 'large')}
      <span class="trade-info"><b>${ITEMS[id].name}</b><small>×${count}</small></span></button>`;
  }

  Object.assign(UI, {
    // Trả về promise: true khi đã bắt được (người chơi bấm Tiếp tục), false khi bỏ đi.
    openCatchScreen(game, battle) {
      const mon = battle.enemy.mon;
      const name = escapeHtml(mon.name);
      const ownedBalls = () => PG.BALL_IDS.filter(id => game.ballCount(id) > 0);
      let selectedBall = ownedBalls()[0] || null;
      let isThrowing = false;
      let isCaught = false;

      return new Promise((resolve) => {
        const box = this.modal(tradeView(tradeHead(PG.t('Catch {name}', { name }), { closeAct: 'leave', closeLabel: PG.t('Walk away') }), `
          <section class="catch-stage" style="--c:${TYPES[mon.types[0]].color}">
            <div class="catch-target">${portraitImg(mon.species, mon)}</div>
            <b>${name}${nameMarks(mon)}</b>
            <small>Lv ${mon.level}</small>
            <p class="catch-note">${PG.t('{name} is worn out! Pick a ball and throw it.', { name })}</p>
          </section>
          <div class="catch-balls"></div>`,
        `<button class="btn" data-act="leave">${PG.t('Walk away')}</button>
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
              ? balls.map(id => ballChip(id, game.ballCount(id), id === selectedBall)).join('')
              : `<p class="muted">${PG.t('Out of Poké Balls! Buy more at the Poké Mart.')}</p>`}</div>`;
          throwButton.disabled = !selectedBall;
        };

        const setBusy = (isBusy) => {
          isThrowing = isBusy;
          throwButton.disabled = isBusy || !selectedBall;
          leaveButtons.forEach(button => { button.disabled = isBusy; });
        };

        const showResult = (ballType) => {
          target.classList.remove('shaking');
          if (isCaught) {
            PG.Audio.sfx('caught');
            if (ballType === 'heal_ball') mon.heal();
            target.classList.add('caught');
            note.textContent = PG.t('Gotcha! {name} was caught!', { name: mon.name });
            // đã bắt được: chỉ còn nút Tiếp tục (nút đóng cũng là Tiếp tục), không ném hay bỏ đi nữa
            const closeButton = box.querySelector('.tcard-close');
            closeButton.dataset.act = 'done';
            closeButton.disabled = false;
            box.querySelector('.catch-balls').remove();
            box.querySelector('.trade-foot').innerHTML = `<button class="btn primary" data-act="done" data-enter>${PG.t('Continue')}</button>`;
            return;
          }
          PG.Audio.sfx('breakFree');
          target.innerHTML = portraitImg(mon.species, mon);
          note.textContent = PG.t('Oh no! {name} broke free!', { name: mon.name });
          setBusy(false);
          renderBalls();
        };

        const throwBall = () => {
          if (isThrowing || !selectedBall) return;
          const ballType = selectedBall;
          setBusy(true);
          game.useBall(ballType);
          PG.Audio.sfx('throwBall');
          isCaught = battle.resolveCatch(ballType);
          const shakes = isCaught ? CATCH_SHAKES : 1 + Math.floor(battle.rng() * MAX_FAILED_SHAKES);
          target.innerHTML = itemIcon(ballType, 'large');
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
            case 'leave':
              if (isThrowing) return;
              this.closeModal();
              resolve(false);
              return;
            case 'done':
              this.closeModal();
              resolve(true);
              return;
          }
        };

        renderBalls();
      });
    },
  });
})();
