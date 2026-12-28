// Spin Lab · spin.js
// Angular momentum in four systems: a skater with two masses, two discs that touch, a puck and a target, a satellite with a
// wheel inside. Pure, tested by tests/.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const cross = ([ax, ay], [bx, by]) => ax * by - ay * bx;

/** A platform of inertia I0 with two masses m at distance r. The arms move them; a brake is the only outside torque. */
export class Skater {
  constructor({ I0, m, r, w }) {
    Object.assign(this, { I0, m, r, rv: 0, w, th: 0, work: 0, heat: 0, free: null, fr: 0, ft: 0 });
    this.L = this.I * w;
    this.K0 = this.K;
    this.fr = -m * r * w * w;
  }
  get I() {
    return this.I0 + (this.free ? 0 : 2 * this.m * this.r * this.r);
  }
  /** Angular momentum of the platform and of the two masses. */
  parts() {
    const a = this.I0 * this.w;
    return { platform: a, masses: this.free ? this.free.reduce((s, q) => s + this.m * cross([q.x, q.y], [q.vx, q.vy]), 0) : 2 * this.m * this.r * this.r * this.w };
  }
  get K() {
    const turn = 0.5 * this.I * this.w * this.w;
    return turn + (this.free ? this.free.reduce((s, q) => s + 0.5 * this.m * (q.vx ** 2 + q.vy ** 2), 0) : this.m * this.rv * this.rv);
  }
  masses() {
    if (this.free) return this.free.map((q) => [q.x, q.y]);
    const c = this.r * Math.cos(this.th),
      s = this.r * Math.sin(this.th);
    return [[c, s], [-c, -s]];
  }
  /** Opens the hands: from now on the masses go straight. */
  letGo() {
    if (this.free || !this.m) return;
    const c = Math.cos(this.th),
      s = Math.sin(this.th);
    this.free = [1, -1].map((k) => ({ x: k * this.r * c, y: k * this.r * s, vx: k * (this.rv * c - this.r * this.w * s), vy: k * (this.rv * s + this.r * this.w * c) }));
    this.L = this.I0 * this.w;
    this.fr = this.ft = 0;
  }
  /** target: the distance the arms go to; brake: outside torque against the motion, N·m. */
  step(dt, target, brake = 0) {
    const { m } = this,
      w0 = this.w;
    let ra = 0;
    if (!this.free) {
      const want = clamp((target - this.r) * 5, -0.8, 0.8),
        was = this.rv,
        r0 = this.r;
      this.rv = was + clamp(want - was, -7 * dt, 7 * dt);
      this.r += ((was + this.rv) / 2) * dt;
      ra = (this.rv - was) / dt;
      if (brake && w0) this.L -= Math.min(Math.abs(this.L), brake * dt) * Math.sign(this.L);
      this.w = this.I ? this.L / this.I : 0;
      const rm = (r0 + this.r) / 2,
        wm2 = (w0 * r0 * r0) * (this.w * this.r * this.r) / rm ** 4;
      // what the hands do on each mass: along the arm, and across it
      this.fr = m * (ra - rm * wm2);
      this.ft = m * ((rm * (this.w - w0)) / dt + (was + this.rv) * ((w0 + this.w) / 2));
      this.work += 2 * this.fr * (this.r - r0);
    } else {
      if (brake && w0) this.L -= Math.min(Math.abs(this.L), brake * dt) * Math.sign(this.L);
      this.w = this.I0 ? this.L / this.I0 : 0;
      for (const q of this.free) {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
      }
    }
    this.heat += brake * Math.abs((w0 + this.w) / 2) * dt * (w0 ? 1 : 0);
    this.th += ((w0 + this.w) / 2) * dt;
  }
}

/** Two discs on one axle. Friction gives them opposite torques until they turn together. */
export class Discs {
  constructor({ I1, w1, I2, w2, tau }) {
    Object.assign(this, { I1, w1, I2, w2, tau, a1: 0, a2: 0, heat: 0, t1: 0, together: false });
    this.K0 = this.K;
  }
  get K() {
    return 0.5 * this.I1 * this.w1 ** 2 + 0.5 * this.I2 * this.w2 ** 2;
  }
  get end() {
    return (this.I1 * this.w1 + this.I2 * this.w2) / (this.I1 + this.I2);
  }
  /** How long they rub. */
  get rub() {
    return Math.abs(this.w1 - this.w2) / (this.tau * (1 / this.I1 + 1 / this.I2));
  }
  step(dt, touch) {
    this.t1 = 0;
    const [u, v] = [this.w1, this.w2];
    if (touch) {
      const gap = u - v,
        most = this.tau * dt * (1 / this.I1 + 1 / this.I2);
      if (Math.abs(gap) <= most + 1e-12) {
        const w = this.end;
        if (Math.abs(gap) > 1e-9) this.t1 = (this.I1 * (w - u)) / dt;
        this.w1 = this.w2 = w;
        this.together = true;
      } else {
        this.t1 = -Math.sign(gap) * this.tau; // on the lower disc; the upper one gets the opposite
        this.w1 += (this.t1 * dt) / this.I1;
        this.w2 -= (this.t1 * dt) / this.I2;
        this.together = false;
      }
      this.heat = this.heat + Math.abs(this.t1) * Math.abs((gap + this.w1 - this.w2) / 2) * dt;
    } else this.together = false;
    this.a1 += ((u + this.w1) / 2) * dt;
    this.a2 += ((v + this.w2) / 2) * dt;
  }
}

