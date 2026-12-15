// Trứng, lồng ấp và nhà trẻ trong save (PG.Eggs). Luật (thời gian ấp, loại lồng, IV, ghép cặp) ở egg-rules.js,
// giao diện ở ui/egg-ui.js, quầy nhà trẻ trong Trung tâm Pokémon ở world/interior.js.
// Trạng thái trong game.state:
//   - items.mystery_egg: Mystery Egg trong túi (mua ở Poké Mart, phần thưởng trận); loài chỉ được bốc lúc đặt vào lồng
//   - eggs: [{ species, ivs, nature? }] trứng nhà trẻ đang chờ ấp (nature: tính cách truyền qua Everstone)
//   - incubators: [{ type, uses, expiresAt, egg, dailyDate }] lồng đã lắp (type: khoá của INCUBATOR_TYPES);
//     egg: { species, ivs, nature?, startedAt, hatchAt }; dailyDate: ngày lồng Daily Adventure tặng quả trứng gần nhất
//   - items.egg_incubator / super_incubator / timed_incubator: lồng mới mua chưa lắp
//   - daycare: { parents: [Pokemon], eggAt, levelsAtDeposit } nhà trẻ của vùng đang ở (mỗi vùng một nhà trẻ, như đội và Box);
//     levelsAtDeposit: cấp lúc gửi của từng con, để báo nó đã lớn thêm mấy cấp
// Thời gian là Date.now() để trứng vẫn ấp khi tắt game.
import {
  INCUBATOR_TYPES, DAYCARE_EGG_MS, DAYCARE_CAPACITY, DAYCARE_EXP_PER_STEP, HATCH_LEVEL, EGG_REWARD_CHANCE, INHERITED_IV_COUNT, DESTINY_KNOT_IV_COUNT,
  createEggIvs, canBreed, findBaseSpecies, listMysteryEggSpecies, getHatchDurationMs, addDaycareMove,
} from './egg-rules.js';

