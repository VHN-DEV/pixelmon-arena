// Dark, Steel and Fairy types, new moves, the 16 Johto gyms and the region definitions
// (Kanto = region 1, Johto = region 2). Loaded after roster.js.
(function () {
  const { TYPES, TYPE_CHART, MOVES } = PG;

  // ---------- new types ----------
  TYPES.dark = { color: '#705848' };
  TYPES.steel = { color: '#b8b8d0' };
  TYPE_CHART.dark = { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, steel: 0.5 };
  TYPE_CHART.steel = { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5 };
  const vs = (atk, def, m) => { TYPE_CHART[atk][def] = m; };
  vs('normal', 'steel', 0.5); vs('fire', 'steel', 2); vs('grass', 'steel', 0.5); vs('ice', 'steel', 0.5);
  vs('fighting', 'dark', 2); vs('fighting', 'steel', 2); vs('poison', 'steel', 0); vs('flying', 'steel', 0.5);
  vs('psychic', 'dark', 0); vs('psychic', 'steel', 0.5); vs('bug', 'dark', 2); vs('bug', 'steel', 0.5);
  vs('rock', 'steel', 0.5); vs('ghost', 'dark', 0.5); vs('ghost', 'steel', 0.5); vs('dragon', 'steel', 0.5);
  vs('ground', 'steel', 2);
  TYPES.fairy = { color: '#ee99ac' };
  TYPE_CHART.fairy = { fighting: 2, dragon: 2, dark: 2, fire: 0.5, poison: 0.5, steel: 0.5 };
  vs('fighting', 'fairy', 0.5); vs('bug', 'fairy', 0.5); vs('dark', 'fairy', 0.5); vs('dragon', 'fairy', 0);
  vs('poison', 'fairy', 2); vs('steel', 'fairy', 2);

  // ---------- new moves ----------
  Object.assign(MOVES, {
    pursuit:       { name: 'Pursuit',       type: 'dark',     power: 40,  kind: 'melee' },
    faint_attack:  { name: 'Faint Attack',  type: 'dark',     power: 60,  kind: 'dash', dashSpeed: 950 },
    crunch:        { name: 'Crunch',        type: 'dark',     power: 80,  kind: 'melee' },
    dark_pulse:    { name: 'Dark Pulse',    type: 'dark',     power: 80,  kind: 'projectile', speed: 520, size: 14 },
    metal_claw:    { name: 'Metal Claw',    type: 'steel',    power: 50,  kind: 'melee' },
    steel_wing:    { name: 'Steel Wing',    type: 'steel',    power: 70,  kind: 'dash', dashSpeed: 850 },
    iron_tail:     { name: 'Iron Tail',     type: 'steel',    power: 100, kind: 'melee', range: 100, recharge: 1.2 },
    headbutt:      { name: 'Headbutt',      type: 'normal',   power: 70,  kind: 'dash', dashSpeed: 800 },
    extremespeed:  { name: 'ExtremeSpeed',  type: 'normal',   power: 80,  kind: 'dash', dashSpeed: 1400 },
    rollout:       { name: 'Rollout',       type: 'rock',     power: 50,  kind: 'dash', dashSpeed: 900 },
    ancient_power: { name: 'AncientPower',  type: 'rock',     power: 60,  kind: 'projectile', speed: 440, size: 13 },
    giga_drain:    { name: 'Giga Drain',    type: 'grass',    power: 75,  kind: 'projectile', speed: 440, size: 12, drain: 0.5 },
    petal_dance:   { name: 'Petal Dance',   type: 'grass',    power: 95,  kind: 'area', radius: 140, recharge: 1.3 },
    octazooka:     { name: 'Octazooka',     type: 'water',    power: 65,  kind: 'projectile', speed: 480, size: 14 },
    icy_wind:      { name: 'Icy Wind',      type: 'ice',      power: 55,  kind: 'projectile', speed: 480, size: 9, count: 3, spread: 0.25 },
    powder_snow:   { name: 'Powder Snow',   type: 'ice',      power: 40,  kind: 'area', radius: 110, status: { kind: 'freeze', chance: 0.1 } },
    zap_cannon:    { name: 'Zap Cannon',    type: 'electric', power: 120, kind: 'strike', radius: 70, delay: 1.1 },
    twister:       { name: 'Twister',       type: 'dragon',   power: 45,  kind: 'area', radius: 130 },
    outrage:       { name: 'Outrage',       type: 'dragon',   power: 110, kind: 'dash', dashSpeed: 900, recharge: 1.4 },
    megahorn:      { name: 'Megahorn',      type: 'bug',      power: 110, kind: 'dash', dashSpeed: 850, recharge: 1.3 },
    dynamic_punch: { name: 'DynamicPunch',  type: 'fighting', power: 100, kind: 'melee', recharge: 1.3 },
    sacred_fire:   { name: 'Sacred Fire',   type: 'fire',     power: 100, kind: 'strike', radius: 90, delay: 0.7, hazard: { kind: 'fire', dur: 2.5, r: 70, pct: 0.02 }, status: { kind: 'burn', chance: 0.5 } },
    aeroblast:     { name: 'Aeroblast',     type: 'flying',   power: 100, kind: 'projectile', speed: 700, size: 16 },
    synthesis:     { name: 'Synthesis',     type: 'grass',    power: 0,   kind: 'heal', amount: 0.3, recharge: 2, pp: 5 },
    moonlight:     { name: 'Moonlight',     type: 'normal',   power: 0,   kind: 'heal', amount: 0.3, recharge: 2, pp: 5 },
    morning_sun:   { name: 'Morning Sun',   type: 'normal',   power: 0,   kind: 'heal', amount: 0.3, recharge: 2, pp: 5 },
    milk_drink:    { name: 'Milk Drink',    type: 'normal',   power: 0,   kind: 'heal', amount: 0.3, recharge: 2, pp: 5 },
    agility:       { name: 'Agility',       type: 'psychic',  power: 0,   kind: 'buff', stat: 'spd', stages: 2 },
    swords_dance:  { name: 'Swords Dance',  type: 'normal',   power: 0,   kind: 'buff', stat: 'atk', stages: 2 },
    charm:         { name: 'Charm',         type: 'normal',   power: 0,   kind: 'debuff', stat: 'atk', stages: -2 },
    cotton_spore:  { name: 'Cotton Spore',  type: 'grass',    power: 0,   kind: 'debuff', stat: 'spd', stages: -2 },
    fairy_wind:    { name: 'Fairy Wind',    type: 'fairy',    power: 40,  kind: 'projectile', speed: 460, size: 10 },
    draining_kiss: { name: 'Draining Kiss', type: 'fairy',    power: 50,  kind: 'melee', drain: 0.5 },
    dazzling_gleam:{ name: 'Dazzling Gleam',type: 'fairy',    power: 80,  kind: 'area', radius: 140 },
    play_rough:    { name: 'Play Rough',    type: 'fairy',    power: 90,  kind: 'melee' },
    moonblast:     { name: 'Moonblast',     type: 'fairy',    power: 95,  kind: 'projectile', speed: 480, size: 16 },
  });
  for (const [id, m] of Object.entries(MOVES)) m.id = id;

  // ---------- the 16 Johto gyms (anime-style circuit), in order of difficulty ----------
  PG.GYMS_JOHTO = [
    { id: 'cherrygrove', city: 'Cherrygrove City', name: 'Tide Gym', leader: 'Marina', type: 'water', badge: 'Tide Badge', aiSkill: 0.5,
      team: [['magikarp', 10], ['feebas', 11], ['lanturn', 12]] },
    { id: 'violet', city: 'Violet City', name: 'Zephyr Gym', leader: 'Falkner', type: 'flying', badge: 'Zephyr Badge', aiSkill: 0.53,
      team: [['audino', 13], ['bronzong', 14], ['dodrio', 15]] },
    { id: 'azalea', city: 'Azalea Town', name: 'Hive Gym', leader: 'Bugsy', type: 'bug', badge: 'Hive Badge', aiSkill: 0.56,
      team: [['shedinja', 17], ['wormadam', 18], ['scyther', 19]] },
    { id: 'ilex', city: 'Ilex Village', name: 'Grove Gym', leader: 'Willow', type: 'grass', badge: 'Grove Badge', aiSkill: 0.59,
      team: [['bulbasaur', 21], ['wormadam', 22], ['tropius', 23]] },
    { id: 'goldenrod', city: 'Goldenrod City', name: 'Plain Gym', leader: 'Whitney', type: 'normal', badge: 'Plain Badge', aiSkill: 0.62,
      team: [['castform', 24], ['castform', 25], ['exploud', 27]] },
    { id: 'ecruteak', city: 'Ecruteak City', name: 'Fog Gym', leader: 'Morty', type: 'ghost', badge: 'Fog Badge', aiSkill: 0.65,
      team: [['spiritomb', 28], ['dusclops', 30], ['gengar', 32]] },
    { id: 'cinder', city: 'Cinder Town', name: 'Ember Gym', leader: 'Blaze', type: 'fire', badge: 'Ember Badge', aiSkill: 0.68,
      team: [['torkoal', 33], ['spiritomb', 34], ['torkoal', 36]] },
    { id: 'cianwood', city: 'Cianwood City', name: 'Storm Gym', leader: 'Chuck', type: 'fighting', badge: 'Storm Badge', aiSkill: 0.71,
      team: [['hitmontop', 37], ['hitmontop', 38], ['poliwrath', 40]] },
    { id: 'olivine', city: 'Olivine City', name: 'Mineral Gym', leader: 'Jasmine', type: 'steel', badge: 'Mineral Badge', aiSkill: 0.74,
      team: [['magneton', 41], ['scizor', 42], ['steelix', 44]] },
    { id: 'rockvale', city: 'Rockvale Town', name: 'Crag Gym', leader: 'Ross', type: 'rock', badge: 'Crag Badge', aiSkill: 0.77,
      team: [['sudowoodo', 45], ['luvdisc', 46], ['golem', 48]] },
    { id: 'mahogany', city: 'Mahogany Town', name: 'Glacier Gym', leader: 'Pryce', type: 'ice', badge: 'Glacier Badge', aiSkill: 0.8,
      team: [['piloswine', 49], ['dewgong', 50], ['piloswine', 52]] },
    { id: 'ragewater', city: 'Ragewater Town', name: 'Volt Gym', leader: 'Raye', type: 'electric', badge: 'Volt Badge', aiSkill: 0.83,
      team: [['magneton', 53], ['lanturn', 54], ['ampharos', 56]] },
    { id: 'alph', city: 'Alph Ruins Town', name: 'Rune Gym', leader: 'Eusine', type: 'psychic', badge: 'Rune Badge', aiSkill: 0.86,
      team: [['mr_mime', 57], ['audino', 58], ['espeon', 60]] },
    { id: 'venom', city: 'Venom Hollow', name: 'Toxin Gym', leader: 'Janine', type: 'poison', badge: 'Toxin Badge', aiSkill: 0.89,
      team: [['wormadam', 61], ['pelipper', 62], ['crobat', 64]] },
    { id: 'shadowmere', city: 'Shadowmere', name: 'Eclipse Gym', leader: 'Karen', type: 'dark', badge: 'Eclipse Badge', aiSkill: 0.92,
      team: [['crawdaunt', 65], ['houndoom', 66], ['umbreon', 68]] },
    { id: 'blackthorn', city: 'Blackthorn City', name: 'Rising Gym', leader: 'Clair', type: 'dragon', badge: 'Rising Badge', aiSkill: 0.95,
      team: [['dragonair', 70], ['kingdra', 71], ['dragonite', 73]] },
  ];

  // ---------- regions ----------
  const STAGES = [
    { name: 'Grass Field', icon: '🌿', theme: 'grass', terrain: ['grass'] },
    { name: 'Lakeside Pools', icon: '🌊', theme: 'water', terrain: ['pool'] },
    { name: 'Rocky Ground', icon: '🪨', theme: 'rock', terrain: ['rock'] },
    { name: 'Forest Clearing', icon: '🌲', theme: 'forest', terrain: ['grass', 'rock'] },
    { name: 'Champion Stadium', icon: '🏆', theme: 'league', terrain: [] },
  ];
  PG.REGIONS = {
    1: {
      id: 1, name: 'Kanto', seed: 1337, mapW: 220, mapH: 160, home: 'Home Town', maxZone: 60,
      gyms: PG.GYMS, starters: PG.STARTERS, leagueTown: 'Indigo Plateau', leagueName: 'Pokémon League',
      league: { size: 32, prizes: [2000, 4000, 8000, 15000, 30000], stages: STAGES,
        levelCap: 78,   // no other entrant goes above this, so Blue is always the strongest
        rival: { name: 'Blue', level: 80, team: ['pidgeot', 'alakazam', 'gyarados', 'arcanine', 'exeggutor', 'rhydon'] } },   // level: fixed level for the rival's team
    },
    2: {
      id: 2, name: 'Johto', seed: 2002, mapW: 260, mapH: 200, home: 'New Bark Town', maxZone: 75,
      gyms: PG.GYMS_JOHTO, starters: ['meganium', 'typhlosion', 'feraligatr'], leagueTown: 'Silver Town', leagueName: 'Silver Conference',
      league: { size: 64, prizes: [3000, 6000, 10000, 16000, 25000, 40000],
        stages: [
          { name: 'Grass Field', icon: '🌿', theme: 'grass', terrain: ['grass'] },
          { name: 'Lakeside Pools', icon: '🌊', theme: 'water', terrain: ['pool'] },
          { name: 'Rocky Ground', icon: '🪨', theme: 'rock', terrain: ['rock'] },
          { name: 'Forest Clearing', icon: '🌲', theme: 'forest', terrain: ['grass', 'rock'] },
          { name: 'Beach Arena', icon: '🏖️', theme: 'sand', terrain: ['pool', 'rock'] },
          { name: 'Silver Stadium', icon: '🏆', theme: 'league', terrain: [] },
        ],
        rival: { name: 'Silver', team: ['feraligatr', 'crobat', 'alakazam', 'gengar', 'magneton', 'tyranitar'] } },
    },
  };
  PG.currentRegion = 1;
  PG.region = () => PG.REGIONS[PG.currentRegion];
  PG.gyms = () => PG.REGIONS[PG.currentRegion].gyms;
  // Which region's league / gyms a badge id belongs to.
  PG.regionOfGym = (id) => (PG.GYMS_JOHTO.some(g => g.id === id) ? 2 : 1);
})();
