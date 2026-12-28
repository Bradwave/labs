// Wheel Lab · scene-real.js
// The ideal wheel and the real one: where the wheel or the ground gives, the push of the ground moves in front of the axle.
import { g as G, contact, pressure, coast } from "./wheel.js";
import { drawBars } from "../../kit/scenes.js";
import { sizeOf, clamp } from "../../kit/figures.js";
import { wheel } from "./draw.js";

const R = 0.5,
  M = 8,
  K = 0.5;
let time = 0,
  real = null, // { x, v, a }
  ideal = null;
const touch = (S) => contact({ R, dent: S.xd / 100, loss: S.xl / 100 });
const law = (S) => coast({ m: M, R, k: K, crr: touch(S).crr, v: real.v });
const span = (S) => clamp(coast({ m: M, R, k: K, crr: touch(S).crr, v: S.xv }).far * 1.35, 6, 4000);

export default {
  id: "real",
  icon: '<path d="M4 17a9 9 0 1 1 16 0z"/><path d="M1 17h22M8 21v-3M12 22v-4M16 21v-3"/>',
  auto: true,
  plane: { x0: -0.95, x1: 0.95, y0: -0.36, y1: 1.32 },
  schema: [
    { id: "xd", type: "slider", label: "p.xd", hint: "p.xdH", unit: "%", min: 0, max: 12, step: 0.1, decimals: 1, default: 6, live: true },
    { id: "xl", type: "slider", label: "p.xl", hint: "p.xlH", unit: "%", min: 0, max: 100, step: 5, decimals: 0, default: 40, live: true },
    { id: "xw", type: "seg", label: "p.xw", options: ["wheel", "ground"].map((v) => ({ v, label: `xw.${v}` })), default: "wheel", live: true },
    { id: "xv", type: "slider", label: "p.v0", unit: "m/s", min: 0.5, max: 4, step: 0.5, decimals: 1, default: 2 },
    { id: "xP", type: "toggle", label: "lg.press", default: true },
    { id: "xN", type: "toggle", label: "lg.normal", default: true },
    { id: "xf", type: "toggle", label: "lg.fric", default: true },
    { id: "xT", type: "toggle", label: "lg.balance", default: true },
  ],
  legend: [
    { key: "xP", color: "tile2" },
    { key: "xN", color: "f-normal" },
    { key: "xf", color: "force" },
    { key: "xT", color: "accent" },
  ],
  presets: [
    { label: "pre.ideal", set: "xd=0&xl=0" },
    { label: "pre.trainw", set: "xd=0.1&xl=20" },
    { label: "pre.bike", set: "xd=0.5&xl=20" },
    { label: "pre.car", set: "xd=6&xl=15" },
    { label: "pre.flat", set: "xd=12&xl=45" },
    { label: "pre.sand", set: "xd=10&xl=95&xw=ground" },
    { label: "pre.spring", set: "xd=10&xl=0" },
  ],
  note: "n.real",
  reset(S) {
    time = 0;
    real = { x: 0, v: S.xv, a: 0 };
    ideal = { x: 0, v: S.xv };
  },
  time: () => time,
  step(dt, S) {
    const q = law(S),
      t = q.a ? Math.min(dt, -real.v / q.a) : dt,
      d = real.v * t + 0.5 * q.a * t * t;
    real.x += d;
    real.a += d / R;
    real.v = Math.max(0, real.v + q.a * t);
    ideal.x += ideal.v * dt;
    time += dt;
  },
  over: (S) => time > 1 && (real.v <= 0 ? ideal.x > real.x * 1.3 + 1 : ideal.x > 4000),
  log: () => ({ real: real.v, ideal: ideal.v }),
  readout(S, { fmtNum }) {
    const { crr, e } = touch(S);
    return [
      ["v", fmtNum(real.v, 2, "m/s")],
      ["x", fmtNum(real.x, 1, "m")],
      ["e", fmtNum(e * 1000, 1, "mm")],
      ["C_{rr}", fmtNum(crr, 4)],
    ];
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      { delta, a, e } = touch(S),
      loss = S.xl / 100,
      soft = S.xw === "ground",
      q = law(S),
      moving = real.v > 0,
      cy = R - delta,
      N = 0.21; // metres of arrow for the push of the ground
    // the ground, with what a wheel leaves in it
    const stripes = 0.16,
      from = Math.floor((real.x - 2) / stripes),
      surface = (x) => {
        if (!soft) return 0;
        if (x > a) return delta;
        if (x > -a) return Math.min(delta, cy + 0 - Math.sqrt(Math.max(0, R * R - x * x)));
        // behind: the ground comes back only by the part it did not lose
        return delta * (1 - loss) * Math.min(1, (-x - a) / 0.05 + (1 - loss));
      };
    const line = [];
    for (let i = -90; i <= 90; i++) line.push([i * 0.03, surface(i * 0.03)]);
    g.line([...line, [2.7, g.y0 - 2], [-2.7, g.y0 - 2]], { close: true, fill: "gridline", width: 0 });
    for (let i = 0; i < 30; i++) {
      const x = (from + i) * stripes - real.x;
      g.line([[x, surface(x) - 0.03], [x - 0.05, surface(x) - 0.08]], { color: "muted", width: 1.5 });
    }
    // the wheel, flat where it touches a hard ground
    const rim = (r) => Array.from({ length: 145 }, (_, i) => ((t) => [r * Math.cos(t), Math.max(cy + r * Math.sin(t), soft ? -9 : (R - r) * 0.9)])((i * Math.PI) / 72));
    g.line(rim(R), { close: true, fill: "tile2", width: 3 });
    g.line(Array.from({ length: 73 }, (_, i) => ((t) => [R * 0.72 * Math.cos(t), cy + R * 0.72 * Math.sin(t)])((i * Math.PI) / 36)), { close: true, fill: "surface", width: 2.5 });
    for (let i = 0; i < 4; i++) {
      const t = -real.a + (i * Math.PI) / 4;
      g.line([[-0.36 * Math.cos(t), cy - 0.36 * Math.sin(t)], [0.36 * Math.cos(t), cy + 0.36 * Math.sin(t)]], { width: 2.5 });
    }
    for (let i = 0; i < 12; i++) {
      const t = -real.a + (i * Math.PI) / 6,
        y = cy + 0.43 * Math.sin(t);
      if (y > 0.06) g.dot(0.43 * Math.cos(t), y, { r: 3 * z, fill: "ink", stroke: null });
    }
    g.line(line, { width: 3 });
    g.dot(0, cy, { r: 5 * z, fill: "ink" });
    g.line([[0, cy], [0, -0.34]], { color: "muted", width: 1.5, dash: [4, 4] });
    if (open) {
      // the squeezed patch pushes back: harder in front, where it is being squeezed
      if (S.xP && a > 0.02) {
        const n = 11;
        for (let i = 0; i < n; i++) {
          const s = -0.92 + (1.84 * i) / (n - 1),
            p = 0.17 * pressure(s, moving ? loss : 0),
            y = soft ? surface(s * a) : 0;
          g.vec(s * a, y - 0.2, 0, p, { k: g.sy, color: "ek", width: 3, head: 9 });
        }
      }
      if (S.xN) {
        // e is drawn larger when it is too small to see
        const off = moving ? e : 0,
          big = off > 0.004 ? clamp(Math.floor((0.45 * a) / off), 1, 5) : 1,
          x = off * big;
        g.vec(x, 0.0, 0, N, { k: g.sy, color: "f-normal", width: 5, head: 16, label: "N", size: 15 });
        if (x > 0.012) {
          g.line([[0, -0.27], [x, -0.27]], { color: "accent", width: 4 });
          g.line([[x, 0], [x, -0.3]], { color: "accent", width: 1.5, dash: [3, 3] });
          g.text(big > 1 ? `e (×${big})` : "e", x, -0.27, { dx: 9, dy: 5, color: "accent", size: 14 });
        }
        g.vec(0, cy, 0, -N, { k: g.sy, color: "pos", width: 5, head: 16, });
        g.text("mg", 0, cy - N, { dx: -28, dy: 2, color: "pos", size: 15 });
      }
      if (S.xf && moving && q.f > 0.02) g.vec(-a * 0.2, -0.05, -clamp(q.f / 12, 0.12, 0.5), 0, { k: g.sx, color: "force", width: 5, head: 16, label: "f", size: 15 });
      if (moving) g.vec(0, cy, real.v, 0, { k: 0.16 * g.sx, color: "vel", width: 4.5, head: 15, label: "v", size: 15 });
      if (S.xT && moving && e > 1e-5) drawBars(g, box, [{ label: "N·e ↺", value: q.down, color: "f-normal" }, { label: "f·R ↻", value: q.up, color: "force" }], { title: box.t("br.torques"), digits: 2 });
    }
    strip(g, S, box, z, open);
  },
  graphs: [
    { id: "v", title: "g.coast", unit: "v (m/s)", lines: [{ key: "ideal", color: "muted", dash: [6, 4], label: "g.ideal" }, { key: "real", color: "vel", label: "g.real" }], x1: 8 },
  ],
  questions: [
    { id: "ideal", set: "xd=0&xl=0&xv=2", kind: "choice", text: "q.ideal", options: ["q.ideal.a", "q.ideal.b"], right: 1, why: "y.ideal", until: 5 },
    { id: "spring", set: "xd=10&xl=0&xv=2", kind: "choice", text: "q.spring", options: ["q.ideal.a", "q.ideal.b"], right: 1, why: "y.spring", until: 5 },
    { id: "where", set: "xd=10&xl=60&xv=3", kind: "choice", text: "q.where", options: ["q.where.a", "q.where.b", "q.where.c"], right: 2, why: "y.where", until: 1 },
    { id: "way", set: "xd=10&xl=60&xv=3", kind: "way", at: () => [0, -0.05], text: "q.xway", truth: (S) => -law(S).f, zero: 0.02, why: "y.xway", until: 1 },
  ],
  asks: [{ id: "v", kind: "sketch", key: "real", color: "vel", label: "v (m/s)", range: () => ({ x1: 10, y0: 0, y1: 4 }), from: (S) => S.xv, text: "ask.v", until: 10 }],
};

