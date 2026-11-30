// Sequence Lab · sequence.js
// Complex sequences (recurrent and explicit), cycle/limit detection, presets, URL-hash state and CSV export (pure module, no DOM).
import { compile } from "./expr.js";

export const LIMITS = { nMax: 5000, nMaxDefault: 80, escapeDefault: 2 };

// Computes z_n for n = n0 … nMax (explicit) or k = 0 … nMax (recurrence, starting from z0).
// Stops at the first non-finite or overflowing (> 1e100) term.
export function computeSequence(fn, { mode = "recurrence", n0 = 0, nMax = 80, z0 = [0, 0], z1 = null, c = [0, 0], a = [1, 0], escapeR = 2, hasP = false } = {}) {
  const start = mode === "explicit" ? n0 : 0;
  const len = Math.max(1, nMax - start + 1);
  const zRe = new Float64Array(len),
    zIm = new Float64Array(len),
    dRe = new Float64Array(len),
    dIm = new Float64Array(len);
  let count = 0,
    stoppedAt = null,
    escapedAt = null;
  const r2 = escapeR > 0 ? escapeR * escapeR : Infinity;
  const ctx = { n: start, z: [0, 0], p: [0, 0], c, a };

  if (mode === "explicit") {
    for (let k = 0; k < len; k++) {
      ctx.n = start + k;
      const v = fn(ctx);
      if (!Number.isFinite(v[0]) || !Number.isFinite(v[1]) || Math.abs(v[0]) > 1e100 || Math.abs(v[1]) > 1e100) {
        stoppedAt = start + k;
        break;
      }
      zRe[k] = v[0];
      zIm[k] = v[1];
      if (k > 0) {
        dRe[k] = v[0] - zRe[k - 1];
        dIm[k] = v[1] - zIm[k - 1];
      }
      if (escapedAt === null && v[0] * v[0] + v[1] * v[1] > r2) escapedAt = start + k;
      count++;
    }
  } else {
    // recurrence: z_0 = z0; if hasP and z1 provided, z_1 = z1, else z_{k+1} = fn(n=k, z=z_k, p=z_{k-1})
    let cur = [z0[0], z0[1]];
    let prev = [z0[0], z0[1]];
    if (Number.isFinite(cur[0]) && Number.isFinite(cur[1])) {
      zRe[0] = cur[0];
      zIm[0] = cur[1];
      if (cur[0] * cur[0] + cur[1] * cur[1] > r2) escapedAt = 0;
      count = 1;
    } else {
      stoppedAt = 0;
      return { mode, n0: start, count, zRe, zIm, dRe, dIm, stoppedAt, escapedAt };
    }
    for (let k = 1; k < len; k++) {
      let next;
      if (k === 1 && hasP && z1) {
        next = [z1[0], z1[1]];
      } else {
        ctx.n = k - 1;
        ctx.z = cur;
        ctx.p = prev;
        next = fn(ctx);
      }
      if (!Number.isFinite(next[0]) || !Number.isFinite(next[1]) || Math.abs(next[0]) > 1e100 || Math.abs(next[1]) > 1e100) {
        stoppedAt = k;
        break;
      }
      zRe[k] = next[0];
      zIm[k] = next[1];
      dRe[k] = next[0] - cur[0];
      dIm[k] = next[1] - cur[1];
      if (escapedAt === null && next[0] * next[0] + next[1] * next[1] > r2) escapedAt = k;
      prev = cur;
      cur = next;
      count++;
    }
  }
  return { mode, n0: start, count, zRe, zIm, dRe, dIm, stoppedAt, escapedAt };
}

// Aitken Δ² estimate of the limit from z_{k-2}, z_{k-1}, z_k.
export function aitken(s, k) {
  if (k < 2 || k >= s.count) return null;
  const d1 = [s.zRe[k] - s.zRe[k - 1], s.zIm[k] - s.zIm[k - 1]],
    d0 = [s.zRe[k - 1] - s.zRe[k - 2], s.zIm[k - 1] - s.zIm[k - 2]];
  const den = [d1[0] - d0[0], d1[1] - d0[1]];
  const dd = den[0] * den[0] + den[1] * den[1];
  if (dd < 1e-300) return [s.zRe[k], s.zIm[k]];
  const sq = [d1[0] * d1[0] - d1[1] * d1[1], 2 * d1[0] * d1[1]];
  const q = [(sq[0] * den[0] + sq[1] * den[1]) / dd, (sq[1] * den[0] - sq[0] * den[1]) / dd];
  const r = [s.zRe[k] - q[0], s.zIm[k] - q[1]];
  return Number.isFinite(r[0]) && Number.isFinite(r[1]) ? r : null;
}

