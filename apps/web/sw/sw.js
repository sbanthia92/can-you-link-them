/* global self, caches, fetch, URL */
/* Five-a-Side Link service worker: plays offline after one visit.
 * The build fills in BUILD and PRECACHE (see vite.config.ts). */
const BUILD = "__BUILD__";
const PRECACHE = /* PRECACHE */ [];
const CACHE = `fsl-${BUILD}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("fsl-") && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Page and game data: newest from the network, the saved copy when offline. */
async function networkFirst(request, fallback) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit =
      (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ||
      (fallback && (await cache.match(fallback)));
    if (hit) return hit;
    throw err;
  }
}

/** Files with a hash in the name never change: the saved copy first. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "./index.html"));
  } else if (url.pathname.includes("/data/") || url.pathname.endsWith(".webmanifest")) {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(cacheFirst(request));
  }
});
