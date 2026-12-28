// Labs · home/apparatus3d.js
// Bespoke, physically accurate 3D animated lab apparatuses + modular fallback console.
// Built for Three.js r128 with stepped cel/toon shading, watertight inverted-hull shell ink
// silhouettes, sharp box creases, tabletop mats, 3D selection rings and bouncing beacons.

import {
  toonMat,
  markNoPixelEdge,
  registerShared,
  disposeObjectTree,
} from "./cel.js";
import { DecorBatch } from "./decor-common.js";

function hexNum(cssHex, fallback = 0x8ccbeb) {
  if (!cssHex || typeof cssHex !== "string") return fallback;
  const n = parseInt(cssHex.replace("#", ""), 16);
  return Number.isFinite(n) ? n : fallback;
}

function makeMat(color, opts = {}) {
  return toonMat(color, opts);
}

const sharedVCMat = registerShared(toonMat(0xffffff, { vertexColors: true }));
const sharedDarkMetal = registerShared(makeMat(0x283542));
const sharedChrome = registerShared(makeMat(0xd5dee6));
const sharedGlass = registerShared(makeMat(0xdff4ff, { transparent: true, opacity: 0.34 }));
const sharedPos = registerShared(makeMat(0x2350d8, { emissive: 0x2350d8, emissiveIntensity: 0.12 }));
const sharedVel = registerShared(makeMat(0x0f9a63, { emissive: 0x0f9a63, emissiveIntensity: 0.12 }));
const sharedForce = registerShared(makeMat(0xe2412a, { emissive: 0xe2412a, emissiveIntensity: 0.22 }));
const sharedMom = registerShared(makeMat(0x6e3fe0, { emissive: 0x6e3fe0, emissiveIntensity: 0.14 }));

const sharedSelectRingGeo = registerShared(new THREE.RingGeometry(0.68, 0.82, 4));
const sharedBeaconGeo = registerShared(new THREE.OctahedronGeometry(0.14, 0));
const sharedHitBoxGeo = registerShared(new THREE.BoxGeometry(1.58, 1.38, 1.28));
const sharedHitBoxMat = registerShared(new THREE.MeshBasicMaterial({ visible: false }));
const _dummyObj = new THREE.Object3D();

/**
 * Merge all flat opaque MeshToonMaterial direct children of `group` (except those in `exclude`)
 * into a single vertex-colored draw call. Preserves exact appearance, shadows, and hierarchy.
 */
function mergeDirectMeshes(group, exclude = null) {
  const toMerge = [];
  group.updateMatrixWorld(true);
  const invParent = new THREE.Matrix4().copy(group.matrixWorld).invert();
  for (const ch of [...group.children]) {
    if (exclude && exclude.has(ch)) continue;
    if (!ch.isMesh || !ch.geometry || !ch.material || Array.isArray(ch.material)) continue;
    const m = ch.material;
    if (
      !m.isMeshToonMaterial ||
      m.map ||
      m.emissiveMap ||
      m.transparent ||
      (m.emissiveIntensity || 0) !== 0 ||
      m.side !== THREE.FrontSide
    ) {
      continue;
    }
    toMerge.push(ch);
  }
  if (toMerge.length < 2) return;
  const batch = new DecorBatch(null, { vertexColorMatSingle: sharedVCMat });
  const localM = new THREE.Matrix4();
  for (const mesh of toMerge) {
    localM.multiplyMatrices(invParent, mesh.matrixWorld);
    batch.frame(localM);
    batch.geo(mesh.geometry, mesh.material, 0, 0, 0);
    group.remove(mesh);
  }
  batch.build(group, { castShadow: true, receiveShadow: true });
}

function addOutline(mesh) {
  return mesh;
}

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rt, rb, h, mat, x = 0, y = 0, z = 0, segs = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSphere(parent, r, mat, x = 0, y = 0, z = 0, segs = 12) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, segs, Math.max(8, Math.round(segs * 0.75))), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeScreenTexture(drawFn, w = 256, h = 160) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/**
 * Resolve vivid palette materials for an apparatus from its apps.json entry.
 */
function paletteMats(app, allApps) {
  const src = app.palette ? app : allApps.find((b) => b.slug === app.sharesPaletteWith) || {};
  const light = src.palette?.proposed?.approved
    ? { ...src.palette.light, ...src.palette.proposed }
    : src.palette?.light || {};

  const brandHex = light.bg || "#8CCBEB";
  const surfHex = light.surface || "#F7F9FB";
  const accentHex = light.accent || "#E8553D";
  const tile2Hex = light.tile2 || "#FFD23F";
  const inkHex = light.ink || "#14202B";

  return {
    brandHex,
    surfHex,
    accentHex,
    tile2Hex,
    inkHex,
    brand: makeMat(hexNum(brandHex)),
    surface: makeMat(hexNum(surfHex)),
    accent: makeMat(hexNum(accentHex), { emissive: hexNum(accentHex), emissiveIntensity: 0.14 }),
    tile2: makeMat(hexNum(tile2Hex), { emissive: hexNum(tile2Hex), emissiveIntensity: 0.1 }),
    ink: makeMat(hexNum(inkHex)),
    pos: sharedPos,
    vel: sharedVel,
    force: sharedForce,
    mom: sharedMom,
  };
}

// ============================================================================
// 28 BESPOKE 3D ANIMATED APPARATUSES
// ============================================================================

