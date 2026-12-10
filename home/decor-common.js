// Labs · home/decor-common.js
// Shared pieces for the room decoration: the geometry batcher, pixel-art canvas textures, and
// builders used by more than one theme (bookcases, shelving, framed pictures, the cat, the waste
// bin, floor cables, bench-top notebooks). The themes themselves live in decor-<theme>.js.

import { toonMat, markNoPixelEdge, registerShared, releaseStaticGeo } from "./cel.js";

const texCache = new Map();
export function cachedTex(key, buildFn) {
  let t = texCache.get(key);
  if (!t) {
    t = registerShared(buildFn());
    texCache.set(key, t);
  }
  return t;
}

/**
 * 1D palette DataTexture (LinearEncoding so raw RGB matches MeshToonMaterial.color bit-for-bit).
 * Merges every untextured flat-colored static material in a room into 1 single draw call while
 * preserving instant light/dark theme switching via sync() (512-byte texture upload).
 */
export class ThemePalette {
  constructor(size = 128) {
    this.size = size;
    this.data = new Uint8Array(size * 4);
    this.data.fill(255);
    this.tex = new THREE.DataTexture(this.data, size, 1, THREE.RGBAFormat);
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.encoding = THREE.LinearEncoding;
    this.tex.needsUpdate = true;
    this.material = toonMat(0xffffff, { map: this.tex });
    this.matToSlot = new Map();
    this.slots = [];
  }

  canBatch(mat) {
    return (
      mat &&
      mat.isMeshToonMaterial &&
      !mat.map &&
      !mat.emissiveMap &&
      !mat.transparent &&
      !mat.vertexColors &&
      (mat.emissiveIntensity || 0) === 0 &&
      mat.side === THREE.FrontSide &&
      this.slots.length < this.size
    );
  }

  slotFor(mat) {
    let idx = this.matToSlot.get(mat);
    if (idx !== undefined) return idx;
    idx = this.slots.length;
    this.slots.push(mat);
    this.matToSlot.set(mat, idx);
    this._writeSlot(idx, mat.color);
    this.tex.needsUpdate = true;
    return idx;
  }

  _writeSlot(idx, color) {
    const o = idx * 4;
    this.data[o + 0] = Math.round(color.r * 255);
    this.data[o + 1] = Math.round(color.g * 255);
    this.data[o + 2] = Math.round(color.b * 255);
    this.data[o + 3] = 255;
  }

  sync() {
    for (let i = 0; i < this.slots.length; i++) {
      this._writeSlot(i, this.slots[i].color);
    }
    this.tex.needsUpdate = true;
  }

  dispose() {
    this.tex.dispose();
    this.material.dispose();
    this.matToSlot.clear();
    this.slots.length = 0;
  }
}

// ─────────────────────────────────────────────────────────── helpers

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

export function pixelTex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.encoding = THREE.sRGBEncoding;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * Collects transformed geometries per material and merges them into one indexed mesh per material.
 * - Preserves index buffers (2x-4x fewer vertices than toNonIndexed)
 * - When given a ThemePalette, collapses all flat-colored MeshToonMaterials into 1 draw call
 * - When given vertexColorMatSingle/Double, bakes flat colors into vertex color attributes
 */
export class DecorBatch {
  constructor(palette = null, opts = {}) {
    this.palette = palette;
    this.vertexColorMatSingle = opts.vertexColorMatSingle || null;
    this.vertexColorMatDouble = opts.vertexColorMatDouble || null;
    this.groups = new Map();
    this.base = new THREE.Matrix4();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
  }

  frame(m) {
    this.base = m ? m.clone() : new THREE.Matrix4();
    return this;
  }

  geo(geometry, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geometry.clone();
    geometry.dispose();
    this._e.set(rx, ry, rz);
    this._q.setFromEuler(this._e);
    this._m.compose(this._p.set(x, y, z), this._q, this._s.set(sx, sy, sz));
    this._m.premultiply(this.base);
    g.applyMatrix4(this._m);

    let targetMat = mat;
    let paletteSlot = -1;
    let bakeColor = null;

    if (this.palette && this.palette.canBatch(mat)) {
      paletteSlot = this.palette.slotFor(mat);
      targetMat = this.palette.material;
    } else if (
      (this.vertexColorMatSingle || this.vertexColorMatDouble) &&
      mat &&
      mat.isMeshToonMaterial &&
      !mat.map &&
      !mat.emissiveMap &&
      !mat.transparent &&
      (mat.emissiveIntensity || 0) === 0
    ) {
      const vcMat = mat.side === THREE.DoubleSide ? this.vertexColorMatDouble : this.vertexColorMatSingle;
      if (vcMat) {
        targetMat = vcMat;
        bakeColor = mat.color;
      }
    }

    if (!this.groups.has(targetMat)) this.groups.set(targetMat, []);
    this.groups.get(targetMat).push({ g, paletteSlot, bakeColor });
  }

  box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    this.geo(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  }

  cyl(rTop, rBot, h, seg, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    this.geo(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, x, y, z, rx, ry, rz);
  }

