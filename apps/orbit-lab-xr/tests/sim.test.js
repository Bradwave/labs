// Orbit Lab XR · tests/sim.test.js
// Test dello stato di simulazione: lancio, riavvolgimento, propulsori (clic breve / pressione lunga), livelli, missioni.
const { CORE } = require('../js/core.js');
const { Sim, MISSIONS } = require('../js/sim.js');
let fail = 0;
const t = (name, ok, info) => { if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };
const run = (sim, seconds, dt = 1 / 60, t0 = 0) => { let now = t0; for (let i = 0; i < seconds / dt; i++) { now += dt * 1000; sim.update(dt, now); } return now; };

// lancio circolare dalla torre: l'orbita resta circolare
let s = new Sim(); s.S.h = 0.5; s.S.v = CORE.vc(0.5); s.S.ang = 0; s.launchChanged();
t('prima del lancio: fase prep, 1 passo', s.S.phase === 'prep' && s.H.n === 1);
s.launch(); run(s, 10);
let I = s.info();
t('orbita circolare dopo 10 s a 1×: e<1e-6, r=1.5', I.e < 1e-6 && Math.abs(I.r - 1.5) < 1e-6, 'e=' + I.e.toExponential(1));
t('tempo simulato = 10', Math.abs(s.viewState().t - 10) < 0.05, 't=' + s.viewState().t.toFixed(3));

// velocità 4×
const t1 = s.viewState().t; s.S.speed = 4; run(s, 1); t('velocità 4×: ~4 unità in 1 s', Math.abs(s.viewState().t - t1 - 4) < 0.1);

// riavvolgimento e ramificazione
s.S.speed = 1; const nBefore = s.H.n; s.setCursor(200);
t('scrubber: cursore a 200, in pausa', s.S.cur === 200 && !s.S.playing);
const x200 = s.viewState().x; s.S.playing = true; run(s, 0.5);
t('riproduzione dalla storia non crea passi nuovi', s.H.n === nBefore && s.S.cur > 200);
s.setCursor(100); s.S.playing = false;
t('clic breve prograde ramifica la storia', s.thrDown('pro', 0) === undefined && (s.thrUp('pro'), s.H.n === 101 + 0 || s.H.n === 102), 'n=' + s.H.n);
t('Δv di un passo = 0.02', Math.abs(s.viewState().dv - 0.02) < 1e-12);
t('prograde alza il punto più lontano', s.info().ra > 1.5 + 1e-3);

// pressione lunga: accensione continua
s = new Sim(); s.S.h = 0.5; s.S.v = CORE.vc(0.5); s.launchChanged(); s.launch();
let now = run(s, 1);
s.thrDown('pro', now); now = run(s, 0.1, 1 / 60, now);
t('a 100 ms non brucia ancora', !s.thrBurning('pro'));
now = run(s, 0.5, 1 / 60, now);
t('dopo 230 ms brucia', s.thrBurning('pro') && s.S.hold === 1);
const dvBurn = s.viewState().dv; t('Δv cresce durante la spinta', dvBurn > 0.05, 'dv=' + dvBurn.toFixed(3));
s.thrUp('pro'); t('rilascio: spinta spenta', s.S.hold === 0 && !s.thrBurning('pro'));
// lavoro-energia con spinta lunga
const q = s.viewState(), E0 = CORE.energy(...[s.H.get(0)].map(a => [a.x, a.y, a.vx, a.vy])[0]).E, E1 = CORE.energy(q.x, q.y, q.vx, q.vy).E;
t('E − E0 = W_T (spinta lunga)', Math.abs(E1 - E0 - q.W) < 1e-6, (E1 - E0 - q.W).toExponential(1));

// radiali bloccati a livello 1
s = new Sim(); s.S.v = 0.8; s.launchChanged(); s.launch();
s.thrDown('out', 0); t('propulsori radiali: bloccati a livello 1 (messaggio)', !s.thrHeld('out') && s.events.length > 0);
s.setLevel(2); s.thrDown('out', 0); t('…sbloccati a livello 2', s.thrHeld('out')); s.thrUp('out');

// niente propulsori prima del lancio
s = new Sim(); s.thrDown('pro', 0); t('propulsori prima del lancio: ignorati', !s.thrHeld('pro') && s.events.length === 1);

// schianto e arresto
s = new Sim(); s.S.h = 0.5; s.S.v = 0.3; s.launchChanged(); s.launch(); run(s, 6);
t('schianto: S.crashed impostato e simulazione ferma', !!s.S.crashed && !s.S.playing && s.info().crash);
t('dopo lo schianto togglePlay avvisa', (s.togglePlay(), s.events.length > 0));

