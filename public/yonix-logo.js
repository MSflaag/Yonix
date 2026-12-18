(function initYonixCrispLogos() {
  const SRC = '/logos/Yonix-nav.png?v=7';
  const cache = new Map();
  let masterImg = null;
  let loadingPromise = null;

  function loadMaster() {
    if (masterImg && masterImg.complete && masterImg.naturalWidth) {
      return Promise.resolve(masterImg);
    }
    if (loadingPromise) return loadingPromise;
    loadingPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { masterImg = img; resolve(img); };
      img.onerror = () => resolve(null);
      img.src = SRC;
    });
    return loadingPromise;
  }

  function renderCrispBitmap(img, targetPx) {
    const px = Math.max(32, Math.min(512, Math.round(targetPx)));
    if (cache.has(px)) return cache.get(px);
    if (px >= img.naturalWidth) return SRC;

    let cur = document.createElement('canvas');
    cur.width = img.naturalWidth;
    cur.height = img.naturalHeight;
    let ctx = cur.getContext('2d');
    ctx.drawImage(img, 0, 0);

    // Progressive 2x mipmap steps prevent Chrome GPU bilinear pixelation/aliasing
    while (cur.width > px * 2) {
      const nextSize = Math.max(px * 2, Math.floor(cur.width / 2));
      const nxt = document.createElement('canvas');
      nxt.width = nextSize;
      nxt.height = nextSize;
      const nctx = nxt.getContext('2d');
      nctx.imageSmoothingEnabled = true;
      nctx.imageSmoothingQuality = 'high';
      nctx.drawImage(cur, 0, 0, nextSize, nextSize);
      cur = nxt;
    }

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = px;
    finalCanvas.height = px;
    const fctx = finalCanvas.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(cur, 0, 0, px, px);

    try {
      const dataUrl = finalCanvas.toDataURL('image/png');
      cache.set(px, dataUrl);
      return dataUrl;
    } catch (e) {
      return SRC;
    }
  }

  async function applyAll() {
    const img = await loadMaster();
    if (!img) return;
    const dpr = Math.min(4, Math.max(1, window.devicePixelRatio || 1));
    const targets = document.querySelectorAll('.brand-mark img, .brand > img, .roul-hub img');
    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const cssSize = rect.width > 0 ? rect.width : 42;
      const px = Math.round(cssSize * dpr);
      const url = renderCrispBitmap(img, px);
      if (el.getAttribute('data-yonix-px') !== String(px)) {
        el.removeAttribute('srcset');
        el.src = url;
        el.setAttribute('data-yonix-px', String(px));
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyAll, { once: true });
  } else {
    applyAll();
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyAll, 120);
  }, { passive: true });
  window.refreshYonixCrispLogos = applyAll;
})();
