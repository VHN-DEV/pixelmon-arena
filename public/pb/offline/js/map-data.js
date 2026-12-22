// The maps a battle can be fought on, as the map wheel and the screen after it (map-select.js) show them: every arena
// of the engine, then the battle fields (field-data.js). Each has its number, its name and a picture (tools/maps/shoot-maps.js).
// Pure data: main.js gives the arenas (the engine's own list), so an arena the engine gains is on the wheel at once.
import { FIELDS, FIELD_ARENA } from './field-data.js';

/** By the engine's arena key: where it is, the colour of its slice (from its picture), and what it is known for. */
export const ARENA_INFO = {
  mtsilver: { region: 'Johto', color: '#768da7', about: 'Ngọn núi tuyết giữa Johto và Kanto, nơi huấn luyện viên huyền thoại Red chờ người thách đấu.' },
  mtsilver2: { region: 'Johto', color: '#7387ab', about: 'Đỉnh Mt. Silver phủ tuyết trắng, sân đấu kẻ ngay trên nền băng giữa các vách đá.' },
  stadium: { region: 'Sân vận động', color: '#705f48', about: 'Sân đất nện cổ điển. Trên sân có vài thùng gỗ, đòn nổ làm vỡ được.' },
  stevencave: { region: 'Hoenn', color: '#a77697', about: 'Góc sâu trong hang Meteor Falls, nơi Steven Stone chờ những nhà vô địch.' },
  championroom: { region: 'Sinnoh', color: '#5c6790', about: 'Căn phòng cuối của Liên Minh Sinnoh, nơi Nhà Vô Địch Cynthia nhận lời thách đấu.' },
  nscastle: { region: 'Unova', color: '#308783', about: 'Lâu đài của N, trồi lên từ lòng đất bao quanh Liên Minh Unova.' },
  lumiose: { region: 'Kalos', color: '#926a57', about: 'Quảng trường dưới chân Prism Tower, đèn giăng sáng và bàn cà phê quanh sân.' },
  indigo: { region: 'Kanto', color: '#68b5b1', about: 'Cao nguyên của Liên Minh Pokémon, đích đến của huấn luyện viên Kanto và Johto.' },
  cerulean: { region: 'Kanto', color: '#534e84', about: 'Hang pha lê tối bên Cerulean City, nơi Mewtwo ẩn mình.' },
  lumiconf: { region: 'Kalos', color: '#988457', about: 'Sân lớn của giải Lumiose Conference trong anime, nơi Ash gặp Alain ở chung kết. Dòng suối chảy ngang sân.' },
  aether: { region: 'Alola', color: '#6191bc', about: 'Đại sảnh trắng của Aether Foundation, trên đảo nhân tạo giữa biển Alola.' },
  aetherdeck: { region: 'Alola', color: '#3db6c4', about: 'Boong ngoài trời của Aether Paradise, bốn bề là biển xanh.' },
  battletower: { region: 'Nhiều vùng', color: '#697fb4', about: 'Tháp của những chuỗi trận liên tiếp, có mặt ở nhiều vùng từ Johto tới Galar.' },
  unovaleague: { region: 'Unova', color: '#be933c', about: 'Đại sảnh vàng của Liên Minh Unova, tượng rồng canh trên bậc cao.' },
  wyndon: { region: 'Galar', color: '#407a4d', about: 'Sân vận động lớn của Galar, nơi đá trận chung kết Champion Cup.' },
  sootoisle: { region: 'Hoenn', color: '#3990d0', about: 'Đảo cát giữa hồ Sootopolis, thành phố nằm trong miệng núi lửa.' },
  areazero: { region: 'Paldea', color: '#4c4275', about: 'Đáy Great Crater của Paldea, nơi bắt nguồn năng lượng Terastal.' },
  spearpillar: { region: 'Sinnoh', color: '#4b4870', about: 'Đền cổ đổ nát trên đỉnh Mt. Coronet, nơi Dialga và Palkia được gọi tới.' },
  distortionworld: { region: 'Sinnoh', color: '#a16c79', about: 'Thế giới của Giratina, nơi thời gian và không gian không theo quy luật nào.' },
  route103: { region: 'Hoenn', color: '#499e5b', about: 'Bãi cỏ ven nước gần Oldale Town, nơi diễn ra trận đầu tiên với đối thủ của bạn.' },
  route30: { region: 'Johto', color: '#6fc055', about: 'Con đường làng phía bắc Cherrygrove City, nơi các huấn luyện viên nhí hay rủ đấu.' },
  belltower: { region: 'Johto', color: '#db8a24', about: 'Sân trước Bell Tower ở Ecruteak City, lá phong rơi vàng, gắn với truyền thuyết Ho-Oh.' },
  lilyvalley: { region: 'Sinnoh', color: '#c19c5d', about: 'Sân của giải Liên Minh Sinnoh trong anime, khán đài kín người.' },
  silverconf: { region: 'Johto', color: '#bb8f60', about: 'Sân của giải Liên Minh Johto trong anime, những tảng đá nằm rải trên sân đất.' },
  prismtower: { region: 'Kalos', color: '#5f7f95', about: 'Gym hệ Electric của Clemont, ngay trong toà Prism Tower ở Lumiose City.' },
  lavaridge: { region: 'Hoenn', color: '#b98c62', about: 'Gym hệ Fire của Flannery, sân cát nóng bên suối nước nóng.' },
  mastery54: { region: 'Kalos', color: '#9c8965', about: 'Toà tháp ở Shalour City, nơi truyền lại bí mật của Mega Evolution.' },
  snowbelle: { region: 'Kalos', color: '#6990b5', about: 'Gym hệ Ice của Wulfric, sàn băng giữa rừng tuyết.' },
  skybattle: { region: 'Kalos', color: '#6e7fa2', about: 'Bãi đáp trên cao giữa mây, theo kiểu đấu Sky Battle của Kalos.' },
  cianwoodgym: { region: 'Johto', color: '#5e8394', about: 'Gym hệ Fighting của Chuck, bên dòng thác nơi ông luyện tập.' },
  cyllage: { region: 'Kalos', color: '#b58c69', about: 'Gym hệ Rock của Grant, sàn đá lộ hoá thạch dưới chân tường leo núi.' },
  shamouti: { region: 'Quần đảo Orange', color: '#d8a945', about: 'Hòn đảo có đền thờ trong phim Pokémon 2000, gắn với truyền thuyết Lugia.' },
  pyramidhall: { region: 'Kanto', color: '#9c7148', about: 'Bên trong Battle Pyramid của Brandon, thử thách cuối của Battle Frontier trong anime.' },
  snowpyramid: { region: 'Sinnoh', color: '#7684a7', about: 'Sân tuyết ở Snowpoint City, nơi Battle Pyramid của Brandon hạ xuống.' },
  templesinnoh: { region: 'Hisui', color: '#ab9273', about: 'Ngôi đền trên đỉnh Mt. Coronet thời Hisui, nơi Volo đấu trận quyết định.' },
  flarelabs: { region: 'Kalos', color: '#485170', about: 'Phòng thí nghiệm bí mật của Lysandre và Team Flare ở Lumiose City.' },
  nsroom: { region: 'Unova', color: '#318783', about: 'Căn phòng tuổi thơ của N trong lâu đài, có đường ray tàu hoả đồ chơi.' },
  viridiangym: { region: 'Kanto', color: '#8d6d49', about: 'Gym cuối của Kanto, do Giovanni, trùm Team Rocket, đứng đầu.' },
  ceriseisland: { region: 'Kanto', color: '#784840', about: 'Đảo núi lửa trong manga Pokémon Adventures, nơi Yellow đấu với Lance.' },
  ilexshrine: { region: 'Johto', color: '#407847', about: 'Miếu nhỏ trong Ilex Forest, nơi thờ Celebi, Pokémon xuyên thời gian.' },
  silph51: { region: 'Kanto', color: '#63729a', about: 'Toà nhà Silph Co. ở Saffron City, từng bị Team Rocket chiếm.' },
  sootorim: { region: 'Hoenn', color: '#cb9b52', about: 'Sootopolis lúc Groudon và Kyogre giao chiến: một bên nắng cháy, một bên mưa bão.' },
  towerroof53: { region: 'Hoenn', color: '#4d5178', about: 'Nóc Battle Tower của Battle Frontier lúc hoàng hôn.' },
  celadon55: { region: 'Kanto', color: '#a79676', about: 'Gym hệ Grass của Erika, vườn hoa bao quanh sân.' },
  saffrongym: { region: 'Kanto', color: '#8a5da9', about: 'Gym hệ Psychic của Sabrina, căn phòng tím đầy gương.' },
  nimbasagym: { region: 'Unova', color: '#4c4870', about: 'Gym hệ Electric của Elesa, sáng đèn như sàn diễn thời trang.' },
  potown: { region: 'Alola', color: '#585280', about: 'Thị trấn trên đảo Ula\'ula bị Guzma và Team Skull chiếm.' },
  icefall: { region: 'Quần đảo Sevii', color: '#6a8db4', about: 'Hang băng trên Four Island, gần quê nhà của Lorelei.' },
  paldealeague: { region: 'Paldea', color: '#c49459', about: 'Sân của Liên Minh Paldea, nơi Top Champion Geeta thử sức thí sinh.' },
  ikitown: { region: 'Alola', color: '#ad8557', about: 'Sàn đấu gỗ ở Iki Town, nơi đấu trong lễ hội dâng lên Tapu Koko.' },
  galactichq: { region: 'Sinnoh', color: '#5e7d93', about: 'Trụ sở của Cyrus và Team Galactic ở Veilstone City.' },
  dragonsden: { region: 'Johto', color: '#446f74', about: 'Hang rồng ở Blackthorn City, thánh địa của gia tộc dùng hệ Dragon.' },
  mtpyre2: { region: 'Hoenn', color: '#8b71a4', about: 'Đỉnh núi nghĩa trang, nơi giữ hai viên Orb của Groudon và Kyogre.' },
  mtchimney: { region: 'Hoenn', color: '#7f584b', about: 'Miệng núi lửa nơi Team Magma và Team Aqua chạm trán.' },
  driftveil: { region: 'Unova', color: '#8e6e4d', about: 'Gym hệ Ground của Clay, sân đấu nằm sâu trong hầm mỏ.' },
  grassstadium: { region: 'Sân vận động', color: '#5cb53b', about: 'Sân cỏ kẻ vạch giữa hàng cây và cờ xanh.' },
  forestclearing: { region: 'Rừng sâu', color: '#a08a4e', about: 'Khoảng đất trống giữa rừng, nắng rọi qua tán lá.' },
  seasidedeck: { region: 'Bờ biển', color: '#b98d5c', about: 'Sàn gỗ dựng trên mặt biển, rào bằng dây thừng.' },
  volcaniccrater: { region: 'Núi lửa', color: '#8a3b22', about: 'Nền đá nứt giữa hồ nham thạch.' },
  frozenrink: { region: 'Vùng băng tuyết', color: '#9dcdf2', about: 'Sàn băng giữa vách tuyết và tinh thể.' },
  unownruins: { region: 'Phế tích cổ', color: '#a8926f', about: 'Nền gạch cổ khắc hình Unown giữa những hàng cột đổ.' },
};

