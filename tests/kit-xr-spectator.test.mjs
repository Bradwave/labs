// Labs · tests/kit-xr-spectator.test.mjs
// Tests for the WebUSB-ADB reverse tunnel (RSA-2048 auth, packet framing, RFC 6455 WebSocket over stream),
// the zero-allocation binary pose codec, adaptive low-power Quest sender, and 1st/3rd-person PC spectator.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createPublicKey, publicDecrypt, randomBytes } from "node:crypto";
import {
  rsaPubKeyToAdb, rsaSignToken, loadOrCreateKey,
  packHeader, unpackHeader, adbChecksum,
  wsAcceptKey, encodeWsFrame, WsOverStream,
} from "../kit/xr/adb.js";
import {
  createPoseState, encodePose, decodePose,
  XRSender, XRSpectator, SpectatorAvatar,
  F_STAGE, F_WIN, F_WIN_VIS, F_MENU_VIS, F_HAND0, F_HAND1, F_AR, S_ACTIVE, S_DOWN,
} from "../kit/xr/spectator.js";
import { JOINTS } from "../kit/xr/hands.js";
import { arrivalSpectate } from "../kit/xr/app.js";

const require = createRequire(import.meta.url);
const THREE = require("../apps/attractor-lab-xr/js/three.min.js");

// ---------- 1. ADB RSA-2048 Auth & Packet Framing ----------

test("adb rsa: rsaSignToken produces a valid PKCS#1 v1.5 SHA-1 signature verified by node:crypto", async () => {
  const jwk = await loadOrCreateKey(null);
  const token = new Uint8Array(randomBytes(20));
  const sig = rsaSignToken(token, jwk);
  assert.equal(sig.byteLength, 256);

  // Verify using Node's OpenSSL publicDecrypt (PKCS#1 v1.5 padding)
  const pubKey = createPublicKey({ key: { kty: "RSA", n: jwk.n, e: jwk.e }, format: "jwk" });
  const decrypted = publicDecrypt(pubKey, Buffer.from(sig));
  const expectedPrefix = Buffer.from([0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14]);
  assert.deepEqual(decrypted, Buffer.concat([expectedPrefix, Buffer.from(token)]));
});

test("adb rsa: rsaPubKeyToAdb encodes exact 524-byte Android RSAPublicKey struct", async () => {
  const jwk = await loadOrCreateKey(null);
  const encoded = rsaPubKeyToAdb(jwk, "test@labs");
  assert.equal(encoded[encoded.length - 1], 0, "null terminated");
  const str = new TextDecoder().decode(encoded.subarray(0, encoded.length - 1));
  const [b64, label] = str.split(" ");
  assert.equal(label, "test@labs");

  const raw = Buffer.from(b64, "base64");
  assert.equal(raw.byteLength, 524);
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  assert.equal(dv.getUint32(0, true), 64, "RSANUMWORDS = 64");
  const n0inv = BigInt(dv.getUint32(4, true));
  let n = 0n, rr = 0n;
  for (let i = 63; i >= 0; i--) {
    n = (n << 32n) | BigInt(dv.getUint32(8 + i * 4, true));
    rr = (rr << 32n) | BigInt(dv.getUint32(8 + 256 + i * 4, true));
  }
  assert.equal(((n0inv * (n & 0xffffffffn)) + 1n) & 0xffffffffn, 0n, "n0inv == -n^-1 mod 2^32");
  assert.equal(rr, (1n << 4096n) % n, "rr == 2^4096 mod n");
  assert.equal(dv.getUint32(520, true), 65537, "exponent == 65537");
});

test("adb header: packHeader / unpackHeader roundtrip and magic check", () => {
  const data = new TextEncoder().encode("reverse:forward:tcp:8765;localabstract:labs-xr\0");
  const hdr = packHeader(0x4e45504f, 7, 0, data);
  const u = unpackHeader(hdr);
  assert.ok(u);
  assert.equal(u.cmd, 0x4e45504f);
  assert.equal(u.arg0, 7);
  assert.equal(u.arg1, 0);
  assert.equal(u.len, data.byteLength);
  assert.equal(u.crc, adbChecksum(data));
  hdr[20] ^= 1;
  assert.equal(unpackHeader(hdr), null, "corrupt magic rejected");
});

