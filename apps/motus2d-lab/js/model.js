// Motus 2D Lab · model.js
// Motions in the plane: from equations (Cartesian or polar) or from a recording, and everything that comes out of them:
// velocity, acceleration, its tangential and normal parts, curvature. No page here: tested by tests/model.test.mjs.

// p: parameter → [value, min, max, step]
export const PRESETS = {
  lissajous: { k: "cart", a: "A sin(a t + δ)", b: "B sin(b t)", T: "2π", p: { A: [3, 0, 5], B: [3, 0, 5], a: [3, 1, 6, 1], b: [2, 1, 6, 1], δ: [1.57, 0, 6.28] } },
  circle: { k: "cart", a: "R cos(ω t)", b: "R sin(ω t)", T: "2π/ω", p: { R: [3, 0, 5], ω: [1.5, 0.2, 4] } },
  ellipse: { k: "cart", a: "a cos(ω t)", b: "b sin(ω t)", T: "2π/ω", p: { a: [4, 0, 5], b: [2, 0, 5], ω: [1.2, 0.2, 4] } },
  projectile: { k: "cart", a: "v cos(α°) t", b: "h + v sin(α°) t − g t²/2", T: "(v sin(α°) + √((v sin(α°))² + 2 g h))/g", p: { v: [10, 1, 20, 0.1], α: [50, 0, 90, 1], g: [9.8, 1, 25, 0.1], h: [0, 0, 6, 0.1] } },
  cycloid: { k: "cart", a: "R (t − sin(t))", b: "R (1 − cos(t))", T: "4π", p: { R: [1, 0.2, 2] } },
  epicycle: { k: "cart", a: "R cos(t) + r cos(k t)", b: "R sin(t) + r sin(k t)", T: "2π", p: { R: [3, 0, 5], r: [1.2, 0, 3], k: [5, -8, 8, 1] } },
  pendulum: { k: "cart", a: "L sin(A cos(ω t))", b: "−L cos(A cos(ω t))", T: "2π/ω", p: { L: [4, 1, 5], A: [1.2, 0, 3.1], ω: [1.5, 0.5, 4] } },
  damped: { k: "cart", a: "A exp(−γ t) cos(ω t)", b: "0", T: "14", p: { A: [4, 0, 5], γ: [0.25, 0, 1], ω: [3, 0.5, 8] } },
  accel: { k: "cart", a: "s + u t + a t²/2", b: "0", T: "6", p: { s: [-4, -5, 5], u: [0, -3, 3], a: [1, -2, 2] } },
  pcircle: { k: "polar", a: "a", b: "ω t", T: "2π/ω", p: { a: [3, 0, 5], ω: [1, 0.2, 4] } },
  cardioid: { k: "polar", a: "a (1 + cos(θ))", b: "ω t", T: "2π/ω", p: { a: [2, 0, 3], ω: [1, 0.2, 4] } },
  limacon: { k: "polar", a: "a + b cos(θ)", b: "ω t", T: "2π/ω", p: { a: [1, 0, 3], b: [2.5, 0, 4], ω: [1, 0.2, 4] } },
  rose: { k: "polar", a: "a cos(k θ)", b: "ω t", T: "2π/ω", p: { a: [4, 0, 5], k: [3, 1, 9, 1], ω: [1, 0.2, 4] } },
  archimedes: { k: "polar", a: "b θ", b: "ω t", T: "6π/ω", p: { b: [0.3, 0, 1], ω: [1, 0.2, 4] } },
  logspiral: { k: "polar", a: "a exp(b θ)", b: "ω t", T: "4π/ω", p: { a: [0.3, 0.05, 2], b: [0.2, -0.3, 0.4], ω: [1, 0.2, 4] } },
  lemniscate: { k: "polar", a: "a √(max(0; cos(2θ)))", b: "ω t", T: "2π/ω", p: { a: [4, 0, 5], ω: [1, 0.2, 4] } },
  spinup: { k: "polar", a: "v t", b: "α t²/2", T: "8", p: { v: [0.4, 0, 1], α: [0.5, 0, 2] } },
};
export const defaultParam = (n) => (n === "ω" || n === "w" ? [1, 0, 6] : [1, -5, 5]);

/**
 * A motion from formulas: { k: "cart" | "polar", a, b, T }. In Cartesian a = x(t), b = y(t); in polar a = r(t, θ), b = θ(t).
 * compile is the one of kit/expr.js (handed in, so that this file has no imports). P holds the values of the parameters and is read at every call, so sliders act at once. Returns { pos, dur, names, h, H } or
 * throws the error of the formula with .field = "a" | "b" | "T".
 */
export function equationMotion({ k, a, b, T }, P, compile) {
  const polar = k === "polar";
  const read = (field, src, vars) => {
    try {
      const e = compile(src, vars);
      const wrong = (field === "T" ? ["t", "θ"] : field === "b" && polar ? ["θ"] : []).find((v) => e.names.includes(v) || (vars.includes(v) && uses(e.tree, v)));
      if (wrong) throw Object.assign(new Error("dep"), { code: "dep", name: wrong });
      return e;
    } catch (err) {
      throw Object.assign(err, { field });
    }
  };
  const A = read("a", a, polar ? ["t", "θ"] : ["t"]),
    B = read("b", b, ["t"]),
    D = read("T", T, ["t"]);
  const names = [...new Set([...A.names, ...B.names, ...D.names])];
  const env = {};
  return {
    kind: "eq",
    names,
    h: 1e-4,
    H: 2e-3,
    get dur() {
      const v = D.f(P);
      return v > 0 && Number.isFinite(v) ? Math.min(600, Math.max(0.2, v)) : 10;
    },
    pos(t) {
      for (let i = 0; i < names.length; i++) {
        const n = names[i];
        env[n] = P[n];
      }
      env.t = t;
      if (!polar) return { x: A.f(env), y: B.f(env) };
      const th = B.f(env);
      env.θ = th;
      const r = A.f(env);
      return { x: r * Math.cos(th), y: r * Math.sin(th), r, th };
    },
  };
}
const uses = (n, v) => !!n && ((n.op === "var" && n.v === v) || uses(n.a, v) || uses(n.b, v));