/** The small pictures of all the maps in one sheet, in the order of their numbers, for the wheel's slices and its middle. */
export const THUMBS = { url: 'pb/assets/maps/thumbs.webp', columns: 10, rows: 7 };

/**
 * A map of the wheel.
 * @typedef {object} BattleMap
 * @property {number} no        its number, from 1; a map keeps it whatever wheel it is on
 * @property {string} key       its key: the arena's, or the field's
 * @property {string} arena     the engine's arena the battle is fought on
 * @property {'water'|'ice'|'lava'|'rock'|'grass'|null} field  the battle field laid on it
 * @property {string} name
 * @property {string} region
 * @property {string} color
 * @property {string} about     what it is, or what a field does in battle
 * @property {string} picture   the URL of its picture
 */

/**
 * Every map, numbered.
 * @param {{ key: string, name: string }[]} arenas the engine's arenas (its ARENAS)
 * @returns {BattleMap[]}
 */
export function allMaps(arenas) {
  const maps = [
    ...arenas.map(({ key, name }) => ({ key, name, arena: key, field: null, region: '', color: '#6d7280', about: '', ...ARENA_INFO[key] })),
    ...Object.entries(FIELDS).map(([key, { name, color, help }]) => ({ key, name, arena: FIELD_ARENA, field: key, region: 'Silver Conference, Johto', color, about: help })),
  ];
  return maps.map((map, i) => ({ no: i + 1, ...map, picture: `pb/assets/maps/${map.key}.webp` }));
}
