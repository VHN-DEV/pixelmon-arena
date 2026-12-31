// Sound effects synthesized with Web Audio (no audio files, works offline). Music, jingles and menu clicks are pixelmon-battle's
// (src/features/battle/pb/pb-sound.js replaces PG.Audio.music and part of PG.Audio.sfx once its sounds have loaded).
// Browsers only allow audio after a user gesture, so the context starts on the first key / tap.
(function () {
  const SAVE_KEY = 'pg-audio';
  let ac = null, master, sfxGain, noiseBuf;
  const settings = { music: 0.35, sfx: 0.6, muted: false };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* storage unavailable */ }

  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.connect(ac.destination);
    sfxGain = ac.createGain(); sfxGain.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVolumes();
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, init, { capture: true, passive: true }));

  function applyVolumes() {
    if (!ac) return;
    const t = ac.currentTime;
    master.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.05);
    sfxGain.gain.setTargetAtTime(settings.sfx, t, 0.05);
  }

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // ---------- primitives ----------
  // A tone with a quick attack and exponential decay. slide: frequency to glide to.
  function tone(freq, dur, { type = 'square', vol = 0.2, slide, at = 0, attack = 0.005, out = sfxGain, detune = 0 } = {}) {
    if (!ac) return;
    const t = ac.currentTime + at;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // Filtered noise burst (whooshes, hits, explosions, drums). sweep: filter frequency to glide to.
  function noise(dur, { vol = 0.3, filter = 'lowpass', freq = 1200, sweep, q = 1, at = 0, out = sfxGain, attack = 0.003 } = {}) {
    if (!ac) return;
    const t = ac.currentTime + at;
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, sweep), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  const arp = (notes, step, opts) => notes.forEach((n, i) => tone(midi(n), opts.dur || step * 1.6, { ...opts, at: (opts.at || 0) + i * step }));

  // ---------- sound effects ----------
  const lastPlay = {};
  const throttle = (key, ms) => { const now = performance.now(); if (lastPlay[key] && now - lastPlay[key] < ms) return true; lastPlay[key] = now; return false; };

  // The sound of each type's attack.
  const TYPE_SFX = {
    fire: () => { noise(0.45, { filter: 'bandpass', freq: 600, sweep: 2600, vol: 0.35, q: 0.8 }); tone(140, 0.3, { type: 'sawtooth', vol: 0.08, slide: 80 }); },
    water: () => { for (let i = 0; i < 3; i++) tone(500 + i * 120, 0.12, { type: 'sine', vol: 0.18, slide: 900 + i * 150, at: i * 0.06 }); noise(0.25, { filter: 'highpass', freq: 2500, vol: 0.12 }); },
    grass: () => { noise(0.3, { filter: 'highpass', freq: 3000, sweep: 6000, vol: 0.18 }); tone(700, 0.15, { type: 'triangle', vol: 0.1, slide: 1100 }); },
    electric: () => { for (let i = 0; i < 5; i++) tone(900 + Math.random() * 900, 0.05, { type: 'square', vol: 0.09, at: i * 0.035 }); noise(0.2, { filter: 'highpass', freq: 4000, vol: 0.15 }); },
    ice: () => { tone(1568, 0.4, { type: 'sine', vol: 0.12 }); tone(2093, 0.4, { type: 'sine', vol: 0.09, at: 0.05 }); tone(2637, 0.5, { type: 'triangle', vol: 0.06, at: 0.1 }); },
    fighting: () => { noise(0.12, { filter: 'lowpass', freq: 900, vol: 0.4 }); tone(180, 0.12, { type: 'square', vol: 0.12, slide: 90 }); },
    poison: () => { for (let i = 0; i < 4; i++) tone(240 + Math.random() * 160, 0.1, { type: 'sine', vol: 0.16, slide: 480, at: i * 0.07 }); },
    ground: () => { noise(0.5, { filter: 'lowpass', freq: 400, sweep: 80, vol: 0.5 }); tone(70, 0.4, { type: 'sine', vol: 0.3, slide: 40 }); },
    flying: () => noise(0.4, { filter: 'bandpass', freq: 400, sweep: 2400, vol: 0.3, q: 2 }),
    psychic: () => { tone(400, 0.45, { type: 'sine', vol: 0.15, slide: 1000 }); tone(404, 0.45, { type: 'sine', vol: 0.12, slide: 1010, detune: 30 }); },
    bug: () => { for (let i = 0; i < 6; i++) tone(220, 0.04, { type: 'square', vol: 0.08, at: i * 0.03 }); },
    rock: () => { noise(0.25, { filter: 'lowpass', freq: 600, vol: 0.45 }); tone(110, 0.2, { type: 'triangle', vol: 0.2, slide: 60 }); },
    ghost: () => { tone(300, 0.6, { type: 'triangle', vol: 0.14, slide: 120 }); tone(305, 0.6, { type: 'sine', vol: 0.1, slide: 118 }); },
    dragon: () => { tone(110, 0.5, { type: 'sawtooth', vol: 0.16, slide: 220 }); noise(0.5, { filter: 'bandpass', freq: 300, sweep: 1200, vol: 0.25 }); },
    normal: () => { noise(0.1, { filter: 'bandpass', freq: 1500, vol: 0.25 }); tone(500, 0.08, { type: 'square', vol: 0.08, slide: 300 }); },
  };

  const SFX = {
    // a move being used
    move(mv) {
      if (throttle('move', 40)) return;
      switch (mv.kind) {
        case 'buff': arp([60, 64, 67, 72], 0.06, { type: 'square', vol: 0.1 }); return;
        case 'debuff': arp([72, 67, 64, 60], 0.06, { type: 'square', vol: 0.1 }); return;
        case 'heal': arp([72, 76, 79, 84, 88], 0.07, { type: 'triangle', vol: 0.15 }); return;
        case 'none': tone(300, 0.2, { type: 'sine', vol: 0.15, slide: 600 }); tone(600, 0.2, { type: 'sine', vol: 0.12, slide: 300, at: 0.2 }); return;
        case 'melee': case 'dash': noise(0.18, { filter: 'bandpass', freq: 800, sweep: 3000, vol: 0.22, q: 1.5 }); break;
        case 'projectile': tone(900, 0.18, { type: 'square', vol: 0.06, slide: 400 }); break;
        case 'strike': tone(300, mv.delay || 0.8, { type: 'triangle', vol: 0.1, slide: 900 }); break;
        case 'area': noise(0.5, { filter: 'lowpass', freq: 300, sweep: 1500, vol: 0.3 }); break;
      }
      (TYPE_SFX[mv.type] || TYPE_SFX.normal)();
    },
    // damage landed; eff = type effectiveness
    hit(eff, contact) {
      if (throttle('hit', 50)) return;
      noise(0.14, { filter: 'lowpass', freq: contact ? 1400 : 2200, vol: eff === 0 ? 0.1 : 0.35 });
      tone(160, 0.15, { type: 'sine', vol: 0.3, slide: 50 });
      if (eff > 1) { tone(880, 0.08, { type: 'square', vol: 0.12, at: 0.05 }); tone(1320, 0.12, { type: 'square', vol: 0.12, at: 0.11 }); }
      else if (eff > 0 && eff < 1) tone(220, 0.15, { type: 'triangle', vol: 0.1, slide: 160, at: 0.04 });
    },
    boom() { if (throttle('boom', 80)) return; noise(0.6, { filter: 'lowpass', freq: 900, sweep: 60, vol: 0.55 }); tone(90, 0.5, { type: 'sine', vol: 0.4, slide: 35 }); },
    poison() { if (throttle('tick', 120)) return; tone(330, 0.1, { type: 'sine', vol: 0.12, slide: 200 }); },
    burn() { if (throttle('tick', 120)) return; noise(0.12, { filter: 'bandpass', freq: 1500, vol: 0.15 }); },
    faint() { tone(500, 0.7, { type: 'square', vol: 0.12, slide: 70 }); tone(250, 0.7, { type: 'triangle', vol: 0.12, slide: 40 }); },
    sendOut() { noise(0.2, { filter: 'highpass', freq: 3000, vol: 0.18 }); arp([67, 74], 0.07, { type: 'square', vol: 0.09 }); },
    // tia đỏ thu Pokémon: tiếng tia rít trầm dần, rồi bóng đóng "tách" lúc Pokémon vào hẳn (khoảng 0,7 s, theo RECALL_T trong battle-engine.js)
    recall() { tone(1500, 0.5, { type: 'sawtooth', vol: 0.05, slide: 260 }); noise(0.5, { filter: 'highpass', freq: 4000, sweep: 1200, vol: 0.1 }); tone(1200, 0.04, { type: 'square', vol: 0.1, at: 0.7 }); },
    // Pokémon shiny ra sân: tiếng lấp lánh
    shiny() { arp([91, 96, 100, 103], 0.06, { type: 'triangle', vol: 0.1 }); tone(midi(103), 0.4, { type: 'sine', vol: 0.08, at: 0.24 }); },
    throwBall() { noise(0.3, { filter: 'bandpass', freq: 600, sweep: 2000, vol: 0.2, q: 2 }); },
    shake() { tone(1200, 0.04, { type: 'square', vol: 0.12 }); tone(900, 0.05, { type: 'square', vol: 0.1, at: 0.06 }); },
    caught() { arp([72, 76, 79, 84], 0.09, { type: 'square', vol: 0.14 }); tone(midi(84), 0.6, { type: 'triangle', vol: 0.15, at: 0.36 }); },
    breakFree() { noise(0.2, { filter: 'highpass', freq: 1500, vol: 0.25 }); tone(400, 0.2, { type: 'square', vol: 0.1, slide: 150 }); },
    victory() {
      const n = [[67, 0], [67, 0.12], [67, 0.24], [72, 0.36], [76, 0.66], [74, 0.84], [79, 1.02]];
      n.forEach(([m, at], i) => tone(midi(m), i === n.length - 1 ? 0.8 : 0.22, { type: 'square', vol: 0.13, at }));
      [48, 55, 60].forEach((m, i) => tone(midi(m), 1.6, { type: 'triangle', vol: 0.12, at: i * 0.36 }));
    },
    defeat() { arp([64, 62, 60, 55], 0.22, { type: 'triangle', vol: 0.14, dur: 0.4 }); },
    levelUp() { arp([72, 76, 79, 84, 79, 84], 0.07, { type: 'square', vol: 0.12 }); },
    heal() { [[71, 0], [71, 0.18], [71, 0.36], [67, 0.54], [76, 0.72], [74, 0.9]].forEach(([m, at]) => tone(midi(m), 0.3, { type: 'square', vol: 0.11, at })); },
    coin() { tone(midi(83), 0.08, { type: 'square', vol: 0.12 }); tone(midi(88), 0.35, { type: 'square', vol: 0.12, at: 0.08 }); },
    click() { if (throttle('click', 30)) return; tone(1100, 0.04, { type: 'square', vol: 0.06 }); },
    talk() { if (throttle('talk', 45)) return; tone(700 + Math.random() * 200, 0.03, { type: 'square', vol: 0.04 }); },
    door() { tone(midi(64), 0.12, { type: 'triangle', vol: 0.15 }); tone(midi(71), 0.2, { type: 'triangle', vol: 0.15, at: 0.1 }); },
    error() { tone(150, 0.2, { type: 'square', vol: 0.12 }); },
    clash() { this.boom(); tone(1500, 0.3, { type: 'sine', vol: 0.12, slide: 400 }); },
    // lá chắn trainer bật lên: tiếng "ting" kim loại ngắn
    shield() { if (throttle('shield', 150)) return; tone(1600, 0.16, { type: 'triangle', vol: 0.12, slide: 2400 }); noise(0.08, { filter: 'highpass', freq: 5000, vol: 0.08 }); },
    // crowd roar: a swell of filtered noise
    cheer(amount = 0.6) {
      if (throttle('cheer', 600)) return;
      noise(1.2, { filter: 'bandpass', freq: 900, sweep: 1600, vol: 0.12 + amount * 0.18, q: 0.6, attack: 0.15 });
      noise(0.9, { filter: 'highpass', freq: 3000, vol: 0.05 + amount * 0.06, attack: 0.1, at: 0.1 });
    },
    badge() { this.victory(); arp([84, 88, 91, 96], 0.1, { type: 'triangle', vol: 0.12, at: 1.6 }); },
  };

  PG.Audio = {
    settings, SFX,
    sfx(name, ...args) { try { if (ac && !settings.muted && SFX[name]) SFX[name](...args); } catch (e) { /* never let audio break the game */ } },
    music() { /* pb-sound.js: area music of pixelmon-battle */ },
    set(key, value) { settings[key] = value; save(); applyVolumes(); PG.Audio.onSettingsChange?.(); },
    toggleMute() { settings.muted = !settings.muted; save(); applyVolumes(); PG.Audio.onSettingsChange?.(); return settings.muted; },
    // âm thanh của engine trận mới theo cùng âm lượng (src/features/battle/pb/pb-sound.js gắn vào)
    onSettingsChange: null,
  };
})();
