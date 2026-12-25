// Labs · home/room3d.js
// Builds the stylized cel/pixel-art 3D cutaway room shell:
// - Merges ALL static room architecture + benches + stools + windows + doors + static decor into
//   1 single draw call via ThemePalette + indexed DecorBatch (preserving live light/dark switching)
// - Merges all 20-24 AO decals into 2 draw calls (linear + blob) with per-decal vertex opacity
// - Merges window light shafts, pendant lamp bulbs/cones, fanlight glass, and outside skins
// - Uses a persistent scene light rig (fixed 3 PointLights + persistent 1024^2 shadowMap) so
//   switching rooms triggers zero shadow-map leaks and zero GLSL shader recompilations
// - Animates dust motes on the GPU (0 CPU loop, 0 per-frame buffer uploads)
// - Caches procedural textures across room switches and disposes 100% of per-room GPU resources.

import {
  toonMat,
  ditherToonMat,
  setCelTheme,
  markNoPixelEdge,
  registerShared,
  releaseStaticGeo,
  disposeObjectTree,
  NO_PIXEL_EDGE_LAYER,
} from "./cel.js";
import { createStackedBenchClutter } from "./spritestack.js";
import {
  makeWindowLayers,
  createWindowViewMaterial,
  setWindowViewLayers,
} from "./windowview.js";
import { buildDecor } from "./decor3d.js";
import { DecorBatch, ThemePalette, at } from "./decor-common.js";
import { createPlant } from "./plants.js";
import { drawMathBlackboard } from "./boards.js";
import { LIVE, drawLive, drawSmartBoard } from "./smartboard.js";
import { getTheme, tv } from "./themes.js";
import { bookcaseXs } from "./benches.js";

// Sun / moon direction (key light from (-10, 18, 12) toward the origin). Window light shafts are
// cast along it so they line up with the window patches the shadow map draws on the floor.
const KEY_POS = new THREE.Vector3(-10, 18, 12);
const SUN_DIR = KEY_POS.clone().negate().normalize();

const MAX_BENCH_LIGHTS = 3;

// ─────────────────────────────────────────────────────────── cached shared textures & geometries

let sharedAOLinearTex = null;
let sharedAOBlobTex = null;
let sharedShaftAlphaTex = null;
let sharedSteamGeo = null;
let sharedLampCordGeo = null;
let sharedLampShadeGeo = null;
let sharedLampBulbGeo = null;
let sharedLampConeGeo = null;
const floorCanvasCache = new Map();
const floorTexCache = new Map();
const boardTexCache = new Map();
const doorSignCache = new Map();
const textRedrawers = [];

/** Re-paint cached text-bearing board/sign canvases once Space Mono finishes loading. */
export function refreshRoomTextTextures() {
  for (const fn of textRedrawers) fn();
}

