import { drawer, menu } from "./interface.mjs";
import { viewer } from "./viewer.mjs";
import { missions, chapters } from "./packs/tw/missions.mjs";
import { grade, scenario, award, unlocked, medals } from "./core/campaign.mjs";
import {
  recovery,
  unit,
  limit,
  openBooks,
  spend,
  quote,
  fleet,
  borrow,
  develop,
  forecast,
  closeMonth,
  annual,
} from "./core/economy.mjs";
import { models, progress, schedule } from "./core/dispatch.mjs";
import { history, curve, plan, works, sites } from "./core/construction.mjs";
import { prepare, periods } from "./core/demand.mjs";
import { initial, paint, population } from "./geography.mjs";
import { buildNetwork, route } from "./core/network.mjs";
import { evaluate, sampleTrips } from "./core/operations.mjs";
const $ = (id) => document.getElementById(id),
  fmt = (n) => Math.round(n).toLocaleString("zh-TW"),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
let pack = structuredClone(initial),
  tab = "routes",
  filter = "all",
  selected = [],
  building = false,
  mode = "route",
  zoom = 1,
  ox = 0,
  oy = 0,
  stats,
  highlight = [],
  tick = 0;
try {
  const x = JSON.parse(
    localStorage.getItem("rail-architect:tw:geo1") || "null",
  );
  if (x?.id === initial.id && Array.isArray(x.services)) {
    buildNetwork(x);
    schedule(x);
    pack = x;
  }
} catch {}
const canvas = $("map"),
  ctx = canvas.getContext("2d"),
  pointers = new Map();
let moved = false;
function status(t) {
  $("status").textContent = t;
  $("status").classList.add("show");
  clearTimeout(status.timer);
  status.timer = setTimeout(() => $("status").classList.remove("show"), 3500);
}
let clock = 480,
  rate = 10,
  board,
  chosenLine = "",
  lastTime = performance.now();
