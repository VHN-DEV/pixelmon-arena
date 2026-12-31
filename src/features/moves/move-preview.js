// ▶ Xem thử chiêu, như trang chọn chiêu của pixelmon-battle (src/game/app.js previewSetup / previewMove): một trận nhỏ chạy ngay
// trên máy, Pokémon dùng chiêu đó lặp đi lặp lại lên một hình nộm không bao giờ hết máu, vẽ thu nhỏ trong thẻ chiêu.
// Chiêu phản đòn, che chắn, bắt chước (REACTIVE_MOVES) chỉ thấy được khi bị đánh: hình nộm là một Snorlax biết tấn công.
import { loadPbRuntime } from '../battle/pb/pb-runtime.js';
import { attachEffectSize } from '../battle/pb/pb-effect-size.js';
import { addShinySheets } from '../battle/pb/pb-shiny.js';

const FRAMES_PER_SECOND = 60;
// mỗi nửa giây nhắc lại lệnh: tắt tự đánh của Pokémon, giữ hình nộm đứng yên; từ giây thứ nhất Pokémon dùng chiêu
const INPUT_EVERY = 30;
const MOVE_FROM = 60;
// hình nộm biết đánh: ra đòn khoảng mỗi COUNTER.every khung từ khung 90, lệch nửa nhịp
const COUNTER_FROM = 90;
const COUNTER_LEAD = 15;
const PLAN_FRAMES = FRAMES_PER_SECOND * 30;
export const DUMMY_HP = 3000;
// hình nộm đánh trả đứng xa hơn ngần này thì được đặt lại sát Pokémon
const COUNTER_FAR = 60;
const COUNTER_NEAR = 50;
const PREVIEW_SEED = 7;
// thẻ chiêu vẽ trận ở 0.4 cỡ thật, không bảng tên
const PREVIEW_SCALE = 0.4;
// một vòng xem thử dài theo hồi chiêu: 8 tới 20 giây
const LOOP_MIN_SECONDS = 8;
const LOOP_MAX_SECONDS = 20;
const LOOP_EXTRA_SECONDS = 4;
const LOOP_COOLDOWN_SHARE = 1.3;
const DEFAULT_COOLDOWN = 180;
// tối đa số khung chạy tới lúc trận bắt đầu đánh
const MAX_INTRO_FRAMES = 2000;
const SLOW_SPEED = 0.5;

export const REACTIVE_MOVES = new Set(['Counter', 'Mirror Coat', 'Metal Burst', 'Sucker Punch', 'Payback', 'Avalanche', 'Revenge', 'Comeuppance',
  'Bide', 'Destiny Bond', 'Protect', 'Detect', 'Spiky Shield', "King's Shield", 'Baneful Bunker', 'Obstruct', 'Silk Trap', 'Burning Bulwark',
  'Endure', 'Mirror Move', 'Copycat', 'Me First', 'Upper Hand', 'Thunderclap']);
const COUNTER = { phys: 'bruteBonnet:Crunch', spec: 'kyogre:Ice Beam', every: 100 };
const moveNameOf = (engineId) => engineId.slice(engineId.indexOf(':') + 1);

/**
 * Lệnh từng khung và hai đội của trận xem thử.
 * @param {{ fighter: string, level: number, moveId: string, otherMoves: string[], shiny?: boolean,
 *   dummy: string, counterDummy: string|null, defaultsOf: (key: string) => string[] }} setup
 *   fighter, dummy, counterDummy: loài engine; moveId, otherMoves: mã chiêu engine; defaultsOf: chiêu mặc định của loài engine
 * @returns {{ inputsByFrame: Map<number, object[]>, teams: object[], counterKey: string|null }}
 */
export function planPreview({ fighter, level, moveId, otherMoves, shiny = false, dummy, counterDummy, defaultsOf }) {
  const moveName = moveNameOf(moveId);
  const counterKey = REACTIVE_MOVES.has(moveName) && counterDummy && counterDummy !== fighter ? counterDummy : null;
  const counterMove = moveName === 'Mirror Coat' ? COUNTER.spec : COUNTER.phys;
  const inputsByFrame = new Map();
  const add = (at, input) => (inputsByFrame.get(at) || inputsByFrame.set(at, []).get(at)).push({ at, ...input });
  for (let frame = 0; frame < PLAN_FRAMES; frame += INPUT_EVERY) {
    add(frame, { side: 0, kind: 'autoatk', on: false });
    add(frame, { side: 1, kind: 'manual', on: true });
    add(frame, { side: 1, kind: 'autoatk', on: false });
    add(frame, { side: 1, kind: 'autoguard', on: false });
    if (frame >= MOVE_FROM) add(frame, { side: 0, kind: 'move', name: moveName });
    if (counterKey && frame >= COUNTER_FROM && frame % COUNTER.every < INPUT_EVERY) add(frame + COUNTER_LEAD, { side: 1, kind: 'move', name: moveNameOf(counterMove) });
  }
  const dummyKey = counterKey || dummy;
  const dummyMoves = counterKey ? [counterMove, COUNTER.phys, COUNTER.spec, ...defaultsOf(counterKey)] : defaultsOf(dummyKey);
  const unique = (list) => [...new Set(list)].slice(0, 4);
  const teams = [
    { name: 'You', trainer: null, mons: [fighter], moves: [unique([moveId, ...otherMoves])], monBoons: [[`lv:${level}`]], shiny: [shiny], gimmick: null, bot: false },
    { name: 'Training dummy', trainer: null, mons: [dummyKey], moves: [unique(dummyMoves)], gimmick: null, bot: false },
  ];
  return { inputsByFrame, teams, counterKey };
}

