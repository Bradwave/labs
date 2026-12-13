// Frame Lab XR · tests/frame.test.mjs
// Test completi del modulo matematico puro js/frame.js: trasformazioni passive 2D, inversione di segno,
// congruenza di coniche e invarianti euclidei, Cramer 2×2, chiralità 3D, Jacobi/SVD/rango, Tenda Canadese ed Eigen-Probe.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  defaultParams,
  buildFrame2D,
  paramsFromBasis2D,
  frameToWorld2D,
  worldToFrame2D,
  det3,
  inv3,
  mul3,
  matVec3,
  transpose3,
  TILTED_CONIC_Q,
  conicCongruence,
  parabolaPassive,
  sinePassive,
  cramer2D,
  jacobiSym3,
  svd3,
  rank3,
  augmentedRank3x4,
  buildChiralityFrame,
  buildTendaSystem,
  solveSystem3,
  clipPlaneToBox,
  clipPlaneIntersectionToBox,
  EIGEN_MATRIX,
  EIGEN_VALUES,
  EIGEN_VECTORS,
  evalEigenProbe,
  evalEigenVector,
  anglesFromDir,
  formatParabolaEq,
  formatSineEq,
  formatConicEq,
} from "../js/frame.js";

const approx = (a, b, eps = 1e-6, msg = "") =>
  assert.ok(Math.abs(a - b) <= eps, `${msg} expected ${a} ≈ ${b} (diff ${Math.abs(a - b)})`);

describe("Riferimento affine 2D e conversioni", () => {
  test("frameToWorld2D e worldToFrame2D sono inverse esatte su riferimento ruotato, scalato e tagliato", () => {
    const f = buildFrame2D({ ox: -1.3, oy: 0.7, theta: 33, sx: 1.4, sy: 0.8, shear: 0.6 });
    const p = [2.1, -0.9];
    const uv = worldToFrame2D(f, p);
    const back = frameToWorld2D(f, uv);
    approx(back[0], p[0], 1e-9);
    approx(back[1], p[1], 1e-9);
    assert.equal(f.orientation, 1);
    assert.equal(f.singular, false);
  });

  test("paramsFromBasis2D ricostruisce e₁, e₂ fedelmente", () => {
    const f0 = buildFrame2D({ ox: 0, oy: 0, theta: 28, sx: 1.3, sy: 0.9, shear: 0.45 });
    const p = paramsFromBasis2D(f0.e1, f0.e2);
    const f1 = buildFrame2D({ ox: 0, oy: 0, ...p });
    approx(f1.e1[0], f0.e1[0], 1e-6);
    approx(f1.e1[1], f0.e1[1], 1e-6);
    approx(f1.e2[0], f0.e2[0], 1e-6);
    approx(f1.e2[1], f0.e2[1], 1e-6);
  });
});

