const key = "rail-architect-tw-interface-12a",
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
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(key).then((c) => c.addAll(files))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks
            .filter((k) => k.startsWith("rail-architect-") && k !== key)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    new URL(e.request.url).origin === location.origin
  )
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
