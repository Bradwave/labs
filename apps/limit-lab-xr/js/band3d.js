// Limit Lab XR · band3d.js
// La banda, i raggi, le scintille dove cadono e il grafico, in Three.js r128 (passato come argomento).
// Il percorso di ogni raggio è calcolato nel vertex shader con la formula di band.js: muovere gli assi, squadrarli o
// far diventare vivo l'angolo cambia solo qualche uniform; la CPU aggiorna pochi numeri per raggio (a, b, età, tipo).
// Tutto è in metri del palco (il gruppo genitore); a e b sono distanze lungo gli assi.

const PATH = /* glsl */ `
uniform vec3 uA, uU, uB, uV, uNA, uNB;
uniform float uSharp, uHL;
void elbow(float a, float b, out vec3 P, out vec3 Q, out float ha, out float hb, out vec3 K) {
  P = uA + uU * a; Q = uB + uV * b;
  vec3 d = Q - P;
  ha = max(0.02, dot(d, uNA)); hb = max(0.02, -dot(d, uNB));
  K = 0.5 * (P + uNA * ha + Q + uNB * hb);
}
vec3 path(float a, float b, float t) {
  vec3 P, Q, K; float ha, hb;
  elbow(a, b, P, Q, ha, hb, K);
  float s = 1.0 - t;
  vec3 c = s*s*s*P + 3.0*s*s*t*(P + uNA*ha*0.5523) + 3.0*s*t*t*(Q + uNB*hb*0.5523) + t*t*t*Q;
  vec3 p = t < 0.5 ? mix(P, K, 2.0*t) : mix(K, Q, 2.0*t - 1.0);
  return mix(c, p, uSharp);
}
// un nastro sempre di fronte a chi guarda
vec4 ribbon(vec3 p, vec3 q, float side, float w) {
  vec4 mp = modelViewMatrix * vec4(p, 1.0);
  vec3 d = (modelViewMatrix * vec4(q - p, 0.0)).xyz;
  vec3 n = cross(d, mp.xyz);
  float l = length(n);
  if (l > 1e-9) mp.xyz += n / l * side * w * length(modelViewMatrix[0].xyz);
  return projectionMatrix * mp;
}
float edge(float b) { return clamp(b, -uHL * 1.22, uHL * 1.22); }
`;
const COL = /* glsl */ `
uniform vec3 cIn, cOk, cFail, cGhost, cInk;
uniform float uL, uEps, uHL;
float outside(float b) { return step(uEps, abs(b - uL)); }
float gone(float b) { return 1.0 - smoothstep(uHL * 1.0, uHL * 1.22, abs(b)); }
`;

export const N_BEAMS = 170;
const N_COLS = 420;

