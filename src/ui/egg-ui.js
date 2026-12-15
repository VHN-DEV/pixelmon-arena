// Màn Trứng (mở từ Menu), màn nở trứng và quầy nhà trẻ trong Trung tâm Pokémon. Nghiệp vụ ở features/eggs/egg-service.js (PG.Eggs).
// Dùng chung khung của màn trao đổi (.trade-*, trade.css) và thẻ trainer (.tcard-*); phần riêng ở eggs.css.
// Ảnh lồng ấp và trứng trong public/assets/eggs là ảnh của Pokémon GO (PokeMiners/pogo_assets, Images/Items):
// lồng IAP / Unlimited / Super / Timed và trứng 2 / 5 / 10 km. Repo đó không có lồng Daily Adventure nên
// incubator-daily.png lấy từ Dittobase (assets.dittobase.com/go/items/daily-adventure-incubator.png).
import { INCUBATOR_TYPES, DAYCARE_CAPACITY, countPerfectIvs, findHatchTier } from '../features/eggs/egg-rules.js';

(function () {
  const UI = PG.UI;
  const { SPECIES, TYPES } = PG;
  const { escapeHtml, portraitImg, itemIcon, nameMarks, tradeHead, tradeView, sectionHead } = UI.markup;
  const EGG_ART_BASE = `${import.meta.env.BASE_URL}assets/eggs/`;
  const EGG_MODAL = 'wide tcard-modal trade-modal egg-modal';
  const HATCH_MODAL = 'tcard-modal trade-modal rank-popup egg-modal';
  // trứng rung lắc chừng này rồi mới nở; tiếng lắc như Poké Ball ở các mốc trong HATCH_SHAKES_MS
  const HATCH_REVEAL_MS = 2400;
  const HATCH_SHAKES_MS = [300, 1100, 1900];
  const SECOND_MS = 1000;
  const SECONDS_PER_HOUR = 3600;
  const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;

  // Tên lồng là tên vật phẩm nên giữ tiếng Anh như mọi tên vật phẩm khác
  const INCUBATOR_LOOKS = {
    unlimited: { name: 'Egg Incubator ∞', image: 'incubator-unlimited.png' },
    daily: { name: 'Daily Adventure Incubator', image: 'incubator-daily.png' },
    basic: { name: 'Egg Incubator', image: 'incubator.png' },
    super: { name: 'Super Incubator', image: 'incubator-super.png' },
    timed: { name: 'Timed Incubator', image: 'incubator-timed.png' },
  };
  // trứng theo mức thời gian ấp (HATCH_TIERS): chấm xanh lá, cam, tím như trứng 2 / 5 / 10 km
  const EGG_IMAGES = ['egg-short.png', 'egg-medium.png', 'egg-long.png'];

  const EGG_GROUP_NAMES = {
    monster: PG.t('Monster'), 'water-1': PG.t('Water 1'), 'water-2': PG.t('Water 2'), 'water-3': PG.t('Water 3'),
    bug: PG.t('Bug'), flying: PG.t('Flying'), field: PG.t('Field'), fairy: PG.t('Fairy'), grass: PG.t('Grass'),
    'human-like': PG.t('Human-Like'), mineral: PG.t('Mineral'), amorphous: PG.t('Amorphous'), dragon: PG.t('Dragon'),
    ditto: 'Ditto', undiscovered: PG.t('Cannot breed'),
  };

  // đồng hồ cập nhật thời gian còn lại trên màn Trứng; dừng khi màn đóng hoặc vẽ lại
  let eggTimer = 0, daycareTimer = 0;
  // quả trứng người chơi vừa bấm Ấp khi có nhiều lồng trống: { eggIndex } (null là Mystery Egg), chờ chọn lồng
  let selectedEgg = null;

  function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / SECOND_MS));
    const days = Math.floor(totalSeconds / SECONDS_PER_DAY), hours = Math.floor((totalSeconds % SECONDS_PER_DAY) / SECONDS_PER_HOUR);
    const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / 60), seconds = totalSeconds % 60;
    if (days) return PG.t('{days} d {hours} h', { days, hours });
    if (hours) return minutes ? PG.t('{hours} h {minutes} min', { hours, minutes }) : PG.t('{hours} h', { hours });
    if (minutes) return seconds ? PG.t('{minutes} min {seconds} s', { minutes, seconds }) : PG.t('{minutes} min', { minutes });
    return PG.t('{seconds} s', { seconds });
  }

  function eggArt(image, cls = '') {
    return `<img class="egg-art ${cls}" src="${EGG_ART_BASE}${image}" alt="">`;
  }

  function eggImageFor(egg) {
    return EGG_IMAGES[findHatchTier(SPECIES[egg.species].base)];
  }

  function eggGroupsText(speciesId) {
    return (PG.EGG_GROUPS[speciesId] || ['undiscovered']).map((group) => EGG_GROUP_NAMES[group] || group).join(', ');
  }

  function incubatorNotes(slot, now) {
    const type = INCUBATOR_TYPES[slot.type], notes = [];
    if (type.isDaily) notes.push(PG.t('A free Egg every day'));
    else if (slot.uses === null && slot.expiresAt === null) notes.push(PG.t('Never breaks'));
    if (slot.uses !== null) notes.push(PG.t('{count} Eggs left', { count: slot.uses }));
    if (type.speed > 1) notes.push(PG.t('{speed}× faster', { speed: type.speed }));
    if (slot.expiresAt !== null) {
      notes.push(PG.Eggs.isExpired(slot, now) ? PG.t('Expired') : PG.t('Expires in {time}', { time: formatDuration(slot.expiresAt - now) }));
    }
    return notes.join(' · ');
  }

  // Một lồng: ảnh lồng với quả trứng bên trong, thanh tiến độ và giờ còn lại (cập nhật mỗi giây).
  // Lồng trống có nút "Đặt vào đây" khi người chơi đang chọn lồng cho một quả trứng.
  function incubatorCard(slot, index, now) {
    const type = INCUBATOR_TYPES[slot.type], look = INCUBATOR_LOOKS[slot.type];
    const art = `<div class="egg-incubator-art ${slot.type}">${eggArt(look.image, 'incubator')}${slot.egg ? eggArt(eggImageFor(slot.egg), 'inside') : ''}</div>`;
    const head = `${art}<b>${look.name}</b><small class="muted">${incubatorNotes(slot, now)}</small>`;
    if (slot.egg) {
      const { startedAt, hatchAt } = slot.egg;
      const isReady = hatchAt <= now;
      const progress = isReady ? 100 : Math.round((100 * (now - startedAt)) / (hatchAt - startedAt));
      return `<div class="egg-incubator ${isReady ? 'ready' : ''}" data-started-at="${startedAt}" data-hatch-at="${hatchAt}">${head}
        <small class="egg-time" data-egg-time>${isReady ? PG.t('Ready to hatch!') : PG.t('Hatches in {time}', { time: formatDuration(hatchAt - now) })}</small>
        <div class="bar egg-bar"><div data-egg-bar style="width:${progress}%"></div></div>
        ${isReady ? `<button class="btn sm primary" data-act="hatch" data-i="${index}">${PG.t('Hatch')}</button>` : ''}</div>`;
    }
    const isOpen = PG.Eggs.isSlotOpen(slot, now);
    const status = type.isDaily ? PG.t('A new Egg arrives tomorrow') : isOpen ? PG.t('Empty') : PG.t('Expired');
    return `<div class="egg-incubator empty">${head}<small class="egg-time">${status}</small>
      ${isOpen && selectedEgg ? `<button class="btn sm primary" data-act="place" data-slot="${index}">${PG.t('Put the Egg here')}</button>` : ''}</div>`;
  }

  // Một quả trứng chờ ấp. eggIndex: vị trí trong state.eggs, null là Mystery Egg trong túi
  function waitingEggCard({ art, title, note, eggIndex, canIncubate }) {
    const isSelected = Boolean(selectedEgg) && selectedEgg.eggIndex === eggIndex;
    return `<div class="trade-chip egg-card ${isSelected ? 'on' : ''}">${art}
      <span class="trade-info"><b>${title}</b><small>${note}</small></span>
      <button class="btn sm" data-act="incubate" data-egg="${eggIndex === null ? '' : eggIndex}" ${canIncubate ? '' : 'disabled'}>${PG.t('Incubate')}</button>
    </div>`;
  }

  // Lồng mới mua còn trong túi, lắp vào để dùng
  function spareIncubatorCard(type, count) {
    return `<div class="trade-chip egg-card">${eggArt(INCUBATOR_LOOKS[type].image)}
      <span class="trade-info"><b>${INCUBATOR_LOOKS[type].name}</b><small>×${count}</small></span>
      <button class="btn sm" data-act="setup" data-type="${type}">${PG.t('Set up')}</button>
    </div>`;
  }

  function hatchMarkup(mon, isInParty) {
    return `${portraitImg(mon.species, mon, 'class="egg-hatch-mon"')}
      <b>${escapeHtml(mon.name)}${nameMarks(mon)}</b>
      <p>${PG.t('{name} hatched from the Egg!', { name: escapeHtml(mon.name) })}</p>
      <small>${PG.t('Lv {level} · {count} perfect IVs', { level: mon.level, count: countPerfectIvs(mon.ivs) })}</small>
      <small>${isInParty ? PG.t('{name} joined your party!', { name: escapeHtml(mon.name) }) : PG.t('{name} was sent to the Box.', { name: escapeHtml(mon.name) })}</small>`;
  }

  // Bố hoặc mẹ đang ở nhà trẻ, với nhóm trứng để người chơi biết con nào hợp con nào, và số cấp đã lớn thêm từ lúc gửi
  function parentChip(mon, index, levelAtDeposit) {
    const grown = mon.level - levelAtDeposit;
    // ▲ ngắn gọn để nhóm trứng vẫn vừa một dòng trên điện thoại hẹp
    const level = `Lv ${mon.level}${grown > 0 ? ` <span class="daycare-grown" title="${PG.t('Grew {count} levels here', { count: grown })}">▲${grown}</span>` : ''}`;
    return `<div class="trade-chip egg-card" style="--c:${TYPES[mon.types[0]].color}">${portraitImg(mon.species, mon)}
      <span class="trade-info"><b>${escapeHtml(mon.name)}${nameMarks(mon)}</b><small>${level} · ${eggGroupsText(mon.species)}</small></span>
      <button class="btn sm" data-act="take" data-i="${index}">${PG.t('Take back')}</button>
    </div>`;
  }

  function daycareStatus(game, now) {
    const daycare = game.state.daycare, Eggs = PG.Eggs;
    if (daycare.parents.length < DAYCARE_CAPACITY) return PG.t('Leave two Pokémon here. A male and a female that share an Egg Group will have an Egg, and it inherits some of their IVs.');
    if (!Eggs.canDaycareBreed(daycare)) return PG.t("These two don't seem to like each other. They need to be a male and a female that share an Egg Group.");
    if (Eggs.isDaycareEggReady(daycare, now)) return PG.t('The two had an Egg! Take it and put it in an incubator.');
    return PG.t('The two seem to get along. An Egg will be ready in {time}.', { time: formatDuration(daycare.eggAt - now) });
  }

  Object.assign(UI, {
    openEggs(game, back) {
      clearInterval(eggTimer);
      const s = game.state, Eggs = PG.Eggs, now = Date.now();
      if (Eggs.refreshIncubators(s, now)) game.save();
      const openSlots = s.incubators.filter((slot) => Eggs.isSlotOpen(slot, now)).length;
      if (!openSlots) selectedEgg = null;
      const mysteryCount = s.items.mystery_egg || 0;
      const waiting = [
        mysteryCount ? waitingEggCard({ art: itemIcon('mystery_egg', 'large'), title: 'Mystery Egg',
          note: PG.t('×{count} · Who is inside?', { count: mysteryCount }), eggIndex: null, canIncubate: openSlots > 0 }) : '',
        ...s.eggs.map((egg, i) => waitingEggCard({ art: eggArt(eggImageFor(egg)), title: PG.t('Day Care Egg'),
          note: PG.t('Hatches in {time}', { time: formatDuration(Eggs.hatchDurationMs(egg)) }), eggIndex: i, canIncubate: openSlots > 0 })),
      ].join('');
      const spares = Object.keys(INCUBATOR_TYPES).filter((type) => INCUBATOR_TYPES[type].item && s.items[INCUBATOR_TYPES[type].item])
        .map((type) => spareIncubatorCard(type, s.items[INCUBATOR_TYPES[type].item])).join('');
      const choosing = selectedEgg ? `<p class="egg-choose">${PG.t('Choose an incubator for this Egg.')} <button class="btn sm" data-act="cancel-select">${PG.t('Cancel')}</button></p>` : '';
      const box = this.modal(tradeView(tradeHead(PG.t('Eggs')), `
        ${sectionHead(PG.t('Incubators'), s.incubators.length)}
        ${choosing}
        <div class="egg-incubators">${s.incubators.map((slot, i) => incubatorCard(slot, i, now)).join('')}</div>
        ${spares ? `${sectionHead(PG.t('New incubators'))}<div class="trade-grid egg-grid">${spares}</div>` : ''}
        ${sectionHead(PG.t('Eggs to incubate'), mysteryCount + s.eggs.length)}
        ${waiting ? `<div class="trade-grid egg-grid">${waiting}</div>` : `<p class="muted">${PG.t('No Eggs yet. Buy a Mystery Egg at the Poké Mart, win Gym and League battles, or leave two Pokémon at the Day Care in any Poké Center.')}</p>`}
        ${waiting && !openSlots ? `<p class="muted small">${PG.t('Every incubator is busy. Set up a new one, or buy one at the Poké Mart.')}</p>` : ''}
        <p class="muted small">${PG.t('Eggs hatch in real time, even while the game is closed. Hatched Pokémon start at Lv 1 with at least 3 perfect IVs.')}</p>`), { cls: EGG_MODAL });
      // thời gian còn lại chạy theo từng giây; quả nào vừa ấp xong thì vẽ lại để hiện nút Nở
      eggTimer = setInterval(() => {
        if (!box.isConnected) { clearInterval(eggTimer); return; }
        const tick = Date.now();
        for (const card of box.querySelectorAll('[data-hatch-at]')) {
          const startedAt = +card.dataset.startedAt, hatchAt = +card.dataset.hatchAt;
          if (hatchAt <= tick && !card.classList.contains('ready')) { this.openEggs(game, back); return; }
          if (card.classList.contains('ready')) continue;
          card.querySelector('[data-egg-time]').textContent = PG.t('Hatches in {time}', { time: formatDuration(hatchAt - tick) });
          card.querySelector('[data-egg-bar]').style.width = `${Math.round((100 * (tick - startedAt)) / (hatchAt - startedAt))}%`;
        }
      }, SECOND_MS);
      box.onclick = async (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled) return;
        PG.Audio.sfx('click');
        const tick = Date.now();
        switch (button.dataset.act) {
          case 'back':
            clearInterval(eggTimer);
            selectedEgg = null;
            this.closeModal();
            if (back) back();
            return;
          case 'incubate': {
            // chỉ còn một lồng trống thì đặt luôn, nhiều lồng thì để người chơi chọn (trứng lâu nở nên vào Super Incubator)
            const eggIndex = button.dataset.egg === '' ? null : +button.dataset.egg;
            const openIndexes = s.incubators.map((slot, i) => i).filter((i) => Eggs.isSlotOpen(s.incubators[i], tick));
            if (openIndexes.length === 1) {
              Eggs.incubate(s, eggIndex, openIndexes[0], tick);
              selectedEgg = null;
              game.save();
            } else {
              selectedEgg = { eggIndex };
            }
            break;
          }
          case 'place':
            if (selectedEgg) Eggs.incubate(s, selectedEgg.eggIndex, +button.dataset.slot, tick);
            selectedEgg = null;
            game.save();
            break;
          case 'cancel-select':
            selectedEgg = null;
            break;
          case 'setup':
            Eggs.setUpIncubator(s, button.dataset.type, tick);
            game.save();
            break;
          case 'hatch':
            clearInterval(eggTimer);
            await this.hatchEgg(game, +button.dataset.i);
            break;
        }
        this.openEggs(game, back);
      };
    },

    // Nở trứng ở lồng thứ index: Pokémon vào đội (hoặc Box) và được lưu ngay, rồi mới diễn cảnh trứng rung và nở.
    // Trả về promise xong khi người chơi bấm Tiếp tục.
    hatchEgg(game, index) {
      const egg = game.state.incubators[index].egg;
      const mon = PG.Eggs.hatch(game.state, index, Date.now());
      const isInParty = game.receivePokemon(mon);
      game.save();
      return new Promise((resolve) => {
        const box = this.modal(tradeView(tradeHead(PG.t('Egg'), { closeAct: 'hatch-ok', closeLabel: PG.t('Continue') }),
          `<section class="egg-hatch" style="--c:${TYPES[mon.types[0]].color}">${eggArt(eggImageFor(egg), 'egg-wobble')}<p>${PG.t('Oh? The Egg is moving!')}</p></section>`,
          `<button class="btn primary" data-act="hatch-ok" data-enter disabled>${PG.t('Continue')}</button>`), { cls: HATCH_MODAL });
        const continueButton = box.querySelector('.trade-foot [data-act="hatch-ok"]');
        const scene = box.querySelector('.egg-hatch');
        let isRevealed = false;
        for (const at of HATCH_SHAKES_MS) setTimeout(() => PG.Audio.sfx('shake'), at);
        setTimeout(() => {
          isRevealed = true;
          scene.classList.add('revealed');
          scene.innerHTML = hatchMarkup(mon, isInParty);
          continueButton.disabled = false;
          PG.Audio.sfx(mon.shiny ? 'shiny' : 'caught');
        }, HATCH_REVEAL_MS);
        box.onclick = (ev) => {
          if (!isRevealed || !ev.target.closest('[data-act="hatch-ok"]')) return;
          this.closeModal();
          this.updateWorldHud(game);
          resolve();
        };
      });
    },

    // ---------- nhà trẻ (quầy trong Trung tâm Pokémon) ----------
    openDaycare(game) {
      const s = game.state, daycare = s.daycare, Eggs = PG.Eggs, now = Date.now();
      clearInterval(daycareTimer);
      const slots = [];
      for (let i = 0; i < DAYCARE_CAPACITY; i++) {
        const mon = daycare.parents[i];
        slots.push(mon ? parentChip(mon, i, daycare.levelsAtDeposit[i]) : `<button class="trade-chip wanted egg-card" data-act="leave"><span class="egg-plus">+</span>
          <span class="trade-info"><b>${PG.t('Leave a Pokémon')}</b><small>${PG.t('From your party or Box')}</small></span></button>`);
      }
      const isEggReady = Eggs.isDaycareEggReady(daycare, now);
      const isEggComing = daycare.eggAt !== null && !isEggReady;
      // mua Oval Charm khi đang đếm giờ thì quả trứng này vẫn theo giờ cũ: thanh tiến độ không xuống dưới 0
      const eggDelay = Eggs.daycareEggDelay(game.state);
      const eggProgress = () => `${Math.max(0, Math.round(100 * (1 - (daycare.eggAt - Date.now()) / eggDelay)))}%`;
      const box = this.modal(tradeView(tradeHead(PG.t('Day Care')), `
        <p data-daycare-status>${daycareStatus(game, now)}</p>
        ${isEggComing ? `<div class="bar egg-bar"><div data-egg-bar style="width:${eggProgress()}"></div></div>` : ''}
        ${sectionHead(PG.t('Staying here'), `${daycare.parents.length}/${DAYCARE_CAPACITY}`)}
        <div class="trade-grid egg-grid">${slots.join('')}</div>
        <p class="muted small">${PG.t('Pokémon left here grow with every step you take, and learn new moves as they level up.')}</p>
        ${s.eggs.length ? `<p class="muted small">${PG.t('You have {count} Day Care Eggs waiting. Incubate them from Eggs in the Menu.', { count: s.eggs.length })}</p>` : ''}`,
      isEggReady ? `<button class="btn primary" data-act="collect">${PG.t('Take the Egg')}</button>` : ''), { cls: EGG_MODAL });
      // thời gian tới quả trứng chạy theo từng giây; trứng vừa có thì vẽ lại để hiện nút Nhận trứng
      if (isEggComing) daycareTimer = setInterval(() => {
        if (!box.isConnected) { clearInterval(daycareTimer); return; }
        if (Eggs.isDaycareEggReady(daycare, Date.now())) { this.openDaycare(game); return; }
        box.querySelector('[data-daycare-status]').textContent = daycareStatus(game, Date.now());
        box.querySelector('[data-egg-bar]').style.width = eggProgress();
      }, SECOND_MS);
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button) return;
        PG.Audio.sfx('click');
        switch (button.dataset.act) {
          case 'back': this.closeModal(); return;
          case 'leave': this.chooseDaycarePokemon(game); return;
          case 'take': {
            const mon = Eggs.withdrawFromDaycare(daycare, +button.dataset.i);
            const isInParty = game.receivePokemon(mon);
            this.toast(isInParty ? PG.t('{name} joined your party!', { name: escapeHtml(mon.name) }) : PG.t('{name} was sent to the Box.', { name: escapeHtml(mon.name) }));
            break;
          }
          case 'collect':
            if (Eggs.collectDaycareEgg(s, Date.now())) this.toast(PG.t('You received an Egg from the Day Care!'));
            break;
        }
        game.save();
        this.openDaycare(game);
      };
    },

    // Chọn một con trong đội hoặc Box để gửi. Đội phải còn ít nhất một con, như ở PC.
    chooseDaycarePokemon(game) {
      const s = game.state;
      const candidates = [...(s.party.length > 1 ? s.party : []), ...s.box];
      if (!candidates.length) { this.toast(PG.t('You need at least one Pokémon with you.')); this.openDaycare(game); return; }
      this.pickTeam({
        head: `<h2>${PG.t('Leave a Pokémon')}</h2><p class="muted">${PG.t('Pick a Pokémon to leave at the Day Care.')}</p>`,
        list: candidates.map((mon) => ({ id: mon.species, mon, name: mon.name, level: mon.level })),
        min: 1, max: 1, confirm: PG.t('Leave it here'), cancel: PG.t('Back'),
        onCancel: () => this.openDaycare(game),
        onDone: ([{ mon }]) => {
          const list = s.party.includes(mon) ? s.party : s.box;
          list.splice(list.indexOf(mon), 1);
          PG.Eggs.depositInDaycare(s.daycare, mon, Date.now(), PG.Eggs.daycareEggDelay(s));
          game.save();
          this.openDaycare(game);
        },
      });
    },
  });
})();
