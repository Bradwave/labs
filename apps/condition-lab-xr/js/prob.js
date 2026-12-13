// Condition Lab XR · prob.js
// Modulo matematico puro (nessun DOM, nessun Three.js): probabilità congiunta 2D/3D, teorema di Bayes,
// indipendenza vs incompatibilità, paradosso di Simpson, geometria elastica di condizionamento e particelle (frequenze naturali).

const EPS = 1e-9;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
const safeDiv = (num, den, fallback = 0) => (Math.abs(den) > EPS ? num / den : fallback);

/**
 * I 6 esempi predefiniti di Condition Lab XR (L'Universo Elastico).
 * Ogni preset definisce modalità ("2d" | "3d"), parametri iniziali e stato di condizionamento/zSquash consigliato.
 */
export const PRESETS = [
  {
    id: "bayes",
    mode: "2d",
    pA: 0.1,
    pB_given_A: 0.9,
    pB_given_nA: 0.1,
    defaultCond: "omega",
    targetCond: "givenB",
  },
  {
    id: "bayes1",
    mode: "2d",
    pA: 0.01,
    pB_given_A: 0.95,
    pB_given_nA: 0.05,
    defaultCond: "omega",
    targetCond: "givenB",
  },
  {
    id: "indep",
    mode: "2d",
    pA: 0.4,
    pB_given_A: 0.5,
    pB_given_nA: 0.5,
    defaultCond: "omega",
    targetCond: "givenB",
  },
  {
    id: "disjoint",
    mode: "2d",
    pA: 0.35,
    pB_given_A: 0.0,
    pB_given_nA: 0.55,
    defaultCond: "omega",
    targetCond: "givenA",
  },
  {
    id: "simpson",
    mode: "3d",
    pC: 0.5,
    pA_C: 0.2,
    pB_AC: 0.93,
    pB_nAC: 0.87,
    pA_nC: 0.8,
    pB_AnC: 0.73,
    pB_nAnC: 0.69,
    defaultCond: "omega",
    targetCond: "givenC",
  },
  {
    id: "bernstein",
    mode: "3d",
    pC: 0.5,
    pA_C: 0.5,
    pB_AC: 0.0,
    pB_nAC: 1.0,
    pA_nC: 0.5,
    pB_AnC: 1.0,
    pB_nAnC: 0.0,
    defaultCond: "omega",
    targetCond: "givenC",
  },
];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || PRESETS[0];
}

/**
 * Crea lo stato parametrico mutabile a partire da un preset (copia pulita).
 */
export function paramsFromPreset(id) {
  const p = getPreset(id);
  if (p.mode === "3d") {
    return {
      mode: "3d",
      pC: p.pC,
      pA_C: p.pA_C,
      pB_AC: p.pB_AC,
      pB_nAC: p.pB_nAC,
      pA_nC: p.pA_nC,
      pB_AnC: p.pB_AnC,
      pB_nAnC: p.pB_nAnC,
    };
  }
  return {
    mode: "2d",
    pA: p.pA,
    pB_given_A: p.pB_given_A,
    pB_given_nA: p.pB_given_nA,
  };
}

/**
 * Valuta un modello probabilistico discreto (2 eventi A, B oppure 3 eventi stratificati A, B, C).
 * Restituisce tutte le probabilità elementari (somma = 1), marginali, condizionate, Bayes,
 * indipendenza/incompatibilità, paradosso di Simpson e indipendenza a coppie (Bernstein).
 */
