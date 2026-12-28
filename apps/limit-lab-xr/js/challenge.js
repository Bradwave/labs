// Limit Lab XR · challenge.js
// La sfida: ε non è più in mano allo studente. Modulo puro (senza DOM né Three.js), una macchina a stati.
//   a turni ("rounds")  Mr. ε chiude la sua fascia e la blocca; lo studente stringe δ finché ogni raggio cade dentro e
//                       ce lo tiene 1 s; allora ε si chiude ancora. In ogni momento può rispondere:
//                         "δ c'è sempre"      giusto se il limite esiste ed è L; altrimenti Mr. ε risponde con un ε che
//                                             non si può vincere (il controesempio)
//                         "qui δ non c'è"     giusto se a questo ε nessun δ funziona; altrimenti la sfida continua
//   a inseguimento ("chase")  ε si chiude da solo, piano, ma solo mentre tutti i raggi cadono dentro: δ lo insegue.
//                       Contro un muro si ferma: è il muro che si sente con la mano
// È il gioco dei quantificatori: ∀ε è la mossa di Mr. ε, ∃δ la risposta; chi ha una risposta per ogni mossa ha il limite.

import { EPS_MIN, computeDeltaMax, computeWallEps, nextChallengeEps } from "./limit.js";

export const CHALLENGE = {
  close: 1.1, // s: ε che si chiude
  hold: 1.0, // s: δ tenuto buono
  cheer: 0.9, // s: turno vinto
  half: 7, // s: tempo in cui l'inseguimento dimezza ε
  settle: 0.35, // s di raggi dentro prima che ε riparta
  goal: 6, // turni vinti dopo cui vale la pena di chiedersi "e se continuasse per sempre?"
};

const ease = (t) => t * t * (3 - 2 * t);

export class Challenge {
  constructor(opts) {
    this.o = Object.assign({}, CHALLENGE, opts || {});
    this.stop();
  }
  stop() {
    this.kind = null;
    this.state = "idle"; // idle · close · aim · won · chase · end
    this.round = 0;
    this.wins = []; // { eps, delta } dei turni vinti: le fette del tunnel
    this.hold = 0; // 0–1
    this.t = 0;
    this.eps = null;
    this.from = this.to = null;
    this.answer = null; // "always" | "never" alla fine
    this.waiting = false;
    this.floor = false;
    this.counter = false; // questo ε è un controesempio di Mr. ε
  }
  get on() {
    return this.kind !== null;
  }
  // ε è bloccato per tutta la sfida, anche alla fine (finché non si esce)
  get locked() {
    return this.on && this.state !== "end";
  }
  start(kind, game) {
    this.stop();
    this.kind = kind;
    this.g = game; // { preset, x0, L, hole }
    this.eps = game.eps;
    if (kind === "chase") {
      this.state = "chase";
      this.round = 1;
      this.mark = game.eps / 2;
    } else this._close(game.eps, game.eps * 0.8);
  }
  wall() {
    return computeWallEps(this.g.preset, this.g.x0, this.g.L);
  }
  best(eps) {
    return computeDeltaMax(this.g.preset, this.g.x0, this.g.L, eps, this.g.hole);
  }
  _close(from, to) {
    this.state = "close";
    this.round++;
    this.t = 0;
    this.hold = 0;
    this.from = from;
    this.to = Math.max(EPS_MIN, to);
  }
  // un frame: ok = tutti i raggi cadono nella fascia; delta = quello attuale. Restituisce un evento o null:
  // "locked" (ε si è chiuso ed è bloccato) · "won" (turno vinto) · "deeper" (inseguimento: ε dimezzato) ·
  // "wait" (inseguimento: ε si è fermato) · "floor" (non si scende oltre)
  step(dt, ok, delta) {
    const o = this.o;
    if (this.state === "close") {
      this.t += dt;
      const p = Math.min(1, this.t / o.close);
      this.eps = this.from * Math.pow(this.to / this.from, ease(p));
      if (p < 1) return null;
      this.eps = this.to;
      this.state = "aim";
      return "locked";
    }
    if (this.state === "aim") {
      if (this.floor) return null;
      this.hold = ok ? Math.min(1, this.hold + dt / o.hold) : Math.max(0, this.hold - (3 * dt) / o.hold);
      if (this.hold < 1) return null;
      this.wins.push({ eps: this.eps, delta });
      this.state = "won";
      this.t = 0;
      return "won";
    }
    if (this.state === "won") {
      this.t += dt;
      if (this.t < o.cheer) return null;
      if (this.eps <= EPS_MIN * 1.001) {
        // più stretto di così il laboratorio non va: la risposta la dà lo studente
        this.state = "aim";
        this.hold = 0;
        this.floor = true;
        return "floor";
      }
      this.counter = false;
      this._close(this.eps, nextChallengeEps(this.eps, this.wall()));
      return null;
    }
    if (this.state === "chase") {
      const was = this.waiting;
      this.hold = ok ? Math.min(1, this.hold + dt / o.settle) : 0;
      this.waiting = this.hold < 1;
      if (this.waiting) return was ? null : "wait";
      if (this.eps <= EPS_MIN) return null;
      this.eps = Math.max(EPS_MIN, this.eps * Math.pow(0.5, dt / o.half));
      if (this.eps <= this.mark) {
        this.wins.push({ eps: this.eps, delta });
        this.mark = this.eps / 2;
        this.round++;
        return "deeper";
      }
      return null;
    }
    return null;
  }
  // la risposta dello studente: "always" (per ogni ε c'è un δ) o "never" (a questo ε non ce n'è).
  // Restituisce { right, reply }: reply = "limit" | "nolimit" | "counter" (Mr. ε mostra un ε che non si vince) |
  // "exists" (qui un δ c'è: continua) | null (non è il momento)
  claim(what) {
    if (!this.on || this.state === "end" || this.state === "close") return { right: false, reply: null };
    const wall = this.wall();
    if (what === "always") {
      if (wall <= 1e-9) return this._end("always", "limit");
      this.counter = true;
      if (this.kind === "chase") {
        this.kind = "rounds";
        this.waiting = false;
      }
      const to = Math.min(this.eps, wall * 0.75);
      if (to < this.eps * 0.98) this._close(this.eps, to);
      else {
        this.state = "aim";
        this.hold = 0;
      }
      return { right: false, reply: "counter" };
    }
    // all'inseguimento ε si ferma appena sopra il muro: "non ce n'è" è giusto anche lì
    const stuck = this.best(this.eps) <= 0 || (this.kind === "chase" && wall > 0 && this.eps < wall * 1.12);
    if (stuck) return this._end("never", "nolimit");
    return { right: false, reply: "exists" };
  }
  _end(answer, reply) {
    this.state = "end";
    this.answer = answer;
    this.hold = 0;
    return { right: true, reply };
  }
}
