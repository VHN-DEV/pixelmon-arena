// Món cầm của pixelmon trong trận đánh bằng engine pixelmon-battle: cùng luật, cùng số với trận cũ (battle-engine.js,
// held-item-rules.js), như duyệt ngày 2026-12-14. Gắn từ ngoài engine theo cách engine tự làm món của chế độ xếp hạng
// (o1e / VDa trong engine.bundle.js): bọc b.hit, b.chip, b.changeStage, nối b.hpFloor và hai móc toàn cục của engine,
// rkItemHold (bot không chọn chiêu bị món khoá) và rkWalkK (tốc độ chạy). Món dùng một lần (quả mọng, Gem, Focus Sash...)
// mất khỏi Pokémon luôn, như trận cũ.
// Món cần chỗ trong engine (Ring Target, Utility Umbrella, Covert Cloak, Heavy-Duty Boots, đá thời tiết) đọc f.pixelmonItem và
// globalThis.pixelmonWeatherTicks qua bản vá tools/pixelmon-battle-patches/02-held-items; bản vá đó cũng mở globalThis.pixelmonEngine
// (đòn tiếp xúc, lú lẫn, thời gian hồi chiêu) cho Rocky Helmet, Sticky Barb, quả ghét vị, Quick Claw, Lagging Tail, Custap Berry.
// Engine không có PP: Leppa Berry trả lại lượt dùng cho chiêu engine vừa khoá vì dùng hết (restoreUses).
import {
  HELD_ITEM_TICK_SECONDS, GEM_POWER, RESIST_BERRY_DAMAGE, WEATHER_ROCK_DURATION, findStatMultiplier, findPowerMultiplier,
  findCritMultiplier, findExtraCritChance, findEffectiveness, findTickHpRatio, findCooldownMultiplier, shouldEatResistBerry,
} from '../held-item-rules.js';
import { STATUS_FROM_ENGINE, STATUS_TO_ENGINE } from './pb-teams.js';

const TICKS_PER_SECOND = 60;
const ITEM_TICKS = HELD_ITEM_TICK_SECONDS * TICKS_PER_SECOND;
// tỉ lệ chí mạng gốc của engine: thường 1/20, chiêu dễ chí mạng (highCrit) 1/8
const BASE_CRIT_CHANCE = 1 / 20;
const HIGH_CRIT_CHANCE = 1 / 8;
// chỉ số của pixelmon -> của engine (ở engine spd là Sp. Def, spe là Speed)
const ENGINE_STAT = { atk: 'atk', def: 'def', spAtk: 'spa', spDef: 'spd', spd: 'spe' };
const ENGINE_STATS = Object.values(ENGINE_STAT);
const CATEGORY_OF = { phys: 'physical', spec: 'special' };
// quả ăn khi máu thấp mà có tác dụng ở engine này
const EAT_EFFECTS = ['healHp', 'healRatio', 'boosts', 'randomBoost', 'critMultiplier', 'sureHit', 'resetsCooldown'];
// sát thương mỗi nhịp của bão cát, mưa đá: engine gọi b.chip với đúng hai màu này (Safety Goggles chặn)
const WEATHER_CHIP_COLORS = new Set(['#d8b878', '#bfe8ff']);
const ITEM_TEXT_COLOR = '#ffd27f';
const HEAL_TEXT_COLOR = '#7aff8a';
const ITEM_HURT_COLOR = '#ff8080';
const HEAL_TEXT_LIFE = 40;
const HEAL_TEXT_RISE = 20;
const DEFAULT_BODY_HEIGHT = 30;
// engine khoá chiêu đã dùng hết lượt bằng cách đặt lastUsed của nó thành số này (fY trong engine.bundle.js)
const ENGINE_LOCKED_AT = 1e9;
// lastUsed của chiêu chưa dùng lần nào (engine đặt khi mở khoá lúc về bóng)
const NEVER_USED = -1e9;

// trận đang chạy, cho hai móc toàn cục của engine (mỗi lúc chỉ có một trận)
let active = null;

