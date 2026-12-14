// Transform Lab XR · transform.js
// Matematica pura (niente DOM, niente THREE): famiglie di curve, traslazione (h, k) e dilatazione (a, b), le due
// viste (curva che si muove / riferimento che si muove), le prese con una e due mani, i modelli delle equazioni.
//
// Convenzione unica dei parametri: la curva di base F(x, y) = 0 viene dilatata di (a, b) rispetto all'origine e poi
// traslata di (h, k). Il punto q della curva di base va in w = (a·qx + h, b·qy + k), quindi la curva trasformata è
//     F((x − h)/a, (y − k)/b) = 0.
// Vista attiva (riferimento fisso): la curva si muove, w = a·q + h.
// Vista passiva (curva ferma): il riferimento si muove; le nuove coordinate di un punto fisso w sono X = a·w + h,
// quindi l'origine nuova O′ sta in (−h/a, −k/b) e l'unità nuova è lunga 1/a (e 1/b): la stessa equazione, al contrario.

export const LIM = { h: 4, k: 4, s: 3, sMin: 0.25 }; // |h|, |k| ≤ 4; 0,25 ≤ |a|, |b| ≤ 3
export const IDENTITY = Object.freeze({ h: 0, k: 0, a: 1, b: 1 });
export const PARAMS = ["h", "k", "a", "b"];
export const KIND = { h: "tr", k: "tr", a: "dl", b: "dl" }; // traslazione / dilatazione (colori)

// ---------- famiglie ----------
// graph: y = f(x) (per le curve che sono grafici); closed: curva parametrica chiusa
export const FAMILIES = [
  { id: "parabola", f: (x) => x * x },
  { id: "circle", closed: (t) => [Math.cos(t), Math.sin(t)] },
  { id: "sine", f: (x) => Math.sin(x) },
  { id: "abs", f: (x) => Math.abs(x) },
  { id: "exp", f: (x) => Math.pow(2, x) },
  { id: "line", f: (x) => x },
];
export const FAMILY_IDS = FAMILIES.map((f) => f.id);
export const family = (id) => FAMILIES.find((f) => f.id === id) || FAMILIES[0];

// ---------- vincoli e arrotondamenti ----------
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function snap(v, step) {
  const r = Math.round(v / step) * step;
  return Math.abs(r) < 1e-9 ? 0 : +r.toFixed(6);
}
// una dilatazione: 0,25 ≤ |s| ≤ 3; il segno dice se c'è una simmetria (riflessione). Vicino a 0 tiene il segno.
export function clampScale(s, prev = 1) {
  if (!Number.isFinite(s)) return Math.sign(prev || 1) * LIM.s;
  const sg = s > 0 ? 1 : s < 0 ? -1 : Math.sign(prev) || 1;
  return sg * clamp(Math.abs(s), LIM.sMin, LIM.s);
}
export function clampParam(p, v, prev) {
  if (p === "h") return clamp(v, -LIM.h, LIM.h);
  if (p === "k") return clamp(v, -LIM.k, LIM.k);
  return clampScale(v, prev);
}
// passo di arrotondamento di ogni parametro
export const STEP = { h: 0.05, k: 0.05, a: 0.05, b: 0.05 };
export function setParam(P, p, v) {
  const out = { ...P };
  out[p] = clampParam(p, snap(v, STEP[p]), P[p]);
  if (p === "a" || p === "b") out[p] = clampScale(snap(out[p], STEP[p]), P[p]);
  return out;
}
// un passo additivo; su a o b salta il buco (−0,25, 0,25): attraversandolo si passa alla simmetria
export function nudge(P, p, d) {
  if (p === "a" || p === "b") {
    const cur = P[p];
    let n = cur + d;
    // attraversare lo zero: da +0,25 a −0,25 (e viceversa)
    // prima si ferma a ±0,25, il passo dopo verso lo zero passa a ∓0,25
    if (Math.abs(n) < LIM.sMin || Math.sign(n) !== Math.sign(cur)) {
      const atEdge = Math.abs(Math.abs(cur) - LIM.sMin) < 1e-9;
      n = atEdge && Math.sign(d) !== Math.sign(cur) ? -Math.sign(cur) * LIM.sMin : Math.sign(cur) * LIM.sMin;
    }
    return { ...P, [p]: clampScale(n, cur) };
  }
  return { ...P, [p]: clampParam(p, P[p] + d, P[p]) };
}

