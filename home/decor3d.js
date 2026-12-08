// Labs · home/decor3d.js
// Set dressing for a room, chosen by its theme. The room shell (room3d.js) offers the same spots
// in every room: the shelf wall left of the board, the back wall right of it, the left wall between
// the windows, the front-right corner and the spare slot on every other bench. Each theme fills
// them in its own file:
//   physics  decor-physics.js  working lab: counter and sink, apparatus cabinet, pegboard, safety kit
//   math     decor-math.js     study: bookcases, drafting table, models cabinet, armchair, cork board
//   xr       decor-xr.js       studio: steel racks, server rack, workstation, acoustic panels, LEDs
//   generic  decor-generic.js  workshop: storage shelving, workbench and tools, crates, dust sheets
// A room with an unknown theme gets the generic workshop. Small choices inside a theme (portrait,
// counter prop, corner piece) come from room.decor in benches.js, or from the room id.
//
// Static pieces are merged into one mesh per material by DecorBatch, so the extra detail costs a
// couple of dozen draw calls rather than hundreds. Only animated or see-through parts stay separate.

import { toonMat } from "./cel.js";
import { DecorBatch } from "./decor-common.js";
import buildPhysics from "./decor-physics.js";
import buildMath from "./decor-math.js";
import buildXR from "./decor-xr.js";
import buildGeneric from "./decor-generic.js";

const KITS = { physics: buildPhysics, math: buildMath, xr: buildXR, generic: buildGeneric };

/**
 * @param ctx {
 *   root, halfW, halfD, roomWidth, roomId, theme, accent, benches, winZs, winW, boardW, shelfXs,
 *   backFree: { x0, x1 }, mats: { oak, steel, trim, brass, wainscot, drawer }, floorBlob
 * }
 */
export function buildDecor(ctx) {
  const { root, halfW, halfD, winZs, winW } = ctx;
  const animators = [];
  const textures = [];
  const themed = []; // [material, lightHex, darkHex] for lit materials
  const themedBasic = []; // the same for unlit (glowing) ones
  const themeHooks = [];
  let dark = false;

  const T = (t) => (textures.push(t), t);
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

  // Wall frames. Left wall: local +z points into the room and local x = −(world z), so
  // L(z) turns a world z into the local x. Back wall: local = world shifted to the wall.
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
    if (!edge) m.userData.noPixelEdge = true;
    group.add(m);
    return m;
  }

  // Free stretch of left wall between the first two windows (world z from gA to gB)
  let gap = null;
  if (winZs.length >= 2) {
    const gA = winZs[0] + winW / 2 + 0.32;
    const gB = winZs[1] - winW / 2 - 0.32;
    gap = { gA, gB, len: gB - gA };
  }

  const batch = new DecorBatch();
  const k = {
    ...ctx,
    accent: ctx.accent || {},
    batch,
    p,
    M,
    T,
    plane,
    posterMat: (tex) => toonMat(0xffffff, { map: T(tex) }),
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

  (KITS[ctx.theme] || KITS.generic)(k);
  batch.build(root);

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
      for (const t of textures) t.dispose();
    },
  };
}