/** A motion from recorded points { t, x, y }, evenly or unevenly spaced. */
export function recordedMotion(pts) {
  return {
    kind: "rec",
    h: 0.06,
    H: 0.12,
    dur: pts.at(-1).t,
    pos(t) {
      if (t <= pts[0].t) return { x: pts[0].x, y: pts[0].y };
      if (t >= pts.at(-1).t) return { x: pts.at(-1).x, y: pts.at(-1).y };
      let lo = 0,
        hi = pts.length - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        pts[m].t <= t ? (lo = m) : (hi = m);
      }
      const p = pts[lo],
        q = pts[hi],
        f = (t - p.t) / (q.t - p.t || 1);
      return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f };
    },
  };
}
/** Smoothed copy of a recording: each point the mean of the n before and the n after; the ends stay where they are. */
export function smooth(pts, n) {
  if (!n) return pts;
  return pts.map((p, i) => {
    const m = Math.min(n, i, pts.length - 1 - i);
    let x = 0,
      y = 0;
    for (let j = i - m; j <= i + m; j++) {
      x += pts[j].x;
      y += pts[j].y;
    }
    return { t: p.t, x: x / (2 * m + 1), y: y / (2 * m + 1) };
  });
}

/** Everything about a motion at time t: v, a (from differences), a_t, a_n, curvature, r, θ, v_r, v_θ. */
export function kinematics(M, t) {
  const { h, H } = M;
  const p = M.pos(t),
    a = M.pos(t - h),
    b = M.pos(t + h),
    c = M.pos(t - H),
    d = M.pos(t + H);
  const vx = (b.x - a.x) / (2 * h),
    vy = (b.y - a.y) / (2 * h),
    ax = (d.x - 2 * p.x + c.x) / (H * H),
    ay = (d.y - 2 * p.y + c.y) / (H * H);
  const v = Math.hypot(vx, vy),
    moving = v > 1e-9;
  const at = moving ? (ax * vx + ay * vy) / v : 0,
    an = moving ? (vx * ay - vy * ax) / v : 0;
  const polar = p.th !== undefined;
  const r = polar ? p.r : Math.hypot(p.x, p.y),
    th = polar ? p.th : Math.atan2(p.y, p.x);
  const vr = polar ? (b.r - a.r) / (2 * h) : r > 1e-9 ? (p.x * vx + p.y * vy) / r : v,
    vth = polar ? (r * (b.th - a.th)) / (2 * h) : r > 1e-9 ? (p.x * vy - p.y * vx) / r : 0;
  return { x: p.x, y: p.y, vx, vy, ax, ay, v, a: Math.hypot(ax, ay), at, an, kappa: moving ? an / (v * v) : 0, r, th, vr, vth };
}
/** Typical top speed and acceleration, to size the arrows: the 92nd percentile, so a spike doesn't shrink the rest. */
export function scales(M, n = 100) {
  const vs = [],
    as = [];
  for (let i = 0; i <= n; i++) {
    const q = kinematics(M, (i / n) * M.dur);
    if (Number.isFinite(q.v)) vs.push(q.v);
    if (Number.isFinite(q.a)) as.push(q.a);
  }
  const top = (l) => (l.length ? Math.max(1e-6, l.sort((p, q) => p - q)[Math.floor(l.length * 0.92)] * 1.1) : 1);
  return { v: top(vs), a: top(as) };
}
/** Table of the motion for a spreadsheet. */
export function csv(M, n = 200) {
  const cols = ["t", "x", "y", "vx", "vy", "ax", "ay"],
    rows = [cols.join(",")];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * M.dur,
      q = { t, ...kinematics(M, t) };
    rows.push(cols.map((c) => +q[c].toFixed(5)).join(","));
  }
  return rows.join("\n");
}

/** The way travelled along the path from time 0: n + 1 values at equal times, summing the chords of 4 n steps. */
export function travelled(M, n = 400) {
  const out = [0];
  let p = M.pos(0),
    s = 0;
  for (let i = 1; i <= 4 * n; i++) {
    const q = M.pos((i / (4 * n)) * M.dur),
      d = Math.hypot(q.x - p.x, q.y - p.y);
    if (Number.isFinite(d)) s += d;
    p = q;
    if (i % 4 === 0) out.push(s);
  }
  return out;
}
/** Displacement and mean velocity between t and t + dt. */
export function between(M, t, dt) {
  const p = M.pos(t),
    q = M.pos(t + dt),
    dx = q.x - p.x,
    dy = q.y - p.y;
  return { p, q, dx, dy, vx: dx / dt, vy: dy / dt, v: Math.hypot(dx, dy) / dt };
}
