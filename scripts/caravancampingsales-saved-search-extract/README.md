# caravancampingsales saved-search extract

Runs every saved search on caravancampingsales.com.au, collects the result
cards page by page, and downloads one CSV per search. Columns: captured time,
search name, listing id, URL, title, price, photos, spec icons (sleeps, kms,
caravan category), seller type, state.

## Install

[Install from GitHub](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/caravancampingsales-saved-search-extract/caravancampingsales-saved-search-extract.user.js)

## Use

1. Open your saved searches: https://www.caravancampingsales.com.au/saved-searches
2. Click **Run all searches** in the bottom-right panel and leave the tab open.
   It walks each saved search page by page (with delays, capped at 20 pages per
   search) and downloads one CSV per search.
3. On a results page you can also click **This page only (test)** to export the
   current page, or **Stop** to halt a run.

Progress is kept in session storage, so the run survives page loads, but not
closing the tab.

## Known limits

- Card parsing relies on `aria-labelledby` links to `/items/details/`, icon
  `data-icontype` attributes and the `data-testid="seller-section"` block; a
  site redesign can break it.
- A run stops if the tab is closed; use **Stop** to finish cleanly.