  build(parent, opts = {}) {
    const castShadow = opts.castShadow ?? true;
    const receiveShadow = opts.receiveShadow ?? true;
    const meshes = [];
    for (const [mat, list] of this.groups) {
      let totalVerts = 0;
      let totalIndices = 0;
      const needsColors = !!mat.vertexColors;
      for (const item of list) {
        const g = item.g;
        const vc = g.attributes.position.count;
        totalVerts += vc;
        totalIndices += g.index ? g.index.count : vc;
      }
      const pos = new Float32Array(totalVerts * 3);
      const nor = new Float32Array(totalVerts * 3);
      const uv = new Float32Array(totalVerts * 2);
      const col = needsColors ? new Float32Array(totalVerts * 3) : null;
      const idxArr = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

      let vOff = 0;
      let iOff = 0;
      const invPal = this.palette ? 1 / this.palette.size : 0;

      for (const { g, paletteSlot, bakeColor } of list) {
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vOff * 3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, vOff * 3);
        if (paletteSlot >= 0) {
          const u = (paletteSlot + 0.5) * invPal;
          for (let i = 0; i < vc; i++) {
            uv[(vOff + i) * 2] = u;
            uv[(vOff + i) * 2 + 1] = 0.5;
          }
        } else if (g.attributes.uv) {
          uv.set(g.attributes.uv.array, vOff * 2);
        }
        if (col) {
          const r = bakeColor ? bakeColor.r : 1;
          const gr = bakeColor ? bakeColor.g : 1;
          const b = bakeColor ? bakeColor.b : 1;
          for (let i = 0; i < vc; i++) {
            const o = (vOff + i) * 3;
            col[o] = r;
            col[o + 1] = gr;
            col[o + 2] = b;
          }
        }
        if (g.index) {
          const srcIdx = g.index.array;
          for (let i = 0; i < srcIdx.length; i++) idxArr[iOff + i] = srcIdx[i] + vOff;
          iOff += srcIdx.length;
        } else {
          for (let i = 0; i < vc; i++) idxArr[iOff + i] = vOff + i;
          iOff += vc;
        }
        vOff += vc;
        g.dispose();
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      merged.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      if (col) merged.setAttribute("color", new THREE.BufferAttribute(col, 3));
      merged.setIndex(new THREE.BufferAttribute(idxArr, 1));
      releaseStaticGeo(merged);

      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}

// ─────────────────────────────────────────────────────────── textures

export function drawPeriodicTable() {
  return cachedTex("periodicTable", () => {
    const { c, ctx } = canvas(240, 152);
  ctx.fillStyle = "#f3eee1";
  ctx.fillRect(0, 0, 240, 152);
  ctx.fillStyle = "#14202b";
  ctx.fillRect(0, 0, 240, 13);
  ctx.fillStyle = "#f3eee1";
  for (let i = 0; i < 9; i++) ctx.fillRect(74 + i * 10, 5, 7, 3);
  const cw = 12;
  const ch = 12;
  const ox = 12;
  const oy = 20;
  const has = (p, g) => {
    if (p === 1) return g === 1 || g === 18;
    if (p <= 3) return g <= 2 || g >= 13;
    return true;
  };
  const colour = (p, g) => {
    if (g === 1) return "#f2a490";
    if (g === 2) return "#f7c59f";
    if (g >= 3 && g <= 12) return p >= 6 && g === 3 ? "#b8dcae" : "#9cc6e6";
    if (g === 18) return "#c7b6e6";
    return "#f6dd8a";
  };
  const cell = (x, y, col, seed) => {
    ctx.fillStyle = "#14202b";
    ctx.fillRect(x, y, cw - 1, ch - 1);
    ctx.fillStyle = col;
    ctx.fillRect(x + 1, y + 1, cw - 3, ch - 3);
    ctx.fillStyle = "#14202b";
    ctx.fillRect(x + 3, y + 4, 2 + (seed % 2), 3);
    if (seed % 3) ctx.fillRect(x + 6, y + 5, 2, 2);
    ctx.fillRect(x + 2, y + 2, 1, 1);
  };
  for (let p = 1; p <= 7; p++) {
    for (let g = 1; g <= 18; g++) {
      if (!has(p, g)) continue;
      cell(ox + (g - 1) * cw, oy + (p - 1) * ch, colour(p, g), p * 31 + g * 7);
    }
  }
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 14; i++) {
      cell(ox + (i + 3) * cw, oy + 7 * ch + 6 + r * ch, "#b8dcae", r * 17 + i * 5);
    }
  }
    return pixelTex(c);
  });
}

export const PORTRAITS = {
  galileo: { name: "GALILEO GALILEI", hair: "#d9d4c8", beard: true, coat: "#2b2520" },
  curie: { name: "MARIE CURIE", hair: "#4a3628", bun: true, coat: "#1d1b1f" },
  maxwell: { name: "J. C. MAXWELL", hair: "#3a2a20", beard: true, coat: "#1f2329" },
  meitner: { name: "LISE MEITNER", hair: "#8f8a84", bun: true, coat: "#2a2730" },
  noether: { name: "EMMY NOETHER", hair: "#3a2c22", glasses: true, coat: "#283343" },
  hilbert: { name: "DAVID HILBERT", hair: "#b9ada0", beard: "short", glasses: true, hat: "panama", coat: "#2f3036" },
  gauss: { name: "C. F. GAUSS", hair: "#e6e1d6", cap: true, coat: "#2b2f3a" },
  euler: { name: "LEONHARD EULER", hair: "#efeae0", ringlets: true, coat: "#3a2b22" },
  lovelace: { name: "ADA LOVELACE", hair: "#2b2018", ringlets: true, coat: "#3b2742" },
  turing: { name: "ALAN TURING", hair: "#3b2a1e", coat: "#4a4f45" },
  hopper: { name: "GRACE HOPPER", hair: "#cfc9c0", glasses: true, coat: "#1f2a44" },
};

export function drawPortrait(p) {
  return cachedTex(`portrait:${p.name}`, () => {
    const { c, ctx } = canvas(64, 80);
  const bg = ["#5b4a3a", "#544436", "#4c3d31", "#43362c", "#3b3028"];
  bg.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, i * 16, 64, 16);
  });
  // Shoulders
  ctx.fillStyle = p.coat;
  ctx.fillRect(12, 58, 40, 22);
  ctx.fillRect(16, 54, 32, 6);
  ctx.fillStyle = "#e9e1d0";
  ctx.fillRect(28, 54, 8, 6);
  // Head
  ctx.fillStyle = "#d9b08c";
  ctx.fillRect(22, 24, 20, 26);
  ctx.fillRect(20, 28, 24, 18);
  ctx.fillStyle = "#c19573";
  ctx.fillRect(38, 28, 6, 18);
  // Hair
  ctx.fillStyle = p.hair;
  if (p.beard === "short") {
    // Trimmed beard and moustache
    ctx.fillRect(20, 26, 3, 8);
    ctx.fillRect(41, 26, 3, 8);
    ctx.fillRect(22, 44, 20, 5);
    ctx.fillRect(25, 49, 14, 4);
    ctx.fillRect(27, 41, 10, 2);
  } else if (p.beard) {
    ctx.fillRect(22, 22, 20, 4);
    ctx.fillRect(20, 26, 3, 10);
    ctx.fillRect(41, 26, 3, 10);
    ctx.fillRect(22, 42, 20, 12);
    ctx.fillRect(25, 52, 14, 4);
  } else {
    ctx.fillRect(20, 20, 24, 8);
    ctx.fillRect(18, 24, 4, p.ringlets ? 26 : 16);
    ctx.fillRect(42, 24, 4, p.ringlets ? 26 : 16);
    if (p.bun) ctx.fillRect(26, 14, 12, 7);
    if (p.ringlets) {
      ctx.fillRect(16, 40, 4, 10);
      ctx.fillRect(44, 40, 4, 10);
    }
    if (p.cap) {
      ctx.fillStyle = "#1c1a24";
      ctx.fillRect(19, 15, 26, 8);
      ctx.fillRect(22, 12, 20, 4);
    }
  }
  // Eyes, mouth
  ctx.fillStyle = "#2a1f18";
  ctx.fillRect(26, 33, 3, 2);
  ctx.fillRect(35, 33, 3, 2);
  if (!p.beard) ctx.fillRect(29, 44, 6, 1);
  if (p.hat === "panama") {
    // White summer hat with a dark band
    ctx.fillStyle = "#efe9da";
    ctx.fillRect(14, 21, 36, 4);
    ctx.fillRect(20, 10, 24, 12);
    ctx.fillStyle = "#d9d1bd";
    ctx.fillRect(14, 24, 36, 1);
    ctx.fillStyle = "#26232a";
    ctx.fillRect(20, 18, 24, 3);
  }
  if (p.glasses) {
    ctx.strokeStyle = "#2a1f18";
    ctx.lineWidth = 1;
    ctx.strokeRect(24.5, 31.5, 6, 5);
    ctx.strokeRect(33.5, 31.5, 6, 5);
    ctx.fillRect(30, 33, 4, 1);
  }
    return pixelTex(c);
  });
}

export function drawNamePlate(name) {
  return cachedTex(`nameplate:${name}`, () => {
    const { c, ctx } = canvas(160, 20);
  ctx.fillStyle = "#c9a24e";
  ctx.fillRect(0, 0, 160, 20);
  ctx.fillStyle = "#8a6a2c";
  ctx.fillRect(0, 18, 160, 2);
  ctx.fillStyle = "#2a1f12";
  ctx.font = "bold 12px 'Space Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, 80, 10);
    return pixelTex(c);
  });
}

