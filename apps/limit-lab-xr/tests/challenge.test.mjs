// Limit Lab XR · tests/challenge.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { Challenge, CHALLENGE } from "../js/challenge.js";
import { EPS_MIN, computeDeltaMax, evaluateCorridor, getPreset } from "../js/limit.js";
import { profile, verdict, cost } from "../js/tunnel.js";

const DT = 1 / 60;
const game = (preset, over) => {
  const p = getPreset(preset);
  return { preset, x0: p.x0, L: p.defaultL, hole: p.defaultHoleVal, eps: p.defaultEps, ...over };
};
// uno studente che risponde sempre con 0,9 · δmax
function play(c, T) {
  const evs = [];
  for (let t = 0; t < T; t += DT) {
    const d = c.best(c.eps) * 0.9;
    const e = c.step(DT, d > 0, d);
    if (e) evs.push(e);
  }
  return evs;
}

test("rounds: ε closes by itself, is locked, each win halves it and is remembered", () => {
  const c = new Challenge();
  assert.equal(c.locked, false);
  c.start("rounds", game("linear"));
  assert.equal(c.locked, true);
  const e0 = c.eps;
  const evs = play(c, 12);
  assert.deepEqual(evs.slice(0, 4), ["locked", "won", "locked", "won"]);
  assert.ok(c.wins.length >= 3);
  for (let i = 1; i < c.wins.length; i++) assert.ok(c.wins[i].eps < c.wins[i - 1].eps * 0.6);
  assert.ok(c.eps < e0);
});

test("a round is not won while beams escape, and needs δ to be held", () => {
  const c = new Challenge();
  c.start("rounds", game("linear"));
  for (let t = 0; t < 5; t += DT) c.step(DT, false, 1);
  assert.equal(c.state, "aim");
  assert.equal(c.wins.length, 0);
  for (let t = 0; t < CHALLENGE.hold * 0.5; t += DT) c.step(DT, true, 0.1);
  assert.equal(c.state, "aim");
});

test("claims where the limit exists: 'no δ here' is refused, 'always' ends it", () => {
  const c = new Challenge();
  c.start("rounds", game("square"));
  play(c, 4);
  while (c.state === "close") c.step(DT, true, 0.01);
  assert.deepEqual(c.claim("never"), { right: false, reply: "exists" });
  assert.deepEqual(c.claim("always"), { right: true, reply: "limit" });
  assert.equal(c.state, "end");
  assert.equal(c.locked, false);
});

test("claims at a jump: 'always' gets a counterexample that no δ beats, then 'no δ here' is right", () => {
  const c = new Challenge();
  c.start("rounds", game("jump"));
  while (c.state === "close") c.step(DT, true, 0.5);
  const r = c.claim("always");
  assert.deepEqual(r, { right: false, reply: "counter" });
  while (c.state === "close") c.step(DT, false, 0.5);
  assert.equal(computeDeltaMax("jump", 0, 0, c.eps), 0);
  assert.equal(evaluateCorridor("jump", 0, 0, c.eps, 1e-3).ok, false);
  assert.deepEqual(c.claim("never"), { right: true, reply: "nolimit" });
});

test("chase: ε moves only while every beam lands, halves in the given time, and stops at a wall", () => {
  const c = new Challenge();
  c.start("chase", game("linear"));
  const e0 = c.eps;
  for (let t = 0; t < 2; t += DT) c.step(DT, false, 1);
  assert.equal(c.eps, e0);
  play(c, CHALLENGE.half + CHALLENGE.settle);
  assert.ok(Math.abs(c.eps / e0 - 0.5) < 0.02);
  const j = new Challenge();
  j.start("chase", game("jump"));
  play(j, 60);
  assert.ok(Math.abs(j.eps - 0.6) < 0.01, `stuck at the wall: ${j.eps}`);
  assert.equal(j.claim("never").right, true);
  const l = new Challenge();
  l.start("chase", game("exp"));
  play(l, 120);
  assert.equal(l.eps, EPS_MIN);
});

test("the tunnel: open to the end only when L is the limit, one-sided at a jump, its cost tends to |f′(x₀)|", () => {
  assert.equal(verdict("linear", 1, 1).kind, "open");
  assert.equal(verdict("damped", 0, 0).kind, "open");
  assert.equal(verdict("removable", 1, 2).kind, "open");
  assert.deepEqual([verdict("linear", 1, 1.3).kind, verdict("linear", 1, 1.3).why], ["wall", "wrongL"]);
  assert.deepEqual([verdict("osc", 0, 0).kind, verdict("osc", 0, 0).why], ["wall", "nolimit"]);
  assert.equal(verdict("jump", 0, 0.6).side, "right");
  assert.equal(verdict("jump", 0, 0).side, null);
  const p = profile("square", 1.2, 1.44, null, 0.8, 40);
  assert.ok(p.length === 40 && p.every((s, i) => !i || (s.eps > p[i - 1].eps && s.best >= p[i - 1].best)));
  const w = profile("jump", 0, 0, null, 1.2, 40);
  assert.ok(w.some((s) => s.eps > 0.6 && s.eps < 0.601 && s.best > 0), "the mouth is exactly at the wall");
  assert.ok(Math.abs(cost("square", 1.2, 1.44, 1e-3) - 2.4) < 0.01);
  assert.ok(Math.abs(cost("exp", 0.5, Math.exp(0.5) - 1, 1e-3) - Math.exp(0.5)) < 0.01);
});
