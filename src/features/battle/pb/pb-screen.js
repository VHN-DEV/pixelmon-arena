// Màn trận của engine pixelmon-battle trong pixelmon. Giữ nguyên giao diện trang đấu bot của pixelmon-battle (src/index.html #battle
// và src/offline/js/main.js của kho đó): CSS của trang đó (public/pb/styles, đổi bởi tools/pixelmon-battle/css-scope.mjs) nạp trong
// một shadow root nên không lẫn với CSS của pixelmon; .pb-html và .pb-body thay cho <html> và <body> của trang đó.
// Thêm nút riêng của pixelmon theo cùng kiểu: Bóng và Bỏ chạy (trận hoang dã). Chiêu engine chưa có hiệu ứng hiện tên nhưng bị khoá.
import { pbUrl } from './pb-runtime.js';
import { PbResolution } from './pb-resolution.js';

const STYLESHEETS = ['styles/style.css', 'styles/looks/broadcast.css', 'styles/phone.css', 'offline/css/main.css'];
const FONT_FACES = 'styles/fonts.css';
// màu hệ như trang đó (main.js TC); hệ màu sáng thì chữ tối (LIGHT)
export const TYPE_COLORS = {
  fire: '#f08030', water: '#4a8cf0', flying: '#9a86e8', ice: '#5cc8d8', dragon: '#6a3cf0', normal: '#a8a878', electric: '#e8c020',
  grass: '#5ab848', poison: '#a040a0', psychic: '#f85888', fighting: '#c03028', ground: '#e0c068', rock: '#b8a038', bug: '#a8b820',
  ghost: '#705898', dark: '#705848', steel: '#b8b8d0', fairy: '#ee99ac',
};
const LIGHT_TYPES = new Set(['electric', 'ground', 'steel', 'normal', 'ice', 'fairy', 'bug', 'rock', 'flying']);
const FALLBACK_TYPE_COLOR = '#888';
// hệ số khắc hệ (từ moveStatus của engine) -> chữ trên nút chiêu
const EFFECTIVENESS = [[0, 'No effect'], [0.5, 'Not very effective'], [1, 'Effective'], [99, 'Super effective']];
// sân 2D rộng thêm chừng này (0.5: thêm một nửa) để có chỗ chạy; các sân này đã đủ rộng sẵn (main.js ARENA_GROWTH_2D)
const ARENA_GROWTH_2D = 0.5;
const OWN_SIZE_ARENAS = new Set(['lumiconf', 'lumiose', 'flarelabs', 'silph51']);
// điện thoại cầm dọc: sân xếp dọc (mình ở dưới, đối thủ ở trên)
const PHONE_UPRIGHT = matchMedia('(orientation: portrait) and (max-width: 700px)');
const PORTRAIT_SCREEN = matchMedia('(orientation: portrait)');
// hai bề rộng khung vẽ của engine (ngang, dọc)
const WIDE_CANVAS = 1920;
const NARROW_CANVAS = 1080;
// đấu với người: khung sân cố định 16:9 (trận tính theo cỡ sân nên hai máy phải cùng một cỡ)
const PVP_CANVAS_HEIGHT = (WIDE_CANVAS * 9) / 16;
// xoay máy: sân xoay theo giữa hai chiêu (hay sau chừng này nhịp thì bỏ chiêu đang dở), mờ dần chừng này ms
const TURN_WAIT_TICKS = 90;
const TURN_FADE_MS = 450;
// thanh hồi của Guard và Dodge (nhịp)
const GUARD_COOLDOWN_TICKS = 180;
const DODGE_COOLDOWN_TICKS = 90;
// cần điều khiển kéo trên sân: bán kính núm và vùng chết (điểm ảnh)
const STICK_RADIUS = 30;
const STEER_DEADZONE = 14;
const KEY_STEER = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const KEY_STEER_REACH = 99;
// máu dưới mức này thì thanh máu đỏ, dưới mức kia thì vàng
const HP_LOW = 0.25;
const HP_HALF = 0.5;
const MOVE_SLOTS = 4;
const PICK_CARD_DELAY_S = 0.05;
const PICK_CARD_STEP_S = 0.06;

let fontsLoaded = false;

