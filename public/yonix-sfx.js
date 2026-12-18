// public/yonix-sfx.js — Centralized Audio Engine for Yonix Mini-Jeux & Miaouss Boxes
// Real MP3 sample bank + CS2-style procedural roulette/impact synthesis + independent buses + safe lifecycle
(function () {
  if (window.YonixSFX && window.YonixSFX.__v2) return;

  const STORAGE_KEY = 'yonix_sfx_settings_v2';
  const LEGACY_MUTE_KEY = 'yonix_sfx_muted';
  const LEGACY_BOX_KEY = 'yonix_boxes_sound_v1';

  const SAMPLE_URLS = {
    explosion: '/audio/explosion.mp3',
    cardSlide: '/audio/card-slide.mp3',
    gemPop:    '/audio/gem-pop.mp3',
    winChime:  '/audio/win-chime.mp3',
    cardDraw:  '/audio/card-draw.mp3',
  };

  function loadSettings() {
    const def = {
      muted: false,
      masterVol: 0.85,
      rouletteOn: true,
      rouletteVol: 0.90,
      gamesOn: true,
      gamesVol: 0.90,
      fxOn: true,
      fxVol: 0.88,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Object.assign(def, parsed);
      }
      if (localStorage.getItem(LEGACY_MUTE_KEY) === '1' || localStorage.getItem(LEGACY_BOX_KEY) === '0') {
        def.muted = true;
      }
    } catch (_) {}
    return def;
  }

  let settings = loadSettings();

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      localStorage.setItem(LEGACY_MUTE_KEY, settings.muted ? '1' : '0');
      localStorage.setItem(LEGACY_BOX_KEY, settings.muted ? '0' : '1');
    } catch (_) {}
    listeners.forEach((fn) => { try { fn(getSettings()); } catch (_) {} });
  }

  function getSettings() {
    return Object.assign({}, settings);
  }

  const listeners = new Set();
  let ctx = null;
  let comp = null;
  let buses = { master: null, roulette: null, games: null, fx: null };
  const buffers = {};
  let preloadPromise = null;
  let noiseBuf = null;
  const activeVoices = new Set();
  const sampleCount = {};
  const lastPlayedAt = {};
  let unlocked = false;

  function ensureContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-12, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.14, ctx.currentTime);

      buses.master = ctx.createGain();
      buses.roulette = ctx.createGain();
      buses.games = ctx.createGain();
      buses.fx = ctx.createGain();

      buses.roulette.connect(buses.master);
      buses.games.connect(buses.master);
      buses.fx.connect(buses.master);
      buses.master.connect(comp);
      comp.connect(ctx.destination);
      applyBusGains();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function applyBusGains() {
    if (!ctx || !buses.master) return;
    const t = ctx.currentTime;
    const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    buses.master.gain.setTargetAtTime(settings.muted ? 0 : clamp(settings.masterVol), t, 0.015);
    buses.roulette.gain.setTargetAtTime(settings.rouletteOn ? clamp(settings.rouletteVol) : 0, t, 0.015);
    buses.games.gain.setTargetAtTime(settings.gamesOn ? clamp(settings.gamesVol) : 0, t, 0.015);
    buses.fx.gain.setTargetAtTime(settings.fxOn ? clamp(settings.fxVol) : 0, t, 0.015);
  }

  function getNoiseBuffer(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = Math.floor(c.sampleRate * 1.0);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function preload() {
    if (preloadPromise) return preloadPromise;
    preloadPromise = Promise.all(
      Object.entries(SAMPLE_URLS).map(async ([key, url]) => {
        try {
          const res = await fetch(url, { cache: 'force-cache' });
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const c = ensureContext();
          if (!c) return;
          const decoded = await c.decodeAudioData(arr.slice(0));
          buffers[key] = decoded;
        } catch (_) {}
      })
    );
    return preloadPromise;
  }

  function unlockOnGesture() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    unlocked = true;
    ensureContext();
    preload();
  }

  // Only unlock & preload AFTER a real user gesture (no autoplay violations)
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
    window.addEventListener(ev, unlockOnGesture, { once: true, passive: true });
  });

  function canPlay(cat) {
    if (settings.muted) return false;
    if (cat === 'roulette' && !settings.rouletteOn) return false;
    if (cat === 'games' && !settings.gamesOn) return false;
    if (cat === 'fx' && !settings.fxOn) return false;
    return true;
  }

  function trackVoice(node, cat, key) {
    const rec = { node, cat, key };
    activeVoices.add(rec);
    if (key) sampleCount[key] = (sampleCount[key] || 0) + 1;
    node.addEventListener('ended', () => {
      activeVoices.delete(rec);
      if (key && sampleCount[key] > 0) sampleCount[key]--;
    }, { once: true });
    return rec;
  }

  function stopCategory(cat) {
    for (const rec of [...activeVoices]) {
      if (!cat || rec.cat === cat) {
        try { rec.node.stop(); } catch (_) {}
        activeVoices.delete(rec);
        if (rec.key && sampleCount[rec.key] > 0) sampleCount[rec.key]--;
      }
    }
  }

  function stopAll() {
    stopCategory(null);
  }

  // Automatic cleanup when switching pages or hiding tab
  window.addEventListener('pagehide', stopAll);
  window.addEventListener('beforeunload', stopAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAll();
  });

  function throttled(id, minMs) {
    const now = performance.now();
    if (lastPlayedAt[id] && now - lastPlayedAt[id] < minMs) return true;
    lastPlayedAt[id] = now;
    return false;
  }

  function playSample(key, opts = {}) {
    const cat = opts.bus || 'fx';
    if (!canPlay(cat)) return false;
    const c = ensureContext();
    const buf = buffers[key];
    if (!c || !buf) return false;

    const maxPoly = opts.maxPoly || 4;
    if ((sampleCount[key] || 0) >= maxPoly) return false;
    if (opts.cooldownMs && throttled('smp_' + key, opts.cooldownMs)) return false;

    const dest = buses[cat] || buses.master;
    const t0 = c.currentTime + (opts.delay || 0);
    const src = c.createBufferSource();
    src.buffer = buf;
    if (opts.rate) src.playbackRate.setValueAtTime(opts.rate, t0);

    const g = c.createGain();
    const vol = opts.gain ?? 0.9;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + (opts.attack || 0.006));

    const maxDur = opts.maxDur ? Math.min(buf.duration / (opts.rate || 1), opts.maxDur) : null;
    if (maxDur && maxDur > 0.06) {
      g.gain.setValueAtTime(vol, t0 + Math.max(0.01, maxDur - 0.08));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + maxDur);
    }

    if (opts.filterFreq) {
      const flt = c.createBiquadFilter();
      flt.type = opts.filterType || 'lowpass';
      flt.frequency.setValueAtTime(opts.filterFreq, t0);
      src.connect(flt);
      flt.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(dest);
    trackVoice(src, cat, key);
    try {
      if (maxDur) {
        src.start(t0, opts.offset || 0, maxDur + 0.02);
      } else {
        src.start(t0, opts.offset || 0);
      }
    } catch (_) {}
    return true;
  }

  function tone(freq, dur, opts = {}) {
    const cat = opts.bus || 'fx';
    if (!canPlay(cat)) return;
    const c = ensureContext();
    if (!c) return;
    const dest = buses[cat] || buses.master;
    const t0 = c.currentTime + (opts.delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t0 + dur);
    }
    const vol = opts.gain ?? 0.14;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest);
    trackVoice(osc, cat, opts.voiceKey || null);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur, opts = {}) {
    const cat = opts.bus || 'fx';
    if (!canPlay(cat)) return;
    const c = ensureContext();
    if (!c) return;
    const dest = buses[cat] || buses.master;
    const t0 = c.currentTime + (opts.delay || 0);
    const src = c.createBufferSource();
    src.buffer = getNoiseBuffer(c);
    const flt = c.createBiquadFilter();
    flt.type = opts.filterType || 'lowpass';
    flt.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.endFreq) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), t0 + dur);
    }
    if (opts.q) flt.Q.setValueAtTime(opts.q, t0);
    const g = c.createGain();
    const vol = opts.gain ?? 0.18;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    trackVoice(src, cat, null);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ─── PUBLIC API ───
  const SFX = {
    __v2: true,
    preload,
    unlock: unlockOnGesture,
    stopAll,
    stopCategory,
    getSettings,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setMuted(flag) {
      settings.muted = Boolean(flag);
      applyBusGains();
      saveSettings();
      return settings.muted;
    },
    toggleMute() {
      const next = !settings.muted;
      settings.muted = next;
      if (!next) unlockOnGesture();
      applyBusGains();
      saveSettings();
      if (!next) SFX.click();
      return next;
    },
    isMuted: () => settings.muted,
    isSoundOn: () => !settings.muted,
    update(patch) {
      Object.assign(settings, patch || {});
      applyBusGains();
      saveSettings();
    },

    // UI Click
    click() {
      if (throttled('ui_click', 45)) return;
      tone(540, 0.048, { type: 'triangle', gain: 0.07, endFreq: 280, bus: 'fx' });
    },

    // ─── BLACKJACK ("Prendre une carte.mp3") ───
    cardDraw(opts = {}) {
      if (throttled('bj_card', 40)) return;
      const rate = opts.isDealer ? 0.96 + Math.random() * 0.05 : 1.0 + Math.random() * 0.06;
      const ok = playSample('cardDraw', {
        bus: 'games',
        rate,
        gain: opts.gain ?? 0.92,
        maxDur: 0.85,
        maxPoly: 3,
      });
      if (!ok) {
        // Fallback if sample still decoding
        noiseBurst(0.065, { bus: 'games', freq: 2100, filterType: 'bandpass', gain: 0.14 });
        tone(210, 0.04, { bus: 'games', endFreq: 130, gain: 0.06 });
      }
    },
    cardFlip() {
      const ok = playSample('cardSlide', {
        bus: 'games',
        rate: 1.08,
        gain: 0.72,
        maxDur: 0.42,
        maxPoly: 2,
      });
      if (!ok) noiseBurst(0.08, { bus: 'games', freq: 1800, filterType: 'bandpass', gain: 0.12 });
    },

    // ─── MINES & TOWERS ───
    gem(streak = 1) {
      const rate = Math.min(1.30, 0.95 + Math.max(0, streak - 1) * 0.04);
      const ok = playSample('gemPop', {
        bus: 'games',
        rate,
        gain: 0.88,
        maxDur: 0.9,
        maxPoly: 3,
      });
      if (!ok) {
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
        const f = scale[Math.min(scale.length - 1, Math.max(0, streak - 1))];
        tone(f, 0.16, { bus: 'games', gain: 0.13 });
        tone(f * 1.5, 0.22, { bus: 'games', type: 'triangle', gain: 0.08, delay: 0.035 });
      } else {
        // Subtle ascending harmonic sparkle aligned with streak progression
        const f = 587.33 * Math.pow(1.06, Math.min(10, Math.max(0, streak - 1)));
        tone(f * 2, 0.16, { bus: 'games', type: 'sine', gain: 0.04, delay: 0.015 });
      }
    },
    towerSafe(floor = 1) {
      const rate = Math.min(1.34, 0.94 + Math.max(0, floor - 1) * 0.05);
      const ok = playSample('gemPop', {
        bus: 'games',
        rate,
        gain: 0.86,
        maxDur: 0.88,
        maxPoly: 3,
      });
      const base = 392 * Math.pow(1.09, Math.max(0, floor - 1));
      tone(base, 0.13, { bus: 'games', type: 'sine', gain: ok ? 0.055 : 0.12, endFreq: base * 1.2 });
      tone(base * 1.5, 0.16, { bus: 'games', type: 'triangle', gain: ok ? 0.04 : 0.07, delay: 0.03 });
    },
    bomb() {
      const ok = playSample('explosion', {
        bus: 'games',
        rate: 1.0,
        gain: 0.95,
        maxPoly: 2,
        cooldownMs: 80,
      });
      // Punchy sub-bass chest thump synchronized with sample
      tone(105, 0.36, { bus: 'games', type: 'sine', gain: ok ? 0.14 : 0.24, endFreq: 26 });
      if (!ok) {
        tone(140, 0.38, { bus: 'games', type: 'sawtooth', gain: 0.16, endFreq: 28 });
        noiseBurst(0.55, { bus: 'games', freq: 1100, endFreq: 90, gain: 0.28 });
      }
    },
    towerTrap() {
      const ok = playSample('explosion', {
        bus: 'games',
        rate: 0.88,
        gain: 0.90,
        maxPoly: 2,
        cooldownMs: 80,
      });
      tone(185, 0.24, { bus: 'games', type: 'sawtooth', gain: 0.08, endFreq: 52, delay: 0.04 });
      if (!ok) {
        noiseBurst(0.45, { bus: 'games', freq: 920, endFreq: 85, gain: 0.25 });
      }
    },

    // ─── MINI-GAMES WIN / LOSE / CASHOUT ───
    cashout() {
      const ok = playSample('winChime', { bus: 'games', rate: 1.02, gain: 0.86, maxPoly: 2 });
      if (!ok) {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          tone(f, 0.22, { bus: 'games', type: 'triangle', gain: 0.11, delay: i * 0.05 });
        });
      }
    },
    bjWin(isBlackjack = false) {
      playSample('winChime', {
        bus: 'games',
        rate: isBlackjack ? 1.08 : 1.0,
        gain: isBlackjack ? 0.94 : 0.82,
        maxPoly: 2,
      });
      if (isBlackjack) {
        [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => {
          tone(f, 0.28, { bus: 'games', type: 'triangle', gain: 0.065, delay: 0.05 + i * 0.06 });
        });
      }
    },
    bjLose() {
      tone(220, 0.19, { bus: 'games', type: 'triangle', gain: 0.11, endFreq: 140 });
      tone(155, 0.28, { bus: 'games', type: 'sine', gain: 0.12, delay: 0.11, endFreq: 92 });
    },
    bjPush() {
      tone(392, 0.12, { bus: 'games', type: 'sine', gain: 0.08 });
      tone(392, 0.12, { bus: 'games', type: 'sine', gain: 0.08, delay: 0.11 });
    },

    // ─── PLINKO ───
    plinkoPeg(row = 0, totalRows = 12) {
      if (throttled('plinko_peg', 26)) return;
      const t = Math.max(0, Math.min(1, row / Math.max(1, totalRows)));
      const f = 720 + t * 420 + (Math.random() * 40 - 20);
      tone(f, 0.042, { bus: 'games', type: 'sine', gain: 0.055, endFreq: f * 0.84, attack: 0.002 });
    },
    plinkoSlot(mult = 1) {
      if (mult >= 4) {
        playSample('winChime', { bus: 'games', rate: mult >= 10 ? 1.12 : 1.02, gain: 0.90, maxPoly: 2 });
        if (mult >= 10) {
          tone(1046.5, 0.35, { bus: 'games', type: 'triangle', gain: 0.07, delay: 0.06 });
          tone(1318.5, 0.42, { bus: 'games', type: 'sine', gain: 0.07, delay: 0.12 });
        }
      } else if (mult >= 1.4) {
        playSample('gemPop', { bus: 'games', rate: 1.12, gain: 0.72, maxDur: 0.65, maxPoly: 3 });
        tone(783.99, 0.16, { bus: 'games', type: 'triangle', gain: 0.06, delay: 0.03 });
      } else if (mult >= 1) {
        tone(587.33, 0.11, { bus: 'games', type: 'sine', gain: 0.07 });
        tone(783.99, 0.13, { bus: 'games', type: 'sine', gain: 0.06, delay: 0.04 });
      } else {
        tone(245, 0.12, { bus: 'games', type: 'sine', gain: 0.065, endFreq: 165 });
      }
    },

    // ─── 3D BOX DROP PHYSICS SFX (CS2 CRATE DROP) ───
    boxDropStart(intensity = 1) {
      const rate = 0.80 + (1 - Math.min(1, intensity)) * 0.18;
      playSample('cardSlide', {
        bus: 'fx',
        rate,
        gain: 0.50 * Math.min(1.1, intensity),
        maxDur: 0.46,
        maxPoly: 4,
        filterFreq: 1800,
      });
      // Descending air whoosh
      noiseBurst(0.28, {
        bus: 'fx',
        filterType: 'bandpass',
        freq: 1400,
        endFreq: 260,
        q: 1.2,
        gain: 0.12 * Math.min(1.1, intensity),
      });
    },
    boxImpact(intensity = 1) {
      if (throttled('box_imp', 32)) return;
      const k = Math.max(0.45, Math.min(1.15, intensity));
      // Deep physical crate thud
      tone(118, 0.24, { bus: 'fx', type: 'sine', gain: 0.30 * k, endFreq: 31, attack: 0.002 });
      tone(72, 0.30, { bus: 'fx', type: 'triangle', gain: 0.16 * k, endFreq: 26, attack: 0.002 });
      // Metallic/wooden body snap crack
      noiseBurst(0.14, { bus: 'fx', filterType: 'bandpass', freq: 520, endFreq: 110, q: 0.9, gain: 0.24 * k });
      noiseBurst(0.055, { bus: 'fx', filterType: 'highpass', freq: 1800, gain: 0.12 * k });
    },
    boxBounce(intensity = 0.6) {
      if (throttled('box_bnc', 38)) return;
      const k = Math.max(0.3, Math.min(0.9, intensity));
      tone(92, 0.11, { bus: 'fx', type: 'sine', gain: 0.13 * k, endFreq: 42, attack: 0.002 });
      noiseBurst(0.06, { bus: 'fx', filterType: 'lowpass', freq: 720, gain: 0.09 * k });
    },

    // ─── CS2-INSPIRED ROULETTE SFX ───
    rouletteStart() {
      // Crisp lock release + upward tension sweep
      noiseBurst(0.12, { bus: 'roulette', filterType: 'bandpass', freq: 1200, endFreq: 2800, q: 2.0, gain: 0.14 });
      tone(220, 0.22, { bus: 'roulette', type: 'triangle', gain: 0.09, endFreq: 540, attack: 0.01 });
    },
    rouletteTick(speedNorm = 0.5) {
      // Throttle so 10 simultaneous lanes never distort or clip
      if (throttled('rl_tick', 24)) return;
      const sp = Math.max(0, Math.min(1, speedNorm));
      const baseFreq = 1050 + sp * 420 + (Math.random() * 60 - 30);
      // Crisp mechanical pawl click + short plastic detent impulse
      tone(baseFreq, 0.024, { bus: 'roulette', type: 'square', gain: 0.028 + sp * 0.022, endFreq: 380, attack: 0.001 });
      noiseBurst(0.018, { bus: 'roulette', filterType: 'highpass', freq: 2400 + sp * 800, gain: 0.065 + sp * 0.045 });
    },
    rouletteLock() {
      if (throttled('rl_lock', 45)) return;
      tone(340, 0.055, { bus: 'roulette', type: 'triangle', gain: 0.08, endFreq: 190, attack: 0.002 });
      noiseBurst(0.032, { bus: 'roulette', filterType: 'bandpass', freq: 1850, q: 2.4, gain: 0.08 });
    },

    // ─── RARITY REVEAL SONIC IDENTITY ───
    revealRarity(rarity = 'common') {
      const r = String(rarity || 'common').toLowerCase();
      if (r === 'common') {
        tone(392, 0.18, { bus: 'fx', type: 'sine', gain: 0.075 });
        tone(523.25, 0.22, { bus: 'fx', type: 'triangle', gain: 0.045, delay: 0.06 });
      } else if (r === 'uncommon') {
        playSample('gemPop', { bus: 'fx', rate: 0.98, gain: 0.56, maxDur: 0.7 });
        tone(440, 0.18, { bus: 'fx', type: 'sine', gain: 0.065 });
        tone(587.33, 0.28, { bus: 'fx', type: 'triangle', gain: 0.07, delay: 0.065 });
      } else if (r === 'rare') {
        playSample('gemPop', { bus: 'fx', rate: 1.08, gain: 0.70, maxDur: 0.9 });
        [523.25, 659.25, 783.99].forEach((f, i) => {
          tone(f, 0.30, { bus: 'fx', type: i === 2 ? 'triangle' : 'sine', gain: 0.085, delay: i * 0.065 });
        });
      } else if (r === 'epic') {
        playSample('winChime', { bus: 'fx', rate: 0.95, gain: 0.80, maxPoly: 2 });
        [523.25, 659.25, 783.99, 987.77].forEach((f, i) => {
          tone(f, 0.36, { bus: 'fx', type: i >= 2 ? 'triangle' : 'sine', gain: 0.075, delay: i * 0.06 });
        });
      } else if (r === 'legendary') {
        tone(95, 0.45, { bus: 'fx', type: 'sine', gain: 0.15, endFreq: 42 });
        playSample('winChime', { bus: 'fx', rate: 1.04, gain: 0.94, maxPoly: 2 });
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          tone(f, 0.44, { bus: 'fx', type: i >= 2 ? 'triangle' : 'sine', gain: 0.085, delay: 0.04 + i * 0.07 });
        });
      } else if (r === 'mythic') {
        tone(78, 0.65, { bus: 'fx', type: 'sine', gain: 0.20, endFreq: 36 });
        playSample('winChime', { bus: 'fx', rate: 1.0, gain: 0.98, maxPoly: 2 });
        playSample('winChime', { bus: 'fx', rate: 1.25, gain: 0.56, delay: 0.16, maxPoly: 2 });
        [587.33, 739.99, 880, 1174.66, 1479.98, 1760].forEach((f, i) => {
          tone(f, 0.54, { bus: 'fx', type: i >= 3 ? 'triangle' : 'sine', gain: 0.09, delay: i * 0.065 });
        });
      }
    },

    // ─── REUSABLE LIQUID GLASS AUDIO MIXER POPOVER ───
    openSettingsPopover(anchorEl) {
      let pop = document.getElementById('ynxSfxPopover');
      if (pop && pop.classList.contains('is-open')) {
        pop.classList.remove('is-open');
        return;
      }
      if (!document.getElementById('ynxSfxPopoverCSS')) {
        const st = document.createElement('style');
        st.id = 'ynxSfxPopoverCSS';
        st.textContent = `
          #ynxSfxPopover {
            position: fixed; z-index: 10050; width: min(300px, calc(100vw - 24px));
            padding: 16px; border-radius: 20px;
            background: var(--bx-modal-bg, rgba(15,23,42,0.92));
            backdrop-filter: blur(26px) saturate(185%); -webkit-backdrop-filter: blur(26px) saturate(185%);
            border: 1px solid var(--bx-border-glass, rgba(148,163,184,0.32));
            box-shadow: 0 24px 60px rgba(2,6,23,0.45), inset 0 1px 0 rgba(255,255,255,0.22);
            color: var(--bx-ink, #F8FAFC); font-family: inherit;
            opacity: 0; pointer-events: none; transform: translateY(-6px) scale(0.97);
            transition: opacity 0.18s ease, transform 0.2s cubic-bezier(0.22,1,0.36,1);
          }
          #ynxSfxPopover.is-open { opacity: 1; pointer-events: auto; transform: translateY(0) scale(1); }
          .ysx-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; font-size:13.5px; font-weight:800; }
          .ysx-row { display:flex; flex-direction:column; gap:5px; margin-bottom:11px; }
          .ysx-row:last-child { margin-bottom:0; }
          .ysx-lbl { display:flex; align-items:center; justify-content:space-between; font-size:12px; font-weight:700; color:var(--bx-muted,#94A3B8); }
          .ysx-lbl button {
            padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 800;
            background: rgba(148,163,184,0.16); color: var(--bx-muted,#94A3B8); border: 1px solid transparent; cursor: pointer;
          }
          .ysx-lbl button.on { background: rgba(78,124,255,0.22); color: var(--bx-blue-ink,#60A5FA); border-color: rgba(78,124,255,0.45); }
          .ysx-range { width: 100%; accent-color: #3B82F6; height: 5px; cursor: pointer; }
        `;
        document.head.appendChild(st);
      }
      if (!pop) {
        pop = document.createElement('div');
        pop.id = 'ynxSfxPopover';
        pop.innerHTML = `
          <div class="ysx-head">
            <span>Réglages Audio Casino</span>
            <button type="button" id="ysxMuteAll" class="ysx-lbl-btn" style="padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;cursor:pointer;border:1px solid rgba(148,163,184,0.3);background:rgba(78,124,255,0.18);color:var(--bx-ink,#F8FAFC)"></button>
          </div>
          <div class="ysx-row">
            <div class="ysx-lbl"><span>Volume général</span><b id="ysxMasterLbl"></b></div>
            <input type="range" min="0" max="100" class="ysx-range" id="ysxMasterVol">
          </div>
          <div class="ysx-row">
            <div class="ysx-lbl"><span>Roulette CS2</span><button type="button" id="ysxRlTog"></button></div>
            <input type="range" min="0" max="100" class="ysx-range" id="ysxRlVol">
          </div>
          <div class="ysx-row">
            <div class="ysx-lbl"><span>Mini-Jeux</span><button type="button" id="ysxGmTog"></button></div>
            <input type="range" min="0" max="100" class="ysx-range" id="ysxGmVol">
          </div>
          <div class="ysx-row">
            <div class="ysx-lbl"><span>Impacts &amp; Raretés</span><button type="button" id="ysxFxTog"></button></div>
            <input type="range" min="0" max="100" class="ysx-range" id="ysxFxVol">
          </div>
        `;
        document.body.appendChild(pop);

        const sync = () => {
          const s = getSettings();
          document.getElementById('ysxMuteAll').textContent = s.muted ? 'Muet' : 'Actif';
          document.getElementById('ysxMasterLbl').textContent = Math.round(s.masterVol * 100) + '%';
          document.getElementById('ysxMasterVol').value = Math.round(s.masterVol * 100);
          document.getElementById('ysxRlVol').value = Math.round(s.rouletteVol * 100);
          document.getElementById('ysxGmVol').value = Math.round(s.gamesVol * 100);
          document.getElementById('ysxFxVol').value = Math.round(s.fxVol * 100);
          const rt = document.getElementById('ysxRlTog'); rt.textContent = s.rouletteOn ? 'ON' : 'OFF'; rt.className = s.rouletteOn ? 'on' : '';
          const gt = document.getElementById('ysxGmTog'); gt.textContent = s.gamesOn ? 'ON' : 'OFF'; gt.className = s.gamesOn ? 'on' : '';
          const ft = document.getElementById('ysxFxTog'); ft.textContent = s.fxOn ? 'ON' : 'OFF'; ft.className = s.fxOn ? 'on' : '';
        };
        document.getElementById('ysxMuteAll').onclick = () => { SFX.toggleMute(); sync(); };
        document.getElementById('ysxMasterVol').oninput = (e) => { SFX.update({ masterVol: Number(e.target.value) / 100 }); sync(); };
        document.getElementById('ysxRlVol').oninput = (e) => { SFX.update({ rouletteVol: Number(e.target.value) / 100 }); };
        document.getElementById('ysxGmVol').oninput = (e) => { SFX.update({ gamesVol: Number(e.target.value) / 100 }); };
        document.getElementById('ysxFxVol').oninput = (e) => { SFX.update({ fxVol: Number(e.target.value) / 100 }); };
        document.getElementById('ysxRlTog').onclick = () => { SFX.update({ rouletteOn: !settings.rouletteOn }); sync(); };
        document.getElementById('ysxGmTog').onclick = () => { SFX.update({ gamesOn: !settings.gamesOn }); sync(); };
        document.getElementById('ysxFxTog').onclick = () => { SFX.update({ fxOn: !settings.fxOn }); sync(); };
        pop._sync = sync;

        document.addEventListener('pointerdown', (ev) => {
          if (pop.classList.contains('is-open') && !pop.contains(ev.target) && (!anchorEl || !anchorEl.contains(ev.target)) && !ev.target.closest('[data-sfx-settings]')) {
            pop.classList.remove('is-open');
          }
        });
      }
      pop._sync();
      if (anchorEl && anchorEl.getBoundingClientRect) {
        const r = anchorEl.getBoundingClientRect();
        const pw = Math.min(300, window.innerWidth - 24);
        let left = r.right - pw;
        if (left < 12) left = 12;
        if (left + pw > window.innerWidth - 12) left = window.innerWidth - pw - 12;
        let top = r.bottom + 8;
        if (top + 260 > window.innerHeight) top = Math.max(12, r.top - 250);
        pop.style.left = left + 'px';
        pop.style.top = top + 'px';
      } else {
        pop.style.right = '16px';
        pop.style.top = '72px';
      }
      pop.classList.add('is-open');
      unlockOnGesture();
    },
  };

  window.YonixSFX = SFX;
})();
