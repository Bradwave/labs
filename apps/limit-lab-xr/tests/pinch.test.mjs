// Limit Lab XR · tests/pinch.test.mjs
// Il calibro provato con una mano finta: tremore, rumore del tracciamento, salti, occlusioni, dita di spessore diverso.
// Non sostituisce la prova su un visore vero, ma fissa il comportamento.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Caliper, OneEuro1, PINCH } from "../js/pinch.js";

const DT = 1 / 72;
// rumore ripetibile (gaussiano)
function rng(seed) {
  let s = seed >>> 0;
  const u = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}
// una mano: gap(t) = lo spazio vero tra le dita, perp(t) = distanza dall'asse
function play(cal, { T, gap, perp = () => 0.01, skin = 0.013, noise = 0.0008, tremor = 0.0004, seed = 1, w0, ok = () => true, glitch = () => 0, locked = false, zoom }) {
  const n = rng(seed), out = [], evs = [];
  let w = w0;
  for (let i = 0; i * DT < T; i++) {
    const t = i * DT;
    const a = skin + Math.max(0, gap(t)) + noise * n() + tremor * Math.sin(2 * Math.PI * 9 * t) + glitch(i);
    const ev = cal.step({ dt: DT, ok: ok(t), a, perp: perp(t), along: 0, align: 0.95, speed: 0.05, w, locked });
    if (cal.w !== null) w = cal.w;
    if (ev) evs.push([ev, +t.toFixed(2)]);
    if ((ev === "dive" || ev === "surface") && zoom) w = zoom(ev, w);
    out.push({ t, w, st: cal.state, gap: gap(t) });
  }
  return { out, evs, w };
}
const names = (r) => r.evs.map((e) => e[0]);

test("One Euro: starts on the value, converges, follows a ramp closely", () => {
  const f = new OneEuro1(PINCH.minCut, PINCH.beta, PINCH.dCut, PINCH.v0);
  assert.equal(f.next(0.05, DT), 0.05);
  let y = 0;
  for (let i = 1; i <= 40; i++) y = f.next(0.05 + 0.3 * i * DT, DT);
  const lag = (0.05 + 0.3 * 40 * DT - y) / 0.3;
  assert.ok(lag < 0.03, `lag ${(lag * 1000).toFixed(0)} ms at 0.3 m/s`);
});

test("held still: the tremor and the tracking noise do not reach the interval", () => {
  const r = play(new Caliper(), { T: 5, gap: () => 0.06, w0: 0.06 });
  assert.deepEqual(names(r), ["catch"]);
  const tail = r.out.filter((o) => o.t > 1).map((o) => o.w);
  const pp = Math.max(...tail) - Math.min(...tail);
  assert.ok(pp < 0.0012, `peak to peak ${(pp * 1000).toFixed(2)} mm`);
  assert.ok(Math.abs(tail[tail.length - 1] - 0.06) < 0.0015);
});

test("the interval is the true gap between the fingers, for thin and thick fingers, and follows a quick pinch", () => {
  for (const skin of [0.008, 0.013, 0.018]) {
    const cal = new Caliper();
    // prima si chiudono le dita una volta: il calibro impara lo spessore
    const g = (t) => (t < 1 ? 0.05 * (1 - t) : t < 1.7 ? 0 : t < 2.2 ? 0.12 * (t - 1.7) : 0.06);
    play(cal, { T: 2.5, gap: g, skin, perp: () => 0.2, w0: 0.05 });
    assert.ok(Math.abs(cal.skin - skin) < 0.0025, `skin ${cal.skin.toFixed(4)} for ${skin}`);
    const r = play(cal, { T: 4, skin, w0: 0.06, gap: (t) => 0.045 + 0.015 * Math.cos(2 * Math.PI * 0.8 * t) });
    const err = r.out.filter((o) => o.t > 0.6).map((o) => Math.abs(o.w - o.gap));
    assert.ok(Math.max(...err) < 0.006, `max error ${(Math.max(...err) * 1000).toFixed(1)} mm (skin ${skin})`);
  }
});

test("catch: never a jump; not while passing by; not while the fingers are far from the ends", () => {
  // le dita più larghe dell'intervallo si chiudono fino a toccarlo
  const cal = new Caliper();
  const r = play(cal, { T: 3, w0: 0.04, gap: (t) => (t < 1 ? 0.08 : Math.max(0.03, 0.08 - 0.04 * (t - 1))) });
  assert.deepEqual(names(r), ["catch"]);
  assert.ok(r.evs[0][1] > 1.5, "only when they reach the ends");
  for (let i = 1; i < r.out.length; i++) assert.ok(Math.abs(r.out[i].w - r.out[i - 1].w) < 0.0025, "no jump");
  // ferma, larga il doppio: non prende niente e non cambia niente
  const q = play(new Caliper(), { T: 3, w0: 0.03, gap: () => 0.07 });
  assert.deepEqual(names(q), []);
  assert.equal(q.w, 0.03);
  // una mano lontana dall'asse
  assert.deepEqual(names(play(new Caliper(), { T: 2, w0: 0.05, gap: () => 0.05, perp: () => 0.08 })), []);
});

