// Motus 2D Lab · main.js
import { Frame, initBox } from "../../kit/box.js";
import { toast, store, sound, haptic } from "../../kit/kit.js";
import { renderControls } from "../../kit/schema.js";
import { compile, EXPR_STRINGS } from "../../kit/expr.js";
import STRINGS from "./strings.js";
import { PRESETS, defaultParam, equationMotion, recordedMotion, smooth, kinematics, scales, csv, travelled, between } from "./model.js";

const TURN = 2 * Math.PI;
const $ = (id) => document.getElementById(id);
const PLOTS = { x: ["x", "pos"], y: ["y", "ek"], vx: ["vₓ", "pos"], vy: ["v_y", "ek"], v: ["|v|", "vel"], a: ["|a|", "acc"], s: ["s", "force"], r: ["r", "ep"], th: ["θ", "mom"] };
const schema = [
  { id: "mode", type: "seg", label: "p.mode", options: ["eq", "draw"].map((v) => ({ v, label: `m.${v}` })), default: "eq" },
  { id: "pre", type: "select", label: "p.pre", options: ["own", ...Object.keys(PRESETS)].map((v) => ({ v, label: `e.${v}` })), default: "lissajous", group: "eq" },
  { id: "kind", type: "seg", label: "p.kind", options: ["cart", "polar"].map((v) => ({ v, label: `k.${v}` })), default: "cart", group: "eq" },
  { id: "smooth", type: "slider", label: "p.smooth", min: 0, max: 20, step: 1, decimals: 0, default: 4, group: "rec" },
  { id: "loop", type: "seg", label: "p.loop", options: ["loop", "once", "ping"].map((v) => ({ v, label: `o.${v}` })), default: "loop", group: "time" },
  { id: "speed", type: "dial", label: "p.speed", unit: "×", min: 0.1, max: 3, step: 0.1, decimals: 1, default: 1, group: "time" },
  { id: "vec", type: "dial", label: "p.vec", unit: "×", min: 0.3, max: 3, step: 0.1, decimals: 1, default: 1, group: "time" },
  { id: "dt", type: "slider", label: "p.dt", unit: "s", min: 0.02, max: 3, step: 0.02, decimals: 2, default: 0.8, group: "mean", showWhen: (s) => s.mean },
  { id: "vel", type: "toggle", label: "lg.vel", default: true },
  { id: "acc", type: "toggle", label: "lg.acc", default: true },
  { id: "comp", type: "toggle", label: "lg.comp", default: false },
  { id: "osc", type: "toggle", label: "lg.osc", default: false },
  { id: "tan", type: "toggle", label: "lg.tan", default: false },
  { id: "mean", type: "toggle", label: "lg.mean", default: false },
  { id: "strobe", type: "toggle", label: "lg.strobe", default: false },
  { id: "frame", type: "toggle", label: "lg.frame", default: false },
  { id: "ghost", type: "toggle", label: "lg.ghost", default: true },
];
let eq = { a: "", b: "", T: "" };
const P = {}, // values of the parameters
  range = {}; // name → [min, max, step]
let motion = null,
  bad = null,
  size = { v: 1, a: 1 },
  t = 0,
  dir = 1,
  path = [],
  curves = {},
  way = [0], // the way travelled, at equal times
  panel = null;
// everything the graphs can show, at time s
const values = (s) => {
  const k = Math.max(0, Math.min(1, s / motion.dur)) * (way.length - 1),
    i = Math.min(way.length - 2, Math.floor(k));
  return Object.assign(kinematics(motion, s), { s: way[i] + (k - i) * (way[i + 1] - way[i]) });
};
let shown = ["x", "y"];
let recs = [], // read in init(), once the kit knows the name of the lab
  sel = -1,
  live = null, // points of the recording in progress
  ball = { x: 2, y: 1 };

function load(id) {
  const q = PRESETS[id];
  eq = { a: q.a, b: q.b, T: q.T };
  for (const [n, [v, min, max, step = 0.01]] of Object.entries(q.p)) {
    P[n] = v;
    range[n] = [min, max, step];
  }
  return q.k;
}
load("lissajous");