export function evaluateModel(input) {
  const mode = input.mode === "3d" ? "3d" : "2d";

  if (mode === "2d") {
    const pA = clamp(Number(input.pA ?? 0.5), 0, 1);
    const p_nA = 1 - pA;
    const pB_given_A = clamp(Number(input.pB_given_A ?? 0.5), 0, 1);
    const pB_given_nA = clamp(Number(input.pB_given_nA ?? 0.5), 0, 1);

    const pAB = pA * pB_given_A;
    const pAnB = pA * (1 - pB_given_A);
    const pnAB = p_nA * pB_given_nA;
    const pnAnB = p_nA * (1 - pB_given_nA);

    const pB = pAB + pnAB;
    const p_nB = pAnB + pnAnB;
    const pA_given_B = safeDiv(pAB, pB, 0);
    const pA_given_nB = safeDiv(pAnB, p_nB, 0);

    const indepDelta = pAB - pA * pB;
    const stepHeight = pB_given_A - pB_given_nA;
    const isIndependent = Math.abs(indepDelta) < 1e-3;
    const isDisjoint = pAB < 1e-4 && pA > 1e-4 && pB > 1e-4;

    const cells = [
      { key: "AB", label: "A∩B", prob: pAB, inA: true, inB: true, inC: null },
      { key: "AnB", label: "A∩¬B", prob: pAnB, inA: true, inB: false, inC: null },
      { key: "nAB", label: "¬A∩B", prob: pnAB, inA: false, inB: true, inC: null },
      { key: "nAnB", label: "¬A∩¬B", prob: pnAnB, inA: false, inB: false, inC: null },
    ];

    const model = {
      mode: "2d",
      pA,
      p_nA,
      pB,
      p_nB,
      pC: 1,
      p_nC: 0,
      pAB,
      pAnB,
      pnAB,
      pnAnB,
      pB_given_A,
      pB_given_nA,
      pA_given_B,
      pA_given_nB,
      pB_given_A_C: pB_given_A,
      pB_given_nA_C: pB_given_nA,
      pB_given_A_nC: pB_given_A,
      pB_given_nA_nC: pB_given_nA,
      pA_C: pA,
      pA_nC: pA,
      indepDelta,
      stepHeight,
      isIndependent,
      isDisjoint,
      pairwiseIndep: isIndependent,
      mutualIndep: isIndependent,
      isPairwiseNotMutual: false,
      cells,
    };
    model.simpson = checkSimpson(model);
    return model;
  }

  // Modalità 3D stratificata (A, B, C)
  const pC = clamp(Number(input.pC ?? 0.5), 0, 1);
  const p_nC = 1 - pC;
  const pA_C = clamp(Number(input.pA_C ?? 0.5), 0, 1);
  const pB_AC = clamp(Number(input.pB_AC ?? 0.5), 0, 1);
  const pB_nAC = clamp(Number(input.pB_nAC ?? 0.5), 0, 1);
  const pA_nC = clamp(Number(input.pA_nC ?? 0.5), 0, 1);
  const pB_AnC = clamp(Number(input.pB_AnC ?? 0.5), 0, 1);
  const pB_nAnC = clamp(Number(input.pB_nAnC ?? 0.5), 0, 1);

  // 8 celle elementari (somma esatta = 1)
  const pABC = pC * pA_C * pB_AC;
  const pAnBC = pC * pA_C * (1 - pB_AC);
  const pnABC = pC * (1 - pA_C) * pB_nAC;
  const pnAnBC = pC * (1 - pA_C) * (1 - pB_nAC);

  const pABnC = p_nC * pA_nC * pB_AnC;
  const pAnBnC = p_nC * pA_nC * (1 - pB_AnC);
  const pnABnC = p_nC * (1 - pA_nC) * pB_nAnC;
  const pnAnBnC = p_nC * (1 - pA_nC) * (1 - pB_nAnC);

  // Aggregati su C (marginalizzando z)
  const pAB = pABC + pABnC;
  const pAnB = pAnBC + pAnBnC;
  const pnAB = pnABC + pnABnC;
  const pnAnB = pnAnBC + pnAnBnC;

  const pA = pAB + pAnB;
  const p_nA = pnAB + pnAnB;
  const pB = pAB + pnAB;
  const p_nB = pAnB + pnAnB;

  const pAC = pABC + pAnBC;
  const pBC = pABC + pnABC;

  const pB_given_A = safeDiv(pAB, pA, 0);
  const pB_given_nA = safeDiv(pnAB, p_nA, 0);
  const pA_given_B = safeDiv(pAB, pB, 0);
  const pA_given_nB = safeDiv(pAnB, p_nB, 0);

  const indepDelta = pAB - pA * pB;
  const stepHeight = pB_given_A - pB_given_nA;
  const isIndependent = Math.abs(indepDelta) < 1e-3;
  const isDisjoint = pAB < 1e-4 && pA > 1e-4 && pB > 1e-4;

  // Indipendenza a coppie vs mutua (esempio di Bernstein)
  const pairwiseIndep =
    Math.abs(pAB - pA * pB) < 1e-3 &&
    Math.abs(pAC - pA * pC) < 1e-3 &&
    Math.abs(pBC - pB * pC) < 1e-3;
  const mutualIndep = pairwiseIndep && Math.abs(pABC - pA * pB * pC) < 1e-3;
  const isPairwiseNotMutual = pairwiseIndep && !mutualIndep;

  const cells = [
    { key: "ABC", label: "A∩B∩C", prob: pABC, inA: true, inB: true, inC: true },
    { key: "AnBC", label: "A∩¬B∩C", prob: pAnBC, inA: true, inB: false, inC: true },
    { key: "nABC", label: "¬A∩B∩C", prob: pnABC, inA: false, inB: true, inC: true },
    { key: "nAnBC", label: "¬A∩¬B∩C", prob: pnAnBC, inA: false, inB: false, inC: true },
    { key: "ABnC", label: "A∩B∩¬C", prob: pABnC, inA: true, inB: true, inC: false },
    { key: "AnBnC", label: "A∩¬B∩¬C", prob: pAnBnC, inA: true, inB: false, inC: false },
    { key: "nABnC", label: "¬A∩B∩¬C", prob: pnABnC, inA: false, inB: true, inC: false },
    { key: "nAnBnC", label: "¬A∩¬B∩¬C", prob: pnAnBnC, inA: false, inB: false, inC: false },
  ];

  const model = {
    mode: "3d",
    pA,
    p_nA,
    pB,
    p_nB,
    pC,
    p_nC,
    pAB,
    pAnB,
    pnAB,
    pnAnB,
    pABC,
    pAnBC,
    pnABC,
    pnAnBC,
    pABnC,
    pAnBnC,
    pnABnC,
    pnAnBnC,
    pAC,
    pBC,
    pB_given_A,
    pB_given_nA,
    pA_given_B,
    pA_given_nB,
    pA_C,
    pA_nC,
    pB_given_A_C: pB_AC,
    pB_given_nA_C: pB_nAC,
    pB_given_A_nC: pB_AnC,
    pB_given_nA_nC: pB_nAnC,
    indepDelta,
    stepHeight,
    isIndependent,
    isDisjoint,
    pairwiseIndep,
    mutualIndep,
    isPairwiseNotMutual,
    cells,
  };
  model.simpson = checkSimpson(model);
  return model;
}

