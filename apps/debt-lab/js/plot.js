// Debt Lab · plot.js
// Canvas renderer for the over-time trajectory and the interactive cobweb diagram (DESIGN.md §10–11).
import { niceTicks, fmtNum, t } from "../../kit/kit.js";
import { PRESETS, stepK, simulate, fixedPoint, classify } from "./model.js";

const FONT = '"Space Mono", ui-monospace, monospace';

function seriesColor(status, C) {
  if (status === "converges") return C.vel;
  if (status === "falls" || status === "steady") return C.pos;
  return C.force;
}

function haloText(ctx, text, x, y, C, align = "left", baseline = "middle", size = 11.5, bold = true) {
  ctx.font = `${bold ? "700" : "400"} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = C.surface;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

/** Resize the canvas only when its CSS size or DPR changes (DESIGN.md §4). */
export function ensureCanvasSize(cv, size) {
  const rect = size || cv.getBoundingClientRect();
  const dpr = size?.dpr || Math.min(window.devicePixelRatio || 1, 2.5);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  return { w: rect.width, h: rect.height, dpr };
}

/** Target bounds for the cobweb square: auto-zoomed around d0, trajectory and d*, or fixed [0, 220]. */
export function computeCobwebBounds(S, series, fp) {
  if (!S.cobwebAutoZoom) {
    return { min: 0, max: 220 };
  }
  const vals = [S.d0, series[series.length - 1], series[Math.min(S.shown, series.length - 1)]];
  if (fp.value !== null && fp.value >= -20 && fp.value <= 260) {
    vals.push(fp.value);
  }
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const span = Math.max(24, hi - lo);
  const margin = span * 0.22;
  lo = Math.floor((lo - margin) / 10) * 10;
  hi = Math.ceil((hi + margin) / 10) * 10;
  if (hi - lo < 40) {
    const mid = (lo + hi) / 2;
    lo = Math.floor((mid - 20) / 10) * 10;
    hi = Math.ceil((mid + 20) / 10) * 10;
  }
  if (lo < 0 && Math.min(...vals) >= 0) lo = 0;
  return { min: lo, max: hi };
}

/** Compute the shared plot geometry so pointer hit-testing and drawing always agree. */
export function getPlotLayout(w, h, S, series, fp) {
  const compact = w < 480;
  const pad = {
    l: compact ? 44 : 56,
    r: compact ? 20 : 34,
    t: 30,
    b: compact ? 36 : 44,
  };

  if (S.view === "cobweb") {
    const side = Math.max(80, Math.min(w - pad.l - pad.r, h - pad.t - pad.b));
    const left = Math.round((w - side) / 2 + (pad.l - pad.r) / 2);
    const top = Math.round(pad.t + (h - pad.t - pad.b - side) / 2);
    const bounds = S.cobwebView || computeCobwebBounds(S, series, fp);
    const minVal = bounds.min;
    const maxVal = bounds.max;
    const span = Math.max(10, maxVal - minVal);
    return {
      mode: "cobweb",
      x0: left,
      y0: top,
      pw: side,
      ph: side,
      xMin: minVal,
      xMax: maxVal,
      yMin: minVal,
      yMax: maxVal,
      toX: (v) => left + ((v - minVal) / span) * side,
      toY: (v) => top + side - ((v - minVal) / span) * side,
      fromX: (px) => minVal + ((px - left) / side) * span,
    };
  }

  const pw = Math.max(80, w - pad.l - pad.r);
  const ph = Math.max(80, h - pad.t - pad.b);
  let yPeak = Math.max(200, S.d0 + 20);
  for (const v of series) if (Number.isFinite(v)) yPeak = Math.max(yPeak, v);
  if (S.showCompare) {
    for (const p of Object.values(PRESETS)) {
      const s = simulate({ ...p, years: S.years });
      yPeak = Math.max(yPeak, s[s.length - 1]);
    }
  }
  const yMax = Math.min(360, Math.ceil((yPeak + 12) / 20) * 20);
  const yMin = 0;

  return {
    mode: "time",
    x0: pad.l,
    y0: pad.t,
    pw,
    ph,
    xMin: 0,
    xMax: S.years,
    yMin,
    yMax,
    toX: (n) => pad.l + (n / S.years) * pw,
    toY: (v) => pad.t + ph - ((v - yMin) / (yMax - yMin)) * ph,
    fromX: (px) => ((px - pad.l) / pw) * S.years,
  };
}

// size: { width, height } of a canvas that is not in the page (the picture of the other view)
export function drawStage(cv, S, C, size) {
  const { w, h, dpr } = ensureCanvasSize(cv, size);
  if (w < 10 || h < 10) return null;
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const series = simulate(S);
  const fp = fixedPoint(S.r, S.g, S.s);
  const status = classify(series, fp);
  const L = getPlotLayout(w, h, S, series, fp);

  // Plot frame background & grid
  ctx.fillStyle = C.surface;
  ctx.fillRect(L.x0, L.y0, L.pw, L.ph);

  const yTicks = niceTicks(L.yMin, L.yMax, 6);
  const xTicks =
    L.mode === "cobweb"
      ? niceTicks(L.xMin, L.xMax, 5)
      : niceTicks(0, S.years, Math.min(8, S.years)).filter((v) => Math.abs(v - Math.round(v)) < 1e-6);

  ctx.strokeStyle = C.gridline;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  for (const yt of yTicks) {
    if (yt <= L.yMin || yt >= L.yMax) continue;
    const py = L.toY(yt);
    ctx.beginPath();
    ctx.moveTo(L.x0, py);
    ctx.lineTo(L.x0 + L.pw, py);
    ctx.stroke();
  }
  for (const xt of xTicks) {
    if (xt <= L.xMin || xt >= L.xMax) continue;
    const px = L.toX(xt);
    ctx.beginPath();
    ctx.moveTo(px, L.y0);
    ctx.lineTo(px, L.y0 + L.ph);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Clip content inside plot frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.x0, L.y0, L.pw, L.ph);
  ctx.clip();

  if (L.mode === "time") {
    drawTimePlot(ctx, L, S, C, series, fp, status);
  } else {
    drawCobwebPlot(ctx, L, S, C, series, fp, status);
  }
  ctx.restore();

  // Plot border (1.5 px ink, DESIGN.md §10)
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(L.x0, L.y0, L.pw, L.ph);

  // Tick labels
  ctx.fillStyle = C.muted;
  ctx.font = `400 11px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const yt of yTicks) {
    if (yt < L.yMin || yt > L.yMax) continue;
    ctx.fillText(`${Math.round(yt)}%`, L.x0 - 6, L.toY(yt));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const xt of xTicks) {
    if (xt < L.xMin || xt > L.xMax) continue;
    const label = L.mode === "cobweb" ? `${Math.round(xt)}%` : String(Math.round(xt));
    ctx.fillText(label, L.toX(xt), L.y0 + L.ph + 6);
  }

  // Axis titles
  ctx.fillStyle = C.ink;
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(t(L.mode === "cobweb" ? "axis.dn" : "axis.year"), L.x0 + L.pw, L.y0 + L.ph + 22);
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  const yAxisKey = L.mode === "cobweb" ? (S.cobwebStep5 ? "axis.dn5" : "axis.dn1") : "axis.debt";
  ctx.fillText(t(yAxisKey), L.x0, L.y0 - 6);

  return { layout: L, series, fp, status };
}

