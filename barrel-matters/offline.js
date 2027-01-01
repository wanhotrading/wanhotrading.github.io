// Static assets are versioned by the Pages builder. The feed is validated separately
// by the page and never placed in the service worker cache.
const root = new URL("./", self.location)
const prefix = "barrel-matters:" + root.pathname + ":"
const cacheName = prefix + "dbc6a23aa488"
const index = new URL("index.html", root).href
const paths = new Set(["app.js?v=dbc6a23aa488", "ui.js?v=dbc6a23aa488", "feed.js?v=dbc6a23aa488", "analysis.js?v=dbc6a23aa488", "terminal.js?v=dbc6a23aa488", "graph.js?v=dbc6a23aa488", "price-data.js?v=dbc6a23aa488", "price.js?v=dbc6a23aa488", "price-chart.js?v=dbc6a23aa488", "price.css?v=dbc6a23aa488", "style.css?v=dbc6a23aa488", "icon.png?v=dbc6a23aa488", "barrel.webp?v=dbc6a23aa488", "fonts/geist.woff2?v=dbc6a23aa488", "fonts/geist-mono.woff2?v=dbc6a23aa488"].map((name) => new URL(name, root).href))

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.addAll([index, ...paths])
      await self.skipWaiting()
    })(),
  )
})
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
async function loadPage(request) {
  const controller = new AbortController()
  const limit = setTimeout(() => controller.abort(), 6500)
  try {
    const response = await fetch(request, { signal: controller.signal })
    if (response.ok || response.status < 500) return response
    return (await caches.match(index, { cacheName })) || response
  } catch (error) {
    const saved = await caches.match(index, { cacheName })
    if (saved) return saved
    throw error
  } finally {
    clearTimeout(limit)
  }
}
self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== root.origin) return
  if (
    request.mode === "navigate" &&
    (url.pathname === root.pathname || url.pathname === root.pathname + "index.html")
  ) {
    event.respondWith(loadPage(request))
  } else if (paths.has(url.href)) {
    event.respondWith(caches.match(request, { cacheName }).then((asset) => asset || fetch(request)))
  }
})
