// Wheel Lab · scene-car.js
// A car: the engine and the brakes turn the wheels, the road pushes the car. Two pedals to hold down, on the view or with the
// arrow keys.
import { Car, CAR } from "./car.js";
import { wheel, road } from "./draw.js";
import { drawBars } from "../../kit/scenes.js";
import { moved, sizeOf, clamp } from "../../kit/figures.js";

const MU = { dry: 0.9, wet: 0.5, ice: 0.1 },
  SUB = 1 / 6000,
  FRONT = CAR.L / 2;
let c = null,
  smoke = [],
  marks = [],
  big = 1, // how much longer the forces are drawn
  foot = null, // the pedal under a finger: "gas" or "brake"
  keys = { gas: false, brake: false };

const gas = (S) => (foot === "gas" || keys.gas ? 1 : S.cg);
const brake = (S) => (foot === "brake" || keys.brake ? 1 : S.cb);
const make = (S) => new Car({ v: S.cv / 3.6, drive: S.cd, mu: MU[S.cr], abs: S.cabs, cruise: S.cc, plank: S.cplank });
/** Where the pedals are, in px of the view. */
const pedals = (box) => {
  const small = box.w < 560,
    w = small ? 46 : 58,
    h = small ? 58 : 74,
    y = box.h - box.up - h - (small ? 6 : 14),
    x = box.w - w - (small ? 10 : 24);
  return { gas: { x, y, w, h }, brake: { x: x - w * 1.35, y: y + h * 0.14, w: w * 1.12, h: h * 0.72 } };
};
const hit = (px, py, box) => Object.entries(pedals(box)).find(([, r]) => px > r.x - 10 && px < r.x + r.w + 10 && py > r.y - 12 && py < r.y + r.h + 12)?.[0];

