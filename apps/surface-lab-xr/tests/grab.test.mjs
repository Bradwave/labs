// Surface Lab XR · tests/grab.test.mjs
// La presa del kit (kit/xr/grab.js) su oggetti figli di un gruppo ruotato e scalato: è il caso delle superfici e del
// piano dentro il sistema di riferimento. Esegui: node tests/grab.test.mjs
import { createRequire } from "node:module";
import { GrabController } from "../../../kit/xr/grab.js";
const require = createRequire(import.meta.url);
const THREE = require("../../../kit/three.min.js");
const Grab = { GrabController };
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const near = (a, b, t) => Math.abs(a - b) <= t;
// ---------- presa su oggetti figli di un gruppo trasformato
function scene() {
  const parent = new THREE.Group(); parent.position.set(0, 1.3, -0.7); parent.scale.setScalar(0.2);
  parent.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const child = new THREE.Object3D(); child.position.set(1, 0, 0); child.userData.grab = { scalable: true, min: 0.2, max: 5 };
  parent.add(child); parent.updateMatrixWorld(true);
  return { parent, child, g: new Grab.GrabController(THREE, {}) };
}
const src = (id, x, y, z, pinching, q) => ({ id, active: true, pinching, pos: new THREE.Vector3(x, y, z), quat: q || new THREE.Quaternion() });
function run(g, frames, fn, pick) { for (let f = 0; f < frames; f++) g.update(fn(f), 1 / 72, pick); }
{
  const { parent, child, g } = scene();
  const wp = () => { parent.updateMatrixWorld(true); return child.getWorldPosition(new THREE.Vector3()); };
  const p0 = wp(); // (0.2, 1.3, -0.7)
  const pick = pos => (pos.distanceTo(wp()) < 0.1 ? child : null);
  run(g, 4, () => [src('a', p0.x, p0.y, p0.z, true)], pick);
  ok(g.target === child, 'pick: bersaglio = figlio');
  run(g, 80, f => [src('a', p0.x + 0.1 * Math.min(1, f / 30), p0.y, p0.z, true)], pick);
  const p1 = wp();
  ok(near(p1.x, p0.x + 0.1, 0.003), 'figlio segue la mano in coordinate mondiali (Δx=' + (p1.x - p0.x).toFixed(3) + ')');
  ok(near(parent.position.x, 0, 1e-9), 'il genitore (sistema di riferimento) NON si muove');
  ok(near(child.position.x, 1.5, 0.02) && near(child.scale.x, 1, 1e-6), 'posizione locale = +0.1/0.2 unità, scala invariata (' + child.position.x.toFixed(3) + ')');
  run(g, 3, () => [src('a', 0, 0, 0, false)], pick);
  // scala a due mani: ×2 con limiti locali [0.2, 5]
  const pk2 = pos => child;
  run(g, 4, () => [src('a', 0.0, 1.3, -0.7, true)], pk2);
  run(g, 3, () => [src('a', 0.0, 1.3, -0.7, true), src('b', 0.2, 1.3, -0.7, true)], pk2);
  run(g, 100, () => [src('a', -0.2, 1.3, -0.7, true), src('b', 0.4, 1.3, -0.7, true)], pk2); // distanza ×3
  ok(near(child.scale.x, 3, 0.02) && near(parent.scale.x, 0.2, 1e-9), 'scala locale ×3 (figlio), genitore invariato (' + child.scale.x.toFixed(3) + ')');
  run(g, 100, () => [src('a', -3, 1.3, -0.7, true), src('b', 3, 1.3, -0.7, true)], pk2);
  ok(near(child.scale.x, 5, 1e-6), 'limite massimo locale rispettato (5)');
}
{ // oggetto non scalabile (piano): due mani muovono/ruotano ma non scalano
  const { parent, child, g } = scene(); child.userData.grab = { scalable: false };
  const pk = () => child;
  run(g, 4, () => [src('a', 0.0, 1.3, -0.7, true)], pk);
  run(g, 3, () => [src('a', 0.0, 1.3, -0.7, true), src('b', 0.2, 1.3, -0.7, true)], pk);
  run(g, 100, () => [src('a', -0.2, 1.3, -0.7, true), src('b', 0.4, 1.3, -0.7, true)], pk);
  ok(near(child.scale.x, 1, 1e-9), 'oggetto non scalabile: scala invariata');
}
{ // pinch nel vuoto: nessuna presa; la seconda mano non afferra da sola
  const { child, g } = scene();
  run(g, 5, () => [src('a', 2, 2, 2, true), src('b', -2, 1, 0, true)], () => null);
  ok(g.target === null && g.holding.length === 0, 'pinch nel vuoto: nessuna presa');
}
{ // rilascio della prima mano con la seconda ancora attiva: continua con una mano senza salti
  const { child, g } = scene(); const pk = () => child;
  run(g, 4, () => [src('a', 0.2, 1.3, -0.7, true)], pk);
  run(g, 3, () => [src('a', 0.2, 1.3, -0.7, true), src('b', 0.4, 1.3, -0.7, true)], pk);
  run(g, 40, () => [src('a', 0.2, 1.3, -0.7, true), src('b', 0.4, 1.3, -0.7, true)], pk);
  const w0 = child.getWorldPosition(new THREE.Vector3());
  run(g, 1, () => [src('a', 0.2, 1.3, -0.7, false), src('b', 0.4, 1.3, -0.7, true)], pk);
  const w1 = child.getWorldPosition(new THREE.Vector3());
  ok(g.holding.length === 1 && w0.distanceTo(w1) < 0.01, 'rilascio di una mano: nessun salto');
}
console.log(fails ? "\n" + fails + " TEST FALLITI" : "\nTUTTI I TEST OK");
process.exit(fails ? 1 : 0);