const hh = (t) =>
  [Math.floor(t / 60) % 24, Math.floor(t) % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
const hm = (t) => (t >= 1440 ? "+" + Math.floor(t / 1440) + "日 " : "") + hh(t);
function updateClock() {
  const now = performance.now();
  if (!document.hidden)
    clock = (clock + ((now - lastTime) * rate) / 60000) % 1440;
  lastTime = now;
  $("clock").textContent = hh(clock);
}
function trains(l, stations, p) {
  const plan = board.plans.get(l.id);
  if (!plan) return;
  for (const run of plan.runs) {
    const legs = run.legs;
    let t = clock;
    if (t < run.t) t += 1440;
    if (t > legs.at(-1).end) continue;
    let lo = 0,
      hi = legs.length - 1;
    while (lo < hi) {
      let mid = (lo + hi) >> 1;
      if (legs[mid].end < t) lo = mid + 1;
      else hi = mid;
    }
    const leg = legs[lo],
      path = curve(
        stations.get(leg.a),
        stations.get(leg.b),
        l.pieces?.[leg.i]?.handle,
      );
    const v = progress(leg, t - leg.start),
      u = (run.dir === 1 ? v : 1 - v) * (path.length - 1),
      i = Math.min(path.length - 2, Math.floor(u)),
      a = path[i],
      b = path[i + 1];
    const [x, y] = p.xy(
      a.lon + (b.lon - a.lon) * (u - i),
      a.lat + (b.lat - a.lat) * (u - i),
    );
    if (x < 0 || y < 0 || x > p.w || y > p.h) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(
      Math.atan2(a.lat - b.lat, b.lon - a.lon) + (run.dir < 0 ? Math.PI : 0),
    );
    ctx.fillStyle = t < leg.start ? "#ffcb66" : "#fff";
    ctx.strokeStyle = "#183534";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-7, 1, 14, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = l.color;
    ctx.fillRect(-5, 3, 7, 2);
    ctx.restore();
  }
}
function dispatchPanel(panel) {
  const l = pack.services.find((s) => s.id === chosenLine) || pack.services[0];
  if (!l) {
    panel.textContent = "請先建設路線";
    return;
  }
  const { o, runs, times, capacity, wait } = board.plans.get(l.id);
  const station = (i) =>
    esc(lookup(l.stops[i]).display || lookup(l.stops[i]).name);
  const list = (val) =>
    l.stops
      .map(
        (_, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === val ? "selected" : "") +
          ">" +
          station(i) +
          "</option>",
      )
      .join("");
  const input = (key, label, min, max) =>
    "<label>" +
    label +
    '<input id="' +
    key +
    '" type="number" min="' +
    min +
    '" max="' +
    max +
    '" required value="' +
    o[key] +
    '"></label>';
  panel.innerHTML =
    '<div class="field"><select id="line">' +
    pack.services
      .map(
        (v, i) =>
          '<option value="' +
          i +
          '" ' +
          (v === l ? "selected" : "") +
          ">" +
          esc(v.name) +
          "</option>",
      )
      .join("") +
    '</select></div><form id="schedule"><div class="field"><label>車型 · ' +
    models[l.type][0] +
    '</label><select id="variant"><option>標準型</option><option>高容量型</option><option>高速型</option></select></div><div class="pairs">' +
    input("cars", "編組（輛）", 1, 24) +
    input("dwell", "停站（秒）", 10, 300) +
    '<label>首班<input id="first" type="time" required value="' +
    hh(o.first) +
    '"></label><label>末班截止<input id="last" type="time" required value="' +
    hh(o.last) +
    '"></label>' +
    input("peak", "尖峰班距（分）", 2, 240) +
    input("off", "離峰班距（分）", 2, 240) +
    '<label>區間起站<select id="start">' +
    list(o.start) +
    '</select></label><label>區間終站<select id="end">' +
    list(o.end) +
    '</select></label></div><p class="muted">尖峰 07–09、17–19 時。雙向同表，首末班須在同一天。</p><details><summary>停靠站與異常調度</summary><div class="tools"><button type="button" id="local">各站停</button><button type="button" id="fast">隔站快車</button></div>' +
    input("delay", "首班故障延誤（分）", 0, 120) +
    '<div id="stops"></div></details><button class="full" type="submit">套用班表</button><div id="msg" role="status"></div></form><h3>現行班表</h3><p>每方向 ' +
    times.length +
    " 班 · 每列 " +
    capacity +
    (l.type === "freight" ? " 噸" : " 人") +
    "<br>平均區間待避 " +
    (wait / runs.length).toFixed(1) +
    ' 分／列</p><select class="full" id="run"></select><div id="times"></div>';
  $("variant").selectedIndex = o.variant;
  $("line").onchange = (e) => {
    chosenLine = pack.services[+e.target.value].id;
    render();
  };
  const stops = () => {
    $("stops").innerHTML = l.stops
      .map((_, i) =>
        i > +$("start").value && i < +$("end").value
          ? '<label><input type="checkbox" data-stop="' +
            i +
            '" ' +
            (o.skip[i] ? "" : "checked") +
            ">" +
            station(i) +
            "</label>"
          : "",
      )
      .join("");
  };
  stops();
  $("start").onchange = $("end").onchange = stops;
  for (const id of ["local", "fast"])
    $(id).onclick = () =>
      panel
        .querySelectorAll("[data-stop]")
        .forEach((el, i) => (el.checked = id === "local" || i % 2 === 1));
  $("schedule").onsubmit = (e) => {
    e.preventDefault();
    const d = {
      variant: $("variant").selectedIndex,
      skip: l.stops.map(() => false),
    };
    for (const k of ["start", "end", "peak", "off", "cars", "dwell", "delay"])
      d[k] = +$(k).value;
    for (const k of ["first", "last"]) d[k] = $(k).valueAsNumber / 60000;
    if (d.start >= d.end || d.first >= d.last) {
      $("msg").textContent = "請確認起站在終站之前，首班早於末班。";
      return;
    }
    panel
      .querySelectorAll("[data-stop]")
      .forEach((x) => (d.skip[+x.dataset.stop] = !x.checked));
    if (
      l.stops[d.start] === l.stops[d.end] &&
      !d.skip.some((v, i) => i > d.start && i < d.end && !v)
    ) {
      $("msg").textContent = "環線須保留中途停靠站";
      return;
    }
    if (
      !transact(0, () => {
        l.dispatch = d;
        l.headway = d.off;
      })
    )
      return;
    compute();
    render();
    $("msg").textContent = "已套用，請儲存以保留設定";
  };
  $("run").innerHTML = runs
    .map(
      (r, i) =>
        '<option value="' +
        i +
        '">' +
        hh(r.t) +
        " 往 " +
        station(r.dir === 1 ? o.end : o.start) +
        "</option>",
    )
    .join("");
  $("run").onchange = () => {
    const r = runs[+$("run").value];
    $("times").innerHTML =
      "<p>實發 " +
      hm(r.legs[0].start) +
      "</p>" +
      r.legs
        .map((g) => {
          const j = g.i + (r.dir > 0 ? 1 : 0);
          return (
            '<div class="row route"><span>' +
            station(j) +
            "</span><span>" +
            hm(g.end) +
            (o.skip[j] && j !== o.start && j !== o.end ? " 通過" : "") +
            (g.wait > 0.01 ? " · 前段待避 " + g.wait.toFixed(1) + "分" : "") +
            "</span></div>"
          );
        })
        .join("");
  };
  $("run").onchange();
}

let sequence = 0,
  periodView = 0,
  heat = "off",
  comparison = null;
const worker = new Worker(new URL("./demand-worker.mjs", import.meta.url), {
  type: "module",
});
worker.onerror = () => status("客流計算失敗，請重新載入");
worker.onmessage = ({ data }) => {
  if (data.id !== sequence) return;
  stats = data.result;
  metrics();
  if (tab === "play" && mission) playPanel($("panel"));
  if (mission)
    try {
      saveGame();
    } catch {
      status("挑戰暫存失敗");
    }

  if (tab === "finance") finance($("panel"));
  refreshMission();
  if (tab === "demand") report();
  if (tab === "routes")
    document
      .querySelectorAll("[data-load]")
      .forEach(
        (el) => (el.textContent = fmt(stats.stats[el.dataset.load].boardings)),
      );
  draw();
};
function compute() {
  board = schedule(pack);
  $("ride").disabled = !pack.services.length;
  const id = ++sequence;
  worker.postMessage({
    id,
    data: id === 1 ? population : null,
    pack: {
      ...pack,
      books: undefined,
      stations: pack.stations.map((s) => {
        const project = pack.books?.projects.find((p) => p.id === s.id);
        return project
          ? { ...s, growth: project.residents, newJobs: project.jobs }
          : s;
      }),
      services: prepare(board),
    },
  });
  stats = null;
  $("kpis").innerHTML = '<div class="metric">客流計算中…</div>';
}
function report() {
  if (!$("summary")) return;
  if (!stats) {
    $("summary").textContent = "計算中…";
    return;
  }
  const s = stats.parts[periodView],
    name = (id) => esc(lookup(id)?.name || id);
  const top = Object.entries(s.stations)
    .sort((a, b) => b[1].board - a[1].board)
    .slice(0, 5);
  const row = (k, v) =>
    '<div class="row route"><span>' + k + "</span><b>" + v + "</b></div>";
  $("summary").innerHTML =
    "<h3>全日出行分布</h3>" +
    row("總需求", fmt(stats.total)) +
    row(
      "鐵路分擔率",
      ((100 * stats.served) / (stats.total || 1)).toFixed(1) + "%",
    ) +
    row("其他運具", fmt(stats.other)) +
    row("無可用路線", fmt(stats.blocked)) +
    row("滿載未上車", fmt(stats.stranded)) +
    "<p>" +
    Object.entries(stats.purpose)
      .map(([k, v]) => k + " " + fmt(v))
      .join(" · ") +
    "</p>" +
    (comparison
      ? row("較上次方案運量", fmt(stats.served - comparison.served)) +
        row("損益變化（元）", fmt(stats.revenue - stats.cost - comparison.net))
      : "") +
    "<h3>" +
    periods[periodView] +
    "</h3>" +
    row("搭乘人次", fmt(s.served)) +
    row("轉乘次數", fmt(s.transfers)) +
    row("滯留", fmt(s.stranded)) +
    "<h3>起站運量前五名</h3>" +
    top.map(([id, v]) => row(name(id), fmt(v.board))).join("") +
    "<h3>區間需求／運能</h3>" +
    s.hot
      .map((e) =>
        row(
          name(e.a) + " → " + name(e.b),
          Math.round((100 * e.want) / e.cap) + "%",
        ),
      )
      .join("");
}
function demandPanel(panel) {
  const lines = pack.services.filter((s) => s.type !== "freight");
  panel.innerHTML =
    '<h2>客流與票價</h2><form class="field" id="scenario"><select id="day"><option>平日</option><option>假日</option></select><label>轉乘步行時間（分鐘）</label><input id="walk" type="number" required min="0" max="45" value="' +
    (Number.isFinite(pack.transfer) ? pack.transfer : 5) +
    '">' +
    (lines.length
      ? '<label>每人公里票價（元）</label><select id="fareLine">' +
        lines
          .map(
            (l, i) => '<option value="' + i + '">' + esc(l.name) + "</option>",
          )
          .join("") +
        '</select><input id="fare" type="number" step="0.01" min="0" max="99" required>'
      : "") +
    '<button>套用並比較</button></form><div class="field"><select id="period">' +
    periods.map((v) => "<option>" + v + "</option>").join("") +
    '</select><select id="heat"><option value="off">關閉熱區</option><option value="pop">推估人口</option><option value="board">起站運量</option><option value="left">滯留人次</option></select></div><div id="summary"></div><p class="muted">2025 戶籍人口依道路、住宅與地標推估。通勤、通學、商務、購物及觀光為遊戲模型。早尖峰 07–09，晚尖峰 17–19。滯留未結轉。</p>';
  $("day").selectedIndex = pack.holiday ? 1 : 0;
  if (lines.length) {
    $("fareLine").onchange = () =>
      ($("fare").value = lines[+$("fareLine").value].fare);
    $("fareLine").onchange();
  }
  $("period").selectedIndex = periodView;
  $("period").onchange = (e) => {
    periodView = e.target.selectedIndex;
    report();
    draw();
  };
  $("heat").value = heat;
  $("heat").onchange = (e) => {
    heat = e.target.value;
    draw();
  };
  $("scenario").onsubmit = (e) => {
    e.preventDefault();
    log.record(pack);
    comparison = stats
      ? { served: stats.served, net: stats.revenue - stats.cost }
      : null;
    pack.holiday = !!$("day").selectedIndex;
    pack.transfer = +$("walk").value;
    if (lines.length) lines[+$("fareLine").value].fare = +$("fare").value;
    compute();
    report();
    status("已套用，按儲存保留客流設定");
  };
  report();
}
function demandMap(p) {
  if (tab !== "demand" || heat === "off") return;
  const dot = (lon, lat, n) => {
    if (!n) return;
    const [x, y] = p.xy(lon, lat);
    if (x < 0 || y < 0 || x > p.w || y > p.h) return;
    ctx.beginPath();
    ctx.arc(x, y, Math.min(25, 2 + Math.sqrt(n) * 0.052), 0, 7);
    ctx.fill();
  };
  ctx.fillStyle =
    heat === "left"
      ? "#ff5249b0"
      : heat === "board"
        ? "#36e5d890"
        : "#ffbc503c";
  if (heat === "pop") for (const point of population.cells) dot(...point);
  else if (stats)
    for (const s of pack.stations)
      dot(s.lon, s.lat, stats.parts[periodView].stations[s.id]?.[heat]);
}
function metrics() {
  $("overview").textContent = pack.books ? dollars(pack.books.cash) : "統計";
  $("kpis").innerHTML = [
    ["每日模擬運量", fmt(stats.served) + " 人"],
    ["無路線或滿載", fmt(stats.unserved) + " 人"],
    ["平均旅程", fmt(stats.average) + " 分"],
    ["每日貨運", fmt(stats.freightServed) + " 噸"],
    ["每日營運損益", "NT$ " + fmt(stats.revenue - stats.cost)],
  ]
    .map(
      ([a, b]) =>
        '<div class="metric"><small>' + a + "</small><b>" + b + "</b></div>",
    )
    .join("");
}
function projection() {
  let w = canvas.clientWidth,
    h = canvas.clientHeight,
    [west, south, east, north] = pack.bounds,
    cx = (west + east) / 2,
    cy = (south + north) / 2,
    scale = Math.min(w / (east - west + 0.3), h / (north - south + 0.3)) * zoom;
  return {
    w,
    h,
    scale,
    xy: (lon, lat) => [
      w / 2 + (lon - cx) * scale + ox,
      h / 2 - (lat - cy) * scale + oy,
    ],
    inverse: (x, y) => [
      cx + (x - w / 2 - ox) / scale,
      cy - (y - h / 2 - oy) / scale,
    ],
  };
}
function draw() {
  const p = projection(),
    dpr = devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, p.w, p.h);
  ctx.fillStyle = "#203e43";
  ctx.fillRect(0, 0, p.w, p.h);
  paint(ctx, p, zoom, $("layer").value);
  demandMap(p);
  const stations = new Map(pack.stations.map((s) => [s.id, s]));
  for (const l of pack.services) {
    if (watchLine && watchLine !== l.id) continue;
    if (filter !== "all" && l.type !== filter) continue;
    const coords = l.stops
      .flatMap((id, i) =>
        i
          ? curve(
              stations.get(l.stops[i - 1]),
              stations.get(id),
              l.pieces?.[i - 1]?.handle,
            ).slice(1)
          : [stations.get(id)],
      )
      .map((s) => p.xy(s.lon, s.lat));
    ctx.beginPath();
    coords.forEach((a, i) => (i ? ctx.lineTo(...a) : ctx.moveTo(...a)));
    ctx.strokeStyle = l.color;
    ctx.lineWidth = zoom > 2 ? 3 : 2;
    ctx.globalAlpha = $("layer").value === "tracks" ? 0.08 : 0.78;
    if (l.type === "freight") ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (coords.length > 1 && zoom > 2 && $("layer").value !== "tracks") {
      trains(l, stations, p);
    }
  }
  const active = new Set(
    pack.services
      .filter((l) => filter === "all" || l.type === filter)
      .flatMap((l) => l.stops),
  );
  const labels = [];
  for (const s of pack.stations) {
    if (!active.has(s.id) && !selected.includes(s.id) && filter !== "all")
      continue;
    const [x, y] = p.xy(s.lon, s.lat);
    if (x < 0 || x > p.w || y < 0 || y > p.h) continue;
    const hi = selected.includes(s.id) || highlight.includes(s.id);
    if (
      (!building || zoom < 2) &&
      !s.site &&
      !hi &&
      zoom < 3 &&
      s.demand < 95 &&
      filter === "all"
    )
      continue;
    ctx.beginPath();
    ctx.arc(x, y, hi ? 6 : zoom > 2 ? 3.5 : 2.5, 0, 7);
    ctx.fillStyle = s.site ? "#ffc668" : hi ? "#ffe58a" : "#e4f3e7";
    ctx.fill();
    if (s.site || hi || zoom > 10 || s.demand >= 150) {
      ctx.font = "600 13px system-ui";
      ctx.fillStyle = "#f1f6e9";
      ctx.shadowColor = "#102323";
      ctx.shadowBlur = 3;
      const name = s.display || s.name,
        width = ctx.measureText(name).width,
        tx = Math.min(x + 5, p.w - width - 6);
      if (
        hi ||
        !labels.some(
          ([left, right, yy]) =>
            Math.abs(y - yy) < 16 && left < tx + width + 4 && right > tx - 4,
        )
      ) {
        ctx.fillText(name, tx, y - 5);
        labels.push([tx, tx + width, y]);
      }
      ctx.shadowBlur = 0;
    }
  }
  if (building) overlay(p);
}
let lastScale = 0,
  mainland = true;
