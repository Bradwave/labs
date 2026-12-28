// Labs kit · xr/spectator.js
// Low-overhead binary pose streaming (Quest → PC) and 1st/3rd-person spectator view (PC). The packets travel over USB-C
// (adb.js: one PC) and over the network (net.js: many viewers), also both at once; they are made once.
// Designed for RAM/CPU/battery efficiency on Meta Quest:
//   - Zero allocations in the per-frame binary pose encoder/decoder (pre-allocated 512 B buffer + scratch math).
//   - Adaptive send rate (30 Hz while moving, 2 Hz heartbeat while still) + WebSocket backpressure guard.
//   - Hand joints quantized to int16 (0.5 mm precision) and omitted completely when using controllers.
//   - Lazy WebUSB ADB import on the PC only (adb.js is never loaded or parsed on the Quest).

import { JOINTS, HandSkin } from "./hands.js";
import { Beam } from "./pointer.js";
import { FlyCamera } from "./fly.js";

export const PROTO_MAGIC = 0x4c; // 'L'
export const PROTO_VER = 1;
export const MSG_POSE = 1;

export const F_STAGE = 1 << 0;
export const F_WIN = 1 << 1;
export const F_WIN_VIS = 1 << 2;
export const F_MENU = 1 << 3;
export const F_MENU_VIS = 1 << 4;
export const F_HAND0 = 1 << 5;
export const F_HAND1 = 1 << 6;
export const F_AR = 1 << 7;

export const S_ACTIVE = 1 << 0;
export const S_DOWN = 1 << 1;
export const S_PINCH = 1 << 2;
export const S_RIGHT = 1 << 3;
export const S_RAY = 1 << 4; // a hand that points: its beam is in rayO, rayD, rayLen (otherwise rayO is the fingertip)
export const S_HIT = 1 << 5; // the beam meets something (it ends in the cursor)

export const DEFAULT_PORT = 8765;
export const MAX_POSE_BYTES = 512;
const JOINT_SCALE = 2000; // 0.5 mm per unit (int16 covers ±16.38 m)
const JOINT_NONE = -32768;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const q16 = (v) => Math.round(clamp(v, -1, 1) * 32767);

function writeVec3(dv, off, v) {
  dv.setFloat32(off, v.x, true);
  dv.setFloat32(off + 4, v.y, true);
  dv.setFloat32(off + 8, v.z, true);
  return off + 12;
}

function readVec3(dv, off, out) {
  out.x = dv.getFloat32(off, true);
  out.y = dv.getFloat32(off + 4, true);
  out.z = dv.getFloat32(off + 8, true);
  return off + 12;
}

function writeQuat(dv, off, q) {
  dv.setInt16(off, q16(q.x), true);
  dv.setInt16(off + 2, q16(q.y), true);
  dv.setInt16(off + 4, q16(q.z), true);
  dv.setInt16(off + 6, q16(q.w), true);
  return off + 8;
}

function readQuat(dv, off, out) {
  const x = dv.getInt16(off, true) / 32767;
  const y = dv.getInt16(off + 2, true) / 32767;
  const z = dv.getInt16(off + 4, true) / 32767;
  const w = dv.getInt16(off + 6, true) / 32767;
  const l = Math.hypot(x, y, z, w) || 1;
  out.x = x / l;
  out.y = y / l;
  out.z = z / l;
  out.w = w / l;
  return off + 8;
}

function writeHandJoints(dv, off, hand) {
  const J = hand && hand.joints;
  for (let k = 0; k < JOINTS.length; k++) {
    const jt = J && J[JOINTS[k]];
    if (jt && jt.visible) {
      dv.setInt16(off, clamp(Math.round(jt.position.x * JOINT_SCALE), -32767, 32767), true);
      dv.setInt16(off + 2, clamp(Math.round(jt.position.y * JOINT_SCALE), -32767, 32767), true);
      dv.setInt16(off + 4, clamp(Math.round(jt.position.z * JOINT_SCALE), -32767, 32767), true);
    } else {
      dv.setInt16(off, JOINT_NONE, true);
      dv.setInt16(off + 2, JOINT_NONE, true);
      dv.setInt16(off + 4, JOINT_NONE, true);
    }
    off += 6;
  }
  return off;
}

function readHandJoints(dv, off, outArr) {
  for (let k = 0; k < JOINTS.length; k++) {
    const ix = dv.getInt16(off, true);
    if (ix === JOINT_NONE) {
      outArr[k * 3] = NaN;
    } else {
      outArr[k * 3] = ix / JOINT_SCALE;
      outArr[k * 3 + 1] = dv.getInt16(off + 2, true) / JOINT_SCALE;
      outArr[k * 3 + 2] = dv.getInt16(off + 4, true) / JOINT_SCALE;
    }
    off += 6;
  }
  return off;
}

// Create a reusable decoded pose target (zero per-frame allocation on the PC side).
export function createPoseState() {
  return {
    flags: 0,
    headPos: { x: 0, y: 1.5, z: 0 },
    headQuat: { x: 0, y: 0, z: 0, w: 1 },
    stagePos: { x: 0, y: 1, z: -0.7 },
    stageQuat: { x: 0, y: 0, z: 0, w: 1 },
    stageScale: 1,
    winPos: { x: 0, y: 1, z: -0.7 },
    winQuat: { x: 0, y: 0, z: 0, w: 1 },
    winScale: 1,
    winTab: 0,
    winHover: 0,
    menuPos: { x: 0, y: 1, z: -0.5 },
    menuQuat: { x: 0, y: 0, z: 0, w: 1 },
    src: [0, 1].map(() => ({
      kind: 0,
      flags: 0,
      rayLen: 1.2,
      pos: { x: 0, y: 0, z: 0 },
      rayO: { x: 0, y: 0, z: 0 },
      rayD: { x: 0, y: 0, z: -1 },
    })),
    joints: [new Float32Array(JOINTS.length * 3), new Float32Array(JOINTS.length * 3)],
  };
}