/**
 * Rileva il paradosso di Simpson in un modello 3D:
 * accade quando in entrambi gli strati C e ¬C il segno di P(B|A,·) − P(B|¬A,·)
 * è lo stesso (strettamente positivo o negativo), ma nell'aggregato il segno si inverte.
 */
export function checkSimpson(model) {
  if (!model || model.mode !== "3d" || model.pC <= 1e-4 || model.p_nC <= 1e-4) {
    return {
      isSimpson: false,
      directionC: 0,
      directionNC: 0,
      directionAgg: Math.sign(model ? model.stepHeight : 0),
      diffC: 0,
      diffNC: 0,
      diffAgg: model ? model.stepHeight : 0,
    };
  }
  const diffC = model.pB_given_A_C - model.pB_given_nA_C;
  const diffNC = model.pB_given_A_nC - model.pB_given_nA_nC;
  const diffAgg = model.pB_given_A - model.pB_given_nA;
  const thr = 1e-4;
  const sgn = (x) => (x > thr ? 1 : x < -thr ? -1 : 0);
  const directionC = sgn(diffC);
  const directionNC = sgn(diffNC);
  const directionAgg = sgn(diffAgg);
  const isSimpson = directionC !== 0 && directionC === directionNC && directionAgg !== 0 && directionAgg === -directionC;
  return { isSimpson, directionC, directionNC, directionAgg, diffC, diffNC, diffAgg };
}

/**
 * Applica una modifica interattiva (da slider o maniglia) a `params` sia in 2D sia in 3D.
 * In 3D, se condMode è 'givenC' o 'givenNC' modifica lo strato attivo; altrimenti trasla entrambi
 * gli strati preservando la struttura stratificata.
 */