function centerIsland() {
  const p = projection();
  zoom = Math.max(
    0.7,
    Math.min((p.w - 55) / 2.25, (p.h - 80) / 3.65) / (p.scale / zoom),
  );
  ox = oy = 0;
  const [x, y] = projection().xy(120.95, 23.62);
  ox = p.w / 2 - x - 10;
  oy = p.h / 2 - y + 17;
  $("focus").selectedIndex = 1;
}
$("dismiss").onclick = () => ($("stationCard").hidden = true);

new ResizeObserver(() => {
  const d = devicePixelRatio || 1;
  const scale = projection().scale / zoom;
  if (lastScale && scale) {
    ox *= scale / lastScale;
    oy *= scale / lastScale;
  }
  if (mainland) centerIsland();
  lastScale = scale;
  canvas.width = canvas.clientWidth * d;
  canvas.height = canvas.clientHeight * d;
  draw();
}).observe(canvas);
setInterval(() => {
  if (!document.hidden && !$("cinema").open && !$("home").open) {
    updateClock();
    draw();
  }
}, 100);
function z(f, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  mainland = false;
  const old = zoom;
  zoom = Math.max(0.7, Math.min(120, zoom * f));
  const r = zoom / old;
  ox = (ox + canvas.clientWidth / 2 - x) * r + x - canvas.clientWidth / 2;
  oy = (oy + canvas.clientHeight / 2 - y) * r + y - canvas.clientHeight / 2;
  draw();
}
$("zin").onclick = () => z(1.5);
$("zout").onclick = () => z(1 / 1.5);
$("resetview").onclick = () => {
  mainland = false;
  zoom = 1;
  ox = oy = 0;
  $("focus").selectedIndex = 0;
  draw();
};
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    z(e.deltaY < 0 ? 1.15 : 0.87, e.offsetX, e.offsetY);
  },
  { passive: false },
);
canvas.onpointerdown = (e) => {
  $("stationCard").hidden = true;
  canvas.setPointerCapture(e.pointerId);
  if (!pointers.size) moved = false;
  pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pointers.size > 1) {
    moved = true;
    drag = -1;
  } else if (building && mode === "route") {
    const p = projection();
    drag = handles().findIndex((h) => {
      if (!h) return false;
      const [x, y] = p.xy(h.lon, h.lat);
      return Math.hypot(x - e.offsetX, y - e.offsetY) < 13;
    });
  }
};
canvas.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return;
  if (drag >= 0) {
    const [lon, lat] = projection().inverse(e.offsetX, e.offsetY);
    parts[drag].handle = { lon, lat };
    moved = true;
    draw();
    return;
  }
  const a = pointers.get(e.pointerId),
    b = [e.offsetX, e.offsetY];
  if (pointers.size === 2) {
    const c = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
    const d = Math.hypot(a[0] - c[0], a[1] - c[1]);
    if (d > 3)
      z(
        Math.hypot(b[0] - c[0], b[1] - c[1]) / d,
        (b[0] + c[0]) / 2,
        (b[1] + c[1]) / 2,
      );
  } else {
    mainland = false;
    ox += b[0] - a[0];
    oy += b[1] - a[1];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) moved = true;
  }
  pointers.set(e.pointerId, b);
};
canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId);
  drag = -1;
  moved = true;
};
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId);
  if (drag >= 0) {
    drag = -1;
    render();
    return;
  }
  if (moved) return;
  const p = projection();
  let best = null,
    dist = building && mode === "site" ? 8 : 16;
  for (const s of pack.stations) {
    if (
      filter !== "all" &&
      !pack.services.some((l) => l.type === filter && l.stops.includes(s.id))
    )
      continue;
    const [x, y] = p.xy(s.lon, s.lat),
      d = Math.hypot(x - e.offsetX, y - e.offsetY);
    if (d < dist) {
      best = s;
      dist = d;
    }
  }
  if (building) {
    const [lon, lat] = p.inverse(e.offsetX, e.offsetY);
    editTap(best, { lon, lat });
  } else if (best) {
    const lines = pack.services.filter(
      (l) => l.stops.includes(best.id) && (!watchLine || l.id === watchLine),
    );
    $("stationCard").hidden = false;
    $("stationTitle").textContent = best.display || best.name;
    $("stationLines").textContent = lines.length
      ? lines.map((l) => l.name).join(" · ")
      : "目前無停靠路線";
  }
  draw();
};
const dollars = (v) =>
  (v / unit).toLocaleString("zh-TW", { maximumFractionDigits: 4 }) + " 億";
