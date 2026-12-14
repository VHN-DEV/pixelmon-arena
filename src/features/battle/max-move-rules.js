// Gigantamax (Gen 8) trong trận thời gian thực: dạng G-Max của 34 loài, Chiêu Max và chiêu G-Max riêng của từng loài.
// Module thuần (không đụng PG hay DOM) để test bằng node --test. pokemon.js tạo dạng G-Max trong SPECIES (<loài>_gmax),
// battle-engine.js đổi chiêu của Pokémon đang Gigantamax bằng toMaxMove.

// 3 lượt của bản gốc ở trận thời gian thực: một lượt chừng hai lần ra chiêu
export const DYNAMAX_SECONDS = 20;
// Dynamax cấp 10 của bản gốc: máu tối đa gấp đôi, máu đang có giữ tỉ lệ
export const DYNAMAX_HP_MULT = 2;
// con mới sinh ra (bắt gặp, nở) của họ có dạng G-Max thỉnh thoảng mang G-Max Factor; còn lại phải cho ăn Max Soup
export const GMAX_FACTOR_CHANCE = 1 / 20;
// G-Max Chi Strike: tỉ lệ chí mạng tăng như Focus Energy (+2 bậc của bản gốc) tới lúc về bóng
export const GMAX_CRIT_BOOST = 2;

// Chiêu Max theo hệ chiêu gốc và hiệu ứng của nó như bản gốc: maxWeather gọi thời tiết; foeStats / selfStats đổi chỉ số đối thủ / của mình
const MAX_MOVES = {
  normal: { name: 'Max Strike', foeStats: { spd: -1 } },
  fighting: { name: 'Max Knuckle', selfStats: { atk: 1 } },
  flying: { name: 'Max Airstream', selfStats: { spd: 1 } },
  poison: { name: 'Max Ooze', selfStats: { spAtk: 1 } },
  ground: { name: 'Max Quake', selfStats: { spDef: 1 } },
  rock: { name: 'Max Rockfall', maxWeather: 'sand' },
  bug: { name: 'Max Flutterby', foeStats: { spAtk: -1 } },
  ghost: { name: 'Max Phantasm', foeStats: { def: -1 } },
  steel: { name: 'Max Steelspike', selfStats: { def: 1 } },
  fire: { name: 'Max Flare', maxWeather: 'sun' },
  water: { name: 'Max Geyser', maxWeather: 'rain' },
  ice: { name: 'Max Hailstorm', maxWeather: 'hail' },
  dragon: { name: 'Max Wyrmwind', foeStats: { atk: -1 } },
  dark: { name: 'Max Darkness', foeStats: { spDef: -1 } },
  // shortcut: trận chưa có địa hình (Grassy / Electric / Psychic / Misty Terrain) nên bốn Chiêu Max này chỉ gây sát thương; thêm hiệu ứng khi có địa hình
  grass: { name: 'Max Overgrowth' },
  electric: { name: 'Max Lightning' },
  psychic: { name: 'Max Mindstorm' },
  fairy: { name: 'Max Starfall' },
};

// vùng lửa cháy dai dẳng dưới chân đối thủ (G-Max Wildfire, Centiferno), như vùng lửa của Fire Blast nhưng lâu hơn
const BURNING_FIELD = { kind: 'fire', dur: 6, r: 80, pct: 0.02 };

