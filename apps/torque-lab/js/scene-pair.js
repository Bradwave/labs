// Torque Lab · scene-pair.js
// Two particles and one link: a push, a pull along the line that joins them, and nothing else. They end up spinning.
import { Cluster, STEP } from "./cluster.js";
import { moved, sizeOf, ball, centreMark, knob, clamp, DEG } from "../../kit/figures.js";

const PER_N = 0.16; // metres of arrow for each newton
let c = null,
  time = 0,
  cam = [0, 0],
  trails = [[], []],
  finger = null; // { i, x, y } a hand that pulls a particle with an elastic band
const link = () => c.links[0];
const pushing = (S) => S.pf > 0 && time < S.pt - 1e-9;
function pushes(S) {
  const out = [];
  if (pushing(S)) {
    const a = c.angle() + S.pa * DEG;
    out.push({ i: 0, fx: S.pf * Math.cos(a), fy: S.pf * Math.sin(a) });
  }
  if (finger) {
    const dx = finger.x - c.x[finger.i],
      dy = finger.y - c.y[finger.i],
      d = Math.hypot(dx, dy) || 1e-9,
      f = Math.min(8, 9 * d);
    out.push({ i: finger.i, fx: (f * dx) / d, fy: (f * dy) / d, hand: true });
  }
  return out;
}