function transact(cost, fn) {
  const before = structuredClone(pack),
    oldName = draftName,
    oldSite = siteName;
  try {
    fn();
    if (pack.books) {
      const q = quote(pack.books, schedule(pack), cost);
      if (q.total > 0 && q.total > pack.books.cash)
        throw Error("可用資金不足，請到財務頁融資或縮減規模");
      if (
        q.total &&
        !confirm(
          "工程 " +
            dollars(q.build) +
            "、購車 " +
            dollars(q.vehicles) +
            "（新增 " +
            Object.values(q.add).reduce((a, b) => a + b, 0) +
            " 輛）\n完成後現金 " +
            dollars(pack.books.cash - q.total) +
            "，確定執行？",
        )
      )
        throw Error("已取消，未扣款");
      spend(pack.books, q);
    }
    log.record(before);
    return true;
  } catch (e) {
    pack = before;
    draftName = oldName;
    siteName = oldSite;
    status(e.message);
    render();
    if ($("msg")) $("msg").textContent = e.message;
    return false;
  }
}
function finance(panel) {
  const b = pack.books;
  const row = (k, v) =>
    '<div class="row account"><span>' + k + "</span><b>" + v + "</b></div>";
  if (!b) {
    panel.innerHTML =
      '<h2>自由建設</h2><p>目前不限資金。可沿用現有路網與車隊開始經營，取得 3,000 億元營運資金。新工程與增購車輛會扣款。</p><button class="full" id="startBiz">開始經營</button><p class="muted">經營進度可儲存。返回開局時的自由建設存檔會放棄本次經營變更，建議先匯出。</p>';
    $("startBiz").onclick = () => {
      if (!stats) return status("請等候客流試算");
      const base = structuredClone(pack);
      pack.books = openBooks(board);
      pack.books.base = base;
      log.clear();
      resetDraft();
      render();
      status("經營模式已啟用，請按儲存保留進度");
    };
    return;
  }
  const current = stats ? forecast(pack, stats).row : null;
  const detail = (r) =>
    [
      ["客貨運收入", "revenue"],
      ["聯開租金", "rent"],
      ["電力", "power"],
      ["人事", "staff"],
      ["車輛維修", "maintenance"],
      ["設施維護", "infrastructure"],
      ["營業利益", "operating"],
      ["利息", "interest"],
      ["稅前損益", "net"],
      ["工程含用地", "build"],
      ["購車支出", "vehicles"],
      ["聯開投資", "property"],
      ["融資淨額", "financing"],
      ["期末現金", "closing"],
    ]
      .map(([k, v]) => row(k, dollars(r[v])))
      .join("");
  const ids = new Set(
    pack.services.filter((s) => s.type !== "freight").flatMap((s) => s.stops),
  );
  const stations = pack.stations.filter(
    (s) => ids.has(s.id) && !b.projects.some((p) => p.id === s.id),
  );
  const needs = fleet(board);
  panel.innerHTML =
    "<h2>第 " +
    (1 + Math.floor((b.month - 1) / 12)) +
    " 年 · " +
    (((b.month - 1) % 12) + 1) +
    " 月</h2>" +
    row("現金", dollars(b.cash)) +
    row("借款", dollars(b.debt)) +
    (b.cash < 0 ? "<p>現金不足，請融資或改善收支。</p>" : "") +
    '<div id="outlook">' +
    (current
      ? row("預估月損益", dollars(current.net)) +
        row(
          "營運收支比",
          current.cost
            ? (((current.revenue + current.rent) / current.cost) * 100).toFixed(
                1,
              ) + "%"
            : "—",
        )
      : "客流計算中…") +
    '</div><button id="closeMonth" class="full" ' +
    (!current ? "disabled" : "") +
    '>結算本月</button><p class="muted">依目前客流推算 30 天，結算後不可復原。金額與利率均為遊戲設定。</p>' +
    '<details><summary>月結明細與年度報表</summary><select class="full" id="monthView"><option value="-1">本月預估</option>' +
    b.ledger
      .map((r, i) => '<option value="' + i + '">第 ' + r.month + " 月</option>")
      .reverse()
      .join("") +
    '</select><div id="statement"></div>' +
    annual(b.ledger)
      .reverse()
      .map(
        (y) =>
          "<h3>第 " +
          y.year +
          " 年 · " +
          y.months +
          " 個月</h3>" +
          row("總收入", dollars(y.revenue + y.rent)) +
          row("營運成本", dollars(y.cost)) +
          row("利息", dollars(y.interest)) +
          row("稅前損益", dollars(y.net)) +
          row("資本支出", dollars(y.build + y.property + y.vehicles)) +
          row("期末現金", dollars(y.closing)),
      )
      .join("") +
    "</details>" +
    "<details><summary>銀行融資 · 年息 3%</summary>" +
    row("剩餘額度", dollars(limit - b.debt)) +
    '<div class="field"><input id="amount" aria-label="借還款金額（億元）" type="number" min="1" step="1" value="100"></div><div class="tools"><button id="loan">借入（億）</button><button id="repay">還本（億）</button></div><p>按月底未償本金計息，每月付息，自行還本。</p></details>' +
    "<details><summary>車隊 · 需求／持有輛數</summary>" +
    Object.entries(b.stock)
      .map(([k, v]) =>
        row(esc(pack.types[k]?.label || k), (needs[k] || 0) + " ／ " + v),
      )
      .join("") +
    "<p>增班或延長編組時估算採購，減班保留餘車。</p></details>" +
    "<details><summary>車站聯合開發 · " +
    b.projects.length +
    ' 案</summary><p>每案 12 億元，施工 3 個月，第 4 個月起收租。依起站運量增加住戶與就業。</p><select id="project" class="full">' +
    stations
      .map(
        (s) =>
          '<option value="' +
          esc(s.id) +
          '">' +
          esc(s.display || s.name) +
          "</option>",
      )
      .join("") +
    '</select><button class="full" id="develop" ' +
    (!stations.length ? "disabled" : "") +
    ">投資聯開</button>" +
    b.projects
      .map((p) =>
        row(
          esc(lookup(p.id)?.name || "—"),
          p.age < 3
            ? "施工 " + p.age + "/3"
            : p.residents + " 人 · " + p.jobs + " 職缺",
        ),
      )
      .join("") +
    "</details>" +
    '<details><summary>路線日損益與工程回收期</summary><p class="muted">回收期只計新線工程及維護，不含車站、購車與融資。</p>' +
    (stats
      ? pack.services
          .map((l) => {
            const a = stats.stats[l.id];
            return row(
              esc(l.name),
              fmt(a.revenue - a.cost) + " 元 · " + recovery(l, a),
            );
          })
          .join("")
      : "計算中") +
    '</details><p id="notice" role="status"></p><button class="full" id="exitBiz">還原開局自由存檔</button>';
  $("monthView").onchange = () => {
    const r = b.ledger[+$("monthView").value] || current;
    $("statement").innerHTML = r ? detail(r) : "計算中";
  };
  $("monthView").onchange();
  function change(fn, settle = false) {
    const before = structuredClone(pack);
    try {
      fn();
      if (settle) log.clear();
      else log.record(before);
      if (settle) compute();
      render();
      status("財務已更新，請按儲存保留進度");
    } catch (e) {
      $("notice").textContent = e.message;
      status(e.message);
    }
  }
  for (const id of ["loan", "repay"])
    $(id).onclick = () =>
      change(() => {
        const value = +$("amount").value;
        if (!Number.isSafeInteger(value) || value <= 0)
          throw Error("請輸入正整數億元");
        borrow(b, value * unit * (id === "loan" ? 1 : -1));
      });
  $("develop").onclick = () => {
    if (confirm("確認投入 12 億元？"))
      change(() => develop(pack, $("project").value));
  };
  $("closeMonth").onclick = () => {
    if (stats && confirm("結算第 " + b.month + " 月？本月編輯紀錄將封存。"))
      change(() => closeMonth(pack, stats), true);
  };
  $("exitBiz").onclick = () => {
    if (confirm("放棄本次經營變更，還原到開始經營前？")) {
      pack = b.base;
      log.clear();
      changed("已還原自由建設");
    }
  };
}

