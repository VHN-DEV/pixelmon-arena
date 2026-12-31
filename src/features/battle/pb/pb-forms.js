// Đổi dạng trong trận, Mega và cơ chế đặc trưng cho trận đánh bằng engine pixelmon-battle, chép từ trang đấu bot của kho đó
// (src/offline/js/main.js: startBattle, formTick, useSig, changeForm, ringTick, drawControls). Luật của pixelmon thêm vào:
//   - Pokémon của người chơi chỉ có dạng đã mở khoá (pokemon/form-unlocks.js); đối thủ có mọi dạng. Đấu PvP với người thì hai bên
//     đều là người chơi, mỗi bên theo món của chính mình (opts.formUnlocks, gửi kèm đội);
//   - Mega, Nguyên thuỷ, Gigantamax theo luật cũ của pixelmon: mỗi con một dạng (battleGimmickForm), mỗi bên một lần mỗi trận
//     (Nguyên thuỷ không tính), Nguyên thuỷ và con đã hoá Mega ngoài trận tự hoá khi ra sân; đối thủ không tự bấm Mega.
// Engine làm Mega bằng "đá" của đội (gimmicks, bản vá 03-held-gimmicks); dạng Mega chỉ loài PMD có thì trang này chạy như cơ chế
// đặc trưng một lần mỗi trận, như trang đó làm.
import { findDragonAscentMega, formLabel } from './pb-form-families.js';
import { createSignatures } from './pb-signatures.js';
import { megaLabelOf, findEngineGimmick, GMAX_LABEL } from './pb-teams.js';
import { filterUnlockedForms, canUseStellar, canSchool, canBattleBond, formUnlockAnswers } from '../../pokemon/form-unlocks.js';

// nhịp chờ giữa hai lần đổi dạng thường (2 giây)
const FORM_COOLDOWN_TICKS = 120;
// cơ chế đặc trưng: ánh sáng tụ lại chừng ấy nhịp rồi mới đổi dạng; cảnh tụ sáng dài chừng ấy nhịp
const SIGNATURE_GATHER_TICKS = 10;
const SIGNATURE_SCENE_TICKS = 26;
const NEVER = -1e9;
const DEFAULT_BOT_LEVEL = 3;
const BOT_LEVEL_COUNT = 5;
// bot nhìn lại dạng: cơ chế mỗi (6 - mức) * 12 nhịp; đổi dạng thường mỗi (8 - mức) giây; cơ chế một lần mỗi trận chờ (9 - mức) giây
const SIGNATURE_LOOK_STEP_TICKS = 12;
const FORM_LOOK_STEP_TICKS = 60;
const ONCE_WAIT_STEP_TICKS = 60;
const SIGNATURE_LOOK_LEVELS = BOT_LEVEL_COUNT + 1;
const FORM_LOOK_LEVELS = 8;
const ONCE_WAIT_LEVELS = 9;
// bot đổi dạng khi dạng tốt nhất hơn hẳn dạng đang mang; may rủi ±10%
const BOT_SWITCH_MARGIN = 1.2;
const BOT_LUCK = 0.2;
// vòng của Hoopa: bot triệu hồi chậm hơn (5 - mức) giây
const SUMMON_WAIT_STEP_TICKS = 60;
const TICKS_PER_SECOND = 60;
// cơ chế engine chạy mà dữ liệu engine bỏ sót ability (Zorua của Asterra...): gán vào spec; Wimp Out engine chạy như Emergency Exit
const ENGINE_SIGNATURE_ABILITIES = new Set(['Illusion', 'Disguise', 'Wonder Guard', 'Emergency Exit']);
const ENGINE_ABILITY_ALIASES = { 'Wimp Out': 'Emergency Exit' };
const SUMMON_KEY = /^hoopa/;
const CRAMORANT_KEY = /^cramorant/;
const OGERPON_KEY = /^ogerpon/;
const TYPE_FORM_KEY = /^(arceus|silvally)/;
const MINIOR_KEY = 'minior';
const CORE_LABELS = ['Meteor', 'Core'];
const STELLAR_LABEL = 'Stellar';
const PMD_MEGA_LABEL = 'Mega';
// Mega, Nguyên thuỷ, Gigantamax, Battle Bond: chữ trên nút
const GIMMICK_ACTIONS = { mega: 'Mega Evolve', primal: 'Primal Reversion', gmax: 'G-Max', bond: 'Battle Bond' };
const STATUS_TEXT_LIFE = 50;
const FORM_TEXT_LIFE = 70;
const SKETCH_TEXT_LIFE = 80;
const SIGNATURE_TEXT_COLOR = '#ffe6a0';
const FORM_TEXT_COLOR = '#d8c8ff';
const PLAIN_FORM_RING = [170, 120, 255];
const FLASH_COLOR = [215, 195, 255];
const FLASH_STRENGTH = 0.45;
const FLASH_TICKS = 8;
const DEFAULT_BODY_HEIGHT = 30;
const TEXT_ABOVE_BODY = 12;

const rgbOf = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

// Bảng loài của engine thêm loài Adventure trong pb/forms.json: ghép một lần cho cả phiên chơi
let engineInfo = null;
function getEngineInfo(runtime) {
  if (engineInfo?.runtime !== runtime) engineInfo = { runtime, info: { ...runtime.engine.INFO, ...runtime.forms.info } };
  return engineInfo.info;
}

export class PbForms {
  /**
   * @param {object} battle  PbBattle (fighting, enemies, opts, send)
   * @param {object} runtime  loadPbRuntime(): engine, modules, forms (pb/forms.json: info, familyOf, pmdMegas)
   * @param {Record<string, string>} typeColors
   */
  constructor(battle, runtime, typeColors) {
    this.battle = battle;
    this.engine = runtime.engine;
    this.modules = runtime.modules;
    this.typeColors = typeColors;
    this.info = getEngineInfo(runtime);
    this.familyOf = runtime.forms.familyOf;
    this.pmdMegas = runtime.forms.pmdMegas;
    this.world = null;
    this.states = new Map();   // fighter -> trạng thái đổi dạng của nó
    this.rings = new Map();    // Hoopa -> vòng triệu hồi của nó
    this.summons = [];
    this.autoMegaFighters = new Set();
    this.signatures = createSignatures({
      weatherOf: this.modules.weather.weatherOf, driveType: this.modules.drive.driveType, distortionWorld: this.modules.distortionWorld.DISTORTION_WORLD,
      hungerTicks: this.modules.hungerSwitch.HUNGER_TICKS, typeColors, getWorld: () => this.world,
    });
  }

