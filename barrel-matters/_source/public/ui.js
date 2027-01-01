export const $ = (s) => document.querySelector(s)
const paths = {
  candles: "M5 3v4m0 10v4M3 7h4v10H3zM12 1v3m0 9v6M10 4h4v9h-4zM19 5v5m0 8v4m-2-12h4v8h-4z",
  history: "M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l4 2",
  left: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  download: "M12 3v12M6 10l6 6 6-6M3 16v5h18v-5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 7v.5",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  calendar: "M5 5h14q2 0 2 2v13H3V7q0-2 2-2 M7 3v4m10-4v4M3 10h18M7 14h2m3 0h1m3 0h1M7 17h2m3 0h1",
  layers: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  refresh: "M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m-5 0h5v5",
  close: "M5 5l14 14M19 5 5 19",
  up: "M5 19 19 5M6 5h13v13",
  down: "M5 5l14 14M6 19h13V6",
  crude: "M5 4Q12 1 19 4V20Q12 23 5 20ZM4 8h16M4 16h16M9 11v2",
  gasoline:
    "M3 21V4q0-1 1-1h9q1 0 1 1v17M2 21h13M4 10h9m1 2h2q1 0 1 2v3a2 2 0 0 0 4 0V8l-4-4m1 2v3q0 1 1 1h2",
  distillate: "M12 2C10 6 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 14 6 12 2ZM8 15a4 4 0 0 0 3 3.5",
  cushing: "M3 7Q12 0 21 7V20H3ZM3 8h18M16 3v17m-4-16v16m0-9h4m-4 4h4M2 20h20",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  right: "M4 12h16m-6-6 6 6-6 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3.5 2",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  report: "M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6",
  chart: "M3 20h18M4 16l5-6 4 3 7-9M15 4h5v5",
  external: "M10 4H4v16h16v-6M14 3h7v7M21 3 10 14",
  flow: "M3 8h17l-5-5M21 16H4l5 5",
  line: "M3 17l5-7 5 5 7-10",
  bars: "M4 20V9h2v11zM11 20V4h2v16zM18 20v-7h2v7z",
  expand: "M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7",
  compress: "M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7",
  keyboard:
    "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15h8",
  chevron: "M6 9l6 6 6-6",
  alert: "M12 3l10 17H2L12 3ZM12 10v4m0 3h.01",
  check: "M4 12l5 5L20 6",
  target: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12h.01",
  spread: "M4 8h16M4 16h16M16 4l4 4-4 4M8 12l-4 4 4 4",
  arrowup: "M12 20V4M5 11l7-7 7 7",
  arrowdown: "M12 4v16M5 13l7 7 7-7",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  copy: "M9 8h12v13H9zM15 5V3H3v13h3",
  minus: "M5 12h14",
  sliders: "M3 7h3m4 0h11M3 17h11m4 0h3M6 4h4v6H6zM14 14h4v6h-4z",
}

export const icon = (name) =>
  '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[name] + '"/></svg>'
export const EIA = "https://www.eia.gov/petroleum/supply/weekly/"
export const API = "https://www.api.org/energy-insights/statistics/wsb"
export const WTI = "https://finance.yahoo.com/quote/CL%3DF/history/"
export const names = {
  crude: "Commercial crude",
  gasoline: "Gasoline",
  distillate: "Distillates",
  cushing: "Cushing crude",
}
export const palette = {
  api: "#f44264",
  eia: "#1fdfa1",
  apiSurprise: "#f44264",
  surprise: "#1fdfa1",
  level: "#1fdfa1",
  avg: "#babac3",
  eiaForecast: "#c3c3cb",
  positive: "#1fdfa1",
  negative: "#f44264",
  neutral: "#c3c3cb",
}
export const valid = Number.isFinite
export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
const providers = new Set([
  "finance.yahoo.com",
  "www.eia.gov",
  "ir.eia.gov",
  "www.api.org",
  "api.org",
  "apidam.widen.net",
  "www.investing.com",
  "tradingeconomics.com",
])
export function link(href, title) {
  try {
    const url = new URL(href)
    if (url.protocol === "https:" && providers.has(url.hostname) && !url.username && !url.password)
      return (
        '<a class="link" href="' +
        esc(url.href) +
        '" target="_blank" rel="noopener noreferrer">' +
        esc(title) +
        icon("external") +
        "</a>"
      )
  } catch {}
  return esc(title)
}
const formats = new Map()
export function fmt(value, options) {
  const date = new Date(typeof value === "string" && value.length === 10 ? value + "T12:00:00Z" : value)
  if (!Number.isFinite(date.valueOf())) return "—"
  const id = JSON.stringify(options)
  if (!formats.has(id))
    formats.set(id, new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...options }))
  return formats.get(id).format(date)
}
export const day = (d) => fmt(d, { month: "short", day: "numeric", year: "numeric" })
export const time = (d) => fmt(d, { hour: "numeric", minute: "2-digit" }) + " ET"
export const short = (d) => fmt(d, { month: "short", day: "numeric" })
export const number = (v, sign = true) =>
  valid(v) ? (v > 0 && sign ? "+" : "") + v.toFixed(3).replace("-", "−") : "—"
export const direction = (v) => (!valid(v) ? "Unavailable" : v > 0 ? "Build" : v < 0 ? "Draw" : "Flat")
export const diff = (a, b) => (valid(a) && valid(b) ? +(a - b).toFixed(3) : null)
export const mean = (vs) =>
  vs.length && vs.every(valid) ? vs.reduce((a, b) => a + b, 0) / vs.length : null
export const tone = (n) => (!valid(n) || n === 0 ? "" : n > 0 ? "positive" : "negative")
export const shift = (w, n) => new Date(Date.parse(w) - n * 604800000).toISOString().slice(0, 10)
export const seg = (type, options, active, label) =>
  '<div role="group" aria-label="' +
  esc(label) +
  '" class="seg ' +
  type +
  '">' +
  Object.entries(options)
    .map(
      ([k, v]) =>
        "<button data-" +
        type +
        '="' +
        k +
        '" aria-pressed="' +
        (String(active) === k) +
        '">' +
        v +
        "</button>",
    )
    .join("") +
  "</div>"
export const btn = (act, label, cls = "", title = "") =>
  '<button class="' +
  cls +
  '" data-action="' +
  act +
  '" ' +
  (title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : "") +
  ">" +
  label +
  "</button>"
export const numeric = (v, cls = "", signed = true) =>
  '<td class="' + cls + '">' + number(v, signed) + "</td>"
export const title = (s, animate) =>
  '<h1 class="' +
  (animate ? "reveal" : "") +
  '">' +
  s
    .split(" ")
    .map((word, i) => '<span style="--delay:' + i * 65 + 'ms">' + esc(word) + "</span>")
    .join(" ") +
  "</h1>"
export const isStatic = document.documentElement.dataset.feed === "data.json"
