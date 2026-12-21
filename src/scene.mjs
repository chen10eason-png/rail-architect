import { progress } from "./core/dispatch.mjs";
import { distance } from "./core/network.mjs";
const colors = {
  hsr: 0xfa7026,
  commuter: 0x267ac0,
  intercity: 0xc02f38,
  metro: 0x00a2bc,
  airport: 0x8c57b6,
  heritage: 0xe14831,
  freight: 0xef9228,
  "light-rail": 0x97bd42,
};
export function itinerary(plan, run, lookup) {
  let z = 0;
  return run.legs.map((l) => {
    const [a, b] =
      run.dir === 1 ? [lookup(l.a), lookup(l.b)] : [lookup(l.b), lookup(l.a)];
    const from = z;
    z += Math.max(160, 1000 * (plan.l.distances?.[l.i] ?? distance(a, b)));
    const kind =
      plan.l.pieces?.[l.i]?.kind ||
      {
        hsr: "elevated",
        airport: "elevated",
        metro: "underground",
        heritage: "tunnel",
      }[plan.l.type] ||
      "surface";
    return {
      ...l,
      from,
      to: z,
      a: a.display || a.name,
      b: b.display || b.name,
      kind,
      stop: !plan.o.skip[l.i + (run.dir === 1 ? 1 : 0)],
    };
  });
}
export function locate(legs, t) {
  const leg = legs.find((x) => t <= x.end) || legs.at(-1),
    dt = t - leg.start;
  const f = progress(leg, dt),
    meters = leg.to - leg.from;
  return {
    leg,
    z: leg.from + meters * f,
    left: meters * (1 - f),
    speed: Math.round(
      (progress(leg, dt + 0.001) - progress(leg, dt - 0.001)) * meters * 30,
    ),
  };
}
export function renderer(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) throw Error("此裝置無法啟用 WebGL，請使用平面地圖。");
  const program = gl.createProgram();
  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  shader(
    gl.VERTEX_SHADER,
    `
 attribute vec3 pos,col;
 uniform vec3 eye,front,right,up,sky;
 uniform float aspect,light,haze;
 varying vec3 tint;
 void main(){
 vec3 v=pos-eye;
 float z=dot(v,front);
 gl_Position=vec4(1.45*dot(v,right)/aspect,1.45*dot(v,up),z*1.0004-.6,z);
 vec3 base=col*(col.r>.98&&col.g>.80?1.:light);
 tint=mix(base,sky,smoothstep(20.,haze,abs(z)));
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    "precision mediump float;varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}",
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error("無法建立立體場景");
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [i, name] of ["pos", "col"].entries()) {
    const a = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, i * 12);
  }
  const u = Object.fromEntries(
    "eye front right up sky aspect light haze"
      .split(" ")
      .map((n) => [n, gl.getUniformLocation(program, n)]),
  );
  let data = new Float32Array(600000),
    n = 0;
  function face(c, k, a, b, d, e) {
    const r = ((c >> 16) * k) / 255,
      g = (((c >> 8) & 255) * k) / 255,
      h = ((c & 255) * k) / 255;
    if (n + 36 > data.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      data = next;
    }
    for (const p of [a, b, d, a, d, e]) {
      data[n++] = p[0];
      data[n++] = p[1];
      data[n++] = p[2];
      data[n++] = r;
      data[n++] = g;
      data[n++] = h;
    }
  }
  function box(x, y, z, w, h, l, c) {
    const a = x - w / 2,
      b = x + w / 2,
      f = z - l / 2,
      t = z + l / 2,
      j = y + h;
    const A = [a, y, f],
      B = [b, y, f],
      C = [b, y, t],
      D = [a, y, t],
      E = [a, j, f],
      F = [b, j, f],
      G = [b, j, t],
      H = [a, j, t];
    face(c, 0.82, A, B, F, E);
    face(c, 0.92, D, C, G, H);
    face(c, 0.72, A, D, H, E);
    face(c, 0.96, B, C, G, F);
    face(c, 1, E, F, G, H);
    face(c, 0.55, A, B, C, D);
  }
  function draw({ z, leg, legs, plan, cam, night, weather, time }) {
    n = 0;
    const d = Math.min(Number(canvas.dataset.quality)||1.5, devicePixelRatio),
      w = Math.round(canvas.clientWidth * d),
      h = Math.round(canvas.clientHeight * d);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const { yaw, pitch, x, y, offset } = cam,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      p = Math.cos(pitch),
      q = Math.sin(pitch);
    gl.uniform3f(u.eye, x, y, offset);
    gl.uniform3f(u.front, s * p, -q, c * p);
    gl.uniform3f(u.right, c, 0, -s);
    gl.uniform3f(u.up, s * q, p, c * q);
    gl.uniform1f(u.aspect, w / h);
    gl.uniform1f(u.light, night ? 0.32 : weather === "clear" ? 1 : 0.8);
    const sky = night
      ? [0.1, 0.17, 0.27]
      : weather === "clear"
        ? [0.84, 0.93, 0.94]
        : [0.61, 0.71, 0.74];
    gl.uniform3fv(u.sky, sky);
    gl.uniform1f(
      u.haze,
      weather === "fog" ? 115 : weather === "rain" ? 260 : 630,
    );
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const rand = (i) => {
      const v = Math.sin(i * 313.41) * 8621;
      return v - Math.floor(v);
    };
    const type = plan.l.type,
      paint = colors[type] || colors.metro;
    const base = Math.floor(z / 24);
    for (let i = base - 22; i <= base + 22; i++) {
      const rel = i * 24 - z,
        at = i * 24;
      const segment = legs.find((a) => a.to >= at) || legs.at(-1);
      const high = ["elevated", "bridge", "sea"].includes(segment.kind),
        water = ["bridge", "sea"].includes(segment.kind);
      const tunnel =
        ["underground", "tunnel"].includes(segment.kind) &&
        Math.min(segment.to - at, at - segment.from) > 45;
      box(
        0,
        -11,
        rel,
        1200,
        high ? 1 : 10.6,
        24.05,
        water ? 0x3c98af : 0x84a970,
      );
      if (high) {
        box(0, -1.1, rel, 6, 0.8, 24.05, 0xb5bebc);
        box(0, -10, rel, 2.2, 9, 2.2, 0xb0b8b7);
      }
      box(0, -0.4, rel, 4, 0.38, 24.02, 0x52595e);
      if (Math.abs(rel) < 125)
        for (let j = -11; j < 12; j += 1.4)
          box(0, -0.02, rel + j, 2.6, 0.08, 0.29, 0x978472);
      for (const side of [-1, 1]) {
        box(side * 0.75, 0.06, rel, 0.13, 0.14, 24.02, 0xc9d5d8);
        if (tunnel) {
          box(side * 4, 0, rel, 0.5, 6, 24.1, 0x4a5260);
          box(side * 2, 5.9, rel, 4.1, 0.6, 24.1, 0x323c45);
          box(side * 3.68, 4, rel, 0.2, 0.2, 6, 0xffea95);
        } else if (side === -1) {
          box(-2.72, high ? -1 : -0.4, rel, 0.14, 7.2, 0.14, 0x4c585b);
          box(-1.1, 6.1, rel, 3.4, 0.12, 0.13, 0x5e6768);
        }
        const seed = i + side * 311;
        const ridge = (j) => [
          side * (210 + rand(j) * 115),
          50 + rand(j + 73) * 120,
          (j * 3 - i) * 24 + rel,
        ];
        if (i % 3 === 0) {
          const a = ridge(i / 3),
            b = ridge(i / 3 + 1),
            v = [side * 90, -12, rel],
            u = [side * 90, -12, rel + 72];
          face(0x49847b, 1, a, b, u, u);
          face(0x367468, 1, a, v, u, u);
        }
        if (water) continue;
        for (let j = 0; j < 3; j++) {
          const r = rand(seed + j * 41),
            xx = side * (19 + j * 34 + r * 13),
            hh = 5 + rand(seed + j * 14) * 34;
          if (r < 0.39 || type === "heritage") {
            box(xx, -10, rel, 0.65, 14, 0.65, 0x705a42);
            for (let k = 0; k < 4; k++)
              face(
                k % 2 ? 0x22735c : 0x348764,
                1,
                [xx, 10, rel],
                [xx + 4 * Math.sin(k * 1.57), 2, rel + 4 * Math.cos(k * 1.57)],
                [
                  xx + 4 * Math.sin((k + 1) * 1.57),
                  2,
                  rel + 4 * Math.cos((k + 1) * 1.57),
                ],
                [xx, 10, rel],
              );
          } else {
            box(xx, -10, rel, 14, hh + 10, 15, r > 0.7 ? 0xe2d6bc : 0xb4c9cd);
            if (Math.abs(rel) < 190)
              for (let floor = 3; floor < hh - 1; floor += 3.5)
                box(
                  xx,
                  floor,
                  rel,
                  14.04,
                  1.3,
                  15.04,
                  night && rand(floor + seed) > 0.45 ? 0xffdf89 : 0x537383,
                );
          }
        }
      }
      box(0, 5.8, rel, 0.05, 0.05, 24.03, 0x394448);
    }
    for (const station of [0, ...legs.filter((a) => a.stop).map((a) => a.to)]) {
      const r = station - z;
      if (Math.abs(r) > 510) continue;
      for (const side of [-1, 1]) {
        box(side * 5, -1, r, 5.8, 2.25, 110, 0xcdd2cb);
        box(side * 2.36, 1.26, r, 0.3, 0.06, 110, 0xfcc45e);
        box(side * 5, 5, r, 6, 0.33, 98, 0x357478);
        for (let k = -45; k <= 45; k += 15) {
          box(side * 6, 1, r + k, 0.32, 4, 0.32, 0xc1cfd1);
          box(side * 4, 4.85, r + k, 0.25, 0.16, 9, 0xffeaaf);
        }
      }
    }
    if (!cam.cab)
      for (let j = 0; j < plan.o.cars; j++) {
        const at = -j * 19 - 9.5;
        const body =
          type === "heritage"
            ? 0xa7362c
            : type === "freight"
              ? 0x547580
              : 0xe7eae7;
        box(0, 0.56, at, 3.22, 3.22, 18.5, body);
        box(0, 1.4, at, 3.28, 0.4, 18.55, paint);
        box(0, 2, at, 3.26, 1.04, 18.52, night ? 0xffe496 : 0x173948);
        for (let k = -8; k <= 8; k += 2)
          box(0, 1.95, at + k, 3.3, 1.16, 0.28, body);
        for (const k of [-6, 6]) box(0, 0.19, at + k, 2.6, 0.64, 3, 0x263338);
        box(0, 3.78, at, 2.1, 0.28, 6, 0x9ba7ae);
      }
    if (!cam.cab) {
      const len = type === "hsr" ? 8 : 2;
      function nose(f) {
        const w = 1.6 - 0.58 * f * f,
          y = 3.75 - 2.28 * f * f * (3 - 2 * f),
          z = len * f - 0.25;
        return [
          [-w, 0.62, z],
          [-w, y - 0.48, z],
          [-w * 0.76, y, z],
          [w * 0.76, y, z],
          [w, y - 0.48, z],
          [w, 0.62, z],
        ];
      }
      for (let i = 0; i < 20; i++) {
        const a = nose(i / 20),
          b = nose((i + 1) / 20);
        for (let j = 0; j < 5; j++)
          face(
            j === 2 && i < 11 && i > 1 ? 0x183f51 : i === 14 ? paint : 0xf5f2df,
            [0.7, 0.86, 1, 0.94, 0.8][j],
            a[j],
            a[j + 1],
            b[j + 1],
            b[j],
          );
      }
      const tip = nose(1);
      face(0xd9deda, 1, tip[0], tip[1], tip[4], tip[5]);
      face(0xf5f2df, 1, tip[1], tip[2], tip[3], tip[4]);
      for (const side of [-1, 1])
        box(side * 0.58, 0.91, len - 0.24, 0.5, 0.25, 0.14, 0xfff3be);
    }
    if (weather === "rain")
      for (let j = 0; j < 420; j++) {
        const xx = x + rand(j) * 50 - 25,
          zz = offset + rand(j + 811) * 50 - 25,
          yy = y + ((rand(j + 900) * 30 + 30 - ((time * 16) % 30)) % 30) - 15;
        face(
          0xc8dfef,
          1,
          [xx, yy, zz],
          [xx + 0.025, yy, zz + 0.02],
          [xx, yy + 0.55, zz],
          [xx - 0.02, yy + 0.55, zz],
        );
      }
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, n / 6);
  }
  return draw;
}
