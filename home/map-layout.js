// Labs · home/map-layout.js
// Where the labs and the ideas rest on the map (home/map.js): springs along the links, a push between neighbours, and
// boxes that never overlap nor go under the buttons. Only numbers, no page; the same input gives the same map.
import { hash, random } from "./map-art.js";

const STEPS = 420;
const SETTLE = 330; // from here on, mostly pushing boxes apart
const LOOSEN = 240; // how long to go on when some boxes still overlap (most maps need none of it)

/**
 * Sets x and y (the centres) of every node.
 * nodes: { key, w, h, links: [nodes], at?: [x, y] 0–1 for an idea }; edges: { a: idea, b: lab }
 * area: { x0, y0, x1, y1 }; keep: boxes to stay out of ({ left, top, right, bottom }); tall: the board is on its side
 * A generator: it stops now and then, so the page can go on. Returns how many pairs still overlap.
 */
export function* restLayout({ nodes, edges, area, keep = [], tall = false }) {
  const aw = area.x1 - area.x0,
    ah = area.y1 - area.y0,
    N = nodes.length,
    L = Math.sqrt((aw * ah) / Math.max(1, N)) * 0.92, // the length of a link at rest
    R = L * 1.55; // how far the push reaches
  for (const n of nodes) {
    if (!n.at) continue;
    const [u, v] = n.at;
    n.sx = n.x = area.x0 + (tall ? 1 - v : u) * aw;
    n.sy = n.y = area.y0 + (tall ? u : v) * ah;
  }
  for (const n of nodes) {
    if (n.at) continue;
    const r = random(hash(n.key)),
      k = n.links.length;
    n.x = (k ? n.links.reduce((s, i) => s + i.x, 0) / k : area.x0 + aw * r()) + (r() - 0.5) * 60;
    n.y = (k ? n.links.reduce((s, i) => s + i.y, 0) / k : area.y0 + ah * r()) + (r() - 0.5) * 60;
  }
  for (let it = 0; it < STEPS; it++) {
    const heat = 0.25 + 0.75 * (1 - it / STEPS);
    for (const n of nodes) {
      n.fx = n.at ? (n.sx - n.x) * 0.16 : 0;
      n.fy = n.at ? (n.sy - n.y) * 0.16 : 0;
    }
    for (const e of edges) {
      const dx = e.b.x - e.a.x,
        dy = e.b.y - e.a.y,
        d = Math.hypot(dx, dy) || 1,
        f = ((d - L) / d) * 0.09;
      e.a.fx += dx * f * 0.4;
      e.a.fy += dy * f * 0.4;
      e.b.fx -= dx * f;
      e.b.fy -= dy * f;
    }
    for (let i = 0; i < N; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < N; j++) {
        const b = nodes[j],
          dx = b.x - a.x,
          dy = b.y - a.y,
          d2 = dx * dx + dy * dy + 1;
        if (d2 > R * R) continue;
        const d = Math.sqrt(d2),
          f = ((1 - d / R) * 7) / d;
        a.fx -= dx * f;
        a.fy -= dy * f;
        b.fx += dx * f;
        b.fy += dy * f;
      }
    }
    for (const n of nodes) {
      n.x += Math.max(-24, Math.min(24, n.fx)) * heat;
      n.y += Math.max(-24, Math.min(24, n.fy)) * heat;
    }
    for (let p = it > SETTLE ? 8 : 1; p > 0; p--) {
      const hits = pushApart(nodes);
      const moved = stayIn(nodes, area, keep);
      if (!hits && !moved) break;
    }
    if (it % 6 === 5) yield;
  }
  // On a crowded board (a phone) a few boxes can end jammed between their neighbours, each push undoing the one before.
  // Then: no springs, and every box on another also gives way to the emptier side, until nothing overlaps.
  let left = overlapping(nodes);
  for (let k = 0; left && k < LOOSEN; k++) {
    loosen(nodes, area);
    for (let p = 8; p > 0; p--) {
      const hits = pushApart(nodes);
      if (!stayIn(nodes, area, keep) && !hits) break;
    }
    left = overlapping(nodes);
    if (k % 6 === 5) yield;
  }
  return left;
}

/** How many pairs overlap (a little doesn't show). */
function overlapping(nodes) {
  let left = 0;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (overlap(nodes[i], nodes[j]) > 6) left++;
  return left;
}

