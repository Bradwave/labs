// Spin Lab · tests/spin.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { Skater, Discs, impact, flight, momenta, Satellite, LEN } from "../js/spin.js";
import STRINGS from "../js/strings.js";

const near = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} ≈ ${b}`);

test("Italian and English strings have the same keys", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
});

test("a skater pulls the masses in: L stays, ω grows, the kinetic energy grows by the work of the arms", () => {
  for (const I0 of [1.2, 0.02]) {
    const s = new Skater({ I0, m: 2, r: 0.9, w: 2 }),
      L = s.L,
      I = s.I,
      K = s.K;
    for (let i = 0; i < 4000; i++) s.step(1 / 2000, 0.3);
    near(s.r, 0.3, 1e-3);
    near(s.L, L, 1e-12);
    near(s.w, (2 * I) / s.I, 1e-9);
    assert.ok(s.K > 1.5 * K);
    near(s.work, s.K - K, 0.004 * s.K, "work");
  }
});

test("letting go does not change ω, nor the total L", () => {
  const s = new Skater({ I0: 1, m: 2, r: 0.8, w: 3 }),
    L = s.L,
    p = s.parts();
  s.letGo();
  near(s.w, 3);
  near(s.parts().masses, p.masses, 1e-12);
  for (let i = 0; i < 500; i++) s.step(1 / 500, 0.8);
  near(s.w, 3);
  near(s.parts().masses + s.parts().platform, L, 1e-9);
});

test("a brake takes away L at the rate of its torque", () => {
  const s = new Skater({ I0: 1, m: 1, r: 1, w: 4 });
  for (let i = 0; i < 1000; i++) s.step(1 / 1000, 1, 2);
  near(s.L, 12 - 2, 1e-9);
  near(s.K0 - s.K, s.heat, 1e-6);
});

test("two discs: L stays, the end speed does not depend on friction, the lost energy is heat", () => {
  for (const tau of [0.5, 6]) {
    const d = new Discs({ I1: 2, w1: 6, I2: 1, w2: -3, tau }),
      { rub, end, K0 } = d;
    let t = 0;
    while (!d.together) {
      d.step(1 / 600, true);
      t += 1 / 600;
      near(d.I1 * d.w1 + d.I2 * d.w2, 9, 1e-9);
    }
    near(d.w1, end, 1e-9);
    near(end, 3, 1e-9);
    near(t, rub, 1 / 300);
    near(d.heat, K0 - d.K, 1e-6);
  }
});

test("a door: L about the hinge is kept, momentum is not; at 2/3 of the door the hinge feels nothing", () => {
  const a = { kind: "door", m: 1, v: 3, M: 3, e: 0.6 };
  for (const b of [0.3, 0.8, 1.5]) {
    const f = flight({ ...a, b }),
      before = momenta(f.at(f.T - 0.1), 1, 3, f.hinge),
      after = f.at(f.T + 0.3),
      L = momenta(after, 1, 3, f.hinge);
    near(before.puck, L.puck + L.target, 1e-9);
    near(3 + f.q.H, f.q.v + 3 * f.q.V, 1e-9, "p");
    assert.ok(f.q.lost > 0);
  }
  near(impact({ ...a, b: (2 / 3) * LEN }).H, 0, 1e-9);
  near(impact({ ...a, b: 1, e: 1 }).lost, 0, 1e-9);
  // about another point the hinge has a lever arm: L jumps
  const f = flight({ ...a, b: 0.4 }),
    P = [0.7, 0.8],
    q = momenta(f.at(f.T - 0.01), 1, 3, P),
    r = momenta(f.at(f.T + 1e-9), 1, 3, P);
  assert.ok(Math.abs(q.puck - r.puck - r.target) > 0.5);
});

test("a free rod: L about any point and momentum are kept, stuck or not", () => {
  for (const e of [0, 0.5, 1])
    for (const P of [[0, 0], [1, -2]]) {
      const f = flight({ kind: "rod", m: 1, v: 3, M: 2, b: 0.6, e }),
        a = momenta(f.at(0), 1, 2, P);
      for (const s of [1e-9, 0.4, 1.3]) {
        const z = f.at(f.T + s),
          L = momenta(z, 1, 2, P);
        near(L.puck + L.target, a.puck, 1e-9, `e ${e}`);
        near(z.puck.vx + 2 * z.target.vx, 3, 1e-9);
      }
    }
});

test("a satellite: with no push the total stays zero, and it stops when the wheel stops", () => {
  const s = new Satellite({ Ib: 6, Iw: 0.5 });
  for (let i = 0; i < 2400; i++) s.step(1 / 600, 20);
  near(s.rel, 20, 1e-9);
  near(6 * s.wb + 0.5 * s.ww, 0, 1e-12);
  assert.ok(s.wb < 0);
  for (let i = 0; i < 3600; i++) s.step(1 / 600, 0);
  near(s.wb, 0, 1e-9);
  near(s.a, (-0.5 / 6.5) * s.ang, 1e-9);
  assert.ok(s.a < -1);
  for (let i = 0; i < 600; i++) s.step(1 / 600, 0, 1.3);
  near(s.wb, 1.3 / 6.5, 1e-9);
});

test("strings shown as plain text hold no formula commands", () => {
  for (const S of Object.values(STRINGS)) for (const [k, v] of Object.entries(S)) if (/^(n|p|lg|how|h|idea|info|tb|stage)(\.|$)/.test(k)) assert.ok(!v.includes("\\"), k);
});
