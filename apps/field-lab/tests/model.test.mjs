// Field Lab · tests/model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { K, field, potential, trace, fieldLines, contours, move, kinetic, gauss, outward, fling } from "../js/model.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e * (1 + Math.abs(b)), `${a} ≠ ${b}`);
const dipole = [{ x: -1, y: 0, q: 2 }, { x: 1, y: 0, q: -2 }];

test("Italian and English strings have the same keys", () => assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort()));
test("one charge: kq/r² outwards and kq/r", () => {
  const [ex, ey] = field([{ x: 0, y: 0, q: 3 }], 3, 4);
  near(Math.hypot(ex, ey), (K * 3) / 25);
  near(ex / ey, 3 / 4);
  near(potential([{ x: 0, y: 0, q: 3 }], 3, 4), (K * 3) / 5);
});
test("the field is minus the slope of the potential", () => {
  const h = 1e-4;
  for (const [x, y] of [[0.3, 1.2], [-2, 0.7]]) {
    const [ex, ey] = field(dipole, x, y);
    near(ex, -(potential(dipole, x + h, y) - potential(dipole, x - h, y)) / 2 / h);
    near(ey, -(potential(dipole, x, y + h) - potential(dipole, x, y - h)) / 2 / h);
  }
});
test("lines of a dipole: as many as the charge asks, all but the far ones end on the negative charge", () => {
  const l = fieldLines(dipole, 6);
  assert.ok(l.length >= 12 && l.length <= 14, String(l.length));
  assert.equal(trace(dipole, -0.95, 0.03).end, 1);
});
test("a lone negative charge gets its own lines, evenly spread", () => {
  const l = fieldLines([{ x: 0, y: 0, q: -1 }], 8);
  assert.equal(l.length, 8);
  assert.ok(l.every((q) => q.dir === -1));
});
test("contours lie on their level", () => {
  const xs = Array.from({ length: 60 }, (_, i) => -3 + i / 10),
    v = xs.map((y) => xs.map((x) => potential(dipole, x, y)));
  const seg = contours(v, xs, xs, 4);
  assert.ok(seg.length > 50);
  const mild = seg.filter(([[x, y]]) => dipole.every((c) => Math.hypot(x - c.x, y - c.y) > 0.7));
  for (const [[x, y], , n] of mild) assert.ok(Math.abs(potential(dipole, x, y) - 4 * n) < 0.25);
});
test("a test charge let go keeps V + ½mv²/q", () => {
  const p = { x: 0.2, y: 1.5, vx: 0, vy: 0 },
    e0 = potential(dipole, p.x, p.y);
  for (let i = 0; i < 60; i++) move(dipole, p, 1 / 60);
  assert.ok(kinetic(p) > 0.1);
  near(potential(dipole, p.x, p.y) + kinetic(p), e0, 5e-3);
});
test("it stops when it reaches a charge", () => {
  const p = { x: 0, y: 0, vx: 0, vy: 0 };
  let on = true;
  for (let i = 0; i < 2000 && on; i++) on = move(dipole, p, 1 / 60);
  assert.equal(on, false);
  near(p.x, 0.88, 0.02);
});
test("Gauss: the flux summed over the sphere is 4πkQ, whatever is outside", () => {
  const ch = [{ x: 0, y: 0.2, q: 3 }, { x: 0.4, y: -0.3, q: -1 }, { x: 2.4, y: 0.5, q: 5 }],
    s = { x: 0.1, y: 0, r: 1.2 },
    N = 160;
  let sum = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 2 * N; j++) {
      // the charges lie in the plane z = 0; the sphere sticks out of it
      const th = ((i + 0.5) / N) * Math.PI,
        ph = (j / N) * Math.PI,
        n = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)],
        [x, y, z] = [s.x + s.r * n[0], s.y + s.r * n[1], s.r * n[2]];
      for (const c of ch) {
        const d = [x - c.x, y - c.y, z],
          R = Math.hypot(...d);
        sum += ((K * c.q) / R ** 3) * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) * s.r ** 2 * Math.sin(th) * (Math.PI / N) ** 2;
      }
    }
  assert.ok(Math.abs(sum - gauss(ch, s).flux) < 0.5, `${sum} ${gauss(ch, s).flux}`);
  assert.equal(gauss(ch, s).inside, 2);
  assert.ok(Math.abs(outward([{ x: 0, y: 0, q: 1 }], { x: 0, y: 0, r: 2 }, 1) - K / 4) < 1e-9);
});
test("a thrown charge leaves with the speed of the finger, never too fast; a finger that has stopped only puts it there", () => {
  const drag = (v, n = 10) => Array.from({ length: n }, (_, i) => ({ x: (v * i * 16) / 1000, y: 0, t: 1000 + i * 16 }));
  const end = 1000 + 9 * 16;
  assert.ok(Math.abs(fling(drag(1), end)[0] - 1) < 0.05);
  const quick = fling(drag(60), end);
  assert.ok(quick[0] > 4 && quick[0] <= 5 && quick[1] === 0);
  assert.deepEqual(fling(drag(3), end + 200), [0, 0]);
  assert.deepEqual(fling(drag(0.1), end), [0, 0]);
  assert.deepEqual(fling([], end), [0, 0]);
  // a slow phone tells a place every 50 ms, and lifts 50 ms after the last
  assert.ok(fling([{ x: 0, y: 0, t: 0 }, { x: 0.1, y: 0, t: 50 }], 99)[0] > 0.8);
  assert.deepEqual(fling([{ x: 0, y: 0, t: 0 }, { x: 0.1, y: 0, t: 400 }], 450), [0, 0]);
});
