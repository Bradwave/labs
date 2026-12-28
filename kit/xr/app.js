// kit/xr/app.js · the shell every XR lab runs in (DESIGN.md §17)
//
// What was copied into every XR lab, once: the controllers, grips and hands (read into one "source" each: kind,
// handedness, pinch, fingertip, ray, buttons), the rays, the controller pulse, the head pose, the WebXR session (the
// page's AR / VR / "Open on a headset" buttons, start, end, the `inxr` class), the palm menu (menu.js) with the lab
// switcher, the placement in front of the viewer, and the order of one input frame:
//
//   read the sources → the menu (palm, buttons, stick) → per source: the menu card, the window (window.js), grabbing
//   the window (its bar or header) or the stage (the lab's "base"), the lab's own objects → the grab controllers.
//
// A lab gives its scene, its window, its menu actions and a few hooks; it keeps its own maths, drawing and objects.
//
//   const xr = new XRApp(THREE, {
//     renderer, scene, camera, kit,                  // kit: { t, sound, showQR, icon }
//     page: { ar, vr, headset, note },               // the page's buttons (any can be missing) and the note for errors
//     share: () => url,                              // for the QR code of "Open on a headset"
//     palette: () => ({ C, name }),                  // as for XRWindow (also the colours of the hands and the beams)
//     win,                                           // the XRWindow (optional)
//     stage,                                         // the object the "base" grab moves and scales (optional)
//     menu: { focal, reset, param, preset, buttons }, // XRMenu options (menu.js); the rest is filled in here
//     here: "<slug>",                                // this lab, for the switcher
//     place(f),                                      // put the stage in front of the viewer: f = frame() (below)
//     beforeStart(mode),                             // inside the tap that starts a session (unlock audio here)
//     start(mode), end(),                            // after a session starts ("ar" | "vr") and after it ends
//     grab(s, r) → id | null,                        // on a press away from the window: what the source takes
//     move(s, dt),                                   // every frame, for a source that holds something (s.eng)
//     release(s) → keep,                             // when a source lets go; return true to keep s.eng (a drag)
//     near(p) → id | null,                           // what a free hand is near (for highlights; it also turns its beam off)
//     aim(s) → { id, d } | null,                     // what the beam meets among the lab's objects, d metres along it: the
//                                                    // cursor goes there, the id is highlighted as with near, and on a
//                                                    // press grab(s, r) finds it in s.target (set s.target.d in move)
//     direct(s) → bool,                              // a hand about to touch something near() does not tell (no beam)
//     shares(eng) → bool,                            // a second hand pressing on nothing joins this hold (default: base, panel)
//     after(near, dt),                               // after all sources: highlights, the lab's own grab controllers
//     sources,                                       // the lab's own sources (it reads them, draws its rays and hands and
//                                                    // runs its own input frame instead of xr.input: Force); default: the shell's
//     placeWindow: true,                             // false: place() leaves the window to the lab's place(f)
//   });
//   renderer.setAnimationLoop(() => { …; if (renderer.xr.isPresenting) xr.input(now, dt); …; xr.frame(now, n); … });
//
// Hands point too (pointer.js): thumb and index close to each other show a beam, closing them presses what it meets, in
// the window, on the menu card and on what the lab's aim() finds. s.aim says that the beam is on; hasRay(s) is true for
// a controller and for a hand that points. s.byRay stays true while the hold that began with the beam lasts.
//
// Sources: xr.SRC[i] = { i, kind: "hand" | "controller" | null, handed, active, gp, pos, quat, tip, rayO, rayD,
// pinch, down, prevDown, trig, grip, eng, aim, byRay, target }. The lab may add its own fields. Button indices are xr-standard
// (trigger 0, grip 1, A/X 4, B/Y 5, stick axes 2, 3) and **unverified on the Quest**.

import { GrabController, pinchUpdate } from "./grab.js";
import { HandJoints } from "./hands.js";
import { Beam, HandPointer, hasRay } from "./pointer.js";
import { startSession } from "./renderer.js";
import { XRMenu } from "./menu.js";
import { XR_LABS } from "./labs.js";
import { XRSender, XRSpectator } from "./spectator.js";
import { XRLive } from "./live.js";
import { setPrivacy, setQRAction } from "../kit.js";

export const GP = { TRIG: 0, GRIP: 1, A: 4, B: 5, SX: 2, SY: 3 };

// ?xr=ar|vr on arrival (the switcher of another lab sent us here): the session to offer at once
export function arrivalMode(search) {
  const m = /[?&]xr=(ar|vr)\b/.exec(search || "");
  return m ? m[1] : null;
}

export function arrivalSpectate(search) {
  const m = /[?&]spectate=(1|local)\b/.exec(search || "");
  return m ? m[1] : null;
}

export function arrivalUsbDebug(search) {
  return /[?&]debug=usb\b/.test(search || "");
}

const SHARES = (e) => e === "base" || e === "panel"; // the holds a second hand joins
const USB_LOCK_CHANNEL = "labs-xr-usb-lock";
const EXPECTED_DISCONNECTS = new Set(["user", "nav", "pagehide", "yielded", "connect-failed"]);

// a USB device with an ADB interface (class 0xff, subclass 0x42, protocol 0x01): a headset in developer mode
function hasAdb(d) {
  try {
    for (const c of d.configurations || [])
      for (const i of c.interfaces || [])
        for (const a of i.alternates || [])
          if (a.interfaceClass === 0xff && a.interfaceSubclass === 0x42 && a.interfaceProtocol === 0x01) return true;
  } catch (e) {
    /* a device that does not describe itself */
  }
  return false;
}

