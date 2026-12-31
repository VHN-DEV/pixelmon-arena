// ============================================
// PIXELMON - APPLICATION ENTRY
// Main entry point for Vite
// ============================================

// 0. Ngôn ngữ: nạp trước tiên vì dữ liệu game dịch chữ ngay lúc nạp
import "../i18n/i18n.js";

// 1. Base game data
import "../data/base/game-data.js";
import "../data/base/form-items.js";
import "../data/base/key-items.js";
import "../data/base/credits.js";

// 2. Platform
import "../platform/audio/audio-manager.js";
import "../platform/cloud/cloud-save.js";
import "../platform/offline/offline-support.js";
import "../platform/offline/offline-download.js";

// 3. Additional Pokemon data
import "../data/pokemon/roster.js";
import "../data/pokemon/evolution-data.js";
import "../data/pokemon/species-facts.js";
import "../data/pokemon/sprite-variants.js";
import "../data/pokemon/mega-forms.js";
import "../data/pokemon/sprite-credits.js";
import "../data/regions/johto.js";
import "../data/pokemon/learnsets.js";
// Mọi chiêu còn lại của Showdown và bảng học chiêu theo cấp (ghi đè bảng trong roster.js), nạp sau mọi chiêu chỉnh tay
import "../data/pokemon/showdown-moves.js";
import "../data/pokemon/egg-groups.js";
import "../data/trainers.js";
import "../data/arenas/pixelmon-battle-arena-props.js";

// 4. Pokemon system
import "../features/pokemon/pokemon.js";
// bản web: ẩn loài không mang ảnh (trước mọi chỗ liệt kê loài)
import "../features/pokemon/web-roster.js";

// 5. Input system
import "../platform/input/input-manager.js";

// 6. World system
import "../features/world/world.js";

// 7. Battle rendering
import "../rendering/battle/battle-fx.js";
import "../rendering/battle/move-effects.js";
import "../rendering/battle/battle-atmosphere.js";
import "../rendering/battle/battle-sprites.js";

// 8. Battle engine
import "../features/battle/battle-engine.js";
// Trận bằng engine của pixelmon-battle (public/pb/): bảng loài và chiêu sang mã của engine, rồi lớp trận và màn trận
import "../data/pokemon/pixelmon-battle-keys.js";
import "../data/pokemon/pixelmon-battle-moves.js";
import "../data/pokemon/move-tutors.js";
import "../data/pokemon/tutor-learners.js";
import "../features/battle/pb/pb-battle.js";
import "../features/battle/quick-match.js";
import "../features/pvp/pvp-session.js";
import "../features/pvp/ranked-session.js";

// Màn tiêu đề (cảnh động dùng BattleFx và hiệu ứng chiêu nên nạp sau phần trận đấu)
import "../features/title/title-scene.js";

// 9. World features
import "../features/world/interior.js";
import "../features/gyms/gym-system.js";
import "../data/gyms/johto-gyms.js";
import "../features/league/tournament-system.js";
import "../features/world/map-view.js";
import "../features/trainer/trainer-card.js";
import "../features/trade/trade-service.js";
import "../features/social/social-session.js";
import "../features/eggs/egg-service.js";

// 10. User interface
import "../ui/ui.js";
// Màn chiêu thức, hộp quên chiêu, thẻ lên cấp (thay openMoves/offerMove của ui.js), dùng UI.markup nên nạp ngay sau ui.js
import "../ui/moves-ui.js";
import "../ui/trade-ui.js";
// Màn bắt Pokémon sau khi hạ nó, dùng khung của màn trao đổi nên nạp sau trade-ui.js
import "../ui/catch-ui.js";
// Màn mở đầu người chơi mới, dùng khung thẻ của màn trao đổi nên nạp sau trade-ui.js
import "../ui/intro-ui.js";
import "../ui/egg-ui.js";
// Thợ tỉa lông Furfrou ở Trung tâm Pokémon, dùng khung của màn trao đổi nên nạp sau trade-ui.js
import "../ui/groomer-ui.js";
// Pokédex và màn Ghi công, dùng khung của màn trao đổi nên nạp sau trade-ui.js
import "../ui/dex-ui.js";
import "../ui/credits-ui.js";
import "../ui/pvp-ui.js";
import "../ui/ranked-ui.js";
// Màn Bạn bè, dùng khung của màn trao đổi và gắn danh sách mời nhanh vào phòng đấu / phòng trao đổi
import "../ui/friends-ui.js";
import "../ui/offline-ui.js";

// 11. Start game - MUST BE LAST
import "./bootstrap.js";