// ==UserScript==
// @name         Gumtree campervan saved-search extract
// @namespace    gumtree-campervan-saved-search-extract
// @version      0.1.0
// @updateURL    https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/gumtree-campervan-saved-search-extract/gumtree-campervan-saved-search-extract.user.js
// @downloadURL  https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/gumtree-campervan-saved-search-extract/gumtree-campervan-saved-search-extract.user.js
// @description  Runs every saved search on Gumtree Australia, collects the result tiles page by page and saves one CSV per search.
// @match        https://www.gumtree.com.au/m-saved-searches.html*
// @match        https://www.gumtree.com.au/s-*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ------------------------------------------------------------------ config
  const SAVED_URL = 'https://www.gumtree.com.au/m-saved-searches.html';
  const MAX_PAGES = 20;               // safety cap per saved search
  const PAGE_DELAY = [2500, 5000];    // ms before moving to the next result page
  const SEARCH_DELAY = [4000, 8000];  // ms before moving to the next saved search
  const KEY = 'gt_tracker_state';
  const DONE_KEY = 'gt_tracker_done';
  // Same column order as the Caravan search results data dictionary.
  const COLS = ['capturedAt', 'searchName', 'id', 'url', 'title', 'price', 'priceNum',
                'priceNote', 'photos', 'caravan-category', 'sleeps', 'kms-taco',
                'sellerType', 'state'];

  // ----------------------------------------------------------------- helpers
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = ([a, b]) => a + Math.random() * (b - a);
  const clean = s => (s || '').trim().replace(/\s+/g, ' ');
  const pad = n => String(n).padStart(2, '0');
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
  const save = s => sessionStorage.setItem(KEY, JSON.stringify(s));
  const withCommas = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  async function waitFor(fn, timeout = 20000, step = 250) {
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

  // ------------------------------------------------------------- tile parsing
  const TILE_LINK = 'a[href*="/web/listing/"]';
  const tileLinks = () => [...document.querySelectorAll(TILE_LINK)];

  function parseTile(link, searchName, capturedAt) {
    const url = new URL(link.getAttribute('href'), location.origin);
    const id = url.pathname.split('/').filter(Boolean).pop();
    if (!id) return null;

    const detail = link.querySelector('[data-testid="search-result-card-detail"]') || link;
    const row = { capturedAt, searchName, id, url: url.origin + url.pathname };

    row.title = clean(detail.querySelector('p')?.textContent);

    const h5 = detail.querySelector('h5');
    const priceText = clean(h5?.textContent);
    row.price = /\$\s*[\d,]+/.test(priceText) ? priceText : '';
    row.priceNum = row.price ? row.price.replace(/[^\d]/g, '') : '';
    // qualifier ("Negotiable" etc.) sits beside the price, in the same price row
    const priceRow = h5?.parentElement?.parentElement;
    row.priceNote = priceRow
      ? clean([...priceRow.querySelectorAll('p')].map(p => p.textContent).find(t => t.trim()))
      : '';

    row.photos = clean(link.querySelector('[data-testid="listing-images-icon"] p')?.textContent)
      .replace(/[^\d]/g, '');

    // Spec chips have no usable icon attribute, so classify them by their text.
    row['caravan-category'] = ''; row.sleeps = ''; row['kms-taco'] = '';
    const chips = [...link.querySelectorAll('[data-testid="search-result-card-attributes"] [data-chip] p')]
      .map(p => clean(p.textContent)).filter(Boolean);
    for (const c of chips) {
      let m;
      if ((m = c.match(/^([\d,\.]+)\s*km$/i))) {
        const n = parseInt(m[1].replace(/[^\d]/g, ''), 10);
        if (!isNaN(n)) row['kms-taco'] = `${withCommas(n)} km`;
      } else if ((m = c.match(/^sleeps\s+(\d+)/i))) {
        const n = parseInt(m[1], 10);
        row.sleeps = n === 1 ? '1 person' : `${n} people`;
      } else if (!row['caravan-category']) {
        row['caravan-category'] = c;      // first unrecognised chip; any others are ignored
      }
    }

    row.sellerType = '';                   // not shown on Gumtree tiles
    const locText = clean(link.querySelector('[data-testid="search-result-card-footer-location"]')?.textContent);
    const st = locText.split(',').pop().trim().toUpperCase();
    row.state = locText.includes(',') && /^[A-Z]{2,3}$/.test(st) ? st : '';
    return row;
  }

  function collectInto(rows, searchName, capturedAt) {
    let added = 0;
    tileLinks().forEach(l => {
      const r = parseTile(l, searchName, capturedAt);
      if (r && !rows[r.id]) { rows[r.id] = r; added++; }
    });
    return added;
  }

  // Next page: a real link when there is one, a disabled button otherwise.
  function findNext() {
    const a = document.querySelector('nav[data-testid="pagination"] a[data-testid="pagination-next"]')
           || document.querySelector('nav[aria-label="Pagination"] a[aria-label="Next page"]');
    return a && a.href && a.getAttribute('aria-disabled') !== 'true' ? a : null;
  }

  // Wait until tiles exist and the count stops changing (skeleton blocks load first).
  async function waitForTiles() {
    if (!(await waitFor(() => tileLinks().length, 20000))) return 0;
    let prev = -1, now = tileLinks().length;
    for (let i = 0; i < 10 && now !== prev; i++) { prev = now; await sleep(700); now = tileLinks().length; }
    return now;
  }

  // ----------------------------------------------------------------- CSV
  function downloadCsv(rows, searchName, fileStamp) {
    const list = Object.values(rows);
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [COLS.join(','), ...list.map(r => COLS.map(c => esc(r[c])).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `gumtree_${safeName(searchName)}_${fileStamp}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  // --------------------------------------------------- saved-searches page
  async function startRun() {
    const sel = '.my-savedsearches-name a[href]';
    if (!(await waitFor(() => document.querySelector(sel), 15000))) return status('No saved searches found');
    const seen = new Set(), counts = {}, queue = [];
    document.querySelectorAll(sel).forEach(a => {          // name links only; nothing else is touched
      const url = new URL(a.getAttribute('href'), location.origin).href;
      if (seen.has(url)) return; seen.add(url);
      let name = clean(a.textContent) || 'search';
      counts[name] = (counts[name] || 0) + 1;
      if (counts[name] > 1) name += ` (${counts[name]})`;
      queue.push({ name, url });
    });
    if (!queue.length) return status('No saved searches found');
    const st = stamps();
    save({ running: true, queue, idx: 0, rows: {}, pages: 0, log: [],
           capturedAt: st.display, fileStamp: st.file });
    status(`Starting ${queue.length} searches...`);
    location.href = queue[0].url;
  }

  // ---------------------------------------------------- results page
  let busy = false, stopped = false;

  async function processSearch(state) {
    if (busy) return; busy = true;
    const s = state.queue[state.idx];
    let note = '';

    const found = await waitForTiles();
    if (stopped) return status('Stopped');
    if (found) {
      const added = collectInto(state.rows, s.name, state.capturedAt);
      state.pages++; save(state);
      status(`[${state.idx + 1}/${state.queue.length}] ${s.name}: page ${state.pages}, +${added} (${Object.keys(state.rows).length})`);

      const next = findNext();
      if (next && added > 0 && state.pages < MAX_PAGES) {
        await sleep(rand(PAGE_DELAY));
        if (stopped) return status('Stopped');
        location.href = next.href;         // full page load; this script resumes on the next page
        return;
      }
      if (next && state.pages >= MAX_PAGES) note = `stopped at ${MAX_PAGES} pages`;
    } else if (!Object.keys(state.rows).length) {
      note = 'no listings found, no file written (blocked page or an empty search?)';
    }

    // this saved search is finished
    const count = Object.keys(state.rows).length;
    if (count) { downloadCsv(state.rows, s.name, state.fileStamp); await sleep(1500); }
    state.log.push({ name: s.name, rows: count, pages: state.pages, note });
    state.idx++; state.rows = {}; state.pages = 0;

    if (state.idx < state.queue.length) {
      save(state);
      await sleep(rand(SEARCH_DELAY));
      location.href = state.queue[state.idx].url;
    } else {
      sessionStorage.removeItem(KEY);
      const total = state.log.reduce((a, l) => a + l.rows, 0);
      const issues = state.log.filter(l => l.note).map(l => `${l.name}: ${l.note}`);
      sessionStorage.setItem(DONE_KEY, `Done: ${state.log.length} searches, ${total} listings.` +
        (issues.length ? ' Check: ' + issues.join('; ') : ''));
      location.href = SAVED_URL;
    }
  }

  // ------------------------------------------------------------------- UI
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:99999;background:#222;color:#fff;padding:8px;border-radius:6px;font:12px sans-serif;display:flex;flex-direction:column;gap:4px;max-width:340px';
  const msg = document.createElement('div'); msg.textContent = 'Ready';
  const mk = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; return b; };
  function status(s) { msg.textContent = s; }
  box.append(msg);

  const onSaved = location.pathname.startsWith('/m-saved-searches');
  const onResults = location.pathname.startsWith('/s-');

  if (onSaved) {
    box.append(mk('Run all searches', startRun));
    const done = sessionStorage.getItem(DONE_KEY);
    if (done) { status(done); sessionStorage.removeItem(DONE_KEY); }
  }
  if (onResults) {
    box.append(
      mk('This page only (test)', () => {
        const st = stamps(), rows = {};
        collectInto(rows, 'manual', st.display);
        if (Object.keys(rows).length) downloadCsv(rows, 'manual', st.file);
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

  if (onResults) {
    const state = load();
    if (state?.running && state.queue?.[state.idx]) processSearch(state);
  }
})();