// Encode the current XRApp frame into a pre-allocated DataView/Uint8Array (returns byte length; zero heap allocations).
export function encodePose(xr, dv) {
  const o = xr.o;
  const head = xr.head();
  const stage = o.stage || null;
  const win = o.win || null;
  const menu = xr.menu || null;
  const src = xr.SRC || [];
  const hands = xr.hands || [];

  let flags = 0;
  if (stage) flags |= F_STAGE;
  if (win) {
    flags |= F_WIN;
    if (win.group && win.group.visible) flags |= F_WIN_VIS;
  }
  if (menu && menu.group) {
    flags |= F_MENU;
    if (menu.group.visible) flags |= F_MENU_VIS;
  }
  const h0 = src[0] && src[0].active && src[0].kind === "hand" && hands[0] && hands[0].joints;
  const h1 = src[1] && src[1].active && src[1].kind === "hand" && hands[1] && hands[1].joints;
  if (h0) flags |= F_HAND0;
  if (h1) flags |= F_HAND1;
  if (xr.mode === "ar") flags |= F_AR;

  dv.setUint8(0, PROTO_MAGIC);
  dv.setUint8(1, PROTO_VER);
  dv.setUint8(2, MSG_POSE);
  dv.setUint8(3, flags);
  let off = 4;

  off = writeVec3(dv, off, head.pos);
  off = writeQuat(dv, off, head.quat);

  if (stage) {
    off = writeVec3(dv, off, stage.position);
    off = writeQuat(dv, off, stage.quaternion);
    dv.setFloat32(off, stage.scale.x, true);
    off += 4;
  }
  if (win) {
    const g = win.group;
    off = writeVec3(dv, off, g.position);
    off = writeQuat(dv, off, g.quaternion);
    dv.setFloat32(off, g.scale.x, true);
    off += 4;
    const tabs = win.o && win.o.tabs;
    let tabIdx = -1;
    if (tabs) {
      for (let i = 0; i < tabs.length; i++) if (tabs[i].id === win.tab) { tabIdx = i; break; }
    }
    dv.setInt16(off, tabIdx, true);
    dv.setUint16(off + 2, win.hover ? 1 : 0, true);
    off += 4;
  }
  if ((flags & (F_MENU | F_MENU_VIS)) === (F_MENU | F_MENU_VIS)) {
    off = writeVec3(dv, off, menu.group.position);
    off = writeQuat(dv, off, menu.group.quaternion);
  }

  for (let i = 0; i < 2; i++) {
    const s = src[i];
    const kind = s && s.kind === "hand" ? 1 : s && s.kind === "controller" ? 2 : 0;
    let sf = 0;
    if (s && s.active) sf |= S_ACTIVE;
    if (s && s.down) sf |= S_DOWN;
    if (s && s.pinch) sf |= S_PINCH;
    if (s && s.handed === "right") sf |= S_RIGHT;
    const ray = xr.rays && xr.rays[i];
    const beam = xr.beams && xr.beams[i];
    const points = kind === 1 && s.aim && beam && ray && ray.visible;
    if (points) sf |= S_RAY;
    if (beam && beam.hit && ray && ray.visible) sf |= S_HIT;
    const rayLenMm = ray && ray.visible ? clamp(Math.round(ray.scale.z * 1200), 10, 65000) : 1200;
    dv.setUint8(off, kind);
    dv.setUint8(off + 1, sf);
    dv.setUint16(off + 2, rayLenMm, true);
    off += 4;
    if (s && s.active) {
      off = writeVec3(dv, off, s.pos);
      off = writeVec3(dv, off, points ? beam.mesh.position : kind === 1 && s.tip ? s.tip : s.rayO);
      off = writeVec3(dv, off, points ? beam.dir : s.rayD);
    } else {
      dv.setFloat32(off, 0, true); dv.setFloat32(off + 4, 0, true); dv.setFloat32(off + 8, 0, true);
      dv.setFloat32(off + 12, 0, true); dv.setFloat32(off + 16, 0, true); dv.setFloat32(off + 20, 0, true);
      dv.setFloat32(off + 24, 0, true); dv.setFloat32(off + 28, 0, true); dv.setFloat32(off + 32, -1, true);
      off += 36;
    }
  }

  if (h0) off = writeHandJoints(dv, off, hands[0]);
  if (h1) off = writeHandJoints(dv, off, hands[1]);
  return off;
}

