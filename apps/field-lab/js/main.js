// Field Lab · main.js
import { initBox, arrowPx } from "../../kit/box.js";
import { toast } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { field, potential, fieldLines, contours, move, kinetic, gauss, outward } from "./model.js";

const MAX = 12;
const schema = [
  { id: "q", type: "slider", label: "p.q", unit: "nC", min: -5, max: 5, step: 0.5, decimals: 1, default: 2, group: "charge" },
  { id: "per", type: "stepper", label: "p.per", min: 2, max: 12, step: 1, decimals: 0, default: 6 },
  { id: "dv", type: "slider", label: "p.dv", unit: "V", min: 2, max: 30, step: 1, decimals: 0, default: 8 },
  { id: "s", type: "seg", label: "p.s", options: [{ v: 1, label: "s.pos" }, { v: -1, label: "s.neg" }], default: 1, group: "test" },
  { id: "lines", type: "toggle", label: "lg.lines", default: true },
  { id: "equi", type: "toggle", label: "lg.equi", default: true },
  { id: "arrows", type: "toggle", label: "lg.arrows", default: false },
  { id: "map", type: "toggle", label: "lg.map", default: true },
  { id: "gauss", type: "toggle", label: "lg.gauss", default: false },
  { id: "path", type: "toggle", label: "lg.path", default: true },
];
const DIPOLE = "-1.5,0,2;1.5,0,-2";
let ch = [],
  sel = 0,
  probe = { x: 0.4, y: 1.6 },
  ball = { x: -1.5, y: 0, r: 0.9 }, // the closed surface of Gauss's law: a sphere, seen where it cuts the plane
  go = null, // the test charge while it moves
  landed = false,
  trail = [],
  lines = null,
  layer = null; // equipotentials and map, kept until the charges or the view change

const read = (s) =>
  s
    .split(";")
    .map((p) => p.split(",").map(Number))
    .filter((p) => p.length === 3 && p.every(Number.isFinite))
    .slice(0, MAX)
    .map(([x, y, q]) => ({ x, y, q }));
const write = () => ch.map((c) => [c.x, c.y, c.q].map((v) => +v.toFixed(2)).join(",")).join(";");

function dirty() {
  lines = layer = null;
}
function halt(box) {
  go = null;
  trail = [];
  box.play(false);
}
function add(q, box, x = null, y = 0) {
  if (ch.length >= MAX) return toast(box.t("t.full", { n: MAX }));
  if (x === null) {
    // the emptiest place in view
    const f = box.g;
    let best = -1;
    for (let i = 1; i < 12; i++)
      for (let j = 1; j < 8; j++) {
        const px = f.x0 + ((f.x1 - f.x0) * i) / 12,
          py = f.y1 - ((f.y1 - f.y0) * (1 - box.up / box.h) * j) / 8;
        const d = Math.min(3 - Math.hypot(px, py) * 0.4, ...ch.map((c) => Math.hypot(c.x - px, c.y - py)));
        if (d > best) [best, x, y] = [d, px, py];
      }
  }
  ch.push({ x: +x.toFixed(2), y: +y.toFixed(2), q });
  sel = ch.length - 1;
  box.S.q = q;
  dirty();
  halt(box);
  box.changed("ch");
}
function remove(box) {
  if (!ch.length) return;
  ch.splice(sel, 1);
  sel = Math.max(0, Math.min(sel, ch.length - 1));
  box.S.q = ch[sel]?.q ?? 2;
  dirty();
  halt(box);
  box.changed("ch");
}

