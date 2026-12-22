// Sound: one Web Audio context with three buses (music, effects, cries), each under its volume level and the master mute.
// Battle music loops seamlessly (with an optional intro), effects duck the music, and the adventure has area music and
// jingles. Sounds and their settings come from /audio/ (manifest.json) and /adventure/audio/.

let ctx = null,
  master = null,
  musicBus = null,
  sfxBus = null,
  cryBus = null,
  manifest = null,
  muted = false,
  musicLevel = null,
  sfxLevel = null,
  cryLevel = null,
  levels = {
    music: 1,
    sfx: 1,
    cries: 1,
  };
const isCry = (name) => name?.startsWith('cry_'),
  buffers = new Map(),
  loading = new Map(),
  // fixed gains of the music bus and the effect and cry buses, under the levels the player sets
  MUSIC_GAIN = 0.45,
  EFFECT_GAIN = 0.9,
  // every AudioContext the page creates: paused while the page is hidden, resumed after
  contexts = new Set(),
  pausedByUs = new WeakSet();
// AudioContext is replaced by a subclass that registers each new context in contexts
{
  const Base = window.AudioContext || window.webkitAudioContext;
  if (Base) {
    const Tracked = class extends Base {
      constructor(...args) {
        (super(...args), contexts.add(this));
      }
    };
    (window.AudioContext && (window.AudioContext = Tracked), window.webkitAudioContext && (window.webkitAudioContext = Tracked));
  }
}
/** Suspends the running contexts (active false), or resumes the ones suspended here (active true). */
function setPageActive(active) {
  for (const context of contexts) {
    if (context.state === 'closed') {
      contexts.delete(context);
      continue;
    }
    active
      ? pausedByUs.has(context) && (pausedByUs.delete(context), context.resume().catch(() => {}))
      : context.state === 'running' && (pausedByUs.add(context), context.suspend().catch(() => {}));
  }
}
(document.addEventListener('visibilitychange', () => setPageActive(!document.hidden)),
  addEventListener('pagehide', () => setPageActive(false)),
  addEventListener('pageshow', () => {
    document.hidden || setPageActive(true);
  }),
  addEventListener(
    'pointerdown',
    () => {
      if (!document.hidden)
        for (const context of contexts)
          context.state === 'suspended' &&
            (pausedByUs.has(context) || context === ctx) &&
            (pausedByUs.delete(context), context.resume().catch(() => {}));
    },
    true,
  ));
/** Creates the context and the buses (once) and loads the manifest; call it from a user gesture. */
function unlockAudio() {
  (ctx ||
    ((ctx = new (window.AudioContext || window.webkitAudioContext)()),
    (master = ctx.createGain()),
    (master.gain.value = muted ? 0 : 1),
    master.connect(ctx.destination),
    (musicLevel = ctx.createGain()),
    (musicLevel.gain.value = levels.music),
    musicLevel.connect(master),
    (sfxLevel = ctx.createGain()),
    (sfxLevel.gain.value = levels.sfx),
    sfxLevel.connect(master),
    (musicBus = ctx.createGain()),
    (musicBus.gain.value = MUSIC_GAIN),
    musicBus.connect(musicLevel),
    (sfxBus = ctx.createGain()),
    (sfxBus.gain.value = EFFECT_GAIN),
    sfxBus.connect(sfxLevel),
    (cryLevel = ctx.createGain()),
    (cryLevel.gain.value = levels.cries),
    cryLevel.connect(master),
    (cryBus = ctx.createGain()),
    (cryBus.gain.value = EFFECT_GAIN),
    cryBus.connect(cryLevel),
    fetch('pb/audio/manifest.json')
      .then((response) => response.json())
      .then((list) => {
        ((list.sfxSet = new Set(list.sfx)), (manifest = list));
      })
      .catch(() => {})),
    ctx.state === 'suspended' && ctx.resume());
}
/** A MediaStream of the game sound (music, effects and cries), for recording; close() detaches it. */
function audioTap() {
  if (!ctx) return null;
  const destination = ctx.createMediaStreamDestination();
  return (
    musicBus.connect(destination),
    sfxBus.connect(destination),
    cryBus.connect(destination),
    {
      stream: destination.stream,
      close: () => {
        try {
          (musicBus.disconnect(destination), sfxBus.disconnect(destination), cryBus.disconnect(destination));
        } catch {}
      },
    }
  );
}
const quietSpeakers = (quiet) => {
    master && (master.gain.value = quiet || muted ? 0 : 1);
  },
  // the three volume levels, 0 to 1
  setLevels = ({ music = levels.music, sfx = levels.sfx, cries = levels.cries } = {}) => {
    const clamp = (value) => Math.max(0, Math.min(1, value));
    ((levels = {
      music: clamp(music),
      sfx: clamp(sfx),
      cries: clamp(cries),
    }),
      musicLevel &&
        (musicLevel.gain.setTargetAtTime(levels.music, ctx.currentTime, 0.02),
        sfxLevel.gain.setTargetAtTime(levels.sfx, ctx.currentTime, 0.02),
        cryLevel.gain.setTargetAtTime(levels.cries, ctx.currentTime, 0.02)));
  },
  setMuted = (value) => {
    ((muted = value), master && (master.gain.value = value ? 0 : 1));
  };
