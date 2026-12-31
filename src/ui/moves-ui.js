// Chiêu thức theo pixelmon-battle, vẽ kiểu Trainer Card của pixelmon (quyết định GĐ 5, 2026-12-31):
//   - màn "Đổi chiêu" như trang chọn chiêu của nó (src/game/app.js renderEditor): thẻ chiêu màu hệ với loại, sức mạnh, hồi chiêu,
//     tầm đánh, mô tả của engine; thẻ loại chiêu (Tất cả/Vật lý/Đặc biệt/Trạng thái) và thứ tự (Theo danh sách/Mạnh nhất trước);
//     ▶ Xem thử trên hình nộm (features/moves/move-preview.js). Thẻ gọn, bấm vào mới mở mô tả và nút.
//   - hộp quên chiêu, thẻ "đã học" và thẻ lên cấp như Adventure của nó (src/adventure/menu.js forgetMove, learned, levelUp).
// Số liệu là của engine trận mới (src/data/pokemon/pixelmon-battle-moves.js); chiêu engine chưa có hiệu ứng thì có ổ khoá.
//   - người dạy chiêu ở Trung tâm Pokémon (như Adventure: ow.js tutor), dạy 3–4 chiêu theo hệ của thị trấn, lấy tiền mỗi lần dạy.
import { playMovePreview } from '../features/moves/move-preview.js';
import { canLearnFromTutor } from '../features/moves/tutors.js';
import { createNpcPortrait } from '../features/world/npc-sprites.js';