// Bot (và chế độ Tự đánh) hỏi rkItemHold trước khi chọn chiêu; mỗi bước chạy nhân tốc độ với rkWalkK; engine đã vá hỏi
// pixelmonWeatherTicks khi gọi thời tiết. Nối một lần mỗi lần nạp engine.
function hookEngineGlobals() {
  if (globalThis.rkItemHold?.pixelmon) return;
  const engineHold = globalThis.rkItemHold, engineWalk = globalThis.rkWalkK;
  globalThis.rkItemHold = Object.assign((fighter, move) => active?.holdReason(fighter, move) || engineHold?.(fighter, move) || null, { pixelmon: true });
  globalThis.rkWalkK = (fighter, speed) => engineWalk(fighter, speed) * (active?.speedMultiplier(fighter) ?? 1);
  globalThis.pixelmonWeatherTicks = (fighter, kind, ticks) => active?.weatherTicks(fighter, kind, ticks);
}

// Một lần ra chiêu: engine ghi nhịp bắt đầu chiêu vào lastUsed, mọi nhát của lần đó cùng khoá này (như khoá "eff_" của engine)
const useKeyOf = (fighter, move) => `${fighter?.side}:${move.name}:${fighter?.lastUsed?.[move.name]}`;

// Pokémon cầm món, cho món theo loài (Light Ball, Eviolite...): loài gốc (không tính dạng Mega), còn tiến hoá được không
const holderOf = (mon) => ({ species: mon.baseSpecies, canEvolve: Boolean(mon.data.evolves) });

const isOnField = (b, fighter) => (!fighter.hidden || Boolean(fighter.rkSelfHide)) && !fighter.fainted && b.fighters.includes(fighter);

export class PbHeldItems {
  /** @param {object} battle PbBattle: fighting, enemies (Pokémon của pixelmon theo thứ tự đội của engine), floatText */
  constructor(battle) {
    this.battle = battle;
    this.states = new Map();   // con của engine -> món của nó trong trận
    this.braced = new Set();   // con được Focus Sash / Focus Band giữ lại 1 máu trong nhát đang tính
    this.drainMoves = new Set(Object.values(PG.MOVES).filter((move) => move.drain).map((move) => move.name));   // cho Big Root
  }

  attach(b) {
    this.b = b;
    [this.battle.fighting, this.battle.enemies].forEach((mons, side) => b.teams[side].mons.forEach((fighter, index) => {
      const mon = mons[index];
      if (mon) this.states.set(fighter, this.newState(fighter, mon));
    }));
    for (const [fighter, state] of this.states) {
      this.boostStats(state);
      // bản vá 02-held-items đọc món đang cầm ở đây (Ring Target, Utility Umbrella, Covert Cloak, Heavy-Duty Boots)
      Object.defineProperty(fighter, 'pixelmonItem', { get: () => state.mon.heldItem, configurable: true });
    }
    this.wrapHit();
    this.wrapChip();
    this.wrapChangeStage();
    const floor = b.hpFloor;
    b.hpFloor = (fighter) => Math.max(floor ? floor(fighter) : 0, this.braced.has(fighter) ? 1 : 0);
    hookEngineGlobals();
    active = this;
  }

  detach() {
    if (active === this) active = null;
  }

  newState(fighter, mon) {
    return {
      fighter, mon, holder: holderOf(mon),
      out: false, itemTicks: 0, boostedSt: null, serial: null,
      repeatMove: null, repeatCount: 0, lock: null, critBoost: 1, sureHitNext: false, sureHitKey: null,
      gemKey: null, resistKey: null, recoilKey: null, recoilDue: false, floatKey: null, evadeKey: null, evaded: false,
      herbDue: false, mirrored: null, amuletShownAt: null, helmetKey: null, cooldownDue: null, hpSeen: fighter.hp,
    };
  }

  // ---------- món khoá chiêu: Choice (chiêu đầu tiên của lượt ra sân), Assault Vest (không chiêu trạng thái) ----------

  /** Tên món đang cấm con này dùng chiêu này, null nếu không cấm. move: chiêu của engine hay dòng moveStatus (name, cat). */
  holdReason(fighter, move) {
    const state = this.states.get(fighter), item = state?.mon.heldItem;
    if (!item || !move) return null;
    if (item.choiceLock && state.lock && move.name !== state.lock) return item.name;
    if (item.noStatusMoves && globalThis.rkIsStatusMove?.(move)) return item.name;
    return null;
  }

  /** Lệnh chiêu của người chơi có bị món cấm không (PbBattle bỏ lệnh đó). */
  blocksMove(side, moveName) {
    const fighter = this.b?.fighters[side];
    return Boolean(fighter && this.holdReason(fighter, fighter.moves?.find((move) => move.name === moveName)));
  }