/** A decoded sound by URL, loaded once (null if it fails). */
function loadBuffer(url) {
  return buffers.has(url)
    ? Promise.resolve(buffers.get(url))
    : (loading.has(url) ||
        loading.set(
          url,
          fetch(url)
            .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject()))
            .then((data) => ctx.decodeAudioData(data))
            .then((buffer) => (buffers.set(url, buffer), buffer))
            .catch(() => (buffers.set(url, null), null)),
        ),
      loading.get(url));
}
const sfxUrl = (name) => `pb/audio/sfx/${name}.mp3`,
  // whether the manifest lists that effect (all are tried until the manifest has loaded)
  hasSfx = (name) => !manifest || manifest.sfxSet.has(name);
function preload(names) {
  if (ctx) for (const name of names) loadBuffer(sfxUrl(name));
}
function preloadJingles(names) {
  if (ctx) {
    for (const name of names) loadBuffer(`pb/adventure/audio/${name}.mp3`);
    loadAreaInfo();
  }
}
/** Plays a buffer on a bus (out) with volume, pan and pitch; returns the source and its gain. */
function play(buffer, { vol = 1, pan = 0, pitch = 1, loop = false, out = sfxBus, at = 0 } = {}) {
  const source = ctx.createBufferSource(),
    gain = ctx.createGain(),
    panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  return (
    (source.buffer = buffer),
    (source.loop = loop),
    (source.playbackRate.value = pitch),
    (gain.gain.value = vol),
    source.connect(gain),
    panner ? ((panner.pan.value = Math.max(-1, Math.min(1, pan))), gain.connect(panner), panner.connect(out)) : gain.connect(out),
    source.start(ctx.currentTime + at),
    {
      src: source,
      g: gain,
    }
  );
}
const MENU_TRACK = 'menu1',
  MENU_VOLUME = 0.6,
  BATTLE_DEFAULT = 'clash',
  BATTLE_TRACKS = [
    ['clash', 'Aether Clash'],
    ['crest', 'Storm Crest'],
    ['summit', 'Summit Banner'],
    ['midnight', 'Midnight Laurels'],
    ['steel', 'Steel Horizon'],
    ['usurper', "Usurper's March"],
    ['title', 'Title Match'],
    ['rivals', 'Trail Rivals'],
    ['stand', 'Last Stand'],
    ['apex', 'Apex'],
    ['rustle', 'Wild Rustle'],
    ['battle2', 'Rival Rush'],
    ['battle3', "Champion's Shadow"],
    ['menu2', 'Open Bracket'],
    ['menu3', 'Queue Pulse'],
    ['menu1', 'Lobby Lights'],
    ['random', 'Shuffle: a different one each battle'],
  ];