// ---------- 2. RFC 6455 WebSocket Server over Byte Stream ----------

function maskClientFrame(opcode, payload, fin = true) {
  const mask = new Uint8Array([0x37, 0xfa, 0x21, 0x3d]);
  const len = payload.byteLength;
  const hdrLen = len < 126 ? 2 : 4;
  const out = new Uint8Array(hdrLen + 4 + len);
  out[0] = (fin ? 0x80 : 0) | (opcode & 0x0f);
  if (len < 126) {
    out[1] = 0x80 | len;
  } else {
    out[1] = 0x80 | 126;
    out[2] = (len >>> 8) & 0xff;
    out[3] = len & 0xff;
  }
  out.set(mask, hdrLen);
  for (let i = 0; i < len; i++) out[hdrLen + 4 + i] = payload[i] ^ mask[i & 3];
  return out;
}

test("ws: RFC 6455 Sec-WebSocket-Accept vector and full stream session", async () => {
  assert.equal(await wsAcceptKey("dGhlIHNhbXBsZSBub25jZQ=="), "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");

  const written = [];
  const received = [];
  let opened = false, closed = false;
  const ws = new WsOverStream(
    { write: (u8) => written.push(u8.slice()), close: () => { closed = true; } },
    {
      onOpen: () => { opened = true; },
      onMessage: (d, bin) => received.push({ d: bin ? d.slice() : d, bin }),
      onClose: () => { closed = true; },
    }
  );

  // Split HTTP upgrade across two chunks
  const req = "GET / HTTP/1.1\r\nHost: 127.0.0.1:8765\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n";
  const reqBytes = new TextEncoder().encode(req);
  ws.feed(reqBytes.subarray(0, 40));
  assert.equal(opened, false);
  ws.feed(reqBytes.subarray(40));
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(opened, true);
  const respStr = new TextDecoder().decode(written[0]);
  assert.match(respStr, /101 Switching Protocols/);
  assert.match(respStr, /Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/);

  // Masked binary frame > 126 bytes (tests 16-bit extended length + zero-copy unmask)
  const big = new Uint8Array(300);
  for (let i = 0; i < big.length; i++) big[i] = (i * 13) & 0xff;
  ws.feed(maskClientFrame(0x2, big, true));
  assert.equal(received.length, 1);
  assert.equal(received[0].bin, true);
  assert.deepEqual(received[0].d, big);

  // Fragmented text frame
  ws.feed(maskClientFrame(0x1, new TextEncoder().encode('{"t":'), false));
  ws.feed(maskClientFrame(0x0, new TextEncoder().encode('"state"}'), true));
  assert.equal(received.length, 2);
  assert.equal(received[1].bin, false);
  assert.equal(received[1].d, '{"t":"state"}');

  // Ping → Pong reply
  const wBefore = written.length;
  ws.feed(maskClientFrame(0x9, new Uint8Array([1, 2, 3]), true));
  assert.equal(written.length, wBefore + 1);
  assert.deepEqual(written[wBefore], encodeWsFrame(0xA, new Uint8Array([1, 2, 3])));

  // Close frame echoes close and shuts stream
  ws.feed(maskClientFrame(0x8, new Uint8Array([0x03, 0xe8]), true));
  assert.equal(closed, true);
});

// ---------- 3. Binary Pose Codec & Zero-Allocation Hot Loop ----------