  /** Hệ số tốc độ chạy từ món (Choice Scarf, Iron Ball, đồ luyện điểm nỗ lực...). */
  speedMultiplier(fighter) {
    const state = this.states.get(fighter);
    return state ? findStatMultiplier(state.mon.heldItem, 'spd', state.holder) : 1;
  }

  // ---------- mỗi nhịp ----------

  tick() {
    const b = this.b;
    if (b.phase !== 'fight' || b.over) return;
    const paused = Boolean(b.rkKoFreeze || b.cinematic);
    for (const state of this.states.values()) {
      this.tickFighter(state, paused);
      state.hpSeen = state.fighter.hp;
    }
    this.dropHeldWish();
  }

  tickFighter(state, paused) {
    const f = state.fighter, b = this.b;
    this.boostStats(state);
    if (!isOnField(b, f)) {
      if (state.out) this.leaveField(state);
      return;
    }
    state.out = true;
    this.noteUse(state);
    const item = state.mon.heldItem;
    if (state.cooldownDue && !(f.action && f.actionSerial === state.cooldownDue.serial)) this.adjustCooldown(state, item);
    if (!item) return;
    // Big Root: máu tăng trong lúc ra chiêu hút máu là phần hút được (mỗi chiêu tự hồi máu riêng, không qua hàm chung): thêm phần này
    // shortcut: máu engine hồi cùng lúc vì việc khác (Grassy Terrain, Rain Dish) cũng được thêm; vá từng chiêu hút máu nếu thành vấn đề
    if (item.drainBoost && f.actionIsMove && this.drainMoves.has(f.lastMove?.name) && f.hp > state.hpSeen) {
      this.heal(f, Math.max(1, Math.round((f.hp - state.hpSeen) * (item.drainBoost - 1))));
    }
    if (item.grounded) f.rkSmacked = true;   // Iron Ball: như bị Smack Down, đòn hệ Đất trúng cả Pokémon bay
    if (state.recoilDue) {
      state.recoilDue = false;
      this.hurt(f, Math.max(1, Math.floor(f.maxHp * item.hitRecoil)));
    }
    if (state.herbDue) this.restoreDrops(state, item);
    if (state.mirrored) this.copyBoosts(state, item);
    if (item.berry && state.mon.heldItem) this.eatBerry(state, item);
    if (paused || ++state.itemTicks < ITEM_TICKS) return;
    state.itemTicks = 0;
    if (state.mon.heldItem) this.itemTick(state, item);
  }

  // Về bóng: khoá Choice, Lansat, Micle, đếm Metronome hết hiệu lực như trận cũ
  leaveField(state) {
    Object.assign(state, {
      out: false, itemTicks: 0, lock: null, critBoost: 1, sureHitNext: false, repeatMove: null, repeatCount: 0,
      recoilDue: false, herbDue: false, mirrored: null, cooldownDue: null,
    });
  }

  // Lần ra chiêu mới (engine tăng actionSerial mỗi lần bắt đầu một việc): Metronome đếm chiêu dùng liền, Choice khoá chiêu đầu tiên
  // của lượt ra sân, Micle Berry dành cho lần ra chiêu kế tiếp
  noteUse(state) {
    const f = state.fighter, move = f.lastMove;
    if (!f.actionIsMove || !move || f.actionSerial === state.serial) return;
    state.serial = f.actionSerial;
    state.repeatCount = state.repeatMove === move.name ? state.repeatCount + 1 : 1;
    state.repeatMove = move.name;
    if (state.mon.heldItem?.choiceLock && !state.lock) state.lock = move.name;
    if (state.sureHitNext) Object.assign(state, { sureHitNext: false, sureHitKey: useKeyOf(f, move) });
    state.cooldownDue = { serial: f.actionSerial, move };
  }

