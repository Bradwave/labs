// Force Lab XR · app.js
// Scena Three.js, ingressi WebXR (controller e mani) e da schermo, zone di forza, elastico, pannelli.
// La fisica (physics.js), le piste (tracks.js), gli ingressi puri (input.js) e i pannelli (xrpanel.js) sono testati in Node; qui c'è la presentazione.
// Riferimento: `stage` (il "palco") contiene pista, palla e zone in coordinate di pista (metri). L'utente può spostarlo, ruotarlo e
// scalarlo per comodità: la fisica resta nelle coordinate del palco, quindi la difficoltà non cambia.
/* global THREE, Physics, Tracks, Input, XRPanel, Pointer */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { GrabController, pinchUpdate } from "../../kit/xr/grab.js";
import { HandJoints } from "../../kit/xr/hands.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import { hasRay } from "../../kit/xr/pointer.js";

export function startApp(kit) {
  const { t, getLang, setLang, onLang, onTheme, isDark, store } = kit;
  const sound = kit.sound || (() => {});
  const P = Physics, TR = Tracks, X = XRPanel;
  const V = P.V;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const MONITOR = /[?&]monitor=1/.test(location.search);

  // ---------- palette: token del laboratorio + colori della fisica (DESIGN.md §3) ----------
  const PAL = {
    light: { bg: "#2BA3B4", surface: "#F2FBFC", ink: "#062A30", muted: "#3F646A", accent: "#C2410C", onaccent: "#FFFFFF", tile2: "#FFD23F", tile2Ink: "#062A30",
      vel: "#0F9A63", acc: "#B42BA0", force: "#E2412A", pos: "#2350D8", band: "#E8730C", floor: "#9FC9CF", sky: "#F2FBFC" },
    dark: { bg: "#085461", surface: "#0B3A42", ink: "#E6FAFC", muted: "#9CC3C9", accent: "#FF9F45", onaccent: "#04242A", tile2: "#F2C230", tile2Ink: "#04242A",
      vel: "#3DDC97", acc: "#F27ADF", force: "#FF7C60", pos: "#86A6FF", band: "#FFA94D", floor: "#1C5560", sky: "#04242A" },
  };
  let C = PAL[isDark() ? "dark" : "light"];

  // ---------- stato ----------
  const DEF = { vec: { v: true, a: true, F: true }, each: false, split: false, strobe: true, predict: "auto", slow: 1, snap: true, g: 0, mass: 0.5, slack: P.BAND.slack };
  const SLACKS = [0, 0.02, 0.05, 0.1];          // zona morta dell'elastico (m), scelta nelle opzioni
  const BAND_LOST_MAX = 10;                     // s: un elastico senza mano tracciata si stacca dopo questo tempo
  const opt = Object.assign({}, DEF, store.getJSON("opts", {}));
  opt.vec = Object.assign({}, DEF.vec, opt.vec || {});
  if (!SLACKS.includes(opt.slack)) opt.slack = DEF.slack;
  const best = store.getJSON("best", {});
  const saveOpts = () => store.setJSON("opts", opt);
  let trackIdx = clamp(+store.get("track") || 0, 0, TR.TRACKS.length - 1);
  let track = TR.TRACKS[trackIdx];
  let run = new TR.Run(track);
  const zonesByTrack = {};
  let userZones = (zonesByTrack[track.id] = []);
  let selZone = null;
  const ui = { xr: null, galleryIdx: trackIdx, zoneMenu: null, more: false, msg: null, msgUntil: 0, lostAt: 0 };
  const lang = () => getLang();
  const gNow = () => (track.sandbox ? opt.g : track.g);
  const mNow = () => (track.sandbox ? opt.mass : track.mass);
  const allZones = () => track.zones.concat(userZones);
  const predictOn = () => opt.predict === "always" || (opt.predict === "auto" && track.predict);

  // ---------- THREE ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.02, 100);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6); sun.position.set(2, 4, 3); scene.add(sun);

  const mats = {};
  function mat(role, extra, kind) { // materiale condiviso per ruolo di colore
    const key = role + JSON.stringify(extra || {}) + (kind || "");
    if (!mats[key]) {
      const M = kind === "lambert" ? THREE.MeshLambertMaterial : kind === "line" ? THREE.LineBasicMaterial : kind === "dash" ? THREE.LineDashedMaterial : THREE.MeshBasicMaterial;
      mats[key] = new M(Object.assign({ color: C[role] || role }, extra || {}));
      mats[key].userData.role = role;
    }
    return mats[key];
  }
  function applyPalette(name) {
    C = PAL[name];
    for (const k in mats) { const r = mats[k].userData.role; if (C[r]) mats[k].color.set(C[r]); }
    scene.background = ui.xr === "immersive-ar" ? null : new THREE.Color(C.sky);
    floor.visible = ui.xr !== "immersive-ar";
    labels.forEach((l) => l.redraw());
    panels.forEach((p) => (p.sig = ""));
    winPal.C = Object.assign({}, C, { card: C.surface }); winPal.name = name; win.invalidate();
    drawOptCanvas();
    if (xr) xr.repaintSpectator();
  }

  const floor = new THREE.GridHelper(10, 20, 0x888888, 0x888888);
  floor.material = mat("floor", { transparent: true, opacity: 0.6 }, "line");
  scene.add(floor);

  const stage = new THREE.Group(); scene.add(stage);
  stage.userData.grab = { scalable: true, min: 0.25, max: 2.5, kind: "stage" };
  const trackG = new THREE.Group(); stage.add(trackG);

  // ---------- forme ----------
  const sph = new THREE.SphereBufferGeometry(1, 20, 14);
  const unitCyl = new THREE.CylinderBufferGeometry(1, 1, 1, 10); unitCyl.translate(0, 0.5, 0);
  const unitCone = new THREE.ConeBufferGeometry(1, 1, 14); unitCone.translate(0, -0.5, 0);
  const UP = new THREE.Vector3(0, 1, 0);
  const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

  function outlined(geo, role, s) { // forma con contorno d'inchiostro (guscio rovesciato)
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat(role, null, "lambert")));
    const o = new THREE.Mesh(geo, mat("ink", { side: THREE.BackSide })); o.scale.setScalar(s || 1.12); g.add(o);
    return g;
  }

  // freccia 3D: asta + punta; set(origine, vettore, scala m per unità)
  function Arrow(role, o) {
    o = o || {};
    this.g = new THREE.Group();
    const m = mat(role, o.opacity ? { transparent: true, opacity: o.opacity } : null);
    this.r = o.r || 0.008;
    this.shaft = new THREE.Mesh(unitCyl, m); this.head = new THREE.Mesh(unitCone, m);
    this.g.add(this.shaft, this.head); this.g.visible = false;
    (o.parent || stage).add(this.g);
  }
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
  Arrow.prototype.set = function (origin, vec, k) {
    const L0 = Math.hypot(vec[0], vec[1], vec[2]);
    if (L0 < 1e-6) { this.g.visible = false; return; }
    const len = Math.max(0.03, L0 * k), hl = Math.min(len * 0.45, this.r * 5), hr = this.r * 2.6;
    this.g.visible = true; this.g.position.set(origin[0], origin[1], origin[2]);
    _v.set(vec[0] / L0, vec[1] / L0, vec[2] / L0); this.g.quaternion.setFromUnitVectors(UP, _v);
    this.shaft.scale.set(this.r, len - hl, this.r);
    this.head.scale.set(hr, hl, hr); this.head.position.y = len;
    this.tip = [origin[0] + _v.x * len, origin[1] + _v.y * len, origin[2] + _v.z * len];
  };
  Arrow.prototype.hide = function () { this.g.visible = false; };

  // etichette di testo (sprite)
  const labels = [];
  function Label(text, role, px, opts) {
    opts = opts || {};
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 96;
    const tex = new THREE.CanvasTexture(cv);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: opts.depthTest !== false, transparent: true }));
    sp.scale.set(0.16 * (px || 1), 0.06 * (px || 1), 1);
    this.sp = sp; this.cv = cv; this.tex = tex; this.text = text; this.role = role;
    this.redraw = () => {
      const c = cv.getContext("2d"); c.clearRect(0, 0, 256, 96);
      c.font = '700 54px "Space Mono", ui-monospace, monospace'; c.textAlign = "center"; c.textBaseline = "middle";
      c.lineWidth = 12; c.strokeStyle = C.surface; c.strokeText(this.text, 128, 50);
      c.fillStyle = C[this.role] || this.role; c.fillText(this.text, 128, 50); tex.needsUpdate = true;
    };
    this.set = (s) => { if (s !== this.text) { this.text = s; this.redraw(); } };
    this.redraw(); labels.push(this);
  }

  // tubo flessibile (elastico): segmenti cilindrici
  function Tube(n, role) {
    this.g = new THREE.Group(); this.segs = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(unitCyl, mat(role)); this.g.add(m); this.segs.push(m); }
    stage.add(this.g); this.g.visible = false;
  }
  Tube.prototype.set = function (pts, r, role) {
    this.g.visible = true;
    for (let i = 0; i < this.segs.length; i++) {
      const m = this.segs[i], a = pts[i], b = pts[i + 1];
      if (!b) { m.visible = false; continue; }
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
      if (L < 1e-6) { m.visible = false; continue; }
      m.visible = true; m.material = mat(role); m.position.set(a[0], a[1], a[2]);
      _v.set(d[0] / L, d[1] / L, d[2] / L); m.quaternion.setFromUnitVectors(UP, _v); m.scale.set(r, L, r);
    }
  };

  function dashedLine(role, opacity) {
    const l = new THREE.Line(new THREE.BufferGeometry(), mat(role, { dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: opacity || 0.6 }, "dash"));
    l.frustumCulled = false; return l;
  }
  function setLine(line, pts) {
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(v3));
    line.computeLineDistances();
    line.visible = pts.length > 1;
  }
  // come setLine, ma riusa i buffer (posizioni e distanze per il tratteggio): per le linee riscritte a ogni fotogramma,
  // senza creare e buttare una geometria ogni volta (meno lavoro per il garbage collector, niente scatti)
  function setLineFast(line, pts) {
    let g = line.geometry, pos = g.attributes.position, ld = g.attributes.lineDistance;
    if (!pos || !ld || pos.count < pts.length || !g.userData.fast) {
      const cap = Math.max(128, pts.length);
      g.dispose(); g = line.geometry = new THREE.BufferGeometry(); g.userData.fast = true;
      pos = new THREE.BufferAttribute(new Float32Array(cap * 3), 3); ld = new THREE.BufferAttribute(new Float32Array(cap), 1);
      pos.setUsage(THREE.DynamicDrawUsage); ld.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("position", pos); g.setAttribute("lineDistance", ld);
    }
    const P = pos.array, D = ld.array; let d = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
      if (i) { const q = pts[i - 1]; d += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
      D[i] = d;
    }
    pos.updateRange.count = pts.length * 3; ld.updateRange.count = pts.length;
    pos.needsUpdate = ld.needsUpdate = true; g.setDrawRange(0, pts.length);
    line.visible = pts.length > 1;
  }

  // ---------- pista ----------
  // Costruisce pista e zone bloccate in coordinate di pista; mini = anteprima della galleria (niente etichette)
  function buildTrack(tr, mini) {
    const g = new THREE.Group(), gates = [];
    // partenza: sfera trasparente + colonnina fino al pavimento (con la manopola per spostare la pista)
    const sp = tr.start.p;
    const pad = new THREE.Mesh(sph, mat("accent", { transparent: true, opacity: 0.18, depthWrite: false })); pad.scale.setScalar(tr.start.r); pad.position.set(sp[0], sp[1], sp[2]); g.add(pad);
    const padRing = new THREE.Mesh(new THREE.TorusBufferGeometry(tr.start.r, 0.006, 6, 40), mat("accent")); padRing.rotation.x = Math.PI / 2; padRing.position.copy(pad.position); g.add(padRing);
    const post = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.012, 0.012, sp[1] - tr.start.r, 8), mat("ink")); post.position.set(sp[0], (sp[1] - tr.start.r) / 2, sp[2]); g.add(post);
    for (const gt of tr.gates) {
      let m;
      if (gt.type === "target") {
        m = new THREE.Group();
        const s = new THREE.Mesh(sph, mat("vel", { transparent: true, opacity: 0.16, depthWrite: false })); s.scale.setScalar(gt.r); m.add(s);
        const w = new THREE.Mesh(new THREE.TorusBufferGeometry(gt.r, 0.007, 6, 48), mat("ink")); w.rotation.x = Math.PI / 2; m.add(w);
        const w2 = new THREE.Mesh(new THREE.TorusBufferGeometry(gt.r, 0.007, 6, 48), mat("ink")); m.add(w2);
        m.userData.ring = [w, w2]; m.userData.lam = false;
      } else {
        m = new THREE.Group();
        const tor = new THREE.Mesh(new THREE.TorusBufferGeometry(gt.r, gt.type === "speed" ? 0.018 : 0.014, 8, 48), mat("ink", null, "lambert")); m.add(tor);
        const chev = new THREE.Mesh(unitCone, mat("ink", { transparent: true, opacity: 0.35 })); chev.scale.set(0.035, 0.07, 0.035); chev.rotation.x = -Math.PI / 2; chev.position.z = -0.035; m.add(chev);
        m.userData.ring = [tor]; m.userData.lam = true;
        _v.set(gt.n[0], gt.n[1], gt.n[2]); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), _v);
      }
      m.position.set(gt.p[0], gt.p[1], gt.p[2]); g.add(m); gates.push(m);
      if (!mini && (gt.type === "speed" || gt.type === "target")) {
        const lb = new Label(gt.type === "speed" ? "≥ " + X.num(gt.vmin, 1, lang()) + " m/s" : "≤ " + X.num(gt.vmax, 1, lang()) + " m/s", "ink", 1.1);
        lb.isTrack = true; lb.sp.position.set(gt.p[0], gt.p[1] + gt.r + 0.07, gt.p[2]); g.add(lb.sp);
      }
    }
    if (tr.gates.length) { const path = dashedLine("ink", 0.4); setLine(path, TR.pathPoints(tr)); g.add(path); }
    if (tr.center) { // fionda: dove tenere la mano
      const c = new THREE.Mesh(sph, mat("band", { transparent: true, opacity: 0.5 })); c.scale.setScalar(0.025); c.position.set(tr.center[0], tr.center[1], tr.center[2]); g.add(c);
    }
    let knob = null;
    if (!mini) { // manopola sulla colonnina: impugnala per spostare, ruotare e (con due mani) scalare la pista
      knob = outlined(new THREE.CylinderBufferGeometry(0.06, 0.06, 0.03, 24), "accent", 1.1); knob.position.set(sp[0], 0.9, sp[2]); g.add(knob);
    }
    return { g: g, gates: gates, post: post, knob: knob };
  }
  function zoneBox(z) {
    const size = [z.max[0] - z.min[0], z.max[1] - z.min[1], z.max[2] - z.min[2]];
    const b = new THREE.Mesh(new THREE.BoxBufferGeometry(1, 1, 1), mat("force", { transparent: true, opacity: 0.12, depthWrite: false }));
    b.scale.set(size[0], size[1], size[2]); b.position.set((z.min[0] + z.max[0]) / 2, (z.min[1] + z.max[1]) / 2, (z.min[2] + z.max[2]) / 2);
    return b;
  }

  let built = null;
  function loadTrack(i) {
    trackIdx = (i + TR.TRACKS.length) % TR.TRACKS.length; track = TR.TRACKS[trackIdx]; store.set("track", String(trackIdx));
    userZones = zonesByTrack[track.id] || (zonesByTrack[track.id] = []);
    selZone = null; ui.zoneMenu = null;
    rebuildVisual();
    syncZoneViews();
    retry();
    placeHud();
    syncDom();
  }
  function rebuildVisual() {
    while (trackG.children.length) trackG.remove(trackG.children[0]);
    for (let i = labels.length - 1; i >= 0; i--) if (labels[i].isTrack) labels.splice(i, 1);
    built = buildTrack(track, false); trackG.add(built.g); miniFor = -1;
  }
  function retry() { run = new TR.Run(track); run.ball.m = mNow(); held = null; clearBand(); strobeClear(); ui.lostAt = 0; }

  // ---------- zone di forza ----------
  const ARROW_K = 0.5; // m per newton (freccia grande della zona e maniglia della punta)
  const handleGeo = new THREE.SphereBufferGeometry(1, 16, 12);
  function ZoneView(z) {
    this.z = z; this.g = new THREE.Group(); stage.add(this.g);
    this.box = new THREE.Mesh(new THREE.BoxBufferGeometry(1, 1, 1), mat("force", { transparent: true, opacity: 0.08, depthWrite: false })); this.g.add(this.box);
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxBufferGeometry(1, 1, 1)), mat(z.locked ? "muted" : "force", { transparent: true, opacity: 0.9 }, "line")); this.g.add(this.edges);
    this.small = []; // 3×3×3 frecce piccole: "la stessa forza ovunque"
    for (let i = 0; i < 27; i++) { const a = new Arrow("force", { opacity: 0.3, r: 0.003, parent: this.g }); this.small.push(a); }
    this.big = new Arrow("force", { r: 0.011, parent: this.g });
    this.label = new Label("", "force", 0.9); this.g.add(this.label.sp);
    if (!z.locked) {
      this.hMove = new THREE.Mesh(handleGeo, mat("ink")); this.hMove.scale.setScalar(0.025);
      this.hTip = outlined(handleGeo, "force", 1.25); this.hTip.scale.setScalar(0.028);
      this.hCorner = new THREE.Mesh(new THREE.BoxBufferGeometry(1, 1, 1), mat("tile2", null, "lambert")); this.hCorner.scale.setScalar(0.045);
      [["move", this.hMove], ["tip", this.hTip], ["corner", this.hCorner]].forEach(([k, m]) => { m.userData.handle = { kind: k, view: this }; this.g.add(m); });
    }
    this.sig = "";
  }
  ZoneView.prototype.handles = function () { return this.z.locked ? [] : [this.hMove, this.hTip, this.hCorner]; };
  ZoneView.prototype.center = function () { const z = this.z; return [(z.min[0] + z.max[0]) / 2, (z.min[1] + z.max[1]) / 2, (z.min[2] + z.max[2]) / 2]; };
  ZoneView.prototype.update = function (hot) {
    const z = this.z, c = this.center(), size = [z.max[0] - z.min[0], z.max[1] - z.min[1], z.max[2] - z.min[2]];
    const sig = z.min.join() + z.max.join() + z.F.join() + (selZone === z) + lang();
    if (sig !== this.sig) {
      this.sig = sig;
      this.box.position.set(c[0], c[1], c[2]); this.box.scale.set(size[0], size[1], size[2]);
      this.edges.position.copy(this.box.position); this.edges.scale.copy(this.box.scale);
      this.edges.material = mat(z.locked ? "muted" : selZone === z ? "tile2" : "force", { transparent: true, opacity: 0.9 }, "line");
      const Fm = V.len(z.F), sm = Math.min(0.12, Math.min(size[0], size[1], size[2]) / 4);
      let i = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let d = 0; d < 3; d++) {
        const p = [z.min[0] + size[0] * (a + 0.5) / 3, z.min[1] + size[1] * (b + 0.5) / 3, z.min[2] + size[2] * (d + 0.5) / 3];
        const ar = this.small[i++];
        if (Fm < 1e-6 || (a === 1 && b === 1 && d === 1)) { ar.hide(); continue; }
        ar.set([p[0] - z.F[0] / Fm * sm / 2, p[1] - z.F[1] / Fm * sm / 2, p[2] - z.F[2] / Fm * sm / 2], z.F, sm / Fm);
      }
      this.big.set(c, z.F, ARROW_K);
      this.label.set("F = " + X.num(Fm, 2, lang()) + " N");
      const tip = [c[0] + z.F[0] * ARROW_K, c[1] + z.F[1] * ARROW_K, c[2] + z.F[2] * ARROW_K];
      this.label.sp.position.set(tip[0], tip[1] + 0.07, tip[2]);
      if (!z.locked) { this.hMove.position.set(c[0], c[1], c[2]); this.hTip.position.set(tip[0], tip[1], tip[2]); this.hCorner.position.set(z.max[0], z.max[1], z.max[2]); }
    }
    if (!z.locked) for (const h of this.handles()) h.scale.setScalar((h === this.hCorner ? 0.045 : h === this.hTip ? 0.028 : 0.025) * (hot === h ? 1.5 : 1));
  };
  ZoneView.prototype.dispose = function () { stage.remove(this.g); };
  const zoneViews = new Map();
  function syncZoneViews() {
    const want = new Set(allZones());
    for (const [z, v] of zoneViews) if (!want.has(z)) { v.dispose(); zoneViews.delete(z); }
    for (const z of want) if (!zoneViews.has(z)) zoneViews.set(z, new ZoneView(z));
  }
  function addZone(center) {
    if (userZones.length >= track.maxZones) { say(t("ev.maxZones")); return null; }
    const h = 0.25, c = center || [0, 1.2, -1.3 - userZones.length * 0.3];
    const z = TR.zone([c[0] - h, c[1] - h, c[2] - h], [c[0] + h, c[1] + h, c[2] + h], [0.3, 0, 0]);
    if (P.inBox(track.start.p, z)) { z.min[2] -= 0.6; z.max[2] -= 0.6; }
    userZones.push(z); selZone = z; syncZoneViews(); syncDom();
    return z;
  }
  function deleteZone(z) {
    const i = userZones.indexOf(z); if (i < 0) return;
    userZones.splice(i, 1); if (selZone === z) selZone = null; if (ui.zoneMenu === z) ui.zoneMenu = null; syncZoneViews(); syncDom();
  }
  function duplicateZone(z) {
    if (userZones.length >= track.maxZones) { say(t("ev.maxZones")); return; }
    const d = TR.zone(z.min.map((v, k) => v + (k === 0 ? 0.3 : 0)), z.max.map((v, k) => v + (k === 0 ? 0.3 : 0)), z.F.slice());
    userZones.push(d); selZone = d; syncZoneViews(); syncDom();
  }
  // trascinamento delle maniglie: target in coordinate di pista
  function dragHandle(view, kind, target) {
    const z = view.z;
    if (kind === "move") {
      const c = view.center(), d = V.sub(target, c);
      z.min = V.add(z.min, d); z.max = V.add(z.max, d);
    } else if (kind === "corner") {
      for (let k = 0; k < 3; k++) z.max[k] = clamp(target[k], z.min[k] + 0.2, z.min[k] + 2);
    } else if (kind === "tip") {
      const c = view.center();
      z.F = P.snapForce(V.mul(V.sub(target, c), 1 / ARROW_K), track.maxForce, { snap: opt.snap });
    }
    selZone = z;
  }
  function handlePos(view, kind) { return kind === "move" ? view.center() : kind === "corner" ? view.z.max.slice() : V.add(view.center(), V.mul(view.z.F, ARROW_K)); }

  // ---------- palla, frecce, scia, elastico, previsione ----------
  const ball = outlined(sph, "tile2", 1.15); ball.scale.setScalar(P.BALL_R); stage.add(ball);
  const ar = {
    v: new Arrow("vel", { r: 0.008 }), a: new Arrow("acc", { r: 0.008 }), F: new Arrow("force", { r: 0.008 }),
    Fz: new Arrow("force", { r: 0.007 }), Fb: new Arrow("band", { r: 0.007 }), W: new Arrow("pos", { r: 0.007 }),
    apar: new Arrow("acc", { r: 0.005, opacity: 0.55 }), aperp: new Arrow("acc", { r: 0.005, opacity: 0.55 }),
    Fk: new Arrow("force", { r: 0.007 }), J: new Arrow("force", { r: 0.013 }), vb: new Arrow("vel", { r: 0.007, opacity: 0.35 }),
  };
  const K_J = 1.2; // m per N·s
  const K = { v: 0.3, a: 0.15, F: 0.3 };
  const lab = { v: new Label("v", "vel"), a: new Label("a", "acc"), F: new Label("F", "force"), J: new Label("J", "force") };
  Object.values(lab).forEach((l) => { l.sp.scale.set(0.09, 0.034, 1); stage.add(l.sp); });
  const strobe = Array.from({ length: 60 }, () => { const m = new THREE.Mesh(sph, mat("tile2", { transparent: true, opacity: 0.55 })); m.scale.setScalar(0.012); m.visible = false; stage.add(m); return m; });
  let strobeN = 0, strobeT = 0;
  function strobeClear() { strobe.forEach((m) => (m.visible = false)); strobeN = 0; strobeT = 0; }
  const bandTube = new Tube(16, "muted");
  const predLine = dashedLine("muted", 0.8); stage.add(predLine);

  // elastico: { src, anchor (pista), rest }
  let band = null;
  function clearBand() { band = null; bandTube.g.visible = false; }
  function attachBand(src, anchor) {
    if (!track.band) { if (!track.maxBlasts) say(t("ev.noBand")); return false; }
    const d = V.len(V.sub(run.ball.p, anchor));
    if (d > P.BAND.reach) { say(t("ev.tooFar")); return false; }
    band = { src: src, anchor: anchor, rest: d, lostAt: 0 };
    return true;
  }
  function drawBand() {
    if (!band) { bandTube.g.visible = false; return; }
    const a = band.anchor, b = run.ball.p, d = V.len(V.sub(b, a)), free = band.rest + opt.slack;
    const pts = [];
    if (d < free) { // molle: penzola (arco di parabola con la stessa lunghezza, verso il basso del mondo)
      const sag = Math.min(0.6, Math.sqrt(Math.max(0, 3 * d * (free - d) / 8)) + (d < 0.05 ? (free - d) / 2 : 0));
      stage.updateMatrixWorld(true);
      const down = new THREE.Vector3(0, -1, 0).transformDirection(_inv.copy(stage.matrixWorld).invert());
      const ctrl = [(a[0] + b[0]) / 2 + down.x * 2 * sag, (a[1] + b[1]) / 2 + down.y * 2 * sag, (a[2] + b[2]) / 2 + down.z * 2 * sag];
      for (let i = 0; i <= 16; i++) { const s = i / 16, u = 1 - s; pts.push([0, 1, 2].map((k) => u * u * a[k] + 2 * u * s * ctrl[k] + s * s * b[k])); }
      bandTube.set(pts, 0.004, "muted");
    } else {
      for (let i = 0; i <= 16; i++) pts.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * i / 16));
      bandTube.set(pts, Math.max(0.0025, 0.006 - (d - free) * 0.006), "band");
    }
  }

  function env() { return { zones: allZones(), g: gNow(), band: band ? { anchor: band.anchor, rest: band.rest, slack: opt.slack } : null }; }
  // per letture e frecce: in più la forza del colpo in corso (la fisica la aggiunge passo per passo in Run.advance)
  function envShown() { const e = env(); if (run.kicks.length) e.kick = run.kicks.reduce((k, q) => V.add(k, q.F), [0, 0, 0]); return e; }

  // ---------- pannelli su canvas (in scena) ----------
  const panels = [];
  function PanelMesh(name) {
    this.name = name; this.cv = document.createElement("canvas"); this.ctx = this.cv.getContext("2d");
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true }));
    this.mesh.visible = false; this.layout = null; this.sig = ""; this.hover = null; this.flash = null;
    panels.push(this);
  }
  PanelMesh.prototype.render = function (layout, sig) {
    const s = sig + "|" + this.hover + "|" + this.flash + "|" + C.ink;
    this.layout = layout;
    if (s === this.sig) return;
    this.sig = s;
    if (this.cv.width !== layout.W || this.cv.height !== layout.H) {
      this.cv.width = layout.W; this.cv.height = layout.H;
      this.tex.dispose(); this.tex = new THREE.CanvasTexture(this.cv); this.mesh.material.map = this.tex;
    }
    this.mesh.scale.set(layout.W * layout.MPP, layout.H * layout.MPP, 1);
    X.draw(this.ctx, layout, this.hover, this.flash, C);
    this.tex.needsUpdate = true;
  };
  const hudP = new PanelMesh("hud"); stage.add(hudP.mesh);
  const zoneP = new PanelMesh("zone"); scene.add(zoneP.mesh);
  const monP = MONITOR ? new PanelMesh("monitor") : null; if (monP) scene.add(monP.mesh);

  // ---------- la finestra del kit (kit/xr/window.js) nel visore: quadro, piste, opzioni ----------
  // Sostituisce nel visore il quadro sulla pista, il pannello delle opzioni e la galleria del controller (levetta su).
  // Restano a parte, piccoli e dove sono: la scheda del palmo e il menu di una zona. Il quadro su canvas serve ancora alla pagina.
  const winPal = { C: Object.assign({}, C, { card: C.surface }), name: isDark() ? "dark" : "light" };
  const loc = (o) => (o && (o[lang()] || o.en)) || "";
  const NUM = (v, d) => X.num(v, d, lang());
  const XL = XRW.L, at = XRW.at;
  function wrapText(c, text, x, y, maxW, lh, maxLines) {
    const words = String(text || "").split(" "); let line = "", n = 0;
    for (const wd of words) {
      const test = line ? line + " " + wd : wd;
      if (c.measureText(test).width > maxW && line) { c.fillText(line, x, y + n * lh); n++; line = wd; if (n >= maxLines) return; } else line = test;
    }
    if (line && n < maxLines) c.fillText(line, x, y + n * lh);
  }
  const frameBox = (c, b) => { c.strokeStyle = winPal.C.ink; c.lineWidth = 3; c.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3); };
  // il quadro: la pista, che cosa insegna, che cosa fare adesso
  function drawInfo(c, b) {
    const K = winPal.C, hs = hudState();
    c.save(); c.textBaseline = "alphabetic"; c.textAlign = "left"; frameBox(c, b);
    c.fillStyle = K.ink; c.font = '700 28px "Space Mono", monospace'; c.fillText((track.sandbox ? "" : track.n + " · ") + loc(track.name), b.x + 20, b.y + 40, b.w - 40);
    c.font = '400 21px "Space Mono", monospace'; wrapText(c, loc(track.idea), b.x + 20, b.y + 74, b.w - 40, 27, 2);
    c.fillStyle = K.accent; c.font = '700 24px "Space Mono", monospace'; c.fillText(hs.msg || "", b.x + 20, b.y + b.h - 18, b.w - 40);
    c.restore();
  }
  // v, a, F nei colori della fisica (solo le grandezze con la freccia accesa)
  function drawRead(c, b) {
    const K = winPal.C, hs = hudState();
    c.save(); c.textBaseline = "middle"; c.textAlign = "left"; frameBox(c, b); c.font = '700 26px "Space Mono", monospace';
    [["v", hs.v, "vel", "m/s"], ["a", hs.a, "acc", "m/s²"], ["F", hs.F, "force", "N"]].forEach((r, i) => {
      const on = opt.vec[r[0]]; c.fillStyle = on ? K[r[2]] : K.muted; c.globalAlpha = on ? 1 : 0.5;
      c.fillText(r[0] + " " + NUM(r[1], 2) + " " + r[3], b.x + 24 + i * (b.w / 3), b.y + b.h / 2 + 1, b.w / 3 - 30);
    });
    c.restore();
  }
  // la pista scelta nella galleria: che cosa insegna, attrezzi, record
  function drawPick(c, b) {
    const K = winPal.C, tr = TR.TRACKS[ui.galleryIdx], bst = best[tr.id], md = TR.medalFor(tr, bst);
    c.save(); c.textBaseline = "alphabetic"; c.textAlign = "left"; frameBox(c, b);
    c.fillStyle = K.ink; c.font = '400 21px "Space Mono", monospace'; wrapText(c, loc(tr.idea), b.x + 20, b.y + 36, b.w - 40, 27, 3);
    const tools = tr.sandbox ? "" : [tr.maxZones ? t("x.tool.zones", { n: tr.maxZones }) : t("x.tool.nozones"), tr.band ? t("x.tool.band") : "", tr.maxBlasts ? t("x.tool.blasts", { n: tr.maxBlasts }) : ""].filter(Boolean).join(" · ");
    c.fillStyle = K.muted; c.font = '700 19px "Space Mono", monospace'; c.fillText(tools, b.x + 20, b.y + b.h - 46, b.w - 40);
    c.fillText(bst != null ? t("x.best") + " " + NUM(bst, 2) + " s  " + ["", "🥉", "🥈", "🥇"][md || 0] : "", b.x + 20, b.y + b.h - 18, b.w - 40);
    c.restore();
  }
  // una riga con il nome a sinistra e fino a 4 pulsanti
  const lrow = (tab, r, key, defs, show) => {
    const y = at(0, r).y, bw = (XRW.W - XL.pad - 240 - 12 * (defs.length - 1)) / defs.length, bx = (i) => 240 + i * (bw + 12);
    return [{ id: "lbl:" + tab + r, tab, kind: "label", show, box: { x: 28, y, w: 200, h: XL.bh }, label: () => t(key) },
      ...defs.map((d, i) => Object.assign({ tab, show, box: { x: bx(i), y, w: bw, h: XL.bh } }, d))];
  };
  const sandbox = () => !!track.sandbox, gated = () => !track.sandbox;
  const pick = (id, label, on) => ({ id, label, on });
  const items = [
    // su ogni scheda: Riprova (l'unico pulsante in accento), una zona in più, togli le zone
    { id: "retry", focal: true, box: at(0, 0, 2), label: () => t("x.retry"), icon: "reset" },
    { id: "addZone", box: at(2, 0), label: () => t("x.addZone") + " +", show: () => track.maxZones > 0, off: () => userZones.length >= track.maxZones },
    { id: "clearZones", box: at(3, 0), label: () => t("x.clearZones"), icon: "close", show: () => userZones.length > 0 },
    // Pista: il quadro (nel laboratorio libero gravità e massa al suo posto) e le grandezze
    { id: "info", kind: "area", tab: "track", show: gated, box: at(0, 1, 4, XL.rowH + XL.bh), draw: drawInfo },
    ...lrow("track", 1, "xw.gravity", [[0, "x.g.off"], [1, "x.g.low"], [9.8, "x.g.earth"]].map(([g, k]) => pick("g:" + g, () => t(k), () => opt.g === g)), sandbox),
    ...lrow("track", 2, "xw.mass", [0.25, 0.5, 1].map((m) => pick("mass:" + m, () => NUM(m, m === 0.25 ? 2 : 1) + " kg", () => opt.mass === m)), sandbox),
    { id: "read", kind: "area", tab: "track", box: at(0, 3, 4), draw: drawRead },
    // Piste: ◀ nome ▶, che cosa insegna, Gioca
    { id: "gprev", tab: "tracks", box: { x: 28, y: XL.bodyY + XL.rowH, w: 110, h: XL.bh }, tri: -1 },
    { id: "gnext", tab: "tracks", box: { x: 150, y: XL.bodyY + XL.rowH, w: 110, h: XL.bh }, tri: 1 },
    { id: "gname", tab: "tracks", kind: "label", box: at(1, 1, 3), label: () => { const tr = TR.TRACKS[ui.galleryIdx]; return (tr.sandbox ? "" : tr.n + " · ") + loc(tr.name); } },
    { id: "gpick", kind: "area", tab: "tracks", box: at(0, 2, 3, XL.rowH + XL.bh), draw: drawPick },
    { id: "gplay", tab: "tracks", box: at(3, 2, 1, XL.rowH + XL.bh), label: () => t("x.play"), icon: "play" },
    // Opzioni: frecce, rallentatore, traiettoria prevista
    ...lrow("options", 1, "xw.arrows", [["v", "vel"], ["a", "acc"], ["F", "force"]].map(([k, col]) => ({ id: "vec:" + k, label: k, on: () => opt.vec[k], color: () => (opt.vec[k] ? winPal.C[col] : null) }))),
    ...lrow("options", 2, "xw.slow", [1, 0.5, 0.25].map((k) => pick("slow:" + k, () => NUM(k, k === 1 ? 0 : k === 0.5 ? 1 : 2) + "×", () => opt.slow === k))),
    ...lrow("options", 3, "xw.path", ["auto", "always", "never"].map((k) => pick("pred:" + k, () => t("x.predict." + k), () => opt.predict === k))),
    // Altro: ogni forza, scomponi a, scia, aggancio; zona morta dell'elastico; pista a posto, lingua
    ...[["each", "x.forces.each"], ["split", "x.split"], ["strobe", "x.strobe"], ["snap", "x.snap"]].map(([k, s], i) => ({ id: k, tab: "more", box: at(i, 1), label: () => t(s), on: () => opt[k] })),
    ...lrow("more", 2, "xw.band", [0, 0.02, 0.05, 0.1].map((k) => pick("slack:" + k, Math.round(k * 100) + " cm", () => opt.slack === k))),
    // la pista attorno alla partenza (scaleAboutStart) e la pista a posto
    ...lrow("more", 3, "xw.size", [0.5, 0.75, 1, 1.5].map((k) => pick("size:" + k, Math.round(k * 100) + "%", () => Math.abs(stage.scale.x - k) < 0.01))
      .concat([{ id: "homeStage", label: () => t("xw.home"), icon: "target" }])),
  ];
  // un pulsante premuto: la stessa azione dei pannelli e della pagina, con il suono del kit
  const TOGGLES = { each: 1, split: 1, strobe: 1, snap: 1 };
  function runWinItem(it) {
    const [k, v] = it.id.split(":");
    doAction(it.id);
    if (it.id === "gplay") { win.tab = "track"; ui.winGal = null; }
    if (k === "vec") return opt.vec[v] ? "on" : "off";
    if (TOGGLES[k]) return opt[k] ? "on" : "off";
    if (k === "clearZones") return "off";
    return v !== undefined && k !== "lang" ? "on" : "tap";
  }
  const WORD = [["f", ""], ["o", "a"], ["r", ""], ["c", "b"], ["e", "k"]];
  const win = new XRW.XRWindow(THREE, {
    hide: true, // ✕ accanto alla barra: nasconde la finestra (il menu del palmo la riporta)
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    word: WORD,
    tabs: [
      { id: "track", icon: "target", label: "tab.track" },
      { id: "tracks", icon: "folder", label: "tab.tracks" },
      { id: "options", icon: "sliders", label: "x.options" },
      { id: "more", icon: "settings", label: "tab.more" },
    ],
    tab: "track",
    items,
    head: () => {
      if (track.sandbox) return { value: loc(track.name), sub: "" };
      const bl = track.maxBlasts ? `  J ${run.blastsLeft()}/${track.maxBlasts}` : "";
      return { value: `t = ${NUM(run.time, 2)} s`, sub: `${t("x.gates")} ${run.next}/${track.gates.length}${bl}` };
    },
    foot: () => {
      const g = gNow(), md = track.medals, b = best[track.id];
      return {
        left: track.sandbox ? hudState().msg || "" : `m = ${NUM(mNow(), 2)} kg` + (g ? ` · g = ${NUM(g, 1)} m/s²` : ""),
        right: track.sandbox ? "" : `🥇 ${NUM(md[0], 1)} 🥈 ${NUM(md[1], 1)} 🥉 ${NUM(md[2], 1)} s` + (b != null ? ` · ${t("x.best")} ${NUM(b, 2)}` : ""),
        rightColor: winPal.C.muted,
      };
    },
    sig: () => {
      const hs = hudState();
      return JSON.stringify([hs.msg, NUM(run.time, 2), run.next, hs.v.toFixed(2), hs.a.toFixed(2), hs.F.toFixed(2), best[track.id], mNow(), gNow(), lang(),
        track.maxBlasts ? run.blastsLeft() : 0, track.id, ui.galleryIdx, userZones.length, opt]);
    },
    onPress: (it) => runWinItem(it),
    get sources() { return SRC; },
  });
  scene.add(win.group);
  // una scheda della finestra, aperta da un tasto o dal palmo (la stessa scheda di nuovo torna al quadro)
  function showTab(id, toggle) { win.tab = toggle && win.tab === id ? "track" : id; ui.winGal = null; win.group.visible = !!ui.xr; win.invalidate(); }
  // la finestra all'inizio della sessione: a sinistra della partenza, rivolta verso chi gioca (che è all'origine)
  function placeWindow() {
    const sp = track.start.p, g = win.group;
    g.position.set(sp[0] - 0.72, sp[1] + 0.12, sp[2] - 0.05); g.rotation.set(-0.1, Math.atan2(-g.position.x, -g.position.z), 0); g.scale.setScalar(1);
    g.visible = true; ui.placed = true; win.invalidate();
  }
  // anteprima 3D della pista nella galleria
  const miniPivot = new THREE.Group(); scene.add(miniPivot); miniPivot.visible = false;
  let miniFor = -1;
  function buildMini(i) {
    if (miniFor === i) return; miniFor = i;
    while (miniPivot.children.length) miniPivot.remove(miniPivot.children[0]);
    const tr = TR.TRACKS[i], b = buildTrack(tr, true);
    for (const z of tr.zones) b.g.add(zoneBox(z));
    const box = new THREE.Box3().setFromObject(b.g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const k = 0.22 / Math.max(s.x, s.y, s.z, 0.5);
    const inner = new THREE.Group(); inner.add(b.g); b.g.position.copy(c).multiplyScalar(-1); inner.scale.setScalar(k);
    miniPivot.add(inner);
  }

  function placeHud() { // a sinistra della partenza, rivolto all'utente
    const sp = track.start.p; hudP.mesh.position.set(sp[0] - 0.62, sp[1] + 0.32, sp[2] - 0.25); hudP.mesh.rotation.set(0, 0.35, 0);
  }

  function hudState() {
    const now = performance.now(), b = run.ball;
    let msg = ui.msg && now < ui.msgUntil ? ui.msg : track.sandbox ? t("msg.sandbox") : t("msg." + (run.state === "held" ? "held" : run.state));
    if (track.sandbox && ui.msg && now < ui.msgUntil) msg = ui.msg;
    const f = liveForces();
    return { t: t, lang: lang(), track: track, blasts: track.maxBlasts && !track.sandbox ? { left: run.blastsLeft(), max: track.maxBlasts } : null, run: { time: run.time, next: run.next, total: track.gates.length, state: run.state }, v: V.len(liveV()), a: V.len(f.a), F: V.len(f.net), mass: mNow(), g: gNow(), best: best[track.id], msg: msg, vec: opt.vec };
  }
  function liveV() { return run.state === "held" && held ? held.est.velocity(performance.now(), held.kind) : run.ball.v; }
  const ZERO = { net: [0, 0, 0], a: [0, 0, 0], zone: [0, 0, 0], band: [0, 0, 0], weight: [0, 0, 0] };
  function liveForces() {
    if (run.state === "held" || run.state === "ready" && !band) return ZERO;
    if (run.state === "ready" && band) return P.forces(run.ball.p, run.ball.m, Object.assign(env(), { zones: [], g: 0 }));
    return P.forces(run.ball.p, run.ball.m, envShown());
  }

  // ---------- messaggi ----------
  // quiet: solo nel quadro (eventi di routine: via, porta passata), senza avviso sopra la scena
  function say(s, ms, quiet) { ui.msg = s; ui.msgUntil = performance.now() + (ms || 2200); if (!quiet) toast(s, ms); }
  function toast(s, ms) { if (!ui.xr && kit.toast) kit.toast(s, ms || 2000); }
  function handleEvents() {
    while (run.events.length) {
      const e = run.events.shift();
      if (e.type === "gate") { say(t("ev.gate", { n: e.gate + 1 }), 900, true); buzzAll(0.5, 40); }
      else if (e.type === "done") {
        say(t("ev.done", { t: X.num(e.time, 2, lang()) }) + " " + ["", "🥉", "🥈", "🥇"][e.medal], 5000); buzzAll(0.9, 160);
        if (best[track.id] == null || e.time < best[track.id]) { best[track.id] = e.time; store.setJSON("best", best); syncDom(); }
      } else if (e.type === "tooSlow") say(t("ev.tooSlow", { v: X.num(e.speed, 2, lang()) }));
      else if (e.type === "lost") { say(t("ev.lost")); ui.lostAt = performance.now(); }
      else if (e.type === "timeUp") say(t("ev.timeUp"));
      else if (e.type === "void") say(t("ev.void"));
      else if (e.type === "notStart") say(t("ev.notStart"));
      else if (e.type === "launch") say(t("ev.launch"), 700, true);
      else if (e.type === "blast") { say(t("ev.blast", { dv: X.num(P.BLAST.J / run.ball.m, 2, lang()), n: e.left }), 1400); kickVis = { J: e.J, vBefore: e.vBefore, until: performance.now() + 1200 }; }
      else if (e.type === "noBlast") say(t("ev.noBlast"));
      else if (e.type === "noBlastsLeft") say(t("ev.noBlastsLeft"));
    }
  }

  // ---------- azioni (pannelli, tasti, pulsanti) ----------
  function doAction(id) {
    const [k, v] = id.split(":");
    if (k === "vec") opt.vec[v] = !opt.vec[v];
    else if (k === "each") opt.each = !opt.each;
    else if (k === "split") opt.split = !opt.split;
    else if (k === "strobe") { opt.strobe = !opt.strobe; if (!opt.strobe) strobeClear(); }
    else if (k === "snap" || k === "zsnap") opt.snap = !opt.snap;
    else if (k === "pred") opt.predict = v;
    else if (k === "slow") opt.slow = +v;
    else if (k === "slack") opt.slack = +v;
    else if (k === "g") opt.g = +v;
    else if (k === "mass") { opt.mass = +v; if (track.sandbox) run.ball.m = opt.mass; }
    else if (k === "lang") setLang(v);
    else if (k === "more") ui.more = !ui.more;
    else if (k === "close") ui.options = false;
    else if (k === "options") showTab("options", true);
    else if (k === "exit") { if (xr.session) xr.session.end(); }
    else if (k === "clearZones") { userZones.length = 0; selZone = null; ui.zoneMenu = null; syncZoneViews(); syncDom(); }
    else if (k === "size") scaleAboutStart(+v);
    else if (k === "homeStage") { stage.position.set(0, 0, 0); stage.quaternion.identity(); stage.scale.setScalar(1); }
    else if (k === "retry") retry();
    else if (k === "addZone") addZone(null);
    else if (k === "gprev") { ui.galleryIdx = (ui.galleryIdx + TR.TRACKS.length - 1) % TR.TRACKS.length; }
    else if (k === "gnext") { ui.galleryIdx = (ui.galleryIdx + 1) % TR.TRACKS.length; }
    else if (k === "gplay") loadTrack(ui.galleryIdx);
    else if (k === "zclose") ui.zoneMenu = null;
    else if (k === "zdel" && ui.zoneMenu) deleteZone(ui.zoneMenu);
    else if (k === "zdup" && ui.zoneMenu) duplicateZone(ui.zoneMenu);
    else if (k === "zzero" && ui.zoneMenu) ui.zoneMenu.F = [0, 0, 0];
    saveOpts(); drawOptCanvas();
  }

  // ---------- WebXR: sorgenti (controller e mani) ----------
  const ctrls = [renderer.xr.getController(0), renderer.xr.getController(1)];
  const grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];
  const hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];
  const rings = [0, 1].map(() => { const g = new THREE.RingBufferGeometry(0.03, 0.04, 48, 1); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, transparent: true })); m.visible = false; m.renderOrder = 10; scene.add(m); return m; });
  const GP = { TRIG: 0, GRIP: 1, STICK: 3, A: 4, B: 5 }; // xr-standard dei Touch — DA VERIFICARE sulla Quest (?monitor=1)
  const SRC = [0, 1].map((i) => ({
    i: i, kind: null, handed: null, gp: null, eng: null, grip: false, trig: false, pinch: false, fist: false,
    btnA: new Input.Button(600), stick: new Input.Stick(), est: new Input.ThrowEstimator(), drag: null, uiDown: false, down: false, prevDown: false, tipZ: 1,
    dbl: new Input.DoubleTap(), blastG: new Input.BlastGesture(), blastT: 0, swipe: null, open: false,
    pos: new THREE.Vector3(), quat: new THREE.Quaternion(), rayO: new THREE.Vector3(), rayD: new THREE.Vector3(), tip: null, palm: null, palmN: null,
  }));
  hands.forEach((h) => scene.add(h));
  ctrls.forEach((c, i) => {
    scene.add(c); scene.add(grips[i]);
    c.addEventListener("connected", (e) => { const s = SRC[i]; s.kind = e.data && e.data.hand ? "hand" : "controller"; s.gp = (e.data && e.data.gamepad) || null; s.handed = (e.data && e.data.handedness) || null; });
    c.addEventListener("disconnected", () => { const s = SRC[i]; if (s.eng !== "band") endEngagement(s); s.kind = null; s.gp = null; xr.pointers[i].reset(s); });
  });
  const handMats = [new THREE.MeshBasicMaterial({ color: 0xf8fafc }), new THREE.MeshBasicMaterial({ color: 0xf8fafc })];
  const handJoints = hands.map((h, i) => new HandJoints(THREE, h, handMats[i])); // kit/xr: il guanto, un disegno per mano; il colore è quello dei punti
  const NEED = ["wrist", "thumb-tip", "index-finger-tip", "middle-finger-tip", "ring-finger-tip", "index-finger-metacarpal", "middle-finger-metacarpal", "pinky-finger-metacarpal"];
  const arr = (v) => [v.x, v.y, v.z];
  const _f = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();
  function readHand(s) {
    const J = hands[s.i].joints || {};
    for (const n of NEED) if (!J[n] || !J[n].visible) return false;
    const th = J["thumb-tip"].position, ix = J["index-finger-tip"].position;
    s.pinch = pinchUpdate(s.pinch, th.distanceTo(ix)); s.near = th.distanceTo(ix) < 0.04;
    const j = { wrist: arr(J["wrist"].position), indexMeta: arr(J["index-finger-metacarpal"].position), pinkyMeta: arr(J["pinky-finger-metacarpal"].position), middleMeta: arr(J["middle-finger-metacarpal"].position),
      indexTip: arr(ix), middleTip: arr(J["middle-finger-tip"].position), ringTip: arr(J["ring-finger-tip"].position) };
    s.fist = Input.fist(j); s.open = Input.openHand(j); s.palmN = Input.palmNormal(j, s.handed);
    s.palm = j.middleMeta; s.tip = ix.clone();
    _f.copy(J["middle-finger-metacarpal"].position).sub(J["wrist"].position).normalize();
    _s.copy(J["index-finger-metacarpal"].position).sub(J["pinky-finger-metacarpal"].position); _s.addScaledVector(_f, -_s.dot(_f)).normalize();
    _u.crossVectors(_f, _s); s.quat.setFromRotationMatrix(_m.makeBasis(_s, _u, _f));
    s.pos.copy(s.pinch || s.near ? th.clone().add(ix).multiplyScalar(0.5) : J["middle-finger-metacarpal"].position);
    if (s.pinch) handMats[s.i].color.setHex(0x34d399); else handMats[s.i].color.set(s.fist ? C.tile2 : C.accent);
    handJoints[s.i].update(xr.headPose.pos, false);
    return true;
  }
  function readSources() {
    for (const s of SRC) {
      s.active = false;
      if (s.kind === "hand") { s.active = readHand(s); }
      else if (s.kind === "controller" && s.gp) {
        const b = s.gp.buttons || [];
        s.trigNow = !!(b[GP.TRIG] && b[GP.TRIG].pressed); s.gripNow = !!(b[GP.GRIP] && b[GP.GRIP].pressed);
        s.aNow = !!(b[GP.A] && b[GP.A].pressed); s.bNow = !!(b[GP.B] && b[GP.B].pressed);
        s.axes = Array.prototype.slice.call(s.gp.axes || []);
        grips[s.i].getWorldPosition(s.pos); grips[s.i].getWorldQuaternion(s.quat);
        s.active = grips[s.i].visible !== false;
      }
      if (s.kind) { ctrls[s.i].getWorldPosition(s.rayO); s.rayD.set(0, 0, -1).transformDirection(ctrls[s.i].matrixWorld); }
    }
  }
  // La mano che punta la finestra o il menu (kit/xr/pointer.js). Qui un pizzico nel vuoto è l'elastico: il raggio si vede,
  // e il pizzico preme, solo sopra la finestra o il menu; vicino alla palla, a una maniglia, alla manopola o a un pannello
  // la mano tocca, e un pugno o una mano occupata non puntano.
  function pointHand(s, dt, sp, dBall) {
    const P = xr.pointers[s.i], J = hands[s.i].joints, held = !!(s.byRay && s.eng);
    P.read(s, ctrls[s.i], J, dt);
    const block = !held && (!!s.eng || s.fist || dBall < 0.16 || !!nearestHandle(sp, 0.09) || nearKnob(s.pos) || !!otherOnStage(s)
      || SRC.some((o) => o !== s && o.eng === "panel") || (menu.isOpen && menu.owner === s) || menu.touching(s) || win.touching(s));
    P.update(s, J, xr.headPose.pos, dt, block, held);
  }
  const _from = new THREE.Vector3();
  function drawBeams(dt) {
    for (const s of SRC) {
      const hand = s.kind === "hand", J = hands[s.i].joints;
      if (hand && s.active) _from.copy(J["thumb-tip"].position).add(J["index-finger-tip"].position).multiplyScalar(0.5).addScaledVector(s.rayD, 0.012);
      xr.beams[s.i].update(dt, s.active && s.beamOn, hand ? _from : s.rayO, s.rayO, s.rayD, s.beamD, s.down, xr.headPose.pos, 0.6);
    }
  }
  const _inv = new THREE.Matrix4(), _l = new THREE.Vector3();
  function toStage(w) { _l.copy(w); stage.worldToLocal(_l); return [_l.x, _l.y, _l.z]; }
  function toWorld(p) { return stage.localToWorld(new THREE.Vector3(p[0], p[1], p[2])); }
  const stageScale = () => stage.scale.x;
  function buzz(s, k, ms) { const gp = s.gp; if (!gp || s.kind !== "controller") return; try { const a = gp.hapticActuators && gp.hapticActuators[0]; if (a && a.pulse) a.pulse(k, ms); } catch (e) { /* non supportata */ } }
  function buzzAll(k, ms) { SRC.forEach((s) => buzz(s, k, ms)); }

  // bersagli delle maniglie: la più vicina a un punto (pista) entro r
  function nearestHandle(p, r) {
    let best = null, bd = r;
    for (const v of zoneViews.values()) for (const h of v.handles()) {
      const kind = h.userData.handle.kind, hp = handlePos(v, kind), d = V.len(V.sub(hp, p));
      if (d < bd) { bd = d; best = { view: v, kind: kind, mesh: h }; }
    }
    return best;
  }
  // maniglia vicina a un raggio (mondo): distanza dal raggio < r
  function handleOnRay(o, d, r) {
    let best = null, bt = 4;
    for (const v of zoneViews.values()) for (const h of v.handles()) {
      const w = toWorld(handlePos(v, h.userData.handle.kind)), op = w.clone().sub(o), tt = op.dot(d);
      if (tt <= 0 || tt > bt) continue;
      if (op.addScaledVector(d, -tt).length() < r) { bt = tt; best = { view: v, kind: h.userData.handle.kind, mesh: h, t: tt }; }
    }
    return best;
  }
  function knobWorld() { return built && built.knob ? built.knob.getWorldPosition(new THREE.Vector3()) : null; }
  function nearKnob(posW) { const k = knobWorld(); return !!k && posW.distanceTo(k) < 0.07 + 0.06 * stageScale(); }
  const otherOnStage = (s) => SRC.some((o) => o !== s && o.eng === "stage");
  // dimensione della pista: scala attorno alla partenza, che resta dov'è (a portata di mano)
  function scaleAboutStart(k) {
    stage.updateMatrixWorld(true);
    const before = toWorld(track.start.p);
    stage.scale.setScalar(k); stage.updateMatrixWorld(true);
    stage.position.add(before.sub(toWorld(track.start.p))); stage.updateMatrixWorld(true);
  }
  function zoneAt(p) { for (const z of userZones) if (P.inBox(p, z)) return zoneViews.get(z); return null; }
  function nearestZone(p) { let b = null, bd = 0.6; for (const z of userZones) { const v = zoneViews.get(z), d = V.len(V.sub(v.center(), p)); if (d < bd || P.inBox(p, z)) { bd = d; b = z; } } return b || selZone; }

  // pannelli attivi (per raggi e dita)
  function activePanels() { return [zoneP].filter((p) => p.mesh.visible && p.layout); }
  function rayPanel(o, d) {
    let best = null;
    for (const p of activePanels()) {
      p.mesh.updateMatrixWorld(true); _inv.copy(p.mesh.matrixWorld).invert();
      const h = X.rayHit(_inv.elements, o.toArray(), d.toArray()); if (!h) continue;
      // il pannello è scalato: le coordinate locali vanno riportate in metri
      const lx = h.x * p.mesh.scale.x, ly = h.y * p.mesh.scale.y;
      if (!X.inside(p.layout, lx, ly, 0)) continue;
      const it = X.hit(p.layout, lx, ly, ["btn"]), tt = o.distanceTo(_v.copy(d).multiplyScalar(h.t).add(o));
      if (!best || tt < best.t) best = { panel: p, item: it && !it.off ? it : null, t: tt };
    }
    return best;
  }
  const tracker = new Pointer.Tracker({ holdMs: 99999 });
  const poke = new X.Poke();
  function pressPanel(p, id) { p.flash = id; setTimeout(() => { p.flash = null; }, 150); doAction(id); }

  // ---------- coinvolgimento di una sorgente ----------
  let held = null; // { s, est, kind }
  function grabBall(s) {
    run.grab(); held = { s: s, est: s.est, kind: s.kind }; s.est.clear(); s.eng = "ball";
    if (band) clearBand();
    buzz(s, 0.4, 30);
  }
  function releaseBall(s, now) {
    if (!held || held.s !== s) return;
    const v = held.est.velocity(now || performance.now(), held.kind);
    held = null; s.eng = null; run.ball.m = mNow(); run.release(v); strobeClear();
  }
  function endEngagement(s, now) {
    if (s.eng === "ball") releaseBall(s, now);
    if (s.eng === "band" && band && band.src === s) clearBand();
    s.eng = null; s.drag = null;
  }
  function startDrag(s, h, viaRay) {
    s.eng = "drag";
    const hp = handlePos(h.view, h.kind);
    if (viaRay) s.drag = { view: h.view, kind: h.kind, t: h.t, off: [0, 0, 0] };
    else s.drag = { view: h.view, kind: h.kind, off: V.sub(hp, toStage(s.pos)) };
    selZone = h.view.z; buzz(s, 0.3, 20);
  }
  function updateDrag(s) {
    const d = s.drag; if (!d) return;
    let p;
    if (d.t !== undefined) p = toStage(s.rayO.clone().addScaledVector(s.rayD, d.t));
    else p = V.add(toStage(s.pos), d.off);
    dragHandle(d.view, d.kind, p);
  }

  // ---------- menu del palmo e tasto B/Y (kit/xr/menu.js) ----------
  // Palmo sinistro in su o B/Y tenuto: Piste (al posto di Avvia: qui non c'è nulla da avviare), Riprova, Finestra, Centra,
  // Laboratori, Esci. B/Y toccato = riprova (senza Annulla: si riprova di continuo). A/X e la levetta restano di Force.
  // La sessione, i pulsanti della pagina, il menu (con l'elenco dei laboratori XR) vengono da kit/xr/app.js; le sorgenti,
  // i raggi, le mani e il fotogramma di ingressi restano di Force (lancio, elastico, zone, colpo).
  const xr = new XRApp(THREE, {
    renderer, scene, camera, kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { vr: $("vrBtn"), ar: $("arBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    win, stage, here: "force-lab-xr", sources: SRC,
    menu: {
      focal: { label: () => t("tab.tracks"), icon: "folder", run: () => { ui.galleryIdx = trackIdx; showTab("tracks"); return "page"; } },
      reset: () => { retry(); if (ui.winGal) showTab("track"); return null; },
      recentre: () => { doAction("homeStage"); placeWindow(); },
      buttons: { a: false },
    },
    place: () => placeWindow(), placeWindow: false, // la finestra a sinistra della partenza della pista, non della testa
    start: (mode) => { ui.xr = "immersive-" + mode; win.tab = "track"; applyPalette(mode === "ar" ? "light" : "dark"); },
    end: () => {
      ui.xr = null; SRC.forEach(endEngagement); ui.zoneMenu = null; ui.winGal = null;
      zoneP.mesh.visible = false; miniPivot.visible = false; SRC.forEach((s) => (s.down = s.prevDown = false));
      applyPalette(isDark() ? "dark" : "light"); placeCamera(); resize();
    },
    sync: {
      sig: () => [trackIdx, run.state, run.next, run.passed.join(""), run.ball.p.map((v) => Math.round(v * 200)).join(","),
        band ? band.anchor.map((v) => Math.round(v * 200)).join(",") : "",
        userZones.map((z) => [z.min, z.max, z.F].flat().map((v) => Math.round(v * 100)).join(",")).join(";"),
        opt.each, opt.split, opt.strobe, opt.slow, opt.g, opt.mass, opt.vec.v, opt.vec.a, opt.vec.F].join("|"),
      get: () => ({
        trackIdx,
        ball: { p: run.ball.p.slice(), v: run.ball.v.slice(), m: run.ball.m },
        run: { state: run.state, next: run.next, passed: run.passed.slice(), time: run.time },
        zones: userZones.map((z) => ({ id: z.id, min: z.min.slice(), max: z.max.slice(), F: z.F.slice(), locked: !!z.locked })),
        band: band ? { anchor: band.anchor.slice(), rest: band.rest, k: band.k } : null,
        opt: { vec: Object.assign({}, opt.vec), each: opt.each, split: opt.split, strobe: opt.strobe, slow: opt.slow, g: opt.g, mass: opt.mass },
      }),
      apply: (st) => {
        if (Number.isInteger(st.trackIdx) && st.trackIdx !== trackIdx) loadTrack(st.trackIdx);
        if (st.opt) {
          if (st.opt.vec) Object.assign(opt.vec, st.opt.vec);
          for (const k of ["each", "split", "strobe", "slow", "g", "mass"]) if (st.opt[k] !== undefined) opt[k] = st.opt[k];
        }
        if (Array.isArray(st.zones)) {
          const zKey = (a) => JSON.stringify(a.map((z) => [z.min, z.max, z.F]));
          if (zKey(st.zones) !== zKey(userZones)) {
            userZones.length = 0;
            for (const z of st.zones) userZones.push({ id: z.id, min: z.min.slice(), max: z.max.slice(), F: z.F.slice(), locked: !!z.locked });
            syncZoneViews();
          }
        }
        if (st.ball) { run.ball.p = st.ball.p.slice(); run.ball.v = st.ball.v.slice(); if (Number.isFinite(st.ball.m)) run.ball.m = st.ball.m; }
        if (st.run) { run.state = st.run.state; run.next = st.run.next; run.passed = st.run.passed.slice(); run.time = st.run.time; }
        band = st.band ? { anchor: st.band.anchor.slice(), rest: st.band.rest, k: st.band.k, src: null } : null;
        updateScene();
      },
      placeCamera: () => placeCamera(),
    },
  });
  const menu = xr.menu;
  xr.joints = handJoints; // xr.paint() li colora con la tavolozza del laboratorio
  const head = () => xr.head();
  // un fotogramma di ingressi XR
  function xrInput(now, dt) {
    head(); // prima delle mani: i loro punti guardano la testa
    readSources();
    xr.paint();
    menu.update(now, dt, xr.headPose);
    const ballW = toWorld(run.ball.p), sc = stageScale();
    let hoverHandle = null, nearBar = false;
    if (!xr.placed) xr.place();
    win.hover = null;
    if (win.tab !== "tracks") ui.winGal = null;
    for (const s of SRC) {
      s.beamOn = false;
      s.beamD = 0;
      if (!s.active) {
        if (s.kind === "hand") xr.pointers[s.i].reset(s);
        // mano o controller fuori dal campo visivo: un elastico in tensione continua a tirare dall'ultimo punto noto
        // (così si può far girare la palla attorno a sé); finisce se il grilletto è rilasciato o dopo BAND_LOST_MAX secondi
        if (s.eng === "band" && band && band.src === s) {
          if (!band.lostAt) band.lostAt = now;
          const trigOff = s.kind === "controller" && s.gp && !(s.gp.buttons[GP.TRIG] && s.gp.buttons[GP.TRIG].pressed);
          if (trigOff || now - band.lostAt > BAND_LOST_MAX * 1000) endEngagement(s, now);
        } else if (s.eng) endEngagement(s, now);
        win.release(s); s.down = s.prevDown = false;
        continue;
      }
      if (band && band.src === s) band.lostAt = 0;
      const sp = toStage(s.pos);
      if (s.eng === "ball") { run.hold(sp); s.est.push(now, sp); }
      else s.est.push(now, sp);
      const isHand = s.kind === "hand";
      // --- pressioni ---
      const gripDown = isHand ? s.fist && !s.pinch : s.gripNow;
      const trigDown = isHand ? s.pinch : s.trigNow;
      const gripEdge = gripDown && !s.grip, gripUp = !gripDown && s.grip;
      const trigEdge = trigDown && !s.trig, trigUp = !trigDown && s.trig;
      s.grip = gripDown; s.trig = trigDown;
      const dBall = s.pos.distanceTo(ballW) / sc; // distanza in metri di pista
      // menu del kit, poi la finestra: raggio + grilletto, dito, pizzico sull'intestazione; premono i pulsanti da sé (s.eng = "ui")
      s.prevDown = s.down; s.down = trigDown;
      if (isHand) pointHand(s, dt, sp, dBall);
      if (trigEdge) s.byRay = false;
      const mr = menu.handle(s, now);
      if (mr) { if (hasRay(s)) { s.beamOn = true; s.beamD = Math.max(0.05, mr.hit.d); s.byRay = s.byRay || trigEdge; } if (!trigDown && s.eng === "ui") s.eng = null; continue; }
      const wr = win.group.visible ? win.handle(s) : { hit: null, it: null, rising: false };
      const onWin = !!wr.hit && hasRay(s);
      if (onWin) { s.beamOn = true; s.beamD = wr.hit.d; s.byRay = s.byRay || trigEdge; }
      if (wr.busy) continue;
      // afferrare la finestra: barra sotto o intestazione (grilletto, impugnatura, pizzico o pugno); la seconda mano la scala
      if ((trigEdge || gripEdge) && !s.eng && win.group.visible) {
        if (win.nearBar(s.pos) || (wr.hit && !wr.it && win.inHead(wr.hit)) || SRC.some((o) => o !== s && o.eng === "panel")) { s.eng = "panel"; buzz(s, 0.45, 35); }
      }
      if (s.eng === "panel" && !trigDown && !gripDown) s.eng = null;
      if (s.eng === "panel") nearBar = true;
      else if (!s.eng && !trigDown && win.group.visible && win.nearBar(s.pos)) nearBar = true;
      // pannelli: raggio + dito
      const rp = rayPanel(s.rayO, s.rayD);
      const tev = tracker.update("s" + s.i, { down: trigDown, near: isHand ? s.near : false, target: rp && rp.item ? rp.panel.name + "#" + rp.item.id : null, point: null, grabbing: !!s.eng && s.eng !== "ui" }, now);
      if (rp && rp.item) rp.panel.hover = rp.item.id;
      if (!s.eng || s.eng === "ui") { const tw = onWin ? wr.hit.d : Infinity, tp = rp ? rp.t : Infinity, tt = Math.min(tw, tp); s.beamOn = !isHand || !!rp || onWin; s.beamD = tt < Infinity ? tt : 0; }
      // gesto "prendere" (impugnatura / pugno)
      if (gripEdge && !s.eng) {
        const h = nearestHandle(sp, 0.07);
        if (dBall < 0.12) grabBall(s);
        else if (h) startDrag(s, h, false);
        else if (!isHand && zoneAt(sp)) { const v = zoneAt(sp); startDrag(s, { view: v, kind: "move" }, false); }
        else if (nearKnob(s.pos) || otherOnStage(s)) s.eng = "stage";
        if (isHand && s.eng) s.blastBlock = true;   // un pugno che ha afferrato qualcosa non vale come colpo quando si riapre
      }
      if (gripUp && (s.eng === "ball" || s.eng === "drag" || s.eng === "stage")) endEngagement(s, now);
      // colpo: doppio tocco del grilletto (controller) o pugno → mano aperta (mani), nella direzione del raggio / del palmo
      const dbl = !isHand && s.dbl.update(trigDown, now);
      if (dbl && !(rp && rp.item) && !onWin && ui.winGal !== s && track.maxBlasts) {
        if (band && band.src === s) clearBand();
        if (s.eng === "band" || s.eng === "ui") s.eng = null;
        if (!s.eng) { s.eng = "blast"; doBlast(s, s.rayO, s.rayD, now); }
      }
      const fired = isHand && s.blastG.update(s.fist && !s.pinch, s.open, now);
      if (isHand) { if (s.fist) s.fistOffT = 0; else if (!s.fistOffT) s.fistOffT = now; else if (now - s.fistOffT > 250) s.blastBlock = false; }
      if (fired && !s.blastBlock && !s.eng && dBall > 0.12 && s.palm && track.maxBlasts) {
        doBlast(s, new THREE.Vector3(s.palm[0], s.palm[1], s.palm[2]), new THREE.Vector3(s.palmN[0], s.palmN[1], s.palmN[2]), now);
      }
      // gesto "grilletto / pizzico"
      if (trigEdge && !s.eng) {
        if (ui.winGal === s && !isHand && !onWin) { doAction("gplay"); win.tab = "track"; ui.winGal = null; sound("pick"); }
        else if (tev.down) { const [pn, id] = tev.down.split("#"); const p = panels.find((q) => q.name === pn); if (p) pressPanel(p, id); s.eng = "ui"; buzz(s, 0.3, 20); }
        else if (isHand && dBall < 0.08) grabBall(s);
        else if (isHand && (nearKnob(s.pos) || otherOnStage(s))) s.eng = "stage";      // pizzico sulla manopola (o seconda mano: scala)
        else {
          const h = isHand ? nearestHandle(sp, 0.06) : null;
          const hr = !isHand ? handleOnRay(s.rayO, s.rayD, 0.035) : null;
          if (h) startDrag(s, h, false);
          else if (hr) startDrag(s, hr, true);
          else if (!rp && !onWin && !(held && held.s === s) && attachBand(s, sp)) { s.eng = "band"; buzz(s, 0.3, 25); }
          else if (rp || onWin) s.eng = "ui";
        }
      }
      if (trigUp && (s.eng === "band" || s.eng === "ui" || s.eng === "blast" || (s.eng === "drag") || (isHand && (s.eng === "ball" || s.eng === "stage")))) {
        if (!(isHand && s.eng === "ball" && s.fist)) endEngagement(s, now);
      }
      if (isHand && s.eng === "ball" && !s.pinch && !s.fist) endEngagement(s, now);
      if (s.eng === "drag") updateDrag(s);
      if (s.eng === "band" && band) { band.anchor = sp; if (V.len(V.sub(run.ball.p, sp)) > band.rest + opt.slack && now - (s.buzzT || 0) > 120) { buzz(s, 0.15, 20); s.buzzT = now; } }
      if (!s.eng) { const h = isHand ? nearestHandle(sp, 0.06) : handleOnRay(s.rayO, s.rayD, 0.035); if (h) { hoverHandle = h.mesh; if (!isHand && !s.beamD) s.beamD = Math.max(0.05, h.t - 0.02); } }
      // --- pulsanti dei controller ---
      if (!isHand) {
        const ea = s.btnA.update(s.aNow, now);
        if (ea.tap) { const z = addZone(V.add(sp, toStageDir(s.rayD, 0.35))); if (z) buzz(s, 0.3, 30); }
        if (ea.hold) { const z = nearestZone(sp); if (z) { ui.zoneMenu = z; selZone = z; } buzz(s, 0.5, 40); }
        // B/Y è della mappa del kit (kit/xr/menu.js): tocco = riprova, tenuto = il menu sopra il controller
        const prog = ea.progress;
        const ring = rings[s.i];
        ring.visible = prog > 0;
        if (prog > 0) {
          ring.geometry.setDrawRange(0, Math.ceil(prog * 48) * 6);
          ring.material.color.set(C.force);
          ring.position.copy(s.pos).add(_v.set(0, 0.07, 0)); ring.lookAt(camera.position);
        }
        const ax = s.axes || [], dir = s.stick.update(ax[2] || 0, ax[3] || 0);
        // levetta su: la scheda Piste della finestra (sinistra/destra sfoglia, grilletto gioca, giù torna al quadro)
        if (dir === "up" && ui.winGal !== s) { ui.galleryIdx = trackIdx; showTab("tracks"); ui.winGal = s; sound("page"); buzz(s, 0.3, 20); }
        else if (ui.winGal === s) {
          if (dir === "left") { doAction("gprev"); sound("tap"); } else if (dir === "right") { doAction("gnext"); sound("tap"); } else if (dir === "down") { showTab("track"); sound("page"); }
        }
      }
    }
    // dito indice: poke sui pannelli (il menu di una zona)
    for (const s of SRC) {
      if (!s.active || s.kind !== "hand" || !s.tip) continue;
      for (const p of activePanels()) {
        p.mesh.updateMatrixWorld(true); _l.copy(s.tip); p.mesh.worldToLocal(_l);
        const r = poke.update(s.i + p.name, { x: _l.x * p.mesh.scale.x, y: _l.y * p.mesh.scale.y, z: _l.z }, s.pinch, p.layout, 1);
        if (r.hover) p.hover = r.hover;
        if (r.press) pressPanel(p, r.press);
      }
    }
    for (const v of zoneViews.values()) v.update(hoverHandle);
    if (built && built.knob) built.knob.scale.setScalar(SRC.some((s) => s.active && (s.eng === "stage" || (!s.eng && nearKnob(s.pos)))) ? 1.3 : 1);
    // pista: presa con una o due mani (GrabController)
    for (let k = 0; k < SRC.length; k++) { stageSrc[k].active = SRC[k].active; stageSrc[k].pinching = SRC[k].eng === "stage"; }
    grab.update(stageSrc, dt, pickStage);
    for (let k = 0; k < SRC.length; k++) { panelSrc[k].active = SRC[k].active; panelSrc[k].pinching = SRC[k].eng === "panel"; }
    panelGrab.update(panelSrc, dt, pickPanel);
    win.setBarHot(nearBar);
    drawBeams(dt);
  }
  // kit/xr: sorgenti persistenti (pos e quat sono quelli delle sorgenti, copiati dalla presa), nessuna allocazione per fotogramma
  const grab = new GrabController(THREE, {});
  const grabSrc = (p) => SRC.map((s) => ({ id: p + s.i, active: false, pinching: false, pos: s.pos, quat: s.quat }));
  const stageSrc = grabSrc("s"), pickStage = () => stage;
  const panelGrab = new GrabController(THREE, {}), panelSrc = grabSrc("p"), pickPanel = () => win.group;

  // ---------- colpo (impulso) ----------
  const shock = new THREE.Mesh(new THREE.ConeBufferGeometry(1, 1, 24, 1, true), mat("force", { transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  shock.visible = false; scene.add(shock);
  const SHOCK_MS = 280;
  function showShock(oW, dW, hit, now) {
    const d = dW.clone().normalize();
    shock.userData = { o: oW.clone(), d: d, t0: now, hit: hit };
    shock.material = mat(hit ? "force" : "muted", { transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    shock.visible = true;
  }
  function animShock(now) {
    if (!shock.visible) return;
    const u = shock.userData, k = (now - u.t0) / SHOCK_MS;
    if (k >= 1) { shock.visible = false; return; }
    const L = 0.15 + k * 0.6, r = Math.tan(P.BLAST.cone * Math.PI / 180) * L;
    shock.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), u.d);         // la punta del cono è sulla mano
    shock.position.copy(u.o).addScaledVector(u.d, L / 2); shock.scale.set(r, L, r);
    shock.material.opacity = 0.45 * (1 - k);
  }
  let kickVis = null; // { J, vBefore, until }
  // o, d: origine e direzione nel mondo
  function doBlast(s, oW, dW, now) {
    if (!track.maxBlasts) { say(t("ev.noBlast")); return; }
    if (now - (s.blastT || 0) < P.BLAST.cooldown * 1000) return;
    s.blastT = now;
    const o = toStage(oW), d = toStageDir(dW, 1), hit = P.blastHits(o, d, run.ball.p);
    showShock(oW, dW, hit, now);
    if (!hit) { say(t("ev.miss"), 900); buzz(s, 0.2, 30); return; }
    if (run.blast(d)) buzz(s, 1, 90);
  }
  // schermo: colpo dalla posizione del puntatore verso la palla (nessun cono)
  function deskBlast() {
    if (!track.maxBlasts) { say(t("ev.noBlast")); return; }
    const p = bandToPointer(); if (!p) return;
    const d = V.sub(run.ball.p, p); if (V.len(d) < 1e-3) return;
    showShock(toWorld(p), toWorld(run.ball.p).sub(toWorld(p)), true, performance.now());
    run.blast(d);
  }
  function toStageDir(dw, len) { const a = toStage(new THREE.Vector3(0, 0, 0)), b = toStage(dw.clone()); return V.mul(V.norm(V.sub(b, a)), len); }

  // posizioni dei pannelli nel visore
  function placeXrPanels(now) {
    const head = camera.getWorldPosition(new THREE.Vector3()), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    if (win.group.visible && win.tab === "tracks") {
      // la pista scelta nella scheda Piste, in piccolo sopra la finestra
      const g = win.group; buildMini(ui.galleryIdx); miniPivot.visible = true;
      miniPivot.position.copy(g.position).add(_v.set(0, 1, 0).applyQuaternion(g.quaternion).multiplyScalar(g.scale.y * win.PMH / 2 + 0.1)); miniPivot.rotation.y = now / 3000;
    } else miniPivot.visible = false;
    if (ui.zoneMenu && zoneViews.get(ui.zoneMenu)) {
      const c = toWorld(zoneViews.get(ui.zoneMenu).center()), toHead = head.clone().sub(c).normalize();
      zoneP.mesh.position.copy(c).addScaledVector(toHead, 0.35); zoneP.mesh.lookAt(head); zoneP.mesh.visible = true;
    } else zoneP.mesh.visible = false;
    if (monP) { monP.mesh.visible = true; monP.mesh.position.copy(head).addScaledVector(fwd, 0.9).add(_v.set(0, 0.35, 0)); monP.mesh.lookAt(head); }
  }

  // ---------- disegno della scena (ogni fotogramma) ----------
  function updateScene() {
    const b = run.ball;
    ball.position.set(b.p[0], b.p[1], b.p[2]);
    // porte: prossima = accento, passate = verde, altre = inchiostro
    built.gates.forEach((m, i) => { const role = run.passed[i] ? "vel" : (i === run.next && run.state !== "done") ? "accent" : "ink"; m.userData.ring.forEach((r) => (r.material = mat(role, null, m.userData.lam ? "lambert" : ""))); });
    // frecce
    const v = liveV(), f = liveForces(), moving = run.state !== "ready" || band;
    const show = (key, on, origin, vec, k) => (on ? ar[key].set(origin, vec, k) : ar[key].hide());
    show("v", opt.vec.v && moving, b.p, v, K.v);
    show("a", opt.vec.a, b.p, f.a, K.a);
    show("F", opt.vec.F && !opt.each, b.p, f.net, K.F);
    show("Fz", opt.vec.F && opt.each, b.p, f.zone, K.F);
    show("Fb", opt.vec.F && opt.each, b.p, f.band, K.F);
    show("W", opt.vec.F && opt.each, b.p, f.weight, K.F);
    show("Fk", opt.vec.F && opt.each, b.p, f.kick || [0, 0, 0], K.F);
    const kv = kickVis && performance.now() < kickVis.until;
    show("J", kv, b.p, kv ? kickVis.J : [0, 0, 0], K_J);
    show("vb", kv && opt.vec.v, b.p, kv ? kickVis.vBefore : [0, 0, 0], K.v);
    lab.J.sp.visible = !!kv; if (kv && ar.J.tip) lab.J.sp.position.set(ar.J.tip[0], ar.J.tip[1] + 0.035, ar.J.tip[2]);
    const sp = P.splitA(f.a, v);
    show("apar", opt.split && opt.vec.a, b.p, sp.par, K.a);
    show("aperp", opt.split && opt.vec.a, b.p, sp.perp, K.a);
    for (const k of ["v", "a", "F"]) {
      const a = k === "F" && opt.each ? null : ar[k];
      lab[k].sp.visible = !!(a && a.g.visible);
      if (lab[k].sp.visible) lab[k].sp.position.set(a.tip[0], a.tip[1] + 0.035, a.tip[2]);
    }
    drawBand();
    // previsione: palla in mano (velocità stimata) o in volo, senza elastico
    if (predictOn() && (run.state === "held" || run.state === "flying" || run.state === "free")) {
      const pts = P.predict(b.p, v, b.m, { zones: allZones(), g: gNow() }, 3, 0.04, (p) => !TR.inVolume(p));
      setLineFast(predLine, pts);
    } else predLine.visible = false;
  }
  function sampleStrobe(dtSim) {
    if (!opt.strobe || !["flying", "free", "done", "failed"].includes(run.state)) return;
    strobeT += dtSim;
    if (strobeT >= 0.1) { strobeT -= 0.1; const m = strobe[strobeN % strobe.length]; m.position.set(run.ball.p[0], run.ball.p[1], run.ball.p[2]); m.visible = true; strobeN++; }
  }

  // ---------- fisica: passo fisso, rallentatore ----------
  let accT = 0;
  function physics(dt) {
    run.ball.m = mNow();
    accT += dt * opt.slow;
    let n = Math.floor(accT / P.DT); accT -= n * P.DT; n = Math.min(n, 60);
    const e = env();
    for (let i = 0; i < n; i++) { run.advance(e, 1); sampleStrobe(P.DT); }
    handleEvents();
    if (run.state === "lost" && ui.lostAt && performance.now() - ui.lostAt > 1000) retry();
    if (["free", "done", "failed"].includes(run.state) && !TR.inVolume(run.ball.p)) retry();
  }

  // ---------- schermo: camera orbitale e trascinamenti ----------
  const orbit = { target: new THREE.Vector3(-0.15, 1.2, -1.5), r: 2.3, th: 0.5, ph: 1.2 };
  function placeCamera() {
    const o = orbit;
    camera.position.set(o.target.x + o.r * Math.sin(o.ph) * Math.sin(o.th), o.target.y + o.r * Math.cos(o.ph), o.target.z + o.r * Math.sin(o.ph) * Math.cos(o.th));
    camera.lookAt(o.target);
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let mouse = null; // { mode: 'orbit'|'ball'|'drag', plane, ... }
  let lastPointer = null;
  function setNdc(e) { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
  function planePoint(planeW) { const p = new THREE.Vector3(); return ray.ray.intersectPlane(planeW, p) ? p : null; }
  function camPlaneAt(w) { const n = camera.getWorldDirection(new THREE.Vector3()); return new THREE.Plane().setFromNormalAndCoplanarPoint(n, w); }
  // piano di trascinamento: orizzontale (avanti/indietro, destra/sinistra); con Maiusc verticale, rivolto alla camera
  function dragPlaneAt(w, e) { if (e.shiftKey) { const n = camera.getWorldDirection(new THREE.Vector3()); n.y = 0; if (n.lengthSq() < 1e-6) n.set(0, 0, -1); return new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), w); } return new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), w); }
  const desk = { est: new Input.ThrowEstimator(), kind: "controller" };
  const cv = renderer.domElement;
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    if (renderer.xr.isPresenting) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* puntatore sintetico */ }
    updateScene(); zoneViews.forEach((v) => v.update(null)); scene.updateMatrixWorld(true); // mesh allineate alla fisica prima del raggio
    setNdc(e);
    if (e.button === 0) {
      const handles = []; zoneViews.forEach((v) => v.handles().forEach((h) => handles.push(h)));
      const hits = ray.intersectObjects([ball].concat(handles), true);
      if (hits.length) {
        let o = hits[0].object; while (o && o !== ball && !o.userData.handle) o = o.parent;
        if (o === ball) { mouse = { mode: "ball", plane: dragPlaneAt(toWorld(run.ball.p), e) }; run.grab(); held = { s: desk, est: desk.est, kind: "controller" }; desk.est.clear(); clearBand(); return; }
        if (o && o.userData.handle) { const hv = o.userData.handle; mouse = { mode: "drag", view: hv.view, kind: hv.kind, plane: dragPlaneAt(toWorld(handlePos(hv.view, hv.kind)), e) }; selZone = hv.view.z; syncDom(); return; }
      }
      const boxes = []; zoneViews.forEach((v) => { if (!v.z.locked) boxes.push(v.box); });
      const bh = ray.intersectObjects(boxes, false);
      if (bh.length) { const v = [...zoneViews.values()].find((q) => q.box === bh[0].object); selZone = v.z; syncDom(); }
    }
    mouse = { mode: "orbit", x: e.clientX, y: e.clientY };
  });
  cv.addEventListener("pointermove", (e) => {
    lastPointer = e;
    if (!mouse) return;
    setNdc(e);
    if (mouse.mode === "orbit") { orbit.th -= (e.clientX - mouse.x) * 0.006; orbit.ph = clamp(orbit.ph - (e.clientY - mouse.y) * 0.006, 0.15, 2.9); mouse.x = e.clientX; mouse.y = e.clientY; placeCamera(); }
    else {
      if (mouse.shift !== e.shiftKey && mouse.mode) { mouse.shift = e.shiftKey; const cur = mouse.mode === "ball" ? run.ball.p : handlePos(mouse.view, mouse.kind); mouse.plane = dragPlaneAt(toWorld(cur), e); }
      const w = planePoint(mouse.plane); if (!w) return; const p = toStage(w); if (mouse.mode === "ball") { run.hold(p); desk.est.push(performance.now(), p); } else dragHandle(mouse.view, mouse.kind, p); }
  });
  const endMouse = () => {
    if (mouse && mouse.mode === "ball" && held) { const v = desk.est.velocity(performance.now(), "controller"); held = null; run.ball.m = mNow(); run.release(v); strobeClear(); }
    mouse = null;
  };
  cv.addEventListener("pointerup", endMouse); cv.addEventListener("pointercancel", endMouse);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); orbit.r = clamp(orbit.r * Math.exp(e.deltaY * 0.001), 0.8, 8); placeCamera(); }, { passive: false });
  // Spazio: elastico verso il puntatore (piano per la palla rivolto alla camera)
  let spaceDown = false;
  function bandToPointer() {
    if (!lastPointer) return null;
    setNdc(lastPointer); const w = planePoint(camPlaneAt(toWorld(run.ball.p)));
    return w ? toStage(w) : null;
  }
  addEventListener("keydown", (e) => {
    if (renderer.xr.isPresenting || (e.target.closest && e.target.closest("input, textarea, dialog"))) return;
    if (e.code === "Space") { e.preventDefault(); if (!spaceDown) { spaceDown = true; const p = bandToPointer(); if (p) attachBand(desk, p); } }
    else if (e.key === "r" || e.key === "R") retry();
    else if (e.key === "f" || e.key === "F") addZone();
    else if (e.key === "b" || e.key === "B") deskBlast();
    else if ((e.key === "Delete" || e.key === "Backspace") && selZone && !selZone.locked) deleteZone(selZone);
  });
  addEventListener("keyup", (e) => { if (e.code === "Space") { spaceDown = false; if (band && band.src === desk) clearBand(); } });

  function resize() { const w = view.clientWidth, h = view.clientHeight; if (!w || !h || renderer.xr.isPresenting) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(view);

  // ---------- pagina: elenco piste, opzioni su canvas, pulsanti ----------
  const optcv = $("optcv");
  function drawOptCanvas() {
    const L = X.buildOptions({ t, lang: lang(), opt, sandbox: !!track.sandbox, xr: null, scale: stage.scale.x, more: ui.more, zones: userZones.length });
    optcv.width = L.W; optcv.height = L.H; optcv._layout = L;
    X.draw(optcv.getContext("2d"), L, null, null, C);
  }
  optcv.addEventListener("click", (e) => {
    const L = optcv._layout; if (!L) return;
    const r = optcv.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * L.W, py = (e.clientY - r.top) / r.height * L.H;
    const it = X.hit(L, (px - L.W / 2) * L.MPP, (L.H / 2 - py) * L.MPP, ["btn"]);
    if (it && !it.off && it.id !== "close") doAction(it.id);
  });
  function syncDom() {
    const list = $("trackList");
    list.innerHTML = "";
    TR.TRACKS.forEach((tr, i) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "btn" + (i === trackIdx ? " on" : "");
      b.setAttribute("aria-pressed", String(i === trackIdx));
      const m = TR.medalFor(tr, best[tr.id]);
      b.innerHTML = `<span>${tr.sandbox ? "" : tr.n + " · "}${tr.name[lang()] || tr.name.en}</span><span class="med">${["", "🥉", "🥈", "🥇"][m]}</span>`;
      b.title = tr.idea[lang()] || tr.idea.en;
      b.onclick = () => loadTrack(i);
      list.append(b);
    });
    // barra: solo i pulsanti che servono su questa pista
    $("zoneBtn").hidden = track.maxZones === 0;
    $("zoneBtn").disabled = userZones.length >= track.maxZones;
    $("delZoneBtn").hidden = !selZone || selZone.locked;
    drawOptCanvas();
    syncHint();
  }
  // suggerimento sotto la scena: una cosa sola, quella che serve adesso (i comandi della vista stanno nelle informazioni)
  const hintEl = $("hint");
  function syncHint() {
    const idle = run.state === "ready" || run.state === "held";
    const key = !idle ? "" : track.band ? "hint.band" : track.maxBlasts && !track.sandbox ? "hint.blast" : userZones.length ? "hint.tip" : track.maxZones ? "hint.zone" : track.g ? "hint.shift" : "hint.throw";
    const s = key ? t(key) : "";
    if (hintEl.textContent !== s) hintEl.textContent = s;
  }
  $("retryBtn").onclick = () => retry();
  $("zoneBtn").onclick = () => addZone();
  $("delZoneBtn").onclick = () => selZone && deleteZone(selZone);
  onLang(() => { rebuildVisual(); labels.forEach((l) => l.redraw()); zoneViews.forEach((v) => (v.sig = "")); syncDom(); xr.syncButtons(); });
  onTheme((dark) => { if (!ui.xr) applyPalette(dark ? "dark" : "light"); });

  // ---------- monitor (?monitor=1): tasti e assi grezzi, palmo ----------
  function monitorLayout() {
    const lines = SRC.map((s) => s.kind === "controller" && s.gp ? `${s.handed || s.i}: btn [${(s.gp.buttons || []).map((b, i) => (b.pressed ? i : "")).filter((x) => x !== "").join(",")}] axes ${(s.axes || []).map((a) => a.toFixed(1)).join(" ")}`
      : s.kind === "hand" ? `${s.handed || s.i}: hand pinch=${s.pinch} fist=${s.fist} palm y=${s.palmN ? s.palmN[1].toFixed(2) : "-"}` : `${s.i}: —`);
    const items = lines.map((l, i) => ({ id: "m" + i, kind: "text", x: 20, y: 20 + i * 40, w: 760, h: 36, label: l, small: true }));
    return { W: 800, H: 110, MPP: 0.0006, frame: 0, items: items };
  }

  // ---------- ciclo ----------
  const failed = {};
  function safe(name, fn) { try { return fn(); } catch (err) { if (!failed[name]) { failed[name] = true; console.error("Error in " + name + ":", err); note.textContent = "Error in " + name + ": " + err.message; } return null; } }
  let tPrev = performance.now(), frameN = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now; frameN++;
    const presenting = renderer.xr.isPresenting;
    panels.forEach((p) => (p.hover = null));
    if (presenting) {
      scene.updateMatrixWorld(true);
      safe("input", () => xrInput(now, dt));
      safe("panels", () => placeXrPanels(now));
    } else {
      for (const v of zoneViews.values()) v.update(null);
      if (spaceDown && band && band.src === desk) { const p = bandToPointer(); if (p) band.anchor = p; }
    }
    if (!xr.spectating) safe("physics", () => physics(dt));
    safe("scene", updateScene);
    animShock(now);
    safe("hud", () => {
      hudP.mesh.visible = false;
      // nel visore il quadro è la finestra del kit (la sua firma la ridisegna solo quando cambia); il canvas del quadro serve alla pagina
      if (presenting) win.frame(now, frameN);
      else {
      const hs = hudState(), sig0 = hudP.sig;
      hudP.render(X.buildHud(hs), JSON.stringify([hs.msg, X.num(hs.run.time, 2, "en"), hs.run.next, hs.v.toFixed(2), hs.a.toFixed(2), hs.F.toFixed(2), hs.best, hs.mass, hs.g, lang(), hs.blasts && hs.blasts.left, track.id, opt.vec]));
      if (!presenting && hudP.sig !== sig0) { const hc = $("hudcv"); if (hc.width !== hudP.cv.width || hc.height !== hudP.cv.height) { hc.width = hudP.cv.width; hc.height = hudP.cv.height; } const c2 = hc.getContext("2d"); c2.clearRect(0, 0, hc.width, hc.height); c2.drawImage(hudP.cv, 0, 0); }
      }
      if (ui.zoneMenu) zoneP.render(X.buildZoneMenu({ t, lang: lang(), F: V.len(ui.zoneMenu.F), snap: opt.snap, canAdd: userZones.length < track.maxZones }), V.len(ui.zoneMenu.F).toFixed(2) + opt.snap + lang() + userZones.length);
      if (monP && frameN % 6 === 0) monP.render(monitorLayout(), String(frameN));
    });
    if (!presenting && frameN % 15 === 0) { $("delZoneBtn").hidden = !selZone || selZone.locked; syncHint(); }
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  placeCamera(); resize();
  applyPalette(isDark() ? "dark" : "light");
  loadTrack(trackIdx);
  window.__app = { xr, menu, THREE, scene, camera, renderer, stage, ball, get run() { return run; }, get track() { return track; }, get userZones() { return userZones; }, zoneViews, opt, ui, SRC, best,
    win, placeWindow, loadTrack, retry, addZone, deleteZone, dragHandle, handlePos, doAction, attachBand, clearBand, get band() { return band; }, xrInput, rayPanel, panels, grab, env, physics, applyPalette, readSources, ctrls, grips, hands, updateScene, placeXrPanels };
}