const BUILDERS = {
  // 01 · Pendulum Lab: 3D retort stand, swinging golden bob, force vector & tabletop stopwatch
  "pendulum-lab": (root, m) => {
    addBox(root, 0.96, 0.08, 0.62, m.brand, -0.1, 0.04, 0);
    addBox(root, 0.86, 0.04, 0.52, m.surface, -0.1, 0.1, 0);
    addCyl(root, 0.035, 0.035, 1.18, sharedChrome, -0.44, 0.69, 0, 12);
    addBox(root, 0.14, 0.13, 0.14, m.brand, -0.44, 1.18, 0);
    addBox(root, 0.62, 0.06, 0.08, m.brand, -0.13, 1.18, 0);

    // Pivot pin
    addCyl(root, 0.045, 0.045, 0.12, m.accent, 0.14, 1.18, 0.02, 14).rotation.x = Math.PI / 2;

    // Swinging pendulum assembly
    const arm = new THREE.Group();
    arm.position.set(0.14, 1.18, 0.05);
    root.add(arm);
    addCyl(arm, 0.014, 0.014, 0.72, sharedDarkMetal, 0, -0.36, 0, 8);
    addSphere(arm, 0.14, m.tile2, 0, -0.76, 0, 18);
    // Subtle red gravity vector arrow below bob
    addCyl(arm, 0.015, 0.015, 0.14, m.force, 0, -0.96, 0, 8);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 10), m.force);
    tip.position.set(0, -1.04, 0);
    tip.rotation.x = Math.PI;
    arm.add(tip);

    // Tabletop stopwatch sitting on the right
    const sw = new THREE.Group();
    sw.position.set(0.5, 0.24, 0.18);
    root.add(sw);
    addBox(sw, 0.26, 0.05, 0.2, m.ink, 0, -0.21, 0);
    const dial = addCyl(sw, 0.18, 0.18, 0.08, m.surface, 0, 0, 0, 18, true);
    dial.rotation.x = Math.PI / 2;
    const hand = new THREE.Group();
    hand.position.set(0, 0, 0.055);
    sw.add(hand);
    addBox(hand, 0.022, 0.12, 0.016, m.accent, 0, 0.05, 0, false);

    mergeDirectMeshes(root);
    mergeDirectMeshes(sw);
    return (t) => {
      arm.rotation.z = Math.sin(t * 2.55) * 0.52;
      hand.rotation.z = -t * 1.3;
    };
  },

  // 02 · Carts Lab: elevated dynamics rail, twin colliding wheeled carts, blinking photogates & impact star
  "carts-lab": (root, m) => {
    // Support A-legs & track rail
    addBox(root, 0.12, 0.34, 0.44, m.surface, -0.58, 0.17, 0);
    addBox(root, 0.12, 0.34, 0.44, m.surface, 0.58, 0.17, 0);
    addBox(root, 1.44, 0.1, 0.34, m.brand, 0, 0.38, 0);
    // Photogate sensor arches at each end
    addBox(root, 0.09, 0.38, 0.36, m.surface, -0.66, 0.62, 0);
    addBox(root, 0.09, 0.38, 0.36, m.surface, 0.66, 0.62, 0);
    const ledLMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.4 });
    const ledRMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.4 });
    addBox(root, 0.06, 0.06, 0.08, ledLMat, -0.66, 0.84, 0.14, false);
    addBox(root, 0.06, 0.06, 0.08, ledRMat, 0.66, 0.84, 0.14, false);

    const makeCart = (bodyMat, bumperMat) => {
      const g = new THREE.Group();
      addBox(g, 0.32, 0.18, 0.24, bodyMat, 0, 0.14, 0);
      addBox(g, 0.04, 0.1, 0.16, bumperMat, 0.18, 0.14, 0, false);
      for (const wx of [-0.1, 0.1]) {
        for (const wz of [-0.12, 0.12]) {
          const w = addCyl(g, 0.048, 0.048, 0.03, sharedDarkMetal, wx, 0.048, wz, 12);
          w.rotation.x = Math.PI / 2;
        }
      }
      g.position.y = 0.43;
      mergeDirectMeshes(g);
      root.add(g);
      return g;
    };

    const cartA = makeCart(m.tile2, m.brand);
    const cartB = makeCart(m.surface, m.accent);
    cartB.rotation.y = Math.PI;
    mergeDirectMeshes(root);

    // 3D impact burst octahedron above collision point
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), m.accent);
    spark.position.set(0, 0.94, 0);
    addOutline(spark, 10);
    root.add(spark);

    return (t) => {
      const p = (t % 3.6) / 3.6;
      // Elastic equal-mass exchange: A moves -0.44 -> -0.17, hits B; B moves 0.17 -> 0.44 -> 0.17, hits A; A returns
      let xA = -0.17;
      let xB = 0.17;
      if (p < 0.25) {
        const u = p / 0.25;
        xA = -0.46 + 0.29 * u;
        xB = 0.17;
      } else if (p < 0.5) {
        const u = (p - 0.25) / 0.25;
        xA = -0.17;
        xB = 0.17 + 0.29 * u;
      } else if (p < 0.75) {
        const u = (p - 0.5) / 0.25;
        xA = -0.17;
        xB = 0.46 - 0.29 * u;
      } else {
        const u = (p - 0.75) / 0.25;
        xA = -0.17 - 0.29 * u;
        xB = 0.17;
      }
      cartA.position.x = xA;
      cartB.position.x = xB;

      const hit = Math.abs(p - 0.25) < 0.055 || Math.abs(p - 0.75) < 0.055;
      spark.visible = hit;
      spark.rotation.y = t * 6;
      spark.scale.setScalar(hit ? 1.05 : 0.01);
      ledLMat.emissiveIntensity = p < 0.08 || p > 0.92 ? 1.2 : 0.1;
      ledRMat.emissiveIntensity = Math.abs(p - 0.5) < 0.08 ? 1.2 : 0.1;
    };
  },

  // 03 · Collision Lab: tilted 2D air table with rim bumpers & equal-mass 90° elastic puck scatter
  "collision-lab": (root, m) => {
    for (const [lx, lz] of [[-0.56, -0.38], [0.56, -0.38], [-0.56, 0.38], [0.56, 0.38]]) {
      addCyl(root, 0.04, 0.04, 0.22, sharedDarkMetal, lx, 0.11, lz, 10);
    }
    const table = new THREE.Group();
    table.position.set(0, 0.32, 0);
    table.rotation.x = 0.22; // gently tilted toward camera so pucks are super legible!
    root.add(table);

    // Outer bumper rim + playing surface
    addBox(table, 1.34, 0.12, 0.94, m.brand, 0, 0, 0);
    addBox(table, 1.18, 0.04, 0.78, m.surface, 0, 0.06, 0, false);

    // Two 3D pucks
    const pA = addCyl(table, 0.12, 0.12, 0.07, m.tile2, -0.35, 0.115, -0.04, 18, true);
    const pB = addCyl(table, 0.12, 0.12, 0.07, m.accent, 0.02, 0.115, 0.06, 18, true);
    mergeDirectMeshes(root);
    mergeDirectMeshes(table, new Set([pA, pB]));

    return (t) => {
      const p = (t % 3.2) / 3.2;
      if (p < 0.4) {
        const u = p / 0.4;
        pA.position.set(-0.42 + 0.22 * u, 0.115, -0.06);
        pB.position.set(0.02, 0.115, 0.06);
        pA.visible = pB.visible = true;
      } else if (p < 0.88) {
        const u = (p - 0.4) / 0.48;
        pA.position.set(-0.2 + 0.24 * u, 0.115, -0.06 - 0.26 * u);
        pB.position.set(0.02 + 0.38 * u, 0.115, 0.06 + 0.22 * u);
        pA.visible = pB.visible = true;
      } else {
        pA.visible = pB.visible = false;
      }
    };
  },

  // Torque Lab: a plank on a wedge, a large weight close to the middle and a small one far from it, that rock and settle
  "torque-lab": (root, m) => {
    addBox(root, 1.1, 0.08, 0.62, m.surface, 0, 0.04, 0);
    addCyl(root, 0.07, 0.26, 0.34, m.brand, 0, 0.25, 0, 4);
    const plank = new THREE.Group();
    plank.position.set(0, 0.46, 0);
    root.add(plank);
    addBox(plank, 1.42, 0.06, 0.3, m.tile2, 0, 0, 0);
    // twice the weight at half the distance
    addBox(plank, 0.3, 0.3, 0.26, m.accent, -0.31, 0.18, 0);
    addBox(plank, 0.18, 0.2, 0.2, m.surface, 0.62, 0.13, 0);
    for (let i = -3; i <= 3; i++) addBox(plank, 0.02, 0.064, 0.31, sharedDarkMetal, i * 0.2, 0, 0);
    const pin = addCyl(plank, 0.05, 0.05, 0.36, sharedDarkMetal, 0, 0, 0, 12);
    pin.rotation.x = Math.PI / 2;
    mergeDirectMeshes(root);
    mergeDirectMeshes(plank);
    return (t) => {
      const u = t % 7;
      plank.rotation.z = 0.2 * Math.exp(-u / 2.4) * Math.sin(u * 3.2) * Math.min(1, (7 - u) * 2);
    };
  },

  // Spin Lab: a turntable with two weights that slide in and out; the turning follows ω = L / I
  "spin-lab": (root, m) => {
    addCyl(root, 0.42, 0.48, 0.1, m.brand, 0, 0.05, 0, 24);
    addCyl(root, 0.1, 0.1, 0.12, sharedDarkMetal, 0, 0.16, 0, 14);
    const top = new THREE.Group();
    top.position.set(0, 0.24, 0);
    root.add(top);
    addCyl(top, 0.34, 0.34, 0.06, m.tile2, 0, 0, 0, 26);
    addCyl(top, 0.06, 0.09, 0.44, m.surface, 0, 0.24, 0, 14);
    addSphere(top, 0.12, m.accent, 0, 0.56, 0, 16);
    const rail = addCyl(top, 0.022, 0.022, 1.24, sharedChrome, 0, 0.36, 0, 8);
    rail.rotation.z = Math.PI / 2;
    const L = addSphere(top, 0.11, m.accent, -0.5, 0.36, 0, 16),
      R = addSphere(top, 0.11, m.accent, 0.5, 0.36, 0, 16);
    mergeDirectMeshes(root);
    mergeDirectMeshes(top, new Set([L, R]));
    let was = 0,
      angle = 0;
    return (t) => {
      const r = 0.36 + 0.18 * Math.cos((t * 2 * Math.PI) / 5),
        dt = Math.min(0.1, Math.max(0, t - was));
      was = t;
      angle += (0.42 / (0.03 + r * r)) * dt;
      top.rotation.y = angle;
      L.position.x = -r;
      R.position.x = r;
    };
  },

  // Wheel Lab: a spoked wheel that rolls on a rail without slipping, there and back
  "wheel-lab": (root, m) => {
    addBox(root, 1.46, 0.08, 0.4, m.surface, 0, 0.04, 0);
    addBox(root, 1.46, 0.05, 0.1, sharedDarkMetal, 0, 0.1, 0);
    for (const x of [-0.7, 0.7]) addBox(root, 0.07, 0.2, 0.3, m.brand, x, 0.16, 0);
    const R = 0.32,
      wheel = new THREE.Group();
    root.add(wheel);
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - 0.045, 0.045, 10, 32), m.tile2);
    tyre.castShadow = true;
    wheel.add(tyre);
    for (let i = 0; i < 4; i++) addBox(wheel, 0.032, 2 * R - 0.1, 0.032, sharedDarkMetal, 0, 0, 0).rotation.z = (i * Math.PI) / 4;
    const hub = addCyl(wheel, 0.07, 0.07, 0.16, m.accent, 0, 0, 0, 14);
    hub.rotation.x = Math.PI / 2;
    addSphere(wheel, 0.06, m.accent, 0, -R + 0.045, 0.05, 12);
    mergeDirectMeshes(root);
    mergeDirectMeshes(wheel);
    wheel.position.y = 0.125 + R;
    return (t) => {
      const x = 0.31 * Math.sin((t * 2 * Math.PI) / 5);
      wheel.position.x = x;
      wheel.rotation.z = -x / R;
    };
  },

  // 04 · Impulse Lab: spring force-sensor wall + rolling orange ball + live F(t) oscilloscope
  "impulse-lab": (root, m) => {
    // Launch track & wall on left
    addBox(root, 0.78, 0.08, 0.46, m.surface, -0.34, 0.04, 0.06);
    addBox(root, 0.14, 0.56, 0.44, m.brand, -0.02, 0.32, 0.06);

    // Helical 3D coiled spring
    const springPts = [];
    for (let i = 0; i <= 36; i++) {
      const f = i / 36;
      const a = f * Math.PI * 8;
      springPts.push(new THREE.Vector3(-f * 0.26, Math.sin(a) * 0.06, Math.cos(a) * 0.06));
    }
    const springMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 40, 0.015, 6, false),
      sharedChrome,
    );
    springMesh.position.set(-0.09, 0.22, 0.06);
    springMesh.castShadow = true;
    root.add(springMesh);

    const ball = addSphere(root, 0.11, m.accent, -0.58, 0.19, 0.06);

    // Chunky tabletop F(t) oscilloscope on right
    addBox(root, 0.66, 0.74, 0.46, m.brand, 0.42, 0.39, -0.04);
    const screenTex = makeScreenTexture((ctx, w, h) => {
      ctx.fillStyle = m.surfHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#14202b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(20, 128);
      ctx.lineTo(236, 128);
      ctx.stroke();
      ctx.fillStyle = m.tile2Hex;
      ctx.beginPath();
      ctx.moveTo(46, 128);
      ctx.bezierCurveTo(86, 128, 96, 34, 128, 34);
      ctx.bezierCurveTo(160, 34, 170, 128, 210, 128);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();
    });
    const screenMat = toonMat(0xffffff, {
      map: screenTex,
      emissive: 0xffffff,
      emissiveMap: screenTex,
      emissiveIntensity: 0.22,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.38), screenMat);
    screen.position.set(0.42, 0.5, 0.195);
    root.add(screen);
    // Rotary knobs
    addCyl(root, 0.045, 0.045, 0.05, m.surface, 0.26, 0.18, 0.2, 12).rotation.x = Math.PI / 2;
    addCyl(root, 0.045, 0.045, 0.05, m.tile2, 0.42, 0.18, 0.2, 12).rotation.x = Math.PI / 2;
    mergeDirectMeshes(root, new Set([springMesh, ball]));

    return (t) => {
      const p = (t % 3.0) / 3.0;
      let bx = -0.62;
      let sc = 1;
      if (p < 0.36) {
        bx = -0.62 + 0.18 * (p / 0.36);
      } else if (p < 0.5) {
        const u = (p - 0.36) / 0.14;
        const s = Math.sin(u * Math.PI * 0.5);
        bx = -0.44 + 0.11 * s;
        sc = 1 - 0.46 * s;
      } else if (p < 0.64) {
        const u = (p - 0.5) / 0.14;
        const s = Math.cos(u * Math.PI * 0.5);
        bx = -0.44 + 0.11 * s;
        sc = 1 - 0.46 * s;
      } else {
        bx = -0.44 - 0.18 * ((p - 0.64) / 0.36);
      }
      ball.position.x = bx;
      springMesh.scale.x = sc;
      screenMat.emissiveIntensity = p > 0.38 && p < 0.72 ? 0.42 : 0.12;
    };
  },

  // 05 · Motus 1D Lab: linear track + uniformly accelerating cart + triple-screen telemetry rack
  "motus1d-lab": (root, m) => {
    // Telemetry console behind track
    addBox(root, 0.08, 0.44, 0.12, sharedDarkMetal, -0.48, 0.24, -0.26);
    addBox(root, 0.08, 0.44, 0.12, sharedDarkMetal, 0.48, 0.24, -0.26);
    addBox(root, 1.38, 0.56, 0.14, m.brand, 0, 0.72, -0.26);

    const tex = makeScreenTexture((ctx, w, h) => {
      ctx.fillStyle = m.brandHex;
      ctx.fillRect(0, 0, w, h);
      const colors = ["#2350d8", "#0f9a63", "#b42ba0"];
      for (let i = 0; i < 3; i++) {
        const sx = 12 + i * 80;
        ctx.fillStyle = m.surfHex;
        ctx.fillRect(sx, 16, 72, 128);
        ctx.strokeStyle = "#14202b";
        ctx.lineWidth = 3;
        ctx.strokeRect(sx, 16, 72, 128);
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = 5;
        ctx.beginPath();
        if (i === 0) {
          ctx.moveTo(sx + 10, 126);
          ctx.quadraticCurveTo(sx + 40, 126, sx + 62, 34);
        } else if (i === 1) {
          ctx.moveTo(sx + 10, 126);
          ctx.lineTo(sx + 62, 34);
        } else {
          ctx.moveTo(sx + 10, 68);
          ctx.lineTo(sx + 62, 68);
        }
        ctx.stroke();
      }
    }, 256, 160);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.28, 0.46),
      toonMat(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 }),
    );
    panel.position.set(0, 0.72, -0.185);
    root.add(panel);

    // Front linear track
    addBox(root, 1.44, 0.08, 0.34, m.surface, 0, 0.04, 0.2);

    // Accelerating yellow cart
    const cart = new THREE.Group();
    cart.position.set(-0.5, 0.08, 0.2);
    root.add(cart);
    addBox(cart, 0.3, 0.16, 0.22, m.tile2, 0, 0.12, 0);
    addBox(cart, 0.07, 0.07, 0.1, m.accent, 0.08, 0.23, 0);
    for (const wx of [-0.09, 0.09]) {
      for (const wz of [-0.11, 0.11]) {
        const w = addCyl(cart, 0.045, 0.045, 0.03, sharedDarkMetal, wx, 0.045, wz, 10);
        w.rotation.x = Math.PI / 2;
      }
    }

    mergeDirectMeshes(root);
    mergeDirectMeshes(cart);
    return (t) => {
      const p = (t % 3.2) / 3.2;
      const u = Math.min(1, p / 0.78);
      cart.position.x = -0.52 + 1.04 * u * u; // true uniform acceleration x ∝ t²
      cart.visible = p < 0.94;
    };
  },

  // 06 · Relative Motion Lab: model railway + moving train tossing a yellow sphere along a true Galilean parabola
  "relative-motion-lab": (root, m) => {
    addBox(root, 1.48, 0.07, 0.4, m.brand, 0, 0.035, 0);
    addBox(root, 1.44, 0.03, 0.05, sharedChrome, 0, 0.085, -0.11, false);
    addBox(root, 1.44, 0.03, 0.05, sharedChrome, 0, 0.085, 0.11, false);

    // Faint translucent parabolic arch wire showing ground-frame trajectory
    const arcPts = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      arcPts.push(new THREE.Vector3(-0.52 + 1.04 * u, 0.44 + 0.68 * 4 * u * (1 - u), 0));
    }
    const arcLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(arcPts),
      new THREE.LineBasicMaterial({ color: hexNum(m.surfHex), transparent: true, opacity: 0.75 }),
    );
    root.add(arcLine);

    const train = new THREE.Group();
    train.position.set(0, 0.1, 0);
    root.add(train);
    addBox(train, 0.44, 0.24, 0.28, m.surface, 0, 0.17, 0);
    addBox(train, 0.46, 0.05, 0.3, m.brand, 0, 0.3, 0);
    addCyl(train, 0.055, 0.065, 0.12, m.accent, 0, 0.38, 0, 12);
    for (const wx of [-0.14, 0.14]) {
      for (const wz of [-0.14, 0.14]) {
        const w = addCyl(train, 0.05, 0.05, 0.03, sharedDarkMetal, wx, 0.05, wz, 12);
        w.rotation.x = Math.PI / 2;
      }
    }

    mergeDirectMeshes(root);
    mergeDirectMeshes(train);
    const ball = addSphere(root, 0.085, m.tile2, 0, 0.9, 0);

    return (t) => {
      const p = (t % 3.0) / 3.0;
      const u = Math.min(1, p / 0.84);
      const x = -0.52 + 1.04 * u;
      const y = 0.46 + 0.68 * 4 * u * (1 - u);
      train.position.x = x;
      ball.position.set(x, y, 0);
    };
  },

  // 07 · Crackler: 3D cinema camera on tripod aiming at a calibrated drop tower with stroboscopic rings
  "crackler": (root, m) => {
    // Tripod on left
    const camHead = new THREE.Vector3(-0.42, 0.62, 0.1);
    for (const [fx, fz] of [[-0.64, 0.3], [-0.2, 0.3], [-0.42, -0.14]]) {
      const start = camHead;
      const end = new THREE.Vector3(fx, 0, fz);
      const dir = end.clone().sub(start);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, dir.length(), 8), sharedDarkMetal);
      leg.position.copy(start).add(end).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
      leg.castShadow = true;
      root.add(leg);
    }
    addBox(root, 0.36, 0.24, 0.24, m.brand, -0.44, 0.76, 0.1);
    const lens = addCyl(root, 0.08, 0.06, 0.14, m.surface, -0.2, 0.76, 0.1, 14, true);
    lens.rotation.z = Math.PI / 2;
    const recMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.9 });
    addSphere(root, 0.032, recMat, -0.54, 0.84, 0.23, 10);

    // Drop tower board on right
    addBox(root, 0.64, 0.08, 0.44, m.brand, 0.34, 0.04, -0.02);
    addBox(root, 0.56, 1.12, 0.08, m.surface, 0.34, 0.64, -0.12);

    // 5 stroboscopic target rings at y ∝ t² (shared geometry + material)
    const ringGeo = new THREE.TorusGeometry(0.065, 0.014, 6, 14);
    const ringMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.35 });
    const rings = [];
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      const ry = 1.08 - 0.88 * f * f;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0.34, ry, -0.05);
      root.add(ring);
      rings.push(ring);
    }

    mergeDirectMeshes(root);
    const ball = addSphere(root, 0.08, m.tile2, 0.34, 1.08, 0.04);

    return (t) => {
      const p = (t % 3.2) / 3.2;
      const u = Math.min(1, p / 0.78);
      ball.position.y = 1.08 - 0.88 * u * u;
      ball.visible = p < 0.82;
      recMat.emissiveIntensity = Math.sin(t * 6) > 0 ? 1.2 : 0.15;
      for (let i = 0; i < 5; i++) {
        const thresh = (i / 4) * 0.78;
        rings[i].visible = p >= thresh && p < 0.94;
      }
    };
  },

  // 08 · Units Lab: 3D brass two-pan balance + miniature summit mountain with climbing flag
  "units-lab": (root, m) => {
    // Balance on left
    addBox(root, 0.58, 0.08, 0.38, m.brand, -0.34, 0.04, 0.06);
    addCyl(root, 0.035, 0.07, 0.66, m.surface, -0.34, 0.41, 0.06, 12, true);
    const beam = new THREE.Group();
    beam.position.set(-0.34, 0.74, 0.06);
    root.add(beam);
    addBox(beam, 0.66, 0.05, 0.06, m.brand, 0, 0, 0);

    const panL = new THREE.Group();
    panL.position.set(-0.28, -0.02, 0);
    beam.add(panL);
    addCyl(panL, 0.01, 0.01, 0.28, sharedDarkMetal, 0, -0.14, 0, 6);
    addCyl(panL, 0.11, 0.1, 0.03, m.surface, 0, -0.28, 0, 14, true);
    addCyl(panL, 0.055, 0.065, 0.12, m.tile2, 0, -0.21, 0, 12);

    const panR = new THREE.Group();
    panR.position.set(0.28, -0.02, 0);
    beam.add(panR);
    addCyl(panR, 0.01, 0.01, 0.28, sharedDarkMetal, 0, -0.14, 0, 6);
    addCyl(panR, 0.11, 0.1, 0.03, m.surface, 0, -0.28, 0, 14, true);
    addCyl(panR, 0.04, 0.045, 0.09, m.accent, -0.035, -0.22, 0, 10);
    addCyl(panR, 0.035, 0.04, 0.07, m.accent, 0.04, -0.23, 0, 10);

    // Summit pyramid on right
    addBox(root, 0.62, 0.08, 0.56, m.surface, 0.36, 0.04, -0.04);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.84, 4), m.surface);
    peak.position.set(0.36, 0.5, -0.04);
    peak.rotation.y = Math.PI / 4;
    peak.castShadow = true;
    addOutline(peak, 15);
    root.add(peak);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), m.brand);
    cap.position.set(0.36, 0.78, -0.04);
    cap.rotation.y = Math.PI / 4;
    root.add(cap);

    // Climbing flag
    const flag = new THREE.Group();
    root.add(flag);
    addCyl(flag, 0.012, 0.012, 0.22, sharedDarkMetal, 0, 0.11, 0, 6);
    addBox(flag, 0.14, 0.09, 0.02, m.accent, 0.07, 0.18, 0);

    mergeDirectMeshes(root);
    mergeDirectMeshes(panL);
    mergeDirectMeshes(panR);
    return (t) => {
      const ang = Math.sin(t * 2.1) * 0.18;
      beam.rotation.z = ang;
      panL.rotation.z = -ang;
      panR.rotation.z = -ang;
      const step = Math.floor(((t % 4.0) / 4.0) * 6);
      const u = Math.min(4, step) / 4;
      flag.position.set(0.16 + 0.2 * u, 0.14 + 0.74 * u, 0.14 - 0.16 * u);
    };
  },

  // 09 · Orbit Lab: tabletop planetary orrery with globe, Newton's tower & orbiting rocket cone
  "orbit-lab": (root, m) => {
    addCyl(root, 0.36, 0.44, 0.1, m.brand, 0, 0.05, 0, 20, true);
    addCyl(root, 0.09, 0.12, 0.34, m.surface, 0, 0.27, 0, 14, true);

    const center = new THREE.Group();
    center.position.set(0, 0.74, 0);
    root.add(center);

    // Planet globe + launch tower
    const globe = addSphere(center, 0.24, m.surface, 0, 0, 0, 20);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.018, 8, 24), m.brand);
    band.rotation.x = Math.PI / 2.2;
    globe.add(band);
    addBox(center, 0.06, 0.12, 0.06, m.ink, 0, 0.28, 0);

    // Orbital ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.014, 8, 36), m.brand);
    ring.rotation.x = Math.PI / 2.4;
    ring.rotation.y = 0.2;
    center.add(ring);

    // Orbiting ship
    const pivot = new THREE.Group();
    pivot.rotation.x = Math.PI / 2.4;
    pivot.rotation.y = 0.2;
    center.add(pivot);

    const ship = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.19, 10), m.accent);
    ship.position.set(0.52, 0, 0);
    ship.castShadow = true;
    addOutline(ship, 20);
    pivot.add(ship);
    mergeDirectMeshes(root);

    return (t) => {
      pivot.rotation.z = t * 1.5;
      globe.rotation.y = t * 0.45;
    };
  },

  // 10 · Orbit Lab XR: sleek 3D VR headset on tabletop cradle projecting a holographic tilted orbit
  "orbit-lab-xr": (root, m) => {
    addCyl(root, 0.32, 0.38, 0.08, m.brand, 0, 0.04, 0, 18, true);
    addCyl(root, 0.06, 0.08, 0.34, m.surface, 0, 0.25, -0.05, 12);

    // Headset body
    const hmd = new THREE.Group();
    hmd.position.set(0, 0.54, -0.08);
    root.add(hmd);
    addBox(hmd, 0.78, 0.38, 0.36, m.surface, 0, 0, 0);
    addBox(hmd, 0.68, 0.28, 0.06, m.brand, 0, 0, 0.17);
    // Side strap arms
    addBox(hmd, 0.08, 0.12, 0.46, m.ink, -0.4, 0.02, -0.18);
    addBox(hmd, 0.08, 0.12, 0.46, m.ink, 0.4, 0.02, -0.18);
    // Yellow XR badge on top
    addBox(hmd, 0.18, 0.06, 0.1, m.tile2, 0.24, 0.22, 0.06);
    mergeDirectMeshes(hmd);
    mergeDirectMeshes(root);

    // Floating holographic orbit right in front of the visor!
    const holo = new THREE.Group();
    holo.position.set(0, 0.72, 0.34);
    root.add(holo);
    addSphere(holo, 0.09, m.tile2, 0, 0, 0, 14);
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.012, 8, 30),
      makeMat(hexNum(m.surfHex), { emissive: hexNum(m.surfHex), emissiveIntensity: 0.55 }),
    );
    orbit.rotation.x = Math.PI / 2.6;
    holo.add(orbit);

    const satPivot = new THREE.Group();
    satPivot.rotation.x = Math.PI / 2.6;
    holo.add(satPivot);
    addSphere(satPivot, 0.052, m.accent, 0.28, 0, 0, 12);

    return (t) => {
      satPivot.rotation.z = t * 2.1;
      holo.position.y = 0.74 + Math.sin(t * 2.4) * 0.04;
    };
  },

  // 11 · Detach Lab: horizontal vacuum laser beamline with pulsing raspberry laser & twin-atom split
  "detach-lab": (root, m) => {
    addBox(root, 1.44, 0.08, 0.44, m.surface, 0, 0.04, 0);
    addCyl(root, 0.04, 0.04, 0.36, sharedDarkMetal, -0.48, 0.24, 0, 10);
    addCyl(root, 0.04, 0.04, 0.36, sharedDarkMetal, 0.02, 0.24, 0, 10);

    // Ion source box on left
    addBox(root, 0.26, 0.34, 0.32, m.brand, -0.54, 0.52, 0);
    // Transparent glass vacuum tube
    const tube = addCyl(root, 0.13, 0.13, 0.88, sharedGlass, -0.02, 0.52, 0, 16);
    tube.rotation.z = Math.PI / 2;

    // Overhead vertical laser emitter + beam
    addBox(root, 0.2, 0.18, 0.22, m.brand, -0.06, 1.04, 0);
    const beamMat = makeMat(hexNum(m.accentHex), {
      emissive: hexNum(m.accentHex),
      emissiveIntensity: 1.0,
      transparent: true,
      opacity: 0.75,
    });
    const laser = addCyl(root, 0.024, 0.024, 0.84, beamMat, -0.06, 0.54, 0, 10);

    // Detector plate on right
    addBox(root, 0.14, 0.82, 0.42, m.brand, 0.54, 0.49, 0);
    addBox(root, 0.04, 0.7, 0.34, m.surface, 0.46, 0.49, 0, false);
    const hitMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 1.1 });
    const hit1 = addBox(root, 0.04, 0.09, 0.12, hitMat, 0.44, 0.74, 0, false);
    const hit2 = addBox(root, 0.04, 0.09, 0.12, hitMat, 0.44, 0.26, 0, false);

    mergeDirectMeshes(root);
    // Paired I₂⁻ spheres splitting at laser
    const a1 = addSphere(root, 0.055, m.tile2, -0.4, 0.52, 0, 12);
    const a2 = addSphere(root, 0.055, m.tile2, -0.35, 0.52, 0, 12);

    return (t) => {
      const p = (t % 3.2) / 3.2;
      if (p < 0.4) {
        const u = p / 0.4;
        a1.position.set(-0.4 + 0.34 * u, 0.53, 0);
        a2.position.set(-0.34 + 0.28 * u, 0.51, 0);
        a1.visible = a2.visible = true;
      } else if (p < 0.84) {
        const u = (p - 0.4) / 0.44;
        a1.position.set(-0.06 + 0.5 * u, 0.53 + 0.21 * u, 0);
        a2.position.set(-0.06 + 0.5 * u, 0.51 - 0.25 * u, 0);
        a1.visible = a2.visible = true;
      } else {
        a1.visible = a2.visible = false;
      }
      const flash = Math.abs(p - 0.4) < 0.06;
      beamMat.opacity = flash ? 1 : 0.35;
      laser.scale.x = laser.scale.z = flash ? 1.55 : 0.85;
      hit1.visible = hit2.visible = p >= 0.82 && p < 0.96;
    };
  },

  // 12 · Force Lab XR: force-zone chamber, golden torus gate hoop & curving yellow ball
  "force-lab-xr": (root, m) => {
    addBox(root, 1.44, 0.09, 0.62, m.brand, 0, 0.045, 0);
    // Left ball launcher
    addBox(root, 0.24, 0.22, 0.24, m.surface, -0.54, 0.2, 0);
    // Translucent crimson force-zone box
    const zoneMat = makeMat(0xe2412a, { transparent: true, opacity: 0.26, emissive: 0xe2412a, emissiveIntensity: 0.25 });
    addBox(root, 0.42, 0.66, 0.46, zoneMat, -0.06, 0.42, 0);
    // Upward force arrow inside zone
    const arrow = new THREE.Group();
    arrow.position.set(-0.06, 0.42, 0);
    root.add(arrow);
    addCyl(arrow, 0.022, 0.022, 0.22, m.force, 0, -0.04, 0, 8);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 10), m.force);
    cone.position.set(0, 0.12, 0);
    arrow.add(cone);

    // Target golden torus gate on right
    addCyl(root, 0.024, 0.024, 0.56, sharedDarkMetal, 0.48, 0.34, 0, 10);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 10, 24), m.tile2);
    hoop.position.set(0.48, 0.84, 0);
    hoop.rotation.y = Math.PI / 2;
    hoop.rotation.x = 0.42;
    hoop.castShadow = true;
    root.add(hoop);

    const ball = addSphere(root, 0.075, m.tile2, -0.4, 0.24, 0);
    mergeDirectMeshes(root, new Set([ball]));

    return (t) => {
      const p = (t % 3.2) / 3.2;
      arrow.position.y = 0.42 + Math.sin(t * 4) * 0.06;
      if (p < 0.24) {
        const u = p / 0.24;
        ball.position.set(-0.46 + 0.22 * u, 0.22, 0);
        ball.visible = true;
      } else if (p < 0.66) {
        const u = (p - 0.24) / 0.42;
        ball.position.set(-0.24 + 0.42 * u, 0.22 + 0.34 * u * u, 0);
        ball.visible = true;
      } else if (p < 0.92) {
        const u = (p - 0.66) / 0.26;
        ball.position.set(0.18 + 0.42 * u, 0.56 + 0.42 * u, 0);
        ball.visible = true;
      } else {
        ball.visible = false;
      }
    };
  },

  // 13 · Quadrature: angled light-table with 3D grid squares raising inside an elliptical loop
  "quadrature": (root, m) => {
    const board = new THREE.Group();
    board.position.set(0, 0.36, 0);
    board.rotation.x = 0.46;
    root.add(board);

    addBox(board, 1.24, 0.1, 0.96, m.brand, 0, 0, 0);
    addBox(board, 0.96, 0.04, 0.78, m.surface, -0.06, 0.06, 0, false);

    // 5×5 grid of 3D tiles rendered via 2 InstancedMeshes (1 inside/accent, 1 outside/brand)
    const tileGeo = new THREE.BoxGeometry(0.14, 0.07, 0.12);
    const inItems = [];
    const outItems = [];
    let orderIdx = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const nx = (c - 2) / 2.2;
        const ny = (r - 2) / 2.2;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1.28) continue;
        const entry = { x: -0.06 + (c - 2) * 0.16, z: (r - 2) * 0.14, order: orderIdx++ };
        if (d2 < 0.55) inItems.push(entry);
        else outItems.push(entry);
      }
    }
    const inInst = new THREE.InstancedMesh(tileGeo, m.accent, inItems.length);
    const outInst = new THREE.InstancedMesh(tileGeo, m.brand, outItems.length);
    inInst.castShadow = inInst.receiveShadow = true;
    outInst.castShadow = outInst.receiveShadow = true;
    board.add(inInst, outInst);

    // Elliptical outline ring floating over grid
    const ellipse = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 8, 28), m.ink);
    ellipse.rotation.x = Math.PI / 2;
    ellipse.scale.set(1.08, 0.9, 1);
    ellipse.position.set(-0.06, 0.15, 0);
    board.add(ellipse);

    // Support legs
    addBox(root, 0.12, 0.46, 0.12, sharedDarkMetal, -0.46, 0.23, -0.28);
    addBox(root, 0.12, 0.46, 0.12, sharedDarkMetal, 0.46, 0.23, -0.28);
    mergeDirectMeshes(root);
    mergeDirectMeshes(board, new Set([inInst, outInst]));

    const total = orderIdx;
    const syncGroup = (inst, list, p) => {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const thresh = (item.order / total) * 0.72;
        const on = p >= thresh && p < 0.94;
        _dummyObj.position.set(item.x, on ? 0.105 : 0.072, item.z);
        _dummyObj.rotation.set(0, 0, 0);
        _dummyObj.scale.set(1, on ? 1 : 0.15, 1);
        _dummyObj.updateMatrix();
        inst.setMatrixAt(i, _dummyObj.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };

    return (t) => {
      const p = (t % 4.0) / 4.0;
      syncGroup(inInst, inItems, p);
      syncGroup(outInst, outItems, p);
    };
  },

  // 14 · Metric Lab: standing 3D easel holding a city-block relief tracing Manhattan vs Euclidean path
  "metric-lab": (root, m) => {
    // Easel A-frame legs
    const backLeg = addBox(root, 0.06, 1.05, 0.06, sharedDarkMetal, 0, 0.5, -0.22);
    backLeg.rotation.x = -0.32;
    const easel = new THREE.Group();
    easel.position.set(0, 0.58, 0.04);
    easel.rotation.x = -0.18;
    root.add(easel);

    addBox(easel, 0.96, 0.9, 0.09, m.brand, 0, 0, 0);
    addBox(easel, 0.82, 0.76, 0.04, m.surface, 0, 0, 0.055, false);
    addBox(easel, 1.04, 0.07, 0.16, m.surface, 0, -0.48, 0.06);

    // Taxicab stair-step glowing segments rendered via 1 InstancedMesh
    const steps = [
      [-0.26, -0.24], [-0.14, -0.24], [-0.14, -0.12], [-0.02, -0.12],
      [-0.02, 0.0], [0.1, 0.0], [0.1, 0.12], [0.22, 0.12], [0.22, 0.24],
    ];
    const stepInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.085, 0.07), m.accent, steps.length);
    stepInst.castShadow = stepInst.receiveShadow = true;
    easel.add(stepInst);

    // Euclidean direct bar
    const chord = addBox(easel, 0.72, 0.036, 0.05, m.ink, -0.02, 0, 0.135);
    chord.rotation.z = Math.PI / 4;

    // Mint endpoints A & B
    addBox(easel, 0.12, 0.12, 0.1, m.tile2, -0.26, -0.24, 0.11);
    addBox(easel, 0.12, 0.12, 0.1, m.tile2, 0.22, 0.24, 0.11);
    mergeDirectMeshes(easel, new Set([chord, stepInst]));

    return (t) => {
      const p = (t % 4.0) / 4.0;
      for (let i = 0; i < steps.length; i++) {
        const on = p >= (i / steps.length) * 0.45 && p < 0.92;
        _dummyObj.position.set(steps[i][0], steps[i][1], 0.09);
        _dummyObj.rotation.set(0, 0, 0);
        _dummyObj.scale.setScalar(on ? 1 : 0.0001);
        _dummyObj.updateMatrix();
        stepInst.setMatrixAt(i, _dummyObj.matrix);
      }
      stepInst.instanceMatrix.needsUpdate = true;
      const eu = p > 0.52 && p < 0.92 ? Math.min(1, (p - 0.52) / 0.24) : 0.001;
      chord.scale.x = eu;
      chord.visible = p > 0.52 && p < 0.92;
    };
  },

  // 15 · Attractor Lab: orchid IFS fractal plotter console building a 3D Sierpinski fractal pyramid
  "attractor-lab": (root, m) => {
    addBox(root, 1.12, 0.14, 0.84, m.brand, 0, 0.07, 0);
    addBox(root, 0.94, 0.05, 0.68, m.surface, 0, 0.165, 0);
    mergeDirectMeshes(root);
    const ledMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.9 });
    addBox(root, 0.14, 0.06, 0.05, ledMat, 0.36, 0.08, 0.43);

    // 16 level-2 Sierpinski sub-tetrahedra rendered via 1 InstancedMesh!
    const subGeo = new THREE.ConeGeometry(0.14, 0.22, 3);
    const coords = [];
    const build = (cx, cy, cz, s, depth) => {
      if (depth === 0) {
        coords.push([cx, cy, cz]);
        return;
      }
      const r = s * 0.5;
      const h = s * 0.78;
      build(cx, cy + h, cz, r, depth - 1);
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3 + Math.PI / 6;
        build(cx + Math.cos(a) * r * 1.15, cy, cz + Math.sin(a) * r * 1.15, r, depth - 1);
      }
    };
    build(0, 0.3, 0, 0.56, 2);
    const prismInst = new THREE.InstancedMesh(subGeo, m.accent, coords.length);
    prismInst.castShadow = true;
    root.add(prismInst);

    return (t) => {
      const p = (t % 4.2) / 4.2;
      for (let i = 0; i < coords.length; i++) {
        const order = (i * 7) % coords.length;
        const thresh = (order / coords.length) * 0.65;
        const on = p >= thresh && p < 0.92;
        _dummyObj.position.set(coords[i][0], coords[i][1], coords[i][2]);
        _dummyObj.rotation.set(0, 0, 0);
        _dummyObj.scale.setScalar(on ? 1 : 0.0001);
        _dummyObj.updateMatrix();
        prismInst.setMatrixAt(i, _dummyObj.matrix);
      }
      prismInst.instanceMatrix.needsUpdate = true;
      ledMat.emissiveIntensity = Math.sin(t * 7) > 0 ? 1.1 : 0.15;
    };
  },

  // 16 · Series Lab: Argand-plane oscilloscope with animated 3D converging polygonal spiral & glowing limit cube
  "series-lab": (root, m) => {
    addBox(root, 1.24, 0.84, 0.5, m.brand, 0, 0.44, 0);
    addBox(root, 0.8, 0.66, 0.06, m.surface, -0.14, 0.46, 0.24, false);
    // Side knobs
    addCyl(root, 0.075, 0.075, 0.06, m.tile2, 0.43, 0.62, 0.26, 14).rotation.x = Math.PI / 2;
    addCyl(root, 0.075, 0.075, 0.06, m.surface, 0.43, 0.4, 0.26, 14).rotation.x = Math.PI / 2;
    mergeDirectMeshes(root);
    addBox(root, 0.16, 0.08, 0.05, m.accent, 0.43, 0.2, 0.26);

    // 3D polygonal partial-sum segments standing proud of the Argand screen
    const pts2d = [
      [-0.44, 0.22], [0.06, 0.22], [0.14, 0.58], [-0.08, 0.68],
      [-0.16, 0.54], [-0.08, 0.46], [-0.02, 0.5], [-0.04, 0.54],
    ];
    const segs = [];
    for (let i = 0; i < pts2d.length - 1; i++) {
      const a = new THREE.Vector3(pts2d[i][0], pts2d[i][1], 0.29);
      const b = new THREE.Vector3(pts2d[i + 1][0], pts2d[i + 1][1], 0.29);
      const d = b.clone().sub(a);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, d.length(), 8), m.ink);
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      root.add(bar);
      segs.push(bar);
    }
    const lim = addBox(root, 0.1, 0.1, 0.09, m.accent, -0.05, 0.53, 0.3);

    return (t) => {
      const p = (t % 3.8) / 3.8;
      segs.forEach((s, i) => {
        const thresh = (i / segs.length) * 0.66;
        s.visible = p >= thresh && p < 0.94;
      });
      const pulse = p > 0.66 && p < 0.94 ? 1.25 : 0.85;
      lim.scale.setScalar(pulse);
      lim.rotation.z = t * 1.4;
    };
  },

  // 17 · Surface Lab XR: 3D double-cone sculpture on turntable with sliding translucent conic-section plane
  "surface-lab-xr": (root, m) => {
    addCyl(root, 0.46, 0.52, 0.12, m.brand, 0, 0.06, 0, 22, true);
    addCyl(root, 0.36, 0.38, 0.06, m.surface, 0, 0.15, 0, 20);

    // Double cone sculpture
    const botCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.46, 20), m.surface);
    botCone.position.set(0, 0.41, 0);
    botCone.castShadow = true;
    addOutline(botCone, 30);
    root.add(botCone);

    const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.46, 20), m.surface);
    topCone.position.set(0, 0.87, 0);
    topCone.rotation.x = Math.PI;
    topCone.castShadow = true;
    addOutline(topCone, 30);
    root.add(topCone);

    // Sliding translucent slicing plane + dynamically scaling conic ellipse ring
    const slice = new THREE.Group();
    slice.position.set(0, 0.34, 0);
    root.add(slice);

    const planeMat = makeMat(hexNum(m.tile2Hex), { transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    addBox(slice, 0.82, 0.02, 0.72, planeMat, 0, 0, 0);
    const conicRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.026, 10, 28), m.accent);
    conicRing.rotation.x = Math.PI / 2;
    slice.add(conicRing);
    mergeDirectMeshes(root);

    return (t) => {
      const s = Math.sin(t * 2.0); // -1 .. +1
      const y = 0.64 + s * 0.32; // sweeps across both cones through vertex y = 0.64!
      slice.position.y = y;
      const rScale = Math.max(0.14, Math.abs(s) * 0.96);
      conicRing.scale.set(rScale, rScale, 1);
    };
  },

  // 18 · Fourier Lab XR: mechanical frequency-winding drum with spinning 3D polar cardioid & orange CM sphere
  "fourier-lab-xr": (root, m) => {
    addBox(root, 1.06, 0.12, 0.56, m.brand, 0, 0.06, 0);
    addBox(root, 0.88, 0.88, 0.32, m.brand, -0.04, 0.56, -0.04);
    const face = addCyl(root, 0.36, 0.36, 0.05, m.surface, -0.04, 0.56, 0.13, 24, true);
    face.rotation.x = Math.PI / 2;

    // Side winding crank
    const crank = new THREE.Group();
    crank.position.set(0.42, 0.56, -0.04);
    root.add(crank);
    addBox(crank, 0.16, 0.05, 0.05, sharedChrome, 0.08, 0, 0, false);
    addBox(crank, 0.06, 0.24, 0.06, m.tile2, 0.16, 0.1, 0);

    // Rotating polar wound signal cardioid tube + orange center-of-mass beacon
    const rotor = new THREE.Group();
    rotor.position.set(-0.04, 0.56, 0.19);
    root.add(rotor);

    const cPts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = 0.15 + 0.12 * Math.cos(a);
      cPts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const cardioid = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cPts, true), 40, 0.022, 6, true),
      m.pos,
    );
    rotor.add(cardioid);
    mergeDirectMeshes(root);
    addSphere(rotor, 0.065, m.accent, 0.08, 0, 0.02, 14);

    return (t) => {
      rotor.rotation.z = -t * 1.4;
      crank.rotation.x = t * 1.4;
    };
  },

  // 19 · Parameter Lab XR: vertical k-axis extrusion frame with stacked rings & rising glowing solution slice
  "parameter-lab-xr": (root, m) => {
    addBox(root, 1.12, 0.12, 0.68, m.brand, 0, 0.06, 0);
    // Left k-axis vertical rail + sliding yellow knob
    addCyl(root, 0.032, 0.032, 0.96, sharedChrome, -0.42, 0.6, 0.06, 10);
    const knob = addBox(root, 0.18, 0.12, 0.16, m.tile2, -0.42, 0.6, 0.06);

    // Extruded stacked blue ellipses
    for (const [ry, rad] of [[0.28, 0.16], [0.54, 0.25], [0.8, 0.34]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.018, 8, 26), m.pos);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0.12, ry, 0);
      root.add(ring);
    }

    // Rising glowing violet solution slice
    const sliceMat = makeMat(hexNum(m.accentHex), { transparent: true, opacity: 0.42, emissive: hexNum(m.accentHex), emissiveIntensity: 0.35 });
    const slice = new THREE.Group();
    slice.position.set(0.12, 0.6, 0);
    root.add(slice);
    const disk = addCyl(slice, 0.36, 0.36, 0.022, sliceMat, 0, 0, 0, 24);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.024, 8, 28), m.accent);
    rim.rotation.x = Math.PI / 2;
    slice.add(rim);
    mergeDirectMeshes(root, new Set([knob]));

    return (t) => {
      const u = 0.5 + 0.5 * Math.sin(t * 1.7);
      const y = 0.26 + u * 0.62;
      const sc = 0.44 + u * 0.58;
      knob.position.y = y;
      slice.position.y = y;
      slice.scale.set(sc, 1, sc);
      disk.rotation.y = t * 0.5;
    };
  },

  // 20 · Composition Lab XR: 3-plane orthogonal stage (xy, yz, xz) with function tubes & linked sliding beads
  "composition-lab-xr": (root, m) => {
    addBox(root, 1.18, 0.1, 0.72, m.brand, 0, 0.05, 0);
    // Upright back xz plane & right yz plane
    addBox(root, 1.02, 0.82, 0.04, m.surface, 0, 0.51, -0.26);
    addBox(root, 0.04, 0.82, 0.58, m.surface, 0.5, 0.51, 0.03);

    // Bold violet g∘f curve tube on back plane
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      pts.push(new THREE.Vector3(-0.38 + 0.76 * u, 0.24 + 0.52 * Math.sin(u * Math.PI * 0.55) + 0.08 * Math.sin(u * 5), -0.2));
    }
    const curve = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.024, 6, false), m.mom);
    root.add(curve);
    mergeDirectMeshes(root);

    // Input x bar + yellow bead & green linked output bead
    addCyl(root, 0.016, 0.016, 0.82, sharedDarkMetal, 0, 0.22, 0.12, 8).rotation.z = Math.PI / 2;
    const xBead = addSphere(root, 0.072, m.tile2, 0, 0.22, 0.12);
    const yBead = addSphere(root, 0.072, m.vel, 0, 0.56, -0.18);

    return (t) => {
      const u = 0.5 + 0.5 * Math.sin(t * 1.65);
      const x = -0.34 + 0.68 * u;
      xBead.position.x = x;
      yBead.position.set(x, 0.24 + 0.52 * Math.sin(u * Math.PI * 0.55) + 0.08 * Math.sin(u * 5), -0.18);
    };
  },

  // 21 · Dynagraph XR: lime twin-upright parallel-axis jig with sliding beads & dynamic mapping rod
  "dynagraph-xr": (root, m) => {
    addBox(root, 1.32, 0.1, 0.54, m.brand, 0, 0.05, 0);
    addBox(root, 0.12, 0.86, 0.22, m.brand, -0.58, 0.52, 0);
    addBox(root, 0.12, 0.86, 0.22, m.brand, 0.58, 0.52, 0);
    // Two parallel horizontal chrome axes
    const topRod = addCyl(root, 0.022, 0.022, 1.1, sharedChrome, 0, 0.78, 0, 10);
    topRod.rotation.z = Math.PI / 2;
    const botRod = addCyl(root, 0.022, 0.022, 1.1, sharedChrome, 0, 0.34, 0, 10);
    botRod.rotation.z = Math.PI / 2;

    const inBead = addSphere(root, 0.085, m.tile2, 0, 0.78, 0);
    const outBead = addSphere(root, 0.08, m.accent, 0, 0.34, 0);

    // Dynamic connecting arrow cylinder stretching between input & output beads
    const link = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 8), m.pos);
    root.add(link);
    mergeDirectMeshes(root, new Set([inBead, outBead, link]));

    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    return (t) => {
      const s = Math.sin(t * 1.65);
      const xIn = s * 0.4;
      const xOut = Math.sin(s * 1.45) * 0.34 + 0.08;
      inBead.position.x = xIn;
      outBead.position.x = xOut;

      vA.set(xIn, 0.78, 0);
      vB.set(xOut, 0.34, 0);
      dir.subVectors(vB, vA);
      const len = dir.length();
      link.position.copy(vA).add(vB).multiplyScalar(0.5);
      link.scale.set(1, len, 1);
      link.quaternion.setFromUnitVectors(up, dir.normalize());
    };
  },

  // 22 · Attractor Lab XR: holographic 3D IFS fractal stage with floating rotating Sierpinski tetrahedron & wireframe map cage
  "attractor-lab-xr": (root, m) => {
    // Orchid holographic projector base + chrome ring
    addBox(root, 1.12, 0.12, 0.84, m.brand, 0, 0.06, 0);
    addCyl(root, 0.36, 0.42, 0.06, sharedDarkMetal, 0, 0.15, 0, 12);
    const emitterMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.95 });
    addCyl(root, 0.24, 0.24, 0.03, emitterMat, 0, 0.19, 0, 12, false);
    mergeDirectMeshes(root);

    // Floating rotating 3D IFS cage + 4 sub-tetrahedra (Sierpinski tetrahedron)
    const holo = new THREE.Group();
    holo.position.set(0, 0.64, 0);
    root.add(holo);

    const cageEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.68, 0.68, 0.68)),
      new THREE.LineBasicMaterial({ color: hexNum(m.accentHex), transparent: true, opacity: 0.7 })
    );
    holo.add(cageEdges);

    const tetGeo = new THREE.ConeGeometry(0.16, 0.26, 3);
    const verts = [
      [0, 0.16, 0, m.tile2],
      [-0.17, -0.14, 0.12, m.accent],
      [0.17, -0.14, 0.12, m.accent],
      [0, -0.14, -0.18, m.brand],
    ];
    const tets = verts.map(([x, y, z, mat]) => {
      const mesh = new THREE.Mesh(tetGeo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      addOutline(mesh, 15);
      holo.add(mesh);
      return mesh;
    });

    return (t) => {
      holo.rotation.y = t * 0.75;
      holo.position.y = 0.64 + Math.sin(t * 2.1) * 0.045;
      const pulse = 0.88 + 0.12 * Math.sin(t * 3.4);
      tets[0].scale.setScalar(pulse);
      emitterMat.emissiveIntensity = 0.75 + 0.35 * Math.sin(t * 3.4);
    };
  },

  // 23 · Zeta Lab: crimson complex-plane domain map with translucent Re s = 1/2 critical-strip
  //      glass curtain, 3D weaving ζ(1/2 + it) curve, 3 pulsing golden zeros & sliding t-scanner
  "zeta-lab": (root, m) => {
    // Stepped crimson spectrometer plinth
    addBox(root, 1.28, 0.12, 0.86, m.brand, 0, 0.06, 0);
    addBox(root, 1.14, 0.04, 0.72, m.surface, 0, 0.14, 0);

    // Chrome critical-strip gantry frame (left/right posts + top bridge)
    addCyl(root, 0.028, 0.032, 0.88, sharedChrome, -0.5, 0.56, -0.06, 10);
    addCyl(root, 0.028, 0.032, 0.88, sharedChrome, 0.5, 0.56, -0.06, 10);
    addBox(root, 1.08, 0.065, 0.08, m.brand, 0, 1.0, -0.06);
    // Small front-right tuning dial housing
    addBox(root, 0.24, 0.09, 0.2, m.ink, 0.44, 0.18, 0.25);

    // Miniature domain-coloured ζ(s) complex-plane map on deck
    const mapTex = makeScreenTexture((ctx, w, h) => {
      // Domain-coloured phase/modulus approximation with pole at right & 3 zeros along critical line
      const zeros = [
        [w * 0.26, h * 0.5],
        [w * 0.5, h * 0.5],
        [w * 0.74, h * 0.5],
      ];
      const pole = [w * 0.88, h * 0.78];
      for (let y = 0; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
          let re = 1, im = 0;
          for (const [zx, zy] of zeros) {
            const dx = (x - zx) / 14;
            const dy = (y - zy) / 14;
            const nr = re * dx - im * dy;
            const ni = re * dy + im * dx;
            re = nr;
            im = ni;
          }
          const pdx = (x - pole[0]) / 12;
          const pdy = (y - pole[1]) / 12;
          const pd2 = pdx * pdx + pdy * pdy + 0.06;
          const zr = (re * pdx + im * pdy) / pd2;
          const zi = (im * pdx - re * pdy) / pd2;
          const mag = Math.hypot(zr, zi);
          const hue = ((Math.atan2(zi, zr) / (Math.PI * 2) + 1) % 1) * 360;
          const band = 0.88 + 0.12 * (Math.log2(mag + 0.05) - Math.floor(Math.log2(mag + 0.05)));
          const lit = Math.round((16 + 70 * (mag / (mag + 0.9))) * band);
          ctx.fillStyle = `hsl(${Math.round(hue)}, 78%, ${Math.min(92, lit)}%)`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Highlighted critical strip band + dashed Re s = 1/2 line
      ctx.fillStyle = "rgba(15, 110, 140, 0.22)";
      ctx.fillRect(0, Math.round(h * 0.34), w, Math.round(h * 0.32));
      ctx.fillStyle = "#fff5f7";
      for (let x = 3; x < w - 3; x += 6) ctx.fillRect(x, Math.round(h * 0.5) - 1, 3, 2);
    }, 64, 42);
    const mapPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.64),
      toonMat(0xffffff, { map: mapTex, emissive: 0xffffff, emissiveMap: mapTex, emissiveIntensity: 0.16 }),
    );
    mapPlane.rotation.x = -Math.PI / 2;
    mapPlane.position.set(0, 0.165, 0);
    root.add(mapPlane);

    // Translucent blue-teal critical-strip curtain along Re s = 1/2
    const stripMat = makeMat(hexNum(m.accentHex), {
      transparent: true,
      opacity: 0.26,
      emissive: hexNum(m.accentHex),
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.022), stripMat);
    strip.position.set(0, 0.56, -0.06);
    root.add(strip);

    // Critical line axis rod across the curtain
    const critAxis = addCyl(root, 0.012, 0.012, 0.96, m.ink, 0, 0.56, -0.04, 8);
    critAxis.rotation.z = Math.PI / 2;

    // 3D weaving ζ(1/2 + it) curve crossing the critical line at 3 non-trivial zeros
    const zeroXs = [-0.28, 0.0, 0.28];
    const curvePts = [];
    for (let i = 0; i <= 36; i++) {
      const u = i / 36;
      const x = -0.44 + u * 0.88;
      // Smooth wave with zeros at x = -0.28, 0.0, +0.28
      const phase = ((x + 0.28) / 0.28) * Math.PI;
      const y = 0.56 + Math.sin(phase) * (0.17 + 0.05 * u);
      const z = -0.04 + Math.cos(phase * 0.5) * 0.08;
      curvePts.push(new THREE.Vector3(x, y, z));
    }
    const zetaCurve = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), 42, 0.022, 7, false),
      m.accent,
    );
    zetaCurve.castShadow = true;
    root.add(zetaCurve);

    mergeDirectMeshes(root);

    // 3 glowing golden non-trivial zeros pinned on Re s = 1/2
    const zeroNodes = zeroXs.map((zx) => {
      const zm = makeMat(hexNum(m.tile2Hex), { emissive: hexNum(m.tile2Hex), emissiveIntensity: 0.35 });
      const orb = addSphere(root, 0.062, zm, zx, 0.56, -0.035, 14);
      return { orb, mat: zm, x: zx };
    });

    // Sliding t-scanner cursor gliding along the critical line
    const scanner = new THREE.Group();
    scanner.position.set(0, 0.56, -0.04);
    root.add(scanner);
    const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 6, 18), m.tile2);
    scanRing.rotation.y = Math.PI / 2;
    scanner.add(scanRing);
    addBox(scanner, 0.018, 0.72, 0.03, m.tile2, 0, 0, 0);

    // Rotating phase dial knob on front-right housing
    const dial = addCyl(root, 0.055, 0.055, 0.04, m.tile2, 0.44, 0.24, 0.25, 12);
    addBox(dial, 0.018, 0.022, 0.045, m.ink, 0, 0.022, 0.018);

    return (t) => {
      const p = (t % 4.4) / 4.4;
      const sx = Math.sin(p * Math.PI * 2) * 0.4;
      scanner.position.x = sx;
      dial.rotation.y = -t * 1.4;
      for (const z of zeroNodes) {
        const dist = Math.abs(sx - z.x);
        const hit = Math.max(0, 1 - dist / 0.14);
        z.orb.scale.setScalar(1 + hit * 0.42);
        z.mat.emissiveIntensity = 0.25 + hit * 1.1;
      }
    };
  },

  // 24 · Sequence Lab: berry-magenta complex iteration turntable with pixel-art Mandelbrot map,
  //      chrome escape circle |z| = R, 3D polygonal orbit trail & hopping golden iterate marble
  "sequence-lab": (root, m) => {
    // Octagonal berry-magenta instrument deck + front-right parameter console
    addCyl(root, 0.52, 0.58, 0.13, m.brand, -0.06, 0.065, 0, 8);
    addBox(root, 0.34, 0.16, 0.44, m.brand, 0.48, 0.08, 0.14);
    addBox(root, 0.24, 0.04, 0.34, m.surface, 0.48, 0.17, 0.14);

    // Raised chrome escape-circle ring |z| = R on 4 dark-metal standoffs
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addCyl(root, 0.018, 0.022, 0.14, sharedDarkMetal, -0.06 + Math.cos(a) * 0.46, 0.19, Math.sin(a) * 0.46, 8);
    }
    const escapeRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 8, 28), sharedChrome);
    escapeRing.rotation.x = Math.PI / 2;
    escapeRing.position.set(-0.06, 0.25, 0);
    escapeRing.castShadow = true;
    root.add(escapeRing);

    // Pixel-art Mandelbrot / complex-plane fractal disc on the deck
    const fracTex = makeScreenTexture((ctx, w, h) => {
      ctx.fillStyle = m.surfHex;
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rad = w * 0.47;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const dx = (px - cx) / rad;
          const dy = (py - cy) / rad;
          if (dx * dx + dy * dy > 1) continue;
          const cr = dx * 1.45 - 0.5;
          const ci = dy * 1.45;
          let zr = 0, zi = 0, it = 0;
          const maxIt = 22;
          while (zr * zr + zi * zi <= 4 && it < maxIt) {
            const nr = zr * zr - zi * zi + cr;
            zi = 2 * zr * zi + ci;
            zr = nr;
            it++;
          }
          if (it === maxIt) ctx.fillStyle = m.inkHex;
          else if (it > 10) ctx.fillStyle = m.accentHex;
          else if (it > 5) ctx.fillStyle = m.brandHex;
          else if (it > 3) ctx.fillStyle = m.tile2Hex;
          else ctx.fillStyle = m.surfHex;
          ctx.fillRect(px, py, 1, 1);
        }
      }
      // Subtle axes cross
      ctx.fillStyle = "rgba(38, 7, 30, 0.35)";
      ctx.fillRect(Math.round(cx), 4, 1, h - 8);
      ctx.fillRect(4, Math.round(cy), w - 8, 1);
    }, 64, 64);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 24),
      toonMat(0xffffff, { map: fracTex, emissive: 0xffffff, emissiveMap: fracTex, emissiveIntensity: 0.14 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(-0.06, 0.136, 0);
    root.add(disc);

    // 3D converging complex orbit vertices z0 -> z1 -> ... -> z6 (rising gently into a spiral)
    const orbitPts = [
      new THREE.Vector3(-0.34, 0.24, 0.24),
      new THREE.Vector3(-0.24, 0.36, -0.26),
      new THREE.Vector3(0.24, 0.48, -0.18),
      new THREE.Vector3(0.14, 0.6, 0.2),
      new THREE.Vector3(-0.16, 0.72, 0.12),
      new THREE.Vector3(0.06, 0.82, -0.06),
      new THREE.Vector3(-0.06, 0.9, 0.02),
    ];

    // Starting seed cube z0 (gold) & intermediate pins
    addBox(root, 0.09, 0.09, 0.09, m.tile2, orbitPts[0].x, orbitPts[0].y, orbitPts[0].z);
    for (let i = 1; i < orbitPts.length - 1; i++) {
      const p = orbitPts[i];
      addBox(root, 0.068, 0.068, 0.068, i % 2 ? m.brand : m.surface, p.x, p.y, p.z);
    }

    // Small decorative key on front-right console
    addBox(root, 0.09, 0.04, 0.07, m.accent, 0.48, 0.2, 0.26);
    mergeDirectMeshes(root);

    // Animated orbit step connectors between successive iterates
    const stepBars = [];
    for (let i = 0; i < orbitPts.length - 1; i++) {
      const a = orbitPts[i];
      const b = orbitPts[i + 1];
      const d = b.clone().sub(a);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, d.length(), 7), m.ink);
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      bar.castShadow = true;
      root.add(bar);
      stepBars.push(bar);
    }

    // Glowing teal limit / fixed-point beacon at the orbit's convergence point
    const limMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.45 });
    const lim = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), limMat);
    lim.position.copy(orbitPts[orbitPts.length - 1]);
    lim.castShadow = true;
    root.add(lim);

    // Hopping golden iterate marble tracing z0 -> z1 -> ... -> limit
    const hopper = addSphere(root, 0.062, m.tile2, orbitPts[0].x, orbitPts[0].y, orbitPts[0].z, 12);

    // Rotating parameter knob `c` on front-right console
    const knob = addCyl(root, 0.06, 0.065, 0.055, m.tile2, 0.48, 0.22, 0.05, 12);
    addBox(knob, 0.018, 0.02, 0.048, m.ink, 0, 0.03, 0.02);

    const nSteps = stepBars.length;
    return (t) => {
      const p = (t % 4.2) / 4.2;
      const activeSpan = 0.74;
      const prog = Math.min(1, p / activeSpan) * nSteps;
      const segIdx = Math.max(0, Math.min(nSteps - 1, Math.floor(prog)));
      const frac = prog >= nSteps ? 1 : prog - segIdx;

      // Reveal orbit segments as the marble lands on each iterate
      for (let i = 0; i < nSteps; i++) {
        stepBars[i].visible = p < 0.94 && i < Math.ceil(prog);
      }

      // Parabolic hop between orbitPts[segIdx] and orbitPts[segIdx + 1]
      const a = orbitPts[segIdx];
      const b = orbitPts[segIdx + 1];
      hopper.position.lerpVectors(a, b, frac);
      hopper.position.y += Math.sin(frac * Math.PI) * 0.14;
      hopper.visible = p < 0.94;

      // Pulse the teal convergence beacon once the orbit settles
      const settled = p >= activeSpan && p < 0.94;
      lim.rotation.y = t * 1.8;
      lim.scale.setScalar(settled ? 1.28 + Math.sin(t * 10) * 0.08 : 0.92);
      limMat.emissiveIntensity = settled ? 1.05 : 0.35;
      knob.rotation.y = Math.sin(t * 0.9) * 1.1;
    };
  },

  // Epicycle Lab: a drawing board where a large and a small wheel, turning opposite ways, carry a pen along the curve
  // z(t) = R e^{it} + r e^{-2it} already inked on the sheet
  "epicycle-lab": (root, m) => {
    addBox(root, 1.2, 0.1, 0.86, m.brand, 0, 0.05, 0);
    addBox(root, 0.86, 0.07, 0.2, m.ink, 0, 0.13, -0.2);

    // The board leans back; everything on it lives in its own plane (x across, y up)
    const board = new THREE.Group();
    board.position.set(0, 0.64, -0.16);
    board.rotation.x = -0.16;
    root.add(board);
    addBox(board, 1.12, 1.0, 0.07, m.brand, 0, 0, 0);
    addBox(board, 1.0, 0.88, 0.02, m.surface, 0, 0, 0.04, false);
    // T-square along the lower edge
    addBox(board, 1.12, 0.05, 0.03, m.tile2, 0, -0.41, 0.06);
    mergeDirectMeshes(root);
    mergeDirectMeshes(board);

    const R = 0.25;
    const r = 0.12;
    const at = (a) => new THREE.Vector3(R * Math.cos(a) + r * Math.cos(2 * a), 0.03 + R * Math.sin(a) - r * Math.sin(2 * a), 0.065);
    const curvePts = Array.from({ length: 60 }, (_, i) => at((i / 60) * Math.PI * 2));
    const curve = new THREE.CatmullRomCurve3(curvePts, true);
    board.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.012, 6, true), m.accent));

    // Fixed ring of the large wheel, its arm, then the small wheel and its arm
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.008, 6, 40), m.ink);
    ring.position.set(0, 0.03, 0.06);
    board.add(ring);
    const big = new THREE.Group();
    big.position.set(0, 0.03, 0.1);
    board.add(big);
    addBox(big, R, 0.03, 0.02, m.ink, R / 2, 0, 0);
    addCyl(big, 0.035, 0.035, 0.05, m.tile2, 0, 0, 0, 12).rotation.x = Math.PI / 2;
    const small = new THREE.Group();
    small.position.set(R, 0, 0.025);
    big.add(small);
    addCyl(small, r, r, 0.025, m.tile2, 0, 0, 0, 24).rotation.x = Math.PI / 2;
    addBox(small, r, 0.022, 0.02, m.ink, r / 2, 0, 0.02);
    addSphere(small, 0.036, m.accent, r, 0, 0.02, 12);

    return (t) => {
      const a = (t * Math.PI * 2) / 6;
      big.rotation.z = a;
      // the small arm keeps its own angle, -2a, whatever carries it
      small.rotation.z = -3 * a;
    };
  },

  // Debt Lab: an upright cobweb board (d_{n+1} = k d_n - s against the diagonal) where a gold marble steps along the
  // cobweb to the fixed point, and a stack of coins, the debt, that shrinks with each step
  "debt-lab": (root, m) => {
    // Deck and the board's foot
    addBox(root, 1.2, 0.1, 0.86, m.brand, 0, 0.05, 0);
    addBox(root, 1.04, 0.03, 0.7, m.surface, 0, 0.115, 0);
    addBox(root, 0.98, 0.08, 0.16, m.ink, -0.08, 0.17, -0.26);

    // The board leans back a little; its diagram lives in the board's own plane (u across, v up)
    const board = new THREE.Group();
    board.position.set(-0.08, 0.21, -0.27);
    board.rotation.x = -0.14;
    root.add(board);
    addBox(board, 0.96, 0.86, 0.06, m.brand, 0, 0.43, 0);
    const SIZE = 0.74;
    const U0 = -SIZE / 2;
    const V0 = 0.06;
    const K = 0.45; // slope of the debt map, below 1: the fixed point attracts
    const S = 0.2;
    const f = (d) => K * d + S;
    const D_STAR = S / (1 - K);
    const tex = makeScreenTexture((ctx, w, h) => {
      ctx.fillStyle = m.surfHex;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(17, 28, 41, 0.12)";
      for (let i = 8; i < w; i += 8) {
        ctx.fillRect(i, 0, 1, h);
        ctx.fillRect(0, i, w, 1);
      }
      ctx.fillStyle = m.inkHex;
      ctx.fillRect(2, 0, 2, h);
      ctx.fillRect(0, h - 4, w, 2);
      // the diagonal d_{n+1} = d_n, dashed
      for (let i = 0; i < w; i += 6) ctx.fillRect(i, h - 1 - i - 2, 3, 3);
      // the map, in ink
      for (let x = 0; x < w; x++) ctx.fillRect(x, Math.round(h - 1 - f(x / w) * h) - 1, 1, 3);
    }, 64, 64);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(SIZE, SIZE),
      toonMat(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }),
    );
    face.position.set(0, V0 + SIZE / 2, 0.031);
    board.add(face);

    // Coin stack (the debt) on the deck, front right
    const coinGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16);
    const coins = [];
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Mesh(coinGeo, i % 3 === 2 ? m.accent : m.tile2);
      c.position.set(0.38 + (i % 2) * 0.008, 0.155 + i * 0.052, 0.2);
      c.castShadow = true;
      root.add(c);
      coins.push(c);
    }
    mergeDirectMeshes(root, new Set(coins));
    mergeDirectMeshes(board, new Set([face]));

    // The cobweb, from d_0 on the diagonal: up or down to the map, across to the diagonal, and again
    const toBoard = (d, y) => new THREE.Vector3(U0 + d * SIZE, V0 + y * SIZE, 0.05);
    const pts = [];
    const ds = [0.92];
    let d = ds[0];
    pts.push(toBoard(d, d));
    for (let i = 0; i < 5; i++) {
      const next = f(d);
      pts.push(toBoard(d, next), toBoard(next, next));
      d = next;
      ds.push(d);
    }
    const bars = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dir = b.clone().sub(a);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, dir.length(), 6), m.accent);
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      board.add(bar);
      bars.push(bar);
    }
    const fixedMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.4 });
    const fixed = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), fixedMat);
    fixed.position.copy(toBoard(D_STAR, D_STAR));
    board.add(fixed);
    const marble = addSphere(board, 0.045, m.tile2, pts[0].x, pts[0].y, pts[0].z + 0.02, 12);

    const n = bars.length;
    const coinsFor = (debt) => Math.max(2, Math.round(debt * coins.length));
    return (t) => {
      const p = (t % 5) / 5;
      const span = 0.76;
      const prog = Math.min(1, p / span) * n;
      const seg = Math.min(n - 1, Math.floor(prog));
      const frac = prog >= n ? 1 : prog - seg;
      const shown = p < 0.95;
      for (let i = 0; i < n; i++) bars[i].visible = shown && i < Math.ceil(prog);
      marble.position.lerpVectors(pts[seg], pts[seg + 1], frac);
      marble.position.z += 0.02;
      marble.visible = shown;
      // the debt after the steps taken so far: one value per trip to the map and back
      const debt = shown ? ds[Math.min(ds.length - 1, Math.floor((prog + 1) / 2))] : ds[0];
      const count = coinsFor(debt);
      for (let i = 0; i < coins.length; i++) coins[i].visible = i < count;
      const settled = p >= span && shown;
      fixed.rotation.y = t * 1.6;
      fixed.scale.setScalar(settled ? 1.3 + Math.sin(t * 9) * 0.08 : 1);
      fixedMat.emissiveIntensity = settled ? 1 : 0.4;
    };
  },

  // Condition Lab XR: the unit cube split into probability blocks (B and not B across, A and not A up). Conditioning on
  // B renormalises: the not-B blocks shrink away and the B blocks stretch to fill the cube, then the cube springs back
  "condition-lab-xr": (root, m) => {
    addBox(root, 1.18, 0.1, 0.86, m.brand, 0, 0.05, 0);
    addBox(root, 1.02, 0.03, 0.7, m.surface, 0, 0.115, 0);
    const SIDE = 0.66;
    const BASE = 0.13;
    const P_B = 0.42; // P(B): the width of the B blocks
    const A_IN_B = 0.7; // P(A | B): the height of A inside B
    const A_OUT = 0.3; // P(A | not B)
    // cube edges in ink
    const h = SIDE / 2;
    for (const [w, ht, d, x, y, z] of [
      [SIDE, 0.024, 0.024, 0, BASE, -h], [SIDE, 0.024, 0.024, 0, BASE, h], [SIDE, 0.024, 0.024, 0, BASE + SIDE, -h], [SIDE, 0.024, 0.024, 0, BASE + SIDE, h],
      [0.024, 0.024, SIDE, -h, BASE, 0], [0.024, 0.024, SIDE, h, BASE, 0], [0.024, 0.024, SIDE, -h, BASE + SIDE, 0], [0.024, 0.024, SIDE, h, BASE + SIDE, 0],
      [0.024, SIDE, 0.024, -h, BASE + h, -h], [0.024, SIDE, 0.024, h, BASE + h, -h], [0.024, SIDE, 0.024, -h, BASE + h, h], [0.024, SIDE, 0.024, h, BASE + h, h],
    ]) addBox(root, w, ht, d, m.ink, x, y, z);
    mergeDirectMeshes(root);

    // blocks: unit boxes scaled each frame; [material, inB, isA]
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const blocks = [
      [m.accent, true, true],
      [m.surface, true, false],
      [m.tile2, false, true],
      [m.brand, false, false],
    ].map(([mat, inB, isA]) => {
      const b = new THREE.Mesh(unit, mat);
      b.castShadow = b.receiveShadow = true;
      root.add(b);
      return { b, inB, isA };
    });
    const D = SIDE - 0.05;
    const layout = (k) => {
      // k = 0: the whole cube; k = 1: conditioned on B (B fills the width)
      const wB = (P_B + (1 - P_B) * k) * D;
      const wN = (1 - P_B) * (1 - k) * D;
      const x0 = -D / 2;
      for (const { b, inB, isA } of blocks) {
        const w = inB ? wB : wN;
        const pa = inB ? A_IN_B : A_OUT;
        const hgt = (isA ? pa : 1 - pa) * D;
        const y = BASE + 0.025 + (isA ? hgt / 2 : pa * D + hgt / 2);
        const x = inB ? x0 + wB / 2 : x0 + wB + wN / 2;
        b.visible = w > 0.004;
        b.scale.set(Math.max(0.001, w), hgt, D);
        b.position.set(x, y, 0);
      }
    };
    layout(0);
    return (t) => {
      const p = (t % 5.4) / 5.4;
      // hold, condition on B, hold, spring back
      const e = p < 0.25 ? 0 : p < 0.45 ? (p - 0.25) / 0.2 : p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2;
      layout(e * e * (3 - 2 * e));
    };
  },

  // Limit Lab XR: two rods leaning apart, each with an interval on it (vermilion for the inputs, gold for the outputs).
  // Beads leave the first and land on the second along an arc; both intervals close and open together
  "limit-lab-xr": (root, m) => {
    addBox(root, 1.18, 0.1, 0.72, m.brand, 0, 0.05, 0);
    addBox(root, 1.0, 0.03, 0.54, m.surface, 0, 0.115, 0);
    mergeDirectMeshes(root);
    const rod = (x, z, lean, mat) => {
      const g = new THREE.Group();
      g.position.set(x, 0.13, z);
      g.rotation.z = lean;
      addCyl(g, 0.018, 0.018, 0.9, m.ink, 0, 0.45, 0, 8);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 10), m.ink);
      tip.position.y = 0.94;
      const bar = addCyl(g, 0.036, 0.036, 1, mat, 0, 0.48, 0, 12);
      const caps = [0, 1].map(() => addBox(g, 0.13, 0.03, 0.13, mat, 0, 0.48, 0));
      g.add(tip);
      root.add(g);
      g.updateMatrix();
      return {
        set(h) {
          bar.scale.y = 2 * h;
          caps[0].position.y = 0.48 - h;
          caps[1].position.y = 0.48 + h;
        },
        at: (y, out) => out.set(0, 0.48 + y, 0).applyMatrix4(g.matrix),
      };
    };
    const outs = rod(-0.4, -0.08, 0.16, m.tile2);
    const ins = rod(0.3, 0.08, -0.3, m.accent);
    const ball = new THREE.SphereGeometry(0.026, 10, 8);
    const beads = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const b = new THREE.Mesh(ball, i % 3 ? m.surface : m.ink);
      b.castShadow = true;
      root.add(b);
      return b;
    });
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const step = (t) => {
      const e = 0.5 - 0.5 * Math.cos((t % 5.2) / 5.2 * 2 * Math.PI);
      const h = 0.22 - 0.15 * e;
      outs.set(h);
      ins.set(h * 0.8);
      beads.forEach((b, i) => {
        const k = (t * 0.7 + i / beads.length) % 1;
        const u = ((i * 0.618) % 1) * 1.7 - 0.85;
        ins.at(u * h * 0.8, A);
        outs.at(u * h, B);
        b.position.lerpVectors(A, B, k);
        b.position.y += 0.2 * Math.sin(Math.PI * k);
      });
    };
    step(0); // the still pose, for reduced motion
    return step;
  },

  // Frame Lab XR: a gold ellipse fixed to the table, tilted at 45°, and a cobalt coordinate frame (two axes and a
  // dashed square) that turns to line up with the ellipse's main axes, then turns back: the object stays, the frame moves
  "frame-lab-xr": (root, m) => {
    addCyl(root, 0.6, 0.62, 0.1, m.brand, 0, 0.05, 0, 20);
    addCyl(root, 0.54, 0.54, 0.03, m.surface, 0, 0.115, 0, 20);
    mergeDirectMeshes(root);
    const ellipse = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 6, 32), m.tile2);
    ellipse.rotation.x = Math.PI / 2;
    ellipse.scale.set(1, 0.5, 1);
    const tilt = new THREE.Group();
    tilt.position.y = 0.15;
    tilt.rotation.y = Math.PI / 4;
    tilt.add(ellipse);
    ellipse.castShadow = true;
    root.add(tilt);

    const cage = new THREE.Group();
    cage.position.y = 0.2;
    root.add(cage);
    const axis = (dir) => {
      const a = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 8), m.accent);
      shaft.rotation.z = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 10), m.accent);
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = 0.47;
      shaft.castShadow = tip.castShadow = true;
      a.add(shaft, tip);
      a.rotation.y = dir;
      cage.add(a);
    };
    axis(0);
    axis(Math.PI / 2);
    addBox(cage, 0.08, 0.08, 0.08, m.accent, 0, 0, 0);
    // dashed square: three dashes per side
    const S = 0.34;
    for (let side = 0; side < 4; side++) {
      for (let k = -1; k <= 1; k++) {
        const along = k * 0.24;
        const dash = addBox(cage, 0.14, 0.016, 0.016, m.accent, 0, 0, 0);
        const a = (side * Math.PI) / 2;
        dash.position.set(Math.cos(a) * S - Math.sin(a) * along, 0, Math.sin(a) * S + Math.cos(a) * along);
        dash.rotation.y = -a + Math.PI / 2;
      }
    }
    return (t) => {
      const p = (t % 5) / 5;
      const e = p < 0.2 ? 0 : p < 0.5 ? (p - 0.2) / 0.3 : p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2;
      cage.rotation.y = (Math.PI / 4) * e * e * (3 - 2 * e);
    };
  },

  // Transform Lab XR: dual side-by-side graph frames — a stretching/translating orange parabola inside a cobalt
  // moving frame on the left, paired with its mirror dual frame on the right
  "transform-lab-xr": (root, m) => {
    addBox(root, 1.24, 0.08, 0.66, m.brand, 0, 0.04, 0);
    addBox(root, 1.12, 0.03, 0.54, m.surface, 0, 0.095, 0);
    // Two upright frame stands (curve-moves view on left, frame-moves view on right)
    for (const sx of [-0.31, 0.31]) {
      addBox(root, 0.52, 0.64, 0.035, m.surface, sx, 0.44, -0.06);
      addBox(root, 0.56, 0.035, 0.055, m.ink, sx, 0.77, -0.06);
      addBox(root, 0.56, 0.035, 0.055, m.ink, sx, 0.12, -0.06);
      addBox(root, 0.035, 0.68, 0.055, m.ink, sx - 0.26, 0.445, -0.06);
      addBox(root, 0.035, 0.68, 0.055, m.ink, sx + 0.26, 0.445, -0.06);
    }
    mergeDirectMeshes(root);

    const makeParabola = (mat) => {
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const u = -1 + (2 * i) / 16;
        pts.push(new THREE.Vector3(u * 0.16, 0.18 * u * u - 0.08, 0));
      }
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.016, 6, false), mat);
      mesh.castShadow = true;
      return mesh;
    };
    const makeAxes = (mat) => {
      const g = new THREE.Group();
      addBox(g, 0.38, 0.016, 0.016, mat, 0, 0, 0);
      addBox(g, 0.016, 0.38, 0.016, mat, 0, 0, 0);
      return g;
    };

    // Left panel: fixed axes, moving & stretching curve
    const leftAxes = makeAxes(m.ink);
    leftAxes.position.set(-0.31, 0.44, -0.025);
    root.add(leftAxes);
    const leftCurve = makeParabola(m.tile2);
    leftCurve.position.set(-0.31, 0.44, -0.01);
    root.add(leftCurve);

    // Right panel: fixed curve, moving & scaling cobalt reference frame
    const rightCurve = makeParabola(m.tile2);
    rightCurve.position.set(0.31, 0.44, -0.01);
    root.add(rightCurve);
    const rightFrame = makeAxes(m.accent);
    rightFrame.position.set(0.31, 0.44, -0.025);
    root.add(rightFrame);

    return (t) => {
      const s = Math.sin(t * 1.4);
      const c = Math.cos(t * 1.4);
      const dx = 0.065 * s;
      const sy = 1 + 0.32 * c;
      leftCurve.position.x = -0.31 + dx;
      leftCurve.scale.set(1, sy, 1);
      rightFrame.position.x = 0.31 - dx;
      rightFrame.scale.set(1, 1 / sy, 1);
    };
  },

  // Derivative Lab: upright curve board with a secant-to-tangent bar and two golden finger-tip calipers
  // that pinch together along the curve so the secant collapses smoothly into the tangent
  "derivative-lab": (root, m) => {
    addBox(root, 1.12, 0.08, 0.62, m.brand, 0, 0.04, 0);
    // Upright graph board
    addBox(root, 0.96, 0.78, 0.045, m.surface, 0, 0.48, -0.08);
    addBox(root, 1.0, 0.04, 0.065, m.ink, 0, 0.88, -0.08);
    addBox(root, 1.0, 0.04, 0.065, m.ink, 0, 0.09, -0.08);
    addBox(root, 0.04, 0.82, 0.065, m.ink, -0.48, 0.485, -0.08);
    addBox(root, 0.04, 0.82, 0.065, m.ink, 0.48, 0.485, -0.08);
    // Small webcam bar perched in front of the board
    addBox(root, 0.34, 0.08, 0.08, m.ink, 0, 0.12, 0.22);
    addCyl(root, 0.026, 0.026, 0.03, m.accent, 0, 0.12, 0.26, 12).rotation.x = Math.PI / 2;
    mergeDirectMeshes(root);

    // Smooth cubic-like curve y = f(x) on the board
    const fn = (u) => 0.42 + 0.18 * u + 0.18 * u * u - 0.08 * u * u * u;
    const pts = [];
    for (let i = 0; i <= 22; i++) {
      const u = -0.95 + (1.9 * i) / 22;
      pts.push(new THREE.Vector3(u * 0.42, fn(u), -0.04));
    }
    const curve = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.018, 6, false), m.ink);
    curve.castShadow = true;
    root.add(curve);

    // Two sliding points (P at x0, Q at x0 + h) connected by a vermilion secant/tangent beam
    const dotA = addSphere(root, 0.04, m.tile2, 0, 0.42, -0.02, 12);
    const dotB = addSphere(root, 0.04, m.tile2, 0.2, 0.55, -0.02, 12);
    const beam = addBox(root, 0.52, 0.022, 0.022, m.accent, 0, 0.48, -0.02);

    return (t) => {
      const phase = 0.5 + 0.5 * Math.cos(t * 1.5);
      const u0 = -0.18 + 0.22 * Math.sin(t * 0.55);
      const h = 0.06 + 0.62 * phase;
      const u1 = Math.min(0.9, u0 + h);
      const x0 = u0 * 0.42, y0 = fn(u0);
      const x1 = u1 * 0.42, y1 = fn(u1);
      dotA.position.set(x0, y0, -0.02);
      dotB.position.set(x1, y1, -0.02);
      beam.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, -0.02);
      beam.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    };
  },
};

