// Sequence Lab · field.js
// Orbits of a 2D grid of c or z0 points, stored with full history so scrubbing the cursor is instant (pure module, no DOM).

const MAX_CELLS = 1e6;
export const maxSide = (len) => Math.max(2, Math.min(21, Math.floor(Math.sqrt(MAX_CELLS / Math.max(1, len)))));

export class Field {
  constructor() {
    this.sig = "";
    this.side = 0;
    this.len = 0;
    this.cx = this.cy = 0;
    this.r = 1.5;
    this.kDone = -1;
    this.mode = "recurrence";
    this.sweep = "c";
    this.n0 = 0;
    this.escapeR = 2;
    this.z0 = [0, 0];
    this.c = [0, 0];
    this.a = [1, 0];
    this.fn = null;
    this.pRe = this.pIm = null; // grid point coordinates
    this.zRe = this.zIm = null; // [cell * len + k]
    this.count = null; // valid steps per cell
    this.escAt = null; // -1 if bounded, else first k where |z_k| > escapeR
    this._step = 0;
    this._cell = 0;
  }

  configure(fn, opts, grid, sig) {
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
    this.side = grid.side;
    this.len = grid.len;
    this.cx = grid.cx;
    this.cy = grid.cy;
    this.r = grid.r;
    const M = this.side * this.side;
    this.pRe = new Float64Array(M);
    this.pIm = new Float64Array(M);
    this.zRe = new Float64Array(M * this.len);
    this.zIm = new Float64Array(M * this.len);
    this.count = new Int32Array(M);
    this.escAt = new Int32Array(M);
    this.escAt.fill(-1);
    const step = this.side > 1 ? (2 * this.r) / (this.side - 1) : 0;
    for (let j = 0, idx = 0; j < this.side; j++) {
      const im = this.cy + this.r - j * step;
      for (let i = 0; i < this.side; i++, idx++) {
        this.pRe[idx] = this.cx - this.r + i * step;
        this.pIm[idx] = im;
      }
    }
    this.kDone = -1;
    this._step = 0;
    this._cell = 0;
  }

  advance(kTarget, budgetMs = 8) {
    if (!this.fn || !this.side) return true;
    const target = Math.min(kTarget, this.len - 1);
    if (this.kDone >= target) return true;
    const M = this.side * this.side;
    const r2 = this.escapeR > 0 ? this.escapeR * this.escapeR : Infinity;
    const t0 = performance.now();
    const ctx = { n: 0, z: [0, 0], p: [0, 0], c: [this.c[0], this.c[1]], a: [this.a[0], this.a[1]] };

    while (this._step <= target) {
      const k = this._step;
      ctx.n = this.mode === "explicit" ? this.n0 + k : k - 1;
      for (; this._cell < M; this._cell++) {
        const c = this._cell;
        const base = c * this.len;
        if (k > 0 && this.count[c] < k) continue; // already stopped
        let nr, ni;
        if (this.mode === "explicit") {
          ctx.c[0] = this.pRe[c];
          ctx.c[1] = this.pIm[c];
          const v = this.fn(ctx);
          nr = v[0];
          ni = v[1];
        } else if (k === 0) {
          nr = this.sweep === "z0" ? this.pRe[c] : this.z0[0];
          ni = this.sweep === "z0" ? this.pIm[c] : this.z0[1];
        } else {
          ctx.z[0] = this.zRe[base + k - 1];
          ctx.z[1] = this.zIm[base + k - 1];
          const pk = Math.max(0, k - 2);
          ctx.p[0] = this.zRe[base + pk];
          ctx.p[1] = this.zIm[base + pk];
          if (this.sweep === "c") {
            ctx.c[0] = this.pRe[c];
            ctx.c[1] = this.pIm[c];
          } else {
            ctx.c[0] = this.c[0];
            ctx.c[1] = this.c[1];
          }
          const v = this.fn(ctx);
          nr = v[0];
          ni = v[1];
        }
        if (!Number.isFinite(nr) || !Number.isFinite(ni) || Math.abs(nr) > 1e100 || Math.abs(ni) > 1e100) {
          if (this.escAt[c] < 0 && this.escapeR > 0) this.escAt[c] = k;
        } else {
          this.zRe[base + k] = nr;
          this.zIm[base + k] = ni;
          this.count[c] = k + 1;
          if (this.escAt[c] < 0 && nr * nr + ni * ni > r2) this.escAt[c] = k;
        }
        if ((c & 63) === 63 && performance.now() - t0 >= budgetMs) {
          this._cell = c + 1;
          return false;
        }
      }
      this.kDone = k;
      this._step++;
      this._cell = 0;
      if (performance.now() - t0 >= budgetMs) break;
    }
    return this.kDone >= target;
  }

  isBounded(c, k) {
    return this.count[c] > k && (this.escAt[c] < 0 || this.escAt[c] > k);
  }
}
