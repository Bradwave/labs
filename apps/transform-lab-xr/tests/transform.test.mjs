// Transform Lab XR · tests/transform.test.mjs
// La matematica pura di js/transform.js: le due viste danno la stessa equazione, le prese, le maniglie, i testi.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FAMILY_IDS,
  family,
  IDENTITY,
  activeOf,
  frameCoords,
  worldOfFrame,
  movingFrame,
  residual,
  samplePolylines,
  distToPolylines,
  clipSeg,
  frameGrid,
  grabFit,
  grabKey,
  handles,
  dragHandle,
  nudge,
  setParam,
  clampScale,
  equationModel,
  textOf,
  paramsIn,
  paramText,
  shortNum,
  readState,
  scrubValue,
  foldScale,
  unfoldScale,
  writeState,
  quantize,
  toShown,
  SHOWN,
} from "../js/transform.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const SAMPLES = [
  { h: 2, k: 1, a: 1, b: 1 },
  { h: -1.5, k: 0.5, a: 2, b: 0.5 },
  { h: 0.3, k: -2, a: -1, b: 1.5 },
  { h: 1, k: 1, a: 0.5, b: -2 },
];
// punti della curva di base (sulla curva F = 0)
function basePoints(fam) {
  const F = family(fam);
  const out = [];
  for (let i = 0; i < 12; i++) {
    const s = -1.4 + (2.8 * i) / 11;
    out.push(F.closed ? F.closed(s * 2) : [s, F.f(s)]);
  }
  return out;
}

test("vista attiva: la curva spostata soddisfa F((x − h)/a, (y − k)/b) = 0", () => {
  for (const fam of FAMILY_IDS)
    for (const P of SAMPLES)
      for (const q of basePoints(fam)) {
        assert.ok(Math.abs(residual(fam, IDENTITY, q[0], q[1])) < 1e-9);
        const w = activeOf(P, q);
        near(residual(fam, P, w[0], w[1]), 0, 1e-9);
      }
});

test("vista passiva: la curva ferma, letta nel riferimento mobile, ha la stessa equazione", () => {
  for (const fam of FAMILY_IDS)
    for (const P of SAMPLES)
      for (const w of basePoints(fam)) {
        const X = frameCoords(P, w);
        near(residual(fam, P, X[0], X[1]), 0, 1e-9);
      }
});

test("il riferimento mobile: origine in (−h/a, −k/b), unità 1/a e 1/b", () => {
  for (const P of SAMPLES) {
    const m = movingFrame(P);
    const o = worldOfFrame(P, [0, 0]);
    near(o[0], m.O[0]);
    near(o[1], m.O[1]);
    const e1 = worldOfFrame(P, [1, 0]);
    near(e1[0] - m.O[0], m.ux);
    near(m.ux, 1 / P.a);
  }
  // solo traslazione: il riferimento va dalla parte opposta della curva
  const m = movingFrame({ h: 2, k: 1, a: 1, b: 1 });
  assert.deepEqual(m.O, [-2, -1]);
});

test("campionamento: punti sulla curva e dentro il rettangolo", () => {
  const rect = { X: 6, Y: 4.5 };
  for (const fam of FAMILY_IDS)
    for (const P of SAMPLES) {
      const L = samplePolylines(fam, P, rect, 200);
      assert.ok(L.length > 0, fam);
      for (const line of L)
        for (const [x, y] of line) {
          assert.ok(Math.abs(x) <= 6 + 1e-9 && Math.abs(y) <= 4.5 + 1e-9);
          // i punti di bordo interpolati sono vicini alla curva, gli altri esatti
          const r = residual(fam, P, x, y);
          assert.ok(Math.abs(r) < 0.6, `${fam} ${r}`);
        }
    }
  near(distToPolylines([[[0, 0], [2, 0]]], [1, 1]), 1);
});

test("ritaglio dei segmenti e griglia del riferimento", () => {
  assert.equal(clipSeg([-10, 10], [10, 10], 6, 4.5), null);
  const s = clipSeg([-10, 0], [10, 0], 6, 4.5);
  assert.deepEqual(s, [[-6, 0], [6, 0]]);
  const g = frameGrid({ h: 0, k: 0, a: 1, b: 1 }, { X: 3, Y: 2 });
  assert.deepEqual(g.v.map((x) => x.c), [-3, -2, -1, 0, 1, 2, 3]);
  const g2 = frameGrid({ h: 1, k: 0, a: 2, b: 1 }, { X: 3, Y: 2 });
  for (const l of g2.v) assert.ok(Math.abs(l.x) <= 3 + 1e-9);
  assert.ok(g2.v.some((l) => l.c === 0 && Math.abs(l.x + 0.5) < 1e-9));
});

