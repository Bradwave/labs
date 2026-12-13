// Derivative Lab · tangent.js
// Activity 2, Tangent: a flat hand is a ruler laid on the curve. Its position picks the point, its tilt is the slope;
// with the hand open the slope is recorded under that x, a fist moves without recording. Point by point the slopes
// draw the graph of f′. In Guide mode f′ appears where the hand has been; in Test mode it stays hidden until shown.
// Mouse / touch: trace the curve while pressing: the direction of the movement is the slope.
import { t, fmtNum } from "../../kit/kit.js";
import { toHTML } from "../../kit/mathtext.js";
import { screenSlope } from "../../kit/hand/pose.js";
import { FUNCS } from "./functions.js";
import { SlopeBins } from "./calculus.js";
import { S } from "./state.js";
import { View, axes, curve, slopeLine, markers, dot, label, rangeOf } from "./plot.js";

const top = new View(), bot = new View();
let bins = null, cur = null, revealed = false, used = false, kbd = null;
const xs = [], ys = [];

export const Tangent = {
  id: "tan",
  get used() {
    return used;
  },
  get revealed() {
    return revealed;
  },
  get count() {
    return bins?.count || 0;
  },
  reset() {
    const F = FUNCS[S.fn];
    bins = new SlopeBins(F.box[0], F.box[1], 96);
    revealed = false;
    cur = null;
    kbd = null;
  },
  reveal() {
    revealed = true;
    return bins.score(FUNCS[S.fn].d);
  },
  layout(W, H) {
    const F = FUNCS[S.fn],
      L = 42, R = 10, T = 8, B = 20, gap = 12;
    const hTop = Math.round((H - T - 2 * B - gap) * 0.6);
    top.setFit({ x: L, y: T, w: W - L - R, h: hTop }, F.box);
    const [lo, hi] = rangeOf(F.d, top.xmin, top.xmax, { min: 1.6 });
    bot.set({ x: L, y: T + hTop + B + gap, w: W - L - R, h: H - (T + hTop + B + gap) - B }, top.xmin, top.xmax, lo, hi);
  },
  // keyboard: ← → move along x, ↑ ↓ tilt, Enter records
  key(e) {
    const F = FUNCS[S.fn];
    kbd = kbd || { x: cur?.x ?? 0, m: cur?.m ?? 0 };
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") kbd.x = Math.max(F.box[0], Math.min(F.box[1], kbd.x + (e.key === "ArrowLeft" ? -0.1 : 0.1)));
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") kbd.m = Math.tan(Math.atan(kbd.m) + (e.key === "ArrowUp" ? 0.05 : -0.05));
    else if (e.key === "Enter") bins.add(kbd.x, kbd.m);
    else return false;
    cur = { x: kbd.x, m: kbd.m, rec: e.key === "Enter" };
    used = true;
    return true;
  },
  input(hands, tracker) {
    const hand = tracker.primary();
    if (!hand) return false;
    if (hand.source === "camera") {
      if (!hand.fresh) return false;
      const m = screenSlope(hand.axis.ux, hand.axis.uy);
      const x = top.wx(hand.axis.cx);
      const rec = hand.open && Math.abs(m) < 8 && x >= top.xmin && x <= top.xmax;
      if (rec) bins.addSpan(cur?.rec ? cur.x : NaN, x, m);
      cur = { x: Math.max(top.xmin, Math.min(top.xmax, x)), m: Math.max(-50, Math.min(50, m)), rec };
    } else {
      // the pointer: its direction of motion is the slope (same scale on both axes, so screen and graph agree)
      // the velocity is an average over the last 0.12 s, so it belongs to where the pointer was 0.06 s ago
      const vx = hand.vTip.vx, vy = hand.vTip.vy, sp = Math.hypot(vx, vy);
      if (!hand.pinch && !cur) return false;
      const moving = sp > 60 && Math.abs(vx) > 12;
      const x = top.wx(hand.tip.x - (moving ? vx * hand.vTip.window * 0.5 : 0));
      const m = moving ? -vy / vx : cur?.m ?? 0;
      const rec = hand.pinch && moving && Math.abs(m) < 8;
      if (rec) bins.addSpan(cur?.rec ? cur.x : NaN, x, m);
      cur = { x: Math.max(top.xmin, Math.min(top.xmax, x)), m, rec };
    }
    kbd = null;
    if (cur.rec) used = true;
    return true;
  },
  readout() {
    const F = FUNCS[S.fn], show = S.mode === "guide" || revealed;
    const row = (k, v) => `<span>${toHTML(k)}</span><b>${v}</b>`;
    if (!cur) return row(t("tan.yours"), "—");
    let s = row("x_0", fmtNum(cur.x, 2)) + row(t("tan.yours"), fmtNum(cur.m, 2));
    if (show) s += row("f′(x_0)", Number.isFinite(F.d(cur.x)) ? fmtNum(F.d(cur.x), 2) : t("sec.none"));
    s += `<span></span><b>${t(cur.rec ? "tan.rec" : "tan.paused")}</b>`;
    return s;
  },
  draw(ctx, C) {
    const F = FUNCS[S.fn], show = S.mode === "guide" || revealed;
    axes(ctx, top, C, { x: "x", y: "y" });
    curve(ctx, top, F.f, C.pos, 2.5);
    axes(ctx, bot, C, { x: "x", y: t("tan.axis") });
    // the true f′: everywhere once shown; in Guide mode only under the slopes taken; in Test mode not yet
    if (revealed) pieces(ctx, bot, F, top.xmin, top.xmax, C.vel);
    else if (S.mode === "guide")
      for (let i = 0; i < bins.n; i++) if (!Number.isNaN(bins.m[i])) pieces(ctx, bot, F, bins.centre(i) - bins.width / 2, bins.centre(i) + bins.width / 2, C.vel);
    xs.length = ys.length = 0;
    for (let i = 0; i < bins.n; i++)
      if (!Number.isNaN(bins.m[i])) {
        xs.push(bins.centre(i));
        ys.push(Math.max(bot.ymin, Math.min(bot.ymax, bins.m[i])));
      }
    markers(ctx, bot, xs, ys, C.ink, 5);
    if (!cur) return;
    const y0 = F.f(cur.x), L = 95 / top.kx / Math.hypot(1, cur.m);
    const ok = show && Number.isFinite(F.d(cur.x)) && Math.abs(Math.atan(cur.m) - Math.atan(F.d(cur.x))) < 0.09;
    if (S.tan && Number.isFinite(F.d(cur.x))) slopeLine(ctx, top, cur.x, y0, F.d(cur.x), C.ink, 1.5, [6, 4]);
    if (ok) slopeLine(ctx, top, cur.x, y0, cur.m, C.tile2, 10, null, L);
    slopeLine(ctx, top, cur.x, y0, cur.m, cur.rec ? C.vel : C.muted, 4, null, L);
    dot(ctx, top.sx(cur.x), top.sy(y0), 5.5, C.tile2, C);
    // from the point down to its slope
    ctx.save();
    ctx.strokeStyle = C.muted;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(top.sx(cur.x), top.sy(y0) + 7);
    ctx.lineTo(bot.sx(cur.x), bot.r.y + bot.r.h);
    ctx.stroke();
    ctx.restore();
    const my = Math.max(bot.ymin, Math.min(bot.ymax, cur.m));
    dot(ctx, bot.sx(cur.x), bot.sy(my), 5, cur.rec ? C.vel : C.muted, C, true);
    if (!revealed && S.mode === "test" && bins.count === 0) label(ctx, t("tan.hidden"), bot.r.x + bot.r.w / 2, bot.r.y + bot.r.h / 2 + 4, C, { align: "center", color: C.muted, bold: false });
  },
};

// f′ drawn in pieces between its kinks, so a jump is never joined by a vertical line
function pieces(ctx, v, F, a, b, color) {
  const cuts = [a, ...(F.kinks || []).filter((k) => k > a && k < b), b];
  for (let i = 0; i < cuts.length - 1; i++) curve(ctx, v, F.d, color, 2, null, cuts[i] + 1e-9, cuts[i + 1] - 1e-9);
}
