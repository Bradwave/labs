// Labs kit · xr/grab.js
// Grabbing with one or two hands or controllers, on objects chosen by a function pick(pos) (DESIGN.md §17).
// The same API and behaviour as the grab.js every XR lab copied, without allocations per frame: the working vectors,
// quaternions and matrices are made once in the constructor, the list of holding sources is updated in place, and
// sources are not kept (pos and quat are copied), so callers can pass the same objects every frame.
// Objects may be children of transformed groups: the pose is handled in world space and converted back to local.
// obj.userData.grab = { scalable: bool, min, max }  (limits on the LOCAL uniform scale)

// Hysteresis: on below "on", off above "off" (metres), so the pinch does not flicker.
export function pinchUpdate(prev, dist, on, off) {
  on = on === undefined ? 0.022 : on;
  off = off === undefined ? 0.035 : off;
  return prev ? dist < off : dist < on;
}

export class GrabController {
  constructor(THREE, opts) {
    opts = opts || {};
    const T = (this.T = THREE);
    this.smooth = opts.smooth === undefined ? 28 : opts.smooth; // 1/s: higher = less lag, more jitter
    this.s = {}; // state per source: { pinch, just, grab, pos, quat }
    this.holding = []; // ids of the sources holding the target (2 at most)
    this.anchor = null;
    this.target = null;
    this._ids = []; // ids in order of arrival (the order of for…in on non-numeric keys)
    this._frame = 0;
    // working objects
    const V = () => new T.Vector3(), Q = () => new T.Quaternion();
    this._w = { pos: V(), quat: Q(), scale: 1 };
    this._ws = V();
    this._M = new T.Matrix4();
    this._P = new T.Matrix4();
    this._sv = V();
    this._one = { off: V(), rel: Q(), scale: 1 };
    this._two = { v0: V(), d0: 0, mid0: V(), pos0: V(), quat0: Q(), s0: 1, ps: 1 };
    this._q = Q();
    this._q2 = Q();
    this._p = V();
    this._v = V();
    this._mid = V();
    this._n0 = V();
    this._n1 = V();
  }

  // obj's world pose in the working object _w (read it at once: it changes on the next call)
  _world(obj) {
    const w = this._w;
    obj.updateWorldMatrix(true, false);
    obj.matrixWorld.decompose(w.pos, w.quat, this._ws);
    w.scale = this._ws.x;
    return w;
  }

  _parentScale(obj) {
    if (!obj.parent) return 1;
    obj.parent.updateWorldMatrix(true, false);
    return obj.parent.matrixWorld.getMaxScaleOnAxis();
  }

  _setWorld(obj, pos, quat, scale) {
    const M = this._M.compose(pos, quat, this._sv.set(scale, scale, scale));
    if (obj.parent) {
      obj.parent.updateWorldMatrix(true, false);
      M.premultiply(this._P.copy(obj.parent.matrixWorld).invert());
    }
    M.decompose(obj.position, obj.quaternion, obj.scale);
    obj.updateMatrix();
  }

