// Icons of the held items, drawn as small SVGs (24 × 24): ICON_SHAPES holds the inner shapes of each item's icon.

const OUTLINE = '#1d1d28',
  ICON_SHAPES = {
    choiceband: `<path d="M3 11c3-4 15-4 18 0l-1 4c-3-3-13-3-16 0z" fill="#e8483c" stroke="${OUTLINE}"/><path d="M4 12.5c3-2.4 13-2.4 16 0" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M17 14l3 7-3-1-1 2-1-7z" fill="#e8483c" stroke="${OUTLINE}"/>`,
    choicespecs: `<path d="M2 10h20" stroke="${OUTLINE}" stroke-width="2"/><circle cx="7" cy="13" r="4.2" fill="#6fc3ff" stroke="${OUTLINE}" stroke-width="1.8"/><circle cx="17" cy="13" r="4.2" fill="#6fc3ff" stroke="${OUTLINE}" stroke-width="1.8"/><path d="M5 11.5l2-1.5M15 11.5l2-1.5" stroke="#fff" stroke-width="1.2"/>`,
    choicescarf: `<path d="M3 8c4-3 14-3 18 0-2 3-14 3-18 0z" fill="#f478b8" stroke="${OUTLINE}"/><path d="M13 10l2 11h-4l1-3-2-1z" fill="#f478b8" stroke="${OUTLINE}"/><path d="M6 8.5c3 1 9 1 12 0" stroke="#ffd0e6" stroke-width="1.2" fill="none"/>`,
    lifeorb: `<circle cx="12" cy="12" r="8.5" fill="#8a2c8f" stroke="${OUTLINE}"/><path d="M8 15c0-5 8-5 8-2s-4 3-4 1" stroke="#ff6ad0" stroke-width="1.6" fill="none"/><circle cx="9" cy="8.5" r="1.8" fill="#fff" opacity=".8"/>`,
    expertbelt: `<rect x="2" y="9" width="20" height="6" rx="1" fill="#2a2a34" stroke="${OUTLINE}"/><rect x="2" y="11" width="20" height="2" fill="#d83a3a"/><rect x="9" y="7.5" width="6" height="9" rx="1" fill="#f2c94c" stroke="${OUTLINE}"/><rect x="11" y="10" width="2" height="4" fill="#2a2a34"/>`,
    assaultvest: `<path d="M8 3l4 3 4-3 4 3-1 15H5L4 6z" fill="#a43a3a" stroke="${OUTLINE}"/><path d="M12 6v15" stroke="${OUTLINE}"/><path d="M7 12h3M14 12h3" stroke="#f2c94c" stroke-width="1.6"/>`,
    eviolite: `<path d="M12 2l7 7-7 13L5 9z" fill="#d68cf0" stroke="${OUTLINE}"/><path d="M5 9h14M12 2l-3 7 3 13 3-13z" stroke="${OUTLINE}" stroke-width=".8" fill="none"/><path d="M9.5 5.5l-1.5 3" stroke="#fff" stroke-width="1.2"/>`,
    sitrusberry: `<circle cx="12" cy="14" r="7.5" fill="#f5d33c" stroke="${OUTLINE}"/><path d="M12 7c-1-3 2-5 5-4-1 3-3 4-5 4zM12 7c-1-2-4-3-6-2 1 2 3 3 6 2z" fill="#48b24a" stroke="${OUTLINE}"/><circle cx="9" cy="12" r="1.6" fill="#fff6b0"/>`,
    lumberry: `<circle cx="12" cy="14" r="7.5" fill="#62c24e" stroke="${OUTLINE}"/><path d="M12 7c0-3 2-4 4-4" stroke="${OUTLINE}" stroke-width="1.6" fill="none"/><path d="M12 7c-2-2-5-2-6 0 2 1 4 1 6 0z" fill="#2f8a3a" stroke="${OUTLINE}"/><circle cx="9" cy="12" r="1.6" fill="#d8ffc8"/>`,
    whiteherb: `<path d="M12 21V9" stroke="#6a9a5a" stroke-width="1.8"/><path d="M12 10c-5 0-7-4-6-7 4 0 6 3 6 7zM12 10c5 0 7-4 6-7-4 0-6 3-6 7zM12 15c-4 0-6-2-6-5 3 0 6 2 6 5zM12 15c4 0 6-2 6-5-3 0-6 2-6 5z" fill="#f4f4f4" stroke="${OUTLINE}"/>`,
    flameorb: `<circle cx="12" cy="13" r="8" fill="#e85a2a" stroke="${OUTLINE}"/><path d="M12 19c-3 0-4-3-2-6 0 2 1 2 1 2 0-3 2-5 2-7 2 3 4 5 2 9 0 0 1-1 1-2 1 3-1 4-4 4z" fill="#ffc94a"/><circle cx="8.5" cy="9.5" r="1.6" fill="#fff" opacity=".8"/>`,
    toxicorb: `<circle cx="12" cy="13" r="8" fill="#7a3fb0" stroke="${OUTLINE}"/><circle cx="10" cy="14" r="2.2" fill="#c78cff"/><circle cx="14.5" cy="11" r="1.6" fill="#c78cff"/><circle cx="14" cy="16" r="1.2" fill="#c78cff"/><circle cx="8.5" cy="9.5" r="1.6" fill="#fff" opacity=".8"/>`,
    shedshell: `<path d="M12 2.5c4.6 0 7.5 3.8 7.5 9 0 5.6-3.3 10-7.5 10s-7.5-4.4-7.5-10c0-5.2 2.9-9 7.5-9z" fill="#e6d7a6" stroke="${OUTLINE}"/><path d="M12 2.5l-1.3 4 1.3 2.2-1.1 3" stroke="${OUTLINE}" stroke-width="1.5" fill="none"/><path d="M5.6 9.5c4 1.4 8.8 1.4 12.8 0M4.8 13.5c4.6 1.6 9.8 1.6 14.4 0M5.6 17.5c4 1.3 8.8 1.3 12.8 0" stroke="#a8925e" stroke-width="1.1" fill="none"/><path d="M7.4 6.4c.8-1.4 1.8-2.2 3-2.6" stroke="#fffbe8" stroke-width="1.2" fill="none"/>`,
    fieldhourglass: `<path d="M5 3h14M5 21h14" stroke="${OUTLINE}" stroke-width="2.4"/><path d="M5 3h14M5 21h14" stroke="#c89a4a" stroke-width="1.2"/><path d="M7 4c0 5 4 6 4 8s-4 3-4 8h10c0-5-4-6-4-8s4-3 4-8z" fill="#bfe8ff" stroke="${OUTLINE}"/><path d="M9 7h6c-1 2-3 3-3 4 0-1-2-2-3-4z" fill="#ffd060"/><path d="M8.3 19.2c.8-2.6 3-3.2 3.7-5.2.7 2 2.9 2.6 3.7 5.2z" fill="#6fa8ff"/><path d="M12 12v3" stroke="#ffd060" stroke-width=".9"/><path d="M8.6 5.5c.3 2 1.3 3 2 3.6" stroke="#fff" stroke-width="1" fill="none" opacity=".85"/>`,
    boosterenergy: `<rect x="7" y="3" width="10" height="18" rx="4" fill="#3fd0c0" stroke="${OUTLINE}"/><path d="M7 12h10v5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z" fill="#f2a33a" stroke="${OUTLINE}"/><path d="M13 5l-3 6h3l-2 5" stroke="#fff6b0" stroke-width="1.5" fill="none"/><circle cx="9.5" cy="7" r="1.1" fill="#fff" opacity=".8"/>`,
  },
  iconSvg = (key) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.3">${ICON_SHAPES[key] || ''}</svg>`,
  // the icon as a data: URL for an <img>, or '' for an unknown item
  itemIconURL = (key) => (ICON_SHAPES[key] ? `data:image/svg+xml,${encodeURIComponent(iconSvg(key))}` : ''),
  imageCache = {};
/** The icon as a loaded Image for drawing on a canvas, or null until it has loaded (starts the load on the first call). */
function itemIconImg(key) {
  return !ICON_SHAPES[key] || typeof Image > 'u'
    ? null
    : (imageCache[key] || ((imageCache[key] = new Image()), (imageCache[key].src = itemIconURL(key))),
      imageCache[key].complete && imageCache[key].naturalWidth ? imageCache[key] : null);
}
export { itemIconImg, itemIconURL };