// Trascinare un numero (gettone, levetta, rotella): una coordinata continua u, senza buchi. Per a e b il buco
// (−0,25, 0,25) è tolto: u = segno·(|s| − 0,25), così passando per u = 0 si va da +0,25 a −0,25 (la riflessione).
export const unfoldScale = (s) => Math.sign(s) * (Math.abs(s) - LIM.sMin);
export function foldScale(u, prev = 1) {
  const sg = u > 0 ? 1 : u < 0 ? -1 : Math.sign(prev) || 1;
  return clampScale(sg * (Math.abs(u) + LIM.sMin), prev);
}
export function scrubValue(p, v0, delta, form = "div") {
  if (p === "a" || p === "b") {
    const L = SHOWN[form] || SHOWN.div;
    const u0 = Math.sign(v0) * (Math.abs(v0) - L.min);
    const u = u0 + delta;
    const sg = u > 0 ? 1 : u < 0 ? -1 : Math.sign(v0) || 1;
    return sg * clamp(Math.abs(u) + L.min, L.min, L.max);
  }
  return clampParam(p, v0 + delta, v0);
}

// ---------- due modi di scrivere la dilatazione ----------
// "div": (x − h)/a, (y − k)/b: a e b sono i fattori di dilatazione (a = 2: larga il doppio), come le maniglie.
// "mul": a(x − h), b(y − k): a e b moltiplicano la variabile, quindi valgono 1/fattore (a = 2: stretta la metà).
// Lo stato tiene sempre i fattori (P.a, P.b); quello che si scrive e si trascina è il valore "mostrato".
export const FORMS = ["div", "mul"];
// i limiti dei valori mostrati di a e b: in "mul" 1/3 ≤ |a| ≤ 4 (arrotondati al passo: 0,35 … 4)
export const SHOWN = { div: { min: LIM.sMin, max: LIM.s }, mul: { min: 0.35, max: 1 / LIM.sMin } };
// dai fattori ai valori mostrati e ritorno (la stessa mappa: 1/(1/a) = a)
export const toShown = (P, form) => (form === "mul" ? { ...P, a: 1 / P.a, b: 1 / P.b } : { ...P });
export const fromShown = toShown;
export function clampShown(p, v, prev, form = "div") {
  if (p === "h" || p === "k") return clampParam(p, v, prev);
  const L = SHOWN[form] || SHOWN.div;
  if (!Number.isFinite(v)) return Math.sign(prev || 1) * L.max;
  const sg = v > 0 ? 1 : v < 0 ? -1 : Math.sign(prev) || 1;
  return sg * clamp(Math.abs(v), L.min, L.max);
}
// Arrotonda i parametri al passo nei valori mostrati, sempre allo stesso modo, con un po' di isteresi: un valore
// grezzo che trema attorno a metà passo (una mano, un raggio) non fa saltare il numero avanti e indietro.
export const HYST = 0.3; // frazione del passo oltre la metà
export function quantize(raw, prev, form = "div") {
  const R = toShown(raw, form), Q = toShown(prev, form);
  const out = {};
  for (const p of PARAMS) {
    const st = STEP[p];
    let v = R[p];
    // vicino al valore attuale (e dallo stesso lato dello zero) resta quello
    const sameSide = p === "h" || p === "k" || Math.sign(v) === Math.sign(Q[p]);
    if (Number.isFinite(v) && sameSide && Math.abs(v - Q[p]) <= st * (0.5 + HYST)) v = Q[p];
    out[p] = clampShown(p, snap(v, st), Q[p], form);
    if ((p === "a" || p === "b") && !out[p]) out[p] = Math.sign(Q[p] || 1) * (SHOWN[form] || SHOWN.div).min;
  }
  return fromShown(out, form);
}

