// Labs · tests/kit-xr.test.mjs — kit/xr (le matrici delle istanze sono Float32: tolleranze 1e-6): grab (stesso comportamento della copia che le app usavano, senza
// allocazioni), giunti della mano instanziati, impostazioni del renderer. Three r128 dal pacchetto di un'app XR.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { GrabController, pinchUpdate } from "../kit/xr/grab.js";
import { HandJoints, JOINTS } from "../kit/xr/hands.js";
import { rendererOptions, startSession, setFoveation } from "../kit/xr/renderer.js";

const require = createRequire(import.meta.url);
const THREE = require("../attractor-lab-xr/js/three.min.js");
const Old = require("../surface-lab-xr/grab.js"); // la copia che le app XR usavano (identica in tutte e otto)

// generatore ripetibile
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// una scena: genitore ruotato e scalato, due oggetti afferrabili (uno scalabile con limiti, uno no)
function world() {
  const scene = new THREE.Scene(), parent = new THREE.Group();
  parent.position.set(0.1, 1.2, -0.4);
  parent.rotation.set(0.3, -0.7, 0.2);
  parent.scale.setScalar(0.6);
  scene.add(parent);
  const a = new THREE.Group(), b = new THREE.Group();
  a.position.set(0.2, 0, 0);
  a.userData.grab = { scalable: true, min: 0.5, max: 3 };
  b.position.set(-0.3, 0.1, 0.2);
  b.userData.grab = { scalable: false };
  parent.add(a, b);
  scene.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  const pick = (pos) => {
    for (const o of [a, b]) { o.getWorldPosition(wp); if (wp.distanceTo(pos) < 0.12) return o; }
    return null;
  };
  return { scene, a, b, pick };
}

test("pinchUpdate: isteresi", () => {
  assert.equal(pinchUpdate(false, 0.02), true);
  assert.equal(pinchUpdate(false, 0.03), false);
  assert.equal(pinchUpdate(true, 0.03), true);
  assert.equal(pinchUpdate(true, 0.04), false);
  assert.equal(pinchUpdate(false, 0.05, 0.06, 0.08), true);
});

test("grab: stesso risultato della copia precedente, fotogramma per fotogramma", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const r = rng(seed), W0 = world(), W1 = world();
    const g0 = new Old.GrabController(THREE, {}), g1 = new GrabController(THREE, {});
    // due sorgenti che girano intorno agli oggetti, pizzicano e lasciano
    const src = ["s0", "s1"].map((id) => ({ id, active: true, pinching: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion() }));
    const e = new THREE.Euler();
    let grabs = 0, twos = 0;
    for (let f = 0; f < 900; f++) {
      for (const s of src) {
        if (r() < 0.04) s.pinching = !s.pinching;
        if (r() < 0.01) s.active = !s.active;
        // vicino a un oggetto o lontano
        const near = (r() < 0.5 ? W0.a : W0.b);
        const wp = near.getWorldPosition(new THREE.Vector3());
        s.pos.set(wp.x + (r() - 0.5) * 0.3, wp.y + (r() - 0.5) * 0.3, wp.z + (r() - 0.5) * 0.3);
        s.quat.setFromEuler(e.set(r() * 6, r() * 6, r() * 6));
      }
      // la sorgente s1 a volte sparisce (mano non tracciata)
      const list = r() < 0.05 ? [src[0]] : src;
      const dt = 1 / 72 + r() * 0.01;
      g0.update(list.map((s) => ({ ...s, pos: s.pos.clone(), quat: s.quat.clone() })), dt, W0.pick);
      g1.update(list, dt, W1.pick); // il nuovo può ricevere sempre gli stessi oggetti
      if (g1.target) grabs++;
      if (g1.holding.length === 2) twos++;
      assert.deepEqual([...g1.holding], [...g0.holding], `holding, seed ${seed} fotogramma ${f}`);
      assert.equal(g1.target && g1.target === W1.a, g0.target && g0.target === W0.a);
      for (const k of ["a", "b"]) {
        const o0 = W0[k], o1 = W1[k];
        assert.ok(o1.position.distanceTo(o0.position) < 1e-9, `pos ${k}, seed ${seed} f ${f}`);
        assert.ok(Math.abs(o1.quaternion.dot(o0.quaternion)) > 1 - 1e-12, `quat ${k}, seed ${seed} f ${f}`);
        assert.ok(Math.abs(o1.scale.x - o0.scale.x) < 1e-9, `scale ${k}, seed ${seed} f ${f}`);
      }
      for (const id in g0.s) for (const key of ["pinch", "just", "grab"]) assert.equal(g1.s[id][key], g0.s[id][key]);
    }
    assert.ok(grabs > 50 && twos > 5, `il caso deve afferrare e usare due mani (seed ${seed}: ${grabs}, ${twos})`);
  }
});