export class XRApp {
  constructor(THREE, o) {
    this.T = THREE;
    this.o = o;
    const { renderer, scene } = o;
    this.renderer = renderer;
    this.scene = scene;
    this.session = null;
    this.mode = null; // "ar" | "vr" while presenting
    this.placed = false;
    this.ok = {}; // isSessionSupported per mode
    this.checked = false;

    // ---------- sources ----------
    this.ctrls = [renderer.xr.getController(0), renderer.xr.getController(1)];
    this.grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];
    this.hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];
    const V = () => new THREE.Vector3();
    this.ownSources = !!o.sources;
    this.SRC = o.sources || [0, 1].map((i) => ({ i, kind: null, gp: null, handed: null, active: false, pos: V(), tip: V(), quat: new THREE.Quaternion(), rayO: V(), rayD: V(),
      pinch: false, down: false, prevDown: false, trig: false, grip: false, eng: null, tipZ: 1, raw: "", aim: false, byRay: false, target: null, hitD: 0 }));
    this.beams = [0, 1].map(() => new Beam(THREE, scene)); // a lab with its own sources drives them itself (Force)
    this.rays = this.beams.map((b) => b.mesh);
    this.pointers = [0, 1].map(() => new HandPointer(THREE));
    this._from = V();
    this._pal = "";
    if (!this.ownSources) [0, 1].forEach((i) => {
      scene.add(this.ctrls[i], this.grips[i], this.hands[i]);
      this.ctrls[i].addEventListener("connected", (e) => {
        const s = this.SRC[i];
        s.kind = e.data && e.data.hand ? "hand" : "controller";
        s.gp = (e.data && e.data.gamepad) || null;
        s.handed = (e.data && e.data.handedness) || null;
      });
      this.ctrls[i].addEventListener("disconnected", () => {
        const s = this.SRC[i];
        s.kind = null;
        s.gp = null;
        s.eng = null;
        s.active = false;
        this.pointers[i].reset(s);
      });
    });
    this.jointMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); // its colour is the dots' on the joints
    this.joints = this.ownSources ? [] : this.hands.map((h) => new HandJoints(THREE, h, this.jointMat));
    this._hf = V();
    this._hs = V();
    this._hu = V();
    this._hm = new THREE.Matrix4();

    // ---------- grabbing: the stage (the lab's "base") and the window (its bar or header) ----------
    this.stageGrab = new GrabController(THREE, {});
    this.winGrab = new GrabController(THREE, {});
    const gs = (p) => this.SRC.map((s) => ({ id: p + s.i, active: false, pinching: false, pos: s.pos, quat: s.quat }));
    this.stageSrc = gs("s");
    this.winSrc = gs("w");
    this._pickStage = () => o.stage;
    this._pickWin = () => o.win && o.win.group;
    this.nearMap = {};

    // ---------- spectator link: USB-C (Quest sender + lazy PC receiver) and the network (live.js) ----------
    this.sender = new XRSender(this);
    this.live = new XRLive(this);
    this.spectator = null;
    this.usbHeadset = false; // a headset plugged in over USB-C that this site may use (_probeUsb)
    this._usbDevices = [];
    this._usbLog = [];
    this._usbLogT0 = Date.now();
    this._usbReprobeTimer = 0;
    this._usbLock = null;
    this._tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    this._peerHolding = null;
    this._yieldWaiter = null;
    this._prevSpecStatus = "idle";
    this._followBtn = null;
    this._specBar = null;
    this._diagEl = null;
    this._diagTimer = 0;

    // ---------- the palm menu, with the lab switcher ----------
    const W = o.win;
    const pal = o.palette || (W && W.o.palette);
    const baseNav = (o.menu && o.menu.navigate) || ((u) => typeof location !== "undefined" && (location.href = u));
    this.menu = new XRMenu(THREE, Object.assign({
      palette: pal,
      icon: (o.kit && o.kit.icon) || (W && W.o.icon),
      t: (o.kit && o.kit.t) || (W && W.o.t),
      sound: (o.kit && o.kit.sound) || (W && W.o.sound) || (() => {}),
      buzz: (s, k, ms) => this.buzz(s, k, ms),
      sources: this.SRC,
      hands: this.hands,
      window: W || null,
      recentre: () => this.recentre(),
      end: () => this.session && this.session.end(),
      labs: o.labs || XR_LABS,
      here: o.here,
      mode: () => this.mode,
      note: () => this.live.note(),
    }, o.menu || {}, {
      navigate: (u) => {
        const m = /^\.\.\/([^/?#]+)\//.exec(u || "");
        if (m) this.sender.sendNav(m[1]);
        baseNav(u);
      },
    }));
    scene.add(this.menu.group);
    this.headPose = { pos: V(), quat: new THREE.Quaternion() };

    if (o.page) this.initPage();
  }

  get spectating() { return !!(this.spectator && this.spectator.active); }
  // the kit holds the camera (the wearer's eyes, or the free view): the lab leaves it alone
  get spectatingPov() { return !!(this.spectator && this.spectator.active && this.spectator.view !== "orbit"); }

  // Call once per animation frame: streams compact poses on the Quest, or applies remote poses on the PC.
  frameSync(now, dt, frameN) {
    if (this.renderer.xr.isPresenting) this.sender.tick(now);
    else if (this.spectator && this.spectator.active) this.spectator.applyFrame(now, dt, frameN);
  }

  repaintSpectator() {
    if (this.spectator && this.spectator.avatar) this.spectator.avatar.repaint();
  }

  // ---------- one source ----------
  readSource(s) {
    s.active = false;
    s.prevDown = s.down;
    s.down = false;
    if (s.kind === "hand") {
      const J = this.hands[s.i].joints || {};
      const th = J["thumb-tip"],
        ix = J["index-finger-tip"];
      if (!th || !ix || !th.visible || !ix.visible) return;
      s.pinch = pinchUpdate(s.pinch, th.position.distanceTo(ix.position));
      this.joints[s.i].update(this.headPose.pos, s.pinch);
      s.tip.copy(ix.position);
      s.pos.copy(th.position).add(ix.position).multiplyScalar(0.5);
      const wr = J["wrist"], mm = J["middle-finger-metacarpal"], im = J["index-finger-metacarpal"], pm = J["pinky-finger-metacarpal"];
      if (wr && mm && im && pm && wr.visible && mm.visible && im.visible && pm.visible) {
        const f = this._hf, sd = this._hs, u = this._hu;
        f.copy(mm.position).sub(wr.position).normalize();
        sd.copy(im.position).sub(pm.position);
        sd.addScaledVector(f, -sd.dot(f)).normalize();
        u.crossVectors(f, sd);
        s.quat.setFromRotationMatrix(this._hm.makeBasis(sd, u, f));
      }
      s.down = s.pinch;
      s.active = true;
      s.raw = "hand pinch=" + s.pinch;
    } else if (s.kind === "controller" && s.gp) {
      const b = s.gp.buttons || [];
      s.trig = !!(b[GP.TRIG] && b[GP.TRIG].pressed);
      s.grip = !!(b[GP.GRIP] && b[GP.GRIP].pressed);
      this.grips[s.i].getWorldPosition(s.pos);
      this.grips[s.i].getWorldQuaternion(s.quat);
      this.ctrls[s.i].getWorldPosition(s.rayO);
      s.rayD.set(0, 0, -1).transformDirection(this.ctrls[s.i].matrixWorld);
      s.tip.copy(s.rayO).addScaledVector(s.rayD, 0.03);
      s.down = s.trig || s.grip;
      s.active = this.grips[s.i].visible !== false;
      s.raw = `ctrl btn[${b.map((x, k) => (x && x.pressed ? k : "")).filter((x) => x !== "").join(",")}]`;
    }
  }
  readSources() {
    this.head(); // the dots of the hands face it
    for (const s of this.SRC) this.readSource(s);
  }
  // Is this hand pointing? (pointer.js) Called after the menu, before anything reads the source. Whatever is within
  // reach comes first: near the window, the card or one of the lab's objects the hand touches, and its beam is off (the
  // stage as a whole, "base", is the exception: it can be large, so a beam on the window or the card wins over it).
  point(s, dt) {
    const o = this.o, W = o.win, P = this.pointers[s.i];
    s.nid = undefined;
    if (s.kind !== "hand") return;
    if (!s.active) return P.reset(s);
    const J = this.hands[s.i].joints;
    P.read(s, this.ctrls[s.i], J, dt);
    const held = !!(s.byRay && s.eng);
    let block = !!s.eng && !held;
    if (!held && !block) {
      const shares = o.shares || SHARES, menu = this.menu;
      const other = this.SRC.find((x) => x !== s && x.eng && shares(x.eng));
      block = !!other || (menu.isOpen && menu.owner === s) || menu.touching(s) || (W ? W.touching(s) : false) || !!(o.direct && o.direct(s));
      if (!block && o.near) {
        s.nid = o.near(s.pos);
        if (s.nid) block = s.nid !== "base" || !(menu.rayDist(s.rayO, s.rayD) || (W && W.rayHit(s.rayO, s.rayD)));
      }
    }
    P.update(s, J, this.headPose.pos, dt, block, held);
    s.raw = "hand pinch=" + s.pinch + " aim=" + s.aim;
  }
  // the hands and the beams in the lab's colours
  paint() {
    const p = this.o.palette || (this.o.win && this.o.win.o.palette);
    if (!p) return;
    const { C, name } = p(), key = name + this.mode + C.ink + C.accent;
    if (key === this._pal) return;
    this._pal = key;
    const c = { fill: C.card || C.surface, ink: C.ink, dot: C.accent, lit: C.tile2 };
    this.jointMat.color.set(C.accent);
    for (const j of this.joints) j.paint(c);
    for (const b of this.beams) b.paint(c);
  }
  // the beam of each source, after all of them have been read: from the controller's nose or from between the fingers
  drawBeams(dt) {
    for (const s of this.SRC) {
      const hand = s.kind === "hand", b = this.beams[s.i];
      const from = hand ? this._from.copy(s.pos).addScaledVector(s.rayD, 0.012) : s.rayO;
      b.update(dt, s.active && hasRay(s), from, s.rayO, s.rayD, s.hitD, s.down, this.headPose.pos, hand ? 0.7 : 1.2);
    }
  }
  // a controller pulse (k 0–1, ms); nothing on hands or where haptics are missing
  buzz(s, k, ms) {
    const gp = s && s.gp;
    if (!gp || s.kind !== "controller") return;
    try {
      const a = gp.hapticActuators && gp.hapticActuators[0];
      if (a && a.pulse) a.pulse(k, ms);
    } catch (e) {
      /* not supported */
    }
  }
  // the viewer's head (world), the XR camera while presenting
  head() {
    const xc = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera(this.o.camera) : this.o.camera;
    xc.getWorldPosition(this.headPose.pos);
    xc.getWorldQuaternion(this.headPose.quat);
    return this.headPose;
  }
  // the viewer's frame on the floor: head position, the flat forward direction d, its left, the yaw th, eye height hy
  frame() {
    const T = this.T, h = this.head();
    const d = new T.Vector3(0, 0, -1).applyQuaternion(h.quat);
    d.y = 0;
    if (d.lengthSq() < 1e-6) d.set(0, 0, -1);
    d.normalize();
    return { pos: h.pos.clone(), d, left: new T.Vector3(d.z, 0, -d.x), right: new T.Vector3(-d.z, 0, d.x), th: Math.atan2(-d.x, -d.z), hy: Math.max(1.0, h.pos.y) };
  }
  // the kit window's place in every lab: to the left, 0.72 m out and 0.45 m ahead, turned towards the viewer, tilted back
  placeWindow(f) {
    const w = this.o.win;
    if (!w) return;
    const g = w.group;
    g.rotation.set(-0.35, f.th + 0.5, 0);
    g.scale.setScalar(1);
    g.position.copy(f.pos).addScaledVector(f.d, 0.45).addScaledVector(f.left, 0.72);
    g.position.y = Math.max(0.6, f.hy - 0.45);
    w.invalidate();
  }
  place() {
    const f = this.frame();
    if (this.o.place) this.o.place(f);
    if (this.o.placeWindow !== false) this.placeWindow(f);
    this.placed = true;
  }
  recentre() {
    this.place();
    if (this.o.win) this.o.win.visible = true;
  }

  // ---------- one input frame (call while presenting) ----------
  input(now, dt) {
    const o = this.o, W = o.win, menu = this.menu;
    if (!this.placed) this.place();
    this.readSources();
    this.paint();
    menu.update(now, dt, this.headPose);
    const near = (this.nearMap = {});
    if (W) W.hover = null;
    let nearBar = false;
    for (const s of this.SRC) {
      s.hitD = 0;
      this.point(s, dt);
      if (!s.active) {
        if (W) W.release(s);
        s.eng = s.target = null;
        s.byRay = false;
        continue;
      }
      if (!s.eng) s.target = null;
      const ray = hasRay(s), press = s.down && !s.prevDown;
      if (press) s.byRay = false;
      // the menu card first: a ray or a fingertip on it touches nothing else
      const mr = menu.handle(s, now);
      if (mr) {
        if (ray) s.hitD = Math.max(0.05, mr.hit.d);
        if (press && ray) s.byRay = true;
        if (!s.down && s.eng === "ui") s.eng = null;
        continue;
      }
      const r = W ? W.handle(s) : { hit: null, it: null, rising: s.down && !s.prevDown };
      if (ray && r.hit) s.hitD = r.hit.d;
      else if (ray && !s.eng && o.aim && !(s.nid === undefined && o.near ? (s.nid = o.near(s.pos)) : s.nid)) {
        s.target = o.aim(s) || null; // an object of the lab, when nothing is within reach
        if (s.target) s.hitD = s.target.d;
      }
      if (press && ray) s.byRay = !!(r.hit || s.target);
      if (r.busy) continue;
      if (r.rising && !s.eng) {
        if (W && W.group.visible && (W.nearBar(s.pos) || (r.hit && !r.it && W.inHead(r.hit)))) {
          s.eng = "panel";
          this.buzz(s, 0.45, 35);
        } else {
          const id = o.grab ? o.grab(s, r) : null;
          if (id) {
            s.eng = id;
            this.buzz(s, 0.5, 40);
          } else {
            // the second hand joins the first: it scales the stage, the window (or what the lab's shares() allows)
            const shares = o.shares || SHARES;
            const other = this.SRC.find((x) => x !== s && x.eng && shares(x.eng));
            if (other) s.eng = other.eng;
          }
        }
      }
      if (!s.down && s.eng) {
        const keep = o.release ? o.release(s) : false;
        if (!keep) s.eng = s.target = null;
      }
      if (s.eng && o.move) o.move(s, dt);
      if (s.eng && s.target) s.hitD = s.target.d;
      if (!s.eng && !s.down) {
        const id = s.nid !== undefined ? s.nid : o.near ? o.near(s.pos) : null;
        if (id) near[id] = true;
        else if (s.target) near[s.target.id] = true;
        else if (W && W.group.visible && W.nearBar(s.pos)) nearBar = true;
      }
      if (s.eng === "panel") nearBar = true;
      else if (s.eng) near[s.eng] = true;
    }
    for (let k = 0; k < this.SRC.length; k++) {
      const s = this.SRC[k];
      this.stageSrc[k].active = this.winSrc[k].active = s.active;
      this.stageSrc[k].pinching = s.eng === "base";
      this.winSrc[k].pinching = s.eng === "panel";
    }
    if (o.stage) this.stageGrab.update(this.stageSrc, dt, this._pickStage);
    if (W) {
      this.winGrab.update(this.winSrc, dt, this._pickWin);
      W.setBarHot(nearBar);
    }
    this.drawBeams(dt);
    if (o.after) o.after(near, dt);
  }
  // the window and the menu card redraw themselves when needed (call every frame while presenting)
  frameDraw(now, n) {
    if (this.o.win) this.o.win.frame(now, n);
  }

  // ---------- the page: AR / VR / "Open on a headset" / USB-C "Follow headset", the session ----------
  initPage() {
    const p = this.o.page, kit = this.o.kit, t = kit.t;
    if (p.ar) p.ar.addEventListener("click", () => this.start("ar"));
    if (p.vr) p.vr.addEventListener("click", () => this.start("vr"));
    const usb = typeof navigator !== "undefined" && navigator.usb ? navigator.usb : null;
    // "Open on a headset" (and Settings → Show QR code): the QR code; with WebUSB the same dialog offers to pair a
    // headset over USB-C the first time (the page cannot see a headset it was never allowed to, so the Follow button
    // cannot appear on its own until then)
    const qrAction = () =>
      usb && !this.usbHeadset && !(this.ok.ar || this.ok.vr)
        ? { label: t("kit.xr.pair"), note: t("kit.xr.pairNote"), icon: "usb", run: () => this.startSpectate(false) }
        : null;
    setQRAction(qrAction);
    if (p.headset)
      p.headset.addEventListener("click", () => {
        if (!kit.showQR) return;
        if (usb) this._probeUsb("qr-open");
        const url = this.o.share ? this.o.share() : location.href;
        const action = qrAction();
        kit.showQR(url, action ? { action } : {});
      });
    if (p.headset && p.headset.parentNode && typeof document !== "undefined" && usb) {
      const b = document.createElement("button");
      b.className = "btn";
      b.type = "button";
      b.id = "followBtn";
      b.hidden = true;
      b.innerHTML = `${kit.icon ? kit.icon("usb") : ""}<span class="lbl"></span>`;
      b.addEventListener("click", () => (this.spectating && this.spectator.link !== "net" ? this.stopSpectate() : this.startSpectate("auto")));
      p.headset.parentNode.insertBefore(b, p.headset.nextSibling);
      this._followBtn = b;
      // shown only while a headset is plugged in (one this browser was already allowed to use) or followed
      usb.addEventListener("connect", () => {
        this._logUsb("info", "usb-connect-event");
        this._probeUsb("connect");
        // Quest often finishes switching from charging/MTP to ADB mode ~1 s after USB attach.
        clearTimeout(this._usbReprobeTimer);
        this._usbReprobeTimer = setTimeout(() => this._probeUsb("connect-delayed"), 1200);
      });
      usb.addEventListener("disconnect", () => {
        this._logUsb("info", "usb-disconnect-event");
        this._probeUsb("disconnect");
      });
      if (typeof window !== "undefined") {
        window.addEventListener("focus", () => this._probeUsb("focus"));
        window.addEventListener("pagehide", () => this._onPageHide());
      }
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) this._probeUsb("visible");
      });
      this._initUsbLock();
      this._probeUsb("init");
    }
    this.live.init(this._followBtn || p.headset);
    if (this.live.btn) setPrivacy("kit.privacyLive");
    const usbDebug =
      (typeof location !== "undefined" && arrivalUsbDebug(location.search)) ||
      (typeof localStorage !== "undefined" && (() => { try { return localStorage.getItem("labs.xr.debug") === "1"; } catch (e) { return false; } })());
    if (usbDebug && typeof document !== "undefined") this._enableUsbDiag();
    const arrive = typeof location !== "undefined" ? arrivalMode(location.search) : null;
    const specArrive = typeof location !== "undefined" ? arrivalSpectate(location.search) : null;
    (async () => {
      if (typeof navigator !== "undefined" && navigator.xr && navigator.xr.isSessionSupported) {
        for (const m of ["ar", "vr"]) {
          try {
            this.ok[m] = await navigator.xr.isSessionSupported("immersive-" + m);
          } catch (e) {
            this.ok[m] = false;
          }
        }
      }
      this.checked = true;
      this.syncButtons();
      if (arrive && this.ok[arrive]) {
        this.offer(arrive);
        this.live.resume();
      } else if (specArrive && !(this.ok.ar || this.ok.vr)) {
        try {
          history.replaceState(null, "", location.pathname + location.search.replace(/[?&]spectate=(1|local)\b/, "").replace(/^&/, "?") + location.hash);
        } catch (e) { /* ignore */ }
        if (specArrive === "local") this.startSpectateLocal();
        else this.startSpectate(true);
      } else this.live.resume();
    })();
    void t;
  }
  _logUsb(level, msg, data) {
    const dt = ((Date.now() - this._usbLogT0) / 1000).toFixed(1);
    const entry = { t: dt, level, msg, data: data || null };
    this._usbLog.push(entry);
    if (this._usbLog.length > 40) this._usbLog.shift();
    if (this._diagEl) this._renderUsbDiag();
  }
  _initUsbLock() {
    if (this._usbLock || typeof BroadcastChannel === "undefined") return;
    try {
      const ch = new BroadcastChannel(USB_LOCK_CHANNEL);
      ch.onmessage = (e) => {
        const m = e && e.data;
        if (!m || m.from === this._tabId) return;
        if (m.t === "query") {
          if (this.spectating && this.spectator.link === "usb") ch.postMessage({ t: "held", from: this._tabId, lab: this.o.here || "" });
        } else if (m.t === "held" || m.t === "claimed") {
          this._peerHolding = { id: m.from, lab: m.lab || "" };
          this._logUsb("info", "peer-usb-" + m.t, { lab: m.lab });
        } else if (m.t === "released") {
          if (this._peerHolding && this._peerHolding.id === m.from) this._peerHolding = null;
        } else if (m.t === "yield") {
          if (this.spectating && this.spectator.link === "usb") {
            this._logUsb("info", "usb-yielding-to-peer", { to: m.from, lab: m.lab });
            this.stopSpectate("yielded").finally(() => {
              try { ch.postMessage({ t: "yielded", from: this._tabId, to: m.from }); } catch (err) { /* ignore */ }
            });
          }
        } else if (m.t === "yielded" && m.to === this._tabId && this._yieldWaiter) {
          const resolve = this._yieldWaiter;
          this._yieldWaiter = null;
          resolve(true);
        }
      };
      this._usbLock = ch;
      ch.postMessage({ t: "query", from: this._tabId });
    } catch (e) { /* BroadcastChannel unavailable */ }
  }
  _postUsbLock(msg) {
    if (!this._usbLock) return;
    try { this._usbLock.postMessage(Object.assign({ from: this._tabId, lab: this.o.here || "" }, msg)); } catch (e) { /* ignore */ }
  }
  _requestPeerYield(timeoutMs = 500) {
    if (!this._usbLock) return Promise.resolve(false);
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (this._yieldWaiter === finish) this._yieldWaiter = null;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      this._yieldWaiter = finish;
      this._postUsbLock({ t: "yield" });
    });
  }
  _onPageHide() {
    clearTimeout(this._usbReprobeTimer);
    if (this._diagTimer) { clearInterval(this._diagTimer); this._diagTimer = 0; }
    if (this.spectator && (this.spectator.active || this.spectator.host)) {
      this._logUsb("info", "pagehide-release");
      this.spectator.disconnect("pagehide");
    }
    this._postUsbLock({ t: "released" });
    if (this._usbLock) {
      try { this._usbLock.close(); } catch (e) { /* ignore */ }
      this._usbLock = null;
    }
  }
  // Is a headset plugged in over USB-C? Only devices this site was allowed to use (a first pairing goes through the
  // "Open on a headset" dialog) are listed; an ADB interface (class ff/42/01) is what the follow link talks to.
  async _probeUsb(source = "probe") {
    let found = false;
    let summary = [];
    try {
      const list = await navigator.usb.getDevices();
      summary = list.map((d) => ({
        name: d.productName || d.manufacturerName || "USB",
        adb: hasAdb(d),
        opened: !!d.opened,
        cfgs: (d.configurations || []).length,
      }));
      found = summary.some((s) => s.adb);
    } catch (e) {
      found = false;
    }
    this._usbDevices = summary;
    const changed = found !== this.usbHeadset;
    if (changed || source === "init" || source === "connect" || source === "disconnect" || source === "manual") {
      this._logUsb("info", "probe-" + source, { found, devices: summary });
    }
    if (changed) {
      this.usbHeadset = found;
      this.syncButtons();
    } else if (this._diagEl) {
      this._renderUsbDiag();
    }
    return found;
  }
  // Snapshot of WebUSB/spectator diagnostics (useful from DevTools or ?debug=usb)
  usbDiag() {
    const sp = this.spectator;
    const isPwa = typeof matchMedia !== "undefined" && (matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: minimal-ui)").matches);
    return {
      mode: isPwa ? "pwa" : "browser",
      origin: typeof location !== "undefined" ? location.origin : "",
      lab: this.o.here || "",
      webusb: typeof navigator !== "undefined" && !!navigator.usb,
      usbHeadset: this.usbHeadset,
      devices: this._usbDevices,
      status: sp ? sp.status : "idle",
      lastReason: sp ? sp.lastReason : null,
      peerHolding: this._peerHolding,
      poseCount: sp ? sp.poseCount : 0,
      lastPoseAgeMs: sp && sp.lastPoseAt ? Date.now() - sp.lastPoseAt : null,
      stats: sp && sp.host ? sp.host.stats : null,
      log: this._usbLog.slice(),
    };
  }
  _enableUsbDiag() {
    if (this._diagEl || typeof document === "undefined") return;
    const host = (this.renderer && this.renderer.domElement && this.renderer.domElement.parentElement) || document.body;
    const el = document.createElement("div");
    el.className = "kit-xr-diag";
    el.innerHTML =
      `<div class="hdr"><b>USB-C Diag</b><span class="grow"></span>` +
      `<button class="btn" type="button" data-d="probe">Re-probe</button>` +
      `<button class="btn" type="button" data-d="copy">Copy</button>` +
      `<button class="btn" type="button" data-d="close">✕</button></div>` +
      `<pre class="body"></pre>`;
    el.querySelector('[data-d="probe"]').addEventListener("click", () => this._probeUsb("manual"));
    el.querySelector('[data-d="copy"]').addEventListener("click", () => {
      const txt = JSON.stringify(this.usbDiag(), null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
    });
    el.querySelector('[data-d="close"]').addEventListener("click", () => {
      clearInterval(this._diagTimer);
      this._diagTimer = 0;
      el.remove();
      this._diagEl = null;
    });
    host.appendChild(el);
    this._diagEl = el;
    this._renderUsbDiag();
    this._diagTimer = setInterval(() => this._renderUsbDiag(), 500);
  }
  _renderUsbDiag() {
    if (!this._diagEl) return;
    const d = this.usbDiag();
    const s = d.stats;
    const lines = [
      `${d.mode.toUpperCase()} · ${d.origin} · ${d.lab}`,
      `state: ${d.status}${d.lastReason ? ` (${d.lastReason})` : ""} · headset: ${d.usbHeadset} · peer: ${d.peerHolding ? d.peerHolding.lab || "yes" : "none"}`,
      `devices(${d.devices.length}): ${d.devices.map((x) => `${x.name}[adb=${x.adb ? 1 : 0},open=${x.opened ? 1 : 0}]`).join(", ") || "none"}`,
      s ? `usb rx=${s.rxPackets}p/${s.rxBytes}B tx=${s.txPackets}p/${s.txBytes}B ws=${s.wsMsgs} ping=${s.pings}/${s.pongs} pose=${d.poseCount}${d.lastPoseAgeMs != null ? ` (${d.lastPoseAgeMs}ms ago)` : ""}` : `poses=${d.poseCount}`,
      "---",
      ...d.log.slice(-10).map((e) => `[+${e.t}s] ${e.level} ${e.msg}${e.data ? " " + JSON.stringify(e.data) : ""}`),
    ];
    this._diagEl.querySelector(".body").textContent = lines.join("\n");
  }
  syncButtons() {
    const p = this.o.page;
    if (!p) return;
    const t = this.o.kit.t;
    for (const m of ["ar", "vr"]) {
      const b = p[m];
      if (!b) continue;
      b.hidden = !this.ok[m]; // an entry that cannot work here is not shown
      b.disabled = !!this.session && this.mode !== m;
      const l = b.querySelector(".lbl") || b;
      l.textContent = t(this.mode === m ? "kit.xr.leave" : "kit.xr." + m);
    }
    const isDesktop = this.checked && !(this.ok.ar || this.ok.vr);
    if (p.headset) p.headset.hidden = !isDesktop; // no headset here: the QR code
    if (this._followBtn) {
      const on = this.spectating && this.spectator.link !== "net";
      this._followBtn.hidden = !(on || (isDesktop && this.usbHeadset));
      this._followBtn.classList.toggle("on", on);
      this._followBtn.setAttribute("aria-pressed", String(on));
      const l = this._followBtn.querySelector(".lbl");
      if (l) l.textContent = t(on ? "kit.xr.unfollow" : "kit.xr.follow");
    }
    this.live.sync();
    this._syncSpecBar();
  }
  _ensureSpectator() {
    if (this.spectator) return this.spectator;
    this.spectator = new XRSpectator(this, {
      onLog: (level, msg, data) => this._logUsb(level, msg, data),
      onStatus: (st, detail) => {
        const prev = this._prevSpecStatus;
        this._prevSpecStatus = st;
        this._logUsb("info", "spec-status", { from: prev, to: st, detail: typeof detail === "string" ? detail : (detail && detail.message) || null });
        if (this.spectator.link === "net") {
          this.live.onSpectator(st, detail);
        } else if (st === "waiting" || st === "live") {
          this._postUsbLock({ t: "claimed" });
        } else if (st === "idle") {
          this._postUsbLock({ t: "released" });
          const t = this.o.kit.t, toast = this.o.kit.toast;
          if (detail === "yielded" && toast) {
            toast(t("kit.xr.usbYielded"), { kind: "info", ms: 3500 });
          } else if (typeof detail === "string" && !EXPECTED_DISCONNECTS.has(detail) && (prev === "waiting" || prev === "live")) {
            const msg = t("kit.xr.usbDropped", { msg: detail });
            if (toast) toast(msg, { kind: "warn", ms: 5000 });
            else if (this.o.page && this.o.page.note) this.o.page.note.textContent = msg;
          }
        }
        this._syncSpecBar();
        this.syncButtons();
      },
      onView: (v) => {
        this._syncSpecBar();
        // once per page, and only where there is a keyboard: on a touch screen the stick says it
        if (v === "free" && !this._flyTold && this.o.kit.toast && !matchMedia("(pointer: coarse)").matches) {
          this._flyTold = true;
          this.o.kit.toast(this.o.kit.t("kit.xr.freeTip"), { ms: 6000 });
        }
      },
    });
    return this.spectator;
  }
  _ensureSpecBar() {
    if (this._specBar || typeof document === "undefined") return this._specBar;
    const host = (this.renderer && this.renderer.domElement && this.renderer.domElement.parentElement) || document.body;
    const bar = document.createElement("div");
    bar.className = "kit-xr-spec";
    bar.hidden = true;
    const ic = (this.o.kit && this.o.kit.icon) || (() => "");
    bar.innerHTML = `<span class="dot" aria-hidden="true"></span><span class="st"></span>` +
      `<div class="seg small" role="group"><button type="button" data-v="pov"></button><button type="button" data-v="orbit"></button><button type="button" data-v="free"></button></div>` +
      `<button class="btn" type="button" data-act="code">${ic("qr")}</button>` +
      `<button class="btn" type="button" data-act="stop">${ic("close")}<span class="lbl"></span></button>`;
    const sound = (this.o.kit && this.o.kit.sound) || (() => {});
    bar.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => {
      if (this.spectator) { this.spectator.setView(b.dataset.v); sound("on"); }
    }));
    bar.querySelector('[data-act="stop"]').addEventListener("click", () => { sound("off"); this.stopSpectate(); });
    bar.querySelector('[data-act="code"]').addEventListener("click", () => this.live.open());
    host.appendChild(bar);
    this._specBar = bar;
    return bar;
  }
  _syncSpecBar() {
    const bar = this._specBar;
    if (!bar) return;
    const sp = this.spectator, t = this.o.kit.t;
    const show = !!(sp && sp.status !== "idle");
    bar.hidden = !show;
    if (!show) return;
    const net = sp.link === "net";
    bar.dataset.st = sp.status;
    bar.querySelector(".st").textContent = t("kit.xr." + (net && sp.status === "connecting" ? "netConnecting" : sp.status));
    for (const b of bar.querySelectorAll("[data-v]")) {
      const v = b.dataset.v, on = sp.view === v;
      b.textContent = t("kit.xr." + (v === "orbit" ? "third" : v));
      b.title = v === "free" ? t("kit.xr.freeTip") : "";
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
    const code = bar.querySelector('[data-act="code"]');
    code.hidden = !net || sp.status === "connecting";
    code.title = t("kit.xr.code");
    code.setAttribute("aria-label", code.title);
    const stop = bar.querySelector('[data-act="stop"]');
    stop.querySelector(".lbl").textContent = t("kit.xr.unfollow");
    stop.setAttribute("aria-label", t("kit.xr.unfollow"));
  }
  async startSpectate(mode = false) {
    if (this.spectating && this.spectator.link === "net") await this.stopSpectate();
    const sp = this._ensureSpectator();
    this._ensureSpecBar();
    const t = this.o.kit.t, toast = this.o.kit.toast;
    const isAuto = mode === "auto";
    const silent = mode === true;
    const attempt = async () => {
      if (isAuto) {
        const ok = await sp.connect(true);
        if (!ok) await sp.connect(false);
      } else {
        await sp.connect(silent);
      }
    };
    try {
      let yieldedBefore = false;
      if (this._peerHolding) {
        yieldedBefore = await this._requestPeerYield(500);
        this._peerHolding = null;
      }
      try {
        await attempt();
      } catch (err) {
        if (err && err.code === "USB_BUSY" && !yieldedBefore) {
          const yielded = await this._requestPeerYield(500);
          if (yielded) {
            await attempt();
            return;
          }
          if (silent) {
            // Brief wait for a previous tab's pagehide USB release during ?spectate=1 navigation
            await new Promise((r) => setTimeout(r, 250));
            await attempt();
            return;
          }
        }
        throw err;
      }
    } catch (err) {
      if (err && err.name === "NotFoundError") return; // user closed the WebUSB picker
      const msg = err && err.code === "USB_BUSY" ? t("kit.xr.usbBusy") : t("kit.xr.usbFail", { msg: err && err.message ? err.message : String(err) });
      if (toast) toast(msg, { kind: "warn", ms: 4200 });
      else if (this.o.page && this.o.page.note) this.o.page.note.textContent = msg;
    } finally {
      if (typeof navigator !== "undefined" && navigator.usb) this._probeUsb("after-connect");
    }
  }
  startSpectateLocal(channel = "labs-xr-local") {
    const sp = this._ensureSpectator();
    this._ensureSpecBar();
    sp.connectChannel(channel);
    this._syncSpecBar();
    this.syncButtons();
  }
  async stopSpectate(reason = "user") {
    if (this.spectator) {
      if (reason === "user") this.live.forget();
      await this.spectator.disconnect(reason);
    }
    this.syncButtons();
  }
  // arriving from another lab's switcher: one tap to go back into the headset (a session needs a user gesture)
  offer(mode) {
    const t = this.o.kit.t;
    try {
      history.replaceState(null, "", location.pathname + location.search.replace(/[?&]xr=(ar|vr)\b/, "").replace(/^&/, "?") + location.hash);
    } catch (e) {
      /* ignore */
    }
    const d = document.createElement("div");
    d.className = "kit-xr-offer";
    d.style.cssText = "position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:color-mix(in srgb, var(--bg) 82%, transparent)";
    d.innerHTML = `<div style="display:grid;gap:16px;justify-items:center;padding:28px;background:var(--surface);border:2px solid var(--ink);box-shadow:6px 6px 0 var(--ink)">
      <button class="btn primary" type="button" style="font-size:26px;padding:24px 44px"></button>
      <button class="btn" type="button"></button></div>`;
    const [go, stay] = d.querySelectorAll("button");
    go.textContent = t("kit.xr." + mode);
    stay.textContent = t("kit.xr.stay");
    go.addEventListener("click", () => {
      d.remove();
      this.start(mode);
    });
    stay.addEventListener("click", () => d.remove());
    document.body.appendChild(d);
    go.focus();
  }
  async start(mode) {
    if (this.session) {
      this.session.end();
      return;
    }
    if (this.spectating) await this.stopSpectate();
    if (this.live.dlg) this.live.dlg.close();
    const o = this.o, r = this.renderer;
    if (o.beforeStart) o.beforeStart(mode); // still inside the tap: e.g. unlock audio
    try {
      r.xr.setReferenceSpaceType("local-floor");
      const sess = await navigator.xr.requestSession("immersive-" + mode, { optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"] });
      this.session = sess;
      this.mode = mode;
      this.placed = false;
      sess.addEventListener("end", () => {
        this.sender.stop();
        this.session = null;
        this.mode = null;
        if (!this.ownSources) this.SRC.forEach((s) => (s.eng = null));
        if (o.win) o.win.reset();
        this.menu.reset();
        this.beams.forEach((x) => x.hide());
        this.SRC.forEach((s) => (s.aim = s.byRay = false));
        document.body.classList.remove("inxr");
        if (o.end) o.end();
        this.syncButtons();
      });
      await startSession(r, sess); // renderer.js: setSession and fixed foveation
      document.body.classList.add("inxr");
      if (o.start) o.start(mode);
      this.paint();
      if (o.win) o.win.visible = true;
      this.sender.start();
      this.syncButtons();
    } catch (err) {
      this.sender.stop();
      this.session = null;
      this.mode = null;
      this.syncButtons();
      const msg = o.kit.t("kit.xr.fail", { msg: err.message });
      if (o.page && o.page.note) o.page.note.textContent = msg;
      else if (o.kit.toast) o.kit.toast(msg);
    }
  }
}
