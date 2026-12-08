// Labs · home/windowview.js
// "Through the glass" view for the lab windows: a parallax shader that stacks pixel-art layers
// (sky, distant hills, rooftops with an observatory dome, an optional tree branch) at different
// depths behind the pane. The layers shift against the window frame as the camera orbits, so a
// window reads as an opening into a world outside rather than a picture on the wall. Everything is
// clipped to the pane, so nothing can poke out above the wall from steep camera angles.
//
// Layers are authored for the default isometric view (rIso) and only the difference from that view
// is applied, so the composition looks as designed at rest and drifts plausibly when orbiting.

import { registerShared } from "./cel.js";

const PX = 32; // texels per world unit (chunky, matches the sprite-stacked props)

// Layer placement in pane-local world units: tile width, bottom y, height, parallax depth.
const SKY = { w: 8, y0: -5, h: 10, k: 1.25 };
const FAR = { w: 10, y0: -6, h: 7, k: 0.7 };
const NEAR = { w: 12, y0: -6, h: 7.5, k: 0.36 };
const BRANCH = { x0: -0.6, y0: -0.4, w: 4, h: 4, k: 0.12 };

// Deterministic PRNG so every window and every reload shows the same town.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasFor(layer) {
  const c = document.createElement("canvas");
  c.width = Math.round(layer.w * PX);
  c.height = Math.round(layer.h * PX);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  // World y (pane-local) → canvas row; canvas rows grow downward.
  const row = (y) => Math.round((layer.y0 + layer.h - y) * PX);
  return { c, ctx, row };
}

function finish(c, wrapX) {
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = wrapX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function drawSky(dark) {
  const { c, ctx, row } = canvasFor(SKY);
  const W = c.width;
  // Banded pixel gradient: zenith → horizon (horizon sits around y = -0.8 at rest).
  const bands = dark
    ? ["#08101f", "#0b1528", "#0f1b33", "#14233f", "#1a2b4a", "#22355a"]
    : ["#6fb6e6", "#7fc0ec", "#8fc9f0", "#a2d3f3", "#b8def6", "#cfe9f9"];
  const top = 5;
  const bottom = -1.2;
  const step = (top - bottom) / bands.length;
  ctx.fillStyle = bands[0];
  ctx.fillRect(0, 0, W, c.height);
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, row(top - i * step), W, c.height);
  }

  const r = rng(dark ? 77 : 41);
  if (dark) {
    // Stars: single pixels, a few four-point sparkles
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(r() * W);
      const y = row(-0.6 + r() * 5.4);
      ctx.fillStyle = r() > 0.7 ? "#ffffff" : "#9fb4d8";
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = "#eaf2ff";
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(r() * W);
      const y = row(0.4 + r() * 4);
      ctx.fillRect(x - 2, y, 5, 1);
      ctx.fillRect(x, y - 2, 1, 5);
    }
    // Crescent moon with a soft halo
    const mx = Math.round(W * 0.3);
    const my = row(1.1);
    ctx.fillStyle = "rgba(200,220,255,0.10)";
    ctx.beginPath();
    ctx.arc(mx, my, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bands[2];
    ctx.beginPath();
    ctx.arc(mx + 4, my - 3, 7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Sun glow low on one side, then chunky pixel clouds with flat shaded undersides
    const sx = Math.round(W * 0.72);
    const sy = row(1.6);
    ctx.fillStyle = "rgba(255,248,220,0.35)";
    ctx.fillRect(sx - 14, sy - 14, 28, 28);
    ctx.fillStyle = "rgba(255,250,232,0.6)";
    ctx.fillRect(sx - 9, sy - 9, 18, 18);
    ctx.fillStyle = "#fffbe8";
    ctx.fillRect(sx - 5, sy - 5, 10, 10);
    const clouds = [
      [0.08, 2.4, 1.0],
      [0.45, 0.9, 0.8],
      [0.62, 3.3, 1.2],
      [0.88, 1.7, 0.7],
    ];
    for (const [fx, cy, s] of clouds) {
      const x = Math.round(fx * W);
      const y = row(cy);
      const w = Math.round(46 * s);
      const h = Math.round(9 * s);
      ctx.fillStyle = "#dbeaf5";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + 3, y - h + 2, w - 6, h);
      ctx.fillRect(x + Math.round(w * 0.2), y - h - 4, Math.round(w * 0.38), h);
      ctx.fillRect(x + Math.round(w * 0.5), y - h - 1, Math.round(w * 0.3), h);
    }
  }
  return finish(c, true);
}