test("presa attiva: con una mano il punto afferrato segue la mano", () => {
  const P0 = { h: 1, k: 0, a: 2, b: 1 };
  const w0 = [3, 2];
  const g = grabKey("active", P0, w0);
  const P = grabFit("active", P0, [{ g, w: [4, 1] }]);
  assert.equal(P.a, 2);
  const w = activeOf(P, g);
  near(w[0], 4);
  near(w[1], 1);
});

test("presa attiva: due mani che si allontanano dilatano, incrociate riflettono", () => {
  const P0 = { ...IDENTITY };
  const g1 = grabKey("active", P0, [-1, 0]),
    g2 = grabKey("active", P0, [1, 2]);
  const P = grabFit("active", P0, [
    { g: g1, w: [-2, 0] },
    { g: g2, w: [2, 4] },
  ]);
  near(P.a, 2);
  near(P.b, 2);
  near(P.h, 0);
  const R = grabFit("active", P0, [
    { g: g1, w: [1, 0] },
    { g: g2, w: [-1, 2] },
  ]);
  near(R.a, -1);
  near(R.b, 1);
  // mani allineate in verticale: l'asse x non si stira
  const V = grabFit("active", P0, [
    { g: grabKey("active", P0, [0, -1]), w: [0.3, -2] },
    { g: grabKey("active", P0, [0, 1]), w: [0.3, 2] },
  ]);
  near(V.a, 1);
  near(V.b, 2);
});

test("presa passiva: allargare il riferimento con due mani riduce a (al contrario)", () => {
  const P0 = { ...IDENTITY };
  const g1 = grabKey("passive", P0, [-1, -1]),
    g2 = grabKey("passive", P0, [1, 1]);
  const P = grabFit("passive", P0, [
    { g: g1, w: [-2, -2] },
    { g: g2, w: [2, 2] },
  ]);
  near(P.a, 0.5);
  near(P.b, 0.5);
  // una mano: spostare il riferimento a destra di 2 vuol dire h = −2 (la curva, vista da lì, è a sinistra)
  const T = grabFit("passive", P0, [{ g: grabKey("passive", P0, [0, 0]), w: [2, 0] }]);
  near(T.h, -2);
  near(movingFrame(T).O[0], 2);
});

test("maniglie: trascinarle cambia un solo parametro alla volta", () => {
  const P = { h: 1, k: 1, a: 1, b: 1 };
  assert.deepEqual(handles("active", P).X, [2, 1]);
  near(dragHandle("active", P, "X", [3, 1]).a, 2);
  near(dragHandle("active", P, "X", [0, 1]).a, -1);
  const Q = dragHandle("passive", P, "X", [-1 + 2, -1]);
  near(Q.a, 0.5);
  near(movingFrame(Q).O[0], -1); // O′ resta ferma
  const R = dragHandle("passive", P, "O", [2, 0]);
  near(R.h, -2);
});

test("dilatazioni: lo zero non si raggiunge, si salta alla simmetria", () => {
  assert.equal(clampScale(0.1), 0.25);
  assert.equal(clampScale(-0.1), -0.25);
  assert.equal(clampScale(9), 3);
  let P = { ...IDENTITY, a: 0.3 };
  P = nudge(P, "a", -0.1);
  near(P.a, 0.25);
  P = nudge(P, "a", -0.1);
  near(P.a, -0.25);
  P = nudge(P, "a", 0.1);
  near(P.a, 0.25);
  near(nudge({ ...IDENTITY }, "h", 9).h, 4);
  near(setParam(IDENTITY, "h", 1.234).h, 1.25);
});

test("trascinare un numero: continuo, e a, b passano per la simmetria senza toccare lo zero", () => {
  near(scrubValue("h", 1, 0.5), 1.5);
  near(scrubValue("h", 3.9, 1), 4);
  near(scrubValue("a", 1, -0.5), 0.5);
  near(scrubValue("a", 0.5, -0.25), 0.25);
  near(scrubValue("a", 0.5, -0.35), -0.35);
  near(scrubValue("b", -1, 1.25), 0.75);
  near(foldScale(0, -1), -0.25);
  near(unfoldScale(-0.25), 0);
});

test("testi delle equazioni: il segno della traslazione e i parametri trascinabili", () => {
  const fmt = (x) => x.toFixed(2);
  const m = equationModel("parabola");
  const P = { h: 2, k: -1, a: 1, b: 1 };
  assert.equal(textOf(m.implicit, P, fmt), "(y + 1.00)/(1.00) = ((x − 2.00)/(1.00))²");
  assert.equal(textOf(m.explicit, P, fmt), "y = 1.00·((x − 2.00)/(1.00))² − 1.00");
  assert.deepEqual(paramsIn(m.implicit), ["k", "b", "h", "a"]);
  for (const fam of FAMILY_IDS) {
    for (const f of ["div", "mul"]) {
      const e = equationModel(fam, f);
      for (const form of [e.implicit, e.explicit]) assert.deepEqual([...new Set(paramsIn(form))].sort(), ["a", "b", "h", "k"]);
    }
  }
  assert.equal(paramText("sub", -3, fmt), " + 3.00");
  assert.equal(paramText("valp", -2, fmt), "(−2.00)");
});