  // Lagging Tail, Full Incense: chiêu vừa dùng hồi lâu hơn; Quick Claw: thỉnh thoảng hồi nhanh gấp đôi. Làm khi lần ra chiêu xong,
  // vì engine (và khoá mỗi lần ra chiêu ở đây) lấy nhịp bắt đầu chiêu trong lastUsed làm khoá của lần đó.
  adjustCooldown(state, item) {
    const f = state.fighter, move = state.cooldownDue.move;
    state.cooldownDue = null;
    const multiplier = findCooldownMultiplier(item, item?.quickClawChance ? this.b.rng.range(0, 1) : 1);
    const ticks = Math.round((move.cooldown || 0) * Math.abs(multiplier - 1));
    if (!ticks) return;
    if (multiplier > 1) {
      globalThis.pixelmonEngine.delayMove(f, move.name, ticks);
      return;
    }
    globalThis.pixelmonEngine.hasteMove(this.b, f, move, ticks);
    this.showItem(state, item);
  }

  // Lệnh chiêu người chơi xếp hàng trước lúc Choice khoá chiêu khác thì bỏ (đấu với người: cả hai bên)
  dropHeldWish() {
    for (const side of this.b.rk?.sides || []) {
      const wish = !side?.bot && side?.wantMove;
      if (wish && this.holdReason(wish.f, wish.f?.moves?.find((move) => move.name === wish.name))) side.wantMove = null;
    }
  }

  // Món nhân chỉ số (Choice, Assault Vest, Eviolite, Light Ball...): nhân vào bảng chỉ số của engine một lần, nhân lại khi engine
  // dựng bảng mới (đổi dạng, Mega, lên cấp, tiến hoá giữa trận: món theo loài xét lại loài), như engine làm với món của nó
  boostStats(state) {
    const f = state.fighter;
    if (!f.st || f.st === state.boostedSt) return;
    state.boostedSt = f.st;
    state.holder = holderOf(state.mon);
    for (const [stat, key] of Object.entries(ENGINE_STAT)) {
      const multiplier = findStatMultiplier(state.mon.heldItem, stat, state.holder);
      if (multiplier !== 1) f.st[key] = Math.round(f.st[key] * multiplier);
    }
  }

  // Mỗi HELD_ITEM_TICK_SECONDS giây trên sân: Flame Orb / Toxic Orb gây tình trạng; Leftovers, Black Sludge hồi máu, Sticky Barb làm mất máu
  itemTick(state, item) {
    const f = state.fighter, b = this.b, orb = item.statusOrb;
    if (orb && !f.status && !(f.frozen > 0) && b.applyStatus(b, f, STATUS_TO_ENGINE[orb.kind], { self: true, toxic: Boolean(orb.toxic) })) {
      f.rkNoSync = f.status;   // (Synchronize không chuyền tình trạng tự gây, như engine làm với orb của nó)
      this.showItem(state, item);
    }
    const ratio = findTickHpRatio(item, f.types);
    const amount = Math.max(1, Math.floor(f.maxHp * Math.abs(ratio)));
    if (ratio < 0) this.hurt(f, amount);
    else if (ratio > 0) this.heal(f, amount);
  }

  // Quả mọng đang cầm: ăn khi máu xuống tới berry.eatAt, hay ngay khi dính tình trạng mà quả chữa được (eatBerry của trận cũ)
  eatBerry(state, item) {
    const f = state.fighter, b = this.b, berry = item.berry;
    if (berry.restorePp) {
      this.restoreUses(state, item);
      return;
    }
    if (berry.cures) {
      if (this.cure(f, berry.cures)) this.useUp(state, item, true);
      return;
    }
    if (!berry.eatAt || f.hp <= 0 || f.hp > f.maxHp * berry.eatAt || !EAT_EFFECTS.some((effect) => berry[effect])) return;
    this.useUp(state, item, true);
    // máu của engine tính theo cấp riêng: số máu cố định (Oran Berry, Berry Juice) đổi theo tỉ lệ máu tối đa
    if (berry.healHp) this.heal(f, Math.max(1, Math.round((berry.healHp / state.mon.maxHp) * f.maxHp)));
    if (berry.healRatio) this.heal(f, Math.floor(f.maxHp * berry.healRatio));
    // Figy, Wiki, Mago, Aguav, Iapapa: tính cách giảm đúng chỉ số đó thì ghét vị quả, bị lú lẫn
    if (berry.dislikedStat && PG.NATURES[state.mon.nature]?.down === berry.dislikedStat) globalThis.pixelmonEngine.confuse(b, f);
    if (berry.boosts) this.raise(f, berry.boosts);
    if (berry.randomBoost) b.changeStage(f, ENGINE_STATS[Math.floor(b.rng.range(0, ENGINE_STATS.length))], berry.randomBoost);
    if (berry.critMultiplier) state.critBoost = berry.critMultiplier;
    if (berry.sureHit) state.sureHitNext = true;
    // Custap Berry: mọi chiêu hồi xong ngay
    if (berry.resetsCooldown) for (const move of f.moves || []) globalThis.pixelmonEngine.hasteMove(b, f, move, Infinity);
  }

