// Sequence Lab · render.js
// Canvas drawing of Plane, Parts, Moduli, Field Paths, and Field Map views. Pure drawing: state comes in through `m`.
import { niceTicks, fmtNum, fmtSci } from "../../kit/kit.js";
import { drawMath } from "../../kit/mathtext.js";

export const MARGIN = { l: 48, t: 12, r: 14, b: 28 };
export const plotRect = (W, H) => ({ x0: MARGIN.l, y0: MARGIN.t, x1: W - MARGIN.r, y1: H - MARGIN.b });

function fmtTick(v, step) {
  if (v === 0) return "0";
  if (Math.abs(v) >= 1e6 || step < 1e-4) return fmtSci(v, 1);
  const d = Math.min(8, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  return fmtNum(v, d);
}
const stepOf = (ticks) => (ticks.length > 1 ? ticks[1] - ticks[0] : 1);
const text = (ctx, src, x, y, C, o = {}) =>
  drawMath(ctx, src, x, y, { size: 11, weight: 400, color: C.muted, halo: C.surface, ...o });

function frame(ctx, P, C) {
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);
}
function clip(ctx, P) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);
  ctx.clip();
}
function arrow(ctx, x0, y0, x1, y1, color, w) {
  const dx = x1 - x0,
    dy = y1 - y0,
    len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len,
    uy = dy / len,
    head = Math.min(10, len);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * head * 0.8, y1 - uy * head * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * 4, y1 - uy * head + ux * 4);
  ctx.lineTo(x1 - ux * head + uy * 4, y1 - uy * head - ux * 4);
  ctx.closePath();
  ctx.fill();
}

// ---------- complex plane base ----------
function planeBase(ctx, P, C, V, under) {
  const mx = (P.x0 + P.x1) / 2,
    my = (P.y0 + P.y1) / 2;
  const X = (re) => mx + (re - V.cx) * V.s,
    Y = (im) => my - (im - V.cy) * V.s;
  const reMin = V.cx - (mx - P.x0) / V.s,
    reMax = V.cx + (P.x1 - mx) / V.s,
    imMin = V.cy - (P.y1 - my) / V.s,
    imMax = V.cy + (my - P.y0) / V.s;

  const tx = niceTicks(reMin, reMax, Math.max(2, (P.x1 - P.x0) / 90));
  const step = stepOf(tx);
  const ty = [];
  for (let v = Math.ceil(imMin / step) * step; v <= imMax + step * 1e-9 && ty.length < 60; v += step)
    ty.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
  clip(ctx, P);
  if (under) under(ctx, { X, Y });
  ctx.strokeStyle = C.gridline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const v of tx) ctx.moveTo(Math.round(X(v)) + 0.5, P.y0), ctx.lineTo(Math.round(X(v)) + 0.5, P.y1);
  for (const v of ty) ctx.moveTo(P.x0, Math.round(Y(v)) + 0.5), ctx.lineTo(P.x1, Math.round(Y(v)) + 0.5);
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (reMin < 0 && reMax > 0) ctx.moveTo(X(0), P.y0), ctx.lineTo(X(0), P.y1);
  if (imMin < 0 && imMax > 0) ctx.moveTo(P.x0, Y(0)), ctx.lineTo(P.x1, Y(0));
  ctx.stroke();

  return { X, Y, tx, ty, step };
}
function planeEnd(ctx, P, C, b, xLabel = "Re", yLabel = "Im") {
  const { X, Y, tx, ty, step } = b;
  ctx.restore();
  frame(ctx, P, C);
  for (const v of tx) {
    const x = X(v);
    if (x > P.x0 + 10 && x < P.x1 - 10) text(ctx, fmtTick(v, step), x, P.y1 + 16, C, { align: "center" });
  }
  for (const v of ty) {
    const y = Y(v);
    if (y > P.y0 + 6 && y < P.y1 - 4) text(ctx, fmtTick(v, step), P.x0 - 6, y + 4, C, { align: "right" });
  }
  text(ctx, xLabel, P.x1 - 8, P.y1 - 6, C, { align: "right", color: C.ink, weight: 700, size: 12 });
  text(ctx, yLabel, P.x0 + 6, P.y0 + 14, C, { color: C.ink, weight: 700, size: 12 });
}