// what a link or the last visit says beside the settings: formulas, and values of the parameters as "A:3;ω:1.5"
const given = { a: "", b: "", T: "", par: "" };
function takeGiven(S) {
  const kind = load(S.pre in PRESETS ? S.pre : S.kind === "polar" ? "cardioid" : "circle");
  if (S.pre !== "own") S.kind = kind;
  for (const k of ["a", "b", "T"]) if (given[k]) eq[k] = given[k];
  for (const part of given.par.split(";")) {
    const [n, v] = part.split(":");
    if (!n || !v || !Number.isFinite(+v)) continue;
    P[n] = +v;
    const [lo, hi, step] = range[n] || [...defaultParam(n).slice(1), 0.01];
    range[n] = [Math.min(lo, +v), Math.max(hi, +v), step];
  }
}

const recording = () => (sel >= 0 ? recordedMotion(smooth(recs[sel].map(([a, x, y]) => ({ t: a, x, y })), app.S.smooth)) : null);
function rebuild(S) {
  bad = null;
  if (S.mode === "draw") motion = recording();
  else
    try {
      motion = equationMotion({ k: S.kind, ...eq }, P, compile);
      for (const n of motion.names)
        if (!(n in P)) {
          const [v, min, max] = defaultParam(n);
          P[n] = v;
          range[n] = [min, max, 0.01];
        }
    } catch (e) {
      if (!e.field) throw e;
      bad = e;
      motion = null;
    }
  measure();
}
function measure() {
  path = [];
  curves = {};
  if (!motion) return;
  for (let i = 0; i <= 800; i++) {
    const { x, y } = motion.pos((i / 800) * motion.dur);
    path.push(Math.abs(x) < 1e5 && Math.abs(y) < 1e5 ? [x, y] : null);
  }
  way = travelled(motion);
  size = scales(motion);
  t = Math.min(t, motion.dur);
}

// ---------- the dials of the parameters, one per letter in the formulas
function params(box) {
  const el = $("params"),
    names = box.S.mode === "eq" && motion ? motion.names : [];
  const key = names.map((n) => n + range[n]).join("|");
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.textContent = "";
    panel = names.length
      ? renderControls(names.map((n) => ({ id: n, type: "dial", label: n, min: range[n][0], max: range[n][1], step: range[n][2], decimals: range[n][2] >= 1 ? 0 : range[n][2] >= 0.1 ? 1 : 2, default: P[n], ...(n === "δ" || n === "φ" ? { turn: true, perTurn: TURN, min: 0, max: TURN } : {}) })), P, el, {
          translate: (s) => s,
          onChange: () => {
            measure();
            summary(box);
            box.save();
            box.redraw();
          },
        })
      : null;
  }
  panel?.sync();
}

