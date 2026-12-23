// Epicycle Lab · svg.js
// The outlines of an SVG file as strokes. Only the geometry is read (paths and basic shapes, with their transforms):
// nothing of the file is put in the page or run.
import { splitJumps, fitTo } from "./curve.js";

const NS = "http://www.w3.org/2000/svg";
const SHAPES = "path, rect, circle, ellipse, polygon, polyline, line";
const GEOMETRY = ["d", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "points", "x1", "y1", "x2", "y2"];
const MAX_STROKES = 40;
const MAX_POINTS = 1500; // on the longest outline

// → a list of strokes { points }, the longest last (it is the one selected); throws if there is no outline
export function fromSVG(text, sheet) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.querySelector("parsererror") || doc.documentElement.localName !== "svg") throw new Error("not an SVG");
  const found = [];
  for (const el of doc.querySelectorAll(SHAPES)) {
    if (el.closest("defs, clipPath, mask, symbol, pattern, marker")) continue;
    const shape = document.createElementNS(NS, el.localName);
    for (const a of GEOMETRY) if (el.hasAttribute(a)) shape.setAttribute(a, el.getAttribute(a));
    let length = 0;
    try {
      length = shape.getTotalLength();
    } catch (e) {
      /* an empty or broken shape */
    }
    if (!(length > 0) || !Number.isFinite(length)) continue;
    let m = new DOMMatrix();
    for (let p = el; p && p !== doc; p = p.parentNode) {
      const own = p.transform?.baseVal?.consolidate()?.matrix;
      if (own) m = new DOMMatrix([own.a, own.b, own.c, own.d, own.e, own.f]).multiply(m);
    }
    found.push({ shape, m, length: length * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)), own: length });
  }
  if (!found.length) throw new Error("no outlines");
  found.sort((a, b) => a.length - b.length);
  const kept = found.slice(-MAX_STROKES),
    longest = kept[kept.length - 1].length || 1;
  const strokes = kept.flatMap(({ shape, m, length, own }) => {
    const n = Math.max(12, Math.round((MAX_POINTS * length) / longest)),
      pts = [];
    for (let i = 0; i <= n; i++) {
      const p = shape.getPointAtLength((own * i) / n);
      pts.push({ x: m.a * p.x + m.c * p.y + m.e, y: -(m.b * p.x + m.d * p.y + m.f) });
    }
    // a path can lift the pen: each piece is a stroke
    return splitJumps(pts, (2.5 * length) / n);
  });
  strokes.sort((a, b) => a.length - b.length);
  return fitTo(strokes.slice(-MAX_STROKES), sheet.w * 0.8, sheet.h * 0.8).map((points) => ({ points, size: 3 }));
}
