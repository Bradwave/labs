// Corridor Lab XR · limit.js
// Modulo matematico puro (senza DOM né Three.js): 7 preset di limiti ε–δ, δ_max(ε) analitico,
// rilevazione analitica delle fughe (anche su salto, polo e sin(2/x)), campionamento segmentato
// e costruzione del cuneo di Skolem in 3D / mappa di strategia (ε, δ).

export const EPS_MIN = 0.02;
export const EPS_MAX = 1.6;
export const DELTA_MIN = 0.01;
export const MAX_DELTA = 1.5;

const TOL = 1e-12;

export const PRESETS = [
  {
    id: "linear",
    x0: 1,
    defaultL: 1,
    trueLimit: 1,
    movableX0: true,
    x0Range: [-1.2, 1.8],
    hasMovableDot: false,
    defaultHoleVal: null,
    domain: [-3.5, 4.5],
    defaultEps: 0.6,
    defaultDelta: 0.45,
    formula: "f(x) = 2x − 1",
    name: { it: "Retta 2x − 1", en: "Line 2x − 1" },
    f: (x) => 2 * x - 1,
    trueLimitAt: (x0) => 2 * x0 - 1,
  },
  {
    id: "square",
    x0: 1.2,
    defaultL: 1.44,
    trueLimit: 1.44,
    movableX0: true,
    x0Range: [-1.5, 1.8],
    hasMovableDot: false,
    defaultHoleVal: null,
    domain: [-3.5, 4.0],
    defaultEps: 0.55,
    defaultDelta: 0.35,
    formula: "f(x) = x²",
    name: { it: "Parabola x²", en: "Parabola x²" },
    f: (x) => x * x,
    trueLimitAt: (x0) => x0 * x0,
  },
  {
    id: "removable",
    x0: 1,
    defaultL: 2,
    trueLimit: 2,
    movableX0: false,
    x0Range: [1, 1],
    hasMovableDot: true,
    defaultHoleVal: 0.5,
    holeRange: [-0.4, 3.8],
    domain: [-3.0, 5.0],
    defaultEps: 0.5,
    defaultDelta: 0.7,
    formula: "f(x) = (x² − 1)/(x − 1), f(1) = c",
    name: { it: "Buco eliminabile", en: "Removable hole" },
    f: (x, holeVal = 0.5) => (Math.abs(x - 1) < 1e-12 ? holeVal : x + 1),
    trueLimitAt: (x0) => x0 + 1,
  },
  {
    id: "jump",
    x0: 0,
    defaultL: 0,
    trueLimit: null,
    movableX0: false,
    x0Range: [0, 0],
    hasMovableDot: false,
    defaultHoleVal: null,
    domain: [-3.5, 3.5],
    defaultEps: 0.85,
    defaultDelta: 0.6,
    formula: "f(x) = −0,6 (x < 0), +0,6 (x ≥ 0)",
    name: { it: "Salto (gradino)", en: "Jump step" },
    f: (x) => (x < 0 ? -0.6 : 0.6),
    trueLimitAt: (x0) => (Math.abs(x0) < 1e-12 ? null : x0 < 0 ? -0.6 : 0.6),
  },
  {
    id: "hyperbola",
    x0: 0.7,
    defaultL: +(1 / 0.7).toFixed(4),
    trueLimit: 1 / 0.7,
    movableX0: true,
    x0Range: [0.35, 1.8],
    hasMovableDot: false,
    defaultHoleVal: null,
    domain: [-3.0, 4.5],
    defaultEps: 0.5,
    defaultDelta: 0.3,
    formula: "f(x) = 1 / x",
    name: { it: "Iperbole 1 / x", en: "Hyperbola 1 / x" },
    f: (x) => (Math.abs(x) < 1e-12 ? NaN : 1 / x),
    trueLimitAt: (x0) => (Math.abs(x0) < 1e-12 ? null : 1 / x0),
  },
  {
    id: "osc",
    x0: 0,
    defaultL: 0,
    trueLimit: null,
    movableX0: false,
    x0Range: [0, 0],
    hasMovableDot: false,
    defaultHoleVal: null,
    domain: [-3.0, 3.0],
    defaultEps: 1.25,
    defaultDelta: 0.55,
    formula: "f(x) = sin(2 / x)",
    name: { it: "Oscillazione sin(2/x)", en: "Oscillation sin(2/x)" },
    f: (x) => (Math.abs(x) < 1e-12 ? NaN : Math.sin(2 / x)),
    trueLimitAt: (x0) => (Math.abs(x0) < 1e-12 ? null : Math.sin(2 / x0)),
  },
  {
    id: "exp",
    x0: 0.5,
    defaultL: +(Math.exp(0.5) - 1).toFixed(4),
    trueLimit: Math.exp(0.5) - 1,
    movableX0: true,
    x0Range: [-1.0, 1.3],
    hasMovableDot: false,
    defaultHoleVal: null,
    domain: [-3.0, 3.5],
    defaultEps: 0.55,
    defaultDelta: 0.4,
    formula: "f(x) = eˣ − 1",
    name: { it: "Esponenziale eˣ − 1", en: "Exponential eˣ − 1" },
    f: (x) => Math.exp(x) - 1,
    trueLimitAt: (x0) => Math.exp(x0) - 1,
  },
];

