// Labs · home/spritestack.js
// True 1-draw-call GPU Pixel-Art Sprite Stacking for Three.js r128:
// Packs N horizontal pixel slices into one NearestFilter texture atlas + one merged quad stack
// with alphaTest depth shadows. Cached at module level so bench clutter never redraws or leaks.

import { toonMat, markNoPixelEdge, registerShared } from "./cel.js";

/**
 * Build a single-draw-call sprite-stacked 3D mesh from procedural pixel-art slices.
 */
export function createSpriteStack({ size, layers, width, height, drawLayer }) {
  const canvas = document.createElement("canvas");
  canvas.width = size * layers;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < layers; i++) {
    ctx.save();
    ctx.translate(i * size, 0);
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();
    drawLayer(ctx, i, size);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;

  const positions = new Float32Array(layers * 4 * 3);
  const normals = new Float32Array(layers * 4 * 3);
  const uvs = new Float32Array(layers * 4 * 2);
  const indices = new Uint16Array(layers * 6);

  const hw = width / 2;
  const stepY = height / layers;

  for (let i = 0; i < layers; i++) {
    const y = (i + 0.5) * stepY;
    const vBase = i * 4;
    const pBase = vBase * 3;
    const uBase = vBase * 2;
    const iBase = i * 6;

    positions[pBase + 0] = -hw; positions[pBase + 1] = y; positions[pBase + 2] = -hw;
    positions[pBase + 3] =  hw; positions[pBase + 4] = y; positions[pBase + 5] = -hw;
    positions[pBase + 6] =  hw; positions[pBase + 7] = y; positions[pBase + 8] =  hw;
    positions[pBase + 9] = -hw; positions[pBase + 10] = y; positions[pBase + 11] =  hw;

    for (let k = 0; k < 4; k++) {
      normals[pBase + k * 3 + 0] = 0;
      normals[pBase + k * 3 + 1] = 1;
      normals[pBase + k * 3 + 2] = 0;
    }

    const u0 = i / layers;
    const u1 = (i + 1) / layers;
    uvs[uBase + 0] = u0; uvs[uBase + 1] = 1;
    uvs[uBase + 2] = u1; uvs[uBase + 3] = 1;
    uvs[uBase + 4] = u1; uvs[uBase + 5] = 0;
    uvs[uBase + 6] = u0; uvs[uBase + 7] = 0;

    indices[iBase + 0] = vBase + 0;
    indices[iBase + 1] = vBase + 2;
    indices[iBase + 2] = vBase + 1;
    indices[iBase + 3] = vBase + 0;
    indices[iBase + 4] = vBase + 3;
    indices[iBase + 5] = vBase + 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = toonMat(0xffffff, { map: tex, side: THREE.DoubleSide, alphaTest: 0.5 });

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
  markNoPixelEdge(mesh);
  return mesh;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function disc(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) ctx.fillRect(x, y, 1, 1);
    }
  }
}

let cachedClutterTemplate = null;

/**
 * Sprite-stacked tabletop glassware + coffee mug + lab notebook clutter cluster.
 * Reuses one cached geometry, texture, and material across all benches and rooms.
 */
export function createStackedBenchClutter() {
  if (!cachedClutterTemplate) {
    const proto = createSpriteStack({
      size: 28,
      layers: 22,
      width: 1.08,
      height: 0.44,
      drawLayer(ctx, l) {
        // Stacked lab notebooks on left (layers 0..6)
        if (l <= 3) {
          px(ctx, 2, 12, 10, 9, "#8a9eb2");
          px(ctx, 3, 13, 8, 7, "#dce5ed");
        }
        if (l >= 4 && l <= 6) {
          px(ctx, 3, 13, 9, 8, "#a2b4c4");
          px(ctx, 4, 14, 7, 6, "#f0f4f8");
        }
        // Cream lab coffee mug sitting on top of notebooks (layers 7..15)
        if (l >= 7 && l <= 15) {
          disc(ctx, 8, 17, 2.8, l === 7 ? "#cdd7e0" : "#eef3f7");
          if (l >= 14) disc(ctx, 8, 17, 1.8, "#5c3b28");
          if (l >= 9 && l <= 13) px(ctx, 11, 16, 2, 2, "#eef3f7");
        }
        // Smooth conical Erlenmeyer flask on right (layers 0..21)
        if (l <= 11) {
          const u = l / 11;
          const r = l === 0 ? 4.2 : 4.6 - 2.9 * Math.pow(u, 0.92);
          const col = l <= 5 ? "#63b8ad" : l === 6 ? "#9be0d6" : "#cbe5f2";
          disc(ctx, 19, 12, r, col);
        } else if (l <= 19) {
          disc(ctx, 19, 12, 1.65, "#cbe5f2");
        } else {
          disc(ctx, 19, 12, 2.2, "#e2f1f8");
        }
        // Small amber beaker in front-right (layers 0..12)
        if (l <= 12) {
          const col = l <= 6 ? "#e2b254" : l === 7 ? "#f5d384" : "#cbe5f2";
          disc(ctx, 21, 21, l === 12 ? 2.6 : 2.35, col);
        }
      },
    });
    registerShared(proto.geometry);
    registerShared(proto.material);
    registerShared(proto.material.map);
    registerShared(proto.customDepthMaterial);
    cachedClutterTemplate = proto;
  }

  const mesh = new THREE.Mesh(cachedClutterTemplate.geometry, cachedClutterTemplate.material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = cachedClutterTemplate.customDepthMaterial;
  markNoPixelEdge(mesh);
  return mesh;
}
