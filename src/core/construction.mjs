import { distance } from "./network.mjs";
export const works = {
  surface: ["平面", 4],
  elevated: ["高架", 12],
  underground: ["地下", 27],
  bridge: ["跨河橋", 17],
  sea: ["跨海大橋", 38],
  tunnel: ["山岳隧道", 24],
};
export const sites = {
  station: ["車站", 3],
  hub: ["轉乘樞紐", 18],
  yard: ["車輛基地", 24],
  shop: ["維修廠", 12],
};
const mix = (a, b, t) => ({
  lon: a.lon + (b.lon - a.lon) * t,
  lat: a.lat + (b.lat - a.lat) * t,
});
export function curve(a, b, h) {
  if (!h) return [a, b];
  const c = {
    lon: h.lon * 2 - (a.lon + b.lon) / 2,
    lat: h.lat * 2 - (a.lat + b.lat) / 2,
  };
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    return mix(mix(a, c, t), mix(c, b, t), t);
  });
}
export function plan(pack, ids, type, segments) {
  const byId = new Map(pack.stations.map((s) => [s.id, s]));
  let cost = 0,
    km = 0,
    shared = 0;
  const pieces = ids.slice(1).map((to, i) => {
    const from = ids[i],
      a = byId.get(from),
      b = byId.get(to);
    if (!a || !b || from === to) throw Error("請選不同車站");
    let spec = segments[i],
      reuse;
    if (spec.share) {
      for (const line of pack.services) {
        if (line.type !== type) continue;
        const j = line.stops.findIndex(
          (v, k) =>
            (v === from && line.stops[k + 1] === to) ||
            (v === to && line.stops[k + 1] === from),
        );
        if (j >= 0) {
          reuse = { ...line.pieces?.[j], length: line.distances?.[j] };
          break;
        }
      }
    }
    const { kind = "surface", tracks = 2, handle } = reuse || spec;
    const points = curve(a, b, handle),
      length =
        reuse?.length ??
        points.slice(1).reduce((v, p, j) => v + distance(points[j], p), 0);
    if (!Number.isFinite(length) || length < 0.001) throw Error("站距過短");
    const price = reuse
      ? 0
      : length *
        works[kind][1] *
        { 1: 1, 2: 1.6, 4: 2.8 }[tracks] *
        (type === "hsr" ? 1.65 : type === "light-rail" ? 0.65 : 1);
    km += length;
    cost += price;
    if (reuse) shared++;
    return { kind, tracks, handle, length, shared: !!reuse };
  });
  return { cost, km, shared, pieces, distances: pieces.map((p) => p.length) };
}
export function history() {
  const past = [],
    future = [];
  return {
    past,
    future,
    record(p) {
      past.push(structuredClone(p));
      if (past.length > 30) past.shift();
      future.length = 0;
    },
    move(p, redo) {
      const [a, b] = redo ? [future, past] : [past, future];
      if (!a.length) return p;
      b.push(structuredClone(p));
      return a.pop();
    },
    clear() {
      past.length = future.length = 0;
    },
  };
}
