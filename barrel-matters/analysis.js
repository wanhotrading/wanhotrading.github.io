import {
  EIA,
  API,
  WTI,
  esc,
  btn,
  icon,
  number,
  valid,
  link,
  mean,
  diff,
  tone,
  day,
  time,
  direction,
  names,
  numeric,
  shift,
  isStatic,
} from "./ui.js?v=dbc6a23aa488"
const amount = (n) => Math.abs(n).toFixed(3) + "M"
const signed = (n) => (valid(n) ? number(n) + "M" : "—")
const versus = (n, reference) =>
  n === 0 ? "in line with " + reference : amount(n) + (n > 0 ? " above " : " below ") + reference
const reportLabels = {
  production: "U.S. crude production",
  imports: "Crude imports",
  exports: "Crude exports",
  net: "Net crude imports",
  runs: "Refinery inputs",
  supplied: "Products supplied",
}

function releaseText({ record: r, week, cell, key, state }) {
  const eia = valid(r.eia),
    api = valid(r.api)
  const base = eia ? "eia" : "api",
    v = r[base],
    s = eia ? r.surprise : r.apiSurprise
  if (!valid(v))
    return {
      title: "Awaiting data",
      body: "No observation is available for this product and reporting week.",
    }
  const name = base.toUpperCase()
  const title = valid(s)
    ? s > 0
      ? "Above forecast"
      : s < 0
        ? "Below forecast"
        : "In line with forecast"
    : direction(v) + (v ? " reported" : " inventories")
  const body = []
  body.push(
    name +
      " reported " +
      (v === 0 ? "no change" : "a <strong>" + amount(v) + " " + direction(v).toLowerCase() + "</strong>") +
      (valid(s) ? ", " + versus(s, "forecast") : "") +
      ".",
  )
  if (valid(r.gap)) {
    if (r.gap === 0) body.push("The API and EIA figures matched.")
    else if (Math.sign(r.api) === Math.sign(r.eia)) {
      body.push(
        "Both reports showed a " +
          direction(v).toLowerCase() +
          ". The EIA figure was " +
          amount(r.gap) +
          (r.gap > 0 ? " higher." : " lower."),
      )
    } else {
      body.push(
        "API showed " +
          (r.api === 0 ? "no change" : "a " + amount(r.api) + " " + direction(r.api).toLowerCase()) +
          " for the same week.",
      )
    }
  } else if (!eia && api) body.push("EIA figures for this week are still pending.")
  else {
    const last = cell(shift(week, 1)).eia
    if (valid(last))
      body.push(
        "The previous week saw " +
          (last === 0 ? "no change" : "a " + amount(last) + " " + direction(last).toLowerCase()) +
          ".",
      )
  }
  if (eia && valid(s) && s !== 0) {
    const net = state.reports[week]?.flows?.net?.change
    const offset =
      key === "crude" && valid(net) && s * net < 0
        ? ", despite " + (net < 0 ? "lower" : "higher") + " net imports"
        : ""
    body.push("That suggests a " + (s > 0 ? "looser" : "tighter") + " balance than expected" + offset + ".")
  }
  return { title, body: body.join(" "), s }
}
export function insights(model, animate) {
  const { week: w, cell, record: r, avg } = model
  const base = valid(r.eia) ? "eia" : "api"
  const four = mean([0, 1, 2, 3].map((i) => cell(shift(w, i))[base]))
  const { title, body, s } = releaseText(model)
  const stats = [
    ["API surprise", r.apiSurprise],
    ["4-week " + base.toUpperCase() + " change", valid(four) ? four * 4 : null],
    ["EIA stocks vs. 5-year mean", diff(r.level, avg(w))],
  ]
  const iconName = valid(s) ? (s > 0 ? "up" : s < 0 ? "down" : "minus") : "report"
  return (
    '<aside class="panel insights"><div class="row"><h2>' +
    icon("pulse") +
    "Release analysis</h2>" +
    btn("method", icon("info"), "icon-button", "How to read the analysis") +
    "</div>" +
    '<div class="read"><h3 class="' +
    tone(s) +
    (animate ? " reveal" : "") +
    '">' +
    icon(iconName) +
    title
      .split(" ")
      .map((word, i) => '<span style="--delay:' + i * 55 + 'ms">' + word + "</span>")
      .join(" ") +
    "</h3><p>" +
    body +
    "</p></div>" +
    '<dl class="stats">' +
    stats
      .map(
        ([label, value]) => '<div class="row"><dt>' + label + "</dt><dd>" + signed(value) + "</dd></div>",
      )
      .join("") +
    "</dl>" +
    btn("report", "Release details " + icon("right"), "btn detail") +
    "</aside>"
  )
}
function context({ record: r, week, cell, avg, state, key }) {
  const notes = []
  const four = mean([0, 1, 2, 3].map((i) => cell(shift(week, i)).eia))
  if (valid(four) && four && r.eia)
    notes.push(
      "This " +
        direction(r.eia).toLowerCase() +
        (four * r.eia > 0 ? " followed" : " ran against") +
        " the four-week trend (" +
        signed(four * 4) +
        ").",
    )
  const seasonal = avg(week)
  if (valid(r.level) && valid(seasonal) && seasonal > 0)
    notes.push(
      "Ending stocks of " +
        number(r.level, false) +
        "M were " +
        versus(diff(r.level, seasonal), "the five-year mean of " + number(seasonal, false) + "M") +
        ".",
    )
  const report = state.reports[week]
  if (report && key === "crude") {
    const { gasoline, distillate, total } = report.stocks
    if (gasoline && distillate) {
      const fuels = gasoline.change + distillate.change
      notes.push(
        "Gasoline and distillates together " +
          (fuels === 0 ? "were unchanged" : (fuels > 0 ? "rose" : "fell") + " by " + amount(fuels)) +
          (fuels * r.eia < 0 ? ", offsetting some of the crude move" : "") +
          ".",
      )
    }
    const { net, runs, production } = report.flows || {}
    if (net && runs && production) {
      const balance = net.change + production.change - runs.change
      notes.push(
        "Net imports (" +
          signed(net.change) +
          " b/d), production (" +
          signed(production.change) +
          " b/d) and refinery inputs (" +
          signed(runs.change) +
          " b/d) together left " +
          (Math.abs(balance) < 0.0005
            ? "about the same amount of"
            : amount(balance) + " b/d " + (balance > 0 ? "more" : "less")) +
          " crude available for storage than a week earlier, all else equal. This is a partial balance.",
      )
    }
    if (total)
      notes.push(
        "Total commercial inventories, including other petroleum products, ended at " +
          number(total.level, false) +
          "M (" +
          signed(total.change) +
          " for the week).",
      )
  }
  return notes.length ? "<h3>Balance and trend</h3><p>" + notes.join(" ") + "</p>" : ""
}
export function report(model) {
  const { record: r, state, key, week: w } = model
  const e = state.reports[w]
  const apiLink = r.apiSource === "API" ? API : state.urls[key === "crude" ? "api" : "te_" + key]
  const dated = e
    ? EIA + "archive/" + e.release.slice(0, 4) + "/" + e.release.replaceAll("-", "_") + "/download/"
    : null
  const primary =
    e?.layout === "legacy" ? "../csv/table1.csv" : e?.layout === "workbook" ? "psw01.xls" : "psw01.2.csv"
  const region = e?.layout === "legacy" ? "../csv/table4.csv" : "psw02.2.csv"
  const basis =
    r.basis === "EIA levels"
      ? "Calculated from EIA levels"
      : r.basis === "EIA report"
        ? "Published EIA change"
        : "Awaiting publication"
  let content =
    '<div class="prose"><h2 id="dialog-title">' +
    names[key] +
    '</h2><p class="muted">Week ending ' +
    day(w) +
    " · Million barrels</p>" +
    '<div class="scroll"><table><thead><tr><th>Source</th><th>Actual</th><th>Forecast</th><th>Surprise</th></tr></thead><tbody>' +
    '<tr><td class="api">API</td>' +
    numeric(r.api) +
    numeric(r.apiForecast) +
    numeric(r.apiSurprise) +
    "</tr>" +
    '<tr><td class="eia">EIA</td>' +
    numeric(r.eia) +
    numeric(r.eiaForecast) +
    numeric(r.surprise) +
    "</tr></tbody></table></div>" +
    "<p>API " +
    (r.apiDate ? "· " + day(r.apiDate) + " " : "") +
    "· " +
    esc(r.apiSource || "No observation") +
    "<br>EIA " +
    (r.eiaDate ? "· " + day(r.eiaDate) + " " : "") +
    "· " +
    basis +
    "</p>" +
    '<div class="links">' +
    link(apiLink, "API data") +
    link(state.urls[key], "Forecast calendar") +
    link(dated ? dated + primary : EIA, dated ? "EIA Table 1" : "EIA reports") +
    (dated && key === "cushing" && e.stocks.cushing
      ? link(dated + region, e.layout === "legacy" ? "Table 4" : "Table 2")
      : "") +
    "</div>" +
    "<p>" +
    releaseText(model).body +
    "</p>" +
    context(model)
  if (e) {
    const stocks = e.stocks
    if (stocks.total && key !== "crude")
      content +=
        "<h3>Total commercial inventories</h3><p>" +
        number(stocks.total.level, false) +
        "M barrels, " +
        signed(stocks.total.change) +
        " on the week.</p>"
    if (e.flows && Object.keys(e.flows).length)
      content +=
        '<h3>Flows · million barrels per day</h3><div class="scroll"><table><thead><tr><th>Series</th><th>Level</th><th>Change</th></tr></thead><tbody>' +
        Object.entries(e.flows)
          .filter(([k]) => Object.hasOwn(reportLabels, k))
          .map(
            ([k, v]) =>
              "<tr><td>" +
              reportLabels[k] +
              "</td>" +
              numeric(v.level, "", false) +
              numeric(v.change) +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>"
    if (e.derivedFlows)
      content +=
        '<p class="muted">Some changes are calculated from consecutive weekly EIA observations.</p>'
    if (e.summary)
      content +=
        "<h3>Official EIA summary</h3>" +
        e.summary
          .split(/\n\s*\n/)
          .map((p) => "<p>" + esc(p) + "</p>")
          .join("") +
        link(dated + "summary.txt", "EIA summary")
  } else if (valid(r.eia)) {
    content +=
      "<h3>Historical observation</h3><p>The change comes from consecutive EIA inventory levels. The written report is unavailable here for this week.</p>"
  }
  return content + "</div>"
}
export function methodology(modal = false) {
  return (
    '<div class="prose"><h2 ' +
    (modal ? 'id="dialog-title"' : "") +
    ">Reading the terminal</h2>" +
    "<p>All stocks and changes are in <strong>million barrels</strong> (M). A build adds inventory and a draw reduces it. Commercial crude excludes the Strategic Petroleum Reserve. Cushing is part of commercial crude. Total commercial stocks also include other petroleum products.</p>" +
    "<h3>Forecast surprise</h3><p>Subtract the forecast from the weekly change for that source. A positive surprise means more barrels than expected, even when stocks fell. This can suggest a looser balance. A negative surprise can suggest a tighter one. Inventory changes alone cannot predict prices.</p>" +
    "<h3>EIA − API</h3><p>The spread compares changes for the same reporting Friday. A negative value means EIA reported a smaller build or larger draw. Direction agreement measures how often the signs matched, counting only weeks with both figures.</p>" +
    "<h3>Reading the charts</h3><p>In comparisons, emerald identifies EIA and ruby identifies API. In a spread chart, emerald means EIA was higher and ruby means it was lower. Use the legend to show or hide a series. Short charts cover 12 weeks. A dash or a gap in a line means a value was unavailable.</p>" +
    '<h3>WTI price action</h3><p>Each release is matched to the rolling NYMEX WTI crude futures series (CL=F), in U.S. dollars per barrel. Price candles are emerald for a rise and ruby for a fall. The latest completed bars are delayed. A price move after a report may reflect other news or a contract change. <button class="link" data-action="prices">How returns are measured</button></p>' +
    "<h3>Trends and history</h3><p>Four-week changes sum four consecutive weekly observations. The five-year mean compares EIA levels 52, 104, 156, 208 and 260 weeks earlier. Reported EIA changes take priority. Older changes calculated from consecutive levels can differ slightly due to rounding or revisions.</p>" +
    "<p>Market calendars are matched to official release schedules where possible. Older comparisons use the preceding Friday, checking delayed EIA releases against official history. API estimates can differ from EIA results because the surveys and methods differ.</p></div>"
  )
}
export function sources(state) {
  const labels = {
    api: "API crude & forecast",
    crude: "EIA crude forecast",
    gasoline: "EIA gasoline forecast",
    distillate: "EIA distillate forecast",
    cushing: "EIA Cushing forecast",
    te_cushing: "API Cushing",
    te_gasoline: "API gasoline",
    te_distillate: "API distillates",
  }
  const sourceRow = (title, provider, url, stamp, ok) =>
    "<tr><td>" +
    title +
    "</td><td>" +
    link(url, provider) +
    "</td><td>" +
    (stamp ? day(stamp) + " · " + time(stamp) : "—") +
    '</td><td class="' +
    (ok ? "positive" : "negative") +
    '">' +
    (ok ? "Checked" : stamp ? "Last saved" : "Unavailable") +
    "</td></tr>"
  return (
    '<section class="panel scroll"><table aria-label="Source status"><thead><tr><th>Series</th><th>Provider</th><th>Last successful check</th><th>Status</th></tr></thead><tbody>' +
    sourceRow(
      "U.S. stocks and flows",
      "EIA",
      EIA,
      state.eia.verified,
      !state.eiaIssues.length && state.eia.verified,
    ) +
    sourceRow(
      "Bulletin schedule",
      "API",
      API,
      state.apiVerified,
      !state.apiIssues.length && state.apiVerified,
    ) +
    Object.entries(state.marketFeeds)
      .filter(([k]) => Object.hasOwn(labels, k))
      .map(([k, v]) =>
        sourceRow(
          labels[k],
          k.startsWith("te_") ? "Trading Economics" : "Investing.com",
          state.urls[k],
          v.checked,
          v.ok,
        ),
      )
      .join("") +
    ["hourly", "quarter"]
      .map((k) =>
        sourceRow(
          k === "hourly" ? "WTI futures · 1h" : "WTI futures · 15m",
          "Yahoo Finance",
          WTI,
          state.wti?.[k + "Checked"],
          state.wti?.[k + "Ok"],
        ),
      )
      .join("") +
    "</tbody></table></section>" +
    '<div class="description-grid"><section class="panel prose"><h2>Coverage</h2><p>Investing.com provides publicly reported API crude changes and forecasts. Trading Economics provides dated API figures for gasoline, distillates and Cushing. Its public pages cover the current and previous weeks. The terminal retains these observations as they arrive.</p>' +
    "<p>The API Weekly Statistical Bulletin is normally available to subscribers. The API schedule establishes the expected publication time. Only reported figures count as actuals.</p>" +
    "<p>WTI uses completed, delayed futures bars. Historical comparisons require a reported figure, a dated release time and complete prices over the selected window. The timing for older releases comes from public market calendars. API times are approximate. A comparison with API requires API to precede EIA for the same reporting Friday.</p>" +
    "<h3>Updates</h3><p>" +
    (isStatic
      ? "The scheduled collector checks hourly on Tuesday through Friday from 10:31 a.m. through 7:31 p.m. New York time. This includes Tuesday at 4:31 p.m. for API and Wednesday at 10:31 a.m. for EIA. A visible tab checks one minute after each scheduled release and retries while figures are pending. Sources and publication can lag."
      : "While running, this server checks approximately every minute for 30 minutes after scheduled releases and every 30 minutes otherwise. Refresh requests another source check.") +
    "</p>" +
    "<p>The source table shows the most recent successful checks in this copy. A successful check does not guarantee a new release. All times follow New York local time.</p>" +
    (state.eiaIssues.length || state.apiIssues.length
      ? "<h3>Source notices</h3>" +
        [...state.eiaIssues, ...state.apiIssues].map((s) => "<p>" + esc(s) + "</p>").join("")
      : "") +
    '</section><section class="panel">' +
    methodology() +
    "</section></div>"
  )
}
export const shortcuts =
  '<div class="prose"><h2 id="dialog-title">Keyboard shortcuts</h2><dl class="stats shortcuts">' +
  [
    ["Previous or next week", "←", "→"],
    ["Latest reporting week", "L"],
    ["Switch product", "1 – 4"],
    ["Expand or restore chart", "F"],
    ["Inspect a focused chart", "←", "→"],
    ["Open inspected week", "Enter"],
    ["Refresh data", "R"],
    ["Show shortcuts", "?"],
    ["Close chart or dialog", "Esc"],
  ]
    .map(
      ([label, ...keys]) =>
        '<div class="row"><dt>' +
        label +
        "</dt><dd>" +
        keys.map((k) => "<kbd>" + k + "</kbd>").join(" ") +
        "</dd></div>",
    )
    .join("") +
  "</dl></div>"