function drawFar(dark) {
  const { c, ctx, row } = canvasFor(FAR);
  const W = c.width;
  const r = rng(dark ? 9 : 8);
  // Rolling hills plus a hazy distant town, one flat colour so it reads as atmosphere.
  const hill = dark ? "#16223a" : "#b3c7d8";
  const town = dark ? "#1b2944" : "#a5bbcf";
  ctx.fillStyle = hill;
  for (let x = 0; x < W; x++) {
    const u = (x / W) * Math.PI * 2;
    const y = -0.9 + Math.sin(u * 2) * 0.22 + Math.sin(u * 5 + 1.3) * 0.08;
    ctx.fillRect(x, row(y), 1, c.height);
  }
  ctx.fillStyle = town;
  let x = 0;
  while (x < W) {
    const bw = 5 + Math.floor(r() * 9);
    const bh = 0.15 + r() * 0.55;
    ctx.fillRect(x, row(-1.0 + bh), bw, c.height);
    if (dark && r() > 0.45) {
      ctx.fillStyle = "rgba(255,214,120,0.55)";
      ctx.fillRect(x + 2, row(-1.0 + bh * 0.6), 1, 1);
      ctx.fillStyle = town;
    }
    x += bw + (r() > 0.7 ? 4 + Math.floor(r() * 10) : 0);
  }
  // A thin campanile, because the lab is in Italy
  const tx = Math.round(W * 0.58);
  ctx.fillRect(tx, row(0.15), 4, c.height);
  ctx.fillRect(tx - 1, row(0.22), 6, 2);
  ctx.fillRect(tx + 1, row(0.34), 2, 4);
  return finish(c, true);
}

function drawNear(dark) {
  const { c, ctx, row } = canvasFor(NEAR);
  const W = c.width;
  const r = rng(dark ? 23 : 22);
  const wall = dark ? ["#111a29", "#141f30", "#0f1724"] : ["#e6d8c3", "#d9c7ae", "#e9e0d2"];
  const shade = dark ? "#0b121d" : "#b9a68c";
  const roof = dark ? "#0d1522" : "#c47e5e";
  const roofDark = dark ? "#0a101a" : "#a5654a";
  const winDay = "#6f8aa3";
  const winNight = ["#ffd27a", "#ffc861", "#1a2536", "#1a2536", "#ffe3a3"];

  let x = 0;
  let idx = 0;
  while (x < W) {
    const bw = 30 + Math.floor(r() * 34);
    const top = -1.2 + r() * 0.55;
    const ty = row(top);
    ctx.fillStyle = wall[idx % wall.length];
    ctx.fillRect(x, ty, bw, c.height);
    // Right-hand shaded strip gives each block a bit of volume
    ctx.fillStyle = shade;
    ctx.fillRect(x + bw - 3, ty, 3, c.height);
    // Terracotta pitched roof (stepped pixels)
    ctx.fillStyle = roof;
    const peak = 5 + Math.floor(r() * 4);
    for (let s = 0; s < peak; s++) {
      ctx.fillRect(x + s * 2 - 1, ty - s, bw - s * 4 + 2, 1);
    }
    ctx.fillStyle = roofDark;
    ctx.fillRect(x - 1, ty, bw + 2, 1);
    // Windows in a grid
    for (let wy = ty + 5; wy < ty + 60; wy += 9) {
      for (let wx = x + 4; wx < x + bw - 6; wx += 8) {
        ctx.fillStyle = dark ? winNight[Math.floor(r() * winNight.length)] : winDay;
        ctx.fillRect(wx, wy, 3, 4);
      }
    }
    // Chimney on some roofs
    if (r() > 0.5) {
      ctx.fillStyle = dark ? "#0d1522" : "#9a6650";
      ctx.fillRect(x + Math.floor(bw * 0.7), ty - peak - 4, 4, peak + 2);
    }
    idx++;
    x += bw;
  }

  // Observatory: drum, silver dome with an open slit (lit at night), the lab's neighbour
  const ox = Math.round(W * 0.34);
  const oy = row(-0.35);
  const drum = dark ? "#162236" : "#eef2f5";
  const dome = dark ? "#2a3a52" : "#cfd8e0";
  const domeHi = dark ? "#3a4d69" : "#f4f7fa";
  ctx.fillStyle = drum;
  ctx.fillRect(ox - 16, oy, 32, c.height);
  ctx.fillStyle = dark ? "#0f1828" : "#b9c4ce";
  ctx.fillRect(ox + 12, oy, 4, c.height);
  ctx.fillStyle = dome;
  for (let dy = 0; dy < 16; dy++) {
    const half = Math.round(Math.sqrt(Math.max(0, 256 - dy * dy)));
    ctx.fillRect(ox - half, oy - dy, half * 2, 1);
  }
  ctx.fillStyle = domeHi;
  for (let dy = 4; dy < 13; dy++) ctx.fillRect(ox - 9 + Math.floor(dy / 3), oy - dy, 3, 1);
  ctx.fillStyle = dark ? "#ffd27a" : "#4c5f73";
  ctx.fillRect(ox + 2, oy - 15, 3, 15);
  // Radio mast with a red tip
  const mx = Math.round(W * 0.8);
  ctx.fillStyle = dark ? "#1d2a3f" : "#7d8e9e";
  ctx.fillRect(mx, row(0.7), 1, c.height);
  ctx.fillRect(mx - 2, row(0.35), 5, 1);
  ctx.fillRect(mx - 3, row(0.05), 7, 1);
  ctx.fillStyle = "#e8553d";
  ctx.fillRect(mx - 1, row(0.72), 3, 2);
  return finish(c, true);
}

