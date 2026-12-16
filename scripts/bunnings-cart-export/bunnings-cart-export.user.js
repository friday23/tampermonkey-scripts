// ==UserScript==
// @name         Bunnings Cart Export to CSV
// @namespace    bunnings-cart-export
// @version      1.1.1
// @updateURL    https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/bunnings-cart-export/bunnings-cart-export.user.js
// @downloadURL  https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/bunnings-cart-export/bunnings-cart-export.user.js
// @description  Export or print the cart, with aisle, bay and stock status, as a pick list
// @match        https://www.bunnings.com.au/*
// @noframes
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const PAGE_TIMEOUT = 25000; // max wait per item page (ms)
  const EXTRA_WAIT = 4000;    // extra wait for late aisle/stock text (ms)
  const PAUSE = 900;          // gap between item pages (ms)

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const money = s => {
    const m = s.replace(/,/g, '').match(/\d+(\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const fmt = n => (Number.isFinite(n) ? n.toFixed(2) : 'N/A');

  function readCart() {
    const items = [];
    const seen = new Set();
    document.querySelectorAll('[data-locator="cart-line-item-price"]').forEach(unitEl => {
      let card = unitEl;
      while (card && !(card.querySelector('a[href*="_p"]') && card.querySelector('input[aria-label="Quantity"]'))) {
        card = card.parentElement;
      }
      if (!card || seen.has(card)) return;
      seen.add(card);
      const link = card.querySelector('a[href*="_p"]');
      const name = card.querySelector('h3');
      const url = new URL(link.getAttribute('href'), location.origin).href;
      items.push({
        brand: text(name && name.previousElementSibling),
        name: text(name),
        number: (url.match(/_p(\d+)/) || [])[1] || 'N/A',
        url,
        image: card.querySelector('img') ? card.querySelector('img').src : '',
        qty: Number(card.querySelector('input[aria-label="Quantity"]').value),
        unit: money(text(unitEl)),
        total: money(text(card.querySelector('[data-locator="cart-item-price"]')))
      });
    });
    return items;
  }

  function readStorePanel(doc) {
    const heading = [...doc.querySelectorAll('h3')].find(h => text(h) === 'In-store');
    if (!heading) return null;
    const panel = heading.parentElement;
    const re = /Aisle\s*([A-Za-z0-9]+)\s*,\s*Bay\s*([A-Za-z0-9]+)/i;
    const loc = [...panel.querySelectorAll('span')].map(e => text(e).match(re)).find(Boolean);
    // The stock strip sits directly after the In-store block (or inside it).
    const next = panel.nextElementSibling;
    const strip = next && next.matches('[class*="bg-status-"]') ? next : panel.querySelector('[class*="bg-status-"]');
    const stock = text(strip && strip.querySelector('span'));
    return { aisle: loc ? loc[1] : 'N/A', bay: loc ? loc[2] : 'N/A', stock: stock || 'N/A' };
  }

  // Loads the item page in an invisible frame and waits for the In-store panel.
  async function visit(url) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:2000px;opacity:0;pointer-events:none;z-index:-1';
    frame.src = url;
    document.body.appendChild(frame);
    let result = null;
    try {
      const start = Date.now();
      let firstSeen = 0;
      while (Date.now() - start < PAGE_TIMEOUT) {
        await sleep(500);
        let found = null;
        try { found = readStorePanel(frame.contentDocument); } catch (e) { /* not ready or blocked */ }
        if (!found) continue;
        result = found;
        firstSeen = firstSeen || Date.now();
        const complete = found.aisle !== 'N/A' && found.stock !== 'N/A';
        if (complete || Date.now() - firstSeen > EXTRA_WAIT) break;
      }
    } finally {
      frame.remove();
    }
    return result
      ? { ...result, note: '' }
      : { aisle: 'N/A', bay: 'N/A', stock: 'N/A', note: 'In-store details did not load' };
  }

  function cell(v) {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheets treating text as a formula
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function sortItems(items) {
    const order = (a, b) => {
      if (a === 'N/A' || b === 'N/A') return (a === 'N/A') - (b === 'N/A');
      return a.localeCompare(b, undefined, { numeric: true });
    };
    items.sort((a, b) => order(a.aisle, b.aisle) || order(a.bay, b.bay));
  }

  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function printPage(items, store) {
    const units = items.reduce((s, i) => s + i.qty, 0);
    const grand = items.reduce((s, i) => s + (i.total || 0), 0);
    const missing = items.filter(i => [i.aisle, i.bay, i.stock].includes('N/A'));
    let aisle;
    const rows = items.map(i => {
      const heading = i.aisle === aisle ? '' :
        `<tr class="aisle"><td colspan="6">${i.aisle === 'N/A' ? 'Aisle not available' : 'Aisle ' + esc(i.aisle)}</td></tr>`;
      aisle = i.aisle;
      return heading + `<tr><td><span class="tick"></span></td>
        <td>${i.image ? `<img src="${esc(i.image)}" alt="">` : 'No picture'}</td>
        <td><b>${esc(i.brand)}</b><br>${esc(i.name)}<br><small>Item ${esc(i.number)} · <a href="${esc(i.url)}" target="_blank">product page</a></small>${i.note ? `<br><small>${esc(i.note)}</small>` : ''}</td>
        <td>Aisle ${esc(i.aisle)}, Bay ${esc(i.bay)}<br>${esc(i.stock)}</td>
        <td class="qty">${i.qty}</td>
        <td class="price">$${fmt(i.total)}<br><small>$${fmt(i.unit)} each</small></td></tr>`;
    }).join('');
    return `<!doctype html><meta charset="utf-8"><title>Bunnings pick list</title><style>
      @page { size: A4 portrait; margin: 12mm; }
      body { font: 11pt Arial, sans-serif; color: #000; background: #fff; margin: 0; padding: 8px; }
      table { width: 100%; border-collapse: collapse; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; }
      th, td { border-bottom: 1px solid #999; padding: 5px; text-align: left; vertical-align: middle; }
      img { width: 25mm; height: 25mm; object-fit: contain; }
      .aisle { break-after: avoid; }
      .aisle td { font-size: 13pt; font-weight: bold; border-bottom: 2px solid #000; padding-top: 10px; }
      .tick { display: inline-block; width: 5mm; height: 5mm; border: 1.5px solid #000; }
      .qty { font-size: 18pt; font-weight: bold; text-align: center; }
      .price { text-align: right; white-space: nowrap; }
      a { color: #000; }
    </style>
    <h2>Pick list: ${esc(store)}</h2>
    <p>${esc(new Date().toLocaleString('en-AU'))} · ${items.length} products · ${units} units</p>
    <table><thead><tr><th>✓</th><th>Picture</th><th>Product</th><th>Location</th><th>Qty</th><th>Price</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <h3 style="text-align:right">Grand total: $${fmt(grand)}</h3>
    ${missing.length ? `<p><b>Ask staff about:</b> ${missing.map(i => esc(i.name)).join('; ')}</p>` : ''}`;
  }

  // Shows the list over the cart, so no pop-up permission is needed.
  function showPreview(items, store) {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;display:flex;flex-direction:column';
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;padding:8px;background:#0d5257';
    const view = document.createElement('iframe');
    view.style.cssText = 'flex:1;border:0;width:100%';
    const make = (label, action) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'background:#fff;color:#000;border:0;border-radius:4px;padding:6px 16px;cursor:pointer;font-weight:bold';
      b.addEventListener('click', action);
      bar.appendChild(b);
    };
    make('Print / Save as PDF', () => { view.contentWindow.focus(); view.contentWindow.print(); });
    make('Close', () => overlay.remove());
    view.srcdoc = printPage(items, store);
    overlay.append(bar, view);
    document.body.appendChild(overlay);
  }

  function download(items, store) {
    const rows = [['Store', 'Aisle', 'Bay', 'Stock Level', 'Brand', 'Product Name', 'Item Number',
      'Quantity', 'Unit Price', 'Total Price', 'Product Link', 'Note']];
    items.forEach(i => rows.push([store, i.aisle, i.bay, i.stock, i.brand, i.name, i.number,
      i.qty, fmt(i.unit), fmt(i.total), i.url, i.note]));
    const units = items.reduce((s, i) => s + i.qty, 0);
    const grand = items.reduce((s, i) => s + (i.total || 0), 0);
    rows.push(['', '', '', '', '', 'GRAND TOTAL', '', units, '', fmt(grand), '', '']);

    const csv = '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    a.download = `bunnings-cart-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;right:16px;bottom:90px;z-index:2147483647;display:none;gap:8px;padding:10px;background:#fff;color:#000;border:2px solid #0d5257;border-radius:8px;font:14px sans-serif';
  const input = document.createElement('input');
  input.placeholder = 'Store name';
  input.style.cssText = 'width:150px;border:1px solid #888;padding:6px';
  try { input.value = localStorage.getItem('bce-store') || ''; } catch (e) {}
  const button = document.createElement('button');
  button.textContent = 'Export CSV';
  button.style.cssText = 'background:#0d5257;color:#fff;border:0;border-radius:4px;padding:6px 12px;cursor:pointer;font-weight:bold';
  const printButton = document.createElement('button');
  printButton.textContent = 'Print list';
  printButton.style.cssText = button.style.cssText;
  box.append(input, button, printButton);

  let busy = false;
  async function run(clicked, output) {
    if (busy) return;
    const label = clicked.textContent;
    const items = readCart();
    if (!items.length) return alert('No cart items found.');
    const store = input.value.trim() || 'N/A';
    try { localStorage.setItem('bce-store', input.value.trim()); } catch (e) {}
    busy = true;
    button.disabled = printButton.disabled = true;
    try {
      for (let n = 0; n < items.length; n++) {
        clicked.textContent = `Checking ${n + 1} of ${items.length}…`;
        Object.assign(items[n], await visit(items[n].url));
        await sleep(PAUSE);
      }
      sortItems(items);
      output(items, store);
      const failed = items.filter(i => i.note).length;
      if (failed) alert(`Done, but ${failed} item page(s) did not load. They are marked in the output.`);
    } catch (e) {
      alert('Failed: ' + e.message);
    } finally {
      busy = false;
      button.disabled = printButton.disabled = false;
      clicked.textContent = label;
    }
  }
  button.addEventListener('click', () => run(button, download));
  printButton.addEventListener('click', () => run(printButton, showPreview));

  // The button appears whenever cart items are on screen (e.g. after clicking the cart icon).
  setInterval(() => {
    if (!box.isConnected) document.body.appendChild(box);
    box.style.display = busy || document.querySelector('[data-locator="cart-line-item-price"]') ? 'flex' : 'none';
  }, 700);
})();
