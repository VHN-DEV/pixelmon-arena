// Hai Pokémon chơi với nhau ngoài bản đồ (logic thuần, có test): con của người chơi lúc người chơi đứng chờ, Pokémon hoang dã
// gặp nhau, Pokémon của huấn luyện viên NPC đấu nhau hay đấu với Pokémon hoang dã trước khi bị bắt.
// Một cảnh (scene) có hai vai 'a' và 'b' quanh tâm (x, y). findPlayPose cho chỗ đứng, động tác và biểu cảm của từng vai ở giây scene.t;
// người gọi cho từng con đi tới chỗ đó (con đang ở xa thì chạy lại) và vẽ động tác.
//   chase: đuổi nhau chạy vòng quanh tâm
//   greet: đứng đối mặt, thay nhau nhảy lên vui mừng
//   spar: đứng đối mặt, thay nhau lao vào húc; có loser thì cuối cảnh con đó ngất (đấu thật giữa NPC, hay trước khi bị bắt)

export const SCENE_SECONDS = { chase: [3, 5], greet: [2.5, 4] };
export const SPAR_ROUNDS = [3, 6];
export const SPAR_ROUND_SECONDS = 0.9;
export const FAINT_SECONDS = 1.4;      // con thua nằm ngất chừng này giây cuối cảnh, con thắng vui mừng
export const CHASE_RADIUS = 22;        // px: vòng chạy đuổi
export const CHASE_TURN_SPEED = 2.4;   // rad/s
export const CHASE_LAG = 1.1;          // rad: con đuổi chạy sau con bị đuổi chừng này góc
const CHASE_FLATTEN = 0.6;             // vòng chạy dẹt theo chiều dọc như mặt đất nhìn nghiêng
export const FACE_GAP = 16;            // px: hai con nhỏ đứng cách tâm chừng này khi đối mặt; con to thì xa hơn (gap của createScene)
export const LUNGE_PX = 12;            // px: con húc lao tới chừng này rồi lùi về
const LUNGE_SHARE = 0.4;               // phần đầu mỗi lượt là cú lao tới và lùi về
export const HIT_SHARE = LUNGE_SHARE / 2;   // giữa cú lao: chạm đối thủ
const KNOCKBACK_PX = 4;
const GREET_HOP_SECONDS = 0.6, GREET_HOP_PX = 6;
const EMOTE_EVERY_SECONDS = 1.6, EMOTE_SECONDS = 0.9;

const pickBetween = ([min, max], random) => min + random() * (max - min);

// kind: 'chase' | 'greet' | 'spar'; random() trong [0, 1). loser: 'a' | 'b' | null (chỉ cho spar);
// gap: px mỗi con đứng cách tâm khi đối mặt, theo bề ngang hai con (con to không đè lên nhau)
export function createScene(kind, x, y, random, { loser = null, gap = FACE_GAP } = {}) {
  const scene = { kind, x, y, t: 0, gap: Math.max(FACE_GAP, gap), loser: kind === 'spar' ? loser : null };
  if (kind !== 'spar') return { ...scene, duration: pickBetween(SCENE_SECONDS[kind], random) };
  const rounds = Math.floor(pickBetween([SPAR_ROUNDS[0], SPAR_ROUNDS[1] + 1], random));
  return { ...scene, duration: rounds * SPAR_ROUND_SECONDS + (loser ? FAINT_SECONDS : 0) };
}

// Cảnh chạy thêm dt giây; true khi đã xong
export function advanceScene(scene, dt) {
  scene.t += dt;
  return scene.t >= scene.duration;
}

// Vai role ở giây scene.t: { x, y, lift (px nhảy lên), anim ('walk' | 'idle' | 'attack' | 'hurt' | 'faint'), animT (giây từ đầu động tác
// chạy một lần, null cho động tác lặp), faceRight, emote (null | '♪' | '♥' | '!' | '...'), hitAt ({ x, y, k } chỗ hai con chạm nhau,
// k 0..1 tia loé tàn tới đâu; chỉ ở vai bị húc) }
export function findPlayPose(scene, role) {
  if (scene.kind === 'chase') return findChasePose(scene, role);
  if (scene.kind === 'greet') return findGreetPose(scene, role);
  return findSparPose(scene, role);
}

