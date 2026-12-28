// Spin Lab · scene-discs.js
// Two discs on one axle: the upper one falls on the lower one, they rub, and they end up turning together.
import { Discs } from "./spin.js";
import { drawBars } from "../../kit/scenes.js";
import { sizeOf, clamp } from "../../kit/figures.js";
import { sound } from "../../kit/kit.js";

const FLAT = 0.34, // the discs are seen from a little above
  R = 1,
  UP = 0.85; // how high the upper disc starts
let d = null,
  time = 0,
  y = UP,
  vy = 0,
  held = false,
  wait = 1;
const thick = (I) => 0.07 + 0.085 * I;
const counted = (S) => (S.ds === "all" ? d.I1 * d.w1 + d.I2 * d.w2 : S.ds === "low" ? d.I1 * d.w1 : d.I2 * d.w2);
const outside = (S) => (S.ds === "all" ? 0 : S.ds === "low" ? d.t1 : -d.t1);

export default {
  id: "discs",
  icon: '<ellipse class="f" cx="12" cy="17" rx="9" ry="3.500"/><ellipse cx="12" cy="7" rx="9" ry="3.500"/><path d="M12 7v10"/>',
  auto: false,
  plane: { x0: -1.35, x1: 1.35, y0: -0.85, y1: 1.6 },
  schema: [
    { id: "d1", type: "slider", label: "p.I1", unit: "kg·m²", min: 0.5, max: 4, step: 0.5, decimals: 1, default: 2 },
    { id: "dw1", type: "slider", label: "p.w1", unit: "rad/s", min: -8, max: 8, step: 0.5, decimals: 1, default: 6 },
    { id: "d2", type: "slider", label: "p.I2", unit: "kg·m²", min: 0.5, max: 4, step: 0.5, decimals: 1, default: 1 },
    { id: "dw2", type: "slider", label: "p.w2", unit: "rad/s", min: -8, max: 8, step: 0.5, decimals: 1, default: 0 },
    { id: "dt", type: "slider", label: "p.rub", unit: "N·m", min: 0.5, max: 12, step: 0.5, decimals: 1, default: 3, live: true },
    { id: "ds", type: "seg", label: "p.sys", options: ["all", "low", "high"].map((v) => ({ v, label: `ds.${v}` })), default: "all", live: true },
    { id: "dW", type: "toggle", label: "lg.w", default: true },
    { id: "dT", type: "toggle", label: "lg.torques", default: true },
    { id: "dB", type: "toggle", label: "lg.bars", default: true },
  ],
  legend: [
    { key: "dW", color: "vel" },
    { key: "dT", color: "force" },
    { key: "dB", color: "mom" },
  ],
  presets: [
    { label: "pre.still", set: "" },
    { label: "pre.slip", set: "dt=0.5" },
    { label: "pre.against", set: "dw1=4&d2=2&dw2=-4" },
    { label: "pre.heavy", set: "d1=1&d2=4&dw1=8" },
  ],
  note: "n.discs",
  reset(S) {
    d = new Discs({ I1: S.d1, w1: S.dw1, I2: S.d2, w2: S.dw2, tau: S.dt });
    time = 0;
    y = UP;
    vy = 0;
    held = false;
    wait = 1;
  },
  change(id, S) {
    if (id === "dt") d.tau = S.dt;
  },
  time: () => time,
  step(dt, S) {
    const n = 10,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      time += h;
      if (!held && time > wait && y > 0) {
        vy += 6 * h;
        y -= vy * h;
        if (y <= 0) {
          y = 0;
          sound("stop");
        }
      }
      d.step(h, y <= 0);
    }
    if (y <= 0) vy = 0;
  },
  log: (S) => ({ w1: d.w1, w2: d.w2, L: counted(S), L1: d.I1 * d.w1, L2: d.I2 * d.w2, K: d.K, Q: d.K + d.heat }),
  readout(S, { fmtNum, t }) {
    return [
      ["\\omega_1", fmtNum(d.w1, 2, "rad/s")],
      ["\\omega_2", fmtNum(d.w2, 2, "rad/s")],
      ["L", fmtNum(counted(S), 2, "kg·m²/s")],
      [t("r.out"), fmtNum(outside(S), 2, "N·m")],
    ];
  },
  handles: (S) => [{ id: "high", x: 0.55, y: thick(S.d1) + y + thick(S.d2) / 2, r: 46 }],
  move(id, x, yy, S, box) {
    held = true;
    vy = 0;
    y = clamp(yy - thick(S.d1) - thick(S.d2) / 2, 0, 1.05);
  },
  drop(id, S, box) {
    held = false;
    wait = 0;
    vy = 0;
    if (!box.running) box.play(true);
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      { ctx } = g,
      a = thick(S.d1),
      b = thick(S.d2);
    g.line([[0, -0.62], [0, 1.5]], { width: 9 * z });
    g.line([[0, -0.6], [0, 1.48]], { width: 4 * z, color: "surface" });
    const dim = (who) => (S.ds === "all" || S.ds === who || !open ? 1 : 0.3);
    ctx.globalAlpha = dim("low");
    disc(g, 0, a, d.a1, "tile2", box.hot === "low");
    ctx.globalAlpha = dim("high");
    // the shadow of the upper one
    if (y > 0.02) ellipse(g, a + 0.002, R * 0.98, { fill: "ink", alpha: 0.13 });
    disc(g, a + y, b, d.a2, "accent", box.hot === "high");
    ctx.globalAlpha = 1;
    g.line([[0, a + y + b], [0, 1.5]], { width: 9 * z });
    g.line([[0, a + y + b], [0, 1.48]], { width: 4 * z, color: "surface" });
    if (open) {
      if (S.dW) {
        round(g, -0.18, 1.18, d.w1 / 9, "vel", box, "\\omega_1");
        round(g, a + y + b + 0.1, 0.7, d.w2 / 9, "vel", box, "\\omega_2");
      }
      if (S.dT && Math.abs(d.t1) > 0.01) {
        const s = Math.sign(d.t1) * clamp(S.dt / 8, 0.22, 0.75);
        if (S.ds !== "high") round(g, a * 0.35, 1.1, s, "force", box, "\\tau");
        if (S.ds !== "low") round(g, a + y + b * 0.9, 1.1, -s, "f-hand", box, "\\tau");
      }
      if (S.dB)
        drawBars(g, box, [
          { label: "L", value: counted(S), parts: S.ds === "all" ? [{ value: d.I1 * d.w1, color: "tile2" }, { value: d.I2 * d.w2, color: "accent" }] : null, color: "mom", max: 1.25 * Math.max(1, Math.abs(S.d1 * S.dw1) + Math.abs(S.d2 * S.dw2)) },
          { label: "K", value: d.K, parts: [{ value: 0.5 * d.I1 * d.w1 ** 2, color: "ek" }, { value: 0.5 * d.I2 * d.w2 ** 2, color: "ek" }] },
          { label: "Q", value: d.heat, color: "force" },
        ], { title: box.t("br.discs"), max: Math.max(d.K0, 1) });
    }
  },
  graphs: [
    { id: "w", title: "g.w12", unit: "\\omega (rad/s)", lines: [{ key: "w1", color: "vel", label: "ds.low" }, { key: "w2", color: "accent", dash: [6, 4], label: "ds.high" }] },
    { id: "L", title: "g.L", unit: "L (kg·m²/s)", lines: [{ key: "L", color: "mom", width: 4, label: "g.counted" }, { key: "L1", color: "ek", dash: [2, 4], label: "ds.low" }, { key: "L2", color: "accent", dash: [6, 4], label: "ds.high" }] },
    { id: "K", title: "g.KQ", unit: "J", height: 130, lines: [{ key: "K", color: "ek", label: "K" }, { key: "Q", color: "ink", dash: [6, 4], label: "g.KplusQ" }] },
  ],
  questions: [
    { id: "same", set: "d1=1&d2=1&dw1=6", kind: "choice", text: "q.dsame", options: ["6 rad/s", "3 rad/s", "0 rad/s"], right: 1, why: "y.dsame", until: 3 },
    { id: "slip", set: "dt=0.5", kind: "choice", text: "q.slip", options: ["q.wmore", "q.wless", "q.wequal"], right: 2, why: "y.slip", until: 9.6 },
    { id: "zero", set: "dw1=4&d2=2&dw2=-4", kind: "choice", text: "q.zero", options: ["q.zero.a", "q.zero.b", "q.zero.c"], right: 2, why: "y.zero", until: 4.5 },
    { id: "K", set: "", kind: "choice", text: "q.dK", options: ["q.dK.a", "q.dK.b", "q.dK.c"], right: 1, why: "y.dK", until: 3.5 },
  ],
  asks: [
    { id: "w1", kind: "sketch", key: "w1", color: "vel", label: "\\omega_1 (rad/s)", range: () => ({ x1: 5, y0: -8, y1: 8 }), from: (S) => S.dw1, text: "ask.w1", until: 5 },
    { id: "w2", kind: "sketch", key: "w2", color: "accent", label: "\\omega_2 (rad/s)", range: () => ({ x1: 5, y0: -8, y1: 8 }), from: (S) => S.dw2, text: "ask.w2", until: 5 },
  ],
};

