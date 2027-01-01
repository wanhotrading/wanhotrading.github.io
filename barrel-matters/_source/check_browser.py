"""Optional browser smoke tests. Requires Playwright and a local Chromium."""
import argparse
from datetime import date
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright


def check(base, browser, width, capture=None):
    page = browser.new_page(viewport={"width": width, "height": 925}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)

    def click(selector):
        page.locator(selector).first.click()

    def layout(label):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, label)
        if capture:
            page.screenshot(path=str(capture / f"{label}{width}.png"))

    try:
        page.goto(base)
        page.wait_for_selector(".metrics")
        page.evaluate("document.fonts.ready")
        assert "Barrel Matters" in page.title()
        assert page.locator(".drum img").evaluate("el=>el.complete&&el.naturalWidth>0")
        assert page.locator(".metrics .metric").count() == 4
        latest = page.locator("#week").input_value()
        assert date.fromisoformat(latest).weekday() == 4
        layout("desktop")
        click("a.price-strip")
        page.wait_for_selector('nav a[href="#price"][aria-current]')
        assert page.locator("#week").input_value() == latest
        assert page.locator('[data-interval="60"]').get_attribute("aria-pressed") == "true"
        assert page.locator("#pick-minutes").input_value() == "60"
        if page.locator("#candles").count():
            page.wait_for_selector("#candles .bars rect:first-of-type")
            initial = page.locator("#candles .bars rect").count()
            figures = page.locator(".move-prices").all_text_contents()
            layout("prices")
            for minutes in (15, 30, 120, 240, 360, 60):
                choice = f'[data-interval="{minutes}"]'
                if not page.locator(choice).count():
                    continue
                click(choice)
                page.wait_for_selector("#candles .bars rect:first-of-type")
                assert page.locator(choice).get_attribute("aria-pressed") == "true"
                n = page.locator("#candles .bars rect").count()
                assert n > 0 and (minutes < 60 or n <= initial)
                assert page.locator(".move-prices").all_text_contents() == figures
            page.locator("#candles").press("Home")
            assert page.locator("#candles .price-cursor circle").count()
            page.locator("#candles").press("ArrowRight")
            assert page.locator("#week").input_value() == latest
            click('[data-action="expand"]')
            assert page.locator(".wide-price").count()
            page.keyboard.press("Escape")
            assert not page.locator(".wide-price").count()
            for src in ("api", "eia"):
                card = page.locator("#reaction-" + src)
                if not card.is_disabled():
                    card.click()
                    assert card.get_attribute("aria-pressed") == "true"
                    assert page.locator(f'[data-compare="{src}"]').get_attribute("aria-pressed") == "true"
                    layout(src + "-focus")
                    click('.zoom [data-zoom="week"]')
            if page.locator('[data-zoom="overlay"]').count():
                click('[data-zoom="overlay"]')
                page.wait_for_selector("#overlay polyline")
                assert page.locator("#overlay polyline").count() == 2
                page.locator("#overlay").press("Home")
                assert page.locator("#overlay-readout").inner_text().count("0.00%") == 2
                page.locator("#overlay").press("End")
                assert "+60m" in page.locator("#overlay-readout").inner_text()
                layout("overlay")
                click('.zoom [data-zoom="week"]')
        page.select_option("#pick-minutes", "360")
        assert page.locator("#pick-minutes").input_value() == "360"
        page.select_option("#pick-minutes", "60")
        click('[data-compare="api"]')
        assert not page.locator('#pick-outcome option[value="gap"]').count()
        click('[data-compare="eia"]')
        page.select_option("#pick-outcome", "gap")
        page.select_option("#pick-minimum", "3")
        layout("spread")
        page.select_option("#pick-minimum", "0")
        page.select_option("#pick-outcome", "actual")
        page.select_option("#pick-basis", "hour")
        if page.locator("#study-chart").count():
            page.wait_for_selector("#study-chart circle")
            page.locator("#study-chart").press("Home")
            assert page.locator("#study-readout [data-week]").count()
            click('[data-study="paths"]')
            page.wait_for_selector("#study-chart polyline")
            page.locator("#study-chart").press("Home")
            assert "+0m" in page.locator("#study-readout").inner_text()
            layout("paths")
            click('[data-study="table"]')
            layout("reactions")
            with page.expect_download() as dl:
                click('[data-action="reactions"]')
            text = dl.value.path().read_text()
            assert text.count("\n") == page.locator(".price-table tbody tr").count()
            assert "return_pct" in text
            click(".price-table tr[data-week]")
            assert "#price" in page.url
            page.reload()
            page.wait_for_selector(".price-table")
            assert page.locator("#pick-basis").input_value() == "hour"
            click('[data-study="scatter"]')
            if page.locator('.price-page .week [data-action="latest"]').count():
                click('.price-page .week [data-action="latest"]')
        click('.intro [data-action="prices"]')
        assert "trading minutes" in page.locator("dialog").inner_text()
        click("#close")
        click('nav a[href="#terminal"]')
        page.wait_for_selector(".metrics")
        for key in ("gasoline", "distillate", "cushing", "crude"):
            click(f'.instruments [data-key="{key}"]')
            assert page.locator('.instruments [aria-pressed="true"]').get_attribute("data-key") == key
            layout(key)
        for mode in ("gap", "level", "surprise", "change"):
            click(f'[data-mode="{mode}"]')
            click('[data-period="52"]')
            assert page.locator(".graph svg").count() == 1
            page.locator(".graph").press("ArrowLeft")
            assert page.locator(".tip").is_visible()
            layout(mode)
        page.locator(".graph").press("Enter")
        assert page.locator("#week").input_value() < latest
        click('[data-action="latest"]')
        assert page.locator("#week").input_value() == latest
        click('[data-kind="bar"]')
        assert page.locator(".graph rect").count() > 1
        click('[data-series="eiaForecast"]')
        assert page.locator('[data-series="eiaForecast"]').get_attribute("aria-pressed") == "true"
        click('[data-kind="line"]')
        click('[data-action="expand"]')
        assert page.locator(".plot.expanded").is_visible()
        layout("expanded")
        page.keyboard.press("Escape")
        assert not page.locator(".plot.expanded").count()
        click('[data-action="report"]')
        assert "API" in page.locator("dialog").inner_text()
        layout("report")
        page.keyboard.press("Escape")
        click('[data-action="method"]')
        assert "Forecast surprise" in page.locator("dialog").inner_text()
        click("#close")
        page.keyboard.press("?")
        assert "Keyboard shortcuts" in page.locator("dialog").inner_text()
        click("#close")
        if page.locator('.breakdown .more').count():
            click('.breakdown [data-action="columns-next"]')
            page.wait_for_selector(".breakdown .scrolled")
        for name in ("calendar", "sources", "history"):
            click(f'nav a[href="#{name}"]')
            page.wait_for_selector(f'nav a[href="#{name}"][aria-current]')
            if name == "calendar":
                click('[data-side="API"]')
                assert not page.locator("table tbody").get_by_text("EIA").count()
                click('[data-side="All"]')
            elif name == "history":
                click('[data-filter="Matched"]')
                assert page.locator("tbody tr").count()
                if not page.locator('[data-action="next"]').is_disabled():
                    click('[data-action="next"]')
                    assert "Page 2" in page.locator(".pages").inner_text()
                click('[data-filter="Above"]')
                with page.expect_download() as dl:
                    click('[data-action="csv"]')
                assert dl.value.suggested_filename.startswith("barrel-matters-")
                assert dl.value.path().read_text().count("\n") > 1
                click('[data-filter="All"]')
                page.select_option("#year", index=1)
                assert page.locator("tbody tr").count()
                page.select_option("#year", index=0)
            else:
                assert page.locator("a[href*='investing.com']").count()
                assert page.locator("a[href*='finance.yahoo.com']").count()
            layout(name)
        click("tr[data-week]")
        page.wait_for_selector(".graph")
        click('[aria-label="Previous week"]')
        selected = page.locator("#week").input_value()
        page.reload()
        page.wait_for_selector(".graph")
        assert page.locator("#week").input_value() == selected
        assert not errors, errors
        print(f"Browser checks passed for {width}px", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:3000/")
    parser.add_argument("--widths", type=int, nargs="+", default=[1440, 1024, 768, 390, 320])
    parser.add_argument("--capture", type=Path)
    args = parser.parse_args()
    if args.capture:
        args.capture.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w in args.widths:
            check(args.url, browser, w, args.capture)
        browser.close()
