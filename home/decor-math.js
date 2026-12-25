// Labs · home/decor-math.js
// Mathematics theme: a study. Leather-bound bookcases (a plaster bust on top) and a low bookcase
// under the first window with a globe, a glazed cabinet of models (Platonic solids, a string
// hyperboloid, a torus) with the cat asleep on top, a cork board of pinned proofs. Along the left
// wall: a drafting table with its lamp under a demonstration slide rule and a Pascal-triangle
// chart, then a reading corner (rug, wingback armchair, footstool, floor lamp, side table) under
// the portrait and a Fourier-series poster. Sheets of working sit in neat stacks on the benches.
// An abacus stands on the second window sill; the corner pedestal carries a turning icosahedron.

import { toonMat } from "./cel.js";
import {
  cachedTex,
  canvas,
  pixelTex,
  rng,
  drawThemePoster,
  drawNotebookPage,
  at,
  pickAccent,
  framed,
  portrait,
  wasteBin,
  catNap,
  eachSpareSlot,
  notebook,
  woodBookcase,
  glassCabinet,
  rod,
  lampGlow,
} from "./decor-common.js";

const LEATHER = [0x7a3b2e, 0x3f5a45, 0x2f4566, 0x8a6a3a, 0x5a2f3c, 0x9b7b4f, 0x4a3b2f, 0x6b7c5a];

// ─────────────────────────────────────────────────────────── textures

function drawCork() {
  return cachedTex("math:cork", () => {
  const { c, ctx } = canvas(96, 64);
  const r = rng(77);
  ctx.fillStyle = "#c49a6c";
  ctx.fillRect(0, 0, 96, 64);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = r() > 0.5 ? "#b3875a" : "#d3ad80";
    ctx.fillRect(Math.floor(r() * 96), Math.floor(r() * 64), 1, 1);
  }
  const sheet = (x, y, w, h, col, rot) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(rot);
    ctx.fillStyle = "rgba(60,40,20,0.35)";
    ctx.fillRect(-w / 2 + 1, -h / 2 + 1, w, h);
    ctx.fillStyle = col;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = "#4a5866";
    for (let yy = -h / 2 + 3; yy < h / 2 - 2; yy += 3) ctx.fillRect(-w / 2 + 2, yy, Math.floor(w * (0.4 + r() * 0.45)), 1);
    ctx.restore();
  };
  sheet(6, 6, 20, 24, "#f8f6ee", -0.05);
  sheet(31, 4, 18, 14, "#fff3a8", 0.06);
  sheet(68, 8, 22, 28, "#f8f6ee", 0.04);
  sheet(8, 36, 16, 20, "#f8f6ee", 0.08);
  // Graph sheet: axes and a parabola
  ctx.fillStyle = "#f8f6ee";
  ctx.fillRect(32, 24, 28, 30);
  ctx.fillStyle = "#4a5866";
  ctx.fillRect(34, 50, 24, 1);
  ctx.fillRect(46, 26, 1, 26);
  ctx.fillStyle = "#e8553d";
  for (let x = 0; x < 22; x++) {
    const u = (x - 11) / 11;
    ctx.fillRect(35 + x, Math.round(49 - (1 - u * u) * 18), 1, 1);
  }
  // Red thread linking three pins
  ctx.strokeStyle = "#d9503f";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16.5, 7.5);
  ctx.lineTo(46.5, 25.5);
  ctx.lineTo(79.5, 9.5);
  ctx.stroke();
  for (const [x, y, col] of [[16, 7, "#d9503f"], [46, 25, "#d9503f"], [79, 9, "#d9503f"], [40, 5, "#3d6f9e"], [15, 37, "#3d6f9e"], [74, 40, "#23935a"]]) {
    ctx.fillStyle = col;
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }
  // Index card
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(66, 42, 24, 16);
  ctx.fillStyle = "#e8a49c";
  ctx.fillRect(66, 45, 24, 1);
  ctx.fillStyle = "#4a5866";
  ctx.fillRect(68, 48, 14, 1);
  ctx.fillRect(68, 51, 18, 1);
  ctx.fillRect(68, 54, 10, 1);
  return pixelTex(c);
  });
}

