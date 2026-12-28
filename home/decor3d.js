// Labs · home/decor3d.js
// Set dressing for a room, chosen by its theme.
// - Physics kit is bundled upfront (initial room); math, xr, and generic kits are lazy-loaded via
//   dynamic import() and prefetched during idle time so first paint stays fast.
// - Shares the room's ThemePalette & DecorBatch when supplied, collapsing all flat-colored static
//   architecture + decor into 1 single draw call.

import { toonMat, markNoPixelEdge, SHARED_RESOURCES } from "./cel.js";
import { DecorBatch } from "./decor-common.js";
import buildPhysics from "./decor-physics.js";
import { buildBoxShelf } from "./shelf3d.js";

const KITS = { physics: buildPhysics };
const KIT_LOADERS = {
  math: () => import("./decor-math.js"),
  xr: () => import("./decor-xr.js"),
  generic: () => import("./decor-generic.js"),
};

/**
 * Ensure a theme's decoration kit module is loaded before building that room.
 */
export async function preloadDecorTheme(theme) {
  const key = theme in KITS || theme in KIT_LOADERS ? theme : "generic";
  if (KITS[key]) return KITS[key];
  const mod = await KIT_LOADERS[key]();
  KITS[key] = mod.default;
  return KITS[key];
}

export function preloadAllDecorThemes() {
  for (const key of Object.keys(KIT_LOADERS)) {
    preloadDecorTheme(key).catch(() => {});
  }
}

export function buildDecor(ctx) {
  const { root, halfW, halfD, winZs, winW } = ctx;
  const animators = [];
  const textures = [];
  const ownedMats = [];
  const themed = []; // [material, lightHex, darkHex] for lit materials
  const themedBasic = []; // the same for unlit (glowing) ones
  const themeHooks = [];
  let dark = false;

  const T = (t) => (textures.push(t), t);
  const own = (m) => (ownedMats.push(m), m);
  const M = (light, darkHex, opts) => {
    const m = toonMat(light, opts);
    themed.push([m, light, darkHex]);
    return m;
  };

  // Theme-aware palette shared by every kit
  const p = {
    paper: M(0xf4f1e8, 0x4f555c),
    coat: M(0xf7f8f6, 0x5c646d),
    slate: M(0x2f3840, 0x151b21),
    rubber: M(0x262b31, 0x0e1216),
    red: M(0xd9503f, 0x7a2c24),
    green: M(0x23935a, 0x14573a),
    card: M(0xc9a173, 0x5e4a35),
    cream: M(0xeee6d2, 0x4d4a42),
    white: M(0xf7f9fb, 0x56606a),
    yellow: M(0xffd23f, 0x8a7322),
    blue: M(0x8ccbeb, 0x3c6274),
    coral: M(0xe8735a, 0x7d3e31),
    lilac: M(0xb9a6dd, 0x564b6c),
    glassBlue: M(0xbfe3f5, 0x41606f),
    scopeCase: M(0xc9ced3, 0x3c444c),
    darkWood: M(0x8a6a4b, 0x3c2c20),
    shelfBack: M(0x8d7358, 0x2a2018),
    bookMats: [0x8b9eb0, 0xa8927c, 0x7d998c, 0xb28787, 0x8e8aa8, 0xa3a987, 0xc46b54, 0x5f7f99].map((h) => toonMat(h)),
  };

  const leftFrame = new THREE.Matrix4().compose(
    new THREE.Vector3(-halfW, 0, 0),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
    new THREE.Vector3(1, 1, 1),
  );
  const backFrame = new THREE.Matrix4().makeTranslation(0, 0, -halfD);
  const leftGroup = new THREE.Group();
  leftGroup.position.set(-halfW, 0, 0);
  leftGroup.rotation.y = Math.PI / 2;
  root.add(leftGroup);
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0, -halfD);
  root.add(backGroup);

  function plane(group, w, h, mat, x, y, z, edge = false) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    if (!edge) markNoPixelEdge(m);
    group.add(m);
    return m;
  }

  let gap = null;
  if (winZs.length >= 2) {
    const gA = winZs[0] + winW / 2 + 0.32;
    const gB = winZs[1] - winW / 2 - 0.32;
    gap = { gA, gB, len: gB - gA };
  }

  const ownsBatch = !ctx.batch;
  const batch = ctx.batch || new DecorBatch(ctx.palette || null);
  const k = {
    ...ctx,
    accent: ctx.accent || {},
    batch,
    p,
    M,
    T,
    own,
    plane,
    posterMat: (tex) => own(toonMat(0xffffff, { map: T(tex) })),
    animators,
    themedBasic,
    onTheme: (fn) => themeHooks.push(fn),
    isDark: () => dark,
    leftFrame,
    backFrame,
    leftGroup,
    backGroup,
    L: (zWorld) => -zWorld,
    gap,
  };

  const kitFn = KITS[ctx.theme] || KITS.generic || buildPhysics;
  kitFn(k);
  for (const shelf of ctx.shelves || []) buildBoxShelf(k, shelf);
  if (ownsBatch) batch.build(root);

  function applyTheme(isDark) {
    dark = isDark;
    for (const [m, l, d] of themed) m.color.setHex(isDark ? d : l);
    for (const [m, l, d] of themedBasic) m.color.setHex(isDark ? d : l);
    for (const fn of themeHooks) fn(isDark);
  }

  return {
    applyTheme,
    update(t) {
      for (const fn of animators) fn(t);
    },
    dispose() {
      for (const t of textures) {
        if (t && !SHARED_RESOURCES.has(t)) t.dispose();
      }
      for (const [m] of themed) {
        if (m && !SHARED_RESOURCES.has(m)) m.dispose();
      }
      for (const [m] of themedBasic) {
        if (m && !SHARED_RESOURCES.has(m)) m.dispose();
      }
      for (const m of ownedMats) {
        if (m && !SHARED_RESOURCES.has(m)) m.dispose();
      }
      for (const m of p.bookMats) {
        if (m && !SHARED_RESOURCES.has(m)) m.dispose();
      }
    },
  };
}
