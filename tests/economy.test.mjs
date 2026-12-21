import test from "node:test";
import assert from "node:assert/strict";
import {
  unit,
  limit,
  openBooks,
  borrow,
  develop,
  quote,
  spend,
  forecast,
  closeMonth,
  annual,
  fleet,
} from "../src/core/economy.mjs";
import { catchment } from "../src/core/demand.mjs";
const board = (cars = 4) => ({
  plans: new Map([
    [
      "a",
      {
        l: { type: "metro" },
        o: { cars },
        runs: [0, 15, 40].map((t) => ({ legs: [{ start: t, end: t + 10 }] })),
      },
    ],
  ]),
});
const create = () => ({
  books: openBooks(board()),
  stations: [{ id: "a", name: "A", lat: 23, lon: 120, demand: 10 }],
  services: [{ type: "metro", stops: ["a", "b"] }],
});
const stats = {
  revenue: 2000000,
  cost: 1000000,
  parts: [{ stations: { a: { board: 400 } } }],
};
test("turnaround and spare stock", () => {
  let b = openBooks(board());
  assert.equal(fleet(board()).metro, 8);
  let q = quote(b, board(5), 3);
  assert.equal(q.vehicles, 1.3 * unit);
  spend(b, q);
  assert.equal(quote(b, board(3)).total, 0);
  assert.equal(b.cash, 2995.7 * unit);
});
test("no charge on insufficient funds", () => {
  let b = openBooks(board()),
    prev = structuredClone(b);
  assert.throws(() => spend(b, quote(b, board(), 3010)));
  assert.deepEqual(prev, b);
});
test("credit limit, interest, repayment and cash reconciliation", () => {
  let p = create(),
    b = p.books;
  borrow(b, limit);
  assert.throws(() => borrow(b, 1));
  borrow(b, -limit / 2);
  assert.equal(forecast(p, stats).row.interest, ((limit / 2) * 0.03) / 12);
  let r = closeMonth(p, stats);
  assert.equal(r.closing, r.opening + r.financing + r.net);
  assert.throws(() => borrow(b, -limit));
});
test("investment is separate from profit, rent starts month four, annual totals roll over", () => {
  let p = create();
  develop(p, "a");
  assert.throws(() => develop(p, "a"));
  assert.throws(() => develop(p, "b"));
  for (let i = 0; i < 13; i++) closeMonth(p, stats);
  let l = p.books.ledger;
  assert.equal(l[0].property, 12 * unit);
  assert.equal(l[2].rent, 0);
  assert.ok(l[3].rent > 0);
  assert.equal(p.books.projects[0].residents, 200);
  let years = annual(l);
  assert.equal(years[0].months, 12);
  assert.equal(years[1].months, 1);
  assert.equal(years[0].closing, years[1].opening);
  assert.equal(years[0].net, years[0].closing - years[0].opening + 12 * unit);
});
test("residential growth and jobs feed catchment", () => {
  let p = create(),
    data = { cells: [], poi: [], use: [] },
    z = catchment(p.stations, data)[0];
  Object.assign(p.stations[0], { growth: 200, newJobs: 300 });
  let v = catchment(p.stations, data)[0];
  assert.equal(v.pop - z.pop, 200);
  assert.ok(v.jobs > z.jobs);
});
test("bad opening balance prevents month close", () => {
  let p = create();
  p.books.cash--;
  assert.throws(() => closeMonth(p, stats));
  assert.equal(p.books.month, 1);
});
import { recovery } from "../src/core/economy.mjs";
test("retired assets stop incurring maintenance and no double count of sunk cost", () => {
  const p = create();
  p.services[0].capital = unit;
  assert.equal(forecast(p, stats).row.infrastructure, 50000);
  assert.equal(recovery(p.services[0], { revenue: 0, cost: 1 }), "未回收");
  p.services = [];
  assert.equal(forecast(p, stats).row.infrastructure, 0);
});