  signatureOf(key) {
    return this.signatures.signatureOf(key, this.info, this.familyOf);
  }

  // ---------- trước khi dựng trận ----------

  /**
   * Quyết định dạng, đá Mega của từng con và trả về các khoá engine cần tải thêm (dạng khác, Mega PMD, lõi Minior, huyền thoại vòng
   * của Hoopa triệu hồi, mồi của Cramorant). Đặt gimmicks lên đội người chơi, arenaForms lên mảng đội như main.js.
   * @param {object[]} teams  đội của engine (pb-teams.js buildEngineTeam): [người chơi, đối thủ]
   * @returns {string[]}
   */
  prepare(teams) {
    const { info, engine } = this;
    this.plans = teams.map((team, side) => team.mons.map((key, index) => this.planMember(team, side, key, index)));
    // bên do người điều khiển (không phải bot): luật Mega và mở dạng của người chơi
    this.humanSides = teams.flatMap((team, side) => (team.bot ? [] : [side]));
    for (const side of this.humanSides) this.keepOnlyOutOfBattleMega(this.plans[side]);
    teams.forEach((team, side) => { team.gimmicks = this.plans[side].flatMap((plan, index) => (plan.gimmick ? [{ kind: 'mega', mon: index, ...plan.gimmick }] : [])); });
    const withShiny = (team, index, keys) => (team.shiny?.[index] ? [...keys, ...keys.map((key) => key + engine.SHINY_MARK)] : keys);
    const formKeys = teams.flatMap((team, side) => team.mons.flatMap((key, index) => {
      const plan = this.plans[side][index];
      return withShiny(team, index, [...(plan.family || []).filter((other) => other !== key), ...(plan.pmdKey ? [plan.pmdKey] : []), ...(plan.minorCore ? [MINIOR_KEY, plan.minorCore] : [])]);
    }));
    teams.arenaForms = formKeys;   // (sân chừa chỗ cho chúng: Primal Kyogre, Mega Rayquaza)
    const allKeys = teams.flatMap((team) => team.mons);
    this.summonKeys = allKeys.some((key) => SUMMON_KEY.test(key))
      ? this.modules.hyperspaceHole.SUMMON_KEYS.filter((key) => info[key] && !allKeys.includes(key)) : [];
    this.preyKeys = allKeys.some((key) => CRAMORANT_KEY.test(key)) ? this.modules.gulpMissile.PREY_KEYS.filter((key) => info[key]) : [];
    return [...formKeys, ...this.summonKeys, ...this.preyKeys];
  }

  // Một con: họ dạng được dùng, đá Mega (người chơi), Mega PMD hay Dragon Ascent, lõi của Minior
  planMember(team, side, key, index) {
    const isPlayer = !team.bot;
    const mon = this.battle.teamMons(side)[index];
    const plan = { family: null, gimmick: null, pmdKey: null, pmdSignature: null, minorCore: null };
    const mega = this.planMega(mon, key, team.moves[index], isPlayer);
    if (mega?.pmdKey) Object.assign(plan, { pmdKey: mega.pmdKey, pmdSignature: mega.signature, autoMega: mega.auto });
    else if (mega) plan.gimmick = mega.gimmick;
    const family = this.familyOf[key];
    if (family && !plan.gimmick) plan.family = isPlayer ? filterUnlockedForms(family, key, mon, this.unlockContext(side)) : family;
    if (plan.family?.length < 2) plan.family = null;
    if (this.signatureOf(key) === this.signatures.signatures.minior) {
      const cores = this.modules.shieldsDown.CORE_KEYS;
      plan.minorCore = cores.includes(key) ? key : pickRandom(cores.filter((core) => this.info[core]));
    }
    return plan;
  }

  // Đá Mega một con mang vào trận theo luật pixelmon: { gimmick } đá của engine, hay { pmdKey, signature } Mega chỉ loài PMD có;
  // auto: tự hoá khi ra sân (Nguyên thuỷ, con đã hoá Mega ngoài trận: vào trận bằng loài gốc). Đối thủ chỉ có hai loại đó.
  // Greninja: cầm Greninjite thì Mega Greninja; không thì Battle Bond khi đủ điều kiện, trước Mega nhờ thân thiết
  planMega(mon, key, moveIds, isPlayer) {
    const alreadyMega = Boolean(mon.megaFrom);   // (đầu trận: chỉ có thể là Mega ngoài trận)
    const primal = mon.primalForm();
    const holdsStone = Boolean(mon.item && PG.ITEMS[mon.item].mega?.[mon.baseSpecies]);
    if (isPlayer && !alreadyMega && !primal && !holdsStone && this.info[key]?.bond && canBattleBond(mon)) return { gimmick: { form: '', act: 'bond' } };
    const formId = alreadyMega ? mon.species : primal || (isPlayer ? mon.battleGimmickForm() : null);
    if (!formId) return isPlayer ? this.planDragonAscent(key, moveIds) : null;
    const isGmax = Boolean(PG.SPECIES[formId].gmax);
    const auto = alreadyMega || Boolean(primal);
    const label = isGmax ? GMAX_LABEL : megaLabelOf(PG.SPECIES[formId].name, PG.SPECIES[mon.baseSpecies].name);
    const found = findEngineGimmick(label, key, this.info, this.pmdMegas);
    if (!found) return null;
    if (found.pmdKey) return { pmdKey: found.pmdKey, signature: this.signatures.megaSignature, auto, primal: false };
    const act = primal ? 'primal' : isGmax ? 'gmax' : 'mega';
    return { gimmick: { form: found.form || undefined, act, auto, primal: Boolean(primal) } };
  }

