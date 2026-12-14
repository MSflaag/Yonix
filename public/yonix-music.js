(function initYonixMusic() {
  const STORAGE_KEY = 'yonix_music_state_v1';

  // Inject floating music button styles if not already defined (product.html / checkout.html)
  if (!document.getElementById('yonixMusicStyle')) {
    const st = document.createElement('style');
    st.id = 'yonixMusicStyle';
    st.textContent = `
      .yonix-float-music-wrap {
        position: fixed;
        bottom: 16px;
        left: 16px;
        z-index: 900;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .yonix-float-music-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        padding: 0;
        border-radius: 999px;
        background: var(--glass-bg, rgba(255,255,255,0.72));
        backdrop-filter: blur(22px) saturate(180%);
        -webkit-backdrop-filter: blur(22px) saturate(180%);
        border: var(--glass-border, 1px solid rgba(255,255,255,0.45));
        box-shadow: 0 8px 24px rgba(10,16,32,0.18);
        color: var(--ink, #111827);
        cursor: pointer;
        transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
      }
      .yonix-float-music-btn:hover { transform: translateY(-2px); border-color: var(--blue, #3B82F6); }
      .yonix-float-music-btn.is-playing {
        border-color: var(--blue, #3B82F6);
        background: rgba(78, 124, 255, 0.22);
        color: var(--blue, #3B82F6);
      }
    `;
    document.head.appendChild(st);
  }

  let btn = document.getElementById('floatingMusicBtn');
  if (!btn) {
    const wrap = document.createElement('div');
    wrap.className = 'yonix-float-music-wrap';
    wrap.innerHTML = `
      <button type="button" class="yonix-float-music-btn" id="floatingMusicBtn" aria-label="Lecture / Pause musique" title="Lecture / Pause musique">
        <svg id="musicIconPlay" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg>
        <svg id="musicIconPause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="display:none" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
      </button>
    `;
    document.body.appendChild(wrap);
    btn = document.getElementById('floatingMusicBtn');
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

  function saveState(isPlaying) {
    try {
      const curTime = (audio && !isNaN(audio.currentTime)) ? audio.currentTime : 0;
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
    saveState(true);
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
      // If autoplay was blocked on page transition, wait for first gesture to resume mp3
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
      saveState(false);
    } else {
      const st = readState();
      await startPlayback(st && typeof st.time === 'number' ? st.time : 0);
    }
  };

  if (!btn.getAttribute('onclick')) {
    btn.addEventListener('click', window.toggleYonixMusic);
  }

  // Continuously persist playback timestamp across navigations
  setInterval(() => {
    if (playing) saveState(true);
  }, 400);

  window.addEventListener('pagehide', () => saveState(playing));
  window.addEventListener('beforeunload', () => saveState(playing));

  // Auto-resume if music was playing on previous page
  const saved = readState();
  if (saved && saved.playing) {
    const elapsedSec = saved.ts ? Math.max(0, (Date.now() - saved.ts) / 1000) : 0;
    const targetTime = (Number(saved.time) || 0) + (elapsedSec < 30 ? elapsedSec : 0);
    startPlayback(targetTime);
  }
})();
