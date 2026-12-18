// public/box-3d.js — Bespoke Multi-Part CSS 3D Sculpted Box Models (6 unique Yonix boxes + category fallback)
// Renders true 3D body + overhanging hinged lid + corner rivets + embossed straps/medallion + glowing seam + ground shadow.
(function () {
  if (window.YonixBox3D) return;

  const PRESETS = {
    'box-limited': {
      label: 'Miaouss Collector',
      bodyA: '#991B1B', bodyB: '#5B0D0D', lidA: '#B91C1C', lidB: '#7F1D1D',
      trim: '#F5B942', trimDark: '#B47914', ribbon: '#DC2626', ribbonHi: '#F87171',
      seam: '#FDE68A', edge: '#FBBF24', glow: 'rgba(220, 38, 38, 0.50)',
      badge: 'coin', pattern: 'filigree',
    },
    'box-starter': {
      label: 'Miaouss Spark Crate',
      bodyA: '#1D4ED8', bodyB: '#0F2560', lidA: '#2563EB', lidB: '#1E3A8A',
      trim: '#93C5FD', trimDark: '#1E40AF', ribbon: '#38BDF8', ribbonHi: '#BAE6FD',
      seam: '#7DD3FC', edge: '#60A5FA', glow: 'rgba(59, 130, 246, 0.52)',
      badge: 'bolt', pattern: 'tech',
    },
    'box-premium': {
      label: 'Miaouss Crystal Chest',
      bodyA: '#0284C7', bodyB: '#0C4A6E', lidA: '#38BDF8', lidB: '#0369A1',
      trim: '#E0F2FE', trimDark: '#0284C7', ribbon: '#7DD3FC', ribbonHi: '#F0F9FF',
      seam: '#E0F2FE', edge: '#7DD3FC', glow: 'rgba(56, 189, 248, 0.54)',
      badge: 'gem', pattern: 'crystal',
    },
    'box-rare': {
      label: 'Coffre Saphir Miaouss',
      bodyA: '#4338CA', bodyB: '#1E1B4B', lidA: '#6366F1', lidB: '#312E81',
      trim: '#C4B5FD', trimDark: '#4C1D95', ribbon: '#8B5CF6', ribbonHi: '#DDD6FE',
      seam: '#A5B4FC', edge: '#A78BFA', glow: 'rgba(124, 58, 237, 0.52)',
      badge: 'star', pattern: 'arcane',
    },
    'box-legendary': {
      label: 'Forge Dorée Miaouss',
      bodyA: '#292524', bodyB: '#0C0A09', lidA: '#44403C', lidB: '#1C1917',
      trim: '#F59E0B', trimDark: '#9A3412', ribbon: '#EA580C', ribbonHi: '#FDBA74',
      seam: '#FBBF24', edge: '#FB923C', glow: 'rgba(249, 115, 22, 0.58)',
      badge: 'crown', pattern: 'forge',
    },
    'box-exclusive': {
      label: 'Vortex Miaouss VIP',
      bodyA: '#111827', bodyB: '#030712', lidA: '#1E293B', lidB: '#0F172A',
      trim: '#60A5FA', trimDark: '#1E3A8A', ribbon: '#FBBF24', ribbonHi: '#FEF08A',
      seam: '#60A5FA', edge: '#93C5FD', glow: 'rgba(78, 124, 255, 0.58)',
      badge: 'vortex', pattern: 'vip',
    },
  };

  function getPreset(box) {
    if (!box) return PRESETS['box-starter'];
    if (typeof box === 'string') {
      if (PRESETS[box]) return PRESETS[box];
      return PRESETS['box-starter'];
    }
    if (box.id && PRESETS[box.id]) return PRESETS[box.id];
    const cat = String(box.category || '').toLowerCase();
    if (cat.includes('limited') || cat.includes('mythic')) return PRESETS['box-limited'];
    if (cat.includes('legend')) return PRESETS['box-legendary'];
    if (cat.includes('exclusive') || cat.includes('vip')) return PRESETS['box-exclusive'];
    if (cat.includes('rare') || cat.includes('epic')) return PRESETS['box-rare'];
    if (cat.includes('premium')) return PRESETS['box-premium'];
    return PRESETS['box-starter'];
  }

  function emblemSvg(type, trim, trimDark, seam) {
    if (type === 'coin') {
      return `<svg viewBox="0 0 64 64" width="100%" height="100%">
        <defs><radialGradient id="cg" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#FEF3C7"/><stop offset="55%" stop-color="${trim}"/><stop offset="100%" stop-color="${trimDark}"/></radialGradient></defs>
        <circle cx="32" cy="32" r="28" fill="url(#cg)" stroke="#FFFBEB" stroke-width="2"/>
        <circle cx="32" cy="32" r="21" fill="none" stroke="${trimDark}" stroke-width="2" stroke-dasharray="3 2"/>
        <rect x="27" y="16" width="10" height="32" rx="4" fill="#FFFBEB" stroke="${trimDark}" stroke-width="1.6"/>
        <circle cx="32" cy="32" r="6" fill="${trimDark}" opacity="0.35"/>
      </svg>`;
    }
    if (type === 'bolt') {
      return `<svg viewBox="0 0 64 64" width="100%" height="100%">
        <circle cx="32" cy="32" r="27" fill="${trimDark}" stroke="${trim}" stroke-width="3"/>
        <polygon points="36,10 17,36 30,36 27,54 47,27 34,27" fill="${seam}" stroke="#FFFFFF" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>`;
    }
    if (type === 'gem') {
      return `<svg viewBox="0 0 64 64" width="100%" height="100%">
        <circle cx="32" cy="32" r="27" fill="#0C4A6E" stroke="${trim}" stroke-width="2.5"/>
        <polygon points="18,22 46,22 54,32 32,52 10,32" fill="${seam}" stroke="#FFFFFF" stroke-width="1.6"/>
        <polygon points="18,22 32,32 46,22" fill="#FFFFFF" opacity="0.55"/>
        <polygon points="32,32 54,32 32,52" fill="#0284C7" opacity="0.45"/>
      </svg>`;
    }
    if (type === 'star') {
      return `<svg viewBox="0 0 64 64" width="100%" height="100%">
        <circle cx="32" cy="32" r="27" fill="${trimDark}" stroke="${trim}" stroke-width="2.6"/>
        <polygon points="32,12 37.5,24.5 51,26 41,35.5 43.5,49 32,42 20.5,49 23,35.5 13,26 26.5,24.5" fill="${seam}" stroke="#FFFFFF" stroke-width="1.4"/>
      </svg>`;
    }
    if (type === 'crown') {
      return `<svg viewBox="0 0 64 64" width="100%" height="100%">
        <circle cx="32" cy="32" r="27" fill="#1C1917" stroke="${trim}" stroke-width="3"/>
        <path d="M14 42 L18 22 L28 32 L32 18 L36 32 L46 22 L50 42 Z" fill="${seam}" stroke="#FFF7ED" stroke-width="1.4" stroke-linejoin="round"/>
        <rect x="15" y="43" width="34" height="5" rx="2" fill="${trim}"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="100%" height="100%">
      <circle cx="32" cy="32" r="27" fill="#0B1120" stroke="${trim}" stroke-width="2.8"/>
      <circle cx="32" cy="32" r="19" fill="none" stroke="${seam}" stroke-width="2.2" stroke-dasharray="10 5"/>
      <path d="M21 20 L32 34 L43 20 M32 34 L32 48" fill="none" stroke="#FBBF24" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  function injectStyles() {
    if (document.getElementById('ynxBox3DStyles')) return;
    const st = document.createElement('style');
    st.id = 'ynxBox3DStyles';
    st.textContent = `
      .bx3d-model {
        --sz: 120px;
        --body-h: calc(var(--sz) * 0.62);
        --lid-h: calc(var(--sz) * 0.25);
        --lid-w: calc(var(--sz) * 1.07);
        --half: calc(var(--sz) * 0.5);
        --lid-half: calc(var(--lid-w) * 0.5);
        position: relative;
        width: var(--sz);
        height: calc(var(--body-h) + var(--lid-h));
        transform-style: preserve-3d;
        user-select: none;
        -webkit-user-select: none;
      }
      .bx3d-part { position: absolute; left: 50%; transform-style: preserve-3d; }

      /* Lower Chest Body */
      .bx3d-body {
        bottom: 0;
        width: var(--sz);
        height: var(--body-h);
        margin-left: calc(var(--sz) * -0.5);
      }
      /* Overhanging Beveled Lid */
      .bx3d-lid {
        top: 0;
        width: var(--lid-w);
        height: var(--lid-h);
        margin-left: calc(var(--lid-w) * -0.5);
      }

      .bx3d-f {
        position: absolute;
        inset: 0;
        border: 2px solid var(--b3-trim);
        border-radius: 6px;
        overflow: hidden;
        backface-visibility: hidden;
        background:
          linear-gradient(155deg, var(--b3-a), var(--b3-b));
        box-shadow:
          inset 0 0 0 2px rgba(255,255,255,0.16),
          inset 0 0 22px rgba(0,0,0,0.42);
      }
      /* Center vertical ribbon/strap */
      .bx3d-f::before {
        content: '';
        position: absolute;
        top: 0; bottom: 0; left: 50%;
        width: 20%;
        transform: translateX(-50%);
        background: linear-gradient(90deg, rgba(0,0,0,0.22), var(--b3-rib), var(--b3-rib-hi), var(--b3-rib), rgba(0,0,0,0.22));
        border-left: 1.5px solid var(--b3-trim);
        border-right: 1.5px solid var(--b3-trim);
        pointer-events: none;
      }
      /* Metallic sheen & diagonal light */
      .bx3d-f::after {
        content: '';
        position: absolute;
        inset: 0;
        background:
          linear-gradient(135deg, rgba(255,255,255,0.28) 0%, transparent 42%, rgba(0,0,0,0.22) 100%);
        pointer-events: none;
      }

      /* Corner brass/chrome rivets */
      .bx3d-rivet {
        position: absolute;
        width: calc(var(--sz) * 0.085);
        height: calc(var(--sz) * 0.085);
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #FFFBEB, var(--b3-trim) 55%, var(--b3-trim-d) 100%);
        box-shadow: 0 1px 2px rgba(0,0,0,0.6);
        z-index: 2;
      }
      .bx3d-r-tl { top: 6%; left: 6%; }
      .bx3d-r-tr { top: 6%; right: 6%; }
      .bx3d-r-bl { bottom: 7%; left: 6%; }
      .bx3d-r-br { bottom: 7%; right: 6%; }

      /* Body face transforms */
      .bx3d-body .f-front  { transform: translateZ(var(--half)); }
      .bx3d-body .f-back   { transform: rotateY(180deg) translateZ(var(--half)); filter: brightness(0.76); }
      .bx3d-body .f-right  { transform: rotateY(90deg) translateZ(var(--half)); filter: brightness(0.84); }
      .bx3d-body .f-left   { transform: rotateY(-90deg) translateZ(var(--half)); filter: brightness(0.92); }
      .bx3d-body .f-top    {
        width: var(--sz); height: var(--sz);
        top: 0; margin-top: calc(var(--sz) * -0.5);
        transform: rotateX(90deg);
        background: radial-gradient(circle, var(--b3-seam), var(--b3-b) 75%);
      }
      .bx3d-body .f-bot    {
        width: var(--sz); height: var(--sz);
        bottom: 0; margin-bottom: calc(var(--sz) * -0.5);
        transform: rotateX(-90deg);
        background: #050814;
      }
      .bx3d-body .f-top::before, .bx3d-body .f-bot::before { display: none; }

      /* Glowing horizontal energy seam between body & lid */
      .bx3d-seam {
        position: absolute;
        left: 0; right: 0; top: 0;
        height: 4px;
        background: linear-gradient(90deg, transparent, var(--b3-seam), #FFFFFF, var(--b3-seam), transparent);
        box-shadow: 0 0 12px var(--b3-seam), 0 0 22px var(--b3-glow);
        z-index: 4;
      }

      /* Lid face transforms */
      .bx3d-lid .f-front  { transform: translateZ(var(--lid-half)); background: linear-gradient(155deg, var(--b3-lid-a), var(--b3-lid-b)); }
      .bx3d-lid .f-back   { transform: rotateY(180deg) translateZ(var(--lid-half)); filter: brightness(0.75); }
      .bx3d-lid .f-right  { transform: rotateY(90deg) translateZ(var(--lid-half)); filter: brightness(0.84); }
      .bx3d-lid .f-left   { transform: rotateY(-90deg) translateZ(var(--lid-half)); filter: brightness(0.92); }
      .bx3d-lid .f-top    {
        width: var(--lid-w); height: var(--lid-w);
        top: 0; margin-top: calc(var(--lid-w) * -0.5);
        transform: rotateX(90deg);
        background: linear-gradient(140deg, var(--b3-lid-a), var(--b3-lid-b));
      }
      /* Cross ribbon on top of lid */
      .bx3d-lid .f-top::after {
        content: '';
        position: absolute;
        left: 0; right: 0; top: 50%;
        height: 20%;
        transform: translateY(-50%);
        background: linear-gradient(180deg, rgba(0,0,0,0.22), var(--b3-rib), var(--b3-rib-hi), var(--b3-rib), rgba(0,0,0,0.22));
        border-top: 1.5px solid var(--b3-trim);
        border-bottom: 1.5px solid var(--b3-trim);
      }

      /* Pattern overlays */
      .bx3d-pat-tech .bx3d-f   { background-image: repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0 8px, transparent 8px 16px), linear-gradient(155deg, var(--b3-a), var(--b3-b)); }
      .bx3d-pat-crystal .bx3d-f{ background-image: linear-gradient(125deg, rgba(255,255,255,0.32) 0%, transparent 34%, rgba(186,230,253,0.18) 54%, transparent 72%), linear-gradient(155deg, var(--b3-a), var(--b3-b)); }
      .bx3d-pat-forge .bx3d-f  { background-image: repeating-linear-gradient(0deg, rgba(251,146,60,0.14) 0 2px, transparent 2px 14px), linear-gradient(155deg, var(--b3-a), var(--b3-b)); }
      .bx3d-pat-vip .bx3d-f    { background-image: linear-gradient(130deg, rgba(96,165,250,0.22), transparent 40%, rgba(251,191,36,0.18) 80%), linear-gradient(155deg, var(--b3-a), var(--b3-b)); }

      /* Protruding 3D Medallion Clasp on Front Face */
      .bx3d-clasp {
        position: absolute;
        left: 50%;
        top: calc(var(--lid-h) - var(--sz) * 0.14);
        width: calc(var(--sz) * 0.42);
        height: calc(var(--sz) * 0.42);
        margin-left: calc(var(--sz) * -0.21);
        transform: translateZ(calc(var(--lid-half) + 6px));
        filter: drop-shadow(0 5px 10px rgba(0,0,0,0.52)) drop-shadow(0 0 12px var(--b3-glow));
        z-index: 6;
        pointer-events: none;
      }

      /* Hero Interactive Stage */
      .bx-hero3d-stage {
        position: relative;
        width: min(320px, 100%);
        height: 204px;
        margin: 0 auto 10px;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding-bottom: 24px;
        perspective: 980px;
        cursor: grab;
        touch-action: none;
      }
      .bx-hero3d-stage:active { cursor: grabbing; }
      .bx-hero3d-aura {
        position: absolute;
        bottom: 6px; left: 50%;
        transform: translateX(-50%);
        width: 220px; height: 52px;
        border-radius: 50%;
        background: radial-gradient(ellipse, var(--crate-glow, rgba(78,124,255,0.48)) 0%, transparent 72%);
        filter: blur(12px);
        pointer-events: none;
      }
      .bx-hero3d-shadow {
        position: absolute;
        bottom: 14px; left: 50%;
        width: 148px; height: 34px;
        border-radius: 50%;
        transform: translateX(-50%) scale(0.3);
        background: radial-gradient(ellipse, rgba(2,6,23,0.68) 0%, rgba(2,6,23,0.20) 56%, transparent 76%);
        opacity: 0;
        pointer-events: none;
      }
      .bx-hero3d-stage.is-falling .bx-hero3d-shadow {
        animation: hxShadowFall 520ms cubic-bezier(0.55,0.04,0.92,0.42) forwards;
      }
      .bx-hero3d-stage.is-landed .bx-hero3d-shadow {
        opacity: 0.72;
        transform: translateX(-50%) scale(1);
        transition: transform 0.28s ease, opacity 0.28s ease;
      }
      @keyframes hxShadowFall {
        0%   { opacity: 0.08; transform: translateX(-50%) scale(0.24); }
        100% { opacity: 0.88; transform: translateX(-50%) scale(1.12); }
      }
      .bx-hero3d-ring {
        position: absolute;
        bottom: 12px; left: 50%;
        width: 150px; height: 38px;
        border-radius: 50%;
        border: 3px solid var(--crate-edge, #60A5FA);
        box-shadow: 0 0 28px var(--crate-glow, rgba(78,124,255,0.68));
        transform: translateX(-50%) scale(0.25);
        opacity: 0;
        pointer-events: none;
      }
      .bx-hero3d-stage.is-impact .bx-hero3d-ring {
        animation: hxRingOut 0.64s ease-out forwards;
      }
      @keyframes hxRingOut {
        0%   { transform: translateX(-50%) scale(0.35); opacity: 1; }
        100% { transform: translateX(-50%) scale(2.45); opacity: 0; }
      }
      .bx-hero3d-rig {
        position: relative;
        transform-style: preserve-3d;
        transform: rotateX(-20deg) rotateY(-30deg);
        will-change: transform, opacity;
      }
      .bx-hero3d-stage.is-falling .bx-hero3d-rig {
        animation: hxHeroDrop 520ms cubic-bezier(0.55, 0.04, 0.92, 0.42) forwards;
      }
      .bx-hero3d-stage.is-impact .bx-hero3d-rig {
        animation: hxHeroSlam 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .bx-hero3d-stage.is-idle .bx-hero3d-rig {
        animation: hxHeroFloat 4.2s ease-in-out infinite;
      }
      .bx-hero3d-stage.is-dragging .bx-hero3d-rig {
        animation: none;
      }
      @keyframes hxHeroDrop {
        0%   { opacity: 0; transform: translate3d(0, -320px, 70px) rotateX(-44deg) rotateY(-88deg) rotateZ(-10deg) scale(0.86); }
        14%  { opacity: 1; }
        100% { opacity: 1; transform: translate3d(0, 0, 0) rotateX(-20deg) rotateY(-30deg) rotateZ(0deg) scale(1); }
      }
      @keyframes hxHeroSlam {
        0%   { transform: translate3d(0, 8px, 0) rotateX(-20deg) rotateY(-30deg) scale3d(1.18, 0.74, 1.14); }
        34%  { transform: translate3d(0, -26px, 0) rotateX(-17deg) rotateY(-26deg) scale3d(0.94, 1.08, 0.95); }
        68%  { transform: translate3d(0, 3px, 0) rotateX(-20deg) rotateY(-31deg) scale3d(1.04, 0.96, 1.02); }
        100% { transform: translate3d(0, 0, 0) rotateX(-20deg) rotateY(-30deg) scale3d(1, 1, 1); }
      }
      @keyframes hxHeroFloat {
        0%, 100% { transform: translate3d(0, 0, 0) rotateX(-20deg) rotateY(-30deg); }
        50%      { transform: translate3d(0, -9px, 0) rotateX(-17deg) rotateY(-20deg); }
      }
      .bx-hero3d-stage.is-shake { animation: hxStageShake 0.38s cubic-bezier(0.36,0.07,0.19,0.97); }
      @keyframes hxStageShake {
        0%,100% { transform: translate3d(0,0,0); }
        15% { transform: translate3d(-6px, 7px, 0); }
        34% { transform: translate3d(6px, -5px, 0); }
        54% { transform: translate3d(-4px, 4px, 0); }
        76% { transform: translate3d(3px, -2px, 0); }
      }
      @media (prefers-reduced-motion: reduce) {
        .bx-hero3d-stage.is-falling .bx-hero3d-rig,
        .bx-hero3d-stage.is-impact .bx-hero3d-rig,
        .bx-hero3d-stage.is-idle .bx-hero3d-rig,
        .bx-hero3d-stage.is-shake { animation: none !important; opacity: 1 !important; }
        .bx-hero3d-shadow { opacity: 0.65 !important; transform: translateX(-50%) scale(1) !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function rivetsHtml() {
    return '<i class="bx3d-rivet bx3d-r-tl"></i><i class="bx3d-rivet bx3d-r-tr"></i><i class="bx3d-rivet bx3d-r-bl"></i><i class="bx3d-rivet bx3d-r-br"></i>';
  }

  function createModelHtml(box, sizePx = 122) {
    injectStyles();
    const p = getPreset(box);
    const rv = rivetsHtml();
    return `
      <div class="bx3d-model bx3d-pat-${p.pattern}" style="--sz:${sizePx}px;--b3-a:${p.bodyA};--b3-b:${p.bodyB};--b3-lid-a:${p.lidA};--b3-lid-b:${p.lidB};--b3-trim:${p.trim};--b3-trim-d:${p.trimDark};--b3-rib:${p.ribbon};--b3-rib-hi:${p.ribbonHi};--b3-seam:${p.seam};--b3-glow:${p.glow}">
        <div class="bx3d-part bx3d-body">
          <div class="bx3d-f f-front"><span class="bx3d-seam"></span>${rv}</div>
          <div class="bx3d-f f-back"><span class="bx3d-seam"></span>${rv}</div>
          <div class="bx3d-f f-right"><span class="bx3d-seam"></span>${rv}</div>
          <div class="bx3d-f f-left"><span class="bx3d-seam"></span>${rv}</div>
          <div class="bx3d-f f-top"></div>
          <div class="bx3d-f f-bot"></div>
        </div>
        <div class="bx3d-part bx3d-lid">
          <div class="bx3d-f f-front"></div>
          <div class="bx3d-f f-back"></div>
          <div class="bx3d-f f-right"></div>
          <div class="bx3d-f f-left"></div>
          <div class="bx3d-f f-top"></div>
        </div>
        <div class="bx3d-clasp">${emblemSvg(p.badge, p.trim, p.trimDark, p.seam)}</div>
      </div>
    `;
  }

  function mountHeroStage(containerEl, box) {
    injectStyles();
    if (!containerEl) return null;
    const p = getPreset(box);
    const isMob = window.innerWidth < 640;
    const sz = isMob ? 108 : 124;

    containerEl.className = 'bx-hero3d-stage';
    containerEl.style.setProperty('--crate-edge', p.edge);
    containerEl.style.setProperty('--crate-glow', p.glow);
    containerEl.innerHTML = `
      <div class="bx-hero3d-aura"></div>
      <div class="bx-hero3d-shadow"></div>
      <div class="bx-hero3d-ring"></div>
      <div class="bx-hero3d-rig" id="bxHero3DRig">
        ${createModelHtml(box, sz)}
      </div>
    `;

    const rig = containerEl.querySelector('#bxHero3DRig');
    let rx = -20, ry = -30, dragging = false, moved = false, startX = 0, startY = 0;

    function triggerDrop() {
      const reduced = (() => {
        try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
      })();
      containerEl.classList.remove('is-falling', 'is-impact', 'is-idle', 'is-landed', 'is-shake', 'is-dragging');
      if (rig) rig.style.transform = '';
      if (reduced) {
        containerEl.classList.add('is-landed', 'is-idle');
        return;
      }
      void containerEl.offsetWidth;
      containerEl.classList.add('is-falling');
      if (window.YonixSFX) {
        try { window.YonixSFX.boxDropStart(1.0); } catch (_) {}
      }
      setTimeout(() => {
        containerEl.classList.remove('is-falling');
        containerEl.classList.add('is-landed', 'is-impact', 'is-shake');
        if (window.YonixSFX) {
          try { window.YonixSFX.boxImpact(1.05); } catch (_) {}
        }
        if (window.BoxFX?.burstAt) {
          const r = containerEl.getBoundingClientRect();
          window.BoxFX.burstAt(r.left + r.width / 2, r.bottom - 20, p.edge, 26, true);
        }
      }, 520);
      setTimeout(() => {
        if (window.YonixSFX) {
          try { window.YonixSFX.boxBounce(0.65); } catch (_) {}
        }
      }, 675);
      setTimeout(() => {
        containerEl.classList.remove('is-impact', 'is-shake');
        if (!dragging) containerEl.classList.add('is-idle');
      }, 970);
    }

    // Drag to inspect 3D model, click (without drag) to replay heavy slam!
    containerEl.onpointerdown = (e) => {
      if (containerEl.classList.contains('is-falling')) return;
      dragging = true; moved = false;
      startX = e.clientX; startY = e.clientY;
      containerEl.setPointerCapture?.(e.pointerId);
      containerEl.classList.remove('is-idle');
      containerEl.classList.add('is-dragging');
    };
    containerEl.onpointermove = (e) => {
      if (!dragging || !rig) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      startX = e.clientX; startY = e.clientY;
      ry += dx * 0.55;
      rx = Math.max(-55, Math.min(25, rx - dy * 0.45));
      rig.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    };
    containerEl.onpointerup = () => {
      if (!dragging) return;
      dragging = false;
      if (!moved) {
        rx = -20; ry = -30;
        triggerDrop();
      }
    };
    containerEl.onpointercancel = () => { dragging = false; };

    triggerDrop();
    return { triggerDrop, preset: p };
  }

  window.YonixBox3D = {
    PRESETS,
    getPreset,
    createModelHtml,
    mountHeroStage,
    injectStyles,
  };
})();
