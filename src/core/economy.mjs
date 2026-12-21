// All money is in whole game currency units. Stock is counted in cars by type.
export const unit = 100000000,
  limit = 2000 * unit;
const carPrice = {
  hsr: 2,
  intercity: 0.85,
  commuter: 0.5,
  metro: 0.65,
  "light-rail": 0.45,
  airport: 0.75,
  heritage: 0.3,
  freight: 0.16,
};
export function fleet(board) {
  const events = new Map(),
    stock = {};
  for (const { l, o, runs } of board.plans.values()) {
    if (!events.has(l.type)) events.set(l.type, []);
    for (const r of runs)
      events
        .get(l.type)
        .push([r.legs[0].start, o.cars], [r.legs.at(-1).end + 10, -o.cars]);
  }
  for (const [type, list] of events) {
    let busy = 0,
      peak = 0;
    for (const [, delta] of list.sort((a, b) => a[0] - b[0] || a[1] - b[1]))
      peak = Math.max(peak, (busy += delta));
    stock[type] = peak;
  }
  return stock;
}
export function openBooks(board) {
  return {
    cash: 3000 * unit,
    debt: 0,
    stock: fleet(board),
    month: 1,
    ledger: [],
    projects: [],
    build: 0,
    vehicles: 0,
    property: 0,
    financing: 0,
    opening: 3000 * unit,
  };
}
export function quote(books, board, build = 0) {
  const required = fleet(board),
    add = {},
    stock = { ...books.stock };
  let vehicles = 0;
  for (const [k, v] of Object.entries(required)) {
    const n = Math.max(0, v - (stock[k] || 0));
    if (n) {
      add[k] = n;
      stock[k] = v;
      vehicles += Math.round(n * carPrice[k] * unit);
    }
  }
  build = Math.round(build * unit);
  return { build, vehicles, stock, add, total: build + vehicles };
}
export function spend(b, q) {
  if (
    !Number.isSafeInteger(q.total) ||
    q.total < 0 ||
    q.total !== q.build + q.vehicles
  )
    throw Error("估價無效");
  if (q.total > b.cash && q.total > 0)
    throw Error("資金不足，請縮減工程或先融資");
  b.cash -= q.total;
  b.build += q.build;
  b.vehicles += q.vehicles;
  b.stock = q.stock;
}
export function borrow(b, amount) {
  if (
    !Number.isSafeInteger(amount) ||
    !amount ||
    b.debt + amount > limit ||
    b.debt + amount < 0 ||
    (amount < 0 && b.cash + amount < 0)
  )
    throw Error("金額超出可借或可還範圍");
  b.cash += amount;
  b.debt += amount;
  b.financing += amount;
}
export function develop(pack, id) {
  const b = pack.books,
    s = pack.stations.find((s) => s.id === id);
  if (
    !s ||
    !pack.services.some((l) => l.type !== "freight" && l.stops.includes(id)) ||
    b.projects.some((p) => p.id === id)
  )
    throw Error("請選擇尚未開發的客運站");
  if (b.cash < 12 * unit) throw Error("聯合開發資金不足");
  b.cash -= 12 * unit;
  b.property += 12 * unit;
  b.projects.push({ id, age: 0, residents: 0, jobs: 0 });
}
export function forecast(pack, stats) {
  const b = pack.books,
    round = Math.round;
  const revenue = round(stats.revenue * 30),
    running = round(stats.cost * 30);
  const power = round(running * 0.38),
    staff = round(running * 0.42),
    maintenance =
      running -
      power -
      staff +
      Object.values(b.stock).reduce((n, x) => n + x * 12000, 0);
  const infrastructure = round(basis(pack) * 0.0005);
  const cost = power + staff + maintenance + infrastructure;
  let rent = 0;
  const projects = b.projects.map((p) => {
    const demand = stats.parts.reduce(
      (n, s) => n + (s.stations[p.id]?.board || 0),
      0,
    );
    const growth =
      p.age >= 3 && demand > 0
        ? Math.min(120, Math.ceil(Math.sqrt(demand)))
        : 0;
    const residents = Math.min(6000, p.residents + growth),
      jobs = Math.min(3000, p.jobs + Math.ceil(growth * 0.6));
    rent +=
      p.age >= 3 && demand > 0
        ? round(900000 + residents * 900 + jobs * 1500)
        : 0;
    return { ...p, residents, jobs, age: p.age + 1 };
  });
  const interest = round((b.debt * 0.03) / 12),
    operating = revenue + rent - cost,
    net = operating - interest;
  return {
    projects,
    row: {
      month: b.month,
      opening: b.opening,
      revenue,
      rent,
      power,
      staff,
      maintenance,
      infrastructure,
      cost,
      operating,
      interest,
      net,
      build: b.build,
      vehicles: b.vehicles,
      property: b.property,
      financing: b.financing,
      closing: b.cash + net,
      debt: b.debt,
    },
  };
}
function basis(pack) {
  return Math.round(
    [...pack.services, ...pack.stations].reduce(
      (total, item) => total + (item.capital || 0),
      0,
    ),
  );
}
export function recovery(line, stats) {
  const cash = (stats.revenue - stats.cost) * 30 - (line.capital || 0) * 0.0005;
  if (!line.capital) return "—";
  return cash > 0 ? (line.capital / cash / 12).toFixed(1) + " 年" : "未回收";
}
export function closeMonth(pack, stats) {
  const b = pack.books,
    { projects, row } = forecast(pack, stats);
  if (
    !Number.isSafeInteger(row.closing) ||
    row.closing !==
      row.opening +
        row.financing -
        row.build -
        row.property -
        row.vehicles +
        row.net
  )
    throw Error("資金帳不平，暫停結算");
  b.ledger.push(row);
  b.month++;
  b.cash = b.opening = row.closing;
  b.build = b.vehicles = b.property = b.financing = 0;
  b.projects = projects;
  return row;
}
export function annual(ledger) {
  const years = [];
  for (const r of ledger) {
    const i = Math.floor((r.month - 1) / 12);
    const y = (years[i] ??= { year: i + 1, months: 0, opening: r.opening });
    y.months++;
    for (const k of [
      "revenue",
      "rent",
      "cost",
      "interest",
      "net",
      "build",
      "vehicles",
      "property",
      "financing",
    ])
      y[k] = (y[k] || 0) + r[k];
    y.closing = r.closing;
    y.debt = r.debt;
  }
  return years;
}
