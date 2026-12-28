// Field Lab · main.js
import { initBox, arrowPx } from "../../kit/box.js";
import { toast, sound, haptic } from "../../kit/kit.js";
import STRINGS from "./strings.js";
import { guide } from "./guide.js";
import { field, potential, fieldLines, contours, move, kinetic, gauss, outward, fling, trace } from "./model.js";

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
  probe = { x: -0.4, y: 1.2 },
  v0 = { x: 0, y: 0 }, // the velocity it leaves with, m/s
  still = false, // it was carried and let go without a throw
  finger = [], // the last places of the finger that carries it
  slip = 0, // px between the finger and the ✕ it has pressed: far from it, it has changed its mind
  ball = { x: -1.5, y: 0, r: 0.9 }, // the closed surface of Gauss's law: a sphere, seen where it cuts the plane
  go = null, // the test charge while it moves
  landed = false,
  trail = [],
  marked = null, // the field line the guide is talking about
  chVer = 0,
  themeVer = 0,
  linesCache = { key: "", lines: null },
  potGrid = { key: "", d: 7, nx: 0, ny: 0, xs: null, ys: null, v: null },
  equiCache = { key: "", lines: null },
  sheetKey = "",
  sceneKey = "",
  invKey = "";

const ARROW = 0.4; // m of arrow for each m/s of the test charge
const KNOB = 34; // px: the knob of the velocity stands this far beyond the arrow
const leave = () => {
  go = { ...probe, vx: v0.x, vy: v0.y };
  trail = [[go.x, go.y]];
  landed = false;
};
// the knob that sets the velocity: beyond the tip of its arrow, or beside a charge that starts at rest
function aim(g) {
  const v = Math.hypot(v0.x, v0.y),
    [ux, uy] = v ? [v0.x / v, v0.y / v] : [-1, 0],
    d = v * ARROW + KNOB / g.sx;
  return { x: probe.x + ux * d, y: probe.y + uy * d };
}
// the ✕ of the chosen charge, on its upper right corner, or on the side where there is room
function cross(g, box) {
  const c = ch[sel];
  if (!c || box.running || box.guide?.on) return null; // in the guide there is nothing to take away
  const x = g.X(c.x),
    y = g.Y(c.y),
    d = 21 + Math.min(6, Math.abs(c.q) * 1.2);
  return { px: x + (x + d + 14 > box.w ? -d : d), py: y + (y - d - 14 < 0 ? d : -d) };
}
const read = (s) =>
  s
    .split(";")
    .map((p) => p.split(",").map(Number))
    .filter((p) => p.length === 3 && p.every(Number.isFinite))
    .slice(0, MAX)
    .map(([x, y, q]) => ({ x, y, q }));
const write = () => ch.map((c) => [c.x, c.y, c.q].map((v) => +v.toFixed(2)).join(",")).join(";");

function dirtyCharges() {
  chVer++;
}
function halt(box) {
  go = null;
  landed = false;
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
  dirtyCharges();
  halt(box);
  box.changed("ch");
}
function remove(box) {
  if (!ch.length) return;
  sound("off");
  ch.splice(sel, 1);
  sel = Math.max(0, Math.min(sel, ch.length - 1));
  box.S.q = ch[sel]?.q ?? 2;
  dirtyCharges();
  halt(box);
  box.changed("ch");
}

// what the steps of the guide see of the lab, and do to it
const hands = {
  get go() {
    return go;
  },
  get landed() {
    return landed;
  },
  get still() {
    return still;
  },
  get start() {
    return probe;
  },
  get v0() {
    return v0;
  },
  knob: (box) => aim(box.g),
  launch(box, x, y) {
    v0 = { x, y };
    leave();
    box.play(true);
  },
  markLine: (on) => (marked = on ? [...trace(ch, probe.x, probe.y, -1).pts.reverse(), ...trace(ch, probe.x, probe.y, 1).pts] : null),
};

const paneDataEl = document.getElementById("pane-data");

