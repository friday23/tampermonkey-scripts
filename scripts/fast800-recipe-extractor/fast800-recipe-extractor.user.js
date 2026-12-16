// ==UserScript==
// @name         Fast800 Recipe Extractor
// @namespace    fast800-recipe-extractor
// @version      1.0.0
// @updateURL    https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/fast800-recipe-extractor/fast800-recipe-extractor.user.js
// @downloadURL  https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/fast800-recipe-extractor/fast800-recipe-extractor.user.js
// @description  Extracts Fast800 recipe names and image URLs and downloads them as CSV/JSON/TXT.
// @match        *://app.thefast800.com/*
// @match        *://*.thefast800.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function() {
    'use strict';

    console.log("🍽️ Fast800 Extractor v3.0 initialized.");

    const FIGURE_SELECTOR = 'figure.meal__figure';
    const TITLE_SELECTOR = '.meal_title__text';

    // --- 1. DEEP SCANNER (Handles Angular/Ionic Shadow DOMs) ---
    function deepQueryAll(selector, root = document, out = []) {
        root.querySelectorAll(selector).forEach(el => out.push(el));
        root.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) deepQueryAll(selector, el.shadowRoot, out);
        });
        return out;
    }

    // --- 2. EXTRACTION LOGIC ---
    function scanMeals() {
        const figures = deepQueryAll(FIGURE_SELECTOR);
        const titles = deepQueryAll(TITLE_SELECTOR);
        const meals = [];
        const claimed = new WeakSet();

        console.log(`[Scanner] Found ${figures.length} figures and ${titles.length} titles.`);

        figures.forEach((fig, i) => {
            let titleEl = null, node = fig;
            // Walk up the DOM to pair the image with the correct text card
            for (let d = 0; d < 8 && node.parentElement; d++) {
                node = node.parentElement;
                const ts = node.querySelectorAll(TITLE_SELECTOR);
                if (ts.length === 1) { titleEl = ts[0]; break; }
                if (ts.length > 1) break;
            }
            if (!titleEl || claimed.has(titleEl)) titleEl = titles[i] || null;
            if (titleEl) claimed.add(titleEl);

            const name = titleEl ? titleEl.textContent.replace(/\s+/g, ' ').trim() : 'Untitled Recipe';

            // Extract URL safely (handles HTML entities like &quot;)
            let imageUrl = '';
            try {
                const bg = fig.style.backgroundImage || getComputedStyle(fig).backgroundImage;
                const m = bg.match(/url\(["']?(.+?)["']?\)/i);
                if (m && m[1] !== 'none') imageUrl = m[1];
            } catch(e) {}

            meals.push({ name, imageUrl });
        });

        return meals;
    }

    // --- 3. DOWNLOAD LOGIC ---
    function triggerDownload(format, meals) {
        let content, filename, type;
        const dateStr = new Date().toISOString().slice(0,10);

        if (format === 'json') {
            content = JSON.stringify(meals, null, 2);
            filename = `fast800_recipes_${dateStr}.json`;
            type = 'application/json';
        } else if (format === 'txt') {
            content = meals.map(m => m.name + '\n' + m.imageUrl + '\n').join('\n');
            filename = `fast800_recipes_${dateStr}.txt`;
            type = 'text/plain';
        } else {
            // CSV with BOM for Excel compatibility
            const esc = v => '"' + String(v || '').replace(/"/g, '""') + '"';
            content = '\uFEFF' + ['Recipe Name,Image URL', ...meals.map(m => esc(m.name) + ',' + esc(m.imageUrl))].join('\r\n');
            filename = `fast800_recipes_${dateStr}.csv`;
            type = 'text/csv;charset=utf-8;';
        }

        const blob = new Blob([content], { type: type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        shadow.appendChild(a); // Append to shadow root to ensure click works
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        console.log(`✅ Downloaded ${filename}`);
    }

    // --- 4. BULLETPROOF UI (Shadow DOM) ---
    const host = document.createElement('div');
    host.id = 'fast800-extractor-host';
    const shadow = host.attachShadow({mode: 'open'});

    const style = document.createElement('style');
    style.textContent = `
        :host {
            all: initial; /* Resets site CSS interference */
            position: fixed;
            top: 15px;
            right: 15px;
            z-index: 2147483647;
            font-family: system-ui, -apple-system, sans-serif;
        }
        #scan-btn {
            background: #ff6820; /* Fast800 Orange */
            color: white;
            border: none;
            padding: 12px 20px;
            border-radius: 8px;
            font-size: 16px;
            font-weight: bold;
            cursor: pointer;
            box-shadow: 0 4px 15px rgba(0,0,0,0.3);
            transition: transform 0.1s;
        }
        #scan-btn:hover { transform: scale(1.05); }
        #scan-btn:active { transform: scale(0.95); }

        #modal {
            display: none;
            position: fixed;
            top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.6);
            align-items: center;
            justify-content: center;
            z-index: 2147483647;
        }
        #modal.active { display: flex; }
        .modal-content {
            background: white;
            padding: 30px;
            border-radius: 12px;
            text-align: center;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            color: #333;
            min-width: 300px;
        }
        .modal-content h2 { margin-top: 0; color: #24534a; }
        .modal-content p { margin-bottom: 20px; font-size: 18px; font-weight: 500; }
        .btn-group { display: flex; flex-direction: column; gap: 10px; }
        .dl-btn {
            padding: 12px;
            border: 1px solid #ddd;
            border-radius: 6px;
            background: #f8f9fa;
            cursor: pointer;
            font-size: 16px;
            transition: background 0.2s;
        }
        .dl-btn:hover { background: #e9ecef; }
        .close-btn {
            margin-top: 15px;
            background: none;
            border: none;
            color: #888;
            cursor: pointer;
            text-decoration: underline;
        }
    `;
    shadow.appendChild(style);

    const ui = document.createElement('div');
    ui.innerHTML = `
        <button id="scan-btn">🍽️ Scan Fast800 Meals</button>
        <div id="modal">
            <div class="modal-content">
                <h2>Export Recipes</h2>
                <p id="result-count">Found 0 meals.</p>
                <div class="btn-group">
                    <button class="dl-btn" data-fmt="csv">📊 Download CSV (Excel)</button>
                    <button class="dl-btn" data-fmt="json">📄 Download JSON</button>
                    <button class="dl-btn" data-fmt="txt">📝 Download TXT</button>
                </div>
                <button class="close-btn" id="close-modal">Cancel</button>
            </div>
        </div>
    `;
    shadow.appendChild(ui);

    // Attach to <html> to bypass body { display: none } rules
    document.documentElement.appendChild(host);

    // --- 5. EVENT LISTENERS ---
    const scanBtn = shadow.getElementById('scan-btn');
    const modal = shadow.getElementById('modal');
    const resultCount = shadow.getElementById('result-count');
    const closeBtn = shadow.getElementById('close-modal');

    let currentMeals = [];

    scanBtn.addEventListener('click', () => {
        currentMeals = scanMeals();
        resultCount.textContent = `Found ${currentMeals.length} meals.`;

        if (currentMeals.length === 0) {
            resultCount.textContent = `Found 0 meals. (Wait for page to fully load or scroll down to load more, then try again).`;
            resultCount.style.color = 'red';
        } else {
            resultCount.style.color = '#24534a';
        }

        modal.classList.add('active');
    });

    closeBtn.addEventListener('click', () => {
        modal.classList.remove('active');
    });

    modal.addEventListener('click', (e) => {
        if (e.target.classList.contains('dl-btn')) {
            const fmt = e.target.getAttribute('data-fmt');
            triggerDownload(fmt, currentMeals);
            modal.classList.remove('active');
        }
        // Close if clicking outside the modal content
        if (e.target === modal) {
            modal.classList.remove('active');
        }
    });

})();