// ---------- Plane view ----------
export function fitView(m, P) {
  const { s, k, frame, escapeR } = m;
  const kEnd = frame === "all" ? s.count - 1 : k;
  let a = 0,
    b = 0,
    c = 0,
    d = 0;
  // Ignore wildly escaped points when auto-framing so the bounded part of the orbit stays readable
  const cap = escapeR > 0 ? Math.max(escapeR * 4, 20) : 1e6;
  let any = false;
  for (let i = 0; i <= kEnd; i++) {
    const x = s.zRe[i],
      y = s.zIm[i];
    if (Math.hypot(x, y) > cap && i > 0) continue;
    if (!any) {
      a = b = x;
      c = d = y;
      any = true;
    } else {
      if (x < a) a = x;
      if (x > b) b = x;
      if (y < c) c = y;
      if (y > d) d = y;
    }
  }
  // Keep active parameter handles (c, a) in view when auto-framing if they are within reasonable range
  if (m.uses) {
    for (const [name, pt] of [["c", m.c], ["a", m.a]]) {
      if (!m.uses.has(name) || !pt || Math.hypot(pt[0], pt[1]) > cap) continue;
      if (pt[0] < a) a = pt[0];
      if (pt[0] > b) b = pt[0];
      if (pt[1] < c) c = pt[1];
      if (pt[1] > d) d = pt[1];
    }
  }
  // Include origin lightly if close
  if (a > 0 && a < 2) a = 0;
  if (b < 0 && b > -2) b = 0;
  if (c > 0 && c < 2) c = 0;
  if (d < 0 && d > -2) d = 0;
  const pad = 34,
    pw = P.x1 - P.x0,
    ph = P.y1 - P.y0;
  let rw = b - a,
    rh = d - c;
  if (rw < 1e-9 && rh < 1e-9) rw = rh = 2;
  m.V.s = Math.min((pw - 2 * pad) / Math.max(rw, 1e-300), (ph - 2 * pad) / Math.max(rh, 1e-300));
  m.V.cx = (a + b) / 2;
  m.V.cy = (c + d) / 2;
}

