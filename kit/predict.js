// lab-kit · predict.js (Kit 1.5)
// Predict and check (DESIGN.md §22): a question on a setup of the lab, an answer given before the run (a choice, an arrow, a
// place, a curve drawn by hand), then the run with the answer still in view. The rules that judge an answer are plain
// functions, tested without a page; createPredict() is the panel page that kit/scenes.js puts them on.
// Must never import outside kit/.
import { icon, t, store, sound, haptic, toast, showQR, slide } from "./kit.js";
import { toHTML } from "./mathtext.js";

export const PREDICT_STRINGS = {
  it: {
    "pr.tab": "Prevedi", "pr.check": "Fai la prova", "pr.wait": "Guarda che cosa succede…", "pr.skip": "Vai al risultato", "pr.next": "Un'altra domanda", "pr.whatif": "E se…? Esplora da qui",
    "pr.again": "Riprova", "pr.ok": "Previsione giusta", "pr.near": "Quasi", "pr.no": "Non è andata così", "pr.first": "Prima rispondi: valori e frecce sono nascosti.",
    "pr.arrow": "Trascina la freccia sulla scena, o scegli qui.", "pr.arrow2": "Trascina la punta della freccia sulla scena.", "pr.mark": "Trascina la bandierina sulla scena.", "pr.sketch": "Disegna la curva con il dito o con il mouse, poi fai la prova. Conta la forma, non l'altezza esatta.", "pr.choice": "Scegli una risposta.",
    "pr.need": "Manca la tua risposta", "pr.back": "indietro", "pr.zero": "zero", "pr.fwd": "avanti",
    "pr.yours": "la tua", "pr.real": "quella vera", "pr.own": "Fai una domanda tu", "pr.ownNote": "Prepara la scena nei Comandi, scegli che cosa chiedere e manda il link: chi lo apre trova valori e frecce nascosti.",
    "pr.ask": "Che cosa chiedere", "pr.words": "La domanda (facoltativa)", "pr.make": "Nascondi e prevedi", "pr.link": "Copia il link", "pr.qr": "Mostra il QR", "pr.copied": "Link della domanda copiato", "pr.custom": "Domanda del docente", "pr.list": "Domande", "pr.open": "Ora la scena è libera: cambia quello che vuoi",
  },
  en: {
    "pr.tab": "Predict", "pr.check": "Run and check", "pr.wait": "Watch what happens…", "pr.skip": "Skip to the result", "pr.next": "Another question", "pr.whatif": "What if…? Explore from here",
    "pr.again": "Try again", "pr.ok": "You predicted it", "pr.near": "Almost", "pr.no": "Not what happened", "pr.first": "Answer first: values and arrows are hidden.",
    "pr.arrow": "Drag the arrow on the scene, or choose here.", "pr.arrow2": "Drag the tip of the arrow on the scene.", "pr.mark": "Drag the flag on the scene.", "pr.sketch": "Draw the curve with a finger or the mouse, then run it. The shape counts, not the exact height.", "pr.choice": "Choose an answer.",
    "pr.need": "Your answer is missing", "pr.back": "backward", "pr.zero": "zero", "pr.fwd": "forward",
    "pr.yours": "yours", "pr.real": "the real one", "pr.own": "Ask a question of your own", "pr.ownNote": "Set the scene up in Controls, choose what to ask and send the link: whoever opens it finds values and arrows hidden.",
    "pr.ask": "What to ask", "pr.words": "The question (optional)", "pr.make": "Hide and predict", "pr.link": "Copy link", "pr.qr": "Show QR code", "pr.copied": "Link to the question copied", "pr.custom": "Your teacher's question", "pr.list": "Questions", "pr.open": "The scene is yours now: change what you like",
  },
};

// ---------- how an answer is judged: "ok", "near" or "no" ----------
/** An arrow along one direction: only which way it points, or that there is none. zero: below this the true one is zero. */
export function judgeWay(answer, truth, zero = 1e-3) {
  const s = Math.abs(truth) <= zero ? 0 : Math.sign(truth);
  return answer === s ? "ok" : "no";
}
/** An arrow in the plane: its direction. Within 20° it is right, within 40° almost. */
export function judgeArrow([ax, ay], [tx, ty], zero = 1e-3) {
  const none = Math.hypot(tx, ty) <= zero,
    mine = Math.hypot(ax, ay) < 0.15;
  if (none || mine) return none && mine ? "ok" : "no";
  const d = Math.abs(Math.atan2(ax * ty - ay * tx, ax * tx + ay * ty));
  return d < 0.35 ? "ok" : d < 0.7 ? "near" : "no";
}
/** A place between 0 and 1 along a line. */
export const judgeMark = (u, truth, tol = 0.05) => (Math.abs(u - truth) <= tol ? "ok" : Math.abs(u - truth) <= 2.5 * tol ? "near" : "no");
/**
 * A curve against the true one, both as [t, value]. What counts is its shape: the sketch may be up to twice as tall or half as
 * tall as the truth (exact: true for a question that gives the numbers). The error is the mean distance, as a part of the
 * height of the true curve.
 */
