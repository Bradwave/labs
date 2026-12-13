// Derivative Lab · motion.js
// Activity 3, Motion: the hand moves a cart along a 2 m rail. Recording for 8 s draws position s(t); its derivative,
// the velocity v(t), and v's derivative, the acceleration a(t), are computed as the slopes of short least-squares
// windows. A target asks for a position graph or, harder, a velocity graph. After a run, a finger or the pointer on
// the plots reads the values at one instant, with the tangent to s(t) there: its slope is v.
import { t, fmtNum, sound } from "../../kit/kit.js";
import { toHTML } from "../../kit/mathtext.js";
import { TARGETS, RAIL, derive, matchError } from "./calculus.js";
import { S } from "./state.js";
import { View, FONT, axes, curve, poly, slopeLine, arrow } from "./plot.js";

export const DURATION = 8;
const vs = new View(), vv = new View(), va = new View();
let rail = { x0: 0, x1: 1, y: 30 };
let data = [], phase = "idle", t0 = 0, sNow = null, vNow = 0, cursor = null, used = false, lastCount = 0;
let onDone = null;

export const Motion = {
  id: "mot",
  get used() {
    return used;
  },
  get phase() {
    return phase;
  },
  set onDone(fn) {
    onDone = fn;
  },
  reset() {
    data = [];
    phase = "idle";
    cursor = null;
  },
  // 3, 2, 1, then 8 s of recording
  record(now) {
    data = [];
    cursor = null;
    phase = "count";
    t0 = now / 1000 + 3;
    lastCount = 4;
  },
  layout(W, H) {
    const L = 50, R = 12, T = 8, B = 20, gap = 10;
    rail = { x0: L + 10, x1: W - R - 10, y: T + 26 };
    const top = T + 56, n = 1 + (S.v ? 1 : 0) + (S.a ? 1 : 0);
    const ph = (H - top - n * (B + gap)) / n;
    let y = top;
    vs.set({ x: L, y, w: W - L - R, h: ph }, 0, DURATION, 0, RAIL);
    y += ph + B + gap;
    if (S.v) {
      vv.set({ x: L, y, w: W - L - R, h: ph }, 0, DURATION, -0.6, 0.6);
      y += ph + B + gap;
    }
    if (S.a) va.set({ x: L, y, w: W - L - R, h: ph }, 0, DURATION, -1, 1);
    fitRanges();
  },
  input(hands, tracker, dt, now) {
    const hand = tracker.primary();
    const T = now / 1000;
    let changed = phase === "count" || phase === "rec";
    const ppm = (rail.x1 - rail.x0) / RAIL; // pixels per metre
    cursor = null;
    if (hand) {
      const onPlots = hand.source === "pointer" && phase === "done" && hand.tip.y > vs.r.y - 6;
      if (onPlots) {
        const tt = vs.wx(hand.tip.x);
        if (tt >= 0 && tt <= DURATION) cursor = tt;
        changed = true;
      } else {
        const px = hand.source === "camera" ? hand.palm.x : hand.tip.x;
        if (hand.fresh) {
          sNow = Math.max(0, Math.min(RAIL, (px - rail.x0) / ppm));
          vNow = (hand.source === "camera" ? hand.vPalm.vx : hand.vTip.vx) / ppm;
          changed = true;
          used = true;
        }
      }
    } else if (sNow !== null && phase !== "rec") {
      sNow = null;
      changed = true;
    }
    if (phase === "count") {
      const left = Math.ceil(t0 - T);
      if (left !== lastCount && left > 0) sound("tick", 0.4 + 0.15 * (3 - left));
      lastCount = left;
      if (T >= t0) {
        phase = "rec";
        sound("tick", 0.9);
      }
    }
    if (phase === "rec") {
      const tt = T - t0;
      if (hand?.fresh && sNow !== null && tt <= DURATION) {
        data.push({ t: tt, s: sNow });
        derive(data, 0.25, false, data.length - 1);
      }
      if (tt >= DURATION) {
        phase = "done";
        derive(data, 0.3, true);
        fitRanges();
        sound("done");
        onDone?.(matchError(data, TARGETS[S.target]), data.length);
      }
    }
    return changed;
  },
  readout() {
    const row = (k, v) => `<span>${toHTML(k)}</span><b>${v}</b>`;
    if (cursor !== null) {
      const q = at(cursor);
      return row("t", fmtNum(cursor, 2, "s")) + row("s", fmtNum(q?.s, 2, "m")) + row("v", fmtNum(q?.v, 2, "m/s")) + (S.a ? row("a", fmtNum(q?.a, 2, "m/s²")) : "");
    }
    let s = row("s", sNow === null ? "—" : fmtNum(sNow, 2, "m"));
    s += row("v", sNow === null ? "—" : fmtNum(phase === "rec" && data.length ? data.at(-1).v : vNow, 2, "m/s"));
    if (phase === "rec") s += row("t", fmtNum(Math.min(DURATION, performance.now() / 1000 - t0), 1, "s"));
    return s;
  },
  draw(ctx, C) {
    const Tg = TARGETS[S.target];
    drawRail(ctx, C);
    axes(ctx, vs, C, { x: "t", xUnit: "s", y: "s", yUnit: "m" });
    if (S.v) axes(ctx, vv, C, { x: "t", xUnit: "s", y: "v", yUnit: "m/s" });
    if (S.a) axes(ctx, va, C, { x: "t", xUnit: "s", y: "a", yUnit: "m/s^2" });
    // the target, dashed in the colour of its quantity
    if (Tg?.s) curve(ctx, vs, Tg.s, C.pos, 2, [6, 4]);
    if (Tg && S.v) curve(ctx, vv, Tg.v, C.vel, 2, [6, 4]);
    if (Tg && S.a && Tg.kind === "s") curve(ctx, va, Tg.a, C.acc, 2, [6, 4]);
    poly(ctx, vs, data.map((q) => ({ x: q.t, y: q.s })), C.pos, 2.5);
    if (S.v) poly(ctx, vv, data.filter((q) => q.v !== undefined).map((q) => ({ x: q.t, y: q.v })), C.vel, 2);
    if (S.a) poly(ctx, va, data.filter((q) => q.a !== undefined).map((q) => ({ x: q.t, y: q.a })), C.acc, 2);
    // now, or the instant under the pointer: a hairline across the plots and the tangent to s(t), whose slope is v
    const T = phase === "rec" ? Math.min(DURATION, performance.now() / 1000 - t0) : cursor;
    if (T !== null && T !== undefined) {
      ctx.save();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1;
      const last = S.a ? va : S.v ? vv : vs;
      ctx.beginPath();
      ctx.moveTo(vs.sx(T) + 0.5, vs.r.y);
      ctx.lineTo(vs.sx(T) + 0.5, last.r.y + last.r.h);
      ctx.stroke();
      ctx.restore();
      const q = phase === "rec" ? data.at(-1) : at(T);
      if (q && q.v !== undefined) slopeLine(ctx, vs, q.t, q.s, q.v, C.vel, 2, null, 0.9);
    }
    if (phase === "count") {
      ctx.save();
      ctx.font = `900 ${Math.round(Math.min(96, vs.r.h * 0.8))}px Unbounded, ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 6;
      ctx.strokeStyle = C.surface;
      ctx.fillStyle = C.accent;
      const n = String(Math.max(1, Math.ceil(t0 - performance.now() / 1000)));
      ctx.strokeText(n, vs.r.x + vs.r.w / 2, vs.r.y + vs.r.h / 2);
      ctx.fillText(n, vs.r.x + vs.r.w / 2, vs.r.y + vs.r.h / 2);
      ctx.restore();
    }
  },
};

function drawRail(ctx, C) {
  const { x0, x1, y } = rail, ppm = (x1 - x0) / RAIL;
  ctx.save();
  ctx.strokeStyle = C.ink;
  ctx.fillStyle = C.muted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y + 9);
  ctx.lineTo(x1, y + 9);
  ctx.stroke();
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let s = 0; s <= RAIL + 1e-9; s += 0.5) {
    const x = x0 + s * ppm;
    ctx.fillRect(x - 0.75, y + 9, 1.5, 6);
    ctx.fillText(fmtNum(s, 1, "m"), x, y + 16);
  }
  ctx.restore();
  if (sNow === null) return;
  const x = x0 + sNow * ppm;
  ctx.save();
  ctx.fillStyle = phase === "rec" ? C.accent : C.tile2;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.fillRect(x - 15, y - 10, 30, 18);
  ctx.strokeRect(x - 15, y - 10, 30, 18);
  ctx.restore();
  const v = phase === "rec" && data.length ? data.at(-1).v : vNow;
  if (Math.abs(v) > 0.03) arrow(ctx, x, y - 1, x + Math.max(-120, Math.min(120, v * 120)), y - 1, C.vel);
}

// the sample nearest to time tt
function at(tt) {
  if (!data.length) return null;
  let lo = 0, hi = data.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (data[mid].t <= tt) lo = mid;
    else hi = mid;
  }
  return Math.abs(data[lo].t - tt) < Math.abs(data[hi].t - tt) ? data[lo] : data[hi];
}

// velocity and acceleration axes: wide enough for the target and the run
function fitRanges() {
  const Tg = TARGETS[S.target];
  let mv = 0.45, ma = 0.6;
  if (Tg) for (let i = 0; i <= 40; i++) {
    const tt = (i / 40) * DURATION;
    mv = Math.max(mv, Math.abs(Tg.v(tt)) * 1.3);
  }
  if (phase === "done")
    for (const q of data) {
      if (Number.isFinite(q.v)) mv = Math.max(mv, Math.abs(q.v) * 1.1);
      if (Number.isFinite(q.a)) ma = Math.max(ma, Math.abs(q.a) * 1.1);
    }
  mv = Math.min(mv, 3);
  ma = Math.min(ma, 8);
  vv.ymin = -mv;
  vv.ymax = mv;
  va.ymin = -ma;
  va.ymax = ma;
}
