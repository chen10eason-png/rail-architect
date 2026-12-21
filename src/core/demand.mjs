import { distance } from "./network.mjs";
import { evaluate } from "./operations.mjs";
export const periods = ["早尖峰", "日間與夜間", "晚尖峰"];
const period = (t) => (t >= 420 && t < 540 ? 0 : t >= 1020 && t < 1140 ? 2 : 1);
const blank = () => ({
  served: 0,
  other: 0,
  blocked: 0,
  stranded: 0,
  minutes: 0,
  transfers: 0,
  total: 0,
});
export function catchment(stations, data) {
  const zones = stations
    .filter(
      (s) => !["yard", "shop"].includes(s.site) && !s.id.includes(":cargo:"),
    )
    .map((s) => ({ ...s, pop: 0, walk: 0, jobs: 0, school: 0, tourism: 0 }));
  function nearest(x, y) {
    let best,
      d2 = 6.25;
    for (const z of zones) {
      const dy = (z.lat - y) * 111;
      if (Math.abs(dy) > 2.5) continue;
      const d = dy * dy + ((z.lon - x) * 102) ** 2;
      if (d < d2) {
        d2 = d;
        best = z;
      }
    }
    return [best, Math.sqrt(d2)];
  }
  for (const [x, y, n] of data.cells) {
    const [z, d] = nearest(x, y);
    if (z) {
      z.pop += n;
      z.walk += n * d;
    }
  }
  for (const [, x, y, k] of data.poi) {
    const [z] = nearest(x, y);
    if (z)
      z[
        k === "university" ? "school" : k === "attraction" ? "tourism" : "jobs"
      ]++;
  }
  for (const [k, ring] of data.use) {
    if (k === "residential") continue;
    const [z] = nearest(...ring[0]);
    if (z) z.jobs += 2;
  }
  for (const z of zones) {
    z.walk = z.pop ? (z.walk / z.pop) * 13 : 6;
    z.pop += z.growth || 0;
    z.jobs += (z.newJobs || 0) / 500;
    z.jobs += z.demand / 25 + z.pop / 15000;
  }
  return zones;
}
function flows(zones, holiday) {
  const groups = [[], [], []];
  for (const a of zones) {
    const candidates = [];
    for (const b of zones)
      if (a !== b) {
        const km = distance(a, b);
        const weight =
          (b.jobs +
            (holiday ? 8 : 1) * b.tourism +
            (holiday ? 0.1 : 5) * b.school +
            1) /
          (km + 4) ** 1.4;
        candidates.push({ a, b, km, weight });
      }
    candidates.sort((x, y) => y.weight - x.weight);
    const chosen = candidates.slice(0, 5);
    for (const min of [25, 100]) {
      const b = candidates.find((x) => x.km >= min && !chosen.includes(x));
      if (b) chosen.push(b);
    }
    const total = chosen.reduce((n, x) => n + x.weight, 0);
    for (const f of chosen) {
      const purpose =
        f.km > 65
          ? holiday
            ? "觀光"
            : "商務"
          : holiday && f.b.tourism
            ? "觀光"
            : f.b.school && !holiday
              ? "通學"
              : f.b.tourism > f.b.jobs
                ? "觀光"
                : "通勤";
      const n = ((a.pop * 0.34 + a.demand * 6) * f.weight) / total;
      const weights = holiday
        ? [0.15, 0.66, 0.19]
        : purpose === "商務"
          ? [0.23, 0.52, 0.25]
          : [0.37, 0.28, 0.35];
      for (let i = 0; i < 3; i++) {
        const reverse = i === 2;
        groups[i].push({
          ...f,
          a: reverse ? f.b : f.a,
          b: reverse ? f.a : f.b,
          count: Math.round(n * weights[i]),
          purpose: i === 1 && purpose === "通勤" ? "購物" : purpose,
        });
      }
    }
  }
  return groups;
}
// Each station has a concourse node and a separate boarding node per service.
function graph(zones, services, idx, transfer) {
  const ids = new Map(zones.map((s, i) => [s.id, i])),
    adj = zones.map(() => []),
    segments = [];
  for (const l of services) {
    if (l.type === "freight") continue;
    const nodes = new Map();
    for (const id of l.stops) {
      if (nodes.has(id) || !ids.has(id)) continue;
      const k = adj.length;
      nodes.set(id, k);
      adj.push([{ to: ids.get(id), cost: transfer }]);
      adj[ids.get(id)].push({ to: k, cost: 0, board: true });
    }
    for (let i = 1; i < l.stops.length; i++) {
      for (const dir of [1, -1]) {
        const n = l.sections[i - 1][dir][idx];
        if (!n) continue;
        const a = l.stops[dir === 1 ? i - 1 : i],
          b = l.stops[dir === 1 ? i : i - 1];
        if (!nodes.has(a) || !nodes.has(b)) continue;
        const fare = l.distances[i - 1] * l.fare,
          minutes = l.minutes[i - 1],
          wait =
            Math.max(1, Math.min(idx === 1 ? 840 : 120, l.window[idx]) / n) / 2;
        const edge = {
          to: nodes.get(b),
          cost: minutes + fare / 4,
          minutes,
          fare,
          line: l.id,
          a,
          b,
          cap: n * l.capacity,
          want: 0,
          load: 0,
          wait,
        };
        segments.push(edge);
        adj[nodes.get(a)].push(edge);
      }
    }
  }
  return { ids, adj, segments };
}
function paths(g, origin, targets) {
  const start = g.ids.get(origin),
    q = [start],
    seen = new Set([start]),
    dist = new Float64Array(g.adj.length).fill(Infinity),
    prev = [],
    via = [];
  dist[start] = 0;
  for (let j = 0; j < q.length; j++) {
    const u = q[j];
    seen.delete(u);
    for (const e of g.adj[u]) {
      const wait = e.line && via[u]?.board ? e.wait : 0;
      const v = e.to,
        cost = dist[u] + e.cost + wait;
      if (cost >= dist[v]) continue;
      dist[v] = cost;
      prev[v] = u;
      via[v] = e;
      if (!seen.has(v)) {
        seen.add(v);
        q.push(v);
      }
    }
  }
  for (const trip of targets) {
    const edges = [];
    let v = g.ids.get(trip.b.id);
    while (via[v]) {
      if (via[v].line) edges.push(via[v]);
      v = prev[v];
    }
    trip.edges = edges.reverse();
  }
}
export function prepare(board) {
  return board.services.map((l) => {
    const counts = { 1: [0, 0, 0], "-1": [0, 0, 0] },
      plan = board.plans.get(l.id);
    for (const r of plan.runs)
      if (r.legs[0].start < 1440) counts[r.dir][period(r.legs[0].start)]++;
    const { first, last } = plan.o,
      overlap = (a, b) => Math.max(0, Math.min(last, b) - Math.max(first, a));
    const am = overlap(420, 540),
      pm = overlap(1020, 1140);
    const sections = l.stops
      .slice(1)
      .map(() => ({ 1: [0, 0, 0], "-1": [0, 0, 0] }));
    const waits = Array(sections.length).fill(0),
      samples = Array(sections.length).fill(0);
    for (const r of plan.runs) {
      let j = r.dir === 1 ? 0 : sections.length - 1,
        first = true;
      for (const leg of r.legs) {
        if (first && leg.start < 1440) sections[j][r.dir][period(leg.start)]++;
        if (leg.start < 1440) {
          if (leg !== r.legs[0]) waits[j] += leg.wait;
          if (first) samples[j]++;
        }
        const stop = leg.i + (r.dir === 1 ? 1 : 0);
        first =
          stop === plan.o.start || stop === plan.o.end || !plan.o.skip[stop];
        if (first) j += r.dir;
      }
    }
    const minutes = l.minutes.map((t, i) =>
      Math.max(
        0.01,
        t -
          plan.wait / plan.runs.length / sections.length +
          waits[i] / Math.max(1, samples[i]),
      ),
    );
    return {
      ...l,
      minutes,
      sections,
      counts,
      window: [am, last - first - am - pm, pm],
    };
  });
}
export function simulate(pack, zones) {
  const result = evaluate(
    pack,
    (pack.freightDemand || []).map((t) => ({ ...t, type: "freight" })),
  );
  const holiday = pack.holiday === true,
    transfer = Number.isFinite(pack.transfer) ? Math.max(0, pack.transfer) : 5;
  const groups = flows(zones, holiday),
    daily = blank(),
    parts = [],
    purpose = {};
  for (let i = 0; i < 3; i++) {
    const g = graph(zones, pack.services, i, transfer),
      byOrigin = new Map(),
      summary = blank(),
      stations = {};
    for (const t of groups[i]) {
      if (!byOrigin.has(t.a.id)) byOrigin.set(t.a.id, []);
      byOrigin.get(t.a.id).push(t);
    }
    for (const [id, ts] of byOrigin) paths(g, id, ts);
    for (const t of groups[i]) {
      summary.total += t.count;
      if (!t.edges.length) {
        summary.blocked += t.count;
        continue;
      }
      let time = t.a.walk + t.b.walk,
        fare = 0,
        last = null,
        changes = 0;
      for (const e of t.edges) {
        time += e.minutes;
        fare += e.fare;
        if (last !== e.line) {
          time += e.wait;
          if (last) {
            time += transfer;
            changes++;
          }
          last = e.line;
        }
      }
      const drive =
        (t.km * 60) / (t.km > 50 ? 72 : i === 1 ? 32 : 21) +
        12 +
        (t.km * 3 + 45) / 4;
      const rail = time + fare / (t.purpose === "通學" ? 2.5 : 4);
      const bus = (t.km * 60) / 24 + 16 + t.km * 0.35;
      t.want = Math.round(
        t.count /
          (1 + Math.exp((rail - drive) / 16) + Math.exp((rail - bus) / 16)),
      );
      summary.other += t.count - t.want;
      t.time = time;
      t.changes = changes;
      for (const e of t.edges) e.want += t.want;
    }
    for (const t of groups[i]) {
      if (!t.want) continue;
      const n = Math.floor(
        t.want * Math.min(1, ...t.edges.map((e) => e.cap / e.want)),
      );
      summary.served += n;
      summary.stranded += t.want - n;
      summary.minutes += n * t.time;
      summary.transfers += n * t.changes;
      purpose[t.purpose] = (purpose[t.purpose] || 0) + n;
      const s = (stations[t.a.id] ??= { board: 0, left: 0 });
      s.board += n;
      s.left += t.want - n;
      let last = null;
      for (const e of t.edges) {
        e.load += n;
        const a = result.stats[e.line];
        a.revenue += n * e.fare;
        result.revenue += n * e.fare;
        if (last !== e.line) a.boardings += n;
        last = e.line;
      }
    }
    for (const e of g.segments) {
      const a = result.stats[e.line];
      a.peak = Math.max(a.peak, e.load / e.cap);
    }
    summary.stations = stations;
    summary.hot = g.segments
      .filter((s) => s.want)
      .sort((a, b) => b.want / b.cap - a.want / a.cap)
      .slice(0, 6);
    parts.push(summary);
    for (const k in daily) daily[k] += summary[k];
  }
  return {
    ...result,
    ...daily,
    parts,
    purpose,
    unserved: daily.blocked + daily.stranded,
    average: daily.minutes / (daily.served || 1),
  };
}