(function () {
  const UI = PG.UI;
  const { MOVES, TYPES, CONFIG } = PG;
  const { portraitImg, typeBadge, uiIcon, typeIcon, STAT_NAMES, STAT_COLORS } = UI.markup;
  const FRAMES_PER_SECOND = 60;
  const REACH_NAMES = { close: PG.t('Close range'), mid: PG.t('Mid range'), long: PG.t('Long range') };
  const CATEGORY_NAMES = { phys: PG.t('Physical'), spec: PG.t('Special'), status: PG.t('Status') };
  const CATEGORY_TABS = [['', PG.t('All')], ['phys', PG.t('Physical')], ['spec', PG.t('Special')], ['status', PG.t('Status')]];
  const ORDER_TABS = [['', PG.t('List order')], ['pow', PG.t('Strongest first')]];
  const MOVES_MODAL = 'tcard-modal moves-modal';
  // thẻ loại và thứ tự đã chọn, giữ trong phiên chơi
  let shownCategory = '';
  let shownOrder = '';
  // chỉ một xem thử chạy một lúc
  let preview = null;

  // Số liệu một chiêu: của engine; chiêu engine chưa có hiệu ứng (bị khoá) thì chỉ có hệ, loại và sức mạnh của pixelmon
  function moveFacts(id) {
    const move = MOVES[id], engine = PG.PIXELMON_BATTLE_MOVES[id];
    if (!engine) {
      return { type: move.type, cat: !move.power ? 'status' : move.special ? 'spec' : 'phys', power: move.power || 0, locked: true,
        desc: PG.t('This move has no effect in the new battles yet, so it cannot be used there.') };
    }
    const cat = engine.cat === 'phys' || engine.cat === 'spec' ? engine.cat : 'status';
    return { type: engine.type, cat, power: engine.power, seconds: engine.cd / FRAMES_PER_SECOND, reachName: REACH_NAMES[engine.reach] || '',
      desc: engine.desc ? PG.t(engine.desc) : '', locked: false };
  }

  function factsLine(facts) {
    const parts = [CATEGORY_NAMES[facts.cat], facts.power ? PG.t('{power} power', { power: facts.power }) : PG.t('No damage')];
    if (facts.locked) return parts.join(' · ');
    parts.push(`${facts.seconds.toFixed(1)} s`);
    if (facts.reachName) parts.push(facts.reachName);
    return parts.join(' · ');
  }

  const canPreview = (mon, id) => Boolean(mon && PG.PIXELMON_BATTLE_KEYS.species[mon.baseSpecies || mon.species] && PG.PIXELMON_BATTLE_KEYS.moves[id]);
  // người dạy chiêu: dáng như người dạy chiêu của Adventure (npc_gentleman)
  const TUTOR_NPC = 'gentleman';

  /**
   * Thẻ một chiêu: hàng gọn (biểu tượng hệ, tên, số liệu, nhãn bên phải); mở ra thì có mô tả, ▶ Xem thử và các nút actions.
   * @param {{ open?: boolean, badge?: string, actions?: string, isNew?: boolean }} options
   */
  function moveTile(mon, id, { open = false, badge = '', actions = '', isNew = false } = {}) {
    const facts = moveFacts(id), desc = facts.desc;
    const previewButton = canPreview(mon, id) ? `<button class="btn sm" data-act="preview" data-id="${id}">▶ ${PG.t('Preview')}</button>` : '';
    return `<div class="mv-tile ${open ? 'open' : ''} ${isNew ? 'new' : ''}" data-tile="${id}" style="--c:${TYPES[facts.type].color}">
      <button class="pd-move ${open ? 'on' : ''}" data-act="open" data-id="${id}" aria-expanded="${open}">
        <i>${typeIcon(facts.type)}</i>
        <span><b>${MOVES[id].name}</b><small>${factsLine(facts)}</small></span>
        ${facts.locked ? '<em>🔒</em>' : ''}${isNew ? `<em class="mv-newtag">${PG.t('NEW')}</em>` : ''}${badge ? `<em>${badge}</em>` : ''}
      </button>
      ${open ? `<div class="mv-more">
        ${desc ? `<p class="mv-desc">${desc}</p>` : ''}
        <div class="mv-preview" hidden></div>
        ${previewButton || actions ? `<div class="row">${previewButton}${actions}</div>` : ''}
      </div>` : ''}
    </div>`;
  }

  function stopPreview() {
    preview?.stop();
    preview = null;
  }

  // ▶ Xem thử trong thẻ chiêu đang mở: khung vẽ và thanh nút (làm lại, chậm, toàn màn hình, đóng)
  function startPreview(box, mon, id) {
    stopPreview();
    const slot = box.querySelector(`[data-tile="${id}"] .mv-preview`);
    if (!slot) return;
    slot.hidden = false;
    slot.innerHTML = `<canvas class="mv-canvas"></canvas>
      <div class="mv-bar"><span class="mv-note">${PG.t('Loading the preview…')}</span>
        <button class="btn xs" data-act="pv-restart" title="${PG.t('Start over')}" aria-label="${PG.t('Start over')}">↺</button>
        <button class="btn xs" data-act="pv-slow" title="${PG.t('Slow motion')}" aria-label="${PG.t('Slow motion')}">0.5×</button>
        <button class="btn xs" data-act="pv-full" title="${PG.t('Full screen')}" aria-label="${PG.t('Full screen')}">⛶</button>
        <button class="btn xs" data-act="pv-close" title="${PG.t('Close preview')}" aria-label="${PG.t('Close preview')}">✕</button></div>`;
    const note = slot.querySelector('.mv-note');
    const notes = { loading: PG.t('Loading the preview…'), playing: PG.t('{move} · on a loop', { move: MOVES[id].name }), failed: PG.t('The preview did not load.') };
    preview = { slot, ...playMovePreview(slot.querySelector('canvas'), { mon, moveId: id, onStatus: (state) => { note.textContent = notes[state]; } }) };
    box.querySelector(`[data-tile="${id}"] [data-act="preview"]`)?.setAttribute('hidden', '');
  }

  // Nút của khung xem thử; true nếu nút bấm là của nó
  function handlePreviewButton(act, button) {
    if (!preview || !act.startsWith('pv-')) return false;
    if (act === 'pv-restart') preview.restart();
    else if (act === 'pv-slow') button.classList.toggle('on', preview.toggleSlow());
    else if (act === 'pv-full') preview.slot.classList.toggle('full');
    else if (act === 'pv-close') {
      const tile = preview.slot.closest('.mv-tile');
      preview.slot.hidden = true;
      preview.slot.replaceChildren();
      stopPreview();
      tile?.querySelector('[data-act="preview"]')?.removeAttribute('hidden');
    }
    return true;
  }

  // chiêu trên thẻ loại đang chọn, theo thứ tự đang chọn (chiêu bị khoá xếp cuối khi xếp mạnh nhất trước)
  function movesOnTab(ids) {
    const shown = ids.filter((id) => !shownCategory || moveFacts(id).cat === shownCategory);
    return shownOrder === 'pow' ? shown.sort((first, second) => moveFacts(second).power - moveFacts(first).power) : shown;
  }

  function tabsHtml(tabs, chosen, act, countOf) {
    return `<div class="tcard-toggle mv-tabs">${tabs.map(([value, label]) => {
      const count = countOf?.(value);
      return `<button class="${value === chosen ? 'on' : ''}" data-act="${act}" data-v="${value}" ${count === 0 ? 'disabled' : ''}>${label}${count == null ? '' : ` ${count}`}</button>`;
    }).join('')}</div>`;
  }

  const monStrip = (mon) => `<div class="mv-mon">${portraitImg(mon.species, mon)}<div class="mv-name"><b>${mon.name}</b><small>Lv ${mon.level}</small></div>${mon.types.map(typeBadge).join('')}</div>`;

  function waitForOk(box, value) {
    return new Promise((resolve) => {
      box.querySelector('[data-enter]').onclick = () => { stopPreview(); UI.closeModal(); resolve(value); };
    });
  }

  Object.assign(UI, {
    moveFacts,

    // ---------- màn Đổi chiêu (nhớ lại chiêu đã mở, đổi thứ tự, quên chiêu) ----------
    openMoves(game, mon, back, openId = null) {
      stopPreview();
      const learnable = mon.learnableMoves();
      const upcoming = mon.upcomingMoves();
      const countOf = (category) => (category ? learnable.filter((id) => moveFacts(id).cat === category).length : learnable.length);
      const currentTiles = mon.moves.map((id, i) => moveTile(mon, id, { open: id === openId, badge: String(i + 1), actions: `
        <button class="btn sm" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="${PG.t('Move up')}">▲</button>
        <button class="btn sm" data-act="down" data-i="${i}" ${i === mon.moves.length - 1 ? 'disabled' : ''} title="${PG.t('Move down')}">▼</button>
        ${mon.moves.length > 1 ? `<button class="btn sm danger" data-act="forget" data-i="${i}">${PG.t('Forget')}</button>` : ''}` })).join('');
      const learnTiles = movesOnTab(learnable).map((id) => moveTile(mon, id, { open: id === openId, actions: `<button class="btn sm primary" data-act="learn" data-id="${id}">${PG.t('Learn')}</button>` })).join('');
      const upcomingTiles = upcoming.map(({ level, move }) => moveTile(mon, move, { open: move === openId, badge: `Lv ${level}` })).join('');
      const box = UI.modal(`
        <div class="modal-head"><h2>${PG.t("{name}'s moves", { name: mon.name })}</h2>
          <button class="tcard-close" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        <div class="mv-body">
          ${monStrip(mon)}
          <section class="pd-panel">
            <h3>${PG.t('Current moves ({count}/{max})', { count: mon.moves.length, max: CONFIG.MAX_MOVES })} <small class="muted">${PG.t('— the order is the battle key: move 1 is on key 1, and so on')}</small></h3>
            <div class="pd-move-list">${currentTiles}</div>
          </section>
          <section class="pd-panel">
            <h3>${PG.t('Ready to learn ({count})', { count: learnable.length })} <small class="muted">${PG.t('— tap to see it')}</small></h3>
            ${learnable.length ? `<div class="mv-sorts">${tabsHtml(CATEGORY_TABS, shownCategory, 'cat', countOf)}${tabsHtml(ORDER_TABS, shownOrder, 'order')}</div>
              <div class="pd-move-list">${learnTiles}</div>` : `<p class="muted small">${PG.t('Nothing new right now. Level up to unlock more moves.')}</p>`}
          </section>
          <section class="pd-panel">
            <h3>${PG.t('Coming up')}</h3>
            ${upcoming.length ? `<div class="pd-move-list">${upcomingTiles}</div>` : `<p class="muted small">${PG.t('No more level-up moves.')}</p>`}
          </section>
        </div>`, { cls: MOVES_MODAL });
      const reopen = (id = openId) => this.openMoves(game, mon, back, id);
      box.onclick = async (event) => {
        const button = event.target.closest('[data-act]');
        if (!button || handlePreviewButton(button.dataset.act, button)) return;
        const index = Number(button.dataset.i);
        switch (button.dataset.act) {
          case 'close': stopPreview(); this.closeModal(); back?.(); return;
          case 'open': reopen(button.dataset.id === openId ? null : button.dataset.id); return;
          case 'preview': startPreview(box, mon, button.dataset.id); return;
          case 'cat': shownCategory = button.dataset.v; reopen(); return;
          case 'order': shownOrder = button.dataset.v; reopen(); return;
          // đổi chỗ với chiêu bên cạnh: thứ tự là phím chiêu trong trận (1-4)
          case 'up':
          case 'down': {
            const other = button.dataset.act === 'up' ? index - 1 : index + 1;
            if (other < 0 || other >= mon.moves.length) return;
            [mon.moves[index], mon.moves[other]] = [mon.moves[other], mon.moves[index]];
            break;
          }
          case 'forget': {
            const forgotten = mon.forgetMove(index);
            this.toast(PG.t('{name} forgot {move}.', { name: mon.name, move: MOVES[forgotten].name }));
            openId = null;
            break;
          }
          case 'learn':
            stopPreview();
            this.closeModal();
            await this.offerMove(mon, button.dataset.id);
            openId = null;
            break;
          default: return;
        }
        game.save();
        reopen();
      };
    },

    // Học một chiêu: còn chỗ thì học luôn (thẻ "đã học"), đủ bốn chiêu thì hỏi quên chiêu nào (hoặc thôi không học)
    async offerMove(mon, moveId) {
      if (mon.moves.includes(moveId)) return;
      if (mon.tryLearn(moveId)) {
        await this.showLearned(mon, moveId);
        return;
      }
      const index = await this.pickMoveToForget(mon, moveId);
      if (index == null) {
        this.toast(PG.t('{name} did not learn {move}.', { name: mon.name, move: MOVES[moveId].name }));
        return;
      }
      const old = mon.moves[index];
      mon.replaceMove(index, moveId);
      this.toast(PG.t('{name} forgot {old} and learned {move}!', { name: mon.name, old: MOVES[old].name, move: MOVES[moveId].name }));
    },

    // Hộp quên chiêu như Adventure: chiêu mới ở đầu (bấm là thôi không học), rồi bốn chiêu đang biết. Trả về ô chiêu quên, null nếu thôi
    pickMoveToForget(mon, moveId, openId = moveId) {
      stopPreview();
      return new Promise((resolve) => {
        const newMove = MOVES[moveId].name;
        const tiles = [moveTile(mon, moveId, { open: openId === moveId, isNew: true, actions: `<button class="btn sm" data-act="skip">${PG.t('Don\'t learn {move}', { move: newMove })}</button>` }),
          ...mon.moves.map((id, i) => moveTile(mon, id, { open: openId === id, actions: `<button class="btn sm danger" data-act="forget" data-i="${i}">${PG.t('Forget {move}', { move: MOVES[id].name })}</button>` }))];
        const box = UI.modal(`
          <div class="mv-card-head">${portraitImg(mon.species, mon, 'class="big"')}
            <p>${PG.t('{name} wants to learn {move}. But {name} already knows {count} moves. Forget which move?', { name: `<b>${mon.name}</b>`, move: `<b>${newMove}</b>`, count: CONFIG.MAX_MOVES })}</p></div>
          <div class="pd-move-list">${tiles.join('')}</div>`, { cls: `${MOVES_MODAL} mv-card` });
        box.onclick = (event) => {
          const button = event.target.closest('[data-act]');
          if (!button || handlePreviewButton(button.dataset.act, button)) return;
          const act = button.dataset.act;
          if (act === 'preview') { startPreview(box, mon, button.dataset.id); return; }
          if (act === 'open') { this.pickMoveToForget(mon, moveId, button.dataset.id === openId ? null : button.dataset.id).then(resolve); return; }
          if (act !== 'skip' && act !== 'forget') return;
          stopPreview();
          this.closeModal();
          resolve(act === 'forget' ? Number(button.dataset.i) : null);
        };
      });
    },

    // Thẻ "đã học" như Adventure: Pokémon, chiêu mới với số liệu và mô tả
    showLearned(mon, moveId) {
      stopPreview();
      PG.Audio.sfx('levelUp');
      const box = UI.modal(`
        <div class="mv-card-head">${portraitImg(mon.species, mon, 'class="big"')}
          <p>${PG.t('{name} learned {move}!', { name: `<b>${mon.name}</b>`, move: `<b>${MOVES[moveId].name}</b>` })}</p></div>
        <div class="pd-move-list">${moveTile(mon, moveId, { open: true, isNew: true })}</div>
        <div class="row center"><button class="btn primary" data-enter>OK <kbd>Enter</kbd></button></div>`, { cls: `${MOVES_MODAL} mv-card` });
      box.addEventListener('click', (event) => {
        const button = event.target.closest('[data-act]');
        if (button && !handlePreviewButton(button.dataset.act, button) && button.dataset.act === 'preview') startPreview(box, mon, moveId);
      });
      return waitForOk(box);
    },

    // ---------- người dạy chiêu (Trung tâm Pokémon, features/world/interior.js) ----------
    // tutor: { moves, price } (features/moves/tutors.js findTutor). Mở thẻ một chiêu thì thấy con nào trong đội học được, bấm con đó là dạy;
    // chỉ trả tiền khi con đó thật sự học (thôi không học ở hộp quên chiêu thì không mất tiền).
    async openTutor(game, tutor, { greet = true, openId = null } = {}) {
      const tutorName = PG.t('Move Tutor'), portrait = createNpcPortrait(TUTOR_NPC);
      if (greet) await PG.Dialogue.say([PG.t('I can teach your Pokémon a move, for ₽{price} a lesson.', { price: tutor.price.toLocaleString() })], tutorName, portrait);
      stopPreview();
      const s = game.state, canPay = s.money >= tutor.price;
      const learnersOf = (id) => s.party.filter((mon) => canLearnFromTutor(mon, id, PG.TUTOR_LEARNERS));
      const tiles = tutor.moves.map((id) => {
        const learners = learnersOf(id);
        const actions = learners.length
          ? learners.map((mon) => `<button class="btn sm" data-act="teach" data-id="${id}" data-uid="${mon.uid}" ${canPay ? '' : 'disabled'}>${PG.t('Teach {name}', { name: mon.name })}</button>`).join('')
          : `<small class="muted">${PG.t('None of your Pokémon can learn it.')}</small>`;
        return moveTile(learners[0] || null, id, { open: id === openId, badge: learners.length ? `${learners.length}` : '', actions });
      }).join('');
      const box = UI.modal(`
        <div class="modal-head"><h2>${tutorName}</h2>
          <button class="tcard-close" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        <div class="mv-body">
          <p class="muted small">${PG.t('₽{price} a lesson · you have ₽{money}', { price: tutor.price.toLocaleString(), money: s.money.toLocaleString() })}${canPay ? '' : ` · ${PG.t('You do not have enough money.')}`}</p>
          <div class="pd-move-list">${tiles}</div>
        </div>`, { cls: MOVES_MODAL });
      box.onclick = async (event) => {
        const button = event.target.closest('[data-act]');
        if (!button || button.disabled || handlePreviewButton(button.dataset.act, button)) return;
        const act = button.dataset.act, id = button.dataset.id;
        if (act === 'close') { stopPreview(); this.closeModal(); return; }
        if (act === 'preview') { startPreview(box, learnersOf(id)[0], id); return; }
        if (act === 'open') { this.openTutor(game, tutor, { greet: false, openId: id === openId ? null : id }); return; }
        if (act !== 'teach') return;
        const mon = s.party.find((member) => String(member.uid) === button.dataset.uid);
        if (!mon || s.money < tutor.price) return;
        stopPreview();
        this.closeModal();
        await this.offerMove(mon, id);
        if (mon.moves.includes(id)) {
          s.money -= tutor.price;
          game.save();
        }
        this.openTutor(game, tutor, { greet: false, openId: id });
      };
    },

    // Thẻ lên cấp như Adventure: Pokémon, Lv cũ → mới, hệ, từng chỉ số và mức tăng
    showLevelUp(mon, fromLevel, statsBefore, statsAfter) {
      PG.Audio.sfx('levelUp');
      const rows = Object.keys(STAT_NAMES).map((key) => {
        const gain = statsAfter[key] - statsBefore[key];
        return `<span>${STAT_NAMES[key]}</span><b>${statsAfter[key]}</b><small style="color:${STAT_COLORS[key]}">${gain > 0 ? `+${gain}` : ''}</small>`;
      }).join('');
      const box = UI.modal(`
        <div class="mv-card-head">${portraitImg(mon.species, mon, 'class="big"')}
          <div class="mv-lvhead"><b>${mon.name}</b><span class="mv-lvup">Lv ${fromLevel} → ${mon.level}</span>${mon.types.map(typeBadge).join('')}</div></div>
        <div class="mv-lvstats">${rows}</div>
        <div class="row center"><button class="btn primary" data-enter>OK <kbd>Enter</kbd></button></div>`, { cls: `${MOVES_MODAL} mv-card` });
      return waitForOk(box);
    },
  });
})();
