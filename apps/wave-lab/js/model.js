// Wave Lab · model.js
// Two scales of the same phenomenon. Near: a charge that moves, and its field, which spreads at the speed of light (c = 1 here,
// lengths in units of c × 1 s). Far: a plane wave along z with its two components, the polarisation and a polariser.
// Tested in Node.

// ---------- the charge
const smooth = (u) => u * u * u * (10 - 15 * u + 6 * u * u); // 0 → 1 with speed and acceleration zero at both ends
/**
 * Ready-made motions: position at time t. beta: top speed as a fraction of c; A: half the size of the path.
 * osc: up and down; circ: around; kick: still, then a dash to the other side, then still.
 */
export function motionAt(kind, t, beta, A) {
  if (kind === "circ") return [A * Math.cos((beta / A) * t), A * Math.sin((beta / A) * t)];
  if (kind === "kick") {
    const T = (2 * A * 1.875) / beta, // 1.875 is the top slope of smooth()
      rest = 3,
      u = (((t + rest) % (2 * (T + rest))) + 2 * (T + rest)) % (2 * (T + rest)),
      half = u < T + rest ? 0 : 1,
      s = Math.min(1, Math.max(0, (u - half * (T + rest) - rest) / T));
    return [A * (half ? 1 - 2 * smooth(s) : -1 + 2 * smooth(s)), 0];
  }
  return [0, A * Math.sin((beta / A) * t)];
}

/**
 * The field lines of a moving charge. Each line carries a direction n; what left the charge at time τ along n is now at
 * r(τ) + (t − τ) n(τ). With dn/dτ = −γ² n × ((n − β) × β′) that curve is an exact line of the Liénard–Wiechert field.
 */
export class Charge {
  constructor(lines = 24, span = 9) {
    this.span = span; // how long the past is kept
    this.n = lines;
    this.past = []; // newest last: { t, x, y, bx, by, ax, ay, n: Float64Array of angles }
  }
  start(x, y, t = 0) {
    const n = Float64Array.from({ length: this.n }, (_, i) => ((i + 0.5) / this.n) * 2 * Math.PI);
    this.past = [
      { t: t - this.span - 1, x, y, bx: 0, by: 0, ax: 0, ay: 0, n },
      { t, x, y, bx: 0, by: 0, ax: 0, ay: 0, n },
    ];
  }
  get now() {
    return this.past.at(-1);
  }
  // to (x, y) at time t; faster than 0.97 c is not allowed
  push(t, x, y) {
    const p = this.now,
      dt = t - p.t;
    if (dt <= 0) return;
    let bx = (x - p.x) / dt,
      by = (y - p.y) / dt;
    const v = Math.hypot(bx, by);
    if (v > 0.97) {
      bx *= 0.97 / v;
      by *= 0.97 / v;
      x = p.x + bx * dt;
      y = p.y + by * dt;
    }
    const ax = (bx - p.bx) / dt,
      ay = (by - p.by) / dt;
    const n = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      // in the plane the direction only turns: angular speed = n × dn/dτ, in two half steps
      const rate = (a, ux, uy) => {
        const c = Math.cos(a),
          s = Math.sin(a),
          g2 = 1 / (1 - ux * ux - uy * uy),
          nb = c * ax + s * ay,
          k = 1 - c * ux - s * uy;
        // dn/dτ = −γ² [(n − β)(n·β′) − β′ (n·(n − β))], projected on (−s, c)
        return -g2 * ((s * ux - c * uy) * nb - (-s * ax + c * ay) * k);
      };
      const a0 = p.n[i],
        k1 = rate(a0, p.bx, p.by),
        k2 = rate(a0 + (k1 * dt) / 2, (p.bx + bx) / 2, (p.by + by) / 2);
      n[i] = a0 + k2 * dt;
    }
    this.past.push({ t, x, y, bx, by, ax, ay, n });
    while (this.past.length > 2 && this.past[1].t < t - this.span) this.past.shift();
  }
  line(i, every = 1) {
    const { t } = this.now,
      out = [];
    for (let k = this.past.length - 1; k >= 0; k -= k > every || k === 0 ? every : k) {
      const p = this.past[k],
        r = t - p.t;
      out.push([p.x + r * Math.cos(p.n[i]), p.y + r * Math.sin(p.n[i])]);
      if (k === 0) break;
    }
    return out;
  }
  /** The moment in the past whose light is reaching (x, y) now: |x − r(τ)| = t − τ. */
  retarded(x, y) {
    const { past } = this,
      t = this.now.t;
    let lo = 0,
      hi = past.length - 1;
    if (Math.hypot(x - past[0].x, y - past[0].y) >= t - past[0].t) return past[0];
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1,
        p = past[m];
      Math.hypot(x - p.x, y - p.y) < t - p.t ? (lo = m) : (hi = m);
    }
    return past[lo];
  }
  /** The two parts of the field at (x, y), in units of q/(4πε₀): attached to the charge (1/r²) and radiated (1/r). */
  field(x, y) {
    const p = this.retarded(x, y),
      dx = x - p.x,
      dy = y - p.y,
      R = Math.max(0.05, Math.hypot(dx, dy)),
      nx = dx / R,
      ny = dy / R,
      k = (1 - nx * p.bx - ny * p.by) ** 3,
      ux = nx - p.bx,
      uy = ny - p.by,
      g2 = 1 / (1 - p.bx * p.bx - p.by * p.by),
      na = nx * p.ax + ny * p.ay,
      nu = nx * ux + ny * uy;
    return {
      near: [ux / (g2 * k * R * R), uy / (g2 * k * R * R)],
      far: [(ux * na - p.ax * nu) / (k * R), (uy * na - p.ay * nu) / (k * R)],
    };
  }
}

