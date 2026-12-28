// Limit Lab XR · band.js
// Geometria pura (senza DOM né Three.js, vettori = array di 3 numeri) della banda che va dal dominio al codominio.
//
// Due assi liberi nello spazio: il dominio (centro A, direzione u) e il codominio (centro B, direzione v). Il raggio
// di x parte da A + a·u perpendicolare al suo asse, verso l'altro, gira, e arriva a B + b·v perpendicolare a quello
// (a = (x − xc)·sx, b = (f(x) − yc)·sy, in metri). Con gli assi ad angolo retto le due rette si incontrano: è il punto
// (x, f(x)). Quindi l'insieme dei gomiti È il grafico: con gli assi liberi c'è già, ma non si vede.
//   sharp = 0  curva morbida (assi ad angolo retto: un quarto d'ellisse)
//   sharp = 1  angolo vivo: il gomito passa per il punto del grafico
// La stessa formula, in GLSL, è in band3d.js.

import { getPreset, evalPreset } from "./limit.js";

export const SOFT = 0.5523; // la costante dei quarti di cerchio con le cubiche di Bézier
export const HMIN = 0.02;

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
};
const norm = (a) => {
  const l = v3.len(a);
  return l > 1e-9 ? v3.mul(a, 1 / l) : [0, 0, 0];
};

// la direzione in cui i raggi lasciano un asse: perpendicolare all'asse, verso il centro dell'altro
export function leave(center, dir, other) {
  const d = v3.sub(other, center);
  let n = v3.sub(d, v3.mul(dir, v3.dot(d, dir)));
  if (v3.len(n) < 1e-4) {
    // l'altro asse sta proprio sul prolungamento: una perpendicolare qualsiasi
    const h = Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    n = v3.sub(h, v3.mul(dir, v3.dot(h, dir)));
  }
  return norm(n);
}
export function frameOf(A, u, B, v) {
  return { A, u, B, v, nA: leave(A, u, B), nB: leave(B, v, A) };
}
// il gomito (con gli assi ad angolo retto, il punto del grafico)
export function elbow(F, a, b) {
  const P = v3.add(F.A, v3.mul(F.u, a)), Q = v3.add(F.B, v3.mul(F.v, b)), d = v3.sub(Q, P);
  const ha = Math.max(HMIN, v3.dot(d, F.nA)), hb = Math.max(HMIN, -v3.dot(d, F.nB));
  return { P, Q, ha, hb, K: v3.mul(v3.add(v3.add(P, v3.mul(F.nA, ha)), v3.add(Q, v3.mul(F.nB, hb))), 0.5) };
}
// il punto del raggio a frazione t del percorso
export function along(F, a, b, t, sharp) {
  const { P, Q, ha, hb, K } = elbow(F, a, b);
  const P1 = v3.add(P, v3.mul(F.nA, ha * SOFT)), Q1 = v3.add(Q, v3.mul(F.nB, hb * SOFT)), s = 1 - t;
  let c = v3.mul(P, s * s * s);
  c = v3.add(c, v3.mul(P1, 3 * s * s * t));
  c = v3.add(c, v3.mul(Q1, 3 * s * t * t));
  c = v3.add(c, v3.mul(Q, t * t * t));
  const p = t < 0.5 ? v3.mix(P, K, 2 * t) : v3.mix(K, Q, 2 * t - 1);
  return v3.mix(c, p, sharp);
}

// ---------- campioni di f su [xMin, xMax], pronti per la banda e per il grafico ----------
// Riempie out (array riusato) con { x, y, cut }: cut = qui la funzione si spezza, non unire al campione prima.
// La griglia è fissa (multipli di un passo, non frazioni dell'intervallo): così, mentre si stringe δ, i campioni
// interni non scorrono e la banda non sfarfalla. Vicino a 0 le oscillazioni hanno la loro griglia, in 2/x.
export function sampleF(presetOrId, x0, xMin, xMax, n, out) {
  const p = getPreset(presetOrId);
  out.length = 0;
  if (!(xMax > xMin)) return out;
  const span = xMax - xMin;
  const xs = [xMin, xMax];
  const step = Math.pow(2, Math.floor(Math.log2(span / n)));
  const add = (x) => x > xMin && x < xMax && xs.push(x);
  const wild = p.id === "osc" || p.id === "damped";
  for (let k = Math.ceil(xMin / step); k * step < xMax; k++) if (!wild || Math.abs(k * step) > span * 0.12) add(k * step);
  if (wild) {
    // 10 punti per oscillazione, dal bordo della finestra verso 0, al più per 14 oscillazioni; poi si infittisce e basta
    const far = Math.max(Math.abs(xMin), Math.abs(xMax)), u0 = 2 / far, du = Math.PI / 5;
    const kA = Math.ceil(u0 / du);
    for (let k = kA; k < kA + 140; k++) {
      add(2 / (k * du));
      add(-2 / (k * du));
    }
  }
  const e = span * 1e-6;
  const at = p.id === "jump" || p.id === "hyperbola" ? 0 : p.id === "removable" ? 1 : null;
  if (at !== null) {
    add(at - e);
    add(at + e);
  }
  xs.sort((a, b) => a - b);
  let prev = null;
  for (const x of xs) {
    // sul buco eliminabile il valore c non è della curva: si usa quello dei vicini
    const y = p.id === "removable" ? x + 1 : evalPreset(p, x);
    if (!Number.isFinite(y)) {
      prev = null;
      continue;
    }
    const cut = prev === null || ((p.id === "jump" || p.id === "hyperbola") && prev < 0 !== x < 0) || (p.id === "osc" && prev < 0 !== x < 0);
    out.push({ x, y, cut });
    prev = x;
  }
  return out;
}

// un x a caso nell'intorno bucato (r in [0, 1)), mai x0
export function pickX(x0, delta, r) {
  const s = 2 * r - 1;
  return x0 + delta * (Math.abs(s) < 1e-3 ? (s < 0 ? -1e-3 : 1e-3) : s * 0.9995);
}
