// Thợ tỉa lông Furfrou ở quầy Trung tâm Pokémon (như tiệm tỉa lông ở Lumiose trong X/Y): chọn Furfrou trong đội và một kiểu tỉa,
// trả tiền; lông mọc lại thành dáng tự nhiên sau vài ngày (features/pokemon/look-rules.js). Dùng chung khung màn trao đổi (.trade-*)
// như quầy nhà trẻ, lưới kiểu tỉa như bảng đổi dạng (.form-picks).
import { TRIM_DAYS } from '../features/pokemon/look-rules.js';
import { createNpcPortrait } from '../features/world/npc-sprites.js';

(function () {
  const UI = PG.UI;
  const { TYPES } = PG;
  const { escapeHtml, portraitImg, nameMarks, tradeHead, tradeView, sectionHead } = UI.markup;
  // giá một lần tỉa, ngang vài chai thuốc hồi máu
  const TRIM_PRICE = 1000;
  const GROOMER_NPC = 'lady';
  const GROOMER_MODAL = 'tcard-modal trade-modal rank-popup';

  Object.assign(UI, {
    // index: Furfrou đang chọn trong số Furfrou của đội (đội có nhiều con thì chọn ở hàng trên)
    openGroomer(game, index = 0) {
      const s = game.state, groomer = PG.t('Furfrou Groomer');
      const furfrou = s.party.filter(mon => mon.canBeTrimmed);
      if (!furfrou.length) {
        PG.Dialogue.say([PG.t("Hello! I trim Furfrou's fur into all kinds of fancy styles. Bring a Furfrou in your party and I'll make it look fabulous!")],
          groomer, createNpcPortrait(GROOMER_NPC));
        return;
      }
      const mon = furfrou[index] || furfrou[0], trims = PG.SPECIES_LOOKS[mon.species].looks;
      const canPay = s.money >= TRIM_PRICE;
      // ảnh xem trước: chính con này (shiny vẫn shiny) với kiểu tỉa đó
      const preview = (look) => ({ shiny: mon.shiny, gender: mon.gender, look, lookUntil: Infinity });
      const monChip = (other, i) => `<button class="trade-chip ${other === mon ? 'on' : ''}" data-act="pick" data-i="${i}">${portraitImg(other.species, other)}
        <span class="trade-info"><b>${escapeHtml(other.name)}${nameMarks(other)}</b><small>${other.lookName()}</small></span></button>`;
      const trimChip = ([look, name]) => `<button class="trade-chip" data-act="trim" data-look="${look}" style="--c:${TYPES[mon.types[0]].color}" ${canPay ? '' : 'disabled'}>
        ${portraitImg(mon.species, preview(look))}<span class="trade-info"><b>${name}</b><small>₽${TRIM_PRICE.toLocaleString()}</small></span></button>`;
      const box = this.modal(tradeView(tradeHead(PG.t('Furfrou grooming')), `
        <p>${PG.t('Pick a trim for {name}. The fur grows back into its natural style after {days} days.', { name: escapeHtml(mon.name), days: TRIM_DAYS })}</p>
        ${furfrou.length > 1 ? `${sectionHead(PG.t('Your Furfrou'))}<div class="trade-grid form-picks">${furfrou.map(monChip).join('')}</div>` : ''}
        ${sectionHead(PG.t('Trims'), `₽${s.money.toLocaleString()}`)}
        ${canPay ? '' : `<p class="muted small">${PG.t('A trim costs ₽{price}.', { price: TRIM_PRICE.toLocaleString() })}</p>`}
        <div class="trade-grid form-picks">${Object.entries(trims).map(trimChip).join('')}</div>`), { cls: GROOMER_MODAL });
      box.onclick = (ev) => {
        const button = ev.target.closest('[data-act]');
        if (!button || button.disabled) return;
        PG.Audio.sfx('click');
        if (button.dataset.act === 'pick') { this.openGroomer(game, +button.dataset.i); return; }
        this.closeModal();
        if (button.dataset.act !== 'trim') return;
        s.money -= TRIM_PRICE;
        mon.trim(button.dataset.look, Date.now());
        game.save();
        PG.Dialogue.say([PG.t('All done! {name} looks fabulous with its {trim} Trim.', { name: mon.name, trim: trims[button.dataset.look] })],
          groomer, createNpcPortrait(GROOMER_NPC));
      };
    },
  });
})();
