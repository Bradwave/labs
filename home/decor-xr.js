// Labs · home/decor-xr.js
// XR theme: a studio. Steel racks of headset boxes, controllers and cables; a server rack with
// blinking lights (the cat sleeps on top, where it is warm) beside a field of acoustic foam; a
// workstation with two monitors, a tower PC and an office chair; tracking cameras high in the
// corners; LED strips along the top of the walls that glow at night; a neon sign; and in the
// corner the VR play area: a mat in a glowing boundary, a headset on a display head, a base
// station on a tripod, a floor sign and a bean bag. The foam, mat and bean bag bring the colour.

import { toonMat, markNoPixelEdge } from "./cel.js";
import {
  cachedTex,
  canvas,
  pixelTex,
  rng,
  drawThemePoster,
  drawLaptopScreen,
  at,
  pickAccent,
  framed,
  portrait,
  wasteBin,
  floorCable,
  catNap,
  eachSpareSlot,
  metalRack,
  cardboardBox,
  glowStrip,
  rod,
} from "./decor-common.js";

// ─────────────────────────────────────────────────────────── textures

function drawRackLeds() {
  return cachedTex("xr:rackleds", () => {
  // Tall strip of status LEDs; the texture scrolls in steps so the lights seem to blink
  const { c, ctx } = canvas(16, 64);
  const r = rng(9);
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, 16, 64);
  for (let y = 1; y < 64; y += 3) {
    for (let x = 1; x < 16; x += 3) {
      const v = r();
      if (v < 0.45) continue;
      ctx.fillStyle = v > 0.9 ? "#ffb347" : v > 0.75 ? "#5ad1ff" : "#48e08a";
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const t = pixelTex(c, true);
  return t;
  });
}

function drawMonitor(kind) {
  return cachedTex(`xr:monitor:${kind}`, () => {
  const { c, ctx } = canvas(64, 40);
  ctx.fillStyle = "#0e1822";
  ctx.fillRect(0, 0, 64, 40);
  if (kind === "code") {
    const r = rng(31);
    const cols = ["#8ccbeb", "#ffd23f", "#e8735a", "#b9a6dd", "#c9d3dd"];
    for (let y = 3; y < 38; y += 3) {
      let x = 3 + Math.floor(r() * 3) * 3;
      while (x < 58) {
        const w = 2 + Math.floor(r() * 9);
        ctx.fillStyle = cols[Math.floor(r() * cols.length)];
        ctx.fillRect(x, y, Math.min(w, 60 - x), 1);
        x += w + 2;
        if (r() > 0.75) break;
      }
    }
    ctx.fillStyle = "#1b2a38";
    ctx.fillRect(0, 0, 2, 40);
  } else {
    // A wireframe mesh in a 3D viewport, with a gizmo and a timeline
    ctx.fillStyle = "#16222e";
    ctx.fillRect(0, 34, 64, 6);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(20, 36, 1, 3);
    ctx.strokeStyle = "rgba(140,203,235,0.9)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(14 + i * 6, 28);
      ctx.lineTo(24 + i * 3, 8);
      ctx.stroke();
    }
    for (let j = 0; j <= 4; j++) {
      const y = 28 - j * 5;
      ctx.beginPath();
      ctx.moveTo(14 + j * 2.5, y);
      ctx.lineTo(50 - j * 4, y);
      ctx.stroke();
    }
    ctx.fillStyle = "#e8553d";
    ctx.fillRect(54, 4, 6, 1);
    ctx.fillStyle = "#48e08a";
    ctx.fillRect(54, 4, 1, 6);
  }
  return pixelTex(c);
  });
}

function drawPlayMat() {
  return cachedTex("xr:playmat", () => {
  // Interlocking foam tiles in two colours, a yellow boundary and a centre cross
  const { c, ctx } = canvas(32, 32);
  for (let y = 0; y < 32; y += 8) {
    for (let x = 0; x < 32; x += 8) {
      ctx.fillStyle = ((x + y) / 8) % 2 ? "#6a4fb0" : "#2aa6a0";
      ctx.fillRect(x, y, 8, 8);
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(x + 7, y, 1, 8);
      ctx.fillRect(x, y + 7, 8, 1);
    }
  }
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(1, 1, 30, 1);
  ctx.fillRect(1, 30, 30, 1);
  ctx.fillRect(1, 1, 1, 30);
  ctx.fillRect(30, 1, 1, 30);
  ctx.fillStyle = "#f6f8f8";
  ctx.fillRect(15, 12, 2, 8);
  ctx.fillRect(12, 15, 8, 2);
  return pixelTex(c);
  });
}