// Recupera un preset per id oppure restituisce l'oggetto se già passato come preset
export function getPreset(presetOrId) {
  if (typeof presetOrId === "string") {
    return PRESETS.find((p) => p.id === presetOrId) || PRESETS[0];
  }
  return presetOrId && presetOrId.id ? presetOrId : PRESETS[0];
}

// Valuta la funzione del preset in x (con valore del punto isolato c per il buco eliminabile)
export function evalPreset(presetOrId, x, holeVal) {
  const p = getPreset(presetOrId);
  const c = holeVal !== undefined && holeVal !== null ? holeVal : p.defaultHoleVal;
  return p.f(x, c);
}

// Limite vero in x0 (null se il limite non esiste)
export function trueLimitOf(presetOrId, x0) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  return p.trueLimitAt(xv);
}

// Soglia critica ε_wall: per ogni ε ≤ ε_wall non esiste alcun δ > 0 che intrappoli la curva
export function computeWallEps(presetOrId, x0, L) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  if (p.id === "jump" && Math.abs(xv) < 1e-12) return 0.6 + Math.abs(L);
  if (p.id === "osc" && Math.abs(xv) < 1e-12) return 1 + Math.abs(L);
  if (p.id === "hyperbola" && Math.abs(xv) < 1e-12) return Infinity;
  const lim = p.trueLimitAt(xv);
  return lim === null ? Infinity : Math.abs(lim - L);
}

