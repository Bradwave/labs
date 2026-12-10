// Labs · home/decor-generic.js
// Generic theme: a workshop and storeroom for new arrivals, and the fallback for any theme without
// its own decoration. Steel shelving of labelled boxes and crates, the floor-plan blueprint, a
// workbench with a vise under a tool pegboard (the cat sleeps in a cardboard box beside it), and
// along the left wall wooden crates, a hand trolley, equipment under a dust sheet, a step ladder
// and a hazard sign. In the corner, a crate opened to show an apparatus still in its packing.

import { toonMat } from "./cel.js";
import {
  cachedTex,
  canvas,
  pixelTex,
  drawThemePoster,
  drawPegboard,
  drawNotebookPage,
  at,
  poster,
  wasteBin,
  floorCable,
  catNap,
  eachSpareSlot,
  metalRack,
  cardboardBox,
} from "./decor-common.js";

function drawHazard() {
  return cachedTex("generic:hazard", () => {
  const { c, ctx } = canvas(32, 16);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = "#14202b";
  for (let x = -16; x < 32; x += 8) {
    for (let y = 0; y < 16; y++) ctx.fillRect(x + y, y, 4, 1);
  }
  return pixelTex(c);
  });
}

export default function buildGeneric(k) {
  const { halfW, halfD, shelfXs, backFree, batch, leftFrame, backGroup, backFrame, L, p, mats, T, floorBlob } = k;
  const { rubber, red, cream, white, yellow, blue, slate, darkWood, scopeCase } = p;
  const { oak, steel, brass } = mats;
  const plastic = [k.M(0x4f86c6, 0x24405f), k.M(0xf2b33d, 0x7a5a1f), k.M(0x5aa36d, 0x2a4d34)];
  const sheet = k.M(0xece6d6, 0x4e4a42);

  // Slatted wooden crate in the current frame
  function crate(w, h, d, x, y, z, ry = 0) {
    batch.box(w - 0.04, h - 0.04, d - 0.04, darkWood, x, y + h / 2, z, 0, ry, 0);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    for (let i = 0; i < 3; i++) {
      const yy = y + 0.08 + i * ((h - 0.16) / 2);
      batch.box(w, 0.07, d, oak, x, yy, z, 0, ry, 0);
    }
    for (const sx of [-1, 1]) {
      const ox = sx * (w / 2 - 0.035);
      batch.box(0.07, h, d + 0.01, oak, x + ox * c, y + h / 2, z - ox * s, 0, ry, 0);
    }
  }

  // ── SHELF WALL: steel shelving of boxes, crates and tins; the floor-plan blueprint above ──
  shelfXs.forEach((bx, si) =>
    metalRack(k, bx, si, (level, y, x0, x1, zc, r) => {
      if (level === 0) {
        let x = x0;
        while (x < x1 - 0.5) {
          const m = plastic[Math.floor(r() * plastic.length)];
          batch.box(0.52, 0.34, 0.5, m, x + 0.27, y + 0.17, zc);
          batch.box(0.54, 0.03, 0.52, m, x + 0.27, y + 0.35, zc);
          batch.box(0.16, 0.08, 0.005, white, x + 0.27, y + 0.24, zc + 0.252);
          x += 0.58;
        }
      } else if (level === 4) {
        cardboardBox(k, 0.8, 0.46, 0.56, x0 + 0.5, y, zc, 0.05);
        cardboardBox(k, 0.62, 0.34, 0.5, x0 + 1.45, y, zc, -0.1);
        cardboardBox(k, 0.44, 0.24, 0.4, x0 + 1.4, y + 0.34, zc, 0.2, false);
      } else {
        let x = x0;
        while (x < x1 - 0.3) {
          const roll = r();
          if (roll > 0.7) {
            // Paint tins
            for (let i = 0; i < 2; i++) batch.cyl(0.1, 0.1, 0.2, 10, i ? scopeCase : white, x + 0.12 + i * 0.22, y + 0.1, zc + 0.1);
            batch.box(0.1, 0.06, 0.005, plastic[level % 3], x + 0.12, y + 0.1, zc + 0.205);
            x += 0.46;
          } else if (roll > 0.55 && level === 2) {
            // Red toolbox
            batch.box(0.56, 0.24, 0.26, red, x + 0.3, y + 0.12, zc + 0.08);
            batch.box(0.3, 0.04, 0.04, rubber, x + 0.3, y + 0.28, zc + 0.08);
            x += 0.62;
          } else {
            const w = 0.36 + r() * 0.24;
            const h = 0.26 + r() * 0.36;
            cardboardBox(k, w, Math.min(h, 0.72), 0.48, x + w / 2, y, zc, (r() - 0.5) * 0.12);
            x += w + 0.04;
          }
        }
      }
    }),
  );
  if (shelfXs.length) poster(k, backGroup, backFrame, 2.1, 0.79, drawThemePoster("generic"), shelfXs[0], 4.75);

  // ── BACK WALL, RIGHT OF THE BOARD: workbench with vise, tool pegboard, the cat in a box ──
  const cx = (backFree.x0 + backFree.x1) / 2;
  const freeW = backFree.x1 - backFree.x0;
  const wbW = Math.min(2.4, freeW - 0.3);
  if (wbW > 1.0) {
    batch.frame(backFrame);
    const wz = 0.42;
    batch.box(wbW, 0.08, 0.72, oak, cx, 0.94, wz);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) batch.box(0.08, 0.9, 0.08, darkWood, cx + sx * (wbW / 2 - 0.08), 0.45, wz + sz * 0.28);
    }
    batch.box(wbW - 0.1, 0.04, 0.62, oak, cx, 0.24, wz);
    cardboardBox(k, 0.5, 0.3, 0.46, cx - wbW / 2 + 0.45, 0.26, wz, 0.08);
    cardboardBox(k, 0.4, 0.22, 0.4, cx + 0.2, 0.26, wz, -0.12, false);
    // Vise on the right end, toolbox and offcuts on top
    const vx = cx + wbW / 2 - 0.2;
    batch.box(0.16, 0.14, 0.2, slate, vx, 1.05, wz + 0.3);
    batch.box(0.16, 0.14, 0.06, slate, vx, 1.05, wz + 0.48);
    batch.cyl(0.015, 0.015, 0.3, 5, steel, vx, 1.05, wz + 0.5, Math.PI / 2, 0, 0);
    batch.box(0.012, 0.012, 0.2, steel, vx, 1.05, wz + 0.64, 0, Math.PI / 2, 0);
    batch.box(0.5, 0.2, 0.24, red, cx - 0.4, 1.08, wz - 0.1);
    batch.box(0.28, 0.04, 0.04, rubber, cx - 0.4, 1.21, wz - 0.1);
    batch.box(0.6, 0.04, 0.12, oak, cx + 0.22, 1.0, wz + 0.15, 0, 0.3, 0);
    batch.box(0.4, 0.04, 0.1, oak, cx + 0.25, 1.04, wz + 0.12, 0, -0.2, 0);
    floorBlob(cx, -halfD + wz, wbW + 0.4, 1.1, 0.28);

    // Pegboard of tools
    const pegW = wbW;
    const py = 2.25;
    batch.box(pegW + 0.1, 1.3, 0.03, darkWood, cx, py, 0.03);
    batch.box(pegW, 1.2, 0.03, toonMat(0xffffff, { map: T(drawPegboard()) }), cx, py, 0.05);
    const z = 0.09;
    const q = pegW / 2.4;
    // Hammer, wrenches, screwdrivers, saw, square, tape measure
    batch.box(0.04, 0.38, 0.03, darkWood, cx - 0.95 * q, py - 0.05, z);
    batch.box(0.18, 0.06, 0.05, steel, cx - 0.95 * q, py + 0.16, z);
    for (let i = 0; i < 3; i++) batch.box(0.035, 0.26 + i * 0.06, 0.015, steel, cx - 0.65 * q + i * 0.09, py + 0.05 - i * 0.03, z);
    for (let i = 0; i < 4; i++) {
      batch.box(0.045, 0.12, 0.045, [red, yellow, blue, red][i], cx - 0.25 * q + i * 0.1, py + 0.24, z);
      batch.box(0.012, 0.2, 0.012, steel, cx - 0.25 * q + i * 0.1, py + 0.08, z);
    }
    batch.box(0.62, 0.16, 0.008, steel, cx + 0.42 * q, py - 0.3, z, 0, 0, 0.05);
    batch.box(0.16, 0.12, 0.04, darkWood, cx + 0.08 * q, py - 0.27, z);
    batch.box(0.04, 0.42, 0.012, steel, cx + 0.85 * q, py + 0.1, z);
    batch.box(0.28, 0.04, 0.012, steel, cx + 0.73 * q, py - 0.09, z);
    batch.cyl(0.07, 0.07, 0.05, 12, yellow, cx + 0.5 * q, py + 0.22, z, Math.PI / 2, 0, 0);
    batch.box(0.04, 0.03, 0.02, rubber, cx + 0.5 * q, py + 0.22, z + 0.03);

    // The cat in a cardboard box on the floor beside the bench
    const bx = cx - wbW / 2 - 0.1;
    if (bx > backFree.x0 - 0.2) {
      batch.frame(backFrame);
      const bz = 1.1;
      const bw = 0.92;
      const bd = 0.7;
      batch.box(bw, 0.02, bd, p.card, bx, 0.01, bz);
      batch.box(bw, 0.3, 0.02, p.card, bx, 0.15, bz - bd / 2);
      batch.box(bw, 0.3, 0.02, p.card, bx, 0.15, bz + bd / 2);
      batch.box(0.02, 0.3, bd, p.card, bx - bw / 2, 0.15, bz);
      batch.box(0.02, 0.3, bd, p.card, bx + bw / 2, 0.15, bz);
      batch.box(bw, 0.02, 0.24, p.card, bx, 0.34, bz + bd / 2 + 0.1, -0.7, 0, 0);
      catNap(k, backGroup, bx - 0.04, 0.02, bz - 0.04, 0);
      floorBlob(bx, -halfD + bz, 1.2, 1.0, 0.24);
    }
  }

  // ── LEFT WALL BETWEEN THE WINDOWS: crates, trolley, dust sheet, ladder, hazard sign ──
  if (k.gap) {
    const { gA, gB, len } = k.gap;
    batch.frame(leftFrame);
    // Crates: two side by side, one on top
    const c0 = gA + 0.65;
    crate(1.0, 0.62, 0.7, L(c0), 0, 0.42);
    crate(0.8, 0.5, 0.62, L(c0 + 0.05), 0.62, 0.42, 0.12);
    cardboardBox(k, 0.46, 0.3, 0.4, L(c0 - 0.1), 1.12, 0.4, -0.2);
    floorBlob(-halfW + 0.45, c0, 1.0, 1.3, 0.28);

    // Hand trolley with two boxes, tilted back against nothing
    const tz = gA + 1.75;
    if (len > 2.6) {
      batch.frame(at(-halfW + 1.1, 0, tz, Math.PI / 2 + 0.3));
      batch.box(0.5, 0.03, 0.26, steel, 0, 0.02, 0.15);
      batch.box(0.03, 1.3, 0.03, steel, -0.22, 0.66, 0, -0.08, 0, 0);
      batch.box(0.03, 1.3, 0.03, steel, 0.22, 0.66, 0, -0.08, 0, 0);
      batch.box(0.47, 0.03, 0.03, steel, 0, 1.28, -0.1);
      for (const sx of [-0.27, 0.27]) batch.cyl(0.1, 0.1, 0.05, 10, rubber, sx, 0.1, -0.06, 0, 0, Math.PI / 2);
      cardboardBox(k, 0.44, 0.36, 0.36, 0, 0.04, 0.12, 0);
      cardboardBox(k, 0.36, 0.3, 0.32, 0, 0.4, 0.1, 0.1);
      floorBlob(-halfW + 1.1, tz, 0.8, 0.8, 0.24);
    }

    // Equipment under a dust sheet: lumps of cloth draped over hidden shapes
    const sz = gA + 2.75;
    if (len > 3.6) {
      batch.frame(at(-halfW + 0.6, 0, sz, Math.PI / 2));
      batch.box(1.0, 0.9, 0.62, sheet, 0, 0.45, 0);
      batch.box(0.62, 0.42, 0.5, sheet, -0.12, 1.1, -0.02, 0, 0.12, 0);
      batch.geo(new THREE.SphereGeometry(0.2, 8, 6), sheet, 0.22, 1.12, 0.05, 0, 0, 0, 1, 0.7, 1);
      for (let i = 0; i < 6; i++) batch.box(0.1, 0.8 + (i % 3) * 0.05, 0.03, sheet, -0.45 + i * 0.18, 0.42, 0.32, -0.08, 0, (i - 2.5) * 0.04);
      floorBlob(-halfW + 0.6, sz, 0.9, 1.3, 0.3);
    }

    // Step ladder leaning against the wall, the hazard sign above it
    const lz = gB - 0.4;
    if (gB - (sz + 0.6) > 0.4 || len <= 3.6) {
      batch.frame(leftFrame);
      const lean = 0.22;
      for (const sx of [-0.22, 0.22]) batch.box(0.05, 2.4, 0.06, yellow, L(lz) + sx, 1.17, 0.12 + Math.sin(lean) * 1.2, -lean, 0, 0);
      for (let i = 0; i < 6; i++) {
        const t = 0.2 + i * 0.37;
        batch.box(0.44, 0.04, 0.08, steel, L(lz), t * Math.cos(lean), 0.12 + Math.sin(lean) * (2.4 - t) * 0.5 + 0.02, -lean, 0, 0);
      }
      floorBlob(-halfW + 0.55, lz, 0.6, 0.7, 0.22);
    }
    batch.frame(leftFrame);
    const signMat = toonMat(0xffffff, { map: T(drawHazard()) });
    batch.box(0.7, 0.35, 0.02, signMat, L(Math.max(gA + 0.5, gB - 1.4)), 2.85, 0.03);
    wasteBin(k, Math.min(gB - 0.25, gA + 1.25));
    floorCable(k, gB - 0.9);
  }

  // ── FRONT-RIGHT CORNER: a crate opened to show an apparatus in its packing; a sawhorse ──
  {
    const fx = halfW - 1.3;
    const fz = halfD - 1.3;
    batch.frame(new THREE.Matrix4().makeTranslation(fx, 0, fz));
    const w = 1.0;
    const d = 0.8;
    const h = 0.6;
    batch.box(w, 0.04, d, darkWood, 0, 0.02, 0);
    batch.box(w, h, 0.05, oak, 0, h / 2, -d / 2 + 0.025);
    batch.box(w, h, 0.05, oak, 0, h / 2, d / 2 - 0.025);
    batch.box(0.05, h, d, oak, -w / 2 + 0.025, h / 2, 0);
    batch.box(0.05, h * 0.6, d, oak, w / 2 - 0.025, h * 0.3, 0);
    // Packing straw
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      batch.box(0.16, 0.015, 0.015, yellow, Math.cos(a) * 0.36, h - 0.05 + (i % 3) * 0.02, Math.sin(a * 1.3) * 0.28, 0, a, 0.3 * Math.sin(a));
    }
    batch.box(w - 0.1, 0.04, d - 0.1, yellow, 0, h - 0.08, 0);
    // A brass sphere on a stand, half unpacked
    batch.cyl(0.03, 0.03, 0.4, 6, brass, 0.05, h + 0.05, 0);
    batch.geo(new THREE.SphereGeometry(0.17, 12, 10), brass, 0.05, h + 0.32, 0);
    batch.geo(new THREE.TorusGeometry(0.22, 0.012, 5, 18), steel, 0.05, h + 0.32, 0, 0.6, 0, 0.3);
    // The lid leaning on the crate, nails up
    batch.box(w, 0.05, d, oak, w / 2 + 0.18, 0.4, 0, 0, 0, 1.25);
    // Sawhorse
    batch.frame(at(fx - 1.2, 0, fz + 0.2, 0.3));
    batch.box(0.9, 0.08, 0.1, oak, 0, 0.62, 0);
    for (const sx of [-0.35, 0.35]) {
      for (const sz of [-1, 1]) batch.box(0.05, 0.66, 0.05, oak, sx, 0.31, sz * 0.12, sz * 0.25, 0, 0);
    }
    batch.box(0.5, 0.03, 0.12, cream, 0.1, 0.675, 0, 0, 0.2, 0);
    k.floorBlob(fx - 0.4, fz, 2.2, 1.3, 0.26);
  }

  // ── SPARE BENCH SLOTS: clipboard with a checklist, tape measure, tape, box cutter ──
  const listMat = toonMat(0xffffff, { map: T(drawNotebookPage("list")) });
  eachSpareSlot(k, () => {
    batch.box(0.34, 0.015, 0.46, darkWood, -0.15, 0.008, 0);
    batch.box(0.3, 0.012, 0.4, listMat, -0.15, 0.02, 0.02);
    batch.box(0.12, 0.02, 0.04, steel, -0.15, 0.025, -0.21);
    batch.cyl(0.07, 0.07, 0.05, 12, yellow, 0.3, 0.025, 0.1);
    batch.box(0.03, 0.006, 0.2, yellow, 0.3, 0.003, 0.25);
    batch.geo(new THREE.TorusGeometry(0.06, 0.025, 6, 14), cream, 0.25, 0.025, 0.45, Math.PI / 2, 0, 0);
    batch.box(0.04, 0.025, 0.16, yellow, -0.35, 0.012, 0.5, 0, 0.5, 0);
    batch.box(0.012, 0.01, 0.04, steel, -0.39, 0.012, 0.42, 0, 0.5, 0);
  });
}