export function editParams(params, key, value, condMode = "omega") {
  const next = { ...params };
  const v = clamp(value, 0, 1);
  if (next.mode !== "3d") {
    if (key === "pA") next.pA = clamp(v, 0.01, 0.99);
    else if (key === "pB_given_A") next.pB_given_A = v;
    else if (key === "pB_given_nA") next.pB_given_nA = v;
    return next;
  }
  if (key === "pC") {
    next.pC = clamp(v, 0.05, 0.95);
    return next;
  }
  if (condMode === "givenC") {
    if (key === "pA") next.pA_C = clamp(v, 0.01, 0.99);
    else if (key === "pB_given_A") next.pB_AC = v;
    else if (key === "pB_given_nA") next.pB_nAC = v;
    return next;
  }
  if (condMode === "givenNC") {
    if (key === "pA") next.pA_nC = clamp(v, 0.01, 0.99);
    else if (key === "pB_given_A") next.pB_AnC = v;
    else if (key === "pB_given_nA") next.pB_nAnC = v;
    return next;
  }
  // Modalità aggregata/omega in 3D: sposta entrambi gli strati dello stesso scarto
  const cur = evaluateModel(next);
  if (key === "pA") {
    const d = clamp(v, 0.02, 0.98) - cur.pA;
    next.pA_C = clamp(next.pA_C + d, 0.01, 0.99);
    next.pA_nC = clamp(next.pA_nC + d, 0.01, 0.99);
  } else if (key === "pB_given_A") {
    const d = v - cur.pB_given_A;
    next.pB_AC = clamp(next.pB_AC + d, 0, 1);
    next.pB_AnC = clamp(next.pB_AnC + d, 0, 1);
  } else if (key === "pB_given_nA") {
    const d = v - cur.pB_given_nA;
    next.pB_nAC = clamp(next.pB_nAC + d, 0, 1);
    next.pB_nAnC = clamp(next.pB_nAnC + d, 0, 1);
  }
  return next;
}

/**
 * Calcola il rettangolo/parallelepipedo [x0,x1] × [y0,y1] × [z0,z1] per ogni cella
 * in uno stato puro (omega o condizionato), per un dato valore di zSquash ∈ [0, 1].
 */
