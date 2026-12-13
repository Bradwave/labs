// Condition Lab XR · viz2d.js
// Grafici 2D su Canvas condivisi tra la pagina desktop e la finestra flottante XR:
// eikosogramma condizionato, albero delle frequenze naturali di Gigerenzer e pannello metriche.

const font = (px, w = 700) => `${w} ${px}px "Space Mono", monospace`;

export function fmtPct(v, fmtNum, digits = 1) {
  return fmtNum(v * 100, digits) + "%";
}

/**
 * Calcola il badge di stato matematico e la sua severità ("good" | "alert" | "neutral").
 */
export function statusInfo(model, t) {
  if (model.simpson && model.simpson.isSimpson) {
    const key = model.simpson.directionC > 0 ? "badge.simpson" : "badge.simpsonRev";
    return { text: t(key), kind: "alert" };
  }
  if (model.isPairwiseNotMutual) {
    return { text: t("badge.bernstein"), kind: "alert" };
  }
  if (model.isDisjoint) {
    return { text: t("badge.disjoint"), kind: "alert" };
  }
  if (model.isIndependent) {
    return { text: t("badge.indep"), kind: "good" };
  }
  return {
    text: t(model.stepHeight >= 0 ? "badge.posDep" : "badge.negDep"),
    kind: "neutral",
  };
}

/**
 * Disegna l'eikosogramma 2D nel rettangolo (x, y, w, h).
 * Rispetta condMode, morphT e la modalità Prevedi/Svela.
 */
