// Trận nhanh: ghép người chơi với một trainer máy ngẫu nhiên mang 3 Pokémon ngang cấp.
// Chỉ tạo đối thủ; luật thưởng (thắng có XP + tiền, thua không mất gì) nằm ở bootstrap.js.
(function () {
  const ENEMY_TEAM_SIZE = 3;
  const MIN_OPPONENT_LEVEL = 3;
  // Ngang tầm trainer trong gym: biết né và dùng chiêu khắc hệ, nhưng chưa khó như thủ lĩnh
  const QUICK_MATCH_AI_SKILL = 0.5;

  const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

  // Cấp đối thủ = trung bình 3 Pokémon cấp cao nhất của người chơi, vì đó là những con thường được mang ra đấu
  function calculateOpponentLevel(party) {
    const topLevels = party.map(m => m.level).sort((a, b) => b - a).slice(0, ENEMY_TEAM_SIZE);
    const average = topLevels.reduce((sum, level) => sum + level, 0) / topLevels.length;
    return Math.max(MIN_OPPONENT_LEVEL, Math.round(average));
  }

  // Pokémon huyền thoại chỉ gặp ngoài thế giới, không xuất hiện trong trận nhanh
  function pickOpponentSpecies() {
    const pool = Object.keys(PG.SPECIES).filter(id => !PG.SPECIES[id].legendary);
    const picked = [];
    while (picked.length < ENEMY_TEAM_SIZE) {
      const id = pickRandom(pool);
      if (!picked.includes(id)) picked.push(id);
    }
    return picked;
  }

  PG.QuickMatch = {
    // party: đội của người chơi (không rỗng); playerTrainerKey: trainer người chơi đã chọn, để đối thủ không trùng mặt
    createOpponent(party, playerTrainerKey) {
      const trainer = pickRandom(PG.TRAINERS.filter(t => t.key !== playerTrainerKey));
      const level = calculateOpponentLevel(party);
      return {
        trainerKey: trainer.key,
        name: trainer.name,
        team: pickOpponentSpecies().map(id => new PG.Pokemon(id, level)),
        // Đấu trên các sân của giải đấu Kanto: cỏ, hồ, đá, rừng hoặc sân vô địch
        stage: pickRandom(PG.REGIONS[1].league.stages),
        aiSkill: QUICK_MATCH_AI_SKILL,
      };
    },
  };
})();
