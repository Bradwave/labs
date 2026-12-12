/* Orbit Lab XR · sim.js
   Stato della simulazione di Orbit Lab senza DOM né THREE: lancio, storia dei passi (riavvolgimento), propulsori, livelli,
   missioni. Porta fedele della sezione SIM/UI del 2D Orbit Lab (`../orbit-lab`), con le due modalità di lancio: "cannone"
   (velocità e angolo dalla torre) e "programma di spinta" (spinta a(t) e assetto θ(t) a tratti lineari, dalla rampa). Il tempo è passato dall'esterno (nessun setTimeout):
   `update(dtReal, nowMs)` fa avanzare la simulazione e promuove i clic lunghi dei propulsori in accensioni continue. */
(function (root) {
  'use strict';

  const Core = root.OrbitCore || (typeof require !== 'undefined' ? require('./core.js') : null);
  const CORE = Core.CORE;

  const TICK = 0.01, MAXTICKS = 600000, HOLD_MS = 230;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // i nomi dei pianeti sono nelle stringhe (pl.<id>)
  const PLANETS = [
    { id: 'none' },
    { id: 'earth', R: 6371, GM: 398600.4 },
    { id: 'moon', R: 1737.4, GM: 4902.8 },
    { id: 'mars', R: 3389.5, GM: 42828.4 }
  ];
  for (const p of PLANETS) if (p.R) { p.v0 = Math.sqrt(p.GM / p.R); p.tau = p.R / p.v0; }

  const LEVEL_FEATS = { numbers: 2, readFull: 2, barNumbers: 2, radial: 2, program: 2, kepler: 2, realUnits: 3, advread: 3, work: 3, budget: 3, shipcam: 1 };
  const KEYS = { pro: 1, retro: 2, out: 3, in: 4 };


  // Missioni: prevedi -> osserva -> spiega. check(ctx) è vero quando l'obiettivo è raggiunto (stesse formule dell'app 2D).
  // I testi (titolo, domanda, 3 risposte, obiettivo, suggerimento, spiegazione) sono in js/strings.js: m<id>.title, .q, .o0–.o2, .goal, .hint, .explain.
  const MISSIONS = [
    { id: 1, level: 1, setup: { h: 0.5, v: 0, ang: 0 },
      opts: 3, correct: 0,
      check: c => c.runs.some(r => r.v < 1e-6) && c.runs.some(r => r.v > 0.02 && Math.abs(r.ang) < 10) },
    { id: 2, level: 1, setup: { h: 0.2, v: 0.5, ang: 0 },
      opts: 3, correct: 0,
      check: c => { const ok = c.runs.filter(r => Math.abs(r.ang) < 2 && r.rp >= 1 - 1e-6 && r.v > 0); return ok.some(a => ok.some(b => Math.abs(a.h - b.h) > 0.15)); } },
    { id: 3, level: 1, setup: { h: 0.5, v: 'vc', ang: 0, launch: true },
      opts: 3, correct: 1,
      check: c => c.sim.t >= 5 && c.sim.dv < 1e-9 && c.info.type !== 'stay' && !c.info.crash },
    { id: 4, level: 2, setup: { h: 0.6, v: 0.8, ang: 0 },
      opts: 3, correct: 1,
      check: c => c.info.e < 0.01 && !c.info.crash && c.sim.h > 0.15 && c.runs.length > 0 },
    { id: 5, level: 2, setup: { h: 0.2, v: 1.0, ang: 0 },
      opts: 3, correct: 1,
      check: c => Math.abs(c.info.eps) < 0.01 && c.info.type !== 'radial' && c.runs.length > 0 },
    { id: 6, level: 2, setup: { h: 0.5, v: 'vc', ang: 0, launch: true },
      opts: 3, correct: 1,
      check: c => c.sim.vFirstBurn > 0 && c.sim.dv >= 0.03 && !c.info.crash && c.info.e > 0.05 && c.info.r > 1.1 * (1 + c.sim.h) && c.info.v < c.sim.vFirstBurn },
    { id: 7, level: 3, setup: { h: 0, mode: 'program' },
      opts: 3, correct: 1,
      check: c => c.sim.launchH === 0 && c.sim.mode === 'program' && !c.info.crash && c.info.e < 0.05 && c.info.rp > 1.02 && c.info.type !== 'stay' }
  ];
  // il programma di partenza (lo stesso del 2D): 4 unità di tempo, spinta forte poi ridotta, si inclina da verticale a orizzontale
  const PROG0 = () => ({ burn: 4, a: [[0, 1.3], [0.2, 1.3], [0.3, 0.4], [1, 0.4]], th: [[0, 0], [0.3, 0], [1, 90]] });
  const PROG_LIM = { a: [0, 3.2], th: [0, 90], burn: [0.5, 20] }; // come i grafici del 2D

  // ---------- storia dei passi: righe Float64 [t,x,y,vx,vy,W,dv,k,a,ang,pad] ----------
  const HS = 11;
  function History() { this.buf = new Float64Array(HS * 4096); this.n = 0; }
  History.prototype.clear = function () { this.n = 0; };
  History.prototype.push = function (st, cmd) {
    if (this.n >= MAXTICKS) return false;
    if ((this.n + 1) * HS > this.buf.length) { const b = new Float64Array(this.buf.length * 2); b.set(this.buf); this.buf = b; }
    const o = this.n * HS, b = this.buf;
    b[o] = st.t; b[o + 1] = st.x; b[o + 2] = st.y; b[o + 3] = st.vx; b[o + 4] = st.vy; b[o + 5] = st.W; b[o + 6] = st.dv;
    b[o + 7] = cmd ? cmd.k : 0; b[o + 8] = cmd ? cmd.a : 0; b[o + 9] = cmd ? (cmd.ang || 0) : 0; b[o + 10] = st.pad ? 1 : 0;
    this.n++; return true;
  };
  History.prototype.get = function (i) {
    const o = clamp(i, 0, this.n - 1) * HS, b = this.buf;
    return { t: b[o], x: b[o + 1], y: b[o + 2], vx: b[o + 3], vy: b[o + 4], W: b[o + 5], dv: b[o + 6], cmd: { k: b[o + 7], a: b[o + 8], ang: b[o + 9] }, pad: b[o + 10] === 1 };
  };
  History.prototype.trunc = function (n) { this.n = Math.max(1, n); };

  function Sim(opts) {
    opts = opts || {};
    this.S = {
      level: 1, ovr: {}, h: 0.5, v: 0, ang: 0, planet: 'none', mode: 'cannon', prog: PROG0(),
      phase: 'prep', cur: 0, playing: false, speed: 1, acc: 0,
      tl: 0.2, dvStep: 0.02, budget: 2, hold: 0,
      show: { vel: true, grav: true, thr: true, net: false, labels: false, trail: true, orbit: true, grid: false, ghosts: true, bars: true, strobe: false, cam: true },
      scale: 'lin', kep: 1,
      ghosts: [], crashed: null, runs: [], vFirstBurn: 0, launchH: null, launchMode: null, preview: null
    };
    this.H = new History();
    this.done = new Set();
    this.M = { id: 0, choice: -1, stage: 'predict' };
    this.thr = { down: {}, t0: {}, burning: {} };
    this.events = [];   // messaggi per l'interfaccia (toast)
    this.resetFlight(false);
  }
  const P = Sim.prototype;

  P.feat = function (k) { const S = this.S; if (k in S.ovr) return !!S.ovr[k]; return S.level >= (LEVEL_FEATS[k] || 1); };
  P.planetInfo = function () { return PLANETS.find(p => p.id === this.S.planet) || PLANETS[0]; };
  P.say = function (k, p) { this.events.push({ k: k, p: p || null }); };   // chiave di js/strings.js e parametri
  P.setLevel = function (l) {
    const S = this.S; S.level = clamp(l | 0, 1, 3); S.ovr = {};
    if (S.mode === 'program' && !this.feat('program')) { S.mode = 'cannon'; this.resetFlight(false); }
  };

  P.resetFlight = function (keepGhost) {
    const S = this.S, H = this.H;
    if (keepGhost !== false && S.phase === 'flying' && H.n > 3) this.archiveTrail();
    S.phase = 'prep'; S.playing = false; S.cur = 0; S.acc = 0; S.crashed = null; S.vFirstBurn = 0; S.hold = 0;
    this.thr = { down: {}, t0: {}, burning: {} };
    H.clear();
    H.push(S.mode === 'program' ? CORE.padState(S.h) : CORE.launchState(S.h, S.v, S.ang), null);
    this.updatePreview();
  };
  // anteprima del programma di spinta (fase "prep"): la salita fino allo spegnimento, e lo stato finale
  P.progRun = function () { const p = this.S.prog; return { burn: p.burn, a: p.a, th: p.th }; };
  P.updatePreview = function () {
    const S = this.S;
    S.preview = S.phase === 'prep' && S.mode === 'program' ? CORE.simProgram(S.h, this.progRun(), TICK) : null; // lo stesso passo del volo: l'anteprima coincide con la salita
  };
  // modifica di un punto del programma (key 'a' o 'th'): i limiti in u restano tra i vicini, il primo e l'ultimo restano a 0 e 1
  P.progSet = function (key, i, u, val) {
    const S = this.S, pts = S.prog[key], n = pts.length; if (!pts[i]) return;
    const lo = i === 0 ? 0 : pts[i - 1][0] + 0.01, hi = i === n - 1 ? 1 : pts[i + 1][0] - 0.01;
    pts[i] = [i === 0 ? 0 : i === n - 1 ? 1 : clamp(u, lo, hi), clamp(val, PROG_LIM[key][0], PROG_LIM[key][1])];
    this.launchChanged();
  };
  P.progAdd = function (key, u) {
    const pts = this.S.prog[key]; u = clamp(u, 0.02, 0.98);
    if (pts.length >= 8 || pts.some(p => Math.abs(p[0] - u) < 0.03)) return -1;
    const i = pts.findIndex(p => p[0] > u);
    pts.splice(i, 0, [u, CORE.interp(pts, u)]); this.launchChanged(); return i;
  };
  P.progDel = function (key, i) {
    const pts = this.S.prog[key];
    if (i <= 0 || i >= pts.length - 1 || pts.length <= 2) return false;
    pts.splice(i, 1); this.launchChanged(); return true;
  };
  P.setMode = function (m) {
    const S = this.S;
    if (m === 'program' && !this.feat('program')) { this.say('ev.program'); return; }
    if (m === S.mode) return;
    S.mode = m; this.resetFlight(S.phase === 'flying');
  };
  // istantanea del volo (storia, cursore, fase, scie fantasma) per annullare un "Azzera" (menu del palmo, 5 s)
  P.snapshot = function () {
    const S = this.S, H = this.H;
    return { buf: H.buf.slice(0, H.n * HS), n: H.n, S: { phase: S.phase, playing: S.playing, cur: S.cur, acc: S.acc, crashed: S.crashed, vFirstBurn: S.vFirstBurn, hold: S.hold, h: S.h, v: S.v, ang: S.ang, mode: S.mode, launchMode: S.launchMode, launchH: S.launchH, prog: JSON.parse(JSON.stringify(S.prog)) }, ghosts: S.ghosts.slice() };
  };
  P.restore = function (snap) {
    const S = this.S, H = this.H;
    if (snap.buf.length > H.buf.length) H.buf = new Float64Array(Math.max(snap.buf.length, H.buf.length * 2));
    H.buf.set(snap.buf); H.n = snap.n;
    Object.assign(S, snap.S); S.ghosts = snap.ghosts.slice();
    this.thr = { down: {}, t0: {}, burning: {} };
    this.updatePreview();
  };
  P.archiveTrail = function () {
    const S = this.S, H = this.H, pts = [], n = H.n, stride = Math.max(1, Math.floor(n / 400));
    for (let i = 0; i < n; i += stride) { const q = H.get(i); pts.push([q.x, q.y]); }
    const q = H.get(n - 1); pts.push([q.x, q.y]);
    S.ghosts.push(pts); if (S.ghosts.length > 8) S.ghosts.shift();
  };
  // parametri di lancio cambiati: se in volo riparte dal lancio, altrimenti aggiorna lo stato di partenza
  P.launchChanged = function () {
    const S = this.S;
    S.h = clamp(+S.h || 0, 0, 1.5); S.v = clamp(+S.v || 0, 0, 1.6); S.ang = clamp(+S.ang || 0, -10, 90);
    S.prog.burn = clamp(+S.prog.burn || 4, PROG_LIM.burn[0], PROG_LIM.burn[1]);
    this.resetFlight(S.phase === 'flying');
  };
  P.launchInfoNow = function () {
    const S = this.S;
    if (S.mode === 'program' && S.preview) { const e = S.preview.end; return CORE.info(e.x, e.y, e.vx, e.vy, e.pad); }
    const q = this.H.get(0); return CORE.info(q.x, q.y, q.vx, q.vy, false);
  };
  P.launch = function () {
    const S = this.S;
    if (S.phase !== 'prep') this.resetFlight();
    const li = this.launchInfoNow();
    const prog = S.mode === 'program';
    S.runs.push({ h: S.h, v: prog ? -1 : S.v, ang: prog ? -1 : S.ang, mode: S.mode, rp: li.rp, e: li.e, eps: li.eps, type: li.type, crash: li.crash });
    S.phase = 'flying'; S.playing = true; S.launchH = S.h; S.launchMode = S.mode; S.acc = 0; S.preview = null;
  };
  P.viewState = function () { return this.H.get(this.S.cur); };
  P.atEnd = function () { return this.S.cur >= this.H.n - 1; };
  P.info = function () { const q = this.viewState(); return CORE.info(q.x, q.y, q.vx, q.vy, q.pad); };

  P.activeCmd = function (st) {
    const S = this.S;
    // durante la salita comanda il programma; i propulsori tornano a rispondere allo spegnimento
    if (S.launchMode === 'program' && st.t < S.prog.burn - 1e-12) return CORE.progCmd(this.progRun(), st.t);
    if (S.hold) {
      const budgetOn = S.budget < 2 && this.feat('budget');
      if (!(budgetOn && st.dv >= S.budget - 1e-9)) return { k: S.hold, a: S.tl, ang: 0 };
    }
    return null;
  };
  P.tickOnce = function () {
    const S = this.S, H = this.H;
    if (S.crashed || H.n >= MAXTICKS) return false;
    const st = H.get(H.n - 1), cmd = this.activeCmd(st);
    if (cmd && !S.vFirstBurn && cmd.k && cmd.k < 5 && cmd.a > 0 && !st.pad) S.vFirstBurn = Math.hypot(st.vx, st.vy);
    const res = CORE.advance(st, TICK, cmd);
    H.push(st, cmd);
    if (res.crash) { S.crashed = res.crash; S.playing = false; }
    S.cur = H.n - 1;
    return true;
  };
  P.stepSim = function (dt) {
    const S = this.S, H = this.H;
    if (S.phase !== 'flying') return;
    if (S.crashed && S.cur >= H.n - 1) return;
    S.acc += dt; let g = 0;
    if (S.cur < H.n - 1 && !S.hold) { // riproduce gli stati registrati, senza ramificare finché lo studente non agisce
      const k = Math.floor(S.acc / TICK); S.acc -= k * TICK; S.cur = Math.min(H.n - 1, S.cur + k);
      if (S.cur >= H.n - 1 && S.crashed) S.playing = false;
      return;
    }
    if (S.cur < H.n - 1) H.trunc(S.cur + 1);
    while (S.acc >= TICK && g < 800) { S.acc -= TICK; g++; if (!this.tickOnce()) break; }
    if (H.n >= MAXTICKS) S.playing = false;
  };
  P.burnImpulse = function (k) {
    const S = this.S, H = this.H;
    if (S.phase !== 'flying' || S.crashed) return false;
    if (S.cur < H.n - 1) H.trunc(S.cur + 1);
    const st = H.get(H.n - 1);
    if (st.pad) return false;
    let d = S.dvStep;
    if (S.budget < 2 && this.feat('budget')) { d = Math.min(d, S.budget - st.dv); if (d <= 1e-9) return false; }
    if (!S.vFirstBurn && k < 5) S.vFirstBurn = Math.hypot(st.vx, st.vy);
    CORE.impulse(st, k, d);
    H.push(st, null); S.cur = H.n - 1; return true;
  };
  P.setCursor = function (i) { const S = this.S; S.cur = clamp(Math.round(i), 0, this.H.n - 1); S.playing = false; };
  P.togglePlay = function () {
    const S = this.S;
    if (S.phase === 'prep') { this.launch(); return; }
    if (S.crashed && this.atEnd()) { this.say('ev.landed'); return; }
    S.playing = !S.playing; S.acc = 0;
  };
  P.step = function () {
    const S = this.S;
    if (S.phase === 'prep') { this.say('ev.launchFirst'); return; }
    S.playing = false;
    if (S.cur < this.H.n - 1) S.cur = Math.min(this.H.n - 1, S.cur + 10); else this.stepSim(0.1 + 1e-9);
  };

  // ---- propulsori: premuto a lungo = accensione continua, clic breve = un passo di Δv ----
  // il programma di spinta sta ancora comandando (fino allo spegnimento i propulsori non rispondono)
  P.progBurning = function () { const S = this.S; return S.phase === 'flying' && S.launchMode === 'program' && this.H.get(this.H.n - 1).t < S.prog.burn - 1e-12; };
  P.thrDown = function (name, now) {
    const S = this.S, t = this.thr;
    if (t.down[name]) return;
    if (this.progBurning()) { this.say('ev.progOn'); return; }
    if ((name === 'out' || name === 'in') && !this.feat('radial')) { this.say('ev.radial'); return; }
    if (S.phase !== 'flying') { this.say('ev.thrFirst'); return; }
    if (S.crashed && this.atEnd()) return;
    t.down[name] = true; t.burning[name] = false; t.t0[name] = now;
  };
  P.thrUp = function (name) {
    const S = this.S, t = this.thr;
    if (!t.down[name]) return;
    t.down[name] = false;
    if (t.burning[name]) { if (S.hold === KEYS[name]) S.hold = 0; t.burning[name] = false; }
    else if (!this.burnImpulse(KEYS[name])) this.say('ev.noDv');
  };
  P.thrHeld = function (name) { return !!this.thr.down[name]; };
  P.thrBurning = function (name) { return !!this.thr.burning[name]; };
  P.thrAll = function () { for (const k in KEYS) this.thrUp(k); };

  // Avanza il tempo reale: promuove i clic lunghi, poi fa avanzare la simulazione.
  P.update = function (dtReal, nowMs) {
    const S = this.S, t = this.thr;
    for (const k in t.down) {
      if (t.down[k] && !t.burning[k] && nowMs - t.t0[k] >= HOLD_MS) {
        t.burning[k] = true; if (S.cur < this.H.n - 1) this.H.trunc(S.cur + 1);
        S.hold = KEYS[k]; S.playing = true; S.acc = 0;
      }
    }
    if (S.playing) this.stepSim(dtReal * S.speed);
  };

  // ---- missioni ----
  P.missionCtx = function () {
    const S = this.S, q = this.viewState(), inf = CORE.info(q.x, q.y, q.vx, q.vy, q.pad);
    return { runs: S.runs, info: inf, vc: CORE.vc(S.h), sim: { t: q.t, dv: q.dv, h: S.h, vFirstBurn: S.vFirstBurn, crashed: S.crashed, launchH: S.launchH, mode: S.launchMode || S.mode } };
  };
  P.applySetup = function (m) {
    const S = this.S, su = m.setup;
    if (m.level > S.level) { this.setLevel(m.level); this.say('ev.level', { n: m.level }); }
    S.h = su.h; S.mode = su.mode || 'cannon';
    if (S.mode === 'program') S.prog = PROG0();
    else { S.v = su.v === 'vc' ? Math.min(1.6, CORE.vc(su.h)) : su.v; S.ang = su.ang || 0; }
    S.runs = []; S.ghosts = [];
    this.resetFlight(false);
    if (su.launch) { this.launch(); S.speed = 1; }
  };
  P.missionOpen = function (id) { this.M = this.M.id === id ? { id: 0, choice: -1, stage: 'predict' } : { id: id, choice: -1, stage: 'predict' }; };
  P.missionPick = function (i) { const m = MISSIONS.find(x => x.id === this.M.id); if (!m) return; this.M.choice = i; this.M.stage = 'run'; this.applySetup(m); };
  P.missionAgain = function () { const m = MISSIONS.find(x => x.id === this.M.id); if (!m) return; this.M.stage = 'run'; this.applySetup(m); };
  P.missionExplain = function () { this.M.stage = 'explain'; };
  P.missionCheck = function () {
    const M = this.M, S = this.S;
    if (M.stage !== 'run' || !M.id) return false;
    const m = MISSIONS.find(x => x.id === M.id); if (!m) return false;
    let ok = false; try { ok = m.check(this.missionCtx()); } catch (e) { /* ignora */ }
    if (ok && S.phase === 'flying') { M.stage = 'explain'; this.done.add(m.id); this.say('ev.goal', { id: m.id }); return true; }
    return false;
  };

  // la chiave del tipo di orbita (ty.<tipo>) e se finisce a terra; il testo lo compone l'interfaccia
  function typeKey(I) { return { k: 'ty.' + I.type, crash: I.type !== 'stay' && !!I.crash }; }

  const api = { Sim: Sim, MISSIONS: MISSIONS, PLANETS: PLANETS, LEVEL_FEATS: LEVEL_FEATS, KEYS: KEYS, TICK: TICK, HOLD_MS: HOLD_MS, PROG0: PROG0, PROG_LIM: PROG_LIM, typeKey: typeKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OrbitSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