function render() {
  const panel = $("panel");
  const opts = pack.stations
      .filter((s) => !["yard", "shop"].includes(s.site))
      .map(
        (s) =>
          '<option value="' +
          esc(s.id) +
          '">' +
          esc(s.display || s.name) +
          "</option>",
      )
      .join(""),
    types = Object.entries(pack.types)
      .map(
        ([id, t]) =>
          '<option value="' + esc(id) + '">' + esc(t.label) + "</option>",
      )
      .join("");
  if (tab === "play") playPanel(panel);
  if (tab === "finance") finance(panel);
  refreshMission();
  if (tab === "demand") demandPanel(panel);
  if (tab === "dispatch") dispatchPanel(panel);
  if (tab === "routes") {
    panel.innerHTML =
      '<h2>鐵道服務</h2><div class="field"><select id="filter"><option value="all">全部運輸系統</option>' +
      types +
      "</select></div>" +
      pack.services
        .filter((s) => filter === "all" || s.type === filter)
        .map(
          (s) =>
            '<div class="route"><div><i class="dot" style="background:' +
            esc(s.color) +
            '"></i>' +
            esc(s.name) +
            '</div><div class="row muted"><span>' +
            s.stops.length +
            " 站 · " +
            '<span data-load="' +
            esc(s.id) +
            '">' +
            (stats ? fmt(stats.stats[s.id].boardings) : "…") +
            "</span>" +
            (s.type === "freight" ? " 噸" : " 人次") +
            '</span><label>離峰 <input data-service="' +
            esc(s.id) +
            '" type="number" min="2" max="240" value="' +
            s.headway +
            '" style="width:64px"> 分</label></div></div>',
        )
        .join("");
    panel.querySelectorAll(".route").forEach((card) => {
      const id = card.querySelector("[data-service]").dataset.service;
      const line = pack.services.find((l) => l.id === id);
      const locate = document.createElement("button");
      locate.textContent = "地圖定位";
      locate.onclick = () => {
        size(0);
        lastScale = projection().scale / zoom;
        fitLine(line.stops);
      };
      const edit = document.createElement("button");
      edit.textContent = "調整班表";
      edit.onclick = () => {
        chosenLine = id;
        go("dispatch");
      };
      const bar = document.createElement("div");
      bar.className = "lineActions";
      bar.append(locate, edit);
      card.append(bar);
    });
    $("filter").value = filter;
    $("filter").onchange = (e) => {
      filter = e.target.value;
      render();
      draw();
    };
    panel.querySelectorAll("[data-service]").forEach(
      (i) =>
        (i.onchange = () => {
          const n = Number(i.value);
          if (Number.isInteger(n) && n >= 2 && n <= 240) {
            const service = pack.services.find(
              (s) => s.id === i.dataset.service,
            );
            if (
              !transact(0, () => {
                service.headway = n;
                if (service.dispatch) service.dispatch.off = n;
              })
            )
              return;
            compute();
            render();
          } else {
            status("班距須為 2 至 240 分鐘");
            render();
          }
        }),
    );
  }
  if (tab === "build") editor(panel);
  if (tab === "build" && mission && mode === "route") {
    const stops = initial.services.find((l) => l.id === mission.line).stops;
    const strip = document.createElement("div");
    strip.className = "gameGrid";
    stops.forEach((id, i) => {
      const b = document.createElement("button");
      b.textContent =
        i + 1 + " " + initial.stations.find((s) => s.id === id).name;
      b.disabled = !lookup(id) || selected.includes(id);
      b.onclick = () => append(id);
      strip.append(b);
    });
    panel.prepend(strip);
  }

  if (tab === "journey") {
    panel.innerHTML =
      '<h2>旅程試算</h2><div class="field"><label>起站</label><select id="from">' +
      opts +
      '</select><label>終站</label><select id="to">' +
      opts +
      '</select><button id="find">尋找路線</button></div><div id="result"></div>';
    $("find").onclick = () => {
      const r = route(
        buildNetwork({
          ...pack,
          services: board.services.filter((s) => s.type !== "freight"),
        }),
        $("from").value,
        $("to").value,
      );
      highlight = r ? r.legs.flatMap((e) => [e.from, e.to]) : [];
      $("result").innerHTML = r
        ? "<b>預估 " +
          fmt(r.minutes) +
          " 分鐘</b><p>" +
          r.legs
            .map(
              (e) =>
                esc(
                  ((s) => s.display || s.name)(
                    pack.stations.find((s) => s.id === e.to),
                  ),
                ) +
                " · " +
                esc(pack.services.find((s) => s.id === e.service).name),
            )
            .join("<br>") +
          "</p>"
        : "目前無連通路線";
    };
  }
  if (tab === "settings") {
    panel.innerHTML =
      "<h2>遊戲設定</h2><p>" +
      esc(pack.quality) +
      '</p><p>營運數値、需求與軌道距離均為示範估算。動畫非真實時刻表。</p><button id="sandbox" class="full">從零開始（清空路線）</button><button id="restore" class="full">重設示範路網</button><button id="export" class="full">匯出存檔</button><label class="field">匯入存檔<input type="file" id="import" accept="application/json"></label>';
    $("sandbox").disabled = $("restore").disabled = !!pack.books;
    $("sandbox").onclick = () => {
      if (confirm("清空目前路線？建議先匯出存檔。")) {
        log.clear();
        resetDraft();
        pack.services = [];
        compute();
        render();
      }
    };
    $("restore").onclick = () => {
      if (confirm("重設示範路網？")) {
        log.clear();
        resetDraft();
        pack = structuredClone(initial);
        compute();
        render();
      }
    };
    $("export").onclick = () => {
      const u = URL.createObjectURL(
          new Blob([JSON.stringify(pack)], { type: "application/json" }),
        ),
        a = document.createElement("a");
      a.href = u;
      a.download = "rail-architect-tw.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    };
    $("import").onchange = async (e) => {
      try {
        const x = JSON.parse(await e.target.files[0].text());
        if (
          !Array.isArray(x.bounds) ||
          x.bounds.length !== 4 ||
          !x.bounds.every(Number.isFinite) ||
          x.id !== initial.id ||
          !Array.isArray(x.stations) ||
          !Array.isArray(x.services) ||
          !x.types ||
          !Array.isArray(x.outline) ||
          !x.services.every(
            (s) =>
              x.types[s.type] &&
              Number.isFinite(s.capacity) &&
              Number.isFinite(s.fare) &&
              Number.isFinite(s.cost) &&
              /^#[0-9a-f]{6}$/i.test(s.color),
          )
        )
          throw Error();
        buildNetwork(x);
        schedule(x);
        evaluate(x, sampleTrips(x));
        if (x.books) {
          if (
            !x.books.base ||
            x.books.base.books ||
            !Array.isArray(x.books.ledger) ||
            !Array.isArray(x.books.projects) ||
            !Number.isSafeInteger(x.books.cash) ||
            !x.books.stock
          )
            throw Error();
          buildNetwork(x.books.base);
          schedule(x.books.base);
        }
        selected = [];
        highlight = [];
        log.clear();
        resetDraft();
        pack = x;
        compute();
        render();
        status("存檔已匯入");
      } catch {
        status("存檔無效");
      }
    };
  }
  if (tab === "demand" && !mission)
    panel.insertAdjacentHTML(
      "afterbegin",
      '<div class="shortcuts"><button data-tool="finance">財務管理</button><button data-tool="journey">旅程試算</button></div>',
    );
  if (tab === "build" && !mission && mode === "route") {
    const picker = document.createElement("div");
    picker.className = "picker";
    picker.innerHTML =
      '<input type="search" id="stationSearch" aria-label="搜尋站名" placeholder="輸入站名，加入路線"><div id="matches"></div>';
    panel.prepend(picker);
    $("stationSearch").oninput = (e) => {
      const term = e.target.value.trim().replaceAll("台", "臺");
      const list = $("matches");
      list.replaceChildren();
      if (!term) return;
      const results = pack.stations
        .filter(
          (s) =>
            !["yard", "shop"].includes(s.site) &&
            (s.name + " " + (s.display || ""))
              .replaceAll("台", "臺")
              .includes(term),
        )
        .slice(0, 8);
      if (!results.length) list.textContent = "查無車站，請換個關鍵字";
      for (const s of results) {
        const b = document.createElement("button");
        b.textContent = "+ " + (s.display || s.name);
        b.onclick = () => {
          append(s.id);
          fitLine(selected);
          $("panel").scrollTop = 0;
        };
        list.append(b);
      }
    };
  }
  if (tab === "build" && !mission && !selected.length && mode === "route")
    panel.insertAdjacentHTML(
      "afterbegin",
      '<p class="hint">點選地圖或搜尋站名，選滿兩站即可試算。</p>',
    );
  draw();
}
const log = history();
let parts = [],
  site = "station",
  siteName = "",
  pin = null,
  drag = -1,
  kind = "surface",
  tracks = 2,
  share = true,
  chosen = "",
  removal = "";
const lookup = (id) => pack.stations.find((s) => s.id === id);
const money = (n) =>
  n.toLocaleString("zh-TW", { maximumFractionDigits: 2 }) + " 億元";
const options = (dict, v) =>
  Object.entries(dict)
    .map(
      ([k, a]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (k === v ? "selected" : "") +
        ">" +
        esc(a[0]) +
        "</option>",
    )
    .join("");
function resetDraft() {
  parts = [];
  selected = [];
  pin = null;
  chosen = removal = "";
  highlight = [];
  drag = -1;
}
function changed(msg) {
  resetDraft();
  compute();
  render();
  status(msg + "，請按儲存保留變更");
}
function commit(cost, fn) {
  if (!transact(cost, fn)) return;
  pack.invested = (pack.invested || 0) + cost;
  changed("已完成");
}
function estimate() {
  return plan(pack, selected, draftType, parts);
}
function append(id) {
  if (id === selected.at(-1)) return;
  if (selected.length) parts.push({ kind, tracks, share });
  selected.push(id);
  try {
    estimate();
  } catch (e) {
    selected.pop();
    parts.pop();
    status(e.message);
  }
  render();
}
function editTap(best, point) {
  if (mode === "route") {
    if (best && !["yard", "shop"].includes(best.site)) append(best.id);
    else status("請點選客運或貨運車站，空白處可在設站工具新增站點");
  } else if (mode === "site") {
    if (best) {
      pin = null;
      render();
      status("位置已有站點，請放大後另選");
      return;
    }
    const [w, s, e, n] = pack.bounds;
    if (point.lon < w || point.lon > e || point.lat < s || point.lat > n) {
      status("超出地圖範圍");
      return;
    }
    pin = point;
    render();
  } else if (best) {
    chosen = best.id;
    removal = "";
    render();
  }
}
function handles() {
  return estimate().pieces.map((v, i) =>
    v.shared
      ? null
      : v.handle ||
        curve(lookup(selected[i]), lookup(selected[i + 1]), {
          lon: (lookup(selected[i]).lon + lookup(selected[i + 1]).lon) / 2,
          lat: (lookup(selected[i]).lat + lookup(selected[i + 1]).lat) / 2,
        })[12],
  );
}
function overlay(p) {
  const pt = (s) => p.xy(s.lon, s.lat);
  ctx.save();
  if (pin) {
    ctx.fillStyle = "#ffd576";
    ctx.beginPath();
    ctx.arc(...pt(pin), 9, 0, 7);
    ctx.fill();
  }
  if (mode === "route") {
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 4]);
    estimate().pieces.forEach((part, i) => {
      ctx.strokeStyle = part.shared ? "#7affc2" : "#ffce68";
      ctx.beginPath();
      curve(lookup(selected[i]), lookup(selected[i + 1]), part.handle).forEach(
        (s, j) => (j ? ctx.lineTo(...pt(s)) : ctx.moveTo(...pt(s))),
      );
      ctx.stroke();
    });
    ctx.setLineDash([]);
    for (const s of handles())
      if (s) {
        const [x, y] = pt(s);
        ctx.fillStyle = "#ffce68";
        ctx.fillRect(x - 6, y - 6, 12, 12);
        ctx.strokeStyle = "#183533";
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 6, y - 6, 12, 12);
      }
  }
  ctx.restore();
}
function editor(panel) {
  const button = (id, label, off = false) =>
    '<button id="' +
    id +
    '" ' +
    (off ? "disabled" : "") +
    ">" +
    label +
    "</button>";
  const bind = (id, fn) => ($(id).onclick = fn);
  let html =
    '<div class="tools">' +
    ["route", "site", "remove"]
      .map(
        (m, i) =>
          '<button id="' +
          m +
          '" class="' +
          (mode === m ? "active" : "") +
          '">' +
          ["鋪軌", "設站與基地", "拆除"][i] +
          "</button>",
      )
      .join("") +
    "</div>";
  if (mode === "site") {
    html +=
      '<div class="field"><select id="site">' +
      options(sites, site) +
      '</select><input maxlength="32" placeholder="設施名稱" id="siteName" value="' +
      esc(siteName) +
      '"></div><p>' +
      (pin
        ? pin.lat.toFixed(4) + "°, " + pin.lon.toFixed(4) + "°"
        : "點地圖空白處定位") +
      " · " +
      money(sites[site][1]) +
      "</p>" +
      button("place", "確認興建", !pin || !siteName.trim());
  } else if (mode === "route") {
    const q = estimate();
    html +=
      '<div class="field"><input id="lineName" maxlength="40" placeholder="路線名稱" value="' +
      esc(draftName) +
      '"><select id="lineType">' +
      options(
        Object.fromEntries(
          Object.entries(pack.types).map(([k, v]) => [k, [v.label]]),
        ),
        draftType,
      ) +
      '</select></div><div class="tools"><select id="kind">' +
      options(works, kind) +
      '</select><select id="tracks">' +
      options({ 1: ["單線"], 2: ["雙線"], 4: ["複複線"] }, String(tracks)) +
      '</select></div><label><input type="checkbox" id="share" ' +
      (share ? "checked" : "") +
      '> 同類路段優先共線</label><p class="muted">依序點站，工程設定套用至下一段。拖曳黃色方塊調彎，綠線為共線。重用交會站可建支線。</p><div id="preview">' +
      q.km.toFixed(2) +
      " km · " +
      money(q.cost) +
      " · 共線 " +
      q.shared +
      ' 段</div><div class="tools">' +
      button("back", "撤回一站", !selected.length) +
      button(
        "loop",
        "閉合環線",
        new Set(selected).size < 3 || selected[0] === selected.at(-1),
      ) +
      button("finish", "確認鋪軌", !q.km) +
      "</div><p>" +
      selected
        .map(
          (id, i) =>
            esc(lookup(id).name) +
            (i < parts.length
              ? " → " +
                (q.pieces[i].shared
                  ? "共線"
                  : works[parts[i].kind][0] + parts[i].tracks + "線") +
                " → "
              : ""),
        )
        .join("") +
      "</p>";
  } else {
    const station = lookup(chosen),
      used = pack.services.filter((l) => l.stops.includes(chosen));
    html +=
      '<p>點選站點或從清單選取路線。</p><div class="field"><select id="removeLine"><option value="">選擇拆除路線</option>' +
      pack.services
        .map(
          (l) =>
            '<option value="' +
            esc(l.id) +
            '" ' +
            (l.id === removal ? "selected" : "") +
            ">" +
            esc(l.name) +
            "</option>",
        )
        .join("") +
      "</select></div>";
    if (station)
      html +=
        "<p>" + esc(station.name) + " · " + used.length + " 條路線使用中</p>";
    html += button(
      "removeNow",
      "確認拆除",
      !removal &&
        (!station ||
          !!used.length ||
          pack.freightDemand?.some((t) => [t.from, t.to].includes(chosen))),
    );
  }
  panel.innerHTML =
    html +
    '<div class="tools">' +
    button("undoBuild", "復原", !log.past.length) +
    button("redoBuild", "重做", !log.future.length) +
    button("clearDraft", "取消草稿") +
    '</div><p class="muted">累計建設 ' +
    money(pack.invested || 0) +
    (pack.books ? " · 現金 " + dollars(pack.books.cash) : "") +
    " · 遊戲估價，拆除不退費</p>";
  for (const m of ["route", "site", "remove"])
    bind(m, () => {
      mode = m;
      pin = null;
      chosen = removal = "";
      render();
    });
  bind("clearDraft", () => {
    resetDraft();
    render();
  });
  for (const id of ["undoBuild", "redoBuild"])
    bind(id, () => {
      pack = log.move(pack, id === "redoBuild");
      changed("建設紀錄已更新");
    });
  if (mode === "route") {
    $("lineName").oninput = (e) => (draftName = e.target.value);
    $("lineType").onchange = (e) => {
      draftType = e.target.value;
      render();
    };
    $("kind").onchange = (e) => (kind = e.target.value);
    $("tracks").onchange = (e) => (tracks = Number(e.target.value));
    $("share").onchange = (e) => (share = e.target.checked);
    bind("back", () => {
      parts.pop();
      selected.pop();
      render();
    });
    bind("loop", () => append(selected[0]));
    bind("finish", () => {
      const q = estimate();
      commit(q.cost, () => {
        pack.services.push({
          ...pack.types[draftType],
          type: draftType,
          id: pack.id + ":user:" + crypto.randomUUID(),
          name: draftName.trim() || "自訂路線",
          stops: [...selected],
          pieces: q.pieces,
          capital: Math.round(q.cost * unit),
          distances: q.distances,
        });
        draftName = "";
      });
    });
  } else if (mode === "site") {
    $("site").onchange = (e) => {
      site = e.target.value;
      render();
    };
    $("siteName").oninput = (e) => {
      siteName = e.target.value;
      $("place").disabled = !pin || !siteName.trim();
    };
    bind("place", () =>
      commit(sites[site][1], () => {
        pack.stations.push({
          ...pin,
          id: pack.id + ":user:" + crypto.randomUUID(),
          site,
          name: siteName.trim(),
          capital: sites[site][1] * unit,
          demand: site === "hub" ? 160 : site === "station" ? 40 : 0,
        });
        siteName = "";
      }),
    );
  } else {
    $("removeLine").onchange = (e) => {
      removal = e.target.value;
      chosen = "";
      render();
    };
    bind("removeNow", () => {
      if (
        confirm(
          "確定拆除 " +
            (removal
              ? pack.services.find((l) => l.id === removal).name
              : lookup(chosen).name) +
            "？",
        )
      )
        commit(0, () => {
          if (!removal && pack.books?.projects.some((p) => p.id === chosen))
            throw Error("聯開車站不可拆除");
          if (removal)
            pack.services = pack.services.filter((l) => l.id !== removal);
          else pack.stations = pack.stations.filter((s) => s.id !== chosen);
        });
    });
  }
}

