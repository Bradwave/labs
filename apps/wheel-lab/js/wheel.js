// Wheel Lab · wheel.js
// How a wheel moves: rolling and slipping, slopes and tables, the wheel that is not perfect. Pure, tested by tests/.
export const g = 9.81;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** I = k m R² of the bodies that roll. */
export const BODIES = { hoop: 1, hollow: 2 / 3, disc: 1 / 2, sphere: 2 / 5, block: 0 };

// Everywhere: x to the right, a wheel that rolls to the right turns clockwise; here ω counts positive when it does.

/** Velocity of a point of the wheel at (r, φ) from its centre, φ from the x axis, for a centre at v and an angular speed w. */
export const pointVelocity = (v, w, r, phi) => [v + w * r * Math.sin(phi), -w * r * Math.cos(phi)];

/**
 * A wheel on level ground with a motor torque tau and a horizontal pull F on the axle. Gives the friction f on the wheel
 * (positive forwards), the friction a wheel that does not slip needs, and the accelerations.
 */
export function onGround({ m, R, k, mu, tau = 0, F = 0, v, w }, still = 1e-9) {
  const I = k * m * R * R,
    most = mu * m * g,
    slip = w * R - v,
    a = (F + tau / R) / (m * (1 + k)),
    need = m * a - F;
  if (Math.abs(slip) < still && Math.abs(need) <= most + 1e-9) return { f: need, need, most, a, al: a / R, rolls: true };
  const f = Math.abs(slip) < still ? Math.sign(need) * most : Math.sign(slip) * most;
  return { f, need, most, a: (F + f) / m, al: (tau - f * R) / I, rolls: false };
}
/** One step of that wheel; it finds the instant the slipping ends. Gives back the new v and w and the state. */
export function groundStep(p, dt) {
  const q = onGround(p);
  let v = p.v + q.a * dt,
    w = p.w + q.al * dt;
  const before = p.w * p.R - p.v,
    after = w * p.R - v;
  if (!q.rolls && before * after < 0) {
    // it stops slipping within the step
    const s = before / (before - after);
    v = p.v + q.a * dt * s;
    w = v / p.R;
  }
  return { ...q, v, w };
}
/** Where the slipping ends for a wheel left alone: v = (v0 + k ω0 R)/(1 + k). */
export const endSpeed = (v0, w0R, k) => (v0 + k * w0R) / (1 + k);

// ---- a slope, a table, the floor
/** Acceleration down a slope, and the friction that rolling needs, as a part of the weight across the slope. */
export function onSlope(angle, k, mu) {
  const needs = k ? (Math.tan(angle) * k) / (1 + k) : 0; // f/N
  if (!k) return { a: g * Math.sin(angle), needs: 0, rolls: true, f: 0, slides: true };
  if (needs <= mu) return { a: (g * Math.sin(angle)) / (1 + k), needs, rolls: true, f: needs };
  return { a: g * (Math.sin(angle) - mu * Math.cos(angle)), needs, rolls: false, f: mu };
}
/** k worked out from a flight: height lost on the slope, height of the table, landing distance. */
export const kFrom = (h, H, x) => (4 * h * H) / (x * x) - 1;

/**
 * The run of one body: down a slope of height h and angle α, along a table of length D, over its edge, to the floor H below.
 * R is its radius. Made of pieces with known laws, except the tipping over the edge, which is worked out step by step.
 */
