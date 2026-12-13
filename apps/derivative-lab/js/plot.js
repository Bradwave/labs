// Derivative Lab · plot.js
// Plots on the canvas as DESIGN.md §10 and §11 ask: a framed plot area, grid and ticks from the kit, axes through zero,
// curves, sampled data as square markers, dashed predictions, vectors and labels with a halo. A View maps a world
// rectangle onto a pixel rectangle; setFit keeps the same scale on both axes (slopes keep their angle on screen).
import { niceTicks, fmtNum } from "../../kit/kit.js";
import { drawMath } from "../../kit/mathtext.js";

export const FONT = '"Space Mono", ui-monospace, Menlo, monospace';

export class View {
  constructor() {
    this.r = { x: 0, y: 0, w: 1, h: 1 };
    this.xmin = 0;
    this.xmax = 1;
    this.ymin = 0;
    this.ymax = 1;
  }
  set(r, xmin, xmax, ymin, ymax) {
    Object.assign(this, { r, xmin, xmax, ymin, ymax });
    return this;
  }
  // the box [x0, x1] × [y0, y1] fits inside r, centred, with the same scale on both axes
  setFit(r, [x0, x1, y0, y1]) {
    const k = Math.min(r.w / (x1 - x0), r.h / (y1 - y0)),
      cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2,
      hw = r.w / k / 2,
      hh = r.h / k / 2;
    return this.set(r, cx - hw, cx + hw, cy - hh, cy + hh);
  }
  get kx() {
    return this.r.w / (this.xmax - this.xmin);
  }
  get ky() {
    return this.r.h / (this.ymax - this.ymin);
  }
  sx(x) {
    return this.r.x + (x - this.xmin) * this.kx;
  }
  sy(y) {
    return this.r.y + (this.ymax - y) * this.ky;
  }
  wx(px) {
    return this.xmin + (px - this.r.x) / this.kx;
  }
  wy(py) {
    return this.ymax - (py - this.r.y) / this.ky;
  }
  inside(px, py, pad = 0) {
    const r = this.r;
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  }
  clip(ctx) {
    ctx.beginPath();
    ctx.rect(this.r.x, this.r.y, this.r.w, this.r.h);
    ctx.clip();
  }
}

// Frame, grid, axes through zero, tick labels; axis names (mathtext) at the end of each axis.
export function axes(ctx, v, C, { x = "", y = "", xTicks = true, yTicks = true, xUnit = "", yUnit = "" } = {}) {
  const { x: rx, y: ry, w, h } = v.r;
  const tx = niceTicks(v.xmin, v.xmax, Math.max(3, Math.round(w / 70))),
    ty = niceTicks(v.ymin, v.ymax, Math.max(2, Math.round(h / 45)));
  ctx.save();
  v.clip(ctx);
  ctx.strokeStyle = C.gridline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const g of tx) {
    const p = Math.round(v.sx(g)) + 0.5;
    ctx.moveTo(p, ry);
    ctx.lineTo(p, ry + h);
  }
  for (const g of ty) {
    const p = Math.round(v.sy(g)) + 0.5;
    ctx.moveTo(rx, p);
    ctx.lineTo(rx + w, p);
  }
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (v.ymin < 0 && v.ymax > 0) {
    ctx.moveTo(rx, v.sy(0));
    ctx.lineTo(rx + w, v.sy(0));
  }
  if (v.xmin < 0 && v.xmax > 0) {
    ctx.moveTo(v.sx(0), ry);
    ctx.lineTo(v.sx(0), ry + h);
  }
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rx, ry, w, h);
  ctx.fillStyle = C.muted;
  ctx.font = `11px ${FONT}`;
  const dig = (ticks) => {
    const s = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1;
    return s >= 1 ? 0 : s >= 0.1 ? 1 : 2;
  };
  if (xTicks) {
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const d = dig(tx);
    for (const g of tx) if (v.sx(g) > rx + 8 && v.sx(g) < rx + w - 8) ctx.fillText(fmtNum(g, d), v.sx(g), ry + h + 3);
  }
  if (yTicks) {
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const d = dig(ty);
    for (const g of ty) if (v.sy(g) > ry + 6 && v.sy(g) < ry + h - 6) ctx.fillText(fmtNum(g, d), rx - 4, v.sy(g));
  }
  ctx.restore();
  const name = (s, unit) => (unit ? `${s} (${unit})` : s);
  if (x) label(ctx, name(x, xUnit), rx + w - 6, ry + h - 7, C, { align: "right", color: C.muted, bold: false, size: 12 });
  if (y) label(ctx, name(y, yUnit), rx + 7, ry + 16, C, { color: C.muted, bold: false, size: 12 });
}

