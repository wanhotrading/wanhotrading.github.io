import { $, icon, btn, seg, palette, day, short, fmt, valid, number, tone } from "./ui.js?v=6f0f1d30f2ad"

export const modes = {
  change: "Weekly change",
  surprise: "Surprise",
  gap: "EIA − API",
  level: "Stock levels",
}
const series = {
  change: { eia: "EIA", api: "API", eiaForecast: "EIA forecast" },
  surprise: { surprise: "EIA surprise", apiSurprise: "API surprise" },
  level: { level: "EIA stocks", avg: "5-year mean" },
  gap: { gap: "EIA − API" },
}
export const hiddenSeries = {
  change: new Set(["eiaForecast"]),
  surprise: new Set(),
  level: new Set(),
  gap: new Set(),
}
export function toggleSeries(mode, k) {
  const set = hiddenSeries[mode]
  if (set.has(k)) set.delete(k)
  else if (Object.keys(series[mode]).length > set.size + 1) set.add(k)
}

const round = (n) => Math.round(n * 10) / 10
const pt = ([x, y]) => round(x) + " " + round(y)
// Split lines at unavailable weeks. The curve never overshoots adjacent observations.
function runs(values, x, y) {
  const out = []
  values.forEach((v, i) => {
    if (!valid(v)) return
    if (!valid(values[i - 1])) out.push([])
    out.at(-1).push([x(i), y(v)])
  })
  return out
}
function trace(points, soft) {
  let path = "M" + pt(points[0])
  for (let i = 1; i < points.length; i++) {
    const last = points[i - 1],
      next = points[i]
    const d = (next[0] - last[0]) * 0.23
    path += soft
      ? "C" + pt([last[0] + d, last[1]]) + " " + pt([next[0] - d, next[1]]) + " " + pt(next)
      : "L" + pt(next)
  }
  return path
}
function gradient(id, color, opacity) {
  return (
    '<linearGradient id="' +
    id +
    '" x1="0" x2="0" y1="0" y2="1"><stop stop-color="' +
    color +
    '" stop-opacity="' +
    opacity +
    '"/><stop offset="1" stop-color="' +
    color +
    '" stop-opacity="0"/></linearGradient>'
  )
}
export function spark(id, values, color) {
  const present = values.filter(valid)
  if (present.length < 3) return ""
  const min = Math.min(...present),
    max = Math.max(...present)
  const x = (i) => 2 + (96 * i) / (values.length - 1),
    y = (v) => (max === min ? 20 : 4 + (31 * (max - v)) / (max - min))
  const shape = runs(values, x, y)
    .map((points) => {
      const line = trace(points, true)
      return (
        '<path d="' +
        line +
        "V42H" +
        round(points[0][0]) +
        'Z" fill="url(#' +
        id +
        ')"/><path d="' +
        line +
        '" fill="none" stroke="' +
        color +
        '" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"/>'
      )
    })
    .join("")
  return (
    '<svg viewBox="0 0 100 42" class="spark" aria-hidden="true"><defs>' +
    gradient(id, color, 0.24) +
    "</defs>" +
    shape +
    "</svg>"
  )
}
export function chartPanel({ mode, period, kind, expanded }) {
  const bars = mode === "gap" || (mode !== "level" && kind === "bar")
  const type =
    mode === "level" || mode === "gap"
      ? ""
      : '<div class="seg kind" role="group" aria-label="Chart style">' +
        ["line", "bar"]
          .map(
            (k) =>
              '<button aria-label="' +
              (k === "line" ? "Line chart" : "Bar chart") +
              '" title="' +
              (k === "line" ? "Line chart" : "Bar chart") +
              '" data-kind="' +
              k +
              '" aria-pressed="' +
              (k === kind) +
              '">' +
              icon(k === "line" ? "line" : "bars") +
              "</button>",
          )
          .join("") +
        "</div>"
  const legend =
    mode === "gap"
      ? '<span class="positive"><i></i>EIA above API</span><span class="negative"><i></i>EIA below API</span>'
      : Object.entries(series[mode])
          .map(([k, label]) => {
            const dash = k === "avg" || k === "eiaForecast"
            return (
              '<button data-series="' +
              k +
              '" style="--c:' +
              palette[k] +
              '" aria-pressed="' +
              !hiddenSeries[mode].has(k) +
              '" title="Toggle ' +
              label +
              '"><i class="' +
              (dash ? "dash" : bars ? "block" : "") +
              '"></i>' +
              label +
              "</button>"
            )
          })
          .join("")
  return (
    '<section class="panel plot' +
    (expanded ? " expanded" : "") +
    '" aria-label="Inventory trend">' +
    '<div class="row plot-head"><h2>Inventory trend</h2><div class="actions time-controls">' +
    seg("period", { 13: "13W", 26: "26W", 52: "1Y", 104: "2Y" }, period, "Time range") +
    btn(
      "expand",
      icon(expanded ? "compress" : "expand"),
      "icon-button",
      expanded ? "Exit expanded chart" : "Expand chart",
    ) +
    "</div></div>" +
    '<div class="row chart-controls">' +
    seg("mode", modes, mode, "Chart data") +
    "</div>" +
    type +
    '<div class="row legend-wrap"><div id="legend">' +
    legend +
    "</div><small>Million barrels</small>" +
    "</div>" +
    '<div class="graph" tabindex="0" role="group" aria-label="Weekly inventory chart in million barrels. Use arrow keys to inspect a week and Enter to select it."></div>' +
    '<div class="chartfoot"><span id="summary"></span><button class="icon-button" data-action="method" aria-label="Chart methodology" title="How to read this chart">' +
    icon("info") +
    "</button></div></section>"
  )
}
// Choose a readable scale even for a single observation, a flat series or only draws.
function scale(values, levels, height) {
  let lo = Math.min(...values),
    hi = Math.max(...values)
  if (!levels) {
    lo = Math.min(0, lo)
    hi = Math.max(0, hi)
  }
  if (hi === lo) {
    const p = Math.max(0.1, Math.abs(hi) * 0.005)
    lo -= p
    hi += p
  }
  const rough = (hi - lo) / (height > 400 ? 7 : 5.7)
  const mag = 10 ** Math.floor(Math.log10(rough))
  const step = mag * ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * mag >= rough) ?? 10)
  const min = Math.floor(lo / step) * step,
    max = Math.ceil(hi / step) * step
  return { min, max, step }
}
function summary(rows, mode) {
  const pairs = rows.filter((r) => valid(r.gap))
  const matched = pairs.filter((r) => Math.sign(r.api) === Math.sign(r.eia)).length
  if (mode === "level") {
    const count = rows.filter((r) => valid(r.avg)).length
    return (
      "EIA ending stocks" +
      (count ? " · Seasonal mean from five prior years" : " · Five-year mean unavailable")
    )
  }
  if (mode === "surprise") {
    const vals = rows.map((r) => r.surprise).filter(valid)
    return vals.length
      ? "<b>" + vals.filter((v) => v > 0).length + " of " + vals.length + "</b> EIA changes above forecast"
      : "No EIA forecasts in this period"
  }
  if (!pairs.length) return "No matched releases in this period"
  if (mode === "gap") {
    const meanGap = pairs.reduce((sum, r) => sum + r.gap, 0) / pairs.length
    return (
      "<b>" +
      number(meanGap) +
      "M</b> average spread <i></i> " +
      pairs.length +
      " matched " +
      (pairs.length === 1 ? "week" : "weeks")
    )
  }
  return (
    "<b>" +
    Math.round((matched * 100) / pairs.length) +
    "%</b> direction agreement <i></i> " +
    pairs.length +
    " matched " +
    (pairs.length === 1 ? "week" : "weeks")
  )
}
export function drawChart({ dates, rows, mode, period, kind, choose, animate = false }) {
  const el = $(".graph")
  if (!el || el.clientWidth < 80) return
  const columns = series[mode],
    keys = Object.keys(columns).filter((k) => !hiddenSeries[mode].has(k))
  const levels = mode === "level",
    bars = mode === "gap" || (!levels && kind === "bar")
  const values = rows.flatMap((r) => keys.map((k) => r[k])).filter(valid)
  $("#summary").innerHTML = summary(rows, mode)
  el.onpointermove = el.onpointerdown = el.onclick = el.onpointerleave = el.onblur = el.onkeydown = null
  if (!values.length) {
    el.innerHTML =
      '<div class="empty">' +
      icon("chart") +
      "<b>No data for this selection</b><span>Try a different series, week or time range.</span></div>"
    return
  }
  const width = el.clientWidth,
    height = el.clientHeight
  const { min, max, step } = scale(values, levels, height)
  const ticks = []
  for (let i = 0; i < 14 && min + i * step <= max + 0.01 * step; i++)
    ticks.push(+(min + i * step).toFixed(4))
  const labels = ticks.map((v) => String(v).replace("-", "−"))
  const left = Math.max(26, Math.max(...labels.map((l) => l.length)) * 7.1 + 11),
    right = width - 9,
    top = 11,
    bottom = height - 32
  const stride = (right - left) / (bars ? rows.length : Math.max(1, rows.length - 1))
  const x = (i) => round(rows.length === 1 ? (left + right) / 2 : left + (bars ? i + 0.5 : i) * stride)
  const y = (v) => round(bottom - ((v - min) * (bottom - top)) / (max - min || 1))
  let grid = "",
    shapes = "",
    defs = "",
    areas = "",
    ends = ""
  ticks.forEach((v, i) => {
    grid +=
      '<text x="' +
      (left - 10) +
      '" y="' +
      (y(v) + 4) +
      '" text-anchor="end">' +
      labels[i] +
      '</text><path d="M' +
      left +
      " " +
      y(v) +
      "H" +
      right +
      '" class="' +
      (v === 0 ? "zero" : "rule") +
      '"/>'
  })
  const n = Math.min(dates.length, Math.max(2, Math.floor((right - left) / (width < 450 ? 70 : 94)) + 1))
  for (let j = 0; j < n; j++) {
    const i = n === 1 ? 0 : Math.round((j * (dates.length - 1)) / (n - 1))
    const label = period > 52 ? fmt(dates[i], { month: "short", year: "2-digit" }) : short(dates[i])
    grid +=
      '<text x="' +
      (j === 0 ? left : j === n - 1 ? right : x(i)) +
      '" y="' +
      (height - 5) +
      '" text-anchor="' +
      (j === 0 ? "start" : j === n - 1 ? "end" : "middle") +
      '">' +
      label +
      "</text>"
  }
  const solid = keys.filter((k) => k !== "eiaForecast" && k !== "avg")
  const bw = Math.min(30, (stride * 0.76) / Math.max(1, solid.length))
  for (const k of [...keys].reverse()) {
    const color = palette[k],
      dash = k === "avg" || k === "eiaForecast"
    if (bars && !dash) {
      const j = solid.indexOf(k),
        pad = Math.min(bw * 0.12, 2.5)
      rows.forEach((r, i) => {
        const v = r[k]
        if (!valid(v)) return
        const fill = k === "gap" ? palette[tone(v) || "neutral"] : color
        shapes +=
          '<rect x="' +
          round(x(i) + (j - solid.length / 2) * bw + pad / 2) +
          '" y="' +
          Math.min(y(v), y(0)) +
          '" width="' +
          round(bw - pad) +
          '" height="' +
          Math.max(1, round(Math.abs(y(v) - y(0)))) +
          '" fill="' +
          fill +
          '" rx="' +
          round(Math.min(2, bw * 0.13)) +
          '"/>'
      })
      continue
    }
    const id = "shade-" + k
    if (!dash) defs += gradient(id, color, levels ? 0.22 : 0.145)
    for (const points of runs(
      rows.map((r) => r[k]),
      x,
      y,
    )) {
      const line = trace(points, stride >= 17)
      if (!dash)
        areas += '<path d="' + line + "V" + bottom + "H" + points[0][0] + 'Z" fill="url(#' + id + ')"/>'
      shapes +=
        '<path d="' +
        line +
        '" fill="none" stroke="' +
        color +
        '" stroke-width="' +
        (dash ? 1.55 : stride >= 10 ? 2.35 : 1.65) +
        '" stroke-linecap="round" stroke-linejoin="round" ' +
        (dash ? 'stroke-dasharray="4 5"' : "") +
        "/>"
      const [cx, cy] = points.at(-1)
      if (points.length === 1 || (cx === x(rows.length - 1) && !dash)) {
        ends +=
          '<circle cx="' +
          cx +
          '" cy="' +
          cy +
          '" r="7" fill="' +
          color +
          '" opacity=".17"/><circle cx="' +
          cx +
          '" cy="' +
          cy +
          '" r="3.8" stroke="#0a0a0a" stroke-width="1.4" fill="' +
          color +
          '"/>'
      }
    }
  }
  el.innerHTML =
    '<svg aria-hidden="true"><defs>' +
    defs +
    "</defs>" +
    grid +
    '<g class="' +
    (animate ? "trace" : "") +
    '">' +
    areas +
    shapes +
    ends +
    '</g><g class="guide"></g></svg><div class="tip" role="status" hidden></div>'
  const tip = el.lastChild,
    guide = el.querySelector(".guide")
  let index = dates.length - 1,
    touched = false
  function inspect(i) {
    index = Math.min(dates.length - 1, Math.max(0, i))
    const cx = x(index),
      r = rows[index]
    const dots = keys
      .filter((k) => valid(r[k]) && (!bars || k === "eiaForecast"))
      .map(
        (k) =>
          '<circle cx="' +
          cx +
          '" cy="' +
          y(r[k]) +
          '" r="4.3" fill="' +
          palette[k] +
          '" stroke="#101010" stroke-width="1.7"/>',
      )
      .join("")
    guide.innerHTML =
      '<path d="M' + cx + " 1V" + bottom + '" stroke="#a0a0a5" stroke-dasharray="3 4"/>' + dots
    tip.innerHTML =
      "<b>" +
      day(dates[index]) +
      "</b>" +
      keys
        .map(
          (k) =>
            '<div class="row"><span><i style="background:' +
            (k === "gap" ? palette[tone(r[k]) || "neutral"] : palette[k]) +
            '"></i>' +
            columns[k] +
            "</span><strong>" +
            number(r[k], !levels) +
            "</strong></div>",
        )
        .join("") +
      "<small>" +
      (touched ? "Tap again to open week" : "Select to open week") +
      "</small>"
    tip.hidden = false
    tip.style.left =
      Math.min(width - tip.offsetWidth, Math.max(0, cx + (cx > width * 0.5 ? -tip.offsetWidth - 14 : 14))) +
      "px"
  }
  const at = (e) =>
    Math.min(
      dates.length - 1,
      Math.max(
        0,
        Math.round((e.clientX - el.getBoundingClientRect().left - left) / stride - (bars ? 0.5 : 0)),
      ),
    )
  function clear() {
    tip.hidden = true
    guide.innerHTML = ""
    touched = false
  }
  el.onpointermove = (e) => {
    if (e.pointerType === "mouse") {
      touched = false
      inspect(at(e))
    }
  }
  el.onpointerdown = (e) => {
    if (e.pointerType !== "mouse") touched = true
  }
  el.onclick = (e) => {
    const target = at(e)
    if (touched && (tip.hidden || target !== index)) {
      inspect(target)
      return
    }
    choose(dates[target])
  }
  el.onpointerleave = () => {
    if (!touched) clear()
  }
  el.onblur = clear
  el.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      choose(dates[index])
      return
    }
    if (e.key === "Escape") {
      clear()
      return
    }
    const moves = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: dates.length - 1 }
    if (Object.hasOwn(moves, e.key)) {
      e.preventDefault()
      inspect(moves[e.key])
    }
  }
}
