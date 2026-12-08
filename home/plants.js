// Labs · home/plants.js
// House plants built from real geometry, so they read as plants at any zoom: a Monstera with
// split leaves on arching stems, a Japanese maple bonsai in a shallow glazed tray, a snake plant
// with yellow-edged blades, a pothos trailing over the edge of its pot, a kentia palm, a fiddle-leaf
// fig, a Boston fern and a flowering cactus. Each builder returns a
// Group whose origin is the bottom of the pot; the parts are merged per material (DecorBatch).
// Which plant goes where is set per theme in themes.js (plants.hero, plants.sill).

import { toonMat, registerShared } from "./cel.js";
import { DecorBatch, rng } from "./decor-common.js";

const DOUBLE = { side: THREE.DoubleSide };

// Materials and leaf templates are shared by every plant in the page (2 vertex-colored draw calls per plant)
let M = null;
function mats() {
  if (M) return M;
  const reg = (m) => registerShared(m);
  M = {
    vcSingle: reg(toonMat(0xffffff, { vertexColors: true })),
    vcDouble: reg(toonMat(0xffffff, { vertexColors: true, side: THREE.DoubleSide })),
    terracotta: reg(toonMat(0xc4693f)),
    terracottaRim: reg(toonMat(0xd8875a)),
    soil: reg(toonMat(0x4a3222)),
    ceramic: reg(toonMat(0xeeeae2)),
    glaze: reg(toonMat(0x3f5468)),
    charcoal: reg(toonMat(0x3a4048)),
    moss: reg(toonMat(0x6f9a3c)),
    stem: reg(toonMat(0x3f7a3a)),
    bark: reg(toonMat(0x5d4636)),
    leafDark: reg(toonMat(0x2f7a43, DOUBLE)),
    leafMid: reg(toonMat(0x3f9550, DOUBLE)),
    leafLight: reg(toonMat(0x6bb85a, DOUBLE)),
    leafYellow: reg(toonMat(0xb9cf5a, DOUBLE)),
    bladeEdge: reg(toonMat(0xd6c75a, DOUBLE)),
    bladeDark: reg(toonMat(0x2c5e3a, DOUBLE)),
    bladeMid: reg(toonMat(0x3d7448, DOUBLE)),
    maple: [reg(toonMat(0xb8361f)), reg(toonMat(0xd24b2a)), reg(toonMat(0xe8673a)), reg(toonMat(0xf08a4b))],
    fig: reg(toonMat(0x2e6b3c, DOUBLE)),
    figLight: reg(toonMat(0x47864a, DOUBLE)),
    fern: reg(toonMat(0x7fbf4d, DOUBLE)),
    fernDark: reg(toonMat(0x5e9e3e, DOUBLE)),
    cactus: reg(toonMat(0x5f8f4a)),
    cactusRib: reg(toonMat(0x7aa85c)),
    flower: reg(toonMat(0xe8668a)),
    basket: reg(toonMat(0xc9a46a)),
  };
  return M;
}

/** Cylinder from point a to point b, radius ra at a and rb at b. */
function limb(batch, mat, a, b, ra, rb, seg = 6) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  batch.geo(g, mat, 0, 0, 0);
}

// Cached unit leaf geometries (1x1 in xy, base at origin, pointing +y) so ShapeGeometry triangulation
// runs once per leaf kind instead of hundreds of times per room load.
const unitLeafCache = new Map();