// Detects convergence to a limit, periodic cycle (period 2..32), or escape.
export function detectBehavior(s, k, escapeR = 2) {
  if (!s || k < 0 || k >= s.count) return null;
  const n = s.n0 + k;
  if (s.mode === "recurrence" && escapeR > 0 && s.escapedAt !== null && s.escapedAt <= n) {
    return { kind: "escaped", at: s.escapedAt };
  }
  if (k < 3) return null;
  const curMag = Math.hypot(s.zRe[k], s.zIm[k]);
  const tol = 1e-5 * (1 + curMag);
  const stepCur = Math.hypot(s.dRe[k], s.dIm[k]);
  const stepPrev = Math.hypot(s.dRe[k - 1], s.dIm[k - 1]);
  if (stepCur <= tol && stepPrev <= tol * 10) {
    return { kind: "limit", value: [s.zRe[k], s.zIm[k]] };
  }
  // Check periodic cycles of period p = 2..32 (recurrence mode or general periodic sequence)
  const maxP = Math.min(32, Math.floor((k - 1) / 2));
  for (let p = 2; p <= maxP; p++) {
    const tolP = 1e-3 * (1 + curMag);
    const dA = Math.hypot(s.zRe[k] - s.zRe[k - p], s.zIm[k] - s.zIm[k - p]);
    const dB = Math.hypot(s.zRe[k - 1] - s.zRe[k - 1 - p], s.zIm[k - 1] - s.zIm[k - 1 - p]);
    if (dA <= tolP && dB <= tolP) {
      // Ensure it is not a smaller period (e.g. fixed point already handled, or sub-period)
      const pts = [];
      let distinct = true;
      for (let j = 0; j < p; j++) pts.push([s.zRe[k - p + 1 + j], s.zIm[k - p + 1 + j]]);
      if (Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) <= tolP * 2) distinct = false;
      if (distinct) return { kind: "cycle", period: p, points: pts };
    }
  }
  // Aitken estimate for slower convergence
  if (k >= 5) {
    const A = aitken(s, k),
      B = aitken(s, k - 1);
    if (A && B) {
      const k0 = k >> 1;
      const d0 = Math.hypot(s.dRe[k0], s.dIm[k0]);
      const dAB = Math.hypot(A[0] - B[0], A[1] - B[1]);
      const scale = Math.hypot(A[0], A[1]) * 1e-12;
      if (dAB <= 0.4 * stepCur + scale && stepCur <= d0) return { kind: "estimate", value: A };
    }
  }
  return null;
}

export const PRESETS = [
  { id: "mandelbrot", mode: "recurrence", expr: "z^2 + c", n0: 0, nMax: 80, z0: [0, 0], c: [-0.5, 0.5], a: [1, 0], escapeR: 2, sweep: "c", mmode: "escape", fc: [-0.5, 0], fr: 1.5 },
  { id: "julia", mode: "recurrence", expr: "z^2 + c", n0: 0, nMax: 80, z0: [0.2, 0.3], c: [-0.123, 0.745], a: [1, 0], escapeR: 2, sweep: "z0", mmode: "escape", fc: [0, 0], fr: 1.6 },
  { id: "multibrot", mode: "recurrence", expr: "z^3 + c", n0: 0, nMax: 60, z0: [0, 0], c: [0.3, 0.4], a: [1, 0], escapeR: 2, sweep: "c", mmode: "escape", fc: [0, 0], fr: 1.6 },
  { id: "newton", mode: "recurrence", expr: "z - (z^3 - 1)/(3*z^2)", n0: 0, nMax: 35, z0: [-0.2, 0.9], c: [0, 0], a: [1, 0], escapeR: 0, sweep: "z0", mmode: "value", fc: [0, 0], fr: 1.8 },
  { id: "logistic", mode: "recurrence", expr: "c*z*(1 - z)", n0: 0, nMax: 80, z0: [0.3, 0], c: [3.5, 0], a: [1, 0], escapeR: 4, sweep: "c", mmode: "escape", fc: [2, 0], fr: 2.4 },
  { id: "spiral", mode: "recurrence", expr: "a*z + c", n0: 0, nMax: 60, z0: [1, 0], c: [0.2, -0.1], a: [0.85, 0.35], escapeR: 20, sweep: "z0", mmode: "value", fc: [0, 0], fr: 2 },
  { id: "heron", mode: "recurrence", expr: "(z + c/z)/2", n0: 0, nMax: 25, z0: [1, 0.5], c: [-1, 2], a: [1, 0], escapeR: 0, sweep: "z0", mmode: "value", fc: [0, 0], fr: 2 },
  { id: "explim", mode: "explicit", expr: "(1 + c/n)^n", n0: 1, nMax: 120, z0: [0, 0], c: [1, 2], a: [1, 0], escapeR: 0, sweep: "c", mmode: "value", fc: [0, 0], fr: 2.5 },
];