export function judgeSketch(mine, real, exact = false) {
  const pairs = mine.map(([x, y]) => [y, valueAt(real, x)]).filter((p) => p[1] !== null);
  if (pairs.length < 2) return "no";
  const all = pairs.map((p) => p[1]),
    tall = Math.max(0, ...all) - Math.min(0, ...all) || 1,
    yy = pairs.reduce((s, [y]) => s + y * y, 0),
    fit = yy ? pairs.reduce((s, [y, v]) => s + y * v, 0) / yy : 1,
    k = exact ? 1 : Math.min(2, Math.max(0.5, fit)),
    e = pairs.reduce((s, [y, v]) => s + Math.abs(k * y - v), 0) / pairs.length / tall;
  return e < 0.08 ? "ok" : e < 0.15 ? "near" : "no";
}
/** The value of a polyline at x, null outside it. */
export function valueAt(pts, x) {
  if (!pts.length || x < pts[0][0] - 1e-9 || x > pts[pts.length - 1][0] + 1e-9) return null;
  let a = 0,
    b = pts.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (pts[m][0] <= x) a = m;
    else b = m;
  }
  const [x0, y0] = pts[a],
    [x1, y1] = pts[b];
  return x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}
export const SKETCH_BINS = 48;
/** A stroke on a sketch: the bins between the last point and this one take the values in between. */
export function strokeInto(bins, from, to) {
  const [a, b] = from[0] <= to[0] ? [from, to] : [to, from];
  for (let i = Math.max(0, Math.round(a[0])); i <= Math.min(SKETCH_BINS, Math.round(b[0])); i++) bins[i] = b[0] === a[0] ? to[1] : a[1] + ((b[1] - a[1]) * (i - a[0])) / (b[0] - a[0]);
  return bins;
}

const el = (tag, cls = "", html = "") => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  if (tag === "button") n.type = "button";
  return n;
};

/**
 * The page "Predict" of a lab with scenes. host: { root, box, scene(), restart(), apply(set), trace(key) → [[t, v]], time(), link() }
 * A question: { id, set: "a=1&b=2", text, why, until: seconds or (S) => bool, kind, … }, where kind is
 *   "choice": options: [keys], right: index or (S) => index
 *   "way":    at: (S) => [x, y], truth: (S) => number, names: [back, zero, forward], color, zero, dir: [1, 0]
 *   "arrow":  at, truth: (S) => [x, y], color
 *   "mark":   line: (S) => [[x0, y0], [x1, y1]], truth: (S) => 0…1, tol, say: (u, S) => text
 *             go(S, box, answer) runs when the run starts, plan: [[seconds, (S, box) => …]] during it (any kind)
 *   "sketch": key (of the trace), color, unit, label, range: (S) => { x1, y0, y1 }
 */
