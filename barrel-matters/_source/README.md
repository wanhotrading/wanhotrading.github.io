# Barrel Matters

[Open the inventory terminal](https://wanhotrading.github.io/barrel-matters/)

Compare weekly changes in U.S. commercial crude, gasoline, distillates and Cushing crude. Explore past releases, chart forecast surprises and export filtered history. All times are Eastern. Inventory changes are in millions of barrels. Rates are in millions of barrels per day.

## Using the terminal

- Choose a product and a week ending Friday. Click a chart point to open that week. On a touch screen, tap once to inspect and again to select.
- Compare the API and EIA series over 13 weeks, 26 weeks, one year or two years. Select the legend to toggle the EIA forecast. Emerald identifies EIA and ruby identifies API. For spreads and surprises, colors distinguish positive and negative values.
- Switch to **Stock levels** to compare EIA ending inventories against a five-year seasonal mean. **Release details** gives the specific source, flows and archived EIA summary when available.
- **History** filters by product, reporting year, matched weeks and forecast direction. CSV export includes every matching observation. Blank values remain blank.
- Press **?** for keyboard controls. The terminal respects reduced motion preferences.

## Reading the figures

A build is a positive change. A draw is negative. Commercial crude excludes the Strategic Petroleum Reserve. Cushing is a subset of commercial crude. Total commercial petroleum inventories include other products, so adding the four displayed rows would double-count Cushing and omit other stocks.

**Surprise** subtracts the corresponding forecast from the actual weekly change. A positive surprise can mean a larger build or a smaller draw than expected. **EIA − API** subtracts the API change from the EIA change for the same Friday. Agreement counts matching signs only when both observations exist. These metrics describe inventory balances and cannot predict prices.

The four-week trend sums four consecutive changes. The five-year mean compares stocks 52, 104, 156, 208 and 260 weeks earlier. The crude flow comparison accounts for changes in production, net imports and refinery inputs. It is a partial balance. Product supplied is an indicator of demand.

## Data and publication

- [EIA Weekly Petroleum Status Report](https://www.eia.gov/petroleum/supply/weekly/) supplies [Table 1](https://ir.eia.gov/wpsr/psw01.2.csv), [Table 2](https://ir.eia.gov/wpsr/psw02.2.csv), the [summary](https://ir.eia.gov/wpsr/summary.txt), [calendar](https://www.eia.gov/petroleum/supply/weekly/includes/wpsr-calendar.json) and [archive](https://www.eia.gov/petroleum/supply/weekly/archive/). The collector checks dates, units, suppression flags and series identifiers. Published changes take priority when available at full precision. The terminal identifies older calculations based on consecutive official levels, which can differ slightly from a published change.
- [API Weekly Statistical Bulletin](https://www.api.org/energy-insights/statistics/wsb) provides the official schedule. The full report normally requires a subscription. API release times are approximate. The collector skips sample reports.
- [Investing.com](https://www.investing.com/economic-calendar/api-weekly-crude-oil-stock-656) supplies publicly reported API crude changes and market forecasts. Historical market dates are matched against available schedules. Inferred historical EIA dates are checked against official levels, including the [delayed December 2025 release](https://www.eia.gov/petroleum/supply/weekly/archive/2025/2025_12_29/wpsr_2025_12_29.php).
- Trading Economics supplies dated API estimates for [gasoline](https://tradingeconomics.com/united-states/api-gasoline-stocks), [distillates](https://tradingeconomics.com/united-states/api-distillate-stocks) and [Cushing](https://tradingeconomics.com/united-states/api-cushing-number). Public product history starts with the available snapshots and grows as new releases arrive.

GitHub Pages serves a static snapshot updated by a separate collector during release windows. Refresh checks the most recently published copy. Providers and the Pages cache may lag. The Sources view gives last successful checks. A service worker caches the interface for offline use after the first successful load, and the browser stores the last validated figures locally when storage is available.

## Run locally

Run these commands from the source directory containing `watch.py`. Use Linux, Python 3.10+, system time zones, curl and Poppler's `pdftotext`. The regular collector requires no Python packages or API keys.

```sh
python3 -m unittest -v
python3 watch.py
python3 server.py
```

Open <http://localhost:3000>. The local server binds to all interfaces. Use a trusted network or an authenticated proxy. The server checks approximately every 30 minutes, wakes at scheduled releases and checks each minute during the first half hour after a release. A local refresh requests another source check. The data directory is private to the collector and should persist across upgrades. It contains the last saved state, an atomic backup and the refresh lock.

### Optional archive and checks

```sh
python3 backfill.py
python3 check_browser.py http://127.0.0.1:3000/
python3 pages.py build dist
```

The archive import covers up to 104 dated weeks. Installing `xlrd` adds historical flows for legacy spreadsheets. The browser checks require Playwright and Chromium. The static export uses relative paths and includes only the interface and public observation fields. It excludes raw feeds, locks, caches and notification records.

The explicit `pages.py sync OWNER/REPOSITORY --branch main --folder PROJECT` command uses an authenticated GitHub CLI to update only a previously deployed data file. It checks the published version, avoids timestamp-only commits and refuses to replace the public copy with older or incomplete history. The web server never issues GitHub writes.

Geist and Geist Mono are bundled under the [SIL Open Font License](./public/fonts/LICENSE.txt).