initBox({
  slug: "field-lab",
  name: "Field Lab",
  strings: STRINGS,
  schema,
  plane: { x0: -4.2, x1: 4.2, y0: -3, y1: 3, max: 30 },
  home: ({ w }) => ({ x0: -4.2, x1: w > 600 ? 5.2 : 4.2, y0: -3, y1: 3 }),
  extra: {
    ch: { get: () => (write() === DIPOLE ? "" : write() || "none"), set: (s) => ((ch = read(s || DIPOLE)), (sel = 0), dirtyCharges()) },
    gs: { get: () => ([ball.x, ball.y, ball.r].join() === "-1.5,0,0.9" ? "" : [ball.x, ball.y, ball.r].map((v) => +v.toFixed(2)).join()), set: (s) => (([x = -1.5, y = 0, r = 0.9]) => (ball = Number.isFinite(x + y + r) ? { x, y, r: Math.max(0.2, r) } : { x: -1.5, y: 0, r: 0.9 }))(s ? s.split(",").map(Number) : []) },
    at: { get: () => `${+probe.x.toFixed(2)},${+probe.y.toFixed(2)}`, set: (s) => (([x = -0.4, y = 1.2]) => (probe = Number.isFinite(x + y) ? { x, y } : { x: -0.4, y: 1.2 }))(s ? s.split(",").map(Number) : []) },
    v0: { get: () => (v0.x || v0.y ? `${+v0.x.toFixed(2)},${+v0.y.toFixed(2)}` : ""), set: (s) => (([x = 0, y = 0]) => (v0 = Number.isFinite(x + y) ? { x, y } : { x: 0, y: 0 }))(s ? s.split(",").map(Number) : []) },
  },
  theme: () => {
    themeVer++;
  },
  init(box) {
    document.getElementById("addPos").addEventListener("click", () => add(2, box));
    document.getElementById("addNeg").addEventListener("click", () => add(-2, box));
    document.getElementById("del").addEventListener("click", () => remove(box));
  },
  guide: guide(hands),
  key: (e, box) => ["Delete", "Backspace"].includes(e.key) && (remove(box), true),
  change(id, box) {
    if (id === null) {
      halt(box);
      box.S.q = ch[sel]?.q ?? 2;
      dirtyCharges();
    }
    if (id === "q" && ch[sel]) {
      ch[sel].q = box.S.q;
      dirtyCharges();
    }
    if (id === "q" || id === "s") halt(box);
  },
  sync(box) {
    document.getElementById("which").textContent = ch.length ? box.t("p.which", { n: sel + 1, m: ch.length }) : box.t("p.nowhich");
    document.getElementById("del").disabled = !ch.length;
    inventory(box);
  },
  press(box) {
    if (!box.running && (!go || landed)) leave();
    box.play();
  },
  restart: halt,
  step(dt, box) {
    if (!go) leave();
    const on = move(ch, go, dt, box.S.s);
    trail.push([go.x, go.y]);
    if (trail.length > 6000) trail = trail.slice(-5000);
    if (!on) {
      landed = true;
      box.play(false);
    }
  },
  // the rim has two knobs: up on the right to widen the sphere, down on the left to carry it
  handles: (box) => {
    const { S, g } = box,
      p = go || probe,
      x = cross(g, box);
    return [
      ...ch.map((c, i) => ({ id: i, x: c.x, y: c.y, r: 15 })),
      { id: "probe", x: p.x, y: p.y, r: 12 }, // also in flight: the finger catches it
      ...(go ? [] : [{ id: "aim", ...aim(g), r: 8 }]),
      ...(x ? [{ id: "cross", ...x, r: 11 }] : []),
      ...(S.gauss ? [{ id: "wide", ...knob(1), r: 8 }, { id: "carry", ...knob(-1), r: 10 }] : []),
    ];
  },
  charts: {
    // E·n around the circle: above zero the field goes out, below it comes in
    rim: {
      key: ({ S }) => `${chVer}|${S.gauss}|${ball.x}|${ball.y}|${ball.r}`,
      range({ S, t }) {
        if (!S.gauss || !ch.length) return null;
        let maxAbs = 1;
        for (let i = 0; i < 72; i++) {
          const v = Math.abs(outward(ch, ball, (i / 36) * Math.PI));
          if (v > maxAbs) maxAbs = v;
        }
        const m = maxAbs * 1.15;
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
  move(id, x, y, box, e) {
    if (id === "cross") {
      const c = cross(box.g, box);
      return void (slip = c ? Math.hypot(box.g.X(x) - c.px, box.g.Y(y) - c.py) : 0);
    }
    if (id === "wide") return void (ball.r = Math.max(0.2, Math.min(8, Math.hypot(x - ball.x, y - ball.y))));
    if (id === "carry") {
      ball.x = x + ball.r * Math.SQRT1_2;
      ball.y = y + ball.r * Math.SQRT1_2;
      return;
    }
    if (id === "aim") {
      // the arrow follows the knob; close to the charge it is zero
      const d = Math.hypot(x - probe.x, y - probe.y),
        v = Math.min(8, Math.max(0, d - KNOB / box.g.sx) / ARROW);
      v0 = v > 0.12 ? { x: ((x - probe.x) / d) * v, y: ((y - probe.y) / d) * v } : { x: 0, y: 0 };
      return;
    }
    if (id === "probe") {
      if (go) halt(box); // caught
      probe = { x, y };
      finger.push({ x, y, t: e.timeStamp });
      if (finger.length > 40) finger.shift();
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
    dirtyCharges();
    halt(box);
  },
  drop(id, box, e) {
    if (id === "cross") {
      if (slip < 28 && e.type === "pointerup") remove(box);
      slip = 0;
      return;
    }
    if (id === "probe") {
      // let go while the finger moves: it is thrown
      const [x, y] = e.type === "pointerup" ? fling(finger, e.timeStamp) : [0, 0];
      finger = [];
      still = !x && !y;
      if (still) return;
      v0 = { x, y };
      leave();
      box.play(true);
      haptic("pick");
      return;
    }
    if (typeof id === "string" || !ch[id]) return;
    sel = id;
    box.S.q = ch[id].q;
    box.sync();
  },
  readout({ S, fmtNum, t }) {
    const p = go || probe,
      [ex, ey] = field(ch, p.x, p.y),
      v = potential(ch, p.x, p.y),
      k = go ? kinetic(go) : 0,
      f = (x, d = 1) => fmtNum(x, Math.abs(x) >= 1000 ? 0 : d),
      gInfo = S.gauss ? gauss(ch, ball) : null;
    return [
      ["|E|", `${f(Math.hypot(ex, ey))} N/C`],
      ["V", `${f(v)} V`],
      ...(go || v0.x || v0.y ? [["v", `${fmtNum(go ? Math.hypot(go.vx, go.vy) : Math.hypot(v0.x, v0.y), 1)} m/s`]] : []),
      ...(gInfo ? [[t("ga.in"), `${fmtNum(gInfo.inside, 1)} nC`], ["Φ", `${f(gInfo.flux)} N·m²/C`]] : []),
      ...(go ? [["½mv²/q", `${f(k * S.s)} V`], ["Σ", `${f(v + k * S.s)} V`]] : []),
    ];
  },
  draw(g, box) {
    const { S, C } = box;
    paintStaticScene(g, box);
    if (marked && box.guide?.on) g.line(marked, { color: "accent", width: 11, alpha: 0.32 });
    if (S.gauss) {
      g.circle(ball.x, ball.y, ball.r, { color: "ek", width: 3, fill: "ek", alpha: 0.16 });
      g.circle(ball.x, ball.y, ball.r, { color: "ek", width: 3 });
      // how much of the field crosses the surface, and which way
      for (let i = 0; i < 28; i++) {
        const a = ((i + 0.5) / 14) * Math.PI,
          e = outward(ch, ball, a),
          l = (Math.sign(e) * (34 * Math.abs(e))) / (Math.abs(e) + 9) / g.sx,
          ca = Math.cos(a),
          sa = Math.sin(a),
          x = ball.x + ball.r * ca,
          y = ball.y + ball.r * sa;
        g.arrow(x, y, x + l * ca, y + l * sa, { color: e > 0 ? "force" : "pos", width: 2.5, head: 7 });
      }
      for (const k of [1, -1]) g.dot(knob(k).x, knob(k).y, { r: k > 0 ? 7 : 9, fill: k > 0 ? "surface" : "ek" });
    }
    if (S.path && trail.length > 1) g.line(trail, { color: "vel", width: 3.5 });
    const p = go || probe,
      [rawEx, rawEy] = field(ch, p.x, p.y),
      ex = rawEx * S.s,
      ey = rawEy * S.s,
      m = Math.hypot(ex, ey),
      l = (16 + (80 * m) / (m + 8)) / g.sx;
    if (go) g.dot(probe.x, probe.y, { r: 5, fill: "surface", width: 1.5 });
    // the velocity, along the path; at rest its knob, to set the one it leaves with
    const vx = go ? go.vx : v0.x,
      vy = go ? go.vy : v0.y,
      speed = Math.hypot(vx, vy);
    if (!go) {
      const k = aim(g);
      g.line([[p.x, p.y], [k.x, k.y]], { color: "vel", width: 1.5, dash: [3, 4] });
      g.dot(k.x, k.y, { r: 7, fill: "vel", width: 2 });
    }
    if (speed > 0.05) {
      const long = Math.min(1, 170 / (speed * ARROW * g.sx)) * ARROW, // near a charge the arrow would leave the view
        tx = p.x + vx * long,
        ty = p.y + vy * long;
      g.arrow(p.x, p.y, tx, ty, { color: "vel", width: 4, head: 13 });
      g.text("v", tx, ty, { dx: 8, dy: go ? -6 : 18, color: "vel", size: 16 });
    }
    if (m > 1e-6) {
      const tx = p.x + (ex / m) * l,
        ty = p.y + (ey / m) * l;
      g.arrow(p.x, p.y, tx, ty, { color: "force", width: 4, head: 13 });
      g.text("F", tx, ty, { dx: 8, dy: -6, color: "force", size: 16 });
    }
    g.dot(p.x, p.y, { r: 9, fill: "surface", width: 3 });
    g.text(S.s > 0 ? "+" : "−", p.x, p.y, { dy: 5, align: "center", size: 15, halo: false });
    const x = cross(g, box);
    if (x) {
      const { ctx } = g,
        hot = box.hot === "cross";
      ctx.save();
      ctx.fillStyle = hot ? C.ink : C.surface;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(x.px - 9, x.py - 9, 18, 18);
      ctx.strokeRect(x.px - 9, x.py - 9, 18, 18);
      ctx.strokeStyle = hot ? C.surface : C.ink;
      ctx.beginPath();
      for (const k of [1, -1]) (ctx.moveTo(x.px - 4, x.py - 4 * k), ctx.lineTo(x.px + 4, x.py + 4 * k));
      ctx.stroke();
      ctx.restore();
    }
  },
});

// arrowheads along a line: one at a comfortable distance from its charge, then every 170 px (batched into current path)
function appendHeads(g, { pts, dir }) {
  let run = 0,
    next = 55;
  const { ctx } = g,
    sx = g.sx;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      d = Math.sqrt(dx * dx + dy * dy) * sx;
    run += d;
    if (run < next || d < 0.2) continue;
    next = run + 170;
    const ux = (dir * dx * sx) / d,
      uy = (-dir * dy * sx) / d,
      x = g.X(b[0]) + ux * 5,
      y = g.Y(b[1]) + uy * 5;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 11 * ux - 5 * uy, y - 11 * uy + 5 * ux);
    ctx.lineTo(x - 11 * ux + 5 * uy, y - 11 * uy - 5 * ux);
  }
}

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const sheet = document.createElement("canvas");
const sheetCtx = sheet.getContext("2d");
const sceneCanvas = document.createElement("canvas");
const sceneCtx = sceneCanvas.getContext("2d");
let sheetIm = null,
  sheetU32 = null,
  tints = null,
  rgbCtx = null;
const pack24 = (c) => (LITTLE_ENDIAN ? c[0] | (c[1] << 8) | (c[2] << 16) : (c[0] << 24) | (c[1] << 16) | (c[2] << 8));

function rgb(css) {
  const s = String(css).trim();
  if (s[0] === "#") {
    if (s.length === 7) return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];
    if (s.length === 4) return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16), 255];
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/);
  if (m) return [+m[1] | 0, +m[2] | 0, +m[3] | 0, 255];
  rgbCtx ||= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  rgbCtx.fillStyle = s;
  rgbCtx.fillRect(0, 0, 1, 1);
  return [...rgbCtx.getImageData(0, 0, 1, 1).data];
}