function drawDiamond(ctx, x, y, r, fill, stroke, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function planeHandles(m, W, H, C = {}) {
  const P = plotRect(W, H),
    { s, V, uses } = m;
  const mx = (P.x0 + P.x1) / 2,
    my = (P.y0 + P.y1) / 2;
  const X = (re) => mx + (re - V.cx) * V.s,
    Y = (im) => my - (im - V.cy) * V.s;
  const out = [];
  if (s && s.mode === "recurrence" && m.z0) {
    out.push({ key: "z0", label: "z_0", re: m.z0[0], im: m.z0[1], x: X(m.z0[0]), y: Y(m.z0[1]), color: C.tile2 || "#FFD23F" });
  }
  if (uses && uses.has("a") && m.a) {
    out.push({ key: "a", label: "a", re: m.a[0], im: m.a[1], x: X(m.a[0]), y: Y(m.a[1]), color: C.acc || "#B42BA0" });
  }
  if (uses && uses.has("c") && m.c) {
    out.push({ key: "c", label: "c", re: m.c[0], im: m.c[1], x: X(m.c[0]), y: Y(m.c[1]), color: C.accent || "#0B7A6C" });
  }
  return out;
}

export function planeHandleHit(m, W, H, x, y, hitR = 16) {
  const handles = planeHandles(m, W, H);
  // Reverse order gives priority c > a > z0 when two handles overlap
  let best = null,
    bd = hitR * hitR;
  for (let i = handles.length - 1; i >= 0; i--) {
    const h = handles[i];
    const dd = (h.x - x) * (h.x - x) + (h.y - y) * (h.y - y);
    if (dd < bd) (bd = dd), (best = h.key);
  }
  return best;
}

export function mapHandleHit(F, pt, W, H, x, y, hitR = 18) {
  if (!F || !F.s || !pt) return false;
  const P = plotRect(W, H);
  const mx = (P.x0 + P.x1) / 2,
    my = (P.y0 + P.y1) / 2;
  const px = mx + (pt[0] - F.cx) * F.s,
    py = my - (pt[1] - F.cy) * F.s;
  return (px - x) * (px - x) + (py - y) * (py - y) <= hitR * hitR;
}

export function drawPlane(ctx, W, H, C, m) {
  const P = plotRect(W, H),
    { s, k, V, opts } = m;
  if (m.frame !== "free") fitView(m, P);
  const base = planeBase(ctx, P, C, V);
  const { X, Y } = base;

  // optional escape radius circle
  if (s.mode === "recurrence" && m.escapeR > 0 && opts.circle) {
    const rad = m.escapeR * V.s;
    if (rad > 2 && rad < 20000) {
      ctx.save();
      ctx.strokeStyle = C.muted;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(X(0), Y(0), rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // orbit polygonal path
  if (opts.line && k > 0) {
    ctx.strokeStyle = C.pos;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(X(s.zRe[0]), Y(s.zIm[0]));
    for (let i = 1; i <= k; i++) ctx.lineTo(X(s.zRe[i]), Y(s.zIm[i]));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // points
  if (opts.dots && k <= 800) {
    ctx.fillStyle = C.pos;
    for (let i = 0; i <= k; i++) ctx.fillRect(X(s.zRe[i]) - 2, Y(s.zIm[i]) - 2, 4, 4);
  }

  // detected limit or periodic cycle
  if (opts.limit && m.beh) {
    if (m.beh.kind === "limit" || m.beh.kind === "estimate") {
      const ex = X(m.beh.value[0]),
        ey = Y(m.beh.value[1]);
      ctx.strokeStyle = C.vel;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(X(s.zRe[k]), Y(s.zIm[k]));
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
      ctx.strokeRect(ex - 6, ey - 6, 12, 12);
      text(ctx, "L", ex + 10, ey - 8, C, { color: C.vel, weight: 700, size: 12 });
    } else if (m.beh.kind === "cycle") {
      const pts = m.beh.points;
      ctx.strokeStyle = C.vel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]));
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = C.vel;
      for (const p of pts) ctx.fillRect(X(p[0]) - 3.5, Y(p[1]) - 3.5, 7, 7);
    }
  }

  // last step vector z_{n-1} -> z_n
  const px = X(s.zRe[k]),
    py = Y(s.zIm[k]);
  if (opts.step && k > 0) {
    const bx = X(s.zRe[k - 1]),
      by = Y(s.zIm[k - 1]);
    arrow(ctx, bx, by, px, py, C.force, 2.5);
  }

  // current point z_n
  ctx.fillStyle = C.pos;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.fillRect(px - 5, py - 5, 10, 10);
  ctx.strokeRect(px - 5, py - 5, 10, 10);
  text(ctx, `z_{${m.n}}`, px + 9, py + 17, C, { color: C.pos, weight: 700, size: 12 });

  // draggable parameter handles (z_0, a, c)
  const handles = planeHandles(m, W, H, C);
  for (const h of handles) {
    const active = m.activeHandle === h.key;
    const hovered = m.hoverHandle === h.key;
    if (active || hovered) {
      drawDiamond(ctx, h.x, h.y, 11.5, null, C.surface, 4);
      drawDiamond(ctx, h.x, h.y, 11.5, null, C.ink, 2);
    }
    drawDiamond(ctx, h.x, h.y, active ? 8 : 7, h.color, C.ink, 2);
    const lbl = active && m.fmtC ? `${h.label} = ${m.fmtC(h.re, h.im, 3)}` : h.label;
    text(ctx, lbl, h.x + 11, h.y - 8, C, { color: C.ink, weight: 700, size: 12 });
  }

  // hover: nearest orbit point (only when not hovering/dragging a parameter handle)
  if (m.hover && !m.hoverHandle && !m.activeHandle) {
    let best = -1,
      bd = 14 * 14;
    for (let i = 0; i <= k; i++) {
      const dx = X(s.zRe[i]) - m.hover.x,
        dy = Y(s.zIm[i]) - m.hover.y,
        dd = dx * dx + dy * dy;
      if (dd < bd) (bd = dd), (best = i);
    }
    if (best >= 0) {
      const hx = X(s.zRe[best]),
        hy = Y(s.zIm[best]);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(hx - 6, hy - 6, 12, 12);
      text(ctx, `z_{${s.n0 + best}}`, hx + 10, hy - 9, C, { color: C.ink, weight: 700, size: 12 });
    }
  }
  planeEnd(ctx, P, C, base);
}

// ---------- Parts & Moduli vs n ----------
function plotVsN(ctx, W, H, C, m, lines, log, refLines) {
  const P = plotRect(W, H),
    { s, k } = m;
  const kEnd = m.frame === "all" ? s.count - 1 : k;
  let x0 = s.n0,
    x1 = s.n0 + kEnd;
  if (x1 - x0 < 1) (x0 -= 0.5), (x1 += 0.5);
  let lo = Infinity,
    hi = -Infinity;
  const f = (v) => (log ? (v > 0 ? Math.log10(v) : NaN) : v);
  for (const ln of lines) {
    for (let i = 0; i <= kEnd; i++) {
      const v = f(ln.get(i));
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  }
  if (!(hi >= lo)) (lo = -1), (hi = 1);
  if (!log) {
    for (const r of refLines) {
      if (r.v < lo) lo = r.v;
      if (r.v > hi) hi = r.v;
    }
  }
  if (hi - lo < (log ? 1 : 1e-12)) {
    const pad = log ? 0.6 : 1;
    lo -= pad;
    hi += pad;
  }
  const padY = (hi - lo) * 0.08;
  lo -= log ? padY * 0.5 : padY;
  hi += log ? padY * 0.5 : padY;
  const X = (n) => P.x0 + ((n - x0) / (x1 - x0)) * (P.x1 - P.x0),
    Y = (v) => P.y1 - ((v - lo) / (hi - lo)) * (P.y1 - P.y0);

  const tx = niceTicks(x0, x1, Math.max(2, (P.x1 - P.x0) / 70));
  let ty, yLabel;
  if (log) {
    const a = Math.ceil(lo),
      b = Math.floor(hi);
    const step = Math.max(1, Math.ceil((b - a + 1) / 6));
    ty = [];
    for (let e = a; e <= b; e += step) ty.push(e);
    yLabel = (e) => `10^{${e}}`;
  } else {
    ty = niceTicks(lo, hi, Math.max(2, (P.y1 - P.y0) / 55));
    const st = stepOf(ty);
    yLabel = (v) => fmtTick(v, st);
  }

  clip(ctx, P);
  ctx.strokeStyle = C.gridline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const v of tx) ctx.moveTo(Math.round(X(v)) + 0.5, P.y0), ctx.lineTo(Math.round(X(v)) + 0.5, P.y1);
  for (const v of ty) ctx.moveTo(P.x0, Math.round(Y(v)) + 0.5), ctx.lineTo(P.x1, Math.round(Y(v)) + 0.5);
  ctx.stroke();
  if (!log && lo < 0 && hi > 0) {
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(P.x0, Y(0));
    ctx.lineTo(P.x1, Y(0));
    ctx.stroke();
  }
  // reference horizontal lines (limit or escape radius)
  for (const r of refLines) {
    const rv = f(r.v);
    if (!Number.isFinite(rv)) continue;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(P.x0, Y(rv));
    ctx.lineTo(P.x1, Y(rv));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // cursor hairline
  const cx = X(s.n0 + k);
  ctx.strokeStyle = C.ink;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, P.y0);
  ctx.lineTo(cx, P.y1);
  ctx.stroke();
  ctx.globalAlpha = 1;

  for (const ln of lines) {
    ctx.strokeStyle = ln.color;
    ctx.fillStyle = ln.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= kEnd; i++) {
      const v = f(ln.get(i));
      if (!Number.isFinite(v)) {
        started = false;
        continue;
      }
      const px = X(s.n0 + i),
        py = Y(v);
      if (!started) (ctx.moveTo(px, py), (started = true));
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    if (kEnd <= 160) {
      for (let i = 0; i <= kEnd; i++) {
        const v = f(ln.get(i));
        if (Number.isFinite(v)) ctx.fillRect(X(s.n0 + i) - 2, Y(v) - 2, 4, 4);
      }
    }
    const kv = f(ln.get(k));
    if (Number.isFinite(kv)) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(cx - 4.5, Y(kv) - 4.5, 9, 9);
      ctx.strokeRect(cx - 4.5, Y(kv) - 4.5, 9, 9);
    }
  }
  ctx.restore();
  frame(ctx, P, C);
  const stx = stepOf(tx);
  for (const v of tx) {
    const x = X(v);
    if (x > P.x0 + 10 && x < P.x1 - 10) text(ctx, fmtTick(v, stx), x, P.y1 + 16, C, { align: "center" });
  }
  for (const v of ty) {
    const y = Y(v);
    if (y > P.y0 + 6 && y < P.y1 - 4) text(ctx, yLabel(v), P.x0 - 6, y + 4, C, { align: "right" });
  }
  text(ctx, "n", P.x1 - 8, P.y1 - 6, C, { align: "right", color: C.ink, weight: 700, size: 12 });
}

export function drawParts(ctx, W, H, C, m) {
  const { s, legend, beh, opts } = m;
  const lines = [];
  const refs = [];
  const lim = opts.limit && beh && (beh.kind === "limit" || beh.kind === "estimate") ? beh.value : null;
  if (legend.re) {
    lines.push({ color: C.pos, get: (i) => s.zRe[i] });
    if (lim) refs.push({ color: C.pos, v: lim[0] });
  }
  if (legend.im) {
    lines.push({ color: C.acc, get: (i) => s.zIm[i] });
    if (lim) refs.push({ color: C.acc, v: lim[1] });
  }
  plotVsN(ctx, W, H, C, m, lines, false, refs);
}

export function drawMod(ctx, W, H, C, m) {
  const { s, legend, opts, escapeR } = m;
  const lines = [];
  const refs = [];
  if (legend.z) lines.push({ color: C.pos, get: (i) => Math.hypot(s.zRe[i], s.zIm[i]) });
  if (legend.d) lines.push({ color: C.force, get: (i) => (i > 0 ? Math.hypot(s.dRe[i], s.dIm[i]) : NaN) });
  if (s.mode === "recurrence" && escapeR > 0 && opts.circle) refs.push({ color: C.muted, v: escapeR });
  plotVsN(ctx, W, H, C, m, lines, opts.log, refs);
}

// ---------- Field Map (Mandelbrot / Julia / Value domain colouring) ----------
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) (r = c), (g = x);
  else if (h < 120) (r = x), (g = c);
  else if (h < 180) (g = c), (b = x);
  else if (h < 240) (g = x), (b = c);
  else if (h < 300) (r = x), (b = c);
  else (r = c), (b = x);
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [30, 20, 35];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function paintMapImage(mf, mmode, C, dark) {
  const { cols, rows } = mf;
  const c = document.createElement("canvas");
  c.width = cols;
  c.height = rows;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(cols, rows);
  const d = img.data;
  const inkRgb = parseHex(C.ink);
  const bgRgb = dark ? [16, 10, 22] : [26, 12, 24];

  for (let i = 0, N = cols * rows; i < N; i++) {
    let r, g, b;
    if (mmode === "escape") {
      const e = mf.esc[i];
      if (e < 0 && !mf.bad[i]) {
        // Bounded (inside Mandelbrot / Julia set)
        r = bgRgb[0];
        g = bgRgb[1];
        b = bgRgb[2];
      } else {
        const t = Math.log1p(Math.max(0, e));
        const hue = (210 + t * 88) % 360;
        const sat = 0.78;
        const light = dark ? 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.1 - 0.8)) : 0.38 + 0.42 * (0.5 + 0.5 * Math.sin(t * 2.1 - 0.8));
        [r, g, b] = hslToRgb(hue, sat, light);
      }
    } else {
      // Domain colouring of z_N
      if (mf.bad[i]) {
        r = inkRgb[0];
        g = inkRgb[1];
        b = inkRgb[2];
      } else {
        const re = mf.zRe[i],
          im = mf.zIm[i];
        const mag = Math.hypot(re, im);
        const hue = (Math.atan2(im, re) * 180) / Math.PI;
        const light = 0.18 + 0.68 * (2 / Math.PI) * Math.atan(0.6 * mag);
        [r, g, b] = hslToRgb(hue, 0.72, light);
      }
    }
    const o = i * 4;
    d[o] = r;
    d[o + 1] = g;
    d[o + 2] = b;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: c, cx: mf.cx, cy: mf.cy, dx: mf.dx, cols, rows };
}

