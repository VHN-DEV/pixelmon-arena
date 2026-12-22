// Pokemon instances: stats, experience, levelling, move learning, evolution.
import {
  STAT_KEYS, MAX_IV, MAX_LEVEL, MAX_EV_TOTAL, createEvs, countEvs, addEffort, changeEffort, boostEffortYield, calculateEffortYield, calculateStat, calculateHp,
  calculateIvPercent, MAX_FRIENDSHIP, FRIENDSHIP_GAINS, readFriendship, addFriendship, findCareWaitMs, readCareTimes, findEvolution,
  findBirthForm,
} from './growth-rules.js';
import { findLegalForm, listFormFamily, listItemForms, listRememberedForms } from './form-rules.js';
import { LOOK_RULES, findCloak, findEvolvedLook, findLook, findLookTable, findTrimEnd, readLook, rollBirthLook } from './look-rules.js';
import { DYNAMAX_HP_MULT, GMAX_FACTOR_CHANCE, GMAX_MOVES } from '../battle/max-move-rules.js';

(function () {
  const { CONFIG, SPECIES, MOVES, ITEMS } = PG;
  // Giá đá Mega ở Poké Mart: đắt như món hiếm, vì tiến hoá Mega tăng mạnh chỉ số suốt phần còn lại của trận
  const MEGA_STONE_PRICE = 10000;

  // Các nhánh tiến hoá (evolution-data.js, tools/import-evolution-data.mjs): evolutions là mọi nhánh { into, ...điều kiện };
  // evolves là nhánh đầu, đủ cho chỗ chỉ cần biết loài có tiến hoá không và cấp tự tiến hoá
  for (const [id, evolutions] of Object.entries(PG.EVOLUTIONS)) Object.assign(SPECIES[id], { evolutions, evolves: evolutions[0] });

  // Dạng Mega (mega-forms.js) thành loài trong SPECIES để mọi chỗ tra theo id (chỉ số, hệ, sprite, chân dung) dùng như loài thường,
  // nhưng không liệt kê được (enumerable: false) để không lọt vào Pokédex, Pokémon hoang dã hay giải đấu. Đá Mega là món cầm, bán ở Poké Mart.
  // Dạng Nguyên thuỷ (primal: Primal Kyogre, Primal Groudon) làm cùng cách, "đá" là quả cầu (Blue Orb, Red Orb).
  // Dạng chưa có sheet PMD thì không lấy sprite của loài gốc mà vẽ bằng ảnh Gen 5 như loài chưa có sheet.
  // Một viên đá có thể dùng cho nhiều loài (Meowsticite cho Meowstic đực và cái): mega của đá là bảng loài gốc -> dạng Mega.
  // FIRST_MEGA: loài -> dạng Mega đầu tiên của nó (Charizard: Mega Charizard X), dạng hoá được khi thân thiết tối đa mà không cầm đá.
  const FIRST_MEGA = {};
  for (const [id, form] of Object.entries(PG.MEGA_FORMS)) {
    const from = SPECIES[form.megaFrom];
    Object.defineProperty(SPECIES, id, { value: { ...from, ...form, sprite: form.sprite, evolves: undefined, evolutions: undefined }, enumerable: false });
    if (form.shinySprite) PG.SPRITE_VARIANTS[id] = { shiny: form.shinySprite };
    if (form.primal) {
      ITEMS[form.stone] = { name: form.stoneName, pocket: 'mega', price: MEGA_STONE_PRICE, hold: true, primal: id,
        desc: PG.t('Give it to {from}: it returns to its primal form, {form}, as soon as it enters battle.', { from: from.name, form: form.name }) };
      continue;
    }
    FIRST_MEGA[form.megaFrom] = FIRST_MEGA[form.megaFrom] || id;
    const mega = { ...(ITEMS[form.stone]?.mega), [form.megaFrom]: id };
    const names = (pick) => Object.entries(mega).map(pick).join(' / ');
    ITEMS[form.stone] = { name: form.stoneName, pocket: 'mega', price: MEGA_STONE_PRICE, hold: true, mega,
      desc: PG.t('Give it to {from} to Mega Evolve it into {form}: once in a battle, or any time from its details page.',
        { from: names(([base]) => SPECIES[base].name), form: names(([, megaId]) => SPECIES[megaId].name) }) };
  }

  // Dạng Gigantamax (battle/max-move-rules.js) làm như dạng Mega: loài <gốc>_gmax không liệt kê được, chỉ có trong trận, gmax là chiêu G-Max
  // của nó; giữ tên loài như bản gốc (Charizard Gigantamax vẫn tên Charizard); không có sheet PMD nên vẽ bằng ảnh Gen 5 (tools/import-pokemon-portraits.mjs)
  for (const [from, gmax] of Object.entries(GMAX_MOVES)) {
    Object.defineProperty(SPECIES, from + '_gmax', { value: { ...SPECIES[from], megaFrom: from, gmax, sprite: undefined, evolves: undefined, evolutions: undefined }, enumerable: false });
  }

  // Đĩa TM: mỗi chiêu trong PG.TM_MOVES (showdown-moves.js) một đĩa, dạy cho loài có chiêu đó trong SPECIES[id].tms; học xong là hết như ở Gen 9.
  // Giá theo sức chiêu: chiêu trạng thái 1.500, chiêu 90 sức 5.100. icon: dùng chung hình đĩa theo hệ (tools/import-item-icons.mjs)
  const TM_BASE_PRICE = 1500, TM_PRICE_PER_POWER = 40;
  for (const move of PG.TM_MOVES) {
    const m = MOVES[move];
    ITEMS['tm_' + move] = { name: 'TM ' + m.name, pocket: 'tms', price: TM_BASE_PRICE + TM_PRICE_PER_POWER * m.power, use: true, tm: move, icon: 'tm_' + m.type,
      desc: PG.t('Teaches {move} to a Pokémon that can learn it. Used up once learned.', { move: m.name }) };
  }

  // species -> the species it evolved from (for inheriting learnsets)
  const PREVO = {};
  for (const [id, s] of Object.entries(SPECIES)) {
    for (const evolution of s.evolutions || []) PREVO[evolution.into] = id;
  }
  // dạng chọn lúc sinh ra không có nhánh riêng (Maushold bốn con) và dạng đổi được (Silvally hệ Lửa): tiến hoá từ loài trước của loài gốc
  for (const [id, s] of Object.entries(SPECIES)) if (s.formOf && !PREVO[id] && PREVO[s.formOf]) PREVO[id] = PREVO[s.formOf];
  // loài sinh ra có thể mang G-Max Factor: loài có dạng G-Max và các dạng trước tiến hoá của nó (Charmander lớn lên thành Charizard Gigantamax được)
  const GMAX_LINE = new Set();
  for (const id of Object.keys(GMAX_MOVES)) for (let at = id; at; at = PREVO[at]) GMAX_LINE.add(at);

  // Số cố định của từng con trong [0, 1) theo key (uid + loài): như số mã hoá của bản gốc quyết định Maushold bốn con,
  // cùng một con xem trước hay tiến hoá thật đều ra cùng dạng
  function individualRoll(key) {
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
    return (hash >>> 0) / 2 ** 32;
  }

  // Learnset including every pre-evolution's moves, so an evolved Pokemon keeps learning its line's moves.
  function fullLearnset(speciesId) {
    const chain = [];
    for (let id = speciesId; id; id = PREVO[id]) chain.unshift(id);
    const out = [];
    for (const id of chain) out.push(...SPECIES[id].learnset);
    return out;
  }

  // Chiêu của Pokémon mới gặp: các chiêu học gần nhất, nhưng giữ ít nhất 2 chiêu gây sát thương (nếu đã học) để không ra trận
  // chỉ với chiêu trạng thái (bảng chiêu thật thường dồn nhiều chiêu trạng thái ở cấp thấp, như Pikachu có Charm, Growl, Tail Whip...)
  const MIN_STARTING_ATTACKS = 2;
  function pickStartingMoves(known) {
    const attacks = known.filter(id => MOVES[id].power > 0).slice(-MIN_STARTING_ATTACKS);
    const others = known.filter(id => !attacks.includes(id)).slice(-(CONFIG.MAX_MOVES - attacks.length));
    return known.filter(id => attacks.includes(id) || others.includes(id));
  }

  function xpForLevel(level) {
    return Math.floor(0.8 * level * level * level);
  }

  // IV: mỗi cá thể nhận ngẫu nhiên 0–31 cho từng chỉ số lúc sinh ra và giữ suốt đời (kể cả khi tiến hoá)
  function createIvs(savedIvs = {}) {
    const ivs = {};
    for (const stat of STAT_KEYS) {
      const saved = savedIvs[stat];
      const isValid = Number.isInteger(saved) && saved >= 0 && saved <= MAX_IV;
      ivs[stat] = isValid ? saved : Math.floor(Math.random() * (MAX_IV + 1));
    }
    return ivs;
  }

  // Tính cách: đủ 25 tính cách của bản gốc, tăng 10% một chỉ số và giảm 10% một chỉ số khác, HP không đổi;
  // năm tính cách trung tính (Hardy, Docile, Serious, Bashful, Quirky) không đổi gì.
  const NATURES = {
    hardy: { name: PG.t('Hardy') },
    lonely: { name: PG.t('Lonely'), up: 'atk', down: 'def' },
    brave: { name: PG.t('Brave'), up: 'atk', down: 'spd' },
    adamant: { name: PG.t('Adamant'), up: 'atk', down: 'spAtk' },
    naughty: { name: PG.t('Naughty'), up: 'atk', down: 'spDef' },
    bold: { name: PG.t('Bold'), up: 'def', down: 'atk' },
    docile: { name: PG.t('Docile') },
    relaxed: { name: PG.t('Relaxed'), up: 'def', down: 'spd' },
    impish: { name: PG.t('Impish'), up: 'def', down: 'spAtk' },
    lax: { name: PG.t('Lax'), up: 'def', down: 'spDef' },
    timid: { name: PG.t('Timid'), up: 'spd', down: 'atk' },
    hasty: { name: PG.t('Hasty'), up: 'spd', down: 'def' },
    serious: { name: PG.t('Serious') },
    jolly: { name: PG.t('Jolly'), up: 'spd', down: 'spAtk' },
    naive: { name: PG.t('Naive'), up: 'spd', down: 'spDef' },
    modest: { name: PG.t('Modest'), up: 'spAtk', down: 'atk' },
    mild: { name: PG.t('Mild'), up: 'spAtk', down: 'def' },
    quiet: { name: PG.t('Quiet'), up: 'spAtk', down: 'spd' },
    bashful: { name: PG.t('Bashful') },
    rash: { name: PG.t('Rash'), up: 'spAtk', down: 'spDef' },
    calm: { name: PG.t('Calm'), up: 'spDef', down: 'atk' },
    gentle: { name: PG.t('Gentle'), up: 'spDef', down: 'def' },
    sassy: { name: PG.t('Sassy'), up: 'spDef', down: 'spd' },
    careful: { name: PG.t('Careful'), up: 'spDef', down: 'spAtk' },
    quirky: { name: PG.t('Quirky') },
  };
  // Trạng thái xấu như game gốc: còn nguyên sau trận (kể cả khi lưu game) tới khi được chữa ở Trung tâm, bằng thuốc hoặc quả mọng
  const STATUSES = ['poison', 'burn', 'freeze', 'paralysis', 'sleep'];

  const NATURE_BOOST = 1.1;
  const NATURE_DROP = 0.9;

  function pickRandomNature() {
    const keys = Object.keys(NATURES);
    return keys[Math.floor(Math.random() * keys.length)];
  }

  function getNatureMultiplier(natureKey, stat) {
    const nature = NATURES[natureKey];
    if (stat === nature.up) return NATURE_BOOST;
    if (stat === nature.down) return NATURE_DROP;
    return 1;
  }

  const GENDERS = ['male', 'female', null];   // null: loài không có giới tính (Magneton, Starmie...)
  const DEFAULT_FEMALE_RATIO = 0.5;

  // Giới tính theo tỉ lệ của loài (roster.js: female là tỉ lệ cái, null là không có giới tính, không ghi là nửa nửa)
  function rollGender(speciesId) {
    const femaleRatio = SPECIES[speciesId].female;
    if (femaleRatio === null) return null;
    return Math.random() < (femaleRatio ?? DEFAULT_FEMALE_RATIO) ? 'female' : 'male';
  }

  // Shiny: màu hiếm, chỉ khác ngoại hình, không mạnh hơn (như trong phim: Gyarados đỏ, Noctowl của Ash)
  const SHINY_CHANCE = 1 / 512;
  // bóng của Pokémon không bắt bằng bóng (khởi đầu, nở từ trứng) và của save cũ chưa ghi bóng
  const DEFAULT_BALL = 'poke_ball';

  let uidCounter = Date.now();

  class Pokemon {
    constructor(speciesId, level, opts = {}) {
      this.uid = opts.uid || 'p' + (uidCounter++).toString(36);
      this.species = speciesId;
      this.level = level;
      this.xp = opts.xp !== undefined ? opts.xp : xpForLevel(level);
      this.nickname = opts.nickname || null;
      this.item = opts.item || null;
      // save cũ chưa có IV/tính cách: tung ngẫu nhiên một lần, lần lưu sau sẽ giữ lại
      this.ivs = createIvs(opts.ivs);
      // điểm nỗ lực kiếm từ chiến đấu (growth-rules.js); save cũ chưa có thì bắt đầu từ 0
      this.evs = createEvs(opts.evs);
      // độ thân thiết với người chơi 0–100 (growth-rules.js); careAt: lúc xoa đầu / chơi cùng gần nhất (Date.now())
      this.friendship = readFriendship(opts.friendship);
      this.careAt = readCareTimes(opts.careAt);
      this.nature = NATURES[opts.nature] ? opts.nature : pickRandomNature();
      this.gender = GENDERS.includes(opts.gender) ? opts.gender : rollGender(speciesId);   // save cũ: tung một lần như IV
      // con mới sinh ra (chưa có uid: bắt gặp, nở, tặng) mang dạng của nó: con cái Meowstic, cỡ Pumpkaboo...
      if (!opts.uid) this.species = findBirthForm(SPECIES[speciesId], this.gender, Math.random()) || speciesId;
      // Shiny Charm: người gọi báo opts.shinyCharm khi sinh Pokémon hoang dã hay nở trứng cho người chơi có bùa; bùa cho thêm lượt tung như game gốc
      const shinyRolls = opts.shinyCharm ? ITEMS.shiny_charm.shinyRolls : 1;
      this.shiny = typeof opts.shiny === 'boolean' ? opts.shiny : Math.random() < 1 - (1 - SHINY_CHANCE) ** shinyRolls;
      // G-Max Factor: con mới sinh ra của họ có dạng G-Max thỉnh thoảng mang nó (Max Soup cho thêm); save cũ chưa ghi thì không có
      this.gmaxFactor = typeof opts.gmaxFactor === 'boolean' ? opts.gmaxFactor : !opts.uid && GMAX_LINE.has(this.species) && Math.random() < GMAX_FACTOR_CHANCE;
      // ngoại hình (look-rules.js: chữ của Unown, hoạ tiết Vivillon...): save hay dữ liệu nhận được giữ ngoại hình hợp lệ; con mới sinh ra
      // và save cũ chưa có thì tung một lần, theo nơi sinh ra (birthPlace: { biome, regionId, east }, Pokémon hoang dã) nếu biết.
      // lookUntil: lúc kiểu tỉa lông của Furfrou mọc lại
      this.look = opts.look !== undefined ? readLook(PG.SPECIES_LOOKS, this.species, opts.look) : rollBirthLook(PG.SPECIES_LOOKS, this.species, opts.birthPlace, Math.random);
      this.lookUntil = Number.isFinite(opts.lookUntil) ? opts.lookUntil : 0;
      this.status = STATUSES.includes(opts.status) ? opts.status : null;
      // quả bóng đã bắt nó (catch-ui.js ghi lúc bắt được): thả Pokémon về tự nhiên thì người chơi nhận lại quả bóng này
      this.ball = PG.BALL_IDS.includes(opts.ball) ? opts.ball : DEFAULT_BALL;
      if (opts.moves) {
        this.moves = opts.moves.slice(0, CONFIG.MAX_MOVES);
      } else {
        const known = [];
        // theo cấp học, kể cả chiêu của dạng trước tiến hoá: chiêu học gần nhất nằm cuối
        for (const [lv, m] of fullLearnset(this.species).sort((a, b) => a[0] - b[0])) {
          if (lv <= level && !known.includes(m)) known.push(m);
        }
        this.moves = pickStartingMoves(known);
      }
      // Pokémon đang ghép vào (Zekrom trong Kyurem-Black) nằm trong save của con này; dạng theo món cầm, chiêu hay Pokémon ghép
      // luôn đúng với chúng (form-rules.js), kể cả save cũ hay dữ liệu bị sửa
      this.fusedWith = opts.fusedWith ? Pokemon.fromJSON(opts.fusedWith) : null;
      // món đổi dạng dùng hết mà con này đã dùng (mật hoa đã hút, Plate đã dùng), nhớ mãi kể cả khi trao đổi: mở dạng trong trận
      // (form-unlocks.js) và hệ chọn được của Arceus
      this.usedFormItems = Array.isArray(opts.usedFormItems) ? [...new Set(opts.usedFormItems.filter(id => Object.hasOwn(ITEMS, id)))] : [];
      // số trận người chơi thắng mà con này có ra sân (Battle Bond của Greninja, form-unlocks.js); không đi theo khi trao đổi
      this.battleWins = Number.isInteger(opts.battleWins) && opts.battleWins > 0 ? opts.battleWins : 0;
      this.species = this.legalForm();
      this.recalc();
      this.hp = opts.hp !== undefined ? Math.min(opts.hp, this.maxHp) : this.maxHp;
      // dạng Mega hoá ngoài trận được lưu lại; chỉ giữ khi vẫn đủ điều kiện (cầm đá hay thân thiết tối đa)
      if (opts.mega && opts.mega === this.megaForm()) this.megaEvolve(opts.mega, false);
    }

    get data() { return SPECIES[this.species]; }
    // loài gốc khi đang ở dạng Mega / Nguyên thuỷ: dùng cho bảng chiêu, lưu, trao đổi, nhà trẻ
    get baseSpecies() { return this.megaFrom || this.species; }
    get name() { return this.nickname || this.data.name; }
    get types() { return this.data.types; }
    // hệ các chiêu đang biết (nhánh tiến hoá cần biết chiêu hệ nào đó: Sylveon)
    get moveTypes() { return this.moves.map(id => MOVES[id].type); }
    get fainted() { return this.hp <= 0; }
    // dữ liệu món đang cầm (PG.ITEMS), không cầm gì thì null
    get heldItem() { return this.item ? ITEMS[this.item] : null; }

    recalc() {
      const b = this.data.base;
      const mult = this.data.legendary ? CONFIG.LEGENDARY_STAT_MULT : 1;
      this.maxHp = Math.floor(calculateHp(b.hp, this.level, this.ivs.hp, this.evs.hp) * mult);
      if (this.data.gmax) this.maxHp *= DYNAMAX_HP_MULT;
      for (const stat of STAT_KEYS.slice(1)) {
        const withNature = Math.floor(calculateStat(b[stat], this.level, this.ivs[stat], this.evs[stat]) * getNatureMultiplier(this.nature, stat));
        this[stat] = Math.floor(withNature * mult);
      }
    }

    // Phần tính cách cộng/trừ vào một chỉ số (0 nếu tính cách không đụng tới): màn chi tiết ghi "▲ +2", "23 → 25"
    natureBonus(stat) {
      if (stat === 'hp') return 0;
      const mult = this.data.legendary ? CONFIG.LEGENDARY_STAT_MULT : 1;
      return this[stat] - Math.floor(calculateStat(this.data.base[stat], this.level, this.ivs[stat], this.evs[stat]) * mult);
    }

    // Tính lại chỉ số (lên cấp, thêm điểm nỗ lực): máu tăng thêm đúng phần máu tối đa vừa tăng.
    // Con đã gục thì không vì thế mà hồi sinh.
    recalcKeepingDamage() {
      const oldMax = this.maxHp;
      const wasFainted = this.fainted;
      this.recalc();
      if (!wasFainted) this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - oldMax));
    }

    // hồi đầy máu ở Trung tâm/gym cũng chữa luôn trạng thái
    heal() { this.hp = this.maxHp; this.status = null; if (this.fusedWith) this.fusedWith.heal(); }

    xpToNext() { return xpForLevel(this.level + 1) - this.xp; }
    xpProgress() {
      const lo = xpForLevel(this.level), hi = xpForLevel(this.level + 1);
      return Math.max(0, Math.min(1, (this.xp - lo) / (hi - lo)));
    }

    // Điểm nỗ lực con này cho đối thủ hạ được nó (growth-rules.js)
    effortYield() { return calculateEffortYield(this.data.base); }

    // Nhận điểm nỗ lực sau khi hạ một Pokémon (đồ cầm như Power Weight, Macho Brace cộng thêm); chỉ số tăng ngay
    gainEffort(effortYield) {
      this.evs = addEffort(this.evs, boostEffortYield(effortYield, this.heldItem));
      this.recalcKeepingDamage();
    }

    // Vitamin, lông vũ, quả mọng giảm điểm nỗ lực: đổi được gì không (đã đủ 252 / 510, hay đã về 0 thì không)
    canTrainEffort(stat, amount) { return changeEffort(this.evs, stat, amount)[stat] !== this.evs[stat]; }

    trainEffort(stat, amount) {
      this.evs = changeEffort(this.evs, stat, amount);
      this.recalcKeepingDamage();
    }

    // Mint: đổi tính cách, chỉ số tính lại ngay
    changeNature(nature) {
      this.nature = nature;
      this.recalcKeepingDamage();
    }

    // Bottle Cap: Pokémon đủ cấp và còn chỉ số IV chưa tối đa
    canHyperTrain() {
      return this.level >= CONFIG.HYPER_TRAINING_LEVEL && STAT_KEYS.some((stat) => this.ivs[stat] < MAX_IV);
    }

    // Nâng IV của các chỉ số stats lên tối đa
    hyperTrain(stats) {
      for (const stat of stats) this.ivs[stat] = MAX_IV;
      this.recalcKeepingDamage();
    }

    // Soothe Bell (friendshipMultiplier) làm độ thân thiết tăng nhanh hơn
    // Soothe Bell (món đang cầm) và Luxury Ball (bóng đã bắt nó) làm độ thân thiết tăng nhanh hơn
    gainFriendship(amount) {
      const multiplier = ((this.heldItem && this.heldItem.friendshipMultiplier) || 1) * (ITEMS[this.ball].friendshipMultiplier || 1);
      this.friendship = addFriendship(this.friendship, amount * multiplier);
    }

    // Còn phải chờ bao lâu (ms) mới xoa đầu (kind = 'pet') / chơi cùng ('play') được nữa
    careWaitMs(kind, now) { return findCareWaitMs(kind, this.careAt[kind], now); }

    // Xoa đầu / chơi cùng: tăng độ thân thiết; false nếu chưa hết thời gian chờ
    care(kind, now) {
      if (this.careWaitMs(kind, now) > 0) return false;
      this.careAt[kind] = now;
      this.gainFriendship(FRIENDSHIP_GAINS[kind]);
      return true;
    }

    // Adds XP and returns a list of events: {type:'level', level}, {type:'learn', move}.
    // 'learn' events for a full moveset must be resolved by the player (replace or discard).
    // Tiến hoá theo cấp kiểm tra riêng bằng levelEvolution sau khi lên cấp.
    gainXp(amount) {
      const events = [];
      if (this.level >= MAX_LEVEL) return events;
      this.xp += amount;
      while (this.level < MAX_LEVEL && this.xp >= xpForLevel(this.level + 1)) {
        this.level++;
        this.recalcKeepingDamage();
        events.push({ type: 'level', level: this.level });
        for (const [lv, m] of fullLearnset(this.baseSpecies)) {
          if (lv === this.level && !this.moves.includes(m)) events.push({ type: 'learn', move: m });
        }
      }
      return events;
    }

    // Nhánh tự tiến hoá lúc lên cấp (tới cấp, đủ thân thiết...), null nếu chưa tới; tiến hoá theo cấp là bắt buộc.
    // period: giờ trong ngày (PG.timeOfDay). Nhánh cần vật phẩm không tự tiến hoá, vẫn lên cấp bình thường tới khi
    // người chơi dùng vật phẩm đó (itemEvolution). Cầm Everstone thì không tự tiến hoá như game gốc.
    levelEvolution(period) {
      return this.item === 'everstone' ? null : this.withEvolvedForm(findEvolution(this.data.evolutions, this, null, period));
    }

    // Nhánh tiến hoá khi dùng vật phẩm itemId từ túi, null nếu vật phẩm đó không làm con này tiến hoá
    itemEvolution(itemId) {
      return this.withEvolvedForm(findEvolution(this.data.evolutions, this, itemId));
    }

    // Nhánh rule với into là loài con này thật sự thành: tiến hoá thành loài có dạng chọn lúc sinh ra thì chọn dạng theo số cố định
    // của con này (Tandemaus thành Maushold bốn con 1%); dạng tiến hoá từ dạng (Pumpkaboo nhỏ thành Gourgeist nhỏ) giữ nguyên;
    // thành loài có dạng theo món cầm thì mang dạng của món đang cầm (form-rules.js)
    withEvolvedForm(rule) {
      if (!rule || this.data.birthForms || this.data.formOf) return rule;
      // dạng của loài đích (cùng số Pokédex) mang tên ngoại hình: Burmy cái áo cát thành Wormadam áo cát (wormadam_sandy)
      const lookForm = this.look && `${rule.into}_${this.look}`;
      if (lookForm && SPECIES[lookForm]?.dex === SPECIES[rule.into].dex) return { ...rule, into: lookForm };
      const into = findBirthForm(SPECIES[rule.into], this.gender, individualRoll(this.uid + rule.into))
        || findLegalForm(SPECIES, ITEMS, { species: rule.into, item: this.item, moves: this.moves, usedFormItems: this.usedFormItems });
      return into === rule.into ? rule : { ...rule, into };
    }

    // Returns true if learned directly; false if the moveset is full (caller must ask the player).
    tryLearn(moveId) {
      if (this.moves.includes(moveId)) return true;
      if (this.moves.length < CONFIG.MAX_MOVES) {
        this.moves.push(moveId);
        this.syncForm();
        return true;
      }
      return false;
    }

    // Moves this Pokemon has unlocked by level but doesn't currently know.
    learnableMoves() {
      const out = [];
      for (const [lv, m] of fullLearnset(this.baseSpecies)) {
        if (lv <= this.level && !this.moves.includes(m) && !out.includes(m)) out.push(m);
      }
      return out;
    }

    // Moves still to come: [{ level, move }] sorted by level.
    upcomingMoves() {
      const out = [];
      for (const [lv, m] of fullLearnset(this.baseSpecies)) {
        if (lv > this.level && !this.moves.includes(m) && !out.some(o => o.move === m)) out.push({ level: lv, move: m });
      }
      return out.sort((a, b) => a.level - b.level);
    }

    replaceMove(index, moveId) {
      this.moves[index] = moveId;
      this.syncForm();
    }

    // Quên chiêu ở ô index; trả về chiêu vừa quên
    forgetMove(index) {
      const [forgotten] = this.moves.splice(index, 1);
      this.syncForm();
      return forgotten;
    }

    // Evolves into the species id into (one of its evolution branches) and returns moves the new form offers right away: its evolution moves (level 0) and its moves for exactly this level,
    // như game gốc. Chiêu cấp thấp hơn của dạng mới (Gyarados có cả chục chiêu cấp 1–16) không hỏi từng cái, vẫn học lại được ở màn Moves.
    // period: giờ trong ngày lúc tiến hoá (PG.timeOfDay), quyết định màu kem của Alcremie (look-rules.js)
    evolve(into, period) {
      this.look = findEvolvedLook(into, this.look, period, individualRoll(this.uid + into));
      const hpLost = this.maxHp - this.hp;
      // chiêu dạng cũ đã mở tới cấp này thì không hỏi lại (bảng chiêu thật của dạng mới lặp lại gần hết, vẫn học lại được ở màn Moves)
      const unlocked = new Set(fullLearnset(this.species).filter(([lv]) => lv <= this.level).map(([, m]) => m));
      this.species = into;
      this.recalc();
      this.hp = Math.max(1, this.maxHp - hpLost);
      const offers = [];
      for (const [lv, m] of SPECIES[into].learnset) {
        if ((lv === 0 || lv === this.level) && !unlocked.has(m) && !this.moves.includes(m) && !offers.includes(m)) offers.push(m);
      }
      return offers;
    }

    // XP this Pokemon yields when defeated or caught.
    xpYield(trainerBattle) {
      return Math.floor((this.data.exp * this.level) / 7 * (trainerBattle ? 1.5 : 1));
    }

    // The species this one evolved from, if any.
    get prevo() { return PREVO[this.species] || null; }

    // ---------- ngoại hình (look-rules.js) ----------
    // Tên ngoại hình đang hiện (Icy Snow, Heart...), null nếu loài không có ngoại hình
    lookName(now = new Date()) {
      const table = PG.SPECIES_LOOKS[this.species];
      if (!table) return null;
      const look = findLook(PG.SPECIES_LOOKS, this.species, this, now);
      return look ? table.looks[look] : table.base;
    }

    // Cùng chiến đấu ở đất ground (chủ đề sân đấu, battle-fx.js): Burmy thay áo hợp với nơi đó
    wearCloakOf(ground) {
      if (LOOK_RULES[this.species] === 'cloak') this.look = findCloak(ground);
    }

    // Furfrou: thợ tỉa ở Trung tâm Pokémon tỉa lông cho nó được (ui/groomer-ui.js)
    get canBeTrimmed() { return LOOK_RULES[this.species] === 'trim'; }

    // Tỉa lông Furfrou kiểu look lúc now (ms); lông mọc lại sau vài ngày
    trim(look, now) {
      this.look = look;
      this.lookUntil = findTrimEnd(now);
    }

    // Undo an evolution (e.g. an accidental Raichu back to Pikachu). Keeps level, XP and moves.
    devolve() {
      const from = this.prevo;
      if (!from) return false;
      const ratio = this.hp / this.maxHp;
      this.species = from;
      this.recalc();
      this.hp = this.hp <= 0 ? 0 : Math.max(1, Math.round(this.maxHp * ratio));
      return true;
    }

    // Dạng Mega con này hoá được: cầm đúng đá Mega của loài nó, hoặc không có đá mà thân thiết tối đa (tình cảm với người chơi
    // thay cho đá, như trong phim) thì dạng Mega đầu tiên của loài; null nếu không. Tính theo loài gốc nên đang Mega vẫn trả về dạng đó.
    megaForm() {
      const form = this.item && ITEMS[this.item].mega?.[this.baseSpecies];
      if (form) return form;
      return (this.friendship >= MAX_FRIENDSHIP && FIRST_MEGA[this.baseSpecies]) || null;
    }

    // Dạng Nguyên thuỷ khi cầm đúng quả cầu của loài (Blue Orb cho Kyogre, Red Orb cho Groudon): tự hoá khi ra trận (battle-engine.js)
    primalForm() {
      const form = this.item && ITEMS[this.item].primal;
      return form && SPECIES[form].megaFrom === this.baseSpecies ? form : null;
    }

    // Dạng Gigantamax con này hoá được trong trận: có G-Max Factor và loài có dạng G-Max; null nếu không
    gmaxForm() {
      const form = this.baseSpecies + '_gmax';
      return this.gmaxFactor && SPECIES[form] ? form : null;
    }

    // Max Soup cho G-Max Factor: loài có dạng G-Max mà chưa có
    canTakeMaxSoup() { return !this.gmaxFactor && Boolean(GMAX_MOVES[this.baseSpecies]); }

    // Dạng nút Mega trong trận hoá ra: cầm đá Mega thì Mega; không thì Gigantamax nếu có G-Max Factor; còn lại Mega nhờ thân thiết tối đa
    battleGimmickForm() {
      return (this.item && ITEMS[this.item].mega?.[this.baseSpecies]) || this.gmaxForm() || this.megaForm();
    }

    // Đổi sang dạng Mega (hay Nguyên thuỷ, Gigantamax): hệ, chỉ số và hình mới, máu giữ tỉ lệ (Mega cùng HP gốc, Gigantamax máu gấp đôi).
    // inBattle: hoá trong trận thì hết trận trở lại (battleForm, battle-engine.js gọi revertMega); hoá ngoài trận thì giữ và lưu vào save.
    megaEvolve(form = this.megaForm(), inBattle = true) {
      if (!form || this.megaFrom) return false;
      const hpRatio = this.hp / this.maxHp;
      this.megaFrom = this.species;
      this.species = form;
      this.battleForm = inBattle;
      this.recalc();
      this.hp = hpRatio > 0 ? Math.max(1, Math.round(this.maxHp * hpRatio)) : 0;
      return true;
    }

    revertMega() {
      if (!this.megaFrom) return;
      const hpRatio = this.hp / this.maxHp;
      this.species = this.megaFrom;
      this.megaFrom = null;
      this.battleForm = false;
      this.recalc();
      this.hp = hpRatio > 0 ? Math.max(1, Math.round(this.maxHp * hpRatio)) : 0;
    }

    // ---------- dạng đổi được ngoài trận (form-rules.js) ----------
    // Dạng đúng với món đang cầm, chiêu đang biết, Pokémon đang ghép và món đã dùng
    legalForm() {
      return findLegalForm(SPECIES, ITEMS, { species: this.species, item: this.item, moves: this.moves, partner: this.fusedWith?.species, usedFormItems: this.usedFormItems });
    }

    // Đổi sang dạng into cùng họ: hệ, chỉ số và hình mới, máu giữ tỉ lệ như khi quay lại dạng trước tiến hoá. Chiêu của dạng cũ
    // (Overheat của Rotom-Heat) thành chiêu của dạng mới ở cùng ô; trả về chiêu của dạng mới không còn ô để học (người chơi chọn).
    changeForm(into) {
      const oldMoves = this.data.formMoves || [];
      const newMoves = (SPECIES[into].formMoves || []).filter(id => !this.moves.includes(id));
      const hpRatio = this.hp / this.maxHp;
      this.moves = this.moves.map(id => (oldMoves.includes(id) ? newMoves.shift() : id)).filter(Boolean);
      this.species = into;
      this.recalc();
      this.hp = hpRatio > 0 ? Math.max(1, Math.round(this.maxHp * hpRatio)) : 0;
      // về loài gốc mà không còn chiêu nào (Rotom chỉ biết Overheat): như bản gốc, nhớ lại chiêu học theo cấp gần nhất
      if (!this.moves.length) this.moves = this.learnableMoves().slice(-1);
      return newMoves.filter(id => !this.tryLearn(id));
    }

    // Về đúng dạng sau khi đổi món cầm hay chiêu (Arceus bỏ Flame Plate thì về hệ Thường); true nếu dạng đã đổi.
    // Đang Mega thì không đổi: dạng Mega tự về khi hết điều kiện (takeItem trong ui.js, revertMega)
    syncForm() {
      const form = this.megaFrom ? this.species : this.legalForm();
      if (form === this.species) return false;
      this.changeForm(form);
      return true;
    }

    // Các dạng con này đổi sang được bằng món itemId dùng từ túi (đồ quan trọng, mật hoa, Plate); Plate đã dùng rồi thì không dùng lại
    itemForms(itemId) {
      if (this.megaFrom || (ITEMS[itemId]?.remembered && this.usedFormItems.includes(itemId))) return [];
      return listItemForms(SPECIES, ITEMS, this.species, itemId);
    }

    // Dùng món đổi dạng dùng hết (mật hoa, Plate): con này nhớ món đó; gọi trước khi đổi dạng để dạng mới hợp lệ (legalForm)
    rememberFormItem(itemId) {
      if (!this.usedFormItems.includes(itemId)) this.usedFormItems.push(itemId);
    }

    // Các hệ chọn được ngoài trận của Arceus (hệ Thường và hệ của mỗi Plate đã dùng); [] với loài khác
    rememberedForms() {
      return this.megaFrom ? [] : listRememberedForms(SPECIES, ITEMS, this.species, this.usedFormItems) || [];
    }

    // Đồ quan trọng đổi dạng của họ con này (đồ điện cho Rotom, DNA Splicers cho Kyurem), để trang chi tiết hiện nút đổi dạng
    formKeyItems() {
      return [...new Set(listFormFamily(SPECIES, this.species).map(id => SPECIES[id].formItem))].filter(id => ITEMS[id]?.key);
    }

    // Ghép partner vào để thành dạng into (Kyurem + Zekrom thành Kyurem-Black): partner rời đội, nằm trong con này tới khi tách ra.
    // Trả về chiêu của dạng mới không còn ô để học như changeForm
    fuse(partner, into) {
      this.fusedWith = partner;
      return this.changeForm(into);
    }

    // Tách Pokémon đã ghép ra, con này về loài gốc; trả về Pokémon vừa tách để đưa về đội
    unfuse() {
      const partner = this.fusedWith;
      this.fusedWith = null;
      this.changeForm(listFormFamily(SPECIES, this.species)[0]);
      return partner;
    }

    toJSON() {
      // loài có ngoại hình ghi cả dáng gốc (null): thiếu khoá look là save cũ, lần tải sau sẽ tung lại (Unown A thành chữ khác)
      // luôn ghi loài gốc; mega: dạng Mega hoá ngoài trận (dạng hoá trong trận không lưu, kể cả khi lưu giữa trận);
      // fusedWith: Pokémon đang ghép vào, đi cùng con này khi lưu, trao đổi hay đấu với bạn
      // hp: lưu giữa trận lúc đang Gigantamax thì ghi máu của dáng thường
      return { uid: this.uid, species: this.baseSpecies, mega: this.megaFrom && !this.battleForm ? this.species : undefined, level: this.level, xp: this.xp, hp: this.data.gmax ? Math.ceil(this.hp / DYNAMAX_HP_MULT) : this.hp, moves: this.moves, nickname: this.nickname, item: this.item, ivs: this.ivs, evs: this.evs, friendship: this.friendship, careAt: this.careAt, nature: this.nature, gender: this.gender, shiny: this.shiny, gmaxFactor: this.gmaxFactor || undefined, look: findLookTable(PG.SPECIES_LOOKS, this.baseSpecies) ? this.look : undefined, lookUntil: this.lookUntil || undefined, status: this.status, ball: this.ball, fusedWith: this.fusedWith ? this.fusedWith.toJSON() : undefined, usedFormItems: this.usedFormItems.length ? this.usedFormItems : undefined, battleWins: this.battleWins || undefined };
    }

    static fromJSON(o) {
      // save cũ chưa có shiny thì giữ màu thường, không tung lại; Meowstic cái của save cũ thành dạng cái (cùng chỉ số, có bảng chiêu riêng)
      const species = (o.gender === 'female' && SPECIES[o.species]?.femaleForm) || o.species;
      return new Pokemon(species, o.level, { shiny: false, ...o });
    }
  }

  function moveInfo(id) { return MOVES[id]; }

  const LOCAL_SPRITE_BASE =
    `${import.meta.env.BASE_URL}assets/sprites/pokemon/`;

  const VARIANT_SPRITE_BASE = `${import.meta.env.BASE_URL}assets/sprites/pokemon-variants/`;

  const MEGA_SPRITE_BASE = `${import.meta.env.BASE_URL}assets/sprites/pokemon-mega/`;

  // Thư mục sheet của loài (hoặc biến thể của nó): dạng Mega nằm thư mục riêng (tools/import-mega-forms.mjs), bản shiny là thư mục con
  function spriteDir(speciesId, variant) {
    if (SPECIES[speciesId].megaFrom) return `${MEGA_SPRITE_BASE}${speciesId}/${variant ? variant + '/' : ''}`;
    return variant ? `${VARIANT_SPRITE_BASE}${speciesId}/${variant}/` : `${LOCAL_SPRITE_BASE}${speciesId}/`;
  }

  // Loài không có sheet PMD (roster.js không có sprite) chỉ có ảnh Gen 5 thường và shiny (tools/import-pokemon-portraits.mjs)
  const GEN5_ONLY_VARIANTS = { shiny: true };

  // Ngoại hình đang hiện (look-rules.js) của con mon khi mang hình loài speciesId; null là dáng gốc
  function currentLook(speciesId, mon) {
    return mon && PG.SPECIES_LOOKS[speciesId] ? findLook(PG.SPECIES_LOOKS, speciesId, mon, new Date()) : null;
  }

  // Biến thể ngoại hình (sprite-variants.js) của con mon khi mang hình loài speciesId; null: sprite thường.
  // Ngoại hình (Unown B, Vivillon Polar) đứng trước, mọi ngoại hình đều có ảnh Gen 5 thường và shiny (tools/import-pokemon-portraits.mjs);
  // rồi cái-shiny, dáng cái, màu shiny. Nhận cả loài khác loài của mon để màn tiến hoá vẽ đúng hình loài mới.
  function spriteVariant(speciesId, mon) {
    const look = currentLook(speciesId, mon);
    if (look) return mon.shiny ? `${look}-shiny` : look;
    const variants = PG.SPRITE_VARIANTS[speciesId] || (!SPECIES[speciesId].sprite && GEN5_ONLY_VARIANTS);
    if (!mon || !variants) return null;
    const female = mon.gender === 'female';
    return [female && mon.shiny && 'female-shiny', female && 'female', mon.shiny && 'shiny'].find(variant => variant && variants[variant]) || null;
  }

  // Biến thể ngoại hình để vẽ hành động anim của con mon mang hình loài speciesId, kèm metadata sprite của nó;
  // biến thể thiếu hành động đó (Raichu cái không có Faint) thì vẽ sprite thường. Ngoại hình chưa có sheet PMD (Furfrou tỉa lông) thì
  // sprite null: vẽ bằng ảnh Gen 5 của nó như loài chưa có sheet, trừ loài ngoài trận vẫn mang dáng gốc (Minior khoác vỏ)
  function spriteForAnim(speciesId, anim, mon) {
    const variant = spriteVariant(speciesId, mon), sprite = variant && PG.SPRITE_VARIANTS[speciesId]?.[variant]; // loài chỉ có ảnh Gen 5: không có sheet biến thể
    if (sprite && sprite[anim]) return { variant, sprite };
    if (currentLook(speciesId, mon) && PG.SPECIES_LOOKS[speciesId].onMap !== false) return { variant, sprite: null };
    return { variant: null, sprite: SPECIES[speciesId].sprite };
  }

  // Still icon for the UI (first idle frame). The animated sheets are drawn on the canvas by PG.drawMon.
  // mon (tuỳ chọn): con Pokémon cụ thể, để hiện đúng ngoại hình của nó
  function spriteUrl(speciesId, mon) {
    const variant = spriteVariant(speciesId, mon);
    // không có sheet PMD (loài, hay ngoại hình như Furfrou tỉa lông) nên không có icon riêng
    if (!SPECIES[speciesId].sprite || (variant && !PG.SPRITE_VARIANTS[speciesId]?.[variant])) return portraitUrl(speciesId, mon);
    return spriteDir(speciesId, variant) + 'icon.png';
  }

  // Ảnh chân dung cho thẻ trận đấu, đội hình và Pokédex (sprite Gen 5 trong Pokédex Showdown, nét hơn icon),
  // tạo bằng tools/import-pokemon-portraits.mjs. mon (tuỳ chọn): con cụ thể, để hiện đúng ngoại hình như spriteUrl.
  function portraitUrl(speciesId, mon) {
    const variant = spriteVariant(speciesId, mon);
    return `${import.meta.env.BASE_URL}assets/portraits/${speciesId}${variant ? '-' + variant : ''}.png`;
  }

  // Sprite cache with local placeholder fallback. anim: one of the sheets in SPECIES[id].sprite (idle, walk, attack...).
  // variant (tuỳ chọn): biến thể ngoại hình có sheet này (sprite-variants.js)
  const spriteCache = {};

  function getSprite(speciesId, anim, variant) {
    const key = speciesId + ':' + anim + ':' + (variant || '');

    if (!spriteCache[key]) {
      const img = new Image();

      const entry = {
        img,
        ok: false,
        failed: false
      };

      img.onload = () => {
        entry.ok = true;
      };

      // Missing local sprite: use existing game placeholder.
      img.onerror = () => {
        entry.failed = true;
      };

      img.src = spriteDir(speciesId, variant) + anim + '.png';

      spriteCache[key] = entry;
    }

    return spriteCache[key];
  }

  PG.Pokemon = Pokemon;
  PG.NATURES = NATURES;
  PG.STAT_KEYS = STAT_KEYS;
  PG.MAX_IV = MAX_IV;
  PG.calcStat = calculateStat;
  PG.calcHp = calculateHp;
  PG.MAX_EV_TOTAL = MAX_EV_TOTAL;
  PG.countEvs = countEvs;
  PG.ivPercent = calculateIvPercent;
  PG.MAX_FRIENDSHIP = MAX_FRIENDSHIP;
  PG.FRIENDSHIP_GAINS = FRIENDSHIP_GAINS;
  PG.fullLearnset = fullLearnset;
  PG.xpForLevel = xpForLevel;
  PG.moveInfo = moveInfo;
  PG.spriteUrl = spriteUrl;
  PG.spriteVariant = spriteVariant;
  PG.spriteForAnim = spriteForAnim;
  PG.portraitUrl = portraitUrl;
  PG.getSprite = getSprite;
})();