/**
 * Trước mỗi khung: hình nộm (bên 1) luôn từ DUMMY_HP máu trở lên, hai bên dưới nửa máu thì hồi đầy; hình nộm đánh trả đứng xa
 * thì đặt lại sát Pokémon, và đáp mỗi động tác mới của Pokémon bằng chiêu đầu của nó (battle.pbPreviewSeen: động tác đã đáp).
 */
export function holdDummy(battle, inputs, counterKey) {
  const dummy = battle.fighters?.find((fighter) => fighter && fighter.side === 1);
  if (!dummy || dummy.fainted) return inputs;
  if (dummy.maxHp < DUMMY_HP) dummy.maxHp = dummy.hp = DUMMY_HP;
  if (dummy.hp < dummy.maxHp / 2) dummy.hp = dummy.maxHp;
  const user = battle.fighters.find((fighter) => fighter && fighter.side === 0);
  if (!user || user.fainted) return inputs;
  if (user.hp < user.maxHp / 2) user.hp = user.maxHp;
  if (!counterKey || dummy.rkKey !== counterKey) return inputs;
  if (!dummy.action && !dummy.hidden && Math.hypot(dummy.x - user.x, dummy.y - user.y) > COUNTER_FAR) {
    const angle = Math.atan2(dummy.y - user.y, dummy.x - user.x);
    dummy.x = user.x + Math.cos(angle) * COUNTER_NEAR;
    dummy.y = user.y + Math.sin(angle) * COUNTER_NEAR;
  }
  if (!user.action || user.action === battle.pbPreviewSeen || dummy.action || dummy.hidden) return inputs;
  battle.pbPreviewSeen = user.action;
  return [...inputs, { at: battle.frame, side: 1, kind: 'move', name: dummy.moves?.[0]?.name }];
}

const loopFramesFor = (cooldown) => Math.round(FRAMES_PER_SECOND
  * Math.min(LOOP_MAX_SECONDS, Math.max(LOOP_MIN_SECONDS, ((cooldown || DEFAULT_COOLDOWN) / FRAMES_PER_SECOND) * LOOP_COOLDOWN_SHARE + LOOP_EXTRA_SECONDS)));

/**
 * Chạy xem thử trên khung vẽ canvas cho tới khi canvas rời trang hoặc gọi stop().
 * @param {HTMLCanvasElement} canvas
 * @param {{ mon: object, moveId: string, onStatus: (state: 'loading'|'playing'|'failed') => void }} options  mon: Pokémon của pixelmon
 * @returns {{ stop: () => void, restart: () => void, toggleSlow: () => boolean }}
 */
export function playMovePreview(canvas, { mon, moveId, onStatus }) {
  const keys = PG.PIXELMON_BATTLE_KEYS;
  const control = { dead: false, speed: 1, restart: () => {} };
  const stop = () => { control.dead = true; };
  (async () => {
    onStatus('loading');
    const { engine: E } = await loadPbRuntime();
    const plan = planPreview({
      fighter: keys.species[mon.baseSpecies || mon.species],
      level: mon.level,
      moveId: keys.moves[moveId],
      otherMoves: mon.moves.map((id) => keys.moves[id]).filter(Boolean),
      shiny: Boolean(mon.shiny),
      dummy: keys.species.magikarp,
      counterDummy: keys.species.snorlax,
      defaultsOf: (key) => E.INFO[key]?.defaults || [],
    });
    const arena = E.ARENAS[0]?.key || null;
    await Promise.all([E.loadRankedAssets(E.battleKeys(plan.teams)), E.loadArena(arena)]);
    const assets = await E.loadRankedAssets([]);
    const loopFrames = loopFramesFor(PG.PIXELMON_BATTLE_MOVES[moveId]?.cd);
    let battle, draw, endFrame, stepsOwed = 0;
    control.restart = () => {
      battle = E.createBattle(assets, PREVIEW_SEED, plan.teams, arena);
      attachEffectSize(battle);
      for (let i = 0; battle.frame < battle.fightStart && !battle.done && i < MAX_INTRO_FRAMES; i++) E.stepRanked(battle, plan.inputsByFrame.get(battle.frame) || []);
      endFrame = battle.frame + loopFrames;
      stepsOwed = 0;
      draw = E.makeView(canvas, battle, { scale: PREVIEW_SCALE, plates: () => false, viewer: () => -1 });
    };
    control.restart();
    await addShinySheets(assets, battle.teams.flatMap((team) => team.mons));
    if (control.dead) return;
    onStatus('playing');
    const animate = () => {
      if (control.dead || !canvas.isConnected) return;
      for (stepsOwed += control.speed; stepsOwed >= 1;) {
        stepsOwed--;
        if (battle.done || battle.frame >= endFrame) { control.restart(); break; }
        E.stepRanked(battle, holdDummy(battle, plan.inputsByFrame.get(battle.frame % PLAN_FRAMES) || [], plan.counterKey));
      }
      draw();
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  })().catch((error) => {
    console.warn('move preview', error);
    if (!control.dead) onStatus('failed');
  });
  return {
    stop,
    restart: () => control.restart(),
    toggleSlow: () => { control.speed = control.speed === 1 ? SLOW_SPEED : 1; return control.speed < 1; },
  };
}