  // Leppa Berry: engine giới hạn số lần dùng chiêu hồi máu (cả trận), chiêu tăng chỉ số, Fake Out (mỗi lần ra sân), Parting Shot
  // (cả trận) và khoá chiêu dùng hết. Chiêu vừa bị khoá dùng lại được như lúc mới ra sân, một lần mỗi quả (duyệt ngày 2026-12-30).
  restoreUses(state, item) {
    const f = state.fighter;
    // đợi xong việc đang làm: engine lấy lastUsed làm khoá của lần ra chiêu đang chạy
    if (f.action || !f.moves.some((move) => (f.lastUsed[move.name] ?? 0) >= ENGINE_LOCKED_AT)) return;
    const locked = this.battle.E.moveStatus(this.b, f.side).filter((move) => move.locked);
    if (!locked.length) return;
    this.useUp(state, item, true);
    for (const { name } of locked) {
      // về nhịp bắt đầu lần dùng cuối để hồi chiêu chạy tiếp; lượt đếm về 0 với cùng nhịp đó nên engine không đếm lại lần ấy
      const at = f.rkUses?.[name]?.t ?? NEVER_USED;
      f.lastUsed[name] = at;
      (f.rkUses ||= {})[name] = { t: at, c: 0 };
      if (f.rkBattleUses) delete f.rkBattleUses[name];
    }
    f.rkHealLock = f.rkHealLock?.filter((name) => !locked.some((move) => move.name === name)) || null;
    if (locked.some((move) => move.heal)) f.rkHeals = 0;
    // shortcut: số lần tăng chỉ số chung về 0 cả khi chiêu bị khoá là Fake Out; tách ra nếu cần đúng từng loại
    if (locked.some((move) => !move.heal && !move.battleCap)) f.rkBoosts = 0;
  }

  // Chữa tình trạng quả chữa được (như Lum Berry của engine); true nếu có chữa
  cure(f, cures) {
    const status = STATUS_FROM_ENGINE[f.status];
    const curesStatus = cures.includes(status), curesConfusion = cures.includes('confusion') && f.confusedT > 0;
    const thaws = cures.includes('freeze') && f.frozen > 0;
    if (curesStatus) {
      Object.assign(f, { status: null, statusT: 0, toxic: false, toxicN: 0 });
      if (status === 'sleep') { f.sleepT = 0; f.play?.('Idle', { loop: true }); }
    }
    if (curesConfusion) f.confusedT = 0;
    if (thaws) f.frozen = Math.min(f.frozen, 1);
    return curesStatus || curesConfusion || thaws;
  }

  // White Herb: chỉ số bị hạ trở lại như cũ (dùng một lần); Speed bị làm chậm theo luật riêng của engine thì giữ, như engine làm
  restoreDrops(state, item) {
    const f = state.fighter;
    state.herbDue = false;
    const lowered = Object.keys(f.stages || {}).filter((stat) => f.stages[stat] < 0);
    if (!lowered.length) return;
    for (const stat of lowered) {
      f.stages[stat] = stat === 'spe' ? Math.min(0, (f.rkSlowSpe || 0) + (f.rkWxSpe || 0)) : 0;
      if (!f.stages[stat]) delete f.stageUntil?.[stat];
    }
    this.useUp(state, item);
  }

  // Mirror Herb: đối thủ vừa tăng chỉ số nào thì Pokémon cầm nó tăng theo (dùng một lần)
  copyBoosts(state, item) {
    const raised = state.mirrored;
    state.mirrored = null;
    this.useUp(state, item);
    for (const [stat, stages] of Object.entries(raised)) this.b.changeStage(state.fighter, stat, stages);
  }

  // ---------- trong đòn đánh ----------