// Decode a binary pose packet into a pre-allocated pose object (returns true on valid packet; zero heap allocations).
export function decodePose(bytes, out) {
  if (!bytes || bytes.byteLength < 24) return false;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint8(0) !== PROTO_MAGIC || dv.getUint8(1) !== PROTO_VER || dv.getUint8(2) !== MSG_POSE) return false;
  const flags = dv.getUint8(3);
  out.flags = flags;
  let off = 4;

  off = readVec3(dv, off, out.headPos);
  off = readQuat(dv, off, out.headQuat);

  if (flags & F_STAGE) {
    if (off + 24 > bytes.byteLength) return false;
    off = readVec3(dv, off, out.stagePos);
    off = readQuat(dv, off, out.stageQuat);
    out.stageScale = dv.getFloat32(off, true);
    off += 4;
  }
  if (flags & F_WIN) {
    if (off + 28 > bytes.byteLength) return false;
    off = readVec3(dv, off, out.winPos);
    off = readQuat(dv, off, out.winQuat);
    out.winScale = dv.getFloat32(off, true);
    out.winTab = dv.getInt16(off + 4, true);
    out.winHover = dv.getUint16(off + 6, true);
    off += 8;
  }
  if ((flags & (F_MENU | F_MENU_VIS)) === (F_MENU | F_MENU_VIS)) {
    if (off + 20 > bytes.byteLength) return false;
    off = readVec3(dv, off, out.menuPos);
    off = readQuat(dv, off, out.menuQuat);
  }
  if (off + 80 > bytes.byteLength) return false;
  for (let i = 0; i < 2; i++) {
    const s = out.src[i];
    s.kind = dv.getUint8(off);
    s.flags = dv.getUint8(off + 1);
    s.rayLen = dv.getUint16(off + 2, true) / 1000;
    off += 4;
    off = readVec3(dv, off, s.pos);
    off = readVec3(dv, off, s.rayO);
    off = readVec3(dv, off, s.rayD);
  }
  if (flags & F_HAND0) {
    if (off + JOINTS.length * 6 > bytes.byteLength) return false;
    off = readHandJoints(dv, off, out.joints[0]);
  }
  if (flags & F_HAND1) {
    if (off + JOINTS.length * 6 > bytes.byteLength) return false;
    off = readHandJoints(dv, off, out.joints[1]);
  }
  return true;
}

// ---------- Quest-side sender (low-power adaptive pose + dirty-checked state) ----------

const BACKOFF_MS = [1000, 1500, 2500, 4000];
const CONNECT_TIMEOUT_MS = 4000;
const STALL_TIMEOUT_MS = 5000;
const POSE_ACTIVE_MS = 33; // 30 Hz when moving
const POSE_IDLE_MS = 500;  // 2 Hz heartbeat when still (saves CPU & USB wakeups)
const STATE_CHECK_MS = 100; // check state signature at most 10 Hz
const MAX_BUFFERED = 4096;

export class XRSender {
  constructor(xr, opts) {
    this.xr = xr;
    this.o = Object.assign({ port: DEFAULT_PORT, connectTimeoutMs: CONNECT_TIMEOUT_MS, stallTimeoutMs: STALL_TIMEOUT_MS }, opts);
    this.active = false;
    this.connected = false;
    this.ws = null;
    this._timer = 0;
    this._connectTimer = 0;
    this._backoff = 0;
    this._lastPoseT = 0;
    this._lastStateT = 0;
    this._stalledSince = 0;
    this._lastSig = "";
    this._needKeyframe = false;
    // Pre-allocated buffers: zero heap allocation per pose tick
    this._buf = new ArrayBuffer(MAX_POSE_BYTES);
    this._u8 = new Uint8Array(this._buf);
    this._dv = new DataView(this._buf);
    this._prev = new Float32Array(26);
    this._hasPrev = false;
    this._bc = null; // optional BroadcastChannel for local two-tab testing
    this.net = null; // a NetHost (net.js) while the view is shared over the network
    this._usbMissed = false;
  }

  attachNet(net) {
    if (this.net) this.net.onHello = null;
    this.net = net || null;
    if (net) net.onHello = () => this._onControl({ t: "hello" });
  }

  start() {
    if (this.active) return;
    this.active = true;
    this._backoff = 0;
    this._lastSig = "";
    this._hasPrev = false;
    this._stalledSince = 0;
    if (this.o.channel && typeof BroadcastChannel !== "undefined") {
      this._bc = new BroadcastChannel(this.o.channel);
      this._bc.onmessage = (e) => this._onControl(e.data);
      this.connected = true;
      this._needKeyframe = true;
      return;
    }
    this._connect();
  }

  stop() {
    this.active = false;
    this.connected = false;
    this._stalledSince = 0;
    clearTimeout(this._timer);
    this._timer = 0;
    clearTimeout(this._connectTimer);
    this._connectTimer = 0;
    if (this.ws) {
      const w = this.ws;
      this.ws = null;
      try { w.onopen = w.onclose = w.onerror = w.onmessage = null; w.close(); } catch (e) { /* ignore */ }
    }
    if (this._bc) {
      try { this._bc.close(); } catch (e) { /* ignore */ }
      this._bc = null;
    }
  }

  _dropWs(ws) {
    if (this.ws !== ws) return;
    clearTimeout(this._connectTimer);
    this._connectTimer = 0;
    this.ws = null;
    this.connected = false;
    this._stalledSince = 0;
    try { ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null; ws.close(); } catch (e) { /* ignore */ }
    this._scheduleRetry();
  }

  _connect() {
    if (!this.active || this.ws) return;
    // Never let document.hidden block connections while an immersive XR session is actively running
    // (Meta Quest Browser / standalone PWAs may report document.hidden during immersive presentation).
    const presenting = !!(this.xr && (this.xr.session || (this.xr.renderer && this.xr.renderer.xr && this.xr.renderer.xr.isPresenting)));
    if (!presenting && typeof document !== "undefined" && document.hidden) {
      this._scheduleRetry();
      return;
    }
    const WS = this.o.WebSocket || (typeof WebSocket !== "undefined" ? WebSocket : null);
    if (!WS) return;
    try {
      const ws = new WS(`ws://127.0.0.1:${this.o.port}`);
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      clearTimeout(this._connectTimer);
      if (this.o.connectTimeoutMs > 0) {
        this._connectTimer = setTimeout(() => {
          if (this.ws === ws && ws.readyState === 0) this._dropWs(ws);
        }, this.o.connectTimeoutMs);
      }
      ws.onopen = () => {
        if (this.ws !== ws) return;
        clearTimeout(this._connectTimer);
        this._connectTimer = 0;
        this.connected = true;
        this._backoff = 0;
        this._stalledSince = 0;
        this._needKeyframe = true;
        this._hasPrev = false;
      };
      ws.onmessage = (e) => {
        if (typeof e.data === "string") this._onControl(e.data);
      };
      ws.onclose = () => this._dropWs(ws);
      ws.onerror = () => { /* onclose follows */ };
    } catch (e) {
      this.ws = null;
      this._scheduleRetry();
    }
  }

