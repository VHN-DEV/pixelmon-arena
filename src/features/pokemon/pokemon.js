// Pokemon instances: stats, experience, levelling, move learning, evolution.
(function () {
  const { CONFIG, SPECIES, MOVES } = PG;

  // species -> the species it evolved from (for inheriting learnsets)
  const PREVO = {};
  for (const [id, s] of Object.entries(SPECIES)) {
    if (s.evolves) PREVO[s.evolves.into] = id;
  }

  // Learnset including every pre-evolution's moves, so an evolved Pokemon keeps learning its line's moves.
  function fullLearnset(speciesId) {
    const chain = [];
    for (let id = speciesId; id; id = PREVO[id]) chain.unshift(id);
    const out = [];
    for (const id of chain) out.push(...SPECIES[id].learnset);
    return out;
  }

  function xpForLevel(level) {
    return Math.floor(0.8 * level * level * level);
  }

  // Công thức của game gốc (chưa có điểm rèn luyện EV): IV cộng vào gấp đôi chỉ số gốc của loài
  function calcStat(base, level, iv) {
    return Math.floor(((2 * base + iv) * level) / 100) + 5;
  }

  function calcHp(base, level, iv) {
    return Math.floor(((2 * base + iv) * level) / 100) + level + 10;
  }

  // IV: mỗi cá thể nhận ngẫu nhiên 0–31 cho từng chỉ số lúc sinh ra và giữ suốt đời (kể cả khi tiến hoá)
  const MAX_IV = 31;
  const STAT_KEYS = ['hp', 'atk', 'def', 'spd'];

  function createIvs(savedIvs = {}) {
    const ivs = {};
    for (const stat of STAT_KEYS) {
      const saved = savedIvs[stat];
      const isValid = Number.isInteger(saved) && saved >= 0 && saved <= MAX_IV;
      ivs[stat] = isValid ? saved : Math.floor(Math.random() * (MAX_IV + 1));
    }
    return ivs;
  }

  // Tính cách: tăng 10% một chỉ số, giảm 10% một chỉ số khác, HP không đổi. Chỉ giữ những tính cách
  // của bản gốc mà cả hai chỉ số đều có trong game (Công, Thủ, Tốc); ba tính cách trung tính không đổi gì.
  const NATURES = {
    hardy: { name: 'Hardy' },
    docile: { name: 'Docile' },
    serious: { name: 'Serious' },
    lonely: { name: 'Lonely', up: 'atk', down: 'def' },
    brave: { name: 'Brave', up: 'atk', down: 'spd' },
    bold: { name: 'Bold', up: 'def', down: 'atk' },
    relaxed: { name: 'Relaxed', up: 'def', down: 'spd' },
    timid: { name: 'Timid', up: 'spd', down: 'atk' },
    hasty: { name: 'Hasty', up: 'spd', down: 'def' },
  };
  // Trạng thái như trong phim: trúng độc và bỏng ở lại sau trận tới khi được chữa, đóng băng tan khi hết trận (battle-engine.js)
  const STATUSES = ['poison', 'burn', 'freeze'];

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

  let uidCounter = Date.now();

  class Pokemon {
    constructor(speciesId, level, opts = {}) {
      this.uid = opts.uid || 'p' + (uidCounter++).toString(36);
      this.species = speciesId;
      this.level = level;
      this.xp = opts.xp !== undefined ? opts.xp : xpForLevel(level);
      this.nickname = opts.nickname || null;
      this.item = opts.item || null;
      this.noEvolve = !!opts.noEvolve; // evolution switched off by the player (like holding an Everstone)
      // save cũ chưa có IV/tính cách: tung ngẫu nhiên một lần, lần lưu sau sẽ giữ lại
      this.ivs = createIvs(opts.ivs);
      this.nature = NATURES[opts.nature] ? opts.nature : pickRandomNature();
      this.status = STATUSES.includes(opts.status) ? opts.status : null;
      if (opts.moves) {
        this.moves = opts.moves.slice(0, CONFIG.MAX_MOVES);
      } else {
        const known = [];
        for (const [lv, m] of fullLearnset(speciesId)) {
          if (lv <= level && !known.includes(m)) known.push(m);
        }
        this.moves = known.slice(-CONFIG.MAX_MOVES);
      }
      this.recalc();
      this.hp = opts.hp !== undefined ? Math.min(opts.hp, this.maxHp) : this.maxHp;
    }

    get data() { return SPECIES[this.species]; }
    get name() { return this.nickname || this.data.name; }
    get types() { return this.data.types; }
    get fainted() { return this.hp <= 0; }

    recalc() {
      const b = this.data.base;
      const mult = this.data.legendary ? CONFIG.LEGENDARY_STAT_MULT : 1;
      this.maxHp = Math.floor(calcHp(b.hp, this.level, this.ivs.hp) * mult);
      for (const stat of ['atk', 'def', 'spd']) {
        const withNature = Math.floor(calcStat(b[stat], this.level, this.ivs[stat]) * getNatureMultiplier(this.nature, stat));
        this[stat] = Math.floor(withNature * mult);
      }
    }

    // hồi đầy máu ở Trung tâm/gym cũng chữa luôn trạng thái
    heal() { this.hp = this.maxHp; this.status = null; }

    xpToNext() { return xpForLevel(this.level + 1) - this.xp; }
    xpProgress() {
      const lo = xpForLevel(this.level), hi = xpForLevel(this.level + 1);
      return Math.max(0, Math.min(1, (this.xp - lo) / (hi - lo)));
    }

    // Adds XP and returns a list of events: {type:'level', level}, {type:'learn', move}, {type:'evolve', into}.
    // 'learn' events for a full moveset must be resolved by the player (replace or discard).
    gainXp(amount) {
      const events = [];
      if (this.level >= 100) return events;
      this.xp += amount;
      while (this.level < 100 && this.xp >= xpForLevel(this.level + 1)) {
        const oldMax = this.maxHp;
        const wasFainted = this.fainted;
        this.level++;
        this.recalc();
        // Levelling up doesn't revive a fainted Pokémon.
        if (!wasFainted) this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - oldMax));
        events.push({ type: 'level', level: this.level });
        for (const [lv, m] of fullLearnset(this.species)) {
          if (lv === this.level && !this.moves.includes(m)) events.push({ type: 'learn', move: m });
        }
        const evo = this.data.evolves;
        if (evo && !this.noEvolve && this.level >= evo.level && !events.some(e => e.type === 'evolve')) {
          events.push({ type: 'evolve', into: evo.into });
        }
      }
      return events;
    }

    // Returns true if learned directly; false if the moveset is full (caller must ask the player).
    tryLearn(moveId) {
      if (this.moves.includes(moveId)) return true;
      if (this.moves.length < CONFIG.MAX_MOVES) {
        this.moves.push(moveId);
        return true;
      }
      return false;
    }

    // Moves this Pokemon has unlocked by level but doesn't currently know.
    learnableMoves() {
      const out = [];
      for (const [lv, m] of fullLearnset(this.species)) {
        if (lv <= this.level && !this.moves.includes(m) && !out.includes(m)) out.push(m);
      }
      return out;
    }

    // Moves still to come: [{ level, move }] sorted by level.
    upcomingMoves() {
      const out = [];
      for (const [lv, m] of fullLearnset(this.species)) {
        if (lv > this.level && !this.moves.includes(m) && !out.some(o => o.move === m)) out.push({ level: lv, move: m });
      }
      return out.sort((a, b) => a.level - b.level);
    }

    replaceMove(index, moveId) {
      this.moves[index] = moveId;
    }

    // Evolves and returns moves the new form offers right away (anything in its learnset up to the current level).
    evolve() {
      const into = this.data.evolves.into;
      const hpLost = this.maxHp - this.hp;
      this.species = into;
      this.recalc();
      this.hp = Math.max(1, this.maxHp - hpLost);
      const offers = [];
      // Offer every move the new form knows by now, including ones missed by postponing evolution.
      for (const [lv, m] of SPECIES[into].learnset) {
        if (lv <= this.level && !this.moves.includes(m) && !offers.includes(m)) offers.push(m);
      }
      return offers;
    }

    // XP this Pokemon yields when defeated or caught.
    xpYield(trainerBattle) {
      return Math.floor((this.data.exp * this.level) / 7 * (trainerBattle ? 1.5 : 1));
    }

    // The species this one evolved from, if any.
    get prevo() { return PREVO[this.species] || null; }

    // Undo an evolution (e.g. an accidental Raichu back to Pikachu). Keeps level, XP and moves,
    // and switches evolution off so it isn't offered again on the next level-up.
    devolve() {
      const from = this.prevo;
      if (!from) return false;
      const ratio = this.hp / this.maxHp;
      this.species = from;
      this.recalc();
      this.hp = this.hp <= 0 ? 0 : Math.max(1, Math.round(this.maxHp * ratio));
      this.noEvolve = true;
      return true;
    }

    toJSON() {
      return { uid: this.uid, species: this.species, level: this.level, xp: this.xp, hp: this.hp, moves: this.moves, nickname: this.nickname, item: this.item, noEvolve: this.noEvolve, ivs: this.ivs, nature: this.nature, status: this.status };
    }

    static fromJSON(o) {
      return new Pokemon(o.species, o.level, o);
    }
  }

  function moveInfo(id) { return MOVES[id]; }

  const LOCAL_SPRITE_BASE =
    `${import.meta.env.BASE_URL}assets/sprites/pokemon/`;

  // Still icon for the UI (first idle frame). The animated sheets are drawn on the canvas by PG.drawMon.
  function spriteUrl(speciesId) {
    return `${LOCAL_SPRITE_BASE}${speciesId}/icon.png`;
  }

  // Ảnh chân dung cho thẻ trận đấu (sprite Gen 5 trong Pokédex Showdown, nét hơn icon), tạo bằng tools/import-pokemon-portraits.mjs.
  function portraitUrl(speciesId) {
    return `${import.meta.env.BASE_URL}assets/portraits/${speciesId}.png`;
  }

  // Sprite cache with local placeholder fallback. anim: one of the sheets in SPECIES[id].sprite (idle, walk, attack...).
  const spriteCache = {};

  function getSprite(speciesId, anim) {
    const key = speciesId + ':' + anim;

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

      img.src = `${LOCAL_SPRITE_BASE}${speciesId}/${anim}.png`;

      spriteCache[key] = entry;
    }

    return spriteCache[key];
  }

  PG.Pokemon = Pokemon;
  PG.NATURES = NATURES;
  PG.MAX_IV = MAX_IV;
  PG.fullLearnset = fullLearnset;
  PG.xpForLevel = xpForLevel;
  PG.moveInfo = moveInfo;
  PG.spriteUrl = spriteUrl;
  PG.portraitUrl = portraitUrl;
  PG.getSprite = getSprite;
})();