  // Con đã hoá Mega ngoài trận dùng mất lượt Mega của bên đó từ đầu trận (luật cũ): đá của các con khác thôi dùng (Nguyên thuỷ vẫn)
  keepOnlyOutOfBattleMega(plans) {
    const isOutOfBattleMega = (plan) => (plan.gimmick?.auto && !plan.gimmick.primal) || plan.autoMega;
    if (!plans.some(isOutOfBattleMega)) return;
    for (const plan of plans) {
      if (isOutOfBattleMega(plan)) continue;
      if (plan.gimmick && !plan.gimmick.primal) plan.gimmick = null;
      plan.pmdKey = null;
    }
  }

  // Rayquaza mang Dragon Ascent: tiến hoá Mega không cần đá, như trong game (dạng Mega của nó chỉ loài PMD có)
  planDragonAscent(key, moveIds) {
    const megaKey = findDragonAscentMega(key, this.info);
    const knowsMove = moveIds.some((id) => id.slice(id.indexOf(':') + 1) === 'Dragon Ascent');
    return megaKey && knowsMove ? { pmdKey: megaKey, signature: this.signatures.dragonAscentSignature, auto: false } : null;
  }

  // Bối cảnh mở khoá dạng của người điều khiển bên side: túi đồ, Pokémon đang có (đấu với người: của người đó, gửi kèm đội),
  // đổi khoá engine sang loài pixelmon
  unlockContext(side) {
    this.unlocks ||= [];
    if (this.unlocks[side]) return this.unlocks[side];
    const pixelmonIds = {};
    for (const [id, key] of Object.entries(PG.PIXELMON_BATTLE_KEYS.species)) pixelmonIds[key] ||= id;
    const opts = this.battle.opts, sent = opts.formUnlocks?.[side];
    this.unlocks[side] = {
      speciesData: PG.SPECIES, pixelmonIdOf: (key) => pixelmonIds[key],
      ...(sent ? formUnlockAnswers(sent) : { hasItemInBag: (id) => Boolean(opts.ownsItem?.(id)), ownsSpecies: (id) => Boolean(opts.ownsSpecies?.(id)) }),
    };
    return this.unlocks[side];
  }

  // ---------- sau khi dựng trận ----------

  /**
   * Dựng trạng thái đổi dạng của từng con, vòng của Hoopa, thế giới của Giratina và Ice Face. Gọi trước khi cài các cơ chế khác
   * (thời tiết bọc b.hit sau Ice Face: chiêu hỏng vì thời tiết không chạm tới khối băng).
   * @param {object} b trận của engine
   * @param {object[]} teams đội đã đưa vào createBattle
   * @param {string} arena
   * @param {boolean} [worldAllowed] thế giới của Giratina được mở: không trên sân luật (sân luật giữ nền của nó, như main.js)
   */
  attach(b, teams, arena, worldAllowed = true) {
    const { engine, info, modules } = this;
    this.b = b;
    this.teams = teams;
    const { installDistortionWorld, DISTORTION_WORLD_ARENA } = modules.distortionWorld;
    this.world = installDistortionWorld(b, { native: arena === DISTORTION_WORLD_ARENA, allowed: worldAllowed });
    const plainSpec = (key) => b.speciesTable[engine.rankedKey(key, engine.legalMoves(key, []), info[key]?.adv ? ['ownmoves'] : [])];
    const isLoaded = (spec) => Boolean(spec?.dex && b.assets.species[spec.dex]);
    this.summons = this.summonKeys.map((key) => ({ key, spec: plainSpec(key) })).filter((summon) => isLoaded(summon.spec));
    this.preySpecs = Object.fromEntries(this.preyKeys.map((key) => [key, plainSpec(key)]).filter(([, spec]) => isLoaded(spec)));
    teams.forEach((team, side) => this.attachTeam(team, side, isLoaded));
    for (const [fighter, state] of this.states) for (const spec of state.specs) fighter.rkShinyDex?.add(spec.dex);
    for (const [fighter, state] of this.states) {   // (Origin chỉ trong thế giới của nó)
      if (state.signature?.act === 'shiftWorld' && state.index !== this.signatures.worldIndex()) this.quietForm(fighter, state, this.signatures.worldIndex());
    }
    this.installIceFace();
  }

  attachTeam(team, side, isLoaded) {
    const { b, engine, info, modules } = this;
    const fighters = b.teams[side]?.mons || [];
    const isBot = Boolean(team.bot);
    const botLevel = team.level || DEFAULT_BOT_LEVEL;
    const newState = (fields) => ({ changedAt: NEVER, wantedIndex: null, isBot, botLevel, nextLookTick: 0, ...fields });
    team.mons.forEach((key, index) => {
      const fighter = fighters[index], plan = this.plans[side][index];
      if (!fighter) return;
      // Ogerpon mang mặt nạ chọn trước trận suốt trận, Ivy Cudgel theo hệ mặt nạ
      if (OGERPON_KEY.test(key)) { fighter.spec = modules.formMoves.withFormTypedMoves(fighter.spec); fighter.moves = fighter.spec.moves; }
      const family = plan.family || (this.signatureOf(key)?.solo ? [key] : null);
      if (family) this.attachFamily(fighter, team, index, key, family, isLoaded, newState);
      if (plan.pmdKey) this.attachPmdMega(fighter, team, index, key, plan, isLoaded, newState);
      // (đối thủ: engine bot tự hoá đá của nó theo nhịp của mức bot)
      if ((!isBot && plan.gimmick?.auto) || (plan.pmdKey && plan.autoMega)) this.autoMegaFighters.add(fighter);
      if (SUMMON_KEY.test(key) && this.summons.length) {
        this.rings.set(fighter, { readyAt: 0, wanted: false, isBot, botLevel, use: null, plan: null, lastKey: null, outSince: null, banishAt: 0 });
      }
      this.grantAbilities(fighter.spec, key);
      if (!isBot && fighter.spec.school39 && !canSchool(this.battle.teamMons(side)[index])) this.scatterSchool(fighter);
    });
    this.finishTerapagos(team, side, fighters);
    this.finishMinior(team, side, fighters, isLoaded);
  }

  /** Ability engine cần mà dữ liệu loài bỏ sót, gán trước khi đánh: gọi thời tiết khi ra sân, cơ chế đặc trưng (cả con tiến hoá giữa trận). */
  grantAbilities(spec, key) {
    this.modules.weather.grantWeatherAbility(spec, this.info[key], this.b.speciesTable);
    this.grantSignatureAbility(spec, this.info[key]?.ability);
  }

