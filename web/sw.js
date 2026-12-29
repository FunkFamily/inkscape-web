/* SPDX-License-Identifier: GPL-3.0-or-later */
const CACHE = "inkscape-web-editor-v1";
const PRECACHE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/editor.css",
  "./js/editor.js",
  "./js/engine.js",
  "./js/library.js",
  "./js/register-sw.js",
  "./engine/inkscape-engine.js",
  "./engine/inkscape-engine.wasm",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./samples/two-rects.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

function isApi(url) {
  return url.pathname.startsWith("/api/") || url.pathname === "/mcp" || url.pathname === "/health" || url.pathname === "/healthz";
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isApi(url)) return;

  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(request, fresh.clone());
      }
      return fresh;
    } catch (err) {
      if (request.mode === "navigate") {
        const fallback = await caches.match("./index.html");
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
