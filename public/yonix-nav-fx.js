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
        background: linear-gradient(165deg, rgba(255, 255, 255, 0.85), rgba(78, 124, 255, 0.16));
        backdrop-filter: blur(18px) saturate(200%);
        -webkit-backdrop-filter: blur(18px) saturate(200%);
        border: 1px solid rgba(78, 124, 255, 0.34);
        box-shadow:
          0 6px 18px rgba(78, 124, 255, 0.16),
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
        background: linear-gradient(165deg, rgba(78, 124, 255, 0.26), rgba(37, 99, 235, 0.14));
        border-color: rgba(147, 197, 253, 0.38);
        box-shadow:
          0 6px 20px rgba(37, 99, 235, 0.28),
          inset 0 1px 0 rgba(255, 255, 255, 0.22);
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
        background: rgba(255, 255, 255, 0.72) !important;
        backdrop-filter: blur(22px) saturate(190%) !important;
        -webkit-backdrop-filter: blur(22px) saturate(190%) !important;
        border: 1px solid rgba(255, 255, 255, 0.92) !important;
        box-shadow: 0 10px 28px -8px rgba(15, 23, 42, 0.10), inset 0 1px 0 rgba(255, 255, 255, 1) !important;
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
        color: #1D4ED8 !important;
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
        .nav-in, .bx-nav-in { grid-template-columns: 1fr auto !important; padding-inline: 12px !important; }
      }
      @media (max-width: 560px) {
        .nav-right { gap: 6px !important; }
        .nav-login { padding: 6px 10px !important; font-size: 12px !important; }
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
      #ynxAutoMobDrawer a {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 11px 14px;
        border-radius: 13px;
        font-size: 14.5px;
        font-weight: 700;
        color: inherit;
        transition: background 0.18s ease, color 0.18s ease;
      }
      #ynxAutoMobDrawer a:hover { background: rgba(78, 124, 255, 0.10); }
      #ynxAutoMobDrawer a.active {
        background: linear-gradient(135deg, #4E7CFF, #2563EB);
        color: #FFFFFF;
        box-shadow: 0 6px 18px rgba(78, 124, 255, 0.30);
      }
    `;
    document.head.appendChild(st);
  }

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
    const p = location.pathname.replace(/\/+$/, '') || '/';
    let target = links.find((a) => a.classList.contains('active'));
    if (!target) {
      if (p.startsWith('/boxes') || p.startsWith('/box')) {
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
    return target;
  }

  function initNavbarLiquid() {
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
      const p = location.pathname.replace(/\/+$/, '') || '/';
      const items = [
        { href: '/#boutique', label: 'Boutique', match: (p === '/' || p.startsWith('/product') || p.startsWith('/checkout')) },
        { href: '/boxes', label: 'Miaouss Boxes', match: (p.startsWith('/boxes') || p.startsWith('/box')) },
        { href: '/inventory', label: 'Inventaire', match: p.startsWith('/inventory') },
        { href: '/#avis', label: 'Avis', match: false },
        { href: '/#faq', label: 'FAQ', match: false },
        { href: '/profile', label: 'Mon Profil', match: p.startsWith('/profile') },
      ];
      drawer.innerHTML = items.map((it) => `<a href="${it.href}" class="${it.match ? 'active' : ''}">${it.label}</a>`).join('');
      document.body.appendChild(backdrop);
      document.body.appendChild(drawer);

      const close = () => {
        drawer.classList.remove('open');
        backdrop.classList.remove('open');
      };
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
    const el = e.target.closest('.bx-card, .bx-btn-coral, .bx-btn-ghost, .bx-cat-btn, .inv-tab, .bx-mult, .bx-toggle-btn, .bx-links a, .nav-links a, .bx-pill, .bx-back-link');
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

      // Background preloader for Miaouss Boxes (/boxes, /box, API & 3D assets -> 0ms render)
      (function setupBoxesPreload() {
        let preloaded = false;
        function runPreload() {
          if (preloaded) return;
          preloaded = true;
          try {
            ['/boxes-theme.css', '/boxes-catalog.js', '/boxes-fx.js', '/boxes', '/box'].forEach((href) => {
              if (!document.querySelector(`link[rel="prefetch"][href="${href}"]`)) {
                const l = document.createElement('link');
                l.rel = 'prefetch';
                l.href = href;
                document.head.appendChild(l);
              }
            });
            [
              '/logos/boxes/box-limited.png',
              '/logos/boxes/box-starter.png',
              '/logos/boxes/box-premium.png',
              '/logos/boxes/box-rare.png',
              '/logos/boxes/box-legendary.png',
              '/logos/boxes/box-exclusive.png',
              '/logos/miaouss/miaouss-warning.png',
              '/logos/miaouss/miaouss-2.png',
              '/logos/miaouss/miaouss-coins.png',
            ].forEach((src) => { const im = new Image(); im.src = src; });

            if (!location.pathname.startsWith('/boxes') && !location.pathname.startsWith('/box')) {
              const tok = (() => { try { return localStorage.getItem('yonix_token') || sessionStorage.getItem('yonix_token') || ''; } catch (_) { return ''; } })();
              fetch('/api/boxes', {
                credentials: 'same-origin',
                headers: tok ? { 'x-yonix-token': tok } : {},
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => {
                  if (d && Array.isArray(d.boxes)) {
                    try {
                      sessionStorage.setItem('yonix_boxes_cache_v2', JSON.stringify({ ts: Date.now(), data: d }));
                    } catch (_) {}
                  }
                })
                .catch(() => {});
            }
          } catch (_) {}
        }

        // Trigger gently after idle AND immediately on hover/touch of any /boxes link
        if (typeof requestIdleCallback === 'function') requestIdleCallback(runPreload, { timeout: 1200 });
        else setTimeout(runPreload, 450);

        document.addEventListener('pointerover', (e) => {
          if (e.target.closest('a[href^="/boxes"], a[href^="/box"]')) runPreload();
        }, { passive: true });
        document.addEventListener('touchstart', (e) => {
          if (e.target.closest('a[href^="/boxes"], a[href^="/box"]')) runPreload();
        }, { passive: true });
      })();
    })();
