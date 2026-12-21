import { missions } from "../src/packs/tw/missions.mjs";
import { scenario, grade } from "../src/core/campaign.mjs";
import { schedule } from "../src/core/dispatch.mjs";
import { prepare, catchment, simulate } from "../src/core/demand.mjs";
import { types } from "../src/packs/tw/demo.mjs";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
const read = (f) => fs.readFileSync("src/packs/tw/" + f);
const initial = JSON.parse(read("services.json"));
initial.types = types;
initial.services = initial.services.map((l) => ({ ...types[l.type], ...l }));
const data = {
  ...JSON.parse(read("population.json")),
  ...JSON.parse(
    gunzipSync(Buffer.from(read("places.txt").toString(), "base64")),
  ),
};
import { develop, closeMonth } from "../src/core/economy.mjs";
import { award, unlocked, medals } from "../src/core/campaign.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("星數保留最佳成績，逐關開放", () => {
  let scores = award({}, 2, 3);
  assert.deepEqual(scores, {});
  for (const m of missions) {
    assert.ok(unlocked(scores, m.id));
    scores = award(scores, m.id, 3);
    scores = award(scores, m.id, 1);
  }
  assert.ok(medals(scores).every((x) => x[1]));
});
for (const m of missions)
  test(m.name, () => {
    const p = scenario(initial, m),
      l = p.services[0],
      area = catchment(p.stations, data);
    function run() {
      let b = schedule(p),
        s = simulate({ ...p, services: prepare(b) }, area);
      return [grade(m, initial, p, b, s), s];
    }
    assert.equal(run()[0].stars, 0);
    if (!m.chapter) {
      const ref = initial.services.find((x) => x.id === m.line);
      p.services.push({
        ...ref,
        pieces: ref.stops.slice(1).map(() => ({ kind: "surface", tracks: 2 })),
      });
    } else if (m.chapter === 4) {
      const s = run()[1];
      for (const [id] of Object.entries(s.parts[0].stations)
        .sort((a, b) => b[1].board - a[1].board)
        .slice(0, 1 + Math.floor(m.rank / 2)))
        develop(p, id);
      for (let i = 0; i < 10; i++) closeMonth(p, s);
    } else
      l.dispatch = {
        peak: m.chapter === 2 ? 60 : 8,
        off: m.chapter === 2 ? 60 : 12,
        cars: 10,
        variant: 2,
        dwell: 20,
        skip: m.chapter === 2 ? l.stops.map((_, i) => i % 2 === 1) : [],
      };
    const g = run()[0];
    assert.equal(g.stars, 3, JSON.stringify(g.checks));
  });
