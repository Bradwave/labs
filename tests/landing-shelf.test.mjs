// Labs · tests/landing-shelf.test.mjs
// Where the boxes stand in the landing room (home/benches.js): which bookcase, and rows without empty places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createLabPlan, bookcaseXs, SHELF, ROOMS } from "../home/benches.js";

// a large room has more than two benches
const labs = (room, benches) => benches.map((bench, i) => ({ slug: `lab-${room}-${i}`, name: "Lab", room, bench }));
const boxes = (room, n) => Array.from({ length: n }, (_, i) => ({ slug: `box-${room}-${i}`, name: "Box", tier: "box", room, theme: "math" }));
const near = (a, b) => Math.abs(a - b) < 1e-9;

function layoutOf(room, n) {
  const plan0 = createLabPlan([]),
    benches = plan0.rooms.find((r) => r.id === room).benches.map((b) => b.id).slice(0, room === "math" ? 9 : 2);
  const apps = [...labs(room, benches), ...boxes(room, n)];
  const plan = createLabPlan(apps);
  return { plan, apps, layout: plan.layout(room) };
}

test("large room: the shelf is left of the blackboard, the second one only when the first is full", () => {
  for (let n = 1; n <= 30; n++) {
    const { layout } = layoutOf("math", n),
      xs = bookcaseXs(layout.roomWidth);
    assert.equal(xs.length, 2);
    assert.equal(layout.shelves.length, n > 15 ? 2 : 1);
    layout.shelves.forEach((s, i) => assert.equal(s.x, xs[i]));
    assert.ok(layout.shelves[0].x < 0);
    assert.equal(layout.shelves[0].slots.length, Math.min(15, n));
  }
});

test("small room: one shelf of at most 10 boxes, the others go to another room", () => {
  const { layout, plan, apps } = layoutOf("mechanics", 14);
  assert.equal(layout.shelves.length, 1);
  assert.equal(layout.shelves[0].slots.length, 10);
  assert.equal(apps.filter((a) => a.tier && plan.locate(a).roomId !== "mechanics").length, 4);
});

test("no boxes, no shelf", () => assert.deepEqual(layoutOf("math", 0).layout.shelves, []));

test("every row is packed from side to side, with something besides boxes", () => {
  for (const [room, max] of [["mechanics", 10], ["math", 30]])
    for (let n = 1; n <= max; n++)
      for (const s of layoutOf(room, n).layout.shelves) {
        const rows = new Map();
        const add = (y, a, b, box) => rows.set(y, [...(rows.get(y) || []), { a, b, box }]);
        for (const b of s.slots) add(b.worldY, b.worldX - SHELF.step / 2, b.worldX + SHELF.step / 2, true);
        for (const f of s.fill) add(f.worldY, f.x0, f.x1, false);
        assert.equal(rows.size, s.tiers);
        for (const row of rows.values()) {
          row.sort((p, q) => p.a - q.a);
          assert.ok(near(row[0].a, s.x - s.width / 2) && near(row.at(-1).b, s.x + s.width / 2));
          for (let i = 1; i < row.length; i++) assert.ok(near(row[i].a, row[i - 1].b), "a hole or an overlap");
          assert.ok(row.some((p) => !p.box));
          for (const p of row) assert.ok(p.b - p.a > 0.3, "a stretch too narrow for books");
        }
      }
});

test("the maths shelf: boxes of a subject stand together, and every box has one", () => {
  const all = JSON.parse(readFileSync(new URL("../apps.json", import.meta.url), "utf8")),
    plan = createLabPlan(all.apps || all.labs || all),
    [shelf] = plan.layout("math").shelves,
    topics = ROOMS.find((r) => r.id === "math").topics;
  assert.deepEqual(shelf.topics.map((t) => t.id), topics.map((t) => t.id));
  assert.equal(shelf.topics.flatMap((t) => t.slugs).length, shelf.slots.length);
  for (const t of shelf.topics) {
    const own = shelf.slots.filter((s) => s.topic?.id === t.id);
    // from any box of a subject one reaches the others through neighbours: same row with only books between, or a row below
    const seen = new Set([own[0]]);
    for (const a of seen)
      for (const b of own) {
        const between = shelf.slots.some((s) => s.row === a.row && (s.worldX - a.worldX) * (s.worldX - b.worldX) < 0 && s.topic !== a.topic);
        if ((a.row === b.row && !between) || (Math.abs(a.row - b.row) === 1 && Math.abs(a.worldX - b.worldX) < SHELF.step * 1.1)) seen.add(b);
      }
    assert.equal(seen.size, own.length, t.id);
    assert.ok(t.title.it && t.title.en);
  }
});

test("a new box joins its subject by \"topic\"; one without a subject goes last", () => {
  const box = (slug, topic) => ({ slug, name: "Box", tier: "box", room: "math", topic }),
    plan = createLabPlan([...labs("math", ["measure-space", "fractals-series", "curves-signals"]), box("odd-lab"), box("tuning-lab"), box("new-lab", "waves"), box("harmonic-lab")]),
    [shelf] = plan.layout("math").shelves;
  assert.deepEqual(shelf.slots.map((s) => s.app.slug), ["harmonic-lab", "new-lab", "tuning-lab", "odd-lab"]);
});

test("a full bench is split in two, and the room with it counts as large for the boxes too", () => {
  const bench = createLabPlan([]).rooms.find((r) => r.id === "mechanics").benches.slice(0, 2).map((b) => b.id);
  const apps = [...labs("mechanics", [...Array(5).fill(bench[0]), bench[1]]), ...boxes("mechanics", 14)];
  const plan = createLabPlan(apps),
    layout = plan.layout("mechanics");
  assert.ok(layout.roomWidth > 17);
  assert.equal(layout.shelves[0].slots.length, 14);
});
