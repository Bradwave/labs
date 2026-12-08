// Labs · home/decor-physics.js
// Physics theme: a working laboratory. Wooden bookcases with binders, a glazed cabinet of
// apparatus with the cat asleep on top, an instrument pegboard, and along the left wall a counter
// with sink and eyewash, the periodic table under a strip light, a portrait, the first-aid box,
// lab coat, goggles and extinguisher. room.decor picks the portrait, the counter prop (Newton's
// cradle or oscilloscope) and the corner piece (inclined plane or telescope).

import { toonMat } from "./cel.js";
import {
  DecorBatch,
  drawPeriodicTable,
  drawPegboard,
  drawSign,
  drawTiles,
  drawNotebookPage,
  drawScopeGrid,
  drawScopeTrace,
  drawThemePoster,
  pickAccent,
  poster,
  portrait,
  wasteBin,
  floorCable,
  rod,
  catNap,
  eachSpareSlot,
  notebook,
  woodBookcase,
  glassCabinet,
} from "./decor-common.js";

export default function buildPhysics(k) {
  const { root, halfW, halfD, shelfXs, backFree, batch, leftFrame, leftGroup, backGroup, backFrame, L, p, mats, T, plane, posterMat, animators, floorBlob } = k;
  const { paper, coat, slate, rubber, red, green, cream, white, yellow, blue, glassBlue, scopeCase, darkWood } = p;
  const { oak, steel, trim, brass, drawer } = mats;
  const isDark = k.isDark;

  // ── SHELF WALL: bookcases with binders and storage boxes; the spectrum poster above ──
  shelfXs.forEach((bx, si) => woodBookcase(k, bx, si, { binders: true, top: "boxes" }));
  if (shelfXs.length) poster(k, backGroup, backFrame, 2.1, 0.79, drawThemePoster("physics"), shelfXs[0], 5.0);

  // ── BACK WALL, RIGHT OF THE BOARD: apparatus cabinet (the cat sleeps on it), pegboard ──
  const cx = (backFree.x0 + backFree.x1) / 2;
  const freeW = backFree.x1 - backFree.x0;
  const cabW = Math.min(2.2, freeW - 0.2);
  const pegW = Math.min(2.3, freeW - 0.3);
  if (cabW > 0.9) {
    const { top, cz } = glassCabinet(k, cx, cabW, (s, cz) => {
      batch.frame(backFrame);
      // Contents, top shelf: gyroscope, tuning forks, prism. Bottom: Van de Graaff, magnet, masses.
      batch.geo(new THREE.TorusGeometry(0.11, 0.014, 6, 16), brass, cx - 0.7 * s, 0.78, cz, 0, 0.5, 0);
      batch.geo(new THREE.TorusGeometry(0.11, 0.012, 6, 16), steel, cx - 0.7 * s, 0.78, cz, Math.PI / 2, 0, 0);
      batch.cyl(0.012, 0.012, 0.3, 6, steel, cx - 0.7 * s, 0.76, cz, 0, 0, 0.3);
      batch.cyl(0.06, 0.07, 0.03, 10, darkWood, cx - 0.7 * s, 0.6, cz);
      for (let i = 0; i < 3; i++) {
        const fx = cx - 0.15 * s + i * 0.12;
        const fh = 0.2 + i * 0.05;
        batch.box(0.012, fh, 0.012, steel, fx - 0.025, 0.6 + 0.08 + fh / 2, cz);
        batch.box(0.012, fh, 0.012, steel, fx + 0.025, 0.6 + 0.08 + fh / 2, cz);
        batch.box(0.062, 0.012, 0.012, steel, fx, 0.6 + 0.08, cz);
        batch.box(0.012, 0.08, 0.012, steel, fx, 0.6 + 0.04, cz);
      }
      batch.cyl(0.11, 0.11, 0.22, 3, glassBlue, cx + 0.65 * s, 0.6 + 0.11, cz, 0, 0.3, 0);
      batch.box(0.16, 0.06, 0.16, darkWood, cx - 0.65 * s, 0.15, cz);
      batch.cyl(0.03, 0.03, 0.22, 8, cream, cx - 0.65 * s, 0.29, cz);
      batch.geo(new THREE.SphereGeometry(0.1, 12, 10), steel, cx - 0.65 * s, 0.45, cz);
      batch.box(0.06, 0.2, 0.06, red, cx - 0.1 * s, 0.22, cz);
      batch.box(0.06, 0.2, 0.06, red, cx + 0.06 * s + 0.04, 0.22, cz);
      batch.box(0.2, 0.06, 0.06, red, cx - 0.02 * s + 0.02, 0.15, cz);
      batch.box(0.065, 0.05, 0.065, steel, cx - 0.1 * s, 0.34, cz);
      batch.box(0.065, 0.05, 0.065, steel, cx + 0.06 * s + 0.04, 0.34, cz);
      for (let i = 0; i < 4; i++) batch.cyl(0.07 - i * 0.008, 0.07 - i * 0.008, 0.04, 12, brass, cx + 0.6 * s, 0.14 + i * 0.042, cz);
      batch.cyl(0.008, 0.008, 0.2, 6, brass, cx + 0.6 * s, 0.24, cz);
    });
    catNap(k, backGroup, cx + 0.25 * (cabW / 2.2), top, cz);
  }

  if (pegW > 0.9) {
    batch.frame(backFrame);
    const py = 3.05;
    const ph = 1.4;
    const pegMat = toonMat(0xffffff, { map: T(drawPegboard()) });
    batch.box(pegW + 0.1, ph + 0.1, 0.03, darkWood, cx, py, 0.03);
    batch.box(pegW, ph, 0.03, pegMat, cx, py, 0.05);
    const k = pegW / 2.3;
    const z = 0.1;
    const peg = (x, y) => batch.cyl(0.012, 0.012, 0.08, 5, steel, x, y, 0.08, Math.PI / 2, 0, 0);
    // Stopwatch
    peg(cx - 0.85 * k, py + 0.5);
    batch.cyl(0.11, 0.11, 0.04, 14, white, cx - 0.85 * k, py + 0.32, z, Math.PI / 2, 0, 0);
    batch.cyl(0.118, 0.118, 0.03, 14, steel, cx - 0.85 * k, py + 0.32, z - 0.01, Math.PI / 2, 0, 0);
    batch.box(0.012, 0.08, 0.01, rubber, cx - 0.85 * k, py + 0.35, z + 0.025);
    batch.box(0.05, 0.05, 0.03, steel, cx - 0.85 * k, py + 0.45, z);
    // Rulers
    peg(cx - 0.55 * k, py + 0.62);
    batch.box(0.06, 1.0, 0.012, yellow, cx - 0.55 * k, py + 0.1, z);
    batch.box(0.06, 0.8, 0.012, white, cx - 0.47 * k, py + 0.18, z + 0.01, 0, 0, 0.06);
    // Spring scales
    for (let i = 0; i < 2; i++) {
      const x = cx - 0.2 * k + i * 0.17;
      peg(x, py + 0.6);
      batch.cyl(0.03, 0.03, 0.42, 8, i ? red : brass, x, py + 0.32, z);
      batch.box(0.01, 0.12, 0.01, steel, x, py + 0.05, z);
    }
    // Cable coils
    batch.geo(new THREE.TorusGeometry(0.15, 0.025, 6, 14), red, cx + 0.3 * k, py + 0.25, z);
    batch.geo(new THREE.TorusGeometry(0.13, 0.025, 6, 14), blue, cx + 0.34 * k, py + 0.2, z + 0.04);
    peg(cx + 0.3 * k, py + 0.42);
    // Magnifier and protractor
    peg(cx + 0.82 * k, py + 0.55);
    batch.geo(new THREE.TorusGeometry(0.085, 0.015, 6, 14), rubber, cx + 0.82 * k, py + 0.38, z);
    batch.box(0.03, 0.2, 0.03, rubber, cx + 0.82 * k, py + 0.2, z);
    batch.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 14, 1, false, 0, Math.PI), glassBlue, cx + 0.35 * k, py - 0.42, z, Math.PI / 2, 0, -Math.PI / 2);
    peg(cx + 0.35 * k, py - 0.24);
    // Clipboard with a data sheet
    peg(cx - 0.05 * k, py - 0.15);
    batch.box(0.32, 0.44, 0.015, darkWood, cx - 0.05 * k, py - 0.42, z);
    batch.box(0.28, 0.36, 0.01, paper, cx - 0.05 * k, py - 0.45, z + 0.012);
    batch.box(0.12, 0.04, 0.03, steel, cx - 0.05 * k, py - 0.2, z + 0.01);
    for (let i = 0; i < 6; i++) batch.box(0.2, 0.012, 0.005, rubber, cx - 0.05 * k, py - 0.33 - i * 0.045, z + 0.02);
  }

  // ── LEFT WALL BETWEEN THE WINDOWS: counter with sink, periodic table, portrait,
  //    first aid, lab coat, extinguisher, waste bin ──
  if (k.gap) {
    const { gA, gB, len } = k.gap;
    const cl = Math.min(3.2, len * 0.5);
    const counterMid = gA + cl / 2;
    const tileMat = toonMat(0xffffff, { map: T(drawTiles()) });
    tileMat.map.repeat.set(4, 2);
    batch.frame(leftFrame);


    // Counter: cabinet base, recessed plinth, black epoxy worktop, tiled splashback
    batch.box(cl, 0.08, 0.58, rubber, L(counterMid), 0.04, 0.39);
    batch.box(cl, 0.84, 0.64, drawer, L(counterMid), 0.5, 0.4);
    batch.box(cl + 0.06, 0.07, 0.74, slate, L(counterMid), 0.955, 0.44);
    batch.box(cl, 0.5, 0.03, tileMat, L(counterMid), 1.24, 0.1);
    const doors = Math.max(2, Math.round(cl / 0.8));
    for (let i = 1; i < doors; i++) {
      batch.box(0.02, 0.76, 0.01, trim, L(gA + (i * cl) / doors), 0.5, 0.725);
    }
    for (let i = 0; i < doors; i++) {
      const dz = gA + ((i + 0.5) * cl) / doors;
      batch.box(0.16, 0.035, 0.035, brass, L(dz), 0.8, 0.74);
    }
    // Sink and gooseneck tap
    const sz = gA + 0.8;
    batch.box(0.66, 0.02, 0.46, steel, L(sz), 0.995, 0.44);
    batch.box(0.54, 0.02, 0.34, rubber, L(sz), 0.998, 0.44);
    batch.cyl(0.025, 0.025, 0.42, 8, steel, L(sz), 1.2, 0.16);
    batch.box(0.04, 0.04, 0.22, steel, L(sz), 1.41, 0.26);
    batch.cyl(0.02, 0.02, 0.1, 8, steel, L(sz), 1.36, 0.36);
    batch.box(0.05, 0.03, 0.05, red, L(sz) - 0.12, 1.06, 0.16);
    batch.box(0.05, 0.03, 0.05, blue, L(sz) + 0.12, 1.06, 0.16);
    // Paper-towel dispenser and eyewash sign above the sink
    batch.box(0.42, 0.44, 0.18, white, L(sz), 1.98, 0.11);
    batch.box(0.3, 0.05, 0.01, rubber, L(sz), 1.8, 0.205);
    plane(leftGroup, 0.3, 0.3, posterMat(drawSign("eyewash")), L(sz + 0.55), 2.0, 0.025, true);
    // Wash bottle and a drying rack of glassware
    batch.cyl(0.05, 0.06, 0.2, 8, glassBlue, L(sz + 0.5), 1.09, 0.5);
    batch.cyl(0.012, 0.012, 0.1, 5, red, L(sz + 0.5), 1.23, 0.5, 0.4, 0, 0);
    batch.box(0.5, 0.03, 0.18, darkWood, L(sz + 1.05), 1.1, 0.22);
    for (let i = 0; i < 4; i++) {
      batch.cyl(0.008, 0.008, 0.22, 4, darkWood, L(sz + 0.85 + i * 0.13), 1.0 + 0.11, 0.22);
      batch.cyl(0.045, 0.04, 0.16, 8, glassBlue, L(sz + 0.85 + i * 0.13), 1.25, 0.22, Math.PI, 0, 0);
    }

    // Periodic table above the counter, with a strip light over it
    const ptW = Math.min(2.5, cl - 0.3);
    plane(leftGroup, ptW, ptW * 0.633, posterMat(drawPeriodicTable()), L(counterMid), 3.3, 0.022, true);
    for (const [dx, dy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      batch.box(0.12, 0.05, 0.005, cream, L(counterMid) + dx * (ptW / 2 - 0.02), 3.3 + dy * (ptW * 0.31), 0.026, 0, 0, dx * dy * 0.6);
    }
    batch.box(ptW, 0.1, 0.16, trim, L(counterMid), 4.55, 0.1);
    const tubeMat = toonMat(0xf4fbff, { emissive: 0xeaf6ff, emissiveIntensity: 0.3 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, ptW - 0.12, 8), tubeMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(L(counterMid), 4.48, 0.13);
    leftGroup.add(tube);
    animators.push((t) => {
      if (!isDark()) {
        tubeMat.emissiveIntensity = 0.3;
        return;
      }
      // An old tube: steady most of the time, with a short stutter every ~17 s
      const k = t % 17;
      const off = (k > 15.2 && k < 15.3) || (k > 15.42 && k < 15.48) || (k > 15.6 && k < 15.64);
      tubeMat.emissiveIntensity = off ? 0.15 : 1.3;
    });

    const binZ = gA + cl + 0.42;
    wasteBin(k, binZ);
    floorBlob(-halfW + 0.42, counterMid, 1.1, cl + 0.4, 0.26);

    const rest = gB - (gA + cl);
    let outletZ = binZ + 0.5;
    if (rest >= 2.6) {
      const pz = gA + cl + 1.25;
      outletZ = pz;
      portrait(k, pz, pickAccent(k, "portrait", ["galileo", "curie", "maxwell", "meitner"]));
      batch.frame(leftFrame);
      batch.box(0.52, 0.42, 0.16, green, L(pz), 2.15, 0.08);
      batch.box(0.22, 0.07, 0.01, white, L(pz), 2.15, 0.165);
      batch.box(0.07, 0.22, 0.01, white, L(pz), 2.15, 0.165);
    }
    batch.frame(leftFrame);
    // Lab coat and goggles on a hook rail
    if (rest >= 1.3) {
      const cz = gB - 0.78;
      batch.box(0.95, 0.08, 0.04, darkWood, L(cz), 3.38, 0.04);
      for (const dx of [-0.3, 0.3]) batch.box(0.03, 0.03, 0.1, brass, L(cz) + dx, 3.35, 0.1);
      const cx2 = L(cz) - 0.3;
      batch.box(0.6, 1.22, 0.12, coat, cx2, 2.62, 0.13);
      batch.box(0.7, 0.14, 0.13, coat, cx2, 3.18, 0.13);
      batch.box(0.13, 0.98, 0.11, coat, cx2 - 0.36, 2.72, 0.12, 0, 0, -0.06);
      batch.box(0.13, 0.98, 0.11, coat, cx2 + 0.36, 2.72, 0.12, 0, 0, 0.06);
      batch.box(0.012, 1.05, 0.01, trim, cx2, 2.55, 0.195);
      batch.box(0.16, 0.3, 0.02, coat, cx2 - 0.1, 3.0, 0.2, 0, 0, -0.45);
      batch.box(0.16, 0.3, 0.02, coat, cx2 + 0.1, 3.0, 0.2, 0, 0, 0.45);
      batch.box(0.17, 0.15, 0.01, cream, cx2 + 0.16, 2.48, 0.195);
      batch.box(0.015, 0.1, 0.015, blue, cx2 + 0.12, 2.56, 0.2);
      batch.box(0.015, 0.09, 0.015, red, cx2 + 0.15, 2.55, 0.2);
      // Goggles on the other hook
      const gx = L(cz) + 0.3;
      batch.box(0.02, 0.2, 0.015, rubber, gx - 0.12, 3.25, 0.12, 0, 0, -0.5);
      batch.box(0.02, 0.2, 0.015, rubber, gx + 0.12, 3.25, 0.12, 0, 0, 0.5);
      batch.box(0.15, 0.09, 0.06, glassBlue, gx - 0.09, 3.13, 0.13);
      batch.box(0.15, 0.09, 0.06, glassBlue, gx + 0.09, 3.13, 0.13);
      batch.box(0.06, 0.03, 0.05, rubber, gx, 3.15, 0.13);
      // Extinguisher on its wall bracket, with sign above
      const ez = gB - 0.2;
      batch.cyl(0.12, 0.12, 0.62, 12, red, L(ez), 0.43, 0.2);
      batch.geo(new THREE.SphereGeometry(0.12, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), red, L(ez), 0.74, 0.2);
      batch.box(0.07, 0.1, 0.07, rubber, L(ez), 0.89, 0.2);
      batch.box(0.16, 0.025, 0.04, rubber, L(ez), 0.95, 0.22, 0, 0, 0.2);
      batch.cyl(0.018, 0.018, 0.5, 6, rubber, L(ez) - 0.1, 0.66, 0.28, 0, 0, 0.12);
      batch.box(0.3, 0.06, 0.12, trim, L(ez), 0.62, 0.07);
      plane(leftGroup, 0.28, 0.28, posterMat(drawSign("fire")), L(ez), 1.8, 0.025, true);
      floorBlob(-halfW + 0.25, ez, 0.5, 0.5, 0.24);
    }

    floorCable(k, outletZ);

    // Counter prop, near the end of the counter away from the sink
    buildCounterProp(gA + cl - 0.75);
  }

  function buildCounterProp(pz) {
    const top = 0.99;
    const prop = pickAccent(k, "counter", ["cradle", "scope"]);
    if (prop === "cradle") {
      // Newton's cradle: static frame & middle 3 balls merge into k.batch; only outer 2 balls animate (2 draw calls)
      const g = new THREE.Group();
      g.position.set(-halfW + 0.45, top, pz);
      root.add(g);
      const ballMat = k.M(0xd5dde4, 0x5b6670);
      batch.frame(new THREE.Matrix4().makeTranslation(-halfW + 0.45, top, pz));
      batch.box(0.3, 0.03, 0.66, darkWood, 0, 0.015, 0);
      for (const sx of [-0.1, 0.1]) {
        for (const sz of [-0.3, 0.3]) batch.cyl(0.008, 0.008, 0.42, 5, steel, sx, 0.24, sz);
        batch.cyl(0.008, 0.008, 0.6, 5, steel, sx, 0.45, 0, Math.PI / 2, 0, 0);
      }
      const pivots = [];
      for (let i = 0; i < 5; i++) {
        const zOff = (i - 2) * 0.105;
        if (i === 0 || i === 4) {
          const p = new THREE.Group();
          p.position.set(0, 0.45, zOff);
          g.add(p);
          const pb = new DecorBatch(k.palette || null);
          pb.geo(new THREE.SphereGeometry(0.05, 8, 6), ballMat, 0, -0.3, 0);
          for (const sx of [-0.1, 0.1]) {
            pb.box(0.005, 0.32, 0.005, steel, sx / 2, -0.15, 0, 0, 0, sx > 0 ? -0.32 : 0.32);
          }
          pb.build(p);
          pivots.push(p);
        } else {
          // Middle 3 balls never swing — merge directly into the room's static batch
          batch.geo(new THREE.SphereGeometry(0.05, 8, 6), ballMat, 0, 0.15, zOff);
          for (const sx of [-0.1, 0.1]) {
            batch.box(0.005, 0.32, 0.005, steel, sx / 2, 0.3, zOff, 0, 0, sx > 0 ? -0.32 : 0.32);
          }
        }
      }
      animators.push((t) => {
        const s = Math.sin(t * 4.2);
        pivots[0].rotation.x = Math.max(0, s) * 0.55;
        pivots[1].rotation.x = Math.min(0, s) * 0.55;
      });
    } else {
      // Oscilloscope facing into the room with a scrolling trace
      batch.frame(leftFrame);
      const x = L(pz);
      batch.box(0.62, 0.4, 0.44, scopeCase, x, top + 0.2, 0.42);
      batch.box(0.66, 0.04, 0.46, rubber, x, top + 0.42, 0.42);
      batch.box(0.6, 0.03, 0.05, rubber, x, top + 0.015, 0.62);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          batch.cyl(0.025, 0.025, 0.03, 8, rubber, x + 0.15 + j * 0.09, top + 0.3 - i * 0.09, 0.65, Math.PI / 2, 0, 0);
        }
      }
      batch.box(0.04, 0.04, 0.02, red, x + 0.24, top + 0.08, 0.645);
      const gridMat = new THREE.MeshBasicMaterial({ map: T(drawScopeGrid()) });
      plane(leftGroup, 0.34, 0.25, gridMat, x - 0.1, top + 0.22, 0.643);
      const traceTex = T(drawScopeTrace());
      const traceMat = new THREE.MeshBasicMaterial({ map: traceTex, transparent: true, depthWrite: false });
      plane(leftGroup, 0.34, 0.25, traceMat, x - 0.1, top + 0.22, 0.645);
      animators.push((t) => {
        traceTex.offset.x = (t * 0.35) % 1;
      });
      // Probe cable coiled beside it
      batch.geo(new THREE.TorusGeometry(0.1, 0.015, 5, 12), blue, x - 0.5, top + 0.015, 0.5, Math.PI / 2, 0, 0);
    }
  }

  // ── FRONT-RIGHT CORNER: a floor-standing piece ──
  {
    const fx = halfW - 1.3;
    const fz = halfD - 1.3;
    batch.frame(new THREE.Matrix4().makeTranslation(fx, 0, fz));
    const corner = pickAccent(k, "corner", ["incline", "telescope"]);
    if (corner === "incline") {
      // Inclined plane with a cart, a pulley and a hanging mass; slotted masses on the floor
      const a = 0.42;
      const len = 1.7;
      batch.box(1.7, 0.06, 0.52, darkWood, 0, 0.03, 0);
      const ry = Math.sin(a) * len;
      batch.box(len, 0.05, 0.36, oak, 0, 0.06 + ry / 2, 0, 0, 0, a);
      batch.box(0.06, ry + 0.06, 0.06, darkWood, len * Math.cos(a) / 2 - 0.03, 0.06 + ry / 2, -0.15);
      batch.box(0.06, ry + 0.06, 0.06, darkWood, len * Math.cos(a) / 2 - 0.03, 0.06 + ry / 2, 0.15);
      const px = (len * Math.cos(a)) / 2 + 0.02;
      const pyTop = 0.06 + ry + 0.06;
      batch.cyl(0.07, 0.07, 0.03, 12, brass, px, pyTop, 0, Math.PI / 2, 0, 0);
      // Cart part-way up the ramp
      const u = -0.15;
      const cxr = u * Math.cos(a);
      const cyr = 0.06 + ry / 2 + u * Math.sin(a) + 0.085;
      batch.box(0.26, 0.09, 0.18, red, cxr, cyr, 0, 0, 0, a);
      for (const wx of [-0.08, 0.08]) {
        for (const wz of [-0.1, 0.1]) {
          batch.cyl(0.035, 0.035, 0.02, 8, rubber, cxr + wx * Math.cos(a), cyr - 0.045 + wx * Math.sin(a), wz, Math.PI / 2, 0, 0);
        }
      }
      batch.box(Math.hypot(px - cxr, pyTop - cyr) - 0.1, 0.006, 0.006, cream, (px + cxr) / 2, (pyTop + cyr) / 2 + 0.02, 0, 0, 0, Math.atan2(pyTop - cyr, px - cxr));
      batch.box(0.006, 0.4, 0.006, cream, px + 0.07, pyTop - 0.2, 0);
      batch.cyl(0.05, 0.05, 0.12, 10, brass, px + 0.07, pyTop - 0.45, 0);
      for (let i = 0; i < 4; i++) batch.cyl(0.11, 0.11, 0.035, 12, steel, -0.55, 0.0175 + i * 0.037, 0.55);
      batch.cyl(0.012, 0.012, 0.22, 6, steel, -0.55, 0.12, 0.55);
      floorBlob(fx, fz, 2.2, 1.0, 0.25);
    } else {
      // Refracting telescope on a tripod, aimed at the windows: the legs meet under the mount
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      const headY = 1.2;
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.4;
        const foot = V(Math.cos(ang) * 0.5, 0, Math.sin(ang) * 0.5);
        const hip = V(Math.cos(ang) * 0.07, headY - 0.04, Math.sin(ang) * 0.07);
        rod(k, darkWood, foot, hip, 0.028, 6);
        batch.cyl(0.035, 0.035, 0.04, 6, rubber, foot.x, 0.02, foot.z);
        // Spreader arm from the leg to the accessory tray
        rod(k, steel, V(Math.cos(ang) * 0.27, 0.52, Math.sin(ang) * 0.27), V(Math.cos(ang) * 0.06, 0.5, Math.sin(ang) * 0.06), 0.01, 4);
      }
      batch.cyl(0.2, 0.2, 0.02, 3, steel, 0, 0.5, 0, 0, 0.4, 0);
      for (let i = 0; i < 3; i++) batch.cyl(0.025, 0.025, 0.05, 8, rubber, Math.cos(i * 2.1) * 0.09, 0.535, Math.sin(i * 2.1) * 0.09);
      // Tripod head, mount and saddle holding the tube
      batch.cyl(0.12, 0.12, 0.06, 12, steel, 0, headY, 0);
      batch.box(0.12, 0.18, 0.12, rubber, 0, headY + 0.12, 0);
      batch.box(0.05, 0.12, 0.2, steel, 0, headY + 0.25, 0);
      const tilt = 0.52;
      const dir = V(-Math.cos(tilt), Math.sin(tilt), 0);
      const c = V(0, headY + 0.36, 0);
      const tubeA = c.clone().addScaledVector(dir, -0.5);
      const tubeB = c.clone().addScaledVector(dir, 0.72);
      rod(k, white, tubeA, tubeB, 0.085, 12);
      // Dew shield, focuser and eyepiece, two tube rings, the finder scope
      rod(k, rubber, tubeB, tubeB.clone().addScaledVector(dir, 0.2), 0.1, 12);
      rod(k, rubber, tubeA, tubeA.clone().addScaledVector(dir, -0.12), 0.05, 8);
      const eye = tubeA.clone().addScaledVector(dir, -0.12);
      rod(k, rubber, eye, eye.clone().add(V(0, 0.12, 0)), 0.028, 8);
      for (const u of [-0.12, 0.12]) {
        const ring = c.clone().addScaledVector(dir, u);
        const rg = new THREE.TorusGeometry(0.095, 0.018, 5, 14);
        rg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir)));
        batch.geo(rg, steel, ring.x, ring.y, ring.z);
      }
      const fA = c.clone().addScaledVector(dir, 0.05).add(V(0, 0.14, 0));
      rod(k, white, fA, fA.clone().addScaledVector(dir, 0.28), 0.025, 8);
      rod(k, steel, c.clone().addScaledVector(dir, 0.1).add(V(0, 0.08, 0)), c.clone().addScaledVector(dir, 0.1).add(V(0, 0.13, 0)), 0.01, 4);
      // Slow-motion cable hanging from the mount
      rod(k, steel, V(0.04, headY + 0.18, 0.06), V(0.12, headY - 0.06, 0.1), 0.008, 4);
      floorBlob(fx, fz, 1.1, 1.1, 0.25);
    }
  }

  // ── SPARE BENCH SLOTS: open notebook, goggles and a calculator ──
  const pageMat = toonMat(0xffffff, { map: T(drawNotebookPage("wave")) });
  eachSpareSlot(k, () => {
    notebook(k, pageMat);
    batch.box(0.15, 0.08, 0.1, glassBlue, -0.2, 0.05, 0.55);
    batch.box(0.15, 0.08, 0.1, glassBlue, -0.03, 0.05, 0.55);
    batch.box(0.44, 0.02, 0.02, rubber, -0.11, 0.03, 0.62, 0, 0.1, 0);
    batch.box(0.17, 0.03, 0.26, slate, 0.45, 0.015, 0.5, 0, -0.3, 0);
    batch.box(0.12, 0.005, 0.06, green, 0.43, 0.032, 0.42, 0, -0.3, 0);
  });
}