// y = f(x) across the view (or [a, b]); breaks where f is not finite or jumps more than the plot height.
export function curve(ctx, v, f, color, width = 2, dash = null, a = v.xmin, b = v.xmax) {
  ctx.save();
  v.clip(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  let pen = false, prev = 0;
  const p0 = Math.max(v.r.x, v.sx(a)), p1 = Math.min(v.r.x + v.r.w, v.sx(b));
  for (let px = p0; px <= p1 + 0.01; px += 1.5) {
    const y = f(v.wx(Math.min(px, p1)));
    const py = v.sy(y);
    if (!Number.isFinite(py) || (pen && Math.abs(py - prev) > v.r.h)) {
      pen = false;
      continue;
    }
    if (pen) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
    pen = true;
    prev = py;
  }
  ctx.stroke();
  ctx.restore();
}

// A straight line through (x, y) with slope m, across the whole view (or within half-length L in x).
export function slopeLine(ctx, v, x, y, m, color, width = 2, dash = null, L = null) {
  const a = L == null ? v.xmin : x - L, b = L == null ? v.xmax : x + L;
  segment(ctx, v, a, y + m * (a - x), b, y + m * (b - x), color, width, dash);
}
export function segment(ctx, v, x0, y0, x1, y1, color, width = 2, dash = null) {
  ctx.save();
  v.clip(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(v.sx(x0), v.sy(y0));
  ctx.lineTo(v.sx(x1), v.sy(y1));
  ctx.stroke();
  ctx.restore();
}
// Polyline through world points [{ x, y }].
export function poly(ctx, v, pts, color, width = 2, dash = null) {
  if (pts.length < 2) return;
  ctx.save();
  v.clip(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(v.sx(p.x), v.sy(p.y)) : ctx.moveTo(v.sx(p.x), v.sy(p.y))));
  ctx.stroke();
  ctx.restore();
}
// Sampled data: square markers (§10, the data-logger look).
export function markers(ctx, v, xs, ys, color, size = 4) {
  ctx.save();
  v.clip(ctx);
  ctx.fillStyle = color;
  for (let i = 0; i < xs.length; i++) {
    if (!Number.isFinite(ys[i])) continue;
    ctx.fillRect(v.sx(xs[i]) - size / 2, v.sy(ys[i]) - size / 2, size, size);
  }
  ctx.restore();
}
// A round point (a point of the plane), filled, ink outline; hollow = an excluded point (a hole).
export function dot(ctx, px, py, r, fill, C, hollow = false) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, 2 * Math.PI);
  ctx.fillStyle = hollow ? C.surface : fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = hollow ? fill : C.ink;
  ctx.stroke();
  ctx.restore();
}
// Label in mathtext with a surface halo (§11).
export function label(ctx, src, x, y, C, { align = "left", color = C.ink, bold = true, size = 12 } = {}) {
  ctx.save();
  drawMath(ctx, src, x, y, { size, weight: bold ? 700 : 400, align, color, halo: C.surface });
  ctx.restore();
}
// Vector arrow in pixels: shaft 2.5 px, filled head 10 × 8 (§11).
export function arrow(ctx, x0, y0, x1, y1, color, width = 2.5) {
  const L = Math.hypot(x1 - x0, y1 - y0);
  if (L < 2) return;
  const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hl = Math.min(10, L * 0.6);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * hl * 0.8, y1 - uy * hl * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * hl - uy * 4, y1 - uy * hl + ux * 4);
  ctx.lineTo(x1 - ux * hl + uy * 4, y1 - uy * hl - ux * 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
// Value range of f over [a, b], padded, at least `min` tall, always including 0 if it is near.
export function rangeOf(f, a, b, { pad = 0.12, min = 1 } = {}) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 200; i++) {
    const y = f(a + ((b - a) * i) / 200);
    if (!Number.isFinite(y)) continue;
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  if (!Number.isFinite(lo)) return [-1, 1];
  if (lo > 0 && lo < (hi - lo) * 0.5) lo = 0;
  if (hi < 0 && -hi < (hi - lo) * 0.5) hi = 0;
  if (hi - lo < min) {
    const c = (hi + lo) / 2;
    lo = c - min / 2;
    hi = c + min / 2;
  }
  const p = (hi - lo) * pad;
  return [lo - p, hi + p];
}