export function drawThemePoster(theme) {
  return cachedTex(`poster:${theme}`, () => {
    const { c, ctx } = canvas(192, 72);
  if (theme === "math") {
    // Golden rectangles (squares peeled off in turn) with the spiral of quarter arcs
    ctx.fillStyle = "#f3eee1";
    ctx.fillRect(0, 0, 192, 72);
    const fills = ["#f6dd8a", "#9cc6e6", "#f2a490", "#b8dcae", "#c7b6e6", "#f6dd8a", "#9cc6e6"];
    let rx = 51;
    let ry = 8;
    let rw = 56 * 1.618;
    let rh = 56;
    const arcs = [];
    for (let i = 0; i < 7; i++) {
      let sx;
      let sy;
      let s;
      const k = i % 4;
      if (k === 0) (s = rh), (sx = rx), (sy = ry), (rx += s), (rw -= s);
      else if (k === 1) (s = rw), (sx = rx), (sy = ry), (ry += s), (rh -= s);
      else if (k === 2) (s = rh), (sx = rx + rw - s), (sy = ry), (rw -= s);
      else (s = rw), (sx = rx), (sy = ry + rh - s), (rh -= s);
      ctx.fillStyle = fills[i];
      ctx.fillRect(Math.round(sx), Math.round(sy), Math.round(s), Math.round(s));
      ctx.strokeStyle = "#14202b";
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(sx) + 0.5, Math.round(sy) + 0.5, Math.round(s), Math.round(s));
      const centre = [[sx + s, sy + s], [sx, sy + s], [sx, sy], [sx + s, sy]][k];
      arcs.push([centre[0], centre[1], s, Math.PI + (k * Math.PI) / 2]);
    }
    ctx.strokeStyle = "#e8553d";
    ctx.lineWidth = 2;
    for (const [ax, ay, r, a0] of arcs) {
      ctx.beginPath();
      ctx.arc(ax, ay, r, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  } else if (theme === "xr") {
    // Wireframe torus on a dark ground
    ctx.fillStyle = "#14202b";
    ctx.fillRect(0, 0, 192, 72);
    ctx.strokeStyle = "rgba(140,203,235,0.9)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(96, 36, 70 - i * 7, 22 - i * 2.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#ffd23f";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(96 + Math.cos(a) * 50, 36 + Math.sin(a) * 15, 6 + Math.abs(Math.sin(a)) * 6, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme === "generic") {
    // Blueprint of the lab floor: rooms, benches and a door swing
    ctx.fillStyle = "#24508f";
    ctx.fillRect(0, 0, 192, 72);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    for (let x = 0; x < 192; x += 8) ctx.fillRect(x, 0, 1, 72);
    for (let y = 0; y < 72; y += 8) ctx.fillRect(0, y, 192, 1);
    ctx.strokeStyle = "#eaf2ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 8, 172, 56);
    ctx.beginPath();
    ctx.moveTo(70, 8);
    ctx.lineTo(70, 40);
    ctx.moveTo(126, 64);
    ctx.lineTo(126, 30);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const [x, y] of [[20, 18], [20, 40], [82, 18], [138, 40]]) ctx.strokeRect(x + 0.5, y + 0.5, 36, 10);
    ctx.beginPath();
    ctx.arc(70, 52, 12, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(150, 14, 22, 3);
    ctx.fillRect(150, 20, 14, 2);
  } else {
    // Prism and visible spectrum with absorption lines
    ctx.fillStyle = "#14202b";
    ctx.fillRect(0, 0, 192, 72);
    ctx.fillStyle = "#f3eee1";
    ctx.fillRect(0, 33, 26, 2);
    ctx.strokeStyle = "#f3eee1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(26.5, 50.5);
    ctx.lineTo(38.5, 18.5);
    ctx.lineTo(50.5, 50.5);
    ctx.closePath();
    ctx.stroke();
    for (let x = 0; x < 120; x++) {
      const hue = 270 - (x / 120) * 270;
      ctx.fillStyle = `hsl(${hue}, 85%, 58%)`;
      const spread = 4 + (x / 120) * 10;
      ctx.fillRect(62 + x, 34 - spread, 1, spread * 2);
    }
    ctx.fillStyle = "rgba(232,240,255,0.5)";
    for (let x = 44; x < 62; x++) ctx.fillRect(x, 33 - (x - 44) * 0.2, 1, 2 + (x - 44) * 0.4);
    ctx.fillStyle = "#14202b";
    for (const fx of [18, 41, 66, 71, 98]) ctx.fillRect(62 + fx, 18, 1, 32);
    ctx.fillStyle = "rgba(243,238,225,0.8)";
    for (let i = 0; i <= 4; i++) ctx.fillRect(62 + i * 30, 56, 1, 4);
    ctx.fillRect(62, 60, 121, 1);
  }
    return pixelTex(c);
  });
}

export function drawPegboard() {
  return cachedTex("pegboard", () => {
    const { c, ctx } = canvas(96, 64);
  ctx.fillStyle = "#cfae82";
  ctx.fillRect(0, 0, 96, 64);
  ctx.fillStyle = "#93744f";
  for (let y = 3; y < 64; y += 5) for (let x = 3; x < 96; x += 5) ctx.fillRect(x, y, 1, 1);
    return pixelTex(c);
  });
}

export function drawSign(kind) {
  return cachedTex(`sign:${kind}`, () => {
    const { c, ctx } = canvas(16, 16);
  ctx.fillStyle = kind === "fire" ? "#d9503f" : "#1f8a4c";
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = "#ffffff";
  if (kind === "fire") {
    // Extinguisher pictogram
    ctx.fillRect(6, 5, 4, 8);
    ctx.fillRect(7, 3, 2, 2);
    ctx.fillRect(9, 3, 3, 1);
    ctx.fillRect(11, 4, 1, 3);
  } else {
    // Eyewash: eye with water arcs
    ctx.fillRect(4, 9, 8, 1);
    ctx.fillRect(5, 8, 6, 3);
    ctx.fillStyle = "#1f8a4c";
    ctx.fillRect(7, 8, 2, 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(4, 4, 1, 2);
    ctx.fillRect(8, 3, 1, 2);
    ctx.fillRect(11, 4, 1, 2);
  }
    return pixelTex(c);
  });
}

export function drawTiles() {
  return cachedTex("tiles", () => {
    const { c, ctx } = canvas(32, 16);
  ctx.fillStyle = "#eef2f4";
  ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = "#c3ccd4";
  for (let x = 0; x < 32; x += 8) ctx.fillRect(x, 0, 1, 16);
  for (let y = 0; y < 16; y += 8) ctx.fillRect(0, y, 32, 1);
    return pixelTex(c, true);
  });
}

export function drawNotebookPage(kind = "wave") {
  return cachedTex(`notebook:${kind}`, () => {
    const { c, ctx } = canvas(48, 64);
  ctx.fillStyle = "#f8f6ee";
  ctx.fillRect(0, 0, 48, 64);
  ctx.fillStyle = kind === "geometry" ? "#d3dde8" : "#b5cde4";
  if (kind === "geometry") {
    for (let y = 0; y < 64; y += 4) ctx.fillRect(0, y, 48, 1);
    for (let x = 0; x < 48; x += 4) ctx.fillRect(x, 0, 1, 64);
  } else {
    for (let y = 8; y < 64; y += 4) ctx.fillRect(0, y, 48, 1);
    ctx.fillStyle = "#e8a49c";
    ctx.fillRect(7, 0, 1, 64);
  }
  const r = rng(12);
  ctx.fillStyle = "#4a5866";
  for (let y = 9; y < (kind === "list" ? 60 : 40); y += 4) {
    let x = kind === "list" ? 14 : 10;
    if (kind === "list") {
      ctx.fillRect(10, y - 3, 2, 2);
      if (r() > 0.4) {
        ctx.fillStyle = "#23935a";
        ctx.fillRect(10, y - 3, 2, 2);
        ctx.fillStyle = "#4a5866";
      }
    }
    while (x < 42) {
      const w = 2 + Math.floor(r() * 6);
      ctx.fillRect(x, y - 2, w, 1);
      x += w + 2;
      if (r() > 0.85) break;
    }
  }
  ctx.fillStyle = "#e8553d";
  if (kind === "geometry") {
    // A circle through a triangle's vertices
    ctx.strokeStyle = "#e8553d";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(26, 50, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#3d6f9e";
    ctx.beginPath();
    ctx.moveTo(26, 40);
    ctx.lineTo(35, 55);
    ctx.lineTo(17, 55);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === "wave") {
    // A quick sketch of a damped oscillation
    for (let x = 10; x < 44; x++) {
      const t = (x - 10) / 34;
      ctx.fillRect(x, Math.round(52 - Math.sin(t * 14) * 7 * Math.exp(-t * 2.2)), 1, 1);
    }
  }
    return pixelTex(c);
  });
}

export function drawScopeGrid() {
  return cachedTex("scopeGrid", () => {
    const { c, ctx } = canvas(48, 36);
  ctx.fillStyle = "#0f2a1e";
  ctx.fillRect(0, 0, 48, 36);
  ctx.fillStyle = "#245a40";
  for (let x = 0; x < 48; x += 8) ctx.fillRect(x, 0, 1, 36);
  for (let y = 2; y < 36; y += 8) ctx.fillRect(0, y, 48, 1);
  ctx.fillStyle = "#3b8a63";
  ctx.fillRect(24, 0, 1, 36);
  ctx.fillRect(0, 18, 48, 1);
    return pixelTex(c);
  });
}

export function drawScopeTrace() {
  return cachedTex("scopeTrace", () => {
    const { c, ctx } = canvas(64, 36);
  ctx.clearRect(0, 0, 64, 36);
  ctx.fillStyle = "#8dffbf";
  for (let x = 0; x < 64; x++) {
    const y = Math.round(18 - Math.sin((x / 64) * Math.PI * 4) * 11);
    ctx.fillRect(x, y, 1, 2);
  }
    return pixelTex(c, true);
  });
}

export function drawLaptopScreen() {
  return cachedTex("laptopScreen", () => {
    const { c, ctx } = canvas(64, 40);
  ctx.fillStyle = "#10202e";
  ctx.fillRect(0, 0, 64, 40);
  ctx.strokeStyle = "#8ccbeb";
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(32, 20, 15, i * 3.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(32, 20, i * 3.4, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(2, 2, 10, 2);
  ctx.fillRect(2, 36, 18, 2);
    return pixelTex(c);
  });
}

// ─────────────────────────────────────────────────────────── shared builders
// Every builder takes the kit context `k` made by buildDecor (decor3d.js): the batch, the wall
// frames and groups, the theme-aware palette `p`, the room's own materials `mats`, and helpers.

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A decoration choice: the room's own (room.decor[key] in benches.js), else one derived from its id. */
export function pickAccent(k, key, options) {
  const own = k.accent?.[key];
  if (own && options.includes(own)) return own;
  return options[hashStr(`${k.roomId}:${key}`) % options.length];
}

/** Matrix for a local frame at (x, y, z) turned by ry about the vertical. */
export function at(x, y, z, ry = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(1, 1, 1),
  );
}

/** A sheet taped to a wall (group/frame: k.backGroup/k.backFrame or k.leftGroup/k.leftFrame). */
export function poster(k, group, frame, w, h, tex, x, y, z = 0.025) {
  k.plane(group, w, h, k.posterMat(tex), x, y, z, true);
  k.batch.frame(frame);
  for (const [dx, dy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    k.batch.box(0.12, 0.05, 0.005, k.p.cream, x + dx * (w / 2 - 0.03), y + dy * (h / 2 - 0.025), z + 0.005, 0, 0, dx * dy * 0.6);
  }
}

/** A picture in a frame: "wood", "black" (with a white mount) or "steel". */
export function framed(k, group, frame, w, h, tex, x, y, style = "wood", z = 0.03) {
  const { batch, p, mats } = k;
  batch.frame(frame);
  const fm = style === "black" ? p.rubber : style === "steel" ? mats.steel : p.darkWood;
  batch.box(w + 0.14, h + 0.14, 0.05, fm, x, y, z);
  if (style === "black") batch.box(w + 0.06, h + 0.06, 0.054, p.white, x, y, z);
  k.plane(group, w, h, k.posterMat(tex), x, y, z + 0.03, true);
}

/** Portrait on the left wall at world z, with a name plate. style "gilt" or "black". */
export function portrait(k, z, who, style = "gilt", y = 3.6) {
  const { batch, p, mats, L, leftGroup, leftFrame } = k;
  const person = PORTRAITS[who] || PORTRAITS.galileo;
  const x = L(z);
  batch.frame(leftFrame);
  if (style === "gilt") {
    batch.box(1.0, 1.24, 0.06, p.darkWood, x, y, 0.03);
    batch.box(0.9, 1.14, 0.065, mats.brass, x, y, 0.03);
    k.plane(leftGroup, 0.82, 1.04, k.posterMat(drawPortrait(person)), x, y, 0.066, true);
  } else {
    batch.box(0.94, 1.16, 0.05, p.rubber, x, y, 0.025);
    batch.box(0.86, 1.08, 0.054, p.white, x, y, 0.025);
    k.plane(leftGroup, 0.66, 0.84, k.posterMat(drawPortrait(person)), x, y + 0.03, 0.056, true);
  }
  const py = y - 0.72;
  k.plane(leftGroup, 0.6, 0.075, k.posterMat(drawNamePlate(person.name)), x, py, 0.04, true);
  batch.frame(leftFrame);
  batch.box(0.62, 0.09, 0.02, style === "gilt" ? p.darkWood : p.rubber, x, py, 0.025);
}

/** Waste bin against the left wall at world z, with crumpled paper (one ball missed). */
export function wasteBin(k, z) {
  const { batch, p, mats, L, leftFrame, halfW } = k;
  batch.frame(leftFrame);
  batch.cyl(0.21, 0.18, 0.5, 12, mats.steel, L(z), 0.25, 0.32);
  batch.cyl(0.19, 0.19, 0.01, 12, p.rubber, L(z), 0.46, 0.32);
  batch.geo(new THREE.IcosahedronGeometry(0.07, 0), p.paper, L(z) - 0.05, 0.5, 0.3);
  batch.geo(new THREE.IcosahedronGeometry(0.06, 0), p.paper, L(z) + 0.06, 0.49, 0.36, 0.5, 0.3, 0);
  batch.geo(new THREE.IcosahedronGeometry(0.065, 0), p.paper, L(z) - 0.3, 0.06, 0.62, 0.3, 0.8, 0);
  k.floorBlob(-halfW + 0.32, z, 0.7, 0.7, 0.22);
}

/**
 * Power for a bench: a power strip on the front-left leg of the bench nearest to world z, a plug in
 * it, and its cable down to the floor, across it and into a socket on the left wall at z.
 */
export function floorCable(k, outletZ) {
  const { batch, p, L, leftFrame, halfW, benches } = k;
  if (!benches.length) return;
  const nearBench = benches.reduce((a, b) => (Math.abs(b.z - outletZ) < Math.abs(a.z - outletZ) ? b : a), benches[0]);
  // Power strip on the front face of the bench's front-left leg (the side the camera sees), with a
  // plug in its lower socket; the cable drops from the plug to the floor and runs to the wall
  const lx = nearBench.x - nearBench.width / 2 + 0.26;
  const zf = nearBench.z + nearBench.depth / 2 - 0.22 + 0.06;
  batch.frame(null);
  batch.box(0.11, 0.38, 0.05, p.white, lx, 0.56, zf + 0.025);
  for (const y of [0.64, 0.49]) batch.box(0.06, 0.07, 0.012, p.rubber, lx, y, zf + 0.052);
  batch.box(0.03, 0.03, 0.012, p.red, lx, 0.72, zf + 0.052);
  batch.box(0.07, 0.08, 0.06, p.rubber, lx, 0.49, zf + 0.085);
  const x0 = lx;
  // The cable: a centripetal curve (no overshoot), then sampled and kept above the floor
  const ctrl = [
    new THREE.Vector3(x0, 0.45, zf + 0.1),
    new THREE.Vector3(x0 - 0.02, 0.24, zf + 0.15),
    new THREE.Vector3(x0 - 0.12, 0.04, zf + 0.26),
    new THREE.Vector3(x0 - 0.45, 0.024, zf + 0.36),
    new THREE.Vector3((x0 - halfW) / 2 - 0.2, 0.024, (zf + outletZ) / 2 + 0.3),
    new THREE.Vector3(-halfW + 0.6, 0.024, outletZ - 0.15),
    new THREE.Vector3(-halfW + 0.24, 0.05, outletZ),
    new THREE.Vector3(-halfW + 0.15, 0.24, outletZ),
  ];
  const pts = new THREE.CatmullRomCurve3(ctrl, false, "centripetal").getPoints(32);
  for (const q of pts) q.y = Math.max(0.024, q.y);
  batch.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), 28, 0.022, 5, false), p.rubber, 0, 0, 0);
  // Wall socket with the plug in it
  batch.frame(leftFrame);
  batch.box(0.16, 0.22, 0.03, p.white, L(outletZ), 0.32, 0.095);
  batch.box(0.09, 0.11, 0.07, p.rubber, L(outletZ), 0.31, 0.14);
}

let catMats = null;
// Bend at each tail joint: round the rump, then straight along the side
const TAIL_BEND = [0, 0.5, 0.5, 0.5, 0.08, 0.05, 0.05, 0.05, 0.05];
const CAT_HEAD_Y = 0.3;
function getCatMats() {
  if (catMats) return catMats;
  catMats = {
    vc: registerShared(toonMat(0xffffff, { vertexColors: true })),
    ginger: registerShared(toonMat(0xf0a45e)),
    stripe: registerShared(toonMat(0xd9833f)),
    white: registerShared(toonMat(0xfbf4ea)),
    pink: registerShared(toonMat(0xf2a0a6)),
    mouth: registerShared(toonMat(0x9a4848)),
    ink: registerShared(toonMat(0x2a1f1c)),
    iris: registerShared(toonMat(0xd9a63a)),
    shine: registerShared(new THREE.MeshBasicMaterial({ color: 0xffffff })),
  };
  return catMats;
}

/**
 * A grown ginger cat lying in the sphinx pose ("loaf").
 * Uses vertex-color batching (1 draw call per animated part) and merges the 6 stationary base
 * tail segments directly into the body (8-9 draw calls, ~1,100 tris instead of 27 draw calls / 5,304 tris).
 */
export function createCat() {
  const m = getCatMats();
  const vcOpts = { vertexColorMatSingle: m.vc };
  const cat = new THREE.Group();
  const body = new THREE.Group();
  cat.add(body);
  const b = new DecorBatch(null, vcOpts);
  // Body: a long, settled loaf with haunches; a neck and white bib; front paws tucked forward
  b.geo(new THREE.SphereGeometry(0.2, 10, 8), m.ginger, -0.06, 0.14, 0, 0, 0, 0, 1.45, 0.7, 0.8);
  for (const z of [-0.05, 0.05]) b.geo(new THREE.SphereGeometry(0.1, 8, 6), m.ginger, -0.2, 0.11, z, 0, 0, 0, 1.3, 1.0, 1.0);
  b.geo(new THREE.SphereGeometry(0.09, 8, 6), m.ginger, 0.17, 0.2, 0);
  b.geo(new THREE.SphereGeometry(0.085, 8, 6), m.white, 0.19, 0.12, 0, 0, 0, 0, 0.8, 1.1, 1.0);
  for (const z of [-0.055, 0.055]) b.geo(new THREE.SphereGeometry(0.04, 6, 5), m.white, 0.29, 0.03, z, 0, 0, 0, 1.7, 0.6, 0.9);

  // Tail: first 6 joints are stationary and merged into body; only the last 3 joints animate
  const seg = 0.075;
  const last = TAIL_BEND.length - 1;
  const firstMoving = last - 2;
  const joints = new Array(TAIL_BEND.length).fill(null);

  const curM = new THREE.Matrix4().compose(
    new THREE.Vector3(-0.33, 0.045, 0.03),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2),
    new THREE.Vector3(1, 1, 1),
  );
  const stepTrans = new THREE.Matrix4().makeTranslation(seg, 0, 0);
  const stepRot = new THREE.Matrix4();

  for (let n = 0; n < firstMoving; n++) {
    if (n) curM.multiply(stepTrans);
    stepRot.makeRotationY(TAIL_BEND[n]);
    curM.multiply(stepRot);
    const r = 0.034 - n * 0.0015;
    b.frame(curM);
    b.geo(new THREE.SphereGeometry(r, 6, 5), m.ginger, 0, 0, 0);
    b.geo(new THREE.CylinderGeometry(r - 0.0015, r, seg, 6), m.ginger, seg / 2, 0, 0, 0, 0, Math.PI / 2);
  }
  b.build(body);

  // Attach moving tail tip (last 3 joints) at the exact end of the static tail base
  curM.multiply(stepTrans);
  const tipRoot = new THREE.Group();
  curM.decompose(tipRoot.position, tipRoot.quaternion, tipRoot.scale);
  cat.add(tipRoot);
  let parent = tipRoot;
  for (let n = firstMoving; n <= last; n++) {
    const j = new THREE.Group();
    if (n > firstMoving) j.position.x = seg;
    j.rotation.y = TAIL_BEND[n];
    parent.add(j);
    const r = 0.034 - n * 0.0015;
    const tb = new DecorBatch(null, vcOpts);
    tb.geo(new THREE.SphereGeometry(r, 6, 5), n === last ? m.white : m.ginger, 0, 0, 0);
    if (n < last) tb.geo(new THREE.CylinderGeometry(r - 0.0015, r, seg, 6), n === last - 1 ? m.white : m.ginger, seg / 2, 0, 0, 0, 0, Math.PI / 2);
    tb.build(j);
    joints[n] = j;
    parent = j;
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0.27, CAT_HEAD_Y, 0);
  cat.add(head);
  const h = new DecorBatch(null, vcOpts);
  h.geo(new THREE.SphereGeometry(0.115, 12, 8), m.ginger, 0, 0, 0, 0, 0, 0, 0.98, 0.88, 1.0);
  for (const z of [-0.06, 0.06]) h.geo(new THREE.SphereGeometry(0.05, 8, 6), m.ginger, 0.035, -0.045, z);
  for (const z of [-0.023, 0.023]) h.geo(new THREE.SphereGeometry(0.037, 7, 5), m.white, 0.086, -0.042, z, 0, 0, 0, 0.95, 0.75, 1.0);
  h.geo(new THREE.SphereGeometry(0.024, 6, 5), m.white, 0.075, -0.07, 0, 0, 0, 0, 1.0, 0.7, 1.0);
  h.geo(new THREE.SphereGeometry(0.013, 6, 4), m.pink, 0.116, -0.024, 0, 0, 0, 0, 0.8, 0.7, 1.2);
  for (const z of [-0.016, 0, 0.016]) h.box(0.04, 0.006, 0.009, m.stripe, 0.04, 0.093, z, 0, 0, -0.5);
  for (const z of [-0.042, 0.042]) h.geo(new THREE.TorusGeometry(0.018, 0.004, 4, 7, Math.PI), m.ink, 0.096, 0.012, z, 0, Math.PI / 2 + (z > 0 ? -0.5 : 0.5), Math.PI);
  h.build(head);

  const eyes = new THREE.Group();
  head.add(eyes);
  const e = new DecorBatch(null, vcOpts);
  for (const z of [-0.042, 0.042]) {
    const turn = z > 0 ? -0.5 : 0.5;
    const nx = Math.cos(turn);
    const nz = -Math.sin(turn);
    e.geo(new THREE.SphereGeometry(0.025, 7, 5), m.iris, 0.088, 0.012, z, 0, turn, 0, 0.4, 0.62, 1.15);
    e.box(0.004, 0.026, 0.007, m.ink, 0.088 + nx * 0.01, 0.012, z + nz * 0.01, 0, turn, 0);
  }
  e.build(eyes);
  const sb = new DecorBatch();
  for (const z of [-0.042, 0.042]) {
    sb.box(0.004, 0.006, 0.006, m.shine, 0.1, 0.021, z + (z > 0 ? 0.005 : -0.002));
  }
  for (const sm of sb.build(eyes, { castShadow: false, receiveShadow: false })) markNoPixelEdge(sm);

  const mouth = new THREE.Group();
  mouth.position.set(0.1, -0.062, 0);
  head.add(mouth);
  const mb = new DecorBatch(null, vcOpts);
  mb.geo(new THREE.SphereGeometry(0.022, 7, 5), m.mouth, 0, -0.01, 0, 0, 0, 0, 0.6, 1.0, 1.0);
  mb.geo(new THREE.SphereGeometry(0.012, 6, 4), m.pink, 0.007, -0.018, 0, 0, 0, 0, 0.6, 0.6, 1.0);
  mb.build(mouth);
  mouth.scale.set(1, 0.001, 1);
  mouth.visible = false;

  const ears = [];
  for (const z of [-0.058, 0.058]) {
    const ear = new THREE.Group();
    ear.position.set(-0.01, 0.075, z);
    ear.rotation.x = z > 0 ? 0.26 : -0.26;
    head.add(ear);
    const eb = new DecorBatch(null, vcOpts);
    eb.geo(new THREE.ConeGeometry(0.046, 0.1, 7), m.ginger, 0, 0.045, 0, 0, 0, 0, 0.7, 1, 1);
    eb.geo(new THREE.ConeGeometry(0.027, 0.066, 6), m.pink, 0.015, 0.036, 0, 0, 0, 0, 0.45, 1, 1);
    eb.build(ear);
    ears.push(ear);
  }
  cat.userData.parts = { body, head, eyes, mouth, ears, joints };
  return cat;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The lab cat, in the sphinx pose. On a 46-second cycle it is awake (looking round the room,
 * blinking, its tail tip swaying), grows drowsy, sleeps with its head lowered and slower breaths,
 * then wakes with a yawn. An ear twitches now and then. Each room's cat is out of step with the others.
 */
export function catNap(k, group, x, y, z, rotY = -0.25) {
  const cat = createCat();
  cat.position.set(x, y, z - 0.05);
  cat.rotation.y = rotY;
  cat.scale.setScalar(1.15);
  group.add(cat);
  const { body, head, eyes, mouth, ears, joints } = cat.userData.parts;
  // Head turned toward the viewer (the camera looks from +x, +z), within what a neck allows
  const face = Math.max(-0.9, Math.min(0.9, -Math.PI / 4 - rotY));
  const phase = hashStr(k.roomId) % 46;
  k.animators.push((t) => {
    const c = (t + phase) % 46;
    const awake = 1 - smooth(26, 29, c) + smooth(43.5, 45, c);
    const asleep = 1 - awake;
    const yawn = smooth(42, 42.6, c) * (1 - smooth(43.6, 44.4, c));
    const breath = Math.sin(t * (1.9 - asleep * 0.7));
    body.scale.set(1, 1 + breath * (0.03 + asleep * 0.02), 1 + breath * 0.015);
    const look = Math.sin(c * 0.33) * 0.45 + (c % 11 > 9.6 ? 0.25 : 0);
    head.rotation.y = face + look * awake;
    head.rotation.z = -0.3 * asleep + 0.35 * yawn;
    head.rotation.x = Math.sin(c * 0.5) * 0.08 * awake;
    head.position.y = CAT_HEAD_Y - 0.05 * asleep;
    mouth.visible = yawn > 0.01;
    if (mouth.visible) mouth.scale.y = 0.001 + yawn;
    const blink = c % 4.3 < 0.14 ? 0 : 1;
    const eyeScale = awake * blink * (1 - yawn);
    eyes.visible = eyeScale > 0.02;
    if (eyes.visible) eyes.scale.set(1, eyeScale, 1);
    // Tail: the last joints sway when awake; a quick flick now and then
    const flick = (t + phase) % 7 < 0.5 ? Math.sin(((t + phase) % 7) * 25) * 0.25 : 0;
    const sway = (Math.sin(t * 1.6) * 0.18 + flick) * (0.15 + 0.85 * awake);
    for (let n = joints.length - 3; n < joints.length; n++) {
      const k = n - (joints.length - 4);
      joints[n].rotation.y = TAIL_BEND[n] + sway * k * 0.6;
      joints[n].rotation.z = Math.max(0, Math.sin(t * 1.6)) * 0.12 * awake * k;
    }
    const q = ((t + phase) % 9) / 9;
    ears[1].rotation.x = 0.3 + (q > 0.96 ? Math.sin((q - 0.96) * 300) * 0.4 : 0);
    ears[0].rotation.x = -0.3 - 0.12 * asleep;
  });
  return cat;
}

/**
 * Runs fn(r, bench, idx) with the batch framed on the spare slot of a bench. which: "odd" (the
 * benches without the room's own tabletop clutter), "even", or "all".
 */
export function eachSpareSlot(k, fn, which = "odd") {
  k.benches.forEach((tb, idx) => {
    if (tb.clutterLocalX === null) return;
    if ((which === "odd" && idx % 2 === 0) || (which === "even" && idx % 2 === 1)) return;
    const r = rng(7 + idx * 13);
    k.batch.frame(at(tb.x + tb.clutterLocalX, tb.topY, tb.z + 0.05, (r() - 0.5) * 0.5));
    fn(r, tb, idx);
  });
}

/** Open notebook with a pencil, in the current frame. */
export function notebook(k, pageMat, x = 0, z = 0, cover = k.p.blue) {
  const { batch, p } = k;
  batch.box(0.72, 0.012, 0.5, cover, x, 0.006, z);
  batch.box(0.34, 0.02, 0.46, pageMat, x - 0.175, 0.02, z, 0, 0, 0.03);
  batch.box(0.34, 0.02, 0.46, pageMat, x + 0.175, 0.02, z, 0, 0, -0.03);
  batch.box(0.02, 0.016, 0.33, p.yellow, x + 0.2, 0.045, z + 0.08, 0, 0.7, 0);
  batch.box(0.022, 0.018, 0.04, p.coral, x + 0.31, 0.045, z - 0.04, 0, 0.7, 0);
}

/**
 * Wooden bookcase on the back wall at x = bx: books flush with the front, leaning books, flat
 * stacks, a globe and jars. opts.binders: lever-arch binders on the bottom shelf; opts.top:
 * "boxes" (storage boxes) or "bust" (a plaster bust and rolled charts).
 */
export function woodBookcase(k, bx, seed, opts = {}) {
  const { batch, p, mats, backFrame } = k;
  const { oak, brass } = mats;
  const { paper, rubber, blue, glassBlue, card, cream, shelfBack, white } = p;
  const bookMats = opts.bookMats || p.bookMats;
  const r = rng(101 + seed * 7 + k.roomId.length);
  batch.frame(backFrame);
  const z0 = 0.5;
  batch.box(0.08, 3.6, 0.72, oak, bx - 1.31, 1.8, z0);
  batch.box(0.08, 3.6, 0.72, oak, bx + 1.31, 1.8, z0);
  batch.box(2.7, 0.08, 0.72, oak, bx, 3.56, z0);
  batch.box(2.7, 0.14, 0.72, oak, bx, 0.07, z0);
  batch.box(2.54, 3.44, 0.03, shelfBack, bx, 1.86, z0 - 0.34);
  const rowsY = [0.14, 1.0, 1.86, 2.72];
  for (let i = 1; i < 4; i++) batch.box(2.54, 0.05, 0.66, oak, bx, rowsY[i] - 0.025, z0);
  rowsY.forEach((yb, row) => {
    const front = z0 + 0.3;
    let x = bx - 1.22;
    const xEnd = bx + 1.22;
    if (row === 0 && opts.binders) {
      while (x < xEnd - 0.17) {
        const bw = 0.17;
        const m = bookMats[Math.floor(r() * bookMats.length)];
        batch.box(bw - 0.01, 0.72, 0.56, m, x + bw / 2, yb + 0.36, front - 0.28);
        batch.box(0.09, 0.14, 0.01, paper, x + bw / 2, yb + 0.48, front + 0.005);
        batch.box(0.03, 0.03, 0.01, rubber, x + bw / 2, yb + 0.2, front + 0.005);
        x += bw;
        if (r() > 0.8) x += 0.18;
      }
      return;
    }
    while (x < xEnd - 0.1) {
      const roll = r();
      if (roll > 0.9 && xEnd - x > 0.65) {
        let y = yb;
        const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const bh = 0.06 + r() * 0.04;
          const bw = 0.5 + r() * 0.1;
          batch.box(bw, bh, 0.44, bookMats[Math.floor(r() * bookMats.length)], x + 0.3, y + bh / 2, front - 0.22, 0, (r() - 0.5) * 0.25, 0);
          y += bh;
        }
        if (row === 3 && r() > 0.3) {
          batch.geo(new THREE.SphereGeometry(0.15, 10, 8), blue, x + 0.3, y + 0.22, front - 0.24);
          batch.box(0.04, 0.08, 0.04, brass, x + 0.3, y + 0.04, front - 0.24);
        }
        x += 0.66;
      } else if (roll > 0.82 && xEnd - x > 0.3) {
        if (r() > 0.5 && !opts.noJars) {
          batch.cyl(0.09, 0.09, 0.24, 10, glassBlue, x + 0.13, yb + 0.12, front - 0.2);
          batch.cyl(0.095, 0.095, 0.04, 10, rubber, x + 0.13, yb + 0.26, front - 0.2);
        } else {
          const bh = 0.6;
          batch.box(0.1, bh, 0.46, bookMats[Math.floor(r() * bookMats.length)], x + 0.2, yb + bh / 2 - 0.03, front - 0.23, 0, 0, 0.3);
        }
        x += 0.3;
      } else {
        const bw = 0.07 + r() * 0.08;
        const bh = 0.5 + r() * 0.26;
        const bd = 0.4 + r() * 0.14;
        const m = bookMats[Math.floor(r() * bookMats.length)];
        batch.box(bw - 0.008, bh, bd, m, x + bw / 2, yb + bh / 2, front - bd / 2);
        // Gilt bands on old leather spines
        if (opts.gilt && r() > 0.45) {
          batch.box(bw - 0.004, 0.02, 0.01, brass, x + bw / 2, yb + bh * 0.82, front + 0.002);
          batch.box(bw - 0.004, 0.02, 0.01, brass, x + bw / 2, yb + bh * 0.2, front + 0.002);
        }
        x += bw;
      }
    }
  });
  if (opts.top === "bust") {
    // Plaster bust on a plinth, and rolled charts in a box
    batch.box(0.5, 0.12, 0.4, oak, bx - 0.55, 3.66, z0);
    batch.box(0.44, 0.22, 0.26, white, bx - 0.55, 3.83, z0);
    batch.cyl(0.07, 0.08, 0.12, 8, white, bx - 0.55, 4.0, z0);
    batch.geo(new THREE.SphereGeometry(0.15, 10, 8), white, bx - 0.55, 4.18, z0, 0, 0, 0, 0.9, 1.1, 1);
    batch.box(0.5, 0.36, 0.4, card, bx + 0.45, 3.78, z0);
    for (let i = 0; i < 4; i++) batch.cyl(0.04, 0.04, 0.62, 8, i % 2 ? cream : paper, bx + 0.32 + i * 0.09, 3.95, z0 + (i % 2) * 0.06, 0.12 * (i - 1.5), 0, 0.08 * (i - 1.5));
  } else {
    batch.box(0.82, 0.48, 0.56, card, bx - 0.62, 3.84, z0);
    batch.box(0.82, 0.03, 0.08, cream, bx - 0.62, 4.09, z0);
    batch.box(0.32, 0.16, 0.01, paper, bx - 0.62, 3.86, z0 + 0.285);
    batch.box(0.66, 0.36, 0.5, card, bx + 0.25, 3.78, z0 + 0.02, 0, 0.12, 0);
    batch.box(0.26, 0.12, 0.01, paper, bx + 0.22, 3.8, z0 + 0.275, 0, 0.12, 0);
    batch.box(0.5, 0.26, 0.4, card, bx + 0.25, 4.09, z0 + 0.02, 0, -0.1, 0);
  }
}

/**
 * Open steel shelving on the back wall at x = bx. fill(level, yTop, x0, x1, zc, r) places what
 * stands on each deck (levels 0–3 plus 4 = the top); the batch is framed on the back wall.
 */
export function metalRack(k, bx, seed, fill) {
  const { batch, p, mats, backFrame } = k;
  const r = rng(301 + seed * 11 + k.roomId.length);
  batch.frame(backFrame);
  const z0 = 0.46;
  const w = 2.5;
  const d = 0.62;
  const h = 3.3;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) batch.box(0.05, h, 0.05, mats.steel, bx + sx * (w / 2 - 0.025), h / 2, z0 + sz * (d / 2 - 0.025));
    // Diagonal brace on each end
    batch.box(0.02, Math.hypot(h * 0.5, d), 0.02, mats.steel, bx + sx * (w / 2 - 0.025), h * 0.5, z0, Math.atan2(d, h * 0.5), 0, 0);
  }
  const levels = [0.1, 0.92, 1.74, 2.56, h];
  levels.forEach((y, i) => {
    batch.box(w, 0.035, d, p.scopeCase, bx, y, z0);
    batch.box(w, 0.06, 0.02, mats.steel, bx, y - 0.01, z0 + d / 2);
    fill(i, y + 0.0175, bx - w / 2 + 0.08, bx + w / 2 - 0.08, z0, r);
  });
  k.floorBlob(bx, -k.halfD + 0.55, 3.0, 1.1, 0.24);
}

