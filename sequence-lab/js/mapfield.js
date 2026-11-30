// Sequence Lab · mapfield.js
// Iterates a fine 2D grid of c or z0 points for the colour map, advancing in time-budgeted slices (pure module, no DOM).

export class MapField {
  constructor() {
    this.sig = "";
    this.cols = this.rows = 0;
    this.cx = this.cy = 0;
    this.dx = 1;
    this.kDone = -1;
    this.fromReset = true;
    this.mode = "recurrence";
    this.sweep = "c";
    this.n0 = 0;
    this.escapeR = 2;
    this.z0 = [0, 0];
    this.c = [0, 0];
    this.a = [1, 0];
    this.fn = null;
    this.pRe = this.pIm = null; // grid coordinates (the swept variable)
    this.zRe = this.zIm = null; // current state z_k
    this.prevRe = this.prevIm = null; // previous state z_{k-1}
    this.esc = null; // -1 if bounded, else smooth escape iteration count
    this.bad = null; // 1 if non-finite or overflowed
    this._step = 0;
    this._cell = 0;
  }

  configure(fn, opts, geo, sig) {
    if (sig === this.sig) return;
    this.sig = sig;
    this.fn = fn;
    this.mode = opts.mode;
    this.sweep = opts.sweep;
    this.n0 = opts.n0;
    this.escapeR = opts.escapeR;
    this.z0 = opts.z0;
    this.c = opts.c;
    this.a = opts.a;
    this.cols = geo.cols;
    this.rows = geo.rows;
    this.cx = geo.cx;
    this.cy = geo.cy;
    this.dx = geo.dx;
    const N = this.cols * this.rows;
    this.pRe = new Float64Array(N);
    this.pIm = new Float64Array(N);
    this.zRe = new Float64Array(N);
    this.zIm = new Float64Array(N);
    this.prevRe = new Float64Array(N);
    this.prevIm = new Float64Array(N);
    this.esc = new Float32Array(N);
    this.esc.fill(-1);
    this.bad = new Uint8Array(N);
    const x0 = this.cx - ((this.cols - 1) / 2) * this.dx,
      y0 = this.cy + ((this.rows - 1) / 2) * this.dx;
    for (let j = 0, idx = 0; j < this.rows; j++) {
      const im = y0 - j * this.dx;
      for (let i = 0; i < this.cols; i++, idx++) {
        const re = x0 + i * this.dx;
        this.pRe[idx] = re;
        this.pIm[idx] = im;
        if (this.mode === "recurrence") {
          const zr = this.sweep === "z0" ? re : this.z0[0];
          const zi = this.sweep === "z0" ? im : this.z0[1];
          this.zRe[idx] = this.prevRe[idx] = zr;
          this.zIm[idx] = this.prevIm[idx] = zi;
        }
      }
    }
    this.kDone = -1;
    this.fromReset = true;
    this._step = 0;
    this._cell = 0;
  }

  // Advances toward step kTarget within budgetMs; returns true once kDone === kTarget.
  advance(kTarget, budgetMs = 10) {
    if (!this.fn || !this.cols || !this.rows) return true;
    const N = this.cols * this.rows;
    if (kTarget < this.kDone) {
      // rewind
      this.esc.fill(-1);
      this.bad.fill(0);
      if (this.mode === "recurrence") {
        for (let i = 0; i < N; i++) {
          const zr = this.sweep === "z0" ? this.pRe[i] : this.z0[0];
          const zi = this.sweep === "z0" ? this.pIm[i] : this.z0[1];
          this.zRe[i] = this.prevRe[i] = zr;
          this.zIm[i] = this.prevIm[i] = zi;
        }
      }
      this.kDone = -1;
      this.fromReset = true;
      this._step = 0;
      this._cell = 0;
    }
    if (this.kDone === kTarget) return true;

    const r2 = this.escapeR > 0 ? this.escapeR * this.escapeR : Infinity;
    const logR = this.escapeR > 1 ? Math.log(this.escapeR) : 1;
    const t0 = performance.now();
    const ctx = { n: 0, z: [0, 0], p: [0, 0], c: [this.c[0], this.c[1]], a: [this.a[0], this.a[1]] };

    while (this._step <= kTarget) {
      const k = this._step;
      ctx.n = this.mode === "explicit" ? this.n0 + k : k - 1;
      for (; this._cell < N; this._cell++) {
        const i = this._cell;
        if (this.mode === "explicit") {
          // For explicit mode, only need to evaluate at kTarget directly!
          if (k < kTarget) {
            this._step = kTarget;
            this._cell = 0;
            break;
          }
          ctx.c[0] = this.pRe[i];
          ctx.c[1] = this.pIm[i];
          const v = this.fn(ctx);
          if (!Number.isFinite(v[0]) || !Number.isFinite(v[1])) {
            this.bad[i] = 1;
          } else {
            this.zRe[i] = v[0];
            this.zIm[i] = v[1];
            const m2 = v[0] * v[0] + v[1] * v[1];
            if (m2 > r2) this.esc[i] = k;
          }
        } else {
          // Recurrence mode
          if (k === 0) {
            const m2 = this.zRe[i] * this.zRe[i] + this.zIm[i] * this.zIm[i];
            if (m2 > r2) this.esc[i] = 0;
          } else if (!this.bad[i] && this.esc[i] < 0) {
            ctx.z[0] = this.zRe[i];
            ctx.z[1] = this.zIm[i];
            ctx.p[0] = this.prevRe[i];
            ctx.p[1] = this.prevIm[i];
            if (this.sweep === "c") {
              ctx.c[0] = this.pRe[i];
              ctx.c[1] = this.pIm[i];
            } else {
              ctx.c[0] = this.c[0];
              ctx.c[1] = this.c[1];
            }
            const next = this.fn(ctx);
            const nr = next[0],
              ni = next[1];
            if (!Number.isFinite(nr) || !Number.isFinite(ni) || Math.abs(nr) > 1e100 || Math.abs(ni) > 1e100) {
              this.bad[i] = 1;
              if (this.escapeR > 0) this.esc[i] = k;
            } else {
              this.prevRe[i] = this.zRe[i];
              this.prevIm[i] = this.zIm[i];
              this.zRe[i] = nr;
              this.zIm[i] = ni;
              const m2 = nr * nr + ni * ni;
              if (m2 > r2) {
                // Smooth escape count for banding-free Mandelbrot/Julia coloring
                const logZ = 0.5 * Math.log(m2);
                const nu = logZ > 0 ? Math.log(logZ / logR) / Math.LN2 : 0;
                this.esc[i] = Math.max(0, k + 1 - (Number.isFinite(nu) ? nu : 0));
              }
            }
          }
        }
        if ((i & 255) === 255 && performance.now() - t0 >= budgetMs) {
          this._cell = i + 1;
          return false;
        }
      }
      if (this._cell >= N) {
        this.kDone = this._step;
        this.fromReset = false;
        this._step++;
        this._cell = 0;
      }
      if (performance.now() - t0 >= budgetMs) break;
    }
    return this.kDone === kTarget;
  }
}
