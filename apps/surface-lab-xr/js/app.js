// Surface Lab XR · app.js
// Scena Three.js (sistema di riferimento, superfici indipendenti, piano di sezione, aggancio), sezione piana (pagina e
// scheda nel visore), comandi della pagina, scene e annulla, sonda, maniglie del dominio, finestra flottante.
// Gli ingressi XR (mani e controller), la sessione, il menu del palmo con l'elenco dei laboratori XR, la presa del
// sistema di riferimento e della finestra vengono da ../../kit/xr/app.js; la presa delle superfici e del piano da
// ../../kit/xr/grab.js. La matematica è in core.js, probe.js, scene.js (script classici: Core, ProbeMath, SceneIO).
// Riferimento: matematica (x, y, z) → Three.js (x, z, −y) con mathG ruotato di −90° attorno a x; z matematico in alto.
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { GrabController } from "../../kit/xr/grab.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import { hasRay } from "../../kit/xr/pointer.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, fmtNum, parseNum, store } = kit;
  const sound = kit.sound || (() => {});
  const Core = window.Core, SceneIO = window.SceneIO, PMx = window.ProbeMath, Thumbs = window.Thumbs;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const D2R = Math.PI / 180;
  const FR = 2.5; // semilato del sistema di riferimento (unità)
  const PR = 2.5; // semilato del piano di sezione (unità)
  const SNAP_ANG = 6 * D2R; // tolleranza angolare dell'aggancio
  const SNAP_STEP = 0.25; // passo dell'aggancio di posizione (unità)
  const DEF_SCALE = 0.16; // metri per unità
  const HOME = new THREE.Vector3(0, 1.3, -0.7);
  const Z = new THREE.Vector3(0, 0, 1);
  const MONO = '"Space Mono", ui-monospace, Menlo, monospace';
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const f2 = (v) => fmtNum(Math.abs(v) < 0.005 ? 0 : v, 2);

  // ---------- palette: token del laboratorio (apps.json) e colori della scena ----------
  const PAL = {
    light: { scene: "#F6FBF9", card: "#F6FBF9", ink: "#0A2A26", bg: "#8FD3C0", muted: "#41635D", accent: "#D55E00", onaccent: "#FFFFFF", tile2: "#F0E442", plot: "#FFFFFF", grid: "#CFE6DF", halo: "#FFFFFF", floor: [0x8fc2b4, 0xc3ddd5] },
    dark: { scene: "#0D3A33", card: "#0D3A33", ink: "#E8FBF5", bg: "#085E51", muted: "#9BC7BB", accent: "#FF8A3D", onaccent: "#06201C", tile2: "#F0E442", plot: "#0A2B26", grid: "#24574D", halo: "#0D1218", floor: [0x2f7568, 0x1f5046] },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];
  const ui = { xr: null };
  let xr = null; // kit/xr/app.js (dopo la finestra)
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);

  // ---------- scena ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.xr.enabled = true;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 60);
  scene.add(camera);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa7b8, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0.8);
  sun.position.set(1.5, 3, 2);
  scene.add(sun);
  let floorGrid = null;
  function buildFloor() {
    if (floorGrid) { scene.remove(floorGrid); floorGrid.geometry.dispose(); }
    floorGrid = new THREE.GridHelper(4, 16, C.floor[0], C.floor[1]);
    floorGrid.visible = ui.xr !== "ar";
    scene.add(floorGrid);
  }

  // frameRoot = sistema di riferimento (il "palco" del kit: afferrato, sposta tutta la scena). mathG: z matematico = verticale.
  const frameRoot = new THREE.Group();
  frameRoot.position.copy(HOME);
  frameRoot.scale.setScalar(DEF_SCALE);
  frameRoot.userData.grab = { scalable: true, min: 0.04, max: 0.5, kind: "frame" };
  scene.add(frameRoot);
  const mathG = new THREE.Group();
  mathG.rotation.x = -Math.PI / 2;
  frameRoot.add(mathG);
  let axesG = null;

  function label(text, color, size) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const g = c.getContext("2d");
    g.font = "700 74px " + MONO;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 10; g.lineJoin = "round"; g.strokeStyle = C.halo; g.strokeText(text, 128, 68);
    g.fillStyle = color; g.fillText(text, 128, 68);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    sp.scale.set(size * 2, size, 1);
    sp.renderOrder = 10;
    return sp;
  }
  const frameBoxMat = new THREE.LineBasicMaterial({ color: 0x8a97ab, transparent: true, opacity: 0.5 });
  const FRAME_BOX_COLOR = 0x8a97ab;
  function buildAxes() { // assi con tacche e lettere (vermiglio, verde bluastro, blu: Okabe-Ito); si rifà al cambio di tema (alone delle etichette)
    if (axesG) { mathG.remove(axesG); axesG.traverse((o) => { if (o.material && o.material.map) o.material.map.dispose(); }); }
    axesG = new THREE.Group();
    mathG.add(axesG);
    const cols = [0xd55e00, 0x009e73, 0x0072b2], css = ["#d55e00", "#009e73", "#0072b2"];
    const step = Core.tickStep(FR), tk = FR * 0.03;
    for (let a = 0; a < 3; a++) {
      const e = [0, 0, 0]; e[a] = 1;
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-FR * e[0], -FR * e[1], -FR * e[2], FR * e[0], FR * e[1], FR * e[2]]), 3));
      axesG.add(new THREE.Line(gg, new THREE.LineBasicMaterial({ color: cols[a] })));
      const side = [0, 0, 0]; side[(a + 1) % 3] = 1;
      const tp = [];
      for (let v = -Math.floor(FR / step) * step; v <= FR + 1e-9; v += step) {
        if (Math.abs(v) < 1e-9) continue;
        tp.push(e[0] * v - side[0] * tk, e[1] * v - side[1] * tk, e[2] * v - side[2] * tk, e[0] * v + side[0] * tk, e[1] * v + side[1] * tk, e[2] * v + side[2] * tk);
        const lb = label(fmtNum(v, 1).replace(/[,.]0$/, ""), css[a], FR * 0.1);
        lb.position.set(e[0] * v + side[0] * tk * 4.5, e[1] * v + side[1] * tk * 4.5, e[2] * v + side[2] * tk * 4.5);
        axesG.add(lb);
      }
      const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tp), 3));
      axesG.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: cols[a] })));
      const nm = label(["x", "y", "z"][a], css[a], FR * 0.2);
      nm.position.set(e[0] * FR * 1.1, e[1] * FR * 1.1, e[2] * FR * 1.1);
      axesG.add(nm);
    }
    axesG.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * FR, 2 * FR, 2 * FR)), frameBoxMat));
  }

  // ---------- piano di sezione (figlio del sistema di riferimento) ----------
  const planeG = new THREE.Group();
  planeG.userData.grab = { scalable: false, kind: "plane" };
  planeG.position.set(0, 0, 0.5);
  mathG.add(planeG);
  const planeMat = new THREE.MeshBasicMaterial({ color: 0xf0e442, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const planeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * PR, 2 * PR), planeMat);
  planeMesh.renderOrder = 2;
  planeG.add(planeMesh);
  const planeEdge = new THREE.LineSegments(new THREE.EdgesGeometry(planeMesh.geometry), new THREE.LineBasicMaterial({ color: 0xd9a400 }));
  planeG.add(planeEdge);
  const planeGrid = new THREE.GridHelper(2 * PR, 10, 0xd9a400, 0xd9c24a);
  planeGrid.rotation.x = Math.PI / 2; planeGrid.material.transparent = true; planeGrid.material.opacity = 0.5;
  planeG.add(planeGrid);
  [[1, 0, 0xe69f00], [0, 1, 0xcc79a7]].forEach((a) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0.003, a[0] * PR, a[1] * PR, 0.003]), 3));
    planeG.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: a[2] })));
  });
  let uvLabels = [];
  function buildUV() {
    uvLabels.forEach((l) => planeG.remove(l));
    uvLabels = [[1, 0, "#e69f00", "u"], [0, 1, "#cc79a7", "v"]].map((a) => { const lb = label(a[3], a[2], 0.4); lb.position.set(a[0] * (PR + 0.25), a[1] * (PR + 0.25), 0); planeG.add(lb); return lb; });
  }
  const eqCanvas = document.createElement("canvas"); eqCanvas.width = 640; eqCanvas.height = 96;
  const eqTex = new THREE.CanvasTexture(eqCanvas);
  const eqSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: eqTex, depthTest: false, transparent: true }));
  eqSprite.scale.set(1.9, 0.285, 1); eqSprite.position.set(0, -PR - 0.3, 0); eqSprite.renderOrder = 11;
  planeG.add(eqSprite);

  // ---------- superfici (ciascuna con la propria trasformazione nel sistema di riferimento) ----------
  // f = colore della superficie (Okabe-Ito, distinguibile anche con il daltonismo); r = curva di sezione, scura per leggersi sul piano giallo
  const PALETTE = [{ f: 0x0072b2, r: 0xd55e00 }, { f: 0xd55e00, r: 0x0b3d91 }, { f: 0x56b4e9, r: 0x6a1b9a }, { f: 0xcc79a7, r: 0x00574a }, { f: 0x009e73, r: 0x8c1c13 }, { f: 0x8a8a8a, r: 0x111111 }];
  const BACK_COLOR = 0xf2efe6; // retro (dove F decresce): crema neutra
  const CAP = 3000;
  const surfaces = [];
  let selected = null, nextId = 1;
  const clipPlane = new THREE.Plane();
  let clipOn = true, clipSide = 1, planeOn = true;
  let dirty = true;
  const css = (hex) => "#" + ("000000" + hex.toString(16)).slice(-6);
  const isCone = (eq) => /^(x\^2\+y\^2=z\^2|x²\+y²=z²|z\^2=x\^2\+y\^2|z²=x²\+y²)$/.test(eq.replace(/\s+/g, "").toLowerCase());
  const prName = (p) => (p && p.id ? t("pr." + p.id) : "");
  const sName = (s) => (s.presetId ? t("pr." + s.presetId) : t(s.kind === "param" ? "s.customPar" : "s.custom"));

  function makeRibbon(color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(CAP * 4 * 3), 3));
    const idx = new Uint16Array(CAP * 6);
    for (let i = 0; i < CAP; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6); }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.frustumCulled = false; m.position.z = 0.004; m.renderOrder = 3;
    planeG.add(m);
    return m;
  }

  // dominio: scatola [x0,x1,y0,y1,z0,z1] per ogni superficie implicita; parametri: { a: {v, min, max} }
  const boundsOf = (pr) => { if (pr.b && pr.b.length === 6) return pr.b.slice(); const R = pr.R || 2; return [-R, R, -R, R, -R, R]; };
  const paramsOfPreset = (pr) => { const o = {}; Object.keys(pr.params || {}).forEach((k) => { o[k] = { v: pr.params[k][0], min: pr.params[k][1], max: pr.params[k][2] }; }); return o; };
  const parVals = (q) => { const o = {}; Object.keys(q.params || {}).forEach((k) => { o[k] = q.params[k].v; }); return o; };
  function syncParams(q, names) { // tiene i parametri dell'equazione attuale e aggiunge i nuovi con i valori predefiniti
    const o = {}; names.forEach((k) => { o[k] = (q.params && q.params[k]) || { v: Core.DEF_PARAM[0], min: Core.DEF_PARAM[1], max: Core.DEF_PARAM[2] }; }); q.params = o;
  }
  const halfOf = (b) => Math.max(...b.map(Math.abs));
  function addSurface(ref) {
    if (surfaces.length >= PALETTE.length) { setStatus(t("st.max", { n: PALETTE.length }), true); return null; }
    const used = surfaces.map((s) => s.pal);
    let pal = 0; while (used.indexOf(pal) >= 0) pal++;
    const p = typeof ref === "string" ? Core.presetById(ref) : ref || Core.presetById("cono");
    const group = new THREE.Group();
    group.userData.grab = { scalable: true, min: 0.15, max: 6, kind: "surface" };
    const frontMat = new THREE.MeshStandardMaterial({ color: PALETTE[pal].f, roughness: 0.55, side: THREE.FrontSide });
    const backMat = new THREE.MeshStandardMaterial({ color: BACK_COLOR, roughness: 0.55, side: THREE.BackSide });
    const front = new THREE.Mesh(new THREE.BufferGeometry(), frontMat), back = new THREE.Mesh(front.geometry, backMat);
    front.frustumCulled = back.frustumCulled = false;
    const box = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: PALETTE[pal].f, transparent: true, opacity: 0.35 }));
    group.add(front, back, box);
    mathG.add(group);
    const s = { id: nextId++, pal, presetId: p.id || null, kind: p.kind, eq: p.eq || "", R: p.R || 2, bounds: boundsOf(p), params: paramsOfPreset(p),
      fx: p.fx || "", fy: p.fy || "", fz: p.fz || "", u0: p.u0 || "0", u1: p.u1 || "2*pi", v0: p.v0 || "0", v1: p.v1 || "2*pi",
      N: p.N || 48, cone: !!p.cone, twoSided: !!p.twoSided, visible: true, locked: false, group, frontMat, backMat, front, back, box,
      samples: null, fn: null, grid: null, bbox: null, tris: 0, ribbon: makeRibbon(PALETTE[pal].r), section: { segs: new Float32Array(0), cls: { kind: "none" } }, lastM: new THREE.Matrix4() };
    surfaces.push(s);
    rebuild(s);
    applyClipFlag();
    select(s);
    return s;
  }
  function setBoxGeom(s, bb) { // riquadro del dominio (linee)
    s.box.geometry.dispose();
    if (isFinite(bb[0])) {
      const bg = new THREE.BoxGeometry(Math.max(bb[1] - bb[0], 0.01), Math.max(bb[3] - bb[2], 0.01), Math.max(bb[5] - bb[4], 0.01));
      bg.translate((bb[0] + bb[1]) / 2, (bb[2] + bb[3]) / 2, (bb[4] + bb[5]) / 2);
      s.box.geometry = new THREE.EdgesGeometry(bg); bg.dispose();
    } else s.box.geometry = new THREE.BufferGeometry();
  }
  function rebuild(s, Nover) { // ricalcola la mesh nel sistema locale della superficie; Nover = risoluzione ridotta durante un trascinamento
    const t0 = performance.now(), N = Nover || s.N;
    let m, bb;
    if (s.kind === "param") {
      const c = Core.compileParam(s.fx, s.fy, s.fz, parVals(s)); syncParams(s, c.params);
      const u0 = Core.evalNumber(s.u0), u1 = Core.evalNumber(s.u1), v0 = Core.evalNumber(s.v0), v1 = Core.evalNumber(s.v1);
      if (!(u1 > u0) || !(v1 > v0)) throw new Error(t("st.range"));
      m = Core.polygonizeParam(c.fn, u0, u1, v0, v1, N, N);
      s.fn = null; s.grid = m.grid; s.bbox = m.bbox;
      // bbox di core.js: [xmin, ymin, zmin, xmax, ymax, zmax] → scatola [x0, x1, y0, y1, z0, z1]
      bb = [m.bbox[0], m.bbox[3], m.bbox[1], m.bbox[4], m.bbox[2], m.bbox[5]];
    } else {
      const c = Core.compile(s.eq, parVals(s)); syncParams(s, c.params);
      m = Core.polygonize(c.fn, { bounds: s.bounds, N });
      s.fn = c.fn; s.grid = null; bb = s.bounds.slice(); s.R = halfOf(s.bounds);
      s.bbox = [bb[0], bb[2], bb[4], bb[1], bb[3], bb[5]];
    }
    s.ms = performance.now() - t0; s.tris = m.triangles;
    s.backMat.color.setHex(s.twoSided ? PALETTE[s.pal].f : BACK_COLOR);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
    const old = s.front.geometry; s.front.geometry = g; s.back.geometry = g; old.dispose();
    const nv = m.positions.length / 3, k = Math.max(1, Math.ceil(nv / 1500)), pts = [];
    for (let i = 0; i < nv; i += k) pts.push(m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]);
    s.samples = new Float32Array(pts); s.skip = k;
    setBoxGeom(s, bb);
    dirty = true;
    if (s === selected && !Nover) { renderParamSliders(); syncDomainFields(); }
  }
  const rebuildSafe = (q, N) => { try { rebuild(q, N); return true; } catch (e) { setStatus(e.message, true); return false; } };
  function removeSurface(s) {
    if (surfaces.length <= 1) return;
    surfaces.splice(surfaces.indexOf(s), 1);
    mathG.remove(s.group); planeG.remove(s.ribbon);
    s.front.geometry.dispose(); s.box.geometry.dispose(); s.ribbon.geometry.dispose();
    if (selected === s) select(surfaces[0]);
    renderChips(); dirty = true;
  }
  function setVisible(s, v) { s.visible = v; s.group.visible = v; dirty = true; renderChips(); }
  function applyClipFlag() {
    surfaces.forEach((s) => {
      const v = clipOn && planeOn ? [clipPlane] : null;
      if (!!s.frontMat.clippingPlanes !== !!v) { s.frontMat.needsUpdate = true; s.backMat.needsUpdate = true; }
      s.frontMat.clippingPlanes = v; s.backMat.clippingPlanes = v;
    });
  }
  const _n = new THREE.Vector3(), _p = new THREE.Vector3();
  function updateClip() { // Three taglia il lato negativo del piano: da qui il segno −clipSide
    planeG.updateWorldMatrix(true, false);
    _n.set(0, 0, 1).transformDirection(planeG.matrixWorld).multiplyScalar(-clipSide);
    _p.setFromMatrixPosition(planeG.matrixWorld);
    clipPlane.setFromNormalAndCoplanarPoint(_n, _p);
  }

  // ---------- piano: lettura e scrittura ----------
  function planeParams() { const n = Z.clone().applyQuaternion(planeG.quaternion); return { n, d: n.dot(planeG.position) }; }
  function planeText() {
    const p = planeParams(), n = p.n;
    for (let k = 0; k < 3; k++) {
      const o = [0, 1, 2].filter((i) => i !== k);
      if (Math.abs(n.getComponent(k)) > 0.9995 && Math.abs(n.getComponent(o[0])) < 0.02 && Math.abs(n.getComponent(o[1])) < 0.02) return "xyz"[k] + " = " + f2(p.d * Math.sign(n.getComponent(k)));
    }
    const tm = (v, l, first) => (first ? (v < 0 ? "−" : "") : v < 0 ? " − " : " + ") + f2(Math.abs(v)) + l;
    return tm(n.x, "x", true) + tm(n.y, "y") + tm(n.z, "z") + " = " + f2(p.d);
  }
  // l'equazione del piano in al più 21 caratteri (intestazione della finestra): senza i termini nulli; con tre termini
  // una cifra decimale e niente spazi
  function planeShort() {
    const full = planeText();
    if (!/[xyz].*[xyz]/.test(full.split("=")[0])) return full;
    const p = planeParams(), n = [p.n.x, p.n.y, p.n.z], nz = n.filter((v) => Math.abs(v) >= 0.005).length, dg = nz === 3 ? 1 : 2, sp = nz === 3 ? "" : " ";
    let out = "";
    n.forEach((v, k) => {
      if (Math.abs(v) < 0.005) return;
      out += (out ? (v < 0 ? sp + "−" + sp : sp + "+" + sp) : v < 0 ? "−" : "") + fmtNum(Math.abs(v), dg) + "xyz"[k];
    });
    return out + " = " + fmtNum(Math.abs(p.d) < 0.005 ? 0 : p.d, dg);
  }
  function setPlaneFromAngles(theta, phi, d) { // normale n(θ, φ); l'asse u resta orizzontale
    const q = new THREE.Quaternion().setFromAxisAngle(Z, phi * D2R).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), theta * D2R));
    planeG.quaternion.copy(q);
    planeG.position.copy(Z.clone().applyQuaternion(q).multiplyScalar(d));
    planeG.updateMatrix();
  }
  function planeAngles() {
    const p = planeParams();
    return { th: Math.acos(clamp(p.n.z, -1, 1)) / D2R, ph: (Math.atan2(p.n.y, p.n.x) / D2R + 360) % 360, d: p.d };
  }
  // aggancio: assi del riferimento e (per i coni) asse, generatrice, piani che contengono l'asse
  const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  function snapPlane(pos, quat) {
    const n = Z.clone().applyQuaternion(quat);
    let best = null;
    AXES.forEach((a, k) => {
      const c = n.dot(a), ang = Math.acos(Math.min(1, Math.abs(c)));
      if (ang < SNAP_ANG && (!best || ang < best.ang)) best = { ang, target: a.clone().multiplyScalar(c < 0 ? -1 : 1), ref: new THREE.Vector3(), key: "snap.axis", p: { a: "xyz"[k] } };
    });
    surfaces.forEach((s) => {
      if (!s.cone || !s.visible) return;
      const a = Z.clone().applyQuaternion(s.group.quaternion), sg = n.dot(a) < 0 ? -1 : 1;
      const aa = a.clone().multiplyScalar(sg), ns = n.clone().multiplyScalar(sg);
      const th = Math.acos(Math.min(1, ns.dot(aa)));
      const perp = ns.clone().sub(aa.clone().multiplyScalar(ns.dot(aa)));
      [[0, "snap.circle"], [45 * D2R, "snap.parabola"], [90 * D2R, "snap.hyperbola"]].forEach((tt) => {
        const dl = Math.abs(th - tt[0]);
        if (dl >= SNAP_ANG || (best && dl >= best.ang)) return;
        let target;
        if (tt[0] === 0) target = aa.clone();
        else { if (perp.length() < 1e-6) return; perp.normalize(); target = aa.clone().multiplyScalar(Math.cos(tt[0])).add(perp.clone().multiplyScalar(Math.sin(tt[0]))); }
        best = { ang: dl, target: target.normalize(), ref: s.group.position.clone(), key: tt[1], p: {} };
      });
    });
    if (!best) return "";
    quat.premultiply(new THREE.Quaternion().setFromUnitVectors(n, best.target));
    const d = best.target.dot(pos.clone().sub(best.ref)), d2 = Math.round(d / SNAP_STEP) * SNAP_STEP;
    pos.addScaledVector(best.target, d2 - d);
    return t(best.key, best.p);
  }
  let snapOn = true, snapLabel = "";
  function applyPlane(th, ph, d) {
    setPlaneFromAngles(th, ph, d);
    snapLabel = "";
    if (snapOn) { snapLabel = snapPlane(planeG.position, planeG.quaternion); planeG.updateMatrix(); }
    dirty = true; syncPlaneControls(); refreshPanels();
  }
  function planeNudge(dth, dph, dd) { // dalla finestra e dalla levetta; con l'aggancio θ procede a passi più larghi del raggio d'aggancio
    const a = planeAngles();
    applyPlane(clamp(Math.round(a.th) + dth, 0, 180), (Math.round(a.ph) + dph + 360) % 360, clamp(Math.round((a.d + dd) * 100) / 100, -PR, PR));
  }
  function setPlaneOn(on) { planeOn = on; planeG.visible = on; applyClipFlag(); dirty = true; syncToggles(); refreshPanels(true); }

  // ---------- sezioni: curva e classificazione ----------
  const _Mi = new THREE.Matrix4();
  function recompute() {
    const q = planeG.quaternion, O = planeG.position.toArray();
    const E1 = new THREE.Vector3(1, 0, 0).applyQuaternion(q).toArray(), E2 = new THREE.Vector3(0, 1, 0).applyQuaternion(q).toArray();
    const n = renderer.xr.isPresenting ? 56 : 84;
    surfaces.forEach((s) => {
      if (!s.visible) { s.section = { segs: new Float32Array(0), cls: { kind: "none" } }; s.ribbon.geometry.setDrawRange(0, 0); return; }
      let segs, cls;
      if (s.kind === "param") {
        const nrm = Z.clone().applyQuaternion(q), d = nrm.x * O[0] + nrm.y * O[1] + nrm.z * O[2];
        segs = Core.sectionSegmentsMesh(s.grid, s.group.matrix.elements, O, E1, E2, nrm.toArray(), d);
        cls = { kind: segs.length ? "param" : "none" };
      } else {
        const e = _Mi.copy(s.group.matrix).invert().elements;
        segs = Core.sectionSegments(s.fn, e, O, E1, E2, s.bounds, PR, n);
        cls = Core.sectionConic(s.fn, e, O, E1, E2);
      }
      s.section = { segs, cls };
      const cnt = Math.min(CAP, segs.length / 4), pos = s.ribbon.geometry.attributes.position.array, w = 0.022;
      for (let i = 0; i < cnt; i++) {
        const x1 = segs[4 * i], y1 = segs[4 * i + 1], x2 = segs[4 * i + 2], y2 = segs[4 * i + 3];
        let dx = x2 - x1, dy = y2 - y1; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        const nx = -dy * w, ny = dx * w, ex = dx * w, ey = dy * w, b = i * 12;
        pos[b] = x1 - ex + nx; pos[b + 1] = y1 - ey + ny; pos[b + 2] = 0;
        pos[b + 3] = x1 - ex - nx; pos[b + 4] = y1 - ey - ny; pos[b + 5] = 0;
        pos[b + 6] = x2 + ex + nx; pos[b + 7] = y2 + ey + ny; pos[b + 8] = 0;
        pos[b + 9] = x2 + ex - nx; pos[b + 10] = y2 + ey - ny; pos[b + 11] = 0;
      }
      s.ribbon.geometry.attributes.position.needsUpdate = true;
      s.ribbon.geometry.setDrawRange(0, cnt * 6);
    });
  }
  function clsText(s) {
    const c = s.section.cls;
    let tx = t("cls." + c.kind);
    if (c.kind === "circle") tx += ", r = " + f2(c.r);
    else if (c.e !== undefined) tx += ", e = " + f2(c.e);
    if (s.visible && s.section.segs.length === 0 && ["circle", "ellipse", "hyperbola", "parabola", "line", "other", "lines2", "line1"].indexOf(c.kind) >= 0) tx += " " + t("cls.outside");
    return tx;
  }

  // ---------- la sezione piana (scheda della pagina e scheda nel visore, stesso disegno) ----------
  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let tx = text; while (tx.length > 1 && ctx.measureText(tx + "…").width > maxW) tx = tx.slice(0, -1);
    return tx + "…";
  }
  function drawSection(ctx, W, H, P, frame) {
    ctx.fillStyle = P.card; ctx.fillRect(0, 0, W, H);
    const pad = W * 0.05, side = W - 2 * pad, fs = Math.round(W * 0.046);
    ctx.textBaseline = "top"; ctx.textAlign = "left";
    ctx.font = "700 " + Math.round(fs * 0.95) + "px " + MONO; ctx.fillStyle = P.ink;
    ctx.fillText(fitText(ctx, planeText(), side), pad, pad * 0.8);
    const y0 = pad * 0.8 + fs * 1.6, k = side / (2 * PR), cx = pad + side / 2, cy = y0 + side / 2;
    ctx.fillStyle = P.plot; ctx.fillRect(pad, y0, side, side);
    ctx.lineWidth = 1; ctx.strokeStyle = P.grid; ctx.beginPath();
    for (let g = -PR; g <= PR + 1e-9; g += 0.5) { ctx.moveTo(cx + g * k, y0); ctx.lineTo(cx + g * k, y0 + side); ctx.moveTo(pad, cy - g * k); ctx.lineTo(pad + side, cy - g * k); }
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#e69f00"; ctx.beginPath(); ctx.moveTo(pad, cy); ctx.lineTo(pad + side, cy); ctx.stroke();
    ctx.strokeStyle = "#cc79a7"; ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y0 + side); ctx.stroke();
    ctx.font = "700 " + Math.round(fs * 0.85) + "px " + MONO;
    ctx.fillStyle = "#e69f00"; ctx.fillText("u", pad + side - fs * 0.8, cy + 4);
    ctx.fillStyle = "#cc79a7"; ctx.fillText("v", cx + 6, y0 + 3);
    ctx.lineWidth = Math.max(2, W * 0.009); ctx.lineCap = "round";
    surfaces.forEach((s) => {
      if (!s.visible || !planeOn) return;
      const sg = s.section.segs; if (!sg.length) return;
      ctx.strokeStyle = css(PALETTE[s.pal].f); ctx.beginPath();
      for (let i = 0; i < sg.length; i += 4) { ctx.moveTo(cx + sg[i] * k, cy - sg[i + 1] * k); ctx.lineTo(cx + sg[i + 2] * k, cy - sg[i + 3] * k); }
      ctx.stroke();
    });
    ctx.lineWidth = frame; ctx.strokeStyle = P.ink; ctx.strokeRect(pad, y0, side, side);
    let y = y0 + side + fs * 0.7;
    ctx.font = "700 " + Math.round(fs * 0.82) + "px " + MONO;
    const vis = planeOn ? surfaces.filter((s) => s.visible) : [];
    if (!vis.length) { ctx.fillStyle = P.muted; ctx.fillText(t(planeOn ? "sec.none" : "sec.off"), pad, y); }
    vis.forEach((s) => {
      if (y > H - fs) return;
      ctx.fillStyle = css(PALETTE[s.pal].f); ctx.beginPath(); ctx.arc(pad + fs * 0.35, y + fs * 0.45, fs * 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = P.ink; ctx.fillText(fitText(ctx, clsText(s), W - 2 * pad - fs * 0.9), pad + fs * 0.9, y);
      y += fs * 1.35;
    });
  }
  const secCanvas = $("sec"), secCtx = secCanvas.getContext("2d");
  // nel visore: una scheda accanto alla finestra (si muove con lei), 0,3 m di larghezza
  const XS = { W: 512, H: 752, M: 0.3 };
  const xsCanvas = document.createElement("canvas"); xsCanvas.width = XS.W; xsCanvas.height = XS.H;
  const xsCtx = xsCanvas.getContext("2d"), xsTex = new THREE.CanvasTexture(xsCanvas);
  xsTex.anisotropy = 4;
  const xsCard = new THREE.Group();
  const xsH = (XS.M * XS.H) / XS.W;
  const xsMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(XS.M, xsH), new THREE.MeshBasicMaterial({ map: xsTex }));
  const xsShadow = new THREE.Mesh(new THREE.PlaneBufferGeometry(XS.M, xsH), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 }));
  xsShadow.position.set(0.008, -0.008, -0.004);
  xsCard.add(xsShadow, xsMesh);
  let lastXs = 0;
  function refreshPanels(force) {
    if (!renderer.xr.isPresenting) drawSection(secCtx, secCanvas.width, secCanvas.height, C, 2); // la pagina è nascosta nel visore
    else {
      const now = performance.now();
      if (force || now - lastXs > 60) { drawSection(xsCtx, XS.W, XS.H, C, 4); xsCtx.lineWidth = 8; xsCtx.strokeStyle = C.ink; xsCtx.strokeRect(4, 4, XS.W - 8, XS.H - 8); xsTex.needsUpdate = true; lastXs = now; }
    }
    const txt = planeText();
    if (txt !== refreshPanels.lastTxt || force) { // equazione del piano sotto il piano (sprite 3D)
      refreshPanels.lastTxt = txt;
      const g = eqCanvas.getContext("2d"); g.clearRect(0, 0, 640, 96);
      g.font = "700 50px " + MONO; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 10; g.lineJoin = "round"; g.strokeStyle = C.halo; g.strokeText(txt, 320, 50);
      g.fillStyle = "#d97706"; g.fillText(txt, 320, 50); eqTex.needsUpdate = true;
      if (!ui.xr) $("planeeq").textContent = txt;
    }
    if (!ui.xr) $("snaplabel").textContent = snapLabel ? t("snap.on", { s: snapLabel }) : "";
  }

  // ---------- selezione e pagina ----------
  let statusText = "";
  function setStatus(tx, err) { statusText = tx; const s = $("status"); s.textContent = tx; s.dataset.err = err ? "1" : ""; }
  function trisText(s) { return t("st.tris", { n: s.tris.toLocaleString(kit.getLang ? kit.getLang() : "it"), ms: Math.round(s.ms || 0) }); }
  function renderChips() {
    const box = $("chips"); box.innerHTML = "";
    surfaces.forEach((s) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lg" + (s === selected ? " on" : "") + (s.visible ? "" : " hid"); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", s === selected ? "true" : "false");
      b.innerHTML = `<i class="sw" style="background:${css(PALETTE[s.pal].f)}"></i><span></span><span class="vis" role="checkbox"></span>`;
      b.children[1].textContent = sName(s);
      const v = b.children[2]; v.textContent = s.visible ? "◉" : "○"; v.title = t("o.vis"); v.setAttribute("aria-checked", s.visible ? "true" : "false");
      b.addEventListener("click", (e) => { if (e.target === v) { setVisible(s, !s.visible); refreshPanels(true); } else select(s); });
      box.appendChild(b);
    });
    $("del").disabled = surfaces.length <= 1;
    $("add").disabled = surfaces.length >= PALETTE.length;
  }
  function select(s) { selected = s; renderChips(); syncFields(); if (s.presetId) ensureThumb(s.presetId, true); }
  let mode = "implicit";
  function showMode(m) { mode = m; for (const b of $("modeSeg").children) b.classList.toggle("on", b.dataset.v === m); $("improw").hidden = m === "param"; $("parrow").hidden = m !== "param"; }
  function syncFields() {
    const s = selected; if (!s) return;
    showMode(s.kind === "param" ? "param" : "implicit");
    $("eq").value = s.eq; $("range").value = fmtNum(s.R, 2);
    renderParamSliders(); syncDomainFields();
    for (const k of ["fx", "fy", "fz", "u0", "u1", "v0", "v1"]) $(k).value = s[k];
    $("res").value = s.N; $("resv").textContent = s.N;
    $("objName").textContent = sName(s);
    syncTransform();
    setStatus(s.tris ? trisText(s) : "");
  }
  function syncTransform() {
    const s = selected; if (!s || ui.xr) return; const act = document.activeElement;
    const set = (id, v, d) => { const el = $(id); if (el !== act) el.value = fmtNum(v, d); };
    set("px", s.group.position.x, 2); set("py", s.group.position.y, 2); set("pz", s.group.position.z, 2);
    set("rx", s.group.rotation.x / D2R, 0); set("ry", s.group.rotation.y / D2R, 0); set("rz", s.group.rotation.z / D2R, 0);
    set("sc", s.group.scale.x, 2);
  }
  function syncPlaneControls() {
    if (ui.xr) return;
    const a = planeAngles(), act = document.activeElement;
    const set = (id, v) => { if ($(id) !== act) $(id).value = v; };
    set("pth", Math.round(a.th)); set("pph", Math.round(a.ph)); set("pd", Math.round(a.d * 100) / 100);
    $("pthv").textContent = fmtNum(a.th, 0, "°"); $("pphv").textContent = fmtNum(a.ph, 0, "°"); $("pdv").textContent = f2(a.d);
  }
  function syncToggles() {
    $("planeon").setAttribute("aria-pressed", planeOn ? "true" : "false");
    $("clip").setAttribute("aria-pressed", clipOn ? "true" : "false");
    $("snap").setAttribute("aria-pressed", snapOn ? "true" : "false");
    $("undoBtn").disabled = !undoSlot;
    $("undoBtn").title = undoSlot ? t("t.undoOf", { a: t(undoSlot.label) }) : "";
  }
  // legge l'editor e ricostruisce la superficie selezionata; p = preset da cui proviene (facoltativo)
  function applyEditor(p) {
    const s = selected; if (!s) return false;
    const par = mode === "param", N = Math.round(+$("res").value);
    const next = par ? { kind: "param", fx: $("fx").value, fy: $("fy").value, fz: $("fz").value, u0: $("u0").value, u1: $("u1").value, v0: $("v0").value, v1: $("v1").value } : { kind: "implicit", eq: $("eq").value };
    try {
      if (par) { Core.compileParam(next.fx, next.fy, next.fz); ["u0", "u1", "v0", "v1"].forEach((k) => Core.evalNumber(next[k])); }
      else Core.compile(next.eq);
    } catch (err) { setStatus(err.message, true); return false; }
    const backup = {}; ["kind", "eq", "R", "bounds", "params", "fx", "fy", "fz", "u0", "u1", "v0", "v1", "N", "presetId", "cone", "twoSided"].forEach((k) => (backup[k] = s[k]));
    Object.assign(s, next); s.N = N;
    if (p && p.id) { s.presetId = p.id; s.cone = !!p.cone; s.twoSided = !!p.twoSided; s.bounds = boundsOf(p); s.params = paramsOfPreset(p); }
    else {
      const m = Core.PRESETS.find((x) => x.kind === s.kind && (s.kind === "param" ? x.fx === s.fx && x.fy === s.fy && x.fz === s.fz : x.eq === s.eq));
      if (m) { s.presetId = m.id; s.cone = !!m.cone; s.twoSided = !!m.twoSided; }
      else { s.presetId = null; s.cone = s.kind !== "param" && isCone(s.eq); s.twoSided = false; }
    }
    try { rebuild(s); } catch (err) { Object.assign(s, backup); setStatus(t("st.fail", { msg: err.message }), true); return false; }
    renderChips(); $("objName").textContent = sName(s);
    if (s.presetId) ensureThumb(s.presetId, true);
    if (s.tris === 0) setStatus(t(s.kind === "param" ? "st.emptyPar" : "st.emptyImp"), true);
    else setStatus(trisText(s));
    return true;
  }
  function fillEditor(p) { // copia un preset nell'editor
    showMode(p.kind === "param" ? "param" : "implicit");
    if (p.kind === "param") for (const k of ["fx", "fy", "fz", "u0", "u1", "v0", "v1"]) $(k).value = p[k];
    else { $("eq").value = p.eq; $("range").value = fmtNum(p.R || 2, 2); }
    $("res").value = p.N || 48; $("resv").textContent = $("res").value;
  }
  function usePreset(p) { fillEditor(p); applyEditor(p); }
  function cyclePreset(dir) {
    const n = Core.PRESETS.length, i = Core.PRESETS.findIndex((x) => x.id === (selected && selected.presetId));
    usePreset(Core.PRESETS[((i < 0 ? 0 : i) + dir + n) % n]);
  }
  // cursori dei parametri (pagina): ridisegno a N ≤ 32 mentre si trascina, a N pieno al rilascio
  let parBusy = false;
  function renderParamSliders() {
    const box = $("parsliders"), wrap = $("parwrap");
    const q = selected, names = q ? Object.keys(q.params || {}) : [], sig = (q ? q.id : "") + ":" + names.join(",");
    wrap.hidden = !names.length;
    if (box.dataset.sig === sig) {
      names.forEach((k) => { const r = box._r && box._r[k]; if (r && document.activeElement !== r.inp) { r.inp.value = q.params[k].v; r.out.textContent = f2(q.params[k].v); } });
      return;
    }
    box.dataset.sig = sig; box.innerHTML = ""; box._r = {};
    names.forEach((k) => {
      const pr = q.params[k], d = document.createElement("div");
      d.className = "ctl";
      d.innerHTML = `<label><span></span> <b></b></label><input type="range" step="0.01">`;
      const out = d.querySelector("b"), inp = d.querySelector("input");
      d.querySelector("span").textContent = k;
      inp.min = pr.min; inp.max = pr.max; inp.value = pr.v; out.textContent = f2(pr.v); box._r[k] = { inp, out };
      inp.addEventListener("input", () => { pr.v = +inp.value; out.textContent = f2(pr.v); if (parBusy) return; parBusy = true; requestAnimationFrame(() => { parBusy = false; rebuildSafe(q, Math.min(q.N, 32)); }); });
      inp.addEventListener("change", () => { pr.v = +inp.value; out.textContent = f2(pr.v); if (rebuildSafe(q)) setStatus(trisText(q)); });
      box.appendChild(d);
    });
  }
  // dominio per asse (pagina)
  const DOMIDS = ["dxl", "dxh", "dyl", "dyh", "dzl", "dzh"];
  function syncDomainFields() {
    const q = selected, act = document.activeElement; if (!q || ui.xr) return;
    DOMIDS.forEach((id, i) => { const el = $(id); if (el !== act) el.value = fmtNum(q.bounds[i], 2); });
  }
  function readDomainFields() {
    const q = selected; if (!q) return;
    const b = DOMIDS.map((id) => parseNum($(id).value));
    if (b.some((v) => !isFinite(v)) || !(b[0] < b[1] && b[2] < b[3] && b[4] < b[5])) { setStatus(t("st.badDomain"), true); return; }
    q.bounds = b.map((v) => clamp(v, -10, 10));
    if (rebuildSafe(q)) setStatus(q.tris ? trisText(q) : t("st.emptyImp"), !q.tris);
  }
  function fillLibrary() {
    const sel = $("preset"), keep = sel.value || "cono";
    sel.innerHTML = "";
    Core.GROUPS.forEach((g, gi) => {
      const og = document.createElement("optgroup"); og.label = t("gr." + gi);
      Core.PRESETS.filter((p) => p.group === g).forEach((p) => { const o = document.createElement("option"); o.value = p.id; o.textContent = prName(p); og.appendChild(o); });
      sel.appendChild(og);
    });
    sel.value = keep;
  }
  function restoreSurface(s) { // posizione, rotazione e scala originali nel sistema di riferimento
    s.group.position.set(0, 0, 0); s.group.rotation.set(0, 0, 0); s.group.scale.setScalar(1); s.group.updateMatrix(); dirty = true;
    if (s === selected) syncTransform();
  }
  function restorePlane() { setPlaneFromAngles(0, 0, 0.5); snapLabel = ""; dirty = true; syncPlaneControls(); refreshPanels(); }
  function resetView() { frameRoot.position.copy(HOME); frameRoot.quaternion.identity(); frameRoot.scale.setScalar(DEF_SCALE); cam.az = 0.6; cam.el = 0.35; cam.dist = 1.5; }
  function resetAll() { if (ui.xr) xr.recentre(); else resetView(); restorePlane(); surfaces.forEach(restoreSurface); }
  function soloSurface(q) {
    const solo = q.visible && surfaces.every((o) => o === q || !o.visible);
    surfaces.forEach((o) => { o.visible = solo ? true : o === q; o.group.visible = o.visible; }); dirty = true; renderChips();
  }
  function duplicate(q) {
    if (surfaces.length >= PALETTE.length) return;
    pushUndo("u.dup");
    const d = snapScene().surfaces[surfaces.indexOf(q)], ns = addSurface(d.pre ? d.pre : d);
    if (ns) { loadInto(ns, d); ns.group.position.x += 0.4; ns.group.position.z += 0.3; ns.group.updateMatrix(); select(ns); }
  }

  // ---------- scene: salvate, lezioni, annulla ----------
  const SCENES_KEY = "scenes.v1"; // kit store: surface-lab-xr.scenes.v1 (la stessa chiave di prima)
  let saved = [], undoSlot = null;
  try { const a = JSON.parse(store.get(SCENES_KEY) || "[]"); if (Array.isArray(a)) saved = a; } catch (e) { saved = []; }
  const persist = () => { const v = JSON.stringify(saved); store.set(SCENES_KEY, v); return store.get(SCENES_KEY) === v; }; // il kit tace gli errori: si rilegge per sapere se è stata salvata
  const poseOf = (o) => ({ p: o.position.toArray(), q: [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w], s: o.scale.x });
  function applyPose(o, d) { o.position.fromArray(d.p); o.quaternion.set(d.q[0], d.q[1], d.q[2], d.q[3]); o.scale.setScalar(d.s); o.updateMatrix(); dirty = true; }
  function snapScene(name) { // lo stato attuale come scena (formato di scene.js); le superfici di libreria si salvano per id
    const same = (q, pr) => pr && q.kind === pr.kind && (q.kind === "param" ? q.fx === pr.fx && q.fy === pr.fy && q.fz === pr.fz && q.u0 === pr.u0 && q.u1 === pr.u1 && q.v0 === pr.v0 && q.v1 === pr.v1 : q.eq === pr.eq);
    return { v: 1, name: name || "", frame: poseOf(frameRoot), plane: { p: planeG.position.toArray(), q: [planeG.quaternion.x, planeG.quaternion.y, planeG.quaternion.z, planeG.quaternion.w] },
      planeOn, clipOn, clipSide, snapOn, sel: Math.max(0, surfaces.indexOf(selected)),
      surfaces: surfaces.map((q) => {
        const pr = q.presetId && Core.presetById(q.presetId), o = Object.assign({ vis: q.visible, pal: q.pal }, poseOf(q.group));
        if (same(q, pr)) { o.pre = pr.id; if (q.N !== pr.N) o.N = q.N; }
        else if (q.kind === "param") Object.assign(o, { kind: "param", name: sName(q), fx: q.fx, fy: q.fy, fz: q.fz, u0: q.u0, u1: q.u1, v0: q.v0, v1: q.v1, N: q.N, twoSided: q.twoSided });
        else Object.assign(o, { kind: "implicit", name: sName(q), eq: q.eq, R: q.R, N: q.N, cone: q.cone });
        if (q.kind !== "param" && (!pr || q.bounds.some((v, i) => v !== boundsOf(pr)[i]))) o.b = q.bounds.slice();
        if (Object.keys(q.params || {}).length) o.par = parVals(q);
        return o;
      }) };
  }
  function loadInto(q, d) {
    const ref = d.pre ? Core.presetById(d.pre) : d;
    q.presetId = d.pre || null; q.kind = ref.kind; q.eq = ref.eq || ""; q.R = d.R || ref.R || 2;
    q.bounds = d.b ? d.b.slice() : boundsOf({ R: q.R }); q.params = d.pre ? paramsOfPreset(ref) : {};
    Object.keys(d.par || {}).forEach((k) => { const o = q.params[k] || { v: 1, min: Core.DEF_PARAM[1], max: Core.DEF_PARAM[2] }; o.v = d.par[k]; o.min = Math.min(o.min, o.v); o.max = Math.max(o.max, o.v); q.params[k] = o; });
    ["fx", "fy", "fz"].forEach((k) => { q[k] = ref[k] || ""; }); q.u0 = ref.u0 || "0"; q.u1 = ref.u1 || "2*pi"; q.v0 = ref.v0 || "0"; q.v1 = ref.v1 || "2*pi";
    q.N = d.N || ref.N || 48; q.cone = !!ref.cone; q.twoSided = !!ref.twoSided;
    try { rebuild(q); } catch (err) { setStatus(t("st.fail", { msg: err.message }), true); }
    applyPose(q.group, d); q.visible = d.vis !== false; q.group.visible = q.visible;
  }
  function pushUndo(lbl) { undoSlot = { label: lbl, raw: snapScene() }; syncToggles(); }
  function applyScene(raw, lbl) { // lbl: se c'è, prima si salva lo stato per Annulla
    const v = SceneIO.validate(raw, Core);
    if (!v.ok) { setStatus(t("st.badScene", { e: v.errors.join("; ") }), true); return false; }
    if (lbl) pushUndo(lbl);
    const sc = v.scene;
    while (surfaces.length > 1) removeSurface(surfaces[surfaces.length - 1]);
    loadInto(surfaces[0], sc.surfaces[0]);
    for (let i = 1; i < sc.surfaces.length; i++) { const d = sc.surfaces[i], ns = addSurface(d.pre ? d.pre : d); if (ns) loadInto(ns, d); }
    if (sc.frame && !ui.xr) applyPose(frameRoot, sc.frame); // nel visore il riferimento resta dov'è (davanti a chi guarda)
    if (sc.plane.theta !== undefined) setPlaneFromAngles(sc.plane.theta, sc.plane.phi, sc.plane.d);
    else { planeG.position.fromArray(sc.plane.p); planeG.quaternion.set(sc.plane.q[0], sc.plane.q[1], sc.plane.q[2], sc.plane.q[3]); }
    planeG.updateMatrix();
    clipOn = sc.clipOn; clipSide = sc.clipSide; snapOn = sc.snapOn; snapLabel = "";
    applyClipFlag(); setPlaneOn(sc.planeOn);
    select(surfaces[Math.min(sc.sel, surfaces.length - 1)]);
    renderChips(); dirty = true; syncPlaneControls(); syncToggles(); refreshPanels(true); refreshSceUI();
    return true;
  }
  function doUndo() { // un solo passo, con "ripeti" premendo di nuovo
    if (!undoSlot) return;
    const cur = snapScene(), u = undoSlot;
    undoSlot = { label: u.label, raw: cur };
    applyScene(u.raw); curScene = null; refreshSceUI();
    sound("tap");
  }
  const hhmm = (ms) => { const d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); };
  let curScene = null; // la scena aperta (una lezione o una scena salvata): evidenziata negli elenchi
  let sceView = "lessons", minePg = 0; // nella finestra del visore: quale elenco, e la pagina delle mie scene (3 per pagina)
  const MINE_PG = 3;
  function saveScene() { // restituisce il nome, o null se il browser non concede spazio
    const sn = snapScene(), nm = surfaces.slice(0, 2).map(sName).join(" + ") + (surfaces.length > 2 ? " +" + (surfaces.length - 2) : "");
    let id = "sv" + Date.now().toString(36); while (saved.some((q) => q.id === id)) id += "x"; // due salvataggi nello stesso millisecondo
    sn.name = nm; saved.push({ id, name: nm, ts: Date.now(), data: sn }); if (saved.length > 24) saved.shift();
    const ok = persist(); setStatus(ok ? t("st.saved", { n: nm }) : t("st.noSpace"), !ok);
    if (ok) { curScene = id; sceView = "mine"; minePg = 0; }
    refreshSceUI(); return ok ? nm : null;
  }
  const lessonName = (l) => t("ls." + l.id);
  const mineList = () => saved.slice().reverse(); // la più recente per prima
  const dispName = (e) => (e.named ? String(e.name) : String(e.name || "").replace(/ · \d\d:\d\d$/, "")); // le scene salvate prima del kit avevano l'ora nel nome (non quelle rinominate)
  const sceById = (id) => { const l = SceneIO.LESSONS.find((q) => q.id === id); if (l) return { id, name: lessonName(l), data: l.data, lesson: true }; return saved.find((q) => q.id === id) || null; };
  function openScene(id) { // apre una lezione o una scena salvata (Annulla riporta quella di prima)
    const e = sceById(id); if (!e || !applyScene(e.data, "u.open")) return null;
    curScene = id; setStatus(t("s.opened", { n: e.lesson ? e.name : dispName(e) })); refreshSceUI(); return e;
  }
  function deleteScene(id) {
    const e = saved.find((q) => q.id === id); if (!e) return null;
    saved = saved.filter((q) => q.id !== id); persist(); if (curScene === id) curScene = null;
    minePg = Math.min(minePg, Math.max(0, Math.ceil(saved.length / MINE_PG) - 1)); refreshSceUI(); return e;
  }
  const lang = () => (kit.getLang ? kit.getLang() : "it");
  const sameDay = (ms) => new Date(ms).toDateString() === new Date().toDateString();
  const dayText = (ms) => (sameDay(ms) ? t("s.today") : new Date(ms).toLocaleDateString(lang(), { day: "numeric", month: "short", year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }));
  const surfText = (d) => { const n = (d && d.surfaces && d.surfaces.length) || 1; return n === 1 ? t("s.surf1") : t("s.surfN", { n }); };
  const escH = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function refreshSceUI() {
    const cur = escH(t("s.current"));
    const row = (id, name, sub, del) => '<li><button class="scrow" type="button" data-id="' + escH(id) + '"' + (id === curScene ? ' aria-current="true"' : "") + '><span class="nm" data-cur="' + cur + '">' + escH(name) + '</span><span class="sub">' + escH(sub) + "</span></button>" +
      (del ? '<button class="scren" type="button" data-ren="' + escH(id) + '" aria-label="' + escH(t("s.renAria", { n: name })) + '">' + kit.icon("pencil") + "</button>" : "") +
      (del ? '<button class="scdel" type="button" data-del="' + escH(id) + '" aria-label="' + escH(t("s.delAria", { n: name })) + '">' + kit.icon("close") + "</button>" : "") + "</li>";
    $("sc-lessons").innerHTML = SceneIO.LESSONS.map((l) => row(l.id, lessonName(l), t("ln." + l.id))).join("");
    const mine = mineList();
    $("sc-mine").innerHTML = mine.map((e) => row(e.id, dispName(e), dayText(e.ts) + " " + hhmm(e.ts) + " · " + surfText(e.data), true)).join("");
    $("sc-mine").hidden = !mine.length; $("sc-empty").hidden = !!mine.length;
  }
  const sceMsg = (tx, err) => { const m = $("sc-msg"); m.textContent = tx; m.dataset.err = err ? "1" : ""; };
  const sceneUrl = () => location.origin + location.pathname.replace(/index\.html$/, "") + "#" + SceneIO.encode(snapScene("Scena"));
  function applyHash() { // un link «…#s3d1.…» apre la scena (QR letto da un telefono, comando adb per la Quest)
    const m = /^#(s3d1\.[A-Za-z0-9_-]+)/.exec(location.hash); if (!m) return;
    const r = SceneIO.decode(m[1], Core);
    if (!r.ok) { setStatus(t("st.badLink", { e: r.errors.join("; ") }), true); return; }
    if (applyScene(r.scene, "u.link")) setStatus(t("st.fromLink"));
  }
  window.addEventListener("hashchange", applyHash);

  // ---------- maniglie del dominio (sulle facce della scatola della superficie scelta) ----------
  let domHandles = false;
  const FACE_COL = 0xf0e442;
  function ensureHandles(q) {
    if (q.handles) return;
    q.handles = [];
    for (let a = 0; a < 3; a++) for (let sd = 0; sd < 2; sd++) {
      const h = new THREE.Mesh(new THREE.SphereBufferGeometry(1, 12, 10), new THREE.MeshBasicMaterial({ color: FACE_COL, transparent: true, opacity: 0.92, depthTest: false }));
      h.renderOrder = 12; h.userData.grab = { scalable: false, kind: "face" }; h.userData.face = { s: q, axis: a, side: sd }; h.visible = false;
      q.group.add(h); q.handles.push(h);
    }
  }
  function placeHandles(q, skip) { // al centro di ogni faccia; raggio ~1,3 cm nel mondo
    const b = q.bounds, ws = q.group.matrixWorld.getMaxScaleOnAxis() || 1, c = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2];
    q.handles.forEach((h) => {
      const f = h.userData.face; h.scale.setScalar(0.013 / ws); if (h === skip) return;
      const pos = c.slice(); pos[f.axis] = b[f.axis * 2 + f.side]; h.position.fromArray(pos); h.quaternion.set(0, 0, 0, 1); h.updateMatrix();
    });
  }
  function updateHandles() {
    surfaces.forEach((q) => { if (q.handles) q.handles.forEach((h) => { h.visible = false; }); });
    const q = selected; if (!q || q.kind === "param" || !domHandles || !q.visible || !ui.xr) return;
    ensureHandles(q);
    const g = objGrab.target && objGrab.target.userData.face && objGrab.target.userData.face.s === q ? objGrab.target : null;
    if (g) { // la maniglia scorre solo lungo il suo asse; il valore diventa il limite della scatola
      const f = g.userData.face, i = f.axis * 2 + f.side, b = q.bounds, v = g.position.getComponent(f.axis);
      b[i] = f.side === 0 ? Math.max(-10, Math.min(b[i + 1] - 0.25, v)) : Math.min(10, Math.max(b[i - 1] + 0.25, v));
      setBoxGeom(q, b); dirty = true;
      const c = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2]; c[f.axis] = b[i]; g.position.fromArray(c); g.updateMatrix();
    }
    placeHandles(q, g);
    q.handles.forEach((h) => { h.visible = true; });
  }
  // al rilascio di una maniglia si ricalcola la superficie (e si può annullare)
  let gPrev = null, faceUndo = null;
  function trackGrab() {
    const tg = objGrab.target;
    if (tg === gPrev) return;
    if (gPrev && gPrev.userData.face) { rebuildSafe(gPrev.userData.face.s); if (faceUndo) { undoSlot = { label: "u.domain", raw: faceUndo }; faceUndo = null; syncToggles(); } }
    if (tg && tg.userData.face) faceUndo = snapScene();
    gPrev = tg;
  }

  // ---------- sonda: punto, gradiente, normale, piano tangente ----------
  let probeMode = false, showTg = false, pinned = null;
  const live = [null, null]; // la sonda di ogni sorgente
  const _pw = new THREE.Vector3(), _nw = new THREE.Vector3(), _zz = new THREE.Vector3(0, 0, 1), _pi2 = new THREE.Matrix4(), _qo = new THREE.Vector3();
  function makeProbeVis() {
    const root = new THREE.Group(), dot = new THREE.Mesh(new THREE.SphereBufferGeometry(0.006, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf0e442, depthTest: false, transparent: true })); // transparent: dopo le mani
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.05, 0xff8a3d, 0.016, 0.011);
    [arrow.line.material, arrow.cone.material].forEach((m) => { m.depthTest = false; m.transparent = true; });
    const tg = new THREE.Mesh(new THREE.PlaneBufferGeometry(0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xf0e442, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 150; const tex = new THREE.CanvasTexture(cv);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); tag.scale.set(0.2, 0.0586, 1); tag.renderOrder = 16;
    dot.renderOrder = arrow.renderOrder = 15; arrow.line.renderOrder = arrow.cone.renderOrder = 15;
    root.add(dot, arrow, tg, tag); root.visible = false; scene.add(root);
    return { root, arrow, tg, tag, cv, tex, text: "" };
  }
  const probeVis = [makeProbeVis(), makeProbeVis()], pinVis = makeProbeVis();
  function probeData(sf, worldPoint) { // il punto della superficie più vicino, con la normale (e il gradiente se implicita)
    _pi2.copy(sf.group.matrixWorld).invert();
    const pl0 = worldPoint.clone().applyMatrix4(_pi2).toArray();
    if (sf.kind !== "param" && sf.fn) {
      const r = PMx.project(sf.fn, pl0, 5), n = r.ok ? PMx.norm(r.g) : null;
      return n ? { sid: sf.id, pl: r.p, nl: n, g: r.g, hasGrad: true } : null;
    }
    const S = sf.samples, nrm = sf.front.geometry.attributes.normal; if (!S || !nrm) return null;
    let bi = -1, bd = Infinity;
    for (let k = 0; k < S.length; k += 3) { const dx = S[k] - pl0[0], dy = S[k + 1] - pl0[1], dz = S[k + 2] - pl0[2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = k / 3; } }
    if (bi < 0) return null;
    const vi = Math.min(bi * (sf.skip || 1), nrm.count - 1), n = PMx.norm([nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi)]);
    return n ? { sid: sf.id, pl: [S[bi * 3], S[bi * 3 + 1], S[bi * 3 + 2]], nl: n, g: null, hasGrad: false } : null;
  }
  function showProbe(vis, d) {
    const sf = d && surfaces.find((q) => q.id === d.sid);
    vis.root.visible = !!sf; if (!sf) return;
    _pw.fromArray(d.pl).applyMatrix4(sf.group.matrixWorld); _nw.fromArray(d.nl).transformDirection(sf.group.matrixWorld);
    vis.root.position.copy(_pw); vis.arrow.setDirection(_nw); vis.arrow.setLength(0.05, 0.016, 0.011);
    vis.tg.visible = showTg; vis.tg.quaternion.setFromUnitVectors(_zz, _nw);
    vis.tag.position.copy(_nw).multiplyScalar(0.07).add(_qo.set(0, 0.04, 0));
    const nr = new THREE.Vector3().fromArray(d.nl).applyQuaternion(sf.group.quaternion).toArray();
    const lines = ["P  " + PMx.fmtVec(d.pl), d.hasGrad ? "∇F " + PMx.fmtVec(d.g) : t("pb.noGrad"), "n̂  " + PMx.fmtVec(nr) + " " + t("pb.ref")], tx = lines.join("|");
    if (tx !== vis.text) {
      vis.text = tx; const g = vis.cv.getContext("2d"); g.clearRect(0, 0, 512, 150);
      g.fillStyle = PAL.dark.card; g.fillRect(4, 4, 504, 142); g.lineWidth = 6; g.strokeStyle = "#f0e442"; g.strokeRect(3, 3, 506, 144);
      g.fillStyle = PAL.dark.ink; g.font = "700 27px " + MONO; g.textAlign = "left"; g.textBaseline = "middle";
      lines.forEach((l, i) => g.fillText(l, 22, 32 + i * 44)); vis.tex.needsUpdate = true;
    }
  }
  // il punto più vicino a un raggio tra i campioni di una superficie (coordinate locali, d normalizzato)
  function nearestOnRay(S, o, d, maxD) {
    let bt = Infinity; const m2 = maxD * maxD;
    for (let k = 0; k < S.length; k += 3) {
      const vx = S[k] - o[0], vy = S[k + 1] - o[1], vz = S[k + 2] - o[2], tt = vx * d[0] + vy * d[1] + vz * d[2];
      if (tt <= 0 || tt >= bt) continue;
      if (vx * vx + vy * vy + vz * vz - tt * tt < m2) bt = tt;
    }
    return bt < Infinity ? bt : null;
  }
  const _im = new THREE.Matrix4(), _io = new THREE.Vector3(), _id = new THREE.Vector3();
  function raySurface(o, d) { // la superficie colpita dal raggio (entro 3,5 cm dai suoi campioni) e il punto
    let best = null;
    for (const s of surfaces) {
      if (!s.visible || !s.samples) continue;
      _im.copy(s.group.matrixWorld).invert();
      _io.copy(o).applyMatrix4(_im); _id.copy(d).transformDirection(_im);
      const ws = s.group.matrixWorld.getMaxScaleOnAxis(), tt = nearestOnRay(s.samples, _io.toArray(), _id.toArray(), 0.035 / ws);
      if (tt !== null) { const tw = tt * ws; if (tw < 6 && (!best || tw < best.t)) best = { s, t: tw, point: o.clone().addScaledVector(d, tw) }; }
    }
    return best;
  }
  function probeFor(s) { // mano: vicino alla punta dell'indice (5 cm); controller, o mano che punta: lungo il raggio
    const sf = s.kind === "hand" ? surfAt(s.tip, 0.05) : null;
    if (sf) return probeData(sf, s.tip);
    if (!hasRay(s)) return null;
    const h = raySurface(s.rayO, s.rayD);
    return h ? probeData(h.s, h.point) : null;
  }

  // ---------- che cosa afferra una mano (o un controller) ----------
  const _q = new THREE.Vector3(), _i = new THREE.Matrix4(), _hp = new THREE.Vector3();
  const REACH_SURF = 0.06, REACH_AXES = 0.05, REACH_PLANE = 0.06;
  function surfAt(pos, reach) {
    let best = null, bd = reach;
    for (const s of surfaces) {
      if (!s.visible || !s.samples || s.locked) continue;
      _i.copy(s.group.matrixWorld).invert(); _q.copy(pos).applyMatrix4(_i);
      const ws = s.group.matrixWorld.getMaxScaleOnAxis(), S = s.samples;
      let m = Infinity;
      for (let k = 0; k < S.length; k += 3) { const dx = S[k] - _q.x, dy = S[k + 1] - _q.y, dz = S[k + 2] - _q.z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
      const d = Math.sqrt(m) * ws; if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  // maniglie del dominio > superficie (campione più vicino) > assi (il sistema di riferimento) > piano
  function pick(pos) {
    if (selected && domHandles && selected.handles && selected.kind !== "param") {
      let hb = null, hd = 0.04;
      for (const h of selected.handles) { if (!h.visible) continue; h.getWorldPosition(_hp); const d = _hp.distanceTo(pos); if (d < hd) { hd = d; hb = h; } }
      if (hb) return hb;
    }
    const sf = surfAt(pos, REACH_SURF);
    if (sf) return sf.group;
    _i.copy(mathG.matrixWorld).invert(); _q.copy(pos).applyMatrix4(_i);
    const wsF = mathG.matrixWorld.getMaxScaleOnAxis(), c = [_q.x, _q.y, _q.z];
    let da = Infinity;
    for (let a = 0; a < 3; a++) { const o = [0, 1, 2].filter((i) => i !== a), tt = clamp(c[a], -FR, FR); da = Math.min(da, Math.hypot(c[a] - tt, c[o[0]], c[o[1]])); }
    if (da * wsF < REACH_AXES) return frameRoot;
    _i.copy(planeG.matrixWorld).invert(); _q.copy(pos).applyMatrix4(_i);
    const dp = Math.hypot(Math.max(Math.abs(_q.x) - PR, 0), Math.max(Math.abs(_q.y) - PR, 0), _q.z) * planeG.matrixWorld.getMaxScaleOnAxis();
    return planeOn && dp < REACH_PLANE ? planeG : null;
  }
  const pickObj = (pos) => { const o = pick(pos); return o === frameRoot ? null : o; };
  // etichetta col nome dell'oggetto indicato (si legge prima di afferrarlo)
  const tagCanvas = document.createElement("canvas"); tagCanvas.width = 384; tagCanvas.height = 72;
  const tagTex = new THREE.CanvasTexture(tagCanvas);
  const hoverTag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, depthTest: false, transparent: true }));
  hoverTag.scale.set(0.2, 0.0375, 1); hoverTag.renderOrder = 14; hoverTag.visible = false; scene.add(hoverTag);
  let tagText = "";
  const _tp = new THREE.Vector3();
  function updateTag(o) {
    let name = null;
    if (o && o.userData.face) { const f = o.userData.face; name = t("tag.face", { a: "xyz"[f.axis], s: t(f.side ? "tag.max" : "tag.min") }); o.getWorldPosition(_tp); _tp.y += 0.05; }
    else if (o === planeG) { name = t("tag.plane"); planeG.getWorldPosition(_tp); _tp.y += PR * frameRoot.scale.x * 0.5 + 0.06; }
    else if (o === frameRoot) { name = t("tag.frame"); frameRoot.getWorldPosition(_tp); _tp.y += FR * frameRoot.scale.x + 0.06; }
    else if (o) {
      const sf = surfaces.find((q) => q.group === o);
      if (sf) {
        name = sName(sf) + (sf.locked ? " · " + t("o.locked") : "");
        const b = sf.bbox, ws = sf.group.matrixWorld.getMaxScaleOnAxis();
        if (b && isFinite(b[0])) { _tp.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2).applyMatrix4(sf.group.matrixWorld); _tp.y += 0.5 * Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * ws + 0.06; }
        else sf.group.getWorldPosition(_tp);
      }
    }
    hoverTag.visible = !!name;
    if (!name) return;
    hoverTag.position.copy(_tp);
    if (name !== tagText) {
      tagText = name;
      const g = tagCanvas.getContext("2d"); g.clearRect(0, 0, 384, 72);
      g.fillStyle = "#f0e442"; g.fillRect(4, 4, 376, 64); g.lineWidth = 6; g.strokeStyle = "#06201c"; g.strokeRect(3, 3, 378, 66);
      g.fillStyle = "#06201c"; g.font = "700 28px " + MONO; g.textAlign = "center"; g.textBaseline = "middle";
      let tx = name; while (tx.length > 3 && g.measureText(tx).width > 350) tx = tx.slice(0, -2) + "…";
      g.fillText(tx, 192, 38); tagTex.needsUpdate = true;
    }
  }
  function highlight(o) { // l'oggetto che si sta per afferrare: schiarito, con il riquadro pieno e giallo
    surfaces.forEach((s) => {
      const on = o === s.group;
      s.frontMat.emissive.setHex(on ? 0x5a5a5a : 0); s.backMat.emissive.setHex(on ? 0x5a3a10 : 0);
      s.box.material.opacity = on ? 1 : 0.35; s.box.material.color.setHex(on ? 0xfacc15 : PALETTE[s.pal].f);
      if (s.handles) s.handles.forEach((h) => h.material.color.setHex(o === h ? 0xffffff : FACE_COL));
    });
    planeMat.opacity = o === planeG ? 0.5 : 0.16; planeEdge.material.color.setHex(o === planeG ? 0xffffff : 0xd9a400);
    const f = o === frameRoot; frameBoxMat.color.setHex(f ? 0xfacc15 : FRAME_BOX_COLOR); frameBoxMat.opacity = f ? 1 : 0.5;
    updateTag(o);
  }

  // ---------- anteprime delle superfici (finestra: l'anteprima della superficie scelta) ----------
  const THUMB_W = 172, THUMB_H = 112, thumbs = {}, thumbQueue = [];
  let thumbVer = 0, lastThumb = 0;
  function ensureThumb(id, urgent) { if (thumbs[id] || !Core.presetById(id)) return; const k = thumbQueue.indexOf(id); if (k >= 0) { if (!urgent) return; thumbQueue.splice(k, 1); } if (urgent) thumbQueue.unshift(id); else thumbQueue.push(id); }
  function pumpThumbs(now, gap) { // un'anteprima per volta, per non bloccare il rendering
    if (!thumbQueue.length || now - lastThumb < gap) return;
    lastThumb = now; const id = thumbQueue.shift();
    try {
      const cv = document.createElement("canvas"); cv.width = THUMB_W; cv.height = THUMB_H;
      Thumbs.render(cv.getContext("2d"), THUMB_W, THUMB_H, Thumbs.meshFor(Core, Core.presetById(id)), { front: 0x56b4e9, back: 0xf2efe6 });
      thumbs[id] = cv; thumbVer++;
    } catch (err) { thumbs[id] = document.createElement("canvas"); }
  }

  // ---------- azioni (le stesse dalla pagina, dalla finestra e dai tasti) ----------
  const objGrab = new GrabController(THREE, {});
  const ACT = {
    probe: () => { probeMode = !probeMode; if (!probeMode) live[0] = live[1] = null; return probeMode ? "on" : "off"; },
    undo: () => doUndo(),
    resetall: () => { pushUndo("u.resetall"); resetAll(); },
    "th-": () => planeNudge(snapOn ? -10 : -5, 0, 0),
    "th+": () => planeNudge(snapOn ? 10 : 5, 0, 0),
    "ph-": () => planeNudge(0, -15, 0),
    "ph+": () => planeNudge(0, 15, 0),
    "d-": () => planeNudge(0, 0, -SNAP_STEP),
    "d+": () => planeNudge(0, 0, SNAP_STEP),
    horiz: () => applyPlane(0, 0, planeAngles().d),
    vert: () => { const a = planeAngles(); applyPlane(90, Math.round(a.th) === 90 && Math.round(a.ph) % 180 === 0 ? 90 : 0, a.d); },
    plane: () => { setPlaneOn(!planeOn); return planeOn ? "on" : "off"; },
    clip: () => { clipOn = !clipOn; applyClipFlag(); syncToggles(); return clipOn ? "on" : "off"; },
    flip: () => { clipSide = -clipSide; },
    snap: () => { snapOn = !snapOn; if (!snapOn) snapLabel = ""; syncToggles(); refreshPanels(); return snapOn ? "on" : "off"; },
    prev: () => { pushUndo("u.change"); cyclePreset(-1); },
    next: () => { pushUndo("u.change"); cyclePreset(1); },
    add: () => { pushUndo("u.add"); addSurface($("preset").value || "cono"); },
    del: () => { if (surfaces.length > 1) { pushUndo("u.del"); removeSurface(selected); } },
    home: () => { if (selected) { pushUndo("u.home"); restoreSurface(selected); } },
    vis: () => { if (selected) setVisible(selected, !selected.visible); },
    solo: () => { if (selected) { pushUndo("u.solo"); soloSurface(selected); } },
    dup: () => { if (selected) duplicate(selected); },
    lock: () => { if (selected) { selected.locked = !selected.locked; return selected.locked ? "on" : "off"; } },
    handles: () => { domHandles = !domHandles; return domHandles ? "on" : "off"; },
    tgp: () => { showTg = !showTg; return showTg ? "on" : "off"; },
    unpin: () => { pinned = null; },
    vles: () => { sceView = "lessons"; return "pick"; },
    vmine: () => { sceView = "mine"; return "pick"; },
    ssave: () => { saveScene(); },
    snew: () => { if (applyScene(SceneIO.DEFAULT_SCENE, "u.new")) { curScene = null; refreshSceUI(); setStatus(t("s.newMsg")); } if (!ui.xr) resetView(); },
    mprev: () => { const n = Math.ceil(saved.length / MINE_PG); minePg = (minePg - 1 + n) % n; },
    mnext: () => { const n = Math.ceil(saved.length / MINE_PG); minePg = (minePg + 1) % n; },
  };
  SceneIO.LESSONS.forEach((l, i) => { ACT["les" + i] = () => { openScene(l.id); return "pick"; }; });
  const mineAt = (i) => mineList()[minePg * MINE_PG + i] || null;
  for (let i = 0; i < MINE_PG; i++) ACT["my" + i] = () => { const e = mineAt(i); if (e) openScene(e.id); return "pick"; };

  // ---------- finestra flottante (kit/xr/window.js) e scheda della sezione ----------
  const winPal = { C, name: palName };
  const L = XRW.L;
  const sw = (i) => ({ x: L.pad + i * 122, y: XRW.at(0, 1).y, w: 110, h: L.bh }); // un campione di colore per superficie (sei)
  const third = (i) => { const w = (4 * L.colW - L.gap - 2 * 32) / 3; return { x: L.pad + i * (w + 32), y: L.bodyY + 3 * L.rowH - 8, w, h: 96 }; };
  const parKey = (i) => (selected ? Object.keys(selected.params || {})[i] : null);
  let parT = 0;
  const parSlider = (i) => ({
    lbl: "x.param", min: -3, max: 3, step: 0.05, def: 1,
    get: () => { const k = parKey(i); return k ? selected.params[k].v : 0; },
    set: (v) => { const k = parKey(i); if (!k) return; const q = selected, pr = q.params[k]; pr.v = clamp(v, pr.min, pr.max); rebuildSafe(q, Math.min(q.N, 32)); clearTimeout(parT); parT = setTimeout(() => rebuildSafe(q), 350); },
    fmt: (v) => (parKey(i) || "") + " = " + f2(v),
  });
  const onOff = (f) => () => !!f();
  const items = [
    // su ogni scheda: Sonda (l'unico pulsante in accento), Annulla, Ripristina tutto
    { id: "probe", focal: true, box: XRW.at(0, 0, 2), label: () => t(probeMode ? "w.probeOff" : "w.probe"), icon: "target" },
    { id: "undo", box: XRW.at(2, 0), label: () => t("t.undo"), off: () => !undoSlot },
    { id: "resetall", box: XRW.at(3, 0), label: () => t("w.resetall"), icon: "reset" },
    // Piano
    { id: "th-", tab: "plane", box: XRW.seg(0, 0, 1, 2), label: "θ −" },
    { id: "th+", tab: "plane", box: XRW.seg(1, 0, 1, 2), label: "θ +" },
    { id: "ph-", tab: "plane", box: XRW.seg(0, 2, 1, 2), label: "φ −" },
    { id: "ph+", tab: "plane", box: XRW.seg(1, 2, 1, 2), label: "φ +" },
    { id: "d-", tab: "plane", box: XRW.seg(0, 0, 2, 2), label: "d −" },
    { id: "d+", tab: "plane", box: XRW.seg(1, 0, 2, 2), label: "d +" },
    { id: "horiz", tab: "plane", box: XRW.at(2, 2), label: () => t("w.horiz") },
    { id: "vert", tab: "plane", box: XRW.at(3, 2), label: () => t("w.vert") },
    { id: "plane", tab: "plane", box: XRW.at(0, 3), label: () => t("w.plane"), on: onOff(() => planeOn) },
    { id: "clip", tab: "plane", box: XRW.at(1, 3), label: () => t("w.clip"), on: onOff(() => clipOn), off: () => !planeOn },
    { id: "flip", tab: "plane", box: XRW.at(2, 3), label: () => t("w.flip"), off: () => !planeOn || !clipOn },
    { id: "snap", tab: "plane", box: XRW.at(3, 3), label: () => t("w.snap"), on: onOff(() => snapOn) },
    // Superfici: un campione per superficie (tocca per sceglierla), ◀ libreria ▶ con l'anteprima, Aggiungi, Elimina
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ id: "sel" + i, tab: "surf", box: sw(i), show: () => i < surfaces.length, color: () => (surfaces[i] ? css(PALETTE[surfaces[i].pal].f) : "#888"), label: () => (surfaces[i] === selected ? "●" : surfaces[i] && !surfaces[i].visible ? "○" : "") })),
    { id: "prev", tab: "surf", box: { x: L.pad, y: XRW.at(0, 2).y, w: 110, h: L.bh }, tri: -1 },
    { id: "next", tab: "surf", box: { x: L.pad + 122, y: XRW.at(0, 2).y, w: 110, h: L.bh }, tri: 1 },
    { id: "name", tab: "surf", kind: "label", box: XRW.at(1, 2, 2), label: () => (selected ? sName(selected) : "—") },
    { id: "thumb", tab: "surf", kind: "area", box: { x: XRW.at(3, 2).x, y: XRW.at(3, 2).y, w: L.colW - L.gap, h: L.bh + L.rowH }, draw: (c, b) => drawThumb(c, b) },
    { id: "add", tab: "surf", box: XRW.at(0, 3), label: () => t("p.add"), off: () => surfaces.length >= PALETTE.length },
    { id: "del", tab: "surf", box: XRW.at(1, 3), label: () => t("p.del"), off: () => surfaces.length <= 1 },
    { id: "home", tab: "surf", box: XRW.at(2, 3), label: () => t("w.home") },
    // Oggetto (la superficie scelta)
    { id: "vis", tab: "obj", box: XRW.at(0, 1), label: () => t("w.vis"), on: onOff(() => selected && selected.visible) },
    { id: "solo", tab: "obj", box: XRW.at(1, 1), label: () => t("o.solo") },
    { id: "dup", tab: "obj", box: XRW.at(2, 1), label: () => t("o.dup"), off: () => surfaces.length >= PALETTE.length },
    { id: "lock", tab: "obj", box: XRW.at(3, 1), label: () => t("w.lock"), on: onOff(() => selected && selected.locked) },
    { id: "handles", tab: "obj", box: XRW.at(0, 2), label: () => t("w.handles"), on: onOff(() => domHandles), off: () => !selected || selected.kind === "param" },
    { id: "tgp", tab: "obj", box: XRW.at(1, 2), label: () => t("w.tgp"), on: onOff(() => showTg) },
    { id: "unpin", tab: "obj", box: XRW.at(2, 2), label: () => t("w.unpin"), off: () => !pinned },
    ...[0, 1, 2].map((i) => ({ id: "par" + i, kind: "slider", tab: "obj", box: third(i), show: () => !!parKey(i), slider: parSlider(i) })),
    // Scene: Lezioni | Mie scene, Salva, Nuova; sotto, le scene stesse: un tocco le apre (come le righe della pagina)
    { id: "vles", kind: "seg", tab: "scenes", box: XRW.seg(0, 0, 1, 2), label: () => t("s.lessons"), on: () => sceView === "lessons" },
    { id: "vmine", kind: "seg", tab: "scenes", box: XRW.seg(1, 0, 1, 2), label: () => t("s.mine"), on: () => sceView === "mine" },
    { id: "ssave", tab: "scenes", box: XRW.at(2, 1), label: () => t("w.save") },
    { id: "snew", tab: "scenes", box: XRW.at(3, 1), label: () => t("w.new") },
    ...SceneIO.LESSONS.map((l, i) => ({ id: "les" + i, tab: "scenes", box: XRW.at(i % 4, 2 + (i >> 2)), show: () => sceView === "lessons", label: () => lessonName(l), on: () => curScene === l.id })),
    ...[XRW.at(0, 2, 2), XRW.at(2, 2, 2), XRW.at(0, 3, 2)].map((box, i) => ({ id: "my" + i, tab: "scenes", box, show: () => sceView === "mine" && !!mineAt(i),
      label: () => { const e = mineAt(i); return e ? dispName(e) + " · " + (sameDay(e.ts) ? hhmm(e.ts) : dayText(e.ts)) : ""; }, on: () => { const e = mineAt(i); return !!e && e.id === curScene; } })),
    { id: "mprev", tab: "scenes", box: { x: XRW.at(2, 3).x, y: XRW.at(2, 3).y, w: (L.colW - L.gap - 12) / 2, h: L.bh }, tri: -1, show: () => sceView === "mine" && saved.length > MINE_PG },
    { id: "mnext", tab: "scenes", box: { x: XRW.at(2, 3).x + (L.colW - L.gap + 12) / 2, y: XRW.at(2, 3).y, w: (L.colW - L.gap - 12) / 2, h: L.bh }, tri: 1, show: () => sceView === "mine" && saved.length > MINE_PG },
    { id: "mpage", tab: "scenes", kind: "label", box: XRW.at(3, 3), show: () => sceView === "mine" && saved.length > MINE_PG, label: () => (minePg + 1) + " / " + Math.ceil(saved.length / MINE_PG) },
    { id: "mempty", tab: "scenes", kind: "label", box: XRW.at(0, 2, 4), show: () => sceView === "mine" && !saved.length, label: () => t("w.empty") },
  ];
  // i parametri: la "def" del cursore e i limiti seguono il parametro della superficie scelta
  for (let i = 0; i < 3; i++) Object.defineProperties(items.find((it) => it.id === "par" + i).slider, {
    min: { get: () => { const k = parKey(i); return k ? selected.params[k].min : -3; } },
    max: { get: () => { const k = parKey(i); return k ? selected.params[k].max : 3; } },
    def: { get: () => { const k = parKey(i), pr = selected && selected.presetId && Core.presetById(selected.presetId); return k && pr && pr.params && pr.params[k] ? pr.params[k][0] : 1; } },
  });
  function drawThumb(c, b) {
    const id = selected && selected.presetId, img = id && thumbs[id];
    c.fillStyle = PAL.dark.plot; c.fillRect(b.x, b.y, b.w, b.h);
    if (img && img.width) { const k = Math.min(b.w / img.width, b.h / img.height); c.drawImage(img, b.x + (b.w - img.width * k) / 2, b.y + (b.h - img.height * k) / 2, img.width * k, img.height * k); }
    c.lineWidth = 4; c.strokeStyle = C.ink; c.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
  }
  const win = new XRW.XRWindow(THREE, {
    hide: true, // ✕ accanto alla barra: nasconde la finestra (il menu del palmo la riporta)
    palette: () => winPal,
    icon: kit.icon, t, sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => reduceMotion,
    word: [...(document.querySelector("h1.word").textContent.replace(/lab.*$/i, ""))].map((ch, i) => [ch, ["k", "", "a", "", "b", "", "k"][i] || ""]),
    tabs: [
      { id: "plane", icon: "axes", label: "tab.plane" },
      { id: "surf", icon: "layers", label: "tab.surf" },
      { id: "obj", icon: "sliders", label: "tab.obj" },
      { id: "scenes", icon: "folder", label: "tab.scenes" },
    ],
    items,
    head: () => ({ value: planeShort(), sub: selected ? sName(selected) + ": " + clsText(selected) : "" }),
    foot: () => ({ left: snapLabel ? t("snap.on", { s: snapLabel }) : statusText, right: probeMode ? t("w.probeOn") : "" }),
    sig: () => [planeText(), snapLabel, statusText, probeMode, showTg, !!pinned, planeOn, clipOn, snapOn, domHandles, !!undoSlot, sceView, minePg, curScene, saved.length, thumbVer, t("tab.plane"),
      surfaces.map((s) => [s.id, s.pal, s.visible, s.locked, s.presetId, s === selected, Object.values(s.params || {}).map((p) => p.v).join(","), s.section.cls.kind, s.section.cls.r, s.section.cls.e].join(":")).join("/")].join("|"),
    onPress: (it) => {
      if (/^sel\d$/.test(it.id)) { const q = surfaces[+it.id.slice(3)]; if (q) select(q); return "pick"; }
      const r = ACT[it.id] ? ACT[it.id](it) : null;
      return typeof r === "string" ? r : "tap";
    },
    get sources() { return xr ? xr.SRC : []; },
  });
  win.group.add(xsCard);
  xsCard.position.set(XRW.W * win.MPP / 2 + XS.M / 2 + 0.03, (XRW.H * win.MPP - xsH) / 2, 0);
  xsCard.rotation.y = -0.35; // girata verso chi guarda (la finestra è a sinistra)
  scene.add(win.group);

  // ---------- XR: sorgenti, sessione, menu del palmo, ordine dell'input (kit/xr/app.js) ----------
  const objSrc = [0, 1].map((i) => ({ id: "o" + i, active: false, pinching: false, pos: null, quat: null }));
  xr = new XRApp(THREE, {
    renderer, scene, camera, kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast: kit.toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => sceneUrl(),
    win, stage: frameRoot, here: "surface-lab-xr",
    // Menu del palmo: Sonda, Ripristina tutto (Annulla per 5 s), Finestra, Centra, Laboratori XR, Esci.
    // A/X = Sonda, B/Y = Ripristina tutto, levetta ↕ = distanza del piano, ↔ = superficie precedente/successiva.
    menu: {
      focal: { label: () => t("w.probe"), icon: () => "target", run: () => ACT.probe() },
      reset: () => { const before = snapScene(); resetAll(); return () => applyScene(before); },
      param: (v, dt) => { const a = planeAngles(); setPlaneFromAngles(a.th, a.ph, clamp(a.d + v * dt * 1.2, -PR, PR)); snapLabel = ""; dirty = true; },
      preset: (d) => cyclePreset(d),
    },
    // il sistema di riferimento davanti a chi guarda, alla portata del braccio, 0,3 m sotto gli occhi; la finestra la mette il kit
    place: (f) => {
      frameRoot.rotation.set(0, f.th, 0); frameRoot.scale.setScalar(DEF_SCALE);
      frameRoot.position.copy(f.pos).addScaledVector(f.d, 0.75); frameRoot.position.y = f.hy - 0.3;
    },
    start: (mode) => { ui.xr = mode; applyPalette("dark"); refreshPanels(true); },
    end: () => {
      ui.xr = null; live[0] = live[1] = null; objGrab.target = null;
      applyPalette(isDark() ? "dark" : "light"); resetView(); resize();
      syncFields(); syncPlaneControls(); syncToggles(); refreshPanels(true);
    },
    shares: (e) => e === "base" || e === "panel" || e === "obj",
    // una pressione lontana dalla finestra: afferra ciò che è vicino; altrimenti, col raggio, sceglie una superficie (o fissa la sonda)
    grab: (s) => {
      const k = s.i;
      if (probeMode && live[k]) { pinned = live[k]; buzz(s, 0.4, 35); return "probe"; }
      const o = pick(s.pos);
      if (o === frameRoot) return "base";
      if (o) { const sf = surfaces.find((q) => q.group === o); if (sf && sf !== selected) select(sf); return "obj"; }
      if (hasRay(s)) { const h = raySurface(s.rayO, s.rayD); if (h) { select(h.s); buzz(s, 0.3, 30); sound("pick"); return "sel"; } }
      return null;
    },
    near: (p) => { const o = pick(p); return o ? (o === frameRoot ? "base" : "o") : null; },
    after: (near, dt) => {
      const SRC = xr.SRC;
      for (let k = 0; k < 2; k++) { const s = SRC[k]; objSrc[k].active = s.active; objSrc[k].pinching = s.eng === "obj"; objSrc[k].pos = s.pos; objSrc[k].quat = s.quat; }
      objGrab.update(objSrc, dt, pickObj);
      if (objGrab.target === planeG && snapOn) { snapLabel = snapPlane(planeG.position, planeG.quaternion); planeG.updateMatrix(); }
      else if (objGrab.target) snapLabel = "";
      updateHandles(); trackGrab();
      // l'oggetto in evidenza: quello afferrato, altrimenti quello vicino a una mano libera
      let hl = objGrab.target || (SRC.some((s) => s.eng === "base") ? frameRoot : null);
      for (let k = 0; k < 2; k++) {
        const s = SRC[k];
        live[k] = probeMode && s.active && !s.eng ? probeFor(s) : null;
        if (!hl && s.active && !s.eng && !s.down) hl = pick(s.pos);
      }
      highlight(hl);
      showProbe(probeVis[0], live[0]); showProbe(probeVis[1], live[1]);
      if (pinned && !surfaces.find((q) => q.id === pinned.sid)) pinned = null;
      showProbe(pinVis, pinned);
    },
    sync: {
      sig: () => [planeOn, clipOn, clipSide, snapOn, surfaces.indexOf(selected),
        planeG.position.toArray().map((v) => Math.round(v * 500)).join(","),
        [planeG.quaternion.x, planeG.quaternion.y, planeG.quaternion.z, planeG.quaternion.w].map((v) => Math.round(v * 500)).join(","),
        surfaces.map((q) => [q.kind, q.presetId, q.eq, q.fx, q.fy, q.fz, q.N, q.visible, q.pal,
          q.group.position.toArray().map((v) => Math.round(v * 500)).join(","),
          Math.round(q.group.scale.x * 500),
          [q.group.quaternion.x, q.group.quaternion.y, q.group.quaternion.z, q.group.quaternion.w].map((v) => Math.round(v * 500)).join(","),
          JSON.stringify(parVals(q))].join(":")).join(";")].join("|"),
      get: (() => {
        let lastSentKey = "";
        return (isKeyframe) => {
          const sKey = surfaces.map((q) => [q.kind, q.presetId, q.eq, q.fx, q.fy, q.fz, q.u0, q.u1, q.v0, q.v1, q.N, q.R, q.bounds.join(","), q.pal, JSON.stringify(parVals(q))].join(":")).join(";");
          const needScene = isKeyframe || sKey !== lastSentKey;
          lastSentKey = sKey;
          const out = {
            sKey,
            planeOn, clipOn, clipSide, snapOn, sel: Math.max(0, surfaces.indexOf(selected)),
            plane: { p: planeG.position.toArray(), q: [planeG.quaternion.x, planeG.quaternion.y, planeG.quaternion.z, planeG.quaternion.w] },
            poses: surfaces.map((q) => Object.assign({ vis: q.visible }, poseOf(q.group))),
          };
          if (needScene) out.scene = snapScene("");
          return out;
        };
      })(),
      apply: (st) => {
        const curKey = surfaces.map((q) => [q.kind, q.presetId, q.eq, q.fx, q.fy, q.fz, q.u0, q.u1, q.v0, q.v1, q.N, q.R, q.bounds.join(","), q.pal, JSON.stringify(parVals(q))].join(":")).join(";");
        if (st.sKey !== curKey && st.scene) {
          applyScene(st.scene);
          return;
        }
        // Fast path: only poses and toggles changed (zero mesh rebuilds while grabbing in XR)
        if (st.plane) {
          planeG.position.fromArray(st.plane.p);
          planeG.quaternion.set(st.plane.q[0], st.plane.q[1], st.plane.q[2], st.plane.q[3]);
          planeG.updateMatrix();
        }
        if (Array.isArray(st.poses) && st.poses.length === surfaces.length) {
          for (let i = 0; i < surfaces.length; i++) {
            applyPose(surfaces[i].group, st.poses[i]);
            surfaces[i].visible = st.poses[i].vis !== false;
            surfaces[i].group.visible = surfaces[i].visible;
          }
        }
        clipOn = !!st.clipOn; clipSide = st.clipSide || 1; snapOn = !!st.snapOn;
        applyClipFlag(); setPlaneOn(!!st.planeOn);
        if (Number.isInteger(st.sel) && surfaces[st.sel] && surfaces[st.sel] !== selected) select(surfaces[st.sel]);
        dirty = true;
      },
      placeCamera: () => desktopCamera(),
    },
  });

  // ---------- palette e tema ----------
  function applyPalette(name) {
    palName = name; C = PAL[name];
    scene.background = ui.xr === "ar" ? null : new THREE.Color(C.scene);
    hemi.groundColor.setHex(name === "dark" ? 0x334055 : 0x9aa7b8);
    planeGrid.material.color.setHex(name === "dark" ? 0x7a6a10 : 0xd9c24a);
    buildFloor(); buildAxes(); buildUV();
    winPal.C = C; winPal.name = name; win.paint();
    refreshPanels(true);
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => { if (!ui.xr) applyPalette(dark ? "dark" : "light"); });

  // ---------- schermo: camera orbitale ----------
  const cam = { az: 0.6, el: 0.35, dist: 1.5 };
  const cv = $("cv");
  const ptrs = new Map(); let pinch0 = 0, dist0 = 1.5;
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.classList.add("held"); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = cam.dist; } });
  cv.addEventListener("pointermove", (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { cam.az -= (e.clientX - p.x) * 0.006; cam.el = clamp(cam.el + (e.clientY - p.y) * 0.006, -1.4, 1.4); }
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2 && pinch0 > 0) { const [a, b] = [...ptrs.values()]; cam.dist = clamp((dist0 * pinch0) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), 0.3, 6); }
  });
  const endPtr = (e) => { ptrs.delete(e.pointerId); if (!ptrs.size) cv.classList.remove("held"); };
  cv.addEventListener("pointerup", endPtr); cv.addEventListener("pointercancel", endPtr);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.3, 6); }, { passive: false });
  function desktopCamera() {
    const tg = frameRoot.position;
    camera.position.set(tg.x + cam.dist * Math.cos(cam.el) * Math.sin(cam.az), tg.y + cam.dist * Math.sin(cam.el), tg.z + cam.dist * Math.cos(cam.el) * Math.cos(cam.az));
    camera.lookAt(tg);
  }
  function resize() { // la scena riempie il palco (#view), non la finestra del browser
    if (renderer.xr.isPresenting) return;
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => resize()).observe(view);

  // ---------- pagina: comandi ----------
  const on = (id, ev, f) => $(id).addEventListener(ev, f);
  on("resetall", "click", () => ACT.resetall());
  on("undoBtn", "click", () => doUndo());
  on("add", "click", () => ACT.add());
  on("apply", "click", () => { pushUndo("u.change"); usePreset(Core.presetById($("preset").value)); });
  on("del", "click", () => ACT.del());
  for (const b of $("modeSeg").children) b.addEventListener("click", () => showMode(b.dataset.v));
  on("draw", "click", () => applyEditor());
  ["eq", "fx", "fy", "fz", "u0", "u1", "v0", "v1"].forEach((id) => on(id, "keydown", (e) => { if (e.key === "Enter") applyEditor(); }));
  on("range", "change", () => { const R = clamp(parseNum($("range").value) || 2, 0.5, 10); if (selected && selected.kind !== "param") selected.bounds = [-R, R, -R, R, -R, R]; applyEditor(); });
  DOMIDS.forEach((id) => on(id, "change", readDomainFields));
  on("dsym", "click", () => { const q = selected; if (!q) return; const R = Math.max(0.5, halfOf(q.bounds)); q.bounds = [-R, R, -R, R, -R, R]; rebuildSafe(q); });
  on("res", "input", () => { $("resv").textContent = $("res").value; });
  on("res", "change", () => applyEditor());
  ["px", "py", "pz", "rx", "ry", "rz", "sc"].forEach((id) => on(id, "change", () => {
    const s = selected, v = (k) => parseNum($(k).value) || 0; if (!s) return;
    s.group.position.set(v("px"), v("py"), v("pz"));
    s.group.rotation.set(v("rx") * D2R, v("ry") * D2R, v("rz") * D2R);
    s.group.scale.setScalar(clamp(parseNum($("sc").value) || 1, 0.15, 6));
    s.group.updateMatrix(); dirty = true;
  }));
  on("tzero", "click", () => ACT.home());
  on("oSolo", "click", () => ACT.solo());
  on("oDup", "click", () => ACT.dup());
  ["pth", "pph", "pd"].forEach((id) => on(id, "input", () => applyPlane(+$("pth").value, +$("pph").value, +$("pd").value)));
  on("pquick", "click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const [th, ph] = b.dataset.a.split(",").map(Number);
    setPlaneFromAngles(th, ph, +$("pd").value); snapLabel = ""; dirty = true; syncPlaneControls(); refreshPanels();
  });
  on("planeon", "click", () => ACT.plane());
  on("clip", "click", () => ACT.clip());
  on("snap", "click", () => ACT.snap());
  on("flip", "click", () => ACT.flip());
  const scPane = () => $("pane-scenes");
  on("sc-save", "click", () => { const nm = saveScene(); if (nm) kit.toast(t("s.savedT"), { kind: "ok", title: nm, at: scPane() }); else kit.toast(t("st.noSpace"), { kind: "warn", at: scPane() }); });
  on("sc-new", "click", () => { ACT.snew(); kit.toast(t("s.newMsg"), { at: scPane() }); });
  const openFromPage = (id) => { const e = openScene(id); if (e) { sound("tap"); kit.toast(t("s.openedT"), { kind: "ok", title: e.lesson ? e.name : dispName(e), at: scPane() }); } };
  on("sc-lessons", "click", (ev) => { const b = ev.target.closest(".scrow"); if (b) openFromPage(b.dataset.id); });
  let delT = 0;
  function renameRow(id) { // il nome diventa un campo: Invio o un tocco altrove lo conferma, Esc annulla
    const e = saved.find((q) => q.id === id), li = $("sc-mine").querySelector('[data-ren="' + id + '"]'); if (!e || !li) return;
    const rowB = li.parentNode.querySelector(".scrow"), inp = document.createElement("input");
    inp.className = "field scname"; inp.type = "text"; inp.maxLength = 60; inp.value = dispName(e); inp.setAttribute("aria-label", t("s.renAria", { n: dispName(e) }));
    rowB.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    const end = (keep) => {
      if (done) return; done = true;
      const v = inp.value.trim().replace(/\s+/g, " ");
      if (keep && v && v !== dispName(e)) { e.name = v; e.named = true; if (e.data) e.data.name = v; persist(); kit.toast(t("s.renamed"), { kind: "ok", title: v, at: scPane() }); }
      refreshSceUI();
    };
    inp.addEventListener("keydown", (k) => { if (k.key === "Enter") { k.preventDefault(); end(true); } else if (k.key === "Escape") { k.preventDefault(); end(false); } });
    inp.addEventListener("blur", () => end(true));
  }
  on("sc-mine", "click", (ev) => {
    const rn = ev.target.closest(".scren"); if (rn) { sound("tap"); renameRow(rn.dataset.ren); return; }
    const d = ev.target.closest(".scdel");
    if (d) { // due tocchi: il primo chiede conferma («Elimina?»), il secondo elimina (per 3 s)
      if (!d.classList.contains("sure")) { refreshSceUI(); const nd = $("sc-mine").querySelector('[data-del="' + d.dataset.del + '"]'); nd.classList.add("sure"); nd.textContent = t("s.delSure"); nd.focus(); clearTimeout(delT); delT = setTimeout(refreshSceUI, 3000); sound("tap"); return; }
      clearTimeout(delT); const e = deleteScene(d.dataset.del); if (e) { sound("tap"); kit.toast(t("s.deleted"), { title: dispName(e), at: scPane() }); }
      return;
    }
    const b = ev.target.closest(".scrow"); if (b) openFromPage(b.dataset.id);
  });
  on("sc-moreBtn", "click", () => { const open = $("sc-more").hidden; $("sc-more").hidden = !open; $("sc-moreBtn").setAttribute("aria-expanded", String(open)); sound(open ? "open" : "close"); });
  on("sc-copy", "click", () => { const code = SceneIO.encode(snapScene("Scena")); $("sc-code").value = code; try { navigator.clipboard.writeText(code).then(() => sceMsg(t("s.copied", { n: code.length })), () => sceMsg(t("s.selectCopy"))); } catch (e) { sceMsg(t("s.selectCopy")); } });
  on("sc-load", "click", () => { const r = SceneIO.decode($("sc-code").value, Core); if (!r.ok) { sceMsg(t("s.badCode", { e: r.errors.join("; ") }), true); return; } if (applyScene(r.scene, "u.code")) { curScene = null; refreshSceUI(); sceMsg(t("s.loaded")); } });
  on("sc-adb", "click", () => {
    const host = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://localhost:" + (location.port || "8100") + location.pathname.replace(/index\.html$/, "") : location.origin + location.pathname.replace(/index\.html$/, "");
    const box = $("sc-url"); box.hidden = false; box.value = 'adb shell am start -a android.intent.action.VIEW -d "' + host + "#" + SceneIO.encode(snapScene("Scena")) + '"';
    sceMsg(t("s.adbMsg"));
  });
  function share() { const u = sceneUrl(); try { navigator.clipboard.writeText(u).then(() => kit.toast(t("copied")), () => {}); } catch (e) { /* niente appunti */ } }

  function relabel() {
    fillLibrary(); refreshSceUI(); renderChips(); syncFields(); syncPlaneControls(); syncToggles();
    surfaces.forEach((s) => { if (s.section) s.section.cls = s.section.cls; });
    refreshPanels(true); xr.syncButtons(); win.invalidate();
  }
  onLang(relabel);

  // ---------- ciclo ----------
  const failed = {};
  function safe(name, fn) {
    try { return fn(); } catch (err) {
      if (!failed[name]) { failed[name] = true; console.error("Error in " + name + ":", err); $("xrnote").textContent = "Error in " + name + ": " + err.message; }
      return null;
    }
  }
  let tPrev = performance.now(), frameN = 0, lastSync = 0;
  recompute.lp = new THREE.Matrix4();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now; frameN++;
    const presenting = renderer.xr.isPresenting;
    scene.updateMatrixWorld(true);
    if (presenting) safe("input", () => xr.input(now, dt));
    else if (!xr.spectatingPov) desktopCamera();
    // una posa cambiata (mani o campi) → si ricalcolano le sezioni
    planeG.updateMatrix(); if (!planeG.matrix.equals(recompute.lp)) { recompute.lp.copy(planeG.matrix); dirty = true; }
    surfaces.forEach((s) => { s.group.updateMatrix(); if (!s.group.matrix.equals(s.lastM)) { s.lastM.copy(s.group.matrix); dirty = true; } });
    scene.updateMatrixWorld(true);
    if (dirty) { safe("sections", recompute); refreshPanels(); dirty = false; }
    updateClip();
    if (presenting) safe("window", () => win.frame(now, frameN));
    if (!(presenting && objGrab.target)) pumpThumbs(now, presenting ? 250 : 40); // niente anteprime durante una presa nel visore
    if (!presenting && now - lastSync > 200) { lastSync = now; syncTransform(); syncPlaneControls(); }
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  fillLibrary(); refreshSceUI();
  applyPalette(palName);
  addSurface("cono"); // cono doppio: il caso d'uso principale
  syncPlaneControls(); syncToggles();
  resize(); refreshPanels(true);
  applyHash();
  window.__app = { xr, menu: xr.menu, THREE, scene, camera, renderer, stage: frameRoot, frameRoot, mathG, planeG, surfaces, ui, SRC: xr.SRC, hands: xr.hands, ACT, win, items, objGrab, pick,
    xrInput: (now, dt) => xr.input(now, dt), addSurface, select, setPlaneFromAngles, snapPlane, recompute, planeText, applyScene, snapScene, probeData, drawCard: () => { drawSection(xsCtx, XS.W, XS.H, PAL.dark, 4); return xsCanvas; }, getSelected: () => selected, state: () => ({ probeMode, pinned, domHandles, snapLabel }) };
  return { reset: () => ACT.resetall(), share, url: sceneUrl };
}
