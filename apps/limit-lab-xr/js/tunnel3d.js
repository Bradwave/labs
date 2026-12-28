// Limit Lab XR · tunnel3d.js
// Il tunnel di tunnel.js disegnato davanti al piano del grafico (Three.js r128 passato come argomento).
// Coordinate: x = (x − xc)·sx, y = (y − yc)·sy, z = ε·sy·KZ, quindi le pareti di ε si aprono sempre con lo stesso
// angolo e tutta la forma del tunnel sta nella larghezza, cioè in δmax(ε). In fondo (z = 0) c'è il grafico.
import { profile, verdict } from "./tunnel.js";

export const KZ = 1.7;
export const DZ = 0.26; // profondità, metri
const N = 44;

export function makeTunnel(THREE, D, HL, M) {
  const group = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clampH = (v) => Math.max(-HL, Math.min(HL, v));

  // una superficie fatta di quadrilateri, a buffer fisso
  const sheet = (role, opacity, quads, order) => {
    const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(quads * 18), 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", pos);
    const m = new THREE.Mesh(geo, D.mat(role, { transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    m.frustumCulled = false;
    m.renderOrder = order;
    group.add(m);
    let n = 0;
    return {
      m,
      begin: () => (n = 0),
      quad(a, b, c, d) {
        if (n + 18 > pos.array.length) return;
        for (const p of [a, b, c, a, c, d]) {
          pos.array[n++] = p[0];
          pos.array[n++] = p[1];
          pos.array[n++] = p[2];
        }
      },
      end() {
        geo.setDrawRange(0, n / 3);
        pos.needsUpdate = true;
      },
    };
  };
  const eps = sheet("tunnel", 0.16, 2 * N + 8, 8); // soffitto e pavimento: ±ε
  const best = sheet("tunnel", 0.34, 2 * N + 8, 8); // pareti: ±δmax
  const reach = sheet("reach", 0.3, 6 * N + 24, 8); // fin dove si arriva da ciascun lato
  const floor = sheet("tunnel", 0.42, N + 8, 2); // l'ombra
  const ribs = D.segs(260, "tunnel", group);
  const reachEdge = D.segs(6 * N, "reach", group);
  const floorEdge = D.segs(2 * N + 8, "ink", group);
  const zAxis = D.arrow("ink", group);
  const lblE = D.label("ε", { size: 0.034, role: "ink", px: 60, w: 96, parent: group });

  // il muro
  const wall = new THREE.Group();
  group.add(wall);
  const plate = new THREE.Mesh(new THREE.PlaneBufferGeometry(1, 1), D.mat("fail", { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  plate.renderOrder = 9;
  wall.add(plate);
  const frame = D.segs(14, "fail", wall);
  const lblW = D.label("", { size: 0.042, role: "fail", px: 46, w: 420, parent: wall });
  // la luce in fondo: il punto (x0, L), se il tunnel ci arriva
  const light = D.dot("beam", 0.0065, group);

  // la fetta di adesso (ε, δ) e quelle provate o vinte
  const nowMat = D.mat("ok");
  const now = D.segs(12, nowMat, group);
  const won = D.segs(4 * 24, "ok", group);
  const lost = D.segs(4 * 24, "fail", group, { transparent: true, opacity: 0.55 });
  const rect = (mesh, i, x, w, lo, hi, z, r) => {
    const a = V(clampH(x - w), clampH(lo), z), b = V(clampH(x + w), clampH(lo), z), c = V(clampH(x + w), clampH(hi), z), d = V(clampH(x - w), clampH(hi), z);
    mesh.set(i, a, b, r);
    mesh.set(i + 1, b, c, r);
    mesh.set(i + 2, c, d, r);
    mesh.set(i + 3, d, a, r);
    return i + 4;
  };

  const prof = [];
  let v = null;
  return {
    group,
    get verdict() {
      return v;
    },
    zOf: (e, sy) => e * sy * KZ,
    // q: { preset, x0, L, hole, sx, sy, xc, yc, grow 0–1, answer, reach, floor, fmt(eps) }
    build(q) {
      const epsTop = DZ / (q.sy * KZ);
      profile(q.preset, q.x0, q.L, q.hole, epsTop, N, prof);
      v = verdict(q.preset, q.x0, q.L);
      const cx = (q.x0 - q.xc) * q.sx, cy = (q.L - q.yc) * q.sy, fy = -HL - M;
      // cresce dal fondo verso chi guarda
      const top = epsTop * q.grow;
      const list = prof.filter((s) => s.eps <= top + 1e-12);
      for (const s of [eps, best, reach, floor]) s.begin();
      let nr = 0, ne = 0, nf = 0, last = null;
      const open = list.filter((s) => s.best > 0);
      for (let i = 0; i < list.length; i++) {
        const s = list[i], z = s.eps * q.sy * KZ;
        const w = s.best * q.sx, yl = clampH(cy - s.eps * q.sy), yh = clampH(cy + s.eps * q.sy);
        const cur = { z, xl: clampH(cx - w), xr: clampH(cx + w), yl, yh, rl: clampH(cx - s.left * q.sx), rr: clampH(cx + s.right * q.sx), ok: s.best > 0, l: s.left > 0, r: s.right > 0 };
        const p = last;
        if (p && q.answer) {
          if (p.ok && cur.ok) {
            for (const y of ["yl", "yh"]) eps.quad([p.xl, p[y], p.z], [p.xr, p[y], p.z], [cur.xr, cur[y], cur.z], [cur.xl, cur[y], cur.z]);
            for (const x of ["xl", "xr"]) {
              best.quad([p[x], p.yl, p.z], [p[x], p.yh, p.z], [cur[x], cur.yh, cur.z], [cur[x], cur.yl, cur.z]);
              for (const y of ["yl", "yh"]) ribs.set(nr++, V(p[x], p[y], p.z), V(cur[x], cur[y], cur.z), 0.0011);
            }
            if (q.floor) {
              floor.quad([p.xl, fy, p.z], [p.xr, fy, p.z], [cur.xr, fy, cur.z], [cur.xl, fy, cur.z]);
              for (const x of ["xl", "xr"]) floorEdge.set(nf++, V(p[x], fy, p.z), V(cur[x], fy, cur.z), 0.0016);
            }
          }
          if (q.reach)
            for (const [x, on] of [["rl", "l"], ["rr", "r"]]) {
              if (!p[on] || !cur[on]) continue;
              // il mezzo tunnel di quel lato: da x0 fin dove arriva
              reach.quad([p[x], p.yl, p.z], [p[x], p.yh, p.z], [cur[x], cur.yh, cur.z], [cur[x], cur.yl, cur.z]);
              for (const y of ["yl", "yh"]) {
                reachEdge.set(ne++, V(p[x], p[y], p.z), V(cur[x], cur[y], cur.z), 0.0016);
                if (v.side === (on === "l" ? "left" : "right")) reach.quad([cx, p[y], p.z], [p[x], p[y], p.z], [cur[x], cur[y], cur.z], [cx, cur[y], cur.z]);
              }
            }
        }
        if (cur.ok && q.answer && nr < 240 && i % 6 === 0) nr = rect(ribs, nr, cx, w, yl, yh, z, 0.0009);
        last = cur;
      }
      for (const s of [eps, best, reach, floor]) s.end();
      ribs.end(nr);
      reachEdge.end(ne);
      floorEdge.end(nf);
      zAxis.set(V(-HL - M, fy, 0), V(-HL - M, fy, DZ * q.grow + 0.02), 0.0022);
      lblE.at(V(-HL - M, fy + 0.012, DZ * q.grow + 0.045));

      // il muro: a ε = m, o su tutta la bocca se nessun ε funziona
      const m = v.kind === "none" ? epsTop : v.wall;
      wall.visible = q.answer && v.kind !== "open" && m <= top + 1e-9 && open.length + (v.kind === "none" || !open.length ? 1 : 0) > 0;
      if (wall.visible) {
        const z = m * q.sy * KZ, h = m * q.sy, lo = clampH(cy - h), hi = clampH(cy + h);
        // con i due lati separati il muro sta solo dalla parte che non passa
        const x0 = q.reach && v.side === "left" ? cx : -HL, x1 = q.reach && v.side === "right" ? cx : HL;
        plate.scale.set(x1 - x0, Math.max(0.004, hi - lo), 1);
        plate.position.set((x0 + x1) / 2, (lo + hi) / 2, z);
        let k = rect(frame, 0, (x0 + x1) / 2, (x1 - x0) / 2, lo, hi, z, 0.0022);
        // una croce: di qui non si passa
        frame.set(k++, V(x0, lo, z), V(x1, hi, z), 0.0012);
        frame.set(k++, V(x0, hi, z), V(x1, lo, z), 0.0012);
        frame.end(k);
        lblW.set(q.fmt(m)).at(V((x0 + x1) / 2, Math.min(HL, hi) + 0.03, z));
      }
      light.visible = v.kind === "open";
      light.position.set(cx, cy, 0.002);
    },
    // la fetta di adesso: più rapida di build(), a ogni frame
    slice(q) {
      const cx = (q.x0 - q.xc) * q.sx, cy = (q.L - q.yc) * q.sy, z = q.eps * q.sy * KZ, h = q.eps * q.sy, w = Math.max(0.0008, q.delta * q.sx);
      now.visible = z <= DZ * 1.6;
      nowMat.userData.role = q.ok ? "ok" : "fail";
      nowMat.color.set(D.C()[nowMat.userData.role]);
      let i = rect(now, 0, cx, w, cy - h, cy + h, z, 0.0026);
      // i quattro fili che la legano agli intervalli sul piano
      for (const [x, y] of [[-w, -h], [w, -h], [w, h], [-w, h]]) now.set(i++, V(clampH(cx + x), clampH(cy + y), 0), V(clampH(cx + x), clampH(cy + y), z), 0.0007);
      now.end(i);
      let a = 0, b = 0;
      for (const p of q.tries.slice(-24)) {
        const pz = p.eps * q.sy * KZ;
        if (pz > DZ * 1.2 || pz < 0.002) continue;
        if (p.ok) a = rect(won, a, cx, p.delta * q.sx, cy - p.eps * q.sy, cy + p.eps * q.sy, pz, 0.0014);
        else b = rect(lost, b, cx, p.delta * q.sx, cy - p.eps * q.sy, cy + p.eps * q.sy, pz, 0.0009);
      }
      won.end(a);
      lost.end(b);
    },
  };
}
