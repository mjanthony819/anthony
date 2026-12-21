/* Spotify strip for the /anthony/ page: what is playing now, plus the five
   tracks played most in the last month. Data comes from the private relay;
   no credentials live in this file. If Spotify is idle or the relay is down
   the strip falls back to one quiet line instead of an error or empty box. */
(() => {
  'use strict';
  const ENDPOINT = 'https://anthony-spotify.mjanthony819.workers.dev';
  const NOW_EVERY = 45000;
  const QUIET = 'not playing anything right now';
  const DOWN = 'spotify is quiet right now';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function build() {
    const wrap = el('div', 'as-sp');
    wrap.appendChild(el('div', 'as-sp-cap', 'spotify'));
    const card = el('div', 'as-sp-card');
    const now = el('div', 'as-sp-now');
    const art = el('a', 'as-sp-art');
    art.hidden = true;
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    art.appendChild(img);
    const meta = el('div', 'as-sp-meta');
    const link = el('a');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const track = el('div', 'as-sp-track');
    const artist = el('div', 'as-sp-artist');
    link.append(track, artist);
    meta.append(link);
    now.append(art, meta);
    const top = el('div', 'as-sp-top');
    top.hidden = true;
    top.appendChild(el('div', 'as-sp-sub', 'top this month'));
    const list = el('ol', 'as-sp-list');
    top.appendChild(list);
    card.append(now, top);
    wrap.appendChild(card);
    return { wrap, card, art, img, link, track, artist, meta, top, list };
  }

  function setQuiet(ui, message) {
    ui.art.hidden = true;
    ui.track.className = 'as-sp-quiet';
    ui.track.textContent = message;
    ui.artist.textContent = '';
    ui.link.removeAttribute('href');
  }

  function setTrack(ui, t) {
    ui.track.className = 'as-sp-track';
    ui.track.textContent = t.title || '';
    ui.artist.textContent = t.artist || '';
    if (t.url) {
      ui.link.href = t.url;
      ui.art.href = t.url;
    } else {
      ui.link.removeAttribute('href');
      ui.art.removeAttribute('href');
    }
    if (t.art) {
      ui.img.src = t.art;
      ui.art.hidden = false;
    } else {
      ui.art.hidden = true;
    }
  }

  function setTop(ui, tracks) {
    ui.list.replaceChildren();
    if (!tracks || !tracks.length) { ui.top.hidden = true; return; }
    tracks.slice(0, 5).forEach((t, i) => {
      const li = el('li');
      li.appendChild(el('span', 'as-sp-rank', String(i + 1).padStart(2, '0')));
      const name = el('span', 'as-sp-name', t.title || '');
      if (t.url) {
        const a = el('a');
        a.href = t.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.appendChild(name);
        li.appendChild(a);
      } else {
        li.appendChild(name);
      }
      if (t.artist) li.appendChild(el('span', 'as-sp-by', t.artist));
      ui.list.appendChild(li);
    });
    ui.top.hidden = false;
  }

  async function getJSON(path) {
    const res = await fetch(ENDPOINT + path, {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  function start(ui) {
    let timer = 0;
    let stopped = false;

    const paintNow = (data) => {
      if (data && data.ok && data.playing && data.track) setTrack(ui, data.track);
      else if (data && data.ok) setQuiet(ui, QUIET);
      else setQuiet(ui, DOWN);
      ui.card.classList.add('is-live');
    };

    const poll = async () => {
      try {
        paintNow(await getJSON('/now'));
      } catch (e) {
        paintNow({ ok: false });
      }
      if (!stopped && !document.hidden) timer = setTimeout(poll, NOW_EVERY);
    };

    const loadTop = async () => {
      try {
        const data = await getJSON('/top');
        setTop(ui, data && data.ok ? data.tracks : null);
      } catch (e) {
        setTop(ui, null);
      }
      ui.card.classList.add('is-live');
    };

    loadTop();
    poll();

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        clearTimeout(timer);
        poll();
      }
    });

    return () => { stopped = true; clearTimeout(timer); };
  }

  function mount() {
    const content = document.querySelector('.as-content');
    const heatmap = content && content.querySelector('.as-hm');
    if (!content || !heatmap) return false;
    if (content.querySelector('.as-sp')) return true;
    const ui = build();
    heatmap.insertAdjacentElement('afterend', ui.wrap);
    start(ui);
    return true;
  }

  function waitForMount() {
    if (mount()) return;
    const seen = new MutationObserver(() => {
      if (mount()) seen.disconnect();
    });
    seen.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => seen.disconnect(), 30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForMount, { once: true });
  } else {
    waitForMount();
  }
})();