function getAOTexture(kind) {
  if (kind === "linear" && sharedAOLinearTex) return sharedAOLinearTex;
  if (kind !== "linear" && sharedAOBlobTex) return sharedAOBlobTex;
  const c = document.createElement("canvas");
  const steps = [1, 0.62, 0.34, 0.14, 0];
  if (kind === "linear") {
    c.width = 1;
    c.height = 20;
    const ctx = c.getContext("2d");
    for (let y = 0; y < 20; y++) {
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
  const tex = registerShared(new THREE.CanvasTexture(c));
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (kind === "linear") sharedAOLinearTex = tex;
  else sharedAOBlobTex = tex;
  return tex;
}

function getShaftAlphaTexture() {
  if (sharedShaftAlphaTex) return sharedShaftAlphaTex;
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 16;
  const ctx = c.getContext("2d");
  for (let y = 0; y < 16; y++) {
    const v = 1 - y / 15;
    const g = Math.round(255 * Math.pow(1 - v, 1.4) * (y > 0 ? 1 : 0.6));
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, y, 1, 1);
  }
  const tex = registerShared(new THREE.CanvasTexture(c));
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  sharedShaftAlphaTex = tex;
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
    const quv = [[0, 0], [1, 0], [1, 1], [0, 1]];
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

function getFloorCanvas(dark, kind = "grid") {
  const key = `${dark ? "d" : "l"}:${kind}`;
  let c = floorCanvasCache.get(key);
  if (c) return c;

  c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  let seed = 17;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  if (kind === "planks") {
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
  floorCanvasCache.set(key, c);
  return c;
}

function getFloorTexture(dark, kind = "grid", customRepeat = null) {
  const c = getFloorCanvas(dark, kind);
  if (!customRepeat) {
    const key = `${dark ? "d" : "l"}:${kind}`;
    let tex = floorTexCache.get(key);
    if (!tex) {
      tex = registerShared(new THREE.CanvasTexture(c));
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(11, 10);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.encoding = THREE.sRGBEncoding;
      floorTexCache.set(key, tex);
    }
    return tex;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(customRepeat[0], customRepeat[1]);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function boardTexture(c) {
  const tex = registerShared(new THREE.CanvasTexture(c));
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function paintWhiteboard(ctx) {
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
}

function getWhiteboardTexture() {
  const key = "whiteboard";
  let tex = boardTexCache.get(key);
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 210;
  const ctx = c.getContext("2d");
  paintWhiteboard(ctx);
  tex = boardTexture(c);
  boardTexCache.set(key, tex);
  return tex;
}

function getSmartBoardTexture(slide) {
  const key = `smart:${slide}`;
  let tex = boardTexCache.get(key);
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 420;
  const ctx = c.getContext("2d");
  drawSmartBoard(ctx, 1024, 420, slide);
  tex = boardTexture(c);
  boardTexCache.set(key, tex);
  textRedrawers.push(() => {
    drawSmartBoard(ctx, 1024, 420, slide);
    tex.needsUpdate = true;
  });
  return tex;
}

let sharedGlowTex = null;
/** The light a screen throws on the wall around it: a soft frame, additive. */
function getGlowTexture() {
  if (sharedGlowTex) return sharedGlowTex;
  const W = 96,
    H = 56,
    EDGE = 16,
    c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d"),
    img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.max(EDGE - x, x - (W - 1 - EDGE), 0),
        dy = Math.max(EDGE - y, y - (H - 1 - EDGE), 0),
        k = Math.max(0, 1 - Math.hypot(dx, dy) / EDGE),
        i = (y * W + x) * 4;
      img.data[i] = 90 * k * k;
      img.data[i + 1] = 160 * k * k;
      img.data[i + 2] = 255 * k * k;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  sharedGlowTex = registerShared(new THREE.CanvasTexture(c));
  return sharedGlowTex;
}

function paintChalkboard(ctx, theme) {
  ctx.fillStyle = "#233936";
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
}

function getChalkboardTexture(theme = "physics") {
  const key = `chalk:${theme}`;
  let tex = boardTexCache.get(key);
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 420;
  const ctx = c.getContext("2d");
  paintChalkboard(ctx, theme);
  tex = boardTexture(c);
  boardTexCache.set(key, tex);
  textRedrawers.push(() => {
    paintChalkboard(ctx, theme);
    tex.needsUpdate = true;
  });
  return tex;
}

function paintDoorSign(ctx, code) {
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = "#f7f9fb";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = "bold 34px 'Space Mono', monospace";
  ctx.fillText(`→ ${code}`, 64, 26);
}

/** Plate over the door to the next room: an arrow and the room's number (its name is an HTML pin). */
function getDoorSignTexture(code) {
  let tex = doorSignCache.get(code);
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext("2d");
  paintDoorSign(ctx, code);
  tex = boardTexture(c);
  doorSignCache.set(code, tex);
  textRedrawers.push(() => {
    paintDoorSign(ctx, code);
    tex.needsUpdate = true;
  });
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
 * Persistent scene light rig (1 hemi + 2 directional + fixed pool of 3 point lights).
 * Kept directly on `scene` across room switches so NUM_POINT_LIGHTS never changes (zero shader
 * recompilations) and the 1024^2 shadow map is allocated once and never leaked.
 */
function ensureSceneLights(scene) {
  if (scene.userData.labLights) return scene.userData.labLights;

  const hemiLight = new THREE.HemisphereLight(0xebf4ff, 0x7b8996, 0.78);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6e5, 0.92);
  keyLight.position.copy(KEY_POS);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 52;
  keyLight.shadow.bias = -0.0012;
  // Enable layer 1 on the shadow camera so sprite-stacked bench clutter still casts pixel shadows
  keyLight.shadow.camera.layers.enable(NO_PIXEL_EDGE_LAYER);
  registerShared(keyLight.shadow);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xaad0f5, 0.32);
  fillLight.position.set(14, 10, -8);
  scene.add(fillLight);

  const pointLights = [];
  for (let i = 0; i < MAX_BENCH_LIGHTS; i++) {
    const pt = new THREE.PointLight(0xffcf78, 0, 11, 1.8);
    pt.position.set(0, 4.4, 0);
    scene.add(pt);
    pointLights.push(pt);
  }

  const rig = { hemiLight, keyLight, fillLight, pointLights };
  scene.userData.labLights = rig;
  return rig;
}

/**
 * Merge a list of transformed BufferGeometries (all sharing one material) into a single mesh.
 */
function mergeSimpleGeos(geos) {
  let totalVerts = 0;
  let totalIndices = 0;
  let hasUv = true;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
    if (!g.attributes.uv) hasUv = false;
  }
  const pos = new Float32Array(totalVerts * 3);
  const nor = new Float32Array(totalVerts * 3);
  const uv = hasUv ? new Float32Array(totalVerts * 2) : null;
  const idx = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const vc = g.attributes.position.count;
    pos.set(g.attributes.position.array, vOff * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, vOff * 3);
    if (uv && g.attributes.uv) uv.set(g.attributes.uv.array, vOff * 2);
    if (g.index) {
      const s = g.index.array;
      for (let i = 0; i < s.length; i++) idx[iOff + i] = s[i] + vOff;
      iOff += s.length;
    } else {
      for (let i = 0; i < vc; i++) idx[iOff + i] = vOff + i;
      iOff += vc;
    }
    vOff += vc;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (uv) merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return releaseStaticGeo(merged);
}

/**
 * Collector that merges all AO decals sharing one texture into 1 single draw call with per-decal opacity.
 */
function createAOBatch(tex) {
  const entries = [];
  return {
    add(w, h, opacity, place) {
      const dummy = new THREE.Object3D();
      place(dummy);
      dummy.updateMatrix();
      const g = new THREE.PlaneGeometry(w, h);
      g.applyMatrix4(dummy.matrix);
      entries.push({ g, opacity });
    },
    build(parent) {
      if (!entries.length) return null;
      let totalVerts = 0;
      let totalIndices = 0;
      for (const e of entries) {
        totalVerts += e.g.attributes.position.count;
        totalIndices += e.g.index.count;
      }
      const pos = new Float32Array(totalVerts * 3);
      const uv = new Float32Array(totalVerts * 2);
      const opa = new Float32Array(totalVerts);
      const idx = new Uint16Array(totalIndices);
      let vOff = 0;
      let iOff = 0;
      for (const { g, opacity } of entries) {
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vOff * 3);
        uv.set(g.attributes.uv.array, vOff * 2);
        opa.fill(opacity, vOff, vOff + vc);
        const s = g.index.array;
        for (let i = 0; i < s.length; i++) idx[iOff + i] = s[i] + vOff;
        vOff += vc;
        iOff += s.length;
        g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("aOpacity", new THREE.BufferAttribute(opa, 1));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      releaseStaticGeo(geo);

      const shaderMat = new THREE.ShaderMaterial({
        uniforms: {
          tMap: { value: tex },
          uColor: { value: new THREE.Color(0x0a141e) },
          uDarkScale: { value: 1.0 },
        },
        vertexShader: `
          attribute float aOpacity;
          varying vec2 vUv;
          varying float vOpacity;
          void main() {
            vUv = uv;
            vOpacity = aOpacity;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          precision mediump float;
          uniform sampler2D tMap;
          uniform vec3 uColor;
          uniform float uDarkScale;
          varying vec2 vUv;
          varying float vOpacity;
          void main() {
            float a = texture2D(tMap, vUv).a * vOpacity * uDarkScale;
            if (a < 0.004) discard;
            gl_FragColor = vec4(uColor, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

      const mesh = new THREE.Mesh(geo, shaderMat);
      mesh.renderOrder = -1;
      markNoPixelEdge(mesh);
      parent.add(mesh);
      return shaderMat;
    },
  };
}

/**
 * Add a wooden lab stool directly into the room's static batch (0 extra draw calls).
 */
function addStoolToBatch(batch, x, z, woodMat, metalMat, turn = 0) {
  batch.frame(at(x, 0, z, turn));
  batch.cyl(0.3, 0.3, 0.08, 14, woodMat, 0, 0.62, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    batch.cyl(0.024, 0.024, 0.62, 6, metalMat, Math.cos(a) * 0.2, 0.31, Math.sin(a) * 0.2, -Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1);
  }
  batch.geo(new THREE.TorusGeometry(0.22, 0.015, 5, 14), metalMat, 0, 0.22, 0, Math.PI / 2, 0, 0);
}

/**
 * Sprite-stacked non-clickable tabletop clutter placed on spare bench slots (1 cached draw call + 2 steam puffs).
 */
function buildTableClutter(parent, x, y, z, variant) {
  if (!sharedSteamGeo) sharedSteamGeo = registerShared(new THREE.BoxGeometry(0.055, 0.055, 0.055));
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stack = createStackedBenchClutter();
  stack.rotation.y = variant % 2 === 0 ? 0.12 : -0.18;
  g.add(stack);

  const steamCubes = [];
  for (let i = 0; i < 2; i++) {
    const puff = new THREE.Mesh(
      sharedSteamGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    puff.position.set(-0.22, 0.42 + i * 0.12, 0.12);
    markNoPixelEdge(puff);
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
  const lights = ensureSceneLights(scene);

  const { roomWidth, roomDepth, benches } = layout;
  const roomTheme = layout.room?.theme || "physics";
  const TH = getTheme(roomTheme, layout.room?.variant || 0);
  const halfW = roomWidth / 2;
  const halfD = roomDepth / 2;
  const wallH = 6.2;

  const animUpdaters = [];
  const shaftVolumes = [];
  const windowViewMats = [];

  // Shared 1D palette & static geometry batch (merges room shell + static decor into 1 draw call!)
  const palette = new ThemePalette(128);
  const staticBatch = new DecorBatch(palette);

  // Shared architectural materials updated live on theme toggle (synced to palette.tex in applyTheme)
  const floorMat = mat(0xffffff);
  const wallMat = mat(0xe3eaf0);
  const wainscotMat = mat(0xcfd9e3);
  const trimMat = mat(0xb8c5d2);
  const slabMat = mat(0x9fb0bf);
  const oakMat = mat(0xd8b68a);
  const steelMat = mat(0x3a4958);
  const drawerMat = mat(0xc5d0db);
  const brassMat = mat(0xd4a94e);
  const sashMat = mat(0xf2f5f7);
  const blindMat = mat(0xeadfc8);
  const curtainMat = mat(0x4f7a5a);
  const shadeMat = mat(0x3a4958);
  const doorMat = mat(0x9aa8b6);
  const doorGlassMat = mat(0xbcd3e2);
  const darkTrimMat = mat(0x14202b);
  const darkFrameMat = mat(0x1b1f25);
  const eraserMat = mat(0xc46b54);
  const chalkMat = mat(0xf4f8f6);
  const clockFaceMat = mat(0xf7f9fb);
  const redHandMat = mat(0xe8553d);
  const bezelMat = mat(0x2b313b);
  const wbEraserMat = mat(0x2f3840);
  const wbMarkerMats = (TH.board === "smart" ? [0x5ad6ff, 0xff7abe] : [0x2a5ea8, 0xd24a3a, 0x1f8a4c]).map((c) => mat(c));

  const aoLinearBatch = createAOBatch(getAOTexture("linear"));
  const aoBlobBatch = createAOBatch(getAOTexture("blob"));
  const shaftAlphaTex = getShaftAlphaTexture();

  // ── FLOOR SLAB (kept separate with castShadow=false) & FLOOR TOP ──
  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(roomWidth + 0.8, 0.4, roomDepth + 0.8), slabMat);
  floorSlab.position.set(0, -0.2, 0);
  floorSlab.castShadow = false;
  floorSlab.receiveShadow = true;
  root.add(floorSlab);

  const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(roomWidth, roomDepth), floorMat);
  floorTop.rotation.x = -Math.PI / 2;
  floorTop.position.y = 0.005;
  floorTop.receiveShadow = true;
  root.add(floorTop);

  // ── BACK WALL (Z = -halfD) & LEFT WALL (X = -halfW) ──
  const wallThick = 0.4;
  const door = layout.door || null;
  const doorW = 1.2;
  const doorH = 2.6;
  const doorX = halfW - 0.95;
  const dx0 = doorX - doorW / 2;
  const dx1 = doorX + doorW / 2;

  staticBatch.frame(null);
  if (door) {
    const bz = -halfD - wallThick / 2;
    const xl = -halfW - wallThick;
    const xr = halfW + wallThick;
    staticBatch.box(dx0 - xl, wallH, wallThick, wallMat, (xl + dx0) / 2, wallH / 2, bz);
    staticBatch.box(xr - dx1, wallH, wallThick, wallMat, (dx1 + xr) / 2, wallH / 2, bz);
    staticBatch.box(doorW, wallH - doorH, wallThick, wallMat, doorX, (doorH + wallH) / 2, bz);
  } else {
    staticBatch.box(roomWidth + wallThick * 2, wallH, wallThick, wallMat, 0, wallH / 2, -halfD - wallThick / 2);
  }

  // Left wall in segments around real window openings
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
      staticBatch.box(wallThick, y1 - y0, z1 - z0, wallMat, lx, (y0 + y1) / 2, (z0 + z1) / 2);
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

  // Outside faces of the back and left walls merged into 1 unlit mesh
  const outsideMat = new THREE.MeshBasicMaterial({ color: 0xcfd6dd });
  {
    const backSkinG = new THREE.PlaneGeometry(roomWidth + wallThick * 2, wallH);
    backSkinG.rotateY(Math.PI);
    backSkinG.translate(0, wallH / 2, -halfD - wallThick - 0.003);
    const leftSkinG = new THREE.PlaneGeometry(roomDepth + wallThick * 1.5, wallH);
    leftSkinG.rotateY(-Math.PI / 2);
    leftSkinG.translate(-halfW - wallThick - 0.003, wallH / 2, -wallThick / 4);
    root.add(new THREE.Mesh(mergeSimpleGeos([backSkinG, leftSkinG]), outsideMat));
  }

  // Wainscoting + dado rail + baseboard on back & left walls
  if (door) {
    staticBatch.box(dx0 + halfW, 1.55, 0.08, wainscotMat, (dx0 - halfW) / 2, 0.775, -halfD + 0.04);
    staticBatch.box(dx0 + halfW, 0.1, 0.14, trimMat, (dx0 - halfW) / 2, 1.58, -halfD + 0.07);
    staticBatch.box(halfW - dx1, 0.16, 0.06, trimMat, (dx1 + halfW) / 2, 0.08, -halfD + 0.03);
  } else {
    staticBatch.box(roomWidth, 1.55, 0.08, wainscotMat, 0, 0.775, -halfD + 0.04);
    staticBatch.box(roomWidth, 0.1, 0.14, trimMat, 0, 1.58, -halfD + 0.07);
  }
  staticBatch.box(0.08, 1.55, roomDepth, wainscotMat, -halfW + 0.04, 0.775, 0);
  staticBatch.box(0.14, 0.1, roomDepth, trimMat, -halfW + 0.07, 1.58, 0);

  // ── BOARD ON THE BACK WALL ──
  const boardW = Math.min(7.2, Math.max(5.2, roomWidth * 0.44)) - (door && roomWidth <= 17 ? 0.5 : 0);
  const boardH = 2.9;
  const screenMats = []; // what shines by itself on a smart board
  let glowMat = null;
  const slide = (layout.room?.variant || 0) % 2;
  if (TH.board === "smart") {
    const z = -halfD + 0.17,
      tex = getSmartBoardTexture(slide);
    staticBatch.box(boardW * 0.6, boardH * 0.6, 0.08, steelMat, 0, 3.65, -halfD + 0.04); // what holds it to the wall
    staticBatch.box(boardW + 0.22, boardH + 0.2, 0.1, bezelMat, 0, 3.65, -halfD + 0.11);
    staticBatch.box(boardW + 0.22, 0.24, 0.24, bezelMat, 0, 3.65 - boardH / 2 - 0.21, -halfD + 0.18); // the chin, with the speakers
    staticBatch.box(boardW * 0.34, 0.07, 0.02, darkTrimMat, 0, 3.65 - boardH / 2 - 0.21, -halfD + 0.305);
    staticBatch.box(0.26, 0.1, 0.12, bezelMat, 0, 3.65 + boardH / 2 + 0.14, -halfD + 0.13); // the camera
    const lit = (w, h, x, y, dz, opts) => {
      const m = new THREE.MeshBasicMaterial(opts),
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      mesh.position.set(x, y, z + dz);
      markNoPixelEdge(mesh);
      root.add(mesh);
      screenMats.push(m);
      return m;
    };
    lit(boardW, boardH, 0, 3.65, 0, { map: tex });
    lit(0.07, 0.05, 0, 3.65 + boardH / 2 + 0.14, 0.03, { color: 0x5ad6ff });
    lit(0.08, 0.06, boardW / 2 - 0.14, 3.65 - boardH / 2 - 0.21, 0.14, { color: 0xb6ff5c });
    screenMats.length = 1; // the lights keep their colour
    // the pens, on the chin
    for (const [i, m] of [chalkMat, wbMarkerMats[0], wbMarkerMats[1]].entries()) staticBatch.box(0.3, 0.05, 0.05, m, -boardW / 2 + 0.36 + i * 0.42, 3.65 - boardH / 2 - 0.065, -halfD + 0.24);

    // the live part, on a small canvas of its own: ten times a second
    const live = document.createElement("canvas");
    live.width = LIVE.w / LIVE.scale;
    live.height = LIVE.h / LIVE.scale;
    const g = live.getContext("2d"),
      u = boardW / 1024,
      v = boardH / 420,
      liveTex = new THREE.CanvasTexture(live);
    liveTex.minFilter = liveTex.magFilter = THREE.NearestFilter;
    liveTex.generateMipmaps = false;
    liveTex.encoding = THREE.sRGBEncoding;
    drawLive(g, live.width, live.height, slide, 0);
    lit((LIVE.w - 4) * u, (LIVE.h - 4) * v, (LIVE.x + LIVE.w / 2 - 512) * u, 3.65 - (LIVE.y + LIVE.h / 2 - 210) * v, 0.004, { map: liveTex });
    let shownAt = 0;
    animUpdaters.push((t) => {
      const at = Math.floor(t * 10);
      if (at === shownAt) return;
      shownAt = at;
      drawLive(g, live.width, live.height, slide, at / 10);
      liveTex.needsUpdate = true;
    });

    glowMat = new THREE.MeshBasicMaterial({ map: getGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry((boardW + 0.22) * 1.42, (boardH + 0.3) * 1.65), glowMat);
    glow.position.set(0, 3.6, -halfD + 0.03);
    markNoPixelEdge(glow);
    root.add(glow);
  } else if (TH.board === "whiteboard") {
    const chalkTex = getWhiteboardTexture();
    staticBatch.box(boardW + 0.16, boardH + 0.16, 0.1, trimMat, 0, 3.65, -halfD + 0.07);
    const wb = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), toonMat(0xffffff, { map: chalkTex }));
    wb.position.set(0, 3.65, -halfD + 0.125);
    root.add(wb);
    staticBatch.box(boardW * 0.6, 0.06, 0.16, trimMat, 0, 2.14, -halfD + 0.16);
    staticBatch.box(0.24, 0.07, 0.1, wbEraserMat, -boardW * 0.2, 2.21, -halfD + 0.18);
    [0.1, 0.2, 0.3].forEach((dx, i) => {
      staticBatch.cyl(0.025, 0.025, 0.2, 6, wbMarkerMats[i], dx, 2.2, -halfD + 0.18, 0, 0, Math.PI / 2);
    });
  } else {
    const chalkTex = getChalkboardTexture(roomTheme);
    staticBatch.box(boardW + 0.3, boardH + 0.3, 0.16, oakMat, 0, 3.65, -halfD + 0.1);
    const chalkMesh = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), toonMat(0xffffff, { map: chalkTex }));
    chalkMesh.position.set(0, 3.65, -halfD + 0.19);
    root.add(chalkMesh);
    staticBatch.box(boardW + 0.5, 0.12, 0.28, oakMat, 0, 2.08, -halfD + 0.22);
    staticBatch.box(0.36, 0.1, 0.14, eraserMat, -boardW * 0.24, 2.19, -halfD + 0.24);
    staticBatch.box(0.22, 0.04, 0.04, chalkMat, -boardW * 0.14, 2.16, -halfD + 0.24);
  }

  // The board opens the map of the labs (home/map.js), which takes its place and wipes what is written on it
  const boardHit = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), new THREE.MeshBasicMaterial({ visible: false }));
  boardHit.position.set(0, 3.65, -halfD + 0.3);
  boardHit.userData = { slug: "room:map" };
  root.add(boardHit);
  const kind = TH.board, // "chalk", "whiteboard" or "smart"
    board = {
      id: kind === "smart" ? `smart${slide}` : roomTheme,
      kind,
      hit: boardHit,
      pin: new THREE.Vector3(-0.6, 1.75, -halfD + 0.4),
      center: boardHit.position,
      width: boardW,
      height: boardH,
      frame: { smart: TH.bezel, whiteboard: TH.trim }[kind] || TH.oak,
      image: (kind === "smart" ? getSmartBoardTexture(slide) : kind === "whiteboard" ? getWhiteboardTexture() : getChalkboardTexture(roomTheme)).image,
    };

  const shelves = layout.shelves || [];
  // Free stretch of back wall right of the chalkboard
  const backFree = {
    x0: boardW / 2 + 0.5,
    // up to the last bookcase, which can be wider when it is the one of the boxes
    x1: roomWidth > 17 ? bookcaseXs(roomWidth).at(-1) - Math.max(1.35, (shelves.find((s) => s.index)?.width || 0) / 2 + 0.07) - 0.2 : door ? dx0 - 0.25 : halfW - 0.25,
  };

  // ── THE DOOR (architrave & static open leaf batched into staticBatch!) ──
  let doorHit = null;
  const glimpseWallMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const glimpseFloorMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const glimpseCeilMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x1a1f26 });
  const doorFillMat = new THREE.MeshBasicMaterial();
  let glimpse = null;
  let doorFill = null;
  const glimpseW = doorW + 1.8;
  const glimpseD = 1.4;
  if (door) {
    const fz = -halfD + 0.04;
    staticBatch.frame(null);
    staticBatch.box(0.12, doorH + 0.06, 0.1, trimMat, dx0 - 0.06, (doorH + 0.06) / 2, fz);
    staticBatch.box(0.12, doorH + 0.06, 0.1, trimMat, dx1 + 0.06, (doorH + 0.06) / 2, fz);
    staticBatch.box(doorW + 0.36, 0.14, 0.12, trimMat, doorX, doorH + 0.07, fz);
    staticBatch.box(doorW, 0.03, wallThick + 0.02, trimMat, doorX, 0.015, -halfD - wallThick / 2);

    // Static open door leaf batched directly in its hinged frame
    const lw = doorW - 0.06;
    const lh = doorH - 0.04;
    staticBatch.frame(at(dx0 + 0.04, 0, -halfD + 0.06, -1.12));
    staticBatch.box(lw, lh, 0.05, doorMat, lw / 2, lh / 2 + 0.02, -0.025);
    staticBatch.box(0.34, 0.74, 0.06, doorGlassMat, lw / 2, 1.82, -0.025);
    staticBatch.box(lw - 0.32, 0.78, 0.062, trimMat, lw / 2, 0.62, -0.025);
    staticBatch.box(lw - 0.06, 0.16, 0.058, steelMat, lw / 2, 0.11, -0.025);
    for (const sz of [-1, 1]) {
      staticBatch.box(0.05, 0.05, 0.05, brassMat, lw - 0.1, 1.05, -0.025 + sz * 0.05);
      staticBatch.box(0.16, 0.03, 0.03, brassMat, lw - 0.16, 1.05, -0.025 + sz * 0.075);
    }
    for (const hy of [0.35, lh - 0.3]) staticBatch.box(0.03, 0.12, 0.07, brassMat, 0.0, hy, -0.025);
    staticBatch.frame(null);

    const gx = dx1 + 0.05 - glimpseW / 2;
    const gz = -halfD - wallThick - glimpseD / 2;
    const gGeo = new THREE.BoxGeometry(glimpseW, 3.4, glimpseD);
    const pos = gGeo.attributes.position;
    const uv = gGeo.attributes.uv;
    const nrm = gGeo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getX(i) > 0 && pos.getZ(i) < 0) pos.setX(i, pos.getX(i) - glimpseD);
      if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, (pos.getX(i) + glimpseW / 2) / glimpseW, (pos.getZ(i) + glimpseD / 2) / glimpseD);
    }
    glimpse = new THREE.Mesh(gGeo, [glimpseWallMat, glimpseWallMat, glimpseCeilMat, glimpseFloorMat, glimpseWallMat, glimpseWallMat]);
    glimpse.position.set(gx, 1.7 - 0.001, gz);
    root.add(glimpse);

    doorFill = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), doorFillMat);
    doorFill.position.set(doorX, doorH / 2, -halfD - wallThick + 0.02);
    doorFill.visible = false;
    root.add(doorFill);

    staticBatch.box(0.98, 0.4, 0.04, darkTrimMat, doorX, doorH + 0.42, -halfD + 0.03);
    const doorSignMat = new THREE.MeshBasicMaterial({ map: getDoorSignTexture(door.code || "") });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.345), doorSignMat);
    plate.position.set(doorX, doorH + 0.42, -halfD + 0.055);
    markNoPixelEdge(plate);
    root.add(plate);

    doorHit = new THREE.Mesh(new THREE.PlaneGeometry(doorW + 1.2, doorH + 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    doorHit.position.set(doorX - 0.3, (doorH + 0.8) / 2, -halfD + 0.5);
    doorHit.userData = { slug: `room:${door.id}` };
    root.add(doorHit);
  }

  // ── TICKING 3D WALL CLOCK ON BACK WALL ──
  const clockX = (backFree.x0 + backFree.x1) / 2;
  const clockY = 4.7;
  const clockZ = -halfD + 0.14;
  staticBatch.frame(new THREE.Matrix4().makeTranslation(clockX, clockY, clockZ));
  if (TH.clock === "digital") {
    const cc = document.createElement("canvas");
    cc.width = 48;
    cc.height = 16;
    const cctx = cc.getContext("2d");
    const clockTex = new THREE.CanvasTexture(cc);
    clockTex.minFilter = THREE.NearestFilter;
    clockTex.magFilter = THREE.NearestFilter;
    clockTex.generateMipmaps = false;
    staticBatch.box(1.3, 0.5, 0.1, darkFrameMat, 0, 0, -0.02);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.38), new THREE.MeshBasicMaterial({ map: clockTex }));
    face.position.set(clockX, clockY, clockZ + 0.035);
    markNoPixelEdge(face);
    root.add(face);
    let lastHalfSec = -1;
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
    const paintClock = (blink) => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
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
    };
    paintClock(true);
    animUpdaters.push((t) => {
      const hs = Math.floor(t * 2);
      if (hs === lastHalfSec) return;
      lastHalfSec = hs;
      paintClock(hs % 2 === 0);
    });
  } else {
    staticBatch.cyl(0.66, 0.66, 0.14, 20, trimMat, 0, 0, 0, Math.PI / 2, 0, 0);
    staticBatch.cyl(0.56, 0.56, 0.04, 20, clockFaceMat, 0, 0, 0.07, Math.PI / 2, 0, 0);
    // Static hour hand merged directly into staticBatch
    const hrFrame = new THREE.Matrix4()
      .makeTranslation(clockX, clockY, clockZ + 0.1)
      .multiply(new THREE.Matrix4().makeRotationZ(-1.1));
    staticBatch.frame(hrFrame);
    staticBatch.box(0.06, 0.24, 0.02, steelMat, 0, 0.09, 0);

    const minGeo = new THREE.BoxGeometry(0.045, 0.36, 0.02);
    minGeo.translate(0, 0.15, 0);
    const minHand = new THREE.Mesh(minGeo, steelMat);
    minHand.position.set(clockX, clockY, clockZ + 0.11);
    root.add(minHand);

    const secGeo = new THREE.BoxGeometry(0.022, 0.44, 0.015);
    secGeo.translate(0, 0.17, 0);
    const secHand = new THREE.Mesh(secGeo, redHandMat);
    secHand.position.set(clockX, clockY, clockZ + 0.125);
    root.add(secHand);

    animUpdaters.push((t) => {
      secHand.rotation.z = -Math.floor(t) * ((Math.PI * 2) / 60);
      minHand.rotation.z = -t * 0.008 - 0.6;
    });
  }
  staticBatch.frame(null);

  const posterX = bookcaseXs(roomWidth)[0];
  // the boxes take the bookcases they need, from the left; the kit furnishes the others
  const shelfXs = bookcaseXs(roomWidth).slice(shelves.length);

  // ── TALL GRIDDED LAB WINDOWS ALONG THE LEFT WALL (all static frame/sash/blind/curtain parts batched!) ──
  const fanGlassGeos = [];
  const shaftGeos = [];
  let sillPlantCount = 0;

  winZs.forEach((wz, i) => {
    const winFrame = at(-halfW, winY, wz, Math.PI / 2);
    const wW = winW;
    const wH = winH;
    const glassZ = -0.24;

    // Parallax window pane
    const viewMat = createWindowViewMaterial({ paneW: wW, paneH: wH, wallX: -wz, branch: i % 2 === 1 });
    windowViewMats.push(viewMat);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(wW, wH), viewMat);
    pane.position.set(-halfW + glassZ, winY, wz);
    pane.rotation.y = Math.PI / 2;
    markNoPixelEdge(pane);
    root.add(pane);

    // Sash frame, transom, muntins, architrave & oak sill into staticBatch
    staticBatch.frame(winFrame);
    const fz = glassZ + 0.05;
    const fw = 0.11;
    staticBatch.box(wW, fw, 0.1, sashMat, 0, wH / 2 - fw / 2, fz);
    staticBatch.box(wW, fw, 0.1, sashMat, 0, -wH / 2 + fw / 2, fz);
    staticBatch.box(fw, wH, 0.1, sashMat, -wW / 2 + fw / 2, 0, fz);
    staticBatch.box(fw, wH, 0.1, sashMat, wW / 2 - fw / 2, 0, fz);
    const transomY = wH / 2 - 0.82;
    staticBatch.box(wW, 0.1, 0.1, sashMat, 0, transomY, fz);
    staticBatch.box(0.07, transomY + wH / 2, 0.07, sashMat, 0, (transomY - wH / 2) / 2, fz);
    staticBatch.box(wW, 0.06, 0.07, sashMat, 0, (transomY - wH / 2) / 2, fz);

    const cw = 0.16;
    staticBatch.box(wW + cw * 2, cw, 0.07, trimMat, 0, wH / 2 + cw / 2, 0.035);
    staticBatch.box(cw, wH + cw, 0.07, trimMat, -wW / 2 - cw / 2, cw / 2, 0.035);
    staticBatch.box(cw, wH + cw, 0.07, trimMat, wW / 2 + cw / 2, cw / 2, 0.035);
    staticBatch.box(wW + 0.56, 0.1, 0.62, oakMat, 0, -wH / 2 - 0.05, 0.02);
    staticBatch.box(wW + 0.24, 0.2, 0.06, trimMat, 0, -wH / 2 - 0.2, 0.03);

    const dress = TH.window(i);
    if (dress.fanlight) {
      const fanMatrix = winFrame.clone().multiply(
        new THREE.Matrix4().compose(
          new THREE.Vector3(0, transomY + 0.05, fz + 0.06),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.36, 0, 0)),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      staticBatch.frame(fanMatrix);
      const fh = wH / 2 - transomY - 0.08;
      const fwid = wW - fw * 2 - 0.04;
      staticBatch.box(fwid, 0.07, 0.07, sashMat, 0, 0.035, 0);
      staticBatch.box(fwid, 0.07, 0.07, sashMat, 0, fh - 0.035, 0);
      staticBatch.box(0.07, fh, 0.07, sashMat, -fwid / 2 + 0.035, fh / 2, 0);
      staticBatch.box(0.07, fh, 0.07, sashMat, fwid / 2 - 0.035, fh / 2, 0);

      const fg = new THREE.PlaneGeometry(fwid - 0.1, fh - 0.1);
      fg.translate(0, fh / 2, 0);
      fg.applyMatrix4(fanMatrix);
      fanGlassGeos.push(fg);

      const sillKinds = TH.plants?.sill || [];
      if (dress.plant && sillKinds.length) {
        const kind = sillKinds[sillPlantCount++ % sillKinds.length];
        const sillPlant = createPlant(kind, kind === "bonsai" ? 0.95 : 1.3, 3 + i);
        // Place in world coordinates corresponding to local (0.74, -wH/2, 0.1) in winFrame (rotY = +PI/2)
        sillPlant.position.set(-halfW + 0.1, winY - wH / 2, wz - 0.74);
        sillPlant.rotation.y = Math.PI / 2 + (kind === "pothos" ? 0 : 0.1);
        root.add(sillPlant);
      }
      staticBatch.frame(winFrame);
    }
    if (dress.blind) {
      const drop = dress.blind;
      staticBatch.cyl(0.07, 0.07, wW - 0.1, 8, trimMat, 0, wH / 2 - 0.1, -0.02, 0, 0, Math.PI / 2);
      staticBatch.box(wW - 0.2, drop, 0.02, blindMat, 0, wH / 2 - 0.12 - drop / 2, -0.06);
      staticBatch.box(wW - 0.16, 0.05, 0.05, steelMat, 0, wH / 2 - 0.12 - drop, -0.06);
      staticBatch.box(0.03, 0.22, 0.03, steelMat, 0, wH / 2 - 0.25 - drop, -0.06);
    }
    if (dress.curtains) {
      staticBatch.box(wW + 1.2, 0.05, 0.05, brassMat, 0, wH / 2 + 0.3, 0.16);
      for (const sx of [-1, 1]) {
        for (let f = 0; f < 3; f++) {
          staticBatch.box(0.16, wH + 0.62, 0.07, curtainMat, sx * (wW / 2 + 0.08 + f * 0.13), -0.02, 0.12 + (f % 2) * 0.04);
        }
        staticBatch.box(0.48, 0.06, 0.1, curtainMat, sx * (wW / 2 + 0.21), -0.35, 0.17);
      }
    }

    // Collect window light shaft into single merged mesh
    const toWorld = (lx, ly) => new THREE.Vector3(-halfW, winY + ly, wz - lx);
    const top = dress.blind ? wH / 2 - 0.15 - dress.blind : wH / 2;
    const corners = [
      toWorld(-wW / 2, top),
      toWorld(wW / 2, top),
      toWorld(wW / 2, -wH / 2),
      toWorld(-wW / 2, -wH / 2),
    ];
    const { geometry: shaftGeo, floor } = makeShaftGeometry(corners);
    shaftGeos.push(shaftGeo);
    shaftVolumes.push({ corners, floor });
  });

  if (fanGlassGeos.length) {
    const fanGlassMesh = new THREE.Mesh(
      mergeSimpleGeos(fanGlassGeos),
      new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    markNoPixelEdge(fanGlassMesh);
    root.add(fanGlassMesh);
  }

  let shaftMat = null;
  if (shaftGeos.length) {
    shaftMat = new THREE.MeshBasicMaterial({
      color: 0xfff1c9,
      alphaMap: shaftAlphaTex,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaftMesh = new THREE.Mesh(mergeSimpleGeos(shaftGeos), shaftMat);
    markNoPixelEdge(shaftMesh);
    root.add(shaftMesh);
  }

  // ── PLANT ON A STAND IN THE FRONT-LEFT CORNER ──
  const heroKind = TH.plants?.hero || "monstera";
  const standH = { bonsai: 0.95, fiddle: 0 }[heroKind] ?? 0.62;
  if (standH) {
    staticBatch.frame(null);
    staticBatch.box(0.96, standH, 0.96, oakMat, -halfW + 1.9, standH / 2, halfD - 1.35);
  }
  const heroPlant = createPlant(heroKind, { monstera: 1.9, bonsai: 2.1, snake: 2.0, pothos: 2.4, palm: 1.65, fiddle: 2.0, fern: 2.0 }[heroKind] || 2, 11);
  heroPlant.position.set(-halfW + 1.9, standH, halfD - 1.35);
  heroPlant.rotation.y = 0.8;
  root.add(heroPlant);
  animUpdaters.push((t) => {
    heroPlant.rotation.y = 0.8 + Math.sin(t * 0.45) * 0.05;
  });

  // ── Island benches and their pendant lamps (the lamps dither out when zooming onto a bench) ──
  if (!sharedLampCordGeo) {
    sharedLampCordGeo = registerShared(releaseStaticGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6)));
    sharedLampShadeGeo = registerShared(releaseStaticGeo(new THREE.ConeGeometry(0.56, 0.34, 12)));
    sharedLampBulbGeo = registerShared(releaseStaticGeo(new THREE.SphereGeometry(0.14, 10, 8)));
    sharedLampConeGeo = registerShared(releaseStaticGeo(new THREE.ConeGeometry(2.5, 3.6, 14, 1, true)));
  }
  const lamps = [];
  let baseConeOpacity = 0.045;

  benches.forEach((tb, idx) => {
    staticBatch.frame(new THREE.Matrix4().makeTranslation(tb.x, 0, tb.z));
    // Butcher-block oak tabletop
    staticBatch.box(tb.width, 0.14, tb.depth, oakMat, 0, tb.topY - 0.07, 0);

    // Steel H-frame legs
    const lx = tb.width / 2 - 0.26;
    const lz = tb.depth / 2 - 0.22;
    for (const sx of [-lx, lx]) {
      for (const sz of [-lz, lz]) {
        staticBatch.box(0.12, tb.topY - 0.14, 0.12, steelMat, sx, (tb.topY - 0.14) / 2, sz);
      }
      staticBatch.box(0.1, 0.08, tb.depth - 0.44, steelMat, sx, 0.24, 0);
    }
    staticBatch.box(tb.width - 0.56, 0.06, tb.depth - 0.66, trimMat, 0, 0.24, 0);

    // Under-bench drawer units & brass handles
    for (const dx of [-tb.width / 2 + 1.05, tb.width / 2 - 1.05]) {
      staticBatch.box(1.35, 0.58, tb.depth - 0.34, drawerMat, dx, 0.58, 0);
      staticBatch.box(0.28, 0.05, 0.06, brassMat, dx, 0.72, (tb.depth - 0.34) / 2 + 0.03);
      staticBatch.box(0.28, 0.05, 0.06, brassMat, dx, 0.46, (tb.depth - 0.34) / 2 + 0.03);
    }

    // Recessed metal rail on front bench apron
    staticBatch.box(2.3, 0.34, 0.08, steelMat, 0, 0.64, tb.depth / 2 - 0.16);

    // Per-bench overhead pendant lamp with 4x4 Bayer screen-door transparency when zooming onto benches
    const alphaUniform = { value: 1.0 };
    const cordMat = ditherToonMat(0x3a4958, {}, alphaUniform);
    const lampShadeMat = ditherToonMat(0x3a4958, {}, alphaUniform);
    const bulbMat = ditherToonMat(0xfff0b8, { emissive: 0xffd56b, emissiveIntensity: 0.8 }, alphaUniform);
    const coneMat = new THREE.MeshBasicMaterial({
      color: TH.lamp.cone,
      transparent: true,
      opacity: baseConeOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const lampGroup = new THREE.Group();
    // in a large room the lamp of the first bench hangs off centre, or it would cover boxes of the shelf behind it
    const lampX = tb.x - (idx === 0 && shelves.length && roomWidth > 17 ? 1.35 : 0);
    lampGroup.position.set(lampX, 0, tb.z);

    const cordMesh = new THREE.Mesh(sharedLampCordGeo, cordMat);
    cordMesh.position.y = 4.95 + 0.75;
    const shadeMesh = new THREE.Mesh(sharedLampShadeGeo, lampShadeMat);
    shadeMesh.position.y = 4.95;
    const bulbMesh = new THREE.Mesh(sharedLampBulbGeo, bulbMat);
    bulbMesh.position.y = 4.95 - 0.14;
    const coneMesh = new THREE.Mesh(sharedLampConeGeo, coneMat);
    coneMesh.position.y = 4.95 - 1.96;
    markNoPixelEdge(coneMesh);

    lampGroup.add(cordMesh, shadeMesh, bulbMesh, coneMesh);
    root.add(lampGroup);

    lamps.push({
      group: lampGroup,
      solidMeshes: [cordMesh, shadeMesh, bulbMesh],
      cordMat,
      shadeMat: lampShadeMat,
      bulbMat,
      coneMat,
      alphaUniform,
      alpha: 1.0,
      layer: 0,
      worldPos: new THREE.Vector3(lampX, 4.75, tb.z),
    });

    // Wooden lab stool tucked next to bench (merged into staticBatch!)
    const pulled = idx % 2 === 1 ? 0.35 : 0;
    addStoolToBatch(
      staticBatch,
      tb.x + (idx % 2 === 0 ? -1.4 : 1.55),
      tb.z + tb.depth / 2 + 0.52 + pulled,
      oakMat,
      steelMat,
      0.4 + idx * 0.9,
    );

    // Non-clickable tabletop clutter on spare bench slots
    if (TH.glassware && tb.clutterLocalX !== null && idx % 2 === 0) {
      const upd = buildTableClutter(root, tb.x + tb.clutterLocalX, tb.topY, tb.z, idx);
      animUpdaters.push(upd);
    }
  });

  // ── GPU-ANIMATED FLOATING AMBIENT DUST MOTES (0 CPU loop, 0 per-frame uploads!) ──
  const looseMotes = 50;
  const beamMotes = shaftVolumes.length * 14;
  const moteCount = looseMotes + beamMotes;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    let mx = (Math.random() - 0.5) * (roomWidth - 2);
    let my = 1.2 + Math.random() * 4.2;
    let mz = (Math.random() - 0.5) * (roomDepth - 2);
    if (i >= looseMotes && shaftVolumes.length) {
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
    motePhase[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("aPhase", new THREE.BufferAttribute(motePhase, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xfff3c4) },
      uOpacity: { value: 0.45 },
    },
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.4 + aPhase) * 0.18;
        p.y += cos(uTime * 0.35 + aPhase) * 0.16;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 1.0;
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  markNoPixelEdge(motes);
  root.add(motes);

  // ── CONTACT SHADING: merged into 2 draw calls (linear + blob)! ──
  const aoBand = 1.3;
  aoLinearBatch.add(roomWidth, aoBand, 0.2, (m) => {
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;
    m.position.set(0, 0.01, -halfD + aoBand / 2);
  });
  aoLinearBatch.add(roomDepth, aoBand, 0.2, (m) => {
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.PI / 2;
    m.position.set(-halfW + aoBand / 2, 0.01, 0);
  });
  aoLinearBatch.add(roomWidth, 0.7, 0.16, (m) => m.position.set(0, 0.35, -halfD + 0.09));
  aoLinearBatch.add(roomDepth, 0.7, 0.16, (m) => {
    m.rotation.y = Math.PI / 2;
    m.position.set(-halfW + 0.09, 0.35, 0);
  });
  aoLinearBatch.add(wallH, 1.0, 0.16, (m) => {
    m.rotation.z = -Math.PI / 2;
    m.position.set(-halfW + 0.5, wallH / 2, -halfD + 0.095);
  });
  aoLinearBatch.add(wallH, 1.0, 0.16, (m) => {
    m.rotation.y = Math.PI / 2;
    m.rotation.z = Math.PI / 2;
    m.position.set(-halfW + 0.095, wallH / 2, -halfD + 0.5);
  });

  const floorBlob = (x, z, w, d, o = 0.28) =>
    aoBlobBatch.add(w, d, o, (m) => {
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.012, z);
    });
  for (const [idx, tb] of benches.entries()) {
    floorBlob(tb.x, tb.z, tb.width + 0.9, tb.depth + 0.9, 0.3);
    floorBlob(tb.x + (idx % 2 === 0 ? -1.4 : 1.4), tb.z + tb.depth / 2 + 0.52, 0.95, 0.95, 0.22);
  }
  floorBlob(-halfW + 1.9, halfD - 1.35, 1.5, 1.5);
  for (const bx of shelfXs) floorBlob(bx, -halfD + 0.6, 3.3, 1.3, 0.26);
  for (const s of shelves) floorBlob(s.x, -halfD + 0.6, s.width + 0.7, 1.3, 0.26);

  // ── SET DRESSING: shares staticBatch & palette with the room shell! ──
  const decor = buildDecor({
    root,
    batch: staticBatch,
    palette,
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
    posterX,
    backFree,
    shelves,
    mats: { oak: oakMat, steel: steelMat, trim: trimMat, brass: brassMat, wainscot: wainscotMat, drawer: drawerMat },
    floorBlob,
  });

  // Finalize the unified static room + decor batch AND both AO batches!
  staticBatch.build(root);
  const aoLinearMat = aoLinearBatch.build(root);
  const aoBlobMat = aoBlobBatch.build(root);

  const sc = Math.max(roomWidth, roomDepth) * 0.72;
  const { hemiLight, keyLight, fillLight, pointLights } = lights;
  let appliedDark = null;

  /** Update ONLY this room's own materials, textures, and palette (safe to run off-stage while idle). */
  function applyRoomTheme(dark) {
    appliedDark = dark;
    const winLayers = makeWindowLayers(dark);
    floorMat.map = getFloorTexture(dark, TH.floor);
    floorMat.needsUpdate = true;
    for (const vm of windowViewMats) setWindowViewLayers(vm, winLayers, dark);

    wallMat.color.setHex(tv(TH.wall, dark));
    wainscotMat.color.setHex(tv(TH.wainscot, dark));
    trimMat.color.setHex(tv(TH.trim, dark));
    slabMat.color.setHex(tv(TH.slab, dark));
    oakMat.color.setHex(tv(TH.oak, dark));
    drawerMat.color.setHex(tv(TH.drawer, dark));
    // as dark as it is on the map, once the light of the room is on it
    if (TH.bezel) bezelMat.color.setHex(tv(TH.bezel, dark)).convertSRGBToLinear().multiplyScalar(dark ? 2.6 : 1.3);
    // a screen dims a little in the dark, but its light shows more
    for (const m of screenMats) m.color.setScalar(dark ? 0.84 : 1);
    if (glowMat) glowMat.opacity = dark ? 0.5 : 0.14;
    sashMat.color.setHex(tv(TH.sash, dark));
    blindMat.color.setHex(tv(TH.blind, dark));
    if (TH.curtain) curtainMat.color.setHex(tv(TH.curtain, dark));
    shadeMat.color.setHex(tv(TH.shade, dark));
    doorMat.color.setHex(tv(TH.door || TH.trim, dark));
    outsideMat.color.setHex(new THREE.Color(tv(TH.wall, dark)).multiplyScalar(dark ? 0.9 : 0.88).getHex());

    if (door) {
      const NB = getTheme(door.theme, door.variant || 0);
      const dim = (v) => new THREE.Color(v).multiplyScalar(dark ? 0.8 : 0.86).getHex();
      if (glimpseWallMat.map) glimpseWallMat.map.dispose();
      if (glimpseFloorMat.map) glimpseFloorMat.map.dispose();
      glimpseWallMat.map = makeGlimpseWallTexture(dim(tv(NB.wall, dark)), dim(tv(NB.wainscot, dark)), dim(tv(NB.trim, dark)));
      glimpseFloorMat.map = getFloorTexture(dark, NB.floor, [glimpseW / (roomWidth / 11), glimpseD / (roomDepth / 10)]);
      glimpseFloorMat.color.setScalar(dark ? 0.8 : 0.86);
      glimpseCeilMat.color.setHex(dim(tv(NB.slab, dark)));
      doorFillMat.color.setHex(new THREE.Color(dim(tv(NB.wall, dark))).multiplyScalar(0.8).getHex());
      glimpseWallMat.needsUpdate = true;
      glimpseFloorMat.needsUpdate = true;
    }

    decor.applyTheme(dark);
    // Sync every flat-colored static room + decor material into the 1D palette texture in one 512-byte upload!
    palette.sync();

    baseConeOpacity = dark ? 0.11 : 0.045;
    const shadeHex = tv(TH.shade, dark);
    const bulbEmissive = dark ? 1.5 : 0.75;
    for (const lamp of lamps) {
      lamp.shadeMat.color.setHex(shadeHex);
      lamp.bulbMat.emissiveIntensity = bulbEmissive;
      lamp.coneMat.opacity = baseConeOpacity * lamp.alpha;
    }
    moteMat.uniforms.uOpacity.value = dark ? 0.55 : 0.38;
    if (shaftMat) {
      shaftMat.color.setHex(tv(TH.shaft.color, dark));
      shaftMat.opacity = tv(TH.shaft.opacity, dark);
    }
    const aoScale = dark ? 1.35 : 1.0;
    if (aoLinearMat) aoLinearMat.uniforms.uDarkScale.value = aoScale;
    if (aoBlobMat) aoBlobMat.uniforms.uDarkScale.value = aoScale;
  }

  /** Apply this room's background and persistent scene light rig (only when active on stage). */
  function applySceneLighting(dark) {
    scene.background = new THREE.Color(tv(TH.bg, dark));
    scene.fog = null;
    setCelTheme(dark);

    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.camera.updateProjectionMatrix();

    hemiLight.color.setHex(tv(TH.hemi.sky, dark));
    hemiLight.groundColor.setHex(tv(TH.hemi.ground, dark));
    hemiLight.intensity = tv(TH.hemi.power, dark);

    keyLight.color.setHex(tv(TH.key.color, dark));
    keyLight.intensity = tv(TH.key.power, dark);
    fillLight.intensity = tv(TH.fill, dark);

    const lampPower = tv(TH.lamp.power, dark);
    for (let i = 0; i < pointLights.length; i++) {
      const pt = pointLights[i];
      if (i < benches.length) {
        pt.position.set(benches[i].x, 4.4, benches[i].z);
        pt.color.setHex(TH.lamp.color);
        pt.intensity = lampPower;
      } else {
        pt.intensity = 0;
      }
    }
  }

  function applyTheme(dark) {
    applyRoomTheme(dark);
    applySceneLighting(dark);
  }

  function activate(dark) {
    if (appliedDark !== dark) applyRoomTheme(dark);
    applySceneLighting(dark);
  }

  function dispose() {
    decor.dispose();
    palette.dispose();
    // Dispose architectural materials that were only referenced via palette slots
    for (const m of [
      floorMat, wallMat, wainscotMat, trimMat, slabMat, oakMat, steelMat, drawerMat,
      brassMat, sashMat, blindMat, curtainMat, shadeMat, doorMat, doorGlassMat,
      darkTrimMat, darkFrameMat, eraserMat, chalkMat, clockFaceMat, redHandMat,
      wbEraserMat, bezelMat, ...wbMarkerMats, glimpseWallMat, glimpseFloorMat, glimpseCeilMat,
      doorFillMat,
    ]) {
      m.dispose();
    }
    for (const lamp of lamps) {
      lamp.cordMat.dispose();
      lamp.shadeMat.dispose();
      lamp.bulbMat.dispose();
      lamp.coneMat.dispose();
    }
    disposeObjectTree(root);
    if (root.parent) root.parent.remove(root);
    else scene.remove(root);
  }

  const lampProj = new THREE.Vector3();

  /**
   * Smoothly dither-fade overhead pendant lamps when zooming in on benches so they never block
   * apparatuses while keeping the benches warmly lit.
   */
  function updateLamps(camera, zoomRatio, dt, reducedMotion = false) {
    if (!lamps.length || !camera) return false;
    let moving = false;
    const smooth = reducedMotion ? 1 : Math.min(1, dt * 11);
    for (const lamp of lamps) {
      lampProj.copy(lamp.worldPos).project(camera);
      const centerDist = Math.hypot(lampProj.x, lampProj.y);
      const centerBias = Math.max(0, 1 - centerDist / 0.85);
      const startZ = 1.22 - centerBias * 0.14;
      const benchZ = 1.85 - centerBias * 0.2;
      let target = 1.0;
      if (zoomRatio > startZ) {
        const tBench = Math.min(1, (zoomRatio - startZ) / Math.max(0.1, benchZ - startZ));
        const ghostFloor = 0.22 - centerBias * 0.08;
        target = 1.0 - tBench * (1.0 - ghostFloor);
        if (zoomRatio > 2.35) {
          const tClose = Math.min(1, (zoomRatio - 2.35) / 0.55);
          target *= 1.0 - tClose;
        }
      }
      if (Math.abs(target - lamp.alpha) > 0.002) {
        lamp.alpha += (target - lamp.alpha) * smooth;
        if (Math.abs(target - lamp.alpha) <= 0.002) lamp.alpha = target;
        else moving = true;
      }
      const a = lamp.alpha;
      lamp.alphaUniform.value = a;
      lamp.coneMat.opacity = baseConeOpacity * a;
      const show = a > 0.015;
      lamp.group.visible = show;
      if (show) {
        const wantLayer = a < 0.99 ? NO_PIXEL_EDGE_LAYER : 0;
        if (lamp.layer !== wantLayer) {
          lamp.layer = wantLayer;
          for (const mesh of lamp.solidMeshes) mesh.layers.set(wantLayer);
        }
      }
    }
    return moving;
  }

  return {
    root,
    board,
    doorHit,
    doorAnchor: door ? new THREE.Vector3(doorX, doorH + 0.95, -halfD + 0.1) : null,
    applyRoomTheme,
    applyTheme,
    activate,
    updateLamps,
    updateLanguage() {},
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
      moteMat.uniforms.uTime.value = t;
      for (const vm of windowViewMats) vm.uniforms.uTime.value = t;
      for (const fn of animUpdaters) fn(t);
      decor.update(t);
    },
  };
}