export function drawMap(ctx, W, H, C, m) {
  const P = plotRect(W, H),
    { F, shown, pt, hover, grid, sweep, seq, k, showOrbit } = m;
  const base = planeBase(ctx, P, C, F, (ctx, { X, Y }) => {
    if (!shown) return;
    const w = shown.cols * shown.dx,
      h = shown.rows * shown.dx;
    const x0 = X(shown.cx - w / 2),
      y0 = Y(shown.cy + h / 2);
    const x1 = X(shown.cx + w / 2),
      y1 = Y(shown.cy - h / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(shown.canvas, x0, y0, x1 - x0, y1 - y0);
  });
  const { X, Y } = base;

  // Dashed square showing the Paths grid window
  if (grid) {
    const gx0 = X(grid.cx - grid.r),
      gy0 = Y(grid.cy + grid.r),
      gx1 = X(grid.cx + grid.r),
      gy1 = Y(grid.cy - grid.r);
    ctx.strokeStyle = C.surface;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    ctx.setLineDash([]);
  }

  // Optional live orbit overlay on top of the map!
  if (showOrbit && seq && k > 0) {
    ctx.strokeStyle = C.surface;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(X(seq.zRe[0]), Y(seq.zIm[0]));
    for (let i = 1; i <= k; i++) ctx.lineTo(X(seq.zRe[i]), Y(seq.zIm[i]));
    ctx.stroke();

    ctx.strokeStyle = C.tile2 || C.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(X(seq.zRe[0]), Y(seq.zIm[0]));
    for (let i = 1; i <= k; i++) ctx.lineTo(X(seq.zRe[i]), Y(seq.zIm[i]));
    ctx.stroke();

    ctx.fillStyle = C.tile2 || C.accent;
    for (let i = 0; i <= Math.min(k, 200); i++) {
      ctx.fillRect(X(seq.zRe[i]) - 2, Y(seq.zIm[i]) - 2, 4, 4);
    }
  }

  // Selected c or z0 crosshair (draggable handle)
  const px = X(pt[0]),
    py = Y(pt[1]);
  const mapActive = m.activeHandle === sweep || m.hoverHandle === sweep;
  if (mapActive) {
    drawDiamond(ctx, px, py, 12, null, C.surface, 4);
    drawDiamond(ctx, px, py, 12, null, C.ink, 2);
  }
  ctx.strokeStyle = C.surface;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px - 9, py);
  ctx.lineTo(px + 9, py);
  ctx.moveTo(px, py - 9);
  ctx.lineTo(px, py + 9);
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 8, py);
  ctx.lineTo(px + 8, py);
  ctx.moveTo(px, py - 8);
  ctx.lineTo(px, py + 8);
  ctx.stroke();
  const ptLbl = sweep === "z0" ? "z_0" : "c";
  const fullLbl = m.activeHandle === sweep ? `${ptLbl} = ${m.fmtC(pt[0], pt[1], 3)}` : ptLbl;
  text(ctx, fullLbl, px + 11, py - 9, C, { color: C.ink, weight: 700, size: 12 });

  // Hover coordinates
  if (hover) {
    const mx = (P.x0 + P.x1) / 2,
      my = (P.y0 + P.y1) / 2;
    const re = F.cx + (hover.x - mx) / F.s,
      im = F.cy - (hover.y - my) / F.s;
    text(ctx, `${ptLbl} = ${m.fmtC(re, im, 3)}`, Math.min(P.x1 - 150, Math.max(P.x0 + 8, hover.x + 12)), Math.max(P.y0 + 18, hover.y - 10), C, { color: C.ink, weight: 700, size: 11 });
  }

  const xLbl = sweep === "z0" ? "Re z_0" : "Re c";
  const yLbl = sweep === "z0" ? "Im z_0" : "Im c";
  planeEnd(ctx, P, C, base, xLbl, yLbl);
}

