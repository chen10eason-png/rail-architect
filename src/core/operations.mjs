import { buildNetwork, route, distance } from "./network.mjs";
export function evaluate(pack, trips, hours = 18) {
  const passenger = {
      ...pack,
      services: pack.services.filter((s) => s.type !== "freight"),
    },
    network = buildNetwork(passenger),
    freightNetwork = buildNetwork({
      ...pack,
      services: pack.services.filter((s) => s.type === "freight"),
    }),
    stats = Object.fromEntries(
      pack.services.map((s) => [
        s.id,
        { boardings: 0, km: 0, peak: 0, revenue: 0, cost: 0 },
      ]),
    );
  const loads = new Map();
  let served = 0,
    unserved = 0,
    minutes = 0,
    freightServed = 0,
    freightUnserved = 0;
  for (const t of trips) {
    if (!(t.count >= 0)) throw Error("Invalid demand");
    const cargo = t.type === "freight",
      r = route(cargo ? freightNetwork : network, t.from, t.to);
    if (!r || r.minutes > (cargo ? 720 : 360)) {
      if (cargo) freightUnserved += t.count;
      else unserved += t.count;
      continue;
    }
    let [prev, available] = [null, t.count];
    for (const e of r.legs) {
      const s = pack.services.find((s) => s.id === e.service),
        k = e.service + "|" + e.from + "|" + e.to,
        used = loads.get(k) || 0,
        cap =
          (s.departures ?? Math.floor((hours * 60) / s.headway)) * s.capacity;
      available = Math.min(available, Math.max(0, cap - used));
    }
    if (cargo) {
      freightServed += available;
      freightUnserved += t.count - available;
    } else {
      served += available;
      unserved += t.count - available;
      minutes += available * r.minutes;
    }
    for (const e of r.legs) {
      const s = pack.services.find((s) => s.id === e.service),
        k = e.service + "|" + e.from + "|" + e.to,
        load = (loads.get(k) || 0) + available;
      loads.set(k, load);
      const a = stats[e.service];
      if (prev !== e.service) a.boardings += available;
      prev = e.service;
      a.revenue += available * e.km * s.fare;
      a.peak = Math.max(
        a.peak,
        load /
          ((s.departures ?? Math.floor((hours * 60) / s.headway)) *
            s.capacity || 1),
      );
    }
  }
  const stations = new Map(pack.stations.map((s) => [s.id, s]));
  for (const s of pack.services) {
    const a = stats[s.id];
    a.km = s.stops
      .slice(1)
      .reduce(
        (n, b, i) =>
          n +
          (s.distances?.[i] ??
            distance(stations.get(s.stops[i]), stations.get(b))),
        0,
      );
    a.cost =
      a.km *
      s.cost *
      10 *
      (s.departures ?? Math.floor((hours * 60) / s.headway)) *
      2;
  }
  const total = Object.values(stats).reduce(
    (a, b) => ({ revenue: a.revenue + b.revenue, cost: a.cost + b.cost }),
    { revenue: 0, cost: 0 },
  );
  return {
    served,
    unserved,
    freightServed,
    freightUnserved,
    average: served ? minutes / served : 0,
    ...total,
    stats,
  };
}
export function sampleTrips(pack) {
  const ss = pack.stations
      .filter((s) => s.demand > 0)
      .sort((a, b) => b.demand - a.demand)
      .slice(0, 24),
    out = [];
  for (const a of ss)
    for (const b of ss)
      if (a !== b) {
        const km = distance(a, b);
        out.push({
          from: a.id,
          to: b.id,
          count: Math.round(((a.demand * b.demand) / (25 + km)) * 2),
        });
      }
  const byId = new Map(pack.stations.map((s) => [s.id, s]));
  const seen = new Set(out.map((t) => JSON.stringify([t.from, t.to])));
  for (const line of pack.services.filter(
    (l) => l.pieces && l.type !== "freight",
  )) {
    for (let i = 1; i < line.stops.length; i++) {
      const a = byId.get(line.stops[i - 1]),
        b = byId.get(line.stops[i]);
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        const key = JSON.stringify([x.id, y.id]);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          from: x.id,
          to: y.id,
          count: Math.max(
            1,
            Math.round((x.demand * y.demand * 2) / (25 + distance(x, y))),
          ),
        });
      }
    }
  }
  for (const t of pack.freightDemand ?? []) out.push({ ...t, type: "freight" });
  return out;
}
