// Torque Lab · cluster.js
// Particles joined by links, moved one by one with F = ma. A link pulls or pushes its two ends with opposite forces along the
// line that joins them, and nothing else is assumed: no torque, no moment of inertia. Pure, tested by tests/.
export const STEP = 1 / 4000;

export class Cluster {
  /** masses: one for each point; w0: the rate at which a "rigid" link would shake, rad/s (300: as good as rigid). */
  constructor({ pts, links }, masses, { w0 = 300, damp = 0.25 } = {}) {
    const n = (this.n = pts.length);
    this.m = Float64Array.from(masses);
    this.x = Float64Array.from(pts, (p) => p[0]);
    this.y = Float64Array.from(pts, (p) => p[1]);
    this.x0 = this.x.slice();
    this.y0 = this.y.slice();
    for (const k of ["vx", "vy", "ax", "ay", "fx", "fy"]) this[k] = new Float64Array(n);
    this.links = links.map(([i, j, kind]) => ({ i, j, kind, l: Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]), pull: 0 }));
    this.pins = [];
    this.pin = null;
    this.setStiffness(w0, damp);
  }
  setStiffness(w0, damp = this.damp) {
    const m = this.m.reduce((a, b) => a + b, 0) / this.n;
    this.damp = damp;
    this.k = m * w0 * w0;
    this.c = 2 * damp * m * w0;
  }
  /** A fixed point of the bench: links from it to the particles near it. Their pull has no lever arm about it. */
  setPin(px, py, count = 5) {
    this.pin = [px, py];
    this.pins = Array.from({ length: this.n }, (_, i) => ({ i, l: Math.hypot(this.x[i] - px, this.y[i] - py), pull: 0 }))
      .filter((q) => q.l > 1e-6)
      .sort((a, b) => a.l - b.l)
      .slice(0, count);
  }
  /** Turns the body as a rigid one at ω about its reference point. */
  spin(w) {
    const [cx, cy] = this.ref();
    for (let i = 0; i < this.n; i++) {
      this.vx[i] += -w * (this.y[i] - cy);
      this.vy[i] += w * (this.x[i] - cx);
    }
  }
  /** The forces now: ext is a list of { i, fx, fy }. Fills ax, ay and the pull of every link (positive: it pulls). */
  forces(ext = []) {
    const { x, y, vx, vy, fx, fy, k, c } = this;
    fx.fill(0);
    fy.fill(0);
    for (const q of this.links) {
      const { i, j } = q,
        dx = x[j] - x[i],
        dy = y[j] - y[i],
        r = Math.hypot(dx, dy) || 1e-12,
        ux = dx / r,
        uy = dy / r,
        f = k * (r - q.l) + c * ((vx[j] - vx[i]) * ux + (vy[j] - vy[i]) * uy);
      q.pull = f;
      fx[i] += f * ux;
      fy[i] += f * uy;
      fx[j] -= f * ux;
      fy[j] -= f * uy;
    }
    if (this.pin)
      for (const q of this.pins) {
        const dx = this.pin[0] - x[q.i],
          dy = this.pin[1] - y[q.i],
          r = Math.hypot(dx, dy) || 1e-12,
          ux = dx / r,
          uy = dy / r,
          f = 3 * k * (r - q.l) - c * (vx[q.i] * ux + vy[q.i] * uy);
        q.pull = f;
        fx[q.i] += f * ux;
        fy[q.i] += f * uy;
      }
    for (const { i, fx: a, fy: b } of ext) {
      fx[i] += a;
      fy[i] += b;
    }
    for (let i = 0; i < this.n; i++) {
      this.ax[i] = fx[i] / this.m[i];
      this.ay[i] = fy[i] / this.m[i];
    }
  }
  step(dt, ext) {
    this.forces(typeof ext === "function" ? ext() : ext);
    for (let i = 0; i < this.n; i++) {
      this.vx[i] += this.ax[i] * dt;
      this.vy[i] += this.ay[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
    }
  }
  centre() {
    let M = 0,
      a = 0,
      b = 0,
      u = 0,
      v = 0;
    for (let i = 0; i < this.n; i++) {
      const m = this.m[i];
      M += m;
      a += m * this.x[i];
      b += m * this.y[i];
      u += m * this.vx[i];
      v += m * this.vy[i];
    }
    return { x: a / M, y: b / M, vx: u / M, vy: v / M, M };
  }
  /** The point everything is measured from: the pin, or the centre of mass of a free body. */
  ref() {
    if (this.pin) return [this.pin[0], this.pin[1], 0, 0];
    const c = this.centre();
    return [c.x, c.y, c.vx, c.vy];
  }
  /** What the particles add up to about that point: I = Σmr², L = Σ r × mv, and L/I. */
  sums() {
    const [cx, cy, cu, cv] = this.ref();
    let I = 0,
      L = 0,
      K = 0;
    for (let i = 0; i < this.n; i++) {
      const rx = this.x[i] - cx,
        ry = this.y[i] - cy,
        m = this.m[i];
      I += m * (rx * rx + ry * ry);
      L += m * (rx * (this.vy[i] - cv) - ry * (this.vx[i] - cu));
      K += 0.5 * m * (this.vx[i] ** 2 + this.vy[i] ** 2);
    }
    return { I, L, K, w: I ? L / I : 0 };
  }
  /** Torques about the reference point: of the outer forces, of the links added up, and of the links without their signs. */
  torques(ext = []) {
    const [cx, cy] = this.ref();
    let out = 0,
      inner = 0,
      size = 0;
    for (const { i, fx, fy } of ext) out += (this.x[i] - cx) * fy - (this.y[i] - cy) * fx;
    for (const { i, j, pull } of this.links) {
      const dx = this.x[j] - this.x[i],
        dy = this.y[j] - this.y[i],
        r = Math.hypot(dx, dy) || 1e-12,
        a = ((this.x[i] - cx) * dy - (this.y[i] - cy) * dx) * (pull / r),
        b = -((this.x[j] - cx) * dy - (this.y[j] - cy) * dx) * (pull / r);
      inner += a + b;
      size += Math.abs(a) + Math.abs(b);
    }
    return { out, inner, size };
  }
  /** How far the body has turned: the angle that best lays the starting shape on the present one. */
  angle() {
    const c = this.pin ? { x: this.pin[0], y: this.pin[1] } : this.centre();
    let M = 0,
      ax = 0,
      ay = 0;
    if (!this.pin)
      for (let i = 0; i < this.n; i++) {
        M += this.m[i];
        ax += this.m[i] * this.x0[i];
        ay += this.m[i] * this.y0[i];
      }
    const ox = this.pin ? this.pin[0] : ax / M,
      oy = this.pin ? this.pin[1] : ay / M;
    let s = 0,
      q = 0;
    for (let i = 0; i < this.n; i++) {
      const a = this.x0[i] - ox,
        b = this.y0[i] - oy,
        u = this.x[i] - c.x,
        v = this.y[i] - c.y;
      s += a * v - b * u;
      q += a * u + b * v;
    }
    return Math.atan2(s, q);
  }
}

export const M = 2, // mass of every body of the scene "many", kg
  R = 1, // radius of the disc, half length of the rod, m
  L = 2;

/** Where a body is pinned: its middle or its left end. */
export const pinOf = (shape, pin) => (pin === "free" ? null : pin === "mid" ? [0, 0] : [-R, 0]);
/** The moment of inertia of the full body, the value Σmr² goes to as the particles become many. */
export function fullInertia(shape, pin) {
  const own = { disc: (M * R * R) / 2, rod: (M * L * L) / 12, tri: M * R * R, chain: null }[shape];
  return own === null ? null : own + (pin === "end" ? M * R * R : 0);
}
