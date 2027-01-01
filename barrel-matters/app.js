import { $, icon, valid, day, shift, mean, title, names, isStatic } from "./ui.js?v=dbc6a23aa488"
import { drawChart, toggleSeries } from "./graph.js?v=dbc6a23aa488"
import { connect } from "./feed.js?v=dbc6a23aa488"
import {
  terminal,
  timeline,
  historyPage,
  exportRows,
  calendar,
  instruments,
  dateControl,
} from "./terminal.js?v=dbc6a23aa488"
import { pricePage, priceGuide, downloadReactions } from "./price.js?v=dbc6a23aa488"
import { priceModel, durations, windows, thresholds } from "./price-data.js?v=dbc6a23aa488"
import { mountPrices } from "./price-chart.js?v=dbc6a23aa488"
import { report, sources, methodology, shortcuts } from "./analysis.js?v=dbc6a23aa488"

document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)))
const view = $("#view"),
  dialog = $("dialog")
const priceDefaults = {
  interval: 60,
  minutes: 60,
  basis: "release",
  priceSource: "eia",
  outcome: "surprise",
  zoom: "week",
  study: "scatter",
  minimum: 0,
}
const priceOptions = {
  interval: Object.keys(durations),
  minutes: Object.keys(windows),
  basis: ["release", "hour"],
  priceSource: ["eia", "api"],
  outcome: ["surprise", "actual", "gap"],
  zoom: ["week", "api", "eia", "overlay"],
  study: ["scatter", "paths", "table"],
  minimum: Object.keys(thresholds),
}
const ui = {
  ...priceDefaults,
  key: "crude",
  selected: "",
  period: 26,
  mode: "change",
  kind: "line",
  expanded: false,
  page: 0,
  filter: "All",
  year: "",
  side: "All",
}
let state,
  weeks = [],
  previousRoute = "",
  toastTimer,
  chartSize = "",
  nextEvent = Infinity
