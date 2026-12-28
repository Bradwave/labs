// Torque Lab · scene-many.js
// From two particles to hundreds: a chain that folds, a triangle that does not, a rod, a disc. The particles move by F = ma;
// beside them a ghost moves by one formula, τ = Iα.
import { Cluster, STEP, M, R, L, pinOf, fullInertia } from "./cluster.js";
import { discOf, rodOf, chainOf, triangleOf, inertiaOf } from "../../kit/particles.js";
import { moved, sizeOf, centreMark, pinMark, knob, clamp, DEG } from "../../kit/figures.js";

const PER_N = 0.11;
let c = null,
  time = 0,
  cam = [0, 0],
  at = null, // the particle that is pushed; null: the one furthest to the right
  I0 = 0,
  ghost = null,
  last = { out: 0, inner: 0, size: 0 },
  table = null,
  shownRows = "";
export function shapeOf(shape, k, brace = true) {
  const s = shape === "disc" ? discOf(k, R) : shape === "rod" ? rodOf(2 * k, L) : shape === "chain" ? chainOf(k + 2, L) : triangleOf(R);
  return brace ? s : { pts: s.pts, links: s.links.filter((q) => q[2] !== "brace") };
}
const chosen = () => (at !== null && at < c.n ? at : c.x0.reduce((b, x, i) => (x > c.x0[b] + 1e-9 ? i : b), 0));
const pushing = (S) => S.mf > 0 && time < S.mt - 1e-9;
function pushes(S) {
  if (!pushing(S)) return [];
  const a = c.angle() + S.ma * DEG;
  return [{ i: chosen(), fx: S.mf * Math.cos(a), fy: S.mf * Math.sin(a) }];
}
const w0Of = (soft) => 300 * Math.pow(0.035, soft);

export const extra = {
  get: () => (at === null ? "" : String(at)),
  set: (s) => (at = /^\d+$/.test(s) ? +s : null),
};

