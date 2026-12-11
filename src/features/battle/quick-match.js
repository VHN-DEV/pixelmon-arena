// Trận nhanh: ghép người chơi với một trainer máy ngẫu nhiên, ngang cấp. Người chơi tự chọn mang 1 tới 6 con
// (cả đội tối đa CONFIG.PARTY_SIZE), đối thủ mang đúng bấy nhiêu con nên trận luôn cân số lượng.
// Chỉ tạo đối thủ; luật thưởng (thắng có XP + tiền, thua không mất gì) nằm ở bootstrap.js.
(function () {
  const MIN_OPPONENT_LEVEL = 3;
  // Ngang tầm trainer trong gym: biết né và dùng chiêu khắc hệ, nhưng chưa khó như thủ lĩnh
  const QUICK_MATCH_AI_SKILL = 0.5;

  const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

  // Cấp đối thủ = trung bình cấp các Pokémon người chơi mang vào trận
  function calculateOpponentLevel(team) {
    const average = team.reduce((sum, mon) => sum + mon.level, 0) / team.length;
    return Math.max(MIN_OPPONENT_LEVEL, Math.round(average));
  }

  // Pokémon huyền thoại chỉ gặp ngoài thế giới, không xuất hiện trong trận nhanh
  function pickOpponentSpecies(count) {
    const pool = Object.keys(PG.SPECIES).filter(id => !PG.SPECIES[id].legendary);
    const picked = [];
    while (picked.length < count) {
      const id = pickRandom(pool);
      if (!picked.includes(id)) picked.push(id);
    }
    return picked;
  }

  PG.QuickMatch = {
    // team: những con người chơi mang vào trận (không rỗng); playerTrainerKey: trainer người chơi đã chọn, để đối thủ không trùng mặt
    createOpponent(team, playerTrainerKey) {
      const trainer = pickRandom(PG.TRAINERS.filter(t => t.key !== playerTrainerKey));
      const level = calculateOpponentLevel(team);
      return {
        trainerKey: trainer.key,
        name: trainer.name,
        team: pickOpponentSpecies(team.length).map(id => new PG.Pokemon(id, level)),
        // Đấu trên các sân của giải đấu Kanto: cỏ, hồ, đá, rừng hoặc sân vô địch
        stage: pickRandom(PG.REGIONS[1].league.stages),
        aiSkill: QUICK_MATCH_AI_SKILL,
      };
    },
  };
})();
