"""Official releases and published market calendars. No API keys required."""
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import date, datetime, timedelta
import fcntl
import market
import wti
import hashlib
import html
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import urljoin, urlparse
from urllib.request import urlopen
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
DATA = Path(__file__).resolve().parent / "data"
STATE = DATA / "watch.json"
EIA = "https://www.eia.gov/petroleum/supply/weekly/"
LIVE = "https://ir.eia.gov/wpsr/"
API = "https://www.api.org/energy-insights/statistics/wsb"
STOCKS = dict(crude="WCESTUS1", gasoline="WGTSTUS1", distillate="WDISTUS1",
              cushing="W_EPC0_SAX_YCUOK_MBBL", total="WTESTUS1", spr="WCSSTUS1")
FLOWS = dict(production="WCRFPUS2", imports="WCRIMUS2", exports="WCREXUS2",
             runs="WCRRIUS2", supplied="WRPUPUS2", net="WCRNTUS2")


def fetch(url):
    with urlopen(url, timeout=12) as r:
        raw = r.read(12_000_001)
    if len(raw) > 12_000_000:
        raise ValueError("File too large")
    return raw


def _stored(path):
    try:
        value = json.loads(path.read_bytes())
        if not isinstance(value, dict) or not isinstance(value.get("book"), dict):
            return None
        if datetime.fromisoformat(value["checked"]).tzinfo is None:
            return None
        if not all(isinstance(value.get(k), list) for k in ("eiaCalendar", "apiCalendar")):
            return None
        return value
    except (ValueError, KeyError, TypeError, OSError):
        return None


def read():
    current = _stored(STATE)
    if current:
        return current
    backup = _stored(STATE.with_suffix(".previous.json"))
    if backup:
        backup.setdefault("eiaIssues", []).append("Recovered a previous snapshot. Rechecking sources.")
        return backup
    return {}


