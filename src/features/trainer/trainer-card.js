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
  ];
  const DEFAULT_FRAME = FRAMES[0];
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
      return {
        ...s.stats,
        // save có từ trước khi đếm bestRankTier vẫn còn bậc của mùa đang chơi
        rankTier: Math.max(s.stats.bestRankTier, s.rankRewardTier),
        unownShapes: unownShapes.size,
        unownShapesTotal: 1 + Object.keys(PG.SPECIES_LOOKS.unown.looks).length,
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
      const r = this.record(s);
      return FRAMES.map(f => {
        const [have, need] = f.goal(r, s);
        return { ...f, have: Math.min(have, need), need, unlocked: have >= need };
      });
    },

    // Khung đang đeo; khung đã mất điều kiện (ví dụ thả con shiny duy nhất) thì quay về khung mặc định.
    equipped(s) {
      return this.frames(s).find(f => f.id === s.frame && f.unlocked) || DEFAULT_FRAME;
    },
  };
})();