// Estremo superiore analitico δ_max(ε) ∈ [0, MAX_DELTA] tale che:
//   0 < |x − x0| < δ  ⇒  |f(x) − L| < ε
// Restituisce 0 se nessun δ > 0 può vincere (L errato, salto con ε ≤ Δ/2, oscillazione con ε ≤ 1).
export function computeDeltaMax(presetOrId, x0, L, eps, holeVal) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  if (!(eps > 0)) return 0;

  const wall = computeWallEps(p, xv, L);
  if (eps <= wall + TOL) return 0;

  let d = MAX_DELTA;

  switch (p.id) {
    case "linear": {
      // |(2x - 1) - L| < eps  ⇔  (L - eps + 1)/2 < x < (L + eps + 1)/2
      const lim = 2 * xv - 1;
      d = (eps - Math.abs(lim - L)) / 2;
      break;
    }

    case "square": {
      // L - eps < x² < L + eps attorno a xv
      const ax = Math.abs(xv);
      const dHi = Math.sqrt(L + eps) - ax;
      const lo = L - eps;
      let dLo = Infinity;
      if (lo > 0) dLo = ax - Math.sqrt(lo);
      else if (lo === 0 && ax > 0) dLo = ax;
      d = Math.min(dHi, dLo);
      break;
    }

    case "removable": {
      // Intorno bucato di xv: se xv = 1 il valore f(1) = holeVal è escluso per definizione!
      const lim = xv + 1;
      d = eps - Math.abs(lim - L);
      if (Math.abs(xv - 1) >= 1e-12) {
        const c = holeVal !== undefined && holeVal !== null ? holeVal : p.defaultHoleVal;
        if (Math.abs(c - L) >= eps - TOL) d = Math.min(d, Math.abs(xv - 1));
      }
      break;
    }

    case "jump": {
      if (Math.abs(xv) < 1e-12) {
        // Qui eps > 0.6 + |L|, quindi entrambi i rami stanno dentro la fascia
        d = MAX_DELTA;
      } else {
        const nearVal = xv < 0 ? -0.6 : 0.6;
        const farVal = -nearVal;
        if (Math.abs(nearVal - L) >= eps - TOL) d = 0;
        else if (Math.abs(farVal - L) >= eps - TOL) d = Math.abs(xv);
        else d = MAX_DELTA;
      }
      break;
    }

    case "hyperbola": {
      if (Math.abs(xv) < 1e-12) return 0;
      // Sfrutta la disparità di 1/x per gestire sia xv > 0 sia xv < 0
      const sgn = xv > 0 ? 1 : -1;
      const ax = sgn * xv;
      const sL = sgn * L;
      // sL - eps < 1/x < sL + eps con x > 0 (il polo x = 0 è escluso automaticamente da 1/(sL+eps) > 0)
      const dLeft = ax - 1 / (sL + eps);
      const dRight = sL - eps > 0 ? 1 / (sL - eps) - ax : Infinity;
      d = Math.min(dLeft, dRight);
      break;
    }

    case "osc": {
      if (Math.abs(xv) < 1e-12) {
        // Per eps > 1 + |L| tutto sin(2/x) ∈ [-1, 1] sta dentro la fascia; per eps ≤ 1 + |L| già usciti sopra
        d = MAX_DELTA;
      } else {
        // Caso generico fuori dall'origine (ricerca numerica sicura fino al polo)
        d = numericDeltaMaxOsc(xv, L, eps);
      }
      break;
    }

    case "exp": {
      // 1 + L - eps < e^x < 1 + L + eps
      const dRight = Math.log(1 + L + eps) - xv;
      const dLeft = 1 + L - eps > 0 ? xv - Math.log(1 + L - eps) : Infinity;
      d = Math.min(dLeft, dRight);
      break;
    }

    default:
      d = 0;
  }

  return Math.max(0, Math.min(MAX_DELTA, d));
}

// Ricerca numerica ausiliaria per sin(2/x) solo se x0 ≠ 0
function numericDeltaMaxOsc(x0, L, eps) {
  const maxD = Math.min(MAX_DELTA, Math.abs(x0) * 0.999);
  const N = 400;
  for (let i = 1; i <= N; i++) {
    const dd = (maxD * i) / N;
    const e1 = Math.abs(Math.sin(2 / (x0 + dd)) - L);
    const e2 = Math.abs(Math.sin(2 / (x0 - dd)) - L);
    if (e1 >= eps || e2 >= eps) return (maxD * (i - 1)) / N;
  }
  return maxD;
}

// Estremo superiore analitico dell'errore |f(x) − L| su 0 < |x − x0| < δ
function computeMaxErr(p, x0, L, delta, holeVal) {
  if (!(delta > 0)) return 0;
  switch (p.id) {
    case "linear":
      return Math.max(Math.abs(2 * (x0 - delta) - 1 - L), Math.abs(2 * (x0 + delta) - 1 - L));
    case "square": {
      let m = Math.max(Math.abs((x0 - delta) ** 2 - L), Math.abs((x0 + delta) ** 2 - L));
      if (x0 - delta < 0 && x0 + delta > 0) m = Math.max(m, Math.abs(0 - L));
      return m;
    }
    case "removable": {
      let m = Math.max(Math.abs(x0 - delta + 1 - L), Math.abs(x0 + delta + 1 - L));
      if (Math.abs(x0 - 1) >= 1e-12 && Math.abs(x0 - 1) < delta) {
        const c = holeVal !== undefined && holeVal !== null ? holeVal : p.defaultHoleVal;
        m = Math.max(m, Math.abs(c - L));
      }
      return m;
    }
    case "jump":
      if (Math.abs(x0) < 1e-12) return 0.6 + Math.abs(L);
      if (x0 - delta < 0 && x0 + delta > 0) return 0.6 + Math.abs(L);
      return Math.abs((x0 < 0 ? -0.6 : 0.6) - L);
    case "hyperbola":
      if (Math.abs(x0) <= delta) return Infinity;
      return Math.max(Math.abs(1 / (x0 - delta) - L), Math.abs(1 / (x0 + delta) - L));
    case "osc":
      if (Math.abs(x0) <= delta) return 1 + Math.abs(L);
      return Math.max(Math.abs(Math.sin(2 / (x0 - delta)) - L), Math.abs(Math.sin(2 / (x0 + delta)) - L));
    case "exp":
      return Math.max(Math.abs(Math.exp(x0 - delta) - 1 - L), Math.abs(Math.exp(x0 + delta) - 1 - L));
    default:
      return Infinity;
  }
}