test("numeri: sempre due decimali, la stessa larghezza mentre cambiano", () => {
  const fmt = (x) => x.toFixed(2);
  assert.equal(shortNum(0.5, fmt), "0.50");
  assert.equal(shortNum(2, fmt), "2.00");
  assert.equal(shortNum(-0, fmt), "0.00");
  assert.equal(shortNum(-0.001, fmt), "0.00");
  assert.equal(shortNum(-1.25, fmt), "−1.25");
  assert.equal(shortNum(0.5, (x) => x.toFixed(2).replace(".", ",")), "0,50");
  const widths = new Set();
  for (let v = 0; v <= 3; v += 0.05) widths.add(shortNum(v, fmt).length);
  assert.deepEqual([...widths], [4]);
});

test("arrotondamento con isteresi: un valore che trema attorno a metà passo non salta", () => {
  const P0 = { h: 1, k: 0, a: 1, b: 1 };
  // 1,03 e 1,035 sono vicini a 1 (metà passo 0,025 più l'isteresi): resta 1
  near(quantize({ ...P0, h: 1.03 }, P0).h, 1);
  near(quantize({ ...P0, h: 1.035 }, P0).h, 1);
  // più in là passa al passo successivo, poi tornando un poco indietro resta lì
  const P1 = quantize({ ...P0, h: 1.045 }, P0);
  near(P1.h, 1.05);
  near(quantize({ ...P1, h: 1.02 }, P1).h, 1.05);
  // a e b: attraversare lo zero salta il buco e riflette
  near(quantize({ ...P0, a: -0.1 }, P0).a, -0.25);
  // un passo di tastiera (0,05) passa sempre
  near(quantize({ ...P0, h: 1.05 }, P0).h, 1.05);
  near(quantize({ ...P0, h: 0 }, { ...P0, h: 0.05 }).h, 0);
});

test("forma a(x − h): a è 1/fattore, arrotondato nei valori scritti", () => {
  const fmt = (x) => x.toFixed(2);
  const P = { h: 2, k: -1, a: 2, b: -0.5 }; // fattori: larga il doppio, schiacciata e riflessa in verticale
  const sh = toShown(P, "mul");
  near(sh.a, 0.5);
  near(sh.b, -2);
  const m = equationModel("parabola", "mul");
  assert.equal(textOf(m.implicit, sh, fmt), "−2.00(y + 1.00) = (0.50(x − 2.00))²");
  assert.equal(textOf(m.explicit, sh, fmt), "y = ((0.50(x − 2.00))²)/(−2.00) − 1.00");
  // stessa curva nelle due forme: il punto (x, y) soddisfa entrambe
  const x = 3.3, y = ((x - 2) / 2) ** 2 * -0.5 - 1;
  near(-2 * (y + 1), (0.5 * (x - 2)) ** 2);
  // passare alla forma "mul" riarrotonda 1/fattore al passo: a = 1,5 → 0,6667 → 0,65
  const Q = quantize({ ...P, a: 1.5 }, { ...P, a: 1.5 }, "mul");
  near(toShown(Q, "mul").a, 0.65);
  // limiti dei valori scritti in "mul": 0,35 ≤ |a| ≤ 4, e il trascinamento salta il buco
  near(scrubValue("a", 0.4, -0.05, "mul"), 0.35);
  near(scrubValue("a", 0.4, -0.1, "mul"), -0.4);
  near(scrubValue("a", 3.9, 1, "mul"), SHOWN.mul.max);
});

test("link: lettura difensiva e scrittura dei soli valori cambiati", () => {
  assert.equal(readState("#x=1"), null);
  const s = readState("#p=sine&h=2&a=0&b=nope");
  assert.equal(s.fam, "sine");
  assert.equal(s.h, 2);
  assert.equal(s.a, 0.25);
  assert.equal(s.b, 1);
  assert.equal(writeState({ fam: "circle", ...IDENTITY }), "p=circle");
  const back = readState("#" + writeState({ fam: "exp", h: -1.5, k: 0, a: 2, b: -1 }));
  assert.deepEqual(back, { fam: "exp", form: "div", h: -1.5, k: 0, a: 2, b: -1 });
  // nella forma "mul" il link scrive i valori come nell'equazione
  const w = writeState({ fam: "line", form: "mul", h: 0, k: 0, a: 2, b: 1 });
  assert.equal(w, "p=line&f=mul&a=0.5");
  const r = readState("#" + w);
  assert.equal(r.form, "mul");
  near(r.a, 2);
});
