// Wheel Lab · scene-slope.js
// A race down a slope, along a table and over its edge: hoop, hollow ball, disc, ball, heavy ball, a block with no friction.
import { g as G, BODIES, buildRun, kFrom } from "./wheel.js";
import { wheel } from "./draw.js";
import { drawBars } from "../../kit/scenes.js";
import { sizeOf, clamp, DEG } from "../../kit/figures.js";
import { sound } from "../../kit/kit.js";

const NAMES = ["hoop", "hollow", "disc", "sphere", "heavy", "block"],
  KEY = { hoop: "sO", hollow: "sH", disc: "sD", sphere: "sS", heavy: "sW", block: "sB" },
  INK = { hoop: "force", hollow: "mom", disc: "tile2", sphere: "accent", heavy: "ek", block: "muted" };
let time = 0,
  runs = {},
  best = "sphere", // the one the numbers are about
  holding = false,
  down = new Set(),
  table = null,
  html = "";
const kOf = (n) => (n === "heavy" ? BODIES.sphere : BODIES[n]);
const radius = (S, n) => S.sR * (n === "heavy" ? 1.5 : 1);
const build = (S, n) => buildRun({ h: S.sh, angle: S.sa * DEG, k: kOf(n), mu: S.smu, D: S.sd, H: S.st, R: radius(S, n) });
const on = (S) => NAMES.filter((n) => S[KEY[n]]);
const make = (S) => (runs = Object.fromEntries(on(S).map((n) => [n, build(S, n)])));
const main = () => (runs[best] ? best : Object.keys(runs)[0]);
const last = () => Math.max(0, ...Object.values(runs).map((r) => (Number.isFinite(r.tLand) ? r.tLand : 0)));
const step5 = (v) => Math.round(v / 0.05) * 0.05;

