"""Public, validated subset of the watch state shared by both delivery modes."""
from datetime import date, datetime
import hashlib
import json
import math
from pathlib import Path
from urllib.parse import urlparse

import market
import watch
import wti

PUBLIC = Path(__file__).resolve().parent / "public"
ASSETS = ("index.html", "app.js", "ui.js", "feed.js", "analysis.js", "terminal.js", "graph.js",
          "price-data.js", "price.js", "price-chart.js", "price.css",
          "style.css", "icon.png", "barrel.webp", "fonts/geist.woff2", "fonts/geist-mono.woff2",
          "fonts/LICENSE.txt")
FIGURES = ("level", "eia", "api", "apiForecast", "eiaForecast", "surprise", "apiSurprise", "gap")
TEXT = ("basis", "apiSource", "apiDate", "eiaDate")
SOURCES = {"Investing.com", "Trading Economics", "API"}
BASES = {"EIA levels", "EIA report"}


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def stamp(value):
    if not value or datetime.fromisoformat(value).tzinfo is None:
        raise ValueError("Missing timezone")
    return value


def friday(day):
    w = date.fromisoformat(day)
    if w.weekday() != 4 or day != w.isoformat():
        raise ValueError("Invalid reporting week")
    return w


def valid_number(value):
    return type(value) in (float, int) and math.isfinite(value) and abs(value) < 10000


def record(row):
    out = {}
    for k in FIGURES:
        v = row.get(k)
        if v is not None:
            if not valid_number(v) or k == "level" and v <= 0:
                raise ValueError(f"Invalid {k}")
            out[k] = v
    for target, a, b in (("gap", "eia", "api"), ("surprise", "eia", "eiaForecast"),
                         ("apiSurprise", "api", "apiForecast")):
        if market.delta(out.get(a), out.get(b)) != out.get(target):
            raise ValueError("Inconsistent inventory calculation")
    for k in TEXT:
        v = row.get(k)
        if not v:
            continue
        if k == "apiSource" and v not in SOURCES or k == "basis" and v not in BASES:
            raise ValueError("Unknown source")
        if k.endswith("Date") and date.fromisoformat(v).isoformat() != v:
            raise ValueError("Invalid release date")
        out[k] = v
    for provider in ("api", "eia"):
        at = row.get(provider+"At")
        if at and provider in out and at[:10] == out.get(provider+"Date"):
            event = datetime.fromisoformat(stamp(at))
            if event.astimezone(watch.ET).isoformat() == at:
                out[provider+"At"] = at
    return out


def report(week, row):
    delta = (date.fromisoformat(row["release"]) - friday(week)).days
    if not 0 < delta <= 21:
        raise ValueError("Invalid report date")
    item = dict(release=row["release"])
    for group, codes in (("stocks", watch.STOCKS), ("flows", watch.FLOWS)):
        item[group] = {}
        for name, data in row.get(group, {}).items():
            if name in codes and all(valid_number(data.get(k)) for k in ("level", "change")):
                item[group][name] = {"level": data["level"], "change": data["change"]}
    if row.get("layout") in ("legacy", "workbook"):
        item["layout"] = row["layout"]
    if row.get("derivedFlows"):
        item["derivedFlows"] = True
    if row.get("summary"):
        if not isinstance(row["summary"], str):
            raise ValueError("Unexpected summary")
        item["summary"] = row["summary"][:8500]
    return item


def calendar(week, row):
    day = friday(week)
    when = datetime.fromisoformat(stamp(row["at"]))
    if not 0 < (when.date()-day).days <= 21:
        raise ValueError("Unexpected release schedule")
    item = {"week": week, "at": row["at"]}
    url = row.get("url")
    if url:
        u = urlparse(url)
        if u.scheme == "https" and u.netloc in ("www.api.org", "api.org", "apidam.widen.net"):
            item["url"] = u._replace(query="", fragment="").geturl()
    return item


def snapshot(state):
    if not state or not state.get("book"):
        raise ValueError("No available history")
    book = {}
    for w, group in sorted(state["book"].items()):
        friday(w)
        book[w] = {key: record(group[key]) for key in market.KEYS if key in group}
    if not any("api" in r or "eia" in r for group in book.values() for r in group.values()):
        raise ValueError("No published observations")
    result = {
        "book": book,
        "reports": {w: report(w, r) for w, r in sorted(state.get("reports", {}).items())},
        "urls": market.URLS,
    }
    for source in ("eia", "api"):
        cal = source+"Calendar"
        result[cal] = [calendar(r["week"], r) for r in state[cal]]
        result[source+"Issues"] = [str(v)[:180] for v in state.get(source+"Issues", [])]
    result["marketFeeds"] = {key: {"ok": bool(state.get("marketFeeds", {}).get(key, {}).get("ok"))}
                             for key in market.URLS}
    if "wti" in state:
        result["wti"] = wti.snapshot(state["wti"])
    # Ignore moving timestamps for redraws and public commits.
    result["revision"] = hashlib.sha256(encode(result)).hexdigest()[:20]
    result["checked"] = stamp(state["checked"])
    if "wti" in result:
        for k in wti.RESOLUTIONS:
            checked = state["wti"].get(k+"Checked")
            result["wti"][k+"Checked"] = stamp(checked) if checked else None
    result["eia"] = {"verified": state.get("eia", {}).get("verified")}
    result["apiVerified"] = state.get("apiVerified")
    for key, info in result["marketFeeds"].items():
        info["checked"] = state.get("marketFeeds", {}).get(key, {}).get("checked")
    return result
