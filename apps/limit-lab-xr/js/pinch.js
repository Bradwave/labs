// Limit Lab XR · pinch.js
// Il calibro: un intervallo tenuto tra pollice e indice. Modulo puro (senza DOM né Three.js): riceve ogni frame la
// distanza tra i due polpastrelli e dove sta la mano rispetto all'asse, e dice quanto è largo l'intervallo.
//
// Che cosa risolve, e come:
//   tremore      filtro One Euro (fermo = molto liscio, veloce = quasi senza ritardo) e poi un gioco meccanico di
//                0,8 mm, che si riduce a zero mentre la mano si muove: da fermo il numero è fermo davvero
//   dita chiuse  i polpastrelli che si toccano non danno distanza 0 ma lo spessore delle dita (8–20 mm, diverso per
//                ogni mano): il calibro lo impara e lo sottrae, quindi l'intervallo è lo spazio VERO tra le dita
//   più piccolo  con le dita chiuse non si scende oltre: tenerle chiuse 0,4 s è un tuffo ("dive"), l'asse si ingrandisce
//                sotto la mano e l'intervallo torna largo; si riaprono le dita fino a toccarlo e si stringe ancora.
//                Tenerle spalancate fa il contrario ("surface")
//   presa        niente salti: l'intervallo si prende toccandone i due estremi, o chiudendosi (aprendosi) fino a loro
//   rilascio     si toglie la mano dall'asse; il valore torna a com'era prima che la mano cominciasse ad andarsene
//                (e prima che le dita si aprissero di scatto per lasciare), perché l'ultimo gesto non è una misura
//   tracciamento un salto impossibile per una mano viene ignorato per qualche frame; una perdita breve (0,4 s, le mani
//                che si coprono) tiene la presa e il valore
//
// Lunghezze in metri, tempi in secondi. I numeri sono **da provare su Meta Quest 3**: stanno tutti in PINCH.