export const LEN = 1.6; // length of the door and of the rod, m
/**
 * A puck of mass m that arrives at speed v along x and hits a target of mass M standing along y. b: where it hits, from the
 * hinge (door) or from the middle (rod). e: 1 a perfect bounce, 0 it sticks. J is the push on the puck (against its motion),
 * H the push of the hinge on the door.
 */
export function impact({ kind, m, v, M, b, e }) {
  if (kind === "door") {
    const I = (M * LEN * LEN) / 3,
      J = ((1 + e) * v) / (1 / m + (b * b) / I),
      w = (J * b) / I; // about the hinge; clockwise is negative: the door goes towards +x
    return { J, v: v - J / m, w: -w, V: (w * LEN) / 2, H: M * ((w * LEN) / 2) - J, lost: 0.5 * m * v * v - 0.5 * m * (v - J / m) ** 2 - 0.5 * I * w * w };
  }
  const I = (M * LEN * LEN) / 12,
    J = ((1 + e) * v) / (1 / m + 1 / M + (b * b) / I),
    w = (J * b) / I;
  return { J, v: v - J / m, w: -w, V: J / M, H: 0, lost: 0.5 * m * v * v - 0.5 * m * (v - J / m) ** 2 - 0.5 * M * (J / M) ** 2 - 0.5 * I * w * w };
}
/** The whole flight, before and after. at(t) → { puck, target: { x, y, th, vx, vy, w }, hit }. The target stands at x = X, its middle at y = 0. */
export function flight({ kind, m, v, M, b, e, X = 0.7, x0 = -2.2 }) {
  const y = kind === "door" ? b - LEN / 2 : b,
    hits = kind !== "none" && (kind === "door" ? b > 0 && b <= LEN : Math.abs(b) <= LEN / 2),
    T = hits ? (X - x0) / v : Infinity,
    q = hits ? impact({ kind, m, v, M, b, e }) : null,
    stuck = hits && e === 0,
    hinge = [X, -LEN / 2],
    all = m + M;
  return {
    T,
    q,
    y,
    hinge,
    at(t) {
      const s = t - T;
      if (!(s > 0)) {
        const puck = { x: x0 + v * t, y, vx: v, vy: 0 };
        return { puck, target: kind === "none" ? null : { x: X, y: 0, th: 0, vx: 0, vy: 0, w: 0 }, hit: false };
      }
      const { w } = q;
      let target, puck;
      if (kind === "door") {
        const th = w * s,
          c = Math.cos(th),
          n = Math.sin(th),
          h = LEN / 2;
        target = { x: X - h * n, y: hinge[1] + h * c, th, w, vx: -w * h * c, vy: -w * h * n };
        puck = stuck ? { x: X - b * n, y: hinge[1] + b * c, vx: -w * b * c, vy: -w * b * n } : { x: X + q.v * s, y, vx: q.v, vy: 0 };
      } else if (stuck) {
        // one body: it turns about the centre of mass of the two
        const G = [X, (m * y) / all],
          V = (m * v) / all,
          th = w * s,
          put = (d) => ({ x: G[0] + V * s - d * Math.sin(th), y: G[1] + d * Math.cos(th), vx: V - w * d * Math.cos(th), vy: -w * d * Math.sin(th) });
        target = { ...put(-G[1]), th, w };
        puck = put(y - G[1]);
      } else {
        target = { x: X + q.V * s, y: 0, th: w * s, w, vx: q.V, vy: 0 };
        puck = { x: X + q.v * s, y, vx: q.v, vy: 0 };
      }
      return { puck, target, hit: true };
    },
  };
}
/** Angular momentum of the puck and of the target about P. */
export function momenta({ puck, target }, m, M, P) {
  const of = (q, k) => k * cross([q.x - P[0], q.y - P[1]], [q.vx, q.vy]);
  return { puck: of(puck, m), target: target ? of(target, M) + ((M * LEN * LEN) / 12) * target.w : 0 };
}

/** A body with a wheel inside. The motor turns one against the other; only the thrusters can change the total. */
export class Satellite {
  constructor({ Ib, Iw }) {
    Object.assign(this, { Ib, Iw, a: 0, wb: 0, rel: 0, ang: 0, L: 0, motor: 0 });
  }
  get ww() {
    return this.wb + this.rel;
  }
  /** want: the speed of the wheel relative to the body; push: outside torque. The motor gives at most `most` N·m. */
  step(dt, want, push = 0, most = 3) {
    const { Ib, Iw } = this,
      was = [this.wb, this.rel],
      wheel = this.ww;
    this.L += push * dt;
    // relative acceleration for a motor torque T with the push on the body: T/Iw + T/Ib − push/Ib
    const gain = 1 / Iw + 1 / Ib,
      T = clamp((want - this.rel) / dt / gain + push / Ib / gain, -most, most);
    this.rel += (T * gain - push / Ib) * dt;
    this.wb = (this.L - Iw * this.rel) / (Ib + Iw);
    this.motor = (Iw * (this.ww - wheel)) / dt;
    this.a += ((was[0] + this.wb) / 2) * dt;
    this.ang += ((was[1] + this.rel) / 2) * dt;
  }
}
