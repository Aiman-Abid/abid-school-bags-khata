const CACHE_NAME = "abid-khata-cloud-v3";

const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./firebase-config.js",
  "./logo.png",
  "./manifest.json"
];

// Install Service Worker

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Remove Old Cache

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) =>
            key.startsWith("abid-khata-") &&
            key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Load Latest Software Version

self.addEventListener("fetch", (event) => {

  if (event.request.method !== "GET") return;

  const isAppAsset = ASSETS.some((asset) =>
    new URL(
      asset,
      self.registration.scope
    ).href === event.request.url
  );

  if (!isAppAsset) return;

  event.respondWith(
    fetch(event.request)
      .then(async (response) => {

        if (response.ok) {
          const copy = response.clone();

          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(event.request, copy);
          } catch (error) {
            console.log("Cache error:", error);
          }
        }

        return response;
      })
      .catch(() =>
        caches.match(event.request)
          .then((response) =>
            response || Response.error()
          )
      )
  );

});