// loài gốc -> chiêu G-Max: chiêu hệ type của loài này thành chiêu G-Max. Hiệu ứng: statuses (gây một trong các trạng thái, statusChance),
// foeStats / selfStats, traps (đối thủ chưa đổi Pokémon được ngay), critUp, lingering (vùng cháy), curesTeam (chữa trạng thái cả đội),
// healsUser (hồi một phần máu), breaksProtect (xuyên Protect), power (sức cố định của Drum Solo, Fireball, Hydrosnipe).
// shortcut: hiệu ứng trận chưa có (bẫy đá Stonesurge / Steelsurge, Gravity, Aurora Veil, mê hoặc, Torment, rút PP, nhặt lại quả mọng, gió thổi bay
// màn chắn, sát thương dai dẳng của Vine Lash / Cannonade / Volcalith) thì dùng hiệu ứng Chiêu Max cùng hệ; làm riêng khi trận có cơ chế đó
export const GMAX_MOVES = {
  venusaur: { ...MAX_MOVES.grass, name: 'G-Max Vine Lash', type: 'grass' },
  charizard: { name: 'G-Max Wildfire', type: 'fire', lingering: BURNING_FIELD },
  blastoise: { ...MAX_MOVES.water, name: 'G-Max Cannonade', type: 'water' },
  butterfree: { name: 'G-Max Befuddle', type: 'bug', statuses: ['poison', 'paralysis', 'sleep'] },
  pikachu: { name: 'G-Max Volt Crash', type: 'electric', statuses: ['paralysis'] },
  meowth: { name: 'G-Max Gold Rush', type: 'normal', statuses: ['confusion'] },
  machamp: { name: 'G-Max Chi Strike', type: 'fighting', critUp: true },
  gengar: { name: 'G-Max Terror', type: 'ghost', traps: true },
  kingler: { name: 'G-Max Foam Burst', type: 'water', foeStats: { spd: -2 } },
  lapras: { ...MAX_MOVES.ice, name: 'G-Max Resonance', type: 'ice' },
  eevee: { ...MAX_MOVES.normal, name: 'G-Max Cuddle', type: 'normal' },
  snorlax: { ...MAX_MOVES.normal, name: 'G-Max Replenish', type: 'normal' },
  garbodor: { name: 'G-Max Malodor', type: 'poison', statuses: ['poison'] },
  melmetal: { ...MAX_MOVES.steel, name: 'G-Max Meltdown', type: 'steel' },
  rillaboom: { name: 'G-Max Drum Solo', type: 'grass', power: 160 },
  cinderace: { name: 'G-Max Fireball', type: 'fire', power: 160 },
  inteleon: { name: 'G-Max Hydrosnipe', type: 'water', power: 160 },
  corviknight: { ...MAX_MOVES.flying, name: 'G-Max Wind Rage', type: 'flying' },
  orbeetle: { ...MAX_MOVES.psychic, name: 'G-Max Gravitas', type: 'psychic' },
  drednaw: { ...MAX_MOVES.water, name: 'G-Max Stonesurge', type: 'water' },
  coalossal: { ...MAX_MOVES.rock, name: 'G-Max Volcalith', type: 'rock' },
  flapple: { ...MAX_MOVES.grass, name: 'G-Max Tartness', type: 'grass' },
  appletun: { name: 'G-Max Sweetness', type: 'grass', curesTeam: true },
  sandaconda: { name: 'G-Max Sandblast', type: 'ground', traps: true },
  toxtricity: { name: 'G-Max Stun Shock', type: 'electric', statuses: ['poison', 'paralysis'] },
  toxtricity_low_key: { name: 'G-Max Stun Shock', type: 'electric', statuses: ['poison', 'paralysis'] },
  centiskorch: { name: 'G-Max Centiferno', type: 'fire', traps: true, lingering: BURNING_FIELD },
  hatterene: { name: 'G-Max Smite', type: 'fairy', statuses: ['confusion'] },
  grimmsnarl: { name: 'G-Max Snooze', type: 'dark', statuses: ['sleep'], statusChance: 0.5 },
  alcremie: { name: 'G-Max Finale', type: 'fairy', healsUser: 1 / 6 },
  copperajah: { ...MAX_MOVES.steel, name: 'G-Max Steelsurge', type: 'steel' },
  duraludon: { ...MAX_MOVES.dragon, name: 'G-Max Depletion', type: 'dragon' },
  urshifu: { name: 'G-Max One Blow', type: 'dark', breaksProtect: true },
  urshifu_rapid_strike: { name: 'G-Max Rapid Flow', type: 'water', breaksProtect: true },
};

// Sức Chiêu Max theo sức chiêu gốc như bản gốc: [sức gốc tới, sức Max, sức Max của hệ Giác đấu và Độc]
const MAX_POWER_STEPS = [[40, 90, 70], [50, 100, 75], [60, 110, 80], [70, 120, 85], [100, 130, 90], [140, 140, 95], [Infinity, 150, 100]];
export function findMaxPower(power, type) {
  const [, power150, power100] = MAX_POWER_STEPS.find(([upTo]) => power <= upTo);
  return type === 'fighting' || type === 'poison' ? power100 : power150;
}

// Chiêu thay cho move khi Pokémon đang Gigantamax (gmaxMove: chiêu G-Max của loài nó). Giữ dáng đòn của chiêu gốc (cận chiến, đạn, vùng nổ)
// để trận thời gian thực vẫn đánh như cũ; bỏ hiệu ứng phụ của chiêu gốc mà mang hiệu ứng của Chiêu Max. Chiêu trạng thái thành Max Guard (như Protect).
// rng: chỉ gọi khi chiêu gây một trong vài trạng thái (Befuddle), để trận đấu với bạn hai máy ra cùng một kết quả
export function toMaxMove(move, gmaxMove, rng) {
  const plain = { ...move, max: true, status: undefined, flinch: 0, foeStats: undefined, selfStats: undefined, recoil: 0, drain: 0, recharge: undefined };
  if (!move.power) return { ...plain, name: 'Max Guard', kind: 'protect', power: 0 };
  const { statuses, statusChance = 1, power, foeStats, selfStats, ...effect } = gmaxMove && gmaxMove.type === move.type ? gmaxMove : MAX_MOVES[move.type] || MAX_MOVES.normal;
  return {
    ...plain, ...effect, type: move.type, power: power || findMaxPower(move.power, move.type),
    foeStats: foeStats && { chance: 1, boosts: foeStats }, selfStats: selfStats && { chance: 1, boosts: selfStats },
    status: statuses && { kind: statuses[Math.floor(rng() * statuses.length)], chance: statusChance },
  };
}
