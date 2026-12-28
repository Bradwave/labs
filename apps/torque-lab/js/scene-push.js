// Torque Lab · scene-push.js
// A plate that turns about a pin, seen from above, and a force: where it is applied, which way it points, its lever arm.
import { torqueOf, plateInertia } from "./bench.js";
import { sizeOf, centreMark, pinMark, knob, clamp, DEG } from "../../kit/figures.js";

const PER_N = 0.075,
  MASS = 3;
const size = (S) => (S.ushape === "door" ? [1.6, 0.09] : [1.6, 0.9]);
let time = 0,
  th = 0,
  w = 0;
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const hinge = (S) => [S.hx, S.ushape === "door" ? 0 : S.hy];
const point = (S) => [S.ux, S.ushape === "door" ? 0 : S.uy];
const force = (S) => [S.uf * Math.cos(S.ua * DEG), S.uf * Math.sin(S.ua * DEG)];
/** From the plate to the bench: the pin does not move. */
const world = (S, p) => {
  const h = hinge(S),
    q = rot([p[0] - h[0], p[1] - h[1]], th);
  return [h[0] + q[0], h[1] + q[1]];
};
const plate = (S, x, y) => {
  const h = hinge(S),
    q = rot([x - h[0], y - h[1]], -th);
  return [h[0] + q[0], h[1] + q[1]];
};
const on = (S) => S.uon && S.uf > 0 && time < S.ut - 1e-9;
const inertia = (S) => plateInertia(MASS, ...size(S), hinge(S));
const now = (S) => torqueOf(point(S), force(S), hinge(S));
const round = (v, d = 0.01) => Math.round(v / d) * d;
function putPoint(S, x, y) {
  const [a, b] = size(S);
  S.ux = round(clamp(x, -a / 2, a / 2));
  if (S.ushape !== "door") S.uy = round(clamp(y, -b / 2, b / 2));
}

