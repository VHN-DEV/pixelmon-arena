// Thẻ huấn luyện viên: số liệu tổng hợp từ bản lưu và các khung avatar mở theo thành tích.
// Bộ đếm (số trận, trận thắng, bóng đã ném...) do bootstrap.js tăng; ở đây chỉ đọc và tính.
(function () {
  const { SPECIES } = PG;

  // Khung vẽ bằng CSS (main.css, .avatar.frame-<id>).
  // goal(record) trả về [đã đạt, cần đạt]; đủ thì khung mở khóa.
  const FRAMES = [
    { id: 'rookie', name: PG.t('Rookie'), desc: PG.t('Every trainer starts with this one.'), goal: () => [1, 1] },
    { id: 'bronze_victor', name: PG.t('Bronze Victor'), desc: PG.t('Win 10 battles.'), goal: (r) => [r.wins, 10] },
    { id: 'silver_victor', name: PG.t('Silver Victor'), desc: PG.t('Win 50 battles.'), goal: (r) => [r.wins, 50] },
    { id: 'gold_victor', name: PG.t('Gold Victor'), desc: PG.t('Win 100 battles.'), goal: (r) => [r.wins, 100] },
    { id: 'gym_challenger', name: PG.t('Gym Challenger'), desc: PG.t('Earn 4 gym badges.'), goal: (r) => [r.badges, 4] },
    { id: 'badge_master', name: PG.t('Badge Master'), desc: PG.t('Earn 8 gym badges.'), goal: (r) => [r.badges, 8] },
    { id: 'dex_explorer', name: PG.t('Pokédex Explorer'), desc: PG.t('Catch 100 different Pokémon.'), goal: (r) => [r.caught, 100] },
    { id: 'shiny_hunter', name: PG.t('Shiny Hunter'), desc: PG.t('Own a shiny Pokémon.'), goal: (r) => [r.shinies, 1] },
    { id: 'legend_keeper', name: PG.t('Legend Keeper'), desc: PG.t('Catch a legendary Pokémon.'), goal: (r) => [r.legendsCaught, 1] },
  ];
  const DEFAULT_FRAME = FRAMES[0];
  // Khoảng số Pokédex quốc gia của từng vùng, cho mục "Pokédex theo vùng" (dạng vùng như Raichu Alola tính theo số của loài gốc)
  const REGION_DEX = { 1: [1, 151], 2: [152, 251] };

  PG.TrainerCard = {
    FRAMES,

    // Bộ đếm của một bản lưu mới. Bản lưu cũ chưa có thì bắt đầu đếm từ lần mở game đầu tiên sau cập nhật.
    newStats: () => ({ battles: 0, wins: 0, ballsThrown: 0, catches: 0, evolutions: 0, startedAt: Date.now(), playTime: 0 }),

    // Số liệu cho thẻ: bộ đếm + những gì tính được từ Pokémon đang có (cả đội và Box ở vùng kia).
    record(s) {
      const owned = [s.party, s.box, ...Object.values(s.stash || {}).flatMap(st => [st.party, st.box])].flat();
      const legends = Object.keys(SPECIES).filter(id => SPECIES[id].legendary);
      return {
        ...s.stats,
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
        const [have, need] = f.goal(r);
        return { ...f, have: Math.min(have, need), need, unlocked: have >= need };
      });
    },

    // Khung đang đeo; khung đã mất điều kiện (ví dụ thả con shiny duy nhất) thì quay về khung mặc định.
    equipped(s) {
      return this.frames(s).find(f => f.id === s.frame && f.unlocked) || DEFAULT_FRAME;
    },
  };
})();