function drawBranch(dark) {
  const { c, ctx } = canvasFor(BRANCH);
  const W = c.width;
  const H = c.height;
  const r = rng(5);
  const bark = dark ? "#0b1410" : "#5b4636";
  const leaves = dark ? ["#10201b", "#142821", "#0d1a16"] : ["#5f9a5b", "#79b26b", "#4c8452"];
  // Branch comes in from the top-right corner and droops toward the middle of the pane.
  ctx.fillStyle = bark;
  for (let i = 0; i < 70; i++) {
    const t = i / 70;
    const x = Math.round(W * (1 - t * 0.62));
    const y = Math.round(H * 0.06 + Math.sin(t * 2.2) * H * 0.18);
    const th = Math.max(1, Math.round(4 * (1 - t)));
    ctx.fillRect(x, y, 2, th);
  }
  for (let i = 0; i < 120; i++) {
    const t = Math.pow(r(), 0.8);
    const cx = W * (1 - t * 0.66) + (r() - 0.5) * 18;
    const cy = H * 0.06 + Math.sin(t * 2.2) * H * 0.18 + (r() - 0.3) * 20;
    ctx.fillStyle = leaves[Math.floor(r() * leaves.length)];
    ctx.fillRect(Math.round(cx), Math.round(cy), 4 + Math.floor(r() * 3), 3);
  }
  return finish(c, false);
}

const layerCache = { light: null, dark: null };

/** Build or reuse the per-theme window layer textures (identical across all rooms). */
export function makeWindowLayers(dark) {
  const key = dark ? "dark" : "light";
  if (layerCache[key]) return layerCache[key];
  const layers = {
    sky: registerShared(drawSky(dark)),
    far: registerShared(drawFar(dark)),
    near: registerShared(drawNear(dark)),
    branch: registerShared(drawBranch(dark)),
  };
  layerCache[key] = layers;
  return layers;
}

export function disposeWindowLayers() {
  // Cached globally across room switches; retained in SHARED_RESOURCES
}