function drawTimePlot(ctx, L, S, C, series, fp, status) {
  // Reference lines (60% EU and 100% GDP)
  if (S.showRefs) {
    for (const [val, key] of [
      [60, "plot.ref60"],
      [100, "plot.ref100"],
    ]) {
      if (val > L.yMin && val < L.yMax) {
        const py = L.toY(val);
        ctx.strokeStyle = C.muted;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(L.x0, py);
        ctx.lineTo(L.x0 + L.pw, py);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = C.muted;
        haloText(ctx, t(key), L.x0 + 6, py - 8, C, "left", "middle", 10, false);
      }
    }
  }

  // Comparison ghosts for presets A, B, C, C*
  if (S.showCompare) {
    const keys = [
      ["A", "A", C.ek],
      ["B", "B", C.pos],
      ["C", "C", C.vel],
      ["Cstar", "C*", C.force],
    ];
    for (const [id, tag, col] of keys) {
      if (S.activePreset === id) continue;
      const p = PRESETS[id];
      const ghost = simulate({ ...p, years: S.years });
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let i = 0; i < ghost.length; i++) {
        const px = L.toX(i);
        const py = L.toY(ghost[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const lastY = Math.max(L.y0 + 10, Math.min(L.y0 + L.ph - 10, L.toY(ghost[ghost.length - 1])));
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = col;
      haloText(ctx, tag, L.x0 + L.pw - 6, lastY, C, "right", "middle", 10.5, true);
      ctx.restore();
    }
  }

  // Fixed point horizontal line
  if (S.showFixed && fp.value !== null && fp.value >= L.yMin && fp.value <= L.yMax) {
    const py = L.toY(fp.value);
    const col = fp.kind === "attracting" ? C.vel : C.ek;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(L.x0, py);
    ctx.lineTo(L.x0 + L.pw, py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = col;
    const tag = `d* = ${fmtNum(fp.value, 1)}% (${t(fp.kind === "attracting" ? "dyn.attracting" : "dyn.repelling")})`;
    haloText(ctx, tag, L.x0 + L.pw * 0.5, py - 10, C, "center", "middle", 10.5, true);
  }

  const mainCol = seriesColor(status, C);

  // Full trajectory preview (faint dashed beyond S.shown)
  if (S.shown < series.length - 1) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = S.shown; i < series.length; i++) {
      const px = L.toX(i);
      const py = L.toY(series[i]);
      if (i === S.shown) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Active series up to S.shown
  ctx.strokeStyle = mainCol;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let i = 0; i <= S.shown; i++) {
    const px = L.toX(i);
    const py = L.toY(series[i]);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Sampled square markers (data-logger look, DESIGN.md §10)
  for (let i = 0; i <= S.shown; i++) {
    const px = L.toX(i);
    const py = L.toY(series[i]);
    const isEnd = i === S.shown;
    const r = isEnd ? 4.5 : 2.6;
    ctx.fillStyle = isEnd ? C.tile2 : mainCol;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
    if (isEnd) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px - r, py - r, r * 2, r * 2);
    }
  }

  // Hover hairline & readout
  if (S.hoverYear !== null && S.hoverYear >= 0 && S.hoverYear < series.length) {
    const idx = S.hoverYear;
    const px = L.toX(idx);
    const py = L.toY(series[idx]);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px, L.y0);
    ctx.lineTo(px, L.y0 + L.ph);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = C.tile2;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(px - 4.5, py - 4.5, 9, 9);
    ctx.strokeRect(px - 4.5, py - 4.5, 9, 9);

    const delta = idx === 0 ? 0 : series[idx] - series[idx - 1];
    const sign = delta > 0 ? "+" : "";
    const msg = t("plot.hover", {
      n: idx,
      d: `${fmtNum(series[idx], 1)}%`,
      delta: `${sign}${fmtNum(delta, 1)}`,
    });
    const alignRight = px > L.x0 + L.pw * 0.58;
    ctx.fillStyle = C.ink;
    haloText(
      ctx,
      msg,
      alignRight ? px - 10 : px + 10,
      Math.max(L.y0 + 18, Math.min(L.y0 + L.ph - 16, py - 14)),
      C,
      alignRight ? "right" : "left",
      "middle",
      11,
      true,
    );
  }
}

