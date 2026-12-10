// Player trainers you can pick at the start (sprites from pbranked).
// <key>.png: 12 overworld frames of 32x32 (right, left, down, up; each stand, step, step). <key>_face.png: 44x44 portrait.
window.PG = window.PG || {};

PG.TRAINERS = [
  { key: "alain", name: "Alain" },
  { key: "archie", name: "Archie" },
  { key: "ash", name: "Ash" },
  { key: "ashag", name: "Ash (Hoenn)" },
  { key: "ashjohto", name: "Ash (Johto)" },
  { key: "az", name: "AZ" },
  { key: "blue", name: "Blue" },
  { key: "brandon", name: "Brandon" },
  { key: "brendan", name: "Brendan" },
  { key: "bruno", name: "Bruno" },
  { key: "calem", name: "Calem" },
  { key: "crystal", name: "Crystal" },
  { key: "cynthia", name: "Cynthia" },
  { key: "cyrus", name: "Cyrus" },
  { key: "dawn", name: "Dawn" },
  { key: "diantha", name: "Diantha" },
  { key: "emerald", name: "Emerald" },
  { key: "erika", name: "Erika" },
  { key: "gold", name: "Ethan" },
  { key: "gary", name: "Gary" },
  { key: "ghetsis", name: "Ghetsis" },
  { key: "giovanni", name: "Giovanni" },
  { key: "gladion", name: "Gladion" },
  { key: "guile", name: "Guile Hideout" },
  { key: "hilbert", name: "Hilbert" },
  { key: "iris", name: "Iris" },
  { key: "jaiden", name: "Jaiden" },
  { key: "joey", name: "Joey" },
  { key: "jonathan", name: "Jonathan" },
  { key: "lance", name: "Lance" },
  { key: "leon", name: "Leon" },
  { key: "lillie", name: "Lillie" },
  { key: "lillie_dress", name: "Lillie (dress)" },
  { key: "lucas", name: "Lucas" },
  { key: "lysandre", name: "Lysandre" },
  { key: "maskedman", name: "Masked Man" },
  { key: "maxie", name: "Maxie" },
  { key: "may", name: "May" },
  { key: "mustard", name: "Mustard" },
  { key: "n", name: "N" },
  { key: "paul", name: "Paul" },
  { key: "oak", name: "Prof. Oak" },
  { key: "red", name: "Red" },
  { key: "rei", name: "Rei" },
  { key: "roxie", name: "Roxie" },
  { key: "ruby52", name: "Ruby" },
  { key: "sapphire52", name: "Sapphire" },
  { key: "silver", name: "Silver" },
  { key: "steven", name: "Steven" },
  { key: "victor", name: "Victor" },
  { key: "volo", name: "Volo" },
  { key: "wolfe", name: "Wolfe" },
  { key: "yellow", name: "Yellow" },
];

// The trainer's sheet once loaded, else null (loading starts on the first call).
const trainerImgs = {};
PG.trainerImg = (key) => {
  const img = trainerImgs[key] || (trainerImgs[key] = Object.assign(new Image(), { src: PG.trainerUrl(key) }));
  return img.complete && img.naturalWidth ? img : null;
};

// Sprite for an opponent: a trainer whose name is in theirs (e.g. Erika), else a fixed pick by name that isn't the player's.
PG.trainerFor = (name, exclude) => {
  const words = name.toLowerCase().split(/[^a-z]+/);
  const hit = PG.TRAINERS.find(t => words.includes(t.name.toLowerCase()));
  if (hit) return hit.key;
  const pool = PG.TRAINERS.filter(t => t.key !== exclude);
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pool[h % pool.length].key;
};

PG.trainerUrl = (key, face) => `${import.meta.env.BASE_URL}assets/sprites/trainers/${key}${face ? '_face' : ''}.png`;
