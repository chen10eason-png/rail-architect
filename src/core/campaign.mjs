import { schedule } from "./dispatch.mjs";
import { openBooks } from "./economy.mjs";
export function scenario(initial, m) {
  const line = structuredClone(initial.services.find((l) => l.id === m.line));
  const ids = new Set(line.stops);
  const p = {
    ...structuredClone(initial),
    stations: initial.stations
      .filter((s) => ids.has(s.id))
      .map((s) => ({ ...s })),
    services: m.chapter === 0 ? [] : [line],
    freightDemand: [],
    holiday: m.chapter === 3 && m.rank === 0,
  };
  if (m.chapter === 1 || m.chapter === 3) {
    line.headway = 90;
    line.dispatch = { peak: 90, off: 90, cars: 1 };
  }
  if (m.chapter === 3) p.target = m.referenceBoardings;
  if (m.chapter === 4) {
    p.books = openBooks(schedule(p));
    p.books.base = structuredClone({ ...p, books: undefined });
  }
  return p;
}
export function grade(m, initial, p, board, stats) {
  const ref = initial.services.find((s) => s.id === m.line),
    l = p.services.find((s) => s.id === m.line),
    q = board.plans.get(m.line);
  const label = (id) => {
    const s = initial.stations.find((s) => s.id === id);
    return s.display || s.name;
  };
  const title = label(ref.stops[0]) + " → " + label(ref.stops.at(-1));
  let checks = [];
  if (m.chapter === 0) {
    const lines = p.services.filter((s) => s.type === ref.type && s.pieces);
    const linked = lines.filter(
      (s) =>
        [s.stops[0], s.stops.at(-1)].includes(ref.stops[0]) &&
        [s.stops[0], s.stops.at(-1)].includes(ref.stops.at(-1)),
    );
    const full = linked.filter((s) =>
      [s.stops, [...s.stops].reverse()].some(
        (a) =>
          a.length === ref.stops.length &&
          a.every((id, i) => id === ref.stops[i]),
      ),
    );
    checks = [
      ["用" + initial.types[ref.type].label + "直接連接兩端", !!linked.length],
      ["依序連通全部 " + ref.stops.length + " 站", !!full.length],
      [
        "全線雙線以上，採平面工程",
        full.some((s) =>
          s.pieces.every((x) => x.tracks >= 2 && x.kind === "surface"),
        ),
      ],
    ];
  } else if (m.chapter === 1) {
    const peak = stats.parts[0].served;
    const cars = 4 + m.rank;
    checks = [
      [
        "全線營運，尖峰班距 ≤ 10 分",
        !!q &&
          q.o.peak <= 10 &&
          q.o.start === 0 &&
          q.o.end === l.stops.length - 1 &&
          peak > 0,
      ],
      ["編組至少 " + cars + " 輛", q?.o.cars >= cars],
      [
        "早尖峰雙向各實發至少 10 班",
        !!q &&
          [1, -1].every(
            (dir) =>
              q.runs.filter(
                (r) =>
                  r.dir === dir &&
                  r.legs[0].start >= 420 &&
                  r.legs[0].start < 540,
              ).length >= 10,
          ),
      ],
    ];
  } else if (m.chapter === 2) {
    const s = board.services.find((s) => s.id === m.line),
      n = ref.stops.length;
    const time = s?.minutes.reduce((a, b) => a + b, 0) || 0;
    const target = Math.ceil(
      schedule({
        stations: p.stations,
        services: [ref],
      }).services[0].minutes.reduce((a, b) => a + b, 0) * 0.94,
    );
    checks = [
      [
        "兩端直通，保留至少一個中途站並跳停",
        !!q &&
          q.o.start === 0 &&
          q.o.end === n - 1 &&
          s.stops.length >= 3 &&
          s.stops.length < n,
      ],
      ["高速型，停站不超過 30 秒", q?.o.variant === 2 && q.o.dwell <= 30],
      [
        "全程 ≤ " + target + " 分（目前 " + time.toFixed(1) + " 分）",
        time > 0 && time <= target,
      ],
    ];
  } else if (m.chapter === 3) {
    const n = stats.stats[m.line]?.boardings || 0,
      base = p.target || Infinity;
    checks = [0.45, 0.7, 0.9].map((f) => [
      "本線日上車 ≥ " +
        (Number.isFinite(base) ? Math.ceil(base * f) : "試算中") +
        " 人次（目前 " +
        n +
        "）",
      n >= Math.ceil(base * f) && !!q && q.o.peak < 90,
    ]);
  } else {
    const b = p.books,
      projects = b?.projects || [],
      count = 1 + Math.floor(m.rank / 2);
    checks = [
      [
        "完成 " + count + " 案聯開並開始收租",
        projects.filter((x) => x.age >= 4 && x.residents > 0).length >= count,
      ],
      [
        "新增居民至少 " + count * 30 + " 人",
        projects.reduce((n, x) => n + x.residents, 0) >= count * 30,
      ],
      [
        "連續三月有租金、月底無負債且現金為正",
        b?.ledger.length >= 3 &&
          b.ledger
            .slice(-3)
            .every((r) => r.rent > 0 && r.debt === 0 && r.closing > 0),
      ],
    ];
  }
  let stars = 0;
  for (const [, ok] of checks) {
    if (!ok) break;
    stars++;
  }
  return { title, checks, stars };
}
export const unlocked = (scores, id) => id === 1 || scores[id - 1] > 0;
export function award(scores, id, stars) {
  if (
    !unlocked(scores, id) ||
    !Number.isInteger(stars) ||
    stars < 1 ||
    stars > 3
  )
    return scores;
  return { ...scores, [id]: Math.max(scores[id] || 0, stars) };
}
export function medals(scores) {
  const v = Object.values(scores),
    n = v.length,
    sum = v.reduce((a, b) => a + b, 0);
  return [
    ["初次通車", n >= 1],
    ["支線先鋒", n >= 6],
    ["調度達人", n >= 12],
    ["快線專家", n >= 18],
    ["客流策士", n >= 24],
    ["全島營運家", n >= 30],
    ["完美首秀", v.includes(3)],
    ["九十星大師", sum === 90],
  ];
}
