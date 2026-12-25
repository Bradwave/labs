// kit/xr/fly.js · the free third-person camera of who follows a headset (spectator.js)
//
// W A S D or the arrows move (forward is where you look), Q and E go down and up, Shift is faster, a drag looks around,
// the wheel or two fingers go forward and back. On a touch screen a stick (bottom left) moves and ▲ ▼ (bottom right) go
// up and down, while a drag looks around.
//
// Three modes: "off", "ready" (the lab's own third person: the keys and the stick are there, and touching them calls
// onFly) and "fly" (this camera, and the lab does not see the drags on its canvas). flyStep is pure (tested in Node).

const SPEED = 1.3, FAST = 3; // m/s: a walk, and three times that with Shift
const EASE = 9; // 1/s, how quickly it starts and stops
const LOOK = 0.0045; // rad per pixel
const FAR = 25; // m from the headset: beyond this there is nothing to see
const TILT = 1.5; // rad, up and down

// s: { x, y, z, yaw, pitch, vx, vy, vz } · i: { right, up, fwd (−1…1), fast } · c: the centre or null. No allocation.
export function flyStep(s, i, dt, c) {
  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
  let r = i.right, f = i.fwd, u = i.up;
  const len = Math.hypot(r, u, f), k = (len > 1 ? 1 / len : 1) * SPEED * (i.fast ? FAST : 1);
  r *= k; f *= k; u *= k;
  // yaw 0 looks along −z, positive to the left; pitch positive up
  const tx = r * cy - f * sy * cp, ty = u + f * sp, tz = -r * sy - f * cy * cp;
  const a = 1 - Math.exp(-EASE * dt);
  s.vx += (tx - s.vx) * a;
  s.vy += (ty - s.vy) * a;
  s.vz += (tz - s.vz) * a;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  const ox = c ? c.x : 0, oy = c ? c.y : 1.5, oz = c ? c.z : 0;
  const d = Math.hypot(s.x - ox, s.y - oy, s.z - oz);
  if (d > FAR) {
    s.x = ox + ((s.x - ox) * FAR) / d;
    s.y = oy + ((s.y - oy) * FAR) / d;
    s.z = oz + ((s.z - oz) * FAR) / d;
  }
  return s;
}

const KEYS = {
  KeyW: ["fwd", 1], ArrowUp: ["fwd", 1], KeyS: ["fwd", -1], ArrowDown: ["fwd", -1],
  KeyD: ["right", 1], ArrowRight: ["right", 1], KeyA: ["right", -1], ArrowLeft: ["right", -1],
  KeyE: ["up", 1], KeyQ: ["up", -1],
};

export class FlyCamera {
  // o: { camera, canvas, host (positioned element for the stick), t, onFly() }
  constructor(THREE, o) {
    this.o = o;
    this.mode = "off";
    this.s = { x: 0, y: 1.5, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 };
    this.i = { right: 0, up: 0, fwd: 0, fast: false };
    this.e = new THREE.Euler(0, 0, 0, "YXZ");
    this.held = new Set();
    this.stick = { x: 0, y: 0 };
    this.lift = 0;
    this.push = 0; // m still to go forward: wheel and two fingers
    this.ptrs = new Map();
    this._ls = [];
    this._ui();
    // capture: before the lab's own shortcuts (some labs use S and W) and the drags on its canvas
    this._on(window, "keydown", (e) => this._key(e), true);
    this._on(window, "keyup", (e) => {
      this.held.delete(e.code);
      this.i.fast = e.shiftKey;
    }, true);
    this._on(window, "blur", () => this._still());
    this._on(document, "visibilitychange", () => this._still());
    for (const n of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) this._on(o.host, n, (e) => this._pointer(e), true);
    this._on(o.host, "wheel", (e) => this._wheel(e), { capture: true, passive: false });
  }
  _on(el, name, fn, opt) {
    el.addEventListener(name, fn, opt);
    this._ls.push(() => el.removeEventListener(name, fn, opt));
  }
  _still() {
    this.held.clear();
    this.ptrs.clear();
    this.stick.x = this.stick.y = this.lift = this.push = 0;
    this.i.fast = false;
    this._knob();
  }

  setMode(mode) {
    if (mode === this.mode) return;
    const from = this.mode;
    this.mode = mode;
    this.el.hidden = mode === "off";
    if (mode === "fly") {
      // from where the camera is now, with the horizon level
      const c = this.o.camera, s = this.s;
      this.e.setFromQuaternion(c.quaternion);
      s.x = c.position.x;
      s.y = c.position.y;
      s.z = c.position.z;
      s.yaw = this.e.y;
      s.pitch = Math.max(-TILT, Math.min(TILT, this.e.x));
      s.vx = s.vy = s.vz = 0;
      if (from === "off") this.push = -1.2; // out of the wearer's eyes: a step back, to see them
    } else this._still();
  }
  _fly() {
    if (this.mode === "ready") this.o.onFly();
  }

