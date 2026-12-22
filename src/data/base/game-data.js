// Static game data: tuning constants, types, moves, species, gyms.
window.PG = window.PG || {};

PG.CONFIG = {
  // Cooldown after every move: BASE * (1 + TIREDNESS * missingHpFraction).
  // Full HP -> 1.5s, 50% HP -> 2.6s, near 0 HP -> 3.75s.
  MOVE_COOLDOWN_BASE: 1.5,
  TIREDNESS_FACTOR: 1.5,
  DODGE_TIREDNESS: 0.4,        // a dodge roll costs this share of the full move cooldown (stacks if you spam it)
  LEGENDARY_STAT_MULT: 1.6,    // legendaries' HP, Attack, Defense and Speed are multiplied by this (wild and caught)
  LEGENDARY_LEVEL: [95, 100],  // wild legendaries always appear in this level range
  LEGENDARY_AI_SKILL: 0.97,    // wild legendaries fight better than gym leaders
  // Contact (melee/dash) balance, so close-range fighters aren't simply kited by ranged attackers.
  CONTACT_COOLDOWN_MULT: 0.65, // contact moves tire the user less than ranged ones
  MELEE_LUNGE: 170,            // melee moves leap up to this far to reach a target just out of range
  CONTACT_STAGGER: 0.4,        // seconds a contact hit stops the target from moving or attacking
  BRAWLER_SPEED: 1.15,         // speed bonus when most of a Pokemon's damaging moves are contact moves
  // Projectiles lose power over long distances: full power up to NEAR px travelled, down to MIN at FAR px.
  FALLOFF_NEAR: 280,
  FALLOFF_FAR: 650,
  FALLOFF_MIN: 0.7,
  SWITCH_COOLDOWN: 1.0,
  MAX_MOVES: 4,
  PARTY_SIZE: 6,
  GYM_TEAM_SIZE: 3,
  TILE: 32,
  MAP_W: 220,
  MAP_H: 160,
  WORLD_SEED: 1337,
  START_BALLS: 0,     // Poké Balls are bought at the Poké Mart, never handed out for free
  START_MONEY: 1500,
  HYPER_TRAINING_LEVEL: 50,  // Bottle Cap chỉ dùng cho Pokémon từ cấp này, như Hyper Training của Scarlet/Violet
  DAY_LENGTH: 720,   // seconds of play for one full day/night cycle in the overworld
  // Pokémon League tournament (unlocked by all gym badges): 32-trainer single elimination.
  TOURNAMENT_SIZE: 32,
  TOURNAMENT_TEAM: 6,   // full 6-on-6 teams in the League
  // Testing: allow entering again after it ends, a "Continue" (retry) option after a loss,
  // and entering without all the badges. Set all three to false for the real one-time tournament.
  TOURNAMENT_DEBUG: true,
};