  _scheduleRetry() {
    if (!this.active || this._timer) return;
    const ms = BACKOFF_MS[Math.min(this._backoff, BACKOFF_MS.length - 1)];
    this._backoff = Math.min(this._backoff + 1, BACKOFF_MS.length - 1);
    this._timer = setTimeout(() => {
      this._timer = 0;
      this._connect();
    }, ms);
  }

  _onControl(raw) {
    try {
      const m = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!m) return;
      if (m.t === "hello") {
        this._needKeyframe = true;
        this._hasPrev = false;
      } else if (m.t === "ping") {
        this._sendText(JSON.stringify({ t: "pong", n: m.n || 0 }));
      }
    } catch (e) { /* ignore */ }
  }

  // Tell the PC to switch to the chosen XR lab when the student taps the palm-menu Labs switcher
  sendNav(slug) {
    if (!slug) return;
    const str = JSON.stringify({ t: "nav", slug });
    if (this.connected) this._sendText(str);
    if (this.net) this.net.sendText(str); // if it is lost, the first state from the next lab says the same
  }

  _sendBinary(u8) {
    if (this._bc) { this._bc.postMessage(u8.slice()); return; }
    if (this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount <= MAX_BUFFERED) {
      this.ws.send(u8);
    }
  }

  _sendText(str) {
    if (this._bc) { this._bc.postMessage(str); return; }
    if (this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount <= MAX_BUFFERED * 4) {
      this.ws.send(str);
    }
  }

  // Detect whether head, stage, window, or hands moved beyond a tiny deadband (zero allocations)
  _motionChanged() {
    const xr = this.xr, o = xr.o, p = this._prev;
    const h = xr.head(), st = o.stage, w = o.win, s0 = xr.SRC && xr.SRC[0], s1 = xr.SRC && xr.SRC[1];
    let dirty = !this._hasPrev;
    const check = (idx, val, eps) => {
      if (Math.abs(p[idx] - val) > eps) dirty = true;
      p[idx] = val;
    };
    check(0, h.pos.x, 0.001); check(1, h.pos.y, 0.001); check(2, h.pos.z, 0.001);
    check(3, h.quat.x, 0.002); check(4, h.quat.y, 0.002); check(5, h.quat.z, 0.002); check(6, h.quat.w, 0.002);
    if (st) {
      check(7, st.position.x, 0.001); check(8, st.position.y, 0.001); check(9, st.position.z, 0.001);
      check(10, st.scale.x, 0.0005);
    }
    if (w && w.group) {
      check(11, w.group.position.x, 0.001); check(12, w.group.position.y, 0.001); check(13, w.group.position.z, 0.001);
      check(14, w.group.visible ? 1 : 0, 0.5);
      check(15, w.group.scale.x, 0.0005);
    }
    if (s0) {
      check(16, s0.active ? s0.pos.x : 0, 0.0015); check(17, s0.active ? s0.pos.y : 0, 0.0015); check(18, s0.active ? s0.pos.z : 0, 0.0015);
      check(19, (s0.active ? 1 : 0) + (s0.down ? 2 : 0) + (s0.pinch ? 4 : 0), 0.5);
    }
    if (s1) {
      check(20, s1.active ? s1.pos.x : 0, 0.0015); check(21, s1.active ? s1.pos.y : 0, 0.0015); check(22, s1.active ? s1.pos.z : 0, 0.0015);
      check(23, (s1.active ? 1 : 0) + (s1.down ? 2 : 0) + (s1.pinch ? 4 : 0), 0.5);
    }
    const mVis = xr.menu && xr.menu.group && xr.menu.group.visible ? 1 : 0;
    check(24, mVis, 0.5);
    check(25, xr.mode === "ar" ? 1 : 0, 0.5);
    this._hasPrev = true;
    return dirty;
  }

  // Is the USB-C link there and swallowing what it gets? (drops a wedged one)
  _usbReady(now) {
    if (!this.connected) return false;
    if (this.ws && this.ws.bufferedAmount > MAX_BUFFERED) {
      this._usbMissed = true;
      if (!this._stalledSince) this._stalledSince = now;
      else if (this.o.stallTimeoutMs > 0 && now - this._stalledSince >= this.o.stallTimeoutMs) {
        this._dropWs(this.ws);
      }
      return false;
    }
    this._stalledSince = 0;
    if (this._usbMissed) {
      this._usbMissed = false;
      if (this.net) this._needKeyframe = true; // states went to the network meanwhile
    }
    return true;
  }

  // Called once per XR animation frame from XRApp.frameSync(now, dt)
  tick(now) {
    if (!this.active) return;
    const usb = this._usbReady(now);
    const net = this.net && this.net.viewers > 0 ? this.net : null;
    if (!usb && !net) return;

    const dtPose = now - this._lastPoseT;
    const slow = net ? net.slow : 1; // many viewers over the network
    if (dtPose >= Math.min(66, POSE_ACTIVE_MS * slow)) {
      const moved = this._motionChanged();
      if (moved || dtPose >= POSE_IDLE_MS) {
        this._lastPoseT = now;
        const n = encodePose(this.xr, this._dv);
        const u8 = this._u8.subarray(0, n);
        if (usb) this._sendBinary(u8);
        if (net) net.sendBinary(u8);
      }
    }

    const sync = this.xr.o.sync;
    if (sync && sync.get && (this._needKeyframe || now - this._lastStateT >= STATE_CHECK_MS * slow)) {
      this._lastStateT = now;
      const w = this.xr.o.win;
      const sig = (sync.sig ? sync.sig() : (w && w.o && w.o.sig ? w.o.sig() : "")) + "|" + (this.xr.mode || "") + "|" + (w ? w.tab : "");
      if (this._needKeyframe || sig !== this._lastSig) {
        const keyframe = this._needKeyframe;
        this._lastSig = sig;
        this._needKeyframe = false;
        const state = sync.get(keyframe);
        const str = JSON.stringify({ t: "state", slug: this.xr.o.here || "", mode: this.xr.mode || "vr", tab: w ? w.tab : null, state });
        if (usb) this._sendText(str);
        if (net) net.sendText(str);
      }
    }
  }
}

