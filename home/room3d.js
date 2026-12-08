// Labs · home/room3d.js
// Builds the stylized cel/shell-shaded 3D cutaway room shell: floor, back & left walls, recessed
// day/night windows (parallax view, light shafts, real openings that cast sun patches), contact
// shading, the board on the back wall, the clock, overhead pendant lamps, island workbenches with
// bilingual zone signs, stools, tabletop clutter and dust motes. Colours, floor, board, clock,
// window dressing and lighting come from the room's theme (themes.js); the furniture and
// decoration come from decor3d.js and its theme kits.

import {
  toonMat,
  addShell,
  addCreases,
  roomShellMat,
  detailShellMat,
  roomCreaseMat,
  setCelTheme,
} from "./cel.js";
import {
  createStackedBenchClutter,
} from "./spritestack.js";
import {
  makeWindowLayers,
  disposeWindowLayers,
  createWindowViewMaterial,
  setWindowViewLayers,
} from "./windowview.js";
import { buildDecor } from "./decor3d.js";
import { createPlant } from "./plants.js";
import { drawMathBlackboard, drawXRWhiteboard } from "./boards.js";
import { getTheme, tv } from "./themes.js";

// Sun / moon direction (key light from (-10, 18, 12) toward the origin). Window light shafts are
// cast along it so they line up with the window patches the shadow map draws on the floor.
const KEY_POS = new THREE.Vector3(-10, 18, 12);
const SUN_DIR = KEY_POS.clone().negate().normalize();

/**
 * Banded (pixel-stepped) alpha gradient textures for ambient-occlusion decals.
 * "linear": opaque at v = 0 fading to clear at v = 1. "blob": rounded-rectangle falloff.
 */
