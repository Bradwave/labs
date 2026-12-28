// kit/xr/menu.js · the palm menu and the one input map of every XR lab (DESIGN.md §17)
//
// The menu card: Play/Pause (focal, or the lab's own focal action), Reset (turns into Undo for 5 s when the lab can
// undo), Window (show/hide the kit window; the menu stays open), Recentre, Labs (the list of XR labs: one press ends
// the session and opens the chosen lab, which offers to enter AR or VR again) and Exit (held 0.6 s, a frame filling). It opens above the left palm (palm towards the eyes and looked at for 0.3 s) or above a controller
// while B/Y is held, and it cannot get stuck: it closes when the palm turns away (0.15 s, with hysteresis), when the
// hand leaves tracking (0.3 s), when it pinches or grabs, after an action, on ✕, and for a controller on B/Y again.
//
// The input map (controllers): A/X = the focal action (Play), B/Y tap = Reset (Undo within 5 s), B/Y hold = the menu,
// thumbstick ↕ = the lab's main parameter (fine), ↔ = previous/next preset. Hands: palm up = the menu.
//
// PalmGate, HoldButton and StickMap are pure (tested in Node); XRMenu draws the card and needs THREE and a canvas.

import * as Slider from "./slider.js";
import { hasRay } from "./pointer.js";

// ---------- the palm gate ----------
// facing: the palm normal · the direction to the eyes; look: the gaze direction · the direction to the palm
export const PALM = { openAt: 0.75, closeAt: 0.45, look: 0.8, dwell: 0.3, away: 0.15, lost: 0.3 };
export class PalmGate {
  constructor(o) {
    this.o = Object.assign({}, PALM, o);
    this.open = false;
    this.upT = 0; // capped at dwell: holding the palm up longer does not keep the menu open longer
    this.awayT = 0;
    this.lostT = 0;
    this.latched = false; // closed by an action or ✕: the palm must turn away (or leave the view) before it reopens
  }
  // f: { tracked, facing, look, busy (pinching or grabbing) } → open
  update(dt, f) {
    const o = this.o;
    if (!f.tracked) {
      this.upT = this.awayT = 0;
      this.lostT += dt;
      if (this.lostT >= o.lost) this.open = this.latched = false;
      return this.open;
    }
    this.lostT = 0;
    if (this.open) {
      if (f.busy) this.open = false;
      else if (f.facing < o.closeAt) {
        this.awayT += dt;
        if (this.awayT >= o.away) this.open = false;
      } else this.awayT = 0;
      if (!this.open) this.upT = 0;
      return this.open;
    }
    if (this.latched && f.facing < o.closeAt) this.latched = false;
    const ok = !this.latched && !f.busy && f.facing > o.openAt && f.look > o.look;
    this.upT = ok ? Math.min(o.dwell, this.upT + dt) : 0;
    if (this.upT >= o.dwell) {
      this.open = true;
      this.upT = this.awayT = 0;
    }
    return this.open;
  }
  close() {
    if (this.open) this.latched = true;
    this.open = false;
    this.upT = this.awayT = 0;
  }
}

// ---------- a controller button: tap or hold ----------
// update(down, now) → { tap (released before ms), hold (once, at ms), progress 0–1 while held }
export class HoldButton {
  constructor(ms) {
    this.ms = ms || 600;
    this.t0 = 0;
    this.down = false;
    this.fired = false;
  }
  update(down, now) {
    const r = { tap: false, hold: false, progress: 0 };
    if (down && !this.down) {
      this.t0 = now;
      this.fired = false;
    }
    if (down && !this.fired) {
      r.progress = Math.min(1, (now - this.t0) / this.ms);
      if (r.progress >= 1) {
        r.hold = this.fired = true;
        r.progress = 0;
      }
    }
    if (!down && this.down && !this.fired) r.tap = true;
    this.down = down;
    return r;
  }
  reset() {
    this.down = this.fired = false;
  }
}

