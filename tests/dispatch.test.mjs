import test from "node:test";
import assert from "node:assert/strict";
import {
  schedule,
  progress,
  motion,
  departures,
} from "../src/core/dispatch.mjs";
const line = {
  id: "m",
  type: "metro",
  stops: ["a", "b", "c"],
  headway: 10,
  cost: 1,
  distances: [2, 2],
  dispatch: { first: 420, last: 450, peak: 10 },
};
const run = (tracks, dispatch = {}) =>
  schedule({
    stations: [],
    services: [
      {
        ...line,
        pieces: [{ tracks }, { tracks }],
        dispatch: { ...line.dispatch, ...dispatch },
      },
    ],
  });
test("peak and off peak boundaries", () =>
  assert.deepEqual(
    departures({ first: 410, last: 440, peak: 5, off: 10 }),
    [410, 420, 425, 430, 435, 440],
  ));
test("single track protects opposing movements", () => {
  const q = run(1, { peak: 2 }).plans.get("m"),
    lanes = new Map();
  for (const l of q.runs
    .flatMap((x) => x.legs)
    .sort((a, b) => a.start - b.start)) {
    assert.ok(l.start >= (lanes.get(l.block) || 0));
    lanes.set(l.block, l.end);
  }
  assert.ok(q.wait > run(2, { peak: 2 }).plans.get("m").wait);
  assert.ok(
    run(2, { peak: 2 }).plans.get("m").wait >
      run(4, { peak: 2 }).plans.get("m").wait,
  );
});
test("express through movement and capacity", () => {
  const a = run(2),
    b = run(2, { skip: [false, true, false], cars: 8 });
  assert.deepEqual(b.services[0].stops, ["a", "c"]);
  assert.deepEqual(b.services[0].distances, [4]);
  assert.equal(b.services[0].capacity, 1320);
  assert.ok(
    b.plans.get("m").runs[0].legs[1].end < a.plans.get("m").runs[0].legs[1].end,
  );
});
test("short turn and failure", () => {
  const b = run(2, { start: 1, delay: 12 });
  assert.ok(b.plans.get("m").runs[0].legs[0].start >= 432);
  assert.deepEqual(b.services[0].stops, ["b", "c"]);
  assert.throws(() => run(2, { start: 1, end: 1 }));
});
test("motion monotonic for all stop patterns", () => {
  for (const a of [true, false])
    for (const b of [true, false]) {
      const m = motion(0.1, 100, 0.8, a, b);
      let last = 0;
      for (let i = 0; i <= 100; i++) {
        const x = progress(m, (m.duration * i) / 100);
        assert.ok(x >= last && x <= 1);
        last = x;
      }
      assert.equal(progress(m, m.duration), 1);
    }
});