function getUnitLeaf(kind) {
  let g = unitLeafCache.get(kind);
  if (g) return g;
  if (kind === "leaflet") {
    // Crisp 4-triangle leaflet for dense palm/fern fronds (2-4 virtual pixels wide)
    const pos = new Float32Array([
      -0.5, 0.0, 0,
       0.5, 0.0, 0,
      -0.55, 0.5, 0,
       0.55, 0.5, 0,
       0.0, 1.0, 0,
    ]);
    const nor = new Float32Array([
      0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    ]);
    const uv = new Float32Array([0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1]);
    g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4]);
    unitLeafCache.set(kind, registerShared(g));
    return g;
  }
  const s = new THREE.Shape();
  const w = 0.5;
  if (kind === "heart") {
    s.moveTo(0, 0.12);
    s.quadraticCurveTo(-w * 0.7, -0.08, -w, 0.3);
    s.quadraticCurveTo(-w * 1.05, 0.72, 0, 1);
    s.quadraticCurveTo(w * 1.05, 0.72, w, 0.3);
    s.quadraticCurveTo(w * 0.7, -0.08, 0, 0.12);
  } else if (kind === "fiddle") {
    s.moveTo(0, 0);
    s.quadraticCurveTo(-w * 0.45, 0.18, -w * 0.62, 0.45);
    s.quadraticCurveTo(-w * 1.12, 0.92, 0, 1);
    s.quadraticCurveTo(w * 1.12, 0.92, w * 0.62, 0.45);
    s.quadraticCurveTo(w * 0.45, 0.18, 0, 0);
  } else if (kind === "blade") {
    s.moveTo(-w, 0);
    s.quadraticCurveTo(-w * 1.15, 0.55, 0, 1);
    s.quadraticCurveTo(w * 1.15, 0.55, w, 0);
    s.lineTo(-w, 0);
  } else {
    // Monstera: broad heart with fenestration slits and holes
    s.moveTo(0, 0.1);
    s.quadraticCurveTo(-w * 0.75, -0.1, -w, 0.32);
    s.quadraticCurveTo(-w * 1.02, 0.76, 0, 1);
    s.quadraticCurveTo(w * 1.02, 0.76, w, 0.32);
    s.quadraticCurveTo(w * 0.75, -0.1, 0, 0.1);
    for (const side of [-1, 1]) {
      for (const [v, cx, half, ang] of [[0.3, 0.55, 0.34, 0.35], [0.47, 0.55, 0.34, 0.25], [0.63, 0.5, 0.3, 0.15], [0.78, 0.38, 0.2, 0.05]]) {
        const h = new THREE.Path();
        h.absellipse(side * w * cx, v, w * half, 0.022, 0, Math.PI * 2, false, side * ang);
        s.holes.push(h);
      }
      const h = new THREE.Path();
      h.absellipse(side * w * 0.2, 0.42, 0.035, 0.03, 0, Math.PI * 2, false, 0);
      s.holes.push(h);
    }
  }
  g = new THREE.ShapeGeometry(s, kind === "monstera" ? 4 : 4);
  unitLeafCache.set(kind, registerShared(g));
  return g;
}

/** Flat leaf geometry, base at the origin, pointing along +y, lying in the xy plane. */
function leafShape(len, wid, kind) {
  const g = getUnitLeaf(kind).clone();
  g.scale(wid, len, 1);
  return g;
}

/** Leaf placed with its base at p, heading h (about y), rising at angle tilt, rolled by roll. */
function placeLeaf(batch, mat, geo, p, heading, tilt, roll = 0) {
  geo.rotateY(roll);
  geo.rotateX(Math.PI / 2 - tilt);
  geo.rotateY(heading);
  geo.translate(p.x, p.y, p.z);
  batch.geo(geo, mat, 0, 0, 0);
}

function pot(batch, m, rTop, rBot, h, { mat = m.terracotta, rim = m.terracottaRim } = {}) {
  batch.cyl(rTop, rBot, h, 14, mat, 0, h / 2, 0);
  batch.cyl(rTop + 0.02, rTop + 0.02, h * 0.16, 14, rim, 0, h - h * 0.08, 0);
  batch.cyl(rTop - 0.01, rTop - 0.01, 0.01, 14, m.soil, 0, h - 0.02, 0);
  return h - 0.02;
}

// ─────────────────────────────────────────────────────────── plants