// ---------- le due viste ----------
// attiva: dalla curva di base al mondo, e ritorno
export const activeOf = (P, q) => [P.a * q[0] + P.h, P.b * q[1] + P.k];
export const baseOf = (P, w) => [(w[0] - P.h) / P.a, (w[1] - P.k) / P.b];
// passiva: coordinate nel riferimento mobile di un punto fisso del mondo, e ritorno
export const frameCoords = (P, w) => [P.a * w[0] + P.h, P.b * w[1] + P.k];
export const worldOfFrame = (P, X) => [(X[0] - P.h) / P.a, (X[1] - P.k) / P.b];
// il riferimento mobile nel mondo: origine O′, unità (con segno) lungo x e y
export function movingFrame(P) {
  return { O: [-P.h / P.a, -P.k / P.b], ux: 1 / P.a, uy: 1 / P.b };
}

// l'equazione implicita della famiglia, valutata nelle coordinate (x, y) di chi guarda: F((x − h)/a, (y − k)/b)
export function residual(fam, P, x, y) {
  const F = family(fam);
  const [u, v] = baseOf(P, [x, y]);
  if (F.closed) return u * u + v * v - 1;
  return v - F.f(u);
}

// ---------- campionamento della curva (polilinee nel mondo, ritagliate al rettangolo [−X, X] × [−Y, Y]) ----------
export function samplePolylines(fam, P, rect, n = 240) {
  const F = family(fam);
  const { X, Y } = rect;
  const out = [];
  let cur = [];
  const flush = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  const inside = (p) => Math.abs(p[0]) <= X + 1e-9 && Math.abs(p[1]) <= Y + 1e-9;
  if (F.closed) {
    for (let i = 0; i <= n; i++) {
      const q = F.closed((2 * Math.PI * i) / n);
      const w = activeOf(P, q);
      if (inside(w)) cur.push(w);
      else flush();
    }
    flush();
    // una curva chiusa tutta dentro: l'ultimo punto coincide con il primo, nulla da unire
    return out;
  }
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const x = -X + (2 * X * i) / n;
    const y = P.b * F.f((x - P.h) / P.a) + P.k;
    if (!Number.isFinite(y)) {
      flush();
      prev = null;
      continue;
    }
    if (Math.abs(y) > Y) {
      // il tratto esce: chiude al bordo con un punto interpolato
      if (prev && Math.abs(prev[1]) <= Y) {
        const yb = Math.sign(y) * Y;
        const t = (yb - prev[1]) / (y - prev[1]);
        cur.push([prev[0] + t * (x - prev[0]), yb]);
      }
      flush();
      prev = [x, y];
      continue;
    }
    if (prev && Math.abs(prev[1]) > Y && cur.length === 0) {
      const yb = Math.sign(prev[1]) * Y;
      const t = (yb - prev[1]) / (y - prev[1]);
      cur.push([prev[0] + t * (x - prev[0]), yb]);
    }
    cur.push([x, y]);
    prev = [x, y];
  }
  flush();
  return out;
}

// distanza di un punto da un insieme di polilinee
export function distToPolylines(lines, p) {
  let best = Infinity;
  for (const L of lines) {
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1],
        b = L[i];
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      let t = l2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
      t = clamp(t, 0, 1);
      const d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
      if (d < best) best = d;
    }
  }
  return best;
}

// ritaglio di un segmento al rettangolo [−X, X] × [−Y, Y] (Liang–Barsky); null se fuori
export function clipSeg(a, b, X, Y) {
  let t0 = 0,
    t1 = 1;
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  for (const [p, q] of [
    [-dx, a[0] + X],
    [dx, X - a[0]],
    [-dy, a[1] + Y],
    [dy, Y - a[1]],
  ]) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    [a[0] + t0 * dx, a[1] + t0 * dy],
    [a[0] + t1 * dx, a[1] + t1 * dy],
  ];
}

// le rette della griglia del riferimento mobile: X = intero e Y = intero, nel mondo, ritagliate
export function frameGrid(P, rect, maxLines = 40) {
  const { X, Y } = rect;
  const out = { v: [], h: [] }; // v: rette X = c (verticali), h: rette Y = c (orizzontali)
  const fx = (c) => (c - P.h) / P.a; // ascissa nel mondo della retta X = c
  const fy = (c) => (c - P.k) / P.b;
  const range = (lo, hi, P0, s) => {
    // gli interi c con (c − P0)/s in [lo, hi]
    const c1 = P0 + s * lo,
      c2 = P0 + s * hi;
    const a = Math.ceil(Math.min(c1, c2) - 1e-9),
      b = Math.floor(Math.max(c1, c2) + 1e-9);
    const r = [];
    for (let c = a; c <= b && r.length < maxLines; c++) r.push(c);
    return r;
  };
  for (const c of range(-X, X, P.h, P.a)) out.v.push({ c, x: fx(c) });
  for (const c of range(-Y, Y, P.k, P.b)) out.h.push({ c, y: fy(c) });
  return out;
}

