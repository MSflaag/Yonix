(function initYonixMusicAndCoupon() {
  const STORAGE_KEY = 'yonix_music_state_v1';

  // Inject floating bottom-left styles if not already defined (product.html / checkout.html)
  if (!document.getElementById('yonixMusicStyle')) {
    const st = document.createElement('style');
    st.id = 'yonixMusicStyle';
    st.textContent = `
      .yonix-float-music-wrap {
        position: fixed;
        bottom: max(14px, env(safe-area-inset-bottom, 14px));
        left: 14px;
        z-index: 140;
        display: flex;
        align-items: center;
        gap: 7px;
      }
      @media (max-width: 640px) {
        .yonix-float-music-wrap {
          bottom: max(10px, env(safe-area-inset-bottom, 10px));
          left: 10px;
          gap: 6px;
        }
        .yonix-float-glass-pill {
          padding: 6px 11px !important;
          font-size: 11.5px !important;
        }
        .yonix-float-music-btn {
          width: 34px !important;
          height: 34px !important;
        }
      }
      .yonix-float-glass-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 9px 14px;
        border-radius: 999px;
        background: var(--glass-bg, var(--bx-card, rgba(255,255,255,0.78)));
        backdrop-filter: blur(22px) saturate(180%);
        -webkit-backdrop-filter: blur(22px) saturate(180%);
        border: 1px solid var(--bx-border-glass, rgba(255,255,255,0.45));
        box-shadow: 0 8px 24px rgba(10,16,32,0.18);
        color: var(--ink, var(--bx-ink, #111827));
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
      }
      .yonix-float-glass-pill:hover { transform: translateY(-2px); border-color: var(--blue, #3B82F6); }
      .yonix-float-glass-pill svg { color: var(--blue, #3B82F6); }
      .yonix-float-glass-pill.is-won {
        border-color: rgba(34, 197, 94, 0.55);
        background: rgba(22, 163, 74, 0.18);
      }
      .yonix-float-glass-pill.is-won svg { color: #22C55E; }
      .yonix-float-music-btn {
        width: 40px;
        height: 40px;
        padding: 0;
        justify-content: center;
        border-radius: 50%;
      }
      .yonix-float-music-btn.is-playing {
        border-color: var(--blue, #3B82F6);
        background: rgba(78, 124, 255, 0.22);
      }
      .yonix-float-music-btn.is-playing svg { color: #22C55E; }
    `;
    document.head.appendChild(st);
  }

  let btn = document.getElementById('floatingMusicBtn');
  let couponBtn = document.getElementById('floatingRoulettePill');

  if (!btn) {
    const wrap = document.createElement('div');
    wrap.className = 'yonix-float-music-wrap';
    wrap.innerHTML = `
      <button type="button" class="yonix-float-glass-pill" id="floatingRoulettePill" title="Coupon Roulette 24h">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v10l7 4"/></svg>
        <span id="floatingRouletteLabel">Roulette 24h</span>
      </button>
      <button type="button" class="yonix-float-glass-pill yonix-float-music-btn" id="floatingMusicBtn" aria-label="Lecture / Pause musique" title="Lecture / Pause musique">
        <svg id="musicIconPlay" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg>
        <svg id="musicIconPause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display:none" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
      </button>
    `;
    document.body.appendChild(wrap);
    btn = document.getElementById('floatingMusicBtn');
    couponBtn = document.getElementById('floatingRoulettePill');

    // Sync active roulette coupon on subpages (product.html / checkout.html)
    (async function syncSubpageCoupon() {
      const lbl = document.getElementById('floatingRouletteLabel');
      let activeCode = null;
      try {
        const tok = localStorage.getItem('yonix_token') || sessionStorage.getItem('yonix_token') || '';
        const headers = tok ? { 'x-yonix-token': tok } : {};
        const r = await fetch('/api/roulette', { credentials: 'same-origin', headers });
        if (r.ok) {
          const st = await r.json();
          if (st && !st.canSpin && st.code && !st.used && st.expiresAt && Date.now() < st.expiresAt) {
            activeCode = st.code;
            couponBtn.classList.add('is-won');
            if (lbl) lbl.textContent = `-${st.pct}% (${st.code})`;
          }
        }
      } catch (e) {}
      couponBtn.addEventListener('click', () => {
        if (activeCode) {
          try { navigator.clipboard.writeText(activeCode); } catch (e) {}
          if (lbl) {
            const prev = lbl.textContent;
            lbl.textContent = 'Code copié !';
            setTimeout(() => { lbl.textContent = prev; }, 1600);
          }
        } else {
          window.location.href = '/?openRoulette=1';
        }
      });
    })();
  }

  let audio = document.getElementById('yonixBgAudio');
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'yonixBgAudio';
    audio.loop = true;
    audio.preload = 'auto';
    const src = document.createElement('source');
    src.src = '/logos/music.mp3';
    src.type = 'audio/mpeg';
    audio.appendChild(src);
    document.body.appendChild(audio);
  } else {
    audio.preload = 'auto';
  }

  const iconPlay = document.getElementById('musicIconPlay');
  const iconPause = document.getElementById('musicIconPause');
  let playing = false;
  let audioCtx = null;
  let synthTimer = null;

  function readState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function saveState(isPlaying, force) {
    try {
      const prev = readState();
      const curTime = (audio && !isNaN(audio.currentTime) && (!audio.paused || force))
        ? audio.currentTime
        : (prev && typeof prev.time === 'number' ? prev.time : 0);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        playing: !!isPlaying,
        time: curTime,
        ts: Date.now()
      }));
    } catch (e) {}
  }

  function setUI(isPlaying) {
    playing = isPlaying;
    btn?.classList.toggle('is-playing', isPlaying);
    if (iconPlay) iconPlay.style.display = isPlaying ? 'none' : 'block';
    if (iconPause) iconPause.style.display = isPlaying ? 'block' : 'none';
  }

  function startSoftChime() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (synthTimer) return;
    const notes = [261.63, 329.63, 392.00, 493.88, 392.00, 329.63];
    let step = 0;
    const playNote = () => {
      if (!playing || !audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[step % notes.length];
      step++;
      gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.035, audioCtx.currentTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 1.4);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 1.45);
    };
    playNote();
    synthTimer = setInterval(playNote, 900);
  }

  function stopSoftChime() {
    if (synthTimer) { clearInterval(synthTimer); synthTimer = null; }
  }

  async function startPlayback(resumeTime) {
    setUI(true);
    saveState(true, false);
    try {
      audio.volume = 0.25;
      if (typeof resumeTime === 'number' && resumeTime > 0) {
        const applyTime = () => {
          try {
            if (audio.duration && isFinite(audio.duration) && audio.duration > 0) {
              audio.currentTime = resumeTime % audio.duration;
            } else {
              audio.currentTime = resumeTime;
            }
          } catch (e) {}
        };
        if (audio.readyState >= 1) applyTime();
        else audio.addEventListener('loadedmetadata', applyTime, { once: true });
      }
      await audio.play();
    } catch (e) {
      const resumeOnGesture = async () => {
        if (!playing) return;
        try {
          audio.volume = 0.25;
          await audio.play();
        } catch (err) {
          startSoftChime();
        }
      };
      window.addEventListener('pointerdown', resumeOnGesture, { once: true, capture: true });
      window.addEventListener('keydown', resumeOnGesture, { once: true, capture: true });
    }
  }

  window.toggleYonixMusic = async function() {
    if (playing) {
      setUI(false);
      if (audio) audio.pause();
      stopSoftChime();
      saveState(false, true);
    } else {
      const st = readState();
      await startPlayback(st && typeof st.time === 'number' ? st.time : 0);
    }
  };

  if (!btn.getAttribute('onclick')) {
    btn.addEventListener('click', window.toggleYonixMusic);
  }

  function syncFromStorage() {
    const saved = readState();
    if (saved && saved.playing) {
      const elapsedSec = saved.ts ? Math.max(0, (Date.now() - saved.ts) / 1000) : 0;
      const targetTime = (Number(saved.time) || 0) + (elapsedSec < 30 ? elapsedSec : 0);
      if (audio.paused) {
        startPlayback(targetTime);
      } else {
        setUI(true);
      }
    } else {
      setUI(false);
      if (audio && !audio.paused) audio.pause();
    }
  }

  setInterval(() => {
    if (playing && audio && !audio.paused) saveState(true, true);
  }, 400);

  window.addEventListener('pagehide', () => {
    if (playing) saveState(true, false);
  });
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('yonix-page-leaving');
    syncFromStorage();
  });

  syncFromStorage();
})();