// ---------- the thumbstick ----------
// update(x, y) → { v: ↕ in −1…1 past a dead zone (up is +), flick: −1 / 1 once when pushed left / right }
export class StickMap {
  constructor(o) {
    this.dead = (o && o.dead) || 0.18;
    this.armed = true;
  }
  update(x, y) {
    const ay = Math.abs(y || 0),
      ax = Math.abs(x || 0);
    // a mostly sideways push does not also move the parameter
    const v = ay > this.dead && ay > ax * 0.8 ? -Math.sign(y) * (ay - this.dead) / (1 - this.dead) : 0;
    let flick = 0;
    if (this.armed && ax > 0.7 && ax > ay) {
      flick = Math.sign(x);
      this.armed = false;
    } else if (ax < 0.3) this.armed = true;
    return { v, flick };
  }
}

// ---------- the card ----------
export const CW = 600,
  CH = 430;
const CL = { pad: 20, gap: 14, headH: 82, rowY: [96, 262], bh: 150, x: 64 };
const colW = (CW - 2 * CL.pad - 2 * CL.gap) / 3;
const box = (col, row) => ({ x: CL.pad + col * (colW + CL.gap), y: CL.rowY[row], w: colW, h: CL.bh });
// icons the kit set does not have, in its style (24 × 24, square caps)
const MORE_ICONS = {
  window: '<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18"/>',
  exit: '<path d="M14 4H4v16h10"/><path d="M10 12h11M17 8l4 4-4 4"/>',
  undo: '<path d="M20 4v6h-6"/><path d="M19 10a8 8 0 1 0-2 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
};
// the list of XR labs: a wider card, 4 tiles across, the lab's own colours (opts.labs, from kit/xr/labs.js)
export const LW = 900;
const LL = { pad: 20, gap: 14, headH: 88, th: 118, cols: 4 };
const ltW = (LW - 2 * LL.pad - (LL.cols - 1) * LL.gap) / LL.cols;
export function listLayout(labs) {
  const items = [{ id: "back", x: LL.pad, y: 12, w: 64, h: 64 }, { id: "close", x: LW - LL.pad - 64, y: 12, w: 64, h: 64 }];
  const tiles = [...labs.map((l) => ({ id: "go:" + l.slug, lab: l })), { id: "home", home: true }];
  tiles.forEach((it, k) => {
    const col = k % LL.cols, row = Math.floor(k / LL.cols);
    items.push(Object.assign(it, { x: LL.pad + col * (ltW + LL.gap), y: LL.headH + row * (LL.th + LL.gap), w: ltW, h: LL.th }));
  });
  const rows = Math.ceil(tiles.length / LL.cols);
  return { items, h: LL.headH + rows * (LL.th + LL.gap) - LL.gap + LL.pad };
}
const pfont = (n) => `700 ${n}px "Space Mono", monospace`;
const val = (x) => (typeof x === "function" ? x() : x);
export const UNDO_MS = 5000,
  HOLD_MS = 600;