function rawBoxes(model, condMode, zSquash) {
  const m = model;
  const sq = m.mode === "3d" ? clamp(zSquash, 0, 1) : 0;

  if (m.mode === "2d") {
    const pA = m.pA;
    const hA = m.pB_given_A;
    const hnA = m.pB_given_nA;
    const pA_B = m.pA_given_B;

    if (condMode === "givenA") {
      const ok = m.pA > EPS;
      return {
        AB: { x0: 0, x1: ok ? 1 : 0, y0: 0, y1: ok ? hA : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? hA : 0 },
        AnB: { x0: 0, x1: ok ? 1 : 0, y0: ok ? hA : 0, y1: ok ? 1 : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? 1 - hA : 0 },
        nAB: { x0: 1, x1: 1, y0: 0, y1: hnA, z0: 0, z1: 1, keep: false, condProb: 0 },
        nAnB: { x0: 1, x1: 1, y0: hnA, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
      };
    }
    if (condMode === "givenB") {
      const ok = m.pB > EPS;
      return {
        AB: { x0: 0, x1: ok ? pA_B : 0, y0: 0, y1: ok ? 1 : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? pA_B : 0 },
        nAB: { x0: ok ? pA_B : 0, x1: ok ? 1 : 0, y0: 0, y1: ok ? 1 : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? 1 - pA_B : 0 },
        AnB: { x0: 0, x1: pA_B, y0: 1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
        nAnB: { x0: pA_B, x1: 1, y0: 1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
      };
    }
    // omega
    return {
      AB: { x0: 0, x1: pA, y0: 0, y1: hA, z0: 0, z1: 1, keep: true, condProb: m.pAB },
      AnB: { x0: 0, x1: pA, y0: hA, y1: 1, z0: 0, z1: 1, keep: true, condProb: m.pAnB },
      nAB: { x0: pA, x1: 1, y0: 0, y1: hnA, z0: 0, z1: 1, keep: true, condProb: m.pnAB },
      nAnB: { x0: pA, x1: 1, y0: hnA, y1: 1, z0: 0, z1: 1, keep: true, condProb: m.pnAnB },
    };
  }

  // Modalità 3D: calcoliamo il layout stratificato (sq = 0) e quello compattato/aggregato (sq = 1),
  // poi interpoliamo linearmente gli estremi con sq.
  const stratified = rawBoxes3DStratified(m, condMode);
  if (sq <= EPS) return stratified;
  // Quando si condiziona su C o ¬C uno strato è già eliminato: il compattamento z non cambia la vista.
  if (condMode === "givenC" || condMode === "givenNC") return stratified;
  const squashed = rawBoxes3DSquashed(m, condMode);
  if (sq >= 1 - EPS) return squashed;

  const out = {};
  for (const k of Object.keys(stratified)) {
    const a = stratified[k];
    const b = squashed[k];
    out[k] = {
      x0: lerp(a.x0, b.x0, sq),
      x1: lerp(a.x1, b.x1, sq),
      y0: lerp(a.y0, b.y0, sq),
      y1: lerp(a.y1, b.y1, sq),
      z0: lerp(a.z0, b.z0, sq),
      z1: lerp(a.z1, b.z1, sq),
      keep: a.keep,
      condProb: a.condProb,
    };
  }
  return out;
}

function rawBoxes3DStratified(m, condMode) {
  const zC = m.pC;
  const wAC = m.pA_C;
  const wAnC = m.pA_nC;
  const hBAC = m.pB_given_A_C;
  const hBnAC = m.pB_given_nA_C;
  const hBAnC = m.pB_given_A_nC;
  const hBnAnC = m.pB_given_nA_nC;

  if (condMode === "givenC") {
    const ok = m.pC > EPS;
    return {
      ABC: { x0: 0, x1: wAC, y0: 0, y1: hBAC, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pABC, m.pC) : 0 },
      AnBC: { x0: 0, x1: wAC, y0: hBAC, y1: 1, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pAnBC, m.pC) : 0 },
      nABC: { x0: wAC, x1: 1, y0: 0, y1: hBnAC, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pnABC, m.pC) : 0 },
      nAnBC: { x0: wAC, x1: 1, y0: hBnAC, y1: 1, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pnAnBC, m.pC) : 0 },
      ABnC: { x0: 0, x1: wAnC, y0: 0, y1: hBAnC, z0: 1, z1: 1, keep: false, condProb: 0 },
      AnBnC: { x0: 0, x1: wAnC, y0: hBAnC, y1: 1, z0: 1, z1: 1, keep: false, condProb: 0 },
      nABnC: { x0: wAnC, x1: 1, y0: 0, y1: hBnAnC, z0: 1, z1: 1, keep: false, condProb: 0 },
      nAnBnC: { x0: wAnC, x1: 1, y0: hBnAnC, y1: 1, z0: 1, z1: 1, keep: false, condProb: 0 },
    };
  }
  if (condMode === "givenNC") {
    const ok = m.p_nC > EPS;
    return {
      ABC: { x0: 0, x1: wAC, y0: 0, y1: hBAC, z0: 0, z1: 0, keep: false, condProb: 0 },
      AnBC: { x0: 0, x1: wAC, y0: hBAC, y1: 1, z0: 0, z1: 0, keep: false, condProb: 0 },
      nABC: { x0: wAC, x1: 1, y0: 0, y1: hBnAC, z0: 0, z1: 0, keep: false, condProb: 0 },
      nAnBC: { x0: wAC, x1: 1, y0: hBnAC, y1: 1, z0: 0, z1: 0, keep: false, condProb: 0 },
      ABnC: { x0: 0, x1: wAnC, y0: 0, y1: hBAnC, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pABnC, m.p_nC) : 0 },
      AnBnC: { x0: 0, x1: wAnC, y0: hBAnC, y1: 1, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pAnBnC, m.p_nC) : 0 },
      nABnC: { x0: wAnC, x1: 1, y0: 0, y1: hBnAnC, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pnABnC, m.p_nC) : 0 },
      nAnBnC: { x0: wAnC, x1: 1, y0: hBnAnC, y1: 1, z0: 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pnAnBnC, m.p_nC) : 0 },
    };
  }
  if (condMode === "givenA") {
    const ok = m.pA > EPS;
    const pC_A = safeDiv(m.pABC + m.pAnBC, m.pA, 0.5);
    return {
      ABC: { x0: 0, x1: ok ? 1 : 0, y0: 0, y1: hBAC, z0: 0, z1: ok ? pC_A : 0, keep: ok, condProb: ok ? safeDiv(m.pABC, m.pA) : 0 },
      AnBC: { x0: 0, x1: ok ? 1 : 0, y0: hBAC, y1: 1, z0: 0, z1: ok ? pC_A : 0, keep: ok, condProb: ok ? safeDiv(m.pAnBC, m.pA) : 0 },
      nABC: { x0: 1, x1: 1, y0: 0, y1: hBnAC, z0: 0, z1: pC_A, keep: false, condProb: 0 },
      nAnBC: { x0: 1, x1: 1, y0: hBnAC, y1: 1, z0: 0, z1: pC_A, keep: false, condProb: 0 },
      ABnC: { x0: 0, x1: ok ? 1 : 0, y0: 0, y1: hBAnC, z0: ok ? pC_A : 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pABnC, m.pA) : 0 },
      AnBnC: { x0: 0, x1: ok ? 1 : 0, y0: hBAnC, y1: 1, z0: ok ? pC_A : 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pAnBnC, m.pA) : 0 },
      nABnC: { x0: 1, x1: 1, y0: 0, y1: hBnAnC, z0: pC_A, z1: 1, keep: false, condProb: 0 },
      nAnBnC: { x0: 1, x1: 1, y0: hBnAnC, y1: 1, z0: pC_A, z1: 1, keep: false, condProb: 0 },
    };
  }
  if (condMode === "givenB") {
    const ok = m.pB > EPS;
    const pBC = m.pABC + m.pnABC;
    const pBnC = m.pABnC + m.pnABnC;
    const pC_B = safeDiv(pBC, m.pB, 0.5);
    const pA_BC = safeDiv(m.pABC, pBC, 0.5);
    const pA_BnC = safeDiv(m.pABnC, pBnC, 0.5);
    return {
      ABC: { x0: 0, x1: ok ? pA_BC : 0, y0: 0, y1: ok ? 1 : 0, z0: 0, z1: ok ? pC_B : 0, keep: ok, condProb: ok ? safeDiv(m.pABC, m.pB) : 0 },
      nABC: { x0: ok ? pA_BC : 0, x1: ok ? 1 : 0, y0: 0, y1: ok ? 1 : 0, z0: 0, z1: ok ? pC_B : 0, keep: ok, condProb: ok ? safeDiv(m.pnABC, m.pB) : 0 },
      AnBC: { x0: 0, x1: pA_BC, y0: 1, y1: 1, z0: 0, z1: pC_B, keep: false, condProb: 0 },
      nAnBC: { x0: pA_BC, x1: 1, y0: 1, y1: 1, z0: 0, z1: pC_B, keep: false, condProb: 0 },
      ABnC: { x0: 0, x1: ok ? pA_BnC : 0, y0: 0, y1: ok ? 1 : 0, z0: ok ? pC_B : 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pABnC, m.pB) : 0 },
      nABnC: { x0: ok ? pA_BnC : 0, x1: ok ? 1 : 0, y0: 0, y1: ok ? 1 : 0, z0: ok ? pC_B : 0, z1: ok ? 1 : 0, keep: ok, condProb: ok ? safeDiv(m.pnABnC, m.pB) : 0 },
      AnBnC: { x0: 0, x1: pA_BnC, y0: 1, y1: 1, z0: pC_B, z1: 1, keep: false, condProb: 0 },
      nAnBnC: { x0: pA_BnC, x1: 1, y0: 1, y1: 1, z0: pC_B, z1: 1, keep: false, condProb: 0 },
    };
  }
  // omega
  return {
    ABC: { x0: 0, x1: wAC, y0: 0, y1: hBAC, z0: 0, z1: zC, keep: true, condProb: m.pABC },
    AnBC: { x0: 0, x1: wAC, y0: hBAC, y1: 1, z0: 0, z1: zC, keep: true, condProb: m.pAnBC },
    nABC: { x0: wAC, x1: 1, y0: 0, y1: hBnAC, z0: 0, z1: zC, keep: true, condProb: m.pnABC },
    nAnBC: { x0: wAC, x1: 1, y0: hBnAC, y1: 1, z0: 0, z1: zC, keep: true, condProb: m.pnAnBC },
    ABnC: { x0: 0, x1: wAnC, y0: 0, y1: hBAnC, z0: zC, z1: 1, keep: true, condProb: m.pABnC },
    AnBnC: { x0: 0, x1: wAnC, y0: hBAnC, y1: 1, z0: zC, z1: 1, keep: true, condProb: m.pAnBnC },
    nABnC: { x0: wAnC, x1: 1, y0: 0, y1: hBnAnC, z0: zC, z1: 1, keep: true, condProb: m.pnABnC },
    nAnBnC: { x0: wAnC, x1: 1, y0: hBnAnC, y1: 1, z0: zC, z1: 1, keep: true, condProb: m.pnAnBnC },
  };
}

