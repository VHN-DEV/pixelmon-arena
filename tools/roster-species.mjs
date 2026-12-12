// Loài pbranked (tools/pbranked-source) không có, lấy từ dữ liệu Showdown của D:\Projects\pokemon: chỉ số, hệ, giới tính, tiến hoá...
// do các công cụ import-* suy ra; sheet bản đồ tải từ SpriteCollab (pmd-sprites.mjs, speciesSpriteDir), loài chưa có sheet thì
// đứng trên bản đồ bằng ảnh động Gen 5 (import-pokemon-portraits.mjs).
// Tên ghi như game hiện: dạng vùng miền và dạng khác "Sandshrew (Alola)" (id sandshrew_alola), còn lại như Pokédex Showdown.
// Thêm loài: ghi tên vào đây rồi chạy lại các công cụ import-* (thứ tự trong README).
export const SHOWDOWN_SPECIES = [
  // trước GĐ 3
  'Kyogre', 'Groudon', 'Charmander', 'Chikorita', 'Cyndaquil', 'Totodile', 'Bayleef', 'Quilava', 'Croconaw',
  // GĐ 3, đợt 3a: các loài còn thiếu trong những dòng tiến hoá game đã có (tools/roster-census.mjs).
  // Meowstic-F không thêm: game vẽ Meowstic cái bằng ngoại hình cái của Meowstic (import-sprite-variants.mjs).
  // Gen 1
  'Ivysaur', 'Charmeleon', 'Wartortle', 'Caterpie', 'Metapod', 'Pidgey', 'Pidgeotto', 'Rattata', 'Sandshrew (Alola)',
  'Nidoran-F', 'Nidorina', 'Nidoran-M', 'Nidorino', 'Clefairy', 'Vulpix', 'Vulpix (Alola)', 'Zubat', 'Golbat', 'Diglett', 'Meowth',
  'Mankey', 'Primeape', 'Growlithe', 'Growlithe (Hisui)', 'Poliwag', 'Poliwhirl', 'Abra', 'Kadabra', 'Machop', 'Bellsprout',
  'Weepinbell', 'Tentacool', 'Geodude', 'Slowpoke', 'Magnemite', 'Doduo', 'Seel', 'Grimer', 'Shellder', 'Gastly', 'Haunter',
  'Drowzee', 'Krabby', 'Exeggcute', 'Exeggutor (Alola)', 'Hitmonlee', 'Hitmonchan', 'Koffing', 'Weezing (Galar)', 'Rhyhorn',
  'Horsea', 'Seadra', 'Staryu', 'Mr. Mime (Galar)', 'Eevee', 'Vaporeon', 'Flareon', 'Porygon', 'Omanyte', 'Dratini',
  // Gen 2
  'Chinchou', 'Pichu', 'Cleffa', 'Togepi', 'Togetic', 'Mareep', 'Flaaffy', 'Murkrow', 'Slowking', 'Gligar', 'Sneasel (Hisui)',
  'Teddiursa', 'Swinub', 'Houndour', 'Phanpy', 'Stantler', 'Tyrogue', 'Smoochum', 'Elekid', 'Magby', 'Larvitar', 'Pupitar',
  // Gen 3
  'Treecko', 'Grovyle', 'Torchic', 'Combusken', 'Mudkip', 'Marshtomp', 'Poochyena', 'Zigzagoon (Galar)', 'Linoone (Galar)',
  'Lotad', 'Lombre', 'Seedot', 'Nuzleaf', 'Taillow', 'Wingull', 'Ralts', 'Kirlia', 'Surskit', 'Shroomish', 'Slakoth', 'Vigoroth',
  'Nincada', 'Whismur', 'Loudred', 'Makuhita', 'Skitty', 'Aron', 'Electrike', 'Roselia', 'Carvanha', 'Wailmer', 'Numel',
  'Trapinch', 'Vibrava', 'Swablu', 'Barboach', 'Corphish', 'Baltoy', 'Lileep', 'Anorith', 'Duskull', 'Wynaut', 'Snorunt',
  'Spheal', 'Sealeo', 'Bagon', 'Shelgon', 'Beldum', 'Metang',
  // Gen 4
  'Turtwig', 'Grotle', 'Chimchar', 'Monferno', 'Piplup', 'Prinplup', 'Starly', 'Staravia', 'Shinx', 'Luxio', 'Budew', 'Burmy',
  'Wormadam (Sandy)', 'Wormadam (Trash)', 'Mothim', 'Shellos', 'Buneary', 'Bronzor', 'Bonsly', 'Mime Jr.', 'Gible', 'Gabite',
  'Munchlax', 'Riolu', 'Skorupi', 'Croagunk', 'Mantyke', 'Magmortar', 'Leafeon', 'Glaceon', 'Porygon-Z', 'Dusknoir',
  // Gen 5
  'Snivy', 'Servine', 'Oshawott', 'Dewott', 'Panpour', 'Pidove', 'Tranquill', 'Drilbur', 'Timburr', 'Gurdurr', 'Tympole',
  'Palpitoad', 'Sandile', 'Krokorok', 'Darumaka', 'Scraggy', 'Yamask', 'Tirtouga', 'Archen', 'Zorua', 'Vanillite', 'Vanillish',
  'Klink', 'Klang', 'Tynamo', 'Eelektrik', 'Litwick', 'Lampent', 'Axew', 'Fraxure', 'Shelmet', 'Mienfoo', 'Golett', 'Pawniard',
  'Rufflet', 'Braviary (Hisui)', 'Deino', 'Zweilous', 'Larvesta',
  // Gen 6
  'Chespin', 'Quilladin', 'Fennekin', 'Braixen', 'Froakie', 'Frogadier', 'Fletchling', 'Fletchinder', 'Litleo', 'Espurr',
  'Honedge', 'Doublade', 'Inkay', 'Tyrunt', 'Amaura', 'Goomy', 'Sliggoo', 'Sliggoo (Hisui)', 'Goodra (Hisui)', 'Phantump',
  'Pumpkaboo', 'Noibat',
  // Gen 7
  'Rowlet', 'Dartrix', 'Litten', 'Torracat', 'Crabrawler', 'Cutiefly', 'Rockruff', 'Lycanroc (Midnight)', 'Stufful', 'Wimpod',
  'Jangmo-o', 'Hakamo-o',
  // Gen 8
  'Grookey', 'Thwackey', 'Scorbunny', 'Raboot', 'Sobble', 'Drizzile', 'Rookidee', 'Corvisquire', 'Wooloo', 'Applin', 'Flapple',
  'Appletun', 'Toxel', 'Toxtricity (Low-Key)', 'Impidimp', 'Morgrem', 'Mr. Rime', 'Dreepy', 'Drakloak',
  // Gen 9
  'Pawmi', 'Pawmo', 'Charcadet', 'Armarouge', 'Tadbulb', 'Capsakid', 'Tinkatink', 'Tinkatuff', 'Dipplin',
];