export class XRMenu {
  // opts: {
  //   palette: () => ({ C, name }) as for XRWindow, icon: kit.icon, t: kit strings, sound: kit sound, buzz(src, k, ms)
  //   sources: the lab's input sources ({ i, kind, handed, gp, pos, rayO, rayD, tip, pinch, eng, down, prevDown })
  //   hands: the XRHand groups, index-aligned with the sources (for the palm), hand: "left" (the hand that opens it)
  //   focal: { label(), icon(), run() → sound cue } (default none: then A/X does nothing and the slot shows Play
  //          off), reset() → an undo function or null, window: the XRWindow (Window shows or hides it),
  //   recentre(), end(): ends the session, home: where Labs goes ("../"),
  //   param(v, dt): the stick ↕ (v −1…1), preset(dir): the stick ↔, buttons: { a: true, b: true } (false: the lab's own)
  //   labs: the XR labs ([{ slug, name, bg, ink }], kit/xr/labs.js), here: this lab's slug, mode(): "ar" | "vr" (the
  //   session to offer in the next lab), note() → a line in the header (the code of the live view), navigate(url) (default: location.href = url)
  //   gp: { A: 4, B: 5, SX: 2, SY: 3 } (xr-standard on Quest Touch; unverified on the Quest)
  // }
  constructor(THREE, opts) {
    this.T = THREE;
    this.o = opts;
    this.GP = Object.assign({ A: 4, B: 5, SX: 2, SY: 3 }, opts.gp);
    this.gates = {};
    this.btnA = {};
    this.btnB = {};
    this.sticks = {};
    this.isOpen = false;
    this.owner = null; // the source that opened it (a hand or a controller)
    this.undo = null; // { fn, until }
    this.hold = null; // { s, id, t0, p }
    this.hover = null;
    this.sig = "";
    this.MPP = 0.22 / CW; // 22 cm wide: buttons 6.6 × 5.6 cm
    this.items = [
      { id: "focal", box: box(0, 0) },
      { id: "reset", box: box(1, 0) },
      { id: "window", box: box(2, 0) },
      { id: "recentre", box: box(0, 1) },
      { id: "labs", box: box(1, 1) },
      { id: "exit", box: box(2, 1), hold: true },
      { id: "close", box: { x: CW - CL.pad - CL.x, y: 10, w: CL.x, h: CL.x } },
    ];
    for (const it of this.items) Object.assign(it, it.box);

    const mk = opts.makeCanvas || (() => document.createElement("canvas"));
    this.canvas = mk();
    this.canvas.width = CW;
    this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.anisotropy = 4;
    this.group = new THREE.Group(); // stays at the origin: the card and the hold ring are placed in world space
    this.card = new THREE.Group();
    const w = CW * this.MPP,
      h = CH * this.MPP;
    this.mesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex }));
    const shadow = new THREE.Mesh(new THREE.PlaneBufferGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42 }));
    shadow.position.set(0.004, -0.004, -0.003);
    this.card.add(shadow, this.mesh);
    this.card.visible = false;
    // the ring that fills while B/Y is held, by the controller
    const seg = 48,
      pos = [];
    for (let k = 0; k < seg; k++) {
      const a0 = Math.PI / 2 - (k / seg) * Math.PI * 2,
        a1 = Math.PI / 2 - ((k + 1) / seg) * Math.PI * 2,
        r0 = 0.022,
        r1 = 0.03;
      const p = (r, a) => [r * Math.cos(a), r * Math.sin(a), 0];
      pos.push(...p(r0, a0), ...p(r1, a0), ...p(r1, a1), ...p(r0, a0), ...p(r1, a1), ...p(r0, a1));
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, transparent: true });
    this.ring = new THREE.Mesh(rg, this.ringMat);
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    // the list of XR labs (page "labs"): a second, wider card in the same place
    this.page = "menu";
    const lay = listLayout(opts.labs || []);
    this.lItems = lay.items;
    this.LH = lay.h;
    this.lCanvas = mk();
    this.lCanvas.width = LW;
    this.lCanvas.height = this.LH;
    this.lTex = new THREE.CanvasTexture(this.lCanvas);
    this.lTex.anisotropy = 4;
    this.LMPP = 0.34 / LW; // 34 cm wide: tiles 7.4 × 4.5 cm
    this.lMesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(LW * this.LMPP, this.LH * this.LMPP), new THREE.MeshBasicMaterial({ map: this.lTex }));
    const lShadow = new THREE.Mesh(new THREE.PlaneBufferGeometry(LW * this.LMPP, this.LH * this.LMPP), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42 }));
    lShadow.position.set(0.004, -0.004, -0.003);
    this.list = new THREE.Group();
    this.list.add(lShadow, this.lMesh);
    this.list.visible = false;
    this.card.add(this.list);
    this.group.add(this.card, this.ring);

    this._rc = new THREE.Raycaster();
    this._v = new THREE.Vector3();
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
  }

  // ---------- open and close ----------
  open(s) {
    this.isOpen = true;
    this.owner = s;
    this.card.visible = true;
    this.setPage("menu");
    this.snap = true;
    this.sig = "";
    this.o.sound("open");
  }
  close(latch) {
    if (!this.isOpen) return;
    if (this.owner && this.gates[this.owner.i]) {
      if (latch) this.gates[this.owner.i].close();
      else this.gates[this.owner.i].open = false;
    }
    this.isOpen = false;
    this.owner = null;
    this.card.visible = false;
    this.setPage("menu");
    this.hold = null;
    this.hover = null;
    this.o.sound("close");
  }
  setPage(p) {
    this.page = p;
    this.mesh.visible = p === "menu";
    this.mesh.parent.children.forEach((m) => {
      if (m !== this.list) m.visible = p === "menu";
    });
    this.list.visible = p === "labs";
    this.hover = null;
    this.hold = null;
    this.sig = "";
  }
  // the page that a ray or a fingertip meets: its mesh, size in px and metres per px, items
  cur() {
    return this.page === "labs"
      ? { mesh: this.lMesh, W: LW, H: this.LH, mpp: this.LMPP, items: this.lItems }
      : { mesh: this.mesh, W: CW, H: CH, mpp: this.MPP, items: this.items };
  }
  // when the session ends
  reset() {
    this.close(false);
    this.undo = null;
    this.ring.visible = false;
    this.gates = {};
    for (const k in this.btnA) this.btnA[k].reset();
    for (const k in this.btnB) this.btnB[k].reset();
  }

  // ---------- actions ----------
  undoLeft(now) {
    return this.undo && now < this.undo.until ? Math.ceil((this.undo.until - now) / 1000) : 0;
  }
  // Reset, or Undo while it lasts; returns the sound cue
  doReset(now) {
    if (this.undoLeft(now)) {
      const fn = this.undo.fn;
      this.undo = null;
      fn();
      return "on";
    }
    const u = this.o.reset ? this.o.reset() : null;
    this.undo = typeof u === "function" ? { fn: u, until: now + UNDO_MS } : null;
    return "off";
  }
  doFocal() {
    const f = this.o.focal;
    return f && f.run ? f.run() || "tap" : null;
  }
  press(id, s, now) {
    let cue = "tap";
    if (id === "focal") {
      cue = this.doFocal();
      this.close(true);
    } else if (id === "reset") cue = this.doReset(now); // stays open, so that Undo is in reach
    else if (id === "window") {
      const w = this.o.window;
      if (w) {
        w.visible = !w.visible;
        cue = w.visible ? "on" : "off";
      }
    } else if (id === "recentre") {
      if (this.o.recentre) this.o.recentre();
      this.close(true);
    } else if (id === "labs") {
      this.setPage("labs");
      cue = "page";
    } else if (id === "back") {
      this.setPage("menu");
      cue = "page";
    } else if (id.startsWith("go:") || id === "home" || id === "exit") {
      const slug = id.startsWith("go:") ? id.slice(3) : null;
      if (slug && slug === this.o.here) {
        this.setPage("menu"); // this lab: nothing to switch to
        cue = "tap";
      } else {
        this.close(true);
        const mode = this.o.mode ? this.o.mode() : null;
        const url = slug ? `../${slug}/${mode ? "?xr=" + mode : ""}` : id === "home" ? this.o.home || "../" : null;
        const go = this.o.navigate || ((u) => typeof location !== "undefined" && (location.href = u));
        Promise.resolve(this.o.end ? this.o.end() : null).then(() => url && go(url));
      }
    } else if (id === "close") {
      this.close(true);
      cue = null;
    }
    if (cue && id !== "close") this.o.sound(cue);
    if (s && s.kind === "controller") this.o.buzz(s, cue === "on" ? 0.6 : 0.35, cue === "on" ? 35 : 20);
    this.sig = "";
  }

  // ---------- once per frame: palm gates, controller buttons, placement ----------
  // head: { pos, quat } of the viewer (world)
  update(now, dt, head) {
    const S = this.o.sources;
    this.headQuat = head.quat;
    this._fwd.set(0, 0, -1).applyQuaternion(head.quat);
    let ringOn = false;
    for (const s of S) {
      if (s.kind === "hand") this.palm(s, dt, head);
      else if (s.kind === "controller" && s.gp && s.active) ringOn = this.buttons(s, now, dt) || ringOn;
      else if (this.owner === s && !s.active) this.close(false);
    }
    if (!ringOn) this.ring.visible = false;
    if (this.owner && !this.owner.active) {
      this.lostT = (this.lostT || 0) + dt;
      if (this.lostT > 0.3) this.close(false);
    } else this.lostT = 0;
    if (this.isOpen) this.place(dt, head);
    if (this.hold) {
      const h = this.hold;
      h.p = Math.min(1, (now - h.t0) / HOLD_MS);
      if (h.p >= 1) {
        this.hold = null;
        this.press(h.id, h.s, now);
      }
    }
    this.frame(now);
  }

  // the palm of one hand: normal, centre, and the gate
  palm(s, dt, head) {
    const want = this.o.hand || "left";
    if (s.handed && s.handed !== want) return;
    const g = this.gates[s.i] || (this.gates[s.i] = new PalmGate());
    const J = (this.o.hands && this.o.hands[s.i] && this.o.hands[s.i].joints) || {};
    const wr = J["wrist"],
      im = J["index-finger-metacarpal"],
      pm = J["pinky-finger-metacarpal"],
      mm = J["middle-finger-metacarpal"];
    const tracked = !!(s.active && wr && im && pm && mm && wr.visible && im.visible && pm.visible && mm.visible);
    let facing = 0,
      look = 0;
    if (tracked) {
      // palm normal: (index − pinky metacarpal) × (middle metacarpal − wrist), out of the palm (sign by hand)
      this._a.copy(im.position).sub(pm.position);
      this._b.copy(mm.position).sub(wr.position);
      this._n.crossVectors(this._a, this._b).normalize();
      if (s.handed === "left") this._n.negate();
      this._p.copy(mm.position).add(wr.position).multiplyScalar(0.5);
      this._v.copy(head.pos).sub(this._p).normalize();
      facing = this._n.dot(this._v);
      look = -this._v.dot(this._fwd);
      // kept on the source (menuC, menuN) for the placement; the lab's own fields are left alone
      s.menuC = s.menuC || new this.T.Vector3();
      s.menuN = s.menuN || new this.T.Vector3();
      s.menuC.copy(this._p);
      s.menuN.copy(this._n);
    }
    const busy = !!(s.pinch || s.fist || (s.eng && s.eng !== "ui"));
    const was = g.open;
    const open = g.update(dt, { tracked, facing, look, busy });
    if (open && !was && !(this.isOpen && this.owner && this.owner.kind === "controller")) this.open(s);
    if (!open && was && this.owner === s) this.close(false);
  }

  // A/X, B/Y and the stick of one controller; returns whether its hold ring shows
  buttons(s, now, dt) {
    const b = s.gp.buttons || [],
      ax = s.gp.axes || [],
      bt = this.o.buttons || {};
    const pressed = (k) => !!(b[k] && b[k].pressed);
    let ring = false;
    if (bt.a !== false) {
      const a = this.btnA[s.i] || (this.btnA[s.i] = new HoldButton(HOLD_MS));
      const ea = a.update(pressed(this.GP.A), now);
      if ((ea.tap || ea.hold) && this.o.focal) {
        const cue = this.doFocal();
        if (cue) this.o.sound(cue);
        this.o.buzz(s, 0.35, 20);
        this.sig = "";
      }
    }
    if (bt.b !== false) {
      const B = this.btnB[s.i] || (this.btnB[s.i] = new HoldButton(HOLD_MS));
      const eb = B.update(pressed(this.GP.B), now);
      if (eb.tap) {
        if (this.isOpen && this.owner === s) this.close(true);
        else {
          const cue = this.doReset(now);
          this.o.sound(cue);
          this.o.buzz(s, 0.35, 25);
          this.sig = "";
        }
      }
      if (eb.hold) {
        if (this.isOpen && this.owner === s) this.close(true);
        else {
          if (this.isOpen) this.close(false);
          this.open(s);
        }
        this.o.buzz(s, 0.5, 40);
      }
      // the ring fills by the controller (after a short moment, so a tap does not flash it)
      if (eb.progress > 0.15) {
        ring = true;
        const { C } = this.o.palette();
        this.ringMat.color.set(C.tile2);
        this.ring.geometry.setDrawRange(0, Math.ceil(eb.progress * 48) * 6);
        this.ring.position.copy(s.pos);
        this.ring.position.y += 0.07;
        this.ring.quaternion.copy(this.headQuat);
        this.ring.visible = true;
      }
    }
    if (!s.eng && (this.o.param || this.o.preset)) {
      const st = this.sticks[s.i] || (this.sticks[s.i] = new StickMap());
      const r = st.update(ax[this.GP.SX] || 0, ax[this.GP.SY] || 0);
      if (r.v && this.o.param) this.o.param(r.v, dt);
      if (r.flick && this.o.preset) {
        this.o.preset(r.flick);
        this.o.sound("tap");
        this.o.buzz(s, 0.3, 15);
      }
    }
    return ring;
  }

  // the card follows the palm (12 cm out of it), smoothed; opened by a controller it appears 14 cm above it and stays
  // there, so that the same controller can point at it; it always faces the head
  place(dt, head) {
    const s = this.owner;
    if (!s) return;
    if (s.kind === "hand" && s.menuC) this._target.copy(s.menuC).addScaledVector(s.menuN, 0.12);
    else if (!this.snap) this._target.copy(this.card.position);
    else if (s.pos) {
      this._target.copy(s.pos);
      this._target.y += 0.14;
    }
    const k = this.snap ? 1 : 1 - Math.exp(-dt * 14);
    this.snap = false;
    this.card.position.lerp(this._target, k);
    this.card.lookAt(head.pos);
  }

  // ---------- one source on the card ----------
  // Call for each active source before the lab's own handling; returns { hit } (hit.d: the ray's length) while the
  // source points at the card or pokes it (the lab skips it this frame), otherwise null. The hand that holds the menu
  // up does not press it (a controller that opened it does, with its ray). The other hand's beam and pinch press it too.
  handle(s, now) {
    if (!this.isOpen || (s === this.owner && s.kind === "hand")) return null;
    const P = this.cur();
    if (hasRay(s)) {
      s.menuZ = 1;
      this._rc.set(s.rayO, s.rayD);
      this._rc.far = 3;
      const h = this._rc.intersectObject(P.mesh)[0];
      if (!h || !h.uv) {
        if (this.hold && this.hold.s === s) this.hold = null;
        return null;
      }
      const it = this.itemAt(h.uv.x, h.uv.y);
      this.hover = it ? it.id : null;
      const rising = s.down && !s.prevDown;
      if (rising && it) {
        if (it.hold) this.hold = { s, id: it.id, t0: now, p: 0 };
        else this.press(it.id, s, now);
        s.eng = "ui";
      }
      if (this.hold && this.hold.s === s && (!s.down || !it || it.id !== this.hold.id)) this.hold = null;
      return { hit: { d: h.distance } };
    }
    if (s.kind === "hand" && s.tip && !s.pinch) {
      const l = P.mesh.worldToLocal(this._v.copy(s.tip)),
        w = (P.W * P.mpp) / 2,
        hh = (P.H * P.mpp) / 2;
      const inside = Math.abs(l.x) < w && Math.abs(l.y) < hh && l.z > -0.03 && l.z < 0.08;
      if (!inside) {
        if (this.hold && this.hold.s === s) this.hold = null;
        s.menuZ = 1;
        return null;
      }
      const it = this.itemAt(l.x / (2 * w) + 0.5, l.y / (2 * hh) + 0.5);
      this.hover = it ? it.id : null;
      if (it && (s.menuZ === undefined || s.menuZ > 0.025) && l.z <= 0.015) {
        if (it.hold) this.hold = { s, id: it.id, t0: now, p: 0 };
        else this.press(it.id, s, now);
      }
      if (this.hold && this.hold.s === s && (l.z > 0.03 || !it || it.id !== this.hold.id)) this.hold = null;
      s.menuZ = l.z;
      return { hit: { d: 0 } };
    }
    return null;
  }
  // what a ray meets on the card: its distance, or 0
  rayDist(o, d) {
    if (!this.isOpen) return 0;
    this._rc.set(o, d);
    this._rc.far = 3;
    const h = this._rc.intersectObject(this.cur().mesh)[0];
    return h ? h.distance : 0;
  }
  // a hand at the card: its fingertip within 10 cm in front of it (then it touches, and does not point)
  touching(s) {
    if (!this.isOpen) return false;
    const P = this.cur(),
      l = P.mesh.worldToLocal(this._v.copy(s.tip));
    return Math.abs(l.x) < (P.W * P.mpp) / 2 && Math.abs(l.y) < (P.H * P.mpp) / 2 && l.z > -0.04 && l.z < 0.1;
  }
  itemAt(u, v) {
    const P = this.cur(),
      px = u * P.W,
      py = (1 - v) * P.H;
    for (const it of P.items) if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) return it;
    return null;
  }

  // ---------- drawing ----------
  frame(now) {
    if (!this.isOpen) return;
    const f = this.o.focal,
      w = this.o.window;
    const s = [this.page, f ? val(f.label) + val(f.icon) : "", this.undoLeft(now), w ? w.visible : "", this.hover, this.hold ? this.hold.id + Math.round(this.hold.p * 20) : "", this.o.note ? this.o.note() : "",
      this.o.palette().name, this.o.t("kit.xr.menu")].join("|");
    if (s === this.sig) return;
    this.sig = s;
    if (this.page === "labs") {
      this.drawList();
      this.lTex.needsUpdate = true;
    } else {
      this.draw(now);
      this.tex.needsUpdate = true;
    }
  }
  icon(name) {
    return MORE_ICONS[name] || this.o.icon(name);
  }
  draw(now) {
    const c = this.canvas.getContext && this.canvas.getContext("2d");
    if (!c) return; // Node tests: no drawing
    const { C } = this.o.palette(),
      t = this.o.t,
      card = C.card || C.surface;
    c.fillStyle = card;
    c.fillRect(0, 0, CW, CH);
    c.strokeStyle = C.ink;
    c.lineWidth = 6;
    c.strokeRect(3, 3, CW - 6, CH - 6);
    c.textBaseline = "middle";
    // header: Menu and ✕
    Slider.drawIcon(c, this.icon("menu"), CL.pad + 4, 26, 30, C.ink);
    c.fillStyle = C.ink;
    c.font = pfont(28);
    c.textAlign = "left";
    c.fillText(t("kit.xr.menu"), CL.pad + 48, 42);
    // while the view is shared: the code, and how many follow
    const note = this.o.note ? this.o.note() : "";
    if (note) {
      c.font = pfont(24);
      c.textAlign = "right";
      c.fillText(note, CW - CL.pad - CL.x - 18, 43, 280);
      c.fillStyle = C.tile2;
      c.beginPath();
      c.arc(CW - CL.pad - CL.x - 38 - Math.min(280, c.measureText(note).width), 42, 9, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = C.ink;
      c.lineWidth = 3;
      c.stroke();
    }
    const f = this.o.focal,
      wv = this.o.window ? this.o.window.visible : false,
      u = this.undoLeft(now);
    const spec = {
      focal: f ? { label: val(f.label), ic: val(f.icon), focal: true } : { label: t("kit.xr.play"), ic: "play", off: true },
      reset: u ? { label: t("kit.xr.undo"), small: u + " s", ic: "undo", undo: true } : { label: t("kit.xr.reset"), ic: "reset" },
      window: { label: t("kit.xr.window"), ic: "window", on: wv, off: !this.o.window },
      recentre: { label: t("kit.xr.recentre"), ic: "target" },
      labs: { label: t("kit.xr.labs"), small: "XR ▸", ic: "grid" },
      exit: { label: t("kit.xr.exit"), small: t("kit.xr.hold"), ic: "exit" },
      close: { ic: "close" },
    };
    for (const it of this.items) this.drawBtn(c, it, spec[it.id], C, card);
  }
  drawList() {
    const c = this.lCanvas.getContext && this.lCanvas.getContext("2d");
    if (!c) return;
    const { C } = this.o.palette(),
      t = this.o.t,
      card = C.card || C.surface,
      H = this.LH;
    c.fillStyle = card;
    c.fillRect(0, 0, LW, H);
    c.strokeStyle = C.ink;
    c.lineWidth = 6;
    c.strokeRect(3, 3, LW - 6, H - 6);
    c.textBaseline = "middle";
    c.fillStyle = C.ink;
    c.font = pfont(30);
    c.textAlign = "left";
    c.fillText(t("kit.xr.labsXR"), LL.pad + 84, 46);
    for (const it of this.lItems) {
      if (it.id === "back" || it.id === "close") {
        this.drawBtn(c, it, { ic: it.id }, C, card);
        continue;
      }
      const here = it.lab && it.lab.slug === this.o.here,
        hov = this.hover === it.id,
        bg = it.home ? card : it.lab.bg,
        ink = it.home ? C.ink : it.lab.ink;
      // the tile: the lab's own colours (light palette, as on the landing page), the hard ink shadow of the kit
      c.fillStyle = C.ink;
      c.fillRect(it.x + 6, it.y + 6, it.w, it.h);
      c.fillStyle = bg;
      c.fillRect(it.x, it.y, it.w, it.h);
      c.strokeStyle = here ? C.tile2 : C.ink;
      c.lineWidth = hov || here ? 8 : 4;
      c.strokeRect(it.x + c.lineWidth / 2, it.y + c.lineWidth / 2, it.w - c.lineWidth, it.h - c.lineWidth);
      c.fillStyle = ink;
      c.textAlign = "center";
      if (it.home) {
        Slider.drawIcon(c, this.icon("home"), it.x + it.w / 2 - 18, it.y + 16, 36, ink);
        c.font = pfont(21);
        c.fillText(t("kit.xr.allLabs"), it.x + it.w / 2, it.y + 86, it.w - 16);
        continue;
      }
      // the name without "Lab XR" / "XR" (every tile is an XR lab), one line, as large as fits
      const name = it.lab.name.replace(/\s+(Lab\s+)?XR$/i, "");
      let fs = 30;
      c.font = pfont(fs);
      while (fs > 18 && c.measureText(name).width > it.w - 20) c.font = pfont((fs -= 2));
      c.fillText(name, it.x + it.w / 2, it.y + it.h / 2 - (here ? 12 : 0), it.w - 16);
      if (here) {
        c.font = '400 18px "Space Mono", monospace';
        c.fillText(t("kit.xr.here"), it.x + it.w / 2, it.y + it.h - 20, it.w - 16);
      }
    }
  }
  drawBtn(c, it, o, C, card) {
    const hov = !o.off && this.hover === it.id,
      fill = o.focal ? C.accent : o.undo ? C.tile2 : o.on ? C.ink : card,
      fg = o.focal ? C.onaccent : o.undo ? "#111" : o.on ? card : C.ink;
    c.save();
    if (o.off) c.globalAlpha = 0.4;
    if (o.focal) {
      c.fillStyle = C.ink;
      c.fillRect(it.x + 6, it.y + 6, it.w, it.h);
    }
    c.fillStyle = fill;
    c.fillRect(it.x, it.y, it.w, it.h);
    c.strokeStyle = C.ink;
    c.lineWidth = hov ? 8 : 4;
    c.strokeRect(it.x + c.lineWidth / 2, it.y + c.lineWidth / 2, it.w - c.lineWidth, it.h - c.lineWidth);
    const cx = it.x + it.w / 2;
    if (!o.label) Slider.drawIcon(c, this.icon(o.ic), cx - 15, it.y + it.h / 2 - 15, 30, fg);
    else {
      Slider.drawIcon(c, this.icon(o.ic), cx - 20, it.y + 24, 40, fg);
      c.fillStyle = fg;
      c.textAlign = "center";
      c.font = pfont(24);
      c.fillText(o.label, cx, it.y + 92, it.w - 16);
      if (o.small) {
        c.font = '400 19px "Space Mono", monospace';
        c.fillText(o.small, cx, it.y + 122, it.w - 16);
      }
    }
    // the hold ring: tile2, filling clockwise around the button from the top left
    if (this.hold && this.hold.id === it.id && this.hold.p > 0) {
      const p = this.hold.p,
        L = 2 * (it.w + it.h),
        x0 = it.x - 6,
        y0 = it.y - 6,
        w = it.w + 12,
        h = it.h + 12;
      c.strokeStyle = C.tile2;
      c.lineWidth = 8;
      c.setLineDash([p * L * 1.05, L * 2]);
      c.strokeRect(x0, y0, w, h);
      c.setLineDash([]);
    }
    c.restore();
  }
}