function monstera(batch, m, s, r) {
  const soil = pot(batch, m, 0.2 * s, 0.15 * s, 0.32 * s);
  const leaves = 11;
  for (let i = 0; i < leaves; i++) {
    const heading = (i / leaves) * Math.PI * 2 + r() * 0.5;
    const inner = i % 3 === 0;
    const reach = (inner ? 0.16 : 0.32 + r() * 0.12) * s;
    const height = (inner ? 0.62 : 0.32 + r() * 0.24) * s;
    const top = new THREE.Vector3(Math.sin(heading) * reach, soil + height, Math.cos(heading) * reach);
    const mid = new THREE.Vector3(top.x * 0.35, soil + height * 1.05, top.z * 0.35);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, soil, 0), mid, top);
    batch.geo(new THREE.TubeGeometry(curve, 6, 0.011 * s, 4, false), m.stem, 0, 0, 0);
    const len = (inner ? 0.32 : 0.36 + r() * 0.14) * s;
    const mat = inner ? m.leafLight : i % 2 ? m.leafDark : m.leafMid;
    placeLeaf(batch, mat, leafShape(len, len * 0.92, "monstera"), top, heading, inner ? 0.55 : 0.12 - r() * 0.25, (r() - 0.5) * 0.3);
  }
}

function bonsai(batch, m, s, r) {
  // Shallow glazed tray on little feet, a mound of moss, an S-curved trunk and pads of red leaves
  const potH = 0.1 * s;
  for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) batch.box(0.05 * s, 0.02 * s, 0.05 * s, m.glaze, fx * 0.2 * s, 0.01 * s, fz * 0.12 * s);
  batch.box(0.54 * s, potH, 0.36 * s, m.glaze, 0, 0.02 * s + potH / 2, 0);
  batch.box(0.58 * s, 0.025 * s, 0.4 * s, m.glaze, 0, 0.02 * s + potH, 0);
  const top = 0.02 * s + potH + 0.01 * s;
  batch.box(0.5 * s, 0.01, 0.32 * s, m.soil, 0, top - 0.005, 0);
  batch.geo(new THREE.SphereGeometry(0.16 * s, 10, 6), m.moss, -0.02 * s, top, 0, 0, 0, 0, 1.3, 0.22, 0.9);
  const P = (x, y, z) => new THREE.Vector3(x * s, top + y * s, z * s);
  // Exposed roots
  for (const [x, z] of [[-0.1, 0.05], [0.09, -0.04], [0.02, 0.09]]) limb(batch, m.bark, P(0, 0.05, 0), P(x, 0.0, z), 0.035 * s, 0.012 * s, 5);
  const trunk = [P(0, 0, 0), P(0.05, 0.12, 0.02), P(-0.03, 0.24, -0.01), P(0.03, 0.36, 0.02), P(0.0, 0.46, 0)];
  const radii = [0.055, 0.045, 0.036, 0.027, 0.018];
  for (let i = 0; i < trunk.length - 1; i++) limb(batch, m.bark, trunk[i], trunk[i + 1], radii[i] * s, radii[i + 1] * s, 7);
  // Branches ending in foliage pads
  const pads = [
    [trunk[1], P(-0.2, 0.18, 0.06), 0.13],
    [trunk[2], P(0.21, 0.3, -0.04), 0.12],
    [trunk[2], P(-0.12, 0.34, -0.12), 0.1],
    [trunk[3], P(0.12, 0.44, 0.1), 0.1],
    [trunk[4], P(-0.02, 0.56, 0.0), 0.12],
  ];
  for (const [from, to, size] of pads) {
    limb(batch, m.bark, from, to, 0.02 * s, 0.008 * s, 5);
    // A pad: a flattened cluster of leaf clumps, darker underneath and brighter on top
    const n = 7;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + r();
      const rr = size * s * (0.35 + r() * 0.55);
      const up = j % 2 ? 0.02 : -0.01;
      const shade = up > 0 ? 2 + Math.floor(r() * 2) : Math.floor(r() * 2);
      const c = 0.045 + r() * 0.035;
      batch.geo(new THREE.IcosahedronGeometry(c * s, 0), m.maple[shade], to.x + Math.cos(a) * rr, to.y + up * s, to.z + Math.sin(a) * rr * 0.8, r(), r(), r(), 1, 0.6, 1);
    }
    batch.geo(new THREE.IcosahedronGeometry(0.06 * s, 0), m.maple[3], to.x, to.y + 0.035 * s, to.z, 0, r(), 0, 1, 0.55, 1);
  }
  // A few fallen leaves on the moss
  for (let j = 0; j < 3; j++) batch.box(0.03 * s, 0.006, 0.03 * s, m.maple[1 + j], (r() - 0.5) * 0.36 * s, top + 0.02 * s, (r() - 0.5) * 0.2 * s, 0, r() * 3, 0);
}