/**
 * Fallback 3D pixel-art benchtop CRT lab terminal for any future app added to apps.json
 * whose bespoke 3D model is pending. Paints a live monogram boot screen immediately and
 * automatically upgrades the glowing CRT display with the lab's favicon.svg once loaded.
 */
function buildFallback3D(root, m, app) {
  // Base deck + sloped keyboard console
  addBox(root, 1.18, 0.12, 0.74, m.brand, 0, 0.06, 0.04);
  const deck = addBox(root, 0.96, 0.08, 0.24, m.surface, 0, 0.15, 0.26);
  deck.rotation.x = 0.24;
  // Little pixel keys on console
  addBox(root, 0.56, 0.04, 0.12, m.ink, -0.12, 0.19, 0.27, false);
  const ledMat = makeMat(hexNum(m.accentHex), { emissive: hexNum(m.accentHex), emissiveIntensity: 0.9 });
  addBox(root, 0.09, 0.05, 0.08, ledMat, 0.34, 0.19, 0.27, false);

  // Swivel pedestal + chunky retro CRT monitor casing
  addCyl(root, 0.16, 0.22, 0.14, sharedDarkMetal, 0, 0.19, -0.06, 12);
  addBox(root, 0.92, 0.72, 0.54, m.brand, 0, 0.62, -0.08);
  addBox(root, 0.74, 0.56, 0.22, m.brand, 0, 0.62, -0.34);

  // Side tuning dial & antenna rod
  const dial = addCyl(root, 0.075, 0.075, 0.07, m.tile2, 0.49, 0.52, 0.04, 12);
  dial.rotation.z = Math.PI / 2;
  addCyl(root, 0.016, 0.016, 0.28, sharedChrome, -0.32, 1.1, -0.18, 8);
  mergeDirectMeshes(root);
  const tip = addSphere(root, 0.045, m.accent, -0.32, 1.25, -0.18, 10);

  // Pixel-art CRT screen canvas (48x48 NearestFilter)
  const mono = String(app?.name || "LAB")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();
  const scrCanvas = document.createElement("canvas");
  scrCanvas.width = 48;
  scrCanvas.height = 48;
  const sctx = scrCanvas.getContext("2d");
  sctx.imageSmoothingEnabled = false;

  const paintPlaceholder = () => {
    sctx.fillStyle = m.surfHex;
    sctx.fillRect(0, 0, 48, 48);
    sctx.strokeStyle = m.inkHex;
    sctx.lineWidth = 2;
    sctx.strokeRect(2, 2, 44, 44);
    // Oscilloscope grid + accent wave
    sctx.fillStyle = m.brandHex;
    sctx.fillRect(5, 5, 38, 22);
    sctx.fillStyle = m.accentHex;
    for (let x = 7; x < 41; x += 2) {
      const y = Math.round(16 + Math.sin(x * 0.35) * 6);
      sctx.fillRect(x, y, 2, 2);
    }
    sctx.fillStyle = m.inkHex;
    sctx.font = "bold 12px 'Space Mono', monospace";
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    sctx.fillText(mono, 24, 37);
  };
  paintPlaceholder();

  const screenTex = new THREE.CanvasTexture(scrCanvas);
  screenTex.minFilter = THREE.NearestFilter;
  screenTex.magFilter = THREE.NearestFilter;
  screenTex.generateMipmaps = false;
  screenTex.encoding = THREE.sRGBEncoding;

  // Progressively load the lab's favicon.svg onto the pixel CRT screen if available
  const loadState = { disposed: false };
  root.userData._fallbackState = loadState;
  if (app?.slug && typeof Image !== "undefined") {
    const img = new Image();
    img.onload = () => {
      if (loadState.disposed) return;
      sctx.clearRect(0, 0, 48, 48);
      sctx.fillStyle = m.surfHex;
      sctx.fillRect(0, 0, 48, 48);
      sctx.drawImage(img, 3, 3, 42, 42);
      screenTex.needsUpdate = true;
    };
    img.src = `${app.slug}/favicon.svg`;
  }

  const screenMat = toonMat(0xffffff, {
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.24,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.56), screenMat);
  screen.position.set(0, 0.62, 0.195);
  root.add(screen);

  // Subtle moving scan highlight bar across CRT bezel
  const scanBar = addBox(root, 0.64, 0.032, 0.02, m.tile2, 0, 0.62, 0.205, false);

  return (t) => {
    dial.rotation.x = t * 1.4;
    ledMat.emissiveIntensity = Math.sin(t * 4.5) > 0 ? 1.15 : 0.2;
    tip.position.y = 1.25 + Math.sin(t * 3.2) * 0.025;
    scanBar.position.y = 0.38 + ((t * 0.35) % 1) * 0.48;
  };
}