// A state that came over the network was written by somebody else's device: before a lab puts it in its own state (and
// a preset's name in the page), strings lose what could be read as HTML, and depth and size have a limit.
export function cleanState(v, depth = 0) {
  if (typeof v === "string") return v.slice(0, 2000).replace(/[<>"&`]/g, "");
  if (typeof v === "number" || typeof v === "boolean" || v === null) return v;
  if (typeof v !== "object" || depth > 8) return undefined;
  if (Array.isArray(v)) return v.slice(0, 5000).map((x) => cleanState(x, depth + 1));
  const out = {};
  for (const k of Object.keys(v).slice(0, 500)) {
    if (k !== "__proto__" && k !== "constructor" && k !== "prototype") out[k] = cleanState(v[k], depth + 1);
  }
  return out;
}

const VIEW_KEY = "labs.xr.view"; // the chosen view lasts while the headset goes from lab to lab
function savedView() {
  try {
    const v = sessionStorage.getItem(VIEW_KEY);
    return v === "orbit" || v === "free" ? v : "pov";
  } catch (e) {
    return "pov";
  }
}

// ---------- PC-side Spectator Avatar & Receiver (lazy, low draw-call, 1st/3rd person) ----------

// Minimal 3D wearer avatar: visor box + gaze frustum (3 draw calls) + the two hands (2 draw calls) + their beams
export class SpectatorAvatar {
  constructor(THREE, paletteFn) {
    this.T = THREE;
    this.paletteFn = paletteFn;
    this.group = new THREE.Group();
    this.group.name = "kit-spectator-avatar";
    this.group.visible = false;

    const pal = paletteFn ? paletteFn() : null;
    const C = (pal && pal.C) || { ink: "#15161A", accent: "#2B6CE6", tile2: "#F2B705", card: "#FFFFFF" };

    // Head visor (hidden in 1st-person mode)
    this.head = new THREE.Group();
    this._geos = [];
    this._mats = [];
    const boxGeo = new THREE.BoxBufferGeometry(0.16, 0.085, 0.09);
    const edgeGeo = new THREE.EdgesGeometry(boxGeo);
    const bodyMat = new THREE.MeshBasicMaterial({ color: C.card });
    const inkMat = new THREE.MeshBasicMaterial({ color: C.ink });
    const edgeMat = new THREE.LineBasicMaterial({ color: C.ink });
    const accentMat = new THREE.LineBasicMaterial({ color: C.accent, transparent: true, opacity: 0.7 });
    const frustGeo = new THREE.BufferGeometry();
    const fw = 0.24, fh = 0.15, fd = 0.42;
    frustGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
      0, 0, -0.045,  -fw,  fh, -fd,   0, 0, -0.045,   fw,  fh, -fd,
      0, 0, -0.045,  -fw, -fh, -fd,   0, 0, -0.045,   fw, -fh, -fd,
      -fw,  fh, -fd,  fw,  fh, -fd,   fw,  fh, -fd,   fw, -fh, -fd,
       fw, -fh, -fd, -fw, -fh, -fd,  -fw, -fh, -fd,  -fw,  fh, -fd,
    ]), 3));
    const visorMesh = new THREE.Mesh(boxGeo, bodyMat);
    const visorEdges = new THREE.LineSegments(edgeGeo, edgeMat);
    const frustum = new THREE.LineSegments(frustGeo, accentMat);
    this.head.add(visorMesh, visorEdges, frustum);
    this.group.add(this.head);

    // Remote hands: the same glove as in the headset (2 draw calls per hand), firmer: it is seen from metres away
    this.skins = [0, 1].map(() => new HandSkin(THREE, { line: 0.0014, edge: 0.95 }));
    this.hands = this.skins.map((k) => k.mesh);
    this.group.add(...this.hands);

    // Remote controllers: 2 small grips; the beams of controllers and hands
    const ctrlGeo = new THREE.BoxBufferGeometry(0.036, 0.036, 0.095);
    const ctrlMat = new THREE.MeshBasicMaterial({ color: C.accent });
    this.ctrls = [0, 1].map(() => {
      const m = new THREE.Mesh(ctrlGeo, ctrlMat);
      m.visible = false;
      this.group.add(m);
      return m;
    });
    this.beams = [0, 1].map(() => new Beam(THREE, this.group));
    this.rays = this.beams.map((b) => b.mesh);

    this._geos.push(boxGeo, edgeGeo, frustGeo, ctrlGeo);
    this._mats.push(bodyMat, inkMat, edgeMat, accentMat, ctrlMat);
    this._bodyMat = bodyMat;
    this._edgeMat = edgeMat;
    this._accentMat = accentMat;
    this._ctrlMat = ctrlMat;

    // Reusable scratch math (zero per-frame allocations)
    this._v = new THREE.Vector3();
    this._o = new THREE.Vector3();
    this._e = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._z = new THREE.Vector3(0, 0, -1);
    this._paintParts(C);
  }

  _paintParts(C) {
    const c = { fill: C.card || C.surface, ink: C.ink, dot: C.accent, lit: C.tile2 };
    for (const k of this.skins) k.paint(c, 0.8);
    for (const b of this.beams) b.paint(c);
  }

  repaint() {
    const pal = this.paletteFn ? this.paletteFn() : null;
    const C = pal && pal.C;
    if (!C) return;
    this._bodyMat.color.set(C.card);
    this._edgeMat.color.set(C.ink);
    this._accentMat.color.set(C.accent);
    this._ctrlMat.color.set(C.accent);
    this._paintParts(C);
  }

  update(pose, showHead) {
    this.group.visible = true;
    this.head.visible = showHead;
    if (showHead) {
      this.head.position.set(pose.headPos.x, pose.headPos.y, pose.headPos.z);
      this.head.quaternion.set(pose.headQuat.x, pose.headQuat.y, pose.headQuat.z, pose.headQuat.w);
    }

    const eye = this._e.set(pose.headPos.x, pose.headPos.y, pose.headPos.z);
    for (let i = 0; i < 2; i++) {
      const s = pose.src[i];
      const active = (s.flags & S_ACTIVE) !== 0;
      const isHand = active && s.kind === 1;
      const isCtrl = active && s.kind === 2;
      const hasJoints = isHand && (pose.flags & (i === 0 ? F_HAND0 : F_HAND1)) !== 0;

      const skin = this.skins[i];
      if (hasJoints) {
        const arr = pose.joints[i];
        skin.begin();
        for (let k = 0; k < JOINTS.length; k++) {
          const x = arr[k * 3];
          if (x === x) skin.joint(k, x, arr[k * 3 + 1], arr[k * 3 + 2], 0); // !Number.isNaN(x); the usual radii
        }
        skin.end(eye, (s.flags & S_PINCH) !== 0);
      } else {
        skin.mesh.visible = false;
      }

      const cm = this.ctrls[i], beam = this.beams[i];
      let shows = false;
      if (isCtrl) {
        cm.visible = true;
        cm.position.set(s.pos.x, s.pos.y, s.pos.z);
        this._v.set(s.rayD.x, s.rayD.y, s.rayD.z);
        if (this._v.lengthSq() > 1e-6) {
          this._v.normalize();
          this._q.setFromUnitVectors(this._z, this._v);
          cm.quaternion.copy(this._q);
          shows = true;
        }
      } else {
        cm.visible = false;
        if (isHand && s.flags & S_RAY) {
          this._v.set(s.rayD.x, s.rayD.y, s.rayD.z).normalize();
          shows = true;
        }
      }
      if (shows) {
        // the length sent already stops short of what the beam meets
        const len = Math.max(0.05, s.rayLen);
        this._o.set(s.rayO.x, s.rayO.y, s.rayO.z);
        beam.update(1, true, this._o, this._o, this._v, s.flags & S_HIT ? len : 0, (s.flags & S_DOWN) !== 0, eye, len);
      } else beam.hide();
    }
  }

  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    for (const g of this._geos) g.dispose && g.dispose();
    for (const m of this._mats) m.dispose && m.dispose();
    for (const k of this.skins) k.dispose();
    for (const b of this.beams) b.dispose();
    this._geos.length = 0;
    this._mats.length = 0;
  }
}

