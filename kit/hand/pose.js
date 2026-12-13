// Labs kit · hand/pose.js
// Pure geometry of one hand (no DOM): from the 21 MediaPipe landmarks, already in screen pixels with the same scale on
// both axes, the features a lab reads: size, pinch (with hysteresis), extended fingers, pointing / open / fist, palm
// centre, fingertips and the hand's axis (the line a flat hand draws, from the wrist towards the fingers).
// Landmarks: 0 wrist; thumb 1–4; index 5–8; middle 9–12; ring 13–16; little 17–20 (MCP, PIP, DIP, tip).

export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
export const TIP = { thumb: 4, index: 8, middle: 12, ring: 16, little: 20 };
const PALM = [0, 5, 9, 13, 17];
const AXIS = [0, 5, 6, 7, 8, 9, 10, 11, 12]; // wrist, index and middle fingers: the blade of a flat hand
const FINGERS = [[6, 8], [10, 12], [14, 16], [18, 20]]; // PIP and tip of index, middle, ring, little

// Pinch: thumb tip to index tip, as a fraction of the hand's size (wrist to middle knuckle). On below PINCH_ON, off above
// PINCH_OFF, so a pinch held near the edge does not flicker.
export const PINCH_ON = 0.28;
export const PINCH_OFF = 0.45;
// the pinch ratio of raw landmarks laid out as x, y pairs (42 numbers per hand from offset o)
export function pinchRatioFlat(a, o = 0) {
  const s = Math.hypot(a[o] - a[o + 18], a[o + 1] - a[o + 19]);
  return Math.hypot(a[o + 8] - a[o + 16], a[o + 9] - a[o + 17]) / Math.max(1e-6, s);
}

const d = (P, a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y);

// A features object, filled in place by features() so a tracker can keep one per hand.
export function emptyFeatures() {
  return {
    size: 1,
    pinchRatio: 1,
    pinch: false,
    ext: [false, false, false, false], // index, middle, ring, little extended
    pointing: false,
    open: false,
    fist: false,
    palm: { x: 0, y: 0 },
    tip: { x: 0, y: 0 }, // index fingertip
    thumb: { x: 0, y: 0 }, // thumb tip
    pinchPt: { x: 0, y: 0 }, // between thumb and index tips
    axis: { cx: 0, cy: 0, ux: 1, uy: 0 }, // centre and unit direction, wrist → fingers
  };
}

// P: 21 points {x, y} in pixels. wasPinch: the pinch state of the previous frame (for the hysteresis). out: from
// emptyFeatures(). ratio: the pinch ratio measured on the raw points, if the caller smooths P (a smoothed thumb would
// make the pinch late; the hysteresis already keeps it steady). Returns out.
export function features(P, wasPinch = false, out = emptyFeatures(), ratio = null) {
  const size = Math.max(1e-6, d(P, 0, 9));
  out.size = size;
  out.pinchRatio = ratio ?? d(P, 4, 8) / size;
  out.pinch = wasPinch ? out.pinchRatio < PINCH_OFF : out.pinchRatio < PINCH_ON;
  for (let f = 0; f < 4; f++) out.ext[f] = d(P, 0, FINGERS[f][1]) > 1.15 * d(P, 0, FINGERS[f][0]);
  const [i, m, r, l] = out.ext;
  out.pointing = i && !m && !r && !out.pinch;
  out.open = i && m && r && l && !out.pinch;
  out.fist = !i && !m && !r && !l;
  let px = 0, py = 0;
  for (const k of PALM) {
    px += P[k].x;
    py += P[k].y;
  }
  out.palm.x = px / PALM.length;
  out.palm.y = py / PALM.length;
  out.tip.x = P[8].x;
  out.tip.y = P[8].y;
  out.thumb.x = P[4].x;
  out.thumb.y = P[4].y;
  out.pinchPt.x = (P[4].x + P[8].x) / 2;
  out.pinchPt.y = (P[4].y + P[8].y) / 2;
  axisOf(P, AXIS, out.axis);
  return out;
}

// Principal axis of the points P[ids]: centre and unit direction, oriented from the first point (the wrist) towards the
// last ones (the fingertips).
export function axisOf(P, ids, out = { cx: 0, cy: 0, ux: 1, uy: 0 }) {
  let cx = 0, cy = 0;
  for (const k of ids) {
    cx += P[k].x;
    cy += P[k].y;
  }
  cx /= ids.length;
  cy /= ids.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const k of ids) {
    const dx = P[k].x - cx,
      dy = P[k].y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let ux = Math.cos(th), uy = Math.sin(th);
  const last = P[ids[ids.length - 1]], first = P[ids[0]];
  if ((last.x - first.x) * ux + (last.y - first.y) * uy < 0) {
    ux = -ux;
    uy = -uy;
  }
  out.cx = cx;
  out.cy = cy;
  out.ux = ux;
  out.uy = uy;
  return out;
}

// Slope of a screen direction as a graph slope (y up): m = −uy / ux. Infinity when the direction is vertical.
export function screenSlope(ux, uy) {
  return Math.abs(ux) < 1e-9 ? Infinity : -uy / ux;
}