const prefix = "rail-architect:tw:",
  slots = {
    geo1: "原存檔",
    free: "自由建設",
    business: "經營模式",
    retro: "既有路網改造",
    watch: "觀賞模式",
  };
let slot = "geo1",
  mission = null,
  watchLine = "";
function readSlot(key) {
  try {
    return JSON.parse(localStorage.getItem(prefix + key));
  } catch {
    return null;
  }
}
function saveGame() {
  if (slot === "watch") return;
  localStorage.setItem(
    prefix + slot,
    JSON.stringify(mission ? { id: mission.id, pack } : pack),
  );
  writePref("last12", slot);
}
function fitLine(stops) {
  mainland = !stops?.length;
  if (mainland) {
    centerIsland();
    draw();
    return;
  }
  zoom = 1;
  ox = oy = 0;
  if (stops?.length) {
    const p = projection(),
      ss = stops.map(lookup),
      xs = ss.map((s) => s.lon),
      ys = ss.map((s) => s.lat);
    const range = (a) => Math.max(...a) - Math.min(...a),
      mid = (a) => (Math.max(...a) + Math.min(...a)) / 2;
    zoom = Math.max(
      1,
      Math.min(
        100,
        (0.8 * p.w) / (range(xs) * p.scale),
        (0.8 * p.h) / (range(ys) * p.scale),
      ),
    );
    const [x, y] = projection().xy(mid(xs), mid(ys));
    ox = p.w / 2 - x;
    oy = p.h / 2 - y;
  }
  draw();
}
function go(t) {
  document.querySelector('[data-tab="' + t + '"]').click();
  $("panel").scrollTop = 0;
}
function writePref(k, v) {
  try {
    localStorage.setItem(prefix + k, JSON.stringify(v));
  } catch {
    status("儲存空間不足");
  }
}
function switchGame(key, m = null, resume = false) {
  try {
    if (m && !unlocked(readSlot("stars10") || {}, m.id)) return;
    if (
      m &&
      !resume &&
      (mission || readSlot(key)) &&
      !confirm("重新開局會取代挑戰暫存，保留最高星數。")
    )
      return;
    if (!fresh) saveGame();
    let next = readSlot(key);
    if (m) next = resume ? next.pack : scenario(initial, m);
    else if (key === "watch") next = structuredClone(pack);
    else if (!next) {
      next = structuredClone(initial);
      if (key === "free") next.services = [];
      if (key === "business") {
        const base = structuredClone(next);
        next.books = openBooks(schedule(next));
        next.books.base = base;
      }
    }
    schedule(next);
    pack = next;
    comparison = null;
    slot = key;
    mission = m;
    watchLine = "";
    filter = "all";
    chosenLine = "";
    mode = "route";
    kind = "surface";
    tracks = 2;
    share = true;
    draftName = "";
    resetDraft();
    log.clear();
    const ref = m && initial.services.find((l) => l.id === m.line);
    draftType = ref?.type || "hsr";
    const tool = m
      ? ["build", "dispatch", "dispatch", "dispatch", "finance"][m.chapter]
      : { free: "build", business: "finance", watch: "play" }[slot] || "routes";
    for (const b of document.querySelectorAll("nav button")) {
      const t = b.dataset.tab;
      b.hidden =
        t !== "play" &&
        (slot === "watch" ||
          (!!m && t !== tool && !(m.chapter === 3 && t === "demand")));
    }
    $("save").hidden = key === "watch";
    $("stationCard").hidden = true;
    document.body.classList.remove("showStats");
    document.body.dataset.context = m ? "mission" : key;
    $("home").close();
    fresh = false;

    document.querySelector(".tag").textContent = m
      ? m.id + " · " + m.name
      : slots[key];
    $("focus").selectedIndex = 0;
    compute();
    go(tool);
    lastScale = projection().scale / zoom;
    fitLine(ref?.stops);
    try {
      saveGame();
    } catch {
      status("已開啟，但儲存空間不足，進度尚未保存。");
    }
  } catch (e) {
    $("home").close();
    status("切換失敗，請檢查儲存空間或存檔。" + e.message);
  }
}
function refreshMission() {
  const bar = $("missionBar");
  bar.hidden = !mission;
  if (slot === "business" && $("exitBiz")) $("exitBiz").hidden = true;
  if (!mission) return;
  if ($("exitBiz")) $("exitBiz").hidden = true;
  const g = stats && grade(mission, initial, pack, board, stats);
  bar.textContent = g
    ? "★ " + g.stars + "/3　" + g.checks[g.stars]?.[0]
    : "計算中…";
  if (g?.stars === 3) bar.textContent = "★★★　達成全部目標，點此結算";
  bar.onclick = () => go("play");
}
function playPanel(panel) {
  const stars = (n) => "★".repeat(n) + "☆".repeat(3 - n);
  let html = "";
  if (mission && stats) {
    const g = grade(mission, initial, pack, board, stats);
    html +=
      "<h2>" +
      esc(g.title) +
      "</h2><strong>" +
      stars(g.stars) +
      "</strong>" +
      g.checks
        .map(([txt, ok]) => "<p>" + (ok ? "✓ " : "○ ") + esc(txt) + "</p>")
        .join("") +
      '<button id="claim" class="active" ' +
      (g.stars ? "" : "disabled") +
      '>結算並保留最高星數</button><p id="result" role="status"></p>';
  }
  if (slot === "watch")
    html +=
      '<h2>觀賞模式</h2><p>路網唯讀，可用地圖時鐘調整速度。</p><select id="watchLine"><option value="">全島路網</option>' +
      pack.services
        .map(
          (l) =>
            '<option value="' + esc(l.id) + '">' + esc(l.name) + "</option>",
        )
        .join("") +
      "</select>";
  html +=
    '<div class="shortcuts"><button data-screen="modes">切換玩法</button><button data-screen="challenges">台灣挑戰</button><button data-screen="learn">遊戲教學</button><button data-screen="preferences">遊戲設定</button>';
  if (!mission && slot !== "watch")
    html +=
      '<button data-tool="finance">財務管理</button><button data-tool="journey">旅程試算</button><button data-tool="settings">存檔管理</button>';
  html +=
    '</div><div class="field"><label>模擬時間<input id="timeInput" type="time" value="' +
    hh(clock) +
    '"></label></div><a href="./sources.html">圖資來源及授權</a>';
  panel.innerHTML = html;
  if ($("watchLine")) {
    $("watchLine").value = watchLine;
    $("watchLine").onchange = (e) => {
      watchLine = e.target.value;
      fitLine(pack.services.find((l) => l.id === watchLine)?.stops);
    };
  }
  if ($("claim"))
    $("claim").onclick = () => {
      try {
        const n = grade(mission, initial, pack, board, stats).stars;
        saveGame();
        localStorage.setItem(
          prefix + "stars10",
          JSON.stringify(award(readSlot("stars10") || {}, mission.id, n)),
        );
        playPanel(panel);
        $("result").textContent =
          "已記錄 " +
          n +
          " 星 · " +
          (mission.id === 30
            ? "全島通關！"
            : "第 " + (mission.id + 1) + " 關已開放");
      } catch {
        $("result").textContent = "儲存失敗，請檢查瀏覽器空間";
      }
    };
  $("timeInput").onchange = (e) => {
    $("jump").value = e.target.value;
    $("jump").dispatchEvent(new Event("change"));
  };
}