function drawPascal() {
  return cachedTex("math:pascal", () => {
  // Pascal's triangle with the odd entries filled: Sierpinski's triangle appears
  const n = 16;
  const { c, ctx } = canvas(56, 60);
  ctx.fillStyle = "#f3eee1";
  ctx.fillRect(0, 0, 56, 60);
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 0, 56, 6);
  ctx.fillStyle = "#f3eee1";
  for (let i = 0; i < 6; i++) ctx.fillRect(16 + i * 4, 2, 3, 2);
  let row = [1];
  for (let i = 0; i < n; i++) {
    const x0 = 28 - i * 1.5 - 1.5;
    row.forEach((v, j) => {
      ctx.fillStyle = v % 2 ? "#e8735a" : "#dcd3bf";
      ctx.fillRect(Math.round(x0 + j * 3), 10 + i * 3, 2, 2);
    });
    const next = [1];
    for (let j = 1; j < row.length; j++) next.push((row[j - 1] + row[j]) % 2);
    next.push(1);
    row = next;
  }
  return pixelTex(c);
  });
}

function drawSlideRule() {
  return cachedTex("math:sliderule", () => {
  const { c, ctx } = canvas(256, 24);
  ctx.fillStyle = "#f4efdf";
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillStyle = "#e6dcc2";
  ctx.fillRect(0, 8, 256, 8);
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 7, 256, 1);
  ctx.fillRect(0, 16, 256, 1);
  const W = 236;
  for (const [y, dir] of [[7, -1], [8, 1], [16, -1]]) {
    for (let v = 1; v < 10; v += 0.1) {
      const x = 10 + Math.log10(v) * W;
      const major = Math.abs(v - Math.round(v)) < 0.05;
      const len = major ? 4 : 2;
      ctx.fillRect(Math.round(x), dir < 0 ? y - len : y, 1, len);
    }
    ctx.fillRect(10 + W, dir < 0 ? y - 4 : y, 1, 4);
  }
  return pixelTex(c);
  });
}

function drawDraftSheet() {
  return cachedTex("math:draftsheet", () => {
  const { c, ctx } = canvas(64, 44);
  ctx.fillStyle = "#f4f7f9";
  ctx.fillRect(0, 0, 64, 44);
  ctx.strokeStyle = "#7c8ea0";
  ctx.lineWidth = 1;
  ctx.strokeRect(2.5, 2.5, 59, 39);
  ctx.strokeStyle = "#2c3e50";
  ctx.beginPath();
  ctx.arc(24, 22, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8, 33);
  ctx.lineTo(44, 8);
  ctx.moveTo(13, 33.5);
  ctx.lineTo(52, 33.5);
  ctx.stroke();
  ctx.strokeStyle = "#e8553d";
  ctx.beginPath();
  ctx.moveTo(24, 22);
  ctx.lineTo(35, 22);
  ctx.stroke();
  ctx.fillStyle = "#2c3e50";
  ctx.fillRect(44, 36, 16, 4);
  return pixelTex(c);
  });
}

function drawRug() {
  return cachedTex("math:rug", () => {
  const { c, ctx } = canvas(40, 32);
  ctx.fillStyle = "#7d2f2a";
  ctx.fillRect(0, 0, 40, 32);
  ctx.fillStyle = "#e7d3a8";
  ctx.fillRect(2, 2, 36, 28);
  ctx.fillStyle = "#2f4566";
  ctx.fillRect(3, 3, 34, 26);
  ctx.fillStyle = "#7d2f2a";
  ctx.fillRect(5, 5, 30, 22);
  ctx.fillStyle = "#e7d3a8";
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(20 - i, 10 + i, i * 2 + 1, 1);
    ctx.fillRect(20 - i, 21 - i, i * 2 + 1, 1);
  }
  ctx.fillStyle = "#c98b3b";
  ctx.fillRect(18, 15, 5, 2);
  for (let x = 6; x < 34; x += 4) {
    ctx.fillRect(x, 6, 2, 1);
    ctx.fillRect(x, 25, 2, 1);
  }
  return pixelTex(c);
  });
}