const ring = (y0, r, from = 0, to = 2 * Math.PI, n = 48) => Array.from({ length: n + 1 }, (_, i) => ((a) => [r * Math.cos(a), y0 + r * FLAT * Math.sin(a)])(from + ((to - from) * i) / n));
const ellipse = (g, y0, r, o) => g.line(ring(y0, r), { close: true, width: 0, ...o });
function disc(g, y0, h, a, fill, hot) {
  const edge = [...ring(y0, R, Math.PI, 2 * Math.PI), ...ring(y0 + h, R, 2 * Math.PI, Math.PI)];
  g.line(edge, { close: true, fill, width: 2.5 });
  g.line(ring(y0 + h, R), { close: true, fill, width: 2.5 });
  // sectors, to see it turn
  for (let i = 0; i < 4; i++) {
    const s = a + (i * Math.PI) / 2;
    g.line([[0, y0 + h], ...ring(y0 + h, R * 0.92, s, s + Math.PI / 4, 8)], { close: true, fill: "surface", width: 0, alpha: 0.55 * g.ctx.globalAlpha });
  }
  // and marks on the edge
  for (let i = 0; i < 16; i++) {
    const s = (((a + (i * Math.PI) / 8) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (s > Math.PI + 0.05 && s < 2 * Math.PI - 0.05) {
      const x = R * Math.cos(s),
        yy = y0 + R * FLAT * Math.sin(s);
      g.line([[x, yy + h * 0.15], [x, yy + h * 0.85]], { width: 2 });
    }
  }
  g.line(ring(y0 + h, R), { close: true, width: hot ? 4.5 : 2.5, color: hot ? "tile2" : "ink" });
}
/** An arrow round the axle, in the plane of the discs. part: how much of a turn, with its sign. */
function round(g, y0, r, part, color, box, label) {
  if (Math.abs(part) < 0.01) return;
  const sweep = clamp(part, -0.8, 0.8) * 2 * Math.PI,
    pts = ring(y0, r, -Math.PI / 2 - sweep / 2, -Math.PI / 2 + sweep / 2, 40),
    [x, yy] = pts[40],
    end = -Math.PI / 2 + sweep / 2,
    s = Math.sign(sweep),
    u = [-Math.sin(end) * s, FLAT * Math.cos(end) * s],
    l = Math.hypot(...u) || 1,
    q = 0.085;
  g.line(pts, { color, width: 4 });
  g.line([[x + (u[0] / l) * q * 1.4, yy + (u[1] / l) * q * 1.4], [x - (u[1] / l) * q * 0.7, yy + (u[0] / l) * q * 0.7], [x + (u[1] / l) * q * 0.7, yy - (u[0] / l) * q * 0.7]], { close: true, fill: color, color, width: 1 });
  if (!box.mini) g.text(label, x + (u[0] / l) * 0.2, yy + (u[1] / l) * 0.2, { dy: 4, align: "center", color, size: 15 });
}
