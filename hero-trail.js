/* Cursor trail for the hero name. The stack ships eight layers of "anthony"
   at fixed offsets, which reads as a static smear. This drives them from the
   pointer instead: every layer eases toward the one in front of it, so the
   tail lags, catches up and settles rather than snapping. */
(() => {
  'use strict';

  const LAYERS = 8;
  const DIST = [180, 140, 105, 75, 50, 32, 15, 5]; // t8 (back) to t1 (front)
  const EASE = [0.075, 0.10, 0.125, 0.15, 0.18, 0.22, 0.26, 0.32];
  const MAX_REACH = 260;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  let layers = null;
  let px = 0, py = 0;      // pointer, relative to the name centre
  let cur = null;          // eased offsets per layer {x, y}
  let raf = 0;
  let seen = false;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function collect() {
    const nodes = [...document.querySelectorAll('.as-name-stack .as-trail')];
    if (nodes.length < LAYERS) return false;
    nodes.sort((a, b) => {
      const n = (el) => Number((el.className.match(/as-t(\d)/) || [0, 0])[1]);
      return n(b) - n(a); // t8 first
    });
    layers = nodes.slice(0, LAYERS);
    cur = layers.map((el, i) => {
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform || '');
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: -DIST[i], y: -DIST[i] };
    });
    return true;
  }

  function onMove(e) {
    const stack = layers && layers[0].parentElement;
    if (!stack) return;
    const box = stack.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const len = Math.hypot(dx, dy) || 1;
    const reach = clamp(len / MAX_REACH, 0.12, 1);
    px = (dx / len) * reach;
    py = (dy / len) * reach;
    seen = true;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function tick() {
    raf = 0;
    if (!layers) return;
    for (let i = 0; i < LAYERS; i++) {
      const tx = px * DIST[i];
      const ty = py * DIST[i];
      const c = cur[i];
      c.x += (tx - c.x) * EASE[i];
      c.y += (ty - c.y) * EASE[i];
      layers[i].style.setProperty('--tx', c.x.toFixed(2) + 'px');
      layers[i].style.setProperty('--ty', c.y.toFixed(2) + 'px');
    }
    // Keep the loop alive. The bundle also animates these layers itself; the
    // stylesheet pins transform to our custom properties so ours is the one
    // that paints, and the bundle's inline writes stop showing.
    if (!document.hidden) raf = requestAnimationFrame(tick);
  }

  function init() {
    if (!collect()) return false;
    if (reduce.matches) return true;
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('mousemove', onMove, { passive: true });
    return true;
  }

  let tries = 0;
  const timer = setInterval(() => {
    if (init() || ++tries > 80) clearInterval(timer);
  }, 120);
})();