function makeFakeXR(T, { withHands = true } = {}) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(55, 1, 0.02, 60);
  const stage = new T.Group();
  stage.position.set(0.25, 1.15, -0.85);
  stage.quaternion.setFromEuler(new T.Euler(0.1, -0.4, 0.05));
  stage.scale.setScalar(0.12);
  const winGroup = new T.Group();
  winGroup.position.set(-0.55, 1.05, -0.45);
  winGroup.quaternion.setFromEuler(new T.Euler(-0.3, 0.45, 0));
  winGroup.scale.setScalar(0.95);
  winGroup.visible = true;
  const win = {
    group: winGroup,
    tab: "b",
    hover: null,
    o: { tabs: [{ id: "a" }, { id: "b" }], sig: () => "s1" },
    visible: true,
    invalidate() {},
    frame() {},
  };
  const menuGroup = new T.Group();
  menuGroup.position.set(-0.2, 1.2, -0.35);
  menuGroup.visible = true;
  const hands = [0, 1].map((hi) => {
    const joints = {};
    for (let k = 0; k < JOINTS.length; k++) {
      joints[JOINTS[k]] = {
        visible: k !== 17, // leave one joint missing to test sentinel
        position: new T.Vector3((hi ? 0.2 : -0.2) + k * 0.005, 1.1 + k * 0.003, -0.4 - k * 0.002),
      };
    }
    return { joints };
  });
  const headPose = { pos: new T.Vector3(0.05, 1.62, 0.12), quat: new T.Quaternion().setFromEuler(new T.Euler(-0.12, 0.35, 0.04)) };
  const SRC = [0, 1].map((i) => ({
    i,
    kind: withHands ? "hand" : "controller",
    handed: i === 0 ? "left" : "right",
    active: true,
    down: i === 1,
    pinch: withHands && i === 1,
    pos: new T.Vector3(i ? 0.22 : -0.18, 1.15, -0.42),
    tip: new T.Vector3(i ? 0.24 : -0.16, 1.17, -0.45),
    rayO: new T.Vector3(i ? 0.22 : -0.18, 1.15, -0.42),
    rayD: new T.Vector3(0.1, -0.2, -0.97).normalize(),
  }));
  const rays = [0, 1].map(() => ({ visible: !withHands, scale: { z: 0.5 } }));
  return {
    T,
    mode: "ar",
    SRC,
    hands,
    rays,
    menu: { group: menuGroup },
    head: () => headPose,
    o: { scene, camera, stage, win, here: "fourier-lab-xr", sync: null },
  };
}

test("pose codec: roundtrip accuracy (hands + controllers) and compact size", () => {
  // Controllers only → tiny packet without hand joints
  const ctrlXR = makeFakeXR(THREE, { withHands: false });
  const buf = new ArrayBuffer(512), u8 = new Uint8Array(buf), dv = new DataView(buf);
  const nCtrl = encodePose(ctrlXR, dv);
  assert.ok(nCtrl <= 180, `controller packet should be compact (got ${nCtrl} B)`);
  const pCtrl = createPoseState();
  assert.equal(decodePose(u8.subarray(0, nCtrl), pCtrl), true);
  assert.equal((pCtrl.flags & (F_HAND0 | F_HAND1)), 0);
  assert.equal((pCtrl.flags & (F_STAGE | F_WIN | F_WIN_VIS | F_MENU_VIS | F_AR)), F_STAGE | F_WIN | F_WIN_VIS | F_MENU_VIS | F_AR);
  assert.ok(Math.abs(pCtrl.src[1].rayLen - 0.6) < 0.002);
  assert.ok((pCtrl.src[1].flags & (S_ACTIVE | S_DOWN)) === (S_ACTIVE | S_DOWN));

  // Two tracked hands → quantized 0.5 mm joints + missing joint NaN
  const handXR = makeFakeXR(THREE, { withHands: true });
  const nHand = encodePose(handXR, dv);
  assert.ok(nHand <= 480, `two-hand packet should stay under 480 B (got ${nHand} B)`);
  const pHand = createPoseState();
  assert.equal(decodePose(u8.subarray(0, nHand), pHand), true);
  assert.equal((pHand.flags & (F_HAND0 | F_HAND1)), F_HAND0 | F_HAND1);
  assert.ok(Math.abs(pHand.headPos.y - 1.62) < 1e-5);
  assert.ok(Math.abs(pHand.stageScale - 0.12) < 1e-5);
  assert.equal(pHand.winTab, 1);
  assert.ok(Number.isNaN(pHand.joints[0][17 * 3]), "missing joint decodes as NaN");
  assert.ok(Math.abs(pHand.joints[1][4 * 3] - (0.2 + 4 * 0.005)) < 0.0006, "joint precision <= 0.5 mm");
});