// Sold at the Poke Mart. hold: given to a Pokemon (stays on it); use: consumed from the bag.
// key: owned once, never used up (e.g. the Bicycle).
// ball: catch-rate multiplier (Infinity = always catches). Balls live in state.balls, keyed by id.
// pocket: ngăn túi đồ để cửa hàng và túi xếp theo nhóm (POCKETS). Icon: public/assets/items/<id>.png (tools/import-item-icons.mjs).
// Bóng đặc biệt như trong phim: ball = 1 khi không đúng hoàn cảnh; hệ số khi đúng hoàn cảnh nằm ở BALL_RULES (battle-engine.js).
PG.ITEMS = {
  poke_ball:   { name: 'Poké Ball',   pocket: 'balls', price: 200,   ball: 1,   color: '#e33',    desc: PG.t('Throw at a weakened wild Pokémon to catch it.') },
  great_ball:  { name: 'Great Ball',  pocket: 'balls', price: 600,   ball: 1.6, color: '#2f6fe0', desc: PG.t('Better catch rate than a Poké Ball.') },
  ultra_ball:  { name: 'Ultra Ball',  pocket: 'balls', price: 1200,  ball: 2.4, color: '#222',    desc: PG.t('High catch rate. Your best shot at a rare Pokémon.') },
  master_ball: { name: 'Master Ball', pocket: 'balls', price: 50000, ball: Infinity, color: '#7a3fc4', desc: PG.t('Never fails. Save it for a legendary Pokémon.') },
  net_ball:    { name: 'Net Ball',    pocket: 'balls', price: 1000,  ball: 1,   color: '#2aa198', desc: PG.t('Works especially well on Water- and Bug-type Pokémon.') },
  nest_ball:   { name: 'Nest Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#7cb342', desc: PG.t('Works better the lower the wild Pokémon\'s level is.') },
  dusk_ball:   { name: 'Dusk Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#2e5e3a', desc: PG.t('Works especially well at night.') },
  quick_ball:  { name: 'Quick Ball',  pocket: 'balls', price: 1000,  ball: 1,   color: '#3f66c7', desc: PG.t('Works especially well when thrown in the first few seconds of a battle.') },
  timer_ball:  { name: 'Timer Ball',  pocket: 'balls', price: 1000,  ball: 1,   color: '#d0d0d0', desc: PG.t('Works better the longer the battle goes on.') },
  repeat_ball: { name: 'Repeat Ball', pocket: 'balls', price: 1000,  ball: 1,   color: '#f57f17', desc: PG.t('Works especially well on a species you have caught before.') },
  heal_ball:   { name: 'Heal Ball',   pocket: 'balls', price: 300,   ball: 1,   color: '#f48fb1', desc: PG.t('A gentle ball that fully heals the Pokémon it catches.') },
  level_ball:  { name: 'Level Ball',  pocket: 'balls', price: 1000,  ball: 1,   color: '#c9a227', desc: PG.t('Kurt\'s Apricorn ball. Works better the higher your Pokémon\'s level is above the wild one\'s.') },
  lure_ball:   { name: 'Lure Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#1e88e5', desc: PG.t('Kurt\'s Apricorn ball. Works especially well on Pokémon met out on the water.') },
  fast_ball:   { name: 'Fast Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#f4b400', desc: PG.t('Kurt\'s Apricorn ball. Works especially well on very fast Pokémon.') },
  heavy_ball:  { name: 'Heavy Ball',  pocket: 'balls', price: 1000,  ball: 1,   color: '#5f6b7a', desc: PG.t('Kurt\'s Apricorn ball. Works better the heavier the wild Pokémon is.') },
  love_ball:   { name: 'Love Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#ff6fa8', desc: PG.t('Kurt\'s Apricorn ball. Works especially well on a Pokémon of the same species as yours but the opposite gender.') },
  moon_ball:   { name: 'Moon Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#3a4a7a', desc: PG.t('Kurt\'s Apricorn ball. Works especially well on Pokémon that evolve with a Moon Stone.') },
  // catchFriendship: độ thân thiết của Pokémon vừa bắt (bản gốc 200/255); friendshipMultiplier: độ thân thiết tăng nhanh hơn (pokemon.js, gainFriendship)
  friend_ball: { name: 'Friend Ball', pocket: 'balls', price: 1000,  ball: 1,   color: '#4caf50', catchFriendship: 78, desc: PG.t('Kurt\'s Apricorn ball. The Pokémon it catches starts out friendly.') },
  luxury_ball: { name: 'Luxury Ball', pocket: 'balls', price: 3000,  ball: 1,   color: '#3b3b3b', friendshipMultiplier: 2, desc: PG.t('A comfy ball: the Pokémon it catches grows friendly twice as fast.') },
  dive_ball:   { name: 'Dive Ball',   pocket: 'balls', price: 1000,  ball: 1,   color: '#3a7bd5', desc: PG.t('Works especially well on Pokémon met while swimming.') },
  dream_ball:  { name: 'Dream Ball',  pocket: 'balls', price: 1000,  ball: 1,   color: '#e98fc7', desc: PG.t('Works especially well on a sleeping Pokémon.') },
  beast_ball:  { name: 'Beast Ball',  pocket: 'balls', price: 1000,  ball: 1,   color: '#2c5eaa', desc: PG.t('Made to catch Ultra Beasts. Works very poorly on any other Pokémon.') },
  premier_ball: { name: 'Premier Ball', pocket: 'balls', price: 200, ball: 1,   color: '#f5f5f5', desc: PG.t('A rare ball made to commemorate an event. Works like a Poké Ball.') },
  safari_ball: { name: 'Safari Ball', pocket: 'balls', price: 1000,  ball: 1.5, color: '#7a8f3a', desc: PG.t('A ball from the Safari Zone. A little better than a Poké Ball.') },
  sport_ball:  { name: 'Sport Ball',  pocket: 'balls', price: 1000,  ball: 1.5, color: '#f08a24', desc: PG.t('A ball from the Bug-Catching Contest. A little better than a Poké Ball.') },
  // Thuốc dùng từ túi ngoài trận (như trong phim: chữa sau trận, không chen vào giữa trận). healHp: máu hồi; reviveRatio: phần máu khi hồi sinh
  potion:       { name: 'Potion',       pocket: 'medicine', price: 200,  use: true, healHp: 20,  desc: PG.t('Restores 20 HP to one Pokémon.') },
  super_potion: { name: 'Super Potion', pocket: 'medicine', price: 700,  use: true, healHp: 60,  desc: PG.t('Restores 60 HP to one Pokémon.') },
  hyper_potion: { name: 'Hyper Potion', pocket: 'medicine', price: 1500, use: true, healHp: 120, desc: PG.t('Restores 120 HP to one Pokémon.') },
  max_potion:   { name: 'Max Potion',   pocket: 'medicine', price: 2500, use: true, healHp: Infinity, desc: PG.t('Fully restores the HP of one Pokémon.') },
  revive:       { name: 'Revive',       pocket: 'medicine', price: 2000, use: true, reviveRatio: 0.5, desc: PG.t('Revives a fainted Pokémon with half its HP.') },
  // cures: trạng thái chữa được. Trạng thái xấu ở lại sau trận (pokemon.js STATUSES) nên mỗi trạng thái có một loại thuốc
  antidote:     { name: 'Antidote',     pocket: 'medicine', price: 200,  use: true, cures: ['poison'], desc: PG.t('Cures one Pokémon of poison.') },
  burn_heal:    { name: 'Burn Heal',    pocket: 'medicine', price: 300,  use: true, cures: ['burn'],   desc: PG.t('Heals one Pokémon of a burn.') },
  ice_heal:     { name: 'Ice Heal',     pocket: 'medicine', price: 300,  use: true, cures: ['freeze'], desc: PG.t('Thaws out one frozen Pokémon.') },
  awakening:    { name: 'Awakening',    pocket: 'medicine', price: 300,  use: true, cures: ['sleep'],  desc: PG.t('Wakes up one sleeping Pokémon.') },
  paralyze_heal: { name: 'Paralyze Heal', pocket: 'medicine', price: 300, use: true, cures: ['paralysis'], desc: PG.t('Cures one Pokémon of paralysis.') },
  full_heal:    { name: 'Full Heal',    pocket: 'medicine', price: 600,  use: true, cures: ['poison', 'burn', 'freeze', 'paralysis', 'sleep'], desc: PG.t('Cures one Pokémon of any status problem.') },
  rare_candy: { name: 'Rare Candy', pocket: 'medicine', price: 1200, use: true, desc: PG.t('Instantly raises a Pokémon by one level.') },
  // Kẹo kinh nghiệm: xp là số XP cho. Lên cấp bằng kẹo không có điểm nỗ lực như khi chiến đấu (growth-rules.js)
  exp_candy_xs: { name: 'Exp. Candy XS', pocket: 'medicine', price: 100,   use: true, xp: 100,   desc: PG.t('Gives a Pokémon {xp} XP.', { xp: 100 }) },
  exp_candy_s:  { name: 'Exp. Candy S',  pocket: 'medicine', price: 600,   use: true, xp: 800,   desc: PG.t('Gives a Pokémon {xp} XP.', { xp: 800 }) },
  exp_candy_m:  { name: 'Exp. Candy M',  pocket: 'medicine', price: 2000,  use: true, xp: 3000,  desc: PG.t('Gives a Pokémon {xp} XP.', { xp: 3000 }) },
  exp_candy_l:  { name: 'Exp. Candy L',  pocket: 'medicine', price: 6000,  use: true, xp: 10000, desc: PG.t('Gives a Pokémon {xp} XP.', { xp: 10000 }) },
  exp_candy_xl: { name: 'Exp. Candy XL', pocket: 'medicine', price: 15000, use: true, xp: 30000, desc: PG.t('Gives a Pokémon {xp} XP.', { xp: 30000 }) },
  // Quả mọng: Pokémon cầm và tự ăn trong trận (battle-engine.js, eatBerry), ăn xong là hết. Quả hồi máu / chữa trạng thái (use: true)
  // cũng ăn ngay được từ túi ngoài trận, như khi còn dính độc, bỏng... sau trận (ui.js, useItem).
  // berry.eatAt: ăn khi máu còn từ phần này trở xuống; berry.healHp: máu hồi; berry.healRatio: phần máu tối đa hồi;
  // berry.cures: trạng thái chữa được, ăn ngay khi dính
  oran_berry:   { name: 'Oran Berry',   pocket: 'berries', price: 150, hold: true, use: true, berry: { eatAt: 0.5, healHp: 10 },     desc: PG.t('Use it to restore 10 HP, or give it to hold: eaten in battle when HP falls to half.') },
  sitrus_berry: { name: 'Sitrus Berry', pocket: 'berries', price: 500, hold: true, use: true, berry: { eatAt: 0.5, healRatio: 0.25 }, desc: PG.t('Use it to restore a quarter of max HP, or give it to hold: eaten in battle when HP falls to half.') },
  pecha_berry:  { name: 'Pecha Berry',  pocket: 'berries', price: 200, hold: true, use: true, berry: { cures: ['poison'] }, desc: PG.t('Use it to cure poison, or give it to hold: eaten in battle as soon as its holder is poisoned.') },
  rawst_berry:  { name: 'Rawst Berry',  pocket: 'berries', price: 200, hold: true, use: true, berry: { cures: ['burn'] },   desc: PG.t('Use it to heal a burn, or give it to hold: eaten in battle as soon as its holder is burned.') },
  aspear_berry: { name: 'Aspear Berry', pocket: 'berries', price: 200, hold: true, use: true, berry: { cures: ['freeze'] }, desc: PG.t('Use it to thaw a frozen Pokémon, or give it to hold: eaten in battle as soon as its holder is frozen.') },
  cheri_berry:  { name: 'Cheri Berry',  pocket: 'berries', price: 200, hold: true, use: true, berry: { cures: ['paralysis'] }, desc: PG.t('Use it to cure paralysis, or give it to hold: eaten in battle as soon as its holder is paralyzed.') },
  chesto_berry: { name: 'Chesto Berry', pocket: 'berries', price: 200, hold: true, use: true, berry: { cures: ['sleep'] }, desc: PG.t('Use it to wake a sleeping Pokémon, or give it to hold: eaten in battle as soon as its holder falls asleep.') },
  lum_berry:    { name: 'Lum Berry',    pocket: 'berries', price: 800, hold: true, use: true, berry: { cures: ['poison', 'burn', 'freeze', 'paralysis', 'sleep', 'confusion'] }, desc: PG.t('Use it to cure any status problem, or give it to hold: eaten in battle to cure any status problem or confusion at once.') },
  persim_berry: { name: 'Persim Berry', pocket: 'berries', price: 200, hold: true, berry: { cures: ['confusion'] },
    desc: PG.t('Hold it: eaten in battle as soon as its holder is confused, snapping it out of it.') },
  leppa_berry: { name: 'Leppa Berry', pocket: 'berries', price: 300, hold: true, berry: { restorePp: 10 },
    desc: PG.t('Hold it: eaten in battle when a move runs out of PP, restoring {pp} PP to it.', { pp: 10 }) },
  // berry.dislikedStat: tính cách giảm chỉ số này thì ghét vị quả, ăn xong bị lú lẫn như bản gốc
  figy_berry: { name: 'Figy Berry', pocket: 'berries', price: 600, hold: true, use: true, berry: { eatAt: 0.25, healRatio: 1 / 3, dislikedStat: 'atk' },
    desc: PG.t('Use it to restore a third of max HP, or give it to hold: eaten in battle when HP falls to a quarter. Pokémon whose nature lowers {stat} get confused.', { stat: PG.t('Attack') }) },
  wiki_berry: { name: 'Wiki Berry', pocket: 'berries', price: 600, hold: true, use: true, berry: { eatAt: 0.25, healRatio: 1 / 3, dislikedStat: 'spAtk' },
    desc: PG.t('Use it to restore a third of max HP, or give it to hold: eaten in battle when HP falls to a quarter. Pokémon whose nature lowers {stat} get confused.', { stat: PG.t('Sp. Atk') }) },
  mago_berry: { name: 'Mago Berry', pocket: 'berries', price: 600, hold: true, use: true, berry: { eatAt: 0.25, healRatio: 1 / 3, dislikedStat: 'spd' },
    desc: PG.t('Use it to restore a third of max HP, or give it to hold: eaten in battle when HP falls to a quarter. Pokémon whose nature lowers {stat} get confused.', { stat: PG.t('Speed') }) },
  aguav_berry: { name: 'Aguav Berry', pocket: 'berries', price: 600, hold: true, use: true, berry: { eatAt: 0.25, healRatio: 1 / 3, dislikedStat: 'spDef' },
    desc: PG.t('Use it to restore a third of max HP, or give it to hold: eaten in battle when HP falls to a quarter. Pokémon whose nature lowers {stat} get confused.', { stat: PG.t('Sp. Def') }) },
  iapapa_berry: { name: 'Iapapa Berry', pocket: 'berries', price: 600, hold: true, use: true, berry: { eatAt: 0.25, healRatio: 1 / 3, dislikedStat: 'def' },
    desc: PG.t('Use it to restore a third of max HP, or give it to hold: eaten in battle when HP falls to a quarter. Pokémon whose nature lowers {stat} get confused.', { stat: PG.t('Defense') }) },
  // quả tăng chỉ số lúc nguy (máu còn một phần tư): berry.boosts như chiêu tăng chỉ số; randomBoost: tăng ngẫu nhiên một chỉ số;
  // critMultiplier: tỉ lệ chí mạng tới lúc về bóng; resetsCooldown: hồi sức ngay để ra chiêu; sureHit: đòn kế tiếp không bị né
  liechi_berry: { name: 'Liechi Berry', pocket: 'berries', price: 1500, hold: true, berry: { eatAt: 0.25, boosts: { atk: 1 } },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, raising {stat}.', { stat: PG.t('Attack') }) },
  ganlon_berry: { name: 'Ganlon Berry', pocket: 'berries', price: 1500, hold: true, berry: { eatAt: 0.25, boosts: { def: 1 } },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, raising {stat}.', { stat: PG.t('Defense') }) },
  salac_berry: { name: 'Salac Berry', pocket: 'berries', price: 1500, hold: true, berry: { eatAt: 0.25, boosts: { spd: 1 } },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, raising {stat}.', { stat: PG.t('Speed') }) },
  petaya_berry: { name: 'Petaya Berry', pocket: 'berries', price: 1500, hold: true, berry: { eatAt: 0.25, boosts: { spAtk: 1 } },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, raising {stat}.', { stat: PG.t('Sp. Atk') }) },
  apicot_berry: { name: 'Apicot Berry', pocket: 'berries', price: 1500, hold: true, berry: { eatAt: 0.25, boosts: { spDef: 1 } },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, raising {stat}.', { stat: PG.t('Sp. Def') }) },
  starf_berry: { name: 'Starf Berry', pocket: 'berries', price: 3000, hold: true, berry: { eatAt: 0.25, randomBoost: 2 },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, sharply raising a random stat.') },
  lansat_berry: { name: 'Lansat Berry', pocket: 'berries', price: 3000, hold: true, berry: { eatAt: 0.25, critMultiplier: 4 },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter, making critical hits much likelier until it is recalled.') },
  micle_berry: { name: 'Micle Berry', pocket: 'berries', price: 2000, hold: true, berry: { eatAt: 0.25, sureHit: true },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter; its next hit cannot be dodged.') },
  custap_berry: { name: 'Custap Berry', pocket: 'berries', price: 2000, hold: true, berry: { eatAt: 0.25, resetsCooldown: true },
    desc: PG.t('Hold it: eaten in battle when HP falls to a quarter; it can move again at once.') },
  // quả phản ứng khi trúng đòn: berry.hitBy 'physical' / 'special' là loại đòn làm quả được ăn; foeHpRatio: bên đánh mất phần máu tối đa này;
  // superEffectiveHeal: trúng đòn khắc hệ thì hồi phần máu tối đa này
  enigma_berry: { name: 'Enigma Berry', pocket: 'berries', price: 2000, hold: true, berry: { superEffectiveHeal: 0.25 },
    desc: PG.t('Hold it: eaten in battle after a super-effective hit, restoring a quarter of max HP.') },
  jaboca_berry: { name: 'Jaboca Berry', pocket: 'berries', price: 1500, hold: true, berry: { hitBy: 'physical', foeHpRatio: 1 / 8 },
    desc: PG.t('Hold it: eaten in battle when hit by a physical move; the attacker loses an eighth of its max HP.') },
  rowap_berry: { name: 'Rowap Berry', pocket: 'berries', price: 1500, hold: true, berry: { hitBy: 'special', foeHpRatio: 1 / 8 },
    desc: PG.t('Hold it: eaten in battle when hit by a special move; the attacker loses an eighth of its max HP.') },
  kee_berry: { name: 'Kee Berry', pocket: 'berries', price: 1500, hold: true, berry: { hitBy: 'physical', boosts: { def: 1 } },
    desc: PG.t('Hold it: eaten in battle when hit by a physical move, raising {stat}.', { stat: PG.t('Defense') }) },
  maranga_berry: { name: 'Maranga Berry', pocket: 'berries', price: 1500, hold: true, berry: { hitBy: 'special', boosts: { spDef: 1 } },
    desc: PG.t('Hold it: eaten in battle when hit by a special move, raising {stat}.', { stat: PG.t('Sp. Def') }) },
  // quả giảm sát thương: berry.resist là hệ đòn; đòn khắc hệ đúng hệ đó chỉ còn một nửa sát thương (Chilan: mọi đòn hệ Thường, anyHit)
  occa_berry: { name: 'Occa Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'fire' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Fire') }) },
  passho_berry: { name: 'Passho Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'water' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Water') }) },
  wacan_berry: { name: 'Wacan Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'electric' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Electric') }) },
  rindo_berry: { name: 'Rindo Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'grass' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Grass') }) },
  yache_berry: { name: 'Yache Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'ice' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Ice') }) },
  chople_berry: { name: 'Chople Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'fighting' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Fighting') }) },
  kebia_berry: { name: 'Kebia Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'poison' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Poison') }) },
  shuca_berry: { name: 'Shuca Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'ground' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Ground') }) },
  coba_berry: { name: 'Coba Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'flying' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Flying') }) },
  payapa_berry: { name: 'Payapa Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'psychic' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Psychic') }) },
  tanga_berry: { name: 'Tanga Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'bug' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Bug') }) },
  charti_berry: { name: 'Charti Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'rock' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Rock') }) },
  kasib_berry: { name: 'Kasib Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'ghost' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Ghost') }) },
  haban_berry: { name: 'Haban Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'dragon' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Dragon') }) },
  colbur_berry: { name: 'Colbur Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'dark' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Dark') }) },
  babiri_berry: { name: 'Babiri Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'steel' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Steel') }) },
  roseli_berry: { name: 'Roseli Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'fairy' },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a super-effective {type}-type hit.', { type: PG.t('Fairy') }) },
  chilan_berry: { name: 'Chilan Berry', pocket: 'berries', price: 1000, hold: true, berry: { resist: 'normal', anyHit: true },
    desc: PG.t('Hold it: eaten in battle to halve the damage of a {type}-type hit.', { type: PG.t('Normal') }) },
  // Quả cho ăn: treat.friendship là độ thân thiết tăng khi cho Pokémon của mình ăn (growth-rules.js);
  // treat.catchRate nhân tỉ lệ bắt khi cho Pokémon hoang dã ăn trước lần ném bóng kế tiếp (catch-ui.js), như Razz Berry trong Pokémon GO
  nanab_berry:       { name: 'Nanab Berry',       pocket: 'berries', price: 150,  use: true, treat: { friendship: 0.5, catchRate: 1.2 },
    desc: PG.t('Feed it to your Pokémon for +{friendship} friendship, or to a wild Pokémon to make the next throw ×{rate} likelier to catch it.', { friendship: (0.5).toLocaleString(PG.lang), rate: (1.2).toLocaleString(PG.lang) }) },
  razz_berry:        { name: 'Razz Berry',        pocket: 'berries', price: 300,  use: true, treat: { friendship: 1, catchRate: 1.5 },
    desc: PG.t('Feed it to your Pokémon for +{friendship} friendship, or to a wild Pokémon to make the next throw ×{rate} likelier to catch it.', { friendship: 1, rate: (1.5).toLocaleString(PG.lang) }) },
  golden_razz_berry: { name: 'Golden Razz Berry', pocket: 'berries', price: 1500, use: true, treat: { friendship: 2.5, catchRate: 2.5 },
    desc: PG.t('Feed it to your Pokémon for +{friendship} friendship, or to a wild Pokémon to make the next throw ×{rate} likelier to catch it.', { friendship: (2.5).toLocaleString(PG.lang), rate: (2.5).toLocaleString(PG.lang) }) },
  // Quả mọng giảm điểm nỗ lực: effort.amount âm trừ điểm nỗ lực của effort.stat (growth-rules.js, changeEffort) để luyện lại chỉ số khác
  pomeg_berry:  { name: 'Pomeg Berry',  pocket: 'berries', price: 500, use: true, effort: { stat: 'hp', amount: -10 },    desc: PG.t('Lowers a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: 'HP', amount: 10 }) },
  kelpsy_berry: { name: 'Kelpsy Berry', pocket: 'berries', price: 500, use: true, effort: { stat: 'atk', amount: -10 },   desc: PG.t('Lowers a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Attack'), amount: 10 }) },
  qualot_berry: { name: 'Qualot Berry', pocket: 'berries', price: 500, use: true, effort: { stat: 'def', amount: -10 },   desc: PG.t('Lowers a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Defense'), amount: 10 }) },
  hondew_berry: { name: 'Hondew Berry', pocket: 'berries', price: 500, use: true, effort: { stat: 'spAtk', amount: -10 }, desc: PG.t('Lowers a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Sp. Atk'), amount: 10 }) },
  grepa_berry:  { name: 'Grepa Berry',  pocket: 'berries', price: 500, use: true, effort: { stat: 'spDef', amount: -10 }, desc: PG.t('Lowers a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Sp. Def'), amount: 10 }) },
  tamato_berry: { name: 'Tamato Berry', pocket: 'berries', price: 500, use: true, effort: { stat: 'spd', amount: -10 },   desc: PG.t('Lowers a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Speed'), amount: 10 }) },
  // Vật phẩm tiến hoá: dùng từ túi cho loài có evolves.item là món này (src/data/pokemon/evolution-data.js).
  // Loài tiến hoá khi trao đổi trong game gốc thì dùng món đó từ túi; không cần món gì thì dùng Linking Cord như Legends: Arceus.
  thunder_stone: { name: 'Thunder Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Pikachu into Raichu.') },
  // Đá Lửa/Nước/Lá/Mặt Trăng: bán sẵn dù chưa loài nào trong game dùng được (Growlithe, Staryu… chưa có); thêm loài thì chạy lại tools/import-evolution-data.mjs
  fire_stone:    { name: 'Fire Stone',    pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Growlithe into Arcanine.') },
  water_stone:   { name: 'Water Stone',   pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Staryu into Starmie.') },
  leaf_stone:    { name: 'Leaf Stone',    pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Exeggcute into Exeggutor.') },
  moon_stone:    { name: 'Moon Stone',    pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Clefairy into Clefable.') },
  linking_cord:  { name: 'Linking Cord',  pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A cord that makes Pokémon that evolve by trading evolve, like Machoke into Machamp.') },
  metal_coat:    { name: 'Metal Coat',    pocket: 'items', price: 3000, use: true, evolution: true, hold: true, boostType: 'steel',
    desc: PG.t('A special metallic film that makes certain Pokémon evolve, like Onix into Steelix. Held: {type}-type moves hit 20% harder.', { type: PG.t('Steel') }) },
  protector:     { name: 'Protector',     pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A heavy protective item that makes Rhydon evolve into Rhyperior.') },
  electirizer:   { name: 'Electirizer',   pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A box packed with electric energy that makes Electabuzz evolve into Electivire.') },
  razor_claw:    { name: 'Razor Claw',    pocket: 'items', price: 3000, use: true, evolution: true, hold: true, critMultiplier: 2,
    desc: PG.t('A sharply hooked claw that makes Sneasel evolve into Weavile. Held: lands critical hits twice as often.') },
  prism_scale:   { name: 'Prism Scale',   pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A mysterious rainbow scale that makes Feebas evolve into Milotic.') },
  peat_block:    { name: 'Peat Block',    pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A block of muddy material that makes Ursaring evolve into Ursaluna.') },
  metal_alloy:   { name: 'Metal Alloy',   pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar metal that makes Duraludon evolve into Archaludon.') },
  sun_stone: { name: 'Sun Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Sunkern into Sunflora.') },
  shiny_stone: { name: 'Shiny Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Togetic into Togekiss.') },
  dusk_stone: { name: 'Dusk Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Murkrow into Honchkrow.') },
  dawn_stone: { name: 'Dawn Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Kirlia into Gallade.') },
  ice_stone: { name: 'Ice Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar stone that makes certain Pokémon evolve, like Crabrawler into Crabominable.') },
  oval_stone: { name: 'Oval Stone', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A peculiar round stone that makes Happiny evolve into Chansey.') },
  dragon_scale: { name: 'Dragon Scale', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A thick, tough scale that makes Seadra evolve into Kingdra.') },
  up_grade: { name: 'Up-Grade', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A transparent device that makes Porygon evolve into Porygon2.') },
  dubious_disc: { name: 'Dubious Disc', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A disc overflowing with dubious data that makes Porygon2 evolve into Porygon-Z.') },
  magmarizer: { name: 'Magmarizer', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A box packed with magma energy that makes Magmar evolve into Magmortar.') },
  reaper_cloth: { name: 'Reaper Cloth', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A cloth imbued with spiritual energy that makes Dusclops evolve into Dusknoir.') },
  sachet: { name: 'Sachet', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A sachet of fragrant perfume that makes Spritzee evolve into Aromatisse.') },
  whipped_dream: { name: 'Whipped Dream', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A soft, sweet treat that makes Swirlix evolve into Slurpuff.') },
  black_augurite: { name: 'Black Augurite', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A glassy black stone that makes Scyther evolve into Kleavor.') },
  tart_apple: { name: 'Tart Apple', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A sour apple that makes Applin evolve into Flapple.') },
  sweet_apple: { name: 'Sweet Apple', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A very sweet apple that makes Applin evolve into Appletun.') },
  syrupy_apple: { name: 'Syrupy Apple', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('An apple full of syrup that makes Applin evolve into Dipplin.') },
  cracked_pot: { name: 'Cracked Pot', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A cracked teapot that makes Sinistea evolve into Polteageist.') },
  chipped_pot: { name: 'Chipped Pot', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A chipped teapot that makes Antique Form Sinistea evolve into Polteageist.') },
  unremarkable_teacup: { name: 'Unremarkable Teacup', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A cracked teacup that makes Poltchageist evolve into Sinistcha.') },
  masterpiece_teacup: { name: 'Masterpiece Teacup', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A chipped teacup that makes Artisan Form Poltchageist evolve into Sinistcha.') },
  galarica_cuff: { name: 'Galarica Cuff', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A bracelet woven from Galarica Twigs that makes Galarian Slowpoke evolve into Galarian Slowbro.') },
  galarica_wreath: { name: 'Galarica Wreath', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('A wreath woven from Galarica Twigs that makes Galarian Slowpoke evolve into Galarian Slowking.') },
  auspicious_armor: { name: 'Auspicious Armor', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('Armor that wards off evil and makes Charcadet evolve into Armarouge.') },
  malicious_armor: { name: 'Malicious Armor', pocket: 'items', price: 3000, use: true, evolution: true, desc: PG.t('Armor full of resentment that makes Charcadet evolve into Ceruledge.') },
  // ---------- Đồ chiến đấu (ngăn battle): món cầm có tác dụng trong trận, luật ở src/features/battle/held-item-rules.js và battle-engine.js
  // Vật phẩm cầm tăng 20% sức chiêu một hệ như bản gốc (boostType; boostPower nếu khác 20%). Hệ Thép dùng Iron Plate vì Metal Coat ở game này là vật phẩm tiến hoá
  silk_scarf:     { name: 'Silk Scarf',     pocket: 'battle', price: 2000, hold: true, boostType: 'normal',   desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Normal') }) },
  charcoal:       { name: 'Charcoal',       pocket: 'battle', price: 2000, hold: true, boostType: 'fire',     desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Fire') }) },
  mystic_water:   { name: 'Mystic Water',   pocket: 'battle', price: 2000, hold: true, boostType: 'water',    desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Water') }) },
  miracle_seed:   { name: 'Miracle Seed',   pocket: 'battle', price: 2000, hold: true, boostType: 'grass',    desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Grass') }) },
  magnet:         { name: 'Magnet',         pocket: 'battle', price: 2000, hold: true, boostType: 'electric', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Electric') }) },
  never_melt_ice: { name: 'Never-Melt Ice', pocket: 'battle', price: 2000, hold: true, boostType: 'ice',      desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Ice') }) },
  black_belt:     { name: 'Black Belt',     pocket: 'battle', price: 2000, hold: true, boostType: 'fighting', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Fighting') }) },
  poison_barb:    { name: 'Poison Barb',    pocket: 'battle', price: 2000, hold: true, boostType: 'poison',   desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Poison') }) },
  soft_sand:      { name: 'Soft Sand',      pocket: 'battle', price: 2000, hold: true, boostType: 'ground',   desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Ground') }) },
  sharp_beak:     { name: 'Sharp Beak',     pocket: 'battle', price: 2000, hold: true, boostType: 'flying',   desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Flying') }) },
  twisted_spoon:  { name: 'Twisted Spoon',  pocket: 'battle', price: 2000, hold: true, boostType: 'psychic',  desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Psychic') }) },
  silver_powder:  { name: 'Silver Powder',  pocket: 'battle', price: 2000, hold: true, boostType: 'bug',      desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Bug') }) },
  hard_stone:     { name: 'Hard Stone',     pocket: 'battle', price: 2000, hold: true, boostType: 'rock',     desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Rock') }) },
  spell_tag:      { name: 'Spell Tag',      pocket: 'battle', price: 2000, hold: true, boostType: 'ghost',    desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Ghost') }) },
  dragon_fang:    { name: 'Dragon Fang',    pocket: 'battle', price: 2000, hold: true, boostType: 'dragon',   desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Dragon') }) },
  black_glasses:  { name: 'Black Glasses',  pocket: 'battle', price: 2000, hold: true, boostType: 'dark',     desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Dark') }) },
  fairy_feather:  { name: 'Fairy Feather',  pocket: 'battle', price: 2000, hold: true, boostType: 'fairy',    desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Fairy') }) },
  // Plate của Arceus (duyệt 2026-12-16): cầm thì tăng 20% sức chiêu một hệ như Charcoal; dùng lên Arceus thì mất, con đó nhớ hệ ấy mãi
  // (remembered: usedFormItems, form-rules.js listRememberedForms) và chọn hệ trên trang chi tiết. Không bán ở Mart (sold: false):
  // nằm rải trên bản đồ từ GĐ 8
  flame_plate: { name: 'Flame Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'fire', use: true, remembered: true, sold: false, forms: ["Arceus-Fire"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Fire') }) },
  splash_plate: { name: 'Splash Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'water', use: true, remembered: true, sold: false, forms: ["Arceus-Water"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Water') }) },
  zap_plate: { name: 'Zap Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'electric', use: true, remembered: true, sold: false, forms: ["Arceus-Electric"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Electric') }) },
  meadow_plate: { name: 'Meadow Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'grass', use: true, remembered: true, sold: false, forms: ["Arceus-Grass"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Grass') }) },
  icicle_plate: { name: 'Icicle Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'ice', use: true, remembered: true, sold: false, forms: ["Arceus-Ice"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Ice') }) },
  fist_plate: { name: 'Fist Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'fighting', use: true, remembered: true, sold: false, forms: ["Arceus-Fighting"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Fighting') }) },
  toxic_plate: { name: 'Toxic Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'poison', use: true, remembered: true, sold: false, forms: ["Arceus-Poison"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Poison') }) },
  earth_plate: { name: 'Earth Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'ground', use: true, remembered: true, sold: false, forms: ["Arceus-Ground"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Ground') }) },
  sky_plate: { name: 'Sky Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'flying', use: true, remembered: true, sold: false, forms: ["Arceus-Flying"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Flying') }) },
  mind_plate: { name: 'Mind Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'psychic', use: true, remembered: true, sold: false, forms: ["Arceus-Psychic"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Psychic') }) },
  insect_plate: { name: 'Insect Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'bug', use: true, remembered: true, sold: false, forms: ["Arceus-Bug"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Bug') }) },
  stone_plate: { name: 'Stone Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'rock', use: true, remembered: true, sold: false, forms: ["Arceus-Rock"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Rock') }) },
  spooky_plate: { name: 'Spooky Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'ghost', use: true, remembered: true, sold: false, forms: ["Arceus-Ghost"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Ghost') }) },
  draco_plate: { name: 'Draco Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'dragon', use: true, remembered: true, sold: false, forms: ["Arceus-Dragon"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Dragon') }) },
  dread_plate: { name: 'Dread Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'dark', use: true, remembered: true, sold: false, forms: ["Arceus-Dark"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Dark') }) },
  iron_plate: { name: 'Iron Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'steel', use: true, remembered: true, sold: false, forms: ["Arceus-Steel"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Steel') }) },
  pixie_plate: { name: 'Pixie Plate', pocket: 'battle', price: 2000, hold: true, boostType: 'fairy', use: true, remembered: true, sold: false, forms: ["Arceus-Fairy"],
    desc: PG.t('Hold it: {type}-type moves hit 20% harder. Use it on Arceus: it is used up, and Arceus can take on the {type} type from then on.', { type: PG.t('Fairy') }) },
  // Incense: năm loại tăng sức một hệ; Lax Incense làm đòn đối thủ đôi khi trượt; Full Incense làm hồi sức chậm hơn (bản gốc: luôn ra đòn sau)
  sea_incense: { name: 'Sea Incense', pocket: 'battle', price: 2000, hold: true, boostType: 'water', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Water') }) },
  wave_incense: { name: 'Wave Incense', pocket: 'battle', price: 2000, hold: true, boostType: 'water', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Water') }) },
  rose_incense: { name: 'Rose Incense', pocket: 'battle', price: 2000, hold: true, boostType: 'grass', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Grass') }) },
  rock_incense: { name: 'Rock Incense', pocket: 'battle', price: 2000, hold: true, boostType: 'rock', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Rock') }) },
  odd_incense: { name: 'Odd Incense', pocket: 'battle', price: 2000, hold: true, boostType: 'psychic', desc: PG.t('Hold it: {type}-type moves hit 20% harder.', { type: PG.t('Psychic') }) },
  lax_incense:  { name: 'Lax Incense',  pocket: 'battle', price: 3000, hold: true, evasion: 0.1, desc: PG.t('Hold it: foes\' attacks sometimes miss it (10%).') },
  full_incense: { name: 'Full Incense', pocket: 'battle', price: 1000, hold: true, cooldownMultiplier: 1.2, desc: PG.t('Hold it: it takes 20% longer to recover after each move.') },
  // Pink Bow, Polkadot Bow của thế hệ 2: đòn hệ Thường mạnh hơn 10%
  pink_bow:     { name: 'Pink Bow',     pocket: 'battle', price: 1000, hold: true, boostType: 'normal', boostPower: 1.1, desc: PG.t('Hold it: {type}-type moves hit 10% harder.', { type: PG.t('Normal') }) },
  polkadot_bow: { name: 'Polkadot Bow', pocket: 'battle', price: 1000, hold: true, boostType: 'normal', boostPower: 1.1, desc: PG.t('Hold it: {type}-type moves hit 10% harder.', { type: PG.t('Normal') }) },
  // Gem (gemType): đòn đầu tiên đúng hệ mạnh hơn 30% rồi viên đá vỡ (GEM_POWER)
  normal_gem: { name: 'Normal Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'normal', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Normal') }) },
  fire_gem: { name: 'Fire Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'fire', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Fire') }) },
  water_gem: { name: 'Water Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'water', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Water') }) },
  electric_gem: { name: 'Electric Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'electric', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Electric') }) },
  grass_gem: { name: 'Grass Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'grass', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Grass') }) },
  ice_gem: { name: 'Ice Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'ice', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Ice') }) },
  fighting_gem: { name: 'Fighting Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'fighting', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Fighting') }) },
  poison_gem: { name: 'Poison Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'poison', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Poison') }) },
  ground_gem: { name: 'Ground Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'ground', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Ground') }) },
  flying_gem: { name: 'Flying Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'flying', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Flying') }) },
  psychic_gem: { name: 'Psychic Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'psychic', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Psychic') }) },
  bug_gem: { name: 'Bug Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'bug', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Bug') }) },
  rock_gem: { name: 'Rock Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'rock', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Rock') }) },
  ghost_gem: { name: 'Ghost Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'ghost', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Ghost') }) },
  dragon_gem: { name: 'Dragon Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'dragon', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Dragon') }) },
  dark_gem: { name: 'Dark Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'dark', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Dark') }) },
  steel_gem: { name: 'Steel Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'steel', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Steel') }) },
  fairy_gem: { name: 'Fairy Gem', pocket: 'battle', price: 1500, hold: true, gemType: 'fairy', desc: PG.t('Hold it: its first {type}-type hit is 30% stronger, then the Gem shatters.', { type: PG.t('Fairy') }) },
  // Choice: chỉ số ×1,5 nhưng chỉ dùng được chiêu đầu tiên của lượt ra sân (choiceLock); Assault Vest cấm chiêu không gây sát thương
  choice_band:  { name: 'Choice Band',  pocket: 'battle', price: 10000, hold: true, choiceLock: true, statMultipliers: { atk: 1.5 },
    desc: PG.t('Hold it: {stat} ×1.5, but it can only use the first move it picks until it leaves the field.', { stat: PG.t('Attack') }) },
  choice_specs: { name: 'Choice Specs', pocket: 'battle', price: 10000, hold: true, choiceLock: true, statMultipliers: { spAtk: 1.5 },
    desc: PG.t('Hold it: {stat} ×1.5, but it can only use the first move it picks until it leaves the field.', { stat: PG.t('Sp. Atk') }) },
  choice_scarf: { name: 'Choice Scarf', pocket: 'battle', price: 10000, hold: true, choiceLock: true, statMultipliers: { spd: 1.5 },
    desc: PG.t('Hold it: {stat} ×1.5, but it can only use the first move it picks until it leaves the field.', { stat: PG.t('Speed') }) },
  assault_vest: { name: 'Assault Vest', pocket: 'battle', price: 10000, hold: true, noStatusMoves: true, statMultipliers: { spDef: 1.5 },
    desc: PG.t('Hold it: Sp. Def ×1.5, but it can only use moves that deal damage.') },
  eviolite:     { name: 'Eviolite',     pocket: 'battle', price: 8000, hold: true, needsEvolution: true, statMultipliers: { def: 1.5, spDef: 1.5 },
    desc: PG.t('Hold it: Defense and Sp. Def ×1.5 for a Pokémon that can still evolve.') },
  // damageBoost: đòn được tăng sức (moves: all / physical / special / superEffective); hitRecoil: phần máu tối đa mất sau mỗi đòn
  life_orb:     { name: 'Life Orb',     pocket: 'battle', price: 10000, hold: true, damageBoost: { multiplier: 1.3, moves: 'all' }, hitRecoil: 0.1,
    desc: PG.t('Hold it: its attacks hit 30% harder, but each hit costs it 10% of its max HP.') },
  expert_belt:  { name: 'Expert Belt',  pocket: 'battle', price: 6000, hold: true, damageBoost: { multiplier: 1.2, moves: 'superEffective' },
    desc: PG.t('Hold it: super-effective hits deal 20% more damage.') },
  muscle_band:  { name: 'Muscle Band',  pocket: 'battle', price: 4000, hold: true, damageBoost: { multiplier: 1.1, moves: 'physical' },
    desc: PG.t('Hold it: physical moves hit 10% harder.') },
  wise_glasses: { name: 'Wise Glasses', pocket: 'battle', price: 4000, hold: true, damageBoost: { multiplier: 1.1, moves: 'special' },
    desc: PG.t('Hold it: special moves hit 10% harder.') },
  metronome:    { name: 'Metronome',    pocket: 'battle', price: 6000, hold: true, metronome: true,
    desc: PG.t('Hold it: using the same move again and again makes it 20% stronger each time, up to double.') },
  // tick: phần máu tối đa hồi (dương) / mất (âm) mỗi HELD_ITEM_TICK_SECONDS giây trên sân
  leftovers:    { name: 'Leftovers',    pocket: 'battle', price: 8000, hold: true, tick: { hpRatio: 1 / 16 },
    desc: PG.t('Hold it: restores 1/16 of its max HP every few seconds in battle.') },
  black_sludge: { name: 'Black Sludge', pocket: 'battle', price: 6000, hold: true, tick: { hpRatio: 1 / 16, nonPoisonHpRatio: -1 / 8 },
    desc: PG.t('Hold it: a Poison type restores 1/16 of its max HP every few seconds; any other type loses 1/8.') },
  sticky_barb:  { name: 'Sticky Barb',  pocket: 'battle', price: 1000, hold: true, tick: { hpRatio: -1 / 8 }, sticky: true,
    desc: PG.t('Hold it: loses 1/8 of its max HP every few seconds. It latches on to an empty-handed foe that touches it.') },
  shell_bell:   { name: 'Shell Bell',   pocket: 'battle', price: 6000, hold: true, damageHeal: 1 / 8,
    desc: PG.t('Hold it: heals 1/8 of the damage it deals.') },
  big_root:     { name: 'Big Root',     pocket: 'battle', price: 3000, hold: true, drainBoost: 1.3,
    desc: PG.t('Hold it: HP-draining moves restore 30% more HP.') },
  // món phản đòn và trụ lại
  rocky_helmet: { name: 'Rocky Helmet', pocket: 'battle', price: 6000, hold: true, contactDamage: 1 / 6,
    desc: PG.t('Hold it: a foe that hits it with a contact move loses 1/6 of its max HP.') },
  focus_sash:   { name: 'Focus Sash',   pocket: 'battle', price: 4000, hold: true, endure: { fullHp: true },
    desc: PG.t('Hold it: at full HP, it survives a knockout hit with 1 HP. Single use.') },
  focus_band:   { name: 'Focus Band',   pocket: 'battle', price: 5000, hold: true, endure: { chance: 0.1 },
    desc: PG.t('Hold it: 10% chance to survive a knockout hit with 1 HP.') },
  weakness_policy: { name: 'Weakness Policy', pocket: 'battle', price: 4000, hold: true, superEffectiveBoosts: { atk: 2, spAtk: 2 },
    desc: PG.t('Hold it: when hit by a super-effective move, its Attack and Sp. Atk rise sharply. Single use.') },
  air_balloon:  { name: 'Air Balloon',  pocket: 'battle', price: 2000, hold: true, airBalloon: true,
    desc: PG.t('Hold it: Ground-type moves miss it until the balloon pops on the first hit.') },
  // hitByType: trúng đòn đúng hệ thì tăng chỉ số rồi mất
  absorb_bulb:  { name: 'Absorb Bulb',  pocket: 'battle', price: 2000, hold: true, hitByType: { type: 'water', boosts: { spAtk: 1 } },
    desc: PG.t('Hold it: when hit by a {type}-type move, its {stat} rises. Single use.', { type: PG.t('Water'), stat: PG.t('Sp. Atk') }) },
  cell_battery: { name: 'Cell Battery', pocket: 'battle', price: 2000, hold: true, hitByType: { type: 'electric', boosts: { atk: 1 } },
    desc: PG.t('Hold it: when hit by a {type}-type move, its {stat} rises. Single use.', { type: PG.t('Electric'), stat: PG.t('Attack') }) },
  luminous_moss: { name: 'Luminous Moss', pocket: 'battle', price: 2000, hold: true, hitByType: { type: 'water', boosts: { spDef: 1 } },
    desc: PG.t('Hold it: when hit by a {type}-type move, its {stat} rises. Single use.', { type: PG.t('Water'), stat: PG.t('Sp. Def') }) },
  snowball:     { name: 'Snowball',     pocket: 'battle', price: 2000, hold: true, hitByType: { type: 'ice', boosts: { atk: 1 } },
    desc: PG.t('Hold it: when hit by a {type}-type move, its {stat} rises. Single use.', { type: PG.t('Ice'), stat: PG.t('Attack') }) },
  // làm khựng, chí mạng
  kings_rock:   { name: "King's Rock",  pocket: 'battle', price: 5000, hold: true, flinchChance: 0.1, use: true, evolution: true,
    desc: PG.t('Hold it: its attacks have a 10% chance to make the foe flinch. It also makes certain Pokémon evolve, like Poliwhirl into Politoed.') },
  razor_fang:   { name: 'Razor Fang',   pocket: 'battle', price: 5000, hold: true, flinchChance: 0.1, use: true, evolution: true,
    desc: PG.t('Hold it: its attacks have a 10% chance to make the foe flinch. It also makes Gligar evolve into Gliscor.') },
  scope_lens:   { name: 'Scope Lens',   pocket: 'battle', price: 5000, hold: true, critMultiplier: 2,
    desc: PG.t('Hold it: lands critical hits twice as often.') },
  // trạng thái, chỉ số
  flame_orb:    { name: 'Flame Orb',    pocket: 'battle', price: 1000, hold: true, statusOrb: { kind: 'burn' },
    desc: PG.t('Hold it: the holder gets burned a few seconds into battle.') },
  toxic_orb:    { name: 'Toxic Orb',    pocket: 'battle', price: 1000, hold: true, statusOrb: { kind: 'poison', toxic: true },
    desc: PG.t('Hold it: the holder gets badly poisoned a few seconds into battle.') },
  white_herb:   { name: 'White Herb',   pocket: 'battle', price: 3000, hold: true, restoresDrops: true,
    desc: PG.t('Hold it: lowered stats go back to normal. Single use.') },
  mirror_herb:  { name: 'Mirror Herb',  pocket: 'battle', price: 3000, hold: true, copiesBoosts: true,
    desc: PG.t('Hold it: when the foe raises its stats, the holder copies the raise. Single use.') },
  clear_amulet: { name: 'Clear Amulet', pocket: 'battle', price: 6000, hold: true, blocksDrops: true,
    desc: PG.t('Hold it: foes cannot lower its stats.') },
  covert_cloak: { name: 'Covert Cloak', pocket: 'battle', price: 6000, hold: true, blocksSecondary: true,
    desc: PG.t('Hold it: protects it from the added effects of foes\' moves, like flinching or a burn.') },
  protective_pads: { name: 'Protective Pads', pocket: 'battle', price: 5000, hold: true, noContactEffects: true,
    desc: PG.t('Hold it: its contact moves are safe from Rocky Helmet and Sticky Barb.') },
  // thời tiết, vùng nguy hiểm trên sân
  utility_umbrella: { name: 'Utility Umbrella', pocket: 'battle', price: 5000, hold: true, ignoresWeather: true,
    desc: PG.t('Hold it: rain and harsh sunlight do not change the power of its moves or of moves that hit it.') },
  safety_goggles: { name: 'Safety Goggles', pocket: 'battle', price: 5000, hold: true, weatherChipImmune: true,
    desc: PG.t('Hold it: takes no damage from sandstorms or hail.') },
  heavy_duty_boots: { name: 'Heavy-Duty Boots', pocket: 'battle', price: 5000, hold: true, hazardImmune: true,
    desc: PG.t('Hold it: takes no damage from poison pools, fire and other dangers on the field.') },
  damp_rock:    { name: 'Damp Rock',    pocket: 'battle', price: 4000, hold: true, weatherRock: 'rain',
    desc: PG.t('Hold it: rain it summons lasts 60% longer.') },
  heat_rock:    { name: 'Heat Rock',    pocket: 'battle', price: 4000, hold: true, weatherRock: 'sun',
    desc: PG.t('Hold it: harsh sunlight it summons lasts 60% longer.') },
  smooth_rock:  { name: 'Smooth Rock',  pocket: 'battle', price: 4000, hold: true, weatherRock: 'sand',
    desc: PG.t('Hold it: sandstorms it summons last 60% longer.') },
  icy_rock:     { name: 'Icy Rock',     pocket: 'battle', price: 4000, hold: true, weatherRock: 'hail',
    desc: PG.t('Hold it: hail it summons lasts 60% longer.') },
  // hệ, tốc độ, né
  ring_target:  { name: 'Ring Target',  pocket: 'battle', price: 2000, hold: true, ringTarget: true,
    desc: PG.t('Hold it: moves its type would normally make it immune to can hit it.') },
  iron_ball:    { name: 'Iron Ball',    pocket: 'battle', price: 1000, hold: true, grounded: true, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: Speed is halved, and Ground-type moves hit it even if it is a Flying type.') },
  quick_claw:   { name: 'Quick Claw',   pocket: 'battle', price: 5000, hold: true, quickClawChance: 0.2,
    desc: PG.t('Hold it: 20% chance to recover twice as fast after a move.') },
  lagging_tail: { name: 'Lagging Tail', pocket: 'battle', price: 1000, hold: true, cooldownMultiplier: 1.2,
    desc: PG.t('Hold it: it takes 20% longer to recover after each move.') },
  bright_powder: { name: 'Bright Powder', pocket: 'battle', price: 5000, hold: true, evasion: 0.1,
    desc: PG.t('Hold it: foes\' attacks sometimes miss it (10%).') },
  berry_juice:  { name: 'Berry Juice',  pocket: 'battle', price: 300, hold: true, berry: { eatAt: 0.5, healHp: 20 },
    desc: PG.t('Hold it: drunk in battle when HP falls to half, restoring 20 HP.') },
  // món riêng của loài (forSpecies, theo id loài trong game): chỉ có tác dụng khi đúng loài đó cầm
  light_ball:   { name: 'Light Ball',   pocket: 'battle', price: 5000, hold: true, forSpecies: ['pikachu'], statMultipliers: { atk: 2, spAtk: 2 },
    desc: PG.t('If Pikachu holds it, its Attack and Sp. Atk are doubled.') },
  thick_club:   { name: 'Thick Club',   pocket: 'battle', price: 5000, hold: true, forSpecies: ['cubone', 'marowak', 'marowak_alola'], statMultipliers: { atk: 2 },
    desc: PG.t('If Cubone or Marowak holds it, its Attack is doubled.') },
  leek:         { name: 'Leek',         pocket: 'battle', price: 5000, hold: true, forSpecies: ['farfetchd', 'farfetchd_galar', 'sirfetchd'], critMultiplier: 3,
    desc: PG.t('If Farfetch\'d or Sirfetch\'d holds it, it lands critical hits three times as often.') },
  lucky_punch:  { name: 'Lucky Punch',  pocket: 'battle', price: 5000, hold: true, forSpecies: ['chansey'], critMultiplier: 3,
    desc: PG.t('If Chansey holds it, it lands critical hits three times as often.') },
  deep_sea_tooth: { name: 'Deep Sea Tooth', pocket: 'battle', price: 5000, hold: true, forSpecies: ['clamperl'], statMultipliers: { spAtk: 2 }, use: true, evolution: true,
    desc: PG.t('If Clamperl holds it, its Sp. Atk is doubled. It also makes Clamperl evolve into Huntail.') },
  deep_sea_scale: { name: 'Deep Sea Scale', pocket: 'battle', price: 5000, hold: true, forSpecies: ['clamperl'], statMultipliers: { spDef: 2 }, use: true, evolution: true,
    desc: PG.t('If Clamperl holds it, its Sp. Def is doubled. It also makes Clamperl evolve into Gorebyss.') },
  metal_powder: { name: 'Metal Powder', pocket: 'battle', price: 5000, hold: true, forSpecies: ['ditto'], statMultipliers: { def: 2 },
    desc: PG.t('If Ditto holds it, its Defense is doubled.') },
  quick_powder: { name: 'Quick Powder', pocket: 'battle', price: 5000, hold: true, forSpecies: ['ditto'], statMultipliers: { spd: 2 },
    desc: PG.t('If Ditto holds it, its Speed is doubled.') },
  soul_dew:     { name: 'Soul Dew',     pocket: 'battle', price: 10000, hold: true, forSpecies: ['latias', 'latios'], boostTypes: ['dragon', 'psychic'],
    desc: PG.t('If Latias or Latios holds it, its {types} moves hit 20% harder.', { types: PG.t('Dragon- and Psychic-type') }) },
  adamant_orb:  { name: 'Adamant Orb',  pocket: 'battle', price: 10000, hold: true, forSpecies: ['dialga'], boostTypes: ['steel', 'dragon'],
    desc: PG.t('If Dialga holds it, its {types} moves hit 20% harder.', { types: PG.t('Steel- and Dragon-type') }) },
  adamant_crystal: { name: 'Adamant Crystal', pocket: 'battle', price: 10000, hold: true, forSpecies: ['dialga', 'dialga_origin'], boostTypes: ['steel', 'dragon'],
    desc: PG.t('If {species} holds it, it takes its Origin Forme and its {types} moves hit 20% harder.', { species: 'Dialga', types: PG.t('Steel- and Dragon-type') }) },
  lustrous_orb: { name: 'Lustrous Orb', pocket: 'battle', price: 10000, hold: true, forSpecies: ['palkia'], boostTypes: ['water', 'dragon'],
    desc: PG.t('If Palkia holds it, its {types} moves hit 20% harder.', { types: PG.t('Water- and Dragon-type') }) },
  lustrous_globe: { name: 'Lustrous Globe', pocket: 'battle', price: 10000, hold: true, forSpecies: ['palkia', 'palkia_origin'], boostTypes: ['water', 'dragon'],
    desc: PG.t('If {species} holds it, it takes its Origin Forme and its {types} moves hit 20% harder.', { species: 'Palkia', types: PG.t('Water- and Dragon-type') }) },
  griseous_orb: { name: 'Griseous Orb', pocket: 'battle', price: 10000, hold: true, forSpecies: ['giratina'], boostTypes: ['ghost', 'dragon'],
    desc: PG.t('If Giratina holds it, its {types} moves hit 20% harder.', { types: PG.t('Ghost- and Dragon-type') }) },
  griseous_core: { name: 'Griseous Core', pocket: 'battle', price: 10000, hold: true, forSpecies: ['giratina', 'giratina_origin'], boostTypes: ['ghost', 'dragon'],
    desc: PG.t('If {species} holds it, it takes its Origin Forme and its {types} moves hit 20% harder.', { species: 'Giratina', types: PG.t('Ghost- and Dragon-type') }) },
  exp_share:  { name: 'Exp. Share', pocket: 'items', price: 1500, hold: true,
    desc: PG.t('Give it to a Pokémon. It earns full XP from every battle you win, even if it never fought.') },
  // ---------- Đồ luyện Pokémon (ngăn training)
  // Vitamin, lông vũ: effort.amount điểm nỗ lực cộng vào effort.stat, vẫn giữ giới hạn 252 / 510 (growth-rules.js, changeEffort)
  hp_up:   { name: 'HP Up',   pocket: 'training', price: 5000, use: true, effort: { stat: 'hp', amount: 10 },    desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: 'HP', amount: 10 }) },
  protein: { name: 'Protein', pocket: 'training', price: 5000, use: true, effort: { stat: 'atk', amount: 10 },   desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Attack'), amount: 10 }) },
  iron:    { name: 'Iron',    pocket: 'training', price: 5000, use: true, effort: { stat: 'def', amount: 10 },   desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Defense'), amount: 10 }) },
  calcium: { name: 'Calcium', pocket: 'training', price: 5000, use: true, effort: { stat: 'spAtk', amount: 10 }, desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Sp. Atk'), amount: 10 }) },
  zinc:    { name: 'Zinc',    pocket: 'training', price: 5000, use: true, effort: { stat: 'spDef', amount: 10 }, desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Sp. Def'), amount: 10 }) },
  carbos:  { name: 'Carbos',  pocket: 'training', price: 5000, use: true, effort: { stat: 'spd', amount: 10 },   desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Speed'), amount: 10 }) },
  health_feather: { name: 'Health Feather', pocket: 'training', price: 300, use: true, effort: { stat: 'hp', amount: 1 },    desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: 'HP', amount: 1 }) },
  muscle_feather: { name: 'Muscle Feather', pocket: 'training', price: 300, use: true, effort: { stat: 'atk', amount: 1 },   desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Attack'), amount: 1 }) },
  resist_feather: { name: 'Resist Feather', pocket: 'training', price: 300, use: true, effort: { stat: 'def', amount: 1 },   desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Defense'), amount: 1 }) },
  genius_feather: { name: 'Genius Feather', pocket: 'training', price: 300, use: true, effort: { stat: 'spAtk', amount: 1 }, desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Sp. Atk'), amount: 1 }) },
  clever_feather: { name: 'Clever Feather', pocket: 'training', price: 300, use: true, effort: { stat: 'spDef', amount: 1 }, desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Sp. Def'), amount: 1 }) },
  swift_feather:  { name: 'Swift Feather',  pocket: 'training', price: 300, use: true, effort: { stat: 'spd', amount: 1 },   desc: PG.t('Raises a Pokémon\'s {stat} effort points (EV) by {amount}.', { stat: PG.t('Speed'), amount: 1 }) },
  // ivTraining: Bottle Cap nâng một IV người chơi chọn ('one'), Gold Bottle Cap nâng cả sáu ('all'); cấp tối thiểu CONFIG.HYPER_TRAINING_LEVEL
  bottle_cap:      { name: 'Bottle Cap',      pocket: 'training', price: 25000,  use: true, ivTraining: 'one', desc: PG.t('Raises one IV of your choice to the max (31). The Pokémon must be Lv {level} or higher.', { level: PG.CONFIG.HYPER_TRAINING_LEVEL }) },
  // gmaxFactor: Max Soup cho Pokémon có dạng Gigantamax (battle/max-move-rules.js) mang G-Max Factor
  max_soup: { name: 'Max Soup', pocket: 'training', price: 30000, use: true, gmaxFactor: true, desc: PG.t('Gives the G-Max Factor to a Pokémon that has a Gigantamax form, so it can Gigantamax in battle.') },
  gold_bottle_cap: { name: 'Gold Bottle Cap', pocket: 'training', price: 120000, use: true, ivTraining: 'all', desc: PG.t('Raises all six IVs to the max (31). The Pokémon must be Lv {level} or higher.', { level: PG.CONFIG.HYPER_TRAINING_LEVEL }) },
  // Đồ cầm luyện điểm nỗ lực (growth-rules.js, boostEffortYield): power cộng thêm amount điểm vào stat, effortMultiplier nhân điểm nhận được;
  // statMultipliers nhân chỉ số trong trận như bản gốc (battle/held-item-rules.js): ở đây Tốc độ còn một nửa
  power_weight: { name: 'Power Weight', pocket: 'training', price: 5000, hold: true, power: { stat: 'hp', amount: 8 }, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: +{amount} {stat} effort points (EV) for each Pokémon defeated, but its Speed is halved in battle.', { amount: 8, stat: 'HP' }) },
  power_bracer: { name: 'Power Bracer', pocket: 'training', price: 5000, hold: true, power: { stat: 'atk', amount: 8 }, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: +{amount} {stat} effort points (EV) for each Pokémon defeated, but its Speed is halved in battle.', { amount: 8, stat: PG.t('Attack') }) },
  power_belt:   { name: 'Power Belt',   pocket: 'training', price: 5000, hold: true, power: { stat: 'def', amount: 8 }, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: +{amount} {stat} effort points (EV) for each Pokémon defeated, but its Speed is halved in battle.', { amount: 8, stat: PG.t('Defense') }) },
  power_lens:   { name: 'Power Lens',   pocket: 'training', price: 5000, hold: true, power: { stat: 'spAtk', amount: 8 }, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: +{amount} {stat} effort points (EV) for each Pokémon defeated, but its Speed is halved in battle.', { amount: 8, stat: PG.t('Sp. Atk') }) },
  power_band:   { name: 'Power Band',   pocket: 'training', price: 5000, hold: true, power: { stat: 'spDef', amount: 8 }, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: +{amount} {stat} effort points (EV) for each Pokémon defeated, but its Speed is halved in battle.', { amount: 8, stat: PG.t('Sp. Def') }) },
  power_anklet: { name: 'Power Anklet', pocket: 'training', price: 5000, hold: true, power: { stat: 'spd', amount: 8 }, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: +{amount} {stat} effort points (EV) for each Pokémon defeated, but its Speed is halved in battle.', { amount: 8, stat: PG.t('Speed') }) },
  macho_brace:  { name: 'Macho Brace',  pocket: 'training', price: 3000, hold: true, effortMultiplier: 2, statMultipliers: { spd: 0.5 },
    desc: PG.t('Hold it: doubles the effort points (EV) it earns, but its Speed is halved in battle.') },
  // xpMultiplier: nhân XP nhận từ trận (battle-engine.js, awardXp); friendshipMultiplier: nhân độ thân thiết tăng thêm (pokemon.js, gainFriendship)
  lucky_egg:   { name: 'Lucky Egg',   pocket: 'training', price: 10000, hold: true, xpMultiplier: 1.5, desc: PG.t('Hold it: earns 50% more XP from battles.') },
  soothe_bell: { name: 'Soothe Bell', pocket: 'training', price: 4000,  hold: true, friendshipMultiplier: 1.5, desc: PG.t('Hold it: friendship grows 50% faster.') },
  // Everstone: không tự tiến hoá theo cấp (pokemon.js, canEvolveByLevel); ở nhà trẻ trứng mang tính cách của con cầm nó (egg-service.js).
  // Destiny Knot: ở nhà trẻ trứng thừa hưởng 5 chỉ số IV thay vì 3 (egg-rules.js, DESTINY_KNOT_IV_COUNT)
  everstone:    { name: 'Everstone',    pocket: 'training', price: 2000, hold: true, desc: PG.t('Hold it: the Pokémon does not evolve as it levels up. At the Day Care, Eggs get its nature.') },
  destiny_knot: { name: 'Destiny Knot', pocket: 'training', price: 8000, hold: true, desc: PG.t('Hold it at the Day Care: Eggs inherit 5 of the parents\' IVs instead of 3.') },
  bicycle:    { name: 'Bicycle',    pocket: 'key', price: 5000, key: true, bike: true, desc: PG.t('Ride across the world much faster. Press C or tap 🚲 to get on and off.') },
  // Món đổi dạng và tiến hoá đặc biệt không có trong dữ liệu Showdown (vật phẩm quan trọng của bản gốc). forms là các dạng (tên Showdown)
  // món đổi sang: tools/import-pixelmon-battle.mjs ghi thành formItem của dạng đó trong roster.js (features/pokemon/form-rules.js).
  // Đồ quan trọng đổi dạng dùng từ túi hay từ trang chi tiết Pokémon, đổi qua lại nhiều lần; mật hoa của Oricorio dùng một lần là hết.
  // Đá Mega, Z-Crystal, Memory, hoá thạch... ở form-items.js (tools/import-form-items.mjs)
  gracidea: { name: 'Gracidea', pocket: 'key', price: 5000, key: true, use: true, forms: ["Shaymin-Sky"],
    desc: PG.t('A flower that changes Shaymin into its Sky Forme, or back again.') },
  reveal_glass: { name: 'Reveal Glass', pocket: 'key', price: 5000, key: true, use: true, forms: ["Tornadus-Therian","Thundurus-Therian","Landorus-Therian","Enamorus-Therian"],
    desc: PG.t('A mirror that switches Tornadus, Thundurus, Landorus and Enamorus between their Incarnate and Therian Formes.') },
  dna_splicers: { name: 'DNA Splicers', pocket: 'key', price: 5000, key: true, use: true, forms: ["Kyurem-Black","Kyurem-White"],
    desc: PG.t('Splicers that fuse Kyurem with Zekrom or Reshiram, or split them apart again.') },
  n_solarizer: { name: 'N-Solarizer', pocket: 'key', price: 5000, key: true, use: true, forms: ["Necrozma-Dusk-Mane"],
    desc: PG.t('A machine that fuses Necrozma with Solgaleo, or splits them apart again.') },
  n_lunarizer: { name: 'N-Lunarizer', pocket: 'key', price: 5000, key: true, use: true, forms: ["Necrozma-Dawn-Wings"],
    desc: PG.t('A machine that fuses Necrozma with Lunala, or splits them apart again.') },
  reins_of_unity: { name: 'Reins of Unity', pocket: 'key', price: 5000, key: true, use: true, forms: ["Calyrex-Ice","Calyrex-Shadow"],
    desc: PG.t('Reins that unite Calyrex with Glastrier or Spectrier, or part them again.') },
  prison_bottle: { name: 'Prison Bottle', pocket: 'key', price: 5000, key: true, use: true, forms: ["Hoopa-Unbound"],
    desc: PG.t('A bottle that unleashes Hoopa\'s Unbound form, or seals it away again.') },
  // đồ điện cho Rotom nhập vào như bản gốc (phòng Rotom ở Platinum): mỗi món một dạng, dùng lại đúng món đó thì Rotom thoát ra
  microwave_oven: { name: 'Microwave Oven', pocket: 'key', price: 5000, key: true, use: true, forms: ["Rotom-Heat"],
    desc: PG.t('Rotom can possess it to become {form}, or leave it to change back.', { form: 'Rotom (Heat)' }) },
  washing_machine: { name: 'Washing Machine', pocket: 'key', price: 5000, key: true, use: true, forms: ["Rotom-Wash"],
    desc: PG.t('Rotom can possess it to become {form}, or leave it to change back.', { form: 'Rotom (Wash)' }) },
  refrigerator: { name: 'Refrigerator', pocket: 'key', price: 5000, key: true, use: true, forms: ["Rotom-Frost"],
    desc: PG.t('Rotom can possess it to become {form}, or leave it to change back.', { form: 'Rotom (Frost)' }) },
  electric_fan: { name: 'Electric Fan', pocket: 'key', price: 5000, key: true, use: true, forms: ["Rotom-Fan"],
    desc: PG.t('Rotom can possess it to become {form}, or leave it to change back.', { form: 'Rotom (Fan)' }) },
  lawn_mower: { name: 'Lawn Mower', pocket: 'key', price: 5000, key: true, use: true, forms: ["Rotom-Mow"],
    desc: PG.t('Rotom can possess it to become {form}, or leave it to change back.', { form: 'Rotom (Mow)' }) },
  zygarde_cube: { name: 'Zygarde Cube', pocket: 'key', price: 5000, key: true, use: true, forms: ["Zygarde-10%"],
    desc: PG.t('A cube that switches Zygarde between its 50% Forme and its 10% Forme.') },
  meteorite: { name: 'Meteorite', pocket: 'key', price: 5000, key: true, use: true, forms: ["Deoxys-Attack","Deoxys-Defense","Deoxys-Speed"],
    desc: PG.t('A meteorite that changes Deoxys between its Normal, Attack, Defense and Speed Formes.') },
  // mật hoa: Oricorio uống thì đổi sang điệu nhảy của màu hoa đó (dùng một lần là hết như bản gốc)
  red_nectar: { name: 'Red Nectar', pocket: 'items', price: 1000, use: true, forms: ["Oricorio"],
    desc: PG.t('Nectar from {color} flowers. Oricorio that drinks it changes to its {style} Style.', { color: PG.t('red'), style: "Baile" }) },
  yellow_nectar: { name: 'Yellow Nectar', pocket: 'items', price: 1000, use: true, forms: ["Oricorio-Pom-Pom"],
    desc: PG.t('Nectar from {color} flowers. Oricorio that drinks it changes to its {style} Style.', { color: PG.t('yellow'), style: "Pom-Pom" }) },
  pink_nectar: { name: 'Pink Nectar', pocket: 'items', price: 1000, use: true, forms: ["Oricorio-Pa'u"],
    desc: PG.t('Nectar from {color} flowers. Oricorio that drinks it changes to its {style} Style.', { color: PG.t('pink'), style: "Pa'u" }) },
  purple_nectar: { name: 'Purple Nectar', pocket: 'items', price: 1000, use: true, forms: ["Oricorio-Sensu"],
    desc: PG.t('Nectar from {color} flowers. Oricorio that drinks it changes to its {style} Style.', { color: PG.t('purple'), style: "Sensu" }) },
  scroll_of_darkness: { name: 'Scroll of Darkness', pocket: 'key', price: 5000, key: true, use: true, evolution: true, forms: ["Urshifu"],
    desc: PG.t('A scroll from the Tower of Darkness. Kubfu that reads it evolves into Single Strike Urshifu.') },
  scroll_of_waters: { name: 'Scroll of Waters', pocket: 'key', price: 5000, key: true, use: true, evolution: true, forms: ["Urshifu-Rapid-Strike"],
    desc: PG.t('A scroll from the Tower of Waters. Kubfu that reads it evolves into Rapid Strike Urshifu.') },
  // vật liệu: Bisharp cần ba Leader's Crest để thành Kingambit, Gimmighoul cần 999 xu để thành Gholdengo (evolution-data.js đang coi là tiến hoá theo cấp)
  leaders_crest: { name: "Leader's Crest", pocket: 'items', price: 1000, desc: PG.t('A crest carried by a Bisharp that leads a pack. Bisharp evolves into Kingambit after defeating leaders that carry it.') },
  gimmighoul_coin: { name: 'Gimmighoul Coin', pocket: 'items', price: 100, desc: PG.t('A coin that Gimmighoul hoards. Gimmighoul evolves into Gholdengo once it has gathered 999 of them.') },
  galarica_twig: { name: 'Galarica Twig', pocket: 'items', price: 500, desc: PG.t('A twig from a Galarica tree, used to make the Galarica Cuff and Galarica Wreath.') },
};

// Bạc hà (Mint) đổi tính cách của Pokémon (pokemon.js, NATURES): 20 tính cách có tác dụng và Serious (không tăng giảm gì) như Sword/Shield.
// Bản gốc chỉ đổi phần chỉ số; game này đổi luôn tính cách để trang chi tiết hiện đúng tính cách đang có tác dụng.
const MINT_NATURES = ['lonely', 'adamant', 'naughty', 'brave', 'bold', 'impish', 'lax', 'relaxed', 'modest', 'mild', 'rash', 'quiet',
  'calm', 'gentle', 'careful', 'sassy', 'timid', 'hasty', 'jolly', 'naive', 'serious'];
const MINT_PRICE = 10000;
for (const nature of MINT_NATURES) {
  const natureName = nature[0].toUpperCase() + nature.slice(1);
  PG.ITEMS[nature + '_mint'] = { name: natureName + ' Mint', pocket: 'training', price: MINT_PRICE, use: true, mint: nature,
    desc: PG.t('Changes a Pokémon\'s nature to {nature}.', { nature: PG.t(natureName) }) };
}

// Ngăn túi đồ theo thứ tự hiện trong cửa hàng và túi
// mega: đá Mega, thêm từ mega-forms.js lúc nạp (features/pokemon/pokemon.js); tms: đĩa TM, thêm từ PG.TM_MOVES cũng ở đó
PG.POCKETS = { balls: PG.t('Poké Balls'), medicine: PG.t('Medicine'), berries: PG.t('Berries'), items: PG.t('Items'), battle: PG.t('Battle Items'), training: PG.t('Training'), mega: PG.t('Mega Stones'), z: PG.t('Z-Crystals'), tms: PG.t('TMs'), key: PG.t('Key Items') };


PG.TYPES = {
  normal:   { name: PG.t('Normal'), color: '#a8a878' },
  fire:     { name: PG.t('Fire'), color: '#f08030' },
  water:    { name: PG.t('Water'), color: '#6890f0' },
  grass:    { name: PG.t('Grass'), color: '#78c850' },
  electric: { name: PG.t('Electric'), color: '#f8d030' },
  ice:      { name: PG.t('Ice'), color: '#98d8d8' },
  fighting: { name: PG.t('Fighting'), color: '#c03028' },
  poison:   { name: PG.t('Poison'), color: '#a040a0' },
  ground:   { name: PG.t('Ground'), color: '#e0c068' },
  flying:   { name: PG.t('Flying'), color: '#a890f0' },
  psychic:  { name: PG.t('Psychic'), color: '#f85888' },
  bug:      { name: PG.t('Bug'), color: '#a8b820' },
  rock:     { name: PG.t('Rock'), color: '#b8a038' },
  ghost:    { name: PG.t('Ghost'), color: '#705898' },
  dragon:   { name: PG.t('Dragon'), color: '#7038f8' },
};

// attacker -> defender -> multiplier (missing = 1).
// Bảng tương khắc chuẩn từ Gen 6 (như trong phim và các game hiện nay), chép từ typechart của Pokémon Showdown
// (D:\Projects\pokemon\public\client\data\typechart.js); màu của Dark/Steel/Fairy nằm ở regions/johto.js.
PG.TYPE_CHART = {
  normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
  fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  electric: { water: 2, grass: 0.5, electric: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison:   { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground:   { fire: 2, grass: 0.5, electric: 2, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying:   { grass: 2, electric: 0.5, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost:    { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
  dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy:    { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

PG.BALL_IDS = Object.keys(PG.ITEMS).filter(id => PG.ITEMS[id].ball);

// Uses per battle (PP). A move can set pp itself; otherwise stronger moves get fewer uses.
PG.movePP = function (mv) {
  if (mv.pp) return mv.pp;
  if (mv.kind === 'heal') return 5;      // healing stays scarce
  if (!mv.power) return 12;
  return mv.power <= 50 ? 32 : mv.power <= 80 ? 23 : mv.power <= 100 ? 15 : 12;
};

PG.effectiveness = function (moveType, defTypes) {
  let m = 1;
  for (const t of defTypes) {
    const row = PG.TYPE_CHART[moveType] || {};
    if (row[t] !== undefined) m *= row[t];
  }
  return m;
};

// Move kinds:
//  melee      - short-range hit in front of the user; leaps in (MELEE_LUNGE) if the target is slightly too far
//  dash       - lunge toward the target, hits on contact; projectiles pass through a dashing Pokemon
// melee and dash are "contact" moves: cheaper cooldown and a short stagger on hit (see CONFIG).
//  projectile - fired at the target's current position (dodgeable); count/spread for multi-shot
//  area       - burst around the user
//  strike     - telegraphed circle at the target's position, lands after a delay (dodgeable)
//  buff/debuff- stat stage changes on self / target: boosts { atk, def, spAtk, spDef, spd: stages }
//  heal       - restore a fraction of max HP
//  none       - does nothing (Splash)
// drain: fraction of damage dealt returned as HP.
// hazard: leaves a zone after landing ({ kind: 'poison'|'fire', dur s, r px, pct of max HP per 0.5s tick });
//   only hurts the other side, and Poison / Fire types are immune to their own kind.
// status: { kind: 'poison'|'burn'|'freeze'|'paralysis'|'sleep'|'confusion', chance }: trạng thái gây ra khi trúng, tỉ lệ của bản gốc (battle-engine.js, inflictStatus).
//   Chiêu power 0 có status (Thunder Wave, Spore) là đạn chỉ gây trạng thái. powder: chiêu bột phấn, hệ Cỏ miễn nhiễm.
// critRatio: tỉ lệ chí mạng nhân lên (Slash: 2; 20 là luôn chí mạng).
// pp: uses per battle (default from PG.movePP). recoil: fraction of damage dealt taken by the user.
// special: chiêu Đặc biệt theo loại của bản gốc (Sp. Atk đánh vào Sp. Def); không ghi là chiêu Vật lý (Attack đánh vào Defense).
// recharge: cooldown multiplier for heavy moves (Hyper Beam must recharge, big instant areas and heals are slow).
PG.MOVES = {
  tackle:        { name: 'Tackle',        type: 'normal',   power: 40,  kind: 'melee' },
  scratch:       { name: 'Scratch',       type: 'normal',   power: 40,  kind: 'melee' },
  quick_attack:  { name: 'Quick Attack',  type: 'normal',   power: 40,  kind: 'dash', dashSpeed: 900 },
  bite:          { name: 'Bite',          type: 'normal',   power: 60,  kind: 'melee' },
  hyper_fang:    { name: 'Hyper Fang',    type: 'normal',   power: 80,  kind: 'melee' },
  body_slam:     { name: 'Body Slam',     type: 'normal',   power: 80,  kind: 'dash', dashSpeed: 650, status: { kind: 'paralysis', chance: 0.3 } },
  swift:         { name: 'Swift',         type: 'normal',   power: 60,  kind: 'projectile', special: true, speed: 420, homing: true, size: 9 },
  hyper_beam:    { name: 'Hyper Beam',    type: 'normal',   power: 120, kind: 'projectile', special: true, speed: 620, size: 16, recharge: 1.6 },
  growl:         { name: 'Growl',         type: 'normal',   power: 0,   kind: 'debuff', boosts: { atk: -1 } },
  harden:        { name: 'Harden',        type: 'normal',   power: 0,   kind: 'buff', boosts: { def: 1 } },
  recover:       { name: 'Recover',       type: 'normal',   power: 0,   kind: 'heal', amount: 0.3, recharge: 2, pp: 5 },
  splash:        { name: 'Splash',        type: 'normal',   power: 0,   kind: 'none' },
  // Used automatically once every move is out of PP. Hurts the user too.
  struggle:      { name: 'Struggle',      type: 'normal',   power: 50,  kind: 'melee', recoil: 0.25, pp: Infinity },

  ember:         { name: 'Ember',         type: 'fire',     power: 40,  kind: 'projectile', special: true, speed: 480, size: 9, status: { kind: 'burn', chance: 0.1 } },
  fire_fang:     { name: 'Fire Fang',     type: 'fire',     power: 65,  kind: 'melee', status: { kind: 'burn', chance: 0.1 } },
  flamethrower:  { name: 'Flamethrower',  type: 'fire',     power: 90,  kind: 'projectile', special: true, speed: 560, size: 13, count: 3, spread: 0.12, status: { kind: 'burn', chance: 0.1 } },
  fire_spin:     { name: 'Fire Spin',     type: 'fire',     power: 55,  kind: 'area', special: true, radius: 130 },
  // Fire Blast: the classic five-armed "大" flame, shot from the user; it only hits if it touches the target.
  fire_blast:    { name: 'Fire Blast',    type: 'fire',     power: 110, kind: 'projectile', special: true, speed: 400, size: 20, hazard: { kind: 'fire', dur: 2.5, r: 65, pct: 0.02 }, status: { kind: 'burn', chance: 0.1 } },

  water_gun:     { name: 'Water Gun',     type: 'water',    power: 40,  kind: 'projectile', special: true, speed: 480, size: 9 },
  bubble_beam:   { name: 'Bubble Beam',   type: 'water',    power: 65,  kind: 'projectile', special: true, speed: 400, size: 8, count: 3, spread: 0.25 },
  surf:          { name: 'Surf',          type: 'water',    power: 85,  kind: 'area', special: true, radius: 145, recharge: 1.3 },
  // Swim also lets you cross water in the overworld (any party Pokémon that knows it carries you).
  swim:          { name: 'Swim',          type: 'water',    power: 55,  kind: 'dash', dashSpeed: 850 },
  hydro_pump:    { name: 'Hydro Pump',    type: 'water',    power: 110, kind: 'projectile', special: true, speed: 380, size: 20 },

  vine_whip:     { name: 'Vine Whip',     type: 'grass',    power: 45,  kind: 'melee', range: 120 },
  razor_leaf:    { name: 'Razor Leaf',    type: 'grass',    power: 55,  kind: 'projectile', speed: 520, size: 7, count: 3, spread: 0.3, critRatio: 2 },
  mega_drain:    { name: 'Mega Drain',    type: 'grass',    power: 45,  kind: 'projectile', special: true, speed: 420, size: 10, drain: 0.5 },
  solar_beam:    { name: 'Solar Beam',    type: 'grass',    power: 120, kind: 'projectile', special: true, speed: 330, size: 22 },

  thunder_shock: { name: 'Thunder Shock', type: 'electric', power: 40,  kind: 'projectile', special: true, speed: 560, size: 8, status: { kind: 'paralysis', chance: 0.1 } },
  spark:         { name: 'Spark',         type: 'electric', power: 65,  kind: 'dash', dashSpeed: 800, status: { kind: 'paralysis', chance: 0.3 } },
  thunderbolt:   { name: 'Thunderbolt',   type: 'electric', power: 90,  kind: 'projectile', special: true, speed: 650, size: 12, status: { kind: 'paralysis', chance: 0.1 } },
  thunder:       { name: 'Thunder',       type: 'electric', power: 110, kind: 'strike', special: true, radius: 75, delay: 0.7, status: { kind: 'paralysis', chance: 0.3 } },

  ice_beam:      { name: 'Ice Beam',      type: 'ice',      power: 90,  kind: 'projectile', special: true, speed: 560, size: 12, status: { kind: 'freeze', chance: 0.1 } },
  aurora_beam:   { name: 'Aurora Beam',   type: 'ice',      power: 65,  kind: 'projectile', special: true, speed: 500, size: 10 },

  karate_chop:   { name: 'Karate Chop',   type: 'fighting', power: 50,  kind: 'melee', critRatio: 2 },
  low_kick:      { name: 'Low Kick',      type: 'fighting', power: 65,  kind: 'melee' },
  cross_chop:    { name: 'Cross Chop',    type: 'fighting', power: 100, kind: 'dash', dashSpeed: 700, critRatio: 2 },
  bulk_up:       { name: 'Bulk Up',       type: 'fighting', power: 0,   kind: 'buff', boosts: { atk: 1 } },

  poison_sting:  { name: 'Poison Sting',  type: 'poison',   power: 30,  kind: 'projectile', speed: 520, size: 6, status: { kind: 'poison', chance: 0.3 } },
  acid:          { name: 'Acid',          type: 'poison',   power: 45,  kind: 'projectile', special: true, speed: 420, size: 10, count: 2, spread: 0.2, hazard: { kind: 'poison', dur: 2, r: 40, pct: 0.02 } },
  sludge_bomb:   { name: 'Sludge Bomb',   type: 'poison',   power: 90,  kind: 'strike', special: true, radius: 80, delay: 0.8, hazard: { kind: 'poison', dur: 2.5, r: 75, pct: 0.02 }, status: { kind: 'poison', chance: 0.3 } },

  sand_attack:   { name: 'Sand Attack',   type: 'ground',   power: 0,   kind: 'debuff', boosts: { spd: -1 } },
  mud_slap:      { name: 'Mud-Slap',      type: 'ground',   power: 40,  kind: 'projectile', special: true, speed: 460, size: 10 },
  dig:           { name: 'Dig',           type: 'ground',   power: 80,  kind: 'strike', radius: 65, delay: 1.0 },
  earthquake:    { name: 'Earthquake',    type: 'ground',   power: 90,  kind: 'area', radius: 150, recharge: 1.5 },

  gust:          { name: 'Gust',          type: 'flying',   power: 40,  kind: 'projectile', special: true, speed: 460, size: 12 },
  wing_attack:   { name: 'Wing Attack',   type: 'flying',   power: 60,  kind: 'melee', range: 95 },
  aerial_ace:    { name: 'Aerial Ace',    type: 'flying',   power: 65,  kind: 'dash', dashSpeed: 950 },
  hurricane:     { name: 'Hurricane',     type: 'flying',   power: 95,  kind: 'area', special: true, radius: 150, recharge: 1.5, status: { kind: 'confusion', chance: 0.3 } },

  confusion:     { name: 'Confusion',     type: 'psychic',  power: 50,  kind: 'projectile', special: true, speed: 440, size: 11, homing: true, status: { kind: 'confusion', chance: 0.1 } },
  psybeam:       { name: 'Psybeam',       type: 'psychic',  power: 65,  kind: 'projectile', special: true, speed: 560, size: 11, status: { kind: 'confusion', chance: 0.1 } },
  psychic:       { name: 'Psychic',       type: 'psychic',  power: 90,  kind: 'strike', special: true, radius: 80, delay: 0.7 },

  string_shot:   { name: 'String Shot',   type: 'bug',      power: 0,   kind: 'debuff', boosts: { spd: -2 } },
  bug_bite:      { name: 'Bug Bite',      type: 'bug',      power: 60,  kind: 'melee' },
  leech_life:    { name: 'Leech Life',    type: 'bug',      power: 60,  kind: 'melee', drain: 0.5 },
  signal_beam:   { name: 'Signal Beam',   type: 'bug',      power: 75,  kind: 'projectile', special: true, speed: 500, size: 11, status: { kind: 'confusion', chance: 0.1 } },

  rock_throw:    { name: 'Rock Throw',    type: 'rock',     power: 50,  kind: 'projectile', speed: 400, size: 13 },
  rock_slide:    { name: 'Rock Slide',    type: 'rock',     power: 75,  kind: 'strike', radius: 90, delay: 0.85 },
  stone_edge:    { name: 'Stone Edge',    type: 'rock',     power: 100, kind: 'projectile', speed: 520, size: 15, count: 2, spread: 0.15, critRatio: 2 },

  lick:          { name: 'Lick',          type: 'ghost',    power: 30,  kind: 'melee', status: { kind: 'paralysis', chance: 0.3 } },
  night_shade:   { name: 'Night Shade',   type: 'ghost',    power: 60,  kind: 'strike', special: true, radius: 70, delay: 0.6 },
  shadow_ball:   { name: 'Shadow Ball',   type: 'ghost',    power: 80,  kind: 'projectile', special: true, speed: 430, size: 15, homing: true },

  dragon_rage:   { name: 'Dragon Rage',   type: 'dragon',   power: 60,  kind: 'projectile', special: true, speed: 480, size: 13 },
  dragon_pulse:  { name: 'Dragon Pulse',  type: 'dragon',   power: 90,  kind: 'projectile', special: true, speed: 520, size: 15 },
};

// Species (PG.SPECIES) come from src/data/pokemon/roster.js, generated by tools/import-pixelmon-battle.mjs.
// Người chơi mới chọn 1 trong 3 con này (Lv 5) trên bệ đỡ của Giáo sư Oak.
PG.STARTERS = ['bulbasaur', 'charmander', 'squirtle'];
PG.STARTER_LEVEL = 5;

// Gyms are placed in the world by world.js along carved paths, farther out = later; order = difficulty.
// Badge ids of the first gyms are kept from older versions so existing saves keep their badges.
PG.GYMS = [
  { id: 'pewter',    city: 'Pewter City',    name: 'Boulder Gym', leader: 'Brock',    type: 'rock',     badge: 'Boulder Badge', aiSkill: 0.55,
    team: [['lairon', 12], ['graveler', 13], ['onix', 14]] },
  { id: 'cerulean',  city: 'Cerulean City',  name: 'Cascade Gym', leader: 'Misty',    type: 'water',    badge: 'Cascade Badge', aiSkill: 0.62,
    team: [['luvdisc', 18], ['pelipper', 19], ['starmie', 21]] },
  { id: 'vermilion', city: 'Vermilion City', name: 'Thunder Gym', leader: 'Lt. Surge', type: 'electric', badge: 'Thunder Badge', aiSkill: 0.68,
    team: [['pikachu', 24], ['magneton', 25], ['raichu', 27]] },
  { id: 'celadon',   city: 'Celadon City',   name: 'Rainbow Gym', leader: 'Erika',    type: 'grass',    badge: 'Rainbow Badge', aiSkill: 0.73,
    team: [['tropius', 29], ['victreebel', 30], ['victreebel', 32]] },
  { id: 'fuchsia',   city: 'Fuchsia City',   name: 'Soul Gym',    leader: 'Koga',     type: 'poison',   badge: 'Soul Badge',    aiSkill: 0.78,
    team: [['toxtricity', 34], ['muk', 35], ['weezing', 37]] },
  { id: 'saffron',   city: 'Saffron City',   name: 'Marsh Gym',   leader: 'Sabrina',  type: 'psychic',  badge: 'Marsh Badge',   aiSkill: 0.84,
    team: [['hypno', 39], ['mr_mime', 40], ['alakazam', 42]] },
  { id: 'cinnabar',  city: 'Cinnabar Island', name: 'Volcano Gym', leader: 'Blaine', type: 'fire',     badge: 'Volcano Badge', aiSkill: 0.88,
    team: [['ninetales', 44], ['houndoom', 45], ['arcanine', 47]] },
  { id: 'viridian',  city: 'Viridian City',  name: 'Earth Gym',   leader: 'Giovanni', type: 'ground',   badge: 'Earth Badge',   aiSkill: 0.93,
    team: [['dugtrio', 50], ['nidoking', 52], ['rhydon', 55]] },
];

