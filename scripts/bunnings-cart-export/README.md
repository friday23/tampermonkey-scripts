# Bunnings cart export

Adds two buttons, **Export CSV** and **Print list**, whenever cart items are on screen.

- Reads each cart line: product, quantity, unit price, line total, picture.
- Visits each item page in a hidden frame for aisle, bay and the stock text.
- CSV: sorted by aisle then bay, with a grand total row.
- Print list: A4 portrait preview grouped by aisle, with tick boxes and pictures.

## Install

[Install from GitHub](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/bunnings-cart-export/bunnings-cart-export.user.js)

## Use

1. Open the cart on bunnings.com.au.
2. Type your store name once (it is remembered; the site's store name is not auto-detected).
3. Click **Export CSV** or **Print list** and leave the tab open while it checks each item.

## Known limits

- Store name is typed, not detected.
- Item pages are loaded in a hidden frame. If the site blocks framing, every row shows N/A.
- Selectors rely on `data-locator` attributes and the "In-store" panel; a site redesign may break them.

## Tests

```
pip install pytest playwright
playwright install chromium
pytest scripts/bunnings-cart-export/tests
```

Tests run against saved pages in `tests/fixtures/`, not the live site.