let app = null; // the box, once it runs
initBox({
  slug: "motus2d-lab",
  name: "Motus 2D Lab",
  strings: { it: { ...EXPR_STRINGS.it, ...STRINGS.it }, en: { ...EXPR_STRINGS.en, ...STRINGS.en } },
  schema,
  playing: true,
  plane: { x0: -5, x1: 5, y0: -5, y1: 5, max: 60 },
  menu: [{ icon: "table", label: "csv", onClick: saveCSV }],
  // formulas and parameters of a motion that is not one of the ready ones, or whose parameters were changed
  extra: {
    fx: { get: () => own("a"), set: (s) => (given.a = s) },
    fy: { get: () => own("b"), set: (s) => (given.b = s) },
    ft: { get: () => own("T"), set: (s) => (given.T = s) },
    par: {
      get: () => (app?.S.mode === "eq" && motion ? motion.names.filter((n) => P[n] !== PRESETS[app.S.pre]?.p[n]?.[0]).map((n) => `${n}:${+P[n].toFixed(3)}`).join(";") : ""),
      set: (s) => (given.par = s),
    },
    plots: { get: () => (shown.join() === "x,y" ? "" : shown.join() || "none"), set: (s) => (shown = s ? s.split(",").filter((k) => k in PLOTS) : ["x", "y"]) },
  },
  init(box) {
    recs = store.getJSON("recs", []).filter((r) => Array.isArray(r) && r.length > 4);
    sel = recs.length - 1;
    for (const [id, k] of [["in-a", "a"], ["in-b", "b"], ["in-T", "T"]])
      $(id).addEventListener("input", (e) => {
        eq[k] = e.target.value;
        box.S.pre = "own";
        box.changed("formula");
      });
    $("plotkeys").addEventListener("click", (e) => {
      const k = e.target.closest("[data-plot]")?.dataset.plot;
      if (!k) return;
      shown = shown.includes(k) ? shown.filter((q) => q !== k) : Object.keys(PLOTS).filter((q) => q === k || shown.includes(q));
      box.changed("plots");
    });
    $("csvBtn").addEventListener("click", saveCSV);
    const cv = $("plots");
    const scrub = (e) => {
      if (!motion) return;
      const r = cv.getBoundingClientRect();
      box.play(false);
      t = Math.max(0, Math.min(1, (e.clientX - r.left - 44) / (r.width - 54))) * motion.dur;
      box.redraw();
    };
    cv.addEventListener("pointerdown", (e) => (cv.setPointerCapture(e.pointerId), scrub(e)));
    cv.addEventListener("pointermove", (e) => e.buttons && scrub(e));
    new ResizeObserver(box.redraw).observe(cv);
    $("recs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-rec], [data-del]");
      if (!b) return;
      if (b.dataset.del) {
        recs.splice(+b.dataset.del, 1);
        sel = Math.min(sel, recs.length - 1);
        store.setJSON("recs", recs);
      } else sel = +b.dataset.rec;
      t = 0;
      box.changed("rec");
    });
  },
  change(id, box) {
    const { S } = box;
    app = box;
    if (id === "pre" && S.pre !== "own") S.kind = load(S.pre);
    if (id === null) takeGiven(S);
    if (id === "kind") {
      // the same letters in other axes: start from something that works there
      S.pre = S.kind === "polar" ? "cardioid" : "circle";
      load(S.pre);
    }
    rebuild(S);
    if (["pre", "kind", "mode", "rec", null].includes(id)) {
      t = 0;
      dir = 1;
      if (id !== null) box.fit();
      if (S.mode === "eq" && id !== null && !box.calm()) box.play(true);
      if (S.mode === "draw") box.play(false);
    }
  },
  home({ S, w, h }) {
    const pts = path.filter(Boolean);
    if (!pts.length || S.mode === "draw") pts.push([-5, -4], [5, 4]);
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const m = Math.max(1, x1 - x0, y1 - y0) * 0.14;
    // on a wide stage the numbers and the legend cover the right side
    return { x0: x0 - m, x1: x1 + m + (w > 600 ? (x1 - x0 + 2 * m) * 0.28 : 0), y0: y0 - m, y1: y1 + m };
  },
  press(box) {
    if (box.S.mode === "draw" && !motion) return toast(box.t("rec.none"));
    if (!box.running && motion && t >= motion.dur) t = 0;
    box.play();
  },
  restart() {
    t = 0;
    dir = 1;
  },
  step(dt, box) {
    if (live) {
      live.push([+((performance.now() - live.t0) / 1000).toFixed(3), +ball.x.toFixed(3), +ball.y.toFixed(3)]);
      if (live.at(-1)[0] > 30) stopRec(box);
      return;
    }
    if (!motion) return;
    const { S } = box,
      D = motion.dur;
    t += dt * S.speed * dir;
    if (t > D) {
      if (S.loop === "loop") t %= D;
      else if (S.loop === "ping") [t, dir] = [2 * D - t, -1];
      else {
        t = D;
        box.play(false);
      }
    }
    if (t < 0) [t, dir] = [Math.max(0, -t), 1];
  },
  stepOnce: ({ S }) => motion && (t = (t + motion.dur / 100) % motion.dur),
  // the ball: taking it starts a recording, letting it go ends it
  handles: ({ S }) => (S.mode === "draw" ? [{ id: "ball", ...where(), r: 14 }] : []),
  move(id, x, y, box) {
    ball = { x, y };
    if (live) return;
    live = [];
    live.t0 = performance.now();
    t = 0;
    haptic("on");
    box.play(true);
  },
  drop: (id, box) => stopRec(box),
  sync(box) {
    const { S, t: tr } = box;
    for (const el of document.querySelectorAll("[data-mode]")) el.hidden = el.dataset.mode !== S.mode;
    const polar = S.kind === "polar";
    $("la").textContent = polar ? "r(θ, t) =" : "x(t) =";
    $("lb").textContent = polar ? "θ(t) =" : "y(t) =";
    for (const k of ["a", "b", "T"]) {
      const el = $(`in-${k}`);
      if (document.activeElement !== el && el.value !== eq[k]) el.value = eq[k];
      const e = bad?.field === k ? bad : null;
      el.toggleAttribute("aria-invalid", !!e);
      $(`er-${k}`).textContent = !e ? "" : e.code === "dep" ? tr("er.dep", { n: e.name }) : tr(`ex.${e.code}`);
    }
    params(box);
    summary(box);
    $("recs").innerHTML = recs.map((r, i) => `<span class="rec${i === sel ? " on" : ""}"><button type="button" data-rec="${i}" aria-pressed="${i === sel}">${i + 1} · ${box.fmtNum(r.at(-1)[0], 1)} s</button><button type="button" data-del="${i}" aria-label="${tr("rec.del")} ${i + 1}">✕</button></span>`).join("") || `<p class="note">${tr("rec.none")}</p>`;
    $("plotkeys").innerHTML = Object.entries(PLOTS).map(([k, [name, c]]) => `<button type="button" class="chip${shown.includes(k) ? " on" : ""}" data-plot="${k}" aria-pressed="${shown.includes(k)}" style="--c: var(--${c})">${name.replace("_y", "<sub>y</sub>")}</button>`).join("");
    $("plots").style.height = `${shown.length * 104 + (shown.length ? 18 : 0)}px`;
  },
  readout({ S, fmtNum, t: tr }) {
    if (live || !motion) return [["t", live?.length ? `${fmtNum(live.at(-1)[0], 1)} s` : "0 s"]];
    const q = kinematics(motion, t),
      f = (v) => (Number.isFinite(v) ? fmtNum(v, 2) : "–");
    return [
      ["t", `${fmtNum(t, 2)} s`],
      ["(x; y)", `(${f(q.x)}; ${f(q.y)})`],
      ["|v|", f(q.v)],
      ["|a|", f(q.a)],
      ...(S.kind === "polar" && S.mode === "eq" ? [["(r; θ)", `(${f(q.r)}; ${fmtNum((q.th * 180) / Math.PI, 0)}°)`]] : []),
      ...(S.comp ? [["aₜ; aₙ", `${f(q.at)}; ${f(q.an)}`]] : []),
      ...(S.mean ? [["|Δr/Δt|", f(between(motion, t, S.dt).v)]] : []),
      ...(S.osc ? [[tr("r.radius"), Math.abs(q.kappa) > 1e-6 ? f(1 / Math.abs(q.kappa)) : "∞"]] : []),
    ];
  },
  draw(g, box) {
    const { S } = box;
    if (S.kind === "polar" && S.mode === "eq") polarGrid(g);
    else g.grid();
    if (S.mode === "draw") recs.forEach((r, i) => i !== sel && g.line(r.map(([, x, y]) => [x, y]), { color: "ink", width: 1.5, alpha: 0.25 }));
    if (live) {
      g.line(live.map(([, x, y]) => [x, y]), { color: "accent", width: 3.5 });
      g.dot(ball.x, ball.y, { r: 15, fill: "tile2" });
      return;
    }
    const ghost = S.mode === "eq" && S.ghost && recording();
    if (ghost) {
      g.line(recs[sel].map(([, x, y]) => [x, y]), { color: "ep", width: 2.5, dash: [3, 5] });
      const p = ghost.pos(Math.min(t, ghost.dur));
      g.dot(p.x, p.y, { r: 8, fill: "ep" });
    }
    if (motion) plane(g, box);
    else if (S.mode === "draw") g.dot(ball.x, ball.y, { r: 14, fill: "accent" });
    plots(box);
  },
});

