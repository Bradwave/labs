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
import { hasRay } from "../../kit/xr/pointer.js";
import { drawIcon } from "../../kit/xr/slider.js";
import { toHTML as mathHTML } from "../../kit/mathtext.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const { CORE, shipFrame, dirToShipLocal, dashPolyline } = OrbitCore;
  const { Sim, MISSIONS, PLANETS, typeKey } = OrbitSim;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // icone delle due viste (figli SVG 24 × 24 come quelle del kit, vanno bene sia nella pagina sia nella finestra)
  const IC_PLANET = '<circle cx="12" cy="12" r="5.5"/><path d="M5.2 14.6C2.4 16.3 1.6 18 2.6 18.9c1.7 1.5 7.6-.6 13.2-4.7S24.7 6.7 23.2 5.4c-.9-.8-2.9-.3-5.3.9"/>';
  const IC_SHIP = '<path d="M12 2.5c2.8 2.6 4 6 4 9.5v5H8v-5c0-3.5 1.2-6.9 4-9.5z"/><circle class="f" cx="12" cy="10" r="1.7"/><path d="M8 13.5l-3 3V20h3M16 13.5l3 3V20h-3M10.5 20.5v1.5M13.5 20.5v1.5"/>';

  // ---------- palette: token di Orbit Lab (apps.json), colori fisici del kit, colori dei tipi di orbita ----------
  // card = surface (la finestra del kit legge card, ink, bg, muted, accent, onaccent, tile2)
  const PAL = {
    light: { bg: "#6554D4", card: "#F5F4FF", surface: "#F5F4FF", ink: "#14123A", muted: "#55528A", accent: "#E8601C", onaccent: "#FFFFFF", tile2: "#FFD23F",
      kin: "#C27400", pot: "#1592B8", tot: "#14123A", vel: "#0F9A63", grav: "#2350D8", thr: "#B42BA0", net: "#14123A",
      "c-circle": "#0F9A63", "c-ellipse": "#2350D8", "c-parab": "#9A6A00", "c-hyper": "#B42BA0", "c-crash": "#E2412A", planet: "#3A7FC4", planet2: "#4E9A5E", space: "#F5F4FF", ship: "#FFD23F" },
    dark: { bg: "#0E0C2A", card: "#1B1940", surface: "#1B1940", ink: "#ECEBFF", muted: "#A6A3D6", accent: "#FF9A55", onaccent: "#0E0C2A", tile2: "#E9B92A",
      kin: "#FFC15A", pot: "#6FD3F0", tot: "#ECEBFF", vel: "#3DDC97", grav: "#86A6FF", thr: "#F27ADF", net: "#ECEBFF",
      "c-circle": "#3DDC97", "c-ellipse": "#86A6FF", "c-parab": "#E2B24A", "c-hyper": "#F27ADF", "c-crash": "#FF7C60", planet: "#2B64A8", planet2: "#3F8A52", space: "#0B0A22", ship: "#E9B92A" },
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
  // luci: nel tema chiaro meno ambiente (il pianeta "bruciava" sul fondo chiaro), così il terminatore si vede
  const sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(4, 3, 6);
  world.add(sun, sun.target);
  const ambient = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambient);
  const LIGHTS = { light: [0.85, 0.32], dark: [1.0, 0.36] }; // [sole, ambiente]

  function outlined(geo, role, scale) { // forma con contorno d'inchiostro (guscio rovesciato)
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat(role)));
    const o = new THREE.Mesh(geo, mat("ink", "", { side: THREE.BackSide }));
    o.scale.setScalar(scale || 1.14);
    g.add(o);
    return g;
  }

  // pianeta: superficie procedurale (rumore 3D sulla sfera, quindi senza cucitura), oceani, terre, deserti e ghiacci ai poli,
  // con tacche ogni 15° sull'equatore (che giace nel piano dell'orbita: servono a leggere gli angoli); poi nuvole e atmosfera
  function noise3(seed) { // rumore a valori su reticolo 3D, interpolato in modo liscio
    const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 144665) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
      const L = (a, b, t) => a + (b - a) * t;
      const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
      return L(L(L(c(0, 0, 0), c(1, 0, 0), xf), L(c(0, 1, 0), c(1, 1, 0), xf), yf), L(L(c(0, 0, 1), c(1, 0, 1), xf), L(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
    };
  }
  function fbm(n, x, y, z, oct) { let a = 0, w = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { a += w * n(x * f, y * f, z * f); t += w; w *= 0.5; f *= 2.03; } return a / t; }
  const planetTex = (function () {
    const W = 768, H = 384, cv = document.createElement("canvas"), cl = document.createElement("canvas");
    cv.width = cl.width = W; cv.height = cl.height = H;
    const tex = new THREE.CanvasTexture(cv), clouds = new THREE.CanvasTexture(cl);
    const nL = noise3(7), nD = noise3(19), nC = noise3(31);
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const deep = [22, 58, 128], shallow = [46, 118, 190], coast = [92, 170, 205], low = [70, 142, 86], high = [128, 150, 82], desert = [198, 168, 104], rock = [126, 110, 96], ice = [222, 232, 244];
    (function paint() {
      const c = cv.getContext("2d"), img = c.createImageData(W, H), d = img.data;
      const k = cl.getContext("2d"), ci = k.createImageData(W, H), cd = ci.data;
      for (let j = 0; j < H; j++) {
        const lat = (0.5 - (j + 0.5) / H) * Math.PI, cy = Math.cos(lat), sy = Math.sin(lat);
        for (let i = 0; i < W; i++) {
          const lon = ((i + 0.5) / W) * Math.PI * 2, x = cy * Math.cos(lon), z = cy * Math.sin(lon), y = sy;
          const e = fbm(nL, x * 1.6 + 3, y * 1.6, z * 1.6, 6) - 0.5 + 0.06, dry = fbm(nD, x * 2.2, y * 2.2, z * 2.2, 3);
          let col;
          if (e < 0) col = mix(deep, shallow, Math.min(1, Math.max(0, 1 + e * 6)));
          else if (e < 0.015) col = coast;
          else { col = mix(low, high, Math.min(1, e * 7)); if (dry > 0.56 && Math.abs(lat) < 0.7) col = mix(col, desert, Math.min(1, (dry - 0.56) * 9)); if (e > 0.15) col = mix(col, rock, Math.min(1, (e - 0.15) * 8)); }
          // calotte piccole e sfumate: i poli guardano chi osserva l'orbita dall'alto, una calotta grande sembra una macchia
          const polar = Math.abs(lat) + (fbm(nD, x * 5, y * 5, z * 5, 3) - 0.5) * 0.3;
          if (polar > 1.3) col = mix(col, ice, Math.min(1, (polar - 1.3) / 0.12) * 0.9);
          const o = (j * W + i) * 4;
          d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
          const cn = fbm(nC, x * 2.6 + 9, y * 5.2, z * 2.6, 5); // nuvole a bande, più fitte alle medie latitudini
          const ca = Math.max(0, Math.min(1, (cn - 0.53) * 4.2)) * (0.55 + 0.45 * Math.abs(sy));
          cd[o] = cd[o + 1] = cd[o + 2] = 255; cd[o + 3] = ca * 235;
        }
      }
      c.putImageData(img, 0, 0); k.putImageData(ci, 0, 0);
      // tacche ogni 15° sull'equatore, chiare e sottili (riferimento per gli angoli)
      c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
      for (let a = 0; a < 360; a += 15) { const x = (a / 360) * W, l = a % 90 === 0 ? 22 : 10; c.beginPath(); c.moveTo(x, H / 2 - l); c.lineTo(x, H / 2 + l); c.stroke(); }
    })();
    tex.anisotropy = 4;
    return { tex, clouds, redraw: () => {} };
  })();
  const planet = new THREE.Mesh(new THREE.SphereBufferGeometry(1, 64, 32), new THREE.MeshLambertMaterial({ map: planetTex.tex }));
  planet.rotation.x = Math.PI / 2; // poli lungo z: l'equatore è nel piano (x, y)
  const cloudMesh = new THREE.Mesh(new THREE.SphereBufferGeometry(1.008, 48, 24), new THREE.MeshLambertMaterial({ map: planetTex.clouds, transparent: true, depthWrite: false }));
  cloudMesh.rotation.x = Math.PI / 2;
  // atmosfera: un alone sul bordo (più forte dove la sfera è di taglio), visibile su fondo chiaro e scuro
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color("#7FC4FF") }, k: { value: 1 } },
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform vec3 col; uniform float k; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(vN, vV)); float a = pow(f, 2.6) * k; gl_FragColor = vec4(col, clamp(a, 0.0, 1.0)); }",
    transparent: true, depthWrite: false, side: THREE.FrontSide,
  });
  const atmo = new THREE.Mesh(new THREE.SphereBufferGeometry(1.045, 48, 24), atmoMat);
  // il contorno del pianeta ha un materiale suo: diventa tile2 quando una mano lo può afferrare
  const outlineMat = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });
  const planetOutline = new THREE.Mesh(new THREE.SphereBufferGeometry(1.012, 32, 16), outlineMat);
  const equator = new THREE.Mesh(new THREE.TorusBufferGeometry(1.004, 0.004, 6, 120), mat("ink", "", { transparent: true, opacity: 0.5 }));
  world.add(planet, cloudMesh, planetOutline, equator, atmo);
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
  const progRib = new Ribbon(2500, mat("thr", "", { side: THREE.DoubleSide }));
  world.add(progRib.mesh);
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

  // ---------- maniglie di lancio (prima del lancio, vista dall'esterno) ----------
  // la cima della torre (tile2: l'altezza, trascinando lungo la verticale) e la punta della freccia della velocità
  // (v e angolo). Si trascinano col mouse, col dito, col pizzico o col raggio del controller.
  const handleGeo = new THREE.SphereBufferGeometry(1, 20, 14);
  const hH = outlined(handleGeo, "tile2", 1.3), hV = outlined(handleGeo, "vel", 1.3);
  world.add(hH, hV);
  const HANDLES = { hH, hV }, HSIZE = 0.055;
  const handle = { hot: null, drag: null };
  const vFromLen = (len) => { const m = len / 0.45; return S.scale === "sqrt" ? m * m : m; }; // l'inverso di vecLen
  function updateHandles() {
    const on = S.phase === "prep" && ui.view === "planet";
    hH.visible = on; hH.position.set(0, 1 + S.h, 0);
    hV.visible = on && S.mode === "cannon";
    if (hV.visible) { const a = (S.ang * Math.PI) / 180, Lh = Math.max(0.14, vecLen(S.v)); hV.position.set(Math.cos(a) * Lh, 1 + S.h + Math.sin(a) * Lh, 0); }
    for (const k in HANDLES) HANDLES[k].scale.setScalar(HSIZE * (handle.hot === k || handle.drag === k ? 1.4 : 1));
  }
  // un punto del piano dell'orbita (coordinate matematiche) -> altezza, o velocità e angolo
  function dragHandle(k, x, y) {
    if (k === "hH") S.h = clamp(Math.round((Math.hypot(x, y) - 1) * 100) / 100, 0, 1.5);
    else {
      const dx = x, dy = y - (1 + S.h);
      S.v = clamp(Math.round(vFromLen(Math.hypot(dx, dy)) * 100) / 100, 0, 1.6);
      S.ang = clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI), -10, 90);
    }
    sim.launchChanged(); resetCaches();
  }
  const _ray = new THREE.Ray(), _pl = new THREE.Plane(), _pn = new THREE.Vector3(), _po = new THREE.Vector3(), _ph = new THREE.Vector3(), _hw = new THREE.Vector3();
  let planeD = 0; // la distanza dell'ultimo punto trovato, per la lunghezza del raggio
  function rayToOrbitPlane(o, d) { // raggio (mondo) -> punto nel piano dell'orbita, in coordinate matematiche
    world.updateMatrixWorld(true);
    _pn.set(0, 0, 1).transformDirection(world.matrixWorld); _po.setFromMatrixPosition(world.matrixWorld);
    _pl.setFromNormalAndCoplanarPoint(_pn, _po); _ray.set(o, d);
    if (!_ray.intersectPlane(_pl, _ph)) return null;
    planeD = _ph.distanceTo(o);
    return world.worldToLocal(_ph);
  }

  // ---------- cabina (vista dalla nave): l'abitacolo di una nave, ferma attorno a chi guarda (cabinRoot, sul pavimento) ----------
  // Si vede solo da dentro: l'interno conta, l'esterno è ridotto al minimo (lo scafo è fatto dei pannelli stessi, due alette).
  // Uno scafo lungo nel verso del moto (−z), a sezione ottagonale, fatto di ordinate (anelli) e correnti (travi lungo z);
  // tra le travi i pannelli: vetro ai lati, negli smussi in alto e in basso, nella pancia (la finestra lungo il pavimento,
  // sotto i piedi e davanti) e in tutto il muso, che si stringe e scende fino al parabrezza. Opachi: il tetto, la fascia bassa
  // delle pareti (con il corrimano sopra), le passerelle ai lati della pancia e la paratia dietro (portello con oblò e spie).
  // Colori fissi (la vista dalla nave è sempre nello spazio scuro).
  const COCK = { hull: "#2B3252", hull2: "#46518A", panel: "#171B31", trim: "#FF9A55", glow: "#3DDC97", glass: "#9AD6FF", off: "#3A3F55", light: "#BFEFFF", amber: "#FFC23D" };
  const cmat = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const cbas = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  // vetro: trasparente, senza scrittura di profondità (non nasconde il pianeta né le stelle), visto dai due lati
  const glassMat = (a) => cbas(COCK.glass, { transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide });
  const CM = { // materiali della cabina, creati una volta (la cabina si ricostruisce quando cambia l'altezza degli occhi)
    hull: cmat(COCK.hull, { side: THREE.DoubleSide }), panel: cmat(COCK.panel, { side: THREE.DoubleSide }), frame: cmat(COCK.hull2),
    trim: cmat(COCK.trim), light: cbas(COCK.light), amber: cbas(COCK.amber), glass: glassMat(0.06), belly: glassMat(0.09),
  };
  const UNIT = new THREE.BoxBufferGeometry(1, 1, 1); // travi e listelli: un cubo unitario scalato
  const cabinRoot = new THREE.Group();
  scene.add(cabinRoot);
  const cabin = new THREE.Group(); // ricostruito da buildCabin() all'altezza degli occhi di chi guarda
  cabinRoot.add(cabin);
  const cabLight = new THREE.HemisphereLight(0xcfd8ff, 0x20243a, 0.9);
  cabin.add(cabLight);
  // spia del motore sul leggio e sulla paratia: verdi quando un motore spinge (stepCabin)
  const engineLamp = new THREE.Mesh(new THREE.CircleBufferGeometry(0.018, 16), cbas(COCK.off));
  const engineGlow = new THREE.Mesh(new THREE.BoxBufferGeometry(0.07, 0.07, 0.02), cbas(COCK.off));
  const KEEP = new Set([UNIT, engineLamp.geometry, engineGlow.geometry]);
  const consoleG = new THREE.Group(); // il leggio (visibile come hudMesh: nel visore e per lo spettatore)
  let CAB = [], BOX = null, cabinHy = -1;
  const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
  function buildCabin(hy) {
    if (Math.abs(hy - cabinHy) < 0.02) return;
    cabinHy = hy;
    for (const ch of [...cabin.children]) if (ch !== cabLight) { cabin.remove(ch); ch.traverse((o) => { if (o.geometry && !KEEP.has(o.geometry)) o.geometry.dispose(); }); }
    for (const ch of [...consoleG.children]) consoleG.remove(ch);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const add = (m) => { cabin.add(m); return m; };
    // una trave (o un listello) da a a b, sezione t × t (o t × u)
    const beam = (a, b, t, m, u) => {
      _d.subVectors(b, a); const L = _d.length(), o = new THREE.Mesh(UNIT, m);
      o.scale.set(t, L, u || t); o.position.addVectors(a, b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(_up, _d.normalize());
      return add(o);
    };
    // pannelli: una geometria per materiale, quadrilateri [a, b, c, d]
    const Q = { hull: [], panel: [], glass: [], belly: [] };
    const quad = (k, a, b, c, d) => Q[k].push([a, b, c, d]);
    // la sezione: ottagono con pavimento largo 2·w0, pareti verticali a ±w1 tra c1 e H − c2, tetto largo 2·w2
    const H = hy + 0.7, w0 = 0.75, w1 = 1.1, w2 = 0.6, c1 = 0.45, c2 = 0.5, sillY = Math.max(c1 + 0.3, hy - 0.45), g = 0.42;
    const OCT = [[-w0, 0], [w0, 0], [w1, c1], [w1, H - c2], [w2, H], [-w2, H], [-w1, H - c2], [-w1, c1]];
    // le ordinate: dalla paratia dietro (z = 1.5) al muso (z = −2.25), che si stringe (sx) e scende (yb, ys)
    const SEC = [{ z: 1.5 }, { z: 0.75 }, { z: 0 }, { z: -0.75 }, { z: -1.25 }, { z: -2.25, sx: 0.5, yb: 0.3, ys: 0.6 }];
    const P = (k, x, y) => { const s = SEC[k]; return V(x * (s.sx || 1), (s.yb || 0) + y * (s.ys || 1), s.z); };
    const pt = (k, i) => P(k, OCT[i][0], OCT[i][1]);
    const NOSE = SEC.length - 2; // l'ultimo tratto, dal pieno al parabrezza, è tutto vetro (tranne la fronte del tetto)
    for (let k = 0; k < SEC.length - 1; k++) {
      const nose = k === NOSE;
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8, a = pt(k, i), b = pt(k, j), c = pt(k + 1, j), d = pt(k + 1, i);
        if (i === 4) { quad("hull", a, b, c, d); continue; }                       // tetto
        if (nose) { quad(i === 0 ? "belly" : "glass", a, b, c, d); continue; }
        if (i === 0) {                                                               // pavimento: passerelle e pancia di vetro
          quad("panel", a, P(k, -g, 0), P(k + 1, -g, 0), d);
          quad("belly", P(k, -g, 0), P(k, g, 0), P(k + 1, g, 0), P(k + 1, -g, 0));
          quad("panel", P(k, g, 0), b, c, P(k + 1, g, 0));
        } else if (i === 2 || i === 6) {                                             // pareti: fascia bassa opaca, vetro sopra
          const x = OCT[i][0], lo = i === 2 ? [c1, sillY] : [sillY, c1], hi = i === 2 ? [sillY, H - c2] : [H - c2, sillY];
          quad("hull", P(k, x, lo[0]), P(k, x, lo[1]), P(k + 1, x, lo[1]), P(k + 1, x, lo[0]));
          quad("glass", P(k, x, hi[0]), P(k, x, hi[1]), P(k + 1, x, hi[1]), P(k + 1, x, hi[0]));
        } else quad("glass", a, b, c, d);                                            // smussi: vetro
      }
    }
    // paratia dietro (opaca) e parabrezza davanti (vetro): ventagli sull'ottagono
    const fan = (k, key) => { const ctr = P(k, 0, H / 2); for (let i = 0; i < 8; i++) Q[key].push([ctr, pt(k, i), pt(k, (i + 1) % 8), ctr]); };
    fan(0, "hull"); fan(SEC.length - 1, "glass");
    for (const key in Q) {
      if (!Q[key].length) continue;
      const pos = [];
      for (const [a, b, c, d] of Q[key]) pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
      const m = add(new THREE.Mesh(geo, CM[key]));
      if (key === "glass" || key === "belly") m.renderOrder = 2;
    }
    // la struttura: un anello a ogni ordinata e un corrente lungo ogni spigolo; la cornice della pancia più larga
    for (let k = 0; k < SEC.length; k++) for (let i = 0; i < 8; i++) beam(pt(k, i), pt(k, (i + 1) % 8), 0.05, CM.frame);
    for (let k = 0; k < SEC.length - 1; k++) {
      for (let i = 0; i < 8; i++) beam(pt(k, i), pt(k + 1, i), 0.04, CM.frame);
      if (k < NOSE) for (const sx of [-1, 1]) {
        beam(P(k, sx * g, 0.012), P(k + 1, sx * g, 0.012), 0.07, CM.frame, 0.07);           // cornice della pancia
        beam(P(k, sx * (g + 0.06), 0.02), P(k + 1, sx * (g + 0.06), 0.02), 0.012, CM.light, 0.02); // luce lungo la cornice
        beam(P(k, sx * w1, sillY), P(k + 1, sx * w1, sillY), 0.05, CM.frame);                // davanzale
      }
    }
    // corrimano arancio lungo le pareti, sopra la fascia opaca, su piedini
    for (const sx of [-1, 1]) {
      const xr = sx * (w1 - 0.09), yr = sillY + 0.06;
      beam(V(xr, yr, 1.35), V(xr, yr, -1.15), 0.03, CM.trim);
      for (const z of [1.2, 0.4, -0.4, -1.0]) beam(V(sx * w1, yr, z), V(xr, yr, z), 0.02, CM.frame);
      // pannelli incassati nella fascia bassa, ognuno con una spia
      for (let k = 0; k < NOSE; k++) {
        const zc = (SEC[k].z + SEC[k + 1].z) / 2, len = Math.abs(SEC[k].z - SEC[k + 1].z) - 0.2, ph = sillY - c1 - 0.16;
        const p = add(new THREE.Mesh(UNIT, CM.panel)); p.scale.set(0.02, ph, len); p.position.set(sx * (w1 - 0.012), c1 + 0.08 + ph / 2, zc);
        const l = add(new THREE.Mesh(UNIT, k % 2 ? CM.amber : CM.light)); l.scale.set(0.012, 0.025, 0.06); l.position.set(sx * (w1 - 0.026), c1 + 0.08 + ph - 0.06, zc + len / 2 - 0.1);
      }
    }
    // passerelle: listelli antiscivolo di traverso
    for (let z = 1.35; z > -1.2; z -= 0.22) for (const sx of [-1, 1]) beam(V(sx * g + sx * 0.12, 0.008, z), V(sx * (w0 - 0.06), 0.008, z), 0.012, CM.frame, 0.03);
    // luce al centro del tetto
    beam(V(0, H - 0.015, 1.4), V(0, H - 0.015, -1.2), 0.08, CM.light, 0.01);
    // paratia: portello con oblò (scuro: dietro c'è la sala macchine) e spie, una è quella del motore
    const zb = SEC[0].z - 0.015, hh = Math.min(1.9, H - 0.35);
    for (const [a, b] of [[V(-0.38, 0.02, zb), V(-0.38, hh, zb)], [V(0.38, 0.02, zb), V(0.38, hh, zb)], [V(-0.38, hh, zb), V(0.38, hh, zb)]]) beam(a, b, 0.05, CM.trim, 0.03);
    const port = add(new THREE.Mesh(new THREE.TorusBufferGeometry(0.13, 0.025, 8, 32), CM.frame)); port.position.set(0, hy, zb - 0.01);
    const portIn = add(new THREE.Mesh(new THREE.CircleBufferGeometry(0.13, 32), CM.panel)); portIn.position.set(0, hy, zb - 0.005); portIn.rotation.y = Math.PI;
    engineGlow.position.set(0.62, hy + 0.05, zb - 0.01); add(engineGlow);
    for (let i = 0; i < 2; i++) { const l = add(new THREE.Mesh(UNIT, i ? CM.amber : CM.light)); l.scale.set(0.07, 0.07, 0.02); l.position.set(0.62, hy - 0.07 - i * 0.12, zb - 0.01); }
    // fuori, il minimo: due alette a freccia all'altezza del pavimento, visibili dai vetri bassi
    for (const sx of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(1.4, 1.0); sh.lineTo(1.4, 1.45); sh.lineTo(0, 1.8); sh.closePath();
      const geo = new THREE.ExtrudeBufferGeometry(sh, { depth: 0.04, bevelEnabled: false });
      geo.rotateX(Math.PI / 2); // la forma giace sul piano orizzontale: x verso l'esterno, y della forma → z (indietro)
      const fin = add(new THREE.Mesh(geo, CM.hull)); fin.scale.x = sx; fin.position.set(sx * 0.92, 0.22, -0.4);
      beam(V(sx * 2.32, 0.2, 0.62), V(sx * 2.32, 0.2, 1.03), 0.05, CM.trim);
    }
    // plancia: un leggio stretto davanti su un solo stelo, con il quadro strumenti (hudMesh) e la croce dei propulsori (padXR).
    // Solo nel visore (e per chi lo segue dal PC): sulla pagina letture e propulsori stanno sopra la scena.
    const eye = hy;
    const desk = new THREE.Mesh(new THREE.BoxBufferGeometry(1.0, 0.04, 0.36), CM.hull);
    desk.position.set(0.05, eye - 0.5, -0.56); desk.rotation.x = 0.32; consoleG.add(desk);
    const edge = new THREE.Mesh(new THREE.BoxBufferGeometry(1.02, 0.02, 0.025), CM.trim); edge.position.set(0.05, eye - 0.46, -0.39); consoleG.add(edge);
    const stem = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.025, 0.04, eye - 0.52, 10), CM.hull); stem.position.set(0.05, (eye - 0.52) / 2, -0.62); consoleG.add(stem);
    engineLamp.position.set(-0.4, eye - 0.455, -0.47); engineLamp.rotation.x = -Math.PI / 2 + 0.32; consoleG.add(engineLamp);
    cabin.add(consoleG);
    // oggetti liberi in cabina: galleggiano in assenza di peso e scivolano indietro quando il motore spinge
    BOX = { x: 0.45, y0: eye - 0.3, y1: eye + 0.25, z0: -0.85, z1: -0.6 };
    CAB = [0xff6a3d, 0xffc23d, 0x6e3fe0, 0x0f9a63].map((col, i) => {
      const m = new THREE.Mesh(new THREE.SphereBufferGeometry(0.02 + i * 0.005, 16, 12), cmat(col));
      m.position.set(-0.3 + i * 0.2, BOX.y0 + 0.1 + (i % 2) * 0.15, BOX.z0 + 0.05 + (i % 3) * 0.07);
      m.userData.v = new THREE.Vector3((i - 1.5) * 0.012, 0.01, 0.008 * (i % 2 ? 1 : -1));
      cabin.add(m);
      return m;
    });
  }
  buildCabin(anchor.hy);
  function stepCabin(dt, th, Fs) { // gli oggetti in cabina: galleggiano planando, scivolano indietro accendendo il motore
    const tm = Math.hypot(th[0], th[1]);
    let ax = 0, ay = 0, az = 0;
    if (tm > 1e-6) { const d = dirToShipLocal(Fs, th[0] / tm, th[1] / tm), k = Math.min(2, tm * 6); ax = -d[0] * k; ay = -d[1] * k; az = -d[2] * k; }
    engineLamp.material.color.set(tm > 1e-6 ? COCK.glow : COCK.off); engineGlow.material.color.set(tm > 1e-6 ? COCK.glow : COCK.off);
    for (const m of CAB) {
      const v = m.userData.v;
      v.x += ax * dt; v.y += ay * dt; v.z += az * dt; m.position.addScaledVector(v, dt);
      if (m.position.x < -BOX.x || m.position.x > BOX.x) { v.x *= -0.4; m.position.x = clamp(m.position.x, -BOX.x, BOX.x); }
      if (m.position.y < BOX.y0 || m.position.y > BOX.y1) { v.y *= -0.4; m.position.y = clamp(m.position.y, BOX.y0, BOX.y1); }
      if (m.position.z < BOX.z0 || m.position.z > BOX.z1) { v.z *= -0.4; m.position.z = clamp(m.position.z, BOX.z0, BOX.z1); }
    }
  }

  // ---------- la croce dei propulsori nel visore: sulla plancia (nave) o a portata di mano (dall'esterno) ----------
  // Si preme col dito (tocco), col pizzico o l'impugnatura sul tasto, o col raggio e il grilletto. Su = progrado,
  // giù = retrogrado, sinistra = radiale dentro, destra = radiale fuori: come la croce della pagina (W S A D).
  const padXR = new THREE.Group();
  padXR.visible = false;
  scene.add(padXR);
  const PK = { pro: [0, -0.06], retro: [0, 0.06], in: [-0.06, 0], out: [0.06, 0] }, PKS = 0.048;
  const padLegend = (function () {
    const cv = document.createElement("canvas"); cv.width = cv.height = 512;
    const tex = new THREE.CanvasTexture(cv);
    return { cv, tex };
  })();
  const plate = new THREE.Mesh(new THREE.BoxBufferGeometry(0.25, 0.014, 0.25), [cmat(COCK.hull), cmat(COCK.hull), new THREE.MeshBasicMaterial({ map: padLegend.tex }), cmat(COCK.hull), cmat(COCK.hull), cmat(COCK.hull)]);
  padXR.add(plate);
  const arrowGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(0, -0.013); sh.lineTo(0.012, 0.006); sh.lineTo(-0.012, 0.006); sh.closePath(); const g = new THREE.ShapeBufferGeometry(sh); g.rotateX(-Math.PI / 2); return g; })();
  const padKeys = {};
  for (const k in PK) {
    const g = new THREE.Group(), cap = new THREE.Mesh(new THREE.BoxBufferGeometry(PKS, 0.02, PKS), cmat("#E8EAF4")), ar = new THREE.Mesh(arrowGeo, cbas("#14123A"));
    ar.position.y = 0.0105;
    ar.rotation.y = { pro: 0, retro: Math.PI, in: Math.PI / 2, out: -Math.PI / 2 }[k];
    g.add(cap, ar); g.position.set(PK[k][0], 0.017, PK[k][1]); padXR.add(g);
    padKeys[k] = { g, cap };
  }
  function drawPadLegend() { // le etichette attorno ai tasti, sul piano della croce
    const c = padLegend.cv.getContext("2d"), W = 512;
    c.fillStyle = COCK.panel; c.fillRect(0, 0, W, W);
    c.strokeStyle = COCK.trim; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, W - 10);
    c.fillStyle = "#ECEBFF"; c.font = '700 34px "Space Mono", monospace'; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(t("thr.pro"), W / 2, 44); c.fillText(t("thr.retro"), W / 2, W - 44);
    c.save(); c.translate(44, W / 2); c.rotate(-Math.PI / 2); c.fillText(t("x.in"), 0, 0); c.restore();
    c.save(); c.translate(W - 44, W / 2); c.rotate(Math.PI / 2); c.fillText(t("x.out"), 0, 0); c.restore();
    padLegend.tex.needsUpdate = true;
  }
  drawPadLegend();
  const padOut = { p: new THREE.Vector3(0.3, 0.9, -0.4), th: 0 };
  function attachPad() {
    if (ui.view === "ship") { cabinRoot.add(padXR); padXR.position.set(0.4, anchor.hy - 0.46, -0.47); padXR.rotation.set(0.32, 0, 0); }
    else { scene.add(padXR); padXR.position.copy(padOut.p); padXR.rotation.set(0.5, padOut.th, 0, "YXZ"); }
  }
  const _pk = new THREE.Vector3();
  // il tasto sotto un punto (mondo): entro il tasto in pianta e poco sopra (tocco) o sotto (pressione)
  function padKeyAt(p, margin) {
    if (!padXR.visible) return null;
    _pk.copy(p); padXR.worldToLocal(_pk);
    if (_pk.y < -0.01 || _pk.y > 0.045) return null;
    for (const k in PK) if (Math.abs(_pk.x - PK[k][0]) < PKS / 2 + margin && Math.abs(_pk.z - PK[k][1]) < PKS / 2 + margin) return k;
    return null;
  }
  function padKeyRay(s) { // il raggio del controller sul piano della croce
    if (!padXR.visible) return null;
    padXR.updateMatrixWorld(true);
    _pn.set(0, 1, 0).transformDirection(padXR.matrixWorld); _po.setFromMatrixPosition(padXR.matrixWorld).addScaledVector(_pn, 0.027);
    _pl.setFromNormalAndCoplanarPoint(_pn, _po); _ray.set(s.rayO, s.rayD);
    if (!_ray.intersectPlane(_pl, _ph) || _ph.distanceTo(s.rayO) > 3) return null;
    _ph.addScaledVector(_pn, -0.01);
    return padKeyAt(_ph, 0.006);
  }
  function updatePadXR() {
    const locked = S.phase !== "flying" || sim.progBurning();
    for (const k in padKeys) {
      const on = held.has(k), off = locked || radialLocked(k), K = padKeys[k];
      K.g.position.y = on ? 0.009 : 0.017;
      K.cap.material.color.set(on ? C.thr : off ? "#6A6F86" : "#E8EAF4");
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

  // ---------- quadro strumenti e camera di bordo nel visore ----------
  // Il quadro del visore è un canvas fuori pagina (letture e barre in 640 × 360); la pagina ha le sue letture
  // (.readout) e le sue barre (#ebars, drawPage). La camera di bordo invece è lo stesso canvas della pagina.
  const HUD = { W: 640, H: 360, MPP: 0.0006 }, hudCanvas = document.createElement("canvas");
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
      hudMesh.position.set(-0.08, anchor.hy - 0.33, -0.66);
      hudMesh.rotation.set(-0.42, 0, 0);
    } else {
      scene.add(hudMesh);
      hudMesh.position.copy(hudOut.p);
      hudMesh.rotation.copy(hudOut.r);
    }
    pipMesh.position.copy(hudOut.p); pipMesh.position.y += 0.25;
    pipMesh.rotation.copy(hudOut.r);
    attachPad();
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
    sun.intensity = LIGHTS[name][0]; ambient.intensity = LIGHTS[name][1];
    atmoMat.uniforms.col.value.set(name === "dark" ? "#7FC4FF" : "#4E9BEA"); atmoMat.uniforms.k.value = name === "dark" ? 1.1 : 0.9;
    hudSig = ""; camSig = ""; pageSig = ""; oKey = ""; lastSigO = "";
    winPal.C = C; winPal.name = name; win.paint();
    updateBackground();
    if (xr) xr.repaintSpectator();
  }

  // ---------- fotogramma: stato fisico -> scena ----------
  let F = null, lastSigO = "";
  let camSig = ""; // ultimo stato disegnato nella camera di bordo (quello del quadro è hudSig)
  let hudSig = "";
  function frameState() {
    const q = sim.viewState(), I = CORE.info(q.x, q.y, q.vx, q.vy, q.pad);
    // prima del lancio, col programma di spinta, l'orbita prevista è quella dopo lo spegnimento (come nel 2D)
    const pe = S.phase === "prep" && S.mode === "program" && S.preview ? S.preview.end : null;
    const Io = pe ? CORE.info(pe.x, pe.y, pe.vx, pe.vy, pe.pad) : I;
    const K = CORE.conic(Io, Io.type === "hyperbola" || Io.type === "parabola" ? 20 : 40);
    return { q, I: pe ? Io : I, Io, K, cmd: q.cmd.k && q.cmd.a > 0 ? q.cmd : null, atEnd: sim.atEnd() };
  }
  // nella vista dalla nave i nastri passano per la testa di chi guarda: si tagliano attorno alla nave
  const CUT = 0.012; // unità di R (circa 3,6 m alla scala della nave)
  function cutNear(polys, q, rad) {
    const out = [];
    for (const poly of polys) {
      let cur = [];
      for (const p of poly) { if (Math.hypot(p[0] - q.x, p[1] - q.y) < rad) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(p); }
      if (cur.length > 1) out.push(cur);
    }
    return out;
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
    if (ui.view === "ship") { // la coda vicino alla nave non si disegna (passerebbe per la testa)
      let m = trail.pts.length;
      while (m > 0 && Math.hypot(trail.pts[m - 1][0] - q.x, trail.pts[m - 1][1] - q.y) < CUT) m--;
      trailRib.setPoly(trail.pts.slice(0, m), Math.min(from, Math.max(0, m - 1)), w);
      return;
    }
    trail.pts.push([q.x, q.y]); trailRib.setPoly(trail.pts, from, w); trail.pts.pop();
  }
  function updateWorld(dt) {
    const { q, I, K, cmd } = F, shipView = ui.view === "ship";
    updateTower();
    updateHandles();
    if (padXR.visible) updatePadXR();
    if (!reduceMotion) cloudMesh.rotation.y += dt * 0.012;
    grid.visible = S.show.grid;
    const RWv = shipView ? RW * 0.3 : RW;
    const sig = ui.view + "|" + q.t + "|" + S.cur + "|" + S.hold + "|" + S.show.orbit + "|" + S.show.trail + "|" + S.phase + "|" + sim.H.n + "|" + palName;
    if (sig !== lastSigO) {
      lastSigO = sig;
      orbitRib.mesh.visible = S.show.orbit && K.pts.length > 1;
      const Io = F.Io;
      if (orbitRib.mesh.visible && (orbitChanged(Io, RWv) || shipView)) {
        let polys = dashPolyline(K.pts.filter((p) => Math.hypot(p[0], p[1]) <= 40), 0.1, 0.06);
        if (shipView) polys = cutNear(polys, q, CUT);
        orbitRib.set(polys, RWv); orbitMat.color.set(Hud.orbitColor(Io, C));
      }
      // la salita prevista del programma di spinta (prima del lancio)
      progRib.mesh.visible = S.phase === "prep" && S.mode === "program" && !!S.preview && !shipView;
      if (progRib.mesh.visible) progRib.set([S.preview.pts], RWv * 0.9);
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
      buildCabin(anchor.hy);
      const Fs = placeShipFrame(q, I);
      stepCabin(dt, th, Fs);
      const d = dirToShipLocal(Fs, q.vx / (v || 1), q.vy / (v || 1)), D = 400;
      navPro.position.set(d[0] * D, anchor.hy + d[1] * D, d[2] * D); navPro.scale.setScalar(D * 0.09);
      navRetro.position.set(-d[0] * D, anchor.hy - d[1] * D, -d[2] * D); navRetro.scale.setScalar(D * 0.09);
    }
  }

  // ---------- azioni (le stesse da schermo, dalla finestra, dal menu del palmo e dai tasti) ----------
  const held = new Set(); // propulsori premuti (pagina, finestra, levetta, tastiera)
  // acceso solo se la simulazione lo accetta (prima del lancio, durante il programma di spinta, radiali bloccati: un messaggio)
  function holdStart(name) { if (held.has(name)) return; sim.thrDown(name, performance.now()); if (sim.thrHeld(name)) held.add(name); }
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
    mode: (m) => { sim.setMode(m); resetCaches(); save(); },
    progReset: () => { S.prog = OrbitSim.PROG0(); sim.launchChanged(); resetCaches(); save(); },
    burn: (d) => { S.prog.burn = clamp(Math.round((S.prog.burn + d) * 10) / 10, OrbitSim.PROG_LIM.burn[0], OrbitSim.PROG_LIM.burn[1]); sim.launchChanged(); resetCaches(); save(); },
    recentre: () => xr.recentre(),
  };
  const playKey = () => (S.phase === "prep" ? "launch" : S.playing ? "pause" : "play");
  const playIcon = () => (S.phase === "prep" ? "launch" : S.playing ? "pause" : "play");
  // un messaggio: un avviso sulla pagina, il piè della finestra nel visore (la pagina lì non si vede)
  function say(msg) { ui.msg = msg; ui.msgUntil = performance.now() + 4000; if (!ui.xr) toast(msg); }
  function evText(e) { return e.k === "ev.goal" ? t("ev.goal", { title: t("m" + e.p.id + ".title") }) : t(e.k, e.p || undefined); }

  // ---------- link e salvataggio ----------
  const stateQuery = () => `h=${+S.h.toFixed(3)}&v=${+S.v.toFixed(4)}&a=${+(+S.ang).toFixed(1)}&l=${S.level}` + (S.mode === "program" ? "&m=p" : "");
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const q = new URLSearchParams((h || "").replace(/^#/, ""));
    if (!q.has("h") && !q.has("v")) return null;
    return { h: parseFloat(q.get("h")), v: parseFloat(q.get("v")), ang: parseFloat(q.get("a")), level: parseInt(q.get("l"), 10), prog: q.get("m") === "p" };
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => store.set("state", JSON.stringify({ level: S.level, h: S.h, v: S.v, ang: S.ang, planet: S.planet, mode: S.mode, prog: S.prog, done: [...sim.done] })), 300);
  }
  function share() { try { navigator.clipboard.writeText(shareUrl()).then(() => toast(t("copied"), { kind: "ok" }), () => {}); } catch (e) { /* niente appunti */ } }

  // ---------- grafici del programma di spinta: a(t) e θ(t), a tratti lineari (pagina e finestra) ----------
  const PG = { a: { lo: 0, hi: 3.2, ticks: [0, 1, 2, 3] }, th: { lo: -5, hi: 95, ticks: [0, 45, 90] } };
  const mixHex = (a, b, k) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((x, i) => Math.round(x * k + B[i] * (1 - k)).toString(16).padStart(2, "0")).join(""); };
  function progGeom(key, x, y, w, h, sc, head) { // head: una striscia in alto per il titolo (finestra)
    const P = PG[key], L0 = x + 34 * sc, R0 = x + w - 12 * sc, T0 = y + (head ? 30 : 10) * sc, B0 = y + h - 22 * sc;
    return { L: L0, R: R0, T: T0, B: B0, X: (u) => L0 + u * (R0 - L0), Y: (v) => T0 + ((P.hi - v) / (P.hi - P.lo)) * (B0 - T0), U: (px) => (px - L0) / (R0 - L0), V: (py) => P.hi - ((py - T0) / (B0 - T0)) * (P.hi - P.lo) };
  }
  // sc: scala dei caratteri e dei punti (1 = pagina); sel: indice del punto preso; title: il titolo dentro al grafico (finestra)
  function drawProgPlot(c, key, x, y, w, h, sc, sel, title) {
    const P = PG[key], g = progGeom(key, x, y, w, h, sc, !!title), pts = S.prog[key];
    c.save();
    c.fillStyle = C.card; c.fillRect(x, y, w, h);
    c.font = `600 ${Math.round(11 * sc)}px "Space Mono", monospace`; c.textBaseline = "middle"; c.textAlign = "right";
    c.lineWidth = Math.max(1, sc); c.strokeStyle = mixHex(C.ink, C.card, 0.16); c.fillStyle = C.muted;
    for (const tv of P.ticks) { const yy = g.Y(tv); c.beginPath(); c.moveTo(g.L, yy); c.lineTo(g.R, yy); c.stroke(); c.fillText(String(tv) + (key === "th" ? "°" : ""), g.L - 5 * sc, yy); }
    if (key === "a") { // la gravità alla rampa: sotto questa linea la nave non si stacca
      const gr = 1 / ((1 + S.h) * (1 + S.h)), yy = g.Y(gr);
      c.strokeStyle = C["c-crash"]; c.setLineDash([5 * sc, 4 * sc]); c.lineWidth = 1.5 * sc; c.beginPath(); c.moveTo(g.L, yy); c.lineTo(g.R, yy); c.stroke(); c.setLineDash([]);
      c.fillStyle = C["c-crash"]; c.textAlign = "right"; c.fillText("g", g.R - 4 * sc, yy - 8 * sc);
    }
    c.fillStyle = C.muted; c.textAlign = "left"; c.fillText("t = 0", g.L, g.B + 12 * sc);
    c.textAlign = "right"; c.fillText("t = " + fmtNum(S.prog.burn, 1), g.R, g.B + 12 * sc);
    if (title) { c.fillStyle = C.ink; c.textAlign = "left"; c.font = `700 ${Math.round(12 * sc)}px "Space Mono", monospace`; c.fillText(title, x + 12 * sc, y + 15 * sc); }
    c.strokeStyle = C.thr; c.lineWidth = 2.5 * sc; c.beginPath();
    pts.forEach((q, i) => { const xx = g.X(q[0]), yy = g.Y(q[1]); i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }); c.stroke();
    const d = 6 * sc;
    pts.forEach((q, i) => { const xx = g.X(q[0]), yy = g.Y(q[1]); c.fillStyle = i === sel ? C.tile2 : C.card; c.strokeStyle = C.ink; c.lineWidth = 2 * sc; c.fillRect(xx - d, yy - d, 2 * d, 2 * d); c.strokeRect(xx - d, yy - d, 2 * d, 2 * d); });
    c.restore();
    return g;
  }
  // un punto vicino (px, py) entro r, o -1
  function progFind(key, g, px, py, r) { let best = -1, bd = r; S.prog[key].forEach((q, i) => { const d = Math.hypot(g.X(q[0]) - px, g.Y(q[1]) - py); if (d < bd) { bd = d; best = i; } }); return best; }

  // ---------- finestra flottante (kit/xr/window.js) ----------
  const L = XRW.L;
  const radialLocked = (id) => (id === "out" || id === "in") && !sim.feat("radial");
  const thrLocked = (id) => radialLocked(id) || S.phase !== "flying" || sim.progBurning();
  const IC_ARROW = { pro: '<path d="M5 15l7-7 7 7"/>', retro: '<path d="M5 9l7 7 7-7"/>', in: '<path d="M15 5l-7 7 7 7"/>', out: '<path d="M9 5l7 7-7 7"/>' };
  const THR_LBL = { pro: "thr.pro", retro: "thr.retro", in: "x.in", out: "x.out" };
  const winHeld = {}; // propulsore → la sorgente che lo tiene premuto nella finestra
  // la croce dei propulsori nella scheda Volo (a sinistra), come la croce della pagina
  const PADC = { x: L.pad + (2 * L.colW - L.gap) / 2, y: 280, w: 150, h: 80, step: 88 };
  const padBox = { pro: [0, 0], in: [-1, 1], out: [1, 1], retro: [0, 2] };
  function thrArea(id) {
    const [cx, ry] = padBox[id];
    return {
      id: "thr:" + id, kind: "area", tab: "fly", box: { x: PADC.x - PADC.w / 2 + cx * (PADC.w + 8), y: PADC.y + ry * PADC.step, w: PADC.w, h: PADC.h },
      // il tasto del kit (bordo, pieno, attenuato) con la freccia sopra e il nome sotto, come un tasto di una croce
      draw: (c, it) => {
        const on = held.has(id), off = thrLocked(id);
        win.drawBtn(c, it, { on, off });
        const fg = on ? C.card : C.ink;
        c.save(); if (off) c.globalAlpha = 0.4;
        drawIcon(c, kit.icon(IC_ARROW[id]), it.x + it.w / 2 - 15, it.y + 8, 30, fg);
        c.fillStyle = fg; c.font = '700 19px "Space Mono", monospace'; c.textAlign = "center"; c.textBaseline = "alphabetic";
        c.fillText(t(THR_LBL[id]), it.x + it.w / 2, it.y + it.h - 12, it.w - 16);
        c.restore();
      },
      // il primo tocco accende (o dà un passo di Δv, se si lascia subito): si spegne quando la sorgente lascia l'area
      onTouch: (px, py, s) => { if (!winHeld[id]) { winHeld[id] = s; holdStart(id); } },
    };
  }
  // i grafici del programma nella finestra: si toccano e trascinano i punti; un tocco altrove aggiunge un punto;
  // un punto trascinato fuori dal grafico (sopra o sotto) si toglie; ◀ ▶ in basso a destra cambiano la durata
  const progTouch = {}; // indice della sorgente → { key, i, out, burn }
  const PGB = { a: { x: L.pad, y: 390, w: 2 * L.colW - L.gap, h: 156 }, th: { x: L.pad + 2 * L.colW, y: 390, w: 2 * L.colW - L.gap, h: 156 } }, PSC = 1.6;
  function progArea(key) {
    const box = PGB[key];
    return {
      id: "prog:" + key, kind: "area", tab: "launch", box, show: () => S.mode === "program",
      draw: (c, it) => {
        const st = Object.values(progTouch).find((p) => p.key === key);
        drawProgPlot(c, key, it.x, it.y, it.w, it.h, PSC, st ? st.i : -1, t(key === "a" ? "prog.aS" : "prog.thS"));
        c.strokeStyle = C.ink; c.lineWidth = 4; c.strokeRect(it.x + 2, it.y + 2, it.w - 4, it.h - 4);
        if (key === "th") { // ◀ durata ▶ nella striscia del titolo
          const yy = it.y + 15 * PSC, xr0 = it.x + it.w;
          c.fillStyle = C.ink; c.font = '700 24px "Space Mono", monospace'; c.textBaseline = "middle"; c.textAlign = "center";
          c.fillText("◀", xr0 - 160, yy); c.fillText("▶", xr0 - 26, yy);
          c.font = '600 19px "Space Mono", monospace'; c.fillText("t = " + fmtNum(S.prog.burn, 1), xr0 - 93, yy);
        }
      },
      onTouch: (px, py, s) => {
        const g = progGeom(key, box.x, box.y, box.w, box.h, PSC, true);
        let st = progTouch[s.i];
        if (!st || st.key !== key) {
          if (key === "th" && py < g.T && px > box.x + box.w - 190) { ACT.burn(px < box.x + box.w - 93 ? -0.5 : 0.5); progTouch[s.i] = { key, i: -1, burn: true }; win.invalidate(); return; }
          let i = progFind(key, g, px, py, 34);
          if (i < 0) i = sim.progAdd(key, g.U(px));
          progTouch[s.i] = st = { key, i, out: false };
          buzz(s, 0.3, 20);
        }
        if (st.burn || st.i < 0) return;
        const pts = S.prog[key];
        st.out = st.i > 0 && st.i < pts.length - 1 && (py > g.B + 14 || py < g.T - 4); // sul bordo: si toglie al rilascio
        sim.progSet(key, st.i, g.U(px), key === "a" ? Math.round(g.V(py) * 20) / 20 : Math.round(g.V(py)));
        resetCaches(); win.invalidate();
      },
    };
  }
  const sl = (o) => Object.assign({ step: 0.01 }, o);
  const cannon = () => S.mode === "cannon";
  const items = [
    // su ogni scheda: Lancia/Avvia (l'unico pulsante in accento), Azzera e la vista dalla nave
    { id: "play", focal: true, box: XRW.at(0, 0, 2), label: () => t(playKey()), icon: playIcon },
    { id: "reset", box: XRW.at(2, 0), label: () => t("reset"), icon: "reset" },
    { id: "view", box: XRW.at(3, 0), label: () => t("view.ship"), icon: IC_SHIP, on: () => ui.view === "ship" },
    // Lancio: altezza e modalità; cannone: velocità e angolo, v circolare e v di fuga; programma: i due grafici
    { id: "slH", kind: "slider", tab: "launch", box: XRW.half(0, 1), slider: sl({ lbl: "p.h", min: 0, max: 1.5, def: 0.5, get: () => S.h, set: (v) => setLaunch("h", v), fmt: (v) => "h = " + fmtNum(v, 2, "R") }) },
    { id: "mode:cannon", tab: "launch", box: Object.assign(XRW.seg(0, 2, 1, 2), { y: 293 }), label: () => t("mode.cannon"), on: cannon },
    { id: "mode:program", tab: "launch", box: Object.assign(XRW.seg(1, 2, 1, 2), { y: 293 }), label: () => t("mode.progS"), on: () => !cannon(), off: () => !sim.feat("program") },
    { id: "slV", kind: "slider", tab: "launch", show: cannon, box: Object.assign(XRW.half(0, 1), { y: 392 }), slider: sl({ lbl: "p.v", min: 0, max: 1.6, def: 0, get: () => S.v, set: (v) => setLaunch("v", v), fmt: (v) => "v = " + fmtNum(v, 2) }) },
    { id: "slA", kind: "slider", tab: "launch", show: cannon, box: Object.assign(XRW.half(1, 1), { y: 392 }), slider: sl({ lbl: "p.ang", min: -10, max: 90, step: 1, def: 0, get: () => +S.ang, set: (v) => setLaunch("ang", v), fmt: (v) => fmtNum(v, 0) + "°" }) },
    { id: "vc", tab: "launch", show: cannon, box: Object.assign(XRW.at(0, 0), { y: 476 }), label: () => t("vc") },
    { id: "vesc", tab: "launch", show: cannon, box: Object.assign(XRW.at(1, 0), { y: 476 }), label: () => t("vesc") },
    progArea("a"),
    progArea("th"),
    // Volo: la croce dei propulsori (tenuti premuti) e il Δv usato al centro; a destra il tempo, la velocità, il passo
    thrArea("pro"), thrArea("retro"), thrArea("in"), thrArea("out"),
    { id: "dvhub", tab: "fly", kind: "label", box: { x: PADC.x - PADC.w / 2, y: PADC.y + PADC.step, w: PADC.w, h: PADC.h }, label: () => "Δv " + num(F ? F.q.dv : 0, 3) },
    { id: "slT", kind: "slider", tab: "fly", box: { x: L.pad + 2 * L.colW, y: 278, w: 2 * L.colW - L.gap, h: L.slh }, slider: { lbl: "p.time", min: 0, max: 1, step: 0.001, def: 1, get: () => (sim.H.n > 1 ? S.cur / (sim.H.n - 1) : 0), set: scrub, fmt: () => "t = " + num(F ? F.q.t : 0, 2) } },
    { id: "slower", tab: "fly", box: { x: L.pad + 2 * L.colW, y: 396, w: 150, h: L.bh }, tri: -1, off: () => S.speed === SPEEDS[0] },
    { id: "speed", tab: "fly", kind: "label", box: { x: L.pad + 2 * L.colW + 163, y: 396, w: 150, h: L.bh }, label: () => spdText(S.speed) },
    { id: "faster", tab: "fly", box: { x: L.pad + 2 * L.colW + 326, y: 396, w: 150, h: L.bh }, tri: 1, off: () => S.speed === SPEEDS[SPEEDS.length - 1] },
    { id: "step", tab: "fly", box: { x: L.pad + 2 * L.colW, y: 478, w: 2 * L.colW - L.gap, h: 66 }, label: () => t("step"), icon: "step" },
    // Mostra: vettori, traiettorie, strumenti
    ...["vel", "grav", "thr", "net", "orbit", "trail", "ghosts", "strobe", "bars", "cam", "grid"].map((k, i) => ({
      id: "show:" + k, tab: "show", box: XRW.at(i % 4, 1 + Math.floor(i / 4)), label: () => t("show." + k), on: () => !!S.show[k], off: () => k === "strobe" && !sim.feat("kepler"),
    })),
    { id: "ghostclear", tab: "show", box: XRW.at(3, 3), label: () => t("ghostclear"), icon: "reset" },
    // Altro: livello, frecce, spinta e passo di Δv, pianeta vero (livello 3), programma iniziale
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
    if (id.startsWith("mode:")) { ACT.mode(id.slice(5)); return "on"; }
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
    sig: () => [S.phase, S.playing, S.h, S.v, S.ang, S.mode, JSON.stringify(S.prog), S.speed, S.cur, S.level, S.scale, S.tl, S.dvStep, S.planet, JSON.stringify(S.show), [...held].join(), ui.view,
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
  // la maniglia di lancio più vicina a una mano (3,5 cm) o sul raggio del controller (2,5 cm attorno)
  const _hp = new THREE.Vector3(), _hq = new THREE.Vector3();
  function handleNearPoint(p) {
    let best = null, bd = 0.035;
    for (const k in HANDLES) { const h = HANDLES[k]; if (!h.visible) continue; h.getWorldPosition(_hp); const d = _hp.distanceTo(p); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  function handleFor(s) {
    const k = handleNearPoint(s.kind === "hand" ? s.pos : s.tip);
    if (k) return { k, ray: false };
    if (!hasRay(s)) return null; // un controller, o una mano che punta (kit/xr/pointer.js)
    let best = null, bd = 0.025, bt = 0;
    for (const k2 in HANDLES) {
      const h = HANDLES[k2]; if (!h.visible) continue; h.getWorldPosition(_hp);
      const tt = _hq.copy(_hp).sub(s.rayO).dot(s.rayD); if (tt <= 0) continue;
      const d = _hq.copy(s.rayO).addScaledVector(s.rayD, tt).distanceTo(_hp);
      if (d < bd) { bd = d; best = k2; bt = tt; }
    }
    return best ? { k: best, ray: true, d: bt } : null;
  }
  const aimed = { id: null, d: 0 }; // il bersaglio del raggio, riusato
  const padPoke = {}; // sorgente → tasto premuto col dito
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
      // la croce dei propulsori, dall'esterno: in basso a destra, all'altezza delle mani
      padOut.p.copy(f.pos).addScaledVector(f.d, 0.36).addScaledVector(f.right, 0.24); padOut.p.y = Math.max(0.5, f.hy - 0.5); padOut.th = f.th;
      buildCabin(f.hy);
      attachHud();
    },
    start: (mode) => {
      ui.xr = mode; applyPalette("dark");
      releaseAll();
      setView(mode === "vr" ? "ship" : "planet"); // VR: dalla nave; AR: dall'esterno, sul tavolo
      padXR.visible = true; attachPad();
      updateBackground();
    },
    end: () => {
      ui.xr = null; releaseAll(); stick.name = null;
      for (const k in winHeld) delete winHeld[k];
      setView("planet");
      anchor.x = anchor.z = anchor.th = 0; anchor.hy = 1.35;
      cabinRoot.position.set(0, 0, 0); cabinRoot.rotation.set(0, 0, 0);
      frameRoot.position.copy(HOME); frameRoot.quaternion.identity(); frameRoot.scale.setScalar(FRAME_SCALE);
      hudMesh.visible = pipMesh.visible = padXR.visible = false;
      handle.drag = handle.hot = null;
      for (const k in padPoke) delete padPoke[k];
      for (const k in progTouch) delete progTouch[k];
      applyPalette(isDark() ? "dark" : "light"); resize(); syncDom();
    },
    // l'ordine: un tasto della croce, una maniglia di lancio, poi il pianeta (la base)
    grab: (s) => {
      const k = padKeyAt(s.kind === "hand" ? s.tip : s.pos, 0.01) || (hasRay(s) ? padKeyRay(s) : null);
      if (k) { holdStart(k); return "pad:" + k; }
      const h = handleFor(s);
      if (h) { s.hRay = h.ray; handle.drag = h.k; return "h:" + h.k; }
      return nearBase(s.pos) ? "base" : null;
    },
    move: (s) => {
      if (!s.eng || !s.eng.startsWith("h:")) return;
      let p;
      if (s.hRay) { p = rayToOrbitPlane(s.rayO, s.rayD); if (p && s.target) s.target.d = planeD; }
      else { world.updateMatrixWorld(true); p = world.worldToLocal(_hw.copy(s.pos)); }
      if (p) dragHandle(s.eng.slice(2), p.x, p.y);
    },
    release: (s) => {
      if (s.eng && s.eng.startsWith("pad:")) holdEnd(s.eng.slice(4));
      if (s.eng && s.eng.startsWith("h:")) { handle.drag = null; save(); }
      return false;
    },
    // il raggio: un tasto della croce o una maniglia di lancio (il cursore ci si ferma sopra)
    aim: (s) => {
      const k = padKeyRay(s);
      if (k) { aimed.id = "pad:" + k; aimed.d = _ph.distanceTo(s.rayO); return aimed; }
      const h = handleFor(s);
      if (!h || !h.ray) return null;
      aimed.id = "h:" + h.k; aimed.d = h.d;
      return aimed;
    },
    direct: (s) => !!padKeyAt(s.tip, 0.03), // il dito sulla croce: preme, non punta
    near: (p) => { const k = handleNearPoint(p); return k ? "h:" + k : nearBase(p) ? "base" : null; },
    after: (near) => {
      handle.hot = near["h:hH"] ? "hH" : near["h:hV"] ? "hV" : handle.drag;
      // la croce col dito: il polpastrello dentro un tasto lo tiene premuto, uscendo si rilascia
      for (const s of xr.SRC) {
        const was = padPoke[s.i] || null;
        const k = s.active && s.kind === "hand" && !s.eng ? padKeyAt(s.tip, 0) : null;
        if (k !== was) { if (was) holdEnd(was); if (k) { holdStart(k); buzz(s, 0.5, 30); } padPoke[s.i] = k; }
      }
      // i grafici del programma: finito il trascinamento, un punto portato sul bordo si toglie
      for (const i in progTouch) {
        const s = xr.SRC[i], st = progTouch[i];
        if (s && s.active && s.eng === "area" && s.area && s.area.id === "prog:" + st.key) continue;
        if (st.out && st.i > 0) sim.progDel(st.key, st.i);
        delete progTouch[i]; resetCaches(); save(); win.invalidate();
      }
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
    sync: {
      sig: () => {
        const q = F && F.q;
        return [ui.view, S.phase, S.playing, S.level, S.scale, S.planet, S.mode, S.speed, S.h.toFixed(3), S.v.toFixed(3), S.ang.toFixed(1),
          S.cur, JSON.stringify(S.show), q ? `${q.x.toFixed(3)},${q.y.toFixed(3)},${q.t.toFixed(2)}` : ""].join("|");
      },
      get: () => {
        const snap = sim.snapshot();
        // Keep payload small by sending the current point + downsampled trail (at most 120 points) when flying
        const n = sim.H.n, stride = Math.max(1, Math.floor(n / 120)), pts = [];
        for (let i = 0; i < n; i += stride) pts.push(sim.H.get(i));
        if (n > 0 && (n - 1) % stride !== 0) pts.push(sim.H.get(n - 1));
        return {
          view: ui.view, level: S.level, scale: S.scale, planet: S.planet, speed: S.speed, show: Object.assign({}, S.show),
          S: snap.S, pts,
        };
      },
      apply: (st) => {
        if (st.level !== undefined && st.level !== S.level) sim.setLevel(st.level);
        if (st.scale && st.scale !== S.scale) S.scale = st.scale;
        if (st.planet && st.planet !== S.planet) S.planet = st.planet;
        if (Number.isFinite(st.speed)) S.speed = st.speed;
        if (st.show) Object.assign(S.show, st.show);
        if (st.view && st.view !== ui.view) setView(st.view);
        if (st.S) {
          Object.assign(S, st.S);
          if (Array.isArray(st.pts) && st.pts.length) {
            const H = sim.H;
            H.n = 0;
            for (const q of st.pts) H.push(q.t, q.x, q.y, q.vx, q.vy, q.dv, q.W, q.cmd ? 1 : 0);
            S.cur = Math.min(S.cur, Math.max(0, H.n - 1));
          }
          sim.updatePreview();
          resetCaches();
        }
        syncDom();
      },
      placeCamera: () => desktopCamera(),
    },
  });

  onTheme((dark) => { if (!ui.xr) applyPalette(dark ? "dark" : "light"); });

  // ---------- schermo: camera (dall'esterno orbita attorno al pianeta, dalla nave sguardo libero), tastiera ----------
  const dcam = { yaw: 0.35, pitch: 0.2, dist: 1.5, lyaw: 0, lpitch: -0.32 }; // dalla nave: un po' in basso, verso il ponte di vetro e il pianeta
  const cv = $("cv");
  {
    let down = null;
    // le maniglie di lancio: la più vicina al puntatore sullo schermo (entro 22 px)
    const _sp = new THREE.Vector3(), rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function handleAtScreen(e) {
      const r = cv.getBoundingClientRect(); let best = null, bd = 22;
      for (const k in HANDLES) {
        const h = HANDLES[k]; if (!h.visible) continue;
        h.getWorldPosition(_sp).project(camera); if (_sp.z > 1) continue;
        const d = Math.hypot((_sp.x * 0.5 + 0.5) * r.width - (e.clientX - r.left), (-_sp.y * 0.5 + 0.5) * r.height - (e.clientY - r.top));
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    }
    function dragTo(e) {
      const r = cv.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rc.setFromCamera(ndc, camera);
      const p = rayToOrbitPlane(rc.ray.origin, rc.ray.direction);
      if (p) dragHandle(handle.drag, p.x, p.y);
    }
    cv.addEventListener("pointerdown", (e) => {
      if (renderer.xr.isPresenting) return;
      handle.drag = handleAtScreen(e);
      down = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* puntatore già finito */ } cv.classList.add("held");
    });
    cv.addEventListener("pointermove", (e) => {
      if (renderer.xr.isPresenting) return;
      if (!down) { const k = handleAtScreen(e); if (k !== handle.hot) { handle.hot = k; cv.classList.toggle("hot", !!k); } return; }
      if (handle.drag) { dragTo(e); return; }
      const dx = e.clientX - down[0], dy = e.clientY - down[1];
      down = [e.clientX, e.clientY];
      if (ui.view === "planet") { dcam.yaw -= dx * 0.006; dcam.pitch = clamp(dcam.pitch + dy * 0.006, -1.4, 1.4); }
      else { dcam.lyaw -= dx * 0.004; dcam.lpitch = clamp(dcam.lpitch - dy * 0.004, -1.4, 1.4); }
      document.querySelector(".hint")?.classList.add("away");
    });
    const up = () => { if (handle.drag) save(); down = null; handle.drag = null; cv.classList.remove("held"); };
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
  for (const b of document.querySelectorAll("#viewSeg button")) {
    b.insertAdjacentHTML("afterbegin", kit.icon(b.dataset.v === "ship" ? IC_SHIP : IC_PLANET));
    b.addEventListener("click", () => setView(b.dataset.v));
  }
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
  // propulsori della pagina: una croce da videogioco nella scheda Volo e una piccola sulla scena (in volo).
  // Premuto = acceso, un tocco breve = un passo di Δv; i tasti W S A D fanno lo stesso.
  const PADKEYS = [["pro", "W"], ["in", "A"], ["out", "D"], ["retro", "S"]];
  function buildPad(box) {
    box.innerHTML = PADKEYS.map(([k, key]) => `<button class="pk" type="button" data-thr="${k}" aria-label="${t(THR_LBL[k])} (${key})">${kit.icon(IC_ARROW[k])}<span class="lbl">${t(THR_LBL[k])}</span><kbd>${key}</kbd></button>`).join("") + `<div class="hub"><span></span></div>`;
    box.setAttribute("role", "group"); box.setAttribute("aria-label", t("thr.pad"));
    for (const b of box.querySelectorAll("[data-thr]")) {
      const name = b.dataset.thr;
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* puntatore già finito */ } holdStart(name); syncPad(); });
      const up = () => { holdEnd(name); syncPad(); };
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
      b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); holdStart(name); syncPad(); } });
      b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") { holdEnd(name); syncPad(); } });
    }
  }
  const pads = [$("padFly"), $("padView")];
  function syncPad() {
    if (!F) return;
    const burning = !!F.cmd, dv = num(F.q.dv, 3);
    for (const box of pads) {
      for (const b of box.querySelectorAll("[data-thr]")) { const n = b.dataset.thr; b.classList.toggle("on", held.has(n)); b.disabled = radialLocked(n); }
      box.classList.toggle("off", S.phase !== "flying" || sim.progBurning());
      const hub = box.querySelector(".hub"); hub.classList.toggle("burn", burning);
      const txt = box.classList.contains("mini") ? dv : "Δv\n" + dv; if (hub.firstChild.textContent !== txt) hub.firstChild.textContent = txt;
    }
    $("padView").hidden = S.phase !== "flying" || !!ui.xr;
  }
  pads.forEach(buildPad);

  // modalità di lancio e programma di spinta (pagina)
  for (const b of document.querySelectorAll("#modeSeg button")) b.addEventListener("click", () => { ACT.mode(b.dataset.mode); syncDom(); });
  const bIn = $("bIn");
  bIn.addEventListener("input", () => { S.prog.burn = +bIn.value; sim.launchChanged(); resetCaches(); save(); });
  $("progResetBtn").addEventListener("click", () => { ACT.progReset(); syncDom(); });
  const progCv = [$("progA"), $("progT")];
  let progSel = { key: null, i: -1 };
  function drawProgPage() {
    for (const cv of progCv) {
      if (!cv.offsetParent) continue;
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      drawProgPlot(c, cv.dataset.k, 0, 0, w, h, 1, progSel.key === cv.dataset.k ? progSel.i : -1);
    }
  }
  for (const cv of progCv) {
    const key = cv.dataset.k, geo = () => progGeom(key, 0, 0, cv.clientWidth, cv.clientHeight, 1);
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left - cv.clientLeft, e.clientY - r.top - cv.clientTop]; };
    let drag = -1;
    cv.addEventListener("pointerdown", (e) => { const [x, y] = pos(e); drag = progFind(key, geo(), x, y, 16); if (drag >= 0) { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* puntatore già finito */ } e.preventDefault(); progSel = { key, i: drag }; drawProgPage(); } });
    cv.addEventListener("pointermove", (e) => {
      if (drag < 0) return;
      const [x, y] = pos(e), g = geo();
      sim.progSet(key, drag, g.U(x), key === "a" ? Math.round(g.V(y) * 20) / 20 : Math.round(g.V(y)));
      resetCaches(); drawProgPage();
    });
    const end = (e) => {
      if (drag < 0) return;
      const [, y] = pos(e), n = S.prog[key].length;
      if (drag > 0 && drag < n - 1 && (y < -14 || y > cv.clientHeight + 14)) sim.progDel(key, drag); // trascinato fuori: si toglie
      drag = -1; progSel = { key: null, i: -1 }; resetCaches(); save(); drawProgPage();
    };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    cv.addEventListener("dblclick", (e) => { const [x, y] = pos(e), g = geo(); if (progFind(key, g, x, y, 16) >= 0) return; const i = sim.progAdd(key, g.U(x)); if (i > 0) sim.progSet(key, i, g.U(x), key === "a" ? Math.round(g.V(y) * 20) / 20 : Math.round(g.V(y))); resetCaches(); save(); drawProgPage(); });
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
  // gli stessi interruttori nella scheda Mostra e nella fila di chip sotto la scena
  for (const box of [$("pane-show"), $("quick")]) box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-show]");
    if (b && !b.disabled) { ACT.show(b.dataset.show); pageSig = ""; syncDom(); }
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
  let shownPlayIcon = "";
  function syncDom() {
    if (ui.xr || !F) return; // nel visore la pagina è nascosta: niente scritture nel DOM (si risincronizza all'uscita)
    $("playLbl").textContent = t(playKey());
    // l'svg si riscrive solo quando cambia: riscriverlo sotto il puntatore fa perdere il clic (servivano più clic per lanciare)
    const pi = playIcon(); if (pi !== shownPlayIcon) { shownPlayIcon = pi; $("playIcon").innerHTML = kit.icon(pi); }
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
    syncPad();
    $("modeBox").hidden = !sim.feat("program");
    press("#modeSeg button", (b) => b.dataset.mode === S.mode);
    $("cannonBox").hidden = S.mode !== "cannon"; $("progBox").hidden = S.mode !== "program";
    if (S.mode === "program") { bIn.value = S.prog.burn; $("bOut").textContent = fmtNum(S.prog.burn, 1); drawProgPage(); }
    press("[data-show]", (b) => !!S.show[b.dataset.show]);
    for (const b of document.querySelectorAll("[data-show]")) b.disabled = b.dataset.show === "strobe" && !sim.feat("kepler");
    press("#levelSeg button", (b) => +b.dataset.l === S.level);
    $("levelNote").textContent = t("lv" + S.level);
    press("#scaleSeg button", (b) => b.dataset.s === S.scale);
    tlIn.value = S.tl; $("tlOut").textContent = fmtNum(S.tl, 2) + " g₀";
    dvIn.value = S.dvStep; $("dvOut").textContent = fmtNum(S.dvStep, 3);
    $("planetBox").hidden = !sim.feat("realUnits");
    planetSel.value = S.planet;
    // sulla scena: letture sempre, barre e camera di bordo se accese (la camera solo dall'esterno: dalla nave si è già a bordo)
    $("pipbox").hidden = !(S.show.cam && ui.view === "planet");
    $("ebars").hidden = !S.show.bars;
    for (const b of document.querySelectorAll("#quick [data-show]")) b.classList.toggle("na", b.dataset.show === "cam" && ui.view === "ship");
    const ms = [sim.M.id, sim.M.stage, sim.M.choice, [...sim.done].join(), t("launch")].join("|");
    if (ms !== missionSig) renderMissions();
  }
  onLang(() => { pads.forEach(buildPad); drawPadLegend(); fillSelects(); buildShow(); renderMissions(); hudSig = ""; camSig = ""; xr.syncButtons(); win.invalidate(); syncDom(); });

  // ---------- letture e barre dell'energia sulla scena della pagina ----------
  const readoutEl = $("readout"), ebars = $("ebars"), ebCtx = ebars.getContext("2d");
  let pageSig = "";
  function drawPage() {
    const q = F.q, sg = [q.t, q.x, q.y, q.vx, q.vy, q.dv, q.W, F.atEnd, S.show.bars, S.level, S.planet, S.crashed ? S.crashed.t : "", palName, t("launch")].join("|");
    if (sg === pageSig) return;
    pageSig = sg;
    const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    let h = `<b class="ty" style="color:${Hud.orbitColor(F.Io, C)}">${esc(typeName(F.Io))}</b>`;
    for (const [k, v] of Hud.rows(sim, q, F.I, HL)) h += `<span>${mathHTML(k)}</span><b>${esc(v)}</b>`;
    if (S.crashed && F.atEnd) h += `<b class="ty land">${esc(t("ro.landed", { t: num(S.crashed.t, 2) }))}</b>`;
    readoutEl.innerHTML = h;
    if (!S.show.bars) return;
    // il canvas segue la sua casella (px CSS × densità dello schermo): si ridimensiona solo quando cambia
    const d = Math.min(3, window.devicePixelRatio || 1), w = Math.round(ebars.clientWidth * d), hh = Math.round(ebars.clientHeight * d);
    if (!w || !hh) { pageSig = ""; return; }
    if (ebars.width !== w || ebars.height !== hh) { ebars.width = w; ebars.height = hh; }
    ebCtx.setTransform(1, 0, 0, 1, 0, 0);
    Hud.drawBars(ebCtx, 0, 0, w, hh, q, sim, C, HL, { s: d, frame: false });
  }
  new ResizeObserver(() => { pageSig = ""; }).observe(ebars);

  // ---------- ciclo ----------
  const failed = {};
  function safe(name, f) { try { return f(); } catch (err) { if (!failed[name]) { failed[name] = true; console.error("Error in " + name + ":", err); $("xrnote").textContent = "Error in " + name + ": " + err.message; } return null; } }
  let tPrev = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000);
    tPrev = now; frameN++;
    const presenting = renderer.xr.isPresenting;
    safe("simulazione", () => { if (!xr.spectating) sim.update(dt, now); F = frameState(); });
    if (!F) return;
    safe("mondo", () => updateWorld(dt));
    while (sim.events.length) say(evText(sim.events.shift()));
    if (frameN % 8 === 0) safe("missioni", () => { if (sim.missionCheck()) save(); });
    hudMesh.visible = consoleG.visible = presenting || xr.spectating;
    pipMesh.visible = (presenting || xr.spectating) && S.show.cam && ui.view === "planet";
    if (presenting) {
      scene.updateMatrixWorld(true);
      safe("input", () => xr.input(now, dt));
      safe("finestra", () => win.frame(now, frameN));
    } else if (!xr.spectatingPov) safe("camera", desktopCamera);
    // quadro e camera di bordo: ridisegnati (e, nel visore, caricati come texture) solo se lo stato mostrato è cambiato
    const qs = F.q, qSig = [qs.t, qs.x, qs.y, qs.vx, qs.vy, qs.dv, qs.W, F.atEnd, !!F.cmd, palName, t("launch")].join("|");
    if (frameN % 4 === 0) safe("quadro", () => {
      const sg = qSig + "|" + [S.show.bars, S.level, S.planet, S.crashed ? S.crashed.t : ""].join("|");
      if (sg !== hudSig) { hudSig = sg; Hud.draw(hudCtx, HUD.W, HUD.H, F, sim, C, HL); hudTex.needsUpdate = true; }
    });
    if (!presenting && (frameN === 1 || frameN % 4 === 0)) safe("letture", drawPage); // subito al primo: la legenda entra già piena
    if (S.show.cam && ui.view === "planet" && frameN % 3 === 0) safe("camera di bordo", () => {
      if (qSig !== camSig || !Hud.camSettled()) { camSig = qSig; Hud.drawCam(pipCtx, PIP.W, PIP.H, F, 0.05, C, HL); pipTex.needsUpdate = true; }
    });
    if (frameN % 10 === 0) syncDom();
    else if (frameN % 3 === 0 && !ui.xr) syncPad();
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  try {
    const j = JSON.parse(store.get("state") || "null");
    if (j) {
      for (const k of ["level", "h", "v", "ang", "planet", "mode"]) if (j[k] !== undefined) S[k] = j[k];
      if (j.prog && Array.isArray(j.prog.a) && Array.isArray(j.prog.th) && j.prog.a.length > 1 && j.prog.th.length > 1) S.prog = j.prog;
      if (j.done) j.done.forEach((x) => sim.done.add(x));
    }
  } catch (e) { /* stato salvato illeggibile: si riparte */ }
  const q0 = readQuery(location.hash);
  if (q0) {
    if (Number.isFinite(q0.h)) S.h = q0.h;
    if (Number.isFinite(q0.v)) S.v = q0.v;
    if (Number.isFinite(q0.ang)) S.ang = q0.ang;
    if (q0.level >= 1 && q0.level <= 3) sim.setLevel(q0.level);
    S.mode = q0.prog ? "program" : "cannon";
  }
  if (S.mode === "program" && !sim.feat("program")) S.mode = "cannon";
  sim.launchChanged();
  F = frameState();
  fillSelects(); buildShow(); renderMissions(); applyPalette(palName); resize(); syncDom();
  window.__app = { HANDLES, handle, padXR, padKeys, dragHandle, xr, menu: xr.menu, THREE, scene, camera, renderer, sim, S, ui, SRC: xr.SRC, ACT, win, items, panel: win.group, frameRoot, world, cabinRoot, cabin, hudMesh, pipMesh,
    setView, placeShipFrame, holdStart, holdEnd, held, getF: () => F, xrInput: (now, dt) => xr.input(now, dt), anchor };
  return {
    reset: () => { store.remove("state"); sim.done.clear(); sim.M = { id: 0, choice: -1, stage: "predict" }; S.ghosts = []; S.runs = []; sim.setLevel(1); S.h = 0.5; S.v = 0; S.ang = 0; S.planet = "none"; S.mode = "cannon"; S.prog = OrbitSim.PROG0(); ACT.reset(); sim.launchChanged(); renderMissions(); syncDom(); },
    share,
    url: shareUrl,
  };
}
