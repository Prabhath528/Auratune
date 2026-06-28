/* Auratune service worker.
   Caches the static app shell so the install prompt is available and the
   UI still loads when offline. API calls (/api/...) and audio streaming
   always go to the network -- we never want to serve stale music data. */

const CACHE_NAME = "auratune-shell-v1";
const APP_SHELL = [
  "/index.html",
  "/login.html",
  "/signup.html",
  "/creator-studio.html",
  "/css/styles.css",
  "/css/auth.css",
  "/css/studio.css",
  "/js/config.js",
  "/js/api.js",
  "/js/common.js",
  "/js/auth.js",
  "/js/player.js",
  "/js/weather.js",
  "/js/app.js",
  "/js/creator-studio.js",
  "/js/pwa.js",
  "/manifest.json",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Never intercept API calls or uploaded media -- always live network data.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/")) {
    return;
  }

  if (event.request.method !== "GET") return;

  // Root path serves the same file as /index.html (FastAPI's StaticFiles
  // does this server-side); mirror that so the cache lookup matches too.
  const cacheKey = url.pathname === "/" ? "/index.html" : event.request;

  event.respondWith(
    caches.match(cacheKey).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});