function makeAOTexture(kind) {
  const c = document.createElement("canvas");
  const steps = [1, 0.62, 0.34, 0.14, 0];
  if (kind === "linear") {
    c.width = 1;
    c.height = 20;
    const ctx = c.getContext("2d");
    for (let y = 0; y < 20; y++) {
      // Canvas row 0 is the top (uv v = 1); keep it clear and darken toward the bottom (v = 0).
      const a = steps[Math.min(steps.length - 1, Math.floor(((19 - y) / 20) * steps.length))];
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(0, y, 1, 1);
    }
  } else {
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext("2d");
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const dx = Math.max(0, Math.abs(x - 15.5) - 9) / 6.5;
        const dy = Math.max(0, Math.abs(y - 15.5) - 9) / 6.5;
        const d = Math.min(1, Math.hypot(dx, dy));
        const a = steps[Math.min(steps.length - 1, Math.floor(d * steps.length))];
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

function makeShaftAlphaTexture() {
  // alphaMap reads the green channel: bright at the window (v = 0), fading toward the floor.
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 16;
  const ctx = c.getContext("2d");
  for (let y = 0; y < 16; y++) {
    const v = 1 - y / 15; // canvas top = uv v 1 = floor end
    const g = Math.round(255 * Math.pow(1 - v, 1.4) * (y > 0 ? 1 : 0.6));
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, y, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Translucent prism of light from a window opening (corners on the inner wall face) down to the
 * floor along SUN_DIR. uv.y runs 0 at the window to 1 at the floor for the fade.
 */
function makeShaftGeometry(corners) {
  const pos = [];
  const uv = [];
  const floor = corners.map((p) => {
    const s = p.y / -SUN_DIR.y;
    return p.clone().addScaledVector(SUN_DIR, s);
  });
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const quad = [corners[i], corners[j], floor[j], floor[i]];
    const quv = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(quad[k].x, quad[k].y, quad[k].z);
      uv.push(quv[k][0], quv[k][1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return { geometry: g, floor };
}

function mat(color, opts = {}) {
  return toonMat(color, opts);
}

function outline(mesh, deg = 24, shelled = false) {
  if (shelled && (!mesh.material || !mesh.material.transparent)) {
    addShell(mesh, roomShellMat);
  }
  addCreases(mesh, roomCreaseMat, deg);
  return mesh;
}

function box(parent, w, h, d, m, x = 0, y = 0, z = 0, edged = true, shelled = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (edged) outline(mesh, 24, shelled);
  else if (shelled) addShell(mesh, roomShellMat);
  parent.add(mesh);
  return mesh;
}

function makeFloorTexture(dark, kind = "grid") {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  let seed = 17;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  if (kind === "planks") {
    // Floorboards: 8 rows a tile, staggered joints, a little grain
    const tones = dark ? ["#3a2a1f", "#35261c", "#402e22", "#332419"] : ["#c99c6e", "#c29466", "#cfa476", "#bb8d60"];
    for (let row = 0; row < 8; row++) {
      let x = -Math.floor(rnd() * 40);
      while (x < 64) {
        const len = 28 + Math.floor(rnd() * 30);
        ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
        ctx.fillRect(x, row * 8, len, 8);
        ctx.fillStyle = dark ? "rgba(0,0,0,0.35)" : "rgba(90,55,25,0.35)";
        ctx.fillRect(x + len - 1, row * 8, 1, 8);
        ctx.fillStyle = dark ? "rgba(255,220,180,0.05)" : "rgba(90,55,25,0.12)";
        for (let g = 0; g < 3; g++) ctx.fillRect(x + Math.floor(rnd() * len), row * 8 + 2 + Math.floor(rnd() * 4), 4 + Math.floor(rnd() * 6), 1);
        x += len;
      }
      ctx.fillStyle = dark ? "rgba(0,0,0,0.4)" : "rgba(90,55,25,0.4)";
      ctx.fillRect(0, row * 8 + 7, 64, 1);
    }
  } else if (kind === "checker") {
    // Linoleum squares in two soft tones, a faint mottle, hairline joints
    const tones = dark ? ["#1d2723", "#24302a"] : ["#e7ebe2", "#c4d3c6"];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      ctx.fillStyle = tones[(x + y) % 2];
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = dark ? "rgba(255,255,255,0.025)" : "rgba(40,60,50,0.045)";
      ctx.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1 + Math.floor(rnd() * 2), 1);
    }
    ctx.fillStyle = dark ? "rgba(0,0,0,0.22)" : "rgba(40,60,50,0.1)";
    for (const i of [0, 32]) {
      ctx.fillRect(0, i, 64, 1);
      ctx.fillRect(i, 0, 1, 64);
    }
  } else if (kind === "parquet") {
    // Basket-weave parquet: squares of four strips, turning by a quarter from square to square
    const tones = dark ? ["#3b2a1e", "#36271b", "#402d20", "#33241a"] : ["#bf8b57", "#c6925e", "#b7834f", "#c99862"];
    for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
      const across = (bx + by) % 2 === 0;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
        if (across) ctx.fillRect(bx * 32, by * 32 + i * 8, 32, 8);
        else ctx.fillRect(bx * 32 + i * 8, by * 32, 8, 32);
        ctx.fillStyle = dark ? "rgba(255,220,180,0.04)" : "rgba(90,55,25,0.1)";
        for (let g = 0; g < 2; g++) {
          const o = 2 + Math.floor(rnd() * 24);
          if (across) ctx.fillRect(bx * 32 + o, by * 32 + i * 8 + 2 + Math.floor(rnd() * 4), 5, 1);
          else ctx.fillRect(bx * 32 + i * 8 + 2 + Math.floor(rnd() * 4), by * 32 + o, 1, 5);
        }
        ctx.fillStyle = dark ? "rgba(0,0,0,0.3)" : "rgba(80,45,20,0.25)";
        if (across) ctx.fillRect(bx * 32, by * 32 + i * 8 + 7, 32, 1);
        else ctx.fillRect(bx * 32 + i * 8 + 7, by * 32, 1, 32);
      }
    }
    ctx.fillStyle = dark ? "rgba(0,0,0,0.4)" : "rgba(80,45,20,0.38)";
    for (const i of [0, 32]) {
      ctx.fillRect(0, i, 64, 1);
      ctx.fillRect(i, 0, 1, 64);
    }
  } else if (kind === "tiles") {
    // Quarry tiles: warm terracotta in slightly different fires, grey grout
    ctx.fillStyle = dark ? "#1d1a17" : "#a39a8f";
    ctx.fillRect(0, 0, 64, 64);
    const tones = dark ? ["#3a2a22", "#3f2e27", "#35271f", "#3c2b21"] : ["#cc8f6b", "#d29a75", "#c4876a", "#cf946c"];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      ctx.fillStyle = tones[(x + 2 * y) % tones.length];
      ctx.fillRect(x * 32 + 1, y * 32 + 1, 31, 31);
      ctx.fillStyle = dark ? "rgba(255,200,160,0.04)" : "rgba(255,240,220,0.18)";
      ctx.fillRect(x * 32 + 3, y * 32 + 3, 12, 2);
    }
  } else if (kind === "rubber") {
    // Studio rubber tiles with raised studs
    ctx.fillStyle = dark ? "#12161c" : "#454e5a";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = dark ? "#181d24" : "#4d5764";
    for (let y = 2; y < 64; y += 6) for (let x = (y / 6) % 2 ? 2 : 5; x < 64; x += 6) ctx.fillRect(x, y, 2, 2);
    ctx.fillStyle = dark ? "#0a0d11" : "#363e48";
    ctx.fillRect(0, 0, 64, 1);
    ctx.fillRect(0, 0, 1, 64);
    ctx.fillRect(0, 32, 64, 1);
    ctx.fillRect(32, 0, 1, 64);
  } else if (kind === "concrete") {
    // Sealed concrete: speckle, a faint stain, saw-cut joints
    ctx.fillStyle = dark ? "#23221f" : "#bdb8af";
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = rnd() > 0.5 ? (dark ? "#2a2926" : "#c6c1b8") : dark ? "#1d1c1a" : "#b0aba2";
      ctx.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1);
    }
    ctx.fillStyle = dark ? "rgba(0,0,0,0.12)" : "rgba(90,80,60,0.08)";
    ctx.fillRect(36, 40, 14, 9);
    ctx.fillRect(40, 38, 7, 14);
    ctx.fillStyle = dark ? "#171614" : "#9d988f";
    ctx.fillRect(0, 0, 64, 1);
    ctx.fillRect(0, 0, 1, 64);
  } else {
    // Harmonized with Matephis kit graph-paper drafting surface (DESIGN.md §3)
    ctx.fillStyle = dark ? "#16212c" : "#dde4eb";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = dark ? "#1a2733" : "#d4dde6";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillRect(32, 32, 32, 32);
    ctx.fillStyle = dark ? "rgba(201,211,221,0.1)" : "rgba(20,32,43,0.14)";
    ctx.fillRect(0, 0, 64, 1);
    ctx.fillRect(0, 0, 1, 64);
    ctx.fillRect(0, 32, 64, 1);
    ctx.fillRect(32, 0, 1, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 10);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function boardTexture(c) {
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function makeWhiteboardTexture(theme) {
  // XR: sketches of a headset, a frame budget and a render loop (boards.js). Otherwise a plan for
  // the room in marker: boxes, arrows, a checklist and sticky notes
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 210;
  const ctx = c.getContext("2d");
  if (theme === "xr") {
    drawXRWhiteboard(ctx, 512, 210);
    return boardTexture(c);
  }
  ctx.fillStyle = "#f6f8f8";
  ctx.fillRect(0, 0, 512, 210);
  ctx.fillStyle = "rgba(160,175,185,0.18)";
  ctx.fillRect(300, 20, 160, 60);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#2a5ea8";
  for (const [x, y] of [[30, 40], [30, 120], [170, 80]]) ctx.strokeRect(x, y, 100, 50);
  ctx.beginPath();
  ctx.moveTo(130, 65);
  ctx.lineTo(170, 100);
  ctx.moveTo(130, 145);
  ctx.lineTo(170, 115);
  ctx.moveTo(270, 105);
  ctx.lineTo(320, 105);
  ctx.lineTo(310, 97);
  ctx.moveTo(320, 105);
  ctx.lineTo(310, 113);
  ctx.stroke();
  ctx.fillStyle = "#2a5ea8";
  for (const [x, y, w] of [[42, 60, 70], [42, 72, 50], [42, 140, 60], [182, 100, 76], [182, 112, 44]]) ctx.fillRect(x, y, w, 4);
  ctx.strokeStyle = "#d24a3a";
  ctx.beginPath();
  ctx.arc(380, 110, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#1f8a4c";
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(340, 160 + i * 12 - 30, 8, 8);
    ctx.fillRect(354, 162 + i * 12 - 30, 40 + ((i * 37) % 30), 4);
  }
  for (const [x, y, col, r] of [[420, 24, "#ffe26a", 0.05], [452, 60, "#ff9fb2", -0.06], [418, 150, "#9fd4ff", 0.03], [460, 150, "#ffe26a", -0.04]]) {
    ctx.save();
    ctx.translate(x + 22, y + 22);
    ctx.rotate(r);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(-20, -18, 44, 44);
    ctx.fillStyle = col;
    ctx.fillRect(-22, -22, 44, 44);
    ctx.fillStyle = "rgba(40,40,40,0.55)";
    ctx.fillRect(-16, -12, 30, 3);
    ctx.fillRect(-16, -4, 22, 3);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function makeChalkboardTexture(theme = "physics") {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 420;
  const ctx = c.getContext("2d");
  ctx.fillStyle = theme === "xr" ? "#18283b" : "#233936";
  ctx.fillRect(0, 0, 1024, 420);

  ctx.fillStyle = "rgba(235,245,240,0.04)";
  ctx.fillRect(26, 22, 972, 376);
  ctx.strokeStyle = "rgba(235,245,240,0.22)";
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 984, 380);

  ctx.fillStyle = "rgba(238,246,242,0.85)";
  ctx.font = "bold 36px 'Space Mono', monospace";

  if (theme === "math") {
    drawMathBlackboard(ctx, 1024, 420);
  } else if (theme === "xr") {
    ctx.fillText("g ∘ f : X → Z", 60, 112);
    ctx.fillText("F(ω) = ∫ f(t)e^(-iωt)dt", 60, 202);
    ctx.fillText("x²/a² + y²/b² = z", 60, 294);
    ctx.fillText("WebXR · 3D", 60, 362);

    // Wireframe quadric + axes
    ctx.strokeStyle = "rgba(140,203,235,0.85)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(790, 140, 95, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(790, 290, 95, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#ffd23f";
    ctx.beginPath();
    ctx.moveTo(695, 140);
    ctx.lineTo(885, 290);
    ctx.moveTo(885, 140);
    ctx.lineTo(695, 290);
    ctx.stroke();
  } else {
    ctx.fillText("F = m · a", 64, 110);
    ctx.fillText("Δp = ∫ F(t) dt", 64, 195);
    ctx.fillText("T = 2π √(L / g)", 64, 280);
    ctx.fillText("p₁ + p₂ = const", 64, 355);
    ctx.fillText("x(t) = x₀ + v₀t + ½at²", 530, 355);

    ctx.strokeStyle = "rgba(238,246,242,0.68)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(410, 275);
    ctx.lineTo(660, 275);
    ctx.moveTo(430, 295);
    ctx.lineTo(430, 130);
    ctx.stroke();

    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = 430 + i * 5.4;
      const y = 220 - Math.sin(i * 0.35) * 44;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(140,203,235,0.8)";
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.ellipse(830, 220, 110, 56, -0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.arc(800, 224, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function makeBenchSignTexture(code, title) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f7f9fb";
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = "#14202b";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 88);
  // Left dark code badge
  ctx.fillStyle = "#14202b";
  ctx.fillRect(8, 8, 92, 80);
  ctx.fillStyle = "#f7f9fb";
  ctx.font = "bold 40px 'Space Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(code, 54, 50);
  // Bench title
  ctx.fillStyle = "#14202b";
  ctx.font = "bold 26px 'Space Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText(title.toUpperCase(), 118, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/** Plate over the door to the next room: an arrow and the room's number (its name is an HTML pin). */
function makeDoorSignTexture(code) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = "#f7f9fb";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = "bold 34px 'Space Mono', monospace";
  ctx.fillText(`→ ${code}`, 64, 26);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/** Wall of the next room seen through the door: paint over panelling, a dado rail, a skirting. */
function makeGlimpseWallTexture(wall, wainscot, trim) {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 64;
  const ctx = c.getContext("2d");
  const hex = (v) => `#${v.toString(16).padStart(6, "0")}`;
  ctx.fillStyle = hex(wall);
  ctx.fillRect(0, 0, 8, 64);
  ctx.fillStyle = hex(wainscot);
  ctx.fillRect(0, 33, 8, 31);
  ctx.fillStyle = hex(trim);
  ctx.fillRect(0, 32, 8, 2);
  ctx.fillRect(0, 61, 8, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/**
 * Build a wooden lab stool tucked near a workbench.
 */
function buildStool(parent, x, z, woodMat, metalMat, turn = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 16), woodMat);
  seat.position.y = 0.62;
  seat.castShadow = true;
  seat.receiveShadow = true;
  outline(seat, 30, true);
  g.add(seat);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 8), metalMat);
    leg.position.set(Math.cos(a) * 0.2, 0.31, Math.sin(a) * 0.2);
    leg.rotation.z = Math.cos(a) * 0.1;
    leg.rotation.x = -Math.sin(a) * 0.1;
    leg.castShadow = true;
    g.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.015, 6, 16), metalMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.22;
  g.add(ring);
  parent.add(g);
}

/**
 * Sprite-stacked non-clickable tabletop clutter placed on spare bench slots (1 draw call + tiny steam pixels).
 */
function buildTableClutter(parent, x, y, z, variant) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stack = createStackedBenchClutter();
  stack.rotation.y = variant % 2 === 0 ? 0.12 : -0.18;
  g.add(stack);

  // Subtle floating pixel steam cubes rising above the stacked coffee mug
  const steamCubes = [];
  for (let i = 0; i < 2; i++) {
    const puff = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.055, 0.055),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    puff.position.set(-0.22, 0.42 + i * 0.12, 0.12);
    puff.userData.noPixelEdge = true;
    g.add(puff);
    steamCubes.push({ mesh: puff, phase: i * 0.5 });
  }

  parent.add(g);
  return (t) => {
    for (const s of steamCubes) {
      const u = (t * 0.45 + s.phase) % 1;
      s.mesh.position.y = 0.36 + u * 0.28;
      s.mesh.material.opacity = Math.sin(u * Math.PI) * 0.5;
    }
  };
}

/**
 * Build the complete 3D cutaway laboratory environment around the dynamic layout.
 */
export function buildLabRoom3D(scene, layout, lang) {
  const root = new THREE.Group();
  scene.add(root);

  const { roomWidth, roomDepth, benches } = layout;
  const roomTheme = layout.room?.theme || "physics";
  const TH = getTheme(roomTheme, layout.room?.variant || 0);
  const halfW = roomWidth / 2;
  const halfD = roomDepth / 2;
  const wallH = 6.2;

  const animUpdaters = [];
  const signMeshes = [];
  const lampLights = [];
  const lampCones = [];
  const lampBulbs = [];
  const shaftVolumes = [];

  // Shared architectural materials updated live on theme toggle
  const floorMat = mat(0xffffff, { roughness: 0.9 });
  const wallMat = mat(0xe3eaf0, { roughness: 0.92 });
  const wainscotMat = mat(0xcfd9e3, { roughness: 0.88 });
  const trimMat = mat(0xb8c5d2, { roughness: 0.82 });
  const slabMat = mat(0x9fb0bf, { roughness: 0.9 });
  const oakMat = mat(0xd8b68a, { roughness: 0.78 });
  const steelMat = mat(0x3a4958, { roughness: 0.52, metalness: 0.35 });
  const drawerMat = mat(0xc5d0db, { roughness: 0.82 });
  const brassMat = mat(0xd4a94e, { roughness: 0.4, metalness: 0.5 });
  const sashMat = mat(0xf2f5f7);
  const blindMat = mat(0xeadfc8);
  const curtainMat = mat(0x4f7a5a, { roughness: 0.95 });
  const shadeMat = mat(0x3a4958, { roughness: 0.5, metalness: 0.3 });
  const aoMats = [];
  const aoLinearTex = makeAOTexture("linear");
  const aoBlobTex = makeAOTexture("blob");
  const shaftAlphaTex = makeShaftAlphaTexture();
  const windowViewMats = [];
  const shaftMats = [];

  /** Flat ambient-occlusion decal (no outlines, never writes depth). */
  function aoDecal(w, h, tex, opacity, place) {
    const m = new THREE.MeshBasicMaterial({
      color: 0x0a141e,
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    m.userData.baseOpacity = opacity;
    aoMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.userData.noPixelEdge = true;
    mesh.renderOrder = -1;
    place(mesh);
    root.add(mesh);
    return mesh;
  }

  // ── FLOOR SLAB ──
  const floorSlab = box(root, roomWidth + 0.8, 0.4, roomDepth + 0.8, slabMat, 0, -0.2, 0, true);
  floorSlab.castShadow = false;
  const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(roomWidth, roomDepth), floorMat);
  floorTop.rotation.x = -Math.PI / 2;
  floorTop.position.y = 0.005;
  floorTop.receiveShadow = true;
  root.add(floorTop);

  // ── BACK WALL (Z = -halfD) & LEFT WALL (X = -halfW) ──
  const wallThick = 0.4;
  // Doorway at the right end of the back wall, to the next room of the tour (layout.door)
  const door = layout.door || null;
  const doorW = 1.2;
  const doorH = 2.6;
  const doorX = halfW - 0.95;
  const dx0 = doorX - doorW / 2;
  const dx1 = doorX + doorW / 2;
  if (door) {
    const bz = -halfD - wallThick / 2;
    const xl = -halfW - wallThick;
    const xr = halfW + wallThick;
    box(root, dx0 - xl, wallH, wallThick, wallMat, (xl + dx0) / 2, wallH / 2, bz);
    box(root, xr - dx1, wallH, wallThick, wallMat, (dx1 + xr) / 2, wallH / 2, bz);
    box(root, doorW, wallH - doorH, wallThick, wallMat, doorX, (doorH + wallH) / 2, bz);
  } else {
    box(root, roomWidth + wallThick * 2, wallH, wallThick, wallMat, 0, wallH / 2, -halfD - wallThick / 2);
  }

  // Left wall is built in segments around real window openings, so the key light pours through
  // them: the shadow map then paints window-and-mullion light patches on the floor by itself.
  const winW = 2.6;
  const winH = 2.9;
  const winY = 3.65;
  const winCount = Math.max(2, Math.floor(roomDepth / 5.5));
  const winZs = [];
  for (let i = 0; i < winCount; i++) {
    winZs.push(-halfD + 3.2 + (i * (roomDepth - 6.4)) / Math.max(1, winCount - 1));
  }
  {
    const lx = -halfW - wallThick / 2;
    const zEnd = halfD + wallThick / 2;
    const yLo = winY - winH / 2;
    const yHi = winY + winH / 2;
    let zc = -halfD - wallThick / 2;
    const seg = (z0, z1, y0, y1) => {
      if (z1 - z0 < 0.001 || y1 - y0 < 0.001) return;
      box(root, wallThick, y1 - y0, z1 - z0, wallMat, lx, (y0 + y1) / 2, (z0 + z1) / 2);
    };
    for (const wz of winZs) {
      const a = wz - winW / 2;
      const b = wz + winW / 2;
      seg(zc, a, 0, wallH);
      seg(a, b, 0, yLo);
      seg(a, b, yHi, wallH);
      zc = b;
    }
    seg(zc, zEnd, 0, wallH);
  }

  // Outside faces of the back and left walls: one flat, unlit colour (no light, no shadows, no
  // window holes), so the room seen from behind is a plain box
  const outsideMat = new THREE.MeshBasicMaterial({ color: 0xcfd6dd });
  {
    const backSkin = new THREE.Mesh(new THREE.PlaneGeometry(roomWidth + wallThick * 2, wallH), outsideMat);
    backSkin.rotation.y = Math.PI;
    backSkin.position.set(0, wallH / 2, -halfD - wallThick - 0.003);
    root.add(backSkin);
    // The left wall runs from the back wall's outer face to half a wall past the front edge
    const leftSkin = new THREE.Mesh(new THREE.PlaneGeometry(roomDepth + wallThick * 1.5, wallH), outsideMat);
    leftSkin.rotation.y = -Math.PI / 2;
    leftSkin.position.set(-halfW - wallThick - 0.003, wallH / 2, -wallThick / 4);
    root.add(leftSkin);
  }

  // Wainscoting + dado rail + baseboard on back & left walls
  if (door) {
    // Only left of the door: the short stub at the cut-away edge would read as a pipe
    box(root, dx0 + halfW, 1.55, 0.08, wainscotMat, (dx0 - halfW) / 2, 0.775, -halfD + 0.04, false);
    box(root, dx0 + halfW, 0.1, 0.14, trimMat, (dx0 - halfW) / 2, 1.58, -halfD + 0.07);
    box(root, halfW - dx1, 0.16, 0.06, trimMat, (dx1 + halfW) / 2, 0.08, -halfD + 0.03, false);
  } else {
    box(root, roomWidth, 1.55, 0.08, wainscotMat, 0, 0.775, -halfD + 0.04, false);
    box(root, roomWidth, 0.1, 0.14, trimMat, 0, 1.58, -halfD + 0.07);
  }
  box(root, 0.08, 1.55, roomDepth, wainscotMat, -halfW + 0.04, 0.775, 0, false);
  box(root, 0.14, 0.1, roomDepth, trimMat, -halfW + 0.07, 1.58, 0);

  // ── BOARD ON THE BACK WALL: chalkboard, projection screen (XR) or whiteboard (workshop) ──
  // A little narrower in a small room with a door, to leave the cabinet its place
  const boardW = Math.min(7.2, Math.max(5.2, roomWidth * 0.44)) - (door && roomWidth <= 17 ? 0.5 : 0);
  const boardH = 2.9;
  let chalkTex;
  if (TH.board === "screen") {
    chalkTex = makeChalkboardTexture("xr");
    box(root, boardW + 0.22, boardH + 0.22, 0.12, mat(0x1b1f25), 0, 3.65, -halfD + 0.08);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), new THREE.MeshBasicMaterial({ map: chalkTex }));
    screen.position.set(0, 3.65, -halfD + 0.145);
    screen.userData.noPixelEdge = true;
    root.add(screen);
    // Sound bar under the screen
    box(root, boardW * 0.5, 0.16, 0.16, mat(0x1b1f25), 0, 2.0, -halfD + 0.12);
  } else if (TH.board === "whiteboard") {
    chalkTex = makeWhiteboardTexture(roomTheme);
    box(root, boardW + 0.16, boardH + 0.16, 0.1, trimMat, 0, 3.65, -halfD + 0.07);
    const wb = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), toonMat(0xffffff, { map: chalkTex }));
    wb.position.set(0, 3.65, -halfD + 0.125);
    root.add(wb);
    // Aluminium tray with markers and an eraser
    box(root, boardW * 0.6, 0.06, 0.16, trimMat, 0, 2.14, -halfD + 0.16);
    box(root, 0.24, 0.07, 0.1, mat(0x2f3840), -boardW * 0.2, 2.21, -halfD + 0.18);
    for (const [dx, col] of [[0.1, 0x2a5ea8], [0.2, 0xd24a3a], [0.3, 0x1f8a4c]]) {
      const mk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), mat(col));
      mk.rotation.z = Math.PI / 2;
      mk.position.set(dx, 2.2, -halfD + 0.18);
      root.add(mk);
    }
  } else {
    chalkTex = makeChalkboardTexture(roomTheme);
    box(root, boardW + 0.3, boardH + 0.3, 0.16, oakMat, 0, 3.65, -halfD + 0.1);
    const chalkMesh = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), toonMat(0xffffff, { map: chalkTex }));
    chalkMesh.position.set(0, 3.65, -halfD + 0.19);
    root.add(chalkMesh);
    // Chalk tray + eraser + chalk sticks
    box(root, boardW + 0.5, 0.12, 0.28, oakMat, 0, 2.08, -halfD + 0.22);
    box(root, 0.36, 0.1, 0.14, mat(0xc46b54), -boardW * 0.24, 2.19, -halfD + 0.24);
    box(root, 0.22, 0.04, 0.04, mat(0xf4f8f6), -boardW * 0.14, 2.16, -halfD + 0.24, false);
  }

  // ── TICKING 3D WALL CLOCK ON BACK WALL ──
  // Free stretch of back wall right of the chalkboard (cabinet, pegboard and clock share it)
  const backFree = {
    x0: boardW / 2 + 0.5,
    x1: roomWidth > 17 ? halfW - 3.6 - 1.35 - 0.2 : door ? dx0 - 0.25 : halfW - 0.25,
  };

  // ── THE DOOR: architrave, the leaf swung open into the room, a glimpse of the next room's
  // paint and floor through the opening, and a sign with its name. A tap on it walks there. ──
  let doorSignMat = null;
  let doorHit = null;
  const glimpseWallMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const glimpseFloorMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const glimpseCeilMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x1a1f26 });
  const doorMat = mat(0x9aa8b6, { roughness: 0.8 });
  const doorFillMat = new THREE.MeshBasicMaterial();
  let glimpse = null;
  let doorFill = null;
  const glimpseW = doorW + 1.8;
  const glimpseD = 1.4;
  if (door) {
    const fz = -halfD + 0.04;
    box(root, 0.12, doorH + 0.06, 0.1, trimMat, dx0 - 0.06, (doorH + 0.06) / 2, fz);
    box(root, 0.12, doorH + 0.06, 0.1, trimMat, dx1 + 0.06, (doorH + 0.06) / 2, fz);
    box(root, doorW + 0.36, 0.14, 0.12, trimMat, doorX, doorH + 0.07, fz);
    box(root, doorW, 0.03, wallThick + 0.02, trimMat, doorX, 0.015, -halfD - wallThick / 2, false);

    // Leaf hinged on the left jamb and opened short of square: leaning toward the viewer (who looks
    // from +x, +z), it never hides the opening nor what stands to the left of the door
    const leaf = new THREE.Group();
    leaf.position.set(dx0 + 0.04, 0, -halfD + 0.06);
    leaf.rotation.y = -1.12;
    root.add(leaf);
    const lw = doorW - 0.06;
    const lh = doorH - 0.04;
    box(leaf, lw, lh, 0.05, doorMat, lw / 2, lh / 2 + 0.02, -0.025);
    box(leaf, 0.34, 0.74, 0.06, mat(0xbcd3e2, { roughness: 0.2 }), lw / 2, 1.82, -0.025, false);
    box(leaf, lw - 0.32, 0.78, 0.062, trimMat, lw / 2, 0.62, -0.025, false);
    box(leaf, lw - 0.06, 0.16, 0.058, steelMat, lw / 2, 0.11, -0.025, false);
    for (const sz of [-1, 1]) {
      box(leaf, 0.05, 0.05, 0.05, brassMat, lw - 0.1, 1.05, -0.025 + sz * 0.05, false);
      box(leaf, 0.16, 0.03, 0.03, brassMat, lw - 0.16, 1.05, -0.025 + sz * 0.075, false);
    }
    for (const hy of [0.35, lh - 0.3]) box(leaf, 0.03, 0.12, 0.07, brassMat, 0.0, hy, -0.025, false);

    // The next room: an inside-out box behind the opening, in that room's colours. Its right side
    // runs back at 45°, along the iso line of sight: everything seen through the door lies left of
    // it, and nothing pokes out past the cut-away end of the back wall.
    const gx = dx1 + 0.05 - glimpseW / 2;
    const gz = -halfD - wallThick - glimpseD / 2;
    const gGeo = new THREE.BoxGeometry(glimpseW, 3.4, glimpseD);
    const pos = gGeo.attributes.position;
    const uv = gGeo.attributes.uv;
    const nrm = gGeo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getX(i) > 0 && pos.getZ(i) < 0) pos.setX(i, pos.getX(i) - glimpseD);
      // Floor and ceiling take their texture from the plan position, so the cut does not shear it
      if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, (pos.getX(i) + glimpseW / 2) / glimpseW, (pos.getZ(i) + glimpseD / 2) / glimpseD);
    }
    glimpse = new THREE.Mesh(gGeo, [glimpseWallMat, glimpseWallMat, glimpseCeilMat, glimpseFloorMat, glimpseWallMat, glimpseWallMat]);
    glimpse.position.set(gx, 1.7 - 0.001, gz);
    root.add(glimpse);
    // From viewpoints where the glimpse would show outside the room (setView), the doorway is
    // closed off instead by a flat dim panel in the next room's colour
    doorFill = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), doorFillMat);
    doorFill.position.set(doorX, doorH / 2, -halfD - wallThick + 0.02);
    doorFill.visible = false;
    root.add(doorFill);

    // Name plate over the door
    doorSignMat = new THREE.MeshBasicMaterial({ map: makeDoorSignTexture(door.code || "") });
    box(root, 0.98, 0.4, 0.04, mat(0x14202b), doorX, doorH + 0.42, -halfD + 0.03, true);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.345), doorSignMat);
    plate.position.set(doorX, doorH + 0.42, -halfD + 0.055);
    plate.userData.noPixelEdge = true;
    root.add(plate);

    doorHit = new THREE.Mesh(new THREE.PlaneGeometry(doorW + 1.2, doorH + 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    doorHit.position.set(doorX - 0.3, (doorH + 0.8) / 2, -halfD + 0.5);
    doorHit.userData = { slug: `room:${door.id}` };
    root.add(doorHit);
  }
  const clockGrp = new THREE.Group();
  clockGrp.position.set((backFree.x0 + backFree.x1) / 2, 4.7, -halfD + 0.14);
  root.add(clockGrp);
  let clockTex = null;
  if (TH.clock === "digital") {
    // LED clock showing the real time
    const cc = document.createElement("canvas");
    cc.width = 48;
    cc.height = 16;
    const cctx = cc.getContext("2d");
    clockTex = new THREE.CanvasTexture(cc);
    clockTex.minFilter = THREE.NearestFilter;
    clockTex.magFilter = THREE.NearestFilter;
    clockTex.generateMipmaps = false;
    const body = box(clockGrp, 1.3, 0.5, 0.1, mat(0x1b1f25), 0, 0, -0.02);
    body.castShadow = false;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.38), new THREE.MeshBasicMaterial({ map: clockTex }));
    face.position.z = 0.035;
    face.userData.noPixelEdge = true;
    clockGrp.add(face);
    let shown = "";
    const DIG = ["1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011"];
    const seg = (x, d) => {
      const on = DIG[d];
      const r = (i, rx, ry, w, h) => {
        cctx.fillStyle = on[i] === "1" ? "#ff5a4a" : "#3a1814";
        cctx.fillRect(x + rx, ry, w, h);
      };
      r(0, 1, 2, 5, 1);
      r(1, 0, 3, 1, 4);
      r(2, 6, 3, 1, 4);
      r(3, 1, 7, 5, 1);
      r(4, 0, 8, 1, 4);
      r(5, 6, 8, 1, 4);
      r(6, 1, 12, 5, 1);
    };
    animUpdaters.push((t) => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const blink = Math.floor(t * 2) % 2 === 0;
      const key = hh + mm + blink;
      if (key === shown) return;
      shown = key;
      cctx.fillStyle = "#0d0f12";
      cctx.fillRect(0, 0, 48, 16);
      [hh[0], hh[1], mm[0], mm[1]].forEach((ch, i) => seg(4 + i * 9 + (i > 1 ? 4 : 0), +ch));
      cctx.fillStyle = blink ? "#ff5a4a" : "#3a1814";
      cctx.fillRect(23, 5, 1, 1);
      cctx.fillRect(23, 10, 1, 1);
      clockTex.needsUpdate = true;
    });
  } else {
    const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.14, 24), trimMat);
    clockBody.rotation.x = Math.PI / 2;
    outline(clockBody, 32, true);
    clockGrp.add(clockBody);
    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 24), mat(0xf7f9fb));
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.z = 0.07;
    clockGrp.add(clockFace);
    const minHand = new THREE.Group();
    minHand.position.z = 0.11;
    clockGrp.add(minHand);
    box(minHand, 0.045, 0.36, 0.02, steelMat, 0, 0.15, 0, false);
    const hrHand = new THREE.Group();
    hrHand.position.z = 0.1;
    hrHand.rotation.z = -1.1;
    clockGrp.add(hrHand);
    box(hrHand, 0.06, 0.24, 0.02, steelMat, 0, 0.09, 0, false);
    const secHand = new THREE.Group();
    secHand.position.z = 0.125;
    clockGrp.add(secHand);
    box(secHand, 0.022, 0.44, 0.015, mat(0xe8553d), 0, 0.17, 0, false);
    animUpdaters.push((t) => {
      secHand.rotation.z = -Math.floor(t) * ((Math.PI * 2) / 60);
      minHand.rotation.z = -t * 0.008 - 0.6;
    });
  }

  // ── WALL BOOKSHELVES FLANKING THE CHALKBOARD (built with the rest of the decor) ──
  const shelfXs = roomWidth > 17 ? [-halfW + 3.2, halfW - 3.6] : [-halfW + 1.8];

  // ── TALL GRIDDED LAB WINDOWS ALONG THE LEFT WALL ──
  // Each window: group origin on the inner wall face at the opening centre; local +z points into
  // the room, local +x runs toward the back wall. The glass sits 0.24 deep inside the opening so the
  // reveal (the wall segments' own faces) frames it with real depth and shadow.
  let sillPlantCount = 0;
  winZs.forEach((wz, i) => {
    const wg = new THREE.Group();
    wg.position.set(-halfW, winY, wz);
    wg.rotation.y = Math.PI / 2;
    root.add(wg);

    const wW = winW;
    const wH = winH;
    const glassZ = -0.24;

    // View through the glass (parallax layers); the town continues from window to window.
    const viewMat = createWindowViewMaterial({ paneW: wW, paneH: wH, wallX: -wz, branch: i % 2 === 1 });
    windowViewMats.push(viewMat);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(wW, wH), viewMat);
    pane.position.z = glassZ;
    pane.userData.noPixelEdge = true;
    wg.add(pane);

    // Sash frame hugging the reveal, plus a heavy transom (fanlight above) and lighter muntins
    const fz = glassZ + 0.05;
    const fw = 0.11;
    box(wg, wW, fw, 0.1, sashMat, 0, wH / 2 - fw / 2, fz);
    box(wg, wW, fw, 0.1, sashMat, 0, -wH / 2 + fw / 2, fz);
    box(wg, fw, wH, 0.1, sashMat, -wW / 2 + fw / 2, 0, fz);
    box(wg, fw, wH, 0.1, sashMat, wW / 2 - fw / 2, 0, fz);
    const transomY = wH / 2 - 0.82;
    box(wg, wW, 0.1, 0.1, sashMat, 0, transomY, fz);
    box(wg, 0.07, transomY + wH / 2, 0.07, sashMat, 0, (transomY - wH / 2) / 2, fz, false);
    box(wg, wW, 0.06, 0.07, sashMat, 0, (transomY - wH / 2) / 2, fz, false);

    // Interior casing (architrave) proud of the wall, and a deep oak sill with an apron below
    const cw = 0.16;
    box(wg, wW + cw * 2, cw, 0.07, trimMat, 0, wH / 2 + cw / 2, 0.035);
    box(wg, cw, wH + cw, 0.07, trimMat, -wW / 2 - cw / 2, cw / 2, 0.035);
    box(wg, cw, wH + cw, 0.07, trimMat, wW / 2 + cw / 2, cw / 2, 0.035);
    box(wg, wW + 0.56, 0.1, 0.62, oakMat, 0, -wH / 2 - 0.05, 0.02);
    box(wg, wW + 0.24, 0.2, 0.06, trimMat, 0, -wH / 2 - 0.2, 0.03);

    const dress = TH.window(i);
    if (dress.fanlight) {
      // Fanlight tilted open into the room on a hinge along its bottom edge
      const fan = new THREE.Group();
      fan.position.set(0, transomY + 0.05, fz + 0.06);
      fan.rotation.x = 0.36;
      wg.add(fan);
      const fh = wH / 2 - transomY - 0.08;
      const fwid = wW - fw * 2 - 0.04;
      box(fan, fwid, 0.07, 0.07, sashMat, 0, 0.035, 0);
      box(fan, fwid, 0.07, 0.07, sashMat, 0, fh - 0.035, 0);
      box(fan, 0.07, fh, 0.07, sashMat, -fwid / 2 + 0.035, fh / 2, 0);
      box(fan, 0.07, fh, 0.07, sashMat, fwid / 2 - 0.035, fh / 2, 0);
      const fanGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(fwid - 0.1, fh - 0.1),
        new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.22, depthWrite: false }),
      );
      fanGlass.position.set(0, fh / 2, 0);
      fanGlass.userData.noPixelEdge = true;
      fan.add(fanGlass);

      const sillKinds = TH.plants?.sill || [];
      if (dress.plant && sillKinds.length) {
        // A plant on the sill (the themes take turns through their list)
        const kind = sillKinds[sillPlantCount++ % sillKinds.length];
        // Kept between the sash rail (local z −0.14) and the front of the sill (z 0.33)
        const sillPlant = createPlant(kind, kind === "bonsai" ? 0.95 : 1.3, 3 + i);
        sillPlant.position.set(0.74, -wH / 2, 0.1);
        sillPlant.rotation.y = kind === "pothos" ? 0 : 0.1;
        wg.add(sillPlant);
      }
    }
    if (dress.blind) {
      // Lowered roller blind (blackout in the studio): it also trims the light patch on the floor
      const drop = dress.blind;
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, wW - 0.1, 10), trimMat);
      roller.rotation.z = Math.PI / 2;
      roller.position.set(0, wH / 2 - 0.1, -0.02);
      roller.castShadow = true;
      wg.add(roller);
      box(wg, wW - 0.2, drop, 0.02, blindMat, 0, wH / 2 - 0.12 - drop / 2, -0.06);
      box(wg, wW - 0.16, 0.05, 0.05, steelMat, 0, wH / 2 - 0.12 - drop, -0.06, false);
      box(wg, 0.03, 0.22, 0.03, steelMat, 0, wH / 2 - 0.25 - drop, -0.06, false);
    }
    if (dress.curtains) {
      // Curtains drawn back to either side on a brass rod
      box(wg, wW + 1.2, 0.05, 0.05, brassMat, 0, wH / 2 + 0.3, 0.16, false);
      for (const sx of [-1, 1]) {
        for (let f = 0; f < 3; f++) {
          box(wg, 0.16, wH + 0.62, 0.07, curtainMat, sx * (wW / 2 + 0.08 + f * 0.13), -0.02, 0.12 + (f % 2) * 0.04, f === 1);
        }
        box(wg, 0.48, 0.06, 0.1, curtainMat, sx * (wW / 2 + 0.21), -0.35, 0.17, false);
      }
    }

    // Shaft of daylight (moonlight at night) from the opening to the floor
    const toWorld = (lx, ly) => new THREE.Vector3(-halfW, winY + ly, wz + -lx);
    const top = dress.blind ? wH / 2 - 0.15 - dress.blind : wH / 2;
    const corners = [
      toWorld(-wW / 2, top),
      toWorld(wW / 2, top),
      toWorld(wW / 2, -wH / 2),
      toWorld(-wW / 2, -wH / 2),
    ];
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xfff1c9,
      alphaMap: shaftAlphaTex,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    shaftMats.push(shaftMat);
    const { geometry: shaftGeo, floor } = makeShaftGeometry(corners);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.userData.noPixelEdge = true;
    root.add(shaft);
    shaftVolumes.push({ corners, floor });
  });

  // ── PLANT ON A STAND IN THE FRONT-LEFT CORNER (kind set by the theme) ──
  const plantStand = new THREE.Group();
  // Far enough from the left wall that the leaves clear the wall and the nearest window sill
  plantStand.position.set(-halfW + 1.9, 0, halfD - 1.35);
  root.add(plantStand);
  const heroKind = TH.plants?.hero || "monstera";
  // The fig is a floor plant; the rest stand on an oak stand (the bonsai on a taller one)
  const standH = { bonsai: 0.95, fiddle: 0 }[heroKind] ?? 0.62;
  if (standH) box(plantStand, 0.96, standH, 0.96, oakMat, 0, standH / 2, 0);
  const heroPlant = createPlant(heroKind, { monstera: 1.9, bonsai: 2.1, snake: 2.0, pothos: 2.4, palm: 1.65, fiddle: 2.0, fern: 2.0 }[heroKind] || 2, 11);
  heroPlant.position.set(0, standH, 0);
  heroPlant.rotation.y = 0.8;
  plantStand.add(heroPlant);
  animUpdaters.push((t) => {
    heroPlant.rotation.y = 0.8 + Math.sin(t * 0.45) * 0.05;
  });

  // ── 3D LABORATORY ISLAND WORKBENCHES + OVERHEAD PENDANT LAMPS ──
  benches.forEach((tb, idx) => {
    const bg = new THREE.Group();
    bg.position.set(tb.x, 0, tb.z);
    root.add(bg);

    // Thick butcher-block oak tabletop (top sits cleanly at y = tb.topY = 1.0)
    box(bg, tb.width, 0.14, tb.depth, oakMat, 0, tb.topY - 0.07, 0, true, true);

    // Steel H-frame legs
    const lx = tb.width / 2 - 0.26;
    const lz = tb.depth / 2 - 0.22;
    for (const sx of [-lx, lx]) {
      for (const sz of [-lz, lz]) {
        box(bg, 0.12, tb.topY - 0.14, 0.12, steelMat, sx, (tb.topY - 0.14) / 2, sz);
      }
      box(bg, 0.1, 0.08, tb.depth - 0.44, steelMat, sx, 0.24, 0, false);
    }
    // Lower longitudinal stretcher + storage shelf
    box(bg, tb.width - 0.56, 0.06, tb.depth - 0.66, trimMat, 0, 0.24, 0);

    // Under-bench wooden drawer unit on left & right ends
    for (const dx of [-tb.width / 2 + 1.05, tb.width / 2 - 1.05]) {
      box(bg, 1.35, 0.58, tb.depth - 0.34, drawerMat, dx, 0.58, 0);
      box(bg, 0.28, 0.05, 0.06, brassMat, dx, 0.72, (tb.depth - 0.34) / 2 + 0.03, false);
      box(bg, 0.28, 0.05, 0.06, brassMat, dx, 0.46, (tb.depth - 0.34) / 2 + 0.03, false);
    }

    // Clean recessed metal rail on front bench apron (crisp projected bench nameplate mounts here)
    box(bg, 2.3, 0.34, 0.08, steelMat, 0, 0.64, tb.depth / 2 - 0.16, false);

    // Tucked-in lab stool next to bench
    // Stools left where people got up: turned, and one pulled out further than the other
    const pulled = idx % 2 === 1 ? 0.35 : 0;
    buildStool(
      root,
      tb.x + (idx % 2 === 0 ? -1.4 : 1.55),
      tb.z + tb.depth / 2 + 0.52 + pulled,
      oakMat,
      steelMat,
      0.4 + idx * 0.9,
    );

    // Non-clickable tabletop clutter on spare bench slots
    // Even benches get the mug-and-flask clutter where the theme has glassware; the kits fill the rest
    if (TH.glassware && tb.clutterLocalX !== null && idx % 2 === 0) {
      const upd = buildTableClutter(bg, tb.clutterLocalX, tb.topY, 0, idx);
      animUpdaters.push(upd);
    }

    // Overhead hanging industrial workshop pendant lamp centered above this bench
    const lampGrp = new THREE.Group();
    lampGrp.position.set(tb.x, 4.95, tb.z);
    root.add(lampGrp);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), steelMat);
    cord.position.y = 0.75;
    lampGrp.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.34, 14), shadeMat);
    shade.position.y = 0;
    outline(shade, 28, true);
    lampGrp.add(shade);
    const bulbMat = mat(0xfff0b8, { emissive: 0xffd56b, emissiveIntensity: 0.8 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bulbMat);
    bulb.position.y = -0.14;
    lampGrp.add(bulb);
    lampBulbs.push(bulbMat);

    // Subtle translucent volumetric light cone
    const coneMat = new THREE.MeshBasicMaterial({
      color: TH.lamp.cone,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.6, 16, 1, true), coneMat);
    cone.position.y = -1.96;
    cone.userData.noPixelEdge = true;
    lampGrp.add(cone);
    lampCones.push(coneMat);

    // Warm tungsten lamp point light (brighter in dark mode!)
    const pt = new THREE.PointLight(TH.lamp.color, 0.25, 11, 1.8);
    pt.position.set(tb.x, 4.4, tb.z);
    root.add(pt);
    lampLights.push(pt);
  });

  // ── FLOATING AMBIENT DUST MOTES / CHALK SPARKLES ──
  // Most motes drift loose in the room; a share of them hangs inside the window light shafts,
  // where real dust is visible.
  const looseMotes = 50;
  const beamMotes = shaftVolumes.length * 14;
  const moteCount = looseMotes + beamMotes;
  const motePos = new Float32Array(moteCount * 3);
  const moteBase = [];
  for (let i = 0; i < moteCount; i++) {
    let mx = (Math.random() - 0.5) * (roomWidth - 2);
    let my = 1.2 + Math.random() * 4.2;
    let mz = (Math.random() - 0.5) * (roomDepth - 2);
    if (i >= looseMotes) {
      const v = shaftVolumes[(i - looseMotes) % shaftVolumes.length];
      const [a, b, , d] = v.corners;
      const p = a
        .clone()
        .lerp(b, Math.random())
        .add(d.clone().sub(a).multiplyScalar(Math.random()));
      p.addScaledVector(SUN_DIR, (0.15 + Math.random() * 0.6) * (p.y / -SUN_DIR.y));
      mx = p.x;
      my = p.y;
      mz = p.z;
    }
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = my;
    motePos[i * 3 + 2] = mz;
    moteBase.push({ x: mx, y: my, z: mz, p: Math.random() * Math.PI * 2 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfff3c4,
    size: 0.09,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.userData.noPixelEdge = true;
  root.add(motes);
  animUpdaters.push((t) => {
    const pos = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      const b = moteBase[i];
      pos[i * 3] = b.x + Math.sin(t * 0.4 + b.p) * 0.18;
      pos[i * 3 + 1] = b.y + Math.cos(t * 0.35 + b.p) * 0.16;
    }
    moteGeo.attributes.position.needsUpdate = true;
  });

  // ── CONTACT SHADING: soft dark decals where surfaces meet and under furniture ──
  const aoBand = 1.3;
  // Floor along the back and left walls (dark at the wall, clearing into the room)
  aoDecal(roomWidth, aoBand, aoLinearTex, 0.2, (m) => {
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;
    m.position.set(0, 0.01, -halfD + aoBand / 2);
  });
  aoDecal(roomDepth, aoBand, aoLinearTex, 0.2, (m) => {
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.PI / 2;
    m.position.set(-halfW + aoBand / 2, 0.01, 0);
  });
  // Wall feet just above the floor (in front of the wainscot)
  aoDecal(roomWidth, 0.7, aoLinearTex, 0.16, (m) => m.position.set(0, 0.35, -halfD + 0.09));
  aoDecal(roomDepth, 0.7, aoLinearTex, 0.16, (m) => {
    m.rotation.y = Math.PI / 2;
    m.position.set(-halfW + 0.09, 0.35, 0);
  });
  // The back-left corner, top to bottom on both walls
  aoDecal(wallH, 1.0, aoLinearTex, 0.16, (m) => {
    m.rotation.z = -Math.PI / 2;
    m.position.set(-halfW + 0.5, wallH / 2, -halfD + 0.095);
  });
  aoDecal(wallH, 1.0, aoLinearTex, 0.16, (m) => {
    m.rotation.y = Math.PI / 2;
    m.rotation.z = Math.PI / 2;
    m.position.set(-halfW + 0.095, wallH / 2, -halfD + 0.5);
  });
  // Under benches, stools and floor-standing furniture
  const floorBlob = (x, z, w, d, o = 0.28) =>
    aoDecal(w, d, aoBlobTex, o, (m) => {
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.012, z);
    });
  for (const [idx, tb] of benches.entries()) {
    floorBlob(tb.x, tb.z, tb.width + 0.9, tb.depth + 0.9, 0.3);
    floorBlob(tb.x + (idx % 2 === 0 ? -1.4 : 1.4), tb.z + tb.depth / 2 + 0.52, 0.95, 0.95, 0.22);
  }
  floorBlob(-halfW + 1.9, halfD - 1.35, 1.5, 1.5);
  for (const bx of shelfXs) floorBlob(bx, -halfD + 0.6, 3.3, 1.3, 0.26);

  // ── SET DRESSING: shelves, counter, posters, cabinet, pegboard, room-specific props ──
  const decor = buildDecor({
    root,
    halfW,
    halfD,
    roomWidth,
    roomId: layout.room?.id || "mechanics",
    theme: roomTheme,
    accent: layout.room?.decor,
    benches,
    winZs,
    winW,
    boardW,
    shelfXs,
    backFree,
    mats: { oak: oakMat, steel: steelMat, trim: trimMat, brass: brassMat, wainscot: wainscotMat, drawer: drawerMat },
    floorBlob,
  });

  // ── SCENE LIGHTS (attached to root so switching rooms cleans them up automatically) ──
  const hemiLight = new THREE.HemisphereLight(0xebf4ff, 0x7b8996, 0.78);
  root.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6e5, 0.92);
  keyLight.position.copy(KEY_POS);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 52;
  const sc = Math.max(roomWidth, roomDepth) * 0.72;
  keyLight.shadow.camera.left = -sc;
  keyLight.shadow.camera.right = sc;
  keyLight.shadow.camera.top = sc;
  keyLight.shadow.camera.bottom = -sc;
  keyLight.shadow.bias = -0.0012;
  root.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xaad0f5, 0.32);
  fillLight.position.set(14, 10, -8);
  root.add(fillLight);

  let floorTex = null;
  let winLayers = null;

  function applyTheme(dark) {
    if (floorTex) floorTex.dispose();
    disposeWindowLayers(winLayers);
    floorTex = makeFloorTexture(dark, TH.floor);
    winLayers = makeWindowLayers(dark);
    floorMat.map = floorTex;
    floorMat.needsUpdate = true;
    for (const vm of windowViewMats) setWindowViewLayers(vm, winLayers, dark);

    scene.background = new THREE.Color(tv(TH.bg, dark));
    scene.fog = null;

    wallMat.color.setHex(tv(TH.wall, dark));
    wainscotMat.color.setHex(tv(TH.wainscot, dark));
    trimMat.color.setHex(tv(TH.trim, dark));
    slabMat.color.setHex(tv(TH.slab, dark));
    oakMat.color.setHex(tv(TH.oak, dark));
    drawerMat.color.setHex(tv(TH.drawer, dark));
    sashMat.color.setHex(tv(TH.sash, dark));
    blindMat.color.setHex(tv(TH.blind, dark));
    if (TH.curtain) curtainMat.color.setHex(tv(TH.curtain, dark));
    shadeMat.color.setHex(tv(TH.shade, dark));
    doorMat.color.setHex(tv(TH.door || TH.trim, dark));
    outsideMat.color.setHex(new THREE.Color(tv(TH.wall, dark)).multiplyScalar(dark ? 0.9 : 0.88).getHex());
    if (door) {
      const NB = getTheme(door.theme, door.variant || 0);
      // A shade dimmer than it would be lit, so it reads as the room beyond
      const dim = (v) => new THREE.Color(v).multiplyScalar(dark ? 0.8 : 0.86).getHex();
      if (glimpseWallMat.map) glimpseWallMat.map.dispose();
      if (glimpseFloorMat.map) glimpseFloorMat.map.dispose();
      glimpseWallMat.map = makeGlimpseWallTexture(dim(tv(NB.wall, dark)), dim(tv(NB.wainscot, dark)), dim(tv(NB.trim, dark)));
      const ft = makeFloorTexture(dark, NB.floor);
      ft.repeat.set(glimpseW / (roomWidth / 11), glimpseD / (roomDepth / 10));
      glimpseFloorMat.map = ft;
      glimpseFloorMat.color.setScalar(dark ? 0.8 : 0.86);
      glimpseCeilMat.color.setHex(dim(tv(NB.slab, dark)));
      doorFillMat.color.setHex(new THREE.Color(dim(tv(NB.wall, dark))).multiplyScalar(0.8).getHex());
      glimpseWallMat.needsUpdate = true;
      glimpseFloorMat.needsUpdate = true;
    }
    decor.applyTheme(dark);
    setCelTheme(dark);

    hemiLight.color.setHex(tv(TH.hemi.sky, dark));
    hemiLight.groundColor.setHex(tv(TH.hemi.ground, dark));
    hemiLight.intensity = tv(TH.hemi.power, dark);

    // Light mode: a warm sun, dimmed so lit wood and walls keep their colour instead of clipping
    // to white; the contrast comes from the window patches against the wall's shadow.
    keyLight.color.setHex(tv(TH.key.color, dark));
    keyLight.intensity = tv(TH.key.power, dark);
    fillLight.intensity = tv(TH.fill, dark);

    for (const l of lampLights) l.intensity = tv(TH.lamp.power, dark);
    for (const c of lampCones) c.opacity = dark ? 0.11 : 0.045;
    for (const b of lampBulbs) b.emissiveIntensity = dark ? 1.5 : 0.75;
    moteMat.opacity = dark ? 0.55 : 0.38;
    for (const m of shaftMats) {
      m.color.setHex(tv(TH.shaft.color, dark));
      m.opacity = tv(TH.shaft.opacity, dark);
    }
    for (const m of aoMats) m.opacity = m.userData.baseOpacity * (dark ? 1.35 : 1);
  }

  function updateLanguage(newLang) {
    for (const item of signMeshes) {
      if (item.mat.map) item.mat.map.dispose();
      item.mat.map = makeBenchSignTexture(
        item.bench.displayCode,
        item.bench.title?.[newLang] || item.bench.title?.en || item.bench.id,
      );
      item.mat.needsUpdate = true;
    }
  }

  function dispose() {
    if (floorTex) floorTex.dispose();
    disposeWindowLayers(winLayers);
    winLayers = null;
    if (chalkTex) chalkTex.dispose();
    if (clockTex) clockTex.dispose();
    if (doorSignMat) doorSignMat.map.dispose();
    if (glimpseWallMat.map) glimpseWallMat.map.dispose();
    if (glimpseFloorMat.map) glimpseFloorMat.map.dispose();
    aoLinearTex.dispose();
    aoBlobTex.dispose();
    shaftAlphaTex.dispose();
    decor.dispose();
    if (root.parent) root.parent.remove(root);
    else scene.remove(root);
  }

  return {
    root,
    doorHit,
    // Where the name of the next room is pinned (main.js), just above the plate
    doorAnchor: door ? new THREE.Vector3(doorX, doorH + 0.95, -halfD + 0.1) : null,
    applyTheme,
    updateLanguage,
    /**
     * The camera's yaw and pitch (main.js). The glimpse through the door is hidden behind the back
     * wall only from in front and not too far to the side or above; elsewhere the doorway is closed.
     */
    setView(yaw, pitch) {
      if (!glimpse) return;
      const a = Math.sin(yaw);
      const c = Math.cos(yaw);
      const show = c > 0.05 && a / c <= 1.45 && (Math.tan(pitch) * (glimpseD + wallThick)) / c < wallH - 3.4 - 0.1;
      glimpse.visible = show;
      doorFill.visible = !show;
    },
    dispose,
    update(t, reducedMotion) {
      if (reducedMotion) return;
      for (const vm of windowViewMats) vm.uniforms.uTime.value = t;
      for (const fn of animUpdaters) fn(t);
      decor.update(t);
    },
  };
}