  // ---------- keyboard ----------
  _key(e) {
    if (this.mode === "off" || e.ctrlKey || e.metaKey || e.altKey) return;
    this.i.fast = e.shiftKey;
    const k = KEYS[e.code], at = e.target instanceof Element ? e.target : null;
    if (!k) return;
    if (at && at.closest("input, textarea, select, [contenteditable], dialog, [role=slider], [role=tab]")) return;
    // the arrows belong to a focused button (menus, tabs, groups); the letters do not
    if (e.code.startsWith("Arrow") && at && at !== document.body && at !== this.o.canvas) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.held.add(e.code);
    this._fly();
  }

  // ---------- drags on the canvas ----------
  _pointer(e) {
    if (this.mode !== "fly" || e.target !== this.o.canvas) return;
    e.stopImmediatePropagation();
    const P = this.ptrs;
    if (e.type === "pointerdown") {
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { this.o.canvas.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
      if (this.o.canvas.focus) this.o.canvas.focus({ preventScroll: true });
      return;
    }
    const p = P.get(e.pointerId);
    if (!p) return;
    if (e.type !== "pointermove") {
      P.delete(e.pointerId);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (P.size === 1) {
      // the scene follows the finger, as in the labs' own view
      this.s.yaw += dx * LOOK;
      this.s.pitch = Math.max(-TILT, Math.min(TILT, this.s.pitch + dy * LOOK));
    } else if (P.size === 2) {
      const q = [...P.entries()].find(([id]) => id !== e.pointerId)[1];
      this.push += (Math.hypot(e.clientX - q.x, e.clientY - q.y) - Math.hypot(p.x - q.x, p.y - q.y)) * 0.008;
    }
    p.x = e.clientX;
    p.y = e.clientY;
  }
  _wheel(e) {
    if (this.mode !== "fly" || e.target !== this.o.canvas) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    this.push = Math.max(-3, Math.min(3, this.push - px * 0.002));
  }

  // ---------- the stick and ▲ ▼ ----------
  _ui() {
    const t = this.o.t || ((k) => k);
    const el = (this.el = document.createElement("div"));
    el.className = "kit-fly";
    el.hidden = true;
    el.innerHTML =
      `<div class="stick" role="img" aria-label="${t("kit.xr.flyMove")}"><i></i></div>` +
      `<div class="lift"><button class="btn" type="button" data-u="1" aria-label="${t("kit.xr.flyUp")}">▲</button><button class="btn" type="button" data-u="-1" aria-label="${t("kit.xr.flyDown")}">▼</button></div>`;
    const base = (this.base = el.querySelector(".stick"));
    let id = null;
    const move = (e) => {
      const r = base.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      // a small dead zone, then finer near the centre
      const g = l < 0.12 ? 0 : Math.min(1, l);
      this.stick.x = x * g;
      this.stick.y = y * g;
      this._knob();
    };
    base.addEventListener("pointerdown", (e) => {
      if (id !== null) return;
      id = e.pointerId;
      base.setPointerCapture(id);
      e.preventDefault();
      this._fly();
      move(e);
    });
    base.addEventListener("pointermove", (e) => e.pointerId === id && move(e));
    const up = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.stick.x = this.stick.y = 0;
      this._knob();
    };
    base.addEventListener("pointerup", up);
    base.addEventListener("pointercancel", up);
    for (const b of el.querySelectorAll("[data-u]")) {
      b.addEventListener("pointerdown", (e) => {
        b.setPointerCapture(e.pointerId);
        this._fly();
        this.lift = +b.dataset.u;
      });
      for (const n of ["pointerup", "pointercancel"]) b.addEventListener(n, () => (this.lift = 0));
    }
    el.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press
    this.o.host.appendChild(el);
  }
  _knob() {
    const k = this.base && this.base.firstChild;
    if (k) k.style.transform = `translate(${this.stick.x * 60}%, ${this.stick.y * 60}%)`;
  }

  // once per frame, in "fly"
  update(dt, centre) {
    if (this.mode !== "fly") return;
    dt = Math.min(0.1, dt || 0.016);
    const i = this.i, s = this.s, c = this.o.camera;
    i.right = this.stick.x;
    i.fwd = -this.stick.y;
    i.up = this.lift;
    for (const code of this.held) i[KEYS[code][0]] += KEYS[code][1];
    if (this.push) {
      const d = this.push * (1 - Math.exp(-10 * dt)), cp = Math.cos(s.pitch);
      this.push = Math.abs(this.push) < 0.002 ? 0 : this.push - d;
      s.x -= d * Math.sin(s.yaw) * cp;
      s.y += d * Math.sin(s.pitch);
      s.z -= d * Math.cos(s.yaw) * cp;
    }
    flyStep(s, i, dt, centre);
    c.position.set(s.x, s.y, s.z);
    this.e.set(s.pitch, s.yaw, 0);
    c.quaternion.setFromEuler(this.e);
  }

  dispose() {
    for (const off of this._ls) off();
    this._ls.length = 0;
    this.el.remove();
  }
}
