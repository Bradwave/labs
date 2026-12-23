// Epicycle Lab · tests/app.test.mjs
// The pure modules: Fourier sums, curves, formats, strings. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import DRAWINGS from "../js/drawings.js";
import * as F from "../js/fourier.js";
import * as C from "../js/curve.js";
import * as X from "../js/formats.js";
import { createHistory } from "../js/history.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const ring = (M, f) => Array.from({ length: M }, (_, k) => f((2 * Math.PI * k) / M));
const wobble = (M) => ring(M, (t) => ({ x: 3 + 5 * Math.cos(t) + Math.cos(3 * t + 1), y: -2 + 5 * Math.sin(t) - Math.sin(3 * t + 1) }));

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

test("terms come in the order 0, 1, −1, 2, −2 and are never more than the samples", () => {
  assert.deepEqual(F.frequencies(7), [0, 1, -1, 2, -2, 3, -3]);
  assert.deepEqual(F.frequencies(6), [0, 1, -1, 2, -2, -3]);
  assert.deepEqual(F.frequencies(100, 4), [0, 1, -1, 2]);
  assert.deepEqual(F.frequencies(1), [0]);
});

test("dft finds the terms a curve is made of", () => {
  const c = F.dft(wobble(64)),
    at = (n) => c.find((q) => q.n === n);
  near(at(0).re, 3);
  near(at(0).im, -2);
  near(at(1).r, 5);
  near(at(1).phi, 0);
  near(at(-3).r, 1);
  near(at(-3).phi, -1);
  near(at(2).r, 0);
});

test("all the terms give back every sample, for even and odd M", () => {
  for (const M of [40, 41]) {
    const pts = ring(M, (t) => ({ x: Math.abs(Math.cos(t)) * 10 + t, y: Math.sin(5 * t) * t }));
    const c = F.dft(pts);
    assert.equal(c.length, M);
    const back = F.trace(c, M, (2 * Math.PI) / M);
    assert.equal(back.length, M);
    pts.forEach((p, k) => {
      near(back[k].x, p.x);
      near(back[k].y, p.y);
      const e = F.evaluate(c, M, (2 * Math.PI * k) / M);
      near(e.x, p.x);
      near(e.y, p.y);
    });
  }
});

test("the chain ends at the point of the curve, the wound curve has c_n as its mean", () => {
  const pts = wobble(50),
    c = F.dft(pts);
  const j = F.chain(c, 9, 1.3),
    e = F.evaluate(c, 9, 1.3);
  assert.equal(j.length, 10);
  near(j[9].x, e.x);
  near(j[9].y, e.y);
  const w = F.wind(pts, -3),
    q = c.find((z) => z.n === -3);
  near(w.reduce((s, p) => s + p.x, 0) / 50, q.re);
  near(w.reduce((s, p) => s + p.y, 0) / 50, q.im);
});

test("slider scales go through every end and come back", () => {
  assert.equal(F.termsAt(0, 900), 1);
  assert.equal(F.termsAt(1, 900), 900);
  assert.equal(F.freqAt(-1, 450), -450);
  assert.ok(Object.is(F.freqAt(-0.001, 450), 0));
  for (const n of [1, 2, 41, 500, 900]) assert.equal(F.termsAt(F.termsPos(n, 900), 900), n);
  for (const n of [-450, -7, 0, 1, 300]) assert.equal(F.freqAt(F.freqPos(n, 450), 450), n);
  assert.equal(F.termsPos(1, 1), 0);
});

test("the lazy brush stays still on a slack string and catches up on a taut one", () => {
  const b = { x: 0, y: 0 };
  assert.equal(C.pull(b, { x: 5, y: 0 }, 10, 0.4), b);
  near(C.pull(b, { x: 20, y: 0 }, 10, 0.4).x, 4);
  // two half steps are one step, so a 120 Hz screen draws the same curve
  let h = b;
  for (let i = 0; i < 2; i++) h = C.pull(h, { x: 20, y: 0 }, 0, 0.4, 1 / 120);
  near(h.x, C.pull(b, { x: 20, y: 0 }, 0, 0.4).x);
});

test("closing fills the gap at the mean spacing, once", () => {
  const open = [0, 1, 2, 3, 4].map((x) => ({ x, y: 0 })).concat([{ x: 4, y: 1 }]);
  const c = C.close(open);
  assert.ok(c.length > open.length);
  assert.equal(C.close(c), c);
  assert.deepEqual(C.close([{ x: 0, y: 0 }, { x: 9, y: 0 }]).length, 2);
  assert.equal(C.close([1, 2, 3].map(() => ({ x: 1, y: 1 }))).length, 3);
});