  // sources: [{ id, active, pinching, pos, quat }] (pos and quat are copied, not kept)
  update(sources, dt, pick) {
    const T = this.T;
    const a = 1 - Math.exp(-this.smooth * dt);
    const fr = ++this._frame;

    for (let k = 0; k < sources.length; k++) {
      const src = sources[k];
      let st = this.s[src.id];
      if (!st) {
        st = this.s[src.id] = { pinch: false, just: false, grab: false, pos: new T.Vector3(), quat: new T.Quaternion(), seen: 0 };
        this._ids.push(src.id);
      }
      st.seen = fr;
      if (src.active && src.pinching) {
        if (!st.pinch) { st.pos.copy(src.pos); st.quat.copy(src.quat); st.pinch = true; st.just = true; st.grab = false; }
        else { st.pos.lerp(src.pos, a); st.quat.slerp(src.quat, a); st.just = false; }
      } else { st.pinch = false; st.just = false; st.grab = false; }
    }
    const ids = this._ids;
    for (let k = 0; k < ids.length; k++) {
      const st = this.s[ids[k]];
      if (st.seen !== fr) { st.pinch = false; st.just = false; st.grab = false; }
    }

    let changed = false;
    const H = this.holding;
    let n = 0;
    for (let k = 0; k < H.length; k++) if (this.s[H[k]].pinch) H[n++] = H[k];
    if (n !== H.length) { H.length = n; changed = true; }
    if (H.length === 0) this.target = null;

    // 1) a source that starts pinching near an object grabs it
    for (let k = 0; k < ids.length; k++) {
      const st = this.s[ids[k]];
      if (st.just && !st.grab && H.length < 2 && !this.target) {
        const hit = pick ? pick(st.pos) : null;
        if (hit) { st.grab = true; H.push(ids[k]); this.target = hit; changed = true; }
      }
    }
    // 2) a second hand may pinch anywhere to scale and turn the same object
    if (H.length === 1 && this.target) {
      for (let k = 0; k < ids.length; k++) {
        const st = this.s[ids[k]];
        if (st.just && !st.grab && H.length < 2) { st.grab = true; H.push(ids[k]); changed = true; }
      }
    }

    if (changed) this.anchor = this._makeAnchor();
    if (this.target && H.length === 1) this._applyOne();
    else if (this.target && H.length === 2) this._applyTwo();
  }

  _makeAnchor() {
    const obj = this.target;
    if (!obj) return null;
    const w = this._world(obj);
    if (this.holding.length === 1) {
      const st = this.s[this.holding[0]], an = this._one;
      const inv = this._q.copy(st.quat).conjugate();
      an.off.copy(w.pos).sub(st.pos).applyQuaternion(inv);
      an.rel.copy(inv).multiply(w.quat);
      an.scale = w.scale;
      return an;
    }
    if (this.holding.length === 2) {
      const A = this.s[this.holding[0]], B = this.s[this.holding[1]], an = this._two;
      an.v0.copy(B.pos).sub(A.pos);
      an.d0 = an.v0.length();
      an.mid0.copy(A.pos).add(B.pos).multiplyScalar(0.5);
      an.pos0.copy(w.pos);
      an.quat0.copy(w.quat);
      an.s0 = w.scale;
      an.ps = this._parentScale(obj);
      return an;
    }
    return null;
  }

  _applyOne() {
    const st = this.s[this.holding[0]], an = this.anchor;
    const quat = this._q.copy(st.quat).multiply(an.rel);
    const pos = this._p.copy(an.off).applyQuaternion(st.quat).add(st.pos);
    this._setWorld(this.target, pos, quat, an.scale);
  }

  _applyTwo() {
    const obj = this.target, an = this.anchor;
    const A = this.s[this.holding[0]], B = this.s[this.holding[1]];
    const v = this._v.copy(B.pos).sub(A.pos), d = v.length();
    const mid = this._mid.copy(A.pos).add(B.pos).multiplyScalar(0.5);
    if (an.d0 < 0.03 || d < 1e-6) return;
    const cfg = obj.userData.grab || {};
    let s = an.s0;
    if (cfg.scalable !== false) {
      s = an.s0 * (d / an.d0);
      const lo = (cfg.min || 0.001) * an.ps, hi = (cfg.max || 1e3) * an.ps; // local limits → world
      s = Math.min(hi, Math.max(lo, s));
    }
    const ratio = s / an.s0;
    const q = this._q.setFromUnitVectors(this._n0.copy(an.v0).normalize(), this._n1.copy(v).normalize());
    const quat = this._q2.copy(q).multiply(an.quat0);
    const pos = this._p.copy(an.pos0).sub(an.mid0).applyQuaternion(q).multiplyScalar(ratio).add(mid);
    this._setWorld(obj, pos, quat, s);
  }
}
