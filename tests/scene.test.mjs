import test from "node:test";
import assert from "node:assert/strict";
import { schedule } from "../src/core/dispatch.mjs";
import { itinerary, locate } from "../src/scene.mjs";
const stations = ["A", "B", "C"].map((id, i) => ({
  id,
  name: id,
  lat: 23 + i * 0.02,
  lon: 120,
}));
const lookup = (id) => stations.find((s) => s.id === id);
function route(dir, skip = false) {
  const service = {
    id: "line",
    type: "commuter",
    stops: ["A", "B", "C"],
    headway: 20,
    distances: [2, 4],
    pieces: [{ kind: "bridge" }, { kind: "tunnel" }],
    dispatch: { skip: [false, skip, false] },
  };
  const plan = schedule({ services: [service], stations }).plans.get("line");
  return itinerary(
    plan,
    plan.runs.find((r) => r.dir === dir),
    lookup,
  );
}
test("回程反轉站序、工程與里程", () => {
  const legs = route(-1);
  assert.deepEqual(
    legs.map((l) => [l.a, l.b, l.kind, l.to]),
    [
      ["C", "B", "tunnel", 4000],
      ["B", "A", "bridge", 6000],
    ],
  );
});
test("停站期間里程不動，抵達終點後停止", () => {
  const legs = route(1),
    [a, b] = legs;
  assert.equal(locate(legs, a.start).z, 0);
  const wait = locate(legs, (a.end + b.start) / 2);
  assert.equal(wait.speed, 0);
  assert.equal(wait.z, 2000);
  assert.equal(locate(legs, b.end + 10).left, 0);
  assert.equal(locate(legs, b.end + 10).speed, 0);
});
test("跳停不標記進站且不中斷行駛", () => {
  for (const dir of [-1, 1]) {
    const legs = route(dir, true);
    assert.equal(legs[0].stop, false);
    assert.equal(legs[1].stop, true);
    assert.ok(locate(legs, legs[0].end - 0.01).speed > 0);
  }
});
test("回放全程位置單調且不超過路程", () => {
  const legs = route(1);
  let prev = 0;
  for (let t = legs[0].start; t < legs[1].end; t += 0.02) {
    const { z, speed } = locate(legs, t);
    assert.ok(z >= prev && z <= 6000 && speed >= 0);
    prev = z;
  }
});