function snakePlant(batch, m, s, r) {
  const soil = pot(batch, m, 0.2 * s, 0.17 * s, 0.34 * s, { mat: m.ceramic, rim: m.ceramic });
  const blades = 9;
  for (let i = 0; i < blades; i++) {
    const heading = (i / blades) * Math.PI * 2 + r() * 0.6;
    const len = (0.55 + r() * 0.4) * s;
    const wid = (0.075 + r() * 0.03) * s;
    const lean = 1.28 + r() * 0.2;
    const base = new THREE.Vector3(Math.sin(heading) * 0.06 * s, soil - 0.01, Math.cos(heading) * 0.06 * s);
    const roll = (r() - 0.5) * 1.2;
    placeLeaf(batch, m.bladeEdge, leafShape(len, wid, "blade"), base, heading, lean, roll);
    // The dark centre, a hair in front of the yellow edge
    const inner = leafShape(len * 0.94, wid * 0.7, "blade");
    inner.translate(0, 0, 0.003);
    placeLeaf(batch, i % 2 ? m.bladeDark : m.bladeMid, inner, base, heading, lean, roll);
  }
}

function pothos(batch, m, s, r) {
  // Trailing vines that spill over the rim and hang down the front (+z)
  const soil = pot(batch, m, 0.15 * s, 0.12 * s, 0.22 * s, { mat: m.ceramic, rim: m.ceramic });
  // [heading, reach, drop]: the vines toward the front (+z) hang over the edge; the side ones
  // only come down to the level the pot stands on
  const vines = [
    [0.4, 0.6, 0.34],
    [-0.45, 0.75, 0.42],
    [1.4, 0.4, 0.15],
    [-1.3, 0.45, 0.15],
    [0.05, 0.9, 0.5],
  ];
  for (const [heading, reach, drop] of vines) {
    const dx = Math.sin(heading);
    const dz = Math.cos(heading);
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, soil + 0.02, 0),
      new THREE.Vector3(dx * 0.12 * s, soil + 0.1 * s, dz * 0.12 * s),
      new THREE.Vector3(dx * reach * 0.55 * s, soil + 0.02 * s, dz * reach * 0.55 * s),
      new THREE.Vector3(dx * reach * 0.6 * s, soil - drop * s, dz * reach * 0.65 * s),
    );
    batch.geo(new THREE.TubeGeometry(curve, 10, 0.006 * s, 3, false), m.stem, 0, 0, 0);
    const n = 8;
    for (let j = 1; j <= n; j++) {
      const p = curve.getPoint(j / (n + 0.5));
      const side = j % 2 ? 1 : -1;
      const size = (0.17 - j * 0.009) * s;
      const mat = r() > 0.7 ? m.leafYellow : j % 3 ? m.leafMid : m.leafLight;
      placeLeaf(batch, mat, leafShape(size, size * 0.85, "heart"), p, heading + side * 1.1, 0.2 + r() * 0.5, (r() - 0.5) * 0.6);
    }
  }
  // A crown of leaves over the soil
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * Math.PI * 2;
    placeLeaf(batch, j % 2 ? m.leafLight : m.leafMid, leafShape(0.17 * s, 0.15 * s, "heart"), new THREE.Vector3(Math.sin(a) * 0.04 * s, soil + 0.02, Math.cos(a) * 0.04 * s), a, 0.7, 0);
  }
}

