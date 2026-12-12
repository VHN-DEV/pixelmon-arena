// Màn Ghi công (mở từ thẻ Tuỳ chọn của Menu): lời ghi về thương hiệu Pokémon, nguồn của hình ảnh, dữ liệu và phông chữ (PG.CREDITS,
// data/base/credits.js) rồi tên các hoạ sĩ sprite PMD (PG.SPRITE_ARTISTS), như giấy phép CC BY-NC 4.0 của SpriteCollab yêu cầu.
// Khung chung với màn trao đổi (.trade-*), thẻ phẳng kiểu Trainer Card.
(function () {
  const UI = PG.UI;
  const CREDITS_MODAL = 'wide tcard-modal trade-modal credits-modal';

  Object.assign(UI, {
    openCredits(back) {
      const { escapeHtml, tradeHead, tradeView, sectionHead } = UI.markup;
      const card = ({ use, source, by, note, license, url }) => `<div class="credit-card">
        <small>${use}</small>
        <b>${escapeHtml(source)}</b>
        ${by ? `<span>${PG.t('by {name}', { name: escapeHtml(by) })}</span>` : ''}
        ${note ? `<span class="muted">${note}</span>` : ''}
        ${license || url ? `<div class="credit-meta">${license ? `<span class="pill">${license}</span>` : ''}${url ? `<span class="credit-url">${url}</span>` : ''}</div>` : ''}
      </div>`;
      const box = this.modal(tradeView(tradeHead(PG.t('Credits'), { closeAct: 'close' }), `
        <p class="muted small">${PG.t('Pokémon and Pokémon names are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. Pixelmon is a fan game, not made by or connected with them.')}</p>
        ${sectionHead(PG.t('Pictures, data and fonts'), PG.CREDITS.length)}
        <div class="credit-grid">${PG.CREDITS.map(card).join('')}</div>
        ${sectionHead(PG.t('Map sprite artists'), PG.SPRITE_ARTISTS.length)}
        <p class="credit-artists">${PG.SPRITE_ARTISTS.map(escapeHtml).join(' · ')}</p>
        <p class="muted small">${PG.t('…and everyone else who contributed to the PMD Sprite Repository.')}</p>`), { cls: CREDITS_MODAL });
      box.onclick = (ev) => {
        if (!ev.target.closest('[data-act="close"]')) return;
        this.closeModal();
        if (back) back();
      };
    },
  });
})();
