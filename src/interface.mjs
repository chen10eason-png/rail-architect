const $ = (id) => document.getElementById(id);
const icons = {
  routes: "M5 6h10a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h10 M4 4v4 M20 16v4",
  build: "M4 20 16 8m-5-4 3-2 8 8-3 3-8-9ZM3 16l5 5",
  dispatch:
    "M5 16V6Q5 3 8 3h8q3 0 3 3v10q0 2-2 2H7q-2 0-2-2ZM5 11h14M8 18l-3 3m11-3 3 3M9 14h.1m6 0h.1",
  finance: "M3 6h18v13H3ZM3 10h18m-6 4h3",
  demand: "M4 20h17M6 16v-5m6 5V4m6 12V8",
  play: "M4 6h16M4 12h16M4 18h16",
  challenges:
    "M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-5 1h10",
  tour: "m12 2 10 5v10l-10 5-10-5V7ZM2 7l10 5 10-5M12 12v10",
  learn: "M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-4-2-10 1v14",
  preferences: "M3 7h4m5 0h9M3 17h10m5 0h3M7 5h5v4H7ZM13 15h5v4h-5Z",
  continueGame: "M6 4v16l13-8Z",
};
function icon(key) {
  return (
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    icons[key] +
    '"/></svg>'
  );
}
export function drawer() {
  const body = document.body,
    grip = $("grip"),
    wide = matchMedia(
      "(min-width: 760px), (orientation:landscape) and (max-height:540px)",
    );
  for (const b of document.querySelectorAll("nav > button,.entries button"))
    b.insertAdjacentHTML(
      "afterbegin",
      icon(b.dataset.tab || (b.id === "modes" ? "dispatch" : b.id)),
    );
  function size(n) {
    body.dataset.sheet = n;
    $("expand").textContent = n === 2 ? "縮小" : "展開";
    $("shrink").textContent = wide.matches ? "×" : "⌄";
  }
  size(wide.matches && innerWidth >= 1000 ? 1 : 0);
  wide.onchange = () => size(+body.dataset.sheet);
  $("shrink").onclick = () => size(0);
  $("expand").onclick = () => size(body.dataset.sheet === "2" ? 1 : 2);
  let start;
  document.querySelector("nav").addEventListener(
    "touchstart",
    (e) => {
      start = e.touches[0].clientY;
    },
    { passive: true },
  );
  document.querySelector("nav").addEventListener("touchend", (e) => {
    if (
      !wide.matches &&
      start - e.changedTouches[0].clientY > 28 &&
      body.dataset.sheet === "0"
    )
      size(1);
  });
  let drag;
  grip.onpointerdown = (e) => {
    if (e.target.closest("button")) return;
    grip.setPointerCapture(e.pointerId);
    drag = wide.matches ? e.clientX : e.clientY;
  };
  grip.onpointercancel = () => (drag = null);
  grip.onpointerup = (e) => {
    if (drag == null) return;
    const delta = drag - (wide.matches ? e.clientX : e.clientY);
    drag = null;
    if (Math.abs(delta) > 22)
      size(Math.max(0, Math.min(2, +body.dataset.sheet + Math.sign(delta))));
    else $("expand").click();
  };
  return size;
}
const modes = [
  [
    "free",
    "自由建設",
    "入門",
    "保留車站，從零鋪設第一條路線。自由建設時不受現金限制。",
    "build",
  ],
  [
    "business",
    "鐵道經營",
    "進階",
    "接手全島營運，管理現金、融資與車站聯合開發。",
    "demand",
  ],
  [
    "retro",
    "既有路網改造",
    "中階",
    "從現有路線開始，試著縮短尖峰班距或增設轉乘站。",
    "routes",
  ],
  [
    "watch",
    "觀賞模式",
    "休閒",
    "唯讀觀賞目前路網。選一條線跟車，或切換到駕駛室。",
    "tour",
  ],
  [
    "geo1",
    "原存檔",
    "保留進度",
    "開啟原來的台灣路網與已儲存的變更。",
    "dispatch",
  ],
];
const lessons = [
  [
    "認識地圖",
    "拖曳移動，雙指縮放。左上角選擇地區和圖層，點車站看站名。右側「全台」可回到全景。",
    "routes",
    "查看路線",
  ],
  [
    "建造第一條線",
    "選擇車種，依序點選至少兩個車站。檢查工程型式、軌道數與造價後再完工。收合面板仍能在地圖選站。",
    "build",
    "開始建設",
  ],
  [
    "讓列車發車",
    "選一條路線，設定編組、尖峰班距和首末班。按「套用班表」後，查看下方的實際班次與待避時間。",
    "dispatch",
    "安排班表",
  ],
  [
    "追蹤營運",
    "進入營運查看客流，調整票價後比較運量與損益。經營模式可在財務頁投資聯開並結算月份。",
    "demand",
    "查看營運",
  ],
  [
    "從一星到三星",
    "建議先玩「六家接駁」。按順序選站並完工，點地圖上方星數結算。一星即可解鎖下一關，重玩保留最高星數。",
    "challenges",
    "選擇關卡",
  ],
  [
    "保存進度",
    "按右上角儲存已完成的變更。各模式分開保存，挑戰共用一格暫存。未完工草稿不會保留。換裝置前請從存檔管理匯出目前路網。",
    "settings",
    "存檔管理",
  ],
];
export function menu({
  read,
  write,
  enter,
  launch,
  missions,
  chapters,
  medals,
  unlocked,
}) {
  const home = $("home"),
    page = $("pages");
  let lesson = 0;
  function front() {
    $("front").hidden = false;
    $("hall").hidden = true;
    home.scrollTop = 0;
  }
  function show(title, html) {
    $("front").hidden = true;
    $("hall").hidden = false;
    $("hallName").textContent = title;
    page.innerHTML = html;
    home.scrollTop = 0;
  }
  function choose() {
    show(
      "選擇玩法",
      '<p>選擇一種玩法。切換時會儲存已完成的變更。</p><div class="cards">' +
        modes
          .map(
            ([key, title, level, desc, img], i) =>
              `<button class="modeCard" data-slot="${key}"><div class="mini" style="--tint:${["#519787", "#cd9153", "#618cb2", "#9a83bc", "#647b70"][i]}">${icon(img)}</div><div><small>${level}</small><h3>${title}</h3>${desc}</div></button>`,
          )
          .join("") +
        "</div>",
    );
  }
  function challenge() {
    const scores = read("stars10") || {},
      saved = read("challenge10"),
      count = Object.values(scores).reduce((a, b) => a + b, 0);
    show(
      "台灣挑戰",
      `<div class="progress"><b>★ ${count} / 90</b><progress value="${count}" max="90"></progress></div><p>一星解鎖下一關。換關會取代挑戰暫存，最高星數保存在此瀏覽器。</p>` +
        (saved
          ? `<button id="resume" class="gold" data-resume="${saved.id}">繼續第 ${saved.id} 關 · ${missions[saved.id - 1]?.name || ""}</button>`
          : "") +
        chapters
          .map(
            (title, i) =>
              `<h3>0${i + 1}　${title}</h3><div class="levels">${missions
                .filter((m) => m.chapter === i)
                .map(
                  (m) =>
                    `<button data-level="${m.id}" ${unlocked(scores, m.id) ? "" : "disabled"}>${m.id}　${m.name}<strong>${unlocked(scores, m.id) ? "★".repeat(scores[m.id] || 0) + "☆".repeat(3 - (scores[m.id] || 0)) : "尚未解鎖"}</strong></button>`,
                )
                .join("")}</div>`,
          )
          .join("") +
        '<h3>成就收藏</h3><div class="badges">' +
        medals(scores)
          .map(([name, ok]) => `<span>${ok ? "★" : "☆"} ${name}</span>`)
          .join("") +
        "</div>",
    );
  }
  function guide() {
    const [title, copy, tool, label] = lessons[lesson];
    show(
      "遊戲教學",
      `<article class="lesson"><div class="mini">${icon(icons[tool] ? tool : "preferences")}</div><small>STEP 0${lesson + 1} / 06</small><h2>${title}</h2><p>${copy}</p><button class="gold" data-open="${tool}">${label} →</button></article><div class="stepper"><button data-step="-1" ${lesson ? "" : "disabled"}>上一步</button><button data-step="1">${lesson === 5 ? "完成教學" : "下一步"}</button></div>`,
    );
  }
  function prefs() {
    show(
      "遊戲設定",
      `<label>3D 畫質<select id="quality"><option value="1.5">精緻</option><option value="1">標準</option><option value="0.75">省電</option></select></label><label>3D 回放音效<select id="sounds"><option value="off">手動開啟</option><option value="on">進入時播放</option></select></label><label>介面動畫<select id="motion"><option value="auto">跟隨裝置</option><option value="off">減少動畫</option></select></label><button class="gold" data-open="settings">目前路網 · 存檔管理</button><p>挑戰和觀賞模式鎖定匯入功能，請切回一般路網再管理存檔。</p><a href="./sources.html">圖資來源及授權</a>`,
    );
    for (const key of ["quality", "sounds", "motion"]) {
      $(key).value = read(key) || $(key).value;
      $(key).onchange = () => {
        write(key, $(key).value);
        apply();
      };
    }
  }
  function apply() {
    document.body.dataset.motion = read("motion") || "auto";
    $("world").dataset.quality = read("quality") || "1.5";
  }
  apply();
  const screens = {
    modes: choose,
    challenges: challenge,
    learn: guide,
    preferences: prefs,
    front,
  };
  function open(key) {
    screens[key]();
    if (!home.open) home.showModal();
    home.scrollTop = 0;
  }
  for (const key of ["modes", "challenges", "learn", "preferences"])
    $(key).onclick = () => open(key);
  $("backHome").onclick = front;
  $("toMap").onclick = () => home.close();
  home.oncancel = (e) => {
    if (!$("hall").hidden) {
      e.preventDefault();
      front();
    }
  };
  page.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.step) {
      lesson += +d.step;
      if (lesson >= lessons.length) {
        lesson = 0;
        front();
      } else guide();
      return;
    }
    if (d.open === "challenges") return challenge();
    if (d.open) return launch(d.open);
    if (d.slot) enter(d.slot);
    if (d.level || d.resume)
      enter("challenge10", missions[+(d.level || d.resume) - 1], !!d.resume);
  };
  return open;
}