export default {
  id: "slope",
  icon: '<path d="M2 6l8 6h5v9M2 6v15"/><circle class="f" cx="6.500" cy="5" r="2.500"/><path d="M16 12c4 1 5 5 5.500 9" stroke-dasharray="2 2"/>',
  auto: false,
  plane(S, box) {
    const back = S.sh / Math.tan(S.sa * DEG),
      far = S.sd + 2 * Math.sqrt(S.sh * S.st);
    return { x0: -back - (box?.w < 560 ? 0.6 : 0.42), x1: Math.max(far, S.sd + 0.5) + 0.22, y0: -0.12, y1: S.st + S.sh + 0.2 };
  },
  schema: [
    { id: "sh", type: "slider", label: "p.sh", unit: "m", min: 0.05, max: 1, step: 0.05, decimals: 2, default: 0.5 },
    { id: "sa", type: "slider", label: "p.sa", unit: "°", min: 5, max: 65, step: 1, decimals: 0, default: 28 },
    { id: "st", type: "slider", label: "p.st", unit: "m", min: 0.3, max: 1.2, step: 0.05, decimals: 2, default: 0.75 },
    { id: "smu", type: "slider", label: "p.mu", min: 0.05, max: 1, step: 0.05, decimals: 2, default: 0.8, color: "force" },
    { id: "sd", type: "slider", label: "p.sd", unit: "m", min: 0.1, max: 1, step: 0.05, decimals: 2, default: 0.4, level: "more" },
    { id: "sR", type: "slider", label: "p.sR", unit: "m", min: 0.03, max: 0.08, step: 0.01, decimals: 2, default: 0.05, level: "more" },
    { id: "sx", type: "number", label: "p.sx", hint: "p.sxH", unit: "m", min: 0, max: 3, step: 0.01, decimals: 2, default: 0, live: true, level: "more" },
    { id: "sO", type: "toggle", label: "bd.hoop", default: true, fresh: true },
    { id: "sH", type: "toggle", label: "bd.hollow", default: false, fresh: true },
    { id: "sD", type: "toggle", label: "bd.disc", default: true, fresh: true },
    { id: "sS", type: "toggle", label: "bd.sphere", default: true, fresh: true },
    { id: "sW", type: "toggle", label: "bd.heavy", default: false, fresh: true },
    { id: "sB", type: "toggle", label: "bd.block", default: false, fresh: true },
    { id: "sF", type: "toggle", label: "lg.forces", default: false },
    { id: "sE", type: "toggle", label: "lg.energy", default: false },
  ],
  legend: [
    { key: "sO", color: "force" },
    { key: "sD", color: "tile2" },
    { key: "sS", color: "accent" },
    { key: "sH", color: "mom" },
    { key: "sW", color: "ek" },
    { key: "sB", color: "muted" },
    { key: "sF", color: "pos" },
    { key: "sE", color: "ep" },
  ],
  presets: [
    { label: "pre.race", set: "" },
    { label: "pre.all", set: "sH=1&sW=1&sB=1" },
    { label: "pre.steep", set: "sa=62&smu=0.2&sF=1&sD=0&sO=0" },
    { label: "pre.table", set: "sh=0.05&sa=8&sd=0.15&st=1&sO=0&sD=0&sR=0.08" },
    { label: "pre.lab", set: "sh=0.3&sa=20&st=0.9&sB=1&sE=1" },
  ],
  note: "n.slope",
  reset(S, box) {
    time = 0;
    down = new Set();
    html = "";
    if (!on(S).length) S.sS = true;
    make(S);
    if (!holding && box?.fit && !box.mini) requestAnimationFrame(() => box.fit());
  },
  change(id) {
    if (id === "sx") html = "";
  },
  time: () => time,
  over: () => time > last() + 0.5,
  step(dt) {
    time += dt;
    for (const [n, r] of Object.entries(runs))
      if (time >= r.tLand && !down.has(n)) {
        down.add(n);
        html = "";
        sound("stop");
        page.sync?.();
      }
  },
  log: () => Object.fromEntries(Object.entries(runs).map(([n, r]) => [n, time <= r.tFly ? r.at(time).v : NaN])),
  readout(S, { fmtNum, t }) {
    const n = main(),
      r = runs[n],
      q = r.at(time);
    return [
      ["t", fmtNum(time, 2, "s"), true],
      [t(`bd.${n}`), t(`on.${q.on}`), true],
      ["v", fmtNum(q.v, 2, "m/s")],
      ["\\omega R", fmtNum(q.w * r.R, 2, "m/s")],
    ];
  },
  handles(S) {
    if (time > 0) return [];
    const a = S.sa * DEG;
    return [
      { id: "top", x: -S.sh / Math.tan(a), y: S.st + S.sh, r: 20 },
      { id: "edge", x: S.sd, y: S.st, r: 20 },
    ];
  },
  move(id, x, y, S, box) {
    holding = true;
    if (id === "top") {
      S.sh = clamp(step5(y - S.st), 0.05, 1);
      S.sa = clamp(Math.round(Math.atan2(S.sh, Math.max(0.03, -x)) / DEG), 5, 65);
    } else {
      S.sd = clamp(step5(x), 0.1, 1);
      S.st = clamp(step5(y), 0.3, 1.2);
    }
    this.reset(S, box);
    box.sync();
  },
  drop(id, S, box) {
    holding = false;
    box.fit();
  },
  // a touch on a body: the numbers are about it
  tap(x, y, S, box) {
    let near = 0.12;
    for (const [n, r] of Object.entries(runs)) {
      const q = r.at(time),
        d = Math.hypot(q.x - x, q.y - y);
      if (d < near) (near = d), (best = n);
    }
    box.redraw(true);
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      a = S.sa * DEG,
      back = S.sh / Math.tan(a),
      H = S.st;
    g.line([[-9, 0], [19, 0]], { width: 3 });
    // the slope and the table, one block
    g.line([[-back, 0], [-back, H + S.sh], [0, H], [S.sd, H], [S.sd, H - 0.06], [S.sd - 0.04, H - 0.06], [S.sd - 0.04, 0]], { close: true, fill: "gridline", width: 3 });
    if (!box.mini) {
      dim(g, [-back - 0.07, H], [-back - 0.07, H + S.sh], `${box.w < 560 ? "" : "h = "}${box.fmtNum(S.sh, 2)} m`, true);
      dim(g, [S.sd + 0.06, 0], [S.sd + 0.06, H], `${box.fmtNum(H, 2)} m`);
      if (time === 0) for (const [id, x, y] of [["top", -back, H + S.sh], ["edge", S.sd, H]]) g.dot(x, y, { r: box.hot === id ? 9 : 6.5, fill: "surface", width: 2 });
    }
    const who = main();
    // where each one lands, and on which path
    Object.entries(runs).forEach(([n, r]) => {
      if (!open || time < r.tFly) return;
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const q = r.at(r.tFly + ((Math.min(time, r.tLand) - r.tFly) * i) / 24);
        pts.push([q.x, q.y]);
      }
      g.line(pts, { color: INK[n], width: 2, dash: [3, 5] });
    });
    // the one in front is drawn last
    const order = Object.keys(runs).sort((p, q) => kOf(q) - kOf(p) || radius(S, q) - radius(S, p));
    for (const n of order) {
      const r = runs[n],
        q = r.at(time),
        R = r.R;
      if (n === "block") {
        const t = q.on === "slope" ? -a : 0,
          c = Math.cos(t),
          s = Math.sin(t);
        g.line([[-R, -R], [R, -R], [R, R], [-R, R]].map(([u, v]) => [q.x + u * c - v * s, q.y + u * s + v * c]), { close: true, fill: INK[n], width: 2.5 });
      } else wheel(g, q.x, q.y, R, q.a, { kind: n === "heavy" ? "sphere" : n, fill: INK[n], width: 2 });
    }
    // labels of the landing places, spread out when they are close
    if (open && !box.mini) {
      const landed = Object.entries(runs).filter(([, r]) => time >= r.tLand).sort((p, q) => p[1].land - q[1].land);
      let row = 0,
        was = -Infinity;
      for (const [n, r] of landed) {
        const X = g.X(r.land);
        row = X - was < 58 ? (row + 1) % 3 : 0;
        was = X;
        g.line([[r.land, 0], [r.land, -0.03]], { color: INK[n], width: 3 });
        g.text(`${box.fmtNum(r.land - S.sd, 2)} m`, r.land, 0, { dy: -12 - r.R * 2 * g.sy - 14 * row, align: "center", color: n === "disc" ? "ink" : INK[n], size: 12 });
      }
    }
    const r = runs[who],
      q = r.at(time);
    if (open && !box.mini) g.circle(q.x, q.y, r.R + 6 / g.sx, { color: "accent", dash: [3, 3] });
    if (S.sF && open && q.on === "slope") {
      const k = 0.022 * g.sx * z,
        W = 9.81,
        N = W * Math.cos(a),
        f = r.f * N,
        foot = [q.x - r.R * Math.sin(a), q.y - r.R * Math.cos(a)];
      g.vec(q.x, q.y, 0, -W, { k, color: "pos", width: 4, label: "mg" });
      g.vec(...foot, N * Math.sin(a), N * Math.cos(a), { k, color: "f-normal", width: 4, label: "N" });
      if (f > 0.02) g.vec(...foot, -f * Math.cos(a), f * Math.sin(a), { k, color: "force", width: 4.5, label: "f" });
    }
    if (S.sE && open) {
      const E = G * (S.sh + H),
        kin = 0.5 * (q.vx ** 2 + q.vy ** 2),
        spin = 0.5 * r.k * (q.w * r.R) ** 2;
      const pot = G * Math.max(0, q.y - r.R * (q.on === "slope" ? Math.cos(a) : 1)),
        lost = E - pot - kin - spin;
      drawBars(g, box, [{ label: "gy", value: pot, color: "ep" }, { label: "½v²", value: kin, color: "ek" }, { label: "½k(\\omega R)²", value: spin, color: "accent" }, ...(lost > 0.02 * E ? [{ label: "Q", value: lost, color: "force" }] : [])], { title: `${box.t("br.kg")}: ${box.t(`bd.${who}`)}`, max: E });
    }
  },
  page(root) {
    table = Object.assign(document.createElement("table"), { className: "ptable" });
    const h = Object.assign(document.createElement("h3"), { className: "grp" }),
      wrap = Object.assign(document.createElement("div"), { className: "boxtable" }),
      n = Object.assign(document.createElement("p"), { className: "note" }),
      own = Object.assign(document.createElement("p"), { className: "note strong" });
    h.dataset.i18n = "tb.h";
    n.dataset.i18n = "tb.note";
    wrap.append(table);
    root.append(h, wrap, own, n);
    page.own = own;
    return (S, box) => page(S, box);
  },
  graphs: [
    { id: "v", title: "g.race", unit: "v (m/s)", height: 190, x1: 1.4, lines: NAMES.map((n) => ({ key: n, color: INK[n], label: `bd.${n}`, dash: n === "heavy" || n === "block" ? [5, 4] : null, when: (S) => S[KEY[n]] })) },
  ],
  questions: [
    { id: "race", set: "", kind: "choice", text: "q.race", options: ["bd.hoop", "bd.disc", "bd.sphere", "q.together"], right: 2, why: "y.race", until: () => time > last() },
    { id: "heavy", set: "sO=0&sD=0&sW=1", kind: "choice", text: "q.heavy", options: ["bd.sphere", "bd.heavy", "q.together"], right: 2, why: "y.heavy", until: () => time > last() },
    { id: "way", set: "sO=0&sD=0", kind: "way", at: (S) => ((r) => [r.x - S.sR * Math.sin(S.sa * DEG), r.y - S.sR * Math.cos(S.sa * DEG)])(runs[main()].at(time)), get dir() { return [Math.cos(28 * DEG), -Math.sin(28 * DEG)]; }, names: ["q.uphill", "q.zerof", "q.downhill"], text: "q.sway", truth: () => -runs[main()].f, zero: 0.01, why: "y.sway", until: 0.45, go: (S) => (S.sF = true) },
    { id: "land", set: "sS=0&sD=0&sO=1&sB=1&sh=0.5&st=0.8", kind: "mark", text: "q.land", line: (S) => [[S.sd, 0], [S.sd + 1.6, 0]], start: 1.265 / 1.6, truth: () => 0.894 / 1.6, tol: 0.05, say: (u) => `${(u * 1.6).toFixed(2)} m`, why: "y.land", until: () => time > last() },
    { id: "air", set: "sO=0&sD=0", kind: "choice", text: "q.air", options: ["q.air.a", "q.air.b", "q.air.c"], right: 1, why: "y.air", until: () => time > last() },
  ],
  asks: [
    { id: "race", kind: "choice", options: ["bd.hoop", "bd.hollow", "bd.disc", "bd.sphere", "bd.heavy", "bd.block"], right: () => ["hoop", "hollow", "disc", "sphere", "heavy", "block"].indexOf(Object.entries(runs).sort((p, q) => p[1].t1 - q[1].t1)[0][0]), text: "ask.race", until: () => time > last() },
  ],
};