test("sampling keeps both ends", () => {
  const p = Array.from({ length: 11 }, (_, x) => ({ x, y: 0 }));
  assert.deepEqual(C.sample(p, 3).map((q) => q.x), [0, 5, 10]);
  assert.equal(C.sample(p, 99).length, 11);
  assert.equal(C.sample(p, 1).length, 1);
  assert.equal(C.sample(p, 0).length, 0);
});

test("the eraser only eats from the ends", () => {
  const p = Array.from({ length: 11 }, (_, x) => ({ x, y: 0 }));
  assert.equal(C.eraseEnds(p, { x: 5, y: 0 }, 1), p);
  assert.deepEqual(C.eraseEnds(p, { x: 0, y: 0 }, 1.5).map((q) => q.x)[0], 2);
  assert.equal(C.eraseEnds(p, { x: 10, y: 0 }, 1.5).length, 9);
  assert.equal(C.eraseEnds(p, { x: 5, y: 0 }, 99).length, 0);
});

test("distance, bounds, stretch", () => {
  const p = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
  near(C.distanceTo(p, { x: 5, y: 3 }), 3);
  near(C.distanceTo(p, { x: 13, y: 4 }), 5);
  assert.deepEqual(C.bounds(C.stretch(p, 0, 0, 2, 1)), { x0: 0, y0: 0, x1: 20, y1: 0 });
  assert.equal(C.bounds([]), null);
});

test("every ready-made drawing is a closed curve that fits a 600 × 600 sheet", () => {
  for (const [key, text] of Object.entries(DRAWINGS)) {
    const p = C.fromBezier(text, 135),
      b = C.bounds(p);
    assert.ok(p.length >= 900 && p.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)), key);
    assert.ok(Math.max(-b.x0, b.x1, -b.y0, b.y1) < 300, key);
  }
});

test("coordinates: centre and corner origins, both ways", () => {
  const sheet = { w: 400, h: 600 },
    p = [{ x: 0, y: 0 }, { x: -200, y: 300 }];
  assert.deepEqual(X.toOutput(p, "corner", sheet), [{ x: 200, y: 300 }, { x: 0, y: 0 }]);
  assert.deepEqual(X.fromOutput(X.toOutput(p, "corner", sheet), "corner", sheet), p);
  assert.deepEqual(X.toOutput(p, "centre", sheet), p);
});

test("arrays are written and read as code", () => {
  assert.equal(X.array([1.005, -2, -0.0001], 2), "[1, -2, 0]");
  assert.equal(X.constant("x", "[1]"), "const x = [1];");
  assert.equal(X.pairs([{ x: 1.26, y: 2 }], 1), "[(1.3, 2)]");
  assert.deepEqual(X.parseArray("const x = [1, 2.5];"), [1, 2.5]);
  assert.deepEqual(X.parseArray(" x = [1]"), [1]);
  assert.equal(X.parseArray("[1, null]"), null);
  assert.equal(X.parseArray("alert(1)"), null);
  assert.equal(X.parsePoints("[1,2]", "[1]"), null);
  assert.deepEqual(X.parsePoints("[1,2]", "[3,4]"), [{ x: 1, y: 3 }, { x: 2, y: 4 }]);
});

test("files: a round trip, a DrawXY export, and bad ones", () => {
  const sheet = { w: 400, h: 600 },
    curves = [{ points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], size: 5 }];
  assert.deepEqual(X.fromFile(JSON.parse(JSON.stringify(X.toFile(curves, sheet)))), { sheet, curves });
  const old = X.fromFile({ state: { mode: "draw", width: 400, height: 600, cartesian: true }, curves: [{ points: [{ x: 200, y: 300 }, { x: 0, y: 0 }], brushSize: 3 }] });
  assert.deepEqual(old.curves[0].points, [{ x: 0, y: 0 }, { x: -200, y: 300 }]);
  assert.throws(() => X.fromFile({}));
  assert.throws(() => X.fromFile(null));
  assert.throws(() => X.fromFile({ curves: [{ points: [{ x: "a", y: 1 }] }] }));
});

test("n and −n found together are the plain sums; largest first keeps c_0 in front", () => {
  const pts = ring(37, (t) => ({ x: Math.exp(Math.cos(t)) + t, y: Math.sin(2 * t) * 4 - t * t }));
  const c = F.dft(pts);
  for (const q of c) {
    let re = 0,
      im = 0;
    pts.forEach((p, k) => {
      const a = (-2 * Math.PI * q.n * k) / 37;
      re += p.x * Math.cos(a) - p.y * Math.sin(a);
      im += p.x * Math.sin(a) + p.y * Math.cos(a);
    });
    near(q.re, re / 37);
    near(q.im, im / 37);
  }
  const s = F.byAmplitude(c);
  assert.equal(s[0].n, 0);
  assert.equal(s.length, c.length);
  for (let i = 2; i < s.length; i++) assert.ok(s[i - 1].r >= s[i].r);
});

