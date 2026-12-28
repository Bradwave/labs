// Limit Lab XR · axes3d.js
// Un asse con il suo intervallo, in Three.js r128 (passato come argomento). Il gruppo ha la x locale lungo l'asse e
// l'origine al centro; tutto è in metri. Le ganasce sono i due estremi: la faccia interna sta esattamente sul bordo
// dell'intervallo, dove si appoggiano i polpastrelli.

export const HL = 0.2; // mezza lunghezza dell'asse
const MAXT = 90;

export function makeAxis(THREE, D, parent, role) {
  const g = new THREE.Group();
  g.userData.grab = { scalable: false };
  parent.add(g);
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  D.arrow("ink", g).set(V(-HL), V(HL + 0.03), 0.0028);

  // tacche: scorrono e si infittiscono mentre l'asse si ingrandisce
  const ticks = new THREE.InstancedMesh(new THREE.SphereBufferGeometry(1, 8, 6), D.mat("ink"), MAXT);
  ticks.frustumCulled = false;
  g.add(ticks);
  const _m = new THREE.Matrix4();

  // l'intervallo: la barra tra le ganasce
  const barMat = D.mat(role);
  const bar = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.0062, 0.0062, 1, 14), barMat);
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  const JT = 0.006, JW = 0.027;
  const jawGeo = new THREE.BoxBufferGeometry(JT, JW, JW), jawOut = new THREE.BoxBufferGeometry(JT + 0.004, JW + 0.004, JW + 0.004);
  const outMat = D.mat("ink", { side: THREE.BackSide });
  const jaws = [-1, 1].map((s) => {
    const j = new THREE.Group();
    j.add(new THREE.Mesh(jawGeo, barMat), new THREE.Mesh(jawOut, outMat));
    j.userData.side = s;
    g.add(j);
    return j;
  });

  // il centro: sul dominio un anello vuoto (x0 è escluso), sul codominio un punto pieno (L)
  const mark = new THREE.Group();
  if (role === "delta") {
    const ring = new THREE.Mesh(new THREE.TorusBufferGeometry(0.0095, 0.0022, 8, 24), D.mat("ink"));
    ring.rotation.y = Math.PI / 2;
    const hole = new THREE.Mesh(new THREE.SphereBufferGeometry(0.0075, 14, 10), D.mat("card"));
    mark.add(ring, hole);
  } else mark.add(D.dot("ink", 0.009, null));
  g.add(mark);

  // la pallina in fondo: sposta e gira l'asse
  const knob = new THREE.Group();
  knob.add(D.dot("base", 0.0145, null), new THREE.Mesh(new THREE.SphereBufferGeometry(0.017, 16, 12), outMat));
  knob.position.x = -HL - 0.022;
  g.add(knob);

  // l'anello del tuffo: 24 punti attorno all'asse che si accendono
  const RN = 24;
  const ring = new THREE.InstancedMesh(new THREE.SphereBufferGeometry(0.0026, 8, 6), D.mat(role), RN);
  ring.frustumCulled = false;
  ring.count = 0;
  g.add(ring);

  // il lucchetto (ε bloccato): sta fuori dall'asse, dalla parte opposta alla banda
  const lock = new THREE.Group();
  const lm = D.mat("ink");
  lock.add(new THREE.Mesh(new THREE.BoxBufferGeometry(0.026, 0.021, 0.01), lm));
  const arc = new THREE.Mesh(new THREE.TorusBufferGeometry(0.0085, 0.0024, 8, 16, Math.PI), lm);
  arc.position.y = 0.0105;
  const key = D.dot("tile2", 0.0036, null);
  key.position.z = 0.005;
  lock.add(arc, key);
  lock.visible = false;
  parent.add(lock);

  return {
    group: g, jaws, knob, mark, bar, barMat, lock,
    setTicks(vals, minor, pos) {
      let n = 0;
      const put = (v, r) => {
        const x = pos(v);
        if (n < MAXT && Math.abs(x) <= HL) ticks.setMatrixAt(n++, _m.makeScale(r, r, r).setPosition(x, 0, 0));
      };
      for (const v of vals) put(v, 0.0054);
      for (const v of minor) put(v, 0.0036);
      ticks.count = n;
      ticks.instanceMatrix.needsUpdate = true;
    },
    // c = centro, h = mezza larghezza
    setInterval(c, h) {
      const lo = Math.max(-HL - 0.004, c - h), hi = Math.min(HL + 0.004, c + h);
      bar.position.x = (lo + hi) / 2;
      bar.scale.y = Math.max(1e-4, hi - lo);
      jaws[0].position.x = lo - JT / 2;
      jaws[1].position.x = hi + JT / 2;
      mark.position.x = c;
      mark.visible = Math.abs(c) <= HL;
      const k = Math.min(1, Math.max(0.35, h / 0.012)); // un intervallo minuscolo non sparisce dietro il suo centro
      mark.scale.setScalar(k);
      ring.position.x = c;
    },
    setRing(p, open) {
      ring.count = Math.round(Math.min(1, Math.max(0, p)) * RN);
      const r = open ? 0.04 : 0.024;
      for (let i = 0; i < ring.count; i++) {
        const a = Math.PI / 2 - (2 * Math.PI * i) / RN;
        ring.setMatrixAt(i, _m.makeTranslation(0, r * Math.sin(a), r * Math.cos(a)));
      }
      ring.instanceMatrix.needsUpdate = true;
    },
  };
}
