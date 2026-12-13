// Frame Lab XR · frame.js
// Matematica pura (zero DOM, zero Three.js): riferimenti affini 2D, equazioni passive (parabola, sinusoide,
// conica obliqua per congruenza Q' = Tᵀ Q T, sistema 2×2 di Cramer), algebra lineare 3×3 (determinante,
// chiralità, eigensolver di Jacobi, SVD/rango, sistemi 3×3 e Tenda Canadese, caccia agli autovettori).

export const EPS = 1e-9;

// ---------- catalogo dei 7 esempi (4 sul tavolo 2D + 3 nello spazio 3D) ----------
export const PRESETS = [
  { id: "parabola", dim: "2d" },
  { id: "sine", dim: "2d" },
  { id: "conic", dim: "2d" },
  { id: "cramer", dim: "2d" },
  { id: "chirality", dim: "3d" },
  { id: "tenda", dim: "3d" },
  { id: "eigen", dim: "3d" },
];

export const PRESET_IDS = PRESETS.map((p) => p.id);

export function presetDim(id) {
  const p = PRESETS.find((x) => x.id === id);
  return p ? p.dim : "2d";
}

// ---------- stato predefinito per ogni esempio ----------
export function defaultParams(presetId) {
  switch (presetId) {
    case "parabola":
      return { ox: -1.0, oy: 0, theta: 0, sx: 1, sy: 1, shear: 0 };
    case "sine":
      return { ox: -1.0, oy: 0, theta: 0, sx: 1, sy: 1, shear: 0 };
    case "conic":
      return { ox: 0, oy: 0, theta: 0, sx: 1, sy: 1, shear: 0 };
    case "cramer":
      return { ox: 0, oy: 0, theta: 0, sx: 1, sy: 1, shear: 0.25 };
    case "chirality":
      return { ox: 0, oy: 0, oz: 0, yaw: 0, tilt: 0, ez: 1.0 };
    case "tenda":
      return { tendaMode: "tenda", alpha: 0, b3: -0.6, view: "row" };
    case "eigen":
      return { phi: 15, psi: 20 };
    default:
      return { ox: 0, oy: 0, theta: 0, sx: 1, sy: 1, shear: 0 };
  }
}

// ============================================================================
// 1. RIFERIMENTO AFFINE 2D  (O', e₁, e₂)
// ============================================================================

/**
 * Costruisce il riferimento affine 2D:
 *   e₁ = R(θ) [sₓ, 0]ᵀ
 *   e₂ = R(θ) [γ·sᵧ, sᵧ]ᵀ
 *   p = O' + M u,   u = M⁻¹ (p − O')
 * dove θ è in gradi.
 */