function where() {
  if (live || !motion) return ball;
  const { x, y } = motion.pos(t);
  return { x, y };
}
function own(k) {
  const q = PRESETS[app?.S.pre];
  return !q || q[k] !== eq[k] ? eq[k] : "";
}
function stopRec(box) {
  if (!live) return;
  const r = [...live];
  live = null;
  box.play(false);
  if (r.length < 8) return;
  recs = [...recs, r].slice(-6);
  sel = recs.length - 1;
  store.setJSON("recs", recs);
  sound("done");
  haptic("on");
  t = 0;
  rebuild(box.S);
  box.sync();
  if (!box.calm()) box.play(true);
}
function saveCSV() {
  if (!motion) return;
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv(motion)], { type: "text/csv" })), download: "motus2d.csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function polarGrid(g) {
  const far = Math.max(...[g.x0, g.x1].flatMap((x) => [g.y0, g.y1].map((y) => Math.hypot(x, y)))),
    step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => s * g.sx > 44) || 200;
  for (let r = step, n = 0; r < far && n < 80; r += step, n++) {
    g.circle(0, 0, r, { color: "gridline", width: 1 });
    g.text(String(+r.toFixed(1)), r, 0, { dx: 3, dy: -5, size: 11, color: "muted" });
  }
  for (let i = 0; i < 12; i++) g.line([[0, 0], [far * Math.cos((i * Math.PI) / 6), far * Math.sin((i * Math.PI) / 6)]], { color: "gridline", width: 1 });
  g.line([[g.x0, 0], [g.x1, 0]], { width: 1.5 });
  g.line([[0, g.y0], [0, g.y1]], { width: 1.5 });
}