/** The player's battle track (pbr.battleMusic); 'random' picks a different one from the last. */
function chooseBattleTrack() {
  let track = BATTLE_DEFAULT;
  try {
    track = JSON.parse(localStorage.getItem('pbr.battleMusic')) || BATTLE_DEFAULT;
  } catch {}
  if (track === 'random') {
    let last = null;
    try {
      last = sessionStorage.getItem('pbr.lastTrack');
    } catch {}
    const choices = BATTLE_TRACKS.filter(([id]) => id !== 'random' && id !== last);
    track = choices[Math.floor(Math.random() * choices.length)][0];
    try {
      sessionStorage.setItem('pbr.lastTrack', track);
    } catch {}
  }
  return BATTLE_TRACKS.some(([id]) => id === track) ? track : BATTLE_DEFAULT;
}
let trackInfoPromise = null;
const loadTrackInfo = () =>
  (trackInfoPromise ||= Promise.all(
    ['menu', 'themes'].map((name) =>
      fetch(`pb/audio/music/${name}.json`).then((response) => (response.ok ? response.json() : Promise.reject())),
    ),
  )
    .then((parts) => Object.assign({}, ...parts))
    .catch(() => ((trackInfoPromise = null), {})));
let menuPlayer = null,
  menuWanted = false;
/** Fades the menu loop in or out; it stays silent while area music plays. */
function menuMusic(on) {
  ((menuWanted = on),
    areaPlayer && (on = false),
    ctx &&
      (menuPlayer ||
        ((menuPlayer = {
          g: ctx.createGain(),
        }),
        (menuPlayer.g.gain.value = 0),
        menuPlayer.g.connect(musicBus),
        Promise.all([loadBuffer(`pb/audio/music/${MENU_TRACK}.mp3`), fetch('pb/audio/music/menu.json').then((response) => response.json())])
          .then(([buffer, info]) => {
            const loop = info?.[MENU_TRACK];
            if (!buffer || !loop) return;
            const source = ctx.createBufferSource();
            ((source.buffer = buffer),
              (source.loop = true),
              (source.loopStart = loop.loopStart),
              (source.loopEnd = loop.loopEnd),
              source.connect(menuPlayer.g),
              source.start(0, loop.loopStart),
              (menuPlayer.src = source),
              menuMusic(menuWanted));
          })
          .catch(() => {})),
      menuPlayer.g.gain.cancelScheduledValues(ctx.currentTime),
      menuPlayer.g.gain.setTargetAtTime(on ? MENU_VOLUME : 0, ctx.currentTime, on ? 0.8 : 0.25)));
}
let areaPlayer = null,
  areaInfoPromise = null;
const loadAreaInfo = () =>
  (areaInfoPromise ||= fetch('pb/adventure/audio/music.json')
    .then((response) => (response.ok ? response.json() : Promise.reject()))
    .catch(() => ((areaInfoPromise = null), {})));
