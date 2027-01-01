import { $, day, fmt, number, tone, palette, short } from "./ui.js?v=89c650ff58b2"
import { pct, quote, clock, categories } from "./price.js?v=89c650ff58b2"
import { median } from "./price-data.js?v=89c650ff58b2"

const muted = "#aaaab2",
  axis = "#424248",
  grid = "#252528",
  light = "#f2f2f4"
const color = (v) => (v > 0 ? palette.positive : v < 0 ? palette.negative : palette.neutral)
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const line = (x1, y1, x2, y2, stroke = grid, props = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${props}/>`
const rect = (x, y, w, h, fill, rx = 0, props = "") =>
  `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${rx}" fill="${fill}" ${props}/>`
const label = (x, y, value, anchor = "middle", fill = muted, props = "") =>
  `<text x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}" ${props}>${value}</text>`
const circle = (x, y, r, fill, props = "") =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${props}/>`
const svg = (w, h, body) =>
  `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`
const arrowKeys = ["ArrowRight", "ArrowLeft", "Home", "End"]
function arrow(e, current, total) {
  return clamp(
    e.key === "End" ? total - 1 : e.key === "Home" ? 0 : current + (e.key === "ArrowRight" ? 1 : -1),
    0,
    total - 1,
  )
}
function pointer(el, e) {
  const r = el.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}
function scale(min, max, slots, unit = 0.0001) {
  const target = Math.max(unit, (max - min) / slots)
  const mag = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 2.5, 5, 10].find((n) => n * mag >= target) * mag
  const start = Math.floor(min / step),
    end = Math.ceil(max / step)
  const ticks = Array.from({ length: end - start + 1 }, (_, i) =>
    Number(((start + i) * step).toPrecision(9)),
  )
  return { min: start * step, max: end * step, ticks }
}
function ohlc(b) {
  const date = fmt(b.t * 1000, { weekday: "short", month: "short", day: "numeric" })
  return `<span>${date} · ${clock(b.t)}–${clock(b.end)} ET${b.partial ? " *" : ""}</span>
  <span class="bar-values ${tone(b.c - b.o)}">${["o", "h", "l", "c"].map((k) => `<span><b>${k.toUpperCase()}</b>${quote(b[k])}</span>`).join("")}</span>`
}
function drawCandles(el, p) {
  const w = el.clientWidth,
    h = el.clientHeight,
    bars = p.bars
  if (!bars.length || w < 80 || h < 60) return
  const compact = w < 500,
    top = 36,
    bottom = h - 29,
    left = 3,
    right = w - (compact ? 47 : 55)
  const stride = (right - left) / bars.length,
    x = (i) => left + (i + 0.5) * stride
  const low = Math.min(...bars.map((b) => b.l)),
    high = Math.max(...bars.map((b) => b.h))
  const margin = Math.max(2, (high - low) * 0.055)
  const range = scale(low - margin, high + margin, Math.max(4, Math.floor((bottom - top) / 40)), 1)
  // Keep the grid on round prices without rounding away chart height.
  range.min = low - margin
  range.max = high + margin
  range.ticks = range.ticks.filter((v) => v >= range.min && v <= range.max)
  const y = (v) => top + ((range.max - v) / (range.max - range.min)) * (bottom - top)
  const pos = (ts, asEnd = false) => {
    if (ts === bars.at(-1).end) return right
    const index = bars.findIndex((b) => (asEnd ? b.t < ts && ts <= b.end : b.t <= ts && ts < b.end))
    if (index === -1) {
      // Compress the known maintenance break onto the reopening boundary.
      const next = bars.findIndex((b) => b.t === b.session && ts >= b.t - 3600 && ts < b.t)
      return next >= 0 ? left + stride * next : null
    }
    const b = bars[index]
    return left + stride * (index + (ts - b.t) / (b.end - b.t))
  }
  let body = "",
    flags = "",
    candles = "",
    cursor = ""
  const last = bars.at(-1),
    priceY = y(last.c)
  for (const v of range.ticks) {
    body += line(left, y(v), right, y(v))
    if (Math.abs(priceY - y(v)) > 19) body += label(w - 4, y(v) + 4, quote(v), "end")
  }
  const sessions = []
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    if (!i || b.session !== bars[i - 1].session) {
      sessions.push({ at: i, session: b.session })
      if (i) body += line(x(i - 0.5), top, x(i - 0.5), bottom, "#38383d", 'stroke-dasharray="2 5"')
    }
    const cx = x(i),
      c = color(b.c - b.o),
      width = clamp(stride * 0.68, Math.min(1, stride), 21)
    const hi = y(Math.max(b.c, b.o)),
      lo = y(Math.min(b.c, b.o))
    candles += line(cx, y(b.h), cx, y(b.l), c, `stroke-width="${clamp(stride * 0.17, 0.75, 1.45)}"`)
    candles += rect(cx - width / 2, hi, width, Math.max(1.2, lo - hi), c, Math.min(1, width * 0.16))
  }
  if (!p.focus && sessions.length > 1) {
    const strideDay = Math.ceil((sessions.length * (compact ? 35 : 63)) / (right - left))
    sessions.forEach(({ at, session }, i) => {
      if (i % strideDay) return
      const end = sessions[i + 1]?.at ?? bars.length
      const date = (session + 12 * 3600) * 1000
      const text = compact
        ? fmt(date, { weekday: "short" })
        : fmt(date, { weekday: "short" }) + " " + fmt(date, { day: "numeric" })
      const pos = clamp(
        left + (stride * (at + end)) / 2,
        left + (compact ? 11 : 20),
        right - (compact ? 11 : 20),
      )
      body += label(pos, h - 7, text)
    })
  } else {
    const step = Math.max(1, Math.ceil(64 / stride))
    for (let i = 0; i < bars.length; i += step)
      if (x(i) < right - 11) body += label(Math.max(left + 18, x(i)), h - 7, clock(bars[i].t))
  }
  const lastColor = color(last.c - last.o)
  body += line(left, priceY, right, priceY, lastColor, 'stroke-dasharray="3 4" opacity=".45"')
  flags +=
    rect(right + 2, priceY - 10, w - right - 2, 20, lastColor, 4) +
    label((right + w) / 2 + 1, priceY + 4, quote(last.c), "middle", "#070808", 'font-weight="620"')
  const markers = p.events
    .map((e) => ({ e, x: e.t ? pos(e.t) : null }))
    .filter((m) => m.x !== null)
    .sort((a, b) => a.x - b.x)
  for (const [i, mark] of markers.entries()) {
    const { e, x: cx } = mark
    const c = palette[e.source],
      m = e.move
    if (m) {
      const start = pos(m.start),
        end = pos(m.end, true)
      if (start !== null && end !== null) {
        body += rect(start, top, Math.max(2, end - start), bottom - top, c, 0, 'opacity=".105"')
        body += line(end, top, end, bottom, c, 'stroke-dasharray="2 4" opacity=".43"')
        const pts = m.path.map((pt, i) => [i ? pos(pt.t, true) : start, y(pt.value)])
        if (pts.every(([a]) => a !== null))
          flags += `<polyline points="${pts.join(" ")}" stroke="${light}" stroke-width="1.35" stroke-linejoin="round" fill="none" opacity=".92"/>`
        for (const [a, b] of [
          [start, y(m.from)],
          [end, y(m.to)],
        ])
          flags += circle(a, b, 2.5, light, 'stroke="#131314"')
      }
    }
    flags += line(cx, 27, cx, bottom, c, 'stroke-dasharray="4 4" opacity=".85"')
    const tiny = compact || (markers.length > 1 && Math.abs(markers[0].x - markers[1].x) < 90)
    const width = tiny ? 37 : 82
    let fx = clamp(cx, left + width / 2, right - width / 2)
    if (markers.length === 2 && Math.abs(markers[0].x - markers[1].x) < width + 4) {
      const mid = clamp((markers[0].x + markers[1].x) / 2, left + width + 2, right - width - 2)
      fx = mid + (i ? 1 : -1) * (width / 2 + 2)
    }
    flags +=
      rect(fx - width / 2, 3, width, 23, c, 6, 'opacity=".14"') +
      label(
        fx,
        18,
        e.source.toUpperCase() + (tiny ? "" : " " + clock(e.t)),
        "middle",
        e.source === "api" ? "#ff6681" : "#39e2aa",
        'font-weight="620"',
      )
  }
  cursor = '<g class="price-cursor"></g>'
  el.innerHTML = svg(w, h, body + `<g class="bars">${candles}</g>` + flags + cursor)
  const detail = $("#candle-readout"),
    hover = el.querySelector(".price-cursor")
  let selected = bars.length - 1
  function inspect(i, show = true) {
    selected = clamp(i, 0, bars.length - 1)
    const b = bars[selected],
      cx = x(selected),
      cy = y(b.c)
    detail.innerHTML = ohlc(b)
    hover.innerHTML = show
      ? line(cx, top, cx, bottom, "#bcbcc5", 'stroke-dasharray="3 3"') +
        line(left, cy, right, cy, "#8e8e98", 'stroke-dasharray="3 3"') +
        circle(cx, cy, 3.5, color(b.c - b.o), 'stroke="#fff"') +
        rect(right + 2, cy - 10, w - right - 2, 20, light, 4) +
        label((right + w) / 2 + 1, cy + 4, quote(b.c), "middle", "#070808")
      : ""
  }
  inspect(selected, false)
  el.onpointermove = el.onpointerdown = (e) => inspect(Math.floor((pointer(el, e)[0] - left) / stride))
  el.onpointerleave = (e) => {
    if (e.pointerType === "mouse") inspect(bars.length - 1, false)
  }
  el.onblur = () => inspect(bars.length - 1, false)
  el.onkeydown = (e) => {
    if (!arrowKeys.includes(e.key)) return
    e.preventDefault()
    inspect(arrow(e, selected, bars.length))
    $("#announcement").textContent = detail.innerText
  }
}

function studyAxes(el, xs, ys, xAxis, elapsed) {
  const w = el.clientWidth,
    h = el.clientHeight,
    compact = w < 440
  const top = 27,
    left = compact ? 45 : 57,
    right = w - (compact ? 13 : 21),
    bottom = h - 45
  const xmin = Math.min(0, ...xs),
    xmax = Math.max(0, ...xs),
    ymin = Math.min(0, ...ys),
    ymax = Math.max(0, ...ys)
  const dx = Math.max(0.01, (xmax - xmin) * 0.04),
    dy = Math.max(0.005, (ymax - ymin) * 0.06)
  const rx = elapsed
    ? {
        min: 0,
        max: xmax,
        ticks: xs.filter(
          (v, i) =>
            i === 0 ||
            v === xmax ||
            (i % Math.ceil((xs.length - 1) / (compact ? 3 : 6)) === 0 &&
              i < xs.length - 1 - (xs.length - 1) * 0.1),
        ),
      }
    : scale(xmin - dx, xmax + dx, compact ? 4 : 7)
  const ry = scale(ymin - dy, ymax + dy, 5)
  const x = (v) => left + ((v - rx.min) / (rx.max - rx.min)) * (right - left)
  const y = (v) => top + ((ry.max - v) / (ry.max - ry.min)) * (bottom - top)
  let body =
    label(0, 12, "WTI return (%)", "start", muted, 'class="axis-name"') +
    label((left + right) / 2, h - 3, xAxis, "middle", muted, 'class="axis-name"')
  for (const v of rx.ticks) {
    const display = elapsed ? (v ? (v % 60 ? v + "m" : v / 60 + "h") : "0") : String(v).replace("-", "−")
    body +=
      line(x(v), top, x(v), bottom, v === 0 ? axis : grid) +
      label(Math.min(w - 13, x(v)), bottom + 18, display)
  }
  for (const v of ry.ticks) {
    body +=
      line(left, y(v), right, y(v), v === 0 ? axis : grid) +
      label(left - 8, y(v) + 4, pct(v).slice(0, -1), "end")
  }
  return { body, x, y, top, bottom, left, right, w, h }
}
function drawScatter(el, model, p, choose) {
  const { samples } = p.comparison
  const { x, y, w, h, body, top, bottom, left, right } = studyAxes(
    el,
    samples.map((s) => s.x),
    samples.map((s) => s.y),
    categories[p.kind] + " (million barrels)",
    false,
  )
  const points = samples.map((s) => ({ x: x(s.x), y: y(s.y), s }))
  const picked = points.findIndex((pt) => pt.s.w === model.week)
  const ring = (pt, c, r) => circle(pt.x, pt.y, r, "none", `stroke="${c}" stroke-width="1.4"`)
  const dots = points
    .map((pt) =>
      circle(
        pt.x,
        pt.y,
        w < 460 ? 4.3 : 5,
        color(pt.s.y),
        'fill-opacity=".88" stroke="#0b0b0b" stroke-width="1.1"',
      ),
    )
    .join("")
  el.innerHTML = svg(
    w,
    h,
    body + dots + (picked >= 0 ? ring(points[picked], light, 8) : "") + '<g class="event-cursor"></g>',
  )
  const detail = $("#study-readout"),
    marker = el.querySelector(".event-cursor")
  let active = picked,
    tapped = -1
  function inspect(i) {
    active = i
    if (i < 0) {
      marker.innerHTML = ""
      detail.innerHTML = "<span>Inspect a dot to see its release date, outcome and return.</span>"
      return
    }
    const pt = points[i],
      s = pt.s
    marker.innerHTML =
      line(left, pt.y, right, pt.y, "#77777f", 'stroke-dasharray="3 4"') +
      line(pt.x, top, pt.x, bottom, "#77777f", 'stroke-dasharray="3 4"') +
      ring(pt, light, 8) +
      circle(pt.x, pt.y, 5, color(s.y), 'stroke="#080808"')
    detail.innerHTML = `<button class="link" data-week="${s.w}">${day(s.event.at)}</button>
      <span>${number(s.x)}M</span><strong class="${tone(s.y)}">${pct(s.y)}</strong>
      <span class="detail-prices">$${quote(s.move.from)} → $${quote(s.move.to)}</span>`
  }
  function nearest(e) {
    const [mx, my] = pointer(el, e)
    let distance = e.pointerType === "touch" ? 24 : 17,
      index = -1
    points.forEach((pt, i) => {
      const d = Math.hypot(mx - pt.x, my - pt.y)
      if (d < distance) {
        distance = d
        index = i
      }
    })
    return index
  }
  inspect(picked)
  el.onpointermove = (e) => {
    const i = nearest(e)
    el.style.cursor = i < 0 ? "crosshair" : "pointer"
    if (i >= 0 && i !== active) inspect(i)
  }
  el.onpointerdown = (e) => {
    const i = nearest(e)
    if (i >= 0) inspect(i)
  }
  el.onclick = (e) => {
    const i = nearest(e)
    if (i >= 0 && (e.pointerType !== "touch" || i === tapped)) choose(points[i].s.w)
    tapped = i
  }
  el.onkeydown = (e) => {
    if (e.key === "Enter" && active >= 0) {
      e.preventDefault()
      choose(points[active].s.w)
    }
    if (!arrowKeys.includes(e.key)) return
    e.preventDefault()
    inspect(arrow(e, active, points.length))
  }
}
function drawPaths(el, model, p) {
  const { samples, groups } = p.comparison
  const mins = samples[0].move.path.map((_, i) => i * (p.basis === "release" ? 15 : 60))
  const selected = samples.find((s) => s.w === model.week)
  const data = groups
    .filter((g) => g.n)
    .map((g) => ({
      label: g.label,
      dash: g.sign === 1 ? "" : g.sign === -1 ? "7 4" : "2 4",
      color: g.sign === 1 ? light : "#b1b1be",
      values: mins.map((_, i) => median(g.subset.map((v) => v.move.path[i].pct))),
    }))
  if (selected)
    data.push({
      label: short(selected.event.at),
      color: color(selected.y),
      dash: "",
      values: selected.move.path.map((pt) => pt.pct),
    })
  plotPaths(el, mins, data, false)
}
function drawOverlay(el, p) {
  const mins = p.events[0].move.path.map((_, i) => i * (p.basis === "release" ? 15 : 60))
  const data = p.events.map((e) => ({
    label: e.source.toUpperCase(),
    color: palette[e.source],
    dash: e.source === "api" ? "6 4" : "",
    values: e.move.path.map((pt) => pt.pct),
    path: e.move.path,
  }))
  plotPaths(el, mins, data, true)
}
function plotPaths(el, mins, data, overlay) {
  const { body, x, y, w, h, top, bottom, left, right } = studyAxes(
    el,
    mins,
    data.flatMap((g) => g.values),
    "Trading time elapsed",
    true,
  )
  const paths = data
    .map((g) => {
      const pts = g.values.map((v, i) => [x(mins[i]), y(v)])
      const markers = overlay
        ? pts
            .map(([cx, cy]) =>
              circle(cx, cy, mins.length <= 8 ? 3.5 : 2.4, g.color, 'stroke="#101011" stroke-width="1"'),
            )
            .join("")
        : ""
      return `<polyline points="${pts.join(" ")}" fill="none" stroke="${g.color}" stroke-width="2.1" stroke-dasharray="${g.dash}" stroke-linejoin="round"/>${markers}`
    })
    .join("")
  el.innerHTML = svg(w, h, body + paths + '<g class="event-cursor"></g>')
  const detail = $(overlay ? "#overlay-readout" : "#study-readout"),
    marker = el.querySelector(".event-cursor")
  let active = mins.length - 1
  function inspect(i) {
    active = clamp(i, 0, mins.length - 1)
    const cx = x(mins[active])
    marker.innerHTML =
      line(cx, top, cx, bottom, "#85858a", 'stroke-dasharray="2 4"') +
      data.map((g) => circle(cx, y(g.values[active]), 3.6, g.color, 'stroke="#080808"')).join("")
    detail.innerHTML =
      `<b>+${mins[active]}m</b>` +
      data
        .map((g) => {
          const price = overlay
            ? `<small>$${quote(g.path[active].value)} · ${clock(g.path[active].t)} ET</small>`
            : ""
          return `<span class="path-key" style="color:${overlay && g.label === "API" ? "var(--red)" : g.color}"><svg width="21" height="8" aria-hidden="true">${line(0, 4, 21, 4, g.color, `stroke-width="2" stroke-dasharray="${g.dash}"`)}</svg>${g.label} ${pct(g.values[active])}${price}</span>`
        })
        .join("")
  }
  inspect(active)
  el.onpointermove = el.onpointerdown = (e) =>
    inspect(Math.round(((pointer(el, e)[0] - left) / (right - left)) * (mins.length - 1)))
  el.onpointerleave = (e) => {
    if (e.pointerType === "mouse") inspect(mins.length - 1)
  }
  el.onkeydown = (e) => {
    if (!arrowKeys.includes(e.key)) return
    e.preventDefault()
    inspect(arrow(e, active, mins.length))
    if (overlay) $("#announcement").textContent = detail.innerText
  }
}
export function mountPrices(model, p, choose) {
  const draw = (el) => {
    if (!el.isConnected || el.clientWidth < 80 || el.clientHeight < 80) return
    if (el.id === "candles") drawCandles(el, p)
    else if (el.id === "overlay") drawOverlay(el, p)
    else if (model.study === "scatter") drawScatter(el, model, p, choose)
    else drawPaths(el, model, p)
  }
  const resize = new ResizeObserver((entries) => entries.forEach(({ target }) => draw(target)))
  document.querySelectorAll(".price-graph").forEach((el) => resize.observe(el))
  return () => resize.disconnect()
}