// ---------- prese ----------
// Una mano (attiva): il punto q della curva di base sotto la mano la segue: h = w − a·q.
// Due mani (attiva): per ogni asse a = Δw/Δq (se le mani erano abbastanza distanti su quell'asse), poi il punto medio
// segue il punto medio. Incrociare le mani cambia il segno di Δw: la curva si riflette.
// Passiva: le coordinate X del riferimento sotto la mano restano sotto la mano: h = X − a·w, a = ΔX/Δw (al contrario).
const MIN_SEP = 0.8; // unità del mondo: sotto questa distanza su un asse, quell'asse non si stira

function axisFit(mode, s0, h0, g, w) {
  // g: valori fissi della presa (q in attiva, X in passiva), w: posizioni attuali delle mani (mondo), una o due
  if (w.length === 1) {
    return mode === "active" ? { s: s0, h: w[0] - s0 * g[0] } : { s: s0, h: g[0] - s0 * w[0] };
  }
  const dg = g[1] - g[0],
    dw = w[1] - w[0];
  let s = s0;
  if (mode === "active") {
    // la separazione iniziale delle mani nel mondo era |s0·dg|
    if (Math.abs(s0 * dg) >= MIN_SEP) s = clampScale(dw / dg, s0);
  } else if (Math.abs(dg / s0) >= MIN_SEP) {
    s = clampScale(dg / (Math.abs(dw) < 1e-9 ? (dw < 0 ? -1e-9 : 1e-9) : dw), s0);
  }
  const gm = (g[0] + g[1]) / 2,
    wm = (w[0] + w[1]) / 2;
  return { s, h: mode === "active" ? wm - s * gm : gm - s * wm };
}

// holds: [{ g: [gx, gy], w: [wx, wy] }] (una o due mani); P0 i parametri all'inizio della presa
export function grabFit(mode, P0, holds) {
  const fx = axisFit(mode, P0.a, P0.h, holds.map((x) => x.g[0]), holds.map((x) => x.w[0]));
  const fy = axisFit(mode, P0.b, P0.k, holds.map((x) => x.g[1]), holds.map((x) => x.w[1]));
  return {
    h: clamp(fx.h, -LIM.h, LIM.h),
    k: clamp(fy.h, -LIM.k, LIM.k),
    a: fx.s,
    b: fy.s,
  };
}
// i valori fissi g di una presa in un punto w del mondo
export const grabKey = (mode, P, w) => (mode === "active" ? baseOf(P, w) : frameCoords(P, w));

// Maniglie: in attiva l'àncora (h, k) e le punte delle unità (h + a, k), (h, k + b); in passiva O′ e le punte di e₁, e₂.
export function handles(mode, P) {
  if (mode === "active")
    return { O: [P.h, P.k], X: [P.h + P.a, P.k], Y: [P.h, P.k + P.b] };
  const m = movingFrame(P);
  return { O: m.O, X: [m.O[0] + m.ux, m.O[1]], Y: [m.O[0], m.O[1] + m.uy] };
}
// trascinare una maniglia al punto w del mondo
export function dragHandle(mode, P, id, w) {
  const out = { ...P };
  if (mode === "active") {
    if (id === "O") {
      out.h = clamp(w[0], -LIM.h, LIM.h);
      out.k = clamp(w[1], -LIM.k, LIM.k);
    } else if (id === "X") out.a = clampScale(w[0] - P.h, P.a);
    else if (id === "Y") out.b = clampScale(w[1] - P.k, P.b);
    return out;
  }
  const m = movingFrame(P);
  if (id === "O") {
    out.h = clamp(-P.a * w[0], -LIM.h, LIM.h);
    out.k = clamp(-P.b * w[1], -LIM.k, LIM.k);
  } else if (id === "X") {
    // la punta di e₁ a distanza (con segno) d da O′: l'unità nuova è d, quindi a = 1/d; O′ resta dov'è
    out.a = clampScale(1 / (w[0] - m.O[0] || 1e-9), P.a);
    out.h = clamp(-out.a * m.O[0], -LIM.h, LIM.h);
  } else if (id === "Y") {
    out.b = clampScale(1 / (w[1] - m.O[1] || 1e-9), P.b);
    out.k = clamp(-out.b * m.O[1], -LIM.k, LIM.k);
  }
  return out;
}

