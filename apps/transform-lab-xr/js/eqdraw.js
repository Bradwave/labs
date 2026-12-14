// Transform Lab XR · eqdraw.js
// Disegna le equazioni (i modelli a nodi di transform.js) su un canvas 2D: frazioni sovrapposte, parentesi, valori
// assoluti, radici, potenze, e i parametri come gettoni colorati da afferrare. Restituisce i rettangoli dei gettoni
// (in pixel del canvas) per trascinarli. Lo stesso disegno serve la lavagna nella scena, il pannello e la finestra XR.
import { paramText, KIND, IDENTITY } from "./transform.js";

const FONT = (px, italic) => `${italic ? "italic " : ""}700 ${px}px "Space Mono", monospace`;

// un colore #rrggbb con trasparenza
export function alpha(hex, a) {
  const h = String(hex || "#000000").replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// o: { size, fmt, colors: { ink, muted, card, tr, dl }, sel, hover }
// restituisce una scatola { w, a, d, draw(x, y) } (a, d: sopra e sotto la linea di base); draw riempie hits
function build(ctx, nd, P, o, size, hits) {
  const C = o.colors;
  const lw = Math.max(1.5, size * 0.065);
  if (Array.isArray(nd)) {
    const parts = nd.map((x) => build(ctx, x, P, o, size, hits));
    return {
      w: parts.reduce((s, b) => s + b.w, 0),
      a: Math.max(0, ...parts.map((b) => b.a)),
      d: Math.max(0, ...parts.map((b) => b.d)),
      draw(x, y) {
        for (const b of parts) {
          b.draw(x, y);
          x += b.w;
        }
      },
    };
  }
  if (nd.v !== undefined || nd.t !== undefined) {
    const italic = nd.v !== undefined;
    const s = italic ? nd.v : nd.t;
    ctx.font = FONT(size, italic);
    const w = ctx.measureText(s).width;
    return {
      w,
      a: size * 0.78,
      d: size * 0.24,
      draw(x, y) {
        ctx.font = FONT(size, italic);
        ctx.fillStyle = C.ink;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(s, x, y);
      },
    };
  }
  if (nd.p) {
    // gettone: l'operatore e il numero insieme ("− 2" diventa "+ 3" quando h cambia segno)
    const raw = paramText(nd.m, P[nd.p], o.fmt);
    const lead = raw.startsWith(" ") ? size * 0.32 : 0;
    const s = raw.trim();
    ctx.font = FONT(size, false);
    const tw = ctx.measureText(s).width;
    const pad = size * 0.2;
    const kc = C[KIND[nd.p]];
    const idle = Math.abs(P[nd.p] - IDENTITY[nd.p]) < 1e-9; // al valore neutro: niente effetto
    return {
      w: lead + tw + 2 * pad + (raw.endsWith(" ") ? size * 0.32 : 0),
      a: size * 0.86,
      d: size * 0.34,
      draw(x, y) {
        const bx = x + lead,
          by = y - size * 0.86,
          bw = tw + 2 * pad,
          bh = size * 1.2;
        const on = o.sel === nd.p,
          hot = o.hover === nd.p || (o.hot && o.hot.includes(nd.p));
        ctx.fillStyle = on ? kc : alpha(kc, idle ? 0.08 : 0.16);
        ctx.fillRect(bx, by, bw, bh);
        ctx.lineWidth = hot || on ? lw * 1.7 : lw;
        ctx.strokeStyle = kc;
        ctx.setLineDash(idle && !on ? [size * 0.14, size * 0.1] : []);
        ctx.strokeRect(bx + ctx.lineWidth / 2, by + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth);
        ctx.setLineDash([]);
        ctx.font = FONT(size, false);
        ctx.fillStyle = on ? C.card : idle ? C.muted : C.ink;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(s, bx + pad, y);
        hits.push({ p: nd.p, x: bx, y: by, w: bw, h: bh });
      },
    };
  }
  if (nd.frac) {
    const cs = size * 0.86;
    const num = build(ctx, nd.frac[0], P, o, cs, hits);
    const den = build(ctx, nd.frac[1], P, o, cs, hits);
    const axis = size * 0.3,
      gap = size * 0.14,
      side = size * 0.14;
    const w = Math.max(num.w, den.w) + 2 * side;
    return {
      w,
      a: axis + gap + num.d + num.a,
      d: den.a + den.d + gap - axis,
      draw(x, y) {
        const yb = y - axis;
        num.draw(x + (w - num.w) / 2, yb - gap - num.d);
        den.draw(x + (w - den.w) / 2, yb + gap + den.a);
        ctx.fillStyle = C.ink;
        ctx.fillRect(x + side * 0.4, yb - lw / 2, w - side * 0.8, lw);
      },
    };
  }
  if (nd.paren || nd.abs) {
    const inner = build(ctx, nd.paren || nd.abs, P, o, size, hits);
    const pw = nd.paren ? size * 0.36 : size * 0.26;
    const pad = size * 0.06;
    return {
      w: inner.w + 2 * pw,
      a: inner.a + pad,
      d: inner.d + pad,
      draw(x, y) {
        inner.draw(x + pw, y);
        const top = y - inner.a - pad,
          bot = y + inner.d + pad;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.beginPath();
        if (nd.paren) {
          const k = pw * 0.75;
          ctx.moveTo(x + pw * 0.8, top);
          ctx.quadraticCurveTo(x + pw * 0.8 - k, (top + bot) / 2, x + pw * 0.8, bot);
          const xr = x + pw + inner.w + pw * 0.2;
          ctx.moveTo(xr, top);
          ctx.quadraticCurveTo(xr + k, (top + bot) / 2, xr, bot);
        } else {
          ctx.moveTo(x + pw * 0.5, top);
          ctx.lineTo(x + pw * 0.5, bot);
          ctx.moveTo(x + pw * 1.5 + inner.w, top);
          ctx.lineTo(x + pw * 1.5 + inner.w, bot);
        }
        ctx.stroke();
      },
    };
  }
  if (nd.sqrt) {
    const inner = build(ctx, nd.sqrt, P, o, size, hits);
    const rw = size * 0.55,
      pad = size * 0.1;
    return {
      w: rw + inner.w + size * 0.1,
      a: inner.a + pad + lw,
      d: inner.d,
      draw(x, y) {
        inner.draw(x + rw, y);
        const top = y - inner.a - pad;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(x + size * 0.05, y - size * 0.25);
        ctx.lineTo(x + size * 0.2, y - size * 0.32);
        ctx.lineTo(x + size * 0.34, y + inner.d);
        ctx.lineTo(x + rw - size * 0.05, top);
        ctx.lineTo(x + rw + inner.w + size * 0.05, top);
        ctx.stroke();
      },
    };
  }
  if (nd.pow) {
    const base = build(ctx, nd.pow[0], P, o, size, hits);
    const es = size * 0.62;
    const ex = build(ctx, nd.pow[1], P, o, es, hits);
    const shift = Math.max(size * 0.42, base.a - size * 0.32) + ex.d;
    return {
      w: base.w + ex.w + size * 0.04,
      a: Math.max(base.a, shift + ex.a),
      d: base.d,
      draw(x, y) {
        base.draw(x, y);
        ex.draw(x + base.w + size * 0.04, y - shift);
      },
    };
  }
  return { w: 0, a: 0, d: 0, draw() {} };
}

// Disegna le righe { label, nodes } nel rettangolo (x0, y0, W, H), alla misura più grande che ci sta (al più o.size).
// Restituisce i gettoni [{ p, x, y, w, h }] in pixel del canvas.
export function drawEquations(ctx, box, lines, P, o) {
  // o.cols: le righe affiancate in colonne (una finestra larga e bassa), tutte alla stessa misura
  if (o.cols && lines.length > 1) {
    const n = lines.length, cw = box.w / n;
    const col = (i) => ({ x: box.x + i * cw, y: box.y, w: cw, h: box.h });
    const size = Math.min(...lines.map((L, i) => fitSize(ctx, col(i), [L], P, o)));
    return lines.flatMap((L, i) => drawEquations(ctx, col(i), [L], P, { ...o, cols: false, size }));
  }
  const { x: x0, y: y0, w: W, h: H } = box;
  const pad = o.pad ?? 12;
  const measure = (size) => {
    const scratch = [];
    const boxes = lines.map((L) => build(ctx, L.nodes, P, o, size, scratch));
    const lab = o.labels === false ? 0 : size * 0.42;
    const gapL = size * 0.16,
      gap = size * 0.5;
    const total = boxes.reduce((s, b) => s + lab + gapL + b.a + b.d, 0) + gap * (boxes.length - 1);
    return { boxes, total, maxW: Math.max(...boxes.map((b) => b.w)), lab, gapL, gap };
  };
  let size = o.size || 40;
  let m = measure(size);
  const fit = Math.min(1, (W - 2 * pad) / m.maxW, (H - 2 * pad) / m.total);
  if (fit < 1) {
    size = Math.max(8, size * fit);
    m = measure(size);
  }
  const hits = [];
  const boxes = lines.map((L) => build(ctx, L.nodes, P, o, size, hits));
  let y = y0 + (H - m.total) / 2;
  lines.forEach((L, i) => {
    const b = boxes[i];
    if (m.lab) {
      ctx.font = FONT(m.lab, false);
      ctx.fillStyle = o.colors.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(L.label, x0 + pad, y);
      y += m.lab + m.gapL;
    }
    const xb = o.align === "left" ? x0 + pad : x0 + (W - b.w) / 2;
    b.draw(xb, y + b.a);
    y += b.a + b.d + m.gap;
  });
  return hits;
}

// la misura più grande a cui le righe stanno nel rettangolo
function fitSize(ctx, box, lines, P, o) {
  const pad = o.pad ?? 12;
  const size = o.size || 40;
  const boxes = lines.map((L) => build(ctx, L.nodes, P, o, size, []));
  const lab = o.labels === false ? 0 : size * 0.42;
  const total = boxes.reduce((s, b) => s + lab + size * 0.16 + b.a + b.d, 0) + size * 0.5 * (boxes.length - 1);
  const maxW = Math.max(...boxes.map((b) => b.w));
  return Math.max(8, size * Math.min(1, (box.w - 2 * pad) / maxW, (box.h - 2 * pad) / total));
}

// il gettone sotto un punto (in pixel del canvas), con un margine
export function hitAt(hits, px, py, margin = 0) {
  let best = null,
    bd = Infinity;
  for (const h of hits) {
    const dx = Math.max(h.x - px, 0, px - (h.x + h.w)),
      dy = Math.max(h.y - py, 0, py - (h.y + h.h));
    const d = Math.hypot(dx, dy);
    if (d <= margin && d < bd) {
      bd = d;
      best = h;
    }
  }
  return best;
}
