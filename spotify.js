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
    const mark = el('span', 'as-sp-mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="#1DB954" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>';
    head.appendChild(mark);
    head.appendChild(el('span', null, 'spotify'));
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
    return { wrap, body, art, img, topTrack, topArtist, lastPlayed, quiet };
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

  function paint(ui, data) {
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
          paint(ui, live);
          return;
        }
      } catch (e) { /* fall through to the preview */ }
      try {
        const res = await fetch(PREVIEW, { cache: 'no-store' });
        const data = res.ok ? await res.json() : null;
        paint(ui, data);
      } catch (e) {
        paint(ui, { ok: false });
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