/** The two wheels on the same long road, seen from far away. */
function strip(g, S, box, z, open) {
  if (box.mini || box.h - box.up < 330) return;
  const long = span(S),
    // between the pictures of the other scenes and the legend, where they stand beside each other
    wide = box.w >= 700,
    x0 = wide && box.pics?.x ? g.x0 + (box.pics.x + 40) / g.sx : -0.86,
    x1 = wide ? Math.min(0.9, g.x0 + (box.w - 250) / g.sx) : 0.86,
    y = 1.12,
    X = (d) => x0 + ((x1 - x0) * Math.min(d, long)) / long,
    r = 0.045;
  for (const [i, q, fill, word] of [[0, ideal, "surface", "g.ideal"], [1, real, "tile2", "g.real"]]) {
    const yy = y + (1 - i) * 0.15 - 0.03;
    g.line([[x0, yy], [x1, yy]], { width: 2 });
    g.text(box.t(word), x0, yy, { dy: 15, size: 12, color: "muted" });
    if (!open && time > 0) continue;
    wheel(g, X(q.x), yy + r, r, (X(q.x) - x0) / r, { fill, width: 2, kind: "disc" });
    g.text(`${box.fmtNum(q.x, q.x < 100 ? 1 : 0)} m`, x1, yy, { dy: 15, align: "right", size: 12, color: i ? "accent" : "ink" });
  }
}
