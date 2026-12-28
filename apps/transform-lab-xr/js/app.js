// Transform Lab XR · app.js
// La scena: due lavagne affiancate (a sinistra il riferimento è fisso e la curva si muove, a destra la curva è ferma e
// il riferimento si muove) e, davanti, la lavagna dell'equazione con i parametri da afferrare. Le prese con una e due
// mani (e con i raggi dei controller), la finestra flottante, il pannello della pagina. La matematica è in
// transform.js, il disegno delle equazioni in eqdraw.js; mani, controller, sessione e menu del palmo in ../../kit/xr/.
// Riferimento: `stage` (il palco) in unità matematiche (1 unità = stage.scale metri); ogni lavagna è un gruppo con le
// sue coordinate: x a destra, y in alto, z verso chi guarda (la lavagna è verticale, come un quaderno in piedi).
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { XRDraw } from "../../kit/xr/draw.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import { hasRay } from "../../kit/xr/pointer.js";
import * as T from "./transform.js";
import { drawEquations, hitAt } from "./eqdraw.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const $ = (id) => document.getElementById(id);
  const clamp = T.clamp;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fmt = (x) => fmtNum(x, 2);
  const num = (x) => T.shortNum(x, fmt);

  // ---------- misure del palco (unità matematiche) ----------
  const BX = 6, BY = 4.5; // ogni lavagna mostra [−6, 6] × [−4,5; 4,5]
  const RECT = { X: BX, Y: BY };
  const S0 = 0.036; // 0,036 m per unità: ogni lavagna è larga ~0,43 m
  const SIDE_X = 7.3, TURN = 0.26; // centri delle lavagne e quanto si girano verso chi guarda (come un libro aperto)
  const EQ = { y: -7.7, z: 3.8, w: 17, tilt: -0.8, cw: 1280, ch: 400 }; // la lavagna dell'equazione, un leggio
  EQ.h = (EQ.w * EQ.ch) / EQ.cw;
  const BASE = [16.4, -7.7, 3.8]; // il cubo-base: afferrato sposta e scala tutto
  const V3 = (x, y, z = 0) => new THREE.Vector3(x, y, z);

  // ---------- palette: token del laboratorio (apps.json) + ruoli della scena ----------
  // curve: la curva; tr: la traslazione (h, k); dl: la dilatazione (a, b); accent: il riferimento mobile
  const PAL = {
    light: {
      scene: "#DAF3E4", bg: "#DAF3E4", card: "#F8FDFA", board: "#FFFFFF", ink: "#10241A", muted: "#4A6356",
      accent: "#1D4ED8", onaccent: "#FFFFFF", tile2: "#F08A24", curve: "#D35F0A", tr: "#7A2FD0", dl: "#C2185B",
      grid: "#C3D8CC", base: "#4A6356", axis: "#6C8CE6",
    },
    dark: {
      scene: "#0C1712", bg: "#1C4A35", card: "#0E2A1D", board: "#0F2219", ink: "#E8F7EE", muted: "#A7C7B5",
      accent: "#8CAEFF", onaccent: "#0A1433", tile2: "#FFA552", curve: "#FFA552", tr: "#C9A2FF", dl: "#FF7FB0",
      grid: "#2E4D3F", base: "#A7C7B5", axis: "#5A76A3",
    },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato ----------
  const S = {
    fam: "parabola", h: 0, k: 0, a: 1, b: 1, sel: "h", ghost: true, grid: true, links: true,
    form: "div", // "div": (x − h)/a, a = fattore di dilatazione; "mul": a(x − h), a = 1/fattore
    showA: true, showP: true, // le due lavagne: riferimento fisso (A), curva ferma (P)
  };
  const P = () => ({ h: S.h, k: S.k, a: S.a, b: S.b });
  // i valori come si scrivono nell'equazione (nella forma "mul" a e b sono 1/fattore)
  const SH = () => T.toShown(P(), S.form);
  const shown = (p) => SH()[p];
  // un parametro cambiato nel valore mostrato
  const setShown = (p, v, src, keepRaw) => setP(T.fromShown({ ...SH(), [p]: v }, S.form), src, keepRaw);
  const ui = { xr: null, hintHidden: false };
  let xr = null;
  const buzz = (s, k, ms) => xr && s && s.gp && xr.buzz(s, k, ms);
  let hot = []; // i parametri che stanno cambiando adesso (evidenziati nell'equazione)
  let hotUntil = 0;
  const markHot = (list) => {
    hot = list;
    hotUntil = performance.now() + 260;
  };
  let stickRaw = null; // levetta: il valore continuo, arrotondato solo quando si scrive

  // un nuovo insieme di parametri: arrotondati, limitati; segnali tattili agli interi e alla riflessione
  function setP(Q, src, keepRaw) {
    const prev = P();
    // sempre lo stesso arrotondamento (al passo, nei valori mostrati, con isteresi): i numeri non tremano
    const n = T.quantize(Q, prev, S.form);
    if (!keepRaw) stickRaw = null;
    if (n.h === prev.h && n.k === prev.k && n.a === prev.a && n.b === prev.b) return false;
    const ns = T.toShown(n, S.form), ps = T.toShown(prev, S.form);
    if (Math.sign(n.a) !== Math.sign(prev.a) || Math.sign(n.b) !== Math.sign(prev.b)) {
      sound("on"); // la curva (o il riferimento) si è riflessa: un evento vero
      buzz(src, 0.7, 45);
    } else if (
      Math.round(n.h) !== Math.round(prev.h) ||
      Math.round(n.k) !== Math.round(prev.k) ||
      Math.round(ns.a * 2) !== Math.round(ps.a * 2) ||
      Math.round(ns.b * 2) !== Math.round(ps.b * 2)
    )
      buzz(src, 0.2, 10);
    Object.assign(S, n);
    update();
    save();
    return true;
  }

  // ---------- THREE ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
  scene.add(camera);
  const stage = new THREE.Group();
  stage.userData.grab = { scalable: true, min: 0.015, max: 0.08 };
  stage.scale.setScalar(S0);
  stage.position.set(0, 1.0, -0.6);
  scene.add(stage);
  const D = new XRDraw(THREE, { palette: () => C });
  const lineMats = [];
  function lineMat(role, opacity = 1) {
    const m = new THREE.LineBasicMaterial({ color: C[role], transparent: opacity < 1, opacity });
    m.userData.role = role;
    lineMats.push(m);
    return m;
  }
  function setLines(obj, list, z) {
    const a = [];
    for (const [p, q] of list) a.push(p[0], p[1], z, q[0], q[1], z);
    obj.geometry.dispose();
    obj.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
  }
  function drawPolys(segs, polys, r, z) {
    let n = 0;
    for (const L of polys) n = segs.line(n, L.map((p) => V3(p[0], p[1], z)), r);
    segs.end(n);
  }
  const inRect = (p, m = 0) => Math.abs(p[0]) <= BX + m && Math.abs(p[1]) <= BY + m;

  // ============================================================================
  // LE DUE LAVAGNE
  // ============================================================================
  function makeBoard(mode, side) {
    const g = new THREE.Group();
    g.position.set(side * SIDE_X, 0, 0);
    g.rotation.y = -side * TURN;
    stage.add(g);
    const bg = new THREE.Mesh(
      new THREE.PlaneBufferGeometry(2 * BX + 0.7, 2 * BY + 0.7),
      // trasparente: si vede attraverso (la stanza in AR, l'altra lavagna); resta una velatura che segna il foglio
      D.mat("board", { transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    bg.position.z = -0.03;
    bg.renderOrder = -1;
    g.add(bg);
    const rim = D.segs(4, "ink", g);
    const ex = BX + 0.35, ey = BY + 0.35;
    rim.set(0, V3(-ex, -ey), V3(ex, -ey), 0.06);
    rim.set(1, V3(ex, -ey), V3(ex, ey), 0.06);
    rim.set(2, V3(ex, ey), V3(-ex, ey), 0.06);
    rim.set(3, V3(-ex, ey), V3(-ex, -ey), 0.06);
    rim.end(4);
    const title = D.label("", { size: 0.8, role: "ink", parent: g, w: 1280, h: 96, px: 50 }).at(V3(0, BY + 1.05, 0.05));
    const flash = D.label("", { size: 0.8, role: "dl", parent: g, w: 1280, h: 96, px: 50 }).at(V3(0, -BY - 1.05, 0.12));
    flash.sprite.visible = false;
    const B = { mode, side, g, bg, title, flash, flashUntil: 0, hold: null };

    // la griglia di carta (fissa a sinistra) e la griglia del riferimento mobile (a destra)
    B.grid = new THREE.LineSegments(new THREE.BufferGeometry(), mode === "active" ? lineMat("grid") : lineMat("accent", 0.3));
    g.add(B.grid);
    const ticks = [];
    for (let k = -BX + 1; k < BX; k++) ticks.push(k);
    const ticksY = [];
    for (let k = -Math.floor(BY); k <= Math.floor(BY); k++) ticksY.push(k);
    if (mode === "active") {
      setLines(B.grid, [...ticks.map((x) => [[x, -BY], [x, BY]]), ...ticksY.map((y) => [[-BX, y], [BX, y]])], 0.005);
      D.axis({ from: -BX, to: BX - 0.25, at: (v) => V3(v, 0, 0.03), ticks, name: "x", r: 0.045, tick: 0.09, nameSize: 0.7, parent: g });
      D.axis({ from: -BY, to: BY - 0.25, at: (v) => V3(0, v, 0.03), ticks: ticksY, name: "y", r: 0.045, tick: 0.09, nameSize: 0.7, parent: g });
      D.label("O", { size: 0.5, role: "ink", parent: g }).at(V3(-0.45, -0.45, 0.05));
      B.ghost = D.segs(260, "curve", g, { transparent: true, opacity: 0.3 });
      B.curve = D.segs(260, "curve", g);
      B.units = D.segs(2, "dl", g);
      B.lblA = D.label("a", { size: 0.55, role: "dl", parent: g });
      B.lblB = D.label("b", { size: 0.55, role: "dl", parent: g });
    } else {
      // il riferimento del mondo resta, sbiadito: è da lì che il riferimento mobile è partito
      B.ghostAxes = [
        D.axis({ from: -BX, to: BX - 0.25, at: (v) => V3(v, 0, 0.02), ticks: [], name: "", r: 0.035, role: "grid", parent: g }),
        D.axis({ from: -BY, to: BY - 0.25, at: (v) => V3(0, v, 0.02), ticks: [], name: "", r: 0.035, role: "grid", parent: g }),
      ];
      B.lblO0 = D.label("O", { size: 0.45, role: "muted", parent: g }).at(V3(-0.45, -0.45, 0.05));
      B.curve = D.segs(260, "curve", g);
      // gli assi nuovi in una tinta più chiara dell'accento, i vettori di base e₁, e₂ nell'accento pieno
      B.axX = D.arrow("axis", g);
      B.axY = D.arrow("axis", g);
      B.e1 = D.arrow("accent", g);
      B.e2 = D.arrow("accent", g);
      B.lblX = D.label("x", { size: 0.7, role: "accent", parent: g });
      B.lblY = D.label("y", { size: 0.7, role: "accent", parent: g });
      B.lblO = D.label("O'", { size: 0.55, role: "accent", parent: g });
      B.lblA = D.label("1/a", { size: 0.5, role: "dl", parent: g });
      B.lblB = D.label("1/b", { size: 0.5, role: "dl", parent: g });
    }
    B.tr = D.arrow("tr", g);
    B.hO = D.dot("tr", 0.24, g);
    B.hX = D.dot("dl", 0.2, g);
    B.hY = D.dot("dl", 0.2, g);
    return B;
  }
  const A = makeBoard("active", -1);
  const Pv = makeBoard("passive", 1);
  const BOARDS = [A, Pv];
  // i due punti di vista si accendono e si spengono; uno solo va al centro, dritto davanti a chi guarda
  function layoutViews() {
    const both = S.showA && S.showP;
    for (const B of BOARDS) {
      B.g.visible = B === A ? S.showA : S.showP;
      B.g.position.x = both ? B.side * SIDE_X : 0;
      B.g.rotation.y = both ? -B.side * TURN : 0;
    }
  }
  let curveA = [], curveP = []; // le polilinee disegnate (per le prese)

  function placeDot(dot, p, z = 0.12) {
    dot.visible = inRect(p, 0.2);
    dot.position.set(p[0], p[1], z);
  }
  // una freccia dall'origine a p, accorciata al bordo della lavagna
  function arrowTo(ar, from, to, r, show) {
    const s = show ? T.clipSeg(from, to, BX, BY) : null;
    if (!s || Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) < 0.08) {
      ar.visible = false;
      return;
    }
    ar.visible = true;
    ar.set(V3(s[0][0], s[0][1], 0.09), V3(s[1][0], s[1][1], 0.09), r);
  }

  function updateActive() {
    const Q = P();
    curveA = T.samplePolylines(S.fam, Q, RECT, 240);
    drawPolys(A.curve, curveA, 0.075, 0.07);
    A.ghost.visible = S.ghost;
    if (S.ghost) drawPolys(A.ghost, T.samplePolylines(S.fam, T.IDENTITY, RECT, 240), 0.04, 0.05);
    const H = T.handles("active", Q);
    arrowTo(A.tr, [0, 0], H.O, 0.05, S.links);
    placeDot(A.hO, H.O);
    placeDot(A.hX, H.X);
    placeDot(A.hY, H.Y);
    const ux = T.clipSeg(H.O, H.X, BX, BY), uy = T.clipSeg(H.O, H.Y, BX, BY);
    let n = 0;
    if (ux) A.units.set(n++, V3(ux[0][0], ux[0][1], 0.1), V3(ux[1][0], ux[1][1], 0.1), 0.06);
    if (uy) A.units.set(n++, V3(uy[0][0], uy[0][1], 0.1), V3(uy[1][0], uy[1][1], 0.1), 0.06);
    A.units.end(n);
    const mul = S.form === "mul";
    A.lblA.set(mul ? "1/a" : "a");
    A.lblB.set(mul ? "1/b" : "b");
    A.lblA.sprite.visible = A.hX.visible;
    A.lblA.at(V3(H.X[0] + 0.2 * Math.sign(Q.a), H.X[1] - 0.6, 0.15));
    A.lblB.sprite.visible = A.hY.visible;
    A.lblB.at(V3(H.Y[0] - 0.6, H.Y[1] + 0.2 * Math.sign(Q.b), 0.15));
  }

  function updatePassive() {
    const Q = P();
    curveP = T.samplePolylines(S.fam, T.IDENTITY, RECT, 240);
    drawPolys(Pv.curve, curveP, 0.075, 0.07);
    const m = T.movingFrame(Q);
    // la griglia del riferimento mobile: le rette x = intero e y = intero nelle coordinate nuove
    Pv.grid.visible = S.grid;
    if (S.grid) {
      const G = T.frameGrid(Q, RECT);
      setLines(Pv.grid, [...G.v.map((l) => [[l.x, -BY], [l.x, BY]]), ...G.h.map((l) => [[-BX, l.y], [BX, l.y]])], 0.01);
    }
    for (const ax of Pv.ghostAxes) ax.visible = S.ghost;
    Pv.lblO0.sprite.visible = S.ghost;
    // gli assi nuovi: frecce nel verso positivo delle coordinate nuove (con a < 0 l'asse x punta a sinistra)
    const sx = Math.sign(Q.a), sy = Math.sign(Q.b);
    const yAx = m.O[1], xAx = m.O[0];
    const showX = Math.abs(yAx) <= BY, showY = Math.abs(xAx) <= BX;
    Pv.axX.visible = showX;
    if (showX) Pv.axX.set(V3(-sx * BX, yAx, 0.06), V3(sx * (BX - 0.1), yAx, 0.06), 0.04);
    Pv.axY.visible = showY;
    if (showY) Pv.axY.set(V3(xAx, -sy * BY, 0.06), V3(xAx, sy * (BY - 0.1), 0.06), 0.04);
    Pv.lblX.sprite.visible = showX;
    Pv.lblX.at(V3(sx * (BX - 0.45), yAx + 0.6, 0.15));
    Pv.lblY.sprite.visible = showY;
    Pv.lblY.at(V3(xAx + 0.6, sy * (BY - 0.45), 0.15));
    Pv.lblO.sprite.visible = inRect(m.O);
    Pv.lblO.at(V3(m.O[0] - 0.55, m.O[1] - 0.55, 0.15));
    const H = T.handles("passive", Q);
    arrowTo(Pv.tr, [0, 0], H.O, 0.05, S.links);
    arrowTo(Pv.e1, H.O, H.X, 0.075, true);
    arrowTo(Pv.e2, H.O, H.Y, 0.075, true);
    placeDot(Pv.hO, H.O);
    placeDot(Pv.hX, H.X);
    placeDot(Pv.hY, H.Y);
    const mul = S.form === "mul";
    Pv.lblA.set(mul ? "a" : "1/a");
    Pv.lblB.set(mul ? "b" : "1/b");
    Pv.lblA.sprite.visible = Pv.hX.visible;
    Pv.lblA.at(V3(H.X[0] + 0.3 * sx, H.X[1] - 0.6, 0.15));
    Pv.lblB.sprite.visible = Pv.hY.visible;
    Pv.lblB.at(V3(H.Y[0] - 0.85, H.Y[1] + 0.25 * sy, 0.15));
  }

  function flash(B, text) {
    B.flash.set(text);
    B.flash.sprite.visible = true;
    B.flashUntil = performance.now() + 1800;
  }

  // ============================================================================
  // LA LAVAGNA DELL'EQUAZIONE (un leggio davanti alle lavagne, alla portata delle mani)
  // ============================================================================
  const eqCanvas = document.createElement("canvas");
  eqCanvas.width = EQ.cw;
  eqCanvas.height = EQ.ch;
  const eqTex = new THREE.CanvasTexture(eqCanvas);
  eqTex.anisotropy = 4;
  const eqGroup = new THREE.Group();
  eqGroup.position.set(0, EQ.y, EQ.z);
  eqGroup.rotation.x = EQ.tilt;
  stage.add(eqGroup);
  const eqMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(EQ.w, EQ.h), new THREE.MeshBasicMaterial({ map: eqTex }));
  eqGroup.add(eqMesh);
  const eqRim = D.segs(4, "ink", eqGroup);
  {
    const ex = EQ.w / 2 + 0.08, ey = EQ.h / 2 + 0.08;
    eqRim.set(0, V3(-ex, -ey, 0.01), V3(ex, -ey, 0.01), 0.07);
    eqRim.set(1, V3(ex, -ey, 0.01), V3(ex, ey, 0.01), 0.07);
    eqRim.set(2, V3(ex, ey, 0.01), V3(-ex, ey, 0.01), 0.07);
    eqRim.set(3, V3(-ex, ey, 0.01), V3(-ex, -ey, 0.01), 0.07);
    eqRim.end(4);
  }
  let eqHits = [];
  let eqHover = null, eqHoverNext = null;
  let eqSig = "";
  const eqLines = () => {
    const m = T.equationModel(S.fam, S.form);
    return [
      { label: t("eq.implicit"), nodes: m.implicit },
      { label: t("eq.explicit"), nodes: m.explicit },
    ];
  };
  const eqText = () => eqLines().map((L) => L.label + ": " + T.textOf(L.nodes, SH(), fmt));
  function drawEqBoard(force) {
    const sig = [S.fam, S.form, S.h, S.k, S.a, S.b, S.sel, eqHover, hot.join(""), palName, t("eq.implicit")].join("|");
    if (!force && sig === eqSig) return;
    eqSig = sig;
    const c = eqCanvas.getContext("2d");
    c.fillStyle = C.card;
    c.fillRect(0, 0, EQ.cw, EQ.ch);
    eqHits = drawEquations(c, { x: 0, y: 0, w: EQ.cw, h: EQ.ch }, eqLines(), SH(), {
      size: 64, fmt, colors: C, sel: S.sel, hover: eqHover, hot, pad: 30,
    });
    eqTex.needsUpdate = true;
  }
  // una mano che tocca; se punta (kit/xr/pointer.js: pollice e indice vicini, lontana dalle lavagne) vale come un raggio
  const touches = (s) => s.kind === "hand" && !s.aim;
  // il punto di un raggio (o di una mano) sul leggio: coordinate locali e pixel del canvas
  const _rc = new THREE.Raycaster();
  function eqLocal(s) {
    eqGroup.updateMatrixWorld(true);
    if (touches(s)) {
      const l = eqGroup.worldToLocal(s.pos.clone());
      return { x: l.x, y: l.y, z: l.z };
    }
    _rc.set(s.rayO, s.rayD);
    const hit = _rc.intersectObject(eqMesh, false)[0];
    if (hit) {
      const l = eqGroup.worldToLocal(hit.point.clone());
      return { x: l.x, y: l.y, z: 0, d: hit.distance };
    }
    // durante un trascinamento il raggio può uscire dal leggio: il piano continua
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(
      V3(0, 0, 1).transformDirection(eqGroup.matrixWorld),
      eqGroup.getWorldPosition(new THREE.Vector3())
    );
    const p = new THREE.Ray(s.rayO, s.rayD).intersectPlane(pl, new THREE.Vector3());
    if (!p) return null;
    const d = p.distanceTo(s.rayO);
    const l = eqGroup.worldToLocal(p);
    return { x: l.x, y: l.y, z: 0, d, off: true };
  }
  const eqPx = (l) => [(l.x / EQ.w + 0.5) * EQ.cw, (0.5 - l.y / EQ.h) * EQ.ch];
  const metres = () => stage.scale.x; // metri per unità
  function eqPick(s) {
    const l = eqLocal(s);
    if (!l || l.off) return null;
    if (touches(s) && Math.abs(l.z) * metres() > 0.035) return null;
    const [px, py] = eqPx(l);
    const h = hitAt(eqHits, px, py, touches(s) ? 26 : 8);
    return h ? { p: h.p, x: l.x, d: l.d } : null;
  }

  // ============================================================================
  // LE PRESE: la curva (sinistra), il riferimento (destra), le maniglie, i numeri dell'equazione
  // Ogni sorgente (mano, controller, mouse) tiene in s.tl quello che sta facendo.
  // ============================================================================
  const _plane = new THREE.Plane(), _ray = new THREE.Ray(), _w = new THREE.Vector3(), _n = new THREE.Vector3();
  // il punto di una sorgente nelle coordinate di una lavagna: la mano per vicinanza, il raggio sul piano
  function srcLocal(s, B) {
    B.g.updateMatrixWorld(true);
    if (touches(s)) {
      const l = B.g.worldToLocal(_w.copy(s.pos));
      return { x: l.x, y: l.y, z: l.z };
    }
    _n.set(0, 0, 1).transformDirection(B.g.matrixWorld);
    _plane.setFromNormalAndCoplanarPoint(_n, B.g.getWorldPosition(_w));
    _ray.set(s.rayO, s.rayD);
    const p = _ray.intersectPlane(_plane, new THREE.Vector3());
    if (!p) return null;
    const d = p.distanceTo(s.rayO);
    const l = B.g.worldToLocal(p);
    return { x: l.x, y: l.y, z: 0, d };
  }
  function pickBoard(s) {
    let best = null;
    for (const B of BOARDS) {
      if (!B.g.visible) continue;
      const l = srcLocal(s, B);
      if (!l || !inRect([l.x, l.y], 0.8)) continue;
      const score = touches(s) ? Math.abs(l.z) * metres() : l.d;
      if (touches(s) && score > 0.07) continue;
      if (!best || score < best.score) best = { B, l, score };
    }
    return best;
  }
  // cosa c'è sotto la mano o il raggio su una lavagna
  function pickTarget(B, l, isRay) {
    const w = [l.x, l.y];
    const Q = P();
    const H = T.handles(B.mode, Q);
    const pre = B.mode === "active" ? "a" : "p";
    const rh = isRay ? 0.5 : 0.032 / metres();
    let best = null, bd = rh;
    for (const id of ["X", "Y", "O"]) {
      const d = Math.hypot(H[id][0] - w[0], H[id][1] - w[1]);
      if (d < bd) {
        bd = d;
        best = pre + id;
      }
    }
    if (best) return { id: best };
    const rc = isRay ? 0.45 : 0.035 / metres();
    if (B.mode === "active") {
      if (T.distToPolylines(curveA, w) < rc) return { id: "aC" };
      return { refuse: "frameFixed" };
    }
    // a destra la curva è ferma: afferrarla non serve (ma gli assi nuovi le passano accanto: vincono loro)
    const m = T.movingFrame(Q);
    const dAxes = Math.min(Math.abs(w[1] - m.O[1]), Math.abs(w[0] - m.O[0]));
    if (T.distToPolylines(curveP, w) < rc * 0.8 && dAxes > rc) return { refuse: "curveFixed" };
    return { id: "pF" };
  }
  const HOT = { aO: ["h", "k"], aX: ["a"], aY: ["b"], pO: ["h", "k"], pX: ["a", "h"], pY: ["b", "k"], aC: ["h", "k"], pF: ["h", "k"] };
  const SEL = { aO: "h", aX: "a", aY: "b", pO: "h", pX: "a", pY: "b" };
  const desk = { i: 9, kind: "mouse", rayO: new THREE.Vector3(), rayD: new THREE.Vector3(), eng: null, tl: null, shift: false };
  const allSrc = () => (xr ? xr.SRC.concat(desk) : [desk]);
  const isBody = (e) => e === "aC" || e === "pF";
  // una nuova presa (o una mano che entra o esce): i punti afferrati si rileggono dai parametri attuali
  function rekey(B, holders) {
    const P0 = P();
    B.hold = { P0 };
    for (const h of holders) {
      const l = srcLocal(h, B);
      const w = l ? [l.x, l.y] : h.tl.last || [0, 0];
      h.tl.last = w;
      h.tl.g = T.grabKey(B.mode, P0, w);
    }
    // col mouse e Maiusc: una seconda "mano" ferma nell'origine della curva (o in O′) per stirare
    if (holders.length === 1 && holders[0].kind === "mouse" && holders[0].shift) {
      const w = T.handles(B.mode, P0).O;
      B.hold.pin = { g: T.grabKey(B.mode, P0, w), w };
    }
  }
  function grab(s) {
    const isRay = !touches(s);
    const e = eqPick(s);
    if (e) {
      s.tl = { kind: "eq", p: e.p, x0: e.x, v0: shown(e.p) };
      S.sel = e.p;
      markHot([e.p]);
      drawEqBoard();
      return "eq";
    }
    const pb = pickBoard(s);
    if (!pb) return null;
    const { B, l } = pb;
    // una seconda mano sulla stessa lavagna, mentre la prima tiene la curva o il riferimento: si stira con due mani
    const other = allSrc().find((x) => x !== s && x.eng && x.tl && x.tl.B === B && (isBody(x.eng) || x.eng === "aO" || x.eng === "pO"));
    if (other) {
      const id = B.mode === "active" ? "aC" : "pF";
      other.eng = id;
      other.tl.kind = "body";
      s.tl = { kind: "body", B };
      rekey(B, [other, s]);
      markHot(["h", "k", "a", "b"]);
      return id;
    }
    const r = pickTarget(B, l, isRay);
    if (r.refuse) {
      flash(B, t("fb." + r.refuse));
      buzz(s, 0.15, 15);
      return null;
    }
    s.tl = { kind: isBody(r.id) ? "body" : "handle", B, id: r.id };
    if (SEL[r.id]) S.sel = SEL[r.id];
    if (isBody(r.id)) rekey(B, [s]);
    markHot(HOT[r.id]);
    hideHint();
    return r.id;
  }
  function move(s) {
    const tl = s.tl;
    if (!tl) return;
    if (tl.kind === "eq") {
      const l = eqLocal(s);
      if (!l) return;
      if (s.target && l.d) s.target.d = l.d;
      const p = tl.p;
      const rate = p === "a" || p === "b" ? 0.3 : 0.8; // per unità del leggio (~3,6 cm): 0,8 su h e k, 0,3 su a e b
      setShown(p, T.scrubValue(p, tl.v0, (l.x - tl.x0) * rate, S.form), s);
      markHot([p]);
      return;
    }
    const B = tl.B;
    const l = srcLocal(s, B);
    if (s.target && l && l.d) s.target.d = l.d;
    const w = l ? [l.x, l.y] : tl.last;
    tl.last = w;
    if (tl.kind === "handle") {
      setP(T.dragHandle(B.mode, P(), tl.id[1], w), s);
      markHot(HOT[tl.id]);
      return;
    }
    // la curva o il riferimento: con due mani calcola solo la prima, con entrambe le posizioni di adesso
    const holders = allSrc().filter((x) => x.eng === s.eng && x.tl && x.tl.B === B);
    if (holders[0] !== s) return;
    const holds = holders.map((x) => {
      if (x !== s) {
        const lx = srcLocal(x, B);
        if (lx) x.tl.last = [lx.x, lx.y];
      }
      return { g: x.tl.g, w: x.tl.last };
    });
    if (B.hold.pin) holds.push(B.hold.pin);
    setP(T.grabFit(B.mode, B.hold.P0, holds), s);
    markHot(holds.length > 1 ? ["h", "k", "a", "b"] : ["h", "k"]);
  }
  function release(s) {
    const tl = s.tl;
    s.tl = null;
    if (tl && tl.kind === "body") {
      const rest = allSrc().filter((x) => x !== s && x.eng === s.eng && x.tl && x.tl.B === tl.B);
      if (rest.length) rekey(tl.B, rest);
    }
    return false;
  }
  // che cosa una mano libera (o un raggio) toccherebbe: per le evidenziazioni, e per il cursore del raggio (nearD)
  let nearD = 0;
  function nearOf(s) {
    const e = eqPick(s);
    if (e) {
      eqHoverNext = e.p;
      nearD = e.d || 0;
      return "eq";
    }
    const pb = pickBoard(s);
    if (!pb) return null;
    const r = pickTarget(pb.B, pb.l, !touches(s));
    nearD = pb.l.d || 0;
    return r.id || null;
  }

  // ============================================================================
  // AZIONI (le stesse da pagina, finestra, menu del palmo e tasti)
  // ============================================================================
  function loadFam(id) {
    if (!T.FAMILY_IDS.includes(id)) return;
    S.fam = id;
    update();
    save();
  }
  function cycleFam(d) {
    const i = T.FAMILY_IDS.indexOf(S.fam);
    loadFam(T.FAMILY_IDS[(i + d + T.FAMILY_IDS.length) % T.FAMILY_IDS.length]);
    sound("pick");
  }
  function cycleSel(d = 1) {
    const i = T.PARAMS.indexOf(S.sel);
    S.sel = T.PARAMS[(i + d + 4) % 4];
    stickRaw = null;
    markHot([S.sel]);
    update();
  }
  function stickParam(v, dt) {
    const p = S.sel;
    const rate = p === "a" || p === "b" ? 0.9 : 2.2; // al secondo, levetta tutta avanti
    if (!stickRaw || stickRaw.p !== p) stickRaw = { p, v: shown(p) };
    stickRaw.v = T.scrubValue(p, stickRaw.v, v * rate * dt, S.form);
    markHot([p]);
    setShown(p, stickRaw.v, null, true);
  }
  const ACT = {
    reset: () => setP({ ...T.IDENTITY }),
    prev: () => cycleFam(-1),
    next: () => cycleFam(1),
    recentre: () => xr && xr.recentre(),
    ghost: () => { S.ghost = !S.ghost; update(); save(); },
    grid: () => { S.grid = !S.grid; update(); save(); },
    links: () => { S.links = !S.links; update(); save(); },
    // la forma dell'equazione: i parametri si riarrotondano al passo nei nuovi valori mostrati
    formDiv: () => setForm("div"),
    formMul: () => setForm("mul"),
    // spegnere l'ultima vista accesa accende l'altra: una resta sempre
    showA: () => setViews(!S.showA, S.showA ? true : S.showP),
    showP: () => setViews(S.showP ? true : S.showA, !S.showP),
  };
  function setForm(f) {
    if (f === S.form) return;
    const before = P();
    S.form = f;
    stickRaw = null;
    const n = T.quantize(before, before, f);
    Object.assign(S, n);
    update();
    save();
  }
  function setViews(a, p) {
    S.showA = a;
    S.showP = p;
    layoutViews();
    for (const s of allSrc()) if (s.tl && s.tl.B && !s.tl.B.g.visible) { release(s); s.eng = null; }
    resize();
    update();
    save();
  }
  for (const p of T.PARAMS) ACT["sel" + p] = () => { S.sel = p; stickRaw = null; markHot([p]); update(); };

  // ---------- link e salvataggio ----------
  function stateQuery() {
    let q = T.writeState(S);
    if (!S.ghost) q += "&g=0";
    if (!S.grid) q += "&gr=0";
    if (!S.links) q += "&l=0";
    if (!S.showA || !S.showP) q += "&v=" + (S.showA ? "a" : "p");
    return q;
  }
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const st = T.readState(h);
    if (!st) return null;
    const q = new URLSearchParams(String(h).replace(/^#/, ""));
    const v = q.get("v");
    return {
      ...st, ghost: q.get("g") !== "0", grid: q.get("gr") !== "0", links: q.get("l") !== "0",
      showA: v !== "p", showP: v !== "a",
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
      /* niente appunti */
    }
  }

  // ============================================================================
  // FINESTRA FLOTTANTE (kit/xr/window.js): le stesse tre schede della pagina
  // ============================================================================
  const winPal = { C, name: palName };
  const L = XRW.L;
  const qw = (2 * L.colW - L.gap - 3 * 10) / 4;
  const slW = (4 * L.colW - L.gap - 48) / 2;
  const slBox = (i, r) => ({ x: L.pad + i * (slW + 48), y: L.bodyY + L.rowH + r * 112, w: slW, h: L.slh });
  const scale = (p) => p === "a" || p === "b";
  const mkSl = (p, min, max) => ({
    lbl: "sl." + p, step: 0.05, def: T.IDENTITY[p],
    get min() { return scale(p) ? -T.SHOWN[S.form].max : min; },
    get max() { return scale(p) ? T.SHOWN[S.form].max : max; },
    get: () => shown(p),
    set: (v) => { S.sel = p; markHot([p]); setShown(p, v); },
    fmt: (v) => p + " = " + num(v),
  });
  let winHits = [];
  const items = [
    // su ogni scheda: quale parametro muovono la levetta e A/X, poi Azzera e Centra
    ...T.PARAMS.map((p, i) => ({
      id: "sel" + p, box: { x: L.pad + i * (qw + 10), y: XRW.at(0, 0).y, w: qw, h: L.bh },
      label: () => p, on: () => S.sel === p,
    })),
    { id: "reset", box: XRW.at(2, 0), label: () => t("reset"), icon: "reset" },
    { id: "recentre", box: XRW.at(3, 0), label: () => t("x.recentre"), icon: "target" },
    // Equazione: ◀ esempio ▶ e l'equazione da trascinare
    { id: "prev", tab: "eq", box: { x: L.pad, y: XRW.at(0, 1).y, w: 110, h: L.bh }, tri: -1 },
    { id: "next", tab: "eq", box: { x: L.pad + 122, y: XRW.at(0, 1).y, w: 110, h: L.bh }, tri: 1 },
    { id: "famLbl", tab: "eq", kind: "label", box: XRW.at(1, 1, 1), label: () => t("pr." + S.fam) },
    { id: "formDiv", tab: "eq", kind: "seg", box: XRW.seg(0, 2, 1), label: () => t("form.div"), on: () => S.form === "div" },
    { id: "formMul", tab: "eq", kind: "seg", box: XRW.seg(1, 2, 1), label: () => t("form.mul"), on: () => S.form === "mul" },
    {
      id: "eqArea", kind: "area", tab: "eq", box: { x: L.pad, y: XRW.at(0, 2).y, w: 4 * L.colW - L.gap, h: L.rowH + L.bh },
      draw: (c, b, api) => {
        c.fillStyle = api.C.card;
        c.fillRect(b.x, b.y, b.w, b.h);
        c.strokeStyle = api.C.ink;
        c.lineWidth = 3;
        c.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
        winHits = drawEquations(c, b, eqLines(), SH(), { size: 44, fmt, colors: api.C, sel: S.sel, hot, pad: 12, cols: true });
      },
      onTouch: (px, py, src) => {
        const now = performance.now();
        if (!src._eq || now - src._eq.t > 160) {
          const h = hitAt(winHits, px, py, 14);
          src._eq = { p: h ? h.p : null, px0: px, v0: h ? shown(h.p) : 0, t: now };
          if (h) { S.sel = h.p; markHot([h.p]); }
        }
        src._eq.t = now;
        const p = src._eq.p;
        if (!p) return;
        const per = p === "a" || p === "b" ? 150 : 60; // pixel della finestra (0,7 mm l'uno) per unità
        setShown(p, T.scrubValue(p, src._eq.v0, (px - src._eq.px0) / per, S.form), src);
        markHot([p]);
      },
    },
    // Parametri: i quattro cursori del kit
    { id: "slH", kind: "slider", tab: "par", box: slBox(0, 0), slider: mkSl("h", -4, 4) },
    { id: "slK", kind: "slider", tab: "par", box: slBox(1, 0), slider: mkSl("k", -4, 4) },
    { id: "slA", kind: "slider", tab: "par", box: slBox(0, 1), slider: mkSl("a", -3, 3) },
    { id: "slB", kind: "slider", tab: "par", box: slBox(1, 1), slider: mkSl("b", -3, 3) },
    // Vista: che cosa si vede
    { id: "showA", tab: "view", box: XRW.at(0, 1, 2), on: () => S.showA, label: () => t("tg.showA") },
    { id: "showP", tab: "view", box: XRW.at(2, 1, 2), on: () => S.showP, label: () => t("tg.showP") },
    { id: "ghost", tab: "view", box: XRW.at(0, 2, 2), on: () => S.ghost, label: () => t("tg.ghost") },
    { id: "grid", tab: "view", box: XRW.at(2, 2, 2), on: () => S.grid, label: () => t("tg.grid") },
    { id: "links", tab: "view", box: XRW.at(0, 3, 2), on: () => S.links, label: () => t("tg.links") },
  ];
  const win = new XRW.XRWindow(THREE, {
    hide: true,
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => reduceMotion,
    word: [["t", "a"], ["r", ""], ["a", "b"], ["n", ""], ["s", ""], ["f", ""], ["o", "k"], ["r", ""], ["m", ""]],
    tabs: [
      { id: "eq", icon: "pencil", label: "tab.eq" },
      { id: "par", icon: "sliders", label: "tab.par" },
      { id: "view", icon: "layers", label: "tab.view" },
    ],
    items,
    head: () => ({ value: `${S.sel} = ${num(shown(S.sel))}`, sub: T.PARAMS.map((p) => `${p} = ${num(shown(p))}`).join(" · ") }),
    foot: () => ({ left: t("pr." + S.fam), right: T.BASE_EQ[S.fam] }),
    sig: () => [S.fam, S.form, S.h, S.k, S.a, S.b, S.sel, S.ghost, S.grid, S.links, S.showA, S.showP, hot.join(""), t("reset")].join("|"),
    onPress: (it) => {
      if (ACT[it.id]) ACT[it.id]();
      if (it.id === "formDiv" || it.id === "formMul") return "on";
      return ["ghost", "grid", "links", "showA", "showP"].includes(it.id) ? (S[it.id] ? "on" : "off") : "tap";
    },
    get sources() {
      return xr ? xr.SRC : [];
    },
  });
  scene.add(win.group);

  // ============================================================================
  // XR: mani e controller (kit/xr/app.js)
  // ============================================================================
  const baseBox = new THREE.Mesh(new THREE.BoxBufferGeometry(1.3, 1.3, 1.3), D.mat("base"));
  baseBox.position.set(...BASE);
  stage.add(baseBox);
  baseBox.visible = false; // solo nel visore: sullo schermo non serve
  // una mano a meno di 10 cm da una lavagna o dal leggio tocca, e il suo raggio si spegne
  function atBoard(p) {
    const l = eqGroup.worldToLocal(_w.copy(p));
    if (Math.abs(l.x) < EQ.w / 2 && Math.abs(l.y) < EQ.h / 2 && Math.abs(l.z) * metres() < 0.1) return true;
    for (const B of BOARDS) {
      if (!B.g.visible) continue;
      B.g.worldToLocal(_w.copy(p));
      if (Math.abs(_w.z) * metres() < 0.1 && inRect([_w.x, _w.y], 0.8)) return true;
    }
    return false;
  }
  const aimed = [{ id: null, d: 0 }, { id: null, d: 0 }]; // i bersagli dei raggi, riusati
  const nearBase = (p) => baseBox.getWorldPosition(new THREE.Vector3()).distanceTo(p) < 0.06;

  xr = new XRApp(THREE, {
    renderer, scene, camera, kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win, stage, here: "transform-lab-xr",
    // Menu del palmo: il parametro scelto (azione principale), Azzera (Annulla per 5 s), Finestra, Centra, Laboratori, Esci.
    // A/X = parametro successivo, levetta ↕ = cambia il parametro scelto, ↔ = curva precedente o successiva.
    menu: {
      focal: { label: () => t("x.param", { p: S.sel }), icon: () => "sliders", run: () => { cycleSel(1); return "tap"; } },
      reset: () => {
        const snap = P();
        ACT.reset();
        return () => setP(snap);
      },
      param: (v, dt) => stickParam(v, dt),
      preset: (d) => cycleFam(d),
    },
    // le lavagne davanti a chi guarda, a 0,55 m, poco sotto gli occhi; il leggio dell'equazione più in basso e più vicino
    place: (f) => {
      stage.rotation.set(0, f.th, 0);
      stage.scale.setScalar(S0);
      stage.position.copy(f.pos).addScaledVector(f.d, 0.55);
      stage.position.y = f.hy - 0.2;
    },
    start: (mode) => {
      ui.xr = "immersive-" + mode;
      applyPalette("dark");
      baseBox.visible = true;
    },
    end: () => {
      ui.xr = null;
      for (const s of allSrc()) s.tl = null;
      baseBox.visible = false;
      applyPalette(isDark() ? "dark" : "light");
      stage.rotation.set(0, 0, 0);
      stage.scale.setScalar(S0);
      stage.position.set(0, 1.0, -0.6);
      camPlace();
      resize();
      update();
    },
    grab: (s) => (nearBase(s.pos) ? "base" : grab(s)),
    move: (s) => { if (s.eng !== "base" && s.eng !== "panel") move(s); },
    release: (s) => release(s),
    aim: (s) => {
      const out = aimed[s.i], id = nearOf(s);
      if (!id) return null;
      out.id = id;
      out.d = nearD;
      return out;
    },
    direct: (s) => nearBase(s.pos) || atBoard(s.pos),
    near: () => null, // le evidenziazioni le calcola after(), per mani e raggi insieme
    after: (near) => {
      const lit = {};
      for (const s of xr.SRC) {
        if (!s.active || s.eng || s.down) continue;
        if (s.kind === "hand" && nearBase(s.pos)) { lit.base = true; continue; }
        const id = hasRay(s) ? s.target && s.target.id : nearOf(s); // il raggio l'ha già trovato aim()
        if (id) lit[id] = true;
      }
      for (const s of xr.SRC) if (s.eng) lit[s.eng] = true;
      highlight(lit);
      baseBox.scale.setScalar(lit.base || near.base ? 1.15 : 1);
    },
    sync: {
      sig: () => [S.fam, S.form, S.h, S.k, S.a, S.b, S.sel, S.ghost, S.grid, S.links, S.showA, S.showP].join("|"),
      get: () => ({
        fam: S.fam, form: S.form, h: S.h, k: S.k, a: S.a, b: S.b, sel: S.sel,
        ghost: S.ghost, grid: S.grid, links: S.links, showA: S.showA, showP: S.showP,
      }),
      apply: (st) => {
        if (T.FAMILY_IDS.includes(st.fam)) S.fam = st.fam;
        for (const p of T.PARAMS) if (Number.isFinite(st[p])) S[p] = T.clampParam(p, st[p], S[p]);
        if (T.PARAMS.includes(st.sel)) S.sel = st.sel;
        for (const k of ["ghost", "grid", "links", "showA", "showP"]) if (typeof st[k] === "boolean") S[k] = st[k];
        if (T.FORMS.includes(st.form)) S.form = st.form;
        if (!S.showA && !S.showP) S.showA = S.showP = true;
        layoutViews();
        update();
      },
      placeCamera: () => camPlace(),
    },
  });

  // le maniglie e la curva si ingrossano quando una mano (o un raggio, o il mouse) ci arriva
  function highlight(lit) {
    const sc = (on, base) => (on ? base * 1.4 : base);
    A.hO.scale.setScalar(sc(lit.aO, 0.24));
    A.hX.scale.setScalar(sc(lit.aX, 0.2));
    A.hY.scale.setScalar(sc(lit.aY, 0.2));
    Pv.hO.scale.setScalar(sc(lit.pO, 0.24));
    Pv.hX.scale.setScalar(sc(lit.pX, 0.2));
    Pv.hY.scale.setScalar(sc(lit.pY, 0.2));
    const thick = !!lit.aC;
    if (thick !== A.thick) {
      A.thick = thick;
      drawPolys(A.curve, curveA, thick ? 0.11 : 0.075, 0.07);
    }
    Pv.grid.material.opacity = lit.pF ? 0.6 : 0.3;
    eqHover = eqHoverNext;
    eqHoverNext = null;
  }

  // ---------- palette ----------
  function applyPalette(name) {
    palName = name;
    C = PAL[name];
    scene.background = ui.xr === "immersive-ar" ? null : new THREE.Color(C.scene);
    D.repaint();
    for (const m of lineMats) if (C[m.userData.role]) m.color.set(C[m.userData.role]);
    winPal.C = C;
    winPal.name = name;
    win.paint();
    drawEqBoard(true);
    drawPanelEq();
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => {
    if (!ui.xr) applyPalette(dark ? "dark" : "light");
  });

  // ============================================================================
  // SCHERMO: camera, mouse (lo stesso codice delle prese XR, con il raggio del puntatore), tastiera
  // ============================================================================
  const cam = { yaw: 0, pitch: 0.16, dist: 0.95 };
  const target = new THREE.Vector3();
  function camPlace() {
    stage.updateMatrixWorld(true);
    stage.localToWorld(target.set(0, -1.9, 0));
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
    // su uno schermo stretto la camera si allontana, così le due lavagne restano intere
    const both = S.showA && S.showP;
    cam.dist = clamp((both ? 0.95 : 0.8) * Math.max(1, (both ? 1.5 : 0.95) / camera.aspect), 0.4, 3.6);
    camera.updateProjectionMatrix();
    camPlace();
  }
  new ResizeObserver(() => resize()).observe(view);

  const cv = $("cv");
  const _ndc = new THREE.Vector2();
  function pointerRay(e) {
    const r = cv.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _rc.setFromCamera(_ndc, camera);
    desk.rayO.copy(_rc.ray.origin);
    desk.rayD.copy(_rc.ray.direction);
  }
  function hideHint() {
    if (ui.hintHidden) return;
    ui.hintHidden = true;
    const h = $("stageHint");
    if (h) h.classList.add("away");
  }
  const drag = { mode: null, x: 0, y: 0 };
  cv.addEventListener("pointerdown", (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* un puntatore già rilasciato */ }
    drag.x = e.clientX;
    drag.y = e.clientY;
    pointerRay(e);
    desk.shift = e.shiftKey;
    const id = grab(desk);
    if (id) {
      desk.eng = id;
      drag.mode = "obj";
      hideHint();
      highlight({ [id]: true });
    } else drag.mode = "orbit";
    cv.classList.add("held");
  });
  cv.addEventListener("pointermove", (e) => {
    pointerRay(e);
    if (drag.mode === "obj") move(desk);
    else if (drag.mode === "orbit") {
      cam.yaw = clamp(cam.yaw - (e.clientX - drag.x) * 0.006, -1.2, 1.2);
      cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.005, -0.6, 1.2);
      camPlace();
    } else if (!ui.xr) {
      // al passaggio: le maniglie, la curva e i numeri sotto il puntatore si fanno vedere
      const id = nearOf(desk);
      highlight(id ? { [id]: true } : {});
      cv.style.cursor = id ? "pointer" : "";
      drawEqBoard();
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const endDrag = () => {
    if (drag.mode === "obj") {
      release(desk);
      desk.eng = null;
      highlight({});
    }
    drag.mode = null;
    cv.classList.remove("held");
  };
  cv.addEventListener("pointerup", endDrag);
  cv.addEventListener("pointercancel", endDrag);
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.4, 3.6);
    camPlace();
  }, { passive: false });

  // tastiera: h k a b scelgono il parametro, frecce lo cambiano (Maiusc: 5 volte), R azzera, [ ] curva
  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog, button")) return;
    const k = e.key.toLowerCase();
    if (T.PARAMS.includes(k) && !e.metaKey && !e.ctrlKey) {
      ACT["sel" + k]();
    } else if (["arrowright", "arrowleft", "arrowup", "arrowdown"].includes(k)) {
      e.preventDefault();
      const d = (k === "arrowright" || k === "arrowup" ? 1 : -1) * (e.shiftKey ? 5 : 1);
      const p = S.sel;
      markHot([p]);
      setShown(p, T.scrubValue(p, shown(p), d * (p === "a" || p === "b" ? 0.05 : 0.1), S.form));
    } else if (k === "r") {
      e.preventDefault();
      ACT.reset();
    } else if (k === "[" || k === "]") {
      cycleFam(k === "]" ? 1 : -1);
    }
  });

  // ============================================================================
  // PAGINA: esempi, equazione trascinabile, cursori, interruttori
  // ============================================================================
  $("resetBtn").addEventListener("click", ACT.reset);
  const famSel = $("famSel");
  function fillFams() {
    famSel.innerHTML = T.FAMILY_IDS.map((id) => `<option value="${id}">${t("pr." + id)} · ${T.BASE_EQ[id]}</option>`).join("");
    famSel.value = S.fam;
  }
  famSel.addEventListener("change", () => loadFam(famSel.value));

  // l'equazione nel pannello: lo stesso disegno, trascinabile col mouse o col dito
  const pcv = $("eqCv");
  let panelHits = [];
  function drawPanelEq() {
    if (ui.xr) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = pcv.clientWidth, h = pcv.clientHeight;
    if (!w || !h) return;
    if (pcv.width !== Math.round(w * dpr) || pcv.height !== Math.round(h * dpr)) {
      pcv.width = Math.round(w * dpr);
      pcv.height = Math.round(h * dpr);
    }
    const c = pcv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    panelHits = drawEquations(c, { x: 0, y: 0, w, h }, eqLines(), SH(), {
      size: 26, fmt, colors: C, sel: S.sel, hover: panelHover, hot, pad: 6,
    });
    pcv.setAttribute("aria-label", eqText().join(" · "));
  }
  new ResizeObserver(() => drawPanelEq()).observe(pcv);
  let panelHover = null;
  const pdrag = { p: null, x0: 0, v0: 0 };
  const panelXY = (e) => {
    const r = pcv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  pcv.addEventListener("pointerdown", (e) => {
    const [x, y] = panelXY(e);
    const h = hitAt(panelHits, x, y, e.pointerType === "touch" ? 14 : 4);
    if (!h) return;
    try { pcv.setPointerCapture(e.pointerId); } catch (err) { /* un puntatore già rilasciato */ }
    pdrag.p = h.p;
    pdrag.x0 = e.clientX;
    pdrag.v0 = shown(h.p);
    S.sel = h.p;
    markHot([h.p]);
    update();
  });
  pcv.addEventListener("pointermove", (e) => {
    if (pdrag.p) {
      const p = pdrag.p;
      const per = p === "a" || p === "b" ? 90 : 36; // pixel per unità
      markHot([p]);
      setShown(p, T.scrubValue(p, pdrag.v0, (e.clientX - pdrag.x0) / per, S.form));
      return;
    }
    const [x, y] = panelXY(e);
    const h = hitAt(panelHits, x, y, 4);
    const id = h ? h.p : null;
    pcv.style.cursor = id ? "ew-resize" : "";
    if (id !== panelHover) {
      panelHover = id;
      drawPanelEq();
    }
  });
  const pend = () => { pdrag.p = null; };
  pcv.addEventListener("pointerup", pend);
  pcv.addEventListener("pointercancel", pend);
  pcv.addEventListener("pointerleave", () => {
    if (panelHover) { panelHover = null; drawPanelEq(); }
  });

  for (const p of T.PARAMS) {
    $(p + "In").addEventListener("input", (e) => {
      S.sel = p;
      markHot([p]);
      setShown(p, parseFloat(e.target.value));
    });
  }
  $("tgGhost").addEventListener("click", ACT.ghost);
  $("tgGrid").addEventListener("click", ACT.grid);
  $("tgLinks").addEventListener("click", ACT.links);
  $("tgShowA").addEventListener("click", ACT.showA);
  $("tgShowP").addEventListener("click", ACT.showP);
  $("formSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) setForm(b.dataset.v);
  });

  function syncDom() {
    if (ui.xr) return; // nel visore la pagina è nascosta (si risincronizza all'uscita)
    famSel.value = S.fam;
    $("question").textContent = t("pq." + S.fam);
    for (const p of T.PARAMS) {
      const inp = $(p + "In");
      if (p === "a" || p === "b") {
        const L = T.SHOWN[S.form];
        inp.min = -L.max;
        inp.max = L.max;
      }
      if (document.activeElement !== inp || !inp.matches(":active")) inp.value = shown(p);
      $(p + "Out").textContent = num(shown(p));
    }
    $("tgGhost").setAttribute("aria-pressed", String(S.ghost));
    $("tgGrid").setAttribute("aria-pressed", String(S.grid));
    $("tgLinks").setAttribute("aria-pressed", String(S.links));
    $("readout").innerHTML = `<span>${esc(t("ro.sel"))}</span><b>${esc(S.sel + " = " + num(shown(S.sel)))}</b>`;
    for (const b of $("formSeg").querySelectorAll("button")) {
      b.classList.toggle("on", b.dataset.v === S.form);
      b.setAttribute("aria-pressed", String(b.dataset.v === S.form));
    }
    $("formNote").textContent = t("p.formNote." + S.form);
    $("tgShowA").setAttribute("aria-pressed", String(S.showA));
    $("tgShowP").setAttribute("aria-pressed", String(S.showP));
    drawPanelEq();
  }
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  function update() {
    A.title.set(t("view.active"));
    Pv.title.set(t("view.passive"));
    updateActive();
    updatePassive();
    drawEqBoard();
    syncDom();
  }

  onLang(() => {
    fillFams();
    update();
    drawEqBoard(true);
    xr.syncButtons();
    win.invalidate();
  });

  // ============================================================================
  // CICLO
  // ============================================================================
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
    if (hot.length && now > hotUntil && !allSrc().some((s) => s.tl)) {
      hot = [];
      drawEqBoard();
      drawPanelEq();
    }
    for (const B of BOARDS) if (B.flash.sprite.visible && now > B.flashUntil) B.flash.sprite.visible = false;
    if (presenting) {
      safe("eq", () => drawEqBoard());
      safe("window", () => win.frame(now, frameN));
    }
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ============================================================================
  // AVVIO
  // ============================================================================
  const init = readQuery(location.hash) || readQuery("#" + (store.get("state") || ""));
  if (init) Object.assign(S, init);
  layoutViews();
  fillFams();
  applyPalette(palName);
  update();
  resize();

  window.__app = {
    xr, menu: xr.menu, THREE, scene, camera, renderer, stage, S, ui, SRC: xr.SRC, ACT, panel: win.group, win, items,
    xrInput: (now, dt) => xr.input(now, dt), setP, loadFam, D, boards: { A, P: Pv }, eqGroup, desk, grab, move, release,
  };
  return {
    reset: () => {
      store.remove("state");
      Object.assign(S, { ghost: true, grid: true, links: true, sel: "h", showA: true, showP: true });
      setForm("div");
      layoutViews();
      resize();
      loadFam("parabola");
      ACT.reset();
    },
    share,
    url: shareUrl,
  };
}