function ensurePotentialGrid(g, box) {
  const key = `${chVer}|${g.x0}|${g.x1}|${g.y0}|${box.w}|${box.h}`;
  if (potGrid.key === key) return;
  const d = 7,
    nx = Math.ceil(box.w / d) + 1,
    ny = Math.ceil(box.h / d) + 1,
    total = nx * ny;
  const xs = potGrid.nx === nx && potGrid.xs ? potGrid.xs : new Float64Array(nx),
    ys = potGrid.ny === ny && potGrid.ys ? potGrid.ys : new Float64Array(ny),
    v = potGrid.v && potGrid.v.length === total ? potGrid.v : new Float32Array(total);
  for (let i = 0; i < nx; i++) xs[i] = g.ix(i * d);
  for (let j = 0; j < ny; j++) ys[j] = g.iy(j * d);
  for (let j = 0, p = 0; j < ny; j++) {
    const y = ys[j];
    for (let i = 0; i < nx; i++, p++) v[p] = potential(ch, xs[i], y);
  }
  potGrid = { key, d, nx, ny, xs, ys, v };
}

function paintPotential(g, box) {
  ensurePotentialGrid(g, box);
  const { nx, ny, d, v } = potGrid;
  if (box.S.equi) {
    const ek = `${potGrid.key}|${box.S.dv}`;
    if (equiCache.key !== ek) equiCache = { key: ek, lines: contours(v, potGrid.xs, potGrid.ys, box.S.dv) };
  }
  if (box.S.map) {
    const sk = `${potGrid.key}|${themeVer}`;
    if (sheetKey !== sk) {
      if (tints?.of !== box.C) {
        tints = { of: box.C, plus24: pack24(rgb(box.C.force)), minus24: pack24(rgb(box.C.pos)) };
      }
      if (!sheetIm || sheet.width !== nx || sheet.height !== ny) {
        sheet.width = nx;
        sheet.height = ny;
        sheetIm = sheetCtx.createImageData(nx, ny);
        sheetU32 = new Uint32Array(sheetIm.data.buffer);
      }
      const u32 = sheetU32,
        plus24 = tints.plus24,
        minus24 = tints.minus24;
      if (LITTLE_ENDIAN) {
        for (let i = 0, len = v.length; i < len; i++) {
          const q = v[i],
            aq = q < 0 ? -q : q,
            a = ((150 * aq) / (aq + 30)) | 0;
          u32[i] = (q > 0 ? plus24 : minus24) | (a << 24);
        }
      } else {
        for (let i = 0, len = v.length; i < len; i++) {
          const q = v[i],
            aq = q < 0 ? -q : q,
            a = ((150 * aq) / (aq + 30)) | 0;
          u32[i] = (q > 0 ? plus24 : minus24) | a;
        }
      }
      sheetCtx.putImageData(sheetIm, 0, 0);
      sheetKey = sk;
    }
    g.ctx.drawImage(sheet, -d / 2, -d / 2, nx * d, ny * d);
  }
}

