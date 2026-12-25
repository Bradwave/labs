// Turing Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { CASES, growth, fastest, Ring, bumps, TISSUES, edge, Tissue, mode, measure } from "../js/model.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e * (1 + Math.abs(b)), `${a} ≠ ${b}`);
const random = (s = 5) => () => ((s = (s * 48271) % 2147483647), s / 2147483647);

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("the six cases of Turing's paper: which wave wins, and whether it oscillates", () => {
  const f = (k, n = 60) => fastest(CASES[k], n);
  assert.deepEqual([f("uniform").s, f("uniform").im], [0, 0]);
  assert.equal(f("beat").s, 0);
  near(f("beat").im, 1);
  assert.deepEqual([f("short").s, f("short").im], [30, 0]);
  assert.ok(f("spots", 100).s > 5 && f("spots", 100).s < 20 && f("spots").im === 0);
  assert.ok(f("waves").s > 3 && f("waves").s < 20 && f("waves").im > 0);
  assert.ok(f("alternate").s === 30 && f("alternate").im > 0);
  for (const k in CASES) assert.ok(f(k).re > 0, k);
});
test("without diffusion the spots do not start: it is diffusion that makes them", () => {
  const c = CASES.spots;
  assert.ok(growth({ ...c, I: -0.02 }, 0, 100).re < 0 && growth({ ...c, I: 0.02 }, 12, 100).re > growth({ ...c, I: 0.02 }, 0, 100).re);
});
test("two and three substances agree when the third one is apart", () => {
  const { m, D, I } = CASES.spots,
    three = { m: [[...m[0], 0], [...m[1], 0], [0, 0, -5]], D: [...D, 0], I };
  for (const s of [0, 7, 30]) near(growth(three, s, 100).re, growth({ m, D, I }, s, 100).re, 1e-6);
});
test("the ring grows a wave of the unstable band, close to the fastest", () => {
  const r = new Ring(100, random());
  for (let i = 0; i < 6000; i++) r.step(CASES.spots, 0.05);
  const s = bumps(r.u[0]);
  assert.ok(growth(CASES.spots, s, 100).re > 0);
  assert.ok(Math.abs(s - fastest(CASES.spots, 100).s) <= 3, String(s));
  assert.ok(Math.max(...r.u[0]) > 0.1);
});
test("below threshold the ring goes back to rest", () => {
  const r = new Ring(100, random());
  for (let i = 0; i < 4000; i++) r.step({ ...CASES.spots, I: -0.1 }, 0.05);
  assert.ok(Math.max(...r.u[0].map(Math.abs)) < 1e-3);
});
test("bumps counts waves", () => assert.equal(bumps(Float64Array.from({ length: 40 }, (_, i) => Math.cos((2 * Math.PI * 7 * i) / 40))), 7));
test("tissue: an even mixture stays even, and the patterns live", () => {
  const flat = new Tissue(16, random());
  flat.reset(0);
  flat.x.fill(1);
  flat.y.fill(0);
  flat.step({ feed: 0.05, kill: 0.06, dx: 1, dy: 0.5 });
  assert.ok(flat.x.every((v) => Math.abs(v - 1) < 1e-6));
  const t = new Tissue(64, random());
  t.reset(4);
  const [feed, kill] = TISSUES.coral;
  for (let i = 0; i < 1500; i++) t.step({ feed, kill, dx: 1, dy: 0.5 });
  const top = Math.max(...t.y);
  assert.ok(top > 0.25 && top < 1);
});
test("the curve on the map: at the edge the two uniform states meet", () => {
  // x = (f + k)/y with f(1 − x) = x y²: a double root when f = 4 (f + k)²
  for (const f of [0.02, 0.05]) near(f, 4 * (f + edge(f)) ** 2);
});
test("measuring: stripes 12 cells apart, half covered; a flat tissue has no pattern", () => {
  const n = 96,
    y = Float32Array.from({ length: n * n }, (_, k) => (Math.sin((2 * Math.PI * ((k % n) + Math.floor(k / n))) / 12) > 0 ? 0.3 : 0)),
    m = measure(y, n);
  // the stripes are diagonal: 12 cells along a side are 12/√2 across them
  assert.ok(Math.abs(m.wave - 12 / Math.SQRT2) < 0.3, String(m.wave));
  assert.ok(Math.abs(m.share - 0.5) < 0.1);
  assert.equal(measure(new Float32Array(n * n), n).wave, null);
  assert.ok(Math.abs(mode(Float64Array.from({ length: 50 }, (_, i) => 0.7 * Math.cos((2 * Math.PI * 4 * i) / 50 + 1)), 4) - 0.7) < 1e-9);
});
test("the fastest wave grows at the rate foretold", () => {
  let s = 3;
  const r = new Ring(60, () => (s = (s * 16807) % 2147483647) / 2147483647),
    c = CASES.spots,
    sys = { m: c.m, D: c.D, I: c.I },
    g = fastest(sys, 60);
  r.u.forEach((u) => u.forEach((v, i) => (u[i] = v * 1e-4)));
  const dt = 0.01;
  for (let i = 0; i < 6 / dt; i++) r.step(sys, dt);
  const a = mode(r.u[0], g.s);
  for (let i = 0; i < 4 / dt; i++) r.step(sys, dt);
  assert.ok(Math.abs(Math.log(mode(r.u[0], g.s) / a) / 4 - g.re) < 0.03 * (1 + g.re), `${Math.log(mode(r.u[0], g.s) / a) / 4} ${g.re}`);
});
