// lab-kit · plot.js (Kit 1.0)
// Shared 2D Canvas plotting helper following DESIGN.md §10: DPR-capped backing store, niceTicks axes,
// physics-coloured series, shaded area fills, vertical cursor, pointer scrubbing, and locale-aware CSV export.
// Must never import outside kit/.
import { readColors, niceTicks, fmtNum, getLang } from "./kit.js";
import { drawMath } from "./mathtext.js";

/** Compute [min, max] extent across numeric series with a small margin and degenerate-range guard. */
export function computeBounds(series, axis = "y", padFrac = 0.08) {
  let lo = Infinity, hi = -Infinity;
  for (const s of series || []) {
    const pts = s.points || s.data || [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const v = Array.isArray(p) ? p[axis === "x" ? 0 : 1] : p[axis];
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  }
  if (!Number.isFinite(lo)) return [0, 1];
  if (lo === hi) {
    const d = Math.abs(lo) > 1e-6 ? Math.abs(lo) * 0.2 : 1;
    return [lo - d, hi + d];
  }
  const pad = (hi - lo) * padFrac;
  return [lo - pad, hi + pad];
}

/**
 * Format tabular series data as locale-aware CSV (Italian uses `;` + decimal comma; English uses `,` + dot).
 * columns: [{ label, values }]  or  rows: [[v0, v1, ...], ...] with headers: [...]
 */
export function exportCSV({ headers = [], rows = [], decimals = 4, language } = {}) {
  const l = language || (typeof getLang === "function" ? getLang() : "it");
  const sep = l === "it" ? ";" : ",";
  const fmt = (v) => {
    if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "";
    if (typeof v === "number") {
      const s = (+v.toFixed(decimals)).toString();
      return l === "it" ? s.replace(".", ",") : s;
    }
    const str = String(v);
    return str.includes(sep) || str.includes('"') || str.includes("\n")
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const lines = [];
  if (headers.length) lines.push(headers.map(fmt).join(sep));
  for (const row of rows) lines.push(row.map(fmt).join(sep));
  return lines.join("\n");
}

/**
 * Resize a canvas cleanly (DPR capped at 2) without clearing when dimensions are unchanged.
 * Returns { ctx, w, h, dpr } or null when the element has zero layout size.
 */
export function prepCanvas(cv, maxDpr = 2) {
  const r = cv.getBoundingClientRect();
  const w = r.width, h = r.height;
  if (w < 4 || h < 4) return null;
  const dpr = Math.min(maxDpr, (typeof devicePixelRatio !== "undefined" ? devicePixelRatio : 1) || 1);
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h, dpr };
}

/**
 * Draw a standard Kit 1.0 plot on a 2D canvas.
 * opts:
 *   xRange: [xMin, xMax] (auto if omitted)
 *   yRange: [yMin, yMax] (auto if omitted)
 *   xLabel, yLabel: mathtext strings (drawn with drawMath)
 *   xDecimals, yDecimals: tick formatting precision
 *   series: [{ points: [{x,y}|[x,y]], color, width, dash, fillAlpha, markers }]
 *   cursor: number (x value for vertical cursor line)
 *   zeroLine: boolean (draw subtle y = 0 reference when inside yRange)
 *   pad: { l, r, t, b }
 * Returns mapping helpers { X, Y, invX, invY, box, xRange, yRange } or null if canvas hidden.
 */
export function drawPlot(cv, opts = {}) {
  const prep = prepCanvas(cv, opts.maxDpr || 2);
  if (!prep) return null;
  const { ctx, w, h } = prep;
  const C = opts.colors || readColors();
  const pad = Object.assign({ l: 46, r: 16, t: 16, b: 34 }, opts.pad || {});
  const L = pad.l, R = w - pad.r, T = pad.t, B = h - pad.b;
  if (R - L < 10 || B - T < 10) return null;

  const series = opts.series || [];
  const xRange = opts.xRange || computeBounds(series, "x", 0);
  const yRange = opts.yRange || computeBounds(series, "y", 0.08);
  const [x0, x1] = xRange, [y0, y1] = yRange;
  const dx = x1 - x0 || 1, dy = y1 - y0 || 1;
  const X = (x) => L + ((x - x0) / dx) * (R - L);
  const Y = (y) => B - ((y - y0) / dy) * (B - T);
  const invX = (px) => x0 + ((px - L) / (R - L)) * dx;
  const invY = (py) => y0 + ((B - py) / (B - T)) * dy;

  ctx.clearRect(0, 0, w, h);

  // Gridlines & niceTicks
  const xTicks = niceTicks(x0, x1, opts.xTicks || 6);
  const yTicks = niceTicks(y0, y1, opts.yTicks || 5);
  ctx.strokeStyle = C.gridline;
  ctx.lineWidth = 1;
  ctx.font = '11px "Space Mono", monospace';
  ctx.fillStyle = C.muted;
  const xd = opts.xDecimals ?? 1;
  const yd = opts.yDecimals ?? 1;

  for (const x of xTicks) {
    const px = X(x);
    if (px < L - 1 || px > R + 1) continue;
    ctx.beginPath(); ctx.moveTo(px, T); ctx.lineTo(px, B); ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillText(fmtNum(x, xd), px, B + 14);
  }
  for (const y of yTicks) {
    const py = Y(y);
    if (py < T - 1 || py > B + 1) continue;
    ctx.beginPath(); ctx.moveTo(L, py); ctx.lineTo(R, py); ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(fmtNum(y, yd), L - 6, py + 4);
  }

  // Zero axis reference when visible
  if (opts.zeroLine !== false && y0 < 0 && y1 > 0) {
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, Y(0)); ctx.lineTo(R, Y(0)); ctx.stroke();
  }

  // Clip & render series
  ctx.save();
  ctx.beginPath();
  ctx.rect(L, T, R - L, B - T);
  ctx.clip();

  for (const s of series) {
    const pts = s.points || s.data || [];
    if (!pts.length) continue;
    const col = C[s.color] || s.color || C.accent;

    // Optional shaded area to y = 0 (or fillTo)
    if (s.fillAlpha) {
      const base = Y(s.fillTo ?? 0);
      ctx.fillStyle = col;
      ctx.globalAlpha = s.fillAlpha;
      ctx.beginPath();
      let started = false, lastPx = L;
      for (let i = 0; i < pts.length; i++) {
        const px = X(Array.isArray(pts[i]) ? pts[i][0] : pts[i].x);
        const py = Y(Array.isArray(pts[i]) ? pts[i][1] : pts[i].y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        if (!started) { ctx.moveTo(px, base); ctx.lineTo(px, py); started = true; }
        else ctx.lineTo(px, py);
        lastPx = px;
      }
      if (started) { ctx.lineTo(lastPx, base); ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = 1;
    }

    // Stroke curve
    if (s.stroke !== false) {
      ctx.strokeStyle = col;
      ctx.lineWidth = s.width || 2;
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < pts.length; i++) {
        const vx = Array.isArray(pts[i]) ? pts[i][0] : pts[i].x;
        const vy = Array.isArray(pts[i]) ? pts[i][1] : pts[i].y;
        if (!Number.isFinite(vx) || !Number.isFinite(vy)) { pen = false; continue; }
        if (!pen) { ctx.moveTo(X(vx), Y(vy)); pen = true; }
        else ctx.lineTo(X(vx), Y(vy));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Optional square markers (DESIGN.md §10)
    if (s.markers) {
      ctx.fillStyle = col;
      const sz = s.markerSize || 4;
      const half = sz / 2;
      for (let i = 0; i < pts.length; i++) {
        const vx = Array.isArray(pts[i]) ? pts[i][0] : pts[i].x;
        const vy = Array.isArray(pts[i]) ? pts[i][1] : pts[i].y;
        if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
        ctx.fillRect(X(vx) - half, Y(vy) - half, sz, sz);
      }
    }
  }

  // Optional vertical cursor
  if (Number.isFinite(opts.cursor) && opts.cursor >= x0 && opts.cursor <= x1) {
    const cx = X(opts.cursor);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(cx, T); ctx.lineTo(cx, B); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // Plot frame & axis labels
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(L, T, R - L, B - T);
  if (opts.xLabel) drawMath(ctx, opts.xLabel, R, B + 28, { size: 11, align: "right", color: C.ink });
  if (opts.yLabel) drawMath(ctx, opts.yLabel, L + 4, T + 14, { size: 11, color: C.ink, halo: C.surface });

  return { X, Y, invX, invY, box: { L, R, T, B }, xRange, yRange };
}

/** Attach pointer scrubbing to a plot canvas using the latest mapping returned by drawPlot(). */
export function bindPlotScrub(cv, getMap, onScrub) {
  let down = false;
  const pick = (e) => {
    const m = getMap();
    if (!m) return;
    const r = cv.getBoundingClientRect();
    const x = Math.min(m.xRange[1], Math.max(m.xRange[0], m.invX(e.clientX - r.left)));
    const y = Math.min(m.yRange[1], Math.max(m.yRange[0], m.invY(e.clientY - r.top)));
    onScrub({ x, y, event: e });
  };
  cv.addEventListener("pointerdown", (e) => { down = true; cv.setPointerCapture?.(e.pointerId); pick(e); });
  cv.addEventListener("pointermove", (e) => { if (down) pick(e); });
  cv.addEventListener("pointerup", () => { down = false; });
  cv.addEventListener("pointercancel", () => { down = false; });
}
