// Corridor Lab XR · app.js
// Scena Three.js, finestra flottante XR, mappa di strategia 2D (ε, δ) e interazione su schermo e visore.
// La matematica pura è in js/limit.js; shell XR, finestra e disegno 3D vengono da ../../kit/xr/.
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { XRDraw } from "../../kit/xr/draw.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import {
  PRESETS,
  EPS_MIN,
  EPS_MAX,
  DELTA_MIN,
  MAX_DELTA,
  getPreset,
  trueLimitOf,
  evaluateCorridor,
  sampleCurveSegments,
  buildSkolemWedge,
  nextChallengeEps,
} from "./limit.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, niceTicks, store } = kit;
  const sound = kit.sound || (() => {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- geometria del palco da tavolo (~0,60 m × 0,44 m × 0,36 m) ----------
  const WH = 1.25; // semilarghezza del piano grafico in unità del palco (2,5 × 0,24 = 0,60 m)
  const HH = 0.92; // semialtezza del piano grafico (1,84 × 0,24 = 0,44 m)
  const DZ = 1.5; // profondità del cuneo di Skolem dietro lungo −z (1,5 × 0,24 = 0,36 m)
  const S0 = 0.24; // metri per unità del palco
  const BASE = [WH + 0.24, -HH - 0.08, 0.14]; // cubo-base in basso a destra davanti

  // ---------- palette (token del laboratorio + ruoli 3D ad alto contrasto) ----------
  const PAL = {
    light: {
      scene: "#2CA58D",
      bg: "#2CA58D",
      card: "#F2FBF9",
      ink: "#052620",
      muted: "#3A625B",
      accent: "#C43B1B",
      onaccent: "#FFFFFF",
      tile2: "#FFD23F",
      curve: "#0A3A52",
      ok: "#0E8A58",
      okBand: "#18B878",
      fail: "#C43B1B",
      corridor: "#1A759F",
      grid: "#0D5245",
      wedge: "#149C6E",
      base: "#3A625B",
    },
    dark: {
      scene: "#0B3A31",
      bg: "#0B4D40",
      card: "#0E2E28",
      ink: "#E6FAF6",
      muted: "#91BDB4",
      accent: "#FF886B",
      onaccent: "#071E1A",
      tile2: "#E9B92A",
      curve: "#C6EBF7",
      ok: "#3DDC97",
      okBand: "#3DDC97",
      fail: "#FF6B52",
      corridor: "#6FD3F0",
      grid: "#2C7366",
      wedge: "#2AD18D",
      base: "#91BDB4",
    },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato dell'esperimento ----------
  const S = {
    preset: "linear",
    x0: 1,
    L: 1,
    eps: 0.6,
    delta: 0.45,
    holeVal: 0.5,
    zoom: 1,
    reveal: true,
    showWedge: true,
    showHole: true,
    playing: false,
  };
  const ui = { xr: null, hintGone: false };
  let xr = null;
  let evalRes = null;
  let wedgeData = [];
  let prevOk = null;
  const trail = []; // cronologia delle coppie (ε, δ, ok) provate sullo stesso preset

  const preset = () => getPreset(S.preset);
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);

  // centro verticale della vista: ancorato al limite vero (o defaultL) così trascinare L muove la fascia rispetto alla curva
  function viewCenterY() {
    const p = preset();
    const lim = trueLimitOf(p, S.x0);
    return lim !== null && Number.isFinite(lim) ? lim : p.defaultL;
  }
  const spanX = () => 2.0 / S.zoom;
  const spanY = () => 1.6 / S.zoom;
  const mx = (x) => ((x - S.x0) / spanX()) * WH;
  const my = (y) => ((y - viewCenterY()) / spanY()) * HH;
  const mz = (eps) => -(clamp(eps, 0, EPS_MAX) / EPS_MAX) * DZ;
  const yOfMY = (Y) => viewCenterY() + (Y / HH) * spanY();
  const lBounds = () => {
    const cy = viewCenterY();
    return [+(cy - 1.6).toFixed(2), +(cy + 1.6).toFixed(2)];
  };

  function recordTrail(eps, delta, ok) {
    const last = trail[trail.length - 1];
    if (last && Math.hypot(last.eps - eps, last.delta - delta) < 0.04) return;
    trail.push({ eps, delta, ok });
    if (trail.length > 48) trail.shift();
  }

  // ---------- THREE ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.02, 60);
  scene.add(camera);

  const stage = new THREE.Group();
  stage.userData.grab = { scalable: true, min: 0.1, max: 0.85 };
  stage.scale.setScalar(S0);
  stage.position.set(0, 1.0, -0.6);
  scene.add(stage);

  const D = new XRDraw(THREE, { palette: () => C });

  // ---------- cornice del palco, griglia e assi ----------
  const backPlane = new THREE.Mesh(
    new THREE.PlaneBufferGeometry(2 * WH, 2 * HH),
    D.mat("card", { transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
  );
  backPlane.position.z = -0.012;
  backPlane.renderOrder = 0;
  stage.add(backPlane);

  const frameSegs = D.segs(4, "ink", stage);
  frameSegs.set(0, new THREE.Vector3(-WH, -HH, 0), new THREE.Vector3(WH, -HH, 0), 0.014);
  frameSegs.set(1, new THREE.Vector3(WH, -HH, 0), new THREE.Vector3(WH, HH, 0), 0.014);
  frameSegs.set(2, new THREE.Vector3(WH, HH, 0), new THREE.Vector3(-WH, HH, 0), 0.014);
  frameSegs.set(3, new THREE.Vector3(-WH, HH, 0), new THREE.Vector3(-WH, -HH, 0), 0.014);
  frameSegs.end(4);

  const gridMat = new THREE.LineBasicMaterial({ color: C.grid, transparent: true, opacity: 0.25 });
  const gridLines = new THREE.LineSegments(new THREE.BufferGeometry(), gridMat);
  gridLines.position.z = -0.004;
  stage.add(gridLines);

  const axisSegs = D.segs(4, "ink", stage, { transparent: true, opacity: 0.65 });
  const centerDashMat = new THREE.LineDashedMaterial({ color: C.muted, dashSize: 0.05, gapSize: 0.04 });
  const centerX0Line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -HH, 0.002), new THREE.Vector3(0, HH, 0.002)]),
    centerDashMat
  );
  centerX0Line.computeLineDistances();
  stage.add(centerX0Line);

  const centerLLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-WH, 0, 0.004), new THREE.Vector3(WH, 0, 0.004)]),
    centerDashMat
  );
  centerLLine.computeLineDistances();
  stage.add(centerLLine);

  // etichette principali sul palco
  const lblX0 = D.label("x₀", { size: 0.16, role: "ink", px: 48, parent: stage });
  const lblL = D.label("L", { size: 0.16, role: "accent", px: 48, parent: stage });
  const lblEps = D.label("ε", { size: 0.16, role: "ok", px: 48, parent: stage });
  const lblDelta = D.label("δ", { size: 0.16, role: "corridor", px: 48, parent: stage });
  const lblEpsAxis = D.label("ε →", { size: 0.16, role: "muted", px: 46, parent: stage });
  lblEpsAxis.at(new THREE.Vector3(WH + 0.14, -HH, -DZ * 0.55));

  // ---------- fascia orizzontale ε e corridoio verticale δ ----------
  const epsBandMat = D.mat("okBand", { transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  const epsBandMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), epsBandMat);
  epsBandMesh.position.z = 0.003;
  epsBandMesh.renderOrder = 2;
  stage.add(epsBandMesh);

  const epsRailsMat = D.mat("ok");
  const epsRails = D.segs(2, epsRailsMat, stage);

  const deltaCorMat = D.mat("corridor", { transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
  const deltaCorMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), deltaCorMat);
  deltaCorMesh.position.z = 0.006;
  deltaCorMesh.renderOrder = 3;
  stage.add(deltaCorMesh);

  const deltaWallsMat = D.mat("ok");
  const deltaWalls = D.segs(2, deltaWallsMat, stage);

  // ---------- curva y = f(x) in 3 ruoli: fuori corridoio, dentro OK, dentro FUGA ----------
  const curveOut = D.segs(700, "curve", stage);
  const curveOk = D.segs(700, "ok", stage);
  const curveEsc = D.segs(700, "fail", stage);

  // ---------- buco dell'intorno bucato, salti e punto spostabile f(x0) = c ----------
  const holeRing = new THREE.Mesh(new THREE.TorusBufferGeometry(0.055, 0.016, 10, 24), D.mat("ink"));
  holeRing.position.z = 0.024;
  stage.add(holeRing);
  const holeFill = new THREE.Mesh(new THREE.CircleBufferGeometry(0.044, 20), D.mat("card"));
  holeFill.position.z = 0.022;
  stage.add(holeFill);

  const jumpOpenRing = new THREE.Mesh(new THREE.TorusBufferGeometry(0.05, 0.015, 10, 24), D.mat("curve"));
  jumpOpenRing.position.z = 0.024;
  stage.add(jumpOpenRing);
  const jumpClosedDot = D.dot("curve", 0.052, stage);
  jumpClosedDot.position.z = 0.024;

  // maniglia del punto isolato f(x0) = c (solo preset "removable")
  const holeDotGroup = new THREE.Group();
  const holeDotCore = new THREE.Mesh(new THREE.SphereBufferGeometry(0.068, 16, 12), D.mat("fail"));
  const holeDotOut = new THREE.Mesh(new THREE.SphereBufferGeometry(0.082, 16, 12), D.mat("ink", { side: THREE.BackSide }));
  holeDotGroup.add(holeDotCore, holeDotOut);
  holeDotGroup.position.z = 0.032;
  stage.add(holeDotGroup);
  const holeStem = D.segs(1, "fail", stage, { transparent: true, opacity: 0.5 });

  // ---------- marcatori di fuga (sfere cremisi pulsanti) ----------
  const escapeDots = [];
  const escGeo = new THREE.SphereBufferGeometry(0.052, 14, 10);
  const escOutGeo = new THREE.SphereBufferGeometry(0.065, 14, 10);
  const escMat = D.mat("fail");
  const escOutMat = D.mat("ink", { side: THREE.BackSide });
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(escGeo, escMat), new THREE.Mesh(escOutGeo, escOutMat));
    g.visible = false;
    stage.add(g);
    escapeDots.push(g);
  }

  // ---------- maniglie 3D trascinabili (singola parete destra δ simmetrica, bordo ε, limite L, cubo-base) ----------
  function makeHandle(role, w, h, d) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxBufferGeometry(w, h, d), D.mat(role)));
    const o = new THREE.Mesh(new THREE.BoxBufferGeometry(w, h, d), D.mat("ink", { side: THREE.BackSide }));
    o.scale.set(1.16, 1.16, 1.16);
    g.add(o);
    stage.add(g);
    return g;
  }
  // Maniglia destra simmetrica del corridoio δ (una sola maniglia evita collisioni tra due mani sotto 6 cm!)
  const deltaHandle = makeHandle("tile2", 0.11, 0.2, 0.09);
  // Maniglia del bordo superiore della fascia ε (sul margine destro)
  const epsHandle = makeHandle("ok", 0.13, 0.1, 0.09);
  // Maniglia del limite candidato L (sul margine sinistro)
  const lHandle = makeHandle("accent", 0.12, 0.12, 0.09);
  // Cubo-base per spostare e scalare l'intero palco in XR
  const baseBox = makeHandle("base", 0.14, 0.14, 0.14);
  baseBox.position.set(...BASE);

  // ---------- cuneo di Skolem 3D estruso dietro lungo −z ----------
  const wedgeGroup = new THREE.Group();
  stage.add(wedgeGroup);

  // cornice di profondità del volume 3D lungo −z
  const depthBoxMat = new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.25 });
  const depthBoxLines = new THREE.LineSegments(new THREE.BufferGeometry(), depthBoxMat);
  {
    const b = [];
    for (const [x, y] of [[-WH, -HH], [WH, -HH], [WH, HH], [-WH, HH]]) b.push(x, y, 0, x, y, -DZ);
    b.push(-WH, -HH, -DZ, WH, -HH, -DZ, WH, -HH, -DZ, WH, HH, -DZ, WH, HH, -DZ, -WH, HH, -DZ, -WH, HH, -DZ, -WH, -HH, -DZ);
    depthBoxLines.geometry.setAttribute("position", new THREE.Float32BufferAttribute(b, 3));
  }
  wedgeGroup.add(depthBoxLines);

  // superficie traslucida dell'imbuto δ_max(ε)
  const wedgeSurfMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wedgeMesh = new THREE.Mesh(new THREE.BufferGeometry(), wedgeSurfMat);
  wedgeMesh.renderOrder = 1;
  wedgeMesh.frustumCulled = false;
  wedgeGroup.add(wedgeMesh);

  // spigoli e costole dell'imbuto
  const wedgeEdges = D.segs(420, "ok", wedgeGroup);

  // muro verticale solido d'impossibilità a ε = wallEps
  const wallGroup = new THREE.Group();
  wedgeGroup.add(wallGroup);
  const wallMat = D.mat("fail", { transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
  const wallPlane = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), wallMat);
  wallPlane.renderOrder = 3;
  wallGroup.add(wallPlane);
  const wallForbiddenMat = D.mat("fail", { transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false });
  const wallForbiddenBox = new THREE.Mesh(new THREE.BoxBufferGeometry(1, 1, 1), wallForbiddenMat);
  wallForbiddenBox.renderOrder = 2;
  wallGroup.add(wallForbiddenBox);
  const wallBorder = D.segs(4, "fail", wallGroup);
  const wallLabel = D.label("", { size: 0.15, role: "fail", px: 44, w: 320, h: 96, parent: wallGroup });

  // fetta live della coppia attuale (ε, δ) nel volume 3D
  const liveSliceMat = D.mat("ok", { transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  const liveSliceFill = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), liveSliceMat);
  liveSliceFill.renderOrder = 4;
  wedgeGroup.add(liveSliceFill);
  const liveSliceEdgeMat = D.mat("ok");
  const liveSliceEdge = D.segs(4, liveSliceEdgeMat, wedgeGroup);

  // scia 3D delle coppie provate (visibile soprattutto in modalità Prevedi)
  const trailSegsOk = D.segs(200, "ok", wedgeGroup, { transparent: true, opacity: 0.5 });
  const trailSegsFail = D.segs(200, "fail", wedgeGroup, { transparent: true, opacity: 0.5 });

  // ---------- costruzione della geometria 3D ----------
  function buildGridAndAxes() {
    const sx = spanX(), sy = spanY(), cy = viewCenterY();
    const xMin = S.x0 - sx, xMax = S.x0 + sx;
    const yMin = cy - sy, yMax = cy + sy;
    const tx = niceTicks(xMin, xMax, 6), ty = niceTicks(yMin, yMax, 5);
    const g = [];
    for (const v of tx) {
      const X = mx(v);
      if (Math.abs(X) <= WH + 1e-4) g.push(X, -HH, 0, X, HH, 0);
    }
    for (const v of ty) {
      const Y = my(v);
      if (Math.abs(Y) <= HH + 1e-4) g.push(-WH, Y, 0, WH, Y, 0);
    }
    gridLines.geometry.dispose();
    gridLines.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(g, 3));

    // assi x = 0 e y = 0 quando cadono dentro la finestra
    let an = 0;
    const y0 = my(0), x0p = mx(0);
    if (Math.abs(y0) <= HH) axisSegs.set(an++, new THREE.Vector3(-WH, y0, 0.001), new THREE.Vector3(WH, y0, 0.001), 0.009);
    if (Math.abs(x0p) <= WH) axisSegs.set(an++, new THREE.Vector3(x0p, -HH, 0.001), new THREE.Vector3(x0p, HH, 0.001), 0.009);
    axisSegs.end(an);
  }

  function buildCurve3D() {
    const p = preset();
    const sx = spanX(), sy = spanY(), cy = viewCenterY();
    const xMin = S.x0 - sx, xMax = S.x0 + sx;
    const yClip = Math.max(Math.abs(cy) + sy * 1.4, 8);
    const segs = sampleCurveSegments(p, S.x0, S.L, S.eps, S.delta, S.holeVal, xMin, xMax, 320, yClip);

    const fillBucket = (mesh, lines, radius, zOff) => {
      let n = 0;
      const pts = [];
      for (const poly of lines) {
        pts.length = 0;
        for (const pt of poly) {
          const X = mx(pt.x), Y = my(pt.y);
          if (Math.abs(X) > WH * 1.01 || Math.abs(Y) > HH * 1.01) {
            if (pts.length >= 2) n = mesh.line(n, pts, radius);
            pts.length = 0;
            continue;
          }
          pts.push(new THREE.Vector3(X, Y, zOff));
        }
        if (pts.length >= 2) n = mesh.line(n, pts, radius);
      }
      mesh.end(n);
    };

    fillBucket(curveOut, segs.outsideCorridor, 0.014, 0.013);
    fillBucket(curveOk, segs.insideOk, 0.02, 0.016);
    fillBucket(curveEsc, segs.insideEscape, 0.024, 0.019);
  }

  function buildWedge3D() {
    const p = preset();
    wedgeData = buildSkolemWedge(p, S.x0, S.L, S.holeVal, EPS_MIN, EPS_MAX, 64);

    wedgeGroup.visible = S.showWedge;
    if (!S.showWedge) return;

    const showTruth = S.reveal;
    wedgeMesh.visible = showTruth;
    wedgeEdges.visible = showTruth;

    const sx = spanX();
    const wx = (d) => clamp((d / sx) * WH, 0, WH);
    const yLo = (e) => clamp(my(S.L - e), -HH, HH);
    const yHi = (e) => clamp(my(S.L + e), -HH, HH);

    // 1. Imbuto di Skolem 3D (facce laterali, superiore e inferiore + costole)
    const pos = [];
    const col = [];
    const baseCol = new THREE.Color(C.wedge);
    const pushTri = (a, b, c, shade) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      const r = baseCol.r * shade, g = baseCol.g * shade, bl = baseCol.b * shade;
      col.push(r, g, bl, r, g, bl, r, g, bl);
    };
    const pushQuad = (a, b, c, d, shade) => {
      pushTri(a, b, c, shade);
      pushTri(a, c, d, shade);
    };

    let en = 0;
    const edgeR = 0.008;
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

    for (let i = 0; i < wedgeData.length - 1; i++) {
      const a = wedgeData[i], b = wedgeData[i + 1];
      if (a.blocked || b.blocked) continue;
      const w0 = wx(a.deltaMax), w1 = wx(b.deltaMax);
      const lo0 = yLo(a.eps), hi0 = yHi(a.eps);
      const lo1 = yLo(b.eps), hi1 = yHi(b.eps);
      const z0 = mz(a.eps), z1 = mz(b.eps);

      // 4 spigoli di ciascuna sezione (TL, TR, BR, BL)
      const tl0 = [-w0, hi0, z0], tr0 = [w0, hi0, z0], br0 = [w0, lo0, z0], bl0 = [-w0, lo0, z0];
      const tl1 = [-w1, hi1, z1], tr1 = [w1, hi1, z1], br1 = [w1, lo1, z1], bl1 = [-w1, lo1, z1];

      pushQuad(tl0, tr0, tr1, tl1, 1.0); // tetto
      pushQuad(bl0, bl1, br1, br0, 0.72); // pavimento
      pushQuad(tr0, br0, br1, tr1, 0.88); // parete destra
      pushQuad(tl0, tl1, bl1, bl0, 0.82); // parete sinistra

      // spigoli longitudinali
      if (en + 4 < 400) {
        wedgeEdges.set(en++, V3(...tl0), V3(...tl1), edgeR);
        wedgeEdges.set(en++, V3(...tr0), V3(...tr1), edgeR);
        wedgeEdges.set(en++, V3(...br0), V3(...br1), edgeR);
        wedgeEdges.set(en++, V3(...bl0), V3(...bl1), edgeR);
      }
      // anelli trasversali ogni 8 passi per leggere la sezione dell'imbuto
      if (i % 8 === 0 && en + 4 < 400) {
        wedgeEdges.set(en++, V3(...tl0), V3(...tr0), edgeR * 0.85);
        wedgeEdges.set(en++, V3(...tr0), V3(...br0), edgeR * 0.85);
        wedgeEdges.set(en++, V3(...br0), V3(...bl0), edgeR * 0.85);
        wedgeEdges.set(en++, V3(...bl0), V3(...tl0), edgeR * 0.85);
      }
    }
    wedgeEdges.end(en);

    wedgeMesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    wedgeMesh.geometry = g;

    // 2. Muro verticale solido d'impossibilità (quando wallEps > 0)
    const wallEps = evalRes ? evalRes.wallEps : 0;
    const hasWall = showTruth && Number.isFinite(wallEps) && wallEps > 0.005;
    wallGroup.visible = hasWall;
    if (hasWall) {
      const we = Math.min(wallEps, EPS_MAX);
      const zw = mz(we);
      const loW = yLo(we), hiW = yHi(we);
      const hW = Math.max(0.16, hiW - loW);
      const yMid = (loW + hiW) / 2;
      const wW = WH * 1.92;
      wallPlane.scale.set(wW, hW, 1);
      wallPlane.position.set(0, yMid, zw);

      // volume rosso traslucido che chiude la zona proibita tra z = zw e z = 0
      const depth = Math.max(0.02, Math.abs(zw));
      wallForbiddenBox.scale.set(wW * 0.98, hW * 0.96, depth);
      wallForbiddenBox.position.set(0, yMid, zw / 2);

      const hw = wW / 2, hh = hW / 2;
      wallBorder.set(0, V3(-hw, yMid - hh, zw), V3(hw, yMid - hh, zw), 0.014);
      wallBorder.set(1, V3(hw, yMid - hh, zw), V3(hw, yMid + hh, zw), 0.014);
      wallBorder.set(2, V3(hw, yMid + hh, zw), V3(-hw, yMid + hh, zw), 0.014);
      wallBorder.set(3, V3(-hw, yMid + hh, zw), V3(-hw, yMid - hh, zw), 0.014);
      wallBorder.end(4);

      wallLabel.set(t("m.wall", { v: fmtNum(wallEps, 2) })).at(V3(0, Math.min(HH + 0.14, yMid + hh + 0.14), zw));
    }

    // 3. Fetta live della coppia attuale (ε, δ) nel volume 3D
    const zCur = mz(S.eps);
    const wCur = Math.max(0.02, wx(S.delta));
    const loCur = yLo(S.eps), hiCur = yHi(S.eps);
    const hCur = Math.max(0.02, hiCur - loCur);
    const yCurMid = (loCur + hiCur) / 2;
    const ok = evalRes && evalRes.ok;
    const role = ok ? "ok" : "fail";
    liveSliceMat.userData.role = role;
    liveSliceMat.color.set(C[role]);
    liveSliceEdgeMat.userData.role = role;
    liveSliceEdgeMat.color.set(C[role]);

    liveSliceFill.scale.set(2 * wCur, hCur, 1);
    liveSliceFill.position.set(0, yCurMid, zCur);
    liveSliceEdge.set(0, V3(-wCur, loCur, zCur), V3(wCur, loCur, zCur), 0.013);
    liveSliceEdge.set(1, V3(wCur, loCur, zCur), V3(wCur, hiCur, zCur), 0.013);
    liveSliceEdge.set(2, V3(wCur, hiCur, zCur), V3(-wCur, hiCur, zCur), 0.013);
    liveSliceEdge.set(3, V3(-wCur, hiCur, zCur), V3(-wCur, loCur, zCur), 0.013);
    liveSliceEdge.end(4);

    // 4. Scia 3D delle coppie provate (ottima in modalità Prevedi!)
    let nOk = 0, nFail = 0;
    for (const pt of trail) {
      const zt = mz(pt.eps), wt = Math.max(0.015, wx(pt.delta));
      const lot = yLo(pt.eps), hit = yHi(pt.eps);
      const target = pt.ok ? trailSegsOk : trailSegsFail;
      let idx = pt.ok ? nOk : nFail;
      if (idx + 4 <= 200) {
        target.set(idx++, V3(-wt, lot, zt), V3(wt, lot, zt), 0.005);
        target.set(idx++, V3(wt, lot, zt), V3(wt, hit, zt), 0.005);
        target.set(idx++, V3(wt, hit, zt), V3(-wt, hit, zt), 0.005);
        target.set(idx++, V3(-wt, hit, zt), V3(-wt, lot, zt), 0.005);
      }
      if (pt.ok) nOk = idx;
      else nFail = idx;
    }
    trailSegsOk.end(nOk);
    trailSegsFail.end(nFail);
  }

  function updateScene(record = false) {
    const p = preset();
    evalRes = evaluateCorridor(p, S.x0, S.L, S.eps, S.delta, S.holeVal);
    if (record) recordTrail(S.eps, S.delta, evalRes.ok);

    // suono discreto al cambio di stato intrappolata / fuga
    if (prevOk !== null && prevOk !== evalRes.ok) {
      sound(evalRes.ok ? "done" : "off");
    }
    prevOk = evalRes.ok;

    buildGridAndAxes();
    buildCurve3D();

    const ok = evalRes.ok;
    const statusRole = ok ? "ok" : "fail";
    const bandRole = ok ? "okBand" : "fail";

    // fascia ε
    epsBandMat.userData.role = bandRole;
    epsBandMat.color.set(C[bandRole]);
    epsRailsMat.userData.role = statusRole;
    epsRailsMat.color.set(C[statusRole]);

    const yTop = clamp(my(S.L + S.eps), -HH, HH);
    const yBot = clamp(my(S.L - S.eps), -HH, HH);
    const bandH = Math.max(0.004, yTop - yBot);
    epsBandMesh.scale.set(2 * WH, bandH, 1);
    epsBandMesh.position.set(0, (yTop + yBot) / 2, 0.003);

    let rn = 0;
    const rawTop = my(S.L + S.eps), rawBot = my(S.L - S.eps);
    if (Math.abs(rawTop) <= HH + 1e-4) epsRails.set(rn++, new THREE.Vector3(-WH, rawTop, 0.008), new THREE.Vector3(WH, rawTop, 0.008), 0.011);
    if (Math.abs(rawBot) <= HH + 1e-4) epsRails.set(rn++, new THREE.Vector3(-WH, rawBot, 0.008), new THREE.Vector3(WH, rawBot, 0.008), 0.011);
    epsRails.end(rn);

    // linea orizzontale y = L
    const yL = clamp(my(S.L), -HH, HH);
    centerLLine.position.y = yL;
    centerLLine.visible = Math.abs(my(S.L)) <= HH + 0.01;

    // corridoio δ
    deltaCorMat.userData.role = ok ? "corridor" : "fail";
    deltaCorMat.color.set(C[ok ? "corridor" : "fail"]);
    deltaWallsMat.userData.role = statusRole;
    deltaWallsMat.color.set(C[statusRole]);

    const xHalf = clamp((S.delta / spanX()) * WH, 0.008, WH);
    deltaCorMesh.scale.set(2 * xHalf, 2 * HH, 1);
    deltaCorMesh.position.set(0, 0, 0.006);
    deltaWalls.set(0, new THREE.Vector3(-xHalf, -HH, 0.011), new THREE.Vector3(-xHalf, HH, 0.011), 0.013);
    deltaWalls.set(1, new THREE.Vector3(xHalf, -HH, 0.011), new THREE.Vector3(xHalf, HH, 0.011), 0.013);
    deltaWalls.end(2);

    // posizionamento delle maniglie 3D
    deltaHandle.position.set(clamp(xHalf, 0.06, WH), -HH - 0.06, 0.045);
    epsHandle.position.set(WH + 0.09, clamp(rawTop, -HH, HH), 0.045);
    lHandle.position.set(-WH - 0.09, yL, 0.045);

    // etichette sul palco
    lblX0.set(`x₀=${fmtNum(S.x0, 2)}`).at(new THREE.Vector3(0, -HH - 0.17, 0.02));
    lblL.set(`L=${fmtNum(S.L, 2)}`).at(new THREE.Vector3(-WH - 0.25, yL, 0.02));
    lblEps.set(`ε=${fmtNum(S.eps, 2)}`).at(new THREE.Vector3(WH + 0.25, clamp(rawTop, -HH, HH), 0.02));
    lblDelta.set(`δ=${fmtNum(S.delta, 2)}`).at(new THREE.Vector3(clamp(xHalf, 0.22, WH), HH + 0.13, 0.02));

    // buco dell'intorno bucato / punto isolato / discontinuità di salto
    const lim = evalRes.trueLimit;
    const showRing = S.showHole && lim !== null && Math.abs(my(lim)) <= HH;
    holeRing.visible = showRing;
    holeFill.visible = showRing;
    if (showRing) {
      holeRing.position.set(0, my(lim), 0.024);
      holeFill.position.set(0, my(lim), 0.022);
    }

    const isJump = p.id === "jump";
    jumpOpenRing.visible = isJump && Math.abs(my(-0.6)) <= HH;
    jumpClosedDot.visible = isJump && Math.abs(my(0.6)) <= HH;
    if (isJump) {
      jumpOpenRing.position.set(0, my(-0.6), 0.024);
      jumpClosedDot.position.set(0, my(0.6), 0.024);
    }

    const hasDot = !!p.hasMovableDot;
    holeDotGroup.visible = hasDot;
    if (hasDot) {
      const yDot = clamp(my(S.holeVal), -HH, HH);
      holeDotGroup.position.set(0, yDot, 0.036);
      if (lim !== null) {
        holeStem.set(0, new THREE.Vector3(0, clamp(my(lim), -HH, HH), 0.018), new THREE.Vector3(0, yDot, 0.018), 0.006);
        holeStem.end(1);
      } else holeStem.end(0);
    } else {
      holeStem.end(0);
    }

    // marcatori di fuga cremisi
    const esc = evalRes.escapePoints || [];
    for (let i = 0; i < escapeDots.length; i++) {
      const dot = escapeDots[i];
      if (i < esc.length) {
        const ex = clamp(mx(esc[i].x), -WH, WH);
        const ey = clamp(my(esc[i].y), -HH, HH);
        dot.position.set(ex, ey, 0.028);
        dot.visible = true;
      } else {
        dot.visible = false;
      }
    }

    buildWedge3D();
    drawDesktopStrategyPlot();
    syncDom();
  }

  // ---------- verdetti tradotti ----------
  function verdictInfo() {
    if (!evalRes) return { title: "", sub: "", ok: true };
    const w = fmtNum(evalRes.wallEps, 2);
    switch (evalRes.reason) {
      case "trapped":
        return { title: t("v.trapped"), sub: t("v.trappedSub"), ok: true };
      case "too_wide":
        return { title: t("v.tooWide"), sub: t("v.tooWideSub"), ok: false };
      case "wrong_L":
        return { title: t("v.wrongL", { w }), sub: t("v.wrongLSub", { w }), ok: false };
      case "no_limit_jump":
        return { title: t("v.noJump", { w }), sub: t("v.noJumpSub", { w }), ok: false };
      case "no_limit_osc":
        return { title: t("v.noOsc", { w }), sub: t("v.noOscSub", { w }), ok: false };
      default:
        return { title: "", sub: "", ok: false };
    }
  }

  // ---------- grafico interattivo 2D della mappa di strategia (ε, δ) (usato su pagina E in XRWindow) ----------
  function strategyPlotRect(X, Y, w, h, fs) {
    const ml = fs * 3.1, mb = fs * 2.3, mt = fs * 1.1, mr = fs * 1.0;
    const pw = Math.max(40, w - ml - mr), ph = Math.max(40, h - mt - mb);
    return { x0: X + ml, y0: Y + mt, pw, ph };
  }
  function drawStrategyPlot(c, X, Y, w, h, fs) {
    const { x0, y0, pw, ph } = strategyPlotRect(X, Y, w, h, fs);
    const px = (e) => x0 + (clamp(e, 0, EPS_MAX) / EPS_MAX) * pw;
    const py = (d) => y0 + (1 - clamp(d, 0, MAX_DELTA) / MAX_DELTA) * ph;
    const lw = Math.max(1, fs / 9);

    c.save();
    c.fillStyle = C.card;
    c.fillRect(X, Y, w, h);

    // griglia e tacche
    const te = niceTicks(0, EPS_MAX, 5), td = niceTicks(0, MAX_DELTA, 4);
    c.font = `700 ${fs * 0.85}px "Space Mono", monospace`;
    c.strokeStyle = C.grid;
    c.lineWidth = lw;
    c.globalAlpha = 0.25;
    for (const v of te) {
      c.beginPath(); c.moveTo(px(v), y0); c.lineTo(px(v), y0 + ph); c.stroke();
    }
    for (const v of td) {
      c.beginPath(); c.moveTo(x0, py(v)); c.lineTo(x0 + pw, py(v)); c.stroke();
    }
    c.globalAlpha = 1;

    // regioni vincente / fuga (nascoste in modalità Prevedi!)
    c.save();
    c.beginPath();
    c.rect(x0, y0, pw, ph);
    c.clip();

    if (S.reveal && wedgeData.length >= 2) {
      // sfondo regione di fuga
      c.fillStyle = C.fail;
      c.globalAlpha = 0.13;
      c.fillRect(x0, y0, pw, ph);

      // regione vincente 0 < δ < δ_max(ε)
      c.globalAlpha = 0.26;
      c.fillStyle = C.ok;
      let started = false;
      c.beginPath();
      let firstX = x0;
      for (const pt of wedgeData) {
        if (pt.blocked) continue;
        const gx = px(pt.eps), gy = py(pt.deltaMax);
        if (!started) {
          firstX = gx;
          c.moveTo(gx, y0 + ph);
          c.lineTo(gx, gy);
          started = true;
        } else {
          c.lineTo(gx, gy);
        }
      }
      if (started) {
        c.lineTo(px(EPS_MAX), y0 + ph);
        c.lineTo(firstX, y0 + ph);
        c.closePath();
        c.fill();
      }

      // curva analitica δ = δ_max(ε)
      c.globalAlpha = 1;
      c.strokeStyle = C.ok;
      c.lineWidth = lw * 2.4;
      c.beginPath();
      let pen = false;
      for (const pt of wedgeData) {
        if (pt.blocked) { pen = false; continue; }
        const gx = px(pt.eps), gy = py(pt.deltaMax);
        if (!pen) { c.moveTo(gx, gy); pen = true; }
        else c.lineTo(gx, gy);
      }
      c.stroke();

      // muro d'impossibilità verticale
      const wEps = evalRes ? evalRes.wallEps : 0;
      if (Number.isFinite(wEps) && wEps > 0.005 && wEps < EPS_MAX) {
        const wxp = px(wEps);
        c.fillStyle = C.fail;
        c.globalAlpha = 0.22;
        c.fillRect(x0, y0, wxp - x0, ph);
        c.globalAlpha = 1;
        c.strokeStyle = C.fail;
        c.lineWidth = lw * 2.8;
        c.beginPath(); c.moveTo(wxp, y0); c.lineTo(wxp, y0 + ph); c.stroke();

        // etichetta del muro
        c.fillStyle = C.fail;
        c.font = `700 ${fs * 0.85}px "Space Mono", monospace`;
        c.textAlign = wxp + fs * 5 < x0 + pw ? "left" : "right";
        c.textBaseline = "top";
        const lx = wxp + (wxp + fs * 5 < x0 + pw ? fs * 0.45 : -fs * 0.45);
        c.fillText(t("m.wall", { v: fmtNum(wEps, 2) }), lx, y0 + fs * 0.4);
      }
    } else {
      // modalità Prevedi: velo neutro + promemoria
      c.fillStyle = C.muted;
      c.font = `700 ${fs * 0.88}px "Space Mono", monospace`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(t("m.hidden"), x0 + pw / 2, y0 + ph * 0.22, pw - fs);
    }

    // traccia storica delle coppie provate
    for (const pt of trail) {
      const gx = px(pt.eps), gy = py(pt.delta), r = Math.max(2.5, fs * 0.24);
      c.fillStyle = pt.ok ? C.ok : C.fail;
      c.fillRect(gx - r, gy - r, 2 * r, 2 * r);
    }

    // mirino + cursore live (ε, δ)
    const cx = px(S.eps), cy = py(S.delta);
    c.strokeStyle = C.ink;
    c.lineWidth = lw * 1.1;
    c.setLineDash([fs * 0.35, fs * 0.3]);
    c.beginPath(); c.moveTo(cx, y0); c.lineTo(cx, y0 + ph); c.moveTo(x0, cy); c.lineTo(x0 + pw, cy); c.stroke();
    c.setLineDash([]);

    c.beginPath();
    c.arc(cx, cy, fs * 0.48, 0, Math.PI * 2);
    c.fillStyle = evalRes && evalRes.ok ? C.ok : C.fail;
    c.fill();
    c.lineWidth = lw * 2;
    c.strokeStyle = C.ink;
    c.stroke();

    c.restore(); // fine clip

    // cornice e tacche numeriche
    c.strokeStyle = C.ink;
    c.lineWidth = lw * 1.6;
    c.strokeRect(x0, y0, pw, ph);

    c.fillStyle = C.muted;
    c.font = `700 ${fs * 0.82}px "Space Mono", monospace`;
    c.textAlign = "center";
    c.textBaseline = "top";
    for (const v of te) c.fillText(fmtNum(v, v % 1 ? 1 : 0), px(v), y0 + ph + fs * 0.25);
    c.textAlign = "right";
    c.textBaseline = "middle";
    for (const v of td) c.fillText(fmtNum(v, v % 1 ? 1 : 0), x0 - fs * 0.35, py(v));

    // nomi degli assi
    c.fillStyle = C.ink;
    c.font = `700 ${fs * 1.0}px "Space Mono", monospace`;
    c.textAlign = "right";
    c.textBaseline = "top";
    c.fillText("ε", x0 + pw, y0 + ph + fs * 1.15);
    c.textAlign = "left";
    c.textBaseline = "bottom";
    c.fillText("δ", x0 + fs * 0.25, y0 - fs * 0.15);

    c.restore();
    return { x0, y0, pw, ph };
  }

  // ---------- setters e azioni condivise ----------
  function dismissHint() {
    if (!ui.hintGone) {
      ui.hintGone = true;
      const h = $("canvasHint");
      if (h) h.classList.add("away");
    }
  }

  function syncSliderRanges() {
    const p = preset();
    const [lMin, lMax] = lBounds();
    SL_L.min = lMin;
    SL_L.max = lMax;
    SL_L.def = p.defaultL;
    SL_EPS.def = p.defaultEps;
    SL_DELTA.def = p.defaultDelta;

    $("epsIn").dataset.default = p.defaultEps;
    $("deltaIn").dataset.default = p.defaultDelta;

    const lIn = $("lIn");
    lIn.min = lMin;
    lIn.max = lMax;
    lIn.dataset.default = p.defaultL;

    const x0In = $("x0In");
    if (p.movableX0) {
      SL_X0.min = p.x0Range[0];
      SL_X0.max = p.x0Range[1];
      SL_X0.def = p.x0;
      x0In.min = p.x0Range[0];
      x0In.max = p.x0Range[1];
      x0In.dataset.default = p.x0;
    }
    if (p.hasMovableDot) {
      SL_HOLE.min = p.holeRange[0];
      SL_HOLE.max = p.holeRange[1];
      SL_HOLE.def = p.defaultHoleVal;
      const hIn = $("holeIn");
      hIn.min = p.holeRange[0];
      hIn.max = p.holeRange[1];
      hIn.dataset.default = p.defaultHoleVal;
    }
    if (kit.markDefaults) kit.markDefaults();
  }

  function setEps(v, record = true) {
    v = clamp(Math.round(v * 1000) / 1000, EPS_MIN, EPS_MAX);
    if (v === S.eps) return;
    S.eps = v;
    updateScene(record);
    saveSoon();
  }
  function setDelta(v, record = true) {
    v = clamp(Math.round(v * 1000) / 1000, DELTA_MIN, MAX_DELTA);
    if (v === S.delta) return;
    S.delta = v;
    updateScene(record);
    saveSoon();
  }
  function setL(v) {
    const [lo, hi] = lBounds();
    v = clamp(Math.round(v * 100) / 100, lo, hi);
    if (v === S.L) return;
    S.L = v;
    trail.length = 0;
    updateScene(true);
    saveSoon();
  }
  function setX0(v) {
    const p = preset();
    if (!p.movableX0) return;
    v = clamp(Math.round(v * 20) / 20, p.x0Range[0], p.x0Range[1]);
    if (v === S.x0) return;
    S.x0 = v;
    const lim = trueLimitOf(p, S.x0);
    if (lim !== null && Number.isFinite(lim)) S.L = +lim.toFixed(3);
    trail.length = 0;
    syncSliderRanges();
    updateScene(true);
    saveSoon();
  }
  function setHoleVal(v) {
    const p = preset();
    if (!p.hasMovableDot) return;
    v = clamp(Math.round(v * 20) / 20, p.holeRange[0], p.holeRange[1]);
    if (v === S.holeVal) return;
    S.holeVal = v;
    updateScene(false);
    saveSoon();
  }
  function setZoom(v) {
    v = clamp(Math.round(v * 4) / 4, 1, 12);
    if (v === S.zoom) return;
    S.zoom = v;
    updateScene(false);
    saveSoon();
  }

  function loadPreset(id, keepParams = false) {
    const p = getPreset(id);
    S.preset = p.id;
    S.playing = false;
    trail.length = 0;
    prevOk = null;
    if (!keepParams) {
      S.x0 = p.x0;
      S.L = p.defaultL;
      S.eps = p.defaultEps;
      S.delta = p.defaultDelta;
      S.holeVal = p.defaultHoleVal !== null ? p.defaultHoleVal : 0.5;
      S.zoom = 1;
    }
    syncSliderRanges();
    updateScene(true);
    saveSoon();
  }
  function cyclePreset(d) {
    const i = PRESETS.findIndex((p) => p.id === S.preset);
    loadPreset(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id);
  }

  const ACT = {
    play: () => {
      if (!S.playing && S.eps <= EPS_MIN + 0.005) S.eps = preset().defaultEps;
      S.playing = !S.playing;
      syncDom();
    },
    halve: () => {
      S.playing = false;
      const w = evalRes ? evalRes.wallEps : 0;
      const next = nextChallengeEps(S.eps, w);
      setEps(next, true);
    },
    reset: () => {
      loadPreset(S.preset, false);
    },
    reveal: () => {
      S.reveal = !S.reveal;
      updateScene(false);
      saveSoon();
    },
    wedge: () => {
      S.showWedge = !S.showWedge;
      updateScene(false);
      saveSoon();
    },
    hole: () => {
      S.showHole = !S.showHole;
      updateScene(false);
      saveSoon();
    },
    clearTrail: () => {
      trail.length = 0;
      updateScene(true);
    },
    prev: () => cyclePreset(-1),
    next: () => cyclePreset(1),
    recentre: () => xr && xr.recentre(),
  };

  // ---------- link condivisibile e salvataggio ----------
  function stateQuery() {
    const p = preset();
    const q = new URLSearchParams();
    q.set("p", S.preset);
    if (Math.abs(S.eps - p.defaultEps) > 1e-4) q.set("e", +S.eps.toFixed(3));
    if (Math.abs(S.delta - p.defaultDelta) > 1e-4) q.set("d", +S.delta.toFixed(3));
    if (Math.abs(S.L - p.defaultL) > 1e-4) q.set("L", +S.L.toFixed(3));
    if (p.movableX0 && Math.abs(S.x0 - p.x0) > 1e-4) q.set("x0", +S.x0.toFixed(3));
    if (p.hasMovableDot && Math.abs(S.holeVal - p.defaultHoleVal) > 1e-4) q.set("c", +S.holeVal.toFixed(3));
    if (S.zoom !== 1) q.set("z", +S.zoom.toFixed(2));
    if (!S.reveal) q.set("rev", "0");
    if (!S.showWedge) q.set("w", "0");
    return q.toString();
  }
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const q = new URLSearchParams((h || "").replace(/^#/, ""));
    if (!q.has("p")) return null;
    const f = (k) => (q.has(k) ? parseFloat(q.get(k)) : NaN);
    return {
      preset: q.get("p"),
      eps: f("e"),
      delta: f("d"),
      L: f("L"),
      x0: f("x0"),
      holeVal: f("c"),
      zoom: f("z"),
      reveal: q.has("rev") ? q.get("rev") !== "0" : true,
      showWedge: q.has("w") ? q.get("w") !== "0" : true,
    };
  }
  let saveT = 0;
  function saveSoon() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const s = stateQuery();
      store.set("state", s);
      try {
        history.replaceState(null, "", "#" + s);
      } catch (e) {
        /* ignora */
      }
    }, 350);
  }
  function share() {
    try {
      navigator.clipboard.writeText(shareUrl()).then(
        () => toast(t("copied")),
        () => toast(t("copied"))
      );
    } catch (e) {
      toast(shareUrl());
    }
  }

  // ---------- finestra flottante XR (kit/xr/window.js) — stesse 3 schede della pagina ----------
  const winPal = { C, name: palName };
  const SL_EPS = {
    lbl: "p.epsShort",
    min: EPS_MIN,
    max: EPS_MAX,
    step: 0.01,
    def: 0.6,
    get: () => S.eps,
    set: (v) => { S.playing = false; setEps(v, true); },
    fmt: (v) => "ε = " + fmtNum(v, 2),
  };
  const SL_DELTA = {
    lbl: "p.deltaShort",
    min: DELTA_MIN,
    max: MAX_DELTA,
    step: 0.01,
    def: 0.45,
    get: () => S.delta,
    set: (v) => setDelta(v, true),
    fmt: (v) => "δ = " + fmtNum(v, 2),
  };
  const SL_L = {
    lbl: "p.LShort",
    min: -0.6,
    max: 2.6,
    step: 0.02,
    def: 1,
    get: () => S.L,
    set: (v) => setL(v),
    fmt: (v) => "L = " + fmtNum(v, 2),
  };
  const SL_ZOOM = {
    lbl: "p.zoomShort",
    min: 1,
    max: 12,
    step: 0.25,
    def: 1,
    get: () => S.zoom,
    set: (v) => setZoom(v),
    fmt: (v) => fmtNum(v, v % 1 ? 1 : 0) + "×",
  };
  const SL_X0 = {
    lbl: "p.x0Short",
    min: -1.2,
    max: 1.8,
    step: 0.05,
    def: 1,
    get: () => S.x0,
    set: (v) => setX0(v),
    fmt: (v) => "x₀ = " + fmtNum(v, 2),
  };
  const SL_HOLE = {
    lbl: "p.holeShort",
    min: -0.4,
    max: 3.8,
    step: 0.05,
    def: 0.5,
    get: () => S.holeVal,
    set: (v) => setHoleVal(v),
    fmt: (v) => "c = " + fmtNum(v, 2),
  };

  function drawXRVerdict(c, b) {
    const v = verdictInfo();
    c.save();
    c.fillStyle = v.ok ? C.ok : C.fail;
    c.globalAlpha = 0.16;
    c.fillRect(b.x, b.y, b.w, b.h);
    c.globalAlpha = 1;
    c.strokeStyle = v.ok ? C.ok : C.fail;
    c.lineWidth = 4;
    c.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);

    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillStyle = C.ink;
    c.font = '700 24px "Space Mono", monospace';
    c.fillText(v.title, b.x + 16, b.y + 14, b.w - 32);

    c.fillStyle = C.muted;
    c.font = '700 20px "Space Mono", monospace';
    const dStr = S.reveal
      ? evalRes && evalRes.deltaMax > 0
        ? fmtNum(evalRes.deltaMax, 3)
        : t("m.noDelta")
      : "—";
    const wStr =
      S.reveal && evalRes && evalRes.wallEps > 0.005
        ? fmtNum(evalRes.wallEps, 2)
        : S.reveal
          ? t("m.none")
          : "—";
    c.fillText(`${t("m.deltaMax")}: ${dStr}`, b.x + 16, b.y + 58, b.w - 32);
    c.fillText(`${t("m.wallLbl")}: ${wStr}`, b.x + 16, b.y + 92, b.w - 32);
    c.fillStyle = C.ink;
    c.fillText(`ε=${fmtNum(S.eps, 2)} · δ=${fmtNum(S.delta, 2)}`, b.x + 16, b.y + 134, b.w - 32);
    c.restore();
  }

  const stratBox = { x: 28, y: 188, w: 610, h: 354 };
  const items = [
    // --- Scheda 1: Sfida ---
    { id: "play", tab: "challenge", focal: true, box: XRW.at(0, 0, 2), label: () => t(S.playing ? "pause" : "play"), icon: () => (S.playing ? "pause" : "play") },
    { id: "halve", tab: "challenge", box: XRW.at(2, 0), label: () => t("halveShort"), icon: "step" },
    { id: "reveal", tab: "challenge", box: XRW.at(3, 0), label: () => t("x.reveal"), on: () => S.reveal },
    { id: "prev", tab: "challenge", box: { x: 28, y: 274, w: 110, h: 70 }, tri: -1 },
    { id: "next", tab: "challenge", box: { x: 150, y: 274, w: 110, h: 70 }, tri: 1 },
    { id: "name", tab: "challenge", kind: "label", box: { x: 274, y: 274, w: 722, h: 70 }, label: () => t("pr." + S.preset) },
    { id: "slEps", tab: "challenge", kind: "slider", box: { x: 28, y: 354, w: 460, h: 96 }, slider: SL_EPS },
    { id: "slDelta", tab: "challenge", kind: "slider", box: { x: 536, y: 354, w: 460, h: 96 }, slider: SL_DELTA },
    { id: "slL", tab: "challenge", kind: "slider", box: { x: 28, y: 454, w: 968, h: 94 }, slider: SL_L },

    // --- Scheda 2: Piano ---
    { id: "play2", tab: "stage", focal: true, box: XRW.at(0, 0, 2), label: () => t(S.playing ? "pause" : "play"), icon: () => (S.playing ? "pause" : "play") },
    { id: "reset", tab: "stage", box: XRW.at(2, 0), label: () => t("reset"), icon: "reset" },
    { id: "recentre", tab: "stage", box: XRW.at(3, 0), label: () => t("x.recentre"), icon: "target" },
    { id: "slZoom", tab: "stage", kind: "slider", box: { x: 28, y: 274, w: 460, h: 100 }, slider: SL_ZOOM },
    { id: "slX0", tab: "stage", kind: "slider", box: { x: 536, y: 274, w: 460, h: 100 }, show: () => preset().movableX0, slider: SL_X0 },
    { id: "slHole", tab: "stage", kind: "slider", box: { x: 536, y: 274, w: 460, h: 100 }, show: () => preset().hasMovableDot, slider: SL_HOLE },
    { id: "wedge", tab: "stage", box: { x: 28, y: 392, w: 476, h: 74 }, label: () => t("x.wedge"), on: () => S.showWedge },
    { id: "hole", tab: "stage", box: { x: 520, y: 392, w: 476, h: 74 }, label: () => t("x.hole"), on: () => S.showHole },
    { id: "stageFormula", tab: "stage", kind: "label", box: { x: 28, y: 476, w: 968, h: 68 }, label: () => `${preset().formula}   ·   x₀ = ${fmtNum(S.x0, 2)}` },

    // --- Scheda 3: Strategia ---
    {
      id: "stratArea",
      tab: "strategy",
      kind: "area",
      box: stratBox,
      draw: (c, b) => {
        drawStrategyPlot(c, b.x, b.y, b.w, b.h, 20);
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.strokeRect(b.x, b.y, b.w, b.h);
      },
      onTouch: (px, py) => {
        const r = strategyPlotRect(stratBox.x, stratBox.y, stratBox.w, stratBox.h, 20);
        const eps = clamp(((px - r.x0) / r.pw) * EPS_MAX, EPS_MIN, EPS_MAX);
        const delta = clamp((1 - (py - r.y0) / r.ph) * MAX_DELTA, DELTA_MIN, MAX_DELTA);
        S.playing = false;
        S.eps = Math.round(eps * 1000) / 1000;
        S.delta = Math.round(delta * 1000) / 1000;
        updateScene(true);
        saveSoon();
      },
    },
    { id: "play3", tab: "strategy", focal: true, box: { x: 656, y: 188, w: 340, h: 74 }, label: () => t(S.playing ? "pause" : "play"), icon: () => (S.playing ? "pause" : "play") },
    { id: "halve2", tab: "strategy", box: { x: 656, y: 272, w: 162, h: 74 }, label: () => t("halveShort") },
    { id: "reveal2", tab: "strategy", box: { x: 834, y: 272, w: 162, h: 74 }, label: () => t("x.reveal"), on: () => S.reveal },
    { id: "stratReadout", tab: "strategy", kind: "area", box: { x: 656, y: 358, w: 340, h: 184 }, draw: drawXRVerdict },
  ];

  const WORD = [["c", "a"], ["o", ""], ["r", "b"], ["r", ""], ["i", "k"], ["d", ""], ["o", "a"], ["r", ""]];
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
      { id: "challenge", icon: "target", label: "tab.challenge" },
      { id: "stage", icon: "sliders", label: "tab.stage" },
      { id: "strategy", icon: "chart", label: "tab.strategy" },
    ],
    items,
    head: () => ({
      value: evalRes && evalRes.ok ? t("v.trapped") : t("m.fail"),
      sub: `ε=${fmtNum(S.eps, 2)} · δ=${fmtNum(S.delta, 2)} · L=${fmtNum(S.L, 2)}`,
    }),
    foot: () => {
      const v = verdictInfo();
      return {
        left: preset().formula,
        right: v.title,
        rightColor: v.ok ? C.ok : C.fail,
      };
    },
    sig: () =>
      [S.preset, S.x0, S.L, S.eps, S.delta, S.holeVal, S.zoom, S.reveal, S.showWedge, S.showHole, S.playing, trail.length, t("play")].join("|"),
    onPress: (it) => {
      const id = it.id.replace(/[23]$/, "");
      if (ACT[id]) ACT[id]();
      if (id === "play") return S.playing ? "on" : "off";
      if (id === "reveal") return S.reveal ? "on" : "off";
      if (id === "wedge") return S.showWedge ? "on" : "off";
      if (id === "hole") return S.showHole ? "on" : "off";
      return "tap";
    },
    get sources() {
      return xr ? xr.SRC : [];
    },
  });
  scene.add(win.group);

  // ---------- XR: mani, controller, menu del palmo, afferramento maniglie (kit/xr/app.js) ----------
  const _l = new THREE.Vector3();
  const _w = new THREE.Vector3();
  const localOf = (w) => stage.worldToLocal(_l.copy(w));
  const reach = () => 0.065 + 0.14 * stage.scale.x;

  function xrTargets() {
    const list = [
      ["delta", deltaHandle],
      ["eps", epsHandle],
      ["L", lHandle],
      ["base", baseBox],
    ];
    if (preset().hasMovableDot) list.unshift(["hole", holeDotGroup]);
    return list;
  }
  function nearest(p) {
    let best = null, bd = reach();
    for (const [id, obj] of xrTargets()) {
      const d = obj.getWorldPosition(_w).distanceTo(p);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  // ---------- maniglie a distanza: il raggio del controller o della mano (kit/xr/pointer.js) ----------
  // Il raggio prende la maniglia più vicina (oltre alla sua misura, 2 cm di margine più 1,5 cm per metro) e la trascina
  // nel suo piano; lo scarto iniziale dal valore si conserva, così la presa non lo fa saltare.
  const _ro = new THREE.Vector3(), _rd = new THREE.Vector3(), _rp = new THREE.Vector3(), _rw = new THREE.Vector3();
  const aimed = [{ id: null, d: 0 }, { id: null, d: 0 }]; // un bersaglio per sorgente, riusato a ogni fotogramma
  const front = (d) => Math.max(0.03, d - 0.09 * stage.scale.x); // il cursore sulla faccia della maniglia, non dentro
  function aimAt(s) {
    const out = aimed[s.i];
    let best = 1;
    out.id = null;
    for (const [id, obj] of xrTargets()) {
      obj.getWorldPosition(_rw);
      const d = _rp.copy(_rw).sub(s.rayO).dot(s.rayD);
      if (d < 0.05 || d > 3) continue;
      const off = _rp.copy(s.rayO).addScaledVector(s.rayD, d).distanceTo(_rw) / (0.02 + 0.06 * stage.scale.x + 0.015 * d);
      if (off < best) { best = off; out.id = id; out.d = front(d); }
    }
    return out.id ? out : null;
  }
  // il punto del raggio sul piano z della maniglia, in coordinate del palco (e la sua distanza dalla mano); null se parallelo
  function rayOnPlane(s, z) {
    _ro.copy(s.rayO);
    stage.worldToLocal(_ro);
    _rd.copy(s.rayO).add(s.rayD);
    stage.worldToLocal(_rd).sub(_ro);
    if (Math.abs(_rd.z) < 1e-4) return null;
    const k = (z - _ro.z) / _rd.z; // in metri: s.rayD è unitario nel mondo
    if (!(k > 0) || k > 4) return null;
    s.target.d = front(k);
    return _rp.copy(_ro).addScaledVector(_rd, k);
  }
  const HANDLE_OF = { delta: deltaHandle, eps: epsHandle, L: lHandle, hole: holeDotGroup };
  // dove sta il valore, non la maniglia: ai bordi e per δ piccolissimi la maniglia si ferma prima
  const VALUE_Y = { eps: () => my(S.L + S.eps), L: () => my(S.L), hole: () => my(S.holeVal) };

  xr = new XRApp(THREE, {
    renderer,
    scene,
    camera,
    kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win,
    stage,
    here: "corridor-lab-xr",
    menu: {
      focal: {
        label: () => t(S.playing ? "pause" : "play"),
        icon: () => (S.playing ? "pause" : "play"),
        run: () => { ACT.play(); return S.playing ? "on" : "off"; },
      },
      reset: () => {
        const snap = { ...S };
        ACT.reset();
        return () => {
          Object.assign(S, snap);
          syncSliderRanges();
          updateScene(false);
        };
      },
      param: (v, dt) => {
        setDelta(S.delta + (v * 0.75 * dt) / Math.sqrt(S.zoom), false);
      },
      preset: (d) => cyclePreset(d),
    },
    place: (f) => {
      stage.rotation.set(0, f.th, 0);
      stage.scale.setScalar(S0);
      stage.position.copy(f.pos).addScaledVector(f.d, 0.65);
      stage.position.y = Math.max(0.75, f.hy - 0.34);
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
      stage.position.set(0, 1.0, -0.6);
      camPlace();
      resize();
      updateScene(false);
    },
    grab: (s) => {
      const near = nearest(s.pos);
      const id = near || (s.target ? s.target.id : null);
      s.far = !near && !!HANDLE_OF[id]; // presa a distanza (la base la muove il kit, che segue la mano)
      if (s.far) {
        s.farZ = HANDLE_OF[id].position.z;
        const p = rayOnPlane(s, s.farZ);
        s.farX = p ? (S.delta / spanX()) * WH - p.x : 0;
        s.farY = p && VALUE_Y[id] ? VALUE_Y[id]() - p.y : 0;
      }
      if (id === "eps") S.playing = false;
      return id;
    },
    aim: aimAt,
    move: (s) => {
      let loc;
      if (s.far) {
        loc = rayOnPlane(s, s.farZ);
        if (!loc) return; // il raggio non incontra più il piano: il valore resta
        loc.x += s.farX;
        loc.y += s.farY;
      } else loc = localOf(s.pos);
      if (s.eng === "delta") {
        // la maniglia destra stringe simmetricamente entrambi i lati del corridoio
        // (col raggio lo zero è un fondo corsa: oltre, δ non ricomincia a crescere)
        const d = ((s.far ? Math.max(0, loc.x) : Math.abs(loc.x)) / WH) * spanX();
        setDelta(d, true);
      } else if (s.eng === "eps") {
        const e = yOfMY(loc.y) - S.L;
        setEps(s.far ? Math.max(0, e) : Math.abs(e), true);
      } else if (s.eng === "L") {
        setL(yOfMY(loc.y));
      } else if (s.eng === "hole") {
        setHoleVal(yOfMY(loc.y));
      }
    },
    near: (p) => nearest(p),
    after: (near) => {
      deltaHandle.scale.setScalar(near.delta ? 1.24 : 1);
      epsHandle.scale.setScalar(near.eps ? 1.24 : 1);
      lHandle.scale.setScalar(near.L ? 1.24 : 1);
      holeDotGroup.scale.setScalar(near.hole ? 1.25 : 1);
      baseBox.scale.setScalar(near.base ? 1.2 : 1);
    },
    sync: {
      sig: () => [S.preset, S.x0.toFixed(3), S.L.toFixed(3), S.eps.toFixed(3), S.delta.toFixed(3), S.holeVal.toFixed(3), S.zoom.toFixed(2), S.reveal, S.showWedge, S.showHole, S.playing].join("|"),
      get: () => ({ preset: S.preset, x0: S.x0, L: S.L, eps: S.eps, delta: S.delta, holeVal: S.holeVal, zoom: S.zoom, reveal: S.reveal, showWedge: S.showWedge, showHole: S.showHole, playing: S.playing }),
      apply: (st) => {
        if (st.preset && st.preset !== S.preset && PRESETS.some((p) => p.id === st.preset)) loadPreset(st.preset, true);
        if (Number.isFinite(st.x0)) S.x0 = st.x0;
        if (Number.isFinite(st.L)) S.L = st.L;
        if (Number.isFinite(st.eps)) S.eps = st.eps;
        if (Number.isFinite(st.delta)) S.delta = st.delta;
        if (Number.isFinite(st.holeVal)) S.holeVal = st.holeVal;
        if (Number.isFinite(st.zoom)) S.zoom = st.zoom;
        S.reveal = st.reveal !== false; S.showWedge = st.showWedge !== false; S.showHole = st.showHole !== false; S.playing = !!st.playing;
        updateScene(false);
      },
      placeCamera: () => camPlace(),
    },
  });

  // ---------- palette ----------
  function applyPalette(name) {
    palName = name;
    C = PAL[name];
    scene.background = ui.xr === "immersive-ar" ? null : new THREE.Color(C.scene);
    gridMat.color.set(C.grid);
    centerDashMat.color.set(C.muted);
    depthBoxMat.color.set(C.ink);
    D.repaint();
    winPal.C = C;
    winPal.name = name;
    win.paint();
    updateScene(false);
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => {
    if (!ui.xr) applyPalette(dark ? "dark" : "light");
  });

  // ---------- schermo: camera orbitale + trascinamento diretto delle maniglie 3D + tastiera ----------
  const cam = { yaw: 0.42, pitch: 0.24, dist: 1.05 };
  const target = new THREE.Vector3();
  function camPlace() {
    stage.updateMatrixWorld(true);
    stage.localToWorld(target.set(0, -0.02, -DZ * 0.22));
    camera.position.set(
      target.x + cam.dist * Math.sin(cam.yaw) * Math.cos(cam.pitch),
      target.y + cam.dist * Math.sin(cam.pitch),
      target.z + cam.dist * Math.cos(cam.yaw) * Math.cos(cam.pitch)
    );
    camera.lookAt(target);
  }
  function resize() {
    if (renderer.xr.isPresenting) return;
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camPlace();
    drawDesktopStrategyPlot();
  }
  new ResizeObserver(() => resize()).observe(view);

  const cv = $("cv");
  const drag = { mode: null, x: 0, y: 0 };
  const _ndc = new THREE.Vector2();
  const _rr = new THREE.Raycaster();
  const _planeZ0 = new THREE.Plane();
  const _hitW = new THREE.Vector3();
  const _nZ = new THREE.Vector3();

  function pointerToStageZ0(e) {
    const r = cv.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _rr.setFromCamera(_ndc, camera);
    stage.updateMatrixWorld(true);
    const origin = stage.localToWorld(new THREE.Vector3(0, 0, 0));
    _nZ.set(0, 0, 1).transformDirection(stage.matrixWorld).normalize();
    _planeZ0.setFromNormalAndCoplanarPoint(_nZ, origin);
    if (!_rr.ray.intersectPlane(_planeZ0, _hitW)) return null;
    return stage.worldToLocal(_hitW.clone());
  }

  function pickDesktopHandle(e) {
    const r = cv.getBoundingClientRect();
    const candidates = [
      ["delta", deltaHandle],
      ["eps", epsHandle],
      ["L", lHandle],
    ];
    if (preset().hasMovableDot) candidates.unshift(["hole", holeDotGroup]);
    let best = null, bestD = 36;
    for (const [id, obj] of candidates) {
      const p = obj.getWorldPosition(new THREE.Vector3()).project(camera);
      const sx = ((p.x + 1) / 2) * r.width + r.left;
      const sy = ((1 - p.y) / 2) * r.height + r.top;
      const d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (d < bestD) { bestD = d; best = id; }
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
      dismissHint();
      if (hit === "eps") S.playing = false;
    }
    cv.classList.add("held");
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drag.mode) return;
    if (drag.mode === "orbit") {
      cam.yaw -= (e.clientX - drag.x) * 0.008;
      cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.006, -1.1, 1.35);
      camPlace();
    } else {
      const loc = pointerToStageZ0(e);
      if (loc) {
        if (drag.mode === "delta") setDelta((Math.abs(loc.x) / WH) * spanX(), true);
        else if (drag.mode === "eps") setEps(Math.abs(yOfMY(loc.y) - S.L), true);
        else if (drag.mode === "L") setL(yOfMY(loc.y));
        else if (drag.mode === "hole") setHoleVal(yOfMY(loc.y));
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
      cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.48, 3.2);
      camPlace();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog, button")) return;
    if (e.key === " ") { e.preventDefault(); ACT.play(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); setDelta(S.delta + 0.04 / S.zoom, true); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); setDelta(S.delta - 0.04 / S.zoom, true); }
    else if (e.key === "ArrowUp") { e.preventDefault(); S.playing = false; setEps(S.eps + 0.04, true); }
    else if (e.key === "ArrowDown") { e.preventDefault(); S.playing = false; setEps(S.eps - 0.04, true); }
    else if (e.key === "h" || e.key === "H") { e.preventDefault(); ACT.halve(); }
    else if (e.key === "r" || e.key === "R") { e.preventDefault(); ACT.reset(); }
  });

  // ---------- grafico 2D sulla scheda Strategia (desktop) ----------
  const stratCv = $("stratPlot");
  let stratRect = null;
  function drawDesktopStrategyPlot() {
    if (ui.xr || !stratCv) return;
    const rect = stratCv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.round(rect.width * dpr), H = Math.round(rect.height * dpr);
    if (stratCv.width !== W || stratCv.height !== H) {
      stratCv.width = W;
      stratCv.height = H;
    }
    const c = stratCv.getContext("2d");
    stratRect = drawStrategyPlot(c, 0, 0, W, H, 12 * dpr);
  }
  function touchDesktopStrat(e) {
    if (!stratRect) drawDesktopStrategyPlot();
    if (!stratRect) return;
    const r = stratCv.getBoundingClientRect();
    const dpr = stratCv.width / Math.max(1, r.width);
    const px = (e.clientX - r.left) * dpr;
    const py = (e.clientY - r.top) * dpr;
    const eps = clamp(((px - stratRect.x0) / stratRect.pw) * EPS_MAX, EPS_MIN, EPS_MAX);
    const delta = clamp((1 - (py - stratRect.y0) / stratRect.ph) * MAX_DELTA, DELTA_MIN, MAX_DELTA);
    S.playing = false;
    S.eps = Math.round(eps * 1000) / 1000;
    S.delta = Math.round(delta * 1000) / 1000;
    updateScene(true);
    saveSoon();
  }
  let stratDrag = false;
  stratCv.addEventListener("pointerdown", (e) => {
    stratCv.setPointerCapture(e.pointerId);
    stratDrag = true;
    touchDesktopStrat(e);
  });
  stratCv.addEventListener("pointermove", (e) => {
    if (stratDrag) touchDesktopStrat(e);
  });
  const endStrat = () => { stratDrag = false; };
  stratCv.addEventListener("pointerup", endStrat);
  stratCv.addEventListener("pointercancel", endStrat);

  // Ridisegna la mappa quando l'utente apre la scheda Strategia
  for (const tabBtn of document.querySelectorAll(".tabs .tab")) {
    tabBtn.addEventListener("click", () => requestAnimationFrame(drawDesktopStrategyPlot));
  }

  // ---------- collegamenti DOM ----------
  $("playBtn").addEventListener("click", ACT.play);
  $("halveBtn").addEventListener("click", ACT.halve);
  $("resetBtn").addEventListener("click", ACT.reset);
  $("clearTrailBtn").addEventListener("click", ACT.clearTrail);

  const psel = $("presetSel");
  function fillPresets() {
    psel.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${t("pr." + p.id)}</option>`).join("");
    psel.value = S.preset;
  }
  psel.addEventListener("change", () => loadPreset(psel.value));

  $("epsIn").addEventListener("input", (e) => { S.playing = false; setEps(+e.target.value, true); });
  $("deltaIn").addEventListener("input", (e) => setDelta(+e.target.value, true));
  $("lIn").addEventListener("input", (e) => setL(+e.target.value));
  $("zoomIn").addEventListener("input", (e) => setZoom(+e.target.value));
  $("x0In").addEventListener("input", (e) => setX0(+e.target.value));
  $("holeIn").addEventListener("input", (e) => setHoleVal(+e.target.value));

  $("tgReveal").addEventListener("click", ACT.reveal);
  $("tgWedge").addEventListener("click", ACT.wedge);
  $("tgHole").addEventListener("click", ACT.hole);

  function syncDom() {
    if (ui.xr) return;
    const p = preset();
    const v = verdictInfo();

    $("readout").innerHTML =
      `<span>ε</span><b>${fmtNum(S.eps, 2)}</b>` +
      `<span>δ</span><b>${fmtNum(S.delta, 2)}</b>` +
      `<span>L</span><b>${fmtNum(S.L, 2)}</b>` +
      `<span>×</span><b>${fmtNum(S.zoom, S.zoom % 1 ? 1 : 0)}×</b>`;

    $("playLbl").textContent = t(S.playing ? "pause" : "play");
    $("playIcon").innerHTML = kit.icon(S.playing ? "pause" : "play");

    psel.value = S.preset;
    $("formulaTxt").textContent = p.formula;
    $("question").textContent = t("pq." + S.preset);

    $("epsIn").value = S.eps;
    $("epsOut").textContent = fmtNum(S.eps, 2);
    $("deltaIn").value = S.delta;
    $("deltaOut").textContent = fmtNum(S.delta, 2);
    $("lIn").value = S.L;
    $("lOut").textContent = fmtNum(S.L, 2);

    $("zoomIn").value = S.zoom;
    $("zoomOut").textContent = fmtNum(S.zoom, S.zoom % 1 ? 1 : 0) + "×";

    $("x0Ctl").hidden = !p.movableX0;
    if (p.movableX0) {
      $("x0In").value = S.x0;
      $("x0Out").textContent = fmtNum(S.x0, 2);
    }
    $("holeCtl").hidden = !p.hasMovableDot;
    if (p.hasMovableDot) {
      $("holeIn").value = S.holeVal;
      $("holeOut").textContent = fmtNum(S.holeVal, 2);
    }

    $("tgReveal").setAttribute("aria-pressed", String(S.reveal));
    $("tgWedge").setAttribute("aria-pressed", String(S.showWedge));
    $("tgHole").setAttribute("aria-pressed", String(S.showHole));

    // badge sintetico nella scheda Sfida + scheda completa in Strategia
    const mini = $("verdictMini");
    mini.className = "verdict-mini " + (v.ok ? "ok" : "fail");
    const dStr = S.reveal
      ? evalRes && evalRes.deltaMax > 0
        ? `δₘₐₓ = ${fmtNum(evalRes.deltaMax, 3)}`
        : "δₘₐₓ = 0"
      : "δₘₐₓ = ?";
    mini.innerHTML = `<span>${v.title}</span><b>${dStr}</b>`;

    const vbox = $("verdictBox");
    vbox.className = "verdict " + (v.ok ? "ok" : "fail");
    $("verdictTitle").textContent = v.title;
    $("verdictSub").textContent = v.sub;

    const wallVal =
      S.reveal && evalRes && evalRes.wallEps > 0.005
        ? fmtNum(evalRes.wallEps, 2)
        : S.reveal
          ? t("m.none")
          : "?";
    const dmVal = S.reveal
      ? evalRes && evalRes.deltaMax > 0
        ? fmtNum(evalRes.deltaMax, 3)
        : t("m.noDelta")
      : "?";
    $("stratMetrics").innerHTML =
      `<div class="metric"><span>${t("m.deltaMax")}</span><b>${dmVal}</b></div>` +
      `<div class="metric"><span>${t("m.wallLbl")}</span><b>${wallVal}</b></div>`;
  }

  onLang(() => {
    fillPresets();
    updateScene(false);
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
  let tPrev = performance.now(), frameN = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000);
    tPrev = now;
    frameN++;
    const presenting = renderer.xr.isPresenting;
    if (presenting) {
      scene.updateMatrixWorld(true);
      safe("input", () => xr.input(now, dt));
    }

    // duello automatico: Mr. ε stringe lentamente la fascia verso 0
    if (S.playing && !xr.spectating) {
      const next = S.eps - dt * 0.14;
      if (next <= EPS_MIN) {
        S.eps = EPS_MIN;
        S.playing = false;
        updateScene(true);
      } else {
        S.eps = Math.round(next * 1000) / 1000;
        updateScene(frameN % 10 === 0);
      }
    }

    // lieve pulsazione dei marcatori di fuga cremisi (ferma con prefers-reduced-motion)
    if (!reduceMotion && evalRes && !evalRes.ok) {
      const pulse = 1 + 0.16 * Math.sin(now * 0.008);
      for (const d of escapeDots) if (d.visible) d.scale.setScalar(pulse);
    }

    if (presenting) safe("window", () => win.frame(now, frameN));
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  const init = readQuery(location.hash) || readQuery("#" + (store.get("state") || ""));
  if (init && PRESETS.some((p) => p.id === init.preset)) {
    loadPreset(init.preset, false);
    if (Number.isFinite(init.x0) && preset().movableX0) setX0(init.x0);
    if (Number.isFinite(init.L)) S.L = clamp(init.L, ...lBounds());
    if (Number.isFinite(init.eps)) S.eps = clamp(init.eps, EPS_MIN, EPS_MAX);
    if (Number.isFinite(init.delta)) S.delta = clamp(init.delta, DELTA_MIN, MAX_DELTA);
    if (Number.isFinite(init.holeVal) && preset().hasMovableDot) S.holeVal = clamp(init.holeVal, ...preset().holeRange);
    if (Number.isFinite(init.zoom)) S.zoom = clamp(init.zoom, 1, 12);
    S.reveal = init.reveal;
    S.showWedge = init.showWedge;
  } else {
    loadPreset("linear", false);
  }
  fillPresets();
  applyPalette(palName);
  camPlace();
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
    setEps,
    setDelta,
    setL,
    setX0,
    setZoom,
    loadPreset,
    D,
  };

  return {
    reset: () => {
      store.remove("state");
      S.reveal = true;
      S.showWedge = true;
      S.showHole = true;
      loadPreset("linear", false);
    },
    share,
    url: shareUrl,
  };
}