export default {
  id: "pair",
  icon: '<circle class="f" cx="5" cy="17" r="3"/><circle cx="19" cy="7" r="3"/><path d="M7.500 15.300L16.500 8.700"/>',
  auto: false,
  plane: { x0: -2.1, x1: 2.1, y0: -1.5, y1: 1.5 },
  schema: [
    { id: "pf", type: "slider", label: "p.push", unit: "N", min: 0, max: 6, step: 0.1, decimals: 1, default: 3, color: "force" },
    { id: "pa", type: "dial", turn: true, label: "p.dir", unit: "°", min: -180, max: 180, step: 5, decimals: 0, default: -90 },
    { id: "pt", type: "slider", label: "p.lasts", unit: "s", min: 0.1, max: 6, step: 0.1, decimals: 1, default: 0.6 },
    { id: "pl", type: "slider", label: "p.len", unit: "m", min: 0.5, max: 1.6, step: 0.05, decimals: 2, default: 1.2, live: true },
    { id: "pw", type: "slider", label: "p.w0", unit: "rad/s", min: -6, max: 6, step: 0.5, decimals: 1, default: 0, level: "more" },
    { id: "pm", type: "slider", label: "p.m2", unit: "kg", min: 0.5, max: 4, step: 0.5, decimals: 1, default: 1, level: "more" },
    { id: "pF", type: "toggle", label: "lg.push", default: true },
    { id: "pT", type: "toggle", label: "lg.link", default: true },
    { id: "pV", type: "toggle", label: "lg.vel", default: false },
    { id: "pA", type: "toggle", label: "lg.acc", default: false },
    { id: "pR", type: "toggle", label: "lg.trail", default: true },
  ],
  legend: [
    { key: "pF", color: "force" },
    { key: "pT", color: "f-link" },
    { key: "pV", color: "vel" },
    { key: "pA", color: "acc" },
    { key: "pR", color: "tile2" },
  ],
  presets: [
    { label: "pre.oneside", set: "" },
    { label: "pre.along", set: "pa=180&pf=2" },
    { label: "pre.keep", set: "pt=6&pf=1" },
    { label: "pre.spin", set: "pf=0&pw=3&pV=1" },
  ],
  note: "n.pair",
  reset(S) {
    const l = S.pl,
      M = 1 + S.pm;
    c = new Cluster({ pts: [[(-l * S.pm) / M, 0], [l / M, 0]], links: [[0, 1, "side"]] }, [1, S.pm]);
    if (S.pw) c.spin(S.pw);
    time = 0;
    cam = [0, 0];
    trails = [[], []];
    finger = null;
    c.forces(pushes(S));
  },
  time: () => time,
  step(dt, S) {
    const n = Math.max(1, Math.round(dt / STEP)),
      h = dt / n,
      q = link();
    for (let i = 0; i < n; i++) {
      // the winch: the link takes its new length at half a metre per second
      q.l += clamp(S.pl - q.l, -0.5 * h, 0.5 * h);
      c.step(h, pushes(S));
      time += h;
    }
    c.forces(pushes(S));
    trails.forEach((r, i) => {
      r.push([c.x[i], c.y[i]]);
      if (r.length > 260) r.shift();
    });
    // the view follows only when the pair is about to leave it
    const m = c.centre();
    cam[0] += clamp(m.x - cam[0] - clamp(m.x - cam[0], -0.8, 0.8), -1, 1);
    cam[1] += clamp(m.y - cam[1] - clamp(m.y - cam[1], -0.45, 0.45), -1, 1);
  },
  log(S) {
    const { w, L } = c.sums(),
      m = c.centre(),
      rA = Math.hypot(c.x[0] - m.x, c.y[0] - m.y);
    return { w, L, T: link().pull, need: c.m[0] * w * w * rA, aA: Math.hypot(c.ax[0], c.ay[0]), aB: Math.hypot(c.ax[1], c.ay[1]) };
  },
  readout(S, { fmtNum }) {
    const { w } = c.sums();
    return [
      ["t", fmtNum(time, 2, "s"), true],
      ["\\omega", fmtNum(w, 2, "rad/s")],
      ["T", fmtNum(link().pull, 2, "N")],
      ["a_A", fmtNum(Math.hypot(c.ax[0], c.ay[0]), 2, "m/s²")],
      ["a_B", fmtNum(Math.hypot(c.ax[1], c.ay[1]), 2, "m/s²")],
    ];
  },
  handles(S) {
    const a = c.angle() + S.pa * DEG,
      out = [
        { id: "A", x: c.x[0] - cam[0], y: c.y[0] - cam[1], r: 18 },
        { id: "B", x: c.x[1] - cam[0], y: c.y[1] - cam[1], r: 18 },
      ];
    if (S.pF && time < S.pt) out.unshift({ id: "tip", x: c.x[0] - cam[0] + S.pf * PER_N * Math.cos(a), y: c.y[0] - cam[1] + S.pf * PER_N * Math.sin(a), r: 12 });
    return out;
  },
  move(id, x, y, S, box) {
    x += cam[0];
    y += cam[1];
    if (id === "tip") {
      const dx = x - c.x[0],
        dy = y - c.y[0],
        a = (Math.atan2(dy, dx) - c.angle()) / DEG;
      S.pf = Math.round(clamp(Math.hypot(dx, dy) / PER_N, 0, 6) * 10) / 10;
      S.pa = Math.round((((a + 540) % 360) - 180) / 5) * 5;
      c.forces(pushes(S));
      box.sync();
      return;
    }
    finger = { i: id === "A" ? 0 : 1, x, y };
    if (!box.running) box.play(true);
  },
  drop() {
    finger = null;
  },
  draw(g, S, box) {
    const f = moved(g, ...cam),
      z = sizeOf(box),
      m = c.centre(),
      P = [0, 1].map((i) => [c.x[i], c.y[i]]);
    f.grid({ axes: false, labels: false, dx: 0.5, dy: 0.5 });
    if (S.pR) trails.forEach((r, i) => f.line(r, { color: i ? "accent" : "tile2", width: 3, alpha: 0.6 }));
    const T = link().pull;
    f.line(P, { color: "ink", width: 7 });
    f.line(P, { color: S.pT && !box.veil && Math.abs(T) > 0.05 ? "f-link" : "muted", width: 3 });
    ball(f, ...P[0], 17 * z, { word: "A", hot: box.hot === "A" });
    ball(f, ...P[1], 17 * z * Math.cbrt(S.pm), { word: "B", fill: "accent", hot: box.hot === "B" });
    centreMark(f, m.x, m.y, 7 * z);
    if (finger) f.line([P[finger.i], [finger.x, finger.y]], { color: "force", width: 2.5, dash: [3, 4] });
    if (S.pT && !box.veil && Math.abs(T) > 0.02) {
      const l = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]),
        u = [(P[1][0] - P[0][0]) / l, (P[1][1] - P[0][1]) / l];
      f.vec(...P[0], u[0] * T, u[1] * T, { k: PER_N * f.sx, color: "f-link", label: "T" });
      f.vec(...P[1], -u[0] * T, -u[1] * T, { k: PER_N * f.sx, color: "f-link", label: "T" });
    }
    if (S.pV && !box.veil) P.forEach((p, i) => f.vec(...p, c.vx[i], c.vy[i], { k: 0.28 * f.sx, color: "vel", label: i ? "v_B" : "v_A" }));
    if (S.pA && !box.veil) P.forEach((p, i) => f.vec(...p, c.ax[i], c.ay[i], { k: 0.12 * f.sx, color: "acc", label: i ? "a_B" : "a_A" }));
    if (S.pF && pushing(S)) {
      const a = c.angle() + S.pa * DEG,
        d = [S.pf * Math.cos(a), S.pf * Math.sin(a)];
      f.vec(...P[0], ...d, { k: PER_N * f.sx, color: "force", width: 4, head: 14, label: "F" });
      if (!box.mini) knob(f, P[0][0] + d[0] * PER_N, P[0][1] + d[1] * PER_N, box.hot === "tip");
    }
  },
  graphs: [
    { id: "w", title: "g.w", unit: "\\omega (rad/s)", lines: [{ key: "w", color: "vel", label: "\\omega" }] },
    { id: "T", title: "g.T", unit: "T (N)", lines: [{ key: "T", color: "f-link", label: "T" }, { key: "need", color: "ink", dash: [6, 4], label: "m\\omega²r" }] },
    { id: "a", title: "g.aAB", unit: "a (m/s²)", lines: [{ key: "aA", color: "acc", label: "A" }, { key: "aB", color: "accent", dash: [6, 4], label: "B" }] },
    { id: "L", title: "g.L", unit: "L (kg·m²/s)", height: 110, lines: [{ key: "L", color: "mom", label: "L" }] },
  ],
  questions: [
    { id: "first", set: "pf=3&pt=0.6", kind: "choice", text: "q.first", options: ["q.first.a", "q.first.b", "q.first.c"], right: 2, why: "y.first", until: 0.7 },
    { id: "winch", set: "pf=0&pw=2&pl=1.4&pV=1", kind: "choice", text: "q.winch", options: ["q.faster", "q.slower", "q.same"], right: 0, why: "y.winch", until: 2.4, go: (S) => (S.pl = 0.7) },
    { id: "off", set: "pf=1.5&pt=1.5", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 4, y0: 0, y1: 3 }), from: () => 0, text: "q.off", why: "y.off", until: 4 },
  ],
  asks: [
    { id: "w", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 4, y0: -8, y1: 8 }), text: "ask.w", until: 4 },
    { id: "T", kind: "sketch", key: "T", color: "f-link", label: "T (N)", range: () => ({ x1: 4, y0: -2, y1: 12 }), text: "ask.T", until: 4 },
  ],
};