export default {
  id: "car",
  icon: '<path d="M2 16v-4l4-1 3-4h6l3 4 4 1v4z"/><circle class="f" cx="7" cy="16.500" r="2.500"/><circle class="f" cx="17" cy="16.500" r="2.500"/>',
  auto: true,
  plane: { x0: -2.9, x1: 2.9, y0: -0.75, y1: 2.5 },
  schema: [
    { id: "cg", type: "slider", label: "p.gas", min: 0, max: 1, step: 0.05, decimals: 2, default: 0, live: true },
    { id: "cb", type: "slider", label: "p.brakeP", min: 0, max: 1, step: 0.05, decimals: 2, default: 0, live: true },
    { id: "cr", type: "seg", label: "p.road", options: ["dry", "wet", "ice"].map((v) => ({ v, label: `road.${v}` })), default: "dry", live: true },
    { id: "cd", type: "seg", label: "p.drive", options: ["front", "rear", "all"].map((v) => ({ v, label: `drive.${v}` })), default: "front", live: true },
    { id: "cv", type: "slider", label: "p.cv", unit: "km/h", min: 0, max: 130, step: 5, decimals: 0, default: 0 },
    { id: "cc", type: "toggle", label: "p.cruise", hint: "p.cruiseH", default: false },
    { id: "cabs", type: "toggle", label: "p.abs", hint: "p.absH", default: true },
    { id: "cplank", type: "toggle", label: "p.plank", hint: "p.plankH", default: false, fresh: true, level: "more" },
    { id: "cF", type: "toggle", label: "lg.fric", default: true },
    { id: "cN", type: "toggle", label: "lg.normal", default: false },
    { id: "cD", type: "toggle", label: "lg.air", default: true },
    { id: "cA", type: "toggle", label: "lg.acc", default: true },
    { id: "cT", type: "toggle", label: "lg.motors", default: false },
    { id: "cB", type: "toggle", label: "lg.energy", default: true },
  ],
  legend: [
    { key: "cF", color: "force" },
    { key: "cD", color: "f-drag" },
    { key: "cA", color: "acc" },
    { key: "cN", color: "f-normal" },
    { key: "cT", color: "ink" },
    { key: "cB", color: "ek" },
  ],
  presets: [
    { label: "pre.go", set: "cg=0.7" },
    { label: "pre.cruise", set: "cv=90&cc=1" },
    { label: "pre.stop", set: "cv=80&cb=1&cN=1" },
    { label: "pre.lock", set: "cv=80&cb=1&cabs=0" },
    { label: "pre.icy", set: "cr=ice&cg=1&cT=1" },
    { label: "pre.plank", set: "cplank=1&cg=0.5" },
  ],
  note: "n.car",
  reset(S) {
    c = make(S);
    smoke = [];
    marks = [];
    c.step(1e-6, gas(S), brake(S));
  },
  change(id, S) {
    if (id === "cr") c.mu = MU[S.cr];
    if (id === "cd") c.drive = S.cd;
    if (id === "cabs") c.abs = S.cabs;
    if (id === "cc") {
      c.cruise = S.cc;
      c.set = c.v;
    }
  },
  time: () => c.time,
  step(dt, S, box) {
    const n = Math.max(1, Math.round(dt / SUB)),
      G = box.predict?.P?.on ? S.cg : gas(S),
      B = box.predict?.P?.on ? S.cb : brake(S);
    for (let i = 0; i < n; i++) c.step(dt / n, G, B);
    // rubber and smoke where a wheel slips
    c.s.forEach((s, i) => {
      if (Math.abs(s) < 0.16 || (c.v < 0.3 && Math.abs(i ? c.wr : c.wf) < 2)) return;
      const x = c.x + (i ? -FRONT : FRONT),
        l = marks.find((m) => m.i === i && c.time - m.t < 0.05);
      if (l) (l.b = x), (l.t = c.time);
      else marks.push({ i, a: x, b: x, t: c.time });
      if (Math.random() < dt * 40) smoke.push({ x, y: 0.05, r: 0.05, t: c.time, u: -Math.sign(s) * 0.7 });
    });
    smoke = smoke.filter((p) => c.time - p.t < 0.9);
    if (marks.length > 60) marks.shift();
  },
  over: () => c.x > 5000,
  log: () => ({ v: c.v * 3.6, ff: c.f[0] / 1000, fr: c.f[1] / 1000, D: -c.D / 1000, a: c.a, wf: c.wf * CAR.R * 3.6, wr: c.wr * CAR.R * 3.6 }),
  readout(S, { fmtNum }) {
    return [
      ["v", fmtNum(c.v * 3.6, 0, "km/h"), c.time < 0.02],
      ["\\omega R", fmtNum((S.cd === "rear" ? c.wr : c.wf) * CAR.R * 3.6, 0, "km/h"), c.time < 0.02],
      ["a", fmtNum(Math.abs(c.a) < 0.005 ? 0 : c.a, 2, "m/s²")],
      ["x", fmtNum(c.x, 1, "m")],
    ];
  },
  handles: () => [],
  drag(x, y, S, box, phase) {
    if (phase === "start") {
      foot = hit(box.g.X(x), box.g.Y(y), box) || null;
      if (!foot) return false;
      const id = foot === "gas" ? "cg" : "cb";
      if (S[id]) (S[id] = 0), box.sync();
      if (!box.running) box.play(true);
      return true;
    }
    if (phase === "end") {
      const was = foot;
      foot = null;
      return !!was;
    }
    if (!foot) return false;
    foot = hit(box.g.X(x), box.g.Y(y), box) || foot;
    return true;
  },
  draw(g, S, box) {
    // a car fits the view by its length: the road goes by
    const f = moved(g, c.x, 0),
      z = sizeOf(box),
      open = !box.veil,
      R = CAR.R,
      fric = (i) => (Math.abs(c.f[i]) < 4 ? 0 : c.f[i]);
    // poles along the road, one every 10 m
    for (let i = Math.floor((f.x0 - 1) / 10); i <= f.x1 / 10 + 1; i++) {
      f.line([[i * 10, 0], [i * 10, 1.7]], { color: "muted", width: 4 });
      if (!box.mini) f.text(`${i * 10} m`, i * 10, 1.7, { dy: -8, align: "center", color: "muted", size: 12 });
    }
    road(f, { gap: 0.5, deep: 0.1 });
    if (S.cr !== "dry") f.line([[f.x0 - 1, -0.02], [f.x1 + 1, -0.02]], { color: S.cr === "ice" ? "ep" : "pos", width: S.cr === "ice" ? 9 : 5, alpha: 0.55 });
    if (open) for (const m of marks) f.line([[m.a, -0.03], [m.b, -0.03]], { width: 5, alpha: 0.6 });
    if (c.plank) f.line([[c.plank.x - 0.6, 0], [c.plank.x + 0.6, 0], [c.plank.x + 0.6, 0.05], [c.plank.x - 0.6, 0.05]], { close: true, fill: "ek", width: 2 });
    // the body leans with the weight that moves
    const tilt = clamp(c.a * 0.0045, -0.05, 0.05),
      put = ([u, v]) => [c.x + u * Math.cos(tilt) - v * Math.sin(tilt), 0.12 + u * Math.sin(tilt) + v * Math.cos(tilt)],
      poly = (pts, o) => f.line(pts.map(put), { close: true, width: 3, ...o });
    poly([[-2, 0.16], [-2.05, 0.62], [-1.75, 0.78], [-1.2, 0.82], [-0.75, 1.26], [0.5, 1.26], [1.05, 0.8], [1.85, 0.66], [2.05, 0.45], [2.02, 0.16]], { fill: "accent" });
    poly([[-1.05, 0.83], [-0.68, 1.17], [-0.15, 1.17], [-0.15, 0.83]], { fill: "surface", width: 2 });
    poly([[-0.05, 0.83], [-0.05, 1.17], [0.46, 1.17], [0.85, 0.83]], { fill: "surface", width: 2 });
    poly([[1.86, 0.5], [2.03, 0.46], [2.03, 0.36], [1.86, 0.36]], { fill: "tile2", width: 2 });
    poly([[-2.04, 0.6], [-1.92, 0.6], [-1.92, 0.42], [-2.04, 0.42]], { fill: brake(S) && (open || c.time < 0.01) ? "force" : "surface", width: 2 });
    [FRONT, -FRONT].forEach((u, i) => {
      const x = c.x + u,
        w = i ? c.wr : c.wf;
      f.circle(x, R + 0.02, R * 1.16, { fill: "ink", width: 0 });
      wheel(f, x, R, R, i ? c.ar : c.af, { fill: S.cd === "all" || (S.cd === "front") === !i ? "tile2" : "surface", blur: clamp((Math.abs(w) - 22) / 20, 0, 1) });
    });
    if (open)
      for (const p of smoke) {
        const t = (c.time - p.t) / 0.9;
        f.circle(p.x + p.u * t, p.y + 0.5 * t, 0.05 + 0.16 * t, { fill: "muted", color: null, width: 0, alpha: 0.4 * (1 - t) });
      }
    if (open) {
      // small forces, as at a steady speed, are drawn eight times longer; the view says so
      const top = Math.max(...c.f.map(Math.abs), c.D);
      big = top < 450 ? 8 : top > 700 ? 1 : big;
      const k = 0.00019 * big * f.sx;
      if (big > 1 && top > 20 && (S.cF || S.cD)) f.text(box.t("car.big"), c.x, -0.16, { dy: 5, align: "center", color: "muted" });
      [FRONT, -FRONT].forEach((u, i) => {
        const x = c.x + u;
        if (S.cF && fric(i)) {
          const len = Math.sign(fric(i)) * Math.max(Math.abs(fric(i)), 330 / big);
          f.vec(x, -0.16, len, 0, { k, color: "force", width: 5, head: 15, label: i ? "f_2" : "f_1", size: 14 });
        }
        if (S.cN) f.vec(x, -0.02, 0, c.N[i], { k: (k / big) * 0.75, color: "f-normal", width: 4, head: 14, label: i ? "N_2" : "N_1" });
        if (S.cT) {
          const T = c.T[i] + c.B[i];
          if (Math.abs(T) > 5) f.turn(x, R, R * f.sx * 0.62, T > 0 ? 2.3 : 0.8, -clamp(T / 700, -2.4, 2.4) - Math.sign(T) * 0.4, { color: "ink", width: 4, head: 13, label: "M" });
        }
      });
      if (S.cD && c.D * big > 260) f.vec(c.x + 2.06 + (c.D * k) / f.sx + 0.12, 0.62, -c.D, 0, { k, color: "f-drag", width: 5, head: 15, label: "", size: 14 });
      if (S.cD && c.D * big > 260) f.text("F_a", c.x + 2.2, 0.62, { dx: (c.D * k) / 2, dy: -10, color: "f-drag", size: 14 });
      if (S.cA && Math.abs(c.a) > 0.04) f.vec(c.x - 0.1, 1.62, c.a, 0, { k: 0.17 * f.sx, color: "acc", width: 5, head: 15, label: "a", size: 15 });
      if (S.cB) {
        const E = Math.max(c.K0 + c.engine, 20000);
        drawBars(g, box, [
          { label: box.t("en.k"), value: c.K / 1000, color: "ek" },
          { label: box.t("en.air"), value: c.air / 1000, color: "f-drag" },
          { label: box.t("en.roll"), value: c.tyres / 1000, color: "tile2" },
          { label: box.t("en.brake"), value: c.brakes / 1000, color: "force" },
          { label: box.t("en.slip"), value: c.slipHeat / 1000, color: "accent" },
        ], { title: box.t("br.car"), max: E / 1000, digits: 0, width: 230 });
      }
    }
    if (!box.mini && open) {
      const p = pedals(box);
      for (const [n, r] of Object.entries(p)) pedal(g, r, n === "gas" ? gas(S) : brake(S), n, foot === n || keys[n], box);
    }
  },
  graphs: [
    { id: "v", title: "g.carv", unit: "km/h", lines: [{ key: "v", color: "vel", label: "g.car" }, { key: "wf", color: "accent", dash: [6, 4], label: "g.frontw" }, { key: "wr", color: "ek", dash: [2, 4], label: "g.rearw" }], least: 10, digits: 0 },
    { id: "f", title: "g.carf", unit: "kN", lines: [{ key: "ff", color: "force", label: "f_1" }, { key: "fr", color: "mom", dash: [6, 4], label: "f_2" }, { key: "D", color: "f-drag", label: "F_a" }], least: 0.5 },
    { id: "a", title: "g.a", unit: "a (m/s²)", height: 110, lines: [{ key: "a", color: "acc", label: "a" }] },
  ],
  questions: [
    { id: "go", set: "", kind: "way", at: () => [FRONT, -0.16], text: "q.cgo", truth: () => c.f[0], zero: 20, why: "y.cgo", until: 1.5, go: (S) => (S.cg = 0.6) },
    { id: "stop", set: "cv=60", kind: "way", at: () => [FRONT, -0.16], text: "q.cstop", truth: () => c.f[0], zero: 20, why: "y.cstop", until: 1, go: (S) => (S.cb = 0.6) },
    { id: "steady", set: "cv=90&cc=1&cB=0", kind: "choice", text: "q.steady", options: ["q.steady.a", "q.steady.b", "q.steady.c"], right: 1, why: "y.steady", until: 3 },
    { id: "abs", set: "cv=80&cabs=0", kind: "choice", text: "q.abs", options: ["q.abs.a", "q.abs.b", "q.abs.c"], right: 0, why: "y.abs", until: () => c.v === 0, go: (S) => (S.cb = 1) },
    { id: "ice", set: "cr=ice", kind: "sketch", key: "v", color: "vel", label: "v (km/h)", range: () => ({ x1: 5, y0: 0, y1: 40 }), from: () => 0, text: "q.ice", why: "y.ice", until: 5, go: (S) => (S.cg = 1) },
  ],
  asks: [
    { id: "f1", kind: "way", at: () => [FRONT, -0.16], text: "ask.f1", truth: () => c.f[0], zero: 20, until: 1.2 },
    { id: "f2", kind: "way", at: () => [-FRONT, -0.16], text: "ask.f2", truth: () => c.f[1], zero: 20, until: 1.2 },
    { id: "v", kind: "sketch", key: "v", color: "vel", label: "v (km/h)", range: () => ({ x1: 6, y0: 0, y1: 140 }), from: (S) => S.cv, text: "ask.v", until: 6 },
  ],
};

