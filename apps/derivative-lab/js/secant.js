// Derivative Lab · secant.js
// Activity 1, Secant: the thumb marks P = (x₀, f(x₀)), the index finger Q = (x₀ + h, f(x₀ + h)); closing the fingers
// sends h to 0 and the secant turns into the tangent. Below, the difference quotient against h, with the hole at
// h = 0 where it is not defined and the value it tends to. Mouse / touch: drag P or Q, or press anywhere for a new P.
import { t, fmtNum } from "../../kit/kit.js";
import { toHTML } from "../../kit/mathtext.js";
import { FUNCS, isKink } from "./functions.js";
import { quotient, sideLimits } from "./calculus.js";
import { S } from "./state.js";
import { View, axes, curve, slopeLine, segment, dot, label, rangeOf } from "./plot.js";

const top = new View(), bot = new View();
let x0 = 1, h = 1.5, drag = null, anim = false, used = false;

export const Secant = {
  id: "sec",
  get used() {
    return used;
  },
  reset() {
    const F = FUNCS[S.fn];
    x0 = F.x0;
    h = F.h;
    anim = false;
  },
  layout(W, H) {
    const F = FUNCS[S.fn],
      L = 42, R = 10, T = 8, B = 20, gap = 30;
    const hTop = S.mh ? Math.round((H - T - B - gap - B) * 0.64) : H - T - B;
    top.setFit({ x: L, y: T, w: W - L - R, h: hTop }, F.box);
    if (S.mh) bot.set({ x: L, y: T + hTop + B + gap * 0.4, w: W - L - R, h: H - (T + hTop + B + gap * 0.4) - B }, -1, 1, -1, 1);
  },
  shrink() {
    anim = true;
  },
  // keyboard: ← → move P, ↓ or − halves h, ↑ or + doubles it
  key(e) {
    const F = FUNCS[S.fn], step = S.snap ? 0.25 : 0.1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") x0 = clampX(x0 + (e.key === "ArrowLeft" ? -step : step), F);
    else if (e.key === "ArrowDown" || e.key === "-") h = h / 2 || 1e-4;
    else if (e.key === "ArrowUp" || e.key === "+") h = Math.abs(h) < 0.01 ? (Math.sign(h) || 1) * 0.05 : Math.max(-4, Math.min(4, 2 * h));
    else return false;
    anim = false;
    used = true;
    return true;
  },
  // hands → x₀ and h; returns true when something changed
  input(hands, tracker, dt) {
    const F = FUNCS[S.fn],
      hand = tracker.primary();
    let changed = false;
    if (hand?.source === "camera" && hand.fresh) {
      // P under the thumb, Q under the index finger; the gap of touching fingertips counts as nothing, so h reaches 0
      const dx = hand.tip.x - hand.thumb.x,
        dpx = Math.sign(dx) * Math.max(0, Math.abs(dx) - hand.size * 0.18);
      x0 = clampX(top.wx(hand.thumb.x), F);
      h = hand.pinch ? Math.sign(dx || 1) * 1e-4 : dpx / top.kx || Math.sign(dx || 1) * 1e-4;
      anim = false;
      changed = used = true;
    } else if (hand?.source === "pointer") {
      const px = hand.tip.x, py = hand.tip.y;
      if (hand.pinchStart) {
        const qx = top.sx(x0 + h), qy = top.sy(F.f(x0 + h)), ppx = top.sx(x0), ppy = top.sy(F.f(x0));
        if (Math.hypot(px - qx, py - qy) < 22) drag = { what: "Q" };
        else if (Math.hypot(px - ppx, py - ppy) < 22) drag = { what: "P", dx: x0 - top.wx(px) };
        else if (top.inside(px, py)) {
          x0 = clampX(top.wx(px), F);
          drag = { what: "new", px };
        } else drag = null;
        anim = false;
        changed = true;
      }
      if (drag && hand.pinch) {
        if (drag.what === "P") x0 = clampX(top.wx(px) + drag.dx, F);
        else if (drag.what === "Q" || Math.abs(px - drag.px) > 6) {
          drag.what = "Q";
          h = top.wx(px) - x0 || 1e-4;
        }
        changed = used = true;
      }
      if (hand.pinchEnd) drag = null;
    }
    if (anim) {
      h *= Math.exp(-1.6 * dt);
      if (Math.abs(h) < 1e-4) {
        h = Math.sign(h) * 1e-4;
        anim = false;
      }
      changed = true;
    }
    return changed;
  },
  get zone() {
    return Math.abs(h) < 0.004 * (top.xmax - top.xmin);
  },
  readout() {
    const F = FUNCS[S.fn], dy = F.f(x0 + h) - F.f(x0), d = F.d(x0), kink = isKink(F, x0, 1e-6);
    const row = (k, v) => `<span>${toHTML(k)}</span><b>${v}</b>`;
    let s = row("x_0", fmtNum(x0, 2)) + row("h", this.zone ? "→ 0" : fmtNum(h, 2));
    if (!this.zone) s += row("Δy", fmtNum(dy, 2));
    s += row("Δy/h", fmtNum(dy / h, 3));
    if (this.zone || S.tan) s += row("f′(x_0)", kink ? t("sec.none") : fmtNum(d, 3));
    return s;
  },
  draw(ctx, C) {
    const F = FUNCS[S.fn], f = F.f, zone = this.zone, kink = isKink(F, x0, 1e-6);
    const y0 = f(x0), y1 = f(x0 + h), m = (y1 - y0) / h;
    axes(ctx, top, C, { x: "x", y: "y" });
    curve(ctx, top, f, C.pos, 2.5);
    // the true tangent (asked for, or where the secant ends up)
    const lim = sideLimits(f, x0);
    if ((S.tan || zone) && !kink) slopeLine(ctx, top, x0, y0, F.d(x0), zone ? C.vel : C.ink, zone ? 2.5 : 1.5, zone ? null : [6, 4]);
    if (kink && (S.tan || zone)) {
      // a corner: the two one-sided lines, and no tangent
      segment(ctx, top, x0, y0, top.xmin, y0 + lim.left * (top.xmin - x0), C.ink, 1.5, [6, 4]);
      segment(ctx, top, x0, y0, top.xmax, y0 + lim.right * (top.xmax - x0), C.ink, 1.5, [6, 4]);
    }
    if (!zone) {
      slopeLine(ctx, top, x0, y0, m, C.vel, 1.5);
      segment(ctx, top, x0, y0, x0 + h, y1, C.vel, 3.5);
      if (S.legs) {
        ctx.save();
        ctx.globalAlpha = 0.7;
        segment(ctx, top, x0, y0, x0 + h, y0, C.vel, 2, [4, 3]);
        segment(ctx, top, x0 + h, y0, x0 + h, y1, C.vel, 2, [4, 3]);
        ctx.restore();
        const px = top.sx(x0 + h / 2), py = top.sy(y0) + (y1 > y0 ? 16 : -7);
        if (Math.abs(top.sx(x0 + h) - top.sx(x0)) > 22) label(ctx, "h", px, py, C, { align: "center", color: C.vel });
        if (Math.abs(top.sy(y1) - top.sy(y0)) > 22) label(ctx, "Δy", top.sx(x0 + h) + (h > 0 ? 6 : -6), top.sy((y0 + y1) / 2) + 4, C, { align: h > 0 ? "left" : "right", color: C.vel });
      }
      dot(ctx, top.sx(x0 + h), top.sy(y1), 6.5, C.accent, C);
      label(ctx, "Q", top.sx(x0 + h) + (h > 0 ? 10 : -10), top.sy(y1) - 9, C, { align: h > 0 ? "left" : "right" });
    }
    dot(ctx, top.sx(x0), top.sy(y0), 6.5, C.tile2, C);
    label(ctx, "P", top.sx(x0) + (h > 0 ? -10 : 10), top.sy(y0) - 9, C, { align: h > 0 ? "right" : "left" });
    if (zone) label(ctx, kink ? t("sec.corner") : t("sec.tangent"), top.r.x + 8, top.r.y + 18, C, { color: C.vel });
    if (S.mh) this.drawQuotient(ctx, C, F, m, lim, kink);
  },
  // the quotient as a function of h: a hole at h = 0, the limit on the dashed line
  drawQuotient(ctx, C, F, m, lim, kink) {
    const f = F.f, H = Math.max(0.6, (top.xmax - top.xmin) / 3);
    const q = (hh) => quotient(f, x0, hh);
    const [lo, hi] = rangeOf(q, -H, H, { min: 1.2 });
    bot.set(bot.r, -H, H, lo, hi);
    axes(ctx, bot, C, { x: "h", y: "Δy/h" });
    if (!kink) slopeLine(ctx, bot, 0, F.d(x0), 0, C.ink, 1.5, [6, 4]);
    curve(ctx, bot, (hh) => (hh < 0 ? q(hh) : NaN), C.vel, 2);
    curve(ctx, bot, (hh) => (hh > 0 ? q(hh) : NaN), C.vel, 2);
    for (const v of kink ? [lim.left, lim.right] : [lim.right]) dot(ctx, bot.sx(0), bot.sy(v), 4.5, C.vel, C, true);
    if (!kink) label(ctx, "f′(x_0)", bot.r.x + bot.r.w - 6, bot.sy(F.d(x0)) - 6, C, { align: "right", color: C.ink, bold: false, size: 11 });
    if (!this.zone && Math.abs(h) <= H) {
      ctx.save();
      ctx.strokeStyle = C.muted;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(bot.sx(h), bot.r.y);
      ctx.lineTo(bot.sx(h), bot.r.y + bot.r.h);
      ctx.stroke();
      ctx.restore();
      dot(ctx, bot.sx(h), bot.sy(m), 5.5, C.accent, C);
    }
  },
};

function clampX(x, F) {
  x = Math.max(F.box[0], Math.min(F.box[1], x));
  return S.snap ? Math.round(x * 4) / 4 : x;
}
