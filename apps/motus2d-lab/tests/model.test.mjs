// Motus 2D Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "../../../kit/expr.js";
import STRINGS from "../js/strings.js";
import { PRESETS, equationMotion, recordedMotion, smooth, kinematics, scales, csv, travelled, between } from "../js/model.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e * (1 + Math.abs(b)), `${a} ≠ ${b}`);
const ready = (id, more = {}) => equationMotion(PRESETS[id], { ...Object.fromEntries(Object.entries(PRESETS[id].p).map(([k, v]) => [k, v[0]])), ...more }, compile);

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const id in PRESETS) assert.ok(STRINGS.it[`e.${id}`], id);
});
test("every ready-made motion reads, uses only its own parameters and stays finite", () => {
  for (const [id, q] of Object.entries(PRESETS)) {
    const M = ready(id);
    assert.deepEqual([...M.names].sort(), Object.keys(q.p).sort(), id);
    for (let i = 0; i <= 20; i++) assert.ok(Number.isFinite(M.pos((i / 20) * M.dur).x), id);
    const s = scales(M);
    assert.ok(s.v > 0 && s.a > 0, id);
  }
});
test("circular motion: v = ωR, a = ω²R all of it normal, radius of curvature R", () => {
  const q = kinematics(ready("circle"), 0.7);
  near(q.v, 4.5);
  near(q.a, 6.75);
  near(q.at, 0);
  near(1 / q.kappa, 3);
  near(q.vr, 0);
});
test("projectile: constant acceleration g downwards, and it lands at the end", () => {
  const M = ready("projectile"),
    q = kinematics(M, 0.6);
  near(q.ax, 0);
  near(q.ay, -9.8);
  near(M.pos(M.dur).y, 0);
  near(M.dur, (2 * 10 * Math.sin((50 * Math.PI) / 180)) / 9.8);
});
test("aₜ² + aₙ² = a² and v = √(v_r² + v_θ²), in polar coordinates too", () => {
  for (const id of ["rose", "epicycle", "spinup"]) {
    const q = kinematics(ready(id), 1.3);
    near(Math.hypot(q.at, q.an), q.a);
    near(Math.hypot(q.vr, q.vth), q.v);
  }
});
test("errors say which formula is wrong", () => {
  const field = (q) => {
    try {
      equationMotion({ k: "cart", a: "t", b: "t", T: "1", ...q }, {}, compile);
    } catch (e) {
      return [e.field, e.code];
    }
  };
  assert.deepEqual(field({ b: "2 +" }), ["b", "end"]);
  assert.deepEqual(field({ T: "2 t" }), ["T", "dep"]);
  assert.deepEqual(field({ k: "polar", b: "θ" }), ["b", "dep"]);
});
test("a recording: interpolation, smoothing that keeps the ends, speed", () => {
  const pts = Array.from({ length: 101 }, (_, i) => ({ t: i / 50, x: i / 25, y: 0 }));
  const M = recordedMotion(pts);
  near(M.pos(0.505).x, 1.01);
  near(kinematics(M, 1).v, 2);
  const s = smooth(pts.map((p, i) => ({ ...p, y: i % 2 ? 0.1 : -0.1 })), 5);
  assert.deepEqual([s[0].x, s.at(-1).x], [0, 4]);
  assert.ok(Math.abs(s[50].y) < 0.02);
});
test("the table has a header and one row per instant", () => {
  const rows = csv(ready("circle"), 10).split("\n");
  assert.equal(rows.length, 12);
  assert.equal(rows[0], "t,x,y,vx,vy,ax,ay");
});
test("way travelled: a circle of radius 2 is 4π long, and there is no displacement", () => {
  const M = { dur: 5, pos: (t) => ({ x: 2 * Math.cos((2 * Math.PI * t) / 5), y: 2 * Math.sin((2 * Math.PI * t) / 5) }) };
  const w = travelled(M);
  assert.ok(Math.abs(w.at(-1) - 4 * Math.PI) < 1e-3);
  assert.ok(Math.abs(w[w.length >> 1] - 2 * Math.PI) < 1e-2);
  assert.ok(between(M, 0, 5).v < 1e-9);
  // the mean velocity tends to the instantaneous one
  assert.ok(Math.abs(between(M, 1, 1e-4).v - (4 * Math.PI) / 5) < 1e-4);
  assert.ok(between(M, 1, 1).v < (4 * Math.PI) / 5);
});