export function createPredict(host) {
  const { root, box } = host;
  const P = { on: false, phase: "off", q: null, i: 0, answer: null, custom: null, verdict: null, real: null };
  const done = () => store.getJSON("answers") || {};
  const key = (q) => `${host.scene().id}.${q.id}`;
  const list = () => (P.custom && P.custom.scene === host.scene().id ? [P.custom] : []).concat(host.scene().questions || []);

  root.innerHTML = "";
  const nav = el("div", "qnav slide"),
    text = el("p", "qtext"),
    how = el("p", "note qhow"),
    ans = el("div", "qans"),
    go = el("button", "btn primary qgo"),
    res = el("div", "qres"),
    own = el("div", "qown");
  nav.setAttribute("role", "group");
  res.setAttribute("aria-live", "polite");
  const sk = host.sketch; // made before the engine, which looks for its charts at the start
  sk.setAttribute("role", "img");
  root.append(nav, text, sk, how, ans, go, res, own);
  slide(nav);

  function ask(i, fresh = true) {
    const all = list();
    if (!all.length) return;
    P.i = ((i % all.length) + all.length) % all.length;
    P.q = all[P.i];
    if (!P.on) P.mine = host.snap(); // what was on the scene before the questions: a question of one's own starts from it
    P.on = true;
    P.phase = "ask";
    P.verdict = P.real = null;
    if (fresh) P.answer = P.q.kind === "way" ? null : P.q.kind === "arrow" ? [0, 0] : P.q.kind === "mark" ? { u: P.q.start ?? 0.5, moved: false } : P.q.kind === "sketch" ? [] : null;
    box.veil = true;
    if (P.q.set != null) host.apply(P.q.set);
    host.restart();
    box.play(false);
    render();
  }
  function ready() {
    const { q, answer: a } = P;
    if (q.kind === "sketch") return a.filter((v) => v != null).length > SKETCH_BINS * 0.6;
    if (q.kind === "mark") return a.moved;
    if (q.kind === "arrow") return true;
    return a !== null;
  }
  function check() {
    if (P.phase !== "ask") return;
    if (!ready()) {
      toast(t("pr.need"), { kind: "warn", at: root });
      return;
    }
    P.phase = "run";
    box.veil = false;
    host.restart();
    P.plan = P.q.plan?.slice();
    P.q.go?.(box.S, box, P.answer);
    box.sync(); // what happens during the run: a link that shortens, the answer put in place
    box.play(true);
    render();
    root.scrollTop = 0;
  }
  const over = () => (typeof P.q.until === "function" ? P.q.until(box.S) : host.time() >= (P.q.until ?? 2));
  function judge() {
    const { q, answer: a } = P,
      S = box.S;
    if (q.kind === "choice") return a === (typeof q.right === "function" ? q.right(S) : q.right) ? "ok" : "no";
    if (q.kind === "way") return judgeWay(a, (P.real = q.truth(S)), q.zero);
    if (q.kind === "arrow") return judgeArrow(a, (P.real = q.truth(S)), q.zero);
    if (q.kind === "mark") return judgeMark(a.u, (P.real = q.truth(S)), q.tol);
    const r = q.range(S);
    P.real = host.trace(q.key).filter((p) => p[0] <= r.x1 + 1e-6);
    return judgeSketch(sketchPts(), P.real, q.exact);
  }
  function finish() {
    if (P.phase !== "run") return;
    P.verdict = judge();
    P.phase = "done";
    if (!P.q.goOn) box.play(false);
    const d = done();
    if (d[key(P.q)] !== "ok") store.setJSON("answers", { ...d, [key(P.q)]: P.verdict });
    if (P.verdict === "ok") sound("done");
    haptic("pick");
    render();
    box.redraw(true);
    res.scrollIntoView?.({ block: "nearest", behavior: box.calm() ? "auto" : "smooth" });
  }
  // after every step of the scene
  function tick() {
    if (P.phase !== "run") return;
    follow();
    if (over()) finish();
  }
  /** Leaves the question. The scene stays as it is, with everything in view. */
  function leave() {
    if (!P.on) return;
    P.on = false;
    P.phase = "off";
    box.veil = false;
    box.redraw(true);
  }
  /** What the question does while it runs: plan: [[seconds, (S, box) => …]] */
  function follow() {
    while (P.plan?.length && host.time() >= P.plan[0][0]) {
      P.plan.shift()[1](box.S, box);
      box.sync();
    }
  }
  function skip() {
    // the rest of the run, all at once
    for (let i = 0; i < 6000 && !over(); i++) {
      host.advance(1 / 60);
      follow();
    }
    finish();
  }

  // ---- the panel
  const words = (q) => (q === P.custom ? q.words || t(q.text) : t(q.text));
  function render() {
    if (!P.q) return;
    const { q, phase } = P,
      d = done();
    nav.setAttribute("aria-label", t("pr.list"));
    nav.innerHTML = "";
    list().forEach((x, i) => {
      const b = el("button", `qn${i === P.i ? " on" : ""} ${d[key(x)] || ""}`, x === P.custom ? "?" : String(i + 1));
      b.setAttribute("aria-label", `${t("pr.list")} ${i + 1}`);
      b.setAttribute("aria-pressed", String(i === P.i));
      b.addEventListener("click", () => ask(i));
      nav.append(b);
    });
    text.textContent = words(q);
    how.textContent = phase === "ask" ? t(`pr.${{ way: "arrow", arrow: "arrow2" }[q.kind] || q.kind}`) : phase === "run" ? t("pr.wait") : "";
    how.hidden = phase === "done";
    ans.innerHTML = "";
    if (q.kind === "choice")
      q.options.forEach((o, i) => {
        const right = typeof q.right === "function" ? q.right(box.S) : q.right,
          b = el("button", `qopt${P.answer === i ? " on" : ""}${phase === "done" && i === right ? " right" : ""}${phase === "done" && P.answer === i && i !== right ? " wrong" : ""}`);
        b.append(el("i", "qbox"), Object.assign(el("span"), { innerHTML: toHTML(t(o)) }));
        b.setAttribute("aria-pressed", String(P.answer === i));
        b.disabled = phase !== "ask";
        b.addEventListener("click", () => put(i));
        ans.append(b);
      });
    if (q.kind === "way") {
      const seg = el("div", "seg qway");
      (q.names || ["pr.back", "pr.zero", "pr.fwd"]).forEach((n, i) => {
        const b = el("button", P.answer === i - 1 ? "on" : "", `${["←", "0", "→"][i]} ${t(n)}`);
        b.disabled = phase !== "ask";
        b.addEventListener("click", () => put(i - 1));
        seg.append(b);
      });
      ans.append(seg);
    }
    sk.hidden = q.kind !== "sketch";
    sk.setAttribute("aria-label", words(q));
    go.hidden = phase === "done";
    go.innerHTML = `${icon(phase === "run" ? "step" : "play")}<span>${t(phase === "run" ? "pr.skip" : "pr.check")}</span>`;
    go.classList.toggle("na", phase === "ask" && !ready());
    res.innerHTML = "";
    res.hidden = phase !== "done";
    if (phase === "done") {
      const v = P.verdict;
      res.className = `qres ${v}`;
      res.append(el("b", "qv", `<i>${{ ok: "✓", near: "≈", no: "✕" }[v]}</i>${t(`pr.${v}`)}`));
      if (q.say && q.kind === "mark") res.append(Object.assign(el("p", "note"), { textContent: `${t("pr.yours")}: ${q.say(P.answer.u, box.S)} · ${t("pr.real")}: ${q.say(P.real, box.S)}` }));
      if (q.why) res.append(Object.assign(el("p"), { innerHTML: toHTML(t(q.why)) }));
      const row = el("div", "qrow"),
        free = el("button", "btn", `${icon("sliders")}<span>${t("pr.whatif")}</span>`),
        next = el("button", "btn primary", `${icon("step")}<span>${t("pr.next")}</span>`),
        again = el("button", "btn", `${icon("reset")}<span>${t("pr.again")}</span>`);
      free.addEventListener("click", () => {
        leave();
        host.explore();
        toast(t("pr.open"));
      });
      next.addEventListener("click", () => ask(P.i + 1));
      again.addEventListener("click", () => ask(P.i));
      row.append(...(list().length > 1 ? [next] : []), ...(v === "ok" ? [] : [again]), free);
      res.append(row);
    }
    renderOwn();
  }
  function put(v) {
    if (P.phase !== "ask") return;
    P.answer = v;
    sound("on");
    haptic("on");
    render();
    box.redraw(true);
  }
  go.addEventListener("click", () => (P.phase === "run" ? skip() : check()));

  // ---- a question of the teacher's, on the scene as it is
  let open = false,
    chosen = 0,
    typed = "";
  function renderOwn() {
    const asks = host.scene().asks || [];
    own.innerHTML = "";
    own.hidden = !asks.length;
    if (!asks.length) return;
    const more = el("button", "more", `<span class="mt">${t("pr.own")}</span><span class="ms"></span>${icon('<path d="M5 9l7 7 7-7"/>')}`),
      inside = el("div", "qmake");
    more.setAttribute("aria-expanded", String(open));
    inside.hidden = !open;
    more.addEventListener("click", () => {
      open = !open;
      renderOwn();
    });
    chosen = Math.min(chosen, asks.length - 1);
    const c = el("div", "ctl", `<label>${t("pr.ask")}</label>`),
      lab = el("label", "sel"),
      sel = document.createElement("select");
    sel.setAttribute("aria-label", t("pr.ask"));
    asks.forEach((a, i) => sel.append(new Option(t(a.text), String(i), false, i === chosen)));
    sel.addEventListener("change", () => (chosen = Number(sel.value)));
    lab.append(sel);
    c.append(lab);
    const w = el("label", "qwords", `<span>${t("pr.words")}</span>`),
      inp = Object.assign(document.createElement("input"), { type: "text", maxLength: 160, value: typed });
    inp.addEventListener("input", () => (typed = inp.value));
    w.append(inp);
    const row = el("div", "qrow"),
      make = el("button", "btn", `${icon("target")}<span>${t("pr.make")}</span>`),
      link = el("button", "btn", `${icon("link")}<span>${t("pr.link")}</span>`),
      qr = el("button", "btn", `${icon("qr")}<span>${t("pr.qr")}</span>`);
    const url = () => host.link(`${host.scene().id}.${asks[chosen].id}${typed.trim() ? `.${typed.trim()}` : ""}`, P.mine);
    make.addEventListener("click", () => {
      setCustom(`${host.scene().id}.${asks[chosen].id}${typed.trim() ? `.${typed.trim()}` : ""}`);
      ask(0);
      root.scrollTop = 0;
    });
    link.addEventListener("click", () => navigator.clipboard?.writeText(url()).then(() => toast(t("pr.copied"), { at: root }), () => {}));
    qr.addEventListener("click", () => showQR(url()));
    row.append(make, link, qr);
    inside.append(el("p", "note", t("pr.ownNote")), c, w, row);
    own.append(more, inside);
  }
  /** "scene.ask.words" from a link; "" puts the lab's own questions back. */
  function setCustom(s) {
    const [scene, id, ...w] = String(s || "").split(".");
    const a = host.sceneBy(scene)?.asks?.find((x) => x.id === id);
    P.custom = a ? { ...a, id: "own", scene, set: P.on ? P.mine : host.snap(scene), words: w.join("."), why: a.why || null, own: s } : null;
    return P.custom;
  }

  // ---- the answer on the scene
  const wayPoint = (g) => {
    const { q, answer: a } = P,
      [x, y] = q.at(box.S),
      [ux, uy] = q.dir || [1, 0],
      k = (a ?? 0) * 84;
    return { px: g.X(x) + ux * k, py: g.Y(y) - uy * k, x, y, ux, uy };
  };
  const markPoint = (g) => {
    const [[x0, y0], [x1, y1]] = P.q.line(box.S),
      { u } = P.answer;
    return { px: g.X(x0 + (x1 - x0) * u), py: g.Y(y0 + (y1 - y0) * u) };
  };
  function handles(g) {
    if (P.phase !== "ask" || !g) return null;
    const { kind } = P.q;
    if (kind === "way") return [{ id: "answer", ...wayPoint(g), x: undefined, y: undefined, r: 18 }];
    if (kind === "arrow") {
      const [x, y] = P.q.at(box.S);
      return [{ id: "answer", px: g.X(x) + P.answer[0] * 90, py: g.Y(y) - P.answer[1] * 90, r: 18 }];
    }
    if (kind === "mark") return [{ id: "answer", ...markPoint(g), r: 20 }];
    return null;
  }
  function move(x, y, g) {
    const { q } = P,
      px = g.X(x),
      py = g.Y(y),
      was = JSON.stringify(P.answer);
    if (q.kind === "way") {
      const w = wayPoint(g),
        s = (px - g.X(w.x)) * w.ux - (py - g.Y(w.y)) * w.uy;
      P.answer = Math.abs(s) < 28 ? 0 : Math.sign(s);
    } else if (q.kind === "arrow") {
      const [ax, ay] = q.at(box.S),
        d = [(px - g.X(ax)) / 90, -(py - g.Y(ay)) / 90],
        n = Math.hypot(...d);
      P.answer = n < 0.22 ? [0, 0] : n > 1 ? d.map((v) => v / n) : d;
    } else if (q.kind === "mark") {
      const [[x0, y0], [x1, y1]] = q.line(box.S),
        [a, b, c, e] = [g.X(x0), g.Y(y0), g.X(x1), g.Y(y1)],
        l2 = (c - a) ** 2 + (e - b) ** 2;
      P.answer = { u: Math.min(1, Math.max(0, ((px - a) * (c - a) + (py - b) * (e - b)) / l2)), moved: true };
      q.put?.(box.S, P.answer); // what the mark stands for moves with it
    }
    if (q.kind !== "arrow" && was !== JSON.stringify(P.answer)) render();
  }
  function draw(g, box) {
    if (!P.on) return;
    const { q, phase, answer: a } = P,
      S = box.S,
      asked = phase === "ask",
      { ctx, C } = g;
    if (q.kind === "way" || q.kind === "arrow") {
      const [x, y] = q.at(S),
        X = g.X(x),
        Y = g.Y(y),
        [ux, uy] = q.dir || [1, 0],
        d = q.kind === "way" ? [(a ?? 0) * 84 * ux, -(a ?? 0) * 84 * uy] : [a[0] * 90, -a[1] * 90],
        none = Math.hypot(...d) < 3;
      ctx.save();
      // the answer: a dashed arrow with a knob to hold, or a ring when there is no force
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      if (none) {
        ctx.beginPath();
        ctx.arc(X, Y, asked ? 15 : 12, 0, 7);
        ctx.stroke();
      }
      ctx.restore();
      g.vec(x, y, d[0], -d[1], { k: 1, color: "ink", width: 6, head: 18 });
      g.vec(x, y, d[0], -d[1], { k: 1, color: q.color || "accent", width: 3, head: 14, alpha: asked ? 1 : 0.55 });
      if (asked) {
        const [hx, hy] = [X + d[0], Y + d[1]];
        ctx.beginPath();
        ctx.arc(hx, hy, box.hot === "answer" ? 12 : 10, 0, 7);
        ctx.fillStyle = C.tile2;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = C.ink;
        ctx.stroke();
        ctx.fillStyle = "#111";
        ctx.font = '700 13px "Space Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(P.answer === null ? "?" : "", hx, hy + 5);
      }
    } else if (q.kind === "mark") {
      const line = q.line(S),
        flag = (u, color, word) => {
          const X = g.X(line[0][0] + (line[1][0] - line[0][0]) * u),
            Y = g.Y(line[0][1] + (line[1][1] - line[0][1]) * u);
          ctx.save();
          ctx.lineWidth = 2;
          ctx.strokeStyle = C.ink;
          ctx.beginPath();
          ctx.moveTo(X, Y);
          ctx.lineTo(X, Y - 46);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(X, Y - 46);
          ctx.lineTo(X + 26, Y - 37);
          ctx.lineTo(X, Y - 28);
          ctx.closePath();
          ctx.fillStyle = g.color(color);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(X, Y, asked ? 9 : 5, 0, 7);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          if (word) g.text(word, 0, 0, { dx: X - g.X(0), dy: Y - g.Y(0) - 52, align: "center", size: 12 });
        };
      if (asked) g.line(line, { color: "muted", width: 3, dash: [2, 5] });
      if (P.phase === "done") flag(P.real, "accent", t("pr.real"));
      flag(a.u, "tile2", asked ? (q.say ? q.say(a.u, S) : "") : t("pr.yours"));
    }
  }

  // ---- the sketch
  const sketchPts = () => {
    const r = P.q.range(box.S);
    return P.answer.map((v, i) => (v == null ? null : [(i / SKETCH_BINS) * r.x1, v])).filter(Boolean);
  };
  let pen = null;
  const chart = {
    range() {
      if (!P.on || P.q.kind !== "sketch") return null;
      const r = P.q.range(box.S);
      return { x0: 0, ...r, labelX: "t (s)", labelY: P.q.label };
    },
    draw(f) {
      const { q, phase, answer } = P;
      if (f.y0 < 0 && f.y1 > 0) f.line([[f.x0, 0], [f.x1, 0]], { width: 1.2 });
      if (phase !== "ask") f.line(host.trace(q.key), { color: q.color, width: 3 });
      if (answer.some((v) => v != null)) f.line(Array.from({ length: SKETCH_BINS + 1 }, (_, i) => (answer[i] == null ? null : [(i / SKETCH_BINS) * f.x1, answer[i]])), { color: phase === "ask" ? "ink" : "muted", width: 3, dash: phase === "ask" ? [] : [6, 4] });
      else if (phase === "ask") {
        const v = q.from?.(box.S);
        if (v != null) f.dot(0, v, { r: 7, fill: "tile2" });
      }
    },
    pick(x, y, _, phase, f) {
      if (P.phase !== "ask" || P.q.kind !== "sketch") return;
      const p = [(x / f.x1) * SKETCH_BINS, Math.min(f.y1, Math.max(f.y0, y))];
      if (phase === "start") pen = null;
      // the first stroke starts where the curve is known to start
      if (!pen && !P.answer.length && P.q.from) pen = [0, P.q.from(box.S)];
      strokeInto(P.answer, pen || p, p);
      pen = p;
      go.classList.toggle("na", !ready());
    },
  };
  sk.style.touchAction = "none";

  return { P, ask, check, tick, leave, render, handles, move, draw, chart, setCustom, list, firstOpen: () => Math.max(0, list().findIndex((q) => !done()[key(q)])) };
}