export function drawEikosogram(c, x, y, w, h, model, state, C, { fmtNum, t, scale = 1 }) {
  c.save();
  c.fillStyle = C.card;
  c.fillRect(x, y, w, h);

  const padL = Math.round(28 * scale);
  const padR = Math.round(14 * scale);
  const padT = Math.round(14 * scale);
  const padB = Math.round(26 * scale);
  const gx = x + padL;
  const gy = y + padT;
  const gw = Math.max(20, w - padL - padR);
  const gh = Math.max(20, h - padT - padB);

  const cond = state.condMode;
  const mt = cond === "omega" ? 0 : state.morphT;
  const hideAns = state.predict && !state.revealed;

  // Seleziona i parametri effettivi dello strato se si è in | C o | ¬C
  let pA = model.pA;
  let hA = model.pB_given_A;
  let hnA = model.pB_given_nA;
  let pA_B = model.pA_given_B;
  if (model.mode === "3d" && cond === "givenC" && mt > 0.5) {
    pA = model.pA_C;
    hA = model.pB_given_A_C;
    hnA = model.pB_given_nA_C;
    const num = pA * hA;
    const den = num + (1 - pA) * hnA;
    pA_B = den > 1e-9 ? num / den : 0;
  } else if (model.mode === "3d" && cond === "givenNC" && mt > 0.5) {
    pA = model.pA_nC;
    hA = model.pB_given_A_nC;
    hnA = model.pB_given_nA_nC;
    const num = pA * hA;
    const den = num + (1 - pA) * hnA;
    pA_B = den > 1e-9 ? num / den : 0;
  }

  // Calcola i 4 rettangoli 2D interpolati con morphT
  const lerp = (a, b, k) => a + (b - a) * k;
  const cells = [
    { key: "AB", col: C.cAB, x0: 0, x1: pA, y0: 0, y1: hA, tx0: 0, tx1: pA, ty0: 0, ty1: hA, keep: true },
    { key: "AnB", col: C.cAnB, x0: 0, x1: pA, y0: hA, y1: 1, tx0: 0, tx1: pA, ty0: hA, ty1: 1, keep: true },
    { key: "nAB", col: C.cnAB, x0: pA, x1: 1, y0: 0, y1: hnA, tx0: pA, tx1: 1, ty0: 0, ty1: hnA, keep: true },
    { key: "nAnB", col: C.cnAnB, x0: pA, x1: 1, y0: hnA, y1: 1, tx0: pA, tx1: 1, ty0: hnA, ty1: 1, keep: true },
  ];
  if (cond === "givenA") {
    cells[0].tx0 = 0; cells[0].tx1 = 1; cells[0].ty0 = 0; cells[0].ty1 = hA;
    cells[1].tx0 = 0; cells[1].tx1 = 1; cells[1].ty0 = hA; cells[1].ty1 = 1;
    cells[2].tx0 = 1; cells[2].tx1 = 1; cells[2].keep = false;
    cells[3].tx0 = 1; cells[3].tx1 = 1; cells[3].keep = false;
  } else if (cond === "givenB") {
    cells[0].tx0 = 0; cells[0].tx1 = pA_B; cells[0].ty0 = 0; cells[0].ty1 = 1;
    cells[2].tx0 = pA_B; cells[2].tx1 = 1; cells[2].ty0 = 0; cells[2].ty1 = 1;
    cells[1].ty0 = 1; cells[1].ty1 = 1; cells[1].keep = false;
    cells[3].ty0 = 1; cells[3].ty1 = 1; cells[3].keep = false;
  }

  for (const r of cells) {
    const x0 = lerp(r.x0, r.tx0, mt);
    const x1 = lerp(r.x1, r.tx1, mt);
    const y0 = lerp(r.y0, r.ty0, mt);
    const y1 = lerp(r.y1, r.ty1, mt);
    const rw = (x1 - x0) * gw;
    const rh = (y1 - y0) * gh;
    if (rw < 0.5 || rh < 0.5) continue;
    const alpha = r.keep ? 1 : 1 - mt;
    if (alpha <= 0.02) continue;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = r.col;
    const rx = gx + x0 * gw;
    const ry = gy + (1 - y1) * gh;
    c.fillRect(rx, ry, rw, rh);
    c.strokeStyle = C.ink;
    c.lineWidth = Math.max(1.2, 1.5 * scale);
    c.strokeRect(rx, ry, rw, rh);
    c.restore();
  }

  // Cornice esterna del quadrato unitario
  c.strokeStyle = C.ink;
  c.lineWidth = Math.max(1.5, 2 * scale);
  c.strokeRect(gx, gy, gw, gh);

  // Linea orizzontale tratteggiata di P(B) in modalità Ω (mostra subito l'indipendenza!)
  if (cond === "omega" || mt < 0.15) {
    const pyB = gy + (1 - model.pB) * gh;
    c.save();
    c.strokeStyle = C.ink;
    c.lineWidth = Math.max(1.2, 1.6 * scale);
    c.setLineDash([4 * scale, 4 * scale]);
    c.beginPath();
    c.moveTo(gx, pyB);
    c.lineTo(gx + gw, pyB);
    c.stroke();
    c.restore();
  }

  // Etichette assi A / ¬A e B / ¬B
  c.fillStyle = C.ink;
  c.font = font(Math.round(11 * scale));
  c.textAlign = "center";
  c.textBaseline = "top";
  const splitX = cond === "givenB" ? lerp(pA, pA_B, mt) : cond === "givenA" ? lerp(pA, 1, mt) : pA;
  if (splitX > 0.08) c.fillText("A", gx + (splitX * gw) / 2, gy + gh + 5 * scale);
  if (1 - splitX > 0.08) c.fillText("¬A", gx + (splitX + (1 - splitX) / 2) * gw, gy + gh + 5 * scale);

  c.textAlign = "right";
  c.textBaseline = "middle";
  c.fillText("B", gx - 6 * scale, gy + gh * 0.78);
  c.fillText("¬B", gx - 6 * scale, gy + gh * 0.22);

  // Etichetta Bayes P(A|B) o bollino "?" in modalità Prevedi
  const postLabel = hideAns ? `P(A|B) = ${t("c.hiddenVal")}` : `P(A|B) = ${fmtPct(pA_B, fmtNum, 1)}`;
  const bw = Math.min(gw - 8 * scale, Math.round(122 * scale));
  const bh = Math.round(22 * scale);
  const bx = gx + gw - bw - 4 * scale;
  const by = gy + 4 * scale;
  c.fillStyle = hideAns ? C.tile2 : C.card;
  c.fillRect(bx, by, bw, bh);
  c.strokeStyle = C.ink;
  c.lineWidth = Math.max(1.2, 1.5 * scale);
  c.strokeRect(bx, by, bw, bh);
  c.fillStyle = hideAns ? "#171202" : C.ink;
  c.font = font(Math.round(11 * scale));
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(postLabel, bx + bw / 2, by + bh / 2 + 0.5, bw - 8 * scale);

  c.restore();
}