function drawNeon() {
  return cachedTex("xr:neon", () => {
  // "XR LAB" in pink neon tube with a cyan underline, on a transparent ground
  const { c, ctx } = canvas(96, 32);
  ctx.font = "bold 18px 'Space Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255,90,200,0.35)";
  ctx.lineWidth = 5;
  ctx.strokeText("XR LAB", 48, 14);
  ctx.fillStyle = "#ff7ad9";
  ctx.fillText("XR LAB", 48, 14);
  ctx.fillStyle = "#ffe0f6";
  ctx.fillRect(14, 14, 68, 1);
  ctx.fillStyle = "#5ff0ff";
  ctx.fillRect(12, 27, 72, 2);
  return pixelTex(c);
  });
}

function drawZoneSign() {
  return cachedTex("xr:zonesign", () => {
  // Floor sign: a headset pictogram and "VR"
  const { c, ctx } = canvas(24, 32);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(0, 0, 24, 32);
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 0, 24, 2);
  ctx.fillRect(0, 30, 24, 2);
  ctx.fillRect(4, 7, 16, 8);
  ctx.fillRect(2, 9, 2, 3);
  ctx.fillRect(20, 9, 2, 3);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(11, 12, 2, 3);
  ctx.fillStyle = "#14202b";
  ctx.font = "bold 9px 'Space Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("VR", 12, 23);
  return pixelTex(c);
  });
}

function drawGlowWash() {
  return cachedTex("xr:glowwash", () => {
  // Vertical fade used under the LED strips: bright at the top, gone at the bottom
  const { c, ctx } = canvas(4, 64);
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
  });
}

// ─────────────────────────────────────────────────────────── builder

