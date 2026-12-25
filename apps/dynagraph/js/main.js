// Dynagraph · main.js
import { Frame, initBox } from "../../kit/box.js";
import { compile, EXPR_STRINGS } from "../../kit/expr.js";
import STRINGS from "./strings.js";
import { stretch, linear, focus, fixedPoints } from "./model.js";

const START = { f: "x + 1", g: "x²/2", h: "sin x" };
const src = { ...START };
const fn = {}; // f, g, h as functions of a number
const bad = {};
function use(k, text) {
  src[k] = text;
  try {
    const e = compile(text, ["x"]);
    if (e.names.length) throw Object.assign(new Error("name"), { code: "name", name: e.names[0] });
    fn[k] = (x) => e.f({ x });
    bad[k] = null;
  } catch (e) {
    fn[k] = () => NaN;
    bad[k] = e;
  }
}
Object.keys(START).forEach((k) => use(k, START[k]));

const schema = [
  { id: "x", type: "slider", label: "p.x", min: -8, max: 8, step: 0.05, decimals: 2, default: 1 },
  { id: "x2", type: "slider", label: "p.x2", min: -8, max: 8, step: 0.05, decimals: 2, default: 2, showWhen: (s) => s.g && !s.link },
  { id: "g", type: "toggle", label: "p.g", default: false },
  { id: "link", type: "toggle", label: "p.link", default: true, showWhen: (s) => s.g },
  { id: "h", type: "seg", label: "p.h", options: ["no", "f", "g"].map((v) => ({ v, label: `h.${v}` })), default: "no" },
  { id: "every", type: "slider", label: "p.every", min: 0.25, max: 2, step: 0.25, decimals: 2, default: 0.5, level: "more" },
  { id: "all", type: "toggle", label: "lg.all", default: false },
  { id: "trace", type: "toggle", label: "lg.trace", default: true },
  { id: "cart", type: "toggle", label: "lg.cart", default: false },
];
const view = { x: 0, u: 46 }; // centre of the axes, px per unit
let trail = [],
  dir = 1,
  grabbed = null;
const inputs = (S) => [["f", S.x], ...(S.g ? [["g", S.link ? S.x : S.x2]] : [])];
const color = { f: "accent", g: "force", h: "vel" };

