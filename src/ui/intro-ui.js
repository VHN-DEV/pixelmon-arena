// Màn mở đầu cho người chơi mới, dựng như một đoạn phim ngắn trong phòng thí nghiệm của Giáo sư Oak:
// Giáo sư Oak chào hỏi, người chơi chọn trainer, đặt tên, rồi mở các Poké Ball trên bệ để chọn Pokémon đầu tiên.
// Lần đầu tới Johto cũng dùng màn này: Giáo sư Elm chào trong phòng thí nghiệm của ông rồi tặng Pokémon Johto.
// Màn này chỉ hiển thị và trả lựa chọn về; bootstrap.js mới ghi vào hồ sơ và tạo Pokémon.
// Hộp thoại dùng chữ của hộp thoại gym (.dlg-who, .dlg-text); thẻ Pokémon nhận được dùng khung màn bắt Pokémon (.catch-stage); phần riêng ở intro.css.
(function () {
  const UI = PG.UI;
  const { SPECIES, TYPES } = PG;
  const { escapeHtml, typeBadge, animatedPortraitImg, tradeHead, tradeView } = UI.markup;

  const PLAYER_NAME_MAX_LENGTH = 12;   // khớp với pvp-rules.js, nơi server cắt tên người chơi
  // nhịp gõ chữ như hộp thoại gym: mỗi nhịp hiện thêm 2 ký tự, cứ 4 ký tự kêu một tiếng
  const TYPING_INTERVAL_MS = 22;
  const CHARACTERS_PER_TICK = 2;
  const CHARACTERS_PER_TALK_SOUND = 4;
  // Các mốc thời gian dưới đây khớp với hoạt ảnh cùng tên trong intro.css
  const SCENE_FADE_MS = 800;           // tối dần rồi sáng lại khi đổi cảnh (intro-cover-fade)
  const FLASH_MS = 500;                // chớp trắng khi bóng bật mở và khi thu Pokémon vào bóng (intro-cover-flash)
  const PEDESTAL_APPEAR_MS = 300;      // bệ đầu tiên nở ra rồi bóng mới bắt đầu rơi (intro-pedestal-in)
  const PEDESTAL_STAGGER_MS = 100;     // các bệ nở lần lượt từ trái sang phải
  const BALL_DROP_STAGGER_MS = 300;    // các quả bóng rơi xuống bệ lần lượt chứ không cùng lúc
  const BALL_DROP_MS = 1000;           // intro-ball-drop: rơi xuống rồi nảy ba nhịp
  const BALL_OPEN_PAUSE_MS = 300;      // bóng nằm yên một chút trên bệ rồi mới bật mở
  const BALL_OPEN_STAGGER_MS = 330;    // các quả bóng bật mở lần lượt (intro-ball-open)
  const REVEAL_ANIMATION_MS = 900;     // Pokémon trắng vươn lên từ quả bóng rồi hiện màu (intro-reveal)
  const CENTER_SLIDE_MS = 400;         // bệ được chọn trượt vào giữa hàng
  const BALL_APPEAR_MS = 400;          // quả bóng hiện ra phía trên Pokémon, ánh sáng tụ vào nó (intro-ball-appear)
  const RECALL_ANIMATION_MS = 1000;    // Pokémon hoá cột sáng bay vào bóng (intro-recall)
  const BALL_WOBBLE_MS = 600;          // intro-ball-wobble
  const BALL_ZOOM_MS = 500;            // bóng lao về phía màn hình rồi biến mất (intro-ball-zoom)
  const CARD_MODAL = 'tcard-modal trade-modal rank-popup catch-modal';

  const wait = (durationMs) => new Promise(resolve => setTimeout(resolve, durationMs));

  const artUrl = (trainerKey) => PG.trainerArt(trainerKey) || PG.trainerUrl(trainerKey, true);
  // giáo sư không có trong danh sách trainer chọn được (Elm) nên lấy thẳng ảnh toàn thân <key>_art.png
  const professorArtUrl = (key) => `${import.meta.env.BASE_URL}assets/sprites/trainers/${key}_art.png`;
  // Dấu * đánh dấu từ khoá tô vàng trong lời thoại nên phải bỏ khỏi tên người chơi tự nhập
  const plainName = (name) => name.replace(/\*/g, '');

  // Giáo sư chào người chơi ở từng vùng: phòng thí nghiệm (class lab-<key>, ảnh nền trong intro.css), lời chào
  // và các Pokémon đặt trên bệ. Kanto là màn mở đầu của game mới; Johto là lần đầu tới Johto,
  // khi Pokémon Kanto đã ở lại nên Giáo sư Elm tặng một bạn đồng hành mới.
  const PROFESSORS = {
    1: {
      key: 'oak',
      name: 'Oak',
      starters: () => PG.REGIONS[1].starters,
      greeting: () => [
        PG.t('Hello there! Welcome to the world of *Pokémon*! I am *Professor Oak*.'),
        PG.t('Pokémon live all over this world. Trainers catch them, raise them and battle side by side with them.'),
        PG.t('Before your journey begins, I would like to know a little about you.'),
      ],
      partnerLine: () => PG.t('Your very own *Pokémon* adventure is about to begin! But first, you need a partner.'),
    },
    2: {
      key: 'elm',
      name: 'Elm',
      starters: () => PG.REGIONS[2].starters,
      greeting: (state) => [
        PG.t('Welcome to *Johto*! I am *Professor Elm*. Professor Oak told me all about you, *{name}*!', { name: plainName(state.playerName) }),
      ],
      partnerLine: () => PG.t('Your Kanto Pokémon stayed behind, so let me give you a new partner!'),
    },
    // Sinnoh chưa có trong game: cấu hình chờ sẵn để vùng 3 có cảnh chào của Giáo sư Rowan ngay khi được thêm vào.
    // Chưa có ảnh lab riêng (intro.css chưa có rule lab-rowan) nên tạm hiện nền phòng thí nghiệm của Oak.
    3: {
      key: 'rowan',
      name: 'Rowan',
      starters: () => PG.REGIONS[3].starters,
      greeting: (state) => [
        PG.t('So you are *{name}*. I am *Professor Rowan*, and this is *Sinnoh*.', { name: plainName(state.playerName) }),
      ],
      partnerLine: () => PG.t('Pokémon from other regions stay behind here. Choose a new partner, and choose well!'),
    },
  };

  // Hộp thoại gõ từng chữ; đoạn nằm giữa hai dấu * là từ khoá tô vàng.
  // Bấm khi đang gõ thì hiện hết dòng; bấm lần nữa thì sang dòng kế (chỉ với dòng cần bấm để đi tiếp).
  function createDialog(dialog) {
    const textElement = dialog.querySelector('.dlg-text');
    let typingTimer = null;
    let finishTyping = null;
    let advance = null;

    function stopTyping() {
      clearInterval(typingTimer);
      typingTimer = null;
    }

    function setAdvanceable(isAdvanceable) {
      dialog.classList.toggle('can-advance', isAdvanceable);
    }

    // waitForTap: true thì promise xong khi người chơi bấm qua dòng; false thì xong khi gõ hết (dòng hỏi, chờ bảng chọn bên trên)
    function show(line, { waitForTap = true } = {}) {
      stopTyping();
      cancel();
      const segments = line.split('*').map((part, index) => {
        const node = document.createElement(index % 2 ? 'em' : 'span');
        return { node, part };
      });
      textElement.replaceChildren(...segments.map(segment => segment.node));
      const totalLength = segments.reduce((sum, segment) => sum + segment.part.length, 0);
      let shownLength = 0;
      const render = () => {
        let remaining = shownLength;
        for (const segment of segments) {
          segment.node.textContent = segment.part.slice(0, Math.max(0, remaining));
          remaining -= segment.part.length;
        }
      };
      // Enter / Space chỉ bấm hộp thoại khi dòng này cần bấm để đi tiếp, để không giành phím của nút Confirm
      dialog.toggleAttribute('data-enter', waitForTap);
      setAdvanceable(false);
      return new Promise((resolve) => {
        const finish = () => {
          advance = null;
          setAdvanceable(false);
          dialog.removeAttribute('data-enter');
          resolve();
        };
        finishTyping = () => {
          stopTyping();
          shownLength = totalLength;
          render();
          if (!waitForTap) { finish(); return; }
          setAdvanceable(true);
          advance = finish;
        };
        // Nút Skip gọi cancel để kết thúc ngay dòng đang hiện
        advance = finish;
        typingTimer = setInterval(() => {
          shownLength = Math.min(totalLength, shownLength + CHARACTERS_PER_TICK);
          render();
          if (shownLength % CHARACTERS_PER_TALK_SOUND === 0) PG.Audio.sfx('talk');
          if (shownLength >= totalLength) finishTyping();
        }, TYPING_INTERVAL_MS);
      });
    }

    function cancel() {
      stopTyping();
      if (advance) advance();
    }

    dialog.onclick = () => {
      if (typingTimer) finishTyping();
      else if (dialog.classList.contains('can-advance')) advance();
    };
    return { show, cancel };
  }

  // Phủ một lớp màu lên cả màn trong durationMs rồi gỡ: is-fade tối dần để chuyển cảnh, is-flash chớp trắng
  function coverScreen(stage, effectClass, durationMs) {
    const cover = document.createElement('div');
    cover.className = `intro-cover ${effectClass}`;
    cover.style.animationDuration = `${durationMs}ms`;
    stage.append(cover);
    setTimeout(() => cover.remove(), durationMs);
  }

  // Đổi cảnh lúc màn tối hẳn (giữa lượt tối dần) để người chơi không thấy nền nhảy
  async function changeScene(stage, switchScene) {
    coverScreen(stage, 'is-fade', SCENE_FADE_MS);
    await wait(SCENE_FADE_MS / 2);
    switchScene();
    await wait(SCENE_FADE_MS / 2);
  }

  function waitForClick(element, selector) {
    return new Promise((resolve) => {
      element.onclick = (event) => {
        const target = event.target.closest(selector);
        if (!target || target.disabled) return;
        element.onclick = null;
        resolve(target);
      };
    });
  }

  async function pickTrainer(dialog, panel) {
    dialog.show(PG.t('Now tell me... which *trainer* looks most like you?'), { waitForTap: false });
    panel.innerHTML = `
      <div class="intro-trainers">${PG.TRAINERS.map(trainer => `
        <button class="intro-trainer" type="button" data-key="${trainer.key}">
          <img src="${artUrl(trainer.key)}" alt="">
          <small>${escapeHtml(trainer.name)}</small>
        </button>`).join('')}
      </div>
      <button class="intro-confirm" type="button" data-enter disabled>${PG.t('Confirm')}</button>`;
    const confirmButton = panel.querySelector('.intro-confirm');
    let pickedKey = null;
    panel.querySelector('.intro-trainers').onclick = (event) => {
      const card = event.target.closest('.intro-trainer');
      if (!card) return;
      pickedKey = card.dataset.key;
      panel.querySelectorAll('.intro-trainer').forEach(other => other.classList.toggle('picked', other === card));
      confirmButton.disabled = false;
    };
    await waitForClick(panel, '.intro-confirm');
    return pickedKey;
  }

  function askName(dialog, panel, trainerKey) {
    dialog.show(PG.t('And what is your *name*?'), { waitForTap: false });
    panel.innerHTML = `
      <form class="intro-name">
        <img src="${artUrl(trainerKey)}" alt="">
        <input class="name-input" maxlength="${PLAYER_NAME_MAX_LENGTH}" placeholder="${PG.t('Your name')}" autocomplete="off" spellcheck="false">
        <button class="intro-confirm" type="submit" disabled>${PG.t('Confirm')}</button>
      </form>`;
    const input = panel.querySelector('input');
    const confirmButton = panel.querySelector('.intro-confirm');
    input.oninput = () => { confirmButton.disabled = !input.value.trim(); };
    input.focus();
    return new Promise((resolve) => {
      panel.querySelector('form').onsubmit = (event) => {
        event.preventDefault();
        const name = input.value.trim().slice(0, PLAYER_NAME_MAX_LENGTH);
        if (name) resolve(name);
      };
    });
  }

  // Sân khấu tối: các bệ hiện ra, Poké Ball rơi xuống nảy tưng tưng từng quả rồi lần lượt bật mở triệu hồi Pokémon.
  // Bấm một Pokémon để xem, bấm Choose để nhận nó.
  async function pickStarter(stage, dialog, panel, professor) {
    await changeScene(stage, () => {
      stage.classList.add('is-starter');
      stage.querySelector('.intro-heading').textContent = PG.t('Professor {name} is offering you a Pokémon!', { name: professor.name });
    });
    dialog.show(PG.t('Which *Pokémon* will be your partner?'), { waitForTap: false });
    const starterIds = professor.starters();
    // --type-color: màu hệ chính, dùng cho quầng sáng khi Pokémon được chọn; các --*-delay xếp lượt từng bệ
    panel.innerHTML = `
      <div class="intro-pedestals">${starterIds.map((id, index) => `
        <button class="intro-pedestal" type="button" data-id="${id}" aria-label="${SPECIES[id].name}"
          style="--appear-delay:${index * PEDESTAL_STAGGER_MS}ms; --drop-delay:${PEDESTAL_APPEAR_MS + index * BALL_DROP_STAGGER_MS}ms;
            --open-delay:${index * BALL_OPEN_STAGGER_MS}ms; --type-color:${TYPES[SPECIES[id].types[0]].color}">
          <i class="intro-beam"></i><i class="pb"></i><i class="intro-burst"></i>${animatedPortraitImg(id)}
        </button>`).join('')}
      </div>
      <button class="intro-confirm" type="button" data-enter hidden disabled></button>`;
    const pedestals = panel.querySelector('.intro-pedestals');
    const chooseButton = panel.querySelector('.intro-confirm');

    const lastBallLandedMs = PEDESTAL_APPEAR_MS + (starterIds.length - 1) * BALL_DROP_STAGGER_MS + BALL_DROP_MS;
    await wait(lastBallLandedMs + BALL_OPEN_PAUSE_MS);
    // Chỉ chớp trắng cả màn một lần ở quả đầu; các quả sau tự loé sáng tại chỗ (nhiều chớp cả màn liên tiếp dễ gây chói mắt)
    coverScreen(stage, 'is-flash', FLASH_MS);
    starterIds.forEach((id, index) => setTimeout(() => PG.Audio.sfx('sendOut'), index * BALL_OPEN_STAGGER_MS));
    pedestals.classList.add('is-open', 'is-opening');
    await wait((starterIds.length - 1) * BALL_OPEN_STAGGER_MS + REVEAL_ANIMATION_MS);
    pedestals.classList.remove('is-opening');

    let pickedPedestal = null;
    pedestals.onclick = (event) => {
      const pedestal = event.target.closest('.intro-pedestal');
      if (!pedestal || pedestal === pickedPedestal) return;
      pickedPedestal = pedestal;
      pedestals.querySelectorAll('.intro-pedestal').forEach(other => other.classList.toggle('picked', other === pedestal));
      PG.Audio.sfx('click');
      const species = SPECIES[pedestal.dataset.id];
      dialog.show(`*${species.name}* · ${species.types.map(type => TYPES[type].name).join(' / ')} · Lv ${PG.STARTER_LEVEL}`, { waitForTap: false });
      chooseButton.textContent = PG.t('Choose {name}', { name: species.name });
      chooseButton.hidden = false;
      chooseButton.disabled = false;
    };
    await waitForClick(panel, '.intro-confirm');

    // Đã chọn: các bệ khác tan đi, bệ được chọn trượt vào giữa hàng, một quả bóng hiện ra phía trên,
    // Pokémon hoá cột sáng bay vào bóng, bóng chớp sáng, lắc rồi lao về phía màn hình
    const pickedId = pickedPedestal.dataset.id;
    pedestals.onclick = null;
    chooseButton.hidden = true;
    chooseButton.disabled = true;
    // đo trước khi các bệ khác mờ đi; transform không đổi bố cục nên khoảng trượt giữ nguyên
    const rowBox = pedestals.getBoundingClientRect();
    const pickedBox = pickedPedestal.getBoundingClientRect();
    const centerShift = rowBox.left + rowBox.width / 2 - (pickedBox.left + pickedBox.width / 2);
    pickedPedestal.style.setProperty('--center-shift', `${centerShift}px`);
    pedestals.classList.add('is-chosen');
    // dòng này gõ xong trong lúc hoạt ảnh chạy nên không bắt bấm; bóng bay đi xong là sang thẻ Pokémon ngay
    const youChoseLine = dialog.show(PG.t('You chose *{name}*!', { name: SPECIES[pickedId].name }), { waitForTap: false });
    await wait(CENTER_SLIDE_MS);
    PG.Audio.sfx('throwBall');
    await wait(BALL_APPEAR_MS + RECALL_ANIMATION_MS);
    coverScreen(stage, 'is-flash', FLASH_MS);
    pedestals.classList.add('is-sealing');
    PG.Audio.sfx('caught');
    await wait(BALL_WOBBLE_MS);
    pedestals.classList.add('is-sent');
    await Promise.all([youChoseLine, wait(BALL_ZOOM_MS)]);
    return pickedId;
  }

  // Thẻ Pokémon vừa nhận, cùng khung với thẻ sau khi bắt được Pokémon hoang dã
  function showPartnerCard(speciesId) {
    const species = SPECIES[speciesId];
    const box = UI.modal(tradeView(
      tradeHead(`${species.name}<span class="intro-new">${PG.t('New')}</span>`, { closeAct: 'done', closeLabel: PG.t('Continue') }), `
      <section class="catch-stage" style="--c:${TYPES[species.types[0]].color}">
        <div class="catch-target">${animatedPortraitImg(speciesId)}</div>
        <b>${species.name}</b>
        <small>No. ${String(species.dex).padStart(3, '0')} · Lv ${PG.STARTER_LEVEL}</small>
        <div>${species.types.map(typeBadge).join('')}</div>
        <p class="catch-note">${PG.t('{name} joined your team! Catch more Pokémon in Adventure.', { name: species.name })}</p>
      </section>`,
      `<button class="btn primary" data-act="done" data-enter>${PG.t('Awesome!')}</button>`), { cls: CARD_MODAL });
    return waitForClick(box, '[data-act="done"]');
  }

  Object.assign(UI, {
    // region: vùng có giáo sư chào (1 = Kanto khi bắt đầu game mới, 2 = lần đầu tới Johto).
    // Trả về promise { trainer, playerName, starterId }; bước nào hồ sơ đã có (trainer, tên, đội) thì bỏ qua.
    // starterId là null khi người chơi đã có Pokémon.
    async playIntro(state, region = 1) {
      const professor = PROFESSORS[region];
      // Thẻ Pokémon cuối cảnh có nền mờ nhìn xuyên được: ẩn HUD thế giới để không lộ đội cũ (đội Kanto khi vừa tới Johto).
      // Xong cảnh, enterWorld hoặc showTitle vẽ lại HUD với đội mới.
      document.getElementById('hud').classList.add('hidden');
      const box = this.modal(`
        <div class="intro-stage">
          <h2 class="intro-heading"></h2>
          <img class="intro-professor" src="${professorArtUrl(professor.key)}" alt="">
          <div class="intro-panel"></div>
          <button class="intro-dialog" type="button"><span class="dlg-who">Prof. ${professor.name}</span><span class="dlg-text"></span></button>
          <button class="intro-skip" type="button">${PG.t('Skip')} ⏭</button>
        </div>`, { cls: `intro-modal lab-${professor.key}` });
      const stage = box.querySelector('.intro-stage');
      const panel = box.querySelector('.intro-panel');
      const skipButton = box.querySelector('.intro-skip');
      const dialog = createDialog(box.querySelector('.intro-dialog'));

      // Lời chào có thể bỏ qua bằng nút Skip; các bước chọn thì không
      let isSkipped = false;
      skipButton.onclick = () => { isSkipped = true; dialog.cancel(); };
      for (const line of professor.greeting(state)) {
        if (isSkipped) break;
        await dialog.show(line);
      }
      skipButton.remove();

      const trainer = state.trainer || await pickTrainer(dialog, panel);
      let playerName = state.playerName;
      if (!playerName) {
        playerName = await askName(dialog, panel, trainer);
        panel.replaceChildren();
        await dialog.show(PG.t('Right! So your name is *{name}*!', { name: plainName(playerName) }));
      }
      panel.replaceChildren();
      let starterId = null;
      if (!state.party.length) {
        await dialog.show(professor.partnerLine());
        starterId = await pickStarter(stage, dialog, panel, professor);
        // tối dần rồi thẻ Pokémon vừa nhận bật lên (thẻ thay hẳn màn mở đầu nên chỉ cần nửa lượt tối)
        coverScreen(stage, 'is-fade', SCENE_FADE_MS);
        await wait(SCENE_FADE_MS / 2);
        await showPartnerCard(starterId);
      }
      // dòng hỏi cuối có thể vẫn đang gõ nếu người chơi bấm nhanh: dừng bộ gõ trước khi đóng màn
      dialog.cancel();
      this.closeModal();
      return { trainer, playerName, starterId };
    },
  });
})();
