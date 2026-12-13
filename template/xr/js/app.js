// __NAME__ · app.js
// Scena Three.js, finestra flottante, interazione da schermo. Gli ingressi XR (mani e controller), la sessione, il
// menu del palmo con l'elenco dei laboratori XR e l'ordine di un fotogramma vengono da ../../kit/xr/app.js.
// Le linee spesse, le etichette, le frecce e gli assi da ../../kit/xr/draw.js. La matematica va in moduli puri e testati.
// Riferimento: `stage` (il "palco") contiene il cubo [−R, R]³ in unità matematiche (1 unità = stage.scale metri):
//   matematica (x, y, z) → Three.js (x, z, −y): x a destra, y verso il fondo, z verso l'alto.
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { XRDraw } from "../../kit/xr/draw.js";
import { rendererOptions } from "../../kit/xr/renderer.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, store } = kit;
  const sound = kit.sound || (() => {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const R = 4;                                          // il cubo [−4, 4]³
  const V = (x, y, z) => new THREE.Vector3(x, z, -y);   // matematica → Three.js
  const S0 = 0.09;                                      // 0,09 m per unità: l'asse x è largo ~0,72 m, alla portata del braccio
  const BASE = [R + 1.6, -R * 0.2, R + 0.4];            // cubo-base (coordinate Three.js del palco): in basso a destra, davanti
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- palette: token del laboratorio (apps.json) + i colori dei ruoli del palco ----------
  // scene: lo sfondo della scena (nel visore sempre scuro: si vede sia nel nero della VR sia nel passthrough)
  const PAL = {
    light: { scene: "__BG__", card: "__SURFACE__", ink: "__INK__", muted: "#5B6070", accent: "__ACCENT__", onaccent: "#FFFFFF", tile2: "__TILE2__", curve: "#C96A00", base: "#5B6070" },
    dark: { scene: "#13151A", card: "__SURFACE_DARK__", ink: "__INK_DARK__", muted: "#9AA1AE", accent: "__ACCENT_DARK__", onaccent: "#13151A", tile2: "__TILE2_DARK__", curve: "#FFB44D", base: "#9AA1AE" },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato ----------
  const PRESETS = [
    { id: "sine", f: (x, a) => a * Math.sin(x) },
    { id: "parab", f: (x, a) => (a * x * x) / 4 },
  ];
  const S = { preset: "sine", a: 1.5, x: 1, playing: false };
  const fn = () => PRESETS.find((p) => p.id === S.preset) || PRESETS[0];
  const ui = { xr: null };
  let xr = null; // kit/xr/app.js (dopo la finestra)
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);

  // ---------- THREE ----------
  const view = $("view");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: $("cv"), antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.02, 60);
  scene.add(camera);
  const stage = new THREE.Group();
  stage.userData.grab = { scalable: true, min: 0.3, max: 3 };
  stage.scale.setScalar(S0);
  stage.position.set(0, 1.0, -0.6);
  scene.add(stage);
  const D = new XRDraw(THREE, { palette: () => C });

  // ---------- il palco: assi, curva, punto, maniglia, cubo-base ----------
  const ticks = [];
  for (let k = -R; k <= R; k++) ticks.push(k);
  D.axis({ from: -R, to: R, at: (v) => V(v, 0, 0), ticks, name: "x", parent: stage });
  D.axis({ from: -R, to: R, at: (v) => V(0, 0, v), ticks, name: "y", parent: stage });
  const curve = D.segs(200, "curve", stage);
  const drop = D.segs(1, "muted", stage);
  const point = D.dot("curve", 0.16, stage);
  const handle = D.dot("tile2", 0.3, stage);
  const valLabel = D.label("", { size: 0.55, parent: stage });
  const baseBox = new THREE.Mesh(new THREE.BoxBufferGeometry(0.8, 0.8, 0.8), D.mat("base"));
  baseBox.position.set(...BASE);
  stage.add(baseBox);
  function buildCurve() {
    const pts = [], f = fn().f;
    let n = 0;
    for (let k = 0; k <= 160; k++) {
      const x = -R + (2 * R * k) / 160, y = f(x, S.a);
      if (Math.abs(y) > R) { n = curve.line(n, pts, 0.035); pts.length = 0; continue; } // la curva esce dal cubo: si interrompe
      pts.push(V(x, 0, y));
    }
    curve.end(curve.line(n, pts, 0.035));
  }
  function update() {
    const y = fn().f(S.x, S.a), inside = Math.abs(y) <= R;
    handle.position.copy(V(S.x, 0, 0));
    point.visible = inside;
    point.position.copy(V(S.x, 0, clamp(y, -R, R)));
    drop.set(0, V(S.x, 0, 0), V(S.x, 0, clamp(y, -R, R)), 0.015);
    drop.end(1);
    valLabel.set(inside ? `y = ${fmtNum(y, 2)}` : "—").at(V(S.x, 0, clamp(y, -R, R) + 0.7));
    syncDom();
  }
  function setX(x, src) {
    x = clamp(Math.round(x * 20) / 20, -R, R);
    if (x === S.x) return;
    if (src && Math.round(S.x) !== Math.round(x)) buzz(src, 0.2, 12); // un colpetto a ogni intero
    S.x = x;
    update();
  }
  function setA(a) { S.a = clamp(a, 0.5, 3); buildCurve(); update(); save(); }

  // ---------- azioni (le stesse da schermo, dalla finestra e dai tasti) ----------
  function loadPreset(id) { S.preset = id; buildCurve(); update(); save(); }
  function cyclePreset(d) { const i = PRESETS.findIndex((p) => p.id === S.preset); loadPreset(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id); }
  const ACT = {
    play: () => { S.playing = !S.playing; syncDom(); },
    reset: () => { S.playing = false; S.x = 1; update(); },
    prev: () => cyclePreset(-1),
    next: () => cyclePreset(1),
    recentre: () => xr.recentre(),
  };

  // ---------- link e salvataggio ----------
  const stateQuery = () => `p=${S.preset}&a=${S.a}`;
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const q = new URLSearchParams((h || "").replace(/^#/, ""));
    if (!q.has("p")) return null;
    return { preset: q.get("p"), a: parseFloat(q.get("a")) };
  }
  let saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => store.set("state", stateQuery()), 300); }
  function share() { try { navigator.clipboard.writeText(shareUrl()).then(() => toast(t("copied")), () => {}); } catch (e) { /* niente appunti */ } }

  // ---------- finestra flottante (kit/xr/window.js) ----------
  const winPal = { C, name: palName };
  const SL_A = { lbl: "p.param", min: 0.5, max: 3, step: 0.05, def: 1.5, get: () => S.a, set: (v) => setA(v), fmt: (v) => "a = " + fmtNum(v, 2) };
  const items = [
    // su ogni scheda: Avvia (l'unico pulsante in accento) e Azzera
    { id: "play", focal: true, box: XRW.at(0, 0, 2), label: () => t(S.playing ? "pause" : "play"), icon: () => (S.playing ? "pause" : "play") },
    { id: "reset", box: XRW.at(2, 0), label: () => t("reset"), icon: "reset" },
    // Esempio: ◀ nome ▶ e il parametro
    { id: "prev", tab: "main", box: { x: 28, y: XRW.at(0, 1).y, w: 110, h: XRW.L.bh }, tri: -1 },
    { id: "next", tab: "main", box: { x: 150, y: XRW.at(0, 1).y, w: 110, h: XRW.L.bh }, tri: 1 },
    { id: "name", tab: "main", kind: "label", box: XRW.at(1, 1, 3), label: () => t("pr." + S.preset) },
    { id: "slA", kind: "slider", tab: "main", box: XRW.at(0, 2, 4, XRW.L.slh), slider: SL_A },
    // Altro
    { id: "recentre", tab: "more", box: XRW.at(0, 1, 2), label: () => t("x.recentre"), icon: "target" },
  ];
  const win = new XRW.XRWindow(THREE, {
    hide: true, // ✕ accanto alla barra: nasconde la finestra (il menu del palmo la riporta)
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz: (s, k, ms) => buzz(s, k, ms),
    reduceMotion: () => reduceMotion,
    word: [...(document.querySelector("h1.word").textContent.replace(/lab.*$/i, ""))].map((ch, i) => [ch, ["a", "", "b", "", "k", ""][i % 6]]),
    tabs: [
      { id: "main", icon: "sliders", label: "p.preset" },
      { id: "more", icon: "settings", label: "x.more" },
    ],
    items,
    head: () => {
      const y = fn().f(S.x, S.a);
      return { value: `y = ${Math.abs(y) <= R ? fmtNum(y, 2) : "—"}`, sub: `x = ${fmtNum(S.x, 2)} · a = ${fmtNum(S.a, 2)}` };
    },
    foot: () => ({ left: t("pq." + S.preset), right: "" }),
    sig: () => [S.preset, S.a, S.x, S.playing, t("play")].join("|"),
    onPress: (it) => { ACT[it.id] && ACT[it.id](); return it.id === "play" ? (S.playing ? "on" : "off") : "tap"; },
    get sources() { return xr ? xr.SRC : []; },
  });
  scene.add(win.group);

  // ---------- XR: sorgenti, sessione, menu del palmo, ordine dell'input (kit/xr/app.js) ----------
  const _l = new THREE.Vector3();
  const localOf = (w) => stage.worldToLocal(_l.copy(w));
  const reach = () => 0.06 + 0.4 * stage.scale.x;
  // bersagli afferrabili: la maniglia di x e la base (mondo)
  function nearest(p) {
    let best = null, bd = reach();
    for (const [id, o] of [["x", handle], ["base", baseBox]]) { const d = o.getWorldPosition(new THREE.Vector3()).distanceTo(p); if (d < bd) { bd = d; best = id; } }
    return best;
  }
  xr = new XRApp(THREE, {
    renderer, scene, camera, kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win, stage, here: "__SLUG__",
    // Menu del palmo: Avvia, Azzera, Finestra, Centra, Laboratori XR, Esci.
    // A/X = Avvia, B/Y = Azzera, levetta ↕ = x, ↔ = esempio precedente/successivo.
    menu: {
      focal: { label: () => t(S.playing ? "pause" : "play"), icon: () => (S.playing ? "pause" : "play"), run: () => { ACT.play(); return S.playing ? "on" : "off"; } },
      reset: () => { const x0 = S.x; ACT.reset(); return () => setX(x0); }, // Annulla per 5 s
      param: (v, dt) => { S.playing = false; setX(S.x + v * 3 * dt); },
      preset: (d) => cyclePreset(d),
    },
    // il palco davanti a chi guarda: x alla portata del braccio (0,6 m), 0,4 m sotto gli occhi; la finestra la mette il kit
    place: (f) => {
      stage.rotation.set(0, f.th, 0); stage.scale.setScalar(S0);
      stage.position.copy(f.pos).addScaledVector(f.d, 0.6); stage.position.y = f.hy - 0.4;
    },
    start: (mode) => { ui.xr = "immersive-" + mode; applyPalette("dark"); },
    end: () => {
      ui.xr = null; applyPalette(isDark() ? "dark" : "light");
      stage.rotation.set(0, 0, 0); stage.scale.setScalar(S0); stage.position.set(0, 1.0, -0.6); camPlace(); resize(); update();
    },
    grab: (s) => {
      const id = nearest(s.pos);
      if (id === "x") { s.off = localOf(s.pos).x - S.x; S.playing = false; }
      return id;
    },
    move: (s) => { if (s.eng === "x") setX(localOf(s.pos).x - s.off, s); },
    near: (p) => nearest(p),
    after: (near) => { handle.scale.setScalar(near.x ? 0.4 : 0.3); baseBox.scale.setScalar(near.base ? 1.15 : 0.9); },
    sync: {
      get: () => ({ preset: S.preset, a: S.a, x: S.x, playing: S.playing }),
      apply: (st) => {
        const ch = st.preset !== S.preset || st.a !== S.a;
        if (PRESETS.some((p) => p.id === st.preset)) S.preset = st.preset;
        if (Number.isFinite(st.a)) S.a = clamp(st.a, 0.5, 3);
        if (Number.isFinite(st.x)) S.x = clamp(st.x, -R, R);
        S.playing = !!st.playing;
        if (ch) buildCurve();
        update();
      },
      placeCamera: () => camPlace(),
    },
  });

  // ---------- palette ----------
  function applyPalette(name) {
    palName = name; C = PAL[name];
    scene.background = ui.xr === "immersive-ar" ? null : new THREE.Color(C.scene);
    D.repaint();
    winPal.C = C; winPal.name = name; win.paint();
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => { if (!ui.xr) applyPalette(dark ? "dark" : "light"); });

  // ---------- schermo: camera orbitale, trascinamento della sfera, tastiera ----------
  const cam = { yaw: 0.5, pitch: 0.32, dist: 1.35 };
  const target = new THREE.Vector3();
  function camPlace() {
    stage.updateMatrixWorld(true);
    stage.localToWorld(target.set(0, 0, 0));
    camera.position.set(target.x + cam.dist * Math.sin(cam.yaw) * Math.cos(cam.pitch), target.y + cam.dist * Math.sin(cam.pitch), target.z + cam.dist * Math.cos(cam.yaw) * Math.cos(cam.pitch));
    camera.lookAt(target);
  }
  function resize() {
    if (renderer.xr.isPresenting) return;
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); camPlace();
  }
  new ResizeObserver(() => resize()).observe(view);
  const cv = $("cv");
  const drag = { mode: null, x: 0, y: 0 };
  const _ndc = new THREE.Vector2(), _rr = new THREE.Raycaster();
  function axisX(e) { // il punto dell'asse x più vicino al raggio del puntatore → x (unità del palco)
    const r = cv.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _rr.setFromCamera(_ndc, camera);
    const ray = _rr.ray, O = stage.localToWorld(V(0, 0, 0)), Dx = stage.localToWorld(V(1, 0, 0)).sub(O);
    const w0 = O.clone().sub(ray.origin), a = Dx.dot(Dx), b = Dx.dot(ray.direction), c = 1, d = Dx.dot(w0), ee = ray.direction.dot(w0);
    const den = a * c - b * b;
    return Math.abs(den) < 1e-12 ? null : (b * ee - c * d) / den;
  }
  function nearHandle(e) {
    const h = handle.getWorldPosition(new THREE.Vector3()).project(camera), r = cv.getBoundingClientRect();
    return Math.hypot(e.clientX - (((h.x + 1) / 2) * r.width + r.left), e.clientY - (((1 - h.y) / 2) * r.height + r.top)) < 40;
  }
  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId); drag.x = e.clientX; drag.y = e.clientY;
    drag.mode = nearHandle(e) ? "x" : "orbit";
    if (drag.mode === "x") { S.playing = false; syncDom(); }
    cv.classList.add("held");
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drag.mode) return;
    if (drag.mode === "x") { const x = axisX(e); if (x !== null) setX(x); }
    else { cam.yaw -= (e.clientX - drag.x) * 0.008; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.006, -1.2, 1.5); camPlace(); }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const endDrag = () => { drag.mode = null; cv.classList.remove("held"); };
  cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.5, 6); camPlace(); }, { passive: false });
  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog, button")) return;
    if (e.key === " ") { e.preventDefault(); ACT.play(); }
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); S.playing = false; setX(S.x + (e.key === "ArrowRight" ? 0.1 : -0.1)); }
  });

  // ---------- DOM ----------
  $("playBtn").addEventListener("click", ACT.play);
  $("resetBtn").addEventListener("click", ACT.reset);
  const psel = $("presetSel"), aIn = $("aIn");
  function fillPresets() { psel.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${t("pr." + p.id)}</option>`).join(""); psel.value = S.preset; }
  psel.addEventListener("change", () => loadPreset(psel.value));
  aIn.addEventListener("input", () => setA(+aIn.value));
  function syncDom() {
    if (ui.xr) return; // nel visore la pagina è nascosta: niente scritture nel DOM (si risincronizza all'uscita)
    const y = fn().f(S.x, S.a);
    $("readout").innerHTML = `<span>x</span><b>${fmtNum(S.x, 2)}</b><span>y</span><b>${Math.abs(y) <= R ? fmtNum(y, 2) : "—"}</b>`;
    $("playLbl").textContent = t(S.playing ? "pause" : "play");
    $("playIcon").innerHTML = kit.icon(S.playing ? "pause" : "play");
    psel.value = S.preset; aIn.value = S.a; $("aOut").textContent = fmtNum(S.a, 2);
    $("question").textContent = t("pq." + S.preset);
  }
  onLang(() => { fillPresets(); syncDom(); xr.syncButtons(); win.invalidate(); });

  // ---------- ciclo ----------
  const failed = {};
  function safe(name, f) { try { return f(); } catch (err) { if (!failed[name]) { failed[name] = true; console.error("Error in " + name + ":", err); $("xrnote").textContent = "Error in " + name + ": " + err.message; } return null; } }
  let tPrev = performance.now(), frameN = 0, dir = 1;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now; frameN++;
    const presenting = renderer.xr.isPresenting;
    if (presenting) { scene.updateMatrixWorld(true); safe("input", () => xr.input(now, dt)); }
    if (S.playing && !xr.spectating) {
      let x = S.x + dir * dt * 1.6;
      if (x >= R) { x = R; dir = -1; } if (x <= -R) { x = -R; dir = 1; }
      S.x = x; update();
    }
    if (presenting) safe("window", () => win.frame(now, frameN));
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  const init = readQuery(location.hash) || readQuery("#" + (store.get("state") || ""));
  if (init) { if (PRESETS.some((p) => p.id === init.preset)) S.preset = init.preset; if (Number.isFinite(init.a)) S.a = clamp(init.a, 0.5, 3); }
  fillPresets(); applyPalette(palName); buildCurve(); update(); camPlace(); resize();
  window.__app = { xr, menu: xr.menu, THREE, scene, camera, renderer, stage, S, ui, SRC: xr.SRC, ACT, panel: win.group, win, items, xrInput: (now, dt) => xr.input(now, dt), setX, D };
  return { reset: () => { store.remove("state"); loadPreset("sine"); setA(1.5); ACT.reset(); }, share, url: shareUrl };
}