function drawCobwebPlot(ctx, L, S, C, series, fp, status) {
  const k = S.cobwebStep5 ? 5 : 1;
  const f = (x) => stepK(x, S.r, S.g, S.s, k);
  const yStart = f(L.xMin);
  const yEnd = f(L.xMax);

  // Subtle wedge shading between y = f^(k)(x) and y = x: red where f > x (rises), green where f < x (falls)
  const shadeSpan = (a, b) => {
    const ya = f(a);
    const yb = f(b);
    const mid = (a + b) / 2;
    const rises = f(mid) > mid;
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = rises ? C.force : C.vel;
    ctx.beginPath();
    ctx.moveTo(L.toX(a), L.toY(a));
    ctx.lineTo(L.toX(b), L.toY(b));
    ctx.lineTo(L.toX(b), L.toY(yb));
    ctx.lineTo(L.toX(a), L.toY(ya));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  if (fp.value !== null && fp.value > L.xMin && fp.value < L.xMax) {
    shadeSpan(L.xMin, fp.value);
    shadeSpan(fp.value, L.xMax);
  } else {
    shadeSpan(L.xMin, L.xMax);
  }

  // Diagonal y = x
  ctx.strokeStyle = C.muted;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(L.toX(L.xMin), L.toY(L.xMin));
  ctx.lineTo(L.toX(L.xMax), L.toY(L.xMax));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = C.muted;
  const diagLabel = L.xMin + (L.xMax - L.xMin) * 0.88;
  haloText(ctx, t("plot.bisector"), L.toX(diagLabel), L.toY(diagLabel) - 16, C, "right", "middle", 10.5, false);

  // Iterated line y = f^(k)(x)
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(L.toX(L.xMin), L.toY(yStart));
  ctx.lineTo(L.toX(L.xMax), L.toY(yEnd));
  ctx.stroke();
  const labelX = L.xMin + (L.xMax - L.xMin) * 0.22;
  const labelY = f(labelX);
  if (labelY > L.yMin + (L.yMax - L.yMin) * 0.08 && labelY < L.yMax - (L.yMax - L.yMin) * 0.08) {
    ctx.fillStyle = C.ink;
    haloText(ctx, t(k === 5 ? "plot.func5" : "plot.func"), L.toX(labelX), L.toY(labelY) - 16, C, "left", "middle", 11, true);
  }

  // Cobweb path up to S.shown (stepping by k years)
  const col = seriesColor(status, C);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(L.toX(series[0]), L.toY(series[0]));
  let lastIdx = 0;
  for (let i = 0; i + k <= S.shown; i += k) {
    const dn = series[i];
    const dnk = series[i + k];
    ctx.lineTo(L.toX(dn), L.toY(dnk));
    ctx.lineTo(L.toX(dnk), L.toY(dnk));
    lastIdx = i + k;
  }
  ctx.stroke();

  // Dots at each cobweb corner on the diagonal so every 5-year step reads clearly
  if (k === 5) {
    ctx.fillStyle = col;
    for (let i = k; i < lastIdx; i += k) {
      const px = L.toX(series[i]);
      const py = L.toY(series[i]);
      ctx.fillRect(px - 3, py - 3, 6, 6);
    }
  }

  // Highlight endpoint
  if (lastIdx >= 1) {
    const endVal = series[lastIdx];
    const ex = L.toX(endVal);
    const ey = L.toY(endVal);
    ctx.fillStyle = col;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6;
    ctx.fillRect(ex - 4.5, ey - 4.5, 9, 9);
    ctx.strokeRect(ex - 4.5, ey - 4.5, 9, 9);
    const goingUp = endVal >= series[0];
    ctx.fillStyle = col;
    haloText(
      ctx,
      `d${lastIdx} = ${fmtNum(endVal, 1)}%`,
      goingUp ? ex - 12 : ex + 12,
      goingUp ? ey - 14 : ey + 15,
      C,
      goingUp ? "right" : "left",
      "middle",
      10.5,
      true,
    );
  }

  // Fixed point marker (d*, d*)
  if (S.showFixed && fp.value !== null && fp.value >= L.xMin && fp.value <= L.xMax) {
    const fx = L.toX(fp.value);
    const fy = L.toY(fp.value);
    const isAttr = fp.kind === "attracting";
    ctx.beginPath();
    ctx.arc(fx, fy, 7, 0, Math.PI * 2);
    ctx.fillStyle = isAttr ? C.vel : C.surface;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = isAttr ? C.ink : C.force;
    ctx.stroke();
    if (!isAttr) {
      ctx.beginPath();
      ctx.moveTo(fx - 3.5, fy - 3.5);
      ctx.lineTo(fx + 3.5, fy + 3.5);
      ctx.moveTo(fx + 3.5, fy - 3.5);
      ctx.lineTo(fx - 3.5, fy + 3.5);
      ctx.stroke();
    }
    ctx.fillStyle = isAttr ? C.vel : C.force;
    const alignRight = fp.value > L.xMin + (L.xMax - L.xMin) * 0.65;
    haloText(
      ctx,
      `d* = ${fmtNum(fp.value, 1)}%`,
      alignRight ? fx - 12 : fx + 12,
      fy + 16,
      C,
      alignRight ? "right" : "left",
      "middle",
      11,
      true,
    );
  }

  // Draggable starting-debt diamond at (d0, d0)
  const sx = L.toX(S.d0);
  const sy = L.toY(S.d0);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = C.tile2;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.fillRect(-6.5, -6.5, 13, 13);
  ctx.strokeRect(-6.5, -6.5, 13, 13);
  ctx.restore();
  ctx.fillStyle = C.ink;
  haloText(ctx, `d₀ = ${Math.round(S.d0)}%`, sx + 13, sy - 12, C, "left", "middle", 11, true);
}