function route() {
  const name = location.hash.slice(1).split("?")[0]
  return ["history", "calendar", "sources", "price"].includes(name) ? name : "terminal"
}
function setPrice(key, value) {
  if (!Object.hasOwn(priceOptions, key) || !priceOptions[key].includes(value)) return
  ui[key] = typeof priceDefaults[key] === "number" ? +value : value
  if (ui.priceSource === "api" && ui.outcome === "gap") ui.outcome = "surprise"
}
function readLink() {
  const params = new URLSearchParams(location.hash.split("?")[1])
  if (Object.hasOwn(names, params.get("product"))) ui.key = params.get("product")
  if (weeks.includes(params.get("week"))) ui.selected = params.get("week")
  if (route() === "price")
    for (const key in priceOptions) if (params.has(key)) setPrice(key, params.get(key))
}
function saveLink() {
  if (!["terminal", "history", "price"].includes(route())) return
  const p = new URLSearchParams()
  if (ui.key !== "crude") p.set("product", ui.key)
  if (ui.selected && route() !== "history") p.set("week", ui.selected)
  if (route() === "price")
    for (const key in priceDefaults) if (ui[key] !== priceDefaults[key]) p.set(key, ui[key])
  const next = "#" + route() + (p.toString() ? "?" + p : "")
  if (location.hash !== next) history.replaceState(null, "", next)
}
const week = () => ui.selected || weeks[0]
const cell = (w = week(), k = ui.key) => state.book[w]?.[k] || {}
const avg = (w) => mean([52, 104, 156, 208, 260].map((n) => cell(shift(w, n)).level))
const model = () => ({ ...ui, state, weeks, week: week(), record: cell(), cell, avg })
function message(text) {
  const el = $("#toast")
  el.textContent = text
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.hidden = true), 2800)
}
function choose(w) {
  if (!weeks.includes(w)) return
  ui.selected = w === weeks[0] ? "" : w
  if (!["terminal", "price"].includes(route())) history.pushState(null, "", "#terminal")
  ui.expanded = false
  saveLink()
  render(true)
  $("#announcement").textContent = names[ui.key] + " for the week ending " + day(w)
  window.scrollTo(0, 0)
}
function moveWeek(n) {
  choose(weeks[weeks.indexOf(week()) + n])
}
function graph(animate = false) {
  const el = $(".graph")
  if (!el) return
  chartSize = el.clientWidth + "x" + el.clientHeight
  const dates = Array.from({ length: ui.period }, (_, i) => shift(week(), ui.period - i - 1)).filter(
    (w) => w >= weeks.at(-1),
  )
  const rows = dates.map((w) => ({ ...cell(w), avg: avg(w) }))
  drawChart({ ...ui, dates, rows, choose, animate })
}
const resize = new ResizeObserver(([entry]) => {
  const el = entry.target
  if (el.isConnected && el.clientWidth + "x" + el.clientHeight !== chartSize) graph()
})
const scrollSize = new ResizeObserver((entries) => entries.forEach(({ target }) => markEdges(target)))
function markEdges(el) {
  if (!el.isConnected) return
  const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 1,
    left = el.scrollLeft > 1
  el.classList.toggle("more", right)
  el.classList.toggle("scrolled", left)
  el.tabIndex = right || left ? 0 : -1
  const control = el.parentElement.querySelector(".scroll-action")
  if (control) {
    control.firstChild.disabled = !left
    control.lastChild.disabled = !right
  }
}
function observeTables(positions) {
  scrollSize.disconnect()
  view.querySelectorAll(".scroll").forEach((el, i) => {
    const heading = el.parentElement.querySelector(".heading")
    if (heading) {
      heading.insertAdjacentHTML(
        "beforeend",
        '<div class="scroll-action"><button data-action="columns-back" aria-label="Previous columns">' +
          icon("left") +
          '</button><button data-action="columns-next" aria-label="More columns">' +
          icon("next") +
          "</button></div>",
      )
    }
    if (positions[i]) el.scrollTo({ left: positions[i], behavior: "instant" })
    el.onscroll = () => markEdges(el)
    markEdges(el)
    scrollSize.observe(el)
  })
}
function keepFocus() {
  const el = document.activeElement
  if (!el || !view.contains(el)) return ""
  if (el.id) return "#" + CSS.escape(el.id)
  if (el.classList.contains("graph")) return ".graph"
  const label = el.getAttribute("aria-label")
  if (label) return '[aria-label="' + CSS.escape(label) + '"]'
  const data = Object.entries(el.dataset)[0]
  return data ? "button[data-" + data[0] + '="' + CSS.escape(data[1]) + '"]' : ""
}
let unmountPrices
function render(animate = false) {
  if (!state) return
  const name = route(),
    enter = previousRoute !== name
  if (enter) ui.expanded = false
  const focus = enter ? "" : keepFocus()
  const positions = enter ? [] : [...view.querySelectorAll(".scroll")].map((el) => el.scrollLeft)
  document.querySelectorAll("nav a").forEach((a) => {
    if (a.hash === "#" + name) a.setAttribute("aria-current", "page")
    else a.removeAttribute("aria-current")
  })
  document.title =
    {
      terminal: "Oil inventory terminal",
      price: "WTI price action",
      history: "Release history",
      calendar: "Release calendar",
      sources: "Data sources",
    }[name] + " — Barrel Matters"
  document.body.classList.toggle("wide-chart", name === "terminal" && ui.expanded)
  document.body.classList.toggle("wide-price", name === "price" && ui.expanded)
  resize.disconnect()
  unmountPrices?.()
  unmountPrices = null
  const m = model()
  const prices = name === "price" ? priceModel(m) : null
  view.innerHTML =
    name === "price"
      ? pricePage(m, prices, enter, dateControl(m), instruments(m.key))
      : name === "sources"
        ? '<div class="row intro">' + title("Data sources", enter) + "</div>" + sources(state)
        : name === "calendar"
          ? calendar(m, enter)
          : name === "history"
            ? historyPage(m, enter)
            : terminal(m, enter, enter || animate)
  previousRoute = name
  if (name === "price") {
    unmountPrices = mountPrices(m, prices, choose)
    saveLink()
  }
  if (name === "terminal") {
    graph(enter || animate)
    resize.observe($(".graph"))
  }
  observeTables(positions)
  if (focus) $(focus)?.focus({ preventScroll: true })
  if (enter) window.scrollTo(0, 0)
}
function handleData(next) {
  const first = !state
  const newValues =
    first ||
    next.revision !== state.revision ||
    (!next.revision && JSON.stringify(next.book) !== JSON.stringify(state.book))
  state = next
  weeks = Object.keys(state.book)
    .filter((w) => Object.values(state.book[w]).some((r) => valid(r.eia) || valid(r.api)))
    .sort()
    .reverse()
  if (first) readLink()
  if (!weeks.includes(ui.selected)) ui.selected = ""
  if (first || newValues || route() === "sources") render(!ui.selected && newValues)
  if (!first && newValues) message("Terminal data updated")
  setNextEvent()
}
function setNextEvent() {
  nextEvent = Math.min(
    Infinity,
    ...[...state.apiCalendar, ...state.eiaCalendar]
      .map((r) => Date.parse(r.at))
      .filter((t) => t > Date.now()),
  )
}
setInterval(() => {
  if (!state || document.hidden || Date.now() < nextEvent) return
  setNextEvent()
  if ($(".timeline")) $(".timeline").innerHTML = timeline(state)
  if (route() === "calendar") render()
  refresh()
}, 15000)

