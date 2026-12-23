// public/yonix-nav-fx.js — Shared Liquid Glass Navbar Glider, Category Gliders & Smooth Page Transitions
(function () {
  // Inject unified Liquid Glass styles for navbar glider, bar gliders & page transitions
  if (!document.getElementById('ynxNavFxStyle')) {
    const st = document.createElement('style');
    st.id = 'ynxNavFxStyle';
    st.textContent = `
      .nav-links, .bx-links {
        position: relative !important;
        padding: 4px !important;
        border-radius: 999px;
      }
      .nav-links > a, .bx-links > a {
        position: relative;
        z-index: 2;
        padding: 7px 14px !important;
        border-radius: 999px !important;
        transition: color 0.22s ease, transform 0.2s ease !important;
      }
      .nav-links > a.active, .bx-links > a.active {
        color: #1D4ED8 !important;
        font-weight: 700 !important;
        background: transparent !important;
        border-color: transparent !important;
        box-shadow: none !important;
      }
      html[data-theme="dark"] .nav-links > a.active,
      html[data-theme="dark"] .bx-links > a.active {
        color: #93C5FD !important;
      }
      .nav-links > a:hover:not(.active), .bx-links > a:hover:not(.active) {
        background: rgba(78, 124, 255, 0.07) !important;
      }
      /* True Apple Liquid Glass Translucent Capsule Glider */
      .ynx-nav-glider {
        position: absolute;
        top: 4px;
        left: 0;
        height: calc(100% - 8px);
        width: 0;
        border-radius: 999px;
        background: linear-gradient(165deg, rgba(224, 238, 255, 0.92), rgba(78, 124, 255, 0.28));
        backdrop-filter: blur(18px) saturate(200%);
        -webkit-backdrop-filter: blur(18px) saturate(200%);
        border: 1px solid rgba(78, 124, 255, 0.44);
        box-shadow:
          0 6px 20px rgba(78, 124, 255, 0.22),
          inset 0 1px 0 rgba(255, 255, 255, 0.98);
        z-index: 1;
        pointer-events: none;
        opacity: 0;
        will-change: transform, width;
        transition:
          transform 0.50s cubic-bezier(0.22, 1.28, 0.36, 1),
          width 0.44s cubic-bezier(0.22, 1.2, 0.36, 1),
          opacity 0.2s ease;
      }
      html[data-theme="dark"] .ynx-nav-glider {
        background: linear-gradient(165deg, rgba(78, 124, 255, 0.34), rgba(37, 99, 235, 0.18));
        border-color: rgba(147, 197, 253, 0.45);
        box-shadow:
          0 6px 22px rgba(37, 99, 235, 0.34),
          inset 0 1px 0 rgba(255, 255, 255, 0.26);
      }
      .ynx-nav-glider.is-ready { opacity: 1; }

      /* Category / Tabs Liquid Glass Bar */
      .ynx-glass-bar {
        position: relative !important;
        display: inline-flex;
        align-items: center;
        flex-wrap: nowrap;
        max-width: 100%;
        overflow-x: auto;
        scrollbar-width: none;
        padding: 5px !important;
        border-radius: 18px !important;
        background: var(--bx-card, rgba(255, 255, 255, 0.72)) !important;
        backdrop-filter: blur(22px) saturate(190%) !important;
        -webkit-backdrop-filter: blur(22px) saturate(190%) !important;
        border: 1px solid var(--bx-border-glass, rgba(255, 255, 255, 0.92)) !important;
        box-shadow: var(--bx-shadow, 0 10px 28px -8px rgba(15, 23, 42, 0.10)) !important;
        gap: 4px !important;
      }
      .ynx-glass-bar::-webkit-scrollbar { display: none; }
      .ynx-glass-bar > button {
        position: relative;
        z-index: 2;
        background: transparent !important;
        border-color: transparent !important;
        box-shadow: none !important;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .ynx-glass-bar > button.active {
        color: var(--bx-blue-ink, #1D4ED8) !important;
        font-weight: 800 !important;
      }
      .ynx-bar-glider {
        position: absolute;
        top: 5px;
        left: 0;
        height: calc(100% - 10px);
        width: 0;
        border-radius: 13px;
        background: linear-gradient(165deg, rgba(255, 255, 255, 0.88), rgba(78, 124, 255, 0.18));
        backdrop-filter: blur(18px) saturate(200%);
        -webkit-backdrop-filter: blur(18px) saturate(200%);
        border: 1px solid rgba(78, 124, 255, 0.36);
        box-shadow: 0 6px 16px rgba(78, 124, 255, 0.16), inset 0 1px 0 rgba(255, 255, 255, 1);
        z-index: 1;
        pointer-events: none;
        opacity: 0;
        will-change: transform, width;
        transition:
          transform 0.52s cubic-bezier(0.22, 1.28, 0.36, 1),
          width 0.46s cubic-bezier(0.22, 1.2, 0.36, 1),
          opacity 0.2s ease;
      }
      html[data-theme="dark"] .ynx-bar-glider {
        background: linear-gradient(165deg, rgba(78, 124, 255, 0.28), rgba(37, 99, 235, 0.16));
        border-color: rgba(147, 197, 253, 0.38);
        box-shadow: 0 6px 18px rgba(37, 99, 235, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22);
      }
      .ynx-bar-glider.is-ready { opacity: 1; }

      /* Page Leave / Enter Transition (mirrors openProduct transition) */
      body.yonix-page-leaving {
        opacity: 0 !important;
        transform: scale(0.985) translateY(6px);
        filter: blur(6px);
        transition: opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1), transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), filter 0.22s ease;
        pointer-events: none;
      }
      @keyframes yonixPageEnter {
        0% { opacity: 0; transform: translateY(14px) scale(0.985); filter: blur(6px); }
        100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
      }

      /* Mobile Liquid Glass Top Hamburger & Drawer (shared on Boxes / Product / Checkout / Profile) */
      .ynx-ham-btn {
        display: none;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        align-items: center;
        justify-content: center;
        background: rgba(255, 255, 255, 0.85);
        border: 1px solid rgba(15, 23, 42, 0.12);
        color: #0F172A;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
        flex-shrink: 0;
        cursor: pointer;
      }
      html[data-theme="dark"] .ynx-ham-btn {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.16);
        color: #F8FAFC;
      }
      @media (max-width: 860px) {
        .ynx-ham-btn { display: inline-flex; }
        .nav-links, .bx-links { display: none !important; }
        .nav-in, .bx-nav-in { grid-template-columns: auto minmax(0, 1fr) !important; padding-inline: 12px !important; max-width: 100% !important; overflow: hidden !important; }
        .nav-right, .bx-nav-right { justify-self: end !important; min-width: 0 !important; max-width: 100% !important; }
      }
      @media (max-width: 560px) {
        .nav-right { gap: 6px !important; }
        .nav-login { padding: 6px 10px !important; font-size: 12px !important; }
      }
      /* Unified fixed floating Liquid Glass pill navbar on all subpages (mirrors index.html) */
      html.ynx-sub-fixed-nav body {
        padding-top: var(--ynx-nav-h, 66px) !important;
      }
      html.ynx-sub-fixed-nav header.nav,
      html.ynx-sub-fixed-nav header.bx-nav {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        z-index: 950 !important;
        height: auto !important;
        padding: 0 !important;
        margin: 0 !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        pointer-events: none !important;
        overflow: visible !important;
        transition: padding 0.42s cubic-bezier(0.16, 1, 0.3, 1), top 0.42s cubic-bezier(0.16, 1, 0.3, 1) !important;
      }
      html.ynx-sub-fixed-nav header.nav.scrolled,
      html.ynx-sub-fixed-nav header.bx-nav.scrolled {
        top: max(10px, env(safe-area-inset-top, 10px)) !important;
        padding: 0 16px !important;
      }
      html.ynx-sub-fixed-nav header.nav > .nav-in,
      html.ynx-sub-fixed-nav header.bx-nav > .bx-nav-in {
        width: 100% !important;
        max-width: 100vw !important;
        height: var(--ynx-nav-h, 66px) !important;
        margin-inline: auto !important;
        padding: 0 max(24px, calc((100vw - 1200px) / 2)) !important;
        border-radius: 0px !important;
        background: rgba(255, 255, 255, 0.82) !important;
        backdrop-filter: blur(24px) saturate(190%) !important;
        -webkit-backdrop-filter: blur(24px) saturate(190%) !important;
        border: 1px solid transparent !important;
        border-bottom: 1px solid rgba(226, 232, 240, 0.65) !important;
        box-shadow: 0 1px 2px 0 rgba(15, 23, 42, 0.03), inset 0 1px 1px 0 rgba(255, 255, 255, 0.95) !important;
        pointer-events: auto !important;
        transition:
          max-width 0.44s cubic-bezier(0.16, 1, 0.3, 1),
          width 0.44s cubic-bezier(0.16, 1, 0.3, 1),
          height 0.44s cubic-bezier(0.16, 1, 0.3, 1),
          padding 0.44s cubic-bezier(0.16, 1, 0.3, 1),
          border-radius 0.44s cubic-bezier(0.16, 1, 0.3, 1),
          background 0.35s ease,
          border-color 0.35s ease,
          box-shadow 0.35s ease !important;
      }
      html.ynx-sub-fixed-nav[data-theme="dark"] header.nav > .nav-in,
      html.ynx-sub-fixed-nav[data-theme="dark"] header.bx-nav > .bx-nav-in {
        background: rgba(17, 24, 39, 0.82) !important;
        border-bottom-color: rgba(255, 255, 255, 0.08) !important;
        box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.35), inset 0 1px 0 0 rgba(255, 255, 255, 0.14) !important;
      }
      html.ynx-sub-fixed-nav header.nav.scrolled > .nav-in,
      html.ynx-sub-fixed-nav header.bx-nav.scrolled > .bx-nav-in {
        width: min(1160px, 100%) !important;
        max-width: 1160px !important;
        height: 58px !important;
        padding: 0 14px 0 18px !important;
        border-radius: 40px !important;
        background: rgba(255, 255, 255, 0.84) !important;
        border: 1px solid rgba(255, 255, 255, 0.92) !important;
        box-shadow:
          0 18px 45px -8px rgba(15, 23, 42, 0.16),
          0 4px 16px rgba(78, 124, 255, 0.12),
          inset 0 1px 1px 0 rgba(255, 255, 255, 0.95) !important;
      }
      html.ynx-sub-fixed-nav[data-theme="dark"] header.nav.scrolled > .nav-in,
      html.ynx-sub-fixed-nav[data-theme="dark"] header.bx-nav.scrolled > .bx-nav-in {
        background: rgba(17, 24, 39, 0.84) !important;
        border: 1px solid rgba(255, 255, 255, 0.14) !important;
        box-shadow:
          0 22px 55px -10px rgba(0, 0, 0, 0.85),
          0 0 28px rgba(78, 124, 255, 0.16),
          inset 0 1px 0 0 rgba(255, 255, 255, 0.18) !important;
      }
      @media (max-width: 860px) {
        html.ynx-sub-fixed-nav header.nav > .nav-in,
        html.ynx-sub-fixed-nav header.bx-nav > .bx-nav-in {
          padding: 0 14px !important;
        }
      }
      @media (max-width: 640px) {
        html.ynx-sub-fixed-nav header.nav.scrolled,
        html.ynx-sub-fixed-nav header.bx-nav.scrolled {
          padding: 0 10px !important;
        }
        html.ynx-sub-fixed-nav header.nav.scrolled > .nav-in,
        html.ynx-sub-fixed-nav header.bx-nav.scrolled > .bx-nav-in {
          height: 54px !important;
          padding: 0 10px 0 14px !important;
        }
      }

      #ynxAutoMobBackdrop {
        position: fixed;
        inset: 0;
        z-index: 890;
        background: rgba(15, 23, 42, 0.34);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.24s ease;
      }
      #ynxAutoMobBackdrop.open { opacity: 1; pointer-events: auto; }
      #ynxAutoMobDrawer {
        position: fixed;
        top: 74px;
        left: 12px;
        right: 12px;
        z-index: 900;
        padding: 12px;
        border-radius: 22px;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(26px) saturate(190%);
        -webkit-backdrop-filter: blur(26px) saturate(190%);
        border: 1px solid rgba(255, 255, 255, 0.95);
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.22);
        display: flex;
        flex-direction: column;
        gap: 6px;
        opacity: 0;
        transform: translateY(-10px) scale(0.97);
        pointer-events: none;
        transition: opacity 0.24s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      html[data-theme="dark"] #ynxAutoMobDrawer {
        background: rgba(15, 23, 42, 0.92);
        border-color: rgba(255, 255, 255, 0.14);
        color: #F8FAFC;
      }
      #ynxAutoMobDrawer.open {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }
      #ynxAutoMobDrawer a, #ynxAutoMobDrawer button {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 11px;
        padding: 11px 14px;
        border-radius: 13px;
        font-size: 14.5px;
        font-weight: 700;
        color: inherit;
        background: transparent;
        border: none;
        cursor: pointer;
        text-align: left;
        width: 100%;
        text-decoration: none;
        transition: background 0.18s ease, color 0.18s ease;
      }
      #ynxAutoMobDrawer a svg, #ynxAutoMobDrawer button svg {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        opacity: 0.88;
      }
      #ynxAutoMobDrawer a:hover, #ynxAutoMobDrawer button:hover { background: rgba(78, 124, 255, 0.10); }
      #ynxAutoMobDrawer a.active {
        background: linear-gradient(135deg, #4E7CFF, #2563EB);
        color: #FFFFFF;
        box-shadow: 0 6px 18px rgba(78, 124, 255, 0.30);
      }
      #ynxAutoMobDrawer a.active svg { opacity: 1; }

      /* Suppression totale des bulles toast flottantes sur toutes les pages */
      .toast, .bx-toast, #bxToast, #toastEl, #toast {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }

      /* Daily Streak Liquid Glass Widget (/profile & /boxes) */
      .ynx-streak-card {
        position: relative;
        overflow: hidden;
        padding: 18px 20px;
        border-radius: 22px;
        background: rgba(255, 255, 255, 0.78);
        backdrop-filter: blur(24px) saturate(190%);
        -webkit-backdrop-filter: blur(24px) saturate(190%);
        border: 1px solid rgba(255, 255, 255, 0.92);
        box-shadow: 0 16px 40px -12px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.96);
        color: #0F172A;
      }
      html[data-theme="dark"] .ynx-streak-card {
        background: rgba(18, 32, 68, 0.58);
        border-color: rgba(255, 255, 255, 0.15);
        box-shadow: 0 22px 52px -14px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.16);
        color: #F8FAFC;
      }
      .ynx-streak-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 14px;
      }
      .ynx-streak-title-wrap {
        display: flex;
        align-items: center;
        gap: 11px;
        min-width: 0;
      }
      .ynx-streak-ico {
        width: 42px;
        height: 42px;
        border-radius: 13px;
        background: linear-gradient(145deg, rgba(78, 124, 255, 0.18), rgba(37, 99, 235, 0.08));
        border: 1px solid rgba(78, 124, 255, 0.32);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .ynx-streak-ico img { width: 26px; height: 26px; object-fit: contain; }
      .ynx-streak-h {
        font-size: 15.5px;
        font-weight: 800;
        letter-spacing: -0.01em;
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ynx-streak-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 10px;
        border-radius: 999px;
        background: rgba(78, 124, 255, 0.13);
        border: 1px solid rgba(78, 124, 255, 0.32);
        color: #1D4ED8;
        font-size: 11.5px;
        font-weight: 800;
      }
      html[data-theme="dark"] .ynx-streak-pill { color: #93C5FD; }
      .ynx-streak-pill.is-bonus {
        background: linear-gradient(135deg, rgba(78, 124, 255, 0.24), rgba(37, 99, 235, 0.18));
        text-decoration: none;
        cursor: pointer;
      }
      .ynx-streak-sub {
        font-size: 12px;
        color: #475569;
        margin-top: 2px;
      }
      html[data-theme="dark"] .ynx-streak-sub { color: #94A3B8; }
      .ynx-streak-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ynx-streak-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        height: 38px;
        padding: 0 16px;
        border-radius: 999px;
        border: 1px solid rgba(147, 197, 253, 0.55);
        background: linear-gradient(135deg, #4E7CFF, #2563EB);
        color: #FFFFFF;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        text-decoration: none;
        box-shadow: 0 8px 20px rgba(78, 124, 255, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.32);
        transition: transform 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
      }
      .ynx-streak-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(78, 124, 255, 0.42); }
      .ynx-streak-btn:disabled {
        background: rgba(148, 163, 184, 0.18);
        border-color: rgba(148, 163, 184, 0.32);
        color: #64748B;
        box-shadow: none;
        cursor: default;
      }
      html[data-theme="dark"] .ynx-streak-btn:disabled { color: #94A3B8; }
      .ynx-streak-btn.is-ghost {
        background: rgba(255, 255, 255, 0.72);
        border-color: rgba(78, 124, 255, 0.32);
        color: #1D4ED8;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9);
      }
      html[data-theme="dark"] .ynx-streak-btn.is-ghost {
        background: rgba(78, 124, 255, 0.16);
        border-color: rgba(147, 197, 253, 0.35);
        color: #93C5FD;
        box-shadow: none;
      }
      .ynx-streak-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 10px;
      }
      .ynx-streak-day {
        position: relative;
        padding: 12px 10px;
        border-radius: 16px;
        background: rgba(255, 255, 255, 0.62);
        border: 1px solid rgba(15, 23, 42, 0.08);
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 5px;
        transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
      }
      html[data-theme="dark"] .ynx-streak-day {
        background: rgba(15, 25, 52, 0.56);
        border-color: rgba(255, 255, 255, 0.10);
      }
      .ynx-streak-day.is-claimed {
        border-color: rgba(22, 163, 74, 0.36);
        background: rgba(22, 163, 74, 0.08);
      }
      .ynx-streak-day.is-claimable {
        background: linear-gradient(165deg, rgba(224, 238, 255, 0.92), rgba(78, 124, 255, 0.20));
        border: 1.5px solid rgba(78, 124, 255, 0.65);
        box-shadow: 0 10px 26px -8px rgba(78, 124, 255, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.95);
        transform: translateY(-2px);
      }
      html[data-theme="dark"] .ynx-streak-day.is-claimable {
        background: linear-gradient(165deg, rgba(78, 124, 255, 0.30), rgba(37, 99, 235, 0.16));
        border-color: rgba(147, 197, 253, 0.68);
        box-shadow: 0 12px 28px -8px rgba(37, 99, 235, 0.45);
      }
      .ynx-streak-dlabel {
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #64748B;
      }
      html[data-theme="dark"] .ynx-streak-dlabel { color: #94A3B8; }
      .ynx-streak-day.is-claimable .ynx-streak-dlabel { color: #1D4ED8; }
      html[data-theme="dark"] .ynx-streak-day.is-claimable .ynx-streak-dlabel { color: #93C5FD; }
      .ynx-streak-dicon {
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #2563EB;
      }
      html[data-theme="dark"] .ynx-streak-dicon { color: #60A5FA; }
      .ynx-streak-dicon img { width: 28px; height: 28px; object-fit: contain; }
      .ynx-streak-dval {
        font-size: 12.5px;
        font-weight: 800;
        line-height: 1.2;
      }
      .ynx-streak-dsub {
        font-size: 10.5px;
        color: #64748B;
        line-height: 1.2;
      }
      html[data-theme="dark"] .ynx-streak-dsub { color: #94A3B8; }
      .ynx-streak-dstat {
        font-size: 10px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 999px;
        margin-top: 2px;
      }
      .ynx-streak-day.is-claimed .ynx-streak-dstat { background: rgba(22, 163, 74, 0.14); color: #16A34A; }
      .ynx-streak-day.is-claimable .ynx-streak-dstat { background: rgba(78, 124, 255, 0.18); color: #1D4ED8; }
      html[data-theme="dark"] .ynx-streak-day.is-claimable .ynx-streak-dstat { color: #BFDBFE; }
      .ynx-streak-day.is-locked .ynx-streak-dstat { background: rgba(148, 163, 184, 0.12); color: #64748B; }
      @media (max-width: 680px) {
        .ynx-streak-card { padding: 14px; border-radius: 18px; }
        .ynx-streak-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .ynx-streak-day.is-day5 { grid-column: 1 / -1; }
      }
    `;
    document.head.appendChild(st);
  }

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getStoredAuthHeaders() {
    const h = { 'Content-Type': 'application/json' };
    try {
      const t = localStorage.getItem('yonix_token') || sessionStorage.getItem('yonix_token');
      const e = localStorage.getItem('yonix_email') || sessionStorage.getItem('yonix_email');
      if (t) h['x-yonix-token'] = t;
      if (e) h['x-yonix-email'] = e;
    } catch (_) {}
    return h;
  }

  window.YonixMountStreak = function (hostEl, initialStreak, opts = {}) {
    if (!hostEl || !initialStreak) return;
    let state = initialStreak;
    let claiming = false;

    const iconForKind = (kind) => {
      if (kind === 'spin') {
        return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.5 3.8"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>';
      }
      if (kind === 'jackpot') {
        return '<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h18"/><path d="M5 14l2-8 5 4 5-4 2 8H5z"/></svg>';
      }
      return '<img src="/logos/miaouss/miaouss-coins.png" alt="">';
    };

    const render = () => {
      const bonusCount = Number(state.bonusSpins || 0);
      const total = Number(state.totalStreak || 0);
      const best = Number(state.bestStreak || 0);
      const canClaim = Boolean(state.canClaim);
      const nextDay = Number(state.nextDay || 1);

      const daysHtml = (state.days || []).map((d) => {
        const cls = d.status === 'claimed' ? 'is-claimed' : d.status === 'claimable' ? 'is-claimable' : 'is-locked';
        const stLabel = d.status === 'claimed' ? 'Validé' : d.status === 'claimable' ? 'Disponible' : 'À venir';
        return `
          <div class="ynx-streak-day ${cls} ${d.day === 5 ? 'is-day5' : ''}">
            <span class="ynx-streak-dlabel">Jour ${d.day}</span>
            <span class="ynx-streak-dicon">${iconForKind(d.kind)}</span>
            <span class="ynx-streak-dval">${escHtml(d.title)}</span>
            <span class="ynx-streak-dsub">${escHtml(d.subtitle)}</span>
            <span class="ynx-streak-dstat">${stLabel}</span>
          </div>
        `;
      }).join('');

      hostEl.innerHTML = `
        <section class="ynx-streak-card" aria-label="Bonus de connexion quotidienne">
          <div class="ynx-streak-top">
            <div class="ynx-streak-title-wrap">
              <div class="ynx-streak-ico"><img src="/logos/miaouss/miaouss-coins.png" alt=""></div>
              <div>
                <div class="ynx-streak-h">
                  <span>Streak quotidien</span>
                  <span class="ynx-streak-pill">${total} jour${total > 1 ? 's' : ''}</span>
                  ${bonusCount > 0 ? `<a href="/#roulette" class="ynx-streak-pill is-bonus">+${bonusCount} tour${bonusCount > 1 ? 's' : ''} roulette</a>` : ''}
                </div>
                <div class="ynx-streak-sub">Crédits boutique non misables · Record : ${best} j</div>
              </div>
            </div>
            <div class="ynx-streak-actions">
              ${bonusCount > 0 ? `<a href="/#roulette" class="ynx-streak-btn is-ghost">Tourner la roulette</a>` : ''}
              <button type="button" class="ynx-streak-btn" id="ynxClaimStreakBtn" ${canClaim ? '' : 'disabled'}>
                ${canClaim ? `Récupérer Jour ${nextDay}` : 'Récupéré aujourd’hui'}
              </button>
            </div>
          </div>
          <div class="ynx-streak-grid">${daysHtml}</div>
        </section>
      `;

      const btn = hostEl.querySelector('#ynxClaimStreakBtn');
      if (btn && canClaim) {
        btn.onclick = async () => {
          if (claiming) return;
          claiming = true;
          btn.disabled = true;
          btn.textContent = 'Validation…';
          try {
            const r = await fetch('/api/account/orders', {
              method: 'POST',
              credentials: 'same-origin',
              headers: getStoredAuthHeaders(),
              body: JSON.stringify({ action: 'claim_streak' }),
            });
            const data = await r.json();
            if (!r.ok || !data.ok) {
              if (typeof opts.onError === 'function') opts.onError(data.error || 'Impossible de récupérer le bonus.');
              if (data.streak) state = data.streak;
              render();
              return;
            }
            state = data.streak;
            render();
            if (typeof opts.onClaimed === 'function') opts.onClaimed(data);
          } catch (_) {
            if (typeof opts.onError === 'function') opts.onError('Erreur réseau.');
            render();
          } finally {
            claiming = false;
          }
        };
      }
    };

    render();
  };

  function animateGlider(glider, container, targetEl, prevMap, animate) {
    if (!glider || !container || !targetEl || targetEl.offsetWidth === 0) return;
    const newLeft = targetEl.offsetLeft;
    const newWidth = targetEl.offsetWidth;
    const oldRect = prevMap.get(glider) || { left: newLeft, width: newWidth };
    prevMap.set(glider, { left: newLeft, width: newWidth });

    glider.style.width = `${newWidth}px`;
    glider.style.transform = `translate3d(${newLeft}px, 0, 0)`;
    glider.classList.add('is-ready');

    if (!animate || (oldRect.left === newLeft && oldRect.width === newWidth)) {
      glider.style.transition = 'none';
      requestAnimationFrame(() => { glider.style.transition = ''; });
      return;
    }

    if (typeof glider.animate === 'function') {
      const dist = newLeft - oldRect.left;
      const stretchLeft = dist >= 0 ? oldRect.left + dist * 0.22 : newLeft;
      const stretchRight = dist >= 0 ? newLeft + newWidth : oldRect.left + oldRect.width - Math.abs(dist) * 0.22;
      const stretchWidth = Math.max(newWidth, stretchRight - stretchLeft);
      const isRound = glider.classList.contains('ynx-nav-glider');
      const baseR = isRound ? '999px' : '13px';
      const midR = isRound ? '999px' : '20px';

      glider.style.transition = 'none';
      glider.animate([
        { transform: `translate3d(${oldRect.left}px, 0, 0) scaleY(1)`, width: `${oldRect.width}px`, borderRadius: baseR, filter: 'brightness(1)' },
        { transform: `translate3d(${stretchLeft}px, 0, 0) scaleY(0.84)`, width: `${stretchWidth}px`, borderRadius: midR, filter: 'brightness(1.12)', offset: 0.36 },
        { transform: `translate3d(${newLeft}px, 0, 0) scaleY(1.03)`, width: `${newWidth}px`, borderRadius: baseR, filter: 'brightness(1.02)', offset: 0.74 },
        { transform: `translate3d(${newLeft}px, 0, 0) scaleY(1)`, width: `${newWidth}px`, borderRadius: baseR, filter: 'brightness(1)' },
      ], { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      requestAnimationFrame(() => { glider.style.transition = ''; });
    }
  }

  const prevRects = new WeakMap();

  window.YonixSyncGlider = function (barEl, activeSelector = '.active', animate = true) {
    if (!barEl) return;
    if (!barEl.classList.contains('ynx-glass-bar') && !barEl.classList.contains('nav-links') && !barEl.classList.contains('bx-links')) {
      barEl.classList.add('ynx-glass-bar');
    }
    let glider = barEl.querySelector(':scope > .ynx-bar-glider, :scope > .ynx-nav-glider');
    if (!glider) {
      glider = document.createElement('div');
      const isNav = barEl.classList.contains('nav-links') || barEl.classList.contains('bx-links');
      glider.className = isNav ? 'ynx-nav-glider' : 'ynx-bar-glider';
      glider.setAttribute('aria-hidden', 'true');
      barEl.prepend(glider);
    }
    const active = barEl.querySelector(activeSelector);
    if (active) animateGlider(glider, barEl, active, prevRects, animate);
  };

  window.YonixSmoothNavigate = function (url) {
    document.body.classList.add('yonix-page-leaving');
    setTimeout(() => { window.location.href = url; }, 200);
  };

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) document.body.classList.remove('yonix-page-leaving');
  });

  function resolveInitialNavLink(bar) {
    const links = [...bar.querySelectorAll('a')];
    const p = location.pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
    let target = links.find((a) => a.classList.contains('active'));
    if (!target) {
      if (p.startsWith('/minijeux')) {
        target = links.find((a) => (a.getAttribute('href') || '').startsWith('/minijeux'));
      } else if (p.startsWith('/boxes') || p.startsWith('/box')) {
        target = links.find((a) => (a.getAttribute('href') || '').startsWith('/boxes'));
      } else if (p.startsWith('/inventory') || p.startsWith('/inventaire')) {
        target = links.find((a) => (a.getAttribute('href') || '').startsWith('/inventory'));
      } else if (p.startsWith('/profile') || p.startsWith('/account') || p.startsWith('/admin')) {
        target = links.find((a) => (a.getAttribute('href') || '').startsWith('/profile'));
      } else {
        const hash = (location.hash || '').replace(/^#/, '');
        if (hash === 'avis' || hash === 'faq') {
          target = links.find((a) => (a.getAttribute('href') || '').includes('#' + hash));
        }
        if (!target) {
          target = links.find((a) => {
            const h = a.getAttribute('href') || '';
            return h === '#boutique' || h === '/#boutique';
          }) || links[0];
        }
      }
    }
    links.forEach((a) => a.classList.toggle('active', a === target));
    const loginBtn = document.getElementById('navLoginBtn');
    if (loginBtn && (p.startsWith('/profile') || p.startsWith('/account') || p.startsWith('/admin'))) {
      loginBtn.classList.add('active');
    }
    return target;
  }

  function initSubpageFloatingNav() {
    const isHome = Boolean(document.getElementById('boutique') || document.querySelector('.hero'));
    if (isHome) return;
    const header = document.querySelector('header.bx-nav, header.nav');
    if (!header) return;
    const baseH = Math.max(54, Math.min(80, Math.round(header.getBoundingClientRect().height || 66)));
    document.documentElement.style.setProperty('--ynx-nav-h', baseH + 'px');
    document.documentElement.classList.add('ynx-sub-fixed-nav');

    const syncScroll = () => {
      const sc = (window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0) > 24;
      header.classList.toggle('scrolled', sc);
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', () => {
      if (!header.classList.contains('scrolled')) {
        const nextH = Math.max(54, Math.min(80, Math.round(header.getBoundingClientRect().height || baseH)));
        document.documentElement.style.setProperty('--ynx-nav-h', nextH + 'px');
      }
      syncScroll();
    }, { passive: true });
    const inner = header.querySelector('.nav-in, .bx-nav-in');
    if (inner) {
      inner.addEventListener('transitionend', (ev) => {
        if (ev.propertyName === 'max-width' || ev.propertyName === 'padding-left') {
          const bar = inner.querySelector('.nav-links, .bx-links');
          if (bar) window.YonixSyncGlider(bar, 'a.active', false);
        }
      });
    }
  }

  function initNavbarLiquid() {
    initSubpageFloatingNav();
    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
          entries.forEach((en) => {
            const bar = en.target;
            const sel = bar.classList.contains('ynx-glass-bar') ? 'button.active' : 'a.active';
            window.YonixSyncGlider(bar, sel, false);
          });
        })
      : null;

    document.querySelectorAll('.nav-links, .bx-links').forEach((bar) => {
      resolveInitialNavLink(bar);
      requestAnimationFrame(() => window.YonixSyncGlider(bar, 'a.active', false));
      if (ro) ro.observe(bar);

      bar.querySelectorAll('a').forEach((a) => {
        a.addEventListener('click', (e) => {
          const href = a.getAttribute('href') || '';
          if (!href || a.target === '_blank') return;

          // Update active link pill immediately with liquid stretch
          bar.querySelectorAll('a').forEach((x) => x.classList.remove('active'));
          a.classList.add('active');
          window.YonixSyncGlider(bar, 'a.active', true);

          // Same-page smooth hash links on home (#boutique, #avis, #faq)
          if (href.startsWith('#')) return;
          // Cross-page links -> glide first & perform page transition
          if (href.startsWith('/')) {
            e.preventDefault();
            window.YonixSmoothNavigate(href);
          }
        });
      });

      // Home scroll-spy syncing Boutique / Avis / FAQ pill silently when scrolling on index.html
      if (location.pathname === '/' || location.pathname === '/index.html') {
        const secMap = [
          { id: 'faq', sel: 'a[href="#faq"]' },
          { id: 'avis', sel: 'a[href="#avis"]' },
          { id: 'boutique', sel: 'a[href="#boutique"]' },
        ];
        let lastId = 'boutique';
        window.addEventListener('scroll', () => {
          const y = window.scrollY + 180;
          let cur = 'boutique';
          for (const s of secMap) {
            const el = document.getElementById(s.id);
            if (el && el.offsetTop <= y) { cur = s.id; break; }
          }
          if (cur !== lastId) {
            lastId = cur;
            const link = bar.querySelector(`a[href="#${cur}"]`);
            if (link) {
              bar.querySelectorAll('a').forEach((x) => x.classList.remove('active'));
              link.classList.add('active');
              window.YonixSyncGlider(bar, 'a.active', true);
            }
          }
        }, { passive: true });
      }
    });

    // Cross-page transitions for box cards, back links, and inventory CTAs
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = e.target.closest('a[href^="/"]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      if (a.closest('.nav-links, .bx-links')) return; // handled above with glider
      const href = a.getAttribute('href') || '';
      if (e.target.closest('#ynxAutoMobDrawer')) return; // handled below
      if (!href || href.startsWith('/api/') || href === location.pathname + location.search) return;
      if (href.startsWith('/#') && (location.pathname === '/' || location.pathname === '/index.html')) return;
      e.preventDefault();
      window.YonixSmoothNavigate(href);
    });

    // Inject unified top mobile hamburger button + drawer on subpages lacking #hamBtn
    const navRight = document.querySelector('.nav-right, .bx-nav-right');
    if (navRight && !document.getElementById('hamBtn') && !document.getElementById('ynxAutoHamBtn')) {
      const ham = document.createElement('button');
      ham.type = 'button';
      ham.id = 'ynxAutoHamBtn';
      ham.className = 'ynx-ham-btn';
      ham.setAttribute('aria-label', 'Menu');
      ham.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>';
      navRight.appendChild(ham);

      const backdrop = document.createElement('div');
      backdrop.id = 'ynxAutoMobBackdrop';
      const drawer = document.createElement('nav');
      drawer.id = 'ynxAutoMobDrawer';
      drawer.setAttribute('aria-label', 'Navigation mobile');
      const p = location.pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
      const items = [
        {
          href: '/#boutique',
          label: 'Boutique',
          match: (p === '/' || p.startsWith('/product') || p.startsWith('/checkout')),
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
        },
        {
          href: '/minijeux',
          label: 'Mini-Jeux',
          match: p.startsWith('/minijeux'),
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
        },
        {
          href: '/boxes',
          label: 'Miaouss Boxes',
          match: (p.startsWith('/boxes') || p.startsWith('/box')),
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
        },
        {
          href: '/inventory',
          label: 'Inventaire',
          match: p.startsWith('/inventory'),
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
        },
        {
          href: '/#avis',
          label: 'Avis',
          match: false,
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        },
        {
          href: '/profile',
          label: 'Mon Profil',
          match: p.startsWith('/profile'),
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        },
      ];
      drawer.innerHTML = items.map((it) => `<a href="${it.href}" class="${it.match ? 'active' : ''}">${it.icon}<span>${it.label}</span></a>`).join('') +
        `<button type="button" id="ynxDrawerThemeBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>Thème (Sombre / Clair)</span></button>`;
      document.body.appendChild(backdrop);
      document.body.appendChild(drawer);

      const close = () => {
        drawer.classList.remove('open');
        backdrop.classList.remove('open');
      };
      const themeBtnDrawer = document.getElementById('ynxDrawerThemeBtn');
      if (themeBtnDrawer) {
        themeBtnDrawer.addEventListener('click', () => {
          if (window.BoxFX?.toggleTheme) window.BoxFX.toggleTheme();
          else if (typeof window.toggleTheme === 'function') window.toggleTheme();
          else {
            const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
            const next = cur === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            try { localStorage.setItem('yonix_theme', next); } catch (_) {}
          }
          close();
        });
      }
      ham.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !drawer.classList.contains('open');
        drawer.classList.toggle('open', open);
        backdrop.classList.toggle('open', open);
      });
      backdrop.addEventListener('click', close);
      drawer.querySelectorAll('a').forEach((a) => {
        a.addEventListener('click', (e) => {
          e.preventDefault();
          close();
          window.YonixSmoothNavigate(a.getAttribute('href'));
        });
      });
    }
  }

  // Elastic liquid squish on click across boxes/inventory/nav controls
  document.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    const el = e.target.closest('.bx-card, .mg-card, .mg-play-btn, .mg-mini-btn, .mg-seg-btn, .bx-btn-coral, .bx-btn-ghost, .bx-cat-btn, .inv-tab, .bx-mult, .bx-toggle-btn, .bx-links a, .nav-links a, .bx-pill, .bx-back-link');
    if (!el || el.disabled || typeof el.animate !== 'function') return;
    const isCard = el.classList.contains('bx-card');
    el.animate(isCard ? [
      { transform: 'scale(1, 1)' },
      { transform: 'scale(0.97, 1.015)', offset: 0.28 },
      { transform: 'scale(1.015, 0.99)', offset: 0.65 },
      { transform: 'scale(1, 1)' },
    ] : [
      { transform: 'scale(1, 1)' },
      { transform: 'scale(0.94, 1.035)', offset: 0.25 },
      { transform: 'scale(1.032, 0.978)', offset: 0.62 },
      { transform: 'scale(0.994, 1.004)', offset: 0.84 },
      { transform: 'scale(1, 1)' },
    ], { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  }, { passive: true });

  window.addEventListener('resize', () => {
    document.querySelectorAll('.nav-links, .bx-links').forEach((bar) => window.YonixSyncGlider(bar, 'a.active', false));
    document.querySelectorAll('.ynx-glass-bar').forEach((bar) => window.YonixSyncGlider(bar, 'button.active', false));
  });

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initNavbarLiquid);
      } else {
        initNavbarLiquid();
      }
    })();
