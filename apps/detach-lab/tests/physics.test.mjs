// Detach Lab · tests/physics.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import STRINGS from "../js/strings.js";

function loadPhysicsEnv() {
  const ctx = vm.createContext({ Math, Number, Infinity, NaN, isFinite, String, Object, Array });
  vm.runInContext(readFileSync(new URL("../js/state.js", import.meta.url), "utf8"), ctx);
  vm.runInContext(readFileSync(new URL("../js/physics.js", import.meta.url), "utf8"), ctx);
  return vm.runInContext("({ P, frag, compose, thmax, solveR, summary, gamma, cEff })", ctx);
}

test("detach physics: Galilean vs relativistic composition at β = 0.6", () => {
  const env = loadPhysicsEnv();
  env.P.v = 10; env.P.up = 5; env.P.L = 30; env.P.R = 10; env.P.Eth = 0;
  env.P.creal = false; env.P.beta = 0.6;
  const g = env.frag("gal", 0);
  const r = env.frag("rel", 0);
  assert.ok(Math.abs(g.ux - 15) < 1e-9);
  // c = 10 / 0.6 = 16.6667; u_x = (10 + 5) / (1 + 10*5/c^2) = 15 / (1 + 0.18) = 12.71186...
  assert.ok(Math.abs(r.ux - 15 / 1.18) < 1e-6);
  assert.ok(r.ux < g.ux, "relativistic forward addition is strictly sub-Galilean");
  assert.ok(r.t > g.t, "relativistic fragment takes longer to reach L");
});

test("detach physics: max cone angle thmax and two solutions solveR", () => {
  const env = loadPhysicsEnv();
  env.P.v = 10; env.P.up = 4; env.P.L = 30; env.P.R = 15; env.P.Eth = 0;
  env.P.creal = false; env.P.beta = 0.5;
  const tmGal = env.thmax("gal");
  const tmRel = env.thmax("rel");
  assert.ok(Math.abs(tmGal - Math.asin(0.4)) < 1e-9);
  assert.ok(tmRel < tmGal, "relativistic beaming narrows the lab cone");
  const sols = env.solveR("gal", 6);
  assert.equal(sols.length, 2, "two distinct emission angles hit r = 6 cm");
  assert.ok(sols[0].t !== sols[1].t, "the two solutions have distinct times of flight");
});

test("detach physics: isotropic summary stays within [0, 1]", () => {
  const env = loadPhysicsEnv();
  env.P.v = 10; env.P.up = 2; env.P.L = 30; env.P.R = 4; env.P.Eth = 5; env.P.creal = true;
  const s = env.summary("gal");
  assert.ok(s.frac > 0 && s.frac <= 1);
  assert.ok(s.tmin > 0 && s.tmax >= s.tmin);
});

test("detach strings: IT and EN have identical non-empty keys", () => {
  const it = Object.keys(STRINGS.it).sort();
  const en = Object.keys(STRINGS.en).sort();
  assert.deepEqual(it, en);
  for (const k of it) {
    assert.ok(STRINGS.it[k].length > 0, `empty it.${k}`);
    assert.ok(STRINGS.en[k].length > 0, `empty en.${k}`);
  }
});