initBox({
  slug: "dynagraph",
  name: "Dynagraph",
  strings: { it: { ...EXPR_STRINGS.it, ...STRINGS.it }, en: { ...EXPR_STRINGS.en, ...STRINGS.en } },
  schema,
  plane: null,
  extra: Object.fromEntries(Object.keys(START).map((k) => [`${k}x`, { get: () => (src[k] === START[k] ? "" : src[k]), set: (s) => use(k, s || START[k]) }])),
  init(box) {
    for (const k of Object.keys(START))
      document.getElementById(`in-${k}`).addEventListener("input", (e) => {
        use(k, e.target.value);
        trail = [];
        box.changed(k);
      });
  },
  change: (id) => (["x", "x2", "trace", "all"].includes(id) ? 0 : (trail = [])),
  sync({ S, t }) {
    for (const k of Object.keys(START)) {
      const el = document.getElementById(`in-${k}`),
        e = bad[k];
      if (document.activeElement !== el && el.value !== src[k]) el.value = src[k];
      el.toggleAttribute("aria-invalid", !!e);
      document.getElementById(`er-${k}`).textContent = !e ? "" : e.code === "name" ? t("e.name", { n: e.name }) : t(`ex.${e.code}`);
      el.closest(".fx").classList.toggle("off", k === "g" ? !S.g && S.h !== "g" : k === "h" && S.h === "no");
    }
    const { f } = fn,
      line = linear(f);
    const fix = fixedPoints(f).slice(0, 4).map((v) => +v.toFixed(2));
    document.getElementById("facts").textContent = bad.f ? "" : line ? (line.a === 1 ? t(line.b ? "n.shift" : "n.same", { b: line.b }) : t(line.a === 0 ? "n.flat" : "n.line", { a: line.a, b: line.b })) : fix.length ? t("n.fix", { p: fix.join("; ").replace(/-/g, "−") }) : t("n.nofix");
  },
  step(dt, box) {
    const { S } = box,
      lim = Math.min(8, (box.w / 2 / view.u) * 0.9);
    let x = S.x + dir * dt * 1.6;
    if (Math.abs(x) > lim) dir = -Math.sign(x);
    S.x = Math.max(-8, Math.min(8, x));
    box.sync();
  },
  handles(box) {
    const r = rows(box);
    return inputs(box.S).map(([k, x]) => ({ id: k, px: X(box, x), py: r[0], r: 12 }));
  },
  move(id, x, y, box) {
    const v = Math.max(-8, Math.min(8, Math.round((view.x + (x - box.w / 2) / view.u) * 20) / 20));
    box.play(false);
    box.S[id === "g" && !box.S.link ? "x2" : "x"] = v;
    box.sync();
  },
  drag(x, y, box, phase) {
    if (phase === "start") grabbed = x;
    else if (phase === "move") {
      view.x -= (x - grabbed) / view.u;
      grabbed = x;
    }
    return true;
  },
  wheel(f, x, y, box) {
    const at = view.x + (x - box.w / 2) / view.u,
      u = Math.max(6, Math.min(400, view.u * f));
    view.x = at + ((view.x - at) * view.u) / u;
    view.u = u;
    box.redraw();
  },
  fit: () => Object.assign(view, { x: 0, u: 46 }),
  readout({ S, fmtNum, t }) {
    const n = (v) => (Number.isFinite(v) ? fmtNum(v, 2) : t("r.none"));
    const out = inputs(S).flatMap(([k, x]) => [[`${k}(${n(x)})`, n(fn[k](x))]]);
    if (S.h !== "no") out.push([`h(${S.h}(x))`, n(fn.h(fn[S.h](S.h === "g" && !S.link ? S.x2 : S.x)))]);
    out.push([t("r.stretch"), Number.isFinite(stretch(fn.f, S.x)) ? "×" + fmtNum(stretch(fn.f, S.x), 2) : t("r.none")]);
    return out;
  },
  draw(g, box) {
    const { S, C, w } = box,
      { ctx } = g,
      r = rows(box),
      x = (v) => X(box, v);
    // the maps: input axis r[0], outputs on r[1], and h from r[1] to r[2]
    const maps = inputs(S).map(([k, v]) => ({ k, v, f: fn[k], a: 0 }));
    if (S.h !== "no") {
      const v = fn[S.h](S.h === "g" && !S.link ? S.x2 : S.x);
      maps.push({ k: "h", v, f: fn.h, a: 1 });
    }
    const seg = (k, a, b, row, o) => Number.isFinite(b) && Math.abs(x(b)) < 1e5 && g.line([[x(a), r[row]], [x(b), r[row + 1]]], { color: color[k], ...o });
    if (S.all) {
      const lo = Math.ceil((view.x - w / 2 / view.u - 1) / S.every),
        hi = view.x + w / 2 / view.u + 1;
      for (const m of maps) for (let i = lo; i * S.every < hi; i++) seg(m.k, i * S.every, m.f(i * S.every), m.a, { width: 1.5, alpha: 0.4 });
      const line = maps[0].k === "f" && linear(fn.f),
        p = line && focus(line);
      if (p) {
        const y = r[1] + (r[0] - r[1]) * p.y;
        if (y > r[0] - 200 && y < r[1] + 200) g.dot(x(p.x), y, { r: 6, fill: "surface" });
      }
    }
    if (S.trace) {
      const now = maps.map((m) => m.v).join();
      if (now !== trail.now) {
        trail.push(maps.map(({ k, v, f, a }) => ({ k, v, o: f(v), a })));
        trail.now = now;
        if (trail.length > 160) trail.shift();
      }
      trail.forEach((ms, i) => ms.forEach((m) => seg(m.k, m.v, m.o, m.a, { width: 1.5, alpha: (0.45 * (i + 1)) / trail.length })));
    }
    r.forEach((y, i) => {
      if (i === 2 && S.h === "no") return;
      const f = new Frame(ctx, C, { l: 0, t: y - 20, w, h: 40 }, { x0: view.x - w / 2 / view.u, x1: view.x + w / 2 / view.u, y0: -1, y1: 1 });
      f.line([[f.x0, 0], [f.x1, 0]], { width: 2.5 });
      const ticks = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((d) => d * view.u > 34) || 50;
      ctx.font = '12px "Space Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = C.muted;
      for (let v = Math.ceil(f.x0 / ticks); v * ticks <= f.x1; v++) {
        const px = f.X(v * ticks),
          tall = v ? 5 : 9;
        ctx.fillStyle = C.ink;
        ctx.fillRect(px - 0.75, y - tall, 1.5, 2 * tall);
        ctx.fillStyle = C.muted;
        ctx.fillText(box.fmtNum(v * ticks, ticks < 1 ? 1 : 0), px, i ? y + 24 : y - 15);
      }
      const name = i === 0 ? "x" : i === 1 ? (S.g ? "f(x), g(x)" : "f(x)") : `h(${S.h}(x))`;
      g.text(name, 14, y, { dy: i ? 42 : -32, size: 14 });
    });
    for (const { k, v, f, a } of maps) {
      const o = f(v);
      if (!Number.isFinite(v)) continue;
      if (Number.isFinite(o)) g.arrow(x(v), r[a], Math.max(-2000, Math.min(w + 2000, x(o))), r[a + 1], { color: color[k], width: 4, head: 12 });
      if (!a) g.dot(x(v), r[0], { r: box.hot === k ? 14 : 12, fill: "tile2" });
      else g.dot(x(v), r[1], { r: 7, fill: color[S.h] });
      if (Number.isFinite(o)) g.dot(x(o), r[a + 1], { r: 8, fill: color[k] });
    }
    if (S.cart) cartesian(g, box, maps);
  },
});

function X(box, v) {
  return box.w / 2 + (v - view.x) * view.u;
}
// heights of the axes: two, or three when there is h; the box with the ordinary graphs takes the foot of the stage
function rows(box) {
  const h = box.h - box.up,
    // keep clear of the numbers in the corner
    top = Math.min(190, h * 0.3),
    foot = h - 52 - (box.S.cart ? cartSize(box) : 0),
    n = box.S.h === "no" ? 1 : 2;
  const step = Math.min(230, (foot - top) / n);
  return [top, top + step, top + 2 * step];
}
const cartSize = (box) => Math.min(230, (box.h - box.up) * 0.38);
function cartesian(g, box, maps) {
  const s = cartSize(box),
    f = box.frame({ l: box.w / 2 - s / 2, t: box.h - box.up - s - 4, w: s, h: s }, { x0: -5, x1: 5, y0: -5, y1: 5 });
  f.begin();
  f.grid({ labels: false, dx: 1, dy: 1 });
  f.line([[-5, -5], [5, 5]], { color: "muted", width: 1, dash: [4, 4] });
  for (const m of maps) f.curve((x) => (Math.abs(m.f(x)) < 200 ? m.f(x) : NaN), { color: color[m.k], width: 2.5 });
  for (const m of maps) if (Number.isFinite(m.f(m.v))) f.dot(m.v, m.f(m.v), { r: 5, fill: color[m.k] });
  f.end();
}
