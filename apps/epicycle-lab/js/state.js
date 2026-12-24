// Epicycle Lab · state.js
// The shared state and the view. World units are sheet units: origin at the centre of the sheet, y up.
export const TAU = 2 * Math.PI;
export const DEFAULTS = {
  // tools (radius and eraser in screen px, size in sheet units)
  radius: 10, follow: 0.4, size: 3, eraser: 10, close: true,
  // series
  terms: 41, freq: 1, dt: 0, speed: 1, largest: false,
  // view
  drawing: true, curve: true, circles: true, track: false, grid: true, view: "circles",
  // data; points: 0 = all of them
  origin: "centre", decimals: 2, cdecimals: 4, points: 0, poly: false, link: false,
};
export const S = {
  curves: [], // { points, size, preset?, k? }: preset (and its scale k) only while it is untouched
  sel: -1,
  images: [], // { name, src, el, x, y (top left), w, h, opacity }
  img: -1,
  sheet: { w: 600, h: 600 },
  o: { ...DEFAULTS },
  mode: "draw",
  view: { x: 0, y: 0, k: 1 }, // the world point at the centre of the canvas, px per unit
  size: { w: 600, h: 600 },
  up: 0, // px at the bottom of the canvas covered by the console: the middle of the view is the middle of the rest
  t: 0,
  playing: true,
  // derived from the selected stroke (main.js)
  pts: [], coeffs: [], path: [], wound: [], dt: 0.01, version: 0,
  // gestures (edit.js)
  stroke: null, brush: null, pointer: null, snap: null,
};
export const cur = () => S.curves[S.sel] || null;
export const terms = () => Math.max(1, Math.min(S.o.terms, S.coeffs.length || 1));
// for M even the term −M/2 has no partner +M/2, so it is left out
export const maxFreq = () => Math.max(0, Math.floor((S.coeffs.length - 1) / 2));
export const samples = () => (S.o.points > 0 ? Math.min(S.o.points, S.pts.length) : S.pts.length);

export const X = (x) => (x - S.view.x) * S.view.k + S.size.w / 2;
const midY = () => (S.size.h - S.up) / 2;
export const Y = (y) => (S.view.y - y) * S.view.k + midY();
export const world = (px, py) => ({ x: (px - S.size.w / 2) / S.view.k + S.view.x, y: S.view.y - (py - midY()) / S.view.k });
// zoom by f keeping the world point under (px, py) where it is
export function zoomAt(f, px = S.size.w / 2, py = midY()) {
  const a = world(px, py);
  S.view.k = Math.max(0.05, Math.min(60, S.view.k * f));
  const b = world(px, py);
  S.view.x += a.x - b.x;
  S.view.y += a.y - b.y;
}
const fitK = () => Math.max(0.05, Math.min((S.size.w - 32) / S.sheet.w, (S.size.h - S.up - 32) / S.sheet.h));
export const isFit = () => !S.view.x && !S.view.y && Math.abs(S.view.k - fitK()) < 1e-6;
export function fit() {
  S.view = { x: 0, y: 0, k: fitK() };
}
