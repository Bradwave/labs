// Orbit Lab XR · app.js
// Scena Three.js (vista dall'esterno e vista dalla nave), finestra flottante, pagina e interazione da schermo.
// Gli ingressi XR (mani e controller), la sessione, il menu del palmo con l'elenco dei laboratori XR, il posto della
// finestra e l'ordine di un fotogramma vengono da ../../kit/xr/app.js; la finestra da ../../kit/xr/window.js.
// La fisica sta in core.js / sim.js (pure, testate in Node), il quadro strumenti in hud.js.
// Sistema di riferimento: il gruppo `world` è in coordinate matematiche (x, y = piano dell'orbita, z = normale),
// raggio del pianeta = 1.
//   - Vista "planet" (dall'esterno): `frameRoot` (afferrabile, la "base" del kit) mette il mondo davanti a chi guarda,
//     FRAME_SCALE metri per unità.
//   - Vista "ship" (dalla cabina): la matrice di `frameRoot` è calcolata a ogni fotogramma perché la nave stia ferma
//     all'altezza degli occhi di chi guarda (`cabinRoot`), "su" = verticale locale, "avanti" = verso del moto; il
//     pianeta e le stelle ruotano attorno. SHIP_SCALE metri per unità.
/* global THREE, OrbitCore, OrbitSim, Hud */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { rendererOptions } from "../../kit/xr/renderer.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const { CORE, shipFrame, dirToShipLocal, dashPolyline } = OrbitCore;
  const { Sim, MISSIONS, PLANETS, typeKey } = OrbitSim;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- palette: token di Orbit Lab (apps.json), colori fisici del kit, colori dei tipi di orbita ----------
  // card = surface (la finestra del kit legge card, ink, bg, muted, accent, onaccent, tile2)
  const PAL = {
    light: { bg: "#6554D4", card: "#F5F4FF", surface: "#F5F4FF", ink: "#14123A", muted: "#55528A", accent: "#E8601C", onaccent: "#FFFFFF", tile2: "#FFD23F",
      kin: "#C27400", pot: "#1592B8", tot: "#14123A", vel: "#0F9A63", grav: "#2350D8", thr: "#B42BA0", net: "#14123A",
      "c-circle": "#0F9A63", "c-ellipse": "#2350D8", "c-parab": "#9A6A00", "c-hyper": "#B42BA0", "c-crash": "#E2412A", planet: "#BFE6F6", planet2: "#7DC4E4", space: "#F5F4FF", ship: "#FFD23F" },
    dark: { bg: "#0E0C2A", card: "#1B1940", surface: "#1B1940", ink: "#ECEBFF", muted: "#A6A3D6", accent: "#FF9A55", onaccent: "#0E0C2A", tile2: "#E9B92A",
      kin: "#FFC15A", pot: "#6FD3F0", tot: "#ECEBFF", vel: "#3DDC97", grav: "#86A6FF", thr: "#F27ADF", net: "#ECEBFF",
      "c-circle": "#3DDC97", "c-ellipse": "#86A6FF", "c-parab": "#E2B24A", "c-hyper": "#F27ADF", "c-crash": "#FF7C60", planet: "#1E4A7C", planet2: "#2E6AA8", space: "#0B0A22", ship: "#E9B92A" },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];
  const winPal = { C, name: palName };

  // ---------- numeri e testi ----------
  const num = (v, d) => (!isFinite(v) ? "∞" : fmtNum(Math.abs(v) < 5e-4 && d >= 3 ? 0 : v, d));
  function typeName(I) { const k = typeKey(I), s = t(k.k); return k.crash ? t("ty.crash", { x: s }) : s; }
  function nearText(Io) {
    const a = Io.crash ? t("ro.ground") : t("ro.above", { x: num(Io.rp - 1, 2) });
    const b = Io.ra === Infinity ? t("ro.escapes") : t("ro.above", { x: num(Io.ra - 1, 2) });
    return t("x.near", { a, b });
  }
  const HL = { t, num, type: typeName }; // per hud.js
  const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16, 32];
  const spdText = (v) => (v === 0.25 ? "¼×" : v === 0.5 ? "½×" : v + "×");

  // ---------- simulazione e stato dell'interfaccia ----------
  const sim = new Sim();
  const S = sim.S;
  const ui = { view: "planet", xr: null, msg: "", msgUntil: 0 };
  let xr = null; // kit/xr/app.js (dopo la finestra)
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);

  // ---------- THREE ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60000);
  camera.position.set(0, 1.25, 0.1);
  scene.add(camera);

  const FRAME_SCALE = 0.16, SHIP_SCALE = 300, HOME = new THREE.Vector3(0, 1.3, -0.9);
  // dove sta chi guarda (sul pavimento) nella vista dalla nave: lo aggiorna place() all'entrata e con "Centra"
  const anchor = { x: 0, z: 0, th: 0, hy: 1.35 };
  const mats = {};
  function mat(role, kind, extra) { // materiale condiviso per ruolo di colore (e lato/trasparenza); applyPalette lo aggiorna
    const key = role + "|" + (kind || "") + "|" + (extra ? Object.keys(extra).map((k) => k + "=" + extra[k]).join(",") : "");
    if (!mats[key]) {
      const M = kind === "lambert" ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial;
      mats[key] = Object.assign(new M({ color: C[role] || role }), extra || {});
      mats[key].userData.role = role;
    }
    return mats[key];
  }

  const frameRoot = new THREE.Group();
  scene.add(frameRoot);
  frameRoot.position.copy(HOME);
  frameRoot.scale.setScalar(FRAME_SCALE);
  frameRoot.userData.grab = { scalable: true, min: 0.04, max: 0.5 };
  const world = new THREE.Group();
  frameRoot.add(world);
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(4, 3, 6);
  world.add(sun, sun.target);
  scene.add(new THREE.AmbientLight(0xffffff, 0.75));

  function outlined(geo, role, scale) { // forma con contorno d'inchiostro (guscio rovesciato)
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat(role)));
    const o = new THREE.Mesh(geo, mat("ink", "", { side: THREE.BackSide }));
    o.scale.setScalar(scale || 1.14);
    g.add(o);
    return g;
  }

  // pianeta: texture equirettangolare con macchie e tacche ogni 15° sull'equatore (che giace nel piano dell'orbita)
  const planetTex = (function () {
    const cv = document.createElement("canvas");
    cv.width = 1024; cv.height = 512;
    const tex = new THREE.CanvasTexture(cv);
    function redraw() {
      const c = cv.getContext("2d");
      c.fillStyle = C.planet; c.fillRect(0, 0, 1024, 512);
      c.fillStyle = C.planet2;
      for (const [a, w, lat, h] of [[20, 26, 0, 70], [150, 34, 20, 60], [215, 20, -10, 50], [300, 30, 5, 80], [80, 18, -30, 40], [250, 24, 35, 40]]) {
        c.beginPath(); c.ellipse((a / 360) * 1024, 256 - (lat / 90) * 256, (w / 360) * 1024, h / 2, 0, 0, Math.PI * 2); c.fill();
      }
      c.strokeStyle = C.ink; c.globalAlpha = 0.55; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, 256); c.lineTo(1024, 256); c.stroke();
      for (let a = 0; a < 360; a += 15) { const x = (a / 360) * 1024, l = a % 90 === 0 ? 40 : 18; c.beginPath(); c.moveTo(x, 256 - l); c.lineTo(x, 256 + l); c.stroke(); }
      c.globalAlpha = 1; tex.needsUpdate = true;
    }
    return { tex, redraw };
  })();
  planetTex.redraw();
  const planet = new THREE.Mesh(new THREE.SphereBufferGeometry(1, 64, 32), new THREE.MeshLambertMaterial({ map: planetTex.tex }));
  planet.rotation.x = Math.PI / 2; // poli lungo z: l'equatore è nel piano (x, y)
  // il contorno del pianeta ha un materiale suo: diventa tile2 quando una mano lo può afferrare
  const outlineMat = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });
  const planetOutline = new THREE.Mesh(new THREE.SphereBufferGeometry(1.012, 32, 16), outlineMat);
  const equator = new THREE.Mesh(new THREE.TorusBufferGeometry(1.004, 0.006, 6, 120), mat("ink"));
  world.add(planet, planetOutline, equator);
  let nearPlanet = false;

  // torre: due gambe e una piattaforma, solo un'impalcatura (la nave ignora le collisioni)
  const tower = new THREE.Group();
  world.add(tower);
  const legGeo = new THREE.BoxBufferGeometry(0.008, 1, 0.008);
  const legs = [-0.03, 0.03].map((x) => { const m = new THREE.Mesh(legGeo, mat("ink")); m.position.x = x; tower.add(m); return m; });
  const deck = new THREE.Mesh(new THREE.BoxBufferGeometry(0.14, 0.012, 0.06), mat("ink"));
  tower.add(deck);
  function updateTower() { tower.position.set(0, 1, 0); legs.forEach((l) => { l.scale.y = Math.max(S.h, 0.001); l.position.y = S.h / 2; l.visible = S.h > 0.001; }); deck.position.y = S.h; }

  // griglia in unità di R (cerchi nel piano dell'orbita)
  const grid = new THREE.Group();
  world.add(grid);
  for (let r = 2; r <= 6; r++) grid.add(new THREE.Mesh(new THREE.TorusBufferGeometry(r, 0.0035, 4, 120), mat("muted", "", { transparent: true, opacity: 0.55 })));

  // nastri: polilinee con spessore fisso, visibili da ogni lato (un nastro nel piano e uno perpendicolare)
  function Ribbon(cap, material) {
    this.cap = cap; this.pos = new Float32Array(cap * 36);
    const geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(this.pos, 3);
    at.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", at); geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, material); this.mesh.frustumCulled = false; this.geo = geo;
  }
  Ribbon.prototype.set = function (polys, w) {
    const P = this.pos, hw = w / 2;
    let n = 0, o = 0;
    const v = (x, y, z) => { P[o++] = x; P[o++] = y; P[o++] = z; };
    for (const poly of polys) for (let i = 1; i < poly.length && n < this.cap; i++) {
      const a = poly[i - 1], b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 1e-9) continue;
      const nx = (-dy / L) * hw, ny = (dx / L) * hw;
      v(a[0] + nx, a[1] + ny, 0); v(a[0] - nx, a[1] - ny, 0); v(b[0] + nx, b[1] + ny, 0); v(a[0] - nx, a[1] - ny, 0); v(b[0] - nx, b[1] - ny, 0); v(b[0] + nx, b[1] + ny, 0);
      v(a[0], a[1], hw); v(a[0], a[1], -hw); v(b[0], b[1], hw); v(a[0], a[1], -hw); v(b[0], b[1], -hw); v(b[0], b[1], hw);
      n++;
    }
    this.markRange(0, n); this.geo.setDrawRange(0, n * 12);
  };
  // caricamento parziale: alla GPU va solo la parte del buffer scritta (non i 5000 segmenti di capacità);
  // l'intervallo si accumula finché il renderer non carica (prima di onBeforeRender, che lo azzera)
  Ribbon.prototype.markRange = function (lo, hi) {
    if (this.lo === undefined) { this.lo = Infinity; this.hi = -1; this.mesh.onBeforeRender = () => { this.lo = Infinity; this.hi = -1; }; }
    if (hi <= lo) return;
    this.lo = Math.min(this.lo, lo); this.hi = Math.max(this.hi, hi);
    const at = this.geo.attributes.position;
    at.updateRange.offset = this.lo * 36; at.updateRange.count = (this.hi - this.lo) * 36; at.needsUpdate = true;
  };
  // una sola polilinea, riscritta dal segmento `from` in poi (i precedenti restano come sono): per la scia che cresce
  Ribbon.prototype.setPoly = function (poly, from, w) {
    const P = this.pos, hw = w / 2, n = Math.min(poly.length - 1, this.cap);
    from = Math.max(0, Math.min(from, n));
    let o = from * 36;
    const v = (x, y, z) => { P[o++] = x; P[o++] = y; P[o++] = z; };
    for (let i = from + 1; i <= n; i++) {
      const a = poly[i - 1], b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      const nx = L < 1e-9 ? 0 : (-dy / L) * hw, ny = L < 1e-9 ? 0 : (dx / L) * hw, h = L < 1e-9 ? 0 : hw; // segmento nullo: triangoli degeneri
      v(a[0] + nx, a[1] + ny, 0); v(a[0] - nx, a[1] - ny, 0); v(b[0] + nx, b[1] + ny, 0); v(a[0] - nx, a[1] - ny, 0); v(b[0] - nx, b[1] - ny, 0); v(b[0] + nx, b[1] + ny, 0);
      v(a[0], a[1], h); v(a[0], a[1], -h); v(b[0], b[1], h); v(a[0], a[1], -h); v(b[0], b[1], -h); v(b[0], b[1], h);
    }
    this.markRange(from, n); this.geo.setDrawRange(0, n * 12);
  };
  const orbitMat = new THREE.MeshBasicMaterial({ color: C["c-ellipse"], side: THREE.DoubleSide });
  const orbitRib = new Ribbon(5000, orbitMat);
  const trailRib = new Ribbon(3200, mat("ink", "", { side: THREE.DoubleSide }));
  const ghostRibs = Array.from({ length: 8 }, () => new Ribbon(500, mat("muted", "", { side: THREE.DoubleSide, transparent: true, opacity: 0.5 })));
  world.add(orbitRib.mesh, trailRib.mesh);
  ghostRibs.forEach((r) => world.add(r.mesh));
  const RW = 0.012;

  // marcatori: perigeo (pieno), apogeo (vuoto), impatto (croce)
  const sph = new THREE.SphereBufferGeometry(1, 16, 12);
  const periM = outlined(sph, "ink", 1.0), apoM = outlined(sph, "surface", 1.25);
  periM.scale.setScalar(0.035); apoM.scale.setScalar(0.035);
  const crossG = (role) => { const g = new THREE.Group(), b = new THREE.BoxBufferGeometry(0.11, 0.016, 0.016); [Math.PI / 4, -Math.PI / 4].forEach((a) => { const m = new THREE.Mesh(b, mat(role)); m.rotation.z = a; g.add(m); }); return g; };
  const impactM = crossG("c-crash"), crashM = crossG("c-crash");
  crashM.scale.setScalar(1.4);
  world.add(periM, apoM, impactM, crashM);

  // strobo di Keplero
  const strobes = Array.from({ length: 80 }, () => { const m = outlined(sph, "ship", 1.2); m.scale.setScalar(0.03); m.visible = false; world.add(m); return m; });

  // nave (vista dall'esterno): cono con ali e fiamma
  const shipG = new THREE.Group();
  world.add(shipG);
  const coneGeo = new THREE.ConeBufferGeometry(0.035, 0.11, 14);
  coneGeo.rotateZ(-Math.PI / 2);
  shipG.add(outlined(coneGeo, "ship", 1.15));
  const wing = new THREE.Mesh(new THREE.BoxBufferGeometry(0.035, 0.1, 0.008), mat("ship")); wing.position.x = -0.03; shipG.add(wing);
  const wing2 = new THREE.Mesh(new THREE.BoxBufferGeometry(0.035, 0.008, 0.1), mat("ship")); wing2.position.x = -0.03; shipG.add(wing2);
  const flameGeo = new THREE.ConeBufferGeometry(0.025, 0.1, 10);
  flameGeo.rotateZ(Math.PI / 2); flameGeo.translate(-0.1, 0, 0);
  const flame = new THREE.Mesh(flameGeo, mat("accent"));
  flame.visible = false;
  shipG.add(flame); // la fiamma sta dietro alla spinta (sistema locale della nave)

  // frecce dei vettori
  function Arrow(role) {
    this.g = new THREE.Group();
    const m = mat(role);
    this.shaft = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.009, 0.009, 1, 8), m);
    this.head = new THREE.Mesh(new THREE.ConeBufferGeometry(0.028, 0.075, 12), m);
    this.g.add(this.shaft, this.head); this.g.visible = false; world.add(this.g);
  }
  Arrow.prototype.set = function (x, y, dx, dy, len) {
    const L = Math.hypot(dx, dy);
    if (L < 1e-9 || len < 0.02) { this.g.visible = false; return; }
    const hl = Math.min(0.075, len * 0.5);
    this.g.visible = true; this.g.position.set(x, y, 0); this.g.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    this.shaft.scale.y = Math.max(0.001, len - hl); this.shaft.position.y = (len - hl) / 2; this.head.scale.y = hl / 0.075; this.head.position.y = len - hl / 2;
  };
  const arrows = { vel: new Arrow("vel"), grav: new Arrow("grav"), thr: new Arrow("thr"), net: new Arrow("net") };

  // stelle (sfera attorno al mondo; ruotano con il riferimento inerziale)
  const starsGeo = new THREE.BufferGeometry(), sp = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) { const a = Math.random() * 6.2832, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z); sp.set([Math.cos(a) * r * 120, Math.sin(a) * r * 120, z * 120], i * 3); }
  starsGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false }));
  stars.frustumCulled = false;
  world.add(stars);

  // ---------- cabina (vista dalla nave): ferma attorno a chi guarda (cabinRoot, sul pavimento) ----------
  const cabinRoot = new THREE.Group();
  scene.add(cabinRoot);
  const cabin = new THREE.Group();
  cabinRoot.add(cabin);
  [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].forEach((p) => { const m = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.025, 0.025, 2.3, 8), mat("ink")); m.position.set(p[0], 1.15, p[1]); cabin.add(m); });
  const rim = new THREE.Mesh(new THREE.TorusBufferGeometry(1.27, 0.03, 6, 48), mat("accent"));
  rim.rotation.x = Math.PI / 2; rim.position.y = 2.3; cabin.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleBufferGeometry(1.25, 48), mat("surface", "", { transparent: true, opacity: 0.85 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.005; cabin.add(floor);
  const dash = new THREE.Mesh(new THREE.BoxBufferGeometry(1.0, 0.05, 0.42), mat("ink"));
  dash.position.set(0, 0.86, -0.66); dash.rotation.x = -0.45; cabin.add(dash);
  const CAB = [0xff6a3d, 0xffc23d, 0x6e3fe0, 0x0f9a63].map((col, i) => {
    const m = new THREE.Mesh(new THREE.SphereBufferGeometry(0.045 + i * 0.012, 16, 12), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(-0.3 + i * 0.2, 1.3 + (i % 2) * 0.15, -0.5 - (i % 3) * 0.1);
    m.userData.v = new THREE.Vector3((i - 1.5) * 0.015, 0.012, 0.01 * (i % 2 ? 1 : -1));
    cabin.add(m);
    return m;
  });
  const BOX = { x: 0.45, y0: 0.95, y1: 1.75, z0: -0.95, z1: -0.1 };
  function stepCabin(dt, th, Fs) { // gli oggetti in cabina: galleggiano planando, scivolano indietro accendendo il motore
    const tm = Math.hypot(th[0], th[1]);
    let ax = 0, ay = 0, az = 0;
    if (tm > 1e-6) { const d = dirToShipLocal(Fs, th[0] / tm, th[1] / tm), k = Math.min(2, tm * 6); ax = -d[0] * k; ay = -d[1] * k; az = -d[2] * k; }
    for (const m of CAB) {
      const v = m.userData.v;
      v.x += ax * dt; v.y += ay * dt; v.z += az * dt; m.position.addScaledVector(v, dt);
      if (m.position.x < -BOX.x || m.position.x > BOX.x) { v.x *= -0.4; m.position.x = clamp(m.position.x, -BOX.x, BOX.x); }
      if (m.position.y < BOX.y0 || m.position.y > BOX.y1) { v.y *= -0.4; m.position.y = clamp(m.position.y, BOX.y0, BOX.y1); }
      if (m.position.z < BOX.z0 || m.position.z > BOX.z1) { v.z *= -0.4; m.position.z = clamp(m.position.z, BOX.z0, BOX.z1); }
    }
  }
  // marcatori progrado / retrogrado nel cielo (cerchio verde con tacche, croce rossa)
  function markerTex(kind) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const c = cv.getContext("2d");
    c.lineWidth = 9; c.lineCap = "round";
    if (kind === "pro") { c.strokeStyle = PAL.dark.vel; c.beginPath(); c.arc(64, 64, 26, 0, 7); c.moveTo(64, 8); c.lineTo(64, 36); c.moveTo(8, 64); c.lineTo(36, 64); c.moveTo(120, 64); c.lineTo(92, 64); c.stroke(); }
    else { c.strokeStyle = PAL.dark["c-crash"]; c.beginPath(); c.arc(64, 64, 26, 0, 7); c.moveTo(46, 46); c.lineTo(82, 82); c.moveTo(82, 46); c.lineTo(46, 82); c.stroke(); }
    return new THREE.CanvasTexture(cv);
  }
  const navPro = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTex("pro"), depthTest: false, transparent: true }));
  const navRetro = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTex("retro"), depthTest: false, transparent: true }));
  navPro.renderOrder = navRetro.renderOrder = 10;
  cabinRoot.add(navPro, navRetro);

  // ---------- quadro strumenti e camera di bordo nel visore (lo stesso canvas della pagina) ----------
  const HUD = { W: 640, H: 360, MPP: 0.0006 }, hudCanvas = $("hud");
  hudCanvas.width = HUD.W; hudCanvas.height = HUD.H;
  const hudCtx = hudCanvas.getContext("2d"), hudTex = new THREE.CanvasTexture(hudCanvas);
  const hudMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(HUD.W * HUD.MPP, HUD.H * HUD.MPP), new THREE.MeshBasicMaterial({ map: hudTex, side: THREE.DoubleSide, transparent: true }));
  hudMesh.rotation.order = "YXZ";
  hudMesh.visible = false;
  const PIP = { W: 512, H: 336, MPP: 0.0007 }, pipCanvas = $("camcv");
  pipCanvas.width = PIP.W; pipCanvas.height = PIP.H;
  const pipCtx = pipCanvas.getContext("2d"), pipTex = new THREE.CanvasTexture(pipCanvas);
  const pipMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(PIP.W * PIP.MPP, PIP.H * PIP.MPP), new THREE.MeshBasicMaterial({ map: pipTex, side: THREE.DoubleSide }));
  pipMesh.rotation.order = "YXZ";
  pipMesh.visible = false;
  scene.add(pipMesh);
  // posa del quadro nella vista dall'esterno: a destra di chi guarda, specchio della finestra del kit (che sta a sinistra)
  const hudOut = { p: new THREE.Vector3(0.6, 1.1, -0.5), r: new THREE.Euler(-0.35, -0.5, 0, "YXZ") };
  function attachHud() {
    if (ui.view === "ship") { // sulla plancia della cabina
      cabinRoot.add(hudMesh);
      hudMesh.position.set(0, anchor.hy - 0.36, -0.6);
      hudMesh.rotation.set(-0.95, 0, 0);
    } else {
      scene.add(hudMesh);
      hudMesh.position.copy(hudOut.p);
      hudMesh.rotation.copy(hudOut.r);
    }
    pipMesh.position.copy(hudOut.p); pipMesh.position.y += 0.25;
    pipMesh.rotation.copy(hudOut.r);
  }
  attachHud();

  // ---------- vista: dall'esterno o dalla nave ----------
  const outPose = { p: new THREE.Vector3().copy(HOME), q: new THREE.Quaternion(), s: FRAME_SCALE };
  function setView(v) {
    if (v === ui.view) return;
    if (ui.view === "planet") { outPose.p.copy(frameRoot.position); outPose.q.copy(frameRoot.quaternion); outPose.s = frameRoot.scale.x; }
    ui.view = v;
    if (v === "planet") { frameRoot.matrixAutoUpdate = true; frameRoot.position.copy(outPose.p); frameRoot.quaternion.copy(outPose.q); frameRoot.scale.setScalar(outPose.s); frameRoot.updateMatrix(); }
    else frameRoot.matrixAutoUpdate = false;
    if (xr) xr.SRC.forEach((s) => { if (s.eng === "base") s.eng = null; }); // la base non si afferra dalla cabina
    lastSigO = ""; oKey = "";
    attachHud(); syncDom(); updateBackground();
  }
  function toggleView() { setView(ui.view === "ship" ? "planet" : "ship"); }
  const _M = new THREE.Matrix4(), _R = new THREE.Matrix4(), _T = new THREE.Matrix4(), _S = new THREE.Matrix4();
  function placeShipFrame(q, I) {
    const F = shipFrame(q.x, q.y, I.hz);
    _R.set(0, 0, F.det, 0, F.ux, F.uy, 0, 0, -F.fx, -F.fy, 0, 0, 0, 0, 0, 1);
    cabinRoot.updateMatrix();
    _M.copy(cabinRoot.matrix).multiply(_T.makeTranslation(0, anchor.hy, 0)).multiply(_S.makeScale(SHIP_SCALE, SHIP_SCALE, SHIP_SCALE)).multiply(_R).multiply(_T.makeTranslation(-q.x, -q.y, 0));
    frameRoot.matrix.copy(_M); frameRoot.matrixWorldNeedsUpdate = true;
    return F;
  }
  function updateBackground() {
    if (ui.xr === "ar") { scene.background = null; stars.visible = ui.view === "ship"; return; }
    scene.background = new THREE.Color(ui.view === "ship" ? "#030712" : ui.xr || palName === "dark" ? PAL.dark.space : C.space);
    stars.visible = ui.view === "ship" || !!ui.xr || palName === "dark";
  }

  // ---------- palette ----------
  function applyPalette(name) {
    palName = name; C = PAL[name];
    for (const k in mats) { const r = mats[k].userData.role; if (C[r]) mats[k].color.set(C[r]); }
    outlineMat.color.set(nearPlanet ? C.tile2 : C.ink);
    planetTex.redraw(); hudSig = ""; camSig = ""; oKey = ""; lastSigO = "";
    winPal.C = C; winPal.name = name; win.paint();
    updateBackground();
  }

  // ---------- fotogramma: stato fisico -> scena ----------
  let F = null, lastSigO = "";
  let camSig = ""; // ultimo stato disegnato nella camera di bordo (quello del quadro è hudSig)
  let hudSig = "";
  function frameState() {
    const q = sim.viewState(), I = CORE.info(q.x, q.y, q.vx, q.vy, q.pad);
    const K = CORE.conic(I, I.type === "hyperbola" || I.type === "parabola" ? 20 : 40);
    return { q, I, Io: I, K, cmd: q.cmd.k && q.cmd.a > 0 ? q.cmd : null, atEnd: sim.atEnd() };
  }
  const vecLen = (m) => Math.min(1.3, 0.45 * (S.scale === "sqrt" ? Math.sqrt(m) : m));
  const lastGhost = { n: -1 };
  // Orbita prevista: un'ellisse chiusa non cambia mentre la nave plana, quindi si ricostruisce solo quando cambiano
  // gli elementi (spinta, salto nella storia), la vista, lo spessore o la tavolozza; i tratti restano fermi e la nave
  // ci scorre sopra. Le orbite aperte o che finiscono a terra partono dalla nave: quelle si ricostruiscono sempre.
  let oKey = "", oEl = null;
  function orbitChanged(I, w) {
    const closed = I.bound && !I.crash && !I.radial && I.ra <= 40;
    const key = [closed, I.type, I.s, w, palName, ui.view].join("|");
    const dOm = oEl ? Math.abs(Math.atan2(Math.sin(I.omega - oEl.om), Math.cos(I.omega - oEl.om))) : 0;
    if (!closed || key !== oKey || !oEl || Math.abs(I.e - oEl.e) > 1e-4 || Math.abs(I.p - oEl.p) > 1e-4 * Math.max(1, I.p) || (I.e > 1e-3 && dOm > 1e-4)) {
      oKey = key; oEl = { e: I.e, p: I.p, om: I.omega }; return true;
    }
    return false;
  }
  // Scia: i campioni della storia già nel nastro restano; a ogni fotogramma si aggiungono i nuovi e si riscrive
  // solo la coda. Da capo se cambia il passo di campionamento, lo spessore, o se la storia è stata riscritta.
  const trail = { stride: 0, w: 0, pts: [], last: -1, next: 0 };
  function updateTrail(q, w) {
    const n = S.cur + 1, stride = Math.max(1, Math.ceil(n / 2500)); // al massimo 2500 campioni, entro la capacità del nastro
    let ok = stride === trail.stride && w === trail.w && trail.last < n;
    if (ok && trail.last >= 0) { const g = sim.H.get(trail.last), p = trail.pts[trail.pts.length - 1]; ok = g.x === p[0] && g.y === p[1]; }
    if (!ok) { trail.stride = stride; trail.w = w; trail.pts = []; trail.last = -1; trail.next = 0; }
    const from = Math.max(0, trail.pts.length - 1);
    for (let i = trail.next; i < n; i += stride) { const g = sim.H.get(i); trail.pts.push([g.x, g.y]); trail.last = i; trail.next = i + stride; }
    trail.pts.push([q.x, q.y]); trailRib.setPoly(trail.pts, from, w); trail.pts.pop();
  }
  function updateWorld(dt) {
    const { q, I, K, cmd } = F, shipView = ui.view === "ship";
    updateTower();
    grid.visible = S.show.grid;
    const RWv = shipView ? RW * 0.3 : RW;
    const sig = ui.view + "|" + q.t + "|" + S.cur + "|" + S.hold + "|" + S.show.orbit + "|" + S.show.trail + "|" + S.phase + "|" + sim.H.n + "|" + palName;
    if (sig !== lastSigO) {
      lastSigO = sig;
      orbitRib.mesh.visible = S.show.orbit && K.pts.length > 1;
      if (orbitRib.mesh.visible && orbitChanged(I, RWv)) { orbitRib.set(dashPolyline(K.pts.filter((p) => Math.hypot(p[0], p[1]) <= 40), 0.1, 0.06), RWv); orbitMat.color.set(Hud.orbitColor(I, C)); }
      trailRib.mesh.visible = S.show.trail;
      if (S.show.trail) updateTrail(q, RWv * 0.8);
      periM.visible = S.show.orbit && !!K.peri; if (K.peri) periM.position.set(K.peri[0], K.peri[1], 0);
      apoM.visible = S.show.orbit && !!K.apo; if (K.apo) apoM.position.set(K.apo[0], K.apo[1], 0);
      impactM.visible = S.show.orbit && !!K.impact; if (K.impact) impactM.position.set(K.impact[0], K.impact[1], 0);
    }
    if (lastGhost.n !== S.ghosts.length + ui.view || S.ghosts.length === 0) {
      lastGhost.n = S.ghosts.length + ui.view;
      ghostRibs.forEach((r, i) => { const g = S.ghosts[i]; r.mesh.visible = S.show.ghosts && !!g; if (g) r.set([g], RWv * 0.7); });
    }
    ghostRibs.forEach((r, i) => { r.mesh.visible = S.show.ghosts && !!S.ghosts[i]; });
    if (shipView) for (const m of [periM, apoM, impactM]) if (m.visible && Math.hypot(m.position.x - q.x, m.position.y - q.y) < 0.15) m.visible = false;
    crashM.visible = !!S.crashed && F.atEnd;
    if (S.crashed) crashM.position.set(S.crashed.x, S.crashed.y, 0);
    // strobo
    let ns = 0;
    if (sim.feat("kepler") && S.show.strobe && S.phase === "flying") {
      const H = sim.H, t1 = q.t, at = (tt) => { let lo = 0, hi = S.cur; while (lo < hi) { const m = (lo + hi) >> 1; if (H.get(m).t < tt) lo = m + 1; else hi = m; } return H.get(lo); };
      for (let k = 0; k * S.kep <= t1 + 1e-9 && ns < strobes.length; k++) { const p = at(k * S.kep); strobes[ns].position.set(p.x, p.y, 0); strobes[ns++].visible = !(shipView && Math.hypot(p.x - q.x, p.y - q.y) < 0.15); }
    }
    for (let i = ns; i < strobes.length; i++) strobes[i].visible = false;
    // nave
    shipG.visible = !shipView;
    shipG.position.set(q.x, q.y, 0);
    const ang = q.pad || Math.hypot(q.vx, q.vy) < 1e-9 ? Math.atan2(q.y, q.x) : Math.atan2(q.vy, q.vx);
    shipG.rotation.z = ang;
    const th = CORE.thrustAcc(q.x, q.y, q.vx, q.vy, cmd), tm = Math.hypot(th[0], th[1]);
    flame.visible = tm > 1e-9 && !shipView;
    if (flame.visible) { const fa = Math.atan2(-th[1], -th[0]) - ang; flame.rotation.z = fa + Math.PI; flame.scale.setScalar(0.8 + Math.min(2, tm * 4)); }
    // vettori
    const r = Math.hypot(q.x, q.y), g = 1 / (r * r), gx = (-q.x / r) * g, gy = (-q.y / r) * g, v = Math.hypot(q.vx, q.vy);
    for (const k in arrows) arrows[k].g.visible = false;
    if (!shipView) {
      if (S.show.vel && !q.pad && v > 1e-9) arrows.vel.set(q.x, q.y, q.vx, q.vy, vecLen(v));
      if (S.show.grav) arrows.grav.set(q.x, q.y, gx, gy, vecLen(g));
      if (S.show.thr && tm > 1e-9) arrows.thr.set(q.x, q.y, th[0], th[1], vecLen(tm));
      if (S.show.net) { let nx = gx + th[0], ny = gy + th[1]; if (q.pad && (th[0] * q.x + th[1] * q.y) / r <= g) { nx = 0; ny = 0; } arrows.net.set(q.x, q.y, nx, ny, vecLen(Math.hypot(nx, ny))); }
    }
    // vista dalla nave: riferimento locale, cabina, marcatori
    cabin.visible = shipView;
    navPro.visible = navRetro.visible = shipView && !q.pad && v > 1e-6;
    if (shipView) {
      const Fs = placeShipFrame(q, I);
      stepCabin(dt, th, Fs);
      const d = dirToShipLocal(Fs, q.vx / (v || 1), q.vy / (v || 1)), D = 400;
      navPro.position.set(d[0] * D, anchor.hy + d[1] * D, d[2] * D); navPro.scale.setScalar(D * 0.09);
      navRetro.position.set(-d[0] * D, anchor.hy - d[1] * D, -d[2] * D); navRetro.scale.setScalar(D * 0.09);
    }
  }

  // ---------- azioni (le stesse da schermo, dalla finestra, dal menu del palmo e dai tasti) ----------
  const held = new Set(); // propulsori premuti (pagina, finestra, levetta, tastiera)
  function holdStart(name) { if (held.has(name)) return; held.add(name); sim.thrDown(name, performance.now()); }
  function holdEnd(name) { if (!held.has(name)) return; held.delete(name); sim.thrUp(name); }
  function releaseAll() { for (const n of [...held]) holdEnd(n); }
  function resetCaches() { lastSigO = ""; oKey = ""; lastGhost.n = -1; }
  function setLaunch(k, v) { S[k] = v; sim.launchChanged(); resetCaches(); save(); }
  function setSpeed(d) { const i = clamp(SPEEDS.indexOf(S.speed) + d, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; }
  function scrub(p) { if (S.phase === "flying" && sim.H.n > 1) sim.setCursor(p * (sim.H.n - 1)); }
  const ACT = {
    play: () => { sim.togglePlay(); resetCaches(); },
    reset: () => { releaseAll(); sim.resetFlight(true); resetCaches(); },
    step: () => sim.step(),
    view: () => toggleView(),
    vc: () => setLaunch("v", Math.min(1.6, CORE.vc(S.h))),
    vesc: () => setLaunch("v", Math.min(1.6, CORE.vesc(S.h))),
    slower: () => setSpeed(-1),
    faster: () => setSpeed(1),
    ghostclear: () => { S.ghosts = []; lastGhost.n = -1; say(t("ghostsCleared")); },
    level: (l) => { sim.setLevel(l); save(); },
    scale: () => { S.scale = S.scale === "sqrt" ? "lin" : "sqrt"; },
    show: (k) => { S.show[k] = !S.show[k]; lastSigO = ""; lastGhost.n = -1; },
    planet: (id) => { S.planet = id; save(); },
    recentre: () => xr.recentre(),
  };
  const playKey = () => (S.phase === "prep" ? "launch" : S.playing ? "pause" : "play");
  const playIcon = () => (S.phase === "prep" ? "launch" : S.playing ? "pause" : "play");
  // un messaggio: un avviso sulla pagina, il piè della finestra nel visore (la pagina lì non si vede)
  function say(msg) { ui.msg = msg; ui.msgUntil = performance.now() + 4000; if (!ui.xr) toast(msg); }
  function evText(e) { return e.k === "ev.goal" ? t("ev.goal", { title: t("m" + e.p.id + ".title") }) : t(e.k, e.p || undefined); }

  // ---------- link e salvataggio ----------
  const stateQuery = () => `h=${+S.h.toFixed(3)}&v=${+S.v.toFixed(4)}&a=${+(+S.ang).toFixed(1)}&l=${S.level}`;
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const q = new URLSearchParams((h || "").replace(/^#/, ""));
    if (!q.has("h") && !q.has("v")) return null;
    return { h: parseFloat(q.get("h")), v: parseFloat(q.get("v")), ang: parseFloat(q.get("a")), level: parseInt(q.get("l"), 10) };
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store.set("state", JSON.stringify({ level: S.level, h: S.h, v: S.v, ang: S.ang, planet: S.planet, done: [...sim.done] })), 300);
  }
  function share() { try { navigator.clipboard.writeText(shareUrl()).then(() => toast(t("copied"), { kind: "ok" }), () => {}); } catch (e) { /* niente appunti */ } }

  // ---------- finestra flottante (kit/xr/window.js) ----------
  const L = XRW.L;
  const radialLocked = (id) => (id === "out" || id === "in") && !sim.feat("radial");
  const winHeld = {}; // propulsore → la sorgente che lo tiene premuto nella finestra
  function thrArea(id, col, lbl) {
    return {
      id: "thr:" + id, kind: "area", tab: "fly", box: XRW.at(col, 1),
      draw: (c, it) => win.drawBtn(c, it, { label: t(lbl), on: held.has(id), off: radialLocked(id) }),
      // il primo tocco accende (o dà un passo di Δv, se si lascia subito): si spegne quando la sorgente lascia l'area
      onTouch: (px, py, s) => { if (!winHeld[id]) { winHeld[id] = s; holdStart(id); } },
    };
  }
  const sl = (o) => Object.assign({ step: 0.01 }, o);
  const items = [
    // su ogni scheda: Lancia/Avvia (l'unico pulsante in accento), Azzera e la vista dalla nave
    { id: "play", focal: true, box: XRW.at(0, 0, 2), label: () => t(playKey()), icon: playIcon },
    { id: "reset", box: XRW.at(2, 0), label: () => t("reset"), icon: "reset" },
    { id: "view", box: XRW.at(3, 0), label: () => t("view.ship"), on: () => ui.view === "ship" },
    // Lancio: altezza e angolo, velocità con v circolare e v di fuga
    { id: "slH", kind: "slider", tab: "launch", box: XRW.half(0, 1), slider: sl({ lbl: "p.h", min: 0, max: 1.5, def: 0.5, get: () => S.h, set: (v) => setLaunch("h", v), fmt: (v) => "h = " + fmtNum(v, 2, "R") }) },
    { id: "slA", kind: "slider", tab: "launch", box: XRW.half(1, 1), slider: sl({ lbl: "p.ang", min: -10, max: 90, step: 1, def: 0, get: () => +S.ang, set: (v) => setLaunch("ang", v), fmt: (v) => fmtNum(v, 0) + "°" }) },
    { id: "slV", kind: "slider", tab: "launch", box: Object.assign(XRW.half(0, 1), { y: 392 }), slider: sl({ lbl: "p.v", min: 0, max: 1.6, def: 0, get: () => S.v, set: (v) => setLaunch("v", v), fmt: (v) => "v = " + fmtNum(v, 2) }) },
    { id: "vc", tab: "launch", box: Object.assign(XRW.at(2, 0), { y: 407 }), label: () => t("vc") },
    { id: "vesc", tab: "launch", box: Object.assign(XRW.at(3, 0), { y: 407 }), label: () => t("vesc") },
    // Volo: i propulsori (tenuti premuti), il tempo (indietro e avanti), passo e velocità della simulazione
    thrArea("pro", 0, "thr.pro"),
    thrArea("retro", 1, "thr.retro"),
    thrArea("out", 2, "x.out"),
    thrArea("in", 3, "x.in"),
    { id: "slT", kind: "slider", tab: "fly", box: XRW.at(0, 2, 4, L.slh), slider: { lbl: "p.time", min: 0, max: 1, step: 0.001, def: 1, get: () => (sim.H.n > 1 ? S.cur / (sim.H.n - 1) : 0), set: scrub, fmt: () => "t = " + num(F ? F.q.t : 0, 2) } },
    { id: "step", tab: "fly", box: Object.assign(XRW.at(0, 0), { y: 476 }), label: () => t("step"), icon: "step" },
    { id: "slower", tab: "fly", box: Object.assign(XRW.at(1, 0), { y: 476 }), tri: -1, off: () => S.speed === SPEEDS[0] },
    { id: "speed", tab: "fly", kind: "label", box: Object.assign(XRW.at(2, 0), { y: 476 }), label: () => spdText(S.speed) },
    { id: "faster", tab: "fly", box: Object.assign(XRW.at(3, 0), { y: 476 }), tri: 1, off: () => S.speed === SPEEDS[SPEEDS.length - 1] },
    // Mostra: vettori, traiettorie, strumenti
    ...["vel", "grav", "thr", "net", "orbit", "trail", "ghosts", "strobe", "bars", "cam", "grid"].map((k, i) => ({
      id: "show:" + k, tab: "show", box: XRW.at(i % 4, 1 + Math.floor(i / 4)), label: () => t("show." + k), on: () => !!S.show[k], off: () => k === "strobe" && !sim.feat("kepler"),
    })),
    { id: "ghostclear", tab: "show", box: XRW.at(3, 3), label: () => t("ghostclear"), icon: "reset" },
    // Altro: livello, frecce, spinta e passo di Δv, pianeta vero (livello 3)
    ...[1, 2, 3].map((l) => ({ id: "lv" + l, tab: "more", box: XRW.at(l - 1, 1), label: () => t("lv", { n: l }), on: () => S.level === l })),
    { id: "sqrt", tab: "more", box: XRW.at(3, 1), label: () => t("x.sqrt"), on: () => S.scale === "sqrt" },
    { id: "slTl", kind: "slider", tab: "more", box: XRW.half(0, 2), slider: { lbl: "p.tl", min: 0.02, max: 1, step: 0.02, def: 0.2, get: () => S.tl, set: (v) => (S.tl = v), fmt: (v) => fmtNum(v, 2) + " g₀" } },
    { id: "slDv", kind: "slider", tab: "more", box: XRW.half(1, 2), slider: { lbl: "p.dv", min: 0.005, max: 0.1, step: 0.005, def: 0.02, get: () => S.dvStep, set: (v) => (S.dvStep = v), fmt: (v) => "Δv = " + fmtNum(v, 3) } },
    ...PLANETS.map((p, i) => ({ id: "pl:" + p.id, tab: "more", box: Object.assign(XRW.at(i, 0), { y: 476 }), label: () => t("pl." + p.id), on: () => S.planet === p.id, show: () => sim.feat("realUnits") })),
  ];
  // un pulsante premuto: l'azione e il suono del kit che la pagina farebbe (on/off per gli interruttori)
  function runPanelItem(it) {
    const id = it.id;
    if (id.startsWith("show:")) { const k = id.slice(5); ACT.show(k); return S.show[k] ? "on" : "off"; }
    if (id.startsWith("pl:")) { ACT.planet(id.slice(3)); return "on"; }
    if (/^lv\d$/.test(id)) { ACT.level(+id.slice(2)); return "on"; }
    if (id === "sqrt") { ACT.scale(); return S.scale === "sqrt" ? "on" : "off"; }
    if (!ACT[id]) return null;
    ACT[id]();
    if (id === "play") return S.playing ? "on" : "off";
    if (id === "view") return ui.view === "ship" ? "on" : "off";
    return "tap";
  }
  const win = new XRW.XRWindow(THREE, {
    hide: true, // ✕ accanto alla barra: nasconde la finestra (il menu del palmo la riporta)
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => reduceMotion,
    word: [["o", "k"], ["r", "a"], ["b", ""], ["i", "b"], ["t", ""]], // come h1.word in index.html
    tabs: [
      { id: "launch", icon: "launch", label: "tab.launch" },
      { id: "fly", icon: "up", label: "tab.fly" },
      { id: "show", icon: "layers", label: "tab.show" },
      { id: "more", icon: "sliders", label: "tab.more" },
    ],
    items,
    head: () => (F ? { value: typeName(F.Io), sub: nearText(F.Io) } : {}),
    foot: () => {
      const M = sim.M, now = performance.now();
      const left = now < ui.msgUntil ? ui.msg : M.id ? (M.stage === "explain" && sim.done.has(M.id) ? t("x.missionDone", { id: M.id }) : t("x.mission", { id: M.id, title: t("m" + M.id + ".title") })) : t("x.level", { n: S.level });
      return { left, right: "t = " + num(F ? F.q.t : 0, 2) + " · " + spdText(S.speed) + (F && F.q.dv > 0 ? " · Δv " + num(F.q.dv, 3) : "") };
    },
    sig: () => [S.phase, S.playing, S.h, S.v, S.ang, S.speed, S.cur, S.level, S.scale, S.tl, S.dvStep, S.planet, JSON.stringify(S.show), [...held].join(), ui.view,
      performance.now() < ui.msgUntil ? ui.msg : "", sim.M.id, sim.M.stage, t("launch"), F ? F.q.t.toFixed(2) + F.Io.type + F.Io.crash : ""].join("|"),
    onPress: (it) => runPanelItem(it),
    get sources() { return xr ? xr.SRC : []; },
  });
  scene.add(win.group);

  // ---------- XR: sorgenti, sessione, menu del palmo, ordine dell'input (kit/xr/app.js) ----------
  const _l = new THREE.Vector3();
  function nearBase(p) { // una mano vicino al pianeta (vista dall'esterno): la "base" del kit, che sposta, gira e scala
    if (ui.view !== "planet") return false;
    frameRoot.updateMatrixWorld(true);
    _l.copy(p); frameRoot.worldToLocal(_l);
    return _l.length() < 1.3 + 0.05 / frameRoot.scale.x;
  }
  let frameN = 0;
  const stick = { name: null, seen: false }; // il propulsore tenuto dalla levetta ↕ (seen: mossa in questo fotogramma)
  xr = new XRApp(THREE, {
    renderer, scene, camera, kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win, stage: frameRoot, here: "orbit-lab-xr",
    // Menu del palmo: Lancia/Avvia, Azzera (Annulla per 5 s), Finestra, Centra, Laboratori XR, Esci.
    // A/X = Lancia/Avvia, B/Y = Azzera, levetta ↕ = prima del lancio la velocità, in volo progrado/retrogrado,
    // ↔ = simulazione più lenta o più veloce.
    menu: {
      focal: { label: () => t(playKey()), icon: playIcon, run: () => { ACT.play(); return S.playing ? "on" : "off"; } },
      reset: () => { const snap = sim.snapshot(); ACT.reset(); return () => { sim.restore(snap); resetCaches(); }; },
      param: (v, dt) => {
        if (S.phase !== "flying") { setLaunch("v", clamp(S.v + v * 0.4 * dt, 0, 1.6)); return; }
        const name = v > 0 ? "pro" : "retro";
        stick.seen = true;
        if (stick.name !== name) { if (stick.name) holdEnd(stick.name); stick.name = name; holdStart(name); }
      },
      preset: (d) => setSpeed(d),
    },
    // il pianeta davanti a chi guarda (0,9 m), poco sotto gli occhi; la cabina attorno a chi guarda; il quadro a destra
    place: (f) => {
      anchor.x = f.pos.x; anchor.z = f.pos.z; anchor.th = f.th; anchor.hy = f.hy;
      cabinRoot.position.set(f.pos.x, 0, f.pos.z); cabinRoot.rotation.set(0, f.th, 0); cabinRoot.updateMatrix();
      outPose.p.copy(f.pos).addScaledVector(f.d, 0.9); outPose.p.y = f.hy - 0.15;
      outPose.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.th); outPose.s = FRAME_SCALE;
      if (ui.view === "planet") { frameRoot.position.copy(outPose.p); frameRoot.quaternion.copy(outPose.q); frameRoot.scale.setScalar(FRAME_SCALE); }
      hudOut.p.copy(f.pos).addScaledVector(f.d, 0.45).addScaledVector(f.right, 0.72); hudOut.p.y = Math.max(0.6, f.hy - 0.45);
      hudOut.r.set(-0.35, f.th - 0.5, 0, "YXZ");
      attachHud();
    },
    start: (mode) => {
      ui.xr = mode; applyPalette("dark");
      releaseAll();
      setView(mode === "vr" ? "ship" : "planet"); // VR: dalla nave; AR: dall'esterno, sul tavolo
      updateBackground();
    },
    end: () => {
      ui.xr = null; releaseAll(); stick.name = null;
      for (const k in winHeld) delete winHeld[k];
      setView("planet");
      anchor.x = anchor.z = anchor.th = 0; anchor.hy = 1.35;
      cabinRoot.position.set(0, 0, 0); cabinRoot.rotation.set(0, 0, 0);
      frameRoot.position.copy(HOME); frameRoot.quaternion.identity(); frameRoot.scale.setScalar(FRAME_SCALE);
      hudMesh.visible = pipMesh.visible = false;
      applyPalette(isDark() ? "dark" : "light"); resize(); syncDom();
    },
    grab: (s) => (nearBase(s.pos) ? "base" : null),
    near: (p) => (nearBase(p) ? "base" : null),
    after: (near) => {
      const nb = !!near.base;
      if (nb !== nearPlanet) { nearPlanet = nb; outlineMat.color.set(nb ? C.tile2 : C.ink); }
      // propulsori della finestra: si spengono quando la sorgente che li tiene lascia l'area
      const now = performance.now();
      for (const id in winHeld) {
        const s = winHeld[id];
        if (!(s.active && s.eng === "area" && s.area && s.area.id === "thr:" + id)) { holdEnd(id); delete winHeld[id]; }
        else if (sim.thrBurning(id) && now - (s.buzzT || 0) > 90) { buzz(s, 0.25, 50); s.buzzT = now; }
      }
      // la levetta lasciata: il propulsore si spegne
      if (stick.name && !stick.seen) { holdEnd(stick.name); stick.name = null; }
      stick.seen = false;
    },
  });

  onTheme((dark) => { if (!ui.xr) applyPalette(dark ? "dark" : "light"); });

  // ---------- schermo: camera (dall'esterno orbita attorno al pianeta, dalla nave sguardo libero), tastiera ----------
  const dcam = { yaw: 0.35, pitch: 0.2, dist: 1.5, lyaw: 0, lpitch: 0 };
  const cv = $("cv");
  {
    let down = null;
    cv.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); cv.classList.add("held"); });
    cv.addEventListener("pointermove", (e) => {
      if (!down || renderer.xr.isPresenting) return;
      const dx = e.clientX - down[0], dy = e.clientY - down[1];
      down = [e.clientX, e.clientY];
      if (ui.view === "planet") { dcam.yaw -= dx * 0.006; dcam.pitch = clamp(dcam.pitch + dy * 0.006, -1.4, 1.4); }
      else { dcam.lyaw -= dx * 0.004; dcam.lpitch = clamp(dcam.lpitch - dy * 0.004, -1.4, 1.4); }
      document.querySelector(".hint")?.classList.add("away");
    });
    const up = () => { down = null; cv.classList.remove("held"); };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", (e) => { e.preventDefault(); dcam.dist = clamp(dcam.dist * Math.exp(e.deltaY * 0.0015), 0.35, 6); }, { passive: false });
  }
  function desktopCamera() {
    if (ui.view === "planet") {
      const T = frameRoot.position, cp = Math.cos(dcam.pitch);
      camera.position.set(T.x + dcam.dist * Math.sin(dcam.yaw) * cp, T.y + dcam.dist * Math.sin(dcam.pitch), T.z + dcam.dist * Math.cos(dcam.yaw) * cp);
      camera.lookAt(T); camera.fov = 45;
    } else { camera.position.set(0, anchor.hy, 0); camera.rotation.set(dcam.lpitch, dcam.lyaw, 0, "YXZ"); camera.fov = 75; }
    camera.updateProjectionMatrix();
  }
  function resize() {
    if (renderer.xr.isPresenting) return;
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => resize()).observe(view);
  const KEYMAP = { w: "pro", s: "retro", d: "out", a: "in" };
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
    const k = e.key.toLowerCase();
    if (KEYMAP[k]) { if (!e.repeat) holdStart(KEYMAP[k]); e.preventDefault(); }
    else if (e.key === " ") { if (e.target.closest && e.target.closest("button")) return; e.preventDefault(); ACT.play(); }
    else if (k === "r") ACT.reset();
    else if (k === "v") ACT.view();
  });
  window.addEventListener("keyup", (e) => { const k = KEYMAP[e.key.toLowerCase()]; if (k) holdEnd(k); });
  window.addEventListener("blur", () => releaseAll());

  // ---------- pagina: barra, schede ----------
  $("playBtn").addEventListener("click", ACT.play);
  $("resetBtn").addEventListener("click", ACT.reset);
  $("stepBtn").addEventListener("click", ACT.step);
  for (const b of document.querySelectorAll("#viewSeg button")) b.addEventListener("click", () => setView(b.dataset.v));
  const hIn = $("hIn"), vIn = $("vIn"), aIn = $("aIn"), tIn = $("tIn"), tlIn = $("tlIn"), dvIn = $("dvIn");
  hIn.addEventListener("input", () => setLaunch("h", +hIn.value));
  vIn.addEventListener("input", () => setLaunch("v", +vIn.value));
  aIn.addEventListener("input", () => setLaunch("ang", +aIn.value));
  $("vcBtn").addEventListener("click", ACT.vc);
  $("vescBtn").addEventListener("click", ACT.vesc);
  let tDrag = false;
  tIn.addEventListener("input", () => { tDrag = true; scrub(+tIn.value); });
  tIn.addEventListener("change", () => { tDrag = false; });
  tlIn.addEventListener("input", () => { S.tl = +tlIn.value; });
  dvIn.addEventListener("input", () => { S.dvStep = +dvIn.value; });
  // propulsori della pagina: premuto = acceso, un tocco breve = un passo di Δv
  for (const b of document.querySelectorAll("[data-thr]")) {
    const name = b.dataset.thr;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); holdStart(name); });
    const up = () => holdEnd(name);
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
    b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); holdStart(name); } });
    b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") holdEnd(name); });
  }
  const speedSel = $("speedSel");
  speedSel.addEventListener("change", () => { S.speed = SPEEDS[+speedSel.value]; });
  // interruttori di Mostra (costruiti qui: etichette e sottotitoli dalle stringhe)
  const SHOW = { showVec: ["vel", "grav", "thr", "net"], showPath: ["orbit", "trail", "ghosts", "strobe"], showInst: ["bars", "cam", "grid"] };
  const SUB = { strobe: "show.strobeSub", cam: "show.camSub", ghosts: "show.ghostsSub" };
  function buildShow() {
    for (const [box, keys] of Object.entries(SHOW)) {
      $(box).innerHTML = keys.map((k) => `<button class="tg" type="button" data-show="${k}" aria-pressed="false"><span class="txt"><span>${t("show." + k)}</span>${SUB[k] ? `<small>${t(SUB[k])}</small>` : ""}</span><span class="box"></span></button>`).join("");
    }
  }
  document.querySelector("#pane-show").addEventListener("click", (e) => {
    const b = e.target.closest("[data-show]");
    if (b && !b.disabled) { ACT.show(b.dataset.show); syncDom(); }
  });
  $("ghostBtn").addEventListener("click", ACT.ghostclear);
  for (const b of document.querySelectorAll("#levelSeg button")) b.addEventListener("click", () => { ACT.level(+b.dataset.l); syncDom(); });
  for (const b of document.querySelectorAll("#scaleSeg button")) b.addEventListener("click", () => { S.scale = b.dataset.s; syncDom(); });
  const planetSel = $("planetSel");
  planetSel.addEventListener("change", () => ACT.planet(planetSel.value));
  function fillSelects() {
    speedSel.innerHTML = SPEEDS.map((v, i) => `<option value="${i}">${spdText(v)}</option>`).join("");
    planetSel.innerHTML = PLANETS.map((p) => `<option value="${p.id}">${t("pl." + p.id)}</option>`).join("");
  }

  // missioni: elenco, poi prevedi → osserva → spiega
  const missionsBox = $("missions");
  let missionSig = "";
  function renderMissions() {
    const M = sim.M, m = M.id ? MISSIONS.find((x) => x.id === M.id) : null;
    missionSig = [M.id, M.stage, M.choice, [...sim.done].join(), t("launch")].join("|");
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    if (!m) {
      missionsBox.innerHTML = MISSIONS.map((x) => `<button class="btn" type="button" data-m="${x.id}"><span class="${sim.done.has(x.id) ? "done" : ""}">${x.id} · ${esc(t("m" + x.id + ".title"))}</span><small>${esc(t("m.level", { n: x.level }))}</small></button>`).join("");
      return;
    }
    const k = "m" + m.id + ".";
    let h = `<div class="mission-box"><p><b>${m.id} · ${esc(t(k + "title"))}</b></p>`;
    if (M.stage === "predict") {
      h += `<p class="note">${esc(t("m.predict"))}</p><p class="note q">${esc(t(k + "q"))}</p>`;
      h += [0, 1, 2].map((i) => `<button class="btn opt" type="button" data-opt="${i}">${esc(t(k + "o" + i))}</button>`).join("");
    } else if (M.stage === "run") {
      h += `<p><b>${esc(t("m.goal"))}:</b> ${esc(t(k + "goal"))}</p><p class="note">${esc(t("m.hint"))}: ${esc(t(k + "hint"))}</p>`;
      h += `<div class="row"><button class="btn" type="button" data-mact="again">${esc(t("m.again"))}</button><button class="btn" type="button" data-mact="explain">${esc(t("m.explain"))}</button></div>`;
    } else {
      const ok = M.choice === m.correct;
      h += `<p><b>${esc(t(ok ? "m.right" : "m.wrong"))} ${esc(t("m.answer", { x: t(k + "o" + m.correct) }))}</b></p><p>${esc(t(k + "explain"))}</p>`;
      h += `<div class="row"><button class="btn" type="button" data-mact="again">${esc(t("m.again"))}</button></div>`;
    }
    h += `<div class="row"><button class="btn" type="button" data-mact="back">${esc(t("m.back"))}</button></div></div>`;
    missionsBox.innerHTML = h;
  }
  missionsBox.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.m) sim.missionOpen(+b.dataset.m);
    else if (b.dataset.opt) { sim.missionPick(+b.dataset.opt); resetCaches(); save(); }
    else if (b.dataset.mact === "again") { sim.missionAgain(); resetCaches(); }
    else if (b.dataset.mact === "explain") sim.missionExplain();
    else if (b.dataset.mact === "back") sim.missionOpen(sim.M.id);
    renderMissions(); syncDom();
  });

  const press = (sel, on) => { for (const b of document.querySelectorAll(sel)) { const v = on(b); b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v)); } };
  function syncDom() {
    if (ui.xr || !F) return; // nel visore la pagina è nascosta: niente scritture nel DOM (si risincronizza all'uscita)
    $("playLbl").textContent = t(playKey());
    $("playIcon").innerHTML = kit.icon(playIcon());
    press("#viewSeg button", (b) => b.dataset.v === ui.view);
    hIn.value = S.h; $("hOut").textContent = fmtNum(S.h, 2, "R");
    vIn.value = S.v; $("vOut").textContent = fmtNum(S.v, 2);
    aIn.value = S.ang; $("aOut").textContent = fmtNum(+S.ang, 0) + "°";
    const Io = F.Io;
    $("orbitType").textContent = typeName(Io); $("orbitType").style.color = Hud.orbitColor(Io, C);
    $("orbitNear").textContent = nearText(Io);
    $("dvUsed").textContent = t("p.dvUsed", { x: num(F.q.dv, 3) + (S.budget < 2 && sim.feat("budget") ? " / " + num(S.budget, 2) : "") });
    if (!tDrag) tIn.value = sim.H.n > 1 ? S.cur / (sim.H.n - 1) : 0;
    tIn.disabled = S.phase !== "flying";
    $("tOut").textContent = "t = " + num(F.q.t, 2);
    speedSel.value = String(SPEEDS.indexOf(S.speed));
    for (const b of document.querySelectorAll("[data-thr]")) { const n = b.dataset.thr; b.classList.toggle("on", held.has(n)); b.disabled = radialLocked(n); }
    press("[data-show]", (b) => !!S.show[b.dataset.show]);
    for (const b of document.querySelectorAll("[data-show]")) b.disabled = b.dataset.show === "strobe" && !sim.feat("kepler");
    press("#levelSeg button", (b) => +b.dataset.l === S.level);
    $("levelNote").textContent = t("lv" + S.level);
    press("#scaleSeg button", (b) => b.dataset.s === S.scale);
    tlIn.value = S.tl; $("tlOut").textContent = fmtNum(S.tl, 2) + " g₀";
    dvIn.value = S.dvStep; $("dvOut").textContent = fmtNum(S.dvStep, 3);
    $("planetBox").hidden = !sim.feat("realUnits");
    planetSel.value = S.planet;
    $("pipbox").hidden = !(S.show.cam && ui.view === "planet");
    $("hudbox").hidden = false;
    const ms = [sim.M.id, sim.M.stage, sim.M.choice, [...sim.done].join(), t("launch")].join("|");
    if (ms !== missionSig) renderMissions();
  }
  onLang(() => { fillSelects(); buildShow(); renderMissions(); hudSig = ""; camSig = ""; xr.syncButtons(); win.invalidate(); syncDom(); });

  // ---------- ciclo ----------
  const failed = {};
  function safe(name, f) { try { return f(); } catch (err) { if (!failed[name]) { failed[name] = true; console.error("Error in " + name + ":", err); $("xrnote").textContent = "Error in " + name + ": " + err.message; } return null; } }
  let tPrev = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000);
    tPrev = now; frameN++;
    const presenting = renderer.xr.isPresenting;
    safe("simulazione", () => { sim.update(dt, now); F = frameState(); });
    if (!F) return;
    safe("mondo", () => updateWorld(dt));
    while (sim.events.length) say(evText(sim.events.shift()));
    if (frameN % 8 === 0) safe("missioni", () => { if (sim.missionCheck()) save(); });
    hudMesh.visible = presenting;
    pipMesh.visible = presenting && S.show.cam && ui.view === "planet";
    if (presenting) {
      scene.updateMatrixWorld(true);
      safe("input", () => xr.input(now, dt));
      safe("finestra", () => win.frame(now, frameN));
    } else safe("camera", desktopCamera);
    // quadro e camera di bordo: ridisegnati (e, nel visore, caricati come texture) solo se lo stato mostrato è cambiato
    const qs = F.q, qSig = [qs.t, qs.x, qs.y, qs.vx, qs.vy, qs.dv, qs.W, F.atEnd, !!F.cmd, palName, t("launch")].join("|");
    if (frameN % 4 === 0) safe("quadro", () => {
      const sg = qSig + "|" + [S.show.bars, S.level, S.planet, S.crashed ? S.crashed.t : ""].join("|");
      if (sg !== hudSig) { hudSig = sg; Hud.draw(hudCtx, HUD.W, HUD.H, F, sim, C, HL); hudTex.needsUpdate = true; }
    });
    if (S.show.cam && ui.view === "planet" && frameN % 3 === 0) safe("camera di bordo", () => {
      if (qSig !== camSig || !Hud.camSettled()) { camSig = qSig; Hud.drawCam(pipCtx, PIP.W, PIP.H, F, 0.05, C, HL); pipTex.needsUpdate = true; }
    });
    if (frameN % 10 === 0) syncDom();
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  try {
    const j = JSON.parse(store.get("state") || "null");
    if (j) {
      for (const k of ["level", "h", "v", "ang", "planet"]) if (j[k] !== undefined) S[k] = j[k];
      if (j.done) j.done.forEach((x) => sim.done.add(x));
    }
  } catch (e) { /* stato salvato illeggibile: si riparte */ }
  const q0 = readQuery(location.hash);
  if (q0) {
    if (Number.isFinite(q0.h)) S.h = q0.h;
    if (Number.isFinite(q0.v)) S.v = q0.v;
    if (Number.isFinite(q0.ang)) S.ang = q0.ang;
    if (q0.level >= 1 && q0.level <= 3) sim.setLevel(q0.level);
  }
  sim.launchChanged();
  F = frameState();
  fillSelects(); buildShow(); renderMissions(); applyPalette(palName); resize(); syncDom();
  window.__app = { xr, menu: xr.menu, THREE, scene, camera, renderer, sim, S, ui, SRC: xr.SRC, ACT, win, items, panel: win.group, frameRoot, world, cabinRoot, cabin, hudMesh, pipMesh,
    setView, placeShipFrame, holdStart, holdEnd, held, getF: () => F, xrInput: (now, dt) => xr.input(now, dt), anchor };
  return {
    reset: () => { store.remove("state"); sim.done.clear(); sim.M = { id: 0, choice: -1, stage: "predict" }; S.ghosts = []; S.runs = []; sim.setLevel(1); S.h = 0.5; S.v = 0; S.ang = 0; S.planet = "none"; ACT.reset(); sim.launchChanged(); renderMissions(); syncDom(); },
    share,
    url: shareUrl,
  };
}