// ---------- equazioni: modelli a nodi (disegnati da eqdraw.js, letti in chiaro da textOf) ----------
// Nodi: { v: "x" } variabile (corsivo), { t: " = " } testo, { p: "h", m } parametro trascinabile (m: "sub" scrive
// "− h" col segno giusto, "add" scrive "+ k", "val" il numero, "valp" il numero tra parentesi se negativo),
// { frac: [num, den] }, { paren: [...] }, { abs: [...] }, { sqrt: [...] }, { pow: [base, exp] }.
const v = (s) => ({ v: s });
const t = (s) => ({ t: s });
const p = (name, m) => ({ p: name, m });
// "div": (x − h)/a; "mul": a(x − h)
let FORM_NOW = "div";
const U = () =>
  FORM_NOW === "mul" ? [p("a", "val"), { paren: [v("x"), p("h", "sub")] }] : { frac: [[v("x"), p("h", "sub")], [p("a", "val")]] };
const W = () =>
  FORM_NOW === "mul" ? [p("b", "val"), { paren: [v("y"), p("k", "sub")] }] : { frac: [[v("y"), p("k", "sub")], [p("b", "val")]] };
const sq = (inner) => ({ pow: [[{ paren: [inner] }], [t("2")]] });

// Nella forma "mul" l'esplicita divide per b: b(y − k) = f(a(x − h)) dà y = f(a(x − h))/b + k.
// I numeri dei gettoni sono i valori mostrati (toShown).
export function equationModel(fam, form = "div") {
  FORM_NOW = form === "mul" ? "mul" : "div";
  try {
    return FORM_NOW === "mul" ? mulModel(fam) : divModel(fam);
  } finally {
    FORM_NOW = "div";
  }
}
function mulModel(fam) {
  const over = (top) => [v("y"), t(" = "), { frac: [top, [p("b", "val")]] }, p("k", "add")];
  switch (fam) {
    case "circle":
      return {
        implicit: [sq(U()), t(" + "), sq(W()), t(" = 1")],
        explicit: [v("y"), t(" = "), p("k", "val"), t(" ± "), { frac: [[{ sqrt: [t("1 − "), sq(U())] }], [p("b", "val")]] }],
      };
    case "sine":
      return { implicit: [...W(), t(" = sin"), { paren: [U()] }], explicit: over([t("sin"), { paren: [U()] }]) };
    case "abs":
      return { implicit: [...W(), t(" = "), { abs: [U()] }], explicit: over([{ abs: [U()] }]) };
    case "exp":
      return { implicit: [...W(), t(" = "), { pow: [[t("2")], [U()]] }], explicit: over([{ pow: [[t("2")], [U()]] }]) };
    case "line":
      return { implicit: [...W(), t(" = "), ...U()], explicit: over([...U()]) };
    default:
      return { implicit: [...W(), t(" = "), sq(U())], explicit: over([sq(U())]) };
  }
}
function divModel(fam) {
  switch (fam) {
    case "circle":
      return {
        implicit: [sq(U()), t(" + "), sq(W()), t(" = 1")],
        explicit: [v("y"), t(" = "), p("k", "val"), t(" ± "), p("b", "valp"), t("·"), { sqrt: [t("1 − "), sq(U())] }],
      };
    case "sine":
      return {
        implicit: [W(), t(" = sin"), { paren: [U()] }],
        explicit: [v("y"), t(" = "), p("b", "val"), t("·sin"), { paren: [U()] }, p("k", "add")],
      };
    case "abs":
      return {
        implicit: [W(), t(" = "), { abs: [U()] }],
        explicit: [v("y"), t(" = "), p("b", "val"), t("·"), { abs: [U()] }, p("k", "add")],
      };
    case "exp":
      return {
        implicit: [W(), t(" = "), { pow: [[t("2")], [U()]] }],
        explicit: [v("y"), t(" = "), p("b", "val"), t("·"), { pow: [[t("2")], [U()]] }, p("k", "add")],
      };
    case "line":
      return {
        implicit: [W(), t(" = "), U()],
        explicit: [v("y"), t(" = "), p("b", "val"), t("·"), U(), p("k", "add")],
      };
    default:
      return {
        implicit: [W(), t(" = "), sq(U())],
        explicit: [v("y"), t(" = "), p("b", "val"), t("·"), sq(U()), p("k", "add")],
      };
  }
}
// l'equazione di partenza (identità), per la "curva di base"
export const BASE_EQ = {
  parabola: "y = x²",
  circle: "x² + y² = 1",
  sine: "y = sin x",
  abs: "y = |x|",
  exp: "y = 2ˣ",
  line: "y = x",
};

