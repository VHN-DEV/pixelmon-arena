// Pokédex kiểu Trainer Card: mỗi số Pokédex một thẻ, dạng cùng số gộp vào loài (features/pokedex/dex-rules.js). Lọc theo tình trạng
// và vùng (thế hệ), tìm theo tên, số hoặc hệ, mỗi trang DEX_PAGE_SIZE thẻ để màn hình không phải dựng cả nghìn ảnh một lúc.
// Chạm thẻ loài đã thấy mở trang của loài: hình, hệ, vùng, chiều cao, dòng tiến hoá, các dạng cùng số (vùng miền, đổi dạng, cỡ...),
// dạng Mega và ngoại hình (chữ Unown, hoạ tiết Vivillon...). Loài chưa thấy giữ bóng đen, không bấm được.
// Khung chung với màn trao đổi (.trade-*), trang loài dùng lại thẻ và bảng của trang chi tiết Pokémon (.pd-*).
import { GENERATION_REGIONS, countDex, filterDex, findEntryStatus, findFormStatus, groupDexEntries, pageOf } from '../features/pokedex/dex-rules.js';

(function () {
  const UI = PG.UI;
  const { SPECIES, TYPES } = PG;
  const DEX_MODAL = 'wide tcard-modal trade-modal dex-modal';
  const padDex = dex => String(dex).padStart(3, '0');
  // bảng loài không đổi khi đang chơi nên chỉ gộp theo số Pokédex một lần (khoá dạng Mega không đếm được, không vào đây)
  let entries;
  const dexEntries = () => entries ||= groupDexEntries(SPECIES);

  // ảnh của một ngoại hình (look-rules.js) theo đúng khoá, kể cả mùa của Deerling không phải mùa hiện tại:
  // ảnh chân dung ngoại hình nằm cạnh ảnh của loài, thêm hậu tố -<khoá> (tools/import-pokemon-portraits.mjs)
  const lookPortraitUrl = (id, look) => look ? PG.portraitUrl(id).replace(/\.png$/, `-${look}.png`) : PG.portraitUrl(id);

  Object.assign(UI, {
    openDex(game, back) {
      const { escapeHtml, portraitImg, itemIcon, typeDot, SHINY_STAR, tradeHead, tradeView, sectionHead } = UI.markup;
      const s = game.state, seen = new Set(s.seen), caught = new Set(s.caught);
      const view = this.dexView ||= { status: 'all', gen: 0, legendary: false, query: '', page: 1 };
      const all = dexEntries(), stats = countDex(all, SPECIES, seen, caught);
      const typeNames = Object.fromEntries(Object.entries(TYPES).map(([id, type]) => [id, type.name]));
      // loài có con shiny trong đội hay PC; loài -> đá Mega của dạng Mega có con hoá được (cầm đúng đá, hay thân thiết tối đa)
      const owned = [...s.party, ...s.box];
      const shinyOwned = new Set(owned.filter(m => m.shiny).map(m => m.baseSpecies));
      const megaStone = new Map(owned.filter(m => m.megaForm()).map(m => [m.baseSpecies, SPECIES[m.megaForm()].stone]));
      const statusTabs = [['all', PG.t('All')], ['caught', PG.t('Caught')], ['seen', PG.t('Seen')], ['missing', PG.t('Missing')]];
      const regionTabs = [[0, PG.t('All regions')], ...GENERATION_REGIONS.map((name, i) => [i + 1, name])];
      const caughtPercent = stats.caught / stats.total * 100, seenPercent = (stats.seen - stats.caught) / stats.total * 100;

      const card = (entry) => {
        const sp = SPECIES[entry.id], status = findEntryStatus(entry, seen, caught), known = status !== 'unknown';
        const shiny = entry.forms.some(id => shinyOwned.has(id)), stone = entry.forms.map(id => megaStone.get(id)).find(Boolean);
        const colors = known ? ` style="--c1:${TYPES[sp.types[0]].color}; --c2:${TYPES[sp.types[1] || sp.types[0]].color}"` : '';
        return `<button class="dex-card ${status} ${sp.legendary ? 'legend' : ''}" data-act="entry" data-dex="${entry.dex}"${colors} ${known ? '' : 'disabled'}
          aria-label="#${padDex(entry.dex)} ${known ? sp.name : '???'}">
          <small>#${padDex(entry.dex)}${sp.legendary ? ' ★' : ''}</small>
          ${portraitImg(entry.id, null, 'loading="lazy"')}
          <b>${known ? sp.name : '???'}</b>
          ${shiny || stone ? `<span class="dex-corner">${stone ? `<span title="${PG.ITEMS[stone].name}">${itemIcon(stone)}</span>` : ''}${shiny ? `<span class="dex-shiny" title="Shiny">${SHINY_STAR}</span>` : ''}</span>` : ''}
          ${known ? `<span class="dex-types" title="${sp.types.map(t => TYPES[t].name).join(' / ')}">${sp.types.map(typeDot).join('')}</span>` : ''}
        </button>`;
      };

      const box = this.modal(tradeView(tradeHead('Pokédex', { closeAct: 'close' }), `
        <div class="dex-layout">
          <div class="dex-controls">
            <div class="dex-summary">
              <div class="dex-stats">
                <div class="dex-stat big"><small>${PG.t('Caught')}</small><b>${stats.caught}<span>/${stats.total}</span></b></div>
                <div class="dex-stat"><small>${PG.t('Seen')}</small><b>${stats.seen}</b></div>
                <div class="dex-stat gold"><small>${PG.t('Legendary')}</small><b>${stats.legendCaught}<span>/${stats.legendTotal}</span></b></div>
              </div>
              <div class="dex-progress"><i style="width:${caughtPercent}%"></i><i class="seen" style="width:${seenPercent}%"></i>
                <span>${PG.t('{percent}% complete', { percent: Math.round(caughtPercent) })}</span></div>
            </div>
            <div class="dex-filters">
              <div class="dex-search-row">
                <input class="name-input dex-search" type="search" value="${escapeHtml(view.query)}" placeholder="${PG.t('Name, number or type')}"
                  aria-label="${PG.t('Search the Pokédex')}" autocomplete="off" spellcheck="false" enterkeyhint="search">
                <button class="dex-legend" data-act="legendary" title="${PG.t('Legendary')}" aria-label="${PG.t('Legendary')}">★</button>
              </div>
              <div class="tcard-toggle dex-status" role="group" aria-label="${PG.t('Show')}">${statusTabs.map(([key, label]) =>
                `<button data-act="status" data-status="${key}">${label}</button>`).join('')}</div>
              <div class="dex-chips" role="group" aria-label="${PG.t('Region')}">${regionTabs.map(([gen, label]) =>
                `<button data-act="gen" data-gen="${gen}">${label}</button>`).join('')}</div>
            </div>
          </div>
          <div class="dex-results"></div>
        </div>`, '<div class="dex-pager"></div>'), { cls: DEX_MODAL });
      const results = box.querySelector('.dex-results'), body = box.querySelector('.trade-body'), filters = box.querySelector('.dex-filters');
      const foot = box.querySelector('.trade-foot'), search = box.querySelector('.dex-search');
      let shown = [];

      // chỉ dựng lại phần thẻ và nút trang khi đổi bộ lọc, để ô tìm không mất chữ đang gõ. Màn rộng: lưới thẻ (.dex-scroll) cuộn
      // riêng dưới tiêu đề mục. Màn dọc: cả thân màn cuộn, thanh lọc dính ở đầu; danh sách mới (đổi trang, đổi lọc) bắt đầu ngay
      // dưới thanh lọc thay vì giữ chỗ cuộn sâu của danh sách cũ
      const render = () => {
        shown = filterDex(all, SPECIES, view, seen, caught, typeNames);
        const { items, page, pages } = pageOf(shown, view.page);
        view.page = page;
        const title = view.query.trim() ? PG.t('Results') : view.gen ? GENERATION_REGIONS[view.gen - 1] : PG.t('All Pokémon');
        results.innerHTML = `${sectionHead(title, shown.length)}
          <div class="dex-scroll"><div class="dex-grid">${items.map(card).join('') || `<p class="muted">${PG.t('Nothing here yet.')}</p>`}</div></div>`;
        foot.hidden = pages === 1;
        foot.firstElementChild.innerHTML = `
          <button class="btn" data-act="page" data-page="${page - 1}" ${page > 1 ? '' : 'disabled'} aria-label="${PG.t('Previous')}">‹</button>
          <span>${PG.t('Page {page} / {pages}', { page, pages })}</span>
          <button class="btn" data-act="page" data-page="${page + 1}" ${page < pages ? '' : 'disabled'} aria-label="${PG.t('Next')}">›</button>`;
        box.querySelectorAll('[data-act="status"]').forEach(b => b.classList.toggle('on', b.dataset.status === view.status));
        box.querySelectorAll('[data-act="gen"]').forEach(b => b.classList.toggle('on', Number(b.dataset.gen) === view.gen));
        const legend = box.querySelector('[data-act="legendary"]');
        legend.classList.toggle('on', view.legendary);
        legend.setAttribute('aria-pressed', view.legendary);
        // chỗ thanh lọc vừa dính đầu màn (đo theo danh sách vì vị trí của phần tử dính thay đổi khi cuộn)
        body.scrollTop = Math.min(body.scrollTop, results.offsetTop - filters.offsetHeight);
      };
      render();
      const gridScroll = () => results.querySelector('.dex-scroll');
      if (this.dexScroll) { body.scrollTop = this.dexScroll.body; gridScroll().scrollTop = this.dexScroll.grid; this.dexScroll = null; }
      // hàng vùng cuộn ngang: đưa vùng đang chọn (nhớ từ lần trước) vào giữa hàng
      const chip = box.querySelector('[data-act="gen"].on'), chips = chip.parentElement;
      chips.scrollLeft = chip.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2;

      search.oninput = () => { view.query = search.value; view.page = 1; render(); };
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b || b.disabled) return;
        switch (b.dataset.act) {
          case 'close': this.closeModal(); if (back) back(); return;
          case 'status': view.status = b.dataset.status; view.page = 1; break;
          case 'gen': view.gen = Number(b.dataset.gen); view.page = 1; break;
          case 'legendary': view.legendary = !view.legendary; view.page = 1; break;
          case 'page':
            view.page = Number(b.dataset.page);
            render();
            return;
          case 'entry': {
            // trang loài lướt qua được các loài đã thấy trong đúng danh sách đang lọc; quay lại thì về chỗ đang xem
            const known = shown.filter(entry => findEntryStatus(entry, seen, caught) !== 'unknown');
            this.dexScroll = { body: body.scrollTop, grid: gridScroll().scrollTop };
            this.openDexEntry(game, known, known.findIndex(entry => entry.dex === Number(b.dataset.dex)), () => this.openDex(game, back));
            return;
          }
        }
        render();
      };
    },

    // Trang một loài trong Pokédex. list: các loài đã thấy của danh sách đang lọc, index: loài đang xem (nút hai bên hình để lướt)
    openDexEntry(game, list, index, back) {
      const { portraitImg, animatedPortraitImg, itemIcon, typeBadge, uiIcon, evolutionLine } = UI.markup;
      const s = game.state, seen = new Set(s.seen), caught = new Set(s.caught);
      const entry = list[index], sp = SPECIES[entry.id], status = findEntryStatus(entry, seen, caught);
      const isCaught = status === 'caught';
      const formKnown = id => findFormStatus(id, seen, caught) !== 'unknown';
      const height = PG.SPECIES_HEIGHT_M[entry.id];
      const statusLabel = { caught: PG.t('Caught'), seen: PG.t('Seen') };
      // ô một dạng: dạng chưa gặp thì bóng đen và ???; Mega và ngoại hình (không ghi riêng vào Pokédex) hiện khi đã bắt được loài
      const formTile = (img, name, known, note) => `<div class="pd-evo-stage ${known ? '' : 'unknown'}" ${known ? `title="${name}"` : ''}>
        ${img}<b>${known ? name : '???'}</b><small>${known ? note : ''}</small></div>`;
      const forms = entry.forms.map(id => formTile(portraitImg(id), SPECIES[id].name, formKnown(id), statusLabel[findFormStatus(id, seen, caught)] || ''));
      const megas = Object.entries(PG.MEGA_FORMS).filter(([, mega]) => entry.forms.includes(mega.megaFrom))
        .map(([id, mega]) => formTile(portraitImg(id), mega.name, isCaught, PG.ITEMS[mega.stone]?.name || ''));
      const looks = entry.forms.filter(id => PG.SPECIES_LOOKS[id]).flatMap(id => {
        const table = PG.SPECIES_LOOKS[id];
        return [[null, table.base], ...Object.entries(table.looks)].map(([look, name]) =>
          formTile(`<img src="${lookPortraitUrl(id, look)}" alt="" loading="lazy">`, name, isCaught, entry.forms.length > 1 ? SPECIES[id].name : ''));
      });
      const panel = (title, tiles, cls = '') => tiles.length ? `<section class="pd-panel"><h3>${title}<span class="pd-count">${tiles.length}</span></h3>
        <div class="dex-forms ${cls}">${tiles.join('')}</div></section>` : '';
      const nav = (step, label) => list.length > 1
        ? `<button class="pd-nav ${step > 0 ? 'next' : ''}" data-act="nav" data-step="${step}" title="${label}" aria-label="${label}"></button>` : '';
      const facts = [
        ['Pokédex', `#${padDex(entry.dex)}`],
        [PG.t('Region'), GENERATION_REGIONS[sp.gen - 1]],
        ...(height ? [[PG.t('Height'), `${height.toLocaleString(PG.lang)} m`]] : []),
      ];
      const rarity = sp.mythical ? PG.t('Mythical') : sp.legendary ? PG.t('Legendary') : '';

      const box = this.modal(`
        <div class="modal-head"><h2>Pokédex</h2>
          <button class="tcard-close" data-act="back" aria-label="${PG.t('Back')}" title="${PG.t('Back')}">${uiIcon('close')}</button></div>
        <div class="pd">
         <div class="pd-pane" data-pane="info">
          <section class="pd-card" style="--c1:${TYPES[sp.types[0]].color}; --c2:${TYPES[sp.types[1] || sp.types[0]].color}">
            ${isCaught ? `<span class="dex-caught" title="${PG.t('Caught')}" aria-label="${PG.t('Caught')}">${itemIcon('poke_ball')}</span>` : ''}
            <h2 class="pd-name">${sp.name}</h2>
            <div class="pd-types">${sp.types.map(typeBadge).join('')}${rarity ? `<span class="dex-rarity">★ ${rarity}</span>` : ''}</div>
            <div class="pd-art">${nav(-1, PG.t('Previous'))}${isCaught ? animatedPortraitImg(entry.id) : portraitImg(entry.id)}${nav(1, PG.t('Next'))}</div>
            ${isCaught ? '' : `<p class="pd-tag">${PG.t('Seen. Catch one to learn its Mega Evolutions and looks.')}</p>`}
            <div class="dex-facts">${facts.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>
          </section>
          <div class="pd-col">
            <section class="pd-panel"><h3>${PG.t('Evolution')}</h3><div class="pd-evo-line">${evolutionLine(entry.id, id => id === entry.id || seen.has(id) || caught.has(id))}</div></section>
            ${entry.forms.length > 1 ? panel(PG.t('Forms'), forms, 'named') : ''}
            ${panel(PG.t('Mega Evolution'), megas, 'named')}
            ${panel(PG.t('Looks'), looks)}
          </div>
         </div>
        </div>`, { cls: 'detail tcard-modal dex-entry' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'back') { this.closeModal(); back(); }
        if (b.dataset.act === 'nav') this.openDexEntry(game, list, (index + Number(b.dataset.step) + list.length) % list.length, back);
      };
    },
  });
})();