function modal(which) {
  $("#modal").innerHTML =
    which === "report"
      ? report(model())
      : which === "method"
        ? methodology(true)
        : which === "prices"
          ? priceGuide()
          : shortcuts
  dialog.showModal()
  dialog.scrollTop = 0
}
function expand() {
  ui.expanded = !ui.expanded
  render()
  $('[data-action="expand"]')?.focus({ preventScroll: true })
}
function product(k, scroll = false) {
  if (!Object.hasOwn(names, k)) return
  ui.key = k
  ui.page = 0
  saveLink()
  render(true)
  if (scroll) window.scrollTo(0, 0)
}
document.addEventListener("click", (e) => {
  if (e.target === dialog) {
    const box = dialog.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      dialog.close()
    return
  }
  const b = e.target.closest(
    "button[data-action],[data-key],[data-week],[data-mode],[data-period],[data-kind],[data-filter],[data-side],[data-series],[data-interval],[data-zoom],[data-study],[data-compare],#refresh,#close",
  )
  if (!b || b.disabled) return
  const d = b.dataset
  if (b.id === "refresh" || d.action === "retry") return refresh(true)
  if (b.id === "close") return dialog.close()
  if (d.action === "keys") return modal("keys")
  if (!state) return
  if (["report", "method", "prices"].includes(d.action)) return modal(d.action)
  if (d.action === "reactions") return downloadReactions(model())
  if (d.action === "switch-basis") {
    ui.basis = ui.basis === "hour" ? "release" : "hour"
    if (ui.basis === "hour") ui.minutes = Math.max(60, ui.minutes)
    render()
    return
  }
  if (d.interval || d.zoom || d.study || d.compare) {
    if (d.interval) setPrice("interval", d.interval)
    if (d.zoom) {
      setPrice("zoom", d.zoom)
      if (["api", "eia"].includes(d.zoom)) setPrice("priceSource", d.zoom)
    }
    if (d.study) setPrice("study", d.study)
    if (d.compare) setPrice("priceSource", d.compare)
    render()
    if (b.classList.contains("reaction")) $(".candle-panel")?.scrollIntoView({ block: "nearest" })
    return
  }
  if (d.action === "csv") {
    if (!exportRows(model())) message("No rows to export")
    return
  }
  if (d.action === "latest") return choose(weeks[0])
  if (d.action === "expand") return expand()
  if (d.action === "columns-back" || d.action === "columns-next") {
    const table = b.closest(".tablepanel").querySelector(".scroll")
    table.scrollBy({
      left: Math.max(100, table.clientWidth - 165) * (d.action === "columns-next" ? 1 : -1),
    })
    return
  }
  if (d.week) return choose(d.week)
  if (d.key) return product(d.key, b.tagName === "TR")
  if (d.action === "next") ui.page++
  if (d.action === "prev") ui.page--
  if (d.mode) ui.mode = d.mode
  if (d.kind) ui.kind = d.kind
  if (d.period) ui.period = +d.period
  if (d.series) toggleSeries(ui.mode, d.series)
  if (d.filter) {
    ui.filter = d.filter
    ui.page = 0
  }
  if (d.side) ui.side = d.side
  render()
  if (["next", "prev"].includes(d.action)) window.scrollTo(0, 0)
})
document.addEventListener("change", (e) => {
  if (e.target.dataset.price) {
    setPrice(e.target.dataset.price, e.target.value)
    render()
    return
  }
  if (e.target.id === "week") choose(e.target.value)
  if (e.target.id === "year") {
    ui.year = e.target.value
    ui.page = 0
    render()
  }
})
document.addEventListener("keydown", (e) => {
  if (
    e.defaultPrevented ||
    dialog.open ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target.closest("select,input,textarea,[contenteditable]")
  )
    return
  if (e.key === "?") {
    e.preventDefault()
    return modal("keys")
  }
  if (e.key.toLowerCase() === "r" && !e.repeat) return refresh(true)
  if (!state || !["terminal", "price"].includes(route())) return
  if (e.key === "Escape" && ui.expanded) return expand()
  if (e.key.toLowerCase() === "f" && !e.repeat) return expand()
  if (e.key.toLowerCase() === "l") return choose(weeks[0])
  if (/^[1-4]$/.test(e.key)) return product(Object.keys(names)[Number(e.key) - 1])
  if (e.target.closest(".graph,.scroll,.price-graph")) return
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault()
    moveWeek(e.key === "ArrowLeft" ? 1 : -1)
  }
})
window.addEventListener("hashchange", () => {
  if (dialog.open) dialog.close()
  readLink()
  render()
})
if (isStatic) $("#refresh").title = "Check for a newer published snapshot"
const refresh = connect(handleData, message)

if (isStatic && window.isSecureContext && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./offline.js", { scope: "./", updateViaCache: "none" }).catch(() => {
      // Private windows and devices with restricted storage still use the regular feed.
    })
  })
}