/**
 * The field for the probes, light enough for a thousand of them at every frame: only the radiated part, for a slow charge,
 * E = −a⊥ / R, with a and R taken when the light left (c = 1). The charge may be moved faster than light here, so that it
 * keeps up with a finger: a probe then takes the latest news that has reached it.
 */
export class Ripples {
  constructor(dt = 1 / 40, span = 25) {
    this.dt = dt;
    this.size = Math.ceil(span / dt);
    for (const k of ["x", "y", "ax", "ay"]) this[k] = new Float64Array(this.size);
    this.start(0, 0);
  }
  start(x, y) {
    this.head = 0; // where the newest is; older ones follow
    this.x.fill(x);
    this.y.fill(y);
    this.ax.fill(0);
    this.ay.fill(0);
  }
  push(x, y, ax, ay) {
    const i = (this.head = (this.head || this.size) - 1);
    this.x[i] = x;
    this.y[i] = y;
    this.ax[i] = ax;
    this.ay[i] = ay;
  }
  /** The field at (x, y), across the line of sight: the sign says which side. top: the highest speed the charge can have. */
  at(x, y, top = Ripples.TOP) {
    const { dt, size, head } = this,
      each = dt * (1 + top); // a step into the past brings the charge and its light closer by this much at most
    let k = 0,
      before = 0;
    while (k < size) {
      const i = (head + k) % size,
        dx = x - this.x[i],
        dy = y - this.y[i],
        R = Math.hypot(dx, dy),
        gap = R - k * dt;
      if (gap <= 0) {
        // between this moment and the one after it
        const j = k ? (i || size) - 1 : i,
          f = k ? before / (before - gap) : 0,
          ax = this.ax[j] + (this.ax[i] - this.ax[j]) * f,
          ay = this.ay[j] + (this.ay[i] - this.ay[j]) * f;
        return (ax * dy - ay * dx) / (Math.max(R, 1e-6) * Math.max(R, 0.4));
      }
      before = gap;
      k += Math.max(1, Math.floor(gap / each));
    }
    return 0;
  }
}
Ripples.TOP = 4;
/** One step of a charge { x, y, vx, vy } held by a finger at (tx, ty): a spring without bounce. Returns its acceleration. */
export function follow(p, tx, ty, dt, stiff = 3.2, top = Ripples.TOP) {
  const ax = stiff * stiff * (tx - p.x) - 2 * stiff * p.vx,
    ay = stiff * stiff * (ty - p.y) - 2 * stiff * p.vy;
  let vx = p.vx + ax * dt,
    vy = p.vy + ay * dt;
  const v = Math.hypot(vx, vy);
  if (v > top) {
    vx *= top / v;
    vy *= top / v;
  }
  const a = [(vx - p.vx) / dt, (vy - p.vy) / dt];
  Object.assign(p, { x: p.x + vx * dt, y: p.y + vy * dt, vx, vy });
  return a;
}

