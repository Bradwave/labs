// Attractor Lab XR · app.js
// Scena Three.js 3D, gioco del caos e livelli (Hutchinson), manipolazione diretta delle mappe 3D,
// ingressi WebXR (mani e controller), pannello flottante e interazione da schermo.
/* global THREE, IFS3D */
import * as Slider from "./xrslider.js";
import { GrabController, pinchUpdate } from "../../kit/xr/grab.js";
import { HandJoints } from "../../kit/xr/hands.js";
import { rendererOptions, startSession } from "../../kit/xr/renderer.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const S0 = 0.46; // scala iniziale del palco in XR (cubo unitario ~46 cm)
  const MAX_PTS = 500000;
  const MAX_INST = 32768;
  const MAX_LVL = 8;
  const BASE_POS = [0.68, -0.44, 0.68];

  // ---------- palette (condivisa con attractor-lab in apps.json) ----------
  const PAL = {
    light: {
      scene: "#FCF5FD",
      bg: "#E39BE6",
      card: "#FCF5FD",
      ink: "#2A0B2E",
      muted: "#6B4A70",
      accent: "#0B7F70",
      onaccent: "#FFFFFF",
      tile2: "#FFD23F",
      grid: "#D7B2DC",
      base: "#6B4A70",
    },
    dark: {
      scene: "#1E0A22",
      bg: "#1E0A22",
      card: "#2E1534",
      ink: "#F8E9FA",
      muted: "#C9A6CF",
      accent: "#3FD1B8",
      onaccent: "#1E0A22",
      tile2: "#E9B92A",
      grid: "#4E2756",
      base: "#C9A6CF",
    },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato dell'applicazione ----------
  const S = {
    preset: "tetra",
    maps: IFS3D.fromPreset("tetra"),
    sel: 0,
    method: "chaos", // "chaos" | "levels"
    playing: true,
    rate: "max", // "slow" (3/s) | "med" (12/s) | "fast" (60/s) | "max"
    maxPts: 250000,
    ptSize: 1.0,
    burnIn: 16,
    colorMode: "map", // "ink" | "map" | "blend"
    level: 4,
    seed: "tetra", // "cube" | "tetra" | "octa" | "frame"
    showBoxes: true,
    showGlyphs: true,
    showFrame: true,
    spin: false,
  };
  const ui = { xr: null, placed: false };

  let affines = [];
  let cdf = new Float64Array(0);
  let colorsRgb = [];
  let analysis = IFS3D.analyze(S.maps);
  let chaos = IFS3D.createChaosState();
  let ptCount = 0;
  let ptCursor = 0;
  let flashMap = -1;
  let flashTimer = 0;
  let rateAcc = 0;
  let levelCount = 1;
  let levelActual = 0;

  // ---------- THREE.js ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  let xrSession = null; // dichiarata qui: updateReadout e syncDom la leggono già all'avvio
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
  scene.add(camera);

  // Luci soffuse per dare volume ai solidi nel metodo Livelli
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x3b1f42, 0.85);
  scene.add(hemiLight);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
  dirLight.position.set(2.5, 4.0, 3.0);
  scene.add(dirLight);

  const floorGrid = new THREE.GridHelper(8, 16, 0x888888, 0x888888);
  floorGrid.material = new THREE.LineBasicMaterial({ color: C.grid, transparent: true, opacity: 0.55 });
  floorGrid.visible = false;
  scene.add(floorGrid);

  const stage = new THREE.Group();
  stage.userData.grab = { scalable: true, min: 0.14, max: 1.4 };
  stage.scale.setScalar(S0);
  stage.position.set(0, 1.1, -0.8);
  scene.add(stage);

  const spinG = new THREE.Group();
  stage.add(spinG);

  // ---------- cornice unitaria [−0,5, 0,5]³ ----------
  const unitEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxBufferGeometry(1, 1, 1));
  const frameMat = new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.32 });
  const frameLines = new THREE.LineSegments(unitEdgesGeo, frameMat);
  spinG.add(frameLines);

  // Piccola L di orientamento nella cornice unitaria
  function makeLGlyphGeo(scale) {
    const s = scale || 0.22;
    const pts = [
      // asta verticale Y
      -s * 0.6, -s, 0, -s * 0.6, s, 0,
      // braccio X in alto
      -s * 0.6, s, 0, s * 0.8, s, 0,
      // tacca centrale X (come la F del lab 2D)
      -s * 0.6, 0.05 * s, 0, s * 0.45, 0.05 * s, 0,
      // gamba Z per rendere visibile anche l'orientamento in profondità
      -s * 0.6, -s, 0, -s * 0.6, -s, s * 0.85,
    ];
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  }
  const unitGlyphMat = new THREE.LineBasicMaterial({ color: C.muted, transparent: true, opacity: 0.55 });
  const unitGlyph = new THREE.LineSegments(makeLGlyphGeo(0.24), unitGlyphMat);
  spinG.add(unitGlyph);

  // Cubo-base per spostare e scalare l'intera scultura in XR
  const baseBox = new THREE.Group();
  const baseFillMat = new THREE.MeshBasicMaterial({ color: C.base });
  const baseOutMat = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });
  baseBox.add(new THREE.Mesh(new THREE.BoxBufferGeometry(0.11, 0.11, 0.11), baseFillMat));
  const bOut = new THREE.Mesh(new THREE.BoxBufferGeometry(0.11, 0.11, 0.11), baseOutMat);
  bOut.scale.setScalar(1.16);
  baseBox.add(bOut);
  baseBox.position.set(...BASE_POS);
  stage.add(baseBox);

  // ---------- scatole delle mappe 3D ----------
  const boxesG = new THREE.Group();
  spinG.add(boxesG);
  const boxFillGeo = new THREE.BoxBufferGeometry(1, 1, 1);
  const mapGlyphGeo = makeLGlyphGeo(0.24);
  const knobGeo = new THREE.SphereBufferGeometry(0.036, 12, 10);
  const mapPool = [];
  const knobMeshes = [];

  for (let i = 0; i < IFS3D.MAX_MAPS; i++) {
    const g = new THREE.Group();
    g.rotation.order = "YXZ";
    g.visible = false;
    g.userData.mapIdx = i;
    g.userData.grab = { scalable: true, min: 0.05, max: 1.1 };

    const wireMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const wire = new THREE.LineSegments(unitEdgesGeo, wireMat);
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(boxFillGeo, fillMat);
    const glyphMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const glyph = new THREE.LineSegments(mapGlyphGeo, glyphMat);
    const knobMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.userData.mapIdx = i;
    const knobOut = new THREE.Mesh(knobGeo, baseOutMat);
    knobOut.scale.setScalar(1.22);
    knob.add(knobOut);

    g.add(fill, wire, glyph, knob);
    boxesG.add(g);
    mapPool.push({ g, wire, wireMat, fill, fillMat, glyph, glyphMat, knob, knobMat });
    knobMeshes.push(knob);
  }

  function syncMapBoxes() {
    for (let i = 0; i < IFS3D.MAX_MAPS; i++) {
      const slot = mapPool[i];
      const m = S.maps[i];
      slot.g.visible = S.showBoxes && !!m;
      if (!m) continue;
      slot.g.position.set(m.x, m.y, m.z);
      slot.g.rotation.set(m.rx, m.ry, m.rz, "YXZ");
      slot.g.scale.set(m.sx * (m.fx ? -1 : 1), m.sy * (m.fy ? -1 : 1), m.sz * (m.fz ? -1 : 1));
      // Mantiene il pomello centrale di dimensione costante (compensando la scala della scatola)
      const invS = 1 / Math.max(0.08, Math.cbrt(Math.abs(m.sx * m.sy * m.sz)));
      slot.knob.scale.set(
        (m.fx ? -1 : 1) * (m.sx > 0.05 ? invS * (Math.cbrt(Math.abs(m.sx * m.sy * m.sz)) / m.sx) : 1),
        (m.fy ? -1 : 1) * (m.sy > 0.05 ? invS * (Math.cbrt(Math.abs(m.sx * m.sy * m.sz)) / m.sy) : 1),
        (m.fz ? -1 : 1) * (m.sz > 0.05 ? invS * (Math.cbrt(Math.abs(m.sx * m.sy * m.sz)) / m.sz) : 1)
      );
      const isSel = i === S.sel;
      const isFlash = i === flashMap && flashTimer > 0;
      const col = isFlash ? C.tile2 : m.color;
      slot.wireMat.color.set(col);
      slot.wireMat.opacity = isFlash ? 1 : isSel ? 1 : 0.72;
      slot.fillMat.color.set(col);
      slot.fillMat.opacity = isFlash ? 0.32 : isSel ? 0.16 : 0.06;
      slot.glyphMat.color.set(col);
      slot.glyph.visible = S.showGlyphs;
      slot.knobMat.color.set(isSel ? C.tile2 : col);
    }
  }

  // ---------- nuvola di punti del gioco del caos ----------
  const ptPos = new Float32Array(MAX_PTS * 3);
  const ptCol = new Float32Array(MAX_PTS * 3);
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute("position", new THREE.BufferAttribute(ptPos, 3));
  ptGeo.setAttribute("color", new THREE.BufferAttribute(ptCol, 3));
  ptGeo.setDrawRange(0, 0);
  const ptMat = new THREE.PointsMaterial({ size: 0.012, vertexColors: true, sizeAttenuation: true });
  const ptCloud = new THREE.Points(ptGeo, ptMat);
  ptCloud.frustumCulled = false;
  spinG.add(ptCloud);
  // Caricamento parziale: solo i punti nuovi vanno alla GPU (updateRange), non i 12 MB dell'intero buffer.
  // L'intervallo sporco si accumula finché il renderer non carica (avviene prima di onBeforeRender);
  // con il giro del buffer circolare, o dopo una ricolorazione, si ricarica tutto.
  let ptLo = Infinity, ptHi = -1, ptAll = false;
  function markPts(lo, hi) {
    if (hi <= lo) return;
    if (lo < ptLo) ptLo = lo;
    if (hi > ptHi) ptHi = hi;
    flushPts();
  }
  function markAllPts() { ptAll = true; flushPts(); }
  function flushPts() {
    for (const a of [ptGeo.attributes.position, ptGeo.attributes.color]) {
      if (ptAll) a.updateRange.count = -1;
      else { a.updateRange.offset = ptLo * 3; a.updateRange.count = (ptHi - ptLo) * 3; }
      a.needsUpdate = true;
    }
  }
  ptCloud.onBeforeRender = () => { ptLo = Infinity; ptHi = -1; ptAll = false; };

  // Indicatori per la modalità lenta (salto del punto e burn-in)
  const jumpPos = new Float32Array(6);
  const jumpGeo = new THREE.BufferGeometry();
  jumpGeo.setAttribute("position", new THREE.BufferAttribute(jumpPos, 3));
  const jumpMat = new THREE.LineBasicMaterial({ color: C.tile2, transparent: true, opacity: 0.9 });
  const jumpLine = new THREE.Line(jumpGeo, jumpMat);
  jumpLine.visible = false;
  spinG.add(jumpLine);

  const curDotMat = new THREE.MeshBasicMaterial({ color: C.tile2 });
  const curDot = new THREE.Mesh(new THREE.SphereBufferGeometry(0.022, 12, 10), curDotMat);
  curDot.visible = false;
  spinG.add(curDot);

  const burnRingMat = new THREE.MeshBasicMaterial({ color: C.ink, wireframe: true });
  const burnRing = new THREE.Mesh(new THREE.SphereBufferGeometry(0.028, 10, 8), burnRingMat);
  burnRing.visible = false;
  spinG.add(burnRing);

  // ---------- metodo Livelli (InstancedMesh) ----------
  function makeSeedFrameGeo() {
    // Una L tridimensionale solida fatta da due parallelepipedi uniti
    const g1 = new THREE.BoxBufferGeometry(0.28, 0.92, 0.28);
    g1.translate(-0.24, 0, 0);
    const g2 = new THREE.BoxBufferGeometry(0.68, 0.26, 0.28);
    g2.translate(0.08, 0.33, 0);
    const p1 = g1.attributes.position.array,
      n1 = g1.attributes.normal.array,
      i1 = g1.index.array;
    const p2 = g2.attributes.position.array,
      n2 = g2.attributes.normal.array,
      i2 = g2.index.array;
    const pos = new Float32Array(p1.length + p2.length);
    pos.set(p1, 0);
    pos.set(p2, p1.length);
    const nrm = new Float32Array(n1.length + n2.length);
    nrm.set(n1, 0);
    nrm.set(n2, n1.length);
    const idx = new Uint16Array(i1.length + i2.length);
    idx.set(i1, 0);
    const off = p1.length / 3;
    for (let k = 0; k < i2.length; k++) idx[i1.length + k] = i2[k] + off;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g1.dispose();
    g2.dispose();
    return g;
  }

  const seedGeos = {
    cube: new THREE.BoxBufferGeometry(0.96, 0.96, 0.96),
    tetra: new THREE.TetrahedronBufferGeometry(0.64),
    octa: new THREE.OctahedronBufferGeometry(0.58),
    frame: makeSeedFrameGeo(),
  };
  const levelMeshes = {};
  const _tmpCol = new THREE.Color(1, 1, 1);
  const _tmpMat4 = new THREE.Matrix4();

  for (const key of Object.keys(seedGeos)) {
    const m = new THREE.InstancedMesh(seedGeos[key], new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX_INST);
    m.frustumCulled = false;
    // Pitfall Three.js r128: inizializzare instanceColor a capienza piena prima della prima compilazione dello shader
    m.count = MAX_INST;
    m.setColorAt(0, _tmpCol);
    m.count = 0;
    m.visible = false;
    spinG.add(m);
    levelMeshes[key] = m;
  }

  // ---------- ricostruzione matematica e aggiornamento ----------
  function compileMaps() {
    affines = S.maps.map(IFS3D.affine);
    cdf = IFS3D.buildCDF(S.maps);
    colorsRgb = S.maps.map((m) => IFS3D.hexToRgb01(m.color));
    analysis = IFS3D.analyze(S.maps);
    if (!S.maps.length) S.sel = -1;
    else if (S.sel < 0 || S.sel >= S.maps.length) S.sel = Math.max(0, S.maps.length - 1);
  }

  function clearChaos() {
    chaos = IFS3D.createChaosState();
    ptCount = 0;
    ptCursor = 0;
    ptGeo.setDrawRange(0, 0);
    jumpLine.visible = false;
    curDot.visible = false;
    burnRing.visible = false;
    flashMap = -1;
    flashTimer = 0;
  }

  function rebuildLevels() {
    if (!S.maps.length) {
      levelCount = 0;
      levelActual = 0;
      for (const key of Object.keys(levelMeshes)) {
        levelMeshes[key].count = 0;
        levelMeshes[key].visible = false;
      }
      return;
    }
    const res = IFS3D.buildLevels(S.maps, S.level, MAX_INST);
    levelCount = res.matrices.length;
    levelActual = res.depth;
    const inkRgb = IFS3D.hexToRgb01(C.accent);
    for (const key of Object.keys(levelMeshes)) {
      const mesh = levelMeshes[key];
      const active = S.method === "levels" && S.seed === key;
      mesh.visible = active;
      if (!active) continue;
      mesh.count = res.matrices.length;
      for (let i = 0; i < res.matrices.length; i++) {
        _tmpMat4.fromArray(res.matrices[i]);
        mesh.setMatrixAt(i, _tmpMat4);
        if (S.colorMode === "ink" || S.level === 0) {
          _tmpCol.setRGB(inkRgb[0], inkRgb[1], inkRgb[2]);
        } else {
          const c = colorsRgb[res.mapIndices[i] % colorsRgb.length] || inkRgb;
          _tmpCol.setRGB(c[0], c[1], c[2]);
        }
        mesh.setColorAt(i, _tmpCol);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function mapsChanged(keepPreset) {
    if (!keepPreset) S.preset = "custom";
    compileMaps();
    clearChaos();
    syncMapBoxes();
    if (S.method === "levels") {
      ptCloud.visible = false;
      rebuildLevels();
    } else {
      ptCloud.visible = true;
      for (const k of Object.keys(levelMeshes)) levelMeshes[k].visible = false;
      // In modalità Max disegna subito un primo lotto così la modifica è istantanea
      if (S.rate === "max") advanceChaos(3000, false);
    }
    syncDom();
    saveSoon();
  }

  function advanceChaos(count, showJump) {
    if (!S.maps.length || count <= 0) return;
    const cap = Math.min(MAX_PTS, S.maxPts);
    const inkRgb = IFS3D.hexToRgb01(C.accent);
    let dirty = false;
    let lastBurn = false;
    const start = ptCursor;
    let written = 0;
    IFS3D.stepChaos(S.maps, affines, cdf, colorsRgb, chaos, count, S.burnIn, null, (x, y, z, idx, cr, cg, cb, isBurn) => {
      lastBurn = isBurn;
      if (isBurn) return;
      const o = ptCursor * 3;
      ptPos[o] = x;
      ptPos[o + 1] = y;
      ptPos[o + 2] = z;
      if (S.colorMode === "ink") {
        ptCol[o] = inkRgb[0];
        ptCol[o + 1] = inkRgb[1];
        ptCol[o + 2] = inkRgb[2];
      } else if (S.colorMode === "map") {
        const mc = colorsRgb[idx];
        ptCol[o] = mc[0];
        ptCol[o + 1] = mc[1];
        ptCol[o + 2] = mc[2];
      } else {
        ptCol[o] = cr;
        ptCol[o + 1] = cg;
        ptCol[o + 2] = cb;
      }
      ptCursor = (ptCursor + 1) % cap;
      if (ptCount < cap) ptCount++;
      written++;
      dirty = true;
    });
    if (dirty) {
      if (start + written > cap) markAllPts(); // il buffer circolare ha fatto il giro
      else markPts(start, start + written);
      ptGeo.setDrawRange(0, ptCount);
    }
    if (showJump && chaos.lastMap >= 0) {
      jumpPos[0] = chaos.prevX;
      jumpPos[1] = chaos.prevY;
      jumpPos[2] = chaos.prevZ;
      jumpPos[3] = chaos.x;
      jumpPos[4] = chaos.y;
      jumpPos[5] = chaos.z;
      jumpGeo.attributes.position.needsUpdate = true;
      jumpLine.visible = true;
      curDot.position.set(chaos.x, chaos.y, chaos.z);
      burnRing.position.set(chaos.x, chaos.y, chaos.z);
      curDot.visible = !lastBurn;
      burnRing.visible = lastBurn;
      flashMap = chaos.lastMap;
      flashTimer = 0.25;
      syncMapBoxes();
    } else {
      jumpLine.visible = false;
      curDot.visible = false;
      burnRing.visible = false;
    }
  }

  // ---------- azioni condivise (DOM, tastiera, pannello XR) ----------
  function loadPreset(id) {
    const p = IFS3D.byId(id) || IFS3D.PRESETS[0];
    S.preset = p.id;
    S.maps = IFS3D.fromPreset(p.id);
    S.sel = 0;
    // Sceglie una forma iniziale coerente per i livelli
    if (p.id === "tetra") S.seed = "tetra";
    else if (p.id === "octa") S.seed = "octa";
    else S.seed = "cube";
    mapsChanged(true);
  }

  function maxReachableLevel() {
    const n = S.maps.length;
    if (n <= 1) return MAX_LVL;
    let count = 1,
      d = 0;
    while (d < MAX_LVL && count * n <= MAX_INST) {
      count *= n;
      d++;
    }
    return d;
  }

  function stepOnce() {
    S.playing = false;
    if (S.method === "chaos") {
      advanceChaos(1, true);
    } else {
      const top = maxReachableLevel();
      S.level = (S.level + 1) % (top + 1);
      rebuildLevels();
    }
    syncDom(true);
  }

  function addMap() {
    if (S.maps.length >= IFS3D.MAX_MAPS) return;
    const i = S.maps.length;
    S.maps.push(
      IFS3D.newMap(i, {
        x: (Math.random() - 0.5) * 0.45,
        y: (Math.random() - 0.5) * 0.45,
        z: (Math.random() - 0.5) * 0.45,
        sx: 0.42,
        sy: 0.42,
        sz: 0.42,
        p: 1 / (i + 1),
      })
    );
    S.sel = i;
    mapsChanged(false);
  }

  function delSelectedMap() {
    if (!S.maps.length) return;
    const idx = S.sel >= 0 && S.sel < S.maps.length ? S.sel : S.maps.length - 1;
    S.maps.splice(idx, 1);
    S.sel = S.maps.length ? Math.min(idx, S.maps.length - 1) : -1;
    mapsChanged(false);
  }

  function clearAllMaps() {
    if (!S.maps.length) return;
    S.maps = [];
    S.sel = -1;
    mapsChanged(false);
  }

  function cyclePreset(dir) {
    const o = IFS3D.PRESET_ORDER;
    const i = o.indexOf(S.preset);
    loadPreset(o[(((i < 0 ? 0 : i) + dir) % o.length + o.length) % o.length]);
  }

  const RATES = ["slow", "med", "fast", "max"];
  const COLORS = ["ink", "map", "blend"];
  const SEEDS = ["cube", "tetra", "octa", "frame"];
  const MAX_PTS_STEPS = [100000, 250000, 500000];

  function setMaxPts(v) {
    S.maxPts = clamp(v, 20000, MAX_PTS);
    if (ptCount > S.maxPts) {
      ptCount = S.maxPts;
      ptCursor %= S.maxPts;
      ptGeo.setDrawRange(0, ptCount);
    }
    syncDom(true);
  }

  const ACT = {
    play: () => {
      S.playing = !S.playing;
      syncDom(true);
    },
    step: stepOnce,
    clear: () => {
      if (S.method === "chaos") clearChaos();
      else {
        S.level = 0;
        rebuildLevels();
      }
      syncDom(true);
    },
    rate: () => {
      S.rate = RATES[(RATES.indexOf(S.rate) + 1) % RATES.length];
      syncDom();
    },
    method: () => {
      S.method = S.method === "chaos" ? "levels" : "chaos";
      mapsChanged(true);
    },
    prev: () => cyclePreset(-1),
    next: () => cyclePreset(1),
    boxes: () => {
      S.showBoxes = !S.showBoxes;
      syncMapBoxes();
      syncDom();
    },
    color: () => {
      S.colorMode = COLORS[(COLORS.indexOf(S.colorMode) + 1) % COLORS.length];
      mapsChanged(true);
    },
    seed: () => {
      S.seed = SEEDS[(SEEDS.indexOf(S.seed) + 1) % SEEDS.length];
      rebuildLevels();
      syncDom();
    },
    add: addMap,
    del: delSelectedMap,
    clearMaps: clearAllMaps,
    recenter: () => placeFromHead(),
  };

  // ---------- link, stato e salvataggio ----------
  function stateQuery() {
    if (S.preset !== "custom" && IFS3D.byId(S.preset)) {
      return `p=${encodeURIComponent(S.preset)}&meth=${S.method}&col=${S.colorMode}`;
    }
    if (!S.maps.length) return `meth=${S.method}&col=${S.colorMode}`;
    return `m=${encodeURIComponent(IFS3D.encodeMaps(S.maps))}&meth=${S.method}&col=${S.colorMode}`;
  }
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();

  function applyHash(str) {
    if (!str) return false;
    const q = new URLSearchParams(str.replace(/^#/, ""));
    const meth = q.get("meth");
    if (meth === "chaos" || meth === "levels") S.method = meth;
    const col = q.get("col");
    if (COLORS.includes(col)) S.colorMode = col;
    if (q.has("m")) {
      const dec = IFS3D.decodeMaps(q.get("m"));
      if (dec) {
        S.preset = "custom";
        S.maps = dec;
        S.sel = 0;
        mapsChanged(true);
        return true;
      }
    }
    if (q.has("p") && IFS3D.byId(q.get("p"))) {
      loadPreset(q.get("p"));
      return true;
    }
    return false;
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
        /* ignore */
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

  function saveFile() {
    const blob = new Blob([JSON.stringify(IFS3D.toJSON(S.maps), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `attractor-3d-${S.preset}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(t("saved"));
  }

  function loadFile() {
    $("fileInput").click();
  }

  $("fileInput").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const arr = JSON.parse(r.result);
        S.maps = IFS3D.fromJSON(arr);
        S.preset = "custom";
        S.sel = 0;
        mapsChanged(true);
        toast(t("loaded"));
      } catch (err) {
        toast(t("badFile"));
      }
    };
    r.readAsText(f);
    e.target.value = "";
  });

  // ---------- pannello flottante XR (canvas → texture, DESIGN.md §17) ----------
  const PW = 1024,
    PH = 640,
    PM = 0.72,
    PMH = (PM * PH) / PW;
  const pcv = document.createElement("canvas");
  pcv.width = PW;
  pcv.height = PH;
  const ptex = new THREE.CanvasTexture(pcv);
  ptex.anisotropy = 4;
  const panel = new THREE.Group();
  panel.rotation.order = "YXZ";
  panel.userData.grab = { scalable: true, min: 0.5, max: 1.8 };
  panel.visible = false;
  scene.add(panel);
  const pmesh = new THREE.Mesh(
    new THREE.PlaneBufferGeometry(PM, PMH),
    new THREE.MeshBasicMaterial({ map: ptex }) // opaco: la tela è piena (C.card), così il test di profondità scarta ciò che sta dietro
  );
  const pshadow = new THREE.Mesh(
    new THREE.PlaneBufferGeometry(PM, PMH),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 })
  );
  pshadow.position.set(0.008, -0.008, -0.004);
  // Barra di presa sotto il pannello (come la barra delle finestre su Quest e visionOS, nel nostro stile): inchiostro
  // con i segni di presa, diventa tile2 quando una mano è vicina; 1 mano sposta e ruota, 2 mani scalano
  const panelBar = new THREE.Group();
  const panelBarMat = new THREE.MeshBasicMaterial({ color: C.ink });
  panelBar.add(new THREE.Mesh(new THREE.BoxBufferGeometry(0.24, 0.028, 0.016), panelBarMat));
  const gripCv = document.createElement("canvas");
  gripCv.width = 256;
  gripCv.height = 32;
  {
    const g = gripCv.getContext("2d");
    g.fillStyle = "#fff";
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) g.fillRect(64 + i * 14, 8 + j * 12, 6, 6);
  }
  const gripMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gripCv), transparent: true, color: C.card });
  const grip = new THREE.Mesh(new THREE.PlaneBufferGeometry(0.24, 0.03), gripMat);
  grip.position.z = 0.0085;
  panelBar.add(grip);
  panelBar.position.set(0, -PMH / 2 - 0.032, 0.005);
  panel.add(pshadow, pmesh, panelBar);

  // Manopole dei cursori in rilievo: una scatoletta d'accento 1,2 cm davanti al pannello (la sua ombra è disegnata sul
  // pannello); avvicinata si ingrandisce, tenuta si abbassa a 5 mm e scivola sulla sua ombra, come la manopola 2D premuta
  const CAP_D = 0.008,
    capCv = document.createElement("canvas"),
    capTex = new THREE.CanvasTexture(capCv),
    capInk = new THREE.MeshBasicMaterial({ color: C.ink }),
    capFace = new THREE.MeshBasicMaterial({ map: capTex });
  capTex.anisotropy = 4;
  let capPal = "";
  const caps = {};
  function capFor(id) {
    if (!caps[id]) {
      const geo = new THREE.BoxBufferGeometry(Slider.CAP.W * (PM / PW), Slider.CAP.H * (PM / PW), CAP_D);
      caps[id] = new THREE.Mesh(geo, [capInk, capInk, capInk, capInk, capFace, capInk]);
      caps[id].renderOrder = 1;
      panel.add(caps[id]);
    }
    return caps[id];
  }

  // Adesivo del valore (DESIGN.md §6, cursore): mentre un cursore è tenuto, il valore sta sopra la manopola su un
  // adesivo che galleggia 1,5 cm davanti al pannello, storto di 4°, e compare con un piccolo rimbalzo.
  // L'origine della geometria è la punta dell'adesivo, così basta metterla sulla manopola.
  const MPP = PM / PW; // metri per pixel del pannello
  const STK = Slider.STICKER;
  const scv = document.createElement("canvas");
  scv.width = STK.W * STK.R;
  scv.height = STK.H * STK.R;
  const stex = new THREE.CanvasTexture(scv);
  stex.anisotropy = 4;
  const sgeo = new THREE.PlaneBufferGeometry(STK.W * MPP, STK.H * MPP);
  sgeo.translate(0, (STK.H / 2 - STK.TIP) * MPP, 0);
  const sticker = new THREE.Mesh(sgeo, new THREE.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false }));
  sticker.rotation.z = -4 * RAD;
  sticker.renderOrder = 2;
  sticker.visible = false;
  panel.add(sticker);
  const stk = { on: false, t0: 0, t1: 0, text: "", pal: "" };
  function stickerFrame(now) {
    if (!slHeld && !sticker.visible) return;
    if (slHeld) {
      const it = items.find((i) => i.id === slHeld),
        d = SL[slHeld],
        g = Slider.geom(it),
        cx = g.x0 + Slider.toP(d, d.get()) * (g.x1 - g.x0),
        txt = d.fmt(d.get());
      if (!stk.on) {
        stk.on = true;
        stk.t0 = now;
      }
      if (txt !== stk.text || palName !== stk.pal) {
        stk.text = txt;
        stk.pal = palName;
        Slider.drawSticker(scv, txt, C);
        stex.needsUpdate = true;
      }
      // la punta sulla manopola (che, tenuta, affonda di 2 px del cursore 2D)
      sticker.position.set((cx + 2 * Slider.K) / PW * PM - PM / 2, PMH / 2 - (g.capTop + 2 * Slider.K) / PH * PMH, 0.026);
    } else if (stk.on) {
      stk.on = false;
      stk.t1 = now;
    }
    const m = sticker.material;
    if (stk.on) {
      // cubic-bezier(0.34, 1.7, 0.64, 1) del kit, approssimata con un easeOutBack
      const x = reduceMotion() ? 1 : Math.min(1, (now - stk.t0) / 220),
        k = 2.6,
        e = 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
      sticker.scale.setScalar(0.6 + 0.4 * e);
      m.opacity = reduceMotion() ? 1 : Math.min(1, (now - stk.t0) / 100);
      sticker.visible = true;
    } else {
      const f = reduceMotion() ? 0 : 1 - (now - stk.t1) / 100;
      m.opacity = Math.max(0, f);
      if (f <= 0) sticker.visible = false;
    }
  }

  function capsFrame() {
    if (capPal !== palName) {
      capPal = palName;
      Slider.drawCapFace(capCv, C);
      capTex.needsUpdate = true;
      capInk.color.set(C.ink);
    }
    for (const it of items) {
      if (it.kind !== "slider") continue;
      const m = capFor(it.id),
        on = panel.visible && shown(it);
      m.visible = on;
      if (!on) continue;
      const d = SL[it.id],
        g = Slider.geom(it),
        held = slHeld === it.id,
        sink = held ? 2 * Slider.K : 0,
        cx = g.x0 + Slider.toP(d, d.get()) * (g.x1 - g.x0) + sink,
        cy = g.capTop + Slider.CAP.H / 2 + sink;
      m.position.set((cx / PW - 0.5) * PM, (0.5 - cy / PH) * PMH, (held ? 0.005 : 0.012) - CAP_D / 2);
      m.scale.setScalar(!held && pHover === it.id ? 1.12 : 1);
    }
  }

  const FONT = '700 {n}px "Space Mono", monospace';
  const pfont = (n) => FONT.replace("{n}", n);
  // Finestra del visore (DESIGN.md §17, prova in docs/kit-v1/claude_mockups.html): intestazione con il marchio e un
  // valore vivo, schede con icona (Mappe, Costruisci, Vista), corpo su 4 colonne con un solo pulsante d'accento (Avvia),
  // piè di pagina con lo stato. Avvia / Passo / Pulisci restano nella prima riga di ogni scheda.
  const BH = 74,
    SLH = 104, // riga dei cursori: etichetta + corpo del cursore del kit (Slider.BODY)
    W1 = 230,
    TAB_Y = 104,
    TAB_H = 64,
    BODY_Y = 188,
    R2 = 278,
    R3 = 368,
    R4 = 458,
    FOOT_Y = 552,
    HEAD_H = 96; // la fascia dell'intestazione si afferra anche per spostare la finestra
  const TABS = [
    ["maps", "target", "tab.maps"],
    ["build", "layers", "tab.build"],
    ["view", "sliders", "tab.view"],
  ];
  let xTab = "maps";
  // tab: la voce esiste solo in quella scheda; mode: solo in quel metodo (Caos / IFS)
  // kind: "tab" scheda, "seg" una metà di un segmentato, "slider" un cursore del kit, "label" solo testo
  const items = [
    ...TABS.map(([k, ic, lbl], i) => ({ id: "tab:" + k, kind: "tab", ic, lbl, x: 28 + i * 320, y: TAB_Y, w: 324, h: TAB_H })),
    { id: "play", focal: true, x: 28, y: BODY_Y, w: 476, h: BH },
    { id: "step", ic: "step", x: 520, y: BODY_Y, w: W1, h: BH },
    { id: "clear", ic: "reset", x: 766, y: BODY_Y, w: W1, h: BH },
    // Mappe: frattale (◀ nome ▶), una piastrella per mappa (+ per aggiungerne), poi le azioni sulle mappe
    { id: "prev", tab: "maps", x: 28, y: R2, w: 110, h: BH },
    { id: "next", tab: "maps", x: 150, y: R2, w: 110, h: BH },
    { id: "name", tab: "maps", kind: "label", x: 274, y: R2, w: 722, h: BH },
    { id: "del", tab: "maps", ic: "close", x: 28, y: R4, w: W1, h: BH },
    { id: "random", tab: "maps", x: 274, y: R4, w: W1, h: BH },
    { id: "clearMaps", tab: "maps", x: 520, y: R4, w: W1, h: BH },
    { id: "boxes", tab: "maps", x: 766, y: R4, w: W1, h: BH },
    // Costruisci: metodo, colore, velocità o forma, cursori
    { id: "mChaos", tab: "build", kind: "seg", x: 28, y: R2, w: 238, h: BH },
    { id: "mLevels", tab: "build", kind: "seg", x: 262, y: R2, w: 238, h: BH },
    { id: "color", tab: "build", x: 520, y: R2, w: W1, h: BH },
    { id: "rate", tab: "build", mode: "chaos", x: 766, y: R2, w: W1, h: BH },
    { id: "seed", tab: "build", mode: "levels", x: 766, y: R2, w: W1, h: BH },
    { id: "slSize", kind: "slider", tab: "build", mode: "chaos", x: 28, y: R3, w: 460, h: SLH },
    { id: "slPts", kind: "slider", tab: "build", mode: "chaos", x: 536, y: R3, w: 460, h: SLH },
    { id: "slLvl", kind: "slider", tab: "build", mode: "levels", x: 28, y: R3, w: 968, h: SLH },
    // Vista: interruttori e ricentra
    { id: "glyphs", tab: "view", x: 28, y: R2, w: W1, h: BH },
    { id: "frame", tab: "view", x: 274, y: R2, w: W1, h: BH },
    { id: "spin", tab: "view", x: 520, y: R2, w: W1, h: BH },
    { id: "recenter", tab: "view", x: 766, y: R2, w: W1, h: BH },
  ];
  const shown = (it) => (!it.tab || it.tab === xTab) && (!it.mode || it.mode === S.method);
  // I cursori del pannello: stessi limiti, passi e valori iniziali dei cursori della pagina 2D (index.html)
  const SL = {
    slSize: { lbl: "x.size", min: 0.2, max: 4, step: 0.1, def: 1, get: () => S.ptSize, fmt: (v) => "×" + fmtNum(v, 1),
      set: (v) => { S.ptSize = v; syncDom(true); } },
    slPts: { lbl: "x.pts", min: 20000, max: MAX_PTS, step: 10000, def: 250000, get: () => S.maxPts, fmt: (v) => Math.round(v / 1000) + "k",
      set: (v) => setMaxPts(v) },
    slLvl: { lbl: "x.iter", min: 0, max: MAX_LVL, step: 1, def: 4, get: () => S.level,
      fmt: (v) => (levelActual < v ? `${levelActual} (max)` : String(v)),
      set: (v) => { S.playing = false; S.level = v; rebuildLevels(); syncDom(true); } },
  };
  let slHeld = null; // id del cursore tenuto (da una mano o da un controller)
  let pSig = "",
    pHover = null;

  // Piastrelle delle mappe (riga R3 della scheda Mappe): fino a 11 in una riga, oltre su due righe più basse
  function mapTiles() {
    const n = S.maps.length + 1, // + la piastrella per aggiungere
      rows = n > 12 ? 2 : 1,
      per = Math.ceil(n / rows),
      gap = 12,
      w = Math.min(120, Math.floor((968 - (per - 1) * gap) / per)),
      h = rows === 1 ? BH : (BH - gap) / 2;
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / per),
        k = i % per;
      out.push({ id: i < S.maps.length ? "selMap" : "add", idx: i, x: 28 + k * (w + gap), y: R3 + r * (h + gap), w, h });
    }
    return out;
  }

  // Marchio a tessere (come h1.word in index.html: a t t r a c t o r + lab + xr)
  const WORD = [["a", "k"], ["t", ""], ["t", "a"], ["r", ""], ["a", "b"], ["c", ""], ["t", "a"], ["o", "b"], ["r", "k"]];
  function drawWordmark(c, x, y, s) {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = pfont(Math.round(s * 0.62));
    WORD.forEach(([ch, role], i) => {
      const tx = x + i * (s - 4);
      c.fillStyle = role === "a" ? C.accent : role === "b" ? C.tile2 : role === "k" ? C.ink : C.card;
      c.fillRect(tx, y, s, s);
      c.strokeStyle = C.ink;
      c.lineWidth = 4;
      c.strokeRect(tx + 2, y + 2, s - 4, s - 4);
      c.fillStyle = role === "a" ? C.onaccent : role === "b" ? "#111" : role === "k" ? C.card : C.ink;
      c.fillText(ch, tx + s / 2, y + s / 2 + 1);
    });
    let bx = x + WORD.length * (s - 4) + 10;
    c.font = pfont(Math.round(s * 0.42));
    for (const tag of ["lab", "xr"]) {
      const tw = c.measureText(tag).width + 16,
        th = Math.round(s * 0.6);
      c.fillStyle = C.ink;
      c.fillRect(bx, y + s - th, tw, th);
      c.fillStyle = C.card;
      c.fillText(tag, bx + tw / 2, y + s - th / 2 + 1);
      bx += tw + 8;
    }
  }

  // Un pulsante: o = { label, ic (nome di un'icona del kit), on (inchiostro), focal (accento con ombra), off (spento) }
  function drawBtn(c, it, o) {
    const hov = !o.off && pHover === it.id,
      fill = o.focal ? C.accent : o.on ? C.ink : C.card,
      fg = o.focal ? C.onaccent : o.on ? C.card : C.ink;
    c.save();
    if (o.off) c.globalAlpha = 0.4;
    if (o.focal) {
      c.fillStyle = C.ink;
      c.fillRect(it.x + 7, it.y + 7, it.w, it.h);
    }
    c.fillStyle = fill;
    c.fillRect(it.x, it.y, it.w, it.h);
    c.strokeStyle = C.ink;
    c.lineWidth = hov ? 8 : 4;
    c.strokeRect(it.x + c.lineWidth / 2, it.y + c.lineWidth / 2, it.w - c.lineWidth, it.h - c.lineWidth);
    c.font = pfont(o.label && o.label.length > 11 ? 22 : 26);
    c.textBaseline = "middle";
    const isz = 30,
      tw = o.label ? Math.min(c.measureText(o.label).width, it.w - (o.ic ? isz + 34 : 20)) : 0,
      gap = o.ic && o.label ? 12 : 0,
      x0 = it.x + (it.w - ((o.ic ? isz : 0) + gap + tw)) / 2,
      cy = it.y + it.h / 2;
    if (o.ic) Slider.drawIcon(c, kit.icon(o.ic), x0, cy - isz / 2, isz, fg);
    if (o.tri) {
      // ◀ ▶ disegnati, non caratteri
      const d = o.tri,
        mx = it.x + it.w / 2;
      c.fillStyle = fg;
      c.beginPath();
      c.moveTo(mx - 11 * d, cy - 15);
      c.lineTo(mx + 11 * d, cy);
      c.lineTo(mx - 11 * d, cy + 15);
      c.closePath();
      c.fill();
    }
    if (o.label) {
      c.fillStyle = fg;
      c.textAlign = "left";
      c.fillText(o.label, x0 + (o.ic ? isz + gap : 0), cy + 1, tw);
    }
    c.restore();
  }

  // Una scheda come quelle del kit: chiuse nel colore della pagina con le parole sbiadite; quella aperta è carta,
  // senza bordo in basso (si unisce alla pagina) e con l'angolo in alto a destra piegato (l'orecchia del kit)
  const FOLD = 26;
  function drawTab(c, it, on) {
    const { x, y, w, h } = it,
      hov = !on && pHover === it.id,
      label = t(it.lbl);
    c.save();
    if (on) {
      c.beginPath();
      c.moveTo(x, y + h);
      c.lineTo(x, y);
      c.lineTo(x + w - FOLD, y);
      c.lineTo(x + w, y + FOLD);
      c.lineTo(x + w, y + h);
      c.closePath();
      c.fillStyle = C.card;
      c.fill();
      // bordi: sinistra, alto, destra (sotto niente)
      c.fillStyle = C.ink;
      c.fillRect(x, y, 4, h);
      c.fillRect(x, y, w - FOLD, 4);
      c.fillRect(x + w - 4, y + FOLD, 4, h - FOLD);
      // il lembo: il retro della carta, un po' più scuro, con la linea della piega
      c.beginPath();
      c.moveTo(x + w - FOLD, y);
      c.lineTo(x + w - FOLD, y + FOLD);
      c.lineTo(x + w, y + FOLD);
      c.closePath();
      c.fillStyle = Slider.mix(C.card, C.ink, 0.78);
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = C.ink;
      c.lineJoin = "miter";
      c.beginPath();
      c.moveTo(x + w - FOLD + 2, y);
      c.lineTo(x + w - FOLD + 2, y + FOLD - 2);
      c.lineTo(x + w, y + FOLD - 2);
      c.moveTo(x + w - FOLD, y + 1);
      c.lineTo(x + w - 1, y + FOLD);
      c.stroke();
    } else {
      c.fillStyle = C.bg;
      c.fillRect(x, y + 6, w, h - 10);
      // il bordo in basso coincide con il bordo della pagina
      const lw = hov ? 8 : 4;
      c.strokeStyle = C.ink;
      c.lineWidth = lw;
      c.strokeRect(x + lw / 2, y + 6 + lw / 2, w - lw, h - 6 - lw);
    }
    const fg = on ? C.ink : Slider.mix(C.ink, C.bg, 0.55);
    c.font = pfont(26);
    c.textBaseline = "middle";
    c.textAlign = "left";
    const tw = c.measureText(label).width,
      x0 = x + (w - (on ? FOLD / 2 : 0) - (30 + 12 + tw)) / 2,
      cy = y + (on ? h / 2 : h / 2 + 4);
    Slider.drawIcon(c, kit.icon(it.ic), x0, cy - 15, 30, fg);
    c.fillStyle = fg;
    c.fillText(label, x0 + 42, cy + 1);
    c.restore();
  }

  function drawPanel() {
    const c = pcv.getContext("2d");
    c.clearRect(0, 0, PW, PH);
    c.fillStyle = C.card;
    c.fillRect(0, 0, PW, PH);
    c.strokeStyle = C.ink;
    c.lineWidth = 8;
    // dietro le schede il colore della pagina (come nella pagina 2D: le schede stanno sopra la scheda aperta)
    c.fillStyle = C.bg;
    c.fillRect(0, 0, PW, TAB_Y + TAB_H);
    c.fillStyle = C.ink;
    c.fillRect(0, TAB_Y + TAB_H - 4, PW, 4);
    c.strokeRect(4, 4, PW - 8, PH - 8);

    // Intestazione: marchio a sinistra, la dimensione (valore vivo) e il frattale a destra
    drawWordmark(c, 28, 26, 46);
    c.textBaseline = "alphabetic";
    c.textAlign = "right";
    c.fillStyle = C.ink;
    c.font = pfont(40);
    c.fillText(analysis.dim !== null ? `d = ${fmtNum(analysis.dim, 3)}` : "d = —", PW - 28, 58);
    c.fillStyle = palName === "dark" ? C.muted : C.ink;
    c.font = pfont(21);
    c.fillText(S.preset === "custom" ? t("custom") : t("pr." + S.preset), PW - 28, 86, 420);

    const isChaos = S.method === "chaos";
    for (const it of items) {
      if (!shown(it)) continue;
      if (it.kind === "tab") {
        drawTab(c, it, it.id === "tab:" + xTab);
        continue;
      }
      if (it.kind === "slider") {
        const d = SL[it.id];
        Slider.drawSlider(c, it, {
          label: t(d.lbl),
          value: d.fmt(d.get()),
          p: Slider.toP(d, d.get()),
          d: Slider.toP(d, d.def),
          held: slHeld === it.id,
          hover: pHover === it.id,
          dark: palName === "dark",
          raised: true,
          C: { card: C.card, ink: C.ink, muted: C.muted, accent: C.accent },
        });
        continue;
      }
      if (it.kind === "label") {
        // il nome del frattale: testo in una cornice sottile, non un pulsante
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.strokeRect(it.x + 1.5, it.y + 1.5, it.w - 3, it.h - 3);
        c.fillStyle = C.ink;
        c.font = pfont(26);
        c.textAlign = "left";
        c.textBaseline = "middle";
        c.fillText(S.preset === "custom" ? t("custom") : t("pr." + S.preset), it.x + 22, it.y + it.h / 2 + 1, it.w - 44);
        continue;
      }
      const rateLbl = S.rate === "slow" ? "3/s" : S.rate === "med" ? "12/s" : S.rate === "fast" ? "60/s" : t("rate.max");
      const o =
        {
          play: { label: t(S.playing ? "x.pause" : "x.play"), ic: S.playing ? "pause" : "play", focal: true },
          step: { label: t("x.step"), ic: "step" },
          clear: { label: t("x.clear"), ic: "reset" },
          prev: { tri: -1 },
          next: { tri: 1 },
          del: { label: t("x.del"), ic: "close", off: !S.maps.length },
          random: { label: t("btn.random") , off: S.maps.length === 0 },
          clearMaps: { label: t("x.clearMaps"), off: !S.maps.length },
          boxes: { label: t("x.boxes"), on: S.showBoxes },
          mChaos: { label: t("x.chaos"), on: isChaos },
          mLevels: { label: t("x.levels"), on: !isChaos },
          color: { label: t("col." + S.colorMode), ic: "palette" },
          rate: { label: rateLbl },
          seed: { label: t("seed." + S.seed) },
          glyphs: { label: t("x.glyphs"), on: S.showGlyphs },
          frame: { label: t("x.frame"), on: S.showFrame },
          spin: { label: t("x.spin"), on: S.spin },
          recenter: { label: t("x.recenter") },
        }[it.id] || { label: it.id };
      drawBtn(c, it, o);
    }

    // Piastrelle delle mappe: colore e numero; quella in modifica piena d'inchiostro; + tratteggiata per aggiungerne
    if (xTab === "maps") {
      for (const tl of mapTiles()) {
        const hov = pHover === (tl.id === "add" ? "add" : "map" + tl.idx);
        if (tl.id === "add") {
          const off = S.maps.length >= IFS3D.MAX_MAPS;
          c.save();
          if (off) c.globalAlpha = 0.35;
          c.strokeStyle = C.ink;
          c.lineWidth = hov ? 6 : 4;
          c.setLineDash([12, 8]);
          c.strokeRect(tl.x + 2, tl.y + 2, tl.w - 4, tl.h - 4);
          c.setLineDash([]);
          const mx = tl.x + tl.w / 2,
            my = tl.y + tl.h / 2,
            r = Math.min(14, tl.h / 3);
          c.fillStyle = C.ink;
          c.fillRect(mx - r, my - 2.5, 2 * r, 5);
          c.fillRect(mx - 2.5, my - r, 5, 2 * r);
          c.restore();
          continue;
        }
        const m = S.maps[tl.idx],
          sel = tl.idx === S.sel;
        c.fillStyle = sel ? C.ink : C.card;
        c.fillRect(tl.x, tl.y, tl.w, tl.h);
        c.strokeStyle = C.ink;
        c.lineWidth = hov ? 7 : 4;
        c.strokeRect(tl.x + c.lineWidth / 2, tl.y + c.lineWidth / 2, tl.w - c.lineWidth, tl.h - c.lineWidth);
        const sq = Math.min(26, tl.h - 26),
          label = String(tl.idx + 1);
        c.font = pfont(tl.h < 50 ? 20 : 26);
        const tw = c.measureText(label).width,
          x0 = tl.x + (tl.w - (sq + 8 + tw)) / 2,
          cy = tl.y + tl.h / 2;
        c.fillStyle = m.color;
        c.fillRect(x0, cy - sq / 2, sq, sq);
        c.strokeStyle = sel ? C.card : C.ink;
        c.lineWidth = 3;
        c.strokeRect(x0 - 1.5, cy - sq / 2 - 1.5, sq + 3, sq + 3);
        c.fillStyle = sel ? C.card : C.ink;
        c.textAlign = "left";
        c.textBaseline = "middle";
        c.fillText(label, x0 + sq + 8, cy + 1);
      }
    }

    // Piè di pagina: stato a sinistra, contrazione a destra
    c.fillStyle = C.ink;
    c.fillRect(8, FOOT_Y, PW - 16, 4);
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillStyle = C.muted;
    c.font = pfont(21);
    const fy = FOOT_Y + (PH - 8 - FOOT_Y) / 2 + 2;
    const stat = isChaos
      ? `${ptCount.toLocaleString()}/${Math.round(S.maxPts / 1000)}k ${t("rd.pts")} · ${S.maps.length} ${t("an.maps").toLowerCase()}`
      : `${t("rd.lvl")} ${levelActual} (${levelCount.toLocaleString()} ${t("rd.copies")}) · ${S.maps.length} ${t("an.maps").toLowerCase()}`;
    c.fillText(stat, 28, fy, 470);
    const maxR = analysis.per.length ? Math.max(...analysis.per.map((q) => q.max)) : 0;
    c.textAlign = "right";
    c.fillStyle = analysis.expanding.length ? (palName === "dark" ? "#FF7C60" : "#E2412A") : C.accent;
    c.fillText(
      !S.maps.length
        ? t("p.noMaps")
        : analysis.expanding.length
          ? t("an.exp", { list: analysis.expanding.map((i) => i + 1).join(", ") })
          : t("an.ok", { r: fmtNum(maxR, 2) }),
      PW - 28,
      fy,
      470
    );
    ptex.needsUpdate = true;
  }

  const panelSig = () =>
    [
      xTab,
      S.preset,
      S.maps.length,
      S.sel,
      S.playing,
      S.method,
      S.rate,
      S.maxPts,
      S.ptSize,
      S.seed,
      S.colorMode,
      S.showBoxes,
      S.showGlyphs,
      S.showFrame,
      S.spin,
      S.level,
      Math.floor(ptCount / 2000),
      analysis.dim,
      analysis.expanding.length,
      palName,
      pHover,
      slHeld,
      levelActual,
      t("x.play"),
    ].join("|");

  function itemAt(u, v) {
    const px = u * PW,
      py = (1 - v) * PH;
    const inBox = (it) => px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h;
    const btn = items.find((it) => shown(it) && it.kind !== "label" && inBox(it));
    if (btn) return btn;
    if (xTab === "maps") {
      const tl = mapTiles().find(inBox);
      if (tl) return tl.id === "add" ? { ...tl, id: "add" } : { ...tl, id: "map" + tl.idx, map: tl.idx };
    }
    return null;
  }

  // Spenti: nessuna azione e nessun suono
  const panelOff = (id) =>
    (["del", "clearMaps", "random"].includes(id) && !S.maps.length) || (id === "add" && S.maps.length >= IFS3D.MAX_MAPS);
  // Interruttori: dopo la pressione suonano on / off secondo lo stato nuovo (come i .tg del kit)
  const PANEL_TG = { boxes: () => S.showBoxes, mChaos: () => S.method === "chaos", mLevels: () => S.method === "levels" };
  // Ogni pressione sul pannello ha il suo suono, come nella pagina 2D: scheda → page, interruttore → on/off, il resto
  // → tap. Torna il nome del suono (per l'impulso del controller); le voci che premono un pulsante della pagina 2D
  // (Vista, Casuale) suonano già lì, dal kit.
  // Le voci della scheda Vista usano gli stessi interruttori della pagina 2D (uno stato, un posto)
  const VIEW_TG = { glyphs: "tgGlyphs", frame: "tgFrame", spin: "tgSpin" };
  function runPanelItem(it) {
    if (!it || panelOff(it.id)) return null;
    let cue = "tap";
    if (it.kind === "tab") {
      const k = it.id.slice(4);
      if (k === xTab) return null;
      xTab = k;
      cue = "page";
    } else if (it.map != null) {
      S.sel = it.map;
      syncMapBoxes();
      syncDom();
      cue = "pick";
    } else if (it.id === "mChaos" || it.id === "mLevels") {
      if ((it.id === "mLevels") !== (S.method === "levels")) ACT.method();
      cue = "on";
    } else if (VIEW_TG[it.id]) {
      $(VIEW_TG[it.id]).click();
      return S[{ glyphs: "showGlyphs", frame: "showFrame", spin: "spin" }[it.id]] ? "on" : "off";
    } else if (it.id === "random") {
      $("randBtn").click();
      return "tap";
    } else if (ACT[it.id]) {
      ACT[it.id]();
      if (PANEL_TG[it.id]) cue = PANEL_TG[it.id]() ? "on" : "off";
    }
    sound(cue);
    return cue;
  }

  const _rc = new THREE.Raycaster(),
    _pl = new THREE.Vector3();
  function rayPanel(o, d) {
    if (!panel.visible) return null;
    _rc.set(o, d);
    _rc.far = 3;
    const h = _rc.intersectObject(pmesh)[0];
    return h && h.uv ? { u: h.uv.x, v: h.uv.y, d: h.distance } : null;
  }
  function tipPanel(p) {
    if (!panel.visible) return null;
    _pl.copy(p);
    pmesh.worldToLocal(_pl);
    if (Math.abs(_pl.x) > PM / 2 || Math.abs(_pl.y) > PMH / 2) return null;
    return { u: _pl.x / PM + 0.5, v: _pl.y / PMH + 0.5, z: _pl.z };
  }

  // ---------- cursori del pannello: presa, trascinamento, scatti ----------
  // Come la guardia dei cursori del kit al tatto: si prende solo partendo dal cursore (raggio + grilletto, dito che
  // tocca il pannello, o pizzico vicino), e il valore si muove solo dopo 5 mm di lato. Non salta mai dove si tocca:
  // la manopola resta sotto la mano (scarto fissato alla presa), anche tornando indietro da oltre un estremo.
  // Ogni ventesimo un tic (più acuto verso l'alto) e una vibrazione breve del controller; agli estremi un colpo.
  const _sl = new THREE.Vector3(),
    _sd = new THREE.Vector3();
  let lastTick = 0;
  function panelLocal(p) {
    return pmesh.worldToLocal(_sl.copy(p));
  }
  // u (0–1 lungo il pannello) dove il raggio incontra il piano del pannello, anche fuori dal pannello
  function rayU(o, d) {
    const lo = pmesh.worldToLocal(_sl.copy(o)).clone();
    const ld = pmesh.worldToLocal(_sd.copy(o).add(d)).sub(lo);
    if (Math.abs(ld.z) < 1e-6) return null;
    const k = -lo.z / ld.z;
    return k > 0 ? (lo.x + k * ld.x) / PM + 0.5 : null;
  }
  function slStart(s, it, u, mode) {
    const d = SL[it.id],
      g = Slider.geom(it),
      p = Slider.toP(d, d.get());
    s.sl = { id: it.id, mode, us: u, off: (g.x0 + p * (g.x1 - g.x0)) / PW - u, moved: false, det: Math.round(p * 20) };
    s.eng = "sl";
    slHeld = it.id;
    buzz(s, 0.3, 20);
  }
  function slMove(s, u) {
    const h = s.sl;
    if (!h || u == null || !isFinite(u)) return;
    if (!h.moved && Math.abs(u - h.us) * PM < 0.005) return;
    h.moved = true;
    const it = items.find((i) => i.id === h.id),
      d = SL[h.id],
      g = Slider.geom(it),
      v = Slider.fromP(d, clamp(((u + h.off) * PW - g.x0) / (g.x1 - g.x0), 0, 1));
    if (v !== d.get()) d.set(v);
    const p = Slider.toP(d, d.get()),
      det = Math.round(p * 20);
    if (det === h.det) return;
    h.det = det;
    const now = performance.now();
    if (p <= 0 || p >= 1) {
      sound("stop");
      buzz(s, 0.7, 25);
    } else if (now - lastTick > 30) {
      lastTick = now;
      sound("tick", p);
      buzz(s, 0.15, 6);
    }
  }
  function slEnd(s) {
    s.sl = null;
    s.eng = null;
    if (!SRC.some((o) => o.eng === "sl")) slHeld = null;
  }
  // un frame di una sorgente che tiene un cursore: segue la mano o il raggio, lascia quando la presa finisce
  function slFollow(s) {
    if (s.kind === "controller") {
      if (!s.down) slEnd(s);
      else slMove(s, rayU(s.rayO, s.rayD));
      return;
    }
    const pinch = s.sl.mode === "pinch",
      l = panelLocal(pinch ? s.pos : s.tip);
    if (!pinch) s.tipZ = l.z;
    // il dito si stacca dal pannello (4 cm), o il pizzico si apre
    if (pinch ? !s.pinch : l.z > 0.04) slEnd(s);
    else slMove(s, l.x / PM + 0.5);
  }

  // ---------- sorgenti WebXR: mani e controller ----------
  const ctrls = [renderer.xr.getController(0), renderer.xr.getController(1)];
  const grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];
  const hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];
  const GP = { TRIG: 0, GRIP: 1 };
  const SRC = [0, 1].map((i) => ({
    i,
    kind: null,
    gp: null,
    handed: null,
    active: false,
    pos: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    rayO: new THREE.Vector3(),
    rayD: new THREE.Vector3(),
    pinch: false,
    down: false,
    prevDown: false,
    eng: null,
    tipZ: 1,
  }));

  const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.2)]);
  const rays = [0, 1].map(() => new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xf8e9fa, transparent: true, opacity: 0.55 })));
  [0, 1].forEach((i) => {
    scene.add(ctrls[i], grips[i], hands[i]);
    ctrls[i].add(rays[i]);
    rays[i].visible = false;
    ctrls[i].addEventListener("connected", (e) => {
      const s = SRC[i];
      s.kind = e.data && e.data.hand ? "hand" : "controller";
      s.gp = (e.data && e.data.gamepad) || null;
      s.handed = (e.data && e.data.handedness) || null;
    });
    ctrls[i].addEventListener("disconnected", () => {
      const s = SRC[i];
      s.kind = null;
      s.gp = null;
      s.eng = null;
      s.active = false;
    });
  });

  const jointMat = new THREE.MeshBasicMaterial({ color: 0xf8e9fa }),
    handJoints = hands.map((h) => new HandJoints(THREE, h, jointMat)), // kit/xr: un InstancedMesh per mano
    _hf = new THREE.Vector3(), _hs = new THREE.Vector3(), _hu = new THREE.Vector3(), _hm = new THREE.Matrix4();
  function readSource(s) {
    s.active = false;
    s.prevDown = s.down;
    s.down = false;
    if (s.kind === "hand") {
      const J = hands[s.i].joints || {};
      const th = J["thumb-tip"],
        ix = J["index-finger-tip"];
      if (!th || !ix || !th.visible || !ix.visible) return;
      handJoints[s.i].update();
      s.pinch = pinchUpdate(s.pinch, th.position.distanceTo(ix.position));
      s.tip.copy(ix.position);
      s.pos.copy(th.position).add(ix.position).multiplyScalar(0.5);
      const wr = J["wrist"], mm = J["middle-finger-metacarpal"], im = J["index-finger-metacarpal"], pm = J["pinky-finger-metacarpal"];
      if (wr && mm && im && pm && wr.visible && mm.visible && im.visible && pm.visible) {
        _hf.copy(mm.position).sub(wr.position).normalize();
        _hs.copy(im.position).sub(pm.position); _hs.addScaledVector(_hf, -_hs.dot(_hf)).normalize();
        _hu.crossVectors(_hf, _hs); s.quat.setFromRotationMatrix(_hm.makeBasis(_hs, _hu, _hf));
      }
      s.down = s.pinch;
      s.active = true;
    } else if (s.kind === "controller" && s.gp) {
      const b = s.gp.buttons || [];
      const trig = !!(b[GP.TRIG] && b[GP.TRIG].pressed);
      const grip = !!(b[GP.GRIP] && b[GP.GRIP].pressed);
      grips[s.i].getWorldPosition(s.pos);
      grips[s.i].getWorldQuaternion(s.quat);
      ctrls[s.i].getWorldPosition(s.rayO);
      s.rayD.set(0, 0, -1).transformDirection(ctrls[s.i].matrixWorld);
      s.tip.copy(s.rayO).addScaledVector(s.rayD, 0.03);
      s.down = trig || grip;
      s.active = grips[s.i].visible !== false;
    }
  }

  function buzz(s, k, ms) {
    const gp = s.gp;
    if (!gp || s.kind !== "controller") return;
    try {
      const a = gp.hapticActuators && gp.hapticActuators[0];
      if (a && a.pulse) a.pulse(k, ms);
    } catch (e) {
      /* non supportata */
    }
  }

  // Tre GrabController: scena intera (cubo-base), scatole-mappa, e pannello flottante (barra gialla sotto)
  const stageGrab = new GrabController(THREE, {});
  const mapGrab = new GrabController(THREE, {});
  const panelGrab = new GrabController(THREE, {});
  const grabSrc = (p) => SRC.map((s) => ({ id: p + s.i, active: false, pinching: false, pos: s.pos, quat: s.quat }));
  const stageSrc = grabSrc("s"), panelSrc = grabSrc("p"), mapSrc = grabSrc("m");
  const pickStage = () => stage, pickPanel = () => panel;
  let mapPick = null;
  const pickMap = () => mapPick;
  const _wpos = new THREE.Vector3();
  const _barLoc = new THREE.Vector3();

  function nearPanelBar(worldPos) {
    if (!panel.visible) return false;
    _barLoc.copy(worldPos);
    panelBar.worldToLocal(_barLoc);
    // Zona generosa attorno alla barra di presa del pannello (in coordinate locali della barra)
    return Math.abs(_barLoc.x) < 0.16 && Math.abs(_barLoc.y) < 0.06 && Math.abs(_barLoc.z) < 0.07;
  }

  function nearestGrabbable(worldPos) {
    // La barra del pannello ha priorità quando la mano è proprio lì
    if (nearPanelBar(worldPos)) return { kind: "panel" };
    const reach = 0.08 + 0.16 * stage.scale.x;
    let best = null,
      bd = reach;
    // Controlla prima il cubo-base
    baseBox.getWorldPosition(_wpos);
    const db = _wpos.distanceTo(worldPos);
    if (db < bd) {
      bd = db;
      best = { kind: "base" };
    }
    // Poi controlla i centri delle scatole-mappa visibili
    if (S.showBoxes) {
      for (let i = 0; i < S.maps.length; i++) {
        mapPool[i].g.getWorldPosition(_wpos);
        const dm = _wpos.distanceTo(worldPos);
        if (dm < bd) {
          bd = dm;
          best = { kind: "map", idx: i };
        }
      }
    }
    return best;
  }

  function xrInput(now, dt) {
    if (!ui.placed) placeFromHead();
    SRC.forEach(readSource);
    pHover = null;
    let nearBase = false;
    let nearBar = false;

    for (const s of SRC) {
      rays[s.i].visible = s.active && s.kind === "controller";
      if (!s.active) {
        if (s.eng === "sl") slEnd(s);
        s.eng = null;
        continue;
      }
      if (s.eng === "sl") {
        if (s.kind === "controller") {
          const h = rayPanel(s.rayO, s.rayD);
          rays[s.i].scale.z = h ? h.d / 1.2 : 1;
        }
        slFollow(s);
        if (s.eng === "sl") {
          pHover = slHeld;
          continue;
        }
      }
      // Interazione col pannello flottante
      let hit = null;
      if (s.kind === "controller") {
        const h = rayPanel(s.rayO, s.rayD);
        if (h) {
          hit = h;
          rays[s.i].scale.z = h.d / 1.2;
        } else rays[s.i].scale.z = 1;
      } else if (s.kind === "hand" && !s.pinch) {
        const h = tipPanel(s.tip);
        if (h && h.z > -0.02 && h.z < 0.08) hit = h;
      }
      const it = hit ? itemAt(hit.u, hit.v) : null;
      if (it) pHover = it.id;
      const rising = s.down && !s.prevDown;
      if (s.kind === "controller" && rising && it) {
        if (it.kind === "slider") slStart(s, it, hit.u, "ray");
        else {
          const cue = runPanelItem(it);
          // l'impulso del controller come l'aptica del kit: più deciso per on, breve per tap e page, niente se spento
          if (cue) buzz(s, cue === "on" ? 0.6 : 0.35, cue === "on" ? 35 : 20);
          s.eng = "ui";
        }
      }
      if (s.kind === "hand") {
        const z = hit ? hit.z : 1;
        if (it && s.tipZ > 0.025 && z <= 0.015) {
          if (it.kind === "slider") slStart(s, it, hit.u, "poke");
          else runPanelItem(it);
        }
        s.tipZ = hit ? z : 1;
        // pizzico vicino a un cursore (entro 3 cm dal pannello): lo prende come una manopola
        if (rising && !s.eng) {
          const l = tipPanel(s.pos),
            si = l && l.z > -0.03 && l.z < 0.05 ? itemAt(l.u, l.v) : null;
          if (si && si.kind === "slider") slStart(s, si, l.u, "pinch");
        }
      }

      // Afferrare la barra del pannello, il cubo-base o una scatola-mappa
      if (rising && !s.eng) {
        const g = nearestGrabbable(s.pos);
        if (g) {
          if (g.kind === "panel") {
            s.eng = "panel";
            buzz(s, 0.45, 35);
          } else if (g.kind === "base") {
            s.eng = "base";
            buzz(s, 0.5, 35);
          } else if (g.kind === "map") {
            s.eng = "map:" + g.idx;
            S.sel = g.idx;
            buzz(s, 0.5, 35);
          }
        } else if (hit && !it && (1 - hit.v) * PH < HEAD_H) {
          // Anche afferrare la barra del titolo in alto sul pannello permette di spostarlo
          s.eng = "panel";
          buzz(s, 0.45, 35);
        } else {
          // Seconda mano che pinza ovunque scala ciò che l'altra mano sta tenendo
          const other = SRC.find((o) => o !== s && o.eng && (o.eng === "base" || o.eng === "panel" || o.eng.startsWith("map:")));
          if (other) s.eng = other.eng;
        }
      }
      if (!s.down && s.eng !== "sl") s.eng = null;
      if (s.eng === "base") nearBase = true;
      if (s.eng === "panel") nearBar = true;
      if (!s.eng && !s.down) {
        const g = nearestGrabbable(s.pos);
        if (g && g.kind === "base") nearBase = true;
        if (g && g.kind === "panel") nearBar = true;
      }
    }

    // Aggiorna presa sullo stage
    for (let k = 0; k < SRC.length; k++) { stageSrc[k].active = SRC[k].active; stageSrc[k].pinching = SRC[k].eng === "base"; }
    stageGrab.update(stageSrc, dt, pickStage);
    baseBox.scale.setScalar(nearBase ? 1.28 : 1);

    // Aggiorna presa sul pannello flottante (sposta con 1 mano, scala con 2 mani)
    for (let k = 0; k < SRC.length; k++) { panelSrc[k].active = SRC[k].active; panelSrc[k].pinching = SRC[k].eng === "panel"; }
    panelGrab.update(panelSrc, dt, pickPanel);
    panelBar.scale.setScalar(nearBar ? 1.12 : 1);
    panelBarMat.color.set(nearBar ? C.tile2 : C.ink);
    gripMat.color.set(nearBar ? C.ink : C.card);

    // Aggiorna presa su una scatola-mappa (se attiva)
    const mapHolder = SRC.find((s) => s.eng && s.eng.startsWith("map:"));
    const mapIdx = mapHolder ? parseInt(mapHolder.eng.split(":")[1], 10) : -1;
    for (let k = 0; k < SRC.length; k++) { mapSrc[k].active = SRC[k].active; mapSrc[k].pinching = mapIdx >= 0 && SRC[k].eng === mapHolder.eng; } // anche la seconda mano sulla stessa scatola (scala)
    mapPick = mapIdx >= 0 ? mapPool[mapIdx].g : null;
    mapGrab.update(mapSrc, dt, pickMap);

    if (mapIdx >= 0 && mapGrab.target === mapPool[mapIdx].g) {
      const g = mapPool[mapIdx].g;
      const m = S.maps[mapIdx];
      m.x = clamp(g.position.x, -0.6, 0.6);
      m.y = clamp(g.position.y, -0.6, 0.6);
      m.z = clamp(g.position.z, -0.6, 0.6);
      const e = new THREE.Euler().setFromQuaternion(g.quaternion, "YXZ");
      m.rx = e.x;
      m.ry = e.y;
      m.rz = e.z;
      const sc = clamp(Math.abs(g.scale.x), 0.05, 1.1);
      m.sx = sc;
      m.sy = sc;
      m.sz = sc;
      mapsChanged(false);
    }
  }

  // ---------- posizionamento davanti a chi guarda ----------
  function placeFromHead() {
    const xc = renderer.xr.isPresenting ? renderer.xr.getCamera(camera) : camera;
    const hp = new THREE.Vector3(),
      hq = new THREE.Quaternion();
    xc.getWorldPosition(hp);
    xc.getWorldQuaternion(hq);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(hq);
    d.y = 0;
    if (d.lengthSq() < 1e-6) d.set(0, 0, -1);
    d.normalize();
    const th = Math.atan2(-d.x, -d.z),
      hy = Math.max(1.0, hp.y);
    stage.rotation.set(0, th, 0);
    stage.position.copy(hp).addScaledVector(d, 0.85);
    stage.position.y = hy - 0.15;
    panel.rotation.set(-0.55, th, 0);
    panel.scale.setScalar(1);
    panel.position.copy(hp).addScaledVector(d, 0.52);
    panel.position.y = Math.max(0.55, hy - 0.48);
    ui.placed = true;
    pSig = "";
  }

  // ---------- sessioni WebXR ----------
  const xrOk = {},
    vrBtn = $("vrBtn"),
    arBtn = $("arBtn"),
    headsetBtn = $("headsetBtn");
  let xrChecked = false;

  // Solo i pulsanti che servono: AR e VR dove il browser li offre; altrimenti "Apri nel visore", che mostra il
  // codice QR della pagina (è così che un insegnante porta il laboratorio dal computer al visore)
  function syncXrButtons() {
    for (const [m, b, key] of [
      ["immersive-ar", arBtn, "ar"],
      ["immersive-vr", vrBtn, "vr"],
    ]) {
      b.hidden = !xrOk[m];
      b.disabled = !!xrSession && ui.xr !== m;
      b.querySelector(".lbl").textContent = t(ui.xr === m ? "leave" : key);
    }
    headsetBtn.hidden = !xrChecked || !!(xrOk["immersive-ar"] || xrOk["immersive-vr"]);
  }
  headsetBtn.addEventListener("click", () => kit.showQR && kit.showQR(shareUrl()));
  onLang(syncXrButtons);

  (async function initXR() {
    if (navigator.xr && navigator.xr.isSessionSupported) {
      for (const m of ["immersive-ar", "immersive-vr"]) {
        try {
          xrOk[m] = await navigator.xr.isSessionSupported(m);
        } catch (e) {
          xrOk[m] = false;
        }
      }
    }
    xrChecked = true;
    syncXrButtons();
  })();

  async function startXR(mode) {
    if (xrSession) {
      xrSession.end();
      return;
    }
    try {
      renderer.xr.setReferenceSpaceType("local-floor");
      const sess = await navigator.xr.requestSession(mode, { optionalFeatures: ["local-floor", "hand-tracking"] });
      xrSession = sess;
      ui.xr = mode;
      ui.placed = false;
      sess.addEventListener("end", () => {
        xrSession = null;
        ui.xr = null;
        SRC.forEach((s) => ((s.eng = null), (s.sl = null)));
        slHeld = null;
        panel.visible = false;
        rays.forEach((r) => (r.visible = false));
        document.body.classList.remove("inxr");
        applyPalette(isDark() ? "dark" : "light");
        syncXrButtons();
        stage.rotation.set(0, 0, 0);
        stage.scale.setScalar(S0);
        stage.position.set(0, 1.1, -0.8);
        camPlace();
        resize();
        syncDom();
      });
      await startSession(renderer, sess); // kit/xr: setSession e foveazione fissa (Quest): meno pixel ai bordi
      document.body.classList.add("inxr");
      applyPalette("dark");
      panel.visible = true;
      pSig = "";
      syncXrButtons();
    } catch (err) {
      xrSession = null;
      ui.xr = null;
      syncXrButtons();
      toast(t("xrfail", { msg: err.message }), { kind: "error" });
    }
  }
  arBtn.addEventListener("click", () => startXR("immersive-ar"));
  vrBtn.addEventListener("click", () => startXR("immersive-vr"));

  // ---------- palette ----------
  function applyPalette(name) {
    palName = name;
    C = PAL[name];
    frameMat.color.set(C.ink);
    unitGlyphMat.color.set(C.muted);
    baseFillMat.color.set(C.base);
    baseOutMat.color.set(C.ink);
    panelBarMat.color.set(C.ink);
    gripMat.color.set(C.card);
    jumpMat.color.set(C.tile2);
    curDotMat.color.set(C.tile2);
    burnRingMat.color.set(C.ink);
    floorGrid.material.color.set(C.grid);
    const vr = ui.xr === "immersive-vr",
      ar = ui.xr === "immersive-ar";
    scene.background = ar ? null : new THREE.Color(C.scene);
    floorGrid.visible = vr;
    syncMapBoxes();
    if (S.method === "levels") rebuildLevels();
    else if (S.colorMode === "ink" && ptCount > 0) {
      const inkRgb = IFS3D.hexToRgb01(C.accent);
      for (let i = 0; i < ptCount; i++) {
        ptCol[i * 3] = inkRgb[0];
        ptCol[i * 3 + 1] = inkRgb[1];
        ptCol[i * 3 + 2] = inkRgb[2];
      }
      markAllPts();
    }
    pSig = "";
  }

  // ---------- schermo: camera orbitale, trascinamento scatole, tastiera ----------
  const cam = { yaw: 0.65, pitch: 0.42, dist: 1.05, user: false };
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
    const w = view.clientWidth,
      h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!cam.user) {
      cam.dist = w / h < 1.1 ? clamp(1.05 * (1.1 / (w / h)) * 0.9, 1.05, 2.2) : 1.05;
      camPlace();
    }
  }
  new ResizeObserver(() => resize()).observe(view);

  const cv = $("cv");
  const drag = { mode: null, id: null, x: 0, y: 0, mapIdx: -1, plane: new THREE.Plane(), hit0: new THREE.Vector3(), pos0: new THREE.Vector3() };
  const pts2 = new Map();
  let pinch0 = 0;
  const _ndc = new THREE.Vector2(),
    _rr = new THREE.Raycaster(),
    _hitP = new THREE.Vector3(),
    _camDir = new THREE.Vector3();

  function screenRay(e) {
    const r = cv.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _rr.setFromCamera(_ndc, camera);
    return _rr;
  }

  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId);
    pts2.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts2.size === 2) {
      const [a, b] = [...pts2.values()];
      pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      drag.mode = "zoom";
      return;
    }
    drag.id = e.pointerId;
    drag.x = e.clientX;
    drag.y = e.clientY;
    // Verifica se si è cliccato un pomello di una scatola-mappa
    if (S.showBoxes) {
      const rc = screenRay(e);
      const activeKnobs = knobMeshes.slice(0, S.maps.length);
      const hits = rc.intersectObjects(activeKnobs, false);
      if (hits.length) {
        const idx = hits[0].object.userData.mapIdx;
        S.sel = idx;
        drag.mode = "map";
        drag.mapIdx = idx;
        mapPool[idx].g.getWorldPosition(drag.pos0);
        camera.getWorldDirection(_camDir);
        drag.plane.setFromNormalAndCoplanarPoint(_camDir.negate(), drag.pos0);
        rc.ray.intersectPlane(drag.plane, drag.hit0);
        syncMapBoxes();
        syncDom();
        cv.classList.add("held");
        return;
      }
    }
    drag.mode = "orbit";
    cv.classList.add("held");
  });

  cv.addEventListener("pointermove", (e) => {
    if (!pts2.has(e.pointerId)) return;
    pts2.set(e.pointerId, [e.clientX, e.clientY]);
    if (drag.mode === "zoom" && pts2.size === 2) {
      const [a, b] = [...pts2.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      cam.dist = clamp(cam.dist * (pinch0 / d), 0.45, 5);
      cam.user = true;
      pinch0 = d;
      camPlace();
      return;
    }
    if (e.pointerId !== drag.id || !drag.mode) return;
    if (drag.mode === "map" && drag.mapIdx >= 0) {
      const m = S.maps[drag.mapIdx];
      if (e.shiftKey) {
        // Shift+trascinamento sposta lungo la profondità
        const dy = (drag.y - e.clientY) * 0.004;
        camera.getWorldDirection(_camDir);
        const worldNew = drag.pos0.clone().addScaledVector(_camDir, dy);
        spinG.worldToLocal(worldNew);
        m.x = clamp(worldNew.x, -0.5, 0.5);
        m.y = clamp(worldNew.y, -0.5, 0.5);
        m.z = clamp(worldNew.z, -0.5, 0.5);
        mapPool[drag.mapIdx].g.getWorldPosition(drag.pos0);
      } else {
        const rc = screenRay(e);
        if (rc.ray.intersectPlane(drag.plane, _hitP)) {
          const delta = _hitP.clone().sub(drag.hit0);
          const worldNew = drag.pos0.clone().add(delta);
          spinG.worldToLocal(worldNew);
          m.x = clamp(worldNew.x, -0.5, 0.5);
          m.y = clamp(worldNew.y, -0.5, 0.5);
          m.z = clamp(worldNew.z, -0.5, 0.5);
        }
      }
      mapsChanged(false);
    } else if (drag.mode === "orbit") {
      cam.yaw -= (e.clientX - drag.x) * 0.008;
      cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.006, -1.4, 1.4);
      camPlace();
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  const endDrag = (e) => {
    pts2.delete(e.pointerId);
    if (!pts2.size) {
      drag.mode = null;
      drag.id = null;
      drag.mapIdx = -1;
      cv.classList.remove("held");
    }
  };
  cv.addEventListener("pointerup", endDrag);
  cv.addEventListener("pointercancel", endDrag);
  cv.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.45, 5);
      cam.user = true;
      camPlace();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog, button")) return;
    if (e.key === " ") {
      e.preventDefault();
      ACT.play();
    } else if (e.key === "s" || e.key === "S") stepOnce();
    else if (e.key === "c" || e.key === "C") ACT.clear();
    else if (e.key === "m" || e.key === "M") ACT.boxes();
    else if (e.key === "n" || e.key === "N") addMap();
    else if (e.key === "Delete" || e.key === "Backspace") delSelectedMap();
    else if (e.key === "r" || e.key === "R") loadPreset(S.preset === "custom" ? "tetra" : S.preset);
  });

  // ---------- DOM e schede ----------
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  const panes = { maps: $("pane-maps"), build: $("pane-build"), view: $("pane-view") };
  function setTab(id) {
    tabs.forEach((b) => {
      const on = b.dataset.tab === id;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
    });
    for (const k in panes) panes[k].hidden = k !== id;
  }
  tabs.forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));

  $("playBtn").addEventListener("click", ACT.play);
  $("stepBtn").addEventListener("click", ACT.step);
  $("clearBtn").addEventListener("click", ACT.clear);

  const psel = $("presetSel");
  function fillPresets() {
    psel.innerHTML =
      IFS3D.PRESETS.map((p) => `<option value="${p.id}">${t("pr." + p.id)}</option>`).join("") +
      `<option value="custom">${t("custom")}</option>`;
    psel.value = S.preset;
  }
  psel.addEventListener("change", () => {
    if (psel.value !== "custom") loadPreset(psel.value);
  });

  $("addMapBtn").addEventListener("click", addMap);
  $("delMapBtn").addEventListener("click", delSelectedMap);
  $("clearMapsBtn").addEventListener("click", clearAllMaps);
  $("randBtn").addEventListener("click", () => {
    S.maps = IFS3D.randomMaps();
    S.sel = 0;
    mapsChanged(false);
  });
  $("wEqBtn").addEventListener("click", () => {
    IFS3D.equalWeights(S.maps);
    mapsChanged(false);
  });
  $("wVolBtn").addEventListener("click", () => {
    IFS3D.volumeWeights(S.maps);
    mapsChanged(false);
  });
  $("wNormBtn").addEventListener("click", () => {
    IFS3D.normalizeWeights(S.maps);
    mapsChanged(false);
  });

  // Slider della mappa selezionata
  const bindMapSlider = (id, fn) => {
    $(id).addEventListener("input", () => {
      const m = S.maps[S.sel];
      if (!m) return;
      fn(m, +$(id).value);
      mapsChanged(false);
    });
  };
  bindMapSlider("mxR", (m, v) => (m.x = v));
  bindMapSlider("myR", (m, v) => (m.y = v));
  bindMapSlider("mzR", (m, v) => (m.z = v));
  bindMapSlider("msR", (m, v) => {
    m.sx = v;
    m.sy = v;
    m.sz = v;
  });
  bindMapSlider("mrxR", (m, v) => (m.rx = v * RAD));
  bindMapSlider("mryR", (m, v) => (m.ry = v * RAD));
  bindMapSlider("mrzR", (m, v) => (m.rz = v * RAD));
  bindMapSlider("mpR", (m, v) => (m.p = v));
  // Altro (DESIGN.md §6): rotazioni, peso e riflessione della mappa restano piegati sotto una riga
  $("mapMoreBtn").addEventListener("click", () => {
    const box = $("mapMore"),
      open = box.hidden;
    box.hidden = !open;
    $("mapMoreBtn").setAttribute("aria-expanded", String(open));
  });
  $("tgFlipX").addEventListener("click", () => {
    const m = S.maps[S.sel];
    if (!m) return;
    m.fx = !m.fx;
    mapsChanged(false);
  });

  // Controlli scheda Costruisci
  function bindSeg(id, key, onChange) {
    const el = $(id);
    el.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        S[key] = b.dataset.v;
        if (onChange) onChange();
        syncDom();
      })
    );
  }
  bindSeg("methodSeg", "method", () => mapsChanged(true));
  bindSeg("rateSeg", "rate");
  bindSeg("seedSeg", "seed", () => rebuildLevels());
  bindSeg("colorSeg", "colorMode", () => mapsChanged(true));

  $("maxPtsR").addEventListener("input", () => setMaxPts(+$("maxPtsR").value));
  $("sizeR").addEventListener("input", () => {
    S.ptSize = +$("sizeR").value;
    syncDom(true);
  });
  $("burnR").addEventListener("input", () => {
    S.burnIn = +$("burnR").value;
    syncDom(true);
  });
  $("lvlR").addEventListener("input", () => {
    S.level = +$("lvlR").value;
    rebuildLevels();
    syncDom(true);
  });

  // Controlli scheda Vista
  const bindToggle = (id, key, fn) => {
    $(id).addEventListener("click", () => {
      S[key] = !S[key];
      if (fn) fn();
      syncDom();
    });
  };
  bindToggle("tgBoxes", "showBoxes", syncMapBoxes);
  bindToggle("tgGlyphs", "showGlyphs", () => {
    unitGlyph.visible = S.showGlyphs && S.showFrame;
    syncMapBoxes();
  });
  bindToggle("tgFrame", "showFrame", () => {
    frameLines.visible = S.showFrame;
    unitGlyph.visible = S.showGlyphs && S.showFrame;
  });
  bindToggle("tgSpin", "spin");

  function syncSeg(id, val) {
    $(id)
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("on", b.dataset.v === val));
  }

  function updateReadout() {
    if (xrSession) return; // nel visore la pagina è nascosta: niente scritture nel DOM (si risincronizza all'uscita)
    const rows = [];
    if (S.method === "chaos") rows.push([t("rd.pts"), ptCount.toLocaleString()]);
    else rows.push([t("rd.lvl"), `${levelActual} (${levelCount})`]);
    rows.push([t("rd.dim"), analysis.dim !== null ? fmtNum(analysis.dim, 3) : "—"]);
    $("readout").innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join("");
  }

  function syncDom(light) {
    if (xrSession) return;
    $("playLbl").textContent = t(S.playing ? "pause" : "play");
    $("playIcon").innerHTML = kit.icon(S.playing ? "pause" : "play");
    $("maxPtsR").value = S.maxPts;
    $("maxPtsL").textContent = S.maxPts.toLocaleString();
    $("sizeR").value = S.ptSize;
    $("sizeL").textContent = fmtNum(S.ptSize, 1);
    $("burnR").value = S.burnIn;
    $("burnL").textContent = String(S.burnIn);
    $("lvlR").value = S.level;
    $("lvlL").textContent = levelActual < S.level ? `${levelActual} (max)` : String(S.level);
    updateReadout();
    if (light) return;

    fillPresets();
    $("presetNote").textContent = S.preset !== "custom" && IFS3D.byId(S.preset) ? t("pb." + S.preset) : "";

    // Chip delle mappe
    const ch = $("mapChips");
    ch.innerHTML = S.maps
      .map(
        (m, i) =>
          `<button type="button" class="map-tile" aria-pressed="${i === S.sel}" data-i="${i}" aria-label="${t("p.selected", { n: i + 1 })}"><i style="background:${m.color}"></i>${i + 1}</button>`
      )
      .join("");
    ch.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        S.sel = +b.dataset.i;
        syncMapBoxes();
        syncDom();
      })
    );
    $("delMapBtn").disabled = !S.maps.length;
    $("clearMapsBtn").disabled = !S.maps.length;
    $("addMapBtn").disabled = S.maps.length >= IFS3D.MAX_MAPS;
    $("wEqBtn").disabled = !S.maps.length;
    $("wVolBtn").disabled = !S.maps.length;
    $("wNormBtn").disabled = !S.maps.length;
    $("noMapsNote").hidden = S.maps.length > 0;
    $("mapEditor").hidden = !S.maps.length;

    // Editor mappa selezionata
    const m = S.maps[S.sel];
    if (m) {
      $("selTitle").textContent = t("p.selected", { n: S.sel + 1 });
      $("mxR").value = m.x;
      $("mxL").textContent = fmtNum(m.x, 2);
      $("myR").value = m.y;
      $("myL").textContent = fmtNum(m.y, 2);
      $("mzR").value = m.z;
      $("mzL").textContent = fmtNum(m.z, 2);
      const sm = Math.cbrt(Math.abs(m.sx * m.sy * m.sz));
      $("msR").value = sm;
      $("msL").textContent = fmtNum(sm, 2);
      $("mrxR").value = Math.round(m.rx * DEG);
      $("mrxL").textContent = `${Math.round(m.rx * DEG)}°`;
      $("mryR").value = Math.round(m.ry * DEG);
      $("mryL").textContent = `${Math.round(m.ry * DEG)}°`;
      $("mrzR").value = Math.round(m.rz * DEG);
      $("mrzL").textContent = `${Math.round(m.rz * DEG)}°`;
      $("mpR").value = clamp(m.p, 0.01, 1);
      $("mpL").textContent = fmtNum(m.p, 2);
      $("tgFlipX").setAttribute("aria-pressed", String(!!m.fx));
    }

    // Analisi
    const maxR = analysis.per.length ? Math.max(...analysis.per.map((q) => q.max)) : 0;
    const dimHtml =
      analysis.dim !== null
        ? `${t("an.dim")}: <b>${fmtNum(analysis.dim, 3)}</b>${analysis.exact ? "" : " " + t("an.est")}`
        : `${t("an.dim")}: <b>—</b>`;
    const ctrHtml = analysis.expanding.length
      ? `<span class="warn">${t("an.exp", { list: analysis.expanding.map((i) => "M" + (i + 1)).join(", ") })}</span>`
      : t("an.ok", { r: fmtNum(maxR, 2) });
    $("analysis").innerHTML = `${dimHtml}<br>${ctrHtml}<br>${t("an.sumP")}: <b>${fmtNum(analysis.sumP, 2)}</b>`;

    // Scheda Costruisci e Vista
    syncSeg("methodSeg", S.method);
    syncSeg("rateSeg", S.rate);
    syncSeg("seedSeg", S.seed);
    syncSeg("colorSeg", S.colorMode);
    $("methodNote").textContent = t(S.method === "chaos" ? "meth.chaosNote" : "meth.levelsNote");
    $("chaosBox").hidden = S.method !== "chaos";
    $("levelBox").hidden = S.method !== "levels";
    $("tgBoxes").setAttribute("aria-pressed", String(S.showBoxes));
    $("tgGlyphs").setAttribute("aria-pressed", String(S.showGlyphs));
    $("tgFrame").setAttribute("aria-pressed", String(S.showFrame));
    $("tgSpin").setAttribute("aria-pressed", String(S.spin));
  }

  onLang(() => {
    syncDom();
    syncXrButtons();
    pSig = "";
  });
  onTheme((dark) => {
    if (!ui.xr) applyPalette(dark ? "dark" : "light");
  });
  if (document.fonts && document.fonts.load) {
    document.fonts
      .load(pfont(30))
      .then(() => {
        pSig = "";
      })
      .catch(() => {});
  }

  // ---------- ciclo di animazione ----------
  let tPrev = performance.now(),
    frameN = 0,
    levelTimer = 0;

  renderer.setAnimationLoop(() => {
    const now = performance.now(),
      dt = Math.min(0.1, (now - tPrev) / 1000);
    tPrev = now;
    frameN++;

    const presenting = renderer.xr.isPresenting;
    if (presenting) {
      scene.updateMatrixWorld(true);
      xrInput(now, dt);
    }

    // Dimensione punti adattata alla scala del palco
    ptMat.size = 0.011 * S.ptSize * (stage.scale.x / S0);

    // Rotazione automatica se attiva (sospesa mentre si afferra una mappa)
    if (S.spin && drag.mode !== "map" && !mapGrab.target) {
      spinG.rotation.y += 0.28 * dt;
    }

    // Decay del flash della mappa in modalità lenta
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      if (flashTimer === 0) {
        flashMap = -1;
        syncMapBoxes();
      }
    }

    // Avanzamento del frattale
    if (S.playing) {
      if (S.method === "chaos") {
        if (S.rate === "max") {
          const cap = Math.min(MAX_PTS, S.maxPts);
          if (ptCount < cap) {
            advanceChaos(6000, false);
            if (frameN % 8 === 0 || ptCount >= cap) updateReadout(); // l'ultimo lotto si mostra sempre
          }
        } else {
          const hz = S.rate === "slow" ? 3 : S.rate === "med" ? 12 : 60;
          rateAcc += dt * hz;
          const n = Math.floor(rateAcc);
          if (n > 0) {
            rateAcc -= n;
            advanceChaos(Math.min(n, 4), hz <= 12);
            updateReadout();
          }
        }
      } else {
        levelTimer += dt;
        if (levelTimer >= 1.4) {
          levelTimer = 0;
          const top = maxReachableLevel();
          S.level = (S.level + 1) % (top + 1);
          rebuildLevels();
          syncDom(true);
        }
      }
    }

    if (presenting) {
      const sg = panelSig();
      // mentre un cursore è tenuto, il pannello si ridisegna un frame sì e uno no (altrimenti uno ogni tre)
      if (sg !== pSig && (frameN % (slHeld ? 2 : 3) === 0 || pSig === "")) {
        pSig = sg;
        drawPanel();
      }
      stickerFrame(performance.now());
      capsFrame();
    }
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  applyPalette(palName);
  if (!applyHash(location.hash) && !applyHash(store.get("state"))) {
    loadPreset("tetra");
  }
  window.addEventListener("hashchange", () => applyHash(location.hash));
  camPlace();
  resize();
  syncDom();

  window.__app = {
    THREE,
    IFS3D,
    scene,
    camera,
    renderer,
    stage,
    spinG,
    S,
    ui,
    SRC,
    ACT,
    panel,
    panelBar,
    panelGrab,
    nearPanelBar,
    items,
    ctrls,
    grips,
    hands,
    xrInput,
    placeFromHead,
    drawPanel,
    rayPanel,
    tipPanel,
    itemAt,
    SL,
    slStart,
    slMove,
    slEnd,
    stickerFrame,
    capsFrame,
    sticker,
    get xTab() {
      return xTab;
    },
    set xTab(v) {
      xTab = v;
    },
    panelCanvas: pcv,
    stickerCanvas: scv,
    SRC,
    loadPreset,
    mapsChanged,
    get ptCount() {
      return ptCount;
    },
    get analysis() {
      return analysis;
    },
  };

  return {
    reset: () => loadPreset(S.preset === "custom" ? "tetra" : S.preset),
    share,
    url: shareUrl,
    saveFile,
    loadFile,
  };
}