// i numeri dell'equazione: sempre 2 decimali (il passo è 0,05), anche 1,00 e 0,00, così un numero che cambia non
// cambia larghezza e l'equazione non balla; segno meno vero, mai "−0,00" (fmt: la formattazione della lingua)
export function shortNum(x, fmt = (y) => y.toFixed(2)) {
  const s = fmt(Math.abs(x) < 0.005 ? 0 : x).replace(/^-/, "−");
  return /^−0[.,]?0*$/.test(s) ? s.slice(1) : s;
}
// il testo di un parametro nel suo ruolo
export function paramText(m, val, fmt) {
  const n = (x) => shortNum(x, fmt);
  if (m === "sub") return val < 0 ? ` + ${n(-val)}` : ` − ${n(val)}`;
  if (m === "add") return val < 0 ? ` − ${n(-val)}` : ` + ${n(val)}`;
  if (m === "valp" && val < 0) return `(${n(val)})`;
  return n(val);
}
// in chiaro (lettori di schermo, la testata della finestra)
export function textOf(nodes, P, fmt) {
  const one = (nd) => {
    if (Array.isArray(nd)) return nd.map(one).join("");
    if (nd.v) return nd.v;
    if (nd.t !== undefined) return nd.t;
    if (nd.p) return paramText(nd.m, P[nd.p], fmt);
    if (nd.frac) return `(${one(nd.frac[0])})/(${one(nd.frac[1])})`;
    if (nd.paren) return `(${one(nd.paren)})`;
    if (nd.abs) return `|${one(nd.abs)}|`;
    if (nd.sqrt) return `√(${one(nd.sqrt)})`;
    if (nd.pow) {
      const e = one(nd.pow[1]);
      return one(nd.pow[0]) + (e === "2" ? "²" : `^(${e})`);
    }
    return "";
  };
  return one(nodes).replace(/\s+/g, " ").trim();
}
// i parametri che compaiono in un modello, in ordine di lettura
export function paramsIn(nodes) {
  const out = [];
  const walk = (nd) => {
    if (Array.isArray(nd)) return nd.forEach(walk);
    if (nd.p) out.push(nd.p);
    for (const k of ["frac", "paren", "abs", "sqrt", "pow"]) if (nd[k]) walk(nd[k]);
  };
  walk(nodes);
  return out;
}

// ---------- stato nel link ----------
export function readState(hash) {
  const q = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  if (!q.has("p") && !q.has("h")) return null;
  const num = (k, d) => {
    const x = parseFloat(q.get(k));
    return Number.isFinite(x) ? x : d;
  };
  const fam = FAMILY_IDS.includes(q.get("p")) ? q.get("p") : "parabola";
  const form = q.get("f") === "mul" ? "mul" : "div";
  const sh = {
    h: clamp(num("h", 0), -LIM.h, LIM.h),
    k: clamp(num("k", 0), -LIM.k, LIM.k),
    a: clampShown("a", num("a", 1), 1, form),
    b: clampShown("b", num("b", 1), 1, form),
  };
  return { fam, form, ...fromShown(sh, form) };
}
// nel link i valori come sono scritti nell'equazione (nella forma "mul" a = 0,5 e non 2)
export function writeState(S) {
  const q = new URLSearchParams();
  q.set("p", S.fam);
  const form = S.form === "mul" ? "mul" : "div";
  if (form === "mul") q.set("f", "mul");
  const sh = toShown(S, form);
  for (const k of PARAMS) if (Math.abs(sh[k] - IDENTITY[k]) > 1e-9) q.set(k, String(+sh[k].toFixed(3)));
  return q.toString();
}
