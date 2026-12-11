// DOM overlays: HUDs, menus, prompts, toasts.
(function () {
  const { MOVES, SPECIES, TYPES, CONFIG, ITEMS } = PG;
  const regionBadges = (s) => PG.gyms().filter(g => s.badges.includes(g.id)).length;
  const $ = (sel) => document.querySelector(sel);
  const ITEM_ICON_BASE = `${import.meta.env.BASE_URL}assets/items/`;
  const BALL_HOLD_MS = 450;   // giữ nút bóng lâu hơn chừng này là đổi loại bóng, ngắn hơn là ném

  // Icon vật phẩm (ảnh 30×30 từ tools/import-item-icons.mjs); size: 'inline' trong dòng chữ, 'large' ở cửa hàng
  // card trang chi tiết dùng bản động <id>.gif của cùng ảnh chân dung (tools/import-pokemon-portraits.mjs); lỗi thì về ảnh tĩnh
  function animatedPortraitImg(speciesId, mon) {
    const still = PG.portraitUrl(speciesId, mon);
    return `<img class="animated" src="${still.replace(/\.png$/, '.gif')}" alt="" onerror="this.onerror=null; this.src='${still}'">`;
  }
  const ICON_BASE = `${import.meta.env.BASE_URL}assets/icons/`;
  // ký hiệu hệ màu trắng (tools/import-ui-icons.mjs), luôn đặt trên nền màu hệ
  function typeIcon(type) {
    return `<img class="type-ico" src="${ICON_BASE}types/${type}.png" alt="">`;
  }
  // ký hiệu hệ trong chấm tròn màu hệ, dùng làm icon nơi chốn
  function typeDot(type) {
    return `<span class="type-dot" style="background:${TYPES[type].color}">${typeIcon(type)}</span>`;
  }
  // icon loại chiêu của game gốc: Physical / Special / Status
  function categoryIcon(m) {
    const category = moveCategory(m);
    return `<img class="cat-ico" src="${ICON_BASE}categories/${category.toLowerCase()}.png" alt="${category}" title="${category}">`;
  }
  function ribbonIcon() {
    return `<img class="ribbon-ico" src="${ICON_BASE}champion-ribbon.png" alt="">`;
  }
  // huy hiệu gym chính thức có ảnh (tools/import-ui-icons.mjs); huy hiệu game tự đặt dùng ký hiệu hệ của gym
  const BADGE_ART = new Set(['boulder', 'cascade', 'thunder', 'rainbow', 'soul', 'marsh', 'volcano', 'earth',
    'zephyr', 'hive', 'plain', 'fog', 'storm', 'mineral', 'glacier', 'rising']);
  function badgeIcon(gym) {
    const name = gym.badge.replace(/ Badge$/, '').toLowerCase();
    return BADGE_ART.has(name) ? `<img class="badge-ico" src="${ICON_BASE}badges/${name}.png" alt="">` : typeDot(gym.type);
  }
  // icon hệ thống từ Lucide (lucide-static 1.89.0, giấy phép ISC) vì Pokémon không có icon gốc cho các nút này
  const UI_ICONS = {
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
    home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
    trade: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
    swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
    download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  };
  // Ngôi sao 4 cánh cạnh cong: biểu tượng shiny như trong game gốc. Vẽ SVG để máy nào cũng hiện giống nhau, không phụ thuộc font của ký tự ✦
  const SHINY_STAR = '<svg class="star4" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M12 0C12.9 7.2 16.8 11.1 24 12C16.8 12.9 12.9 16.8 12 24C11.1 16.8 7.2 12.9 0 12C7.2 11.1 11.1 7.2 12 0Z"/><path fill="#fff" opacity=".6" d="M12 6C12.4 9.6 14.4 11.6 18 12C14.4 12.4 12.4 14.4 12 18C11.6 14.4 9.6 12.4 6 12C9.6 11.6 11.6 9.6 12 6Z"/></svg>';

  function uiIcon(name) {
    return `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICONS[name]}</svg>`;
  }
  // Chữ G 4 màu theo hướng dẫn thương hiệu của Google cho nút đăng nhập, giữ nguyên màu và tỉ lệ
  const GOOGLE_LOGO = `<svg class="google-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  function itemIcon(id, size = 'inline') {
    return `<img class="item-icon ${size}" src="${ITEM_ICON_BASE}${id}.png" alt="">`;
  }
  // Mặt trainer trong khung avatar (mặc định là khung đang đeo); khung vẽ bằng CSS theo class frame-<id>, cỡ đặt bằng --size
  function trainerAvatar(s, frame = PG.TrainerCard.equipped(s)) {
    return `<span class="avatar frame-${frame.id}" title="${frame.name} frame">${s.trainer ? `<img class="avatar-face" src="${PG.trainerUrl(s.trainer, true)}" alt="">` : ''}</span>`;
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // Tên người chơi tự nhập được chèn vào innerHTML: phải thoát ký tự HTML để không chèn được thẻ/script
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }
  const PLAYER_NAME_MAX_LENGTH = 12;

  // Thanh tiến trình của 3 bước tạo hồ sơ người chơi mới; current: 1 = tên, 2 = trainer, 3 = Pokémon
  function profileSteps(current) {
    return `<ol class="profile-steps">${['Name', 'Trainer', 'Partner'].map((label, i) =>
      `<li class="${i + 1 < current ? 'done' : i + 1 === current ? 'on' : ''}"><span>${i + 1 < current ? '✓' : i + 1}</span>${label}</li>`).join('')}</ol>`;
  }

  function typeBadge(t) {
    return `<span class="type" style="background:${TYPES[t].color}">${typeIcon(t)}${t}</span>`;
  }

  const KIND_LABEL = {
    melee: '✊ Melee', dash: '➶ Dash', projectile: '➹ Ranged', area: '◎ Area', strike: '⊙ Strike',
    buff: '▲ Buff', debuff: '▼ Debuff', heal: '✚ Heal', none: '· None',
  };

  // loại chiêu như bản gốc: chiêu không gây sát thương là Status
  function moveCategory(m) { return !m.power ? 'Status' : m.special ? 'Special' : 'Physical'; }

  function moveLine(id) {
    const m = MOVES[id];
    const power = m.power ? `${m.power} pow` : m.kind;
    return `<span class="move-chip" style="border-color:${TYPES[m.type].color}">
      <b>${m.name}</b><small>${m.type} · ${categoryIcon(m)} ${power} · ${KIND_LABEL[m.kind] || m.kind}${m.recharge ? ` · ⏳ ${m.recharge}× cooldown` : ''}</small></span>`;
  }

  // Effectiveness of a damaging move against the current opponent, as a small badge.
  function effBadge(m, foe) {
    if (!m.power) return '';
    const e = PG.effectiveness(m.type, foe.types);
    if (e === 1) return '';
    const label = e === 0 ? '0×' : e >= 4 ? '4×' : e > 1 ? '2×' : e <= 0.25 ? '¼×' : '½×';
    return `<span class="mv-eff ${e > 1 ? 'good' : e === 0 ? 'none' : 'bad'}">${label}</span>`;
  }

  // ---------- trang chi tiết Pokémon ----------
  // Cả dòng tiến hoá chứa loài này, từ dạng đầu tới dạng cuối (mỗi loài chỉ tiến hoá thành một loài)
  function evolutionLine(speciesId) {
    const previous = id => Object.keys(SPECIES).find(other => SPECIES[other].evolves && SPECIES[other].evolves.into === id);
    let first = speciesId;
    while (previous(first)) first = previous(first);
    const line = [first];
    while (SPECIES[line[line.length - 1]].evolves) line.push(SPECIES[line[line.length - 1]].evolves.into);
    return line;
  }
  const STAT_NAMES = { hp: 'HP', atk: 'Attack', def: 'Defense', spAtk: 'Sp. Atk', spDef: 'Sp. Def', spd: 'Speed' };
  // tầm của chiêu theo cách nó chạy trong battle-engine.js, ghi bằng chữ vì khoảng cách px không có nghĩa với người chơi
  const MOVE_REACH = { melee: 'Close', dash: 'Charge', projectile: 'Long', strike: 'Long', area: 'Around', buff: 'Self', heal: 'Self', debuff: 'Foe', none: '—' };
  const MULTIPLIER_LABEL = { 4: '×4', 2: '×2', 0.5: '×½', 0.25: '×¼', 0: '×0' };

  // Mô tả chiêu ghép từ chính dữ liệu chiêu (game-data.js), để chiêu mới tự có mô tả
  function moveDetails(m) {
    const lines = [{
      melee: 'Hits right in front of the user, leaping in if the target is a little too far.',
      dash: 'Charges at the target and hits on contact.',
      projectile: m.homing ? 'Fires a shot that homes in on the target.' : "Fires at the target's position, so it can be dodged.",
      area: 'Bursts all around the user.',
      strike: `Marks the ground under the target and lands ${m.delay}s later, so it can be dodged.`,
      buff: `Raises the user's ${STAT_NAMES[m.stat]} by ${m.stages}.`,
      debuff: `Lowers the target's ${STAT_NAMES[m.stat]} by ${-m.stages}.`,
      heal: `Restores ${Math.round(m.amount * 100)}% of the user's max HP.`,
      none: 'Does nothing at all.',
    }[m.kind]];
    if (m.count > 1) lines.push(`Fires ${m.count} shots at once.`);
    if (m.drain) lines.push(`Heals the user by ${Math.round(m.drain * 100)}% of the damage dealt.`);
    if (m.recoil) lines.push(`The user takes ${Math.round(m.recoil * 100)}% of the damage dealt.`);
    if (m.status) lines.push(`${Math.round(m.status.chance * 100)}% chance to ${m.status.kind} the target.`);
    if (m.hazard) lines.push(`Leaves ${m.hazard.kind === 'poison' ? 'a poison pool' : 'a patch of fire'} on the ground for ${m.hazard.dur}s.`);
    if (m.kind === 'melee' || m.kind === 'dash') lines.push('Contact move: shorter cooldown, and it staggers the target.');
    if (m.recharge) lines.push(`Heavy move: cooldown ×${m.recharge}.`);
    return lines;
  }

  // Lục giác 6 chỉ số của chính con này như trang Pokédex của D:\Projects\pokemon (src/web/stats-chart.local.js):
  // theo chiều kim đồng hồ từ trên như màn tóm tắt trong game, mỗi chỉ số một màu riêng.
  const HEX_STATS = [['hp', 'HP'], ['atk', 'Atk'], ['def', 'Def'], ['spd', 'Spe'], ['spDef', 'SpD'], ['spAtk', 'SpA']];
  const STAT_COLORS = { hp: '#ef5350', atk: '#f5913e', def: '#f2c53d', spAtk: '#5b8def', spDef: '#43bf86', spd: '#ec6fad' };
  // chỉ số của một loài có chỉ số gốc 200 và IV tối đa ở cùng level thì chạm mép, nên hình không đổi cỡ theo level
  const HEX_FULL_BASE = 200;

  function statValue(mon, key) { return key === 'hp' ? mon.maxHp : mon[key]; }
  function statRatio(mon, key) {
    const ceiling = (key === 'hp' ? PG.calcHp : PG.calcStat)(HEX_FULL_BASE, mon.level, PG.MAX_IV);
    return Math.min(1, statValue(mon, key) / ceiling);
  }

  function statHexagon(mon, color) {
    const centerX = 90, centerY = 86, radius = 60, labelGap = 12;
    const point = (i, f) => {
      const angle = -Math.PI / 2 + i * Math.PI / 3;
      return [centerX + Math.cos(angle) * radius * f, centerY + Math.sin(angle) * radius * f].map(n => n.toFixed(1));
    };
    const polygon = ratioOf => HEX_STATS.map(([key], i) => point(i, ratioOf(key)).join(',')).join(' ');
    const ratio = key => statRatio(mon, key);
    const labels = HEX_STATS.map(([key, label], i) => {
      const [x, y] = point(i, 1 + labelGap / radius).map(Number);
      // đỉnh trên/dưới canh giữa, hai bên canh ra phía ngoài
      const anchor = i === 0 || i === 3 ? 'middle' : i < 3 ? 'start' : 'end';
      const top = i === 0 ? y - 10 : i === 3 ? y + 2 : y - 5;
      return `<text x="${x}" y="${top.toFixed(1)}" text-anchor="${anchor}"><tspan class="k" style="fill:${STAT_COLORS[key]}">${label}</tspan><tspan x="${x}" dy="11">${statValue(mon, key)}</tspan></text>`;
    }).join('');
    return `<svg class="pd-hex" viewBox="0 0 180 176" style="--c:${color}" role="img" aria-label="Stats: ${HEX_STATS.map(([key, label]) => `${label} ${statValue(mon, key)}`).join(', ')}">
      ${[0.25, 0.5, 0.75, 1].map(f => `<polygon class="ring" points="${polygon(() => f)}"/>`).join('')}
      ${HEX_STATS.map((_, i) => `<line x1="${centerX}" y1="${centerY}" x2="${point(i, 1)[0]}" y2="${point(i, 1)[1]}"/>`).join('')}
      <polygon class="shape" points="${polygon(ratio)}"/>
      ${HEX_STATS.map(([key], i) => `<circle cx="${point(i, ratio(key))[0]}" cy="${point(i, ratio(key))[1]}" r="3" style="fill:${STAT_COLORS[key]}"/>`).join('')}
      ${labels}
    </svg>`;
  }

  // Hệ số mỗi hệ tấn công gây lên Pokémon mang các hệ types, chia thành yếu / kháng / miễn nhiễm
  function typeRelations(types) {
    const relations = Object.keys(TYPES).map(t => [t, PG.effectiveness(t, types)]);
    const chips = list => list.length
      ? list.map(([t, e]) => `<span class="pd-rel-chip">${typeBadge(t)}<b>${MULTIPLIER_LABEL[e]}</b></span>`).join('')
      : '<span class="muted small">None</span>';
    // tương sinh: hệ bị ít nhất một hệ của chính con này đánh ×2 trở lên
    const strong = Object.keys(TYPES).map(t => [t, Math.max(...types.map(own => PG.effectiveness(own, [t])))]).filter(([, e]) => e > 1);
    return [
      ['weak', 'Weak to', relations.filter(([, e]) => e > 1).sort((a, b) => b[1] - a[1])],
      ['resist', 'Resists', relations.filter(([, e]) => e > 0 && e < 1).sort((a, b) => a[1] - b[1])],
      ['immune', 'Immune to', relations.filter(([, e]) => e === 0)],
      ['strong', 'Strong against', strong],
    ].map(([cls, title, list]) => `<div class="pd-rel-col ${cls}"><h4><i></i>${title}</h4><div class="pd-rel-list">${chips(list)}</div></div>`).join('');
  }

  const STATUS_NAMES = { poison: 'Poisoned', burn: 'Burned', freeze: 'Frozen' };
  // Nhãn trạng thái (trúng độc / bỏng / đóng băng) của một Pokémon
  function statusPill(mon) {
    return mon.status ? `<span class="chip status-${mon.status}">${STATUS_NAMES[mon.status]}</span>` : '';
  }

  // Ký hiệu cạnh tên: giới tính (loài không có giới tính thì thôi) và ngôi sao nếu là shiny
  function nameMarks(mon) {
    const gender = mon.gender ? `<span class="gender ${mon.gender}" title="${mon.gender === 'male' ? 'Male' : 'Female'}">${mon.gender === 'male' ? '♂' : '♀'}</span>` : '';
    return gender + (mon.shiny ? `<span class="shiny-mark" title="Shiny">${SHINY_STAR}</span>` : '');
  }

  // Stat stages and conditions on a fighter, as chips under its HP bar.
  function statusChips(f) {
    const out = [];
    for (const [k, label] of [['atk', 'ATK'], ['def', 'DEF'], ['spd', 'SPD']]) {
      const v = f.stages[k];
      if (v) out.push(`<span class="chip ${v > 0 ? 'up' : 'down'}">${label}${v > 0 ? '+' : ''}${v}</span>`);
    }
    if (f.mon.status) out.push(statusPill(f.mon));
    if (f.stagger > 0 && f.mon.status !== 'freeze') out.push('<span class="chip warn">Dizzy</span>');
    if (f.brawler) out.push('<span class="chip brawler" title="Mostly contact moves: 15% faster">Brawler</span>');
    return out.join('');
  }

  // Đội của một bên thành hàng Poké Ball: con đã gục xám đi (kể cả con vừa gục trên sân), con đang đấu có vòng vàng,
  // còn lại là chưa ra sân.
  function teamBalls(team, activeMon) {
    return team.map(mon => `<i class="team-ball ${mon.fainted ? 'fainted' : mon === activeMon ? 'active' : ''}"></i>`).join('');
  }

  // Pokédex completion numbers (also shown on the board inside Poké Centers).
  PG.dexStats = function (state) {
    const all = Object.entries(SPECIES);
    const legends = all.filter(([, sp]) => sp.legendary).map(([id]) => id);
    return {
      total: all.length, caught: state.caught.length, seen: state.seen.length,
      legendTotal: legends.length, legendCaught: legends.filter(id => state.caught.includes(id)).length,
    };
  };

  // Số lượng đang có: bóng nằm trong state.balls, món khác trong state.items
  function ownedCount(state, id) {
    return (ITEMS[id].ball ? state.balls[id] : state.items[id]) || 0;
  }

  // Món trong túi có dùng/đưa được cho Pokémon này không: món cầm khi tay còn trống (đá Mega chỉ cho đúng loài của nó), đá cho loài tiến hoá bằng nó, thuốc khi còn thiếu máu, Revive khi đã gục,
  // thuốc chữa khi đang dính đúng trạng thái, Rare Candy khi chưa cấp 100
  function canUseItemOn(id, mon) {
    const item = ITEMS[id];
    if (item.mega) return !mon.item && SPECIES[item.mega].megaFrom === mon.species;
    if (item.hold) return !mon.item;
    if (item.healHp) return !mon.fainted && mon.hp < mon.maxHp;
    if (item.reviveRatio) return mon.fainted;
    if (item.cures) return item.cures.includes(mon.status);
    if (item.evolution) return !!mon.data.evolves && mon.data.evolves.item === id;
    if (id === 'rare_candy') return mon.level < 100;
    return false;
  }

  function hpColor(p) { return p > 0.5 ? '#4cd964' : p > 0.2 ? '#ffcc00' : '#ff3b30'; }

  // Ảnh chân dung (sprite Gen 5) của loài, đúng ngoại hình của con mon nếu có; loài chưa có ảnh thì lùi về icon của bộ sprite động.
  function portraitImg(speciesId, mon, attrs = '') {
    return `<img src="${PG.portraitUrl(speciesId, mon)}" alt="" ${attrs} onerror="this.onerror=null; this.src='${PG.spriteUrl(speciesId, mon)}'">`;
  }

  function monCard(mon, extra = '') {
    const hp = mon.hp / mon.maxHp;
    return `<div class="mon-card ${mon.fainted ? 'fainted' : ''}">
      ${portraitImg(mon.species, mon)}
      <div class="mon-info">
        <div class="mon-title"><b>${mon.name}</b>${nameMarks(mon)} <span>Lv ${mon.level}</span> ${mon.types.map(typeBadge).join('')} ${statusPill(mon)}</div>
        <div class="bar"><div style="width:${hp * 100}%;background:${hpColor(hp)}"></div></div>
        <div class="mon-sub">HP ${mon.hp}/${mon.maxHp} · Atk ${mon.atk} · Def ${mon.def} · SpA ${mon.spAtk} · SpD ${mon.spDef} · Spe ${mon.spd}</div>
        <div class="bar xp"><div style="width:${mon.xpProgress() * 100}%"></div></div>
        <div class="mon-sub">XP ${mon.xp.toLocaleString()} · ${mon.xpToNext().toLocaleString()} to Lv ${mon.level + 1}</div>
        ${mon.item ? `<div class="mon-sub held">Holding <b>${itemIcon(mon.item)} ${ITEMS[mon.item].name}</b></div>` : ''}
        ${extra}
      </div>
    </div>`;
  }

  const UI = {
    modalOpen: false,
    xpQueue: [],

    toast(msg) {
      const box = $('#toasts');
      const t = el('div', 'toast', msg);
      box.appendChild(t);
      while (box.children.length > 4) box.removeChild(box.firstChild);
      setTimeout(() => t.classList.add('out'), 2200);
      setTimeout(() => t.remove(), 2700);
    },

    // ---------- modal plumbing ----------
    modal(html, opts = {}) {
      const root = $('#modal-root');
      root.innerHTML = '';
      const box = el('div', 'modal ' + (opts.cls || ''), html);
      root.appendChild(box);
      root.classList.add('open');
      this.modalOpen = true;
      PG.Input.clear();
      return box;
    },
    closeModal() {
      const root = $('#modal-root');
      root.classList.remove('open');
      root.innerHTML = '';
      this.modalOpen = false;
      PG.Input.clear();
    },

    // ---------- trainer ----------
    chooseTrainer(onPick) {
      const box = this.modal(`
        ${profileSteps(2)}
        <h2>Choose your trainer</h2>
        <p class="muted">Your look in the world and on the battlefield.</p>
        <div class="trainer-grid">${PG.TRAINERS.map(t => `
          <button class="trainer-pick" data-key="${t.key}">
            <img src="${PG.trainerUrl(t.key, true)}" alt="">
            <b>${t.name}</b>
          </button>`).join('')}
        </div>`, { cls: 'wide' });
      box.querySelectorAll('.trainer-pick').forEach(b => b.onclick = () => { this.closeModal(); onPick(b.dataset.key); });
    },

    // ---------- starter ----------
    // region: which region's starters to offer (2 = Johto, when first arriving there)
    chooseStarter(onPick, region = 1) {
      const R = PG.REGIONS[region];
      const box = this.modal(`
        <div class="title-hero">
          <div class="logo-ball"></div>
          <div>
            <h1 class="logo"><span class="logo-word">Pixelmon</span> <span class="logo-sub">${region === 1 ? 'Arena' : 'Johto Journey'}</span></h1>
            <p>${region === 1 ? 'Pick your first partner. Explore a huge world, battle in real time, earn every badge and win the Pokémon League.' : `Welcome to ${R.home}! Your Kanto Pokémon stayed behind, so Professor Elm offers you a new partner. Earn all ${R.gyms.length} Johto badges and win the ${R.leagueName}.`}</p>
          </div>
        </div>
        <div class="starter-grid">${R.starters.map((id, i) => `
          <button class="starter" data-id="${id}" style="--c:${TYPES[SPECIES[id].types[0]].color}; --d:${i * 0.15}s">
            <small>#${String(SPECIES[id].dex).padStart(3, '0')}</small>
            ${portraitImg(id)}
            <b>${SPECIES[id].name}</b>
            <div>${SPECIES[id].types.map(typeBadge).join('')}</div>
            <span class="choose">Choose</span>
          </button>`).join('')}
        </div>
        <div class="help">${this.controlsHelp()}</div>`, { cls: 'wide' });
      box.querySelectorAll('.starter').forEach(b => b.onclick = () => { this.closeModal(); onPick(b.dataset.id); });
    },

    // ---------- title screen ----------
    // Menu chính nằm trên cảnh động của màn tiêu đề. Người chơi mới chỉ thấy nút New Game.
    showTitleMenu(game) {
      $('#hud').classList.add('hidden');
      $('#battle-hud').classList.add('hidden');
      document.body.classList.remove('stadium-battle');
      const s = game.state, hasTeam = s.party.length > 0;
      const root = $('#title-screen');
      root.classList.remove('hidden');
      root.innerHTML = `
        <div class="title-logo">
          <div class="logo-ball"></div>
          <h1 class="logo"><span class="logo-word">Pixelmon</span> <span class="logo-sub">Arena</span></h1>
        </div>
        <div class="title-menu">${hasTeam ? `
          <button class="title-btn primary" data-act="battle">
            <i class="pb"></i><span><b>Battle</b><small>Random match against a trainer</small></span>
          </button>
          <button class="title-btn" data-act="friend-battle">
            <span class="title-icon">${uiIcon('swords')}</span><span><b>Friend Battle</b><small>Battle a friend with a room code</small></span>
          </button>
          <button class="title-btn" data-act="adventure">
            <span class="title-icon">${itemIcon('explorer_kit', 'large')}</span><span><b>Adventure</b><small>Explore, catch Pokémon, earn badges</small></span>
          </button>` : `
          <button class="title-btn primary" data-act="new">
            <i class="pb"></i><span><b>New Game</b><small>Pick a name, a trainer and a partner</small></span>
          </button>`}
        </div>
        ${hasTeam ? this.titleTrainerCard(s) : ''}
        ${this.titleAccount()}
        <div class="title-foot"><span>Real-time battles</span><span>${Object.keys(SPECIES).length} Pokémon to catch</span></div>`;
      root.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b || this.modalOpen) return;
        PG.Audio.sfx('click');
        if (b.dataset.act === 'battle') game.startQuickMatch();
        else if (b.dataset.act === 'friend-battle') this.openFriendBattle(game);
        else if (b.dataset.act === 'adventure') game.enterAdventure();
        else if (b.dataset.act === 'new') game.setupProfile(() => game.showTitle());
        else if (b.dataset.act === 'card') this.openTrainerCard(game, () => this.showTitleMenu(game));
        else if (b.dataset.act === 'signin') PG.CloudSave.signIn().catch((error) => {
          // Người chơi tự đóng cửa sổ đăng nhập thì không phải lỗi
          if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') return;
          console.warn('Google sign-in failed.', error);
          this.toast(`Could not sign in: ${error.message}`);
        });
        else if (b.dataset.act === 'signout') PG.CloudSave.signOut().catch((error) => this.toast(`Could not sign out: ${error.message}`));
      };
      if (!this.modalOpen) root.querySelector('.title-btn').focus();
    },
    hideTitleMenu() {
      const root = $('#title-screen');
      root.classList.add('hidden');
      root.innerHTML = '';
    },
    // Nút đăng nhập Google để lưu tiến độ lên cloud. Ẩn khi bản build chưa cấu hình Firebase, SDK chưa nạp xong hoặc đang mất mạng.
    titleAccount() {
      const cloud = PG.CloudSave;
      if (!cloud.isReady || !navigator.onLine) return '';
      if (!cloud.user) return `<button class="title-google" data-act="signin">${GOOGLE_LOGO}<span><b>Sign in with Google</b><small>Save your progress to the cloud</small></span></button>`;
      return `<div class="title-google">${GOOGLE_LOGO}<span><b>${escapeHtml(cloud.user.name)}</b><small>Progress saved to the cloud</small></span><button class="title-signout" data-act="signout">Sign out</button></div>`;
    },
    // Bản trên máy và bản trên cloud đều đã thay đổi: người chơi chọn giữ bản nào, bản còn lại sẽ bị thay thế.
    askWhichSave(deviceSave, cloudSave, onPick) {
      const describe = (d) => {
        const pokemonCount = [d, ...Object.values(d.stash || {})].reduce((n, st) => n + (st.party || []).length + (st.box || []).length, 0);
        const savedAt = d.savedAt ? new Date(d.savedAt).toLocaleString() : 'unknown time';
        return `${escapeHtml(d.playerName || 'Trainer')} · ${pokemonCount} Pokémon · ${(d.badges || []).length} badges<br>Saved ${savedAt}`;
      };
      const box = this.modal(`
        <h2>Which save do you want to keep?</h2>
        <p class="muted">Your progress changed both on this device and in the cloud. The save you don't pick will be replaced.</p>
        <div class="row">
          <button class="btn" data-pick="device"><b>This device</b><br><small>${describe(deviceSave)}</small></button>
          <button class="btn" data-pick="cloud"><b>Cloud</b><br><small>${describe(cloudSave)}</small></button>
        </div>`);
      box.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { this.closeModal(); onPick(b.dataset.pick); });
    },
    titleTrainerCard(s) {
      return `<div class="title-card" data-act="card" title="Trainer Card">
        ${trainerAvatar(s)}
        <div class="title-card-info">
          <b>${escapeHtml(s.playerName || 'Trainer')}</b>
          <small>₽ ${s.money.toLocaleString()} · ${s.badges.length} badges · ${s.caught.length} caught</small>
          <div class="title-team">${s.party.map(m => portraitImg(m.species, m, `title="${escapeHtml(m.name)} Lv ${m.level}"`)).join('')}</div>
        </div>
      </div>`;
    },

    // ---------- new player ----------
    askPlayerName(onDone) {
      const box = this.modal(`
        ${profileSteps(1)}
        <h2>What's your name?</h2>
        <p class="muted">Other trainers will know you by this name.</p>
        <form class="name-form">
          <input class="name-input" maxlength="${PLAYER_NAME_MAX_LENGTH}" placeholder="Your name" autocomplete="off" spellcheck="false">
          <button class="btn primary" type="submit" disabled>Continue</button>
        </form>`);
      const input = box.querySelector('input'), submit = box.querySelector('button');
      input.oninput = () => { submit.disabled = !input.value.trim(); };
      input.focus();
      box.querySelector('form').onsubmit = (ev) => {
        ev.preventDefault();
        const name = input.value.trim().slice(0, PLAYER_NAME_MAX_LENGTH);
        if (!name) return;
        this.closeModal();
        onDone(name);
      };
    },

    // Chọn đúng PG.STARTER_TEAM_SIZE con trong PG.STARTER_TEAM_POOL
    chooseStarterTeam(onDone) {
      const needed = PG.STARTER_TEAM_SIZE;
      this.pickTeam({
        head: `${profileSteps(3)}
          <h2>${needed === 1 ? 'Choose your partner' : `Choose ${needed} partners`}</h2>
          <p class="muted">${needed === 1 ? 'It starts' : 'They start'} at level ${PG.STARTER_LEVEL}. Catch more Pokémon in Adventure.</p>`,
        list: PG.STARTER_TEAM_POOL.map(id => ({ id, name: SPECIES[id].name, level: PG.STARTER_LEVEL })),
        min: needed, max: needed, confirm: 'Start journey',
        onDone: (chosen) => onDone(chosen.map(it => it.id)),
      });
    },

    // Trước trận nhanh: người chơi chọn mang những con nào trong đội (ít nhất 1), đối thủ mang cùng số con
    chooseBattleTeam(party, onDone) {
      this.pickTeam({
        head: `<h2>Choose your team</h2>
          <p class="muted">Bring 1 to ${party.length} Pokémon. Your opponent brings the same number.</p>`,
        list: party.map(mon => ({ id: mon.species, mon, name: mon.name, level: mon.level })),
        min: 1, max: party.length, picked: party.map((_, i) => i), confirm: 'Battle!', cancel: 'Back',
        onDone: (chosen) => onDone(chosen.map(it => it.mon)),
      });
    },

    // Lưới chọn đội dùng chung. list: [{ id, name, level, mon? }]; chọn từ min tới max con.
    // Đầy rồi mà bấm con khác thì thay con chọn sau cùng (chọn 1 con thì bấm con khác là đổi luôn).
    // Kết quả theo thứ tự trong list chứ không theo thứ tự bấm, để con đứng đầu đội vẫn ra trận trước.
    pickTeam({ head, list, min, max, picked = [], confirm, cancel, onDone, onCancel }) {
      const box = this.modal(`
        ${head}
        <div class="starter-grid team-pick">${list.map((it, i) => `
          <button class="starter" data-i="${i}" style="--c:${TYPES[SPECIES[it.id].types[0]].color}; --d:${(i % 4) * 0.15}s">
            <small>${it.mon ? `Lv ${it.level}` : `#${String(SPECIES[it.id].dex).padStart(3, '0')}`}</small>
            ${portraitImg(it.id, it.mon)}
            <b>${escapeHtml(it.name)}</b>
            <div>${SPECIES[it.id].types.map(typeBadge).join('')}</div>
          </button>`).join('')}
        </div>
        <div class="team-pick-bar">
          <div class="team-slots">${'<span class="team-slot"></span>'.repeat(max)}</div>
          <div class="team-pick-info"></div>
          ${cancel ? `<button class="btn" data-act="cancel">${cancel}</button>` : ''}
          <button class="btn primary" data-act="done">${confirm}</button>
        </div>`, { cls: 'wide' });
      const cards = box.querySelectorAll('.starter'), slots = box.querySelectorAll('.team-slot');
      const info = box.querySelector('.team-pick-info'), done = box.querySelector('[data-act="done"]');
      const chosen = () => list.filter((_, i) => picked.includes(i));
      const render = () => {
        const team = chosen();
        cards.forEach((card, i) => card.classList.toggle('picked', picked.includes(i)));
        slots.forEach((slot, i) => { slot.innerHTML = team[i] ? portraitImg(team[i].id, team[i].mon) : ''; });
        // Chọn 1 con thì thanh dưới ghi hệ và cấp của nó; nhiều con thì ghi số con đã chọn
        info.innerHTML = !team.length ? '<b>No Pokémon chosen</b><small>Tap a card to choose</small>'
          : `<b>${team.map(it => escapeHtml(it.name)).join(', ')}</b><small>${team.length === 1
            ? `${SPECIES[team[0].id].types.map(typeBadge).join('')} Lv ${team[0].level}` : `${team.length} of ${max} Pokémon`}</small>`;
        done.disabled = team.length < min;
      };
      render();
      box.onclick = (ev) => {
        const card = ev.target.closest('.starter');
        if (card) {
          const i = +card.dataset.i, at = picked.indexOf(i);
          if (at >= 0) picked.splice(at, 1);
          else { if (picked.length === max) picked.pop(); picked.push(i); }
          render();
        } else if (ev.target.closest('[data-act="cancel"]')) { this.closeModal(); if (onCancel) onCancel(); }
        else if (ev.target.closest('[data-act="done"]') && !done.disabled) {
          this.closeModal();
          onDone(chosen());
        }
      };
    },

    controlsHelp() {
      const k = (...keys) => keys.map(x => `<kbd>${x}</kbd>`).join('');
      return `<div class="controls"><h4>Controls</h4>
        <div class="ctl-grid">
          <span>${k('W', 'A', 'S', 'D')} move</span><span>${k('1', '2', '3', '4')} moves</span><span>${k('Q')} throw ball</span><span>${k('B')} ball type</span>
          <span>${k('E')} switch</span><span>${k('R')} run</span><span>${k('C')} bicycle</span><span>${k('M')} map</span><span>${k('V')} 2.5D view</span><span>hold ${k('1')} charge</span><span>${k('Tab')} dodge</span><span>${k('U')} ultimate</span><span>${k('X')} mega</span><span>${k('P')} pixel look</span><span>${k('Esc')} menu</span><span>${k('Enter')} use / talk</span>
        </div>
        <p>${uiIcon('phone')} On a phone: drag on the left half of the screen to move and tap the buttons. After every move a Pokémon is tired for a moment, longer the more HP it has lost.</p></div>`;
    },

    // ---------- world HUD ----------
    showWorldHud(game) {
      $('#battle-hud').classList.add('hidden');
      document.body.classList.remove('stadium-battle');
      const hud = $('#hud');
      hud.classList.remove('hidden');
      hud.innerHTML = `
        <div class="hud-top">
          <div class="area-pill" id="hud-area"></div>
          <div class="hud-right">
            <div class="hud-status">
              <span id="hud-money"></span>
              <span id="hud-balls"></span>
              <span id="hud-badges"></span>
            </div>
            ${game.state.items.bicycle ? `<button class="btn hud-icon" id="hud-bike" title="Bicycle (C)">${itemIcon('bicycle')}</button>` : ''}
            <button class="btn hud-icon" id="hud-map" title="Town Map (M)">${itemIcon('town_map')}</button>
            <button class="btn menu-btn" id="hud-menu"><i class="pb"></i>Menu</button>
          </div>
        </div>
        <div class="party-bar" id="party-bar"></div>`;
      $('#hud-menu').onclick = () => this.openMenu(game);
      if ($('#hud-bike')) $('#hud-bike').onclick = () => PG.Input.trigger('bike');
      $('#hud-map').onclick = () => PG.MapView.open(game);
      $('#party-bar').addEventListener('pointerdown', (ev) => {
        const slot = ev.target.closest('.slot');
        if (!slot) return;
        ev.preventDefault(); ev.stopPropagation();
        this.openSummary(game, game.state.party[+slot.dataset.i]);
      });
      this.partyKey = null;
      this.updateWorldHud(game);
    },

    // HUD while inside a Poké Center / Mart: where you are, wallet, and an action button for the nearby station.
    showInteriorHud(game) {
      $('#battle-hud').classList.add('hidden');
      document.body.classList.remove('stadium-battle');
      const hud = $('#hud');
      hud.classList.remove('hidden');
      hud.innerHTML = `
        <div class="hud-top">
          <div class="area-pill"><b>${game.interior.L.title}</b><small>Walk to the mat to leave</small></div>
          <div class="hud-right">
            <span class="pill" id="hud-money"></span>
            <span class="pill" id="hud-balls"></span>
            <button class="btn hud-icon" id="hud-leave" title="Leave the building">${itemIcon('escape_rope')} Leave</button>
            <button class="btn" id="hud-menu">Menu</button>
          </div>
        </div>
        <button class="btn primary interact-btn hidden" id="interact-btn"></button>`;
      $('#hud-menu').onclick = () => this.openMenu(game);
      $('#hud-leave').onclick = () => { if (!this.modalOpen && !(game.interior && game.interior.busy)) game.enterWorld(); };
      $('#interact-btn').addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); PG.Input.trigger('interact'); });
      this.interiorGame = game;
      this.promptId = undefined;
      this.setInteriorPrompt(null);
    },

    setInteriorPrompt(st) {
      const btn = $('#interact-btn');
      if (!btn) return;
      const game = this.interiorGame;
      $('#hud-money').textContent = `₽ ${game.state.money.toLocaleString()}`;
      $('#hud-balls').innerHTML = `${itemIcon('poke_ball')} ${game.totalBalls()}`;
      const id = st ? st.id : null;
      if (id === this.promptId) return;
      this.promptId = id;
      btn.classList.toggle('hidden', !st);
      if (st) btn.innerHTML = `<span>${st.icon}</span> ${st.label} <kbd>Enter</kbd>`;
    },

    // Make party[i] the lead by swapping it with slot 0, so the rest of the order stays put.
    setLead(game, i) {
      const party = game.state.party;
      if (!party[i] || i === 0) return;
      [party[0], party[i]] = [party[i], party[0]];
      this.toast(`${party[0].name} is now leading!`);
      game.save();
      this.updateWorldHud(game);
    },

    updateWorldHud(game) {
      const bar = $('#party-bar');
      if (!bar) return;
      const party = game.state.party;
      // Include the held item so giving/taking one re-renders the slot badge.
      const key = party.map(m => `${m.uid}:${m.species}:${m.level}:${m.item || ''}`).join('|');
      if (key !== this.partyKey) {
        this.partyKey = key;
        bar.innerHTML = party.map((m, i) => `
          <button class="slot ${i === 0 ? 'lead' : ''}" style="--c:${TYPES[m.types[0]].color}" data-i="${i}" title="${m.name} — view summary (press ${i + 1} to make lead)">
            ${i === 0 ? '<span class="lead-tag">LEAD</span>' : ''}
            ${m.item ? `<span class="slot-item" title="${ITEMS[m.item].name}">${itemIcon(m.item)}</span>` : ''}
            <kbd>${i + 1}</kbd>
            ${portraitImg(m.species, m)}
            <span class="slot-lv">Lv${m.level}</span>
            <span class="bar hp"><i></i></span>
            <span class="bar xp"><i></i></span>
          </button>`).join('');
      }
      bar.querySelectorAll('.slot').forEach((el, i) => {
        const m = party[i];
        const hp = m.hp / m.maxHp;
        const hpBar = el.querySelector('.hp i');
        hpBar.style.width = hp * 100 + '%';
        hpBar.style.background = hpColor(hp);
        el.querySelector('.xp i').style.width = m.xpProgress() * 100 + '%';
        el.classList.toggle('fainted', m.fainted);
      });
      const p = game.world.player;
      const area = game.world.areaName(Math.floor(p.x / CONFIG.TILE), Math.floor(p.y / CONFIG.TILE));
      // nơi chốn: ký hiệu hệ của Pokémon sống ở đó, khu Liên đoàn là Champion Ribbon, thị trấn là ngôi nhà
      const areaType = p.swimming ? 'water' : { Meadow: 'grass', Forest: 'bug', Beach: 'ground', Mountains: 'rock', Lakeside: 'water' }[area.name];
      const icon = areaType ? typeDot(areaType) : ['Indigo Plateau', 'Silver Town'].includes(area.name) ? ribbonIcon() : uiIcon('home');
      const tod = PG.timeOfDay(game.time);
      const areaHtml = `<span class="area-ico">${icon}</span><span><b>${p.swimming ? 'Open Water' : area.name}</b>${area.level ? `<small>Wild Lv ~${area.level} · ${tod.icon} ${tod.label}</small>` : `<small>Safe town · ${tod.icon} ${tod.label}</small>`}</span>`;
      if ($('#hud-area').dataset.k !== areaHtml) { $('#hud-area').dataset.k = areaHtml; $('#hud-area').innerHTML = areaHtml; }
      const balls = game.state.balls;
      $('#hud-balls').innerHTML = `${itemIcon('poke_ball')} ${game.totalBalls()}`;
      $('#hud-balls').title = PG.BALL_IDS.map(id => `${ITEMS[id].name}: ${balls[id] || 0}`).join('\n');
      $('#hud-money').textContent = `₽ ${game.state.money.toLocaleString()}`;
      $('#hud-badges').innerHTML = `${badgeIcon(PG.gyms()[0])} ${regionBadges(game.state)}/${PG.gyms().length}`;
      $('#hud-badges').title = 'Gym badges';
      if ($('#hud-bike')) $('#hud-bike').classList.toggle('on', !!game.world.player.biking);
    },

    // ---------- trainer card: mặt trước (hồ sơ), mặt sau (số liệu), khung avatar ----------
    openTrainerCard(game, back, side = 'front') {
      const s = game.state, TC = PG.TrainerCard, r = TC.record(s), frames = TC.frames(s), worn = TC.equipped(s);
      const lead = s.party[0], art = s.trainer && PG.trainerArt(s.trainer);
      const hours = Math.floor(r.playTime / 3600), minutes = Math.floor((r.playTime % 3600) / 60);
      const dexPercent = Math.floor((r.caught / r.total) * 100);
      const stat = (icon, label, value) => `<div class="tcard-stat"><span class="tcard-stat-ico">${icon}</span><span><small>${label}</small><b>${value}</b></span></div>`;
      const head = (title, count) => `<hr class="tcard-sep"><h3 class="tcard-head">${title}${count ? `<span>${count}</span>` : ''}</h3>`;
      // Mã huấn luyện viên lấy từ thời điểm tạo hồ sơ: cố định theo bản lưu mà không phải lưu thêm trường nào
      const trainerId = String(r.startedAt % 10000).padStart(4, '0');
      const front = `
        <div class="tcard-front">
          <div class="tcard-left">
            <div class="tcard-hero">
              ${art ? `<img class="tcard-art" src="${art}" alt="">` : s.trainer ? `<span class="tcard-trainer"><img src="${PG.trainerUrl(s.trainer)}" alt=""></span>` : ''}
              ${lead ? portraitImg(lead.species, lead, 'class="tcard-partner"') : ''}
            </div>
            ${lead ? `<div class="tcard-partner-name" title="Partner: ${escapeHtml(lead.name)}">${itemIcon('poke_ball')}<span>Partner ${escapeHtml(lead.name)}</span></div>` : ''}
          </div>
          <div class="tcard-info">
            <div class="tcard-name">${trainerAvatar(s)}<b>${escapeHtml(s.playerName || 'Trainer')}</b><small>#${trainerId}</small>
              <button class="tcard-edit" data-act="side" data-side="frames" title="Change avatar frame" aria-label="Change avatar frame">${uiIcon('pencil')}</button></div>
            <div class="tcard-facts">
              <span><small>Started</small><b>${new Date(r.startedAt).toLocaleDateString()}</b></span>
              <span><small>Play time</small><b>${hours} h ${String(minutes).padStart(2, '0')}</b></span>
            </div>
            <div class="tcard-dex">
              <div class="tcard-ring" style="--p:${dexPercent}"><b>${dexPercent}%</b></div>
              <span><b>Caught ${r.caught} / ${r.total}</b><small><span class="shiny-mark">${SHINY_STAR}</span> ${r.shinies} shiny · Seen ${r.seen}</small></span>
            </div>
          </div>
        </div>
        ${head('Party', `${s.party.length} / ${CONFIG.PARTY_SIZE}`)}
        <div class="tcard-party">${Array.from({ length: CONFIG.PARTY_SIZE }, (_, i) => s.party[i]
          ? `<span title="${escapeHtml(s.party[i].name)}">${portraitImg(s.party[i].species, s.party[i])}<b>${s.party[i].level}</b></span>`
          : '<span class="empty"></span>').join('')}</div>
        ${head(`${PG.region().name} badges`, `${regionBadges(s)} / ${PG.gyms().length}`)}
        <div class="tcard-badges">${PG.gyms().map(g => `<span class="${s.badges.includes(g.id) ? 'got' : ''}" title="${s.badges.includes(g.id) ? g.badge : '???'}"><i>${badgeIcon(g)}</i></span>`).join('')}</div>`;
      const backSide = `
        <h3 class="tcard-head">Pokédex by region</h3>
        ${r.regions.map(rg => `<div class="tcard-region"><span><b>${rg.name}</b><b>${rg.caught} / ${rg.total}</b></span>
          <span class="bar"><div style="width:${(rg.caught / rg.total) * 100}%"></div></span></div>`).join('')}
        ${head('Battles')}
        <div class="tcard-grid">
          ${stat('<b class="tcard-vs">VS</b>', 'Total battles', r.battles)}
          ${stat(ribbonIcon(), 'Wins', `${r.wins} · ${r.battles ? Math.round((r.wins / r.battles) * 100) : 0}%`)}
          ${stat(itemIcon('poke_ball'), 'Balls thrown', r.ballsThrown)}
          ${stat(itemIcon('ultra_ball'), 'Pokémon caught', r.catches)}
          ${stat(itemIcon('relic_crown'), 'League titles', r.titles)}
          ${stat(r.best ? portraitImg(r.best.species, r.best) : '', 'Highest level', r.best ? `${escapeHtml(r.best.name)} ${r.best.level}` : '-')}
        </div>
        ${head('Collection')}
        <div class="tcard-grid">
          ${stat(itemIcon('pokemon_box'), 'Pokémon', r.owned)}
          ${stat(`<span class="shiny-mark">${SHINY_STAR}</span>`, 'Shiny', r.shinies)}
          ${stat(itemIcon('master_ball'), 'Legendary', `${r.legendsCaught} / ${r.legendsTotal}`)}
          ${stat(itemIcon('thunder_stone'), 'Evolutions', r.evolutions)}
        </div>`;
      const framesSide = `
        <p class="muted small">Unlocked ${frames.filter(f => f.unlocked).length} / ${frames.length} · frames are earned through battles, badges and catches</p>
        <div class="frame-list">${frames.map(f => `
          <div class="frame-row ${f.unlocked ? '' : 'locked'} ${f.id === worn.id ? 'worn' : ''}">
            ${trainerAvatar(s, f)}
            <span class="frame-info"><b>${f.name}</b><small>${f.desc}</small>
              <span class="frame-progress"><span class="bar"><div style="width:${(f.have / f.need) * 100}%"></div></span><small>${f.have} / ${f.need}</small></span></span>
            ${f.id === worn.id ? '<span class="pill gold">Equipped</span>'
              : f.unlocked ? `<button class="btn sm" data-act="equip" data-id="${f.id}">Equip</button>` : '<span class="pill">Locked</span>'}
          </div>`).join('')}</div>`;
      // hai mặt của thẻ; danh sách khung mở bằng nút bút chì cạnh tên
      const sides = [['front', 'Front'], ['back', 'Back']];
      const box = this.modal(`
        <div class="modal-head"><h2>Trainer Card</h2>
          <div class="tcard-toggle">${sides.map(([k, l]) => `<button class="${k === side ? 'on' : ''}" data-act="side" data-side="${k}">${l}</button>`).join('')}</div>
          <button class="tcard-close" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        ${{ front, back: backSide, frames: framesSide }[side]}`, { cls: 'wide tcard-modal' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        PG.Audio.sfx('click');
        if (b.dataset.act === 'close') { this.closeModal(); if (back) back(); }
        if (b.dataset.act === 'side') this.openTrainerCard(game, back, b.dataset.side);
        if (b.dataset.act === 'equip') { s.frame = b.dataset.id; game.save(); this.openTrainerCard(game, back, 'frames'); }
      };
    },

    // ---------- menu: party, bag, badges ----------
    openMenu(game) {
      const s = game.state;
      const candies = s.items.rare_candy || 0, shares = s.items.exp_share || 0;
      const partyHtml = s.party.map((m, i) => `<div class="card-link" data-act="info" data-i="${i}" title="View summary">${monCard(m, `
        <div class="moves">${m.moves.map(moveLine).join('')}</div>
        <div class="row">
          ${i > 0 ? `<button class="btn sm" data-act="lead" data-i="${i}">Make lead</button>` : '<span class="pill gold">Lead</span>'}
          <button class="btn sm" data-act="moves" data-i="${i}">Moves${m.learnableMoves().length ? ` <span class="dot-new">${m.learnableMoves().length}</span>` : ''}</button>
          ${m.item ? `<button class="btn sm" data-act="take" data-i="${i}">Take ${itemIcon(m.item)} ${ITEMS[m.item].name}</button>`
            : shares ? `<button class="btn sm" data-act="give" data-i="${i}">Give ${itemIcon('exp_share')} Exp. Share</button>` : ''}
          ${candies && m.level < 100 ? `<button class="btn sm" data-act="candy" data-i="${i}">Use ${itemIcon('rare_candy')} Rare Candy (${candies})</button>` : ''}
        </div>`)}</div>`).join('');
      // chỉ hiện món đang có, xếp theo ngăn túi
      const bag = Object.entries(PG.POCKETS).map(([pocket, title]) => {
        const rows = Object.entries(ITEMS).filter(([id, it]) => it.pocket === pocket && ownedCount(s, id)).map(([id, it]) =>
          `<div class="bag-item"><span class="icon">${itemIcon(id)}</span><span><b>${it.name}</b><small>${it.desc}</small></span><span class="qty">${it.key ? 'Owned' : '×' + ownedCount(s, id)}</span>${(it.use || it.hold) && s.party.some(m => canUseItemOn(id, m)) ? `<button class="btn sm" data-act="use-item" data-id="${id}">${it.hold ? 'Give' : 'Use'}</button>` : ''}</div>`).join('');
        return rows ? `<h3>${title}</h3><div class="bag">${rows}</div>` : '';
      }).join('') || '<p class="muted">Your bag is empty. Buy items at the Poké Mart.</p>';
      const tab = this.menuTab || 'party';
      const tabs = [['party', itemIcon('poke_ball'), 'Party'], ['bag', itemIcon('seal_bag'), 'Bag'], ['badges', badgeIcon(PG.gyms()[0]), 'Badges'], ['options', uiIcon('settings'), 'Options']];
      const badgesHtml = PG.gyms().map((g, i) => {
        const got = s.badges.includes(g.id);
        return `<div class="badge-card ${got ? 'got' : ''}" style="--c:${TYPES[g.type].color}">
          <div class="badge-gem" title="${got ? 'Earned' : `Gym ${i + 1}`}">${badgeIcon(g)}</div>
          <b>${g.badge}</b><small>${g.leader} · ${g.city}</small></div>`;
      }).join('');
      const box = this.modal(`
        <div class="modal-head"><h2>${escapeHtml(s.playerName || 'Trainer')}</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        <div class="trainer-card">
          <div class="tc-ava">${trainerAvatar(s)}</div>
          <div class="tc-stats">
            <span><b>₽ ${s.money.toLocaleString()}</b><small>Money</small></span>
            <span><b>${regionBadges(s)}/${PG.gyms().length}</b><small>${PG.region().name} badges</small></span>
            <span><b>${s.caught.length}/${Object.keys(SPECIES).length}</b><small>Caught</small></span>
            <span><b>${s.party.length + s.box.length}</b><small>Owned</small></span>
          </div>
          <button class="btn sm" data-act="card">${itemIcon('journal')} Trainer Card</button>
          <button class="btn sm" data-act="dex">${itemIcon('poke_radar')} Pokédex</button>
          ${PG.CloudSave.isConfigured ? `<button class="btn sm" data-act="trade">${uiIcon('trade')} Trade</button>` : ''}
        </div>
        <div class="tabs">${tabs.map(([k, ic, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-tab="${k}">${ic} ${l}</button>`).join('')}</div>
        <section class="tab-panel" ${tab === 'party' ? '' : 'hidden'}>
          <p class="muted small">Party ${s.party.length}/${CONFIG.PARTY_SIZE} · tap a Pokémon for its summary · swap with your Box at any Poké Center's PC</p>
          <div class="list">${partyHtml}</div>
        </section>
        <section class="tab-panel" ${tab === 'bag' ? '' : 'hidden'}>${bag}</section>
        <section class="tab-panel" ${tab === 'badges' ? '' : 'hidden'}><div class="badge-grid">${badgesHtml}</div>
          <p class="muted small">${PG.gyms().every(g => s.badges.includes(g.id)) ? `${ribbonIcon()} All badges earned: the ${PG.region().leagueName} at ${PG.region().leagueTown} is open!` : `Earn all ${PG.gyms().length} badges to enter the ${PG.region().leagueName} at ${PG.region().leagueTown} (gold ★ on the map).`}</p></section>
        <section class="tab-panel" ${tab === 'options' ? '' : 'hidden'}>
          <div class="sound-panel">
            <h4>${itemIcon('gb_sounds')} Sound</h4>
            <label>Music <input type="range" min="0" max="1" step="0.05" data-vol="music" value="${PG.Audio.settings.music}"></label>
            <label>Effects <input type="range" min="0" max="1" step="0.05" data-vol="sfx" value="${PG.Audio.settings.sfx}"></label>
            <button class="btn sm" data-act="mute">${itemIcon('gb_sounds')} ${PG.Audio.settings.muted ? 'Sound off: turn on' : 'Sound on: mute'}</button>
          </div>
          ${this.offlinePanel()}
          <div class="help">${this.controlsHelp()}</div>
          <div class="row"><button class="btn" data-act="title">${uiIcon('home')} Main menu</button><button class="btn" data-act="save">${itemIcon('journal')} Save</button><button class="btn danger" data-act="reset">Reset game</button></div>
        </section>`, { cls: 'wide' });
      box.querySelectorAll('[data-vol]').forEach(r => r.addEventListener('input', () => { PG.Audio.set(r.dataset.vol, +r.value); if (r.dataset.vol === 'sfx') PG.Audio.sfx('click'); }));
      if (tab === 'options') this.refreshOfflinePanel();
      box.onclick = async (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const i = +b.dataset.i;
        const m = s.party[i];
        switch (b.dataset.act) {
          case 'close': this.closeModal(); return;
          case 'tab': this.menuTab = b.dataset.tab; this.openMenu(game); return;
          case 'mute': PG.Audio.toggleMute(); this.openMenu(game); return;
          case 'card': this.openTrainerCard(game, () => this.openMenu(game)); return;
          case 'dex': this.openDex(game, () => this.openMenu(game)); return;
          case 'trade': this.openTrade(game, () => this.openMenu(game)); return;
          case 'offline-download': this.startOfflineDownload(); return;
          case 'info': this.openSummary(game, m, () => this.openMenu(game)); return;
          case 'moves': this.openMoves(game, m, () => this.openMenu(game)); return;
          case 'lead': [s.party[0], s.party[i]] = [s.party[i], s.party[0]]; break;
          case 'give': this.giveItem(game, m, 'exp_share'); break;
          case 'take': this.takeItem(game, m); break;
          case 'candy': await this.useItem(game, 'rare_candy', m); break;
          case 'use-item': this.openItemTarget(game, b.dataset.id); return;
          case 'title': this.closeModal(); game.save(); game.showTitle(); return;
          case 'save': game.save(); this.toast('Game saved.'); return;
          case 'reset':
            if (!confirm(PG.CloudSave.user ? 'Delete your save, including the cloud copy, and start over?' : 'Delete your save and start over?')) return;
            game.reset(); return;
        }
        game.save();
        this.updateWorldHud(game);
        this.openMenu(game);
      };
    },

    // ---------- Pokémon details: card, moves, stats / move info, type matchups ----------
    // moveId: chiêu đang xem ở cột phải (không có thì cột phải là chỉ số)
    openSummary(game, mon, back, moveId) {
      if (!mon) return;
      const s = game.state;
      const partyIdx = s.party.indexOf(mon);
      // mũi tên trên card đi qua các con cùng chỗ (trong đội hoặc trong hộp)
      const siblings = partyIdx >= 0 ? s.party : s.box.includes(mon) ? s.box : [mon];
      const holdables = Object.keys(ITEMS).filter(id => ITEMS[id].hold && s.items[id]);
      const hp = mon.hp / mon.maxHp;
      const item = mon.item && ITEMS[mon.item];
      const [mainType, secondType = mainType] = mon.types;
      const nature = PG.NATURES[mon.nature];
      const natureEffect = nature.up ? `+${STAT_NAMES[nature.up]} −${STAT_NAMES[nature.down]}` : 'no effect';
      // mũi tên cho biết chỉ số nào được tính cách tăng/giảm
      const natureMark = (key) => key === nature.up ? ' <b class="nature-up">▲</b>' : key === nature.down ? ' <b class="nature-down">▼</b>' : '';
      const learnable = mon.learnableMoves().length;
      const candies = s.items.rare_candy || 0;
      // loài chưa gặp lần nào thì hiện bóng đen và ???, như Pokédex
      const known = id => id === mon.species || s.seen.includes(id) || s.caught.includes(id);
      const line = evolutionLine(mon.species);
      const evolutionHtml = line.length < 2 ? '<p class="muted small">This Pokémon does not evolve.</p>' : line.map((id, i) => `
        ${i ? (({ item, level }) => item
          ? `<div class="pd-evo-step item" title="Use a ${ITEMS[item].name}">${itemIcon(item, 'large')}<small>${ITEMS[item].name}</small></div>`
          : `<div class="pd-evo-step"><span>➜</span><small>Lv ${level}</small></div>`)(SPECIES[line[i - 1]].evolves) : ''}
        <div class="pd-evo-stage ${id === mon.species ? 'on' : ''} ${known(id) ? '' : 'unknown'}">
          ${portraitImg(id)}<b>${known(id) ? SPECIES[id].name : '???'}</b><small>#${String(SPECIES[id].dex).padStart(3, '0')}</small>
        </div>`).join('');
      // mọi chiêu học theo cấp của cả dòng tiến hoá, mỗi chiêu lấy cấp sớm nhất
      const learnset = [];
      for (const [level, id] of [...PG.fullLearnset(mon.species)].sort((a, b) => a[0] - b[0])) {
        if (!learnset.some(([, other]) => other === id)) learnset.push([level, id]);
      }
      const learnedCount = learnset.filter(([level]) => level <= mon.level).length;

      const statsPanel = () => {
        const stats = Object.keys(STAT_NAMES).map(key => [key, statValue(mon, key)]);
        return `<section class="pd-panel pd-side">
          <h3>Stats</h3>
          ${statHexagon(mon, TYPES[mainType].color)}
          <div class="pd-stats">${stats.map(([key, value]) => `
            <span>${STAT_NAMES[key]}${natureMark(key)}</span>
            <span class="bar"><div style="width:${statRatio(mon, key) * 100}%; background:${STAT_COLORS[key]}"></div></span>
            <b>${value}</b><small>IV ${mon.ivs[key]}/${PG.MAX_IV}</small>`).join('')}
            <span class="pd-total">Total</span><span class="pd-total"></span><b class="pd-total">${stats.reduce((sum, [, value]) => sum + value, 0)}</b><span class="pd-total"></span>
          </div>
          <p class="pd-note">Nature: <b>${nature.name}</b> (${natureEffect})</p>
        </section>`;
      };
      const movePanel = (id) => {
        const m = MOVES[id];
        const [kindIcon] = (KIND_LABEL[m.kind] || m.kind).split(' ');
        const tiles = [['Power', m.power || '—'], ['PP', PG.movePP(m)], ['Cooldown', PG.moveCooldown(mon, m).toFixed(1) + 's'], ['Reach', MOVE_REACH[m.kind]]];
        return `<section class="pd-panel pd-side pd-move-info" style="--c:${TYPES[m.type].color}">
          <div class="pd-move-head"><h3>${m.name}</h3>${typeBadge(m.type)}${categoryIcon(m)}<button class="pd-close" data-act="stats" title="Back to stats" aria-label="Back to stats">${uiIcon('close')}</button></div>
          <div class="pd-move-art"><span>${kindIcon}</span><small>${KIND_LABEL[m.kind] || m.kind}</small></div>
          <div class="pd-tiles">${tiles.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>
          <ul class="pd-move-desc">${moveDetails(m).map(line => `<li>${line}</li>`).join('')}</ul>
        </section>`;
      };

      const box = this.modal(`
        <div class="modal-head"><h2>Pokémon details</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        <div class="pd">
          <section class="pd-card" style="--c1:${TYPES[mainType].color}; --c2:${TYPES[secondType].color}">
            ${mon.shiny ? `<span class="pd-shiny" title="Shiny">${SHINY_STAR}</span>` : ''}
            ${mon.megaForm() ? `<span class="pd-mega" title="${ITEMS[mon.item].name}: can Mega Evolve in battle">${itemIcon(mon.item)}</span>` : ''}
            <h2 class="pd-name">${mon.name}${nameMarks(mon)}</h2>
            <div class="pd-types">${mon.types.map(typeBadge).join('')} ${statusPill(mon)}</div>
            <div class="pd-art">
              ${siblings.length > 1 ? '<button class="pd-nav" data-act="nav" data-step="-1" title="Previous" aria-label="Previous"></button>' : ''}
              ${animatedPortraitImg(mon.species, mon)}
              ${siblings.length > 1 ? '<button class="pd-nav next" data-act="nav" data-step="1" title="Next" aria-label="Next"></button>' : ''}
            </div>
            <p class="pd-tag">${partyIdx === 0 ? 'Lead of your party' : partyIdx > 0 ? `Party slot ${partyIdx + 1}` : 'In storage'}${mon.fainted ? ' · Fainted' : ''}</p>
            <div class="pd-bars">
              <div class="bar"><div style="width:${hp * 100}%;background:${hpColor(hp)}"></div></div>
              <small>HP ${mon.hp}/${mon.maxHp}</small>
              <div class="bar xp"><div style="width:${mon.xpProgress() * 100}%"></div></div>
              <small>XP ${mon.xp.toLocaleString()} · ${mon.level < 100 ? `${mon.xpToNext().toLocaleString()} to Lv ${mon.level + 1}` : 'Max level'}</small>
            </div>
            <div class="pd-candy">
              ${itemIcon('rare_candy')}
              <span><b>${mon.level < 100 ? `Rare Candy ×1 → Lv ${mon.level + 1}` : 'Max level'}</b><small>You have ${candies}</small></span>
              <button class="btn sm primary" data-act="feed" ${candies && mon.level < 100 ? '' : 'disabled'}>Feed</button>
            </div>
            <div class="pd-foot"><span>Pokédex <b>#${String(mon.data.dex).padStart(3, '0')}</b></span><span>Level <b>${mon.level}</b></span></div>
          </section>
          <section class="pd-panel pd-moves">
            <h3>Moves (${mon.moves.length}/${CONFIG.MAX_MOVES})</h3>
            <div class="pd-move-list">${mon.moves.map(id => {
              const m = MOVES[id];
              return `<button class="pd-move ${id === moveId ? 'on' : ''}" data-act="move" data-id="${id}" style="--c:${TYPES[m.type].color}">
                <i>${typeIcon(m.type)}</i>
                <span><b>${m.name}</b><small>${categoryIcon(m)} ${KIND_LABEL[m.kind] || m.kind}${m.power ? ` · ${m.power} power` : ''}</small></span>
                <em title="Cooldown at the current HP">${PG.moveCooldown(mon, m).toFixed(1)}s</em>
              </button>`;
            }).join('')}</div>
            <button class="btn primary pd-wide" data-act="moves">Change moves${learnable ? ` <span class="dot-new">${learnable}</span>` : ''}</button>
            <h3>Held item</h3>
            <div class="pd-item">${item
              ? `<span class="shop-icon">${itemIcon(mon.item, 'large')}</span><div class="shop-info"><b>${item.name}</b><p>${item.desc}</p></div>
                 <button class="btn sm" data-act="take">Take</button>`
              : `<div class="shop-info"><p>Not holding anything.</p></div>
                 ${holdables.map(id => `<button class="btn sm" data-act="give" data-id="${id}">Give ${itemIcon(id)} ${ITEMS[id].name} (${s.items[id]})</button>`).join('')}`}
            </div>
            <div class="row">
              ${partyIdx > 0 ? `<button class="btn sm" data-act="lead">Make lead</button>` : ''}
              ${mon.data.evolves && mon.data.evolves.level ? `<button class="btn sm ${mon.noEvolve ? '' : 'primary'}" data-act="evotoggle" title="Like holding an Everstone">Evolution: ${mon.noEvolve ? 'Off' : 'On'}</button>` : ''}
            </div>
          </section>
          ${moveId ? movePanel(moveId) : statsPanel()}
          <section class="pd-panel pd-evo"><h3>Evolution</h3><div class="pd-evo-line">${evolutionHtml}</div></section>
          <section class="pd-panel pd-rel"><h3>Type matchups</h3><div class="pd-rel-grid">${typeRelations(mon.types)}</div></section>
          <section class="pd-panel pd-learn">
            <h3>Learnset <small>${learnedCount}/${learnset.length} learned</small></h3>
            <div class="pd-learn-list">${learnset.map(([level, id]) => {
              const m = MOVES[id];
              const state = mon.moves.includes(id) ? 'Known' : level <= mon.level ? 'Learned' : `Lv ${level}`;
              return `<button class="pd-move pd-learn-row ${level <= mon.level ? '' : 'locked'}" data-act="move" data-id="${id}" style="--c:${TYPES[m.type].color}">
                <i>${typeIcon(m.type)}</i><span><b>${m.name}</b><small>${categoryIcon(m)}${m.power ? ` ${m.power} power` : ''}</small></span><em>${state}</em>
              </button>`;
            }).join('')}</div>
          </section>
        </div>`, { cls: 'detail' });
      const reopen = () => this.openSummary(game, mon, back, moveId);
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'close': this.closeModal(); this.updateWorldHud(game); if (back) back(); return;
          case 'moves': this.openMoves(game, mon, reopen); return;
          case 'nav': {
            const i = siblings.indexOf(mon), n = siblings.length;
            this.openSummary(game, siblings[(i + Number(b.dataset.step) + n) % n], back);
            return;
          }
          // chọn chiêu chỉ thay cột phải tại chỗ, không dựng lại cả hộp (tránh hộp nảy lên mỗi lần bấm)
          case 'move':
          case 'stats': {
            moveId = b.dataset.act === 'move' && b.dataset.id !== moveId ? b.dataset.id : null;
            box.querySelector('.pd-side').outerHTML = moveId ? movePanel(moveId) : statsPanel();
            box.querySelectorAll('.pd-move').forEach(el => el.classList.toggle('on', el.dataset.id === moveId));
            // bảng chiêu nằm dưới cùng: cuộn cho thấy cột chi tiết chiêu vừa mở
            if (moveId && b.classList.contains('pd-learn-row')) box.querySelector('.pd-side').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            return;
          }
          // Rare Candy: dùng đúng luồng lên cấp sẵn có (có thể học chiêu, tiến hoá), xong mở lại trang này
          case 'feed':
            this.useItem(game, 'rare_candy', mon).then(() => { game.save(); this.updateWorldHud(game); reopen(); });
            return;
          case 'lead': this.setLead(game, s.party.indexOf(mon)); break;
          case 'give': this.giveItem(game, mon, b.dataset.id); break;
          case 'take': this.takeItem(game, mon); break;
          case 'evotoggle':
            mon.noEvolve = !mon.noEvolve;
            this.toast(mon.noEvolve ? `${mon.name} won't evolve.` : `${mon.name} can evolve again.`);
            break;
        }
        game.save();
        this.updateWorldHud(game);
        reopen();
      };
    },

    giveItem(game, mon, id) {
      const s = game.state;
      if (!s.items[id] || mon.item) return;
      s.items[id]--;
      mon.item = id;
      this.toast(`${mon.name} is now holding the ${ITEMS[id].name}.`);
    },

    // Chọn Pokémon trong đội để dùng một món trong túi; xong quay lại túi
    openItemTarget(game, id) {
      const s = game.state;
      const backToBag = () => { this.menuTab = 'bag'; this.openMenu(game); };
      const cards = s.party.map((m, i) => (canUseItemOn(id, m)
        ? `<div class="card-link" data-act="target" data-i="${i}" title="Use on ${m.name}">${monCard(m)}</div>`
        : `<div class="card-disabled">${monCard(m)}</div>`)).join('');
      const box = this.modal(`
        <div class="modal-head"><h2>${itemIcon(id)} ${ITEMS[id].name} ×${ownedCount(s, id)}</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        <p class="muted small">Choose a Pokémon.</p>
        <div class="list">${cards}</div>`, { cls: 'wide' });
      box.onclick = async (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { backToBag(); return; }
        await this.useItem(game, id, s.party[+b.dataset.i]);
        game.save();
        this.updateWorldHud(game);
        if (ownedCount(s, id) && s.party.some(m => canUseItemOn(id, m))) this.openItemTarget(game, id);
        else backToBag();
      };
    },

    async useItem(game, id, mon) {
      const s = game.state, item = ITEMS[id];
      if (!s.items[id] || !canUseItemOn(id, mon)) return;
      if (item.hold) { this.giveItem(game, mon, id); return; }
      if (item.evolution) {
        // chọn "Not now" thì giữ lại viên đá
        this.closeModal();
        if (!(await this.confirmEvolve(mon, mon.data.evolves.into))) return;
        s.items[id]--;
        await this.evolveMon(game, mon);
        return;
      }
      s.items[id]--;
      if (item.healHp) {
        const hpBefore = mon.hp;
        mon.hp = Math.min(mon.maxHp, mon.hp + item.healHp);
        PG.Audio.sfx('heal');
        this.toast(`${mon.name} recovered ${mon.hp - hpBefore} HP.`);
      } else if (item.reviveRatio) {
        mon.hp = Math.max(1, Math.floor(mon.maxHp * item.reviveRatio));
        PG.Audio.sfx('heal');
        this.toast(`${mon.name} was revived!`);
      } else if (item.cures) {
        mon.status = null;
        PG.Audio.sfx('heal');
        this.toast(`${mon.name} was cured!`);
      } else if (id === 'rare_candy') {
        this.closeModal();
        this.queueXp(mon, mon.xpToNext());
        await this.processXp(game, `${mon.name} ate a Rare Candy!`);
      }
    },

    takeItem(game, mon) {
      if (!mon.item) return;
      const s = game.state;
      s.items[mon.item] = (s.items[mon.item] || 0) + 1;
      this.toast(`Took the ${ITEMS[mon.item].name} from ${mon.name}.`);
      mon.item = null;
    },

    // ---------- Poke Center: heal + storage grid ----------
    openCenter(game, sort) {
      const s = game.state;
      sort = sort || this.centerSort || 'party';
      this.centerSort = sort;
      const all = [...s.party, ...s.box];
      const order = {
        party: (a, b) => (s.party.includes(b) - s.party.includes(a)) || (b.level - a.level),
        level: (a, b) => b.level - a.level,
        name: (a, b) => a.name.localeCompare(b.name),
        dex: (a, b) => a.data.dex - b.data.dex,
      }[sort];
      const sorted = all.slice().sort(order);
      const shares = s.items.exp_share || 0;
      const slots = [];
      for (let i = 0; i < CONFIG.PARTY_SIZE; i++) {
        const m = s.party[i];
        slots.push(m
          ? `<button class="pc-slot filled" data-act="remove" data-uid="${m.uid}" title="Remove from party">
               ${portraitImg(m.species, m)}<small>Lv${m.level}</small>${i === 0 ? '<span class="lead-tag">LEAD</span>' : ''}</button>`
          : `<div class="pc-slot empty">+</div>`);
      }
      const card = (m) => {
        const inParty = s.party.indexOf(m);
        const hp = m.hp / m.maxHp;
        return `<div class="pc-card ${inParty >= 0 ? 'in' : ''}" data-act="toggle" data-uid="${m.uid}">
          ${inParty >= 0 ? `<span class="pc-badge">${inParty + 1}</span>` : ''}
          ${m.item ? `<span class="pc-item" title="${ITEMS[m.item].name}">${itemIcon(m.item)}</span>` : ''}
          ${portraitImg(m.species, m)}
          <b>${m.name}</b>${nameMarks(m)}
          <small>Lv ${m.level} ${m.types.map(t => `<i class="tdot" style="background:${TYPES[t].color}" title="${t}"></i>`).join('')}</small>
          <span class="bar"><span style="width:${hp * 100}%;background:${hpColor(hp)}"></span></span>
          <span class="pc-actions">
            <button class="btn xs" data-act="info" data-uid="${m.uid}">Info</button>
            <button class="btn xs" data-act="moves" data-uid="${m.uid}">Moves${m.learnableMoves().length ? ` <span class="dot-new">${m.learnableMoves().length}</span>` : ''}</button>
            ${m.item ? `<button class="btn xs" data-act="take" data-uid="${m.uid}">Take ${itemIcon(m.item)}</button>`
              : shares ? `<button class="btn xs" data-act="give" data-uid="${m.uid}">Give ${itemIcon('exp_share')}</button>` : ''}
          </span>
        </div>`;
      };
      const box = this.modal(`
        <div class="modal-head"><h2>PC Storage</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        <p class="muted small">Store Pokémon here and choose who travels with you. Heal at the nurse's counter.</p>
        <h3>Party (${s.party.length}/${CONFIG.PARTY_SIZE}) <small class="muted">— tap a slot to send it to storage</small></h3>
        <div class="pc-party">${slots.join('')}</div>
        <div class="pc-toolbar">
          <h3>All Pokémon (${all.length}) <small class="muted">— tap to add or remove from your party</small></h3>
          <div class="seg">${['party', 'level', 'dex', 'name'].map(k => `<button class="${k === sort ? 'on' : ''}" data-act="sort" data-sort="${k}">${{ party: 'Party first', level: 'Level', dex: 'Dex #', name: 'Name' }[k]}</button>`).join('')}</div>
        </div>
        ${shares ? `<p class="muted small">You have ${shares} ${itemIcon('exp_share')} Exp. Share to give.</p>` : ''}
        <div class="pc-grid">${sorted.map(card).join('')}</div>`, { cls: 'wide' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const mon = all.find(m => m.uid === b.dataset.uid);
        switch (b.dataset.act) {
          case 'close': this.closeModal(); this.updateWorldHud(game); return;
          case 'sort': this.openCenter(game, b.dataset.sort); return;
          case 'info': this.openSummary(game, mon, () => this.openCenter(game, sort)); return;
          case 'moves': this.openMoves(game, mon, () => this.openCenter(game, sort)); return;
          case 'give': this.giveItem(game, mon, 'exp_share'); break;
          case 'take': this.takeItem(game, mon); break;
          case 'remove':
          case 'toggle': {
            const i = s.party.indexOf(mon);
            if (i >= 0) {
              if (s.party.length === 1) { this.toast('You need at least one Pokémon with you.'); return; }
              s.party.splice(i, 1);
              s.box.push(mon);
            } else {
              if (s.party.length >= CONFIG.PARTY_SIZE) { this.toast('Party is full — tap a party slot to make room.'); return; }
              s.box.splice(s.box.indexOf(mon), 1);
              s.party.push(mon);
            }
            break;
          }
        }
        game.save();
        this.openCenter(game, sort);
      };
    },

    // ---------- Poke Mart ----------
    openMart(game) {
      const s = game.state;
      const box = this.modal(`
        <div class="modal-head"><h2>Poké Mart</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        <p>Wallet: <span class="pill gold">₽ ${s.money.toLocaleString()}</span> <small class="muted">Earn money by winning battles and catching Pokémon.</small></p>
        ${Object.entries(PG.POCKETS).map(([pocket, title]) => `<h3>${title}</h3>
        <div class="shop">${Object.entries(ITEMS).filter(([, it]) => it.pocket === pocket).map(([id, it]) => {
          const owned = ownedCount(s, id);
          const qtys = it.ball && id !== 'master_ball' ? [1, 5, 10] : [1];
          if (it.key && owned) return `<div class="shop-item"><span class="shop-icon">${itemIcon(id, 'large')}</span>
            <div class="shop-info"><b>${it.name}</b> <span class="pill gold">Owned</span><p>${it.desc}</p></div></div>`;
          return `<div class="shop-item">
            <span class="shop-icon">${itemIcon(id, 'large')}</span>
            <div class="shop-info"><b>${it.name}</b> <small class="muted">owned ×${owned}</small><p>${it.desc}</p></div>
            <div class="shop-buy">${qtys.map(q => `<button class="btn sm ${q === 1 ? 'primary' : ''}" data-act="buy" data-id="${id}" data-q="${q}" ${s.money < it.price * q ? 'disabled' : ''}>
              ${q > 1 ? `×${q} ` : ''}₽${(it.price * q).toLocaleString()}</button>`).join('')}</div>
          </div>`;
        }).join('')}</div>`).join('')}
        <p class="muted small">Give an Exp. Share from the Menu or at a Poké Center. Use medicine and Rare Candy from the Bag in the Menu.</p>`, { cls: 'wide' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { this.closeModal(); this.updateWorldHud(game); return; }
        if (b.dataset.act === 'buy') {
          const id = b.dataset.id, q = +b.dataset.q, cost = ITEMS[id].price * q;
          if (s.money < cost) return;
          s.money -= cost;
          PG.Audio.sfx('coin');
          if (ITEMS[id].ball) s.balls[id] = (s.balls[id] || 0) + q;
          else s.items[id] = (s.items[id] || 0) + q;
          this.toast(`Bought ${q > 1 ? q + '× ' : ''}${ITEMS[id].name}!`);
          if (ITEMS[id].key && id === 'bicycle') this.toast('Press C (or tap the Bicycle at the top) outside to ride it.');
          game.save();
          this.openMart(game);
        }
      };
    },

    // ---------- Move Relearner ----------
    // Shows current moves, every unlocked move that can be (re)learned, and what's coming at later levels.
    openMoves(game, mon, back) {
      const learnable = mon.learnableMoves();
      const upcoming = mon.upcomingMoves();
      const box = this.modal(`
        <div class="modal-head"><h2>${mon.name}'s moves</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        ${monCard(mon)}
        <h3>Current moves (${mon.moves.length}/${CONFIG.MAX_MOVES}) <small class="muted">— the order is the battle key: move 1 is on key 1, and so on</small></h3>
        <div class="move-list">${mon.moves.map((id, i) => `<div class="move-row"><span class="move-key">${i + 1}</span>${moveLine(id)}
          <span class="move-order">
            <button class="btn xs" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="Move up">▲</button>
            <button class="btn xs" data-act="down" data-i="${i}" ${i === mon.moves.length - 1 ? 'disabled' : ''} title="Move down">▼</button>
          </span>
          ${mon.moves.length > 1 ? `<button class="btn xs" data-act="forget" data-i="${i}">Forget</button>` : ''}</div>`).join('')}</div>
        <h3>Ready to learn (${learnable.length}) <small class="muted">— tap to teach</small></h3>
        <div class="move-list">${learnable.length ? learnable.map(id => `<button class="move-row pick-move" data-act="learn" data-move="${id}">${moveLine(id)}<span class="btn xs primary">Learn</span></button>`).join('')
          : '<p class="muted small">Nothing new right now. Level up to unlock more moves.</p>'}</div>
        <h3>Coming up</h3>
        <div class="move-list">${upcoming.length ? upcoming.map(u => `<div class="move-row locked">${moveLine(u.move)}<span class="pill">Lv ${u.level}</span></div>`).join('')
          : '<p class="muted small">No more level-up moves.</p>'}</div>`, { cls: 'wide' });
      box.onclick = async (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { this.closeModal(); if (back) back(); return; }
        if (b.dataset.act === 'up' || b.dataset.act === 'down') {
          // swap with the neighbour: this decides which battle key (1-4) uses the move
          const i = +b.dataset.i, j = b.dataset.act === 'up' ? i - 1 : i + 1;
          if (j < 0 || j >= mon.moves.length) return;
          [mon.moves[i], mon.moves[j]] = [mon.moves[j], mon.moves[i]];
        }
        if (b.dataset.act === 'forget') {
          const old = mon.moves.splice(+b.dataset.i, 1)[0];
          this.toast(`${mon.name} forgot ${MOVES[old].name}.`);
        }
        if (b.dataset.act === 'learn') {
          this.closeModal();
          await this.offerMove(mon, b.dataset.move);
        }
        game.save();
        this.openMoves(game, mon, back);
      };
    },

    // ---------- Pokedex ----------
    // Pokédex: completion stats plus a filterable grid of every species.
    openDex(game, back, filter) {
      const s = game.state;
      filter = filter || this.dexFilter || 'all';
      this.dexFilter = filter;
      const list = Object.entries(SPECIES).sort((a, b) => a[1].dex - b[1].dex);
      const st = PG.dexStats(s);
      // Pokédex chỉ lưu theo loài: loài được đánh dấu shiny khi đang có ít nhất một con shiny trong đội hoặc PC
      const shinyOwned = new Set([...s.party, ...s.box].filter(m => m.shiny).map(m => m.species));
      // loài -> đá Mega đang có con cầm đúng đá của nó
      const megaStone = new Map([...s.party, ...s.box].filter(m => m.megaForm()).map(m => [m.species, m.item]));
      const keep = {
        all: () => true,
        caught: (id) => s.caught.includes(id),
        seen: (id) => s.seen.includes(id) && !s.caught.includes(id),
        missing: (id) => !s.seen.includes(id),
        legendary: (id, sp) => sp.legendary,
        kanto: (id, sp) => sp.dex <= 151,
        johto: (id, sp) => sp.dex > 151,
      }[filter];
      const shown = list.filter(([id, sp]) => keep(id, sp));
      const box = this.modal(`
        <div class="modal-head"><h2>Pokédex</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        <div class="dex-stats">
          <div class="dex-stat big"><b>${st.caught}</b><span>/ ${st.total} caught</span></div>
          <div class="dex-stat"><b>${st.seen}</b><span>seen</span></div>
          <div class="dex-stat"><b>${st.total - st.seen}</b><span>never seen</span></div>
          <div class="dex-stat gold"><b>${st.legendCaught}/${st.legendTotal}</b><span>legendaries</span></div>
        </div>
        <div class="dex-progress"><i style="width:${(st.caught / st.total) * 100}%"></i><i class="seen" style="width:${((st.seen - st.caught) / st.total) * 100}%"></i>
          <span>${Math.round((st.caught / st.total) * 100)}% complete</span></div>
        <div class="seg dex-filter">${[['all', 'All'], ['caught', 'Caught'], ['seen', 'Seen'], ['missing', 'Missing'], ['kanto', 'Kanto'], ['johto', 'Johto'], ['legendary', '★ Legendary']]
          .map(([k, l]) => `<button class="${k === filter ? 'on' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('')}</div>
        <div class="dex-grid">${shown.map(([id, sp]) => {
          const caught = s.caught.includes(id), seen = s.seen.includes(id), shiny = shinyOwned.has(id), stone = megaStone.get(id);
          return `<div class="dex-card ${caught ? 'caught' : seen ? 'seen' : 'unknown'} ${sp.legendary ? 'legend' : ''}"${seen ? ` style="--c1:${TYPES[sp.types[0]].color}; --c2:${TYPES[sp.types[1] || sp.types[0]].color}"` : ''}>
            <small>#${String(sp.dex).padStart(3, '0')}${sp.legendary ? ' ★' : ''}</small>
            ${portraitImg(id, null, 'loading="lazy"')}
            <b${seen ? ` title="${sp.name}"` : ''}>${seen ? sp.name : '???'}</b>
            ${shiny || stone ? `<span class="dex-corner">${stone ? `<span title="${ITEMS[stone].name}">${itemIcon(stone)}</span>` : ''}${shiny ? `<span class="dex-shiny" title="Shiny">${SHINY_STAR}</span>` : ''}</span>` : ''}
            ${seen ? `<span class="dex-types" title="${sp.types.join(' / ')}">${sp.types.map(typeDot).join('')}</span>` : ''}
          </div>`;
        }).join('') || '<p class="muted">Nothing here yet.</p>'}</div>`, { cls: 'wide' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { this.closeModal(); if (back) back(); }
        if (b.dataset.act === 'filter') this.openDex(game, back, b.dataset.f);
      };
    },

    // ---------- gym ----------
    openGym(game, gymIndex) {
      const g = PG.gyms()[gymIndex];
      const s = game.state;
      const beaten = s.badges.includes(g.id);
      const healthy = s.party.filter(m => !m.fainted);
      const picked = healthy.slice(0, CONFIG.GYM_TEAM_SIZE).map(m => m.uid);
      const render = () => {
        const box = this.modal(`
          <div class="modal-head"><h2>${g.name}</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
          <p>Leader <b>${g.leader}</b> · ${typeBadge(g.type)} specialist ${beaten ? '· <span class="pill gold">Badge earned — rematch?</span>' : ''}</p>
          <div class="gym-team">${g.team.map(([id, lv]) => `<div class="mini">${portraitImg(id)}<small>${SPECIES[id].name} Lv${lv}</small></div>`).join('')}</div>
          <h3>Pick up to ${CONFIG.GYM_TEAM_SIZE} Pokémon (in order)</h3>
          <div class="list">${s.party.map(m => {
            const idx = picked.indexOf(m.uid);
            return `<button class="pick ${idx >= 0 ? 'on' : ''}" data-uid="${m.uid}" ${m.fainted ? 'disabled' : ''}>
              ${idx >= 0 ? `<span class="order">${idx + 1}</span>` : ''}${monCard(m)}</button>`;
          }).join('')}</div>
          <div class="row"><button class="btn primary" data-act="fight" ${picked.length ? '' : 'disabled'}>Battle ${g.leader}!</button></div>`, { cls: 'wide' });
        box.onclick = (ev) => {
          const p = ev.target.closest('.pick');
          if (p && !p.disabled) {
            const uid = p.dataset.uid;
            const i = picked.indexOf(uid);
            if (i >= 0) picked.splice(i, 1);
            else if (picked.length < CONFIG.GYM_TEAM_SIZE) picked.push(uid);
            render();
            return;
          }
          const b = ev.target.closest('[data-act]');
          if (!b) return;
          if (b.dataset.act === 'close') this.closeModal();
          if (b.dataset.act === 'fight' && picked.length) {
            this.closeModal();
            game.startGymBattle(gymIndex, picked.map(uid => s.party.find(m => m.uid === uid)));
          }
        };
      };
      if (!healthy.length) { this.toast('Your Pokémon need rest — visit a Poké Center first.'); return; }
      render();
    },

    // ---------- battle HUD ----------
    showBattleHud(battle) {
      $('#hud').classList.add('hidden');
      const hud = $('#battle-hud');
      hud.classList.remove('hidden');
      document.body.classList.toggle('stadium-battle', !!battle.stadium);   // toasts drop below the match-up banner
      hud.innerHTML = `
        <div class="bh-top">
          <div class="bh-card" id="bh-player"></div>
          <div class="bh-timer" id="bh-timer" role="timer" aria-label="Battle time">0:00</div>
          <div class="bh-card enemy" id="bh-enemy"></div>
        </div>
        <div class="bh-controls">
          <div class="bh-row">
            <div class="bh-bench" id="bh-bench"></div>
            <div class="bh-utils">
              <button class="btn act mega-btn hidden" data-a="mega" aria-label="Mega Evolve" title="Mega Evolve (X): once per battle, when your Pokémon holds its Mega Stone"><span class="mega-ico"></span><span class="bh-label">Mega</span> <kbd>X</kbd></button>
              ${battle.kind === 'wild' ? `<button class="btn act ball-btn" data-ball aria-label="Throw a ball, hold to change ball type" title="Throw a ball (Q). Hold to change ball type (B)"><img class="bicon" src="${ITEM_ICON_BASE}poke_ball.png" alt=""> <span class="bcount"></span> <kbd>Q</kbd><i class="cdfill"></i></button>` : ''}
              ${battle.pvp ? '<button class="btn act" data-a="run" aria-label="Give up" title="Give up (R)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg> <span class="bh-label">Give up</span> <kbd>R</kbd></button>' : ''}
              <button class="btn act bond-btn" data-a="bond" aria-label="Bond" title="Bond (G): fight as one and steer your Pokémon yourself. Off: it moves on its own and waits for your orders">◈ <span class="bond-label bh-label">Bond</span> <kbd>G</kbd></button>
            </div>
          </div>
          <div class="bh-moves" id="bh-moves"></div>
          <div class="bh-main">
            <button class="btn act ult-btn" data-a="ult" aria-label="Ultimate" title="Ultimate (U), needs a full meter"><i class="ultfill"></i><span>★ <span class="bh-label">Ultimate</span></span> <kbd>U</kbd></button>
            <button class="btn act" data-a="dodge" aria-label="Dodge" title="Dodge roll (Tab): you can't be hit while rolling">⤴ <span class="bh-label">Dodge</span> <kbd>Tab</kbd></button>
          </div>
        </div>`;
      hud.querySelectorAll('[data-a]').forEach(b => {
        b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); PG.Input.trigger(b.dataset.a); });
      });
      // Poké Ball: chạm để ném, nhấn giữ để đổi loại bóng (thay cho nút ⇅ riêng). Giữ con trỏ để nhả ngoài nút vẫn nhận pointerup.
      const ballBtn = hud.querySelector('.ball-btn');
      if (ballBtn) {
        let holdTimer = null;
        ballBtn.addEventListener('pointerdown', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          try { ballBtn.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
          holdTimer = setTimeout(() => { holdTimer = null; PG.Input.trigger('ballnext'); }, BALL_HOLD_MS);
        });
        ballBtn.addEventListener('pointerup', () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; PG.Input.trigger('ball'); } });
        ballBtn.addEventListener('pointercancel', () => { clearTimeout(holdTimer); holdTimer = null; });
      }
      // Đổi nhanh: chạm ảnh một con trong hàng là đổi luôn, trận không dừng chờ chọn như bảng đổi (phím E)
      $('#bh-bench').addEventListener('pointerdown', (ev) => {
        const b = ev.target.closest('[data-switch]');
        if (!b) return;
        ev.preventDefault(); ev.stopPropagation(); PG.Battle.requestSwitch(+b.dataset.switch);
      });
      hud.querySelectorAll('[data-hold]').forEach(b => this.holdButton(b, b.dataset.hold));
      this.battleRefs = { monUid: null, enemyUid: null };
      this.updateBattleHud(battle);
    },

    // Hàng đổi nhanh: mỗi con còn đánh được (trừ con đang ở sân) là một nút ảnh, vạch dưới là máu còn lại.
    // Không còn con nào để đổi thì hàng trống và CSS ẩn đi. Dựng lại khi con trên sân đổi (đổi, ngất, lên cấp).
    renderBench(battle) {
      const me = battle.me;
      $('#bh-bench').innerHTML = battle.teamOf(me.side).map((m, i) => m.fainted || m === me.mon ? '' :
        `<button class="btn bench-btn" data-switch="${i}" aria-label="Switch to ${escapeHtml(m.name)}" title="Switch to ${escapeHtml(m.name)} · HP ${m.hp}/${m.maxHp}">${portraitImg(m.species, m)}<i class="bench-hp" style="width:${(m.hp / m.maxHp) * 100}%"></i></button>`).join('');
    },

    renderMoveButtons(battle) {
      const wrap = $('#bh-moves');
      const mon = battle.me.mon;
      const keys = ['1', '2', '3', '4'];
      const foe = battle.foe.mon;
      wrap.innerHTML = mon.moves.map((id, i) => {
        const m = MOVES[id];
        const kind = KIND_LABEL[m.kind] || m.kind;
        const [kindIcon] = kind.split(' ');   // nút gọn chỉ hiện biểu tượng loại chiêu ("✊ Melee" → "✊"), chữ đầy đủ ở tooltip
        const extras = `${m.recharge ? ` · ⏳×${m.recharge}` : ''}${m.hazard ? (m.hazard.kind === 'poison' ? ' · ☠ pool' : ' · 🔥 ground') : ''}`;
        const typeText = `${m.power ? ' · ' : ''}${m.type}`;
        // tên hệ nằm riêng để màn nhỏ ẩn đi (màu nút đã cho biết hệ)
        const details = `${categoryIcon(m)}${m.power || ''}<span class="mv-type">${typeText}</span>${extras}`;
        return `<button class="move-btn" data-i="${i}" style="--c:${TYPES[m.type].color}" title="${m.name} · ${kind} · ${m.power || ''}${typeText}${extras}">
          <i class="cdfill"></i>
          <span class="mv-line"><b>${m.name}</b>${effBadge(m, foe)}<kbd>${keys[i]}</kbd></span>
          <span class="mv-line"><span class="mv-kind ${m.kind === 'melee' || m.kind === 'dash' ? 'contact' : ''}">${kindIcon}</span><small>${details}</small><span class="mv-pp"></span></span>
        </button>`;
      }).join('')
        // chưa đủ 4 chiêu thì chừa khung trống để lưới 2×2 luôn đầy, thẳng hàng với cột ★ ⤴
        + '<span class="move-empty" aria-hidden="true"></span>'.repeat(Math.max(0, CONFIG.MAX_MOVES - mon.moves.length));
      // tap to attack, hold to charge
      wrap.querySelectorAll('.move-btn').forEach(b => this.holdButton(b, 'move' + b.dataset.i));
    },

    // A button that acts like a held key (press on pointerdown, release on pointerup / leave).
    holdButton(b, action) {
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); try { b.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } PG.Input.press(action); });
      for (const evName of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(evName, () => PG.Input.release(action));
    },

    // Thẻ một bên ở góc màn hình, nổi thẳng trên sân (không khung nền): ảnh Pokémon vuông ở góc ngoài,
    // cạnh đó là tên lớn, hệ + chỉ số, thanh máu có số và các thanh phụ; hàng dưới là ảnh huấn luyện viên
    // thẳng dưới ảnh Pokémon, rồi hàng Poké Ball của đội và tên người cầm quân.
    fighterCard(battle, f) {
      const m = f.mon;
      const trainer = battle.trainers[f.side];
      const isWild = f.side === 'enemy' && battle.kind === 'wild';
      const wildLabel = battle.legendary ? '★ Legendary' : 'Wild';
      const ownerName = f.side === 'player' ? (battle.opts.playerName || 'You') : isWild ? wildLabel : battle.opts.gym.leader;
      return `
        <div class="bh-portrait" style="--type-color:${TYPES[m.types[0]].color}">
          ${portraitImg(m.species, m)}
        </div>
        <div class="bh-body">
          <div class="bh-name"><b>${m.name}</b>${nameMarks(m)}<span class="bh-lv">Lv${m.level}</span></div>
          <div class="bh-chips">${m.types.map(typeBadge).join('')}<span class="bh-status"></span></div>
          <div class="bar hp"><div class="hptrail"></div><div class="hpfill"></div><span class="hptext"></span></div>
          <div class="bar cd" title="Tired: the next move can be used when this bar is full"><div class="cdbar"></div></div>
          <div class="bar meter" title="Special meter: fills as you deal and take damage"><div class="meterfill"></div></div>
          ${f === battle.me && !battle.pvp ? '<div class="bar xp"><div class="xpfill"></div></div>' : ''}
        </div>
        ${trainer ? `<img class="bh-trainer-face" src="${PG.trainerUrl(trainer.key, true)}" alt="" onerror="this.style.visibility='hidden'">` : ''}
        <div class="bh-team">
          ${isWild ? '' : '<span class="bh-balls"></span>'}
          <b class="bh-owner">${escapeHtml(ownerName)}</b>
        </div>`;
    },

    updateBattleHud(battle) {
      const r = this.battleRefs;
      if (!r) return;
      // thẻ trái, nút chiêu và các thanh luôn là Pokémon của người cầm máy này (đấu với bạn: khách là bên 'enemy' của trận)
      const p = battle.me, e = battle.foe;
      // tiến hoá Mega đổi loài giữa trận: dựng lại thẻ cho đúng tên, hệ và chân dung mới
      if (r.monUid !== p.mon.uid || r.monLevel !== p.mon.level || r.monSpecies !== p.mon.species) {
        r.monUid = p.mon.uid; r.monLevel = p.mon.level; r.monSpecies = p.mon.species;
        $('#bh-player').innerHTML = this.fighterCard(battle, p);
        r.lastHp = null;
        this.renderMoveButtons(battle);
        this.renderBench(battle);
      }
      if (r.enemyUid !== e.mon.uid) {
        r.enemyUid = e.mon.uid;
        $('#bh-enemy').innerHTML = this.fighterCard(battle, e);
        r.lastHp = null;
        this.renderMoveButtons(battle);
      }
      for (const [f, id, team] of [[p, '#bh-player', battle.teamOf(p.side)], [e, '#bh-enemy', battle.teamOf(e.side)]]) {
        const card = $(id);
        const hp = Math.max(0, f.mon.hp / f.mon.maxHp);
        const fill = card.querySelector('.hpfill');
        fill.style.width = hp * 100 + '%';
        fill.style.background = hpColor(hp);
        // the trail lags behind (CSS transition delay) so the chunk just lost stays visible for a moment
        card.querySelector('.hptrail').style.width = hp * 100 + '%';
        const key = f.side;
        r.lastHp = r.lastHp || {};
        if (r.lastHp[key] !== undefined && f.mon.hp < r.lastHp[key]) {
          card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit');
        }
        r.lastHp[key] = f.mon.hp;
        card.classList.toggle('low', hp > 0 && hp <= 0.25);
        const chips = statusChips(f);
        const chipEl = card.querySelector('.bh-status');
        if (chipEl.dataset.k !== chips) { chipEl.dataset.k = chips; chipEl.innerHTML = chips; }
        const ballsEl = card.querySelector('.bh-balls');
        const balls = ballsEl ? teamBalls(team, f.mon) : '';
        if (ballsEl && ballsEl.dataset.k !== balls) { ballsEl.dataset.k = balls; ballsEl.innerHTML = balls; }
        card.querySelector('.hptext').textContent = `${f.mon.hp}/${f.mon.maxHp}`;
        card.querySelector('.cdbar').style.width = (f.cd > 0 ? (1 - f.cd / f.cdMax) : 1) * 100 + '%';
        card.querySelector('.cdbar').classList.toggle('ready', f.cd <= 0);
      }
      $('#battle-hud').classList.toggle('danger', !p.mon.fainted && p.mon.hp / p.mon.maxHp <= 0.25);
      // đồng hồ trận: thời gian đã đánh theo giờ của trận (tạm dừng thì đứng yên), tính từ lúc hết màn mở đầu VS
      if (r.fightStart == null && battle.introT <= 0) r.fightStart = battle.time;
      const secs = r.fightStart == null ? 0 : Math.floor(battle.time - r.fightStart);
      if (r.clock !== secs) { r.clock = secs; $('#bh-timer').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; }
      // đấu với bạn: trận đứng chờ khi lệnh của bạn chưa tới (mạng chậm, bạn chuyển sang app khác)
      $('#battle-hud').classList.toggle('pvp-waiting', !!battle.opts.lockstep && battle.opts.lockstep.isWaiting());
      for (const [f, id] of [[p, '#bh-player'], [e, '#bh-enemy']]) {
        const mf = document.querySelector(id + ' .meterfill');
        if (mf) { mf.style.width = f.meter + '%'; mf.classList.toggle('full', f.meter >= 100); }
      }
      const ub = document.querySelector('#battle-hud .ult-btn');
      if (ub) { ub.querySelector('.ultfill').style.width = p.meter + '%'; ub.classList.toggle('ready', p.meter >= 100); }
      const xf = document.querySelector('#bh-player .xpfill');
      if (xf) xf.style.width = p.mon.xpProgress() * 100 + '%';
      const cdPct = p.cd > 0 ? p.cd / p.cdMax : 0;
      document.querySelectorAll('#bh-moves .move-btn').forEach(b => {
        b.querySelector('.cdfill').style.height = cdPct * 100 + '%';
        b.classList.toggle('cooling', cdPct > 0);
        // chiêu đã ra lệnh, Pokémon đang áp sát hoặc chờ hết mệt để tung
        b.classList.toggle('queued', !!p.command && p.command.i === +b.dataset.i);
      });
      const megaBtn = document.querySelector('#battle-hud .mega-btn');
      if (megaBtn) {
        const canMega = battle.canMega();
        megaBtn.classList.toggle('hidden', !canMega);
        // icon đúng viên đá đang cầm; chỉ đổi khi đổi Pokémon hoặc đá
        if (canMega && megaBtn.dataset.item !== p.mon.item) { megaBtn.dataset.item = p.mon.item; megaBtn.querySelector('.mega-ico').innerHTML = itemIcon(p.mon.item); }
      }
      const bondBtn = document.querySelector('#battle-hud .bond-btn');
      if (bondBtn && bondBtn.classList.contains('on') !== battle.bond) {
        bondBtn.classList.toggle('on', battle.bond);
        bondBtn.querySelector('.bond-label').textContent = battle.bond ? 'Bond ON' : 'Bond';
      }
      const ballBtn = document.querySelector('#battle-hud .ball-btn');
      if (ballBtn) {
        ballBtn.querySelector('.cdfill').style.height = (battle.ballCd / CONFIG.BALL_COOLDOWN) * 100 + '%';
        const it = ITEMS[battle.ballType];
        // icon đúng loại bóng đang chọn; chỉ đổi khi đổi bóng để khỏi gán lại ảnh mỗi khung hình
        const ballIcon = ballBtn.querySelector('.bicon');
        if (ballIcon.dataset.ball !== battle.ballType) { ballIcon.dataset.ball = battle.ballType; ballIcon.src = `${ITEM_ICON_BASE}${battle.ballType}.png`; ballBtn.title = `Throw a ${it.name} (Q). Hold to change ball type (B)`; }
        ballBtn.querySelector('.bcount').textContent = `×${battle.opts.getBalls(battle.ballType)}`;
      }
      // PP left on each move button
      const pp = battle.ppOf(p.mon), struggling = battle.outOfPP(p.mon);
      document.querySelectorAll('#bh-moves .move-btn').forEach(b => {
        const id = p.mon.moves[+b.dataset.i];
        if (!id) return;
        const left = pp[id], max = PG.movePP(MOVES[id]);
        const el = b.querySelector('.mv-pp');
        const txt = struggling ? 'Struggle!' : `PP ${left}/${max}`;
        if (el.textContent !== txt) el.textContent = txt;
        b.classList.toggle('empty', !struggling && left <= 0);
        el.classList.toggle('low', struggling || left <= Math.ceil(max / 4));
      });
    },

    // ---------- Pokémon League tournament ----------
    openLeague(game) {
      const s = game.state, T = PG.Tournament, t = s.tournament;
      const debug = CONFIG.TOURNAMENT_DEBUG;
      const TEAM = CONFIG.TOURNAMENT_TEAM || 6;
      const badges = regionBadges(s);
      const close = () => { this.closeModal(); };
      const R = PG.region(), size = R.league.size, nRounds = T.roundNames(size).length;
      const head = `<div class="modal-head"><h2>${ribbonIcon()} ${R.leagueName}</h2><button class="btn" data-act="close" aria-label="Close">${uiIcon('close')}</button></div>
        ${debug ? '<p class="debug-note">Debug mode: repeat entries, retry after a loss and entry without badges are on (TOURNAMENT_DEBUG in js/data.js).</p>' : ''}`;
      const badgeRow = `<p>${PG.gyms().map(g => `<span class="pill ${s.badges.includes(g.id) ? 'gold' : ''}">${g.badge}</span>`).join(' ')}</p>`;

      // Not eligible yet
      if (!T.eligible(s)) {
        const box = this.modal(`${head}<p>Only trainers holding all <b>${PG.gyms().length} ${R.name} gym badges</b> may enter. You have <b>${badges}/${PG.gyms().length}</b>.</p>${badgeRow}`, { cls: 'wide' });
        box.querySelector('[data-act="close"]').onclick = close;
        return;
      }

      // No tournament yet, or a finished one: intro / results
      if (!t || t.status !== 'active') {
        let body = '';
        if (t && t.status === 'champion') body = `<div class="league-result champ">${ribbonIcon()} You are the ${R.leagueName} Champion!<small>Prize money won: ₽${t.prize.toLocaleString()}</small></div>`;
        else if (t && t.status === 'eliminated') {
          const ms = T.matchesOf(t, t.round), pm = ms.find(([a, b]) => a === 0 || b === 0);
          const by = t.entrants[pm[0] === 0 ? pm[1] : pm[0]];
          body = `<div class="league-result out">Knocked out in the ${T.roundName(t.round, t)} by ${by.title} ${by.name}.<small>Prize money won: ₽${t.prize.toLocaleString()}</small></div>`;
        }
        const canEnter = T.canEnter(s);
        const box = this.modal(`${head}${body}
          <p>${size} trainers, single elimination: win <b>${nRounds} matches</b> in a row to become Champion.${R.id === 2 ? ' <b>Your Kanto Pokémon may fight here too.</b>' : ''} Pick up to ${TEAM} Pokémon for each match. Opponents' teams are hidden, they level up and fight smarter every round, and from the quarter-finals they start with stat boosts. <b>Your team is fully healed after every match.</b>
          Prize money for every round you win, and a Master Ball for the Champion.</p>
          ${!debug ? `<p class="muted small">Lose and you start again from the Round of ${size} with a new bracket. Win it once and you are Champion for good.</p>` : ''}
          ${t ? this.bracketHtml(t) : ''}
          <div class="row">
            ${t && t.status === 'eliminated' && debug ? '<button class="btn" data-act="retry">↺ Continue (retry match)</button>' : ''}
            ${canEnter ? `<button class="btn primary" data-act="enter">${!t ? 'Enter the tournament' : t.status === 'eliminated' ? '↻ Try again from the start' : 'New tournament'}</button>` : (t ? '<span class="muted">You are the Champion! The League has no one left to challenge you.</span>' : '')}
          </div>`, { cls: 'wide' });
        box.onclick = (ev) => {
          const b = ev.target.closest('[data-act]');
          if (!b) return;
          if (b.dataset.act === 'close') close();
          if (b.dataset.act === 'enter') { T.create(s); game.save(); this.openLeague(game); }
          if (b.dataset.act === 'retry') { T.retry(t); for (const m of game.leaguePool()) m.heal(); game.save(); this.openLeague(game); }
        };
        return;
      }

      // Active: bracket + next match + team picker
      const pm = T.playerMatch(t), o = pm.opponent;
      const pool = game.leaguePool();
      const healthy = pool.filter(m => !m.fainted);
      const picked = this.leaguePicked && this.leaguePicked.every(uid => healthy.some(m => m.uid === uid))
        ? this.leaguePicked : healthy.slice(0, TEAM).map(m => m.uid);
      this.leaguePicked = picked;
      const render = () => {
        const box = this.modal(`${head}
          <div class="league-next">
            <div><small class="muted">${T.roundName(t.round, t)} · match ${pm.index + 1} · Stage: ${T.stage(t).icon} ${T.stage(t).name}</small>
              <h3>vs ${o.title} ${o.name} ${o.type ? typeBadge(o.type) : ''}</h3></div>
            <div class="gym-team hidden-team">${o.team.map(() => `<div class="mini secret"><span>?</span><small>Hidden</small></div>`).join('')}</div>
            <p class="muted small league-warn">Their ${o.team.length} Pokémon stay secret until the battle. Expect around Lv ${PG.Tournament.matchTeam(t, o)[0][1]}+ this round, and every round gets tougher.</p>
          </div>
          <h3>Pick up to ${TEAM} Pokémon (in order)</h3>
          <div class="list">${pool.map(m => {
            const idx = picked.indexOf(m.uid);
            const kanto = PG.currentRegion === 2 && !s.party.includes(m);
            return `<button class="pick ${idx >= 0 ? 'on' : ''}" data-uid="${m.uid}" ${m.fainted ? 'disabled' : ''}>
              ${idx >= 0 ? `<span class="order">${idx + 1}</span>` : ''}${kanto ? '<span class="region-tag">Kanto</span>' : ''}${monCard(m)}</button>`;
          }).join('')}</div>
          <div class="row"><button class="btn primary" data-act="fight" ${picked.length ? '' : 'disabled'}>Battle ${o.name}!</button>
            <button class="btn" data-act="close">Leave (progress is saved)</button></div>
          ${this.bracketHtml(t)}`, { cls: 'wide' });
        box.onclick = (ev) => {
          const p = ev.target.closest('.pick');
          if (p && !p.disabled) {
            const i = picked.indexOf(p.dataset.uid);
            if (i >= 0) picked.splice(i, 1);
            else if (picked.length < TEAM) picked.push(p.dataset.uid);
            render();
            return;
          }
          const b = ev.target.closest('[data-act]');
          if (!b) return;
          if (b.dataset.act === 'close') close();
          if (b.dataset.act === 'fight') {
            this.closeModal();
            game.startTournamentMatch(picked.map(uid => pool.find(m => m.uid === uid)));
          }
        };
      };
      render();
    },

    // The whole bracket: one column per round, the player's path in gold.
    bracketHtml(t) {
      const T = PG.Tournament;
      const name = (i) => i === undefined ? '' : i === 0 ? '<b>You</b>' : `${t.entrants[i].name}`;
      const cols = [];
      const size = t.size || 32, nR = T.rounds(t);
      for (let r = 0; r < nR; r++) {
        const slots = t.rounds[r];
        const matches = [];
        const n = (size >> r) / 2;
        for (let i = 0; i < n; i++) {
          const a = slots ? slots[i * 2] : undefined, b = slots ? slots[i * 2 + 1] : undefined;
          const w = t.winners[r] ? t.winners[r][i] : undefined;
          const you = a === 0 || b === 0;
          const cell = (x) => `<div class="bk-slot ${w !== undefined && w === x ? 'win' : w !== undefined ? 'lose' : ''} ${x === 0 ? 'me' : ''}">${x === undefined ? '—' : name(x)}</div>`;
          matches.push(`<div class="bk-match ${you ? 'mine' : ''}">${cell(a)}${cell(b)}</div>`);
        }
        cols.push(`<div class="bk-col ${r === t.round && t.status === 'active' ? 'now' : ''}"><div class="bk-title">${T.roundName(r, t)}<small>${T.stage(t, r).icon} ${T.stage(t, r).name}</small></div><div class="bk-list">${matches.join('')}</div></div>`);
      }
      const champ = t.status === 'champion' ? '<b>You</b>' : t.winners[nR - 1] && t.winners[nR - 1][0] !== undefined ? name(t.winners[nR - 1][0]) : '?';
      cols.push(`<div class="bk-col"><div class="bk-title">Champion</div><div class="bk-list"><div class="bk-match champ">${ribbonIcon()} ${champ}</div></div></div>`);
      return `<div class="bracket">${cols.join('')}</div>`;
    },

    // Pick a Pokemon to send out. forced = current one fainted (can't cancel).
    chooseFighter(party, current, forced, cb) {
      const box = this.modal(`
        <div class="modal-head"><h2>${forced ? 'Choose your next Pokémon' : 'Switch Pokémon'}</h2>
        ${forced ? '' : '<button class="btn" data-act="close" aria-label="Close">' + uiIcon('close') + '</button>'}</div>
        <div class="list">${party.map(m => `<button class="pick" data-uid="${m.uid}" ${m.fainted || m === current ? 'disabled' : ''}>${monCard(m)}</button>`).join('')}</div>`);
      box.onclick = (ev) => {
        const p = ev.target.closest('.pick');
        if (p && !p.disabled) { this.closeModal(); cb(party.find(m => m.uid === p.dataset.uid)); return; }
        if (ev.target.closest('[data-act="close"]')) { this.closeModal(); cb(null); }
      };
    },

    // ---------- XP, learning, evolution ----------
    queueXp(mon, amount) { this.xpQueue.push({ mon, amount }); },

    // Applies queued XP, shows the results screen, then walks through move-learning and evolution prompts.
    async processXp(game, headline, money) {
      const merged = new Map();
      for (const { mon, amount } of this.xpQueue) merged.set(mon, (merged.get(mon) || 0) + amount);
      this.xpQueue = [];
      if (!merged.size) { if (money) this.toast(`You got ₽${money}!`); game.save(); return; }
      const results = [];
      for (const [mon, amount] of merged) {
        const from = mon.level + mon.xpProgress();
        const events = mon.gainXp(amount);
        results.push({ mon, amount, from, to: mon.level + mon.xpProgress(), events });
      }
      await this.showXpResults(results, headline || 'Battle results', money);
      for (const { mon, events } of results) {
        for (const ev of events) {
          if (ev.type === 'level') PG.Audio.sfx('levelUp');
          else if (ev.type === 'learn') await this.offerMove(mon, ev.move);
          else if (ev.type === 'evolve') {
            const ok = await this.confirmEvolve(mon, ev.into);
            if (ok) await this.evolveMon(game, mon);
          }
        }
      }
      game.save();
    },

    // Post-battle screen: XP gained per Pokemon with bars that fill (and roll over on level-ups).
    showXpResults(results, headline, money) {
      return new Promise(res => {
        const box = this.modal(`
          <h2 class="center">${headline}</h2>
          ${money ? `<p class="center"><span class="pill gold">+ ₽${money.toLocaleString()}</span></p>` : ''}
          <div class="list">${results.map((r, i) => `
            <div class="xp-row" data-i="${i}">
              ${portraitImg(r.mon.species, r.mon)}
              <div class="xp-info">
                <div class="xp-head"><b>${r.mon.name}</b>${r.mon.item === 'exp_share' ? `<span class="share-tag">${itemIcon('exp_share')} Exp. Share</span>` : ''}<span class="lv">Lv ${Math.floor(r.from)}</span><span class="gain">+${r.amount.toLocaleString()} XP</span></div>
                <div class="bar xp big"><div></div></div>
                <div class="xp-foot"><span class="lvup"></span><small>${r.mon.xpToNext().toLocaleString()} XP to Lv ${r.mon.level + 1}</small></div>
                <div class="xp-moves">${r.events.filter(e => e.type === 'learn').map(e => `<span class="new-move">★ New move: ${MOVES[e.move].name}</span>`).join('')}
                  ${(() => { const n = r.mon.upcomingMoves()[0]; return n ? `<small class="muted">Next move: <b>${MOVES[n.move].name}</b> at Lv ${n.level}</small>` : ''; })()}</div>
              </div>
            </div>`).join('')}
          </div>
          <div class="row center"><button class="btn primary" data-enter>Continue <kbd>Enter</kbd></button></div>`);
        const rows = [...box.querySelectorAll('.xp-row')];
        const start = performance.now();
        let raf;
        const tick = (now) => {
          let done = true;
          results.forEach((r, i) => {
            const span = r.to - r.from;
            const dur = Math.min(2.2, Math.max(0.7, span * 0.9)) * 1000;
            const k = Math.min(1, (now - start) / dur);
            if (k < 1) done = false;
            const v = r.from + span * (1 - Math.pow(1 - k, 3));
            const lv = Math.floor(v + 1e-9);
            const row = rows[i];
            row.querySelector('.bar div').style.width = (k >= 1 ? r.to - Math.floor(r.to) : v - lv) * 100 + '%';
            row.querySelector('.lv').textContent = 'Lv ' + (k >= 1 ? r.mon.level : lv);
            const gained = (k >= 1 ? r.mon.level : lv) - Math.floor(r.from);
            if (gained > 0) {
              row.classList.add('leveled');
              row.querySelector('.lvup').textContent = `▲ Level up${gained > 1 ? ' ×' + gained : ''}!`;
            }
          });
          if (!done) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        box.querySelector('button').onclick = () => { cancelAnimationFrame(raf); this.closeModal(); res(); };
      });
    },

    message(text, speciesId) {
      return new Promise(res => {
        const box = this.modal(`
          ${speciesId ? portraitImg(speciesId, null, 'class="big"') : ''}
          <p class="center">${text}</p>
          <div class="row center"><button class="btn primary" data-enter>OK <kbd>Enter</kbd></button></div>`);
        box.querySelector('button').onclick = () => { this.closeModal(); res(); };
      });
    },

    async evolveMon(game, mon) {
      const before = mon.name;
      const offers = mon.evolve();
      game.state.stats.evolutions++;
      await this.message(`Congratulations! ${before} evolved into ${SPECIES[mon.species].name}!`, mon.species);
      for (const m of offers) await this.offerMove(mon, m);
    },

    confirmEvolve(mon, into) {
      return new Promise(res => {
        const box = this.modal(`
          <h2 class="center">What? ${mon.name} is evolving!</h2>
          <div class="evo">${portraitImg(mon.species, mon)}<span>➜</span>${portraitImg(into, mon, 'class="glow"')}</div>
          <p class="center">${SPECIES[mon.species].name} → <b>${SPECIES[into].name}</b></p>
          <div class="row center"><button class="btn primary" data-v="1">Evolve</button><button class="btn" data-v="0">Not now</button></div>`);
        box.querySelectorAll('button').forEach(b => b.onclick = () => { this.closeModal(); res(b.dataset.v === '1'); });
      });
    },

    // Learn a move: auto-add if there's room, otherwise the player replaces one or discards the new move.
    offerMove(mon, moveId) {
      if (mon.moves.includes(moveId)) return Promise.resolve();
      if (mon.tryLearn(moveId)) return this.message(`<b>${mon.name}</b> learned <b>${MOVES[moveId].name}</b>!<br>${moveLine(moveId)}`, mon.species);
      return new Promise(res => {
        const box = this.modal(`
          <h2>${mon.name} wants to learn ${MOVES[moveId].name}</h2>
          <p>New: ${moveLine(moveId)}</p>
          <p>${mon.name} already knows ${CONFIG.MAX_MOVES} moves. Pick one to forget, or discard the new move.</p>
          <div class="list">${mon.moves.map((id, i) => `<button class="pick" data-i="${i}">Forget ${moveLine(id)}</button>`).join('')}</div>
          <div class="row"><button class="btn danger" data-skip="1">Discard ${MOVES[moveId].name}</button></div>`);
        box.onclick = (ev) => {
          const p = ev.target.closest('.pick');
          if (p) {
            const old = mon.moves[+p.dataset.i];
            mon.replaceMove(+p.dataset.i, moveId);
            this.closeModal();
            this.toast(`${mon.name} forgot ${MOVES[old].name} and learned ${MOVES[moveId].name}!`);
            res();
          } else if (ev.target.closest('[data-skip]')) {
            this.closeModal();
            this.toast(`${mon.name} did not learn ${MOVES[moveId].name}.`);
            res();
          }
        };
      });
    },
  };

  // Keyboard: Enter / Space presses the pop-up's main button (marked data-enter), e.g. Continue after XP.
  // Runs before the game's own key handling so the same press doesn't also trigger something behind it.
  window.addEventListener('keydown', (e) => {
    if (!UI.modalOpen || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const btn = [...document.querySelectorAll('#modal-root [data-enter]')].pop();
    if (!btn || btn.disabled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    btn.click();
  }, true);

  // a small blip for every button press
  document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('button')) PG.Audio.sfx('click'); }, true);

  // hàm dựng HTML dùng chung cho các màn nằm ở file riêng (ui/trade-ui.js)
  UI.markup = { escapeHtml, portraitImg, itemIcon, nameMarks, typeBadge, uiIcon };

  PG.UI = UI;
})();
