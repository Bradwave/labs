/* Detach Lab · tex.js
   Compact zero-dependency TeX → native MathML renderer (replaces 1.2 MB MathJax CDN for 100% offline use). */
'use strict';

(function (global) {
  const SYM = {
    le: '≤', ge: '≥', pm: '±', approx: '≈', times: '×', cdot: '·',
    Longrightarrow: '⟹', Rightarrow: '⇒', rightarrow: '→', to: '→',
    Delta: 'Δ', theta: 'θ', mu: 'μ', pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', omega: 'ω',
    min: 'min', max: 'max',
  };
  const FN = new Set(['min', 'max', 'sin', 'cos', 'tan', 'log', 'ln']);
  const SPACE = { ',': '0.167em', ';': '0.278em', ' ': '0.25em', quad: '1em', qquad: '2em' };

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function tokenize(src) {
    const s = src.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '\\') {
        i++;
        if (i >= s.length) break;
        if (/[a-zA-Z]/.test(s[i])) {
          let w = '';
          while (i < s.length && /[a-zA-Z]/.test(s[i])) w += s[i++];
          out.push({ t: 'cmd', v: w });
        } else {
          out.push({ t: 'cmd', v: s[i++] });
        }
      } else if (ch === '{' || ch === '}' || ch === '^' || ch === '_') {
        out.push({ t: ch, v: ch });
        i++;
      } else if (/[0-9]/.test(ch)) {
        let n = '';
        while (i < s.length) {
          if (/[0-9.]/.test(s[i])) { n += s[i++]; }
          else if (s.slice(i, i + 3) === '{,}') { n += ','; i += 3; }
          else break;
        }
        out.push({ t: 'num', v: n });
      } else if (/[a-zA-Z]/.test(ch)) {
        out.push({ t: 'id', v: ch });
        i++;
      } else if (ch === "'") {
        let p = '';
        while (i < s.length && s[i] === "'") { p += '′'; i++; }
        out.push({ t: 'prime', v: p });
      } else {
        out.push({ t: 'op', v: ch === '-' ? '−' : ch });
        i++;
      }
    }
    return out;
  }

  function parse(toks) {
    let pos = 0;
    const peek = () => toks[pos];
    const next = () => toks[pos++];

    function parseGroup() {
      const t = peek();
      if (!t) return '<mrow></mrow>';
      if (t.t === '{') {
        next();
        const items = [];
        while (peek() && peek().t !== '}') items.push(parseAtom());
        if (peek()?.t === '}') next();
        return items.length === 1 ? items[0] : `<mrow>${items.join('')}</mrow>`;
      }
      return parsePrimary();
    }

    function parseTextArg() {
      const t = peek();
      if (!t || t.t !== '{') return '';
      next();
      let buf = '';
      while (peek() && peek().t !== '}') buf += next().v;
      if (peek()?.t === '}') next();
      return `<mtext>${esc(buf)}</mtext>`;
    }

    function parsePrimary() {
      const t = next();
      if (!t) return '<mrow></mrow>';
      if (t.t === '{') {
        const items = [];
        while (peek() && peek().t !== '}') items.push(parseAtom());
        if (peek()?.t === '}') next();
        return items.length === 1 ? items[0] : `<mrow>${items.join('')}</mrow>`;
      }
      if (t.t === 'num') return `<mn>${esc(t.v)}</mn>`;
      if (t.t === 'id') return `<mi>${esc(t.v)}</mi>`;
      if (t.t === 'op') return `<mo>${esc(t.v)}</mo>`;
      if (t.t === 'prime') return `<mo>${t.v}</mo>`;
      if (t.t === 'cmd') {
        const c = t.v;
        if (c === 'frac' || c === 'tfrac') {
          const num = parseGroup();
          const den = parseGroup();
          return c === 'tfrac'
            ? `<mstyle scriptlevel="1"><mfrac>${num}${den}</mfrac></mstyle>`
            : `<mfrac>${num}${den}</mfrac>`;
        }
        if (c === 'sqrt') return `<msqrt>${parseGroup()}</msqrt>`;
        if (c === 'vec') return `<mover accent="true">${parseGroup()}<mo>→</mo></mover>`;
        if (c === 'text' || c === 'mathrm') return parseTextArg();
        if (c in SPACE) return `<mspace width="${SPACE[c]}"/>`;
        if (FN.has(c)) return `<mi mathvariant="normal">${c}</mi>`;
        if (c in SYM) {
          const ch = SYM[c];
          return /^[α-ωΑ-ΩΔθμ]$/.test(ch) ? `<mi>${ch}</mi>` : `<mo>${esc(ch)}</mo>`;
        }
        return `<mi>${esc(c)}</mi>`;
      }
      return '';
    }

    function parseAtom() {
      let base = parsePrimary();
      let sub = null;
      let sup = null;
      while (peek() && (peek().t === '^' || peek().t === '_' || peek().t === 'prime')) {
        const k = next();
        if (k.t === 'prime') {
          const p = `<mo>${k.v}</mo>`;
          sup = sup ? `<mrow>${sup}${p}</mrow>` : p;
        } else if (k.t === '_') {
          sub = parseGroup();
        } else {
          const g = parseGroup();
          sup = sup ? `<mrow>${sup}${g}</mrow>` : g;
        }
      }
      if (sub && sup) return `<msubsup>${base}${sub}${sup}</msubsup>`;
      if (sub) return `<msub>${base}${sub}</msub>`;
      if (sup) return `<msup>${base}${sup}</msup>`;
      return base;
    }

    const out = [];
    while (pos < toks.length) out.push(parseAtom());
    return out.join('');
  }

  function renderMathML(tex, display) {
    const body = parse(tokenize(tex));
    return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ''}>${body}</math>`;
  }

  function renderTexInHtml(html) {
    // Replace $$...$$ first, then inline $...$
    let out = html.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => renderMathML(tex.trim(), true));
    out = out.replace(/\$([^$<>]+?(?:&lt;[^$<>]*?|&gt;[^$<>]*?)*)\$/g, (_, tex) => renderMathML(tex.trim(), false));
    return out;
  }

  global.DetachTex = { renderMathML, renderTexInHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.DetachTex;
})(typeof window !== 'undefined' ? window : globalThis);