  wrapHit() {
    const b = this.b, hit = b.hit;
    b.hit = (attacker, target, move, opts = {}) => {
      const atk = this.states.get(attacker), def = this.states.get(target);
      if (!move || move.cat === 'status' || !target || (!atk && !def)) return hit.call(b, attacker, target, move, opts);
      if (atk) this.noteUse(atk);
      const key = useKeyOf(attacker, move), targetItem = def?.mon.heldItem;
      // Air Balloon: đòn hệ Đất không trúng tới khi bóng vỡ (bot xem trước sát thương cũng thấy vậy)
      if (targetItem?.airBalloon && move.type === 'ground' && opts.fixed == null) return opts.dry14 ? 0 : this.floats(def, targetItem, key);
      if (opts.dry14) return hit.call(b, attacker, target, move, opts);
      const sureHit = Boolean(opts.sureHit || move.sureHit || (atk && atk.sureHitKey === key));
      if (!sureHit && this.evades(def, targetItem, key, opts)) return undefined;
      const flyingIgnored = target.roosting || (target.rkSmacked && move.type === 'ground');
      const eff = findEffectiveness(targetItem, move.type, target.types.filter((type) => !(flyingIgnored && type === 'flying')), b.typeEff);
      const boosts = this.attackBoosts(atk, def, key, move, opts, eff);
      const options = { ...opts, ...(sureHit && { sureHit }), ...boosts.options };
      // Covert Cloak: như Shield Dust của engine, đòn không kèm khựng hay tình trạng (hạ chỉ số kèm theo: bản vá 02-held-items)
      if (targetItem?.blocksSecondary) Object.assign(options, { flinch: undefined, status: undefined });
      if (boosts.multiplier !== 1) options.mul14 = (opts.mul14 ?? 1) * boosts.multiplier;
      const hpBefore = target.hp, braced = this.braces(def, targetItem);
      let dealt;
      try {
        dealt = hit.call(b, attacker, target, move, options);
      } finally {
        this.braced.delete(target);
      }
      const lost = hpBefore - target.hp;
      if (boosts.gem && dealt > 0) {
        atk.gemKey = key;
        this.useUp(atk, boosts.gem);
      }
      if (boosts.resistBerry && lost > 0) {
        def.resistKey = key;
        this.useUp(def, boosts.resistBerry, true);
      }
      if (braced && lost > 0 && dealt >= hpBefore && !target.fainted) this.showItem(def, targetItem, targetItem.endure.fullHp);
      if (lost > 0) this.afterHit(attacker, atk, def, move, key, lost, eff, Boolean(globalThis.pixelmonEngine.isContact(move, opts)));
      return dealt;
    };
  }

  floats(def, item, key) {
    if (def.floatKey !== key) {
      def.floatKey = key;
      this.showItem(def, item);
    }
    return undefined;
  }

  // Bright Powder, Lax Incense: thỉnh thoảng cả lần ra chiêu trượt khỏi Pokémon cầm nó (tung một lần cho mọi nhát của lần đó)
  evades(def, item, key, opts) {
    if (!item?.evasion || opts.fixed != null) return false;
    if (def.evadeKey !== key) {
      Object.assign(def, { evadeKey: key, evaded: this.b.rng.chance(item.evasion) });
      if (def.evaded) this.b.evadeDecoy(def.fighter);
    }
    return def.evaded;
  }

  // Món làm đòn mạnh hơn (đồ tăng hệ, Life Orb, Expert Belt, Metronome, Gem), dễ chí mạng hơn, dễ làm khựng hơn (King's Rock);
  // quả giảm sát thương của bên trúng đòn. Gem và quả chỉ mất khi nhát đó trúng, rồi tác dụng tới hết lần ra chiêu đó.
  attackBoosts(atk, def, key, move, opts, eff) {
    const result = { multiplier: 1, options: {}, gem: null, resistBerry: null };
    const item = atk?.mon.heldItem, targetItem = def?.mon.heldItem;
    if (atk) {
      result.multiplier *= findPowerMultiplier(item, { type: move.type, special: move.cat === 'spec' }, atk.holder, eff, atk.repeatCount);
      const gemHolds = item?.gemType === move.type && eff > 0;
      if (atk.gemKey === key || gemHolds) result.multiplier *= GEM_POWER;
      if (gemHolds && atk.gemKey !== key) result.gem = item;
      // (engine tung chí mạng theo cờ highCrit của nhát đánh; đòn sát thương cố định không chí mạng)
      const critBoost = findCritMultiplier(item, atk.holder) * atk.critBoost;
      const critRolls = critBoost > 1 && !opts.alwaysCrit && !move.alwaysCrit && opts.fixed == null;
      if (critRolls && this.b.rng.chance(findExtraCritChance(opts.highCrit ? HIGH_CRIT_CHANCE : BASE_CRIT_CHANCE, critBoost))) {
        result.options.alwaysCrit = true;
      }
      // King's Rock, Razor Fang: chỉ thêm cho đòn chưa có cơ hội làm khựng; Covert Cloak của bên trúng đòn chặn
      if (item?.flinchChance && !opts.flinch && !targetItem?.blocksSecondary) result.options.flinch = item.flinchChance;
    }
    const resists = shouldEatResistBerry(targetItem?.berry, move.type, eff);
    if (def && (def.resistKey === key || resists)) result.multiplier *= RESIST_BERRY_DAMAGE;
    if (resists && def.resistKey !== key) result.resistBerry = targetItem;
    return result;
  }

