// Attractor Lab XR · tests/ifs3d.test.mjs
// Test unitari per il motore matematico IFS 3D (ifs3d.js).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const IFS3D = require("../js/ifs3d.js");

const approx = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `expected ${a} ≈ ${b} (±${eps})`);

test("Sierpinski tetrahedron: 4 maps at 1/2 -> similarity dimension = 2.000", () => {
  const maps = IFS3D.fromPreset("tetra");
  assert.equal(maps.length, 4);
  const an = IFS3D.analyze(maps);
  assert.equal(an.expanding.length, 0);
  assert.equal(an.exact, true);
  approx(an.dim, 2.0, 1e-3);
});

test("Menger sponge: 20 maps at 1/3 -> similarity dimension = log(20)/log(3)", () => {
  const maps = IFS3D.fromPreset("sponge");
  assert.equal(maps.length, 20);
  const an = IFS3D.analyze(maps);
  assert.equal(an.expanding.length, 0);
  assert.equal(an.exact, true);
  approx(an.dim, Math.log(20) / Math.log(3), 1e-3);
});

test("Cantor 3D dust: 8 maps at 1/3 -> similarity dimension = log(8)/log(3)", () => {
  const maps = IFS3D.fromPreset("cantor3d");
  assert.equal(maps.length, 8);
  const an = IFS3D.analyze(maps);
  approx(an.dim, Math.log(8) / Math.log(3), 1e-3);
});

test("Vicsek 3D: 7 maps at 1/3 -> similarity dimension = log(7)/log(3)", () => {
  const maps = IFS3D.fromPreset("vicsek3d");
  assert.equal(maps.length, 7);
  const an = IFS3D.analyze(maps);
  approx(an.dim, Math.log(7) / Math.log(3), 1e-3);
});

test("Sierpinski octahedron: 6 maps at 1/2 -> similarity dimension = log(6)/log(2)", () => {
  const maps = IFS3D.fromPreset("octa");
  assert.equal(maps.length, 6);
  const an = IFS3D.analyze(maps);
  approx(an.dim, Math.log(6) / Math.log(2), 1e-3);
});

test("All presets are contractive with valid probabilities", () => {
  for (const p of IFS3D.PRESETS) {
    const maps = IFS3D.fromPreset(p.id);
    assert.ok(maps.length >= 2 && maps.length <= IFS3D.MAX_MAPS, `preset ${p.id} map count`);
    const an = IFS3D.analyze(maps);
    assert.equal(an.expanding.length, 0, `preset ${p.id} must be contractive`);
    assert.ok(an.dim !== null && an.dim > 0, `preset ${p.id} dimension`);
    assert.ok(an.sumP > 0, `preset ${p.id} positive weight sum`);
  }
});

test("Expanding map is flagged and dim is null", () => {
  const maps = [IFS3D.newMap(0, { sx: 1.2, sy: 0.5, sz: 0.5 }), IFS3D.newMap(1, { sx: 0.5, sy: 0.5, sz: 0.5 })];
  const an = IFS3D.analyze(maps);
  assert.deepEqual(an.expanding, [0]);
  assert.equal(an.dim, null);
});

test("Affine transform & YXZ Euler rotation preserve lengths when scale = 1", () => {
  const m = IFS3D.newMap(0, { x: 0.1, y: -0.2, z: 0.3, sx: 1, sy: 1, sz: 1, rx: 0.7, ry: -1.1, rz: 0.4 });
  const T = IFS3D.affine(m);
  const [x1, y1, z1] = IFS3D.applyAffine(T, 0, 0, 0);
  approx(x1, 0.1);
  approx(y1, -0.2);
  approx(z1, 0.3);
  const [x2, y2, z2] = IFS3D.applyAffine(T, 1, 0, 0);
  const dist = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
  approx(dist, 1.0, 1e-6);
});

test("Chaos game converges inside bounding cube for contractive IFS", () => {
  const maps = IFS3D.fromPreset("tetra");
  const aff = maps.map(IFS3D.affine);
  const cdf = IFS3D.buildCDF(maps);
  const cols = maps.map((m) => IFS3D.hexToRgb01(m.color));
  const st = IFS3D.createChaosState();
  let seed = 123456;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let drawn = 0;
  IFS3D.stepChaos(maps, aff, cdf, cols, st, 500, 20, rng, (x, y, z, idx, cr, cg, cb, isBurn) => {
    if (!isBurn) {
      drawn++;
      assert.ok(Math.abs(x) <= 0.65 && Math.abs(y) <= 0.65 && Math.abs(z) <= 0.65);
    }
  });
  assert.equal(drawn, 480);
  assert.equal(st.steps, 500);
});

test("buildLevels computes exact instance count and caps safely", () => {
  const maps = IFS3D.fromPreset("tetra");
  const l0 = IFS3D.buildLevels(maps, 0, 4096);
  assert.equal(l0.matrices.length, 1);
  const l3 = IFS3D.buildLevels(maps, 3, 4096);
  assert.equal(l3.matrices.length, 64);
  assert.equal(l3.depth, 3);
  assert.equal(l3.truncated, false);
  // Capping test
  const lCap = IFS3D.buildLevels(maps, 6, 100);
  assert.equal(lCap.matrices.length, 64);
  assert.equal(lCap.depth, 3);
  assert.equal(lCap.truncated, true);
});

test("Weight tools: equal, volume, normalize", () => {
  const maps = [
    IFS3D.newMap(0, { sx: 0.5, sy: 0.5, sz: 0.5, p: 2 }),
    IFS3D.newMap(1, { sx: 0.25, sy: 0.25, sz: 0.25, p: 2 }),
  ];
  IFS3D.volumeWeights(maps);
  // Volumes are 0.125 and 0.015625 -> ratio 8:1
  approx(maps[0].p, 8 / 9, 1e-4);
  approx(maps[1].p, 1 / 9, 1e-4);
  IFS3D.equalWeights(maps);
  approx(maps[0].p, 0.5);
  approx(maps[1].p, 0.5);
});

test("URL and JSON serialization round-trip", () => {
  const orig = IFS3D.fromPreset("fern3d");
  const encoded = IFS3D.encodeMaps(orig);
  const decoded = IFS3D.decodeMaps(encoded);
  assert.equal(decoded.length, orig.length);
  for (let i = 0; i < orig.length; i++) {
    approx(decoded[i].x, orig[i].x, 1e-3);
    approx(decoded[i].sx, orig[i].sx, 1e-3);
    approx(decoded[i].rz, orig[i].rz, 1e-3);
    approx(decoded[i].p, orig[i].p, 1e-3);
  }
  const j = IFS3D.toJSON(orig);
  const back = IFS3D.fromJSON(j);
  assert.equal(back.length, orig.length);
  approx(back[1].p, orig[1].p, 1e-4);
});

test("Empty map list is handled safely", () => {
  const an = IFS3D.analyze([]);
  assert.equal(an.dim, null);
  assert.equal(an.sumP, 0);
  assert.deepEqual(an.expanding, []);
  const cdf = IFS3D.buildCDF([]);
  assert.equal(cdf.length, 0);
  const st = IFS3D.createChaosState();
  let called = 0;
  IFS3D.stepChaos([], [], cdf, [], st, 10, 5, null, () => called++);
  assert.equal(called, 0);
  const lv = IFS3D.buildLevels([], 3, 100);
  assert.equal(lv.depth, 0);
});
