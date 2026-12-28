// Epicycle Lab · view.js
// Everything drawn on the sheet: grid, images, strokes, circles and Fourier curve, wound curve, brush; and the graph
// of the amplitudes.
import { readColors, niceTicks, fmtNum } from "../../kit/kit.js";
import { drawMath } from "../../kit/mathtext.js";
import { drawPlot, prepCanvas } from "../../kit/plot.js";
import { S, TAU, X, Y, world, cur, terms, maxFreq, samples } from "./state.js";
import { bounds, sample } from "./curve.js";
import { chainInto, windAt } from "./fourier.js";

const cv = document.getElementById("cv");
const amps = document.getElementById("amps");
let C = {};
export function refreshColors() {
  C = readColors(["ccw", "cw", "wound"]);
}
export const HANDLE = 12;

let ctx;
function polyline(pts, closed, from = 0, to = pts.length) {
  ctx.beginPath();
  let lx = Infinity,
    ly = Infinity;
  for (let i = from; i < to; i++) {
    const x = X(pts[i].x),
      y = Y(pts[i].y);
    // points closer than half a pixel add nothing but the last one
    if (i > from && i < to - 1 && Math.abs(x - lx) + Math.abs(y - ly) < 0.5) continue;
    if (i === from) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    lx = x;
    ly = y;
  }
  if (closed) ctx.closePath();
  ctx.stroke();
}
function dot(p, r, fill, ring = C.surface) {
  ctx.beginPath();
  ctx.arc(X(p.x), Y(p.y), r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = ring;
  ctx.stroke();
}
function pen(color, width, alpha = 1, dash = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.setLineDash(dash);
}

// ---------- the sheet ----------
function drawGrid(w, h) {
  const corner = S.o.origin === "corner";
  // what the axes say (the coordinates of the Data tab) ↔ where it is
  const ox = corner ? -S.sheet.w / 2 : 0,
    oy = corner ? S.sheet.h / 2 : 0,
    sy = corner ? -1 : 1;
  const a = world(0, h),
    b = world(w, 0);
  const xt = niceTicks(a.x - ox, b.x - ox, Math.max(3, Math.round(w / 90)));
  const lo = (a.y - oy) * sy,
    hi = (b.y - oy) * sy;
  const yt = niceTicks(Math.min(lo, hi), Math.max(lo, hi), Math.max(3, Math.round(h / 90)));
  pen(C.gridline, 1);
  ctx.beginPath();
  for (const v of xt) {
    const x = Math.round(X(v + ox)) + 0.5;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (const v of yt) {
    const y = Math.round(Y(oy + sy * v)) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  const x0 = X(ox),
    y0 = Y(oy);
  pen(C.ink, 1.5, 0.6);
  ctx.beginPath();
  ctx.moveTo(0, y0);
  ctx.lineTo(w, y0);
  ctx.moveTo(x0, 0);
  ctx.lineTo(x0, h);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const digits = (ticks) => (ticks.length > 1 && Math.abs(ticks[1] - ticks[0]) < 1 ? Math.min(4, Math.ceil(-Math.log10(Math.abs(ticks[1] - ticks[0])) - 1e-9)) : 0);
  const label = (s, x, y, align) => {
    ctx.textAlign = align;
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.surface;
    ctx.strokeText(s, x, y);
    ctx.fillStyle = C.muted;
    ctx.fillText(s, x, y);
  };
  ctx.font = '11px "Space Mono", monospace';
  const ly = Math.max(12, Math.min(h - 6, y0 + 14)),
    lx = Math.max(34, Math.min(w - 4, x0 - 5));
  for (const v of xt) if (v && X(v + ox) > 40 && X(v + ox) < w - 20) label(fmtNum(v, digits(xt)), X(v + ox), ly, "center");
  for (const v of yt) if (v && Y(oy + sy * v) > 14 && Y(oy + sy * v) < h - 14) label(fmtNum(v, digits(yt)), lx, Y(oy + sy * v) + 4, "right");
}
function box(b, color) {
  pen(color, 1.5, 1, [4, 3]);
  ctx.strokeRect(X(b.x0), Y(b.y1), (b.x1 - b.x0) * S.view.k, (b.y1 - b.y0) * S.view.k);
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.fillRect(X(b.x1) - HANDLE / 2, Y(b.y0) - HANDLE / 2, HANDLE, HANDLE);
}
export const imageBox = (m) => ({ x0: m.x, x1: m.x + m.w, y0: m.y - m.h, y1: m.y });

// ---------- circles ----------
// Reusable joint coordinates so chain() is computed once per frame with zero per-joint object allocations.
let jx = new Float64Array(64),
  jy = new Float64Array(64);
let chainVer = -1,
  chainN = -1,
  chainT = NaN,
  chainCount = 0;
export function getChain(coeffs, N, t, version = S.version) {
  const count = Math.min(N, coeffs.length);
  if (chainVer === version && chainN === count && chainT === t) return { jx, jy, count: chainCount };
  if (jx.length <= count) {
    const len = Math.max(count + 1, jx.length * 2);
    jx = new Float64Array(len);
    jy = new Float64Array(len);
  }
  chainCount = chainInto(coeffs, count, t, jx, jy);
  chainVer = version;
  chainN = count;
  chainT = t;
  return { jx, jy, count: chainCount };
}

// All the circles of one direction are one path, and so are their vectors: with hundreds of terms the calls count.
function drawCircles(count, cx, cy) {
  const k = S.view.k;
  for (const [sign, color] of [[1, C.ccw], [-1, C.cw]]) {
    const rings = new Path2D(),
      shafts = new Path2D(),
      heads = new Path2D();
    for (let i = 1; i < count; i++) {
      const { n, r } = S.coeffs[i],
        px = r * k;
      if (Math.sign(n) !== sign || px < 1.5) continue;
      const x = X(cx[i]),
        y = Y(cy[i]);
      if (x + px < 0 || y + px < 0 || x - px > S.size.w || y - px > S.size.h) continue;
      rings.moveTo(x + px, y);
      rings.arc(x, y, px, 0, TAU);
      const ex = X(cx[i + 1]),
        ey = Y(cy[i + 1]),
        ux = (ex - x) / px,
        uy = (ey - y) / px,
        head = px > 14 ? 10 : 0;
      shafts.moveTo(x, y);
      shafts.lineTo(ex - ux * head * 0.8, ey - uy * head * 0.8);
      if (head) {
        heads.moveTo(ex, ey);
        heads.lineTo(ex - ux * head - uy * 4, ey - uy * head + ux * 4);
        heads.lineTo(ex - ux * head + uy * 4, ey - uy * head - ux * 4);
        heads.closePath();
      }
    }
    pen(color, 1.5, 0.55);
    ctx.stroke(rings);
    pen(color, 2.5);
    ctx.stroke(shafts);
    ctx.fillStyle = color;
    ctx.fill(heads);
  }
}
function drawSeries() {
  const N = terms(),
    ch = getChain(S.coeffs, N, S.t),
    tip = { x: ch.jx[ch.count], y: ch.jy[ch.count] };
  if (S.o.curve && S.path.length > 1) {
    pen(C.accent, 3, 0.35);
    polyline(S.path, true);
    pen(C.accent, 3.5);
    const done = Math.min(S.path.length, Math.floor(S.t / S.dt + 1e-6) + 1);
    polyline(S.path, false, 0, done);
    polyline([S.path[done - 1], tip], false);
    dot(S.path[0], 5, C.accent);
  }
  if (S.o.circles) drawCircles(ch.count, ch.jx, ch.jy);
  if (S.o.curve || S.o.circles) dot(tip, 7, C.accent);
}
// The pen goes along the drawing while the sheet turns the other way: z on the drawing, w on the wound curve, at the
// same distance from the origin. The mean of the wound curve is c_n.
function drawWound() {
  const x0 = X(0),
    y0 = Y(0),
    n = S.o.freq,
    { k, z, w } = windAt(S.pts, n, S.t, S.o.close);
  const still = S.t === 0 && !S.playing; // nothing covered yet: the whole curve
  pen(C.wound, 2, still ? 1 : 0.35);
  polyline(S.wound, S.o.close);
  if (!still) {
    pen(C.wound, 2.5);
    polyline(S.wound, false, 0, k + 1);
    polyline([S.wound[k], w], false);
  }
  pen(C.muted, 1, 0.5, [2, 5]);
  ctx.beginPath();
  const dots = new Path2D();
  for (const c of S.coeffs) {
    const far = c.r * S.view.k;
    if (far < 1) continue; // the many small ones are all on the origin
    const x = X(c.re),
      y = Y(c.im);
    if (c.n && far >= 4) {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x, y);
    }
    dots.moveTo(x + 3, y);
    dots.arc(x, y, 3, 0, TAU);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = C.muted;
  ctx.fill(dots);
  ctx.globalAlpha = 1;
  if (!still) {
    pen(C.ink, 1.5, 0.7, [4, 3]);
    polyline([{ x: 0, y: 0 }, z], false);
    pen(C.wound, 1.5, 0.7, [4, 3]);
    polyline([{ x: 0, y: 0 }, w], false);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    dot(z, 5, C.ink);
    dot(w, 5, C.wound);
  }
  const at = S.coeffs.find((c) => c.n === n);
  if (!at) return;
  const p = { x: at.re, y: at.im };
  pen(C.wound, 2.5);
  polyline([{ x: 0, y: 0 }, p], false);
  dot(p, 8, C.wound);
  drawMath(ctx, `c_{${String(n).replace("-", "−")}}`, X(p.x) + 13, Y(p.y) - 9, { size: 14, color: C.ink, halo: C.surface });
}

// ---------- brush ----------
function drawBrush() {
  const erase = S.mode === "erase",
    b = S.brush,
    p = S.pointer;
  if (!b || !p || (!erase && S.mode !== "draw")) return;
  ctx.beginPath();
  ctx.arc(b.x, b.y, erase ? S.o.eraser : S.o.radius, 0, TAU);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = C.accent;
  ctx.fill();
  pen(C.accent, 1.5);
  ctx.stroke();
  if (erase) return;
  pen(C.accent, 1.5, 1, [2, 4]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = C.ink;
  ctx.beginPath();
  ctx.arc(b.x, b.y, Math.max(2, (S.o.size * S.view.k) / 2), 0, TAU);
  ctx.fill();
}

// small: { ctx, w, h }, a canvas for a picture (pictures.js)
export function draw(small = null) {
  const p = small || prepCanvas(cv);
  if (!p) return;
  ctx = p.ctx;
  const { w, h } = p;
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const wind = S.o.view === "wind",
    busy = !!S.stroke,
    c = cur();
  for (const m of S.images) {
    ctx.globalAlpha = m.opacity;
    if (m.el.complete && m.el.naturalWidth) ctx.drawImage(m.el, X(m.x), Y(m.y), m.w * S.view.k, m.h * S.view.k);
  }
  ctx.globalAlpha = 1;
  if (S.o.grid) drawGrid(w, h);
  pen(C.ink, 1.5, 0.8);
  if (!small) ctx.strokeRect(X(-S.sheet.w / 2), Y(S.sheet.h / 2), S.sheet.w * S.view.k, S.sheet.h * S.view.k);

  // the strokes: the selected one in ink, the others fainter
  for (const q of S.curves) {
    const on = q === c;
    if (on && !S.o.drawing && !busy && (S.mode === "draw" || S.mode === "pan")) continue;
    pen(C.ink, Math.max(1, q.size * S.view.k), on ? (wind ? 0.25 : 0.55) : 0.2);
    polyline(on ? S.pts : q.points, false);
    if (on && S.o.close && S.pts.length > 2) polyline([S.pts[S.pts.length - 1], S.pts[0]], false);
  }
  ctx.globalAlpha = 1;
  if (c && !busy && S.coeffs.length) (wind ? drawWound : drawSeries)();
  if (c && !busy && S.o.poly) {
    const q = sample(S.pts, samples());
    pen(C.vel, 1.5);
    polyline(q, false);
    ctx.fillStyle = C.vel;
    if (q.length <= 400) for (const a of q) ctx.fillRect(X(a.x) - 2, Y(a.y) - 2, 4, 4);
  }
  if (busy) {
    pen(C.ink, Math.max(1, S.stroke.size * S.view.k));
    polyline(S.stroke.points, false);
  }
  // the ends of a stroke: where it can be continued or rubbed out
  if (S.mode === "erase") for (const q of S.curves) for (const e of [q.points[0], q.points[q.points.length - 1]]) dot(e, 5, C.ink);
  if (S.snap && !busy) dot(S.snap.at, 8, C.tile2, C.ink);
  if (S.mode === "select") {
    if (c) box(bounds(c.points), C.accent);
    else if (S.images[S.img]) box(imageBox(S.images[S.img]), C.accent);
  }
  drawBrush();
  ctx.globalAlpha = 1;
}

// ---------- amplitudes ----------
export let ampsMap = null;
export function drawAmps() {
  if (!amps.clientWidth) return;
  const N = terms(),
    max = maxFreq(),
    K = Math.max(12, Math.min(max, Math.max(Math.ceil(N / 2) + 2, Math.abs(S.o.freq) + 2)));
  const used = [],
    rest = [],
    now = [];
  let top = 0;
  S.coeffs.forEach((c, i) => {
    if (Math.abs(c.n) > K) return;
    if (c.n) top = Math.max(top, c.r);
    (c.n === S.o.freq ? now : i < N ? used : rest).push({ x: c.n, y: 0 }, { x: c.n, y: c.r }, { x: NaN, y: NaN });
  });
  const width = Math.max(1, Math.min(8, (amps.clientWidth - 62) / (2 * K + 1) - 1));
  top = top || 1;
  ampsMap = drawPlot(amps, {
    colors: C,
    xRange: [-K - 0.5, K + 0.5],
    yRange: [0, top * 1.12],
    xDecimals: 0,
    yDecimals: top < 5 ? 1 : 0,
    xLabel: "n",
    yLabel: "|c_n|",
    series: [
      { points: rest, color: "muted", width },
      { points: used, color: "accent", width },
      { points: now, color: "wound", width: width + 1 },
    ],
  });
}

// what is on the sheet as a PNG, on the colour of the paper
export function picture() {
  draw();
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height;
  const x = c.getContext("2d");
  x.fillStyle = C.surface;
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(cv, 0, 0);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
