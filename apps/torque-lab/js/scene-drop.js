// Torque Lab · scene-drop.js
// The experiment: a weight on a string turns an axle with two masses on a rod. From the time of the fall, the moment of
// inertia; from many falls, how it depends on where the masses are.
import { g as G, bodyInertia, fall, inertiaFrom, lineFit, BODY, DRUM } from "./bench.js";
import { sizeOf, ball, knob, clamp } from "../../kit/figures.js";
import { drawBars } from "../../kit/scenes.js";
import { sound } from "../../kit/kit.js";

const TOP = -1.16; // where the weight hangs before the fall
let time = 0,
  y = 0, // how far the weight has gone down
  v = 0,
  th = 0,
  heat = 0,
  runs = [], // { kind, d, m, r, h, t, I }
  table = null,
  fitLine = null,
  html = "";
const I = (S) => bodyInertia(S.dk, S.dd);
const down = (S) => y >= S.dh - 1e-9;
const q = (S) => fall(S.dm, S.dr, I(S), S.drub);

function arrive(S, box) {
  // a stopwatch in a hand: the thumb is late or early by a few hundredths
  const err = S.dhand ? (Math.random() + Math.random() + Math.random() - 1.5) * 0.12 : 0,
    t = Math.round((time + err) * 100) / 100;
  if (!box.mini && t > 0.05) runs = [...runs.slice(-11), { kind: S.dk, d: S.dd, m: S.dm, r: S.dr, h: S.dh, t, I: inertiaFrom(S.dm, S.dr, S.dh, t) }];
  sound("stop");
  page.sync?.();
}

