// Derivative Lab · tests/app.test.mjs
// The functions and their derivatives, the difference quotient and its one-sided limits, slopes recorded in bins and
// their score, velocity and acceleration of a recorded motion, the motion targets, links, and the strings.
import test from "node:test";
import assert from "node:assert/strict";
import { FUNCS, FUNC_IDS, isKink } from "../js/functions.js";
import { quotient, sideLimits, SlopeBins, derive, TARGETS, TARGET_IDS, matchError, RAIL } from "../js/calculus.js";
import { S, DEFAULTS, fromHash, toHash } from "../js/state.js";
import STRINGS from "../js/strings.js";

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, msg || `${a} ≉ ${b} (±${eps})`);

test("every function's derivative matches the central difference, away from kinks", () => {
  for (const id of FUNC_IDS) {
    const F = FUNCS[id];
    for (let i = 0; i <= 40; i++) {
      const x = F.box[0] + ((F.box[1] - F.box[0]) * i) / 40;
      if (isKink(F, x, 1e-3)) continue;
      near(F.d(x), (F.f(x + 1e-5) - F.f(x - 1e-5)) / 2e-5, 1e-5, `${id} at ${x}`);
    }
    assert.ok(F.x0 >= F.box[0] && F.x0 <= F.box[1], `${id}: P starts in view`);
    assert.ok(F.box[3] - F.box[2] > 0.5);
  }
});

test("the difference quotient tends to f′, and |x| has different one-sided limits at 0", () => {
  const F = FUNCS.sq;
  near(quotient(F.f, 1, 1.75), (F.f(2.75) - F.f(1)) / 1.75, 1e-12);
  near(quotient(F.f, 1, 1.75), 0.5 + 1.75 / 4, 1e-12); // (2x + h)/4 for x²/4
  for (const h of [0.1, 0.01, 0.001]) near(quotient(F.f, 1, h), F.d(1), h);
  const L = sideLimits(FUNCS.abs.f, 0);
  near(L.left, -1, 1e-9);
  near(L.right, 1, 1e-9);
  assert.ok(isKink(FUNCS.abs, 0));
  assert.ok(Number.isNaN(FUNCS.abs.d(0)));
  const E = sideLimits(FUNCS.exp.f, 0.5);
  near(E.left, Math.exp(0.5), 1e-5);
  near(E.right, Math.exp(0.5), 1e-5);
});

test("SlopeBins: blending, spans without gaps, and the score", () => {
  const b = new SlopeBins(-4, 4, 80);
  assert.equal(b.count, 0);
  assert.equal(b.add(10, 1), -1);
  const i = b.add(0.05, 2);
  b.add(0.05, 4);
  near(b.m[i], 3, 1e-12);
  b.clear();
  // a sweep along x²/4 taking the true slope at each step fills every bin it crosses
  let prev = NaN;
  for (let x = -4; x <= 4; x += 0.37) {
    b.addSpan(prev, x, x / 2);
    prev = x;
  }
  assert.ok(b.count >= 78, `count ${b.count}`);
  const sc = b.score(FUNCS.sq.d);
  assert.ok(sc.coverage > 0.97);
  assert.ok(sc.mae < 0.2, `mae ${sc.mae}`);
  // all slopes 0: hits only where the true slope is within 0.1 rad of 0
  const z = new SlopeBins(-4, 4, 80);
  for (let k = 0; k < 80; k++) z.add(z.centre(k), 0);
  const sz = z.score(FUNCS.sq.d);
  near(sz.coverage, 1, 1e-12);
  assert.ok(sz.hits > 0.03 && sz.hits < 0.1, `hits ${sz.hits}`);
  // a kink's undefined slope is not scored
  const k = new SlopeBins(-1, 1, 2);
  k.add(-0.5, -1);
  k.add(0.5, 1);
  assert.equal(k.score(FUNCS.abs.d).hits, 1);
});

test("derive: velocity and acceleration of a uniformly accelerated motion", () => {
  const data = [];
  for (let k = 0; k <= 240; k++) {
    const t = k / 30;
    data.push({ t, s: 0.2 + 0.025 * t * t });
  }
  derive(data, 0.3, true);
  for (const q of data.filter((q) => q.t > 0.5 && q.t < 7.5)) {
    near(q.v, 0.05 * q.t, 1e-6);
    near(q.a, 0.05, 1e-6);
  }
  // trailing windows (while recording) lag by about half a window on v; derived sample by sample, as the lab does
  const tr = [];
  for (const { t, s } of data) {
    tr.push({ t, s });
    derive(tr, 0.3, false, tr.length - 1);
  }
  for (const q of tr.filter((q) => q.t > 1)) near(q.v, 0.05 * (q.t - 0.15), 0.002);
});

test("targets fit the rail and an exact run scores zero", () => {
  for (const id of TARGET_IDS) {
    const T = TARGETS[id];
    if (!T) continue;
    for (let t = 0; t <= 8; t += 0.25) {
      if (T.s) assert.ok(T.s(t) >= 0 && T.s(t) <= RAIL, `${id} s(${t}) on the rail`);
      // v is the derivative of s
      if (T.s && t > 0.1 && t < 7.9 && ![2, 4].includes(t)) near(T.v(t), (T.s(t + 1e-4) - T.s(t - 1e-4)) / 2e-4, 1e-6, `${id} v(${t})`);
    }
    // the displacement a velocity target asks for stays within the rail
    let x = 0, lo = 0, hi = 0;
    for (let t = 0; t < 8; t += 0.01) {
      x += T.v(t) * 0.01;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    assert.ok(hi - lo <= RAIL, `${id} fits the rail (${(hi - lo).toFixed(2)} m)`);
  }
  const run = [];
  for (let k = 0; k <= 240; k++) {
    const t = k / 30;
    run.push({ t, s: TARGETS.accel.s(t) });
  }
  derive(run, 0.3, true);
  near(matchError(run, TARGETS.accel), 0, 1e-12);
  assert.ok(matchError(run, TARGETS.vRamp) > 0.1);
  assert.ok(Number.isNaN(matchError(run, null)));
});

test("links keep only what differs from the defaults and ignore junk", () => {
  Object.assign(S, DEFAULTS);
  assert.equal(toHash(), "");
  const valid = { act: ["sec", "tan", "mot"], fn: FUNC_IDS, mode: ["guide", "test"], target: TARGET_IDS };
  fromHash("#a=tan&f=exp&m=test&g=vRamp&x=1", valid);
  assert.equal(S.act, "tan");
  assert.equal(S.fn, "exp");
  assert.equal(toHash(), "#a=tan&f=exp&m=test&g=vRamp");
  fromHash("#a=bogus&f=<script>", valid);
  assert.equal(S.act, "tan");
  assert.equal(S.fn, "exp");
  Object.assign(S, DEFAULTS);
});

test("strings: the same keys in Italian and English, none empty, every hint and target present", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) for (const [k, v] of Object.entries(STRINGS[l])) assert.ok(String(v).trim(), `${l}.${k} empty`);
  for (const a of ["sec", "tan", "mot"]) for (const m of ["cam", "ptr"]) assert.ok(STRINGS.it[`hint.${a}.${m}`]);
  for (const id of TARGET_IDS) assert.ok(STRINGS.en["tg." + id]);
  for (const id of FUNC_IDS) assert.ok(STRINGS.en["fn." + id]);
});
