// Frame Lab XR · app.js
// Scena Three.js, tavolo architettonico fisso, gabbia di coordinate mobile, finestra flottante XRWindow,
// trascinamento diretto da schermo e nel visore (XRApp + XRDraw). Tutta la matematica è in js/frame.js.
// Convenzione del palco `stage`:
//   matematica (x, y, z) → Three.js (x, z, −y): x a destra, y verso il fondo sul tavolo, z verso l'alto.
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { XRDraw } from "../../kit/xr/draw.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import {
  PRESETS,
  presetDim,
  defaultParams,
  buildFrame2D,
  paramsFromBasis2D,
  frameToWorld2D,
  TILTED_CONIC_Q,
  conicCongruence,
  parabolaPassive,
  sinePassive,
  cramer2D,
  buildChiralityFrame,
  buildTendaSystem,
  solveSystem3,
  clipPlaneToBox,
  clipPlaneIntersectionToBox,
  EIGEN_MATRIX,
  EIGEN_VALUES,
  EIGEN_VECTORS,
  evalEigenProbe,
  anglesFromDir,
  matVec3,
  formatParabolaEq,
  formatSineEq,
  formatConicEq,
} from "./frame.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fmt = (x, d = 2) => (Number.isFinite(x) ? fmtNum(x, d) : "—");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Costanti geometriche del palco (unità matematiche → metri tramite stage.scale)
  const R = 3.2; // semi-lato del tavolo architettonico [−3.2, 3.2]²
  const BOX3 = 2.2; // semi-lato del volume 3D per piani e chiralità
  const EIGEN_SCALE = 1.65; // raggio visuale della sfera unitaria in Eigen-Probe
  const S0 = 0.115; // 0,115 m/unità: il tavolo è largo ~0,74 m davanti all'utente in AR
  const BASE = [R + 0.58, 0.16, R - 0.15]; // cubo-base in coordinate Three.js del palco
  const V = (x, y, z = 0) => new THREE.Vector3(x, z, -y); // matematica → Three.js
  const V2 = (x, y, h = 0.03) => new THREE.Vector3(x, h, -y); // 2D appoggiato sul tavolo

  // ---------- palette: token di apps.json + ruoli 3D ----------
  const PAL = {
    light: {
      bg: "#E0DDD8",
      scene: "#E0DDD8",
      card: "#FAF9F7",
      mat: "#F4F0E8",
      ink: "#1E1B16",
      muted: "#5E574D",
      accent: "#1B56B5",
      onaccent: "#FFFFFF",
      tile2: "#E6A817",
      obj: "#C96A00",
      gold: "#E6A817",
      base: "#5E574D",
      neg: "#D93829",
      pos: "#0F8A5F",
      grid: "#BEB7AB",
      p1: "#1B56B5",
      p2: "#C96A00",
      p3: "#0F8A72",
    },
    dark: {
      bg: "#464038",
      scene: "#171511",
      card: "#25221D",
      mat: "#23201B",
      ink: "#F5F2EC",
      muted: "#C2B9AD",
      accent: "#78B0FF",
      onaccent: "#15120E",
      tile2: "#F0BE3A",
      obj: "#FFB44D",
      gold: "#F0BE3A",
      base: "#C2B9AD",
      neg: "#FF7362",
      pos: "#3DDC97",
      grid: "#4F493F",
      p1: "#78B0FF",
      p2: "#FFB44D",
      p3: "#3CD6B8",
    },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato dell'applicazione ----------
  const S = {
    mode: "2d",
    preset: "parabola",
    // 2D
    ox: -1.0,
    oy: 0,
    theta: 0,
    sx: 1,
    sy: 1,
    shear: 0,
    // 3D Chiralità
    oz: 0,
    yaw: 0,
    tilt: 0,
    ez: 1.0,
    // 3D Tenda Canadese
    tendaMode: "tenda",
    alpha: 0,
    b3: -0.6,
    tendaView: "row", // "row" | "col"
    // 3D Eigen-Probe
    phi: 15,
    psi: 20,
    eigenHint: false,
    eigenFound: [false, false, false],
    // Didattica & animazione
    predict: false,
    revealed: false,
    playing: false,
    tourT: 0,
  };

  let computed = {}; // risultati matematici dell'ultimo aggiornamento
  let wasCanonical = false;
  let wasLocked = false;
  let prevDetSign = 1;
  const ui = { xr: null, hintHidden: false };
  let xr = null;
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);

  // ---------- THREE.js ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
  scene.add(camera);

  const stage = new THREE.Group();
  stage.userData.grab = { scalable: true, min: 0.05, max: 0.35 };
  stage.scale.setScalar(S0);
  stage.position.set(0, 0.92, -0.58);
  scene.add(stage);

  const D = new XRDraw(THREE, { palette: () => C });
  const lineMats = [];
  function lineMat(role, opacity = 1) {
    const m = new THREE.LineBasicMaterial({
      color: C[role],
      transparent: opacity < 1,
      opacity,
    });
    m.userData.role = role;
    lineMats.push(m);
    return m;
  }

  // ============================================================================
  // TAVOLO ARCHITETTONICO FISSO (ancorato a z = 0: l'oggetto non si sposta mai)
  // ============================================================================
  const matMesh = new THREE.Mesh(
    new THREE.PlaneBufferGeometry(2 * R, 2 * R),
    D.mat("mat", { side: THREE.DoubleSide })
  );
  matMesh.rotation.x = -Math.PI / 2;
  matMesh.position.y = -0.025;
  stage.add(matMesh);

  // Cornice spessa del tavolo + 4 borchie d'ancoraggio agli angoli
  const matBorder = D.segs(4, "ink", stage);
  matBorder.set(0, V(-R, -R, 0), V(R, -R, 0), 0.032);
  matBorder.set(1, V(R, -R, 0), V(R, R, 0), 0.032);
  matBorder.set(2, V(R, R, 0), V(-R, R, 0), 0.032);
  matBorder.set(3, V(-R, R, 0), V(-R, -R, 0), 0.032);
  matBorder.end(4);
  for (const [cx, cy] of [[-R + 0.16, -R + 0.16], [R - 0.16, -R + 0.16], [R - 0.16, R - 0.16], [-R + 0.16, R - 0.16]]) {
    D.dot("ink", 0.075, stage).position.copy(V(cx, cy, 0.01));
  }

  // Griglia fissa del mondo sul tavolo
  const worldGridPts = [];
  for (let k = -3; k <= 3; k++) {
    worldGridPts.push(-R, -0.01, -k, R, -0.01, -k);
    worldGridPts.push(k, -0.01, -R, k, -0.01, R);
  }
  const worldGridGeo = new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.Float32BufferAttribute(worldGridPts, 3)
  );
  stage.add(new THREE.LineSegments(worldGridGeo, lineMat("grid", 0.72)));

  // Assi fissi del mondo (discreti, in muted)
  const worldAxesSegs = D.segs(3, "muted", stage);
  worldAxesSegs.set(0, V(-R + 0.1, 0, 0.004), V(R - 0.1, 0, 0.004), 0.014);
  worldAxesSegs.set(1, V(0, -R + 0.1, 0.004), V(0, R - 0.1, 0.004), 0.014);
  worldAxesSegs.set(2, V(0, 0, -BOX3), V(0, 0, BOX3), 0.014);
  worldAxesSegs.end(2);
  const lblWx = D.label("x", { size: 0.34, role: "muted", parent: stage }).at(V(R - 0.18, -0.25, 0.05));
  const lblWy = D.label("y", { size: 0.34, role: "muted", parent: stage }).at(V(0.25, R - 0.18, 0.05));
  const lblWz = D.label("z", { size: 0.34, role: "muted", parent: stage }).at(V(0.22, 0, BOX3 + 0.18));
  lblWz.sprite.visible = false;

  // Cubo-base per afferrare/scalare l'intero palco nel visore
  const baseBox = new THREE.Mesh(new THREE.BoxBufferGeometry(0.46, 0.46, 0.46), D.mat("base"));
  baseBox.position.set(...BASE);
  stage.add(baseBox);

  // ============================================================================
  // GRUPPO 2D (Piano del tavolo)
  // ============================================================================
  const g2d = new THREE.Group();
  stage.add(g2d);

  // Oggetto fisso 2D (ocra/oro, incollato al tavolo)
  const fixedCurve = D.segs(320, "obj", g2d);
  const fixedAux = D.segs(40, "gold", g2d);
  const fixedFocusDot = D.dot("gold", 0.11, g2d);
  const fixedVertexDot = D.dot("obj", 0.11, g2d);
  const cramerB = D.arrow("obj", g2d);
  const lblCramerB = D.label("b", { size: 0.42, role: "obj", parent: g2d });
  const cramerComb = D.segs(16, "gold", g2d);
  const cramerAreaGeo = new THREE.BufferGeometry();
  const cramerAreaMesh = new THREE.Mesh(
    cramerAreaGeo,
    D.mat("accent", { transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  g2d.add(cramerAreaMesh);

  // Gabbia mobile 2D (blu cobalto)
  const cageGrid2d = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat("accent", 0.42));
  g2d.add(cageGrid2d);
  const cageAxes2d = D.segs(4, "accent", g2d);
  const arrE1 = D.arrow("accent", g2d);
  const arrE2 = D.arrow("accent", g2d);
  const hO = D.dot("accent", 0.16, g2d);
  const hORing = new THREE.Mesh(
    new THREE.RingBufferGeometry(0.19, 0.25, 24),
    D.mat("gold", { side: THREE.DoubleSide })
  );
  hORing.rotation.x = -Math.PI / 2;
  g2d.add(hORing);
  const hE1 = D.dot("accent", 0.15, g2d);
  const hE2 = D.dot("accent", 0.15, g2d);
  const lblO = D.label("O'", { size: 0.36, role: "accent", parent: g2d });
  const lblE1 = D.label("e₁", { size: 0.38, role: "accent", parent: g2d });
  const lblE2 = D.label("e₂", { size: 0.38, role: "accent", parent: g2d });

  // Ritaglio 2D di un segmento [a, b] sul quadrato [−L, L]² (Liang–Barsky)
  function clipSeg2D(ax, ay, bx, by, L) {
    let t0 = 0;
    let t1 = 1;
    const dx = bx - ax;
    const dy = by - ay;
    const tests = [
      [-dx, ax + L],
      [dx, L - ax],
      [-dy, ay + L],
      [dy, L - ay],
    ];
    for (const [p, q] of tests) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return null;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return null;
          if (r < t1) t1 = r;
        }
      }
    }
    return [ax + t0 * dx, ay + t0 * dy, ax + t1 * dx, ay + t1 * dy];
  }

  // ============================================================================
  // GRUPPO 3D (Spazio: Chiralità, Rango/Tenda Canadese, Eigen-Probe)
  // ============================================================================
  const g3d = new THREE.Group();
  stage.add(g3d);

  // Gabbia volumetrica discreta [−BOX3, BOX3]³
  const boxPts = [];
  for (const sx of [-BOX3, BOX3]) {
    for (const sy of [-BOX3, BOX3]) boxPts.push(sx, -BOX3, -sy, sx, BOX3, -sy);
  }
  for (const sz of [-BOX3, BOX3]) {
    boxPts.push(
      -BOX3, sz, -BOX3, BOX3, sz, -BOX3,
      BOX3, sz, -BOX3, BOX3, sz, BOX3,
      BOX3, sz, BOX3, -BOX3, sz, BOX3,
      -BOX3, sz, BOX3, -BOX3, sz, -BOX3
    );
  }
  const box3d = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(boxPts, 3)),
    lineMat("grid", 0.55)
  );
  g3d.add(box3d);

  // --- 3D.1 Chiralità ---
  const gChir = new THREE.Group();
  g3d.add(gChir);

  // Oggetto chirale fisso (bandiera asimmetrica L-tetraedrica in oro)
  const chirFixedSegs = D.segs(12, "obj", gChir);
  const chirFixedPts = [
    [0, 0, 0], [0, 0, 1.3],
    [0, 0, 1.3], [0.85, 0, 1.3],
    [0.85, 0, 1.3], [0.85, 0.55, 0.8],
    [0.85, 0.55, 0.8], [0, 0, 0],
    [0, 0, 0], [0.85, 0, 0],
    [0.85, 0, 0], [0.85, 0, 1.3],
    [0.85, 0, 0], [0.85, 0.55, 0.8],
  ];
  for (let i = 0; i < chirFixedPts.length; i += 2) {
    chirFixedSegs.set(i / 2, V(...chirFixedPts[i]), V(...chirFixedPts[i + 1]), 0.042);
  }
  chirFixedSegs.end(chirFixedPts.length / 2);
  const chirFlagGeo = new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        ...V(0, 0, 1.3).toArray(), ...V(0.85, 0, 1.3).toArray(), ...V(0.85, 0.55, 0.8).toArray(),
        ...V(0, 0, 0).toArray(), ...V(0.85, 0, 0).toArray(), ...V(0.85, 0, 1.3).toArray(),
      ],
      3
    )
  );
  gChir.add(
    new THREE.Mesh(
      chirFlagGeo,
      D.mat("gold", { transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    )
  );
  const chirProbeDot = D.dot("gold", 0.13, gChir);
  const chirProbeDrop = D.segs(1, "muted", gChir);
  const lblP0 = D.label("P₀", { size: 0.36, role: "obj", parent: gChir });

  // Gabbia mobile 3D
  const arr3E1 = D.arrow("accent", gChir);
  const arr3E2 = D.arrow("accent", gChir);
  const arr3E3Pos = D.arrow("accent", gChir);
  const arr3E3Neg = D.arrow("neg", gChir);
  const chirBoxPos = D.segs(12, "accent", gChir);
  const chirBoxNeg = D.segs(12, "neg", gChir);
  const h3O = D.dot("accent", 0.16, gChir);
  const h3E3 = D.dot("accent", 0.19, gChir);
  const lbl3O = D.label("O'", { size: 0.34, role: "accent", parent: gChir });
  const lbl3E1 = D.label("e₁", { size: 0.36, role: "accent", parent: gChir });
  const lbl3E2 = D.label("e₂", { size: 0.36, role: "accent", parent: gChir });
  const lbl3E3 = D.label("e₃", { size: 0.38, role: "accent", parent: gChir });

  // --- 3D.2 Rango 3×3 & Tenda Canadese ---
  const gTenda = new THREE.Group();
  g3d.add(gTenda);

  const gTendaRow = new THREE.Group();
  const gTendaCol = new THREE.Group();
  gTenda.add(gTendaRow, gTendaCol);

  // 3 piani colorati ritagliati sul cubo
  const planeRoles = ["p1", "p2", "p3"];
  const planeMeshes = planeRoles.map((role) => {
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      D.mat(role, { transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    );
    m.renderOrder = 1;
    gTendaRow.add(m);
    return m;
  });
  const planeBorders = planeRoles.map((role) => D.segs(10, role, gTendaRow));
  const tendaInterSegs = D.segs(6, "ink", gTendaRow);
  const tendaSolDot = D.dot("gold", 0.16, gTendaRow);
  const tendaSolLine = D.segs(1, "gold", gTendaRow);

  // Vista Colonne (base [a₁, a₂, a₃] verso bersaglio fisso b)
  const tendaB = D.arrow("obj", gTendaCol);
  const lblTendaB = D.label("b", { size: 0.42, role: "obj", parent: gTendaCol });
  const tendaA = [D.arrow("p1", gTendaCol), D.arrow("p2", gTendaCol), D.arrow("p3", gTendaCol)];
  const lblTendaA = [
    D.label("a₁", { size: 0.36, role: "p1", parent: gTendaCol }),
    D.label("a₂", { size: 0.36, role: "p2", parent: gTendaCol }),
    D.label("a₃", { size: 0.36, role: "p3", parent: gTendaCol }),
  ];
  const tendaSpanBox = D.segs(12, "accent", gTendaCol);
  const tendaComb = D.segs(6, "gold", gTendaCol);
  const hTendaA2 = D.dot("p2", 0.18, gTendaCol);

  // --- 3D.3 Eigen-Probe ---
  const gEigen = new THREE.Group();
  g3d.add(gEigen);

  // Sfera unitaria di riferimento e ellissoide immagine A(S²) (3 cerchi massimi ciascuno)
  function buildRingPoints(transform) {
    const out = [];
    const N = 64;
    const planes = [
      (a) => [Math.cos(a), Math.sin(a), 0],
      (a) => [Math.cos(a), 0, Math.sin(a)],
      (a) => [0, Math.cos(a), Math.sin(a)],
    ];
    for (const fn of planes) {
      for (let i = 0; i < N; i++) {
        const a0 = (2 * Math.PI * i) / N;
        const a1 = (2 * Math.PI * (i + 1)) / N;
        const p0 = transform(fn(a0));
        const p1 = transform(fn(a1));
        out.push(...V(p0[0] * EIGEN_SCALE, p0[1] * EIGEN_SCALE, p0[2] * EIGEN_SCALE).toArray());
        out.push(...V(p1[0] * EIGEN_SCALE, p1[1] * EIGEN_SCALE, p1[2] * EIGEN_SCALE).toArray());
      }
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  }
  gEigen.add(new THREE.LineSegments(buildRingPoints((v) => v), lineMat("grid", 0.55)));
  gEigen.add(new THREE.LineSegments(buildRingPoints((v) => matVec3(EIGEN_MATRIX, v)), lineMat("muted", 0.55)));

  // Assi degli autovettori (nascosti finché non vengono trovati o richiesti)
  const eigenAxisSegs = D.segs(3, "gold", gEigen);
  const eigenFoundDots = [0, 1, 2].map(() => D.dot("gold", 0.11, gEigen));

  // Sonda v (blu) e immagine Av (oro)
  const eigenSpan = D.segs(1, "muted", gEigen);
  const eigenVArr = D.arrow("accent", gEigen);
  const eigenAvArr = D.arrow("obj", gEigen);
  const hEigenV = D.dot("accent", 0.19, gEigen);
  const eigenHalo = new THREE.Mesh(
    new THREE.RingBufferGeometry(0.24, 0.34, 28),
    D.mat("gold", { side: THREE.DoubleSide })
  );
  gEigen.add(eigenHalo);
  const lblEigenV = D.label("v", { size: 0.4, role: "accent", parent: gEigen });
  const lblEigenAv = D.label("Av", { size: 0.4, role: "obj", parent: gEigen });

  // ============================================================================
  // AGGIORNAMENTO MATEMATICO E GEOMETRICO DELLA SCENA
  // ============================================================================
  function update2D() {
    const f = buildFrame2D({
      ox: S.ox,
      oy: S.oy,
      theta: S.theta,
      sx: S.sx,
      sy: S.sy,
      shear: S.shear,
    });

    // 1) Oggetto fisso sul tavolo (mai spostato!)
    fixedFocusDot.visible = false;
    fixedVertexDot.visible = false;
    cramerB.visible = false;
    lblCramerB.sprite.visible = false;
    cramerAreaMesh.visible = false;
    cramerComb.end(0);
    fixedAux.end(0);

    if (S.preset === "parabola") {
      const res = parabolaPassive(f, 1);
      computed = { kind: "parabola", frame: f, res };
      // Curva y = x²
      const pts = [];
      let n = 0;
      for (let i = 0; i <= 180; i++) {
        const x = -2.2 + (4.4 * i) / 180;
        const y = x * x;
        if (Math.abs(x) > R - 0.05 || y > R - 0.05) {
          n = fixedCurve.line(n, pts, 0.045);
          pts.length = 0;
          continue;
        }
        pts.push(V2(x, y, 0.035));
      }
      fixedCurve.end(fixedCurve.line(n, pts, 0.045));
      fixedVertexDot.visible = true;
      fixedVertexDot.position.copy(V2(0, 0, 0.05));
      fixedFocusDot.visible = true;
      fixedFocusDot.position.copy(V2(0, 0.25, 0.05));
      // Latus rectum fisso attraverso il fuoco
      fixedAux.set(0, V2(-0.5, 0.25, 0.025), V2(0.5, 0.25, 0.025), 0.02);
      fixedAux.end(1);
    } else if (S.preset === "sine") {
      const res = sinePassive(f);
      computed = { kind: "sine", frame: f, res };
      const pts = [];
      for (let i = 0; i <= 200; i++) {
        const x = -R + 0.08 + ((2 * R - 0.16) * i) / 200;
        pts.push(V2(x, Math.sin(x), 0.035));
      }
      fixedCurve.end(fixedCurve.line(0, pts, 0.045));
      // Calibro ampiezza fissa A = 1 a x = π/2
      fixedAux.set(0, V2(Math.PI / 2, 0, 0.025), V2(Math.PI / 2, 1, 0.025), 0.022);
      fixedAux.set(1, V2(Math.PI / 2 - 0.14, 1, 0.025), V2(Math.PI / 2 + 0.14, 1, 0.025), 0.022);
      fixedAux.end(2);
      fixedFocusDot.visible = true;
      fixedFocusDot.position.copy(V2(Math.PI / 2, 1, 0.05));
    } else if (S.preset === "conic") {
      const res = conicCongruence(TILTED_CONIC_Q, f);
      computed = { kind: "conic", frame: f, res };
      // Ellisse fissa: 5x² − 6xy + 5y² = 8 (semiassi a = 2 a 45°, b = 1 a 135°)
      const s2 = Math.SQRT1_2;
      const pts = [];
      for (let i = 0; i <= 160; i++) {
        const a = (2 * Math.PI * i) / 160;
        const u = 2 * Math.cos(a);
        const v = 1 * Math.sin(a);
        pts.push(V2(s2 * (u - v), s2 * (u + v), 0.035));
      }
      fixedCurve.end(fixedCurve.line(0, pts, 0.045));
      // Assi principali fissi dell'ellisse
      fixedAux.set(0, V2(-2 * s2, -2 * s2, 0.02), V2(2 * s2, 2 * s2, 0.02), 0.018);
      fixedAux.set(1, V2(s2, -s2, 0.02), V2(-s2, s2, 0.02), 0.018);
      fixedAux.end(2);
      if (res.canonical && !wasCanonical) sound("done");
      wasCanonical = res.canonical;
    } else if (S.preset === "cramer") {
      const res = cramer2D(f, [2.0, 1.5]);
      computed = { kind: "cramer", frame: f, res };
      fixedCurve.end(0);
      cramerB.visible = true;
      cramerB.set(V2(0, 0, 0.05), V2(res.bWorld[0], res.bWorld[1], 0.05), 0.055);
      lblCramerB.sprite.visible = true;
      lblCramerB.at(V2(res.bWorld[0] + 0.24, res.bWorld[1] + 0.18, 0.14));

      // Parallelogramma della base [e₁, e₂] con area = |det M|
      const p0 = V2(f.ox, f.oy, 0.012);
      const p1 = V2(f.ox + f.e1[0], f.oy + f.e1[1], 0.012);
      const p2 = V2(f.ox + f.e1[0] + f.e2[0], f.oy + f.e1[1] + f.e2[1], 0.012);
      const p3 = V2(f.ox + f.e2[0], f.oy + f.e2[1], 0.012);
      cramerAreaGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          [...p0.toArray(), ...p1.toArray(), ...p2.toArray(), ...p0.toArray(), ...p2.toArray(), ...p3.toArray()],
          3
        )
      );
      cramerAreaMesh.visible = !res.singular;

      // Combinazione lineare u₁ e₁ + u₂ e₂ → b
      if (!res.singular && Math.abs(res.u[0]) < 8 && Math.abs(res.u[1]) < 8) {
        const mid = [f.ox + res.u[0] * f.e1[0], f.oy + res.u[0] * f.e1[1]];
        cramerComb.set(0, V2(f.ox, f.oy, 0.045), V2(mid[0], mid[1], 0.045), 0.025);
        cramerComb.set(1, V2(mid[0], mid[1], 0.045), V2(res.bWorld[0], res.bWorld[1], 0.045), 0.025);
        cramerComb.end(2);
      }
    }

    // 2) Griglia della gabbia mobile (ritagliata al tavolo)
    const gPos = [];
    const lim = R - 0.05;
    for (let k = -5; k <= 5; k++) {
      const a = frameToWorld2D(f, [k, -6]);
      const b = frameToWorld2D(f, [k, 6]);
      const s1 = clipSeg2D(a[0], a[1], b[0], b[1], lim);
      if (s1) gPos.push(s1[0], 0.016, -s1[1], s1[2], 0.016, -s1[3]);

      const c = frameToWorld2D(f, [-6, k]);
      const d = frameToWorld2D(f, [6, k]);
      const s2 = clipSeg2D(c[0], c[1], d[0], d[1], lim);
      if (s2) gPos.push(s2[0], 0.016, -s2[1], s2[2], 0.016, -s2[3]);
    }
    cageGrid2d.geometry.dispose();
    cageGrid2d.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));

    // Assi principali della gabbia mobile (u = 0 e v = 0)
    let axN = 0;
    const uLine = clipSeg2D(...frameToWorld2D(f, [-6, 0]), ...frameToWorld2D(f, [6, 0]), lim);
    if (uLine) cageAxes2d.set(axN++, V2(uLine[0], uLine[1], 0.022), V2(uLine[2], uLine[3], 0.022), 0.022);
    const vLine = clipSeg2D(...frameToWorld2D(f, [0, -6]), ...frameToWorld2D(f, [0, 6]), lim);
    if (vLine) cageAxes2d.set(axN++, V2(vLine[0], vLine[1], 0.022), V2(vLine[2], vLine[3], 0.022), 0.022);
    cageAxes2d.end(axN);

    // Origine O' e frecce di base e₁, e₂
    const oPos = V2(f.ox, f.oy, 0.055);
    const e1Pos = V2(f.ox + f.e1[0], f.oy + f.e1[1], 0.055);
    const e2Pos = V2(f.ox + f.e2[0], f.oy + f.e2[1], 0.055);
    arrE1.set(oPos, e1Pos, 0.048);
    arrE2.set(oPos, e2Pos, 0.048);
    hO.position.copy(oPos);
    hORing.position.set(oPos.x, 0.028, oPos.z);
    hORing.visible = S.preset === "conic" && computed.res && computed.res.canonical;
    hE1.position.copy(e1Pos);
    hE2.position.copy(e2Pos);
    lblO.at(V2(f.ox - 0.34, f.oy - 0.32, 0.22));
    lblE1.at(V2(f.ox + f.e1[0] * 1.38, f.oy + f.e1[1] * 1.38 - 0.16, 0.22));
    lblE2.at(V2(f.ox + f.e2[0] * 1.38 - 0.14, f.oy + f.e2[1] * 1.38, 0.22));
  }

  function updateChirality() {
    const ch = buildChiralityFrame({ ox: S.ox, oy: 0, oz: 0, yaw: S.yaw, tilt: S.tilt, ez: S.ez });
    computed = { kind: "chirality", ch };

    const detSign = ch.handedness === "flat" ? 0 : ch.det > 0 ? 1 : -1;
    if (detSign !== 0 && prevDetSign !== 0 && detSign !== prevDetSign) sound("stop");
    if (detSign !== 0) prevDetSign = detSign;

    const O = V(...ch.O);
    const E1 = V(ch.O[0] + ch.e1[0], ch.O[1] + ch.e1[1], ch.O[2] + ch.e1[2]);
    const E2 = V(ch.O[0] + ch.e2[0], ch.O[1] + ch.e2[1], ch.O[2] + ch.e2[2]);
    const E3 = V(ch.O[0] + ch.e3[0], ch.O[1] + ch.e3[1], ch.O[2] + ch.e3[2]);

    arr3E1.set(O, E1, 0.05);
    arr3E2.set(O, E2, 0.05);
    const isNeg = ch.handedness === "left";
    arr3E3Pos.visible = !isNeg;
    arr3E3Neg.visible = isNeg;
    (isNeg ? arr3E3Neg : arr3E3Pos).set(O, E3, 0.054);

    // Parallelepipedo della base [e₁, e₂, e₃]
    const vtx = (a, b, c) =>
      V(
        ch.O[0] + a * ch.e1[0] + b * ch.e2[0] + c * ch.e3[0],
        ch.O[1] + a * ch.e1[1] + b * ch.e2[1] + c * ch.e3[1],
        ch.O[2] + a * ch.e1[2] + b * ch.e2[2] + c * ch.e3[2]
      );
    const edges = [
      [[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [1, 1, 0]], [[1, 1, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 0]],
      [[0, 0, 1], [1, 0, 1]], [[1, 0, 1], [1, 1, 1]], [[1, 1, 1], [0, 1, 1]], [[0, 1, 1], [0, 0, 1]],
      [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]], [[1, 1, 0], [1, 1, 1]], [[0, 1, 0], [0, 1, 1]],
    ];
    const boxSeg = isNeg ? chirBoxNeg : chirBoxPos;
    const otherSeg = isNeg ? chirBoxPos : chirBoxNeg;
    otherSeg.end(0);
    edges.forEach(([p, q], idx) => boxSeg.set(idx, vtx(...p), vtx(...q), 0.02));
    boxSeg.end(edges.length);

    h3O.position.copy(O);
    h3E3.position.copy(E3);
    h3E3.material.color.set(isNeg ? C.neg : C.accent);
    lbl3O.at(O.clone().add(new THREE.Vector3(-0.22, 0.2, 0.22)));
    lbl3E1.at(E1.clone().add(new THREE.Vector3(0.2, 0.12, 0)));
    lbl3E2.at(E2.clone().add(new THREE.Vector3(0, 0.12, -0.2)));
    lbl3E3.at(E3.clone().add(new THREE.Vector3(0.22, isNeg ? -0.18 : 0.18, 0)));

    // Punto fisso del mondo P₀
    const P0 = V(...ch.probeWorld);
    chirProbeDot.position.copy(P0);
    chirProbeDrop.set(0, P0, V(ch.probeWorld[0], ch.probeWorld[1], 0), 0.015);
    chirProbeDrop.end(1);
    lblP0.at(P0.clone().add(new THREE.Vector3(0.22, 0.22, 0)));
  }

  function updateTenda() {
    const sys = buildTendaSystem(S.tendaMode, S.alpha, S.b3);
    const sol = solveSystem3(sys.A, sys.b);
    computed = { kind: "tenda", sys, sol };

    const isRow = S.tendaView === "row";
    gTendaRow.visible = isRow;
    gTendaCol.visible = !isRow;

    // 1) Vista Piani (3 piani colorati + intersezioni a coppie → Tenda Canadese!)
    for (let i = 0; i < 3; i++) {
      const poly = clipPlaneToBox(sys.rows[i], sys.b[i], BOX3);
      const tris = [];
      let bn = 0;
      if (poly.length >= 3) {
        for (let k = 1; k < poly.length - 1; k++) {
          tris.push(...V(...poly[0]).toArray(), ...V(...poly[k]).toArray(), ...V(...poly[k + 1]).toArray());
        }
        for (let k = 0; k < poly.length; k++) {
          const pA = V(...poly[k]);
          const pB = V(...poly[(k + 1) % poly.length]);
          planeBorders[i].set(bn++, pA, pB, 0.022);
        }
      }
      planeMeshes[i].geometry.dispose();
      planeMeshes[i].geometry = new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.Float32BufferAttribute(tris, 3)
      );
      planeBorders[i].end(bn);
    }

    // Intersezioni a coppie tra i 3 piani
    let inIdx = 0;
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      const seg = clipPlaneIntersectionToBox(sys.rows[i], sys.b[i], sys.rows[j], sys.b[j], BOX3);
      if (seg) tendaInterSegs.set(inIdx++, V(...seg[0]), V(...seg[1]), 0.036);
    }
    tendaInterSegs.end(inIdx);

    // Soluzione puntuale (Rango 3) o retta (Rango 2)
    tendaSolDot.visible = sol.status === "unique" && sol.x && Math.max(...sol.x.map(Math.abs)) <= BOX3 + 0.4;
    if (tendaSolDot.visible) tendaSolDot.position.copy(V(...sol.x));
    if (sol.status === "line" && sol.linePoint && sol.nullDir) {
      const p0 = sol.linePoint;
      const d = sol.nullDir;
      tendaSolLine.set(
        0,
        V(p0[0] - 2.2 * d[0], p0[1] - 2.2 * d[1], p0[2] - 2.2 * d[2]),
        V(p0[0] + 2.2 * d[0], p0[1] + 2.2 * d[1], p0[2] + 2.2 * d[2]),
        0.055
      );
      tendaSolLine.end(1);
    } else {
      tendaSolLine.end(0);
    }

    // 2) Vista Colonne: a₁, a₂, a₃ verso il bersaglio fisso b
    const O = V(0, 0, 0);
    const bV = V(...sys.b);
    tendaB.set(O, bV, 0.058);
    lblTendaB.at(bV.clone().add(new THREE.Vector3(0.22, 0.16, 0)));
    const cols = sys.cols;
    for (let i = 0; i < 3; i++) {
      const tip = V(...cols[i]);
      tendaA[i].set(O, tip, 0.048);
      lblTendaA[i].at(tip.clone().add(new THREE.Vector3(0.18, 0.14, 0)));
    }
    hTendaA2.position.copy(V(...cols[1]));

    // Parallelepipedo dello span delle colonne
    const cv = (a, b, c) =>
      V(
        a * cols[0][0] + b * cols[1][0] + c * cols[2][0],
        a * cols[0][1] + b * cols[1][1] + c * cols[2][1],
        a * cols[0][2] + b * cols[1][2] + c * cols[2][2]
      );
    const cEdges = [
      [[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [1, 1, 0]], [[1, 1, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 0]],
      [[0, 0, 1], [1, 0, 1]], [[1, 0, 1], [1, 1, 1]], [[1, 1, 1], [0, 1, 1]], [[0, 1, 1], [0, 0, 1]],
      [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]], [[1, 1, 0], [1, 1, 1]], [[0, 1, 0], [0, 1, 1]],
    ];
    cEdges.forEach(([p, q], idx) => tendaSpanBox.set(idx, cv(...p), cv(...q), 0.016));
    tendaSpanBox.end(cEdges.length);

    if (sol.x && Math.max(...sol.x.map(Math.abs)) < 5) {
      const [x1, x2, x3] = sol.x;
      const p1 = V(x1 * cols[0][0], x1 * cols[0][1], x1 * cols[0][2]);
      const p2 = V(
        x1 * cols[0][0] + x2 * cols[1][0],
        x1 * cols[0][1] + x2 * cols[1][1],
        x1 * cols[0][2] + x2 * cols[1][2]
      );
      const p3 = V(...sys.b);
      tendaComb.set(0, O, p1, 0.028);
      tendaComb.set(1, p1, p2, 0.028);
      tendaComb.set(2, p2, p3, 0.028);
      tendaComb.end(3);
    } else {
      tendaComb.end(0);
    }
  }

  function updateEigen() {
    const ev = evalEigenProbe(S.phi, S.psi, EIGEN_MATRIX);
    computed = { kind: "eigen", ev };

    if (ev.locked && ev.matchedIndex >= 0) {
      if (!S.eigenFound[ev.matchedIndex]) {
        S.eigenFound[ev.matchedIndex] = true;
        sound("done");
      } else if (!wasLocked) {
        sound("pick");
      }
    }
    wasLocked = ev.locked;

    const O = V(0, 0, 0);
    const vTip = V(ev.v[0] * EIGEN_SCALE, ev.v[1] * EIGEN_SCALE, ev.v[2] * EIGEN_SCALE);
    const wTip = V(ev.w[0] * EIGEN_SCALE, ev.w[1] * EIGEN_SCALE, ev.w[2] * EIGEN_SCALE);

    eigenVArr.set(O, vTip, 0.056);
    eigenAvArr.set(O, wTip, 0.05);
    hEigenV.position.copy(vTip);
    eigenSpan.set(
      0,
      V(-ev.v[0] * 2.5, -ev.v[1] * 2.5, -ev.v[2] * 2.5),
      V(ev.v[0] * 2.5, ev.v[1] * 2.5, ev.v[2] * 2.5),
      0.015
    );
    eigenSpan.end(1);

    lblEigenV.at(vTip.clone().multiplyScalar(1.16));
    lblEigenAv.at(wTip.clone().add(new THREE.Vector3(0.18, 0.18, 0)));

    // Alone d'oro quando l'errore scende sotto 6°, acceso pieno sotto 4°
    eigenHalo.visible = ev.nearLock;
    eigenHalo.position.copy(vTip);
    eigenHalo.lookAt(camera.position);
    eigenHalo.scale.setScalar(ev.locked ? 1.25 : 0.92);

    // Assi scoperti o suggeriti
    let axIdx = 0;
    for (let i = 0; i < 3; i++) {
      const show = S.eigenHint || S.eigenFound[i];
      eigenFoundDots[i].visible = S.eigenFound[i];
      const q = EIGEN_VECTORS[i];
      eigenFoundDots[i].position.copy(V(q[0] * EIGEN_SCALE, q[1] * EIGEN_SCALE, q[2] * EIGEN_SCALE));
      if (show) {
        eigenAxisSegs.set(
          axIdx++,
          V(-q[0] * 2.1, -q[1] * 2.1, -q[2] * 2.1),
          V(q[0] * 2.1, q[1] * 2.1, q[2] * 2.1),
          S.eigenFound[i] ? 0.028 : 0.014
        );
      }
    }
    eigenAxisSegs.end(axIdx);
  }

  function update() {
    const is2D = S.mode === "2d";
    g2d.visible = is2D;
    g3d.visible = !is2D;
    worldAxesSegs.end(is2D ? 2 : 3);
    lblWz.sprite.visible = !is2D;

    if (is2D) {
      update2D();
    } else {
      gChir.visible = S.preset === "chirality";
      gTenda.visible = S.preset === "tenda";
      gEigen.visible = S.preset === "eigen";
      if (S.preset === "chirality") updateChirality();
      else if (S.preset === "tenda") updateTenda();
      else updateEigen();
    }
    syncDom();
  }

  // ============================================================================
  // RIASSUNTO TESTUALE "CAMBIA VS INVARIANTE" (condiviso tra pagina 2D e XRWindow)
  // ============================================================================
  function buildSummary() {
    const masked = S.predict && !S.revealed;
    const ch = [];
    const st = [];
    let mainEq = "";
    let headSub = "";
    let badge = null; // { text, tone: "ok" | "neg" | "pos" }

    if (computed.kind === "parabola") {
      const { frame: f, res } = computed;
      mainEq = formatParabolaEq(res, (x) => fmt(x, 2));
      headSub = `O'=(${fmt(f.ox, 1)}, ${fmt(f.oy, 1)}) · det=${fmt(f.det, 2)}`;
      ch.push([t("inv.frameEq"), mainEq]);
      ch.push([t("inv.det"), fmt(f.det, 2)]);
      ch.push([t("inv.orient"), f.orientation > 0 ? t("inv.handRight") : f.orientation < 0 ? t("inv.handLeft") : t("inv.handFlat")]);
      st.push([t("inv.worldEq"), "y = x²"]);
      st.push([t("inv.focus"), `p = ${fmt(res.invariants.focalDist, 2)}`]);
      st.push([t("inv.ecc"), `e = ${fmt(res.invariants.eccentricity, 2)}`]);
    } else if (computed.kind === "sine") {
      const { frame: f, res } = computed;
      mainEq = formatSineEq(res, (x) => fmt(x, 2));
      headSub = `O'=(${fmt(f.ox, 1)}, ${fmt(f.oy, 1)}) · sₓ=${fmt(f.sx, 2)}`;
      ch.push([t("inv.frameEq"), mainEq]);
      ch.push([t("inv.det"), fmt(f.det, 2)]);
      ch.push([t("inv.area"), fmt(f.area, 2)]);
      st.push([t("inv.worldEq"), "y = sin(x)"]);
      st.push([t("inv.amp"), fmt(res.invariants.amplitude, 2)]);
      st.push([t("inv.wave"), `2π ≈ ${fmt(res.invariants.wavelength, 2)}`]);
    } else if (computed.kind === "conic") {
      const { frame: f, res } = computed;
      mainEq = formatConicEq(res, (x) => fmt(x, 2));
      headSub = `θ=${fmt(f.theta, 0)}° · B'=${fmt(res.B, 2)}`;
      ch.push([t("inv.frameEq"), mainEq]);
      ch.push(["B' (uv)", fmt(res.B, 2)]);
      ch.push([t("inv.det"), fmt(f.det, 2)]);
      badge = { text: res.canonical ? t("inv.canonYes") : t("inv.canonNo"), tone: res.canonical ? "ok" : "" };
      st.push([t("inv.worldEq"), "5x² − 6xy + 5y² = 8"]);
      st.push([t("inv.semi"), `a = ${fmt(res.worldSemiAxes[0], 2)}, b = ${fmt(res.worldSemiAxes[1], 2)}`]);
      st.push([t("inv.ecc"), fmt(res.eccentricity, 3)]);
      st.push([t("inv.ellArea"), `2π ≈ ${fmt(res.area, 2)}`]);
      st.push([t("inv.euclid"), `${fmt(res.I1, 1)} · ${fmt(res.I2, 1)} · ${fmt(res.I3, 0)}`]);
      st.push(["", f.isRigid ? t("inv.rigidNote") : t("inv.affineNote")]);
    } else if (computed.kind === "cramer") {
      const { frame: f, res } = computed;
      mainEq = res.singular ? t("inv.singular") : `u = (${fmt(res.u[0], 2)}, ${fmt(res.u[1], 2)})`;
      headSub = `det M = ${fmt(res.det, 2)} · rank ${res.rank}`;
      ch.push([t("inv.uCoords"), mainEq]);
      ch.push([t("inv.det"), fmt(res.det, 2)]);
      ch.push([t("inv.area"), fmt(res.area, 2)]);
      ch.push([t("inv.cond"), Number.isFinite(res.cond) ? fmt(res.cond, 1) : "∞"]);
      if (res.singular) badge = { text: t("inv.singular"), tone: "neg" };
      st.push([t("inv.worldEq"), "b = (2, 1,5)"]);
      st.push([t("inv.bNorm"), fmt(res.invariants.bNorm, 2)]);
    } else if (computed.kind === "chirality") {
      const { ch: c3 } = computed;
      const handKey = c3.handedness === "right" ? "inv.handRight" : c3.handedness === "left" ? "inv.handLeft" : "inv.handFlat";
      mainEq = `det M = ${fmt(c3.det, 2)}`;
      headSub = t(handKey);
      ch.push([t("inv.det"), fmt(c3.det, 2)]);
      ch.push([t("inv.vol"), fmt(c3.volume, 2)]);
      ch.push([t("inv.orient"), t(handKey)]);
      ch.push([
        t("inv.probeCoords"),
        Number.isFinite(c3.probeFrame[0])
          ? `(${fmt(c3.probeFrame[0], 2)}, ${fmt(c3.probeFrame[1], 2)}, ${fmt(c3.probeFrame[2], 2)})`
          : "∞",
      ]);
      badge = { text: t(handKey), tone: c3.handedness === "left" ? "neg" : c3.handedness === "right" ? "pos" : "ok" };
      st.push([t("inv.objVol"), fmt(c3.invariants.objectVolume, 2)]);
      st.push(["|P₀|", fmt(c3.invariants.probeDist, 2)]);
      st.push([t("inv.worldEq"), "P₀ = (1,2; 0,8; 1,0)"]);
    } else if (computed.kind === "tenda") {
      const { sol } = computed;
      const stMap = {
        unique: "inv.statusUnique",
        line: "inv.statusLine",
        plane: "inv.statusPlane",
        tenda: "inv.statusTenda",
        impossible: "inv.statusImp",
      };
      const stText = t(stMap[sol.status] || "inv.statusImp");
      mainEq = `r(A)=${sol.rankA} · r(A|b)=${sol.rankAb}`;
      headSub = stText;
      ch.push([t("inv.rank"), `${sol.rankA} / ${sol.rankAb}`]);
      ch.push([t("inv.det"), fmt(sol.det, 2)]);
      ch.push([
        t("inv.sol"),
        sol.x ? `(${fmt(sol.x[0], 2)}, ${fmt(sol.x[1], 2)}, ${fmt(sol.x[2], 2)})` : stText,
      ]);
      badge = { text: stText, tone: sol.consistent ? "pos" : "neg" };
      st.push(["σ₁, σ₂, σ₃", sol.sigma.map((v) => fmt(v, 2)).join(" · ")]);
      st.push([t("inv.worldEq"), "Rouché–Capelli"]);
    } else if (computed.kind === "eigen") {
      const { ev } = computed;
      const foundN = S.eigenFound.filter(Boolean).length;
      mainEq = `λ = ${fmt(ev.rayleigh, 2)} · Δ = ${fmt(ev.angleDeg, 1)}°`;
      headSub = t("act.eigenFound", { n: foundN });
      ch.push([t("inv.rayleigh"), `${fmt(ev.rayleigh, 2)}${ev.antiparallel ? " " + t("inv.anti") : ""}`]);
      ch.push([t("inv.angle"), `${fmt(ev.angleDeg, 1)}°`]);
      ch.push([t("inv.align"), fmt(ev.alignment, 3)]);
      badge = {
        text: ev.locked ? t("inv.eigenLock") : ev.nearLock ? t("inv.eigenNear") : t("inv.eigenSearch"),
        tone: ev.locked ? "ok" : "",
      };
      st.push([t("inv.eigenSpec"), EIGEN_VALUES.map((v) => fmt(v, 1)).join(" · ")]);
      st.push([t("inv.traceDet"), `${fmt(ev.invariants.trace, 2)} · ${fmt(ev.invariants.det, 2)}`]);
      st.push([t("inv.eigenFound"), t("act.eigenFound", { n: foundN })]);
    }

    return { masked, mainEq, headSub, ch, st, badge };
  }

  // ============================================================================
  // AZIONI E NAVIGAZIONE TRA ESEMPI
  // ============================================================================
  function setCameraForMode(mode) {
    if (mode === "2d") {
      cam.yaw = 0.12;
      cam.pitch = 0.96;
      cam.dist = 1.16;
    } else {
      cam.yaw = 0.56;
      cam.pitch = 0.42;
      cam.dist = 1.32;
    }
    camPlace();
  }

  function loadPreset(id, keepParams = false) {
    const dim = presetDim(id);
    const modeChanged = dim !== S.mode;
    S.preset = id;
    S.mode = dim;
    S.playing = false;
    S.revealed = false;
    wasCanonical = false;
    wasLocked = false;
    if (!keepParams) {
      const d = defaultParams(id);
      Object.assign(S, {
        ox: d.ox ?? 0,
        oy: d.oy ?? 0,
        oz: d.oz ?? 0,
        theta: d.theta ?? 0,
        sx: d.sx ?? 1,
        sy: d.sy ?? 1,
        shear: d.shear ?? 0,
        yaw: d.yaw ?? 0,
        tilt: d.tilt ?? 0,
        ez: d.ez ?? 1,
        tendaMode: d.tendaMode ?? "tenda",
        alpha: d.alpha ?? 0,
        b3: d.b3 ?? -0.6,
        tendaView: d.view ?? "row",
        phi: d.phi ?? 15,
        psi: d.psi ?? 20,
      });
    }
    if (modeChanged && !ui.xr) setCameraForMode(dim);
    fillPresets();
    update();
    save();
  }

  function setMode(mode) {
    if (mode === S.mode) return;
    const first = PRESETS.find((p) => p.dim === mode);
    if (first) loadPreset(first.id);
  }

  function cyclePreset(delta) {
    const idx = PRESETS.findIndex((p) => p.id === S.preset);
    loadPreset(PRESETS[(idx + delta + PRESETS.length) % PRESETS.length].id);
  }

  function applyTendaPreset(kind) {
    S.playing = false;
    S.tendaMode = kind;
    if (kind === "rank3") {
      S.alpha = 0.9;
      S.b3 = 0.4;
    } else if (kind === "rank2") {
      S.alpha = 0;
      S.b3 = 9 / 7;
    } else if (kind === "tenda") {
      S.alpha = 0;
      S.b3 = -0.6;
    } else if (kind === "rank1") {
      S.alpha = 0;
      S.b3 = -0.9;
    }
    update();
    save();
  }

  const ACT = {
    play: () => {
      S.playing = !S.playing;
      syncDom();
    },
    reset: () => {
      S.playing = false;
      loadPreset(S.preset, false);
    },
    prev: () => cyclePreset(-1),
    next: () => cyclePreset(1),
    mode2d: () => setMode("2d"),
    mode3d: () => setMode("3d"),
    canonical: () => {
      S.playing = false;
      S.ox = 0;
      S.oy = 0;
      S.theta = 45;
      S.sx = 1;
      S.sy = 1;
      S.shear = 0;
      update();
      save();
      toast(t("act.canonicalDone"), 2200, "ok");
    },
    flipE3: () => {
      S.playing = false;
      S.ez = Math.abs(S.ez) < 0.2 ? -1 : -S.ez;
      update();
      save();
    },
    tendaCol: () => {
      S.tendaView = "col";
      update();
      save();
    },
    tendaRow: () => {
      S.tendaView = "row";
      update();
      save();
    },
    rank3: () => applyTendaPreset("rank3"),
    rank2: () => applyTendaPreset("rank2"),
    tenda: () => applyTendaPreset("tenda"),
    rank1: () => applyTendaPreset("rank1"),
    eigenHint: () => {
      S.eigenHint = !S.eigenHint;
      update();
    },
    eigenClear: () => {
      S.eigenFound = [false, false, false];
      update();
    },
    togglePredict: () => {
      S.predict = !S.predict;
      S.revealed = false;
      update();
    },
    reveal: () => {
      S.revealed = !S.revealed;
      update();
    },
    recentre: () => xr && xr.recentre(),
  };

  // ============================================================================
  // SALVATAGGIO E LINK CONDIVISIBILE
  // ============================================================================
  function stateQuery() {
    const q = new URLSearchParams();
    q.set("p", S.preset);
    if (S.mode === "2d") {
      q.set("ox", S.ox.toFixed(2));
      q.set("oy", S.oy.toFixed(2));
      q.set("th", S.theta.toFixed(0));
      q.set("sx", S.sx.toFixed(2));
      q.set("sy", S.sy.toFixed(2));
      q.set("sh", S.shear.toFixed(2));
    } else if (S.preset === "chirality") {
      q.set("ez", S.ez.toFixed(2));
      q.set("ti", S.tilt.toFixed(2));
      q.set("yw", S.yaw.toFixed(0));
    } else if (S.preset === "tenda") {
      q.set("tm", S.tendaMode);
      q.set("al", S.alpha.toFixed(2));
      q.set("b3", S.b3.toFixed(2));
      q.set("tv", S.tendaView);
    } else if (S.preset === "eigen") {
      q.set("ph", S.phi.toFixed(0));
      q.set("ps", S.psi.toFixed(0));
    }
    return q.toString();
  }
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();

  function readQuery(h) {
    const q = new URLSearchParams((h || "").replace(/^#/, ""));
    const p = q.get("p");
    if (!p || !PRESETS.some((x) => x.id === p)) return null;
    const num = (k, def, lo, hi) => {
      const v = parseFloat(q.get(k));
      return Number.isFinite(v) ? clamp(v, lo, hi) : def;
    };
    const d = defaultParams(p);
    return {
      preset: p,
      ox: num("ox", d.ox ?? 0, -2, 2),
      oy: num("oy", d.oy ?? 0, -2, 2),
      theta: num("th", d.theta ?? 0, -180, 180),
      sx: num("sx", d.sx ?? 1, 0.4, 2.2),
      sy: num("sy", d.sy ?? 1, 0.4, 2.2),
      shear: num("sh", d.shear ?? 0, -1.2, 1.2),
      ez: num("ez", d.ez ?? 1, -1.8, 1.8),
      tilt: num("ti", d.tilt ?? 0, -1.2, 1.2),
      yaw: num("yw", d.yaw ?? 0, -180, 180),
      tendaMode: ["rank3", "rank2", "tenda", "rank1"].includes(q.get("tm")) ? q.get("tm") : d.tendaMode ?? "tenda",
      alpha: num("al", d.alpha ?? 0, -1.2, 1.2),
      b3: num("b3", d.b3 ?? -0.6, -1.5, 2.0),
      tendaView: q.get("tv") === "col" ? "col" : "row",
      phi: num("ph", d.phi ?? 15, -180, 180),
      psi: num("ps", d.psi ?? 20, -85, 85),
    };
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store.set("state", stateQuery()), 300);
  }
  function share() {
    try {
      navigator.clipboard.writeText(shareUrl()).then(() => toast(t("copied"), 2200, "ok"), () => {});
    } catch (e) {
      /* appunti non disponibili */
    }
  }

  // ============================================================================
  // FINESTRA FLOTTANTE XR (kit/xr/window.js — parità esatta delle 3 schede)
  // ============================================================================
  const winPal = { C, name: palName };
  const slBox = (col, row) => {
    const w = (4 * XRW.L.colW - XRW.L.gap - 48) / 2;
    return { x: XRW.L.pad + col * (w + 48), y: 268 + row * 94, w, h: 92 };
  };
  const SL = {
    ox: { lbl: "sl.ox", min: -2, max: 2, step: 0.05, def: 0, get: () => S.ox, set: (v) => { S.playing = false; S.ox = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    oy: { lbl: "sl.oy", min: -2, max: 2, step: 0.05, def: 0, get: () => S.oy, set: (v) => { S.playing = false; S.oy = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    theta: { lbl: "sl.theta", min: -180, max: 180, step: 1, def: 0, get: () => S.theta, set: (v) => { S.playing = false; S.theta = v; update(); save(); }, fmt: (v) => fmt(v, 0) + "°" },
    shear: { lbl: "sl.shear", min: -1.2, max: 1.2, step: 0.05, def: 0, get: () => S.shear, set: (v) => { S.playing = false; S.shear = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    sx: { lbl: "sl.sx", min: 0.4, max: 2.2, step: 0.05, def: 1, get: () => S.sx, set: (v) => { S.playing = false; S.sx = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    sy: { lbl: "sl.sy", min: 0.4, max: 2.2, step: 0.05, def: 1, get: () => S.sy, set: (v) => { S.playing = false; S.sy = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    ez: { lbl: "sl.ez", min: -1.8, max: 1.8, step: 0.05, def: 1, get: () => S.ez, set: (v) => { S.playing = false; S.ez = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    tilt: { lbl: "sl.tilt", min: -1.2, max: 1.2, step: 0.05, def: 0, get: () => S.tilt, set: (v) => { S.playing = false; S.tilt = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    yaw: { lbl: "sl.yaw", min: -180, max: 180, step: 1, def: 0, get: () => S.yaw, set: (v) => { S.playing = false; S.yaw = v; update(); save(); }, fmt: (v) => fmt(v, 0) + "°" },
    alpha: { lbl: "sl.alpha", min: -1.2, max: 1.2, step: 0.05, def: 0, get: () => S.alpha, set: (v) => { S.playing = false; S.alpha = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    b3: { lbl: "sl.b3", min: -1.5, max: 2.0, step: 0.05, def: -0.6, get: () => S.b3, set: (v) => { S.playing = false; S.b3 = v; update(); save(); }, fmt: (v) => fmt(v, 2) },
    phi: { lbl: "sl.phi", min: -180, max: 180, step: 1, def: 15, get: () => S.phi, set: (v) => { S.playing = false; S.phi = v; update(); save(); }, fmt: (v) => fmt(v, 0) + "°" },
    psi: { lbl: "sl.psi", min: -85, max: 85, step: 1, def: 20, get: () => S.psi, set: (v) => { S.playing = false; S.psi = v; update(); save(); }, fmt: (v) => fmt(v, 0) + "°" },
  };

  function drawInvariantsArea(c, box, api) {
    const { C: K, font } = api;
    const sum = buildSummary();
    const gap = 20;
    const cw = (box.w - gap) / 2;
    const xL = box.x;
    const xR = box.x + cw + gap;

    const drawCol = (x, title, stripe, rows, isMasked) => {
      c.fillStyle = K.card;
      c.fillRect(x, box.y, cw, box.h);
      c.strokeStyle = K.ink;
      c.lineWidth = 3;
      c.strokeRect(x + 1.5, box.y + 1.5, cw - 3, box.h - 3);
      c.fillStyle = stripe;
      c.fillRect(x, box.y, 10, box.h);

      c.textAlign = "left";
      c.textBaseline = "top";
      c.fillStyle = stripe;
      c.font = font(21);
      c.fillText(title, x + 22, box.y + 14, cw - 36);

      if (isMasked) {
        c.fillStyle = K.muted;
        c.font = font(20);
        c.fillText(t("predict.mask"), x + 22, box.y + 84, cw - 36);
        c.fillStyle = K.accent;
        c.fillRect(x + 22, box.y + 146, 180, 56);
        c.strokeStyle = K.ink;
        c.lineWidth = 3;
        c.strokeRect(x + 22, box.y + 146, 180, 56);
        c.fillStyle = K.onaccent;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = font(24);
        c.fillText(t("btn.reveal"), x + 112, box.y + 174);
        return;
      }

      let ry = box.y + 52;
      for (const [k, v] of rows.slice(0, 5)) {
        if (k) {
          c.textAlign = "left";
          c.textBaseline = "top";
          c.fillStyle = K.muted;
          c.font = font(18);
          c.fillText(k, x + 22, ry, cw * 0.48);
        }
        c.textAlign = k ? "right" : "left";
        c.fillStyle = K.ink;
        c.font = font(19);
        c.fillText(v, k ? x + cw - 16 : x + 22, ry, k ? cw * 0.48 : cw - 36);
        ry += 38;
      }
      if (sum.badge && x === xL) {
        c.fillStyle = sum.badge.tone === "ok" ? K.tile2 : sum.badge.tone === "neg" ? K.neg : K.pos;
        c.fillRect(x + 22, box.y + box.h - 46, cw - 38, 34);
        c.fillStyle = sum.badge.tone === "ok" ? "#15120E" : "#FFFFFF";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = font(18);
        c.fillText(sum.badge.text, x + 22 + (cw - 38) / 2, box.y + box.h - 29, cw - 48);
      }
    };

    drawCol(xL, t("inv.changes"), K.accent, sum.ch, sum.masked);
    drawCol(xR, t("inv.stays"), K.tile2, sum.st, false);
  }

  const items = [
    // Riga 0 su tutte le schede: Avvia (unico accento), Azzera, Prevedi/Rivela, Centra
    { id: "play", focal: true, box: XRW.at(0, 0, 1), label: () => t(S.playing ? "pause" : "play"), icon: () => (S.playing ? "pause" : "play") },
    { id: "reset", box: XRW.at(1, 0, 1), label: () => t("reset"), icon: "reset" },
    { id: "predictBtn", box: XRW.at(2, 0, 1), on: () => S.predict, label: () => (S.predict && !S.revealed ? t("btn.reveal") : t("predict.short")) },
    { id: "recentre", box: XRW.at(3, 0, 1), label: () => t("x.recentre"), icon: "target" },

    // Scheda 1: Scena (Spazio 2D/3D, ◀ Esempio ▶, azioni rapide)
    { id: "mode2d", tab: "scene", box: XRW.seg(0, 0, 1, 2), on: () => S.mode === "2d", label: () => t("mode.2d") },
    { id: "mode3d", tab: "scene", box: XRW.seg(1, 0, 1, 2), on: () => S.mode === "3d", label: () => t("mode.3d") },
    { id: "prev", tab: "scene", box: { x: XRW.at(2, 1, 1).x, y: XRW.at(2, 1, 1).y, w: 105, h: XRW.L.bh }, tri: -1 },
    { id: "next", tab: "scene", box: { x: XRW.at(2, 1, 1).x + 118, y: XRW.at(2, 1, 1).y, w: 105, h: XRW.L.bh }, tri: 1 },
    { id: "presetLbl", tab: "scene", kind: "label", box: { x: XRW.at(3, 1, 1).x, y: XRW.at(3, 1, 1).y, w: XRW.at(3, 1, 1).w, h: XRW.L.bh }, label: () => t("pr." + S.preset) },

    // Azioni contestuali su Scena (righe 2 e 3)
    { id: "canonical", tab: "scene", show: () => S.preset === "conic", box: XRW.at(0, 2, 2), label: () => t("act.canonical"), icon: "target" },
    { id: "flipE3", tab: "scene", show: () => S.preset === "chirality", box: XRW.at(0, 2, 2), label: () => t("act.flipE3"), icon: "up" },
    { id: "tendaCol", tab: "scene", show: () => S.preset === "tenda", box: XRW.seg(0, 0, 2, 2), on: () => S.tendaView === "col", label: () => t("act.viewCol") },
    { id: "tendaRow", tab: "scene", show: () => S.preset === "tenda", box: XRW.seg(1, 0, 2, 2), on: () => S.tendaView === "row", label: () => t("act.viewRow") },
    { id: "rank3", tab: "scene", show: () => S.preset === "tenda", box: XRW.at(2, 2, 1), on: () => S.tendaMode === "rank3", label: () => t("act.rank3") },
    { id: "rank2", tab: "scene", show: () => S.preset === "tenda", box: XRW.at(3, 2, 1), on: () => S.tendaMode === "rank2", label: () => t("act.rank2") },
    { id: "tenda", tab: "scene", show: () => S.preset === "tenda", box: XRW.at(0, 3, 2), on: () => S.tendaMode === "tenda", label: () => t("act.tenda") },
    { id: "rank1", tab: "scene", show: () => S.preset === "tenda", box: XRW.at(2, 3, 2), on: () => S.tendaMode === "rank1", label: () => t("act.rank1") },
    { id: "eigenHint", tab: "scene", show: () => S.preset === "eigen", box: XRW.at(0, 2, 2), on: () => S.eigenHint, label: () => t("act.eigenHint") },
    { id: "eigenClear", tab: "scene", show: () => S.preset === "eigen", box: XRW.at(2, 2, 2), label: () => t("act.eigenClear"), icon: "reset" },
    { id: "questionLbl", tab: "scene", kind: "label", show: () => S.preset !== "tenda", box: XRW.at(0, 3, 4), label: () => t("pq." + S.preset) },

    // Scheda 2: Gabbia (slider contestuali 2D / 3D)
    { id: "slOx", kind: "slider", tab: "frame", show: () => S.mode === "2d", box: slBox(0, 0), slider: SL.ox },
    { id: "slOy", kind: "slider", tab: "frame", show: () => S.mode === "2d", box: slBox(1, 0), slider: SL.oy },
    { id: "slTh", kind: "slider", tab: "frame", show: () => S.mode === "2d", box: slBox(0, 1), slider: SL.theta },
    { id: "slSh", kind: "slider", tab: "frame", show: () => S.mode === "2d", box: slBox(1, 1), slider: SL.shear },
    { id: "slSx", kind: "slider", tab: "frame", show: () => S.mode === "2d", box: slBox(0, 2), slider: SL.sx },
    { id: "slSy", kind: "slider", tab: "frame", show: () => S.mode === "2d", box: slBox(1, 2), slider: SL.sy },

    { id: "slEz", kind: "slider", tab: "frame", show: () => S.preset === "chirality", box: slBox(0, 0), slider: SL.ez },
    { id: "slTilt", kind: "slider", tab: "frame", show: () => S.preset === "chirality", box: slBox(1, 0), slider: SL.tilt },
    { id: "slYaw", kind: "slider", tab: "frame", show: () => S.preset === "chirality", box: slBox(0, 1), slider: SL.yaw },
    { id: "slOx3", kind: "slider", tab: "frame", show: () => S.preset === "chirality", box: slBox(1, 1), slider: SL.ox },

    { id: "slAlpha", kind: "slider", tab: "frame", show: () => S.preset === "tenda", box: slBox(0, 0), slider: SL.alpha },
    { id: "slB3", kind: "slider", tab: "frame", show: () => S.preset === "tenda", box: slBox(1, 0), slider: SL.b3 },

    { id: "slPhi", kind: "slider", tab: "frame", show: () => S.preset === "eigen", box: slBox(0, 0), slider: SL.phi },
    { id: "slPsi", kind: "slider", tab: "frame", show: () => S.preset === "eigen", box: slBox(1, 0), slider: SL.psi },

    // Scheda 3: Invarianti (area a due colonne Cambia vs Invariante)
    {
      id: "invArea",
      kind: "area",
      tab: "invariants",
      box: { x: XRW.L.pad, y: 274, w: XRW.W - 2 * XRW.L.pad, h: 268 },
      draw: drawInvariantsArea,
      onTouch: () => {
        if (S.predict && !S.revealed) ACT.reveal();
      },
    },
  ];

  const win = new XRW.XRWindow(THREE, {
    hide: true,
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => reduceMotion,
    word: [
      ["f", "a"],
      ["r", ""],
      ["a", "b"],
      ["m", ""],
      ["e", "k"],
    ],
    tabs: [
      { id: "scene", icon: "layers", label: "tab.scene" },
      { id: "frame", icon: "axes", label: "tab.frame" },
      { id: "invariants", icon: "table", label: "tab.invariants" },
    ],
    items,
    head: () => {
      const sum = buildSummary();
      return {
        value: sum.masked ? t("predict.short") : sum.mainEq,
        sub: sum.masked ? t("pr." + S.preset) : sum.headSub,
      };
    },
    foot: () => ({ left: t("pr." + S.preset), right: t(S.mode === "2d" ? "mode.2d" : "mode.3d") }),
    sig: () =>
      [
        S.mode, S.preset, S.ox.toFixed(2), S.oy.toFixed(2), S.theta.toFixed(0), S.sx.toFixed(2), S.sy.toFixed(2),
        S.shear.toFixed(2), S.ez.toFixed(2), S.tilt.toFixed(2), S.yaw.toFixed(0), S.tendaMode, S.alpha.toFixed(2),
        S.b3.toFixed(2), S.tendaView, S.phi.toFixed(0), S.psi.toFixed(0), S.eigenHint, S.eigenFound.join(""),
        S.predict, S.revealed, S.playing, t("play"),
      ].join("|"),
    onPress: (it) => {
      if (it.id === "predictBtn") {
        if (S.predict && !S.revealed) ACT.reveal();
        else ACT.togglePredict();
        return S.predict ? "on" : "off";
      }
      if (ACT[it.id]) {
        ACT[it.id]();
        return it.id === "play" ? (S.playing ? "on" : "off") : "tap";
      }
      return "tap";
    },
    get sources() {
      return xr ? xr.SRC : [];
    },
  });
  scene.add(win.group);

  // ============================================================================
  // INTERAZIONE XR (kit/xr/app.js: mani, controller, menu del palmo)
  // ============================================================================
  const _l = new THREE.Vector3();
  const _w = new THREE.Vector3();
  const localOf = (w) => stage.worldToLocal(_l.copy(w));
  const reach = () => 0.065 + 0.42 * stage.scale.x;

  function activeHandles() {
    const out = [["base", baseBox]];
    if (S.mode === "2d") {
      out.push(["o2", hO], ["e1", hE1], ["e2", hE2]);
    } else if (S.preset === "chirality") {
      out.push(["o3", h3O], ["e3", h3E3]);
    } else if (S.preset === "tenda" && S.tendaView === "col") {
      out.push(["ta2", hTendaA2]);
    } else if (S.preset === "eigen") {
      out.push(["ev", hEigenV]);
    }
    return out;
  }

  function nearest(p) {
    let best = null;
    let bd = reach();
    for (const [id, o] of activeHandles()) {
      const d = o.getWorldPosition(_w).distanceTo(p);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  function applyHandleLocal(id, loc, src) {
    // loc è in coordinate Three.js del palco: x_math = loc.x, y_math = -loc.z, z_math = loc.y
    const mx = loc.x;
    const my = -loc.z;
    const mz = loc.y;
    if (id === "o2") {
      const nx = clamp(Math.round(mx * 20) / 20, -2, 2);
      const ny = clamp(Math.round(my * 20) / 20, -2, 2);
      if (src && (Math.round(S.ox) !== Math.round(nx) || Math.round(S.oy) !== Math.round(ny))) buzz(src, 0.2, 10);
      S.ox = nx;
      S.oy = ny;
    } else if (id === "e1" || id === "e2") {
      const f = buildFrame2D(S);
      const e1 = id === "e1" ? [mx - S.ox, my - S.oy] : f.e1;
      const e2 = id === "e2" ? [mx - S.ox, my - S.oy] : f.e2;
      const p = paramsFromBasis2D(e1, e2);
      S.theta = clamp(Math.round(p.theta), -180, 180);
      S.sx = clamp(Math.round(p.sx * 20) / 20, 0.4, 2.2);
      S.sy = clamp(Math.round(p.sy * 20) / 20, 0.4, 2.2);
      S.shear = clamp(Math.round(p.shear * 20) / 20, -1.2, 1.2);
    } else if (id === "o3") {
      S.ox = clamp(Math.round(mx * 20) / 20, -1.5, 1.5);
    } else if (id === "e3") {
      const prevZ = S.ez;
      S.ez = clamp(Math.round(mz * 20) / 20, -1.8, 1.8);
      if (src && prevZ * S.ez <= 0 && prevZ !== S.ez) buzz(src, 0.65, 35);
    } else if (id === "ta2") {
      S.alpha = clamp(Math.round(mz * 20) / 20, -1.2, 1.2);
    } else if (id === "ev") {
      const ang = anglesFromDir([mx, my, mz]);
      S.phi = clamp(Math.round(ang.phi), -180, 180);
      S.psi = clamp(Math.round(ang.psi), -85, 85);
    }
    update();
    save();
  }

  function nudgeMainParam(v, dt) {
    S.playing = false;
    if (S.preset === "parabola" || S.preset === "sine") S.ox = clamp(S.ox + v * 1.4 * dt, -2, 2);
    else if (S.preset === "conic") S.theta = clamp(S.theta + v * 75 * dt, -180, 180);
    else if (S.preset === "cramer") S.shear = clamp(S.shear + v * 1.1 * dt, -1.2, 1.2);
    else if (S.preset === "chirality") S.ez = clamp(S.ez + v * 1.6 * dt, -1.8, 1.8);
    else if (S.preset === "tenda") S.alpha = clamp(S.alpha + v * 1.2 * dt, -1.2, 1.2);
    else if (S.preset === "eigen") S.phi = clamp(S.phi + v * 90 * dt, -180, 180);
    update();
  }

  xr = new XRApp(THREE, {
    renderer,
    scene,
    camera,
    kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win,
    stage,
    here: "frame-lab-xr",
    menu: {
      focal: {
        label: () => t(S.playing ? "pause" : "play"),
        icon: () => (S.playing ? "pause" : "play"),
        run: () => {
          ACT.play();
          return S.playing ? "on" : "off";
        },
      },
      reset: () => {
        const snap = { ...S, eigenFound: [...S.eigenFound] };
        ACT.reset();
        return () => {
          Object.assign(S, snap);
          update();
        };
      },
      param: (v, dt) => nudgeMainParam(v, dt),
      preset: (d) => cyclePreset(d),
    },
    place: (f) => {
      stage.rotation.set(0, f.th, 0);
      stage.scale.setScalar(S0);
      stage.position.copy(f.pos).addScaledVector(f.d, 0.58);
      stage.position.y = f.hy - 0.42;
    },
    start: (mode) => {
      ui.xr = "immersive-" + mode;
      applyPalette("dark");
    },
    end: () => {
      ui.xr = null;
      applyPalette(isDark() ? "dark" : "light");
      stage.rotation.set(0, 0, 0);
      stage.scale.setScalar(S0);
      stage.position.set(0, 0.92, -0.58);
      camPlace();
      resize();
      update();
    },
    grab: (s) => {
      const id = nearest(s.pos);
      if (id && id !== "base") S.playing = false;
      return id;
    },
    move: (s) => {
      if (s.eng && s.eng !== "base" && s.eng !== "panel") {
        applyHandleLocal(s.eng, localOf(s.pos), s);
      }
    },
    near: (p) => nearest(p),
    after: (near) => {
      hO.scale.setScalar(near.o2 ? 0.22 : 0.16);
      hE1.scale.setScalar(near.e1 ? 0.21 : 0.15);
      hE2.scale.setScalar(near.e2 ? 0.21 : 0.15);
      h3O.scale.setScalar(near.o3 ? 0.22 : 0.16);
      h3E3.scale.setScalar(near.e3 ? 0.25 : 0.19);
      hTendaA2.scale.setScalar(near.ta2 ? 0.24 : 0.18);
      hEigenV.scale.setScalar(near.ev ? 0.25 : 0.19);
      baseBox.scale.setScalar(near.base ? 1.16 : 1.0);
    },
    sync: {
      sig: () => [S.mode, S.preset, S.ox.toFixed(3), S.oy.toFixed(3), S.oz.toFixed(3), S.theta.toFixed(3), S.sx.toFixed(3), S.sy.toFixed(3), S.shear.toFixed(3),
        S.yaw.toFixed(2), S.tilt.toFixed(2), S.ez.toFixed(3), S.tendaMode, S.alpha.toFixed(2), S.b3.toFixed(3), S.tendaView, S.phi.toFixed(2), S.psi.toFixed(2),
        S.eigenHint, S.eigenFound.join(""), S.predict, S.revealed, S.playing].join("|"),
      get: () => Object.assign({}, S, { eigenFound: S.eigenFound.slice() }),
      apply: (st) => {
        const modeDiff = st.mode && st.mode !== S.mode;
        Object.assign(S, st);
        if (Array.isArray(st.eigenFound)) S.eigenFound = st.eigenFound.slice();
        if (modeDiff) setCameraForMode(S.mode);
        update();
      },
      placeCamera: () => camPlace(),
    },
  });

  // ============================================================================
  // PALETTE E TEMA
  // ============================================================================
  function applyPalette(name) {
    palName = name;
    C = PAL[name];
    scene.background = ui.xr === "immersive-ar" ? null : new THREE.Color(C.scene);
    D.repaint();
    for (const m of lineMats) if (C[m.userData.role]) m.color.set(C[m.userData.role]);
    winPal.C = C;
    winPal.name = name;
    win.paint();
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => {
    if (!ui.xr) applyPalette(dark ? "dark" : "light");
  });

  // ============================================================================
  // INTERAZIONE DA SCHERMO (orbita + trascinamento diretto 3D delle maniglie)
  // ============================================================================
  const cam = { yaw: 0.12, pitch: 0.96, dist: 1.16 };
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
  }
  new ResizeObserver(() => resize()).observe(view);

  const cv = $("cv");
  const drag = { mode: null, x: 0, y: 0, plane: new THREE.Plane() };
  const _ndc = new THREE.Vector2();
  const _rc = new THREE.Raycaster();
  const _hit = new THREE.Vector3();

  function pointerRay(e) {
    const r = cv.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _rc.setFromCamera(_ndc, camera);
    return _rc.ray;
  }

  function pickScreenHandle(e) {
    const r = cv.getBoundingClientRect();
    let best = null;
    let bd = 38;
    for (const [id, o] of activeHandles()) {
      if (id === "base") continue;
      const wp = o.getWorldPosition(_w).project(camera);
      const sx = ((wp.x + 1) / 2) * r.width + r.left;
      const sy = ((1 - wp.y) / 2) * r.height + r.top;
      const d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (d < bd) {
        bd = d;
        best = { id, obj: o };
      }
    }
    return best;
  }

  function hideHint() {
    if (ui.hintHidden) return;
    ui.hintHidden = true;
    const h = $("stageHint");
    if (h) h.classList.add("away");
  }

  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId);
    drag.x = e.clientX;
    drag.y = e.clientY;
    const picked = pickScreenHandle(e);
    if (picked) {
      drag.mode = picked.id;
      S.playing = false;
      hideHint();
      if (picked.id === "o2" || picked.id === "e1" || picked.id === "e2" || picked.id === "o3") {
        // Piano del tavolo in coordinate mondo
        const p0 = stage.localToWorld(new THREE.Vector3(0, 0.055, 0));
        drag.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), p0);
      } else {
        // Piano frontale verso la camera passante per la maniglia 3D
        const n = camera.getWorldDirection(new THREE.Vector3()).negate();
        drag.plane.setFromNormalAndCoplanarPoint(n, picked.obj.getWorldPosition(new THREE.Vector3()));
      }
      syncDom();
    } else {
      drag.mode = "orbit";
    }
    cv.classList.add("held");
  });

  cv.addEventListener("pointermove", (e) => {
    if (!drag.mode) return;
    if (drag.mode === "orbit") {
      cam.yaw -= (e.clientX - drag.x) * 0.008;
      cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.006, -1.2, 1.48);
      camPlace();
    } else {
      const ray = pointerRay(e);
      if (ray.intersectPlane(drag.plane, _hit)) {
        applyHandleLocal(drag.mode, stage.worldToLocal(_hit.clone()), null);
      }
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
      cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.55, 3.6);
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
      e.preventDefault();
      ACT.reset();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      nudgeMainParam(e.key === "ArrowRight" ? 1 : -1, 0.12);
    }
  });

  // ============================================================================
  // COLLEGAMENTO DOM (pagina 2D)
  // ============================================================================
  $("playBtn").addEventListener("click", ACT.play);
  $("resetBtn").addEventListener("click", ACT.reset);
  $("mode2dBtn").addEventListener("click", ACT.mode2d);
  $("mode3dBtn").addEventListener("click", ACT.mode3d);
  $("canonBtn").addEventListener("click", ACT.canonical);
  $("flipE3Btn").addEventListener("click", ACT.flipE3);
  $("tendaColBtn").addEventListener("click", ACT.tendaCol);
  $("tendaRowBtn").addEventListener("click", ACT.tendaRow);
  $("rank3Btn").addEventListener("click", ACT.rank3);
  $("rank2Btn").addEventListener("click", ACT.rank2);
  $("tendaBtn").addEventListener("click", ACT.tenda);
  $("rank1Btn").addEventListener("click", ACT.rank1);
  $("eigenClearBtn").addEventListener("click", ACT.eigenClear);
  $("tgEigenHint").addEventListener("click", ACT.eigenHint);
  $("tgPredict").addEventListener("click", ACT.togglePredict);
  $("revealBtn").addEventListener("click", ACT.reveal);
  $("revealBtn2").addEventListener("click", ACT.reveal);

  const psel = $("presetSel");
  function fillPresets() {
    const list = PRESETS.filter((p) => p.dim === S.mode);
    psel.innerHTML = list.map((p) => `<option value="${p.id}">${t("pr." + p.id)}</option>`).join("");
    psel.value = S.preset;
  }
  psel.addEventListener("change", () => loadPreset(psel.value));

  // Slider 2D e 3D
  const bindSl = (id, fn) =>
    $(id).addEventListener("input", (e) => {
      S.playing = false;
      fn(parseFloat(e.target.value));
      update();
      save();
    });
  bindSl("oxIn", (v) => (S.ox = v));
  bindSl("oyIn", (v) => (S.oy = v));
  bindSl("thIn", (v) => (S.theta = v));
  bindSl("sxIn", (v) => (S.sx = v));
  bindSl("syIn", (v) => (S.sy = v));
  bindSl("shIn", (v) => (S.shear = v));
  bindSl("ezIn", (v) => (S.ez = v));
  bindSl("tiltIn", (v) => (S.tilt = v));
  bindSl("yawIn", (v) => (S.yaw = v));
  bindSl("ox3In", (v) => (S.ox = v));
  bindSl("alphaIn", (v) => (S.alpha = v));
  bindSl("b3In", (v) => (S.b3 = v));
  bindSl("phiIn", (v) => (S.phi = v));
  bindSl("psiIn", (v) => (S.psi = v));

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderRows(rows, eqFirst) {
    let html = "";
    rows.forEach(([k, v], idx) => {
      if (idx === 0 && eqFirst) {
        html += `<div class="inv-eq">${esc(v)}</div>`;
      } else if (!k) {
        html += `<div class="inv-row"><span>${esc(v)}</span></div>`;
      } else {
        html += `<div class="inv-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
      }
    });
    return html;
  }

  function syncDom() {
    if (ui.xr) return; // nel visore la pagina è nascosta
    const sum = buildSummary();

    // Pulsanti toolbar
    $("playLbl").textContent = t(S.playing ? "pause" : "play");
    $("playIcon").innerHTML = kit.icon(S.playing ? "pause" : "play");

    // Modalità 2D / 3D
    const is2d = S.mode === "2d";
    $("mode2dBtn").classList.toggle("on", is2d);
    $("mode2dBtn").setAttribute("aria-pressed", String(is2d));
    $("mode3dBtn").classList.toggle("on", !is2d);
    $("mode3dBtn").setAttribute("aria-pressed", String(!is2d));
    psel.value = S.preset;
    $("question").textContent = t("pq." + S.preset);

    // Azioni contestuali su Scena
    $("actConic").hidden = S.preset !== "conic";
    $("actChirality").hidden = S.preset !== "chirality";
    $("actTenda").hidden = S.preset !== "tenda";
    $("actEigen").hidden = S.preset !== "eigen";

    if (S.preset === "conic" && computed.res) {
      const cb = $("canonBadge");
      cb.textContent = computed.res.canonical ? t("inv.canonYes") : t("inv.canonNo");
      cb.className = "status-pill" + (computed.res.canonical ? " ok" : "");
    }
    if (S.preset === "tenda") {
      $("tendaColBtn").classList.toggle("on", S.tendaView === "col");
      $("tendaColBtn").setAttribute("aria-pressed", String(S.tendaView === "col"));
      $("tendaRowBtn").classList.toggle("on", S.tendaView === "row");
      $("tendaRowBtn").setAttribute("aria-pressed", String(S.tendaView === "row"));
      $("rank3Btn").classList.toggle("on", S.tendaMode === "rank3");
      $("rank2Btn").classList.toggle("on", S.tendaMode === "rank2");
      $("tendaBtn").classList.toggle("on", S.tendaMode === "tenda");
      $("rank1Btn").classList.toggle("on", S.tendaMode === "rank1");
    }
    if (S.preset === "eigen") {
      const foundN = S.eigenFound.filter(Boolean).length;
      const ec = $("eigenCount");
      ec.textContent = t("act.eigenFound", { n: foundN });
      ec.className = "status-pill" + (foundN === 3 ? " ok" : "");
      $("tgEigenHint").setAttribute("aria-pressed", String(S.eigenHint));
    }

    // Prevedi → Rivela
    $("tgPredict").setAttribute("aria-pressed", String(S.predict));
    const revBtn = $("revealBtn");
    revBtn.hidden = !S.predict;
    revBtn.textContent = t(S.revealed ? "btn.hide" : "btn.reveal");

    // Scheda Gabbia: gruppi visibili e valori slider
    $("ctrl2d").hidden = !is2d;
    $("ctrlChirality").hidden = S.preset !== "chirality";
    $("ctrlTenda").hidden = S.preset !== "tenda";
    $("ctrlEigen").hidden = S.preset !== "eigen";

    $("oxIn").value = S.ox; $("oxOut").textContent = fmt(S.ox, 2);
    $("oyIn").value = S.oy; $("oyOut").textContent = fmt(S.oy, 2);
    $("thIn").value = S.theta; $("thOut").textContent = fmt(S.theta, 0) + "°";
    $("sxIn").value = S.sx; $("sxOut").textContent = fmt(S.sx, 2);
    $("syIn").value = S.sy; $("syOut").textContent = fmt(S.sy, 2);
    $("shIn").value = S.shear; $("shOut").textContent = fmt(S.shear, 2);
    $("ezIn").value = S.ez; $("ezOut").textContent = fmt(S.ez, 2);
    $("tiltIn").value = S.tilt; $("tiltOut").textContent = fmt(S.tilt, 2);
    $("yawIn").value = S.yaw; $("yawOut").textContent = fmt(S.yaw, 0) + "°";
    $("ox3In").value = S.ox; $("ox3Out").textContent = fmt(S.ox, 2);
    $("alphaIn").value = S.alpha; $("alphaOut").textContent = fmt(S.alpha, 2);
    $("b3In").value = S.b3; $("b3Out").textContent = fmt(S.b3, 2);
    $("phiIn").value = S.phi; $("phiOut").textContent = fmt(S.phi, 0) + "°";
    $("psiIn").value = S.psi; $("psiOut").textContent = fmt(S.psi, 0) + "°";

    // Readout in sovraimpressione sullo stage
    const eqCls =
      sum.badge && sum.badge.tone === "ok"
        ? "ro-eq locked"
        : sum.badge && sum.badge.tone === "neg"
        ? "ro-eq neg"
        : "ro-eq";
    $("readout").innerHTML = sum.masked
      ? `<span class="ro-eq">${esc(t("predict.short"))}</span><span>${esc(t("p.preset"))}</span><b>${esc(t("pr." + S.preset))}</b>`
      : `<span class="${eqCls}">${esc(sum.mainEq)}</span><span>${esc(t("inv.stays"))}</span><b>${esc(sum.st[0] ? sum.st[0][1] : "")}</b>`;

    // Scheda Invarianti (Cambia vs Invariante)
    const chBody = $("changesBody");
    const veil = $("predictVeil");
    chBody.hidden = sum.masked;
    veil.hidden = !sum.masked;
    if (!sum.masked) {
      let html = renderRows(sum.ch, S.mode === "2d");
      if (sum.badge) {
        html += `<span class="inv-badge ${sum.badge.tone}">${esc(sum.badge.text)}</span>`;
      }
      chBody.innerHTML = html;
    }
    $("staysBody").innerHTML = renderRows(sum.st, S.mode === "2d");
  }

  onLang(() => {
    fillPresets();
    syncDom();
    xr.syncButtons();
    win.invalidate();
  });

  // ============================================================================
  // CICLO DI ANIMAZIONE (Tour fluido della gabbia + input/finestra XR)
  // ============================================================================
  const failed = {};
  function safe(name, fn) {
    try {
      return fn();
    } catch (err) {
      if (!failed[name]) {
        failed[name] = true;
        console.error("Error in " + name + ":", err);
        $("xrnote").textContent = "Error in " + name + ": " + err.message;
      }
      return null;
    }
  }

  function stepTour(dt) {
    S.tourT += dt;
    const t0 = S.tourT;
    if (S.preset === "parabola") {
      S.ox = -1.4 * Math.sin(t0 * 0.9);
      S.oy = 0.5 * Math.sin(t0 * 0.45);
    } else if (S.preset === "sine") {
      S.ox = -1.5 * Math.sin(t0 * 0.8);
      S.sx = 1.0 + 0.55 * Math.sin(t0 * 0.55);
    } else if (S.preset === "conic") {
      S.theta = 45 * Math.sin(t0 * 0.7) + 45;
    } else if (S.preset === "cramer") {
      S.shear = 0.95 * Math.sin(t0 * 0.85);
      S.sy = 0.95 + 0.45 * Math.cos(t0 * 0.6);
    } else if (S.preset === "chirality") {
      S.ez = 1.35 * Math.cos(t0 * 0.85);
      S.tilt = 0.35 * Math.sin(t0 * 0.5);
    } else if (S.preset === "tenda") {
      S.alpha = 0.9 * Math.sin(t0 * 0.75);
      S.b3 = 0.35 + 0.95 * Math.cos(t0 * 0.5);
    } else if (S.preset === "eigen") {
      S.phi = ((S.phi + dt * 38 + 180) % 360) - 180;
      S.psi = 38 * Math.sin(t0 * 0.65);
    }
    update();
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
    if (S.playing && !xr.spectating) stepTour(dt);
    if (presenting) safe("window", () => win.frame(now, frameN));
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ============================================================================
  // AVVIO
  // ============================================================================
  const init = readQuery(location.hash) || readQuery("#" + (store.get("state") || ""));
  if (init) {
    Object.assign(S, init);
    S.mode = presetDim(S.preset);
  }
  fillPresets();
  applyPalette(palName);
  setCameraForMode(S.mode);
  update();
  resize();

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
    loadPreset,
    D,
  };

  return {
    reset: () => {
      store.remove("state");
      S.predict = false;
      S.revealed = false;
      S.eigenFound = [false, false, false];
      loadPreset("parabola", false);
    },
    share,
    url: shareUrl,
  };
}
