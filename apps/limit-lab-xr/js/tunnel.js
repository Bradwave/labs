// Limit Lab XR · tunnel.js
// Il tunnel: la terza dimensione che contiene la risposta (modulo puro, senza DOM né Three.js).
//
// Davanti al piano del grafico si aggiunge un asse per ε: una fetta alla distanza ε è la finestra che quel ε e il suo
// δ migliore ritagliano sul grafico, larga 2·δmax(ε) e alta 2·ε. Tutte le finestre insieme fanno un tunnel che verso
// il grafico si stringe. In fondo, a ε = 0, c'è il punto (x0, L):
//   il tunnel arriva fino in fondo      per ogni ε c'è un δ: il limite esiste ed è L
//   un muro lo chiude a ε = m > 0       da m in giù nessun δ funziona: L non è il limite
// Altre due letture dello stesso solido:
//   le pareti di sinistra e di destra   fin dove si può andare da un lato solo; δmax è la più vicina delle due. Se una
//                                       arriva in fondo e l'altra no, esiste il limite da un lato solo
//   l'ombra sul pavimento               il bordo è la funzione ε ↦ δmax(ε): la strategia di chi risponde. ε/δmax tende
//                                       a |f′(x0)|: un tunnel che si apre poco è una funzione ripida

import { EPS_MAX, computeReach, computeWallEps, trueLimitOf, getPreset } from "./limit.js";

// profilo: n fette da ε ≈ 0 a epsTop. { eps, best, left, right }
export function profile(presetOrId, x0, L, hole, epsTop, n, out) {
  out = out || [];
  out.length = 0;
  const wall = computeWallEps(presetOrId, x0, L);
  const add = (eps) => {
    const r = computeReach(presetOrId, x0, L, eps, hole);
    out.push({ eps, left: r.left, right: r.right, best: Math.min(r.left, r.right) });
  };
  for (let i = 0; i < n; i++) add((epsTop * (i + 0.02)) / (n - 0.98));
  // appena oltre il muro: la bocca del tunnel è esattamente lì
  if (Number.isFinite(wall) && wall > 0 && wall < epsTop) {
    add(wall * 1.0005);
    out.sort((a, b) => a.eps - b.eps);
  }
  return out;
}

// come va a finire: "open" (arriva in fondo) · "wall" · "none" (nessun ε funziona), e il lato aperto se ce n'è uno solo
export function verdict(presetOrId, x0, L) {
  const p = getPreset(presetOrId);
  const wall = computeWallEps(p, x0, L);
  if (!Number.isFinite(wall)) return { kind: "none", wall, side: null, why: "nolimit" };
  if (wall <= 1e-9) return { kind: "open", wall: 0, side: null, why: "limit" };
  const r = computeReach(p, x0, L, Math.min(wall * 0.5, EPS_MAX));
  const side = r.left > 0 && r.right <= 0 ? "left" : r.right > 0 && r.left <= 0 ? "right" : null;
  return { kind: "wall", wall, side, why: trueLimitOf(p, x0) === null ? "nolimit" : "wrongL" };
}
// quanto costa: ε/δmax a questo ε (tende a |f′(x0)| dove la funzione è derivabile)
export function cost(presetOrId, x0, L, eps, hole) {
  const r = computeReach(presetOrId, x0, L, eps, hole), d = Math.min(r.left, r.right);
  return d > 0 ? eps / d : null;
}