export class XRSpectator {
  constructor(xr, opts) {
    this.xr = xr;
    this.o = Object.assign({ port: DEFAULT_PORT }, opts);
    this.active = false;
    this._connecting = false;
    this.status = "idle"; // "idle" | "connecting" | "allow" | "waiting" | "live"
    this.link = "usb";    // "usb" | "net" | "local"
    this.view = savedView(); // "pov" (1st person) | "orbit" (3rd person, around the stage) | "free" (3rd person, flying)
    this.fly = null;      // the flying camera (fly.js), while following
    this.pose = createPoseState();
    this.hasPose = false;
    this.host = null;
    this._bc = null;
    this.avatar = null;
    this.lastReason = null;
    this.poseCount = 0;
    this.lastPoseAt = 0;

    // Saved desktop transforms to restore cleanly on disconnect
    this._saved = null;
    // Smoothed 1st-person camera pose (reusable, zero allocation)
    const T = xr.T;
    this._camP = new T.Vector3();
    this._camQ = new T.Quaternion();
    this._tgtP = new T.Vector3();
    this._tgtQ = new T.Quaternion();
    this._lastStageP = new T.Vector3(NaN, NaN, NaN);
    this._camInit = false;
  }

  _setStatus(st, detail) {
    this.status = st;
    if (this.o.onStatus) this.o.onStatus(st, detail);
  }

  setView(mode) {
    if (mode !== "pov" && mode !== "orbit" && mode !== "free") return;
    this.view = mode;
    try { sessionStorage.setItem(VIEW_KEY, mode); } catch (e) { /* no storage */ }
    const o = this.xr.o, cam = o.camera;
    if (mode === "pov") {
      this._camInit = false;
      if (cam && cam.fov !== 72) { cam.fov = 72; cam.updateProjectionMatrix(); }
    } else if (this._saved && cam) {
      if (cam.fov !== this._saved.fov) { cam.fov = this._saved.fov; cam.updateProjectionMatrix(); }
      if (mode === "orbit" && o.sync && o.sync.placeCamera) o.sync.placeCamera();
    }
    if (this.fly) this.fly.setMode(mode === "free" ? "fly" : mode === "orbit" ? "ready" : "off");
    if (this.o.onView) this.o.onView(mode);
  }