/**
 * Disegna l'albero delle frequenze naturali di Gigerenzer (su 1000 casi) nel rettangolo (x, y, w, h).
 */
export function drawFreqTree(c, x, y, w, h, model, freq, state, C, { fmtNum, t, scale = 1 }) {
  c.save();
  c.fillStyle = C.card;
  c.fillRect(x, y, w, h);

  const hideAns = state.predict && !state.revealed;
  const pad = Math.round(10 * scale);
  const lw = Math.max(1.2, 1.8 * scale);
  const fSmall = font(Math.round(10.5 * scale));
  const fMed = font(Math.round(11.5 * scale));

  // Tre livelli da sinistra a destra: 1000 → (A, ¬A) → 4 foglie + riquadro Bayes a destra
  const x0 = x + pad;
  const boxW0 = Math.round(w * 0.16);
  const boxW1 = Math.round(w * 0.22);
  const boxW2 = Math.round(w * 0.27);
  const x1 = x0 + boxW0 + Math.round(w * 0.05);
  const x2 = x1 + boxW1 + Math.round(w * 0.05);
  const x3 = x2 + boxW2 + Math.round(w * 0.03);
  const boxW3 = Math.max(40, x + w - pad - x3);

  const midY = y + h / 2;
  const h0 = Math.round(28 * scale);
  const h1 = Math.round(28 * scale);
  const h2 = Math.max(18, Math.floor((h - pad * 2 - 9 * scale) / 4));

  const y1A = y + h * 0.27;
  const y1nA = y + h * 0.73;
  const leafYs = [0, 1, 2, 3].map((i) => y + pad + i * (h2 + 3 * scale) + h2 / 2);

  // Rami di collegamento
  c.strokeStyle = C.ink;
  c.lineWidth = lw;
  const conn = (ax, ay, bx, by) => {
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo((ax + bx) / 2, ay);
    c.lineTo((ax + bx) / 2, by);
    c.lineTo(bx, by);
    c.stroke();
  };
  conn(x0 + boxW0, midY, x1, y1A);
  conn(x0 + boxW0, midY, x1, y1nA);
  conn(x1 + boxW1, y1A, x2, leafYs[0]);
  conn(x1 + boxW1, y1A, x2, leafYs[1]);
  conn(x1 + boxW1, y1nA, x2, leafYs[2]);
  conn(x1 + boxW1, y1nA, x2, leafYs[3]);

  const drawBox = (bx, cy, bw, bh, fill, fg, text, f = fSmall) => {
    const by = cy - bh / 2;
    c.fillStyle = fill;
    c.fillRect(bx, by, bw, bh);
    c.strokeStyle = C.ink;
    c.lineWidth = lw;
    c.strokeRect(bx, by, bw, bh);
    c.fillStyle = fg;
    c.font = f;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, bx + bw / 2, cy + 0.5, bw - 6 * scale);
  };

  drawBox(x0, midY, boxW0, h0, C.ink, C.card, String(freq.total), fMed);
  drawBox(x1, y1A, boxW1, h1, C.card, C.ink, `A: ${freq.nA}`, fSmall);
  drawBox(x1, y1nA, boxW1, h1, C.card, C.ink, `¬A: ${freq.n_nA}`, fSmall);

  const leaves = [
    { txt: `A∩B: ${hideAns ? "?" : freq.nAB}`, fill: C.cAB, fg: C.onAB },
    { txt: `A∩¬B: ${hideAns ? "?" : freq.nAnB}`, fill: C.cAnB, fg: C.onAnB },
    { txt: `¬A∩B: ${hideAns ? "?" : freq.nnAB}`, fill: C.cnAB, fg: C.onnAB },
    { txt: `¬A∩¬B: ${hideAns ? "?" : freq.nnAnB}`, fill: C.cnAnB, fg: C.onnAnB },
  ];
  leaves.forEach((lf, i) => drawBox(x2, leafYs[i], boxW2, h2, lf.fill, lf.fg, lf.txt));

  // Riquadro Bayes in frequenze naturali sulla destra
  const bx = x3;
  const by = y + pad;
  const bh = h - 2 * pad;
  c.fillStyle = hideAns ? C.tile2 : C.card;
  c.fillRect(bx, by, boxW3, bh);
  c.strokeStyle = C.ink;
  c.lineWidth = lw;
  c.strokeRect(bx, by, boxW3, bh);

  c.fillStyle = hideAns ? "#171202" : C.ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = font(Math.round(10 * scale));
  c.fillText("P(A | B)", bx + boxW3 / 2, by + bh * 0.22, boxW3 - 6 * scale);

  c.font = font(Math.round(13.5 * scale));
  const frac = hideAns ? `? / ${freq.bayesDen}` : `${freq.bayesNum} / ${freq.bayesDen}`;
  c.fillText(frac, bx + boxW3 / 2, by + bh * 0.52, boxW3 - 6 * scale);

  c.font = font(Math.round(11 * scale));
  c.fillStyle = hideAns ? "#171202" : C.accent;
  const pct = hideAns ? t("c.hiddenVal") : fmtPct(model.pA_given_B, fmtNum, 1);
  c.fillText(pct, bx + boxW3 / 2, by + bh * 0.8, boxW3 - 6 * scale);

  c.restore();
}

