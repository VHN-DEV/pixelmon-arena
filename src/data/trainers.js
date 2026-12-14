// Player trainers you can pick at the start (sprites from pixelmon-battle).
// <key>.png: 12 overworld frames of 32x32 (right, left, down, up; each stand, step, step). <key>_face.png: 44x44 portrait.
// <key>_art.png: hình toàn thân 80x80 lấy từ Pokémon Showdown (play.pokemonshowdown.com/sprites/trainers/<art>.png); trainer không có `art` là Showdown không có nhân vật đó.
window.PG = window.PG || {};

PG.TRAINERS = [
  { key: "alain", name: "Alain", art: "alain" },
  { key: "archie", name: "Archie", art: "archie-gen6" },
  { key: "ash", name: "Ash", art: "ash" },
  { key: "ashag", name: "Ash (Hoenn)", art: "ash-hoenn" },
  { key: "ashjohto", name: "Ash (Johto)", art: "ash-johto" },
  { key: "az", name: "AZ", art: "az" },
  { key: "blue", name: "Blue", art: "blue" },
  { key: "brandon", name: "Brandon", art: "brandon" },
  { key: "brendan", name: "Brendan", art: "brendan" },
  { key: "bruno", name: "Bruno", art: "bruno" },
  { key: "calem", name: "Calem", art: "calem" },
  { key: "crystal", name: "Crystal", art: "kris" },
  { key: "cynthia", name: "Cynthia", art: "cynthia" },
  { key: "cyrus", name: "Cyrus", art: "cyrus" },
  { key: "dawn", name: "Dawn", art: "dawn" },
  { key: "diantha", name: "Diantha", art: "diantha" },
  { key: "emerald", name: "Emerald" },
  { key: "erika", name: "Erika", art: "erika" },
  { key: "gold", name: "Ethan", art: "ethan" },
  { key: "gary", name: "Gary", art: "blue-gen3" },
  { key: "ghetsis", name: "Ghetsis", art: "ghetsis" },
  { key: "giovanni", name: "Giovanni", art: "giovanni" },
  { key: "gladion", name: "Gladion", art: "gladion" },
  { key: "guile", name: "Guile Hideout" },
  { key: "hilbert", name: "Hilbert", art: "hilbert" },
  { key: "iris", name: "Iris", art: "iris" },
  { key: "jaiden", name: "Jaiden" },
  { key: "joey", name: "Joey" },
  { key: "jonathan", name: "Jonathan" },
  { key: "lance", name: "Lance", art: "lance" },
  { key: "leon", name: "Leon", art: "leon" },
  { key: "lillie", name: "Lillie", art: "lillie" },
  { key: "lillie_dress", name: "Lillie (dress)", art: "lillie-z" },
  { key: "lucas", name: "Lucas", art: "lucas" },
  { key: "lysandre", name: "Lysandre", art: "lysandre" },
  { key: "maskedman", name: "Masked Man" },
  { key: "maxie", name: "Maxie", art: "maxie-gen6" },
  { key: "may", name: "May", art: "may" },
  { key: "mustard", name: "Mustard", art: "mustard" },
  { key: "n", name: "N", art: "n" },
  { key: "paul", name: "Paul" },
  { key: "oak", name: "Prof. Oak", art: "oak" },
  { key: "red", name: "Red", art: "red" },
  { key: "rei", name: "Rei", art: "rei" },
  { key: "roxie", name: "Roxie", art: "roxie" },
  { key: "ruby52", name: "Ruby", art: "brendan-rs" },
  { key: "sapphire52", name: "Sapphire", art: "may-rs" },
  { key: "silver", name: "Silver", art: "silver" },
  { key: "steven", name: "Steven", art: "steven" },
  { key: "victor", name: "Victor", art: "victor" },
  { key: "volo", name: "Volo", art: "volo" },
  { key: "wolfe", name: "Wolfe" },
  { key: "yellow", name: "Yellow", art: "yellow" },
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

// Hình toàn thân cho thẻ HLV, null nếu trainer không có (thẻ dùng lại frame overworld)
PG.trainerArt = (key) => PG.TRAINERS.find(t => t.key === key)?.art ? `${import.meta.env.BASE_URL}assets/sprites/trainers/${key}_art.png` : null;
PG.trainerUrl = (key, face) => `${import.meta.env.BASE_URL}assets/sprites/trainers/${key}${face ? '_face' : ''}.png`;
// Mặt trainer không nền (tools/make-clear-trainer-faces.mjs), cho khung avatar pixel vốn đã có nền riêng
PG.trainerClearFaceUrl = (key) => `${import.meta.env.BASE_URL}assets/sprites/trainers/${key}_face_clear.png`;