test("the residual is the root mean square distance at the samples", () => {
  const pts = ring(60, (t) => ({ x: Math.abs(Math.cos(t)) * 10 + t, y: Math.sin(5 * t) * t })),
    c = F.dft(pts),
    p = F.trace(c, 9, (2 * Math.PI) / 60);
  const d = Math.sqrt(pts.reduce((s, q, k) => s + (q.x - p[k].x) ** 2 + (q.y - p[k].y) ** 2, 0) / 60);
  near(F.residual(pts, c, 9), d);
  near(F.residual(pts, c.slice(0, 20), 9), d);
  assert.equal(F.residual(pts, c, 60), 0);
  assert.equal(F.residual([], [], 1), 0);
});

test("the travelling point lies on the drawing and on the wound curve", () => {
  const pts = wobble(50),
    w = F.wind(pts, -3);
  for (const k of [0, 7, 49]) {
    const a = F.windAt(pts, -3, (2 * Math.PI * (k + 1e-9)) / 50, true);
    near(a.z.x, pts[k].x, 1e-5);
    near(a.w.x, w[k].x, 1e-5);
    near(a.w.y, w[k].y, 1e-5);
  }
});

test("links: whole numbers, strokes and coefficients come back; broken ones are refused", () => {
  const v = [0, 1, -1, 15, -16, 16, 1000, -123456];
  assert.deepEqual(X.unpackInts(X.packInts(v)), v);
  assert.equal(X.unpackInts("g"), null); // unfinished
  assert.equal(X.unpackInts("A!"), null);
  const p = [{ x: 1.5, y: -200 }, { x: 0, y: 30.5 }, { x: 12, y: 12 }];
  assert.deepEqual(X.unpackPoints(X.packPoints(p)), p);
  assert.equal(X.unpackPoints(""), null);
  assert.equal(X.unpackPoints(X.packInts([1, 2, 3, 4, 5])), null);
  const c = F.dft(ring(80, (t) => ({ x: 90 * Math.cos(t), y: 40 * Math.sin(t) }))),
    s = X.packCoeffs(c, 300),
    back = X.unpackCoeffs(s);
  assert.ok(s.length <= 300);
  back.forEach((q, i) => {
    assert.equal(q.n, c[i].n);
    near(q.re, c[i].re, 0.126);
  });
});

test("the p5.js program is valid and draws the coefficients", () => {
  const src = X.p5Sketch("[0, 1]", "[1, 50]", "[0, 0]", { w: 600, h: 400 });
  const calls = [];
  const names = ["createCanvas", "background", "translate", "scale", "noFill", "stroke", "strokeWeight", "circle", "line"];
  const run = new Function(...names, "cos", "sin", "TWO_PI", "width", "height", src + "; setup(); draw(); draw();");
  run(...names.map((n) => (...a) => calls.push([n, ...a])), Math.cos, Math.sin, 2 * Math.PI, 600, 400);
  assert.deepEqual(calls.find((c) => c[0] === "circle"), ["circle", 1, 0, 100]);
});

test("outlines: cut where the pen is lifted, fitted to the sheet", () => {
  const a = [0, 1, 2].map((x) => ({ x, y: 0 })),
    b = [50, 51, 52].map((x) => ({ x, y: 10 }));
  assert.deepEqual(C.splitJumps([...a, ...b], 2), [a, b]);
  const box = C.bounds(C.fitTo([a, b], 104, 500).flat());
  near(box.x0, -52);
  near(box.x1, 52);
  near(box.y0, -box.y1);
});

test("undo: steps, going back and forth, a new step drops what was ahead", () => {
  const s = { curves: [], images: [], sheet: { w: 600, h: 600 }, sel: -1, img: -1 },
    h = createHistory(),
    p = [{ x: 0, y: 0 }];
  h.record(s);
  assert.equal(h.record(s), false);
  s.curves = [{ points: p, size: 3 }];
  assert.equal(h.record(s), true);
  s.curves[0].size = 9;
  h.record(s);
  assert.equal(h.move(-1).curves[0].size, 3);
  assert.equal(h.move(-1).curves.length, 0);
  assert.equal(h.move(-1), null);
  assert.equal(h.move(1).curves[0].points, p);
  s.curves = [];
  s.sheet = { w: 100, h: 100 };
  h.record(s);
  assert.equal(h.canRedo, false);
});
