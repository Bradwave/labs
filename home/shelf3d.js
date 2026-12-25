// Labs · home/shelf3d.js
// The box shelf: the bookcase on the back wall where the small apps ("tier": "box" in
// apps.json) stand as game boxes. The front of a box is the app's own favicon.svg on its brand colour, so a new box needs
// no drawing of its own here. buildBoxShelf() adds the furniture and what is in and on it to the room's static batch;
// createBox3D() makes one box, with the same interface as createApparatus3D() (home/apparatus3d.js).
// Which place each box has is decided in benches.js (buildShelfLayout).

import { toonMat, registerShared, disposeObjectTree } from "./cel.js";
import { DecorBatch, canvas, pixelTex, rng, hashStr, lampGlow } from "./decor-common.js";
import { createPlant } from "./plants.js";
import { SHELF } from "./benches.js";

// ─────────────────────────────────────────────────────────── furniture

export function buildBoxShelf(k, shelf) {
  const { batch, p, mats } = k;
  const { x, z, width: W, depth: D, topY, tiers, tierH } = shelf;
  const { oak } = mats;
  const r = rng(hashStr(`${shelf.tableId}-${k.roomId}`));
  batch.frame(null);
  // same build as woodBookcase() (decor-common.js), which it stands in for
  batch.box(W, SHELF.base, D, oak, x, SHELF.base / 2, z);
  for (const sx of [-1, 1]) batch.box(0.08, topY + 0.02, D, oak, x + sx * (W / 2 + 0.03), (topY + 0.02) / 2, z);
  batch.box(W, topY - 0.1, 0.03, p.shelfBack, x, topY / 2 + 0.05, z - D / 2 + 0.02);
  for (let i = 1; i < tiers; i++) batch.box(W, 0.05, D - 0.06, oak, x, SHELF.base + i * tierH - 0.025, z);
  batch.box(W + 0.14, 0.08, D, oak, x, topY + 0.02, z);
  // a paper label on the edge of the shelf under every box
  for (const s of shelf.slots) batch.box(0.26, 0.045, 0.012, p.cream, s.worldX, s.worldY - 0.027, z + D / 2 + (s.worldY > 0.5 ? -0.025 : 0.006));

  // The pieces of the room, in turn; a second shelf starts from the middle of the list
  const all = TOPS[k.roomId] || TOPS[k.theme] || TOPS.generic,
    from = shelf.index ? all.length >> 1 : 0,
    pieces = [...all.slice(from), ...all.slice(0, from)];
  // On top, two groups, one at each end, as where one puts things down
  const onTop = pieces.splice(0, shelf.cols),
    half = Math.ceil(onTop.length / 2);
  let at = x - W / 2 + 0.04;
  for (const piece of onTop.slice(0, half)) {
    put(k, piece, at + widthOf(piece) / 2, topY + 0.06, z + 0.02);
    at += widthOf(piece) + 0.03;
  }
  at = x + W / 2 - 0.04;
  for (const piece of onTop.slice(half).reverse()) {
    put(k, piece, at - widthOf(piece) / 2, topY + 0.06, z + 0.02);
    at -= widthOf(piece) + 0.03;
  }
  // Inside, the stretches without boxes, from the widest: the pieces go where there is most company
  const S = { k, r, front: z + 0.3, H: tierH - 0.05, style: k.books || { mats: p.bookMats }, pieces, turn: 0 };
  const order = [...pieces];
  for (const f of [...shelf.fill].sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0) || b.worldY - a.worldY)) {
    // first the pieces that go with the subject of the boxes nearby, then the others in their order
    const fits = (q) => (f.topic?.pieces?.includes(q) ? 1 : 0);
    pieces.sort((a, b) => fits(b) - fits(a) || order.indexOf(a) - order.indexOf(b));
    fillStretch(S, f);
  }
}

const between = (r, a, b) => a + r() * (b - a);

// A piece at (x, y, z), smaller if needed. Pieces draw around the origin, in the batch and in a group of their own
function put(k, piece, x, y, z, scale = 1) {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(scale);
  root.updateMatrix();
  k.root.add(root);
  k.batch.frame(root.matrix);
  (typeof piece === "string" ? PIECES[piece] : piece)({ ...k, root }, 0, 0, 0);
  k.batch.frame(null);
}