/**
 * Disegna il pannello metriche + badge stato nella finestra XR (scheda Condiziona).
 */
export function drawMetricsXR(c, x, y, w, h, model, state, C, { fmtNum, t }) {
  c.save();
  c.fillStyle = C.card;
  c.fillRect(x, y, w, h);
  c.strokeStyle = C.ink;
  c.lineWidth = 3;
  c.strokeRect(x, y, w, h);

  const hideAns = state.predict && !state.revealed;
  const st = statusInfo(model, t);

  // Badge in alto
  const bh = 44;
  c.fillStyle = st.kind === "alert" ? C.tile2 : st.kind === "good" ? C.accent : C.card;
  c.fillRect(x + 12, y + 10, w - 24, bh);
  c.strokeStyle = C.ink;
  c.lineWidth = 3;
  c.strokeRect(x + 12, y + 10, w - 24, bh);
  c.fillStyle = st.kind === "alert" ? "#171202" : st.kind === "good" ? C.onaccent : C.ink;
  c.font = font(19);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(st.text, x + w / 2, y + 10 + bh / 2 + 1, w - 40);

  // Valori chiave: P(A|B), P(B|A), P(B|¬A), Δ
  const rows = [
    ["P(A | B)", hideAns ? "?" : fmtPct(model.pA_given_B, fmtNum, 1), true],
    ["P(B | A)", fmtPct(model.pB_given_A, fmtNum, 1), false],
    ["P(B | ¬A)", fmtPct(model.pB_given_nA, fmtNum, 1), false],
    ["Δ", (model.stepHeight >= 0 ? "+" : "−") + fmtPct(Math.abs(model.stepHeight), fmtNum, 1), false],
  ];
  const cellW = (w - 36) / 2;
  const cellH = 48;
  rows.forEach(([lbl, val, hi], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const rx = x + 12 + col * (cellW + 12);
    const ry = y + 64 + row * (cellH + 10);
    c.fillStyle = hi && hideAns ? C.tile2 : C.card;
    c.fillRect(rx, ry, cellW, cellH);
    c.strokeStyle = hi ? C.accent : C.ink;
    c.lineWidth = hi ? 4 : 2.5;
    c.strokeRect(rx, ry, cellW, cellH);
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillStyle = hi && hideAns ? "#171202" : C.muted;
    c.font = font(17);
    c.fillText(lbl, rx + 10, ry + cellH / 2 + 1, cellW * 0.55);
    c.textAlign = "right";
    c.fillStyle = hi && hideAns ? "#171202" : hi ? C.accent : C.ink;
    c.font = font(21);
    c.fillText(val, rx + cellW - 10, ry + cellH / 2 + 1, cellW * 0.45);
  });

  c.restore();
}
