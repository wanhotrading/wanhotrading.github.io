"""Offline tests for quote validation, chart persistence and publication."""
import base64
from copy import deepcopy
from datetime import datetime, timedelta
import unittest
from unittest.mock import patch

import market
import pages
from test_terminal import fixture
import web
import wti


NOW = datetime(2026, 12, 30, 12, 0, tzinfo=wti.ET)
AT = int(NOW.timestamp()) - 5400  # 10:30 ET


def response():
    meta = dict(symbol="CL=F", exchangeName="NYM", currency="USD", instrumentType="FUTURE",
                exchangeTimezoneName="America/New_York", dataGranularity="15m",
                regularMarketTime=int(NOW.timestamp()))
    quotes = dict(open=[76.94999, None, 77.40], high=[77.40999, 78.1, 77.62],
                  low=[76.71, 76.6, 76.92], close=[77.25, 76, 77.324])
    item = dict(meta=meta, timestamp=[AT, AT+900, AT+1800], indicators={"quote": [quotes]})
    return {"chart": {"result": [item], "error": None}}


class WtiTests(unittest.TestCase):
    def test_feed_id_dollars_and_missing_value(self):
        data = response()
        result = wti.parse(data, 900, NOW)
        self.assertEqual(result, {AT: [7695, 7741, 7671, 7725], AT+1800: [7740, 7762, 7692, 7732]})
        for field, bad in (("symbol", "BZ=F"), ("instrumentType", "EQUITY"), ("currency", "CAD"),
                           ("dataGranularity", "1h"), ("exchangeName", "NYQ"),
                           ("exchangeTimezoneName", "UTC")):
            with self.subTest(key=field), self.assertRaises(ValueError):
                altered = deepcopy(data)
                altered["chart"]["result"][0]["meta"][field] = bad
                wti.parse(altered, 900, NOW)
        with self.assertRaises(ValueError):
            wti.parse(data, 900, NOW + timedelta(days=12))
        data["chart"]["result"][0]["indicators"]["quote"][0]["open"].pop()
        with self.assertRaises(ValueError):
            wti.parse(data, 900, NOW)

    def test_market_clock_and_delay_exclude_in_progress_candles(self):
        data = response()
        self.assertEqual(list(wti.parse(data, 900, NOW-timedelta(minutes=60))), [AT])
        data["chart"]["result"][0]["meta"]["regularMarketTime"] = AT+1150
        self.assertEqual(list(wti.parse(data, 900, NOW)), [AT])
        with self.assertRaises(ValueError):
            wti.parse(data, 900, NOW-timedelta(minutes=61))

    def test_session_and_duplicate_guards(self):
        for day, hour, expected in [(27, 17, False), (27, 18, True), (28, 17, False), (28, 16, True),
                                    (25, 18, False), (26, 9, False)]:
            t = datetime(2026, 12, day, hour, 0, tzinfo=wti.ET).timestamp()
            self.assertIs(wti.valid_time(int(t), 3600), expected)
        data = response()
        data["chart"]["result"][0]["timestamp"][-1] = AT
        with self.assertRaises(ValueError):
            wti.parse(data, 900, NOW)

    def test_overlapping_refresh_preserves_history(self):
        prior = [[AT-900, 100, 102, 99, 102], [AT, 100, 102, 99, 102]]
        new = {AT: [101, 103, 99, 103], AT+900: [102, 103, 101, 102]}
        result = wti.merge(prior, new, NOW)
        self.assertEqual(len(result), 3)
        self.assertEqual(result[0], prior[0])
        self.assertEqual(result[1], [AT, *new[AT]])
        with self.assertRaises(ValueError):
            wti.merge(prior, {AT-900: new[AT]}, NOW)

    def test_one_outage_keeps_quotes_independent(self):
        saved = dict(hourly=[[AT-1800, 7000, 7100, 6900, 7005]], hourlyOk=True,
                     hourlyChecked=NOW.isoformat())

        def source(step, full):
            if step == 3600:
                raise OSError("unavailable")
            return response()

        with patch.object(wti, "fetch", side_effect=source) as fetch:
            updated = wti.pull(NOW, saved)
            self.assertFalse(updated["hourlyOk"])
            self.assertEqual(updated["hourly"], saved["hourly"])
            self.assertEqual(updated["hourlyChecked"], saved["hourlyChecked"])
            self.assertTrue(updated["quarterOk"])
            self.assertEqual(len(updated["quarter"]), 2)
            self.assertEqual(wti.pull(NOW, updated), updated)
            self.assertEqual(fetch.call_count, 2)

    def test_publish_preserves_back_history_and_excludes_private_fields(self):
        original = fixture()
        original["wti"] = dict(quarter=[[AT, 7400, 7700, 7400, 7700]], private="secret")
        published = web.snapshot(original)
        self.assertNotIn(b"secret", web.encode(published))
        reduced = deepcopy(published)
        reduced["wti"]["quarter"] = []
        with self.assertRaises(ValueError):
            pages.verify_public(reduced, published)
        for row in ([AT, 7200, 7000, 6900, 6990], [AT+1, 7200, 7300, 6900, 7000],
                    [AT, -70, 0, -90, 10], [AT, 7200, 7300, 6900, float("nan")]):
            with self.subTest(row=row), self.assertRaises(ValueError):
                wti.snapshot(dict(quarter=[row]))

    def test_sync_verifies_larger_github_payloads_and_avoids_empty_commits(self):
        data = fixture()
        published = web.snapshot(data)
        file = dict(type="file", encoding="none", size=1_050_000, sha="prior")
        payload = dict(encoding="base64", content=base64.b64encode(web.encode(published)).decode(), sha="prior")
        with patch.object(pages, "gh", side_effect=[file, payload]) as gh:
            self.assertFalse(pages.sync("owner/repo", data))
            self.assertEqual(gh.call_count, 2)
            self.assertEqual(gh.call_args.args[0], ["repos/owner/repo/git/blobs/prior"])
        payload["sha"] = "other"
        with patch.object(pages, "gh", side_effect=[file, payload]), self.assertRaises(ValueError):
            pages.sync("owner/repo", data)

    def test_match_calendar_times_and_block_out_of_sequence_pairs(self):
        week = "2026-12-25"
        state = fixture()
        state["eiaCalendar"] = [dict(week=week, at="2026-12-30T10:30:00-05:00")]
        state["apiCalendar"] = [dict(week=week, at="2026-12-29T16:30:00-05:00")]
        data = dict(apiCalendar=state["apiCalendar"], eiaCalendar=state["eiaCalendar"])
        row = state["book"][week]["crude"]
        row["eiaAt"] = "2026-12-30T09:30:00-05:00"
        market.assemble(data, state, {})
        result = data["book"][week]["crude"]
        self.assertEqual(result["eiaAt"], "2026-12-30T10:30:00-05:00")
        self.assertEqual(result["apiAt"], "2026-12-29T16:30:00-05:00")
        data["eiaCalendar"] = []
        market.assemble(data, state, {})
        self.assertNotIn("eiaAt", data["book"][week]["crude"])
        row.update(apiAt="2026-12-30T13:00:00-05:00", apiDate="2026-12-30",
                   eiaAt="2026-12-30T10:30:00-05:00")
        market.assemble(data, state, {})
        self.assertNotIn("apiAt", data["book"][week]["crude"])
        self.assertIn("api", data["book"][week]["crude"])


if __name__ == "__main__":
    unittest.main()