// A stretch of shelf between x0 and x1, packed from end to end like a real one: books stand in runs, the last of a run may
// lean on the others, some lie flat with something on them, and a piece always has books next to it.
function fillStretch(S, { x0, x1, worldY: y, row }) {
  const { r, pieces } = S;
  let x = x0 + 0.02,
    before = null; // what stands on the left
  const end = x1 - 0.02;
  if (row === 0 && end - x > 1.2) {
    // heavy things at the bottom
    const n = end - x > 2 ? 2 : 1;
    for (let i = 0; i < n; i++, x += 0.7) bin(S, x + 0.34, y);
    before = "bin";
  }
  while (end - x > 0.05) {
    const left = end - x,
      piece = pieces[0],
      w = piece ? widthOf(piece) : 9;
    if (before === "books" && left >= w) {
      // the piece, right against the books; if little is left after it, it takes that too
      const rest = left - w,
        room = rest < 0.22 ? left : w;
      put(S.k, pieces.shift(), x + room / 2, y, S.front - 0.24);
      x += room;
      before = "piece";
    } else if (before !== "flat" && before !== "books" && left > 0.62 && S.turn++ % 3 === 1) {
      const fw = between(r, 0.54, 0.6);
      flat(S, x + fw / 2, y);
      x += fw + 0.02;
      before = "flat";
    } else {
      // a run of books: up to the next piece, or to the end
      let run = piece && left > w + 0.3 ? Math.min(left - w, between(r, 0.42, 1.15)) : left;
      if (left - run < 0.22) run = left;
      books(S, x, x + run, y, run > 0.55 && (run < left || r() > 0.5));
      x += run;
      before = "books";
    }
  }
}

// Upright books that fill x0…x1 exactly, some in sets with the same binding; the last one can lean on the others
function books({ k, r, front, H, style }, x0, x1, y, lean) {
  const { batch, p, mats } = k,
    n = style.mats.length,
    end = lean ? x1 - 0.25 : x1,
    list = [];
  let sum = 0,
    last = Math.floor(r() * n);
  const mat = () => style.mats[(last = (last + 1 + Math.floor(r() * (n - 1))) % n)]; // never twice the same in a row
  while (sum < end - x0 - 0.03) {
    const set = r() > 0.8 ? 3 : 1,
      b = { w: between(r, 0.065, set > 1 ? 0.09 : 0.13), h: H * between(r, 0.6, 0.92), d: between(r, 0.4, 0.5), m: mat(), band: set > 1 || r() > 0.55 };
    // the volumes of a set are parted by a thin dark one, or they would look like a single thick book
    for (let i = 0; i < set && sum < end - x0 - 0.03; i++) {
      list.push(b);
      sum += b.w;
      if (i < set - 1) list.push({ ...b, w: 0.022, h: b.h * 0.94, d: b.d - 0.03, m: p.darkWood, band: false }), (sum += 0.022);
    }
  }
  const fit = (end - x0) / sum;
  let x = x0;
  for (const b of list) {
    const w = b.w * fit;
    batch.box(w - 0.008, b.h, b.d, b.m, x + w / 2, y + b.h / 2, front - b.d / 2);
    if (b.band)
      for (const at of style.gilt ? [0.2, 0.82] : [0.78]) batch.box(w - 0.004, style.gilt ? 0.02 : 0.05, 0.01, style.gilt ? mats.brass : p.cream, x + w / 2, y + b.h * at, front + 0.002);
    x += w;
  }
  if (lean) {
    const h = H * 0.74,
      a = 0.24;
    batch.box(0.085, h, 0.44, mat(), end + 0.05 + (h / 2) * Math.sin(a), y + (h / 2) * Math.cos(a) + 0.008, front - 0.22, 0, 0, a);
  }
}

// Books lying flat, with a small piece on them
function flat({ k, r, front, H, style, pieces }, x, y) {
  let h = 0;
  for (let n = 0; n < 3; n++) {
    const bh = between(r, 0.055, 0.09),
      w = between(r, 0.46, 0.54);
    k.batch.box(w, bh, 0.42, style.mats[Math.floor(r() * style.mats.length)], x, y + h + bh / 2, front - 0.23, 0, between(r, -0.1, 0.1), 0);
    h += bh;
  }
  const i = pieces.findIndex((q) => widthOf(q) < 0.6);
  if (i >= 0) put(k, pieces.splice(i, 1)[0], x, y + h, front - 0.24, Math.min(0.75, (H - h - 0.03) / 0.62));
}

// A storage bin with its label
function bin({ k, r, front }, x, y) {
  const { batch, p } = k,
    m = [p.card, p.blue, p.card, p.lilac][Math.floor(r() * 4)];
  batch.box(0.64, 0.44, 0.52, m, x, y + 0.22, front - 0.27);
  batch.box(0.67, 0.05, 0.55, p.cream, x, y + 0.46, front - 0.27);
  batch.box(0.24, 0.13, 0.012, p.paper, x, y + 0.25, front - 0.005);
}

