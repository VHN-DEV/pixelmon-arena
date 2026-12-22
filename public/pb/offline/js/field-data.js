// The battle fields' names, colours and effects as the page shows them, and the numbers of their rules. Data only: field.js runs
// the rules, map-data.js and main.js show the names and effects.

/** The Silver Conference stadium every field is laid on: a plain floor with the trainers at both ends, as the anime's
 *  Pokémon League stadiums whose field a roulette picks. */
export const FIELD_ARENA = 'silverconf';

/** Each field as the page shows it: name, icon, colour (the tag's border, its slice of the map wheel), effects (the tag's hover text). */
export const FIELDS = {
  water: {
    name: 'Sân nước',
    icon: '🌊',
    color: '#4aa8f0',
    help:
      'Chỉ có hai đảo của HLV và vài đảo nhỏ, còn lại là nước. Loài sống dưới nước bơi nhanh, ở chỗ sâu thì lặn né đòn (6 giây một lần), chỉ còn bóng đen trên mặt nước; thỉnh thoảng chúng tự lặn bơi ngầm. Loài biết bay bay qua, không đậu xuống nước. Loài không biết bơi nhảy giữa các đảo, lội chậm ở chỗ nông; hệ Fire không xuống nước. Suicune, Keldeo chạy trên mặt nước, Groudon biến nước thành đá. Chiêu Ice đóng băng nước thành chỗ đứng, chiêu Fire làm tan. Trong nước, chiêu Electric mạnh gấp rưỡi, chiêu Fire yếu đi một nửa.',
  },
  ice: {
    name: 'Sân băng',
    icon: '❄',
    color: '#9fe0f8',
    help:
      'Mặt băng trơn: Pokémon trúng đòn trượt xa hơn. Hệ Ice trượt băng nhanh hơn. Đòn nổ mạnh làm vỡ băng. Chiêu Fire khoét lỗ thành nước (chỉ ai biết bơi mới xuống được, ở đó họ lặn né đòn), chiêu Ice đóng băng lại.',
  },
  lava: {
    name: 'Sân nham thạch',
    icon: '🌋',
    color: '#ff7a30',
    help:
      'Dòng nham thạch và các vũng nham thạch: Pokémon không phải hệ Fire (hay Groudon), không bay không đi vào được (nhảy qua được), bị đánh văng vào thì bị bỏng và mất máu tới khi ra khỏi. Hệ Fire đi trên nham thạch, chiêu Fire mạnh hơn 20%. Chiêu Water và Ice làm nguội nham thạch thành đá đứng được, chiêu Fire làm chảy lại.',
  },
  rock: {
    name: 'Sân đá',
    icon: '🪨',
    color: '#c8a070',
    help:
      'Các tảng đá chắn đường đi và chặn chiêu bắn từ xa (tảng đá vỡ khi chặn). Đòn nổ và Pokémon bị đánh văng mạnh vào đá cũng phá được đá. Hệ Rock và Ground chịu đòn tốt hơn 20%.',
  },
  grass: {
    name: 'Sân cỏ',
    icon: '🌿',
    color: '#6ccf5a',
    help:
      'Hệ Grass đứng trên cỏ hồi 1/16 HP mỗi 3 giây, chiêu Grass của chúng mạnh hơn 20%. Chiêu Fire đốt cỏ: lửa cháy 5 giây (Pokémon đứng trong lửa mất máu, có thể bị bỏng) rồi để lại đất cháy không còn cỏ. Chiêu Water dập lửa.',
  },
};

/** The rules' numbers (ticks: 60 a second). */
export const FIELD_RULES = {
  hopRangePx: 100,              // the farthest gap of water or lava a Pokémon that cannot cross it hops over
  hopLiftSpeed: 5,              // the hop's upward speed (the engine's gravity: 0.3 a tick), so about 33 ticks in the air
  hopCooldownTicks: 24,
  flounderSpeedPx: 1.6,         // how fast one thrown in the water or lava gets back to the shore, px a tick
  thrownSpeed: 1.6,             // knockback faster than this carries a Pokémon into the water or lava; slower, it stops at the edge
  swimSpeedBonus: 0.25,         // a swimmer in water, an Ice type on ice: this much farther each step
  runSpeedBonus: 0.4,           // one that runs on the water's surface
  swimDepthOfBody: 0.32,        // how deep a swimmer floats, part of its body under the water
  paddleDepthOfBody: 0.2,       // how deep a land Pokémon that swims on the surface does: its head and back well out
  wadeDepthOfBody: 0.3,         // the deepest water one that cannot swim wades into, part of its height (a big one wades deeper)
  wadeSlowdown: 0.5,            // wading: this much of each step is lost
  paddleSlowdown: 0.25,         // a land Pokémon swimming on the surface (Pikachu, Eevee)
  landMakerRadiusOfBody: 0.9,   // Groudon: the water this far round its feet (part of its body's radius) boils into rock
  primalLandMakerScale: 1.6,    // Primal Groudon: that much farther
  diveMinDepthPx: 18,           // a Pokémon dives only where the water is this deep (px from the shore), and comes up at half of it
  diveCooldownTicks: 360,
  diveMinTicks: 40,
  diveMaxTicks: 110,
  roamDiveChance: 1 / 150,      // a swimmer ready to dive does so with no attack coming, this likely a tick (2.5 s on average)
  roamDiveTicks: 150,           // and swims under the water this long, unless it uses a move
  waterShockBoost: 1.5,         // an Electric move on a Pokémon in the water
  waterFireDamping: 0.5,        // a Fire move on a Pokémon in the water
  lavaFireBoost: 1.2,
  grassBoost: 1.2,
  rockBulk: 0.8,                // damage taken by a Rock or Ground type on the rock field
  lavaEntryShare: 1 / 8,        // HP lost on being thrown into lava, then lavaTickShare every lavaTickTicks while in it
  lavaTickShare: 1 / 16,
  lavaTickTicks: 40,
  fireBurnTicks: 300,           // how long a grass fire burns
  fireHurtShare: 1 / 16,
  fireHurtTicks: 45,
  fireBurnChance: 0.3,
  grassHealShare: 1 / 16,
  grassHealTicks: 180,
  boulderSmashImpactPx: 16,     // an explosion at least this big breaks a boulder it reaches
};