// ---------- Field Paths (grid of orbits) ----------
function cellColor(field, c, dark) {
  const side = field.side;
  const i = c % side,
    j = Math.floor(c / side);
  const u = side > 1 ? i / (side - 1) : 0.5,
    v = side > 1 ? j / (side - 1) : 0.5;
  const hue = (u * 300 + v * 60) % 360;
  const light = dark ? 0.52 + 0.2 * (1 - v) : 0.36 + 0.18 * (1 - v);
  return `hsl(${hue.toFixed(0)}, 74%, ${(light * 100).toFixed(0)}%)`;
}

function fitField(m, P) {
  const { field, k, frame } = m;
  const kUse = Math.min(frame === "all" ? field.kDone : k, field.kDone);
  if (kUse < 0) return;
  const M = field.side * field.side;
  let a = Infinity,
    b = -Infinity,
    c0 = Infinity,
    d = -Infinity;
  const cap = field.escapeR > 0 ? Math.max(field.escapeR * 2.5, 10) : 1e5;
  for (let cell = 0; cell < M; cell++) {
    if (!field.isBounded(cell, kUse)) continue;
    const base = cell * field.len;
    const end = Math.min(kUse, field.count[cell] - 1);
    for (let i = 0; i <= end; i++) {
      const x = field.zRe[base + i],
        y = field.zIm[base + i];
      if (Math.hypot(x, y) > cap) continue;
      if (x < a) a = x;
      if (x > b) b = x;
      if (y < c0) c0 = y;
      if (y > d) d = y;
    }
  }
  if (!(b >= a)) {
    a = -2;
    b = 2;
    c0 = -2;
    d = 2;
  }
  const pad = 32,
    pw = P.x1 - P.x0,
    ph = P.y1 - P.y0;
  const rw = Math.max(b - a, 1e-3),
    rh = Math.max(d - c0, 1e-3);
  m.V.s = Math.min((pw - 2 * pad) / rw, (ph - 2 * pad) / rh);
  m.V.cx = (a + b) / 2;
  m.V.cy = (c0 + d) / 2;
}