  // Focus Sash (máu đầy) / Focus Band (đôi khi): nhát này không hạ được, còn lại 1 máu
  braces(def, item) {
    const endure = item?.endure, f = def?.fighter;
    if (!endure || (endure.fullHp ? f.hp < f.maxHp : !this.b.rng.chance(endure.chance))) return false;
    this.braced.add(f);
    return true;
  }

  // Món có tác dụng sau một nhát gây sát thương (lost: máu bên trúng đòn vừa mất), như heldItemsAfterHit của trận cũ
  afterHit(attacker, atk, def, move, key, lost, eff, contact) {
    const item = atk?.mon.heldItem;
    // Shell Bell: hồi một phần sát thương gây ra; Life Orb: mất máu một lần mỗi lần ra chiêu, ở nhịp sau như engine làm
    if (item?.damageHeal) this.heal(attacker, Math.max(1, Math.floor(lost * item.damageHeal)));
    if (item?.hitRecoil && atk.recoilKey !== key) Object.assign(atk, { recoilKey: key, recoilDue: true });
    const targetItem = def?.mon.heldItem;
    if (!targetItem) return;
    const target = def.fighter, berry = targetItem.berry || {}, category = CATEGORY_OF[move.cat];
    // Jaboca (đòn Vật lý), Rowap (đòn Đặc biệt): bên đánh mất máu, kể cả khi Pokémon cầm quả đã gục
    if (berry.foeHpRatio && berry.hitBy === category && attacker) {
      this.useUp(def, targetItem, true);
      this.hurt(attacker, Math.max(1, Math.floor(attacker.maxHp * berry.foeHpRatio)));
      return;
    }
    // Rocky Helmet: đòn tiếp xúc làm bên đánh mất máu (một lần mỗi lần ra chiêu); Sticky Barb bám sang bên đánh đang không cầm gì.
    // Protective Pads của bên đánh chặn cả hai.
    if (contact && attacker && !attacker.fainted && !item?.noContactEffects) {
      if (targetItem.contactDamage && def.helmetKey !== key) {
        def.helmetKey = key;
        this.showItem(def, targetItem);
        this.hurt(attacker, Math.max(1, Math.floor(attacker.maxHp * targetItem.contactDamage)));
      }
      if (targetItem.sticky && atk && !atk.mon.item) {
        atk.mon.item = def.mon.item;
        def.mon.item = null;
        this.showItem(atk, targetItem);
        return;
      }
    }
    if (targetItem.airBalloon) { this.useUp(def, targetItem); return; }   // bóng vỡ khi trúng đòn
    if (target.fainted || target.hp <= 0) return;
    // Weakness Policy: trúng đòn khắc hệ thì tăng mạnh chỉ số tấn công
    if (targetItem.superEffectiveBoosts && eff > 1) { this.useUp(def, targetItem); this.raise(target, targetItem.superEffectiveBoosts); return; }
    // Absorb Bulb, Cell Battery, Luminous Moss, Snowball: trúng đòn đúng hệ thì tăng một chỉ số
    if (targetItem.hitByType?.type === move.type) { this.useUp(def, targetItem); this.raise(target, targetItem.hitByType.boosts); return; }
    // Kee (đòn Vật lý), Maranga (đòn Đặc biệt): tăng một chỉ số phòng thủ
    if (berry.boosts && berry.hitBy === category) { this.useUp(def, targetItem, true); this.raise(target, berry.boosts); return; }
    // Enigma Berry: trúng đòn khắc hệ thì hồi máu
    if (berry.superEffectiveHeal && eff > 1) { this.useUp(def, targetItem, true); this.heal(target, Math.floor(target.maxHp * berry.superEffectiveHeal)); }
  }