test("an interval too wide for a hand is taken open, by closing", () => {
  const r = play(new Caliper(), { T: 3, w0: 0.16, gap: (t) => (t < 0.6 ? 0.085 : Math.max(0.05, 0.085 - 0.05 * (t - 0.6))) });
  assert.deepEqual(names(r), ["catch"]);
  assert.ok(Math.abs(r.w - 0.05) < 0.004, `ends at the fingers: ${r.w}`);
});

test("letting go gives back the value from before the hand left", () => {
  // la mano si allontana aprendosi: 0,2 m/s via dall'asse, le dita passano da 3 a 9 cm
  const go = (t) => Math.max(0, t - 2);
  for (const seed of [1, 2, 3, 4]) {
    const r = play(new Caliper(), { T: 3, seed, w0: 0.03, gap: (t) => 0.03 + Math.min(0.06, 0.4 * go(t)), perp: (t) => 0.01 + 0.25 * go(t) });
    assert.deepEqual(names(r), ["catch", "drop"]);
    assert.ok(Math.abs(r.w - 0.03) < 0.002, `seed ${seed}: ${(r.w * 1000).toFixed(1)} mm`);
  }
  // prima apre le dita di scatto, poi si allontana
  const r = play(new Caliper(), { T: 3, w0: 0.03, gap: (t) => 0.03 + Math.min(0.06, 0.6 * go(t)), perp: (t) => 0.01 + 0.3 * Math.max(0, t - 2.2) });
  assert.ok(Math.abs(r.w - 0.03) < 0.003, `fling: ${(r.w * 1000).toFixed(1)} mm`);
  // ma se apre con calma, e poi si toglie, vale l'apertura
  const s = play(new Caliper(), { T: 5, w0: 0.03, gap: (t) => 0.03 + Math.min(0.04, 0.05 * go(t)), perp: (t) => 0.01 + 0.3 * Math.max(0, t - 4) });
  assert.ok(Math.abs(s.w - 0.07) < 0.003, `slow opening kept: ${(s.w * 1000).toFixed(1)} mm`);
});

test("closed fingers dive: the interval grows back under the hand and is caught again by opening", () => {
  const zoom = (ev) => (ev === "dive" ? 0.045 : 0.045);
  const g = (t) => (t < 1 ? 0.04 - 0.04 * t : t < 2 ? 0 : t < 3 ? 0.05 * (t - 2) : t < 4 ? 0.05 * (4 - t) : 0);
  const r = play(new Caliper(), { T: 4.8, w0: 0.04, gap: g, zoom });
  assert.deepEqual(names(r).slice(0, 4), ["catch", "dive", "catch", "dive"]);
  const w = r.out.map((o) => o.w);
  // tra il tuffo e la nuova presa l'intervallo sta fermo
  const a = r.evs[1][1], b = r.evs[2][1];
  for (const o of r.out) if (o.t > a + DT && o.t < b) assert.equal(o.w, 0.045);
  assert.ok(Math.min(...w) >= PINCH.wMin);
  // anche con dita più spesse di quelle previste
  for (const skin of [0.008, 0.018]) assert.ok(names(play(new Caliper(), { T: 2, skin, w0: 0.04, gap: (t) => Math.max(0, 0.04 - 0.04 * t), zoom })).includes("dive"), `skin ${skin}`);
});

test("a small gap held on purpose does not dive and does not drift", () => {
  const cal = new Caliper();
  play(cal, { T: 2.5, gap: (t) => Math.abs(0.05 * Math.cos((Math.PI / 2) * t)), perp: () => 0.2, w0: 0.05 });
  const r = play(cal, { T: 5, w0: 0.01, gap: () => 0.01 });
  assert.deepEqual(names(r), ["catch"]);
  assert.ok(Math.abs(r.w - 0.01) < 0.002, `${(r.w * 1000).toFixed(1)} mm`);
});

test("open wide and still: back up", () => {
  const r = play(new Caliper(), { T: 3, w0: 0.05, gap: (t) => Math.min(0.095, 0.05 + 0.05 * t), zoom: () => 0.045 });
  assert.deepEqual(names(r), ["catch", "surface"]);
});

test("glitches and short losses keep the hold; a long one lets go with the last value", () => {
  const g = play(new Caliper(), { T: 3, w0: 0.05, gap: () => 0.05, glitch: (i) => (i % 60 === 40 || i % 60 === 41 ? 0.06 : 0) });
  assert.deepEqual(names(g), ["catch"]);
  assert.ok(Math.max(...g.out.map((o) => o.w)) < 0.053);
  const s = play(new Caliper(), { T: 3, w0: 0.05, gap: (t) => (t < 1.5 ? 0.05 : 0.055), ok: (t) => t < 1.3 || t > 1.6 });
  assert.deepEqual(names(s), ["catch"]);
  for (let i = 1; i < s.out.length; i++) assert.ok(Math.abs(s.out[i].w - s.out[i - 1].w) < 0.0025);
  const l = play(new Caliper(), { T: 3, w0: 0.05, gap: () => 0.05, ok: (t) => t < 1.3 });
  assert.deepEqual(names(l), ["catch", "drop"]);
  assert.ok(Math.abs(l.w - 0.05) < 0.0015);
});

test("a locked interval refuses once per approach and never moves", () => {
  const r = play(new Caliper(), { T: 3, w0: 0.05, gap: (t) => 0.05 - 0.01 * t, locked: true });
  assert.deepEqual(names(r), ["refuse"]);
  assert.equal(r.w, 0.05);
});
