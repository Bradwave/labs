// Signal Lab · parts.js
// The pieces of the signal in the panel: one card each, with its colour and its wave; the open one also has the editor, where
// the envelope is dragged on the wave itself.
import { icon, fitCanvas, haptic, detent } from "../../kit/kit.js";
import { Frame } from "../../kit/box.js";
import { T, times, build, envelope, MOST, USUAL } from "./model.js";

/** The colour of a piece: the same in its card, on its peak and on its curve. */
export const TINTS = ["acc", "vel", "ek", "ep", "force", "muted"];
export const tintOf = (c) => TINTS[c.tint % TINTS.length];
/** A colour nobody has yet. */
export const freeTint = (parts) => TINTS.findIndex((_, i) => !parts.some((c) => c.tint === i));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v, d) => +(Math.round(v / d) * d).toFixed(4);

/** Draws a piece alone in a frame: its curve, and its envelope if asked. */
function wave(f, c, { width = 1.8, bell = false } = {}) {
  const color = tintOf(c);
  if (bell) {
    const top = Array.from({ length: 241 }, (_, i) => ((t) => [t, c.a * envelope(c, t)])((i / 240 - 0.5) * T));
    f.line([...top, ...top.map(([t, v]) => [t, -v]).reverse()], { close: true, fill: color, width: 0, alpha: 0.16 });
    f.line(top, { width: 1.5, dash: [5, 4] });
    f.line(top.map(([t, v]) => [t, -v]), { width: 1.5, dash: [5, 4] });
  }
  f.line(Array.from(build([{ ...c, off: 0 }]), (v, i) => [times[i], v]), { color, width });
}

/**
 * lab: { parts, sel } · api: { select(i), remove(i), mute(i), add(), set(piece) } (set: the editor changed those values of the open piece)
 */
