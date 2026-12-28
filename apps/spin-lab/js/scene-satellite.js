// Spin Lab · scene-satellite.js
// A satellite that turns with nothing to push on: the wheel inside goes one way, the body the other. L stays zero.
import { Satellite } from "./spin.js";
import { drawBars } from "../../kit/scenes.js";
import { sizeOf, pinMark, clamp, DEG } from "../../kit/figures.js";
import { sound } from "../../kit/kit.js";

const WHEEL = 0.34,
  TOL = 3 * DEG;
let s = null,
  time = 0,
  hand = null, // { a: the last angle of the finger, w: its speed, at }
  found = 0,
  calm = 0; // how long it has been pointing at the star
const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const off = (S) => norm(S.tstar * DEG - s.a);
const counted = (S) => ({ all: s.L, body: S.tb * s.wb, wheel: S.tw * s.ww })[S.ts];

export default {
  id: "satellite",
  icon: '<rect x="8" y="8" width="8" height="8"/><circle class="f" cx="12" cy="12" r="2.200"/><path d="M1.500 9.500h4.500v5H1.500zM18 9.500h4.500v5H18zM6 12h2M16 12h2"/>',
  auto: true,
  plane: { x0: -1.75, x1: 1.75, y0: -1.5, y1: 1.5 },
  schema: [
    { id: "trel", type: "slider", label: "p.trel", unit: "rad/s", min: -30, max: 30, step: 1, decimals: 0, default: 0, live: true },
    { id: "tjet", type: "seg", label: "p.jet", options: [{ v: -1, label: "↻" }, { v: 0, label: "jet.off" }, { v: 1, label: "↺" }], default: 0, live: true },
    { id: "tstar", type: "dial", turn: true, label: "p.star", unit: "°", min: -180, max: 180, step: 5, decimals: 0, default: 100, live: true },
    { id: "ts", type: "seg", label: "p.sys", options: ["all", "body", "wheel"].map((v) => ({ v, label: `ts.${v}` })), default: "all", live: true },
    { id: "tb", type: "slider", label: "p.tb", unit: "kg·m²", min: 2, max: 12, step: 0.5, decimals: 1, default: 6, level: "more" },
    { id: "tw", type: "slider", label: "p.tw", unit: "kg·m²", min: 0.1, max: 1, step: 0.1, decimals: 1, default: 0.5, level: "more" },
    { id: "tW", type: "toggle", label: "lg.w", default: true },
    { id: "tT", type: "toggle", label: "lg.torques", default: true },
    { id: "tB", type: "toggle", label: "lg.barsL", default: true },
  ],
  legend: [
    { key: "tW", color: "vel" },
    { key: "tT", color: "force" },
    { key: "tB", color: "mom" },
  ],
  presets: [
    { label: "pre.rest", set: "" },
    { label: "pre.spinup", set: "trel=15" },
    { label: "pre.light", set: "tb=2&tw=1&trel=4" },
    { label: "pre.jet", set: "tjet=1" },
  ],
  note: "n.satellite",
  reset(S) {
    s = new Satellite({ Ib: S.tb, Iw: S.tw });
    time = found = calm = 0;
    hand = null;
  },
  time: () => time,
  step(dt, S, box) {
    const n = 10;
    if (hand && performance.now() - hand.at > 90) hand.w = 0;
    for (let i = 0; i < n; i++) s.step(dt / n, hand ? hand.w : S.trel, hand ? 0 : S.tjet * 1.5, hand ? 60 : 3);
    time += dt;
    // on the star, and still
    calm = Math.abs(off(S)) < TOL && Math.abs(s.wb) < 0.05 ? calm + dt : 0;
    if (calm > 0.6 && !box.mini && !box.predict?.P?.on) {
      found++;
      calm = 0;
      sound("done");
      let a;
      do a = Math.round((Math.random() * 360 - 180) / 5) * 5;
      while (Math.abs(norm(a * DEG - s.a)) < 0.9);
      S.tstar = a;
      box.sync();
    }
  },
  log: (S) => ({ L: counted(S), Lb: S.tb * s.wb, Lw: S.tw * s.ww, a: s.a / DEG, wb: s.wb }),
  readout(S, { fmtNum, t }) {
    return [
      [t("r.body"), fmtNum(s.wb, 2, "rad/s")],
      [t("r.wheel"), fmtNum(s.ww, 1, "rad/s")],
      ["L", fmtNum(counted(S), 2, "kg·m²/s")],
      [t("r.stars"), String(found), true],
    ];
  },
  handles(S) {
    return [{ id: "star", x: 1.4 * Math.cos(S.tstar * DEG), y: 1.4 * Math.sin(S.tstar * DEG), r: 20 }];
  },
  move(id, x, y, S, box) {
    S.tstar = Math.round(Math.atan2(y, x) / DEG / 5) * 5;
    box.sync();
  },
  // a finger on the wheel turns it
  drag(x, y, S, box, phase) {
    if (phase === "start") {
      if (Math.hypot(x, y) > WHEEL * 1.25) return false;
      hand = { a: Math.atan2(y, x) - s.a, w: 0, at: performance.now() };
      if (S.trel) {
        S.trel = 0;
        box.sync();
      }
      if (!box.running) box.play(true);
      return true;
    }
    if (phase === "end") {
      hand = null;
      return true;
    }
    if (!hand) return false;
    const a = Math.atan2(y, x) - s.a,
      now = performance.now(),
      dt = Math.max(0.008, (now - hand.at) / 1000);
    hand = { a, w: 0.6 * hand.w + 0.4 * clamp(norm(a - hand.a) / dt, -40, 40), at: now };
    return true;
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      { ctx } = g,
      c = Math.cos(s.a),
      n = Math.sin(s.a),
      put = (x, y) => [x * c - y * n, x * n + y * c],
      poly = (pts, o) => g.line(pts.map((p) => put(...p)), { close: true, width: 2.5, ...o }),
      dim = (who) => (S.ts === "all" || S.ts === who || !open ? 1 : 0.3),
      star = [1.4 * Math.cos(S.tstar * DEG), 1.4 * Math.sin(S.tstar * DEG)],
      good = Math.abs(off(S)) < TOL;
    // a few stars far away, always the same
    for (let i = 0; i < 46; i++) g.dot(((i * 0.7543) % 1) * 5 - 2.5, ((i * 0.5698 + 0.13) % 1) * 3.4 - 1.7, { r: (i % 3) * 0.5 + 0.9, fill: "muted", stroke: null });
    g.circle(0, 0, 1.4, { color: "gridline", width: 1.5 });
    if (open || time === 0) g.line([put(0.62, 0), put(2.6, 0)], { color: good ? "vel" : "muted", width: good ? 4 : 1.5, dash: good ? [] : [6, 6] });
    // the star to find
    const p5 = Array.from({ length: 10 }, (_, i) => ((r, a) => [star[0] + r * Math.cos(a), star[1] + r * Math.sin(a)])(i % 2 ? 0.045 : 0.11, Math.PI / 2 + (i * Math.PI) / 5));
    g.line(p5, { close: true, fill: "tile2", color: box.hot === "star" ? "accent" : "ink", width: box.hot === "star" ? 4 : 2.5 });
    ctx.globalAlpha = dim("body");
    for (const k of [1, -1]) {
      poly([[-0.05, k * 0.42], [0.05, k * 0.42], [0.05, k * 0.55], [-0.05, k * 0.55]], { fill: "ink" });
      poly([[-0.2, k * 0.55], [0.2, k * 0.55], [0.2, k * 1.12], [-0.2, k * 1.12]], { fill: "accent" });
      for (const y of [0.74, 0.93]) g.line([put(-0.2, k * y), put(0.2, k * y)], { width: 1.5 });
      g.line([put(0, k * 0.55), put(0, k * 1.12)], { width: 1.5 });
    }
    poly([[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]], { fill: "surface", width: 3 });
    poly([[0.42, -0.12], [0.62, -0.16], [0.62, 0.16], [0.42, 0.12]], { fill: "tile2" });
    // the jets
    for (const k of [1, -1]) {
      poly([[-0.42, k * 0.3], [-0.5, k * 0.27], [-0.5, k * 0.39], [-0.42, k * 0.36]], { fill: "ink" });
      if (S.tjet && open && time > 0) {
        // a pair: one pushes up at the back, the other down at the front
        const x = k * 0.36,
          y = k * S.tjet * 0.42;
        poly([[x - 0.05, -y], [x + 0.05, -y], [x + 0.11, -y * 1.75], [x, -y * (2.05 + 0.15 * Math.sin(time * 40 + k))], [x - 0.11, -y * 1.75]], { fill: "tile2", width: 2 });
      }
    }
    ctx.globalAlpha = dim("wheel");
    const w = s.a + s.ang;
    g.circle(0, 0, WHEEL, { fill: "tile2", width: hand ? 5 : 3, color: hand ? "accent" : "ink" });
    g.circle(0, 0, WHEEL * 0.78, { fill: "surface", width: 2 });
    for (let i = 0; i < 3; i++) {
      const a = w + (i * Math.PI) / 3;
      g.line([[-WHEEL * 0.78 * Math.cos(a), -WHEEL * 0.78 * Math.sin(a)], [WHEEL * 0.78 * Math.cos(a), WHEEL * 0.78 * Math.sin(a)]], { width: 4 * z });
    }
    g.dot(WHEEL * 0.89 * Math.cos(w), WHEEL * 0.89 * Math.sin(w), { r: 4.5 * z, fill: "ink", stroke: null });
    ctx.globalAlpha = 1;
    pinMark(g, 0, 0, 6 * z);
    if (open) {
      if (S.tW) {
        if (Math.abs(s.ww) > 0.05) g.turn(0, 0, WHEEL * g.sx * 1.12, 2.2, clamp(s.ww / 7, -4.4, 4.4), { color: "vel", width: 4, head: 14, label: "\\omega", size: 14 });
        if (Math.abs(s.wb) > 0.01) g.turn(0, 0, 1.24 * g.sx, s.a + 1.2, clamp(s.wb * 0.7, -2.6, 2.6), { color: "vel", width: 4, head: 14, label: "\\omega", size: 14 });
      }
      if (S.tT) {
        const T = s.motor;
        if (Math.abs(T) > 0.05) {
          g.turn(0, 0, WHEEL * g.sx * 0.6, 0.4, clamp(T / 2, -2.4, 2.4), { color: "force", width: 4, head: 13 });
          g.turn(0, 0, 0.56 * g.sx, 0.9, clamp(-T / 3, -1.6, 1.6), { color: "f-hand", width: 4, head: 13, label: "\\tau" });
        }
      }
      if (S.tB) drawBars(g, box, [{ label: box.t("ts.body"), value: S.tb * s.wb, color: "accent" }, { label: box.t("ts.wheel"), value: S.tw * s.ww, color: "tile2" }, { label: box.t("ts.all"), value: s.L, color: "mom" }], { title: "L (kg·m²/s)", max: Math.max(4, Math.abs(S.tw * s.ww), Math.abs(S.tb * s.wb), Math.abs(s.L)) });
    }
  },
  graphs: [
    { id: "L", title: "g.L", unit: "L (kg·m²/s)", lines: [{ key: "L", color: "mom", width: 4, label: "g.counted" }, { key: "Lb", color: "accent", dash: [6, 4], label: "ts.body" }, { key: "Lw", color: "ek", dash: [2, 4], label: "ts.wheel" }], least: 2 },
    { id: "a", title: "g.a", unit: "° ", height: 130, lines: [{ key: "a", color: "pos", label: "ts.body" }], least: 20 },
  ],
  questions: [
    { id: "way", set: "", kind: "choice", text: "q.tway", options: ["q.ccw", "q.cw", "q.still"], right: 1, why: "y.tway", until: 2.4, go: (S) => (S.trel = 12) },
    { id: "stop", set: "", kind: "sketch", key: "a", color: "pos", label: "° ", range: () => ({ x1: 6, y0: -120, y1: 60 }), from: () => 0, text: "q.stop", why: "y.stop", until: 6, go: (S) => (S.trel = 9), plan: [[3, (S) => (S.trel = 0)]] },
    { id: "jet", set: "", kind: "choice", text: "q.jet", options: ["q.jet.a", "q.jet.b"], right: 1, why: "y.jet", until: 5, go: (S) => (S.tjet = 1), plan: [[1.5, (S) => (S.tjet = 0)]] },
  ],
  asks: [{ id: "L", kind: "sketch", key: "L", color: "mom", label: "L (kg·m²/s)", range: () => ({ x1: 5, y0: -10, y1: 10 }), text: "ask.L", until: 5 }],
};
