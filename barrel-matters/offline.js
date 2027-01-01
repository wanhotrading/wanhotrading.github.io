// Static assets are versioned by the Pages builder. The feed is validated separately
// by the page and never placed in the service worker cache.
const root = new URL("./", self.location)
const prefix = "barrel-matters:" + root.pathname + ":"
const cacheName = prefix + "6f0f1d30f2ad"
const index = new URL("index.html", root).href
const paths = new Set(["app.js?v=6f0f1d30f2ad", "ui.js?v=6f0f1d30f2ad", "feed.js?v=6f0f1d30f2ad", "analysis.js?v=6f0f1d30f2ad", "terminal.js?v=6f0f1d30f2ad", "graph.js?v=6f0f1d30f2ad", "style.css?v=6f0f1d30f2ad", "icon.png?v=6f0f1d30f2ad", "barrel.webp?v=6f0f1d30f2ad", "fonts/geist.woff2?v=6f0f1d30f2ad", "fonts/geist-mono.woff2?v=6f0f1d30f2ad"].map((name) => new URL(name, root).href))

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