/** Switches the adventure's area music (null: back to the menu music). */
function areaMusic(name) {
  if ((areaPlayer?.name || null) === (name || null)) return;
  const previous = areaPlayer;
  if (
    ((areaPlayer = name
      ? {
          name: name,
          g: null,
          src: null,
        }
      : null),
    ctx && previous?.g)
  ) {
    (previous.g.gain.cancelScheduledValues(ctx.currentTime), previous.g.gain.setTargetAtTime(0, ctx.currentTime, 0.35));
    try {
      previous.src?.stop(ctx.currentTime + 1.6);
    } catch {}
  }
  if (!areaPlayer) {
    menuMusic(menuWanted);
    return;
  }
  menuPlayer &&
    ctx &&
    (menuPlayer.g.gain.cancelScheduledValues(ctx.currentTime), menuPlayer.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3));
  const current = areaPlayer;
  ctx &&
    Promise.all([loadBuffer(`pb/adventure/audio/${name}.mp3`), loadAreaInfo()])
      .then(([buffer, info]) => {
        const loop = info[name];
        if (areaPlayer !== current || !buffer || !loop) return;
        ((current.g = ctx.createGain()), (current.g.gain.value = 0), current.g.connect(musicBus));
        const source = ctx.createBufferSource();
        ((source.buffer = buffer),
          (source.loop = true),
          (source.loopStart = loop.loopStart),
          (source.loopEnd = loop.loopEnd),
          source.connect(current.g),
          source.start(0, loop.loopStart),
          (current.src = source),
          current.g.gain.setTargetAtTime(0.85, ctx.currentTime, 0.5));
      })
      .catch(() => {});
}
/** Plays a jingle, with the area music lowered while it lasts. */
function areaJingle(name) {
  ctx &&
    Promise.all([loadBuffer(`pb/adventure/audio/${name}.mp3`), loadAreaInfo()])
      .then(([buffer, info]) => {
        if (!buffer) return;
        const seconds = info[name]?.seconds || buffer.duration,
          area = areaPlayer,
          now = ctx.currentTime;
        (area?.g &&
          (area.g.gain.cancelScheduledValues(now),
          area.g.gain.setTargetAtTime(0.08, now, 0.08),
          area.g.gain.setTargetAtTime(0.85, now + seconds - 0.6, 0.6)),
          play(buffer, {
            vol: 1,
            out: musicBus,
          }));
      })
      .catch(() => {});
}
const PREVIEW_SECONDS = 25;
let preview = null;
/** Plays the first 25 s of a battle track for the settings; returns a function that stops it. */
function previewTrack(id, onEnd) {
  if ((stopPreview(), !ctx || !BATTLE_TRACKS.some(([track]) => track === id) || id === 'random')) return () => {};
  const current = {
    stopped: false,
    srcs: [],
    g: ctx.createGain(),
    onEnd: onEnd,
  };
  return (
    (preview = current),
    (current.g.gain.value = 0),
    current.g.connect(musicBus),
    menuPlayer && (menuPlayer.g.gain.cancelScheduledValues(ctx.currentTime), menuPlayer.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2)),
    loadTrackInfo()
      .then(async (allInfo) => {
        const info = allInfo[id],
          [loopBuffer, introBuffer] = await Promise.all([
            loadBuffer(`pb/audio/music/${id}.mp3`),
            info?.introSeconds ? loadBuffer(`pb/audio/music/${id}_intro.mp3`) : null,
          ]);
        if (current.stopped || !loopBuffer) {
          !loopBuffer && !current.stopped && stopPreview();
          return;
        }
        const start = ctx.currentTime + 0.03,
          startSource = (buffer, when, offset, loop) => {
            const source = ctx.createBufferSource();
            ((source.buffer = buffer),
              (source.loop = loop),
              loop && info && ((source.loopStart = info.loopStart), (source.loopEnd = info.loopEnd)),
              source.connect(current.g),
              source.start(when, offset),
              current.srcs.push(source));
          };
        (introBuffer && startSource(introBuffer, start, 0, false),
          startSource(loopBuffer, introBuffer ? start + info.introSeconds : start, introBuffer ? info.loopStart : 0, true));
        const volume = info?.vol ?? 1;
        (current.g.gain.setValueAtTime(0, start),
          current.g.gain.linearRampToValueAtTime(volume, start + 0.4),
          current.g.gain.setValueAtTime(volume, start + PREVIEW_SECONDS - 1.5),
          current.g.gain.linearRampToValueAtTime(0, start + PREVIEW_SECONDS),
          (current.timer = setTimeout(
            () => {
              preview === current && stopPreview();
            },
            PREVIEW_SECONDS * 1e3 + 100,
          )));
      })
      .catch(() => {
        preview === current && stopPreview();
      }),
    () => {
      preview === current && stopPreview();
    }
  );
}
function stopPreview() {
  const current = preview;
  if (current) {
    ((preview = null), (current.stopped = true), clearTimeout(current.timer));
    try {
      (current.g.gain.cancelScheduledValues(ctx.currentTime), current.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08));
    } catch {}
    for (const source of current.srcs)
      try {
        source.stop(ctx.currentTime + 0.4);
      } catch {}
    (menuPlayer && menuMusic(menuWanted), current.onEnd?.());
  }
}
const previewing = () => !!preview;
/** A short blip for the interface. */
function uiBlip(volume = 1) {
  if (!ctx || !sfxBus) return;
  const now = ctx.currentTime,
    oscillator = ctx.createOscillator(),
    gain = ctx.createGain();
  ((oscillator.type = 'square'),
    oscillator.frequency.setValueAtTime(1180, now),
    oscillator.frequency.setValueAtTime(1570, now + 0.025),
    gain.gain.setValueAtTime(1e-4, now),
    gain.gain.exponentialRampToValueAtTime(0.07 * volume, now + 0.004),
    gain.gain.exponentialRampToValueAtTime(1e-4, now + 0.075),
    oscillator.connect(gain),
    gain.connect(sfxBus),
    oscillator.start(now),
    oscillator.stop(now + 0.09));
}
/** The catch sounds, made with oscillators: 'wobble' as the ball shakes, 'lock' as it locks. */
function catchSound(kind) {
  if (!ctx || !sfxBus) return;
  const now = ctx.currentTime,
    tone = (type, from, to, delay, length, peak) => {
      const oscillator = ctx.createOscillator(),
        gain = ctx.createGain();
      ((oscillator.type = type),
        oscillator.frequency.setValueAtTime(from, now + delay),
        oscillator.frequency.exponentialRampToValueAtTime(to, now + delay + length),
        gain.gain.setValueAtTime(1e-4, now + delay),
        gain.gain.exponentialRampToValueAtTime(peak, now + delay + 0.004),
        gain.gain.exponentialRampToValueAtTime(1e-4, now + delay + length),
        oscillator.connect(gain),
        gain.connect(sfxBus),
        oscillator.start(now + delay),
        oscillator.stop(now + delay + length + 0.02));
    };
  (kind === 'wobble' && (tone('triangle', 260, 170, 0, 0.07, 0.35), tone('triangle', 230, 150, 0.11, 0.07, 0.3)),
    kind === 'lock' &&
      (tone('square', 2200, 1600, 0, 0.03, 0.12),
      tone('square', 1100, 700, 0.035, 0.06, 0.12),
      tone('triangle', 330, 220, 0.03, 0.12, 0.3)));
}
function playSfx(name, volume = 1, pitch = 1) {
  ctx &&
    hasSfx(name) &&
    loadBuffer(sfxUrl(name)).then(
      (buffer) =>
        buffer &&
        play(buffer, {
          vol: volume,
          pitch: pitch,
          out: isCry(name) ? cryBus : sfxBus,
        }),
    );
}
/**
 * The sound of one battle. update() plays the battle's new audio events (looping sounds start and stop, others play with a
 * slightly random pitch and lower the music as the manifest says); startMusic(), ko() (the music stops, a fanfare plays) and
 * stop().
 */
