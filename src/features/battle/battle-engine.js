// Real-time arena battle. Both sides move freely; moves have hitboxes you can dodge.
// After each move a fighter is "tired" for MOVE_COOLDOWN_BASE * (1 + TIREDNESS_FACTOR * missingHp%).
import {
  HELD_ITEM_TICK_SECONDS, GEM_POWER, WEATHER_ROCK_DURATION, findStatMultiplier, findPowerMultiplier, findCritMultiplier,
  findEffectiveness, findTickHpRatio, shouldEndure, findCooldownMultiplier, shouldEatResistBerry, RESIST_BERRY_DAMAGE,
} from './held-item-rules.js';
import { DYNAMAX_SECONDS, GMAX_CRIT_BOOST, toMaxMove } from './max-move-rules.js';
import { drawBallSprite } from '../../rendering/ball-sprite.js';

(function () {
  const { CONFIG, MOVES } = PG;
  const ARENA_W = PG.ARENA.W, ARENA_H = PG.ARENA.H;
  const RADIUS = 30;
  const LUNGE_SPEED = 1100;
  // Arena-fighter mechanics
  const ROLL_TIME = 0.3, ROLL_SPEED = 620;   // dodge roll: invulnerable while rolling
  const ROLL_CD = 1.5;                        // chờ chừng này giữa hai lần né (pixelmon-battle)
  const CHARGE_FULL = 0.8;                                     // hold a move this long for a full charge
  // Each type's ultimate (unlocked when the special meter is full). look: which strike visuals to borrow.
  const ULTS = {
    normal: ['Breakneck Blitz', 'generic'], fire: ['Inferno Overdrive', 'fire_blast'], water: ['Hydro Vortex', 'generic'],
    grass: ['Bloom Doom', 'generic'], electric: ['Gigavolt Havoc', 'thunder'], ice: ['Subzero Slammer', 'generic'],
    fighting: ['All-Out Pummeling', 'generic'], poison: ['Acid Downpour', 'sludge_bomb'], ground: ['Tectonic Rage', 'dig'],
    flying: ['Supersonic Skystrike', 'generic'], psychic: ['Shattered Psyche', 'psychic'], bug: ['Savage Spin-Out', 'generic'],
    rock: ['Continental Crush', 'rock_slide'], ghost: ['Never-Ending Nightmare', 'night_shade'], dragon: ['Devastating Drake', 'generic'],
    dark: ['Black Hole Eclipse', 'night_shade'], steel: ['Corkscrew Crash', 'generic'], fairy: ['Twinkle Tackle', 'generic'],
  };
  const INTRO_TIME = 1.5;
  // Trận mô phỏng theo bước cố định, không theo tần số màn hình, để hai máy (PvP) chạy ra cùng kết quả
  const STEP_SECONDS = 1 / 60;
  const MAX_STEP_DEBT_SECONDS = 0.25;
  const MOVE_SLOTS = [0, 1, 2, 3];
  const TAP_ACTIONS = ['move0', 'move1', 'move2', 'move3', 'bond', 'mega', 'dodge', 'guard', 'ult', 'ball', 'switch', 'run'];
  // Lệnh người chơi trong một bước { x, y, held: [4 bool], taps: [hành động] } là JSON thuần, gửi qua mạng được.
  // Đây là nguồn lệnh từ bàn phím / cảm ứng của máy này; PvP sẽ thêm nguồn lệnh cùng dạng nhận từ đối thủ.
  let pendingSwitchTo = null;   // nút đổi nhanh trên HUD: số thứ tự con muốn đổi trong đội, đi kèm lệnh của bước kế tiếp
  const localControls = {
    read() {
      const I = PG.Input, a = I.axis(), switchTo = pendingSwitchTo;
      pendingSwitchTo = null;
      return { x: a.x, y: a.y, held: MOVE_SLOTS.map(i => I.held('move' + i)), taps: TAP_ACTIONS.filter(action => I.consume(action)), switchTo };
    },
    discard() { PG.Input.clear(); pendingSwitchTo = null; },
  };
  // Chữ, màu và âm thanh khi vùng nguy hiểm gây sát thương
  const HAZARD_LOOK = {
    poison: { icon: '☠', color: '#c86cd8', sfx: 'poison' },
    fire: { icon: '🔥', color: '#ff8c3a', sfx: 'burn' },
    electric: { icon: '⚡', color: '#ffe14a', sfx: 'hit' },
  };
  const THROW_T = 0.6, RECALL_T = 0.8;   // Poké Ball flight when sending out; red-beam recall
  // Tung bóng như pixelmon-battle: trainer ngả người lấy đà (bóng còn trong tay) rồi ném; bóng chạm đất mở ra, lơ lửng một chút
  const THROW_WINDUP_T = 10 / 60, OPEN_BALL_T = 8 / 60, THROW_ARC_HEIGHT = 138, BALL_SPIN_SPEED = 30;
  const BALL_SIZE = 27;   // đường kính quả bóng trên sân (bằng quả bóng pixel vẽ tay trước đây)
  const SPAWN_T = 16 / 60;   // Pokémon bung ra thành bóng trắng mờ rồi hiện màu thật (cả khi Mega / Nguyên thuỷ)
  const GIGANTAMAX_SCALE = 1.6;   // Pokémon đang Gigantamax vẽ to hơn chừng này (chỗ đứng, vùng trúng đòn vẫn như cũ)
  // thu về: tia đỏ gấp khúc bắn tới Pokémon trong 20% đầu, chạm vào thì duỗi thẳng (6%), Pokémon đỏ rực một lúc rồi từ 45% co lại và bị hút vào bóng
  const RECALL_BEAM_SHARE = 0.2, RECALL_STRAIGHTEN_SHARE = 0.06, RECALL_PULL_START = 0.45;
  // Bóng đặc biệt như trong phim: hệ số bắt khi đúng hoàn cảnh lấy theo bản gốc, sai hoàn cảnh thì chỉ như Poké Ball.
  // Trận ở đây diễn ra liên tục nên "lượt đầu" và "số lượt" của bản gốc được đổi thành số giây.
  // Bóng ném ngay trong trận hoang dã (nút Bóng mở màn chọn bóng, trận dừng chờ), nên thời gian là lúc đang đánh.
  const QUICK_BALL_SECONDS = 5;          // Quick Ball: mấy giây đầu sau màn giới thiệu
  const TIMER_BALL_FULL_SECONDS = 30;    // Timer Ball tăng dần tới ×4 sau ngần này giây
  const FAST_BALL_MIN_SPEED = 100;       // Fast Ball: loài có chỉ số Tốc gốc từ mức này
  // Heavy Ball: [cân nặng tối thiểu (kg, species-facts.js), hệ số], xét từ nặng nhất; nhẹ hơn 100 kg thì như Poké Ball
  const HEAVY_BALL_TIERS = [[300, 4], [200, 3], [100, 2]];
  // Ultra Beast như Ultra Sun / Ultra Moon: mọi bóng trừ Beast Ball (và Master Ball) chỉ còn 1/10 tác dụng
  const ULTRA_BEAST_OTHER_BALL = 0.1;
  // Ném bóng trượt (Pokémon thoát ra) thì như mất một lượt: phải đánh tiếp ngần này giây mới ném được quả khác
  const BALL_COOLDOWN_SECONDS = 4;
  const MAX_CATCH_CHANCE = 0.95;         // không gì chắc chắn, trừ Master Ball
  // Trạng thái như trong phim: chiêu có status { kind, chance } gây ra khi trúng (tỉ lệ của bản gốc), vùng độc/lửa trên sàn cũng có thể gây.
  // Trận diễn ra liên tục nên "mỗi lượt" của bản gốc đổi thành mỗi STATUS_TICK_SECONDS giây. Số liệu theo Guide của pixelmon-battle:
  // mỗi lần độc mất 1/10 máu, bỏng 1/16; lossCap: mất tổng chừng này phần máu vì trạng thái đó thì tự khỏi.
  const STATUS_TICK_SECONDS = 3;
  const TOXIC_TICK_STEP = 1 / 16;        // trúng độc nặng (Toxic): lần đầu 1/16 máu, rồi 2/16, 3/16...
  // Dính / hết trạng thái chỉ hiện chữ nổi trên sân và chấm trạng thái trên thẻ, không bật hộp thông báo
  const STATUS_LOOK = {
    poison: { label: PG.t('PSN'), color: '#a040c0', tickRatio: 1 / 10, lossCap: 0.5, icon: '☠', fx: 'poison', sfx: 'poison' },
    burn: { label: PG.t('BRN'), color: '#e0562a', tickRatio: 1 / 16, lossCap: 0.25, icon: '🔥', fx: 'fire', sfx: 'burn' },
    freeze: { label: PG.t('FRZ'), color: '#3aa8e0', fx: 'freeze' },
    paralysis: { label: PG.t('PAR'), color: '#e8c020', fx: 'electric' },
    sleep: { label: PG.t('SLP'), color: '#8a90b0' },
    // lú lẫn không phải trạng thái chính (không ghi vào mon.status): đi cùng độc / bỏng… được, mất khi về bóng
    confusion: { label: PG.t('CNF'), color: '#d070c0' },
  };
  // hệ Điện không bị tê liệt như bản gốc (từ Gen 6)
  const STATUS_IMMUNE_TYPES = { poison: ['poison', 'steel'], burn: ['fire'], freeze: ['ice'], paralysis: ['electric'], sleep: [], confusion: [] };
  // ánh tím (độc) / đỏ (bỏng) trên người Pokémon trong chốc lát sau mỗi lần mất máu
  const STATUS_TINT = { poison: 'sepia(1) hue-rotate(240deg) saturate(2.5)', burn: 'sepia(1) hue-rotate(-30deg) saturate(3)' };
  const STATUS_TINT_SECONDS = 0.4;
  const HAZARD_STATUS = { poison: 'poison', fire: 'burn' };   // vùng độc làm trúng độc, nền lửa làm bỏng
  const HAZARD_STATUS_CHANCE = 0.1;      // cơ hội mỗi lần vùng nguy hiểm gây sát thương
  const BURN_CONTACT_POWER = 0.5;        // bỏng: đòn cận chiến chỉ còn một nửa sức (bản gốc: đòn vật lý)
  const FREEZE_SECONDS = 1.7;            // băng tự tan sau chừng này (pixelmon-battle); trúng chiêu hệ Lửa thì tan ngay
  const FREEZE_IMMUNE_SECONDS = 3;       // vừa tan băng thì chưa bị đóng băng lại, để không bị khoá cứng liên tục
  // Tê liệt, ngủ, lú lẫn: số liệu theo Guide của pixelmon-battle (trận thời gian thực nên đổi lượt thành giây như các trạng thái khác)
  const PARALYSIS_SPEED = 0.55;          // tê liệt: chạy còn 55% tốc độ, kéo dài tới khi được chữa
  const PARALYSIS_FAIL_CHANCE = 0.22;    // tê liệt: chừng này phần lần ra chiêu bị cứng người, chiêu không ra
  const PARALYSIS_STOP_SECONDS = 0.67;   // cứng người thì đứng khựng chừng này
  const SLEEP_MIN_SECONDS = 2.5, SLEEP_MAX_SECONDS = 5;       // ngủ: không làm gì được, tự tỉnh sau khoảng này
  const SLEEP_SNORE_SECONDS = 1;         // đang ngủ thì cứ chừng này giây hiện chữ Z một lần
  const CONFUSE_MIN_SECONDS = 2.5, CONFUSE_MAX_SECONDS = 5;   // lú lẫn kéo dài khoảng này
  const CONFUSE_SELF_HIT_CHANCE = 1 / 3; // lú lẫn: chừng này phần đòn tấn công tự đánh vào mình
  const CONFUSE_SELF_HIT_POWER = 40;     // tự đánh mình: như đòn Vật lý 40 sức không hệ của bản gốc
  const randomSleepTime = (rng) => SLEEP_MIN_SECONDS + rng() * (SLEEP_MAX_SECONDS - SLEEP_MIN_SECONDS);
  const randomConfuseTime = (rng) => CONFUSE_MIN_SECONDS + rng() * (CONFUSE_MAX_SECONDS - CONFUSE_MIN_SECONDS);
  const CRIT_CHANCE = 1 / 20, CRIT_MULT = 1.5;   // chí mạng (pixelmon-battle): 1 trong 20 đòn, mạnh gấp rưỡi
  // Chống kéo dài trận (pixelmon-battle): mỗi con hồi máu 2 lần mỗi trận, tăng chỉ số 2 lần mỗi lần ra sân;
  // tự đổi Pokémon cách nhau 10 giây và con vừa ra phải ở sân ít nhất 4 giây
  const HEAL_USES_PER_BATTLE = 2;
  const BUFF_USES_PER_STINT = 2;
  const SWITCH_WAIT_SECONDS = 10, MIN_FIELD_SECONDS = 4;
  // Guard (pixelmon-battle): bấm là đỡ trong GUARD_WINDOW giây, đòn trúng lúc đó mất 65% sát thương; mỗi lần đỡ phải chờ GUARD_WAIT giây.
  // Đang tự đánh (không Hợp nhất) thì Pokémon tự đỡ chừng AUTO_GUARD_CHANCE số đòn trúng lúc Guard sẵn sàng.
  const GUARD_WINDOW = 0.5, GUARD_DAMAGE_CUT = 0.65, GUARD_WAIT = 3, AUTO_GUARD_CHANCE = 0.3;
  // Protect / Detect chặn hết đòn trong PROTECT_SECONDS (pixelmon-battle không ghi; gấp đôi Guard vì tốn lượt chiêu và chờ lâu hơn).
  // Dùng xong phải chờ PROTECT_WAIT giây, mỗi lần dùng tiếp trong cùng lượt ra sân chờ thêm PROTECT_WAIT_STEP (pixelmon-battle)
  const PROTECT_SECONDS = 1, PROTECT_WAIT = 7, PROTECT_WAIT_STEP = 3;
  // Bị làm khựng (Bite, Rock Slide, Fake Out...): đứng hình chừng này giây và mất chiêu đang gồng; gấp đôi cú choáng của đòn tiếp xúc
  const FLINCH_SECONDS = 0.8;
  // Thời tiết (pixelmon-battle): chiêu gọi thời tiết phủ cả sân WEATHER_SECONDS giây, gọi lại thì tính lại từ đầu.
  // Mưa / nắng: chiêu hệ Nước / Lửa mạnh gấp rưỡi, hệ ngược lại còn một nửa (như bản gốc). Bão cát / mưa đá: mỗi
  // WEATHER_TICK_SECONDS giây, Pokémon không thuộc hệ chịu được (chipImmune) mất 1/16 máu; bão cát còn cho hệ Đá Sp. Def ×1.5.
  const WEATHER_SECONDS = 18, WEATHER_TICK_SECONDS = 3, WEATHER_CHIP_RATIO = 1 / 16, SAND_ROCK_SPDEF = 1.5;
  const WEATHER_RULES = {
    rain: { label: PG.t('RAIN'), color: '#6cb4ff', power: { water: 1.5, fire: 0.5 } },
    sun: { label: PG.t('SUN'), color: '#ffb83a', power: { fire: 1.5, water: 0.5 } },
    sand: { label: PG.t('SANDSTORM'), color: '#e0b878', power: {}, chipImmune: ['rock', 'ground', 'steel'], icon: '≋' },
    hail: { label: PG.t('HAIL'), color: '#c8ecff', power: {}, chipImmune: ['ice'], icon: '❄' },
  };
  // Ngày đêm: chỉ trận hoang dã ngoài trời có giờ (opts.tod, PG.timeOfDay). Ban đêm chiêu hệ Bóng tối / Ma mạnh hơn, ban ngày
  // hệ Tiên / Siêu Linh. Bản gốc không có luật này; chỉ thêm một chút để giờ chơi có ý nghĩa mà không lật kèo.
  const TIME_TYPE_BOOST = 1.1;
  const TIME_TYPES = { night: ['dark', 'ghost'], day: ['fairy', 'psychic'] };
  // Chiêu hồi máu theo giờ như Gen 2 (Morning Sun lúc bình minh, Synthesis ban ngày, Moonlight chiều tối và đêm): đúng giờ thì hồi
  // nhiều hơn TIME_HEAL_BONUS lần. Theo thời tiết như từ Gen 3: nắng gắt hồi 2/3 thay vì 1/2 máu; mưa, bão cát, mưa đá chỉ 1/4.
  const TIME_HEALS = { morning_sun: ['dawn'], synthesis: ['day'], moonlight: ['dusk', 'night'] };
  const TIME_HEAL_BONUS = 1.5, SUN_HEAL_MULT = 4 / 3, DIM_WEATHER_HEAL_MULT = 0.5;
  // Trời tối thì quanh Pokémon và đạn đang bay còn sáng (bán kính, đơn vị sân); thẻ giờ / thời tiết giữa mép trên sân
  const FIGHTER_LIGHT_RADIUS = 150, PROJECTILE_LIGHT_RADIUS = 70;
  const TIME_COLORS = { dawn: '#ffb27a', day: '#ffe08a', dusk: '#ff9a6a', night: '#aab8ff' };
  const BADGE_FONT = 10, BADGE_MIN_FONT = 8;
  const BALL_RULES = {
    net_ball: (battle, mon) => (mon.types.includes('water') || mon.types.includes('bug') ? 3.5 : 1),
    nest_ball: (battle, mon) => Math.max(1, (41 - mon.level) / 10),
    dusk_ball: (battle) => (battle.opts.tod && battle.opts.tod.period === 'night' ? 3 : 1),
    quick_ball: (battle) => (battle.time <= INTRO_TIME + QUICK_BALL_SECONDS ? 5 : 1),
    timer_ball: (battle) => 1 + 3 * Math.min(1, Math.max(0, battle.time - INTRO_TIME) / TIMER_BALL_FULL_SECONDS),
    repeat_ball: (battle, mon) => (battle.opts.hasCaught && battle.opts.hasCaught(mon.species) ? 3.5 : 1),
    level_ball: (battle, mon) => {
      const levelRatio = battle.player.mon.level / mon.level;
      if (levelRatio >= 4) return 8;
      if (levelRatio >= 2) return 4;
      return levelRatio > 1 ? 2 : 1;
    },
    lure_ball: (battle) => (battle.opts.arena === 'ocean' ? 3 : 1),
    fast_ball: (battle, mon) => (mon.data.base.spd >= FAST_BALL_MIN_SPEED ? 4 : 1),
    heavy_ball: (battle, mon) => {
      const tier = HEAVY_BALL_TIERS.find(([minKg]) => (PG.SPECIES_WEIGHT_KG[mon.species] || 0) >= minKg);
      return tier ? tier[1] : 1;
    },
    // cùng loài với Pokémon đang ra sân của mình nhưng khác giới tính
    love_ball: (battle, mon) => {
      const own = battle.player.mon;
      return own.baseSpecies === mon.baseSpecies && own.gender && mon.gender && own.gender !== mon.gender ? 8 : 1;
    },
    moon_ball: (battle, mon) => ((mon.data.evolutions || []).some((evolution) => evolution.item === 'moon_stone') ? 4 : 1),
    dive_ball: (battle) => (battle.opts.arena === 'ocean' ? 3.5 : 1),
    dream_ball: (battle, mon) => (mon.status === 'sleep' ? 4 : 1),
    beast_ball: (battle, mon) => (PG.ULTRA_BEASTS.includes(mon.species) ? 5 : 0.1),
  };
  // Lá chắn của huấn luyện viên: chiêu đánh tới chỗ trainer đứng thì bị chặn lại (trainer không có máu, chỉ là hình ảnh).
  const TRAINER_SHIELD_RADIUS = 52;      // đủ bao trọn hình trainer cao 96 px
  const TRAINER_SHIELD_LIFT = 42;        // tâm lá chắn ở giữa thân, cao hơn chân trainer
  // Chế độ tự đánh (mặc định): Pokémon của người chơi tự di chuyển và né như AI, chỉ tung chiêu khi được ra lệnh.
  // Muốn điều khiển thẳng thì bật Hợp nhất (như Satoshi và Gekkouga).
  const PARTNER_AI_SKILL = 0.6;          // từ 0.5 trở lên AI mới biết lăn né
  const PARTNER_CLOSE_IN = 70;           // lệnh cận chiến / lao tới / đòn vùng: áp sát tới khoảng này để ra đòn
  // Chữ kiểu pixelmon-battle (font pixel Press Start 2P). Cỡ chữ tính theo đơn vị sân: pixelmon-battle vẽ trên khung 1280 px, sân dài 900
  const PIXEL_FONT = '"Press Start 2P", monospace';
  // Lời trainer hô tên chiêu cạnh vai, phía hướng ra sân (cỡ chữ theo pixel màn hình để điện thoại vẫn đọc được)
  const CALL_TIME = 1.2, CALL_FADE_IN = 0.1, CALL_FADE_OUT = 0.2, CALL_POP_TIME = 0.1, CALL_RISE_TIME = 0.17;
  const CALL_FONT = 14, CALL_MIN_FONT = 10;
  const CALL_LIFT = 70, CALL_GAP = 30;   // cao hơn chân trainer chừng này; cách thân trainer chừng này
  // Số sát thương: đòn trọn vẹn hoặc chí mạng chữ to vàng nhạt, phần nhỏ của đòn nhiều lần chữ nhỏ trắng
  const DAMAGE_TEXT_LIFE = 46 / 60, DAMAGE_TEXT_RISE = 42, DAMAGE_POP_TIME = 8 / 60;
  // Thanh máu trên đầu chỉ hiện chừng này giây sau mỗi lần máu đổi; đoạn đỏ (máu vừa mất) rút 12% mỗi khung 60 hình/giây
  const HP_BAR_SHOW_TIME = 2, HP_BAR_FADE_TIME = 20 / 60, HP_TRAIL_EASE = 0.12;
  // Camera áp sát khi hai Pokémon lại gần nhau (chỉ là cách vẽ trên máy này, không thuộc mô phỏng trận)
  const CAM_ZOOM = 1.35;                 // độ phóng to nhất, lúc hai bên đứng sát nhau
  const CAM_NEAR = 200, CAM_FAR = 420;   // khoảng cách trên sân: gần hơn NEAR là phóng hết cỡ, xa hơn FAR là nhìn toàn sân
  const CAM_EASE = 3;                    // tốc độ bám theo mỗi giây, để camera trôi mượt chứ không giật
  const CAM_LIFT = 30;                   // nhắm vào giữa thân Pokémon thay vì chân
  // "Camera êm" (tab Options): không rung màn hình, không phóng to, cho người dễ chóng mặt. Riêng máy này, nhớ cho lần sau.
  let calmCamera = false;
  try { calmCamera = localStorage.getItem('pg-calm-camera') === 'on'; } catch (e) { /* storage blocked: default off */ }
  PG.calmCamera = () => calmCamera;
  PG.setCalmCamera = (on) => { calmCamera = on; try { localStorage.setItem('pg-calm-camera', on ? 'on' : 'off'); } catch (e) { /* not remembered */ } };
  // Trận với trainer có giới hạn giờ (hoang dã thì không): số Pokémon của đội đông hơn + 1 phút,
  // 3 con 4 phút, 6 con 7 phút. Phần tư cuối là đấu sinh tử: mọi đòn mạnh dần, tới SUDDEN_DEATH_MAX lần lúc hết giờ.
  const SECONDS_PER_TEAM_SLOT = 60;
  const SUDDEN_DEATH_SHARE = 0.25;
  const SUDDEN_DEATH_MAX = 4;
  // Pokémon kiệt sức ngã gục (FAINT_FALL_T giây), nằm yên một lúc rồi huấn luyện viên mới thu về bằng tia đỏ
  const FAINT_FALL_T = 0.8, FAINT_LIE_T = 0.4;
  const FAINT_TILT = 1.4;                  // góc nằm nghiêng (rad, gần 80°)
  const AFTER_FAINT_T = FAINT_FALL_T + FAINT_LIE_T + RECALL_T;   // thu về xong mới tung Pokémon kế tiếp

  function stageMult(s) { return s >= 0 ? (2 + s) / 2 : 2 / (2 - s); }

  function isContact(mv) { return mv.kind === 'melee' || mv.kind === 'dash'; }

  // Đối thủ cách dist có nằm trong tầm chiêu không; chiêu tăng/giảm chỉ số, hồi máu thì dùng ở đâu cũng được.
  function isMoveInRange(mv, dist) {
    if (mv.kind === 'melee') return dist < (mv.range || 80) + RADIUS * 2 + CONFIG.MELEE_LUNGE;
    if (mv.kind === 'area') return dist < mv.radius + RADIUS;
    if (mv.kind === 'dash') return dist < 320;
    if (mv.kind === 'projectile' || mv.kind === 'strike') return dist < 520;
    return true;
  }

  // Contact-focused Pokemon (most damaging moves are melee/dash) get a speed bonus to close the gap.
  function isBrawler(mon) {
    const dmg = mon.moves.map(id => MOVES[id]).filter(m => m.power > 0);
    return dmg.length > 0 && dmg.filter(isContact).length * 2 > dmg.length;
  }

  // mv is optional: contact moves are cheaper than the base cooldown, recharge moves dearer.
  function moveCooldown(mon, mv) {
    const missing = (mon.maxHp - Math.max(0, mon.hp)) / mon.maxHp;
    const base = CONFIG.MOVE_COOLDOWN_BASE * (1 + CONFIG.TIREDNESS_FACTOR * missing);
    if (!mv) return base;
    return base * (mv.recharge || 1) * (isContact(mv) ? CONFIG.CONTACT_COOLDOWN_MULT : 1);
  }

  // Which of two clashing attacks wins: 'a', 'b', or null (they cancel out).
  // Type matchup decides first (Water beats Fire); otherwise a clearly stronger attack (1.5x) wins.
  // Chiêu chỉ gây trạng thái (Thunder Wave, Spore) có ăn vào con này không: miễn nhiễm theo hệ như chiêu đánh (Thunder Wave với hệ Đất),
  // bột phấn không ăn hệ Cỏ, hệ miễn trạng thái đó, hay đã dính sẵn (mỗi lúc một trạng thái chính; lú lẫn tính riêng)
  function statusWouldLand(mv, target) {
    const types = target.mon.types, kind = mv.status.kind;
    if (PG.effectiveness(mv.type, types) === 0 || (mv.powder && types.includes('grass'))) return false;
    if (STATUS_IMMUNE_TYPES[kind].some(type => types.includes(type))) return false;
    return kind === 'confusion' ? !(target.confusedT > 0) : !target.mon.status;
  }

  function clashWinner(ma, scaleA, mb, scaleB) {
    const ea = PG.effectiveness(ma.type, [mb.type]), eb = PG.effectiveness(mb.type, [ma.type]);
    if (ea > eb) return 'a';
    if (eb > ea) return 'b';
    const pa = ma.power * scaleA, pb = mb.power * scaleB;
    if (pa >= pb * 1.5) return 'a';
    if (pb >= pa * 1.5) return 'b';
    return null;
  }

  // Chiêu gọi thời tiết có lợi cho e không: tăng sức chiêu của chính nó, hay nó chịu được bão cát / mưa đá mà đối thủ p thì không
  function weatherHelps(kind, e, p) {
    const rule = WEATHER_RULES[kind];
    if (rule.chipImmune) return rule.chipImmune.some(type => e.mon.types.includes(type)) && !rule.chipImmune.some(type => p.mon.types.includes(type));
    return e.mon.moves.some(id => (rule.power[MOVES[id].type] || 1) > 1);
  }

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Vật cản rắn (đá tảng, thùng gỗ) chặn đường đi, đạn, đòn cận chiến và đòn vùng; nhận đủ sát thương thì vỡ.
  // hpPerRadius: máu = bán kính × hệ số (đá 26-42 px có khoảng 100-170 máu, thùng gỗ ~15 px khoảng 75 máu);
  // minPower: chiêu yếu hơn chỉ làm bụi bay, không sứt mẻ; weakTo: hệ phá nhanh gấp WEAKNESS_MULT lần, kể cả chiêu yếu.
  const OBSTACLE_RULES = {
    rock: { hpPerRadius: 4, minPower: 60, weakTo: ['fighting', 'ground'] },
    crate: { hpPerRadius: 5, minPower: 0, weakTo: ['fire', 'fighting'] },
  };
  const isSolid = (o) => !!OBSTACLE_RULES[o.kind];
  const WEAKNESS_MULT = 2;
  const HEAVY_POWER = 60;                  // chiêu từ mức này trở lên đủ mạnh để đập vỡ mặt băng
  const SOLID_BLOCK_SHRINK = 0.85;         // đòn sượt qua mép đá vẫn lọt qua
  const OBSTACLE_SHAKE_TIME = 0.25;        // đá rung lên khi trúng đòn
  const OBSTACLE_CRACK_LINES = 5;          // số vết nứt khi đá sắp vỡ
  // Vật lý môi trường: nước gặp Băng thì đóng băng, băng gặp Lửa thì tan, gặp đòn mạnh hệ Giác đấu/Đất/Đá/Thép thì vỡ;
  // cỏ gặp Lửa thì cháy; nước gặp Điện thì nhiễm điện; chiêu Nước/Băng dập tắt lửa.
  const FREEZE_TIME = 0.5, MELT_TIME = 0.6;        // thời gian băng lan ra / tan hết (giây)
  const ICE_GRIP = 0.15;                           // độ bám trên băng (1 = bình thường): tăng tốc / phanh chậm, trượt đi
  const ICE_DAMPING = 0.985;                       // giảm tốc mỗi khung trên băng (ngoài băng là 0.9)
  const ICE_BREAKER_TYPES = ['fighting', 'ground', 'rock', 'steel'];
  const WATER_SHOCK = { kind: 'electric', dur: 2.5, pct: 0.03 };   // nước nhiễm điện: 3% máu mỗi 0,5 giây
  const GRASS_FIRE = { kind: 'fire', dur: 4, pct: 0.02 };          // cỏ cháy thành vùng lửa

  // Bờ hồ không tròn đều: bán kính dao động theo vài sóng sin có pha ngẫu nhiên (méo nhẹ, chỗ lồi chỗ lõm như vũng nước thật).
  const POOL_SQUASH = 0.75;                 // hồ nhìn nghiêng nên dẹt theo chiều dọc
  const POOL_OUTLINE_POINTS = 48;
  function makePoolWobble(rng) {
    return [[2, 0.08, 0.16], [3, 0.05, 0.12], [5, 0.03, 0.06]].map(([k, minAmp, maxAmp]) =>
      ({ k, amp: minAmp + rng() * (maxAmp - minAmp), phase: rng() * Math.PI * 2 }));
  }
  function poolRadiusAt(o, angle) {
    let k = 1;
    for (const w of o.wobble || []) k += w.amp * Math.sin(w.k * angle + w.phase);
    return o.r * k;
  }
  const poolSquash = (o) => (o.ry || o.r * POOL_SQUASH) / o.r;
  function insidePool(o, x, y) {
    const dx = x - o.x, dy = (y - o.y) / poolSquash(o);
    return Math.hypot(dx, dy) < poolRadiusAt(o, Math.atan2(dy, dx));
  }
  // Vẽ đường bờ hồ (grow: nới rộng ra bao nhiêu px, để vẽ bờ cát quanh mặt nước).
  function tracePool(ctx, o, grow = 0) {
    const squash = poolSquash(o);
    ctx.beginPath();
    for (let i = 0; i < POOL_OUTLINE_POINTS; i++) {
      const a = (i / POOL_OUTLINE_POINTS) * Math.PI * 2, rr = poolRadiusAt(o, a) + grow;
      ctx.lineTo(o.x + Math.cos(a) * rr, o.y + Math.sin(a) * (rr * squash + grow * (1 - squash)));
    }
    ctx.closePath();
  }

  // Vật thể vẽ sẵn của sàn pixelmon-battle (src/data/arenas/pixelmon-battle-arena-props.js) thành vật cản thật. Sàn có đá / thùng gỗ
  // riêng thì bỏ đá ngẫu nhiên của chặng đấu; vật cản ngẫu nhiên đè lên vật thể của sàn cũng bị bỏ.
  function withArenaProps(arenaKey, obstacles) {
    const props = (PG.PIXELMON_BATTLE_ARENA_PROPS[arenaKey] || []).map((p) => {
      const hp = isSolid(p) ? p.r * OBSTACLE_RULES[p.kind].hpPerRadius : 0;
      return Object.assign({}, p, { seed: Math.random() * 10, hp, maxHp: hp, hitT: 0, wobble: null });
    });
    if (!props.length) return obstacles;
    const arenaHasSolids = props.some(isSolid);
    const kept = obstacles.filter((o) => !(arenaHasSolids && isSolid(o)) && !props.some((p) => Math.hypot(p.x - o.x, p.y - o.y) < p.r + o.r));
    return [...kept, ...props];
  }

  // Ảnh vật thể sàn pixelmon-battle, tải một lần; vẽ chân vật thể tại (o.x, o.y), giữ nét pixel khi phóng to.
  const propImages = {};
  function drawPropSprite(ctx, sprite, o) {
    if (!propImages[sprite.src]) { propImages[sprite.src] = new Image(); propImages[sprite.src].src = sprite.src; }
    const img = propImages[sprite.src];
    if (!img.complete || !img.naturalWidth) return;   // chưa tải xong thì khung sau mới vẽ
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, o.x - sprite.ox, o.y - sprite.oy, sprite.w, sprite.h);
    ctx.imageSmoothingEnabled = smoothing;
  }

  // Place terrain features for a tournament stage, keeping both start spots and the middle lane clear.
  function makeObstacles(rng, kinds, count, existing = []) {
    const out = [];
    const clear = [[180, ARENA_H / 2], [ARENA_W - 180, ARENA_H / 2]];
    const counts = { rock: 6, pool: 4, grass: 5 };
    for (const kind of kinds) {
      let tries = 0, placed = 0;
      const n = count || (kinds.length > 1 ? Math.ceil(counts[kind] / 2) + 1 : counts[kind]);
      while (placed < n && tries++ < 200) {
        const r = kind === 'rock' ? 26 + rng() * 16 : 55 + rng() * 30;
        const x = 90 + rng() * (ARENA_W - 180), y = 80 + rng() * (ARENA_H - 150);
        if (clear.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < r + 90)) continue;
        if ([...existing, ...out].some(o => Math.hypot(o.x - x, o.y - y) < o.r + r + (kind === 'rock' || o.kind === 'rock' ? 50 : 10))) continue;
        const hp = isSolid({ kind }) ? r * OBSTACLE_RULES[kind].hpPerRadius : 0;
        out.push({ kind, x, y, r, seed: Math.random() * 10, hp, maxHp: hp, hitT: 0, wobble: kind === 'pool' ? makePoolWobble(rng) : null });
        placed++;
      }
    }
    return out;
  }

  // Projectile power by distance travelled.
  function falloff(dist) {
    if (dist <= CONFIG.FALLOFF_NEAR) return 1;
    const k = Math.min(1, (dist - CONFIG.FALLOFF_NEAR) / (CONFIG.FALLOFF_FAR - CONFIG.FALLOFF_NEAR));
    return 1 - k * (1 - CONFIG.FALLOFF_MIN);
  }

  class Fighter {
    constructor(mon, side, x, y, rng) {
      this.mon = mon;
      this.side = side; // 'player' | 'enemy'
      this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.grip = 1;        // độ bám mặt đất (< 1 khi đứng trên băng)
      this.facing = side === 'player' ? 0 : Math.PI;
      this.cd = 0; this.cdMax = 1;
      this.stages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
      this.dash = null;     // { vx, vy, t, move, hit, reach, lunge }
      this.flash = 0;       // hit flash
      this.stagger = 0;     // can't move or attack while > 0 (after taking a contact hit)
      this.hop = 0;         // little jump (Splash)
      this.faintT = 0;
      this.brawler = isBrawler(mon);
      // purely visual animation state
      this.spawnT = SPAWN_T;              // white flash-in when sent into battle
      this.openBallT = 0;                 // the opened Poké Ball still hovering where it landed
      this.castT = 0; this.castAng = 0;   // lunge toward the target when using a move
      this.hitT = 0; this.hitAng = 0;     // recoil when hit
      this.flipK = side === 'player' ? -1 : 1; // eased facing: -1 faces right, 1 faces left
      this.phase = Math.random() * 10;    // idle breathing offset
      // arena-fighter state
      this.roll = null; this.rollCd = 0;          // dodge roll { t, vx, vy }
      this.charge = null;                         // holding a move to charge it { i, t }
      this.command = null;                        // chế độ tự đánh: chiêu đang chờ đủ tầm và hết mệt { i, charge }
      this.combo = 0; this.comboT = 0;            // consecutive hits landed
      this.meter = mon._meter || 0;               // special meter (0-100), kept when switching out
      this.statusT = STATUS_TICK_SECONDS;         // tới lần mất máu kế tiếp vì độc/bỏng
      this.frozenT = mon.status === 'freeze' ? FREEZE_SECONDS : 0;   // còn bao lâu nữa thì tan băng
      this.freezeImmuneT = 0;
      this.sleepT = mon.status === 'sleep' ? randomSleepTime(rng) : 0;     // còn bao lâu nữa thì tỉnh
      this.confusedT = 0;   // còn lú lẫn bao lâu (mất khi về bóng: Fighter mới mỗi lần ra sân)
      // trúng độc nặng: lần mất máu kế tiếp là toxicStep × TOXIC_TICK_STEP; 0 là độc thường.
      // Về bóng thì thành độc thường (Fighter mới), như Toxic ở Gen 1.
      this.toxicStep = 0;
      this.buffUses = 0;    // số lần dùng chiêu tăng chỉ số trong lần ra sân này
      this.guardT = 0; this.guardCd = 0;   // còn đỡ (Guard) bao lâu; còn bao lâu mới đỡ lại được
      this.protectT = 0;                   // còn được Protect che bao lâu
      this.protectUses = 0; this.protectReadyAt = 0;   // số lần Protect trong lượt ra sân này; battle.time dùng lại được
      this.enteredAt = 0;   // battle.time lúc ra sân (bringIn ghi lại), để tính thời gian tối thiểu ở sân
      this.itemTickT = HELD_ITEM_TICK_SECONDS;      // tới lần Leftovers / Black Sludge / Flame Orb... kế tiếp
      this.choiceMove = null;                       // Choice Band/Specs/Scarf: chiêu đầu tiên dùng trong lượt ra sân này, chỉ được dùng chiêu đó
      this.repeatMove = null; this.repeatCount = 0; // Metronome: chiêu vừa dùng và số lần dùng liền
      this.critBoost = 1;      // Lansat Berry: hệ số tỉ lệ chí mạng tới lúc về bóng
      this.sureHit = false;    // Micle Berry: đòn kế tiếp không bị né
      this.dynamaxT = 0;       // còn Gigantamax bao lâu (max-move-rules.js)
    }
    get speed() {
      return (150 + this.mon.spd * 1.1) * stageMult(this.stages.spd) * (this.brawler ? CONFIG.BRAWLER_SPEED : 1) * (this.terrain || 1)
        * (this.charge ? 0.6 : 1) * (this.mon.status === 'paralysis' ? PARALYSIS_SPEED : 1) * this.heldStat('spd');
    }
    get atk() { return this.mon.atk * stageMult(this.stages.atk) * this.heldStat('atk'); }
    get def() { return this.mon.def * stageMult(this.stages.def) * this.heldStat('def'); }
    get spAtk() { return this.mon.spAtk * stageMult(this.stages.spAtk) * this.heldStat('spAtk'); }
    get spDef() { return this.mon.spDef * stageMult(this.stages.spDef) * this.heldStat('spDef'); }
    // Pokémon cầm món: loài gốc (món riêng của loài) và còn tiến hoá được không (Eviolite), cho held-item-rules.js
    get holder() { return { species: this.mon.baseSpecies, canEvolve: Boolean(this.mon.data.evolves) }; }
    // món cầm nhân chỉ số (Choice Band, Assault Vest, Eviolite, Light Ball, Power Weight...)
    heldStat(stat) { return findStatMultiplier(this.mon.heldItem, stat, this.holder); }
  }

  class Battle {
    // opts: { kind: 'wild'|'gym', party: Pokemon[], enemies: Pokemon[], gym, aiSkill, onEnd(result) , ui }
    constructor(opts) {
      this.opts = opts;
      // Cùng seed + cùng chuỗi lệnh thì trận diễn ra y hệt: cần cho PvP (hai máy cùng mô phỏng một trận)
      this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 32);
      this.rng = seededRand(this.seed);
      // thời gian khung hình chưa mô phỏng; bắt đầu từ nửa bước để khung 60 Hz lệch vài phần nghìn giây vẫn đúng một bước
      this.stepDebt = STEP_SECONDS / 2;
      // Đấu với bạn (PvP): bên 'enemy' cũng do người điều khiển, lệnh hai bên đến qua opts.lockstep (pvp-session.js).
      // Hai máy mô phỏng cùng một trận; localSide là bên của người đang cầm máy này (giao diện, màu vòng, kết quả).
      // Trận xếp hạng với bot cũng theo luật PvP nhưng không có enemyControls: bên kia do AI đánh.
      this.pvp = !!opts.pvp;
      this.localSide = opts.localSide || 'player';
      // Trạng thái riêng của người điều khiển mỗi bên: nguồn lệnh, Hợp nhất (điều khiển thẳng Pokémon),
      // đã tiến hoá Mega chưa (mỗi trận một lần như game gốc), AI di chuyển cho Pokémon khi tự đánh
      const createSide = (controls) => ({ controls, bond: false, megaUsed: false, ai: { think: 0, moveDelay: 0.6, strafe: 1, strafeT: 0 } });
      this.sides = { player: createSide(opts.controls || localControls), enemy: createSide(opts.enemyControls || null) };
      // mỗi trainer chỉ một Pokémon Mega mỗi trận: con đã hoá Mega từ ngoài trận dùng mất lượt đó
      this.sides.player.megaUsed = opts.party.some(m => m.megaFrom);
      this.kind = opts.kind;
      this.party = opts.party;
      this.enemies = opts.enemies;
      // tải trước ảnh Gen 5 của cả hai đội và dạng Mega / Nguyên thuỷ con nào hoá được, để lúc ra sân hay tiến hoá hiện đúng hình ngay
      for (const m of [...this.party, ...this.enemies]) PG.loadBattleMon(m.species, m);
      for (const m of this.pvp ? [...this.party, ...this.enemies] : this.party) {
        for (const form of [m.megaForm(), m.primalForm(), m.gmaxForm()]) if (form) PG.loadBattleMon(form, m);
      }
      // con của người chơi có thể tiến hoá giữa trận khi lên cấp (evolveOnField): tải sẵn hình dạng tiến hoá
      if (!this.pvp) {
        for (const m of this.party) {
          for (const rule of m.data.evolutions) PG.loadBattleMon(rule.into, m);
        }
      }
      this.enemyIndex = 0;
      this.aiSkill = opts.aiSkill || 0.45;
      this.projectiles = [];
      this.strikes = [];
      this.hazards = [];        // lingering poison pools / burning ground
      this.weather = null;      // thời tiết đang có { kind, t: còn bao giây, tickT: tới lần mất máu kế tiếp } (setWeather)
      // trận hoang dã mang theo thời tiết ngoài trời (opts.weather): kéo dài cả trận, tới khi một chiêu gọi thời tiết khác thay nó
      if (opts.weather) this.weather = { kind: opts.weather, t: Infinity, tickT: WEATHER_TICK_SECONDS };
      this.texts = [];
      this.pp = new Map();      // mon uid -> { moveId: uses left }
      this.healUses = new Map(); // mon uid -> số lần đã dùng chiêu hồi máu trong trận (moveLocked)
      this.lastSwitchAt = { player: -Infinity, enemy: -Infinity };   // battle.time lần tự đổi Pokémon gần nhất mỗi bên
      // _statusLoss: máu đã mất vì độc / bỏng đang dính, tính cả khi đổi ra đổi vào (xem lossCap)
      for (const m of [...opts.party, ...opts.enemies]) { m._meter = 0; m._statusLoss = 0; }
      this.cinematic = null;    // ultimate cut-in { t, max, name, by, color }
      this.introT = INTRO_TIME; // nobody can act until it ends
      this.participants = new Set();
      this.state = 'fight'; // fight | choose | over
      this.ballCd = 0;          // giây còn phải chờ để ném bóng lần nữa sau lần Pokémon hoang dã thoát ra
      this.time = 0;
      this.timeLimit = this.kind === 'wild' ? 0 : (Math.max(this.party.length, this.enemies.length) + 1) * SECONDS_PER_TEAM_SLOT;   // giây, 0 = không giới hạn
      this.ai = { think: 0, moveDelay: 0.6, strafe: 1, strafeT: 0 };   // AI của đối thủ máy
      this.calls = {};          // lời trainer hô theo phía: { text, t }
      this.hpBars = new WeakMap();   // thanh máu trên đầu theo Pokémon: { hp, shown, until, at } (chỉ để vẽ)
      this.cam = { z: 1, x: ARENA_W / 2, y: ARENA_H / 2 };   // độ phóng và điểm nhìn của camera, xem updateCamera
      this.result = null;

      const lead = this.party.find(m => !m.fainted);
      this.player = new Fighter(lead, 'player', 180, ARENA_H / 2, this.rng);
      this.participants.add(lead);
      this.enemy = new Fighter(this.enemies[0], 'enemy', ARENA_W - 180, ARENA_H / 2, this.rng);
      this.boostEnemy(this.enemy);
      this.player.cd = 0.5; this.player.cdMax = 0.5;
      // đối thủ máy chờ lâu hơn một chút trước đòn đầu; đấu với bạn thì hai bên như nhau
      this.enemy.cd = this.enemy.cdMax = this.pvp ? this.player.cd : 1.0;
      this.stage = opts.stage || null; // tournament stage: { name, theme, terrain: ['rock'|'pool'|'grass'] }
      this.obstacles = this.stage ? makeObstacles(this.rng, this.stage.terrain || []) : [];
      // gym and tournament battles are played in a stadium: a couple of boulders
      this.stadium = this.kind === 'gym';
      this.fx = new PG.BattleFx(this.stage ? this.stage.theme : this.kind === 'gym' ? 'gym:' + opts.gym.type : (opts.arena || 'grass'),
        { stadium: this.stadium, rng: this.rng });
      this.atmosphere = new PG.BattleAtmosphere(opts.tod);   // thời tiết và ánh sáng theo giờ trên sân (chỉ để vẽ)
      this.obstacles = withArenaProps(this.fx.arenaKey, this.obstacles);
      this.debris = [];   // vật cản đã vỡ còn để lại đá vụn trên sàn
      if (this.stadium && !this.fx.arena.water && !this.obstacles.some(isSolid)) this.obstacles.push(...makeObstacles(this.rng, ['rock'], 2, this.obstacles));
      // Trainers stand at the ends of the field (a wild Pokémon has none) and send their Pokémon out in Poké Balls.
      const trainerAt = (key, side) => key && { key, side, x: side === 'player' ? 44 : ARENA_W - 44, y: ARENA_H / 2 + RADIUS * 0.8, throwAt: -9 };
      this.trainers = { player: trainerAt(opts.trainer, 'player'), enemy: this.kind === 'gym' ? trainerAt(opts.enemyTrainer || PG.trainerFor(opts.gym.leader, opts.trainer), 'enemy') : null };
      this.recalls = [];   // Pokémon going back into their ball: { species, x, y, flipK, tr, t }
      this.sendOut(this.player);
      this.sendOut(this.enemy);
      this.legendary = this.kind === 'wild' && !!this.enemy.mon.data.legendary;
    }

    gainMeter(f, amount) {
      if (!f || f.mon.fainted) return;
      const was = f.meter;
      f.meter = Math.min(100, f.meter + amount);
      f.mon._meter = f.meter;
      if (was < 100 && f.meter >= 100) {
        this.floatText(f.x, f.y - 92, PG.t('ULTIMATE READY!'), '#ffcb05', 'big');
        PG.Audio.sfx('levelUp');
      }
    }


    // Dodge roll in a direction (or away from the opponent when standing still).
    startRoll(f, dx, dy) {
      if (f.roll || f.rollCd > 0 || f.dash || f.stagger > 0 || f.mon.fainted) return false;
      // a roll costs stamina (DODGE_TIREDNESS of the tiredness bar), so it needs that much left: too tired, no dodge
      const full = moveCooldown(f.mon), cost = full * CONFIG.DODGE_TIREDNESS;
      if (f.cd + cost > full + 1e-6) {
        if (f === this.player && !(f.tiredMsgT > this.time)) { this.floatText(f.x, f.y - 60, PG.t('Too tired to dodge!'), '#ff9a9a'); f.tiredMsgT = this.time + 0.8; }
        return false;
      }
      if (!dx && !dy) {
        // no direction held: sidestep (perpendicular to the opponent), toward the roomier side of the arena
        const o = f === this.player ? this.enemy : this.player, a = Math.atan2(o.y - f.y, o.x - f.x);
        const side = f.y + Math.cos(a) * 60 > ARENA_H / 2 ? -1 : 1;
        dx = -Math.sin(a) * side; dy = Math.cos(a) * side;
      }
      const l = Math.hypot(dx, dy) || 1;
      f.roll = { t: ROLL_TIME, vx: (dx / l) * ROLL_SPEED, vy: (dy / l) * ROLL_SPEED };
      f.rollCd = ROLL_CD; f.charge = null;
      // rolling is tiring: it eats into the move cooldown bar, so dodges can't be spammed for free
      f.cdMax = f.cd > 0 ? Math.max(f.cdMax, f.cd + cost) : full;
      f.cd = Math.max(0, f.cd) + cost;
      this.fx.dust(f.x, f.y + 22, 6, 1.2);
      PG.Audio.sfx('throwBall');
      return true;
    }

    // Guard: đỡ đòn trong GUARD_WINDOW giây (xem hit). Đang ngủ, đóng băng hay bị khựng thì không đỡ được.
    startGuard(f) {
      if (f.guardCd > 0 || f.roll || f.dash || f.stagger > 0 || f.mon.fainted || f.summon) return false;
      f.guardT = GUARD_WINDOW; f.guardCd = GUARD_WAIT;
      this.fx.guardShield(f, GUARD_WINDOW);
      PG.Audio.sfx('shield');
      return true;
    }

    // Tự đánh (không Hợp nhất): Pokémon tự đỡ một phần đòn khi Guard sẵn sàng
    autoGuard(f) {
      if (this.sides[f.side].bond || f.guardCd > 0 || this.rng() >= AUTO_GUARD_CHANCE) return false;
      return this.startGuard(f);
    }

    // Ultimate: a huge type-based strike with a cinematic cut-in. Needs a full meter.
    useUltimate(f) {
      const target = f === this.player ? this.enemy : this.player;
      if (f.meter < 100 || f.roll || f.dash || f.stagger > 0 || f.mon.fainted || target.mon.fainted) return false;
      const type = f.mon.types[0], [name, look] = ULTS[type] || ULTS.normal;
      // chiêu tối thượng không có chiêu gốc để lấy loại, nên dùng chỉ số tấn công cao hơn của con này
      const mv = { id: look, name, type, power: 150, kind: 'strike', radius: 155, delay: 0.6, ult: true, special: f.mon.spAtk > f.mon.atk,
        hazard: type === 'fire' || type === 'poison' ? { kind: type, dur: 3, r: 110, pct: 0.02 } : undefined };
      f.meter = 0; f.mon._meter = 0; f.charge = null;
      f.cd = f.cdMax = 1.2;
      f.castT = 0.22; f.castAng = Math.atan2(target.y - f.y, target.x - f.x);   // ảnh Gen 5 không có động tác bắn: lao tới như dùng chiêu
      const s = { owner: f, move: mv, x: target.x, y: target.y, r: mv.radius, t: mv.delay, max: mv.delay };
      this.fx.strikeSpawned(s);
      this.strikes.push(s);
      this.cinematic = { t: 1.3, max: 1.3, name, by: f, type, color: PG.TYPES[type].color };
      this.fx.screenFlash(PG.TYPES[type].color, 0.45);
      this.fx.shake(10);
      PG.Audio.sfx('badge');
      this.trainerCall(f, name);
      return true;
    }

    // Người chơi bấm nút chiêu. Hợp nhất: tung ngay như điều khiển tay. Tự đánh: Pokémon nhớ lệnh
    // (lệnh mới thay lệnh cũ) và tung chiêu khi đủ tầm, hết mệt (followCommand).
    orderMove(f, i, charge) {
      if (this.sides[f.side].bond) { this.useMove(f, i, charge); return; }
      f.command = { i, charge };
    }

    followCommand(f) {
      const command = f.command, target = this.opponentOf(f);
      if (!command || f.cd > 0 || f.charge || f.dash || f.roll || f.stagger > 0 || target.mon.fainted) return;
      if (!isMoveInRange(MOVES[f.mon.moves[command.i]], Math.hypot(target.x - f.x, target.y - f.y))) return;
      f.command = null;
      this.useMove(f, command.i, command.charge);
    }

    // Hợp nhất như Satoshi và Gekkouga: người chơi điều khiển thẳng Pokémon. Tắt thì Pokémon lại tự đánh, chờ lệnh.
    toggleBond(p) {
      const side = this.sides[p.side];
      side.bond = !side.bond;
      p.command = null;
      this.floatText(p.x, p.y - 70, side.bond ? PG.t('BOND!') : PG.t('AUTO'), side.bond ? '#5ec8ff' : '#e0e0e0', 'big');
      if (side.bond) { this.fx.screenFlash('#5ec8ff', 0.3); PG.Audio.sfx('levelUp'); }
    }

    // Chiêu thứ i của f với tới đối thủ ngay lúc này không: nút chiêu sáng viền khi vừa hết mệt vừa trong tầm
    moveInRange(f, i) {
      const target = this.opponentOf(f);
      const id = f.mon.moves[i];
      return !this.moveLocked(f, id) && isMoveInRange(MOVES[id], Math.hypot(target.x - f.x, target.y - f.y));
    }

    // Nút Mega bấm được: đang đánh, chưa dùng trong trận này, Pokémon trên sân hoá Mega được (cầm đúng đá hay thân thiết tối đa)
    // hay Gigantamax được (G-Max Factor), và chưa ở dạng Mega / Nguyên thuỷ / Gigantamax. Mỗi trainer một lần mỗi trận cho cả hai, như bản gốc.
    canMega(f = this.me) {
      const mon = f.mon;
      return this.state === 'fight' && this.introT <= 0 && !this.sides[f.side].megaUsed && !mon.fainted && !mon.megaFrom && !!mon.battleGimmickForm();
    }

    // Tiến hoá Mega như trong phim: Pokémon loé sáng rồi bung ra trong hình mới, giữ nguyên chỉ số tăng/giảm đang có.
    // Gigantamax: hoá khổng lồ trong DYNAMAX_SECONDS giây, máu gấp đôi, chiêu thành Chiêu Max (useMove)
    megaEvolve(p) {
      if (!this.canMega(p) || !p.mon.megaEvolve(p.mon.battleGimmickForm())) return;
      this.sides[p.side].megaUsed = true;
      p.spawnT = SPAWN_T;
      const gmax = Boolean(p.mon.data.gmax);
      if (gmax) p.dynamaxT = DYNAMAX_SECONDS;
      this.floatText(p.x, p.y - 70, gmax ? PG.t('GIGANTAMAX!') : PG.t('MEGA EVOLUTION!'), gmax ? '#ff3d6e' : '#ff7ae0', 'big');
      this.fx.screenFlash(gmax ? '#ffb3c6' : '#ffd6fb', 0.45);
      this.fx.statusFx(p.x, p.y, 'shiny');
      if (gmax) this.fx.shake(8);
      PG.Audio.sfx('levelUp');
    }

    // Hết giờ Gigantamax (timeUp: loé sáng và báo), về bóng hay gục: thu nhỏ về dạng thường, máu giữ tỉ lệ (pokemon.js revertMega)
    endDynamax(f, timeUp = false) {
      f.dynamaxT = 0;
      if (!f.mon.data.gmax) return;
      f.mon.revertMega();
      if (!timeUp) return;
      f.spawnT = SPAWN_T;
      this.floatText(f.x, f.y - 70, PG.t('Back to normal size'), '#ffb3c6');
    }

    // Tournament opponents can start with stat stages already raised.
    boostEnemy(f) {
      for (const [k, v] of Object.entries(this.opts.enemyStages || {})) f.stages[k] = v;
    }

    log(msg) { this.opts.ui.toast(msg); }

    // style: undefined (labels), 'dmg' (damage numbers) or 'big' (heavy / super-effective hits)
    // Gây trạng thái nếu Pokémon chưa có trạng thái chính nào và không miễn nhiễm (mỗi lúc chỉ một: độc, bỏng, băng, tê liệt, ngủ)
    // (hệ Độc/Thép không trúng độc, hệ Lửa không bỏng, hệ Băng không đóng băng, hệ Điện không tê liệt, như bản gốc).
    // Lú lẫn tính riêng: có thể đi cùng trạng thái chính.
    inflictStatus(f, kind, isToxic = false) {
      const mon = f.mon;
      if (mon.fainted || f.summon) return;
      if (STATUS_IMMUNE_TYPES[kind].some(type => mon.types.includes(type))) return;
      if (kind === 'confusion') {
        if (f.confusedT > 0) return;
        f.confusedT = randomConfuseTime(this.rng);
      } else {
        if (mon.status) return;
        if (kind === 'freeze' && f.freezeImmuneT > 0) return;
        mon.status = kind;
        mon._statusLoss = 0;
        f.toxicStep = isToxic ? 1 : 0;
        f.statusT = STATUS_TICK_SECONDS;
        if (kind === 'freeze') { f.frozenT = FREEZE_SECONDS; f.dash = null; f.charge = null; }
        if (kind === 'sleep') { f.sleepT = randomSleepTime(this.rng); f.statusT = SLEEP_SNORE_SECONDS; f.dash = null; f.charge = null; }
      }
      const look = STATUS_LOOK[kind];
      if (look.fx) this.fx.statusFx(f.x, f.y + 10, look.fx);
      this.floatText(f.x, f.y - 60, look.label, look.color, 'big');
    }

    wakeUp(f) {
      f.mon.status = null;
      f.sleepT = 0; f.stagger = 0;
    }

    thaw(f) {
      f.mon.status = null;
      f.frozenT = 0; f.stagger = 0;
      f.freezeImmuneT = FREEZE_IMMUNE_SECONDS;
      this.fx.statusFx(f.x, f.y + 10, 'freeze');
    }

    // Mỗi khung: trúng độc/bỏng mất máu theo nhịp; đóng băng thì đứng im (dùng stagger: không đi, không đánh) tới khi tan
    // Ngủ cũng đứng im như đóng băng. Tê liệt không mất máu (chỉ chậm lại và hay cứng người: speed, useMove). Lú lẫn đếm ngược riêng.
    updateStatus(f, dt) {
      f.freezeImmuneT = Math.max(0, f.freezeImmuneT - dt);
      if (f.mon.fainted || f.summon || this.state !== 'fight') return;
      if (f.confusedT > 0) {
        f.confusedT -= dt;
      }
      const kind = f.mon.status;
      if (!kind) return;
      if (kind === 'freeze') {
        f.frozenT -= dt;
        if (f.frozenT <= 0) this.thaw(f);
        else f.stagger = Math.max(f.stagger, f.frozenT);
        return;
      }
      if (kind === 'sleep') {
        f.sleepT -= dt;
        if (f.sleepT <= 0) { this.wakeUp(f); return; }
        f.stagger = Math.max(f.stagger, f.sleepT);
        f.statusT -= dt;
        if (f.statusT <= 0) { f.statusT = SLEEP_SNORE_SECONDS; this.floatText(f.x + 14, f.y - 50, 'Z', STATUS_LOOK.sleep.color); }
        return;
      }
      if (kind === 'paralysis') return;
      f.statusT -= dt;
      if (f.statusT > 0) return;
      f.statusT = STATUS_TICK_SECONDS;
      const look = STATUS_LOOK[kind];
      const ratio = f.toxicStep ? TOXIC_TICK_STEP * f.toxicStep++ : look.tickRatio;
      // lần cuối chỉ mất phần còn lại tới lossCap
      const lossLeft = Math.ceil(f.mon.maxHp * look.lossCap - f.mon._statusLoss);
      const damage = Math.max(1, Math.min(Math.floor(f.mon.maxHp * ratio), lossLeft));
      f.mon.hp = Math.max(0, f.mon.hp - damage);
      f.mon._statusLoss += damage;
      PG.Audio.sfx(look.sfx);
      this.floatText(f.x + (Math.random() - 0.5) * 16, f.y - 30, `-${damage} ${look.icon}`, look.color);
      this.fx.statusFx(f.x, f.y + 10, look.fx);
      if (f.mon.fainted) this.onFaint(f);
      else if (f.mon._statusLoss >= f.mon.maxHp * look.lossCap) { f.mon.status = null; f.toxicStep = 0; }
    }

    // Quả mọng đang cầm: Pokémon tự ăn khi máu còn từ berry.eatAt trở xuống, hoặc ngay khi dính trạng thái mà quả chữa được
    // (như Pokémon của Ash trong phim). Quả phản ứng khi trúng đòn (Occa, Jaboca, Enigma...) ăn ở hit / heldItemsAfterHit.
    eatBerry(f) {
      const mon = f.mon, berry = mon.item && PG.ITEMS[mon.item].berry;
      if (!berry || mon.fainted) return;
      // lú lẫn không nằm ở mon.status (đi kèm được trạng thái chính) nên xét riêng
      const curesConfusion = berry.cures && berry.cures.includes('confusion') && f.confusedT > 0;
      if (berry.cures ? !berry.cures.includes(mon.status) && !curesConfusion : !berry.eatAt || mon.hp > mon.maxHp * berry.eatAt) return;
      this.eatHeldBerry(f);
      if (berry.cures) {
        if (curesConfusion) f.confusedT = 0;
        if (!berry.cures.includes(mon.status)) return;
        if (mon.status === 'freeze') this.thaw(f);
        else if (mon.status === 'sleep') this.wakeUp(f);
        else mon.status = null;
        return;
      }
      if (berry.healHp || berry.healRatio) {
        this.healHeldItemHp(f, berry.healHp || Math.floor(mon.maxHp * berry.healRatio));
        // Figy, Wiki, Mago, Aguav, Iapapa: tính cách giảm đúng chỉ số đó thì ghét vị quả, bị lú lẫn
        if (berry.dislikedStat && PG.NATURES[mon.nature].down === berry.dislikedStat) this.inflictStatus(f, 'confusion');
      }
      if (berry.boosts) this.changeStages(f, berry.boosts);
      if (berry.randomBoost) {
        const stats = Object.keys(f.stages);
        this.changeStages(f, { [stats[Math.floor(this.rng() * stats.length)]]: berry.randomBoost });
      }
      if (berry.critMultiplier) f.critBoost = berry.critMultiplier;
      if (berry.resetsCooldown) f.cd = 0;
      if (berry.sureHit) f.sureHit = true;
    }

    // Pokémon ăn quả đang cầm: tên quả hiện trên đầu, ăn xong là hết
    eatHeldBerry(f) {
      const item = f.mon.heldItem;
      this.floatText(f.x, f.y - 84, item.name, '#ffd27f');
      f.mon.item = null;
      PG.Audio.sfx('heal');
    }

    // Hồi máu nhờ món cầm (quả mọng, Leftovers): số xanh trên đầu, không quá máu tối đa
    healHeldItemHp(f, amount) {
      const healed = Math.min(f.mon.maxHp - f.mon.hp, amount);
      f.mon.hp += healed;
      this.floatText(f.x, f.y - 30, `+${healed}`, '#7fdc7f');
    }

    // style 'dmg' / 'dmgBig': số sát thương kiểu pixelmon-battle, sống ngắn hơn và bay lên theo cách riêng (drawTexts)
    floatText(x, y, text, color, style) {
      const life = style === 'dmg' || style === 'dmgBig' ? DAMAGE_TEXT_LIFE : 1.1;
      this.texts.push({ x, y, text, color, style, t: life, life });
    }

    // Trainer hô tên chiêu lúc Pokémon dùng nó, như pixelmon-battle (Pokémon hoang dã không có trainer thì thôi)
    trainerCall(f, moveName) {
      if (this.trainers[f.side]) this.calls[f.side] = { text: `${moveName}!`, t: this.time };
    }

    // ---------- actions ----------
    // Remaining PP per move for a Pokémon, for this battle only (refilled every battle).
    ppOf(mon) {
      let pp = this.pp.get(mon.uid);
      if (!pp) { pp = {}; this.pp.set(mon.uid, pp); }
      for (const id of mon.moves) if (pp[id] === undefined) pp[id] = PG.movePP(MOVES[id]);
      return pp;
    }
    // f (không bắt buộc): tính cả chiêu đã hết lượt dùng (moveLocked); hết sạch thì Pokémon dùng Struggle
    outOfPP(mon, f) { const pp = this.ppOf(mon); return mon.moves.every(id => pp[id] <= 0 || (f && this.moveLocked(f, id))); }

    // Chiêu hồi máu đã dùng đủ số lần của trận, chiêu tăng chỉ số đã dùng đủ số lần của lượt ra sân này, hay Protect chưa chờ xong
    moveLocked(f, id) {
      if (this.heldItemLock(f, id)) return true;
      const kind = MOVES[id].kind;
      if (kind === 'heal') return (this.healUses.get(f.mon.uid) || 0) >= HEAL_USES_PER_BATTLE;
      if (kind === 'buff') return f.buffUses >= BUFF_USES_PER_STINT;
      if (kind === 'protect') return this.time < f.protectReadyAt;
      return false;
    }

    // Món cầm cấm chiêu này không: Choice Band/Specs/Scarf chỉ cho dùng chiêu đầu tiên của lượt ra sân, Assault Vest cấm chiêu không gây sát thương.
    // Trả về tên món để báo cho người chơi, không cấm thì null.
    heldItemLock(f, id) {
      const held = f.mon.heldItem;
      if (!held) return null;
      if (held.choiceLock && f.choiceMove && f.choiceMove !== id) return held.name;
      if (held.noStatusMoves && !MOVES[id].power) return held.name;
      return null;
    }

    // Món cầm vừa có tác dụng: tên món hiện trên đầu Pokémon. consume: món dùng một lần (Focus Sash, Gem, Weakness Policy...)
    // thì mất luôn như quả mọng.
    showHeldItem(f, consume = false) {
      const item = f.mon.heldItem;
      this.floatText(f.x, f.y - 84, item.name, '#ffd27f');
      if (!consume) return;
      f.mon.item = null;
    }

    // Morning Sun, Synthesis, Moonlight hồi theo giờ và thời tiết (TIME_HEALS); chiêu hồi máu khác luôn như nhau
    healMultiplier(id) {
      if (!TIME_HEALS[id]) return 1;
      let multiplier = this.opts.tod && TIME_HEALS[id].includes(this.opts.tod.period) ? TIME_HEAL_BONUS : 1;
      if (this.weather) multiplier *= this.weather.kind === 'sun' ? SUN_HEAL_MULT : DIM_WEATHER_HEAL_MULT;
      return multiplier;
    }

    // Lú lẫn: tự đánh vào mình bằng đòn Vật lý 40 sức không hệ, mất lượt ra chiêu như đã dùng chiêu
    hurtItself(f, mv) {
      const L = f.mon.level;
      const base = (((2 * L) / 5 + 2) * CONFUSE_SELF_HIT_POWER * f.atk / f.def) / 50 + 2;
      const dmg = Math.max(1, Math.round(base * (0.85 + this.rng() * 0.15)));
      f.mon.hp = Math.max(0, f.mon.hp - dmg);
      f.flash = 0.2;
      f.cdMax = f.cd = moveCooldown(f.mon, mv);
      this.floatText(f.x, f.y - 60, PG.t('It hurt itself in confusion!'), STATUS_LOOK.confusion.color);
      this.floatText(f.x, f.y - 35, String(dmg), undefined, 'dmgBig');
      PG.Audio.sfx('hit', 1, true);
      if (f.mon.fainted) this.onFaint(f);
    }

    // charge: 0-1 from holding the move button (stronger, bigger, slower to recover).
    useMove(f, idx, charge = 0) {
      const target = f === this.player ? this.enemy : this.player;
      let id = f.mon.moves[idx];
      if (!id || f.cd > 0 || f.dash || f.roll || f.stagger > 0 || f.mon.fainted || target.mon.fainted) return false;
      const pp = this.ppOf(f.mon), struggling = this.outOfPP(f.mon, f);
      if (struggling) id = 'struggle';
      else if (pp[id] <= 0 || this.moveLocked(f, id)) {
        if (f === this.player) this.floatText(f.x, f.y - 50, pp[id] <= 0 ? PG.t('No PP left!') : this.heldItemLock(f, id) || PG.t('Used up!'), '#ff8080');
        return false;
      }
      // tê liệt: đôi khi cứng người, chiêu không ra (không mất PP) và đứng khựng một chút
      if (f.mon.status === 'paralysis' && this.rng() < PARALYSIS_FAIL_CHANCE) {
        f.stagger = Math.max(f.stagger, PARALYSIS_STOP_SECONDS);
        this.fx.statusFx(f.x, f.y + 10, 'electric');
        this.floatText(f.x, f.y - 50, PG.t('Fully paralyzed!'), STATUS_LOOK.paralysis.color);
        return false;
      }
      // lú lẫn: đòn tấn công có thể quay sang đánh chính mình (không mất PP)
      if (f.confusedT > 0 && MOVES[id].power > 0 && this.rng() < CONFUSE_SELF_HIT_CHANCE) { this.hurtItself(f, MOVES[id]); return true; }
      if (!struggling) pp[id]--;
      const held = f.mon.heldItem;
      // Leppa Berry: chiêu vừa hết PP được hồi lại
      if (!struggling && pp[id] === 0 && held && held.berry && held.berry.restorePp) { pp[id] = held.berry.restorePp; this.eatHeldBerry(f); }
      if (held && held.choiceLock && !struggling && !f.choiceMove) f.choiceMove = id;
      f.repeatCount = f.repeatMove === id ? f.repeatCount + 1 : 1;
      f.repeatMove = id;
      let mv = MOVES[id];
      // Gigantamax: chiêu thành Chiêu Max, chiêu đúng hệ G-Max của loài thành chiêu G-Max (max-move-rules.js)
      if (f.mon.data.gmax) mv = toMaxMove(mv, f.mon.data.gmax, this.rng);
      this.trainerCall(f, mv.name);
      const ang = Math.atan2(target.y - f.y, target.x - f.x);
      f.facing = ang;
      f.castT = 0.22; f.castAng = ang;
      // chỉ tung số ngẫu nhiên khi cầm Quick Claw, để trận không có món này giữ nguyên chuỗi ngẫu nhiên
      const cooldownMultiplier = findCooldownMultiplier(held, held && held.quickClawChance ? this.rng() : 1);
      if (held && held.quickClawChance && cooldownMultiplier < 1) this.showHeldItem(f);
      f.cdMax = f.cd = moveCooldown(f.mon, mv) * (1 + 0.35 * charge) * cooldownMultiplier;
      if (charge > 0.15 && mv.power > 0) {
        // a charged move: up to +60% power, bigger hitboxes
        mv = Object.assign({}, mv, {
          power: Math.round(mv.power * (1 + 0.6 * charge)), charged: charge,
          size: mv.size ? mv.size * (1 + 0.5 * charge) : mv.size, radius: mv.radius ? mv.radius * (1 + 0.25 * charge) : mv.radius,
          range: (mv.range || 80) * (1 + 0.3 * charge),
          name: mv.max ? mv.name : charge >= 0.99 ? PG.t('MAX {move}', { move: mv.name }) : PG.t('Charged {move}', { move: mv.name }),
        });
        this.fx.chargeBurst(f, mv, charge);
        this.fx.shake(3 + charge * 5);
      }
      f.lastMove = { name: mv.name, type: mv.type };   // giao diện hiện thành nhãn màu hệ dưới thẻ bên này (ui.js); mỗi lần tung là một vật mới
      this.fx.cast(f, target, mv, ang);
      PG.Audio.sfx('move', mv);

      switch (mv.kind) {
        case 'melee': {
          const reach = (mv.range || 80) + RADIUS * 2;
          const d = Math.hypot(target.x - f.x, target.y - f.y);
          // đá tảng nằm trong tầm vung về phía đối thủ thì cú đánh trúng đá chứ không trúng đối thủ
          const swingLen = Math.min(d, reach);
          const wall = this.solidBetween(f.x, f.y, f.x + Math.cos(ang) * swingLen, f.y + Math.sin(ang) * swingLen);
          if (wall) {
            const contact = this.solidContactPoint(wall, f.x, f.y);
            this.fx.swing(f, mv, ang, contact.x, contact.y, true);
            this.hitObstacle(wall, mv, contact.x, contact.y);
          } else if (d <= reach) {
            this.fx.swing(f, mv, ang, target.x, target.y, true);
            this.hit(f, target, mv);
          } else if (d <= reach + CONFIG.MELEE_LUNGE) {
            // Leap in and strike once within reach.
            f.dash = { vx: Math.cos(ang) * LUNGE_SPEED, vy: Math.sin(ang) * LUNGE_SPEED, t: (d - reach) / LUNGE_SPEED + 0.08, move: mv, hit: false, reach, lunge: true };
          } else {
            this.fx.swing(f, mv, ang, f.x + Math.cos(ang) * reach * 0.7, f.y + Math.sin(ang) * reach * 0.7, false);
          }
          // cú vung tới chỗ trainer đối phương đứng: lá chắn bật lên cho thấy, không chặn gì (cú vung chỉ trúng Pokémon)
          if (!wall) this.shieldTrainers(f.x + Math.cos(ang) * swingLen, f.y + Math.sin(ang) * swingLen, RADIUS * 0.5, mv, f.side);
          break;
        }
        case 'dash': {
          const sp = mv.dashSpeed || 800;
          f.dash = { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, t: 0.32, move: mv, hit: false, reach: RADIUS * 2.1 };
          break;
        }
        case 'projectile': {
          const n = mv.count || 1, spread = mv.spread || 0;
          for (let i = 0; i < n; i++) {
            const a = ang + (n > 1 ? (i - (n - 1) / 2) * spread : 0);
            const pr = {
              owner: f, move: mv, x: f.x + Math.cos(a) * RADIUS, y: f.y + Math.sin(a) * RADIUS,
              vx: Math.cos(a) * mv.speed, vy: Math.sin(a) * mv.speed, size: mv.size || 10, life: 2.5,
              homing: mv.homing, powerScale: 1 / Math.sqrt(n), dist: 0, touched: new Set(),
            };
            this.fx.projectileSpawned(pr, target);
            this.projectiles.push(pr);
          }
          break;
        }
        case 'area': {
          // the blast also knocks away incoming projectiles it beats or ties
          for (const pr of this.projectiles) {
            if (pr.owner === f || pr.life <= 0 || Math.hypot(pr.x - f.x, pr.y - f.y) > mv.radius) continue;
            if (clashWinner(mv, 1, pr.move, pr.powerScale) !== 'b') { pr.life = 0; this.fx.clash(pr.x, pr.y, mv, pr.move, false); }
          }
          // xét che chắn trước: đá hứng trọn đợt sóng rồi mới vỡ, đối thủ nấp sau vẫn an toàn
          const shielded = this.solidBetween(f.x, f.y, target.x, target.y);
          this.hitObstaclesInRadius(f.x, f.y, mv.radius, mv);
          this.shieldTrainers(f.x, f.y, mv.radius, mv);
          this.applyElement(mv, f.x, f.y, mv.radius, f, null);
          if (Math.hypot(target.x - f.x, target.y - f.y) <= mv.radius + RADIUS && !shielded) this.hit(f, target, mv);
          break;
        }
        case 'strike': {
          const s = { owner: f, move: mv, x: target.x, y: target.y, r: mv.radius, t: mv.delay, max: mv.delay };
          this.fx.strikeSpawned(s);
          this.strikes.push(s);
          break;
        }
        case 'buff':
        case 'debuff': {
          // đổi một hay nhiều chỉ số cùng lúc (Dragon Dance: Attack và Speed; Shell Smash tăng ba, giảm hai)
          if (mv.kind === 'buff') f.buffUses++;
          this.changeStages(mv.kind === 'buff' ? f : target, mv.boosts, mv.kind === 'debuff');
          break;
        }
        case 'heal': {
          this.healUses.set(f.mon.uid, (this.healUses.get(f.mon.uid) || 0) + 1);
          const amt = Math.round(f.mon.maxHp * mv.amount * this.healMultiplier(id));
          f.mon.hp = Math.min(f.mon.maxHp, f.mon.hp + amt);
          this.floatText(f.x, f.y - 30, `+${amt}`, '#7fdc7f');
          break;
        }
        case 'weather':
          this.setWeather(mv.weather, f);
          break;
        case 'protect': {
          f.protectT = PROTECT_SECONDS;
          f.protectReadyAt = this.time + PROTECT_WAIT + PROTECT_WAIT_STEP * f.protectUses++;
          this.fx.guardShield(f, PROTECT_SECONDS);
          break;
        }
        case 'none':
          this.floatText(f.x, f.y - 30, PG.t('But nothing happened!'), '#ccc');
          break;
      }
      return true;
    }

    hit(attacker, target, mv, scale = 1) {
      if (target.mon.fainted || target.summon) return;
      const fullHit = scale >= 0.5;   // đòn trọn vẹn (không phải đạn bay xa đã yếu đi): số sát thương chữ to
      const hitShare = Math.min(1, scale);   // phần của đòn trọn vẹn (đạn chia nhỏ, bay xa): Life Orb làm mất máu theo phần này
      // Micle Berry: đòn này không bị né (lộn né, Bright Powder)
      const sureHit = attacker.sureHit;
      attacker.sureHit = false;
      // dodge roll: invulnerable
      if (target.roll && !sureHit) { this.floatText(target.x, target.y - 60, PG.t('Dodged!'), '#bfe6ff'); return; }
      // Protect chặn hết, kể cả chiêu chỉ gây trạng thái; G-Max One Blow / Rapid Flow xuyên qua
      if (target.protectT > 0 && !mv.breaksProtect) { this.floatText(target.x, target.y - 60, PG.t('Protected!'), '#9fe8a8'); return; }
      const held = attacker.mon.heldItem, targetHeld = target.mon.heldItem;
      // Bright Powder, Lax Incense: thỉnh thoảng đòn trượt khỏi Pokémon cầm nó (bản gốc: giảm độ chính xác của đối thủ)
      if (targetHeld && targetHeld.evasion && !sureHit && this.rng() < targetHeld.evasion) { this.floatText(target.x, target.y - 60, PG.t('Missed!'), '#bfe6ff'); return; }
      // chiêu chỉ gây trạng thái: không gây sát thương
      if (!mv.power) {
        if (statusWouldLand(mv, target)) this.inflictStatus(target, mv.status.kind, mv.status.toxic);
        else this.floatText(target.x, target.y - 70, PG.t('No effect...'), '#aaa');
        return;
      }
      const contact = isContact(mv);
      if (contact && attacker.mon.status === 'burn') scale *= BURN_CONTACT_POWER;
      // đang đỡ (Guard), hoặc tự đỡ lúc đang tự đánh: bớt sát thương và không bị khựng
      const guarded = target.guardT > 0 || this.autoGuard(target);
      if (guarded) scale *= 1 - GUARD_DAMAGE_CUT;
      // combos: hits landed in quick succession build a damage bonus (up to +40%)
      attacker.combo = attacker.comboT > 0 ? attacker.combo + 1 : 1;
      attacker.comboT = 1.6;
      target.combo = 0; target.comboT = 0;
      scale *= 1 + Math.min(0.4, 0.06 * (attacker.combo - 1));
      scale *= this.suddenDeath;   // phần tư cuối của trận có giới hạn giờ: đòn mạnh dần
      const crit = this.rng() < CRIT_CHANCE * (mv.critRatio || 1) * findCritMultiplier(held, attacker.holder) * attacker.critBoost;
      if (crit) scale *= CRIT_MULT;
      // món của bên trúng đòn đổi hệ số khắc hệ (Air Balloon, Iron Ball, Ring Target); món của bên đánh tăng sức đòn
      const eff = findEffectiveness(targetHeld, mv.type, target.mon.types, PG.effectiveness);
      scale *= findPowerMultiplier(held, mv, attacker.holder, eff, attacker.repeatCount);
      // Gem: đòn đầu tiên đúng hệ mạnh hơn rồi viên đá vỡ
      if (held && held.gemType === mv.type && eff !== 0) { scale *= GEM_POWER; this.showHeldItem(attacker, true); }
      if (this.weather) {
        // Utility Umbrella: mưa / nắng không đổi sức đòn của Pokémon cầm nó, cũng không đổi sức đòn đánh vào nó
        const sheltered = [held, targetHeld].some(item => item && item.ignoresWeather);
        if (!sheltered) scale *= WEATHER_RULES[this.weather.kind].power[mv.type] || 1;
        if (this.weather.kind === 'sand' && mv.special && target.mon.types.includes('rock')) scale /= SAND_ROCK_SPDEF;
      }
      const period = this.opts.tod && this.opts.tod.period;
      if (TIME_TYPES[period] && TIME_TYPES[period].includes(mv.type)) scale *= TIME_TYPE_BOOST;
      const stab = attacker.mon.types.includes(mv.type) ? 1.5 : 1;
      const L = attacker.mon.level;
      // như bản gốc: chiêu Vật lý lấy Attack đánh vào Defense, chiêu Đặc biệt lấy Sp. Atk đánh vào Sp. Def
      const statRatio = mv.special ? attacker.spAtk / target.spDef : attacker.atk / target.def;
      const base = (((2 * L) / 5 + 2) * mv.power * statRatio) / 50 + 2;
      let dmg = eff === 0 ? 0 : Math.max(1, Math.round(base * stab * eff * scale * (0.85 + this.rng() * 0.15)));
      // quả giảm sát thương (Occa, Passho... Chilan): đòn khắc hệ đúng hệ chỉ còn một nửa
      if (dmg > 0 && targetHeld && shouldEatResistBerry(targetHeld.berry, mv.type, eff)) {
        dmg = Math.max(1, Math.floor(dmg * RESIST_BERRY_DAMAGE));
        this.eatHeldBerry(target);
      }
      // Focus Sash (máu đầy) / Focus Band (đôi khi): trụ lại với 1 máu
      const endureRoll = targetHeld && targetHeld.endure && targetHeld.endure.chance ? this.rng() : 1;
      if (shouldEndure(targetHeld, target.mon.hp, target.mon.maxHp, dmg, endureRoll)) {
        dmg = target.mon.hp - 1;
        this.showHeldItem(target, Boolean(targetHeld.endure.fullHp));
      }
      target.mon.hp = Math.max(0, target.mon.hp - dmg);
      // Air Balloon vỡ khi trúng một đòn gây sát thương
      if (dmg > 0 && targetHeld && targetHeld.airBalloon) this.showHeldItem(target, true);
      target.flash = 0.2;
      // special meter: dealing and taking damage both charge it
      this.gainMeter(attacker, 2 + (dmg / target.mon.maxHp) * 55);
      this.gainMeter(target, (dmg / target.mon.maxHp) * 35);
      if (attacker.combo >= 2) this.floatText(attacker.x, attacker.y - 78, PG.t('{count} HIT COMBO!', { count: attacker.combo }), '#ffcb05', attacker.combo >= 4 ? 'big' : undefined);
      target.hitT = 0.3; target.hitAng = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      // knockback; contact hits push less but stagger, so a brawler can follow up
      const ang = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      const kb = (contact ? 150 : 260) * (mv.ult ? 1.6 : 1);
      target.vx += Math.cos(ang) * kb; target.vy += Math.sin(ang) * kb;
      if (contact) this.applyElement(mv, target.x, target.y + 12, RADIUS, attacker, null);
      if (contact && dmg > 0 && !guarded) {
        target.stagger = Math.max(target.stagger, CONFIG.CONTACT_STAGGER);
        target.dash = null;
        this.fx.hitStop = 0.06;
      }
      this.fx.impact(target, mv, eff, contact, attacker);
      PG.Audio.sfx('hit', eff, contact);
      if (eff > 1) this.floatText(target.x, target.y - 70, PG.t('Super effective!'), '#ff9d2e');
      else if (eff === 0) this.floatText(target.x, target.y - 70, PG.t('No effect...'), '#aaa');
      else if (eff < 1) this.floatText(target.x, target.y - 70, PG.t('Not very effective'), '#bbb');
      if (crit && dmg > 0) this.floatText(target.x, target.y - 92, PG.t('Critical hit!'), '#ff5a5a');
      if (guarded) this.floatText(target.x, target.y - 50, PG.t('Guard!'), '#9fd8ff');
      const heavy = eff > 1 || dmg >= target.mon.maxHp * 0.3;
      if (heavy || mv.ult) this.fx.cheer(mv.ult ? 1 : 0.5);
      // đòn vô hiệu không hiện số 0, chỉ còn chữ 'No effect...'
      if (dmg > 0) this.floatText(target.x + (Math.random() - 0.5) * 12, target.y - 35, String(dmg), undefined, fullHit || crit ? 'dmgBig' : 'dmg');
      if (mv.recoil && dmg > 0 && !attacker.mon.fainted) {
        const self = Math.max(1, Math.round(dmg * mv.recoil));
        attacker.mon.hp = Math.max(0, attacker.mon.hp - self);
        this.floatText(attacker.x, attacker.y - 35, String(self), undefined, 'dmg');
        if (attacker.mon.fainted) this.onFaint(attacker);
      }
      if (mv.drain && dmg > 0) {
        // Big Root: chiêu hút máu hồi nhiều hơn
        const heal = Math.max(1, Math.round(dmg * mv.drain * ((held && held.drainBoost) || 1)));
        attacker.mon.hp = Math.min(attacker.mon.maxHp, attacker.mon.hp + heal);
        this.floatText(attacker.x, attacker.y - 35, '+' + heal, '#7fdc7f');
      }
      // Covert Cloak: không dính trạng thái kèm theo đòn
      const cloaked = Boolean(targetHeld && targetHeld.blocksSecondary);
      if (dmg > 0 && target.mon.status === 'freeze' && mv.type === 'fire') this.thaw(target);
      else if (dmg > 0 && mv.status && !cloaked && this.rng() < mv.status.chance) this.inflictStatus(target, mv.status.kind, mv.status.toxic);
      if (dmg > 0) this.sideEffects(attacker, target, mv, guarded);
      if (dmg > 0) this.heldItemsAfterHit(attacker, target, mv, { dmg, eff, contact, hitShare });
      if (target.mon.fainted) this.onFaint(target);
    }

    // Món cầm có tác dụng sau một đòn gây sát thương. hitInfo: { dmg, eff (hệ số khắc hệ), contact (đòn tiếp xúc), hitShare (phần của đòn trọn vẹn) }
    heldItemsAfterHit(attacker, target, mv, hitInfo) {
      const held = attacker.mon.heldItem, targetHeld = target.mon.heldItem;
      const attackerMon = attacker.mon, padded = Boolean(held && held.noContactEffects);
      // Shell Bell: hồi một phần sát thương gây ra
      if (held && held.damageHeal && !attackerMon.fainted && attackerMon.hp < attackerMon.maxHp) {
        const healed = Math.min(attackerMon.maxHp - attackerMon.hp, Math.max(1, Math.floor(hitInfo.dmg * held.damageHeal)));
        attackerMon.hp += healed;
        this.floatText(attacker.x, attacker.y - 35, '+' + healed, '#7fdc7f');
      }
      // Life Orb: mất 1/10 máu tối đa sau mỗi đòn (đạn chia nhỏ thì mất theo phần của viên đó)
      if (held && held.hitRecoil && !attackerMon.fainted) this.loseHeldItemHp(attacker, Math.max(1, Math.floor(attackerMon.maxHp * held.hitRecoil * hitInfo.hitShare)));
      if (!targetHeld) return;
      const berry = targetHeld.berry || {}, moveCategory = mv.special ? 'special' : 'physical';
      // Jaboca (đòn Vật lý), Rowap (đòn Đặc biệt): bên đánh mất máu, kể cả khi Pokémon cầm quả đã gục như bản gốc
      if (berry.foeHpRatio && berry.hitBy === moveCategory && !attackerMon.fainted) {
        this.eatHeldBerry(target);
        this.loseHeldItemHp(attacker, Math.max(1, Math.floor(attackerMon.maxHp * berry.foeHpRatio)));
      }
      // Rocky Helmet: đòn tiếp xúc làm bên đánh mất 1/6 máu tối đa, trừ khi bên đánh mang Protective Pads
      if (hitInfo.contact && targetHeld.contactDamage && !padded && !attackerMon.fainted) {
        this.showHeldItem(target);
        this.loseHeldItemHp(attacker, Math.max(1, Math.floor(attackerMon.maxHp * targetHeld.contactDamage)));
      }
      // Sticky Barb: bám sang Pokémon tiếp xúc đang không cầm gì
      if (hitInfo.contact && targetHeld.sticky && !padded && !attackerMon.item && !attackerMon.fainted) {
        attackerMon.item = target.mon.item;
        target.mon.item = null;
        this.floatText(attacker.x, attacker.y - 84, targetHeld.name, '#ffd27f');
      }
      if (target.mon.fainted) return;
      // Weakness Policy: trúng đòn khắc hệ thì tăng mạnh chỉ số tấn công (dùng một lần)
      if (targetHeld.superEffectiveBoosts && hitInfo.eff > 1) {
        this.showHeldItem(target, true);
        this.changeStages(target, targetHeld.superEffectiveBoosts);
        return;
      }
      // Absorb Bulb, Cell Battery, Luminous Moss, Snowball: trúng đòn đúng hệ thì tăng một chỉ số (dùng một lần)
      if (targetHeld.hitByType && targetHeld.hitByType.type === mv.type) {
        this.showHeldItem(target, true);
        this.changeStages(target, targetHeld.hitByType.boosts);
      }
      // Kee (đòn Vật lý), Maranga (đòn Đặc biệt): tăng một chỉ số phòng thủ
      if (berry.boosts && berry.hitBy === moveCategory) {
        this.eatHeldBerry(target);
        this.changeStages(target, berry.boosts);
      }
      // Enigma Berry: trúng đòn khắc hệ thì hồi máu
      if (berry.superEffectiveHeal && hitInfo.eff > 1) {
        this.eatHeldBerry(target);
        this.healHeldItemHp(target, Math.floor(target.mon.maxHp * berry.superEffectiveHeal));
      }
    }

    // Mất máu vì món cầm (Life Orb, Rocky Helmet, Sticky Barb, Black Sludge): số đỏ trên đầu, gục thì xử lý như bị hạ
    loseHeldItemHp(f, amount) {
      f.mon.hp = Math.max(0, f.mon.hp - amount);
      this.floatText(f.x, f.y - 35, `-${amount}`, '#ff8080');
      if (f.mon.fainted) this.onFaint(f);
    }

    // Mỗi HELD_ITEM_TICK_SECONDS giây trên sân: Leftovers, Black Sludge hồi máu, Sticky Barb làm mất máu, Flame Orb / Toxic Orb gây trạng thái
    updateHeldItem(f, dt) {
      const held = f.mon.heldItem;
      if (!held || !(held.tick || held.statusOrb) || f.mon.fainted || f.summon || this.state !== 'fight') return;
      f.itemTickT -= dt;
      if (f.itemTickT > 0) return;
      f.itemTickT = HELD_ITEM_TICK_SECONDS;
      if (held.statusOrb && !f.mon.status) {
        this.showHeldItem(f);
        this.inflictStatus(f, held.statusOrb.kind, held.statusOrb.toxic);
      }
      const ratio = findTickHpRatio(held, f.mon.types);
      const amount = Math.max(1, Math.floor(f.mon.maxHp * Math.abs(ratio)));
      if (ratio < 0) { this.loseHeldItemHp(f, amount); return; }
      if (ratio && f.mon.hp < f.mon.maxHp) this.healHeldItemHp(f, amount);
    }

    // Hiệu ứng phụ của đòn trúng (dữ liệu Showdown): làm khựng, đổi chỉ số đối thủ, đổi chỉ số mình.
    // Đỡ (Guard) thì không bị khựng, như đỡ cũng không bị choáng vì đòn tiếp xúc.
    // Covert Cloak chặn hiệu ứng phụ vào Pokémon cầm nó; King's Rock, Razor Fang cho đòn không sẵn cơ hội làm khựng 10% cơ hội.
    sideEffects(attacker, target, mv, guarded) {
      const targetUp = !target.mon.fainted;
      const held = attacker.mon.heldItem, targetHeld = target.mon.heldItem;
      const cloaked = Boolean(targetHeld && targetHeld.blocksSecondary);
      const flinchChance = mv.flinch || (held && held.flinchChance) || 0;
      if (targetUp && !cloaked && flinchChance && !guarded && this.rng() < flinchChance) this.flinch(target);
      if (targetUp && !cloaked && mv.foeStats && this.rng() < mv.foeStats.chance) this.changeStages(target, mv.foeStats.boosts, true);
      if (!attacker.mon.fainted && mv.selfStats && this.rng() < mv.selfStats.chance) this.changeStages(attacker, mv.selfStats.boosts);
      // Chiêu Max / G-Max (max-move-rules.js): gọi thời tiết, để lại vùng cháy, giữ chân đối thủ, tăng chí mạng, chữa cả đội, hồi máu
      if (mv.maxWeather) this.setWeather(mv.maxWeather, attacker);
      if (targetUp && mv.lingering) this.addHazard(target.x, target.y + 12, { hazard: mv.lingering }, attacker);
      if (targetUp && mv.traps) this.lastSwitchAt[target.side] = this.time;
      if (mv.critUp) attacker.critBoost = Math.max(attacker.critBoost, GMAX_CRIT_BOOST);
      if (mv.curesTeam) for (const mon of this.teamOf(attacker.side)) if (!mon.fainted) mon.status = null;
      if (mv.healsUser && !attacker.mon.fainted) {
        const healed = Math.min(attacker.mon.maxHp - attacker.mon.hp, Math.round(attacker.mon.maxHp * mv.healsUser));
        attacker.mon.hp += healed;
        if (healed) this.floatText(attacker.x, attacker.y - 30, `+${healed}`, '#7fdc7f');
      }
    }

    flinch(f) {
      f.stagger = Math.max(f.stagger, FLINCH_SECONDS);
      f.dash = null; f.charge = null;
      this.floatText(f.x, f.y - 60, PG.t('Flinched!'), '#ffd27f');
    }

    // mỗi chỉ số trong ±4 bậc; chữ xanh khi có chỉ số tăng, đỏ khi chỉ giảm. fromFoe: đối thủ gây ra (chiêu giảm chỉ số, hiệu ứng phụ)
    changeStages(who, boosts, fromFoe = false) {
      const held = who.mon.heldItem;
      // Clear Amulet: đối thủ không hạ được chỉ số
      if (fromFoe && held && held.blocksDrops) {
        const kept = Object.entries(boosts).filter(([, stages]) => stages > 0);
        if (kept.length < Object.keys(boosts).length) this.showHeldItem(who);
        if (!kept.length) return;
        boosts = Object.fromEntries(kept);
      }
      const label = Object.entries(boosts).map(([stat, stages]) => {
        who.stages[stat] = Math.max(-4, Math.min(4, who.stages[stat] + stages));
        return `${stat.toUpperCase()} ${stages > 0 ? '↑' : '↓'}`;
      }).join(' ');
      this.floatText(who.x, who.y - 30, label, Object.values(boosts).some(stages => stages > 0) ? '#7fdc7f' : '#ff8080');
      // White Herb: chỉ số bị hạ trở lại như cũ (dùng một lần)
      if (held && held.restoresDrops && Object.values(who.stages).some(stage => stage < 0)) {
        for (const stat of Object.keys(who.stages)) who.stages[stat] = Math.max(0, who.stages[stat]);
        this.showHeldItem(who, true);
      }
      // Mirror Herb: đối thủ tăng chỉ số thì Pokémon cầm nó tăng theo (dùng một lần)
      const raised = Object.entries(boosts).filter(([, stages]) => stages > 0);
      const rival = this.opponentOf(who);
      const rivalHeld = rival && rival.mon.heldItem;
      if (raised.length && rivalHeld && rivalHeld.copiesBoosts && !rival.mon.fainted && !rival.summon) {
        this.showHeldItem(rival, true);
        this.changeStages(rival, Object.fromEntries(raised));
      }
    }

    onFaint(f) {
      this.endDynamax(f);
      PG.Audio.sfx('faint');
      f.mon.status = null;
      this.fx.cheer(1);
      f.faintT = FAINT_FALL_T + FAINT_LIE_T;
      f.fallDir = Math.cos(f.hitAng) >= 0 ? 1 : -1;   // ngã theo hướng bị đánh văng
      this.fx.faintFx(f);
      if (this.pvp) {
        // đấu với bạn: không có XP; con khoẻ kế tiếp tự ra sân để không ai phải chờ người kia chọn
        if (!this.teamOf(f.side).some(m => !m.fainted)) this.queuePending(() => this.finish(this.wipeOutResult()), 1.2, 0);
        else this.queuePending(() => this.sendNextInOrder(f.side), AFTER_FAINT_T, f.side === 'enemy' ? 1 : 2);
        return;
      }
      if (f.side === 'enemy') {
        this.awardXp(f.mon);
        this.evolveOnField(this.player);
        this.enemyIndex++;
        if (this.enemyIndex < this.enemies.length) this.queuePending(() => this.sendNextEnemy(), AFTER_FAINT_T, 1);
        else this.queuePending(() => this.finish(this.wipeOutResult()), 1.2, 0);
      } else {
        const left = this.party.filter(m => !m.fainted);
        if (!left.length) this.queuePending(() => this.finish(this.wipeOutResult()), 1.2, 0);
        else this.queuePending(() => this.promptSwitch(true), AFTER_FAINT_T, 2);
      }
    }

    sendNextEnemy() {
      const next = this.enemies[this.enemyIndex];
      if (!next || !this.enemy.mon.fainted) return;
      this.enemy = new Fighter(next, 'enemy', ARENA_W - 180, ARENA_H / 2, this.rng);
      this.ai.recent = [];   // a fresh Pokémon, a fresh move history
      this.boostEnemy(this.enemy);
      this.enemy.cd = this.enemy.cdMax = 1.2;
      this.resetArena();
      this.sendOut(this.enemy);
    }

    // A trainer's Pokémon comes out of a thrown Poké Ball (after `delay` s); a wild one just appears.
    sendOut(f, delay = 0) {
      if (!this.trainers[f.side]) { this.fx.sendOut(f.x, f.y); if (this.introT <= 0) this.shinyEntrance(f); return; }
      f.summon = { t: -delay };
    }

    // Pokémon vừa ra sân: con cầm quả cầu của nó trở về dạng Nguyên thuỷ; con shiny lấp lánh, như trong phim và game gốc
    shinyEntrance(f) {
      this.primalReversion(f);
      if (!f.mon.shiny) return;
      this.fx.statusFx(f.x, f.y, 'shiny');
      PG.Audio.sfx('shiny');
    }

    // Trở về nguyên thuỷ như trong phim: Kyogre / Groudon cầm quả cầu tự hoá ngay khi ra sân, không tính là lượt Mega của trainer
    primalReversion(f) {
      if (f.mon.megaFrom || !f.mon.megaEvolve(f.mon.primalForm())) return;
      f.spawnT = SPAWN_T;
      this.floatText(f.x, f.y - 70, PG.t('PRIMAL REVERSION!'), '#ffb347', 'big');
      this.fx.screenFlash('#ffe2b8', 0.45);
      PG.Audio.sfx('levelUp');
    }

    // The trainer calls a Pokémon back in a red beam (a fainted one from where it lies); the fighter stays hidden from then on.
    recall(f) {
      this.endDynamax(f);
      const tr = this.trainers[f.side];
      if (!tr || f.hidden || f.summon) return;
      f.hidden = true;
      this.recalls.push({ species: f.mon.species, mon: f.mon, x: f.x, y: f.y, flipK: f.flipK, tr, t: 0, fainted: f.mon.fainted, tilt: f.mon.fainted ? f.fallDir * FAINT_TILT : 0 });
      PG.Audio.sfx('recall');
    }

    // Several things can faint at once (e.g. both Pokémon in the same instant), so follow-up actions
    // queue up instead of overwriting each other. Lower order runs first: battle end, enemy send-out, your switch.
    queuePending(fn, delay, order) {
      this.pendingList = this.pendingList || [];
      this.pendingList.push({ fn, order });
      this.pendingList.sort((a, b) => a.order - b.order);
      this.pendingT = Math.max(this.pending ? this.pendingT : 0, delay);
      this.pending = () => {
        const list = this.pendingList; this.pendingList = [];
        for (const item of list) { if (this.state === 'over') break; item.fn(); }
      };
    }

    // After a faint, send both fighters back to their starting spots and clear leftover
    // projectiles/strikes so the incoming Pokémon isn't hit the instant it appears.
    resetArena() {
      for (const [f, x] of [[this.player, 180], [this.enemy, ARENA_W - 180]]) {
        if (f.mon.fainted) continue;
        f.x = x; f.y = ARENA_H / 2;
        f.vx = 0; f.vy = 0;
        f.dash = null; f.stagger = 0;
        f.facing = f.side === 'player' ? 0 : Math.PI;
      }
      this.projectiles = [];
      this.strikes = [];
      this.hazards = [];
    }

    awardXp(defeated) {
      const total = defeated.xpYield(this.kind === 'gym');
      // Everyone who fought this battle shares the XP, including those who fainted along the way.
      const fought = [...this.participants];
      if (!fought.length) return;
      const each = Math.max(1, Math.floor(total / fought.length));
      // điểm nỗ lực không chia: mỗi con được trọn phần như game gốc, nên lên cấp nhờ chiến đấu tăng chỉ số nhiều hơn nhờ kẹo
      const effort = defeated.effortYield();
      // con cầm Lucky Egg (xpMultiplier) nhận thêm XP; người chơi có Exp. Charm thì cả đội nhận thêm nữa (key-items.js)
      const charmMultiplier = this.opts.ownsItem?.('exp_charm') ? PG.ITEMS.exp_charm.xpMultiplier : 1;
      const shareFor = (m) => Math.floor(each * ((m.heldItem && m.heldItem.xpMultiplier) || 1) * charmMultiplier);
      // XP cộng ngay giữa trận (UI.giveXp) nên Pokémon lên cấp ngay; cuối trận chỉ tổng kết phần đã tăng
      const levelBefore = this.player.mon.level;
      for (const m of fought) this.opts.ui.giveXp(m, shareFor(m), effort);
      // Exp. Share holders anywhere in the party get the same share without fighting.
      for (const m of this.opts.fullParty || this.party) {
        if (m.item === 'exp_share' && !m.fainted && !fought.includes(m)) this.opts.ui.giveXp(m, shareFor(m), effort);
      }
      if (this.player.mon.fainted) return;
      this.floatText(this.player.x, this.player.y - 80, PG.t('+{amount} XP', { amount: shareFor(this.player.mon) }), '#7cc4ff');
      if (this.player.mon.level > levelBefore) {
        this.floatText(this.player.x, this.player.y - 115, PG.t('Level up!'), '#ffcb05', 'big');
        PG.Audio.sfx('levelUp');
      }
    }

    // Lên cấp giữa trận đủ điều kiện thì Pokémon đang trên sân tiến hoá ngay tại chỗ (UI.evolveInBattle), loé sáng như tiến hoá Mega.
    // Đang ở dạng Mega / Nguyên thuỷ / Gigantamax thì chờ hết trận, dạng đó trở về rồi mới tiến hoá (UI.processXp).
    evolveOnField(f) {
      if (f.mon.fainted || f.mon.megaFrom || !this.opts.evolveInBattle(f.mon)) return;
      f.spawnT = SPAWN_T;
      this.floatText(f.x, f.y - 150, PG.t('EVOLUTION!'), '#7fdc7f', 'big');
      this.fx.screenFlash('#ffffff', 0.45);
      this.fx.statusFx(f.x, f.y, 'shiny');
      PG.Audio.sfx('levelUp');
    }

    // Còn bao lâu nữa bên này mới được tự đổi Pokémon (0: đổi được ngay). Đổi vì con trên sân ngất thì không phải chờ.
    switchWaitLeft(side) {
      return Math.max(0, this.lastSwitchAt[side] + SWITCH_WAIT_SECONDS - this.time, this[side].enteredAt + MIN_FIELD_SECONDS - this.time);
    }

    // Báo cho người chơi trên máy này còn phải chờ bao lâu mới đổi được
    sayWaitToSwitch(side) {
      const f = this[side];
      if (f === this.me) this.floatText(f.x, f.y - 50, PG.t('Switch in {seconds}s', { seconds: Math.ceil(this.switchWaitLeft(side)) }), '#ffcb05');
    }

    promptSwitch(forced) {
      if (this.state === 'over') return;
      const options = this.party.filter(m => !m.fainted && m !== this.player.mon);
      if (!options.length) { if (!forced) this.log(PG.t('No other Pokémon can fight!')); return; }
      if (!forced && this.switchWaitLeft('player') > 0) { this.sayWaitToSwitch('player'); return; }
      this.state = 'choose';
      this.opts.ui.chooseFighter(this.party, this.player.mon, forced, (mon) => {
        if (!mon) { this.state = 'fight'; return; }
        if (!forced) this.lastSwitchAt.player = this.time;
        this.bringIn('player', mon);
        this.state = 'fight';
      });
    }

    // Thu con đang ở bên side về và thả mon ra. Con cũ đã ngất thì cả sân về chỗ xuất phát, đối thủ chờ một chút mới đánh tiếp.
    bringIn(side, mon) {
      const old = this[side], hasFainted = old.mon.fainted;
      this.recall(old);
      const fighter = new Fighter(mon, side, hasFainted ? (side === 'player' ? 180 : ARENA_W - 180) : old.x, hasFainted ? ARENA_H / 2 : old.y, this.rng);
      fighter.cd = fighter.cdMax = CONFIG.SWITCH_COOLDOWN;
      fighter.enteredAt = this.time;
      this[side] = fighter;
      if (hasFainted) {
        const foe = this.opponentOf(fighter);
        this.resetArena();
        foe.cd = Math.max(foe.cd, 1.0);
        foe.cdMax = Math.max(foe.cdMax, foe.cd);
      }
      if (side === 'player') this.participants.add(mon);
      this.sendOut(fighter, hasFainted ? 0 : RECALL_T);
    }

    // Đấu với bạn: con khoẻ đầu tiên theo thứ tự đội ra thay con vừa ngất
    sendNextInOrder(side) {
      const next = this.teamOf(side).find(m => !m.fainted);
      if (!next || !this[side].mon.fainted || this.state === 'over') return;
      this.bringIn(side, next);
    }

    // Đổi Pokémon theo lệnh (số thứ tự trong đội): nút đổi nhanh trên HUD, hoặc lệnh của bạn khi đấu với bạn.
    // Trận không dừng chờ ai chọn nên lệnh có thể đã lỡ thời: bỏ qua.
    switchTo(side, index) {
      const current = this[side], mon = this.teamOf(side)[index];
      if (this.state !== 'fight' || !mon || mon.fainted || mon === current.mon || current.mon.fainted || current.summon) return;
      if (this.switchWaitLeft(side) > 0) { this.sayWaitToSwitch(side); return; }
      this.lastSwitchAt[side] = this.time;
      this.bringIn(side, mon);
    }

    forfeit(side) {
      if (!this.pvp) return;
      this.log(PG.t('{trainer} gave up the battle.', { trainer: this.ownerName(side) }));
      this.finish(side === 'player' ? 'lose' : 'win');
    }

    // Tỉ lệ bắt Pokémon hoang dã đang đánh (0..1): máu càng thấp càng dễ (đầy máu chỉ còn 1/3 phần theo máu, như bản gốc),
    // huyền thoại khó hơn nhiều, bóng tốt nhân thêm, tối đa MAX_CATCH_CHANCE; chỉ Master Ball chắc chắn bắt được.
    // berryRate: hệ số của quả vừa cho Pokémon hoang dã ăn trước lần ném này (treat.catchRate trong game-data.js), 1 nếu không cho ăn
    catchChance(ballType = 'poke_ball', berryRate = 1) {
      const m = this.enemy.mon;
      const rule = BALL_RULES[ballType];
      let mult = (rule ? rule(this, m) : PG.ITEMS[ballType].ball) * berryRate;
      if (mult === Infinity) return 1;
      // Catching Charm của người chơi: mọi quả bóng dễ bắt hơn một chút (key-items.js)
      if (this.opts.ownsItem?.('catching_charm')) mult *= PG.ITEMS.catching_charm.catchMultiplier;
      if (PG.ULTRA_BEASTS.includes(m.species) && ballType !== 'beast_ball') mult *= ULTRA_BEAST_OTHER_BALL;
      const hpFactor = 1 - (2 / 3) * (m.hp / m.maxHp);
      const levelFactor = Math.max(0.35, 1 - m.level / 80);
      const rarity = m.data.legendary ? 0.15 : m.data.rare ? 0.5 : 1;
      const base = m.data.legendary ? 0.12 * rarity : 0.12;
      return Math.min(MAX_CATCH_CHANCE, (base + hpFactor * 0.85 * levelFactor * rarity) * mult);
    }

    resolveCatch(ballType = 'poke_ball', berryRate = 1) {
      return this.rng() < this.catchChance(ballType, berryRate);
    }

    // Nút Bóng (phím B) trong trận hoang dã: trận dừng, màn chọn bóng mở ra (opts.onCatch, catch-ui.js).
    // Bắt được thì cả đội đã đánh nhận kinh nghiệm như hạ nó (bản gốc từ thế hệ 6); thoát ra thì đánh tiếp, chờ BALL_COOLDOWN_SECONDS mới ném lại.
    promptCatch() {
      if (this.kind !== 'wild' || this.state !== 'fight' || this.ballCd > 0 || this.introT > 0 || this.pending) return;
      if (this.enemy.mon.fainted || this.player.mon.fainted || this.player.summon || this.enemy.summon) return;
      this.state = 'choose';
      this.opts.onCatch(this).then((outcome) => {
        if (this.state === 'over') return;
        if (outcome === 'caught') { this.awardXp(this.enemy.mon); this.finish('caught'); return; }
        if (outcome === 'escaped') this.ballCd = BALL_COOLDOWN_SECONDS;
        this.state = 'fight';
      });
    }

    run() {
      if (this.kind !== 'wild') { this.log(PG.t("You can't run from a gym battle!")); return; }
      this.finish('run');
    }

    // Một bên hết Pokémon. Hai con cuối cùng cùng gục (trúng đòn của nhau cùng lúc, hay vừa hạ đối thủ thì gục vì độc / bỏng
    // trong lúc chờ chốt trận) thì cả hai đội cùng hết: hoà.
    wipeOutResult() {
      const playerLeft = this.party.some(m => !m.fainted), enemyLeft = this.enemies.some(m => !m.fainted);
      return !playerLeft && !enemyLeft ? 'draw' : enemyLeft ? 'lose' : 'win';
    }

    // Hết giờ: đội còn nhiều phần trăm máu hơn (tính cả đội) thắng, bằng nhau thì hoà. Nhân chéo số nguyên thay cho phép chia
    // để hai máy đấu với nhau chắc chắn ra cùng một kết quả.
    timeUp() {
      const hpOf = (team) => team.reduce(([hp, max], m) => [hp + m.hp, max + m.maxHp], [0, 0]);
      const [playerHp, playerMax] = hpOf(this.party), [enemyHp, enemyMax] = hpOf(this.enemies);
      const playerScore = playerHp * enemyMax, enemyScore = enemyHp * playerMax;
      const result = playerScore > enemyScore ? 'win' : playerScore < enemyScore ? 'lose' : 'draw';
      this.floatText(ARENA_W / 2, ARENA_H / 2, PG.t('TIME UP!'), '#ffcb05', 'big');
      this.queuePending(() => this.finish(result), 1.2, 0);
    }

    // Vừa vào phần tư cuối: báo một lần để hai bên biết đòn đánh sẽ mạnh dần
    announceSuddenDeath() {
      this.suddenDeathShown = true;
      this.floatText(ARENA_W / 2, ARENA_H / 2, PG.t('SUDDEN DEATH!'), '#ff5a5a', 'big');
    }

    finish(result) {
      if (this.state === 'over') return;
      this.state = 'over';
      // trạng thái xấu (cả ngủ, đóng băng) ở lại sau trận: ra trận sau vẫn ngủ / đóng băng vài giây đầu (Fighter) tới khi được chữa
      this.result = result;
      // trainers call back whoever is still standing
      this.recall(this.player);
      this.recall(this.enemy);
      // dạng Mega / Nguyên thuỷ hoá trong trận chỉ có trong trận: trở lại loài gốc trước khi tính XP, tiến hoá và lưu
      // (Mega hoá từ ngoài trận thì giữ)
      for (const mon of this.party) if (mon.battleForm) mon.revertMega();
      if (this.localResult === 'win') PG.Audio.sfx('victory');
      else if (this.localResult === 'lose') PG.Audio.sfx('defeat');
      this.opts.onEnd(result, this);
    }

    // ---------- simulation ----------
    // Mỗi khung hình: đổi kiểu vẽ (chỉ riêng máy này, không phải lệnh trận) rồi chạy đủ số bước cố định cho thời gian đã trôi.
    // Đấu với bạn: chỉ chạy bước kế tiếp khi đã có lệnh của cả hai bên cho bước đó (lockstep.prepareStep).
    update(frameDt) {
      if (PG.Input.consume('pixel')) { PG.setBattlePixel(!PG.battlePixel()); this.log(PG.battlePixel() ? PG.t('Pixel-art battle view') : PG.t('Smooth battle view')); }
      const lockstep = this.opts.lockstep;
      // chờ lệnh đối thủ lâu thì không dồn quá nhiều bước, để lúc lệnh tới không phải chạy bù một mạch
      this.stepDebt = Math.min(this.stepDebt + frameDt, MAX_STEP_DEBT_SECONDS);
      while (this.stepDebt >= STEP_SECONDS) {
        if (lockstep && !lockstep.prepareStep(this)) break;
        this.stepDebt -= STEP_SECONDS;
        this.step(STEP_SECONDS);
        if (lockstep) lockstep.finishStep(this);
      }
      this.updateCamera(frameDt);
    }

    // Camera của riêng máy này (không thuộc mô phỏng nên đấu với bạn hai máy không cần khớp): hai Pokémon áp sát thì
    // phóng to dần vào giữa hai con; tách xa, ngất hay hết trận thì lùi về nhìn toàn sân.
    updateCamera(dt) {
      const p = this.player, e = this.enemy, cam = this.cam;
      const fighting = !calmCamera && this.state === 'fight' && this.introT <= 0 && !p.mon.fainted && !e.mon.fainted;
      const near = fighting ? Math.min(1, Math.max(0, (CAM_FAR - Math.hypot(p.x - e.x, p.y - e.y)) / (CAM_FAR - CAM_NEAR))) : 0;
      const ease = 1 - Math.exp(-CAM_EASE * dt);
      cam.z += (1 + (CAM_ZOOM - 1) * near - cam.z) * ease;
      cam.x += ((p.x + e.x) / 2 - cam.x) * ease;
      cam.y += ((p.y + e.y) / 2 - CAM_LIFT - cam.y) * ease;
    }

    step(dt) {
      // brief freeze-frame on heavy contact hits
      if (this.fx.hitStop > 0) { this.fx.hitStop -= dt; dt *= 0.15; }
      // ultimate cut-in: the world slows right down
      if (this.cinematic) { this.cinematic.t -= dt; if (this.cinematic.t <= 0) this.cinematic = null; else dt *= 0.18; }
      this.time += dt;
      this.fx.update(dt);
      this.atmosphere.update(dt, this.weather && this.weather.kind);
      for (const r of this.recalls) r.t += dt;
      this.recalls = this.recalls.filter(r => r.t < RECALL_T);
      if (this.pending) {
        this.pendingT -= dt;
        if (this.pendingT <= 0) { const p = this.pending; this.pending = null; p(); }
      }
      if (this.state === 'over') return;
      if (!this.pending && this.state === 'fight') {
        if (this.enemy.mon.fainted && this.enemy.faintT <= 0) {
          if (!this.enemies.some(m => !m.fainted)) this.finish(this.wipeOutResult());
          else if (this.pvp) this.sendNextInOrder('enemy');
          else { this.enemyIndex = this.enemies.findIndex(m => !m.fainted); this.sendNextEnemy(); }
        } else if (this.player.mon.fainted && this.player.faintT <= 0) {
          if (!this.party.some(m => !m.fainted)) this.finish(this.wipeOutResult());
          else if (this.pvp) this.sendNextInOrder('player');
          else this.promptSwitch(true);
        } else if (this.timeLimit && this.introT <= 0 && this.fightTime >= this.timeLimit) this.timeUp();
        else if (this.suddenDeath > 1 && !this.suddenDeathShown) this.announceSuddenDeath();
      }
      // Bên do người điều khiển: người chơi, và cả bên kia khi đấu với người (không có nguồn lệnh thì bên kia là AI)
      const commanded = [this.player, this.enemy].filter(f => this.sides[f.side].controls);
      this.updateFx(dt);
      if (this.introT > 0) {
        this.introT -= dt;
        for (const f of commanded) this.sides[f.side].controls.discard();
        // Pokémon không ai thả (hoang dã) đứng sẵn trên sân từ đầu: lấp lánh lúc màn VS vừa tắt cho người chơi thấy
        if (this.introT <= 0) for (const f of [this.player, this.enemy]) if (!this.trainers[f.side]) this.shinyEntrance(f);
        return;
      }
      if (this.state !== 'fight') return;

      const summoning = this.player.summon || this.enemy.summon;   // nobody acts while a Poké Ball is in the air
      const canAct = (f) => this.state === 'fight' && !f.mon.fainted && !this.pending && !summoning;
      for (const f of commanded) {
        const controls = this.sides[f.side].controls;
        if (!canAct(f)) { controls.discard(); continue; }
        if (this.applyCommand(f, controls.read(), dt)) return;   // bỏ chạy / đầu hàng: trận đã xong
      }

      if (!this.sides.enemy.controls && canAct(this.enemy)) this.updateAI(dt, this.enemy, this.player, this.ai, this.aiSkill, false);
      // chỉ khi Hợp nhất người chơi mới tự đi; bình thường Pokémon tự di chuyển và chờ lệnh
      for (const f of commanded) {
        if (!this.sides[f.side].bond && canAct(f)) this.updateAI(dt, f, this.opponentOf(f), this.sides[f.side].ai, PARTNER_AI_SKILL, true);
      }

      for (const f of [this.player, this.enemy]) {
        if (f.summon) {
          // ball in the air: the trainer throws it, it lands and pops open
          const s = f.summon;
          if (s.t <= 0 && s.t + dt > 0) { this.trainers[f.side].throwAt = this.time; PG.Audio.sfx('throwBall'); }
          s.t += dt;
          if (s.t < THROW_T) continue;
          f.summon = null; f.spawnT = SPAWN_T; f.openBallT = OPEN_BALL_T; this.fx.sendOut(f.x, f.y); this.shinyEntrance(f);
        }
        f.openBallT = Math.max(0, f.openBallT - dt);
        f.cd = Math.max(0, f.cd - dt);
        f.flash = Math.max(0, f.flash - dt);
        f.stagger = Math.max(0, f.stagger - dt);
        f.hop = Math.max(0, f.hop - dt);
        f.spawnT = Math.max(0, f.spawnT - dt);
        f.castT = Math.max(0, f.castT - dt);
        f.hitT = Math.max(0, f.hitT - dt);
        f.rollCd = Math.max(0, f.rollCd - dt);
        f.guardT = Math.max(0, f.guardT - dt); f.guardCd = Math.max(0, f.guardCd - dt);
        f.protectT = Math.max(0, f.protectT - dt);
        if (f.dynamaxT > 0 && (f.dynamaxT -= dt) <= 0) this.endDynamax(f, true);
        f.comboT = Math.max(0, f.comboT - dt); if (f.comboT <= 0) f.combo = 0;
        this.updateStatus(f, dt);
        this.eatBerry(f);
        this.updateHeldItem(f, dt);
        if (f.roll && !f.mon.fainted) {
          f.x += f.roll.vx * dt; f.y += f.roll.vy * dt; f.roll.t -= dt;
          this.fx.ghosts.push({ species: f.mon.species, mon: f.mon, x: f.x, y: f.y, flip: f.flipK < 0, t: 0.18, max: 0.18 });
          if (f.roll.t <= 0) { f.vx = f.roll.vx * 0.2; f.vy = f.roll.vy * 0.2; f.roll = null; }
          f.x = Math.max(RADIUS, Math.min(ARENA_W - RADIUS, f.x)); f.y = Math.max(RADIUS + 20, Math.min(ARENA_H - RADIUS, f.y));
          continue;
        }
        // turn around smoothly instead of snapping
        const wantFlip = Math.cos(f.facing) > 0 ? -1 : 1;
        f.flipK += (wantFlip - f.flipK) * Math.min(1, dt * 14);
        if (f.mon.fainted) {
          const lying = f.faintT > 0;
          f.faintT = Math.max(0, f.faintT - dt); f.vx *= 0.8; f.vy *= 0.8;
          if (lying && f.faintT <= 0) this.recall(f);   // không có huấn luyện viên (Pokémon hoang dã) thì nằm lại đó
          continue;
        }
        if (f.dash) {
          const dash = f.dash, t = f === this.player ? this.enemy : this.player;
          // dashes curve slightly toward the target so a small sidestep doesn't fully dodge them
          if (!t.mon.fainted) {
            const cur = Math.atan2(dash.vy, dash.vx), sp = Math.hypot(dash.vx, dash.vy);
            let diff = Math.atan2(t.y - f.y, t.x - f.x) - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const turn = Math.max(-3 * dt, Math.min(3 * dt, diff));
            dash.vx = Math.cos(cur + turn) * sp; dash.vy = Math.sin(cur + turn) * sp;
          }
          f.x += dash.vx * dt; f.y += dash.vy * dt;
          f.facing = Math.atan2(dash.vy, dash.vx);
          dash.t -= dt;
          this.fx.dashTick(f, dash.move, dt);
          // lao qua chỗ trainer đối phương: lá chắn bật một lần mỗi cú lao, chỉ là hình ảnh
          if (!dash.shieldShown) dash.shieldShown = this.shieldTrainers(f.x, f.y, RADIUS, dash.move, f.side);
          if (!dash.hit && !t.mon.fainted && Math.hypot(t.x - f.x, t.y - f.y) < dash.reach && !this.solidBetween(f.x, f.y, t.x, t.y)) {
            dash.hit = true;
            if (dash.lunge) this.fx.swing(f, dash.move, Math.atan2(t.y - f.y, t.x - f.x), t.x, t.y, true);
            else this.fx.dashHit(f, t, dash.move);
            this.hit(f, t, dash.move);
            dash.t = 0;
          }
          if (dash.t <= 0) {
            if (dash.lunge && !dash.hit) this.fx.swing(f, dash.move, f.facing, f.x + Math.cos(f.facing) * dash.reach * 0.7, f.y + Math.sin(f.facing) * dash.reach * 0.7, false);
            if (f.dash === dash) f.dash = null;
            f.vx = dash.vx * 0.15; f.vy = dash.vy * 0.15;
          }
        } else {
          f.x += f.vx * dt; f.y += f.vy * dt;
          // Pokémon do AI lái (kể cả của người chơi khi tự đánh) giảm tốc dần; Hợp nhất thì vận tốc theo đúng cần điều khiển
          if (this.state !== 'fight' || !this.sides[f.side].bond) { const damping = f.grip < 1 ? ICE_DAMPING : 0.9; f.vx *= damping; f.vy *= damping; }
        }
        if (Math.abs(f.vx) > 5) f.facing = Math.atan2(f.vy, f.vx);
        f.x = Math.max(RADIUS, Math.min(ARENA_W - RADIUS, f.x));
        f.y = Math.max(RADIUS + 20, Math.min(ARENA_H - RADIUS, f.y));
      }
      this.applyTerrain();
      for (const o of this.obstacles) {
        if (o.hitT > 0) o.hitT = Math.max(0, o.hitT - dt);
        if (o.iceFrom) o.iceT += dt;
      }
      // keep fighters from overlapping
      const dx = this.enemy.x - this.player.x, dy = this.enemy.y - this.player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < RADIUS * 1.8 && !this.player.mon.fainted && !this.enemy.mon.fainted) {
        const push = (RADIUS * 1.8 - d) / 2;
        this.player.x -= (dx / d) * push; this.player.y -= (dy / d) * push;
        this.enemy.x += (dx / d) * push; this.enemy.y += (dy / d) * push;
      }

      this.updateProjectiles(dt);
      this.updateStrikes(dt);
      this.updateHazards(dt);
      this.ballCd = Math.max(0, this.ballCd - dt);
      this.updateWeather(dt);
    }

    // setter: Pokémon gọi thời tiết; cầm đá đúng loại (Damp Rock cho mưa, Heat Rock cho nắng...) thì thời tiết kéo dài hơn
    setWeather(kind, setter) {
      const hasRock = Boolean(setter && setter.mon.heldItem && setter.mon.heldItem.weatherRock === kind);
      this.weather = { kind, t: WEATHER_SECONDS * (hasRock ? WEATHER_ROCK_DURATION : 1), tickT: WEATHER_TICK_SECONDS };
      const rule = WEATHER_RULES[kind];
      this.floatText(ARENA_W / 2, ARENA_H / 2 - 40, rule.label, rule.color, 'big');
    }

    updateWeather(dt) {
      const weather = this.weather;
      if (!weather || this.state !== 'fight') return;
      weather.t -= dt;
      if (weather.t <= 0) { this.weather = null; return; }
      const rule = WEATHER_RULES[weather.kind];
      if (!rule.chipImmune) return;
      weather.tickT -= dt;
      if (weather.tickT > 0) return;
      weather.tickT = WEATHER_TICK_SECONDS;
      for (const f of [this.player, this.enemy]) {
        // Safety Goggles: không mất máu vì bão cát, mưa đá
        if (f.mon.fainted || f.summon || rule.chipImmune.some(type => f.mon.types.includes(type))) continue;
        if (f.mon.heldItem && f.mon.heldItem.weatherChipImmune) continue;
        const damage = Math.max(1, Math.floor(f.mon.maxHp * WEATHER_CHIP_RATIO));
        f.mon.hp = Math.max(0, f.mon.hp - damage);
        this.floatText(f.x + (Math.random() - 0.5) * 16, f.y - 30, `-${damage} ${rule.icon}`, rule.color);
        if (f.mon.fainted) this.onFaint(f);
      }
    }

    // Lệnh trong một bước của người điều khiển bên f: Hợp nhất thì đi theo cần điều khiển; chiêu bấm để dùng, giữ để gồng
    // (thả ra thì tung); còn lại là các nút. Trả về true khi trận vừa kết thúc vì bỏ chạy hay đầu hàng.
    applyCommand(f, cmd, dt) {
      const side = this.sides[f.side], taps = new Set(cmd.taps);
      const axis = f.stagger > 0 ? { x: 0, y: 0 } : cmd;
      if (!f.dash && side.bond) {
        f.vx += (axis.x * f.speed - f.vx) * Math.min(1, dt * 12 * f.grip);
        f.vy += (axis.y * f.speed - f.vy) * Math.min(1, dt * 12);
      }
      for (let i = 0; i < 4; i++) {
        const tapped = taps.has('move' + i);
        if (f.charge || !MOVES[f.mon.moves[i]]) continue;   // empty slot: nothing to use or charge
        // đang mệt thì chưa gồng được: lệnh vẫn được ghi nhận (Hợp nhất thì useMove tự từ chối như trước)
        if (cmd.held[i] && f.cd <= 0 && !f.roll && f.stagger <= 0 && !f.dash) f.charge = { i, t: 0, full: false };
        else if (tapped) this.orderMove(f, i, 0);
      }
      if (f.charge) {
        f.charge.t += dt;
        if (f.charge.t >= CHARGE_FULL + 0.15 && !f.charge.full) { f.charge.full = true; PG.Audio.sfx('shake'); }
        if (!cmd.held[f.charge.i]) {
          const lvl = Math.max(0, Math.min(1, (f.charge.t - 0.15) / CHARGE_FULL));
          const i = f.charge.i; f.charge = null;
          this.orderMove(f, i, lvl);
        }
      }
      if (!side.bond) this.followCommand(f);
      if (taps.has('bond')) this.toggleBond(f);
      if (taps.has('mega')) this.megaEvolve(f);
      // dodge roll, ultimate
      if (taps.has('dodge')) this.startRoll(f, axis.x, axis.y);
      if (taps.has('guard')) this.startGuard(f);
      if (taps.has('ult')) { if (!this.useUltimate(f) && f.meter < 100) this.floatText(f.x, f.y - 60, PG.t('Meter {percent}%', { percent: Math.floor(f.meter) }), '#aaa'); }
      if (taps.has('ball')) this.promptCatch();
      if (taps.has('switch')) this.promptSwitch(false);
      // đấu với bạn: đổi Pokémon theo lệnh vì máy bên kia không mở được bảng chọn của máy này
      if (Number.isInteger(cmd.switchTo)) this.switchTo(f.side, cmd.switchTo);
      if (taps.has('forfeit')) { this.forfeit(f.side); return true; }
      if (taps.has('run')) { this.run(); return true; }
      return false;
    }

    opponentOf(f) { return f === this.player ? this.enemy : this.player; }
    teamOf(side) { return side === 'player' ? this.party : this.enemies; }
    ownerName(side) { return side === 'player' ? (this.opts.playerName || PG.t('You')) : this.opts.gym ? this.opts.gym.leader : PG.t('Wild'); }
    // Góc nhìn của máy này: Pokémon của mình, của đối thủ, Hợp nhất của mình, kết quả của mình
    get me() { return this.localSide === 'player' ? this.player : this.enemy; }
    get foe() { return this.opponentOf(this.me); }
    get bond() { return this.sides[this.localSide].bond; }
    get localResult() {
      if (this.localSide === 'player') return this.result;
      return { win: 'lose', lose: 'win' }[this.result] || this.result;
    }
    // thời gian đã đánh, tính từ lúc hết màn mở đầu VS; đồng hồ HUD và luật hết giờ đọc từ đây
    get fightTime() { return Math.max(0, this.time - INTRO_TIME); }
    // số giây còn lại, null khi trận không giới hạn giờ (hoang dã)
    get timeLeft() { return this.timeLimit ? Math.max(0, this.timeLimit - this.fightTime) : null; }
    // hệ số sát thương của đấu sinh tử: 1 trước phần tư cuối, tăng đều tới SUDDEN_DEATH_MAX lúc hết giờ
    get suddenDeath() {
      if (!this.timeLimit) return 1;
      const progress = (this.fightTime / this.timeLimit - (1 - SUDDEN_DEATH_SHARE)) / SUDDEN_DEATH_SHARE;
      return 1 + (SUDDEN_DEATH_MAX - 1) * Math.min(1, Math.max(0, progress));
    }

    // ---------- vật cản rắn ----------
    // Vật cản rắn gần điểm đầu nhất chắn đoạn thẳng (ax, ay) → (bx, by), hoặc null.
    solidBetween(ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay, lengthSq = dx * dx + dy * dy || 1;
      let nearest = null, nearestT = Infinity;
      for (const o of this.obstacles) {
        if (!isSolid(o)) continue;
        // điểm trên đoạn thẳng gần tâm vật cản nhất
        const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / lengthSq));
        const gap = Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y);
        if (gap < o.r * SOLID_BLOCK_SHRINK && t < nearestT) { nearest = o; nearestT = t; }
      }
      return nearest;
    }

    // Điểm trên mép vật cản quay về phía (x, y): nơi cú đánh chạm vào.
    solidContactPoint(o, x, y) {
      const a = Math.atan2(y - o.y, x - o.x);
      return { x: o.x + Math.cos(a) * o.r, y: o.y + Math.sin(a) * o.r };
    }

    // Đòn vùng làm sứt mẻ mọi vật cản rắn mà nó phủ tới.
    hitObstaclesInRadius(x, y, radius, mv) {
      for (const o of this.obstacles) {
        if (isSolid(o) && Math.hypot(o.x - x, o.y - y) < radius + o.r * 0.5) this.hitObstacle(o, mv, o.x, o.y - o.r * 0.3);
      }
    }

    // Một đòn trúng vật cản. Chỉ sứt mẻ khi chiêu đủ mạnh hoặc thuộc hệ khắc chế vật cản đó; hết máu thì vỡ.
    hitObstacle(o, mv, x, y, scale = 1) {
      this.fx.obstacleHit(o, x, y);
      const rules = OBSTACLE_RULES[o.kind], weak = rules.weakTo.includes(mv.type);
      if (!o.maxHp || (!weak && mv.power < rules.minPower)) return;
      o.hp -= mv.power * scale * (weak ? WEAKNESS_MULT : 1);
      o.hitT = OBSTACLE_SHAKE_TIME;
      if (o.hp <= 0) this.breakObstacle(o);
    }

    breakObstacle(o) {
      this.obstacles = this.obstacles.filter(other => other !== o);
      if (o.rubble) this.debris.push(o);
      this.fx.obstacleBreak(o);
      PG.Audio.sfx('boom');
      this.floatText(o.x, o.y - o.r - 12, PG.t('Smashed!'), '#e8dcc0', 'big');
    }

    // Stage terrain: boulders block fighters; pools and tall grass change speed by type.
    applyTerrain() {
      for (const f of [this.player, this.enemy]) {
        let mult = 1, grip = 1;
        for (const o of this.obstacles) {
          const d = Math.hypot(f.x - o.x, f.y - o.y);
          if (isSolid(o)) {
            const min = o.r + RADIUS * 0.8;
            if (d < min) {
              const a = Math.atan2(f.y - o.y, f.x - o.x);
              f.x = o.x + Math.cos(a) * min; f.y = o.y + Math.sin(a) * min;
              if (f.dash) {
                // lao (hoặc nhảy vào đánh) đâm sầm vào đá: đá nhận đòn đó, cú lao dừng lại
                if (!f.dash.hit) {
                  f.dash.hit = true;
                  const contact = this.solidContactPoint(o, f.x, f.y);
                  this.hitObstacle(o, f.dash.move, contact.x, contact.y);
                }
                f.dash.t = 0;
              }
            }
          } else if (o.kind === 'pool' ? insidePool(o, f.x, f.y) : d < o.r) {
            // mặt nước đã đóng băng không làm chậm nhưng trơn trượt; cỏ đã cháy thành tro thì như nền thường
            if (o.kind === 'pool' && o.frozen) { grip = ICE_GRIP; continue; }
            if (o.kind === 'grass' && o.burnt) continue;
            const types = f.mon.types;
            if (o.kind === 'pool') mult = types.includes('water') ? 1.15 : types.includes('flying') ? 1 : 0.7;
            if (o.kind === 'grass') mult = types.includes('grass') || types.includes('bug') ? 1.15 : 0.85;
            // splashes and flying blades while moving through it
            if (Math.hypot(f.vx, f.vy) > 60 && Math.random() < 0.18) {
              if (o.kind === 'pool') this.fx.splash(f.x, f.y + 22);
              else this.fx.leaves(f.x, f.y + 18);
            }
          }
        }
        f.terrain = mult;
        f.grip = grip;
      }
    }

    // ---------- vật lý môi trường ----------
    // Chiêu mv phủ vùng tròn (x, y, radius) gây phản ứng với nước, băng, cỏ và vùng lửa trong đó.
    // owner: bên ra chiêu (vùng lửa / điện chỉ hại bên kia, như hazard). touched: địa hình đạn đã chạm (mỗi thứ một lần).
    applyElement(mv, x, y, radius, owner, touched) {
      for (const o of this.obstacles) {
        if ((o.kind !== 'pool' && o.kind !== 'grass') || Math.hypot(o.x - x, o.y - y) > radius + o.r) continue;
        if (touched) { if (touched.has(o)) continue; touched.add(o); }
        if (o.kind === 'pool') this.reactPool(o, mv, x, y, owner);
        else this.reactGrass(o, mv, owner);
      }
      if (mv.type === 'water' || mv.type === 'ice') this.douseFire(x, y, radius);
    }

    reactPool(o, mv, x, y, owner) {
      if (!o.frozen) {
        if (mv.type === 'ice') {
          o.frozen = true; o.iceT = 0; o.iceFrom = { x, y };
          // băng không dẫn điện: mặt nước đang nhiễm điện thì hết điện
          this.hazards = this.hazards.filter(z => !(z.kind === 'electric' && Math.hypot(z.x - o.x, z.y - o.y) < o.r));
          this.fx.terrainFreeze(o);
          PG.Audio.sfx('clash');
          this.floatText(o.x, o.y - 24, PG.t('Frozen!'), '#bfefff');
        } else if (mv.type === 'electric') {
          const zone = this.addHazard(o.x, o.y, { hazard: Object.assign({ r: o.r }, WATER_SHOCK) }, owner);
          zone.pool = o;   // điện chạy khắp mặt nước, theo đúng đường bờ
          this.fx.terrainShock(o);
        } else if (mv.type === 'fire') {
          this.fx.terrainSteam(x, y, RADIUS);
        }
        return;
      }
      const melts = mv.type === 'fire';
      const shatters = ICE_BREAKER_TYPES.includes(mv.type) && mv.power >= HEAVY_POWER;
      if (!melts && !shatters) return;
      o.frozen = false; o.iceT = 0;
      if (melts) { this.fx.terrainMelt(o); PG.Audio.sfx('burn'); this.floatText(o.x, o.y - 24, PG.t('Melted!'), '#9fd8ff'); }
      else { this.fx.terrainShatter(o); PG.Audio.sfx('boom'); this.floatText(o.x, o.y - 24, PG.t('Shattered!'), '#dff6ff', 'big'); }
    }

    reactGrass(o, mv, owner) {
      if (mv.type !== 'fire' || o.burnt) return;
      o.burnt = true;
      this.addHazard(o.x, o.y, { hazard: Object.assign({ r: o.r * 0.9 }, GRASS_FIRE) }, owner);
      this.fx.terrainIgnite(o);
      PG.Audio.sfx('burn');
      this.floatText(o.x, o.y - 24, PG.t('Ablaze!'), '#ff9d2e');
    }

    // Nước / băng dập tắt các vùng lửa mà nó phủ tới, bốc hơi nước.
    douseFire(x, y, radius) {
      const doused = this.hazards.filter(z => z.kind === 'fire' && Math.hypot(z.x - x, z.y - y) < z.r + radius);
      if (!doused.length) return;
      this.hazards = this.hazards.filter(z => !doused.includes(z));
      for (const z of doused) this.fx.terrainSteam(z.x, z.y, z.r);
    }

    updateProjectiles(dt) {
      for (const pr of this.projectiles) {
        const target = pr.owner === this.player ? this.enemy : this.player;
        if (pr.homing && !target.mon.fainted) {
          const want = Math.atan2(target.y - pr.y, target.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          let diff = want - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turn = Math.max(-2.2 * dt, Math.min(2.2 * dt, diff));
          const sp = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(cur + turn) * sp; pr.vy = Math.sin(cur + turn) * sp;
        }
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        pr.dist += Math.hypot(pr.vx, pr.vy) * dt;
        // đạn bay ngang mặt nước / bãi cỏ cũng gây phản ứng (Ice Beam đóng băng hồ trên đường bay)
        this.applyElement(pr.move, pr.x, pr.y, pr.size, pr.owner, pr.touched);
        pr.life -= dt;
        this.fx.projectileTick(pr, dt);
        // a dashing Pokémon slips through projectiles
        // boulders stop projectiles
        const rock = this.obstacles.find(o => isSolid(o) && Math.hypot(o.x - pr.x, o.y - pr.y) < o.r + pr.size * 0.5);
        if (rock) {
          pr.life = 0;
          this.hitObstacle(rock, pr.move, pr.x, pr.y, pr.powerScale * falloff(pr.dist));
          continue;
        }
        if (!target.mon.fainted && !target.dash && !target.roll && Math.hypot(target.x - pr.x, target.y - pr.y) < RADIUS + pr.size) {
          this.hit(pr.owner, target, pr.move, pr.powerScale * falloff(pr.dist));
          if (pr.move.hazard) this.addHazard(target.x, target.y + 12, pr.move, pr.owner);
          pr.life = 0;
        }
        // Chỉ chặn đạn đã bay quá mục tiêu, để lá chắn không bao giờ đỡ đòn thay cho Pokémon đứng sát trainer.
        const hasPassedTarget = (target.x - pr.x) * pr.vx + (target.y - pr.y) * pr.vy < 0;
        if (pr.life > 0 && hasPassedTarget && this.shieldTrainers(pr.x, pr.y, pr.size, pr.move)) pr.life = 0;
        if (pr.x < -50 || pr.y < -50 || pr.x > ARENA_W + 50 || pr.y > ARENA_H + 50) pr.life = 0;
      }
      this.resolveClashes();
      this.projectiles = this.projectiles.filter(p => p.life > 0);
    }

    // Chiêu (vòng tròn x, y, radius) chạm lá chắn của trainer nào thì lá chắn đó bật lên. Trả về true nếu có lá chắn bị chạm.
    // ownerSide: bỏ qua trainer phe này (đòn cận chiến xuất phát sát trainer nhà mình)
    shieldTrainers(x, y, radius, mv, ownerSide) {
      let isBlocked = false;
      for (const tr of [this.trainers.player, this.trainers.enemy]) {
        if (!tr || tr.side === ownerSide) continue;
        const shield = { x: tr.x, y: tr.y - TRAINER_SHIELD_LIFT, r: TRAINER_SHIELD_RADIUS };
        if (Math.hypot(x - shield.x, y - shield.y) > shield.r + radius) continue;
        this.fx.trainerShield(tr.side, shield, x, y, mv.type);
        isBlocked = true;
      }
      if (isBlocked) PG.Audio.sfx('shield');
      return isBlocked;
    }

    // Opposing projectiles that meet in mid-air clash: the type that beats the other survives
    // (weakened) and keeps flying; an even match explodes and both are cancelled.
    resolveClashes() {
      const list = this.projectiles;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.life <= 0) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (b.life <= 0 || b.owner === a.owner) continue;
          if (Math.hypot(a.x - b.x, a.y - b.y) > a.size + b.size) continue;
          const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
          const w = clashWinner(a.move, a.powerScale, b.move, b.powerScale);
          if (w) {
            const [win, lose] = w === 'a' ? [a, b] : [b, a];
            lose.life = 0;
            win.powerScale *= 0.75;
            this.fx.clash(x, y, win.move, lose.move, false);
            PG.Audio.sfx('hit', 1, false);
            this.floatText(x, y - 24, PG.t('{move} wins!', { move: win.move.name }), PG.TYPES[win.move.type].color);
            if (lose === a) break;
          } else {
            a.life = 0; b.life = 0;
            this.fx.clash(x, y, a.move, b.move, true);
            PG.Audio.sfx('clash');
            this.floatText(x, y - 24, PG.t('BOOM!'), '#ffd84a', 'big');
            break;
          }
        }
      }
    }

    // ---------- hazard zones ----------
    addHazard(x, y, mv, owner) {
      const h = mv.hazard;
      // lửa rơi xuống mặt nước (chưa đóng băng) thì tắt ngay, chỉ bốc hơi
      if (h.kind === 'fire' && this.obstacles.some(o => o.kind === 'pool' && !o.frozen && insidePool(o, x, y))) {
        this.fx.terrainSteam(x, y, h.r);
        return;
      }
      // overlapping zones of the same kind merge instead of stacking damage
      const near = this.hazards.find(z => z.kind === h.kind && z.side === owner.side && Math.hypot(z.x - x, z.y - y) < z.r);
      if (near) { near.t = Math.max(near.t, h.dur); return near; }
      const zone = { x, y, r: h.r, kind: h.kind, pct: h.pct, t: h.dur, max: h.dur, tick: 0.5, side: owner.side, seed: Math.random() * 10 };
      this.hazards.push(zone);
      return zone;
    }

    updateHazards(dt) {
      for (const z of this.hazards) {
        z.t -= dt; z.tick -= dt;
        if (z.tick > 0) continue;
        z.tick = 0.5;
        const victim = z.side === 'player' ? this.enemy : this.player;
        if (!victim || victim.mon.fainted || victim.dash) continue;
        if (victim.mon.types.includes(z.kind)) continue; // Poison / Fire types shrug it off
        if (victim.mon.heldItem && victim.mon.heldItem.hazardImmune) continue;   // Heavy-Duty Boots: không dính vùng nguy hiểm
        if (z.kind === 'electric' && victim.mon.types.includes('ground')) continue;   // hệ Đất không bị điện giật
        if (z.pool ? !insidePool(z.pool, victim.x, victim.y) : Math.hypot(victim.x - z.x, victim.y - z.y) > z.r + RADIUS * 0.4) continue;
        const dmg = Math.max(1, Math.round(victim.mon.maxHp * z.pct));
        victim.mon.hp = Math.max(0, victim.mon.hp - dmg);
        victim.flash = 0.08;
        const look = HAZARD_LOOK[z.kind];
        PG.Audio.sfx(look.sfx);
        this.floatText(victim.x + (Math.random() - 0.5) * 16, victim.y - 30, `-${dmg} ${look.icon}`, look.color);
        this.fx.statusFx(victim.x, victim.y + 10, z.kind);
        if (HAZARD_STATUS[z.kind] && this.rng() < HAZARD_STATUS_CHANCE) this.inflictStatus(victim, HAZARD_STATUS[z.kind]);
        if (victim.mon.fainted) this.onFaint(victim);
      }
      this.hazards = this.hazards.filter(z => z.t > 0);
    }

    drawHazards(ctx) {
      for (const z of this.hazards) {
        const fade = Math.min(1, z.t / 0.5, (z.max - z.t) / 0.2 + 0.2);
        const t = this.time;
        ctx.save();
        ctx.globalAlpha = fade;
        if (z.kind === 'poison') {
          const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
          g.addColorStop(0, 'rgba(120,40,140,0.75)'); g.addColorStop(0.7, 'rgba(160,64,160,0.55)'); g.addColorStop(1, 'rgba(160,64,160,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(220,130,230,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 20;
          ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * 0.92, z.r * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          // popping bubbles
          for (let i = 0; i < 6; i++) {
            const k = (t * 0.9 + i / 6 + z.seed) % 1, a = i * 2.4 + z.seed;
            const bx = z.x + Math.cos(a) * z.r * 0.55, by = z.y + Math.sin(a) * z.r * 0.3;
            ctx.strokeStyle = `rgba(230,160,240,${1 - k})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(bx, by - k * 6, 2 + k * 5, 0, Math.PI * 2); ctx.stroke();
          }
        } else if (z.kind === 'electric') {
          // mặt nước nhiễm điện: ánh vàng chập chờn và các tia điện ngắn chạy trên mặt nước
          if (z.pool) { tracePool(ctx, z.pool); ctx.clip(); }
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r * 1.3);
          g.addColorStop(0, `rgba(255,240,120,${0.22 + 0.12 * Math.sin(t * 31)})`); g.addColorStop(1, 'rgba(255,240,120,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * 1.3, z.r, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,250,180,0.9)'; ctx.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            if (Math.sin(t * 23 + i * 1.7 + z.seed) < 0) continue;   // mỗi tia lúc có lúc tắt
            const a = Math.random() * Math.PI * 2, len = z.r * (0.4 + Math.random() * 0.5);
            let x = z.x + Math.cos(a) * z.r * 0.3, y = z.y + Math.sin(a) * z.r * 0.2;
            ctx.beginPath(); ctx.moveTo(x, y);
            for (let k = 1; k <= 4; k++) { x += Math.cos(a) * len / 4 + (Math.random() - 0.5) * 10; y += Math.sin(a) * len * 0.6 / 4 + (Math.random() - 0.5) * 8; ctx.lineTo(x, y); }
            ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        } else {
          const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
          g.addColorStop(0, 'rgba(60,20,10,0.55)'); g.addColorStop(1, 'rgba(60,20,10,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 + z.seed, rr = z.r * (0.35 + ((i * 37) % 10) / 16);
            const fx2 = z.x + Math.cos(a) * rr * 0.8, fy = z.y + Math.sin(a) * rr * 0.5;
            const fl = 0.8 + Math.sin(t * 14 + i * 3) * 0.25;
            ctx.fillStyle = 'rgba(255,120,30,0.75)';
            ctx.beginPath(); ctx.moveTo(fx2 - 6, fy); ctx.quadraticCurveTo(fx2, fy - 22 * fl, fx2 + 6, fy); ctx.fill();
            ctx.fillStyle = 'rgba(255,220,90,0.8)';
            ctx.beginPath(); ctx.moveTo(fx2 - 3, fy); ctx.quadraticCurveTo(fx2, fy - 12 * fl, fx2 + 3, fy); ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();
      }
    }

    updateStrikes(dt) {
      for (const s of this.strikes) {
        s.t -= dt;
        if (s.t <= 0) {
          const target = s.owner === this.player ? this.enemy : this.player;
          this.fx.strikeLand(s);
          this.shieldTrainers(s.x, s.y, s.r, s.move);
          if (s.move.power >= 90) PG.Audio.sfx('boom');
          if (s.move.hazard) this.addHazard(s.x, s.y, s.move, s.owner);
          const shielded = this.solidBetween(s.x, s.y, target.x, target.y);
          this.hitObstaclesInRadius(s.x, s.y, s.r, s.move);
          this.applyElement(s.move, s.x, s.y, s.r, s.owner, null);
          if (Math.hypot(target.x - s.x, target.y - s.y) < s.r + RADIUS * 0.5 && !shielded) this.hit(s.owner, target, s.move);
        }
      }
      this.strikes = this.strikes.filter(s => s.t > 0);
    }

    updateFx(dt) {
      for (const t of this.texts) {
        t.t -= dt;
        if (t.style !== 'dmg' && t.style !== 'dmgBig') t.y -= 30 * dt;   // số sát thương bay lên theo cách riêng lúc vẽ
      }
      this.texts = this.texts.filter(t => t.t > 0);
    }

    // ---------- AI ----------
    // e: Pokémon do AI lái, p: đối thủ của nó. isPartner: Pokémon của người chơi ở chế độ tự đánh — dùng chung phần né
    // và di chuyển, nhưng chỉ tung chiêu theo lệnh (followCommand), không tự chọn chiêu, gồng hay tung tuyệt chiêu.
    updateAI(dt, e, p, ai, skill, isPartner) {
      if (e.dash || e.roll || e.stagger > 0) return;
      const dist = Math.hypot(p.x - e.x, p.y - e.y);
      const toP = Math.atan2(p.y - e.y, p.x - e.x);
      const smart = skill >= 0.5; // gym leaders, tournament trainers, legendaries

      // ---------- reflexes: dodge roll ----------
      ai.reactT = Math.max(0, (ai.reactT || 0) - dt);
      ai.rollHeat = Math.max(0, (ai.rollHeat || 0) - dt / 3);   // recent rolls, wearing off over ~3s
      if (smart && ai.reactT <= 0) {
        let threat = null;
        for (const pr of this.projectiles) {
          if (pr.owner === e) continue;
          const sp = Math.hypot(pr.vx, pr.vy) || 1, rx = e.x - pr.x, ry = e.y - pr.y;
          const along = (rx * pr.vx + ry * pr.vy) / sp, perp = (rx * pr.vy - ry * pr.vx) / sp;
          if (along > 0 && along < 170 && Math.abs(perp) < RADIUS + pr.size + 6) threat = { kind: 'shot', power: pr.move ? pr.move.power : 60, dx: -pr.vy / sp * Math.sign(perp || 1), dy: pr.vx / sp * Math.sign(perp || 1) };
        }
        for (const st of this.strikes) {
          if (st.owner === e) continue;
          if (Math.hypot(e.x - st.x, e.y - st.y) < st.r + RADIUS && st.t < 0.32) threat = { kind: 'strike', power: st.move.power, ult: st.move.ult, dx: e.x - st.x, dy: e.y - st.y };
        }
        if (p.dash && dist < 170) threat = { kind: 'dash', power: p.dash.move ? p.dash.move.power : 60, dx: -Math.sin(toP), dy: Math.cos(toP) };
        if (threat) {
          ai.reactT = 0.25;
          // Rolling costs tiredness, so good trainers only spend it on hits worth avoiding: big moves and
          // ultimates, rarely weak pokes, almost never twice in a row, and not when already exhausted.
          const worth = threat.ult ? 1 : Math.min(1, Math.max(0.15, ((threat.power || 60) - 30) / 70));
          const tooTired = e.cd > moveCooldown(e.mon) * (1 - CONFIG.DODGE_TIREDNESS);   // startRoll would refuse anyway
          const chance = skill * 0.9 * worth / (1 + ai.rollHeat * 3);
          if (!tooTired && e.rollCd <= 0 && this.rng() < chance && this.startRoll(e, threat.dx, threat.dy)) ai.rollHeat += 1;
          else if (!isPartner && e.cd <= 0) {
            // không lăn né thì che bằng Protect nếu có (useMove tự bỏ qua khi Protect chưa chờ xong)
            const slot = e.mon.moves.findIndex(id => MOVES[id].kind === 'protect');
            if (slot >= 0 && this.rng() < worth) this.useMove(e, slot);
          }
        }
      }
      if (e.roll) return;

      // ---------- ultimate: fire it when you are tired, stunned or cornered ----------
      if (!isPartner && e.meter >= 100 && !p.roll && e.cd <= 0 && (p.cd > 0.4 || p.stagger > 0 || this.rng() < 0.01 + skill * 0.01)) {
        if (this.useUltimate(e)) return;
      }

      // ---------- charging a move ---------- (người chơi tự gồng bằng nút, AI không thả hộ)
      if (e.charge && !isPartner) {
        e.charge.t += dt;
        if (e.charge.t >= e.charge.hold || dist < 110) {
          const lvl = Math.max(0, Math.min(1, (e.charge.t - 0.15) / CHARGE_FULL)), i = e.charge.i;
          e.charge = null;
          this.useMove(e, i, lvl);
        }
      }

      const moves = e.mon.moves.map(id => MOVES[id]);
      const hasRanged = moves.some(m => ['projectile', 'strike'].includes(m.kind) && m.power > 0);
      const hasMelee = moves.some(m => ['melee', 'dash', 'area'].includes(m.kind) && m.power > 0);
      const punish = smart && (p.cd > 0.5 || p.stagger > 0);
      let preferred = hasRanged && (!hasMelee || e.mon.hp < e.mon.maxHp * 0.4) ? 260 : 90;
      if (punish) preferred = hasMelee ? 70 : 200;           // move in for the punish
      else if (smart && e.cd > 0.6 && !e.brawler) preferred = Math.max(preferred, 230); // back off while tired
      const command = isPartner && e.command && MOVES[e.mon.moves[e.command.i]];
      if (command && ['melee', 'dash', 'area'].includes(command.kind)) preferred = PARTNER_CLOSE_IN;

      let mx = 0, my = 0;
      // approach / keep distance
      if (dist > preferred + 40) { mx += Math.cos(toP); my += Math.sin(toP); }
      else if (dist < preferred - 40) { mx -= Math.cos(toP); my -= Math.sin(toP); }
      // strafe around the player
      ai.strafeT -= dt;
      if (ai.strafeT <= 0) { ai.strafe = this.rng() < 0.5 ? -1 : 1; ai.strafeT = 1 + this.rng() * 2; }
      mx += Math.cos(toP + Math.PI / 2) * ai.strafe * 0.6;
      my += Math.sin(toP + Math.PI / 2) * ai.strafe * 0.6;

      // dodge incoming projectiles and telegraphed strikes (better AI dodges more reliably)
      for (const pr of this.projectiles) {
        if (pr.owner === e) continue;
        const rx = e.x - pr.x, ry = e.y - pr.y;
        const sp = Math.hypot(pr.vx, pr.vy) || 1;
        const along = (rx * pr.vx + ry * pr.vy) / sp;
        if (along <= 0 || along > 260) continue;
        const perp = (rx * pr.vy - ry * pr.vx) / sp;
        if (Math.abs(perp) < RADIUS + pr.size + 15 && this.rng() < skill + 0.2) {
          const side = perp >= 0 ? 1 : -1;
          mx += (pr.vy / sp) * side * 2.5; my += (-pr.vx / sp) * side * 2.5;
        }
      }
      for (const s of this.strikes) {
        if (s.owner === e) continue;
        const d = Math.hypot(e.x - s.x, e.y - s.y);
        if (d < s.r + RADIUS && s.t < s.max * (0.4 + skill * 0.6)) {
          const a = Math.atan2(e.y - s.y, e.x - s.x);
          mx += Math.cos(a) * 3; my += Math.sin(a) * 3;
        }
      }
      // step out of the player's poison pools / burning ground
      for (const z of this.hazards) {
        if (z.side === e.side) continue;
        const d = Math.hypot(e.x - z.x, e.y - z.y);
        if (d < z.r + RADIUS * 0.6) { const a = Math.atan2(e.y - z.y, e.x - z.x); mx += Math.cos(a) * 2.5; my += Math.sin(a) * 2.5; }
      }
      // avoid walls
      if (e.x < 80) mx += 1; if (e.x > ARENA_W - 80) mx -= 1;
      if (e.y < 100) my += 1; if (e.y > ARENA_H - 80) my -= 1;

      const ml = Math.hypot(mx, my);
      const spd = e.speed * (0.75 + skill * 0.25);
      if (ml > 0.1) {
        e.vx += ((mx / ml) * spd - e.vx) * Math.min(1, dt * 8 * e.grip);
        e.vy += ((my / ml) * spd - e.vy) * Math.min(1, dt * 8);
      }

      // attack decisions
      if (isPartner || e.charge) return;
      if (e.cd > 0) { ai.think = (punish ? 0.02 : 0.15) + (1 - skill) * 0.6 * this.rng(); return; }
      ai.think -= dt;
      if (ai.think > 0) return;
      const [best, bestScore] = this.chooseMove(e, p, dist, skill);
      if (this.outOfPP(e.mon, e)) { if (dist < 200) this.useMove(e, 0); else ai.think = 0.25; return; } // Struggle
      if (best >= 0 && bestScore > 4) {
        const m = MOVES[e.mon.moves[best]];
        // smart trainers charge strong attacks when you are far away or too tired to punish them
        if (smart && !e.charge && m.power >= 60 && (dist > 260 || p.cd > 0.8) && this.rng() < skill * 0.7) {
          e.charge = { i: best, t: 0, hold: 0.35 + skill * 0.7 };
          this.rememberMove(e.mon.moves[best]);
          return;
        }
        if (!e.charge && this.useMove(e, best)) this.rememberMove(e.mon.moves[best]);
        if (punish) ai.think = 0.05;
      } else ai.think = 0.25;
    }

    // Pick the enemy's next move: [index, score] (-1 when nothing is worth using).
    // Moves are scored by power, type match-up, STAB and range, then the pick is a weighted draw among the
    // good options, so even top trainers mix it up instead of spamming their single strongest move.
    // Repeating the last move (and the same style: contact vs. ranged) is discouraged.
    chooseMove(e, p, dist, skill) {
      const ai = this.ai, recent = ai.recent || [], pp = this.ppOf(e.mon);
      const lastKind = recent.length ? MOVES[recent[recent.length - 1]].kind : null;
      const contact = (k) => k === 'melee' || k === 'dash';
      const opts = [];
      e.mon.moves.forEach((id, i) => {
        if (pp[id] <= 0 || this.moveLocked(e, id)) return;
        const m = MOVES[id];
        let score;
        if (m.kind === 'heal') score = e.mon.hp < e.mon.maxHp * 0.45 ? 120 : 0;
        else if (m.kind === 'protect') score = 0;   // chỉ dùng khi có đòn sắp trúng (updateAI)
        else if (m.kind === 'weather') score = this.weather && this.weather.kind === m.weather ? 0 : weatherHelps(m.weather, e, p) ? 30 : 3;
        else if (m.kind === 'buff') score = Object.entries(m.boosts).some(([stat, n]) => n > 0 && e.stages[stat] < 2) && dist > 200 ? 35 : 5;
        else if (m.kind === 'debuff') score = Object.keys(m.boosts).some(stat => p.stages[stat] > -2) ? 25 : 3;
        // Splash không sức mạnh, không trạng thái: phải xét trước nhánh chiêu trạng thái, nếu không AI báo lỗi mỗi khung hình và trận bị đơ
        else if (m.kind === 'none') score = 1;
        else if (!m.power) score = statusWouldLand(m, p) ? 30 : 2;
        else {
          const eff = PG.effectiveness(m.type, p.mon.types);
          const stab = e.mon.types.includes(m.type) ? 1.5 : 1;
          score = m.power * eff * stab * (m.count ? 1.2 : 1) / Math.sqrt(m.recharge || 1);
          if (!isMoveInRange(m, dist)) score *= 0.05;
          if (lastKind && m.power > 0 && contact(m.kind) !== contact(lastKind)) score *= 1.15;   // switch styles
        }
        // don't repeat yourself: the last move is less attractive, a third time in a row much less
        const n = recent.length;
        if (n && recent[n - 1] === id) score *= n >= 2 && recent[n - 2] === id ? 0.25 : 0.55;
        else if (n >= 2 && recent[n - 2] === id) score *= 0.8;
        score *= 0.85 + this.rng() * 0.3;
        opts.push({ i, score });
      });
      if (!opts.length) return [-1, 0];
      const top = Math.max(...opts.map(o => o.score));
      // weighted draw among moves close to the best (sharper trainers keep the cut-off tighter)
      const pool = opts.filter(o => o.score >= top * (0.35 + skill * 0.25) && o.score > 4);
      if (!pool.length) return [-1, top];
      let r = this.rng() * pool.reduce((a, o) => a + o.score, 0);
      for (const o of pool) { r -= o.score; if (r <= 0) return [o.i, o.score]; }
      return [pool[0].i, pool[0].score];
    }

    rememberMove(id) {
      const ai = this.ai;
      (ai.recent = ai.recent || []).push(id);
      if (ai.recent.length > 3) ai.recent.shift();
    }

    // ---------- rendering ----------
    drawWorld(ctx, vw, vh, L) {
      const fx = this.fx;
      ctx.fillStyle = fx.arena.out;
      ctx.fillRect(0, 0, vw, vh);
      ctx.save();
      ctx.translate(L.x, L.y);
      ctx.scale(L.scale, L.scale);

      // ground layer: arena, marks, telegraphs
      fx.drawArena(ctx);
      fx.drawDecals(ctx);
      this.drawTerrain(ctx, false);
      for (const s of this.strikes) fx.drawStrikeGround(ctx, s);
      this.drawHazards(ctx);
      this.atmosphere.drawGround(ctx);
      fx.drawGhosts(ctx);

      this.drawTerrain(ctx, true);
      this.drawTrainers(ctx);
      // đạn của Pokémon nào vẽ ngay trước thân nó: thân che chỗ tia phát ra nên trông như phóng ra từ mặt, không che đầu.
      // Xen theo thứ tự đứng trước sau như thân, nên ai đứng trước vẫn che đạn của người đứng sau
      for (const f of [this.player, this.enemy].sort((a, b) => a.y - b.y)) {
        for (const pr of this.projectiles) if (pr.owner === f) fx.drawProjectile(ctx, pr);
        this.drawFighter(ctx, f);
      }
      this.drawSummons(ctx);

      // air layer: attacks, particles
      for (const pr of this.projectiles) if (pr.owner !== this.player && pr.owner !== this.enemy) fx.drawProjectile(ctx, pr);
      for (const s of this.strikes) fx.drawStrikeAir(ctx, s);
      fx.drawAnims(ctx);
      fx.drawParticles(ctx);
      this.atmosphere.drawAir(ctx, this.lightSources());

      fx.drawFlash(ctx);
      ctx.restore();
    }

    // Floating labels (big, chunky and outlined, like an arcade fighter) and damage numbers (pixelmon-battle's pixel digits).
    drawTexts(ctx) {
      for (const t of this.texts) {
        if (t.style === 'dmg' || t.style === 'dmgBig') { this.drawDamageText(ctx, t); continue; }
        const age = 1.1 - t.t;
        const pop = t.style && age < 0.14 ? 1.9 - (age / 0.14) * 0.9 : 1;
        const px = t.style === 'big' ? 34 : t.style === 'dmg' ? 26 : 17;
        ctx.save();
        ctx.translate(t.x, t.y); ctx.scale(pop, pop);
        // nhãn thường dùng font pixel của giao diện (đã tải sẵn), không in đậm vì nét pixel in đậm giả bị nhoè
        ctx.font = t.style ? `900 ${px}px "Arial Black", Impact, system-ui, sans-serif` : `${px}px "Jersey 10", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = t.style ? 6 : 4;
        ctx.strokeStyle = t.style ? '#2a1640' : 'rgba(0,0,0,0.75)';
        ctx.globalAlpha = Math.min(1, t.t * 2);
        if (t.style) { ctx.fillStyle = '#2a1640'; ctx.fillText(t.text, 2, 3); }   // hard drop shadow
        ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
    }

    // Số sát thương như pixelmon-battle: bật ra từ 0,6 lần cỡ (hơi vượt rồi về 1), bay lên chậm dần, mờ đi ở 1/4 cuối đời
    drawDamageText(ctx, t) {
      const big = t.style === 'dmgBig', age = t.life - t.t, k = age / t.life;
      const popK = Math.min(1, age / DAMAGE_POP_TIME), pop = 1 - (1 - popK) ** 3 + (1 - popK) * 0.6;
      ctx.save();
      ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      ctx.translate(t.x, t.y - DAMAGE_TEXT_RISE * Math.sqrt(k)); ctx.scale(pop, pop);
      ctx.font = `${big ? 32 : 24}px ${PIXEL_FONT}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round'; ctx.miterLimit = 2; ctx.lineWidth = 7; ctx.strokeStyle = '#120c10';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color || (big ? '#fff3b0' : '#ffffff');
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }

    // Where the field sits on screen.
    // Camera phóng to (cam.z > 1) thì điểm nhìn trượt từ giữa sân về giữa hai Pokémon, khung nhìn giữ trong sân
    // để không lộ khoảng trống ngoài sân. cam.z = 1 thì đúng bố cục toàn sân như cũ.
    layout(vw, vh) {
      const cam = this.cam, k = (cam.z - 1) / (CAM_ZOOM - 1);
      const scale = Math.min(vw / ARENA_W, (vh - 10) / ARENA_H) * cam.z;
      const midY = ARENA_H / 2;   // giữa sân: tâm khung hình lúc nhìn toàn sân
      // khung rộng hơn sân thì đặt giữa, hẹp hơn thì cho trượt nhưng không ra quá mép
      const keepInside = (c, half, lo, hi) => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, c)));
      const cx = keepInside(ARENA_W / 2 + (cam.x - ARENA_W / 2) * k, vw / 2 / scale, 0, ARENA_W);
      const cy = keepInside(midY + (cam.y - midY) * k, vh / 2 / scale, 0, ARENA_H);
      const [sx, sy] = calmCamera ? [0, 0] : this.fx.shakeOffset();
      // HUD che phía trên và dưới (UI đo hudInsets). Cả sân lọt khoảng trống giữa hai phần đó (cầm dọc) thì đặt
      // giữa khoảng trống, không thì giữa màn hình như cũ (nằm ngang, máy tính: HUD đè lên sân)
      const ins = this.hudInsets, fullH = ARENA_H * scale / cam.z;
      const screenMidY = ins && fullH <= vh - ins.top - ins.bottom ? (ins.top + vh - ins.bottom) / 2 : vh / 2;
      return { scale, x: vw / 2 - (cx - sx) * scale, y: screenMidY - (cy - sy) * scale };
    }

    // Battles are drawn in two passes: the world (arena, Pokémon, effects) on a pixel grid and
    // scaled up with hard pixel edges for a pixel-art look, then text (HP bars, damage numbers,
    // cut-ins) sharp on top. P toggles the pixel look.
    draw(ctx, vw, vh) {
      const L = this.layout(vw, vh);
      // một ô lưới = một điểm ảnh sprite Gen 5 (1 đơn vị sân): lưới thô hơn sẽ bỏ mất điểm ảnh làm Pokémon nhoè.
      // Không nhỏ hơn một điểm ảnh của canvas, kẻo vẽ thừa
      const P = PG.battlePixel() ? Math.max(L.scale, 1 / ctx.getTransform().a) : 0;
      this.tagQueue = [];
      if (P > 0) {
        const W = Math.ceil(vw / P), H = Math.ceil(vh / P);
        const c = this.pixCanvas || (this.pixCanvas = document.createElement('canvas'));
        if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
        const g = c.getContext('2d');
        g.setTransform(1 / P, 0, 0, 1 / P, 0, 0);
        this.drawWorld(g, vw, vh, L);
        ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, W * P, H * P); ctx.restore();
      } else this.drawWorld(ctx, vw, vh, L);
      ctx.save();
      ctx.translate(L.x, L.y); ctx.scale(L.scale, L.scale);
      for (const [f, hop] of this.tagQueue) this.drawTag(ctx, f, hop);
      this.drawTexts(ctx);
      ctx.restore();
      this.drawTrainerCalls(ctx, L, vw);
      this.drawAtmosphereBadge(ctx, L, vw);

      if (this.cinematic) this.drawCinematic(ctx, vw, vh);
    }

    // Màn cắt cảnh tuyệt chiêu: cận cảnh Pokémon trên nền theo màu hệ của chiêu.
    drawCinematic(ctx, vw, vh) {
      const c = this.cinematic, k = 1 - c.t / c.max;
      const ease = Math.min(1, k / 0.18), out = Math.min(1, c.t / 0.2);
      const left = c.by.side === 'player';
      ctx.save();
      // Nền kiểu pixelmon-battle hiện ngay cùng chớp trắng và chỉ mờ đi lúc cắt cảnh khép lại; hiệu ứng tính theo tick 60/giây
      ctx.globalAlpha = out;
      this.fx.drawUltimateBackdrop(ctx, vw, vh, c.type, (c.max - c.t) * 60, left);
      ctx.globalAlpha = Math.min(ease, out);
      // Pokémon trượt vào trên nửa nền phía mình
      const size = Math.min(vh * 0.5, 340);
      const slide = (1 - Math.min(1, k / 0.22)) * vw * 0.45 * (left ? -1 : 1);
      const cx = (left ? vw * 0.28 : vw * 0.72) + slide, cy = vh * 0.46;
      PG.drawBattleMon(ctx, c.by.mon.species, cx, cy, size * (1 + 0.06 * Math.sin(k * 30)), left, c.by.mon);
      ctx.restore();
    }

    // Vết nứt trên vật cản sâu và nhiều dần theo sát thương đã nhận (cố định theo seed, không nhấp nháy).
    drawObstacleDamage(ctx, o) {
      const damage = o.maxHp ? 1 - o.hp / o.maxHp : 0;
      if (damage <= 0) return;
      const crackRand = seededRand(o.seed * 1000 + 99);
      const crackCount = Math.ceil(damage * OBSTACLE_CRACK_LINES);
      ctx.strokeStyle = 'rgba(30,24,18,0.85)'; ctx.lineWidth = 2; ctx.lineJoin = 'miter';
      for (let i = 0; i < crackCount; i++) {
        let x = o.x + (crackRand() - 0.5) * o.r * 1.1, y = o.y - o.r * (0.75 - crackRand() * 0.3);
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (crackRand() - 0.5) * o.r * 0.45; y += o.r * (0.12 + crackRand() * 0.16); ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }

    // Lớp băng trên mặt nước: lan ra từ chỗ trúng chiêu khi đóng băng, mờ dần khi tan.
    drawIce(ctx, o) {
      if (!o.iceFrom) return;   // chưa từng đóng băng
      const progress = o.frozen ? Math.min(1, o.iceT / FREEZE_TIME) : Math.max(0, 1 - o.iceT / MELT_TIME);
      if (progress <= 0) return;
      const rx = o.r, ry = o.r * poolSquash(o);
      ctx.save();
      tracePool(ctx, o); ctx.clip();
      if (o.frozen && progress < 1) { ctx.beginPath(); ctx.arc(o.iceFrom.x, o.iceFrom.y, progress * rx * 2.2, 0, Math.PI * 2); ctx.clip(); }
      ctx.globalAlpha = o.frozen ? 1 : progress;
      const g = ctx.createRadialGradient(o.x - rx * 0.3, o.y - ry * 0.35, 4, o.x, o.y, rx);
      g.addColorStop(0, 'rgba(240,252,255,0.95)'); g.addColorStop(0.6, 'rgba(190,232,250,0.9)'); g.addColorStop(1, 'rgba(140,200,240,0.88)');
      ctx.fillStyle = g; ctx.fillRect(o.x - rx, o.y - ry, rx * 2, ry * 2);
      // vết rạn trên mặt băng (cố định theo seed)
      const R = seededRand(o.seed * 1000 + 31);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        let x = o.x + (R() - 0.5) * rx * 1.4, y = o.y + (R() - 0.5) * ry * 1.4;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 3; k++) { x += (R() - 0.5) * rx * 0.5; y += (R() - 0.5) * ry * 0.5; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      // vệt sáng lướt qua mặt băng
      const glint = o.x - rx * 1.3 + ((this.time * 0.35 + o.seed) % 1.6) * rx * 1.6;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.moveTo(glint, o.y - ry); ctx.lineTo(glint + 14, o.y - ry); ctx.lineTo(glint - 10, o.y + ry); ctx.lineTo(glint - 24, o.y + ry); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = `rgba(230,248,255,${0.9 * progress})`; ctx.lineWidth = 2.5;
      tracePool(ctx, o); ctx.stroke();
    }

    // Bãi cỏ đã cháy: nền tro đen, gốc cỏ cháy và than hồng còn âm ỉ.
    drawAsh(ctx, o) {
      const R = seededRand(o.seed * 1000 + 53), rx = o.r, ry = o.r * 0.8;
      const g = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, rx);
      g.addColorStop(0, 'rgba(30,24,20,0.8)'); g.addColorStop(0.7, 'rgba(50,40,32,0.55)'); g.addColorStop(1, 'rgba(50,40,32,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 34; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.85;
        ctx.fillStyle = R() < 0.3 ? '#6b5f55' : '#1e1814';
        ctx.fillRect(o.x + Math.cos(a) * rx * d, o.y + Math.sin(a) * ry * d - 4, 2, 4 + R() * 3);
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.7, glow = 0.35 + 0.35 * Math.sin(this.time * 3 + i * 2.1);
        ctx.fillStyle = `rgba(255,110,40,${glow})`;
        ctx.beginPath(); ctx.arc(o.x + Math.cos(a) * rx * d, o.y + Math.sin(a) * ry * d, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // rocks: true draws boulders and crates, false draws flat ground features (pools, tall grass, rubble).
    drawTerrain(ctx, rocks) {
      const t = this.time;
      if (!rocks) for (const o of this.debris) drawPropSprite(ctx, o.rubble, o);
      for (const o of this.obstacles) {
        if (isSolid(o) !== rocks) continue;
        const R = seededRand(o.seed * 1000 + 7);
        if (o.kind === 'pool' && o.painted) {
          this.drawIce(ctx, o);   // mặt nước đã có sẵn trong ảnh nền, chỉ phủ lớp băng
        } else if (o.kind === 'pool') {
          const rx = o.r, ry = o.r * POOL_SQUASH;
          // wet sand rim and stones, following the uneven shore
          ctx.save(); ctx.translate(0, 3); ctx.fillStyle = '#b9a47a'; tracePool(ctx, o, 10); ctx.fill();
          ctx.translate(0, 1); ctx.fillStyle = '#8f7d58'; tracePool(ctx, o, 4); ctx.fill(); ctx.restore();
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + R() * 0.3, shore = poolRadiusAt(o, a);
            const sx = o.x + Math.cos(a) * (shore + 7), sy = o.y + Math.sin(a) * (shore * POOL_SQUASH + 6) + 2;
            ctx.fillStyle = R() < 0.5 ? '#9a958c' : '#b8b2a6';
            ctx.beginPath(); ctx.ellipse(sx, sy, 4 + R() * 3, 3 + R() * 2, R() * 3, 0, Math.PI * 2); ctx.fill();
          }
          // water: deep in the middle, shallow at the edge
          const g = ctx.createRadialGradient(o.x - rx * 0.25, o.y - ry * 0.3, 4, o.x, o.y, rx);
          g.addColorStop(0, '#1f5fa8'); g.addColorStop(0.65, '#3a86d0'); g.addColorStop(1, '#7cc4f0');
          ctx.fillStyle = g; tracePool(ctx, o); ctx.fill();
          ctx.save(); tracePool(ctx, o); ctx.clip();
          // drifting caustic ripples
          ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            const yy = o.y - ry + (((t * 12 + i * ry * 0.5) % (ry * 2)));
            ctx.beginPath();
            for (let x = o.x - rx; x <= o.x + rx; x += 8) ctx.lineTo(x, yy + Math.sin(x / 14 + t * 2 + i) * 3);
            ctx.stroke();
          }
          // expanding ripple rings
          for (let i = 0; i < 2; i++) {
            const k = (t * 0.5 + i * 0.5 + o.seed) % 1;
            ctx.strokeStyle = `rgba(255,255,255,${0.45 * (1 - k)})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(o.x + (i ? rx * 0.3 : -rx * 0.25), o.y + (i ? -ry * 0.2 : ry * 0.2), 6 + k * 26, (6 + k * 26) * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
          }
          // shine (inside the shore)
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.ellipse(o.x, o.y, rx - 6, ry - 6, 0, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
          ctx.lineCap = 'butt';
          ctx.restore();
          // lily pads (only where there is water under them)
          for (let i = 0; i < 2; i++) {
            const lx = o.x + (R() - 0.5) * rx * 1.1, ly = o.y + (R() - 0.5) * ry * 1.0 + Math.sin(t + i) * 1.5;
            if (!insidePool(o, lx, ly)) continue;
            ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.arc(lx, ly, 8, 0.35, Math.PI * 2 - 0.35); ctx.lineTo(lx, ly); ctx.fill();
            ctx.fillStyle = '#5fbf5e'; ctx.beginPath(); ctx.arc(lx - 2, ly - 2, 3, 0, Math.PI * 2); ctx.fill();
            if (i === 0) { ctx.fillStyle = '#ff9ec7'; ctx.beginPath(); ctx.arc(lx + 2, ly - 3, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(lx + 2, ly - 3, 1.2, 0, Math.PI * 2); ctx.fill(); }
          }
          this.drawIce(ctx, o);
        } else if (o.kind === 'grass' && o.burnt) {
          this.drawAsh(ctx, o);
        } else if (o.kind === 'grass') {
          const rx = o.r, ry = o.r * 0.8;
          const g = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, rx);
          g.addColorStop(0, 'rgba(34,92,34,0.75)'); g.addColorStop(0.8, 'rgba(46,112,40,0.45)'); g.addColorStop(1, 'rgba(46,112,40,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          // blades, back to front so nearer ones overlap
          const blades = [];
          for (let i = 0; i < 55; i++) {
            const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.9;
            blades.push({ x: o.x + Math.cos(a) * rx * d, y: o.y + Math.sin(a) * ry * d, h: 12 + R() * 14, c: ['#2f7d32', '#3f9a3c', '#5cb84a', '#7ccf5a'][Math.floor(R() * 4)], ph: R() * 6 });
          }
          blades.sort((a, b) => a.y - b.y);
          for (const bl of blades) {
            const sw = Math.sin(t * 2.2 + bl.ph + bl.x * 0.05) * 3;
            ctx.fillStyle = bl.c;
            ctx.beginPath(); ctx.moveTo(bl.x - 3, bl.y); ctx.quadraticCurveTo(bl.x - 1 + sw * 0.5, bl.y - bl.h * 0.6, bl.x + sw, bl.y - bl.h); ctx.quadraticCurveTo(bl.x + 1 + sw * 0.5, bl.y - bl.h * 0.5, bl.x + 3, bl.y); ctx.fill();
          }
          for (let i = 0; i < 4; i++) {
            const fx2 = o.x + (R() - 0.5) * rx * 1.3, fy = o.y + (R() - 0.5) * ry * 1.2 - 10;
            ctx.fillStyle = ['#ffe066', '#ff9ec7', '#ffffff'][i % 3];
            for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) { ctx.beginPath(); ctx.arc(fx2 + ox, fy + oy, 1.8, 0, Math.PI * 2); ctx.fill(); }
          }
        } else if (o.sprite) {
          ctx.save();
          if (o.hitT > 0) ctx.translate(Math.sin(t * 70) * 3 * (o.hitT / OBSTACLE_SHAKE_TIME), 0);
          drawPropSprite(ctx, o.sprite, o);
          this.drawObstacleDamage(ctx, o);
          ctx.restore();
        } else {
          const r = o.r;
          // đá vừa trúng đòn thì rung ngang
          ctx.save();
          if (o.hitT > 0) ctx.translate(Math.sin(t * 70) * 3 * (o.hitT / OBSTACLE_SHAKE_TIME), 0);
          // soft shadow and pebbles
          ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(o.x + 6, o.y + r * 0.55, r * 1.12, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 4; i++) {
            const a = R() * Math.PI * 2;
            ctx.fillStyle = '#8b8172'; ctx.beginPath(); ctx.ellipse(o.x + Math.cos(a) * (r + 10), o.y + r * 0.45 + Math.sin(a) * 8, 3 + R() * 2, 2 + R() * 1.5, 0, 0, Math.PI * 2); ctx.fill();
          }
          // body with light from the top-left
          const pts = [];
          for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, rr = r * (0.82 + R() * 0.22); pts.push([o.x + Math.cos(a) * rr, o.y - r * 0.25 + Math.sin(a) * rr * 0.82]); }
          const g = ctx.createLinearGradient(o.x - r, o.y - r, o.x + r, o.y + r * 0.6);
          g.addColorStop(0, '#e6dfcc'); g.addColorStop(0.55, '#bdb39b'); g.addColorStop(1, '#7f7563');
          ctx.fillStyle = g; ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#4a4236'; ctx.lineWidth = 2.5; ctx.stroke();
          // top facet highlight
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath(); ctx.moveTo(pts[5][0], pts[5][1]); ctx.lineTo(pts[6][0], pts[6][1]); ctx.lineTo(o.x, o.y - r * 0.35); ctx.closePath(); ctx.fill();
          // moss and cracks
          ctx.fillStyle = 'rgba(110,158,78,0.8)';
          ctx.beginPath(); ctx.ellipse(o.x - r * 0.15, o.y - r * 0.85, r * 0.45, r * 0.16, -0.2, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 3; i++) {   // patches of moss
            ctx.fillStyle = i % 2 ? 'rgba(150,190,100,0.7)' : 'rgba(96,140,70,0.65)';
            ctx.beginPath(); ctx.ellipse(o.x + (R() - 0.5) * r * 1.1, o.y - r * 0.25 + (R() - 0.5) * r * 0.9, r * (0.12 + R() * 0.16), r * (0.08 + R() * 0.08), R() * 3, 0, Math.PI * 2); ctx.fill();
          }
          ctx.strokeStyle = 'rgba(40,34,26,0.6)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(o.x + r * 0.2, o.y - r * 0.5); ctx.lineTo(o.x + r * 0.05, o.y - r * 0.15); ctx.lineTo(o.x + r * 0.28, o.y + r * 0.1); ctx.stroke();
          this.drawObstacleDamage(ctx, o);
          ctx.restore();
        }
      }
      ctx.lineWidth = 1;
    }

    drawFighter(ctx, f) {
      if (f.hidden || f.summon) return;
      ctx.save();
      const fk = f.mon.fainted ? Math.min(1, 1 - (f.faintT - FAINT_LIE_T) / FAINT_FALL_T) : 0;   // tiến độ ngã gục
      const baseY = f.y + RADIUS * 0.8;
      const hop = f.hop > 0 ? Math.abs(Math.sin(f.hop * Math.PI * 3)) * 26 : 0;

      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      const giant = f.mon.data.gmax ? GIGANTAMAX_SCALE : 1;
      ctx.beginPath(); ctx.ellipse(f.x, baseY, RADIUS * giant * (1 - hop / 80), RADIUS * giant * 0.35, 0, 0, Math.PI * 2); ctx.fill();

      const size = 104 * giant;
      this.drawBody(ctx, f, size, baseY, hop, fk);
      // charging a move: motes of the move's type gather around the Pokémon
      if (f.charge && !fk && MOVES[f.mon.moves[f.charge.i]] && Math.random() < 0.5) {
        const k = Math.min(1, Math.max(0, (f.charge.t - 0.15) / CHARGE_FULL));
        this.fx.chargeMote(f, MOVES[f.mon.moves[f.charge.i]].type, k);
      }
      if (fk > 0) { ctx.restore(); return; }

      this.tagQueue.push([f, hop]);   // drawn sharp, after the pixel pass
      ctx.restore();
    }

    // Thanh máu trên đầu như pixelmon-battle: chỉ hiện HP_BAR_SHOW_TIME giây sau mỗi lần máu đổi rồi mờ đi.
    // Đoạn đỏ là máu vừa mất, rút dần về mức máu thật. Trạng thái (độc, bỏng...) đã có trên thẻ HUD.
    drawTag(ctx, f, hop) {
      const mon = f.mon;
      let bar = this.hpBars.get(mon);
      if (!bar) { this.hpBars.set(mon, { hp: mon.hp, shown: mon.hp, until: -1, at: this.time }); return; }
      if (Math.abs(mon.hp - bar.hp) >= 0.5) { bar.until = this.time + HP_BAR_SHOW_TIME; bar.hp = mon.hp; }
      const frames = (this.time - bar.at) * 60;
      bar.at = this.time;
      bar.shown += (mon.hp - bar.shown) * (1 - (1 - HP_TRAIL_EASE) ** frames);
      if (Math.abs(mon.hp - bar.shown) < 0.5) bar.shown = mon.hp;
      const left = bar.until - this.time;
      if (left <= 0 || mon.hp <= 0 || this.state === 'over') return;
      const hpPct = Math.max(0, mon.hp / mon.maxHp), trailPct = Math.max(hpPct, Math.min(1, bar.shown / mon.maxHp));
      const bw = 84, bh = 10, bx = f.x - bw / 2, by = f.y - 70 * (mon.data.gmax ? GIGANTAMAX_SCALE : 1) - hop;
      ctx.save();
      ctx.globalAlpha = Math.min(1, left / HP_BAR_FADE_TIME);
      ctx.fillStyle = 'rgba(11,13,22,0.85)';
      ctx.beginPath(); ctx.roundRect(bx - 3, by - 3, bw + 6, bh + 6, 6); ctx.fill();
      ctx.fillStyle = '#3a3f52'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#ff6a5a'; ctx.fillRect(bx, by, Math.round(bw * trailPct), bh);
      ctx.fillStyle = hpPct > 0.5 ? '#4ade80' : hpPct > 0.2 ? '#facc15' : '#ef4444';
      ctx.fillRect(bx, by, Math.round(bw * hpPct), bh);
      ctx.restore();
    }

    // Lời trainer hô tên chiêu như pixelmon-battle: chữ pixel trắng viền tối cạnh vai trainer, phía hướng ra sân.
    // Vẽ theo pixel màn hình và không tràn ra ngoài khung hình.
    // Chỗ còn sáng khi trời tối: quanh Pokémon trên sân và đạn đang bay
    lightSources() {
      const lights = [this.player, this.enemy].filter(f => !f.summon && !f.hidden).map(f => ({ x: f.x, y: f.y, r: FIGHTER_LIGHT_RADIUS }));
      for (const pr of this.projectiles) lights.push({ x: pr.x, y: pr.y, r: PROJECTILE_LIGHT_RADIUS });
      return lights;
    }

    // Giữa mép trên sân, ngay dưới đồng hồ: thẻ giờ trong ngày (trận có giờ) và thẻ thời tiết có vạch thời gian còn lại
    drawAtmosphereBadge(ctx, L, vw) {
      const tod = this.opts.tod, weather = this.weather;
      if (!tod && !weather) return;
      const pills = [];
      if (tod) pills.push({ text: tod.label.toUpperCase(), color: TIME_COLORS[tod.period] });
      if (weather) {
        const rule = WEATHER_RULES[weather.kind];
        // thời tiết ngoài trời không hết giờ: không đếm ngược, không vạch thời gian
        const lasting = weather.t === Infinity;
        pills.push({ text: lasting ? rule.label : `${rule.label} ${Math.ceil(weather.t)}`, color: rule.color, share: lasting ? undefined : weather.t / WEATHER_SECONDS });
      }
      const fontSize = Math.round(Math.max(BADGE_MIN_FONT, BADGE_FONT * L.scale));
      const paddingX = fontSize * 0.8, height = fontSize * 2.2, gap = fontSize * 0.5;
      ctx.save();
      ctx.font = `${fontSize}px ${PIXEL_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const pill of pills) pill.width = ctx.measureText(pill.text).width + paddingX * 2;
      let x = vw / 2 - (pills.reduce((sum, pill) => sum + pill.width, 0) + gap * (pills.length - 1)) / 2;
      const y = Math.max(L.y, this.hudInsets ? this.hudInsets.top : 0) + fontSize * 0.6;
      for (const pill of pills) {
        ctx.beginPath(); ctx.roundRect(x, y, pill.width, height, height * 0.3);
        ctx.fillStyle = 'rgba(16,19,28,0.82)'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = pill.color; ctx.globalAlpha = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = pill.color;
        ctx.fillText(pill.text, x + pill.width / 2, y + height / 2 + 1);
        if (pill.share !== undefined) ctx.fillRect(x + paddingX, y + height - 4, (pill.width - paddingX * 2) * pill.share, 2);
        x += pill.width + gap;
      }
      ctx.restore();
    }

    drawTrainerCalls(ctx, L, vw) {
      const fontSize = Math.round(Math.max(CALL_MIN_FONT, CALL_FONT * L.scale));
      for (const side of ['player', 'enemy']) {
        const call = this.calls[side], tr = this.trainers[side];
        const age = call ? this.time - call.t : -1;
        if (!tr || age < 0 || age >= CALL_TIME) continue;
        ctx.save();
        ctx.font = `${fontSize}px ${PIXEL_FONT}`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const width = ctx.measureText(call.text).width;
        const towardField = tr.side === 'player' ? 1 : -1;
        const trainerX = L.x + tr.x * L.scale, gap = CALL_GAP * L.scale;
        const x = Math.max(8, Math.min(vw - 8 - width, towardField > 0 ? trainerX + gap : trainerX - gap - width));
        const y = L.y + (tr.y - CALL_LIFT) * L.scale - Math.min(1, age / CALL_RISE_TIME) * fontSize * 0.3;
        const pop = age < CALL_POP_TIME ? 0.8 + 0.2 * age / CALL_POP_TIME : 1;
        ctx.globalAlpha = Math.min(1, age / CALL_FADE_IN, (CALL_TIME - age) / CALL_FADE_OUT);
        ctx.translate(Math.round(x), Math.round(y)); ctx.scale(pop, pop);
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, fontSize * 0.32); ctx.strokeStyle = '#120c10';
        ctx.strokeText(call.text, 0, 0);
        ctx.fillStyle = '#ffffff'; ctx.fillText(call.text, 0, 0);
        ctx.restore();
      }
    }

    // The Pokémon itself: white flash-in entry, breathing, walk bounce and lean, smooth turning,
    // attack lunge, hit recoil, and the faint topple.
    drawBody(ctx, f, size, baseY, hop, fk) {
      const t = this.time + f.phase;
      const speed = Math.hypot(f.vx, f.vy);
      const moving = speed > 30 && !f.mon.fainted;
      const low = f.mon.hp / f.mon.maxHp <= 0.25;
      // breathing (faster panting when low on HP)
      const breathe = Math.sin(t * (low ? 7 : 2.6)) * (low ? 0.045 : 0.03);
      let sx = 1 - breathe * 0.5, sy = 1 + breathe;
      let ox = 0, oy = -hop, rot = 0;
      if (moving) {
        const k = Math.min(1, speed / 220);
        oy -= Math.abs(Math.sin(t * 13)) * 6 * k;
        rot += Math.max(-0.14, Math.min(0.14, f.vx / 1500));
        sy *= 1 + Math.abs(Math.cos(t * 13)) * 0.04 * k;
      }
      if (f.dash) { sx *= 1.12; sy *= 0.9; rot += Math.cos(f.facing) * 0.18; }
      if (f.roll) { rot += (1 - f.roll.t / ROLL_TIME) * Math.PI * 2 * (f.roll.vx >= 0 ? 1 : -1); sx *= 0.82; sy *= 0.82; oy += 6; }
      if (f.castT > 0) {
        // anticipation then lunge toward the target
        const k = f.castT / 0.22, push = Math.sin((1 - k) * Math.PI) * 12;
        ox += Math.cos(f.castAng) * push; oy += Math.sin(f.castAng) * push * 0.5;
        sx *= 1 + Math.sin((1 - k) * Math.PI) * 0.1; sy *= 1 - Math.sin((1 - k) * Math.PI) * 0.06;
      }
      if (f.hitT > 0) {
        const k = f.hitT / 0.3;
        ox += Math.cos(f.hitAng) * 10 * k; oy += Math.sin(f.hitAng) * 4 * k;
        rot += Math.cos(f.hitAng) * 0.25 * k;
        sx *= 1 + 0.15 * k; sy *= 1 - 0.15 * k;
      }
      const frozen = f.mon.status === 'freeze' && !fk;
      if (f.stagger > 0 && !frozen) ox += Math.sin(this.time * 40) * 3;
      const appear = f.spawnT / SPAWN_T;   // 1 → 0: vừa bung ra là bóng trắng mờ, rồi hiện dần màu thật
      if (f.mon.fainted) {
        // ảnh Gen 5 không có hoạt ảnh gục: đổ nghiêng quanh chân, nhanh dần như rơi tự do, chạm đất nảy nhẹ rồi nằm yên
        const fall = fk < 0.75 ? (fk / 0.75) ** 2 : 1 - Math.sin(((fk - 0.75) / 0.25) * Math.PI) * 0.06;
        sx = 1; sy = 1 - fall * 0.1; ox = 0; oy = 0; rot = f.fallDir * FAINT_TILT * fall;
      }

      ctx.save();
      ctx.translate(f.x + ox, baseY + oy);
      ctx.rotate(rot);
      ctx.scale(sx * f.flipK, sy);
      if (appear > 0) ctx.globalAlpha *= 1 - appear * 0.8;
      if (f.flash > 0) ctx.filter = 'brightness(2.5)';
      else if (fk > 0) ctx.filter = `grayscale(${fk}) brightness(${1 - fk * 0.4})`;
      else if (frozen) ctx.filter = 'grayscale(0.5) brightness(1.3) sepia(0.4) hue-rotate(160deg)';
      else if (STATUS_TINT[f.mon.status] && f.statusT > STATUS_TICK_SECONDS - STATUS_TINT_SECONDS) ctx.filter = STATUS_TINT[f.mon.status];
      else if (f.mon.data.gmax) ctx.filter = 'drop-shadow(0 0 6px #ff2d5f)';   // hào quang đỏ của Gigantamax
      // bị băng giữ hoặc đã gục: đứng im ở khung đầu. Vẽ to hơn cỡ 104 (Gigantamax) thì chân vẫn đứng đúng chỗ
      const drawY = -(baseY - (f.y - 8)) - (size - 104) / 4;
      PG.drawBattleMon(ctx, f.mon.species, 0, drawY, size, false, f.mon, frozen || f.mon.fainted);
      if (appear > 0) {
        // phủ bóng trắng lên, nhạt dần
        ctx.filter = 'brightness(0) invert(1)'; ctx.globalAlpha *= appear;
        PG.drawBattleMon(ctx, f.mon.species, 0, drawY, size, false, f.mon, frozen || f.mon.fainted);
      }
      ctx.restore();
    }

    // Trainers at the ends of the field (overworld sheet, 3x), in their step frame just after a throw.
    drawTrainers(ctx) {
      const S = 3;
      for (const tr of [this.trainers.player, this.trainers.enemy]) {
        const img = tr && PG.trainerImg(tr.key);
        if (!img) continue;
        // tung bóng: ngả người ra sau lấy đà (khung 1) rồi vung người tới trước lúc ném (khung 2), xoay quanh chân
        const sinceThrow = this.time - tr.throwAt, towardField = tr.side === 'player' ? 1 : -1;
        let step = 0, lean = 0;
        if (sinceThrow < THROW_WINDUP_T) { step = 1; lean = -0.12; }
        else if (sinceThrow < THROW_T) { step = 2; lean = 0.18; }
        else if (this.recalls.some(r => r.tr === tr)) { step = 1; lean = 0.06; }   // giơ bóng ra phía trước khi thu Pokémon về
        const frame = (tr.side === 'player' ? 0 : 3) + step;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.ellipse(tr.x, tr.y - 2, 9 * S, 3.5 * S, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.imageSmoothingEnabled = false;
        const fh = img.naturalHeight;   // khung cao 32px, riêng AZ và Roxie 48px: giữ chân cùng một chỗ, người cao mọc lên trên
        ctx.translate(tr.x, tr.y + S); ctx.rotate(lean * towardField);
        ctx.drawImage(img, frame * 32, 0, 32, fh, -16 * S, -fh * S, 32 * S, fh * S);
        ctx.restore();
      }
    }

    // Poké Balls arcing from a trainer's hand onto the field, and recalled Pokémon pulled back into it.
    drawSummons(ctx) {
      const hand = (tr) => [tr.x + (tr.side === 'player' ? 24 : -24), tr.y - 48];
      for (const f of [this.player, this.enemy]) {
        const s = f.summon;
        if (s && s.t >= THROW_WINDUP_T) {
          const [hx, hy] = hand(this.trainers[f.side]), spinDirection = f.side === 'player' ? 1 : -1;
          const ballAt = (t) => {
            const k = (t - THROW_WINDUP_T) / (THROW_T - THROW_WINDUP_T);
            return { x: hx + (f.x - hx) * k, y: hy + (f.y - hy) * k, z: Math.sin(k * Math.PI) * THROW_ARC_HEIGHT, spin: (t - THROW_WINDUP_T) * BALL_SPIN_SPEED * spinDirection, ball: f.mon.ball };
          };
          // vệt lấp lánh trắng nhỏ dần sau bóng
          ctx.save(); ctx.fillStyle = '#fff';
          for (let i = 1; i <= 3; i++) {
            const past = s.t - i * 0.05;
            if (past < THROW_WINDUP_T) break;
            const b = ballAt(past), size = 5 * (1 - i / 4);
            ctx.globalAlpha = 1 - i / 4;
            ctx.fillRect(b.x - size / 2, b.y - b.z - size / 2, size, size);
          }
          ctx.restore();
          this.drawBall(ctx, ballAt(s.t));
        }
        // bóng vừa chạm đất mở ra, lơ lửng chỗ Pokémon bung ra
        if (f.openBallT > 0) this.drawBall(ctx, { x: f.x, y: f.y, open: true, ball: f.mon.ball });
      }
      // thu về: bóng giơ thẳng tay ra trước ngực, không che mặt trainer
      const holdOut = (tr) => [tr.x + (tr.side === 'player' ? 40 : -40), tr.y - 36];
      for (const r of this.recalls) this.drawRecall(ctx, r, holdOut(r.tr));
    }

    // Thu Pokémon về như trong phim: bóng hé mở bắn tia đỏ ngoằn ngoèo như tia chớp thẳng tới Pokémon,
    // Pokémon hoá bóng đỏ rực phát sáng, co lại thành cầu sáng đỏ rồi bị hút dọc theo tia vào bóng, bóng loé lên khi đóng
    drawRecall(ctx, r, [hx, hy]) {
      const k = r.t / RECALL_T, tx = r.x, ty = r.y - 8;
      const reach = Math.min(1, k / RECALL_BEAM_SHARE);                                  // đầu tia đang bay tới Pokémon
      const redness = Math.min(1, Math.max(0, (k - RECALL_BEAM_SHARE * 0.6) / 0.15));    // tia chạm tới thì đỏ rực dần
      const pull = Math.max(0, (k - RECALL_PULL_START) / (1 - RECALL_PULL_START)), travel = pull * pull;
      const x = tx + (hx - tx) * travel, y = ty + (hy - ty) * travel;
      // tia gấp khúc khi đang bay tới, chạm Pokémon thì duỗi thẳng căng ra rồi kéo Pokémon về
      const jaggedness = 1 - Math.min(1, Math.max(0, (k - RECALL_BEAM_SHARE) / RECALL_STRAIGHTEN_SHARE));
      this.drawRecallBeam(ctx, hx, hy, hx + (x - hx) * reach, hy + (y - hy) * reach, r.t, jaggedness);
      // bóng đỏ của Pokémon: tô kín màu đỏ trên canvas nháp, co lại quanh tâm hình
      const scale = 1 - pull;
      if (scale > 0.02) {
        const tc = this.tintCv || (this.tintCv = document.createElement('canvas')), g = tc.getContext('2d');
        tc.width = tc.height = 200;
        // Pokémon đã ngã thì giữ nguyên tư thế gục (nằm nghiêng: xoay quanh chân, thấp hơn tâm hình 32 px) khi bị kéo về
        if (r.tilt) { g.translate(100, 142); g.rotate(r.tilt); g.translate(-100, -142); }
        // phủ đỏ lên hình xám sáng: vẫn còn sáng tối, đường viền nên nhận ra Pokémon, không thành một mảng đỏ đặc
        g.filter = `grayscale(${redness}) brightness(${1 + 0.4 * redness})`;
        PG.drawBattleMon(g, r.species, 100, 110, 104, r.flipK < 0, r.mon, r.fainted);
        g.filter = 'none'; g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(255,40,40,${0.65 * redness})`; g.fillRect(0, 0, 200, 200);
        const pulse = 0.5 + 0.5 * Math.sin(r.t * 40);
        ctx.save();
        ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 24 * redness;
        ctx.drawImage(tc, x - 100 * scale, y - 110 * scale, 200 * scale, 200 * scale);
        ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = redness * (0.25 + 0.25 * pulse);
        ctx.drawImage(tc, x - 100 * scale, y - 110 * scale, 200 * scale, 200 * scale);
        ctx.restore();
      }
      // cầu sáng đỏ: hiện ra khi Pokémon co lại, chạy theo tia vào bóng
      if (pull > 0 && travel < 1) {
        const orbRadius = 18 * Math.min(1, pull * 3) * (1 - travel * 0.6);
        const orb = ctx.createRadialGradient(x, y, 0, x, y, orbRadius);
        orb.addColorStop(0, 'rgba(255,255,255,1)'); orb.addColorStop(0.35, 'rgba(255,120,120,0.95)'); orb.addColorStop(1, 'rgba(255,30,30,0)');
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = orb;
        ctx.beginPath(); ctx.arc(x, y, orbRadius, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      this.drawBall(ctx, { x: hx, y: hy, open: k < 0.95, ball: r.mon.ball });
      // cầu sáng vào tới bóng: bóng loé sáng
      const flash = Math.max(0, (k - 0.85) / 0.15);
      if (flash > 0) {
        const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 34);
        glow.addColorStop(0, `rgba(255,255,255,${Math.sin(flash * Math.PI)})`); glow.addColorStop(1, 'rgba(255,60,60,0)');
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(hx, hy, 34, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    }

    // Tia thu hồi từ bóng (bx, by) tới (ex, ey): tia chớp đỏ gấp khúc (jaggedness 1, đổi hình liên tục) hoặc thẳng (0),
    // quầng đỏ, lõi trắng, đốm sáng chạy về bóng
    drawRecallBeam(ctx, bx, by, ex, ey, time, jaggedness) {
      const length = Math.hypot(ex - bx, ey - by);
      if (length < 2) return;
      const nx = -(ey - by) / length, ny = (ex - bx) / length;
      const segments = Math.max(4, Math.round(length / 16)), amplitude = Math.min(9, length * 0.06) * jaggedness;
      const flicker = Math.floor(time * 30);   // tia chớp đổi hình mỗi 2 khung hình
      const noise = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
      const bolt = (seed, spread) => {
        ctx.beginPath(); ctx.moveTo(bx, by);
        for (let i = 1; i < segments; i++) {
          const u = i / segments, offset = (noise(flicker + seed, i) * 2 - 1) * amplitude * spread * Math.sin(Math.PI * u);
          ctx.lineTo(bx + (ex - bx) * u + nx * offset, by + (ey - by) * u + ny * offset);
        }
        ctx.lineTo(ex, ey); ctx.stroke();
      };
      ctx.save();
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,40,40,0.35)'; ctx.lineWidth = 18; bolt(0, 1);
      ctx.strokeStyle = 'rgba(255,110,110,0.7)'; ctx.lineWidth = 1.5; bolt(57, 1.8);
      for (const [px, py, radius] of [[bx, by, 26], [ex, ey, 14]]) {
        const glow = ctx.createRadialGradient(px, py, 0, px, py, radius);
        glow.addColorStop(0, 'rgba(255,220,220,0.95)'); glow.addColorStop(1, 'rgba(255,40,40,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(px, py, radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';   // thân tia vẽ thường để vẫn rõ trên nền sáng (tuyết, cát)
      ctx.strokeStyle = '#ff2b2b'; ctx.lineWidth = 5; bolt(0, 1);
      ctx.strokeStyle = '#fff0f0'; ctx.lineWidth = 2; bolt(0, 1);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) {
        const u = 1 - ((i / 5 + time * 3) % 1);
        ctx.beginPath(); ctx.arc(bx + (ex - bx) * u, by + (ey - by) * u, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Quả bóng đã bắt Pokémon (b.ball, ball-sprite.js) ở (x, y) cao z; open: tách đôi hở khe
    drawBall(ctx, b) {
      drawBallSprite(ctx, b.ball, Math.round(b.x), Math.round(b.y - (b.z || 0)), BALL_SIZE, { spin: b.spin, open: b.open });
    }
  }

  PG.Battle = Battle;
  PG.drawRecallBeam = Battle.prototype.drawRecallBeam;   // ngoài bản đồ thu Pokémon đi theo về bằng cùng tia đỏ (follower.js)
  Battle.localControls = localControls;   // pvp-session.js đọc bàn phím / cảm ứng qua đây rồi gửi lệnh cho máy bên kia
  Battle.requestSwitch = (index) => { pendingSwitchTo = index; };   // nút đổi nhanh trên HUD
  PG.moveCooldown = moveCooldown;
})();
