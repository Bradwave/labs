// Attractor Lab · ui.js
// Side panel, readout, icons and control wiring.
import { t, fmtNum, icon, toast, initTabs, sliders } from '../../kit/kit.js';
import { S, H, MAX_MAPS } from './state.js';
import { PRESETS, linear, mathMatrix, analyze, newMap, equalWeights, areaWeights, normalizeWeights, randomMaps } from './ifs.js';
import { maxLevel } from './engine.js';
import { setTarget, targetBounds } from './challenge.js';
import { zoomToMap, zoomBy, fitView } from './view.js';

export { toast };

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const PI = Math.PI;
const wrapDeg = d => ((((d + 180) % 360) + 360) % 360) - 180;

const APP_ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  dice: '<rect x="4" y="4" width="16" height="16"/><rect class="f" x="8" y="8" width="2.5" height="2.5"/><rect class="f" x="13.5" y="13.5" width="2.5" height="2.5"/><rect class="f" x="13.5" y="8" width="2.5" height="2.5"/><rect class="f" x="8" y="13.5" width="2.5" height="2.5"/>',
  flipH: '<path d="M12 4v16M4 12l5-5v10zM20 12l-5-5v10z"/>',
  flipV: '<path d="M4 12h16M12 4l-5 5h10zM12 20l-5-5h10z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle class="f" cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM4 4l16 16"/>',
  zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20M10.5 7.5v6M7.5 10.5h6"/>',
  equal: '<path d="M5 9h14M5 15h14"/>',
  area: '<rect x="4" y="5" width="16" height="14"/><path d="M4 12h16M12 5v14"/>',
  norm: '<path d="M6 18L18 6"/><circle cx="7.5" cy="7.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>',
};
const ic = name => icon(APP_ICONS[name] || name);

const FIELDS = [
  { k: 'p', labelKey: 'map.p', min: 0, max: 1, step: 0.005, get: m => m.p, set: (m, v) => (m.p = v), fmt: v => fmtNum(v, 3) },
  { k: 'w', labelKey: 'map.w', min: 0.02, max: 1.5, step: 0.005, get: m => m.w, set: (m, v) => (m.w = v), fmt: v => fmtNum(v, 3) },
  { k: 'h', labelKey: 'map.h', min: 0.02, max: 1.5, step: 0.005, get: m => m.h, set: (m, v) => (m.h = v), fmt: v => fmtNum(v, 3) },
  { k: 'rot', labelKey: 'map.rot', min: -180, max: 180, step: 1, get: m => wrapDeg((m.rot * 180) / PI), set: (m, v) => (m.rot = (v * PI) / 180), fmt: v => fmtNum(Math.round(v), 0) + '°' },
  { k: 'x', labelKey: 'map.x', min: -1, max: 2, step: 0.005, get: m => m.x, set: (m, v) => (m.x = v), fmt: v => fmtNum(v, 3) },
  { k: 'y', labelKey: 'map.y', min: -1, max: 2, step: 0.005, get: m => m.y, set: (m, v) => (m.y = v), fmt: v => fmtNum(v, 3) },
];

