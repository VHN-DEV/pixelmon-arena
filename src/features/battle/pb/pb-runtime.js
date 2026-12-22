// Nạp engine của pixelmon-battle và các mô-đun cơ chế trận của nó (public/pb/, công cụ tools/sync-pixelmon-battle.mjs chép sang),
// một lần cho cả phiên chơi. Đường dẫn tính theo trang (trò chơi chạy được cả dưới thư mục con: GitHub Pages, APK), và không để
// Vite gộp: các tệp này nằm sẵn trong public/.
const PB_ROOT = 'pb/';
const ENGINE_FILE = 'engine.bundle.js';
const TRAINERS_FILE = 'trainers.json';
// Mô-đun mà màn trận dùng, như trang đấu bot của pixelmon-battle (src/offline/js/main.js)
const MODULE_FILES = {
  weather: 'offline/js/weather.js',
  dayNight: 'offline/js/day-night.js',
  tera: 'offline/js/tera.js',
  colorChange: 'offline/js/color-change.js',
  hungerSwitch: 'offline/js/hunger-switch.js',
  drive: 'offline/js/drive.js',
  flowerGift: 'offline/js/flower-gift.js',
  dancer: 'offline/js/dancer.js',
  gulpMissile: 'offline/js/gulp-missile.js',
  shieldsDown: 'offline/js/shields-down.js',
  hover: 'offline/js/hover.js',
  defense: 'offline/js/defense.js',
  commander: 'offline/js/commander.js',
  cutIns: 'offline/js/cut-ins.js',
  catching: 'adventure/catch.js',
};

let runtimePromise = null;

export const pbUrl = (file) => new URL(PB_ROOT + file, document.baseURI).href;

/**
 * @returns {Promise<{ engine: object, modules: Record<string, object>, trainerKeys: Set<string> }>}
 *   engine: các hàm engine xuất ra (createBattle, stepRanked, makeView...); modules: theo tên trong MODULE_FILES;
 *   trainerKeys: trainer engine có ảnh
 */
export function loadPbRuntime() {
  runtimePromise ||= (async () => {
    const names = Object.keys(MODULE_FILES);
    const [engine, trainers, ...modules] = await Promise.all([
      import(/* @vite-ignore */ pbUrl(ENGINE_FILE)),
      fetch(pbUrl(TRAINERS_FILE)).then((response) => (response.ok ? response.json() : Promise.reject(new Error(`${TRAINERS_FILE} ${response.status}`)))),
      ...names.map((name) => import(/* @vite-ignore */ pbUrl(MODULE_FILES[name]))),
    ]);
    return { engine, modules: Object.fromEntries(names.map((name, index) => [name, modules[index]])), trainerKeys: new Set(trainers.map((trainer) => trainer.key)) };
  })().catch((error) => {
    // lần sau thử nạp lại (mất mạng giữa chừng)
    runtimePromise = null;
    throw error;
  });
  return runtimePromise;
}