// ---------- URL hash ----------
export function encodeState(s) {
  const q = new URLSearchParams();
  if (s.mode && s.mode !== "recurrence") q.set("m", s.mode);
  q.set("e", s.expr);
  if (s.mode === "explicit") q.set("n0", String(s.n0));
  q.set("z0", `${s.z0[0]},${s.z0[1]}`);
  q.set("c", `${s.c[0]},${s.c[1]}`);
  if (s.a && (s.a[0] !== 1 || s.a[1] !== 0)) q.set("a", `${s.a[0]},${s.a[1]}`);
  q.set("M", String(s.nMax));
  q.set("N", String(s.N));
  if (s.escapeR !== 2) q.set("R", String(s.escapeR));
  if (s.sweep && s.sweep !== "c") q.set("sw", s.sweep);
  if (s.fc && s.fr) q.set("F", `${s.fc[0]},${s.fc[1]},${s.fr}`);
  return q.toString();
}

export function decodeState(hash) {
  const q = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const out = {};
  const m = q.get("m");
  if (m === "recurrence" || m === "explicit") out.mode = m;
  const e = q.get("e");
  if (e && e.length <= 200) {
    try {
      compile(e);
      out.expr = e;
    } catch (_) {
      /* ignore */
    }
  }
  const int = (k, lo, hi) => {
    const v = q.get(k);
    if (v == null || !/^-?\d+$/.test(v)) return undefined;
    const x = Number(v);
    return x >= lo && x <= hi ? x : undefined;
  };
  const n0 = int("n0", -1000, 1000),
    nMax = int("M", 1, LIMITS.nMax),
    N = int("N", -1000, 1e6);
  if (n0 !== undefined) out.n0 = n0;
  if (nMax !== undefined) out.nMax = nMax;
  if (N !== undefined) out.N = N;
  const pair = (k) => {
    const raw = q.get(k);
    if (!raw) return undefined;
    const arr = raw.split(",").map(Number);
    return arr.length === 2 && arr.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e6) ? arr : undefined;
  };
  const z0 = pair("z0"),
    c = pair("c"),
    a = pair("a");
  if (z0) out.z0 = z0;
  if (c) out.c = c;
  if (a) out.a = a;
  const R = Number(q.get("R"));
  if (q.has("R") && Number.isFinite(R) && R >= 0 && R <= 1e6) out.escapeR = R;
  const sw = q.get("sw");
  if (sw === "c" || sw === "z0") out.sweep = sw;
  const F = (q.get("F") || "").split(",").map(Number);
  if (F.length === 3 && F.every(Number.isFinite) && F[2] > 0 && F.every((v) => Math.abs(v) <= 1e6)) {
    out.fc = [F[0], F[1]];
    out.fr = F[2];
  }
  return out;
}

// ---------- CSV (DESIGN.md §10: Italian uses ";" and a decimal comma) ----------
export function toCSV(s, lang, upTo) {
  const it = lang === "it",
    sep = it ? ";" : ",";
  const f = (x) => (it ? String(x).replace(".", ",") : String(x));
  const rows = [["n", "Re(z_n)", "Im(z_n)", "|z_n|", "|z_n - z_{n-1}|"].join(sep)];
  const last = Math.min(s.count - 1, upTo - s.n0);
  for (let k = 0; k <= last; k++) {
    const mod = Math.hypot(s.zRe[k], s.zIm[k]);
    const step = k > 0 ? Math.hypot(s.dRe[k], s.dIm[k]) : 0;
    rows.push([s.n0 + k, f(s.zRe[k]), f(s.zIm[k]), f(mod), f(step)].join(sep));
  }
  return rows.join("\n") + "\n";
}
