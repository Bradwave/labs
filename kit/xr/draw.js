// kit/xr/draw.js · the shared 3D vocabulary of the XR labs (DESIGN.md §17)
//
// Thick lines that read in a headset (instanced cylinders), text labels (sprites with a halo in the scene colour),
// arrows (a segment and a cone) and an axis (a line, round ticks, a name). Everything takes its colours from the lab's
// palette by role ("ink", "accent", "f", …), so a theme change is one call: draw.repaint().
//
//   const D = new XRDraw(THREE, { palette: () => C, font: (n) => `700 ${n}px "Space Mono", monospace` });
//   const segs = D.segs(64, "f", stage);  segs.set(0, a, b, 0.03); segs.end(1);
//   const lab = D.label("x", { size: 0.12, role: "ink", parent: stage });  lab.set("x = 2");  lab.at(v);
//   const ar = D.arrow("accent", stage);  ar.set(a, b, 0.025);
//   D.axis({ from, to, ticks: [-4, …, 4], at: (t) => Vector3, name: "x", role: "ink", parent: stage });
//   D.mat("f", { transparent: true, opacity: 0.1 })   // a MeshBasicMaterial that follows the palette
//   D.repaint()                                       // after a palette change: materials and labels
//
// Units: whatever the parent uses (a lab's stage in maths units, or metres in the scene).