export function buildRun({ h, angle, k, mu, D, H, R }) {
  const s = onSlope(angle, k, mu),
    len = h / Math.sin(angle),
    t1 = s.a > 0 ? Math.sqrt((2 * len) / s.a) : Infinity,
    v1 = s.a * t1,
    al = s.rolls ? s.a / R : (mu * g * Math.cos(angle)) / (k * R),
    w1 = k ? al * t1 : 0,
    slides = !k;
  // on the table: still slipping if it slipped on the slope
  let v = v1,
    w = w1,
    t = t1,
    x = 0;
  const table = [[t, x, v, w]];
  if (k && !s.rolls) {
    const tS = (v1 - w1 * R) / (mu * g * (1 + 1 / k)),
      dS = v1 * tS - 0.5 * mu * g * tS * tS;
    if (dS < D) {
      t += tS;
      x = dS;
      v = v1 - mu * g * tS;
      w = v / R;
    } else {
      const tt = (v1 - Math.sqrt(v1 * v1 - 2 * mu * g * D)) / (mu * g);
      t += tt;
      x = D;
      v = v1 - mu * g * tt;
      w += (mu * g * tt) / (k * R);
    }
    table.push([t, x, v, w]);
  }
  if (x < D) {
    t += (D - x) / v;
    table.push([t, D, v, w]);
  }
  const tEdge = t;
  // a slow ball tips round the edge before it leaves it: θ'' = g sin θ / (R(1 + k))
  const tip = [];
  let th = 0,
    leave = { x: D, y: H + R, vx: v, vy: 0, w };
  if (!slides && v * v < g * R) {
    let tt = 0,
      om = v / R;
    const dt = 1e-4;
    while (tt < 3) {
      tip.push([tEdge + tt, th, om]);
      if (g * Math.cos(th) <= om * om * R) break;
      om += ((g * Math.sin(th)) / (R * (1 + k))) * dt;
      th += om * dt;
      tt += dt;
    }
    t = tEdge + tt;
    leave = { x: D + R * Math.sin(th), y: H + R * Math.cos(th), vx: om * R * Math.cos(th), vy: -om * R * Math.sin(th), w: om };
  }
  const fallT = (leave.vy + Math.sqrt(leave.vy ** 2 + 2 * g * Math.max(0, leave.y - R))) / g,
    tFly = t,
    tLand = t + fallT,
    land = leave.x + leave.vx * fallT;
  // the turning angle at the end of each piece
  const corner = R * Math.tan(angle / 2),
    turned1 = 0.5 * al * t1 * t1 * (k ? 1 : 0);
  return {
    ...s, len, t1, v1, w1, vEdge: v, wEdge: w, tEdge, tFly, tLand, land, tips: tip.length > 0, leave, R, k,
    /** Everything at time t: where, how fast, how far turned, on what. Heights from the floor, x from the foot of the slope. */
    at(time) {
      if (time <= t1) {
        // the ball touches slope and table together a little before the corner
        const d = 0.5 * s.a * time * time,
          up = len - d + corner;
        return { on: "slope", d, x: -up * Math.cos(angle) + R * Math.sin(angle), y: H + up * Math.sin(angle) + R * Math.cos(angle), vx: s.a * time * Math.cos(angle), vy: -s.a * time * Math.sin(angle), v: s.a * time, w: k ? al * time : 0, a: k ? 0.5 * al * time * time : 0 };
      }
      if (time <= tEdge) {
        let i = table.length - 1;
        while (i > 0 && table[i][0] > time) i--;
        const [ta, xa, va, wa] = table[i],
          nx = table[Math.min(i + 1, table.length - 1)],
          span = nx[0] - ta || 1,
          u = time - ta,
          acc = (nx[2] - va) / span,
          alp = (nx[3] - wa) / span;
        let a = turned1;
        for (let j = 0; j < i; j++) a += ((table[j][3] + table[j + 1][3]) / 2) * (table[j + 1][0] - table[j][0]);
        const at = xa + va * u + 0.5 * acc * u * u;
        return { on: "table", x: at + corner * (1 - at / D), y: H + R, vx: va + acc * u, vy: 0, v: va + acc * u, w: wa + alp * u, a: a + wa * u + 0.5 * alp * u * u };
      }
      let turnedE = turned1;
      for (let j = 0; j + 1 < table.length; j++) turnedE += ((table[j][3] + table[j + 1][3]) / 2) * (table[j + 1][0] - table[j][0]);
      if (time < tFly) {
        const q = tip[Math.min(tip.length - 1, Math.round((time - tEdge) / 1e-4))];
        return { on: "edge", x: D + R * Math.sin(q[1]), y: H + R * Math.cos(q[1]), vx: q[2] * R * Math.cos(q[1]), vy: -q[2] * R * Math.sin(q[1]), v: q[2] * R, w: q[2], a: turnedE + q[1] };
      }
      const u = Math.min(time, tLand) - tFly;
      return { on: time < tLand ? "air" : "floor", x: leave.x + leave.vx * u, y: Math.max(R, leave.y + leave.vy * u - 0.5 * g * u * u), vx: leave.vx, vy: leave.vy - g * u, v: Math.hypot(leave.vx, leave.vy - g * u), w: leave.w, a: turnedE + th + leave.w * u };
    },
  };
}

// ---- the real wheel
/**
 * A wheel that gives by dent·R at the ground. Its patch reaches a = √(2Rδ) before and behind the axle. With the part `loss`
 * of the work of squeezing lost, the front pushes back harder than the rear, and the push of the ground passes a little in
 * front of the axle: e = loss·s·a/4, where s ≈ 0.9 is the reach of a real pressure curve.
 */
export function contact({ R, dent, loss }) {
  const delta = dent * R,
    a = Math.sqrt(2 * R * delta),
    e = (0.9 * loss * a) / 4;
  return { delta, a, e, crr: e / R };
}
/** Pressure along the patch, s from −1 (behind) to 1 (in front), at 1 in the middle of a wheel that loses nothing. */
export const pressure = (s, loss) => (Math.abs(s) >= 1 ? 0 : Math.sqrt(1 - s * s) * (1 + (loss / 2) * (s > 0 ? 1 : -1) * Math.min(1, Math.abs(s) * 6)));
/** A wheel left to roll with that push of the ground: the forces, and how far it goes. */
export function coast({ m, R, k, crr, v }) {
  const e = crr * R,
    N = m * g,
    f = (N * e) / (R * (1 + k)); // backwards; it slows v, and by itself it would speed ω up
  return { e, N, f, a: -f / m, far: crr ? (v * v * (1 + k)) / (2 * g * crr) : Infinity, up: f * R, down: N * e };
}
