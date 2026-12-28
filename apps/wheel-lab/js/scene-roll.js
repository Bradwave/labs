// Wheel Lab · scene-roll.js
// A wheel that rolls: the path of any of its points, and why every point has its own velocity.
import { pointVelocity } from "./wheel.js";
import { wheel, road } from "./draw.js";
import { moved, sizeOf, clamp, DEG } from "../../kit/figures.js";

const R = 0.55;
let x = 0,
  a = 0, // turned clockwise by
  time = 0,
  trail = [],
  hand = null; // the finger that rolls the wheel: { x, v, at }
const w = (S) => ((hand ? hand.v : S.rv) * S.rs) / R;
const v = (S) => (hand ? hand.v : S.rv);
const phi = (S) => S.rp * DEG - a;
const mark = (S) => [x + S.rr * R * Math.cos(phi(S)), R + S.rr * R * Math.sin(phi(S))];
const speed = (S) => pointVelocity(v(S), w(S), S.rr * R, phi(S));

export default {
  id: "roll",
  icon: '<circle cx="12" cy="11" r="8"/><path d="M12 3v16M4 11h16M2 21h20"/><circle class="f" cx="17.700" cy="5.300" r="2"/>',
  auto: true,
  plane: (S, box) => ((w) => ({ x0: -w, x1: w, y0: -0.3, y1: 1.55 }))(box?.w < 560 ? 1.05 : 1.4),
  schema: [
    { id: "rv", type: "slider", label: "p.rv", unit: "m/s", min: -2, max: 2, step: 0.1, decimals: 1, default: 0.8, live: true, color: "vel" },
    { id: "rr", type: "slider", label: "p.rr", unit: "R", min: 0, max: 1.4, step: 0.05, decimals: 2, default: 1, live: true },
    { id: "rp", type: "dial", turn: true, label: "p.rp", unit: "°", min: -180, max: 180, step: 5, decimals: 0, default: -90, live: true },
    { id: "rs", type: "slider", label: "p.rs", hint: "p.rsH", min: 0, max: 2, step: 0.05, decimals: 2, default: 1, live: true, level: "more" },
    { id: "rP", type: "toggle", label: "lg.path", default: true },
    { id: "rV", type: "toggle", label: "lg.vel", default: true },
    { id: "rS", type: "toggle", label: "lg.split", default: false },
    { id: "rF", type: "toggle", label: "lg.field", default: false },
    { id: "rC", type: "toggle", label: "lg.pivot", default: false },
  ],
  legend: [
    { key: "rV", color: "vel" },
    { key: "rP", color: "accent" },
    { key: "rS", color: "force" },
    { key: "rF", color: "muted" },
    { key: "rC", color: "ink" },
  ],
  presets: [
    { label: "pre.rim", set: "" },
    { label: "pre.split", set: "rS=1&rp=30&rv=0.5" },
    { label: "pre.field", set: "rF=1&rC=1&rP=0&rv=0.5" },
    { label: "pre.train", set: "rr=1.3" },
    { label: "pre.slide", set: "rs=0" },
  ],
  note: "n.roll",
  reset() {
    x = a = time = 0;
    trail = [];
    hand = null;
  },
  change(id) {
    if (id === "rr" || id === "rp") trail = [];
  },
  time: () => time,
  step(dt, S) {
    if (hand && performance.now() - hand.at > 90) hand.v = 0;
    const n = 4;
    for (let i = 0; i < n; i++) {
      x += (v(S) * dt) / n;
      a += (w(S) * dt) / n;
      trail.push(mark(S));
    }
    if (trail.length > 2200) trail.splice(0, trail.length - 2200);
    time += dt;
  },
  log: (S) => ({ vP: Math.hypot(...speed(S)), v: Math.abs(v(S)), y: mark(S)[1] }),
  readout(S, { fmtNum }) {
    return [
      ["v", fmtNum(v(S), 2, "m/s"), true],
      ["\\omega R", fmtNum(w(S) * R, 2, "m/s"), true],
      ["v_P", fmtNum(Math.hypot(...speed(S)), 2, "m/s")],
    ];
  },
  handles: (S) => ((p) => [{ id: "P", x: p[0] - x, y: p[1], r: 20 }])(mark(S)),
  move(id, X, Y, S, box) {
    S.rr = clamp(Math.round(Math.hypot(X, Y - R) / R / 0.05) * 0.05, 0, 1.4);
    let d = (Math.atan2(Y - R, X) + a) / DEG;
    d = ((((Math.round(d / 5) * 5 + 180) % 360) + 360) % 360) - 180;
    S.rp = d;
    trail = [];
    box.sync();
  },
  // a hand on the wheel rolls it back and forth
  drag(X, Y, S, box, phase) {
    if (phase === "start") {
      if (Math.hypot(X, Y - R) > R * 1.05) return false;
      hand = { x: X, v: 0, at: performance.now(), was: box.running };
      box.play(true);
      return true;
    }
    if (phase === "end") {
      hand = null;
      return true;
    }
    if (!hand) return false;
    const now = performance.now(),
      dt = Math.max(0.008, (now - hand.at) / 1000);
    hand.v = 0.55 * hand.v + 0.45 * clamp((X - hand.x) / dt, -5, 5);
    hand.x = X;
    hand.at = now;
    return true;
  },
  draw(g, S, box) {
    const f = moved(g, x, 0),
      z = sizeOf(box),
      open = !box.veil,
      k = 0.3 * f.sx,
      p = mark(S),
      u = speed(S);
    road(f);
    if (S.rP && open) f.line(trail, { color: "accent", width: 3.5 });
    wheel(f, x, R, R, a, { hot: !!hand });
    f.dot(x, R, { r: 4 * z, fill: "ink" });
    if (S.rC && open) {
      // about the point on the ground every point moves as on a turntable
      f.line([[x, 0], p], { width: 2, dash: [5, 4] });
      f.dot(x, 0, { r: 7 * z, fill: "surface", width: 3 });
    }
    if (S.rF && open)
      for (let i = 0; i < 24; i++) {
        const r = (i % 2 ? 1 : 0.5) * R,
          t = (i * Math.PI) / 12,
          q = pointVelocity(v(S), w(S), r, t);
        f.vec(x + r * Math.cos(t), R + r * Math.sin(t), ...q, { k: k * 0.7, color: "muted", width: 2, head: 8 });
      }
    if (S.rS && open) {
      const c = [v(S), 0],
        o = [u[0] - c[0], u[1]];
      f.vec(...p, ...c, { k, color: "pos", width: 3, label: "v_C" });
      f.vec(...p, ...o, { k, color: "force", width: 3, label: "\\omega r" });
      const q = (d) => [p[0] + (d[0] * k) / f.sx, p[1] + (d[1] * k) / f.sy];
      f.line([q(c), q(u), q(o)], { color: "muted", width: 1.5, dash: [4, 4] });
      f.vec(x, R, ...c, { k, color: "pos", width: 3 });
    }
    if (S.rV && open) {
      if (Math.hypot(...u) > 0.03) f.vec(...p, ...u, { k, color: "vel", width: 4.5, head: 15, label: "v_P", size: 15 });
      else f.text("v_P = 0", ...p, { dx: 14, dy: 24, color: "vel", size: 14 });
    }
    f.dot(...p, { r: (box.hot === "P" ? 11 : 8) * z, fill: "accent", width: 2.5 });
  },
  graphs: [
    { id: "v", title: "g.vP", unit: "m/s", lines: [{ key: "vP", color: "vel", label: "v_P" }, { key: "v", color: "ink", dash: [6, 4], label: "g.centre" }], least: 0.5 },
    { id: "y", title: "g.yP", unit: "m", height: 110, lines: [{ key: "y", color: "pos", label: "y_P" }], least: 0.5 },
  ],
  questions: [
    { id: "low", set: "rp=-90", kind: "arrow", text: "q.low", at: (S) => ((p) => [p[0] - x, p[1]])(mark(S)), truth: speed, why: "y.low", until: 0, zero: 0.05 },
    { id: "top", set: "rp=90", kind: "choice", text: "q.top", options: ["q.top.a", "q.top.b", "q.top.c"], right: 2, why: "y.top", until: 0.02 },
    { id: "side", set: "rp=0", kind: "arrow", text: "q.side", at: (S) => ((p) => [p[0] - x, p[1]])(mark(S)), truth: speed, why: "y.side", until: 0, zero: 0.05 },
    { id: "speed", set: "rv=0.8", kind: "sketch", key: "vP", color: "vel", label: "v_P (m/s)", range: () => ({ x1: 6, y0: 0, y1: 2 }), from: () => 0, text: "q.speed", why: "y.speed", until: 6 },
  ],
  asks: [
    { id: "arrow", kind: "arrow", text: "ask.arrow", at: (S) => ((p) => [p[0] - x, p[1]])(mark(S)), truth: speed, until: 0, zero: 0.05 },
    { id: "v", kind: "sketch", key: "vP", color: "vel", label: "v_P (m/s)", range: () => ({ x1: 5, y0: 0, y1: 4 }), text: "ask.vP", until: 5 },
  ],
};
