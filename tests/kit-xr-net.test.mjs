// Labs · tests/kit-xr-net.test.mjs
// The live view over the network (kit/xr/net.js, with a PeerJS that lives in memory), what a viewer does with a state
// that comes from another device, and the free third-person camera (kit/xr/fly.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { NetHost, NetViewer, MAX_VIEWERS, newCode, parseCode, showCode } from "../kit/xr/net.js";
import { XRSender, cleanState } from "../kit/xr/spectator.js";
import { arrivalCode } from "../kit/xr/live.js";
import { flyStep } from "../kit/xr/fly.js";

// ---------- PeerJS in memory ----------
class Emitter {
  constructor() { this.h = {}; }
  on(n, f) { (this.h[n] ||= []).push(f); }
  emit(n, ...a) { (this.h[n] || []).forEach((f) => f(...a)); }
}
class Conn extends Emitter {
  constructor() {
    super();
    this.open = false;
    this.dataChannel = { readyState: "open", bufferedAmount: 0 };
  }
  send(d) {
    const to = this.other, x = typeof d === "string" ? d : d.slice().buffer;
    queueMicrotask(() => to.open && to.emit("data", x));
  }
  close() {
    for (const c of [this, this.other]) if (c.open) {
      c.open = false;
      queueMicrotask(() => c.emit("close"));
    }
  }
}
function network() {
  const ids = new Map();
  return class Peer extends Emitter {
    constructor(id) {
      super();
      this.id = typeof id === "string" ? id : Math.random().toString(36);
      this.conns = [];
      queueMicrotask(() => {
        if (ids.has(this.id)) return (this.destroyed = true), this.emit("error", { type: "unavailable-id" });
        ids.set(this.id, this);
        this.emit("open", this.id);
      });
    }
    connect(id) {
      const a = new Conn(), b = new Conn(), to = ids.get(id);
      a.other = b;
      b.other = a;
      this.conns.push(a);
      queueMicrotask(() => {
        if (!to) return this.emit("error", { type: "peer-unavailable" });
        to.conns.push(b);
        to.emit("connection", b);
        a.open = b.open = true;
        b.emit("open");
        a.emit("open");
      });
      return a;
    }
    destroy() {
      this.destroyed = true;
      if (ids.get(this.id) === this) ids.delete(this.id);
      this.conns.forEach((c) => c.close());
    }
  };
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
function viewer(Peer, code) {
  const got = { bin: [], txt: [], end: null, away: 0 };
  const v = new NetViewer({ Peer, code, onClientOpen() {}, onClientClose: () => got.away++, onMessage: (d, b) => (b ? got.bin : got.txt).push(d), onDisconnect: (r) => (got.end = r) });
  return Object.assign(v, { got });
}

test("code: no look-alikes, read back however it is typed, and from a link", () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^[2-9A-HJKMNP-TV-Z]{6}$/);
  assert.equal(parseCode(" k7m-4qp "), "K7M4QP");
  assert.equal(showCode("K7M4QP"), "K7M-4QP");
  for (const bad of ["", "K7M4Q", "K7M4QPP", "K7M4Q0", null]) assert.equal(parseCode(bad), null);
  assert.equal(arrivalCode("#follow=K7M4QP"), "K7M4QP");
  assert.equal(arrivalCode("#preset=2"), null);
});

test("net: two headsets and their viewers on the same network do not mix; stopping ends it for everybody", async () => {
  const Peer = network();
  const A = new NetHost({ Peer, code: "AAAAAA" }), B = new NetHost({ Peer, code: "BBBBBB" });
  let hellos = 0;
  A.onHello = () => hellos++;
  await Promise.all([A.start(), B.start()]);
  await tick();
  const a1 = viewer(Peer, "AAAAAA"), a2 = viewer(Peer, "AAAAAA"), b1 = viewer(Peer, "BBBBBB");
  await Promise.all([a1.connect(), a2.connect(), b1.connect()]);
  assert.deepEqual([A.viewers, B.viewers, hellos], [2, 1, 2], "each arrival asks for the whole state");

  A.sendBinary(new Uint8Array([0x4c, 1, 2]));
  A.sendText('{"t":"state"}');
  B.sendText('{"t":"nav"}');
  await tick();
  for (const v of [a1, a2]) {
    assert.deepEqual([...v.got.bin[0]], [0x4c, 1, 2]);
    assert.deepEqual(v.got.txt, ['{"t":"state"}']);
  }
  assert.deepEqual(b1.got, { bin: [], txt: ['{"t":"nav"}'], end: null, away: 0 });

  a2.close();
  await tick();
  assert.equal(A.viewers, 1);
  A.close(true);
  await tick();
  assert.equal(a1.got.end, "net-ended");
  B.close();
  b1.close();
  await tick(350);
});

test("net: nobody shares with this code; a full headset refuses", async () => {
  const Peer = network();
  await assert.rejects(viewer(Peer, "CCCCCC").connect(), { code: "net-noroom" });
  const H = new NetHost({ Peer, code: "DDDDDD" });
  await H.start();
  await tick();
  const all = Array.from({ length: MAX_VIEWERS }, () => viewer(Peer, "DDDDDD"));
  await Promise.all(all.map((v) => v.connect()));
  assert.equal(H.slow, 3, "a full class gets it less often");
  const late = viewer(Peer, "DDDDDD");
  await late.connect();
  await tick();
  assert.equal(late.got.end, "net-full");
  assert.equal(H.viewers, MAX_VIEWERS);
  H.close();
  all.forEach((v) => v.close());
});