describe("Parabola e sinusoide passive: inversione di segno f(x − a) e f(kx)", () => {
  test("spostare l'origine a sinistra O' = (−a, 0) dà v = (u − a)²", () => {
    const a = 1.5;
    const f = buildFrame2D({ ox: -a, oy: 0, theta: 0, sx: 1, sy: 1, shear: 0 });
    const res = parabolaPassive(f, 1);
    assert.equal(res.isExplicit, true);
    approx(res.explicit.a, 1);
    approx(res.explicit.h, a, 1e-9, "spostare gli assi a sinistra fa risultare h = +a ⇒ (u − a)²");
    approx(res.explicit.k, 0);
    // Verifica puntuale: il vertice fisso del mondo (0, 0) ha coordinate (u, v) = (+a, 0)
    const vtxUV = worldToFrame2D(f, [0, 0]);
    approx(vtxUV[0], a);
    approx(vtxUV[1], 0);
    // Gli invarianti intrinseci restano fissi
    approx(res.invariants.focalDist, 0.25);
    approx(res.invariants.eccentricity, 1);
    assert.match(formatParabolaEq(res), /u − 1\.50/);
  });

  test("allungare l'asse x (sx = 2) comprime il grafico in coordinate: v = 4 u²", () => {
    const f = buildFrame2D({ ox: 0, oy: -1, theta: 0, sx: 2, sy: 1, shear: 0 });
    const res = parabolaPassive(f, 1);
    assert.equal(res.isExplicit, true);
    approx(res.explicit.a, 4);
    approx(res.explicit.h, 0);
    approx(res.explicit.k, 1);
    // Un punto sulla parabola nel mondo (2, 4) ha coordinate u = 1, v = 5 ⇒ 4·1² + 1 = 5
    const [u, v] = worldToFrame2D(f, [2, 4]);
    approx(v, res.explicit.a * (u - res.explicit.h) ** 2 + res.explicit.k);
  });

  test("sinusoide passiva: O' = (−a, 0) dà sin(u − a) e sx = 2 dà sin(2u)", () => {
    const fShift = buildFrame2D({ ox: -1.2, oy: 0.5, theta: 0, sx: 1, sy: 1, shear: 0 });
    const s1 = sinePassive(fShift);
    assert.equal(s1.isExplicit, true);
    approx(s1.explicit.A, 1);
    approx(s1.explicit.omega, 1);
    approx(s1.explicit.phi, -1.2);
    approx(s1.explicit.d, -0.5);
    assert.match(formatSineEq(s1), /sin\(u − 1\.20\) − 0\.50/);

    const fScale = buildFrame2D({ ox: 0, oy: 0, theta: 0, sx: 2, sy: 0.5, shear: 0 });
    const s2 = sinePassive(fScale);
    approx(s2.explicit.omega, 2);
    approx(s2.explicit.A, 2);
    // Verifica puntuale su un punto fisso (x = π/4, y = sin(π/4))
    const xw = Math.PI / 4;
    const yw = Math.sin(xw);
    const [u, v] = worldToFrame2D(fScale, [xw, yw]);
    approx(v, s2.explicit.A * Math.sin(s2.explicit.omega * u + s2.explicit.phi) + s2.explicit.d, 1e-9);
    // Invarianti del mondo immutati
    approx(s2.invariants.amplitude, 1);
    approx(s2.invariants.wavelength, 2 * Math.PI);
  });
});

describe("Conica obliqua 5x² − 6xy + 5y² = 8: congruenza Q' = Tᵀ Q T e invarianti euclidei", () => {
  test("a θ = 45° e O' = (0, 0) il termine misto B' si annulla esattamente (2u² + 8v² = 8)", () => {
    const f = buildFrame2D({ ox: 0, oy: 0, theta: 45, sx: 1, sy: 1, shear: 0 });
    const c = conicCongruence(TILTED_CONIC_Q, f);
    approx(c.A, 2, 1e-9);
    approx(c.B, 0, 1e-9);
    approx(c.C, 8, 1e-9);
    approx(c.D, 0, 1e-9);
    approx(c.E, 0, 1e-9);
    approx(c.F, -8, 1e-9);
    assert.equal(c.aligned, true);
    assert.equal(c.centered, true);
    assert.equal(c.canonical, true);
    approx(c.worldSemiAxes[0], 2, 1e-9);
    approx(c.worldSemiAxes[1], 1, 1e-9);
    approx(c.eccentricity, Math.sqrt(3) / 2, 1e-9);
    assert.match(formatConicEq(c), /2\.00u² \+ 8\.00v² = 8\.00/);
  });

  test("gli invarianti euclidei I₁, I₂, I₃ restano identici sotto qualsiasi rototraslazione rigida", () => {
    const ref = conicCongruence(TILTED_CONIC_Q, buildFrame2D());
    approx(ref.I1, 10);
    approx(ref.I2, 16);
    approx(ref.I3, -128);

    const poses = [
      { ox: 1.4, oy: -0.9, theta: 22 },
      { ox: -2.1, oy: 1.7, theta: 45 },
      { ox: 0.5, oy: 0.8, theta: 137 },
      { ox: -0.3, oy: -1.6, theta: -71 },
    ];
    for (const p of poses) {
      const c = conicCongruence(TILTED_CONIC_Q, buildFrame2D({ ...p, sx: 1, sy: 1, shear: 0 }));
      approx(c.I1, ref.I1, 1e-9, `I1 @ ${JSON.stringify(p)}`);
      approx(c.I2, ref.I2, 1e-9, `I2 @ ${JSON.stringify(p)}`);
      approx(c.I3, ref.I3, 1e-9, `I3 @ ${JSON.stringify(p)}`);
    }
  });
});

