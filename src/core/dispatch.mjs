import { distance } from "./network.mjs";
export const models = {
  hsr: ["高速電聯車", 12, 75, 300],
  intercity: ["城際電聯車", 12, 55, 135],
  commuter: ["通勤電聯車", 10, 110, 110],
  metro: ["捷運電聯車", 6, 165, 80],
  "light-rail": ["輕軌電車", 3, 80, 60],
  airport: ["機場電聯車", 5, 100, 105],
  heritage: ["觀光列車", 5, 35, 40],
  freight: ["貨運列車", 12, 40, 80],
};
export function settings(l) {
  const m = models[l.type],
    o = l.dispatch || {};
  const number = (x, min, max, f) =>
    Number.isInteger(x) && x >= min && x <= max ? x : f;
  const first = number(o.first, 0, 1438, 360);
  return {
    first,
    last: number(o.last, first + 1, 1439, 1380),
    peak: number(o.peak, 2, 240, Math.max(2, Math.round(l.headway * 0.7))),
    off: number(o.off, 2, 240, Math.round(l.headway)),
    cars: number(o.cars, 1, 24, m[1]),
    variant: number(o.variant, 0, 2, 0),
    dwell: number(o.dwell, 10, 300, 45),
    skip: l.stops.map(
      (_, i) => i > 0 && i < l.stops.length - 1 && o.skip?.[i] === true,
    ),
    start: number(o.start, 0, l.stops.length - 2, 0),
    end: number(o.end, 1, l.stops.length - 1, l.stops.length - 1),
    delay: number(o.delay, 0, 120, 0),
  };
}
export function departures(o) {
  const times = [];
  for (let t = o.first; t <= o.last;) {
    times.push(t);
    const peak = (t >= 420 && t < 540) || (t >= 1020 && t < 1140);
    const boundary = [420, 540, 1020, 1140].find((x) => x > t) ?? 1440;
    t = Math.min(boundary, t + (peak ? o.peak : o.off));
  }
  return times;
}
export function motion(km, speed, acc = 0.8, depart = true, arrive = true) {
  const count = Number(depart) + Number(arrive);
  if (!count) return { duration: (km * 60) / speed, ramp: 0, brake: 0 };
  const v = Math.min(speed / 3.6, Math.sqrt((2 * km * 1000 * acc) / count)),
    ramp = v / acc / 60;
  return {
    duration: (km * 60) / (v * 3.6) + (ramp * count) / 2,
    ramp: depart ? ramp : 0,
    brake: arrive ? ramp : 0,
  };
}
export function progress({ duration: d, ramp: r, brake: b = r }, t) {
  if (t <= 0) return 0;
  if (t >= d) return 1;
  const span = d - (r + b) / 2;
  if (t < r) return (t * t) / (2 * r * span);
  if (t > d - b) return 1 - (d - t) ** 2 / (2 * b * span);
  return (t - r / 2) / span;
}
export function schedule(pack) {
  const stations = new Map(pack.stations.map((s) => [s.id, s])),
    events = [],
    blocks = new Map(),
    plans = new Map(),
    services = [];
  for (const l of pack.services) {
    const o = settings(l),
      m = models[l.type];
    if (o.end <= o.start) throw Error("區間終點須在起點之後");
    const times = departures(o),
      speed = m[3] * [1, 0.85, 1.1][o.variant],
      capacity = Math.round(m[2] * o.cars * [1, 1.25, 0.8][o.variant]);
    const pieces = [],
      runs = [],
      stops = [l.stops[o.start]],
      distances = [],
      minutes = [];
    let km = 0,
      time = 0;
    for (let i = o.start; i < o.end; i++) {
      const a = l.stops[i],
        b = l.stops[i + 1],
        spec = l.pieces?.[i],
        len = l.distances?.[i] ?? distance(stations.get(a), stations.get(b));
      const key = JSON.stringify([l.type, ...[a, b].sort()]),
        tracks = spec?.tracks || 2;
      const limit = Math.min(
        speed,
        spec?.handle ? 85 : Infinity,
        spec?.kind === "sea" ? 130 : Infinity,
      );
      const { duration, ramp, brake } = motion(
        Math.max(0.001, len),
        limit,
        l.type === "freight" ? 0.35 : 0.8,
        i === o.start || !o.skip[i],
        i + 1 === o.end || !o.skip[i + 1],
      );
      pieces.push({ i, a, b, key, tracks, duration, ramp, brake });
      km += len;
      time += duration;
      if (i + 1 === o.end || !o.skip[i + 1]) {
        stops.push(b);
        distances.push(km);
        minutes.push(time + o.dwell / 60);
        time = km = 0;
      }
    }
    const plan = { o, l, pieces, runs, times, capacity, wait: 0 };
    plans.set(l.id, plan);
    services.push({
      ...l,
      stops,
      distances,
      minutes,
      capacity,
      departures: times.length,
      headway: (o.last - o.first) / times.length,
      cost: l.cost * (0.45 + (0.55 * o.cars) / m[1]),
    });
    for (const t of times)
      for (const dir of l.bidirectional === false ? [1] : [1, -1]) {
        const run = { t, dir, legs: [], planIndex: runs.length };
        runs.push(run);
        events.push({
          at: t + (t === o.first ? o.delay : 0),
          dir,
          run,
          plan,
          index: dir === 1 ? 0 : pieces.length - 1,
        });
      }
  }
  // Earliest ready train reserves the next section. Each station can hold waiting trains.
  const heap = [];
  function push(x) {
    let i = heap.length;
    heap.push(x);
    while (i) {
      let j = (i - 1) >> 1;
      if (heap[j].at <= x.at) break;
      heap[i] = heap[j];
      i = j;
    }
    heap[i] = x;
  }
  for (const e of events) push(e);
  while (heap.length) {
    const e = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let j = i * 2 + 1;
        if (heap[j + 1]?.at < heap[j].at) j++;
        if (last.at <= heap[j].at) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = last;
    }
    const { plan, index, at, dir, run } = e,
      p = plan.pieces[index];
    const key = p.key + (p.tracks === 1 ? "" : p.a < p.b ? dir : -dir);
    const lanes = blocks.get(key) || Array(p.tracks === 4 ? 2 : 1).fill(0);
    const lane = lanes.indexOf(Math.min(...lanes)),
      start = Math.max(at, lanes[lane]),
      end = start + p.duration;
    lanes[lane] = end + 0.25;
    blocks.set(key, lanes);
    plan.wait += start - at;
    run.legs.push({
      ...p,
      ramp: dir === 1 ? p.ramp : p.brake,
      brake: dir === 1 ? p.brake : p.ramp,
      start,
      end,
      wait: start - at,
      lane,
      block: key,
    });
    const next = index + dir;
    if (plan.pieces[next])
      push({
        ...e,
        index: next,
        at:
          end + (plan.o.skip[p.i + (dir > 0 ? 1 : 0)] ? 0 : plan.o.dwell / 60),
      });
  }
  for (const s of services) {
    const q = plans.get(s.id);
    const samples = q.runs
      .filter((r) => r.dir === 1)
      .map((r) => r.legs[0].start % 1440)
      .sort((a, b) => a - b);
    const gaps = samples.map(
      (x, i) => (samples[i + 1] ?? samples[0] + 1440) - x,
    );
    // Use mean within-service waiting time rather than the overnight closure.
    const open = gaps.slice(0, -1);
    if (open.length && samples.at(-1) > samples[0])
      s.headway =
        open.reduce((n, g) => n + g * g, 0) / (samples.at(-1) - samples[0]);
    const delay = q.wait / q.runs.length / s.minutes.length;
    s.minutes = s.minutes.map((t) => t + delay);
  }
  return { plans, services };
}
