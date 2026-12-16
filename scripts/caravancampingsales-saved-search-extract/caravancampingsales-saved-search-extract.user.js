// ==UserScript==
// @name         caravancampingsales saved-search extract
// @namespace    caravancampingsales-saved-search-extract
// @version      0.1.0
// @updateURL    https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/caravancampingsales-saved-search-extract/caravancampingsales-saved-search-extract.user.js
// @downloadURL  https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/caravancampingsales-saved-search-extract/caravancampingsales-saved-search-extract.user.js
// @description  Runs every saved search on caravancampingsales.com.au and saves one CSV per search.
// @match        https://www.caravancampingsales.com.au/saved-searches*
// @match        https://www.caravancampingsales.com.au/items/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const MAX_PAGES = 20;               // safety cap per saved search
  const PAGE_DELAY = [2500, 5000];    // ms between result pages
  const SEARCH_DELAY = [4000, 8000];  // ms between saved searches
  const KEY = 'cc_tracker_state';
  const BASE_COLS = ['capturedAt', 'searchName', 'id', 'url', 'title', 'price', 'priceNum',
                     'priceNote', 'photos', 'caravan-category', 'sleeps', 'kms-taco',
                     'sellerType', 'state'];

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = ([a, b]) => a + Math.random() * (b - a);
  const clean = s => (s || '').trim().replace(/\s+/g, ' ');
  const pad = n => String(n).padStart(2, '0');
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
  const save = s => sessionStorage.setItem(KEY, JSON.stringify(s));

  async function waitFor(fn, timeout = 15000, step = 250) {
    const t = Date.now();
    while (Date.now() - t < timeout) { const v = fn(); if (v) return v; await sleep(step); }
    return null;
  }

  function stamps(d = new Date()) {
    const dd = pad(d.getDate()), mm = pad(d.getMonth() + 1), yyyy = d.getFullYear();
    const hh = pad(d.getHours()), mi = pad(d.getMinutes());
    return { display: `${dd}/${mm}/${yyyy} ${hh}:${mi}`, file: `${dd}-${mm}-${yyyy}_${hh}${mi}` };
  }
  const safeName = n => n.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'search';

  // ---------- results page parsing ----------
  const isResults = /^\/items\/?$/.test(location.pathname);
  const isSaved = location.pathname.startsWith('/saved-searches');

  const cardLinks = () =>
    [...document.querySelectorAll('a[aria-labelledby$="-content"][href*="/items/details/"]')];

  function parseCard(link, searchName, capturedAt) {
    const root = document.getElementById(link.getAttribute('aria-labelledby'));
    if (!root) return null;
    const url = new URL(link.getAttribute('href'), location.origin);
    const id = url.pathname.split('/').filter(Boolean).pop();
    const row = { capturedAt, searchName, id, url: url.origin + url.pathname };

    row.title = clean([...root.querySelectorAll('span[style*="line-clamp"]')]
      .map(s => s.textContent).find(t => t.trim()));
    row.price = clean([...root.querySelectorAll('span')]
      .map(s => s.textContent).find(t => /^\s*\$\s*[\d,]+/.test(t)));
    row.priceNum = row.price ? row.price.replace(/[^\d]/g, '') : '';
    row.priceNote = clean(root.querySelector('a[href*="price-guide"]')?.textContent);
    row.photos = clean(root.querySelector('[data-icontype="photo-solid"]')
      ?.parentElement?.querySelector('span')?.textContent);

    root.querySelectorAll('[data-icontype]').forEach(ic => {
      const type = ic.getAttribute('data-icontype');
      if (['photo-solid', 'save', 'arrow-right', 'arrow-left'].includes(type)) return;
      const val = clean(ic.parentElement?.querySelector('span')?.textContent || ic.getAttribute('alt'));
      if (val) row[type] = val;
    });

    const [type, st] = clean(root.querySelector('[data-testid="seller-section"]')?.textContent)
      .split('•').map(clean);
    row.sellerType = type || '';
    row.state = st || '';
    return row;
  }

  function collectInto(rows, searchName, capturedAt) {
    let added = 0;
    cardLinks().forEach(l => {
      const r = parseCard(l, searchName, capturedAt);
      if (r && !rows[r.id]) { rows[r.id] = r; added++; }
    });
    return added;
  }

  function nextButton() {
    const nav = document.querySelector('nav[aria-label="pagination"]');
    return nav ? [...nav.querySelectorAll('button')].find(b => /^next$/i.test(clean(b.textContent))) : null;
  }
  const pageLabel = () => clean(document.querySelector('nav[aria-label="pagination"] span')?.textContent);

  // ---------- CSV / download ----------
  function downloadCsv(rows, searchName, fileStamp) {
    const list = Object.values(rows);
    const extra = [...new Set(list.flatMap(Object.keys))].filter(c => !BASE_COLS.includes(c));
    const cols = [...BASE_COLS, ...extra];
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [cols.join(','), ...list.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `caravan_${safeName(searchName)}_${fileStamp}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- saved-searches page: build queue ----------
  async function startRun() {
    const sel = 'a[id^="saved-search-title-"][href]';
    if (!(await waitFor(() => document.querySelector(sel), 15000))) return status('No saved searches found');
    const seen = new Set(), counts = {};
    const queue = [];
    document.querySelectorAll(sel).forEach(a => {
      if (seen.has(a.href)) return; seen.add(a.href);
      let name = clean(a.textContent);
      counts[name] = (counts[name] || 0) + 1;
      if (counts[name] > 1) name += ` (${counts[name]})`;
      queue.push({ name, url: a.href });
    });
    const st = stamps();
    const state = { running: true, queue, idx: 0, rows: {}, pages: 0,
                    capturedAt: st.display, fileStamp: st.file };
    save(state);
    status(`Starting ${queue.length} searches...`);
    location.href = queue[0].url;
  }

  // ---------- results page: process current saved search ----------
  let busy = false, stopped = false;

  async function processSearch(state) {
    if (busy) return; busy = true;
    const s = state.queue[state.idx];

    while (state.pages < MAX_PAGES) {
      if (stopped) return status('Stopped');
      if (await waitFor(() => cardLinks().length, 15000)) {
        window.scrollTo(0, document.body.scrollHeight); await sleep(600);
        const added = collectInto(state.rows, s.name, state.capturedAt);
        state.pages++; save(state);
        status(`[${state.idx + 1}/${state.queue.length}] ${s.name} ${pageLabel()} +${added} (${Object.keys(state.rows).length})`);
      }
      const next = nextButton();
      if (!next || next.disabled) break;

      const beforeHref = cardLinks()[0]?.href;
      await sleep(rand(PAGE_DELAY));
      next.click();
      const changed = await waitFor(() => cardLinks()[0]?.href && cardLinks()[0].href !== beforeHref, 15000);
      if (!changed) { status('Page did not change, moving on'); break; }
      await sleep(500);
    }

    // finished this saved search
    downloadCsv(state.rows, s.name, state.fileStamp);
    await sleep(1500);
    state.idx++; state.rows = {}; state.pages = 0;

    if (state.idx < state.queue.length) {
      save(state);
      await sleep(rand(SEARCH_DELAY));
      location.href = state.queue[state.idx].url;
    } else {
      sessionStorage.removeItem(KEY);
      sessionStorage.setItem('cc_tracker_done', `Done: ${state.queue.length} searches saved`);
      location.href = '/saved-searches';
    }
  }

  // ---------- UI ----------
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:99999;background:#222;color:#fff;padding:8px;border-radius:6px;font:12px sans-serif;display:flex;flex-direction:column;gap:4px;max-width:320px';
  const msg = document.createElement('div'); msg.textContent = 'Ready';
  const mk = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; return b; };
  function status(s) { msg.textContent = s; }
  box.append(msg);

  if (isSaved) {
    box.append(mk('Run all searches', startRun));
    const done = sessionStorage.getItem('cc_tracker_done');
    if (done) { status(done); sessionStorage.removeItem('cc_tracker_done'); }
  }
  if (isResults) {
    box.append(
      mk('This page only (test)', () => {
        const st = stamps(), rows = {};
        collectInto(rows, 'manual', st.display);
        downloadCsv(rows, 'manual', st.file);
        status(`Test: ${Object.keys(rows).length} rows`);
      }),
      mk('Stop', () => {
        stopped = true;
        const s = load(); if (s) { s.running = false; save(s); }
        status('Stopped');
      })
    );
  }
  document.body.appendChild(box);

  // resume automatically on a results page during a run
  if (isResults) {
    const state = load();
    if (state?.running && state.queue?.[state.idx]) processSearch(state);
  }
})();