function plane(g, { S, w, h, up }) {
  const at = Math.round((t / motion.dur) * 800);
  g.line(path.slice(at), { color: "accent", width: 2, alpha: 0.45, dash: [5, 5] });
  g.line(path.slice(0, at + 1), { color: "accent", width: 3.5 });
  if (S.strobe) {
    const dt = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5].find((s) => motion.dur / s <= 60) || 5;
    for (let s = 0; s <= motion.dur + 1e-9; s += dt) {
      const p = motion.pos(s);
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) g.dot(p.x, p.y, { r: 3.5, fill: "surface", width: 1.5 });
    }
  }
  const q = kinematics(motion, t);
  if (S.mean) {
    // the chord from now to Δt later, and the mean velocity along it
    const b = between(motion, t, S.dt),
      long = 1e3 / (Math.hypot(b.dx, b.dy) || 1);
    if (Number.isFinite(b.v) && b.v > 1e-9) {
      g.line([[b.p.x - b.dx * long, b.p.y - b.dy * long], [b.p.x + b.dx * long, b.p.y + b.dy * long]], { color: "force", width: 1.2, dash: [3, 5] });
      g.arrow(b.p.x, b.p.y, b.q.x, b.q.y, { color: "force", width: 3.5, head: 11 });
      g.text("Δr", (b.p.x + b.q.x) / 2, (b.p.y + b.q.y) / 2, { dx: 8, dy: -8, color: "force", size: 15 });
      g.dot(b.q.x, b.q.y, { r: 6, fill: "force" });
    }
  }
  if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) return;
  const reach = (Math.min(w, h - up) * 0.28 * S.vec) / g.sx, // length in units of a typical top speed or acceleration
    u = [q.vx / (q.v || 1), q.vy / (q.v || 1)],
    n = [-u[1], u[0]];
  if (S.frame) {
    g.line([[0, 0], [q.x, q.y]], { color: "ep", width: 2.5 });
    g.text("r", q.x / 2, q.y / 2, { dx: 6, dy: -8, color: "ep", size: 15 });
    const c = Math.cos(q.th),
      s = Math.sin(q.th),
      k = 46 / g.sx;
    g.arrow(q.x, q.y, q.x + k * c, q.y + k * s, { color: "ep", width: 2.5 });
    g.arrow(q.x, q.y, q.x - k * s, q.y + k * c, { color: "mom", width: 2.5 });
  }
  if (S.tan && q.v > 1e-6) g.line([[q.x - 1e3 * u[0], q.y - 1e3 * u[1]], [q.x + 1e3 * u[0], q.y + 1e3 * u[1]]], { color: "ink", width: 1.5, dash: [6, 5] });
  if (S.osc && q.v > 1e-6 && Math.abs(q.kappa) > 1e-6) {
    const R = 1 / q.kappa;
    if (Math.abs(R) * g.sx < 6000) {
      const c = [q.x + n[0] * R, q.y + n[1] * R];
      g.circle(...c, Math.abs(R), { color: "mom", width: 2, dash: [6, 4] });
      g.line([c, [q.x, q.y]], { color: "mom", width: 1.5, dash: [6, 4] });
      g.dot(...c, { r: 4, fill: "mom" });
    }
  }
  const tip = (x, y, k, color, name) => {
    let [dx, dy] = [(x / k) * reach, (y / k) * reach];
    const l = Math.hypot(dx, dy) / (2 * reach);
    if (l > 1) [dx, dy] = [dx / l, dy / l];
    if (Math.hypot(dx, dy) * g.sx < 3) return;
    g.arrow(q.x, q.y, q.x + dx, q.y + dy, { color, width: 3.5, head: 11 });
    g.text(name, q.x + dx, q.y + dy, { dx: dx < 0 ? -18 : 8, dy: dy < 0 ? 14 : -6, color, size: 15 });
  };
  if (S.acc) {
    if (S.comp && q.v > 1e-6) {
      tip(q.at * u[0], q.at * u[1], size.a, "force", "aₜ");
      tip(q.an * n[0], q.an * n[1], size.a, "mom", "aₙ");
    }
    tip(q.ax, q.ay, size.a, "acc", "a");
  }
  if (S.vel) tip(q.vx, q.vy, size.v, "vel", "v");
  g.dot(q.x, q.y, { r: S.mode === "draw" ? 14 : 11, fill: S.mode === "draw" ? "tile2" : "accent" });
}