export function initParts(root, editor, lab, api, box) {
  const { t, fmtNum } = box,
    cards = [],
    plot = editor.querySelector("canvas");
  const plus = Object.assign(document.createElement("button"), { type: "button", className: "btn add" });
  root.append(plus);
  plus.addEventListener("click", () => api.add());

  const partSig = (c) => `${c.kind},${c.f},${c.f2},${c.a},${c.env},${c.t0},${c.w},${c.ph},${c.tint}`;
  let paintQueued = 0,
    lastSyncKey = "",
    lastPaintKey = "",
    lastPlusLang = "";
  const schedulePaint = () => {
    if (!paintQueued)
      paintQueued = requestAnimationFrame(() => {
        paintQueued = 0;
        paint();
      });
  };
  const ro = new ResizeObserver(schedulePaint);

  function card() {
    const el = Object.assign(document.createElement("div"), { className: "pc" });
    el.innerHTML = `<div class="ph"><button type="button" class="po"><canvas aria-hidden="true"></canvas><b></b></button><button type="button" class="pb mute"></button><button type="button" class="pb drop">${icon("close")}</button></div>`;
    const i = () => cards.indexOf(q),
      [open, mute, drop] = el.querySelectorAll("button"),
      q = { el, open, mute, drop, cv: el.querySelector("canvas"), b: el.querySelector("b"), sig: "" };
    open.addEventListener("click", () => api.select(i()));
    mute.addEventListener("click", () => api.mute(i()));
    drop.addEventListener("click", () => api.remove(i()));
    ro.observe(q.cv);
    return q;
  }
  function paint(force = false) {
    const themeSig = `${box.C.ink}|${box.C.surface}|${box.C.acc}`;
    lab.parts.forEach((c, i) => {
      const q = cards[i],
        size = q && fitCanvas(q.cv);
      if (!size) return;
      const sig = `${partSig(c)}|${size.w}x${size.h}@${size.dpr}|${q.cv.width}x${q.cv.height}|${themeSig}`;
      if (!force && q.sig === sig) return;
      q.sig = sig;
      size.ctx.clearRect(0, 0, size.w, size.h);
      wave(new Frame(size.ctx, box.C, { l: 1, t: 2, w: size.w - 2, h: size.h - 4 }, { x0: -T / 2, x1: T / 2, y0: -1.6, y1: 1.6 }), c, { width: 1.6 });
    });
    const c = lab.parts[lab.sel],
      size = c && fitCanvas(plot);
    if (!size) return;
    const edSig = `${lab.sel}|${partSig(c)}|${size.w}x${size.h}@${size.dpr}|${plot.width}x${plot.height}|${themeSig}`;
    if (!force && plot._sig === edSig && plot._f) return;
    plot._sig = edSig;
    size.ctx.clearRect(0, 0, size.w, size.h);
    const f = (plot._f = new Frame(size.ctx, box.C, { l: 9, t: 8, w: size.w - 18, h: size.h - 16 }, { x0: -T / 2, x1: T / 2, y0: -1.6, y1: 1.6 }));
    for (let k = -4; k <= 4; k++) f.line([[k / 2, -1.6], [k / 2, 1.6]], { color: "gridline", width: 1 });
    f.line([[-2, 0], [2, 0]], { width: 1 });
    wave(f, c, { bell: true });
    for (const [part, x, y] of grips(c)) f.dot(x, y, { r: part === "top" ? 9 : 7, fill: part === "top" ? tintOf(c) : "surface" });
  }

  // ---- the hands on the envelope: its top is when and how much, its sides are how long
  function grips(c) {
    if (c.env === "all") return [["top", 0, c.a]];
    const side = (s) => [s < 0 ? "left" : "right", clamp(c.t0 + (s * c.w) / 2, -2, 2), c.a * (c.env === "box" ? 0.5 : envelope(c, c.t0 + (s * c.w) / 2))];
    if (c.env === "note") return [["top", c.t0 + 0.06 * c.w, c.a], side(1)];
    return [["top", c.t0, c.a], side(-1), side(1)];
  }
  let held = null;
  const at = (e) => {
    const r = plot.getBoundingClientRect(),
      f = plot._f;
    return [f.ix(e.clientX - r.left), f.iy(e.clientY - r.top)];
  };
  plot.addEventListener("pointerdown", (e) => {
    const c = lab.parts[lab.sel];
    if (e.button || !c || !plot._f) return;
    const [x, y] = at(e),
      f = plot._f;
    const near = grips(c)
      .map(([part, gx, gy]) => ({ part, dx: x - gx, dy: y - gy, d: Math.hypot((x - gx) * f.sx, (y - gy) * f.sy) - (part === "top" ? 2 : 0) }))
      .sort((a, b) => a.d - b.d)[0];
    held = near.d < 30 ? near : { part: "top", dx: 0, dy: 0 };
    plot.setPointerCapture(e.pointerId);
    e.preventDefault();
    haptic("pick");
    move(e);
  });
  const move = (e) => {
    const c = lab.parts[lab.sel],
      x = at(e)[0] - held.dx,
      y = at(e)[1] - held.dy,
      now = {};
    if (held.part === "top") {
      now.a = clamp(round(Math.abs(y), 0.05), 0, 1.5);
      if (c.env !== "all") now.t0 = clamp(round(x - (c.env === "note" ? 0.06 * c.w : 0), 0.05), -2, 2);
    } else now.w = clamp(round(2 * Math.abs(x - c.t0), 0.05), 0.1, 3);
    if (Object.keys(now).every((k) => now[k] === c[k])) return;
    api.set(now);
    detent(plot, now.w != null ? now.w / 3 : now.a / 1.5);
  };
  plot.addEventListener("pointermove", (e) => held && move(e));
  for (const ev of ["pointerup", "pointercancel"]) plot.addEventListener(ev, () => (held = null));
  ro.observe(plot);

  function sync() {
    const { parts, sel } = lab,
      lang = box.getLang(),
      pSig = parts.map((c) => `${partSig(c)},${c.off}`).join(";"),
      paintKey = `${pSig}|${sel}`,
      syncKey = `${paintKey}|${lang}`;
    if (syncKey === lastSyncKey) return;
    lastSyncKey = syncKey;
    while (cards.length < parts.length) root.insertBefore(cards[cards.push(card()) - 1].el, plus);
    while (cards.length > parts.length) {
      const q = cards.pop();
      ro.unobserve(q.cv);
      if (q.el.contains(editor)) root.append(editor);
      q.el.remove();
    }
    parts.forEach((c, i) => {
      const q = cards[i],
        on = i === sel,
        f = c.kind === "chirp" ? `${fmtNum(c.f, 0)}→${fmtNum(c.f2, 0)} Hz` : `${fmtNum(c.f, 1)} Hz`;
      q.el.classList.toggle("on", on);
      q.el.classList.toggle("off", !!c.off);
      q.el.style.setProperty("--c", `var(--${tintOf(c)})`);
      if (q.b.textContent !== f) q.b.textContent = f;
      q.open.setAttribute("aria-expanded", String(on));
      q.open.setAttribute("aria-label", `${t(`kind.${c.kind}`)}, ${f}`);
      const word = c.off ? "sound" : "mute";
      if (q.mute.dataset.now !== word) (q.mute.dataset.now = word), (q.mute.innerHTML = icon(c.off ? "mute" : "sound"));
      q.mute.setAttribute("aria-pressed", String(!!c.off));
      for (const [b, k] of [[q.mute, c.off ? "b.on" : "b.off"], [q.drop, "b.drop"]]) (b.title = t(k)), b.setAttribute("aria-label", `${t(k)}: ${f}`);
      if (on && editor.parentElement !== q.el) q.el.append(editor);
    });
    editor.hidden = !parts.length;
    if (lastPlusLang !== lang) {
      lastPlusLang = lang;
      plus.innerHTML = `${icon("plus")}<span>${t("b.add")}</span>`;
    }
    plus.hidden = parts.length >= MOST;
    if (paintKey !== lastPaintKey) {
      lastPaintKey = paintKey;
      paint();
    }
  }
  return { sync, paint };
}

/** A new piece, at a frequency that is still free. */
export function another(parts) {
  const f = [5, 8, 12, 3, 15, 7].find((q) => parts.every((c) => Math.abs(c.f - q) > 0.6)) || 10;
  return { ...USUAL, f, a: 0.7, tint: Math.max(0, freeTint(parts)) };
}
