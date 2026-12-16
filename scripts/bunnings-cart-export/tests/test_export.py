"""Runs the userscript against saved pages in tests/fixtures (not the live site)."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent.parent
FIX = ROOT / "tests" / "fixtures"
SCRIPT = ROOT / "bunnings-cart-export.user.js"
PIXEL = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'


def open_cart(p):
    cart = (FIX / "cart.html").read_text(encoding="utf-8")
    item = (FIX / "item-in-stock.html").read_text(encoding="utf-8")

    def serve(route):
        if route.request.resource_type == "image":
            return route.fulfill(body=PIXEL, content_type="image/svg+xml")
        if route.request.url.endswith("/cart"):
            body = cart
        else:  # item pages render their panel after a short delay, like the real site
            body = ('<div id="x"></div><script>setTimeout(()=>x.innerHTML=%r,500)</script>'
                    % item.replace("\n", " "))
        route.fulfill(body='<meta charset="utf-8"><body>' + body, content_type="text/html")

    page = p.chromium.launch().new_page(accept_downloads=True)
    page.route("**/*", serve)
    page.goto("https://www.bunnings.com.au/cart")
    page.add_script_tag(path=str(SCRIPT))
    return page


def test_csv_export():
    with sync_playwright() as p:
        page = open_cart(p)
        with page.expect_download(timeout=120000) as d:
            page.click("text=Export CSV")
        csv = Path(d.value.path()).read_text(encoding="utf-8-sig")
    assert '"21","7","In stock"' in csv
    assert "Toro 13mm x 50m Drip Eze Drip Tube" in csv
    assert len(csv.splitlines()) == 13  # header + 11 products + grand total row
    assert '"GRAND TOTAL","","24","","180.19"' in csv


def test_print_list():
    with sync_playwright() as p:
        page = open_cart(p)
        page.click("text=Print list")
        page.wait_for_selector("text=Print / Save as PDF", timeout=120000)
        html = page.locator("iframe").last.get_attribute("srcdoc")
    assert "11 products · 24 units" in html
    assert "Aisle 21, Bay 7" in html
    assert "<img src=" in html
