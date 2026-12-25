// Reaction Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { wait, stats, histogram, fallen, fallTime, reactionDistance, brakingDistance } from "../js/model.js";
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * (1 + Math.abs(b)), `${a} ≠ ${b}`);

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("the wait is between 1.2 and 6 s and can't be guessed: half of what is left always takes the same time", () => {
  assert.equal(wait(() => 0), 1.2);
  assert.ok(wait(() => 0.99999) <= 6);
  const at = (p) => wait(() => p / 0.999);
  near(at(0.75) - at(0.5), at(0.5) - at(0));
});
test("mean, standard deviation and error of the mean", () => {
  const s = stats([200, 220, 240, 260]);
  near(s.mean, 230);
  near(s.sd, Math.sqrt(2000 / 3));
  near(s.err, s.sd / 2);
  assert.equal(s.best, 200);
  assert.equal(stats([]).n, 0);
  assert.ok(Number.isNaN(stats([200]).sd));
});
test("the histogram keeps every trial", () => {
  const h = histogram([50, 100, 119, 120, 599, 900]);
  assert.equal(h.length, 25);
  assert.equal(h.reduce((a, b) => a + b), 6);
  assert.deepEqual([h[0], h[1], h[24]], [3, 1, 2]);
});
test("falling ruler: 20 cm take 0.2 s", () => {
  near(fallTime(0.2), 0.2019, 1e-3);
  near(fallen(fallTime(0.37)), 0.37);
});
test("on the road: 1 s at 50 km/h is about 14 m; double the speed, four times the braking", () => {
  near(reactionDistance(50, 1), 13.8889, 1e-4);
  near(brakingDistance(100) / brakingDistance(50), 4);
});