const insetRect = (P) => ({ x: P.x0 + 10, y: P.y0 + 10, s: 76 });

export function drawField(ctx, W, H, C, m) {
  const P = plotRect(W, H),
    { field, k, V, mode, pt, dark } = m;
  const kUse = Math.min(k, field.kDone);
  if (m.frame !== "free" && kUse >= 0) fitField(m, P);
  const base = planeBase(ctx, P, C, V);
  const { X, Y } = base;
  const M = field.side * field.side;

  // Find closest cell to current selected pt
  let sel = -1,
    selD = Infinity;
  for (let c = 0; c < M; c++) {
    const d = Math.hypot(field.pRe[c] - pt[0], field.pIm[c] - pt[1]);
    if (d < selD) (selD = d), (sel = c);
  }
  if (selD > (field.r * 1.5) / Math.max(1, field.side - 1)) sel = -1;

  if (kUse >= 0) {
    // Draw escaped paths first (faint), then bounded paths
    for (const pass of [0, 1]) {
      for (let c = 0; c < M; c++) {
        const bnd = field.isBounded(c, kUse);
        if ((pass === 0 && bnd) || (pass === 1 && !bnd)) continue;
        const end = Math.min(kUse, field.count[c] - 1);
        if (end < 0) continue;
        const baseIdx = c * field.len;
        const col = mode === "conv" ? (bnd ? C.vel : C.force) : cellColor(field, c, dark);
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.globalAlpha = c === sel ? 1 : bnd ? 0.72 : 0.16;
        ctx.lineWidth = c === sel ? 2.5 : 1.25;
        if (m.opts.line && end > 0) {
          ctx.beginPath();
          ctx.moveTo(X(field.zRe[baseIdx]), Y(field.zIm[baseIdx]));
          for (let i = 1; i <= end; i++) ctx.lineTo(X(field.zRe[baseIdx + i]), Y(field.zIm[baseIdx + i]));
          ctx.stroke();
        }
        const ex = X(field.zRe[baseIdx + end]),
          ey = Y(field.zIm[baseIdx + end]);
        const sz = c === sel ? 7 : 4;
        ctx.fillRect(ex - sz / 2, ey - sz / 2, sz, sz);
        if (c === sel) {
          ctx.strokeStyle = C.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(ex - sz / 2, ey - sz / 2, sz, sz);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // Mini-map inset of grid points at top-left
  const I = insetRect(P);
  ctx.fillStyle = C.surface;
  ctx.fillRect(I.x, I.y, I.s, I.s);
  const cellPx = I.s / Math.max(1, field.side);
  for (let c = 0; c < M; c++) {
    const i = c % field.side,
      j = Math.floor(c / field.side);
    const bnd = kUse >= 0 ? field.isBounded(c, kUse) : true;
    ctx.fillStyle = mode === "conv" ? (bnd ? C.vel : C.force) : cellColor(field, c, dark);
    ctx.globalAlpha = bnd ? 0.92 : 0.3;
    ctx.fillRect(I.x + i * cellPx, I.y + j * cellPx, Math.ceil(cellPx), Math.ceil(cellPx));
    if (c === sel) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(I.x + i * cellPx, I.y + j * cellPx, cellPx, cellPx);
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(I.x, I.y, I.s, I.s);

  planeEnd(ctx, P, C, base);
}

export function insetHit(m, W, H, x, y) {
  const P = plotRect(W, H),
    I = insetRect(P);
  if (x < I.x || x > I.x + I.s || y < I.y || y > I.y + I.s) return -2;
  const side = m.field.side;
  const i = Math.min(side - 1, Math.max(0, Math.floor(((x - I.x) / I.s) * side)));
  const j = Math.min(side - 1, Math.max(0, Math.floor(((y - I.y) / I.s) * side)));
  return j * side + i;
}

export function fieldHit(m, W, H, x, y) {
  const P = plotRect(W, H),
    { field, k, V } = m;
  const kUse = Math.min(k, field.kDone);
  if (kUse < 0) return -1;
  const mx = (P.x0 + P.x1) / 2,
    my = (P.y0 + P.y1) / 2;
  const X = (re) => mx + (re - V.cx) * V.s,
    Y = (im) => my - (im - V.cy) * V.s;
  let best = -1,
    bd = 18 * 18;
  const M = field.side * field.side;
  for (let c = 0; c < M; c++) {
    const end = Math.min(kUse, field.count[c] - 1);
    if (end < 0) continue;
    const base = c * field.len;
    const dx = X(field.zRe[base + end]) - x,
      dy = Y(field.zIm[base + end]) - y,
      dd = dx * dx + dy * dy;
    if (dd < bd) (bd = dd), (best = c);
  }
  return best;
}