def atomic_write(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(data)
            tmp.flush()
            os.fsync(tmp.fileno())
        except Exception:
            Path(tmp.name).unlink(missing_ok=True)
            raise
    try:
        Path(tmp.name).replace(path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def save(state):
    data = json.dumps(state, allow_nan=False, separators=(",", ":")).encode()
    if _stored(STATE):
        atomic_write(STATE.with_suffix(".previous.json"), STATE.read_bytes())
    atomic_write(STATE, data)


def when(day, hour):
    return datetime.fromisoformat(day + "T" + hour).replace(tzinfo=ET)


def eia_calendar():
    rows = json.loads(fetch(EIA + "includes/wpsr-calendar.json"))
    result = []
    for row in rows:
        w = date.fromisoformat(row["data_for_date"])
        release = when(row["release_date"], row["release_time"])
        if w.weekday() != 4 or not 0 < (release.date() - w).days <= 21:
            raise ValueError("Invalid EIA calendar week")
        result.append(dict(week=w.isoformat(), at=release.isoformat(),
                           holiday=row.get("holiday_name"), blackout=int(row.get("blackout_minutes", 15) or 0)))
    if not result:
        raise ValueError("EIA returned an empty calendar")
    return sorted(result, key=lambda r: r["at"])


def archive(day):
    return EIA + "archive/" + day[:4] + "/" + day.replace("-", "_") + "/download/"


def parse_eia(raw, now):
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    release, week = rows[0]["Release_Date"], rows[0]["Date"]
    end = date.fromisoformat(week)
    if not (end.weekday() == 4 and end < date.fromisoformat(release) <= now.date()
            and (date.fromisoformat(release) - end).days <= 21):
        raise ValueError("Invalid coverage dates")
    values = {}
    for r in rows:
        if r["Frequency"] not in ("Weekly", "Change from Prior Week"):
            continue
        if r["Sourcekey"] not in (*STOCKS.values(), *FLOWS.values()):
            continue
        if (r["Date"], r["Release_Date"]) != (week, release):
            raise ValueError("Mismatched weeks")
        unit = "thousand barrels" + (" per day" if r["Sourcekey"] in FLOWS.values() else "")
        if r["Units"].lower() != unit or r["Suppression_Flag"].strip():
            continue
        v = float(r["Value"])
        if not abs(v) < 10_000_000:
            raise ValueError("Invalid figure")
        series = values.setdefault(r["Sourcekey"], {})
        field = "level" if r["Frequency"] == "Weekly" else "change"
        if field in series and series[field] != v / 1000:
            raise ValueError("Conflicting EIA rows")
        series[field] = v / 1000
    def complete(keys):
        return {k: values[s] for k, s in keys.items() if len(values.get(s, {})) == 2}
    stocks = complete(STOCKS)
    if not all(stocks.get(k, {}).get("level", 0) > 0 for k in ("crude", "gasoline", "distillate")):
        raise ValueError("Incomplete inventory report")
    return dict(release=release, week=week, stocks=stocks, flows=complete(FLOWS))


def history(key):
    url = "https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=" + STOCKS[key] + "&f=W"
    body = fetch(url).decode("latin1").replace("&nbsp;", "")
    out = {}
    for year, row in re.findall(r">(\d{4})-[A-Za-z]{3}</td>(.*?)</tr>", body, re.S):
        for md, num in re.findall(r">(\d\d/\d\d)</td>\s*<td[^>]*>([\d,]+)</td>", row):
            out[year + "-" + md.replace("/", "-")] = int(num.replace(",", "")) / 1000
    return dict(sorted(out.items())[-380:])


def enrich(report, previous):
    same = previous.get("week") == report["week"]
    hist = {key: dict(rows) for key, rows in previous.get("history", {}).items()}
    week = report["week"]
    with ThreadPoolExecutor(6) as pool:
        table2 = pool.submit(fetch, report["base"] + "psw02.2.csv")
        jobs = {key: pool.submit(history, key) for key in list(STOCKS)[:4]
                if len(hist.get(key, {})) < 52 or (date.fromisoformat(week) - timedelta(days=7)).isoformat() not in hist.get(key, {})}
        summary = pool.submit(fetch, report["base"] + "summary.txt")
        for key, job in jobs.items():
            try:
                points = job.result()
                if points:
                    hist.setdefault(key, {}).update({d: v for d, v in points.items() if d <= week})
            except Exception as e:
                print("History unavailable", key, e, file=sys.stderr)
        try:
            regional = parse_eia(table2.result(), datetime.now(ET))
            if (regional["week"] == week and regional["release"] == report["release"]
                    and regional["stocks"]["crude"] == report["stocks"]["crude"]):
                data = regional["stocks"]["cushing"]
                hist.setdefault("cushing", {})[week] = data["level"]
                report["stocks"]["cushing"] = data
                report["cushingSource"] = "Table 2"
        except Exception:
            pass
        try:
            s = summary.result().decode("utf-8", errors="replace").strip()
            expected = date.fromisoformat(week).strftime("%B %-d, %Y")
            if expected.lower() in re.sub(r" 0(\d),", r" \1,", s[:220]).lower() and "<html" not in s.lower():
                report["summary"] = s[:8500]
        except Exception:
            pass
    if same and report["release"] == previous.get("release"):
        if all(previous["stocks"].get(k) == v for k, v in report["stocks"].items()):
            if "summary" not in report and previous.get("summary"):
                report["summary"] = previous["summary"]
        # A temporarily missing regional file must not erase a verified Cushing observation.
        if "cushing" not in report["stocks"] and "cushing" in previous["stocks"]:
            report["stocks"]["cushing"] = previous["stocks"]["cushing"]
            if previous.get("cushingSource"):
                report["cushingSource"] = previous["cushingSource"]
    c = hist.get("cushing", {})
    before = (date.fromisoformat(week) - timedelta(days=7)).isoformat()
    if "cushing" not in report["stocks"] and week in c and before in c:
        report["stocks"]["cushing"] = dict(level=c[week], change=round(c[week]-c[before], 3))
    for k in ("crude", "gasoline", "distillate"):
        hist.setdefault(k, {})[week] = report["stocks"][k]["level"]
    if "cushing" not in report["stocks"]:
        try:
            c = history("cushing")
            if week in c and before in c:
                hist.setdefault("cushing", {}).update({d:v for d,v in c.items() if d <= week})
                report["stocks"]["cushing"] = dict(level=c[week], change=round(c[week]-c[before], 3))
        except Exception:
            pass
    report["history"] = hist
    return report


def pull_eia(now, old):
    issues = []
    cal = old.get("eiaCalendar", [])
    try:
        cal = eia_calendar()
    except Exception:
        issues.append("EIA calendar unavailable. Check the source for schedule changes.")
    due = [r for r in cal if datetime.fromisoformat(r["at"]) <= now]
    blackout = any(0 < (datetime.fromisoformat(r["at"])-now).total_seconds() <= r["blackout"]*60 for r in cal)
    previous = old.get("eia", {})
    bases = [] if blackout else [LIVE]
    bases += [archive(r["at"][:10]) for r in due[-2:][::-1]]
    if not due:
        try:
            dates = re.findall(rb"/archive/\d{4}/(\d{4}_\d{2}_\d{2})/", fetch(EIA))
            bases += [archive(d.decode().replace("_", "-")) for d in sorted(set(dates), reverse=True)[:2]]
        except Exception:
            pass
    report = previous
    verified = False
    for base in bases:
        try:
            candidate = parse_eia(fetch(base + "psw01.2.csv"), now)
            if candidate["week"] < report.get("week", ""):
                continue
            if base != LIVE and archive(candidate["release"]) != base:
                continue
            if any(r["week"] == candidate["week"] and datetime.fromisoformat(r["at"]) > now for r in cal):
                continue
            report = dict(candidate, base=base)
            verified = True
            if not due or report["week"] >= due[-1]["week"]:
                break
        except Exception as e:
            print("EIA", base, e, file=sys.stderr)
    if verified:
        report = enrich(report, previous)
        report["verified"] = now.isoformat()
    else:
        issues.append("Could not verify EIA’s latest data. Showing the last successful read if available.")
    if due and report.get("week", "") < due[-1]["week"]:
        issues.append("Awaiting EIA data for the week ending " + due[-1]["week"] + ".")
    return dict(eia=report, eiaCalendar=cal, blackout=blackout, eiaIssues=issues)


def pdf_text(raw, *options):
    if not raw.startswith(b"%PDF-"):
        raise ValueError("Expected PDF")
    return subprocess.run(["pdftotext", *options, "-", "-"], input=raw, capture_output=True,
                          timeout=10, check=True).stdout.decode()


def api_calendar(raw):
    text = pdf_text(raw, "-layout")
    pattern = r"([A-Z][a-z]+ +\d{1,2}, +\d{4})"
    def parse(s):
        return datetime.strptime(s, "%B %d, %Y").date().isoformat()
    rows = []
    for w, d in re.findall(pattern + r"\s+" + pattern, text):
        week = date.fromisoformat(parse(w))
        release = when(parse(d), "16:30")
        if week.weekday() == 4 and 0 < (release.date() - week).days <= 21:
            rows.append(dict(week=week.isoformat(), at=release.isoformat()))
    return rows


def parse_api(raw, now):
    bbox = ElementTree.fromstring(pdf_text(raw, "-f", "1", "-l", "1", "-bbox"))
    words = [(float(n.get("yMin")), float(n.get("xMin")), n.text or "")
             for n in bbox.iter() if n.tag.endswith("}word")]
    lines = []
    for y, x, word in sorted(words):
        if not lines or y - lines[-1][0] > 2.5:
            lines.append((y, []))
        lines[-1][1].append((x, word))
    text = "\n".join(" ".join(w for _, w in sorted(line)) for _, line in lines)
    m = re.search(r"For Week Ending:?\s+([A-Za-z]+ \d+, \d{4})", text, re.I)
    if not m or "API" not in text or not re.search("thousands of barrels", text, re.I):
        raise ValueError("Unrecognized WSB format")
    day = datetime.strptime(m[1], "%B %d, %Y").date()
    if day >= now.date() or day.weekday() != 4:
        raise ValueError("Invalid WSB date")
    stocks = {}
    for k, label in (("crude", "Crude Oil Stocks"), ("gasoline", "Total Motor Gasoline Stocks"),
                     ("distillate", "Total Distillate Stocks")):
        row = next(line for line in text.splitlines() if label.lower() in line.lower())
        nums = [int(x.replace(",", "").replace(" ", "")) for x in re.findall(r"[-+]? *\d[\d,]*", row)]
        if len(nums) != 5 or abs(nums[0] - nums[1] - nums[3]) > 1 or not 0 < nums[0] < 2_000_000:
            raise ValueError("WSB columns do not reconcile")
        stocks[k] = dict(level=nums[0]/1000, change=nums[3]/1000)
    return dict(week=day.isoformat(), stocks=stocks)


def pull_api(now, old):
    result = dict(api=old.get("api", {}), apiCalendar=old.get("apiCalendar", []),
                  apiVerified=old.get("apiVerified"), apiIssues=[], apiLinks=[])
    try:
        body = fetch(API).decode()
        if "Weekly Statistical Bulletin" not in body:
            raise ValueError()
    except Exception:
        result["apiIssues"].append("API’s public page could not be checked.")
        return result
    result["apiVerified"] = now.isoformat()
    links = re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', body, re.S|re.I)
    for href, label in links:
        url = urljoin(API, html.unescape(href))
        parts = urlparse(url)
        if parts.scheme != "https" or parts.hostname not in ("www.api.org", "api.org", "apidam.widen.net"):
            continue
        title = re.sub("<[^>]+>", "", label).strip()
        if re.search("sample|example", title + url, re.I):
            continue
        year = re.search(r"Schedule of Releases for (\d{4})", title, re.I)
        if year:
            if int(year[1]) not in (now.year, now.year + 1):
                continue
            if (old.get("apiScheduleDay") == now.date().isoformat()
                    and any(r.get("url") == url for r in result["apiCalendar"])):
                continue
            try:
                entries = api_calendar(fetch(url))
                if not entries:
                    raise ValueError()
                byweek = {r["week"]: r for r in result["apiCalendar"]}
                byweek.update({r["week"]: dict(r, url=url) for r in entries})
                result["apiCalendar"] = sorted(byweek.values(), key=lambda r:r["at"])
            except Exception:
                result["apiIssues"].append("Could not refresh API’s " + year[1] + " calendar.")
        elif re.search("wsb|weekly statistical bulletin", title + url, re.I) and not re.search("schedule|faq|methodolog", title + url, re.I) and (parts.path.lower().endswith(".pdf") or re.search("latest|download|current", title, re.I)):
            try:
                report = parse_api(fetch(url), now)
                if report["week"] >= result["api"].get("week", ""):
                    result["api"] = dict(report, url=url)
            except Exception:
                result["apiLinks"].append(url)
    if not result["apiIssues"]:
        result["apiScheduleDay"] = now.date().isoformat()
    if result["apiLinks"]:
        result["apiIssues"].append("A possible API release needs review on the official page.")
    return result


def analyze(report):
    s = report["stocks"]
    def move(num):
        return ("rose" if num > 0 else "fell") + f" by {abs(num):.3f} million barrels" if num else "were unchanged"
    crude = s["crude"]["change"]
    fuels = s["gasoline"]["change"] + s["distillate"]["change"]
    parts = [f"Commercial crude stocks {move(crude)}. Combined gasoline and distillate stocks {move(fuels)}."]
    if "total" in s:
        total = s["total"]["change"]
        other = total - crude - fuels
        parts.append(f"Total commercial stocks {move(total)}. Other product stocks {move(other)}.")
    f = report.get("flows", {})
    if "net" in f and "runs" in f:
        net, runs = f["net"]["change"], f["runs"]["change"]
        def shift(num):
            if abs(num)<0.0005:
                return "were flat"
            return f"{'rose' if num > 0 else 'fell'} {abs(num):.3f} million b/d"
        parts.append(f"Net crude imports {shift(net)}. Refinery inputs {shift(runs)}. "
                     f"That left {(abs(net-runs)):.3f} million b/d {'more' if net>runs else 'less'} crude available for storage, all else equal."
                     if abs(net-runs) > .0005 else "Changes in net imports and refinery inputs offset each other.")
    return parts


def digest(report):
    fields = {k: report.get(k) for k in ("week", "stocks", "flows")}
    return hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest()[:16]


def update(force=False):
    DATA.mkdir(exist_ok=True)
    with (DATA / "watch.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        old = read()
        now = datetime.now(ET)
        last = datetime.fromisoformat(old["checked"]) if old else None
        just_released = last and any(last < datetime.fromisoformat(r["at"]) <= now
                                     for name in ("apiCalendar", "eiaCalendar") for r in old[name])
        if last and "book" in old and not just_released and (now - last).total_seconds() < (15 if force else 60):
            return old
        with ThreadPoolExecutor(4) as pool:
            prices = pool.submit(wti.pull, now, old.get("wti", {}))
            quotes = pool.submit(market.pull, now, old)
            a = pool.submit(pull_api, now, old)
            state = {**pull_eia(now, old), **a.result(), "checked": now.isoformat()}
        for source in ("api", "eia"):
            r = state[source]
            if r:
                r["analysis"] = analyze(r)
                r["id"] = digest(r)
        market.assemble(state, old, quotes.result())
        try:
            state["wti"] = prices.result()
        except Exception:
            state["wti"] = old.get("wti", {})
        save(state)
        return state


def brief(state):
    return {k: {a:b for a,b in val.items() if a != "history"} if k in ("api","eia") else val
            for k,val in state.items() if not k.endswith("Calendar") and k not in ("marketFeeds", "reports", "book", "urls", "wti")}


if __name__ == "__main__":
    print(json.dumps(brief(update(True)), indent=2))
