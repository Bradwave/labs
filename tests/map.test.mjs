// Labs · tests/map.test.mjs
// The map of the labs (home/map-*.js): every lab hangs on an idea, nothing overlaps, and the lines are clean pixel art.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IDEAS, ARRIVALS, ideasFor } from "../home/map-links.js";
import { eraserSweeps, pixelCurve, random, screenPage, wipedBoard } from "../home/map-art.js";
import { drawCase, drawFrame } from "../home/map-frame.js";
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
  run(bendLinks(nodes, edges));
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
    when = new Uint8Array(w * h),
    data = run(wipedBoard({ w, h, lum: new Float32Array(w * h).fill(1), sweeps, ground: [35, 57, 54], depth: 15, r, when }));
  assert.equal(data.length, w * h * 4);
  for (let i = 0; i < data.length; i += 4) assert.ok(data[i] >= 32 && data[i] <= 55, String(data[i]));
  // the eraser goes from the top down, and has been everywhere by the end
  const mean = (from, to) => when.subarray(from * w, to * w).reduce((a, b) => a + b, 0) / ((to - from) * w);
  assert.ok(Math.max(...when) < 255);
  assert.ok(mean(0, 40) < mean(70, 110) && mean(70, 110) < mean(140, 180));
});

test("the page of a smart board is quiet, and turns from the middle outwards", () => {
  const w = 300,
    h = 180,
    when = new Uint8Array(w * h),
    data = run(screenPage({ w, h, ground: [19, 29, 54], dots: [46, 65, 112], r: random(41), when }));
  assert.equal(data.length, w * h * 4);
  for (let i = 0; i < data.length; i += 4) assert.ok(data[i] >= 19 && data[i] <= 46 && data[i + 3] === 255, String(data[i]));
  assert.ok(Math.max(...when) < 255);
  assert.ok(when[90 * w + 150] < when[90 * w + 40] && when[90 * w + 40] < when[0]);
});

for (const [name, w, h, rim, white] of [["computer", 720, 450, 9, false], ["computer, whiteboard", 720, 450, 9, true], ["phone", 234, 506, 6, false], ["computer, smart board", 720, 450, 9, "smart"], ["phone, smart board", 260, 563, 6, "smart"], ["tiny, smart board", 120, 90, 5, "smart"], ["tiny", 120, 90, 5, false]])
  test(`the frame (${name}) leaves the board clear and covers all around it`, () => {
    const tray = h - 27,
      px = (white === "smart" ? drawCase : drawFrame)({ w, h, rim, tray, base: [217, 184, 142], white, night: false, inks: [[238, 246, 242], [150, 205, 240], [243, 160, 168]], x0: 8, x1: w - Math.min(70, w >> 1) }),
      alpha = (x, y) => px[(y * w + x) * 4 + 3];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const over = x >= rim && x < w - rim && y >= rim && y < tray - 12; // the eraser sticks out above the tray
        if (over) assert.ok(alpha(x, y) < 140, `${x},${y}`);
        else if (y >= tray || x < rim || x >= w - rim || y < rim) assert.equal(alpha(x, y), 255, `${x},${y}`);
      }
    }
    assert.equal(alpha(w >> 1, (rim + tray) >> 1), 0);
  });

test("whiteboard inks meet WCAG AA contrast (≥ 4.5:1) in both light and dark modes", () => {
  const lum = (hex) => {
    const n = parseInt(hex.replace("#", ""), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const cr = (a, b) => {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const css = readFileSync(new URL("../home/map.css", import.meta.url), "utf8");
  const parseBlock = (sel) => {
    const m = css.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
    assert.ok(m, `missing CSS block ${sel}`);
    return Object.fromEntries([...m[1].matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})/g)].map(([, k, v]) => [k, v.length === 4 ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}` : v]));
  };
  for (const sel of ['.labmap[data-board="whiteboard"]', '.labmap[data-night][data-board="whiteboard"]']) {
    const tok = parseBlock(sel);
    for (const k of ["chalk", "hot", "t0", "t1", "t2"]) {
      assert.ok(cr(tok[k], tok.board) >= 4.5, `${sel} --${k} (${tok[k]}) on --board (${tok.board}) = ${cr(tok[k], tok.board).toFixed(2)}`);
    }
    assert.ok(cr("#ffffff", tok.hot) >= 4.5, `${sel} white on --hot (${tok.hot}) = ${cr("#ffffff", tok.hot).toFixed(2)}`);
  }
});
