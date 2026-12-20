export function buildNetwork(pack) {
  const stations = new Map(),
    adjacency = new Map();
  for (const s of pack.stations) {
    if (
      stations.has(s.id) ||
      !Number.isFinite(s.lat) ||
      !Number.isFinite(s.lon)
    )
      throw Error("Invalid station " + s.id);
    stations.set(s.id, s);
    adjacency.set(s.id, []);
  }
  for (const service of pack.services) {
    if (
      !(service.headway > 0) ||
      !(service.speed > 0) ||
      service.stops.length < 2
    )
      throw Error("Invalid service " + service.id);
    for (let i = 1; i < service.stops.length; i++) {
      const a = service.stops[i - 1],
        b = service.stops[i];
      if (!stations.has(a) || !stations.has(b) || a === b)
        throw Error("Invalid segment");
      const km =
        service.distances?.[i - 1] ??
        distance(stations.get(a), stations.get(b));
      const edge = {
        service: service.id,
        minutes:
          service.minutes?.[i - 1] ??
          (km / service.speed) * 60 + (service.dwell ?? 1),
        wait: service.headway / 2,
        km,
      };
      adjacency.get(a).push({ ...edge, to: b });
      if (service.bidirectional !== false)
        adjacency.get(b).push({ ...edge, to: a });
    }
  }
  return { stations, adjacency };
}
export function distance(a, b) {
  const r = Math.PI / 180,
    dlat = (b.lat - a.lat) * r,
    dlon = (b.lon - a.lon) * r;
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dlon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function route(network, from, to, transferMinutes = 5) {
  if (!network.stations.has(from) || !network.stations.has(to)) return null;
  const key = (s, l) => JSON.stringify([s, l]),
    start = key(from, null),
    best = new Map([[start, 0]]),
    prev = new Map(),
    queue = [{ s: from, l: null, c: 0 }];
  while (queue.length) {
    queue.sort((a, b) => b.c - a.c);
    const n = queue.pop(),
      k = key(n.s, n.l);
    if (n.c !== best.get(k)) continue;
    if (n.s === to) {
      const legs = [];
      let p = k;
      while (prev.has(p)) {
        const x = prev.get(p);
        legs.unshift(x.edge);
        p = x.parent;
      }
      return { minutes: n.c, legs };
    }
    for (const e of network.adjacency.get(n.s)) {
      const change = n.l !== e.service,
        c =
          n.c +
          e.minutes +
          (change ? e.wait + (n.l === null ? 0 : transferMinutes) : 0),
        next = key(e.to, e.service);
      if (c < (best.get(next) ?? Infinity)) {
        best.set(next, c);
        prev.set(next, { parent: k, edge: { ...e, from: n.s } });
        queue.push({ s: e.to, l: e.service, c });
      }
    }
  }
  return null;
}