// ─────────────────────────────────────────────────────────── on top of the shelf

const ball = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const ring = (r, tube, seg = 20) => new THREE.TorusGeometry(r, tube, 5, seg);

// each piece stands on (x, y, z), is at most ~0.75 wide and ~0.65 high, and is static unless it adds an animator
const PIECES = {
  plant: (kind, scale) =>
    Object.assign(
      (k, x, y, z) => {
        const g = createPlant(kind, scale, hashStr(k.roomId + kind) % 97);
        g.position.set(x, y, z);
        g.rotation.y = 0.6;
        k.root.add(g);
      },
      { width: kind === "cactus" ? 0.36 : 0.6 },
    ),
  globe(k, x, y, z) {
    const { batch, p, mats } = k;
    batch.cyl(0.13, 0.17, 0.05, 12, p.darkWood, x, y + 0.025, z);
    batch.cyl(0.025, 0.025, 0.12, 6, mats.brass, x, y + 0.1, z);
    batch.geo(ring(0.245, 0.014), mats.brass, x, y + 0.38, z, 0, 0.3, 0.41);
    const g = new THREE.Group(),
      own = new DecorBatch();
    own.geo(ball(0.21, 16, 12), p.blue, 0, 0, 0);
    // land: flattened lumps just proud of the sea
    for (const [la, lo, s, sy] of [[0.5, 0, 0.12, 0.09], [0, 0.35, 0.1, 0.13], [0.75, 1.6, 0.16, 0.08], [-0.4, 2.35, 0.07, 0.06], [0.6, 3.8, 0.11, 0.1], [-0.25, 4.5, 0.08, 0.13], [-1.4, 0, 0.09, 0.09]])
      own.geo(ball(1, 8, 6), la < -1 ? p.white : p.green, Math.cos(la) * Math.sin(lo) * 0.185, Math.sin(la) * 0.185, Math.cos(la) * Math.cos(lo) * 0.185, 0, lo, 0, s, sy, 0.035);
    own.build(g);
    g.position.set(x, y + 0.38, z);
    g.rotation.z = -0.41;
    k.root.add(g);
    k.animators.push((t) => (g.rotation.y = t * 0.22));
  },
  gyroscope(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.cyl(0.12, 0.16, 0.05, 12, p.rubber, x, y + 0.025, z);
    batch.cyl(0.02, 0.03, 0.12, 6, mats.brass, x, y + 0.1, z);
    batch.geo(ring(0.23, 0.016), mats.steel, x, y + 0.38, z);
    const g = new THREE.Group(),
      own = new DecorBatch();
    own.geo(ring(0.19, 0.014), mats.brass, 0, 0, 0, Math.PI / 2);
    own.cyl(0.012, 0.012, 0.4, 6, mats.brass, 0, 0, 0);
    own.cyl(0.13, 0.13, 0.045, 14, p.coral, 0, 0, 0);
    own.build(g);
    g.position.set(x, y + 0.38, z);
    k.root.add(g);
    k.animators.push((t) => g.rotation.set(0.35 * Math.sin(t * 0.7), t * 1.1, 0.35 * Math.cos(t * 0.7)));
  },
  atom(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.cyl(0.11, 0.15, 0.05, 12, p.rubber, x, y + 0.025, z);
    batch.cyl(0.012, 0.012, 0.18, 6, mats.steel, x, y + 0.13, z);
    for (const [dx, dy, dz, m] of [[0.04, 0, 0.03, p.red], [-0.04, 0.02, 0, p.yellow], [0, 0.05, -0.03, p.red], [0, -0.04, 0.02, p.yellow]]) batch.geo(ball(0.055, 8, 6), m, x + dx, y + 0.37 + dy, z + dz);
    const tilts = [0.2, 1.25, 2.3];
    tilts.forEach((a) => batch.geo(ring(0.25, 0.009, 24), mats.steel, x, y + 0.37, z, Math.PI / 2 - 0.35, a, 0));
    const es = tilts.map((a) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y + 0.37, z);
      pivot.rotation.set(Math.PI / 2 - 0.35, a, 0);
      const e = new THREE.Mesh(ball(0.035, 8, 6), p.blue);
      pivot.add(e);
      k.root.add(pivot);
      return e;
    });
    const at = (t) => es.forEach((e, i) => e.position.set(0.25 * Math.cos(t * 1.7 + i * 2.1), 0.25 * Math.sin(t * 1.7 + i * 2.1), 0));
    at(0);
    k.animators.push(at);
  },
  prism(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.box(0.62, 0.04, 0.4, p.darkWood, x, y + 0.02, z);
    batch.cyl(0.03, 0.05, 0.1, 6, mats.brass, x - 0.08, y + 0.09, z);
    batch.cyl(0.17, 0.17, 0.3, 3, p.glassBlue, x - 0.08, y + 0.28, z, Math.PI / 2, 0, 0);
    batch.box(0.2, 0.014, 0.014, p.white, x - 0.26, y + 0.24, z + 0.08, 0, 0, 0.25);
    [p.red, p.yellow, p.green, p.blue, p.lilac].forEach((m, i) => batch.box(0.26, 0.02, 0.02, m, x + 0.17, y + 0.27 - i * 0.026, z + 0.08, 0, 0, -0.1 - i * 0.11));
  },
  telescope(k, x, y, z) {
    const { batch, mats, p } = k;
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      batch.cyl(0.014, 0.014, 0.34, 5, p.darkWood, x + Math.cos(a) * 0.08, y + 0.16, z + Math.sin(a) * 0.08, -Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
    }
    batch.cyl(0.05, 0.05, 0.42, 10, mats.brass, x, y + 0.4, z, 0, 0.5, -0.95);
    batch.cyl(0.062, 0.062, 0.06, 10, p.darkWood, x + 0.17, y + 0.52, z - 0.09, 0, 0.5, -0.95);
    batch.cyl(0.035, 0.035, 0.14, 8, p.rubber, x - 0.2, y + 0.26, z + 0.11, 0, 0.5, -0.95);
  },
  trophy(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.box(0.24, 0.12, 0.24, p.darkWood, x, y + 0.06, z);
    batch.box(0.14, 0.05, 0.01, p.cream, x, y + 0.06, z + 0.125);
    batch.cyl(0.03, 0.07, 0.12, 8, mats.brass, x, y + 0.18, z);
    batch.cyl(0.15, 0.07, 0.22, 12, mats.brass, x, y + 0.35, z);
    for (const s of [-1, 1]) batch.geo(new THREE.TorusGeometry(0.07, 0.014, 5, 10), mats.brass, x + s * 0.15, y + 0.36, z);
  },
  books(k, x, y, z) {
    const { batch, p } = k;
    let h = y;
    [[0.54, 0.09, 4, 0.1], [0.48, 0.07, 6, -0.12], [0.44, 0.08, 2, 0.2]].forEach(([w, bh, m, ry]) => {
      batch.box(w, bh, 0.36, p.bookMats[m], x, h + bh / 2, z, 0, ry, 0);
      batch.box(w - 0.02, bh - 0.025, 0.365, p.cream, x + 0.012, h + bh / 2, z, 0, ry, 0);
      h += bh;
    });
    batch.cyl(0.065, 0.055, 0.13, 10, p.coral, x - 0.05, h + 0.065, z);
    batch.geo(new THREE.TorusGeometry(0.04, 0.012, 4, 8), p.coral, x + 0.03, h + 0.065, z);
  },
  row(k, x, y, z) {
    const { batch, p, mats } = k;
    let bx = x - 0.32;
    [[0.1, 0.46, 0], [0.08, 0.52, 3], [0.12, 0.42, 6], [0.07, 0.5, 5], [0.1, 0.44, 1]].forEach(([w, h, m]) => {
      batch.box(w - 0.006, h, 0.34, p.bookMats[m], bx + w / 2, y + h / 2, z);
      batch.box(w - 0.002, 0.02, 0.006, mats.brass, bx + w / 2, y + h * 0.8, z + 0.172);
      bx += w;
    });
    batch.box(0.09, 0.46, 0.34, p.bookMats[7], bx + 0.12, y + 0.225, z, 0, 0, 0.3);
    batch.box(0.03, 0.24, 0.3, mats.steel, x - 0.34, y + 0.12, z);
  },
  solids(k, x, y, z) {
    const { batch, p } = k;
    batch.box(0.74, 0.05, 0.36, p.darkWood, x, y + 0.025, z);
    batch.geo(new THREE.IcosahedronGeometry(0.15, 0), p.yellow, x - 0.2, y + 0.19, z + 0.02, 0.4, 0.3, 0);
    batch.geo(new THREE.TetrahedronGeometry(0.13, 0), p.coral, x + 0.06, y + 0.12, z + 0.08, Math.PI * 0.196, 0, Math.PI / 4);
    batch.geo(new THREE.DodecahedronGeometry(0.13, 0), p.lilac, x + 0.24, y + 0.17, z - 0.04, 0.2, 0.5, 0);
    batch.geo(new THREE.OctahedronGeometry(0.11, 0), p.green, x + 0.02, y + 0.16, z - 0.1, 0, 0.4, 0);
  },
  knot(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.box(0.26, 0.14, 0.26, p.rubber, x, y + 0.07, z);
    batch.geo(new THREE.TorusKnotGeometry(0.15, 0.042, 60, 7, 2, 3), mats.brass, x, y + 0.38, z, 0, 0.6, 0);
  },
  abacus(k, x, y, z) {
    const { batch, p, mats } = k;
    for (const s of [-1, 1]) {
      batch.box(0.04, 0.46, 0.05, p.darkWood, x + s * 0.3, y + 0.25, z);
      batch.box(0.05, 0.04, 0.22, p.darkWood, x + s * 0.3, y + 0.02, z);
    }
    batch.box(0.64, 0.04, 0.05, p.darkWood, x, y + 0.47, z);
    [p.red, p.yellow, p.blue, p.green].forEach((m, i) => {
      const h = y + 0.1 + i * 0.1,
        n = [3, 5, 2, 4][i];
      batch.cyl(0.006, 0.006, 0.6, 4, mats.steel, x, h, z, 0, 0, Math.PI / 2);
      for (let b = 0; b < 7; b++) batch.cyl(0.042, 0.042, 0.045, 8, m, x + (b < n ? -0.25 + b * 0.05 : 0.25 - (6 - b) * 0.05), h, z, 0, 0, Math.PI / 2);
    });
  },
  hourglass(k, x, y, z) {
    const { batch, p } = k;
    for (const h of [0.025, 0.475]) batch.cyl(0.14, 0.14, 0.05, 12, p.darkWood, x, y + h, z);
    for (let i = 0; i < 3; i++) batch.cyl(0.012, 0.012, 0.42, 5, p.darkWood, x + 0.12 * Math.cos(i * 2.1 + 0.4), y + 0.25, z + 0.12 * Math.sin(i * 2.1 + 0.4));
    batch.cyl(0.02, 0.1, 0.2, 10, p.yellow, x, y + 0.15, z);
    batch.cyl(0.1, 0.02, 0.2, 10, p.glassBlue, x, y + 0.35, z);
  },
  lamp(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.cyl(0.13, 0.15, 0.04, 12, mats.brass, x, y + 0.02, z);
    batch.cyl(0.014, 0.014, 0.42, 6, mats.brass, x, y + 0.24, z);
    batch.cyl(0.1, 0.2, 0.2, 12, p.green, x, y + 0.52, z);
    lampGlow(k, k.root, x, y + 0.42, z, { radius: 0.045, reach: 1.4 });
  },
  cube(k, x, y, z) {
    const { batch, p } = k,
      faces = [p.red, p.yellow, p.blue, p.green, p.coral, p.white];
    batch.box(0.4, 0.05, 0.36, p.darkWood, x, y + 0.025, z);
    // a colour cube left unsolved, standing askew
    const s = 0.1,
      a = 0.5;
    batch.box(3 * s, 3 * s, 3 * s, p.rubber, x, y + 0.05 + 1.5 * s, z, 0, a, 0);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const u = (i - 1) * s,
          h = y + 0.05 + (j + 0.5) * s,
          o = 1.5 * s + 0.003;
        batch.box(0.084, 0.084, 0.006, faces[(i * 2 + j * 3) % 6], x + u * Math.cos(a) + o * Math.sin(a), h, z - u * Math.sin(a) + o * Math.cos(a), 0, a, 0);
        batch.box(0.006, 0.084, 0.084, faces[(i + j * 2 + 3) % 6], x - o * Math.cos(a) + u * Math.sin(a), h, z + o * Math.sin(a) + u * Math.cos(a), 0, a, 0);
        batch.box(0.084, 0.006, 0.084, faces[(i * 3 + j + 1) % 6], x + u * Math.cos(a) + (j - 1) * s * Math.sin(a), y + 0.05 + 3 * s + 0.003, z - u * Math.sin(a) + (j - 1) * s * Math.cos(a), 0, a, 0);
      }
  },
  metronome(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.geo(new THREE.CylinderGeometry(0.09, 0.21, 0.5, 4, 1), p.darkWood, x, y + 0.25, z, 0, Math.PI / 4, 0);
    batch.box(0.09, 0.34, 0.012, p.cream, x, y + 0.27, z + 0.108, -0.17, 0, 0);
    const arm = new THREE.Group(),
      own = new DecorBatch();
    own.box(0.014, 0.42, 0.01, mats.steel, 0, 0.21, 0);
    own.box(0.06, 0.055, 0.03, mats.brass, 0, 0.3, 0);
    own.build(arm);
    arm.position.set(x, y + 0.1, z + 0.165);
    k.root.add(arm);
    k.animators.push((t) => (arm.rotation.z = 0.42 * Math.sin(t * 3.1)));
  },
  microscope(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.box(0.26, 0.05, 0.34, p.rubber, x, y + 0.025, z);
    batch.box(0.07, 0.36, 0.07, p.cream, x, y + 0.23, z - 0.12);
    batch.box(0.07, 0.07, 0.2, p.cream, x, y + 0.42, z - 0.05);
    batch.box(0.2, 0.025, 0.2, p.rubber, x, y + 0.17, z + 0.03);
    batch.cyl(0.035, 0.035, 0.24, 10, p.cream, x, y + 0.42, z + 0.05, 0.25);
    batch.cyl(0.028, 0.028, 0.08, 8, p.rubber, x, y + 0.56, z + 0.09, 0.25);
    batch.cyl(0.018, 0.024, 0.08, 8, mats.brass, x, y + 0.27, z + 0.015, 0.25);
    for (const s of [-1, 1]) batch.cyl(0.035, 0.035, 0.03, 10, mats.steel, x + s * 0.05, y + 0.2, z - 0.12, 0, 0, Math.PI / 2);
  },
  balance(k, x, y, z) {
    const { batch, mats, p } = k;
    batch.box(0.42, 0.05, 0.24, p.darkWood, x, y + 0.025, z);
    batch.cyl(0.014, 0.02, 0.46, 6, mats.brass, x, y + 0.28, z);
    batch.geo(ball(0.028, 8, 6), mats.brass, x, y + 0.52, z);
    const beam = new THREE.Group(),
      own = new DecorBatch();
    own.box(0.56, 0.018, 0.018, mats.brass, 0, 0, 0);
    own.build(beam);
    beam.position.set(x, y + 0.47, z);
    k.root.add(beam);
    // the pans hang straight whatever the beam does
    const pans = [-1, 1].map((s) => {
      const g = new THREE.Group(),
        b = new DecorBatch();
      for (const d of [-1, 1]) b.cyl(0.004, 0.004, 0.25, 3, mats.steel, d * 0.045, -0.12, 0, 0, 0, d * 0.36);
      b.cyl(0.1, 0.07, 0.025, 12, mats.brass, 0, -0.245, 0);
      if (s < 0) b.box(0.07, 0.07, 0.07, p.coral, 0, -0.197, 0);
      else for (const d of [-0.035, 0.035]) b.cyl(0.026, 0.026, 0.06, 8, p.blue, d, -0.2, 0);
      b.build(g);
      k.root.add(g);
      return g;
    });
    const at = (t) => {
      const a = 0.09 * Math.sin(t * 0.9);
      beam.rotation.z = a;
      pans.forEach((g, i) => ((s) => g.position.set(x + s * 0.27 * Math.cos(a), y + 0.47 + s * 0.27 * Math.sin(a), z))(i ? 1 : -1));
    };
    at(0);
    k.animators.push(at);
  },
  maps(k, x, y, z) {
    const { batch, p } = k;
    batch.cyl(0.17, 0.14, 0.3, 10, p.coral, x - 0.06, y + 0.15, z);
    batch.cyl(0.175, 0.175, 0.03, 10, p.cream, x - 0.06, y + 0.3, z);
    [[-0.13, 0.05, 0.52, 0.14, p.cream], [0, -0.05, 0.6, -0.06, p.paper], [0.03, 0.07, 0.5, -0.2, p.blue], [-0.09, -0.07, 0.56, 0.06, p.yellow]].forEach(([dx, dz, h, lean, m]) => batch.cyl(0.04, 0.04, h, 8, m, x + dx, y + h / 2 + 0.04, z + dz, 0, 0, lean));
    // one has rolled away
    batch.cyl(0.04, 0.04, 0.4, 8, p.white, x + 0.24, y + 0.04, z + 0.03, Math.PI / 2, 0, 0.25);
  },
  frame(k, x, y, z) {
    const { batch, p, mats } = k;
    batch.box(0.4, 0.5, 0.035, p.darkWood, x, y + 0.26, z - 0.02, -0.16);
    batch.box(0.32, 0.42, 0.012, p.cream, x, y + 0.263, z + 0.004, -0.16);
    // a parabola of dots: the first plot of the lab
    for (let i = -3; i <= 3; i++) batch.geo(ball(0.017, 6, 5), i ? p.blue : p.red, x + i * 0.042, y + 0.15 + i * i * 0.025, z + 0.03 - i * i * 0.004);
    batch.cyl(0.05, 0.05, 0.09, 10, mats.brass, x + 0.27, y + 0.045, z + 0.08);
    batch.cyl(0.008, 0.008, 0.2, 5, p.yellow, x + 0.26, y + 0.15, z + 0.08, 0, 0, -0.15);
    batch.cyl(0.008, 0.008, 0.18, 5, p.red, x + 0.285, y + 0.14, z + 0.08, 0.1, 0, 0.12);
  },
  radio(k, x, y, z) {
    const { batch, p, mats } = k;
    batch.box(0.6, 0.36, 0.24, p.green, x, y + 0.2, z);
    batch.box(0.54, 0.3, 0.01, p.cream, x, y + 0.2, z + 0.122);
    for (let i = 0; i < 6; i++) batch.box(0.26, 0.014, 0.012, p.darkWood, x - 0.11, y + 0.1 + i * 0.04, z + 0.128);
    batch.box(0.18, 0.05, 0.012, p.yellow, x + 0.15, y + 0.29, z + 0.128);
    batch.box(0.008, 0.05, 0.016, p.red, x + 0.17, y + 0.29, z + 0.13);
    for (const s of [0.09, 0.21]) batch.cyl(0.036, 0.036, 0.03, 10, mats.brass, x + s, y + 0.15, z + 0.135, Math.PI / 2);
    batch.cyl(0.006, 0.006, 0.34, 4, mats.steel, x + 0.2, y + 0.5, z - 0.06, 0, 0, -0.45);
    for (const s of [-1, 1]) batch.box(0.05, 0.02, 0.2, p.rubber, x + s * 0.22, y + 0.01, z);
  },
  robot(k, x, y, z) {
    const { batch, p, mats } = k;
    batch.box(0.26, 0.24, 0.18, p.blue, x, y + 0.2, z);
    batch.box(0.22, 0.17, 0.17, p.cream, x, y + 0.43, z);
    for (const s of [-1, 1]) {
      batch.box(0.08, 0.09, 0.12, mats.steel, x + s * 0.07, y + 0.045, z + 0.02);
      batch.box(0.06, 0.2, 0.08, mats.steel, x + s * 0.17, y + 0.2, z);
      batch.box(0.045, 0.045, 0.01, p.rubber, x + s * 0.05, y + 0.45, z + 0.088);
    }
    batch.cyl(0.008, 0.008, 0.1, 4, mats.steel, x, y + 0.56, z);
    batch.geo(ball(0.028, 6, 5), p.red, x, y + 0.62, z);
  },
};