/** Cardboard box with tape and a label, in the current frame. */
export function cardboardBox(k, w, h, d, x, y, z, ry = 0, label = true) {
  const { batch, p } = k;
  batch.box(w, h, d, p.card, x, y + h / 2, z, 0, ry, 0);
  batch.box(w + 0.004, 0.012, 0.08, p.cream, x, y + h + 0.002, z, 0, ry, 0);
  if (label) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const fx = x + s * (d / 2 + 0.004);
    const fz = z + c * (d / 2 + 0.004);
    batch.box(Math.min(0.22, w * 0.5), Math.min(0.12, h * 0.4), 0.006, p.paper, fx, y + h * 0.55, fz, 0, ry, 0);
  }
}

/**
 * Glazed cabinet against the back wall, centred at x = cx: carcass, two glass doors with brass
 * knobs. contents(s, cz, shelfY) fills it (s scales with width). Returns the top height.
 */
export function glassCabinet(k, cx, cabW, contents) {
  const { batch, p, mats, backFrame, backGroup, halfD } = k;
  const { oak, brass } = mats;
  batch.frame(backFrame);
  const cz = 0.42;
  const cd = 0.62;
  const ch = 1.04;
  batch.box(cabW, 0.08, cd - 0.04, p.rubber, cx, 0.04, cz - 0.02);
  batch.box(0.05, ch - 0.08, cd, oak, cx - cabW / 2 + 0.025, 0.08 + (ch - 0.08) / 2, cz);
  batch.box(0.05, ch - 0.08, cd, oak, cx + cabW / 2 - 0.025, 0.08 + (ch - 0.08) / 2, cz);
  batch.box(cabW - 0.1, ch - 0.08, 0.02, p.shelfBack, cx, 0.08 + (ch - 0.08) / 2, cz - cd / 2 + 0.01);
  batch.box(cabW - 0.1, 0.04, cd - 0.06, oak, cx, 0.1, cz);
  batch.box(cabW - 0.1, 0.03, cd - 0.08, oak, cx, 0.57, cz - 0.01);
  batch.box(cabW + 0.08, 0.05, cd + 0.06, oak, cx, ch + 0.025, cz);
  const fz = cz + cd / 2 - 0.01;
  for (const sd of [-1, 1]) {
    const dx = cx + (sd * (cabW - 0.1)) / 4;
    const dw = (cabW - 0.1) / 2;
    batch.box(dw, 0.05, 0.03, oak, dx, 0.1, fz);
    batch.box(dw, 0.05, 0.03, oak, dx, ch - 0.03, fz);
    batch.box(0.05, ch - 0.1, 0.03, oak, dx - dw / 2 + 0.025, ch / 2 + 0.03, fz);
    batch.box(0.05, ch - 0.1, 0.03, oak, dx + dw / 2 - 0.025, ch / 2 + 0.03, fz);
    batch.box(0.04, 0.04, 0.04, brass, cx + sd * 0.06, 0.6, fz + 0.03);
  }
  contents(cabW / 2.2, cz);
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.16, depthWrite: false });
  const glass = k.plane(backGroup, cabW - 0.12, ch - 0.12, glassMat, cx, ch / 2 + 0.03, fz + 0.005);
  glass.receiveShadow = false;
  k.floorBlob(cx, -halfD + cz, cabW + 0.5, cd + 0.5, 0.3);
  return { top: ch + 0.05, cz };
}