function pose(x, y, fields) {
  return { x, y, lift: 0, anim: 'idle', animT: null, faceRight: false, emote: null, hitAt: null, ...fields };
}

// con đuổi ('b') chạy sau con bị đuổi ('a') trên cùng vòng; mặt nhìn theo hướng chạy
function findChasePose(scene, role) {
  const angle = scene.t * CHASE_TURN_SPEED - (role === 'b' ? CHASE_LAG : 0), radius = CHASE_RADIUS * scene.gap / FACE_GAP;   // con to chạy vòng rộng hơn
  const x = scene.x + Math.cos(angle) * radius, y = scene.y + Math.sin(angle) * radius * CHASE_FLATTEN;
  const emote = role === 'a' && isEmoting(scene.t) ? '♪' : null;
  return pose(x, y, { anim: 'walk', faceRight: -Math.sin(angle) > 0, emote });
}

// a bên trái, b bên phải, nhìn nhau; thay nhau nhảy lên
function findGreetPose(scene, role) {
  const side = role === 'a' ? -1 : 1, hop = Math.floor(scene.t / GREET_HOP_SECONDS);
  const isHopping = hop % 2 === (role === 'a' ? 0 : 1), k = (scene.t % GREET_HOP_SECONDS) / GREET_HOP_SECONDS;
  const emote = isEmoting(scene.t) ? (role === 'a' ? '♥' : '♪') : null;
  return pose(scene.x + side * scene.gap, scene.y, { lift: isHopping ? Math.sin(k * Math.PI) * GREET_HOP_PX : 0, faceRight: role === 'a', emote });
}

// Lượt chẵn a húc, lượt lẻ b húc. Hết các lượt thì con thua ngất, con thắng vui mừng
function findSparPose(scene, role) {
  const side = role === 'a' ? -1 : 1, faceRight = role === 'a';
  const homeX = scene.x + side * scene.gap, faintStart = scene.duration - (scene.loser ? FAINT_SECONDS : 0);
  if (scene.t >= faintStart) {
    if (role === scene.loser) return pose(homeX, scene.y, { anim: 'faint', animT: scene.t - faintStart, faceRight, emote: '...' });
    return pose(homeX, scene.y, { faceRight, emote: '♪' });
  }
  const round = Math.floor(scene.t / SPAR_ROUND_SECONDS), k = (scene.t % SPAR_ROUND_SECONDS) / SPAR_ROUND_SECONDS;
  const attacker = round % 2 === 0 ? 'a' : 'b';
  if (round === 0 && k < LUNGE_SHARE / 2 && role === 'b') return pose(homeX, scene.y, { faceRight, emote: '!' });
  if (role === attacker) {
    const lunge = k < LUNGE_SHARE ? Math.sin((k / LUNGE_SHARE) * Math.PI) * LUNGE_PX : 0;
    return pose(homeX - side * lunge, scene.y, { anim: 'attack', animT: k * SPAR_ROUND_SECONDS, faceRight });
  }
  if (k < HIT_SHARE) return pose(homeX, scene.y, { faceRight });
  // bị húc: lùi lại một chút rồi về chỗ, tia loé ở chỗ chạm
  const sinceHit = (k - HIT_SHARE) / (1 - HIT_SHARE);
  const knockback = Math.max(0, 1 - sinceHit * 3) * KNOCKBACK_PX;
  const hitAt = { x: scene.x + side * (scene.gap - LUNGE_PX), y: scene.y, k: sinceHit * 3 };
  return pose(homeX + side * knockback, scene.y, { anim: 'hurt', animT: (k - HIT_SHARE) * SPAR_ROUND_SECONDS, faceRight, hitAt: hitAt.k < 1 ? hitAt : null });
}

function isEmoting(t) {
  return t % EMOTE_EVERY_SECONDS < EMOTE_SECONDS;
}