const fmtN = n => (n >= 1e6 ? fmtNum(n / 1e6, n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? fmtNum(n / 1e3, n >= 1e5 ? 0 : 1) + 'k' : String(n));
const sgn = v => (v < 0 ? '−' : '+') + ' ' + fmtNum(Math.abs(v), 3);
const pointsFromIdx = i => Math.max(1000, Math.round(Math.pow(10, 3 + (3 * i) / 100) / 1000) * 1000);
const idxFromPoints = p => Math.round(((Math.log10(p) - 3) / 3) * 100);
const alphaLabel = a => fmtNum(Math.round(a * 100), 0) + '%';

// ---- maps list ------------------------------------------------------------------------
function bodyHTML() {
  const one = f => `<div class="ctl"><label for="f_${f.k}"><span>${t(f.labelKey)}</span> <b data-out="${f.k}"></b></label><input type="range" id="f_${f.k}" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}"></div>`;
  const [p, w, h, rot, x, y] = FIELDS.map(one);
  return `<div class="mbody">${p}<div class="pair">${w}${h}</div>${rot}<div class="pair">${x}${y}</div>
    <div class="row">
      <button class="lg" type="button" data-act="fx">${ic('flipH')}<span>${t('map.fx')}</span></button>
      <button class="lg" type="button" data-act="fy">${ic('flipV')}<span>${t('map.fy')}</span></button>
      <input type="color" data-color aria-label="${t('map.colorAria')}">
    </div>
    <div class="mx" data-mx></div>
    <div class="row">
      <button class="btn small" type="button" data-act="zoom">${ic('zoomIn')}<span>${t('map.zoom')}</span></button>
      <button class="btn small" type="button" data-act="dup">${ic('copy')}<span>${t('map.dup')}</span></button>
      <button class="btn small" type="button" data-act="del">${ic('trash')}<span>${t('map.del')}</span></button>
    </div></div>`;
}

export function renderMaps() {
  const list = $('#mapList');
  list.innerHTML = '';
  S.maps.forEach((m, i) => {
    const card = document.createElement('div');
    card.className = 'mcard' + (i === S.sel ? ' on' : '');
    card.dataset.i = i;
    card.innerHTML = `<button class="mhead" type="button"><i class="sw" style="background:${m.color}"></i><b>${t('map.title', { i: i + 1 })}</b><span class="share"></span><span class="ok"></span></button>` + (i === S.sel ? bodyHTML() : '');
    list.appendChild(card);
  });
  sliders(list);
  syncMaps(true);
}

export function syncMaps(setValues) {
  const an = analyze(S.maps);
  $$('#mapList .mcard').forEach(card => {
    const i = +card.dataset.i, m = S.maps[i];
    if (!m) return;
    card.querySelector('.share').textContent = an.sumP > 0 ? Math.round((100 * m.p) / an.sumP) + '%' : '–';
    const ok = card.querySelector('.ok'), good = an.per[i].max < 1;
    ok.textContent = good ? '✓' : t('map.expands');
    ok.className = 'ok ' + (good ? 'good' : 'bad');
    card.querySelector('.sw').style.background = m.color;
    if (i !== S.sel) return;
    for (const f of FIELDS) {
      const inp = card.querySelector(`[data-k="${f.k}"]`), v = f.get(m);
      if (setValues) inp.value = v;
      card.querySelector(`[data-out="${f.k}"]`).textContent = f.fmt(v);
    }
    const fxBtn = card.querySelector('[data-act="fx"]');
    const fyBtn = card.querySelector('[data-act="fy"]');
    fxBtn.classList.toggle('on', m.fx);
    fxBtn.setAttribute('aria-pressed', String(m.fx));
    fyBtn.classList.toggle('on', m.fy);
    fyBtn.setAttribute('aria-pressed', String(m.fy));
    const col = card.querySelector('[data-color]');
    if (setValues) col.value = m.color;
    const M = mathMatrix(linear(m));
    card.querySelector('[data-mx]').textContent = `x′ = ${fmtNum(M.A, 3).padStart(7)}·x ${sgn(M.B)}·y ${sgn(M.E)}\ny′ = ${fmtNum(M.C, 3).padStart(7)}·x ${sgn(M.D)}·y ${sgn(M.F)}`;
  });
}

export function analysis() {
  const an = analyze(S.maps), box = $('#analysis');
  const rows = [[t('an.maps'), S.maps.length], [t('an.sumP'), fmtNum(an.sumP, 3)]];
  let dimTxt = t('an.expands');
  if (an.dim !== null) dimTxt = '≈ ' + fmtNum(an.dim, 3) + (an.exact ? '' : t('an.est'));
  rows.push([t('an.dim'), dimTxt]);
  let html = rows.map(([a, b]) => `<div class="stat"><span>${a}</span><b>${b}</b></div>`).join('');
  if (an.expanding.length) {
    const key = an.expanding.length === 1 ? 'an.warnOne' : 'an.warnMany';
    html += `<p class="note ok bad">${t(key, { list: an.expanding.map(i => i + 1).join(', ') })}</p>`;
  } else {
    html += `<p class="note ok good">${t('an.allOk')}</p>`;
  }
  if (an.dim !== null && an.dim > 2.0001) html += `<p class="note">${t('an.overlap')}</p>`;
  else if (an.dim !== null && !an.exact) html += `<p class="note">${t('an.aniso')}</p>`;
  box.innerHTML = html;
}

// ---- canvas readout ---------------------------------------------------------------------
export function readout() {
  const an = analyze(S.maps), r = $('#readout'), o = S.o;
  const rows = [];
  if (o.method === 'levels') rows.push([t('ro.level'), `<b>${Math.min(o.level, maxLevel())}</b>`], [t('ro.copies'), `<b>${fmtN(Math.pow(S.maps.length, Math.min(o.level, maxLevel())))}</b>`]);
  else rows.push([t('ro.points'), `<b>${fmtN(S.total)}</b>`]);
  rows.push([t('ro.maps'), `<b>${S.maps.length}</b>`]);
  if (an.dim !== null) rows.push([t('ro.dim'), `<b>${an.exact ? '' : '≈ '}${fmtNum(an.dim, 2)}</b>`, true]);
  if (S.view.z !== 1) rows.push([t('ro.zoom'), `<b>${S.view.z >= 10 ? fmtNum(Math.round(S.view.z), 0) : fmtNum(S.view.z, 1)}×</b>`]);
  let html = rows.map(([a, b, w]) => `<span${w ? ' class="wide"' : ''}>${a}</span>${w ? b.replace('<b>', '<b class="wide">') : b}`).join('');
  if (an.expanding.length) html += `<span class="full warn">${t('ro.expands', { list: an.expanding.map(i => i + 1).join(', ') })}</span>`;
  else if (S.trace && o.method === 'chaos' && o.rate !== 'max') {
    html += `<span class="full">${t('ro.trace', { burn: S.trace.burning ? t('ro.burnIn') : '', roll: fmtNum(S.trace.roll, 2), m: S.trace.j + 1 })}</span>`;
  }
  r.innerHTML = html;
}

// ---- presets / targets / controls ----------------------------------------------------------
export function renderPresets() {
  const el = $('#presets');
  el.innerHTML = PRESETS.map(p => `<button class="lg${p.key === S.presetKey ? ' on' : ''}" type="button" data-key="${p.key}">${t('pre.' + p.key)}</button>`).join('');
  const p = PRESETS.find(q => q.key === S.presetKey);
  $('#presetNote').textContent = p ? t('pre.' + p.key + '.blurb') : t('preset.custom');
}

export function renderTarget() {
  const el = $('#targets');
  const curKey = S.target ? S.target.key : '';
  el.innerHTML = `<button class="lg${curKey === '' ? ' on' : ''}" type="button" data-key="">${t('target.none')}</button>` +
    PRESETS.map(p => `<button class="lg${p.key === curKey ? ' on' : ''}" type="button" data-key="${p.key}">${t('pre.' + p.key)}</button>`).join('');
  const info = $('#targetInfo'), tgt = S.target;
  if (!tgt) { info.innerHTML = `<p class="note">${t('target.empty')}</p>`; return; }
  const sc = S.score || 0, done = sc >= 90;
  info.innerHTML = `<div class="scoreval">${fmtNum(sc, 0)}%</div>
    <div class="scorebar"><i style="width:${sc}%"></i></div>
    <p class="note">${done ? t('target.done') : t('target.desc', { name: t('pre.' + tgt.key), n: tgt.n })}</p>
    <div class="row">
      <button class="btn small" type="button" data-act="tstart">${ic('dice')}<span>${t('target.start', { n: tgt.n })}</span></button>
      <button class="btn small" type="button" data-act="treveal">${ic('eye')}<span>${t('target.reveal')}</span></button>
      <button class="btn small" type="button" data-act="tghost">${ic(S.ghost ? 'eyeOff' : 'eye')}<span>${t(S.ghost ? 'target.hideGhost' : 'target.showGhost')}</span></button>
    </div>`;
}

export function syncControls() {
  const o = S.o;
  $$('[data-opt]').forEach(b => { b.classList.toggle('on', !!o[b.dataset.opt]); b.setAttribute('aria-pressed', String(!!o[b.dataset.opt])); });
  const setSeg = (id, v) => $$(id + ' button').forEach(b => {
    const on = b.dataset.v === String(v);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  setSeg('#rateSeg', o.rate); setSeg('#methodSeg', o.method); setSeg('#colorSeg', o.color); setSeg('#colorSeg2', o.color === 'blend' ? 'map' : o.color); setSeg('#seedSeg', o.seed);
  const levels = o.method === 'levels';
  $('#chaosBox').hidden = levels; $('#levelBox').hidden = !levels; $('#rateSeg').hidden = levels;
  $('#methodNote').textContent = t(levels ? 'method.levelsNote' : 'method.chaosNote');
  const ml = maxLevel(), lv = Math.min(o.level, ml);
  const lr = $('#lvlR'); lr.max = ml; lr.value = lv;
  $('#lvlL').textContent = t('levels.copies', { lv, n: fmtN(Math.pow(S.maps.length, lv)) });
  $('#ptsR').value = idxFromPoints(o.points); $('#ptsL').textContent = fmtN(o.points);
  $('#alphaR').value = o.alpha; $('#alphaL').textContent = alphaLabel(o.alpha);
  $('#burnR').value = o.burn; $('#burnL').textContent = String(o.burn);
  $('#playIcon').innerHTML = icon(S.playing ? 'pause' : 'play');
  $('#playLbl').textContent = t(S.playing ? 'pause' : 'play');
  $('#playBtn').setAttribute('aria-label', t(S.playing ? 'pause' : 'play'));
  $('#stepLbl').textContent = t(levels ? 'step.level' : 'step');
  const hint = $('#hint');
  hint.textContent = t(o.maps ? 'hint.maps' : 'hint.pan');
  if (S.hintAway) hint.classList.add('away');
}

export function relabel() {
  renderPresets();
  renderMaps();
  renderTarget();
  analysis();
  syncControls();
  readout();
}

export function initUI() {
  // kit icons on static markup
  for (const b of $$('[data-ic]')) b.insertAdjacentHTML('afterbegin', icon(b.dataset.ic));
  $('#zOut').innerHTML = icon('minus');
  $('#zIn').innerHTML = icon('plus');
  $('#zFit').insertAdjacentHTML('afterbegin', icon('fit'));
  $('#addMap').insertAdjacentHTML('afterbegin', ic('plus'));
  $('#randBtn').insertAdjacentHTML('afterbegin', ic('dice'));
  $('#wEqual').insertAdjacentHTML('afterbegin', ic('equal'));
  $('#wArea').insertAdjacentHTML('afterbegin', ic('area'));
  $('#wNorm').insertAdjacentHTML('afterbegin', ic('norm'));
  $('#methodSeg [data-v="chaos"]').insertAdjacentHTML('afterbegin', ic('dice'));

  // tabs via kit
  initTabs(document);

  // map list (delegated)
  const list = $('#mapList');
  list.addEventListener('click', e => {
    const card = e.target.closest('.mcard');
    if (!card) return;
    const i = +card.dataset.i;
    const act = e.target.closest('[data-act]');
    if (!act) { if (e.target.closest('.mhead') && i !== S.sel) { S.sel = i; H.select(); } return; }
    const m = S.maps[i];
    switch (act.dataset.act) {
      case 'fx': m.fx = !m.fx; H.edit(true); break;
      case 'fy': m.fy = !m.fy; H.edit(true); break;
      case 'zoom': zoomToMap(i); break;
      case 'dup':
        if (S.maps.length >= MAX_MAPS) return toast(t('toast.maxMaps', { n: MAX_MAPS }), { kind: 'warn', at: $('#pane-maps') });
        S.maps.splice(i + 1, 0, { ...m, x: m.x + 0.05, y: m.y + 0.05 }); S.sel = i + 1; H.structure(); break;
      case 'del':
        if (S.maps.length < 2) return toast(t('toast.minMaps'), { kind: 'warn', at: $('#pane-maps') });
        S.maps.splice(i, 1); S.sel = Math.min(S.sel, S.maps.length - 1); H.structure(); break;
    }
  });
  list.addEventListener('input', e => {
    const m = S.maps[S.sel];
    if (e.target.matches('[data-k]')) {
      const f = FIELDS.find(q => q.k === e.target.dataset.k);
      f.set(m, +e.target.value); H.edit(false);
    } else if (e.target.matches('[data-color]')) { m.color = e.target.value; H.edit(false); }
  });
  list.addEventListener('change', () => H.commit());

  $('#presets').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b) H.loadPreset(b.dataset.key); });
  $('#targets').addEventListener('click', e => {
    const b = e.target.closest('[data-key]');
    if (!b) return;
    setTarget(b.dataset.key || null); renderTarget(); if (S.target) fitView(targetBounds()); S.ovDirty = true; H.commit();
  });
  $('#targetInfo').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || !S.target) return;
    if (b.dataset.act === 'tghost') { S.ghost = !S.ghost; S.ovDirty = true; renderTarget(); }
    if (b.dataset.act === 'treveal') H.loadPreset(S.target.key);
    if (b.dataset.act === 'tstart') {
      const n = S.target.n;
      S.maps = Array.from({ length: n }, (_, i) => {
        const a = (2 * PI * i) / n;
        return newMap(i, { x: 0.5 + 0.18 * Math.cos(a) - 0.22, y: 0.5 + 0.18 * Math.sin(a) - 0.22, w: 0.44, h: 0.44, p: 1 / n });
      });
      S.sel = 0; H.structure();
    }
  });

  $('#addMap').addEventListener('click', () => {
    if (S.maps.length >= MAX_MAPS) return toast(t('toast.maxMaps', { n: MAX_MAPS }), { kind: 'warn', at: $('#pane-maps') });
    const n = S.maps.length;
    S.maps.push(newMap(n, { x: 0.3, y: 0.3, w: 0.4, h: 0.4, p: 1 / (n + 1) }));
    normalizeWeights(S.maps); S.sel = n; H.structure();
  });
  $('#randBtn').addEventListener('click', () => { S.maps = randomMaps(); equalWeights(S.maps); S.sel = 0; H.structure(); });
  $('#wEqual').addEventListener('click', () => { equalWeights(S.maps); H.edit(true); });
  $('#wArea').addEventListener('click', () => { areaWeights(S.maps); H.edit(true); });
  $('#wNorm').addEventListener('click', () => { normalizeWeights(S.maps); H.edit(true); });

  // options
  $$('[data-opt]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.opt; S.o[k] = !S.o[k]; H.settings(); }));
  const seg = (id, key) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.o[key] = b.dataset.v; H.settings(); });
  seg('#rateSeg', 'rate'); seg('#methodSeg', 'method'); seg('#colorSeg', 'color'); seg('#colorSeg2', 'color'); seg('#seedSeg', 'seed');
  $('#ptsR').addEventListener('input', e => { S.o.points = pointsFromIdx(+e.target.value); syncControls(); H.settings(true); });
  $('#alphaR').addEventListener('input', e => { S.o.alpha = +e.target.value; H.settings(true); });
  $('#burnR').addEventListener('input', e => { S.o.burn = +e.target.value; H.settings(); });
  $('#lvlR').addEventListener('input', e => { S.o.level = +e.target.value; H.settings(true); });

  $('#zIn').addEventListener('click', () => zoomBy(1.6));
  $('#zOut').addEventListener('click', () => zoomBy(1 / 1.6));
  $('#zFit').addEventListener('click', () => fitView());
}
