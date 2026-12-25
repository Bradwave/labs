// Signal Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { N, T, FS, FMAX, build, transform, turned, spectrum, fft, filtered, analytic, timeFrequency, shortTime, sigmaAt, render, phase, envelope, peaks, sampled, rebuilt, sampledSpectrum, alias, resample, read, write, wound, FINE, peakOf, RISE } from "../js/model.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e * (1 + Math.abs(b)), `${a} ≠ ${b}`);
const part = (p = {}) => ({ kind: "sine", f: 5, f2: 15, a: 1, env: "all", t0: 0, w: 1, ...p });
const mag = (x, f) => Math.hypot(...transform(x, f));

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("a sine of amplitude a gives a peak of height a at its frequency", () => {
  const x = build([part({ a: 0.7 })]);
  near(mag(x, 5), 0.7);
  assert.ok(mag(x, 7) < 0.02);
});
test("with the clock from the beginning the transform has the same size and turns", () => {
  const a = transform(build([part()]), 5.1),
    b = turned(a, 5.1);
  near(Math.hypot(...b), Math.hypot(...a));
  near(turned([1, 0], 0.125)[1], -1);
});
test("a square wave has only odd harmonics, 4/πk", () => {
  const x = build([part({ kind: "square", f: 3 })]);
  near(mag(x, 3), 4 / Math.PI);
  near(mag(x, 9), 4 / Math.PI / 3);
  assert.ok(mag(x, 6) < 1e-6);
});
test("the FFT and its inverse give the signal back, and agree with the direct sum", () => {
  const x = build([part(), part({ f: 9, a: 0.3, env: "gauss", t0: 0.5 })], 0.2),
    re = Float64Array.from(x),
    im = new Float64Array(N);
  fft(re, im);
  near((2 / N) * Math.hypot(re[36], im[36]), mag(x, 9));
  fft(re, im, true);
  for (let i = 0; i < N; i += 37) near(re[i], x[i], 1e-9);
});
test("the filter keeps what is in the band and removes the rest; stop does the opposite", () => {
  const a = build([part()]),
    x = build([part(), part({ f: 12 })]),
    pass = filtered(x, { shape: "box", fc: 5, fw: 2, stop: false }),
    stop = filtered(x, { shape: "box", fc: 12, fw: 2, stop: true });
  for (let i = 0; i < N; i += 29) {
    near(pass.x[i], a[i], 1e-6);
    near(stop.x[i], a[i], 1e-6);
  }
  near(pass.kept, 0.5);
});
test("a Gaussian pulse twice as long has a spectrum twice as narrow", () => {
  const width = (w) => {
    const s = spectrum(build([part({ f: 10, env: "gauss", w })]), 2400),
      top = Math.max(...s.map((q) => q.m)),
      on = s.filter((q) => q.m > top / 2);
    return on.at(-1).f - on[0].f;
  };
  near(width(0.4) / width(0.8), 2, 0.02);
});
test("a chirp: instantaneous frequency from f to f2", () => {
  const c = part({ kind: "chirp", f: 4, f2: 16 });
  near(phase(c, -2)[1], 4);
  near(phase(c, 2)[1], 16);
  near((phase(c, 0.5001)[0] - phase(c, 0.4999)[0]) / 0.0002, phase(c, 0.5)[1]);
  const x = build([c]);
  for (const [t, f] of [[-1, 7], [1, 13]]) assert.ok(shortTime(x, t, f, 0.2) > 3 * shortTime(x, t, 20 - f, 0.2));
});
test("the analytic signal has no negative frequencies: its size is the envelope", () => {
  const [re, im] = analytic(build([part({ a: 0.8 })]));
  near(Math.hypot(re[200], im[200]), 0.8);
});
test("time–frequency pictures: the brightest point is where the note is", () => {
  const x = build([part({ f: 6, env: "gauss", t0: -1, w: 0.6 })]);
  for (const how of ["gabor", "double", "wave", "wigner"]) {
    const p = timeFrequency(x, how, 0.2, 80, 60);
    let k = 0;
    p.v.forEach((v, i) => v > p.v[k] && (k = i));
    near((((k % 80) + 0.5) / 80 - 0.5) * T, -1, 0.05);
    near(((Math.floor(k / 80) + 0.5) / 60) * FMAX, 6, 0.06);
  }
  assert.ok(sigmaAt("wave", 0.2, 12) < sigmaAt("wave", 0.2, 6));
});
test("the sound never goes over 1, and the filter silences what it removes", () => {
  const y = render([part({ kind: "saw", a: 1.5 }), part({ f: 9 })], 0, null, 55, 4000);
  assert.ok(y.every((v) => Math.abs(v) <= 1));
  const z = render([part({ f: 9 })], 0, { shape: "box", fc: 5, fw: 2, stop: false }, 55, 4000);
  assert.ok(z.every((v) => v === 0));
  near(envelope(part({ env: "gauss", w: 1 }), 0.5), Math.exp(-0.5));
});
test("peaks: two sines give two rows, whatever their side lobes", () => {
  const p = peaks(spectrum(build([{ kind: "sine", f: 5, a: 1, env: "all" }, { kind: "sine", f: 9, a: 0.6, env: "all" }])));
  assert.equal(p.length, 2);
  assert.ok(Math.abs(p[0].f - 5) < 0.03 && Math.abs(p[1].f - 9) < 0.03);
  assert.ok(Math.abs(p[0].m - 1) < 0.05 && Math.abs(p[1].m - 0.6) < 0.05);
});
test("sampling: enough samples give the signal back, too few a slower one", () => {
  const x = build([{ kind: "sine", f: 5.3, a: 1, env: "gauss", t0: 0, w: 1.4 }]);
  assert.ok(Math.abs(resample(x, 0.013) - Math.sin(2 * Math.PI * 5.3 * 0.013) * Math.exp(-(0.013 ** 2) / (2 * 0.49))) < 2e-3);
  const back = rebuilt(sampled(x, 16), 16);
  assert.ok(Math.max(...back.map((v, i) => Math.abs(v - x[i]))) < 0.02);
  assert.equal(alias(11, 14), 3);
  assert.equal(alias(5, 14), 5);
  assert.equal(alias(30, 14), 2);
  const sp = sampledSpectrum(sampled(build([{ kind: "sine", f: 11, a: 1, env: "all" }]), 14), 14),
    at = (f) => sp.reduce((a, b) => (Math.abs(b[0] - f) < Math.abs(a[0] - f) ? b : a))[1];
  assert.ok(Math.abs(at(3) - at(11)) < 0.05 && at(3) > 0.9);
});
test("the link: what is usual is left out, older links still read, the rest comes back", () => {
  const old = "sine,5,1,all;sine,9,0.6,all";
  assert.equal(write(read(old)), old);
  assert.deepEqual(read("sine,5,1,box,-1,2")[0], { kind: "sine", f: 5, a: 1, env: "box", t0: -1, w: 2, f2: 15, ph: 0, off: 0 });
  assert.equal(read("chirp,2,1,all,0,1,18")[0].f2, 18);
  const s = "square,3,0.5,note,-0.5,1.2,15,90,1";
  assert.equal(write(read(s)), s);
  assert.equal(read("none").length, 0);
  assert.equal(read("sine,x;blob,3;sine,4").length, 1);
  assert.equal(read(Array(9).fill("sine,4,1,all").join(";")).length, 6);
});
test("phase moves the wave and turns the transform, and leaves the spectrum as it was", () => {
  const a = build([part()]),
    b = build([part({ ph: 90 })]);
  near(b[N / 2], 1);
  near(a[N / 2], 0);
  near(mag(a, 5), mag(b, 5));
  const [p, q] = [transform(a, 5), transform(b, 5)];
  assert.ok(Math.abs(p[0] * q[0] + p[1] * q[1]) < 1e-6);
});
test("a note starts at t0, rises at once and fades", () => {
  const n = { env: "note", t0: -1, w: 1 };
  assert.equal(envelope(n, -1.01), 0);
  near(envelope(n, -1 + RISE), 1);
  assert.ok(envelope(n, 0) < 0.07 && envelope(n, 0) > 0.04);
});
test("peakOf is the height of the peak in the spectrum", () => {
  for (const c of [part({ a: 0.7 }), part({ env: "gauss", w: 0.6 }), part({ env: "box", w: 1.5, t0: 1 }), part({ kind: "square", f: 4 }), part({ env: "note", f: 12, w: 2, t0: -1 })]) near(peakOf(c), mag(build([c]), c.f), 0.03);
});
test("the centre of mass of the wound signal is half the transform", () => {
  const x = build([part({ ph: 40 }), part({ f: 9, a: 0.5 })]),
    w = wound(x, 5).filter((_, i) => i % FINE === 0),
    [re, im] = turned(transform(x, 5), 5);
  near(w.reduce((s, p) => s + p[0], 0) / N, re / 2, 1e-6);
  near(w.reduce((s, p) => s + p[1], 0) / N, im / 2, 1e-6);
});