export function buildFrame2D({ ox = 0, oy = 0, theta = 0, sx = 1, sy = 1, shear = 0 } = {}) {
  const rad = (theta * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  // Colonne di M = R(θ) · [[sx, shear*sy], [0, sy]]
  const m00 = c * sx;
  const m10 = s * sx;
  const m01 = (c * shear - s) * sy;
  const m11 = (s * shear + c) * sy;

  const M = [
    [m00, m01],
    [m10, m11],
  ];
  const e1 = [m00, m10];
  const e2 = [m01, m11];
  const det = m00 * m11 - m01 * m10;
  const singular = Math.abs(det) < 1e-4;
  const invM = singular
    ? null
    : [
        [m11 / det, -m01 / det],
        [-m10 / det, m00 / det],
      ];

  // Valori singolari esatti 2×2 tramite MᵀM
  const g00 = m00 * m00 + m10 * m10;
  const g01 = m00 * m01 + m10 * m11;
  const g11 = m01 * m01 + m11 * m11;
  const tr = g00 + g11;
  const disc = Math.sqrt(Math.max(0, (g00 - g11) * (g00 - g11) + 4 * g01 * g01));
  const s1 = Math.sqrt(Math.max(0, 0.5 * (tr + disc)));
  const s2 = Math.sqrt(Math.max(0, 0.5 * (tr - disc)));
  const cond = s2 > 1e-8 ? s1 / s2 : Infinity;

  // Rigido (ortogonale): MᵀM ≈ I
  const isRigid =
    Math.abs(g00 - 1) < 1e-3 && Math.abs(g11 - 1) < 1e-3 && Math.abs(g01) < 1e-3;
  const orientation = singular ? 0 : det > 0 ? 1 : -1;

  // Matrice omogenea 3×3 T : [x, y, 1]ᵀ = T [u, v, 1]ᵀ
  const T = [
    [m00, m01, ox],
    [m10, m11, oy],
    [0, 0, 1],
  ];

  return {
    ox,
    oy,
    theta,
    sx,
    sy,
    shear,
    e1,
    e2,
    M,
    invM,
    T,
    det,
    area: Math.abs(det),
    orientation,
    singular,
    isRigid,
    sv: [s1, s2],
    cond,
  };
}

/**
 * Ricostruisce i parametri 2D (theta, sx, sy, shear) direttamente da due vettori di base e₁, e₂.
 * Utile quando lo studente trascina direttamente le punte di e₁ o e₂ sul tavolo.
 */
export function paramsFromBasis2D(e1, e2) {
  const sx = Math.max(0.25, Math.hypot(e1[0], e1[1]));
  const rad = Math.atan2(e1[1], e1[0]);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Ruota e₂ nel riferimento allineato con e₁: R(-θ) e₂ = [shear*sy, sy]
  const rx = c * e2[0] + s * e2[1];
  const ry = -s * e2[0] + c * e2[1];
  const sy = Math.abs(ry) < 0.15 ? (ry >= 0 ? 0.15 : -0.15) : ry;
  const shear = Math.max(-1.5, Math.min(1.5, rx / sy));
  const theta = (rad * 180) / Math.PI;
  return { theta, sx, sy, shear };
}

export function frameToWorld2D(frame, uv) {
  const [u, v] = uv;
  return [
    frame.ox + frame.M[0][0] * u + frame.M[0][1] * v,
    frame.oy + frame.M[1][0] * u + frame.M[1][1] * v,
  ];
}

export function worldToFrame2D(frame, p) {
  if (!frame.invM) return [NaN, NaN];
  const dx = p[0] - frame.ox;
  const dy = p[1] - frame.oy;
  return [
    frame.invM[0][0] * dx + frame.invM[0][1] * dy,
    frame.invM[1][0] * dx + frame.invM[1][1] * dy,
  ];
}

// ============================================================================
// 2. ALGEBRA 3×3 DI BASE (condivisa tra coniche omogenee e spazio 3D)
// ============================================================================

export function transpose3(A) {
  return [
    [A[0][0], A[1][0], A[2][0]],
    [A[0][1], A[1][1], A[2][1]],
    [A[0][2], A[1][2], A[2][2]],
  ];
}

export function mul3(A, B) {
  const R = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      R[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return R;
}

export function matVec3(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function norm3(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

export function unit3(v) {
  const n = norm3(v);
  return n > EPS ? [v[0] / n, v[1] / n, v[2] / n] : [0, 0, 0];
}

export function fromCols3(e1, e2, e3) {
  return [
    [e1[0], e2[0], e3[0]],
    [e1[1], e2[1], e3[1]],
    [e1[2], e2[2], e3[2]],
  ];
}

export function colsOf3(M) {
  return [
    [M[0][0], M[1][0], M[2][0]],
    [M[0][1], M[1][1], M[2][1]],
    [M[0][2], M[1][2], M[2][2]],
  ];
}

export function det3(M) {
  return (
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
    M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
    M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
  );
}

export function inv3(M) {
  const d = det3(M);
  if (Math.abs(d) < 1e-10) return null;
  const invD = 1 / d;
  return [
    [
      (M[1][1] * M[2][2] - M[1][2] * M[2][1]) * invD,
      (M[0][2] * M[2][1] - M[0][1] * M[2][2]) * invD,
      (M[0][1] * M[1][2] - M[0][2] * M[1][1]) * invD,
    ],
    [
      (M[1][2] * M[2][0] - M[1][0] * M[2][2]) * invD,
      (M[0][0] * M[2][2] - M[0][2] * M[2][0]) * invD,
      (M[0][2] * M[1][0] - M[0][0] * M[1][2]) * invD,
    ],
    [
      (M[1][0] * M[2][1] - M[1][1] * M[2][0]) * invD,
      (M[0][1] * M[2][0] - M[0][0] * M[2][1]) * invD,
      (M[0][0] * M[1][1] - M[0][1] * M[1][0]) * invD,
    ],
  ];
}

// ============================================================================
// 3. MOTORI PASSIVI 2D: PARABOLA, SINUSOIDE, CONICA OBLIQUA, CRAMER 2×2
// ============================================================================

/**
 * Conica omogenea Q = [[A, B/2, D/2], [B/2, C, E/2], [D/2, E/2, F]]
 * sotto cambio di riferimento passivo p = O' + M u (congruenza Q' = Tᵀ Q T).
 */
export function conicCongruence(Q, frame) {
  const Qp = mul3(transpose3(frame.T), mul3(Q, frame.T));
  const A = Qp[0][0];
  const B = 2 * Qp[0][1];
  const C = Qp[1][1];
  const D = 2 * Qp[0][2];
  const E = 2 * Qp[1][2];
  const F = Qp[2][2];

  // Invarianti algebrici di Q' (rigidamente invarianti quando M ∈ O(2))
  const I1 = A + C;
  const I2 = A * C - 0.25 * B * B;
  const I3 = det3(Qp);

  const aligned = Math.abs(B) < 0.05;
  const centered = Math.abs(D) + Math.abs(E) < 0.05;
  const canonical = aligned && centered;

  // Invarianti geometrici intrinseci della conica nel mondo (da Q originale)
  const wA = Q[0][0];
  const wB = 2 * Q[0][1];
  const wC = Q[1][1];
  const wI1 = wA + wC;
  const wI2 = wA * wC - 0.25 * wB * wB;
  const wI3 = det3(Q);

  let worldSemiAxes = null;
  let eccentricity = null;
  let area = null;
  if (wI2 > 1e-9 && wI3 < -1e-9) {
    // Ellisse reale: autovalori della parte quadratica 2×2
    const disc = Math.sqrt(Math.max(0, (wA - wC) * (wA - wC) + wB * wB));
    const lMin = 0.5 * (wI1 - disc);
    const lMax = 0.5 * (wI1 + disc);
    const rhs = -wI3 / wI2;
    const a = Math.sqrt(rhs / lMin);
    const b = Math.sqrt(rhs / lMax);
    worldSemiAxes = [a, b];
    eccentricity = Math.sqrt(Math.max(0, 1 - (b * b) / (a * a)));
    area = Math.PI * a * b;
  }

  return {
    Qp,
    A,
    B,
    C,
    D,
    E,
    F,
    I1,
    I2,
    I3,
    worldI1: wI1,
    worldI2: wI2,
    worldI3: wI3,
    aligned,
    centered,
    canonical,
    worldSemiAxes,
    eccentricity,
    area,
  };
}

// Ellisse obliqua fissa nel mondo: 5x² − 6xy + 5y² = 8 (assi a 45°, semiassi a = 2, b = 1)
export const TILTED_CONIC_Q = [
  [5, -3, 0],
  [-3, 5, 0],
  [0, 0, -8],
];

/**
 * Parabola fissa nel mondo: y = a0 · x² (predefinito a0 = 1 → y = x²).
 * Calcola sia la forma conica generale Q' = Tᵀ Q T sia la forma esplicita
 * v = a'(u − h)² + k quando il riferimento non è ruotato né tagliato.
 */
export function parabolaPassive(frame, a0 = 1) {
  const Q = [
    [a0, 0, 0],
    [0, 0, -0.5],
    [0, -0.5, 0],
  ];
  const conic = conicCongruence(Q, frame);
  const unrotated =
    Math.abs(Math.sin((frame.theta * Math.PI) / 180)) < 1e-3 &&
    Math.abs(frame.shear) < 1e-3 &&
    Math.abs(frame.sx) > 1e-4 &&
    Math.abs(frame.sy) > 1e-4;

  let explicit = null;
  if (unrotated) {
    // cos(theta) è +1 o -1
    const c = Math.cos((frame.theta * Math.PI) / 180) >= 0 ? 1 : -1;
    const sxEff = c * frame.sx;
    const syEff = c * frame.sy;
    // y = a0 x² con x = ox + sxEff u, y = oy + syEff v
    // ⇒ v = (a0 * sxEff² / syEff) (u - (-ox / sxEff))² + (-oy / syEff)
    const a = (a0 * sxEff * sxEff) / syEff;
    const h = -frame.ox / sxEff;
    const k = -frame.oy / syEff;
    explicit = { a, h, k };
  }

  return {
    ...conic,
    isExplicit: !!explicit,
    explicit,
    invariants: {
      a0,
      focalDist: 1 / (4 * a0),
      latusRectum: 1 / a0,
      eccentricity: 1,
      vertexWorld: [0, 0],
      focusWorld: [0, 1 / (4 * a0)],
    },
  };
}

/**
 * Sinusoide fissa nel mondo: y = sin(x).
 * Quando il riferimento è traslato e scalato senza rotazione/shear:
 *   v = A' sin(ω' u + φ') + d'
 * dove A' = 1/sᵧ, ω' = sₓ, φ' = oₓ, d' = −oᵧ/sᵧ.
 */
export function sinePassive(frame) {
  const rad = (frame.theta * Math.PI) / 180;
  const unrotated =
    Math.abs(Math.sin(rad)) < 1e-3 &&
    Math.abs(frame.shear) < 1e-3 &&
    Math.abs(frame.sx) > 1e-4 &&
    Math.abs(frame.sy) > 1e-4;

  let explicit = null;
  if (unrotated) {
    const c = Math.cos(rad) >= 0 ? 1 : -1;
    const sxEff = c * frame.sx;
    const syEff = c * frame.sy;
    // oy + syEff v = sin(ox + sxEff u) ⇒ v = (1/syEff) sin(sxEff u + ox) - oy/syEff
    explicit = {
      A: 1 / syEff,
      omega: sxEff,
      phi: frame.ox,
      d: -frame.oy / syEff,
      // Forma con sfasamento esplicito ω'(u − u₀): u₀ = −ox / sxEff
      shiftU: -frame.ox / sxEff,
    };
  }

  return {
    isExplicit: !!explicit,
    explicit,
    invariants: {
      amplitude: 1,
      wavelength: 2 * Math.PI,
      maxSlope: 1,
    },
  };
}

/**
 * Sistema 2×2 di Cramer: vettore bersaglio fisso b = (2, 1.5) sul tavolo,
 * risolto nella base mobile [e₁, e₂]: M u = b − O'.
 */
export function cramer2D(frame, bWorld = [2, 1.5]) {
  const bRel = [bWorld[0] - frame.ox, bWorld[1] - frame.oy];
  const [e1, e2] = [frame.e1, frame.e2];
  const det = frame.det;
  const D1 = bRel[0] * e2[1] - bRel[1] * e2[0];
  const D2 = e1[0] * bRel[1] - e1[1] * bRel[0];
  const singular = Math.abs(det) < 0.05;
  const u = Math.abs(det) > 1e-6 ? [D1 / det, D2 / det] : [NaN, NaN];

  // Rango 2×2 e compatibilità in caso degenere
  let rank = 2;
  if (frame.sv[0] < 1e-4) rank = 0;
  else if (frame.sv[1] < 0.03) rank = 1;

  const consistent = rank === 2 || (Math.abs(D1) < 0.05 && Math.abs(D2) < 0.05);

  return {
    bWorld,
    bRel,
    det,
    D1,
    D2,
    u,
    area: Math.abs(det),
    sv: frame.sv,
    cond: frame.cond,
    singular,
    rank,
    consistent,
    invariants: {
      bNorm: Math.hypot(bWorld[0], bWorld[1]),
      bAngleDeg: (Math.atan2(bWorld[1], bWorld[0]) * 180) / Math.PI,
    },
  };
}

// ============================================================================
// 4. EIGENSOLVER DI JACOBI 3×3 SIMMETRICO, SVD E RANGO
// ============================================================================

/**
 * Eigensolver ciclico di Jacobi per matrici 3×3 simmetriche reali.
 * Restituisce { values: [λ₁, λ₂, λ₃], vectors: [v₁, v₂, v₃] } ordinati per λ decrescente.
 */
export function jacobiSym3(S, maxIter = 60) {
  const A = [
    [S[0][0], 0.5 * (S[0][1] + S[1][0]), 0.5 * (S[0][2] + S[2][0])],
    [0.5 * (S[0][1] + S[1][0]), S[1][1], 0.5 * (S[1][2] + S[2][1])],
    [0.5 * (S[0][2] + S[2][0]), 0.5 * (S[1][2] + S[2][1]), S[2][2]],
  ];
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  for (let iter = 0; iter < maxIter; iter++) {
    // Trova il massimo elemento fuori diagonale
    let p = 0;
    let q = 1;
    let maxVal = Math.abs(A[0][1]);
    if (Math.abs(A[0][2]) > maxVal) {
      p = 0;
      q = 2;
      maxVal = Math.abs(A[0][2]);
    }
    if (Math.abs(A[1][2]) > maxVal) {
      p = 1;
      q = 2;
      maxVal = Math.abs(A[1][2]);
    }
    if (maxVal < 1e-13) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = A[q][p] = 0;

    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = A[p][r] = c * arp - s * arq;
        A[r][q] = A[q][r] = s * arp + c * arq;
      }
    }
    for (let r = 0; r < 3; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const pairs = [0, 1, 2].map((j) => ({
    val: A[j][j],
    vec: unit3([V[0][j], V[1][j], V[2][j]]),
  }));
  pairs.sort((a, b) => b.val - a.val);

  // Garantisce una terna destrorsa ortonormale
  const c01 = cross3(pairs[0].vec, pairs[1].vec);
  if (dot3(c01, pairs[2].vec) < 0) {
    pairs[2].vec = [-pairs[2].vec[0], -pairs[2].vec[1], -pairs[2].vec[2]];
  }

  return {
    values: pairs.map((x) => x.val),
    vectors: pairs.map((x) => x.vec),
  };
}

/**
 * SVD 3×3 tramite MᵀM e Jacobi: valori singolari σ₁ ≥ σ₂ ≥ σ₃ ≥ 0, rango numerico e vettore nel nucleo.
 */
export function svd3(M, tol = 1e-4) {
  const MtM = mul3(transpose3(M), M);
  const { values, vectors } = jacobiSym3(MtM);
  const sigma = values.map((v) => Math.sqrt(Math.max(0, v)));
  const scale = Math.max(1, sigma[0]);
  const thr = tol * scale;
  let rank = 0;
  for (const s of sigma) if (s > thr) rank++;
  const det = det3(M);
  const nullVector = rank < 3 ? vectors[2] : null;
  return { sigma, V: vectors, det, rank, nullVector };
}

export function rank3(M, tol = 1e-4) {
  return svd3(M, tol).rank;
}

/**
 * Rango della matrice aumentata [A | b] ∈ ℝ^{3×4} tramite gli autovalori di B Bᵀ = A Aᵀ + b bᵀ.
 */
export function augmentedRank3x4(A, b, tol = 1e-4) {
  const AAt = mul3(A, transpose3(A));
  const G = [
    [AAt[0][0] + b[0] * b[0], AAt[0][1] + b[0] * b[1], AAt[0][2] + b[0] * b[2]],
    [AAt[1][0] + b[1] * b[0], AAt[1][1] + b[1] * b[1], AAt[1][2] + b[1] * b[2]],
    [AAt[2][0] + b[2] * b[0], AAt[2][1] + b[2] * b[1], AAt[2][2] + b[2] * b[2]],
  ];
  const { values } = jacobiSym3(G);
  const sigma = values.map((v) => Math.sqrt(Math.max(0, v)));
  const scale = Math.max(1, sigma[0]);
  const thr = tol * scale;
  let r = 0;
  for (const s of sigma) if (s > thr) r++;
  return r;
}

// ============================================================================
// 5. PRESET 3D: CHIRALITÀ, RANGO 3×3 / TENDA CANADESE, EIGEN-PROBE
// ============================================================================

/**
 * Frame 3D per il preset "Volume & Chiralità":
 * e₁, e₂ giacciono nel piano orizzontale (ruotati di yaw, con eventuale taglio tilt su e₂),
 * e₃ ha quota verticale `ez` (quando ez attraversa 0, det(M) si annulla e cambia segno!).
 */
export function buildChiralityFrame({ ox = 0, oy = 0, oz = 0, yaw = 0, tilt = 0, ez = 1 } = {}) {
  const rad = (yaw * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  const e1 = [c, s, 0];
  const e2 = [-s + tilt * c, c + tilt * s, 0];
  const e3 = [0.25 * tilt * c, 0.25 * tilt * s, ez];

  const M = fromCols3(e1, e2, e3);
  const sv = svd3(M, 1e-3);
  const invM = inv3(M);
  const O = [ox, oy, oz];
  const handedness =
    Math.abs(sv.det) < 0.04 ? "flat" : sv.det > 0 ? "right" : "left";

  // Punto fisso del mondo per osservare le coordinate cambiare e invertirsi
  const probeWorld = [1.2, 0.8, 1.0];
  const probeFrame = invM
    ? matVec3(invM, [probeWorld[0] - ox, probeWorld[1] - oy, probeWorld[2] - oz])
    : [NaN, NaN, NaN];

  return {
    O,
    e1,
    e2,
    e3,
    M,
    invM,
    det: sv.det,
    volume: Math.abs(sv.det),
    handedness,
    sigma: sv.sigma,
    rank: sv.rank,
    nullVector: sv.nullVector,
    probeWorld,
    probeFrame,
    invariants: {
      objectVolume: 1.0,
      probeDist: norm3(probeWorld),
    },
  };
}

/**
 * Costruisce il sistema 3×3 A x = b per il preset "Rango 3×3 & Tenda Canadese".
 * Le tre righe sono tre piani nᵢ · x = bᵢ:
 *   Piano 1:  x + 0.6 y + 0.7 z = 0.9
 *   Piano 2: −x − 0.6 y + 0.7 z = 0.9   (spigolo di colmo a z = 9/7 ≈ 1.286)
 *   Piano 3:  0 x + α y + 1.0 z = b₃
 * det(A) = −1.4 · α!
 *   - rank3: α = 0.9, b₃ = 0.4   → r(A) = 3, r(A|b) = 3 (soluzione unica)
 *   - rank2: α = 0,   b₃ = 9/7   → r(A) = 2, r(A|b) = 2 (retta di ∞¹ soluzioni)
 *   - tenda: α = 0,   b₃ = −0.6  → r(A) = 2, r(A|b) = 3 (Tenda Canadese: prisma triangolare impossibile!)
 *   - rank1: tre piani paralleli z = 0.9, z = 0, z = −0.9 → r(A) = 1, r(A|b) = 2
 */
export function buildTendaSystem(tendaMode = "tenda", alpha = 0, b3 = -0.6) {
  if (tendaMode === "rank1") {
    const A = [
      [0, 0, 1],
      [0, 0, 1],
      [0, alpha * 0.5, 1],
    ];
    const b = [0.9, 0.0, b3];
    return { A, b, rows: A, cols: colsOf3(A), tendaMode };
  }
  const A = [
    [1, 0.6, 0.7],
    [-1, -0.6, 0.7],
    [0, alpha, 1.0],
  ];
  const b = [0.9, 0.9, b3];
  return { A, b, rows: A, cols: colsOf3(A), tendaMode };
}

/**
 * Risolve A x = b e classifica secondo Rouché–Capelli:
 *   "unique" | "line" | "plane" | "tenda" | "impossible"
 */
export function solveSystem3(A, b, tol = 2e-2) {
  const sv = svd3(A, tol);
  const rankA = sv.rank;
  const rankAb = augmentedRank3x4(A, b, tol);
  const invA = rankA === 3 ? inv3(A) : null;
  const x = invA ? matVec3(invA, b) : null;

  let status = "impossible";
  if (rankA === 3) {
    status = "unique";
  } else if (rankA === 2 && rankAb === 2) {
    status = "line";
  } else if (rankA === 2 && rankAb === 3) {
    // Controlla se i 3 piani sono a due a due incidenti (prisma triangolare = Tenda Canadese)
    const pairs = [
      norm3(cross3(A[0], A[1])),
      norm3(cross3(A[0], A[2])),
      norm3(cross3(A[1], A[2])),
    ];
    status = pairs.every((p) => p > 0.05) ? "tenda" : "impossible";
  } else if (rankA === 1 && rankAb === 1) {
    status = "plane";
  }

  // Retta particolare per rango 2 compatibile (minima norma tramite pseudoinversa su 2 righe indipendenti)
  let linePoint = null;
  if (status === "line") {
    linePoint = solveTwoPlanesPoint(A[0], b[0], A[1], b[1]) || solveTwoPlanesPoint(A[0], b[0], A[2], b[2]);
  }

  return {
    det: sv.det,
    sigma: sv.sigma,
    rankA,
    rankAb,
    consistent: rankA === rankAb,
    status,
    x,
    nullDir: sv.nullVector,
    linePoint,
  };
}

/**
 * Calcola un punto sulla retta intersezione di due piani n₁·x = b₁, n₂·x = b₂ (soluzione di norma minima).
 */
export function solveTwoPlanesPoint(n1, b1, n2, b2) {
  const g11 = dot3(n1, n1);
  const g12 = dot3(n1, n2);
  const g22 = dot3(n2, n2);
  const det = g11 * g22 - g12 * g12;
  if (Math.abs(det) < 1e-8) return null;
  const c1 = (b1 * g22 - b2 * g12) / det;
  const c2 = (g11 * b2 - g12 * b1) / det;
  return [
    c1 * n1[0] + c2 * n2[0],
    c1 * n1[1] + c2 * n2[1],
    c1 * n1[2] + c2 * n2[2],
  ];
}

/**
 * Intersezione di due piani n₁·x = b₁ e n₂·x = b₂ ritagliata nel cubo [−L, L]³.
 * Restituisce [pA, pB] oppure null se i piani sono paralleli o fuori dal cubo.
 */
export function clipPlaneIntersectionToBox(n1, b1, n2, b2, L = 2.2) {
  const d = cross3(n1, n2);
  const dn = norm3(d);
  if (dn < 1e-5) return null;
  const dir = [d[0] / dn, d[1] / dn, d[2] / dn];
  const p0 = solveTwoPlanesPoint(n1, b1, n2, b2);
  if (!p0) return null;

  // Ritaglio di Liang–Barsky sul cubo [−L, L]³
  let tMin = -Infinity;
  let tMax = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dir[i]) < 1e-9) {
      if (p0[i] < -L || p0[i] > L) return null;
    } else {
      let t1 = (-L - p0[i]) / dir[i];
      let t2 = (L - p0[i]) / dir[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return [
    [p0[0] + tMin * dir[0], p0[1] + tMin * dir[1], p0[2] + tMin * dir[2]],
    [p0[0] + tMax * dir[0], p0[1] + tMax * dir[1], p0[2] + tMax * dir[2]],
  ];
}

/**
 * Ritaglia un piano n·x = b sul cubo [−L, L]³ restituendo i vertici del poligono convesso ordinati.
 */
export function clipPlaneToBox(n, b, L = 2.2) {
  const nn = norm3(n);
  if (nn < 1e-8) return [];
  const u = [n[0] / nn, n[1] / nn, n[2] / nn];
  const d = b / nn;

  // I 12 spigoli del cubo [−L, L]³
  const corners = [];
  for (const sx of [-L, L]) {
    for (const sy of [-L, L]) {
      for (const sz of [-L, L]) corners.push([sx, sy, sz]);
    }
  }
  const edges = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const pts = [];
  for (const [i, j] of edges) {
    const a = corners[i];
    const c = corners[j];
    const fa = dot3(u, a) - d;
    const fc = dot3(u, c) - d;
    if (Math.abs(fa) < 1e-8) pts.push(a);
    else if (Math.abs(fc) < 1e-8) pts.push(c);
    else if (fa * fc < 0) {
      const t = fa / (fa - fc);
      pts.push([
        a[0] + t * (c[0] - a[0]),
        a[1] + t * (c[1] - a[1]),
        a[2] + t * (c[2] - a[2]),
      ]);
    }
  }

  // Deduplica i vertici vicini
  const uniq = [];
  for (const p of pts) {
    if (!uniq.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-4)) {
      uniq.push(p);
    }
  }
  if (uniq.length < 3) return [];

  // Ordina angolarmente nel piano attorno al baricentro
  const cen = [0, 0, 0];
  for (const p of uniq) {
    cen[0] += p[0];
    cen[1] += p[1];
    cen[2] += p[2];
  }
  cen[0] /= uniq.length;
  cen[1] /= uniq.length;
  cen[2] /= uniq.length;

  const ref = Math.abs(u[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const t1 = unit3(cross3(u, ref));
  const t2 = cross3(u, t1);

  uniq.sort((p, q) => {
    const dp = [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]];
    const dq = [q[0] - cen[0], q[1] - cen[1], q[2] - cen[2]];
    return Math.atan2(dot3(dp, t2), dot3(dp, t1)) - Math.atan2(dot3(dq, t2), dot3(dq, t1));
  });
  return uniq;
}

// ============================================================================
// 6. CACCIA AGLI AUTOVETTORI (EIGEN-PROBE 3×3)
// ============================================================================

// Base ortonormale razionale esatta Q (det Q = +1) e autovalori distinti (uno negativo!)
const EIGEN_Q = [
  [2 / 3, -2 / 3, 1 / 3],
  [2 / 3, 1 / 3, -2 / 3],
  [1 / 3, 2 / 3, 2 / 3],
];
export const EIGEN_VALUES = [1.8, 0.8, -0.7];
export const EIGEN_VECTORS = colsOf3(EIGEN_Q);
export const EIGEN_MATRIX = mul3(
  EIGEN_Q,
  mul3(
    [
      [EIGEN_VALUES[0], 0, 0],
      [0, EIGEN_VALUES[1], 0],
      [0, 0, EIGEN_VALUES[2]],
    ],
    transpose3(EIGEN_Q)
  )
);

/**
 * Converte azimut φ e elevazione ψ (in gradi) in un vettore unitario 3D.
 */
export function dirFromAngles(phiDeg, psiDeg) {
  const phi = (phiDeg * Math.PI) / 180;
  const psi = (psiDeg * Math.PI) / 180;
  const cp = Math.cos(psi);
  return [cp * Math.cos(phi), cp * Math.sin(phi), Math.sin(psi)];
}

/**
 * Converte un vettore 3D non nullo in (phiDeg, psiDeg).
 */
export function anglesFromDir(v) {
  const u = unit3(v);
  const psi = (Math.asin(Math.max(-1, Math.min(1, u[2]))) * 180) / Math.PI;
  const phi = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
  return { phi, psi };
}

/**
 * Valuta la sonda v contro l'operatore fisso EIGEN_MATRIX:
 *   w = A v, quoziente di Rayleigh ρ = v · w, allineamento |v · ŵ|, errore angolare in gradi.
 * Aggancia (locked) quando l'errore scende sotto 4° (alone vicino sotto 6°).
 */
export function evalEigenProbe(phiDeg, psiDeg, A = EIGEN_MATRIX) {
  const v = dirFromAngles(phiDeg, psiDeg);
  return evalEigenVector(v, A);
}

export function evalEigenVector(vRaw, A = EIGEN_MATRIX) {
  const v = unit3(vRaw);
  const w = matVec3(A, v);
  const wNorm = norm3(w);
  const rayleigh = dot3(v, w);
  const alignment = wNorm > EPS ? Math.min(1, Math.abs(rayleigh) / wNorm) : 0;
  const angleDeg = (Math.acos(alignment) * 180) / Math.PI;
  const nearLock = angleDeg <= 6.0;
  const locked = angleDeg <= 4.0;
  const antiparallel = rayleigh < 0;

  // Identifica quale delle 3 autodirezioni è più vicina
  let matchedIndex = -1;
  if (locked) {
    let bestDot = 0;
    for (let i = 0; i < EIGEN_VECTORS.length; i++) {
      const d = Math.abs(dot3(v, EIGEN_VECTORS[i]));
      if (d > bestDot) {
        bestDot = d;
        matchedIndex = i;
      }
    }
  }

  return {
    v,
    w,
    wNorm,
    rayleigh,
    alignment,
    angleDeg,
    nearLock,
    locked,
    antiparallel,
    matchedIndex,
    invariants: {
      trace: A[0][0] + A[1][1] + A[2][2],
      det: det3(A),
      eigenvalues: EIGEN_VALUES,
    },
  };
}

// ============================================================================
// 7. FORMATTAZIONE COMPATTE DI EQUAZIONI PASSIVE (per UI 2D e XRWindow)
// ============================================================================

function fmtSigned(val, fmt, first = false) {
  const a = Math.abs(val);
  const num = fmt(a);
  if (first) return val < 0 ? `−${num}` : num;
  return val < 0 ? ` − ${num}` : ` + ${num}`;
}

export function formatParabolaEq(res, fmt = (x) => x.toFixed(2)) {
  if (res.isExplicit) {
    const { a, h, k } = res.explicit;
    const aStr = Math.abs(a - 1) < 0.01 ? "" : Math.abs(a + 1) < 0.01 ? "−" : fmt(a) + "·";
    let uPart = "u";
    if (Math.abs(h) >= 0.01) {
      uPart = `(u${h > 0 ? " − " : " + "}${fmt(Math.abs(h))})`;
    }
    const kPart = Math.abs(k) >= 0.01 ? `${k > 0 ? " + " : " − "}${fmt(Math.abs(k))}` : "";
    return `v = ${aStr}${uPart}²${kPart}`;
  }
  return formatConicEq(res, fmt);
}

export function formatSineEq(res, fmt = (x) => x.toFixed(2)) {
  if (res.isExplicit) {
    const { A, omega, phi, d } = res.explicit;
    const aStr = Math.abs(A - 1) < 0.01 ? "" : Math.abs(A + 1) < 0.01 ? "−" : fmt(A) + "·";
    const wStr = Math.abs(omega - 1) < 0.01 ? "" : Math.abs(omega + 1) < 0.01 ? "−" : fmt(omega);
    const phiPart = Math.abs(phi) >= 0.01 ? `${phi > 0 ? " + " : " − "}${fmt(Math.abs(phi))}` : "";
    const dPart = Math.abs(d) >= 0.01 ? `${d > 0 ? " + " : " − "}${fmt(Math.abs(d))}` : "";
    return `v = ${aStr}sin(${wStr}u${phiPart})${dPart}`;
  }
  return "x(u,v) = oₓ + m₁₁u + m₁₂v";
}

export function formatConicEq(res, fmt = (x) => x.toFixed(2)) {
  const terms = [
    [res.A, "u²"],
    [res.B, "uv"],
    [res.C, "v²"],
    [res.D, "u"],
    [res.E, "v"],
  ];
  let lhs = "";
  for (const [coef, sym] of terms) {
    if (Math.abs(coef) < 0.02) continue;
    lhs += fmtSigned(coef, fmt, lhs === "") + sym;
  }
  if (!lhs) lhs = "0";
  const rhs = -res.F;
  return `${lhs} = ${fmt(rhs)}`;
}
