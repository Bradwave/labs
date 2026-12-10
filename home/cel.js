// Labs · home/cel.js
// Crisp 3-band cel-shading material helper tailored for the 3D pixel-art pipeline.
// Also provides shared resource tracking, layer-based noPixelEdge tagging, and clean GPU disposal.

export const INK_LIGHT = 0x14202b;
export const INK_DARK = 0x070d14;
export const NO_PIXEL_EDGE_LAYER = 1;

// Module-level singleton GPU resources that must never be disposed on room switch
export const SHARED_RESOURCES = new Set();

export function registerShared(resource) {
  if (resource) SHARED_RESOURCES.add(resource);
  return resource;
}

function dropAttributeArray() {
  this.array = null;
}

/**
 * Pre-compute boundingSphere and release CPU-side typed arrays as soon as WebGL uploads them.
 * Safe for static, non-raycasted, non-shared BufferGeometries (rebuilt on WebGL context restore).
 */
export function releaseStaticGeo(geo) {
  if (!geo) return geo;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (geo.index && typeof geo.index.onUpload === "function") geo.index.onUpload(dropAttributeArray);
  for (const attr of Object.values(geo.attributes)) {
    if (attr && typeof attr.onUpload === "function") attr.onUpload(dropAttributeArray);
  }
  return geo;
}

function createToonGradient() {
  // 3 crisp graphic bands (clean shadow, midtone, bright lit face) harmonized with DESIGN.md
  const bands = [118, 192, 255];
  const data = new Uint8Array(bands.length * 4);
  for (let i = 0; i < bands.length; i++) {
    data[i * 4 + 0] = bands[i];
    data[i * 4 + 1] = bands[i];
    data[i * 4 + 2] = bands[i];
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return registerShared(tex);
}

export const sharedToonGradient = createToonGradient();

export function toonMat(color, opts = {}) {
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: sharedToonGradient,
    map: opts.map ?? null,
    emissive: opts.emissive ?? 0x000000,
    emissiveMap: opts.emissiveMap ?? null,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: opts.vertexColors ?? false,
    alphaTest: opts.alphaTest ?? 0,
  });
  return m;
}

/**
 * Tag an Object3D so Pass 1 (normals) skips it via camera.layers instead of a per-frame scene.traverse().
 */
export function markNoPixelEdge(obj) {
  obj.userData.noPixelEdge = true;
  obj.layers.set(NO_PIXEL_EDGE_LAYER);
  return obj;
}

/**
 * Recursively dispose every non-shared BufferGeometry, Material, and Texture under an Object3D subtree.
 */
export function disposeObjectTree(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();

  const collectMat = (m) => {
    if (!m || SHARED_RESOURCES.has(m)) return;
    mats.add(m);
    for (const k of ["map", "alphaMap", "emissiveMap", "lightMap", "aoMap", "bumpMap", "normalMap"]) {
      const t = m[k];
      if (t && !SHARED_RESOURCES.has(t)) texs.add(t);
    }
    if (m.uniforms) {
      for (const u of Object.values(m.uniforms)) {
        if (u && u.value && u.value.isTexture && !SHARED_RESOURCES.has(u.value)) texs.add(u.value);
      }
    }
  };

  root.traverse((obj) => {
    if (obj.geometry && !SHARED_RESOURCES.has(obj.geometry)) geos.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach(collectMat);
      else collectMat(obj.material);
    }
    if (obj.customDepthMaterial) collectMat(obj.customDepthMaterial);
    if (obj.shadow && typeof obj.shadow.dispose === "function" && !SHARED_RESOURCES.has(obj.shadow)) {
      obj.shadow.dispose();
    }
  });

  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  for (const t of texs) t.dispose();
}

export const apparatusShellMat = null;
export const detailShellMat = null;
export const roomShellMat = null;
export const apparatusCreaseMat = null;
export const roomCreaseMat = null;

// Outlines and creases are rendered cleanly at exact 1-virtual-pixel width by home/pixelpass.js
export function addShell(mesh) {
  return mesh;
}
export function addCreases(mesh) {
  return mesh;
}
export function setCelTheme() {}
