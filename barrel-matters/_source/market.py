"""Public calendars and published API estimates, joined on U.S. reporting Fridays."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import date, datetime, timedelta
import json
import math
import re
import subprocess
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
INV = "https://www.investing.com/economic-calendar/"
TE = "https://tradingeconomics.com/united-states/"
EVENTS = {
    "api": "api-weekly-crude-oil-stock-656",
    "crude": "crude-oil-inventories-75",
    "gasoline": "gasoline-inventories-485",
    "distillate": "eia-weekly-distillates-stocks-917",
    "cushing": "cushing-crude-oil-inventories-1657",
}
PRODUCTS = {
    "gasoline": ("api-gasoline-stocks", "API Gasoline Stocks"),
    "distillate": ("api-distillate-stocks", "API Distillate Stocks"),
    "cushing": ("api-cushing-number", "API Cushing Number"),
}
URLS = {**{k: INV + slug for k, slug in EVENTS.items()},
        **{"te_" + k: TE + slug for k, (slug, _) in PRODUCTS.items()}}
KEYS = ("crude", *PRODUCTS)


def public_page(url):
    # Only fetch the public indicator pages. No account, browser state or private endpoints.
    return subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location",
                           "--proto", "=https", "--max-time", "14", "--max-filesize", "5000000", url],
                          check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=16).stdout.decode()


def millions(row, field):
    v = row.get(field)
    if type(v) not in (int, float) or not math.isfinite(v):
        return None
    if row.get("unit") not in ("M", "K"):
        return None
    n = v if row["unit"] == "M" else v / 1000
    if abs(n) > 100:
        return None
    return round(n, 3)


def occurrences(body, slug, now):
    m = re.search(r'<script[^>]*id="__NEXT_DATA__"[^>]*>(.*?)</script>', body, re.S)
    if not m:
        raise ValueError("Calendar format unavailable")
    rows = json.loads(m[1])["props"]["pageProps"]["state"]["economicCalendarEventStore"]["occurrences"]
    out = []
    for row in rows:
        if str(row.get("event_id")) != slug.rsplit("-", 1)[1]:
            continue
        at = datetime.fromisoformat(row["occurrence_time"].replace("Z", "+00:00"))
        if at.tzinfo is None:
            continue
        at = at.astimezone(ET)
        actual = millions(row, "actual") if at <= now and not row.get("preliminary") else None
        forecast = millions(row, "forecast")
        if actual is not None or forecast is not None:
            item = {"date": at.date().isoformat(), "actual": actual, "forecast": forecast}
            if actual is not None:
                item["at"] = at.isoformat()
            out.append(item)
    if not any(r["actual"] is not None for r in out):
        raise ValueError("No published observations")
    return out


def api_product(body, key, now):
    # Only assign a prior value when the source explicitly identifies the previous week.
    label = PRODUCTS[key][1]
    m = re.search(r'"temporalCoverage"\s*:\s*"\d{4}-\d\d-\d\d/(\d{4}-\d\d-\d\d)"', body)
    n = re.search(re.escape(label) + r' in the United States [^"<]{1,65}?(-?[\d.]+) BBL/1Million in ([A-Za-z]+) (\d{1,2})\b', body)
    if not m or not n:
        raise ValueError("Missing dated API figure")
    end = date.fromisoformat(m[1])
    value = float(n[1])
    if (end.weekday() != 4 or end >= now.date() or abs(value) > 100 or
            end.strftime("%B") != n[2] or end.day != int(n[3])):
        raise ValueError("Unmatched period")
    item = {"week": m[1], "actual": value}
    previous = re.match(r" from (-?[0-9.]+) BBL/1Million in the previous week", body[n.end():])
    if previous and abs(float(previous[1])) <= 100:
        item["previous"] = float(previous[1])
    return item


def fetch_one(key, now):
    page = public_page(URLS[key])
    return api_product(page, key[3:], now) if key.startswith("te_") else occurrences(page, EVENTS[key], now)


def pull(now, old):
    feeds = old.get("marketFeeds", {}).copy()
    with ThreadPoolExecutor(4) as pool:
        tasks = {k: pool.submit(fetch_one, k, now) for k in URLS}
        for key, task in tasks.items():
            try:
                rows = task.result()
                previous = feeds.get(key, {}).get("rows")
                if previous:
                    def latest(data):
                        if isinstance(data, dict):
                            return data["week"]
                        return max(row["date"] for row in data if row["actual"] is not None)
                    if latest(rows) < latest(previous):
                        raise ValueError("Provider returned an older release")
                feeds[key] = {"rows": rows, "checked": now.isoformat(), "ok": True}
            except Exception:
                feeds[key] = {**feeds.get(key, {}), "ok": False}
    return feeds


def week_for(day, schedule):
    if day in schedule:
        return schedule[day]
    # Older calendar releases are Monday–Thursday for the preceding Friday.
    d = date.fromisoformat(day)
    if d.weekday() > 3:
        return None
    prior = (d - timedelta(days=d.weekday() + 3)).isoformat()
    if prior not in schedule.values():
        return prior
    return None


def historical_week(day, schedule, history, actual):
    """Validate inferred historical EIA periods against the official series."""
    week = week_for(day, schedule)
    if not week or day in schedule or actual is None:
        return week
    # A delayed holiday publication can land in the next release week.
    # Check both Friday pairs, allowing 0.005 million barrels
    # for two-decimal rounding in the public calendar.
    def prior(d):
        return (date.fromisoformat(d) - timedelta(days=7)).isoformat()
    def matches(d):
        change = delta(history.get(d), history.get(prior(d)))
        return change is not None and abs(change - actual) < .006
    if matches(week):
        return week
    if date.fromisoformat(day).weekday() < 2 and matches(prior(week)):
        return prior(week)
    return None


def delta(a, b):
    return round(a - b, 3) if a is not None and b is not None else None


def assemble(state, old, feeds):
    calendars = {k: {r["at"][:10]: r["week"] for r in state[k+"Calendar"]} for k in ("api", "eia")}
    # EIA archive 2025/2025_12_29 identifies the covered week as Dec 19.
    calendars["eia"].setdefault("2025-12-29", "2025-12-19")
    api_days = {v: k for k, v in calendars["api"].items()}
    reports = old.get("reports", {}).copy()
    eia = state.get("eia", {})
    if eia:
        reports[eia["week"]] = {k: eia[k] for k in ("release", "stocks", "flows", "summary", "analysis") if k in eia}
    hist = eia.get("history", {})
    book = deepcopy(old.get("book", {}))
    def cell(week, key):
        return book.setdefault(week, {}).setdefault(key, {})

    for key in EVENTS:
        provider = "api" if key == "api" else "eia"
        for item in feeds.get(key, {}).get("rows", []):
            if provider == "api":
                week = week_for(item["date"], calendars[provider])
            else:
                week = historical_week(item["date"], calendars[provider], hist.get(key, {}), item["actual"])
            if not week:
                continue
            c = cell(week, "crude" if key == "api" else key)
            if provider == "eia" and c.get("eiaDate") != item["date"]:
                c.pop("eiaForecast", None)
            c[provider+"Date"] = item["date"]
            if key in ("api", "crude") and item.get("at"):
                c[provider+"At"] = item["at"]
            if item["forecast"] is not None:
                c[provider+"Forecast"] = item["forecast"]
            if provider == "api" and item["actual"] is not None and c.get("apiSource") != "API":
                c.update(api=item["actual"], apiSource="Investing.com")

    for key in PRODUCTS:
        item = feeds.get("te_"+key, {}).get("rows")
        if item:
            week = item["week"]
            c = cell(week, key)
            if c.get("apiSource") != "API":
                c.update(api=item["actual"], apiSource="Trading Economics", apiDate=api_days.get(week))
            if "previous" in item:
                prior = (date.fromisoformat(week) - timedelta(days=7)).isoformat()
                previous = cell(prior, key)
                if previous.get("apiSource") != "API":
                    previous.update(api=item["previous"], apiSource="Trading Economics", apiDate=api_days.get(prior))
    official = state.get("api", {})
    if official:
        for k, v in official["stocks"].items():
            cell(official["week"], k).update(api=v["change"], apiSource="API", apiDate=api_days.get(official["week"]))

    for k in KEYS:
        history = hist.get(k, {})
        for week, level in history.items():
            if week > eia["week"]:
                continue
            before = (date.fromisoformat(week) - timedelta(days=7)).isoformat()
            c = cell(week, k)
            change = delta(level, history.get(before))
            if change is not None or c.get("eia") is None:
                c.update(level=level, eia=change, basis="EIA levels")
    for week, report in reports.items():
        for k in KEYS:
            if k in report["stocks"]:
                v = report["stocks"][k]
                cell(week, k).update(level=v["level"], eia=v["change"],
                                     basis=report.get("basis", "EIA report"), eiaDate=report["release"])
            elif cell(week, k).get("eia") is not None:
                cell(week, k)["eiaDate"] = report["release"]
    schedules = {p: {row["week"]: row["at"] for row in state[p+"Calendar"]}
                 for p in ("eia", "api")}
    for week, group in book.items():
        crude = group.get("crude", {})
        for provider, calendar in schedules.items():
            day = crude.get(provider+"Date")
            key = provider+"At"
            if not day or crude.get(key, "")[:10] != day:
                crude.pop(key, None)
            when = calendar.get(week)
            # EIA's official times account for holiday delays. API's published
            # schedule is approximate, so prefer a dated calendar observation.
            if when and day == when[:10] and (provider == "eia" or key not in crude):
                crude[key] = when
            elif provider == "eia" and key in crude:
                # A few historical calendar entries put a Wednesday release
                # before EIA's standard time. Do not count pre-release trading
                # without a matching official exception.
                at = datetime.fromisoformat(crude[key])
                if at.weekday() == 2 and (at.hour, at.minute) < (10, 30):
                    crude.pop(key)
        # Conflicting timestamps are unsuitable for a price comparison.
        # Preserve the reported inventory figures for the weekly terminal.
        if crude.get("apiAt") and crude.get("eiaAt") and crude["apiAt"] >= crude["eiaAt"]:
            crude.pop("apiAt")
        for c in group.values():
            c["surprise"] = delta(c.get("eia"), c.get("eiaForecast"))
            c["apiSurprise"] = delta(c.get("api"), c.get("apiForecast"))
            c["gap"] = delta(c.get("eia"), c.get("api"))
    state.update(marketFeeds=feeds, reports=reports, book=book, urls=URLS)
