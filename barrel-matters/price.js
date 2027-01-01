import { icon, btn, number, valid, day, short, fmt, title, seg, link, WTI, tone, names } from "./ui.js?v=89c650ff58b2"
import { windows, durations, priceModel, thresholds } from "./price-data.js?v=89c650ff58b2"

export const pct = (v) => (valid(v) ? (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%" : "—")
export const quote = (cents) => (valid(cents) ? (cents / 100).toFixed(2) : "—")
export const money = (cents) =>
  valid(cents) ? (cents < 0 ? "−" : cents > 0 ? "+" : "") + "$" + quote(Math.abs(cents)) : "—"
export const clock = (t) => fmt(t * 1000, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const at = (t) => short(t * 1000) + " · " + clock(t) + " ET"
const count = (n) => n + " " + (n === 1 ? "report" : "reports")
export const categories = { surprise: "Actual − forecast", actual: "Inventory change", gap: "EIA − API" }
const basisChoices = { release: "At release", hour: "First full hour" }
const styleMove = (m) =>
  m ? `<strong class="${tone(m.change)}">${pct(m.pct)}</strong>` : "<strong>—</strong>"

export function priceStrip(model) {
  const p = priceModel(model, false)
  const params = new URLSearchParams()
  if (model.selected) params.set("week", model.week)
  if (model.key !== "crude") params.set("product", model.key)
  const href = "#price" + (params.size ? "?" + params : "")
  return `<a class="price-strip panel" href="${href.replaceAll("&", "&amp;")}">
    <span class="ps-lead">${icon("candles")} WTI price action <small>${windows[p.minutes]} · ${p.basis === "release" ? "from release" : "hourly archive"}</small></span>
    ${p.events.map((e) => `<span class="ps-quote">After ${e.source.toUpperCase()} ${styleMove(e.move)}${e.move ? `<small>${money(e.move.change)}</small>` : ""}</span>`).join("")}
    <span class="ps-link">View chart ${icon("right")}</span></a>`
}

function picker(id, label, choices, current, disabled = []) {
  const options = Object.entries(choices)
    .map(
      ([k, v]) =>
        `<option value="${k}" ${String(current) === k ? "selected" : ""} ${disabled.includes(k) ? "disabled" : ""}>${v}</option>`,
    )
    .join("")
  return `<label class="price-picker"><span>${label}</span><span><select id="pick-${id}" data-price="${id}" aria-label="${label}">${options}</select>${icon("chevron")}</span></label>`
}
function pathSpark(move, p) {
  const scale = Math.max(
    0.001,
    ...p.events.flatMap((e) => e.move?.path.map((pt) => Math.abs(pt.pct)) || []),
  )
  const points = move.path.map((pt, i) => [
    3 + (90 * i) / (move.path.length - 1),
    19 - (15 * pt.pct) / scale,
  ])
  const last = points.at(-1)
  return `<svg aria-hidden="true" class="reaction-spark ${tone(move.change)}" viewBox="0 0 96 38">
    <path d="M2 19h92" stroke="#55555c" stroke-dasharray="3 3"/>
    <polyline points="${points.join(" ")}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="2.6" fill="currentColor"/></svg>`
}
function reason(event, p) {
  if (!event.published) return "No published figure for this week."
  if (!valid(event.actual)) return "No public figure for this product."
  if (!event.t) return "Release time unavailable."
  if (p.basis === "release" && event.t % 900) return "Off the 15m grid. Try First full hour."
  if (p.end && event.t + p.minutes * 60 > p.end) return "Waiting for the full price window."
  return p.basis === "release"
    ? "Incomplete price window. Try First full hour."
    : "Incomplete hourly price window."
}
function reactionCard(event, p) {
  const m = event.move,
    src = event.source,
    active = p.focus === event
  const initial = event.t ? at(event.t) : "Time unavailable"
  const detail = m
    ? `<span class="move-block"><span>
    <span class="move-amount">${styleMove(m)} <span class="${tone(m.change)}">${money(m.change)}</span></span>
    <span class="move-prices">$${quote(m.from)} <span>→</span> $${quote(m.to)}</span>
    </span>${pathSpark(m, p)}</span>
    <span class="move-clock">${windows[p.minutes]} traded <span>·</span> ${clock(m.start)}–${clock(m.end)} ET${m.end - m.start > p.minutes * 60 ? " · 1h pause" : ""}</span>`
    : `<span class="price-missing">${reason(event, p)}</span>`
  const figures = [
    ["Actual", event.actual],
    ["Forecast", event.forecast],
    ["Surprise", event.surprise],
  ]
  return `<button id="reaction-${src}" class="panel reaction" data-zoom="${active ? "week" : src}" aria-pressed="${active}" ${event.t ? "" : "disabled"} title="${active ? "Show the full week" : "Focus on the " + src.toUpperCase() + " release"}">
    <span class="row reaction-title"><span class="report-name ${src}">${src.toUpperCase()}</span><span>${initial}</span>${icon(active ? "compress" : "target")}</span>
    <span class="event-figures">${figures.map(([k, v]) => `<span><span>${k}</span><b>${number(v)}${valid(v) ? "M" : ""}</b></span>`).join("")}</span>
    ${detail}
    </button>`
}
function chartPanel(model, p) {
  const range = p.bars.length ? short(p.bars[0].t * 1000) + " – " + short(p.bars.at(-1).end * 1000) : ""
  const zoom = { week: "Week" }
  for (const event of p.events) if (event.t) zoom[event.source] = event.source.toUpperCase()
  if (p.events.every((e) => e.move)) zoom.overlay = "Overlay"
  const overlay = model.zoom === "overlay" && zoom.overlay
  const wide = model.expanded
  const steps = Object.fromEntries(Object.entries(durations).filter(([n]) => n >= 60 || p.fine))
  const area = overlay
    ? `<div id="overlay-readout" class="overlay-readout" aria-live="off"></div>
    <div id="overlay" class="price-graph" tabindex="0" role="group" aria-label="WTI returns after API and EIA on the same scale. Inspect with left and right arrows." aria-describedby="overlay-readout"></div>`
    : p.bars.length
      ? `<div id="candle-readout" class="ohlc" aria-live="off"></div>
    <div id="candles" class="price-graph" tabindex="0" role="group" aria-label="WTI futures, ${durations[p.interval]} candles. Use left and right arrow keys to inspect each candle." aria-describedby="candle-readout"></div>`
      : `<div class="empty price-empty">${icon("candles")}<b>WTI candles unavailable</b><p>No completed bars for this release week.</p>${model.selected ? btn("latest", "Go to latest week", "btn") : ""}</div>`
  const last = p.bars.at(-1)
  const close = last ? `<b title="Last close in view">$${quote(last.c)}</b>` : ""
  const tools = overlay
    ? `<small>${windows[p.minutes]} traded · ${p.basis === "release" ? "15m" : "1h"} steps</small>`
    : seg("interval", steps, p.interval, "Candle interval")
  const caption = overlay
    ? "<span>Both moves start at 0%</span><span>Elapsed trading time</span>"
    : `<span>USD / barrel · ET${p.bars.some((b) => b.partial) ? " · * Short bar" : ""}</span><span>${p.focus ? "Release focus" : p.starts.length > 1 ? "Two release weeks" : "Release week"} · ${durations[p.interval]} candles</span>`
  return `<section class="panel candle-panel">
    <div class="row price-title"><h2>WTI crude <small>CL=F</small></h2><div class="actions">
      ${tools}
      ${btn("expand", icon(wide ? "compress" : "expand"), "icon-button", wide ? "Restore chart" : "Expand chart")}</div></div>
    <div class="row candle-toolbar"><div class="time-range">${overlay ? "<b>API vs EIA</b>" : close}<span>${range}</span></div>${seg("zoom", zoom, overlay ? "overlay" : p.focus?.source || "week", "Focus on a release")}</div>
    ${area}
    <div class="row price-foot">${caption}</div>
  </section>`
}

function groupsPanel(model, p) {
  const groups = p.comparison.groups
  const chosen = p.comparison.samples.find((s) => s.w === model.week)
  return `<div class="outcome-groups">
  <div class="row group-key"><span>Outcome</span><span>Median WTI</span></div>
  ${groups
    .map((g) => {
      const neg = g.subset.filter((s) => s.y < 0).length
      const up = g.n ? (g.positive * 100) / g.n : 0,
        down = g.n ? (neg * 100) / g.n : 0
      const here = chosen && Math.sign(chosen.x) === g.sign
      return `<div class="outcome-group">
      <div class="row"><div class="outcome-label">${g.label}${here ? '<span class="is-picked" role="img" title="Selected week" aria-label="Selected week"></span>' : ""}</div><b class="${tone(g.median)}">${pct(g.median)}</b></div>
      <div class="ratio-meter" aria-hidden="true"><span style="width:${up}%"></span><span style="width:${down}%"></span></div>
      <div class="row odds"><span>${g.n ? `<span class="positive">${Math.round(up)}% up</span> · <span class="negative">${Math.round(down)}% down</span>` : "No samples"}</span><span>${count(g.n)}</span></div>
      </div>`
    })
    .join("")}
  <div class="group-note">Same start rule and time window. Flat moves are gray. Other news and contract rolls can affect WTI.</div></div>`
}

function sampleTable(model, p) {
  const headings = [
    "Release (ET)",
    "Actual M",
    "Forecast M",
    "Surprise M",
    ...(p.source === "eia" ? ["EIA − API M"] : []),
    "Start",
    "End",
    "WTI start",
    "WTI end",
    "Change",
    "Return",
  ]
  return `<div class="tablepanel price-table"><div class="scroll"><table aria-label="Historical WTI reactions to ${p.source.toUpperCase()} releases">
    <thead><tr>${headings.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${p.comparison.samples
      .map(
        ({ event: e, move: m, w }) => `<tr data-week="${w}" class="${w === model.week ? "selected" : ""}">
    <td><button>${day(e.at)} · ${clock(e.t)}</button></td>
    <td>${number(e.actual)}</td><td>${number(e.forecast)}</td><td>${number(e.surprise)}</td>${p.source === "eia" ? `<td>${number(e.gap)}</td>` : ""}
    <td>${clock(m.start)}</td><td>${clock(m.end)}</td><td>$${quote(m.from)}</td><td>$${quote(m.to)}</td><td class="${tone(m.change)}">${money(m.change)}</td><td class="${tone(m.change)}">${pct(m.pct)}</td>
    </tr>`,
      )
      .join("")}</tbody></table></div></div>`
}
function study(model, p) {
  const choices = {
    surprise: "Surprise vs forecast",
    actual: "Build vs draw",
    ...(p.source === "eia" ? { gap: "EIA vs API" } : {}),
  }
  const { samples } = p.comparison
  const sub =
    model.study === "paths"
      ? "Median WTI return at each trading interval"
      : model.study === "scatter"
        ? "Select a dot to inspect a release"
        : "Select a release to open its week"
  const fromRelease = p.basis === "release"
  const altLabel = fromRelease ? "First full hour" : "At release"
  const altText = altLabel + " · " + count(p.otherCount)
  const switchBasis =
    p.otherCount > 0
      ? btn(
          "switch-basis",
          altText + " " + icon("right"),
          "link",
          altText +
            ". Switch the entire view to " +
            altLabel.toLowerCase() +
            (p.minutes < 60 ? " and a 1h window" : ""),
        )
      : ""
  const coverage = samples.length
    ? day(samples.at(-1).event.at) + (samples.length > 1 ? " – " + day(samples[0].event.at) : "")
    : ""
  const foot = `<div class="study-foot"><span>${fromRelease ? "At release" : "First full hour"} · ${windows[p.minutes]}${coverage ? " · " + coverage : ""}${model.minimum ? " · Absolute size ≥ " + model.minimum + "M" : ""}</span>${switchBasis}</div>`
  const top = `<div class="row study-heading"><div><h2>Report outcomes</h2><p>${names[model.key]} · ${windows[p.minutes]} WTI move · ${count(samples.length)}</p></div>
    <div class="actions">${seg("compare", { api: "API", eia: "EIA" }, p.source, "Compare report outcomes")}${picker("outcome", "Group by", choices, p.kind, p.hasForecast ? [] : ["surprise"])}${picker("minimum", "Size", thresholds, model.minimum)}</div></div>`
  const tools = `<div class="row study-tools">
    ${seg("study", { scatter: "Scatter", paths: "Median paths", table: "Table" }, model.study, "Comparison view")}
    <small>${sub}</small>
    ${samples.length ? btn("reactions", icon("download") + "<span>CSV</span>", "link", "Export reactions as CSV") : ""}
    </div>`
  let body
  if (!samples.length) {
    body = `<div class="empty price-empty">${icon("chart")}<b>No matching reactions</b><p>${model.minimum ? "Choose All sizes to remove the minimum." : p.kind === "surprise" ? "Try Build vs draw to include reports without forecasts." : "No complete WTI windows for these reports."}</p></div>`
  } else if (model.study === "table") body = sampleTable(model, p)
  else
    body = `<div class="study-grid"><div class="study-pane">
    <div id="study-chart" tabindex="0" class="price-graph" role="group" aria-label="${p.source.toUpperCase()} ${model.study === "scatter" ? "report comparison. Inspect with arrow keys and open a week with Enter." : "median price paths. Inspect intervals with arrow keys."}" aria-describedby="study-readout"></div>
    <div id="study-readout" class="study-detail" role="status"></div>
    </div>${groupsPanel(model, p)}</div>`
  return `<section class="panel study-panel">${top}${tools}${body}${foot}</section>`
}

export function pricePage(model, p, enter, dateControl, instruments) {
  const cover = model.state.wti
  const sourceStatus = cover?.hourlyOk && cover?.quarterOk ? "Delayed snapshot" : "Saved prices"
  const stamp = p.end ? at(p.end) : "Unavailable"
  const archive = p.basis === "hour"
  const note = archive
    ? "From the open of the first full hourly candle at or after release. The initial move may be missed."
    : "From the last close before publication. The 17:00–18:00 ET break pauses the trading clock."
  return `<div class="price-page">
    <div class="row intro"><div class="actions title-wrap">${title("Price action", enter)}
    ${btn("prices", icon("info"), "icon-button", "How price action is measured")}</div>${dateControl}</div>
    <div class="row tabs">${instruments}<div class="price-settings">
      ${picker("basis", "Start", basisChoices, p.basis, p.fine ? [] : ["release"])}
      ${picker("minutes", "Window", windows, p.minutes, archive ? ["15", "30"] : [])}
    </div></div>
    <div class="price-grid">${chartPanel(model, p)}
    <div class="reactions">${p.events.map((e) => reactionCard(e, p)).join("")}</div></div>
    <div class="price-context">
      <span>${icon("clock")}${!p.fine ? "Hourly archive. " : ""}${note}</span>
      <a href="#sources">${sourceStatus} · ${stamp}</a>
    </div>
    ${study(model, p)}
    <div class="price-source"><span>WTI futures · ${link(WTI, "Yahoo Finance")} · Inventory in million barrels</span>${btn("prices", "Methodology " + icon("info"), "link")}</div>
  </div>`
}

export function priceGuide() {
  return `<div class="prose"><h2 id="dialog-title">Measuring price action</h2>
  <p>Choose a reporting Friday. The chart shows the trading week when the figures were released, in New York time. For delayed reports that fall in different weeks it shows both weeks. API and EIA flags use the published calendar times. No reaction is assigned to a scheduled figure alone.</p>
  <h3>Reading the candles</h3><p>WTI is the rolling NYMEX crude oil futures series CL=F, in U.S. dollars per barrel. An emerald body closes higher, ruby closes lower and gray closes flat. Wicks show the range. Change candle size independently of the reaction window. Select a release to zoom in. The shaded area spans the measured window.</p>
  <p>Bars start at the 18:00 ET session open. The chart compresses closed hours and missing bars. An asterisk marks a shortened candle. The visible last close can differ from the more recent 15-minute series used for returns.</p>
  <h3>Overlay</h3><p>When both reactions are available, align the two start prices at 0% to compare WTI returns along the same trading clock. Ruby identifies API and emerald identifies EIA. The points show available closes, with straight lines between them. The two small charts on the cards use the same percentage scale.</p>
  <h3>At release</h3><p>We compare the last completed 15-minute close immediately before the release to the close after the selected number of trading minutes. The daily 17:00–18:00 ET pause is skipped. A 16:30 API release therefore reaches one traded hour at 18:30. The change includes the reopening gap. No tick price is inferred.</p>
  <h3>First full hour</h3><p>For longer history we start at the open of the first complete hourly bar beginning at or after publication. This excludes any earlier reaction. A 10:30 EIA release starts at 11:00. A 16:30 API release starts at 18:00. Missing intervals, incomplete windows and unverified times are excluded.</p>
  <h3>Comparing outcomes</h3><p>Each dot is one release. Horizontal position shows the selected inventory measure in million barrels. Height shows WTI’s percentage change. Surprise is actual minus forecast. Series with no forecasts start with builds and draws. EIA minus API requires an earlier API release for the same reporting week.</p>
  <p>Size filters the absolute value of the selected measure. For example, ≥ 3M includes surprises of +3M and −3M or larger in magnitude. The white ring marks the selected week when it qualifies. Median paths use the same group of complete windows at every interval. The comparison includes all matching releases in the available history.</p>
  <p>Small groups can be misleading. Other news, market conditions and futures contract changes can drive price moves. The results describe what followed publication and cannot establish cause or predict a future move.</p>
  <p>Prices are delayed snapshots from ${link(WTI, "Yahoo Finance")}. The <a href="#sources" class="link">source table</a> shows the last successful checks.</p></div>`
}

export function downloadReactions(model) {
  const p = priceModel(model)
  const columns = [
    "reporting_friday",
    "report",
    "product",
    "release_et",
    "actual_m",
    "forecast_m",
    "surprise_m",
    "eia_minus_api_m",
    "start_rule",
    "traded_minutes",
    "start_utc",
    "end_utc",
    "wti_start_usd",
    "wti_end_usd",
    "change_usd",
    "return_pct",
  ]
  const rows = p.comparison.samples.map(({ event: e, move: m, w }) => [
    w,
    p.source.toUpperCase(),
    model.key,
    e.at,
    e.actual,
    e.forecast,
    e.surprise,
    e.gap,
    p.basis,
    p.minutes,
    new Date(m.start * 1000).toISOString(),
    new Date(m.end * 1000).toISOString(),
    quote(m.from),
    quote(m.to),
    (m.change / 100).toFixed(2),
    m.pct.toFixed(5),
  ])
  const csv = [columns, ...rows].map((r) => r.join(",")).join("\r\n")
  const a = document.createElement("a")
  a.download = `barrel-matters-${p.source}-${model.key}-${p.kind}-${model.minimum}M-${p.basis}-${p.minutes}m.csv`
  a.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