function palm(batch, m, s, r) {
  // Kentia palm in a charcoal planter: arching fronds, each a midrib with pairs of narrow leaflets
  const potH = 0.42 * s;
  batch.cyl(0.2 * s, 0.2 * s, potH, 16, m.charcoal, 0, potH / 2, 0);
  batch.cyl(0.21 * s, 0.21 * s, 0.03 * s, 16, m.charcoal, 0, potH - 0.015 * s, 0);
  const soil = potH - 0.02 * s;
  batch.cyl(0.19 * s, 0.19 * s, 0.01, 14, m.soil, 0, soil, 0);
  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const heading = (i / fronds) * Math.PI * 2 + r() * 0.4;
    const inner = i % 3 === 0;
    const len = (inner ? 0.75 : 0.95 + r() * 0.25) * s;
    const rise = (inner ? 0.9 : 0.55 + r() * 0.2) * len;
    const dx = Math.sin(heading);
    const dz = Math.cos(heading);
    const base = new THREE.Vector3(dx * 0.03 * s, soil, dz * 0.03 * s);
    // Stalk up, then the frond arches over and droops at the tip
    const curve = new THREE.QuadraticBezierCurve3(
      base,
      new THREE.Vector3(dx * len * 0.35, soil + rise * 1.25, dz * len * 0.35),
      new THREE.Vector3(dx * len, soil + rise * 0.55, dz * len),
    );
    batch.geo(new THREE.TubeGeometry(curve, 10, 0.012 * s, 4, false), m.stem, 0, 0, 0);
    const pairs = 13;
    for (let j = 2; j <= pairs; j++) {
      const u = j / (pairs + 0.6);
      const pt = curve.getPoint(u);
      const tg = curve.getTangent(u);
      const pitch = Math.asin(Math.max(-1, Math.min(1, tg.y)));
      const lsize = (0.24 * Math.sin(Math.PI * (0.15 + u * 0.8)) + 0.06) * s;
      for (const side of [-1, 1]) {
        // Leaflets angle forward along the frond and hang a little below it
        const g = leafShape(lsize, 0.035 * s, "leaflet");
        placeLeaf(batch, (j + i) % 3 ? m.leafLight : m.leafMid, g, pt, heading + side * 0.95, pitch * 0.6 - 0.35, side * 0.5);
      }
    }
  }
}

function fiddle(batch, m, s, r) {
  // Fiddle-leaf fig: a floor plant, one slim trunk with big glossy leaves spiralling up it
  const soil = pot(batch, m, 0.19 * s, 0.15 * s, 0.3 * s, { mat: m.basket, rim: m.basket });
  const P = (x, y, z) => new THREE.Vector3(x * s, soil + y * s, z * s);
  const trunk = [P(0, 0, 0), P(0.03, 0.4, 0.01), P(-0.01, 0.8, 0.02), P(0.02, 1.1, 0)];
  for (let i = 0; i < trunk.length - 1; i++) limb(batch, m.bark, trunk[i], trunk[i + 1], (0.026 - i * 0.005) * s, (0.021 - i * 0.005) * s, 6);
  const along = new THREE.CatmullRomCurve3(trunk);
  const leaves = 30;
  for (let i = 0; i < leaves; i++) {
    const u = 0.22 + (i / (leaves - 1)) * 0.78;
    const p = along.getPoint(u);
    const heading = i * 2.4 + r() * 0.3;
    const len = (0.34 + r() * 0.08 - (u > 0.9 ? 0.08 : 0)) * s;
    // Lower leaves stand out level and droop a little, the top ones point up
    placeLeaf(batch, i % 3 ? m.fig : m.figLight, leafShape(len, len * 0.74, "fiddle"), p, heading, 0.05 + u * 0.75 + r() * 0.15, (r() - 0.5) * 0.5);
  }
  // A crown of young leaves at the top
  const tip = trunk[trunk.length - 1];
  for (let j = 0; j < 4; j++) placeLeaf(batch, m.figLight, leafShape(0.22 * s, 0.16 * s, "fiddle"), tip, j * 1.6, 1.15, 0);
}

