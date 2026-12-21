import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulate, catchment, prepare } from "../src/core/demand.mjs";
import { schedule } from "../src/core/dispatch.mjs";
const stations = ["a", "b", "c"].map((id, i) => ({
  id,
  lat: 24,
  lon: 121 + i * 0.1,
  demand: 50,
}));
const data = {
  poi: [],
  use: [],
  cells: stations.map((s) => [s.lon, s.lat, 50000]),
};
const zones = catchment(stations, data);
function model({
  fare = 1,
  cars = 6,
  headway = 10,
  transfer = 5,
  holiday = false,
  stop = false,
} = {}) {
  const services = stop
    ? []
    : ["a", "b"].map((id, i) => ({
        id,
        type: "metro",
        stops: [id, stations[i + 1].id],
        speed: 60,
        headway,
        dispatch: { cars, peak: headway, off: headway },
        distances: [10],
        cost: 1,
        fare,
      }));
  return simulate(
    {
      stations,
      services: prepare(schedule({ stations, services })),
      transfer,
      holiday,
    },
    zones,
  );
}
test("population totals and grid reconcile", () => {
  const pop = JSON.parse(readFileSync("src/packs/tw/population.json"));
  assert.equal(Object.keys(pop.totals).length, 368);
  assert.equal(
    pop.cells.reduce((a, c) => a + c[2], 0) +
      Object.values(pop.unmapped).reduce((a, b) => a + b, 0),
    23299132,
  );
});
test("journeys conserved in each window", () => {
  for (const s of [model(), model({ holiday: true }), model({ stop: true })])
    for (const p of s.parts)
      assert.equal(p.total, p.served + p.blocked + p.stranded + p.other);
});
test("price and transfer sensitivity", () => {
  assert.ok(model({ fare: 6 }).served < model().served);
  assert.ok(model({ transfer: 30 }).transfers < model().transfers);
});
test("more trains relieve bottleneck", () => {
  const a = model({ cars: 1, headway: 30 }),
    b = model({ cars: 1, headway: 12 });
  assert.ok(a.stranded > 0 && b.served > a.served);
  assert.ok(Object.values(a.stats).every((s) => s.peak <= 1));
});
test("closure and weekend", () => {
  const a = model({ stop: true });
  assert.equal(a.blocked, a.total);
  assert.equal(a.served, 0);
  assert.notEqual(
    model({ holiday: true }).parts[0].total,
    model().parts[0].total,
  );
});
test("overscheduled trains do not lose every passenger through origin queue delays", () => {
  assert.ok(model({ cars: 1, headway: 5 }).served > 0);
});