  // ---------- chỉ số, sát thương nhỏ ----------

  // Clear Amulet: đối thủ không hạ được chỉ số; White Herb: chỉ số vừa bị hạ thì trở lại ở nhịp sau; Mirror Herb: ghi chỉ số
  // đối thủ vừa tăng để tăng theo ở nhịp sau (một chiêu tăng nhiều chỉ số thì chép đủ)
  wrapChangeStage() {
    const b = this.b, changeStage = b.changeStage.bind(b);
    b.changeStage = (fighter, stat, stages) => {
      const state = this.states.get(fighter), item = state?.mon.heldItem;
      if (item?.blocksDrops && stages < 0 && b.actor !== fighter) {
        if (state.amuletShownAt !== b.tick) { state.amuletShownAt = b.tick; this.showItem(state, item); }
        return fighter.stages?.[stat] || 0;
      }
      const before = fighter.stages?.[stat] || 0, after = changeStage(fighter, stat, stages);
      if (item?.restoresDrops && after < before && after < 0) state.herbDue = true;
      const rival = after > before ? this.rivalOf(fighter) : null;
      if (rival?.mon.heldItem?.copiesBoosts) (rival.mirrored ||= {})[stat] = (rival.mirrored[stat] || 0) + after - before;
      return after;
    };
  }

  // Đá thời tiết: thời tiết do Pokémon cầm đá đúng loại gọi kéo dài hơn (engine hỏi qua globalThis.pixelmonWeatherTicks)
  weatherTicks(fighter, kind, ticks) {
    const state = this.states.get(fighter), item = state?.mon.heldItem;
    if (item?.weatherRock !== kind) return ticks;
    this.showItem(state, item);
    return Math.round(ticks * WEATHER_ROCK_DURATION);
  }

  rivalOf(fighter) {
    const other = this.b.fighters.find((candidate) => candidate && candidate.side !== fighter.side);
    return other && isOnField(this.b, other) ? this.states.get(other) : null;
  }

  // Safety Goggles: không mất máu vì bão cát, mưa đá
  wrapChip() {
    const b = this.b, chip = b.chip.bind(b);
    b.chip = (fighter, amount, color) => {
      if (WEATHER_CHIP_COLORS.has(color) && this.states.get(fighter)?.mon.heldItem?.weatherChipImmune) return;
      return chip(fighter, amount, color);
    };
  }

  raise(fighter, boosts) {
    for (const [stat, stages] of Object.entries(boosts)) this.b.changeStage(fighter, ENGINE_STAT[stat], stages);
  }

  // Hồi máu nhờ món (số xanh như Sitrus Berry của engine)
  heal(fighter, amount) {
    if (fighter.fainted || fighter.hp <= 0 || fighter.hp >= fighter.maxHp) return;
    const before = fighter.hp;
    fighter.hp = Math.min(fighter.maxHp, fighter.hp + amount);
    fighter.hpChip = Math.max(fighter.hpChip ?? fighter.hp, fighter.hp);
    const y = fighter.y - (fighter.z || 0) - (fighter.bodyH || DEFAULT_BODY_HEIGHT) / 2 - HEAL_TEXT_RISE;
    this.b.text?.(fighter.x, y, `+${Math.round(fighter.hp - before)}`, { kind: 'dmg', life: HEAL_TEXT_LIFE, color: HEAL_TEXT_COLOR });
  }

  // Mất máu vì món (Life Orb, Black Sludge, Sticky Barb, Jaboca): b.chip hiện số và xử lý gục ngã
  hurt(fighter, amount) {
    this.b.chip(fighter, amount, ITEM_HURT_COLOR);
  }

  showItem(state, item, consume = false) {
    this.battle.floatText(state.fighter, item.name, ITEM_TEXT_COLOR, 0);
    if (consume) state.mon.item = null;
  }

  // Món dùng một lần: tên món hiện trên đầu rồi mất khỏi Pokémon (cả sau trận), như trận cũ
  useUp(state, item, eaten = false) {
    this.showItem(state, item, true);
    if (eaten) this.b.sfx?.('heal', 0.5, state.fighter.x, 1.1);
  }
}
