import unittest
from unittest.mock import patch
import alerts
import watch as w


NOW = w.when('2026-12-30', '10:32')
CSV = b"""Release_Date,Date,Sourcekey,Frequency,Value,Units,Suppression_Flag
2026-12-30,2026-12-25,WCESTUS1,Weekly,420000,thousand barrels,
2026-12-30,2026-12-25,WCESTUS1,Change from Prior Week,-2701,thousand barrels,
2026-12-30,2026-12-25,WCESTUS1,4-Week,410000,thousand barrels,
2026-12-30,2026-12-25,WCRSTUS1,Weekly,680000,thousand barrels,
2026-12-30,2026-12-25,WGTSTUS1,Weekly,215000,thousand barrels,
2026-12-30,2026-12-25,WGTSTUS1,Change from Prior Week,1501,thousand barrels,
2026-12-30,2026-12-25,WDISTUS1,Weekly,111000,thousand barrels,
2026-12-30,2026-12-25,WDISTUS1,Change from Prior Week,1200,thousand barrels,
"""
CAL = [dict(week='2026-12-25', at=w.when('2026-12-30', '10:30').isoformat(), blackout=15)]


class Tests(unittest.TestCase):
    def test_excludes_spr_and_averages(self):
        r = w.parse_eia(CSV, NOW)
        self.assertEqual(r['stocks']['crude'], dict(level=420, change=-2.701))
        self.assertIn('fell by 2.701', w.analyze(r)[0])
        self.assertIn('rose by 2.701', w.analyze(r)[0])

    def test_rejects_bad_data(self):
        for value in (CSV.replace(b'thousand barrels',b'barrels'),
                      CSV.replace(b'2026-12-25',b'2026-12-18',1),
                      CSV.replace(b'2026-12-30',b'2027-01-04'),
                      CSV.replace(b'420000',b'NaN'), CSV.replace(b'WDISTUS1',b'other')):
            with self.subTest(raw=value), self.assertRaises(ValueError):
                w.parse_eia(value, NOW)

    def test_new_revision_and_repeat(self):
        report = w.parse_eia(CSV, NOW)
        report['id'] = w.digest(report)
        state = dict(eia=report)
        self.assertFalse(alerts.pending(state, alerts.BASELINE)['eia']['revision'])
        sent = {'eia':[report['week'],report['id']]}
        self.assertFalse(alerts.pending(state, sent))
        report['base'] = 'different archive'
        self.assertEqual(w.digest(report), report['id'])
        report['stocks']['gasoline']['change'] = 1.6
        report['id'] = w.digest(report)
        self.assertTrue(alerts.pending(state, sent)['eia']['revision'])
        self.assertFalse(alerts.pending(state, {'eia':['2027-01-01','newer']}))

    @patch.object(w, 'eia_calendar', return_value=CAL)
    @patch.object(w, 'fetch', return_value=CSV)
    @patch.object(w, 'enrich', side_effect=lambda r, prev: r)
    def test_release_window(self, enrich, fetch, cal):
        self.assertTrue(w.pull_eia(w.when('2026-12-30','10:28'), {})['blackout'])
        fetch.assert_called_once_with(w.EIA)  # Archive index only during blackout
        fetch.reset_mock()
        r = w.pull_eia(NOW, {})
        self.assertEqual(r['eia']['week'],'2026-12-25')
        self.assertEqual(r['eiaIssues'],[])
        fetch.assert_called_once_with(w.LIVE+'psw01.2.csv')

    @patch.object(w, 'eia_calendar', return_value=CAL)
    @patch.object(w, 'fetch', side_effect=OSError('temporarily unavailable'))
    def test_stale_when_offline(self, fetch, cal):
        previous = dict(week='2026-12-18')
        result = w.pull_eia(NOW, {'eia':previous})
        self.assertEqual(result['eia'],previous)
        self.assertTrue(result['eiaIssues'])

    @patch.object(w, 'history', return_value={'2026-12-18':15,'2026-12-11':14})
    @patch.object(w, 'fetch', return_value=b'For the week ending December 18, 2026 ...')
    def test_no_cross_week_joins(self, fetch, history):
        r = w.enrich(dict(w.parse_eia(CSV, NOW), base=w.LIVE), {})
        self.assertNotIn('cushing', r['stocks'])
        self.assertNotIn('summary',r)

    @patch.object(w, 'history', return_value={})
    def test_regional_table_updates_cushing_before_history(self, _):
        table = CSV + b"""2026-12-30,2026-12-25,W_EPC0_SAX_YCUOK_MBBL,Weekly,25100,thousand barrels,
2026-12-30,2026-12-25,W_EPC0_SAX_YCUOK_MBBL,Change from Prior Week,-110,thousand barrels,
"""
        with patch.object(w, 'fetch', return_value=table), patch.object(w, 'datetime') as clock:
            clock.now.return_value = NOW
            r = w.enrich(dict(w.parse_eia(CSV, NOW), base=w.LIVE), {})
        self.assertEqual(r['stocks']['cushing'],dict(level=25.1,change=-.11))
        self.assertEqual(r['history']['cushing']['2026-12-25'],25.1)

    @patch.object(w, 'fetch', return_value=b'Weekly Statistical Bulletin <a href="/WSB.pdf">Sample WSB Report</a>')
    def test_never_import_sample(self, fetch):
        self.assertEqual(w.pull_api(NOW, {})['api'], {})
        self.assertEqual(fetch.call_count, 1)

    @patch.object(w, 'pdf_text', return_value='January 15, 2027     January 20, 2027    Wednesday')
    def test_holiday(self, _):
        self.assertEqual(w.api_calendar(b'')[0]['at'], '2027-01-20T16:30:00-05:00')


if __name__ == '__main__':
    unittest.main()
