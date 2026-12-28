// Limit Lab XR · app.js
// Scena Three.js, mani, controller, mouse e dita, sfida, finestra nel visore e pagina.
// La matematica è in limit.js, band.js, tunnel.js; la presa in pinch.js; la sfida in challenge.js (tutti puri e provati
// in tests/). La shell XR, la finestra e il disegno 3D di base vengono da ../../kit/xr/.
/* global THREE */
import * as XRW from "../../kit/xr/window.js";
import { XRApp } from "../../kit/xr/app.js";
import { XRDraw } from "../../kit/xr/draw.js";
import { GrabController } from "../../kit/xr/grab.js";
import { rendererOptions } from "../../kit/xr/renderer.js";
import { PRESETS, EPS_MIN, EPS_MAX, DELTA_MIN, MAX_DELTA, getPreset, evalPreset, trueLimitOf, evaluateCorridor, computeDeltaMax } from "./limit.js";
import { frameOf, sampleF, pickX } from "./band.js";
import { makeBand, N_BEAMS } from "./band3d.js";
import { makeAxis, HL } from "./axes3d.js";
import { makeTunnel, DZ, KZ } from "./tunnel3d.js";
import { cost } from "./tunnel.js";
import { Caliper } from "./pinch.js";
import { Challenge } from "./challenge.js";