function battleAudio(battle) {
  let played = 0,
    music = null,
    loops = new Map(),
    ended = false,
    seed = 1;
  const stoppedEarly = new Set(),
    random = () => ((seed = Math.imul(seed ^ 2654435769, 2654435761) >>> 0), seed / 4294967296),
    duck = (name) => {
      const depth = manifest?.duckers?.[name];
      if (depth == null || !musicBus) return;
      const duration = (manifest.duckLen?.[name] ?? 90) / 100,
        now = ctx.currentTime;
      (musicBus.gain.cancelScheduledValues(now),
        musicBus.gain.setTargetAtTime(MUSIC_GAIN * depth, now, 0.03),
        musicBus.gain.setTargetAtTime(MUSIC_GAIN, now + duration, 0.25));
    },
    player = {
      startMusic() {
        if (!ctx || music) return;
        if (battle.advTrack) {
          loadAreaInfo()
            .then(async (allInfo) => {
              const track = battle.advTrack.find((name) => allInfo[name]),
                info = allInfo[track];
              if (!track) return;
              const buffer = await loadBuffer(`pb/adventure/audio/${track}.mp3`);
              if (!buffer || ended || player.stopped || music) return;
              const gain = ctx.createGain();
              ((gain.gain.value = 1), gain.connect(musicBus));
              const source = ctx.createBufferSource();
              ((source.buffer = buffer),
                (source.loop = true),
                (source.loopStart = info.loopStart),
                (source.loopEnd = info.loopEnd),
                source.connect(gain),
                source.start(ctx.currentTime + 0.03, 0),
                (music = {
                  g: gain,
                  stop: (when = 0) => {
                    try {
                      source.stop(when);
                    } catch {}
                  },
                }));
            })
            .catch(() => {});
          return;
        }
        const battleTrack = chooseBattleTrack();
        loadTrackInfo()
          .then(async (allInfo) => {
            const info = allInfo[battleTrack],
              [loopBuffer, introBuffer] = await Promise.all([
                loadBuffer(`pb/audio/music/${battleTrack}.mp3`),
                info?.introSeconds ? loadBuffer(`pb/audio/music/${battleTrack}_intro.mp3`) : null,
              ]);
            if (!loopBuffer || ended || player.stopped || music) return;
            const gain = ctx.createGain(),
              sources = [],
              start = ctx.currentTime + 0.03;
            ((gain.gain.value = info?.vol ?? 1), gain.connect(musicBus));
            const startSource = (buffer, when, offset, loop) => {
              const source = ctx.createBufferSource();
              ((source.buffer = buffer),
                (source.loop = loop),
                loop && info && ((source.loopStart = info.loopStart), (source.loopEnd = info.loopEnd)),
                source.connect(gain),
                source.start(when, offset),
                sources.push(source));
            };
            (introBuffer && startSource(introBuffer, start, 0, false),
              startSource(loopBuffer, introBuffer ? start + info.introSeconds : start, introBuffer ? info.loopStart : 0, true),
              (music = {
                g: gain,
                stop: (when = 0) => {
                  for (const source of sources)
                    try {
                      source.stop(when);
                    } catch {}
                },
              }));
          })
          .catch(() => {});
      },
      update(skipLate = false) {
        if (!ctx) return;
        const events = battle.audio;
        for (; played < events.length; played++) {
          const event = events[played];
          if (event.name && !hasSfx(event.name)) continue;
          if (event.loop === 'start') {
            (stoppedEarly.delete(event.id),
              loadBuffer(sfxUrl(event.name)).then((loaded) => {
                stoppedEarly.delete(event.id) ||
                  (loaded &&
                    !loops.has(event.id) &&
                    !player.stopped &&
                    loops.set(
                      event.id,
                      play(loaded, {
                        vol: event.vol,
                        pan: event.pan,
                        loop: true,
                      }),
                    ));
              }));
            continue;
          }
          if (event.loop === 'stop') {
            const loop = loops.get(event.id);
            loop
              ? (loop.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03), loop.src.stop(ctx.currentTime + 0.15), loops.delete(event.id))
              : stoppedEarly.add(event.id);
            continue;
          }
          if (event.fx || !event.name || (skipLate && battle.frame - event.f > 15)) continue;
          const pitch = (event.pitch || 1) * (0.94 + 0.12 * random()),
            buffer = buffers.get(sfxUrl(event.name)),
            out = isCry(event.name) ? cryBus : sfxBus;
          (buffer
            ? play(buffer, {
                vol: event.vol,
                pan: event.pan,
                pitch: pitch,
                out: out,
              })
            : buffer === void 0 &&
              loadBuffer(sfxUrl(event.name)).then(
                (loaded) =>
                  loaded &&
                  play(loaded, {
                    vol: event.vol * 0.8,
                    pan: event.pan,
                    pitch: pitch,
                    out: out,
                  }),
              ),
            duck(event.name));
        }
        !ended && battle.over && ((ended = true), player.ko());
      },
      ko() {
        (music && (music.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15), music.stop(ctx.currentTime + 1), (music = null)),
          !battle.advTrack &&
            loadBuffer('pb/audio/music/fanfare.mp3').then(
              (buffer) =>
                buffer &&
                !player.stopped &&
                play(buffer, {
                  out: musicBus,
                  vol: 1.6,
                }),
            ));
      },
      stop() {
        ((player.stopped = true), music && (music.stop(), (music = null)));
        for (const loop of loops.values()) loop.src.stop();
        loops.clear();
      },
    };
  return player;
}
export {
  BATTLE_DEFAULT,
  BATTLE_TRACKS,
  areaJingle,
  areaMusic,
  audioTap,
  battleAudio,
  catchSound,
  menuMusic,
  playSfx,
  preload,
  preloadJingles,
  previewTrack,
  previewing,
  quietSpeakers,
  setLevels,
  setMuted,
  stopPreview,
  uiBlip,
  unlockAudio,
};