// Trova analiticamente i punti di fuga { x, y } dentro 0 < |x − x0| < δ dove |y − L| ≥ ε
export function findEscapes(presetOrId, x0, L, eps, delta, holeVal) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  const dMax = computeDeltaMax(p, xv, L, eps, holeVal);
  if (!(delta > 0) || (dMax > 0 && delta <= dMax + TOL)) return [];

  const out = [];
  const pushIfEscape = (x) => {
    if (Math.abs(x - xv) <= 1e-15 || Math.abs(x - xv) >= delta) return;
    const y = evalPreset(p, x, holeVal);
    if (!Number.isFinite(y)) return;
    if (Math.abs(y - L) >= eps - 1e-9) out.push({ x, y });
  };

  if (p.id === "osc" && Math.abs(xv) < 1e-12) {
    // Trova picchi esatti sin(2/x) = ±1 dentro (-delta, delta) \ {0}, anche per delta = 1e-6!
    const needPos = Math.abs(1 - L) >= eps - 1e-9;
    const needNeg = Math.abs(-1 - L) >= eps - 1e-9;
    const addPeaks = (phase, targetY) => {
      // 2/x = phase + 2πk > 2/delta  ⇒  k > (2/delta - phase) / (2π)
      const kMin = Math.max(0, Math.floor((2 / delta - phase) / (2 * Math.PI)) + 1);
      for (let j = 0; j < 2; j++) {
        const x = 2 / (phase + 2 * Math.PI * (kMin + j));
        if (x > 0 && x < delta) {
          out.push({ x, y: targetY });
          out.push({ x: -x, y: -targetY });
        }
      }
    };
    if (needPos) addPeaks(Math.PI / 2, 1);
    if (needNeg) addPeaks((3 * Math.PI) / 2, -1);
    // Filtra i simmetrici che potrebbero non scappare quando L ≠ 0
    return out.filter((pt) => Math.abs(pt.y - L) >= eps - 1e-9);
  }

  if (p.id === "jump" && Math.abs(xv) < 1e-12) {
    if (Math.abs(-0.6 - L) >= eps - 1e-9) out.push({ x: -delta * 0.5, y: -0.6 });
    if (Math.abs(0.6 - L) >= eps - 1e-9) out.push({ x: delta * 0.5, y: 0.6 });
    return out;
  }

  if (p.id === "hyperbola" && Math.abs(xv) <= delta) {
    // Polo dentro il corridoio: segna il punto di fuga vicino al polo sul lato di x0
    const sgn = xv >= 0 ? 1 : -1;
    const xPole = sgn * Math.min(Math.abs(xv) * 0.25 || delta * 0.2, 1 / (Math.abs(L) + eps + 1.5));
    if (Math.abs(xPole - xv) < delta) out.push({ x: xPole, y: 1 / xPole });
  }

  // Controlla estremi del corridoio e punti interni critici
  const probes = [
    xv - delta * 0.96,
    xv + delta * 0.96,
    xv - delta * 0.55,
    xv + delta * 0.55,
    xv - delta * 0.15,
    xv + delta * 0.15,
  ];
  if (p.id === "square" && xv - delta < 0 && xv + delta > 0 && Math.abs(xv) > 1e-12) probes.push(0);
  for (const x of probes) pushIfEscape(x);

  // Garantisce almeno un punto di fuga se la verifica analitica dice che scappa
  if (!out.length) {
    const xFallback = xv + delta * 0.99;
    const yFallback = evalPreset(p, xFallback, holeVal);
    if (Number.isFinite(yFallback)) out.push({ x: xFallback, y: yFallback });
  }
  return out;
}

