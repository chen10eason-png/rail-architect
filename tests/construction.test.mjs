import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, history, works } from "../src/core/construction.mjs";
const pack = {
  stations: ["a", "b", "c"].map((id, i) => ({
    id,
    lon: 120 + i * 0.1,
    lat: 23,
  })),
  services: [],
};
const spec = { kind: "bridge", tracks: 2, share: true };
const estimate = (s) => plan(pack, ["a", "b"], "metro", [s]);
test("curvature and crossings affect estimates", () => {
  const p = estimate(spec),
    q = estimate({ ...spec, handle: { lon: 120.05, lat: 23.05 } });
  assert.ok(q.km > p.km && q.cost > p.cost);
  for (const kind of Object.keys(works))
    assert.ok(
      estimate({ kind, tracks: 4 }).cost > estimate({ kind, tracks: 1 }).cost,
    );
});
test("ring and reversed shared track", () => {
  const p = plan(
    {
      ...pack,
      services: [{ type: "metro", stops: ["b", "a"], distances: [12] }],
    },
    ["a", "b", "c", "a"],
    "metro",
    [spec, spec, spec],
  );
  assert.equal(p.shared, 1);
  assert.equal(p.distances[0], 12);
  assert.ok(p.cost > 0);
  assert.throws(() => plan(pack, ["a", "a"], "metro", [spec]));
});
test("undo redo and branch invalidate redo", () => {
  let h = history(),
    a = { v: 0 };
  h.record(a);
  a.v = 2;
  a = h.move(a, false);
  assert.equal(a.v, 0);
  a = h.move(a, true);
  assert.equal(a.v, 2);
  h.move(a, false);
  h.record(a);
  assert.equal(h.future.length, 0);
});
import { sampleTrips } from "../src/core/operations.mjs";
test("new low demand stops get trips even outside top 24", () => {
  const stations = Array.from({ length: 26 }, (_, i) => ({
    id: String(i),
    lon: 120 + i * 0.01,
    lat: 24,
    demand: 30 - i,
  }));
  const t = sampleTrips({
    stations,
    services: [{ type: "metro", pieces: [{}], stops: ["24", "25"] }],
  });
  assert.ok(t.some((x) => x.from === "24" && x.to === "25" && x.count > 0));
});