export function startApp(kit) {
  const { t, onLang, onTheme, isDark, toast, fmtNum, niceTicks, store } = kit;
  const sound = kit.sound || (() => {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // tanti decimali quanti servono: 0,45 · 0,045 · 0,0045
  const num = (v) => fmtNum(v, Math.abs(v) >= 0.1 || v === 0 ? 2 : Math.abs(v) >= 0.01 ? 3 : 4);

  const M = 0.03; // distanza degli assi dritti dalla finestra del grafico
  const FIT = 0.038; // mezza larghezza comoda di un intervallo tra le dita (7,6 cm in tutto)
  const BASE = [HL + 0.09, -HL - 0.06, 0.03];

  const PAL = {
    light: {
      scene: "#2CA58D", bg: "#2CA58D", card: "#F2FBF9", ink: "#052620", muted: "#3A625B", accent: "#C43B1B", onaccent: "#FFFFFF", tile2: "#FFD23F",
      beam: "#FFFFFF", fail: "#B1230A", ok: "#0B6E46", delta: "#0B3F7A", eps: "#FFD23F", tunnel: "#F2FBF9", reach: "#0B3F7A", base: "#3A625B", grid: "#0D5245",
    },
    dark: {
      scene: "#0B3A31", bg: "#0B4D40", card: "#0E2E28", ink: "#E6FAF6", muted: "#91BDB4", accent: "#FF886B", onaccent: "#071E1A", tile2: "#E9B92A",
      beam: "#7DF5C4", fail: "#FF5A40", ok: "#3DDC97", delta: "#6FC8FF", eps: "#FFC93C", tunnel: "#4FE0B0", reach: "#6FC8FF", base: "#91BDB4", grid: "#2C7366",
    },
  };
  let palName = isDark() ? "dark" : "light";
  let C = PAL[palName];

  // ---------- stato ----------
  const S = {
    preset: "linear", x0: 1, L: 1, eps: 0.6, delta: 0.45, holeVal: 0.5,
    step: 0, // 0 assi liberi · 1 dritti · 2 grafico · 3 tunnel
    band: true, hole: true, answer: true, reach: false, floor: true,
    kind: "rounds", mystery: false, fly: false,
  };
  const ui = { xr: null, hintGone: false };
  // scala di ogni asse in metri per unità (attuale e di arrivo) e centro della vista
  const Z = { x: 0.085, y: 0.065, tx: 0.085, ty: 0.065, hx: 0.085, hy: 0.065 };
  const mid = { x: 1, y: 1 };
  let prog = 0; // 0–4: assi che si raddrizzano, angolo che diventa vivo, grafico, tunnel
  let xr = null, evalRes = null, prevOk = null, dirty = true, pageDirty = true;
  let dragL = false, ready = false;
  const tries = []; // coppie (ε, δ) provate: { eps, delta, ok }
  const ch = new Challenge();
  let chMsg = "", chRemote = null;

  const preset = () => getPreset(S.preset);
  const buzz = (s, k, ms) => xr && xr.buzz(s, k, ms);
  const lBounds = () => {
    const lim = trueLimitOf(S.preset, S.x0), c = lim !== null && Number.isFinite(lim) ? lim : preset().defaultL;
    return [+(c - 1.6).toFixed(2), +(c + 1.6).toFixed(2)];
  };
  const chOn = () => (chRemote ? chRemote.on : ch.on);
  const locked = () => (chRemote ? chRemote.locked : ch.locked);
  const answerShown = () => S.answer && !locked();
  const hidden = () => S.mystery && (locked() || !ch.on); // la funzione misteriosa non ha nome finché non si risponde
  const fname = () => (hidden() ? t("pr.mystery") : t("pr." + S.preset));
  const ftext = () => (hidden() ? "f(x) = ?" : preset().formula);
  const touch = () => {
    dirty = true;
    pageDirty = true;
  };

  // ---------- THREE ----------
  const view = $("view"), cv = $("cv");
  const renderer = new THREE.WebGLRenderer(rendererOptions({ canvas: cv, antialias: true, alpha: true }));
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.xr.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 30);
  scene.add(camera);
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const stage = new THREE.Group(); // in metri
  stage.userData.grab = { scalable: true, min: 0.5, max: 3 };
  stage.position.set(0, 1.1, -0.55);
  scene.add(stage);
  const D = new XRDraw(THREE, { palette: () => C });

  const axX = makeAxis(THREE, D, stage, "delta"); // dominio
  const axY = makeAxis(THREE, D, stage, "eps"); // codominio
  const bandGroup = makeBand(THREE);
  stage.add(bandGroup.group);
  const tunnel = makeTunnel(THREE, D, HL, M);
  tunnel.group.visible = false;
  stage.add(tunnel.group);

  // pose degli assi: libere (si spostano con le palline) e dritte (gli assi di un grafico)
  const q = (z, y) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, y || 0, z, "YXZ"));
  const RAD = Math.PI / 180;
  const HOME = {
    x: { pos: V(0.2, -0.05, 0.03), quat: q(58 * RAD, 0.25) },
    y: { pos: V(-0.2, 0.03, 0), quat: q(103 * RAD, -0.2) },
  };
  const free = { x: { pos: HOME.x.pos.clone(), quat: HOME.x.quat.clone() }, y: { pos: HOME.y.pos.clone(), quat: HOME.y.quat.clone() } };
  const SQ = { x: { pos: V(0, -HL - M, 0), quat: q(0) }, y: { pos: V(-HL - M, 0, 0), quat: q(90 * RAD) } };

  // etichette e piccole maniglie
  const lbl = (role, size, o) => D.label("", Object.assign({ size, role, px: 50, w: 320, parent: stage }, o || {}));
  const lX = lbl("ink", 0.034), lY = lbl("ink", 0.034), lD = lbl("delta", 0.046, { px: 58 }), lE = lbl("eps", 0.046, { px: 58 });
  const nX = lbl("ink", 0.034), nY = lbl("ink", 0.034);
  const cube = (role, s, parent) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxBufferGeometry(s, s, s), D.mat(role)), new THREE.Mesh(new THREE.BoxBufferGeometry(s + 0.005, s + 0.005, s + 0.005), D.mat("ink", { side: THREE.BackSide })));
    parent.add(g);
    return g;
  };
  const baseBox = cube("base", 0.034, stage);
  baseBox.position.set(...BASE);
  const lHandle = cube("tile2", 0.017, stage), cHandle = cube("muted", 0.017, stage);
  const stems = D.segs(2, "ink", stage, { transparent: true, opacity: 0.55 });
  // i fili tra i polpastrelli e le ganasce, e la cornice (ε, δ) sul grafico
  const threads = D.segs(4, "ink", stage);
  const box = D.segs(4, "ink", stage, { transparent: true, opacity: 0.45 });

  // ---------- pose ----------
  const F = { cur: null };
  const _a = V(), _b = V(), _c = V(), _d = V();
  const ez = (x) => x * x * (3 - 2 * x);
  const seg = (k) => ez(clamp(prog - k, 0, 1));
  function poseAxes() {
    const s = seg(0);
    for (const [k, ax] of [["x", axX], ["y", axY]]) {
      if (s === 0 && ax.group.userData.held) {
        free[k].pos.copy(ax.group.position);
        free[k].quat.copy(ax.group.quaternion);
      } else {
        ax.group.position.lerpVectors(free[k].pos, SQ[k].pos, s);
        ax.group.quaternion.copy(free[k].quat).slerp(SQ[k].quat, s);
      }
      ax.group.updateMatrix();
    }
    const u = _a.set(1, 0, 0).applyQuaternion(axX.group.quaternion), v = _b.set(1, 0, 0).applyQuaternion(axY.group.quaternion);
    F.cur = frameOf(axX.group.position.toArray(), u.toArray(), axY.group.position.toArray(), v.toArray());
    bandGroup.setFrame(F.cur);
    bandGroup.U.uSharp.value = seg(1);
    bandGroup.U.uReveal.value = seg(2);
    bandGroup.graph.visible = prog > 2;
  }

  // ---------- scale ----------
  const val = (k) => (k === "x" ? S.delta : S.eps);
  const vmin = (k) => (k === "x" ? DELTA_MIN : EPS_MIN);
  const half = (k) => val(k) * Z["t" + k]; // mezza larghezza (a scala raggiunta)
  const zMax = (k) => FIT / vmin(k), zMin = (k) => HL / (k === "x" ? 2.6 : 3);
  // porta l'intervallo a una mezza larghezza comoda; false se l'asse non può andare oltre
  function zoomTo(k, h) {
    const to = clamp((h || FIT) / val(k), zMin(k), zMax(k));
    const moved = Math.abs(Math.log(to / Z["t" + k])) > 0.05;
    Z["t" + k] = to;
    dirty = true;
    return moved;
  }
  // un valore cambiato non con le mani (cursore, tastiera, sfida): si resta in una misura che si vede e si afferra
  function fit(k) {
    const h = half(k);
    if (h < 0.0115 || h > 0.115) zoomTo(k);
  }
  function zoomHome(jump) {
    const p = preset();
    Z.hx = clamp(FIT / p.defaultDelta, zMin("x"), zMax("x"));
    Z.hy = clamp(FIT / p.defaultEps, zMin("y"), zMax("y"));
    if (jump) [Z.tx, Z.ty] = [Z.hx, Z.hy];
  }

  // ---------- valori ----------
  function record() {
    const last = tries[tries.length - 1];
    if (!evalRes) return;
    if (last && Math.hypot(Math.log(last.eps / S.eps), Math.log(last.delta / S.delta)) < 0.22) return;
    tries.push({ eps: S.eps, delta: S.delta, ok: evalRes.ok });
    if (tries.length > 24) tries.shift();
  }
  function evaluate() {
    evalRes = evaluateCorridor(S.preset, S.x0, S.L, S.eps, S.delta, S.holeVal);
    if (ready && prevOk !== null && prevOk !== evalRes.ok) sound(evalRes.ok ? "on" : "off");
    prevOk = evalRes.ok;
  }
  let tickAt = { x: 0, y: 0 };
  function feelTick(k, s) {
    // un clic a ogni dodicesimo di giro di scala: la mano sente che l'intervallo si muove
    const n = Math.round(Math.log2(val(k)) * 5);
    if (n === tickAt[k]) return;
    tickAt[k] = n;
    const now = performance.now();
    if (now - (feelTick.t || 0) < 45) return;
    feelTick.t = now;
    sound("tick", clamp((Math.log10(val(k)) + 3) / 3, 0, 1));
    buzz(s, 0.14, 6);
  }
  function setEps(v, o) {
    if (locked() && !(o && o.force)) return false;
    v = clamp(v, EPS_MIN, EPS_MAX);
    if (v === S.eps) return false;
    S.eps = v;
    if (!(o && o.hand)) fit("y");
    evaluate();
    touch();
    return true;
  }
  function setDelta(v, o) {
    v = clamp(v, DELTA_MIN, MAX_DELTA);
    if (v === S.delta) return false;
    S.delta = v;
    if (!(o && o.hand)) fit("x");
    evaluate();
    touch();
    return true;
  }
  const stopFly = () => {
    S.fly = false;
    pageDirty = true;
  };
  function setL(v) {
    if (locked()) return;
    const [lo, hi] = lBounds();
    v = clamp(Math.round(v * 100) / 100, lo, hi);
    if (v === S.L) return;
    // il limite vero fa da calamita: lo si centra anche a mano
    const lim = trueLimitOf(S.preset, S.x0);
    S.L = lim !== null && Math.abs(v - lim) < 0.02 ? lim : v;
    tries.length = 0;
    evaluate();
    touch();
  }
  function setX0(v) {
    const p = preset();
    if (!p.movableX0 || locked()) return;
    v = clamp(Math.round(v * 20) / 20, p.x0Range[0], p.x0Range[1]);
    if (v === S.x0) return;
    S.x0 = v;
    const lim = trueLimitOf(p, v);
    if (lim !== null && Number.isFinite(lim)) S.L = lim;
    tries.length = 0;
    syncRanges();
    evaluate();
    touch();
  }
  function setHole(v) {
    const p = preset();
    if (!p.hasMovableDot) return;
    S.holeVal = clamp(Math.round(v * 20) / 20, p.holeRange[0], p.holeRange[1]);
    evaluate();
    touch();
  }
  function setStep(n) {
    if (n >= 2 && S.mystery && hidden()) {
      toast(t("st.mystery"), { kind: "warn" });
      sound("stop");
      n = Math.min(n, 1);
    }
    if (n === S.step) return;
    S.step = n;
    touch();
    saveSoon();
  }

  function loadPreset(id, o) {
    o = o || {};
    if (ch.on) endChallenge(true);
    const p = getPreset(id);
    S.preset = p.id;
    S.mystery = !!o.mystery;
    S.fly = false;
    S.x0 = p.x0;
    S.L = p.trueLimit !== null ? p.trueLimit : p.defaultL;
    S.eps = p.defaultEps;
    S.delta = p.defaultDelta;
    S.holeVal = p.defaultHoleVal !== null ? p.defaultHoleVal : 0.5;
    if (S.mystery && S.step > 1) S.step = 1;
    tries.length = 0;
    prevOk = null;
    zoomHome(true);
    if (o.jump) [Z.x, Z.y] = [Z.tx, Z.ty];
    mid.x = S.x0;
    mid.y = S.L;
    syncRanges();
    evaluate();
    respawnAll();
    touch();
    saveSoon();
  }
  function mystery() {
    const ids = PRESETS.map((p) => p.id).filter((id) => id !== S.preset);
    loadPreset(ids[Math.floor(Math.random() * ids.length)], { mystery: true });
  }
  function cyclePreset(d) {
    const i = PRESETS.findIndex((p) => p.id === S.preset);
    loadPreset(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id);
  }

  // ---------- sfida ----------
  let msgUntil = 0;
  const say = (key, args, ms) => {
    chMsg = t(key, args);
    msgUntil = ms ? performance.now() + ms : 0;
    pageDirty = true;
  };
  function startChallenge() {
    S.fly = false;
    tries.length = 0;
    // si parte da una fascia larga: il primo turno si capisce
    const p = preset();
    if (S.eps < p.defaultEps * 0.6) {
      S.eps = p.defaultEps;
      fit("y");
    }
    if (S.step === 3) S.step = 1;
    ch.start(S.kind, { preset: S.preset, x0: S.x0, L: S.L, hole: S.holeVal, eps: S.eps });
    say(S.kind === "chase" ? "ch.run" : "ch.close");
    sound("open");
    evaluate();
    touch();
  }
  function endChallenge(quiet) {
    ch.stop();
    chMsg = "";
    S.mystery = false;
    if (!quiet) sound("close");
    touch();
  }
  function claim(what) {
    if (!ch.on || ch.state === "end") return;
    const r = ch.claim(what);
    if (!r.reply) return;
    if (r.right) {
      for (const w of ch.wins) if (!tries.some((x) => x.eps === w.eps)) tries.push({ eps: w.eps, delta: w.delta, ok: true });
      say("ch." + r.reply, { L: num(S.L) });
      sound("done");
      buzzAll(0.6, 60);
      S.answer = true;
      setTimeout(() => ch.state === "end" && setStep(3), 1500);
    } else {
      say("ch." + r.reply, null, r.reply === "exists" ? 3500 : 0);
      sound("stop");
      buzzAll(0.8, 40);
    }
    touch();
  }
  const buzzAll = (k, ms) => xr && xr.SRC.forEach((s) => buzz(s, k, ms));
  function stepChallenge(dt, now) {
    if (!ch.on || ch.state === "end") return;
    const h0 = ch.hold, st0 = ch.state, e0 = ch.eps;
    const ev = ch.step(dt, evalRes.ok, S.delta);
    if (ch.eps !== e0 || S.eps !== ch.eps) setEps(ch.eps, { force: true });
    if (ev === "locked") {
      sound("stop");
      axY.lock.userData.shake = now;
      say(ch.counter ? "ch.counter" : "ch.aim");
    } else if (ev === "won") {
      sound("done");
      buzzAll(0.5, 40);
      say(ch.wins.length >= ch.o.goal ? "ch.ask" : "ch.won");
      tries.push({ eps: S.eps, delta: S.delta, ok: true });
    } else if (ev === "deeper") {
      sound("pick");
      tries.push({ eps: S.eps, delta: S.delta, ok: true });
      if (ch.wins.length === ch.o.goal) say("ch.ask", null, 5000);
    } else if (ev === "floor") say("ch.floor");
    else if (ev === "wait") say("ch.wait");
    if (ch.state !== st0 && ch.state === "close" && !ch.counter) say("ch.close");
    if (now < msgUntil) return;
    if (ch.kind === "chase" && !ch.waiting && !msgUntil && chMsg === t("ch.wait")) say("ch.run");
    else if (msgUntil) say(ch.kind === "chase" ? (ch.waiting ? "ch.wait" : "ch.run") : "ch.aim");
    if (ch.state === "aim" && !ch.floor) {
      if (h0 === 0 && ch.hold > 0) say("ch.hold");
      else if (h0 > 0 && ch.hold === 0) say("ch.aim");
    }
    if (h0 !== ch.hold) pageDirty = true;
  }

  // il tunnel percorso: ε scende da solo e δ è sempre la risposta migliore
  function toggleFly() {
    if (S.fly) return stopFly();
    if (ch.on) endChallenge(true);
    setStep(3);
    S.answer = true;
    S.eps = Math.max(preset().defaultEps, 1e-3);
    S.fly = true;
    Z.ty = clamp(FIT / S.eps, zMin("y"), zMax("y"));
    touch();
  }
  function stepFly(dt) {
    if (!S.fly || prog < 3.95) return;
    const e = S.eps * Math.pow(0.5, dt / 1.5), best = computeDeltaMax(S.preset, S.x0, S.L, e, S.holeVal);
    if (best <= 0 || e <= EPS_MIN * 1.02) {
      stopFly();
      sound(best <= 0 ? "stop" : "done");
      return;
    }
    setEps(e, { force: true });
    setDelta(best * 0.985);
  }

  // ---------- azioni ----------
  const ACT = {
    challenge: () => (ch.on ? endChallenge() : startChallenge()),
    always: () => claim("always"),
    never: () => claim("never"),
    reset: () => {
      if (ch.on) endChallenge(true);
      loadPreset(S.preset);
    },
    axes: () => {
      for (const k of ["x", "y"]) {
        free[k].pos.copy(HOME[k].pos);
        free[k].quat.copy(HOME[k].quat);
      }
      setStep(0);
      touch();
    },
    zoom: () => {
      zoomHome(true);
      touch();
    },
    fly: toggleFly,
    prev: () => cyclePreset(-1),
    next: () => cyclePreset(1),
    mystery,
    recentre: () => xr && xr.recentre(),
  };
  for (const k of ["band", "hole", "answer", "reach", "floor"])
    ACT[k] = () => {
      S[k] = !S[k];
      touch();
      saveSoon();
    };
  for (let i = 0; i < 4; i++) ACT["step" + i] = () => setStep(i);
  const setKind = (k) => {
    S.kind = k;
    if (ch.on) endChallenge(true);
    touch();
  };

  // ---------- raggi ----------
  const B = [];
  for (let i = 0; i < N_BEAMS; i++) B.push({ x: 0, y: 0, age: 0, dur: 0.7 });
  let escI = 0;
  function spawn(b) {
    let x = pickX(S.x0, S.delta, Math.random());
    // se qualche raggio scappa, si deve vedere: il caso da solo potrebbe non pescarlo
    const esc = evalRes && !evalRes.ok ? evalRes.escapePoints : null;
    if (esc && esc.length && Math.random() < 0.22) {
      const e = esc[escI++ % esc.length], j = e.x + (Math.random() - 0.5) * 0.04 * S.delta;
      x = Math.abs(j - S.x0) < S.delta && Math.abs(evalPreset(S.preset, j, S.holeVal) - S.L) >= S.eps ? j : e.x;
    }
    b.x = x;
    b.y = evalPreset(S.preset, x, S.holeVal);
    b.dur = 0.62 + 0.2 * Math.random();
  }
  function respawnAll() {
    for (const b of B) {
      spawn(b);
      b.age = Math.random() * 2.2;
    }
  }
  let ghost = 0;
  function stepBeams(dt) {
    const arr = bandGroup.beams;
    let n = 0;
    const put = (x, y, age, kind) => {
      arr[n++] = (x - mid.x) * Z.x;
      arr[n++] = clamp((y - mid.y) * Z.y, -9, 9);
      arr[n++] = age;
      arr[n++] = kind;
    };
    const slow = reduceMotion ? 0.5 : 1;
    for (const b of B) {
      b.age += (dt * slow) / b.dur;
      if (b.age > 2.2) {
        b.age = (b.age - 2.2) % 0.3;
        spawn(b);
      }
      if (Number.isFinite(b.y)) put(b.x, b.y, b.age, 0);
    }
    // il raggio di x0, che la definizione non guarda
    const y0 = evalPreset(S.preset, S.x0, S.holeVal);
    if (S.hole && Number.isFinite(y0)) {
      ghost = (ghost + (dt * slow) / 1.1) % 2.2;
      put(S.x0, y0, ghost, 1);
    }
    // i due bordi della banda
    for (const s of [-1, 1]) {
      const x = S.x0 + s * S.delta * 0.9999, y = evalPreset(S.preset, x, S.holeVal);
      if (S.band && Number.isFinite(y)) put(x, y, 1, 2);
    }
    bandGroup.flush(n / 4);
  }

  // ---------- ridisegno (solo quando qualcosa è cambiato) ----------
  const bandPts = [], graphPts = [];
  let tunSig = "", tickSig = "";
  function rebuild() {
    const lc = (S.L - mid.y) * Z.y, xc = (S.x0 - mid.x) * Z.x;
    const U = bandGroup.U;
    U.uL.value = lc;
    U.uEps.value = S.eps * Z.y;
    U.uD.value = S.delta * Z.x;
    U.uHL.value = HL;
    axX.setInterval(xc, S.delta * Z.x);
    axY.setInterval(lc, S.eps * Z.y);
    sampleF(S.preset, S.x0, S.x0 - S.delta, S.x0 + S.delta, 56, bandPts);
    bandGroup.setBand(bandPts, Z.x, Z.y, mid.x, mid.y);
    bandGroup.band.visible = S.band;
    if (prog > 2) {
      const w = HL / Z.x;
      sampleF(S.preset, S.x0, mid.x - w, mid.x + w, 150, graphPts);
      bandGroup.setGraph(graphPts, Z.x, Z.y, mid.x, mid.y);
    }
    // tacche
    const ts = [mid.x, mid.y, Z.x, Z.y].map((v) => v.toPrecision(5)).join();
    if (ts !== tickSig) {
      tickSig = ts;
      for (const [k, ax] of [["x", axX], ["y", axY]]) {
        const w = HL / Z[k], a = mid[k] - w, b = mid[k] + w, big = niceTicks(a, b, 5);
        ax.setTicks(big, niceTicks(a, b, 26), (v) => (v - mid[k]) * Z[k]);
      }
    }
    // cornice (ε, δ) sul grafico
    const g = seg(2);
    box.visible = g > 0.02 && prog < 3.02;
    if (box.visible) {
      const w = Math.min(HL, S.delta * Z.x), lo = clamp(lc - S.eps * Z.y, -HL, HL), hi = clamp(lc + S.eps * Z.y, -HL, HL), P = [V(xc - w, lo), V(xc + w, lo), V(xc + w, hi), V(xc - w, hi)];
      for (let i = 0; i < 4; i++) box.set(i, P[i], P[(i + 1) % 4], 0.0012 * g);
      box.end(4);
    }
    // tunnel
    const grow = seg(3);
    tunnel.group.visible = grow > 0.01;
    if (tunnel.group.visible) {
      const Q = { preset: S.preset, x0: S.x0, L: S.L, hole: S.holeVal, sx: Z.x, sy: Z.y, xc: mid.x, yc: mid.y, grow, answer: answerShown(), reach: S.reach, floor: S.floor, fmt: (m) => t("m.wall", { v: num(m) }) };
      const sig = [Q.preset, Q.x0, Q.L, Z.x, Z.y, mid.x, mid.y, grow, Q.answer, Q.reach, Q.floor, palName, t("fly")].join();
      if (sig !== tunSig) {
        tunSig = sig;
        tunnel.build(Q);
      }
      tunnel.slice({ x0: S.x0, L: S.L, sx: Z.x, sy: Z.y, xc: mid.x, yc: mid.y, eps: S.eps, delta: S.delta, ok: evalRes.ok, tries });
    }
    placeLabels(xc, lc);
  }
  const _u = V(), _n = V();
  function placeLabels(xc, lc) {
    const f = F.cur, at = (A, u, a, n, k) => _c.fromArray(A).addScaledVector(_u.fromArray(u), a).addScaledVector(_n.fromArray(n), k);
    lX.set(`x₀ = ${num(S.x0)}`).at(at(f.A, f.u, xc, f.nA, -0.034));
    lY.set(`L = ${num(S.L)}`).at(at(f.B, f.v, clamp(lc, -HL, HL), f.nB, -0.078));
    const da = clamp(S.delta * Z.x, 0.05, HL - 0.02), ea = clamp(S.eps * Z.y, 0.045, HL - 0.02);
    lD.set(`δ = ${num(S.delta)}`).at(at(f.A, f.u, xc + da, f.nA, -0.088));
    lE.set(`ε = ${num(S.eps)}`).at(at(f.B, f.v, lc + ea, f.nB, -0.09));
    // la lente: quante volte l'asse è ingrandito rispetto all'inizio
    const lens = (k) => {
      const m = Z["t" + k] / Z["h" + k];
      return Math.abs(Math.log(m)) < 0.12 ? "" : `  ${fmtNum(m, m < 9.95 ? 1 : 0)}×`;
    };
    nX.set("x" + lens("x")).at(at(f.A, f.u, HL + 0.05, f.nA, 0));
    nY.set("f(x)" + lens("y")).at(at(f.B, f.v, HL + 0.055, f.nB, 0));
    // la maniglia di L e quella del valore isolato c, fuori dall'asse
    const showL = !locked() && !S.fly, showC = preset().hasMovableDot && S.hole && !hidden();
    lHandle.visible = showL;
    cHandle.visible = showC;
    const lk = -0.15, cb = clamp((S.holeVal - mid.y) * Z.y, -HL, HL);
    let n = 0;
    if (showL) {
      lHandle.position.copy(at(f.B, f.v, clamp(lc, -HL, HL), f.nB, lk));
      stems.set(n++, lHandle.position, _d.copy(at(f.B, f.v, clamp(lc, -HL, HL), f.nB, -0.012)), 0.0009);
    }
    if (showC) {
      cHandle.position.copy(at(f.B, f.v, cb, f.nB, 0.05));
      stems.set(n++, cHandle.position, _d.copy(at(f.B, f.v, cb, f.nB, 0.004)), 0.0009);
    }
    stems.end(n);
    axY.lock.position.copy(at(f.B, f.v, clamp(lc, -HL, HL), f.nB, -0.15));
  }

  // ---------- il calibro: mani sugli intervalli ----------
  const hands = [0, 1].map(() => ({ cal: new Caliper(), axis: null, last: V(), speed: 0, tips: [V(), V()], jaw: [V(), V()], show: false }));
  const axisOf = (k) => (k === "x" ? axX : axY);
  const centerOf = (k) => (k === "x" ? (S.x0 - mid.x) * Z.x : (S.L - mid.y) * Z.y);
  const _p = V(), _t0 = V(), _t1 = V(), _dir = V();
  // la mano rispetto a un asse, in metri veri: distanza, posizione lungo l'asse, allineamento
  function gauge(k, p, t0, t1, out) {
    const f = F.cur, A = k === "x" ? f.A : f.B, u = _u.fromArray(k === "x" ? f.u : f.v), sc = stage.scale.x;
    _d.copy(p).sub(_c.fromArray(A));
    const al = _d.dot(u);
    out.perp = Math.sqrt(Math.max(0, _d.lengthSq() - al * al)) * sc;
    out.along = (al - centerOf(k)) * sc;
    _dir.copy(t1).sub(t0);
    const l = _dir.length();
    out.align = l > 1e-5 ? Math.abs(_dir.dot(u)) / l : 1;
    out.sign = _dir.dot(u) >= 0 ? 1 : -1;
    out.w = 2 * half(k) * sc;
    return out;
  }
  const gA = {}, gB = {};
  function stepHand(s, dt) {
    const h = hands[s.i], cal = h.cal, sc = stage.scale.x;
    const busy = s.eng && s.eng !== "cal"; // la mano sta facendo altro (finestra, asse, palco)
    if (busy) {
      cal.reset();
      h.axis = null;
      h.show = false;
      return;
    }
    const ok = s.active && s.kind === "hand";
    let g = gA;
    if (ok) {
      stage.worldToLocal(_p.copy(s.pos));
      stage.worldToLocal(_t1.copy(s.tip));
      _t0.copy(_p).multiplyScalar(2).sub(_t1); // il pollice: s.pos è il punto di mezzo
      h.speed += (1 - Math.exp(-dt * 20)) * ((_p.distanceTo(h.last) * sc) / dt - h.speed);
      h.last.copy(_p);
      const other = hands[1 - s.i];
      if (!cal.held) {
        // l'asse più vicino, se l'altra mano non ce l'ha già
        gauge("x", _p, _t0, _t1, gA);
        gauge("y", _p, _t0, _t1, gB);
        const freeOf = (k) => !(other.axis === k && other.cal.held);
        const near = (m) => m.perp + Math.max(0, Math.abs(m.along) - m.w / 2);
        const k = !freeOf("x") ? "y" : !freeOf("y") ? "x" : near(gA) <= near(gB) ? "x" : "y";
        if (k !== h.axis) {
          cal.reset();
          h.axis = k;
        }
        g = k === "x" ? gA : gB;
      } else gauge(h.axis, _p, _t0, _t1, gA);
    } else {
      // senza mano: la misura non conta, ma l'intervallo può essere cambiato
      g.perp = g.along = 0;
      g.align = 1;
      g.w = h.axis ? 2 * half(h.axis) * sc : 0;
    }
    const k = h.axis;
    if (!k) return;
    const ev = cal.step({ dt, ok, a: ok ? _t0.distanceTo(_t1) * sc : 0, perp: g.perp, along: g.along, align: g.align, speed: h.speed, w: g.w, locked: k === "y" && locked() });
    const set = (w) => (k === "x" ? setDelta : setEps)(w / 2 / sc / Z["t" + k], { hand: true });
    if (ev === "catch") {
      sound("pick");
      dismissHint();
      S.fly = false;
      tickAt[k] = Math.round(Math.log2(val(k)) * 5);
    } else if (ev === "drop") {
      if (cal.w !== null) set(cal.w);
      record();
      sound("tap");
      saveSoon();
    } else if (ev === "dive" || ev === "surface") {
      record();
      const f = FIT * (ev === "dive" ? 0.62 : 0.5); // ricompare largo 4,7 cm, o 3,8
      sound(zoomTo(k, f / sc) ? (ev === "dive" ? "open" : "close") : "stop");
    } else if (ev === "refuse") {
      axY.lock.userData.shake = performance.now();
      sound("stop");
      say("ch.lockedToast", null, 2200);
    }
    if (cal.state === "held" && cal.w !== null && set(cal.w)) feelTick(k, s);
    // finché tiene, la mano non afferra altro (kit: s.eng)
    if (ok) s.eng = cal.held ? "cal" : s.eng === "cal" ? null : s.eng;
    h.show = ok && cal.held;
    if (h.show) {
      const ax = axisOf(k), c = centerOf(k), w = half(k) * (Z[k] / Z["t" + k]);
      const [a, b] = g.sign > 0 ? [_t0, _t1] : [_t1, _t0];
      h.tips[0].copy(a);
      h.tips[1].copy(b);
      ax.group.updateMatrix();
      h.jaw[0].set(clamp(c - w, -HL, HL), 0, 0).applyMatrix4(ax.group.matrix);
      h.jaw[1].set(clamp(c + w, -HL, HL), 0, 0).applyMatrix4(ax.group.matrix);
    }
  }
  function drawHands() {
    let n = 0;
    const on = { x: null, y: null };
    for (const h of hands) {
      if (h.axis && (h.cal.held || h.cal.state === "near")) on[h.axis] = h.cal;
      if (!h.show) continue;
      for (let i = 0; i < 2; i++) threads.set(n++, h.tips[i], h.jaw[i], h.cal.state === "held" ? 0.0016 : 0.0006);
    }
    threads.end(n);
    for (const k of ["x", "y"]) {
      const ax = axisOf(k), cal = on[k], hot = cal ? (cal.state === "held" ? 1.22 : 1.1) : grabHot[k] ? 1.22 : 1;
      for (const j of ax.jaws) {
        const v = j.scale.y + (hot - j.scale.y) * 0.3;
        j.scale.set(1, v, v);
      }
      const e = edge[k];
      if (cal && cal.held) ax.setRing(Math.max(cal.dive, cal.surf), cal.surf > cal.dive);
      else ax.setRing(e ? e.dive : 0, false);
    }
  }

  // ---------- estremi trascinati (controller, mouse, dito): una ganascia alla volta, l'altra la segue ----------
  // Scarto fisso alla presa, quindi niente salti; tenuta al minimo, l'asse si ingrandisce come con le dita chiuse.
  const edge = { x: null, y: null }, grabHot = { x: false, y: false };
  function edgeStart(k, side, along) {
    edge[k] = { side, off: half(k) - side * (along - centerOf(k)), dive: 0 };
    S.fly = false;
    dismissHint();
  }
  function edgeMove(k, along, s) {
    const e = edge[k];
    if (!e) return;
    e.along = along;
    const h = Math.max(0.0015, e.side * (along - centerOf(k)) + e.off);
    e.small = h < 0.004;
    if ((k === "x" ? setDelta : setEps)(h / Z["t" + k], { hand: true })) feelTick(k, s);
  }
  function edgeEnd(k) {
    if (!edge[k]) return;
    edge[k] = null;
    fit(k);
    record();
    saveSoon();
  }
  function stepEdges(dt) {
    for (const k of ["x", "y"]) {
      const e = edge[k];
      if (!e) continue;
      if (e.wait > 0) {
        e.wait -= dt;
        continue;
      }
      e.dive = e.small ? Math.min(1, e.dive + dt / 0.45) : 0;
      if (e.dive < 1) continue;
      e.dive = 0;
      e.small = false;
      e.wait = 0.25;
      sound(zoomTo(k, FIT * 0.62) ? "open" : "stop");
      e.off = half(k) - e.side * (e.along - centerOf(k));
    }
  }
  const refuse = () => {
    axY.lock.userData.shake = performance.now();
    sound("stop");
    say("ch.lockedToast", null, 2200);
  };

  // ---------- cartello della sfida nel visore ----------
  const CWp = 900, CHp = 300, CWm = 0.46, CHm = (CWm * CHp) / CWp;
  const cardCv = document.createElement("canvas");
  cardCv.width = CWp;
  cardCv.height = CHp;
  const cardTex = new THREE.CanvasTexture(cardCv);
  cardTex.anisotropy = 4;
  const card = new THREE.Mesh(new THREE.PlaneBufferGeometry(CWm, CHm), new THREE.MeshBasicMaterial({ map: cardTex }));
  card.position.set(0, HL + 0.2, -0.06);
  card.visible = false;
  stage.add(card);
  const BTN = { always: { x: 24, y: 196, w: 414, h: 82 }, never: { x: 462, y: 196, w: 414, h: 82 } };
  let cardSig = "", cardHover = null;
  const chView = () =>
    chRemote || { on: ch.on, locked: ch.locked, end: ch.state === "end", round: ch.round, kind: ch.kind, hold: Math.round(ch.hold * 20) / 20, msg: chMsg, claims: ch.on && ch.state !== "end" && ch.state !== "close" };
  const chTitle = (v) => (v.kind === "chase" ? t("ch.chase") : t("ch.round", { n: v.round }));
  function wrap(c, text, x, y, w, lh, max) {
    const words = text.split(" ");
    let line = "", n = 0;
    for (const wd of words) {
      if (line && c.measureText(line + " " + wd).width > w && n < max - 1) {
        c.fillText(line, x, y + n++ * lh);
        line = wd;
      } else line = line ? line + " " + wd : wd;
    }
    c.fillText(line, x, y + n * lh, w);
  }
  function drawCard() {
    const v = chView();
    card.visible = v.on && !!(ui.xr || (xr && xr.spectating));
    if (!card.visible) return;
    const sig = [v.end, v.round, v.kind, v.hold, v.msg, v.claims, num(S.eps), cardHover, palName].join("|");
    if (sig === cardSig) return;
    cardSig = sig;
    const c = cardCv.getContext("2d"), f = (n) => `700 ${n}px "Space Mono", monospace`;
    c.fillStyle = v.end ? C.ok : C.card;
    c.fillRect(0, 0, CWp, CHp);
    c.strokeStyle = C.ink;
    c.lineWidth = 8;
    c.strokeRect(4, 4, CWp - 8, CHp - 8);
    const fg = v.end ? C.card : C.ink;
    c.fillStyle = fg;
    c.textBaseline = "top";
    c.textAlign = "left";
    c.font = f(34);
    c.fillText(chTitle(v), 26, 22);
    const et = `ε = ${num(S.eps)}${v.locked ? " · " + t("ch.locked") : ""}`, tw = c.measureText(et).width + 24;
    c.fillStyle = C.eps;
    c.fillRect(CWp - 26 - tw, 16, tw, 46);
    c.fillStyle = "#111";
    c.fillText(et, CWp - 14 - tw, 22);
    c.fillStyle = fg;
    c.font = f(29);
    wrap(c, v.msg, 26, 80, CWp - 52, 36, 2);
    if (v.end) c.fillText(t("ch.end"), 26, 214);
    else {
      c.fillStyle = C.ok;
      c.fillRect(24, 166, (CWp - 48) * v.hold, 14);
      c.lineWidth = 3;
      c.strokeRect(24, 166, CWp - 48, 14);
      for (const [id, b] of Object.entries(BTN)) {
        c.globalAlpha = v.claims ? 1 : 0.4;
        c.fillStyle = cardHover === id ? C.tile2 : C.card;
        c.fillRect(b.x, b.y, b.w, b.h);
        c.lineWidth = cardHover === id ? 8 : 5;
        c.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        c.fillStyle = cardHover === id ? "#111" : C.ink;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = f(32);
        c.fillText(t("c." + id), b.x + b.w / 2, b.y + b.h / 2 + 2, b.w - 24);
        c.globalAlpha = 1;
      }
    }
    cardTex.needsUpdate = true;
  }
  const btnAt = (lx, ly) => {
    const px = (lx / CWm + 0.5) * CWp, py = (0.5 - ly / CHm) * CHp;
    for (const [id, b] of Object.entries(BTN)) if (px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h) return id;
    return null;
  };
  const _rc = new THREE.Raycaster();
  function cardRay(o, d) {
    if (!card.visible || !chView().claims) return null;
    _rc.set(o, d);
    _rc.far = 3;
    const h = _rc.intersectObject(card)[0];
    if (!h) return null;
    const l = card.worldToLocal(_a.copy(h.point)), id = btnAt(l.x, l.y);
    return id ? { id, d: h.distance } : null;
  }
  // il polpastrello che attraversa il cartello preme, come nella finestra del kit
  function cardPoke(s) {
    if (!card.visible || !chView().claims || s.eng) return;
    const l = card.worldToLocal(_a.copy(s.tip)), z = l.z * stage.scale.x, id = Math.abs(z) < 0.08 ? btnAt(l.x, l.y) : null;
    if (id) cardHover = id;
    if (!id) s.cardArm = false;
    else if (z > 0.02) s.cardArm = true; // arrivato da davanti
    else if (s.cardArm && z <= 0.012) {
      s.cardArm = false;
      claim(id);
    }
    s.cardZ = id ? z : 1;
  }

  // ---------- pagina: stato, link ----------
  function dismissHint() {
    if (ui.hintGone) return;
    ui.hintGone = true;
    $("canvasHint").classList.add("away");
  }
  function stateQuery() {
    const p = preset(), u = new URLSearchParams();
    u.set("p", S.mystery ? "linear" : S.preset);
    if (S.mystery) return u.toString();
    const f = (v) => +v.toPrecision(3);
    if (Math.abs(S.eps - p.defaultEps) > 1e-4) u.set("e", f(S.eps));
    if (Math.abs(S.delta - p.defaultDelta) > 1e-4) u.set("d", f(S.delta));
    if (p.movableX0 && Math.abs(S.x0 - p.x0) > 1e-4) u.set("x0", f(S.x0));
    const lim = trueLimitOf(p, S.x0);
    if (Math.abs(S.L - (lim !== null ? lim : p.defaultL)) > 1e-3) u.set("L", f(S.L));
    if (p.hasMovableDot && Math.abs(S.holeVal - p.defaultHoleVal) > 1e-4) u.set("c", f(S.holeVal));
    if (S.step) u.set("s", S.step);
    if (!S.answer) u.set("ans", "0");
    if (S.reach) u.set("lr", "1");
    return u.toString();
  }
  const shareUrl = () => location.origin + location.pathname + "#" + stateQuery();
  function readQuery(h) {
    const u = new URLSearchParams((h || "").replace(/^#/, ""));
    if (!PRESETS.some((p) => p.id === u.get("p"))) return false;
    loadPreset(u.get("p"), { jump: true });
    const n = (k) => (u.has(k) ? parseFloat(u.get(k)) : NaN);
    if (Number.isFinite(n("x0"))) setX0(n("x0"));
    if (Number.isFinite(n("L"))) S.L = clamp(n("L"), ...lBounds());
    if (Number.isFinite(n("c"))) setHole(n("c"));
    if (Number.isFinite(n("e"))) setEps(n("e"));
    if (Number.isFinite(n("d"))) setDelta(n("d"));
    if (n("s") >= 0 && n("s") <= 3) S.step = Math.round(n("s"));
    S.answer = u.get("ans") !== "0";
    S.reach = u.get("lr") === "1";
    return true;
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
    }, 400);
  }
  function share() {
    const done = () => toast(t("copied"), { kind: "ok" });
    try {
      navigator.clipboard.writeText(shareUrl()).then(done, () => toast(shareUrl()));
    } catch (e) {
      toast(shareUrl());
    }
  }

  // ---------- esito ----------
  function outcome() {
    if (!evalRes) return { ok: true, title: "", sub: "" };
    if (evalRes.ok) return { ok: true, title: t("v.trapped"), sub: "" };
    // durante la sfida non si dice se un δ esiste: è la domanda
    const none = evalRes.deltaMax <= 0 && !locked() && !S.mystery;
    return { ok: false, title: t(none ? "v.none" : "v.tooWide"), sub: locked() || S.mystery ? "" : t(none ? "v.impossible" : "v.closer") };
  }
  function tunnelStory() {
    if (!answerShown() || hidden()) return t("t.covered");
    const p = preset(), wall = evalRes.wallEps;
    if (wall <= 1e-9) {
      if (p.id === "damped") return t("t.openWild");
      const m = cost(p, S.x0, S.L, 1e-4, S.holeVal);
      return t("t.open", { m: m ? num(m) : "—" });
    }
    const w = num(wall);
    if (trueLimitOf(p, S.x0) !== null) return t("t.wrongL", { w });
    if (p.id === "jump" && Math.abs(S.L - 0.6) < 1e-6) return t("t.right", { w });
    if (p.id === "jump" && Math.abs(S.L + 0.6) < 1e-6) return t("t.left", { w });
    return t("t.nolimit", { w });
  }

  // ---------- mappa (ε, δ): l'ombra del tunnel vista dall'alto, sulle stesse scale ----------
  const mapRect = (X, Y, w, h, fs) => ({ x0: X + fs * 3.6, y0: Y + fs * 1.2, pw: Math.max(40, w - fs * 4.6), ph: Math.max(40, h - fs * 3.6), eMax: DZ / (Z.y * KZ), dMax: HL / Z.x });
  function drawMap(c, X, Y, w, h, fs) {
    const r = mapRect(X, Y, w, h, fs), px = (e) => r.x0 + (e / r.eMax) * r.pw, py = (d) => r.y0 + (1 - Math.min(1.02, d / r.dMax)) * r.ph;
    const lw = Math.max(1, fs / 9), font = (k) => `700 ${fs * k}px "Space Mono", monospace`;
    c.save();
    c.fillStyle = C.card;
    c.fillRect(X, Y, w, h);
    const te = niceTicks(0, r.eMax, 4), td = niceTicks(0, r.dMax, 4);
    c.save();
    c.beginPath();
    c.rect(r.x0, r.y0, r.pw, r.ph);
    c.clip();
    if (answerShown() && !hidden()) {
      const N = 90;
      c.beginPath();
      c.moveTo(px(0), py(0));
      let open = false;
      for (let i = 1; i <= N; i++) {
        const e = (r.eMax * i) / N, d = computeDeltaMax(S.preset, S.x0, S.L, e, S.holeVal);
        if (d > 0 && !open) {
          open = true;
          if (evalRes.wallEps > 1e-9) c.lineTo(px(evalRes.wallEps), py(0));
          if (evalRes.wallEps > 1e-9) c.lineTo(px(evalRes.wallEps), py(d));
        }
        c.lineTo(px(e), py(d));
      }
      c.lineTo(px(r.eMax), py(0));
      c.closePath();
      c.fillStyle = C.ok;
      c.globalAlpha = 0.3;
      c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = C.ok;
      c.lineWidth = lw * 2.4;
      c.stroke();
      if (evalRes.wallEps > 1e-9) {
        const wx = Math.min(r.x0 + r.pw, px(Math.min(evalRes.wallEps, r.eMax)));
        c.fillStyle = C.fail;
        c.globalAlpha = 0.2;
        c.fillRect(r.x0, r.y0, wx - r.x0, r.ph);
        c.globalAlpha = 1;
        c.fillRect(wx - lw * 1.5, r.y0, lw * 3, r.ph);
      }
    } else {
      c.fillStyle = C.muted;
      c.font = font(0.86);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(t(locked() ? "m.hiddenCh" : "m.hidden"), r.x0 + r.pw / 2, r.y0 + r.ph * 0.16, r.pw - fs);
    }
    for (const p of tries) {
      const q2 = Math.max(2.5, fs * 0.25);
      c.fillStyle = p.ok ? C.ok : C.fail;
      c.fillRect(px(p.eps) - q2, py(p.delta) - q2, 2 * q2, 2 * q2);
    }
    c.beginPath();
    c.arc(px(S.eps), py(S.delta), fs * 0.5, 0, 7);
    c.fillStyle = evalRes.ok ? C.ok : C.fail;
    c.fill();
    c.lineWidth = lw * 2;
    c.strokeStyle = C.ink;
    c.stroke();
    c.restore();
    c.strokeStyle = C.ink;
    c.lineWidth = lw * 1.6;
    c.strokeRect(r.x0, r.y0, r.pw, r.ph);
    c.fillStyle = C.muted;
    c.font = font(0.8);
    c.textAlign = "center";
    c.textBaseline = "top";
    const dg = (m) => (m >= 1 ? 1 : m >= 0.1 ? 2 : m >= 0.01 ? 3 : 4);
    for (const v of te) if (v) c.fillText(fmtNum(v, dg(r.eMax)), px(v), r.y0 + r.ph + fs * 0.3);
    c.textAlign = "right";
    c.textBaseline = "middle";
    for (const v of td) if (v) c.fillText(fmtNum(v, dg(r.dMax)), r.x0 - fs * 0.35, py(v));
    c.fillStyle = C.ink;
    c.font = font(1);
    c.textBaseline = "bottom";
    c.fillText("ε", r.x0 + r.pw, r.y0 + r.ph + fs * 2.35);
    c.textBaseline = "top";
    c.fillText("δ", r.x0 - fs * 0.35, r.y0 - fs * 0.6);
    c.restore();
    return r;
  }
  function mapPick(r, px, py) {
    S.fly = false;
    const e = clamp(((px - r.x0) / r.pw) * r.eMax, EPS_MIN, EPS_MAX), d = clamp((1 - (py - r.y0) / r.ph) * r.dMax, DELTA_MIN, MAX_DELTA);
    setEps(e, { hand: true });
    setDelta(d, { hand: true });
    record();
  }

  // ---------- finestra nel visore: le stesse 3 schede ----------
  const winPal = { C, name: palName };
  const L10 = Math.log10;
  const SLD = {
    delta: { lbl: "p.deltaShort", min: L10(DELTA_MIN), max: L10(MAX_DELTA), step: 0.01, def: L10(0.45), get: () => L10(S.delta), set: (v) => setDelta(Math.pow(10, v)), fmt: (v) => "δ = " + num(Math.pow(10, v)) },
    eps: { lbl: "p.epsShort", min: L10(EPS_MIN), max: L10(EPS_MAX), step: 0.01, def: L10(0.6), get: () => L10(S.eps), set: (v) => setEps(Math.pow(10, v)) || (locked() && refuse()), fmt: (v) => "ε = " + num(Math.pow(10, v)) },
    L: { lbl: "p.LShort", min: -0.6, max: 2.6, step: 0.02, def: 1, get: () => S.L, set: setL, fmt: (v) => "L = " + num(v) },
    x0: { lbl: "p.x0Short", min: -1.2, max: 1.8, step: 0.05, def: 1, get: () => S.x0, set: setX0, fmt: (v) => "x₀ = " + num(v) },
    hole: { lbl: "p.holeShort", min: -0.4, max: 3.8, step: 0.05, def: 0.5, get: () => S.holeVal, set: setHole, fmt: (v) => "c = " + num(v) },
  };
  const half2 = (i, y, h) => ({ x: i ? 536 : 28, y, w: 460, h: h || 96 });
  const mapBox = { x: 28, y: 188, w: 560, h: 354 };
  const rightCol = (i) => ({ x: 610, y: 188 + i * 90, w: 386, h: 74 });
  const claimsOn = () => chView().claims;
  const items = [
    { id: "challenge", tab: "play", focal: true, box: XRW.at(0, 0, 2), label: () => t(chOn() ? "stopCh" : "challenge"), icon: () => (chOn() ? "close" : "target") },
    { id: "rounds", tab: "play", kind: "button", box: XRW.at(2, 0), label: () => t("k.rounds"), on: () => S.kind === "rounds" },
    { id: "chase", tab: "play", kind: "button", box: XRW.at(3, 0), label: () => t("k.chase"), on: () => S.kind === "chase" },
    { id: "prev", tab: "play", box: { x: 28, y: 278, w: 90, h: 70 }, tri: -1 },
    { id: "next", tab: "play", box: { x: 130, y: 278, w: 90, h: 70 }, tri: 1 },
    { id: "name", tab: "play", kind: "label", box: { x: 232, y: 278, w: 520, h: 70 }, label: fname },
    { id: "mystery", tab: "play", box: { x: 766, y: 278, w: 230, h: 70 }, label: "?", on: () => S.mystery },
    { id: "slDelta", tab: "play", kind: "slider", box: half2(0, 358), slider: SLD.delta },
    { id: "slEps", tab: "play", kind: "slider", box: half2(1, 358), slider: SLD.eps },
    { id: "always", tab: "play", box: { x: 28, y: 464, w: 476, h: 74 }, show: claimsOn, label: () => t("c.always") },
    { id: "never", tab: "play", box: { x: 520, y: 464, w: 476, h: 74 }, show: claimsOn, label: () => t("c.never") },
    { id: "verdict", tab: "play", kind: "label", box: { x: 28, y: 464, w: 968, h: 74 }, show: () => !claimsOn(), label: () => { const o = outcome(); return o.title + (o.sub ? " · " + o.sub : ""); } },

    { id: "step0", tab: "axes", box: XRW.at(0, 0), label: () => t("st.0"), on: () => S.step === 0 },
    { id: "step1", tab: "axes", box: XRW.at(1, 0), label: () => t("st.1"), on: () => S.step === 1 },
    { id: "step2", tab: "axes", box: XRW.at(2, 0), label: () => t("st.2"), on: () => S.step === 2 },
    { id: "step3", tab: "axes", box: XRW.at(3, 0), label: () => t("st.3"), on: () => S.step === 3 },
    { id: "slL", tab: "axes", kind: "slider", box: half2(0, 274, 100), slider: SLD.L },
    { id: "slX0", tab: "axes", kind: "slider", box: half2(1, 274, 100), show: () => preset().movableX0, slider: SLD.x0 },
    { id: "slHole", tab: "axes", kind: "slider", box: half2(1, 274, 100), show: () => preset().hasMovableDot, slider: SLD.hole },
    { id: "band", tab: "axes", box: { x: 28, y: 384, w: 476, h: 70 }, label: () => t("x.band"), on: () => S.band },
    { id: "hole", tab: "axes", box: { x: 520, y: 384, w: 476, h: 70 }, label: () => t("x.hole"), on: () => S.hole },
    { id: "axes", tab: "axes", box: { x: 28, y: 468, w: 312, h: 70 }, label: () => t("x.axes"), icon: "axes" },
    { id: "zoom", tab: "axes", box: { x: 356, y: 468, w: 312, h: 70 }, label: () => t("x.zoom"), icon: "fit" },
    { id: "recentre", tab: "axes", box: { x: 684, y: 468, w: 312, h: 70 }, label: () => t("x.recentre"), icon: "target" },

    {
      id: "map", tab: "tunnel", kind: "area", box: mapBox,
      draw: (c, b) => {
        drawMap(c, b.x, b.y, b.w, b.h, 21);
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.strokeRect(b.x, b.y, b.w, b.h);
      },
      onTouch: (px, py) => mapPick(mapRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h, 21), px, py),
    },
    { id: "fly", tab: "tunnel", focal: true, box: rightCol(0), label: () => t(S.fly ? "flyStop" : "fly"), icon: () => (S.fly ? "pause" : "play") },
    { id: "answer", tab: "tunnel", box: rightCol(1), label: () => t("x.answer"), on: () => S.answer },
    { id: "reach", tab: "tunnel", box: rightCol(2), label: () => t("x.reach"), on: () => S.reach },
    { id: "floor", tab: "tunnel", box: rightCol(3), label: () => t("x.floor"), on: () => S.floor },
  ];
  const win = new XRW.XRWindow(THREE, {
    hide: true,
    palette: () => winPal,
    icon: kit.icon,
    t,
    sound,
    buzz,
    reduceMotion: () => reduceMotion,
    word: [["l", "a"], ["i", ""], ["m", "b"], ["i", "k"], ["t", ""]],
    tabs: [
      { id: "play", icon: "target", label: "tab.play" },
      { id: "axes", icon: "axes", label: "tab.axes" },
      { id: "tunnel", icon: "layers", label: "tab.tunnel" },
    ],
    items,
    head: () => ({ value: `ε ${num(S.eps)}  δ ${num(S.delta)}`, sub: `x₀ = ${num(S.x0)} · L = ${num(S.L)}` }),
    foot: () => {
      const o = outcome();
      return { left: ftext(), right: o.title, rightColor: o.ok ? C.ok : C.fail };
    },
    sig: () =>
      [S.preset, S.mystery, S.x0, S.L, num(S.eps), num(S.delta), S.holeVal, S.step, S.band, S.hole, S.answer, S.reach, S.floor, S.kind, S.fly, chOn(), claimsOn(), locked(), tries.length, Z.tx.toPrecision(3), Z.ty.toPrecision(3), t("challenge")].join("|"),
    onPress: (it) => {
      const id = it.id;
      if (id === "rounds" || id === "chase") {
        setKind(id);
        return "on";
      }
      if (ACT[id]) ACT[id]();
      if (id in S && typeof S[id] === "boolean") return S[id] ? "on" : "off";
      if (/^(challenge|always|never|fly)$/.test(id)) return null; // hanno già il loro suono
      return /^step/.test(id) ? "on" : "tap";
    },
    get sources() {
      return xr ? xr.SRC : [];
    },
  });
  scene.add(win.group);

  // ---------- visore ----------
  const axGrab = { x: new GrabController(THREE, {}), y: new GrabController(THREE, {}) };
  const axSrc = { x: null, y: null };
  const reach = () => 0.05 + 0.02 * stage.scale.x;
  const _w = V();
  // la maniglia più vicina a un punto: [id, distanza]
  function nearest(p, hand) {
    let best = null, bd = reach();
    const tryIt = (id, obj, k) => {
      const d = obj.getWorldPosition(_w).distanceTo(p) * (k || 1);
      if (d < bd) {
        bd = d;
        best = id;
      }
    };
    if (prog < 0.02) {
      tryIt("axis:x", axX.knob);
      tryIt("axis:y", axY.knob);
    }
    tryIt("base", baseBox);
    if (lHandle.visible) tryIt("L", lHandle);
    if (cHandle.visible) tryIt("c", cHandle);
    for (const [k, ax] of [["x", axX], ["y", axY]]) {
      // una mano prende un estremo pizzicandolo solo se l'intervallo è troppo largo per abbracciarlo
      if (hand && 2 * half(k) * stage.scale.x < 0.1) continue;
      ax.jaws.forEach((j) => tryIt(`edge:${k}:${j.userData.side}`, j));
    }
    return best;
  }
  const alongOf = (k, p) => {
    const f = F.cur;
    return _d.copy(stage.worldToLocal(_c.copy(p))).sub(_t0.fromArray(k === "x" ? f.A : f.B)).dot(_u.fromArray(k === "x" ? f.u : f.v));
  };
  // ciò che il raggio incontra: i due pulsanti del cartello, poi la maniglia più vicina alla sua linea
  const _q = V();
  function aimAt(s) {
    const cr = cardRay(s.rayO, s.rayD);
    if (cr) return { id: "claim:" + cr.id, d: cr.d };
    let best = null, bs = 1;
    const tryIt = (id, obj, r) => {
      obj.getWorldPosition(_w);
      const d = _q.copy(_w).sub(s.rayO).dot(s.rayD);
      if (d < 0.05 || d > 2.5) return;
      const off = _q.copy(s.rayO).addScaledVector(s.rayD, d).distanceTo(_w) / (r * stage.scale.x + 0.012 * d);
      if (off < bs) {
        bs = off;
        best = { id, d };
      }
    };
    if (prog < 0.02) {
      tryIt("axis:x", axX.knob, 0.026);
      tryIt("axis:y", axY.knob, 0.026);
    }
    tryIt("base", baseBox, 0.03);
    if (lHandle.visible) tryIt("L", lHandle, 0.02);
    if (cHandle.visible) tryIt("c", cHandle, 0.02);
    for (const [k, ax] of [["x", axX], ["y", axY]]) ax.jaws.forEach((j) => tryIt(`edge:${k}:${j.userData.side}`, j, 0.022));
    return best;
  }
  const rayOn = (s) => s.kind === "controller" || !!s.aim; // un controller sempre; una mano solo se il kit la fa puntare
  // il punto che la presa sta muovendo: la mano, o quello sul raggio alla distanza della presa
  const holdPoint = (s) => (s.far ? _q.copy(s.rayO).addScaledVector(s.rayD, s.far) : s.pos);
  const engaged = (s) => s.kind === "hand" && (hands[s.i].cal.held || hands[s.i].cal.state === "near");

  xr = new XRApp(THREE, {
    renderer,
    scene,
    camera,
    kit: { t, sound, icon: kit.icon, showQR: kit.showQR, toast },
    page: { ar: $("arBtn"), vr: $("vrBtn"), headset: $("headsetBtn"), note: $("xrnote") },
    share: () => shareUrl(),
    win,
    stage,
    here: "limit-lab-xr",
    menu: {
      focal: {
        label: () => t(chOn() ? "stopCh" : "challenge"),
        icon: () => (chOn() ? "close" : "target"),
        run: () => {
          ACT.challenge();
          return null;
        },
      },
      reset: () => {
        const snap = Object.assign({}, S);
        ACT.reset();
        return () => {
          Object.assign(S, snap);
          syncRanges();
          evaluate();
          fit("x");
          fit("y");
          touch();
        };
      },
      param: (v, dt) => setDelta(S.delta * Math.exp(v * 1.4 * dt)),
      preset: (d) => cyclePreset(d),
    },
    place: (f) => {
      stage.rotation.set(0, f.th, 0);
      stage.scale.setScalar(1);
      stage.position.copy(f.pos).addScaledVector(f.d, 0.54);
      stage.position.y = Math.max(0.75, f.hy - 0.34);
    },
    start: (mode) => {
      ui.xr = "immersive-" + mode;
      applyPalette("dark");
    },
    end: () => {
      ui.xr = null;
      hands.forEach((h) => {
        h.cal.reset();
        h.show = false;
      });
      edge.x = edge.y = null;
      applyPalette(isDark() ? "dark" : "light");
      stage.rotation.set(0, 0, 0);
      stage.scale.setScalar(1);
      stage.position.set(0, 1.1, -0.55);
      resize();
      touch();
    },
    grab: (s) => {
      s.far = 0;
      if (engaged(s)) return null; // la mano è su un intervallo: ci pensa il calibro
      let id = nearest(s.pos, s.kind === "hand");
      if (!id && rayOn(s)) {
        const T = s.target || aimAt(s);
        if (!T) return null;
        if (T.id.startsWith("claim:")) {
          claim(T.id.slice(6));
          return "ui";
        }
        id = T.id;
        s.far = T.d;
      }
      if (!id) return null;
      if (id.startsWith("edge")) {
        const k = id[5];
        if (k === "y" && locked()) {
          refuse();
          return null;
        }
        edgeStart(k, +id.slice(7), alongOf(k, holdPoint(s)));
      } else if (id === "L" || id === "c") s.off = (id === "L" ? S.L : S.holeVal) - mid.y - alongOf("y", holdPoint(s)) / Z.y;
      return id;
    },
    move: (s) => {
      if (!s.eng) return;
      const k = s.eng[5];
      if (s.eng.startsWith("edge")) edgeMove(k, alongOf(k, holdPoint(s)), s);
      else if (s.eng === "L") {
        dragL = true;
        setL(mid.y + alongOf("y", holdPoint(s)) / Z.y + s.off);
      } else if (s.eng === "c") setHole(mid.y + alongOf("y", holdPoint(s)) / Z.y + s.off);
    },
    release: (s) => {
      if (s.eng === "cal") return hands[s.i].cal.held; // il calibro si lascia allontanandosi, non aprendo le dita
      if (s.eng && s.eng.startsWith("edge")) edgeEnd(s.eng[5]);
      if (s.eng === "L") dragL = false;
      return false;
    },
    near: (p) => nearest(p, false),
    // Dal kit 1.5: il raggio può partire anche dalla mano. Su un intervallo o sul cartello la mano tocca, non punta.
    direct: (s) => engaged(s) || (s.cardZ !== undefined && s.cardZ < 0.08),
    aim: aimAt,
    after: (near, dt) => {
      cardHover = null;
      for (const s of xr.SRC) {
        stepHand(s, dt);
        if (!s.active) continue;
        if (s.kind === "hand") cardPoke(s);
        if (rayOn(s) && !s.eng) {
          const T = s.target || (nearest(s.pos) ? null : aimAt(s));
          if (T && T.id.startsWith("claim:")) cardHover = T.id.slice(6);
          else if (T) near[T.id] = true;
        }
      }
      // chi teneva un estremo o L ed è sparito
      for (const k of ["x", "y"]) if (edge[k] && !xr.SRC.some((s) => s.eng && s.eng.startsWith("edge:" + k))) edgeEnd(k);
      if (dragL && !xr.SRC.some((s) => s.eng === "L")) dragL = false;
      // gli assi si spostano ognuno con la sua mano, anche insieme
      for (const [k, ax] of [["x", axX], ["y", axY]]) {
        if (!axSrc[k]) axSrc[k] = xr.SRC.map((s) => ({ id: "a" + k + s.i, active: false, pinching: false, pos: s.pos, quat: s.quat }));
        xr.SRC.forEach((s, i) => {
          axSrc[k][i].active = s.active;
          axSrc[k][i].pinching = s.eng === "axis:" + k;
        });
        const held = xr.SRC.some((s) => s.eng === "axis:" + k);
        ax.group.userData.held = held;
        axGrab[k].update(axSrc[k], dt, () => ax.group);
        if (held) dirty = true;
        ax.knob.scale.setScalar(held || near["axis:" + k] ? 1.35 : 1);
        grabHot[k] = !!(near[`edge:${k}:1`] || near[`edge:${k}:-1`]);
      }
      baseBox.scale.setScalar(near.base ? 1.2 : 1);
      lHandle.scale.setScalar(near.L ? 1.35 : 1);
      cHandle.scale.setScalar(near.c ? 1.35 : 1);
    },
    sync: {
      sig: () => [S.preset, S.x0, S.L, S.eps.toPrecision(4), S.delta.toPrecision(4), S.holeVal, S.step, S.band, S.hole, S.answer, S.reach, S.floor, S.fly, S.mystery, Z.tx.toPrecision(4), Z.ty.toPrecision(4), JSON.stringify(chView()), free.x.pos.x.toFixed(3), free.x.pos.y.toFixed(3), free.x.quat.z.toFixed(3), free.y.pos.x.toFixed(3), free.y.pos.y.toFixed(3), free.y.quat.z.toFixed(3)].join("|"),
      get: () => ({
        s: Object.assign({}, S),
        z: [Z.tx, Z.ty],
        a: ["x", "y"].map((k) => [...free[k].pos.toArray(), ...free[k].quat.toArray()].map((v) => +v.toFixed(4))),
        ch: chView(),
      }),
      apply: (st) => {
        if (!st || !st.s || !PRESETS.some((p) => p.id === st.s.preset)) return;
        const changed = st.s.preset !== S.preset || st.s.x0 !== S.x0;
        for (const k of Object.keys(S)) if (typeof st.s[k] === typeof S[k]) S[k] = st.s[k];
        [Z.tx, Z.ty] = st.z;
        st.a.forEach((v, i) => {
          const f = i ? free.y : free.x;
          f.pos.fromArray(v);
          f.quat.fromArray(v, 3);
        });
        chRemote = st.ch;
        if (changed) {
          mid.x = S.x0;
          mid.y = S.L;
          syncRanges();
          evaluate();
          respawnAll();
        }
        evaluate();
        touch();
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
    bandGroup.paint(C);
    winPal.C = C;
    winPal.name = name;
    win.paint();
    touch();
    if (xr) xr.repaintSpectator();
  }
  onTheme((dark) => !ui.xr && applyPalette(dark ? "dark" : "light"));

  // ---------- schermo: camera, mouse, dita ----------
  const cam = { yaw: 0.16, pitch: 0.1, dist: 0.92, yaw0: 0.16, pitch0: 0.1, moved: false };
  const TUN_YAW = -0.75; // da sinistra: il tunnel sta a destra dell'asse delle uscite e non lo copre
  const target = V();
  // quanta parte del canvas sta sotto i comandi (in basso) e sotto il cartello della sfida (in alto): la scena si centra
  // nella parte libera, scivolando
  const cover = { lo: 0, hi: 0, tlo: 0, thi: 0 };
  function camPlace() {
    for (const k of ["lo", "hi"]) cover[k] += (cover["t" + k] - cover[k]) * 0.12;
    const w = view.clientWidth || 1, h = view.clientHeight || 1, free2 = Math.max(0.45, 1 - cover.lo - cover.hi);
    camera.setViewOffset(w, h, 0, ((cover.lo - cover.hi) * h) / 2, w, h);
    stage.updateMatrixWorld(true);
    // il tunnel viene verso chi guarda: ci si mette di lato
    const tn = seg(3), yaw = cam.yaw + (cam.moved ? 0 : TUN_YAW * tn), pitch = cam.pitch + (cam.moved ? 0 : 0.22 * tn);
    stage.localToWorld(target.set(-0.01 - 0.01 * tn, -0.012 - 0.03 * tn, 0.05 * tn));
    const d = cam.dist * (1 + 0.14 * tn) * Math.max(1 / free2, (1.18 + 0.1 * tn) / camera.aspect);
    camera.position.set(target.x + d * Math.sin(yaw) * Math.cos(pitch), target.y + d * Math.sin(pitch), target.z + d * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(target);
  }
  function measure() {
    const h = view.clientHeight || 1, r = cv.getBoundingClientRect(), tb = document.querySelector(".toolbar").getBoundingClientRect(), st = $("steps").getBoundingClientRect(), top = Math.min(tb.top, st.top), du = $("duel");
    cover.tlo = top < r.bottom - 8 && top > r.top + h / 3 ? (r.bottom - top) / h : 0;
    cover.thi = du.hidden ? 0 : (du.offsetTop + du.offsetHeight) / h;
  }
  function resize() {
    if (renderer.xr.isPresenting) return;
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    measure();
    camera.updateProjectionMatrix();
    pageDirty = true;
  }
  new ResizeObserver(resize).observe(view);

  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = V();
  function screenOf(obj, out) {
    const r = cv.getBoundingClientRect();
    obj.getWorldPosition(_w).project(camera);
    out.x = ((_w.x + 1) / 2) * r.width + r.left;
    out.y = ((1 - _w.y) / 2) * r.height + r.top;
    return out;
  }
  function rayOf(x, y) {
    const r = cv.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  }
  // il punto dell'asse più vicino al raggio del puntatore
  function alongScreen(k, x, y) {
    const f = F.cur, rr = rayOf(x, y);
    const A = stage.localToWorld(_a.fromArray(k === "x" ? f.A : f.B)), u = _b.fromArray(k === "x" ? f.u : f.v).transformDirection(stage.matrixWorld);
    const w0 = _d.copy(A).sub(rr.origin), b = u.dot(rr.direction), d = u.dot(w0), e = rr.direction.dot(w0);
    return (b * e - d) / Math.max(1e-4, 1 - b * b) / stage.scale.x;
  }
  const pts = new Map(); // dita e mouse premuti
  let drag = null;
  const _s = {};
  function pickScreen(x, y, coarse) {
    const list = [];
    for (const [k, ax] of [["x", axX], ["y", axY]]) ax.jaws.forEach((j) => list.push([`edge:${k}:${j.userData.side}`, j, 0]));
    if (prog < 0.02) list.push(["axis:x", axX.knob, 0], ["axis:y", axY.knob, 0]);
    if (lHandle.visible) list.push(["L", lHandle, 4]);
    if (cHandle.visible) list.push(["c", cHandle, 4]);
    let best = null, bd = coarse ? 34 : 24;
    for (const [id, o, pen] of list) {
      screenOf(o, _s);
      const d = Math.hypot(x - _s.x, y - _s.y) + pen;
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }
  function endDrag() {
    if (!drag) return;
    if (drag.id.startsWith("edge")) edgeEnd(drag.id[5]);
    if (drag.id === "pinch") {
      fit(drag.k);
      record();
      saveSoon();
    }
    if (drag.id === "L") dragL = false;
    if (drag.id.startsWith("axis")) axisOf(drag.id[5]).group.userData.held = false;
    drag = null;
    cv.classList.remove("held");
  }
  // due dita: se stanno su un intervallo lo stringono, altrimenti ingrandiscono la vista
  function startPinch() {
    const [p, r] = [...pts.values()], mx = (p.x + r.x) / 2, my = (p.y + r.y) / 2, d = Math.hypot(p.x - r.x, p.y - r.y);
    let k = null, bd = 90;
    for (const a of ["x", "y"]) {
      const m = screenOf(axisOf(a).mark, _s), dd = Math.hypot(mx - m.x, my - m.y);
      if (dd < bd) {
        bd = dd;
        k = a;
      }
    }
    endDrag();
    if (k === "y" && locked()) {
      refuse();
      k = null;
    }
    drag = k ? { id: "pinch", k, d, v: val(k) } : { id: "zoom", d, dist: cam.dist };
    if (k) {
      S.fly = false;
      dismissHint();
      sound("pick");
    }
  }
  cv.addEventListener("pointerdown", (e) => {
    if (xr.spectating) return;
    cv.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) return startPinch();
    if (pts.size > 2) return;
    const id = pickScreen(e.clientX, e.clientY, e.pointerType !== "mouse");
    drag = { id: id || "orbit", x: e.clientX, y: e.clientY };
    cv.classList.add("held");
    if (!id) return;
    if (id.startsWith("edge")) {
      const k = id[5];
      if (k === "y" && locked()) {
        refuse();
        drag.id = "none";
        return;
      }
      edgeStart(k, +id.slice(7), alongScreen(k, e.clientX, e.clientY));
      sound("pick");
    } else if (id === "L") dragL = true;
    else if (id.startsWith("axis")) {
      const ax = axisOf(id[5]);
      ax.group.userData.held = true;
      // l'asse scorre in un piano parallelo allo schermo; con Maiusc gira attorno al suo centro
      camera.getWorldDirection(_a);
      plane.setFromNormalAndCoplanarPoint(_a, ax.knob.getWorldPosition(_b));
      rayOf(e.clientX, e.clientY).intersectPlane(plane, hit);
      drag.from = stage.worldToLocal(hit.clone());
      drag.pos = ax.group.position.clone();
      drag.quat = ax.group.quaternion.clone();
      dismissHint();
    }
  });
  cv.addEventListener("pointermove", (e) => {
    const p = pts.get(e.pointerId);
    if (!p) {
      if (e.pointerType === "mouse") cv.style.cursor = pickScreen(e.clientX, e.clientY) ? "pointer" : "";
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (!drag) return;
    const id = drag.id;
    if (id === "pinch" || id === "zoom") {
      if (pts.size < 2) return;
      const [a, b] = [...pts.values()], r = Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(8, drag.d);
      if (id === "zoom") cam.dist = clamp(drag.dist / r, 0.45, 2.4);
      else if ((drag.k === "x" ? setDelta : setEps)(drag.v * r, { hand: true })) feelTick(drag.k);
      return;
    }
    if (id === "orbit") {
      if (!cam.moved) {
        cam.yaw += TUN_YAW * seg(3);
        cam.pitch += 0.22 * seg(3);
        cam.moved = true;
      }
      cam.yaw -= (e.clientX - drag.x) * 0.007;
      cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.006, -1.1, 1.4);
    } else if (id.startsWith("edge")) edgeMove(id[5], alongScreen(id[5], e.clientX, e.clientY));
    else if (id === "L") setL(mid.y + alongScreen("y", e.clientX, e.clientY) / Z.y);
    else if (id === "c") setHole(mid.y + alongScreen("y", e.clientX, e.clientY) / Z.y);
    else if (id.startsWith("axis")) {
      const ax = axisOf(id[5]);
      if (e.shiftKey) {
        const ang = -(e.clientX - drag.x) * 0.008;
        ax.group.quaternion.copy(q(ang)).multiply(ax.group.quaternion);
        drag.x = e.clientX;
        drag.from = null;
      } else if (rayOf(e.clientX, e.clientY).intersectPlane(plane, hit)) {
        const l = stage.worldToLocal(hit.clone());
        if (!drag.from) {
          drag.from = l;
          drag.pos = ax.group.position.clone();
        }
        ax.group.position.copy(drag.pos).add(l).sub(drag.from);
      }
      dirty = true;
      return;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    endDrag();
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 0.45, 2.4);
    },
    { passive: false }
  );
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest("input, select, textarea, dialog, button"))) return;
    const f = e.shiftKey ? 1.02 : 1.08;
    const go = { ArrowRight: () => setDelta(S.delta * f), ArrowLeft: () => setDelta(S.delta / f), ArrowUp: () => setEps(S.eps * f) || (locked() && refuse()), ArrowDown: () => setEps(S.eps / f) || (locked() && refuse()), " ": ACT.challenge, r: ACT.reset, R: ACT.reset, 1: ACT.step0, 2: ACT.step1, 3: ACT.step2, 4: ACT.step3 }[e.key];
    if (!go) return;
    e.preventDefault();
    if (e.key.startsWith("Arrow")) S.fly = false;
    go();
  });

  // ---------- pagina ----------
  const mapCv = $("mapPlot");
  let mapR = null;
  function drawPageMap() {
    const r = mapCv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (mapCv.width !== W || mapCv.height !== H) {
      mapCv.width = W;
      mapCv.height = H;
    }
    mapR = drawMap(mapCv.getContext("2d"), 0, 0, W, H, 12 * dpr);
  }
  const mapAt = (e) => {
    if (!mapR) return;
    const r = mapCv.getBoundingClientRect(), k = mapCv.width / Math.max(1, r.width);
    mapPick(mapR, (e.clientX - r.left) * k, (e.clientY - r.top) * k);
  };
  mapCv.addEventListener("pointerdown", (e) => {
    mapCv.setPointerCapture(e.pointerId);
    mapAt(e);
  });
  mapCv.addEventListener("pointermove", (e) => mapCv.hasPointerCapture(e.pointerId) && mapAt(e));
  mapCv.addEventListener("pointerup", saveSoon);
  for (const b of document.querySelectorAll(".tabs .tab")) b.addEventListener("click", () => (pageDirty = true));

  const on = (id, f) => $(id).addEventListener("click", f);
  on("chBtn", ACT.challenge);
  on("resetBtn", ACT.reset);
  on("claimAlways", ACT.always);
  on("claimNever", ACT.never);
  on("axesBtn", ACT.axes);
  on("zoomBtn", ACT.zoom);
  on("flyBtn", ACT.fly);
  const TG = { tgBand: "band", tgHole: "hole", tgAnswer: "answer", tgReach: "reach", tgFloor: "floor" };
  for (const [id, k] of Object.entries(TG)) on(id, ACT[k]);
  $("steps").addEventListener("click", (e) => {
    const b = e.target.closest("[data-step]");
    if (!b) return;
    sound("on");
    setStep(+b.dataset.step);
  });
  $("kinds").addEventListener("click", (e) => {
    const b = e.target.closest("[data-kind]");
    if (b) setKind(b.dataset.kind);
  });
  const psel = $("presetSel");
  function fillPresets() {
    psel.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${t("pr." + p.id)}</option>`).join("") + `<option value="?">${t("pr.mystery")}</option>`;
  }
  psel.addEventListener("change", () => (psel.value === "?" ? mystery() : loadPreset(psel.value)));
  const inp = (id, f) => $(id).addEventListener("input", (e) => {
    S.fly = false;
    f(+e.target.value);
  });
  inp("deltaIn", (v) => setDelta(Math.pow(10, v)));
  inp("epsIn", (v) => setEps(Math.pow(10, v)));
  inp("lIn", setL);
  inp("x0In", setX0);
  inp("holeIn", setHole);
  for (const id of ["deltaIn", "epsIn", "lIn", "x0In", "holeIn"]) $(id).addEventListener("change", () => {
    record();
    saveSoon();
  });

  function syncRanges() {
    const p = preset(), [lo, hi] = lBounds(), lim = trueLimitOf(p, S.x0), L0 = lim !== null && Number.isFinite(lim) ? lim : p.defaultL;
    const set = (id, a, b, d) => {
      const el = $(id);
      if (a !== null) [el.min, el.max] = [a, b];
      el.dataset.default = d;
    };
    Object.assign(SLD.L, { min: lo, max: hi, def: L0 });
    SLD.eps.def = L10(p.defaultEps);
    SLD.delta.def = L10(p.defaultDelta);
    set("lIn", lo, hi, L0);
    set("epsIn", null, null, SLD.eps.def);
    set("deltaIn", null, null, SLD.delta.def);
    if (p.movableX0) {
      Object.assign(SLD.x0, { min: p.x0Range[0], max: p.x0Range[1], def: p.x0 });
      set("x0In", p.x0Range[0], p.x0Range[1], p.x0);
    }
    if (p.hasMovableDot) {
      Object.assign(SLD.hole, { min: p.holeRange[0], max: p.holeRange[1], def: p.defaultHoleVal });
      set("holeIn", p.holeRange[0], p.holeRange[1], p.defaultHoleVal);
    }
    if (kit.markDefaults) kit.markDefaults();
  }
  const text = (id, s) => {
    const el = $(id);
    if (el.textContent !== s) el.textContent = s;
  };
  let icSig = "";
  function syncPage() {
    if (ui.xr) return;
    const p = preset(), o = outcome(), v = chView(), lk = locked(), hid = hidden();
    const zm = (k) => { const m = Z["t" + k] / Z["h" + k]; return fmtNum(m, m < 9.95 && Math.abs(m - Math.round(m)) > 0.05 ? 1 : 0) + "×"; };
    $("readout").innerHTML = `<span>δ</span><b>${num(S.delta)}</b><span>ε</span><b>${num(S.eps)}</b><span>${t("m.zoom")}</span><b>${zm("x")} · ${zm("y")}</b>`;
    text("chLbl", t(v.on ? "stopCh" : "challenge"));
    text("flyLbl", t(S.fly ? "flyStop" : "fly"));
    const is = `${v.on}${S.fly}`;
    if (is !== icSig) {
      icSig = is;
      $("chIcon").innerHTML = kit.icon(v.on ? "close" : "target");
      $("flyIcon").innerHTML = kit.icon(S.fly ? "pause" : "play");
    }
    for (const b of $("steps").children) {
      b.classList.toggle("on", +b.dataset.step === S.step);
      b.setAttribute("aria-pressed", String(+b.dataset.step === S.step));
    }
    for (const b of $("kinds").children) {
      b.classList.toggle("on", b.dataset.kind === S.kind);
      b.setAttribute("aria-pressed", String(b.dataset.kind === S.kind));
    }
    text("kindTxt", t(`k.${S.kind}D`));
    text("stepTxt", t("st.d" + S.step));
    text("tunnelTxt", tunnelStory());
    psel.value = S.mystery ? "?" : S.preset;
    text("formulaTxt", ftext());
    text("question", t(hid ? "pq.mystery" : "pq." + S.preset));
    const slider = (id, val2, out, s) => {
      const el = $(id);
      if (document.activeElement !== el || Math.abs(el.value - val2) > 0.011) el.value = val2;
      text(out, s);
    };
    slider("deltaIn", L10(S.delta), "deltaOut", num(S.delta));
    slider("epsIn", L10(S.eps), "epsOut", num(S.eps));
    slider("lIn", S.L, "lOut", num(S.L));
    $("epsIn").disabled = $("lIn").disabled = $("x0In").disabled = lk;
    for (const id of ["epsIn", "lIn", "x0In"]) $(id).closest(".ctl").classList.toggle("locked", lk);
    $("x0Ctl").hidden = !p.movableX0 || hid;
    if (p.movableX0) slider("x0In", S.x0, "x0Out", num(S.x0));
    $("holeCtl").hidden = !p.hasMovableDot || hid;
    if (p.hasMovableDot) slider("holeIn", S.holeVal, "holeOut", num(S.holeVal));
    for (const [id, k] of Object.entries(TG)) $(id).setAttribute("aria-pressed", String(S[k]));
    const vm = $("verdictMini");
    vm.className = "verdict-mini " + (o.ok ? "ok" : "fail");
    const vh = `<span>${o.title}</span><b>${o.sub}</b>`;
    if (vm.innerHTML !== vh) vm.innerHTML = vh;
    // cartello della sfida
    const du = $("duel");
    $("readout").hidden = v.on;
    if (du.hidden === v.on) {
      du.hidden = !v.on;
      measure();
    }
    if (v.on) {
      du.classList.toggle("end", !!v.end);
      text("duelRound", chTitle(v));
      text("duelEps", `ε = ${num(S.eps)}${v.locked ? " · " + t("ch.locked") : ""}`);
      text("duelMsg", v.msg + (v.end ? ". " + t("ch.end") + "." : ""));
      $("duelHold").style.width = `${v.hold * 100}%`;
      $("claimAlways").disabled = $("claimNever").disabled = !v.claims;
    }
    // tunnel
    if (!$("pane-tunnel").hidden) {
      const show = answerShown() && !hid, c = show ? cost(p, S.x0, S.L, S.eps, S.holeVal) : null, w = evalRes.wallEps;
      const cell = (k, x) => `<div class="metric"><span>${t(k)}</span><b>${x}</b></div>`;
      $("metrics").innerHTML =
        cell("m.deltaMax", show ? (evalRes.deltaMax > 0 ? num(evalRes.deltaMax) : t("m.noDelta")) : "?") + cell("m.cost", show ? (c ? num(c) : "—") : "?") + cell("m.wallLbl", show ? (w > 1e-9 ? num(w) : t("m.none")) : "?");
      drawPageMap();
    }
  }
  onLang(() => {
    fillPresets();
    if (ch.on && ch.state !== "end") chMsg = t(ch.kind === "chase" ? "ch.run" : ch.state === "close" ? "ch.close" : "ch.aim");
    touch();
    xr.syncButtons();
    win.invalidate();
  });

  // ---------- ogni frame ----------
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
  const PTO = [0, 1, 3, 4]; // passo → avanzamento
  function advance(now, dt) {
    if (!xr.spectating) {
      if (chRemote) chRemote = null;
      stepEdges(dt);
      stepChallenge(dt, now);
      stepFly(dt);
    }
    // passi: le trasformazioni avvengono una dopo l'altra, così si capisce che cosa diventa che cosa
    const to = PTO[S.step];
    if (prog !== to) {
      const v = reduceMotion ? 9 : Math.abs(to - prog) > 1.5 ? 1.7 : 1.15;
      prog = to > prog ? Math.min(to, prog + dt * v) : Math.max(to, prog - dt * v);
      dirty = true;
    }
    // scale e centri scivolano verso il loro posto
    const k = 1 - Math.exp(-dt * 13);
    for (const a of ["x", "y"]) {
      const r = Z["t" + a] / Z[a];
      if (Math.abs(r - 1) > 1e-4) {
        Z[a] *= Math.pow(r, k);
        dirty = true;
      } else Z[a] = Z["t" + a];
    }
    const cx = S.x0, cy = dragL || (drag && drag.id === "L") ? mid.y : S.L, kc = 1 - Math.exp(-dt * 7);
    if (Math.abs(cx - mid.x) * Z.x > 1e-5 || Math.abs(cy - mid.y) * Z.y > 1e-5) {
      mid.x += (cx - mid.x) * kc;
      mid.y += (cy - mid.y) * kc;
      dirty = true;
    } else if (mid.x !== cx || mid.y !== cy) {
      mid.x = cx;
      mid.y = cy;
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      poseAxes();
      rebuild();
    }
    bandGroup.U.uTime.value = reduceMotion ? 0 : (now / 1000) % 628.3185;
    bandGroup.U.uFill.value = palName === "dark" ? 0.3 : 0.42;
    stepBeams(dt);
    drawHands();
    // il lucchetto: c'è quando ε è bloccato, e trema se lo si tocca
    const lock = axY.lock, lk = locked();
    lock.visible = lk;
    if (lk) {
      const e = now - (lock.userData.shake || -1e9);
      lock.rotation.z = e < 450 ? 0.5 * Math.sin(e * 0.045) * (1 - e / 450) : 0;
    }
    axX.knob.visible = axY.knob.visible = prog < 0.02;
    baseBox.visible = !!ui.xr || xr.spectating; // sullo schermo si gira la vista
    drawCard();
  }
  let tPrev = performance.now(), frameN = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = clamp((now - tPrev) / 1000, 0.001, 0.05);
    tPrev = now;
    frameN++;
    const presenting = renderer.xr.isPresenting;
    if (presenting) {
      scene.updateMatrixWorld(true);
      safe("input", () => xr.input(now, dt));
    }
    safe("advance", () => advance(now, dt));
    if (presenting) safe("window", () => win.frame(now, frameN));
    else {
      if (!xr.spectating) camPlace();
      if (pageDirty && frameN % 2 === 0) {
        pageDirty = false;
        safe("page", syncPage);
      }
    }
    safe("sync", () => xr.frameSync(now, dt, frameN));
    renderer.render(scene, camera);
  });

  // ---------- avvio ----------
  fillPresets();
  if (!readQuery(location.hash) && !readQuery("#" + (store.get("state") || ""))) loadPreset("linear", { jump: true });
  [Z.x, Z.y] = [Z.tx, Z.ty];
  mid.x = S.x0;
  mid.y = S.L;
  evaluate();
  prog = PTO[S.step];
  applyPalette(palName);
  poseAxes();
  resize();
  ready = true;

  window.__app = {
    xr, menu: xr.menu, THREE, scene, camera, renderer, stage, S, Z, ui, SRC: xr.SRC, ACT, panel: win.group, win, items, ch, hands, axX, axY, free, tries, tunnel, bandGroup, D, card,
    frame: () => F.cur,
    prog: () => prog,
    eval: () => evalRes,
    xrInput: (now, dt) => xr.input(now, dt),
    advance,
    setEps, setDelta, setL, setX0, setStep, setKind, loadPreset, claim,
  };
  return {
    reset: () => {
      store.remove("state");
      Object.assign(S, { step: 0, band: true, hole: true, answer: true, reach: false, floor: true, kind: "rounds" });
      ACT.axes();
      Object.assign(cam, { yaw: cam.yaw0, pitch: cam.pitch0, dist: 0.92, moved: false });
      loadPreset("linear");
    },
    share,
    url: shareUrl,
  };
}