export default {
  id: "push",
  icon: '<rect x="3" y="8" width="18" height="8"/><circle class="f" cx="6" cy="12" r="1.700"/><path d="M17 23v-6M14.500 19.500L17 17l2.500 2.500"/>',
  auto: false,
  plane: { x0: -1.6, x1: 1.6, y0: -1.25, y1: 1.25 },
  schema: [
    { id: "ushape", type: "seg", label: "p.body", options: ["plate", "door"].map((v) => ({ v, label: `sh.${v}` })), default: "plate" },
    { id: "uf", type: "slider", label: "p.force", unit: "N", min: 0, max: 10, step: 0.1, decimals: 1, default: 6, color: "force", live: true },
    { id: "ua", type: "dial", turn: true, label: "p.dirP", unit: "°", min: -180, max: 180, step: 1, decimals: 0, default: 75, live: true },
    {
      id: "upad", type: "pad", x: "ux", y: "uy", label: "p.point", height: 130, equal: true, room: { x0: -0.9, x1: 0.9, y0: -0.55, y1: 0.55 },
      draw(p, S) {
        const [a, b] = size(S);
        p.line([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2], [-a / 2, -b / 2]], "ink", 2);
        const q = point(S),
          d = force(S);
        p.line([[q[0] - d[0], q[1] - d[1]], [q[0] + d[0], q[1] + d[1]]], "force", 1.5);
      },
    },
    { id: "ux", within: "upad", type: "slider", label: "p.x", unit: "m", min: -0.8, max: 0.8, step: 0.01, decimals: 2, default: 0.55, live: true },
    { id: "uy", within: "upad", type: "slider", label: "p.y", unit: "m", min: -0.45, max: 0.45, step: 0.01, decimals: 2, default: -0.15, live: true },
    { id: "ulock", type: "toggle", label: "p.lock", hint: "p.lockH", default: false, showWhen: (s) => s.ushape === "plate" },
    { id: "ut", type: "slider", label: "p.lasts", unit: "s", min: 0.2, max: 10, step: 0.1, decimals: 1, default: 10, level: "more" },
    { id: "hx", type: "slider", label: "p.hx", unit: "m", min: -0.8, max: 0.8, step: 0.05, decimals: 2, default: -0.7, level: "more" },
    { id: "hy", type: "slider", label: "p.hy", unit: "m", min: -0.45, max: 0.45, step: 0.05, decimals: 2, default: 0, level: "more", showWhen: (s) => s.ushape === "plate" },
    { id: "uon", type: "toggle", label: "lg.pushOn", default: true },
    { id: "uL", type: "toggle", label: "lg.arm", default: true },
    { id: "uC", type: "toggle", label: "lg.comp", default: false },
    { id: "uT", type: "toggle", label: "lg.tau", default: true },
  ],
  legend: [
    { key: "uon", color: "force" },
    { key: "uL", color: "accent" },
    { key: "uC", color: "f-link" },
    { key: "uT", color: "force" },
  ],
  presets: [
    { label: "pre.handle", set: "ushape=door&ux=0.72&ua=90&uf=3" },
    { label: "pre.near", set: "ushape=door&ux=-0.5&ua=90&uf=9" },
    { label: "pre.hinge", set: "ushape=door&ux=0.72&ua=180&uf=9" },
    { label: "pre.slide", set: "ulock=1&uL=1&ua=60&ux=0.4&uy=-0.2" },
    { label: "pre.flick", set: "ut=0.6&uf=8" },
  ],
  note: "n.push",
  reset() {
    time = th = w = 0;
  },
  change(id, S) {
    if (id === "hx" || id === "hy") th = 0;
  },
  time: () => time,
  step(dt, S) {
    const n = 8,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      if (on(S)) w += (now(S).tau / inertia(S)) * h;
      th += w * h;
      time += h;
    }
  },
  over: () => Math.abs(w) > 60,
  log: (S) => {
    const tau = on(S) ? now(S).tau : 0;
    return { tau, w, al: tau / inertia(S) };
  },
  readout(S, { fmtNum }) {
    const q = now(S);
    return [
      ["F", fmtNum(S.uf, 1, "N"), true],
      ["b", fmtNum(q.arm, 2, "m")],
      ["\\tau", fmtNum(on(S) ? q.tau : 0, 2, "N·m")],
      ["\\alpha", fmtNum(on(S) ? q.tau / inertia(S) : 0, 2, "rad/s²")],
      ["\\omega", fmtNum(w, 2, "rad/s")],
    ];
  },
  handles(S) {
    const p = world(S, point(S)),
      d = rot(force(S), th),
      h = hinge(S),
      out = [{ id: "tip", x: p[0] + d[0] * PER_N, y: p[1] + d[1] * PER_N, r: 13 }, { id: "tail", x: p[0], y: p[1], r: 13 }];
    if (time === 0) out.push({ id: "pin", x: h[0], y: h[1], r: 13 });
    return out;
  },
  move(id, x, y, S, box) {
    if (id === "pin") {
      const [a, b] = size(S);
      S.hx = round(clamp(x, -a / 2, a / 2), 0.05);
      if (S.ushape !== "door") S.hy = round(clamp(y, -b / 2, b / 2), 0.05);
    } else if (id === "tail") {
      let p = plate(S, x, y);
      if (S.ulock && S.ushape === "plate") {
        // only along the line of the force
        const [ux, uy] = [Math.cos(S.ua * DEG), Math.sin(S.ua * DEG)],
          q = point(S),
          [a, b] = size(S);
        let s = (p[0] - q[0]) * ux + (p[1] - q[1]) * uy;
        for (const [v, u, m] of [[q[0], ux, a / 2], [q[1], uy, b / 2]]) if (Math.abs(u) > 1e-6) s = clamp(s, Math.min((-m - v) / u, (m - v) / u), Math.max((-m - v) / u, (m - v) / u));
        S.ux = q[0] + s * ux; // not rounded: on the line exactly
        S.uy = q[1] + s * uy;
      } else putPoint(S, ...p);
    } else {
      const p = world(S, point(S)),
        d = rot([x - p[0], y - p[1]], -th);
      S.uf = round(clamp(Math.hypot(...d) / PER_N, 0, 10), 0.1);
      if (S.uf > 0) S.ua = Math.round(Math.atan2(d[1], d[0]) / DEG);
    }
    box.sync();
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      [a, b] = size(S),
      { ctx } = g,
      h = hinge(S),
      p = world(S, point(S)),
      d = rot(force(S), th),
      q = now(S),
      foot = world(S, q.foot),
      open = !box.veil;
    g.grid({ axes: false, labels: false, dx: 0.25, dy: 0.25 });
    g.line([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]].map((v) => world(S, v)), { close: true, fill: "tile2", width: 2.5 });
    if (S.ushape === "plate")
      for (const x of [-0.6, -0.2, 0.2, 0.6]) for (const y of [-0.3, 0, 0.3]) g.dot(...world(S, [x, y]), { r: 2.2 * z, fill: "ink", stroke: null });
    else g.dot(...world(S, [0.72, 0.02]), { r: 6 * z, fill: "surface" });
    centreMark(g, ...world(S, [0, 0]), 6 * z);
    const live = S.uf > 0;
    if (live && (S.uL || S.ulock)) {
      // the line the force lies on, and its distance from the pin
      const l = Math.hypot(...d) || 1,
        u = [d[0] / l, d[1] / l];
      g.line([[p[0] - u[0] * 5, p[1] - u[1] * 5], [p[0] + u[0] * 5, p[1] + u[1] * 5]], { color: "force", width: 1.5, dash: [8, 6], alpha: on(S) ? 0.9 : 0.4 });
      if (S.uL && open) {
        g.line([h, foot], { color: "accent", width: 4 });
        if (q.arm > 0.04) {
          const k = 0.045,
            n = [(h[0] - foot[0]) / q.arm, (h[1] - foot[1]) / q.arm];
          g.line([[foot[0] + n[0] * k, foot[1] + n[1] * k], [foot[0] + n[0] * k + u[0] * k, foot[1] + n[1] * k + u[1] * k], [foot[0] + u[0] * k, foot[1] + u[1] * k]], { color: "accent", width: 1.5 });
          g.text("b", (h[0] + foot[0]) / 2, (h[1] + foot[1]) / 2, { dx: 8, dy: -8, color: "accent", size: 14 });
        } else g.dot(...h, { r: 14 * z, fill: null, stroke: "accent", width: 2 });
      }
    }
    if (live && S.uC && open) {
      const r = [p[0] - h[0], p[1] - h[1]],
        l = Math.hypot(...r) || 1,
        e = [r[0] / l, r[1] / l],
        fr = d[0] * e[0] + d[1] * e[1],
        ft = -d[0] * e[1] + d[1] * e[0];
      g.line([h, p], { color: "ink", width: 1.5, dash: [3, 4] });
      g.vec(...p, e[0] * fr, e[1] * fr, { k: PER_N * g.sx, color: "f-link", dash: [4, 3], label: "F_∥" });
      g.vec(...p, -e[1] * ft, e[0] * ft, { k: PER_N * g.sx, color: "f-link", dash: [4, 3], label: "F_⊥" });
    }
    if (live) {
      g.vec(...p, ...d, { k: PER_N * g.sx, color: "force", width: 4.5, head: 16, label: "F", alpha: on(S) ? 1 : 0.35, size: 14 });
      if (!box.mini) {
        knob(g, p[0] + d[0] * PER_N, p[1] + d[1] * PER_N, box.hot === "tip");
        g.dot(...p, { r: box.hot === "tail" ? 9 : 6.5, fill: "force" });
      }
    }
    pinMark(g, ...h, 9 * z, box.hot === "pin");
    if (S.uT && open && on(S) && Math.abs(q.tau) > 0.02) g.turn(...h, 40 * z, th - 0.6 * Math.sign(q.tau), clamp(q.tau / 3.4, -4.6, 4.6), { color: "force", width: 4.5, head: 15, label: "\\tau", size: 15 });
    if (open && Math.abs(w) > 0.05) g.turn(...h, 62 * z, th + 2.6, clamp(w / 6, -4.6, 4.6), { color: "vel", width: 3.5, head: 13, label: "\\omega", size: 15 });
  },
  charts: {
    "g-phi": {
      range({ S, t }) {
        const r = now(S).r;
        return S.uf > 0 && r > 0.01 ? { x0: -180, x1: 180, y0: -r * S.uf * 1.15, y1: r * S.uf * 1.15, dx: 90, labelX: "φ (°)", labelY: "\\tau (N·m)" } : null;
      },
      draw(f, { S }) {
        const q = now(S);
        f.line([[-180, 0], [180, 0]], { width: 1.2 });
        f.curve((a) => q.r * S.uf * Math.sin(a * DEG), { color: "force", width: 3 });
        f.line([[q.phi / DEG, 0], [q.phi / DEG, q.tau]], { color: "muted", dash: [4, 4], width: 1.5 });
        f.dot(q.phi / DEG, q.tau, { r: 6, fill: "tile2" });
      },
      pick(x, y, box) {
        const { S } = box,
          q = now(S);
        let a = S.ua + (x - q.phi / DEG);
        a = ((((Math.round(a) + 180) % 360) + 360) % 360) - 180;
        S.ua = a;
        box.changed("ua");
      },
    },
  },
  page(root) {
    const h = Object.assign(document.createElement("h3"), { className: "grp" }),
      cv = Object.assign(document.createElement("canvas"), { className: "boxchart", id: "g-phi" }),
      n = Object.assign(document.createElement("p"), { className: "note" });
    h.dataset.i18n = "ph.h";
    cv.setAttribute("role", "img");
    cv.dataset.i18nAria = "ph.h";
    n.dataset.i18n = "ph.note";
    root.append(h, cv, n);
  },
  graphs: [
    { id: "w", title: "g.w", unit: "\\omega (rad/s)", lines: [{ key: "w", color: "vel", label: "\\omega" }] },
    { id: "tau", title: "g.tauA", unit: "", height: 130, area: "tau", lines: [{ key: "tau", color: "force", label: "\\tau (N·m)" }, { key: "al", color: "acc", dash: [6, 4], label: "\\alpha (rad/s²)" }] },
  ],
  questions: [
    { id: "hinge", set: "ushape=door&ux=0.72&ua=180&uf=10&uL=0", kind: "choice", text: "q.hinge", options: ["q.hinge.a", "q.hinge.b", "q.hinge.c"], right: 2, why: "y.hinge", until: 1.6, go: (S) => (S.uL = true) },
    { id: "slide", set: "ua=60&ux=0.5&uy=0.17&uf=6&uL=0&ulock=1", kind: "choice", text: "q.slide", options: ["q.more", "q.less", "q.equal"], right: 2, why: "y.slide", until: 1.5, go: (S) => ((S.uL = true), (S.ux = 0.3), (S.uy = 0.17 - 0.2 * Math.tan(60 * DEG))) },
    { id: "off", set: "ushape=door&ux=0.72&ua=90&uf=2&ut=1.5", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 4, y0: 0, y1: 4 }), from: () => 0, text: "q.off3", why: "y.off", until: 4 },
    { id: "way", set: "ushape=door&hx=0&ux=-0.6&ua=90&uf=3", kind: "choice", text: "q.way", options: ["q.ccw", "q.cw", "q.none"], right: 1, why: "y.way", until: 1.4 },
  ],
  asks: [
    { id: "w", kind: "sketch", key: "w", color: "vel", label: "\\omega (rad/s)", range: () => ({ x1: 3, y0: -10, y1: 10 }), text: "ask.w", until: 3 },
    { id: "way", kind: "choice", options: ["q.ccw", "q.cw", "q.none"], right: (S) => ((q) => (Math.abs(q) < 0.03 ? 2 : q > 0 ? 0 : 1))(now(S).tau), text: "ask.way", until: 1.6 },
  ],
};
