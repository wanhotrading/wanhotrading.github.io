import {
  EIA,
  esc,
  icon,
  btn,
  title,
  day,
  fmt,
  time,
  short,
  link,
  names,
  valid,
  palette,
  tone,
  direction,
  number,
  numeric,
  seg,
  shift,
} from "./ui.js?v=dbc6a23aa488"
import { spark, chartPanel } from "./graph.js?v=dbc6a23aa488"
import { insights } from "./analysis.js?v=dbc6a23aa488"
import { priceStrip } from "./price.js?v=dbc6a23aa488"

export function instruments(key) {
  return (
    '<div class="instruments" role="group" aria-label="Product">' +
    Object.entries(names)
      .map(
        ([k, v]) =>
          '<button data-key="' +
          k +
          '" aria-pressed="' +
          (k === key) +
          '">' +
          icon(k) +
          "<span>" +
          v +
          "</span></button>",
      )
      .join("") +
    "</div>"
  )
}
export function dateControl({ week, weeks }) {
  const idx = weeks.indexOf(week)
  let year = "",
    options = ""
  for (const w of weeks) {
    if (w.slice(0, 4) !== year) {
      year = w.slice(0, 4)
      options += (options ? "</optgroup>" : "") + '<optgroup label="' + year + '">'
    }
    options += '<option value="' + w + '" ' + (w === week ? "selected" : "") + ">" + day(w) + "</option>"
  }
  const arrow = (i, prev) =>
    '<button aria-label="' +
    (prev ? "Previous" : "Next") +
    ' week" data-week="' +
    (weeks[i] || "") +
    '" ' +
    (weeks[i] ? "" : "disabled") +
    ">" +
    icon(prev ? "left" : "next") +
    "</button>"
  return (
    '<div class="week">' +
    (idx ? btn("latest", "Latest", "link") : "<span>Week ending</span>") +
    '<div class="picker">' +
    arrow(idx + 1, true) +
    "<label>" +
    icon("calendar") +
    '<select aria-label="Week ending" id="week">' +
    options +
    "</optgroup></select>" +
    icon("chevron") +
    "</label>" +
    arrow(idx - 1, false) +
    "</div></div>"
  )
}
export function timeline(state) {
  return (
    icon("clock") +
    "<span>Next releases</span>" +
    ["api", "eia"]
      .map((k) => {
        const r = state[k + "Calendar"].find((r) => Date.parse(r.at) > Date.now())
        return (
          '<a href="#calendar"><b class="' +
          k +
          '">' +
          k.toUpperCase() +
          "</b> " +
          (r ? short(r.at) + " <span>·</span> " + time(r.at) : "TBD") +
          "</a>"
        )
      })
      .join("")
  )
}
function miniature(model, k, id, prefix, color) {
  const values = Array.from({ length: 12 }, (_, i) => model.cell(shift(model.week, 11 - i), k)[id])
  return spark(prefix + "-" + k + "-" + id, values, color)
}
function metrics(model, animate) {
  const { record: r, key } = model
  const pending = model.week === model.weeks[0] && valid(r.api) && !valid(r.eia)
  return (
    '<div class="metrics">' +
    [
      [
        "api",
        "API actual",
        r.apiDate ? short(r.apiDate) : "",
        valid(r.apiForecast)
          ? "Forecast " + number(r.apiForecast) + "M"
          : r.apiSource || "No published figure",
      ],
      [
        "eia",
        "EIA actual",
        r.eiaDate ? short(r.eiaDate) : "",
        valid(r.level)
          ? "Stocks " + number(r.level, false) + "M"
          : pending
            ? "Awaiting EIA report"
            : "No published figure",
      ],
      [
        "surprise",
        "EIA surprise",
        "target",
        valid(r.eiaForecast) ? "Forecast " + number(r.eiaForecast) + "M" : "Forecast unavailable",
      ],
      [
        "gap",
        "EIA − API",
        "spread",
        valid(r.gap)
          ? r.gap < 0
            ? "EIA below API"
            : r.gap > 0
              ? "EIA above API"
              : "Matched exactly"
          : "Both figures required",
      ],
    ]
      .map(([id, label, sub, note]) => {
        const v = r[id],
          actual = id === "api" || id === "eia",
          color = actual ? palette[id] : palette[tone(v) || "neutral"]
        const tag =
          actual && valid(v)
            ? '<span class="tag ' +
              tone(v) +
              '">' +
              (v ? icon(v > 0 ? "up" : "down") : "") +
              direction(v) +
              "</span>"
            : ""
        const graph = valid(v) ? miniature(model, key, id, "card", color) : ""
        const side = actual ? esc(sub) : icon(sub)
        return (
          '<section class="panel metric" style="--accent:' +
          color +
          '"><div class="row"><h2>' +
          (actual ? "<i></i>" : "") +
          label +
          "</h2><small>" +
          side +
          "</small></div>" +
          '<div class="row value"><strong class="' +
          (animate ? "count " : "") +
          (!actual ? tone(v) : "") +
          '">' +
          number(v) +
          (valid(v) ? "<em>M</em>" : "") +
          "</strong>" +
          graph +
          "</div>" +
          '<div class="fine">' +
          tag +
          "<span>" +
          esc(note) +
          "</span></div></section>"
        )
      })
      .join("") +
    "</div>"
  )
}
function matrix(model) {
  const { week, key, cell } = model
  return (
    '<section class="panel tablepanel breakdown"><div class="row heading"><h2>Inventory breakdown</h2><small>Million barrels <span>· ' +
    day(week) +
    '</span></small></div><div class="scroll"><table aria-label="Inventory breakdown in million barrels"><thead><tr><th>Product</th><th>API Δ</th><th>EIA Δ</th><th>EIA forecast</th><th>EIA surprise</th><th>EIA − API</th><th>EIA stocks</th><th>12W trend</th></tr></thead><tbody>' +
    Object.entries(names)
      .map(([k, label]) => {
        const r = cell(week, k)
        return (
          '<tr class="' +
          (k === key ? "selected" : "") +
          '" data-key="' +
          k +
          '"><td><button aria-pressed="' +
          (k === key) +
          '">' +
          icon(k) +
          label +
          "</button></td>" +
          numeric(r.api, "api") +
          numeric(r.eia, "eia") +
          numeric(r.eiaForecast) +
          numeric(r.surprise, tone(r.surprise)) +
          numeric(r.gap) +
          numeric(r.level, "", false) +
          "<td>" +
          miniature(model, k, "eia", "row", palette.eia) +
          "</td></tr>"
        )
      })
      .join("") +
    "</tbody></table></div></section>"
  )
}
const headings = [
  "Week ending",
  "API Δ",
  "EIA Δ",
  "EIA forecast",
  "EIA surprise",
  "EIA − API",
  "EIA stocks",
  "API forecast",
  "API surprise",
]
const fields = ["api", "eia", "eiaForecast", "surprise", "gap", "level", "apiForecast", "apiSurprise"]
function getRows({ weeks, cell, filter, year }) {
  return weeks.filter((w) => {
    if (year && w.slice(0, 4) !== year) return false
    const r = cell(w)
    if (filter === "Matched") return valid(r.gap)
    if (filter === "Above") return r.surprise > 0
    if (filter === "Below") return r.surprise < 0
    return valid(r.api) || valid(r.eia)
  })
}
function archive(model, full = false) {
  const { weeks, cell, week, filter, key, year } = model
  const data = full ? getRows(model) : weeks.slice(0, 6),
    count = 20,
    pages = Math.max(1, Math.ceil(data.length / count))
  const page = full ? Math.min(model.page, pages - 1) : 0
  const rows = full ? data.slice(page * count, (page + 1) * count) : data
  const years = Array.from(new Set(weeks.map((w) => w.slice(0, 4))))
  const yearSelect =
    '<select id="year" aria-label="Year"><option value="">All years</option>' +
    years.map((y) => "<option " + (y === year ? "selected" : "") + ">" + y + "</option>").join("") +
    "</select>"
  const top = full
    ? '<div class="actions filters">' +
      yearSelect +
      seg(
        "filter",
        { All: "All", Matched: "Matched", Above: "Above forecast", Below: "Below forecast" },
        filter,
        "History filter",
      ) +
      "</div>"
    : '<a class="link" href="#history">View history ' + icon("right") + "</a>"
  return (
    '<section class="panel tablepanel archive"><div class="row heading"><h2>' +
    (full
      ? names[key] + " <span>· " + data.length + " " + (data.length === 1 ? "week" : "weeks") + "</span>"
      : "Recent releases") +
    "</h2>" +
    top +
    "</div>" +
    '<div class="scroll"><table aria-label="Release history in million barrels"><thead><tr>' +
    headings.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map((w) => {
        const r = cell(w)
        return (
          '<tr data-week="' +
          w +
          '" class="' +
          (week === w ? "selected" : "") +
          '"><td><button>' +
          day(w) +
          "</button></td>" +
          fields
            .map((k) => numeric(r[k], k.toLowerCase().includes("surprise") ? tone(r[k]) : k, k !== "level"))
            .join("") +
          "</tr>"
        )
      })
      .join("") +
    "</tbody></table></div>" +
    (!data.length ? '<div class="empty">No weeks match this filter.</div>' : "") +
    (full
      ? '<div class="row pages"><small>Page ' +
        (page + 1) +
        " of " +
        pages +
        '</small><div class="actions"><button class="btn" data-action="prev" ' +
        (page ? "" : "disabled") +
        '>Previous</button><button class="btn" data-action="next" ' +
        (page + 1 < pages ? "" : "disabled") +
        ">Next</button></div></div>"
      : "") +
    "</section>"
  )
}
export function exportRows(model) {
  const data = getRows(model)
  if (!data.length) return false
  const csv = [headings, ...data.map((w) => [w, ...fields.map((f) => model.cell(w)[f] ?? "")])]
    .map((row) => row.join(","))
    .join("\r\n")
  const a = document.createElement("a")
  a.download =
    "barrel-matters-" +
    model.key +
    "-" +
    (model.year || "all-years") +
    "-" +
    model.filter.toLowerCase() +
    "-million-barrels.csv"
  a.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return true
}
export function terminal(model, enter, animate) {
  return (
    '<div class="row intro"><div class="actions title-wrap">' +
    title("Inventory terminal", enter) +
    (model.week === model.weeks[0]
      ? '<span class="latest">Latest</span>'
      : '<span class="latest historical">Historical</span>') +
    "</div>" +
    dateControl(model) +
    "</div>" +
    '<div class="row tabs">' +
    instruments(model.key) +
    '<div class="timeline">' +
    timeline(model.state) +
    "</div></div>" +
    metrics(model, animate) +
    priceStrip(model) +
    '<div class="middle">' +
    chartPanel(model) +
    insights(model, animate) +
    "</div>" +
    matrix(model) +
    archive(model)
  )
}
export function historyPage(model, enter) {
  return (
    '<div class="row intro">' +
    title("Release history", enter) +
    btn("csv", icon("download") + "Export CSV", "btn") +
    '</div><div class="row tabs">' +
    instruments(model.key) +
    "<small>Million barrels · Select a date to analyze</small></div>" +
    archive(model, true)
  )
}
export function calendar({ state, side }, enter) {
  const rows = ["api", "eia"]
    .flatMap((k) => state[k + "Calendar"].map((r) => ({ ...r, name: k.toUpperCase() })))
    .filter((r) => Date.parse(r.at) > Date.now() && (side === "All" || r.name === side))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(0, 24)
  return (
    '<div class="row intro">' +
    title("Release calendar", enter) +
    seg("side", { All: "All", EIA: "EIA", API: "API" }, side, "Release source") +
    '</div><p class="caption">Eastern Time · API times are approximate.</p><section class="panel scroll"><table aria-label="Upcoming releases in Eastern Time"><thead><tr><th>Release date</th><th>Time</th><th>Source</th><th>Week ending</th><th>Schedule</th></tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          "<tr><td>" +
          fmt(r.at, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) +
          "</td><td>" +
          time(r.at) +
          '</td><td class="' +
          r.name.toLowerCase() +
          '">' +
          r.name +
          "</td><td>" +
          day(r.week) +
          "</td><td>" +
          link(r.url || EIA + "includes/wpsr-calendar.json", "Official") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>" +
    (rows.length ? "" : '<div class="empty">No published dates available.</div>') +
    "</section>"
  )
}