function dim(g, a, b, word, left) {
  g.line([a, b], { color: "accent", width: 1.5 });
  for (const e of [a, b]) g.line([[e[0] - 0.02, e[1]], [e[0] + 0.02, e[1]]], { color: "accent", width: 1.5 });
  g.text(word, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { dx: left ? -8 : 7, dy: 4, align: left ? "right" : "left", color: "accent", size: 12 });
}
function page(S, box) {
  page.sync = () => page(S, box);
  const { t, fmtNum } = box,
    now = `<thead><tr><th></th><th>${t("tb.t")}</th><th>x (m)</th><th>k</th></tr></thead><tbody>${Object.entries(runs)
      .sort((p, q) => p[1].t1 - q[1].t1)
      .map(([n, r]) => `<tr${n === main() ? ' class="cur"' : ""}><td>${t(`bd.${n}`)}</td><td>${fmtNum(r.t1, 2)}</td><td>${down.has(n) ? fmtNum(r.land - S.sd, 2) : "–"}</td><td><b>${down.has(n) && r.rolls && !r.tips ? fmtNum(kFrom(S.sh, S.st, r.land - S.sd), 2) : "–"}</b></td></tr>`)
      .join("")}</tbody>`;
  if (html !== now) table.innerHTML = html = now;
  const k = S.sx > 0 ? kFrom(S.sh, S.st, S.sx) : null;
  page.own.hidden = k === null;
  if (k !== null) {
    const near = Object.entries(BODIES).reduce((b, e) => (Math.abs(e[1] - k) < Math.abs(b[1] - k) ? e : b));
    page.own.textContent = t("tb.own", { x: fmtNum(S.sx, 2), k: fmtNum(k, 2), b: t(`bd.${near[0]}`) });
  }
}
