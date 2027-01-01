// Run with Node 22.7+ (built-in test runner, no packages required).
import test from "node:test"
import assert from "node:assert/strict"
import {
  aggregate,
  eventsFor,
  groupOutcomes,
  isTape,
  median,
  priceModel,
  reaction,
  sunday,
} from "./public/price-data.js"

const sec = (s) => Date.parse(s) / 1000
const t = sec("2026-12-29T16:30:00-05:00"),
  step = 900
const week = "2026-12-25",
  at = "2026-12-29T16:30:00-05:00",
  start = sunday(at)
const api = { published: true, t, actual: 8.5, start }
const row = (ts, open, close) => ({
  t: ts,
  o: open,
  h: Math.max(open, close) + 1,
  l: Math.min(open, close) - 1,
  c: close,
})
function index() {
  const quarter = new Map(),
    hourly = new Map()
  for (const [n, o, c] of [
    [-1, 7875, 7870],
    [0, 7871, 7872],
    [1, 7872, 7881],
    [6, 7864, 7865],
    [7, 7865, 7868],
  ]) {
    const ts = t + n * step
    quarter.set(ts, row(ts, o, c))
  }
  const open = t + 6 * step
  hourly.set(open, row(open, 7864, 7879))
  return { quarter, hourly }
}
const tape = (idx) =>
  Object.fromEntries(
    Object.entries(idx).map(([k, series]) => [
      k,
      [...series.values()].map((b) => [b.t, b.o, b.h, b.l, b.c]),
    ]),
  )
function model() {
  const crude = { api: 8.5, apiAt: at, apiDate: at.slice(0, 10), apiForecast: -2.1, apiSurprise: 10.6 }
  const state = { wti: { symbol: "CL=F", ...tape(index()) }, book: { [week]: { crude } } }
  return {
    state,
    weeks: [week],
    week,
    key: "crude",
    basis: "release",
    interval: 60,
    minutes: 60,
    priceSource: "api",
    outcome: "surprise",
    minimum: 0,
  }
}
test("session boundaries in winter, summer and DST change weeks", () => {
  assert.equal(start, sec("2026-12-27T18:00:00-05:00"))
  assert.equal(sunday("2025-03-12T10:30:00-04:00"), sec("2025-03-09T18:00:00-04:00"))
  assert.equal(sunday("2026-11-04T10:30:00-05:00"), sec("2026-11-01T18:00:00-05:00"))
})
test("the first hour of API trading skips the break and includes the opening gap", () => {
  const m = reaction(index(), api, 60, "release")
  assert.equal(m.start, t)
  assert.equal(m.end, sec("2026-12-29T18:30:00-05:00"))
  assert.deepEqual(
    m.path.map((p) => p.value),
    [7870, 7872, 7881, 7865, 7868],
  )
  assert.equal(m.change, -2)
  assert.ok(Math.abs(m.pct - -0.02541296) < 0.000001)
  assert.equal(m.high, 7882)
  assert.equal(m.low, 7863)
  assert.equal(reaction(index(), api, 30, "release").end, t + 1800)
  const h = reaction(index(), api, 60, "hour")
  assert.equal(h.start, sec("2026-12-29T18:00:00-05:00"))
  assert.equal(h.from, 7864)
  assert.equal(h.to, 7879)
})
test("EIA uses the 10:15 close through 11:30 and keeps full-hour results separate", () => {
  const ts = sec("2026-12-30T10:30:00-05:00"),
    idx = index()
  for (let i = -1; i < 4; i++)
    idx.quarter.set(ts + i * step, row(ts + i * step, 7698, i === -1 ? 7695 : 7687))
  idx.hourly.set(ts - 1800, row(ts - 1800, 7800, 7678))
  idx.hourly.set(ts + 1800, row(ts + 1800, 7679, 7691))
  const eia = { ...api, t: ts, actual: 0 }
  const r = reaction(idx, eia, 60, "release")
  assert.deepEqual([r.from, r.to, r.end], [7695, 7687, ts + 3600])
  const h = reaction(idx, eia, 60, "hour")
  assert.deepEqual([h.from, h.to, h.start], [7679, 7691, ts + 1800])
  assert.equal(reaction(idx, eia, 15, "hour"), null)
})
test("rejects missing, unconfirmed, off-grid and incomplete observations", () => {
  const idx = index()
  assert.equal(reaction(idx, { ...api, actual: null }, 60, "release"), null)
  assert.equal(reaction(idx, { ...api, published: false }, 60, "release"), null)
  assert.equal(reaction(idx, { ...api, t: t + 1200 }, 15, "release"), null)
  assert.equal(reaction(idx, api, 120, "release"), null)
  idx.quarter.delete(t + step)
  assert.equal(reaction(idx, api, 60, "release"), null)
  idx.quarter.delete(t - step)
  assert.equal(reaction(idx, api, 15, "release"), null)
})
test("inventory outcomes and WTI reactions use the same Friday and eligible sequence", () => {
  const m = model()
  const c = m.state.book[week].crude
  Object.assign(c, { eiaAt: "2026-12-30T10:30:00-05:00", eiaDate: "2026-12-30", eia: 4.961, gap: -3.539 })
  let [a, e] = eventsFor(m.state, week, "crude")
  assert.equal(a.gap, null)
  assert.equal(e.gap, -3.539)
  c.apiAt = "2026-12-30T11:00:00-05:00"
  c.apiDate = "2026-12-30"
  assert.equal(eventsFor(m.state, week, "crude")[1].gap, null)
  delete c.api
  assert.equal(eventsFor(m.state, week, "crude")[0].t, null)
})
test("candle interval changes OHLC only, no effect on the reaction window", () => {
  const m = model()
  for (const interval of [15, 30, 60, 120, 240, 360]) {
    const p = priceModel({ ...m, interval })
    assert.equal(p.interval, interval)
    assert.equal(p.events[0].move.change, -2)
    assert.equal(p.comparison.samples.length, 1)
    assert.equal(p.comparison.samples[0].x, 10.6)
    assert.equal(p.comparison.samples[0].move.change, -2)
  }
  assert.equal(priceModel({ ...m, minimum: 11 }).comparison.samples.length, 0)
  assert.equal(priceModel({ ...m, minimum: 5 }).comparison.samples.length, 1)
  delete m.state.book[week].crude.apiForecast
  delete m.state.book[week].crude.apiSurprise
  assert.equal(priceModel(m).kind, "actual")
  assert.equal(priceModel(m).comparison.samples.length, 1)
  const coarse = model()
  coarse.state.wti.quarter = []
  const p = priceModel({ ...coarse, interval: 15, minutes: 15 })
  assert.deepEqual([p.basis, p.interval, p.minutes], ["hour", 60, 60])
  assert.equal(p.events[0].move.change, 15)
})
test("6h bars open at exchange session boundaries, omit closed hours, mark a short final bar", () => {
  const idx = { hourly: new Map() }
  for (let i = 0; i < 23; i++) {
    const ts = start + i * 3600
    idx.hourly.set(ts, row(ts, 7000 + i, 7001 + i))
  }
  const bars = aggregate(idx, [start], 360)
  assert.equal(bars.length, 4)
  const first = bars[0]
  assert.deepEqual([first.o, first.h, first.l, first.c], [7000, 7007, 6999, 7006])
  assert.equal(bars[0].partial, false)
  assert.equal(bars.at(-1).partial, true)
  assert.equal(bars.at(-1).end, start + 23 * 3600)
})
test("grouping keeps neutral releases and flat moves, with true medians", () => {
  assert.equal(median([]), null)
  assert.equal(median([8, -5, 1, 2]), 1.5)
  const g = groupOutcomes(
    [
      { x: 1, y: 2 },
      { x: 4, y: 0 },
      { x: -1, y: -3 },
      { x: 0, y: 1 },
    ],
    "actual",
  )
  assert.deepEqual(
    g.map((v) => [v.n, v.positive, v.median]),
    [
      [2, 1, 1],
      [1, 0, -3],
      [1, 1, 1],
    ],
  )
})
test("client validation rejects broken prices and accepts pre-chart snapshots", () => {
  assert.ok(isTape(null))
  const p = model().state.wti
  assert.ok(isTape(p))
  assert.ok(!isTape({ ...p, symbol: "ES=F" }))
  assert.ok(!isTape({ ...p, quarter: p.quarter.slice().reverse() }))
  assert.ok(!isTape({ ...p, hourly: [[t, 7000, 7020, 6990, 7001]] }))
  assert.ok(!isTape({ ...p, quarter: [[t, 7000, 6900, 6990, 7001]] }))
})

