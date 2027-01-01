import json
from datetime import datetime
import unittest
import market as m


class MarketTests(unittest.TestCase):
    def test_avoid_holiday_collision(self):
        history = {"2025-12-12":424.417, "2025-12-19":424.822, "2025-12-26":422.888}
        self.assertEqual(m.historical_week("2025-12-29", {}, history, .405), "2025-12-19")
        self.assertEqual(m.historical_week("2025-12-31", {}, history, -1.934), "2025-12-26")
        self.assertIsNone(m.historical_week("2025-12-31", {}, history, 3.2))

    def test_missing_and_zero(self):
        self.assertEqual(m.delta(0,-2), 2)
        self.assertEqual(m.delta(-2,-3),1)
        self.assertIsNone(m.delta(1,None))
        self.assertIsNone(m.millions({"actual":35,"unit":"%"}, "actual"))
        self.assertEqual(m.millions({"actual":-120,"unit":"K"}, "actual"), -.12)

    def test_pre_release_and_previous_are_not_actuals(self):
        fixture=[dict(event_id=656, occurrence_time="2026-12-29T21:30:00Z", actual=1, unit="M"),
                 dict(event_id=656, occurrence_time="2027-01-05T21:30:00Z", previous=1, actual=4, forecast=2, unit="M")]
        data={"props":{"pageProps":{"state":{"economicCalendarEventStore":{"occurrences":fixture}}}}}
        rows=m.occurrences('<script id="__NEXT_DATA__">'+json.dumps(data)+'</script>',
                           m.EVENTS['api'],datetime(2026,12,30,tzinfo=m.ET))
        self.assertEqual(rows[1],{"date":"2027-01-05","actual":None,"forecast":2})

    def test_api_week_precedes_eia(self):
        state={"apiCalendar":[],"eiaCalendar":[], "eia":{"week":"2026-12-18","release":"2026-12-23",
             "stocks":{"crude":{"change":.827,"level":423.309}}}}
        feed={"api":{"rows":[dict(date="2026-12-29",actual=8.5,forecast=-2.1)]},
              "crude":{"rows":[dict(date="2026-12-30",actual=None,forecast=.5)]}}
        m.assemble(state,{},feed)
        self.assertIsNone(state["book"]["2026-12-25"]["crude"]["gap"])
        self.assertIsNone(state["book"]["2026-12-18"]["crude"]["gap"])
        new={"apiCalendar":[],"eiaCalendar":[], "eia":{"week":"2026-12-25","release":"2026-12-30",
             "stocks":{"crude":{"change":4.961,"level":428.269}}}}
        m.assemble(new,state,{})
        c=new["book"]["2026-12-25"]["crude"]
        self.assertEqual((c["gap"],c["surprise"],c["apiSurprise"]),(-3.539,4.461,10.6))

    def test_product_date_and_sign(self):
        s='"temporalCoverage": "2017-05-19/2026-12-25" API Gasoline Stocks in the United States decreased to -2.10 BBL/1Million in December 25 from 4.06 BBL/1Million in the previous week.'
        now=datetime(2026,12,30,tzinfo=m.ET)
        self.assertEqual(m.api_product(s,'gasoline',now),dict(week="2026-12-25",actual=-2.1,previous=4.06))
        with self.assertRaises(ValueError):
            m.api_product(s.replace("December 25","December 18"),"gasoline",now)