  // Start spectating via WebUSB ADB reverse tunnel (lazy-loads adb.js so Quest never parses it)
  async connect(silent = false) {
    if (this.active || this._connecting) return true;
    this._connecting = true;
    this.link = "usb";
    this.lastReason = null;
    this._setStatus("connecting");
    let clientOpenedEarly = false;
    try {
      const { AdbReverseWsHost } = await import("./adb.js");
      const host = new AdbReverseWsHost({
        port: this.o.port,
        onLog: this.o.onLog,
        onAllowPrompt: () => this._setStatus("allow"),
        onClientOpen: () => {
          if (!this.active) {
            clientOpenedEarly = true;
            return;
          }
          this._setStatus("live");
          host.sendText(JSON.stringify({ t: "hello" }));
        },
        onClientClose: () => {
          clientOpenedEarly = false;
          if (this.active) this._setStatus("waiting");
        },
        onMessage: (data, isBinary) => this._onMessage(data, isBinary),
        onDisconnect: (reason) => {
          if (this.active) this.disconnect(reason);
        },
      });
      const ok = await host.connect(silent);
      if (!ok) {
        this._setStatus("idle");
        return false;
      }
      this.host = host;
      this._enterSpectate();
      if (clientOpenedEarly || host.hasClient) {
        this._setStatus("live");
        host.sendText(JSON.stringify({ t: "hello" }));
      } else {
        this._setStatus("waiting");
      }
      return true;
    } catch (err) {
      this.lastReason = (err && err.code) || (err && err.message) || "connect-failed";
      this._setStatus("idle", err);
      throw err;
    } finally {
      this._connecting = false;
    }
  }

  // Follow over the network: o = { code, peer } (net.js, loaded here)
  async connectNet(o) {
    if (this.active || this._connecting) return false;
    this._connecting = true;
    this.link = "net";
    this.lastReason = null;
    this._setStatus("connecting");
    let host = null;
    try {
      const { NetViewer } = await import("./net.js");
      host = new NetViewer({
        code: o.code,
        peer: o.peer,
        onClientOpen: () => {}, // "live" when a pose arrives
        onClientClose: () => this.active && this._setStatus("waiting"),
        onMessage: (data, isBinary) => this.active && this._onMessage(data, isBinary),
        onDisconnect: (reason) => this.active && this.disconnect(reason),
      });
      await host.connect();
      this.host = host;
      this._enterSpectate();
      this._setStatus("waiting");
      return true;
    } catch (err) {
      if (host) host.close();
      this.lastReason = (err && err.code) || "connect-failed";
      this._setStatus("idle", "connect-failed");
      throw err;
    } finally {
      this._connecting = false;
    }
  }

  // Connect over a local BroadcastChannel (for two-tab testing / demos without a headset)
  connectChannel(name) {
    if (this.active || typeof BroadcastChannel === "undefined") return false;
    this.link = "local";
    this._bc = new BroadcastChannel(name);
    this._bc.onmessage = (e) => {
      const d = e.data;
      if (d instanceof Uint8Array) this._onMessage(d, true);
      else if (d instanceof ArrayBuffer) this._onMessage(new Uint8Array(d), true);
      else if (typeof d === "string") this._onMessage(d, false);
    };
    this._enterSpectate();
    this._setStatus("live");
    this._bc.postMessage(JSON.stringify({ t: "hello" }));
    return true;
  }

  _enterSpectate() {
    const xr = this.xr, o = xr.o;
    this.active = true;
    this.hasPose = false;
    this._camInit = false;
    this._saved = {
      fov: o.camera ? o.camera.fov : 55,
      stagePos: o.stage ? o.stage.position.clone() : null,
      stageQuat: o.stage ? o.stage.quaternion.clone() : null,
      stageScale: o.stage ? o.stage.scale.clone() : null,
    };
    if (!this.avatar) {
      const pal = o.palette || (o.win && o.win.o && o.win.o.palette);
      this.avatar = new SpectatorAvatar(xr.T, pal);
      o.scene.add(this.avatar.group);
    }
    const canvas = xr.renderer && xr.renderer.domElement;
    if (!this.fly && o.camera && canvas && canvas.addEventListener && canvas.parentElement) {
      this.fly = new FlyCamera(xr.T, { camera: o.camera, canvas, host: canvas.parentElement, t: o.kit && o.kit.t, onFly: () => this.setView("free") });
    }
    this.setView(this.view);
    if (o.sync && o.sync.onSpectate) o.sync.onSpectate(true);
  }

  async disconnect(reason) {
    if (!this.active && !this.host && !this._bc) return;
    this.active = false;
    this.hasPose = false;
    this.lastReason = reason || "closed";
    const host = this.host;
    this.host = null;
    if (host) await host.close(reason);
    if (this._bc) {
      try { this._bc.close(); } catch (e) { /* ignore */ }
      this._bc = null;
    }
    if (this.avatar) {
      this.avatar.dispose();
      this.avatar = null;
    }
    if (this.fly) {
      this.fly.dispose();
      this.fly = null;
    }
    const xr = this.xr, o = xr.o;
    if (this._saved) {
      if (o.camera && o.camera.fov !== this._saved.fov) {
        o.camera.fov = this._saved.fov;
        o.camera.updateProjectionMatrix();
      }
      if (o.stage && this._saved.stagePos) {
        o.stage.position.copy(this._saved.stagePos);
        o.stage.quaternion.copy(this._saved.stageQuat);
        o.stage.scale.copy(this._saved.stageScale);
      }
      this._saved = null;
    }
    if (o.win && o.win.group) { o.win.visible = false; o.win.group.visible = false; }
    if (xr.menu && xr.menu.group) xr.menu.group.visible = false;
    this._lastStageP.set(NaN, NaN, NaN);
    if (o.sync && o.sync.placeCamera) o.sync.placeCamera();
    if (o.sync && o.sync.onSpectate) o.sync.onSpectate(false);
    this._setStatus("idle", reason);
  }

