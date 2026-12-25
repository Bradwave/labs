// Labs · tests/map.test.mjs
// The map of the labs (home/map-*.js): every lab hangs on an idea, nothing overlaps, and the lines are clean pixel art.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IDEAS, ARRIVALS, ideasFor } from "../home/map-links.js";
import { eraserSweeps, pixelCurve, random, wipedBoard } from "../home/map-art.js";
import { bendLinks, restLayout } from "../home/map-layout.js";

const { apps } = JSON.parse(readFileSync(new URL("../apps.json", import.meta.url), "utf8"));
const run = (gen) => {
  let r;
  do r = gen.next();
  while (!r.done);
  return r.value;
};

test("every link leads to a lab, and every idea has its names and place", (t) => {
  const slugs = new Set(apps.map((a) => a.slug)),
    linked = IDEAS.flatMap((i) => i.labs);
  // not an error: they show among the new arrivals
  const alone = [...slugs].filter((s) => !linked.includes(s));
  if (alone.length) t.diagnostic(`labs without an idea on the map (home/map-links.js): ${alone.join(", ")}`);
  assert.deepEqual(linked.filter((s) => !slugs.has(s)), [], "links to labs that don't exist");
  for (const i of IDEAS) {
    assert.equal(new Set(i.labs).size, i.labs.length, `${i.id} names a lab twice`);
    assert.ok(i.title.it && i.title.en, `${i.id} needs both names`);
    assert.ok(i.at.every((v) => v >= 0 && v <= 1));
  }
  assert.equal(new Set(IDEAS.map((i) => i.id)).size, IDEAS.length);
});

test("a lab without an idea still shows, among the new arrivals", () => {
  const more = ideasFor([...apps, { slug: "a-new-lab" }]);
  assert.equal(more.at(-1).id, ARRIVALS.id);
  assert.ok(more.at(-1).labs.includes("a-new-lab"));
  assert.ok(ideasFor([{ slug: "zeta-lab" }]).every((i) => i.labs.join() === "zeta-lab"), "no idea without labs");
});

test("lines: from end to end, one pixel at a time, no doubled corners", () => {
  const r = random(7);
  for (let k = 0; k < 4000; k++) {
    const p = () => Math.round(r() * 500) - 250,
      [x0, y0, x1, y1] = [p(), p(), p(), p()],
      pts = pixelCurve(x0, y0, x1, y1, (r() - 0.5) * 0.54 * Math.hypot(x1 - x0, y1 - y0)),
      name = [x0, y0, x1, y1].join();
    assert.deepEqual([pts[0], pts.at(-1)], [[x0, y0], [x1, y1]], name);
    for (let i = 1; i < pts.length; i++) {
      const dx = Math.abs(pts[i][0] - pts[i - 1][0]),
        dy = Math.abs(pts[i][1] - pts[i - 1][1]);
      assert.equal(Math.max(dx, dy), 1, `gap or double in ${name}`);
      if (i > 1) assert.ok(Math.max(Math.abs(pts[i][0] - pts[i - 2][0]), Math.abs(pts[i][1] - pts[i - 2][1])) > 1, `corner in ${name}`);
    }
  }
  assert.deepEqual(pixelCurve(3, 4, 3, 4, 0), [[3, 4]]);
});

test("a straight line has steps in order", () => {
  const pts = pixelCurve(0, 0, 14, 5, 0),
    rows = Object.values(Object.groupBy(pts, (p) => p[1])).map((l) => l.length).slice(1, -1); // the first and the last are cut by the ends
  assert.ok(Math.max(...rows) - Math.min(...rows) <= 1, rows.join());
});

function layOut(w, h, names) {
  const nodes = [],
    by = new Map(),
    edges = [];
  for (const a of apps) {
    const n = { key: a.slug, links: [], w: names ? 90 : 42, h: names ? 80 : 42 };
    by.set(a.slug, n);
    nodes.push(n);
  }
  for (const i of ideasFor(apps)) {
    const n = { key: `idea:${i.id}`, at: i.at, links: [], w: i.title.en.length * (names ? 13 : 5), h: names ? 34 : 40 };
    nodes.push(n);
    for (const s of i.labs) {
      edges.push({ a: n, b: by.get(s) });
      n.links.push(by.get(s));
      by.get(s).links.push(n);
    }
  }
  const area = { x0: 12, y0: names ? 12 : 110, x1: w - 12, y1: h - 12 },
    keep = names ? [{ left: 0, top: 0, right: 380, bottom: 100 }] : [];
  const overlaps = run(restLayout({ nodes, edges, area, keep, tall: h > w }));
  bendLinks(nodes, edges);
  return { nodes, edges, area, keep, overlaps };
}

for (const [name, w, h, names] of [["computer", 1420, 800, true], ["phone", 398, 790, false]])
  test(`${name}: nothing overlaps nor leaves the board, and the map is always the same`, () => {
    const a = layOut(w, h, names);
    assert.equal(a.overlaps, 0);
    for (const n of a.nodes) {
      assert.ok(n.x - n.w / 2 >= a.area.x0 - 0.01 && n.x + n.w / 2 <= a.area.x1 + 0.01 && n.y - n.h / 2 >= a.area.y0 - 0.01 && n.y + n.h / 2 <= a.area.y1 + 0.01, n.key);
      for (const k of a.keep) assert.ok(n.x - n.w / 2 >= k.right - 1 || n.y - n.h / 2 >= k.bottom - 1, `${n.key} is under the header`);
    }
    for (const e of a.edges) assert.ok(Math.abs(e.bend) <= 0.27);
    assert.deepEqual(a.nodes.map((n) => [n.x, n.y]), layOut(w, h, names).nodes.map((n) => [n.x, n.y]));
  });

test("the wiped board is quiet: every pixel is close to the colour of the board", () => {
  const w = 300,
    h = 180,
    r = random(41),
    sweeps = eraserSweeps(w, h, r),
    data = run(wipedBoard({ w, h, lum: new Float32Array(w * h).fill(1), sweeps, ground: [35, 57, 54], depth: 15, r }));
  assert.equal(data.length, w * h * 4);
  for (let i = 0; i < data.length; i += 4) assert.ok(data[i] >= 32 && data[i] <= 55, String(data[i]));
});
