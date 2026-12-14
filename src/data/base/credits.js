// Màn Ghi công (ui/credits-ui.js): mỗi mục là một phần của game và nguồn của nó. source, by: tên riêng giữ nguyên;
// note: ghi chú thêm; license: giấy phép nguồn ghi rõ; url: trang gốc (hiện dạng chữ, không mở trình duyệt từ trong app).
// Nguồn của từng loại ảnh ghi ở đầu công cụ trong tools/ hoặc file dùng ảnh đó; thêm tài nguyên mới thì thêm mục ở đây.
// Người vẽ sprite PMD nằm riêng ở PG.SPRITE_ARTISTS (data/pokemon/sprite-credits.js, tools/import-sprite-credits.mjs).
window.PG = window.PG || {};

PG.CREDITS = [
  { use: PG.t('Pokémon on the map'), source: 'PMD Sprite Repository (SpriteCollab)', license: 'CC BY-NC 4.0', url: 'sprites.pmdcollab.org' },
  { use: PG.t('Pokémon in battles and menus'), source: 'Pokémon Showdown',
    note: PG.t('Black and White sprites by Game Freak; later Pokémon drawn in the same style by Smogon artists.'), url: 'play.pokemonshowdown.com/sprites' },
  { use: PG.t('Pokémon, move and item data; type and item icons'), source: 'Pokémon Showdown', license: 'MIT', url: 'github.com/smogon/pokemon-showdown' },
  { use: PG.t('Item icons, gym badges and some animated Pokémon'), source: 'PokéAPI sprites', url: 'github.com/PokeAPI/sprites' },
  { use: PG.t('Battle arenas, trainers and move effects'), source: 'pixelmon-battle', url: 'pixelmon-battle.com' },
  { use: PG.t('Trainer Card backgrounds'), source: 'Pokémon Showdown', note: PG.t('Battle backgrounds from Pokémon X, Y, Omega Ruby and Alpha Sapphire by Game Freak.'),
    url: 'play.pokemonshowdown.com/fx' },
  { use: PG.t('Outdoor map tiles'), source: 'Public Tiles', by: 'chaoticcherrycake' },
  { use: PG.t('Building interiors'), source: '4th gen Indoor Tileset', by: 'Akizakura16', note: PG.t('From the Pokémon Burning Scales project.'),
    url: 'github.com/Benitex/Pokemon-Burning-Scales' },
  { use: PG.t('People in towns and buildings'), source: 'OpenMon' },
  { use: PG.t('Menu icons'), source: 'PokéCatch Online', note: PG.t('Some item pictures from PokeRogue.'), url: 'pokecatch-online.app' },
  { use: PG.t('Eggs and incubators'), source: 'PokeMiners, Dittobase', note: PG.t('Pokémon GO art.'), url: 'github.com/PokeMiners/pogo_assets' },
  { use: PG.t('Rank emblems'), source: 'Serebii', note: PG.t('Pokémon TCG Pocket emblems.') },
  { use: PG.t('Fonts'), source: 'Jersey 10, Jersey 15', by: 'The Soft Type Project Authors', license: 'SIL OFL 1.1', url: 'github.com/scfried/soft-type-jersey' },
  { use: PG.t('Battle text font'), source: 'Press Start 2P', by: 'The Press Start 2P Project Authors', license: 'SIL OFL 1.1' },
];