  _onMessage(data, isBinary) {
    if (isBinary) {
      if (decodePose(data, this.pose)) {
        this.hasPose = true;
        this.poseCount++;
        this.lastPoseAt = Date.now();
        if (this.status !== "live") this._setStatus("live");
      }
      return;
    }
    try {
      const m = JSON.parse(data);
      if (!m) return;
      if (m.t === "state") {
        if (this.status !== "live" && this.link !== "net") this._setStatus("live");
        const o = this.xr.o;
        if (m.slug && o.here && m.slug !== o.here) {
          this._followLab(m.slug);
          return;
        }
        if (o.win && m.tab && o.win.tab !== m.tab && (this.link !== "net" || ((o.win.o && o.win.o.tabs) || []).some((x) => x.id === m.tab))) {
          o.win.tab = m.tab;
          o.win.invalidate();
        }
        if (o.sync && o.sync.apply && m.state !== undefined) {
          o.sync.apply(this.link === "net" ? cleanState(m.state) : m.state);
        }
      } else if (m.t === "nav" && m.slug && m.slug !== this.xr.o.here) {
        this._followLab(m.slug);
      }
    } catch (e) { /* ignore malformed control packet */ }
  }

  _followLab(slug) {
    if (typeof location === "undefined" || !/^[a-z0-9-]{1,60}$/.test(slug)) return;
    // Close USB handle before navigating so the next page can auto-claim via navigator.usb.getDevices(). Over the
    // network the next page finds the code in the session (live.js).
    const target = `../${slug}/${this.link === "net" ? "" : "?spectate=1"}`;
    this.disconnect("nav").finally(() => { location.href = target; });
  }

  // Apply the latest received headset pose to the local Three.js scene and camera (zero allocations)
  applyFrame(now, dt, frameN) {
    if (!this.active) return;
    if (this.view === "free" && this.fly) this.fly.update(dt, this.hasPose ? this.pose.headPos : null);
    if (!this.hasPose) return;
    // over the network nothing says that the headset was taken off, only that nothing arrives (still, it sends 2 Hz)
    if (this.link === "net" && this.status === "live" && Date.now() - this.lastPoseAt > 4000) this._setStatus("waiting");
    const p = this.pose, xr = this.xr, o = xr.o;

    let stageMoved = false;
    if ((p.flags & F_STAGE) && o.stage) {
      o.stage.position.set(p.stagePos.x, p.stagePos.y, p.stagePos.z);
      o.stage.quaternion.set(p.stageQuat.x, p.stageQuat.y, p.stageQuat.z, p.stageQuat.w);
      o.stage.scale.setScalar(p.stageScale);
      const dx = p.stagePos.x - this._lastStageP.x, dy = p.stagePos.y - this._lastStageP.y, dz = p.stagePos.z - this._lastStageP.z;
      if (!(dx * dx + dy * dy + dz * dz < 1e-6)) {
        this._lastStageP.set(p.stagePos.x, p.stagePos.y, p.stagePos.z);
        stageMoved = true;
      }
    }
    if ((p.flags & F_WIN) && o.win && o.win.group) {
      const g = o.win.group;
      const vis = (p.flags & F_WIN_VIS) !== 0;
      o.win.visible = vis;
      g.visible = vis;
      if (vis) {
        g.position.set(p.winPos.x, p.winPos.y, p.winPos.z);
        g.quaternion.set(p.winQuat.x, p.winQuat.y, p.winQuat.z, p.winQuat.w);
        g.scale.setScalar(p.winScale);
        const tabs = o.win.o && o.win.o.tabs;
        if (tabs && p.winTab >= 0 && p.winTab < tabs.length && o.win.tab !== tabs[p.winTab].id) {
          o.win.tab = tabs[p.winTab].id;
          o.win.invalidate();
        }
        o.win.frame(now, frameN || 0);
      }
    }
    if ((p.flags & F_MENU) && xr.menu && xr.menu.group) {
      const vis = (p.flags & F_MENU_VIS) !== 0;
      xr.menu.group.visible = vis;
      if (vis) {
        xr.menu.group.position.set(p.menuPos.x, p.menuPos.y, p.menuPos.z);
        xr.menu.group.quaternion.set(p.menuQuat.x, p.menuQuat.y, p.menuQuat.z, p.menuQuat.w);
      }
    }

    const isPov = this.view === "pov";
    if (this.avatar) this.avatar.update(p, !isPov);

    if (isPov && o.camera) {
      this._tgtP.set(p.headPos.x, p.headPos.y, p.headPos.z);
      this._tgtQ.set(p.headQuat.x, p.headQuat.y, p.headQuat.z, p.headQuat.w);
      if (!this._camInit) {
        this._camP.copy(this._tgtP);
        this._camQ.copy(this._tgtQ);
        this._camInit = true;
      } else {
        const a = 1 - Math.exp(-15 * Math.min(0.1, dt || 0.016));
        this._camP.lerp(this._tgtP, a);
        this._camQ.slerp(this._tgtQ, a);
      }
      o.camera.position.copy(this._camP);
      o.camera.quaternion.copy(this._camQ);
    } else if (this.view === "orbit" && stageMoved && o.sync && o.sync.placeCamera) {
      o.sync.placeCamera();
    }
  }
}
