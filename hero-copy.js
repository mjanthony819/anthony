/* Copy pass on the hero lines. The page body is rendered from a hosted bundle,
   so this rewrites the few lines that changed rather than the bundle itself.
   Anything not listed here is left exactly as it was. */
(() => {
  'use strict';

  const LINES = new Map([
    ['dual degree student', 'engineering x curiosity'],
    ['cs x finance', 'code meets capital'],
    ['building things', 'currently building'],
    ['walks -> jogs', 'slowly becoming a runner']
  ]);

  const TAGLINE = "building things that probably shouldn't exist.";
  const BOOK_TITLE = 'currently reading';
  const BOOK_VALUE = 'picking one now';

  function rewriteLines(root) {
    root.querySelectorAll('.as-st, .as-sec-i, .as-sec-t, .as-rt, .as-bt').forEach((el) => {
      if (el.children.length) return;
      const text = el.textContent.trim();
      const next = LINES.get(text);
      if (next) el.textContent = next;
    });
  }

  function rewriteBooks(root) {
    const books = root.querySelector('.as-books');
    if (!books || books.dataset.rw) return;
    const items = books.querySelectorAll('.as-sec-i');
    const title = books.querySelector('.as-sec-t');
    if (!items.length || !title) return;
    title.textContent = BOOK_TITLE;
    items[0].textContent = BOOK_VALUE;
    for (let i = 1; i < items.length; i++) items[i].remove();
    books.dataset.rw = '1';
  }

  function addTagline(root) {
    const stack = root.querySelector('.as-name-stack');
    if (!stack || stack.querySelector('.as-tag')) return;
    const tag = document.createElement('div');
    tag.className = 'as-tag';
    tag.textContent = TAGLINE;
    stack.appendChild(tag);
  }


  // Phone: the portrait is a background layer of the hero and, at 390px, it
  // landed on top of the stats block. The bundle's own stylesheet wins over a
  // plain override, so set it inline, below the stats and a touch smaller.
  function fixPortrait() {
    const hero = document.querySelector('.as-hero');
    if (!hero) return false;
    if (window.innerWidth <= 700) {
      hero.style.setProperty('background-position', '4% 90%, 96% 30%', 'important');
      hero.style.setProperty('background-size', '140px auto, 104px auto', 'important');
    } else {
      hero.style.removeProperty('background-position');
      hero.style.removeProperty('background-size');
    }
    return true;
  }

  function apply() {
    const root = document.querySelector('.as-root');
    if (!root) return false;
    rewriteLines(root);
    rewriteBooks(root);
    addTagline(root);
    let n = 0;
    const portraitTimer = setInterval(() => {
      if (fixPortrait() || ++n > 40) clearInterval(portraitTimer);
    }, 250);
    addEventListener('resize', fixPortrait, { passive: true });
    return true;
  }

  let tries = 0;
  const timer = setInterval(() => {
    if (apply() || ++tries > 80) clearInterval(timer);
  }, 120);
})();
