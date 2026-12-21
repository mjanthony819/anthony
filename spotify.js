/* Spotify block for the /anthony/ stats column: top track of the month, top
   artist of the month, last played. Flat block, same family as the github
   block above it. The relay holds every credential; this file only renders. */
(() => {
  'use strict';
  const ENDPOINT = 'https://anthony-spotify.mjanthony819.workers.dev';
  const PREVIEW = 'spotify-preview.json';
  const DOWN = 'spotify is quiet right now';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function row(label) {
    const line = el('div', 'as-sp-row');
    line.appendChild(el('span', 'as-sp-label', label));
    const value = el('a', 'as-sp-value');
    value.target = '_blank';
    value.rel = 'noopener noreferrer';
    line.appendChild(value);
    return { line, value };
  }

  function build() {
    const wrap = el('div', 'as-sp');
    const head = el('div', 'as-sp-head');
    head.appendChild(el('span', null, 'spotify'));
    const preview = el('span', 'as-sp-preview', 'preview');
    preview.hidden = true;
    head.appendChild(preview);
    const art = el('a', 'as-sp-art');
    art.target = '_blank';
    art.rel = 'noopener noreferrer';
    art.hidden = true;
    const img = el('img');
    img.alt = '';
    art.appendChild(img);
    head.appendChild(art);
    wrap.appendChild(head);

    const body = el('div', 'as-sp-body');

    const rows = el('div', 'as-sp-rows');
    const topTrack = row('top track');
    const topArtist = row('top artist');
    const lastPlayed = row('last played');
    rows.append(topTrack.line, topArtist.line, lastPlayed.line);
    body.appendChild(rows);

    const quiet = el('div', 'as-sp-quiet');
    quiet.hidden = true;

    wrap.append(body, quiet);
    return { wrap, body, art, img, topTrack, topArtist, lastPlayed, quiet, preview };
  }

  function fill(entry, text, url) {
    entry.line.hidden = !text;
    entry.value.textContent = text || '';
    if (url) entry.value.href = url;
    else entry.value.removeAttribute('href');
  }

  async function getJSON(path, base) {
    const res = await fetch((base || ENDPOINT) + path, {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  function paint(ui, data, preview) {
    ui.preview.hidden = !preview;
    const ok = data && data.ok;
    const has = ok && (data.topTrack || data.topArtist || data.lastPlayed);
    if (!has) {
      ui.body.hidden = true;
      ui.quiet.hidden = false;
      ui.quiet.textContent = DOWN;
      return;
    }
    ui.quiet.hidden = true;
    ui.body.hidden = false;
    const t = data.topTrack || {};
    const a = data.topArtist || {};
    const l = data.lastPlayed || {};
    fill(ui.topTrack, t.title ? t.title + (t.artist ? ' - ' + t.artist : '') : 'not enough listening yet', t.url);
    fill(ui.topArtist, a.name || 'not enough listening yet', a.url);
    fill(ui.lastPlayed, l.title ? l.title + (l.artist ? ' - ' + l.artist : '') : 'nothing yet', l.url);
    const art = t.art || a.art || '';
    if (art) {
      ui.img.src = art;
      ui.art.hidden = false;
      if (t.url) ui.art.href = t.url;
      else ui.art.removeAttribute('href');
    } else {
      ui.art.hidden = true;
    }
  }

  function mount() {
    const content = document.querySelector('.as-content');
    const heatmap = content && content.querySelector('.as-hm');
    if (!content || !heatmap) return false;
    if (content.querySelector('.as-sp')) return true;
    const ui = build();
    heatmap.insertAdjacentElement('afterend', ui.wrap);
    const load = async () => {
      try {
        const live = await getJSON('/summary');
        if (live && live.ok && (live.topTrack || live.topArtist || live.lastPlayed)) {
          paint(ui, live, false);
          return;
        }
      } catch (e) { /* fall through to the preview */ }
      try {
        const res = await fetch(PREVIEW, { cache: 'no-store' });
        const data = res.ok ? await res.json() : null;
        paint(ui, data, true);
      } catch (e) {
        paint(ui, { ok: false }, false);
      }
    };
    load();
    setInterval(() => { if (!document.hidden) load(); }, 300000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    return true;
  }

  function waitForMount() {
    if (mount()) return;
    const seen = new MutationObserver(() => { if (mount()) seen.disconnect(); });
    seen.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => seen.disconnect(), 30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMount, { once: true });
  } else {
    waitForMount();
  }
})();
