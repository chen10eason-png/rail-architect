import { renderer, itinerary, locate } from "./scene.mjs";
import { works } from "./core/construction.mjs";
export function viewer(dialog) {
  const $ = (id) => dialog.querySelector("#" + id),
    canvas = $("world");
  let draw,
    frame,
    audio,
    hum,
    volume,
    plan,
    run,
    legs,
    t,
    last,
    alerted,
    air,
    board,
    lookup;
  const time = (m) =>
    [Math.floor(m / 60) % 24, Math.floor(m) % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
  function reset() {
    run = plan.runs[+$("trip").value];
    legs = itinerary(plan, run, lookup);
    t = legs[0].start;
    alerted = null;
    $("seek").min = t;
    $("seek").max = legs.at(-1).end;
    air = { x: 13, y: 17, offset: -31, yaw: -0.42, pitch: 0.42 };
  }
  function choose(at) {
    plan = board.plans.get($("service").value);
    $("trip").replaceChildren(
      ...plan.runs.map(
        (r, i) =>
          new Option(
            time(r.legs[0].start) + (r.dir === 1 ? " 去程" : " 回程"),
            i,
          ),
      ),
    );
    const index = plan.runs.findIndex(
      (r) => r.legs[0].start <= at && r.legs.at(-1).end > at,
    );
    $("trip").selectedIndex = index < 0 ? 0 : index;
    reset();
    if (index >= 0) t = at;
  }
  $("service").onchange = () => choose(t);
  $("trip").onchange = reset;
  $("seek").oninput = () => {
    t = +$("seek").value;
    alerted = null;
  };
  $("again").onclick = reset;
  $("leave").onclick = () => dialog.close();
  dialog.onclose = () => {
    cancelAnimationFrame(frame);
    audio?.close();
    audio = null;
    $("sound").textContent = "開啟音效";
  };
  $("sound").onclick = async () => {
    if (audio) {
      await audio.close();
      audio = null;
      $("sound").textContent = "開啟音效";
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      $("sound").textContent = "不支援音效";
      return;
    }
    audio = new AC();
    hum = audio.createOscillator();
    volume = audio.createGain();
    volume.gain.value = 0;
    hum.type = "triangle";
    hum.connect(volume).connect(audio.destination);
    hum.start();
    const wind = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate),
      samples = wind.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() - 0.5) * 0.13;
    const noise = audio.createBufferSource(),
      filter = audio.createBiquadFilter();
    filter.frequency.value = 850;
    noise.buffer = wind;
    noise.loop = true;
    noise.connect(filter).connect(audio.destination);
    noise.start();
    $("sound").textContent = "關閉音效";
    await audio.resume();
  };
  function chime() {
    for (const [i, hz] of [659, 880, 988].entries()) {
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        start = audio.currentTime + i * 0.2;
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + 0.68);
    }
  }
  let drag;
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    $("camera").value = "air";
    air.yaw += (e.clientX - drag[0]) * 0.008;
    air.pitch = Math.max(
      -0.35,
      Math.min(1.48, air.pitch + (e.clientY - drag[1]) * 0.008),
    );
    drag = [e.clientX, e.clientY];
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drag = null);
  dialog.querySelectorAll("[data-move]").forEach(
    (b) =>
      (b.onclick = () => {
        const [dx, dy, dz] = b.dataset.move.split(",").map(Number);
        air.x += dx * Math.cos(air.yaw) + dz * Math.sin(air.yaw);
        air.offset += dz * Math.cos(air.yaw) - dx * Math.sin(air.yaw);
        air.y = Math.min(160, Math.max(2, air.y + dy));
      }),
  );
  $("camera").onchange = () => {
    if ($("camera").value === "air") air.offset = -31;
  };
  function loop(now) {
    if (!dialog.open) return;
    frame = requestAnimationFrame(loop);
    if (now - last < 33) return;
    const elapsed = Math.min(0.2, (now - last) / 1000);
    last = now;
    const before = locate(legs, t).z,
      end = legs.at(-1).end;
    t = Math.min(end, t + (elapsed * Number($("pace").value)) / 60);
    const { leg, z, left, speed } = locate(legs, t);
    const mode = $("camera").value,
      weather = $("weather").value,
      night =
        $("sun").value === "night" ||
        ($("sun").value === "auto" && (t % 1440 < 360 || t % 1440 >= 1080));
    const tunnel = ["underground", "tunnel"].includes(leg.kind);
    if (mode === "air")
      air.offset = Math.max(-330, Math.min(330, air.offset + before - z));
    const cam =
      mode === "air"
        ? air
        : mode === "cab"
          ? { x: 0, y: 2.8, offset: 0, yaw: 0, pitch: 0.083, cab: true }
          : tunnel
            ? { x: 2.1, y: 4.6, offset: 13, yaw: Math.PI + 0.15, pitch: 0.16 }
            : { x: 11, y: 8, offset: 24, yaw: Math.PI + 0.405, pitch: 0.19 };
    dialog.dataset.mode = mode;
    if (mode === "cab") {
      $("dial").textContent = speed + " km/h";
      $("dial").style.setProperty("--arc", Math.min(270, speed * 0.8) + "deg");
    }
    dialog.dataset.sky = night ? "night" : weather;
    draw({ z, leg, legs, plan, cam, night, weather, time: now / 1000 });
    $("seek").value = t;
    $("routeHud").textContent =
      leg.a + " → " + leg.b + " · " + works[leg.kind][0];
    $("speedHud").textContent =
      time(t) +
      "　" +
      speed +
      " km/h　" +
      (t >= end
        ? "抵達終點"
        : t < leg.start
          ? "停靠或待避"
          : (leg.stop ? "距站 " : "通過 ") + Math.round(left) + " m");
    if (audio) {
      hum.frequency.setTargetAtTime(40 + speed * 0.65, audio.currentTime, 0.1);
      volume.gain.setTargetAtTime(
        +$("pace").value ? Math.min(0.045, speed * 0.001) : 0,
        audio.currentTime,
        0.1,
      );
      if (left < 300 && leg.stop && alerted !== leg) {
        chime();
        alerted = leg;
      }
    }
  }
  return (network, find, id, clock) => {
    board = network;
    lookup = find;
    if (!board.plans.size) return;
    const plans = [...board.plans.values()];
    $("service").replaceChildren(
      ...plans.map((p) => new Option(p.l.name, p.l.id)),
    );
    $("service").value =
      id || plans.find((p) => p.l.type === "hsr")?.l.id || plans[0].l.id;
    choose(clock);
    dialog.showModal();
    try {
      draw ??= renderer(canvas);
    } catch (e) {
      $("routeHud").textContent = e.message;
      return;
    }
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
}