function fern(batch, m, s, r) {
  // Boston fern: a white pot under a fountain of arching fronds that spill over the rim
  const soil = pot(batch, m, 0.16 * s, 0.12 * s, 0.22 * s, { mat: m.ceramic, rim: m.ceramic });
  const fronds = 18;
  for (let i = 0; i < fronds; i++) {
    const heading = (i / fronds) * Math.PI * 2 + r() * 0.3;
    const inner = i % 3 === 0;
    const len = (inner ? 0.36 : 0.46 + r() * 0.16) * s;
    const dx = Math.sin(heading);
    const dz = Math.cos(heading);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(dx * 0.02 * s, soil, dz * 0.02 * s),
      new THREE.Vector3(dx * len * 0.4, soil + (inner ? 0.36 : 0.24) * s, dz * len * 0.4),
      new THREE.Vector3(dx * len, soil + (inner ? 0.12 : -0.12 - r() * 0.12) * s, dz * len),
    );
    batch.geo(new THREE.TubeGeometry(curve, 8, 0.005 * s, 3, false), m.stem, 0, 0, 0);
    const pairs = 11;
    for (let j = 1; j <= pairs; j++) {
      const u = j / (pairs + 0.5);
      const pt = curve.getPoint(u);
      const tg = curve.getTangent(u);
      const pitch = Math.asin(Math.max(-1, Math.min(1, tg.y)));
      const lsize = (0.09 * Math.sin(Math.PI * (0.2 + u * 0.75)) + 0.025) * s;
      for (const side of [-1, 1]) {
        placeLeaf(batch, (i + j) % 4 ? m.fern : m.fernDark, leafShape(lsize, 0.03 * s, "leaflet"), pt, heading + side * 1.2, pitch * 0.7 - 0.2, side * 0.4);
      }
    }
  }
}

function cactus(batch, m, s, r) {
  // A ribbed column cactus with two arms, one in flower, in a little terracotta pot
  const soil = pot(batch, m, 0.1 * s, 0.08 * s, 0.13 * s);
  const R = 0.05 * s;
  const H = 0.32 * s;
  batch.cyl(R, R * 1.05, H, 10, m.cactus, 0, soil + H / 2, 0);
  batch.geo(new THREE.SphereGeometry(R, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), m.cactus, 0, soil + H, 0, 0, 0, 0, 1, 0.7, 1);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    batch.box(0.012 * s, H * 0.92, 0.012 * s, m.cactusRib, Math.sin(a) * R * 0.98, soil + H * 0.48, Math.cos(a) * R * 0.98, 0, a, 0);
  }
  const P = (x, y, z) => new THREE.Vector3(x * s, soil + y * s, z * s);
  const arm = (side, y0, out, up, flower) => {
    const a = P(side * 0.03, y0, 0);
    const b = P(side * out, y0 + 0.02, 0);
    const c = P(side * out, y0 + up, 0);
    limb(batch, m.cactus, a, b, 0.028 * s, 0.03 * s, 8);
    batch.geo(new THREE.SphereGeometry(0.03 * s, 8, 6), m.cactus, b.x, b.y, b.z);
    limb(batch, m.cactus, b, c, 0.03 * s, 0.028 * s, 8);
    batch.geo(new THREE.SphereGeometry(0.028 * s, 8, 6), m.cactus, c.x, c.y, c.z, 0, 0, 0, 1, 0.8, 1);
    if (flower) {
      for (let k = 0; k < 5; k++) {
        const t = (k / 5) * Math.PI * 2;
        batch.geo(new THREE.SphereGeometry(0.014 * s, 6, 4), m.flower, c.x + Math.sin(t) * 0.014 * s, c.y + 0.03 * s, c.z + Math.cos(t) * 0.014 * s, 0, 0, 0, 1, 0.5, 1);
      }
      batch.geo(new THREE.SphereGeometry(0.008 * s, 6, 4), m.leafYellow, c.x, c.y + 0.035 * s, c.z);
    }
  };
  arm(1, 0.12, 0.1, 0.12, true);
  arm(-1, 0.18, 0.09, 0.08, false);
}

const BUILDERS = { monstera, bonsai, snake: snakePlant, pothos, palm, fiddle, fern, cactus };

/**
 * A plant: kind "monstera", "bonsai", "snake", "pothos", "palm", "fiddle", "fern" or "cactus";
 * scale 1 is a sill-sized plant.
 */
export function createPlant(kind, scale = 1, seed = 1) {
  const g = new THREE.Group();
  const m = mats();
  const batch = new DecorBatch(null, { vertexColorMatSingle: m.vcSingle, vertexColorMatDouble: m.vcDouble });
  (BUILDERS[kind] || monstera)(batch, m, scale, rng(seed));
  batch.build(g);
  return g;
}
