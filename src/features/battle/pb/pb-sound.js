// Âm thanh của pixelmon-battle (pb/shared/audio.js) trong pixelmon: nạp một lần lúc mở trò chơi, theo âm lượng và nút tắt tiếng
// của pixelmon (PG.Audio.settings; tiếng kêu Pokémon theo âm lượng hiệu ứng). GĐ 3, đã duyệt: nhạc trận theo loại trận (như
// Adventure, trận huyền thoại dùng Apex); nhạc bản đồ (PG.Audio.music, bài chọn ở map-music.js), jingle của Adventure và tiếng bấm
// menu của pixelmon-battle thay tiếng pixelmon tự tổng hợp. Tiếng khác (trận engine cũ, cửa, nói chuyện...) vẫn là tiếng tổng hợp.
import { pbUrl } from './pb-runtime.js';
import { installPackedSounds } from './pb-sound-packs.js';

const AUDIO_MODULE = 'shared/audio.js';
// audio.js chọn bài nhạc trận của pixelmon-battle (không phải bài Adventure) theo lựa chọn lưu ở khoá này; pixelmon không dùng
// khoá đó vào việc khác
const BATTLE_MUSIC_KEY = 'pbr.battleMusic';
const LEGENDARY_TRACK = 'apex';
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart'];
// tên tiếng của pixelmon (PG.Audio.sfx) -> jingle Adventure (pb/adventure/audio); partyHeal: hồi cả đội (Trung tâm, sau trận Gym, League)
const JINGLES = { levelUp: 'levelup', partyHeal: 'heal', badge: 'badge', caught: 'catch', victory: 'victory', defeat: 'defeat' };
const MENU_CLICK = 'click';

function usePbSoundsInPixelmon(audio) {
  const synthesizedSfx = PG.Audio.sfx;
  PG.Audio.sfx = (name, ...args) => {
    if (JINGLES[name]) audio.areaJingle(JINGLES[name]);
    else if (name === MENU_CLICK) audio.uiBlip();
    else synthesizedSfx(name, ...args);
  };
  PG.Audio.music = (track) => audio.areaMusic(track);
}

/**
 * Bài Adventure cho trận (bài đầu tiên có thì dùng), hay null: trận huyền thoại dùng bài trận Apex.
 * Đối thủ (battle_rival) và băng phản diện (battle_harness) chưa có trận trong pixelmon.
 */
export function battleTracksFor(opts, legendary) {
  if (legendary) return null;
  if (opts.kind === 'wild') return ['battle_wild'];
  const leader = opts.tournament || (opts.gym?.id != null && !opts.gymTrainer && !opts.quickMatch);
  return leader ? ['battle_leader', 'battle_trainer'] : ['battle_trainer'];
}

let soundLoading = null;
/** Mô-đun âm thanh đã sẵn sàng, hay null nếu không nạp được (trận vẫn đánh, chỉ không có tiếng). */
export function loadPbSound() {
  soundLoading ||= import(/* @vite-ignore */ pbUrl(AUDIO_MODULE))
    .then((audio) => {
      installPackedSounds();
      audio.unlockAudio();
      // trình duyệt chỉ cho phát tiếng sau một lần chạm/bấm: lần chạm sau mở lại nếu lúc nạp chưa được
      for (const type of UNLOCK_EVENTS) window.addEventListener(type, audio.unlockAudio, { capture: true, passive: true });
      const applySettings = () => {
        const { music, sfx, muted } = PG.Audio.settings;
        audio.setLevels({ music, sfx, cries: sfx });
        audio.setMuted(muted);
      };
      applySettings();
      PG.Audio.onSettingsChange = applySettings;
      usePbSoundsInPixelmon(audio);
      return audio;
    })
    .catch((error) => {
      console.warn('[pb-sound] pixelmon-battle sounds failed to load', error);
      soundLoading = null;
      return null;
    });
  return soundLoading;
}

/** Tiếng của một trận engine mới: player.startMusic() lúc vào trận, update() mỗi nhịp, stop() khi rời trận. */
export function attachBattleSound(audio, b, opts, legendary) {
  const tracks = battleTracksFor(opts, legendary);
  if (tracks) b.advTrack = tracks;
  else {
    try { localStorage.setItem(BATTLE_MUSIC_KEY, JSON.stringify(LEGENDARY_TRACK)); } catch (e) { /* storage blocked: its default track plays */ }
  }
  return audio.battleAudio(b);
}