// reset conserva il fantasma
const nG = s.S.ghosts.length; s.resetFlight(true); t('reset archivia la traiettoria come fantasma', s.S.ghosts.length === nG + 1 && s.S.phase === 'prep');

// missioni
s = new Sim();
s.missionOpen(3); s.missionPick(1);
t('missione 3: setup lancia in orbita circolare', s.S.phase === 'flying' && s.info().e < 0.01);
run(s, 6); s.missionCheck();
t('missione 3: obiettivo raggiunto dopo 5 unità senza spinta', s.M.stage === 'explain' && s.done.has(3));
s = new Sim(); s.missionOpen(1); s.missionPick(0);
t('missione 1: non ancora raggiunta', !s.missionCheck());
s.S.v = 0; s.launchChanged(); s.launch(); s.resetFlight(true); s.S.v = 0.5; s.launchChanged(); s.launch();
t('missione 1: raggiunta con due lanci', s.missionCheck() && s.done.has(1));
s = new Sim(); s.missionOpen(6); s.missionPick(1);
t('missione 6: il livello sale a 2', s.S.level === 2);
let now2 = run(s, 1); s.thrDown('pro', now2); s.thrUp('pro');
t('missione 6: dopo un passo non è ancora risolta (serve scendere di velocità)', !s.missionCheck());
t('tutte le missioni hanno setup, 3 opzioni, la risposta giusta e check', MISSIONS.every(m => m.setup && m.opts === 3 && m.correct >= 0 && m.correct < 3 && typeof m.check === 'function'));
// i messaggi sono chiavi delle stringhe, non testo
s = new Sim(); s.thrDown('pro', 0); t('messaggi: chiave e parametri', s.events[0].k === 'ev.thrFirst');
// annulla un azzeramento: storia, fase e fantasmi tornano come prima
s = new Sim(); s.S.v = 0.9; s.launchChanged(); s.launch(); run(s, 2);
const snap = s.snapshot(), n0 = s.H.n, cur0 = s.S.cur, x0 = s.viewState().x;
s.resetFlight(true);
t('azzera: torna alla torre, un fantasma in più', s.S.phase === 'prep' && s.H.n === 1 && s.S.ghosts.length === 1);
s.restore(snap);
t('annulla: stessa storia, stesso cursore, stessa posizione, niente fantasma', s.S.phase === 'flying' && s.H.n === n0 && s.S.cur === cur0 && s.viewState().x === x0 && s.S.ghosts.length === 0);
run(s, 1); t('annulla: la simulazione riprende', s.H.n > n0);
// programma di spinta (modalità del 2D): bloccato al livello 1, al livello 2 parte dalla rampa e segue a(t), θ(t)
s = new Sim(); s.setMode('program');
t('programma: bloccato al livello 1', s.S.mode === 'cannon' && s.events.some(e => e.k === 'ev.program'));
s.setLevel(2); s.S.h = 0; s.setMode('program');
t('programma: dalla rampa, con anteprima della salita', s.S.mode === 'program' && s.viewState().pad && s.S.preview && s.S.preview.pts.length > 10);
const pe = s.S.preview.end; s.launch();
t('programma: lancio registrato come programma', s.S.launchMode === 'program' && s.S.runs[0].mode === 'program');
s.thrDown('pro', 0); t('programma: i propulsori non rispondono durante la salita', s.events.some(e => e.k === 'ev.progOn'));
run(s, 4.2);
const q7 = s.H.get(Math.round(4 / 0.01));
t('programma: allo spegnimento coincide con l\'anteprima', Math.hypot(q7.x - pe.x, q7.y - pe.y) < 1e-3 && !s.progBurning());
t('programma: la nave ha lasciato la rampa', !s.viewState().pad && Math.hypot(s.viewState().x, s.viewState().y) > 1.05);
const i2 = s.progAdd('a', 0.5); t('programma: aggiunge un punto (e torna in prep)', i2 > 0 && s.S.prog.a.length === 5 && s.S.phase === 'prep');
s.progSet('a', i2, 0.5, 9); t('programma: i valori restano nei limiti', s.S.prog.a[i2][1] === 3.2);
t('programma: toglie un punto, non il primo', s.progDel('a', i2) && !s.progDel('a', 0) && s.S.prog.a.length === 4);
s.setLevel(1); t('programma: tornando al livello 1 si torna al cannone', s.S.mode === 'cannon' && !s.viewState().pad);
s = new Sim(); s.missionOpen(7); s.missionPick(1);
t('missione 7: livello 3, programma da h = 0', s.S.level === 3 && s.S.mode === 'program' && s.S.h === 0);
console.log(fail ? fail + ' FALLITI' : 'tutti i test di sim superati');
process.exit(fail ? 1 : 0);