export const PINCH = {
  // filtro One Euro sulla distanza tra i polpastrelli
  minCut: 1.6, // Hz da fermo
  beta: 90, // Hz per m/s
  dCut: 2.5, // Hz sulla velocità
  v0: 0.015, // m/s che il rumore da solo fa sembrare
  lash: 0.0008, // gioco meccanico da fermo
  lashV: 0.03, // m/s a cui il gioco è sparito
  // spessore delle dita
  skin0: 0.013,
  skinMin: 0.005,
  skinMax: 0.019,
  touch: 0.005, // dita "chiuse" sotto lo spessore + 5 mm
  // zona di presa attorno all'intervallo
  near: 0.045, // distanza dall'asse per prendere
  far: 0.06, // e per lasciare
  side: 0.035, // oltre gli estremi, lungo l'asse
  sideFar: 0.06,
  align: 0.5, // |cos| minimo tra le dita e l'asse (non conta se le dita sono quasi chiuse)
  calm: 0.7, // m/s: una mano che passa e basta non prende
  tol: 0.01, // le dita "toccano" gli estremi entro 1 cm in tutto
  settle: 0.06, // per almeno 60 ms
  reach: 0.09, // più largo di così una mano non lo abbraccia: si prende da aperta, stringendo
  glide: 0.12, // s: costante con cui sparisce lo scarto della presa
  wMin: 0.003, // l'intervallo non è mai vuoto: da lì in giù serve il tuffo
  // tuffo e risalita
  diveT: 0.4,
  wide: 0.082,
  surfT: 0.55,
  zoomT: 0.3, // s in cui l'asse cambia scala
  // tracciamento
  jump: 2.8, // m/s: più veloce di così non è una mano
  jumpN: 4, // frame per cui un salto viene ignorato
  coast: 0.4, // s senza mano prima di lasciare
  // rilascio
  outV: 0.08, // m/s: la mano se ne sta andando
  flingV: 0.3, // m/s: le dita si sono aperte di scatto
  back: 0.6, // s di memoria
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const alpha = (fc, dt) => 1 / (1 + 1 / (2 * Math.PI * fc * dt));

export class OneEuro1 {
  constructor(minCut, beta, dCut, v0) {
    this.v0 = v0 || 0;
    this.c = minCut;
    this.b = beta;
    this.d = dCut;
    this.x = null;
    this.v = 0;
  }
  reset() {
    this.x = null;
    this.v = 0;
  }
  next(x, dt) {
    if (this.x === null) {
      this.x = this.raw = x;
      return x;
    }
    this.v += alpha(this.d, dt) * ((x - this.raw) / dt - this.v);
    this.raw = x;
    // la velocità del solo rumore (v0) non apre il filtro
    this.x += alpha(this.c + this.b * Math.max(0, Math.abs(this.v) - this.v0), dt) * (x - this.x);
    return this.x;
  }
}

export class Caliper {
  constructor(opts) {
    this.o = Object.assign({}, PINCH, opts || {});
    this.skin = this.o.skin0; // imparato: resta anche tra una presa e l'altra
    this.f = new OneEuro1(this.o.minCut, this.o.beta, this.o.dCut, this.o.v0);
    this.reset();
  }

  // la mano non sta facendo niente (lo spessore imparato resta)
  reset() {
    this.state = "off"; // off · near (sugli estremi, non ancora presi) · held · wait (dopo un tuffo: riapri le dita)
    this.w = null; // la larghezza chiesta (solo da held)
    this.gap = null; // lo spazio vero tra le dita, filtrato
    this.touching = false;
    this.dive = 0; // 0–1: quanto manca al tuffo (o alla risalita)
    this.surf = 0;
    this.ev = null;
    this.off = 0;
    this.lashX = null;
    this.slow = null;
    this.quiet = false;
    this.stillT = 0;
    this.f.reset();
    this.nearT = 0;
    this.side0 = 0;
    this.gapMax = 0;
    this.lost = 0;
    this.bad = 0;
    this.hist = [];
    this.lastRaw = null;
    this.perp = null;
    this.perpV = 0;
    this.locked = false;
  }

  get held() {
    return this.state === "held" || this.state === "wait";
  }

  // un frame. m: { dt, ok (la mano si vede), a (tra i polpastrelli), perp (dall'asse), along (dal centro
  // dell'intervallo, lungo l'asse), align (|cos|), speed (della mano), w (larghezza attuale), locked }
  // Restituisce this.ev: "catch" | "drop" | "dive" | "surface" | "refuse" (è bloccato) | null
  step(m) {
    const o = this.o, dt = clamp(m.dt, 1e-3, 0.1);
    this.ev = null;
    if (!m.ok) return this._lost(dt);

    // salti impossibili: per qualche frame si tiene il valore di prima, poi ci si crede
    let a = m.a;
    if (this.lastRaw !== null && this.lost === 0 && Math.abs(a - this.lastRaw) / dt > o.jump && this.bad < o.jumpN) {
      this.bad++;
      a = this.lastRaw;
    } else {
      this.bad = 0;
      this.lastRaw = a;
    }
    // una mano ritrovata dopo una perdita breve riparte da dov'è, senza scatti (lo scarto poi sparisce)
    if (this.lost > 0) {
      this.f.reset();
      this.lashX = null;
      this.slow = null;
      this.lost = 0;
      const g = Math.max(0, a - this.skin);
      if (this.state === "held" && this.w !== null) this.off = this.w - g;
    }

    const x = this._smooth(a, dt);
    this._learn(x, dt);
    const gap = Math.max(0, x - this.skin);
    this.gap = gap;
    this.touching = x < this.skin + (this.touching ? o.touch * 1.8 : o.touch);

    // quanto in fretta la mano si allontana dall'asse
    if (this.perp === null) this.perp = m.perp;
    this.perpV += alpha(6, dt) * ((m.perp - this.perp) / dt - this.perpV);
    this.perp = m.perp;

    if (this.held) return this._hold(m, gap, dt);
    return this._look(m, gap, dt);
  }

  // filtro, poi gioco meccanico: l'uscita si muove solo quando l'entrata la spinge
  _smooth(a, dt) {
    const o = this.o, x = this.f.next(a, dt);
    const band = o.lash * clamp(1 - Math.max(0, Math.abs(this.f.v) - o.v0) / o.lashV, 0, 1);
    if (this.lashX === null) this.lashX = x;
    else this.lashX = clamp(this.lashX, x - band, x + band);
    // ferme? confronto con la media degli ultimi 0,15 s (la velocità, da sola, trema troppo)
    if (this.slow === null) this.slow = x;
    this.slow += clamp(dt / 0.15, 0, 1) * (x - this.slow);
    this.quiet = Math.abs(x - this.slow) < 0.0022;
    return this.lashX;
  }

  // lo spessore delle dita: la distanza a cui si fermano quando sono chiuse
  _learn(x, dt) {
    const o = this.o;
    if (x < this.skin) this.skin += (Math.max(o.skinMin, x) - this.skin) * clamp(dt / 0.08, 0, 1);
    // più spesso: solo se le dita sono ferme poco sopra quello già noto (uno spazio di 1 cm voluto non si impara)
    const still = x < this.skin + 0.0075 && x < o.skinMax + 0.003 && this.quiet;
    this.stillT = still ? this.stillT + dt : 0;
    if (this.stillT > 0.25) this.skin += (Math.min(o.skinMax, x) - this.skin) * clamp(dt / 0.35, 0, 1);
  }

  _inZone(m, grow) {
    const o = this.o;
    return m.perp < (grow ? o.far : o.near) && Math.abs(m.along) < m.w / 2 + (grow ? o.sideFar : o.side);
  }

  // libera: la mano è sull'intervallo? ne tocca gli estremi?
  _look(m, gap, dt) {
    const o = this.o;
    const aligned = m.align > o.align || m.a < 0.035;
    if (!this._inZone(m, false) || !aligned) {
      this.state = "off";
      this.nearT = 0;
      this.locked = false;
      return null;
    }
    if (this.locked) return null; // appena lasciato, o bloccato: prima la mano deve uscire dalla zona
    const d = gap - m.w;
    if (this.state !== "near") {
      this.state = "near";
      this.nearT = 0;
      this.side0 = Math.sign(d);
      this.gapMax = gap;
    }
    this.gapMax = Math.max(this.gapMax, gap);
    if (m.speed > o.calm) {
      this.nearT = 0;
      this.side0 = Math.sign(d);
      return null;
    }
    this.nearT += dt;
    if (this.nearT < o.settle) return null;
    const touches = Math.abs(d) < o.tol;
    const crossed = this.side0 !== 0 && Math.sign(d) !== this.side0;
    const wideOne = m.w > o.reach && this.gapMax > o.reach * 0.75 && this.gapMax - gap > 0.008;
    if (!touches && !crossed && !wideOne) return null;
    if (m.locked) {
      // bloccato (sfida): lo si dice una volta per ogni avvicinamento
      this.locked = true;
      return (this.ev = "refuse");
    }
    this._take(m.w, gap);
    return (this.ev = "catch");
  }

  _take(w, gap) {
    this.state = "held";
    this.off = w - gap;
    this.w = w;
    this.dive = this.surf = 0;
    this.hist.length = 0;
  }

  _hold(m, gap, dt) {
    const o = this.o;
    if (m.locked) return this._drop(m.w);
    if (!this._inZone(m, true)) return this._drop(this._rewind(m.w));

    if (this.state === "wait") {
      // l'asse si è ingrandito (o rimpicciolito) sotto le dita: si aspetta che lo tocchino di nuovo
      this.w = null;
      this.waitT += dt;
      const d = gap - m.w;
      if (this.waitT < o.zoomT) return null;
      if (Math.abs(d) < 0.004 || Math.sign(d) !== this.side0) {
        this._take(m.w, gap);
        this.ev = "catch";
      }
      return this.ev;
    }

    this.off *= Math.exp(-dt / o.glide);
    this.w = Math.max(o.wMin, gap + this.off);

    // memoria per il rilascio
    let last = this.hist[this.hist.length - 1];
    const t = last ? last.t + dt : 0;
    this.hist.push({ t, w: this.w, out: this.perpV, open: this.f.v });
    while (this.hist.length && this.hist[0].t < t - o.back) this.hist.shift();

    // tuffo: dita chiuse e ferme. Risalita: spalancate e ferme
    const still = this.quiet;
    this.dive = this.touching && still ? Math.min(1, this.dive + dt / o.diveT) : Math.max(0, this.dive - (4 * dt) / o.diveT);
    this.surf = gap > o.wide && still ? Math.min(1, this.surf + dt / o.surfT) : Math.max(0, this.surf - (4 * dt) / o.surfT);
    if (this.dive >= 1) return this._jump("dive", -1);
    if (this.surf >= 1) return this._jump("surface", 1);
    return null;
  }

  _jump(ev, side) {
    this.dive = this.surf = 0;
    this.state = "wait";
    this.waitT = 0;
    this.side0 = side; // da che parte stanno le dita rispetto al nuovo intervallo
    this.hist.length = 0;
    return (this.ev = ev);
  }

  // il valore di prima che la mano cominciasse ad andarsene
  _rewind(w) {
    const o = this.o, h = this.hist;
    if (!h.length) return w;
    let i = h.length - 1;
    while (i > 0 && h[i].out > o.outV) i--;
    // e, se nei 0,35 s prima le dita si sono aperte di scatto per lasciare, di prima di quello
    const t0 = h[i].t - 0.35;
    let k = i;
    for (let j = i; j >= 0 && h[j].t >= t0; j--) if (h[j].open > o.flingV) k = j;
    if (k !== i) {
      while (k > 0 && h[k].open > 0.04) k--;
      i = k;
    }
    return h[i].w;
  }

  _drop(w) {
    const was = this.state;
    this.reset();
    this.locked = true; // non si riprende finché la mano non è uscita dalla zona
    this.w = was === "held" ? w : null;
    return (this.ev = "drop");
  }

  _lost(dt) {
    this.lost += dt;
    this.dive = this.surf = 0;
    if (this.lost < this.o.coast) return null; // la presa e il valore restano
    if (this.held) {
      this._drop(this.hist.length ? this.hist[this.hist.length - 1].w : this.w);
      this.locked = false; // quando la mano torna può riprendere subito
      return this.ev;
    }
    if (this.state !== "off") this.reset();
    this.locked = false;
    return null;
  }
}