let draftName = "",
  draftType = "hsr";
const size = drawer();
let fresh = true;
const titles = {
  routes: "路線管理",
  build: "路線建設",
  dispatch: "班表調度",
  demand: "客流與營運",
  finance: "財務管理",
  settings: "存檔管理",
  journey: "旅程試算",
  play: "更多功能",
};
document.querySelectorAll("nav button").forEach(
  (b) =>
    (b.onclick = (e) => {
      if (b.hidden) return;
      if (
        e.isTrusted &&
        tab === b.dataset.tab &&
        document.body.dataset.sheet !== "0"
      ) {
        size(0);
        return;
      }
      $("stationCard").hidden = true;
      const same = tab === b.dataset.tab;
      tab = b.dataset.tab;
      size(
        ["finance", "journey", "settings"].includes(tab) &&
          innerWidth < 760 &&
          innerHeight > innerWidth
          ? 2
          : 1,
      );
      $("paneTitle").textContent =
        tab === "play" && mission ? "挑戰目標" : titles[tab];
      if (same && e.isTrusted) return;
      $("panel").scrollTop = 0;
      if (tab === "build") filter = "all";
      building = tab === "build";
      document
        .querySelectorAll("nav button")
        .forEach((x) => x.classList.toggle("active", x === b));
      if ((tab === "finance" && !mission) || tab === "journey")
        document.querySelector('[data-tab="demand"]').classList.add("active");
      if (tab === "settings")
        document.querySelector('[data-tab="play"]').classList.add("active");
      render();
    }),
);
$("save").onclick = () => {
  try {
    saveGame();
    status("已儲存至本機");
  } catch {
    status("儲存失敗，請匯出存檔");
  }
};
$("focus").onchange = (e) => {
  const [lon, lat, k] = e.target.value.split(",").map(Number);
  mainland = e.target.selectedIndex === 1;
  if (mainland) {
    centerIsland();
    draw();
    return;
  }
  zoom = k;
  ox = oy = 0;
  const p = projection(),
    [x, y] = p.xy(lon, lat);
  ox = p.w / 2 - x;
  oy = p.h / 2 - y;
  draw();
};
$("layer").onchange = draw;
$("rate").onchange = (e) => (rate = +e.target.value);
$("jump").onchange = (e) => {
  if (Number.isFinite(e.target.valueAsNumber))
    clock = e.target.valueAsNumber / 60000;
  updateClock();
  draw();
};
compute();
render();
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then((reg) => {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    })
    .catch(() => {});