export default {
  id: "drop",
  icon: '<circle cx="9" cy="8" r="3"/><path d="M1.500 8h15M12 8v8"/><rect class="f" x="9.500" y="16" width="5" height="5"/>',
  auto: false,
  plane: { x0: -1.5, x1: 1.8, y0: -2.35, y1: 1.12 },
  schema: [
    { id: "dk", type: "seg", label: "p.turns", options: ["masses", "disc", "hoop"].map((x) => ({ v: x, label: `sh.${x}` })), default: "masses" },
    { id: "dd", type: "slider", label: "p.dist", unit: "m", min: 0.2, max: 0.95, step: 0.05, decimals: 2, default: 0.8 },
    { id: "dm", type: "slider", label: "p.hang", unit: "kg", min: 0.2, max: 2, step: 0.1, decimals: 1, default: 1 },
    { id: "dr", type: "slider", label: "p.drum", unit: "m", min: 0.05, max: 0.2, step: 0.01, decimals: 2, default: 0.12 },
    { id: "dh", type: "slider", label: "p.height", unit: "m", min: 0.3, max: 0.95, step: 0.05, decimals: 2, default: 0.9 },
    { id: "drub", type: "slider", label: "p.rub", unit: "N·m", min: 0, max: 0.4, step: 0.02, decimals: 2, default: 0, level: "more" },
    { id: "dhand", type: "toggle", label: "p.hand", hint: "p.handH", default: false, level: "more" },
    { id: "dF", type: "toggle", label: "lg.forces", default: true },
    { id: "dB", type: "toggle", label: "lg.energy", default: true },
  ],
  legend: [
    { key: "dF", color: "force" },
    { key: "dB", color: "ek" },
  ],
  presets: [
    { label: "pre.far", set: "dd=0.9" },
    { label: "pre.close", set: "dd=0.2" },
    { label: "pre.disc", set: "dk=disc&dd=0.8" },
    { label: "pre.hoop", set: "dk=hoop&dd=0.8" },
  ],
  note: "n.drop",
  reset() {
    time = y = v = th = heat = 0;
  },
  time: () => time,
  over: () => time > 14,
  step(dt, S, box) {
    const { a } = q(S);
    if (down(S)) {
      // the string is slack: nothing turns the axle any more
      const w0 = v / S.dr,
        w = Math.max(0, w0 - (S.drub / I(S)) * dt);
      th += ((w0 + w) / 2) * dt;
      heat += S.drub * ((w0 + w) / 2) * dt;
      v = w * S.dr;
      time += dt;
      return;
    }
    let h = dt,
      hit = false;
    const left = S.dh - y;
    if (v * dt + 0.5 * a * dt * dt >= left) {
      h = a > 0 ? (-v + Math.sqrt(v * v + 2 * a * left)) / a : dt;
      hit = true;
    }
    const s = v * h + 0.5 * a * h * h;
    y += s;
    th += s / S.dr;
    heat += (S.drub * s) / S.dr;
    v += a * h;
    time += h;
    if (hit) {
      y = S.dh;
      arrive(S, box);
    }
  },
  log: (S) => {
    const on = !down(S),
      { a, T, alpha } = q(S);
    return { w: v / S.dr, T: on ? T : 0, mg: S.dm * G, al: on ? alpha : 0, y: on ? v : 0, th };
  },
  readout(S, { fmtNum }) {
    const { T } = q(S);
    return [
      ["t", fmtNum(time, 2, "s")],
      ["\\omega", fmtNum(v / S.dr, 2, "rad/s")],
      ["T", fmtNum(down(S) ? 0 : T, 2, "N")],
      ["mg", fmtNum(S.dm * G, 2, "N"), true],
    ];
  },
  handles(S) {
    const out = [];
    for (const s of [1, -1]) out.push({ id: `d${s}`, x: s * S.dd * Math.cos(th), y: -s * S.dd * Math.sin(th), r: 18 });
    if (time === 0) out.push({ id: "floor", x: S.dr, y: TOP - S.dh - 0.24, r: 20 });
    return out;
  },
  move(id, x, yy, S, box) {
    if (id === "floor") S.dh = clamp(Math.round((TOP - 0.24 - yy) / 0.05) * 0.05, 0.3, 0.95);
    else {
      const d = clamp(Math.round(Math.hypot(x, yy) / 0.05) * 0.05, 0.2, 0.95);
      if (d === S.dd) return;
      S.dd = d;
      if (time > 0) this.reset();
    }
    box.sync();
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      { a, T } = q(S),
      c = Math.cos(-th),
      s = Math.sin(-th),
      wy = TOP - y,
      side = 0.07 + 0.045 * Math.cbrt(S.dm),
      floor = TOP - S.dh - 2 * side;
    // the post and the floor
    g.line([[-0.03, 0], [-0.03, floor], [0.03, floor], [0.03, 0]], { fill: "surface", close: true, width: 2 });
    g.line([[-9, floor], [9, floor]], { width: 2.5 });
    g.line([[S.dr - 0.3, floor], [S.dr + 0.3, floor]], { width: box.hot === "floor" ? 9 : 6, color: box.hot === "floor" ? "accent" : "muted" });
    if (!box.mini) {
      const x = -0.42;
      g.line([[x, TOP - 2 * side], [x, floor]], { color: "accent", width: 2 });
      for (const e of [TOP - 2 * side, floor]) g.line([[x - 0.05, e], [x + 0.05, e]], { color: "accent", width: 2 });
      g.text(`h = ${box.fmtNum(S.dh, 2)} m`, x, (TOP - 2 * side + floor) / 2, { dx: -10, dy: 4, align: "right", color: "accent" });
    }
    // what turns
    if (S.dk === "masses") g.line([[-c, -s], [c, s]], { width: 9 * z }), g.line([[-c, -s], [c, s]], { width: 4 * z, color: "surface" });
    else {
      g.circle(0, 0, S.dd, { fill: S.dk === "disc" ? "tile2" : null, width: 2.5 });
      if (S.dk === "hoop") {
        g.circle(0, 0, S.dd, { width: 16 * z });
        g.circle(0, 0, S.dd, { width: 11 * z, color: "tile2" });
      }
      for (let i = 0; i < 3; i++) {
        const b = -th + (i * Math.PI) / 3;
        g.line([[-S.dd * Math.cos(b), -S.dd * Math.sin(b)], [S.dd * Math.cos(b), S.dd * Math.sin(b)]], { width: S.dk === "hoop" ? 3 : 1.5, color: S.dk === "hoop" ? "ink" : "muted" });
      }
    }
    if (S.dk === "masses") for (const k of [1, -1]) ball(g, k * S.dd * c, k * S.dd * s, 17 * z, { hot: box.hot === `d${k}`, fill: k > 0 ? "tile2" : "accent" });
    else if (!box.mini) knob(g, S.dd * c, S.dd * s, box.hot === "d1");
    // the drum, the string, the weight
    g.circle(0, 0, S.dr, { fill: "surface", width: 3 });
    g.line([[0, 0], [S.dr * c, S.dr * s]], { width: 2 });
    g.line([[S.dr, 0], [S.dr, wy]], { width: 2.5, color: down(S) ? "muted" : "ink", dash: down(S) ? [4, 5] : [] });
    g.line([[S.dr - side, wy], [S.dr + side, wy], [S.dr + side, wy - 2 * side], [S.dr - side, wy - 2 * side]], { close: true, fill: "accent", width: 2.5 });
    if (S.dF && open) {
      const k = 0.032 * g.sx,
        F = down(S) ? 0 : T;
      g.vec(S.dr, wy - side, 0, -S.dm * G, { k, color: "pos", width: 4, head: 14, label: "mg" });
      if (F) {
        g.vec(S.dr, wy, 0, F, { k, color: "f-link", width: 4, head: 14, label: "T" });
        g.vec(S.dr, 0, 0, -F, { k, color: "f-link", width: 4, head: 14, label: "T" });
        g.turn(0, 0, S.dr * g.sx + 20 * z, 1.9, -clamp((F * S.dr) / 0.7, 0.2, 3.2), { color: "force", width: 4, head: 14, label: "\\tau" });
      }
    }
    if (open && v > 0.01) g.turn(0, 0, S.dr * g.sx + 40 * z, 2.6, -clamp(v / S.dr / 5, 0.2, 4.4), { color: "vel", width: 3.5, head: 13, label: "\\omega" });
    if (S.dB && open) {
      const kw = down(S) ? 0 : 0.5 * S.dm * v * v,
        kr = 0.5 * I(S) * (v / S.dr) ** 2,
        E = S.dm * G * S.dh;
      drawBars(g, box, [{ label: "mgy", value: S.dm * G * (S.dh - y), color: "ep" }, { label: "½mv²", value: kw, color: "tile2" }, { label: "½I\\omega²", value: kr, color: "ek" }, ...(S.drub ? [{ label: "Q", value: heat, color: "force" }] : [])], { title: box.t("br.energy"), max: E });
    }
  },
  page(root) {
    const el = (tag, cls, key) => {
      const n = Object.assign(document.createElement(tag), { className: cls });
      if (key) n.dataset.i18n = key;
      return n;
    };
    const cv = el("canvas", "boxchart");
    cv.id = "g-runs";
    cv.style.height = "210px";
    cv.setAttribute("role", "img");
    cv.dataset.i18nAria = "ru.h";
    table = el("table", "ptable");
    const wrap = el("div", "boxtable");
    wrap.append(table);
    fitLine = el("p", "note strong");
    const clear = el("button", "btn", "ru.clear");
    clear.type = "button";
    clear.addEventListener("click", () => {
      runs = [];
      page.sync();
    });
    root.prepend(el("h3", "grp", "ru.h"), wrap, cv, fitLine, clear, el("p", "note", "ru.note"), el("h3", "grp", "ru.g"));
    return (S, box) => page(S, box);
  },
  charts: {
    "g-runs": {
      range: ({ t }) => (runs.some((r) => r.kind === "masses") ? { x0: 0, x1: 1, y0: 0, y1: Math.max(1.15, ...runs.map((r) => r.I * 1.1)), labelX: "d² (m²)", labelY: t("ru.y") } : null),
      draw(f, box) {
        const pts = runs.filter((r) => r.kind === "masses").map((r) => [r.d * r.d, r.I]),
          fit = lineFit(pts);
        if (fit) f.line([[0, fit.b], [1, fit.a + fit.b]], { color: "accent", dash: [6, 4], width: 2 });
        for (const p of pts) f.dot(...p, { r: 5.5, fill: "tile2" });
      },
    },
  },
  graphs: [
    { id: "w", title: "g.w", unit: "\\omega (rad/s)", lines: [{ key: "w", color: "vel", label: "\\omega" }] },
    { id: "T", title: "g.Tmg", unit: "N", lines: [{ key: "T", color: "f-link", label: "T" }, { key: "mg", color: "pos", dash: [6, 4], label: "mg" }] },
    { id: "al", title: "g.al", unit: "\\alpha (rad/s²)", height: 110, lines: [{ key: "al", color: "acc", label: "\\alpha" }] },
  ],
  questions: [
    { id: "far", set: "dd=0.4", kind: "choice", text: "q.far", options: ["q.longer", "q.shorter", "q.same2"], right: 0, why: "y.far", until: (S) => down(S), go: (S) => (S.dd = 0.8) },
    { id: "T", set: "dd=0.2&dm=1.5&dr=0.2", kind: "choice", text: "q.T", options: ["q.T.a", "q.T.b", "q.T.c"], right: 1, why: "y.T", until: (S) => down(S) },
    { id: "after", set: "dd=0.4&dh=0.7", kind: "choice", text: "q.floor", options: ["q.floor.a", "q.floor.b", "q.floor.c"], right: 2, why: "y.floor", until: (S) => down(S) && time > 4 },
    { id: "hoop", set: "dk=disc&dd=0.8", kind: "choice", text: "q.hoop", options: ["q.longer", "q.shorter", "q.same2"], right: 0, why: "y.hoop", until: (S) => down(S), go: (S) => (S.dk = "hoop") },
  ],
  asks: [
    { id: "w", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 5, y0: 0, y1: 14 }), from: () => 0, text: "ask.w", until: 5 },
    { id: "T", kind: "choice", options: ["q.T.a", "q.T.b", "q.T.c"], right: 1, text: "q.T", until: 1.5 },
  ],
};

function page(S, box) {
  page.sync = () => page(S, box);
  const { t, fmtNum } = box,
    now = runs.length
      ? `<thead><tr><th>${t("ru.body")}</th><th>d (m)</th><th>t (s)</th><th>I (kg·m²)</th></tr></thead><tbody>${runs.map((r, i) => `<tr${i === runs.length - 1 ? ' class="cur"' : ""}><td>${t(`sh.${r.kind}`)}</td><td>${fmtNum(r.d, 2)}</td><td>${fmtNum(r.t, 2)}</td><td><b>${fmtNum(r.I, 3)}</b></td></tr>`).join("")}</tbody>`
      : `<tbody><tr><td>${t("ru.none")}</td></tr></tbody>`;
  if (now !== html) table.innerHTML = html = now;
  const fit = lineFit(runs.filter((r) => r.kind === "masses").map((r) => [r.d * r.d, r.I]));
  fitLine.hidden = !fit;
  if (fit) fitLine.textContent = t("ru.fit", { a: fmtNum(fit.a, 2), b: fmtNum(fit.b, 2), M: fmtNum(BODY, 0), I0: fmtNum(DRUM, 2) });
  box.redraw(true);
}
