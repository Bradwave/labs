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
    this.cap = 4096;
    this.mask = this.cap - 1;
    this.head = 0;
    this.len = 0;
    this.t = new Float64Array(this.cap);
    this.x = new Float64Array(this.cap);
    this.y = new Float64Array(this.cap);
    this.bx = new Float64Array(this.cap);
    this.by = new Float64Array(this.cap);
    this.ax = new Float64Array(this.cap);
    this.ay = new Float64Array(this.cap);
    this.ang = new Float64Array(this.cap * this.n);
    this.ca = new Float64Array(this.cap * this.n);
    this.sa = new Float64Array(this.cap * this.n);
    this._extPast = null;
    this._extLen = -1;
  }
  _grow(minCap = this.cap * 2) {
    let newCap = this.cap;
    while (newCap < minCap) newCap *= 2;
    const n = this.n,
      nt = new Float64Array(newCap),
      nx = new Float64Array(newCap),
      ny = new Float64Array(newCap),
      nbx = new Float64Array(newCap),
      nby = new Float64Array(newCap),
      nax = new Float64Array(newCap),
      nay = new Float64Array(newCap),
      nang = new Float64Array(newCap * n),
      nca = new Float64Array(newCap * n),
      nsa = new Float64Array(newCap * n);
    const { head, mask, len } = this;
    for (let k = 0; k < len; k++) {
      const s = (head + k) & mask;
      nt[k] = this.t[s];
      nx[k] = this.x[s];
      ny[k] = this.y[s];
      nbx[k] = this.bx[s];
      nby[k] = this.by[s];
      nax[k] = this.ax[s];
      nay[k] = this.ay[s];
      if (n) {
        const sb = s * n,
          db = k * n;
        for (let i = 0; i < n; i++) {
          nang[db + i] = this.ang[sb + i];
          nca[db + i] = this.ca[sb + i];
          nsa[db + i] = this.sa[sb + i];
        }
      }
    }
    this.cap = newCap;
    this.mask = newCap - 1;
    this.head = 0;
    this.t = nt;
    this.x = nx;
    this.y = ny;
    this.bx = nbx;
    this.by = nby;
    this.ax = nax;
    this.ay = nay;
    this.ang = nang;
    this.ca = nca;
    this.sa = nsa;
  }
  _syncExt() {
    const ext = this._extPast;
    if (!ext || ext.length === this._extLen) return;
    const len = ext.length,
      n = this.n;
    if (len > this.cap) this._grow(len);
    this.head = 0;
    this.len = len;
    for (let k = 0; k < len; k++) {
      const p = ext[k];
      this.t[k] = p.t;
      this.x[k] = p.x;
      this.y[k] = p.y;
      this.bx[k] = p.bx;
      this.by[k] = p.by;
      this.ax[k] = p.ax;
      this.ay[k] = p.ay;
      if (n && p.n) {
        const base = k * n;
        for (let i = 0; i < n; i++) {
          const a = p.n[i];
          this.ang[base + i] = a;
          this.ca[base + i] = Math.cos(a);
          this.sa[base + i] = Math.sin(a);
        }
      }
    }
    this._extLen = len;
  }
  get past() {
    if (this._extPast) return this._extPast;
    const out = new Array(this.len),
      { head, mask, n } = this;
    for (let k = 0; k < this.len; k++) {
      const idx = (head + k) & mask;
      out[k] = {
        t: this.t[idx],
        x: this.x[idx],
        y: this.y[idx],
        bx: this.bx[idx],
        by: this.by[idx],
        ax: this.ax[idx],
        ay: this.ay[idx],
        n: this.ang.slice(idx * n, (idx + 1) * n),
      };
    }
    return out;
  }
  set past(arr) {
    this._extPast = arr;
    this._extLen = -1;
  }
  start(x, y, t = 0) {
    this._extPast = null;
    this._extLen = -1;
    this.head = 0;
    this.len = 2;
    this.t[0] = t - this.span - 1;
    this.t[1] = t;
    this.x[0] = this.x[1] = x;
    this.y[0] = this.y[1] = y;
    this.bx[0] = this.bx[1] = 0;
    this.by[0] = this.by[1] = 0;
    this.ax[0] = this.ax[1] = 0;
    this.ay[0] = this.ay[1] = 0;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a);
      this.ang[i] = this.ang[n + i] = a;
      this.ca[i] = this.ca[n + i] = c;
      this.sa[i] = this.sa[n + i] = s;
    }
  }
  get now() {
    if (this._extPast) this._syncExt();
    const idx = (this.head + this.len - 1) & this.mask;
    return { t: this.t[idx], x: this.x[idx], y: this.y[idx], bx: this.bx[idx], by: this.by[idx], ax: this.ax[idx], ay: this.ay[idx] };
  }
  // to (x, y) at time t; faster than 0.97 c is not allowed
  push(t, x, y) {
    if (this._extPast) {
      this._syncExt();
      this._extPast = null;
      this._extLen = -1;
    }
    let prev = (this.head + this.len - 1) & this.mask;
    const pt = this.t[prev],
      dt = t - pt;
    if (dt <= 0) return;
    const px = this.x[prev],
      py = this.y[prev],
      pbx = this.bx[prev],
      pby = this.by[prev];
    let bx = (x - px) / dt,
      by = (y - py) / dt;
    const v2 = bx * bx + by * by;
    if (v2 > 0.9409) {
      const s = 0.97 / Math.sqrt(v2);
      bx *= s;
      by *= s;
      x = px + bx * dt;
      y = py + by * dt;
    }
    const ax = (bx - pbx) / dt,
      ay = (by - pby) / dt;
    if (this.len === this.cap) {
      this._grow();
      prev = (this.head + this.len - 1) & this.mask;
    }
    const next = (this.head + this.len) & this.mask;
    this.len++;
    this.t[next] = t;
    this.x[next] = x;
    this.y[next] = y;
    this.bx[next] = bx;
    this.by[next] = by;
    this.ax[next] = ax;
    this.ay[next] = ay;
    const n = this.n;
    if (n) {
      const g20 = 1 / (1 - pbx * pbx - pby * pby),
        mbx = (pbx + bx) * 0.5,
        mby = (pby + by) * 0.5,
        g2m = 1 / (1 - mbx * mbx - mby * mby),
        hdt = dt * 0.5,
        prevBase = prev * n,
        nextBase = next * n,
        { ang, ca, sa } = this;
      for (let i = 0; i < n; i++) {
        // in the plane the direction only turns: angular speed = n × dn/dτ, in two half steps
        // dn/dτ = −γ² [(n − β)(n·β′) − β′ (n·(n − β))], projected on (−s, c)
        const a0 = ang[prevBase + i],
          c0 = ca[prevBase + i],
          s0 = sa[prevBase + i],
          nb0 = c0 * ax + s0 * ay,
          k0 = 1 - c0 * pbx - s0 * pby,
          r1 = -g20 * ((s0 * pbx - c0 * pby) * nb0 - (-s0 * ax + c0 * ay) * k0),
          a1 = a0 + r1 * hdt,
          c1 = Math.cos(a1),
          s1 = Math.sin(a1),
          nb1 = c1 * ax + s1 * ay,
          k1 = 1 - c1 * mbx - s1 * mby,
          r2 = -g2m * ((s1 * mbx - c1 * mby) * nb1 - (-s1 * ax + c1 * ay) * k1),
          a2 = a0 + r2 * dt;
        ang[nextBase + i] = a2;
        ca[nextBase + i] = Math.cos(a2);
        sa[nextBase + i] = Math.sin(a2);
      }
    }
    const cutoff = t - this.span,
      mask = this.mask;
    while (this.len > 2 && this.t[(this.head + 1) & mask] < cutoff) {
      this.head = (this.head + 1) & mask;
      this.len--;
    }
  }
  line(i, every = 1) {
    if (this._extPast) this._syncExt();
    const { head, mask, len, n, t: ts, x: xs, y: ys, ca, sa } = this,
      tNow = ts[(head + len - 1) & mask],
      out = [];
    for (let k = len - 1; k >= 0; k -= k > every || k === 0 ? every : k) {
      const idx = (head + k) & mask,
        r = tNow - ts[idx],
        off = idx * n + i;
      out.push([xs[idx] + r * ca[off], ys[idx] + r * sa[off]]);
      if (k === 0) break;
    }
    return out;
  }
  retardedIndex(x, y) {
    const { head, mask, len, t: ts, x: xs, y: ys } = this,
      tNow = ts[(head + len - 1) & mask],
      dx0 = x - xs[head],
      dy0 = y - ys[head],
      dt0 = tNow - ts[head];
    if (dt0 <= 0 || dx0 * dx0 + dy0 * dy0 >= dt0 * dt0) return head;
    let lo = 0,
      hi = len - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1,
        idx = (head + m) & mask,
        dx = x - xs[idx],
        dy = y - ys[idx],
        dt = tNow - ts[idx];
      if (dt > 0 && dx * dx + dy * dy < dt * dt) lo = m;
      else hi = m;
    }
    return (head + lo) & mask;
  }
  /** The moment in the past whose light is reaching (x, y) now: |x − r(τ)| = t − τ. */
  retarded(x, y) {
    if (this._extPast) this._syncExt();
    const idx = this.retardedIndex(x, y);
    return { t: this.t[idx], x: this.x[idx], y: this.y[idx], bx: this.bx[idx], by: this.by[idx], ax: this.ax[idx], ay: this.ay[idx] };
  }
  /** The two parts of the field at (x, y), in units of q/(4πε₀): attached to the charge (1/r²) and radiated (1/r). */
  field(x, y) {
    if (this._extPast) this._syncExt();
    const idx = this.retardedIndex(x, y),
      dx = x - this.x[idx],
      dy = y - this.y[idx],
      dist = Math.sqrt(dx * dx + dy * dy),
      R = dist > 0.05 ? dist : 0.05,
      invR = 1 / R,
      nx = dx * invR,
      ny = dy * invR,
      bx = this.bx[idx],
      by = this.by[idx],
      ax = this.ax[idx],
      ay = this.ay[idx],
      om = 1 - nx * bx - ny * by,
      k = om * om * om,
      ux = nx - bx,
      uy = ny - by,
      g2 = 1 / (1 - bx * bx - by * by),
      na = nx * ax + ny * ay,
      nu = nx * ux + ny * uy,
      nearDen = g2 * k * R * R,
      farDen = k * R;
    return {
      near: [ux / nearDen, uy / nearDen],
      far: [(ux * na - ax * nu) / farDen, (uy * na - ay * nu) / farDen],
    };
  }
  /** Sideways component of the radiated field at (x, y), zero-allocation helper for the field map. */
  farAcross(x, y) {
    if (this._extPast) this._syncExt();
    const idx = this.retardedIndex(x, y),
      dx = x - this.x[idx],
      dy = y - this.y[idx],
      dist = Math.sqrt(dx * dx + dy * dy),
      R = dist > 0.05 ? dist : 0.05,
      invR = 1 / R,
      nx = dx * invR,
      ny = dy * invR,
      bx = this.bx[idx],
      by = this.by[idx],
      ax = this.ax[idx],
      ay = this.ay[idx],
      om = 1 - nx * bx - ny * by,
      farDen = om * om * om * R,
      ux = nx - bx,
      uy = ny - by,
      na = nx * ax + ny * ay,
      nu = nx * ux + ny * uy,
      ex = (ux * na - ax * nu) / farDen,
      ey = (uy * na - ay * nu) / farDen,
      d0 = Math.sqrt(x * x + y * y) || 1;
    return (ey * x - ex * y) / d0;
  }
  /** Total field (near + far) written into a 2-element typed array, zero allocations. */
  totalField(x, y, out) {
    if (this._extPast) this._syncExt();
    const idx = this.retardedIndex(x, y),
      dx = x - this.x[idx],
      dy = y - this.y[idx],
      dist = Math.sqrt(dx * dx + dy * dy),
      R = dist > 0.05 ? dist : 0.05,
      invR = 1 / R,
      nx = dx * invR,
      ny = dy * invR,
      bx = this.bx[idx],
      by = this.by[idx],
      ax = this.ax[idx],
      ay = this.ay[idx],
      om = 1 - nx * bx - ny * by,
      k = om * om * om,
      ux = nx - bx,
      uy = ny - by,
      invNear = (1 - bx * bx - by * by) / (k * R * R),
      invFar = 1 / (k * R),
      na = nx * ax + ny * ay,
      nu = nx * ux + ny * uy;
    out[0] = ux * invNear + (ux * na - ax * nu) * invFar;
    out[1] = uy * invNear + (uy * na - ay * nu) * invFar;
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
        R = Math.sqrt(dx * dx + dy * dy),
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