function paintStaticScene(g, box) {
  const { S, C, w, h, dpr } = box,
    key = `${chVer}|${sel}|${g.x0}|${g.x1}|${g.y0}|${g.y1}|${S.map ? 1 : 0}|${S.equi ? 1 : 0}|${S.lines ? 1 : 0}|${S.arrows ? 1 : 0}|${S.per}|${S.dv}|${w}|${h}|${dpr}|${themeVer}`;
  if (sceneKey !== key) {
    const pw = Math.max(1, Math.round(w * dpr)),
      ph = Math.max(1, Math.round(h * dpr));
    if (sceneCanvas.width !== pw || sceneCanvas.height !== ph) {
      sceneCanvas.width = pw;
      sceneCanvas.height = ph;
    }
    sceneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sceneCtx.clearRect(0, 0, w, h);
    const sg = new g.constructor(sceneCtx, C, { l: g.l, t: g.t, w: g.w, h: g.h }, { x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1 });
    if (S.map || S.equi) paintPotential(sg, box);
    sg.grid({ axes: false });
    if (S.equi && equiCache.lines) {
      const ctx = sceneCtx;
      ctx.save();
      ctx.lineWidth = 1.6;
      for (const zero of [false, true]) {
        ctx.strokeStyle = zero ? C.ink : C.ep;
        ctx.setLineDash(zero ? [6, 5] : []);
        ctx.beginPath();
        for (let k = 0; k < equiCache.lines.length; k++) {
          const seg = equiCache.lines[k];
          if ((seg[2] === 0) !== zero) continue;
          ctx.moveTo(sg.X(seg[0][0]), sg.Y(seg[0][1]));
          ctx.lineTo(sg.X(seg[1][0]), sg.Y(seg[1][1]));
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    if (S.lines) {
      const lk = `${chVer}|${S.per}`;
      if (linesCache.key !== lk) linesCache = { key: lk, lines: fieldLines(ch, S.per) };
      const ctx = sceneCtx;
      ctx.save();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let li = 0; li < linesCache.lines.length; li++) {
        const pts = linesCache.lines[li].pts;
        let hasPen = false,
          prevX = 0,
          prevY = 0;
        for (let pi = 0; pi < pts.length; pi++) {
          const pt = pts[pi];
          let x = sg.l + (pt[0] - sg.x0) * sg.sx,
            y = sg.t + (sg.y1 - pt[1]) * sg.sy;
          const far = Math.max(Math.abs(x), Math.abs(y)) * 1e-5;
          if (far > 1) {
            const u = hasPen ? prevX : 0,
              v = hasPen ? prevY : 0;
            x = u + (x - u) / far;
            y = v + (y - v) / far;
          }
          if (hasPen) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
          prevX = x;
          prevY = y;
          hasPen = true;
        }
      }
      ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      for (let li = 0; li < linesCache.lines.length; li++) appendHeads(sg, linesCache.lines[li]);
      ctx.fill();
      ctx.restore();
    }
    if (S.arrows) {
      const d = 40;
      for (let py = d / 2; py < h; py += d)
        for (let px = d / 2; px < w; px += d) {
          const [ex, ey] = field(ch, sg.ix(px), sg.iy(py)),
            m = Math.sqrt(ex * ex + ey * ey);
          if (!(m > 1e-6)) continue;
          const l = (30 * m) / (m + 6);
          arrowPx(sceneCtx, px - (ex / m) * (l * 0.5), py + (ey / m) * (l * 0.5), px + (ex / m) * (l * 0.5), py - (ey / m) * (l * 0.5), C.accent, 2, 7);
        }
    }
    ch.forEach((c, i) => {
      const r = 11 + Math.min(6, Math.abs(c.q) * 1.2);
      if (i === sel) sg.dot(c.x, c.y, { r: r + 5, fill: "tile2", width: 1.5 });
      sg.dot(c.x, c.y, { r, fill: c.q > 0 ? "force" : c.q < 0 ? "pos" : "muted", width: 2.5 });
      const x = sg.X(c.x),
        y = sg.Y(c.y);
      sceneCtx.save();
      sceneCtx.strokeStyle = C.surface;
      sceneCtx.lineWidth = 3;
      sceneCtx.beginPath();
      if (c.q) (sceneCtx.moveTo(x - 5, y), sceneCtx.lineTo(x + 5, y));
      if (c.q > 0) (sceneCtx.moveTo(x, y - 5), sceneCtx.lineTo(x, y + 5));
      sceneCtx.stroke();
      sceneCtx.restore();
    });
    sceneKey = key;
  }
  g.ctx.drawImage(sceneCanvas, 0, 0, w, h);
}

function knob(k) {
  return { x: ball.x + k * ball.r * Math.SQRT1_2, y: ball.y + k * ball.r * Math.SQRT1_2 };
}
// the charges one by one: where they are, and whether the sphere holds them
function inventory({ S, t, fmtNum, getLang }) {
  if (paneDataEl?.hidden) return;
  const k = `${chVer}|${sel}|${S.gauss ? 1 : 0}|${ball.x}|${ball.y}|${ball.r}|${getLang()}`;
  if (invKey === k) return;
  invKey = k;
  const n = (v, d) => fmtNum(v, d),
    { inside, flux } = gauss(ch, ball);
  document.getElementById("list").innerHTML =
    `<thead><tr><th>#</th><th>q (nC)</th><th>x (m)</th><th>y (m)</th><th>${S.gauss ? t("ga.has") : ""}</th></tr></thead><tbody>` +
    ch.map((c, i) => `<tr${i === sel ? ' class="cur"' : ""}><td>${i + 1}</td><td>${n(c.q, 1)}</td><td>${n(c.x, 2)}</td><td>${n(c.y, 2)}</td><td>${S.gauss ? t(Math.hypot(c.x - ball.x, c.y - ball.y) < ball.r ? "ga.yes" : "ga.no") : ""}</td></tr>`).join("") +
    `<tr><td></td><td><b>${n(ch.reduce((s, c) => s + c.q, 0), 1)}</b></td><td colspan="3">${t("ga.total")}</td></tr></tbody>`;
  document.getElementById("flux").textContent = S.gauss ? t("ga.says", { q: n(inside, 1), f: n(flux, 0) }) : t("ga.off");
}