initBox({
  slug: "field-lab",
  name: "Field Lab",
  strings: STRINGS,
  schema,
  plane: { x0: -4.2, x1: 4.2, y0: -3, y1: 3, max: 30 },
  home: ({ w }) => ({ x0: -4.2, x1: w > 600 ? 5.2 : 4.2, y0: -3, y1: 3 }),
  extra: {
    ch: { get: () => (write() === DIPOLE ? "" : write() || "none"), set: (s) => ((ch = read(s || DIPOLE)), (sel = 0), dirty()) },
    gs: { get: () => ([ball.x, ball.y, ball.r].join() === "-1.5,0,0.9" ? "" : [ball.x, ball.y, ball.r].map((v) => +v.toFixed(2)).join()), set: (s) => (([x = -1.5, y = 0, r = 0.9]) => (ball = { x, y, r: Math.max(0.2, r) }))(s ? s.split(",").map(Number) : []) },
    at: { get: () => `${+probe.x.toFixed(2)},${+probe.y.toFixed(2)}`, set: (s) => (([x = 0.4, y = 1.6]) => (probe = { x, y }))(s ? s.split(",").map(Number) : []) },
  },
  theme: dirty,
  moved: () => (layer = null),
  init(box) {
    document.getElementById("addPos").addEventListener("click", () => add(2, box));
    document.getElementById("addNeg").addEventListener("click", () => add(-2, box));
    document.getElementById("del").addEventListener("click", () => remove(box));
  },
  key: (e, box) => ["Delete", "Backspace"].includes(e.key) && (remove(box), true),
  change(id, box) {
    if (id === null) {
      halt(box);
      box.S.q = ch[sel]?.q ?? 2;
    }
    if (id === "q" && ch[sel]) ch[sel].q = box.S.q;
    if (["q", "per", "dv", null].includes(id)) dirty();
    if (id === "q" || id === "s") halt(box);
  },
  sync(box) {
    document.getElementById("which").textContent = ch.length ? box.t("p.which", { n: sel + 1, m: ch.length }) : box.t("p.nowhich");
    document.getElementById("del").disabled = !ch.length;
    inventory(box);
  },
  press(box) {
    if (!box.running && (!go || landed)) {
      go = { ...probe, vx: 0, vy: 0 };
      trail = [[go.x, go.y]];
      landed = false;
    }
    box.play();
  },
  restart: () => ((go = null), (trail = [])),
  step(dt, box) {
    if (!go) {
      go = { ...probe, vx: 0, vy: 0 };
      trail = [[go.x, go.y]];
    }
    const on = move(ch, go, dt, box.S.s);
    trail.push([go.x, go.y]);
    if (trail.length > 6000) trail.shift();
    if (!on) {
      landed = true;
      box.play(false);
    }
  },
  // the rim has two knobs: up on the right to widen the sphere, down on the left to carry it
  handles: ({ S }) => [...ch.map((c, i) => ({ id: i, x: c.x, y: c.y, r: 15 })), { id: "probe", ...probe, r: 9 }, ...(S.gauss ? [{ id: "wide", ...knob(1), r: 8 }, { id: "carry", ...knob(-1), r: 10 }] : [])],
  charts: {
    // E·n around the circle: above zero the field goes out, below it comes in
    rim: {
      range({ S, t }) {
        if (!S.gauss || !ch.length) return null;
        const m = Math.max(1, ...Array.from({ length: 72 }, (_, i) => Math.abs(outward(ch, ball, (i / 36) * Math.PI)))) * 1.15;
        return { x0: 0, x1: 360, y0: -m, y1: m, dx: 90, labelX: t("ga.angle"), labelY: t("ga.out") };
      },
      draw(f) {
        const pts = Array.from({ length: 181 }, (_, i) => [2 * i, outward(ch, ball, (i / 90) * Math.PI)]);
        f.line([[0, 0], ...pts.map(([a, v]) => [a, Math.max(0, v)]), [360, 0]], { close: true, fill: "force", width: 0, alpha: 0.35 });
        f.line([[0, 0], ...pts.map(([a, v]) => [a, Math.min(0, v)]), [360, 0]], { close: true, fill: "pos", width: 0, alpha: 0.35 });
        f.line([[0, 0], [360, 0]], { width: 1.5 });
        f.line(pts, { color: "ink", width: 2.5 });
      },
    },
  },
  move(id, x, y, box) {
    if (id === "wide") return void (ball.r = Math.max(0.2, Math.min(8, Math.hypot(x - ball.x, y - ball.y))));
    if (id === "carry") {
      ball.x = x + ball.r * Math.SQRT1_2;
      ball.y = y + ball.r * Math.SQRT1_2;
      return;
    }
    if (id === "probe") {
      probe = { x, y };
      halt(box);
      return;
    }
    if (sel !== id) {
      sel = id;
      box.S.q = ch[id].q;
      box.sync();
    }
    const c = ch[id];
    if (Math.hypot(x - c.x, y - c.y) * box.g.sx < 2) return;
    // the smallest distance between charges keeps the lines readable
    if (ch.some((d, i) => i !== id && Math.hypot(d.x - x, d.y - y) < 0.25)) return;
    Object.assign(c, { x, y });
    dirty();
    halt(box);
  },
  drop(id, box) {
    if (typeof id === "string") return;
    sel = id;
    box.S.q = ch[id].q;
    box.sync();
  },
  readout({ S, fmtNum, t }) {
    const p = go || probe,
      [ex, ey] = field(ch, p.x, p.y),
      v = potential(ch, p.x, p.y),
      k = go ? kinetic(go) : 0,
      f = (x, d = 1) => fmtNum(x, Math.abs(x) >= 1000 ? 0 : d);
    return [
      ["|E|", `${f(Math.hypot(ex, ey))} N/C`],
      ["V", `${f(v)} V`],
      ...(S.gauss ? [[t("ga.in"), `${fmtNum(gauss(ch, ball).inside, 1)} nC`], ["Φ", `${f(gauss(ch, ball).flux)} N·m²/C`]] : []),
      ...(go ? [["½mv²/q", `${f(k * S.s)} V`], ["Σ", `${f(v + k * S.s)} V`]] : []),
    ];
  },
  draw(g, box) {
    const { S, C } = box;
    if (S.map || S.equi) paintPotential(g, box);
    g.grid({ axes: false });
    if (S.equi && layer) {
      const { ctx } = g;
      ctx.save();
      ctx.lineWidth = 1.6;
      ctx.setLineDash([]);
      for (const zero of [false, true]) {
        ctx.strokeStyle = zero ? C.ink : C.ep;
        ctx.setLineDash(zero ? [6, 5] : []);
        ctx.beginPath();
        for (const [a, b, n] of layer.lines) {
          if ((n === 0) !== zero) continue;
          ctx.moveTo(g.X(a[0]), g.Y(a[1]));
          ctx.lineTo(g.X(b[0]), g.Y(b[1]));
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    if (S.lines) {
      lines ||= fieldLines(ch, S.per);
      for (const l of lines) {
        g.line(l.pts, { color: "ink", width: 1.8 });
        heads(g, l, C.ink);
      }
    }
    if (S.arrows) {
      const d = 40;
      for (let py = d / 2; py < box.h; py += d)
        for (let px = d / 2; px < box.w; px += d) {
          const [ex, ey] = field(ch, g.ix(px), g.iy(py)),
            m = Math.hypot(ex, ey);
          if (!(m > 1e-6)) continue;
          const l = (30 * m) / (m + 6);
          arrowPx(g.ctx, px - (ex / m) * l / 2, py + (ey / m) * l / 2, px + (ex / m) * l / 2, py - (ey / m) * l / 2, C.accent, 2, 7);
        }
    }
    if (S.gauss) {
      g.circle(ball.x, ball.y, ball.r, { color: "ek", width: 3, fill: "ek", alpha: 0.16 });
      g.circle(ball.x, ball.y, ball.r, { color: "ek", width: 3 });
      // how much of the field crosses the surface, and which way
      for (let i = 0; i < 28; i++) {
        const a = ((i + 0.5) / 14) * Math.PI,
          e = outward(ch, ball, a),
          l = (Math.sign(e) * (34 * Math.abs(e))) / (Math.abs(e) + 9) / g.sx,
          [x, y] = [ball.x + ball.r * Math.cos(a), ball.y + ball.r * Math.sin(a)];
        g.arrow(x, y, x + l * Math.cos(a), y + l * Math.sin(a), { color: e > 0 ? "force" : "pos", width: 2.5, head: 7 });
      }
      for (const k of [1, -1]) g.dot(knob(k).x, knob(k).y, { r: k > 0 ? 7 : 9, fill: k > 0 ? "surface" : "ek" });
    }
    if (S.path && trail.length > 1) g.line(trail, { color: "vel", width: 3.5 });
    ch.forEach((c, i) => {
      const r = 11 + Math.min(6, Math.abs(c.q) * 1.2);
      if (i === sel) g.dot(c.x, c.y, { r: r + 5, fill: "tile2", width: 1.5 });
      g.dot(c.x, c.y, { r, fill: c.q > 0 ? "force" : c.q < 0 ? "pos" : "muted", width: 2.5 });
      const { ctx } = g,
        [x, y] = [g.X(c.x), g.Y(c.y)];
      ctx.save();
      ctx.strokeStyle = C.surface;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (c.q) (ctx.moveTo(x - 5, y), ctx.lineTo(x + 5, y));
      if (c.q > 0) (ctx.moveTo(x, y - 5), ctx.lineTo(x, y + 5));
      ctx.stroke();
      ctx.restore();
    });
    const p = go || probe,
      [ex, ey] = field(ch, p.x, p.y).map((e) => e * S.s),
      m = Math.hypot(ex, ey),
      l = (16 + (80 * m) / (m + 8)) / g.sx;
    if (go) g.dot(probe.x, probe.y, { r: 5, fill: "surface", width: 1.5 });
    if (m > 1e-6) {
      const [tx, ty] = [p.x + (ex / m) * l, p.y + (ey / m) * l];
      g.arrow(p.x, p.y, tx, ty, { color: "force", width: 4, head: 13 });
      g.text("F", tx, ty, { dx: 8, dy: -6, color: "force", size: 16 });
    }
    g.dot(p.x, p.y, { r: 9, fill: "surface", width: 3 });
    g.text(S.s > 0 ? "+" : "−", p.x, p.y, { dy: 5, align: "center", size: 15, halo: false });
  },
});

// arrowheads along a line: one at a comfortable distance from its charge, then every 170 px
function heads(g, { pts, dir }, color) {
  let run = 0,
    next = 55;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      d = Math.hypot(b[0] - a[0], b[1] - a[1]) * g.sx;
    run += d;
    if (run < next || d < 0.2) continue;
    next = run + 170;
    const u = [(dir * (b[0] - a[0]) * g.sx) / d, (-dir * (b[1] - a[1]) * g.sx) / d],
      x = g.X(b[0]) + u[0] * 5,
      y = g.Y(b[1]) + u[1] * 5,
      { ctx } = g;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 11 * u[0] - 5 * u[1], y - 11 * u[1] + 5 * u[0]);
    ctx.lineTo(x - 11 * u[0] + 5 * u[1], y - 11 * u[1] - 5 * u[0]);
    ctx.fill();
  }
}

const sheet = document.createElement("canvas");
function paintPotential(g, box) {
  const key = [g.x0, g.x1, g.y0, box.w, box.h].join();
  if (layer?.key !== key) {
    const d = 7,
      nx = Math.ceil(box.w / d) + 1,
      ny = Math.ceil(box.h / d) + 1;
    const xs = Array.from({ length: nx }, (_, i) => g.ix(i * d)),
      ys = Array.from({ length: ny }, (_, j) => g.iy(j * d));
    const v = ys.map((y) => xs.map((x) => potential(ch, x, y)));
    layer = { key, d, lines: contours(v, xs, ys, box.S.dv) };
    Object.assign(sheet, { width: nx, height: ny });
    const c = sheet.getContext("2d"),
      im = c.createImageData(nx, ny),
      plus = rgb(c, box.C.force),
      minus = rgb(c, box.C.pos);
    v.flat().forEach((q, i) => {
      im.data.set(q > 0 ? plus : minus, i * 4);
      im.data[i * 4 + 3] = (150 * Math.abs(q)) / (Math.abs(q) + 30);
    });
    c.putImageData(im, 0, 0);
  }
  if (box.S.map) g.ctx.drawImage(sheet, -layer.d / 2, -layer.d / 2, sheet.width * layer.d, sheet.height * layer.d);
}
function rgb(c, css) {
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data];
}

