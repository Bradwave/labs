// Limit Lab XR · tests/band.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { frameOf, elbow, along, sampleF, pickX, v3 } from "../js/band.js";
import { evalPreset } from "../js/limit.js";

const near = (a, b, tol = 1e-9) => assert.ok(v3.len(v3.sub(a, b)) < tol, `${a} ≈ ${b}`);
// il dominio orizzontale in basso, il codominio verticale a sinistra: gli assi di un grafico
const SQ = frameOf([0, -0.24, 0], [1, 0, 0], [-0.24, 0, 0], [0, 1, 0]);

test("with square axes the elbow of every beam is the point (x, f(x)) of the graph", () => {
  for (const [a, b] of [[0, 0], [0.1, 0.05], [-0.12, 0.18], [0.2, -0.15]]) {
    near(elbow(SQ, a, b).K, [a, b, 0]);
    near(along(SQ, a, b, 0.5, 1), [a, b, 0]); // angolo vivo: ci passa
    assert.ok(v3.len(v3.sub(along(SQ, a, b, 0.5, 0), [a, b, 0])) > 0.01); // morbido: no, il grafico non si vede
  }
});

test("a beam starts on its input and lands on its output, whatever the axes, leaving each axis at a right angle", () => {
  const F = frameOf([0.21, -0.03, 0.05], [0.47, 0.88, 0], [-0.23, 0.03, 0], [-0.24, 0.97, 0]);
  for (const s of [0, 0.5, 1])
    for (const [a, b] of [[0.05, -0.08], [-0.1, 0.2]]) {
      near(along(F, a, b, 0, s), v3.add(F.A, v3.mul(F.u, a)));
      near(along(F, a, b, 1, s), v3.add(F.B, v3.mul(F.v, b)));
    }
  assert.ok(Math.abs(v3.dot(F.nA, F.u)) < 0.02 && Math.abs(v3.dot(F.nB, F.v)) < 0.02);
  assert.ok(v3.dot(F.nA, v3.sub(F.B, F.A)) > 0, "towards the other axis");
  // un asse sul prolungamento dell'altro: niente NaN
  const G = frameOf([0, 0, 0], [1, 0, 0], [0.4, 0, 0], [1, 0, 0]);
  assert.ok(along(G, 0.1, 0.1, 0.5, 0).every(Number.isFinite));
});

test("samples: ordered, the ends included, cut only where the function breaks", () => {
  const s = sampleF("jump", 0, -0.5, 0.5, 60, []);
  assert.equal(s[0].x, -0.5);
  assert.equal(s[s.length - 1].x, 0.5);
  for (let i = 1; i < s.length; i++) assert.ok(s[i].x > s[i - 1].x);
  const cuts = s.filter((p, i) => i && p.cut);
  assert.equal(cuts.length, 1, "one break: the band is torn once");
  assert.equal(cuts[0].y, 0.6);
  for (const id of ["linear", "square", "removable", "exp", "damped"])
    assert.equal(sampleF(id, 0, -0.9, 1.1, 60, []).filter((p, i) => i && p.cut).length, 0, `${id} is not torn`);
  assert.ok(sampleF("osc", 0, -0.5, 0.5, 60, []).length < 400);
});

test("samples inside the interval stay put while δ changes: the band does not shimmer", () => {
  const A = sampleF("exp", 0.5, 0.2, 0.8, 60, []).map((p) => p.x);
  const B = new Set(sampleF("exp", 0.5, 0.203, 0.797, 60, []).map((p) => p.x));
  const inner = A.filter((x) => x > 0.21 && x < 0.79);
  assert.ok(inner.length > 40 && inner.every((x) => B.has(x)));
});

test("random inputs are inside the punctured interval, never x₀", () => {
  for (let i = 0; i <= 1000; i++) {
    const x = pickX(1, 0.01, i / 1000);
    assert.ok(Math.abs(x - 1) < 0.01 && x !== 1);
    assert.ok(Number.isFinite(evalPreset("removable", x)));
  }
});
