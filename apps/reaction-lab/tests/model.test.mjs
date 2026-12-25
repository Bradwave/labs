// Reaction Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { wait, stats, quantile, outliers, running, trend, compare, chance, readLog, times, histogram, fallen, fallTime, reactionDistance, brakingDistance } from "../js/model.js";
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
test("median, quartiles and data far from the others", () => {
  assert.equal(quantile([3, 1, 2], 0.5), 2);
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  assert.deepEqual(outliers([200, 210, 220, 215, 205, 600]), [false, false, false, false, false, true]);
  assert.deepEqual(outliers([200, 900]), [false, false]);
});
test("Student's t: the values of the tables", () => {
  near(chance(12.706, 1), 0.05, 1e-3);
  near(chance(2.228, 10), 0.05, 1e-3);
  near(chance(2.576, 1e5), 0.01, 1e-2);
  near(chance(0, 5), 1);
});
test("comparison: clear for far series, not for overlapping ones", () => {
  const a = [200, 210, 190, 205, 195],
    b = [300, 310, 290, 305, 295];
  const c = compare(a, b);
  near(c.diff, 100);
  assert.ok(c.p < 1e-4);
  assert.ok(compare(a, a.map((x) => x + 2)).p > 0.5);
  assert.equal(compare([200], b), null);
});
test("trend: slope of a line, and no trend in a flat series", () => {
  const t = trend([300, 290.5, 279, 270.2, 260]);
  near(t.slope, -10, 0.05);
  assert.ok(t.p < 0.001);
  assert.ok(trend([200, 220, 200, 220, 200, 220, 200]).p > 0.5);
  near(running([100, 200, 300]).at(-1).mean, 200);
});
test("the diary reads the numbers of the first version and drops what it can't read", () => {
  const log = readLog(undefined, { light: [210, 220, null], sound: [180] });
  assert.equal(log.length, 3);
  assert.deepEqual(times(log, "light", 0), [210, 220]);
  const l2 = readLog([{ m: "light", ms: 200, who: 1, r: "ok" }, { m: "light", ms: 250, who: 1, r: "ok", off: true }, { m: "light", ms: null, who: 1, r: "early" }, "x", { m: "light", r: "ok" }]);
  assert.equal(l2.length, 3);
  assert.deepEqual(times(l2, null, 1), [200]);
});