function pedal(g, { x, y, w, h }, down, name, held, box) {
  const { ctx, C } = g,
    s = 7 * down;
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = C.ink;
  ctx.fillStyle = C.ink;
  ctx.fillRect(x + 5, y + 6, w, h);
  ctx.fillStyle = held || down > 0 ? (name === "gas" ? C.vel : C.force) : C.surface;
  ctx.fillRect(x + s * 0.6, y + s * 0.7, w, h);
  ctx.strokeRect(x + s * 0.6, y + s * 0.7, w, h);
  for (let i = 1; i < 4; i++) {
    const yy = y + s * 0.7 + (h * 0.72 * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.6 + w * 0.2, yy);
    ctx.lineTo(x + s * 0.6 + w * 0.8, yy);
    ctx.stroke();
  }
  ctx.fillStyle = held || down > 0 ? C.surface : C.ink;
  ctx.font = `700 ${box.w < 560 ? 10 : 12}px "Space Mono", monospace`;
  ctx.textAlign = "center";
  ctx.fillText(box.t(`ped.${name}`), x + s * 0.6 + w / 2, y + s * 0.7 + h - 8);
  ctx.restore();
}
/** The arrow keys hold the pedals down: up is the gas, down the brake. */
export function listen(box, active) {
  const at = { ArrowUp: "gas", ArrowDown: "brake" };
  const set = (e, on) => {
    const n = at[e.key];
    if (!n || !active() || (on && e.target.closest?.("input, select, textarea, [role=slider], [role=tab], dialog"))) return;
    if (on) e.preventDefault();
    keys[n] = on;
    if (on && !box.running && !box.veil) box.play(true);
  };
  addEventListener("keydown", (e) => set(e, true));
  addEventListener("keyup", (e) => set(e, false));
  addEventListener("blur", () => (keys = { gas: false, brake: false }));
}