describe("Sistema 2×2 di Cramer", () => {
  test("risolve M u = b esattamente e verifica u₁ e₁ + u₂ e₂ = b − O'", () => {
    const f = buildFrame2D({ ox: 0.2, oy: -0.1, theta: 15, sx: 1.2, sy: 0.9, shear: 0.4 });
    const cr = cramer2D(f, [2, 1.5]);
    assert.equal(cr.singular, false);
    assert.equal(cr.rank, 2);
    const bx = cr.u[0] * f.e1[0] + cr.u[1] * f.e2[0];
    const by = cr.u[0] * f.e1[1] + cr.u[1] * f.e2[1];
    approx(bx, cr.bRel[0], 1e-9);
    approx(by, cr.bRel[1], 1e-9);
  });

  test("rileva singolarità collineare quando det M → 0", () => {
    const f = buildFrame2D({ ox: 0, oy: 0, theta: 0, sx: 1, sy: 0, shear: 0 });
    const cr = cramer2D(f, [2, 1.5]);
    assert.equal(cr.singular, true);
    assert.equal(cr.rank, 1);
    assert.equal(cr.consistent, false);
  });
});

describe("Algebra 3×3: determinante, inversa, Jacobi, SVD e chiralità", () => {
  test("inv3 · M = I₃ e det(M⁻¹) = 1 / det(M)", () => {
    const M = [
      [2, -1, 0.5],
      [0.3, 1.5, -0.7],
      [-0.4, 0.6, 1.8],
    ];
    const inv = inv3(M);
    assert.ok(inv);
    const prod = mul3(M, inv);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) approx(prod[i][j], i === j ? 1 : 0, 1e-9);
    }
    approx(det3(M) * det3(inv), 1, 1e-9);
  });

  test("chiralità: invertire e₃ attraverso 0 fa passare det M da positivo a 0 a negativo", () => {
    const pos = buildChiralityFrame({ ez: 1.2, tilt: 0.3, yaw: 20 });
    const flat = buildChiralityFrame({ ez: 0, tilt: 0.3, yaw: 20 });
    const neg = buildChiralityFrame({ ez: -1.2, tilt: 0.3, yaw: 20 });

    assert.equal(pos.handedness, "right");
    assert.ok(pos.det > 0);
    assert.equal(flat.handedness, "flat");
    approx(flat.det, 0, 1e-9);
    assert.equal(flat.rank, 2);
    assert.equal(neg.handedness, "left");
    assert.ok(neg.det < 0);
    // La terza coordinata del punto fisso inverte segno
    approx(pos.probeFrame[2], -neg.probeFrame[2], 1e-9);
  });

  test("jacobiSym3 diagonalizza una matrice 3×3 simmetrica con precisione di macchina", () => {
    const { values, vectors } = jacobiSym3(EIGEN_MATRIX);
    approx(values[0], 1.8, 1e-10);
    approx(values[1], 0.8, 1e-10);
    approx(values[2], -0.7, 1e-10);
    for (let i = 0; i < 3; i++) {
      const Av = matVec3(EIGEN_MATRIX, vectors[i]);
      for (let k = 0; k < 3; k++) approx(Av[k], values[i] * vectors[i][k], 1e-10);
    }
  });
});

