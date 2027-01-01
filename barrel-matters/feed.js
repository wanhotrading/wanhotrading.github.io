import { $, isStatic, valid, names, short, day, time, icon } from "./ui.js?v=dbc6a23aa488"
import { isTape } from "./price-data.js?v=dbc6a23aa488"

const endpoint = document.documentElement.dataset.feed
const storageKey = "barrel-matters.v1." + new URL(endpoint, document.baseURI).pathname
const dateKey = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  valid(Date.parse(s)) &&
  new Date(s).getUTCDay() === 5
const series = ["api", "eia", "gap", "surprise", "apiSurprise", "eiaForecast", "apiForecast", "level"]
const expected = (n, a, b) =>
  valid(a) && valid(b) ? valid(n) && Math.abs(n - (a - b)) < 0.00051 : n == null
export function usable(data) {
  try {
    if (
      !data ||
      !valid(Date.parse(data.checked)) ||
      !data.eia ||
      !data.book ||
      !data.marketFeeds ||
      !data.urls ||
      !data.reports ||
      !isTape(data.wti)
    )
      return false
    for (const name of ["api", "eia"]) {
      const cal = data[name + "Calendar"],
        issues = data[name + "Issues"]
      if (
        !Array.isArray(cal) ||
        !Array.isArray(issues) ||
        cal.some((r) => !dateKey(r.week) || !valid(Date.parse(r.at)))
      )
        return false
    }
    let published = false
    for (const [w, group] of Object.entries(data.book)) {
      if (!dateKey(w)) return false
      for (const [key, r] of Object.entries(group)) {
        if (!Object.hasOwn(names, key) || !r || typeof r !== "object") return false
        if (series.some((k) => r[k] != null && !valid(r[k]))) return false
        for (const source of ["api", "eia"]) {
          const stamp = r[source + "At"]
          if (
            stamp != null &&
            (typeof stamp !== "string" ||
              !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d-0[45]:00$/.test(stamp) ||
              !valid(Date.parse(stamp)) ||
              stamp.slice(0, 10) !== r[source + "Date"] ||
              !valid(r[source]))
          )
            return false
        }
        if (
          !expected(r.gap, r.eia, r.api) ||
          !expected(r.surprise, r.eia, r.eiaForecast) ||
          !expected(r.apiSurprise, r.api, r.apiForecast)
        )
          return false
        if (valid(r.eia) || valid(r.api)) published = true
      }
    }
    for (const [w, report] of Object.entries(data.reports)) {
      if (
        !dateKey(w) ||
        !report.stocks ||
        !valid(Date.parse(report.release)) ||
        (report.summary != null && typeof report.summary !== "string")
      )
        return false
    }
    return published
  } catch {
    return false
  }
}
export function recover() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    return usable(data) ? data : null
  } catch {
    return null
  }
}
function remember(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data))
  } catch {}
}
export function due(state, at = Date.now()) {
  if (!state) return []
  return ["api", "eia"].filter((source) => {
    const last = state[source + "Calendar"].filter((r) => Date.parse(r.at) + 15 * 60 * 1000 < at).at(-1)
    return last && !valid(state.book[last.week]?.crude?.[source])
  })
}
// Calendar stamps are New York instants with explicit UTC offsets. Anchor the
// active tab to one minute after the planned release, even across DST and
// holiday shifts. A scheduled check is never evidence of a published report.
export function releaseCheck(state, now = Date.now()) {
  const minute = 60000
  let next = Infinity
  const pending = []
  let fresh = false
  if (state) {
    for (const source of ["api", "eia"]) {
      for (const row of state[source + "Calendar"]) {
        const when = Date.parse(row.at)
        const age = now - when
        if (age < minute) next = Math.min(next, when + minute)
        if (age < 0 || age >= 15 * minute) continue
        if (age >= minute) fresh = true
        if (valid(state.book[row.week]?.crude?.[source])) continue
        pending.push(source.toUpperCase())
        // Pages may publish the updated snapshot a few minutes after collection.
        next = Math.min(next, when + (Math.floor(age / minute) + 1) * minute)
      }
    }
  }
  return { pending, next, fresh }
}
export function status(state, offline) {
  const error = $("#error"),
    stamp = $("#checked"),
    notice = $("#notice")
  error.hidden = !offline
  notice.hidden = true
  if (!state) {
    stamp.textContent = offline ? "Unavailable" : "Checking…"
    if (offline)
      error.innerHTML =
        icon("alert") +
        '<span>Couldn’t load inventory data. Retrying automatically.</span><button class="link" data-action="retry">Retry</button>'
    return
  }
  const { pending } = releaseCheck(state)
  const missed = due(state),
    age = Date.now() - Date.parse(state.checked)
  const failed =
    state.apiIssues.length || state.eiaIssues.length || Object.values(state.marketFeeds).some((v) => !v.ok)
  const stale = age > (isStatic ? 8 * 86400000 : 65 * 60000)
  const label = offline ? "Saved" : isStatic ? "Snapshot" : "Checked"
  stamp.title = label + " " + day(state.checked) + " · " + time(state.checked) + " · View sources"
  stamp.innerHTML =
    '<i class="' +
    (offline || stale || missed.length || failed ? "warning" : "") +
    '"></i><span>' +
    label +
    " </span>" +
    (isStatic || age > 86400000 ? short(state.checked) : time(state.checked))
  if (offline) {
    error.innerHTML =
      icon("alert") +
      "<span>Refresh unavailable. Showing saved data from " +
      short(state.checked) +
      " at " +
      time(state.checked) +
      '.</span><button class="link" data-action="retry">Retry</button>'
  } else if (pending.length || failed || missed.length || stale) {
    const message = pending.length
      ? "Checking for the " + pending.join(" and ") + " release. Showing the latest published figures."
      : missed.length
        ? "Awaiting " +
          missed.map((k) => k.toUpperCase()).join(" and ") +
          " crude data. Showing the most recent available figures."
        : stale
          ? "This copy may be out of date. Last checked " + day(state.checked) + "."
          : "Some sources could not be checked. Last available observations retained."
    notice.innerHTML =
      icon("info") + "<span>" + message + '</span><a class="link" href="#sources">Sources</a>'
    notice.hidden = location.hash.split("?")[0] === "#sources"
  }
}
export function connect(onData, onMessage) {
  let busy = false,
    timer = null,
    failures = 0,
    state = recover(),
    offline = false
  if (state) onData(state, true)
  const schedule = () => {
    clearTimeout(timer)
    if (document.hidden || busy) return
    const delay = failures
      ? Math.min(180000, 4000 * 2 ** Math.min(failures - 1, 6))
      : isStatic
        ? 120000
        : 30000
    const now = Date.now()
    const next = releaseCheck(state, now).next
    timer = setTimeout(() => load(), Math.min(delay, next - now))
  }
  async function load(force = false) {
    if (busy) return
    busy = true
    const button = $("#refresh")
    button.setAttribute("aria-busy", "true")
    button.disabled = true
    const abort = new AbortController()
    const limit = setTimeout(() => abort.abort(), force && !isStatic ? 50000 : 15000)
    try {
      const usePost = force && !isStatic
      const url = new URL(usePost ? "refresh" : endpoint, document.baseURI)
      const now = Date.now()
      if (isStatic && (force || releaseCheck(state, now).fresh))
        url.searchParams.set("v", Math.floor(now / 60000))
      const resp = await fetch(url, {
        cache: "no-cache",
        signal: abort.signal,
        credentials: "same-origin",
        ...(usePost ? { method: "POST", headers: { "X-Watch": "refresh" } } : {}),
      })
      if (!resp.ok) throw Error("Feed unavailable")
      const next = await resp.json()
      if (!usable(next)) throw Error("Invalid response")
      if (state && Date.parse(next.checked) < Date.parse(state.checked)) throw Error("Earlier snapshot")
      const changed = !state || state.revision !== next.revision || state.checked !== next.checked
      if (changed) {
        onData(next, false)
        state = next
        remember(next)
      }
      offline = false
      failures = 0
      if (force)
        onMessage(
          changed
            ? isStatic
              ? "Snapshot updated"
              : "Source check complete"
            : "Already on the latest available copy",
        )
    } catch {
      offline = true
      failures++
      if (!state)
        $("#view").innerHTML =
          '<div class="empty"><h1>Inventory terminal</h1><p>No verified data is available yet.</p></div>'
    } finally {
      clearTimeout(limit)
      busy = false
      button.disabled = false
      button.removeAttribute("aria-busy")
      status(state, offline)
      schedule()
    }
  }
  window.addEventListener("online", () => load())
  document.addEventListener("visibilitychange", () => (document.hidden ? clearTimeout(timer) : load()))
  window.addEventListener("hashchange", () => status(state, offline))
  load()
  return load
}
