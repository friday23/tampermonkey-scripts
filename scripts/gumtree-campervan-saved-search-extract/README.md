# Gumtree campervan saved-search extract

Runs every saved search on Gumtree Australia, collects the result tiles page by
page, and downloads one CSV per search. Columns: captured time, search name,
listing id, URL, title, price, photos, caravan category, sleeps, kms, seller
type, state.

## Install

[Install from GitHub](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/gumtree-campervan-saved-search-extract/gumtree-campervan-saved-search-extract.user.js)

## Use

1. Open your saved searches: https://www.gumtree.com.au/m-saved-searches.html
2. Click **Run all searches** in the bottom-right panel and leave the tab open.
   It walks each saved search page by page (with delays, capped at 20 pages per
   search) and downloads one CSV per search.
3. On a results page you can also click **This page only (test)** to export the
   current page, or **Stop** to halt a run.

Progress is kept in session storage, so the run survives page loads, but not
closing the tab.

## Known limits

- Tile parsing relies on `data-testid` attributes (`search-result-card-*`), so a
  Gumtree redesign can break it.
- A run stops if the tab is closed; use **Stop** to finish cleanly.
- Seller type is not shown on Gumtree tiles, so that column is always empty.
