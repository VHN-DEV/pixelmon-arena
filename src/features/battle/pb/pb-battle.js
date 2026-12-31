// Trận đấu bằng engine của pixelmon-battle (public/pb/, chép sang bởi tools/sync-pixelmon-battle.mjs), thay cho PG.Battle.
// Bề mặt giống PG.Battle để bootstrap.js, catch-ui.js và endBattle dùng như cũ: update(dt), draw(ctx), opts, kind, party, enemies,
// player.mon, enemy.mon, state, catchChance / resolveCatch, rng, catchBerry, fx.theme; hết trận gọi opts.onEnd(kết quả, trận).
// Engine chạy 60 nhịp mỗi giây như trang đấu bot của pixelmon-battle (src/offline/js/main.js); màn trận ở pb-screen.js, Mega và
// đổi dạng trong trận ở pb-forms.js, món cầm ở pb-held-items.js, lên cấp và tiến hoá giữa trận ở pb-growth.js, hiệu ứng chiêu to dần
// theo cấp ở pb-effect-size.js, chữ tiếng Việt trên sân ở pb-text.js, sân có luật nền theo nơi đánh ở pb-floors.js.
import { calculateCatchChance } from '../catch-rules.js';
import { shareBattleXp } from '../xp-rules.js';
import { buildEngineTeam, speciesMissingFromEngine, resultForWinner, stagesForEngine, STATUS_FROM_ENGINE, STATUS_TO_ENGINE } from './pb-teams.js';
import { loadPbRuntime } from './pb-runtime.js';
import { PbScreen, TYPE_COLORS, layoutTeams } from './pb-screen.js';
import { PbForms } from './pb-forms.js';
import { PbHeldItems } from './pb-held-items.js';
import { PbGrowth } from './pb-growth.js';
import { attachEffectSize } from './pb-effect-size.js';
import { attachEngineText, loadVietnameseFonts } from './pb-text.js';
import { pickFloor } from './pb-floors.js';
import { QUALITIES } from './pb-resolution.js';
import { addShinySheets } from './pb-shiny.js';
import { loadPbSound, attachBattleSound } from './pb-sound.js';