const showViewer = viewer($("cinema"));
function enter(key, m, resume) {
  if (key === slot && (!m || (resume && mission?.id === m.id))) {
    $("home").close();
    fresh = false;
    return;
  }
  switchGame(key, m, resume);
}
const openScreen = menu({
  read: readSlot,
  write: writePref,
  enter,
  missions,
  chapters,
  medals,
  unlocked,
  launch: (t) => {
    if (document.querySelector('[data-tab="' + t + '"]').hidden) {
      openScreen("modes");
      return;
    }
    $("home").close();
    fresh = false;
    go(t);
  },
});
$("panel").addEventListener("click", (e) => {
  const d = e.target.closest("button")?.dataset;
  if (d?.screen) openScreen(d.screen);
  if (d?.tool) go(d.tool);
});
$("overview").onclick = () => document.body.classList.toggle("showStats");

function home() {
  $("continueGame").lastChild.textContent =
    fresh && !readSlot("last12") && !readSlot("geo1")
      ? "進入台灣路網"
      : "繼續遊戲";
  $("tour").disabled = !pack.services.length;
  openScreen("front");
}
for (const id of ["home", "cinema"])
  $(id).addEventListener("close", () => {
    lastTime = performance.now();
    if (id === "home") fresh = false;
  });
$("lobby").onclick = home;
$("continueGame").onclick = () => {
  const key = fresh && readSlot("last12");
  if (key === "challenge10" && readSlot(key)?.id)
    return enter(key, missions[readSlot(key).id - 1], true);
  if (key && Object.hasOwn(slots, key) && readSlot(key)) return enter(key);
  $("home").close();
};
$("ride").onclick = () => {
  showViewer(board, lookup, watchLine, clock);
  if (readSlot("sounds") === "on") $("sound").click();
};
$("tour").onclick = () => {
  $("home").close();
  $("ride").click();
};
home();