/**
 * Build a complete interactive 3D apparatus station (mat + machine + invisible generous hitbox
 * + glowing hover/search selection ring + bouncing 3D beacon crystal).
 */
export function createApparatus3D(app, allApps) {
  const m = paletteMats(app, allApps);
  const group = new THREE.Group();
  group.userData = { slug: app.slug, app };

  // Crisp vivid brand-colored tabletop mat marking this as a clickable apparatus
  const matPad = addBox(group, 1.54, 0.032, 1.24, m.brand, 0, 0.016, 0, true);
  matPad.receiveShadow = true;

  // Inner machine container (lifts gently on hover!)
  const machine = new THREE.Group();
  machine.position.y = 0.032;
  group.add(machine);

  const builder = BUILDERS[app.slug];
  const animFn = builder ? builder(machine, m) : buildFallback3D(machine, m, app);

  // 3D selection ring on the tabletop mat (glows when hovered or matched by search)
  const ringMat = new THREE.MeshBasicMaterial({
    color: hexNum(m.tile2Hex),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const selectRing = new THREE.Mesh(sharedSelectRingGeo, ringMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.rotation.z = Math.PI / 4;
  selectRing.position.y = 0.038;
  selectRing.visible = false;
  markNoPixelEdge(selectRing);
  group.add(selectRing);

  // Floating bouncing 3D target crystal beacon above apparatus (revealed on hover / search highlight)
  const beaconMat = makeMat(hexNum(m.brandHex), {
    emissive: hexNum(m.brandHex),
    emissiveIntensity: 0.55,
  });
  const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
  beacon.position.set(0, 1.55, 0);
  beacon.visible = false;
  group.add(beacon);

  // Generous invisible raycast collider box so clicking/tapping anywhere on the apparatus feels effortless
  const hitBox = new THREE.Mesh(sharedHitBoxGeo, sharedHitBoxMat);
  hitBox.position.set(0, 0.69, 0);
  hitBox.userData = { slug: app.slug, app };
  group.add(hitBox);

  let hoverMix = 0;
  let hovered = false;
  let searchState = "normal"; // "normal" | "match" | "dim"

  return {
    slug: app.slug,
    app,
    brandHex: m.brandHex,
    inkHex: m.inkHex,
    group,
    hitBox,
    dispose() {
      if (machine.userData._fallbackState) machine.userData._fallbackState.disposed = true;
      disposeObjectTree(group);
      // Dispose per-apparatus palette materials that may have been merged into sharedVCMat
      for (const mat of [m.brand, m.surface, m.accent, m.tile2, m.ink]) mat.dispose();
    },
    setHovered(v) {
      hovered = v;
    },
    setSearchState(state) {
      searchState = state;
    },
    update(t, dt, reducedMotion) {
      if (!reducedMotion) animFn(t);
      const targetHover = hovered ? 1 : searchState === "match" ? 0.65 : 0;
      hoverMix += (targetHover - hoverMix) * Math.min(1, dt * 12);

      // Gentle pop-up lift on hover/match
      machine.position.y = 0.032 + hoverMix * 0.08;
      const sc = 1 + hoverMix * 0.045;
      machine.scale.setScalar(sc);

      // Selection ring & bouncing beacon
      const showRing = hoverMix > 0.04;
      selectRing.visible = showRing;
      ringMat.opacity = hoverMix * 0.92;
      selectRing.scale.setScalar(0.95 + hoverMix * 0.1);

      const showBeacon = hovered || searchState === "match";
      beacon.visible = showBeacon;
      if (showBeacon) {
        beacon.position.y = 1.52 + (reducedMotion ? 0 : Math.sin(t * 5.2) * 0.09);
        beacon.rotation.y = reducedMotion ? 0 : t * 2.6;
      }

      // Subtle dim when filtered out by search
      const dimScale = searchState === "dim" ? 0.88 : 1;
      group.scale.y += (dimScale - group.scale.y) * Math.min(1, dt * 10);
    },
  };
}
