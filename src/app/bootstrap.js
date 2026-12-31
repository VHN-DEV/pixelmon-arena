// Game controller: scenes, save/load, main loop.
import { mapTrackFor } from '../platform/audio/map-music.js';
import { loadPbSound, battleTracksFor } from '../features/battle/pb/pb-sound.js';

(function () {
  const { CONFIG, GYMS, UI } = PG;
  const SPECIES_TYPE = (o) => PG.SPECIES[o.team[0][0]].types[0];
  const SAVE_KEY = 'pg-save-v1';
  const RANKED_BATTLE_NAME = PG.t('Ranked Battle');
  // màn tiêu đề phát bài thị trấn chung của Adventure, như trước đây phát nhạc thị trấn
  const TITLE_TRACK = 'town';
  // Thẻ HLV: Pokémon bạn đồng hành đứng bên phải HLV, cả khi đứng trước (nhỏ hơn người) lẫn đứng sau (to hơn người)
  const DEFAULT_PARTNER_SIDES = { front: 'right', behind: 'right' };
  // ở lại phòng thêm chút sau trận PvP để máy đối thủ (có thể chậm hơn vài bước) nhận đủ lệnh và tự kết thúc trận
  const PVP_END_WAIT_MS = 3000;
  // Pokémon hệ Nước cao từ chừng này (m) trở lên mới cưỡi được qua nước sâu (Magikarp, Squirtle quá nhỏ; Wartortle, Lapras được)
  const RIDEABLE_HEIGHT_M = 1;
  // bản đồ nhỏ rộng chừng này phần cạnh ngắn màn hình, kẹp giữa hai cỡ (px CSS)
  const MINIMAP_SHORT_SIDE_SHARE = 0.34, MINIMAP_MIN_WIDTH = 110, MINIMAP_MAX_WIDTH = 210;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let vw = 0, vh = 0, dpr = 1;

  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    // big retina windows: cap the backing store (~4 MP) so every frame stays cheap to fill
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4e6 / (vw * vh))));
    canvas.width = Math.floor(vw * dpr); canvas.height = Math.floor(vh * dpr);
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  const game = {
    scene: 'title',
    world: new PG.World(1),
    battle: null,
    state: { playerName: '', party: [], box: [], balls: { poke_ball: CONFIG.START_BALLS }, badges: [], money: CONFIG.START_MONEY, items: {}, seen: [], caught: [], fixes: { raichuReverted: true }, gymProgress: {}, region: 1, stash: {}, champions: {}, stats: PG.TrainerCard.newStats(), frame: 'rookie', background: 'lab', partnerSides: { ...DEFAULT_PARTNER_SIDES }, rankRewardTier: 0, rankRewardSeason: 0, seasonRewardSeason: 0, lastCenters: {} },
    time: 0,
    saveTimer: 0,
    adventureTipsShown: false,   // mẹo chơi chỉ hiện ở lần vào Phiêu lưu đầu tiên mỗi phiên

    save() {
      if (!this.state.party.length) return;
      // trong hang thì lưu chỗ ngoài trời trước miệng hang: mở lại game là đứng ngoài hang
      const world = this.regionWorld(), p = world.player;
      // Giờ chơi tăng liên tục nên để ngoài phần so sánh bên dưới: chỉ riêng nó đổi thì không cần ghi lại.
      const { playTime, ...stats } = this.state.stats;
      const data = {
        party: this.state.party.map(m => m.toJSON()),
        box: this.state.box.map(m => m.toJSON()),
        balls: this.state.balls,
        badges: this.state.badges,
        money: this.state.money,
        items: this.state.items,
        // trứng, lồng ấp và nhà trẻ (features/eggs/egg-service.js); Pokémon ở nhà trẻ tự ghi bằng toJSON
        eggs: this.state.eggs,
        incubators: this.state.incubators,
        daycare: this.state.daycare,
        seen: this.state.seen,
        caught: this.state.caught,
        tournament: this.state.tournament || null,
        fixes: this.state.fixes || {},
        gymProgress: this.state.gymProgress || {},
        region: PG.currentRegion,
        champions: this.state.champions || {},
        trainer: this.state.trainer || null,
        playerName: this.state.playerName || '',
        stats,
        frame: this.state.frame,
        background: this.state.background,
        partnerSides: this.state.partnerSides,
        rankRewardTier: this.state.rankRewardTier,
        rankRewardSeason: this.state.rankRewardSeason,
        seasonRewardSeason: this.state.seasonRewardSeason,
        lastCenters: this.state.lastCenters,
        // the other region's team, box and tournament, kept while you are away
        stash: Object.fromEntries(Object.entries(this.state.stash || {}).map(([r, st]) => [r, {
          party: st.party.map(m => m.toJSON()), box: st.box.map(m => m.toJSON()), tournament: st.tournament || null, pos: st.pos || null,
          daycare: st.daycare || null,
        }])),
        pos: { x: p.x, y: p.y },
        mapW: world.W, mapH: world.H,
        followers: PG.followers.savedUids,   // các Pokémon đang đi theo người chơi (follower.js), mở lại game thì vẫn ở ngoài
      };
      // Không có gì đổi thì khỏi ghi lại. Nhờ vậy lần tự lưu mỗi 15 giây không đẩy lên cloud liên tục khi người chơi đứng yên.
      const body = JSON.stringify(data);
      if (body === this.lastSavedBody) return;
      this.lastSavedBody = body;
      const json = JSON.stringify({ ...data, playTime: Math.round(playTime), savedAt: Date.now() });
      try { localStorage.setItem(SAVE_KEY, json); } catch (e) { /* storage unavailable */ }
      PG.CloudSave.queueUpload(json);
    },

    readLocalSave() {
      try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
    },

    load() {
      let raw = null;
      try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
      if (!raw) return false;
      try {
        const d = JSON.parse(raw);
        // which region you were in (older saves: Kanto)
        PG.currentRegion = d.region === 2 ? 2 : 1;
        this.state.region = PG.currentRegion;
        this.world = this.getWorld(PG.currentRegion);   // cũng đưa ra khỏi hang nếu lúc thoát ra màn hình đầu đang ở trong hang
        // Skip species that no longer exist in the game (e.g. removed in an update).
        const known = (o) => !!PG.SPECIES[o.species];
        this.state.party = d.party.filter(known).map(PG.Pokemon.fromJSON);
        this.state.box = (d.box || []).filter(known).map(PG.Pokemon.fromJSON);
        if (!this.state.party.length && this.state.box.length) this.state.party.push(this.state.box.shift());
        // Older saves stored a single Poké Ball count.
        this.state.balls = typeof d.balls === 'number' ? { poke_ball: d.balls } : (d.balls || { poke_ball: CONFIG.START_BALLS });
        this.state.badges = d.badges || [];
        this.state.money = d.money ?? CONFIG.START_MONEY;
        this.state.items = d.items || {};
        // Rotom Catalog của bản cũ đã tách thành từng đồ điện cho Rotom nhập vào: ai có cuốn catalog thì nhận đủ các món của mọi dạng Rotom
        if (this.state.items.rotom_catalog) {
          delete this.state.items.rotom_catalog;
          for (const form of PG.SPECIES.rotom.changeForms) this.state.items[PG.SPECIES[form].formItem] = 1;
        }
        this.state.eggs = PG.Eggs.readEggs(d.eggs);
        this.state.incubators = PG.Eggs.readIncubators(d.incubators);
        this.state.daycare = PG.Eggs.readDaycare(d.daycare);
        const owned = [...this.state.party, ...this.state.box].map(m => m.species);
        this.state.caught = (d.caught || [...new Set(owned)]).filter(id => PG.SPECIES[id]);
        this.state.seen = (d.seen || [...this.state.caught]).filter(id => PG.SPECIES[id]);
        this.state.tournament = d.tournament || null;
        this.state.fixes = d.fixes || {};
        this.state.gymProgress = d.gymProgress || {};
        this.state.champions = d.champions || {};
        this.state.trainer = d.trainer || null;
        this.state.playerName = typeof d.playerName === 'string' ? d.playerName : '';
        this.state.stats = { ...PG.TrainerCard.newStats(), ...d.stats, playTime: d.playTime || 0 };
        // Đồng hồ trong game chạy cùng giờ chơi, nên mở lại game thì giờ trong ngày và lịch của người dân chạy tiếp thay vì quay về buổi sáng.
        this.time = this.state.stats.playTime;
        this.state.frame = d.frame || 'rookie';
        // nền cảnh và bên đứng của Pokémon bạn đồng hành trên Thẻ HLV
        this.state.background = typeof d.background === 'string' ? d.background : 'lab';
        this.state.partnerSides = Object.fromEntries(Object.entries(DEFAULT_PARTNER_SIDES)
          .map(([place, side]) => [place, ['left', 'right'].includes(d.partnerSides?.[place]) ? d.partnerSides[place] : side]));
        // bậc rank cao nhất đã nhận thưởng mốc (giveRankRewards)
        this.state.rankRewardTier = Number.isInteger(d.rankRewardTier) && d.rankRewardTier >= 0 ? d.rankRewardTier : 0;
        // mùa của rankRewardTier; save từ trước khi có mùa chỉ có thể là mùa đầu tiên
        this.state.rankRewardSeason = Number.isInteger(d.rankRewardSeason) ? d.rankRewardSeason : PG.Ranked.firstSeason;
        // mùa gần nhất đã nhận thưởng cuối mùa
        this.state.seasonRewardSeason = Number.isInteger(d.seasonRewardSeason) ? d.seasonRewardSeason : 0;
        // cửa Trung tâm Pokémon ghé gần nhất ở mỗi vùng { x, y }: thua hết đội thì về đó (findWhiteoutCenter)
        this.state.lastCenters = Object.fromEntries(Object.entries(d.lastCenters || {})
          .filter(([, door]) => door && Number.isInteger(door.x) && Number.isInteger(door.y)));
        this.state.stash = {};
        for (const [r, st] of Object.entries(d.stash || {})) {
          this.state.stash[r] = { party: (st.party || []).filter(known).map(PG.Pokemon.fromJSON), box: (st.box || []).filter(known).map(PG.Pokemon.fromJSON), tournament: st.tournament || null, pos: st.pos || null,
            daycare: PG.Eggs.readDaycare(st.daycare) };
        }
        // older saves: a won Kanto tournament counts as being Kanto Champion
        const kantoT = PG.currentRegion === 1 ? this.state.tournament : this.state.stash[1] && this.state.stash[1].tournament;
        if (kantoT && kantoT.status === 'champion' && (kantoT.region || 1) === 1) this.state.champions[1] = true;
        // One-time fix: undo the accidental Pikachu -> Raichu evolution in this save (runs once, then never again).
        if (!this.state.fixes.raichuReverted) {
          const r = [...this.state.party, ...this.state.box].find(m => m.species === 'raichu');
          if (r) { r.devolve(); setTimeout(() => UI.toast(PG.t('Your Raichu has been turned back into Pikachu.')), 1200); }
          this.state.fixes.raichuReverted = true;
        }
        // Positions from a save made on a different-sized map are meaningless: start at home instead.
        if (d.pos && d.mapW === this.world.W && d.mapH === this.world.H) { this.world.player.x = d.pos.x; this.world.player.y = d.pos.y; }
        // Saved spot may now be inside a building added in a later version.
        if (this.world.collides(this.world.player.x, this.world.player.y, 11, this.canSwim(), true)) {
          this.world.player.x = (this.world.center.x + 0.5) * CONFIG.TILE;
          this.world.player.y = (this.world.center.y + 3.5) * CONFIG.TILE;
        }
        // save cũ chỉ có một con (follower)
        const outUids = d.followers || (d.follower ? [d.follower] : []);
        PG.followers.restore(outUids.map(uid => this.state.party.find(m => m.uid === uid)).filter(Boolean));
        return this.state.party.length > 0;
      } catch (e) {
        return false;
      }
    },

    async reset() {
      // Xoá luôn bản trên cloud, nếu không thì lần mở sau game sẽ tải lại đúng bản vừa xoá.
      if (PG.CloudSave.user) {
        try { await PG.CloudSave.deleteSave(); } catch (e) { UI.toast(PG.t('Could not delete the cloud save: {error}', { error: e.message })); return; }
      }
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
      location.reload();
    },

    begin() {
      // trứng, lồng ấp và nhà trẻ của game mới; load() thay bằng bản trong save nếu có
      Object.assign(this.state, { eggs: [], incubators: PG.Eggs.createIncubators(), daycare: PG.Eggs.createDaycare() });
      this.load();
      this.titleScene = new PG.TitleScene();
      this.showTitle();
      // Bản lưu cũ chưa có tên hoặc trainer: hỏi bổ sung, đội Pokémon đã có thì giữ nguyên
      if (this.state.party.length && (!this.state.playerName || !this.state.trainer)) this.setupProfile(() => this.showTitle());
      this.startCloudSave();
    },

    // Đăng nhập Google để lưu tiến độ lên cloud. Bỏ qua khi bản build chưa có cấu hình Firebase.
    startCloudSave() {
      PG.CloudSave.start({
        // Đăng nhập hoặc đăng xuất: nếu đang ở màn tiêu đề thì vẽ lại nút tài khoản và đồng bộ luôn
        onUserChanged: () => {
          // Bạn bè chỉ có khi đã đăng nhập: giữ kết nối tới máy chủ Bạn bè suốt lúc mở game
          if (PG.CloudSave.user) PG.Social.start(this);
          else PG.Social.stop();
          if (this.scene === 'title' && !UI.modalOpen) this.showTitle();
        },
        onUploadError: (error) => {
          console.warn('Cloud save upload failed.', error);
          UI.toast(error instanceof PG.CloudSave.SyncConflictError
            ? PG.t('Your cloud save was changed on another device. Go to the main menu to choose which one to keep.')
            : PG.t('Could not save to the cloud. Your progress is still saved on this device.'));
        },
      }).catch((error) => {
        console.warn('Cloud save unavailable: Firebase could not load.', error);
        // mở game lúc mất mạng: có mạng lại thì nạp Firebase lần nữa để bật đăng nhập và lưu cloud
        window.addEventListener('online', () => this.startCloudSave(), { once: true });
      });
    },

    // Đối chiếu với cloud. Chỉ chạy ở màn tiêu đề khi không mở hộp thoại, để không cắt ngang trận đấu hay bước tạo hồ sơ.
    async syncCloudSave() {
      const cloud = PG.CloudSave;
      if (!navigator.onLine || !cloud.user || cloud.isSynced || this.isCloudSyncing || UI.modalOpen) return;
      this.isCloudSyncing = true;
      try {
        // Bản lưu từ trước khi có cloud chưa có savedAt: lưu lại một lần để có dấu thời gian.
        // Nếu không, bản cũ trên hai máy khác nhau sẽ bị coi là giống nhau và một bên âm thầm ghi đè bên kia.
        if (!JSON.parse(this.readLocalSave() || '{}').savedAt) this.save();
        const localJson = this.readLocalSave();
        const { action, cloudJson } = await cloud.reconcile(localJson);
        // Lúc chờ mạng người chơi có thể đã rời màn tiêu đề: để lần sau quay lại màn này rồi xử lý.
        if (this.scene !== 'title' || UI.modalOpen) return;
        if (action === 'download') this.applyCloudSave(cloudJson);
        else if (action === 'ask') UI.askWhichSave(JSON.parse(localJson), JSON.parse(cloudJson), (choice) => this.resolveSaveConflict(choice, localJson, cloudJson));
      } catch (error) {
        console.warn('Cloud sync failed.', error);
        UI.toast(PG.t('Cloud sync failed: {error}', { error: error.message }));
      } finally {
        this.isCloudSyncing = false;
      }
    },

    // Dùng bản trên cloud: ghi đè bản trên máy rồi tải lại trang để game nạp mọi thứ từ đầu.
    applyCloudSave(json) {
      // Dữ liệu từ bên ngoài: kiểm tra đúng là bản lưu rồi mới ghi đè.
      const data = JSON.parse(json);
      if (!data || !Array.isArray(data.party)) throw new Error(PG.t('the cloud save is damaged'));
      localStorage.setItem(SAVE_KEY, json);
      location.reload();
    },

    async resolveSaveConflict(choice, localJson, cloudJson) {
      try {
        if (choice === 'cloud') { this.applyCloudSave(cloudJson); return; }
        await PG.CloudSave.overwriteCloud(localJson);
        UI.toast(PG.t('Cloud save replaced with the progress on this device.'));
      } catch (error) {
        console.warn('Could not resolve the save conflict.', error);
        UI.toast(PG.t('Cloud sync failed: {error}', { error: error.message }));
      }
    },

    // Menu chính trên cảnh động của màn tiêu đề
    showTitle() {
      this.scene = 'title';
      this.battle = null;
      this.interior = null;
      PG.Input.clear();
      UI.showTitleMenu(this);
      this.syncCloudSave();
    },

    // Hồ sơ người chơi: màn mở đầu (intro-ui.js) hỏi trainer, tên và Pokémon khởi đầu. Bước nào đã có thì bỏ qua.
    // Ẩn menu tiêu đề trong lúc chạy màn mở đầu; xong thì done() vẽ lại màn tiêu đề.
    setupProfile(done) {
      const s = this.state;
      UI.hideTitleMenu();
      UI.playIntro(s).then(({ trainer, playerName, starterId }) => {
        s.trainer = trainer;
        s.playerName = playerName;
        if (starterId) {
          s.party = [new PG.Pokemon(starterId, PG.STARTER_LEVEL)];
          this.markCaught(starterId);
        }
        this.save();
        done();
      }).catch((error) => {
        // Màn mở đầu lỗi thì đưa người chơi về màn tiêu đề để bấm New Game lại, không kẹt ở màn trống
        console.error('The new game intro failed.', error);
        UI.closeModal();
        UI.toast(PG.t('Something went wrong. Please try again.'));
        this.showTitle();
      });
    },

    // Phiêu lưu: thế giới mở, nơi duy nhất bắt thêm được Pokémon
    enterAdventure() {
      UI.hideTitleMenu();
      this.enterWorld();
      if (this.adventureTipsShown) return;
      this.adventureTipsShown = true;
      UI.toast(PG.t('Bump into wild Pokémon to battle. Gyms are marked on the minimap.'));
      UI.toast(PG.t('Buy Poké Balls at the Poké Mart (blue roof) before you try to catch anything.'));
      UI.toast(PG.t('Open the menu (Esc) and pick Main menu to go back to the title screen.'));
    },

    // Trận nhanh với một trainer máy ngẫu nhiên. Đội luôn vào trận đầy máu.
    // Đội 1 con thì vào trận luôn; nhiều con thì người chơi chọn mang những con nào, đối thủ mang cùng số con.
    startQuickMatch() {
      const s = this.state;
      for (const m of s.party) m.heal();
      if (s.party.length === 1) this.beginQuickMatch(s.party);
      else UI.chooseBattleTeam(s.party, (team) => this.beginQuickMatch(team));
    },
    beginQuickMatch(team) {
      const opponent = PG.QuickMatch.createOpponent(team, this.state.trainer);
      UI.hideTitleMenu();
      this.beginBattle({
        kind: 'gym', quickMatch: true, party: team, enemies: opponent.team, enemyTrainer: opponent.trainerKey,
        stage: opponent.stage, aiSkill: opponent.aiSkill,
        gym: { id: null, leader: opponent.name, type: opponent.team[0].types[0], name: PG.t('Quick Battle') },
      });
    },

    // Thắng: XP + tiền như đấu trainer trong gym. Thua: chỉ giữ XP đã kiếm, không mất gì. Xong thì hồi đội và về menu chính.
    async endQuickMatch(result, battle) {
      await new Promise(r => setTimeout(r, 900));
      const s = this.state, rival = battle.opts.gym.leader;
      const money = result === 'win' ? battle.enemies.reduce((sum, m) => sum + m.level, 0) * 35 : 0;
      s.money += money;
      const headline = result === 'win' ? PG.t('{rival} defeated!', { rival }) : result === 'draw' ? PG.t('A draw with {rival}!', { rival }) : PG.t('{rival} won this time', { rival });
      await UI.processXp(this, headline, money);
      for (const m of s.party) m.heal();
      this.save();
      this.showTitle();
    },

    enterWorld() {
      this.scene = 'world';
      this.battle = null;
      this.interior = null;
      PG.Input.clear();
      UI.showWorldHud(this);
    },

    // Walk into a Poké Center, Poké Mart, the League lobby or a house (door: ô cửa ngoài trời của toà nhà, xem interior.js).
    enterBuilding(kind, door) {
      // nhớ Trung tâm vừa ghé: thua hết đội thì chạy về đây như game gốc
      if (kind === 'center' && door) this.state.lastCenters[PG.currentRegion] = { x: door.x, y: door.y };
      PG.Audio.sfx('door');
      this.scene = 'interior';
      this.interior = new PG.Interior(kind, this, door);
      PG.Input.clear();
      UI.showInteriorHud(this);
    },

    // Nurse counter: heals every Pokémon you own. Balls are not restocked (buy them at the Mart).
    healParty() {
      for (const m of [...this.state.party, ...this.state.box]) m.heal();
      this.save();
    },

    openPC() { UI.openCenter(this); },

    // Cửa Trung tâm Pokémon để chạy về khi thua hết đội: Trung tâm ghé gần nhất ở vùng này,
    // chưa ghé nơi nào (hay Trung tâm đó không còn trên bản đồ) thì Trung tâm gần nhà nhất
    findWhiteoutCenter() {
      const world = this.regionWorld(), saved = this.state.lastCenters[PG.currentRegion];
      const centers = world.buildings.filter(b => b.kind === 'center');
      const visited = saved && centers.find(b => b.doorX === saved.x && b.doorY === saved.y);
      const distanceHome = (b) => Math.hypot(b.doorX - world.center.x, b.doorY - world.center.y);
      const center = visited || centers.reduce((best, b) => (distanceHome(b) < distanceHome(best) ? b : best));
      return { x: center.doorX, y: center.doorY };
    },

    // Bản đồ ngoài trời của vùng đang ở (khi đang trong hang, this.world là một tầng hang)
    regionWorld() { return this.getWorld(PG.currentRegion); },

    // Vào tầng floor của hang cave (region-builder.js map.caves). arrival: 'entry' khi vào từ ngoài hoặc từ tầng trên xuống,
    // 'fromBelow' khi leo từ tầng dưới lên. Mỗi tầng dựng một lần rồi giữ lại.
    enterCave(cave, floor, arrival) {
      const key = `${PG.currentRegion}:${cave.id}:${floor}`;
      this.caveWorlds = this.caveWorlds || {};
      if (!this.caveWorlds[key]) this.caveWorlds[key] = new PG.World(PG.currentRegion, { ...cave, floor, baseLevel: this.regionWorld().zoneLevel(cave.x, cave.y + 1) });
      const world = this.caveWorlds[key], spot = arrival === 'fromBelow' ? world.fromBelow : world.entry;
      Object.assign(world.player, {
        x: (spot.x + 0.5) * CONFIG.TILE, y: (spot.y + 0.5) * CONFIG.TILE, dir: floor === 0 && arrival === 'entry' ? 'up' : 'down',
        immune: 1.5, biking: this.world.player.biking,
      });
      world.roamers = [];
      const firstStep = floor === 0 && arrival === 'entry';
      this.world = world;
      PG.Audio.sfx('door');
      PG.Input.clear();
      UI.updateWorldHud(this);
      if (!firstStep) return;
      const bearer = world.lightBearer(this.state.party);
      UI.toast(bearer ? PG.t('{name} lights up the dark cave!', { name: bearer.name }) : PG.t('It is pitch dark in here. A Fire- or Electric-type Pokémon in your party would light the way.'));
    },

    // Ra khỏi hang: về bản đồ ngoài trời, đứng trước miệng hang (World.usePassage đặt chỗ đó lúc vào)
    leaveCave() {
      const region = this.regionWorld();
      region.player.biking = this.world.player.biking;
      region.player.immune = 1.5;
      this.world = region;
      PG.Audio.sfx('door');
      PG.Input.clear();
      UI.updateWorldHud(this);
    },

    getWorld(region) {
      this.worlds = this.worlds || { 1: this.world };
      if (!this.worlds[region]) this.worlds[region] = new PG.World(region);
      return this.worlds[region];
    },

    // Pokémon you may use in this region's tournament (in Johto your Kanto team may join).
    leaguePool() {
      const s = this.state;
      return PG.currentRegion === 2 && s.stash && s.stash[1] ? [...s.party, ...s.stash[1].party] : s.party;
    },

    // Go to another region through a Poké Center portal. Each region keeps its own party, box and tournament.
    travel(to) {
      const s = this.state, from = PG.currentRegion;
      if (to === from) return;
      const p = this.world.player;
      s.stash = s.stash || {};
      s.stash[from] = { party: s.party, box: s.box, tournament: s.tournament || null, pos: { x: p.x, y: p.y }, daycare: s.daycare };
      const dest = s.stash[to] || { party: [], box: [], tournament: null, pos: null };
      delete s.stash[to];
      s.party = dest.party; s.box = dest.box; s.tournament = dest.tournament;
      // mỗi vùng một nhà trẻ như đội và Box, để không chuyển được Pokémon sang vùng khác qua nhà trẻ
      s.daycare = dest.daycare || PG.Eggs.createDaycare();
      PG.currentRegion = to; s.region = to;
      this.world = this.getWorld(to);
      // arrive outside the home town Poké Center
      const pc = this.world.buildings.find(b => b.kind === 'center');
      this.world.player.x = (pc.doorX + 0.5) * CONFIG.TILE;
      this.world.player.y = (pc.doorY + 1.6) * CONFIG.TILE;
      this.world.player.immune = 3;
      this.interior = null;
      UI.closeModal();
      PG.Audio.sfx('levelUp');
      const R = PG.region();
      if (!s.party.length) {
        const receiveStarter = (id) => {
          s.party = [new PG.Pokemon(id, PG.STARTER_LEVEL)];
          this.markCaught(id);
          this.enterWorld();
          this.save();
          UI.toast(PG.t('Welcome to {region}! {name}, I choose you!', { region: R.name, name: s.party[0].name }));
          UI.toast(PG.t('Earn all {count} {region} badges to enter the {league}. Use the Poké Center portal to visit {otherRegion} any time.',
            { count: R.gyms.length, region: R.name, league: R.leagueName, otherRegion: PG.REGIONS[from].name }));
        };
        // Lần đầu tới vùng mới: giáo sư của vùng chào trong phòng thí nghiệm và tặng Pokémon khởi đầu (intro-ui.js)
        UI.playIntro(s, to).then(({ starterId }) => receiveStarter(starterId)).catch((error) => {
          // Màn chào lỗi thì vẫn tặng con đầu danh sách, để người chơi không kẹt ở vùng mới mà không có Pokémon nào
          console.error('The region welcome failed.', error);
          UI.closeModal();
          receiveStarter(R.starters[0]);
        });
      } else {
        this.enterWorld();
        this.save();
        UI.toast(PG.t('Welcome back to {region}!', { region: R.name }));
      }
    },

    // Get on / off the Bicycle in the overworld.
    toggleBike() {
      const p = this.world.player;
      // Mach, Acro hay Rotom Bike cũng chở như Bicycle (key-items.js)
      const bike = PG.findOwnedBike(this.state.items);
      if (!bike) { UI.toast(PG.t("You don't have a Bicycle yet. Buy one at the Poké Mart.")); return; }
      if (p.swimming || p.wading) { UI.toast(PG.t("You can't ride a Bicycle on the water!")); return; }
      p.biking = !p.biking;
      const bikeName = PG.ITEMS[bike].name;
      UI.toast(p.biking ? PG.t('You got on the {bike}! 🚲', { bike: bikeName }) : PG.t('You got off the {bike}.', { bike: bikeName }));
      UI.updateWorldHud(this);
    },
    openMart() { UI.openMart(this); },

    // Pokémon chở người chơi qua nước sâu: con biết Surf hay Swim (như game gốc), hoặc con hệ Nước đủ to để cưỡi
    // (như Lapras chở Ash trong phim). Con đã ngất vẫn chở được để không bị kẹt giữa biển.
    swimmer() {
      const party = this.state.party;
      const m = party.find(m => m.moves.includes('swim') || m.moves.includes('surf'))
        || party.find(m => m.types.includes('water') && (PG.SPECIES_HEIGHT_M[m.species] || 0) >= RIDEABLE_HEIGHT_M);
      return m ? m.species : null;
    },
    canSwim() { return !!this.swimmer(); },

    ballCount(id) { return this.state.balls[id] || 0; },
    useBall(id) { this.state.balls[id] = this.ballCount(id) - 1; this.state.stats.ballsThrown++; },
    totalBalls() { return PG.BALL_IDS.reduce((a, id) => a + this.ballCount(id), 0); },

    markSeen(id) { if (!this.state.seen.includes(id)) this.state.seen.push(id); },
    markCaught(id) { this.markSeen(id); if (!this.state.caught.includes(id)) this.state.caught.push(id); },

    // Pokémon mới (bắt được hoặc nhận qua trao đổi) vào đội nếu còn chỗ, không thì vào Box. Trả về true nếu vào đội.
    receivePokemon(mon) {
      this.markCaught(mon.species);
      if (this.state.party.length < CONFIG.PARTY_SIZE) {
        this.state.party.push(mon);
        return true;
      }
      this.state.box.push(mon);
      return false;
    },

    // Thưởng một Mystery Egg (thắng Gym, vô địch League, thắng trận xếp hạng): trứng vào túi, ấp ở mục Trứng trong Menu
    async giveMysteryEgg() {
      PG.Eggs.addMysteryEgg(this.state);
      this.save();
      await UI.message(PG.t('You received a Mystery Egg! Open Eggs in the Menu to put it in an incubator.'));
    },

    // Gọi mỗi giây khi đang ngoài thế giới hoặc trong nhà: lồng Daily Adventure nhận trứng tặng khi sang ngày (lặng lẽ, không
    // hiện thông báo che màn hình; xem ở màn Trứng), trứng ấp xong thì nở ngay (trứng ấp theo giờ thật nên có thể xong cả lúc tắt game)
    checkEggs() {
      const now = Date.now();
      if (PG.Eggs.refreshIncubators(this.state, now)) this.save();
      const ready = PG.Eggs.findReadyIncubator(this.state, now);
      if (ready >= 0) UI.hatchEgg(this, ready);
    },

    openGym(i) { UI.openGym(this, i); },

    // Walk into a gym: story, gym trainers and a puzzle before the leader.
    enterGym(i) {
      PG.Audio.sfx('door');
      this.scene = 'interior';
      this.interior = new PG.GymInterior(i, this);
      PG.Input.clear();
      UI.showInteriorHud(this);
    },

    // A gym trainer's battle. trainerIndex -1 = a one-off challenger (e.g. after a wrong quiz answer).
    startGymTrainerBattle(gymInterior, t, trainerIndex) {
      if (!this.state.party.some(m => !m.fainted)) {
        gymInterior.p.y = Math.min(gymInterior.p.y + 48, (gymInterior.exit.y - 0.5) * 40);
        UI.toast(PG.t('Your Pokémon are too tired to battle! Heal them at a Poké Center.'));
        return false;
      }
      const gym = gymInterior.gym;
      const enemies = t.team.map(([id, lv]) => new PG.Pokemon(id, lv));
      this.beginBattle({ kind: 'gym', gymTrainer: true, trainerIndex, returnInterior: gymInterior, party: this.state.party, enemies,
        gym: { id: null, leader: `${t.title} ${t.name}`, type: gym.type, name: gym.name }, aiSkill: Math.max(0.4, gym.aiSkill - 0.15) });
      return true;
    },

    startWildBattle(mon, roamer) {
      if (!this.state.party.some(m => !m.fainted)) {
        UI.toast(PG.t('Your Pokémon are too tired to fight! Head to a Poké Center.'));
        this.world.player.immune = 2;
        if (roamer) this.world.roamers.push(roamer);
        return;
      }
      // Theme the arena after where the player is standing.
      const p = this.world.player, tx = Math.floor(p.x / CONFIG.TILE), ty = Math.floor(p.y / CONFIG.TILE);
      let arena = p.swimming ? 'ocean' : this.world.areaName(tx, ty).level === null ? 'town' : this.world.arenaAt(tx, ty);
      // Now and then the same ground gets another look: an autumn shrine in the green, snow or a volcano in the mountains.
      const alt = { grass: ['shrine'], forest: ['shrine'], rock: ['snow', 'volcano'] }[arena];
      if (alt && Math.random() < 0.35) arena = alt[Math.floor(Math.random() * alt.length)];
      // Legendaries fight like gym leaders.
      this.beginBattle({ kind: 'wild', party: this.state.party, enemies: [mon], aiSkill: mon.data.legendary ? CONFIG.LEGENDARY_AI_SKILL : 0.35, arena, tod: this.world.lightingAt(this.time), weather: this.world.battleWeather() });
    },

    startGymBattle(gymIndex, team) {
      const g = PG.gyms()[gymIndex];
      const enemies = g.team.map(([id, lv]) => new PG.Pokemon(id, lv));
      // fought from inside the gym: come back to it afterwards
      const returnInterior = this.interior && this.interior.kind === 'gym' ? this.interior : null;
      this.beginBattle({ kind: 'gym', party: team, enemies, gym: g, aiSkill: g.aiSkill, returnInterior, trainerIndex: -1 });
    },

    beginBattle(opts) {
      PG.Input.clear();
      opts.enemies.forEach(m => this.markSeen(m.species));
      this.scene = 'battle';
      const battleOpts = {
        // đấu với bạn: bên 'player' của trận là chủ phòng, có thể không phải người cầm máy này
        trainer: this.state.trainer,
        playerName: this.state.playerName,
        ...opts,
        ui: UI,
        fullParty: this.state.party,
        hasCaught: (species) => this.state.caught.includes(species),
        ownsItem: (id) => this.ownsItem(id),
        ownsSpecies: (id) => this.ownsSpecies(id),
        // nút Bóng trong trận hoang dã: màn chọn bóng, trả về 'caught' | 'escaped' | 'back'
        onCatch: (battle) => UI.openCatchScreen(this, battle),
        // lên cấp giữa trận: tiến hoá ngay trên sân, trả về true nếu đã tiến hoá (battle-engine.js evolveOnField)
        evolveInBattle: (mon) => UI.evolveInBattle(this, mon),
        onEnd: (result, battle) => this.endBattle(result, battle),
      };
      // Đánh bằng engine của pixelmon-battle khi trận đó đánh được (pb/pb-battle.js); nạp engine lỗi thì đánh bằng engine cũ.
      // Đấu với người thì không: máy kia đang đánh bằng engine mới, trận cũ ở máy này sẽ lệch, nên dừng trận
      if (PG.PbBattle.supports(battleOpts)) {
        const battle = new PG.PbBattle({ ...battleOpts, onLoadError: () => {
          if (this.battle !== battle) return;
          if (battleOpts.lockstep) this.stopPvpBattle(PG.t('The battle could not load on this device, so it was stopped.'), 'draw');
          else this.startClassicBattle(battleOpts);
        } });
        this.battle = battle;
        return;
      }
      this.startClassicBattle(battleOpts);
    },

    // bùa của người chơi (Exp. Charm, Catching Charm) có tác dụng trong trận; món mở dạng trong trận (form-unlocks.js)
    ownsItem(id) {
      return Boolean(this.state.items[id]);
    },

    // dạng cần một Pokémon khác (Kyurem đen / trắng cần Zekrom / Reshiram): có trong đội, PC, hay đang ghép với một con
    ownsSpecies(id) {
      return [...this.state.party, ...this.state.box].some((mon) => mon.baseSpecies === id || mon.fusedWith?.species === id);
    },

    startClassicBattle(battleOpts) {
      this.battle = new PG.Battle(battleOpts);
      UI.showBattleHud(this.battle);
    },

    // ---------- đấu với bạn và đấu xếp hạng (pvp-session.js, ranked-session.js) ----------
    // Hai đội là bản sao đầy máu dựng lại từ dữ liệu đã kiểm tra; đội thật trong save không đổi gì.
    // Đấu với bạn không có thưởng. Đấu xếp hạng (ranked: { session, match, team }) có điểm rank và XP, xem endRankedBattle.
    beginPvpBattle(setup, connection, ranked = null) {
      const { seed, localSide, host, guest, match } = setup;
      const stages = PG.REGIONS[1].league.stages;   // sân của giải Kanto như trận nhanh, hai máy chọn theo cùng seed
      this.pvpConnection = connection;
      this.rankedMatch = ranked;
      UI.closeModal();
      UI.hideTitleMenu();
      this.beginBattle({
        kind: 'gym', pvp: true, ranked: Boolean(ranked), seed, localSide, lockstep: match,
        party: host.team, enemies: guest.team, formUnlocks: [host.unlocks, guest.unlocks],
        trainer: host.trainer, enemyTrainer: guest.trainer, playerName: host.name,
        gym: { id: null, leader: guest.name, type: guest.team[0].types[0], name: ranked ? RANKED_BATTLE_NAME : PG.t('Friend Battle') },
        stage: stages[seed % stages.length],
        controls: match.controls.player, enemyControls: match.controls.enemy,
      });
      this.connectPvpInput(match.input);
      match.onDesync = () => this.stopPvpBattle(PG.t('The battle went out of sync between your devices, so it was stopped.'), 'draw');
    },

    // Trận xếp hạng với bot (máy chủ không tìm được người): luật y như đấu với người, chỉ khác bên kia do AI đánh.
    async beginRankedBotBattle(ranked) {
      const opponent = PG.Ranked.createBotOpponent(ranked.team, this.state.trainer);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const stages = PG.REGIONS[1].league.stages;
      const team = PG.Pvp.createBattleTeam(ranked.team);
      // xem đội và xếp thứ tự như trận với người; bot giữ thứ tự đội của nó
      const order = await UI.previewPvpTeams({ own: team, opponent: opponent.team, opponentName: opponent.name });
      const party = order.map((i) => team[i]);
      const input = PG.Pvp.createLocalInput(party.length);
      this.rankedMatch = ranked;
      UI.closeModal();
      UI.hideTitleMenu();
      this.beginBattle({
        kind: 'gym', pvp: true, ranked: true, seed, localSide: 'player',
        party, enemies: opponent.team, enemyTrainer: opponent.trainerKey, aiSkill: opponent.aiSkill,
        gym: { id: null, leader: opponent.name, type: opponent.team[0].types[0], name: RANKED_BATTLE_NAME },
        stage: stages[seed % stages.length],
        controls: input,
      });
      this.connectPvpInput(input);
    },

    // Nút đổi Pokémon / bỏ chạy giữa trận PvP: chọn con hoặc xác nhận đầu hàng trên máy này, rồi mới thành lệnh.
    // Trận không dừng trong lúc chọn vì đối thủ vẫn đánh tiếp.
    connectPvpInput(input) {
      input.onSwitchRequest = () => {
        const battle = this.battle;
        if (UI.modalOpen || battle.state !== 'fight') return;
        const team = battle.teamOf(battle.localSide);
        UI.chooseFighter(team, battle.me.mon, false, (mon) => { if (mon) input.queueSwitch(team.indexOf(mon)); });
      };
      input.onForfeitRequest = () => {
        if (!UI.modalOpen && this.battle.state === 'fight') UI.confirmPvpForfeit(() => input.queueForfeit());
      };
    },

    // Đối thủ rời phòng giữa trận thì coi như bỏ cuộc; trận lệch nhau giữa hai máy thì dừng, không tính ai thắng.
    handlePvpClosed(reason) {
      const battle = this.battle;
      if (!battle || !battle.pvp || battle.state === 'over') return;
      const rival = battle.ownerName(battle.foe.side);
      if (reason === 'left') { UI.toast(PG.t('{rival} left the battle.', { rival })); battle.forfeit(battle.foe.side); return; }
      this.stopPvpBattle(PG.t('Lost the connection to {rival}.', { rival }));
    },

    // Trận xếp hạng bị dừng: lệch nhau giữa hai máy thì báo "không đánh xong" (rankedReport 'draw', để đối thủ không báo thắng
    // một mình được); mất kết nối thì không báo, máy chủ chốt theo báo cáo của đối thủ hoặc huỷ trận khi quá hạn
    stopPvpBattle(message, rankedReport = null) {
      if (!this.battle || !this.battle.pvp) return;
      this.battle.close?.();   // (trận engine mới: thôi nghe phím, tắt nhạc trận)
      if (this.pvpConnection) this.pvpConnection.close();
      this.pvpConnection = null;
      if (this.rankedMatch) {
        const { session, match } = this.rankedMatch;
        if (rankedReport) session.reportResult(match, rankedReport).then(() => session.close());
        else session.close();
      }
      this.rankedMatch = null;
      UI.closeModal();   // bảng đổi Pokémon / hỏi đầu hàng còn mở thì sẽ che màn tiêu đề
      UI.toast(message);
      this.showTitle();
    },

    async endPvpBattle(battle) {
      const connection = this.pvpConnection;
      this.pvpConnection = null;
      await new Promise(r => setTimeout(r, PVP_END_WAIT_MS));
      if (connection) connection.close();
      // trận đã xong: bảng đổi Pokémon / hỏi đầu hàng còn mở thì đóng, không thì nó che màn tiêu đề
      UI.closeModal();
      if (battle.opts.ranked) { await this.endRankedBattle(battle); return; }
      const rival = battle.ownerName(battle.foe.side);
      const result = battle.localResult;
      UI.toast(result === 'win' ? PG.t('You beat {rival}!', { rival }) : result === 'draw' ? PG.t('A draw with {rival}!', { rival }) : PG.t('{rival} won this time.', { rival }));
      this.showTitle();
    },

    // Trận xếp hạng xong: báo kết quả cho máy chủ, cộng XP cho đội thật, báo điểm rank mới và phát thưởng mốc nếu lên bậc mới
    async endRankedBattle(battle) {
      const { session, match, team } = this.rankedMatch;
      this.rankedMatch = null;
      // hoà thì hai máy cùng báo 'draw' nên máy chủ không tính điểm (decideMatchOutcome)
      const hasWon = battle.localResult === 'win';
      const result = hasWon ? 'win' : battle.localResult === 'draw' ? 'draw' : 'loss';
      const rank = await session.reportResult(match, result);
      session.close();
      // XP như đánh trainer: mỗi con đối thủ đã bị hạ góp XP, chia đều cho cả đội mang vào trận (thua vẫn giữ phần đã kiếm)
      const totalXp = battle.teamOf(battle.foe.side).filter(mon => mon.fainted).reduce((sum, mon) => sum + mon.xpYield(true), 0);
      if (totalXp > 0) for (const mon of team) UI.giveXp(mon, Math.max(1, Math.floor(totalXp / team.length)));
      const rival = battle.ownerName(battle.foe.side);
      const headline = hasWon ? PG.t('You beat {rival}!', { rival }) : battle.localResult === 'draw' ? PG.t('A draw with {rival}!', { rival }) : PG.t('{rival} won this time', { rival });
      await UI.processXp(this, headline, 0);
      if (hasWon && Math.random() < PG.Eggs.rewardChance.rankedWin) await this.giveMysteryEgg();
      if (rank) {
        await UI.showRankChange(rank);
        await this.giveRankRewards(rank);
      } else {
        UI.toast(PG.t('Your rank will update once the result is confirmed.'));
      }
      this.save();
      this.showTitle();
    },

    // Thưởng đấu xếp hạng theo điểm máy chủ gửi về (rank: { bestTier, season, lastSeason, lastTier }, xem ranked-session.js):
    // - thưởng cuối mùa: mùa trước người này có đánh, theo rank lúc mùa đó kết thúc; save nhớ đã nhận tới mùa nào.
    // - thưởng mốc: mỗi bậc một lần mỗi mùa, ở lần đầu lên tới bậc đó; save nhớ đã nhận tới bậc nào trong mùa nào.
    async giveRankRewards({ bestTier, season, lastSeason, lastTier }) {
      if (lastSeason > this.state.seasonRewardSeason) {
        const finalTier = PG.Ranked.tiers[lastTier];
        this.state.seasonRewardSeason = lastSeason;
        this.addRankReward(finalTier.seasonReward);
        this.save();
        PG.Audio.sfx('badge');
        await UI.showSeasonReward(lastSeason, finalTier);
      }
      if (season > this.state.rankRewardSeason) {
        // người đã từng đấu ở mùa trước thì báo là mùa mới đã bắt đầu
        if (this.state.rankRewardSeason) UI.toast(PG.t('Season {number} has begun. Everyone climbs the ranks again from the start.', { number: PG.Ranked.findSeasonNumber(season) }));
        this.state.rankRewardSeason = season;
        this.state.rankRewardTier = 0;
      }
      // chỉ Rank 1 của mỗi loại bóng có thưởng; các rank khác chỉ được ghi là đã qua
      const s = this.state, reached = PG.Ranked.tiers.slice(s.rankRewardTier + 1, bestTier + 1).filter(tier => tier.reward);
      s.rankRewardTier = Math.max(s.rankRewardTier, bestTier);
      s.stats.bestRankTier = Math.max(s.stats.bestRankTier, bestTier);
      if (!reached.length) return;
      for (const { reward } of reached) this.addRankReward(reward);
      this.save();
      PG.Audio.sfx('badge');
      await UI.showRankRewards(reached);
    },

    // reward: { money, balls: { mã bóng: số lượng }, items: { mã vật phẩm: số lượng } } (ranked-rules.js)
    addRankReward(reward) {
      const s = this.state;
      s.money += reward.money || 0;
      for (const [id, count] of Object.entries(reward.balls || {})) s.balls[id] = this.ballCount(id) + count;
      for (const [id, count] of Object.entries(reward.items || {})) s.items[id] = (s.items[id] || 0) + count;
    },

    // ---------- Pokémon League tournament ----------
    openLeague() { UI.openLeague(this); },

    startTournamentMatch(team) {
      const t = this.state.tournament, pm = PG.Tournament.playerMatch(t);
      if (!pm) return;
      const o = pm.opponent;
      const enemies = PG.Tournament.matchTeam(t, o).map(([id, lv]) => new PG.Pokemon(id, lv, { moves: PG.Tournament.bestMoves(id, lv) || undefined }));
      const gym = { id: null, leader: `${o.title} ${o.name}`, type: o.type || SPECIES_TYPE(o), name: 'Pokémon League' };
      this.beginBattle({ kind: 'gym', tournament: true, stage: PG.Tournament.stage(t), party: team, enemies, gym, aiSkill: PG.Tournament.matchSkill(t, o), enemyStages: PG.Tournament.matchStages(t) });
    },

    async endTournamentBattle(result, battle) {
      await new Promise(r => setTimeout(r, 900));
      const t = this.state.tournament, T = PG.Tournament;
      const round = t.round;
      const prize = T.recordPlayer(t, result === 'win');
      this.state.money += prize;
      // The League fully restores your team after every match, win or lose.
      for (const m of this.leaguePool()) m.heal();
      PG.Audio.sfx('partyHeal');
      UI.toast(PG.t('The League nurse restored your Pokémon to full health.'));
      if (t.status === 'champion') {
        this.state.champions = this.state.champions || {};
        const firstTitle = !this.state.champions[PG.currentRegion];
        this.state.champions[PG.currentRegion] = true;
        this.state.balls.master_ball = this.ballCount('master_ball') + 1;
        await UI.message(PG.t('🏆 You won the Final! You are the {league} Champion! (+1 Master Ball)', { league: PG.region().leagueName }));
        if (PG.currentRegion === 1 && firstTitle) await UI.message(PG.t('A shimmering portal has opened in every Poké Center. Step into it to travel to New Bark Town in the Johto region!'));
        await this.giveMysteryEgg();
      }
      const headline = result === 'win' ? PG.t('{round} won!', { round: T.roundName(round, t) }) : PG.t('Knocked out in the {round}', { round: T.roundName(round, t) });
      await UI.processXp(this, headline, prize);
      this.enterBuilding('league');   // về lại sảnh Liên đoàn, bảng giải đấu mở sẵn
      this.save();
      UI.openLeague(this);
    },

    async endBattle(result, battle) {
      if (battle.pvp) return this.endPvpBattle(battle);
      // Thẻ huấn luyện viên: bỏ chạy không tính là một trận
      const stats = this.state.stats;
      if (result !== 'run') stats.battles++;
      if (result === 'win') {
        stats.wins++;
        // mỗi con đã ra sân được tính một trận thắng (Battle Bond của Greninja cần 100, form-unlocks.js)
        for (const mon of battle.participants) mon.battleWins++;
      }
      if (battle.opts.tournament) return this.endTournamentBattle(result, battle);
      if (battle.opts.quickMatch) return this.endQuickMatch(result, battle);
      const s = this.state;
      await new Promise(r => setTimeout(r, 900));
      // bắt được bằng bóng ném trong trận; Pokémon hoang dã đã gục thì không bắt được nữa, như bản gốc
      const isCaught = result === 'caught';
      if (isCaught) {
        stats.catches++;
        const mon = battle.enemy.mon;
        const isInParty = this.receivePokemon(mon);
        UI.toast(isInParty ? PG.t('{name} joined your party!', { name: mon.name }) : PG.t('{name} was sent to the Box.', { name: mon.name }));
      }
      if (result === 'win' && battle.kind === 'gym' && !battle.opts.gymTrainer) {
        const g = battle.opts.gym;
        if (!s.badges.includes(g.id)) {
          battle.firstClear = true;
          s.badges.push(g.id);
          PG.Audio.sfx('badge');
          await UI.message(PG.t('You defeated {leader} and earned the {badge}!', { leader: g.leader, badge: g.badge }));
          const R = PG.region();
          if (PG.gyms().every(gg => s.badges.includes(gg.id))) {
            await UI.message(PG.t('You collected all {count} {region} badges! The {league} at {town} (the gold ★ on the map) is now open to you.',
              { count: PG.gyms().length, region: R.name, league: R.leagueName, town: R.leagueTown }));
          }
          await this.giveMysteryEgg();
        } else {
          UI.toast(PG.t('You beat {leader} again!', { leader: g.leader }));
          if (Math.random() < PG.Eggs.rewardChance.gymRematch) await this.giveMysteryEgg();
        }
        // The gym restores your team after a leader battle (a loss already heals you at the Poké Center).
        for (const m of s.party) m.heal();
        PG.Audio.sfx('partyHeal');
        UI.toast(PG.t('The gym restored your Pokémon to full health.'));
      }
      // hoà vì hai bên cùng hết Pokémon thì đội cũng ngất hết như thua; hoà vì hết giờ thì đội vẫn còn đứng
      const whitedOut = result === 'lose' || (result === 'draw' && !s.party.some(m => !m.fainted));
      let whiteoutDoor = null;
      if (result === 'draw') await UI.message(PG.t("It's a draw!"));
      if (whitedOut) {
        // XP already earned from knocked-out opponents is kept, even though the battle was lost.
        // thua Pokémon hoang dã: người chơi bỏ chạy (không hiện thua trận) rồi vẫn về Trung tâm hồi máu như cũ
        if (result === 'lose' && battle.kind === 'wild') await UI.message(PG.t('{name} was too strong, so you got away!', { name: battle.enemy.mon.name }), battle.enemy.mon.species);
        else if (result === 'lose') await UI.message(PG.t('{leader} won this time. Train up and come back!', { leader: battle.opts.gym.leader }));
        // Chạy về Trung tâm Pokémon ghé gần nhất (thua trong hang cũng ra ngoài trời); y tá hồi máu ở cuối hàm.
        // Đứng sẵn trước cửa để lúc ra khỏi Trung tâm là ở ngay đó.
        this.world = this.regionWorld();
        whiteoutDoor = this.findWhiteoutCenter();
        this.world.player.x = (whiteoutDoor.x + 0.5) * CONFIG.TILE;
        this.world.player.y = (whiteoutDoor.y + 1.5) * CONFIG.TILE;
      }
      let money = 0;
      if (result === 'win') {
        const levels = battle.enemies.reduce((a, m) => a + m.level, 0);
        money = battle.opts.gymTrainer ? levels * 35 : battle.kind === 'gym' ? levels * (battle.firstClear ? 60 : 20) : levels * 30;
      }
      s.money += money;
      const headline = {
        win: battle.kind === 'gym' ? PG.t('{rival} defeated!', { rival: battle.opts.gym.leader }) : PG.t('Defeated wild {name}!', { name: battle.enemy.mon.name }),
        caught: PG.t('Caught {name}!', { name: battle.enemy.mon.name }),
        lose: PG.t('Experience earned before the loss'),
        draw: PG.t("It's a draw!"),
      }[result];
      await UI.processXp(this, headline, money);
      // Gym battles drop you back inside the gym (a loss still sends you to the Poké Center).
      const gymRoom = !whitedOut && battle.opts.returnInterior;
      if (gymRoom) {
        if (result === 'win' && !battle.opts.gymTrainer) this.pendingGymLines = PG.GYM_PLANS[battle.opts.gym.id].leaderLose;
        this.scene = 'interior';
        this.battle = null;
        this.interior = gymRoom;
        PG.Input.clear();
        UI.showInteriorHud(this);
        gymRoom.onReturn(result, battle.opts.trainerIndex ?? -1);
      } else if (whiteoutDoor) {
        this.battle = null;
        this.enterBuilding('center', whiteoutDoor);
        this.interior.healAfterWhiteout(this);
      } else {
        this.world.player.immune = 2.5;
        this.enterWorld();
      }
      this.save();
    },

    // Nhạc nền theo cảnh: bài Adventure theo nơi đứng (map-music.js); trận engine mới tự phát nhạc trận của nó (pb-sound.js),
    // trận engine cũ (PvP) phát bài trận Adventure cùng cách chọn
    musicTrack() {
      if (this.scene === 'battle' && this.battle) return this.battle.constructor === PG.PbBattle ? null : battleTracksFor(this.battle.opts, false)[0];
      if (this.scene !== 'world' && this.scene !== 'interior') return TITLE_TRACK;
      const p = this.world.player, tx = Math.floor(p.x / CONFIG.TILE), ty = Math.floor(p.y / CONFIG.TILE);
      return mapTrackFor({
        interiorKind: this.scene === 'interior' ? this.interior.kind : null,
        town: this.world.townAt(tx, ty),   // (trong nhà người chơi vẫn đứng ở cửa ngoài trời)
        cave: Boolean(this.world.cave),
        biome: this.world.biome[this.world.idx(tx, ty)],
      });
    },

    update(dt) {
      this.time += dt;
      if (this.scene !== 'title') this.state.stats.playTime += dt;
      PG.Audio.music(this.musicTrack());
      // Cảnh tiêu đề vẫn chạy khi đang mở hộp thoại đặt tên / chọn Pokémon
      if (this.scene === 'title') { this.titleScene.update(dt); return; }
      // đấu với bạn không dừng được: máy bên kia vẫn đánh tiếp trong lúc mình mở bảng đổi Pokémon
      if (UI.modalOpen && !(this.scene === 'battle' && this.battle && this.battle.pvp)) return;
      const isNewSecond = Math.floor(this.time) !== Math.floor(this.time - dt);
      if ((this.scene === 'world' || this.scene === 'interior') && isNewSecond) this.checkEggs();
      if (this.scene === 'world') {
        if (PG.Input.consume('menu')) { UI.openMenu(this); return; }
        if (PG.Input.consume('interact')) this.world.townsfolk?.talk();   // nói chuyện với người dân đứng cạnh
        if (PG.Input.consume('bike')) this.toggleBike();
        if (PG.Input.consume('map')) { PG.MapView.open(this); return; }
        if (PG.Input.consume('view')) {
          PG.VIEW.d25 = !PG.VIEW.d25;
          try { localStorage.setItem('pg-view2', PG.VIEW.d25 ? '2.5d' : 'flat'); } catch (e) { /* not remembered */ }
          UI.updateWorldHud(this);   // nút góc nhìn đổi chữ, thay cho thông báo che bản đồ
        }
        for (let i = 0; i < CONFIG.PARTY_SIZE; i++) if (PG.Input.consume('slot' + i)) UI.setLead(this, i);
        this.world.update(dt, this);
        // mỗi bước sang ô mới: Pokémon gửi ở nhà trẻ lớn thêm (egg-service.js raiseDaycare)
        if (this.world.player.lastTile !== this.lastStepTile) { this.lastStepTile = this.world.player.lastTile; PG.Eggs.raiseDaycare(this.state.daycare); }
        this.saveTimer += dt;
        if (this.saveTimer > 15) { this.saveTimer = 0; this.save(); }
        if (Math.floor(this.time * 4) !== Math.floor((this.time - dt) * 4)) UI.updateWorldHud(this);
      } else if (this.scene === 'interior' && this.interior) {
        if (PG.Input.consume('menu')) { UI.openMenu(this); return; }
        if (PG.Input.consume('map')) { PG.MapView.open(this); return; }
        this.world.townsfolk?.update(dt, this);   // người dân ngoài phố vẫn đi lại, ra vào toà nhà trong lúc người chơi ở trong nhà
        this.interior.update(dt, this);
        if (Math.floor(this.time * 4) !== Math.floor((this.time - dt) * 4)) UI.updateWorldHud(this);   // thanh đội hình trong nhà
      } else if (this.scene === 'battle' && this.battle) {
        this.battle.update(dt);
        // trận của engine pixelmon-battle có màn riêng (pb/pb-screen.js), không dùng thanh trận của engine cũ
        if (this.battle instanceof PG.Battle && this.battle.state !== 'over') UI.updateBattleHud(this.battle);
      }
    },

    draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.scene === 'title') {
        this.titleScene.draw(ctx, vw, vh);
        return;
      }
      if (this.scene === 'battle' && this.battle) {
        this.battle.draw(ctx, vw, vh);
        return;
      }
      if (this.scene === 'interior' && this.interior) {
        this.interior.draw(ctx, vw, vh, this);
        return;
      }
      const zoom = Math.max(0.8, Math.min(1.4, Math.min(vw, vh) / 520));
      ctx.fillStyle = '#2f7a3a';
      ctx.fillRect(0, 0, vw, vh);
      ctx.save();
      ctx.scale(zoom, zoom);
      this.world.draw(ctx, vw / zoom, vh / zoom, this.time);
      ctx.restore();
      // soft vignette
      const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.45, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, vw, vh);
      const minimap = document.getElementById('hud-minimap');
      if (this.scene === 'world' && minimap) {
        // bản đồ nhỏ là canvas trong HUD (CSS xếp nó ngay dưới cụm nút); rộng theo cạnh ngắn màn hình để máy dọc lẫn ngang đều vừa,
        // bản đồ vùng hay tầng hang đều lấp đầy bề rộng đó
        const width = Math.min(MINIMAP_MAX_WIDTH, Math.max(MINIMAP_MIN_WIDTH, Math.min(vw, vh) * MINIMAP_SHORT_SIDE_SHARE));
        const scale = width / this.world.W, height = this.world.H * scale;
        const backingWidth = Math.round(width * dpr), backingHeight = Math.round(height * dpr);
        if (minimap.width !== backingWidth || minimap.height !== backingHeight) {
          minimap.width = backingWidth; minimap.height = backingHeight;
          minimap.style.width = width + 'px'; minimap.style.height = height + 'px';
        }
        const mctx = minimap.getContext('2d');
        mctx.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0);
        mctx.clearRect(0, 0, width, height);
        this.world.drawMinimap(mctx, 0, 0, scale, this.state.badges);
      }
    },
  };

  PG.Input.setupJoystick(document.getElementById('joyzone'), document.getElementById('joy-base'), document.getElementById('joy-knob'));

  let last = performance.now();
  let lastFrameError = '';
  function reportFrameError(e) {
    const msg = String(e && e.stack || e);
    if (msg !== lastFrameError) { lastFrameError = msg; console.error('Frame error:', e); }
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // One bad frame must never freeze the game: log it and keep the loop running.
    try { game.update(dt); } catch (e) { reportFrameError(e); }
    try { game.draw(); } catch (e) { reportFrameError(e); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener('beforeunload', () => game.save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });

  PG.game = game;
  loadPbSound();   // (nhạc bản đồ, jingle, tiếng menu là của pixelmon-battle)
  game.begin();
})();