function knob(k) {
  return { x: ball.x + k * ball.r * Math.SQRT1_2, y: ball.y + k * ball.r * Math.SQRT1_2 };
}
// the charges one by one: where they are, and whether the sphere holds them
function inventory({ S, t, fmtNum }) {
  const n = (v, d) => fmtNum(v, d),
    { inside, flux } = gauss(ch, ball);
  document.getElementById("list").innerHTML =
    `<thead><tr><th>#</th><th>q (nC)</th><th>x (m)</th><th>y (m)</th><th>${S.gauss ? t("ga.has") : ""}</th></tr></thead><tbody>` +
    ch.map((c, i) => `<tr${i === sel ? ' class="cur"' : ""}><td>${i + 1}</td><td>${n(c.q, 1)}</td><td>${n(c.x, 2)}</td><td>${n(c.y, 2)}</td><td>${S.gauss ? t(Math.hypot(c.x - ball.x, c.y - ball.y) < ball.r ? "ga.yes" : "ga.no") : ""}</td></tr>`).join("") +
    `<tr><td></td><td><b>${n(ch.reduce((s, c) => s + c.q, 0), 1)}</b></td><td colspan="3">${t("ga.total")}</td></tr></tbody>`;
  document.getElementById("flux").textContent = S.gauss ? t("ga.says", { q: n(inside, 1), f: n(flux, 0) }) : t("ga.off");
}