/** Thin glowing strip (LEDs, screens) that ignores lighting; colours swap with the theme. */
export function glowStrip(k, group, w, h, d, x, y, z, light, dark) {
  const m = new THREE.MeshBasicMaterial({ color: light });
  k.themedBasic.push([m, light, dark]);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  markNoPixelEdge(mesh);
  group.add(mesh);
  return mesh;
}

/** Rod between world-or-frame points a and b (THREE.Vector3), in the current frame. */
export function rod(k, mat, a, b, radius = 0.006, seg = 4) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(radius, radius, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  k.batch.geo(g, mat, 0, 0, 0);
}

/** A warm lamp bulb (emissive) and, at night, a soft light cone (avoids extra dynamic PointLights). */
export function lampGlow(k, group, x, y, z, { radius = 0.06, light = 0.35, dark = 1.5, reach = 4.5, color = 0xffc070 } = {}) {
  const bulbMat = toonMat(0xfff0c8, { emissive: 0xffc46b, emissiveIntensity: light });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), bulbMat);
  bulb.position.set(x, y, z);
  group.add(bulb);
  const coneH = Math.min(1.6, reach * 0.34);
  const coneR = Math.min(0.95, reach * 0.2);
  const coneMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(coneR, coneH, 12, 1, true), coneMat);
  cone.position.set(x, y - coneH / 2 - radius * 0.5, z);
  cone.visible = false;
  markNoPixelEdge(cone);
  group.add(cone);
  k.onTheme((isDark) => {
    bulbMat.emissiveIntensity = isDark ? dark : light;
    cone.visible = isDark;
  });
  return { bulb, cone };
}