// Verifica completa del corridoio: esito, errore massimo, fughe, δ_max, muro e motivazione didattica
export function evaluateCorridor(presetOrId, x0, L, eps, delta, holeVal) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  const trueLimit = trueLimitOf(p, xv);
  const wallEps = computeWallEps(p, xv, L);
  const deltaMax = computeDeltaMax(p, xv, L, eps, holeVal);
  const maxErr = computeMaxErr(p, xv, L, delta, holeVal);
  const ok = delta > 0 && deltaMax > 0 && delta <= deltaMax + TOL;
  const escapePoints = ok ? [] : findEscapes(p, xv, L, eps, delta, holeVal);

  let reason;
  if (ok) {
    reason = "trapped";
  } else if (deltaMax > 0) {
    reason = "too_wide";
  } else if (p.id === "jump" && Math.abs(xv) < 1e-12) {
    reason = "no_limit_jump";
  } else if (p.id === "osc" && Math.abs(xv) < 1e-12) {
    reason = "no_limit_osc";
  } else {
    reason = "wrong_L";
  }

  return { ok, maxErr, escapePoints, deltaMax, wallEps, reason, trueLimit };
}

// Verifica booleana rapida: esiste fuga nel corridoio bucato?
export function hasEscape(presetOrId, x0, L, eps, delta, holeVal) {
  return !evaluateCorridor(presetOrId, x0, L, eps, delta, holeVal).ok;
}

// Campiona la curva y = f(x) su [xMin, xMax] separandola in tre gruppi di polilinee:
//   outsideCorridor: |x − x0| ≥ δ
//   insideOk:        0 < |x − x0| < δ  e  |f(x) − L| < ε
//   insideEscape:    0 < |x − x0| < δ  e  |f(x) − L| ≥ ε
// Rispetta salti, poli e buchi senza mai tracciare segmenti verticali fantasma!
export function sampleCurveSegments(presetOrId, x0, L, eps, delta, holeVal, xMin, xMax, steps = 320, yClip = 20) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  const outsideCorridor = [];
  const insideOk = [];
  const insideEscape = [];

  // Costruisce una griglia di ascisse che include i bordi del corridoio e infittisce attorno a 0 per osc
  const xsSet = new Set();
  const addX = (x) => {
    if (x >= xMin && x <= xMax) xsSet.add(x);
  };
  for (let i = 0; i <= steps; i++) addX(xMin + ((xMax - xMin) * i) / steps);
  const leftEdge = xv - delta;
  const rightEdge = xv + delta;
  const epsEdge = Math.max((xMax - xMin) * 1e-5, 1e-6);
  for (const edge of [leftEdge, rightEdge]) {
    addX(edge - epsEdge);
    addX(edge);
    addX(edge + epsEdge);
  }
  if (p.id === "osc") {
    // Infittimento logaritmico verso x = 0 per mostrare le oscillazioni senza perdere i picchi
    const maxR = Math.max(Math.abs(xMin), Math.abs(xMax));
    const minR = Math.max((xMax - xMin) * 0.004, 0.008);
    for (let i = 0; i <= 140; i++) {
      const r = minR * Math.pow(maxR / minR, i / 140);
      addX(r);
      addX(-r);
    }
  }
  if (p.id === "jump" && xMin < 0 && xMax > 0) {
    addX(-epsEdge);
    addX(epsEdge);
  }
  if (p.id === "removable" && xMin < 1 && xMax > 1) {
    const gap = Math.max((xMax - xMin) * 0.008, 1e-4);
    addX(1 - gap);
    addX(1 + gap);
  }

  const xs = [...xsSet].sort((a, b) => a - b);

  // Funzione di classificazione di un punto
  const classify = (x, y) => {
    const inside = Math.abs(x - xv) < delta - 1e-9;
    if (!inside) return "out";
    return Math.abs(y - L) < eps - 1e-9 ? "ok" : "esc";
  };

  // Controlla se tra xA e xB c'è una discontinuità da spezzare
  const hasBreak = (xA, xB, yA, yB) => {
    if (!Number.isFinite(yA) || !Number.isFinite(yB)) return true;
    if (Math.abs(yA) > yClip || Math.abs(yB) > yClip) return true;
    if (p.id === "jump" && ((xA < 0 && xB >= 0) || (xA < 0 && xB > 0))) return true;
    if (p.id === "hyperbola" && xA * xB <= 0) return true;
    if (p.id === "osc" && xA * xB <= 0) return true;
    if (p.id === "removable" && (xA - 1) * (xB - 1) <= 0) return true;
    if (Math.abs(yB - yA) > yClip * 0.75) return true;
    return false;
  };

  const buckets = { out: outsideCorridor, ok: insideOk, esc: insideEscape };
  let curKind = null;
  let curLine = null;
  const flush = () => {
    if (curLine && curLine.length >= 2) buckets[curKind].push(curLine);
    curKind = null;
    curLine = null;
  };
  const appendPt = (kind, x, y) => {
    if (curKind !== kind) {
      flush();
      curKind = kind;
      curLine = [{ x, y }];
    } else {
      curLine.push({ x, y });
    }
  };

  const oscCore = p.id === "osc" ? Math.max((xMax - xMin) * 0.004, 0.008) : 0;
  const remGap = p.id === "removable" ? Math.max((xMax - xMin) * 0.006, 1e-4) : 0;

  let prevX = null;
  let prevY = null;

  for (const x of xs) {
    if (p.id === "osc" && Math.abs(x) < oscCore) {
      flush();
      prevX = prevY = null;
      continue;
    }
    if (p.id === "removable" && Math.abs(x - 1) < remGap) {
      flush();
      prevX = prevY = null;
      continue;
    }
    if (p.id === "hyperbola" && Math.abs(x) < 1e-4) {
      flush();
      prevX = prevY = null;
      continue;
    }

    const y = p.id === "removable" ? x + 1 : evalPreset(p, x, holeVal);
    if (!Number.isFinite(y) || Math.abs(y) > yClip) {
      flush();
      prevX = prevY = null;
      continue;
    }

    if (prevX !== null && hasBreak(prevX, x, prevY, y)) {
      flush();
    } else if (prevX !== null) {
      // Se dentro il corridoio la curva attraversa y = L ± eps, inserisce il punto esatto di taglio
      const kPrev = classify(prevX, prevY);
      const kCurr = classify(x, y);
      if (kPrev !== kCurr && ((kPrev === "ok" && kCurr === "esc") || (kPrev === "esc" && kCurr === "ok"))) {
        const yBound = Math.abs(y - (L + eps)) < Math.abs(y - (L - eps)) ? L + eps : L - eps;
        const denom = y - prevY;
        if (Math.abs(denom) > 1e-12) {
          const t = (yBound - prevY) / denom;
          if (t > 0 && t < 1) {
            const xm = prevX + t * (x - prevX);
            appendPt(kPrev, xm, yBound);
            flush();
            appendPt(kCurr, xm, yBound);
          }
        }
      }
    }

    appendPt(classify(x, y), x, y);
    prevX = x;
    prevY = y;
  }
  flush();

  return { outsideCorridor, insideOk, insideEscape };
}