test("pose codec + spectator hot path: ZERO THREE.js allocations per frame", () => {
  let made = 0;
  class V extends THREE.Vector3 { constructor(...a) { super(...a); made++; } }
  class Q extends THREE.Quaternion { constructor(...a) { super(...a); made++; } }
  class M extends THREE.Matrix4 { constructor(...a) { super(...a); made++; } }
  const T = { ...THREE, Vector3: V, Quaternion: Q, Matrix4: M };

  const xr = makeFakeXR(T, { withHands: true });
  const sp = new XRSpectator(xr, {});
  sp._enterSpectate();
  sp.setView("orbit");
  const buf = new ArrayBuffer(512), u8 = new Uint8Array(buf), dv = new DataView(buf);

  // Warm up one frame
  const n0 = encodePose(xr, dv);
  sp._onMessage(u8.subarray(0, n0), true);
  sp.applyFrame(100, 0.016, 1);

  const afterWarmup = made;
  for (let f = 0; f < 200; f++) {
    xr.head().pos.x += 0.001;
    const n = encodePose(xr, dv);
    sp._onMessage(u8.subarray(0, n), true);
    sp.applyFrame(100 + f * 33, 0.033, f);
  }
  sp.setView("pov");
  for (let f = 0; f < 100; f++) {
    xr.head().pos.z -= 0.001;
    const n = encodePose(xr, dv);
    sp._onMessage(u8.subarray(0, n), true);
    sp.applyFrame(7000 + f * 33, 0.033, f);
  }
  assert.equal(made, afterWarmup, "no Vector3/Quaternion/Matrix4 allocations in pose encode/decode/spectator hot loop");
  sp.disconnect("test");
});

// ---------- 4. Quest XRSender Adaptive Rate, Deadband, Backpressure & State Diff ----------

test("sender: adaptive 30 Hz moving / 2 Hz still, backpressure guard, dirty-checked state + keyframe", () => {
  const xr = makeFakeXR(THREE, { withHands: false });
  let kVal = 1.0, keyframeCalls = 0;
  xr.o.sync = {
    sig: () => String(kVal),
    get: (isKf) => { if (isKf) keyframeCalls++; return { k: kVal }; },
  };
  const sentBin = [], sentTxt = [];
  let mockWs = null;
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 1; this.bufferedAmount = 0; mockWs = this; }
    send(d) { if (typeof d === "string") sentTxt.push(JSON.parse(d)); else sentBin.push(d.slice()); }
    close() { this.readyState = 3; }
  }
  const sender = new XRSender(xr, { WebSocket: FakeWS });
  sender.start();
  mockWs.onopen();

  // First tick sends pose + initial keyframe state
  sender.tick(1000);
  assert.equal(sentBin.length, 1);
  assert.equal(sentTxt.length, 1);
  assert.equal(keyframeCalls, 1);
  assert.equal(sentTxt[0].state.k, 1.0);

  // No motion, within 500 ms idle window → skipped (saves battery!)
  sender.tick(1040);
  sender.tick(1120);
  sender.tick(1300);
  assert.equal(sentBin.length, 1, "still headset does not spam 30 Hz poses");
  assert.equal(sentTxt.length, 1, "unchanged state does not re-send JSON");

  // 500 ms heartbeat fires even when still
  sender.tick(1510);
  assert.equal(sentBin.length, 2, "2 Hz heartbeat fires after 500 ms");

  // Moving head sends at 30 Hz (every >=33 ms)
  xr.head().pos.x += 0.05;
  sender.tick(1550);
  assert.equal(sentBin.length, 3);

  // Backpressure guard skips send if bufferedAmount > 4096
  mockWs.bufferedAmount = 8192;
  xr.head().pos.x += 0.05;
  sender.tick(1600);
  assert.equal(sentBin.length, 3, "backpressure guard skips frame");
  mockWs.bufferedAmount = 0;

  // State change triggers one JSON send; hello triggers fresh keyframe
  kVal = 2.5;
  sender.tick(1720);
  assert.equal(sentTxt.length, 2);
  assert.equal(sentTxt[1].state.k, 2.5);
  mockWs.onmessage({ data: JSON.stringify({ t: "hello" }) });
  sender.tick(1730);
  assert.equal(keyframeCalls, 2, "hello forces immediate state keyframe");
  sender.stop();
});