export default {
  id: "many",
  icon: '<path d="M12 4L4 18h16zM8 11h8l-4 7z"/><circle class="f" cx="12" cy="4" r="1.800"/><circle class="f" cx="4" cy="18" r="1.800"/><circle class="f" cx="20" cy="18" r="1.800"/>',
  auto: false,
  plane: { x0: -2.1, x1: 2.1, y0: -1.5, y1: 1.5 },
  schema: [
    { id: "mshape", type: "seg", label: "p.shape", options: ["chain", "tri", "rod", "disc"].map((v) => ({ v, label: `sh.${v}` })), default: "disc" },
    { id: "mk", type: "stepper", label: "p.many", min: 1, max: 8, step: 1, decimals: 0, default: 3, showWhen: (s) => s.mshape !== "tri" },
    { id: "mpin", type: "seg", label: "p.pin", options: ["free", "mid", "end"].map((v) => ({ v, label: `pin.${v}` })), default: "free" },
    { id: "mf", type: "slider", label: "p.push", unit: "N", min: 0, max: 10, step: 0.1, decimals: 1, default: 4, color: "force" },
    { id: "ma", type: "dial", turn: true, label: "p.dir", unit: "°", min: -180, max: 180, step: 5, decimals: 0, default: 90 },
    { id: "mt", type: "slider", label: "p.lasts", unit: "s", min: 0.1, max: 6, step: 0.1, decimals: 1, default: 1 },
    { id: "msoft", type: "slider", label: "p.soft", min: 0, max: 1, step: 0.05, decimals: 2, default: 0, live: true },
    { id: "mbrace", type: "toggle", label: "p.brace", hint: "p.braceH", default: true, fresh: true, showWhen: (s) => s.mshape === "rod" || s.mshape === "disc" },
    { id: "mP", type: "toggle", label: "lg.push", default: true },
    { id: "mT", type: "toggle", label: "lg.links", default: true },
    { id: "mV", type: "toggle", label: "lg.vel", default: false },
    { id: "mA", type: "toggle", label: "lg.acc", default: false },
    { id: "mG", type: "toggle", label: "lg.ghost", default: true },
  ],
  legend: [
    { key: "mP", color: "force" },
    { key: "mT", color: "f-link" },
    { key: "mG", color: "muted" },
    { key: "mV", color: "vel" },
    { key: "mA", color: "acc" },
  ],
  presets: [
    { label: "pre.folds", set: "mshape=chain&mk=3&mt=6&mf=2&mG=0" },
    { label: "pre.stiff", set: "mshape=tri&mt=1" },
    { label: "pre.crowd", set: "mshape=disc&mk=8&mf=5" },
    { label: "pre.lever", set: "mshape=rod&mk=6&mpin=end&mf=3&mt=0.8" },
    { label: "pre.jelly", set: "mshape=rod&mk=5&msoft=0.9&mpin=mid&mf=3&mt=0.4&mG=1" },
  ],
  note: "n.many",
  reset(S) {
    const s = shapeOf(S.mshape, S.mk, S.mbrace);
    c = new Cluster(s, Array(s.pts.length).fill(M / s.pts.length), { w0: w0Of(S.msoft), damp: S.msoft > 0.3 ? 0.06 : 0.25 });
    const p = pinOf(S.mshape, S.mpin);
    if (p) c.setPin(...p);
    time = 0;
    cam = [0, 0];
    I0 = c.sums().I;
    const [gx, gy] = c.ref();
    ghost = { x: gx, y: gy, vx: 0, vy: 0, a: 0, w: 0 };
    c.forces(pushes(S));
    last = c.torques(pushes(S));
  },
  change(id, S) {
    if (id === "msoft") c.setStiffness(w0Of(S.msoft), S.msoft > 0.3 ? 0.06 : 0.25);
  },
  time: () => time,
  step(dt, S) {
    const n = Math.max(1, Math.round(dt / STEP)),
      h = dt / n,
      i = chosen(),
      ref0 = c.pin || [c.x0.reduce((a, b) => a + b, 0) / c.n, c.y0.reduce((a, b) => a + b, 0) / c.n],
      arm = [c.x0[i] - ref0[0], c.y0[i] - ref0[1]],
      fx = S.mf * Math.cos(S.ma * DEG),
      fy = S.mf * Math.sin(S.ma * DEG),
      tau = arm[0] * fy - arm[1] * fx;
    for (let k = 0; k < n; k++) {
      const on = pushing(S),
        ext = pushes(S);
      c.step(h, ext);
      if (on) {
        ghost.w += (tau / I0) * h;
        if (!c.pin) {
          const [a, b] = [Math.cos(ghost.a), Math.sin(ghost.a)];
          ghost.vx += ((fx * a - fy * b) / M) * h;
          ghost.vy += ((fx * b + fy * a) / M) * h;
        }
      }
      ghost.a += ghost.w * h;
      ghost.x += ghost.vx * h;
      ghost.y += ghost.vy * h;
      time += h;
    }
    const ext = pushes(S);
    c.forces(ext);
    last = c.torques(ext);
    if (!c.pin) {
      const m = c.centre();
      cam[0] += m.x - cam[0] - clamp(m.x - cam[0], -0.6, 0.6);
      cam[1] += m.y - cam[1] - clamp(m.y - cam[1], -0.3, 0.3);
    }
  },
  log() {
    const { w } = c.sums();
    return { w, wf: ghost.w, tau: last.out, inner: last.inner };
  },
  readout(S, { fmtNum }) {
    const { I, w } = c.sums();
    return [
      ["t", fmtNum(time, 2, "s"), true],
      ["N", String(c.n), true],
      ["\\omega", fmtNum(w, 2, "rad/s")],
      ["\\Sigma mr²", fmtNum(I, 3, "kg·m²")],
    ];
  },
  handles(S) {
    const i = chosen(),
      a = c.angle() + S.ma * DEG,
      x = c.x[i] - cam[0],
      y = c.y[i] - cam[1],
      out = [];
    if (S.mP && time < S.mt) out.push({ id: "tip", x: x + S.mf * PER_N * Math.cos(a), y: y + S.mf * PER_N * Math.sin(a), r: 12 });
    if (time === 0) out.push({ id: "tail", x, y, r: 14 });
    return out;
  },
  move(id, x, y, S, box) {
    x += cam[0];
    y += cam[1];
    if (id === "tail") {
      let best = 0;
      for (let i = 1; i < c.n; i++) if (Math.hypot(c.x[i] - x, c.y[i] - y) < Math.hypot(c.x[best] - x, c.y[best] - y)) best = i;
      at = best;
    } else {
      const i = chosen(),
        a = (Math.atan2(y - c.y[i], x - c.x[i]) - c.angle()) / DEG;
      S.mf = Math.round(clamp(Math.hypot(x - c.x[i], y - c.y[i]) / PER_N, 0, 10) * 10) / 10;
      S.ma = Math.round((((a + 540) % 360) - 180) / 5) * 5;
    }
    c.forces(pushes(S));
    last = c.torques(pushes(S));
    box.sync();
  },
  draw(g, S, box) {
    const f = moved(g, ...cam),
      z = sizeOf(box),
      { ctx, C } = f,
      open = !box.veil;
    f.grid({ axes: false, labels: false, dx: 0.5, dy: 0.5 });
    // the ghost: the outline of the full body, moved by the formula
    if (S.mG && S.mshape !== "chain" && (open || time === 0)) {
      const [ca, sa] = [Math.cos(ghost.a), Math.sin(ghost.a)],
        [rx, ry] = c.pin || [c.x0.reduce((a, b) => a + b, 0) / c.n, c.y0.reduce((a, b) => a + b, 0) / c.n],
        put = ([x, y]) => [ghost.x + (x - rx) * ca - (y - ry) * sa, ghost.y + (x - rx) * sa + (y - ry) * ca],
        q = Math.min(L / (2 * S.mk), 0.5) / 2 + 0.05,
        shape = S.mshape === "disc" ? Array.from({ length: 72 }, (_, i) => [R * Math.cos((i * 5 * Math.PI) / 180), R * Math.sin((i * 5 * Math.PI) / 180)]) : S.mshape === "rod" ? [[-R, -q], [R, -q], [R, q], [-R, q]] : triangleOf(R * 1.12).pts;
      f.line(shape.map(put), { close: true, color: "muted", width: 2, dash: [7, 5], fill: "tile2", alpha: 0.28 });
      f.line(shape.map(put), { close: true, color: "muted", width: 2, dash: [7, 5] });
    }
    // links: how hard each one pulls or pushes
    const top = Math.max(0.25, S.mf * 0.5);
    for (const { i, j, pull } of c.links) {
      const s = open && S.mT ? clamp(pull / top, -1, 1) : 0,
        strong = Math.sqrt(Math.abs(s));
      ctx.beginPath();
      ctx.moveTo(f.X(c.x[i]), f.Y(c.y[i]));
      ctx.lineTo(f.X(c.x[j]), f.Y(c.y[j]));
      ctx.strokeStyle = strong > 0.08 ? f.color(s > 0 ? "f-link" : "pos") : C.muted;
      ctx.globalAlpha = 0.35 + 0.65 * strong;
      ctx.lineWidth = 1.2 + 4 * strong;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const r = clamp(15 / Math.sqrt(c.n / 5), 3.2, 14) * z,
      hot = chosen();
    for (let i = 0; i < c.n; i++) f.dot(c.x[i], c.y[i], { r: i === hot ? Math.max(r, 5) * 1.25 : r, fill: i === hot ? "force" : "tile2", width: c.n > 90 ? 1.2 : 2 });
    if (open && S.mV) for (let i = 0; i < c.n; i++) f.vec(c.x[i], c.y[i], c.vx[i], c.vy[i], { k: 0.16 * f.sx, color: "vel", width: 2, head: 7 });
    if (open && S.mA) for (let i = 0; i < c.n; i++) f.vec(c.x[i], c.y[i], c.ax[i], c.ay[i], { k: 0.05 * f.sx, color: "acc", width: 2, head: 7 });
    if (c.pin) pinMark(f, ...c.pin, 8 * z);
    else {
      const m = c.centre();
      centreMark(f, m.x, m.y, 7 * z);
    }
    if (S.mP && pushing(S)) {
      const a = c.angle() + S.ma * DEG,
        d = [S.mf * Math.cos(a), S.mf * Math.sin(a)];
      f.vec(c.x[hot], c.y[hot], ...d, { k: PER_N * f.sx, color: "force", width: 4, head: 14, label: "F" });
      if (!box.mini) knob(f, c.x[hot] + d[0] * PER_N, c.y[hot] + d[1] * PER_N, box.hot === "tip");
    }
    if (!box.mini && table?.offsetParent) fill(S, box);
  },
  page(root) {
    const h = Object.assign(document.createElement("h3"), { className: "grp" });
    h.dataset.i18n = "bk.h";
    const n = Object.assign(document.createElement("p"), { className: "note" });
    n.dataset.i18n = "bk.note";
    table = Object.assign(document.createElement("table"), { className: "ptable book" });
    const h2 = Object.assign(document.createElement("h3"), { className: "grp" });
    h2.dataset.i18n = "cv.h";
    const cv = Object.assign(document.createElement("canvas"), { className: "boxchart", id: "g-conv" });
    cv.setAttribute("role", "img");
    cv.dataset.i18nAria = "cv.h";
    const n2 = Object.assign(document.createElement("p"), { className: "note" });
    n2.dataset.i18n = "cv.note";
    root.append(h, table, n, h2, cv, n2);
    return () => (shownRows = "");
  },
  charts: {
    "g-conv": {
      range({ S, t }) {
        if (S.mshape !== "disc" && S.mshape !== "rod") return null;
        const full = fullInertia(S.mshape, S.mpin);
        return { x0: 0.5, x1: 8.5, y0: 0, y1: full * 1.35, dx: 1, labelX: t("cv.x"), labelY: "\\Sigma mr² (kg·m²)" };
      },
      draw(f, { S, C, fmtNum }) {
        const full = fullInertia(S.mshape, S.mpin),
          p = pinOf(S.mshape, S.mpin) || [0, 0];
        f.line([[0, full], [9, full]], { color: "accent", dash: [6, 4], width: 2 });
        f.text({ disc: { free: "½MR²", mid: "½MR²", end: "3/2 MR²" }, rod: { free: "ML²/12", mid: "ML²/12", end: "ML²/3" } }[S.mshape][S.mpin], 8.4, full, { dy: -7, align: "right", color: "accent" });
        for (let k = 1; k <= 8; k++) {
          const v = inertiaOf(shapeOf(S.mshape, k).pts, M, ...p);
          f.line([[k, 0], [k, v]], { color: "muted", width: 1.5 });
          f.dot(k, v, { r: k === S.mk ? 7 : 4.5, fill: k === S.mk ? "accent" : "tile2" });
        }
      },
      pick(x, y, box) {
        const k = clamp(Math.round(x), 1, 8);
        if (k === box.S.mk) return;
        box.S.mk = k;
        box.changed("mk");
      },
    },
  },
  graphs: [
    { id: "w", title: "g.w", unit: "\\omega (rad/s)", lines: [{ key: "w", color: "vel", label: "ΣF = ma" }, { key: "wf", color: "ink", dash: [6, 4], label: "\\tau = I\\alpha" }] },
    { id: "tau", title: "g.tau", unit: "\\tau (N·m)", height: 120, lines: [{ key: "tau", color: "force", label: "g.ext" }, { key: "inner", color: "f-link", label: "g.int" }] },
  ],
  questions: [
    { id: "chain", set: "mshape=chain&mk=3&mf=2&mt=6&mG=0", kind: "choice", text: "q.chain", options: ["q.chain.a", "q.chain.b"], right: 1, why: "y.chain", until: 1.9 },
    { id: "inner", set: "mshape=disc&mk=5&mf=5&mt=2&mpin=mid&mG=0", kind: "choice", text: "q.inner", options: ["q.inner.a", "q.inner.b", "q.inner.c"], right: 2, why: "y.inner", until: 1.6 },
    { id: "after", set: "mshape=disc&mk=4&mf=4&mt=1.5&mpin=mid", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 4, y0: 0, y1: 10 }), from: () => 0, text: "q.off2", why: "y.off", until: 4 },
  ],
  asks: [{ id: "w", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 4, y0: -12, y1: 12 }), text: "ask.w", until: 4 }],
};

function fill(S, { t, fmtNum }) {
  const { I, w } = c.sums(),
    rows = [
      ["bk.links", String(c.links.length)],
      ["bk.size", fmtNum(last.size, 1, "N·m")],
      ["bk.inner", fmtNum(Math.abs(last.inner) < 5e-4 ? 0 : last.inner, 3, "N·m")],
      ["bk.out", fmtNum(last.out, 3, "N·m")],
      ["bk.I", fmtNum(I, 3, "kg·m²")],
      ["bk.a", fmtNum(last.out / I, 3, "rad/s²")],
    ],
    html = rows.map(([k, v], i) => `<tr${i === 2 ? ' class="cur"' : ""}><td>${t(k)}</td><td><b>${v}</b></td></tr>`).join("");
  if (html !== shownRows) table.innerHTML = shownRows = html;
}