/**
 * Layout 3D completamente compattato lungo z (zSquash = 1):
 * gli strati C e ¬C si impilano verticalmente nelle colonne aggregate A e ¬A
 * conservando esattamente il volume (= probabilità) di ogni singola cella!
 */
function rawBoxes3DSquashed(m, condMode) {
  const pA = m.pA;
  const p_nA = m.p_nA;

  // Altezze impilate per colonna A: B = [0, hA1] (C) + [hA1, hA] (¬C); ¬B = [hA, hA + hAn1] (C) + [hA + hAn1, 1] (¬C)
  const hA1 = safeDiv(m.pABC, pA, 0);
  const hA = m.pB_given_A;
  const hAn1 = safeDiv(m.pAnBC, pA, 0);

  const hnA1 = safeDiv(m.pnABC, p_nA, 0);
  const hnA = m.pB_given_nA;
  const hnAn1 = safeDiv(m.pnAnBC, p_nA, 0);

  if (condMode === "givenA") {
    const ok = pA > EPS;
    return {
      ABC: { x0: 0, x1: ok ? 1 : 0, y0: 0, y1: hA1, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pABC, pA) : 0 },
      ABnC: { x0: 0, x1: ok ? 1 : 0, y0: hA1, y1: hA, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pABnC, pA) : 0 },
      AnBC: { x0: 0, x1: ok ? 1 : 0, y0: hA, y1: hA + hAn1, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pAnBC, pA) : 0 },
      AnBnC: { x0: 0, x1: ok ? 1 : 0, y0: hA + hAn1, y1: 1, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pAnBnC, pA) : 0 },
      nABC: { x0: 1, x1: 1, y0: 0, y1: hnA1, z0: 0, z1: 1, keep: false, condProb: 0 },
      nABnC: { x0: 1, x1: 1, y0: hnA1, y1: hnA, z0: 0, z1: 1, keep: false, condProb: 0 },
      nAnBC: { x0: 1, x1: 1, y0: hnA, y1: hnA + hnAn1, z0: 0, z1: 1, keep: false, condProb: 0 },
      nAnBnC: { x0: 1, x1: 1, y0: hnA + hnAn1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
    };
  }
  if (condMode === "givenB") {
    const ok = m.pB > EPS;
    const pA_B = m.pA_given_B;
    const yAC = safeDiv(m.pABC, m.pAB, 0.5);
    const ynAC = safeDiv(m.pnABC, m.pnAB, 0.5);
    return {
      ABC: { x0: 0, x1: ok ? pA_B : 0, y0: 0, y1: ok ? yAC : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pABC, m.pB) : 0 },
      ABnC: { x0: 0, x1: ok ? pA_B : 0, y0: ok ? yAC : 0, y1: ok ? 1 : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pABnC, m.pB) : 0 },
      nABC: { x0: ok ? pA_B : 0, x1: ok ? 1 : 0, y0: 0, y1: ok ? ynAC : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pnABC, m.pB) : 0 },
      nABnC: { x0: ok ? pA_B : 0, x1: ok ? 1 : 0, y0: ok ? ynAC : 0, y1: ok ? 1 : 0, z0: 0, z1: 1, keep: ok, condProb: ok ? safeDiv(m.pnABnC, m.pB) : 0 },
      AnBC: { x0: 0, x1: pA_B, y0: 1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
      AnBnC: { x0: 0, x1: pA_B, y0: 1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
      nAnBC: { x0: pA_B, x1: 1, y0: 1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
      nAnBnC: { x0: pA_B, x1: 1, y0: 1, y1: 1, z0: 0, z1: 1, keep: false, condProb: 0 },
    };
  }
  // omega compattato
  return {
    ABC: { x0: 0, x1: pA, y0: 0, y1: hA1, z0: 0, z1: 1, keep: true, condProb: m.pABC },
    ABnC: { x0: 0, x1: pA, y0: hA1, y1: hA, z0: 0, z1: 1, keep: true, condProb: m.pABnC },
    AnBC: { x0: 0, x1: pA, y0: hA, y1: hA + hAn1, z0: 0, z1: 1, keep: true, condProb: m.pAnBC },
    AnBnC: { x0: 0, x1: pA, y0: hA + hAn1, y1: 1, z0: 0, z1: 1, keep: true, condProb: m.pAnBnC },
    nABC: { x0: pA, x1: 1, y0: 0, y1: hnA1, z0: 0, z1: 1, keep: true, condProb: m.pnABC },
    nABnC: { x0: pA, x1: 1, y0: hnA1, y1: hnA, z0: 0, z1: 1, keep: true, condProb: m.pnABnC },
    nAnBC: { x0: pA, x1: 1, y0: hnA, y1: hnA + hnAn1, z0: 0, z1: 1, keep: true, condProb: m.pnAnBC },
    nAnBnC: { x0: pA, x1: 1, y0: hnA + hnAn1, y1: 1, z0: 0, z1: 1, keep: true, condProb: m.pnAnBnC },
  };
}