// ---------- the plane wave: E = (Ax cos φ, Ay cos(φ + δ)), φ = 2π (z/λ − t), B = ẑ × E (in units where c = 1)
export const phi = (z, t, lambda) => 2 * Math.PI * (z / lambda - t);
export function wave({ ax, ay, delta }, p) {
  const d = (delta * Math.PI) / 180,
    ex = ax * Math.cos(p),
    ey = ay * Math.cos(p + d);
  return { ex, ey, bx: -ey, by: ex };
}
/** After an ideal polariser with its axis at angle th (degrees): only the component along the axis goes on. */
export function polarise(w, p, th) {
  const { ex, ey } = wave(w, p),
    a = (th * Math.PI) / 180,
    e = ex * Math.cos(a) + ey * Math.sin(a);
  return { ex: e * Math.cos(a), ey: e * Math.sin(a), bx: -e * Math.sin(a), by: e * Math.cos(a) };
}
/** Fraction of the intensity that a polariser at th lets through (Malus' law when the wave is linear). */
export function passed({ ax, ay, delta }, th) {
  const a = (th * Math.PI) / 180,
    I = ax * ax + ay * ay;
  if (!I) return 0;
  return ((ax * Math.cos(a)) ** 2 + (ay * Math.sin(a)) ** 2 + 2 * ax * ay * Math.cos(a) * Math.sin(a) * Math.cos((delta * Math.PI) / 180)) / I;
}
/** The ellipse drawn by the tip of E: half axes a ≥ b, angle of the long one in degrees, and the name of the polarisation. */
export function ellipse({ ax, ay, delta }) {
  const d = (delta * Math.PI) / 180,
    s0 = ax * ax + ay * ay,
    s1 = ax * ax - ay * ay,
    s2 = 2 * ax * ay * Math.cos(d),
    s3 = 2 * ax * ay * Math.sin(d),
    l = Math.hypot(s1, s2);
  const a = Math.sqrt(Math.max(0, (s0 + l) / 2)),
    b = Math.sqrt(Math.max(0, (s0 - l) / 2)),
    angle = l > 1e-9 ? ((Math.atan2(s2, s1) / 2) * 180) / Math.PI : 0;
  const kind = s0 < 1e-9 ? "none" : b < 0.03 * a ? "linear" : b > 0.97 * a ? "circular" : "elliptic";
  return { a, b, angle, kind, turn: Math.sign(Math.abs(s3) < 1e-9 ? 0 : s3) };
}

/** Orthographic projection with the camera turned by yaw around the vertical axis (y) and by pitch: [right, up, towards us]. */
export function project([x, y, z], yaw, pitch) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    a = x * cy - z * sy,
    b = x * sy + z * cy,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  return [a, y * cp - b * sp, y * sp + b * cp];
}

/** Through two polarisers in turn, at th and th2: the second meets a wave already along the first (Malus' law again). */
export function polarise2(w, p, th, th2) {
  const e = polarise(w, p, th),
    a = (th2 * Math.PI) / 180,
    k = e.ex * Math.cos(a) + e.ey * Math.sin(a);
  return { ex: k * Math.cos(a), ey: k * Math.sin(a), bx: -k * Math.sin(a), by: k * Math.cos(a) };
}
export const passed2 = (w, th, th2) => passed(w, th) * Math.cos(((th2 - th) * Math.PI) / 180) ** 2;
