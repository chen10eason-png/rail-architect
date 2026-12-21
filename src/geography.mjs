import { pack as demo } from "./packs/tw/demo.mjs";
const root = new URL("./packs/tw/", import.meta.url);
async function read(name) {
  const r = await fetch(new URL(name, root));
  if (!r.ok) throw Error(name);
  if (name.endsWith(".json")) return r.json();
  const raw = Uint8Array.from(atob(await r.text()), (c) => c.charCodeAt(0));
  return new Response(
    new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
const [network, land, rail, road, river, places, relief] = await Promise.all(
  [
    "services.json",
    "boundary.txt",
    "rail.txt",
    "road.txt",
    "river.txt",
    "places.txt",
    "relief.txt",
  ].map(read),
);
export const population = {
  ...(await read("population.json")),
  poi: places.poi,
  use: places.use,
};
export const initial = {
  ...demo,
  ...network,
  bounds: [117.95, 21.8, 122.15, 26.45],
  quality: "歷史行政界、OSM 軌道與站序資料。彩線為站間示意，貨運及快車為模擬。",
  freightDemand: demo.freightDemand.map((d, i) => ({
    ...d,
    from: i ? "tw:cargo:b" : "tw:cargo:a",
    to: i ? "tw:cargo:a" : "tw:cargo:b",
  })),
  services: network.services.map((s) => ({ ...demo.types[s.type], ...s })),
};
const buffer = document.createElement("canvas"),
  c = buffer.getContext("2d"),
  terrain = document.createElement("canvas");
terrain.width = 310;
terrain.height = 370;
const tc = terrain.getContext("2d");
relief.forEach((row, y) =>
  row.forEach((v, x) => {
    if (v > 0) {
      let slope = (row[x - 1] ?? v) - v;
      tc.fillStyle =
        "hsla(" +
        Math.max(40, 140 - v * 0.7) +
        ",26%," +
        Math.max(15, 34 + v * 0.18 + slope * 0.8) +
        "%,.83)";
      tc.fillRect(x, y, 1, 1);
    }
  }),
);
let key = "";
export function paint(ctx, p, zoom, layer) {
  const signature = [
    p.w,
    p.h,
    ...p.xy(120, 24),
    zoom,
    layer,
    devicePixelRatio,
  ].join("/");
  if (key !== signature) {
    key = signature;
    const d = Math.min(devicePixelRatio, 2);
    buffer.width = p.w * d;
    buffer.height = p.h * d;
    c.scale(d, d);
    function path(lines, stroke, width, fill) {
      c.beginPath();
      for (const line of lines) {
        for (let i = 0; i < line.length; i++) {
          const [x, y] = p.xy(...line[i]);
          i ? c.lineTo(x, y) : c.moveTo(x, y);
        }
      }
      if (fill) {
        c.fillStyle = fill;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke();
      }
    }
    for (const [, rings] of land.counties)
      path(rings, "#8ab398", 0.6, "#456852");
    if (layer !== "plain") {
      let [x, y] = p.xy(119, 25.5);
      c.save();
      c.globalCompositeOperation = "source-atop";
      c.drawImage(terrain, x, y, p.scale * 3.1, p.scale * 3.7);
      c.restore();
    }
    if (zoom > 3)
      for (const [, name, point, rings] of land.towns) {
        path(rings, "#b8cabb55", 0.5);
        if (zoom > 6) {
          c.fillStyle = "#c6d8c5aa";
          c.fillText(name, ...p.xy(...point));
        }
      }
    path(river, "#6099af", zoom > 4 ? 1 : 0.5);
    path(places.lake, null, 0, "#417689");
    if (zoom > 4)
      for (const [type, ring] of places.use)
        path(
          [ring],
          null,
          0,
          type === "industrial" ? "#b3a2a477" : "#cabb9770",
        );
    if (zoom > 2) path(road, "#c8bfa588", 0.85);
    if (layer !== "plain") path(rail, "#e9f2f4", zoom > 6 ? 1.6 : 0.8);
    if (zoom > 10)
      for (const [name, x, y] of places.poi) {
        const [a, b] = p.xy(x, y);
        if (a < 0 || b < 0 || a > p.w || b > p.h) continue;
        c.fillStyle = "#eadfbc";
        c.fillRect(a, b, 3, 3);
        if (zoom > 20) c.fillText(name, a + 5, b);
      }
  }
  ctx.drawImage(buffer, 0, 0, p.w, p.h);
}
