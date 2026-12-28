// Torque Lab · bench.js
// The laws of rigid bodies used by the scenes Push, Balance and Falling weight. Pure, tested by tests/.
export const g = 9.81;

/** Torque of a force (fx, fy) applied at (px, py) about (hx, hy), with its lever arm and the foot of that arm. */
export function torqueOf([px, py], [fx, fy], [hx, hy] = [0, 0]) {
  const rx = px - hx,
    ry = py - hy,
    F = Math.hypot(fx, fy),
    tau = rx * fy - ry * fx;
  if (F < 1e-9) return { tau: 0, arm: 0, foot: [px, py], r: Math.hypot(rx, ry), phi: 0 };
  const ux = fx / F,
    uy = fy / F,
    along = -(rx * ux + ry * uy);
  return { tau, arm: Math.abs(tau) / F, foot: [px + ux * along, py + uy * along], r: Math.hypot(rx, ry), phi: Math.atan2(rx * uy - ry * ux, rx * ux + ry * uy) };
}
/** A rectangular plate a × b of mass M that turns about (hx, hy), measured from its middle. */
export const plateInertia = (M, a, b, [hx, hy]) => (M * (a * a + b * b)) / 12 + M * (hx * hx + hy * hy);

// ---- balance
/** The torques of weights [x, m] hanging from a beam about the pivot p: anticlockwise ones on the left. */
export function beamTorques(weights, p, beam = 0) {
  let left = 0,
    right = 0;
  for (const [x, m] of [...weights, [0, beam]]) {
    const q = m * g * (x - p);
    if (q < 0) left -= q;
    else right += q;
  }
  return { left, right, net: left - right };
}
export const beamInertia = (weights, p, beam = 0) => weights.reduce((s, [x, m]) => s + m * (x - p) ** 2, 0) + beam * (4 / 12 + p * p) + 0.02;

/** The bat: its radius along −1…1. Its mass follows the square of the radius. */
export const batRadius = (x) => (x < -1 || x > 1 ? 0 : 0.032 + 0.105 / (1 + Math.exp(-(x - 0.22) * 9)) + (x < -0.94 ? 0.03 : 0));
const CELLS = 2000,
  BAT_MASS = 0.9;
const total = (() => {
  let s = 0;
  for (let i = 0; i < CELLS; i++) s += batRadius(-1 + ((i + 0.5) * 2) / CELLS) ** 2;
  return s;
})();
/** The two pieces of the bat cut at p: mass and centre of each, and the balance point of the whole. */
export function batPieces(p) {
  const out = [
    { m: 0, x: 0 },
    { m: 0, x: 0 },
  ];
  for (let i = 0; i < CELLS; i++) {
    const x = -1 + ((i + 0.5) * 2) / CELLS,
      m = (BAT_MASS * batRadius(x) ** 2) / total,
      q = out[x < p ? 0 : 1];
    q.m += m;
    q.x += m * x;
  }
  const c = (out[0].x + out[1].x) / (out[0].m + out[1].m);
  for (const q of out) q.x = q.m ? q.x / q.m : p;
  return { left: out[0], right: out[1], centre: c, mass: BAT_MASS };
}

// ---- the falling weight
export const DRUM = 0.05, // the axle and the drum, kg·m²
  BODY = 1; // mass of the body on the axle, kg
/** Moment of inertia of what turns: two masses of half BODY each at d, or a disc or a hoop of radius d. */
export const bodyInertia = (kind, d) => DRUM + BODY * d * d * (kind === "disc" ? 0.5 : 1);
/** The weight m on a string round a drum of radius r: its acceleration and the pull of the string. */
export function fall(m, r, I, rub = 0) {
  const a = Math.max(0, ((m * g * r - rub) * r) / (I + m * r * r));
  return { a, T: m * (g - a), alpha: a / r };
}
/** The moment of inertia worked out from a measured time of fall. */
export const inertiaFrom = (m, r, h, t) => m * r * r * ((g * t * t) / (2 * h) - 1);
/** The straight line through points [x, y]: slope and intercept, or null. */
export function lineFit(pts) {
  const n = pts.length,
    mx = pts.reduce((s, p) => s + p[0], 0) / n,
    my = pts.reduce((s, p) => s + p[1], 0) / n,
    xx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  if (n < 2 || xx < 1e-6) return null;
  const a = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / xx;
  return { a, b: my - a * mx };
}
