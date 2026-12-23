/* Dot-matrix wave behind the hero on /anthony/.

   The page body is rendered from a hosted bundle, so this is a patch script in
   the same style as hero-copy.js and takeover.js: it adds its own layer and
   touches nothing else. The wave lives in a zero-height sticky wrapper that is
   inserted before .as-hero, so it adds no layout height, travels with the pinned
   hero, and sits under the hero's own background images (photo card, dog gif)
   and under every line of text.

   Motion: slow drift, one static frame when the reader asks for reduced motion,
   and the loop stops whenever the hero is off-screen or the tab is hidden. The
   field is solved at 30fps and is held still while the page scrolls or the hero
   takeover is still easing, so the wave never competes with the scroll. */
(() => {
  'use strict';

  // ---- tuning: the look is these numbers ----
  const CFG = {
    speed: 1.20,      // field time units per second (matches the reference pace)
    pitch: 10.0,      // css px between dot centres, before the dot cap widens it
    maxDots: 6500,    // dot count is the cost: the field is solved once per dot
    maxPitch: 18,     // ceiling so a very large screen does not get huge dots
    dprCap: 1,        // the mask is soft and the field is upscaled; retina buys nothing
    fps: 30,          // redraw ceiling; the drift is slow enough that 60 buys nothing
    holdMs: 520,      // stop redrawing this long after the last scroll / takeover paint
    base: 0.45,       // canvas opacity once faded in
    fadeMs: 900,
    level: 0.82        // brightness scale on the field itself
  };

  const TAU = Math.PI * 2;
  const FRAME_MS = 1000 / CFG.fps; // the loop's redraw interval

  // ---------- static value-noise tables ----------
  const NT = 128, NMASK = NT - 1;
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeTable(seed) {
    const rnd = mulberry32(seed), t = new Float32Array(NT * NT);
    for (let i = 0; i < t.length; i++) t[i] = rnd();
    return t;
  }
  const TAB_A = makeTable(1013);
  const TAB_B = makeTable(7717);

  function vnoise(tab, x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const i0 = xi & NMASK, j0 = yi & NMASK;
    const i1 = (i0 + 1) & NMASK, j1 = (j0 + 1) & NMASK;
    const a = tab[j0 * NT + i0], b = tab[j0 * NT + i1];
    const c = tab[j1 * NT + i0], d = tab[j1 * NT + i1];
    const top = a + (b - a) * u, bot = c + (d - c) * u;
    return top + (bot - top) * v;
  }
  function fbm(tab, x, y, oct) {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += amp * vnoise(tab, x * f, y * f); norm += amp; amp *= 0.5; f *= 2; }
    return s / norm;
  }

  // ---------- colour ramp: page dark -> ember -> amber -> warm cream ----------
  // Anchored on the page's own #14100d so the field dissolves into the hero
  // rather than sitting on it as a panel.
  const STOPS = [
    [0.00, 0x14, 0x10, 0x0d], [0.12, 0x1b, 0x12, 0x0b], [0.24, 0x2c, 0x18, 0x0a],
    [0.36, 0x46, 0x23, 0x0b], [0.48, 0x63, 0x30, 0x0d], [0.58, 0x7e, 0x41, 0x11],
    [0.68, 0x99, 0x55, 0x17], [0.77, 0xb2, 0x6d, 0x21], [0.85, 0xc8, 0x88, 0x30],
    [0.92, 0xd9, 0xa4, 0x46], [1.00, 0xe8, 0xbf, 0x6b]
  ];
  const LUT_N = 256, LUT = new Uint8Array(LUT_N * 3);
  for (let i = 0; i < LUT_N; i++) {
    const v = i / (LUT_N - 1);
    let k = 0;
    while (k < STOPS.length - 2 && v > STOPS[k + 1][0]) k++;
    const a = STOPS[k], b = STOPS[k + 1];
    const t = (v - a[0]) / (b[0] - a[0] || 1);
    LUT[i * 3] = a[1] + (b[1] - a[1]) * t;
    LUT[i * 3 + 1] = a[2] + (b[2] - a[2]) * t;
    LUT[i * 3 + 2] = a[3] + (b[3] - a[3]) * t;
  }

  // ---------- the wave field ----------
  const P = {
    nyf: 0.62,      // vertical frequency of the bands (few, wide bands)
    rw: 0.95,       // half-width of the ember ribbon, in field units
    rsoft: 0.42,    // how softly the ribbon bleeds into the dark
    ra: 0.62,       // ribbon brightness
    cw: 0.10,       // crest half-width
    csoft: 0.24,    // crest falloff
    ca: 0.18,       // crest brightness
    halo: 0.035,    // faint haze in the dark
    w1: 0.16,       // main horizontal waviness
    f1: 1.05,
    nz: 0.28,       // noise warp
    rwj: 0.45,      // ribbon width variation
    glow: 0.11,     // soft bloom around each band
    gwid: 0.95
  };

  const sstep = (e0, e1, x) => {
    let t = (x - e0) / (e1 - e0);
    if (t < 0) t = 0; else if (t > 1) t = 1;
    return t * t * (3 - 2 * t);
  };

  // The name and the photo card own the middle of the hero, so the field is
  // held back there and allowed to breathe toward the top and bottom edges.
  function shade(ny) {
    const d = Math.abs(ny - 0.44) / 0.56;
    const s = d > 1 ? 1 : d;
    return 0.30 + 0.70 * sstep(0, 1, s);
  }

  function fieldValue(nx, ny, t) {
    const warp = P.w1 * Math.sin(TAU * (nx * P.f1 + 0.048 * t) + 0.7)
      + 0.050 * Math.sin(TAU * (nx * 2.40 - 0.033 * t) + 2.4)
      + P.nz * (fbm(TAB_A, nx * 1.20 + 0.055 * t, ny * 0.90 - 0.02 * t, 3) - 0.5);
    const f = Math.sin(TAU * (ny * P.nyf + warp) + 0.14 * t);
    const d = f < 0 ? -f : f;
    const rwe = P.rw * (1 + P.rwj * (fbm(TAB_B, nx * 1.10, ny * 0.80, 2) - 0.5) * 2);
    let along = 1 - d / rwe;
    if (along < 0) along = 0; else if (along > 1) along = 1;
    const v = (P.ra * sstep(rwe, rwe - P.rsoft, d) * (0.88 + 0.12 * along)
      + P.ca * sstep(P.cw, P.cw - P.csoft, d)
      + P.glow * Math.exp(-(d / P.gwid) * (d / P.gwid))
      + P.halo * fbm(TAB_A, nx * 1.5, ny * 1.2, 2)) * CFG.level * shade(ny);
    return v < 0.04 ? 0.04 : (v > 1 ? 1 : v);
  }

  // ---------- state ----------
  let wrap, canvas, ctx, hero, root;
  let W = 0, H = 0, dpr = 1, cols = 0, rows = 0, cellW = 0, cellH = 0;
  let fieldCanvas, fieldCtx, fieldImage, maskCanvas;
  let t = 0.9, frames = 0, running = false, raf = 0, last = 0, lastPaint = 0, onScreen = true;
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fadeStart = 0, opacity = 0, lastBlur = 'none', covered = false, settled = false;
  let holdUntil = 0, drawMs = 0, drawCount = 0;

  function buildMask() {
    maskCanvas = document.createElement('canvas');
    maskCanvas.width = Math.round(W);
    maskCanvas.height = Math.round(H);
    const mc = maskCanvas.getContext('2d');
    const rnd = mulberry32(4242);
    const radius = Math.min(cellW, cellH) * 0.34;
    mc.fillStyle = '#ffffff';
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const cx = (i + 0.5) * cellW, cy = (j + 0.5) * cellH;
        mc.globalAlpha = 0.90 + 0.20 * rnd();   // per-dot grain, baked once
        mc.beginPath();
        mc.arc(cx, cy, radius, 0, TAU);
        mc.fill();
      }
    }
    mc.globalAlpha = 1;
  }

  function resize() {
    if (!canvas || !hero) return;
    const w = wrap.clientWidth || root.clientWidth || window.innerWidth;
    const h = hero.getBoundingClientRect().height || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, CFG.dprCap);
    W = Math.max(1, Math.round(w * dpr));
    H = Math.max(1, Math.round(h * dpr));
    canvas.width = W;
    canvas.height = H;
    canvas.style.height = Math.round(h) + 'px';

    let pitch = CFG.pitch;
    if ((w * h) / (pitch * pitch) > CFG.maxDots) pitch = Math.sqrt((w * h) / CFG.maxDots);
    if (pitch > CFG.maxPitch) pitch = CFG.maxPitch;
    cellW = pitch * dpr;
    cellH = pitch * dpr;
    cols = Math.max(1, Math.ceil(W / cellW));
    rows = Math.max(1, Math.ceil(H / cellH));

    fieldCanvas = document.createElement('canvas');
    fieldCanvas.width = cols;
    fieldCanvas.height = rows;
    fieldCtx = fieldCanvas.getContext('2d');
    fieldImage = fieldCtx.createImageData(cols, rows);

    buildMask();
    settled = false;
    draw(t);
  }

  function draw(now) {
    if (!cols || !rows) return;
    const t0 = performance.now();
    const data = fieldImage.data;
    let idx = 0;
    for (let j = 0; j < rows; j++) {
      const ny = (j + 0.5) / rows;
      for (let i = 0; i < cols; i++) {
        const v = fieldValue((i + 0.5) / cols, ny, now);
        let li = (v * (LUT_N - 1)) | 0;
        if (li > LUT_N - 1) li = LUT_N - 1;
        const o = li * 3;
        data[idx] = LUT[o];
        data[idx + 1] = LUT[o + 1];
        data[idx + 2] = LUT[o + 2];
        data[idx + 3] = 255;
        idx += 4;
      }
    }
    fieldCtx.putImageData(fieldImage, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(fieldCanvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    frames++;
    drawMs += performance.now() - t0;
    drawCount++;
  }

  // The hero fades and scales as the page scrolls (takeover.js), so the wave
  // rides the hero's own opacity instead of holding full brightness behind a
  // hero that is already gone.
  function paintOpacity(now) {
    let heroFade = 1;
    const inline = hero && hero.style.opacity;
    if (inline) {
      const parsed = parseFloat(inline);
      if (!isNaN(parsed)) heroFade = Math.min(1, Math.max(0, parsed));
    }
    let ramp = 1;
    if (fadeStart) {
      ramp = Math.min(1, (now - fadeStart) / CFG.fadeMs);
      ramp = ramp * ramp * (3 - 2 * ramp);
      if (ramp >= 1) fadeStart = 0;
    }
    const next = CFG.base * heroFade * ramp;
    if (Math.abs(next - opacity) > 0.004) {
      opacity = next;
      canvas.style.opacity = next.toFixed(3);
    }
    // The hero blurs as it scrolls away; the wave sits outside it, so it takes
    // the same blur or the dots stay sharp behind soft type.
    const blur = (hero && hero.style.filter) || 'none';
    if (blur !== lastBlur) { lastBlur = blur; canvas.style.filter = blur; }
  }

  function loop(now) {
    raf = 0;
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (now - lastPaint < FRAME_MS - 1) return; // display rate -> CFG.fps
    lastPaint = now;
    // Scrolling and the hero takeover are the two moments the page has to stay
    // smooth, so the field is held still there: the canvas keeps its last frame
    // and only its opacity follows the hero, which is a style write, not a solve.
    if (now < holdUntil) { last = 0; paintOpacity(now); return; }
    if (last) {
      const dt = Math.min(0.06, (now - last) / 1000);
      t += dt * CFG.speed;
    }
    last = now;
    draw(t);
    paintOpacity(now);
  }

  function start() {
    if (running || !canvas) return;
    running = true;
    last = 0;
    lastPaint = 0;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function settle() {
    if (reduce) {
      if (settled) return;
      settled = true;
      draw(t);
      fadeStart = 0;
      opacity = CFG.base;
      canvas.style.opacity = opacity.toFixed(3);
    } else {
      start();
    }
  }

  function coveredByContent() {
    const content = document.querySelector('.as-content');
    if (!content) return false;
    return content.getBoundingClientRect().top <= 1;
  }

  function sync() {
    if (!canvas) return;
    covered = coveredByContent();
    if (reduce || !onScreen || document.hidden || covered) { stop(); if (reduce) settle(); return; }
    start();
  }

  function mount() {
    root = document.querySelector('.as-root');
    hero = document.querySelector('.as-hero');
    if (!root || !hero || root.querySelector('.as-wave-wrap')) return !!root && !!hero;

    wrap = document.createElement('div');
    wrap.className = 'as-wave-wrap';
    wrap.setAttribute('aria-hidden', 'true');
    canvas = document.createElement('canvas');
    ctx = canvas.getContext('2d', { alpha: false });
    wrap.appendChild(canvas);
    root.insertBefore(wrap, root.firstChild);

    resize();
    fadeStart = performance.now();

    new IntersectionObserver((entries) => {
      onScreen = entries[0].isIntersecting;
      sync();
    }, { threshold: 0 }).observe(hero);

    document.addEventListener('visibilitychange', sync);
    const hold = () => { holdUntil = performance.now() + CFG.holdMs; };
    addEventListener('scroll', () => { hold(); sync(); }, { passive: true });
    // takeover.js eases the hero's transform, opacity and blur over about half a
    // second after the last scroll, so watch the hero itself and hold while it moves.
    if (hero) new MutationObserver(hold).observe(hero, { attributes: true, attributeFilter: ['style'] });

    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => { reduce = mq.matches; sync(); };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);

    let rt = 0;
    addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { resize(); if (!running && !reduce) sync(); }, 150);
    }, { passive: true });

    // test hooks: frame count and loop state, read by nothing on the page
    window.__heroWave = {
      get frames() { return frames; },
      get running() { return running; },
      get t() { return t; },
      get cols() { return cols; },
      get rows() { return rows; },
      get dots() { return cols * rows; },
      get dpr() { return dpr; },
      get avgDrawMs() { return drawCount ? drawMs / drawCount : 0; },
      get holdLeft() { return Math.max(0, holdUntil - performance.now()); }
    };

    sync();
    return true;
  }

  let tries = 0;
  const timer = setInterval(() => {
    if (mount() || ++tries > 100) clearInterval(timer);
  }, 120);
})();