test("an open tab checks one minute after publication in New York, including holiday and DST changes", async () => {
  globalThis.document = {
    documentElement: { dataset: { feed: "data.json" } },
    baseURI: "https://example.org/terminal/",
  }
  try {
    const { releaseCheck } = await import("./public/feed.js")
    for (const [source, atIso, checkUtc] of [
      ["api", "2027-01-05T16:30:00-05:00", "2027-01-05T21:31:00Z"],
      ["eia", "2027-01-06T10:30:00-05:00", "2027-01-06T15:31:00Z"],
      ["eia", "2027-01-21T12:00:00-05:00", "2027-01-21T17:01:00Z"],
      ["eia", "2027-03-17T10:30:00-04:00", "2027-03-17T14:31:00Z"],
    ]) {
      const data = { apiCalendar: [], eiaCalendar: [], book: {} }
      data[source + "Calendar"].push({ at: atIso, week })
      const when = Date.parse(atIso)
      assert.deepEqual(releaseCheck(data, when - 12000), {
        next: Date.parse(checkUtc),
        fresh: false,
        pending: [],
      })
      assert.deepEqual(releaseCheck(data, when + 4000), {
        next: Date.parse(checkUtc),
        fresh: false,
        pending: [source.toUpperCase()],
      })
      assert.deepEqual(releaseCheck(data, when + 60000), {
        next: when + 120000,
        fresh: true,
        pending: [source.toUpperCase()],
      })
      data.book[week] = { crude: { [source]: 0 } }
      assert.deepEqual(releaseCheck(data, when + 60000), { next: Infinity, fresh: true, pending: [] })
      assert.deepEqual(releaseCheck(data, when + 960000), { next: Infinity, fresh: false, pending: [] })
    }
  } finally {
    delete globalThis.document
  }
})