export class XRDraw {
  constructor(THREE, o) {
    this.T = THREE;
    this.o = Object.assign({ font: (n) => `700 ${n}px "Space Mono", monospace` }, o);
    this.mats = [];
    this.labels = [];
    this.segGeo = new THREE.CylinderBufferGeometry(1, 1, 1, 6, 1, false);
    this.coneGeo = new THREE.ConeBufferGeometry(1, 1, 12, 1);
    this.dotGeo = new THREE.SphereBufferGeometry(1, 12, 8);
    this._o = new THREE.Object3D();
    this._d = new THREE.Vector3();
    this._y = new THREE.Vector3(0, 1, 0);
  }
  C() {
    return this.o.palette();
  }
  // a MeshBasicMaterial in a palette role (or a fixed colour when role starts with #)
  mat(role, extra) {
    const T = this.T;
    const m = new T.MeshBasicMaterial(Object.assign({ color: role[0] === "#" ? role : this.C()[role] }, extra || {}));
    m.userData.role = role;
    this.mats.push(m);
    return m;
  }
  // n thick segments in one draw call
  segs(n, role, parent, extra) {
    const T = this.T, self = this;
    const m = new T.InstancedMesh(this.segGeo, typeof role === "string" ? this.mat(role, extra) : role, n);
    m.frustumCulled = false;
    m.count = 0;
    if (parent) parent.add(m);
    m.userData.cap = n;
    m.set = (i, a, b, r) => {
      const o = self._o, d = self._d.copy(b).sub(a), L = d.length();
      if (L < 1e-7) o.scale.set(0, 0, 0);
      else {
        o.position.copy(a).add(b).multiplyScalar(0.5);
        o.quaternion.setFromUnitVectors(self._y, d.multiplyScalar(1 / L));
        o.scale.set(r, L, r);
      }
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    };
    m.end = (k) => {
      m.count = Math.min(k, n);
      m.instanceMatrix.needsUpdate = true;
    };
    // a polyline (array of Vector3) from index i; returns the next free index
    m.line = (i, pts, r) => {
      for (let k = 1; k < pts.length && i < n; k++) m.set(i++, pts[k - 1], pts[k], r);
      return i;
    };
    return m;
  }
  // an arrow from a to b: shaft and head; set(a, b, r) (head 3.2 r wide, 7 r long, never more than half the arrow)
  arrow(role, parent) {
    const T = this.T, g = new T.Group(), material = this.mat(role);
    const shaft = new T.Mesh(this.segGeo, material), head = new T.Mesh(this.coneGeo, material);
    g.add(shaft, head);
    if (parent) parent.add(g);
    const d = new T.Vector3(), up = this._y;
    g.set = (a, b, r) => {
      d.copy(b).sub(a);
      const L = d.length();
      g.visible = L > 1e-6;
      if (!g.visible) return g;
      d.multiplyScalar(1 / L);
      const hl = Math.min(7 * r, L / 2), sl = L - hl;
      shaft.position.copy(a).addScaledVector(d, sl / 2);
      shaft.quaternion.setFromUnitVectors(up, d);
      shaft.scale.set(r, sl, r);
      head.position.copy(a).addScaledVector(d, sl + hl / 2);
      head.quaternion.copy(shaft.quaternion);
      head.scale.set(3.2 * r, hl, 3.2 * r);
      return g;
    };
    return g;
  }
  // a round dot (a tick, a point on a curve)
  dot(role, r, parent) {
    const m = new this.T.Mesh(this.dotGeo, typeof role === "string" ? this.mat(role) : role);
    m.scale.setScalar(r);
    if (parent) parent.add(m);
    return m;
  }
  // a text label: a sprite that faces the viewer, with a halo in the scene colour; size = height in parent units
  label(text, o) {
    const T = this.T, self = this;
    o = Object.assign({ size: 0.1, role: "ink", px: 52, w: 256, h: 96 }, o);
    const cv = (o.makeCanvas || (() => document.createElement("canvas")))();
    cv.width = o.w;
    cv.height = o.h;
    const tex = new T.CanvasTexture(cv);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    sp.scale.set((o.size * o.w) / o.h, o.size, 1);
    sp.renderOrder = 8;
    if (o.parent) o.parent.add(sp);
    const L = {
      sprite: sp,
      text,
      redraw() {
        const c = cv.getContext && cv.getContext("2d");
        if (!c) return;
        const C = self.C();
        c.clearRect(0, 0, o.w, o.h);
        c.font = self.o.font(o.px);
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.lineJoin = "round";
        c.lineWidth = 12;
        c.strokeStyle = C.scene || C.bg;
        c.strokeText(L.text, o.w / 2, o.h / 2 + 2, o.w - 12);
        c.fillStyle = o.role[0] === "#" ? o.role : C[o.role];
        c.fillText(L.text, o.w / 2, o.h / 2 + 2, o.w - 12);
        tex.needsUpdate = true;
      },
      set(t) {
        if (t !== L.text) {
          L.text = t;
          L.redraw();
        }
        return L;
      },
      at(v) {
        sp.position.copy(v);
        return L;
      },
      dispose() {
        if (sp.parent) sp.parent.remove(sp);
        tex.dispose();
        sp.material.dispose();
        self.labels = self.labels.filter((x) => x !== L);
      },
    };
    this.labels.push(L);
    L.redraw();
    return L;
  }
  // an axis: at(t) maps a value to a point; a thick line from `from` to `to`, a round tick at each value of ticks
  // (no numbers: DESIGN.md §17, ink is spent where the student looks), the name past the end
  axis(o) {
    const T = this.T, g = new T.Group();
    o = Object.assign({ role: "ink", r: 0.018, tick: 0.05 }, o);
    const segs = this.segs(1, o.role, g);
    const a = o.at(o.from), b = o.at(o.to);
    segs.set(0, a, b, o.r);
    segs.end(1);
    const tm = this.mat(o.role);
    for (const t of o.ticks || []) this.dot(tm, o.tick, g).position.copy(o.at(t));
    const ar = this.arrow(o.role, g).set(b, b.clone().add(b.clone().sub(a).normalize().multiplyScalar(o.r * 10)), o.r);
    if (o.name) this.label(o.name, { size: o.nameSize || 0.5, role: o.role, parent: g }).at(b.clone().add(b.clone().sub(a).normalize().multiplyScalar(o.r * 22)));
    g.userData.arrow = ar;
    if (o.parent) o.parent.add(g);
    return g;
  }
  // after a palette change
  repaint() {
    const C = this.C();
    for (const m of this.mats) if (m.userData.role[0] !== "#" && C[m.userData.role]) m.color.set(C[m.userData.role]);
    for (const l of this.labels) l.redraw();
  }
}
