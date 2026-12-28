// Wheel Lab · scene-grip.js
// Friction at work: a ball thrown without spin, a wheel that spins on the spot, a motor that pushes. How much friction
// rolling needs, and how much the ground can give.
import { g as G, onGround, groundStep } from "./wheel.js";
import { wheel, road } from "./draw.js";
import { drawBars } from "../../kit/scenes.js";
import { moved, sizeOf, clamp } from "../../kit/figures.js";

const R = 0.3,
  M = 5,
  KIND = { 1: "hoop", 0.5: "disc", 0.4: "sphere" };
let q = null,
  time = 0,
  x = 0,
  a = 0,
  cam = 0,
  marks = []; // where it slipped on the ground
const given = (S) => ({ m: M, R, k: S.gk, mu: S.gmu, tau: S.gt, F: S.gF, v: q.v, w: q.w });

export default {
  id: "grip",
  icon: '<circle cx="12" cy="10" r="7"/><path d="M2 21h20M12 17h8M17 14l3 3-3 3"/>',
  auto: false,
  plane: (S, box) => ((w) => ({ x0: -w, x1: w, y0: -0.32, y1: 1 }))(box?.w < 560 ? 0.8 : 1.2),
  schema: [
    { id: "gv", type: "slider", label: "p.v0", unit: "m/s", min: -4, max: 6, step: 0.5, decimals: 1, default: 4, color: "vel" },
    { id: "gw", type: "slider", label: "p.wR0", hint: "p.wR0H", unit: "m/s", min: -8, max: 8, step: 0.5, decimals: 1, default: 0 },
    { id: "gmu", type: "slider", label: "p.mu", min: 0, max: 1, step: 0.05, decimals: 2, default: 0.2, live: true, color: "force" },
    { id: "gt", type: "slider", label: "p.motor", hint: "p.motorH", unit: "N·m", min: -12, max: 12, step: 0.5, decimals: 1, default: 0, live: true },
    { id: "gk", type: "seg", label: "p.body", options: [{ v: 0.4, label: "bd.sphere" }, { v: 0.5, label: "bd.disc" }, { v: 1, label: "bd.hoop" }], default: 0.4, level: "more" },
    { id: "gF", type: "slider", label: "p.pull", unit: "N", min: -20, max: 20, step: 1, decimals: 0, default: 0, live: true, level: "more" },
    { id: "gV", type: "toggle", label: "lg.vel", default: true },
    { id: "gC", type: "toggle", label: "lg.touch", default: true },
    { id: "gR", type: "toggle", label: "lg.fric", default: true },
    { id: "gB", type: "toggle", label: "lg.meter", default: true },
  ],
  legend: [
    { key: "gV", color: "vel" },
    { key: "gR", color: "force" },
    { key: "gC", color: "accent" },
    { key: "gB", color: "tile2" },
  ],
  presets: [
    { label: "pre.bowling", set: "" },
    { label: "pre.coast", set: "gv=2&gw=2&gmu=0.5" },
    { label: "pre.motor", set: "gv=0&gt=4&gmu=0.5&gk=0.5" },
    { label: "pre.burn", set: "gv=0&gt=10&gmu=0.2&gk=0.5" },
    { label: "pre.brake", set: "gv=5&gw=5&gt=-4&gmu=0.5&gk=0.5" },
    { label: "pre.back", set: "gv=2.5&gw=-8&gmu=0.3" },
  ],
  note: "n.grip",
  reset(S) {
    q = { v: S.gv, w: S.gw / R };
    q.now = onGround(given(S));
    time = x = a = cam = 0;
    marks = [];
  },
  change(id, S) {
    q.now = onGround(given(S));
  },
  time: () => time,
  step(dt, S) {
    const n = 20,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      const s = groundStep(given(S), h),
        { v, w } = q;
      q.v = s.v;
      q.w = s.w;
      x += ((v + s.v) / 2) * h;
      a += ((w + s.w) / 2) * h;
    }
    q.now = onGround(given(S), 1e-6);
    if (!q.now.rolls) {
      const l = marks[marks.length - 1];
      if (l && l.t > time - 0.06 && Math.sign(x - l.b) === l.s) (l.b = x), (l.t = time);
      else marks.push({ a: x, b: x + q.v * dt, t: time, s: Math.sign(q.v) || 1 });
    }
    cam = x;
    time += dt;
  },
  over: () => Math.abs(q.v) > 60 || Math.abs(q.w * R) > 60,
  log: () => ({ v: q.v, wR: q.w * R, f: q.now.f }),
  readout(S, { fmtNum, t }) {
    return [
      ["v", fmtNum(q.v, 2, "m/s"), time === 0],
      ["\\omega R", fmtNum(q.w * R, 2, "m/s"), time === 0],
      ["f", fmtNum(q.now.f, 1, "N")],
      [t("r.state"), t(q.now.rolls ? "st.rolls" : "st.slips")],
    ];
  },
  draw(g, S, box) {
    const f = moved(g, cam, 0),
      z = sizeOf(box),
      open = !box.veil,
      slip = q.v - q.w * R;
    road(f, { gap: 0.25, deep: 0.05 });
    if (open) for (const m of marks) f.line([[m.a, -0.012], [m.b, -0.012]], { color: "force", width: 6, alpha: 0.55 });
    wheel(f, x, R, R, a, { kind: KIND[S.gk], fill: "tile2", blur: clamp((Math.abs(q.w) - 28) / 25, 0, 1) });
    f.dot(x, R, { r: 4 * z, fill: "ink" });
    if (S.gt && (open || time === 0)) f.turn(x, R, R * 0.6 * f.sx, 1.9, -clamp(S.gt / 4, -2.6, 2.6), { color: "ink", width: 4, head: 14, label: "M", size: 15 });
    if (S.gF) f.vec(x, R, S.gF, 0, { k: 0.03 * f.sx, color: "pos", width: 4, label: "F" });
    if (S.gV && (open || time === 0)) {
      if (Math.abs(q.v) > 0.02) f.vec(x, R, q.v, 0, { k: 0.13 * f.sx, color: "vel", width: 4.5, head: 15, label: "v", size: 15 });
      if (Math.abs(q.w * R) > 0.05) f.turn(x, R, R * f.sx + 18, 2.2, -clamp((q.w * R) / 3, -2.8, 2.8), { color: "vel", width: 4, head: 14, label: "\\omega", size: 15 });
    }
    if (open && S.gC && Math.abs(slip) > 0.03) f.vec(x, 0.02, slip, 0, { k: 0.13 * f.sx, color: "accent", width: 3.5, head: 13, label: "v_P" });
    if (open && S.gR && Math.abs(q.now.f) > 0.05) f.vec(x, -0.09, q.now.f, 0, { k: 0.028 * f.sx, color: "force", width: 5, head: 16, label: "f", size: 15 });
    if (open && S.gB) drawBars(g, box, [{ label: box.t("br.need"), value: Math.abs(q.now.need), color: Math.abs(q.now.need) > q.now.most + 1e-9 ? "force" : "tile2" }, { label: box.t("br.most"), value: q.now.most, color: "accent" }], { title: box.t("br.fric"), max: Math.max(M * G * 0.5, q.now.most, Math.abs(q.now.need)) });
  },
  graphs: [
    { id: "v", title: "g.vw", unit: "m/s", lines: [{ key: "v", color: "vel", label: "v" }, { key: "wR", color: "accent", dash: [6, 4], label: "\\omega R" }] },
    { id: "f", title: "g.f", unit: "f (N)", height: 130, lines: [{ key: "f", color: "force", label: "f" }], least: 4 },
  ],
  questions: [
    { id: "bowl", set: "", kind: "sketch", key: "v", color: "vel", label: "v (m/s)", range: () => ({ x1: 2, y0: 0, y1: 5 }), from: () => 4, text: "q.bowl", why: "y.bowl", until: 2 },
    { id: "drive", set: "gv=1&gw=1&gt=4&gmu=0.5&gk=0.5", kind: "way", at: () => [0, -0.09], text: "q.drive", truth: () => q.now.f, zero: 0.2, why: "y.drive", until: 0.8 },
    { id: "coast", set: "gv=2&gw=2&gmu=0.5&gk=0.5", kind: "way", at: () => [0, -0.09], text: "q.coast", truth: () => q.now.f, zero: 0.2, why: "y.coast", until: 0.8 },
    { id: "mu", set: "gmu=0.6", kind: "choice", text: "q.mu", options: ["q.more", "q.less", "q.equal"], right: 2, why: "y.mu", until: 1.6 },
    { id: "gas", set: "gv=0&gt=4&gmu=0.2&gk=0.5", kind: "choice", text: "q.gas", options: ["q.gas.a", "q.gas.b", "q.gas.c"], right: 2, why: "y.gas", until: 2, go: (S) => (S.gt = 10) },
  ],
  asks: [
    { id: "f", kind: "way", at: () => [0, -0.09], text: "ask.f", truth: () => q.now.f, zero: 0.2, until: 0.3 },
    { id: "v", kind: "sketch", key: "v", color: "vel", label: "v (m/s)", range: () => ({ x1: 3, y0: -8, y1: 8 }), from: (S) => S.gv, text: "ask.v", until: 3 },
  ],
};
