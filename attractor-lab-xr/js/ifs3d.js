// Attractor Lab XR · ifs3d.js
// Motore matematico puro (UMD, globale IFS3D) per sistemi di funzioni iterate (IFS) in 3D:
// mappe affini 3×4 sul cubo unitario [−0,5, 0,5]³, gioco del caos, operatore di Hutchinson (livelli),
// analisi di contrazione e dimensione di similitudine, preset 3D, serializzazione URL/JSON.
(function (root) {
  "use strict";

  const MAX_MAPS = 24;
  // Tavolozza per le mappe: leggibile sia in tema chiaro sia in tema scuro / XR
  const MAP_PALETTE = [
    "#0B7F70",
    "#E05A2B",
    "#2A62D6",
    "#B8258A",
    "#D49000",
    "#198754",
    "#6E3FE0",
    "#C92A42",
    "#0E88A8",
    "#7A9A01",
  ];

  function newMap(i, o) {
    return Object.assign(
      {
        x: 0,
        y: 0,
        z: 0,
        sx: 0.5,
        sy: 0.5,
        sz: 0.5,
        rx: 0,
        ry: 0,
        rz: 0,
        p: 1,
        fx: false,
        fy: false,
        fz: false,
        color: MAP_PALETTE[i % MAP_PALETTE.length],
      },
      o || {}
    );
  }

  // Matrice affine 3×4: p' = A·p + t, con A = R_y(ry)·R_x(rx)·R_z(rz)·diag(±sx, ±sy, ±sz)
  function affine(m) {
    const cx = Math.cos(m.rx || 0),
      sx_r = Math.sin(m.rx || 0);
    const cy = Math.cos(m.ry || 0),
      sy_r = Math.sin(m.ry || 0);
    const cz = Math.cos(m.rz || 0),
      sz_r = Math.sin(m.rz || 0);

    const kx = m.sx * (m.fx ? -1 : 1);
    const ky = m.sy * (m.fy ? -1 : 1);
    const kz = m.sz * (m.fz ? -1 : 1);

    const r00 = cy * cz + sy_r * sx_r * sz_r;
    const r01 = -cy * sz_r + sy_r * sx_r * cz;
    const r02 = sy_r * cx;
    const r10 = cx * sz_r;
    const r11 = cx * cz;
    const r12 = -sx_r;
    const r20 = -sy_r * cz + cy * sx_r * sz_r;
    const r21 = sy_r * sz_r + cy * sx_r * cz;
    const r22 = cy * cx;

    return {
      m00: r00 * kx,
      m01: r01 * ky,
      m02: r02 * kz,
      tx: m.x || 0,
      m10: r10 * kx,
      m11: r11 * ky,
      m12: r12 * kz,
      ty: m.y || 0,
      m20: r20 * kx,
      m21: r21 * ky,
      m22: r22 * kz,
      tz: m.z || 0,
    };
  }

  // Converte una matrice affine 3×4 in matrice 4×4 column-major (compatibile con THREE.Matrix4.fromArray)
  function toMat4(T) {
    return new Float32Array([
      T.m00,
      T.m10,
      T.m20,
      0,
      T.m01,
      T.m11,
      T.m21,
      0,
      T.m02,
      T.m12,
      T.m22,
      0,
      T.tx,
      T.ty,
      T.tz,
      1,
    ]);
  }

  // Prodotto di due matrici 4×4 column-major: out = A · B
  function mulMat4(A, B) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      const c4 = col * 4;
      const b0 = B[c4],
        b1 = B[c4 + 1],
        b2 = B[c4 + 2],
        b3 = B[c4 + 3];
      out[c4] = A[0] * b0 + A[4] * b1 + A[8] * b2 + A[12] * b3;
      out[c4 + 1] = A[1] * b0 + A[5] * b1 + A[9] * b2 + A[13] * b3;
      out[c4 + 2] = A[2] * b0 + A[6] * b1 + A[10] * b2 + A[14] * b3;
      out[c4 + 3] = A[3] * b0 + A[7] * b1 + A[11] * b2 + A[15] * b3;
    }
    return out;
  }

  function applyAffine(T, x, y, z) {
    return [
      T.m00 * x + T.m01 * y + T.m02 * z + T.tx,
      T.m10 * x + T.m11 * y + T.m12 * z + T.ty,
      T.m20 * x + T.m21 * y + T.m22 * z + T.tz,
    ];
  }

  // Valori singolari della mappa: essendo A = R · diag(kx, ky, kz), coincidono con |sx|, |sy|, |sz|
  function svals(m) {
    const ax = Math.abs(m.sx),
      ay = Math.abs(m.sy),
      az = Math.abs(m.sz);
    const max = Math.max(ax, ay, az);
    const min = Math.min(ax, ay, az);
    const det = m.sx * m.sy * m.sz * (m.fx ? -1 : 1) * (m.fy ? -1 : 1) * (m.fz ? -1 : 1);
    return { max, min, det, r: Math.cbrt(Math.abs(det)) };
  }

  // Analisi del sistema: contrazione per mappa, somma pesi, dimensione di similitudine d (Σ r_i^d = 1)
  function analyze(maps) {
    const per = maps.map((m) => {
      const sv = svals(m);
      return {
        max: sv.max,
        min: sv.min,
        det: sv.det,
        r: sv.r,
        similar: sv.max < 1e-9 || sv.min / sv.max > 0.98,
      };
    });
    const sumP = maps.reduce((s, m) => s + Math.max(0, m.p), 0);
    const expanding = per.map((q, i) => (q.max >= 1 ? i : -1)).filter((i) => i >= 0);
    let dim = null;
    if (maps.length && !expanding.length) {
      if (maps.length === 1) dim = 0;
      else {
        let lo = 0,
          hi = 12;
        for (let it = 0; it < 60; it++) {
          const mid = (lo + hi) / 2;
          let f = 0;
          for (let i = 0; i < per.length; i++) f += Math.pow(Math.max(1e-9, per[i].r), mid);
          if (f > 1) lo = mid;
          else hi = mid;
        }
        dim = (lo + hi) / 2;
      }
    }
    return {
      per,
      sumP,
      expanding,
      dim,
      exact: per.every((q) => q.similar),
    };
  }

  // Distribuzione cumulativa dei pesi
  function buildCDF(maps) {
    const n = maps.length;
    const cdf = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Math.max(0, maps[i].p);
    if (sum <= 0) {
      for (let i = 0; i < n; i++) cdf[i] = (i + 1) / n;
    } else {
      let acc = 0;
      for (let i = 0; i < n; i++) {
        acc += Math.max(0, maps[i].p) / sum;
        cdf[i] = i === n - 1 ? 1 : acc;
      }
    }
    return cdf;
  }

  function pickIndex(cdf, u) {
    for (let i = 0; i < cdf.length - 1; i++) {
      if (u <= cdf[i]) return i;
    }
    return cdf.length - 1;
  }

  // Stato del gioco del caos: posizione corrente, colore mescolato, contatore passi
  function createChaosState() {
    return {
      x: 0,
      y: 0,
      z: 0,
      prevX: 0,
      prevY: 0,
      prevZ: 0,
      cr: 0.5,
      cg: 0.5,
      cb: 0.5,
      steps: 0,
      lastMap: -1,
    };
  }

  function hexToRgb01(hex) {
    const h = (hex || "#0B7F70").replace("#", "");
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  }

  // Esegue `count` passi del gioco del caos; richiama `onPoint(x, y, z, mapIdx, br, bg, bb, isBurnIn)`
  function stepChaos(maps, affines, cdf, colorsRgb, state, count, burnIn, rng, onPoint) {
    if (!maps.length) return;
    const rand = rng || Math.random;
    for (let k = 0; k < count; k++) {
      const idx = pickIndex(cdf, rand());
      const T = affines[idx];
      state.prevX = state.x;
      state.prevY = state.y;
      state.prevZ = state.z;
      const nx = T.m00 * state.x + T.m01 * state.y + T.m02 * state.z + T.tx;
      const ny = T.m10 * state.x + T.m11 * state.y + T.m12 * state.z + T.ty;
      const nz = T.m20 * state.x + T.m21 * state.y + T.m22 * state.z + T.tz;
      // Protezione da divergenza se una mappa non è contrattiva
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz) || Math.abs(nx) > 1e4 || Math.abs(ny) > 1e4 || Math.abs(nz) > 1e4) {
        state.x = (rand() - 0.5) * 0.5;
        state.y = (rand() - 0.5) * 0.5;
        state.z = (rand() - 0.5) * 0.5;
      } else {
        state.x = nx;
        state.y = ny;
        state.z = nz;
      }
      const c = colorsRgb[idx];
      state.cr = 0.5 * (state.cr + c[0]);
      state.cg = 0.5 * (state.cg + c[1]);
      state.cb = 0.5 * (state.cb + c[2]);
      state.lastMap = idx;
      const isBurn = state.steps < burnIn;
      state.steps++;
      if (onPoint) onPoint(state.x, state.y, state.z, idx, state.cr, state.cg, state.cb, isBurn);
    }
  }

  // Operatore di Hutchinson (livelli 0..depth): genera le matrici 4×4 e l'indice della prima mappa
  function buildLevels(maps, depth, maxInstances) {
    const cap = maxInstances || 4096;
    const id = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    if (!maps.length || depth <= 0) {
      return { matrices: [id], mapIndices: [0], truncated: false, depth: 0 };
    }
    const mats = maps.map((m) => toMat4(affine(m)));
    let cur = [{ m: id, idx: 0 }];
    let truncated = false;
    let actualDepth = 0;

    for (let d = 1; d <= depth; d++) {
      if (cur.length * mats.length > cap) {
        truncated = true;
        break;
      }
      const next = [];
      for (let i = 0; i < mats.length; i++) {
        for (let j = 0; j < cur.length; j++) {
          next.push({ m: mulMat4(mats[i], cur[j].m), idx: i });
        }
      }
      cur = next;
      actualDepth = d;
    }
    return {
      matrices: cur.map((e) => e.m),
      mapIndices: cur.map((e) => e.idx),
      truncated,
      depth: actualDepth,
    };
  }

  // Strumenti per i pesi
  function equalWeights(maps) {
    if (!maps.length) return;
    const w = 1 / maps.length;
    for (const m of maps) m.p = w;
  }

  function normalizeWeights(maps) {
    const s = maps.reduce((a, m) => a + Math.max(0, m.p), 0);
    if (s > 0) for (const m of maps) m.p = Math.max(0, m.p) / s;
    else equalWeights(maps);
  }

  function volumeWeights(maps) {
    const vols = maps.map((m) => Math.abs(svals(m).det));
    const s = vols.reduce((a, b) => a + b, 0);
    if (s > 0) maps.forEach((m, i) => (m.p = vols[i] / s));
    else equalWeights(maps);
  }

  // ---- Preset 3D -----------------------------------------------------------
  const D = Math.PI / 180;
  const iso = (x, y, z, s, p, rx, ry, rz) => ({
    x,
    y,
    z,
    sx: s,
    sy: s,
    sz: s,
    rx: rx || 0,
    ry: ry || 0,
    rz: rz || 0,
    p: p === undefined ? 1 : p,
  });

  function mengerMaps() {
    const out = [],
      s = 1 / 3;
    for (let ix = -1; ix <= 1; ix++) {
      for (let iy = -1; iy <= 1; iy++) {
        for (let iz = -1; iz <= 1; iz++) {
          const zeros = (ix === 0 ? 1 : 0) + (iy === 0 ? 1 : 0) + (iz === 0 ? 1 : 0);
          if (zeros < 2) out.push(iso(ix * s, iy * s, iz * s, s, 0.05));
        }
      }
    }
    return out;
  }

  function cantor3dMaps() {
    const out = [],
      s = 1 / 3;
    for (const ix of [-1, 1]) {
      for (const iy of [-1, 1]) {
        for (const iz of [-1, 1]) {
          out.push(iso(ix * s, iy * s, iz * s, s, 0.125));
        }
      }
    }
    return out;
  }

  function vicsek3dMaps() {
    const s = 1 / 3;
    const pts = [
      [0, 0, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    return pts.map(([ix, iy, iz]) => iso(ix * s, iy * s, iz * s, s, 1 / 7));
  }

  function tetraMaps() {
    // Vertici di un tetraedro regolare inscritto nel cubo [−0,5, 0,5]³
    const h = 0.25;
    return [
      iso(0, 0.28, 0, 0.5, 0.25),
      iso(-0.24, -h, 0.16, 0.5, 0.25),
      iso(0.24, -h, 0.16, 0.5, 0.25),
      iso(0, -h, -0.26, 0.5, 0.25),
    ];
  }

  function octaMaps() {
    const h = 0.25;
    return [
      iso(h, 0, 0, 0.5, 1 / 6),
      iso(-h, 0, 0, 0.5, 1 / 6),
      iso(0, h, 0, 0.5, 1 / 6),
      iso(0, -h, 0, 0.5, 1 / 6),
      iso(0, 0, h, 0.5, 1 / 6),
      iso(0, 0, -h, 0.5, 1 / 6),
    ];
  }

  function pyramidMaps() {
    const h = 0.25;
    return [
      iso(-h, -h, -h, 0.5, 0.2),
      iso(h, -h, -h, 0.5, 0.2),
      iso(h, -h, h, 0.5, 0.2),
      iso(-h, -h, h, 0.5, 0.2),
      iso(0, h, 0, 0.5, 0.2),
    ];
  }

  function tree3dMaps() {
    const out = [
      { x: 0, y: -0.34, z: 0, sx: 0.08, sy: 0.34, sz: 0.08, rx: 0, ry: 0, rz: 0, p: 0.07 },
    ];
    for (let k = 0; k < 3; k++) {
      const ang = (k * 2 * Math.PI) / 3;
      out.push({
        x: Math.cos(ang) * 0.14,
        y: 0.12,
        z: Math.sin(ang) * 0.14,
        sx: 0.52,
        sy: 0.52,
        sz: 0.52,
        rx: 0.48,
        ry: ang,
        rz: 0,
        p: 0.31,
      });
    }
    return out;
  }

  function fern3dMaps() {
    return [
      { x: 0, y: -0.42, z: 0, sx: 0.04, sy: 0.16, sz: 0.04, rx: 0, ry: 0, rz: 0, p: 0.02 },
      { x: 0.01, y: 0.08, z: 0, sx: 0.84, sy: 0.84, sz: 0.84, rx: 0.05, ry: 0.12, rz: -0.04, p: 0.82 },
      { x: -0.17, y: -0.15, z: 0.04, sx: 0.28, sy: 0.32, sz: 0.28, rx: 0.22, ry: 0.35, rz: 0.82, p: 0.08 },
      { x: 0.17, y: -0.1, z: -0.04, sx: 0.28, sy: 0.32, sz: 0.28, rx: -0.22, ry: -0.35, rz: -0.82, p: 0.08 },
    ];
  }

  function spiral3dMaps() {
    return [
      { x: 0.02, y: 0.04, z: 0, sx: 0.88, sy: 0.88, sz: 0.88, rx: 0.08, ry: 0.36, rz: 0.06, p: 0.9 },
      { x: 0.32, y: -0.32, z: 0, sx: 0.18, sy: 0.18, sz: 0.18, rx: 0, ry: 0, rz: 0, p: 0.1 },
    ];
  }

  function dragon3dMaps() {
    const s = Math.SQRT1_2;
    return [
      { x: -0.18, y: 0.06, z: 0.05, sx: s, sy: s, sz: s, rx: 22 * D, ry: 30 * D, rz: 45 * D, p: 0.5 },
      { x: 0.18, y: -0.06, z: -0.05, sx: s, sy: s, sz: s, rx: -22 * D, ry: 120 * D, rz: -45 * D, p: 0.5 },
    ];
  }

  const PRESETS = [
    { id: "tetra", maps: tetraMaps() },
    { id: "pyramid", maps: pyramidMaps() },
    { id: "octa", maps: octaMaps() },
    { id: "vicsek3d", maps: vicsek3dMaps() },
    { id: "cantor3d", maps: cantor3dMaps() },
    { id: "sponge", maps: mengerMaps() },
    { id: "fern3d", maps: fern3dMaps() },
    { id: "tree3d", maps: tree3dMaps() },
    { id: "spiral3d", maps: spiral3dMaps() },
    { id: "dragon3d", maps: dragon3dMaps() },
  ];

  const PRESET_ORDER = PRESETS.map((p) => p.id);

  function byId(id) {
    return PRESETS.find((p) => p.id === id) || null;
  }

  function fromPreset(id) {
    const p = byId(id) || PRESETS[0];
    return p.maps.map((m, i) => newMap(i, m));
  }

  function randomMaps(rng) {
    const rand = rng || Math.random;
    const n = 3 + Math.floor(rand() * 3);
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = 0.35 + rand() * 0.25;
      out.push(
        newMap(i, {
          x: (rand() - 0.5) * 0.65,
          y: (rand() - 0.5) * 0.65,
          z: (rand() - 0.5) * 0.65,
          sx: s,
          sy: s * (0.75 + rand() * 0.35),
          sz: s,
          rx: (rand() * 2 - 1) * Math.PI * 0.6,
          ry: (rand() * 2 - 1) * Math.PI,
          rz: (rand() * 2 - 1) * Math.PI * 0.6,
          p: 1 / n,
          fx: rand() < 0.2,
        })
      );
    }
    return out;
  }

  // ---- Serializzazione URL e JSON ------------------------------------------
  function encodeMaps(maps) {
    const rows = maps.map((m) => [
      +m.x.toFixed(3),
      +m.y.toFixed(3),
      +m.z.toFixed(3),
      +m.sx.toFixed(3),
      +m.sy.toFixed(3),
      +m.sz.toFixed(3),
      +m.rx.toFixed(3),
      +m.ry.toFixed(3),
      +m.rz.toFixed(3),
      +m.p.toFixed(4),
      (m.fx ? 1 : 0) | (m.fy ? 2 : 0) | (m.fz ? 4 : 0),
      m.color.slice(1),
    ]);
    return btoa(JSON.stringify(rows));
  }

  function decodeMaps(b64) {
    try {
      const rows = JSON.parse(atob(b64));
      if (!Array.isArray(rows) || !rows.length || rows.length > MAX_MAPS) return null;
      return rows.map((r, i) => {
        if (!Array.isArray(r) || r.length < 10 || !r.slice(0, 10).every(Number.isFinite)) {
          throw new Error("bad map");
        }
        const fl = r[10] | 0;
        const col = typeof r[11] === "string" && /^[0-9a-f]{6}$/i.test(r[11]) ? "#" + r[11] : MAP_PALETTE[i % MAP_PALETTE.length];
        return newMap(i, {
          x: r[0],
          y: r[1],
          z: r[2],
          sx: Math.max(0.02, Math.min(1.5, r[3])),
          sy: Math.max(0.02, Math.min(1.5, r[4])),
          sz: Math.max(0.02, Math.min(1.5, r[5])),
          rx: r[6],
          ry: r[7],
          rz: r[8],
          p: Math.max(0, r[9]),
          fx: !!(fl & 1),
          fy: !!(fl & 2),
          fz: !!(fl & 4),
          color: col,
        });
      });
    } catch (e) {
      return null;
    }
  }

  function toJSON(maps) {
    return maps.map((m) => ({
      x: +m.x.toFixed(4),
      y: +m.y.toFixed(4),
      z: +m.z.toFixed(4),
      sx: +m.sx.toFixed(4),
      sy: +m.sy.toFixed(4),
      sz: +m.sz.toFixed(4),
      rx: +m.rx.toFixed(4),
      ry: +m.ry.toFixed(4),
      rz: +m.rz.toFixed(4),
      p: +m.p.toFixed(4),
      fx: !!m.fx,
      fy: !!m.fy,
      fz: !!m.fz,
      color: m.color,
    }));
  }

  function fromJSON(arr) {
    if (!Array.isArray(arr) || !arr.length || arr.length > MAX_MAPS) throw new Error("bad file");
    return arr.map((r, i) => {
      if (![r.x, r.y, r.z, r.sx, r.sy, r.sz, r.rx, r.ry, r.rz, r.p].every(Number.isFinite)) {
        throw new Error("bad map");
      }
      return newMap(i, {
        x: r.x,
        y: r.y,
        z: r.z,
        sx: Math.max(0.02, Math.min(1.5, r.sx)),
        sy: Math.max(0.02, Math.min(1.5, r.sy)),
        sz: Math.max(0.02, Math.min(1.5, r.sz)),
        rx: r.rx,
        ry: r.ry,
        rz: r.rz,
        p: Math.max(0, r.p),
        fx: !!r.fx,
        fy: !!r.fy,
        fz: !!r.fz,
        color: /^#[0-9a-f]{6}$/i.test(r.color || "") ? r.color : MAP_PALETTE[i % MAP_PALETTE.length],
      });
    });
  }

  const api = {
    MAX_MAPS,
    MAP_PALETTE,
    PRESETS,
    PRESET_ORDER,
    newMap,
    affine,
    toMat4,
    mulMat4,
    applyAffine,
    svals,
    analyze,
    buildCDF,
    pickIndex,
    createChaosState,
    hexToRgb01,
    stepChaos,
    buildLevels,
    equalWeights,
    normalizeWeights,
    volumeWeights,
    byId,
    fromPreset,
    randomMaps,
    encodeMaps,
    decodeMaps,
    toJSON,
    fromJSON,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IFS3D = api;
})(typeof window !== "undefined" ? window : globalThis);