// How much shelf each piece takes
const WIDTHS = { globe: 0.52, gyroscope: 0.5, atom: 0.54, prism: 0.64, telescope: 0.5, trophy: 0.44, books: 0.58, row: 0.76, solids: 0.78, knot: 0.44, abacus: 0.7, hourglass: 0.32, lamp: 0.44, cube: 0.46, metronome: 0.38, microscope: 0.34, balance: 0.66, maps: 0.56, frame: 0.6, radio: 0.64, robot: 0.42 };
const widthOf = (piece) => (typeof piece === "string" ? WIDTHS[piece] : piece.width) || 0.5;

// The first three or four stand on top; the others are inside, among the books and the boxes.
const TOPS = {
  mechanics: ["globe", "books", "gyroscope", "metronome", "balance", "trophy", PIECES.plant("cactus", 0.9), "frame", "hourglass", "maps"],
  modern: ["telescope", "row", PIECES.plant("fern", 0.75), "microscope", "prism", PIECES.plant("cactus", 0.9), "radio", "atom", "frame"],
  math: [PIECES.plant("pothos", 1.1), "books", "row", "solids", "cube", "abacus", "hourglass", "knot", PIECES.plant("cactus", 0.9), "metronome", "globe", "lamp"],
  physics: ["atom", "books", PIECES.plant("pothos", 1.05), "balance", "prism", "globe", "microscope", "radio", "maps"],
  xr: ["robot", PIECES.plant("cactus", 1), "books", "cube", "radio", "knot", "atom", "frame"],
  generic: [PIECES.plant("snake", 0.75), "robot", "books", "hourglass", "cube", "trophy", "radio", "metronome"],
};

