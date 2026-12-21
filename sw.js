const key = "rail-architect-tw-interface-12b",
  files = [
    "./src/interface.mjs",
    "./interface.css",
    "./src/viewer.mjs",
    "./src/scene.mjs",
    "./icon.svg",
    "./apple.png",
    "./src/core/campaign.mjs",
    "./src/packs/tw/missions.mjs",
    "./src/core/economy.mjs",
    "./src/core/demand.mjs",
    "./src/demand-worker.mjs",
    "./src/packs/tw/population.json",
    "./src/core/dispatch.mjs",
    "./src/core/construction.mjs",
    "./sources.html",
    "./src/geography.mjs",
    "./src/packs/tw/services.json",
    "./src/packs/tw/boundary.txt",
    "./src/packs/tw/rail.txt",
    "./src/packs/tw/road.txt",
    "./src/packs/tw/river.txt",
    "./src/packs/tw/places.txt",
    "./src/packs/tw/relief.txt",
    "./",
    "./index.html",
    "./style.css",
    "./manifest.webmanifest",
    "./src/app.mjs",
    "./src/core/network.mjs",
    "./src/core/operations.mjs",
    "./src/packs/tw/demo.mjs",
  ];
// Keep the current release usable until the whole new pack has downloaded.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      await cache.addAll(
        files.map((url) => new Request(url, { cache: "reload" })),
      );
      const entry = await fetch("./index.html?release=" + key, {
        cache: "no-store",
      });
      const html = await entry.clone().text();
      if (
        !entry.ok ||
        !html.includes("PHASE 12.0.1") ||
        !html.includes("interface.css")
      )
        throw Error("Inconsistent release");
      await cache.put("./index.html", entry.clone());
      await cache.put("./", entry);
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((k) => k.startsWith("rail-architect-") && k !== key)
          .map((k) => caches.delete(k)),
      );
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "release") event.ports[0]?.postMessage(key);
});
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(self.registration.scope))
    return;
  if (url.pathname.endsWith("/update.html")) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(key);
      const hit = await cache.match(request, {
        ignoreSearch: request.mode === "navigate",
      });
      return hit || fetch(request);
    })(),
  );
});