test("grab: nessuna allocazione dopo la prima presa", () => {
  let made = 0;
  class V extends THREE.Vector3 { constructor(...a) { super(...a); made++; } }
  class Q extends THREE.Quaternion { constructor(...a) { super(...a); made++; } }
  class M extends THREE.Matrix4 { constructor(...a) { super(...a); made++; } }
  const T = { ...THREE, Vector3: V, Quaternion: Q, Matrix4: M };
  const W = world(), g = new GrabController(T, {});
  const wp = W.a.getWorldPosition(new THREE.Vector3());
  const src = [
    { id: "s0", active: true, pinching: true, pos: wp.clone(), quat: new THREE.Quaternion() },
    { id: "s1", active: true, pinching: false, pos: wp.clone().add(new THREE.Vector3(0.2, 0, 0)), quat: new THREE.Quaternion() },
  ];
  g.update(src, 1 / 72, W.pick);
  src[1].pinching = true;
  g.update(src, 1 / 72, W.pick);
  assert.equal(g.holding.length, 2);
  const after = made;
  for (let f = 0; f < 200; f++) {
    src[0].pos.x += 0.001; src[1].pos.x -= 0.0007;
    if (f === 100) src[1].pinching = false; // passa a una mano: nuova àncora
    if (f === 150) src[1].pinching = true;
    g.update(src, 1 / 72, W.pick);
  }
  assert.equal(made, after, "vettori, quaternioni o matrici creati durante la presa");
});

test("giunti della mano: un InstancedMesh, istanze sui giunti, nascosti quelli senza posa", () => {
  const hand = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  const hj = new HandJoints(THREE, hand, mat);
  assert.equal(hj.mesh.parent, hand);
  assert.equal(hj.mesh.count, 25);
  assert.equal(JOINTS.length, 25);
  assert.equal(hj.update(), 0, "senza giunti");
  assert.equal(hj.mesh.visible, false);
  hand.joints = {};
  JOINTS.forEach((n, i) => {
    const j = new THREE.Group();
    j.position.set(i * 0.01, 1, -0.3);
    j.visible = i !== 3;
    if (i === 4) j.jointRadius = 0.005;
    hand.joints[n] = j;
  });
  assert.equal(hj.update(), 24);
  assert.equal(hj.mesh.visible, true);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  hj.mesh.getMatrixAt(9, m); m.decompose(p, q, s);
  assert.ok(p.distanceTo(new THREE.Vector3(0.09, 1, -0.3)) < 1e-6);
  assert.ok(Math.abs(s.x - 0.008) < 1e-7, "raggio predefinito");
  hj.mesh.getMatrixAt(4, m); m.decompose(p, q, s);
  assert.ok(Math.abs(s.x - 0.005) < 1e-7, "jointRadius del visore");
  hj.mesh.getMatrixAt(3, m); m.decompose(p, q, s);
  assert.equal(s.x, 0, "giunto senza posa");
  // la rotazione del giunto arriva all'istanza
  hand.joints.wrist.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
  hj.update(); hj.mesh.getMatrixAt(0, m); m.decompose(p, q, s);
  assert.ok(Math.abs(Math.abs(q.dot(hand.joints.wrist.quaternion)) - 1) < 1e-6);
  hj.dispose();
  assert.equal(hand.children.includes(hj.mesh), false);
});

test("renderer: opzioni e foveazione", async () => {
  assert.deepEqual(rendererOptions({ antialias: true }), { powerPreference: "high-performance", stencil: false, antialias: true });
  assert.equal(rendererOptions({ stencil: true }).stencil, true, "l'app ha la precedenza");
  const bl = { fixedFoveation: 0 };
  const session = { renderState: { baseLayer: bl } };
  let set = null;
  await startSession({ xr: { setSession: async (s) => { set = s; } } }, session);
  assert.equal(set, session);
  assert.equal(bl.fixedFoveation, 1);
  assert.equal(setFoveation(session, 0.5), true);
  assert.equal(bl.fixedFoveation, 0.5);
  assert.equal(setFoveation({ renderState: { baseLayer: {} } }, 1), false, "browser senza foveazione");
});
