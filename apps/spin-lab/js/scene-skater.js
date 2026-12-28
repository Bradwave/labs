// Spin Lab · scene-skater.js
// A skater with two masses, seen from above: pull the arms in and out, brake, let go.
import { Skater } from "./spin.js";
import { drawBars } from "../../kit/scenes.js";
import { sizeOf, ball, pinMark, clamp } from "../../kit/figures.js";

const SUB = 1 / 1200,
  PER_N = 0.028;
let k = null,
  time = 0,
  trails = [[], []];
const make = (S) => new Skater({ I0: S.sI, m: S.sm, r: S.sr, w: S.sw });
/** L of what is counted. */
const counted = (S) => {
  const p = k.parts();
  return S.ss === "all" ? p.platform + p.masses : p[S.ss];
};
/** The torque on what is counted, from outside it: the hands act on the masses, the masses act back, the brake acts on the platform. */
const outside = (S) => {
  const hands = k.free ? 0 : 2 * k.ft * k.r,
    brake = S.sb && Math.abs(k.w) > 1e-6 ? -S.sb * Math.sign(k.w) : 0;
  return S.ss === "all" ? brake : S.ss === "masses" ? hands : brake - hands;
};

export default {
  id: "skater",
  icon: '<circle cx="12" cy="12" r="4"/><path d="M1.500 12h6.500M16 12h6.500"/><circle class="f" cx="3" cy="12" r="2"/><circle class="f" cx="21" cy="12" r="2"/>',
  auto: true,
  plane: { x0: -1.35, x1: 1.35, y0: -1.2, y1: 1.2 },
  schema: [
    { id: "sr", type: "slider", label: "p.r", unit: "m", min: 0.15, max: 1, step: 0.05, decimals: 2, default: 0.9, live: true },
    { id: "sgo", type: "toggle", label: "p.go", hint: "p.goH", default: false },
    { id: "ss", type: "seg", label: "p.sys", options: ["all", "platform", "masses"].map((v) => ({ v, label: `ss.${v}` })), default: "all", live: true },
    { id: "sb", type: "slider", label: "p.brake", unit: "N·m", min: 0, max: 4, step: 0.1, decimals: 1, default: 0, live: true },
    { id: "sw", type: "slider", label: "p.w0", unit: "rad/s", min: 0.5, max: 5, step: 0.5, decimals: 1, default: 2 },
    { id: "sm", type: "slider", label: "p.m", unit: "kg", min: 0.5, max: 5, step: 0.5, decimals: 1, default: 2, level: "more" },
    { id: "sI", type: "slider", label: "p.I0", unit: "kg·m²", min: 0.1, max: 4, step: 0.1, decimals: 1, default: 1.2, level: "more" },
    { id: "sF", type: "toggle", label: "lg.hands", default: true },
    { id: "sV", type: "toggle", label: "lg.vel", default: true },
    { id: "sT", type: "toggle", label: "lg.path", default: false },
    { id: "sB", type: "toggle", label: "lg.bars", default: true },
  ],
  legend: [
    { key: "sF", color: "force" },
    { key: "sV", color: "vel" },
    { key: "sB", color: "mom" },
    { key: "sT", color: "tile2" },
  ],
  presets: [
    { label: "pre.start", set: "" },
    { label: "pre.star", set: "sI=0.1&sm=4&sr=1&sw=1" },
    { label: "pre.counted", set: "ss=masses" },
    { label: "pre.braked", set: "sb=1.5&sw=4" },
  ],
  note: "n.skater",
  reset(S) {
    k = make(S);
    time = 0;
    trails = [[], []];
    if (S.sgo) k.letGo();
  },
  change(id, S, box) {
    if (id === "sgo") {
      if (S.sgo) k.letGo();
      else this.reset(S);
      if (!box.running && !box.calm()) box.play(true);
    } else if (id === "sr" && !box.running) {
      // nothing is moving yet: the arms are simply placed there
      if (time === 0) this.reset(S);
      else box.play(true);
    }
  },
  time: () => time,
  step(dt, S) {
    const n = Math.max(1, Math.round(dt / SUB));
    for (let i = 0; i < n; i++) k.step(dt / n, S.sr, S.sb);
    time += dt;
    k.masses().forEach((p, i) => {
      trails[i].push(p);
      if (trails[i].length > 300) trails[i].shift();
    });
  },
  log(S) {
    const p = k.parts();
    return { L: counted(S), Lp: p.platform, Lm: p.masses, w: k.w, I: k.I, K: k.K, W: k.K0 + k.work, r: k.r };
  },
  readout(S, { fmtNum, t }) {
    return [
      ["\\omega", fmtNum(k.w, 2, "rad/s")],
      ["I", fmtNum(k.I, 2, "kg·m²")],
      ["L", fmtNum(counted(S), 2, "kg·m²/s")],
      [t("r.out"), fmtNum(Math.abs(outside(S)) < 0.005 ? 0 : outside(S), 2, "N·m")],
    ];
  },
  handles(S) {
    if (k.free) return [];
    return k.masses().map(([x, y], i) => ({ id: `m${i}`, x, y, r: 24 }));
  },
  move(id, x, y, S, box) {
    S.sr = clamp(Math.round(Math.hypot(x, y) / 0.05) * 0.05, 0.15, 1);
    if (time === 0) this.reset(S);
    box.sync();
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      { ctx } = g,
      P = k.masses(),
      dim = (who) => (S.ss === "all" || S.ss === who || !open ? 1 : 0.28),
      c = Math.cos(k.th),
      s = Math.sin(k.th),
      put = (x, y) => [x * c - y * s, x * s + y * c];
    // the ice, with the circles the masses can go on
    for (const r of [0.25, 0.5, 0.75, 1]) g.circle(0, 0, r, { color: "gridline", width: 1.5 });
    if (S.sT) trails.forEach((t) => g.line(t, { color: "tile2", width: 3, alpha: 0.75 }));
    ctx.globalAlpha = dim("platform");
    const R = 0.2 + 0.05 * Math.sqrt(S.sI);
    g.circle(0, 0, R, { fill: "surface", width: 2.5 });
    for (let i = 0; i < 8; i++) {
      const a = k.th + (i * Math.PI) / 4;
      g.line([[R * 0.86 * Math.cos(a), R * 0.86 * Math.sin(a)], [R * Math.cos(a), R * Math.sin(a)]], { width: 2 });
    }
    // arms, shoulders, head
    const reach = k.free ? 0.45 : k.r;
    for (const q of [1, -1]) g.line([put(q * 0.1, 0), put(q * reach, 0)], { width: 11 * z }), g.line([put(q * 0.1, 0), put(q * (reach - 0.01), 0)], { width: 6.5 * z, color: "accent" });
    g.line(Array.from({ length: 24 }, (_, i) => put(0.14 * Math.cos((i * Math.PI) / 12), 0.09 * Math.sin((i * Math.PI) / 12))), { close: true, fill: "accent", width: 2.5 });
    g.circle(0, 0, 0.065, { fill: "tile2", width: 2.5 });
    g.dot(...put(0, 0.075), { r: 3 * z, fill: "ink", stroke: null });
    ctx.globalAlpha = dim("masses");
    P.forEach((p, i) => ball(g, ...p, (9 + 4.5 * Math.cbrt(S.sm)) * z, { hot: box.hot === `m${i}` }));
    ctx.globalAlpha = 1;
    if (open && !k.free) {
      P.forEach((p, i) => {
        const q = i ? -1 : 1;
        if (S.sF) g.vec(...p, q * (k.fr * c - k.ft * s), q * (k.fr * s + k.ft * c), { k: PER_N * g.sx, color: "force", width: 4, head: 14, label: i ? "" : "F" });
        if (S.sV) g.vec(...p, q * (k.rv * c - k.r * k.w * s), q * (k.rv * s + k.r * k.w * c), { k: 0.13 * g.sx, color: "vel", width: 3.5, head: 13, label: i ? "" : "v" });
      });
    } else if (open && S.sV) k.free?.forEach((q) => g.vec(q.x, q.y, q.vx, q.vy, { k: 0.13 * g.sx, color: "vel", width: 3.5, head: 13 }));
    if (open) g.turn(0, 0, (R + 0.06) * g.sx + 6, k.th + 1, clamp(k.w / 4, -4.6, 4.6), { color: "vel", width: 4, head: 14, label: "\\omega", size: 15 });
    if (S.sb && open && Math.abs(k.w) > 0.01) g.turn(0, 0, (R + 0.06) * g.sx + 26, -1.4, -clamp(S.sb / 2, 0.3, 2.4) * Math.sign(k.w), { color: "force", width: 4, head: 14, label: "\\tau", size: 15 });
    if (S.sB && open) {
      const p = k.parts();
      drawBars(g, box, [
        { label: "L", value: counted(S), parts: S.ss === "all" ? [{ value: p.platform, color: "accent" }, { value: p.masses, color: "tile2" }] : null, color: "mom", max: 1.25 * Math.max(1, S.sI * S.sw + 2 * S.sm * 0.81 * S.sw) },
        { label: "K", value: k.K, color: "ek" },
        { label: "W", value: k.work, color: "force" },
      ], { title: box.t("br.skater"), max: Math.max(1.5 * k.K0, k.K) });
    }
  },
  graphs: [
    { id: "L", title: "g.L", unit: "L (kg·m²/s)", lines: [{ key: "L", color: "mom", width: 4, label: "g.counted" }, { key: "Lp", color: "accent", dash: [6, 4], label: "ss.platform" }, { key: "Lm", color: "ek", dash: [2, 4], label: "ss.masses" }] },
    { id: "w", title: "g.w", unit: "\\omega (rad/s)", height: 130, lines: [{ key: "w", color: "vel", label: "\\omega" }] },
    { id: "I", title: "g.I", unit: "I (kg·m²)", height: 110, lines: [{ key: "I", color: "ink", label: "I" }] },
    { id: "K", title: "g.K", unit: "J", height: 130, lines: [{ key: "K", color: "ek", label: "K" }, { key: "W", color: "force", dash: [6, 4], label: "K_0 + W" }] },
  ],
  questions: [
    { id: "L", set: "", kind: "choice", text: "q.sL", options: ["q.grows", "q.same", "q.drops"], right: 1, why: "y.sL", until: 1.8, go: (S) => (S.sr = 0.3) },
    { id: "K", set: "", kind: "choice", text: "q.sK", options: ["q.grows", "q.same", "q.drops"], right: 0, why: "y.sK", until: 1.8, go: (S) => (S.sr = 0.3) },
    { id: "w", set: "", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 3, y0: 0, y1: 8 }), from: () => 2, text: "q.sw", why: "y.sw", until: 3, go: (S) => (S.sr = 0.3) },
    { id: "go", set: "sr=0.7&sw=2.5", kind: "choice", text: "q.go", options: ["q.wgrows", "q.wsame", "q.wdrops"], right: 1, why: "y.go", until: 1.4, go: (S) => ((S.sgo = true), k.letGo()) },
  ],
  asks: [
    { id: "w", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 4, y0: 0, y1: 8 }), text: "ask.w", until: 4 },
    { id: "L", kind: "sketch", key: "L", color: "mom", label: "L (kg·m²/s)", range: () => ({ x1: 4, y0: 0, y1: 16 }), text: "ask.L", until: 4 },
  ],
};
