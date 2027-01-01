"""Optional two-year import from the public, dated EIA WPSR archive."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import csv
from datetime import date, datetime, timedelta
import fcntl
import io
import math
import re
import sys

import market
import watch

# Historical archive schemas changed in October and December 2026.
FIRST_MODERN = "2026-12-09"
LAST_WORKBOOK = "2026-12-02"
STOCK_LABELS = {"Commercial (Excluding SPR)": "crude", "Total Motor Gasoline": "gasoline",
                "Distillate Fuel Oil": "distillate", "Total Stocks (Excluding SPR)": "total",
                "Cushing": "cushing"}
FLOW_LABELS = {"Domestic Production": "production", "Net Imports (Including SPR)": "net",
               "Imports": "imports", "Exports": "exports", "Crude Oil Input to Refineries": "runs"}


def period(text):
    fmt = "%m/%d/%Y" if len(text.split("/")[-1]) == 4 else "%m/%d/%y"
    return datetime.strptime(text, fmt).date()


def days(raw):
    return sorted({d.replace("_", "-") for d in
                   re.findall(r"/archive/\d{4}/(\d{4}_\d{2}_\d{2})/", raw.decode("utf-8", "ignore"))})


def old_table(raw, release, book):
    """Read older public table CSVs. Never replace a more precise level with a rounded one."""
    rows = list(csv.reader(io.StringIO(raw.decode("latin-1"))))
    week, before = period(rows[0][1]), period(rows[0][2])
    w = week.isoformat()
    if (rows[0][3] != "Difference" or week.weekday() != 4 or (week-before).days != 7
            or not 0 < (date.fromisoformat(release)-week).days <= 14 or w not in book):
        raise ValueError("Unmatched EIA dates")
    stocks, flows = {}, {}
    values = True
    for row in rows[1:]:
        if len(row) < 4:
            continue
        label = row[0].strip()
        if label == "STUB_1":
            if period(row[2]) != week or period(row[3]) != before or row[4] != "Difference":
                break
            values = False
            continue
        if values:
            key = STOCK_LABELS.get(label)
            if not key or not all(re.fullmatch(r"-?[0-9,]+\.\d{3}", v) for v in row[1:4]):
                continue
            level, prev, change = (float(v.replace(",", "")) for v in row[1:4])
            if not (0 < level < 3000 and abs(level-prev-change) < .0011):
                continue
            if key != "total" and book[w].get(key, {}).get("level") != level:
                continue
            stocks[key] = {"level": level, "change": change}
        elif len(row) >= 5:
            title = re.sub(r"^\s*\(\d+\)\s*", "", row[1]).strip()
            key = FLOW_LABELS.get(title) if label == "Crude Oil Supply" else None
            if label == "Products Supplied" and title == "Total":
                key = "supplied"
            if not key:
                continue
            try:
                level, prev, change = (int(v.replace(",", "")) for v in row[2:5])
            except ValueError:
                continue
            if 0 < level < 50000 and abs(level-prev-change) <= 1:
                flows[key] = dict(level=level/1000, change=change/1000)
    return dict(week=w, release=release, stocks=stocks, flows=flows, layout="legacy")


def workbook_history(raw):
    """Get historical weekly rates and commercial totals in one request. xlrd is optional."""
    import xlrd
    workbook = xlrd.open_workbook(file_contents=raw, on_demand=True)
    by_week = {}
    for tab, codes in (("Data 1", {"total": watch.STOCKS["total"]}), ("Data 2", watch.FLOWS)):
        sheet = workbook.sheet_by_name(tab)
        for key, code in codes.items():
            column = sheet.row_values(1).index(code)
            label = sheet.cell_value(2, column).lower()
            unit = "(thousand barrels)" if key == "total" else "(thousand barrels per day)"
            if not label.startswith("weekly") or not label.endswith(unit):
                raise ValueError("Unexpected workbook unit")
            last = None
            for i in range(sheet.nrows - 118, sheet.nrows):
                week = xlrd.xldate_as_datetime(sheet.cell_value(i, 0), workbook.datemode).date()
                level = sheet.cell_value(i, column)
                if type(level) not in (int, float) or not math.isfinite(level) or week.weekday() != 4:
                    last = None
                    continue
                if last and (week - last[0]).days == 7:
                    by_week.setdefault(week.isoformat(), {})[key] = dict(level=level/1000, change=round((level-last[1])/1000, 3))
                last = week, level
    workbook.release_resources()
    return by_week


def summary(base, week):
    body = watch.fetch(base+"summary.txt").decode("utf-8", "replace").strip()
    target = date.fromisoformat(week).strftime("%B %-d, %Y")
    if target.lower() not in re.sub(r" 0(\d),", r" \1,", body[:200]).lower() or "<html" in body.lower():
        raise ValueError("Summary does not cover the expected week")
    return body[:8500]


def load_one(day, state, history):
    base = watch.archive(day)
    book = state["book"]
    if day >= FIRST_MODERN:
        data = watch.fetch(base+"psw01.2.csv")
        # The first CSV published levels only. Cross-check the three major stocks
        # and derive flows from the immediately preceding weekly workbook.
        if day == FIRST_MODERN and b"Change from Prior Week" not in data:
            week = "2026-12-04"
            stocks, flows = {}, {}
            before = history.get("2026-11-27", {})
            for row in csv.DictReader(io.StringIO(data.decode("utf-8-sig"))):
                if (row["Frequency"] != "Weekly" or row["Suppression_Flag"].strip()
                        or row["Release_Date"] != day or row["Date"] != week):
                    continue
                key = next((k for k, v in {**watch.STOCKS, **watch.FLOWS}.items()
                            if v == row["Sourcekey"]), None)
                if key is None:
                    continue
                unit = "thousand barrels" + (" per day" if key in watch.FLOWS else "")
                if row["Units"].lower() != unit:
                    continue
                level = float(row["Value"])/1000
                if key in market.KEYS and level == book[week][key]["level"]:
                    stocks[key] = dict(level=level, change=book[week][key]["eia"])
                if key in before:
                    target = stocks if key == "total" else flows
                    target[key] = dict(level=level, change=market.delta(level, before[key]["level"]))
            if not all(k in stocks for k in ("crude", "gasoline", "distillate")):
                raise ValueError("Transition week levels do not reconcile")
            return dict(week=week, release=day, stocks=stocks, flows=flows, basis="EIA levels",
                        derivedFlows=True, summary=summary(base, week))
        report = watch.parse_eia(data, datetime.now(watch.ET))
        week = report["week"]
        if report["release"] != day or week not in book:
            raise ValueError("Mismatched release")
        regional = watch.parse_eia(watch.fetch(base+"psw02.2.csv"), datetime.now(watch.ET))
        if (regional["week"] == week and regional["release"] == day
                and regional["stocks"]["crude"] == report["stocks"]["crude"]):
            report["stocks"]["cushing"] = regional["stocks"]["cushing"]
    else:
        try:
            table = base.replace("download/", "csv/table")
            report = old_table(watch.fetch(table+"1.csv"), day, book)
            week = report["week"]
            if "crude" in report["stocks"]:
                try:
                    regional = old_table(watch.fetch(table+"4.csv"), day, book)
                    if regional["week"] == week and "cushing" in regional["stocks"]:
                        report["stocks"]["cushing"] = regional["stocks"]["cushing"]
                except (ValueError, OSError, IndexError):
                    pass
        except (OSError, ValueError, IndexError):
            # During the XLS transition, use the exact summary date and level history.
            if day < "2026-09-30":
                raise
            week = next((r["week"] for r in state["eiaCalendar"] if r["at"][:10] == day), None)
            if not week:
                d = date.fromisoformat(day)
                week = (d-timedelta(days=d.weekday()+3)).isoformat()
            if week not in book:
                raise ValueError("Unknown week")
            report = dict(week=week, release=day, stocks={}, flows={}, layout="workbook",
                          summary=summary(base, week))
        for key, item in history.get(week, {}).items():
            if key == "total":
                report["stocks"].setdefault(key, item)
            elif key not in report["flows"]:
                report["flows"][key] = item
                report["derivedFlows"] = True
    if "layout" not in report:
        try:
            report["summary"] = summary(base, week)
        except (ValueError, OSError):
            pass
    return report


def collect(state, limit=104):
    last = state["eia"]["release"]
    releases = [d for d in days(watch.fetch(watch.EIA+"archive/")) if d <= last][-limit:]
    seen = {r["release"] for r in state["reports"].values()}
    missing = [d for d in releases if d not in seen]
    if not missing:
        return {}
    history = {}
    if last >= LAST_WORKBOOK and any(day <= FIRST_MODERN for day in missing):
        try:
            history = workbook_history(watch.fetch(watch.archive(LAST_WORKBOOK)+"psw01.xls"))
        except Exception as exc:
            print("Optional historical flow enrichment skipped:", type(exc).__name__, file=sys.stderr)
    updates = {}
    with ThreadPoolExecutor(2) as pool:
        jobs = {day: pool.submit(load_one, day, state, history) for day in missing}
        for day, job in jobs.items():
            try:
                item = job.result()
                week = item.pop("week")
                if week not in state["reports"] and (item.get("stocks") or item.get("flows") or item.get("summary")):
                    updates[week] = item
            except Exception as exc:
                print("Archive skipped", day, str(exc)[:100], file=sys.stderr)
    return updates


def merge(updates):
    # Avoid holding the refresh lock during any network operation.
    with (watch.DATA / "watch.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        state = watch.read()
        previous = deepcopy(state)
        for week, record in updates.items():
            if week in state["book"]:
                previous["reports"].setdefault(week, record)
        market.assemble(state, previous, state["marketFeeds"])
        watch.save(state)
        return state


if __name__ == "__main__":
    current = watch.read() or watch.update()
    changes = collect(current)
    if changes:
        current = merge(changes)
    print(f"Added {len(changes)} archive weeks. {len(current['reports'])} reports available.")