export function makeBand(THREE) {
  const V = () => new THREE.Vector3();
  const U = {
    uA: { value: V() }, uU: { value: V() }, uB: { value: V() }, uV: { value: V() }, uNA: { value: V() }, uNB: { value: V() },
    uSharp: { value: 0 }, uHL: { value: 0.2 }, uL: { value: 0 }, uEps: { value: 0.05 }, uD: { value: 0.05 }, uTime: { value: 0 },
    uFill: { value: 0.3 }, uReveal: { value: 0 },
    cIn: { value: new THREE.Color() }, cOk: { value: new THREE.Color() }, cFail: { value: new THREE.Color() }, cGhost: { value: new THREE.Color() }, cInk: { value: new THREE.Color() },
  };
  const group = new THREE.Group();
  const mk = (geo, vs, fs, order) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.renderOrder = order;
    group.add(m);
    return m;
  };
  // una striscia di n segmenti: position.x = 0…1 lungo, position.y = lato
  const strip = (n, lo) => {
    const g = new THREE.InstancedBufferGeometry(), p = [], ix = [];
    for (let i = 0; i <= n; i++) p.push(i / n, lo, 0, i / n, 1, 0);
    for (let i = 0; i < n; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    return g;
  };
  const inst = (geo, name, arr) => {
    const at = new THREE.InstancedBufferAttribute(arr, 4);
    at.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, at);
    return at;
  };

  // ---------- la banda: una striscia per ogni coppia di campioni vicini (a0, b0, a1, b1) ----------
  const cols = new Float32Array(N_COLS * 4), bandGeo = strip(28, 0), colAt = inst(bandGeo, "aC", cols);
  const band = mk(
    bandGeo,
    `attribute vec4 aC; varying float vB, vA, vT;
    ${PATH}
    void main() {
      float a = mix(aC.x, aC.z, position.y), b = mix(aC.y, aC.w, position.y);
      vA = a; vB = b; vT = position.x;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(path(a, edge(b), position.x), 1.0);
    }`,
    `varying float vB, vA, vT; uniform float uTime, uFill, uD;
    ${COL}
    void main() {
      // la corrente: onde che scendono dal dominio al codominio, sfasate da un filo all'altro
      float flow = 0.5 + 0.5 * sin(vT * 21.0 - uTime * 7.0 + sin(vA / max(uD, 0.004) * 5.0) * 1.3);
      vec3 end = mix(cOk, cFail, outside(vB));
      vec3 c = mix(cIn, end, smoothstep(0.3, 0.85, vT));
      gl_FragColor = vec4(c, uFill * (0.55 + 0.45 * flow) * gone(vB));
    }`,
    3
  );

  // ---------- i raggi (a, b, età, tipo): tipo 0 campione, 1 il raggio di x0 (non conta), 2 bordo della banda ----------
  const beams = new Float32Array((N_BEAMS + 4) * 4), beamGeo = strip(20, -1), beamAt = inst(beamGeo, "aI", beams);
  const VS_AGE = `float ez(float x) { return x * x * (3.0 - 2.0 * x); }`;
  const beam = mk(
    beamGeo,
    `attribute vec4 aI; varying float vB, vT, vS, vY, vKind; ${VS_AGE}
    ${PATH}
    void main() {
      float full = step(1.5, aI.w), h = mix(ez(clamp(aI.z, 0.0, 1.0)), 1.0, full), tl = mix(ez(clamp(aI.z - 0.34, 0.0, 1.0)), 0.0, full);
      float s = position.x, t = mix(tl, h, s), e = edge(aI.y);
      vB = aI.y; vT = t; vS = mix(s, 1.0, full); vY = position.y; vKind = aI.w;
      float w = mix(mix(0.0005, 0.0024, s), 0.0013, full);
      if (h - tl < 0.002) w = 0.0;
      vec3 p = path(aI.x, e, t), q = path(aI.x, e, t < 0.99 ? t + 0.01 : t - 0.01);
      gl_Position = ribbon(p, t < 0.99 ? q : 2.0 * p - q, position.y, w);
    }`,
    `varying float vB, vT, vS, vY, vKind;
    ${COL}
    void main() {
      vec3 end = mix(cOk, cFail, outside(vB));
      vec3 c = mix(cIn, end, smoothstep(0.35, 0.8, vT));
      float a = vS * vS * gone(vB);
      c = mix(c, vec3(1.0), 0.35 * smoothstep(0.7, 1.0, vS) * (1.0 - step(0.5, vKind)));
      if (vKind > 0.5 && vKind < 1.5) { c = cGhost; a *= 0.95; }
      if (vKind > 1.5) a = 0.9 * gone(vB);
      gl_FragColor = vec4(c, a * (1.0 - smoothstep(0.55, 1.0, abs(vY))));
    }`,
    5
  );

  // ---------- le scintille: dove il raggio cade sul codominio ----------
  const sparkGeo = new THREE.InstancedBufferGeometry();
  sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  sparkGeo.setIndex([0, 1, 2, 0, 2, 3]);
  sparkGeo.setAttribute("aI", beamAt);
  const spark = mk(
    sparkGeo,
    `attribute vec4 aI; varying vec2 vP; varying float vLife, vB, vKind;
    ${PATH}
    void main() {
      vP = position.xy; vB = aI.y; vKind = aI.w;
      vLife = clamp((aI.z - 0.96) / 1.2, 0.0, 1.0);
      float live = step(0.96, aI.z) * step(aI.z, 2.16) * step(aI.w, 1.5);
      vec4 mv = modelViewMatrix * vec4(uB + uV * edge(aI.y), 1.0);
      mv.xy += position.xy * live * mix(0.0045, 0.0085, sqrt(vLife)) * length(modelViewMatrix[0].xyz);
      mv.z += 0.004;
      gl_Position = projectionMatrix * mv;
    }`,
    `varying vec2 vP; varying float vLife, vB, vKind;
    ${COL}
    void main() {
      float r = length(vP);
      if (r > 1.0) discard;
      vec3 c = vKind > 0.5 ? cGhost : mix(cOk, cFail, outside(vB));
      float ring = smoothstep(0.55, 0.8, r) * vLife + (1.0 - smoothstep(0.35, 0.75, r)) * (1.0 - vLife);
      gl_FragColor = vec4(c, ring * (1.0 - vLife * vLife) * gone(vB));
    }`,
    6
  );

  // ---------- il grafico: i gomiti, uno dopo l'altro ----------
  const gr = new Float32Array(N_COLS * 4), grGeo = strip(1, -1), grAt = inst(grGeo, "aC", gr);
  const graph = mk(
    grGeo,
    `attribute vec4 aC; varying float vA, vB, vY;
    ${PATH}
    void main() {
      vec3 P, Q, K0, K1; float h1, h2;
      elbow(aC.x, aC.y, P, Q, h1, h2, K0); elbow(aC.z, aC.w, P, Q, h1, h2, K1);
      vA = mix(aC.x, aC.z, position.x); vB = mix(aC.y, aC.w, position.x); vY = position.y;
      vec3 d = K1 - K0; float l = length(d);
      d = l > 1e-9 ? d / l * 0.0012 : d;
      vec3 p = mix(K0 - d, K1 + d, position.x);
      gl_Position = ribbon(p, p + (K1 - K0), position.y, 0.0036);
    }`,
    `varying float vA, vB, vY; uniform float uReveal, uD;
    ${COL}
    void main() {
      if (abs(vB) > uHL || abs(vA) > uHL * uReveal) discard;
      vec3 c = abs(vA) < uD ? mix(cOk, cFail, outside(vB)) : cInk;
      gl_FragColor = vec4(c, 1.0 - smoothstep(0.7, 1.0, abs(vY)));
    }`,
    7
  );

  const fillPairs = (arr, at, geo, pts, sx, sy, x0, yc) => {
    let n = 0;
    for (let i = 1; i < pts.length && n < N_COLS; i++) {
      const p = pts[i - 1], q = pts[i];
      if (q.cut) continue;
      const k = 4 * n++;
      arr[k] = (p.x - x0) * sx;
      arr[k + 1] = Math.max(-1, Math.min(1, (p.y - yc) * sy));
      arr[k + 2] = (q.x - x0) * sx;
      arr[k + 3] = Math.max(-1, Math.min(1, (q.y - yc) * sy));
    }
    geo.instanceCount = n;
    at.needsUpdate = true;
  };

  return {
    group, U, band, beam, spark, graph, beams,
    setFrame(F) {
      U.uA.value.fromArray(F.A);
      U.uU.value.fromArray(F.u);
      U.uB.value.fromArray(F.B);
      U.uV.value.fromArray(F.v);
      U.uNA.value.fromArray(F.nA);
      U.uNB.value.fromArray(F.nB);
    },
    setBand: (pts, sx, sy, x0, yc) => fillPairs(cols, colAt, bandGeo, pts, sx, sy, x0, yc),
    setGraph: (pts, sx, sy, x0, yc) => fillPairs(gr, grAt, grGeo, pts, sx, sy, x0, yc),
    // dopo aver scritto in beams: n istanze
    flush(n) {
      beamGeo.instanceCount = sparkGeo.instanceCount = n;
      beamAt.needsUpdate = true;
    },
    paint(C) {
      U.cIn.value.set(C.delta);
      U.cOk.value.set(C.beam);
      U.cFail.value.set(C.fail);
      U.cGhost.value.set(C.muted);
      U.cInk.value.set(C.ink);
    },
  };
}
