// Signature moves: the moves that are one species' own in the games (Psystrike is Mewtwo's, Pyro Ball Cinderace's), with the
// national Pokédex numbers of the species they belong to (an evolution line or a fused form that has it too: Fusion Flare is White
// Kyurem's as well as Reshiram's). Another species that borrows one (Accelgor's Water Shuriken) does not make it its own.
// Used by cut-ins.js: the owner using one gets a cut-in. Only moves some species' pool here has (public/roster.json,
// public/adventure/species.json); a move added to a pool that is a species' own belongs here too.

/** Move name (as the pools name it) → the national Pokédex numbers of its owners. */
export const SIGNATURE_MOVES = {
  // legendary and mythical Pokémon
  'Freezing Glare': [144], 'Thunderous Kick': [145], 'Fiery Wrath': [146], 'Psystrike': [150],
  'Sacred Fire': [250, 244], 'Aeroblast': [249], 'Mist Ball': [380], 'Luster Purge': [381],
  'Origin Pulse': [382], 'Precipice Blades': [383], 'Dragon Ascent': [384], 'Doom Desire': [385], 'Psycho Boost': [386],
  'Roar of Time': [483], 'Spacial Rend': [484], 'Crush Grip': [486], 'Shadow Force': [487], 'Heart Swap': [490],
  'Dark Void': [491], 'Seed Flare': [492], 'Judgment': [493], 'V-create': [494], 'Searing Shot': [494],
  'Blue Flare': [643], 'Fusion Flare': [643, 646], 'Bolt Strike': [644], 'Fusion Bolt': [644, 646],
  'Glaciate': [646], 'Freeze Shock': [646], 'Ice Burn': [646], 'Secret Sword': [647], 'Relic Song': [648], 'Techno Blast': [649],
  'Geomancy': [716], 'Oblivion Wing': [717], 'Thousand Arrows': [718], "Land's Wrath": [718], 'Diamond Storm': [719],
  'Hyperspace Hole': [720], 'Hyperspace Fury': [720], 'Steam Eruption': [721], 'Multi-Attack': [773],
  'Sunsteel Strike': [791], 'Moongeist Beam': [792], 'Prismatic Laser': [800], 'Photon Geyser': [800],
  'Fleur Cannon': [801], 'Spectral Thief': [802], 'Plasma Fists': [807], 'Double Iron Bash': [809],
  'Behemoth Blade': [888], 'Behemoth Bash': [889], 'Dynamax Cannon': [890], 'Eternabeam': [890],
  // the others' (Flying Press: Hawlucha's, and Pikachu Libre's special move)
  'Volt Tackle': [172, 25, 26], 'Raging Bull': [128], 'Infernal Parade': [157], 'Triple Kick': [237],
  'Attack Order': [416], 'Defend Order': [416], 'Rock Wrecker': [464], 'Ceaseless Edge': [503], 'Bitter Malice': [570, 571],
  'Gear Grind': [599, 600, 601], 'Fiery Dance': [637, 994], 'Water Shuriken': [656, 657, 658], 'Light of Ruin': [670],
  "King's Shield": [681], 'Flying Press': [701, 25], 'Spirit Shackle': [724], 'Triple Arrows': [724], 'Ice Hammer': [740],
  'Accelerock': [745], 'Floral Healing': [764], 'Clanging Scales': [784], 'Clangorous Soul': [784],
  'Drum Beating': [812], 'Pyro Ball': [815], 'Snipe Shot': [818], 'Overdrive': [849],
  'Spirit Break': [859, 860, 861], 'False Surrender': [860, 861], 'Meteor Assault': [865], 'No Retreat': [870],
  'Fishious Rend': [882, 883], 'Dragon Darts': [887], 'Psyshield Bash': [899], 'Stone Axe': [900], 'Dire Claw': [903],
  'Double Shock': [923], 'Armor Cannon': [936], 'Bitter Blade': [937], 'Gigaton Hammer': [959], 'Rage Fist': [57, 979],
  'Kowtow Cleave': [983], 'Ivy Cudgel': [1017], 'Electro Shot': [1018], 'Fickle Beam': [1019],
};
