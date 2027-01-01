// All chart times are Unix seconds. Monetary calculations use integer cents.
const H = 3600,
  D = 24 * H,
  W = 7 * D
const indexed = new WeakMap()
export const durations = { 15: "15m", 30: "30m", 60: "1h", 120: "2h", 240: "4h", 360: "6h" }
export const windows = { 15: "15m", 30: "30m", 60: "1h", 120: "2h", 180: "3h", 240: "4h", 360: "6h" }
export const thresholds = { 0: "All sizes", 1: "≥ 1M", 2: "≥ 2M", 3: "≥ 3M", 5: "≥ 5M" }
export const hasQuote = (v) => Number.isFinite(v)
export function isTape(wti) {
  if (!wti) return true
  if (wti.symbol !== "CL=F") return false
  for (const [key, sec] of [
    ["hourly", 3600],
    ["quarter", 900],
  ]) {
    const rows = wti[key]
    if (!Array.isArray(rows)) return false
    let last = 0
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isSafeInteger)) return false
      const [t, o, h, l, c] = row
      if (
        t <= last ||
        t <= 946684800 ||
        t >= 4102444800 ||
        t % sec ||
        l <= 0 ||
        h > 100000 ||
        Math.max(o, c) > h ||
        Math.min(o, c) < l
      )
        return false
      last = t
    }
  }
  return true
}
function indexes(data) {
  const raw = data.wti
  if (!raw) return { hourly: new Map(), quarter: new Map() }
  if (!indexed.has(raw)) {
    const map = (rows) => new Map(rows.map(([t, o, h, l, c]) => [t, { t, o, h, l, c }]))
    const latest = (rows) => (rows.length ? rows.at(-1)[0] : null)
    indexed.set(raw, {
      hourly: map(raw.hourly),
      quarter: map(raw.quarter),
      fineFrom: raw.quarter[0]?.[0],
      end: Math.max((latest(raw.hourly) || -H) + H, (latest(raw.quarter) || -900) + 900),
    })
  }
  return indexed.get(raw)
}
// Both the scheduled release and the preceding Sunday 18:00 NY are after
// any Sunday DST transition. Use the release's own offset, never the viewer's.
export function sunday(iso) {
  const day = iso.slice(0, 10),
    offset = iso.slice(-6)
  return Date.parse(day + "T18:00:00" + offset) / 1000 - new Date(day + "T12:00:00Z").getUTCDay() * D
}
const nyHour = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  hourCycle: "h23",
  timeZone: "America/New_York",
})
function weekFromDate(day) {
  const anchor = Date.parse(day + "T22:00:00Z")
  const dst = nyHour.format(anchor) === "18"
  return sunday(day + "T18:00:00" + (dst ? "-04:00" : "-05:00"))
}
export function eventsFor(state, w, key) {
  const base = state.book[w]?.crude || {},
    row = state.book[w]?.[key] || {}
  return ["api", "eia"].map((source) => {
    const at = base[source + "At"],
      actual = row[source],
      forecast = row[source + "Forecast"]
    const surprise = source === "api" ? row.apiSurprise : row.surprise
    const published = hasQuote(base[source])
    const validDay =
      published &&
      at &&
      at.slice(0, 10) === base[source + "Date"] &&
      (!row[source + "Date"] || row[source + "Date"] === at.slice(0, 10))
    const t = validDay ? Date.parse(at) / 1000 : null
    const gap =
      source === "eia" &&
      base.apiAt &&
      Date.parse(base.apiAt) < t * 1000 &&
      (!row.apiDate || row.apiDate === base.apiDate)
        ? row.gap
        : null
    return {
      w,
      source,
      t,
      at: validDay ? at : null,
      published,
      actual,
      forecast,
      surprise,
      gap,
      start: validDay ? sunday(at) : null,
    }
  })
}
// The daily 17:00–18:00 ET pause does not count as trading time.
// Skip that known pause only. Never jump an unknown gap, weekend or holiday.
function trading(t, start) {
  if (t < start || t >= start + 5 * D - H) return null
  const sessionOffset = (t - start) % D
  return sessionOffset >= 23 * H ? t + D - sessionOffset : t
}
export function reaction(idx, event, minutes, basis) {
  if (!event.t || !event.published || !hasQuote(event.actual)) return null
  const precise = basis === "release",
    step = precise ? 900 : H
  if ((minutes * 60) % step || (precise && event.t % step)) return null
  const data = precise ? idx.quarter : idx.hourly
  const start = precise ? event.t : trading(Math.ceil(event.t / H) * H, event.start)
  if (!start) return null
  const from = precise ? data.get(start - step)?.c : data.get(start)?.o
  if (!from) return null
  const path = [{ t: start, value: from, pct: 0 }]
  let end = start,
    high = from,
    low = from
  for (let n = 0; n < minutes * 60; n += step) {
    const t = trading(end, event.start)
    const bar = data.get(t)
    if (!bar) return null
    end = t + step
    high = Math.max(high, bar.h)
    low = Math.min(low, bar.l)
    path.push({ t: end, value: bar.c, pct: ((bar.c - from) * 100) / from })
  }
  const to = path.at(-1).value
  return { from, to, start, end, high, low, change: to - from, pct: ((to - from) * 100) / from, path }
}
export function median(numbers) {
  if (!numbers.length) return null
  const s = [...numbers].sort((a, b) => a - b),
    n = s.length
  return (s[Math.floor((n - 1) / 2)] + s[Math.floor(n / 2)]) / 2
}
export function groupOutcomes(samples, kind) {
  const labels = {
    actual: ["Build", "Draw", "Flat"],
    surprise: ["Above forecast", "Below forecast", "In line"],
    gap: ["EIA above API", "EIA below API", "Equal"],
  }[kind]
  return [1, -1, 0]
    .map((sign, i) => {
      const subset = samples.filter((s) => Math.sign(s.x) === sign)
      const n = subset.length
      return {
        sign,
        label: labels[i],
        n,
        positive: subset.filter((s) => s.y > 0).length,
        median: median(subset.map((s) => s.y)),
        subset,
      }
    })
    .filter((g) => g.sign || g.n)
}
export function compare(model, basis, minutes, source, kind) {
  const idx = indexes(model.state)
  const samples = []
  for (const w of model.weeks) {
    const event = eventsFor(model.state, w, model.key).find((e) => e.source === source)
    const x = event[kind]
    if (!hasQuote(x) || !event.t || Math.abs(x) < (model.minimum || 0)) continue
    const move = reaction(idx, event, minutes, basis)
    if (move) samples.push({ w, event, x, y: move.pct, move })
  }
  return { samples, groups: groupOutcomes(samples, kind) }
}
// Candles are session-aligned (Sunday–Thursday 18:00 ET opens). The final
// 2/4/6-hour bucket is shortened at 17:00. Empty slots are never synthesized.
export function aggregate(idx, starts, interval) {
  const fine = interval < 60,
    rows = fine ? idx.quarter : idx.hourly
  const step = fine ? 900 : H,
    bucket = interval * 60,
    bars = []
  for (const week of starts) {
    for (let d = 0; d < 5; d++) {
      const session = week + d * D,
        close = session + 23 * H
      for (let t = session; t < close; t += bucket) {
        const end = Math.min(close, t + bucket)
        let parts = []
        for (let time = t; time < end; time += step) {
          const row = rows.get(time)
          if (row) parts.push(row)
        }
        if (!parts.length) continue
        const last = parts.at(-1)
        bars.push({
          t: parts[0].t,
          end: last.t + step,
          session,
          o: parts[0].o,
          h: Math.max(...parts.map((r) => r.h)),
          l: Math.min(...parts.map((r) => r.l)),
          c: last.c,
          partial: parts.length * step !== end - t || end - t !== bucket,
        })
      }
    }
  }
  return bars
}
export function priceModel(model, withHistory = true) {
  const idx = indexes(model.state),
    events = eventsFor(model.state, model.week, model.key)
  const known = events.filter((e) => e.t)
  const starts = Array.from(new Set(known.map((e) => e.start))).sort((a, b) => a - b)
  const crude = model.state.book[model.week]?.crude || {}
  if (!starts.length) {
    const day = crude.eiaDate || crude.apiDate
    if (day) starts.push(weekFromDate(day))
  }
  const fine = !!idx.fineFrom && !!starts.length && starts[0] + 5 * D - H > idx.fineFrom
  const basis = fine && model.basis !== "hour" ? "release" : "hour"
  const interval = !fine && model.interval < 60 ? 60 : model.interval
  const minutes = basis === "hour" && model.minutes < 60 ? 60 : model.minutes
  const source = model.priceSource
  const hasForecast = model.weeks.some((w) =>
    hasQuote(model.state.book[w]?.[model.key]?.[source + "Forecast"]),
  )
  let kind = model.outcome === "gap" && source !== "eia" ? "surprise" : model.outcome
  if (!hasForecast && kind === "surprise") kind = "actual"
  for (const event of events) event.move = reaction(idx, event, minutes, basis)
  const result = { events, starts, interval, minutes, basis, fine, source, kind, end: idx.end }
  if (!withHistory) return result
  const focus = known.find((e) => e.source === model.zoom)
  let bars = aggregate(idx, starts, interval)
  if (focus) {
    const side = Math.max(5 * H, interval * 60 * 5)
    bars = bars.filter((b) => b.end > focus.t - side && b.t < focus.t + side + minutes * 60 + H)
  }
  const comparison = compare(model, basis, minutes, source, kind)
  const alternative = basis === "release" ? "hour" : "release"
  const otherCount = fine
    ? compare(model, alternative, Math.max(60, minutes), source, kind).samples.length
    : 0
  return { ...result, bars, focus, comparison, otherCount, hasForecast }
}