// Costruisce il profilo del cuneo di Skolem δ_max(ε) per ε ∈ [epsMin, epsMax]
// Usato sia per la mesh 3D del cuneo lungo −z sia per la mappa di strategia 2D (ε, δ).
export function buildSkolemWedge(presetOrId, x0, L, holeVal, epsMin = EPS_MIN, epsMax = EPS_MAX, samples = 80) {
  const p = getPreset(presetOrId);
  const xv = x0 !== undefined ? x0 : p.x0;
  const n = Math.max(2, samples);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const eps = epsMin + ((epsMax - epsMin) * i) / (n - 1);
    const deltaMax = computeDeltaMax(p, xv, L, eps, holeVal);
    pts.push({ eps, deltaMax, blocked: deltaMax <= TOL });
  }
  return pts;
}

// Prossima sfida di Mr. ε: dimezza ε o scende appena sotto il muro d'impossibilità per scatenare il momento "aha!"
export function nextChallengeEps(eps, wallEps = 0) {
  if (eps <= EPS_MIN + 1e-6) return EPS_MIN;
  let next = eps * 0.5;
  if (Number.isFinite(wallEps) && wallEps > EPS_MIN && eps > wallEps && next > wallEps * 0.9 && next <= wallEps * 1.15) {
    next = wallEps * 0.82;
  }
  next = Math.max(EPS_MIN, next);
  return Math.round(next * 1000) / 1000;
}
