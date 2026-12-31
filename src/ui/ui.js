// DOM overlays: HUDs, menus, prompts, toasts.
import { findMapHeightRatio, TRAINER_HEIGHT_M } from '../features/pokemon/size-rules.js';
import { findCardSceneLayout, findFigureShape } from '../features/trainer/card-scene-rules.js';

(function () {
  const { MOVES, SPECIES, TYPES, CONFIG, ITEMS } = PG;
  const regionBadges = (s) => PG.gyms().filter(g => s.badges.includes(g.id)).length;
  const $ = (sel) => document.querySelector(sel);
  const ITEM_ICON_BASE = `${import.meta.env.BASE_URL}assets/items/`;
  const LONG_PRESS_MS = 450;   // giữ ô Pokémon lâu chừng này thì mở trang chi tiết thay vì gọi ra / thu về
  const BADGES_PER_BOX = 8;    // số huy hiệu trong một hộp trên Thẻ HLV, như hộp 8 huy hiệu của mỗi vùng trong game
  // icon 32×32 viền đậm cho các mục của Menu (tools/import-ui-icons.mjs, lấy từ menu của PokéCatch Online);
  // bag.png và options.png vẽ riêng cho game theo cùng phong cách vì PokéCatch không có
  const MENU_ICON_BASE = `${import.meta.env.BASE_URL}assets/icons/menu/`;

  // Icon vật phẩm (ảnh 30×30 từ tools/import-item-icons.mjs); size: 'inline' trong dòng chữ, 'large' ở cửa hàng
  // card trang chi tiết dùng bản động (lưới khung <id>.webp + <id>.json) của cùng ảnh chân dung (tools/import-pokemon-portraits.mjs):
  // bắt đầu bằng ảnh trong suốt, PG.animatePortraitImg (battle-sprites.js) đổi src theo từng khung; lỗi thì về ảnh tĩnh
  const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  function animatedPortraitImg(speciesId, mon) {
    const still = PG.portraitUrl(speciesId, mon);
    return `<img class="animated" src="${BLANK_IMG}" alt="" onload="PG.animatePortraitImg(this, '${still.replace(/\.png$/, '')}', '${still}')">`;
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
    // tên file icon theo tên tiếng Anh, chữ hiện ra thì dịch
    const label = CATEGORY_LABELS[category];
    return `<img class="cat-ico" src="${ICON_BASE}categories/${category.toLowerCase()}.png" alt="${label}" title="${label}">`;
  }
  function ribbonIcon() {
    return `<img class="ribbon-ico" src="${ICON_BASE}champion-ribbon.png" alt="">`;
  }
  // Thời tiết ngoài trời trên HUD (weather-rules.js)
  const WEATHER_HUD = {
    sun: { icon: '🔆', label: PG.t('Harsh sun') }, rain: { icon: '🌧️', label: PG.t('Rain') }, storm: { icon: '⛈️', label: PG.t('Storm') },
    snow: { icon: '🌨️', label: PG.t('Snow') }, sandstorm: { icon: '🌪️', label: PG.t('Sandstorm') }, fog: { icon: '🌫️', label: PG.t('Fog') },
  };
  // Báo nơi chốn mới (announceArea): chờ ở nơi mới chừng này rồi ô nơi chốn mới sáng lên, sáng chừng này lâu
  const AREA_BANNER_DELAY_MS = 900, AREA_BANNER_MS = 2400;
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
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
    download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    talk: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'user-x': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="17" x2="22" y1="8" y2="13"/><line x1="22" x2="17" y1="8" y2="13"/>',
    wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
    languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  };
  // Ngôi sao 4 cánh cạnh cong: biểu tượng shiny như trong game gốc. Vẽ SVG để máy nào cũng hiện giống nhau, không phụ thuộc font của ký tự ✦
  const SHINY_STAR = '<svg class="star4" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M12 0C12.9 7.2 16.8 11.1 24 12C16.8 12.9 12.9 16.8 12 24C11.1 16.8 7.2 12.9 0 12C7.2 11.1 11.1 7.2 12 0Z"/><path fill="#fff" opacity=".6" d="M12 6C12.4 9.6 14.4 11.6 18 12C14.4 12.4 12.4 14.4 12 18C11.6 14.4 9.6 12.4 6 12C9.6 11.6 11.6 9.6 12 6Z"/></svg>';

  function uiIcon(name) {
    return `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICONS[name]}</svg>`;
  }
  // Nút chọn ngôn ngữ; mỗi nút mang data-act="language"
  function languageToggle() {
    const buttons = Object.entries(PG.LANGUAGES).map(([lang, label]) =>
      `<button class="${lang === PG.lang ? 'on' : ''}" data-act="language" data-lang="${lang}" lang="${lang}">${label}</button>`).join('');
    return `<div class="tcard-toggle" role="group" aria-label="${PG.t('Language')}">${buttons}</div>`;
  }
  // Ngôn ngữ và âm thanh, dùng chung cho tab Options của Menu và nút cài đặt ở màn tiêu đề.
  // Nơi dùng tự xử lý data-act="language" / "sound" (gọi setSoundOn) và gọi bindVolumeSliders cho hai thanh âm lượng
  function languageAndSoundPanels() {
    const soundButtons = [[false, PG.t('Off')], [true, PG.t('On')]].map(([on, label]) => {
      const pressed = PG.Audio.settings.muted !== on;
      return `<button class="${pressed ? 'on' : ''}" data-act="sound" data-on="${on}" aria-pressed="${pressed}">${label}</button>`;
    }).join('');
    return `
      <div class="sound-panel">
        <h4>${uiIcon('languages')} ${PG.t('Language')}</h4>
        ${languageToggle()}
      </div>
      <div class="sound-panel">
        <h4>${itemIcon('gb_sounds')} ${PG.t('Sound')}</h4>
        <div class="tcard-toggle" role="group" aria-label="${PG.t('Sound')}">${soundButtons}</div>
        <label>${PG.t('Music')} <input type="range" min="0" max="1" step="0.05" data-vol="music" value="${PG.Audio.settings.music}"></label>
        <label>${PG.t('Effects')} <input type="range" min="0" max="1" step="0.05" data-vol="sfx" value="${PG.Audio.settings.sfx}"></label>
      </div>`;
  }
  function setSoundOn(on) {
    if (on === PG.Audio.settings.muted) PG.Audio.toggleMute();
  }
  function bindVolumeSliders(box) {
    box.querySelectorAll('[data-vol]').forEach(r => r.addEventListener('input', () => { PG.Audio.set(r.dataset.vol, +r.value); if (r.dataset.vol === 'sfx') PG.Audio.sfx('click'); }));
  }
  // Logo "PIXELM●N" với Poké Ball thay chữ O; aria-label giữ tên đầy đủ cho trình đọc màn hình
  function gameLogo(subtitle) {
    return `<h1 class="logo" aria-label="Pixelmon ${subtitle}"><span class="logo-word"><span>Pixelm</span><i class="logo-o"></i><span>n</span></span><span class="logo-sub">${subtitle}</span></h1>`;
  }
  // Chữ G 4 màu theo hướng dẫn thương hiệu của Google cho nút đăng nhập, giữ nguyên màu và tỉ lệ
  const GOOGLE_LOGO = `<svg class="google-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  // icon đại diện mỗi ngăn túi (PG.POCKETS) cho hàng tab ở Poké Mart
  const POCKET_ICONS = { balls: 'poke_ball', medicine: 'potion', berries: 'oran_berry', items: 'thunder_stone', battle: 'life_orb', training: 'protein', mega: 'charizardite_x', z: 'firium_z', tms: 'tm_normal', key: 'bicycle' };
  function itemIcon(id, size = 'inline') {
    // đĩa TM dùng chung hình theo hệ (ITEMS[id].icon)
    return `<img class="item-icon ${size}" src="${ITEM_ICON_BASE}${(ITEMS[id] && ITEMS[id].icon) || id}.png" alt="">`;
  }
  function menuIcon(name) {
    return `<img class="item-icon inline menu-icon" src="${MENU_ICON_BASE}${name}.png" alt="">`;
  }
  // Mặt trainer trong khung avatar (mặc định là khung đang đeo); khung vẽ bằng CSS theo class frame-<id>, cỡ đặt bằng --size.
  // Khung pixel (frame.pixel) vẽ bằng .tr-face; CSS riêng của khung nằm ở public/assets/frames/, chỉ tải khi khung hiện ra lần đầu.
  function trainerAvatar(s, frame = PG.TrainerCard.equipped(s)) {
    const faceImage = (url) => (s.trainer ? `<img class="avatar-face" src="${url}" alt="">` : '');
    const title = PG.t('{frame} frame', { frame: frame.name });
    if (frame.pixel) {
      loadPixelFrameCss(frame.pixel);
      return `<span class="avatar tr-face" data-frame="${frame.pixel}" title="${title}">${faceImage(PG.trainerClearFaceUrl(s.trainer))}<i class="fr"></i></span>`;
    }
    return `<span class="avatar frame-${frame.id}" title="${title}">${faceImage(PG.trainerUrl(s.trainer, true))}</span>`;
  }
  // Hình trong một khung của ảnh (card-scene-rules.js findFigureShape); ảnh trống thì null.
  // Ảnh sheet chia frameCount khung xếp ngang, đo khung frameIndex.
  const figureShapes = new Map();
  function measureFigure(image, frameCount = 1, frameIndex = 0) {
    const key = `${image.currentSrc}#${frameIndex}/${frameCount}`;
    if (figureShapes.has(key)) return figureShapes.get(key);
    const width = Math.floor(image.naturalWidth / frameCount), height = image.naturalHeight;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
    context.drawImage(image, frameIndex * width, 0, width, height, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    const shape = findFigureShape((x, y) => pixels[(y * width + x) * 4 + 3] > 0, width, height);
    figureShapes.set(key, shape);
    return shape;
  }
  // sheet đi bộ của HLV không có ảnh toàn thân: 12 khung xếp ngang, Thẻ HLV hiện khung 6 (đứng nhìn xuống), xem .tcard-trainer trong main.css
  const WALK_SHEET_FRAMES = 12;
  const WALK_SHEET_SHOWN_FRAME = 6;

  // Mặt trước Thẻ HLV: đặt HLV và Pokémon bạn đồng hành theo card-scene-rules.js (to nhỏ theo chiều cao thật, Pokémon lớn đứng sau lưng).
  // Chạy khi cả hai ảnh đã tải và mỗi lần cảnh đổi cỡ (xoay máy); trước đó hai hình ẩn đi để không thấy chúng nhảy chỗ.
  // Đo không được (ảnh lỗi, ảnh trống) thì hiện theo vị trí CSS sẵn có.
  // partnerSides: bên đứng người chơi chọn, { front, behind } là 'left' hoặc 'right'; Pokémon bên trái được lật cho quay mặt vào HLV
  function placeCardScene(hero, lead, partnerSides) {
    const trainerBox = hero.querySelector('.tcard-art, .tcard-trainer');
    const partner = hero.querySelector('.tcard-partner');
    const trainerImage = trainerBox && (trainerBox.tagName === 'IMG' ? trainerBox : trainerBox.querySelector('img'));
    if (!trainerImage || !partner) {
      hero.classList.add('scene-ready');
      return;
    }
    const isWalkSheet = trainerImage !== trainerBox;
    const heightRatio = findMapHeightRatio(PG.SPECIES_HEIGHT_M[lead.species] ?? TRAINER_HEIGHT_M);
    // to hơn người thì đứng sau (card-scene-rules.js)
    const isPartnerOnLeft = partnerSides[heightRatio > 1 ? 'behind' : 'front'] === 'left';
    const showWithCss = () => hero.classList.add('scene-ready');
    const layoutScene = () => {
      if (!hero.isConnected) {
        resizeObserver.disconnect();
        return;
      }
      if (!trainerImage.complete || !partner.complete) return;
      const trainerFigure = trainerImage.naturalWidth && measureFigure(trainerImage, isWalkSheet ? WALK_SHEET_FRAMES : 1, isWalkSheet ? WALK_SHEET_SHOWN_FRAME : 0);
      const partnerFigure = partner.naturalWidth && measureFigure(partner);
      if (!trainerFigure || !partnerFigure) {
        showWithCss();
        return;
      }
      // đo ô ảnh HLV theo cỡ CSS gốc, bỏ cỡ đã đặt ở lần trước
      trainerBox.removeAttribute('style');
      partner.removeAttribute('style');
      const layout = findCardSceneLayout({
        sceneWidth: hero.clientWidth, sceneHeight: hero.clientHeight,
        trainerBottom: parseFloat(getComputedStyle(trainerBox).bottom),
        trainerWidth: trainerBox.offsetWidth, trainerHeight: trainerBox.offsetHeight,
        trainerFigure, partnerFigure, heightRatio, isPartnerOnLeft,
      });
      Object.assign(trainerBox.style, { left: `${layout.trainerLeft}px`, width: `${layout.trainerWidth}px`, transform: 'none', zIndex: layout.isPartnerBehind ? 2 : 1 });
      Object.assign(partner.style, {
        left: `${layout.partnerLeft}px`, right: 'auto', bottom: `${layout.partnerBottom}px`,
        width: `${layout.partnerSize}px`, height: `${layout.partnerSize}px`, zIndex: layout.isPartnerBehind ? 1 : 2,
        transform: isPartnerOnLeft ? 'scaleX(-1)' : 'none',
      });
      hero.classList.add('scene-ready');
    };
    const resizeObserver = new ResizeObserver(layoutScene);
    resizeObserver.observe(hero);
    trainerImage.addEventListener('load', layoutScene);
    partner.addEventListener('load', layoutScene);
    trainerImage.addEventListener('error', showWithCss);
    partner.addEventListener('error', showWithCss);
  }

  const PIXEL_FRAME_CSS_BASE = `${import.meta.env.BASE_URL}assets/frames/`;
  // ảnh nền cảnh Thẻ HLV (tools/import-card-backgrounds.mjs)
  const CARD_BACKGROUND_BASE = `${import.meta.env.BASE_URL}assets/backgrounds/`;
  const loadedPixelFrames = new Set();
  function loadPixelFrameCss(pixelId) {
    if (loadedPixelFrames.has(pixelId)) return;
    loadedPixelFrames.add(pixelId);
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${PIXEL_FRAME_CSS_BASE}${pixelId}.css` }));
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

  function typeBadge(t) {
    return `<span class="type" style="background:${TYPES[t].color}">${typeIcon(t)}${TYPES[t].name}</span>`;
  }

  // tên kiểu chiêu đã dịch; KIND_LABEL giữ dạng "ký hiệu + tên" vì nút chiêu tách ký hiệu ra bằng split(' ')
  const KIND_NAMES = {
    melee: PG.t('Melee'), dash: PG.t('Dash'), projectile: PG.t('Ranged'), area: PG.t('Area'), strike: PG.t('Strike'),
    buff: PG.t('Buff'), debuff: PG.t('Debuff'), heal: PG.t('Heal'), protect: PG.t('Protect'), weather: PG.t('Weather'), none: PG.t('None'),
  };
  const KIND_SYMBOLS = { melee: '✊', dash: '➶', projectile: '➹', area: '◎', strike: '⊙', buff: '▲', debuff: '▼', heal: '✚', protect: '⬡', weather: '☁', none: '·' };
  const KIND_LABEL = Object.fromEntries(Object.keys(KIND_SYMBOLS).map(kind => [kind, `${KIND_SYMBOLS[kind]} ${KIND_NAMES[kind]}`]));

  // loại chiêu như bản gốc: chiêu không gây sát thương là Status
  function moveCategory(m) { return !m.power ? 'Status' : m.special ? 'Special' : 'Physical'; }
  const CATEGORY_LABELS = { Physical: PG.t('Physical'), Special: PG.t('Special'), Status: PG.t('Status') };

  function moveLine(id) {
    const m = MOVES[id];
    const power = m.power ? PG.t('{power} pow', { power: m.power }) : KIND_NAMES[m.kind] || m.kind;
    return `<span class="move-chip" style="border-color:${TYPES[m.type].color}">
      <b>${m.name}</b><small>${TYPES[m.type].name} · ${categoryIcon(m)} ${power} · ${KIND_LABEL[m.kind] || m.kind}${m.recharge ? ` · ⏳ ${PG.t('{times}× cooldown', { times: m.recharge })}` : ''}</small></span>`;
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
  // Dạng đầu của họ tiến hoá chứa loài này: đi ngược lên loài có nhánh tiến hoá thành nó
  function evolutionRoot(speciesId) {
    const previous = id => Object.keys(SPECIES).find(other => (SPECIES[other].evolutions || []).some(evolution => evolution.into === id));
    let first = speciesId;
    while (previous(first)) first = previous(first);
    return first;
  }
  // Điều kiện phụ của một nhánh tiến hoá: [ký hiệu, tên đầy đủ cho title]
  function evolutionConditions({ friendship, moveType, time, gender, atkVsDef, natures, extra }) {
    return [
      friendship && ['♥', PG.t('Friendship')],
      moveType && [typeIcon(moveType), PG.t('Knows a {type}-type move', { type: TYPES[moveType].name })],
      time && ({ day: ['☀️', PG.t('Day')], dusk: ['🌇', PG.t('Dusk')] }[time] || ['🌙', PG.t('Night')]),
      gender && (gender === 'male' ? ['♂', PG.t('Male')] : ['♀', PG.t('Female')]),
      atkVsDef !== undefined && ATTACK_VS_DEFENSE[atkVsDef],
      natures && ['☯', PG.t('Nature: {natures}', { natures: natures.map(id => PG.NATURES[id].name).join(', ') })],
      extra && ['+◓', PG.t('Appears too, with a free party slot and a Poké Ball')],
    ].filter(Boolean);
  }
  // Tyrogue: dấu của Tấn công - Phòng thủ -> [ký hiệu, tên đầy đủ]
  const ATTACK_VS_DEFENSE = {
    1: ['Atk&gt;Def', PG.t('Attack higher than Defense')],
    '-1': ['Atk&lt;Def', PG.t('Attack lower than Defense')],
    0: ['Atk=Def', PG.t('Attack equal to Defense')],
  };
  // Cả họ tiến hoá của lineSpecies (trang chi tiết Pokémon và Pokédex): lineSpecies sáng viền, loài chưa gặp (known(id) sai)
  // hiện bóng đen và ???. Dòng một nhánh nằm trên một hàng; loài nhiều nhánh xếp mỗi nhánh một hàng, bước tiến hoá chung một cột
  // để các loài sau thẳng hàng.
  function evolutionLine(lineSpecies, known) {
    // bước tiến hoá: vật phẩm cần dùng hoặc cấp, kèm ký hiệu điều kiện phụ (title ghi đủ chữ)
    const evolutionStep = (evolution) => {
      const { level } = evolution;
      // nhánh dùng món nào trong nhiều món cũng được (kẹo của Milcery): hiện món đầu và số món còn lại, title ghi đủ tên
      const items = evolution.items || (evolution.item ? [evolution.item] : []), item = items[0];
      const conditions = evolutionConditions(evolution);
      const label = first => [first, ...conditions.map(([mark]) => mark)].filter(Boolean).join(' ');
      const title = first => [first, ...conditions.map(([, name]) => name)].filter(Boolean).join(' · ');
      return item
        ? `<div class="pd-evo-step item" title="${title(PG.t('Use a {item}', { item: items.map(id => ITEMS[id].name).join(' / ') }))}">${itemIcon(item, 'large')}<small>${label(ITEMS[item].name + (items.length > 1 ? ` +${items.length - 1}` : ''))}</small></div>`
        : `<div class="pd-evo-step" title="${title(level && `Lv ${level}`)}"><span>➜</span><small>${label(level && `Lv ${level}`)}</small></div>`;
    };
    const evolutionStage = id => `
      <div class="pd-evo-stage ${id === lineSpecies ? 'on' : ''} ${known(id) ? '' : 'unknown'}">
        ${portraitImg(id)}<b>${known(id) ? SPECIES[id].name : '???'}</b><small>#${String(SPECIES[id].dex).padStart(3, '0')}</small>
      </div>`;
    // loài nhiều nhánh: dòng "tiến hoá theo 1 trong n hướng" (chỉ hiện khi xếp dọc) rồi mỗi nhánh một khung, để các nhánh
    // đọc ra là các lựa chọn ngang hàng chứ không phải các cấp nối tiếp nhau
    const evolutionTree = (id) => {
      const evolutions = SPECIES[id].evolutions || [];
      return evolutionStage(id) + (evolutions.length > 1
        ? `<div class="pd-evo-step pd-evo-split"><span>➜</span><small>${PG.t('Evolves one of {count} ways', { count: evolutions.length })}</small></div>
          <div class="pd-evo-branches">${evolutions.map(evolution => `<div class="pd-evo-branch">${evolutionStep(evolution)}<div class="pd-evo-line">${evolutionTree(evolution.into)}</div></div>`).join('')}</div>`
        : evolutions.map(evolution => evolutionStep(evolution) + evolutionTree(evolution.into)).join(''));
    };
    const rootId = evolutionRoot(lineSpecies);
    return SPECIES[rootId].evolutions ? evolutionTree(rootId) : `<p class="muted small">${PG.t('This Pokémon does not evolve.')}</p>`;
  }
  // bóng chứa con đi kèm khi tiến hoá (Shedinja), lấy từ túi
  const EXTRA_EVOLUTION_BALL = 'poke_ball';
  const STAT_NAMES = { hp: 'HP', atk: PG.t('Attack'), def: PG.t('Defense'), spAtk: PG.t('Sp. Atk'), spDef: PG.t('Sp. Def'), spd: PG.t('Speed') };
  // tầm của chiêu theo cách nó chạy trong battle-engine.js, ghi bằng chữ vì khoảng cách px không có nghĩa với người chơi
  const MOVE_REACH = { melee: PG.t('Short'), dash: PG.t('Charge'), projectile: PG.t('Long'), strike: PG.t('Long'), area: PG.t('Around'), buff: PG.t('Self'), heal: PG.t('Self'), protect: PG.t('Self'), weather: PG.t('Whole field'), debuff: PG.t('Foe'), none: '—' };
  const MULTIPLIER_LABEL = { 4: '×4', 2: '×2', 0.5: '×½', 0.25: '×¼', 0: '×0' };

  // Đổi chỉ số kèm đòn: các chỉ số đổi cùng số bậc gộp một câu (Close Combat: "Defense, Sp. Def")
  function statChangeLines(effect, whose) {
    if (!effect) return [];
    const byStages = {};
    for (const [stat, stages] of Object.entries(effect.boosts)) (byStages[stages] = byStages[stages] || []).push(STAT_NAMES[stat]);
    const chance = Math.round(effect.chance * 100);
    return Object.entries(byStages).map(([stages, names]) => {
      const values = { stat: names.join(', '), stages: Math.abs(stages), chance };
      if (whose === 'target') return chance < 100 ? PG.t("{chance}% chance to lower the target's {stat} by {stages}.", values) : PG.t("Lowers the target's {stat} by {stages}.", values);
      if (stages > 0) return chance < 100 ? PG.t("{chance}% chance to raise the user's {stat} by {stages}.", values) : PG.t("Raises the user's {stat} by {stages}.", values);
      return PG.t("Lowers the user's {stat} by {stages}.", values);
    });
  }

  // Mô tả chiêu ghép từ chính dữ liệu chiêu (game-data.js), để chiêu mới tự có mô tả
  function moveDetails(m) {
    const lines = [{
      melee: PG.t('Hits right in front of the user, leaping in if the target is a little too far.'),
      dash: PG.t('Charges at the target and hits on contact.'),
      projectile: m.homing ? PG.t('Fires a shot that homes in on the target.') : PG.t("Fires at the target's position, so it can be dodged."),
      area: PG.t('Bursts all around the user.'),
      strike: PG.t('Marks the ground under the target and lands {seconds}s later, so it can be dodged.', { seconds: m.delay }),
      buff: Object.entries(m.boosts || {}).map(([stat, stages]) => stages > 0
        ? PG.t("Raises the user's {stat} by {stages}.", { stat: STAT_NAMES[stat], stages })
        : PG.t("Lowers the user's {stat} by {stages}.", { stat: STAT_NAMES[stat], stages: -stages })).join(' '),
      debuff: Object.entries(m.boosts || {}).map(([stat, stages]) => PG.t("Lowers the target's {stat} by {stages}.", { stat: STAT_NAMES[stat], stages: -stages })).join(' '),
      heal: PG.t("Restores {percent}% of the user's max HP.", { percent: Math.round(m.amount * 100) }),
      weather: m.weather && {
        rain: PG.t('Makes it rain for 18s: Water-type moves hit 50% harder and Fire-type moves half as hard.'),
        sun: PG.t('Makes the sun blaze for 18s: Fire-type moves hit 50% harder and Water-type moves half as hard.'),
        sand: PG.t('Whips up a sandstorm for 18s: every 3s it hurts all but Rock, Ground and Steel types, and Rock types take less from special moves.'),
        hail: PG.t('Makes it hail for 18s: every 3s it hurts all but Ice types.'),
      }[m.weather],
      protect: PG.t('Blocks every attack for 1s. Then it needs 7s before it works again, 3s more after each further use; switching out resets this.'),
      none: PG.t('Does nothing at all.'),
    }[m.kind]];
    // Morning Sun, Synthesis, Moonlight hồi theo giờ và thời tiết (TIME_HEALS trong battle-engine.js)
    const healTime = { morning_sun: PG.t('Heals more at dawn.'), synthesis: PG.t('Heals more during the day.'), moonlight: PG.t('Heals more at dusk and at night.') }[m.id];
    if (healTime) lines.push(healTime, PG.t('Heals more in harsh sun, less in rain, sandstorm or hail.'));
    if (m.count > 1) lines.push(PG.t('Fires {count} shots at once.', { count: m.count }));
    if (m.drain) lines.push(PG.t('Heals the user by {percent}% of the damage dealt.', { percent: Math.round(m.drain * 100) }));
    if (m.recoil) lines.push(PG.t('The user takes {percent}% of the damage dealt.', { percent: Math.round(m.recoil * 100) }));
    if (m.status) {
      const chance = { chance: Math.round(m.status.chance * 100) };
      lines.push({
        poison: m.status.toxic ? PG.t('{chance}% chance to badly poison the target.', chance) : PG.t('{chance}% chance to poison the target.', chance),
        burn: PG.t('{chance}% chance to burn the target.', chance),
        freeze: PG.t('{chance}% chance to freeze the target.', chance),
        paralysis: PG.t('{chance}% chance to paralyze the target.', chance),
        sleep: PG.t('{chance}% chance to put the target to sleep.', chance),
        confusion: PG.t('{chance}% chance to confuse the target.', chance),
      }[m.status.kind]);
    }
    if (m.flinch) lines.push(PG.t('{chance}% chance to make the target flinch.', { chance: Math.round(m.flinch * 100) }));
    lines.push(...statChangeLines(m.foeStats, 'target'), ...statChangeLines(m.selfStats, 'user'));
    if (m.powder) lines.push(PG.t('Grass-type Pokémon are immune.'));
    if (m.critRatio) lines.push(m.critRatio >= 20 ? PG.t('Always lands a critical hit.') : PG.t('High chance of a critical hit.'));
    if (m.hazard) {
      const seconds = { seconds: m.hazard.dur };
      lines.push(m.hazard.kind === 'poison' ? PG.t('Leaves a poison pool on the ground for {seconds}s.', seconds) : PG.t('Leaves a patch of fire on the ground for {seconds}s.', seconds));
    }
    if (m.kind === 'melee' || m.kind === 'dash') lines.push(PG.t('Contact move: shorter cooldown, and it staggers the target.'));
    if (m.recharge) lines.push(PG.t('Heavy move: cooldown ×{times}.', { times: m.recharge }));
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
    return `<svg class="pd-hex" viewBox="0 0 180 176" style="--c:${color}" role="img" aria-label="${PG.t('Stats: {list}', { list: HEX_STATS.map(([key, label]) => `${label} ${statValue(mon, key)}`).join(', ') })}">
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
      : `<span class="muted small">${PG.t('None')}</span>`;
    // tương sinh: hệ bị ít nhất một hệ của chính con này đánh ×2 trở lên
    const strong = Object.keys(TYPES).map(t => [t, Math.max(...types.map(own => PG.effectiveness(own, [t])))]).filter(([, e]) => e > 1);
    return [
      ['weak', PG.t('Weak to'), relations.filter(([, e]) => e > 1).sort((a, b) => b[1] - a[1])],
      ['resist', PG.t('Resists'), relations.filter(([, e]) => e > 0 && e < 1).sort((a, b) => a[1] - b[1])],
      ['immune', PG.t('Immune to'), relations.filter(([, e]) => e === 0)],
      ['strong', PG.t('Strong against'), strong],
    ].map(([cls, title, list]) => `<div class="pd-rel-col ${cls}"><h4><i></i>${title}</h4><div class="pd-rel-list">${chips(list)}</div></div>`).join('');
  }

  const STATUS_NAMES = { poison: PG.t('Poisoned'), burn: PG.t('Burned'), freeze: PG.t('Frozen'), paralysis: PG.t('Paralyzed'), sleep: PG.t('Asleep') };
  // Nhãn ngắn trên thanh đội hình ngoài bản đồ (ô hẹp, viết tắt như game gốc); tên đầy đủ hiện khi rê chuột
  const STATUS_SHORT_NAMES = { poison: PG.t('PSN'), burn: PG.t('BRN'), freeze: PG.t('FRZ'), paralysis: PG.t('PAR'), sleep: PG.t('SLP') };
  // Nhãn trạng thái (trúng độc / bỏng / đóng băng) của một Pokémon
  function statusPill(mon) {
    return mon.status ? `<span class="chip status-${mon.status}">${STATUS_NAMES[mon.status]}</span>` : '';
  }

  // Ký hiệu cạnh tên: giới tính (loài không có giới tính thì thôi) và ngôi sao nếu là shiny
  function nameMarks(mon) {
    const gender = mon.gender ? `<span class="gender ${mon.gender}" title="${mon.gender === 'male' ? PG.t('Male') : PG.t('Female')}">${mon.gender === 'male' ? '♂' : '♀'}</span>` : '';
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
    if (f.confusedT > 0) out.push(`<span class="chip status-confusion">${PG.t('Confused')}</span>`);
    if (f.stagger > 0 && f.mon.status !== 'freeze' && f.mon.status !== 'sleep') out.push(`<span class="chip warn">${PG.t('Dizzy')}</span>`);
    if (f.brawler) out.push(`<span class="chip brawler" title="${PG.t('Mostly contact moves: 15% faster')}">${PG.t('Brawler')}</span>`);
    if (f.dynamaxT > 0) out.push(`<span class="chip gmax">G-Max ${Math.ceil(f.dynamaxT)}s</span>`);
    return out.join('');
  }

  // Đội của một bên thành hàng Poké Ball: con đã gục xám đi (kể cả con vừa gục trên sân), con đang đấu có vòng vàng,
  // còn lại là chưa ra sân.
  function teamBalls(team, activeMon) {
    return team.map(mon => `<i class="team-ball ${mon.fainted ? 'fainted' : mon === activeMon ? 'active' : ''}"></i>`).join('');
  }

  // Số lượng đang có: bóng nằm trong state.balls, món khác trong state.items
  function ownedCount(state, id) {
    return (ITEMS[id].ball ? state.balls[id] : state.items[id]) || 0;
  }

  // Món trong túi có dùng/đưa được cho Pokémon này không: món cầm khi tay còn trống (đá Mega chỉ cho đúng loài của nó), đá cho loài tiến hoá bằng nó, thuốc khi còn thiếu máu, Revive khi đã gục,
  // thuốc chữa khi đang dính đúng trạng thái, Rare Candy và kẹo kinh nghiệm khi chưa cấp 100, đĩa TM cho loài học được mà chưa biết chiêu đó,
  // vitamin / lông vũ / quả mọng giảm điểm nỗ lực khi còn đổi được, Mint khi khác tính cách hiện tại, Bottle Cap khi đủ cấp và còn IV chưa tối đa,
  // đồ đổi dạng (đồ điện cho Rotom, mật hoa...) khi con đó có dạng đổi sang được.
  // give: đưa cho cầm thay vì dùng ngay; quả hồi máu / chữa trạng thái làm được cả hai, mặc định là dùng ngay
  // party: đội hiện tại (đồ ghép như DNA Splicers chỉ có tác dụng khi Pokémon ghép cũng ở trong đội)
  function canUseItemOn(id, mon, give = !ITEMS[id].use, party) {
    const item = ITEMS[id], effect = item.berry || item;   // quả mọng ghi hiệu ứng trong berry
    if (item.tm) return (mon.data.tms || []).includes(item.tm) && !mon.moves.includes(item.tm);
    if (item.mega) return !mon.item && Boolean(item.mega[mon.species]);
    if (give) return Boolean(item.hold) && !mon.item;
    if (effect.healHp || effect.healRatio) return !mon.fainted && mon.hp < mon.maxHp;
    if (item.reviveRatio) return mon.fainted;
    if (effect.cures) return effect.cures.includes(mon.status);
    if (item.evolution) return !!mon.itemEvolution(id);
    if (item.forms) return listPickableForms(party, mon, id).length > 0;
    if (item.effort) return mon.canTrainEffort(item.effort.stat, item.effort.amount);
    if (item.mint) return mon.nature !== item.mint;
    if (item.ivTraining) return mon.canHyperTrain();
    if (item.gmaxFactor) return mon.canTakeMaxSoup();
    if (id === 'rare_candy' || item.xp) return mon.level < 100;
    if (item.treat) return mon.friendship < PG.MAX_FRIENDSHIP;
    return false;
  }

  // Pokémon trong đội ghép được với mon để thành dạng into (Zekrom cho Kyurem-Black); cả hai phải ở trong đội như bản gốc, null nếu không có
  function findFusionPartner(party, mon, into) {
    const partnerId = SPECIES[into].fusePartner;
    return (party.includes(mon) && party.find(other => other !== mon && other.species === partnerId)) || null;
  }
  // Dạng đổi sang được bằng món itemId lúc này: dạng ghép chỉ khi Pokémon ghép đang ở trong đội, thiếu thì món không có tác dụng như bản gốc
  function listPickableForms(party, mon, itemId) {
    return mon.itemForms(itemId).filter(form => !SPECIES[form].fusePartner || findFusionPartner(party, mon, form));
  }

  // Kẹo cho XP (Rare Candy và Exp. Candy), theo thứ tự trong túi
  const CANDY_IDS = Object.keys(ITEMS).filter(id => id === 'rare_candy' || ITEMS[id].xp);
  // Quả cho ăn để tăng độ thân thiết (và giúp bắt Pokémon hoang dã, catch-ui.js)
  const TREAT_IDS = Object.keys(ITEMS).filter(id => ITEMS[id].treat);
  const MINUTE_MS = 60 * 1000;

  // Độ thân thiết hiện một chữ số lẻ theo cách viết của ngôn ngữ đang chọn (12,6 / 12.6)
  function formatFriendship(value) {
    return value.toLocaleString(PG.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  // Trái tim bay lên trên ảnh Pokémon khi được chăm; tự gỡ khi hết hiệu ứng
  function showHeart(container) {
    if (!container) return;
    const heart = document.createElement('span');
    heart.className = 'pd-heart';
    heart.textContent = '♥';
    heart.addEventListener('animationend', () => heart.remove());
    container.append(heart);
  }

  // Chỉ số hiện tại của con mon { hp, atk, ... }, để so trước và sau khi lên cấp
  function readStats(mon) {
    return Object.fromEntries(Object.keys(STAT_NAMES).map(key => [key, statValue(mon, key)]));
  }

  function hpColor(p) { return p > 0.5 ? '#4cd964' : p > 0.2 ? '#ffcc00' : '#ff3b30'; }

  // Ảnh chân dung (sprite Gen 5) của loài, đúng ngoại hình của con mon nếu có; loài chưa có ảnh thì lùi về icon của bộ sprite động.
  function portraitImg(speciesId, mon, attrs = '') {
    return `<img src="${PG.portraitUrl(speciesId, mon)}" alt="" ${attrs} onerror="this.onerror=null; this.src='${PG.spriteUrl(speciesId, mon)}'">`;
  }

  // Ô Pokémon gọn của PC Storage và tab Party trong Menu: ảnh, tên, cấp, IV, hệ, máu; chạm vào là mở trang chi tiết (data-uid).
  // badge: số thứ tự trong đội (không có thì bỏ); highlight: viền vàng; số tròn góc dưới trái là số chiêu mới học được
  function pokemonTile(m, badge, highlight) {
    const hp = m.hp / m.maxHp, newMoves = m.learnableMoves().length;
    return `<button class="pc-card ${highlight ? 'in' : ''} ${m.fainted ? 'fainted' : ''}" data-act="info" data-uid="${m.uid}" aria-label="${escapeHtml(m.name)}">
      <span class="pc-art">
        ${portraitImg(m.species, m)}
        ${badge ? `<span class="pc-badge">${badge}</span>` : ''}
        ${m.item ? `<span class="pc-item" title="${ITEMS[m.item].name}">${itemIcon(m.item)}</span>` : ''}
        ${m.shiny ? `<span class="pc-shiny" title="Shiny">${SHINY_STAR}</span>` : ''}
        ${newMoves ? `<span class="pc-new" title="${PG.t('Change moves')}">${PG.t('+{count} moves', { count: newMoves })}</span>` : ''}
      </span>
      <b class="pc-name"><span>${escapeHtml(m.name)}</span>${nameMarks(m)}</b>
      <small class="pc-meta"><span>Lv ${m.level}</span><span>IV ${PG.ivPercent(m.ivs)}%</span></small>
      <span class="pc-foot">${m.types.map(typeDot).join('')}<span class="bar"><span style="width:${hp * 100}%;background:${hpColor(hp)}"></span></span></span>
    </button>`;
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
        <div class="mon-sub">${PG.t('XP {xp} · {next} to Lv {level}', { xp: mon.xp.toLocaleString(), next: mon.xpToNext().toLocaleString(), level: mon.level + 1 })}</div>
        ${mon.item ? `<div class="mon-sub held">${PG.t('Holding {item}', { item: `<b>${itemIcon(mon.item)} ${ITEMS[mon.item].name}</b>` })}</div>` : ''}
        ${extra}
      </div>
    </div>`;
  }

  const UI = {
    modalOpen: false,
    xpGains: new Map(),   // Pokémon -> phần đã tăng từ lần tổng kết trước (giveXp), processXp hiện ra rồi xoá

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
        <button class="tcard-close title-settings" data-act="settings" aria-label="${PG.t('Options')}" title="${PG.t('Options')}">${uiIcon('settings')}</button>
        <div class="title-logo">
          ${gameLogo('Arena')}
        </div>
        <div class="title-menu">${hasTeam ? `
          <button class="title-btn primary" data-act="battle">
            <i class="pb"></i><span><b>${PG.t('Battle')}</b><small>${PG.t('Random match against a trainer')}</small></span>
          </button>
          <button class="title-btn" data-act="friend-battle">
            <span class="title-icon">${uiIcon('swords')}</span><span><b>${PG.t('Friend Battle')}</b><small>${PG.t('Battle a friend with a room code')}</small></span>
          </button>${PG.CloudSave.isConfigured ? `
          <button class="title-btn" data-act="ranked">
            <span class="title-icon">${uiIcon('trophy')}</span><span><b>${PG.t('Ranked')}</b><small>${PG.t('Climb the ranks against other trainers')}</small></span>
          </button>` : ''}
          <button class="title-btn" data-act="adventure">
            <span class="title-icon">🧭</span><span><b>${PG.t('Adventure')}</b><small>${PG.t('Explore, catch Pokémon, earn badges')}</small></span>
          </button>` : `
          <button class="title-btn primary" data-act="new">
            <i class="pb"></i><span><b>${PG.t('New Game')}</b><small>${PG.t('Pick a name, a trainer and a partner')}</small></span>
          </button>`}
        </div>
        ${hasTeam ? this.titleTrainerCard(s) : ''}
        ${this.titleAccount()}
        <div class="title-foot"><span>${PG.t('Real-time battles')}</span><span>${PG.t('{count} Pokémon to catch', { count: Object.keys(SPECIES).length })}</span></div>`;
      root.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b || this.modalOpen) return;
        PG.Audio.sfx('click');
        if (b.dataset.act === 'battle') game.startQuickMatch();
        else if (b.dataset.act === 'friend-battle') this.openFriendBattle(game);
        else if (b.dataset.act === 'ranked') this.openRanked(game);
        else if (b.dataset.act === 'adventure') game.enterAdventure();
        else if (b.dataset.act === 'new') game.setupProfile(() => game.showTitle());
        else if (b.dataset.act === 'card') this.openTrainerCard(game, () => this.showTitleMenu(game));
        else if (b.dataset.act === 'settings') this.openTitleSettings();
        else if (b.dataset.act === 'signin') PG.CloudSave.signIn().catch((error) => {
          // Người chơi tự đóng cửa sổ đăng nhập thì không phải lỗi
          if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') return;
          console.warn('Google sign-in failed.', error);
          this.toast(PG.t('Could not sign in: {error}', { error: error.message }));
        });
        else if (b.dataset.act === 'signout') PG.CloudSave.signOut().catch((error) => this.toast(PG.t('Could not sign out: {error}', { error: error.message })));
      };
      if (!this.modalOpen) root.querySelector('.title-btn').focus();
    },
    // Nút bánh răng ở màn tiêu đề: ngôn ngữ và âm thanh, giống tab Options của Menu
    openTitleSettings() {
      const box = this.modal(`
        <div class="modal-head"><h2>${PG.t('Options')}</h2>
          <button class="tcard-close" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        ${languageAndSoundPanels()}`, { cls: 'tcard-modal' });
      bindVolumeSliders(box);
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        PG.Audio.sfx('click');
        if (b.dataset.act === 'close') this.closeModal();
        else if (b.dataset.act === 'sound') { setSoundOn(b.dataset.on === 'true'); this.openTitleSettings(); }
        // ở màn tiêu đề chưa có gì để lưu nên đổi ngôn ngữ là nạp lại luôn
        else if (b.dataset.act === 'language' && b.dataset.lang !== PG.lang) PG.setLanguage(b.dataset.lang);
      };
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
      if (!cloud.user) return `<button class="title-google" data-act="signin">${GOOGLE_LOGO}<span><b>${PG.t('Sign in with Google')}</b><small>${PG.t('Save your progress to the cloud')}</small></span></button>`;
      return `<div class="title-google">${GOOGLE_LOGO}<span><b>${escapeHtml(cloud.user.name)}</b><small>${PG.t('Progress saved to the cloud')}</small></span><button class="title-signout" data-act="signout">${PG.t('Sign out')}</button></div>`;
    },
    // Bản trên máy và bản trên cloud đều đã thay đổi: người chơi chọn giữ bản nào, bản còn lại sẽ bị thay thế.
    askWhichSave(deviceSave, cloudSave, onPick) {
      const describe = (d) => {
        const pokemonCount = [d, ...Object.values(d.stash || {})].reduce((n, st) => n + (st.party || []).length + (st.box || []).length, 0);
        const savedAt = d.savedAt ? new Date(d.savedAt).toLocaleString() : PG.t('unknown time');
        return PG.t('{name} · {pokemon} Pokémon · {badges} badges<br>Saved {time}', {
          name: escapeHtml(d.playerName || PG.t('Trainer')), pokemon: pokemonCount, badges: (d.badges || []).length, time: savedAt,
        });
      };
      const box = this.modal(`
        <h2>${PG.t('Which save do you want to keep?')}</h2>
        <p class="muted">${PG.t("Your progress changed both on this device and in the cloud. The save you don't pick will be replaced.")}</p>
        <div class="row">
          <button class="btn" data-pick="device"><b>${PG.t('This device')}</b><br><small>${describe(deviceSave)}</small></button>
          <button class="btn" data-pick="cloud"><b>${PG.t('Cloud')}</b><br><small>${describe(cloudSave)}</small></button>
        </div>`);
      box.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { this.closeModal(); onPick(b.dataset.pick); });
    },
    titleTrainerCard(s) {
      return `<div class="title-card" data-act="card" title="${PG.t('Trainer Card')}">
        ${trainerAvatar(s)}
        <div class="title-card-info">
          <b>${escapeHtml(s.playerName || PG.t('Trainer'))}</b>
          <small>${PG.t('₽ {money} · {badges} badges · {caught} caught', { money: s.money.toLocaleString(), badges: s.badges.length, caught: s.caught.length })}</small>
          <div class="title-team">${s.party.map(m => portraitImg(m.species, m, `title="${escapeHtml(m.name)} Lv ${m.level}"`)).join('')}</div>
        </div>
      </div>`;
    },

    // Trước trận nhanh: người chơi chọn mang những con nào trong đội (ít nhất 1), đối thủ mang cùng số con
    chooseBattleTeam(party, onDone) {
      this.pickTeam({
        head: `<h2>${PG.t('Choose your team')}</h2>
          <p class="muted">${PG.t('Bring 1 to {count} Pokémon. Your opponent brings the same number.', { count: party.length })}</p>`,
        list: party.map(mon => ({ id: mon.species, mon, name: mon.name, level: mon.level })),
        min: 1, max: party.length, picked: party.map((_, i) => i), confirm: PG.t('Battle!'), cancel: PG.t('Back'),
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
        info.innerHTML = !team.length ? `<b>${PG.t('No Pokémon chosen')}</b><small>${PG.t('Tap a card to choose')}</small>`
          : `<b>${team.map(it => escapeHtml(it.name)).join(', ')}</b><small>${team.length === 1
            ? `${SPECIES[team[0].id].types.map(typeBadge).join('')} Lv ${team[0].level}` : PG.t('{count} of {max} Pokémon', { count: team.length, max })}</small>`;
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
      return `<div class="controls"><h4>${PG.t('Controls')}</h4>
        <div class="ctl-grid">
          <span>${k('W', 'A', 'S', 'D')} ${PG.t('move')}</span><span>${k('1', '2', '3', '4')} ${PG.t('moves')}</span>
          <span>${k('E')} ${PG.t('switch')}</span><span>${k('B')} ${PG.t('ball')}</span><span>${k('R')} ${PG.t('run')}</span><span>${k('C')} ${PG.t('bicycle')}</span><span>${k('M')} ${PG.t('map')}</span><span>${k('V')} ${PG.t('2.5D view')}</span><span>${PG.t('hold {key} charge', { key: k('1') })}</span><span>${k('Tab')} ${PG.t('dodge')}</span><span>${k('Q')} ${PG.t('guard')}</span><span>${k('U')} ${PG.t('ultimate')}</span><span>${k('X')} mega</span><span>${k('P')} ${PG.t('pixel look')}</span><span>${k('Esc')} ${PG.t('menu')}</span><span>${k('Enter')} ${PG.t('use / talk')}</span>
        </div>
        <p>${uiIcon('phone')} ${PG.t('On a phone: drag on the left half of the screen to move and tap the buttons. After every move a Pokémon is tired for a moment, longer the more HP it has lost.')}</p></div>`;
    },

    // ---------- world HUD ----------
    showWorldHud(game) {
      $('#battle-hud').classList.add('hidden');
      document.body.classList.remove('stadium-battle');
      const hud = $('#hud');
      hud.classList.remove('hidden');
      const bike = PG.findOwnedBike(game.state.items);
      hud.innerHTML = `
        <div class="hud-top has-map">
          <div class="area-pill" id="hud-area"></div>
          <div class="hud-status">
            <span id="hud-money"></span>
            <span id="hud-balls"></span>
            <span id="hud-badges"></span>
          </div>
          <div class="hud-right">
            ${bike ? `<button class="btn hud-icon" id="hud-bike" title="${ITEMS[bike].name} (C)">${itemIcon(bike)}</button>` : ''}
            <button class="btn hud-icon" id="hud-map" title="Town Map (M)">${itemIcon('town_map')}</button>
            <button class="btn hud-icon" id="hud-view"></button>
            <button class="btn menu-btn" id="hud-menu" aria-label="${PG.t('Menu')}"><i class="pb"></i><span>${PG.t('Menu')}</span></button>
          </div>
          <canvas class="hud-minimap" id="hud-minimap"></canvas>
        </div>
        <div class="party-bar" id="party-bar"></div>
        <button class="btn interact-btn above-party hidden" id="interact-btn"></button>`;
      $('#hud-menu').onclick = () => this.openMenu(game);
      if ($('#hud-bike')) $('#hud-bike').onclick = () => PG.Input.trigger('bike');
      $('#hud-map').onclick = () => PG.MapView.open(game);
      $('#hud-view').onclick = () => PG.Input.trigger('view');   // đổi góc nhìn bản đồ: nhìn thẳng từ trên xuống / 2.5D
      // nút Nói chuyện khi đứng cạnh người dân (townsfolk.js gọi setWorldPrompt)
      $('#interact-btn').addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); PG.Input.trigger('interact'); });
      this.interiorGame = game;
      this.promptId = undefined;
      this.bindPartyBar(game);
      this.updateWorldHud(game);
    },

    // Thanh đội hình ngoài trời và trong nhà. Chạm ô: tung Pokémon ra đi theo hoặc thu về (follower.js);
    // giữ lâu: xem chi tiết; con đã ngất thì chạm cũng xem chi tiết
    bindPartyBar(game) {
      let press = null;
      const cancelPress = () => { clearTimeout(press?.timer); press = null; };
      const bar = $('#party-bar');
      bar.addEventListener('pointerdown', (ev) => {
        const slot = ev.target.closest('.slot');
        if (!slot) return;
        ev.preventDefault(); ev.stopPropagation();
        cancelPress();
        const mon = game.state.party[+slot.dataset.i];
        press = { mon, timer: setTimeout(() => { press = null; this.openSummary(game, mon); }, LONG_PRESS_MS) };
      });
      bar.addEventListener('pointerup', (ev) => {
        if (!press) return;
        ev.stopPropagation();
        const { mon } = press;
        cancelPress();
        if (mon.fainted) this.openSummary(game, mon);
        else { PG.followers.toggle(game, mon); this.updateWorldHud(game); }
      });
      bar.addEventListener('pointercancel', cancelPress);
      bar.addEventListener('pointerleave', cancelPress);
      this.partyKey = null;
    },

    // HUD while inside a Poké Center / Mart: where you are, wallet, and an action button for the nearby station.
    showInteriorHud(game) {
      $('#battle-hud').classList.add('hidden');
      document.body.classList.remove('stadium-battle');
      const hud = $('#hud');
      hud.classList.remove('hidden');
      hud.innerHTML = `
        <div class="hud-top">
          <div class="area-pill"><span class="area-ico">${uiIcon('home')}</span><span><b>${game.interior.L.title}</b><small>${PG.t('Walk to the mat to leave')}</small></span></div>
          <div class="hud-status">
            <span id="hud-money"></span>
            <span id="hud-balls"></span>
          </div>
          <div class="hud-right">
            <button class="btn hud-icon" id="hud-leave" title="${PG.t('Leave the building')}">${itemIcon('escape_rope')} ${PG.t('Leave')}</button>
            <button class="btn menu-btn" id="hud-menu" aria-label="${PG.t('Menu')}"><i class="pb"></i><span>${PG.t('Menu')}</span></button>
          </div>
        </div>
        <div class="party-bar indoor" id="party-bar"></div>
        <button class="btn interact-btn above-party hidden" id="interact-btn"></button>`;
      $('#hud-menu').onclick = () => this.openMenu(game);
      $('#hud-leave').onclick = () => { if (!this.modalOpen && !(game.interior && game.interior.busy)) game.enterWorld(); };
      $('#interact-btn').addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); PG.Input.trigger('interact'); });
      this.interiorGame = game;
      this.promptId = undefined;
      this.setInteriorPrompt(null);
      this.bindPartyBar(game);
      this.updateWorldHud(game);
      // phòng vẽ dưới thanh trên cùng và tránh thanh đội hình (ở đáy, hay xếp cột ở mép phải khi xoay ngang) để không bị che
      // (interior.draw dùng hudInsetTop, hudInsetBottom, hudInsetRight); đo lại khi thanh đổi cỡ (xoay máy)
      const hudTop = hud.querySelector('.hud-top'), partyBar = $('#party-bar'), interior = game.interior;
      this.hudObserver?.disconnect();
      this.hudObserver = new ResizeObserver(() => {
        const bar = partyBar.getBoundingClientRect(), onSide = getComputedStyle(partyBar).display === 'grid';
        interior.hudInsetTop = hudTop.getBoundingClientRect().bottom;
        interior.hudInsetBottom = onSide ? 0 : innerHeight - bar.top;
        interior.hudInsetRight = onSide ? innerWidth - bar.left : 0;
      });
      this.hudObserver.observe(hudTop);
      this.hudObserver.observe(partyBar);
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
      // icon: tên biểu tượng hệ thống (UI_ICONS) hoặc một ký tự emoji
      if (st) btn.innerHTML = `<span>${UI_ICONS[st.icon] ? uiIcon(st.icon) : st.icon}</span> ${st.label} <kbd>Enter</kbd>`;
    },

    // Ngoài trời: gọi mỗi khung hình nhưng chỉ đụng tới DOM khi đổi giữa có và không có người để nói chuyện
    setWorldPrompt(st) {
      if ((st ? st.id : null) !== this.promptId) this.setInteriorPrompt(st);
    },

    // Make party[i] the lead by swapping it with slot 0, so the rest of the order stays put.
    setLead(game, i) {
      const party = game.state.party;
      if (!party[i] || i === 0) return;
      [party[0], party[i]] = [party[i], party[0]];
      this.toast(PG.t('{name} is now leading!', { name: party[0].name }));
      game.save();
      this.updateWorldHud(game);
    },

    // Đổi chỗ trong đội (Menu → Đội hình và PC): chạm con thứ nhất rồi con thứ hai thì hai con đổi chỗ, chạm lại con đang chọn thì bỏ chọn
    pickPartySwap(party, mon) {
      const from = party.indexOf(this.swapFrom), to = party.indexOf(mon);
      if (from < 0) { this.swapFrom = mon; return; }
      this.swapFrom = null;
      if (from !== to) [party[from], party[to]] = [party[to], party[from]];
    },
    partySwapTools(party, note = '') {
      const hint = this.partySwap ? PG.t('Tap two Pokémon one after the other to swap their places. The first one leads in battle.') : note;
      if (party.length < 2) return hint ? `<p class="muted small">${hint}</p>` : '';
      return `<div class="party-tools"><p class="muted small">${hint}</p>
        <button class="btn sm ${this.partySwap ? 'primary' : ''}" data-act="swap-mode">${this.partySwap ? PG.t('Done') : `⇄ ${PG.t('Reorder')}`}</button></div>`;
    },

    // Ô Pokémon trong thanh đội hình: vẽ lại khi đội đổi, cập nhật máu, kinh nghiệm và con đang đi theo
    updatePartyBar(game) {
      const bar = $('#party-bar');
      if (!bar) return;
      const party = game.state.party;
      // Include the held item so giving/taking one re-renders the slot badge.
      const key = party.map(m => `${m.uid}:${m.species}:${m.level}:${m.item || ''}:${m.status || ''}`).join('|');
      if (key !== this.partyKey) {
        this.partyKey = key;
        bar.innerHTML = party.map((m, i) => `
          <button class="slot ${i === 0 ? 'lead' : ''}" style="--c:${TYPES[m.types[0]].color}" data-i="${i}" title="${PG.t('{name}: tap to send out or call back, hold for summary (press {key} to make lead)', { name: m.name, key: i + 1 })}">
            ${i === 0 ? `<span class="lead-tag">${PG.t('LEAD')}</span>` : ''}
            ${m.item ? `<span class="slot-item" title="${ITEMS[m.item].name}">${itemIcon(m.item)}</span>` : ''}
            <kbd>${i + 1}</kbd>
            ${portraitImg(m.species, m)}
            ${m.status ? `<span class="chip slot-status status-${m.status}" title="${STATUS_NAMES[m.status]}">${STATUS_SHORT_NAMES[m.status]}</span>` : ''}
            <span class="slot-ball">${itemIcon(m.ball)}</span>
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
        el.classList.toggle('out', PG.followers.isOut(m));   // đang đi theo người chơi: hiện quả bóng của nó
      });
    },

    // HUD ngoài trời; trong nhà chỉ có thanh đội hình
    updateWorldHud(game) {
      this.updatePartyBar(game);
      this.refreshSocialBadge();
      if (!$('#hud-area')) return;
      const p = game.world.player;
      const area = game.world.areaName(Math.floor(p.x / CONFIG.TILE), Math.floor(p.y / CONFIG.TILE));
      // nơi chốn: ký hiệu hệ của Pokémon sống ở đó, khu Liên đoàn là Champion Ribbon, thị trấn là ngôi nhà.
      // Tra theo biome chứ không theo tên vùng, vì tên vùng (Meadow...) đã dịch theo ngôn ngữ.
      const areaType = p.swimming ? 'water' : area.type;
      const icon = areaType ? typeDot(areaType) : ['Indigo Plateau', 'Silver Town'].includes(area.name) ? ribbonIcon() : uiIcon('home');
      const tod = PG.timeOfDay(game.time);
      // thời tiết nơi đang đứng (World.weather) hiện sau giờ trong ngày; trời quang thì thôi
      const weather = WEATHER_HUD[game.world.weather];
      // trong hang không có ngày đêm hay thời tiết
      const parts = [area.level ? PG.t('Wild Lv ~{level}', { level: area.level }) : PG.t('Safe town')];
      if (!game.world.cave) parts.push(`${tod.icon} ${tod.label}`);
      if (weather) parts.push(`${weather.icon} ${weather.label}`);
      // từng cụm không gãy giữa chừng: màn hẹp thì mỗi cụm xuống một dòng
      const sky = parts.map((part, i) => `<span>${part}${i < parts.length - 1 ? ' ·' : ''}</span>`).join(' ');
      const areaName = p.swimming ? PG.t('Open Water') : area.name;
      const areaHtml = `<span class="area-ico">${icon}</span><span><b>${areaName}</b><small>${sky}</small></span>`;
      if ($('#hud-area').dataset.k !== areaHtml) { $('#hud-area').dataset.k = areaHtml; $('#hud-area').innerHTML = areaHtml; }
      this.announceArea(areaName);
      const balls = game.state.balls;
      $('#hud-balls').innerHTML = `${itemIcon('poke_ball')} ${game.totalBalls()}`;
      $('#hud-balls').title = PG.BALL_IDS.map(id => `${ITEMS[id].name}: ${balls[id] || 0}`).join('\n');
      $('#hud-money').textContent = `₽ ${game.state.money.toLocaleString()}`;
      $('#hud-badges').innerHTML = `${badgeIcon(PG.gyms()[0])} ${regionBadges(game.state)}/${PG.gyms().length}`;
      $('#hud-badges').title = PG.t('Gym badges');
      if ($('#hud-bike')) $('#hud-bike').classList.toggle('on', !!game.world.player.biking);
      // nút góc nhìn ghi góc nhìn đang dùng
      $('#hud-view').textContent = PG.VIEW.d25 ? '2.5D' : '2D';
      $('#hud-view').title = `${PG.VIEW.d25 ? PG.t('2.5D view') : PG.t('Classic top-down view')} (V)`;
    },

    // Tới thị trấn, vùng hay tầng hang mới thì ô nơi chốn góc trái nảy lên và sáng viền một lúc, như biển tên góc trái trong game gốc
    // (bảng riêng giữa màn hình che mất nhà cửa). Phải ở nơi mới đủ AREA_BANNER_DELAY_MS để đi men ranh giới hai vùng không làm ô nhấp nháy.
    announceArea(name) {
      const now = performance.now();
      if (name !== this.pendingArea) { this.pendingArea = name; this.pendingAreaSince = now; return; }
      if (name === this.shownArea || now - this.pendingAreaSince < AREA_BANNER_DELAY_MS) return;
      this.shownArea = name;
      const card = $('#hud-area');
      card.classList.remove('announce');
      void card.offsetWidth; // gỡ rồi gắn lại class để hiệu ứng chạy lại từ đầu
      card.classList.add('announce');
      clearTimeout(this.announceTimer);
      this.announceTimer = setTimeout(() => card.classList.remove('announce'), AREA_BANNER_MS);
    },

    // ---------- trainer card: mặt trước (hồ sơ), mặt sau (số liệu), khung avatar ----------
    // frameGroup: thẻ đang mở trong danh sách khung; mặc định là nhóm của khung đang đeo
    // side 'scene': nền cảnh và bên đứng của Pokémon bạn đồng hành, mở bằng nút bút chì trên cảnh
    openTrainerCard(game, back, side = 'front', frameGroup) {
      const TCARD_NAME_MIN_PX = 18;
      const s = game.state, TC = PG.TrainerCard, r = TC.record(s), frames = TC.frames(s), worn = TC.equipped(s);
      const backgrounds = TC.backgrounds(s), background = TC.background(s);
      const shownGroup = frameGroup || (side === 'scene' ? background : worn).group;
      const lead = s.party[0], art = s.trainer && PG.trainerArt(s.trainer);
      const hours = Math.floor(r.playTime / 3600), minutes = Math.floor((r.playTime % 3600) / 60);
      const dexPercent = Math.floor((r.caught / r.total) * 100);
      const stat = (icon, label, value) => `<div class="tcard-stat"><span class="tcard-stat-ico">${icon}</span><span><small>${label}</small><b>${value}</b></span></div>`;
      const head = (title, count) => `<hr class="tcard-sep"><h3 class="tcard-head">${title}${count ? `<span>${count}</span>` : ''}</h3>`;
      // Mã huấn luyện viên lấy từ thời điểm tạo hồ sơ: cố định theo bản lưu mà không phải lưu thêm trường nào
      const trainerId = String(r.startedAt % 10000).padStart(4, '0');
      // Huy hiệu mọi vùng (Kanto 8, Johto 16), mỗi hộp 8 ô như hộp huy hiệu trong game; mã gym không trùng giữa các vùng
      const allGyms = Object.values(PG.REGIONS).flatMap(region => region.gyms);
      const badgeBoxes = [];
      for (const region of Object.values(PG.REGIONS)) {
        for (let start = 0; start < region.gyms.length; start += BADGES_PER_BOX) badgeBoxes.push(region.gyms.slice(start, start + BADGES_PER_BOX));
      }
      const badgeSlot = (g) => `<span class="${s.badges.includes(g.id) ? 'got' : ''}" title="${s.badges.includes(g.id) ? g.badge : '???'}"><i>${badgeIcon(g)}</i></span>`;
      // nền cảnh: phòng lab theo vùng đang ở (main.css .region-N), nền khác là ảnh đã chọn
      const sceneAttrs = (classes, id) => id === 'lab'
        ? `class="${classes} region-${PG.currentRegion}"`
        : `class="${classes} custom-bg" style="--scene-bg: url('${CARD_BACKGROUND_BASE}${id}.webp')"`;
      const hero = (canEdit) => `
            <div ${sceneAttrs(`tcard-hero ${lead ? 'with-partner' : ''}`, background.id)}>
              ${art ? `<img class="tcard-art" src="${art}" alt="">` : s.trainer ? `<span class="tcard-trainer"><img src="${PG.trainerUrl(s.trainer)}" alt=""></span>` : ''}
              ${lead ? portraitImg(lead.species, lead, 'class="tcard-partner"') : ''}
              ${canEdit ? `<button class="tcard-edit tcard-scene-edit" data-act="side" data-side="scene" title="${PG.t('Change scene')}" aria-label="${PG.t('Change scene')}">${uiIcon('pencil')}</button>` : ''}
            </div>`;
      // một dòng trong danh sách khung hay nền: chạm cả dòng để dùng, không đặt nút trên dòng;
      // đang dùng hoặc chưa mở thì dòng bị khoá và hiện biểu tượng trạng thái
      const unlockRow = (item, isWorn, act, picture) => {
        const canUse = item.unlocked && !isWorn;
        const state = isWorn ? `<span class="frame-state worn" title="${PG.t('Equipped')}" aria-label="${PG.t('Equipped')}">${uiIcon('check')}</span>`
          : item.unlocked ? '' : `<span class="frame-state" title="${PG.t('Locked')}" aria-label="${PG.t('Locked')}">${uiIcon('lock')}</span>`;
        return `<button class="frame-row ${item.unlocked ? '' : 'locked'} ${isWorn ? 'worn' : ''}" data-act="${act}" data-id="${item.id}" ${canUse ? '' : 'disabled'}>
            ${picture}
            <span class="frame-info"><b>${item.name}</b><small>${item.desc}</small>
              <span class="frame-progress"><span class="bar"><i style="width:${(item.have / item.need) * 100}%"></i></span><small>${item.have} / ${item.need}</small></span></span>
            ${state}
          </button>`;
      };
      const front = `
        <div class="tcard-front">
          <div class="tcard-left">
            ${hero(true)}
            ${lead ? `<div class="tcard-partner-name" title="${PG.t('Partner: {name}', { name: escapeHtml(lead.name) })}">${itemIcon('poke_ball')}<span>${PG.t('Partner {name}', { name: escapeHtml(lead.name) })}</span></div>` : ''}
          </div>
          <div class="tcard-info">
            <div class="tcard-name">${trainerAvatar(s)}<span class="tcard-who"><b>${escapeHtml(s.playerName || PG.t('Trainer'))}</b><small>#${trainerId}</small></span>
              <button class="tcard-edit" data-act="side" data-side="frames" title="${PG.t('Change avatar frame')}" aria-label="${PG.t('Change avatar frame')}">${uiIcon('pencil')}</button></div>
            <div class="tcard-facts">
              <span><small>${PG.t('Started')}</small><b>${new Date(r.startedAt).toLocaleDateString()}</b></span>
              <span><small>${PG.t('Play time')}</small><b>${hours} h ${String(minutes).padStart(2, '0')}</b></span>
            </div>
            <div class="tcard-dex">
              <div class="tcard-ring" style="--p:${dexPercent}"><b>${dexPercent}%</b></div>
              <span><b>${PG.t('Caught {caught} / {total}', { caught: r.caught, total: r.total })}</b><small><span class="shiny-mark">${SHINY_STAR}</span> ${PG.t('{shinies} shiny · Seen {seen}', { shinies: r.shinies, seen: r.seen })}</small></span>
            </div>
          </div>
        </div>
        ${head(PG.t('Party'), `${s.party.length} / ${CONFIG.PARTY_SIZE}`)}
        <div class="tcard-party">${Array.from({ length: CONFIG.PARTY_SIZE }, (_, i) => s.party[i]
          ? `<span title="${escapeHtml(s.party[i].name)}">${portraitImg(s.party[i].species, s.party[i])}<small>${s.party[i].level}</small></span>`
          : '<span class="empty"></span>').join('')}</div>
        ${head(PG.t('Badges'), `${allGyms.filter(g => s.badges.includes(g.id)).length} / ${allGyms.length}`)}
        ${badgeBoxes.map(gyms => `<div class="tcard-badges">${gyms.map(badgeSlot).join('')}</div>`).join('')}`;
      const backSide = `
        <h3 class="tcard-head">${PG.t('Pokédex by region')}</h3>
        <div class="tcard-regions">${r.regions.map(rg => {
          const regionPercent = Math.floor((rg.caught / rg.total) * 100);
          return `<div class="tcard-region"><div class="tcard-ring" style="--p:${regionPercent}"><b>${regionPercent}%</b></div>
            <span><b>${rg.name}</b><small>${rg.caught} / ${rg.total}</small></span></div>`;
        }).join('')}</div>
        ${head(PG.t('Battles'))}
        <div class="tcard-grid">
          ${stat('<b class="tcard-vs">VS</b>', PG.t('Total battles'), r.battles)}
          ${stat(ribbonIcon(), PG.t('Wins'), `${r.wins} · ${r.battles ? Math.round((r.wins / r.battles) * 100) : 0}%`)}
          ${stat(itemIcon('poke_ball'), PG.t('Balls thrown'), r.ballsThrown)}
          ${stat(itemIcon('ultra_ball'), PG.t('Pokémon caught'), r.catches)}
          ${stat(itemIcon('relic_crown'), PG.t('League titles'), r.titles)}
          ${stat(r.best ? portraitImg(r.best.species, r.best, `title="${escapeHtml(r.best.name)}"`) : '', PG.t('Highest level'), r.best ? r.best.level : '-')}
        </div>
        ${head(PG.t('Collection'))}
        <div class="tcard-grid cols-4">
          ${stat(itemIcon('pokemon_box'), 'Pokémon', r.owned)}
          ${stat(`<span class="shiny-mark">${SHINY_STAR}</span>`, 'Shiny', r.shinies)}
          ${stat(itemIcon('master_ball'), PG.t('Legendary'), `${r.legendsCaught} / ${r.legendsTotal}`)}
          ${stat(itemIcon('thunder_stone'), PG.t('Evolutions'), r.evolutions)}
        </div>`;
      // chia khung theo nhóm thành thẻ để danh sách không dài phải cuộn nhiều
      const frameGroups = [['battle', PG.t('Battles')], ['rank', PG.t('Ranked')], ['collection', PG.t('Collection')], ['species', 'Pokémon']];
      const framesSide = `
        <div class="tcard-toggle frame-groups">${frameGroups.map(([k, l]) => `<button class="${k === shownGroup ? 'on' : ''}" data-act="group" data-group="${k}">${l}</button>`).join('')}</div>
        <p class="muted small">${PG.t('Unlocked {count} / {total} · tap an unlocked frame to wear it', { count: frames.filter(f => f.unlocked).length, total: frames.length })}</p>
        <div class="frame-list">${frames.filter(f => f.group === shownGroup).map(f => unlockRow(f, f.id === worn.id, 'equip', trainerAvatar(s, f))).join('')}</div>`;
      // Pokémon nhỏ hơn người đứng trước, to hơn người đứng sau (card-scene-rules.js); mỗi trường hợp chọn bên trái hay phải
      const sideToggle = (place, label) => `<div class="scene-side"><span>${label}</span><div class="tcard-toggle">${[['left', PG.t('Left')], ['right', PG.t('Right')]]
        .map(([value, text]) => `<button class="${s.partnerSides[place] === value ? 'on' : ''}" data-act="partner-side" data-place="${place}" data-value="${value}">${text}</button>`).join('')}</div></div>`;
      const sceneSide = `
        <div class="tcard-scene">
          <div class="tcard-left">
            ${hero(false)}
            <div class="scene-sides">${sideToggle('front', PG.t('In front:'))}${sideToggle('behind', PG.t('Behind:'))}</div>
          </div>
          <div>
            <div class="tcard-toggle frame-groups">${frameGroups.filter(([k]) => backgrounds.some(b => b.group === k))
              .map(([k, l]) => `<button class="${k === shownGroup ? 'on' : ''}" data-act="scene-group" data-group="${k}">${l}</button>`).join('')}</div>
            <p class="muted small">${PG.t('Unlocked {count} / {total} · tap an unlocked background to use it', { count: backgrounds.filter(b => b.unlocked).length, total: backgrounds.length })}</p>
            <div class="frame-list">${backgrounds.filter(b => b.group === shownGroup)
              .map(b => unlockRow(b, b.id === background.id, 'background', `<span ${sceneAttrs('scene-thumb', b.id)}></span>`)).join('')}</div>
          </div>
        </div>`;
      // hai mặt của thẻ; danh sách khung mở bằng nút bút chì cạnh tên.
      // 'Back side' chứ không phải 'Back' vì 'Back' (nút quay lại) dịch khác hẳn 'mặt sau'
      const sides = [['front', PG.t('Front side')], ['back', PG.t('Back side')]];
      const box = this.modal(`
        <div class="modal-head"><h2>${PG.t('Trainer Card')}</h2>
          <div class="tcard-toggle">${sides.map(([k, l]) => `<button class="${k === side ? 'on' : ''}" data-act="side" data-side="${k}">${l}</button>`).join('')}</div>
          <button class="tcard-close" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        ${{ front, back: backSide, frames: framesSide, scene: sceneSide }[side]}`, { cls: 'wide tcard-modal' });
      if ((side === 'front' || side === 'scene') && lead) placeCardScene(box.querySelector('.tcard-hero'), lead, s.partnerSides);
      // tên dài (như "Huấn luyện viên" mặc định) thu nhỏ chữ tới khi vừa một dòng, thay vì bị cắt thành "Huấ…"; đợi phông tiêu đề tải xong mới đo
      const nameText = box.querySelector('.tcard-who b');
      if (nameText) document.fonts.ready.then(() => {
        let size = parseFloat(getComputedStyle(nameText).fontSize);
        while (nameText.scrollWidth > nameText.clientWidth && size > TCARD_NAME_MIN_PX) nameText.style.fontSize = `${size -= 2}px`;
      });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        PG.Audio.sfx('click');
        if (b.dataset.act === 'close') { this.closeModal(); if (back) back(); }
        if (b.dataset.act === 'side') this.openTrainerCard(game, back, b.dataset.side);
        if (b.dataset.act === 'group') this.openTrainerCard(game, back, 'frames', b.dataset.group);
        if (b.dataset.act === 'equip') { s.frame = b.dataset.id; game.save(); this.openTrainerCard(game, back, 'frames', shownGroup); }
        if (b.dataset.act === 'scene-group') this.openTrainerCard(game, back, 'scene', b.dataset.group);
        if (b.dataset.act === 'background') { s.background = b.dataset.id; game.save(); this.openTrainerCard(game, back, 'scene', shownGroup); }
        if (b.dataset.act === 'partner-side') { s.partnerSides[b.dataset.place] = b.dataset.value; game.save(); this.openTrainerCard(game, back, 'scene', shownGroup); }
      };
    },

    // ---------- menu: party, bag, badges ----------
    openMenu(game) {
      const s = game.state;
      // thẻ gọn chia lưới như PC; chỉ số, chiêu, đổi dẫn đầu, vật phẩm, kẹo nằm trong trang chi tiết khi chạm vào
      const partyHtml = s.party.map((m, i) => pokemonTile(m, i + 1, i === 0)).join('');
      // chỉ hiện món đang có, xếp theo ngăn túi
      const bag = Object.entries(PG.POCKETS).map(([pocket, title]) => {
        const rows = Object.entries(ITEMS).filter(([id, it]) => it.pocket === pocket && ownedCount(s, id)).map(([id, it]) =>
          `<div class="bag-item"><span class="icon">${itemIcon(id)}</span><span><b>${it.name}</b><small>${it.desc}</small></span><span class="qty">${it.key ? PG.t('Owned') : '×' + ownedCount(s, id)}</span><span class="bag-actions">${it.opensPc ? `<button class="btn sm" data-act="box-link">${PG.t('Use')}</button>` : ''}${it.use && s.party.some(m => canUseItemOn(id, m, false, s.party)) ? `<button class="btn sm" data-act="use-item" data-id="${id}">${PG.t('Use')}</button>` : ''}${it.hold && s.party.some(m => canUseItemOn(id, m, true, s.party)) ? `<button class="btn sm" data-act="use-item" data-id="${id}" data-give="1">${PG.t('Give')}</button>` : ''}</span></div>`).join('');
        return rows ? `<h3>${title}</h3><div class="bag">${rows}</div>` : '';
      }).join('') || `<p class="muted">${PG.t('Your bag is empty. Buy items at the Poké Mart.')}</p>`;
      const tab = this.menuTab || 'party';
      const tabs = [['party', menuIcon('team'), PG.t('Party')], ['bag', menuIcon('bag'), PG.t('Bag')], ['badges', menuIcon('achievements'), PG.t('Badges')], ['options', menuIcon('options'), PG.t('Options')]];
      const badgesHtml = PG.gyms().map((g, i) => {
        const got = s.badges.includes(g.id);
        return `<div class="badge-card ${got ? 'got' : ''}" style="--c:${TYPES[g.type].color}">
          <div class="badge-gem" title="${got ? PG.t('Earned') : PG.t('Gym {number}', { number: i + 1 })}">${badgeIcon(g)}</div>
          <b>${g.badge}</b><small>${g.leader} · ${g.city}</small></div>`;
      }).join('');
      const box = this.modal(`
        <div class="modal-head"><h2>${escapeHtml(s.playerName || PG.t('Trainer'))}</h2><button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        <div class="trainer-card">
          <div class="tc-ava">${trainerAvatar(s)}</div>
          <div class="tc-stats">
            <span><b>₽ ${s.money.toLocaleString()}</b><small>${PG.t('Money')}</small></span>
            <span><b>${regionBadges(s)}/${PG.gyms().length}</b><small>${PG.t('{region} badges', { region: PG.region().name })}</small></span>
            <span><b>${s.caught.length}/${Object.keys(SPECIES).length}</b><small>${PG.t('Caught')}</small></span>
            <span><b>${s.party.length + s.box.length}</b><small>${PG.t('Owned')}</small></span>
          </div>
          <div class="tc-actions">
            <button class="btn" data-act="card">${menuIcon('appearance')}<span>${PG.t('Trainer Card')}</span></button>
            <button class="btn" data-act="dex">${menuIcon('pokedex')}<span>Pokédex</span></button>
            <button class="btn" data-act="eggs">${menuIcon('day-care')}<span>${PG.t('Eggs')}</span></button>
            ${PG.CloudSave.isConfigured ? `<button class="btn" data-act="trade">${menuIcon('friends')}<span>${PG.t('Trade')}</span></button>
            <button class="btn" data-act="friends">${menuIcon('social')}<span>${PG.t('Friends')}</span>${PG.Social.badgeCount() ? `<span class="dot-new">${PG.Social.badgeCount()}</span>` : ''}</button>` : ''}
          </div>
        </div>
        <div class="tabs">${tabs.map(([k, ic, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-tab="${k}">${ic} ${l}</button>`).join('')}</div>
        <section class="tab-panel" ${tab === 'party' ? '' : 'hidden'}>
          ${this.partySwapTools(s.party, PG.t("Party {count}/{max} · tap a Pokémon for its summary · swap with your Box at any Poké Center's PC", { count: s.party.length, max: CONFIG.PARTY_SIZE }))}
          <div class="pc-grid">${partyHtml}</div>
        </section>
        <section class="tab-panel" ${tab === 'bag' ? '' : 'hidden'}>${bag}</section>
        <section class="tab-panel" ${tab === 'badges' ? '' : 'hidden'}><div class="badge-grid">${badgesHtml}</div>
          <p class="muted small">${PG.gyms().every(g => s.badges.includes(g.id))
            ? `${ribbonIcon()} ${PG.t('All badges earned: the {league} at {town} is open!', { league: PG.region().leagueName, town: PG.region().leagueTown })}`
            : PG.t('Earn all {count} badges to enter the {league} at {town} (gold ★ on the map).', { count: PG.gyms().length, league: PG.region().leagueName, town: PG.region().leagueTown })}</p></section>
        <section class="tab-panel" ${tab === 'options' ? '' : 'hidden'}>
          ${languageAndSoundPanels()}
          <div class="sound-panel">
            <h4>${uiIcon('swords')} ${PG.t('Battle screen')}</h4>
            <span class="opt-label">${PG.t('Calm camera')}<small>${PG.t('No screen shake or zoom in battles')}</small></span>
            <div class="tcard-toggle" role="group" aria-label="${PG.t('Calm camera')}">${[[false, PG.t('Off')], [true, PG.t('On')]].map(([on, label]) =>
              `<button class="${PG.calmCamera() === on ? 'on' : ''}" data-act="calm-camera" data-on="${on}" aria-pressed="${PG.calmCamera() === on}">${label}</button>`).join('')}</div>
          </div>
          <div class="sound-panel">
            <span class="opt-label">${PG.t('New battle engine')}<small>${PG.t('Wild and trainer battles use the Pixelmon Battle engine and battle screen; Off goes back to the old battles. PvP always uses the new engine')}</small></span>
            <div class="tcard-toggle" role="group" aria-label="${PG.t('New battle engine')}">${[[false, PG.t('Off')], [true, PG.t('On')]].map(([on, label]) =>
              `<button class="${PG.pbBattleOn() === on ? 'on' : ''}" data-act="pb-battle" data-on="${on}" aria-pressed="${PG.pbBattleOn() === on}">${label}</button>`).join('')}</div>
          </div>
          ${PG.pbBattleOn() ? `<div class="sound-panel">
            <span class="opt-label">${PG.t('Battle resolution')}<small>${PG.t('Sharp draws the battle at full resolution, Smooth at half for more frames per second; Auto starts sharp and lowers it when the device slows down')}</small></span>
            <div class="tcard-toggle" role="group" aria-label="${PG.t('Battle resolution')}">${[['auto', PG.t('Auto')], ['sharp', PG.t('Sharp')], ['smooth', PG.t('Smooth')]].map(([quality, label]) =>
              `<button class="${PG.pbQuality() === quality ? 'on' : ''}" data-act="pb-quality" data-quality="${quality}" aria-pressed="${PG.pbQuality() === quality}">${label}</button>`).join('')}</div>
          </div>` : ''}
          ${this.offlinePanel()}
          <div class="sound-panel credits-panel">
            <span class="opt-label">${PG.t('Credits')}<small>${PG.t('Who made the pictures, data and fonts in this game')}</small></span>
            <button class="btn" data-act="credits">${PG.t('View')}</button>
          </div>
          <div class="help">${this.controlsHelp()}</div>
          <div class="row"><button class="btn" data-act="title">${uiIcon('home')} ${PG.t('Main menu')}</button><button class="btn" data-act="save">${itemIcon('journal')} ${PG.t('Save')}</button><button class="btn danger" data-act="reset">${PG.t('Reset game')}</button></div>
        </section>`, { cls: 'wide' });
      bindVolumeSliders(box);
      if (tab === 'options') this.refreshOfflinePanel();
      if (this.swapFrom) box.querySelector(`.pc-card[data-uid="${this.swapFrom.uid}"]`)?.classList.add('picked');
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const m = s.party.find(mon => mon.uid === b.dataset.uid);
        switch (b.dataset.act) {
          case 'close': this.partySwap = false; this.swapFrom = null; this.closeModal(); return;
          case 'tab': this.menuTab = b.dataset.tab; this.openMenu(game); return;
          case 'swap-mode': this.partySwap = !this.partySwap; this.swapFrom = null; this.openMenu(game); return;
          case 'credits': this.openCredits(() => this.openMenu(game)); return;
          case 'sound': setSoundOn(b.dataset.on === 'true'); this.openMenu(game); return;
          case 'calm-camera': PG.setCalmCamera(b.dataset.on === 'true'); this.openMenu(game); return;
          case 'pb-battle': PG.setPbBattleOn(b.dataset.on === 'true'); this.openMenu(game); return;
          case 'pb-quality': PG.setPbQuality(b.dataset.quality); this.openMenu(game); return;
          case 'language':
            if (b.dataset.lang === PG.lang) return;
            game.save();
            PG.setLanguage(b.dataset.lang);
            return;
          case 'card': this.openTrainerCard(game, () => this.openMenu(game)); return;
          case 'dex': this.openDex(game, () => this.openMenu(game)); return;
          case 'eggs': this.openEggs(game, () => this.openMenu(game)); return;
          case 'trade': this.openTrade(game, () => this.openMenu(game)); return;
          case 'friends': this.openFriends(game, () => this.openMenu(game)); return;
          case 'offline-download': this.startOfflineDownload(); return;
          case 'info':
            if (this.partySwap) { this.pickPartySwap(s.party, m); break; }
            this.openSummary(game, m, () => this.openMenu(game)); return;
          case 'use-item': this.openItemTarget(game, b.dataset.id, Boolean(b.dataset.give)); return;
          // Pokémon Box Link: mở PC như ở Poké Center, từ bất cứ đâu
          case 'box-link': this.openCenter(game); return;
          case 'title': this.closeModal(); game.save(); game.showTitle(); return;
          case 'save': game.save(); this.toast(PG.t('Game saved.')); return;
          case 'reset':
            if (!confirm(PG.CloudSave.user ? PG.t('Delete your save, including the cloud copy, and start over?') : PG.t('Delete your save and start over?'))) return;
            game.reset(); return;
        }
        game.save();
        this.updateWorldHud(game);
        this.openMenu(game);
      };
    },

    // ---------- Pokémon details: card, moves, stats / move info, type matchups ----------
    // moveId: chiêu đang xem ở cột phải (không có thì cột phải là chỉ số)
    // ba thẻ (Thông tin / Chỉ số / Chiêu thức) để trang không dài phải cuộn mãi; mở lại thì giữ thẻ đang xem
    openSummary(game, mon, back, moveId, tab = 'info') {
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
      // chỉ số gốc (tính cách trung tính) → chỉ số thật, để thấy tính cách cộng/trừ bao nhiêu
      const natureChange = (key) => `${STAT_NAMES[key]} ${mon[key] - mon.natureBonus(key)} → ${mon[key]}`;
      const natureEffect = nature.up ? `${natureChange(nature.up)}, ${natureChange(nature.down)}` : PG.t('no effect');
      // mũi tên và số cho biết tính cách tăng/giảm chỉ số nào, bao nhiêu
      const natureMark = (key) => key === nature.up ? ` <b class="nature-up">▲ +${mon.natureBonus(key)}</b>`
        : key === nature.down ? ` <b class="nature-down">▼ −${-mon.natureBonus(key)}</b>` : '';
      const learnable = mon.learnableMoves().length;
      const ownedCandies = CANDY_IDS.filter(id => s.items[id]);
      const canFeed = mon.level < 100;
      // Chăm sóc: độ thân thiết, xoa đầu / chơi cùng (có thời gian chờ), cho ăn quả (growth-rules.js)
      const careBlock = () => {
        const now = Date.now();
        const isMax = mon.friendship >= PG.MAX_FRIENDSHIP;
        const careButton = (kind, label) => {
          const waitMinutes = Math.ceil(mon.careWaitMs(kind, now) / MINUTE_MS);
          return `<button class="btn sm" data-act="care" data-kind="${kind}" ${waitMinutes || isMax ? 'disabled' : ''}>${label}${waitMinutes ? ` · ${PG.t('{minutes} min', { minutes: waitMinutes })}` : ''}</button>`;
        };
        const treats = TREAT_IDS.filter(id => s.items[id]);
        return `<div class="pd-care">
          <div class="pd-care-head"><span>♥ ${PG.t('Friendship')}</span><b>${formatFriendship(mon.friendship)}/${PG.MAX_FRIENDSHIP}</b></div>
          <div class="bar friendship"><div style="width:${(mon.friendship / PG.MAX_FRIENDSHIP) * 100}%"></div></div>
          <div class="pd-care-actions">${careButton('pet', PG.t('Pet'))}${careButton('play', PG.t('Play'))}
            ${treats.map(id => `<button class="btn sm" data-act="treat" data-id="${id}" title="${ITEMS[id].name}: ${ITEMS[id].desc}" ${isMax ? 'disabled' : ''}>${itemIcon(id)} ×${s.items[id]}</button>`).join('')}</div>
          <small>${isMax ? PG.t('{name} trusts you completely.', { name: mon.name }) : PG.t('Pet it, play with it, feed it berries and battle together to grow closer.')}</small>
        </div>`;
      };
      // Tiến hoá Mega ngoài trận, giữ tới khi cho trở lại: khi cầm đúng đá Mega, hay thân thiết tối đa với loài có dạng Mega.
      // Dạng hoá trong trận (battleForm) không đổi ở đây.
      const megaForm = mon.megaForm();
      // ngoại hình (Unown B, Vivillon Icy Snow, Furfrou tỉa kiểu Heart...); loài không có ngoại hình thì không hiện
      const lookName = mon.lookName();
      const megaBlock = !megaForm || mon.battleForm ? '' : `<div class="pd-candy">
        ${itemIcon(SPECIES[megaForm].stone)}
        <span><b>${SPECIES[megaForm].name}</b><small>${mon.megaFrom ? PG.t('Stays Mega Evolved until you change it back. Only one Pokémon can be Mega Evolved at a time.')
          : mon.item === SPECIES[megaForm].stone ? PG.t('{item}: it can Mega Evolve now or once in each battle.', { item: ITEMS[mon.item].name })
          : PG.t('Full friendship: it can Mega Evolve without a Mega Stone.')}</small></span>
        <button class="btn sm" data-act="mega">${mon.megaFrom ? PG.t('Change back') : PG.t('Mega Evolve')}</button>
      </div>`;
      // G-Max Factor (Max Soup, hay sinh ra đã có): Gigantamax trong trận bằng nút Mega; loài trước tiến hoá thì báo sẽ hoá được sau này
      const gmaxForm = mon.gmaxForm();
      const gmaxBlock = !mon.gmaxFactor || (!gmaxForm && !mon.data.evolves) ? '' : `<div class="pd-candy">
        ${itemIcon('dynamax_band')}
        <span><b>G-Max Factor</b><small>${gmaxForm ? PG.t('It can Gigantamax once in each battle: press the Mega button.')
          : PG.t('It will be able to Gigantamax once it evolves.')}</small></span>
      </div>`;
      // Đổi dạng bằng đồ quan trọng đang có (đồ điện cho Rotom, DNA Splicers...): mỗi món một nút như khi cho ăn kẹo; mật hoa và món cầm
      // thì dùng / đưa từ túi. Thiếu Pokémon để ghép trong đội (Zekrom, Reshiram cho Kyurem) thì nút mờ kèm lời nhắc cần con nào
      const formItems = mon.formKeyItems().filter(id => s.items[id] && mon.itemForms(id).length);
      const isFormReady = id => listPickableForms(s.party, mon, id).length > 0;
      const fusionPartners = [...new Set(formItems.flatMap(id => mon.itemForms(id)).map(form => SPECIES[form].fusePartner).filter(Boolean))];
      const formNote = mon.fusedWith ? PG.t('Fused with {partner}.', { partner: escapeHtml(mon.fusedWith.name) })
        : formItems.some(isFormReady) ? PG.t('Form: {form}', { form: mon.data.name })
        : PG.t('Needs {partner} in your party', { partner: fusionPartners.map(partnerId => SPECIES[partnerId].name).join(' / ') });
      const formBlock = !formItems.length ? '' : `<div class="pd-candy">
        ${itemIcon(formItems[0])}
        <span><b>${mon.fusedWith ? PG.t('Separate') : PG.t('Change form')}</b><small>${formNote}</small></span>
      </div>
      <div class="pd-candy-list">${formItems.map(id => `<button class="btn sm" data-act="form" data-id="${id}" title="${ITEMS[id].name}: ${ITEMS[id].desc}" ${isFormReady(id) ? '' : 'disabled'}>${itemIcon(id)} ${ITEMS[id].name}</button>`).join('')}</div>`;
      // Hệ của Arceus: hệ Thường và hệ của mỗi Plate nó đã dùng, chọn lúc nào cũng được (mỗi nút một hệ, hệ đang mang thì mờ)
      const typeForms = mon.rememberedForms();
      const typeBlock = typeForms.length < 2 ? '' : `<div class="pd-candy">
        ${itemIcon(SPECIES[typeForms[1]].formItem)}
        <span><b>${PG.t('Change type')}</b><small>${PG.t('Pick one of the types of the Plates it has used.')}</small></span>
      </div>
      <div class="pd-candy-list">${typeForms.map(id => `<button class="btn sm" data-act="pick-form" data-id="${id}" ${id === mon.species ? 'disabled' : ''}>${typeBadge(SPECIES[id].types[0])}</button>`).join('')}</div>`;
      // dạng không có dòng tiến hoá riêng (Silvally hệ Lửa, Maushold bốn con) hiện dòng tiến hoá của loài gốc
      const hasOwnLine = SPECIES[mon.baseSpecies].evolutions || evolutionRoot(mon.baseSpecies) !== mon.baseSpecies;
      const lineSpecies = hasOwnLine ? mon.baseSpecies : SPECIES[mon.baseSpecies].formOf || mon.baseSpecies;
      // loài chưa gặp lần nào thì hiện bóng đen và ???, như Pokédex (dòng tiến hoá, bảng chiêu theo loài gốc khi đang Mega)
      const known = id => id === lineSpecies || s.seen.includes(id) || s.caught.includes(id);
      const evolutionHtml = evolutionLine(lineSpecies, known);
      // mọi chiêu học theo cấp của cả dòng tiến hoá, mỗi chiêu lấy cấp sớm nhất
      const learnset = [];
      for (const [level, id] of [...PG.fullLearnset(mon.baseSpecies)].sort((a, b) => a[0] - b[0])) {
        if (!learnset.some(([, other]) => other === id)) learnset.push([level, id]);
      }
      const learnedCount = learnset.filter(([level]) => level <= mon.level).length;

      const statsPanel = () => {
        const stats = Object.keys(STAT_NAMES).map(key => [key, statValue(mon, key)]);
        return `<section class="pd-panel">
          <h3>${PG.t('Stats')}</h3>
          ${statHexagon(mon, TYPES[mainType].color)}
          <div class="pd-stats">${stats.map(([key, value]) => `
            <span>${STAT_NAMES[key]}${natureMark(key)}</span>
            <span class="bar"><div style="width:${statRatio(mon, key) * 100}%; background:${STAT_COLORS[key]}"></div></span>
            <b>${value}</b><small>IV ${mon.ivs[key]} · EV ${mon.evs[key]}</small>`).join('')}
            <hr class="pd-sep"><span class="pd-total">${PG.t('Total')}</span><span class="pd-total"></span><b class="pd-total">${stats.reduce((sum, [, value]) => sum + value, 0)}</b><small class="pd-total">IV ${PG.ivPercent(mon.ivs)}%</small>
          </div>
          <p class="pd-note">${PG.t('Nature: {nature} ({effect})', { nature: `<b>${nature.name}</b>`, effect: natureEffect })}</p>
          <p class="pd-note">${PG.t('Effort points (EV): {count}/{max}. Defeating Pokémon raises the stat they are best at; candy gives none.', { count: `<b>${PG.countEvs(mon.evs)}</b>`, max: PG.MAX_EV_TOTAL })}</p>
        </section>`;
      };
      const movePanel = (id) => {
        const m = MOVES[id];
        const [kindIcon] = (KIND_LABEL[m.kind] || m.kind).split(' ');
        // engine trận mới không có PP (giới hạn lượt dùng riêng): ẩn ô PP khi bật nó
        const tiles = [[PG.t('Power'), m.power || '—'], ...(PG.pbBattleOn() ? [] : [['PP', PG.movePP(m)]]), [PG.t('Cooldown'), PG.moveCooldown(mon, m).toFixed(1) + 's'], [PG.t('Reach'), MOVE_REACH[m.kind]]];
        return `<section class="pd-panel pd-move-info" style="--c:${TYPES[m.type].color}">
          <div class="pd-move-head"><h3>${m.name}</h3>${typeBadge(m.type)}${categoryIcon(m)}<button class="pd-close" data-act="hide-move" title="${PG.t('Close')}" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
          <div class="pd-move-art"><span>${kindIcon}</span><small>${KIND_LABEL[m.kind] || m.kind}</small></div>
          <div class="pd-tiles">${tiles.map(([label, value]) => `<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>
          <ul class="pd-move-desc">${moveDetails(m).map(line => `<li>${line}</li>`).join('')}</ul>
        </section>`;
      };

      const tabs = [['info', PG.t('Info')], ['stats', PG.t('Stats')], ['moves', `${PG.t('Moves')}${learnable ? ` <span class="dot-new">${learnable}</span>` : ''}`]];
      const box = this.modal(`
        <div class="modal-head"><h2>${PG.t('Pokémon details')}</h2>
          <div class="tcard-toggle">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-tab="${k}">${l}</button>`).join('')}</div>
          <button class="tcard-close" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        <div class="pd">
         <div class="pd-pane" data-pane="info" ${tab === 'info' ? '' : 'hidden'}>
          <section class="pd-card" style="--c1:${TYPES[mainType].color}; --c2:${TYPES[secondType].color}">
            ${mon.shiny ? `<span class="pd-shiny" title="Shiny">${SHINY_STAR}</span>` : ''}
            <h2 class="pd-name">${mon.name}${nameMarks(mon)}</h2>
            <div class="pd-types">${mon.types.map(typeBadge).join('')} ${statusPill(mon)}</div>
            <div class="pd-art">
              ${siblings.length > 1 ? `<button class="pd-nav" data-act="nav" data-step="-1" title="${PG.t('Previous')}" aria-label="${PG.t('Previous')}"></button>` : ''}
              ${animatedPortraitImg(mon.species, mon)}
              ${siblings.length > 1 ? `<button class="pd-nav next" data-act="nav" data-step="1" title="${PG.t('Next')}" aria-label="${PG.t('Next')}"></button>` : ''}
            </div>
            <p class="pd-tag">${partyIdx === 0 ? PG.t('Lead of your party') : partyIdx > 0 ? PG.t('Party slot {slot}', { slot: partyIdx + 1 }) : PG.t('In storage')}${mon.fainted ? ` · ${PG.t('Fainted')}` : ''}</p>
            <div class="pd-bars">
              <div class="bar"><div style="width:${hp * 100}%;background:${hpColor(hp)}"></div></div>
              <small>HP ${mon.hp}/${mon.maxHp}</small>
              <div class="bar xp"><div style="width:${mon.xpProgress() * 100}%"></div></div>
              <small>${mon.level < 100 ? `XP ${Math.floor(mon.xpProgress() * 100)}% · ${PG.t('{next} to Lv {level}', { next: mon.xpToNext().toLocaleString(), level: mon.level + 1 })}` : PG.t('Max level')}</small>
            </div>
            <div class="pd-candy">
              ${itemIcon('rare_candy')}
              <span><b>${canFeed ? PG.t('Feed candy') : PG.t('Max level')}</b><small>${ownedCandies.length ? PG.t('Candy gives XP but no effort points.') : PG.t('No candy. Buy some at the Poké Mart.')}</small></span>
            </div>
            ${ownedCandies.length ? `<div class="pd-candy-list">${ownedCandies.map(id => `<button class="btn sm" data-act="feed" data-id="${id}" title="${ITEMS[id].name}: ${ITEMS[id].desc}" ${canFeed ? '' : 'disabled'}>${itemIcon(id)} ×${s.items[id]}</button>`).join('')}</div>` : ''}
            ${careBlock()}
            ${megaBlock}
            ${gmaxBlock}
            ${formBlock}
            ${typeBlock}
            <div class="pd-foot"><span>Pokédex <b>#${String(mon.data.dex).padStart(3, '0')}</b></span>${lookName ? `<span>${PG.t('Form')} <b>${lookName}</b></span>` : ''}<span>${PG.t('Level')} <b>${mon.level}</b></span></div>
          </section>
          <div class="pd-col">
          <section class="pd-panel pd-hold">
            <h3>${PG.t('Held item')}</h3>
            <div class="pd-item">${item
              ? `<span class="shop-icon">${itemIcon(mon.item, 'large')}</span><div class="shop-info"><b>${item.name}</b><p>${item.desc}</p></div>
                 <button class="btn sm" data-act="take">${PG.t('Take')}</button>`
              : `<div class="shop-info"><p>${PG.t('Not holding anything.')}</p></div>
                 ${holdables.map(id => `<button class="btn sm" data-act="give" data-id="${id}">${PG.t('Give {item}', { item: `${itemIcon(id)} ${ITEMS[id].name} (${s.items[id]})` })}</button>`).join('')}`}
            </div>
            <div class="row">
              ${partyIdx > 0 ? `<button class="btn sm" data-act="lead">${PG.t('Make lead')}</button>` : ''}
              ${s.box.includes(mon) ? `<button class="btn sm primary" data-act="join">${PG.t('Add to party')}</button>` : ''}
              ${partyIdx >= 0 || s.box.includes(mon) ? `<button class="btn sm danger" data-act="release">${itemIcon(mon.ball)} ${PG.t('Release')}</button>` : ''}
            </div>
          </section>
          <section class="pd-panel"><h3>${PG.t('Evolution')}</h3><div class="pd-evo-line">${evolutionHtml}</div></section>
          </div>
         </div>
         <div class="pd-pane" data-pane="stats" ${tab === 'stats' ? '' : 'hidden'}>
          ${statsPanel()}
          <section class="pd-panel"><h3>${PG.t('Type matchups')}</h3><div class="pd-rel-grid">${typeRelations(mon.types)}</div></section>
         </div>
         <div class="pd-pane" data-pane="moves" ${tab === 'moves' ? '' : 'hidden'}>
          <div class="pd-col">
          <section class="pd-panel">
            <h3>${PG.t('Moves ({count}/{max})', { count: mon.moves.length, max: CONFIG.MAX_MOVES })}</h3>
            <div class="pd-move-list">${mon.moves.map(id => {
              const m = MOVES[id];
              return `<button class="pd-move ${id === moveId ? 'on' : ''}" data-act="move" data-id="${id}" style="--c:${TYPES[m.type].color}">
                <i>${typeIcon(m.type)}</i>
                <span><b>${m.name}</b><small>${categoryIcon(m)} ${KIND_LABEL[m.kind] || m.kind}${m.power ? ` · ${PG.t('{power} power', { power: m.power })}` : ''}</small></span>
                <em title="${PG.t('Cooldown at the current HP')}">${PG.moveCooldown(mon, m).toFixed(1)}s</em>
              </button>`;
            }).join('')}</div>
            <button class="btn primary pd-wide" data-act="moves">${PG.t('Change moves')}${learnable ? ` <span class="dot-new">${learnable}</span>` : ''}</button>
          </section>
          <div class="pd-move-slot">${moveId ? movePanel(moveId) : ''}</div>
          </div>
          <section class="pd-panel">
            <h3>${PG.t('Learnset')} <small>${PG.t('{count}/{total} learned', { count: learnedCount, total: learnset.length })}</small></h3>
            <div class="pd-learn-list">${learnset.map(([level, id]) => {
              const m = MOVES[id];
              const state = mon.moves.includes(id) ? PG.t('Known') : level <= mon.level ? PG.t('Learned') : `Lv ${level}`;
              return `<button class="pd-move pd-learn-row ${level <= mon.level ? '' : 'locked'}" data-act="move" data-id="${id}" style="--c:${TYPES[m.type].color}">
                <i>${typeIcon(m.type)}</i><span><b>${m.name}</b><small>${categoryIcon(m)}${m.power ? ` ${PG.t('{power} power', { power: m.power })}` : ''}</small></span><em>${state}</em>
              </button>`;
            }).join('')}</div>
          </section>
         </div>
        </div>`, { cls: 'detail tcard-modal' });
      const reopen = () => this.openSummary(game, mon, back, moveId, tab);
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'close': this.closeModal(); this.updateWorldHud(game); if (back) back(); return;
          case 'moves': this.openMoves(game, mon, reopen); return;
          case 'nav': {
            const i = siblings.indexOf(mon), n = siblings.length;
            this.openSummary(game, siblings[(i + Number(b.dataset.step) + n) % n], back, null, tab);
            return;
          }
          // đổi thẻ tại chỗ, không dựng lại cả hộp
          case 'tab':
            tab = b.dataset.tab;
            box.querySelectorAll('[data-act="tab"]').forEach(el => el.classList.toggle('on', el === b));
            box.querySelectorAll('.pd-pane').forEach(el => { el.hidden = el.dataset.pane !== tab; });
            box.scrollTop = 0;
            return;
          // chọn chiêu chỉ thay ô chi tiết chiêu tại chỗ, không dựng lại cả hộp (tránh hộp nảy lên mỗi lần bấm)
          case 'move':
          case 'hide-move': {
            moveId = b.dataset.act === 'move' && b.dataset.id !== moveId ? b.dataset.id : null;
            box.querySelector('.pd-move-slot').innerHTML = moveId ? movePanel(moveId) : '';
            box.querySelectorAll('.pd-move').forEach(el => el.classList.toggle('on', el.dataset.id === moveId));
            // bảng chiêu nằm dưới: cuộn cho thấy ô chi tiết chiêu vừa mở
            if (moveId && b.classList.contains('pd-learn-row')) box.querySelector('.pd-move-info').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            return;
          }
          // kẹo: dùng đúng luồng lên cấp sẵn có (có thể học chiêu, tiến hoá), xong mở lại trang này
          case 'feed':
          case 'form':
            this.useItem(game, b.dataset.id, mon).then(() => { game.save(); this.updateWorldHud(game); reopen(); });
            return;
          case 'pick-form':
            if (!mon.rememberedForms().includes(b.dataset.id)) return;
            this.changeMonForm(game, mon, b.dataset.id).then(() => { game.save(); reopen(); });
            return;
          // chăm sóc chỉ thay khối độ thân thiết tại chỗ (không dựng lại cả hộp) và thả một trái tim lên ảnh Pokémon
          case 'care':
          case 'treat': {
            const before = mon.friendship;
            const done = b.dataset.act === 'care' ? Promise.resolve(mon.care(b.dataset.kind, Date.now())) : this.useItem(game, b.dataset.id, mon);
            done.then(() => {
              if (mon.friendship <= before) return;
              if (b.dataset.act === 'care') this.toast(PG.t('{name} looks happy! Friendship +{amount}', { name: mon.name, amount: formatFriendship(mon.friendship - before) }));
              box.querySelector('.pd-care').outerHTML = careBlock();
              showHeart(box.querySelector('.pd-art'));
              game.save();
            });
            return;
          }
          case 'lead': this.setLead(game, s.party.indexOf(mon)); break;
          // Pokémon trong kho (chỉ xem được từ Kho PC) vào đội nếu còn chỗ
          case 'join':
            if (s.party.length >= CONFIG.PARTY_SIZE) { this.toast(PG.t('Party is full — tap a party slot to make room.')); return; }
            s.box.splice(s.box.indexOf(mon), 1);
            s.party.push(mon);
            break;
          case 'give': this.giveItem(game, mon, b.dataset.id); break;
          case 'take': this.takeItem(game, mon); break;
          case 'release':
            this.releaseMon(game, mon, (released) => {
              if (!released) { reopen(); return; }
              this.closeModal(); this.updateWorldHud(game); if (back) back();
            });
            return;
          // Mega ngoài trận: mỗi lúc chỉ một con giữ dạng Mega (như mỗi trận chỉ một), con khác đang Mega trở lại dạng thường
          case 'mega':
            if (mon.megaFrom) mon.revertMega();
            else {
              const before = mon.name;
              for (const other of [...s.party, ...s.box]) if (!other.battleForm) other.revertMega();
              mon.megaEvolve(mon.megaForm(), false);
              PG.Audio.sfx('levelUp');
              this.toast(PG.t('{name} has Mega Evolved into {form}!', { name: before, form: mon.data.name }));
            }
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
      this.toast(PG.t('{name} is now holding the {item}.', { name: mon.name, item: ITEMS[id].name }));
      this.syncHeldForm(game, mon);
    },

    // Sau khi đổi món cầm: Arceus, Silvally, Giratina... mang dạng của món mới (form-rules.js); dạng mới vào Pokédex
    syncHeldForm(game, mon) {
      const before = mon.name;
      if (!mon.syncForm()) return;
      game.markCaught(mon.species);
      this.toast(PG.t('{name} changed into {form}!', { name: before, form: mon.data.name }));
    },

    // Chọn Pokémon trong đội để dùng một món trong túi (give: đưa cho cầm); xong quay lại túi
    openItemTarget(game, id, give = !ITEMS[id].use) {
      const s = game.state;
      const backToBag = () => { this.menuTab = 'bag'; this.openMenu(game); };
      const cards = s.party.map((m, i) => (canUseItemOn(id, m, give, s.party)
        ? `<div class="card-link" data-act="target" data-i="${i}" title="${PG.t('Use on {name}', { name: m.name })}">${monCard(m)}</div>`
        : `<div class="card-disabled">${monCard(m)}</div>`)).join('');
      const box = this.modal(`
        <div class="modal-head"><h2>${itemIcon(id)} ${ITEMS[id].name} ×${ownedCount(s, id)}</h2><button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        <p class="muted small">${PG.t('Choose a Pokémon.')}</p>
        <div class="list">${cards}</div>`, { cls: 'wide' });
      box.onclick = async (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { backToBag(); return; }
        await this.useItem(game, id, s.party[+b.dataset.i], give);
        game.save();
        this.updateWorldHud(game);
        if (ownedCount(s, id) && s.party.some(m => canUseItemOn(id, m, give, s.party))) this.openItemTarget(game, id, give);
        else backToBag();
      };
    },

    async useItem(game, id, mon, give = !ITEMS[id].use) {
      const s = game.state, item = ITEMS[id], effect = item.berry || item;
      if (!s.items[id] || !canUseItemOn(id, mon, give, s.party)) return;
      if (give) { this.giveItem(game, mon, id); return; }
      if (item.tm) {
        // đĩa chỉ mất khi Pokémon học được chiêu; bỏ qua chiêu mới thì giữ đĩa
        this.closeModal();
        await this.offerMove(mon, item.tm);
        if (mon.moves.includes(item.tm)) s.items[id]--;
        return;
      }
      if (item.evolution) {
        // chọn "Not now" thì giữ lại viên đá; đồ quan trọng (cuộn bí kíp của Kubfu) dùng xong vẫn còn
        this.closeModal();
        const { into } = mon.itemEvolution(id);
        if (!(await this.confirmEvolve(mon, into))) return;
        if (!item.key) s.items[id]--;
        await this.evolveMon(game, mon, into);
        return;
      }
      if (item.forms) {
        // đổi dạng: chọn dạng (DNA Splicers ghép với Zekrom hoặc Reshiram); đồ quan trọng còn nguyên, mật hoa uống là hết và Plate dùng
        // lên Arceus là mất, con đó nhớ món ấy (mở dạng trong trận, hệ chọn được của Arceus); đóng bảng chọn thì giữ món
        this.closeModal();
        const into = await this.pickForm(game, mon, id);
        if (!into) return;
        if (!item.key) {
          s.items[id]--;
          mon.rememberFormItem(id);
        }
        await this.changeMonForm(game, mon, into);
        return;
      }
      if (item.ivTraining === 'one') {
        // Bottle Cap: người chơi chọn chỉ số; đóng bảng chọn thì giữ lại nắp chai
        this.closeModal();
        const stat = await this.pickIvStat(mon);
        if (!stat) return;
        s.items[id]--;
        mon.hyperTrain([stat]);
        PG.Audio.sfx('levelUp');
        this.toast(PG.t('{name}\'s {stat} IV is now {iv}!', { name: mon.name, stat: STAT_NAMES[stat], iv: PG.MAX_IV }));
        return;
      }
      // đồ quan trọng (Poké Flute) dùng mãi không hết
      if (!item.key) s.items[id]--;
      if (effect.healHp || effect.healRatio) {
        const hpBefore = mon.hp;
        mon.hp = Math.min(mon.maxHp, mon.hp + (effect.healHp || Math.floor(mon.maxHp * effect.healRatio)));
        PG.Audio.sfx('heal');
        this.toast(PG.t('{name} recovered {hp} HP.', { name: mon.name, hp: mon.hp - hpBefore }));
      } else if (item.reviveRatio) {
        mon.hp = Math.max(1, Math.floor(mon.maxHp * item.reviveRatio));
        PG.Audio.sfx('heal');
        this.toast(PG.t('{name} was revived!', { name: mon.name }));
      } else if (effect.cures) {
        mon.status = null;
        PG.Audio.sfx('heal');
        this.toast(PG.t('{name} was cured!', { name: mon.name }));
      } else if (id === 'rare_candy') {
        this.closeModal();
        this.giveXp(mon, mon.xpToNext());
        await this.processXp(game, PG.t('{name} ate a Rare Candy!', { name: mon.name }));
      } else if (item.xp) {
        this.closeModal();
        this.giveXp(mon, item.xp);
        await this.processXp(game, PG.t('{name} ate the {item}!', { name: mon.name, item: item.name }));
      } else if (item.effort) {
        const { stat, amount } = item.effort;
        const before = mon.evs[stat];
        mon.trainEffort(stat, amount);
        PG.Audio.sfx('heal');
        this.toast(PG.t('{name}\'s {stat} effort points: {from} → {to}', { name: mon.name, stat: STAT_NAMES[stat], from: before, to: mon.evs[stat] }));
      } else if (item.mint) {
        mon.changeNature(item.mint);
        PG.Audio.sfx('heal');
        this.toast(PG.t('{name}\'s nature is now {nature}!', { name: mon.name, nature: PG.NATURES[item.mint].name }));
      } else if (item.ivTraining) {
        mon.hyperTrain(PG.STAT_KEYS);
        PG.Audio.sfx('levelUp');
        this.toast(PG.t('All of {name}\'s IVs are now {iv}!', { name: mon.name, iv: PG.MAX_IV }));
      } else if (item.gmaxFactor) {
        mon.gmaxFactor = true;
        PG.Audio.sfx('levelUp');
        this.toast(PG.t('{name} now has the G-Max Factor!', { name: mon.name }));
      } else if (item.treat) {
        const before = mon.friendship;
        mon.gainFriendship(item.treat.friendship);
        PG.Audio.sfx('heal');
        this.toast(PG.t('{name} ate the {item}! Friendship +{amount}', { name: mon.name, item: item.name, amount: formatFriendship(mon.friendship - before) }));
      }
    },

    takeItem(game, mon) {
      if (!mon.item) return;
      const s = game.state;
      s.items[mon.item] = (s.items[mon.item] || 0) + 1;
      this.toast(PG.t('Took the {item} from {name}.', { item: ITEMS[mon.item].name, name: mon.name }));
      mon.item = null;
      // bỏ đá thì hết dạng Mega hoá ngoài trận, trừ khi thân thiết tối đa (vẫn hoá được không cần đá)
      if (mon.megaFrom && mon.megaForm() !== mon.species) mon.revertMega();
      this.syncHeldForm(game, mon);
    },

    // Thả Pokémon về tự nhiên: hỏi lại bằng thẻ kiểu Trainer Card (thay chỗ cửa sổ đang mở, cùng khung với màn bắt Pokémon);
    // thả thì nhận lại quả bóng đã bắt nó, món nó đang cầm và Pokémon đang ghép vào nó. Đội luôn còn ít nhất một con.
    // after(released): mở lại màn trước, released là đã thả hay giữ lại.
    releaseMon(game, mon, after) {
      const s = game.state;
      const list = s.party.includes(mon) ? s.party : s.box;
      if (list === s.party && s.party.length === 1) { this.toast(PG.t('You need at least one Pokémon with you.')); return; }
      const { tradeHead, tradeView, sectionHead, itemChip } = UI.markup;
      const name = escapeHtml(mon.name);
      const box = this.modal(tradeView(tradeHead(PG.t('Release {name}?', { name }), { closeAct: 'keep', closeLabel: PG.t('Keep it') }), `
        <section class="catch-stage" style="--c:${TYPES[mon.types[0]].color}">
          <div class="catch-target">${portraitImg(mon.species, mon)}</div>
          <b>${name}${nameMarks(mon)}</b>
          <small>Lv ${mon.level}</small>
          <p class="catch-note">${PG.t('It goes back to the wild and cannot be brought back.')}</p>
        </section>
        ${sectionHead(PG.t('You get back'))}
        <div class="trade-grid">${itemChip(mon.ball, 1)}${mon.item ? itemChip(mon.item, 1) : ''}${mon.fusedWith ? `<div class="trade-chip" style="--c:${TYPES[mon.fusedWith.types[0]].color}">
          ${portraitImg(mon.fusedWith.species, mon.fusedWith)}<span class="trade-info"><b>${escapeHtml(mon.fusedWith.name)}</b><small>Lv ${mon.fusedWith.level}</small></span></div>` : ''}</div>`,
      `<button class="btn" data-act="keep">${PG.t('Keep it')}</button><button class="btn primary" data-act="release">${PG.t('Release')}</button>`),
      { cls: 'tcard-modal trade-modal rank-popup' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const released = b.dataset.act === 'release';
        if (released) {
          if (mon.item) s.items[mon.item] = (s.items[mon.item] || 0) + 1;
          if (mon.fusedWith) game.receivePokemon(mon.unfuse());
          list.splice(list.indexOf(mon), 1);
          s.balls[mon.ball] = game.ballCount(mon.ball) + 1;
          game.save();
          this.toast(PG.t('{name} went back to the wild. You got back a {ball}.', { name, ball: ITEMS[mon.ball].name }));
        }
        after(released);
      };
    },

    // ---------- Poke Center: heal + storage grid ----------
    // Kho PC kiểu Trainer Card: Pokémon đứng trên bóng Poké Ball mờ (như ô đội hình của thẻ), thuộc tính bằng icon (hệ, giới tính,
    // món đang cầm, sao shiny ở góc như trang chi tiết). Thẻ gọn, không nút: chạm thẻ mở trang chi tiết (thêm vào đội, chiêu, món cầm,
    // thả về tự nhiên...); chạm ô đội hình để gửi Pokémon về kho.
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
      const { tradeHead, tradeView, sectionHead } = UI.markup;
      const slots = Array.from({ length: CONFIG.PARTY_SIZE }, (_, i) => {
        const m = s.party[i];
        const action = this.partySwap ? PG.t('Reorder') : PG.t('Remove from party');
        return m ? `<button class="pc-slot ${i === 0 ? 'lead' : ''} ${m === this.swapFrom ? 'picked' : ''}" data-act="${this.partySwap ? 'swap' : 'remove'}" data-uid="${m.uid}" title="${action}" aria-label="${escapeHtml(m.name)}: ${action}">
            ${portraitImg(m.species, m)}<b>Lv ${m.level}</b>${i === 0 ? `<span class="lead-tag">${PG.t('LEAD')}</span>` : ''}</button>`
          : '<span class="pc-slot empty"></span>';
      }).join('');
      const card = (m) => {
        const inParty = s.party.indexOf(m);
        return pokemonTile(m, inParty >= 0 ? inParty + 1 : 0, inParty >= 0);
      };
      const sortLabels = { party: PG.t('Party first'), level: PG.t('Level'), dex: PG.t('Dex #'), name: PG.t('Name') };
      const box = this.modal(tradeView(tradeHead(PG.t('PC Storage'), { closeAct: 'close' }), `
        <p class="muted small">${PG.t("Store Pokémon here and choose who travels with you. Heal at the nurse's counter.")}</p>
        ${sectionHead(PG.t('Party'), `${s.party.length} / ${CONFIG.PARTY_SIZE}`)}
        <div class="pc-party">${slots}</div>
        ${this.partySwapTools(s.party)}
        ${sectionHead(PG.t('All Pokémon'), all.length)}
        <div class="tcard-toggle pc-sort">${['party', 'level', 'dex', 'name'].map(k => `<button class="${k === sort ? 'on' : ''}" data-act="sort" data-sort="${k}">${sortLabels[k]}</button>`).join('')}</div>
        <p class="muted small">${PG.t('Tap a Pokémon for its details. Tap a party slot to send it back to the PC.')}</p>
        <div class="pc-grid">${sorted.map(card).join('')}</div>`), { cls: 'wide tcard-modal trade-modal pc-modal' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const mon = all.find(m => m.uid === b.dataset.uid);
        switch (b.dataset.act) {
          case 'close': this.partySwap = false; this.swapFrom = null; this.closeModal(); this.updateWorldHud(game); return;
          case 'sort': this.openCenter(game, b.dataset.sort); return;
          case 'swap-mode': this.partySwap = !this.partySwap; this.swapFrom = null; this.openCenter(game, sort); return;
          case 'swap': this.pickPartySwap(s.party, mon); break;
          case 'info': this.openSummary(game, mon, () => this.openCenter(game, sort)); return;
          case 'remove':
            if (s.party.length === 1) { this.toast(PG.t('You need at least one Pokémon with you.')); return; }
            s.party.splice(s.party.indexOf(mon), 1);
            s.box.push(mon);
            break;
        }
        game.save();
        this.openCenter(game, sort);
      };
    },

    // ---------- Poke Mart ----------
    openMart(game) {
      const s = game.state;
      // hàng trăm món nên mỗi lần chỉ hiện một ngăn, chọn ngăn bằng hàng tab icon (tên ngăn ở tiêu đề bên dưới, để tab không xuống dòng trên điện thoại)
      const pocket = this.martPocket || 'balls';
      // đĩa TM nhiều nên chỉ hiện đĩa của một hệ (mặc định hệ của con dẫn đầu), chọn hệ bằng hàng nút
      const tmType = this.martTmType || (s.party[0] ? s.party[0].types[0] : 'normal');
      const box = this.modal(`
        <div class="modal-head"><h2>Poké Mart</h2><button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        <div class="mart-wallet"><span>${PG.t('Wallet:')}</span><b>₽ ${s.money.toLocaleString()}</b></div>
        <p class="muted small">${PG.t('Earn money by winning battles and catching Pokémon.')}</p>
        <div class="tabs mart-pockets">${Object.entries(PG.POCKETS).map(([key, title]) =>
          `<button class="${key === pocket ? 'on' : ''}" data-act="pocket" data-pocket="${key}" title="${title}" aria-label="${title}">${itemIcon(POCKET_ICONS[key])}</button>`).join('')}</div>
        <h3>${PG.POCKETS[pocket]}</h3>
        ${pocket === 'tms' ? `<div class="tm-types">${Object.keys(TYPES).map(t => `<button class="${t === tmType ? 'on' : ''}" data-act="tm-type" data-type="${t}">${typeBadge(t)}</button>`).join('')}</div>` : ''}
        <div class="shop">${Object.entries(ITEMS).filter(([, it]) => it.pocket === pocket && it.sold !== false && (!it.tm || MOVES[it.tm].type === tmType)).map(([id, it]) => {
          const owned = ownedCount(s, id);
          const qtys = it.ball && id !== 'master_ball' ? [1, 5, 10] : [1];
          if (it.key && owned) return `<div class="shop-item"><span class="shop-icon">${itemIcon(id, 'large')}</span>
            <div class="shop-info"><b>${it.name}</b> <span class="pill gold">${PG.t('Owned')}</span><p>${it.desc}</p></div></div>`;
          return `<div class="shop-item">
            <span class="shop-icon">${itemIcon(id, 'large')}</span>
            <div class="shop-info"><b>${it.name}</b> <small class="muted">${PG.t('owned ×{count}', { count: owned })}</small><p>${it.desc}</p></div>
            <div class="shop-buy">${qtys.map(q => `<button class="btn sm ${q === 1 ? 'primary' : ''}" data-act="buy" data-id="${id}" data-q="${q}" ${s.money < it.price * q ? 'disabled' : ''}>
              ${q > 1 ? `×${q} ` : ''}₽${(it.price * q).toLocaleString()}</button>`).join('')}</div>
          </div>`;
        }).join('')}</div>
        <p class="muted small">${PG.t('Give an Exp. Share from the Menu or at a Poké Center. Use medicine and Rare Candy from the Bag in the Menu.')}</p>`, { cls: 'wide' });
      box.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'close') { this.closeModal(); this.updateWorldHud(game); return; }
        // vẽ lại cửa hàng mà giữ chỗ đang cuộn (đĩa TM nằm gần cuối)
        const reopen = () => { const top = box.scrollTop; this.openMart(game); $('#modal-root .modal').scrollTop = top; };
        if (b.dataset.act === 'tm-type') { this.martTmType = b.dataset.type; reopen(); return; }
        if (b.dataset.act === 'pocket') { this.martPocket = b.dataset.pocket; this.openMart(game); return; }
        if (b.dataset.act === 'buy') {
          const id = b.dataset.id, q = +b.dataset.q, cost = ITEMS[id].price * q;
          if (s.money < cost) return;
          s.money -= cost;
          PG.Audio.sfx('coin');
          if (ITEMS[id].ball) s.balls[id] = (s.balls[id] || 0) + q;
          else s.items[id] = (s.items[id] || 0) + q;
          this.toast(PG.t('Bought {item}!', { item: `${q > 1 ? q + '× ' : ''}${ITEMS[id].name}` }));
          if (ITEMS[id].bike) this.toast(PG.t('Press C (or tap the Bicycle at the top) outside to ride it.'));
          game.save();
          reopen();
        }
      };
    },

    // ---------- Move Relearner ----------
    // Shows current moves, every unlocked move that can be (re)learned, and what's coming at later levels.
    openMoves(game, mon, back) {
      const learnable = mon.learnableMoves();
      const upcoming = mon.upcomingMoves();
      const box = this.modal(`
        <div class="modal-head"><h2>${PG.t("{name}'s moves", { name: mon.name })}</h2><button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        ${monCard(mon)}
        <h3>${PG.t('Current moves ({count}/{max})', { count: mon.moves.length, max: CONFIG.MAX_MOVES })} <small class="muted">${PG.t('— the order is the battle key: move 1 is on key 1, and so on')}</small></h3>
        <div class="move-list">${mon.moves.map((id, i) => `<div class="move-row"><span class="move-key">${i + 1}</span>${moveLine(id)}
          <span class="move-order">
            <button class="btn xs" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="${PG.t('Move up')}">▲</button>
            <button class="btn xs" data-act="down" data-i="${i}" ${i === mon.moves.length - 1 ? 'disabled' : ''} title="${PG.t('Move down')}">▼</button>
          </span>
          ${mon.moves.length > 1 ? `<button class="btn xs" data-act="forget" data-i="${i}">${PG.t('Forget')}</button>` : ''}</div>`).join('')}</div>
        <h3>${PG.t('Ready to learn ({count})', { count: learnable.length })} <small class="muted">${PG.t('— tap to teach')}</small></h3>
        <div class="move-list">${learnable.length ? learnable.map(id => `<button class="move-row pick-move" data-act="learn" data-move="${id}">${moveLine(id)}<span class="btn xs primary">${PG.t('Learn')}</span></button>`).join('')
          : `<p class="muted small">${PG.t('Nothing new right now. Level up to unlock more moves.')}</p>`}</div>
        <h3>${PG.t('Coming up')}</h3>
        <div class="move-list">${upcoming.length ? upcoming.map(u => `<div class="move-row locked">${moveLine(u.move)}<span class="pill">Lv ${u.level}</span></div>`).join('')
          : `<p class="muted small">${PG.t('No more level-up moves.')}</p>`}</div>`, { cls: 'wide' });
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
          const old = mon.forgetMove(+b.dataset.i);
          this.toast(PG.t('{name} forgot {move}.', { name: mon.name, move: MOVES[old].name }));
        }
        if (b.dataset.act === 'learn') {
          this.closeModal();
          await this.offerMove(mon, b.dataset.move);
        }
        game.save();
        this.openMoves(game, mon, back);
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
          <div class="modal-head"><h2>${g.name}</h2><button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
          <p>${PG.t('Leader {name} · {type} specialist', { name: `<b>${g.leader}</b>`, type: typeBadge(g.type) })} ${beaten ? `· <span class="pill gold">${PG.t('Badge earned — rematch?')}</span>` : ''}</p>
          <div class="gym-team">${g.team.map(([id, lv]) => `<div class="mini">${portraitImg(id)}<small>${SPECIES[id].name} Lv${lv}</small></div>`).join('')}</div>
          <h3>${PG.t('Pick up to {count} Pokémon (in order)', { count: CONFIG.GYM_TEAM_SIZE })}</h3>
          <div class="list">${s.party.map(m => {
            const idx = picked.indexOf(m.uid);
            return `<button class="pick ${idx >= 0 ? 'on' : ''}" data-uid="${m.uid}" ${m.fainted ? 'disabled' : ''}>
              ${idx >= 0 ? `<span class="order">${idx + 1}</span>` : ''}${monCard(m)}</button>`;
          }).join('')}</div>
          <div class="row"><button class="btn primary" data-act="fight" ${picked.length ? '' : 'disabled'}>${PG.t('Battle {name}!', { name: g.leader })}</button></div>`, { cls: 'wide' });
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
      if (!healthy.length) { this.toast(PG.t('Your Pokémon need rest — visit a Poké Center first.')); return; }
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
          <div class="bh-timer" id="bh-timer" role="timer" aria-label="${PG.t('Battle time')}">0:00</div>
          <div class="bh-card enemy" id="bh-enemy"></div>
        </div>
        <div class="bh-controls">
          <div class="bh-row">
            <div class="bh-bench" id="bh-bench"></div>
            <div class="bh-utils">
              <button class="btn act mega-btn hidden" data-a="mega" aria-label="${PG.t('Mega Evolve')}" title="${PG.t('Mega Evolve (X): once per battle, when your Pokémon holds its Mega Stone or has full friendship')}"><span class="mega-ico"></span><span class="bh-label">Mega</span> <kbd>X</kbd></button>
              ${battle.pvp ? `<button class="btn act" data-a="run" aria-label="${PG.t('Give up')}" title="${PG.t('Give up (R)')}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg> <span class="bh-label">${PG.t('Give up')}</span> <kbd>R</kbd></button>` : ''}
              ${battle.kind === 'wild' ? `<button class="btn act ball-btn" data-a="ball" aria-label="${PG.t('Throw a ball')}" title="${PG.t("Throw a ball (B): the lower the wild Pokémon's HP, the easier it is to catch")}">${itemIcon('poke_ball')}<span class="bh-label">${PG.t('Ball')}</span> <kbd>B</kbd></button>` : ''}
            </div>
          </div>
          <div class="bh-moves" id="bh-moves"></div>
          <button class="btn act ult-btn" data-a="ult" aria-label="${PG.t('Ultimate')}" title="${PG.t('Ultimate (U), needs a full meter')}"><i class="ultfill"></i><span>★ <span class="bh-label">${PG.t('Ultimate')}</span></span> <kbd>U</kbd></button>
          <div class="bh-main">
            <button class="btn act guard-btn" data-a="guard" aria-label="${PG.t('Guard')}" title="${PG.t('Guard (Q): attacks that land in the next half second deal 65% less damage. Then it needs 3s to recover')}">⬡ <span class="bh-label">${PG.t('Guard')}</span> <kbd>Q</kbd></button>
            <button class="btn act" data-a="dodge" aria-label="${PG.t('Dodge')}" title="${PG.t("Dodge roll (Tab): you can't be hit while rolling")}">⤴ <span class="bh-label">${PG.t('Dodge')}</span> <kbd>Tab</kbd></button>
          </div>
        </div>`;
      hud.querySelectorAll('[data-a]').forEach(b => {
        b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); PG.Input.trigger(b.dataset.a); });
      });
      // chạm ảnh Pokémon của mình ở góc trên là bật/tắt Gắn kết (phím G); #bh-player giữ nguyên khi thẻ vẽ lại nên nghe ở đây
      $('#bh-player').addEventListener('pointerdown', (ev) => {
        if (!ev.target.closest('.bh-portrait')) return;
        ev.preventDefault(); ev.stopPropagation(); PG.Input.trigger('bond');
      });
      // Đổi nhanh: chạm ảnh một con trong hàng là đổi luôn, trận không dừng chờ chọn như bảng đổi (phím E)
      $('#bh-bench').addEventListener('pointerdown', (ev) => {
        const b = ev.target.closest('[data-switch]');
        if (!b) return;
        ev.preventDefault(); ev.stopPropagation(); PG.Battle.requestSwitch(+b.dataset.switch);
      });
      hud.querySelectorAll('[data-hold]').forEach(b => this.holdButton(b, b.dataset.hold));
      // Phần màn hình thẻ trên và cụm nút dưới che, để engine đặt sân giữa chỗ còn trống (layout). Lưu khoảng cách tới mép
      // nên đổi chiều cao màn hình vẫn đúng; đo lại khi hai phần HUD đổi cỡ (xoay máy, hàng dự bị ẩn đi).
      const hudTop = hud.querySelector('.bh-top'), hudControls = hud.querySelector('.bh-controls');
      this.hudObserver?.disconnect();
      this.hudObserver = new ResizeObserver(() => {
        battle.hudInsets = { top: hudTop.getBoundingClientRect().bottom, bottom: innerHeight - hudControls.getBoundingClientRect().top };
      });
      this.hudObserver.observe(hudTop);
      this.hudObserver.observe(hudControls);
      this.battleRefs = { monUid: null, enemyUid: null };
      this.updateBattleHud(battle);
    },

    // Hàng đổi nhanh: mỗi con còn đánh được (trừ con đang ở sân) là một nút ảnh, vạch dưới là máu còn lại.
    // Không còn con nào để đổi thì hàng trống và CSS ẩn đi. Dựng lại khi con trên sân đổi (đổi, ngất, lên cấp).
    renderBench(battle) {
      const me = battle.me;
      $('#bh-bench').innerHTML = battle.teamOf(me.side).map((m, i) => m.fainted || m === me.mon ? '' :
        `<button class="btn bench-btn" data-switch="${i}" aria-label="${PG.t('Switch to {name}', { name: escapeHtml(m.name) })}" title="${PG.t('Switch to {name} · HP {hp}/{maxHp}', { name: escapeHtml(m.name), hp: m.hp, maxHp: m.maxHp })}">${portraitImg(m.species, m)}<i class="bench-hp" style="width:${(m.hp / m.maxHp) * 100}%"></i></button>`).join('');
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
        const extras = `${m.recharge ? ` · ⏳×${m.recharge}` : ''}${m.hazard ? (m.hazard.kind === 'poison' ? ` · ☠ ${PG.t('pool')}` : ` · 🔥 ${PG.t('ground')}`) : ''}`;
        const typeText = `${m.power ? ' · ' : ''}${TYPES[m.type].name}`;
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
      const wildLabel = battle.legendary ? `★ ${PG.t('Legendary')}` : PG.t('Wild');
      const ownerName = f.side === 'player' ? (battle.opts.playerName || PG.t('You')) : isWild ? wildLabel : battle.opts.gym.leader;
      return `
        <div class="bh-portrait" style="--type-color:${TYPES[m.types[0]].color}"${f === battle.me ? ` role="button" aria-pressed="${battle.bond}" aria-label="${PG.t('Bond')}" title="${PG.t('Bond (G): fight as one and steer your Pokémon yourself. Off: it moves on its own and waits for your orders')}"` : ''}>
          ${portraitImg(m.species, m)}
        </div>
        <div class="bh-body">
          <div class="bh-name"><b>${m.name}</b>${nameMarks(m)}<span class="bh-lv">Lv${m.level}</span></div>
          <div class="bh-chips">${m.types.map(typeBadge).join('')}<span class="bh-status"></span></div>
          <div class="bar hp"><div class="hptrail"></div><div class="hpfill"></div><span class="hptext"></span></div>
          <div class="bar cd" title="${PG.t('Tired: the next move can be used when this bar is full')}"><div class="cdbar"></div></div>
          <div class="bar meter" title="${PG.t('Special meter: fills as you deal and take damage')}"><div class="meterfill"></div></div>
          ${f === battle.me && !battle.pvp ? '<div class="bar xp"><div class="xpfill"></div></div>' : ''}
        </div>
        ${trainer ? `<img class="bh-trainer-face" src="${PG.trainerUrl(trainer.key, true)}" alt="" onerror="this.style.visibility='hidden'">` : ''}
        <div class="bh-team">
          ${isWild ? '' : '<span class="bh-balls"></span>'}
          <b class="bh-owner">${escapeHtml(ownerName)}</b>
        </div>
        <div class="bh-callout" aria-hidden="true"></div>`;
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
        // chiêu vừa tung: nhãn bật ra dưới thẻ rồi tự mờ (CSS). Nhớ theo phía nên dựng lại thẻ không bật lại chiêu cũ
        r.callouts = r.callouts || {};
        if (f.lastMove && r.callouts[key] !== f.lastMove) {
          r.callouts[key] = f.lastMove;
          const callout = card.querySelector('.bh-callout');
          const moveType = TYPES[f.lastMove.type] ? f.lastMove.type : 'normal';
          callout.style.setProperty('--c', TYPES[moveType].color);
          callout.innerHTML = `${typeIcon(moveType)}${escapeHtml(f.lastMove.name)}!`;
          callout.classList.remove('show'); void callout.offsetWidth; callout.classList.add('show');
        }
        card.querySelector('.cdbar').style.width = (f.cd > 0 ? (1 - f.cd / f.cdMax) : 1) * 100 + '%';
        card.querySelector('.cdbar').classList.toggle('ready', f.cd <= 0);
      }
      $('#battle-hud').classList.toggle('danger', !p.mon.fainted && p.mon.hp / p.mon.maxHp <= 0.25);
      // đồng hồ trận theo giờ của trận (tạm dừng thì đứng yên): trận với trainer đếm ngược tới hết giờ, hoang dã đếm thời gian
      // đã đánh; đỏ nhấp nháy lúc đấu sinh tử
      const left = battle.timeLeft, secs = left === null ? Math.floor(battle.fightTime) : Math.ceil(left);
      if (r.clock !== secs) { r.clock = secs; $('#bh-timer').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; }
      $('#bh-timer').classList.toggle('sudden', battle.suddenDeath > 1);
      // đấu với bạn: trận đứng chờ khi lệnh của bạn chưa tới (mạng chậm, bạn chuyển sang app khác)
      // PvP: lệnh đối thủ đến chậm, hay mất kết nối và đang vào lại phòng (pvp-session.js): báo giữa màn (pvp.css)
      const lockstep = battle.opts.lockstep, hud = $('#battle-hud');
      const pvpNotice = !lockstep ? '' : lockstep.connection.reconnecting ? PG.t('Connection lost. Reconnecting…')
        : lockstep.isWaiting() ? PG.t('Waiting for your opponent…') : '';
      hud.classList.toggle('pvp-waiting', Boolean(pvpNotice));
      if (hud.dataset.waiting !== pvpNotice) hud.dataset.waiting = pvpNotice;
      for (const [f, id] of [[p, '#bh-player'], [e, '#bh-enemy']]) {
        const mf = document.querySelector(id + ' .meterfill');
        if (mf) { mf.style.width = f.meter + '%'; mf.classList.toggle('full', f.meter >= 100); }
      }
      const ub = document.querySelector('#battle-hud .ult-btn');
      if (ub) { ub.querySelector('.ultfill').style.width = p.meter + '%'; ub.classList.toggle('ready', p.meter >= 100); }
      // Guard đang chờ hồi (3 giây sau mỗi lần đỡ): nút mờ đi
      document.querySelector('#battle-hud .guard-btn')?.classList.toggle('cooling', p.guardCd > 0);
      const xf = document.querySelector('#bh-player .xpfill');
      if (xf) xf.style.width = p.mon.xpProgress() * 100 + '%';
      // tự đổi Pokémon phải chờ (switchWaitLeft): hàng dự bị mờ đi, số giây còn lại ở cuối hàng
      const switchWait = Math.ceil(battle.switchWaitLeft(p.side)), bench = $('#bh-bench');
      bench.classList.toggle('locked', switchWait > 0);
      if (bench.dataset.wait !== String(switchWait)) bench.dataset.wait = switchWait;
      const cdPct = p.cd > 0 ? p.cd / p.cdMax : 0;
      document.querySelectorAll('#bh-moves .move-btn').forEach(b => {
        b.querySelector('.cdfill').style.height = cdPct * 100 + '%';
        b.classList.toggle('cooling', cdPct > 0);
        // chiêu đã ra lệnh, Pokémon đang áp sát hoặc chờ hết mệt để tung
        b.classList.toggle('queued', !!p.command && p.command.i === +b.dataset.i);
        b.classList.toggle('in-range', battle.moveInRange(p, +b.dataset.i));
      });
      const megaBtn = document.querySelector('#battle-hud .mega-btn');
      if (megaBtn) {
        const canMega = battle.canMega();
        megaBtn.classList.toggle('hidden', !canMega);
        // icon viên đá của dạng Mega sắp hoá (thân thiết tối đa không cầm đá vẫn hiện đá đó), hay Dynamax Band khi sắp Gigantamax;
        // chỉ đổi khi đổi Pokémon hoặc dạng
        const form = canMega && SPECIES[p.mon.battleGimmickForm()];
        const icon = form && (form.gmax ? 'dynamax_band' : form.stone);
        if (icon && megaBtn.dataset.item !== icon) {
          megaBtn.dataset.item = icon;
          megaBtn.querySelector('.mega-ico').innerHTML = itemIcon(icon);
          megaBtn.querySelector('.bh-label').textContent = form.gmax ? 'G-Max' : 'Mega';
          megaBtn.setAttribute('aria-label', form.gmax ? PG.t('Gigantamax') : PG.t('Mega Evolve'));
          megaBtn.title = form.gmax ? PG.t('Gigantamax (X): once per battle, when your Pokémon has the G-Max Factor')
            : PG.t('Mega Evolve (X): once per battle, when your Pokémon holds its Mega Stone or has full friendship');
        }
      }
      // nút Bóng: vừa ném trượt thì mờ đi, đếm ngược số giây còn phải đánh tiếp (battle.ballCd)
      const ballBtn = document.querySelector('#battle-hud .ball-btn');
      if (ballBtn) {
        const wait = Math.ceil(battle.ballCd);
        ballBtn.classList.toggle('cooling', wait > 0);
        if (ballBtn.dataset.wait !== String(wait)) ballBtn.dataset.wait = wait;
      }
      const meCard = $('#bh-player');
      if (meCard.classList.contains('bond-on') !== battle.bond) {
        meCard.classList.toggle('bond-on', battle.bond);
        meCard.querySelector('.bh-portrait').setAttribute('aria-pressed', battle.bond);
      }
      // PP left on each move button; chiêu hồi máu / tăng chỉ số đã dùng đủ lượt thì xám như hết PP
      const pp = battle.ppOf(p.mon), struggling = battle.outOfPP(p.mon, p);
      document.querySelectorAll('#bh-moves .move-btn').forEach(b => {
        const id = p.mon.moves[+b.dataset.i];
        if (!id) return;
        const left = pp[id], max = PG.movePP(MOVES[id]), locked = battle.moveLocked(p, id);
        const el = b.querySelector('.mv-pp');
        // bị món cầm khoá (Choice Band chỉ cho dùng chiêu đầu tiên, Assault Vest cấm chiêu trạng thái) thì ghi Khoá thay vì Hết lượt
        const txt = struggling ? 'Struggle!' : locked ? (battle.heldItemLock(p, id) ? PG.t('Locked in') : PG.t('Used up')) : `PP ${left}/${max}`;
        if (el.textContent !== txt) el.textContent = txt;
        b.classList.toggle('empty', !struggling && (left <= 0 || locked));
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
      const head = `<div class="modal-head"><h2>${ribbonIcon()} ${R.leagueName}</h2><button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button></div>
        ${debug ? `<p class="debug-note">${PG.t('Debug mode: repeat entries, retry after a loss and entry without badges are on (TOURNAMENT_DEBUG in js/data.js).')}</p>` : ''}`;
      const badgeRow = `<p>${PG.gyms().map(g => `<span class="pill ${s.badges.includes(g.id) ? 'gold' : ''}">${g.badge}</span>`).join(' ')}</p>`;

      // Not eligible yet
      if (!T.eligible(s)) {
        const box = this.modal(`${head}<p>${PG.t('Only trainers holding all <b>{count} {region} gym badges</b> may enter. You have <b>{have}/{count}</b>.', { count: PG.gyms().length, region: R.name, have: badges })}</p>${badgeRow}`, { cls: 'wide' });
        box.querySelector('[data-act="close"]').onclick = close;
        return;
      }

      // No tournament yet, or a finished one: intro / results
      if (!t || t.status !== 'active') {
        let body = '';
        if (t && t.status === 'champion') body = `<div class="league-result champ">${ribbonIcon()} ${PG.t('You are the {league} Champion!', { league: R.leagueName })}<small>${PG.t('Prize money won: ₽{prize}', { prize: t.prize.toLocaleString() })}</small></div>`;
        else if (t && t.status === 'eliminated') {
          const ms = T.matchesOf(t, t.round), pm = ms.find(([a, b]) => a === 0 || b === 0);
          const by = t.entrants[pm[0] === 0 ? pm[1] : pm[0]];
          body = `<div class="league-result out">${PG.t('Knocked out in the {round} by {trainer}.', { round: T.roundName(t.round, t), trainer: `${by.title} ${by.name}` })}<small>${PG.t('Prize money won: ₽{prize}', { prize: t.prize.toLocaleString() })}</small></div>`;
        }
        const canEnter = T.canEnter(s);
        const box = this.modal(`${head}${body}
          <p>${PG.t('{size} trainers, single elimination: win <b>{rounds} matches</b> in a row to become Champion.', { size, rounds: nRounds })}${R.id === 2 ? ` <b>${PG.t('Your Kanto Pokémon may fight here too.')}</b>` : ''} ${PG.t("Pick up to {count} Pokémon for each match. Opponents' teams are hidden, they level up and fight smarter every round, and from the quarter-finals they start with stat boosts.", { count: TEAM })} <b>${PG.t('Your team is fully healed after every match.')}</b>
          ${PG.t('Prize money for every round you win, and a Master Ball for the Champion.')}</p>
          ${!debug ? `<p class="muted small">${PG.t('Lose and you start again from the Round of {size} with a new bracket. Win it once and you are Champion for good.', { size })}</p>` : ''}
          ${t ? this.bracketHtml(t) : ''}
          <div class="row">
            ${t && t.status === 'eliminated' && debug ? `<button class="btn" data-act="retry">↺ ${PG.t('Continue (retry match)')}</button>` : ''}
            ${canEnter ? `<button class="btn primary" data-act="enter">${!t ? PG.t('Enter the tournament') : t.status === 'eliminated' ? `↻ ${PG.t('Try again from the start')}` : PG.t('New tournament')}</button>` : (t ? `<span class="muted">${PG.t('You are the Champion! The League has no one left to challenge you.')}</span>` : '')}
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
            <div><small class="muted">${PG.t('{round} · match {match} · Stage: {stage}', { round: T.roundName(t.round, t), match: pm.index + 1, stage: `${T.stage(t).icon} ${T.stage(t).name}` })}</small>
              <h3>vs ${o.title} ${o.name} ${o.type ? typeBadge(o.type) : ''}</h3></div>
            <div class="gym-team hidden-team">${o.team.map(() => `<div class="mini secret"><span>?</span><small>${PG.t('Hidden')}</small></div>`).join('')}</div>
            <p class="muted small league-warn">${PG.t('Their {count} Pokémon stay secret until the battle. Expect around Lv {level}+ this round, and every round gets tougher.', { count: o.team.length, level: PG.Tournament.matchTeam(t, o)[0][1] })}</p>
          </div>
          <h3>${PG.t('Pick up to {count} Pokémon (in order)', { count: TEAM })}</h3>
          <div class="list">${pool.map(m => {
            const idx = picked.indexOf(m.uid);
            const kanto = PG.currentRegion === 2 && !s.party.includes(m);
            return `<button class="pick ${idx >= 0 ? 'on' : ''}" data-uid="${m.uid}" ${m.fainted ? 'disabled' : ''}>
              ${idx >= 0 ? `<span class="order">${idx + 1}</span>` : ''}${kanto ? '<span class="region-tag">Kanto</span>' : ''}${monCard(m)}</button>`;
          }).join('')}</div>
          <div class="row"><button class="btn primary" data-act="fight" ${picked.length ? '' : 'disabled'}>${PG.t('Battle {name}!', { name: o.name })}</button>
            <button class="btn" data-act="close">${PG.t('Leave (progress is saved)')}</button></div>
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
      const name = (i) => i === undefined ? '' : i === 0 ? `<b>${PG.t('You')}</b>` : `${t.entrants[i].name}`;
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
      const champ = t.status === 'champion' ? `<b>${PG.t('You')}</b>` : t.winners[nR - 1] && t.winners[nR - 1][0] !== undefined ? name(t.winners[nR - 1][0]) : '?';
      cols.push(`<div class="bk-col"><div class="bk-title">${PG.t('Champion')}</div><div class="bk-list"><div class="bk-match champ">${ribbonIcon()} ${champ}</div></div></div>`);
      return `<div class="bracket">${cols.join('')}</div>`;
    },

    // Pick a Pokemon to send out. forced = current one fainted (can't cancel).
    chooseFighter(party, current, forced, cb) {
      const box = this.modal(`
        <div class="modal-head"><h2>${forced ? PG.t('Choose your next Pokémon') : PG.t('Switch Pokémon')}</h2>
        ${forced ? '' : `<button class="btn" data-act="close" aria-label="${PG.t('Close')}">${uiIcon('close')}</button>`}</div>
        <div class="list">${party.map(m => `<button class="pick" data-uid="${m.uid}" ${m.fainted || m === current ? 'disabled' : ''}>${monCard(m)}</button>`).join('')}</div>`);
      box.onclick = (ev) => {
        const p = ev.target.closest('.pick');
        if (p && !p.disabled) { this.closeModal(); cb(party.find(m => m.uid === p.dataset.uid)); return; }
        if (ev.target.closest('[data-act="close"]')) { this.closeModal(); cb(null); }
      };
    },

    // ---------- XP, learning, evolution ----------
    // Cộng XP và điểm nỗ lực ngay lúc nhận: giữa trận Pokémon lên cấp và tiến hoá được ngay trên sân (evolveInBattle).
    // Ghi lại mức trước lần nhận đầu để màn tổng kết (processXp) chỉ hiện phần đã tăng.
    // effort: điểm nỗ lực từ đối thủ vừa hạ (chỉ có khi chiến đấu; kẹo không cho)
    giveXp(mon, amount, effort) {
      if (!this.xpGains.has(mon)) {
        this.xpGains.set(mon, { amount: 0, from: mon.level + mon.xpProgress(), statsBefore: readStats(mon), hasFought: false, events: [], evolvedFrom: null, evolutionMoves: [], extraEvolutions: [] });
      }
      const gain = this.xpGains.get(mon);
      if (effort) {
        mon.gainEffort(effort);
        gain.hasFought = true;
      }
      gain.amount += amount;
      gain.events.push(...mon.gainXp(amount));
    },

    // Tiến hoá theo cấp ngay giữa trận (battle-engine.js evolveOnField), không mở hộp thoại để trận không dừng:
    // chiêu dạng mới gợi ý và con đi kèm (Shedinja) chờ tới sau màn tổng kết. Trả về true nếu đã tiến hoá.
    evolveInBattle(game, mon) {
      const period = PG.timeOfDay(game.time).period;
      if (!mon.levelEvolution(period)) return false;
      // Burmy thay áo hợp với sân trước khi tiến hoá (áo quyết định dạng Wormadam), như khi tiến hoá sau trận
      mon.wearCloakOf(game.battle.fx.theme);
      const evolution = mon.levelEvolution(period);
      const gain = this.xpGains.get(mon);
      const extra = this.makeExtraEvolution(mon);
      if (extra) gain.extraEvolutions.push(extra);
      gain.evolvedFrom = gain.evolvedFrom || mon.species;
      gain.evolutionMoves.push(...this.applyEvolution(game, mon, evolution.into));
      return true;
    },

    // Màn tổng kết: XP và điểm nỗ lực đã cộng lúc nhận (giveXp), ở đây chỉ hiện phần đã tăng và cộng độ thân thiết của trận,
    // rồi hỏi học chiêu và cho tiến hoá nốt những con chưa tiến hoá trên sân (con ở ghế dự bị, cầm Exp. Share, vừa bắt...).
    async processXp(game, headline, money) {
      const gains = this.xpGains;
      this.xpGains = new Map();
      if (!gains.size) { if (money) this.toast(PG.t('You got ₽{money}!', { money })); game.save(); return; }
      const results = [];
      for (const [mon, gain] of gains) {
        // có điểm nỗ lực là vừa cùng chiến đấu: mỗi trận tăng một ít độ thân thiết
        const friendshipBefore = mon.friendship;
        if (gain.hasFought) mon.gainFriendship(PG.FRIENDSHIP_GAINS.battle);
        // Burmy thay áo hợp với nơi vừa đánh trận (chủ đề sân đấu)
        const ground = game.battle?.fx?.theme;
        if (gain.hasFought && ground) mon.wearCloakOf(ground);
        const statsAfter = readStats(mon);
        const statGains = Object.keys(statsAfter).map(key => [key, statsAfter[key] - gain.statsBefore[key]]).filter(([, statGain]) => statGain > 0);
        results.push({ mon, amount: gain.amount, from: gain.from, to: mon.level + mon.xpProgress(), events: gain.events, evolvedFrom: gain.evolvedFrom, statGains, friendshipGain: mon.friendship - friendshipBefore });
      }
      await this.showXpResults(results, headline || PG.t('Battle results'), money);
      for (const [mon, gain] of gains) {
        for (const ev of gain.events) {
          if (ev.type === 'level') PG.Audio.sfx('levelUp');
          else if (ev.type === 'learn') await this.offerMove(mon, ev.move);
        }
        for (const move of gain.evolutionMoves) await this.offerMove(mon, move);
        for (const extra of gain.extraEvolutions) await this.receiveExtraEvolution(game, extra);
        // Tiến hoá theo cấp là bắt buộc, không hỏi; lặp để đi hết dòng nhiều bước khi lên nhiều cấp một lúc
        for (let evolution; (evolution = mon.levelEvolution(PG.timeOfDay(game.time).period));) {
          const extra = this.makeExtraEvolution(mon);
          await this.message(PG.t('What? {name} is evolving!', { name: mon.name }), mon.species);
          await this.evolveMon(game, mon, evolution.into);
          if (extra) await this.receiveExtraEvolution(game, extra);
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
                <div class="xp-foot"><span class="lvup"></span><small>${r.mon.level < 100 ? PG.t('{xp} XP to Lv {level}', { xp: r.mon.xpToNext().toLocaleString(), level: r.mon.level + 1 }) : PG.t('Max level')}</small></div>
                ${r.statGains.length || r.friendshipGain > 0 ? `<div class="xp-stats">${r.statGains.map(([key, gain]) => `<span style="--c:${STAT_COLORS[key]}">${STAT_NAMES[key]} +${gain}</span>`).join('')}${r.friendshipGain > 0 ? `<span class="xp-friend">♥ +${formatFriendship(r.friendshipGain)}</span>` : ''}</div>` : ''}
                <div class="xp-moves">${r.evolvedFrom ? `<span class="new-move">★ ${PG.t('Evolved from {species}', { species: SPECIES[r.evolvedFrom].name })}</span>` : ''}${r.events.filter(e => e.type === 'learn').map(e => `<span class="new-move">★ ${PG.t('New move: {move}', { move: MOVES[e.move].name })}</span>`).join('')}
                  ${(() => { const n = r.mon.upcomingMoves()[0]; return n ? `<small class="muted">${PG.t('Next move: {move} at Lv {level}', { move: `<b>${MOVES[n.move].name}</b>`, level: n.level })}</small>` : ''; })()}</div>
              </div>
            </div>`).join('')}
          </div>
          <div class="row center"><button class="btn primary" data-enter>${PG.t('Continue')} <kbd>Enter</kbd></button></div>`);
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
              row.querySelector('.lvup').textContent = gained > 1 ? `▲ ${PG.t('Level up ×{count}!', { count: gained })}` : `▲ ${PG.t('Level up!')}`;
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

    // Nhánh đi kèm (Nincada thành Ninjask thì có thêm Shedinja): con mới giống hệt mon lúc trước khi tiến hoá, như game gốc; null nếu không có
    makeExtraEvolution(mon) {
      const extra = mon.data.evolutions.find(rule => rule.extra);
      return extra ? new PG.Pokemon(extra.into, mon.level, { ivs: { ...mon.ivs }, evs: { ...mon.evs }, nature: mon.nature, moves: mon.moves, shiny: mon.shiny, ball: EXTRA_EVOLUTION_BALL }) : null;
    },

    // Con đi kèm vào đội trong một quả Poké Ball lấy từ túi; đội đầy hay hết Poké Ball thì không có nó
    async receiveExtraEvolution(game, mon) {
      if (game.state.party.length >= CONFIG.PARTY_SIZE || !game.ballCount(EXTRA_EVOLUTION_BALL)) return;
      game.state.balls[EXTRA_EVOLUTION_BALL]--;
      game.receivePokemon(mon);
      await this.message(PG.t('{species} appeared in a Poké Ball!', { species: mon.data.name }), mon.species);
    },

    // Phần dữ liệu của tiến hoá (đổi loài, ghi Pokédex và số lần tiến hoá); trả về chiêu dạng mới gợi ý học
    applyEvolution(game, mon, into) {
      const offers = mon.evolve(into, PG.timeOfDay(game.time).period);
      game.markCaught(mon.species);
      game.state.stats.evolutions++;
      return offers;
    },

    async evolveMon(game, mon, into) {
      const before = mon.name;
      const offers = this.applyEvolution(game, mon, into);
      await this.message(PG.t('Congratulations! {name} evolved into {species}!', { name: before, species: SPECIES[mon.species].name }), mon.species);
      for (const m of offers) await this.offerMove(mon, m);
    },

    // Bottle Cap: chọn một chỉ số để nâng IV lên tối đa; chỉ số đã tối đa thì không chọn được. Huỷ thì trả về null.
    pickIvStat(mon) {
      return new Promise(res => {
        const box = this.modal(`
          <h2>${PG.t('Max out which IV?')}</h2>
          <div class="list">${PG.STAT_KEYS.map(stat => `<button class="pick" data-stat="${stat}" ${mon.ivs[stat] >= PG.MAX_IV ? 'disabled' : ''}>
            ${STAT_NAMES[stat]} · IV ${mon.ivs[stat]} → ${PG.MAX_IV}</button>`).join('')}</div>
          <div class="row"><button class="btn" data-cancel="1">${PG.t('Cancel')}</button></div>`);
        box.onclick = (ev) => {
          const pick = ev.target.closest('.pick');
          if (pick && !pick.disabled) { this.closeModal(); res(pick.dataset.stat); }
          else if (ev.target.closest('[data-cancel]')) { this.closeModal(); res(null); }
        };
      });
    },

    // Chọn dạng đổi sang bằng món itemId, trên thẻ kiểu Trainer Card như màn thả Pokémon. Dạng ghép chỉ có khi Pokémon ghép đang
    // trong đội (Zekrom cho Kyurem-Black). Trả về dạng đã chọn, null nếu đóng.
    pickForm(game, mon, itemId) {
      const { tradeHead, tradeView, sectionHead } = UI.markup;
      const note = (id) => {
        const partnerId = SPECIES[id].fusePartner;
        if (mon.fusedWith) return PG.t('{name} comes back to your party.', { name: escapeHtml(mon.fusedWith.name) });
        return partnerId ? PG.t('Fuses with {partner}', { partner: SPECIES[partnerId].name }) : SPECIES[id].types.map(type => TYPES[type].name).join(' · ');
      };
      const formChip = (id) => `<button class="trade-chip" data-act="form" data-id="${id}" style="--c:${TYPES[SPECIES[id].types[0]].color}">${portraitImg(id, mon)}
        <span class="trade-info"><b>${SPECIES[id].name}</b><small>${note(id)}</small></span></button>`;
      return new Promise(res => {
        const box = this.modal(tradeView(tradeHead(PG.t('Change form'), { closeAct: 'cancel', closeLabel: PG.t('Cancel') }), `
          <section class="catch-stage form-pick-stage" style="--c:${TYPES[mon.types[0]].color}">
            <div class="catch-target">${portraitImg(mon.species, mon)}</div>
            <b>${escapeHtml(mon.name)}${nameMarks(mon)}</b>
            <small>${mon.data.name}</small>
          </section>
          ${sectionHead(`${itemIcon(itemId)} ${ITEMS[itemId].name}`)}
          <div class="trade-grid form-picks">${listPickableForms(game.state.party, mon, itemId).map(formChip).join('')}</div>`), { cls: 'tcard-modal trade-modal rank-popup' });
        box.onclick = (ev) => {
          const b = ev.target.closest('[data-act]');
          if (!b) return;
          this.closeModal();
          res(b.dataset.act === 'form' ? b.dataset.id : null);
        };
      });
    },

    // Đổi con mon sang dạng into: ghép thì Pokémon ghép rời đội vào trong nó, tách ra thì Pokémon đó về đội (đội đầy thì vào Box);
    // dạng mới vào Pokédex; chiêu của dạng mới không còn ô thì người chơi chọn như khi học chiêu
    async changeMonForm(game, mon, into) {
      const s = game.state, before = mon.name;
      let offers = [];
      if (SPECIES[into].fusePartner) {
        const partner = findFusionPartner(s.party, mon, into);
        s.party.splice(s.party.indexOf(partner), 1);
        offers = mon.fuse(partner, into);
      } else if (mon.fusedWith) {
        const partner = mon.unfuse();
        if (!game.receivePokemon(partner)) this.toast(PG.t('{name} was sent to the Box.', { name: partner.name }));
      } else {
        offers = mon.changeForm(into);
      }
      game.markCaught(mon.species);
      PG.Audio.sfx('levelUp');
      this.toast(PG.t('{name} changed into {form}!', { name: before, form: mon.data.name }));
      for (const move of offers) await this.offerMove(mon, move);
    },

    confirmEvolve(mon, into) {
      return new Promise(res => {
        const box = this.modal(`
          <h2 class="center">${PG.t('What? {name} is evolving!', { name: mon.name })}</h2>
          <div class="evo">${portraitImg(mon.species, mon)}<span>➜</span>${portraitImg(into, mon, 'class="glow"')}</div>
          <p class="center">${SPECIES[mon.species].name} → <b>${SPECIES[into].name}</b></p>
          <div class="row center"><button class="btn primary" data-v="1">${PG.t('Evolve')}</button><button class="btn" data-v="0">${PG.t('Not now')}</button></div>`);
        box.querySelectorAll('button').forEach(b => b.onclick = () => { this.closeModal(); res(b.dataset.v === '1'); });
      });
    },

    // Learn a move: auto-add if there's room, otherwise the player replaces one or discards the new move.
    offerMove(mon, moveId) {
      if (mon.moves.includes(moveId)) return Promise.resolve();
      if (mon.tryLearn(moveId)) return this.message(`${PG.t('{name} learned {move}!', { name: `<b>${mon.name}</b>`, move: `<b>${MOVES[moveId].name}</b>` })}<br>${moveLine(moveId)}`, mon.species);
      return new Promise(res => {
        const box = this.modal(`
          <h2>${PG.t('{name} wants to learn {move}', { name: mon.name, move: MOVES[moveId].name })}</h2>
          <p>${PG.t('New: {move}', { move: moveLine(moveId) })}</p>
          <p>${PG.t('{name} already knows {count} moves. Pick one to forget, or discard the new move.', { name: mon.name, count: CONFIG.MAX_MOVES })}</p>
          <div class="list">${mon.moves.map((id, i) => `<button class="pick" data-i="${i}">${PG.t('Forget {move}', { move: moveLine(id) })}</button>`).join('')}</div>
          <div class="row"><button class="btn danger" data-skip="1">${PG.t('Discard {move}', { move: MOVES[moveId].name })}</button></div>`);
        box.onclick = (ev) => {
          const p = ev.target.closest('.pick');
          if (p) {
            const old = mon.moves[+p.dataset.i];
            mon.replaceMove(+p.dataset.i, moveId);
            this.closeModal();
            this.toast(PG.t('{name} forgot {old} and learned {move}!', { name: mon.name, old: MOVES[old].name, move: MOVES[moveId].name }));
            res();
          } else if (ev.target.closest('[data-skip]')) {
            this.closeModal();
            this.toast(PG.t('{name} did not learn {move}.', { name: mon.name, move: MOVES[moveId].name }));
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
  UI.markup = { escapeHtml, portraitImg, animatedPortraitImg, itemIcon, nameMarks, typeBadge, typeDot, uiIcon, evolutionLine, hpColor, SHINY_STAR };

  PG.UI = UI;
})();