(function () {
  const { SPECIES, EGG_GROUPS, ITEMS } = PG;
  const MYSTERY_EGG = 'mystery_egg';
  const DAY_MS = 24 * 60 * 60 * 1000;
  // lồng có sẵn từ đầu: mỗi loại không bán ở Poké Mart một cái
  const BUILT_IN_TYPES = Object.keys(INCUBATOR_TYPES).filter((type) => !INCUBATOR_TYPES[type].item);

  // Bán ở Poké Mart, nằm ở ngăn Items của túi; dùng ở màn Trứng trong Menu chứ không dùng thẳng từ túi.
  // Icon: public/assets/items/<id>.png (tools/import-item-icons.mjs)
  ITEMS[MYSTERY_EGG] = { name: 'Mystery Egg', pocket: 'items', price: 5000,
    desc: PG.t('A random Pokémon is inside. Put it in an incubator from Eggs in the Menu: it hatches at Lv 1 with at least 3 perfect IVs.') };
  ITEMS[INCUBATOR_TYPES.basic.item] = { name: 'Egg Incubator', pocket: 'items', price: 2000,
    desc: PG.t('An extra incubator, so more Eggs can hatch at the same time. It breaks after {count} Eggs.', { count: INCUBATOR_TYPES.basic.uses }) };
  ITEMS[INCUBATOR_TYPES.super.item] = { name: 'Super Incubator', pocket: 'items', price: 4000,
    desc: PG.t('Hatches Eggs {speed}× faster than other incubators. It breaks after {count} Eggs.', { speed: INCUBATOR_TYPES.super.speed, count: INCUBATOR_TYPES.super.uses }) };
  ITEMS[INCUBATOR_TYPES.timed.item] = { name: 'Timed Incubator', pocket: 'items', price: 8000,
    desc: PG.t('Hatch as many Eggs as you like for {days} days after you set it up. Then it expires.', { days: INCUBATOR_TYPES.timed.lifetimeMs / DAY_MS }) };

  // loài -> loài nó tiến hoá từ, để trứng nhà trẻ nở ra dạng đầu của dòng mẹ
  const prevoOf = {};
  for (const [id, species] of Object.entries(SPECIES)) {
    for (const evolution of species.evolutions || []) prevoOf[evolution.into] = id;
  }
  const mysteryEggSpecies = listMysteryEggSpecies(SPECIES);

  // Save có thể là bản từ máy khác (cloud): chỉ nhận trứng của loài còn trong game; IV sai thì Pokemon tự tung lại
  function isKnownEgg(egg) {
    return Boolean(egg) && Object.hasOwn(SPECIES, egg.species) && Boolean(egg.ivs) && typeof egg.ivs === 'object';
  }

  function createMysteryEgg() {
    const species = mysteryEggSpecies[Math.floor(Math.random() * mysteryEggSpecies.length)];
    return { species, ivs: createEggIvs() };
  }

  function createSlot(type, now) {
    const { uses, lifetimeMs } = INCUBATOR_TYPES[type];
    return { type, uses, expiresAt: lifetimeMs ? now + lifetimeMs : null, egg: null, dailyDate: null };
  }

  function isExpired(slot, now) {
    return slot.expiresAt !== null && slot.expiresAt <= now;
  }

  function placeEgg(slot, egg, now) {
    slot.egg = { species: egg.species, ivs: egg.ivs, nature: egg.nature, startedAt: now, hatchAt: now + getHatchDurationMs(SPECIES[egg.species].base, INCUBATOR_TYPES[slot.type].speed) };
  }

  // ngày theo giờ máy của người chơi: lồng Daily Adventure tặng trứng mới khi sang ngày
  function localDate(now) {
    return new Date(now).toDateString();
  }

  const Eggs = {
    // tỉ lệ được Mystery Egg khi thắng lại Thủ lĩnh Gym / thắng trận xếp hạng (bootstrap.js)
    rewardChance: EGG_REWARD_CHANCE,

    createIncubators() {
      return BUILT_IN_TYPES.map((type) => createSlot(type, 0));
    },

    createDaycare() {
      return { parents: [], eggAt: null, levelsAtDeposit: [] };
    },

    readEggs(saved) {
      return Array.isArray(saved) ? saved.filter(isKnownEgg) : [];
    },

    // Bỏ lồng không hợp lệ hoặc đã hết lượt; thiếu lồng có sẵn nào thì thêm lại
    readIncubators(saved) {
      const incubators = (Array.isArray(saved) ? saved : [])
        .filter((slot) => slot && Object.hasOwn(INCUBATOR_TYPES, slot.type) && (slot.uses === null || (Number.isInteger(slot.uses) && slot.uses > 0)))
        .map((slot) => ({
          type: slot.type,
          uses: slot.uses,
          expiresAt: Number.isFinite(slot.expiresAt) ? slot.expiresAt : null,
          egg: isKnownEgg(slot.egg) && Number.isFinite(slot.egg.startedAt) && Number.isFinite(slot.egg.hatchAt) ? slot.egg : null,
          dailyDate: typeof slot.dailyDate === 'string' ? slot.dailyDate : null,
        }));
      const missing = BUILT_IN_TYPES.filter((type) => !incubators.some((slot) => slot.type === type));
      return [...missing.map((type) => createSlot(type, 0)), ...incubators];
    },

    readDaycare(saved) {
      const savedLevels = saved && Array.isArray(saved.levelsAtDeposit) ? saved.levelsAtDeposit : [];
      const kept = (saved && Array.isArray(saved.parents) ? saved.parents : [])
        .map((mon, i) => ({ mon, levelAtDeposit: savedLevels[i] }))
        .filter(({ mon }) => mon && Object.hasOwn(SPECIES, mon.species))
        .slice(0, DAYCARE_CAPACITY);
      const parents = kept.map(({ mon }) => PG.Pokemon.fromJSON(mon));
      // save cũ chưa có cấp lúc gửi: tính từ cấp bây giờ
      const levelsAtDeposit = kept.map(({ levelAtDeposit }, i) => (Number.isInteger(levelAtDeposit) && levelAtDeposit <= parents[i].level ? levelAtDeposit : parents[i].level));
      return { parents, eggAt: saved && Number.isFinite(saved.eggAt) ? saved.eggAt : null, levelsAtDeposit };
    },

    addMysteryEgg(state) {
      state.items[MYSTERY_EGG] = (state.items[MYSTERY_EGG] || 0) + 1;
    },

    // thời gian ấp của một quả trứng trong lồng thường, để báo trước cho người chơi
    hatchDurationMs(egg) {
      return getHatchDurationMs(SPECIES[egg.species].base);
    },

    // Lồng còn trống để người chơi đặt trứng vào (không tính lồng Daily Adventure và lồng đã hết hạn)
    isSlotOpen(slot, now) {
      return !slot.egg && !INCUBATOR_TYPES[slot.type].isDaily && !isExpired(slot, now);
    },

    isExpired,

    // Lắp một lồng mới mua trong túi
    setUpIncubator(state, type, now) {
      const item = INCUBATOR_TYPES[type] && INCUBATOR_TYPES[type].item;
      if (!item || !state.items[item]) return false;
      state.items[item]--;
      state.incubators.push(createSlot(type, now));
      return true;
    },

    // Đặt một quả trứng vào lồng slotIndex: eggIndex là vị trí trong state.eggs, null là mở một Mystery Egg trong túi
    incubate(state, eggIndex, slotIndex, now) {
      const slot = state.incubators[slotIndex];
      if (!slot || !this.isSlotOpen(slot, now)) return false;
      let egg = null;
      if (eggIndex === null) {
        if (!state.items[MYSTERY_EGG]) return false;
        state.items[MYSTERY_EGG]--;
        egg = createMysteryEgg();
      } else {
        egg = state.eggs.splice(eggIndex, 1)[0];
        if (!egg) return false;
      }
      placeEgg(slot, egg, now);
      return true;
    },

    // Gọi định kỳ: bỏ lồng hết hạn đang trống; sang ngày mới thì lồng Daily Adventure tự ấp một quả trứng tặng.
    // Trả về true nếu vừa có quả trứng tặng (để báo cho người chơi).
    refreshIncubators(state, now) {
      state.incubators = state.incubators.filter((slot) => slot.egg || !isExpired(slot, now));
      const today = localDate(now);
      const daily = state.incubators.find((slot) => INCUBATOR_TYPES[slot.type].isDaily);
      if (!daily || daily.egg || daily.dailyDate === today) return false;
      placeEgg(daily, createMysteryEgg(), now);
      daily.dailyDate = today;
      return true;
    },

    // Vị trí lồng có trứng đã ấp xong, -1 nếu chưa có
    findReadyIncubator(state, now) {
      return state.incubators.findIndex((slot) => slot.egg && slot.egg.hatchAt <= now);
    },

    // Nở trứng ở lồng thứ index, trả về Pokémon mới (người gọi cho vào đội hoặc Box).
    // Lồng có số lượt mất một lượt; hết lượt hoặc đã hết hạn thì bỏ.
    hatch(state, index, now) {
      const slot = state.incubators[index];
      const egg = slot.egg;
      slot.egg = null;
      if (slot.uses !== null) slot.uses--;
      if (slot.uses === 0 || isExpired(slot, now)) state.incubators.splice(index, 1);
      return new PG.Pokemon(egg.species, HATCH_LEVEL, { ivs: egg.ivs, nature: egg.nature, shinyCharm: Boolean(state.items.shiny_charm) });
    },

    // ---------- nhà trẻ ----------
    canDaycareBreed(daycare) {
      return canBreed(daycare.parents[0], daycare.parents[1], EGG_GROUPS);
    },

    // Thời gian nhà trẻ tìm ra một quả trứng: người chơi có Oval Charm thì ngắn hơn (key-items.js)
    daycareEggDelay(state) {
      return state.items.oval_charm ? DAYCARE_EGG_MS * ITEMS.oval_charm.eggTimeFactor : DAYCARE_EGG_MS;
    },

    // Gửi một Pokémon (người gọi đã bỏ nó ra khỏi đội / Box). Đủ hai con hợp nhau thì bắt đầu đếm giờ tới quả trứng đầu.
    // eggDelay: daycareEggDelay của người chơi
    depositInDaycare(daycare, mon, now, eggDelay) {
      // rời người chơi thì dạng Mega hoá ngoài trận trở lại dạng thường (nhóm trứng và loài của trứng tính theo loài gốc)
      mon.revertMega();
      daycare.parents.push(mon);
      daycare.levelsAtDeposit.push(mon.level);
      daycare.eggAt = this.canDaycareBreed(daycare) ? now + eggDelay : null;
    },

    // Một bước chân của người chơi: nhà trẻ nuôi các con ở đó lớn thêm như game gốc (thế hệ 2–7). Lên cấp thì tự học chiêu của cấp đó,
    // đủ chiêu thì quên chiêu cũ nhất (addDaycareMove); không tiến hoá khi còn ở nhà trẻ, nhận về rồi lên cấp tiếp mới tiến hoá
    raiseDaycare(daycare) {
      for (const mon of daycare.parents) {
        for (const event of mon.gainXp(DAYCARE_EXP_PER_STEP)) {
          if (event.type !== 'learn') continue;
          mon.moves = addDaycareMove(mon.moves, event.move, PG.CONFIG.MAX_MOVES);
          mon.syncForm();
        }
      }
    },

    // Nhận lại một Pokémon, khoẻ mạnh như được chăm sóc ở nhà trẻ. Chỉ còn một con thì thôi đếm giờ.
    withdrawFromDaycare(daycare, index) {
      const [mon] = daycare.parents.splice(index, 1);
      daycare.levelsAtDeposit.splice(index, 1);
      daycare.eggAt = null;
      mon.heal();
      return mon;
    },

    isDaycareEggReady(daycare, now) {
      return daycare.eggAt !== null && daycare.eggAt <= now;
    },

    // Nhận trứng nhà trẻ: con là dạng đầu của dòng mẹ, thừa hưởng IV của bố mẹ. Đếm giờ lại cho quả sau.
    // Như game gốc: bố hoặc mẹ cầm Destiny Knot thì truyền 5 chỉ số IV thay vì 3; cầm Everstone thì con mang tính cách
    // của con đó (cả hai cùng cầm thì lấy ngẫu nhiên một). Tính cách sai hay thiếu thì Pokemon tự tung lại lúc nở.
    collectDaycareEgg(state, now) {
      const daycare = state.daycare;
      if (!this.isDaycareEggReady(daycare, now)) return false;
      const mother = daycare.parents.find((mon) => mon.gender === 'female');
      const hasDestinyKnot = daycare.parents.some((mon) => mon.item === 'destiny_knot');
      const ivs = createEggIvs(daycare.parents.map((mon) => mon.ivs), Math.random, hasDestinyKnot ? DESTINY_KNOT_IV_COUNT : INHERITED_IV_COUNT);
      // mẹ là dạng chọn lúc sinh ra (Gourgeist nhỏ, Meowstic cái): trứng của loài gốc, con nở ra tự chọn dạng của nó
      const egg = { species: findBaseSpecies(SPECIES[mother.species].formOf || mother.species, prevoOf), ivs };
      const everstoneParents = daycare.parents.filter((mon) => mon.item === 'everstone');
      if (everstoneParents.length) egg.nature = everstoneParents[Math.floor(Math.random() * everstoneParents.length)].nature;
      state.eggs.push(egg);
      daycare.eggAt = now + this.daycareEggDelay(state);
      return true;
    },
  };

  PG.Eggs = Eggs;
})();