/**
 * Calcola il layout elastico dei blocchi nel cubo unitario [0, 1]³.
 * - condMode: 'omega' | 'givenA' | 'givenB' | 'givenC' | 'givenNC'
 * - morphT ∈ [0, 1]: interpolazione elastica da Ω (0) allo spazio condizionato rinormalizzato (1)
 * - zSquash ∈ [0, 1]: schiacciamento degli strati C e ¬C in una singola vista aggregata
 */
export function computeBlockLayout(model, condMode = "omega", morphT = 0, zSquash = 0) {
  const mode = condMode || "omega";
  const mt = mode === "omega" ? 0 : clamp(morphT, 0, 1);
  const sq = model.mode === "3d" ? clamp(zSquash, 0, 1) : 0;

  const base = rawBoxes(model, "omega", sq);
  const target = mode === "omega" ? base : rawBoxes(model, mode, sq);

  return model.cells.map((cell) => {
    const a = base[cell.key];
    const b = target[cell.key];
    const x0 = lerp(a.x0, b.x0, mt);
    const x1 = lerp(a.x1, b.x1, mt);
    const y0 = lerp(a.y0, b.y0, mt);
    const y1 = lerp(a.y1, b.y1, mt);
    const z0 = lerp(a.z0, b.z0, mt);
    const z1 = lerp(a.z1, b.z1, mt);
    const w = Math.max(0, x1 - x0);
    const h = Math.max(0, y1 - y0);
    const d = Math.max(0, z1 - z0);
    const alpha = b.keep ? 1 : 1 - mt;
    const visible = w > 1e-6 && h > 1e-6 && d > 1e-6 && alpha > 1e-3;
    return {
      key: cell.key,
      label: cell.label,
      x: x0,
      y: y0,
      z: z0,
      w,
      h,
      d,
      prob: cell.prob,
      condProb: lerp(cell.prob, b.condProb, mt),
      alpha,
      visible,
      inA: cell.inA,
      inB: cell.inB,
      inC: cell.inC,
    };
  });
}