// ─────────────────────────────────────────────────────────── a box

const PX = 88; // texels per unit on the front of a box
const vcMat = registerShared(toonMat(0xffffff, { vertexColors: true }));
const hitMat = registerShared(new THREE.MeshBasicMaterial({ visible: false }));
const hex = (s, d) => {
  const n = parseInt(String(s || "").replace("#", ""), 16);
  return Number.isFinite(n) ? n : d;
};

export function createBox3D(app, allApps, onReady = () => {}) {
  const pal = (app.palette || allApps.find((a) => a.slug === app.sharesPaletteWith)?.palette)?.light || {};
  const brand = pal.bg || "#8CCBEB",
    ink = pal.ink || "#14202B";
  const seed = hashStr(app.slug);
  const w = 0.76,
    h = 0.57 + (seed % 4) * 0.02,
    d = 0.5;
  const group = new THREE.Group();
  group.userData = { slug: app.slug, app };
  const box = new THREE.Group();
  group.add(box);

  const side = toonMat(hex(brand, 0x8ccbeb)),
    lid = toonMat(new THREE.Color(brand).lerp(new THREE.Color(ink), 0.28).getHex()),
    band = toonMat(hex(pal.tile2, 0xffd23f));
  const body = new DecorBatch(null, { vertexColorMatSingle: vcMat });
  body.box(w, h - 0.08, d, side, 0, (h - 0.08) / 2, 0);
  body.box(w + 0.03, 0.09, d + 0.03, lid, 0, h - 0.045, 0);
  body.box(0.09, 0.012, d + 0.034, band, w * 0.33, h + 0.003, 0);
  body.build(box);

  // the front: the app's favicon on its brand colour, at the size of the room's pixels
  const W = Math.round(w * PX),
    H = Math.round((h - 0.09) * PX);
  const { c, ctx } = canvas(W, H);
  const tex = pixelTex(c);
  const paint = (img) => {
    ctx.fillStyle = brand;
    ctx.fillRect(0, 0, W, H);
    const s = H - 2,
      x0 = Math.round((W - s) / 2);
    ctx.fillStyle = ink;
    if (img) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, x0, 1, s, s);
    } else {
      ctx.fillRect(x0, 1, s, s);
      ctx.fillStyle = pal.surface || "#fff";
      ctx.fillRect(x0 + 2, 3, s - 4, s - 4);
    }
    ctx.fillStyle = pal.tile2 || "#ffd23f";
    ctx.fillRect(3, 4, 4, H - 8);
    ctx.fillRect(W - 7, 4, 4, H - 8);
    tex.needsUpdate = true;
  };
  paint(null);
  let gone = false;
  const img = new Image();
  img.onload = () => {
    if (gone) return;
    paint(img);
    onReady();
  };
  img.src = `${app.slug}/favicon.svg`;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.09), toonMat(0xffffff, { map: tex }));
  front.position.set(0, (h - 0.09) / 2, d / 2 + 0.006);
  front.receiveShadow = true;
  box.add(front);

  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(SHELF.step - 0.02, SHELF.tightH - 0.04, d + 0.2), hitMat);
  hitBox.position.set(0, SHELF.tightH / 2 - 0.02, 0.05);
  hitBox.userData = { slug: app.slug, app };
  group.add(hitBox);

  let hovered = false,
    kin = false,
    state = "normal",
    mix = 0,
    dim = 0;
  return {
    slug: app.slug,
    app,
    isBox: true,
    brandHex: brand,
    inkHex: ink,
    group,
    hitBox,
    dispose() {
      gone = true;
      disposeObjectTree(group);
      for (const m of [side, lid, band]) m.dispose();
    },
    setHovered: (v) => (hovered = v),
    setKin: (v) => (kin = v),
    setSearchState: (s) => (state = s),
    // hovered or found, a box slides out of the shelf and tips up a little; the others of its subject come forward a bit;
    // filtered out, it is pushed back in
    update(t, dt, reduced) {
      const goal = hovered ? 1 : state === "match" ? 0.75 : kin ? 0.36 : 0;
      mix += (goal - mix) * (reduced ? 1 : Math.min(1, dt * 11));
      dim += ((state === "dim" ? 1 : 0) - dim) * (reduced ? 1 : Math.min(1, dt * 10));
      box.position.set(0, mix * 0.03, mix * 0.3 - dim * 0.06);
      box.rotation.x = -mix * 0.1;
      box.scale.setScalar(1 - dim * 0.12);
    },
  };
}
