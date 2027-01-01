// Static assets are versioned by the Pages builder. The feed is validated separately
// by the page and never placed in the service worker cache.
const root = new URL("./", self.location)
const prefix = "barrel-matters:" + root.pathname + ":"
const cacheName = prefix + "89c650ff58b2"
const index = new URL("index.html", root).href
const paths = new Set(["app.js?v=89c650ff58b2", "ui.js?v=89c650ff58b2", "feed.js?v=89c650ff58b2", "analysis.js?v=89c650ff58b2", "terminal.js?v=89c650ff58b2", "graph.js?v=89c650ff58b2", "price-data.js?v=89c650ff58b2", "price.js?v=89c650ff58b2", "price-chart.js?v=89c650ff58b2", "price.css?v=89c650ff58b2", "style.css?v=89c650ff58b2", "icon.png?v=89c650ff58b2", "barrel.webp?v=89c650ff58b2", "fonts/geist.woff2?v=89c650ff58b2", "fonts/geist-mono.woff2?v=89c650ff58b2"].map((name) => new URL(name, root).href))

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