  // Mỗi dạng một spec dựng như engine dựng đội (rankedKey), với chiêu của con đó đổi theo dạng (form-moves.js) và cấp của nó
  attachFamily(fighter, team, index, key, family, isLoaded, newState) {
    const { b, engine, info, modules } = this;
    const withTypedMoves = (spec) => modules.originMoves.withOriginMoves(TYPE_FORM_KEY.test(key) ? modules.formMoves.withFormTypedMoves(spec) : spec);
    const specs = family.map((formKey) => withTypedMoves(formKey === key ? fighter.spec : {
      ...b.speciesTable[engine.rankedKey(formKey, modules.formMoves.formMoves(team.moves[index], info[key], info[formKey]), team.monBoons[index])],
      mega: undefined, megaAlt: undefined, gmaxForm: undefined, bond: undefined,
    }));
    const index0 = family.indexOf(key);
    if (specs[index0] !== fighter.spec) { fighter.spec = specs[index0]; fighter.moves = fighter.spec.moves; }   // (ra sân đã cầm Plate)
    if (!specs.every(isLoaded)) return;
    const labels = family.length > 1 ? family.map((formKey) => formLabel(formKey, info)) : [info[key].name];
    this.states.set(fighter, newState({ specs, labels, index: index0, homeIndex: index0, signature: this.signatureOf(key) }));
  }