/**
 * Generatore pseudocasuale deterministico mulberry32.
 */
export function mulberry32(seed = 42) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Alloca esattamente N particelle intere tra le celle tramite metodo dei resti maggiori (Hamilton),
 * e genera coordinate locali (u, v, w) deterministiche in [0.06, 0.94]³ per ogni particella.
 */
export function generateParticles(model, N = 1000, seed = 42) {
  const total = Math.max(0, Math.round(N));
  const cells = model.cells;
  const exact = cells.map((c, idx) => {
    const val = Math.max(0, c.prob) * total;
    const fl = Math.floor(val);
    return { idx, key: c.key, prob: c.prob, fl, rem: val - fl };
  });

  let assigned = exact.reduce((s, e) => s + e.fl, 0);
  let left = total - assigned;
  const order = [...exact].sort((a, b) => b.rem - a.rem || b.prob - a.prob || a.idx - b.idx);
  for (let i = 0; i < left; i++) {
    order[i % order.length].fl += 1;
  }

  const counts = {};
  const rng = mulberry32(seed);
  const particles = [];
  const pad = 0.06;
  const span = 1 - 2 * pad;

  for (const e of exact) {
    counts[e.key] = e.fl;
    const cell = cells[e.idx];
    for (let k = 0; k < e.fl; k++) {
      particles.push({
        cellIndex: e.idx,
        key: e.key,
        inA: cell.inA,
        inB: cell.inB,
        inC: cell.inC,
        u: pad + rng() * span,
        v: pad + rng() * span,
        w: pad + rng() * span,
      });
    }
  }

  // Conteggi aggregati 2×2 per le frequenze naturali di Gigerenzer
  let nAB = 0;
  let nAnB = 0;
  let nnAB = 0;
  let nnAnB = 0;
  let nC = 0;
  for (const c of cells) {
    const cnt = counts[c.key] || 0;
    if (c.inA && c.inB) nAB += cnt;
    else if (c.inA && !c.inB) nAnB += cnt;
    else if (!c.inA && c.inB) nnAB += cnt;
    else nnAnB += cnt;
    if (c.inC === true) nC += cnt;
  }
  const nA = nAB + nAnB;
  const nB = nAB + nnAB;

  return {
    total,
    counts,
    nA,
    n_nA: total - nA,
    nB,
    n_nB: total - nB,
    nC: model.mode === "3d" ? nC : total,
    n_nC: model.mode === "3d" ? total - nC : 0,
    nAB,
    nAnB,
    nnAB,
    nnAnB,
    bayesNum: nAB,
    bayesDen: nB,
    particles,
  };
}
