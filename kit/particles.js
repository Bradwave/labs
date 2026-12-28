// lab-kit · particles.js (Kit 1.5)
// Bodies made of particles: where the particles of a rod, a disc or a triangle are, which ones are linked, and their Σmr².
// Pure (no page): the labs on rotation draw with it, and Torque Lab moves the particles one by one.

/** A disc of radius R in k rings around a particle: 1 + 3k(k + 1) of them, each standing for an equal patch of the disc. */
export function discOf(k, R = 1) {
  const pts = [[0, 0]],
    step = R / (k + 0.5);
  for (let j = 1; j <= k; j++) for (let i = 0; i < 6 * j; i++) {
    const a = (i / (6 * j)) * 2 * Math.PI + (j % 2 ? 0 : Math.PI / (6 * j));
    pts.push([j * step * Math.cos(a), j * step * Math.sin(a)]);
  }
  // each particle holds its two neighbours in the ring and the two nearest of the ring inside: triangles everywhere
  const links = [],
    first = (j) => (j ? 1 + 3 * j * (j - 1) : 0);
  for (let j = 1; j <= k; j++) for (let i = 0; i < 6 * j; i++) {
    const me = first(j) + i,
      far = (q) => (pts[q][0] - pts[me][0]) ** 2 + (pts[q][1] - pts[me][1]) ** 2,
      inside = Array.from({ length: j > 1 ? 6 * (j - 1) : 1 }, (_, q) => first(j - 1) + q).sort((a, b) => far(a) - far(b));
    links.push([me, first(j) + ((i + 1) % (6 * j)), "side"], ...inside.slice(0, 2).map((q) => [q, me, "brace"]));
  }
  return { pts, links };
}
/** A rod of length L: two rows of n particles, braced; each stands for an equal piece of it. */
export function rodOf(n, L = 2) {
  const step = L / n,
    pts = [];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) pts.push([-L / 2 + (i + 0.5) * step, (s * Math.min(step, 0.5)) / 2]);
  const links = [];
  for (let i = 0; i < n; i++) {
    links.push([2 * i, 2 * i + 1, "rung"]);
    if (i + 1 < n) links.push([2 * i, 2 * i + 2, "side"], [2 * i + 1, 2 * i + 3, "side"], [2 * i, 2 * i + 3, "brace"], [2 * i + 1, 2 * i + 2, "brace"]);
  }
  return { pts, links };
}
/** n particles on a line, each linked only to the next: with simple links it folds. */
export function chainOf(n, L = 2) {
  const pts = Array.from({ length: n }, (_, i) => [-L / 2 + (L * i) / (n - 1), 0]);
  return { pts, links: pts.slice(1).map((_, i) => [i, i + 1, "side"]) };
}
/** Three particles, the smallest stiff shape. */
export function triangleOf(R = 1) {
  const pts = [90, 210, 330].map((d) => [R * Math.cos((d * Math.PI) / 180), R * Math.sin((d * Math.PI) / 180)]);
  return { pts, links: [[0, 1, "side"], [1, 2, "side"], [2, 0, "side"]] };
}
/** Σmr² of particles that share the mass M equally, about (cx, cy). */
export const inertiaOf = (pts, M = 1, cx = 0, cy = 0) => (M / pts.length) * pts.reduce((s, [x, y]) => s + (x - cx) ** 2 + (y - cy) ** 2, 0);
