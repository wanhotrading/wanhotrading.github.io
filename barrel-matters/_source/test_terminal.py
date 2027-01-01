import base64
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import backfill
import market
import pages
import watch
import web


def fixture():
    week = '2026-12-25'
    at = '2026-12-30T10:35:00-05:00'
    row = dict(level=420, api=0, eia=-1.1, apiForecast=-2, eiaForecast=.2, apiSurprise=2,
               surprise=-1.3, gap=-1.1, apiSource='Investing.com', basis='EIA report',
               eiaDate='2026-12-30', apiDate='2026-12-29', internal='secret')
    cal = [dict(week=week, at=at)]
    return dict(book={week: {'crude': row}}, apiCalendar=cal, eiaCalendar=cal, checked=at,
                marketFeeds={'api': dict(ok=True, rows=['secret'], checked=at)},
                reports={week: dict(release='2026-12-30', stocks={'crude': dict(level=420, change=-1.1)},
                                    notes='secret')}, eia=dict(verified=at, history={'key': 'secret'}),
                apiIssues=[], eiaIssues=[], apiLinks=['secret'], token='secret')


class TerminalTests(unittest.TestCase):
    def test_display_and_publish_whitelist(self):
        state = fixture()
        data = web.snapshot(state)
        self.assertNotIn(b'secret', web.encode(data))
        self.assertEqual(data['book']['2026-12-25']['crude']['api'], 0)
        self.assertNotIn('rows', data['marketFeeds']['api'])
        with tempfile.TemporaryDirectory() as root:
            dest = Path(root)
            pages.build(dest, state)
            self.assertEqual({str(p.relative_to(dest)) for p in dest.rglob('*') if p.is_file()},
                             set(web.ASSETS) | {'.nojekyll', 'data.json', 'offline.js'})
            self.assertIn('data-feed="data.json"', (dest/'index.html').read_text())
            self.assertNotIn('src="/', (dest/'index.html').read_text())
            self.assertIn('./ui.js?v=', (dest/'app.js').read_text())
            self.assertEqual(json.loads((dest/'data.json').read_bytes()), data)

    def test_bad_snapshot(self):
        for key, value in [('api', '0'), ('level', -2), ('gap', .1), ('surprise', None),
                           ('level', float('nan')), ('apiSource', '<unknown>')]:
            with self.subTest(field=key), self.assertRaises(ValueError):
                state = fixture()
                state['book']['2026-12-25']['crude'][key] = value
                web.snapshot(state)
        with self.assertRaises(ValueError):
            web.friday('2026-12-26')

    def test_cached_data_recovers_after_corruption(self):
        state = fixture()
        with tempfile.TemporaryDirectory() as root, patch.object(watch, 'STATE', Path(root)/'data.json'):
            watch.save(state)
            later = deepcopy(state)
            later['checked'] = '2026-12-30T11:00:00-05:00'
            watch.save(later)
            self.assertEqual(watch.read(), later)
            watch.STATE.write_text('{"broken":')
            recovered = watch.read()
            self.assertEqual(recovered['book'], state['book'])
            self.assertEqual(recovered['checked'], state['checked'])
            self.assertTrue(recovered['eiaIssues'])
            watch.save(later)
            self.assertEqual(watch.read(), later)
            self.assertFalse(list(Path(root).glob('tmp*')))

    def test_failed_calendar_preserves_old(self):
        with patch.object(watch, 'fetch', return_value=b'[]'), self.assertRaises(ValueError):
            watch.eia_calendar()

    def test_unchanged_snapshot_skips_public_commit(self):
        state = fixture()
        current = web.snapshot(state)
        remote = dict(sha='existing', type='file', encoding='base64',
                      content=base64.b64encode(web.encode(current)).decode())
        state['checked'] = '2026-12-31T11:00:00-05:00'
        state['marketFeeds']['api']['checked'] = state['checked']
        self.assertEqual(web.snapshot(state)['revision'], current['revision'])
        with patch.object(pages, 'gh', return_value=remote) as cli:
            self.assertFalse(pages.sync('owner/repo', state))
            cli.assert_called_once()
        state['reports']['2026-12-25']['summary'] = 'Newly released summary'
        with patch.object(pages, 'gh', return_value=remote) as cli:
            self.assertTrue(pages.sync('owner/repo', state))
            self.assertEqual(cli.call_count, 2)
            args, payload = cli.call_args.args
            self.assertEqual(args, ['--method', 'PUT', 'repos/owner/repo/contents/data.json'])
            self.assertEqual(payload['branch'], 'gh-pages')
            self.assertEqual(payload['sha'], 'existing')
            self.assertNotIn(b'secret', base64.b64decode(payload['content']))

    def test_protect_existing_history(self):
        current = web.snapshot(fixture())
        for field in ('checked', 'reports', 'book'):
            data = deepcopy(current)
            if field == 'checked':
                data[field] = '2026-12-29T09:30:00-05:00'
            else:
                data[field] = {}
            with self.subTest(field=field), self.assertRaises(ValueError):
                pages.verify_public(data, current)

    def test_earlier_calendar_cannot_replace_latest(self):
        previous = {'api': {'rows': [dict(date='2026-12-29', actual=0.0)], 'ok': True}}
        with patch.object(market, 'fetch_one', return_value=[dict(date='2026-12-22', actual=1.5)]):
            feeds = market.pull(watch.when('2026-12-30', '11:00'), {'marketFeeds': previous})
        self.assertFalse(feeds['api']['ok'])
        self.assertEqual(feeds['api']['rows'], previous['api']['rows'])

    def test_archive_weeks_and_rounding(self):
        header = b'STUB_1,9/25/26,9/18/26,Difference\n'
        book = {'2026-09-25': {'crude': {'level': 427.32}}}
        precise = header+b'Commercial (Excluding SPR),427.320,426.398,0.922\n'
        rounded = header+b'Commercial (Excluding SPR),427.3,426.4,0.9\n'
        read = lambda data: backfill.old_table(data, '2026-09-30', book)['stocks']
        self.assertEqual(read(precise)['crude']['change'], .922)
        self.assertFalse(read(rounded))
        with self.assertRaises(ValueError):
            read(precise.replace(b'9/18/26', b'9/11/26'))

    def test_partial_older_history_preserves_observation(self):
        prior = fixture()
        before = deepcopy(prior['book'])
        state = dict(apiCalendar=[], eiaCalendar=[], eia={'week': '2026-12-25',
                     'release': '2026-12-30', 'stocks': {},
                     'history': {'crude': {'2026-12-25': 420.0}}})
        market.assemble(state, prior, {})
        self.assertEqual(prior['book'], before)
        self.assertEqual(state['book']['2026-12-25']['crude']['eia'], -1.1)


if __name__ == '__main__':
    unittest.main()