const el = (tag, cls = '', text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const hpColor = (ratio) => (ratio < HP_LOW ? 'var(--bad)' : ratio < HP_HALF ? 'var(--accent)' : 'var(--good)');
const typeChip = (type) => {
  const chip = el('span', `type${LIGHT_TYPES.has(type) ? ' light' : ''}`, PG.TYPES[type]?.name || type);
  chip.style.setProperty('--tc', TYPE_COLORS[type] || FALLBACK_TYPE_COLOR);
  return chip;
};
// tình trạng một con trong engine, như chữ trên thẻ của trang đó ('tox' khi trúng độc nặng)
const statusOf = (fighter) => (fighter.fainted || !fighter.status ? '' : fighter.toxic ? 'tox' : fighter.status);

/** Sân 2D rộng thêm để có chỗ chạy, và xếp dọc khi điện thoại cầm dọc (đặt lên mảng đội trước createBattle, như main.js). */
export function layoutTeams(teams, arena, upright = PHONE_UPRIGHT.matches) {
  if (!OWN_SIZE_ARENAS.has(arena)) teams.arenaGrowth = ARENA_GROWTH_2D;
  teams.arenaUpright = upright;
}

// @font-face phải khai báo ở tài liệu chính, shadow root không nhận
function loadFontFaces() {
  if (fontsLoaded) return;
  fontsLoaded = true;
  const link = el('link');
  link.rel = 'stylesheet';
  link.href = pbUrl(FONT_FACES);
  document.head.append(link);
}

export class PbScreen {
  constructor(battle) {
    this.battle = battle;
    this.manual = false;
    this.dir = 0;
    this.wantSwitch = null;
    this.movesKey = null;
    this.turnWait = 0;
    this.wasChoosing = false;
    this.pick = null;
    this.stick = null;
    this.heldKeys = new Set();
    this.build();
  }

  build() {
    loadFontFaces();
    const isWild = this.battle.kind === 'wild', hasLeave = isWild || this.battle.pvp;
    document.getElementById('hud').classList.add('hidden');
    document.body.classList.remove('stadium-battle');
    const hud = document.getElementById('battle-hud');
    hud.classList.remove('hidden', 'danger');
    this.host = el('div', 'pb-host');
    hud.replaceChildren(this.host);
    const root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = `${STYLESHEETS.map((file) => `<link rel="stylesheet" href="${pbUrl(file)}">`).join('')}
      <style>
        :host { position: fixed; inset: 0; pointer-events: auto; }
        .pb-html, .pb-body { height: 100%; overflow: hidden; }
        .pbloading { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; font-weight: 800; }
        /* đấu với người: chờ lệnh đối thủ, mất kết nối; khung sân cố định co vào sân khấu, giữ tỉ lệ */
        .pvpwait { pointer-events: none; text-shadow: 0 2px 4px #000; }
        .pvpwait[hidden] { display: none; }
        .pb-body.pvpfixed .stage canvas { object-fit: contain; }
        /* nút Bóng, nút vòng triệu hồi ở ô của nút Mega (phone.css "mega"): điện thoại cầm dọc thì Guard không trải cả hàng đè lên chúng */
        @media (orientation: portrait) and (max-width: 700px) {
          .pb-body.myfight[data-screen=battle]:has(#ballBtn) #controls #guardBtn,
          .pb-body.myfight[data-screen=battle]:has(#ringBtn:not([hidden])) #controls #guardBtn { grid-area: guard; }
          .pb-body.myfight[data-screen=battle] #ballBtn { min-height: 54px; height: 54px; font-size: 14px; }
          .pb-body.myfight.manualon[data-screen=battle] #ballBtn { min-height: 34px; height: 34px; }
        }
        /* Hoopa trong trận hoang dã, màn rộng: nút dạng, nút vòng và nút Bóng chia nhau một hàng, không đẩy nút Tự điều khiển xuống dòng */
        @media (min-width: 701px) and (min-height: 501px) {
          .pb-body.myfight[data-screen=battle] .controls:has(#ringBtn:not([hidden])):has(#ballBtn) .sigbtns > button { flex: 1 1 0; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        }
      </style>
      <div class="pb-html" data-look="broadcast"><div class="pb-body myfight" data-screen="battle"><main>
        <section id="battle" class="screen">
          <div class="stagebar"><span class="grow"></span>${hasLeave ? '<button id="leaveBtn" class="ghost small"></button>' : ''}</div>
          <div class="stage" id="stage"><canvas id="c"></canvas><p class="pbloading pvpwait" hidden></p><div class="fieldtags"><span id="wxTag" class="wxtag" hidden></span><span id="timeTag" class="wxtag" hidden></span><span id="fieldTag" class="wxtag" hidden></span></div><div id="stick" class="stick" hidden><i></i></div><p class="pbloading"></p></div>
          <div id="controls">
            <div id="moves" class="moves"></div>
            <div class="controls">
              <div id="bench" class="bench"></div>
              <div class="sigbtns"><button id="megaBtn" class="mega" hidden></button><button id="ringBtn" class="mega" hidden></button>${isWild ? '<button id="ballBtn" class="mega"></button>' : ''}</div>
              <button id="dodgeBtn" class="dodge" hidden></button>
              <button id="guardBtn" class="dodge guard"></button>
              <button id="manualBtn" class="manual" aria-pressed="false"></button>
            </div>
          </div>
        </section>
      </main></div></div>`;
    const $ = (id) => root.getElementById(id);
    this.html = root.querySelector('.pb-html');
    this.html.lang = PG.lang;
    this.body = root.querySelector('.pb-body');
    this.stage = $('stage');
    this.canvas = $('c');
    this.canvas.setAttribute('aria-label', PG.t('Battle'));
    this.loading = root.querySelector('.pbloading:not(.pvpwait)');
    this.waitNotice = root.querySelector('.pvpwait');
    this.loading.textContent = PG.t('Loading the battle…');
    this.movesBox = $('moves');
    this.benchBox = $('bench');
    this.weatherTag = $('wxTag');
    this.timeTag = $('timeTag');
    this.fieldTag = $('fieldTag');
    this.stickBox = $('stick');
    this.guardButton = $('guardBtn');
    this.dodgeButton = $('dodgeBtn');
    this.manualButton = $('manualBtn');
    this.ballButton = $('ballBtn');
    this.leaveButton = $('leaveBtn');
    this.megaButton = $('megaBtn');
    this.ringButton = $('ringBtn');
    this.guardButton.textContent = PG.t('Guard');
    this.guardButton.title = PG.t('Guard: blocks for half a second; a hit in that time deals 65% less damage (Shift)');
    this.dodgeButton.textContent = PG.t('Dodge');
    this.dodgeButton.title = PG.t('Dodge: dash the way you are going (Space)');
    this.manualButton.title = PG.t('Steer yourself (phone: drag on the arena; keyboard: WASD or the arrow keys)');
    if (this.ballButton) {
      this.ballButton.textContent = PG.t('Ball');
      this.ballButton.title = PG.t("Throw a ball (B): the lower the wild Pokémon's HP, the easier it is to catch");
    }
    if (this.leaveButton) this.leaveButton.textContent = this.battle.pvp ? PG.t('Give up') : PG.t('Run');
  }

  // Trận đã dựng: khung vẽ của engine, hàng Pokémon dự bị, nút và phím
  attach(b, E) {
    this.loading.remove();
    this.viewOptions = {
      viewer: () => this.battle.side, scale: 1, plates: () => innerWidth > 700 || !E.LAYOUT.landscape, bannerText: () => null,
      winner: () => (b.done ? E.winnerSide(b) : undefined),
    };
    this.buildView();
    b.pbSmartCam = true;   // camera tự bám theo các Pokémon (bản vá 26 của engine)
    this.body.classList.add('flatview');
    this.fitCanvas();
    if (!b.cam.z) b.updateCamera();   // chưa có nhịp nào: khung đầu sẽ thấy cả mép ngoài ảnh sân
    this.resizeObserver = new ResizeObserver(() => this.fitCanvas());
    this.resizeObserver.observe(this.stage);
    this.buildBench();
    this.bindControls();
    this.setManual(false);
  }

  bindControls() {
    const battle = this.battle;
    this.guardButton.onclick = () => battle.send({ kind: 'guard' });
    this.dodgeButton.onclick = () => battle.send({ kind: 'dodge' });
    this.manualButton.onclick = () => this.setManual(!this.manual);
    if (this.ballButton) this.ballButton.onclick = () => battle.promptCatch();
    if (this.leaveButton) this.leaveButton.onclick = () => battle.run();
    // (thành lệnh như nút chiêu: đấu với người thì máy kia đổi dạng ở cùng nhịp)
    this.megaButton.onclick = () => battle.send({ kind: 'form' });
    this.ringButton.onclick = () => battle.send({ kind: 'rings' });
    this.onKeyDown = (event) => {
      if (event.target.matches?.('input, select, textarea') || PG.UI.modalOpen) return;
      if (KEY_STEER[event.code]) { this.heldKeys.add(event.code); this.steerByKeys(); event.preventDefault(); }
      else if (/^Digit[1-4]$/.test(event.code)) this.movesBox.querySelectorAll('.move')[Number(event.code.slice(5)) - 1]?.click();
      else if (event.key === 'Shift') battle.send({ kind: 'guard' });
      else if (event.code === 'Space' && this.manual) { battle.send({ kind: 'dodge' }); event.preventDefault(); }
      else if (event.code === 'KeyB') battle.promptCatch();
      else if (event.code === 'KeyX' && !this.megaButton.hidden) this.megaButton.click();   // (phím Mega của trận cũ)
    };
    this.onKeyUp = (event) => { if (this.heldKeys.delete(event.code)) this.steerByKeys(); };
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    // điện thoại: chế độ tự điều khiển thì kéo ở đâu trên sân cũng được, núm điều khiển hiện dưới ngón tay
    this.stage.addEventListener('pointerdown', (event) => {
      if (!this.manual || event.target.closest('button')) return;
      const box = this.stage.getBoundingClientRect();
      this.stick = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.stage.setPointerCapture(event.pointerId);
      Object.assign(this.stickBox.style, { left: `${event.clientX - box.left}px`, top: `${event.clientY - box.top}px` });
      this.stickBox.firstChild.style.transform = '';
      this.stickBox.hidden = false;
    });
    this.stage.addEventListener('pointermove', (event) => {
      if (this.stick?.id !== event.pointerId) return;
      const dx = event.clientX - this.stick.x, dy = event.clientY - this.stick.y, distance = Math.hypot(dx, dy);
      const reach = distance > STICK_RADIUS ? STICK_RADIUS / distance : 1;
      this.stickBox.firstChild.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`;
      this.steer(dx, dy);
    });
    for (const type of ['pointerup', 'pointercancel']) {
      this.stage.addEventListener(type, (event) => {
        if (this.stick?.id !== event.pointerId) return;
        this.stick = null;
        this.stickBox.hidden = true;
        this.steer(0, 0);
      });
    }
  }

  // Hết trận: thôi nghe phím và cỡ màn hình (màn trận vẫn hiện dưới bảng tổng kết)
  stopControls() {
    removeEventListener('keydown', this.onKeyDown);
    removeEventListener('keyup', this.onKeyUp);
    this.resizeObserver?.disconnect();
    this.closePick();
  }

  // Không dựng được trận (nạp engine lỗi): bỏ màn này, trận cũ thay vào
  remove() {
    this.stopControls();
    this.host.remove();
  }

  // Cách vẽ sân. Đấu với người trên điện thoại cầm dọc: sân ngang (trận tính trên sân đó) vẽ xoay dọc lấp đầy sân khấu, mình ở dưới,
  // như trận online của pixelmon-battle; còn lại vẽ như thường (đấu với người: sân ngang co vào sân khấu, giữ tỉ lệ)
  buildView() {
    const { b, E, lockstep } = this.battle;
    this.turned = Boolean(lockstep) && PHONE_UPRIGHT.matches;
    this.view = this.turned ? E.makeTurnedView(this.canvas, b, { ...this.viewOptions, bottom: this.battle.side, height: this.turnedHeight() })
      : E.makeView(this.canvas, b, this.viewOptions);
    this.resolution = new PbResolution(this.canvas, PG.pbQuality());   // (sau khi dựng: makeView gỡ setTransform riêng của khung vẽ)
    this.body.classList.toggle('pvpfixed', Boolean(lockstep) && !this.turned);
  }

  // chiều cao khung vẽ xoay dọc (bề rộng NARROW_CANVAS) cho vừa sân khấu
  turnedHeight() {
    return Math.max(1, Math.round((NARROW_CANVAS * this.stage.clientHeight) / (this.stage.clientWidth || NARROW_CANVAS)));
  }

  // Khung vẽ lấy đúng hình của sân khấu (16:9, hay cả chỗ trên cụm nút khi điện thoại cầm dọc): camera tự đóng khung các Pokémon
  // Đấu với người: khung cố định (cả khi sân khấu chưa có cỡ); xoay máy giữa trận chỉ đổi cách vẽ (buildView), trận không đổi
  fitCanvas() {
    const { b, E } = this.battle, layout = b.rkL;
    if (this.battle.lockstep) {
      layout.W = WIDE_CANVAS;
      layout.H = PVP_CANVAS_HEIGHT;
      if (this.turned !== PHONE_UPRIGHT.matches) this.buildView();
    } else {
      if (!this.stage.clientWidth) return;
      layout.W = layout.landscape || !PHONE_UPRIGHT.matches ? WIDE_CANVAS : NARROW_CANVAS;
      layout.H = Math.round((layout.W * this.stage.clientHeight) / this.stage.clientWidth);
    }
    E.inArena(b);   // (engine giữ một bản bố cục của trận: LAYOUT)
    Object.assign(E.LAYOUT, { W: layout.W, H: layout.H });
    if (this.turned) { this.view.resize(this.turnedHeight()); return; }
    if (this.canvas.width !== layout.W || this.canvas.height !== layout.H) Object.assign(this.canvas, { width: layout.W, height: layout.H });
  }

  // Sân xoay theo điện thoại: giữa hai chiêu, không lúc đang thả Pokémon, tiến hoá Mega hay vòng của Hoopa đang làm việc
  turnWithPhone() {
    const { b } = this.battle;
    const isBusy = (fighter) => fighter && !fighter.hidden && (fighter.megaing || fighter.appearT > 0 || fighter.recallT > 0);
    if (b.rkL.landscape !== PHONE_UPRIGHT.matches) { this.turnWait = 0; return; }
    if (b.over || b.cinematic || b.frame < b.fightStart || b.teams.some((team) => team.ctl) || b.fighters.some(isBusy) || this.battle.forms.isBusy()) return;
    if (b.fighters.some((fighter) => fighter?.action) && ++this.turnWait < TURN_WAIT_TICKS) return;
    const turned = b.pbTurnArena();
    this.battle.field?.turn(turned);   // (nền sân có luật xoay theo)
    this.fitCanvas();
    b.updateCamera();
    this.canvas.animate([{ opacity: 0 }, { opacity: 1 }], TURN_FADE_MS);
  }

  render() {
    if (!this.view) return;
    const { b, state } = this.battle;
    this.resolution.beforeDraw(performance.now(), state === 'fight' && !b.done && !this.pick);
    this.view();
  }

  draw() {
    this.render();
    this.drawControls();
  }

  isPicking() {
    return Boolean(this.pick);
  }

  // Ảnh chân dung của pixelmon-battle (cắt từ tấm gộp) nếu loài có, không thì ảnh chân dung của pixelmon
  portrait(mon) {
    const fallback = () => {
      const image = el('img');
      image.alt = '';
      image.src = PG.portraitUrl(mon.species, mon);
      image.onerror = () => { image.onerror = null; image.src = PG.spriteUrl(mon.species, mon); };
      return image;
    };
    const dex = PG.PIXELMON_BATTLE_KEYS.portraits[mon.species];
    const loading = dex && globalThis.pixelmonPackedImage?.(`pb/assets/portraits/${dex}_Normal.png`);
    if (!loading) return fallback();
    const canvas = el('canvas');
    loading.then((image) => {
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
    }).catch(() => canvas.replaceWith(fallback()));
    return canvas;
  }

  buildBench() {
    const mons = this.battle.teamMons(this.battle.side);
    this.benchBox.style.setProperty('--bench-cols', String(mons.length));
    this.benchBox.replaceChildren(...mons.map((mon, index) => {
      const button = el('button', 'mon'), hp = el('div', 'hp'), status = el('em', 'bst');
      hp.append(el('i'));
      status.hidden = true;
      button.append(this.portrait(mon), el('span', '', mon.name), hp, status);
      button.setAttribute('aria-label', PG.t('Switch to {name}', { name: mon.name }));
      button.onclick = () => { this.wantSwitch = this.wantSwitch === index ? null : index; };
      return button;
    }));
  }

  // Chiêu bị khoá của con đang ra sân: pixelmon có, engine chưa có hiệu ứng
  lockedMoveNames() {
    const mon = this.battle.monOnField(this.battle.side), moveKeys = PG.PIXELMON_BATTLE_KEYS.moves;
    return mon ? mon.moves.filter((id) => !moveKeys[id]).map((id) => PG.MOVES[id].name) : [];
  }

  moveButton(move) {
    const button = el('button', `move${LIGHT_TYPES.has(move.type) ? ' light' : ''}`), text = el('span', 'tx');
    button.style.setProperty('--tc', TYPE_COLORS[move.type] || FALLBACK_TYPE_COLOR);
    text.append(el('span', 'nm', move.name), el('span', 'meta'));
    button.append(el('i', 'cd'), el('span', 'ty', move.type.slice(0, 3)), text, el('span', 'pw', move.power ? String(move.power) : '—'));
    button.setAttribute('aria-label', PG.t('Use {move}', { move: move.name }));
    // bấm lại chiêu đang chờ tung là huỷ, như trang đó
    button.onclick = () => this.battle.send({ kind: 'move', name: move.name, ...(this.moveStatus.find((x) => x.name === move.name)?.called ? { cancel: true } : {}) });
    return button;
  }

  lockedMoveButton(name) {
    const button = el('button', 'move placeholder', `🔒 ${name}`);
    button.disabled = true;
    button.title = PG.t('{move} has no move effect in this battle yet', { move: name });
    return button;
  }

  paintMove(button, move) {
    // món cầm của pixelmon khoá chiêu này (Choice, Assault Vest): engine không biết món đó nên vẫn báo chiêu sẵn sàng
    const heldBy = this.battle.heldItems.holdReason(this.battle.b.fighters[this.battle.side], move);
    const isReady = move.charge >= 1 && !heldBy, eff = move.eff == null ? null : EFFECTIVENESS.find(([value]) => move.eff <= value)[1];
    button.querySelector('.cd').style.width = isReady ? '0%' : `${(1 - move.charge) * 100}%`;
    button.classList.toggle('ready', isReady);
    button.classList.toggle('near', Boolean(move.inRange));
    button.classList.toggle('called', Boolean(move.called));
    button.disabled = !isReady && !move.called;
    const usesLeft = move.left == null ? '' : `${move.left === 1 ? PG.t('1 use left') : PG.t('{count} uses left', { count: move.left })} · `;
    // (ổ khoá thay số sức mạnh, tên món ở dòng dưới: nút chiêu hẹp, nhất là màn dọc)
    button.querySelector('.pw').textContent = heldBy ? '🔒' : move.power ? String(move.power) : '—';
    button.querySelector('.meta').textContent = heldBy || (move.locked
      ? (move.heal || move.battleCap ? PG.t('Used up for this battle') : PG.t('Used up · switch out to reset'))
      : usesLeft + (eff ? PG.t(eff) : move.cat === 'status' ? PG.t('Status') : PG.TYPES[move.type]?.name || move.type));
    button.dataset.eff = move.eff == null ? '' : move.eff > 1 ? 'super' : move.eff === 0 ? 'none' : move.eff < 1 ? 'weak' : '';
  }

  drawMoves() {
    const { E, b } = this.battle;
    const status = this.moveStatus = E.moveStatus(b, this.battle.side) || [];
    const locked = this.lockedMoveNames().slice(0, Math.max(0, MOVE_SLOTS - status.length));
    const key = `${status.map((move) => move.name).join('|')}#${locked.join('|')}`;
    if (this.movesKey !== key) {
      this.movesKey = key;
      const buttons = [...status.map((move) => this.moveButton(move)), ...locked.map((name) => this.lockedMoveButton(name))];
      while (buttons.length < MOVE_SLOTS) {
        const placeholder = el('button', 'move placeholder', '—');
        placeholder.disabled = true;
        buttons.push(placeholder);
      }
      this.movesBox.replaceChildren(...buttons);
    }
    status.forEach((move, index) => this.paintMove(this.movesBox.children[index], move));
  }

  drawControls() {
    const { E, b } = this.battle, own = this.battle.side, side = b.rk.sides[own], out = b.fighters[own], fighters = b.teams[own].mons;
    this.drawMoves();
    this.showWaitNotice();
    // như trang đó: không đổi lúc đang tung chiêu hay trước khi hết thời gian chờ đổi, nên giữ lệnh tới lúc đó
    if (this.wantSwitch != null && out && !out.action && (E.switchReady(b, own) ?? 1) >= 1) {
      this.battle.send({ kind: 'switch', to: this.wantSwitch });
      this.wantSwitch = null;
    }
    const isChoosing = Boolean(side?.choosing) && !b.done;
    this.benchBox.classList.toggle('choosing', isChoosing);
    if (isChoosing && !this.wasChoosing) this.openPick(fighters);
    if (!isChoosing && this.wasChoosing) this.closePick();   // (đấu với người: hết giờ chọn thì engine tự chọn)
    this.wasChoosing = isChoosing;
    [...this.benchBox.children].forEach((button, index) => {
      const fighter = fighters[index], isOut = fighter === out && !fighter.hidden && !fighter.fainted, hp = Math.max(0, fighter.hp / fighter.maxHp);
      button.classList.toggle('out', isOut);
      button.classList.toggle('want', this.wantSwitch === index);
      button.disabled = fighter.fainted || isOut || b.done;
      const bar = button.querySelector('.hp i');
      bar.style.width = `${hp * 100}%`;
      bar.style.background = hpColor(hp);
      const statusChip = button.querySelector('.bst'), status = statusOf(fighter);
      if (statusChip.dataset.st !== status) {
        statusChip.dataset.st = status;
        statusChip.textContent = status.toUpperCase();
        statusChip.className = `bst${status ? ` st-${status}` : ''}`;
        statusChip.hidden = !status;
      }
    });
    this.showTag(this.weatherTag, this.battle.weather.status(), PG.t('Weather'));
    this.showTag(this.timeTag, this.battle.dayNight.status(), PG.t('Time of day'));
    this.showTag(this.fieldTag, this.battle.field?.status() || null, PG.t('Battle field'));
    const guardWait = Math.min(E.guardReadyIn?.(b, own, 0) ?? 0, GUARD_COOLDOWN_TICKS), dodgeWait = this.manual ? E.dodgeReadyIn(b, own, 0) : 0;
    this.guardButton.classList.toggle('cooling', guardWait > 0);
    this.guardButton.style.setProperty('--cd', `${(guardWait / GUARD_COOLDOWN_TICKS) * 100}%`);
    this.dodgeButton.hidden = !this.manual;
    this.dodgeButton.classList.toggle('cooling', dodgeWait > 0);
    this.dodgeButton.style.setProperty('--cd', `${Math.min(1, dodgeWait / DODGE_COOLDOWN_TICKS) * 100}%`);
    this.battle.forms.paintButtons(this.megaButton, this.ringButton);
    if (this.ballButton) this.ballButton.disabled = !this.battle.canThrowBall();
    if (this.leaveButton) this.leaveButton.disabled = this.battle.state !== 'fight' || (this.battle.pvp && b.done);
  }

  // Đấu với người: lệnh đối thủ đến chậm, hay mất kết nối và đang vào lại phòng (pvp-session.js), như trận cũ
  showWaitNotice() {
    const lockstep = this.battle.lockstep;
    const notice = !lockstep || this.battle.b.done ? '' : lockstep.connection.reconnecting ? PG.t('Connection lost. Reconnecting…')
      : lockstep.isWaiting() ? PG.t('Waiting for your opponent…') : '';
    this.waitNotice.hidden = !notice;
    if (this.waitNotice.textContent !== notice) this.waitNotice.textContent = notice;
  }

  // Thời tiết, ngày đêm: biểu tượng dưới đồng hồ trận, tên và số giây còn lại khi rê chuột; ẩn khi không có
  showTag(tag, status, what) {
    tag.hidden = !status;
    if (!status) return;
    const name = `${status.label}${status.seconds != null ? ` · ${PG.t('{seconds}s left', { seconds: status.seconds })}` : ''}`;
    if (tag.dataset.name === name) return;
    tag.dataset.name = name;
    tag.textContent = status.icon;
    tag.title = `${name}. ${status.help}`;
    tag.setAttribute('aria-label', `${what}: ${name}. ${status.help}`);
    tag.style.setProperty('--wx', status.color);
  }

  // Con trên sân gục mà còn con khác: thẻ từng con hiện trên sân, trận chờ người chơi chọn (như màn chọn của trang đó)
  openPick(fighters) {
    const box = el('div'), row = el('div', 'pcards');
    const columns = PORTRAIT_SCREEN.matches ? Math.min(3, fighters.length) : fighters.length;
    box.id = 'pick';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', PG.t('Choose your next Pokémon'));
    box.style.cssText = `--cols:${columns};--rows:${Math.ceil(fighters.length / columns)}`;
    row.append(...fighters.map((fighter, index) => {
      const mon = this.battle.teamMons(this.battle.side)[index], card = el('button', 'pcard'), types = el('div', 'types'), bar = el('div', 'php'), fill = el('i'), numbers = el('div', 'pnums');
      const hp = Math.max(0, fighter.hp / fighter.maxHp), status = statusOf(fighter);
      mon.types.forEach((type) => types.append(typeChip(type)));
      fill.style.width = `${hp * 100}%`;
      fill.style.background = hpColor(hp);
      bar.append(fill);
      numbers.append(fighter.fainted ? el('span', 'pstate', PG.t('Fainted')) : el('span', '', `HP ${Math.ceil(fighter.hp)} / ${fighter.maxHp}`));
      if (status) types.append(el('em', `bst st-${status}`, status.toUpperCase()));
      card.append(el('b', '', mon.name), types, this.portrait(mon), bar, numbers);
      card.style.cssText = `--tc:${TYPE_COLORS[mon.types[0]] || FALLBACK_TYPE_COLOR};--d:${PICK_CARD_DELAY_S + index * PICK_CARD_STEP_S}s`;
      card.classList.toggle('gone', fighter.fainted);
      card.disabled = fighter.fainted;
      card.setAttribute('aria-label', `${mon.name}, ${numbers.textContent}`);
      card.onclick = () => { this.wantSwitch = index; this.closePick(); };
      return card;
    }));
    box.append(el('h2', '', PG.t('Choose a Pokémon')), row);
    this.closePick();
    this.body.append(box);
    this.pick = box;
    row.querySelector('.pcard:not(:disabled)')?.focus();
  }

  closePick() {
    this.pick?.remove();
    this.pick = null;
  }

  setManual(on) {
    this.manual = on;
    this.dir = 0;
    this.battle.send({ kind: 'manual', on });
    this.manualButton.setAttribute('aria-pressed', String(on));
    this.manualButton.classList.toggle('on', on);
    this.manualButton.textContent = on ? PG.t('Manual') : PG.t('Auto');
    this.body.classList.toggle('manualon', on);
    this.stage.classList.toggle('steering', on);
  }

  // Hướng chạy: 0 = đứng, 1–8 = tám hướng (như trang đó)
  steer(dx, dy) {
    if (!this.manual) return;
    const dir = Math.hypot(dx, dy) < STEER_DEADZONE ? 0 : 1 + ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8);
    if (dir === this.dir) return;
    this.dir = dir;
    this.battle.send({ kind: 'steer', dir });
  }

  steerByKeys() {
    let x = 0, y = 0;
    for (const code of this.heldKeys) { x += KEY_STEER[code][0]; y += KEY_STEER[code][1]; }
    this.steer(x * KEY_STEER_REACH, y * KEY_STEER_REACH);
  }
}