function drawLooseSheet(kind, seed) {
  return cachedTex(`math:sheet:${kind}:${seed}`, () => {
  // A loose A4 sheet of working: lines of notes, squared paper with a curve, or a figure
  const { c, ctx } = canvas(24, 32);
  const r = rng(seed);
  ctx.fillStyle = kind === "yellow" ? "#f6e7a6" : "#f8f6ee";
  ctx.fillRect(0, 0, 24, 32);
  if (kind === "graph") {
    ctx.fillStyle = "#d3dde8";
    for (let i = 0; i < 32; i += 3) ctx.fillRect(0, i, 24, 1);
    for (let i = 0; i < 24; i += 3) ctx.fillRect(i, 0, 1, 32);
    ctx.fillStyle = "#4a5866";
    ctx.fillRect(3, 24, 18, 1);
    ctx.fillRect(5, 6, 1, 20);
    ctx.fillStyle = "#e8553d";
    for (let x = 0; x < 15; x++) ctx.fillRect(6 + x, Math.round(16 - Math.sin(x * 0.5) * 6), 1, 1);
    return pixelTex(c);
  }
  ctx.fillStyle = "#3d4a57";
  for (let y = 3; y < 30; y += 3) {
    if (kind === "figure" && y > 14 && y < 26) continue;
    let x = 2 + (r() > 0.7 ? 3 : 0);
    while (x < 21) {
      const w = 1 + Math.floor(r() * 5);
      ctx.fillRect(x, y, Math.min(w, 22 - x), 1);
      x += w + 1;
      if (r() > 0.88) break;
    }
  }
  if (kind === "figure") {
    ctx.strokeStyle = "#2f5f99";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(12, 20, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#e8553d";
    ctx.fillRect(12, 20, 5, 1);
  } else {
    ctx.strokeStyle = "#e8553d";
    ctx.lineWidth = 1;
    ctx.strokeRect(3.5, 22.5, 12, 5);
  }
  return pixelTex(c);
  });
}

function drawFourierPoster() {
  return cachedTex("math:fourier", () => {
  // Partial sums of the square wave's Fourier series: 1, 3 and 9 terms, and the Gibbs overshoot
  const { c, ctx } = canvas(72, 96);
  ctx.fillStyle = "#f3eee1";
  ctx.fillRect(0, 0, 72, 96);
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 0, 72, 14);
  ctx.fillStyle = "#f3eee1";
  ctx.font = "bold 8px 'Space Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FOURIER", 36, 7);
  const plot = (y0, amp, terms, col) => {
    ctx.fillStyle = "rgba(20,32,43,0.25)";
    ctx.fillRect(4, y0, 64, 1);
    ctx.fillStyle = col;
    let prev = null;
    for (let x = 0; x < 64; x++) {
      const t = (x / 64) * Math.PI * 4;
      let v = 0;
      for (let k = 0; k < terms; k++) v += Math.sin((2 * k + 1) * t) / (2 * k + 1);
      const y = Math.round(y0 - v * (4 / Math.PI) * amp);
      if (prev !== null) ctx.fillRect(4 + x, Math.min(prev, y), 1, Math.abs(prev - y) + 1);
      prev = y;
    }
  };
  // The square wave itself, faint, under each sum
  const square = (y0, amp) => {
    ctx.fillStyle = "rgba(20,32,43,0.2)";
    for (let x = 0; x < 64; x++) {
      const s = Math.sin((x / 64) * Math.PI * 4) >= 0 ? 1 : -1;
      ctx.fillRect(4 + x, y0 - s * amp, 1, 1);
    }
  };
  [[30, 1, "#e8553d"], [55, 3, "#2f7fc1"], [80, 9, "#23935a"]].forEach(([y0, n, col]) => {
    square(y0, 8);
    plot(y0, 8, n, col);
    ctx.fillStyle = col;
    ctx.fillRect(66, y0 - 11, 3, 3);
  });
  ctx.fillStyle = "#14202b";
  ctx.fillRect(4, 91, 40, 1);
  ctx.fillRect(4, 93, 28, 1);
  return pixelTex(c);
  });
}

// ─────────────────────────────────────────────────────────── builder