test("net: the headset changes page, its viewers wait and find it again", async () => {
  const Peer = network();
  const H = new NetHost({ Peer, code: "EEEEEE" });
  await H.start();
  await tick();
  const v = viewer(Peer, "EEEEEE");
  await v.connect();
  H.close(false);
  await tick();
  assert.deepEqual([v.got.away, v.got.end, v.hasClient], [1, null, false]);
  const H2 = new NetHost({ Peer, code: "EEEEEE" });
  await H2.start();
  for (let i = 0; i < 50 && !v.hasClient; i++) await tick(100);
  assert.deepEqual([v.hasClient, H2.viewers], [true, 1]);
  v.close();
  H2.close();
});

test("net: a viewer that is behind loses poses, not the others, and gets the whole state when it is back", async () => {
  const Peer = network();
  const H = new NetHost({ Peer, code: "FFFFFF" });
  let hellos = 0;
  H.onHello = () => hellos++;
  await H.start();
  await tick();
  const slow = viewer(Peer, "FFFFFF"), ok = viewer(Peer, "FFFFFF");
  await slow.connect();
  await ok.connect();
  const ch = [...H.conns][0].dataChannel;
  ch.bufferedAmount = 1e6;
  H.sendBinary(new Uint8Array([0x4c]));
  H.sendText("s1");
  await tick();
  assert.deepEqual([slow.got.bin.length, slow.got.txt.length, ok.got.bin.length, ok.got.txt.length], [0, 0, 1, 1]);
  hellos = 0;
  ch.bufferedAmount = 0;
  H.sendBinary(new Uint8Array([0x4c]));
  assert.equal(hellos, 1);
  H.close();
  slow.close();
  ok.close();
});

test("sender: the network gets poses and state without a USB link", () => {
  const P = (x = 0, y = 1, z = 0) => ({ x, y, z }), Q = { x: 0, y: 0, z: 0, w: 1 };
  const xr = { mode: "vr", o: { here: "a-lab", sync: { sig: () => "1", get: (key) => ({ key }) } }, head: () => ({ pos: P(), quat: Q }), SRC: [], hands: [] };
  const sent = { bin: 0, txt: [] };
  const net = { viewers: 0, slow: 1, sendBinary: () => sent.bin++, sendText: (s) => sent.txt.push(JSON.parse(s)) };
  const s = new XRSender(xr, { WebSocket: class { close() {} }, connectTimeoutMs: 0 });
  s.attachNet(net);
  s.start();
  s.tick(1000);
  assert.deepEqual(sent, { bin: 0, txt: [] }, "nobody is watching: no work");
  net.viewers = 1;
  net.onHello();
  s.tick(2000);
  s.tick(2016);
  assert.equal(sent.bin, 1);
  assert.deepEqual(sent.txt, [{ t: "state", slug: "a-lab", mode: "vr", tab: null, state: { key: true } }]);
  s.attachNet(null);
  assert.equal(net.onHello, null);
  s.stop();
});

test("a state from another device cannot carry HTML, prototypes or endless structures", () => {
  const evil = JSON.parse('{"preset":"<img src=x onerror=\\"alert(1)\\">","n":1.5,"on":true,"none":null,"__proto__":{"x":1},"list":[1,"a^2 + b"]}');
  const c = cleanState(evil);
  assert.deepEqual(c, { preset: "img src=x onerror=alert(1)", n: 1.5, on: true, none: null, list: [1, "a^2 + b"] });
  assert.equal(c.x, undefined);
  let deep = {};
  for (let i = 0; i < 1000; i++) deep = { deep };
  assert.ok(JSON.stringify(cleanState(deep)).length < 200);
});

test("free camera: forward is where you look, equal speed on the diagonal, it stops, and stays within reach", () => {
  const S = (o) => Object.assign({ x: 0, y: 1.5, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 }, o);
  const run = (s, i, t, c) => {
    for (let k = 0; k < t * 60; k++) flyStep(s, Object.assign({ right: 0, up: 0, fwd: 0, fast: false }, i), 1 / 60, c);
    return s;
  };
  const f = run(S(), { fwd: 1 }, 1);
  assert.ok(f.z < -1 && Math.abs(f.x) < 1e-9 && Math.abs(f.y - 1.5) < 1e-9);
  const left = run(S({ yaw: Math.PI / 2 }), { fwd: 1 }, 1);
  assert.ok(left.x < -1 && Math.abs(left.z) < 1e-6);
  assert.ok(run(S({ pitch: 1 }), { fwd: 1 }, 1).y > 2);
  assert.ok(run(S(), { right: 1 }, 1).x > 1);
  const d = run(S(), { right: 1, fwd: 1 }, 1);
  assert.ok(Math.abs(Math.hypot(d.x, d.z) + f.z) < 1e-6);
  const v = run(f, {}, 1);
  assert.ok(Math.hypot(v.vx, v.vy, v.vz) < 0.01);
  const far = run(S(), { fwd: 1, fast: true }, 60, { x: 0, y: 1.5, z: 0 });
  assert.ok(Math.abs(far.z + 25) < 1e-6);
});