// ---------- 5. PC XRSpectator 1st/3rd Person Views & Teardown ----------

test("spectator: 1st-person POV hides visor & smooths camera; 3rd-person shows visor & restores FOV/stage", async () => {
  const xr = makeFakeXR(THREE, { withHands: true });
  let placedCalls = 0, appliedState = null;
  xr.o.sync = {
    apply: (s) => { appliedState = s; },
    placeCamera: () => { placedCalls++; },
  };
  const sp = new XRSpectator(xr, {});
  const origStagePos = xr.o.stage.position.clone();
  sp._enterSpectate();

  // Send pose with moved stage
  const buf = new ArrayBuffer(512), u8 = new Uint8Array(buf), dv = new DataView(buf);
  xr.o.stage.position.set(1.2, 1.3, -1.5);
  const n = encodePose(xr, dv);
  xr.o.stage.position.copy(origStagePos); // reset local stage before receiving
  sp._onMessage(u8.subarray(0, n), true);
  sp._onMessage(JSON.stringify({ t: "state", slug: "fourier-lab-xr", tab: "b", state: { f: 3.25 } }), false);
  assert.deepEqual(appliedState, { f: 3.25 });

  // 1st-person mode (default)
  sp.applyFrame(100, 0.033, 1);
  assert.equal(xr.o.camera.fov, 72);
  assert.equal(sp.avatar.head.visible, false, "visor hidden in 1st-person");
  assert.equal(sp.avatar.hands[0].visible, true, "hands visible in 1st-person");
  assert.ok(xr.o.camera.position.distanceTo(xr.head().pos) < 1e-4);
  assert.ok(Math.abs(xr.o.stage.position.x - 1.2) < 1e-4, "stage synced from headset");

  // Switch to 3rd-person mode
  sp.setView("orbit");
  sp.applyFrame(133, 0.033, 2);
  assert.equal(xr.o.camera.fov, 55, "original desktop FOV restored");
  assert.equal(sp.avatar.head.visible, true, "visor + frustum shown in 3rd-person");
  assert.ok(placedCalls >= 1, "orbit camera snapped on view switch");

  // Disconnect restores original stage and disposes avatar
  await sp.disconnect("done");
  assert.equal(sp.active, false);
  assert.equal(sp.avatar, null);
  assert.ok(xr.o.stage.position.distanceTo(origStagePos) < 1e-5, "stage restored on disconnect");
  assert.equal(xr.o.win.group.visible, false);
});

test("arrivalSpectate parses ?spectate=1 and ?spectate=local only", () => {
  assert.equal(arrivalSpectate("?spectate=1"), "1");
  assert.equal(arrivalSpectate("?foo=1&spectate=local"), "local");
  assert.equal(arrivalSpectate("?spectate=2"), null);
  assert.equal(arrivalSpectate(""), null);
});

test("all XR labs and template/xr wire sync and frameSync", () => {
  const apps = JSON.parse(readFileSync(new URL("../apps.json", import.meta.url), "utf8")).apps;
  const xrSlugs = apps.filter((a) => a.kind === "xr").map((a) => a.slug);
  assert.ok(xrSlugs.length >= 8);
  for (const slug of xrSlugs) {
    const src = readFileSync(new URL(`../apps/${slug}/js/app.js`, import.meta.url), "utf8");
    assert.match(src, /\bsync\s*:/, `${slug} missing sync hook in XRApp`);
    assert.match(src, /xr\.frameSync\(/, `${slug} missing xr.frameSync() in animation loop`);
  }
  const tpl = readFileSync(new URL("../template/xr/js/app.js", import.meta.url), "utf8");
  assert.match(tpl, /\bsync\s*:/, "template/xr missing sync hook");
  assert.match(tpl, /xr\.frameSync\(/, "template/xr missing xr.frameSync()");
});