export default function buildMath(k) {
  const { root, halfW, halfD, shelfXs, posterX, backFree, batch, leftFrame, leftGroup, backGroup, backFrame, L, p, mats, T, winZs, floorBlob } = k;
  const { paper, rubber, cream, white, yellow, blue, coral, lilac, green, darkWood } = p;
  const { oak, steel, brass } = mats;
  const leather = LEATHER.map((h) => toonMat(h));
  k.books = { mats: leather, gilt: true }; // for the shelf of the boxes too

  // ── SHELF WALL: leather-bound bookcases, a plaster bust on top; the golden-rectangle print ──
  shelfXs.forEach((bx, si) => woodBookcase(k, bx, si, { gilt: true, noJars: true, bookMats: leather, top: si === 0 ? "bust" : "boxes" }));
  framed(k, backGroup, backFrame, 2.0, 0.75, drawThemePoster("math"), posterX, 5.0, "wood");

  // ── BACK WALL, RIGHT OF THE BOARD: cabinet of models (the cat on top) and a cork board ──
  const cx = (backFree.x0 + backFree.x1) / 2;
  const freeW = backFree.x1 - backFree.x0;
  const cabW = Math.min(2.2, freeW - 0.2);
  const corkW = Math.min(2.3, freeW - 0.3);
  if (cabW > 0.9) {
    const { top, cz } = glassCabinet(k, cx, cabW, (s, cz) => {
      batch.frame(backFrame);
      // Top shelf: the five Platonic solids on little stands
      const solids = [
        [new THREE.TetrahedronGeometry(0.1, 0), coral],
        [new THREE.BoxGeometry(0.13, 0.13, 0.13), yellow],
        [new THREE.OctahedronGeometry(0.1, 0), blue],
        [new THREE.DodecahedronGeometry(0.095, 0), lilac],
        [new THREE.IcosahedronGeometry(0.1, 0), green],
      ];
      solids.forEach(([g, m], i) => {
        const x = cx + (i - 2) * 0.38 * s;
        batch.cyl(0.06, 0.06, 0.02, 8, darkWood, x, 0.6, cz);
        batch.geo(g, m, x, 0.72, cz, 0.3, 0.5 + i, 0.1);
      });
      // Bottom shelf: string-model hyperboloid, a torus, a cone
      const hx = cx - 0.55 * s;
      batch.geo(new THREE.TorusGeometry(0.15, 0.012, 5, 18), brass, hx, 0.16, cz, Math.PI / 2, 0, 0);
      batch.geo(new THREE.TorusGeometry(0.15, 0.012, 5, 18), brass, hx, 0.5, cz, Math.PI / 2, 0, 0);
      batch.frame(backFrame);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const b = a + (Math.PI * 2) / 3;
        rod(k, cream, new THREE.Vector3(hx + Math.cos(a) * 0.15, 0.16, cz + Math.sin(a) * 0.15), new THREE.Vector3(hx + Math.cos(b) * 0.15, 0.5, cz + Math.sin(b) * 0.15), 0.004, 3);
      }
      batch.geo(new THREE.TorusGeometry(0.1, 0.045, 8, 18), blue, cx + 0.1 * s, 0.2, cz, 1.2, 0, 0);
      batch.cyl(0.001, 0.12, 0.3, 14, coral, cx + 0.62 * s, 0.27, cz);
    });
    catNap(k, backGroup, cx + 0.25 * (cabW / 2.2), top, cz);
  }
  if (corkW > 0.9) {
    batch.frame(backFrame);
    const corkMat = toonMat(0xffffff, { map: T(drawCork()) });
    batch.box(corkW + 0.12, 1.42, 0.03, darkWood, cx, 3.05, 0.03);
    batch.box(corkW, 1.3, 0.03, corkMat, cx, 3.05, 0.05);
  }

  // ── LOW BOOKCASE UNDER THE FIRST WINDOW, a globe on top ──
  if (winZs.length) {
    const wz = winZs[0];
    const len = Math.min(2.4, k.winW);
    batch.frame(leftFrame);
    const x = L(wz);
    batch.box(len, 0.95, 0.06, p.shelfBack, x, 0.5, 0.03);
    batch.box(0.06, 0.95, 0.42, oak, x - len / 2, 0.5, 0.21);
    batch.box(0.06, 0.95, 0.42, oak, x + len / 2, 0.5, 0.21);
    batch.box(len + 0.08, 0.05, 0.46, oak, x, 0.97, 0.23);
    batch.box(len, 0.1, 0.42, oak, x, 0.05, 0.21);
    batch.box(len, 0.04, 0.4, oak, x, 0.5, 0.21);
    const r = rng(5 + k.roomId.length);
    for (const yb of [0.1, 0.52]) {
      let bx = x - len / 2 + 0.06;
      while (bx < x + len / 2 - 0.12) {
        const bw = 0.06 + r() * 0.07;
        const bh = 0.3 + r() * 0.1;
        if (r() > 0.93) {
          bx += 0.12;
          continue;
        }
        batch.box(bw - 0.006, bh, 0.3, leather[Math.floor(r() * leather.length)], bx + bw / 2, yb + bh / 2, 0.26);
        bx += bw;
      }
    }
    // Globe on a brass meridian
    const gx = x + len / 2 - 0.4;
    batch.cyl(0.1, 0.12, 0.04, 10, darkWood, gx, 1.01, 0.24);
    batch.cyl(0.015, 0.015, 0.12, 5, brass, gx, 1.09, 0.24);
    batch.geo(new THREE.SphereGeometry(0.2, 12, 10), blue, gx, 1.33, 0.24, 0, 0, 0.4);
    batch.geo(new THREE.TorusGeometry(0.23, 0.012, 5, 20), brass, gx, 1.33, 0.24, 0, Math.PI / 2, 0.4);
    // Stacked books and a magnifier
    for (let i = 0; i < 3; i++) batch.box(0.42 - i * 0.04, 0.07, 0.3, leather[(i * 3) % leather.length], x - len / 2 + 0.5, 1.03 + i * 0.07, 0.24, 0, i * 0.15, 0);
    batch.geo(new THREE.TorusGeometry(0.07, 0.012, 5, 12), brass, x - len / 2 + 0.9, 1.0, 0.3, Math.PI / 2, 0, 0);
    batch.box(0.03, 0.02, 0.16, darkWood, x - len / 2 + 0.98, 1.0, 0.42, 0, 0.6, 0);
    floorBlob(-halfW + 0.3, wz, 0.8, len + 0.3, 0.22);
  }

  // ── ABACUS ON THE SECOND WINDOW SILL ──
  if (winZs.length >= 2) {
    batch.frame(leftFrame);
    const x = L(winZs[1] + 0.55);
    const top = 2.2;
    batch.box(0.66, 0.04, 0.12, darkWood, x, top + 0.02, 0.12);
    batch.box(0.04, 0.46, 0.1, darkWood, x - 0.31, top + 0.25, 0.12);
    batch.box(0.04, 0.46, 0.1, darkWood, x + 0.31, top + 0.25, 0.12);
    batch.box(0.66, 0.04, 0.1, darkWood, x, top + 0.48, 0.12);
    const beadMats = [coral, yellow, blue, coral, yellow];
    for (let row = 0; row < 5; row++) {
      const y = top + 0.1 + row * 0.08;
      batch.cyl(0.006, 0.006, 0.58, 4, steel, x, y, 0.12, 0, 0, Math.PI / 2);
      const shift = (row * 3) % 5;
      for (let i = 0; i < 6; i++) {
        const bx = x - 0.24 + i * 0.06 + (i >= shift ? 0.14 : 0);
        batch.cyl(0.032, 0.032, 0.05, 8, beadMats[row], bx, y, 0.12, 0, 0, Math.PI / 2);
      }
    }
  }

  // ── LEFT WALL BETWEEN THE WINDOWS: drafting table, then the reading corner ──
  if (k.gap) {
    const { gA, gB, len } = k.gap;

    // Drafting table: trestles, a tilted board with a drawing, T-square and set square
    const dz = gA + 0.9;
    const dx = L(dz);
    batch.frame(leftFrame);
    for (const sx of [-0.62, 0.62]) {
      batch.box(0.05, 1.18, 0.05, darkWood, dx + sx, 0.59, 0.4);
      batch.box(0.05, 0.86, 0.05, darkWood, dx + sx, 0.43, 1.1);
      batch.box(0.05, 0.05, 0.8, darkWood, dx + sx, 0.25, 0.75);
      batch.box(0.08, 0.04, 0.9, darkWood, dx + sx, 0.02, 0.75);
    }
    batch.box(1.24, 0.04, 0.04, darkWood, dx, 0.25, 0.75);
    const boardFrame = leftFrame.clone().multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(dx, 1.04, 0.75),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0, 0)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    batch.frame(boardFrame);
    const sheetMat = toonMat(0xffffff, { map: T(drawDraftSheet()) });
    batch.box(1.44, 0.04, 0.9, oak, 0, 0, 0);
    batch.box(0.94, 0.006, 0.64, sheetMat, 0.08, 0.023, -0.02);
    batch.box(1.44, 0.05, 0.04, darkWood, 0, 0.03, 0.46);
    batch.box(1.28, 0.008, 0.06, white, 0.02, 0.03, 0.22);
    batch.box(0.06, 0.03, 0.3, darkWood, -0.66, 0.03, 0.22);
    batch.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.008, 3), k.p.glassBlue, 0.42, 0.03, -0.02, 0, 0.3, 0);
    batch.box(0.012, 0.012, 0.22, yellow, -0.25, 0.035, 0.3, 0, 0.7, 0);
    // Architect's lamp clamped to the back corner of the board
    batch.frame(leftFrame);
    const lx = dx + 0.6;
    batch.box(0.06, 0.08, 0.06, steel, lx, 1.2, 0.36);
    rod(k, steel, new THREE.Vector3(lx, 1.22, 0.36), new THREE.Vector3(lx - 0.05, 1.72, 0.52), 0.014, 5);
    rod(k, steel, new THREE.Vector3(lx - 0.05, 1.72, 0.52), new THREE.Vector3(lx - 0.25, 1.6, 0.86), 0.014, 5);
    batch.cyl(0.05, 0.13, 0.16, 10, green, lx - 0.27, 1.55, 0.88, 0.5, 0, 0.3);
    lampGlow(k, leftGroup, lx - 0.29, 1.5, 0.9, { radius: 0.05, power: 0.7, reach: 3.2 });
    // Stool at the table
    batch.frame(null);
    const sx = -halfW + 1.55;
    batch.cyl(0.22, 0.22, 0.06, 12, oak, sx, 0.76, dz + 0.1);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      batch.cyl(0.02, 0.02, 0.76, 5, darkWood, sx + Math.cos(a) * 0.15, 0.38, dz + 0.1 + Math.sin(a) * 0.15, Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    }
    floorBlob(-halfW + 0.85, dz, 1.4, 1.7, 0.26);
    // Demonstration slide rule and the Pascal-triangle chart above the table
    batch.frame(leftFrame);
    const ruleMat = toonMat(0xffffff, { map: T(drawSlideRule()) });
    const ruleW = Math.min(2.0, len * 0.45);
    batch.box(ruleW, 0.22, 0.04, ruleMat, dx, 4.35, 0.05);
    batch.box(0.07, 0.3, 0.02, k.p.glassBlue, dx + 0.18, 4.35, 0.08);
    batch.box(0.1, 0.03, 0.05, steel, dx + 0.18, 4.51, 0.07);
    batch.box(0.1, 0.03, 0.05, steel, dx + 0.18, 4.19, 0.07);
    framed(k, leftGroup, leftFrame, 0.9, 0.96, drawPascal(), dx, 2.95, "wood");

    // Reading corner: rug, armchair, floor lamp, side table; the portrait above
    if (len >= 3.6) {
      const az = gA + 2.55;
      const rugMat = toonMat(0xffffff, { map: T(drawRug()) });
      batch.frame(null);
      batch.box(1.9, 0.02, 2.3, rugMat, -halfW + 1.25, 0.01, az);
      const up = k.M(0x3b7d5e, 0x1f4634);
      const upDark = k.M(0x2f6b4f, 0x173828);
      // Wingback armchair, full size: a deep seat, a tall back with wings, rolled arms
      batch.frame(at(-halfW + 1.2, 0, az, Math.PI / 2 - 0.5).multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)));
      batch.box(0.86, 0.24, 0.78, upDark, 0, 0.22, 0);
      batch.box(0.62, 0.12, 0.64, up, 0, 0.4, 0.05);
      batch.box(0.86, 0.96, 0.2, upDark, 0, 0.8, -0.32, -0.12, 0, 0);
      batch.box(0.6, 0.62, 0.08, up, 0, 0.74, -0.2, -0.12, 0, 0);
      for (const s2 of [-1, 1]) {
        batch.box(0.14, 0.4, 0.78, upDark, s2 * 0.38, 0.42, 0);
        batch.cyl(0.08, 0.08, 0.8, 10, up, s2 * 0.38, 0.62, 0, Math.PI / 2, 0, 0);
        // Wings either side of the back
        batch.box(0.1, 0.42, 0.3, upDark, s2 * 0.4, 1.04, -0.2, -0.12, s2 * 0.35, 0);
      }
      batch.box(0.26, 0.2, 0.08, k.p.coral, 0.12, 0.56, -0.12, -0.3, 0.2, 0.2);
      for (const [lx2, lz2] of [[-0.36, -0.32], [0.36, -0.32], [-0.36, 0.32], [0.36, 0.32]]) batch.cyl(0.035, 0.025, 0.1, 6, darkWood, lx2, 0.05, lz2);
      // An open book left on the armrest
      batch.box(0.2, 0.03, 0.26, leather[0], 0.38, 0.72, 0.12, 0, 0.3, 0.05);
      batch.box(0.18, 0.012, 0.24, paper, 0.38, 0.743, 0.12, 0, 0.3, 0.05);
      // A footstool in front of it
      batch.frame(at(-halfW + 2.15, 0, az + 0.45, 0.3));
      batch.box(0.5, 0.2, 0.42, upDark, 0, 0.22, 0);
      batch.box(0.46, 0.06, 0.38, up, 0, 0.34, 0);
      for (const [lx2, lz2] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) batch.cyl(0.03, 0.022, 0.12, 6, darkWood, lx2, 0.06, lz2);
      floorBlob(-halfW + 1.2, az, 1.5, 1.5, 0.3);
      floorBlob(-halfW + 2.15, az + 0.45, 0.6, 0.55, 0.22);

      // Floor lamp behind the chair, toward the back wall
      const lz = az - 0.85;
      batch.frame(null);
      batch.cyl(0.17, 0.2, 0.04, 12, brass, -halfW + 0.45, 0.02, lz);
      batch.cyl(0.018, 0.018, 1.62, 6, brass, -halfW + 0.45, 0.83, lz);
      batch.cyl(0.17, 0.26, 0.32, 12, cream, -halfW + 0.45, 1.76, lz);
      lampGlow(k, root, -halfW + 0.45, 1.66, lz, { radius: 0.06, power: 1.0, reach: 4.5 });
      floorBlob(-halfW + 0.45, lz, 0.6, 0.6, 0.22);

      // Side table with tea and a pile of books
      const tz = az + 0.85;
      if (tz < gB - 0.2) {
        const tx = -halfW + 0.5;
        batch.cyl(0.27, 0.27, 0.04, 14, darkWood, tx, 0.6, tz);
        batch.cyl(0.035, 0.05, 0.56, 6, darkWood, tx, 0.3, tz);
        batch.cyl(0.18, 0.2, 0.04, 10, darkWood, tx, 0.02, tz);
        batch.cyl(0.07, 0.07, 0.01, 10, white, tx + 0.08, 0.625, tz - 0.06);
        batch.cyl(0.045, 0.035, 0.07, 10, white, tx + 0.08, 0.665, tz - 0.06);
        for (let i = 0; i < 2; i++) batch.box(0.28, 0.05, 0.2, leather[2 + i * 3], tx - 0.08, 0.645 + i * 0.05, tz + 0.08, 0, 0.3 * i, 0);
        floorBlob(tx, tz, 0.6, 0.6, 0.22);
      }

      // The portrait, and the Fourier poster to its left (toward the front of the room), in the
      // stretch of wall between the Pascal chart and the next window
      const zA = gA + 1.5;
      const zB = gB + 0.1;
      const pairStart = Math.max(zA, Math.min(az - 0.5, zB - 2.2));
      const pz = pairStart + 0.5;
      portrait(k, pz, pickAccent(k, "portrait", ["hilbert", "noether", "gauss", "euler"]), "gilt");
      framed(k, leftGroup, leftFrame, 0.78, 1.04, drawFourierPoster(), L(pairStart + 1.75), 3.55, "black");
      if (gB - (az + 1.15) >= 0.45) wasteBin(k, gB - 0.28);
    }
  }

  // ── FRONT-RIGHT CORNER: pedestal with a turning icosahedron; solids resting on books ──
  {
    const fx = halfW - 1.3;
    const fz = halfD - 1.3;
    batch.frame(new THREE.Matrix4().makeTranslation(fx, 0, fz));
    batch.box(0.56, 1.0, 0.56, white, 0, 0.5, 0);
    batch.box(0.64, 0.06, 0.64, mats.trim, 0, 1.03, 0);
    for (let i = 0; i < 3; i++) batch.box(0.62 - i * 0.06, 0.1, 0.44, leather[(i * 3 + 1) % leather.length], -0.85, 0.05 + i * 0.1, 0.25, 0, i * 0.2, 0);
    batch.geo(new THREE.DodecahedronGeometry(0.16, 0), yellow, -0.85, 0.45, 0.25, 0.3, 0.2, 0);
    batch.geo(new THREE.OctahedronGeometry(0.14, 0), blue, -0.4, 0.14, 0.62, 0.2, 0.5, 0);
    const ico = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), coral);
    ico.position.set(fx, 1.4, fz);
    ico.castShadow = true;
    root.add(ico);
    k.animators.push((t) => {
      ico.rotation.y = t * 0.25;
      ico.rotation.x = 0.4 + Math.sin(t * 0.3) * 0.1;
    });
    floorBlob(fx - 0.3, fz + 0.1, 1.6, 1.2, 0.25);
  }

  // ── SPARE BENCH SLOTS: squared notebook, compass, set square and eraser ──
  const pageMat = toonMat(0xffffff, { map: T(drawNotebookPage("geometry")) });
  eachSpareSlot(k, () => {
    notebook(k, pageMat, 0, 0, leather[1]);
    batch.box(0.02, 0.01, 0.3, steel, -0.3, 0.005, 0.55, 0, 0.2, 0);
    batch.box(0.02, 0.01, 0.3, steel, -0.25, 0.005, 0.55, 0, -0.1, 0);
    batch.cyl(0.02, 0.02, 0.02, 6, brass, -0.29, 0.012, 0.41);
    batch.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.008, 3), k.p.glassBlue, 0.4, 0.004, 0.5, 0, 0.4, 0);
    batch.box(0.1, 0.03, 0.05, coral, 0.12, 0.015, 0.6, 0, 0.3, 0);
    batch.box(0.1, 0.012, 0.05, rubber, 0.12, 0.031, 0.6, 0, 0.3, 0);
  });

  // ── SHEETS OF WORKING kept in neat stacks: one at each end of every bench, by the back edge ──
  const sheetMats = ["notes", "graph", "figure", "notes", "yellow", "figure"].map((kind, i) => toonMat(0xffffff, { map: T(drawLooseSheet(kind, 40 + i)) }));
  const stack = (r, x, z, n) => {
    for (let i = 0; i < n; i++) {
      const m = sheetMats[Math.floor(r() * sheetMats.length)];
      batch.box(0.36, 0.006, 0.5, m, x + (r() - 0.5) * 0.02, 0.004 + i * 0.007, z + (r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.04, 0);
    }
    return 0.004 + n * 0.007;
  };
  // Even spare slots: a teapot and cups beside a stack of working and a couple of books
  eachSpareSlot(
    k,
    (r) => {
      const top = stack(r, -0.25, -0.05, 6);
      batch.box(0.016, 0.016, 0.3, yellow, -0.12, top + 0.008, -0.05);
      for (let i = 0; i < 2; i++) batch.box(0.34, 0.06, 0.24, leather[(i * 5 + 2) % leather.length], -0.25, 0.03 + i * 0.06, 0.4);
      batch.geo(new THREE.SphereGeometry(0.11, 12, 8), white, 0.3, 0.1, 0.0, 0, 0, 0, 1.15, 0.8, 1.15);
      batch.cyl(0.05, 0.05, 0.04, 10, white, 0.3, 0.19, 0.0);
      batch.geo(new THREE.SphereGeometry(0.02, 6, 4), blue, 0.3, 0.22, 0.0);
      batch.cyl(0.012, 0.025, 0.16, 6, white, 0.43, 0.13, 0.0, 0, 0, -0.9);
      batch.geo(new THREE.TorusGeometry(0.05, 0.012, 5, 10), white, 0.18, 0.12, 0.0);
      batch.box(0.24, 0.012, 0.012, blue, 0.3, 0.1, 0.105);
      for (const [cx, cz] of [[0.25, 0.32], [0.48, 0.32]]) {
        batch.cyl(0.07, 0.07, 0.01, 10, white, cx, 0.005, cz);
        batch.cyl(0.045, 0.035, 0.07, 10, white, cx, 0.045, cz);
      }
    },
    "even",
  );
  k.benches.forEach((tb, idx) => {
    const r = rng(500 + idx * 17);
    batch.frame(at(tb.x, tb.topY, tb.z, 0));
    const z = -tb.depth / 2 + 0.33;
    for (const side of [-1, 1]) {
      const x = side * (tb.width / 2 - 0.32);
      const top = stack(r, x, z, 3 + Math.floor(r() * 4));
      // A pencil laid square on the stack
      batch.box(0.016, 0.016, 0.3, side > 0 ? coral : yellow, x + 0.1, top + 0.008, z);
    }
  });
}
