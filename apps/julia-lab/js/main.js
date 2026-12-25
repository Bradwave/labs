// Julia Lab · main.js
// Two planes on one canvas, each with its own view: the Mandelbrot set, where c is chosen, and the Julia set of that c.
import { Frame, initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { orbit, period, cardioid } from "./model.js";
import { createRenderer } from "./render.js";

const schema = [
  { id: "cx", type: "slider", label: "p.cx", min: -2, max: 1, step: 0.0001, decimals: 4, default: -0.1226 },
  { id: "cy", type: "slider", label: "p.cy", min: -1.4, max: 1.4, step: 0.0001, decimals: 4, default: 0.7449 },
  { id: "deg", type: "seg", label: "p.deg", options: [2, 3, 4, 5].map((v) => ({ v, label: `f.${v}` })), default: 2 },
  { id: "steps", type: "slider", label: "p.steps", min: 20, max: 1000, step: 10, decimals: 0, default: 200 },
  { id: "look", type: "seg", label: "p.look", options: [{ v: 0, label: "k.bands" }, { v: 1, label: "k.stripes" }, { v: 2, label: "k.fade" }], default: 0 },
  { id: "view", type: "seg", label: "p.view", options: ["both", "m", "j"].map((v) => ({ v, label: `v.${v}` })), default: "both" },
  { id: "orbit", type: "toggle", label: "lg.orbit", default: true },
  { id: "axes", type: "toggle", label: "lg.axes", default: false },
];
const paint = createRenderer();
const HOME = { m: { x: -0.65, y: 0, r: 1.35 }, j: { x: 0, y: 0, r: 1.6 } };
const views = { m: { ...HOME.m }, j: { ...HOME.j } };
let z0 = [0, 0],
  angle = 0,
  grab = null,
  colors = null;

const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
const rgb = (css) => {
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
};

// where the two planes are, in px
function panes({ S, w, h }) {
  if (S.view !== "both") return [[S.view, 0, 0, w, h]];
  return w > h ? [["m", 0, 0, w / 2, h], ["j", w / 2, 0, w / 2, h]] : [["m", 0, 0, w, h / 2], ["j", 0, h / 2, w, h / 2]];
}
function frameOf(box, g, [id, l, t, w, h]) {
  const v = views[id],
    // the room taken by the buttons at the bottom is not counted when centring
    room = t + h >= box.h - 1 ? h - box.up : h,
    u = v.r / (Math.min(w, room) / 2);
  const f = new Frame(g.ctx, box.C, { l, t, w, h }, { x0: v.x - (w / 2) * u, x1: v.x + (w / 2) * u, y1: v.y + (room / 2) * u, y0: v.y - (h - room / 2) * u });
  return Object.assign(f, { id, u });
}
const under = (box, x, y) => panes(box).map((p) => frameOf(box, box.g, p)).find((f) => x >= f.l && x < f.l + f.w && y >= f.t && y < f.t + f.h);
function setC(box, x, y) {
  box.S.cx = Math.max(-2, Math.min(1, x));
  box.S.cy = Math.max(-1.4, Math.min(1.4, y));
  box.changed("cx");
}

initBox({
  slug: "julia-lab",
  name: "Julia Lab",
  strings: STRINGS,
  schema,
  plane: null,
  theme: () => (colors = null),
  extra: {
    m: { get: () => at(views.m, HOME.m), set: (s) => put(views.m, HOME.m, s) },
    j: { get: () => at(views.j, HOME.j), set: (s) => put(views.j, HOME.j, s) },
  },
  step(dt, box) {
    angle += dt * 0.25;
    [box.S.cx, box.S.cy] = cardioid(angle);
    box.sync();
  },
  drag(x, y, box, phase) {
    if (phase === "start") {
      const f = under(box, x, y);
      if (!f) return true;
      const c = [box.S.cx, box.S.cy],
        near = (p) => Math.hypot(f.X(p[0]) - x, f.Y(p[1]) - y) < 22;
      grab = { id: f.id, x, y, x0: x, y0: y, what: f.id === "m" ? (near(c) ? "c" : "pan") : near(z0) && box.S.orbit ? "z" : "pan" };
      return true;
    }
    if (!grab) return;
    const f = frameOf(box, box.g, panes(box).find((p) => p[0] === grab.id));
    if (phase === "move") {
      if (grab.what === "c") setC(box, f.ix(x), f.iy(y));
      else if (grab.what === "z") z0 = [f.ix(x), f.iy(y)];
      else {
        const v = views[grab.id];
        v.x -= (x - grab.x) * f.u;
        v.y += (y - grab.y) * f.u;
      }
      Object.assign(grab, { x, y });
      box.redraw();
      return;
    }
    // a tap chooses c on the left plane and the start of the orbit on the right one
    if (Math.hypot(x - grab.x0, y - grab.y0) < 5) {
      if (grab.id === "m") setC(box, f.ix(x), f.iy(y));
      else z0 = [f.ix(x), f.iy(y)];
    }
    grab = null;
    box.save();
    box.redraw();
  },
  wheel(f, x, y, box) {
    const p = under(box, x, y) || frameOf(box, box.g, panes(box)[0]),
      v = views[p.id],
      r = Math.max(4e-5, Math.min(4, v.r / f)),
      q = r / v.r,
      a = p.ix(x),
      b = p.iy(y);
    Object.assign(v, { x: a + (v.x - a) * q, y: b + (v.y - b) * q, r });
    box.save();
    box.redraw();
  },
  fit(box) {
    Object.assign(views.m, HOME.m);
    Object.assign(views.j, HOME.j);
    z0 = [0, 0];
    box.save();
  },
  readout({ S, t, fmtNum }) {
    const p = period([S.cx, S.cy], S.deg);
    return [
      ["c", `${fmtNum(S.cx, 4)} ${S.cy < 0 ? "−" : "+"} ${fmtNum(Math.abs(S.cy), 4)}i`],
      [t("r.julia"), t(p === 0 ? "r.dust" : "r.whole")],
      ...(p ? [[t("r.cycle"), p]] : []),
    ];
  },
  draw(g, box) {
    const { S, C, dpr } = box,
      c = [S.cx, S.cy];
    if (!colors) {
      // the set itself is dark in both themes
      const [dark, light] = [rgb(C.ink), rgb(C.surface)].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
      colors = { inside: dark, c1: rgb(C.accent), c2: light, c3: rgb(C.tile2) };
    }
    const list = panes(box);
    for (const p of list) {
      const f = frameOf(box, g, p);
      paint(g.ctx, { l: f.l, t: f.t, w: f.w, h: f.h, x0: f.x0, y1: f.y1, u: f.u, dpr }, { ...colors, c, deg: S.deg, steps: S.steps, look: S.look, turn: 0.1, julia: p[0] === "j" });
      g.ctx.save();
      g.ctx.beginPath();
      g.ctx.rect(f.l, f.t, f.w, f.h);
      g.ctx.clip();
      if (S.axes) f.grid({ n: 6 });
      if (p[0] === "j") {
        if (S.orbit) {
          const o = orbit(z0, c, S.deg, 80);
          f.line(o, { color: "surface", width: 4 });
          f.line(o, { color: "ink", width: 1.8 });
          o.forEach((q, i) => i && f.dot(...q, { r: 3.5, fill: "accent", width: 1.5 }));
          f.dot(...o[0], { r: 8, fill: "tile2" });
          f.text("z₀", ...o[0], { dx: 12, dy: -10, size: 14 });
        }
      } else {
        f.dot(...c, { r: 8, fill: "accent" });
        f.text("c", ...c, { dx: 12, dy: -10, size: 14 });
      }
      g.ctx.restore();
    }
    if (list.length > 1) {
      const [, l, t] = list[1];
      g.ctx.fillStyle = C.ink;
      l ? g.ctx.fillRect(l - 1.5, 0, 3, box.h) : g.ctx.fillRect(0, t - 1.5, box.w, 3);
    }
  },
});

function at(v, h) {
  return v.x === h.x && v.y === h.y && v.r === h.r ? "" : [v.x, v.y, v.r].map((n) => +n.toPrecision(8)).join(",");
}
function put(v, h, s) {
  const [x, y, r] = s.split(",").map(Number);
  Object.assign(v, h, s && [x, y, r].every(Number.isFinite) && r > 0 ? { x, y, r } : {});
}
