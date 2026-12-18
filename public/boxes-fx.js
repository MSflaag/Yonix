// public/boxes-fx.js — Shared Particles, WebAudio Sound FX, Auth Sync & Miaouss First-Visit Prevention Modal
(function () {
  const SOUND_KEY = 'yonix_boxes_sound_v1';
  const WARN_KEY = 'yonix_boxes_warn_v1';
  let soundEnabled = true;
  try {
    const sv = localStorage.getItem(SOUND_KEY);
    if (sv === '0') soundEnabled = false;
  } catch (_) {}

  let audioCtx = null;
  function ctx() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  window.BoxFX = {
    isSoundOn: () => (window.YonixSFX ? window.YonixSFX.isSoundOn() : soundEnabled),
    toggleSound: () => {
      if (window.YonixSFX) return !window.YonixSFX.toggleMute();
      soundEnabled = !soundEnabled;
      try { localStorage.setItem(SOUND_KEY, soundEnabled ? '1' : '0'); } catch (_) {}
      return soundEnabled;
    },
    playTick: (pitch = 1) => {
      if (window.YonixSFX) { window.YonixSFX.rouletteTick(Math.max(0, Math.min(1, pitch))); return; }
      const c = ctx();
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520 * pitch, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(220, c.currentTime + 0.032);
      g.gain.setValueAtTime(0.06, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.038);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.042);
    },
    playLaunch: () => {
      if (window.YonixSFX) { window.YonixSFX.rouletteStart(); return; }
      const c = ctx();
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(540, c.currentTime + 0.22);
      g.gain.setValueAtTime(0.08, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.26);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.28);
    },
    playReveal: (rarity) => {
      if (window.YonixSFX) { window.YonixSFX.revealRarity(rarity); return; }
      const c = ctx();
      if (!c) return;
      const seqMap = {
        common:    [392],
        uncommon:  [440, 554.37],
        rare:      [523.25, 659.25, 783.99],
        epic:      [523.25, 659.25, 783.99, 987.77],
        legendary: [523.25, 659.25, 783.99, 1046.5, 1318.5],
        mythic:    [587.33, 739.99, 880, 1174.66, 1479.98, 1760],
      };
      const notes = seqMap[rarity] || seqMap.common;
      notes.forEach((freq, idx) => {
        const t = c.currentTime + idx * 0.075;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = idx >= 3 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.11, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        o.connect(g); g.connect(c.destination);
        o.start(t); o.stop(t + 0.46);
      });
    },
    toast: (msg) => {
      let el = document.getElementById('bxToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'bxToast';
        el.className = 'bx-toast';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.remove('show'), 3200);
    },
    getToken: () => {
      try { return localStorage.getItem('yonix_token') || sessionStorage.getItem('yonix_token') || ''; } catch (_) { return ''; }
    },
    esc: (s) => String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])),
    fmtEur: (n) => Number(n || 0).toFixed(2).replace('.', ',') + ' €',
    toggleTheme: () => {
      const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('yonix_theme', next); } catch (_) {}
      const m = document.getElementById('metaThemeColor');
      if (m) m.setAttribute('content', next === 'dark' ? '#0A0E17' : '#FAFBFF');
      if (window.BoxFX?.toast) window.BoxFX.toast(next === 'dark' ? 'Mode sombre activé' : 'Mode clair activé');
      return next;
    },
  };

  // Ambient liquid-glass blue dust particles + burst helper
  const canvas = document.createElement('canvas');
  canvas.id = 'bxParticles';
  document.body.prepend(canvas);
  const g = canvas.getContext('2d');
  let W = 0, H = 0;
  const dots = Array.from({ length: 34 }, () => ({
    x: Math.random(), y: Math.random(),
    r: 1.2 + Math.random() * 2,
    vy: 0.00025 + Math.random() * 0.00045,
    a: 0.16 + Math.random() * 0.28,
    c: Math.random() > 0.25 ? '#4E7CFF' : '#93C5FD',
  }));
  const bursts = [];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  const reducedMotion = () => {
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
  };

  window.BoxFX.burstAt = (cx, cy, color = '#F97316', count = 24, dust = false) => {
    if (reducedMotion()) return;
    const cap = window.innerWidth < 680 ? Math.min(count, 16) : count;
    for (let i = 0; i < cap; i++) {
      const ang = dust ? (-Math.PI * 0.08 - Math.random() * Math.PI * 0.84) : Math.random() * Math.PI * 2;
      const spd = (dust ? 1.5 : 2) + Math.random() * (dust ? 5.5 : 7);
      bursts.push({
        x: cx + (dust ? (Math.random() - 0.5) * 44 : 0),
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (dust ? 0.5 : 2),
        r: dust ? 2.5 + Math.random() * 4.5 : 2 + Math.random() * 3.2,
        life: 1,
        color: dust && Math.random() > 0.45 ? 'rgba(226,232,240,0.85)' : color,
      });
    }
  };

  window.BoxFX.burst = (color = '#F97316', count = 28) => {
    window.BoxFX.burstAt(W * 0.5, H * 0.42, color, count, false);
  };

  (function loop() {
    g.clearRect(0, 0, W, H);
    for (const d of dots) {
      d.y -= d.vy;
      if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
      g.globalAlpha = d.a;
      g.fillStyle = d.c;
      g.beginPath();
      g.arc(d.x * W, d.y * H, d.r, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx; b.y += b.vy; b.vy += 0.14; b.life -= 0.022;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      g.globalAlpha = b.life;
      g.fillStyle = b.color;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    requestAnimationFrame(loop);
  })();

  // Miaouss First-Visit Casino Prevention Modal (Concise + 18+ + Daily Limit)
  window.BoxFX.ensureWarningAccepted = (userState, forceOpen = false) => {
    const localAck = (() => { try { return localStorage.getItem(WARN_KEY) === '1'; } catch (_) { return false; } })();
    const alreadyOk = (userState ? Boolean(userState.ageVerified) : localAck);
    if (alreadyOk && !forceOpen) return Promise.resolve(true);

    return new Promise((resolve) => {
      let dlg = document.getElementById('miaoussWarnModal');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'miaoussWarnModal';
        dlg.className = 'bx-modal';
        dlg.innerHTML = `
          <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px">
            <img src="/logos/miaouss/miaouss-warning.png" alt="Miaouss Prévention" style="width:128px;height:128px;object-fit:contain;filter:drop-shadow(0 10px 22px rgba(15,23,42,0.28))">
            <span style="padding:4px 12px;border-radius:999px;background:rgba(220,38,38,0.12);border:1px solid rgba(220,38,38,0.34);color:var(--bx-danger);font-size:11.5px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase">Prévention Miaouss · 18+</span>
            <h2 style="font-size:21px;font-weight:800;line-height:1.2;color:var(--bx-ink)">Joue responsable sur Miaouss Boxes</h2>
            <p style="font-size:13.5px;color:var(--bx-muted);line-height:1.5;max-width:380px">
              Miaouss te prévient : les tirages sont aléatoires et rares pour le profit. Ne mise que l'argent que tu peux te permettre de perdre. Le solde boutique n'est jamais misable.
            </p>
            <div style="width:100%;background:var(--bx-soft-tint);border:1px solid rgba(78,124,255,0.26);border-radius:14px;padding:12px;text-align:left">
              <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;font-weight:700;margin-bottom:10px;color:var(--bx-ink)">
                <span>Limite journalière max (€)</span>
                <input id="warnLimitInput" type="number" min="5" max="2500" step="5" value="${Number(userState?.dailyLimit) || 250}" style="width:94px;padding:6px 10px;border-radius:9px;background:var(--bx-input-bg);border:1px solid var(--bx-border-glow);color:var(--bx-ink);text-align:right;font-weight:800">
              </label>
              <label style="display:flex;align-items:flex-start;gap:9px;font-size:12.5px;color:var(--bx-ink);cursor:pointer">
                <input id="warnAgeCheck" type="checkbox" style="margin-top:3px;accent-color:#2563EB;width:16px;height:16px">
                <span>Je certifie avoir <b>18 ans ou plus</b> et j'accepte ces règles de jeu responsable.</span>
              </label>
            </div>
            <div id="warnErr" style="display:none;color:var(--bx-danger);font-size:12px;font-weight:700"></div>
            <div style="display:flex;gap:10px;width:100%;margin-top:4px">
              <a href="/" class="bx-btn-ghost" style="flex:1">Quitter</a>
              <button type="button" id="warnAcceptBtn" class="bx-btn-coral" style="flex:1.6">J'ai compris</button>
            </div>
          </div>
        `;
        document.body.appendChild(dlg);
      }

      const btn = document.getElementById('warnAcceptBtn');
      const ageChk = document.getElementById('warnAgeCheck');
      const limIn = document.getElementById('warnLimitInput');
      const errEl = document.getElementById('warnErr');
      if (userState?.ageVerified) ageChk.checked = true;
      errEl.style.display = 'none';

      btn.onclick = async () => {
        if (!ageChk.checked) {
          errEl.textContent = 'Coche la case 18+ pour accéder aux Miaouss Boxes.';
          errEl.style.display = 'block';
          return;
        }
        const lim = parseFloat(limIn.value) || 250;
        btn.disabled = true;
        try {
          localStorage.setItem(WARN_KEY, '1');
        } catch (_) {}

        const tok = window.BoxFX.getToken();
        if (tok) {
          try {
            await fetch('/api/boxes', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json', 'x-yonix-token': tok },
              body: JSON.stringify({ action: 'ack_warning', ageConfirmed: true, dailyLimit: lim }),
            });
          } catch (_) {}
        }
        btn.disabled = false;
        dlg.close();
        resolve(true);
      };

      if (!dlg.open) dlg.showModal();
    });
  };
})();