const vertexShader = `
  varying vec2 vLocal;
  varying vec3 vView;
  void main() {
    vLocal = position.xy;
    // Direction the camera looks along, expressed in the pane's own frame (orthographic camera:
    // constant -Z in view space; mat3 rows multiply = transpose = inverse for a rotation).
    vView = normalize(vec3(0.0, 0.0, -1.0) * mat3(modelViewMatrix));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D tSky;
  uniform sampler2D tFar;
  uniform sampler2D tNear;
  uniform sampler2D tBranch;
  uniform vec2 uPane;
  uniform float uWallX;
  uniform float uTime;
  uniform float uBranch;
  uniform float uDark;
  uniform vec2 uRIso;
  uniform vec4 uSky;
  uniform vec4 uFar;
  uniform vec4 uNear;
  uniform vec4 uBranchBox;
  uniform float uBranchK;
  varying vec2 vLocal;
  varying vec3 vView;

  vec4 layer(sampler2D t, vec4 L, vec2 dr, float drift) {
    // L = (tile width, bottom y, height, depth k)
    vec2 q = vec2(vLocal.x + uWallX + drift, vLocal.y) + L.w * dr;
    return texture2D(t, vec2(q.x / L.x, (q.y - L.y) / L.z));
  }

  void main() {
    vec2 r = vView.xy / max(0.18, -vView.z);
    vec2 dr = clamp(r, vec2(-3.0), vec2(3.0)) - uRIso;

    vec3 col = layer(tSky, uSky, dr, uTime * 0.05).rgb;
    vec4 f = layer(tFar, uFar, dr, 0.0);
    col = mix(col, f.rgb, f.a);
    vec4 n = layer(tNear, uNear, dr, 0.0);
    col = mix(col, n.rgb, n.a);

    if (uBranch > 0.5) {
      vec2 qb = vLocal + uBranchK * dr - uBranchBox.xy;
      vec2 ub = qb / uBranchBox.zw;
      if (ub.x > 0.0 && ub.x < 1.0 && ub.y > 0.0 && ub.y < 1.0) {
        vec4 b = texture2D(tBranch, ub);
        col = mix(col, b.rgb, b.a);
      }
    }

    // Glass: faint tint, two crisp diagonal sheen bands, and an inner shadow from the recess.
    vec3 tint = mix(vec3(0.86, 0.94, 1.0), vec3(0.55, 0.65, 0.85), uDark);
    col = mix(col, tint, 0.07);
    float d = vLocal.x * 0.85 + vLocal.y;
    float sheen = step(0.55, fract(d * 0.42 + 0.15)) * step(fract(d * 0.42 + 0.15), 0.62)
                + step(0.70, fract(d * 0.42 + 0.15)) * step(fract(d * 0.42 + 0.15), 0.73);
    col += sheen * mix(0.07, 0.035, uDark);
    vec2 e = uPane * 0.5 - abs(vLocal);
    float edge = min(e.x, e.y);
    col *= mix(0.78, 1.0, step(0.07, edge)) * mix(0.9, 1.0, step(0.16, edge));
    // At night the room's warm lamps reflect faintly in the lower glass.
    col += uDark * vec3(0.10, 0.07, 0.03) * smoothstep(0.2, -uPane.y * 0.5, vLocal.y);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * One material per window (its own wall offset and branch flag); textures are shared.
 * wallX: position along the wall in world units, so the town is continuous across windows.
 */
export function createWindowViewMaterial({ paneW, paneH, wallX, branch }) {
  // Default isometric view (yaw 45°, pitch atan(1/√2)) looking at a pane on the left wall:
  // in pane-local terms the ray goes one unit sideways and one unit down per unit of depth.
  return new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: null },
      tFar: { value: null },
      tNear: { value: null },
      tBranch: { value: null },
      uPane: { value: new THREE.Vector2(paneW, paneH) },
      uWallX: { value: wallX },
      uTime: { value: 0 },
      uBranch: { value: branch ? 1 : 0 },
      uDark: { value: 0 },
      uRIso: { value: new THREE.Vector2(1, -1) },
      uSky: { value: new THREE.Vector4(SKY.w, SKY.y0, SKY.h, SKY.k) },
      uFar: { value: new THREE.Vector4(FAR.w, FAR.y0, FAR.h, FAR.k) },
      uNear: { value: new THREE.Vector4(NEAR.w, NEAR.y0, NEAR.h, NEAR.k) },
      uBranchBox: { value: new THREE.Vector4(BRANCH.x0, BRANCH.y0, BRANCH.w, BRANCH.h) },
      uBranchK: { value: BRANCH.k },
    },
    vertexShader,
    fragmentShader,
  });
}

export function setWindowViewLayers(material, layers, dark) {
  const u = material.uniforms;
  u.tSky.value = layers.sky;
  u.tFar.value = layers.far;
  u.tNear.value = layers.near;
  u.tBranch.value = layers.branch;
  u.uDark.value = dark ? 1 : 0;
}