(function () {
  const TICKS_PER_SECOND = 60;
  // khung hình trễ (máy giật, tab bị ẩn) chỉ chạy bù tối đa chừng này giây, như trang của pixelmon-battle
  const MAX_CATCH_UP_SECONDS = 0.25;
  // hết trận: cảnh gục ngã chạy thêm chừng này nhịp rồi mới báo kết quả; sau đó vẫn chạy tiếp tới MAX_AFTER_TICKS (như trang đó)
  const RESULT_DELAY_TICKS = 150;
  const MAX_AFTER_TICKS = 600;
  const BALL_COOLDOWN_SECONDS = 4;   // thoát khỏi bóng thì chờ chừng này mới ném lại, như trận cũ
  const PLAYER_SIDE = 0;
  const FOE_SIDE = 1;
  const FALLBACK_TRAINER = { player: 'red', foe: 'blue' };
  const XP_TEXT_COLOR = '#7cc4ff';
  const LEVEL_TEXT_COLOR = '#ffcb05';
  const FLOAT_TEXT_LIFE = 80;
  // chữ nổi trên đầu Pokémon: cao hơn đỉnh thân chừng này điểm ảnh của sân
  const FLOAT_TEXT_RISE = 30;

  // Bật sẵn (xong GĐ 1+2); người chơi đã chọn Tắt trong Tuỳ chọn thì giữ trận cũ. PvP và loài engine chưa có vẫn đánh bằng trận cũ.
  let engineChosen = true;
  try { engineChosen = localStorage.getItem('pg-pb-battle') !== 'off'; } catch (e) { /* storage blocked: default on */ }

  // Máu và tình trạng của một con trong engine chép về Pokémon của pixelmon (máu theo tỉ lệ: engine tính máu theo cấp riêng)
  function copyHealth(fighter, mon) {
    if (!fighter || !mon) return;
    const isDown = fighter.fainted || fighter.hp <= 0;
    mon.hp = isDown ? 0 : Math.max(1, Math.round((mon.maxHp * fighter.hp) / fighter.maxHp));
    mon.status = isDown ? null : fighter.frozen > 0 ? 'freeze' : STATUS_FROM_ENGINE[fighter.status] || null;
  }

  class PbBattle {
    // Trận này đánh được bằng engine mới không: không phải đấu với người (GĐ 4), mọi loài trong trận đều có trong engine
    static supports(opts) {
      if (!engineChosen || opts.pvp || !PG.PIXELMON_BATTLE_KEYS) return false;
      const mons = [...opts.party.filter((mon) => !mon.fainted), ...opts.enemies];
      return speciesMissingFromEngine(mons, PG.PIXELMON_BATTLE_KEYS.species).length === 0;
    }

    constructor(opts) {
      this.opts = opts;
      this.kind = opts.kind;
      this.pvp = false;
      this.party = opts.party;
      this.enemies = opts.enemies;
      // con vào trận (con đã ngất ở ngoài không vào): vị trí trong đội của engine
      this.fighting = this.party.filter((mon) => !mon.fainted);
      this.legendary = this.kind === 'wild' && Boolean(this.enemies[0].data.legendary);
      this.fx = { theme: opts.stage ? opts.stage.theme : this.kind === 'gym' ? `gym:${opts.gym.type}` : opts.arena || 'grass' };
      this.rng = Math.random;
      this.catchBerry = null;
      this.state = 'loading';   // loading | fight | choose (bảng chọn bóng) | throwing (bóng đang bay) | over
      this.result = null;
      this.participants = new Set();
      this.defeated = new Set();      // vị trí trong đội đối thủ của con đã tính XP
      this.seen = new WeakSet();      // con của mình đã ra sân (mang tình trạng vào lúc ra lần đầu)
      this.queue = [];
      this.tickDebt = 0;
      this.afterTicks = 0;
      this.ballReadyAt = 0;
      this.foeStages = stagesForEngine(opts.enemyStages);
      this.boostedFoe = null;
      this.screen = new PbScreen(this);
      this.start().catch((error) => {
        console.error('The pixelmon-battle engine failed to start this battle.', error);
        this.screen.remove();
        this.state = 'over';
        opts.onLoadError(error);
      });
    }

    async start() {
      const runtime = await loadPbRuntime();
      const E = runtime.engine, opts = this.opts, keys = PG.PIXELMON_BATTLE_KEYS, isWild = this.kind === 'wild';
      const trainerKey = (key, side) => (key && runtime.trainerKeys.has(key) ? key : FALLBACK_TRAINER[side]);
      const foeTrainer = isWild ? null : trainerKey(opts.enemyTrainer || PG.trainerFor(opts.gym.leader, opts.trainer), 'foe');
      const M = runtime.modules, place = this.pickPlace(E, M), arena = place.arena;
      // sân có luật: huấn luyện viên đối thủ đưa con hợp sân nhất ra trước (như bot của pixelmon-battle), đội người chơi giữ thứ tự
      if (place.kind && !isWild) this.enemies = M.fieldFit.leadForField(this.enemies, place.kind, (mon) => ({ types: mon.types, dex: mon.data.dex }));
      const teams = [
        buildEngineTeam(this.fighting, { name: opts.playerName || PG.t('You'), trainer: trainerKey(opts.trainer, 'player'), keys }),
        buildEngineTeam(this.enemies, { name: isWild ? this.enemies[0].name : opts.gym.leader, trainer: foeTrainer, keys, bot: true, aiSkill: opts.aiSkill, wild: isWild }),
      ];
      this.forms = new PbForms(this, runtime, TYPE_COLORS);
      const formKeys = this.forms.prepare(teams);
      layoutTeams(teams, arena);
      this.growth = new PbGrowth(this);
      this.growth.preload(E, this.fighting);   // (cùng lúc với tải trận, không chờ)
      const soundLoading = loadPbSound();
      await Promise.all([E.loadRankedAssets([...E.battleKeys(teams), ...formKeys]), E.loadTrainers(teams.map((team) => team.trainer).filter(Boolean)), E.loadArena(arena), loadVietnameseFonts()]);
      const assets = await E.loadRankedAssets([]);
      const b = E.createBattle(assets, (Math.random() * 2 ** 31) >>> 0, teams, arena);
      await addShinySheets(assets, b.teams.flatMap((team) => team.mons));
      const sound = await soundLoading;
      this.sound = sound && attachBattleSound(sound, b, opts, this.legendary);
      this.E = E;
      this.b = b;
      attachEffectSize(b);
      this.catching = M.catching;
      this.forms.attach(b, teams, arena, !place.field);   // (trước thời tiết: Ice Face bọc b.hit trước)
      this.installFeatures(M, place);
      this.heldItems = new PbHeldItems(this);
      this.heldItems.attach(b);   // (sau các cơ chế: bọc b.hit ngoài cùng, như engine cài món của nó)
      // thời tiết ngoài bản đồ theo vào trận hoang dã, kéo dài cả trận (tới khi một chiêu gọi thời tiết khác thay nó)
      if (opts.weather) b.rk.weather = { kind: opts.weather, until: Infinity, at: b.tick };
      b.pbSendOutShow = true;   // mỗi bên lần lượt thả Pokémon, cận cảnh tên, rồi 3, 2, 1 (bản vá 37 của engine)
      attachEngineText(this.screen.canvas.getContext('2d'));
      this.screen.attach(b, E);
      this.state = 'fight';
      this.sound?.startMusic();
    }

    // Sân của trận: sân có luật nền theo nơi đánh (pb-floors.js) hay sân ảnh hợp chủ đề, như main.js của pixelmon-battle.
    // field: sân luật trên nền Silver Conference; floor: nền của sân ảnh (arena-floor.js); kind: luật field.js chạy (null: không luật)
    pickPlace(E, M) {
      const known = new Set(E.ARENAS.map((entry) => entry.key));
      const pick = pickFloor(this.fx.theme, Boolean(this.opts.stage), this.rng);
      const field = pick?.field || null;
      const arena = field ? M.fieldData.FIELD_ARENA : known.has(pick?.arena) ? pick.arena : this.pickArena(E, known);
      const floor = M.arenaFloor.ARENA_FLOORS[arena] || null;
      return { arena, field, floor, kind: field || floor?.kind || null };
    }

    // Sân ảnh của engine hợp chủ đề nơi đánh (cùng bảng với sân ảnh của trận cũ, battle-fx.js); biển dùng sân nước
    pickArena(E, known) {
      const table = PG.PIXELMON_BATTLE_ARENAS;
      const choices = (table[this.fx.theme] || table[this.fx.theme === 'ocean' ? 'water' : 'grass']).filter((key) => known.has(key));
      return choices.length ? choices[Math.floor(Math.random() * choices.length)] : E.DEFAULT_ARENA;
    }

    // Các cơ chế trận của pixelmon-battle, cài như trang của nó (thứ tự cài và thứ tự chạy mỗi nhịp như main.js)
    installFeatures(M, place) {
      const b = this.b;
      this.weather = M.weather.installWeather(b);
      this.field = place.kind ? M.field.installField(b, place.kind, place.floor) : null;
      this.dayNight = M.dayNight.installDayNight(b);
      const tera = M.tera.installTera(b);
      const colorChange = M.colorChange.installColorChange(b, TYPE_COLORS);
      M.hungerSwitch.installHungerSwitch(b);
      M.drive.installDrive(b);
      M.flowerGift.installFlowerGift(b);
      const dancer = M.dancer.installDancer(b);
      const gulp = M.gulpMissile.installGulpMissile(b, this.forms.preySpecs);
      const shieldsDown = M.shieldsDown.installShieldsDown(b);
      const hover = M.hover.installHover(b);
      const defense = M.defense.installDefense(b);
      const commander = M.commander.installCommander(b, b.teams.map((team) => team.mons));
      const cutIns = M.cutIns.installCutIns(b, { versus: true });
      this.features = [this.field, this.weather, this.dayNight, commander, tera, colorChange, shieldsDown, dancer, gulp, hover, defense, cutIns].filter(Boolean);
    }

    // Pokémon của pixelmon đang ở sân bên side (null khi chưa có ai)
    monOnField(side) {
      const fighter = this.b?.fighters[side];
      const index = fighter ? this.b.teams[side].mons.indexOf(fighter) : -1;
      return index < 0 ? null : (side === PLAYER_SIDE ? this.fighting : this.enemies)[index];
    }

    get player() { return { mon: this.monOnField(PLAYER_SIDE) || this.fighting[0] }; }
    get enemy() { return { mon: this.monOnField(FOE_SIDE) || this.enemies[0] }; }

    // Lệnh của người chơi (nút, phím): engine nhận ở nhịp kế tiếp; chiêu bị món cầm khoá (Choice, Assault Vest) thì bỏ
    send(input) {
      if (this.state !== 'fight' || this.b.done) return;
      if (input.kind === 'move' && !input.cancel && this.heldItems.blocksMove(PLAYER_SIDE, input.name)) return;
      this.queue.push(input);
    }

    update(frameDt) {
      if (!this.b || this.state === 'choose' || this.state === 'throwing' || this.afterTicks >= MAX_AFTER_TICKS) return;
      // chọn con ra sân thay con vừa gục: trận chờ, như trang của pixelmon-battle
      if (this.screen.isPicking()) { this.tickDebt = 0; return; }
      this.tickDebt += Math.min(frameDt, MAX_CATCH_UP_SECONDS) * TICKS_PER_SECOND;
      for (; this.tickDebt >= 1; this.tickDebt--) this.tick();
      this.sound?.update();
    }

    tick() {
      const b = this.b;
      this.screen.turnWithPhone();
      this.growth.tick();   // (cả lúc vừa có kết quả: con hạ đối thủ cuối vẫn tiến hoá trên sân)
      if (!b.done) {
        this.forms.tick();
        for (const feature of this.features) feature.tick();
        this.heldItems.tick();
        this.E.stepRanked(b, this.queue.splice(0).map((input) => ({ ...input, at: b.frame, side: PLAYER_SIDE })));
        this.watchFighters();
      } else {
        this.afterTicks++;
        b.step();   // cảnh gục ngã vẫn chạy sau khi có kết quả
        if (this.state === 'fight' && this.afterTicks > RESULT_DELAY_TICKS) this.finish(resultForWinner(this.E.winnerSide(b)));
      }
    }

    // Mỗi nhịp: con của mình vừa ra sân (tính là đã đánh, mang tình trạng vào); con đối thủ vừa gục (chia XP)
    watchFighters() {
      const b = this.b, out = b.fighters[PLAYER_SIDE];
      if (out && !out.hidden && !out.fainted && !this.seen.has(out)) {
        this.seen.add(out);
        const mon = this.monOnField(PLAYER_SIDE);
        this.participants.add(mon);
        this.carryStatusIn(out, mon);
      }
      // giải đấu từ tứ kết: mỗi lần một Pokémon đối thủ vào sân, nó mang sẵn bậc chỉ số đã tăng (Tournament.matchStages), như trận
      // cũ; trận của pixelmon chạy chế độ đội của engine (teamMode) nên bậc chỉ số không tự hết, engine xoá chúng khi con đó rút về
      const foe = b.fighters[FOE_SIDE];
      if (foe && foe !== this.boostedFoe && !foe.hidden) {
        this.boostedFoe = foe;
        Object.assign(foe.stages ||= {}, this.foeStages);
      }
      b.teams[FOE_SIDE].mons.forEach((fighter, index) => {
        if (!fighter.fainted || this.defeated.has(index)) return;
        this.defeated.add(index);
        copyHealth(fighter, this.enemies[index]);
        this.awardXp(this.enemies[index]);
      });
    }

    // Ngủ, độc, bỏng, tê liệt từ trận trước vẫn còn khi ra sân; đóng băng thì engine tự làm tan sau vài giây
    carryStatusIn(fighter, mon) {
      if (mon.status === 'freeze') this.b.freeze?.(fighter);
      else if (STATUS_TO_ENGINE[mon.status]) this.b.applyStatus(this.b, fighter, STATUS_TO_ENGINE[mon.status]);
    }

    awardXp(defeated) {
      const lead = this.monOnField(PLAYER_SIDE), levelBefore = lead?.level;
      const shareFor = shareBattleXp({
        defeated, participants: [...this.participants], party: this.opts.fullParty || this.party, isTrainerBattle: this.kind === 'gym',
        charmMultiplier: this.opts.ownsItem?.('exp_charm') ? PG.ITEMS.exp_charm.xpMultiplier : 1,
        giveXp: (mon, xp, effort) => this.opts.ui.giveXp(mon, xp, effort),
      });
      const fighter = this.b.fighters[PLAYER_SIDE];
      if (!shareFor || !lead || !fighter || fighter.fainted) return;
      this.floatText(fighter, PG.t('+{amount} XP', { amount: shareFor(lead) }), XP_TEXT_COLOR, 0);
      if (lead.level > levelBefore) {
        this.floatText(fighter, PG.t('Level up!'), LEVEL_TEXT_COLOR, 1);
        PG.Audio.sfx('levelUp');
        this.growth.grew(fighter, lead);
      }
    }

    floatText(fighter, text, color, row) {
      const y = fighter.y - (fighter.bodyH || 30) - FLOAT_TEXT_RISE * (row + 1);
      this.b.text?.(fighter.x, y, text.toUpperCase(), { kind: 'status', color, life: FLOAT_TEXT_LIFE });
    }

    // ---------- bắt Pokémon hoang dã (nút Bóng): bảng chọn bóng của pixelmon, bóng bay trên sân như pixelmon-battle ----------
    canThrowBall() {
      const b = this.b;
      if (this.kind !== 'wild' || this.state !== 'fight' || !b || b.done || b.frame < b.fightStart || b.frame < this.ballReadyAt) return false;
      const mine = b.fighters[PLAYER_SIDE], foe = b.fighters[FOE_SIDE];
      return Boolean(mine && foe && !mine.hidden && !foe.hidden && !mine.fainted && !foe.fainted);
    }

    promptCatch() {
      if (!this.canThrowBall()) return;
      // bảng chọn bóng đọc máu và tình trạng của Pokémon hoang dã (tỉ lệ bắt theo máu còn lại)
      copyHealth(this.b.fighters[FOE_SIDE], this.enemies[0]);
      copyHealth(this.b.fighters[PLAYER_SIDE], this.monOnField(PLAYER_SIDE));
      this.state = 'choose';
      this.opts.onCatch(this).then((outcome) => {
        if (this.state === 'over') return;
        if (outcome === 'caught') { this.awardXp(this.enemies[0]); this.finish('caught'); return; }
        if (outcome === 'escaped') this.ballReadyAt = this.b.frame + BALL_COOLDOWN_SECONDS * TICKS_PER_SECOND;
        this.state = 'fight';
      });
    }

    // Tỉ lệ bắt (công thức ở catch-rules.js); berryRate: hệ số của quả vừa cho ăn, 1 nếu không
    catchChance(ballType = 'poke_ball', berryRate = 1) {
      return calculateCatchChance({
        enemyMon: this.enemies[0], playerMon: this.player.mon, ballType, berryRate,
        fightSeconds: (this.b.frame - this.b.fightStart) / TICKS_PER_SECOND, battleOpts: this.opts,
      });
    }

    resolveCatch(ballType = 'poke_ball', berryRate = 1) {
      return this.rng() < this.catchChance(ballType, berryRate);
    }

    // catch-ui.js gọi khi bấm Ném: bảng đã đóng, quả bóng bay từ tay trainer tới Pokémon hoang dã, lắc rồi bắt được hay thoát ra.
    // roll: { caught, shakes } đã tính sẵn. Trận dừng trong lúc bóng bay.
    throwOnField(ballType, roll) {
      this.state = 'throwing';
      const thrown = this.catching.throwBall({
        canvas: this.screen.canvas, b: this.b, foe: this.b.fighters[FOE_SIDE], W: this.b.rkL.W, ball: ballType.replace(/_/g, ''),
        name: this.enemies[0].name, ask: () => roll, redraw: () => this.screen.render(), side: PLAYER_SIDE,
      });
      // lời khi bắt (Gotcha!...) vẽ trên canvas phủ riêng mà catch.js vừa thêm vào trang
      const overlays = document.querySelectorAll('canvas.hl-throw');
      if (overlays.length) attachEngineText(overlays[overlays.length - 1].getContext('2d'));
      return thrown;
    }

    // Nút Bỏ chạy: chỉ trận hoang dã, như trận cũ
    run() {
      if (this.kind === 'wild' && this.state === 'fight') this.finish('run');
    }

    finish(result) {
      if (this.state === 'over') return;
      this.state = 'over';
      this.result = result;
      this.b.teams[PLAYER_SIDE].mons.forEach((fighter, index) => copyHealth(fighter, this.fighting[index]));
      this.b.teams[FOE_SIDE].mons.forEach((fighter, index) => copyHealth(fighter, this.enemies[index]));
      this.screen.stopControls();
      this.sound?.stop();
      this.heldItems?.detach();
      globalThis.pixelmonReleasePackedImages?.();
      if (result === 'win') PG.Audio.sfx('victory');
      else if (result === 'lose') PG.Audio.sfx('defeat');
      this.opts.onEnd(result, this);
    }

    draw(ctx, viewWidth, viewHeight) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      if (this.b) this.screen.draw();
    }
  }

  // Cài đặt: đánh bằng engine mới hay engine cũ (Tuỳ chọn > Màn trận)
  PG.pbBattleOn = () => engineChosen;
  PG.setPbBattleOn = (on) => { engineChosen = on; try { localStorage.setItem('pg-pb-battle', on ? 'on' : 'off'); } catch (e) { /* not remembered */ } };
  // Cài đặt: độ phân giải màn trận (pb-resolution.js QUALITIES), mặc định Tự động
  PG.pbQuality = () => {
    try { return QUALITIES.find((quality) => quality === localStorage.getItem('pg-pb-quality')) || 'auto'; } catch (e) { return 'auto'; }
  };
  PG.setPbQuality = (quality) => { try { localStorage.setItem('pg-pb-quality', quality); } catch (e) { /* not remembered */ } };
  PG.PbBattle = PbBattle;
})();