  // Mega chỉ loài PMD có (Mega Mewtwo Y), hay Mega Rayquaza nhờ Dragon Ascent: [chính nó, dạng Mega], một lần mỗi trận
  attachPmdMega(fighter, team, index, key, plan, isLoaded, newState) {
    const { b, engine, info } = this;
    const spec = { ...b.speciesTable[engine.rankedKey(plan.pmdKey, team.moves[index], team.monBoons[index])], mega: undefined, megaAlt: undefined, gmaxForm: undefined, bond: undefined };
    if (!isLoaded(spec)) return;
    const label = info[plan.pmdKey].name.match(/\((Mega[^)]*)\)/)?.[1] || PMD_MEGA_LABEL;
    this.states.set(fighter, newState({ specs: [fighter.spec, spec], labels: [info[key].name, label], index: 0, homeIndex: 0, signature: plan.pmdSignature, isMega: true }));
  }

  // Terapagos: Stellar là dạng thứ ba (người chơi cần Tera Orb)
  finishTerapagos(team, side, fighters) {
    const stellarAllowed = team.bot || canUseStellar(this.unlockContext(side));
    team.mons.forEach((key, index) => {
      const state = fighters[index] && this.states.get(fighters[index]);
      if (state?.signature !== this.signatures.signatures.terapagos || !state.specs[1] || !stellarAllowed) return;
      state.specs.push(this.modules.tera.stellarSpec(state.specs[1]));
      state.labels.push(STELLAR_LABEL);
    });
  }

  // Minior: ra sân là thiên thạch, lõi màu là dạng kia
  finishMinior(team, side, fighters, isLoaded) {
    const { b, engine, modules } = this;
    team.mons.forEach((key, index) => {
      const fighter = fighters[index], state = fighter && this.states.get(fighter), core = this.plans[side][index].minorCore;
      if (state?.signature !== this.signatures.signatures.minior || !core) return;
      const specOf = (formKey) => b.speciesTable[engine.rankedKey(formKey, team.moves[index], team.monBoons[index])];
      const meteor = specOf(MINIOR_KEY), coreSpec = specOf(core);
      if (!isLoaded(meteor) || !isLoaded(coreSpec)) { this.states.delete(fighter); return; }
      Object.assign(state, { specs: [modules.shieldsDown.meteorSpec(meteor), coreSpec], labels: [...CORE_LABELS], index: 0, homeIndex: 0 });
      this.quietForm(fighter, state, 0);
    });
  }

  // Wishiwashi chưa tới cấp thành đàn: đánh cả trận trong hình một con cá nhỏ (dạng mà engine đổi sang khi đàn cá tan)
  scatterSchool(fighter) {
    const solo = this.b.speciesTable[fighter.spec.soloKey39];
    if (!solo || !this.b.assets.species[solo.dex]) return;
    const lastUsed = { ...fighter.lastUsed };
    fighter.megaEvolve(solo);
    fighter.mega = false;
    fighter.lastUsed = lastUsed;
  }

  // Ability của cơ chế engine chạy mà dữ liệu engine bỏ sót cho loài đó
  grantSignatureAbility(spec, ability) {
    const runs = ENGINE_ABILITY_ALIASES[ability] || ability;
    if (spec && (!spec.rkAbility || spec.rkAbility === ability) && ENGINE_SIGNATURE_ABILITIES.has(runs)) {
      Object.assign(spec, { rkAbility: runs, abilityName: ability.toUpperCase() });
    }
  }

  // Ice Face: khối băng trên đầu Eiscue đỡ trọn đòn vật lý đầu tiên (mọi nhát của đòn đó) rồi vỡ
  installIceFace() {
    const b = this.b, hit = b.hit, eiscue = this.signatures.signatures.eiscue;
    b.hit = (attacker, struck, move, amount) => {
      const state = this.states.get(struck);
      if (state?.signature === eiscue && attacker?.action && attacker.action === state.iceBrokenBy) return;
      const isShielded = state?.signature === eiscue && !state.index && !state.iceBroken && move?.cat === 'phys' && !struck.fainted && !struck.hidden && attacker?.side !== struck.side;
      if (!isShielded) return hit.call(b, attacker, struck, move, amount);
      state.iceBroken = true;
      state.iceBrokenBy = attacker?.action;
      this.burstIce(struck);
    };
  }

  burstIce(fighter) {
    const b = this.b, y = fighter.y - (fighter.bodyH || DEFAULT_BODY_HEIGHT) * 0.8;
    b.sfx?.('freeze', 0.6, fighter.x, 1.1);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      b.fx?.add({ x: fighter.x, y, vx: Math.cos(angle) * 2.6, vy: Math.sin(angle) * 1.6 - 1, drag: 0.05, life: 26, size: 6, size1: 1.5,
        stops: [[0, [255, 255, 255], 1], [1, [150, 215, 255], 0]], shape: 'shard', add: false });
    }
  }

  // ---------- mỗi nhịp ----------

  tick() {
    const b = this.b;
    if (!b || b.done) return;
    this.useAutoMegas();
    for (const side of this.humanSides) this.dropOtherGimmicks(side);
    if (this.states.size) this.tickForms();
    if (this.rings.size) this.tickRings();
  }

  // Nguyên thuỷ, con đã hoá Mega ngoài trận: hoá ngay khi ra sân (engine làm khi con đó đánh được)
  useAutoMegas() {
    const b = this.b;
    for (const fighter of this.autoMegaFighters) {
      const side = b.rk.sides[fighter.side], state = this.states.get(fighter);
      if (fighter.fainted || b.fighters[fighter.side] !== fighter || fighter.hidden || b.frame < b.fightStart) continue;
      if (state?.isMega) { if (!state.isSpent && state.wantedIndex == null) state.wantedIndex = 1; continue; }
      if (side.gimmick && !side.megaDone) side.wantMega = true;
    }
  }

  // Mỗi bên một lần Mega / Gigantamax mỗi trận (luật cũ của pixelmon): một con đã dùng thì đá của các con khác thôi dùng được.
  // (engine không ghi lên đá đã dùng: con đã hoá có mega, đang hoá có megaing)
  dropOtherGimmicks(sideIndex) {
    const side = this.b.rk.sides[sideIndex], fighters = this.b.teams[sideIndex].mons;
    const isUsedEntry = (entry) => !entry.primal && (fighters[entry.mon]?.mega || fighters[entry.mon]?.megaing);
    const megaStates = [...this.states].filter(([fighter, state]) => state.isMega && fighter.side === sideIndex);
    if (!side.gimmicks?.some(isUsedEntry) && !megaStates.some(([, state]) => state.isSpent)) return;
    // (đá đã dùng ở lại: nút hiện "Đã tiến hóa Mega ✓" khi con đó ở sân)
    for (let i = (side.gimmicks?.length || 0) - 1; i >= 0; i--) if (!side.gimmicks[i].primal && !isUsedEntry(side.gimmicks[i])) side.gimmicks.splice(i, 1);
    for (const [fighter, state] of megaStates) if (!state.isSpent) this.states.delete(fighter);
  }

  // Bot chọn dạng, rồi lần đổi được yêu cầu xảy ra khi con đó đổi được (đang ở sân, không đang tung chiêu hay hoá Mega, hết chờ)
  tickForms() {
    const { b } = this;
    for (const [fighter, state] of this.states) {
      const signature = state.signature;
      if (fighter.fainted || !b.fighters.includes(fighter)) { this.whileAway(fighter, state); continue; }
      state.hasBeenOut = true;
      if (signature?.act === 'shiftWorld') this.keepWorldForm(fighter, state);
      if (signature?.onEntry && !state.hasEntered && !fighter.hidden && b.frame >= b.fightStart) {
        state.hasEntered = true;
        state.changedAt = NEVER;
        const to = signature.onEntry(b, fighter, state);
        if (to >= 0 && to !== state.index) state.wantedIndex = to;
      }
      if (state.pending && (fighter.action !== state.pending.action || b.tick >= state.pending.dueTick)) {   // (bị cắt ngang thì đổi luôn)
        this.finishSignature(fighter, state, state.pending.to);
        state.pending = null;
      }
      const isIdle = !state.pending && !fighter.hidden && !fighter.action && !fighter.megaing && !b.cinematic;
      if (signature?.lastsTicks && state.index !== state.homeIndex && b.tick - state.changedAt >= signature.lastsTicks && isIdle) this.changeForm(fighter, state, state.homeIndex);
      if (signature?.auto) {
        if (!state.isSpent && state.wantedIndex == null) {
          const to = signature.pick(b, fighter, state);
          if (to >= 0 && to !== state.index) state.wantedIndex = to;
        }
      } else if (state.isBot && b.tick >= state.nextLookTick) {
        if (signature) this.botSignature(fighter, state);
        else this.botForm(fighter, state);
      }
      const cooldown = signature ? signature.cooldownTicks || 0 : FORM_COOLDOWN_TICKS;
      const isBlocked = state.wantedIndex == null || state.isSpent || fighter.hidden || fighter.action || fighter.megaing || b.cinematic || b.frame < b.fightStart;
      if (isBlocked || b.tick - state.changedAt < cooldown) continue;
      if (signature && !signature.quick) this.useSignature(fighter, state);
      else this.changeForm(fighter, state, state.wantedIndex);
    }
  }

  // Con đang trong bóng (sau khi đã ra sân: Zero to Hero); con chép dạng trở lại chính nó; Giratina rời sân thì thế giới đóng
  whileAway(fighter, state) {
    state.wantedIndex = null;
    state.pending = null;
    state.wasAway = Boolean(state.hasBeenOut);
    state.hasEntered = false;
    if (state.signature?.copy && state.index && !fighter.fainted) {
      this.asSelf(fighter, state, () => fighter.megaEvolve(state.specs[0]));
      state.index = 0;
    }
    if (state.signature?.act !== 'shiftWorld') return;
    if (this.world.opener() === fighter) this.world.closeNow();
    const worldIndex = this.signatures.worldIndex();
    if (!fighter.fainted && state.index !== worldIndex) this.quietForm(fighter, state, worldIndex);
  }

  // Giratina mang Origin trong thế giới của nó; bị đánh đủ đau trong đó thì đối thủ phá ra ngay, hết giờ thì nó đưa mọi người về
  keepWorldForm(fighter, state) {
    const { b, world } = this, worldIndex = this.signatures.worldIndex();
    if (state.index !== worldIndex && !state.pending && !fighter.hidden && !fighter.action && !fighter.megaing) this.changeForm(fighter, state, worldIndex);
    if (world.opener() !== fighter || !world.canShift() || state.pending || fighter.hidden || fighter.megaing || b.cinematic) return;
    const isBroken = world.brokenOut();
    if (!isBroken && !(world.timeLeft() <= 0 && !fighter.action)) return;
    state.wantedIndex = null;
    if (isBroken) b.abort(fighter);
    this.shiftWorld(fighter, isBroken);
  }

  // Dùng cơ chế đặc trưng: dạng nó chọn lúc này, sau SIGNATURE_GATHER_TICKS nhịp ánh sáng tụ lại, như một hành động của con đó
  useSignature(fighter, state) {
    const b = this.b, signature = state.signature, to = signature.pick(b, fighter, state), height = fighter.bodyH || DEFAULT_BODY_HEIGHT;
    state.wantedIndex = null;
    if (to < 0 || to === state.index) return;
    if (signature.once || to === signature.finalIndex) state.isSpent = true;
    const colors = signature.colors.map(rgbOf);
    const scene = (function* gatherLights() {
      for (let i = 0; i < SIGNATURE_SCENE_TICKS; i++) {
        for (let j = 0; i < SIGNATURE_GATHER_TICKS && j < 2; j++) {   // (ánh sáng, Arceus: Plate mỗi hệ, xoáy vào thân, mỗi tia một đốm sáng)
          const n = i * 2 + j, angle = n * 2.4, radius = height * 0.9 + 18, color = colors[n % colors.length];
          const x = fighter.x + Math.cos(angle) * radius, y = fighter.y - height * 0.55 + Math.sin(angle) * radius * 0.5;
          const vx = (-Math.cos(angle) * radius - Math.sin(angle) * radius * 0.6) / 12, vy = ((-Math.sin(angle) * radius + Math.cos(angle) * radius * 0.6) * 0.5) / 12;
          b.fx?.add({ x, y, vx, vy, life: 12, size: 7, size1: 3, stops: [[0, color, 1], [0.8, color, 1], [1, color, 0]], shape: 'shard', add: false });
          b.fx?.add({ x, y, vx, vy, life: 10, size: 3, size1: 1, stops: [[0, [255, 255, 255], 1], [1, color, 0]], shape: 'px', glow: 2, add: true });
        }
        yield;
      }
    })();
    fighter.action = scene;
    fighter.actionSerial = (fighter.actionSerial || 0) + 1;
    fighter.play?.('Idle', { loop: true });
    state.pending = { action: scene, to, dueTick: b.tick + SIGNATURE_GATHER_TICKS };
    state.changedAt = b.tick;
    b.text?.(fighter.x, fighter.y - height - TEXT_ABOVE_BODY, `${signature.name}!`, { kind: 'status', color: SIGNATURE_TEXT_COLOR, life: STATUS_TEXT_LIFE });
    // (không phải lần đổi tự lặp lại: Forecast, Zen Mode...)
    if (!signature.auto || signature.once) this.modules.cutIns.showCutIn(b, fighter, `${signature.name.toUpperCase()}!`, state.specs[to]);
    b.sfx?.('og11ma_glint', 0.5, fighter.x, 0.8);
  }

  finishSignature(fighter, state, to) {
    const act = state.signature?.act;
    if (act === 'sketch') this.sketch(fighter, state);
    else if (act === 'shiftWorld') this.shiftWorld(fighter, false);
    else this.changeForm(fighter, state, to);
  }

  // Giratina kéo mọi người vào thế giới của nó (hay đưa ra); lúc hai thế giới đổi chỗ, mọi Giratina trên sân mang dạng của thế giới
  shiftWorld(fighter, isBroken) {
    const { b, world } = this;
    if (!world.canShift()) return;   // (một Giratina khác vừa kéo)
    world.shift(fighter, () => {
      const worldIndex = this.signatures.worldIndex();
      for (const [other, state] of this.states) {
        const isFree = other === fighter || !other.action;
        if (state.signature?.act === 'shiftWorld' && state.index !== worldIndex && b.fighters.includes(other) && !other.fainted && !other.hidden && isFree) this.changeForm(other, state, worldIndex);
      }
    }, isBroken);
  }

  // Sketch: chiêu vẽ lại thành chiêu của nó tới hết trận, vào ô trống hay thay chiêu yếu nhất
  sketch(fighter, state) {
    const b = this.b, move = state.sketchMove, moves = [...fighter.moves];
    if (!move || moves.some((own) => own.name === move.name)) return;
    const slot = moves.length < 4 ? moves.length : moves.reduce((weakest, own, i) => ((own.power || 0) < (moves[weakest].power || 0) ? i : weakest), 0);
    moves[slot] = move.pbPlain || move;   // (tầm của nó không kéo theo cỡ của chủ cũ, bản vá 38)
    fighter.moves = moves;
    state.sketchMove = null;
    state.wantedIndex = null;
    const height = fighter.bodyH || DEFAULT_BODY_HEIGHT, colors = state.signature.colors.map(rgbOf);
    b.text?.(fighter.x, fighter.y - height - TEXT_ABOVE_BODY, `SKETCH! ${fighter.name} LEARNED ${move.name.toUpperCase()}!`, { kind: 'status', color: SIGNATURE_TEXT_COLOR, life: SKETCH_TEXT_LIFE });
    for (let i = 0; i < 18; i++) {   // (sơn văng ra từ đuôi)
      const angle = (i / 18) * Math.PI * 2, color = colors[i % colors.length];
      b.fx?.add({ x: fighter.x, y: fighter.y - height * 0.5, vx: Math.cos(angle) * 2.4, vy: Math.sin(angle) * 1.4 - 0.6, grav: 0.08, drag: 0.04, life: 30, size: 4, size1: 2,
        stops: [[0, color, 1], [1, color, 0]], shape: 'px', add: false });
    }
    b.sfx?.('og11ma_glint', 0.5, fighter.x, 1.4);
  }

  // Đổi dạng không hiệu ứng (con trong bóng, hay trước trận), giữ trạng thái Mega của nó
  quietForm(fighter, state, to) {
    const mega = fighter.mega;
    fighter.megaEvolve(state.specs[to]);
    fighter.mega = mega;
    state.index = to;
  }

  // Transform (Ditto): lấy dạng của con khác (hình, hệ, chỉ số, ability, chiêu) nhưng giữ máu và tên của mình
  asSelf(fighter, state, change) {
    const hp = fighter.hp, maxHp = fighter.maxHp, hpStat = fighter.st.hp;
    state.ownName ||= fighter.name;
    change();
    Object.assign(fighter, { hp, maxHp, hpShown: hp, hpChip: hp, name: state.ownName });
    fighter.st.hp = hpStat;
  }

  // Đổi dạng: engine đổi spec (hình, chỉ số, hệ, cỡ, máu theo tỉ lệ), giữ nhịp chờ chiêu và trạng thái Mega
  changeForm(fighter, state, to) {
    const b = this.b, signature = state.signature, lastUsed = fighter.lastUsed, mega = fighter.mega, oldTypes = fighter.types;
    const swapSpec = () => { fighter.megaEvolve(state.specs[to]); fighter.lastUsed = lastUsed; fighter.mega = mega; };
    if (signature?.copy) this.asSelf(fighter, state, swapSpec);
    else swapSpec();
    state.index = to;
    state.changedAt = b.tick;
    state.wantedIndex = null;
    if (!signature?.quick) b.flash?.(FLASH_COLOR, FLASH_STRENGTH, FLASH_TICKS);
    const gainedType = fighter.types.find((type) => !oldTypes.includes(type)) || fighter.types[0];
    const ring = signature ? rgbOf(this.typeColors[gainedType] || '#ffffff') : PLAIN_FORM_RING;   // (cơ chế: màu hệ mới có)
    const height = fighter.bodyH || DEFAULT_BODY_HEIGHT;
    b.fx?.add({ x: fighter.x, y: fighter.y, life: 24, size: 6, size1: 60, stops: [[0, [255, 255, 255], 0.9], [1, ring, 0]], shape: 'ring', width: 3 });
    if (signature) {
      for (let i = 0; i < 14; i++) {   // (mảnh màu mới bung ra)
        const angle = (i / 14) * Math.PI * 2, speed = 2.2 + (i % 3) * 0.7;
        b.fx?.add({ x: fighter.x, y: fighter.y - height * 0.55, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.6, drag: 0.06, life: 22, size: 6, size1: 1.5,
          stops: [[0, [255, 255, 255], 1], [0.3, ring, 1], [1, ring, 0]], shape: 'shard', add: false });
      }
    }
    const text = signature?.copy ? `${fighter.name} TRANSFORMED INTO ${state.specs[to].name}!` : signature?.quick ? `${state.labels[to].toUpperCase()}!` : `${fighter.name}!`;
    b.text?.(fighter.x, fighter.y - height - TEXT_ABOVE_BODY, text, { kind: 'status', color: FORM_TEXT_COLOR, life: FORM_TEXT_LIFE });
    b.sfx?.('mega_xy_chime', 0.5, fighter.x, 1.3);
  }

  // Bot: nhìn mỗi 1 giây ở mức 1 tới 0,2 giây ở mức 5, dùng khi đổi được dạng (cơ chế một lần mỗi trận: sau khi trận đã vào guồng)
  botSignature(fighter, state) {
    const b = this.b, signature = state.signature;
    state.nextLookTick = b.tick + SIGNATURE_LOOK_STEP_TICKS * (SIGNATURE_LOOK_LEVELS - state.botLevel);
    if ((signature.once || signature.finalIndex != null) && b.frame < b.fightStart + ONCE_WAIT_STEP_TICKS * (ONCE_WAIT_LEVELS - state.botLevel)) return;
    const to = (signature.botPick || signature.pick)(b, fighter, state);
    if (to >= 0 && to !== state.index) state.wantedIndex = to;
  }

  // Bot đổi dạng thường: dạng đấu tốt nhất với đối thủ, có chút may rủi, khi hơn hẳn dạng đang mang; nhìn mỗi 7 giây (mức 1) tới 3 giây (mức 5)
  botForm(fighter, state) {
    const b = this.b;
    state.nextLookTick = b.tick + FORM_LOOK_STEP_TICKS * (FORM_LOOK_LEVELS - state.botLevel);
    const foe = this.signatures.foeOf(b, fighter);
    if (!foe || fighter.hidden) return;
    const scores = this.signatures.formScores(b, state, foe).map((score) => score * (1 - BOT_LUCK / 2 + BOT_LUCK * Math.random()));
    const best = scores.indexOf(Math.max(...scores));
    if (best !== state.index && scores[best] > scores[state.index] * BOT_SWITCH_MARGIN) state.wantedIndex = best;
  }

  // Vòng triệu hồi của Hoopa: việc vòng sẽ làm (ringPlan), và lần dùng được yêu cầu (người chơi bấm, hay bot) bắt đầu khi Hoopa
  // làm được và vòng đã nghỉ đủ. Huyền thoại được triệu hồi: ngẫu nhiên, không phải con đang ở sân hay con vừa gọi lần trước
  tickRings() {
    const b = this.b, { ringPlan, startRingUse, RING_REST_TICKS, BANISH_REST_TICKS } = this.modules.hyperspaceHole;
    for (const [fighter, rings] of this.rings) {
      if (rings.use?.done) { rings.readyAt = b.tick + RING_REST_TICKS[rings.use.kind]; rings.use = null; }
      if (fighter.fainted || !b.fighters.includes(fighter)) { rings.wanted = false; rings.plan = null; rings.outSince = null; continue; }
      if (b.frame < b.fightStart) continue;
      rings.outSince ??= b.tick;
      const onField = new Set(b.fighters.map((other) => other?.spec?.dex));
      const pool = this.summons.filter((summon) => !onField.has(summon.spec.dex) && summon.key !== rings.lastKey);
      rings.plan = rings.use ? null : ringPlan(b, fighter, rings, this.signatures.foeOf(b, fighter), pool.length > 0);
      if (rings.isBot) rings.wanted = Boolean(rings.plan) && b.tick >= rings.readyAt + (rings.plan.use === 'summon' ? SUMMON_WAIT_STEP_TICKS * (BOT_LEVEL_COUNT - rings.botLevel) : 0);
      if (!rings.wanted || !rings.plan || fighter.hidden || fighter.action || fighter.megaing || b.cinematic || b.tick < rings.readyAt) continue;
      const summon = rings.plan.use === 'summon' && pickRandom(pool);
      if (summon) rings.lastKey = summon.key;
      if (rings.plan.use === 'banish') rings.banishAt = b.tick + BANISH_REST_TICKS;
      rings.wanted = false;
      rings.use = startRingUse(b, fighter, rings.plan, { spec: summon?.spec, typeColor: (type) => this.typeColors[type] || '#ffffff' });
    }
  }

  /** Vòng của Hoopa đang làm việc (sân không xoay lúc đó). */
  isBusy() {
    return [...this.rings.values()].some((rings) => rings.use);
  }

  // ---------- nút của người chơi (bên side: đấu với người thì lệnh của cả hai máy tới đây, pb-battle.js takeInputs) ----------

  // Con của bên side đang ở sân, đổi dạng được và không cầm đá Mega: { fighter, state }
  formHere(side) {
    const b = this.b, fighter = b?.fighters[side], state = fighter && this.states.get(fighter);
    return state && !b.rk.sides[side]?.gimmick && !fighter.fainted ? { fighter, state } : null;
  }

  ringsHere(side) {
    const fighter = this.b?.fighters[side], rings = fighter && this.rings.get(fighter);
    return rings && !fighter.fainted ? rings : null;
  }

  /** Nút Mega / Đổi dạng: xin đổi dạng (bấm lần nữa lúc đang chờ là huỷ); false khi không có dạng để đổi (thì là Mega của engine). */
  pressFormButton(side) {
    const here = this.formHere(side);
    if (!here) return false;
    const { state } = here;
    state.wantedIndex = state.wantedIndex != null ? null : state.signature ? 0 : (state.index + 1) % state.specs.length;
    return true;
  }

  pressRingButton(side) {
    const rings = this.ringsHere(side);
    if (rings) rings.wanted = !rings.wanted;
  }

  /**
   * Vẽ nút Mega / Đổi dạng và nút vòng triệu hồi theo con đang ở sân (như drawControls của trang đó).
   * @param {HTMLButtonElement} formButton
   * @param {HTMLButtonElement} ringButton
   */
  paintButtons(formButton, ringButton) {
    const b = this.b, own = this.battle.side, side = b.rk.sides[own];
    formButton.hidden = !side?.gimmick;
    formButton.title = '';
    if (side?.gimmick) this.paintGimmickButton(formButton, side, own);
    const here = this.formHere(own);
    if (here) this.paintFormButton(formButton, here);
    const rings = this.ringsHere(own);
    ringButton.hidden = !rings;
    if (rings) this.paintRingButton(ringButton, rings);
  }

  paintGimmickButton(button, side, sideIndex) {
    const b = this.b, entry = side.gimmick, fighter = b.teams[sideIndex].mons[entry.mon], name = this.battle.teamMons(sideIndex)[entry.mon].name;
    const action = entry.act === 'mega' || !entry.act ? PG.t('Mega Evolve') : GIMMICK_ACTIONS[entry.act];
    const state = side.megaDone ? 'done' : fighter.fainted ? 'gone' : 'ready';
    const doneAction = entry.act === 'mega' || !entry.act ? PG.t('Mega Evolved') : GIMMICK_ACTIONS[entry.act];
    setText(button, state === 'done' ? `${doneAction} ✓` : state === 'gone' ? PG.t('{action}: {name} fainted', { action, name }) : `${action} ${name}`);
    button.disabled = state !== 'ready' || b.done;
    button.classList.toggle('done', state !== 'ready');
    button.classList.toggle('waiting', state === 'ready' && fighter !== b.fighters[sideIndex]);
    button.classList.toggle('want', state === 'ready' && Boolean(side.wantMega));
  }

  // Cơ chế đặc trưng: dạng nó sẽ lấy lúc này (không có gì để đổi thì không bấm được; cơ chế tự động chỉ hiện); đổi dạng thường: dạng kế
  paintFormButton(button, { fighter, state }) {
    const b = this.b, signature = state.signature, isWanted = state.wantedIndex != null;
    button.hidden = false;
    if (signature) {
      const to = signature.pick(b, fighter, state), isNone = to < 0 || to === state.index;
      const ticksLeft = signature.lastsTicks && state.index !== state.homeIndex ? signature.lastsTicks - b.tick + state.changedAt
        : signature.act === 'shiftWorld' && this.world.opener() === fighter ? this.world.timeLeft() : null;
      const secondsLeft = ticksLeft != null ? ` · ${Math.max(0, Math.ceil(ticksLeft / TICKS_PER_SECOND))}s` : '';   // (DNA Splicers, Distortion World)
      setText(button, state.isSpent ? `${signature.name} ✓` : signature.auto ? `${signature.name} · ${signature.when}`
        : isNone ? (signature.act ? signature.name : `${signature.name}: ${state.labels[state.index]}${secondsLeft}`) : `${signature.name} ▸ ${state.labels[to]}${secondsLeft}`);
      button.title = PG.t('Signature mechanic: {name}', { name: signature.name });
      button.disabled = b.done || state.isSpent || signature.auto || (isNone && !isWanted);
    } else {
      setText(button, PG.t('Change form ▸ {form}', { form: state.labels[isWanted ? state.wantedIndex : (state.index + 1) % state.labels.length] }));
      button.disabled = b.done;
    }
    const cooldown = signature ? signature.cooldownTicks || 0 : FORM_COOLDOWN_TICKS;
    button.classList.toggle('done', Boolean(state.isSpent));
    button.classList.toggle('want', isWanted);
    button.classList.toggle('waiting', !isWanted && b.tick - state.changedAt < cooldown);
  }

  paintRingButton(button, rings) {
    const name = PG.t('Summoning rings');
    const useLabels = { summon: PG.t('Summon'), redirect: PG.t('Redirect the attack'), rescue: PG.t('Rescue an ally'), banish: PG.t('Banish') };
    setText(button, rings.use ? `${name} · ${useLabels[rings.use.kind]}` : rings.plan ? `${name} ▸ ${useLabels[rings.plan.use]}` : name);
    button.title = PG.t('Signature mechanic: {name}', { name });
    button.disabled = this.b.done || Boolean(rings.use);
    button.classList.toggle('want', rings.wanted);
    button.classList.toggle('waiting', !rings.wanted && !rings.use && this.b.tick < rings.readyAt);
  }
}

// chỉ ghi chữ khi đổi (nút vẽ lại mỗi khung hình)
function setText(button, text) {
  if (button.textContent !== text) button.textContent = text;
}
