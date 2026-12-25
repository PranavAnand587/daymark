const CACHE_VERSION = "daymark-v2";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const OFFLINE_URL = "/offline";
const STATIC_URLS = [
  OFFLINE_URL,
  "/icons/daymark-192.png",
  "/icons/daymark-512.png",
  "/icons/daymark-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(fetch("/precache-assets.json", { cache: "no-store" }).then((response) => response.json()).then((assets) => caches.open(STATIC_CACHE).then((cache) => cache.addAll([...STATIC_URLS, ...assets]))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("daymark-") && key !== STATIC_CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/") || request.mode === "navigate") {
    if (request.mode === "navigate" && url.pathname === "/") {
      // Today opens without a network. The page itself holds no data; the blocks come from this device's own copy.
      event.respondWith(fetch(request).then((response) => {
        if (response.ok && !response.redirected) {
          const copy = response.clone();
          event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.put("/", copy)));
        }
        return response;
      }).catch(async () => (await caches.match("/")) || (await caches.match(OFFLINE_URL)) || Response.error()));
    } else if (request.mode === "navigate") {
      event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || new Response("You're offline. Reconnect to see your tasks.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } })));
    }
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.open(STATIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((windows) => windows[0] ? windows[0].focus() : self.clients.openWindow("/")));
});
