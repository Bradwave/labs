// Condition Lab XR · app.js
// Scena Three.js (cubo unitario rigido 1×1×1, blocchi elastici di probabilità, 1000 particelle di Gigerenzer,
// maniglie esterne sui binari, schiacciamento strati z), finestra flottante XR (kit/xr/window.js),
// ingressi XR (kit/xr/app.js) e sincronizzazione completa con la pagina desktop.
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { XRDraw } from "../../kit/xr/draw.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import {
  PRESETS,
  clamp,
  lerp,
  getPreset,
  paramsFromPreset,
  evaluateModel,
  editParams,
  computeBlockLayout,
  generateParticles,
} from "./prob.js";
import { fmtPct, statusInfo, drawEikosogram, drawFreqTree, drawMetricsXR } from "./viz2d.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const $ = (id) => document.getElementById(id);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Dimensione fisica del cubo unitario in metri (0,44 m di lato: comodo a portata di mano in AR/VR)
  const SIZE = 0.44;
  const BASE_POS = [0.8, -0.52, 0.62]; // cubo-base in basso a destra, davanti
  const RAIL_OFF = 0.6; // distanza dei binari esterni dal centro del cubo (cubo: [-0.5, 0.5])
  const PARTICLE_N = 1000;
  const PARTICLE_SEED = 42;

  // ---------- palette: Okabe-Ito sicura per daltonici + token del laboratorio (apps.json) ----------
  // A∩B = blu oceano (--accent), A∩¬B = azzurro cielo, ¬A∩B = corallo-arancio (--tile2), ¬A∩¬B = sabbia neutra.
  // In 3D lo strato ¬C (posteriore) usa toni leggermente più profondi per restare leggibile anche dopo lo z-squash.
  const PAL = {
    light: {
      scene: "#FDF6C8",
      bg: "#FDF6C8",
      card: "#FFFDF6",
      ink: "#2B2205",
      muted: "#6E6548",
      accent: "#0C638A",
      onaccent: "#FFFFFF",
      tile2: "#E86A33",
      base: "#6E6548",
      rail: "#5C5338",
      cAB: "#0C638A",
      cAnB: "#78B8D6",
      cnAB: "#E86A33",
      cnAnB: "#D6CCA6",
      cAB2: "#084461",
      cAnB2: "#4F8AA6",
      cnAB2: "#BA4C1D",
      cnAnB2: "#AEA47E",
      onAB: "#FFFFFF",
      onAnB: "#171202",
      onnAB: "#171202",
      onnAnB: "#2B2205",
    },
    dark: {
      scene: "#1A1607",
      bg: "#5A4809",
      card: "#2B240A",
      ink: "#FDF7DC",
      muted: "#B5AA88",
      accent: "#5EC4F0",
      onaccent: "#171202",
      tile2: "#FF8C5A",
      base: "#B5AA88",
      rail: "#9E9270",
      cAB: "#5EC4F0",
      cAnB: "#266482",
      cnAB: "#FF8C5A",
      cnAnB: "#4F462A",
      cAB2: "#2C8CB8",
      cAnB2: "#19455C",
      cnAB2: "#CC6235",
      cnAnB2: "#36301C",
      onAB: "#171202",
      onAnB: "#FDF7DC",
      onnAB: "#171202",
      onnAnB: "#FDF7DC",
    },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato ----------
  const S = {
    preset: "bayes",
    params: paramsFromPreset("bayes"),
    condMode: "omega", // "omega" | "givenA" | "givenB" | "givenC" | "givenNC"
    morphT: 0, // 0 = Ω, 1 = condizionato
    targetMorph: 0,
    zSquash: 0, // 0 = strati C e ¬C separati, 1 = schiacciati in vista aggregata 2D
    playing: false,
    playPhase: 0, // direzione dell'animazione continua (1 avanti, -1 indietro)
    playKind: "morph", // "morph" | "squash"
    showParticles: true,
    showLabels: true,
    showGhost: true,
    predict: false,
    revealed: false,
  };
  let model = evaluateModel(S.params);
  let freq = generateParticles(model, PARTICLE_N, PARTICLE_SEED);
  let blocks = computeBlockLayout(model, S.condMode, S.morphT, S.zSquash);
  const ui = { xr: null };
  let xr = null;
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);

  // ---------- THREE ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.02, 40);
  scene.add(camera);

  const stage = new THREE.Group();
  stage.userData.grab = { scalable: true, min: 0.2, max: 1.3 };
  stage.scale.setScalar(SIZE);
  stage.position.set(0, 1.0, -0.7);
  scene.add(stage);

  const D = new XRDraw(THREE, { palette: () => C });

  // ---------- geometria base: cubo unitario con ombreggiatura direzionale per faccia ----------
  function makeShadedBoxGeo() {
    const g = new THREE.BoxBufferGeometry(1, 1, 1);
    const nrm = g.attributes.normal;
    const cols = new Float32Array(nrm.count * 3);
    for (let i = 0; i < nrm.count; i++) {
      const nx = nrm.getX(i);
      const ny = nrm.getY(i);
      const nz = nrm.getZ(i);
      // Luminosità per faccia (stile neo-brutalista pulito senza luci dinamiche)
      let sh = 0.92;
      if (ny > 0.5) sh = 1.06;
      else if (ny < -0.5) sh = 0.78;
      else if (nz > 0.5) sh = 1.0;
      else if (nz < -0.5) sh = 0.84;
      else if (nx > 0.5) sh = 0.93;
      else if (nx < -0.5) sh = 0.87;
      cols[i * 3] = sh;
      cols[i * 3 + 1] = sh;
      cols[i * 3 + 2] = sh;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    return g;
  }
  const shadedBoxGeo = makeShadedBoxGeo();
  const unitEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxBufferGeometry(1, 1, 1));

  // ---------- 1. Cornice rigida 1×1×1 e tappetino di base ----------
  const matFloor = D.mat("ink", { transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false });
  const floorMat = new THREE.Mesh(new THREE.PlaneBufferGeometry(1.42, 1.42), matFloor);
  floorMat.rotation.x = -Math.PI / 2;
  floorMat.position.set(0, -0.54, 0);
  stage.add(floorMat);

  const cubeFrame = D.segs(12, "ink", stage);
  {
    const c = [
      [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
      [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5],
    ].map((p) => new THREE.Vector3(...p));
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    edges.forEach(([a, b], i) => cubeFrame.set(i, c[a], c[b], 0.0085));
    cubeFrame.end(12);
  }

  // Cornice fantasma di Ω (mostra dove si trovavano i divisori prima del condizionamento)
  const ghostLines = D.segs(8, "muted", stage, { transparent: true, opacity: 0.45 });

  // Piastra di compressione z (visibile in 3D durante lo z-squash per mostrare il compattamento degli strati)
  const pressGroup = new THREE.Group();
  const pressPlane = new THREE.Mesh(
    new THREE.PlaneBufferGeometry(1.02, 1.02),
    D.mat("tile2", { transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  const pressEdge = D.segs(4, "tile2", pressGroup);
  pressEdge.set(0, new THREE.Vector3(-0.51, -0.51, 0), new THREE.Vector3(0.51, -0.51, 0), 0.007);
  pressEdge.set(1, new THREE.Vector3(0.51, -0.51, 0), new THREE.Vector3(0.51, 0.51, 0), 0.007);
  pressEdge.set(2, new THREE.Vector3(0.51, 0.51, 0), new THREE.Vector3(-0.51, 0.51, 0), 0.007);
  pressEdge.set(3, new THREE.Vector3(-0.51, 0.51, 0), new THREE.Vector3(-0.51, -0.51, 0), 0.007);
  pressEdge.end(4);
  pressGroup.add(pressPlane);
  pressGroup.visible = false;
  stage.add(pressGroup);

  // ---------- 2. Blocchi elastici di probabilità (fino a 8 celle) ----------
  const blockPool = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: true,
    });
    const mesh = new THREE.Mesh(shadedBoxGeo, fillMat);
    const edgeMat = new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.9 });
    const edge = new THREE.LineSegments(unitEdgesGeo, edgeMat);
    edge.scale.setScalar(1.002);
    g.add(mesh, edge);
    g.visible = false;
    stage.add(g);
    blockPool.push({ group: g, mesh, fillMat, edge, edgeMat, role: "cAB" });
  }

  function cellRole(cell) {
    const back = cell.inC === false;
    if (cell.inA && cell.inB) return back ? "cAB2" : "cAB";
    if (cell.inA && !cell.inB) return back ? "cAnB2" : "cAnB";
    if (!cell.inA && cell.inB) return back ? "cnAB2" : "cnAB";
    return back ? "cnAnB2" : "cnAnB";
  }

  // ---------- 3. 1000 Particelle di Gigerenzer (singolo InstancedMesh = 1 draw call!) ----------
  const pGeo = new THREE.IcosahedronBufferGeometry(1, 0);
  const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_N);
  pMesh.frustumCulled = false;
  pMesh.renderOrder = 3;
  stage.add(pMesh);
  const _pObj = new THREE.Object3D();
  const _pCol = new THREE.Color();

  function paintParticles() {
    for (let i = 0; i < freq.particles.length; i++) {
      const pt = freq.particles[i];
      _pCol.set(C[cellRole(pt)]);
      pMesh.setColorAt(i, _pCol);
    }
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }

  // ---------- 4. Maniglie esterne sui binari + cubo-base ----------
  // Ogni binario sta 0,10 unità fuori dalla cornice così anche una fetta dell'1% (4 mm) si afferra facilmente!
  const railsSeg = D.segs(4, "rail", stage);
  railsSeg.set(0, new THREE.Vector3(-0.5, -RAIL_OFF, RAIL_OFF), new THREE.Vector3(0.5, -RAIL_OFF, RAIL_OFF), 0.0055); // pA
  railsSeg.set(1, new THREE.Vector3(-RAIL_OFF, -0.5, RAIL_OFF), new THREE.Vector3(-RAIL_OFF, 0.5, RAIL_OFF), 0.0055); // pBA
  railsSeg.set(2, new THREE.Vector3(RAIL_OFF, -0.5, RAIL_OFF), new THREE.Vector3(RAIL_OFF, 0.5, RAIL_OFF), 0.0055); // pBnA
  railsSeg.set(3, new THREE.Vector3(RAIL_OFF, RAIL_OFF, -0.5), new THREE.Vector3(RAIL_OFF, RAIL_OFF, 0.5), 0.0055); // zSquash (3D)
  railsSeg.end(4);

  // Linee guida che collegano le maniglie alle rispettive soglie sul cubo
  const leaderSeg = D.segs(4, "muted", stage, { transparent: true, opacity: 0.65 });

  function makeTab(role, sx, sy, sz) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxBufferGeometry(sx, sy, sz), D.mat(role));
    const out = new THREE.Mesh(new THREE.BoxBufferGeometry(sx, sy, sz), D.mat("ink", { side: THREE.BackSide }));
    out.scale.set(1.16, 1.16, 1.16);
    g.add(core, out);
    stage.add(g);
    return g;
  }
  // Dimensioni ~3,2 cm (= 0,072 unità del palco con SIZE = 0,44 m)
  const hPA = makeTab("cAB", 0.072, 0.072, 0.072);
  const hPBA = makeTab("cAB", 0.072, 0.072, 0.072);
  const hPBnA = makeTab("cnAB", 0.072, 0.072, 0.072);
  const hSquash = makeTab("tile2", 0.078, 0.068, 0.078);
  const baseBox = makeTab("base", 0.11, 0.11, 0.11);
  baseBox.position.set(...BASE_POS);

  // ---------- 5. Etichette 3D degli assi e dei binari ----------
  const L = {
    A: D.label("A", { size: 0.11, role: "cAB", parent: stage }),
    nA: D.label("¬A", { size: 0.11, role: "cnAB", parent: stage }),
    B: D.label("B", { size: 0.11, role: "ink", parent: stage }),
    nB: D.label("¬B", { size: 0.11, role: "muted", parent: stage }),
    C: D.label("C", { size: 0.11, role: "ink", parent: stage }),
    nC: D.label("¬C", { size: 0.11, role: "muted", parent: stage }),
    vPA: D.label("", { size: 0.095, role: "cAB", w: 320, h: 88, px: 44, parent: stage }),
    vPBA: D.label("", { size: 0.095, role: "cAB", w: 340, h: 88, px: 42, parent: stage }),
    vPBnA: D.label("", { size: 0.095, role: "cnAB", w: 360, h: 88, px: 42, parent: stage }),
    vPost: D.label("", { size: 0.125, role: "accent", w: 420, h: 96, px: 46, parent: stage }),
  };

  // ---------- mappatura coordinate canoniche [0,1]³ → palco [-0.5, 0.5]³ ----------
  // In 3D con zSquash > 0, comprimiamo visivamente la profondità verso la faccia anteriore (+0.5)
  // così lo studente vede gli strati schiacciarsi in una fetta frontale 2D.
  function depthVis() {
    return model.mode === "3d" ? 1 - 0.72 * S.zSquash : 1;
  }
  function mapZ(z0, z1) {
    const dv = depthVis();
    // z canonico 0 = faccia anteriore (+0.5), 1 = faccia posteriore (+0.5 - dv)
    const front = 0.5 - z0 * dv;
    const back = 0.5 - z1 * dv;
    return { cz: (front + back) / 2, dz: Math.max(0, front - back) };
  }

  // ---------- aggiornamento 3D della scena ----------
  function getActiveTriple() {
    if (model.mode === "3d" && S.condMode === "givenC") {
      return { pA: model.pA_C, pBA: model.pB_given_A_C, pBnA: model.pB_given_nA_C };
    }
    if (model.mode === "3d" && S.condMode === "givenNC") {
      return { pA: model.pA_nC, pBA: model.pB_given_A_nC, pBnA: model.pB_given_nA_nC };
    }
    return { pA: model.pA, pBA: model.pB_given_A, pBnA: model.pB_given_nA };
  }

  function updateScene() {
    blocks = computeBlockLayout(model, S.condMode, S.morphT, S.zSquash);
    const is3d = model.mode === "3d";
    const dv = depthVis();
    const blockAlphaBase = S.showParticles ? 0.26 : 0.88;

    // 1. Aggiorna blocchi
    for (let i = 0; i < 8; i++) {
      const bp = blockPool[i];
      const b = blocks[i];
      if (!b || !b.visible) {
        bp.group.visible = false;
        continue;
      }
      const { cz, dz } = mapZ(b.z, b.z + b.d);
      if (dz < 1e-5) {
        bp.group.visible = false;
        continue;
      }
      bp.group.visible = true;
      bp.group.position.set(b.x + b.w / 2 - 0.5, b.y + b.h / 2 - 0.5, cz);
      // Piccolo margine interno (0.996) per evitare z-fighting con la cornice esterna
      bp.group.scale.set(Math.max(1e-4, b.w * 0.996), Math.max(1e-4, b.h * 0.996), Math.max(1e-4, dz * 0.996));
      bp.role = cellRole(b);
      bp.fillMat.color.set(C[bp.role]);
      const op = blockAlphaBase * b.alpha;
      bp.fillMat.opacity = op;
      bp.fillMat.depthWrite = !S.showParticles && b.alpha > 0.96;
      bp.edgeMat.color.set(C.ink);
      bp.edgeMat.opacity = 0.88 * b.alpha;
    }

    // 2. Aggiorna piastra di compressione z (solo in 3D con zSquash > 0.01)
    pressGroup.visible = is3d && S.zSquash > 0.01;
    if (pressGroup.visible) {
      pressGroup.position.set(0, 0, 0.5 - dv - 0.004);
    }

    // 3. Aggiorna 1000 particelle di Gigerenzer
    pMesh.visible = S.showParticles;
    if (S.showParticles) {
      const byKey = {};
      for (const b of blocks) byKey[b.key] = b;
      const baseR = 0.0115;
      for (let i = 0; i < freq.particles.length; i++) {
        const pt = freq.particles[i];
        const b = byKey[pt.key];
        if (!b || !b.visible || b.alpha < 0.02) {
          _pObj.scale.setScalar(0);
        } else {
          const px = b.x + pt.u * b.w - 0.5;
          const py = b.y + pt.v * b.h - 0.5;
          const pz = 0.5 - (b.z + pt.w * b.d) * dv;
          const r = baseR * Math.pow(b.alpha, 0.65);
          _pObj.position.set(px, py, pz);
          _pObj.scale.setScalar(r);
        }
        _pObj.updateMatrix();
        pMesh.setMatrixAt(i, _pObj.matrix);
      }
      pMesh.count = freq.particles.length;
      pMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Aggiorna cornice fantasma Ω (visibile durante il condizionamento)
    const showG = S.showGhost && S.morphT > 0.02 && S.condMode !== "omega";
    ghostLines.visible = showG;
    if (showG) {
      const ax = model.pA - 0.5;
      const byA = model.pB_given_A - 0.5;
      const bynA = model.pB_given_nA - 0.5;
      const zF = 0.502;
      const zB = 0.5 - dv - 0.002;
      let k = 0;
      ghostLines.set(k++, new THREE.Vector3(ax, -0.5, zF), new THREE.Vector3(ax, 0.5, zF), 0.004);
      ghostLines.set(k++, new THREE.Vector3(-0.5, byA, zF), new THREE.Vector3(ax, byA, zF), 0.004);
      ghostLines.set(k++, new THREE.Vector3(ax, bynA, zF), new THREE.Vector3(0.5, bynA, zF), 0.004);
      if (is3d && S.zSquash < 0.9) {
        const zSplit = 0.5 - model.pC * dv;
        ghostLines.set(k++, new THREE.Vector3(-0.5, -0.5, zSplit), new THREE.Vector3(0.5, -0.5, zSplit), 0.004);
        ghostLines.set(k++, new THREE.Vector3(-0.5, 0.5, zSplit), new THREE.Vector3(0.5, 0.5, zSplit), 0.004);
      }
      ghostLines.set(k++, new THREE.Vector3(ax, -0.5, zB), new THREE.Vector3(ax, 0.5, zB), 0.003);
      ghostLines.end(k);
    }

    // 5. Posizione maniglie esterne sui binari e linee guida
    const tr = getActiveTriple();
    const xPA = tr.pA - 0.5;
    const yPBA = tr.pBA - 0.5;
    const yPBnA = tr.pBnA - 0.5;
    const zSq = lerp(-0.5, 0.5, S.zSquash);

    hPA.position.set(xPA, -RAIL_OFF, RAIL_OFF);
    hPBA.position.set(-RAIL_OFF, yPBA, RAIL_OFF);
    hPBnA.position.set(RAIL_OFF, yPBnA, RAIL_OFF);
    hSquash.visible = is3d;
    hSquash.position.set(RAIL_OFF, RAIL_OFF, zSq);
    railsSeg.end(is3d ? 4 : 3);

    let lk = 0;
    leaderSeg.set(lk++, new THREE.Vector3(xPA, -RAIL_OFF, RAIL_OFF), new THREE.Vector3(xPA, -0.5, 0.5), 0.0035);
    leaderSeg.set(lk++, new THREE.Vector3(-RAIL_OFF, yPBA, RAIL_OFF), new THREE.Vector3(-0.5, yPBA, 0.5), 0.0035);
    leaderSeg.set(lk++, new THREE.Vector3(RAIL_OFF, yPBnA, RAIL_OFF), new THREE.Vector3(0.5, yPBnA, 0.5), 0.0035);
    if (is3d) {
      leaderSeg.set(lk++, new THREE.Vector3(RAIL_OFF, RAIL_OFF, zSq), new THREE.Vector3(0.5, 0.5, 0.5 - dv), 0.0035);
    }
    leaderSeg.end(lk);

    // 6. Etichette 3D
    const showL = S.showLabels;
    const hideAns = S.predict && !S.revealed;
    for (const k of Object.keys(L)) L[k].sprite.visible = showL;
    if (showL) {
      const splitX = S.condMode === "givenB" ? lerp(tr.pA, model.pA_given_B, S.morphT) : S.condMode === "givenA" ? lerp(tr.pA, 1, S.morphT) : tr.pA;
      L.A.sprite.visible = splitX > 0.06;
      L.nA.sprite.visible = 1 - splitX > 0.06;
      L.A.at(new THREE.Vector3(splitX / 2 - 0.5, -0.56, 0.52));
      L.nA.at(new THREE.Vector3(splitX + (1 - splitX) / 2 - 0.5, -0.56, 0.52));

      L.B.at(new THREE.Vector3(-0.57, -0.32, 0.52));
      L.nB.at(new THREE.Vector3(-0.57, 0.34, 0.52));

      L.C.sprite.visible = is3d && S.zSquash < 0.85;
      L.nC.sprite.visible = is3d && S.zSquash < 0.85;
      if (is3d) {
        L.C.at(new THREE.Vector3(0.58, -0.42, 0.5 - (model.pC * dv) / 2));
        L.nC.at(new THREE.Vector3(0.58, -0.42, 0.5 - (model.pC + (1 - model.pC) / 2) * dv));
      }

      L.vPA.set(`P(A)=${fmtPct(tr.pA, fmtNum, 0)}`).at(new THREE.Vector3(xPA, -RAIL_OFF - 0.11, RAIL_OFF));
      L.vPBA.set(`P(B|A)=${fmtPct(tr.pBA, fmtNum, 0)}`).at(new THREE.Vector3(-RAIL_OFF - 0.22, yPBA, RAIL_OFF));
      L.vPBnA.set(`P(B|¬A)=${fmtPct(tr.pBnA, fmtNum, 0)}`).at(new THREE.Vector3(RAIL_OFF + 0.24, yPBnA, RAIL_OFF));

      const topTxt =
        S.condMode === "givenB"
          ? `P(A|B) = ${hideAns ? "?" : fmtPct(model.pA_given_B, fmtNum, 1)}`
          : S.condMode === "givenA"
            ? `P(B|A) = ${fmtPct(model.pB_given_A, fmtNum, 1)}`
            : is3d && S.zSquash > 0.6
              ? `Δ = ${(model.stepHeight >= 0 ? "+" : "−") + fmtPct(Math.abs(model.stepHeight), fmtNum, 1)}`
              : `P(A|B) = ${hideAns ? "?" : fmtPct(model.pA_given_B, fmtNum, 1)}`;
      L.vPost.set(topTxt).at(new THREE.Vector3(0, 0.63, 0.45));
    }
  }

  function rebuildModel(regenParticles = true) {
    model = evaluateModel(S.params);
    if (regenParticles) {
      freq = generateParticles(model, PARTICLE_N, PARTICLE_SEED);
      paintParticles();
    }
    updateScene();
    syncDom();
  }

  // ---------- azioni condivise (pagina, finestra XR, menu del palmo, tastiera) ----------
  function setCond(mode, instant = false) {
    if (model.mode !== "3d" && (mode === "givenC" || mode === "givenNC")) mode = "omega";
    S.playing = false;
    S.condMode = mode;
    S.targetMorph = mode === "omega" ? 0 : 1;
    if (instant || reduceMotion) S.morphT = S.targetMorph;
    if (mode === "givenB" && S.predict && !S.revealed && S.morphT > 0.95) {
      S.revealed = true;
      sound("done");
    }
    updateScene();
    syncDom();
    save();
  }

  function setSquash(v) {
    S.zSquash = clamp(Math.round(v * 100) / 100, 0, 1);
    updateScene();
    syncDom();
    save();
  }

  function setParam(key, v, src) {
    const prev = getActiveTriple()[key === "pA" ? "pA" : key === "pB_given_A" ? "pBA" : "pBnA"];
    S.params = editParams(S.params, key, v, S.condMode);
    if (S.predict) S.revealed = false;
    if (src && prev !== undefined && Math.round(prev * 20) !== Math.round(v * 20)) buzz(src, 0.16, 10);
    rebuildModel(true);
    save();
  }

  function loadPreset(id) {
    const pr = getPreset(id);
    S.preset = pr.id;
    S.params = paramsFromPreset(pr.id);
    S.condMode = pr.defaultCond || "omega";
    S.morphT = 0;
    S.targetMorph = 0;
    S.zSquash = 0;
    S.playing = false;
    S.revealed = false;
    const m0 = evaluateModel(S.params);
    SL_PA.def = m0.pA;
    SL_PBA.def = m0.pB_given_A;
    SL_PBNA.def = m0.pB_given_nA;
    rebuildModel(true);
    save();
  }

  function cyclePreset(d) {
    const i = PRESETS.findIndex((p) => p.id === S.preset);
    loadPreset(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id);
  }

  function togglePlay() {
    S.playing = !S.playing;
    if (S.playing) {
      const pr = getPreset(S.preset);
      if (model.mode === "3d" && S.condMode === "omega") {
        // In Simpson / Bernstein da Ω: anima lo schiacciamento degli strati z!
        S.playKind = "squash";
        S.playPhase = S.zSquash > 0.5 ? -1 : 1;
      } else {
        S.playKind = "morph";
        if (S.condMode === "omega") {
          S.condMode = pr.targetCond || "givenB";
        }
        S.playPhase = S.morphT > 0.5 ? -1 : 1;
        S.targetMorph = S.playPhase > 0 ? 1 : 0;
      }
    }
    syncDom();
  }

  const ACT = {
    play: togglePlay,
    reset: () => loadPreset(S.preset),
    prev: () => cyclePreset(-1),
    next: () => cyclePreset(1),
    recentre: () => xr && xr.recentre(),
    predict: () => {
      S.predict = !S.predict;
      S.revealed = false;
      updateScene();
      syncDom();
      save();
    },
    reveal: () => {
      S.revealed = !S.revealed;
      if (S.revealed) sound("done");
      updateScene();
      syncDom();
    },
    tgParticles: () => {
      S.showParticles = !S.showParticles;
      updateScene();
      syncDom();
      save();
    },
    tgLabels: () => {
      S.showLabels = !S.showLabels;
      updateScene();
      syncDom();
      save();
    },
    tgGhost: () => {
      S.showGhost = !S.showGhost;
      updateScene();
      syncDom();
      save();
    },
    mOmega: () => setCond("omega"),
    mGivenA: () => setCond("givenA"),
    mGivenB: () => setCond("givenB"),
    mGivenC: () => setCond("givenC"),
    mGivenNC: () => setCond("givenNC"),
  };

  // ---------- link condivisibile e salvataggio tramite kit.store ----------
  function stateQuery() {
    const q = new URLSearchParams();
    q.set("p", S.preset);
    if (S.params.mode === "2d") {
      q.set("a", S.params.pA.toFixed(2));
      q.set("ba", S.params.pB_given_A.toFixed(2));
      q.set("bna", S.params.pB_given_nA.toFixed(2));
    } else {
      q.set("c", S.params.pC.toFixed(2));
      q.set("sq", S.zSquash.toFixed(2));
    }
    if (S.condMode !== "omega") q.set("m", S.condMode);
    if (!S.showParticles) q.set("pt", "0");
    if (S.predict) q.set("pr", "1");
    return q.toString();
  }
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const q = new URLSearchParams((h || "").replace(/^#/, ""));
    if (!q.has("p")) return null;
    return q;
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store.set("state", stateQuery()), 300);
  }
  function share() {
    try {
      navigator.clipboard.writeText(shareUrl()).then(
        () => toast(t("copied")),
        () => {}
      );
    } catch (e) {
      /* appunti non disponibili */
    }
  }

  // ---------- finestra flottante XR (3 schede identiche alla pagina: cube, cond, freq) ----------
  const winPal = { C, name: palName };
  const XL = XRW.L;
  const halfSliderBox = (col, y) => {
    const w = (4 * XL.colW - XL.gap - 44) / 2;
    return { x: XL.pad + col * (w + 44), y, w, h: 92 };
  };
  const SL_PA = {
    lbl: "p.pA",
    min: 0.01,
    max: 0.99,
    step: 0.01,
    def: 0.1,
    get: () => getActiveTriple().pA,
    set: (v) => setParam("pA", v),
    fmt: (v) => fmtPct(v, fmtNum, 0),
  };
  const SL_PBA = {
    lbl: "p.pBA",
    min: 0,
    max: 1,
    step: 0.01,
    def: 0.9,
    get: () => getActiveTriple().pBA,
    set: (v) => setParam("pB_given_A", v),
    fmt: (v) => fmtPct(v, fmtNum, 0),
  };
  const SL_PBNA = {
    lbl: "p.pBnA",
    min: 0,
    max: 1,
    step: 0.01,
    def: 0.1,
    get: () => getActiveTriple().pBnA,
    set: (v) => setParam("pB_given_nA", v),
    fmt: (v) => fmtPct(v, fmtNum, 0),
  };
  const SL_SQUASH = {
    lbl: "x.squash",
    min: 0,
    max: 1,
    step: 0.01,
    def: 0,
    get: () => S.zSquash,
    set: (v) => setSquash(v),
    fmt: (v) => fmtPct(v, fmtNum, 0),
  };

  // Posizioni dei pulsanti di universo nella scheda Condiziona (3 in 2D, 5 in 3D)
  const condBox2D = (i) => ({ x: XL.pad + i * 328, y: XL.bodyY + 86, w: 312, h: 72 });
  const condBox3D = (i) => ({ x: XL.pad + i * 196, y: XL.bodyY + 86, w: 184, h: 72 });

  const items = [
    // Riga 0 condivisa su tutte le schede: azione focale (accento), Azzera, Prevedi/Svela
    {
      id: "play",
      focal: true,
      box: XRW.at(0, 0, 2),
      label: () => t(S.playing ? "pause" : "x.animate"),
      icon: () => (S.playing ? "pause" : "play"),
    },
    { id: "reset", box: XRW.at(2, 0), label: () => t("reset"), icon: "reset" },
    {
      id: "predict",
      box: XRW.at(3, 0),
      label: () => t(S.predict && !S.revealed ? "x.reveal" : "x.predict"),
      icon: "help",
      on: () => S.predict,
    },

    // ---- Scheda 1: Cubo ----
    { id: "prev", tab: "cube", box: { x: 28, y: 274, w: 96, h: 68 }, tri: -1 },
    { id: "next", tab: "cube", box: { x: 132, y: 274, w: 96, h: 68 }, tri: 1 },
    { id: "name", tab: "cube", kind: "label", box: { x: 240, y: 274, w: 756, h: 68 }, label: () => t("pr." + S.preset) },
    { id: "slPA", kind: "slider", tab: "cube", box: halfSliderBox(0, 354), slider: SL_PA },
    { id: "slPBA", kind: "slider", tab: "cube", box: halfSliderBox(1, 354), slider: SL_PBA },
    { id: "slPBnA", kind: "slider", tab: "cube", box: halfSliderBox(0, 452), slider: SL_PBNA },
    { id: "slSquash", kind: "slider", tab: "cube", show: () => model.mode === "3d", box: halfSliderBox(1, 452), slider: SL_SQUASH },
    {
      id: "recentre",
      tab: "cube",
      show: () => model.mode !== "3d",
      box: { x: 536, y: 468, w: 460, h: 72 },
      label: () => t("x.recentre"),
      icon: "target",
    },

    // ---- Scheda 2: Condiziona ----
    { id: "mOmega2", tab: "cond", show: () => model.mode !== "3d", box: condBox2D(0), label: () => t("c.omega"), on: () => S.condMode === "omega" },
    { id: "mGivenA2", tab: "cond", show: () => model.mode !== "3d", box: condBox2D(1), label: () => t("c.givenA"), on: () => S.condMode === "givenA" },
    { id: "mGivenB2", tab: "cond", show: () => model.mode !== "3d", box: condBox2D(2), label: () => t("c.givenB"), on: () => S.condMode === "givenB" },
    { id: "mOmega", tab: "cond", show: () => model.mode === "3d", box: condBox3D(0), label: () => t("c.omega"), on: () => S.condMode === "omega" },
    { id: "mGivenA", tab: "cond", show: () => model.mode === "3d", box: condBox3D(1), label: () => t("c.givenA"), on: () => S.condMode === "givenA" },
    { id: "mGivenB", tab: "cond", show: () => model.mode === "3d", box: condBox3D(2), label: () => t("c.givenB"), on: () => S.condMode === "givenB" },
    { id: "mGivenC", tab: "cond", show: () => model.mode === "3d", box: condBox3D(3), label: () => t("c.givenC"), on: () => S.condMode === "givenC" },
    { id: "mGivenNC", tab: "cond", show: () => model.mode === "3d", box: condBox3D(4), label: () => t("c.givenNC"), on: () => S.condMode === "givenNC" },
    {
      id: "eikoArea",
      kind: "area",
      tab: "cond",
      box: { x: 28, y: 360, w: 472, h: 180 },
      draw: (c, b) => {
        drawEikosogram(c, b.x, b.y, b.w, b.h, model, S, C, { fmtNum, t, scale: 1.55 });
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.strokeRect(b.x, b.y, b.w, b.h);
      },
      onTouch: () => {
        if (S.predict && !S.revealed) ACT.reveal();
      },
    },
    {
      id: "metricsArea",
      kind: "area",
      tab: "cond",
      box: { x: 516, y: 360, w: 480, h: 180 },
      draw: (c, b) => drawMetricsXR(c, b.x, b.y, b.w, b.h, model, S, C, { fmtNum, t }),
    },

    // ---- Scheda 3: Particelle (Frequenze naturali di Gigerenzer) ----
    {
      id: "tgParticles",
      tab: "freq",
      box: { x: 28, y: 274, w: 472, h: 72 },
      label: () => t("x.particles"),
      on: () => S.showParticles,
    },
    { id: "tgLabels", tab: "freq", box: { x: 516, y: 274, w: 232, h: 72 }, label: () => t("x.labels"), on: () => S.showLabels },
    { id: "tgGhost", tab: "freq", box: { x: 764, y: 274, w: 232, h: 72 }, label: () => t("x.ghost"), on: () => S.showGhost },
    {
      id: "freqArea",
      kind: "area",
      tab: "freq",
      box: { x: 28, y: 360, w: 968, h: 180 },
      draw: (c, b) => {
        drawFreqTree(c, b.x, b.y, b.w, b.h, model, freq, S, C, { fmtNum, t, scale: 1.85 });
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.strokeRect(b.x, b.y, b.w, b.h);
      },
      onTouch: () => {
        if (S.predict && !S.revealed) ACT.reveal();
      },
    },
  ];

  const WORD = [
    ["c", "a"], ["o", ""], ["n", "b"], ["d", ""], ["i", "k"], ["t", ""], ["i", "a"], ["o", ""], ["n", "b"],
  ];
  const win = new XRW.XRWindow(THREE, {
    hide: true,
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => reduceMotion,
    word: WORD,
    tabs: [
      { id: "cube", icon: "sliders", label: "tab.cube" },
      { id: "cond", icon: "target", label: "tab.cond" },
      { id: "freq", icon: "table", label: "tab.freq" },
    ],
    items,
    head: () => {
      const hideAns = S.predict && !S.revealed;
      return {
        value: `P(A|B) = ${hideAns ? "?" : fmtPct(model.pA_given_B, fmtNum, 1)}`,
        sub: `${t("c." + S.condMode)} · ${t("pr." + S.preset)}`,
      };
    },
    foot: () => {
      const st = statusInfo(model, t);
      return {
        left: st.text,
        right: model.mode === "3d" ? `z = ${fmtPct(S.zSquash, fmtNum, 0)}` : `Δ = ${(model.stepHeight >= 0 ? "+" : "−") + fmtPct(Math.abs(model.stepHeight), fmtNum, 1)}`,
        rightColor: st.kind === "alert" ? C.tile2 : C.accent,
      };
    },
    sig: () => {
      const tr = getActiveTriple();
      return [
        S.preset,
        S.condMode,
        S.morphT.toFixed(2),
        S.zSquash.toFixed(2),
        model.pA.toFixed(3),
        model.pB_given_A.toFixed(3),
        model.pB_given_nA.toFixed(3),
        tr.pA.toFixed(3),
        tr.pBA.toFixed(3),
        tr.pBnA.toFixed(3),
        model.pC.toFixed(2),
        S.playing,
        S.predict,
        S.revealed,
        S.showParticles,
        S.showLabels,
        S.showGhost,
        t("tab.cube"),
      ].join("|");
    },
    onPress: (it) => {
      const id = it.id.replace(/2$/, "");
      if (id === "predict") {
        if (S.predict && !S.revealed) {
          ACT.reveal();
          return "done";
        }
        ACT.predict();
        return S.predict ? "on" : "off";
      }
      if (ACT[id]) ACT[id]();
      if (id === "play") return S.playing ? "on" : "off";
      if (id === "tgParticles") return S.showParticles ? "on" : "off";
      if (id === "tgLabels") return S.showLabels ? "on" : "off";
      if (id === "tgGhost") return S.showGhost ? "on" : "off";
      return "tap";
    },
    get sources() {
      return xr ? xr.SRC : [];
    },
  });
  scene.add(win.group);

  // ---------- XR: sorgenti, sessione, menu del palmo, maniglie esterne e z-squeeze a due mani ----------
  const _l = new THREE.Vector3();
  const _l2 = new THREE.Vector3();
  const _w = new THREE.Vector3();
  const localOf = (w, out = _l) => stage.worldToLocal(out.copy(w));
  const reach = () => 0.055 + 0.14 * stage.scale.x;

  function grabbables() {
    const list = [
      ["pA", hPA],
      ["pBA", hPBA],
      ["pBnA", hPBnA],
      ["base", baseBox],
    ];
    if (model.mode === "3d") list.push(["zSquash", hSquash]);
    return list;
  }
  function nearest(p) {
    let best = null;
    let bd = reach();
    for (const [id, o] of grabbables()) {
      const d = o.getWorldPosition(_w).distanceTo(p);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  // Stato per il gesto a due mani di schiacciamento lungo z (z-squeeze)
  const twoHandSq = { active: false, d0: 0, sq0: 0 };

  xr = new XRApp(THREE, {
    renderer,
    scene,
    camera,
    kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win,
    stage,
    here: "condition-lab-xr",
    menu: {
      focal: {
        label: () => t(S.playing ? "pause" : "x.animate"),
        icon: () => (S.playing ? "pause" : "play"),
        run: () => {
          ACT.play();
          return S.playing ? "on" : "off";
        },
      },
      reset: () => {
        const snap = {
          preset: S.preset,
          params: { ...S.params },
          condMode: S.condMode,
          morphT: S.morphT,
          targetMorph: S.targetMorph,
          zSquash: S.zSquash,
        };
        ACT.reset();
        return () => {
          S.preset = snap.preset;
          S.params = snap.params;
          S.condMode = snap.condMode;
          S.morphT = snap.morphT;
          S.targetMorph = snap.targetMorph;
          S.zSquash = snap.zSquash;
          rebuildModel(true);
        };
      },
      param: (v, dt) => {
        S.playing = false;
        if (model.mode === "3d") setSquash(S.zSquash + v * 0.65 * dt);
        else setParam("pA", getActiveTriple().pA + v * 0.45 * dt);
      },
      preset: (d) => cyclePreset(d),
    },
    place: (f) => {
      stage.rotation.set(0, f.th, 0);
      stage.scale.setScalar(SIZE);
      stage.position.copy(f.pos).addScaledVector(f.d, 0.64);
      stage.position.y = f.hy - 0.34;
    },
    start: (mode) => {
      ui.xr = "immersive-" + mode;
      applyPalette("dark");
    },
    end: () => {
      ui.xr = null;
      applyPalette(isDark() ? "dark" : "light");
      stage.rotation.set(0, 0, 0);
      stage.scale.setScalar(SIZE);
      stage.position.set(0, 1.0, -0.7);
      camPlace();
      resize();
      updateScene();
      syncDom();
    },
    shares: (eng) => eng === "base" || eng === "panel" || eng === "zSquash",
    grab: (s) => {
      const id = nearest(s.pos);
      if (!id) return null;
      const lp = localOf(s.pos);
      const tr = getActiveTriple();
      if (id === "pA") {
        S.playing = false;
        s.off = lp.x - (tr.pA - 0.5);
      } else if (id === "pBA") {
        S.playing = false;
        s.off = lp.y - (tr.pBA - 0.5);
      } else if (id === "pBnA") {
        S.playing = false;
        s.off = lp.y - (tr.pBnA - 0.5);
      } else if (id === "zSquash") {
        S.playing = false;
        s.off = lp.z - lerp(-0.5, 0.5, S.zSquash);
      }
      return id;
    },
    move: (s) => {
      if (s.eng === "pA") setParam("pA", localOf(s.pos).x - s.off + 0.5, s);
      else if (s.eng === "pBA") setParam("pB_given_A", localOf(s.pos).y - s.off + 0.5, s);
      else if (s.eng === "pBnA") setParam("pB_given_nA", localOf(s.pos).y - s.off + 0.5, s);
      else if (s.eng === "zSquash") {
        // Se una sola mano tiene zSquash, segue il binario z; se sono due, gestisce twoHandSq in after()
        const holders = xr.SRC.filter((x) => x.active && x.eng === "zSquash");
        if (holders.length === 1) {
          setSquash(localOf(s.pos).z - s.off + 0.5);
        }
      }
    },
    near: (p) => nearest(p),
    after: (near) => {
      // Gestione z-squeeze a due mani (avvicinare le mani lungo z comprime gli strati)
      const sqHolders = xr.SRC.filter((x) => x.active && x.eng === "zSquash");
      if (sqHolders.length === 2 && model.mode === "3d") {
        const dz = Math.abs(localOf(sqHolders[0].pos, _l).z - localOf(sqHolders[1].pos, _l2).z);
        if (!twoHandSq.active) {
          twoHandSq.active = true;
          twoHandSq.d0 = dz;
          twoHandSq.sq0 = S.zSquash;
        } else {
          setSquash(twoHandSq.sq0 + (twoHandSq.d0 - dz) * 1.4);
        }
      } else {
        twoHandSq.active = false;
      }

      // Evidenziazione visiva delle maniglie al passaggio della mano
      hPA.scale.setScalar(near.pA ? 1.28 : 1);
      hPBA.scale.setScalar(near.pBA ? 1.28 : 1);
      hPBnA.scale.setScalar(near.pBnA ? 1.28 : 1);
      hSquash.scale.setScalar(near.zSquash ? 1.28 : 1);
      baseBox.scale.setScalar(near.base ? 1.25 : 1);
    },
    sync: {
      sig: () => [S.preset, S.condMode, S.morphT.toFixed(3), S.zSquash.toFixed(3), S.playing, S.showParticles, S.showLabels, S.showGhost, S.predict, S.revealed, JSON.stringify(S.params)].join("|"),
      get: () => ({
        preset: S.preset, params: Object.assign({}, S.params), condMode: S.condMode, morphT: S.morphT, targetMorph: S.targetMorph,
        zSquash: S.zSquash, playing: S.playing, showParticles: S.showParticles, showLabels: S.showLabels, showGhost: S.showGhost, predict: S.predict, revealed: S.revealed,
      }),
      apply: (st) => {
        const pDiff = st.params && JSON.stringify(st.params) !== JSON.stringify(S.params);
        if (st.preset && st.preset !== S.preset) S.preset = st.preset;
        if (pDiff) S.params = Object.assign({}, st.params);
        if (st.condMode) S.condMode = st.condMode;
        if (Number.isFinite(st.morphT)) S.morphT = st.morphT;
        if (Number.isFinite(st.targetMorph)) S.targetMorph = st.targetMorph;
        if (Number.isFinite(st.zSquash)) S.zSquash = st.zSquash;
        S.playing = !!st.playing; S.showParticles = st.showParticles !== false; S.showLabels = st.showLabels !== false;
        S.showGhost = st.showGhost !== false; S.predict = !!st.predict; S.revealed = !!st.revealed;
        if (pDiff) rebuildModel(true);
        else { updateScene(); syncDom(); }
      },
      placeCamera: () => camPlace(),
    },
  });

  // ---------- palette ----------
  function applyPalette(name) {
    palName = name;
    C = PAL[name];
    scene.background = ui.xr === "immersive-ar" ? null : new THREE.Color(C.scene);
    D.repaint();
    paintParticles();
    updateScene();
    winPal.C = C;
    winPal.name = name;
    win.paint();
    draw2DCanvases();
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => {
    if (!ui.xr) applyPalette(dark ? "dark" : "light");
  });

  // ---------- schermo desktop: camera orbitale + trascinamento diretto sui 4 binari + tastiera ----------
  const cam = { yaw: 0.44, pitch: 0.28, dist: 1.22 };
  const target = new THREE.Vector3();
  function camPlace() {
    stage.updateMatrixWorld(true);
    stage.localToWorld(target.set(0, 0, 0));
    camera.position.set(
      target.x + cam.dist * Math.sin(cam.yaw) * Math.cos(cam.pitch),
      target.y + cam.dist * Math.sin(cam.pitch),
      target.z + cam.dist * Math.cos(cam.yaw) * Math.cos(cam.pitch)
    );
    camera.lookAt(target);
  }
  function resize() {
    if (renderer.xr.isPresenting) return;
    const w = view.clientWidth;
    const h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camPlace();
    draw2DCanvases();
  }
  new ResizeObserver(() => resize()).observe(view);

  const cv = $("cv");
  const hintEl = $("hint");
  const drag = { mode: null, x: 0, y: 0 };
  const _ndc = new THREE.Vector2();
  const _rr = new THREE.Raycaster();

  // Proietta il raggio del puntatore sulla retta di un binario in coordinate locali del palco → [0, 1]
  function railParam(e, originLocal, dirLocal) {
    const r = cv.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _rr.setFromCamera(_ndc, camera);
    const ray = _rr.ray;
    const O = stage.localToWorld(originLocal.clone());
    const Dx = stage.localToWorld(originLocal.clone().add(dirLocal)).sub(O);
    const w0 = O.clone().sub(ray.origin);
    const a = Dx.dot(Dx);
    const b = Dx.dot(ray.direction);
    const d = Dx.dot(w0);
    const ee = ray.direction.dot(w0);
    const den = a - b * b;
    if (Math.abs(den) < 1e-12) return null;
    return (b * ee - d) / den;
  }

  function pickDesktopHandle(e) {
    const r = cv.getBoundingClientRect();
    const list = [
      ["pA", hPA],
      ["pBA", hPBA],
      ["pBnA", hPBnA],
    ];
    if (model.mode === "3d") list.push(["zSquash", hSquash]);
    let best = null;
    let bd = 36;
    for (const [id, o] of list) {
      const p = o.getWorldPosition(_w).project(camera);
      const sx = ((p.x + 1) / 2) * r.width + r.left;
      const sy = ((1 - p.y) / 2) * r.height + r.top;
      const d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId);
    drag.x = e.clientX;
    drag.y = e.clientY;
    const hit = pickDesktopHandle(e);
    drag.mode = hit || "orbit";
    if (hit) {
      S.playing = false;
      if (hintEl) hintEl.classList.add("away");
      syncDom();
    }
    cv.classList.add("held");
  });

  cv.addEventListener("pointermove", (e) => {
    if (!drag.mode) return;
    if (drag.mode === "pA") {
      const u = railParam(e, new THREE.Vector3(-0.5, -RAIL_OFF, RAIL_OFF), new THREE.Vector3(1, 0, 0));
      if (u !== null) setParam("pA", u);
    } else if (drag.mode === "pBA") {
      const u = railParam(e, new THREE.Vector3(-RAIL_OFF, -0.5, RAIL_OFF), new THREE.Vector3(0, 1, 0));
      if (u !== null) setParam("pB_given_A", u);
    } else if (drag.mode === "pBnA") {
      const u = railParam(e, new THREE.Vector3(RAIL_OFF, -0.5, RAIL_OFF), new THREE.Vector3(0, 1, 0));
      if (u !== null) setParam("pB_given_nA", u);
    } else if (drag.mode === "zSquash") {
      const u = railParam(e, new THREE.Vector3(RAIL_OFF, RAIL_OFF, -0.5), new THREE.Vector3(0, 0, 1));
      if (u !== null) setSquash(u);
    } else {
      cam.yaw -= (e.clientX - drag.x) * 0.008;
      cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.006, -1.2, 1.35);
      camPlace();
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  const endDrag = () => {
    drag.mode = null;
    cv.classList.remove("held");
  };
  cv.addEventListener("pointerup", endDrag);
  cv.addEventListener("pointercancel", endDrag);
  cv.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.65, 3.2);
      camPlace();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog, button")) return;
    if (e.key === " ") {
      e.preventDefault();
      ACT.play();
    } else if (e.key === "r" || e.key === "R") {
      ACT.reset();
    } else if (e.key === "1") {
      setCond("omega");
    } else if (e.key === "2") {
      setCond("givenA");
    } else if (e.key === "3") {
      setCond("givenB");
    } else if (e.key === "4" && model.mode === "3d") {
      setCond("givenC");
    } else if (e.key === "5" && model.mode === "3d") {
      setCond("givenNC");
    }
  });

  // ---------- DOM desktop ----------
  $("playBtn").addEventListener("click", ACT.play);
  $("resetBtn").addEventListener("click", ACT.reset);

  const psel = $("presetSel");
  const pAIn = $("pAIn");
  const pBAIn = $("pBAIn");
  const pBnAIn = $("pBnAIn");
  const squashIn = $("squashIn");
  const pCIn = $("pCIn");
  const eikoCv = $("eiko");
  const freqCv = $("freqCv");

  function fillPresets() {
    psel.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${t("pr." + p.id)}</option>`).join("");
    psel.value = S.preset;
  }
  psel.addEventListener("change", () => loadPreset(psel.value));
  pAIn.addEventListener("input", () => setParam("pA", +pAIn.value));
  pBAIn.addEventListener("input", () => setParam("pB_given_A", +pBAIn.value));
  pBnAIn.addEventListener("input", () => setParam("pB_given_nA", +pBnAIn.value));
  squashIn.addEventListener("input", () => setSquash(+squashIn.value));
  pCIn.addEventListener("input", () => setParam("pC", +pCIn.value));

  for (const b of document.querySelectorAll("#condBar button[data-cond]")) {
    b.addEventListener("click", () => setCond(b.dataset.cond));
  }
  $("tgPredict").addEventListener("click", ACT.predict);
  $("revealBtn").addEventListener("click", ACT.reveal);
  $("tgParticles").addEventListener("click", ACT.tgParticles);
  $("tgLabels").addEventListener("click", ACT.tgLabels);
  $("tgGhost").addEventListener("click", ACT.tgGhost);
  eikoCv.addEventListener("click", () => {
    if (S.predict && !S.revealed) ACT.reveal();
  });

  function draw2DCanvases() {
    if (ui.xr) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (eikoCv && eikoCv.clientWidth > 0) {
      const w = Math.round(eikoCv.clientWidth * dpr);
      const h = Math.round(eikoCv.clientHeight * dpr);
      if (eikoCv.width !== w || eikoCv.height !== h) {
        eikoCv.width = w;
        eikoCv.height = h;
      }
      const ctx = eikoCv.getContext("2d");
      drawEikosogram(ctx, 0, 0, w, h, model, S, C, { fmtNum, t, scale: dpr });
    }
    if (freqCv && freqCv.clientWidth > 0) {
      const w = Math.round(freqCv.clientWidth * dpr);
      const h = Math.round(freqCv.clientHeight * dpr);
      if (freqCv.width !== w || freqCv.height !== h) {
        freqCv.width = w;
        freqCv.height = h;
      }
      const ctx = freqCv.getContext("2d");
      drawFreqTree(ctx, 0, 0, w, h, model, freq, S, C, { fmtNum, t, scale: dpr });
    }
  }

  function syncDom() {
    if (ui.xr) return;
    const tr = getActiveTriple();
    const is3d = model.mode === "3d";
    const hideAns = S.predict && !S.revealed;

    // Readout in sovraimpressione sul palco
    const postStr = hideAns ? t("c.hiddenVal") : fmtPct(model.pA_given_B, fmtNum, 1);
    const freqStr = hideAns ? `? / ${freq.bayesDen}` : `${freq.bayesNum} / ${freq.bayesDen}`;
    $("readout").innerHTML =
      `<span>P(A)</span><b>${fmtPct(model.pA, fmtNum, 1)}</b>` +
      `<span>P(B)</span><b>${fmtPct(model.pB, fmtNum, 1)}</b>` +
      `<span>P(A|B)</span><b>${postStr}</b>` +
      `<span>${t("f.colFreq")}</span><b>${freqStr}</b>`;

    $("playLbl").textContent = t(S.playing ? "pause" : "play");
    $("playIcon").innerHTML = kit.icon(S.playing ? "pause" : "play");

    // Scheda 1: Cubo
    psel.value = S.preset;
    $("question").textContent = t("pq." + S.preset);
    pAIn.value = tr.pA;
    $("pAOut").textContent = fmtPct(tr.pA, fmtNum, 0);
    pBAIn.value = tr.pBA;
    $("pBAOut").textContent = fmtPct(tr.pBA, fmtNum, 0);
    pBnAIn.value = tr.pBnA;
    $("pBnAOut").textContent = fmtPct(tr.pBnA, fmtNum, 0);

    $("squashCtl").hidden = !is3d;
    $("pCCtl").hidden = !is3d;
    if (is3d) {
      squashIn.value = S.zSquash;
      $("squashOut").textContent = fmtPct(S.zSquash, fmtNum, 0);
      pCIn.value = model.pC;
      $("pCOut").textContent = fmtPct(model.pC, fmtNum, 0);
    }
    const sn = $("stratumNote");
    if (is3d && (S.condMode === "givenC" || S.condMode === "givenNC")) {
      sn.hidden = false;
      sn.textContent = t(S.condMode === "givenC" ? "p.stratumC" : "p.stratumNC");
    } else {
      sn.hidden = true;
    }

    // Scheda 2: Condiziona
    for (const b of document.querySelectorAll("#condBar button[data-cond]")) {
      const cm = b.dataset.cond;
      if (cm === "givenC" || cm === "givenNC") b.hidden = !is3d;
      b.classList.toggle("on", S.condMode === cm);
    }
    $("tgPredict").setAttribute("aria-pressed", String(S.predict));
    $("revealRow").hidden = !S.predict;
    $("revealBtn").textContent = t(S.revealed ? "c.hide" : "c.reveal");

    const st = statusInfo(model, t);
    const badge = $("statusBadge");
    badge.textContent = st.text;
    badge.className = "status-badge" + (st.kind === "alert" ? " alert" : st.kind === "good" ? " good" : "");

    const stepStr = (model.stepHeight >= 0 ? "+" : "−") + fmtPct(Math.abs(model.stepHeight), fmtNum, 1);
    const deltaStr = (model.indepDelta >= 0 ? "+" : "−") + fmtNum(Math.abs(model.indepDelta), 3);
    let extraSimpson = "";
    if (is3d) {
      extraSimpson =
        `<div class="metric"><span>C: P(B|A,C) vs ¬A</span><b>${fmtPct(model.pB_given_A_C, fmtNum, 0)} vs ${fmtPct(model.pB_given_nA_C, fmtNum, 0)}</b></div>` +
        `<div class="metric"><span>¬C: P(B|A,¬C) vs ¬A</span><b>${fmtPct(model.pB_given_A_nC, fmtNum, 0)} vs ${fmtPct(model.pB_given_nA_nC, fmtNum, 0)}</b></div>`;
    }
    $("metrics").innerHTML =
      `<div class="metric hi"><span>P(A | B) · Bayes</span><b>${postStr}</b></div>` +
      `<div class="metric"><span>P(B | A) / P(B | ¬A)</span><b>${fmtPct(model.pB_given_A, fmtNum, 1)} / ${fmtPct(model.pB_given_nA, fmtNum, 1)}</b></div>` +
      `<div class="metric"><span>${t("c.step")}</span><b>${stepStr}</b></div>` +
      `<div class="metric"><span>${t("c.indepDelta")}</span><b>${deltaStr}</b></div>` +
      extraSimpson;

    // Scheda 3: Particelle (Frequenze naturali di Gigerenzer)
    $("tgParticles").setAttribute("aria-pressed", String(S.showParticles));
    $("tgLabels").setAttribute("aria-pressed", String(S.showLabels));
    $("tgGhost").setAttribute("aria-pressed", String(S.showGhost));

    const sumEl = $("freqSummary");
    if (freq.bayesDen === 0) sumEl.textContent = t("f.summaryZero");
    else if (hideAns) sumEl.textContent = t("f.summaryHidden", { den: freq.bayesDen });
    else sumEl.textContent = t("f.summary", { den: freq.bayesDen, num: freq.bayesNum, pct: fmtPct(model.pA_given_B, fmtNum, 1) });

    const rows = [
      { lbl: "A ∩ B", col: C.cAB, prob: model.pAB, n: freq.nAB, hi: true },
      { lbl: "A ∩ ¬B", col: C.cAnB, prob: model.pAnB, n: freq.nAnB, hi: false },
      { lbl: "¬A ∩ B", col: C.cnAB, prob: model.pnAB, n: freq.nnAB, hi: true },
      { lbl: "¬A ∩ ¬B", col: C.cnAnB, prob: model.pnAnB, n: freq.nnAnB, hi: false },
    ];
    $("freqBody").innerHTML = rows
      .map(
        (r) =>
          `<tr><td><i class="sw-dot" style="background:${r.col}"></i>${r.lbl}</td>` +
          `<td>${hideAns && r.hi ? "?" : fmtPct(r.prob, fmtNum, 1)}</td>` +
          `<td>${hideAns && r.hi ? "?" : r.n}</td></tr>`
      )
      .join("");

    draw2DCanvases();
  }

  // Ridisegna i canvas 2D quando si cambia scheda desktop
  for (const tb of document.querySelectorAll('.tabs [role="tab"]')) {
    tb.addEventListener("click", () => requestAnimationFrame(draw2DCanvases));
  }
  onLang(() => {
    fillPresets();
    updateScene();
    syncDom();
    xr.syncButtons();
    win.invalidate();
  });

  // ---------- ciclo di animazione ----------
  const failed = {};
  function safe(name, f) {
    try {
      return f();
    } catch (err) {
      if (!failed[name]) {
        failed[name] = true;
        console.error("Error in " + name + ":", err);
        $("xrnote").textContent = "Error in " + name + ": " + err.message;
      }
      return null;
    }
  }

  let tPrev = performance.now();
  let frameN = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - tPrev) / 1000);
    tPrev = now;
    frameN++;
    const presenting = renderer.xr.isPresenting;
    if (presenting) {
      scene.updateMatrixWorld(true);
      safe("input", () => xr.input(now, dt));
    }

    let dirty = false;
    if (S.playing && !xr.spectating) {
      if (S.playKind === "squash" && model.mode === "3d") {
        S.zSquash += S.playPhase * dt * 0.48;
        if (S.zSquash >= 1) {
          S.zSquash = 1;
          S.playPhase = -1;
        } else if (S.zSquash <= 0) {
          S.zSquash = 0;
          S.playPhase = 1;
        }
        dirty = true;
      } else {
        S.morphT += S.playPhase * dt * 0.65;
        if (S.morphT >= 1) {
          S.morphT = 1;
          S.playPhase = -1;
          if (S.condMode === "givenB" && S.predict && !S.revealed) {
            S.revealed = true;
            sound("done");
          }
        } else if (S.morphT <= 0) {
          S.morphT = 0;
          S.playPhase = 1;
        }
        dirty = true;
      }
    } else if (!xr.spectating && Math.abs(S.morphT - S.targetMorph) > 1e-3) {
      const step = reduceMotion ? 1 : Math.min(1, dt * 3.4);
      S.morphT = lerp(S.morphT, S.targetMorph, step);
      if (Math.abs(S.morphT - S.targetMorph) <= 2e-3) {
        S.morphT = S.targetMorph;
        if (S.condMode === "givenB" && S.morphT > 0.99 && S.predict && !S.revealed) {
          S.revealed = true;
          sound("done");
        }
      }
      dirty = true;
    }

    if (dirty) {
      updateScene();
      if (!presenting && frameN % 2 === 0) syncDom();
    }
    if (presenting) safe("window", () => win.frame(now, frameN));
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio e ripristino stato ----------
  const q = readQuery(location.hash) || readQuery("#" + (store.get("state") || ""));
  if (q) {
    const pid = q.get("p");
    if (PRESETS.some((p) => p.id === pid)) {
      S.preset = pid;
      S.params = paramsFromPreset(pid);
    }
    if (S.params.mode === "2d") {
      const a = parseFloat(q.get("a"));
      const ba = parseFloat(q.get("ba"));
      const bna = parseFloat(q.get("bna"));
      if (Number.isFinite(a)) S.params.pA = clamp(a, 0.01, 0.99);
      if (Number.isFinite(ba)) S.params.pB_given_A = clamp(ba, 0, 1);
      if (Number.isFinite(bna)) S.params.pB_given_nA = clamp(bna, 0, 1);
    } else {
      const c = parseFloat(q.get("c"));
      const sq = parseFloat(q.get("sq"));
      if (Number.isFinite(c)) S.params.pC = clamp(c, 0.05, 0.95);
      if (Number.isFinite(sq)) S.zSquash = clamp(sq, 0, 1);
    }
    const cm = q.get("m");
    if (["omega", "givenA", "givenB", "givenC", "givenNC"].includes(cm)) {
      if (S.params.mode === "3d" || (cm !== "givenC" && cm !== "givenNC")) {
        S.condMode = cm;
        S.morphT = cm === "omega" ? 0 : 1;
        S.targetMorph = S.morphT;
      }
    }
    if (q.get("pt") === "0") S.showParticles = false;
    if (q.get("pr") === "1") S.predict = true;
  }

  fillPresets();
  model = evaluateModel(S.params);
  freq = generateParticles(model, PARTICLE_N, PARTICLE_SEED);
  applyPalette(palName);
  camPlace();
  resize();
  syncDom();

  window.__app = {
    xr,
    menu: xr.menu,
    THREE,
    scene,
    camera,
    renderer,
    stage,
    S,
    ui,
    SRC: xr.SRC,
    ACT,
    panel: win.group,
    win,
    items,
    xrInput: (now, dt) => xr.input(now, dt),
    setCond,
    setSquash,
    setParam,
    loadPreset,
    D,
    getModel: () => model,
    getFreq: () => freq,
  };

  return {
    reset: () => {
      store.remove("state");
      S.showParticles = true;
      S.showLabels = true;
      S.showGhost = true;
      S.predict = false;
      S.revealed = false;
      loadPreset("bayes");
    },
    share,
    url: shareUrl,
  };
}