describe("Rango 3×3 e Tenda Canadese (Rouché–Capelli)", () => {
  test("Rank 3: soluzione unica A x = b verificata", () => {
    const sys = buildTendaSystem("rank3", 0.9, 0.4);
    const sol = solveSystem3(sys.A, sys.b);
    assert.equal(sol.rankA, 3);
    assert.equal(sol.rankAb, 3);
    assert.equal(sol.status, "unique");
    assert.ok(sol.x);
    const Ax = matVec3(sys.A, sol.x);
    for (let i = 0; i < 3; i++) approx(Ax[i], sys.b[i], 1e-9);
  });

  test("Rank 2 (retta compatibile): r(A) = 2, r(A|b) = 2 quando Piano 3 passa per il colmo z = 9/7", () => {
    const sys = buildTendaSystem("rank2", 0, 9 / 7);
    const sol = solveSystem3(sys.A, sys.b);
    assert.equal(sol.rankA, 2);
    assert.equal(sol.rankAb, 2);
    assert.equal(sol.status, "line");
    assert.equal(sol.consistent, true);
    assert.ok(sol.linePoint);
    const Ap = matVec3(sys.A, sol.linePoint);
    for (let i = 0; i < 3; i++) approx(Ap[i], sys.b[i], 1e-6);
  });

  test("Tenda Canadese (impossibile): r(A) = 2, r(A|b) = 3, tre piani che formano un prisma triangolare", () => {
    const sys = buildTendaSystem("tenda", 0, -0.6);
    const sol = solveSystem3(sys.A, sys.b);
    assert.equal(sol.rankA, 2);
    assert.equal(sol.rankAb, 3);
    assert.equal(sol.consistent, false);
    assert.equal(sol.status, "tenda");

    // I 3 piani si ritagliano in poligoni non vuoti e le 3 intersezioni a coppie esistono nel cubo
    for (let i = 0; i < 3; i++) {
      const poly = clipPlaneToBox(sys.rows[i], sys.b[i], 2.2);
      assert.ok(poly.length >= 3, `piano ${i} deve tagliare il cubo`);
    }
    const pairs = [
      [0, 1],
      [0, 2],
      [1, 2],
    ];
    for (const [i, j] of pairs) {
      const seg = clipPlaneIntersectionToBox(sys.rows[i], sys.b[i], sys.rows[j], sys.b[j], 2.2);
      assert.ok(seg, `intersezione piani (${i},${j}) deve esistere nella tenda`);
    }
  });

  test("Rank 1: piani paralleli distinti ⇒ r(A) = 1, r(A|b) = 2", () => {
    const sys = buildTendaSystem("rank1", 0, -0.9);
    const sol = solveSystem3(sys.A, sys.b);
    assert.equal(sol.rankA, 1);
    assert.equal(sol.rankAb, 2);
    assert.equal(sol.consistent, false);
    assert.equal(rank3(sys.A), 1);
    assert.equal(augmentedRank3x4(sys.A, sys.b), 2);
  });
});

describe("Caccia agli autovettori (Eigen-Probe)", () => {
  test("tutti e tre gli autovettori reali agganciano con errore 0° e quoziente di Rayleigh esatto", () => {
    for (let i = 0; i < 3; i++) {
      const { phi, psi } = anglesFromDir(EIGEN_VECTORS[i]);
      const res = evalEigenProbe(phi, psi);
      assert.equal(res.locked, true, `autovettore ${i} deve agganciare`);
      assert.equal(res.matchedIndex, i);
      approx(res.angleDeg, 0, 1e-5);
      approx(res.rayleigh, EIGEN_VALUES[i], 1e-6);
      assert.equal(res.antiparallel, EIGEN_VALUES[i] < 0);
    }
  });

  test("un vettore generico non aggancia, ma uno entro 3° sì", () => {
    const miss = evalEigenVector([1, 0, 0]);
    assert.equal(miss.locked, false);
    assert.ok(miss.angleDeg > 10);

    const { phi, psi } = anglesFromDir(EIGEN_VECTORS[0]);
    const near = evalEigenProbe(phi + 2.5, psi - 1.0);
    assert.equal(near.locked, true);
    assert.equal(near.matchedIndex, 0);
  });

  test("catalogo PRESETS ha esattamente 7 esempi (4 in 2D e 3 in 3D)", () => {
    assert.equal(PRESETS.length, 7);
    assert.equal(PRESETS.filter((p) => p.dim === "2d").length, 4);
    assert.equal(PRESETS.filter((p) => p.dim === "3d").length, 3);
    for (const p of PRESETS) assert.ok(defaultParams(p.id));
  });
});
