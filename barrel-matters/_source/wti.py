"""Validated, completed NYMEX WTI bars for the inventory event study.

Rows in storage are [start in UNIX seconds, open, high, low, close] in USD cents.
A missing observation is never forward-filled. The two resolutions are independent.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import json
import math
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
ENDPOINT = "https://query1.finance.yahoo.com/v8/finance/chart/CL=F"
HEADERS = {"User-Agent": "BarrelMatters/1.0 (public WTI analysis; +https://wanhotrading.github.io/barrel-matters/)"}
RESOLUTIONS = {"hourly": 3600, "quarter": 900}
HISTORY_DAYS = 742
# Delay the newest interval until the delayed feed has had time to finish the bar.
DELAY = 15 * 60


def fetch(step, full):
    lookback = ("2y" if step == 3600 else "60d") if full else "1mo"
    url = f"{ENDPOINT}?interval={step // 60}m&range={lookback}"
    with urlopen(Request(url, headers=HEADERS), timeout=12) as response:
        raw = response.read(3_000_001)
    if len(raw) > 3_000_000:
        raise ValueError("Price feed exceeded size limit")
    return json.loads(raw)


def valid_time(stamp, step):
    if type(stamp) is not int or stamp % step or not 946684800 < stamp < 4102444800:
        return False
    at = datetime.fromtimestamp(stamp, ET)
    # Sunday 6 pm through Friday 5 pm Eastern, with a daily maintenance break.
    return not (at.weekday() == 5 or at.weekday() == 6 and at.hour < 18
                or at.weekday() == 4 and at.hour >= 17 or at.hour == 17)


def valid_prices(values):
    if len(values) != 4 or not all(type(p) is int and 0 < p <= 100_000 for p in values):
        return False
    o, h, low, c = values
    return low <= min(o, c) and max(o, c) <= h


def parse(data, step, now):
    chart = data["chart"]
    if chart.get("error") or len(chart["result"]) != 1:
        raise ValueError("Expected one WTI series")
    result = chart["result"][0]
    meta = result["meta"]
    if not (meta["symbol"] == "CL=F" and meta["currency"] == "USD"
            and meta["instrumentType"] == "FUTURE" and meta["exchangeName"] == "NYM"
            and meta["exchangeTimezoneName"] == "America/New_York"
            and meta["dataGranularity"] in (("60m", "1h") if step == 3600 else ("15m",))):
        raise ValueError("Mismatched NYMEX WTI feed")
    timestamps = result["timestamp"]
    quotes = result["indicators"]["quote"][0]
    cols = [quotes[k] for k in ("open", "high", "low", "close")]
    if not timestamps or any(len(col) != len(timestamps) for col in cols):
        raise ValueError("Price column lengths differ")
    clock = int(now.timestamp())
    finish = min(clock - DELAY, int(meta["regularMarketTime"]) + 60)
    rows = {}
    for ts, *values in zip(timestamps, *cols):
        if not valid_time(ts, step) or ts + step > finish:
            continue
        if any(type(p) not in (int, float) or not math.isfinite(p) for p in values):
            continue
        cents = [round(p * 100) for p in values]
        if not valid_prices(cents):
            continue
        if ts in rows and rows[ts] != cents:
            raise ValueError("Conflicting WTI observations")
        rows[ts] = cents
    if not rows or max(rows) < clock - 8 * 86400:
        raise ValueError("Stale or empty WTI series")
    return rows


def merge(prior, fresh, now):
    if prior and max(fresh) < prior[-1][0]:
        raise ValueError("WTI feed is older than the saved bars")
    data = {ts: prices for ts, *prices in prior}
    data.update(fresh)
    cutoff = int((now - timedelta(days=HISTORY_DAYS)).timestamp())
    return [[ts, *data[ts]] for ts in sorted(data) if ts >= cutoff]


def refresh_series(step, prior, now):
    full = not prior or prior[-1][0] < now.timestamp() - 21 * 86400
    return merge(prior, parse(fetch(step, full), step, now), now)


def pull(now, previous):
    last = previous.get("attempted")
    if last and 0 <= now.timestamp()-last < 5*60:
        return previous
    result = dict(previous, attempted=int(now.timestamp()))
    with ThreadPoolExecutor(2) as pool:
        jobs = {key: pool.submit(refresh_series, step, previous.get(key, []), now)
                for key, step in RESOLUTIONS.items()}
        for key, job in jobs.items():
            try:
                result[key] = job.result()
                result[key+"Checked"] = now.isoformat()
                result[key+"Ok"] = True
            except Exception:
                result[key+"Ok"] = False
    return result


def snapshot(data):
    public = {"symbol": "CL=F"}
    for name, step in RESOLUTIONS.items():
        rows = data.get(name, [])
        last = 0
        for row in rows:
            if not (isinstance(row, list) and len(row) == 5 and valid_time(row[0], step)
                    and row[0] > last and valid_prices(row[1:])):
                raise ValueError("Invalid WTI series")
            last = row[0]
        public[name] = rows
        public[name+"Ok"] = bool(data.get(name+"Ok"))
    return public