export default function buildXR(k) {
  const { root, halfW, halfD, roomWidth, shelfXs, backFree, batch, leftFrame, leftGroup, backGroup, backFrame, L, p, mats, T, plane, floorBlob, animators } = k;
  const { rubber, slate, cream, white, blue, coral, lilac, yellow, scopeCase } = p;
  const yellowSign = yellow;
  const beanBag = k.M(0xf07a2a, 0x7c3d14);
  const beanBagDark = k.M(0xd9631c, 0x6a330f);
  const roomDepth = halfD * 2;
  const { oak, steel } = mats;
  // Acoustic foam in the studio's colours: teal, coral, mustard and a dark slate
  const foamMats = [k.M(0x2aa6a0, 0x145552), k.M(0xf06a4f, 0x7a3326), k.M(0xf2b632, 0x7d5d18), k.M(0x3b4654, 0x1a2029)];
  const FOAM_PATTERN = [0, 3, 1, 3, 2, 0, 3, 1, 2, 3, 0, 2];

  // Acoustic foam: a field of egg-crate tiles, in the current frame
  function foam(x0, y0, cols, rows, size = 0.5, z = 0.03) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = x0 + (i + 0.5) * size;
        const y = y0 + (j + 0.5) * size;
        const m = foamMats[FOAM_PATTERN[(i * 5 + j * 7) % FOAM_PATTERN.length]];
        batch.box(size - 0.03, size - 0.03, 0.05, m, x, y, z);
        const vertical = (i + j) % 2 === 0;
        for (let q = -1; q <= 1; q++) {
          if (vertical) batch.box(0.06, size - 0.08, 0.05, m, x + q * size * 0.28, y, z + 0.045);
          else batch.box(size - 0.08, 0.06, 0.05, m, x, y + q * size * 0.28, z + 0.045);
        }
      }
    }
  }

  // ── SHELF WALL: steel racks of kit; the torus print in a black frame above ──
  shelfXs.forEach((bx, si) =>
    metalRack(k, bx, si, (level, y, x0, x1, zc, r) => {
      if (level === 0) {
        // Flight cases
        for (let i = 0; i < 2; i++) {
          const cx = x0 + 0.5 + i * 1.18;
          batch.box(1.0, 0.5, 0.5, rubber, cx, y + 0.25, zc);
          for (const sx of [-0.48, 0.48]) batch.box(0.05, 0.52, 0.52, steel, cx + sx, y + 0.26, zc);
          batch.box(0.16, 0.05, 0.04, steel, cx, y + 0.38, zc + 0.26);
        }
      } else if (level === 1 || level === 2) {
        // Product boxes and a headset or two
        let x = x0;
        while (x < x1 - 0.4) {
          if (r() > 0.55) {
            batch.box(0.34, 0.2, 0.42, white, x + 0.17, y + 0.1, zc);
            batch.box(0.34, 0.04, 0.005, r() > 0.5 ? lilac : blue, x + 0.17, y + 0.12, zc + 0.212);
            if (r() > 0.5) batch.box(0.3, 0.18, 0.4, white, x + 0.18, y + 0.29, zc, 0, 0.1, 0);
            x += 0.4;
          } else {
            batch.box(0.28, 0.14, 0.18, rubber, x + 0.17, y + 0.09, zc + 0.05);
            batch.box(0.26, 0.1, 0.012, lilac, x + 0.17, y + 0.09, zc + 0.145);
            batch.geo(new THREE.TorusGeometry(0.13, 0.018, 5, 14), rubber, x + 0.17, y + 0.12, zc - 0.05, Math.PI / 2, 0, 0);
            x += 0.42;
          }
        }
      } else if (level === 3) {
        // Coiled cables and controllers
        for (let i = 0; i < 3; i++) batch.geo(new THREE.TorusGeometry(0.13, 0.025, 5, 14), i % 2 ? rubber : coral, x0 + 0.25 + i * 0.32, y + 0.03 + i * 0.01, zc, Math.PI / 2, 0, 0);
        for (let i = 0; i < 3; i++) {
          const cx = x0 + 1.35 + i * 0.22;
          batch.box(0.07, 0.05, 0.16, rubber, cx, y + 0.025, zc, 0, 0.3 * i, 0);
          batch.geo(new THREE.TorusGeometry(0.06, 0.011, 5, 12), rubber, cx, y + 0.08, zc - 0.07, 0.4, 0.3 * i, 0);
        }
      } else {
        // Storage bins on top
        for (let i = 0; i < 3; i++) {
          batch.box(0.66, 0.34, 0.5, i === 1 ? scopeCase : slate, x0 + 0.38 + i * 0.78, y + 0.17, zc);
          batch.box(0.24, 0.08, 0.01, cream, x0 + 0.38 + i * 0.78, y + 0.2, zc + 0.255);
        }
      }
    }),
  );
  if (shelfXs.length) framed(k, backGroup, backFrame, 2.0, 0.75, drawThemePoster("xr"), shelfXs[0], 4.75, "black");

  // ── BACK WALL, RIGHT OF THE BOARD: server rack (the cat on top), acoustic foam, flight case ──
  const freeW = backFree.x1 - backFree.x0;
  if (freeW > 1.6) {
    const rw = 0.78;
    const rx = backFree.x1 - rw / 2 - 0.1;
    const rh = 2.0;
    const rz = 0.42;
    batch.frame(backFrame);
    batch.box(rw, rh, 0.72, rubber, rx, rh / 2 + 0.04, rz);
    batch.box(rw + 0.02, 0.06, 0.74, slate, rx, rh + 0.06, rz);
    for (let i = 0; i < 4; i++) batch.cyl(0.03, 0.03, 0.04, 6, steel, rx + (i < 2 ? -1 : 1) * 0.3, 0.02, rz + (i % 2 ? -0.28 : 0.28));
    // Rack units: slate faces with vents, and the LED column
    for (let u = 0; u < 9; u++) {
      const y = 0.22 + u * 0.2;
      batch.box(rw - 0.1, 0.16, 0.02, u % 3 === 2 ? scopeCase : slate, rx, y, rz + 0.36);
      batch.box(0.3, 0.012, 0.005, rubber, rx - 0.12, y + 0.03, rz + 0.372);
      batch.box(0.3, 0.012, 0.005, rubber, rx - 0.12, y - 0.03, rz + 0.372);
    }
    const ledTex = T(drawRackLeds());
    ledTex.repeat.set(1, 0.9);
    const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
    plane(backGroup, 0.18, 1.74, ledMat, rx + 0.2, 1.04, rz + 0.372);
    animators.push((t) => {
      ledTex.offset.y = (Math.floor(t * 3) * 0.137) % 1;
    });
    k.floorBlob(rx, -halfD + rz, rw + 0.5, 1.1, 0.3);
    catNap(k, backGroup, rx, rh + 0.09, rz, -0.4);

    // Foam field to the left of the rack, and a flight case on wheels below it
    const fx0 = backFree.x0 + 0.1;
    const cols = Math.max(1, Math.floor((rx - rw / 2 - 0.25 - fx0) / 0.5));
    batch.frame(backFrame);
    foam(fx0, 2.3, cols, 3);
    if (cols >= 2) {
      const cx = fx0 + 0.55;
      batch.box(0.9, 0.62, 0.5, rubber, cx, 0.4, 0.3);
      for (const sx of [-0.44, 0.44]) batch.box(0.04, 0.64, 0.52, steel, cx + sx, 0.4, 0.3);
      for (const sx of [-0.35, 0.35]) batch.cyl(0.045, 0.045, 0.04, 8, rubber, cx + sx, 0.045, 0.42, 0, 0, Math.PI / 2);
      batch.box(0.2, 0.05, 0.04, steel, cx, 0.56, 0.56);
      cardboardBox(k, 0.5, 0.3, 0.38, cx - 0.12, 0.71, 0.3, 0.15);
      floorBlob(cx, -halfD + 0.32, 1.2, 0.8, 0.24);
    }
  }

  // ── TRACKING CAMERAS high in the corners ──
  const camera = (frame, x, y, z, ry) => {
    batch.frame(frame);
    batch.box(0.05, 0.12, 0.05, steel, x, y + 0.08, z - 0.06);
    batch.box(0.16, 0.12, 0.12, rubber, x, y, z, 0.25, ry, 0);
    const led = glowStrip(k, frame === leftFrame ? leftGroup : backGroup, 0.03, 0.03, 0.01, x + 0.04, y + 0.03, z + 0.065, 0xd9503f, 0xff5a4a);
    led.rotation.set(0.25, ry, 0);
  };
  camera(backFrame, -halfW + 0.45, 5.5, 0.12, 0.5);
  camera(backFrame, halfW - 0.45, 5.5, 0.12, -0.5);
  camera(leftFrame, L(halfD - 0.45), 5.5, 0.12, -0.5);

  // ── LED STRIPS along the top of the back and left walls, with a soft wash below ──
  const washTex = drawGlowWash();
  k.T(washTex);
  const strip = (group, len, x) => {
    glowStrip(k, group, len, 0.05, 0.05, x, 5.86, 0.06, 0x5fb8cc, 0x3fd5ff);
    const washMat = new THREE.MeshBasicMaterial({ color: 0x3fd5ff, map: washTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const wash = plane(group, len, 1.6, washMat, x, 5.06, 0.02);
    wash.renderOrder = 2;
    wash.visible = false;
    k.onTheme((isDark) => {
      wash.visible = isDark;
      washMat.opacity = isDark ? 0.28 : 0.0;
    });
  };
  strip(backGroup, roomWidth - 0.4, 0.1);
  strip(leftGroup, roomDepth - 0.4, -0.1);

  // ── LEFT WALL BETWEEN THE WINDOWS: workstation, chair, foam above, portrait ──
  if (k.gap) {
    const { gA, gB, len } = k.gap;
    const dl = Math.min(2.4, len * 0.55);
    const dz = gA + 0.1 + dl / 2;
    const dx = L(dz);
    batch.frame(leftFrame);
    // Desk: white top on steel legs, a cable tray below
    batch.box(dl, 0.05, 0.8, oak, dx, 0.92, 0.48);
    for (const sx of [-dl / 2 + 0.06, dl / 2 - 0.06]) {
      batch.box(0.05, 0.9, 0.05, steel, sx + dx, 0.45, 0.16);
      batch.box(0.05, 0.9, 0.05, steel, sx + dx, 0.45, 0.8);
      batch.box(0.05, 0.05, 0.66, steel, sx + dx, 0.04, 0.48);
    }
    batch.box(dl - 0.3, 0.08, 0.16, steel, dx, 0.78, 0.18);
    glowStrip(k, leftGroup, dl - 0.2, 0.02, 0.02, dx, 0.88, 0.87, 0x5fb8cc, 0xd46bff);
    // Two monitors on arms, keyboard and mouse
    const mons = [
      [dx + 0.36, "mesh", -0.16],
      [dx - 0.36, "code", 0.16],
    ];
    for (const [mx, kind, turn] of mons) {
      batch.frame(leftFrame);
      batch.box(0.06, 0.3, 0.06, steel, mx, 1.1, 0.24);
      batch.box(0.3, 0.02, 0.2, steel, mx, 0.955, 0.26);
      const mf = leftFrame.clone().multiply(at(mx, 1.42, 0.3, turn));
      batch.frame(mf);
      batch.box(0.68, 0.42, 0.04, rubber, 0, 0, 0);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: T(drawMonitor(kind)) }));
      scr.applyMatrix4(at(mx, 1.42, 0.3, turn));
      scr.position.add(new THREE.Vector3(Math.sin(turn) * 0.021, 0, Math.cos(turn) * 0.021));
      markNoPixelEdge(scr);
      leftGroup.add(scr);
    }
    batch.frame(leftFrame);
    batch.box(0.5, 0.025, 0.16, slate, dx, 0.957, 0.62);
    batch.box(0.06, 0.025, 0.1, slate, dx - 0.4, 0.957, 0.64);
    batch.cyl(0.04, 0.035, 0.1, 8, white, dx + 0.62, 0.99, 0.6);
    // Tower PC under the desk with a glowing seam
    batch.box(0.24, 0.5, 0.5, rubber, dx + dl / 2 - 0.3, 0.27, 0.4);
    glowStrip(k, leftGroup, 0.012, 0.42, 0.02, dx + dl / 2 - 0.42, 0.29, 0.655, 0x9a7fd1, 0xd46bff);
    // Office chair, turned away from the desk
    batch.frame(at(-halfW + 1.45, 0, dz + 0.15, Math.PI / 2 + 0.9));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      batch.box(0.05, 0.04, 0.32, slate, Math.sin(a) * 0.16, 0.07, Math.cos(a) * 0.16, 0, a, 0);
      batch.cyl(0.035, 0.035, 0.04, 6, rubber, Math.sin(a) * 0.32, 0.03, Math.cos(a) * 0.32, 0, 0, Math.PI / 2);
    }
    batch.cyl(0.03, 0.03, 0.36, 6, steel, 0, 0.27, 0);
    batch.box(0.52, 0.08, 0.5, rubber, 0, 0.48, 0);
    batch.box(0.48, 0.62, 0.07, rubber, 0, 0.88, -0.26, -0.1, 0, 0);
    batch.box(0.4, 0.06, 0.04, lilac, 0, 1.08, -0.22, -0.1, 0, 0);
    floorBlob(-halfW + 0.55, dz, 1.0, dl + 0.3, 0.26);
    floorBlob(-halfW + 1.45, dz + 0.15, 0.9, 0.9, 0.22);
    // Foam above the desk
    batch.frame(leftFrame);
    const fcols = Math.max(1, Math.floor((dl - 0.1) / 0.5));
    foam(dx - (fcols * 0.5) / 2, 2.4, fcols, 2);
    // Neon sign above the foam, on a dark backing board
    batch.box(1.9, 0.66, 0.03, rubber, dx, 4.15, 0.03);
    const neonMat = new THREE.MeshBasicMaterial({ map: T(drawNeon()), transparent: true, depthWrite: false });
    plane(leftGroup, 1.8, 0.6, neonMat, dx, 4.15, 0.05);

    const rest = gB - (gA + 0.1 + dl);
    let outletZ = gA + dl + 0.4;
    if (rest >= 1.2) {
      const pz = gA + 0.1 + dl + Math.min(0.8, rest / 2);
      portrait(k, pz, pickAccent(k, "portrait", ["lovelace", "turing", "hopper"]), "black", 3.4);
      outletZ = pz;
    }
    if (rest >= 0.6) wasteBin(k, gB - 0.28);
    floorCable(k, outletZ);
  }

  // ── FRONT-RIGHT CORNER: the VR play area. A padded mat inside a glowing boundary, a headset on
  // a display head with its two controllers hung below, a base station on a tripod at the back
  // corner of the mat, a "VR" floor sign and a bean bag for whoever is waiting ──
  {
    const fx = halfW - 1.3;
    const fz = halfD - 1.3;
    const mx = fx - 0.35;
    const mz = fz - 0.3;
    const ms = 2.3;
    batch.frame(null);
    const matMat = toonMat(0xffffff, { map: T(drawPlayMat()) });
    batch.box(ms, 0.03, ms, matMat, mx, 0.015, mz);
    // Boundary light just inside the mat's edge (cyan, brighter at night)
    const edge = ms / 2 - 0.08;
    for (const [w, d, x, z] of [[ms - 0.16, 0.03, 0, -edge], [ms - 0.16, 0.03, 0, edge], [0.03, ms - 0.16, -edge, 0], [0.03, ms - 0.16, edge, 0]]) {
      glowStrip(k, root, w, 0.012, d, mx + x, 0.036, mz + z, 0x2fc4d6, 0x5ff0ff);
    }

    // Display stand: weighted base, pole, a pale head wearing the headset, facing the room
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    batch.frame(at(fx, 0.03, fz, Math.PI / 4).multiply(new THREE.Matrix4().makeScale(1.4, 1.4, 1.4)));
    batch.cyl(0.24, 0.28, 0.06, 16, rubber, 0, 0.03, 0);
    batch.cyl(0.035, 0.035, 0.9, 8, steel, 0, 0.5, 0);
    batch.cyl(0.07, 0.09, 0.14, 10, cream, 0, 1.0, 0);
    const hy = 1.2;
    batch.geo(new THREE.SphereGeometry(0.15, 14, 10), cream, 0, hy, 0, 0, 0, 0, 0.92, 1.12, 1.0);
    // Headset: white visor with a black face plate, a strap round the back and over the top
    batch.box(0.36, 0.21, 0.17, white, 0, hy + 0.03, 0.14);
    batch.box(0.32, 0.17, 0.012, rubber, 0, hy + 0.03, 0.228);
    for (const sx of [-0.09, 0.09]) batch.box(0.045, 0.045, 0.01, slate, sx, hy - 0.03, 0.235);
    const strap = new THREE.TorusGeometry(0.165, 0.028, 6, 18);
    strap.scale(1, 1, 1.1);
    batch.geo(strap, rubber, 0, hy + 0.03, -0.01, Math.PI / 2, 0, 0);
    batch.geo(new THREE.TorusGeometry(0.16, 0.022, 5, 14, Math.PI), rubber, 0, hy + 0.05, 0, 0, Math.PI / 2, 0);
    batch.box(0.02, 0.03, 0.06, coral, 0.18, hy + 0.08, 0.12);
    // Two controllers hung on hooks either side of the pole
    for (const sx of [-1, 1]) {
      rod(k, steel, V(0, 0.75, 0), V(sx * 0.16, 0.78, 0), 0.01, 4);
      batch.geo(new THREE.TorusGeometry(0.065, 0.014, 5, 12), rubber, sx * 0.2, 0.72, 0, 0, Math.PI / 2, 0);
      batch.box(0.06, 0.16, 0.06, rubber, sx * 0.2, 0.6, 0, 0.2 * sx, 0, 0);
      batch.box(0.03, 0.03, 0.01, sx > 0 ? coral : blue, sx * 0.2, 0.66, 0.035);
    }

    // Base station on a tripod at the back corner of the mat, aimed at the middle
    const bx = mx + ms / 2 - 0.25;
    const bz = mz - ms / 2 + 0.25;
    batch.frame(new THREE.Matrix4().makeTranslation(bx, 0, bz));
    const topY = 1.95;
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.3;
      rod(k, steel, V(Math.cos(ang) * 0.32, 0, Math.sin(ang) * 0.32), V(Math.cos(ang) * 0.04, topY - 0.25, Math.sin(ang) * 0.04), 0.014, 5);
    }
    batch.cyl(0.05, 0.05, 0.08, 8, rubber, 0, topY - 0.22, 0);
    rod(k, steel, V(0, topY - 0.22, 0), V(0, topY - 0.08, 0), 0.016, 5);
    batch.box(0.18, 0.16, 0.12, rubber, 0, topY, 0, -0.2, -Math.PI / 4, 0);
    batch.box(0.14, 0.11, 0.01, slate, -0.045, topY - 0.012, 0.045, -0.2, -Math.PI / 4, 0);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0x48e08a }));
    led.position.set(bx - 0.07, topY + 0.04, bz + 0.07);
    led.rotation.y = -Math.PI / 4;
    markNoPixelEdge(led);
    root.add(led);
    animators.push((t) => {
      led.visible = t % 1.6 < 1.2;
    });

    // A-frame floor sign at the mat's front edge
    batch.frame(at(mx - 0.75, 0, mz + ms / 2 + 0.25, 0.35));
    const signMat = toonMat(0xffffff, { map: T(drawZoneSign()) });
    batch.box(0.42, 0.62, 0.02, signMat, 0, 0.3, 0.1, -0.3, 0, 0);
    batch.box(0.42, 0.62, 0.02, yellowSign, 0, 0.3, -0.1, 0.3, 0, 0);
    floorBlob(mx - 0.75, mz + ms / 2 + 0.25, 0.55, 0.45, 0.2);

    // Bean bag beside the mat, toward the benches
    batch.frame(at(mx - ms / 2 - 0.55, 0, mz + 0.2, 0.4));
    // One squashed sack, its back pushed up where someone leaned on it, a dent in the seat
    batch.geo(new THREE.SphereGeometry(0.46, 16, 10), beanBag, 0, 0.26, 0, 0, 0, 0, 1.0, 0.56, 1.0);
    batch.geo(new THREE.SphereGeometry(0.36, 14, 10), beanBag, 0, 0.4, -0.2, -0.35, 0, 0, 1.15, 0.85, 0.62);
    batch.geo(new THREE.SphereGeometry(0.22, 10, 8), beanBagDark, 0.02, 0.43, 0.14, 0, 0, 0, 1.0, 0.3, 0.9);
    floorBlob(mx - ms / 2 - 0.55, mz + 0.2, 1.0, 1.0, 0.24);

    // A spare controller dropped on the mat
    batch.frame(null);
    batch.box(0.07, 0.05, 0.16, rubber, mx + 0.4, 0.055, mz + 0.55, 0, 0.8, 0);
    batch.geo(new THREE.TorusGeometry(0.06, 0.011, 5, 12), rubber, mx + 0.36, 0.09, mz + 0.5, 0.4, 0.8, 0);
    floorBlob(fx, fz, 0.8, 0.8, 0.22);
    floorBlob(bx, bz, 0.7, 0.7, 0.2);
  }

  // ── SPARE BENCH SLOTS: laptop with a wireframe, two controllers ──
  eachSpareSlot(k, () => {
    batch.box(0.52, 0.025, 0.36, rubber, 0, 0.012, 0.1);
    batch.box(0.46, 0.005, 0.2, scopeCase, 0, 0.027, 0.12);
    batch.box(0.52, 0.34, 0.02, rubber, 0, 0.18, -0.08, -0.2, 0, 0);
    for (const s of [-1, 1]) {
      batch.box(0.07, 0.05, 0.16, rubber, s * 0.45, 0.025, 0.14, 0, s * 0.4, 0);
      batch.geo(new THREE.TorusGeometry(0.07, 0.012, 5, 12), rubber, s * 0.45, 0.07, 0.06, 0.3, s * 0.4, 0);
    }
  });
  // Even slots: a headset put down between sessions, a can of something bright, sticky notes
  eachSpareSlot(
    k,
    (r) => {
      batch.box(0.32, 0.18, 0.18, white, -0.15, 0.09, 0.0, 0, 0.3, 0);
      batch.box(0.28, 0.14, 0.012, rubber, -0.12, 0.09, 0.09, 0, 0.3, 0);
      batch.geo(new THREE.TorusGeometry(0.15, 0.025, 6, 16), rubber, -0.2, 0.05, -0.12, Math.PI / 2, 0, 0);
      batch.cyl(0.045, 0.045, 0.16, 10, coral, 0.35, 0.08, -0.1);
      batch.cyl(0.045, 0.045, 0.16, 10, k.p.green, 0.48, 0.08, 0.06);
      for (const [x, z, m] of [[0.15, 0.4, yellow], [0.3, 0.45, lilac], [0.0, 0.48, blue]]) batch.box(0.12, 0.004, 0.12, m, x, 0.003, z, 0, r() - 0.5, 0);
    },
    "even",
  );
  k.benches.forEach((tb, idx) => {
    if (tb.clutterLocalX === null || idx % 2 === 0) return;
    // Laptop screens (same random turn as eachSpareSlot uses)
    const r = rng(7 + idx * 13);
    const rot = (r() - 0.5) * 0.5;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.29), new THREE.MeshBasicMaterial({ map: T(drawLaptopScreen()) }));
    const m = at(tb.x + tb.clutterLocalX, tb.topY, tb.z + 0.05, rot).multiply(
      new THREE.Matrix4().compose(new THREE.Vector3(0, 0.18, -0.068), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0)), new THREE.Vector3(1, 1, 1)),
    );
    scr.applyMatrix4(m);
    markNoPixelEdge(scr);
    root.add(scr);
  });
}
