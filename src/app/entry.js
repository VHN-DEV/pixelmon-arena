// ============================================
// PIXELMON - APPLICATION ENTRY
// Main entry point for Vite
// ============================================

// 1. Base game data
import "../data/base/game-data.js";

// 2. Platform
import "../platform/audio/audio-manager.js";

// 3. Additional Pokemon data
import "../data/pokemon/species-extra.js";
import "../data/regions/johto.js";
import "../data/pokemon/learnsets.js";
import "../data/trainers.js";

// 4. Pokemon system
import "../features/pokemon/pokemon.js";

// 5. Input system
import "../platform/input/input-manager.js";

// 6. World system
import "../features/world/world.js";

// 7. Battle rendering
import "../rendering/battle/battle-fx.js";
import "../rendering/battle/stadium-renderer.js";
import "../rendering/battle/ultimate-effects.js";
import "../rendering/battle/move-effects.js";

// 8. Battle engine
import "../features/battle/battle-engine.js";

// 9. World features
import "../features/world/interior.js";
import "../features/gyms/gym-system.js";
import "../data/gyms/johto-gyms.js";
import "../features/league/tournament-system.js";
import "../features/world/map-view.js";

// 10. User interface
import "../ui/ui.js";

// 11. Start game - MUST BE LAST
import "./bootstrap.js";