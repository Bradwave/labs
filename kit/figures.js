// lab-kit · figures.js (Kit 1.5)
// Small drawings for labs with scenes: a view that follows something, balls, the centre of mass, a pivot, a knob.
// Must never import outside kit/.
import { Frame } from "./box.js";

/** The same view, moved by (cx, cy): what is drawn on it is in the coordinates of the bench. */
export const moved = (g, cx, cy) => new Frame(g.ctx, g.C, { l: g.l, t: g.t, w: g.w, h: g.h }, { x0: g.x0 + cx, x1: g.x1 + cx, y0: g.y0 + cy, y1: g.y1 + cy });
/** How much larger or smaller than on a laptop things drawn in px should be. */
export const sizeOf = (box) => Math.min(1.15, Math.max(0.62, Math.min(box.w, box.h) / 640));

export function ball(g, x, y, r, { fill = "tile2", word = "", hot = false } = {}) {
  if (hot) g.dot(x, y, { r: r + 6, fill: "surface", stroke: "accent", width: 3 });
  g.dot(x, y, { r, fill, width: 2 });
  if (word) {
    const { ctx } = g;
    ctx.font = '700 13px "Space Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = fill === "tile2" ? "#111" : g.color("surface");
    ctx.fillText(word, g.X(x), g.Y(y) + 5);
  }
}
/** The sign of a centre of mass: a disc in quarters. */
export function centreMark(g, x, y, r = 7) {
  const { ctx, C } = g,
    X = g.X(x),
    Y = g.Y(y);
  g.dot(x, y, { r, fill: "surface", width: 1.5 });
  ctx.fillStyle = C.ink;
  for (const a of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.arc(X, Y, r, a, a + Math.PI / 2);
    ctx.fill();
  }
}
/** A pin in the bench: what turns about it can't leave. */
export function pinMark(g, x, y, r = 8, hot = false) {
  g.dot(x, y, { r: hot ? r + 3 : r, fill: "ink", stroke: hot ? "accent" : "ink", width: 2 });
  g.dot(x, y, { r: r * 0.38, fill: "surface", stroke: null });
}
/** A knob to take hold of: the end of an arrow, the edge of something. */
export const knob = (g, x, y, hot, fill = "surface") => g.dot(x, y, { r: hot ? 9 : 6.5, fill, width: 2 });

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const DEG = Math.PI / 180;