/** One step away from the neighbours (and the edges) for the boxes that overlap and for those next to them. */
function loosen(nodes, area) {
  for (const n of nodes) (n.fx = 0), (n.fy = 0), (n.jam = false);
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) if (overlap(nodes[i], nodes[j]) > 1) nodes[i].jam = nodes[j].jam = true;
  const jams = nodes.filter((n) => n.jam);
  for (const n of nodes) {
    if (!jams.some((q) => Math.abs(q.x - n.x) < (q.w + n.w) * 1.5 && Math.abs(q.y - n.y) < (q.h + n.h) * 1.5)) continue;
    for (const q of nodes) {
      if (q === n) continue;
      const dx = n.x - q.x,
        dy = n.y - q.y,
        gx = Math.abs(dx) / (n.w + q.w),
        gy = Math.abs(dy) / (n.h + q.h),
        g = Math.max(gx, gy); // 0.5: they touch
      if (g > 1) continue;
      const f = (1 - g) * (1 - g) * 14,
        d = Math.hypot(dx, dy) || 1;
      n.fx += (dx / d) * f;
      n.fy += (dy / d) * f;
    }
    n.fx += push(n.x - area.x0, n.w) - push(area.x1 - n.x, n.w);
    n.fy += push(n.y - area.y0, n.h) - push(area.y1 - n.y, n.h);
  }
  for (const n of nodes) {
    n.x += Math.max(-9, Math.min(9, n.fx));
    n.y += Math.max(-9, Math.min(9, n.fy));
  }
}
const push = (gap, size) => (gap < size ? (1 - gap / size) * 6 : 0);

function overlap(a, b) {
  return Math.min((a.w + b.w) / 2 - Math.abs(b.x - a.x), (a.h + b.h) / 2 - Math.abs(b.y - a.y));
}

function pushApart(nodes) {
  let hits = 0;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j],
        dx = b.x - a.x,
        ox = (a.w + b.w) / 2 - Math.abs(dx);
      if (ox <= 0) continue;
      const dy = b.y - a.y,
        oy = (a.h + b.h) / 2 - Math.abs(dy);
      if (oy <= 0) continue;
      hits++;
      if (ox < oy) {
        const s = (dx < 0 ? -ox : ox) / 2;
        a.x -= s;
        b.x += s;
      } else {
        const s = (dy < 0 ? -oy : oy) / 2;
        a.y -= s;
        b.y += s;
      }
    }
  }
  return hits;
}

/** Out of the boxes to keep clear, by the shortest way that stays on the board, and inside the board. */
function stayIn(nodes, area, keep) {
  let moved = false;
  for (const n of nodes) {
    const hw = n.w / 2,
      hh = n.h / 2;
    for (let pass = 0; pass < 2; pass++) {
      let hit = false;
      for (const k of keep) {
        const l = n.x + hw - k.left,
          r = k.right - (n.x - hw),
          t = n.y + hh - k.top,
          b = k.bottom - (n.y - hh);
        if (l <= 0 || r <= 0 || t <= 0 || b <= 0) continue;
        const ways = [];
        if (n.x - l - hw >= area.x0) ways.push([l, -l, 0]);
        if (n.x + r + hw <= area.x1) ways.push([r, r, 0]);
        if (n.y - t - hh >= area.y0) ways.push([t, 0, -t]);
        if (n.y + b + hh <= area.y1) ways.push([b, 0, b]);
        if (!ways.length) continue;
        const way = ways.reduce((p, q) => (q[0] < p[0] ? q : p));
        n.x += way[1];
        n.y += way[2];
        hit = moved = true;
      }
      if (!hit) break;
    }
    const cx = Math.max(area.x0 + hw, Math.min(area.x1 - hw, n.x)),
      cy = Math.max(area.y0 + hh, Math.min(area.y1 - hh, n.y));
    if (cx !== n.x || cy !== n.y) moved = true;
    n.x = cx;
    n.y = cy;
  }
  return moved;
}

const BENDS = [0.07, -0.07, 0.13, -0.13, 0.2, -0.2, 0.27, -0.27];

/** Sets `bend` of every link (its bow as a part of its length): the gentlest that keeps clear of the other labs and words.
 * A generator, like restLayout(). */
export function* bendLinks(nodes, edges) {
  for (const [i, e] of edges.entries()) {
    if (i % 6 === 5) yield;
    const { a, b } = e,
      dx = b.x - a.x,
      dy = b.y - a.y,
      sign = hash(a.key + b.key) % 2 ? 1 : -1,
      // the most a bend can go out, to skip what is far from this link
      out = Math.hypot(dx, dy) * 0.27,
      near = nodes.filter(
        (n) =>
          n !== a &&
          n !== b &&
          n.x + n.w / 2 > Math.min(a.x, b.x) - out &&
          n.x - n.w / 2 < Math.max(a.x, b.x) + out &&
          n.y + n.h / 2 > Math.min(a.y, b.y) - out &&
          n.y - n.h / 2 < Math.max(a.y, b.y) + out,
      );
    let best = Infinity;
    for (const k of BENDS) {
      let cost = Math.abs(k) * 6;
      for (let u = 0.08; u < 0.95; u += 0.06) {
        const q = 4 * u * (1 - u) * k * sign,
          x = a.x + dx * u - dy * q,
          y = a.y + dy * u + dx * q;
        for (const n of near) if (Math.abs(x - n.x) < n.w / 2 && Math.abs(y - n.y) < n.h / 2) cost++;
      }
      if (cost < best) {
        best = cost;
        e.bend = k * sign;
      }
    }
  }
}
