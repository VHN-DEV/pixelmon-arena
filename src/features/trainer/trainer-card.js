// Thẻ huấn luyện viên: số liệu tổng hợp từ bản lưu và các khung avatar mở theo thành tích.
// Bộ đếm (số trận, trận thắng, bóng đã ném...) do bootstrap.js tăng; ở đây chỉ đọc và tính.
(function () {
  const { SPECIES } = PG;

  // Bộ ba huyền thoại cho khung thu thập: phải bắt đủ cả ba loài (dạng vùng như Articuno Galar không tính)
  const LEGENDARY_BIRDS = ['articuno', 'zapdos', 'moltres'];
  const LEGENDARY_BEASTS = ['raikou', 'entei', 'suicune'];
  const countCaught = (s, ids) => ids.filter(id => s.caught.includes(id)).length;
  // Khung rank: mở khi bậc cao nhất từng đạt (mọi mùa) tới Rank 1 của loại bóng đó; tiến độ tính bằng số bậc đã leo
  const rankFrame = (ball, ballName, isSingleRank) => ({
    id: `rank_${ball}`, group: 'rank',
    name: PG.t('{ball} Rank', { ball: ballName }),
    desc: PG.t('Reach {rank} in ranked battles.', { rank: isSingleRank ? PG.t('{ball} Rank', { ball: ballName }) : PG.t('{ball} Rank {level}', { ball: ballName, level: 1 }) }),
    goal: (r) => [r.rankTier, PG.Ranked.tiers.findIndex(tier => tier.ball === ball)],
  });

  // Loài hoá Mega được (dạng Nguyên thuỷ không tính), cho khung Mega
  const MEGA_CAPABLE_SPECIES = new Set(Object.values(PG.MEGA_FORMS).filter(form => !form.primal).map(form => form.megaFrom));
  // Pokémon baby (Pichu, Togepi...), cho khung Nhà trẻ
  const BABY_SPECIES = ['pichu', 'cleffa', 'igglybuff', 'togepi', 'tyrogue', 'smoochum', 'elekid', 'magby', 'azurill', 'wynaut',
    'budew', 'chingling', 'bonsly', 'mime_jr', 'happiny', 'munchlax', 'riolu', 'mantyke', 'toxel'];
  const BABIES_NEEDED = 10;
  const WORMADAM_FORMS = ['wormadam', 'wormadam_sandy', 'wormadam_trash'];
  const GENESECT_FORMS = ['genesect', 'genesect_douse', 'genesect_shock', 'genesect_burn', 'genesect_chill'];
  // Huy hiệu của mọi vùng (Kanto 8, Johto 16)
  const ALL_BADGES = Object.values(PG.REGIONS).reduce((sum, region) => sum + region.gyms.length, 0);
  const KANTO = 1;
  const JOHTO = 2;
  // Gym của Giovanni (trùm Team Rocket) là gym Viridian, gym hệ Nước của Misty là gym Cerulean
  const GIOVANNI_GYM = 'viridian';
  const MISTY_GYM = 'cerulean';

  // Số hệ có trong game (18), cho khung Cầu vồng
  const TYPE_COUNT = new Set(Object.values(SPECIES).flatMap(species => species.types)).size;

  // "A, B và C" theo tên loài trong game
  const speciesList = (ids) => {
    const names = ids.map(id => SPECIES[id].name);
    if (names.length === 1) return names[0];
    return PG.t('{list} and {last}', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
  };
  const catchAll = (ids) => ({ desc: PG.t('Catch {pokemon}.', { pokemon: speciesList(ids) }), goal: (r, s) => [countCaught(s, ids), ids.length] });

  // Khung pixel: hình vẽ do module khung của tác giả game tạo (tools/import-pixel-frames.mjs, CSS ở public/assets/frames/<pixel>.css).
  // Khung gốc mở bằng tính năng game này chưa có (Tháp Chiến đấu, Xưởng kẹo, Casino...) đổi sang thành tích trận đấu và bắt Pokémon cùng chủ đề.
  function createPixelFrames() {
    const frame = (pixel, group, name, unlock) => ({ id: `pixel_${pixel.replace('-', '_')}`, pixel, group, name, ...unlock });
    const reach = (desc, goal) => ({ desc, goal });
    return [
      frame('base', 'battle', PG.t('Standard'), reach(PG.t('Every trainer starts with this one.'), () => [1, 1])),
      frame('pokeball', 'battle', 'Poké Ball', reach(PG.t('Every trainer starts with this one.'), () => [1, 1])),
      frame('tower', 'battle', PG.t('Battle Tower'), reach(PG.t('Win {count} battles.', { count: 250 }), (r) => [r.wins, 250])),
      frame('towerElite', 'battle', PG.t('Tower Elite'), reach(PG.t('Win {count} battles.', { count: 500 }), (r) => [r.wins, 500])),
      frame('league', 'battle', PG.t('Kanto League'), reach(PG.t('Become the Kanto Champion.'), (r, s) => [s.champions[KANTO] ? 1 : 0, 1])),
      frame('league-sinnoh', 'battle', PG.t('Johto League'), reach(PG.t('Become the Johto Champion.'), (r, s) => [s.champions[JOHTO] ? 1 : 0, 1])),
      frame('rocket', 'battle', 'Team Rocket', reach(PG.t('Defeat Giovanni at the Viridian Gym.'), (r, s) => [s.badges.includes(GIOVANNI_GYM) ? 1 : 0, 1])),
      frame('polish', 'battle', PG.t('Spit and Polish'), reach(PG.t('Earn all {count} gym badges.', { count: ALL_BADGES }), (r) => [r.badges, ALL_BADGES])),

      frame('raid', 'collection', PG.t('Shiny Charm'), reach(PG.t('Own {count} shiny Pokémon.', { count: 25 }), (r) => [r.shinies, 25])),
      frame('chroma', 'collection', PG.t('Shiny Prism'), reach(PG.t('Own {count} shiny Pokémon.', { count: 50 }), (r) => [r.shinies, 50])),
      frame('pokedex', 'collection', 'Pokédex', reach(PG.t('Catch 250 different Pokémon.'), (r) => [r.caught, 250])),
      frame('tower50', 'collection', PG.t('Floor {count}', { count: 50 }), reach(PG.t('Own {count} Pokémon at once.', { count: 50 }), (r) => [r.owned, 50])),
      frame('tower100', 'collection', PG.t('Floor {count}', { count: 100 }), reach(PG.t('Own {count} Pokémon at once.', { count: 100 }), (r) => [r.owned, 100])),
      frame('tower150', 'collection', PG.t('Floor {count}', { count: 150 }), reach(PG.t('Own {count} Pokémon at once.', { count: 150 }), (r) => [r.owned, 150])),
      frame('candy50', 'collection', PG.t('Wrapped Candy'), reach(PG.t('Evolve Pokémon {count} times.', { count: 50 }), (r) => [r.evolutions, 50])),
      frame('candy100', 'collection', PG.t('Candy Jar'), reach(PG.t('Evolve Pokémon {count} times.', { count: 100 }), (r) => [r.evolutions, 100])),
      frame('candy150', 'collection', 'Rare Candy', reach(PG.t('Evolve Pokémon {count} times.', { count: 150 }), (r) => [r.evolutions, 150])),
      frame('bloc1', 'collection', PG.t('Glutton'), reach(PG.t('Catch Pokémon of {count} different types.', { count: 6 }), (r) => [r.typesCaught, 6])),
      frame('bloc2', 'collection', PG.t('Gourmet'), reach(PG.t('Catch Pokémon of {count} different types.', { count: 12 }), (r) => [r.typesCaught, 12])),
      frame('bloc3', 'collection', PG.t('Rainbow'), reach(PG.t('Catch Pokémon of all {count} types.', { count: TYPE_COUNT }), (r) => [r.typesCaught, TYPE_COUNT])),
      frame('friends', 'collection', PG.t('Best Friends'), reach(PG.t('Have {count} Pokémon at max friendship.', { count: 5 }), (r) => [r.maxFriendship, 5])),
      frame('vein', 'collection', PG.t('Gem Vein'), reach(PG.t('Catch {count} different Rock-type Pokémon.', { count: 30 }), (r) => [r.caughtByType.rock || 0, 30])),
      frame('mega', 'collection', PG.t('Mega Evolution'), reach(PG.t('Catch {count} different Pokémon that can Mega Evolve.', { count: 40 }), (r) => [r.megaCapableCaught, 40])),
      frame('megashiny', 'collection', PG.t('Shiny Mega'), reach(PG.t('Own {count} shiny Pokémon that can Mega Evolve.', { count: 10 }), (r) => [r.shinyMegaCapable, 10])),

      frame('master', 'species', 'Master Ball', reach(PG.t('Catch {count} different legendary Pokémon.', { count: 10 }), (r) => [r.legendsCaught, 10])),
      frame('beasts', 'species', PG.t('Johto Beasts'), catchAll(LEGENDARY_BEASTS)),
      frame('hooh', 'species', 'Ho-Oh & Lugia', catchAll(['ho_oh', 'lugia'])),
      frame('regis', 'species', 'Regis', catchAll(['regirock', 'regice', 'registeel'])),
      frame('skypillar', 'species', 'Sky Pillar', catchAll(['groudon', 'kyogre', 'rayquaza'])),
      frame('lakes', 'species', PG.t('Lake Guardians'), catchAll(['uxie', 'mesprit', 'azelf'])),
      frame('spear', 'species', 'Spear Pillar', catchAll(['dialga', 'palkia'])),
      frame('distortion', 'species', PG.t('Distortion World'), catchAll(['giratina', 'giratina_origin'])),
      frame('galactic', 'species', 'Team Galactic', catchAll(['dialga', 'palkia', 'giratina'])),
      frame('moon', 'species', PG.t('Moon'), catchAll(['cresselia', 'darkrai'])),
      frame('arceus', 'species', PG.t('Complete Arceus'), reach(PG.t('Catch Arceus in all {count} types.', { count: 1 + SPECIES.arceus.changeForms.length }),
        (r, s) => [countCaught(s, ['arceus', ...SPECIES.arceus.changeForms]), 1 + SPECIES.arceus.changeForms.length])),
      frame('idealtruth', 'species', PG.t('Ideals and Truth'), catchAll(['reshiram', 'zekrom'])),
      frame('swords', 'species', PG.t('Swords of Justice'), catchAll(['cobalion', 'terrakion', 'virizion', 'keldeo'])),
      frame('nature', 'species', PG.t('Forces of Nature'), catchAll(['tornadus', 'thundurus', 'landorus'])),
      frame('kyurem', 'species', 'Kyurem', catchAll(['kyurem', 'kyurem_black', 'kyurem_white'])),
      frame('plasma', 'species', 'Team Plasma', catchAll(['kyurem', 'genesect'])),
      frame('genesect', 'species', PG.t('Complete Genesect'), reach(PG.t('Catch Genesect in all {count} forms.', { count: GENESECT_FORMS.length }),
        (r, s) => [countCaught(s, GENESECT_FORMS), GENESECT_FORMS.length])),
      frame('xy', 'species', PG.t('Life and Destruction'), catchAll(['xerneas', 'yveltal'])),
      frame('pension', 'species', PG.t('Day Care'), reach(PG.t('Catch {count} different baby Pokémon.', { count: BABIES_NEEDED }), (r, s) => [countCaught(s, BABY_SPECIES), BABIES_NEEDED])),
      frame('trade', 'species', PG.t('Trades'), catchAll(['alakazam', 'machamp', 'golem', 'gengar'])),
      frame('casino', 'species', 'Game Corner', catchAll(['abra', 'clefairy', 'dratini', 'scyther', 'pinsir', 'porygon'])),
      frame('castform', 'species', 'Castform', catchAll(['castform', 'ninetales', 'politoed', 'abomasnow'])),
      frame('honey', 'species', PG.t('Honey Tree'), reach(PG.t('Catch {pokemon}.', { pokemon: speciesList(['vespiquen', 'mothim', 'wormadam']) }),
        (r, s) => [countCaught(s, ['vespiquen', 'mothim']) + (WORMADAM_FORMS.some(id => s.caught.includes(id)) ? 1 : 0), 3])),
      frame('unown', 'species', 'Unown', reach(PG.t('Own Unown in all 28 shapes.'), (r) => [r.unownShapes, r.unownShapesTotal])),
      frame('vivillon', 'species', 'Vivillon', reach(PG.t('Own Vivillon in {count} patterns.', { count: 10 }), (r) => [r.vivillonPatterns, 10])),
      frame('league-kalos', 'species', PG.t('Kalos Crown'), catchAll(['chesnaught', 'delphox', 'greninja'])),
      frame('noel', 'species', PG.t('Christmas Lights'), catchAll(['delibird'])),
    ];
  }

  // Khung vẽ bằng CSS (main.css, .avatar.frame-<id>); group là thẻ lọc trong danh sách khung.
  // goal(record, save) trả về [đã đạt, cần đạt]; đủ thì khung mở khóa.
  const FRAMES = [
    { id: 'rookie', group: 'battle', name: PG.t('Rookie'), desc: PG.t('Every trainer starts with this one.'), goal: () => [1, 1] },
    { id: 'bronze_victor', group: 'battle', name: PG.t('Bronze Victor'), desc: PG.t('Win 10 battles.'), goal: (r) => [r.wins, 10] },
    { id: 'silver_victor', group: 'battle', name: PG.t('Silver Victor'), desc: PG.t('Win 50 battles.'), goal: (r) => [r.wins, 50] },
    { id: 'gold_victor', group: 'battle', name: PG.t('Gold Victor'), desc: PG.t('Win 100 battles.'), goal: (r) => [r.wins, 100] },
    { id: 'gym_challenger', group: 'battle', name: PG.t('Gym Challenger'), desc: PG.t('Earn 4 gym badges.'), goal: (r) => [r.badges, 4] },
    { id: 'badge_master', group: 'battle', name: PG.t('Badge Master'), desc: PG.t('Earn 8 gym badges.'), goal: (r) => [r.badges, 8] },
    rankFrame('pokeball', 'Poké Ball', false),
    rankFrame('greatball', 'Great Ball', false),
    rankFrame('ultraball', 'Ultra Ball', false),
    rankFrame('masterball', 'Master Ball', true),
    { id: 'dex_explorer', group: 'collection', name: PG.t('Pokédex Explorer'), desc: PG.t('Catch 100 different Pokémon.'), goal: (r) => [r.caught, 100] },
    { id: 'dex_scholar', group: 'collection', name: PG.t('Pokédex Scholar'), desc: PG.t('Catch 250 different Pokémon.'), goal: (r) => [r.caught, 250] },
    { id: 'dex_master', group: 'collection', name: PG.t('Pokédex Master'), desc: PG.t('Catch 500 different Pokémon.'), goal: (r) => [r.caught, 500] },
    { id: 'shiny_hunter', group: 'collection', name: PG.t('Shiny Hunter'), desc: PG.t('Own a shiny Pokémon.'), goal: (r) => [r.shinies, 1] },
    { id: 'shiny_collector', group: 'collection', name: PG.t('Shiny Collector'), desc: PG.t('Own 10 shiny Pokémon.'), goal: (r) => [r.shinies, 10] },
    { id: 'legend_keeper', group: 'collection', name: PG.t('Legend Keeper'), desc: PG.t('Catch a legendary Pokémon.'), goal: (r) => [r.legendsCaught, 1] },
    { id: 'legendary_birds', group: 'collection', name: PG.t('Legendary Birds'), desc: PG.t('Catch Articuno, Zapdos and Moltres.'), goal: (r, s) => [countCaught(s, LEGENDARY_BIRDS), LEGENDARY_BIRDS.length] },
    { id: 'legendary_beasts', group: 'collection', name: PG.t('Legendary Beasts'), desc: PG.t('Catch Raikou, Entei and Suicune.'), goal: (r, s) => [countCaught(s, LEGENDARY_BEASTS), LEGENDARY_BEASTS.length] },
    { id: 'unown_scholar', group: 'collection', name: PG.t('Unown Scholar'), desc: PG.t('Own Unown in all 28 shapes.'), goal: (r) => [r.unownShapes, r.unownShapesTotal] },
    ...createPixelFrames(),
  ];
  const DEFAULT_FRAME = FRAMES[0];

  // Nền cảnh ở mặt trước Thẻ HLV, mở theo thành tích như khung; group là thẻ lọc trong danh sách nền.
  // 'lab' là phòng lab của giáo sư vùng đang ở (ảnh của màn mở đầu); các nền khác là ảnh public/assets/backgrounds/<id>.webp
  // (tools/import-card-backgrounds.mjs). Nền mở bằng cách bắt Pokémon hệ hợp với nơi đó: rừng hệ Bọ, bãi biển hệ Nước...
  function createBackgrounds() {
    const background = (id, group, name, unlock) => ({ id, group, name, ...unlock });
    const reach = (desc, goal) => ({ desc, goal });
    const catchOfType = (type, count) => reach(
      PG.t('Catch {count} different {type}-type Pokémon.', { count, type: PG.t(type[0].toUpperCase() + type.slice(1)) }),
      (r) => [r.caughtByType[type] || 0, count]);
    return [
      background('lab', 'battle', PG.t("Professor's Lab"), reach(PG.t('Every trainer starts with this one.'), () => [1, 1])),
      background('meadow', 'battle', PG.t('Meadow'), reach(PG.t('Every trainer starts with this one.'), () => [1, 1])),
      background('city', 'battle', PG.t('City'), reach(PG.t('Win {count} battles.', { count: 25 }), (r) => [r.wins, 25])),
      background('darkcity', 'battle', PG.t('City at Night'), reach(PG.t('Win {count} battles.', { count: 100 }), (r) => [r.wins, 100])),
      background('aquacordetown', 'battle', PG.t('Town Square'), reach(PG.t('Earn 4 gym badges.'), (r) => [r.badges, 4])),
      background('leaderwallace', 'battle', PG.t('Water Gym'), reach(PG.t('Defeat Misty at the Cerulean Gym.'), (r, s) => [s.badges.includes(MISTY_GYM) ? 1 : 0, 1])),
      background('elite4drake', 'battle', PG.t('Dragon Arena'), reach(PG.t('Become the Kanto Champion.'), (r, s) => [s.champions[KANTO] ? 1 : 0, 1])),

      background('library', 'collection', PG.t('Library'), reach(PG.t('See {count} different Pokémon.', { count: 200 }), (r) => [r.seen, 200])),
      background('forest', 'collection', PG.t('Forest'), catchOfType('bug', 15)),
      background('darkmeadow', 'collection', PG.t('Meadow at Night'), catchOfType('dark', 10)),
      background('beach', 'collection', PG.t('Beach'), catchOfType('water', 20)),
      // bãi biển dưới trăng: Clefairy và họ hàng hệ Tiên nhảy múa dưới trăng
      background('darkbeach', 'collection', PG.t('Beach at Night'), catchOfType('fairy', 15)),
      background('desert', 'collection', PG.t('Desert'), catchOfType('ground', 15)),
      background('earthycave', 'collection', PG.t('Rocky Cave'), catchOfType('rock', 15)),
      background('dampcave', 'collection', PG.t('Damp Cave'), catchOfType('poison', 15)),
      background('icecave', 'collection', PG.t('Ice Cave'), catchOfType('ice', 10)),

      background('skypillar', 'species', 'Sky Pillar', catchAll(['rayquaza'])),
      // đồi cát Route 111, nơi Trapinch sống
      background('orasdesert', 'species', PG.t('Sand Dunes'), catchAll(['trapinch', 'vibrava', 'flygon'])),
      background('orassea', 'species', PG.t('Open Sea'), catchAll(['lapras', 'wailord'])),
      background('deepsea', 'species', PG.t('Deep Sea'), catchAll(['kyogre'])),
    ];
  }
  const BACKGROUNDS = createBackgrounds();
  const DEFAULT_BACKGROUND = BACKGROUNDS[0];
  // kèm tiến độ: goal(record, save) trả về [đã đạt, cần đạt]
  const withProgress = (list, r, s) => list.map(item => {
    const [have, need] = item.goal(r, s);
    return { ...item, have: Math.min(have, need), need, unlocked: have >= need };
  });
  // Khoảng số Pokédex quốc gia của từng vùng, cho mục "Pokédex theo vùng" (dạng vùng như Raichu Alola tính theo số của loài gốc)
  const REGION_DEX = { 1: [1, 151], 2: [152, 251] };

  PG.TrainerCard = {
    FRAMES,

    // Bộ đếm của một bản lưu mới. Bản lưu cũ chưa có thì bắt đầu đếm từ lần mở game đầu tiên sau cập nhật.
    // bestRankTier: bậc rank cao nhất từng đạt qua mọi mùa (rankRewardTier thì tính lại mỗi mùa), cho khung rank.
    newStats: () => ({ battles: 0, wins: 0, ballsThrown: 0, catches: 0, evolutions: 0, startedAt: Date.now(), playTime: 0, bestRankTier: 0 }),

    // Số liệu cho thẻ: bộ đếm + những gì tính được từ Pokémon đang có (cả đội và Box ở vùng kia).
    record(s) {
      const owned = [s.party, s.box, ...Object.values(s.stash || {}).flatMap(st => [st.party, st.box])].flat();
      const legends = Object.keys(SPECIES).filter(id => SPECIES[id].legendary);
      // Unown dáng gốc (chữ A) không có khoá look
      const unownShapes = new Set(owned.filter(m => m.species === 'unown').map(m => m.look || 'base'));
      const vivillonPatterns = new Set(owned.filter(m => m.species === 'vivillon').map(m => m.look || 'base'));
      const caughtSpecies = s.caught.map(id => SPECIES[id]).filter(Boolean);
      // số loài đã bắt theo từng hệ
      const caughtByType = {};
      for (const species of caughtSpecies) for (const type of species.types) caughtByType[type] = (caughtByType[type] || 0) + 1;
      return {
        ...s.stats,
        // save có từ trước khi đếm bestRankTier vẫn còn bậc của mùa đang chơi
        rankTier: Math.max(s.stats.bestRankTier, s.rankRewardTier),
        unownShapes: unownShapes.size,
        unownShapesTotal: 1 + Object.keys(PG.SPECIES_LOOKS.unown.looks).length,
        vivillonPatterns: vivillonPatterns.size,
        maxFriendship: owned.filter(m => m.friendship >= PG.MAX_FRIENDSHIP).length,
        caughtByType,
        typesCaught: Object.keys(caughtByType).length,
        megaCapableCaught: s.caught.filter(id => MEGA_CAPABLE_SPECIES.has(id)).length,
        // Pokémon đang hoá Mega vẫn tính theo loài gốc
        shinyMegaCapable: owned.filter(m => m.shiny && MEGA_CAPABLE_SPECIES.has(m.megaFrom || m.species)).length,
        owned: owned.length,
        shinies: owned.filter(m => m.shiny).length,
        best: owned.reduce((top, m) => (!top || m.level > top.level ? m : top), null),
        caught: s.caught.length,
        seen: s.seen.length,
        total: Object.keys(SPECIES).length,
        legendsCaught: legends.filter(id => s.caught.includes(id)).length,
        legendsTotal: legends.length,
        badges: s.badges.length,
        titles: Object.values(s.champions || {}).filter(Boolean).length,
        regions: Object.values(PG.REGIONS).filter(R => REGION_DEX[R.id]).map(R => {
          const [first, last] = REGION_DEX[R.id];
          const ids = Object.keys(SPECIES).filter(id => SPECIES[id].dex >= first && SPECIES[id].dex <= last);
          return { name: R.name, caught: ids.filter(id => s.caught.includes(id)).length, total: ids.length };
        }),
      };
    },

    // Mọi khung kèm tiến độ; khung đang đeo nằm trong s.frame.
    frames(s) {
      return withProgress(FRAMES, this.record(s), s);
    },

    // Khung đang đeo; khung đã mất điều kiện (ví dụ thả con shiny duy nhất) thì quay về khung mặc định.
    equipped(s) {
      return this.frames(s).find(f => f.id === s.frame && f.unlocked) || DEFAULT_FRAME;
    },

    // Mọi nền cảnh kèm tiến độ; nền đang dùng nằm trong s.background.
    backgrounds(s) {
      return withProgress(BACKGROUNDS, this.record(s), s);
    },

    // Nền đang dùng; nền đã mất điều kiện thì quay về phòng lab.
    background(s) {
      return this.backgrounds(s).find(b => b.id === s.background && b.unlocked) || DEFAULT_BACKGROUND;
    },
  };
})();
