// Loài pixelmon-battle (tools/pixelmon-battle-source) không có, lấy từ dữ liệu Showdown của D:\Projects\pokemon: chỉ số, hệ, giới tính, tiến hoá...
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
  // GĐ 3b: mọi loài gốc còn lại của Pokédex quốc gia (#1-#1025). Mythical có mythical: true, không gặp ngoài tự nhiên (import-pixelmon-battle.mjs).
  // Gen 1
  'Weedle', 'Kakuna', 'Beedrill', 'Spearow', 'Fearow', 'Ekans', 'Arbok', 'Sandshrew', 'Sandslash', 'Jigglypuff', 'Wigglytuff',
  'Oddish', 'Gloom', 'Vileplume', 'Paras', 'Parasect', 'Venonat', 'Venomoth', 'Psyduck', 'Golduck', 'Ponyta', 'Rapidash',
  'Farfetch’d', 'Voltorb', 'Electrode', 'Cubone', 'Marowak', 'Lickitung', 'Chansey', 'Tangela', 'Kangaskhan', 'Goldeen',
  'Seaking', 'Pinsir', 'Ditto', 'Kabuto', 'Kabutops', 'Mewtwo', 'Mew',
  // Gen 2
  'Sentret', 'Furret', 'Hoothoot', 'Noctowl', 'Ledyba', 'Ledian', 'Spinarak', 'Ariados', 'Igglybuff', 'Natu', 'Xatu',
  'Bellossom', 'Marill', 'Azumarill', 'Hoppip', 'Skiploom', 'Jumpluff', 'Aipom', 'Sunkern', 'Sunflora', 'Yanma', 'Wooper',
  'Quagsire', 'Misdreavus', 'Unown', 'Girafarig', 'Pineco', 'Forretress', 'Dunsparce', 'Snubbull', 'Granbull', 'Qwilfish',
  'Shuckle', 'Slugma', 'Magcargo', 'Corsola', 'Remoraid', 'Octillery', 'Smeargle', 'Miltank', 'Blissey', 'Raikou', 'Entei',
  'Suicune', 'Lugia', 'Ho-Oh', 'Celebi',
  // Gen 3
  'Zigzagoon', 'Linoone', 'Wurmple', 'Silcoon', 'Beautifly', 'Cascoon', 'Dustox', 'Azurill', 'Nosepass', 'Sableye', 'Meditite',
  'Medicham', 'Volbeat', 'Illumise', 'Gulpin', 'Swalot', 'Spoink', 'Grumpig', 'Spinda', 'Cacnea', 'Cacturne', 'Zangoose',
  'Seviper', 'Lunatone', 'Kecleon', 'Shuppet', 'Banette', 'Chimecho', 'Clamperl', 'Huntail', 'Gorebyss', 'Regirock', 'Regice',
  'Registeel', 'Latias', 'Latios', 'Rayquaza', 'Jirachi', 'Deoxys',
  // Gen 4
  'Bidoof', 'Bibarel', 'Kricketot', 'Kricketune', 'Cranidos', 'Rampardos', 'Shieldon', 'Bastiodon', 'Combee', 'Vespiquen',
  'Pachirisu', 'Buizel', 'Floatzel', 'Cherubi', 'Cherrim', 'Ambipom', 'Drifloon', 'Drifblim', 'Mismagius', 'Glameow', 'Purugly',
  'Chingling', 'Stunky', 'Skuntank', 'Happiny', 'Chatot', 'Hippopotas', 'Hippowdon', 'Finneon', 'Lumineon', 'Snover',
  'Abomasnow', 'Lickilicky', 'Tangrowth', 'Yanmega', 'Probopass', 'Rotom', 'Uxie', 'Mesprit', 'Azelf', 'Dialga', 'Palkia',
  'Heatran', 'Regigigas', 'Giratina', 'Cresselia', 'Phione', 'Manaphy', 'Darkrai', 'Shaymin', 'Arceus',
  // Gen 5
  'Victini', 'Tepig', 'Pignite', 'Emboar', 'Patrat', 'Watchog', 'Lillipup', 'Herdier', 'Stoutland', 'Purrloin', 'Liepard',
  'Pansage', 'Simisage', 'Pansear', 'Simisear', 'Munna', 'Musharna', 'Blitzle', 'Zebstrika', 'Roggenrola', 'Boldore', 'Gigalith',
  'Woobat', 'Swoobat', 'Throh', 'Sawk', 'Sewaddle', 'Swadloon', 'Leavanny', 'Venipede', 'Whirlipede', 'Scolipede', 'Cottonee',
  'Whimsicott', 'Petilil', 'Lilligant', 'Basculin', 'Maractus', 'Dwebble', 'Crustle', 'Trubbish', 'Garbodor', 'Minccino',
  'Cinccino', 'Gothita', 'Gothorita', 'Gothitelle', 'Solosis', 'Duosion', 'Reuniclus', 'Ducklett', 'Swanna', 'Deerling',
  'Sawsbuck', 'Emolga', 'Karrablast', 'Escavalier', 'Foongus', 'Amoonguss', 'Frillish', 'Jellicent', 'Alomomola', 'Joltik',
  'Galvantula', 'Ferroseed', 'Ferrothorn', 'Elgyem', 'Beheeyem', 'Cubchoo', 'Beartic', 'Cryogonal', 'Stunfisk', 'Bouffalant',
  'Vullaby', 'Mandibuzz', 'Heatmor', 'Durant', 'Cobalion', 'Tornadus', 'Thundurus', 'Reshiram', 'Zekrom', 'Landorus', 'Kyurem',
  'Keldeo', 'Meloetta', 'Genesect',
  // Gen 6
  'Bunnelby', 'Diggersby', 'Scatterbug', 'Spewpa', 'Vivillon', 'Flabébé', 'Floette', 'Florges', 'Skiddo', 'Gogoat', 'Pancham',
  'Pangoro', 'Furfrou', 'Spritzee', 'Aromatisse', 'Swirlix', 'Slurpuff', 'Binacle', 'Barbaracle', 'Skrelp', 'Dragalge',
  'Clauncher', 'Clawitzer', 'Helioptile', 'Heliolisk', 'Dedenne', 'Carbink', 'Klefki', 'Bergmite', 'Avalugg', 'Xerneas',
  'Yveltal', 'Zygarde', 'Diancie', 'Hoopa',
  // Gen 7
  'Popplio', 'Brionne', 'Primarina', 'Pikipek', 'Trumbeak', 'Toucannon', 'Yungoos', 'Gumshoos', 'Grubbin', 'Charjabug',
  'Vikavolt', 'Oricorio', 'Mareanie', 'Toxapex', 'Mudbray', 'Mudsdale', 'Dewpider', 'Araquanid', 'Fomantis', 'Lurantis',
  'Morelull', 'Shiinotic', 'Salandit', 'Salazzle', 'Bounsweet', 'Steenee', 'Tsareena', 'Oranguru', 'Passimian', 'Sandygast',
  'Palossand', 'Pyukumuku', 'Type: Null', 'Silvally', 'Minior', 'Komala', 'Turtonator', 'Togedemaru', 'Bruxish', 'Drampa',
  'Dhelmise', 'Tapu Koko', 'Tapu Lele', 'Tapu Bulu', 'Tapu Fini', 'Cosmog', 'Cosmoem', 'Solgaleo', 'Lunala', 'Nihilego',
  'Xurkitree', 'Celesteela', 'Kartana', 'Guzzlord', 'Necrozma', 'Magearna', 'Marshadow', 'Poipole', 'Naganadel', 'Stakataka',
  'Blacephalon', 'Zeraora', 'Meltan', 'Melmetal',
  // Gen 8
  'Skwovet', 'Greedent', 'Blipbug', 'Dottler', 'Orbeetle', 'Nickit', 'Thievul', 'Gossifleur', 'Eldegoss', 'Chewtle', 'Drednaw',
  'Yamper', 'Boltund', 'Rolycoly', 'Carkol', 'Coalossal', 'Silicobra', 'Sandaconda', 'Cramorant', 'Arrokuda', 'Barraskewda',
  'Sizzlipede', 'Centiskorch', 'Clobbopus', 'Grapploct', 'Sinistea', 'Polteageist', 'Hatenna', 'Hattrem', 'Hatterene',
  'Perrserker', 'Cursola', 'Sirfetch’d', 'Runerigus', 'Milcery', 'Alcremie', 'Pincurchin', 'Snom', 'Frosmoth', 'Stonjourner',
  'Eiscue', 'Indeedee', 'Morpeko', 'Cufant', 'Copperajah', 'Dracozolt', 'Arctozolt', 'Arctovish', 'Zacian', 'Zamazenta',
  'Eternatus', 'Kubfu', 'Urshifu', 'Zarude', 'Regieleki', 'Regidrago', 'Glastrier', 'Spectrier', 'Calyrex', 'Basculegion',
  'Overqwil', 'Enamorus',
  // Gen 9
  'Sprigatito', 'Floragato', 'Meowscarada', 'Fuecoco', 'Crocalor', 'Skeledirge', 'Quaxly', 'Quaxwell', 'Quaquaval', 'Lechonk',
  'Oinkologne', 'Tarountula', 'Spidops', 'Nymble', 'Lokix', 'Tandemaus', 'Maushold', 'Fidough', 'Dachsbun', 'Smoliv', 'Dolliv',
  'Arboliva', 'Squawkabilly', 'Nacli', 'Naclstack', 'Garganacl', 'Wattrel', 'Kilowattrel', 'Maschiff', 'Mabosstiff', 'Shroodle',
  'Grafaiai', 'Bramblin', 'Brambleghast', 'Toedscool', 'Toedscruel', 'Klawf', 'Rellor', 'Rabsca', 'Flittle', 'Espathra',
  'Wiglett', 'Wugtrio', 'Bombirdier', 'Finizen', 'Palafin', 'Varoom', 'Revavroom', 'Cyclizar', 'Orthworm', 'Glimmet', 'Glimmora',
  'Greavard', 'Houndstone', 'Flamigo', 'Cetoddle', 'Cetitan', 'Veluza', 'Dondozo', 'Tatsugiri', 'Clodsire', 'Farigiraf',
  'Dudunsparce', 'Iron Treads', 'Frigibax', 'Arctibax', 'Baxcalibur', 'Gimmighoul', 'Gholdengo', 'Wo-Chien', 'Chien-Pao',
  'Ting-Lu', 'Chi-Yu', 'Koraidon', 'Miraidon', 'Walking Wake', 'Iron Leaves', 'Poltchageist', 'Sinistcha', 'Okidogi',
  'Munkidori', 'Fezandipiti', 'Gouging Fire', 'Raging Bolt', 'Iron Boulder', 'Iron Crown', 'Terapagos', 'Pecharunt',
  // GĐ 4: dạng vùng miền còn thiếu (gặp ngoài tự nhiên như loài riêng; dạng vùng chỉ tiến hoá từ dạng cùng vùng, showdown-data.mjs)
  'Rattata (Alola)', 'Raticate (Alola)', 'Diglett (Alola)', 'Dugtrio (Alola)', 'Meowth (Alola)', 'Persian (Alola)', 'Meowth (Galar)',
  'Geodude (Alola)', 'Graveler (Alola)', 'Golem (Alola)', 'Ponyta (Galar)', 'Rapidash (Galar)', 'Slowpoke (Galar)', 'Slowbro (Galar)',
  'Slowking (Galar)', 'Farfetch’d (Galar)', 'Grimer (Alola)', 'Muk (Alola)', 'Voltorb (Hisui)', 'Electrode (Hisui)', 'Marowak (Alola)',
  'Tauros (Paldea-Combat)', 'Tauros (Paldea-Blaze)', 'Tauros (Paldea-Aqua)', 'Wooper (Paldea)', 'Qwilfish (Hisui)', 'Corsola (Galar)',
  'Lilligant (Hisui)', 'Darumaka (Galar)', 'Darmanitan (Galar)', 'Yamask (Galar)', 'Zorua (Hisui)', 'Zoroark (Hisui)', 'Stunfisk (Galar)',
  'Avalugg (Hisui)', 'Basculin (White-Striped)',
  // GĐ 4: dạng chọn lúc sinh ra (FEMALE_FORME, BIRTH_FORMES trong import-pixelmon-battle.mjs), không gặp như loài riêng
  'Meowstic (F)', 'Indeedee (F)', 'Basculegion (F)', 'Oinkologne (F)',
  'Pumpkaboo (Small)', 'Pumpkaboo (Large)', 'Pumpkaboo (Super)', 'Gourgeist (Small)', 'Gourgeist (Large)', 'Gourgeist (Super)',
  'Basculin (Blue-Striped)', 'Tatsugiri (Droopy)', 'Tatsugiri (Stretchy)', 'Squawkabilly (Blue)', 'Squawkabilly (Yellow)',
  'Squawkabilly (White)', 'Sinistea (Antique)', 'Polteageist (Antique)', 'Poltchageist (Artisan)', 'Sinistcha (Masterpiece)',
  'Maushold (Four)', 'Dudunsparce (Three-Segment)',
  // GĐ 4: nhánh tiến hoá còn thiếu (import-evolution-data.mjs): Kubfu đọc Scroll of Waters, Rockruff tiến hoá lúc hoàng hôn
  'Urshifu (Rapid-Strike)', 'Lycanroc (Dusk)',
  // GĐ 5: dạng đổi được ngoài trận (Showdown changesFrom; features/pokemon/form-rules.js), không gặp như loài riêng.
  // Đổi bằng đồ quan trọng (đồ điện cho Rotom, Meteorite...), mật hoa (Oricorio), món cầm (Plate, Memory, Drive, mặt nạ, Griseous Core...),
  // ghép với Pokémon khác (DNA Splicers, N-Solarizer / N-Lunarizer, Reins of Unity) hay biết chiêu (Keldeo biết Secret Sword)
  'Rotom (Heat)', 'Rotom (Wash)', 'Rotom (Frost)', 'Rotom (Fan)', 'Rotom (Mow)',
  'Deoxys (Attack)', 'Deoxys (Defense)', 'Deoxys (Speed)', 'Shaymin (Sky)', 'Hoopa (Unbound)', 'Zygarde (10%)',
  'Tornadus (Therian)', 'Thundurus (Therian)', 'Landorus (Therian)', 'Enamorus (Therian)',
  'Kyurem (Black)', 'Kyurem (White)', 'Necrozma (Dusk-Mane)', 'Necrozma (Dawn-Wings)', 'Calyrex (Ice)', 'Calyrex (Shadow)',
  'Oricorio (Pom-Pom)', 'Oricorio (Pa\'u)', 'Oricorio (Sensu)',
  'Dialga (Origin)', 'Palkia (Origin)', 'Giratina (Origin)', 'Keldeo (Resolute)',
  'Arceus (Bug)', 'Arceus (Dark)', 'Arceus (Dragon)', 'Arceus (Electric)', 'Arceus (Fairy)', 'Arceus (Fighting)', 'Arceus (Fire)',
  'Arceus (Flying)', 'Arceus (Ghost)', 'Arceus (Grass)', 'Arceus (Ground)', 'Arceus (Ice)', 'Arceus (Poison)', 'Arceus (Psychic)',
  'Arceus (Rock)', 'Arceus (Steel)', 'Arceus (Water)',
  'Silvally (Bug)', 'Silvally (Dark)', 'Silvally (Dragon)', 'Silvally (Electric)', 'Silvally (Fairy)', 'Silvally (Fighting)',
  'Silvally (Fire)', 'Silvally (Flying)', 'Silvally (Ghost)', 'Silvally (Grass)', 'Silvally (Ground)', 'Silvally (Ice)',
  'Silvally (Poison)', 'Silvally (Psychic)', 'Silvally (Rock)', 'Silvally (Steel)', 'Silvally (Water)',
  'Genesect (Douse)', 'Genesect (Shock)', 'Genesect (Burn)', 'Genesect (Chill)',
  'Ogerpon (Wellspring)', 'Ogerpon (Hearthflame)', 'Ogerpon (Cornerstone)',
];