// ---------- the graphs, in the panel: time across, drag to move through it
function plots(box) {
  const cv = $("plots"),
    r = cv.getBoundingClientRect();
  if (r.width < 40 || !shown.length) return;
  const dpr = Math.min(3, devicePixelRatio || 1),
    W = Math.round(r.width * dpr),
    H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, r.width, r.height);
  const now = motion ? values(t) : {};
  shown.forEach((k, i) => {
    const [name, color] = PLOTS[k];
    const data = (curves[k] ||= sample(k));
    const g = new Frame(c, box.C, { l: 44, t: 6 + i * 104, w: r.width - 54, h: 88 }, { x0: 0, x1: motion?.dur || 1, y0: data.lo, y1: data.hi });
    g.begin();
    g.grid({ labels: false, n: 9 });
    g.line(data.pts, { color, width: 2.5 });
    g.line([[t, data.lo], [t, data.hi]], { color: "muted", width: 1.5 });
    if (motion && Number.isFinite(now[k])) g.dot(t, now[k], { r: 5, fill: color });
    g.end();
    c.font = '11px "Space Mono", monospace';
    c.fillStyle = box.C.muted;
    c.textAlign = "right";
    for (const v of [data.lo, data.hi]) c.fillText(box.fmtNum(v, Math.abs(data.hi - data.lo) < 10 ? 1 : 0), 39, v === data.lo ? g.t + g.h - 1 : g.t + 9);
    g.text(name, 0, data.hi, { dx: -40, dy: 50, size: 14, color });
  });
  c.textAlign = "right";
  c.fillText(`t = ${box.fmtNum(motion?.dur || 0, 1)} s`, r.width - 10, r.height - 5);
}
function sample(k) {
  if (!motion) return { pts: [], lo: -1, hi: 1 };
  const pts = [];
  let lo = 0,
    hi = 0;
  for (let i = 0; i <= 240; i++) {
    const s = (i / 240) * motion.dur,
      v = values(s)[k];
    if (!Number.isFinite(v) || Math.abs(v) > 1e6) {
      pts.push(null);
      continue;
    }
    pts.push([s, v]);
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const m = Math.max(0.05, (hi - lo) * 0.08);
  return { pts, lo: lo - m, hi: hi + m };
}

// the whole motion in a few numbers
function summary({ fmtNum, t: tr }) {
  const el = $("sum");
  el.hidden = !motion;
  if (!motion) return;
  let v = 0,
    a = 0;
  for (let i = 1; i < 200; i++) {
    const q = kinematics(motion, (i / 200) * motion.dur);
    if (Number.isFinite(q.v)) v = Math.max(v, q.v);
    if (Number.isFinite(q.a)) a = Math.max(a, q.a);
  }
  const D = motion.dur,
    all = between(motion, 0, D),
    f = (x) => (Number.isFinite(x) ? fmtNum(x, 2) : "–");
  el.innerHTML = [["sm.time", `${f(D)} s`], ["sm.way", f(way.at(-1))], ["sm.shift", f(all.v * D)], ["sm.speed", f(way.at(-1) / D)], ["sm.mean", f(all.v)], ["sm.vmax", f(v)], ["sm.amax", f(a)]].map(([k, x]) => `<tr><td>${tr(k)}</td><td><b>${x}</b></td></tr>`).join("");
}
