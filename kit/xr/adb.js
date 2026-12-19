// Labs kit · xr/adb.js
// Zero-dependency WebUSB ADB client + RFC 6455 WebSocket server over an ADB reverse tunnel.
// Loaded lazily on the PC only when the user clicks "Follow headset" (zero RAM/CPU/parse cost on the Quest).
//
// Flow:
//   PC PWA (Chrome/Edge, WebUSB) ──USB-C──▶ Quest adbd (reverse:forward:tcp:8765;localabstract:labs-xr)
//   Quest PWA (Meta Quest Browser) connects to ws://127.0.0.1:8765
//   adbd opens a reverse stream to the PC PWA → WsOverAdb completes the WS handshake in JS.

export const ADB_PORT = 8765;
export const ADB_TARGET = "localabstract:labs-xr";
export const ADB_FILTER = { classCode: 0xff, subclassCode: 0x42, protocolCode: 0x01 };

const A_CNXN = 0x4e584e43;
const A_AUTH = 0x48545541;
const A_OPEN = 0x4e45504f;
const A_OKAY = 0x59414b4f;
const A_CLSE = 0x45534c43;
const A_WRTE = 0x45545257;

const AUTH_TOKEN = 1;
const AUTH_SIGNATURE = 2;
const AUTH_RSAPUBLICKEY = 3;

const ADB_VERSION = 0x01000001;
const ADB_MAXDATA = 256 * 1024;
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const KEY_STORAGE = "labs.xr.adbKey.v1";

// ASN.1 DigestInfo prefix for SHA-1 (RFC 8017 §9.2)
const SHA1_PREFIX = new Uint8Array([0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14]);

const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- base64 & BigInt RSA helpers (pure JS, tested in Node) ----------

function b64UrlToBytes(s) {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function bytesToBigInt(bytes) {
  let n = 0n;
  for (let i = 0; i < bytes.length; i++) n = (n << 8n) | BigInt(bytes[i]);
  return n;
}

function bigIntToBytes(n, len) {
  const out = new Uint8Array(len);
  let v = n;
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function modPow(base, exp, mod) {
  let res = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) res = (res * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return res;
}

// Extended Euclidean modular inverse of a mod m
function modInv(a, m) {
  let t = 0n, nt = 1n, r = m, nr = ((a % m) + m) % m;
  while (nr !== 0n) {
    const q = r / nr;
    [t, nt] = [nt, t - q * nt];
    [r, nr] = [nr, r - q * nr];
  }
  if (r > 1n) throw new Error("not invertible");
  return t < 0n ? t + m : t;
}

// Build Android's 524-byte RSAPublicKey struct (len=64, n0inv, n[64], rr[64], exponent)
// and format as "<base64> labs@matephis\0".
export function rsaPubKeyToAdb(jwk, label = "labs@matephis") {
  const n = bytesToBigInt(b64UrlToBytes(jwk.n));
  const e = Number(bytesToBigInt(b64UrlToBytes(jwk.e)));
  const r32 = 1n << 32n;
  const n0inv = Number((r32 - modInv(n & 0xffffffffn, r32)) & 0xffffffffn);
  const rr = (1n << 4096n) % n; // R^2 mod n, R = 2^2048

  const buf = new ArrayBuffer(524);
  const dv = new DataView(buf);
  dv.setUint32(0, 64, true); // RSANUMWORDS = 2048 / 32
  dv.setUint32(4, n0inv, true);
  let vn = n, vr = rr;
  for (let i = 0; i < 64; i++) {
    dv.setUint32(8 + i * 4, Number(vn & 0xffffffffn), true);
    vn >>= 32n;
    dv.setUint32(8 + 256 + i * 4, Number(vr & 0xffffffffn), true);
    vr >>= 32n;
  }
  dv.setUint32(520, e, true);
  return enc.encode(bytesToB64(new Uint8Array(buf)) + " " + label + "\0");
}

// Sign ADB's 20-byte pre-hashed SHA-1 AUTH_TOKEN with RSASSA-PKCS1-v1_5 using CRT (4× faster than plain modPow).
export function rsaSignToken(token, jwk) {
  const k = 256; // 2048-bit key
  const em = new Uint8Array(k);
  const psLen = k - 3 - SHA1_PREFIX.length - token.length;
  if (psLen < 8) throw new Error("invalid ADB auth token length");
  em[0] = 0x00;
  em[1] = 0x01;
  em.fill(0xff, 2, 2 + psLen);
  em[2 + psLen] = 0x00;
  em.set(SHA1_PREFIX, 3 + psLen);
  em.set(token, 3 + psLen + SHA1_PREFIX.length);

  const m = bytesToBigInt(em);
  let s;
  if (jwk.p && jwk.q && jwk.dp && jwk.dq && jwk.qi) {
    const p = bytesToBigInt(b64UrlToBytes(jwk.p));
    const q = bytesToBigInt(b64UrlToBytes(jwk.q));
    const dp = bytesToBigInt(b64UrlToBytes(jwk.dp));
    const dq = bytesToBigInt(b64UrlToBytes(jwk.dq));
    const qi = bytesToBigInt(b64UrlToBytes(jwk.qi));
    const m1 = modPow(m % p, dp, p);
    const m2 = modPow(m % q, dq, q);
    const h = (qi * (((m1 - m2) % p) + p)) % p;
    s = m2 + h * q;
  } else {
    const n = bytesToBigInt(b64UrlToBytes(jwk.n));
    const d = bytesToBigInt(b64UrlToBytes(jwk.d));
    s = modPow(m, d, n);
  }
  return bigIntToBytes(s, k);
}

// Load or generate a persistent RSA-2048 JWK keypair so the Quest remembers this PC ("Always allow").
export async function loadOrCreateKey(storage) {
  const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
  if (st) {
    try {
      const raw = st.getItem(KEY_STORAGE);
      if (raw) {
        const jwk = JSON.parse(raw);
        if (jwk && jwk.n && jwk.d && jwk.e) return jwk;
      }
    } catch (e) { /* regenerate */ }
  }
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-1" },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  if (st) {
    try { st.setItem(KEY_STORAGE, JSON.stringify(jwk)); } catch (e) { /* private mode */ }
  }
  return jwk;
}

// ---------- ADB packet framing ----------

export function adbChecksum(data) {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum = (sum + data[i]) >>> 0;
  return sum;
}

export function packHeader(cmd, arg0, arg1, data, out = new Uint8Array(24)) {
  const dv = new DataView(out.buffer, out.byteOffset, 24);
  const len = data ? data.byteLength : 0;
  dv.setUint32(0, cmd, true);
  dv.setUint32(4, arg0 >>> 0, true);
  dv.setUint32(8, arg1 >>> 0, true);
  dv.setUint32(12, len >>> 0, true);
  dv.setUint32(16, len ? adbChecksum(data) : 0, true);
  dv.setUint32(20, (cmd ^ 0xffffffff) >>> 0, true);
  return out;
}

export function unpackHeader(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, 24);
  const cmd = dv.getUint32(0, true);
  const arg0 = dv.getUint32(4, true);
  const arg1 = dv.getUint32(8, true);
  const len = dv.getUint32(12, true);
  const crc = dv.getUint32(16, true);
  const magic = dv.getUint32(20, true);
  if (magic !== ((cmd ^ 0xffffffff) >>> 0)) return null;
  return { cmd, arg0, arg1, len, crc };
}

// ---------- minimal RFC 6455 WebSocket server over a raw byte stream ----------

export async function wsAcceptKey(clientKey) {
  const hash = await crypto.subtle.digest("SHA-1", enc.encode(clientKey.trim() + WS_GUID));
  return bytesToB64(new Uint8Array(hash));
}

export function encodeWsFrame(opcode, payload) {
  const data = typeof payload === "string" ? enc.encode(payload) : payload;
  const len = data ? data.byteLength : 0;
  let hdrLen = 2;
  if (len >= 126 && len < 65536) hdrLen = 4;
  else if (len >= 65536) hdrLen = 10;
  const out = new Uint8Array(hdrLen + len);
  out[0] = 0x80 | (opcode & 0x0f);
  if (len < 126) {
    out[1] = len;
  } else if (len < 65536) {
    out[1] = 126;
    out[2] = (len >>> 8) & 0xff;
    out[3] = len & 0xff;
  } else {
    out[1] = 127;
    const hi = Math.floor(len / 4294967296);
    const lo = len >>> 0;
    out[2] = (hi >>> 24) & 0xff; out[3] = (hi >>> 16) & 0xff; out[4] = (hi >>> 8) & 0xff; out[5] = hi & 0xff;
    out[6] = (lo >>> 24) & 0xff; out[7] = (lo >>> 16) & 0xff; out[8] = (lo >>> 8) & 0xff; out[9] = lo & 0xff;
  }
  if (len) out.set(data, hdrLen);
  return out;
}

// Pure WebSocket protocol session over a bidirectional byte stream (tested in Node without USB).
export class WsOverStream {
  constructor(stream, callbacks) {
    this.stream = stream; // { write(u8), close() }
    this.cb = callbacks || {}; // { onOpen, onMessage(u8|string, isBinary), onPong(u8), onClose }
    this.upgraded = false;
    this.closed = false;
    this.lastRxAt = Date.now();
    this._upgrading = false;
    this._buf = new Uint8Array(4096);
    this._len = 0;
    this._fragOp = 0;
    this._fragChunks = [];
    this._fragLen = 0;
  }

  feed(chunk) {
    if (this.closed || !chunk || !chunk.byteLength) return;
    this.lastRxAt = Date.now();
    const need = this._len + chunk.byteLength;
    if (need > 512 * 1024) { this.close(); return; }
    if (need > this._buf.length) {
      let cap = this._buf.length;
      while (cap < need) cap *= 2;
      const next = new Uint8Array(cap);
      next.set(this._buf.subarray(0, this._len));
      this._buf = next;
    }
    this._buf.set(chunk, this._len);
    this._len = need;
    if (!this.upgraded) {
      if (!this._upgrading) this._tryUpgrade();
    } else {
      this._parseFrames();
    }
  }

  _consume(n) {
    if (n <= 0) return;
    const rem = this._len - n;
    if (rem > 0) this._buf.copyWithin(0, n, this._len);
    this._len = rem;
  }

  async _tryUpgrade() {
    if (this._upgrading || this.upgraded || this.closed) return;
    // Look for "\r\n\r\n"
    let end = -1;
    for (let i = 0; i <= this._len - 4; i++) {
      if (this._buf[i] === 13 && this._buf[i + 1] === 10 && this._buf[i + 2] === 13 && this._buf[i + 3] === 10) {
        end = i + 4;
        break;
      }
    }
    if (end < 0) {
      if (this._len > 16384) this.close();
      return;
    }
    this._upgrading = true;
    const req = dec.decode(this._buf.subarray(0, end));
    this._consume(end);
    const m = /^sec-websocket-key:\s*([^\r\n]+)/im.exec(req);
    if (!m) {
      this.stream.write(enc.encode("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n"));
      this.close();
      return;
    }
    let accept;
    try {
      accept = await wsAcceptKey(m[1]);
    } catch (e) {
      this.close();
      return;
    }
    if (this.closed) return;
    const resp =
      "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
    this.stream.write(enc.encode(resp));
    this.upgraded = true;
    this._upgrading = false;
    this.lastRxAt = Date.now();
    if (this.cb.onOpen) this.cb.onOpen(this);
    if (this._len > 0) this._parseFrames();
  }

  _parseFrames() {
    while (this._len >= 2 && !this.closed) {
      const b0 = this._buf[0], b1 = this._buf[1];
      const fin = (b0 & 0x80) !== 0;
      const op = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this._len < 4) return;
        len = (this._buf[2] << 8) | this._buf[3];
        off = 4;
      } else if (len === 127) {
        if (this._len < 10) return;
        const hi = (this._buf[2] * 16777216) + ((this._buf[3] << 16) | (this._buf[4] << 8) | this._buf[5]);
        const lo = ((this._buf[6] << 24) >>> 0) + ((this._buf[7] << 16) | (this._buf[8] << 8) | this._buf[9]);
        len = hi * 4294967296 + lo;
        off = 10;
      }
      const total = off + (masked ? 4 : 0) + len;
      if (this._len < total) return;

      const pOff = off + (masked ? 4 : 0);
      if (masked) {
        const m0 = this._buf[off], m1 = this._buf[off + 1], m2 = this._buf[off + 2], m3 = this._buf[off + 3];
        for (let i = 0; i < len; i++) {
          const mk = (i & 3) === 0 ? m0 : (i & 3) === 1 ? m1 : (i & 3) === 2 ? m2 : m3;
          this._buf[pOff + i] ^= mk;
        }
      }
      const view = this._buf.subarray(pOff, pOff + len);
      this.lastRxAt = Date.now();

      if (op === 0x8) {
        const code = view.slice(0, 2);
        this._consume(total);
        this.stream.write(encodeWsFrame(0x8, code));
        this.close();
        return;
      }
      if (op === 0x9) {
        const pong = view.slice();
        this._consume(total);
        this.stream.write(encodeWsFrame(0xA, pong));
        continue;
      }
      if (op === 0xA) {
        const pongData = view.slice();
        this._consume(total);
        if (this.cb.onPong) this.cb.onPong(pongData);
        continue;
      }

      if (op === 0x1 || op === 0x2) {
        if (fin && !this._fragChunks.length) {
          // Zero-copy delivery for single-frame messages (consumed synchronously before _consume shifts _buf)
          this._deliver(op, view);
          this._consume(total);
        } else {
          this._fragOp = op;
          this._fragChunks = [view.slice()];
          this._fragLen = len;
          this._consume(total);
        }
      } else if (op === 0x0 && this._fragOp) {
        this._fragChunks.push(view.slice());
        this._fragLen += len;
        this._consume(total);
        if (fin) {
          const full = new Uint8Array(this._fragLen);
          let pos = 0;
          for (const c of this._fragChunks) { full.set(c, pos); pos += c.byteLength; }
          const fop = this._fragOp;
          this._fragOp = 0;
          this._fragChunks = [];
          this._fragLen = 0;
          this._deliver(fop, full);
        }
      } else {
        this._consume(total);
      }
    }
  }

  _deliver(op, payload) {
    if (!this.cb.onMessage) return;
    if (op === 0x2) this.cb.onMessage(payload, true);
    else this.cb.onMessage(dec.decode(payload), false);
  }

  sendBinary(u8) {
    if (!this.upgraded || this.closed) return;
    this.stream.write(encodeWsFrame(0x2, u8));
  }

  sendText(str) {
    if (!this.upgraded || this.closed) return;
    this.stream.write(encodeWsFrame(0x1, str));
  }

  sendPing(payload) {
    if (!this.upgraded || this.closed) return;
    this.stream.write(encodeWsFrame(0x9, payload || new Uint8Array(0)));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this._upgrading = false;
    this.stream.close();
    if (this.cb.onClose) this.cb.onClose(this);
  }
}

// ---------- WebUSB ADB host + reverse tunnel ----------

export function findAdbEndpoint(device) {
  for (const cfg of device.configurations || []) {
    for (const iface of cfg.interfaces || []) {
      for (const alt of iface.alternates || []) {
        if (alt.interfaceClass === 0xff && alt.interfaceSubclass === 0x42 && alt.interfaceProtocol === 0x01) {
          let epIn = null, epOut = null;
          for (const ep of alt.endpoints || []) {
            if (ep.type !== "bulk") continue;
            if (ep.direction === "in") epIn = ep;
            if (ep.direction === "out") epOut = ep;
          }
          if (epIn && epOut) {
            const packetSizeIn = epIn.packetSize || 512;
            const packetSizeOut = epOut.packetSize || 512;
            return {
              configurationValue: cfg.configurationValue,
              interfaceNumber: iface.interfaceNumber,
              alternateSetting: alt.alternateSetting,
              epIn: epIn.endpointNumber,
              epOut: epOut.endpointNumber,
              packetSizeIn,
              packetSizeOut,
              packetSize: packetSizeOut,
            };
          }
        }
      }
    }
  }
  return null;
}

// Prefer Meta/Oculus/Quest headsets when multiple ADB devices are permitted.
export function pickAdbDevice(devices) {
  const adbDevices = (devices || []).filter((d) => !!findAdbEndpoint(d));
  if (!adbDevices.length) return null;
  const quest = adbDevices.find((d) => /quest|oculus|meta/i.test(`${d.manufacturerName || ""} ${d.productName || ""}`));
  return quest || adbDevices[0];
}

export class AdbReverseWsHost {
  constructor(opts) {
    this.o = Object.assign({
      port: ADB_PORT,
      target: ADB_TARGET,
      handshakeTimeoutMs: 8000,
      allowTimeoutMs: 60000,
      pingIntervalMs: 4000,
      clientTimeoutMs: 12000,
    }, opts);
    this.device = null;
    this.ep = null;
    this.connected = false;
    this.closed = false;
    this.maxData = ADB_MAXDATA;
    this._nextLocalId = 1;
    this._streams = new Map(); // localId → stream record
    this._txChain = Promise.resolve();
    this._ws = null; // active Quest WebSocket client
    this._zlp = new Uint8Array(0);
    // Persistent bulk-IN staging buffer: always read multiples of epIn.packetSize to prevent USB babble errors.
    this._rxBuf = new Uint8Array(65536);
    this._rxHead = 0;
    this._rxTail = 0;
    this._readChunkSize = 16384;
    this._keepaliveTimer = 0;
    this._usbListener = null;
    this.stats = { rxBytes: 0, txBytes: 0, rxPackets: 0, txPackets: 0, wsMsgs: 0, pings: 0, pongs: 0, lastRxAt: 0 };
    this._onUsbDisconnect = (e) => {
      if (e.device === this.device) {
        this._log("warn", "usb-disconnect-event");
        this.close("usb-disconnected");
      }
    };
  }

  get hasClient() {
    return !!(this._ws && !this._ws.closed && this._ws.upgraded);
  }

  _log(level, msg, data) {
    if (this.o.onLog) {
      try { this.o.onLog(level, msg, data); } catch (e) { /* ignore */ }
    }
  }

  _usb() {
    return this.o.usb || (typeof navigator !== "undefined" && navigator.usb ? navigator.usb : null);
  }

  // Pick a device (user gesture) or reuse an already-permitted one (silent=true for auto-reconnect across lab switches).
  async connect(silent = false) {
    const usb = this._usb();
    if (!usb) {
      throw new Error("WebUSB is not available in this browser");
    }
    let dev = null;
    if (silent) {
      const list = await usb.getDevices();
      dev = pickAdbDevice(list);
      this._log("info", "usb-get-devices", { count: list.length, found: !!dev, product: dev && dev.productName });
      if (!dev) return false;
    } else {
      this._log("info", "usb-request-device");
      dev = await usb.requestDevice({ filters: [ADB_FILTER] });
    }
    this.device = dev;
    this.closed = false;
    this._rxHead = 0;
    this._rxTail = 0;
    this._txChain = Promise.resolve();
    this.ep = findAdbEndpoint(dev);
    if (!this.ep) {
      this.device = null;
      throw new Error("ADB USB interface not found on selected device");
    }
    // Always request a clean multiple of epIn.packetSize (>= 4096 B, ~16 KB) so xHCI never babbles on bulk IN.
    const pktIn = Math.max(64, this.ep.packetSizeIn || 512);
    this._readChunkSize = Math.max(pktIn, Math.ceil(16384 / pktIn) * pktIn);
    this._log("info", "usb-open", {
      product: dev.productName,
      iface: this.ep.interfaceNumber,
      epIn: this.ep.epIn,
      epOut: this.ep.epOut,
      pktIn: this.ep.packetSizeIn,
      pktOut: this.ep.packetSizeOut,
      readChunk: this._readChunkSize,
    });

    try {
      if (!dev.opened) await dev.open();
      if (!dev.configuration || dev.configuration.configurationValue !== this.ep.configurationValue) {
        await dev.selectConfiguration(this.ep.configurationValue);
      }
      try {
        await dev.claimInterface(this.ep.interfaceNumber);
      } catch (err) {
        const busy = new Error("ADB interface busy (close Meta Quest Developer Hub or run 'adb kill-server')");
        busy.code = "USB_BUSY";
        busy.cause = err;
        throw busy;
      }
      if (usb.addEventListener) {
        usb.addEventListener("disconnect", this._onUsbDisconnect);
        this._usbListener = usb;
      }

      const jwk = this.o.key || await loadOrCreateKey(this.o.storage);
      await this._handshake(jwk);
      this._readLoop(); // runs asynchronously until close
      await this._setupReverse();
      this.connected = true;
      this._log("info", "adb-ready", { maxData: this.maxData, port: this.o.port });
      return true;
    } catch (err) {
      this._log("error", "connect-failed", { code: err && err.code, msg: err && err.message });
      await this._cleanup("connect-failed", false);
      throw err;
    }
  }

  async _transferOutChecked(data) {
    const dev = this.device;
    if (this.closed || !dev) return;
    let res = await dev.transferOut(this.ep.epOut, data);
    if (res && res.status === "stall") {
      this._log("warn", "usb-tx-stall-retry", { len: data.byteLength });
      if (dev.clearHalt) await dev.clearHalt("out", this.ep.epOut);
      res = await dev.transferOut(this.ep.epOut, data);
    }
    if (res && res.status && res.status !== "ok") {
      throw new Error("usb-tx-" + res.status);
    }
    this.stats.txBytes += data.byteLength;
  }

  // Serialized USB bulk OUT transfer (header + optional payload + ZLP when exact multiple of packetSizeOut)
  _sendPacket(cmd, arg0, arg1, data, propagate = false) {
    const payload = data && data.byteLength ? data : null;
    const hdr = packHeader(cmd, arg0, arg1, payload, new Uint8Array(24));
    const p = this._txChain.then(async () => {
      if (this.closed || !this.device) return;
      await this._transferOutChecked(hdr);
      if (payload) {
        await this._transferOutChecked(payload);
        if (payload.byteLength % this.ep.packetSizeOut === 0) {
          await this._transferOutChecked(this._zlp);
        }
      }
      this.stats.txPackets++;
    });
    // Keep _txChain alive for teardown while ensuring real TX errors tear down the connection immediately.
    this._txChain = p.catch((err) => {
      if (!this.closed) {
        this._log("error", "usb-tx-error", { msg: err && err.message });
        this.close((err && err.message) || "usb-tx-error");
      }
    });
    return propagate ? p : this._txChain;
  }

  _rxAvailable() {
    return this._rxTail - this._rxHead;
  }

  _drainRxBuf() {
    this._rxHead = 0;
    this._rxTail = 0;
  }

  _appendRx(chunk) {
    const n = chunk.byteLength;
    if (!n) return;
    const avail = this._rxTail - this._rxHead;
    if (avail === 0) {
      this._rxHead = 0;
      this._rxTail = 0;
    }
    if (this._rxTail + n > this._rxBuf.length) {
      if (avail + n <= this._rxBuf.length) {
        this._rxBuf.copyWithin(0, this._rxHead, this._rxTail);
        this._rxHead = 0;
        this._rxTail = avail;
      } else {
        let cap = this._rxBuf.length;
        while (cap < avail + n) cap *= 2;
        const next = new Uint8Array(cap);
        if (avail > 0) next.set(this._rxBuf.subarray(this._rxHead, this._rxTail), 0);
        this._rxBuf = next;
        this._rxHead = 0;
        this._rxTail = avail;
      }
    }
    this._rxBuf.set(chunk, this._rxTail);
    this._rxTail += n;
  }

  async _fillRx() {
    let stalledOnce = false;
    while (!this.closed) {
      const dev = this.device;
      if (!dev) throw new Error("usb-closed");
      const r = await dev.transferIn(this.ep.epIn, this._readChunkSize);
      if (this.closed) return false;
      if (r.status === "stall" && !stalledOnce && dev.clearHalt) {
        stalledOnce = true;
        this._log("warn", "usb-rx-stall-retry");
        await dev.clearHalt("in", this.ep.epIn);
        continue;
      }
      if (r.status !== "ok" || !r.data) {
        throw new Error("usb-rx-" + (r ? r.status : "empty"));
      }
      if (r.data.byteLength === 0) continue; // ignore ZLP
      const chunk = new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength);
      this.stats.rxBytes += chunk.byteLength;
      this.stats.lastRxAt = Date.now();
      this._appendRx(chunk);
      return true;
    }
    return false;
  }

  async _readBytes(len) {
    if (len === 0) return new Uint8Array(0);
    while (this._rxAvailable() < len) {
      const ok = await this._fillRx();
      if (!ok) return null;
    }
    const out = this._rxBuf.slice(this._rxHead, this._rxHead + len);
    this._rxHead += len;
    if (this._rxHead === this._rxTail) {
      this._rxHead = 0;
      this._rxTail = 0;
    }
    return out;
  }

  async _readPacket() {
    const hdrBytes = await this._readBytes(24);
    if (!hdrBytes) return null;
    const hdr = unpackHeader(hdrBytes);
    if (!hdr || hdr.len > ADB_MAXDATA) {
      const err = new Error("Corrupt ADB header");
      err.code = "ADB_CORRUPT_HEADER";
      throw err;
    }
    const data = hdr.len ? await this._readBytes(hdr.len) : new Uint8Array(0);
    if (!data) return null;
    this.stats.rxPackets++;
    return { ...hdr, data };
  }

  _withTimeout(promise, ms, label) {
    if (!ms || ms <= 0) return promise;
    let timer = 0;
    return Promise.race([
      promise.finally(() => clearTimeout(timer)),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(label);
          err.code = "TIMEOUT";
          reject(err);
        }, ms);
      }),
    ]);
  }

  async _handshake(jwk) {
    const banner = enc.encode("host::features=stat_v2,cmd\0");
    await this._sendPacket(A_CNXN, ADB_VERSION, ADB_MAXDATA, banner, true);
    let sentSig = false;
    let sentPub = false;
    let resyncs = 0;
    let stalePackets = 0;
    while (!this.closed) {
      const timeoutMs = sentPub ? this.o.allowTimeoutMs : this.o.handshakeTimeoutMs;
      let p;
      try {
        p = await this._withTimeout(this._readPacket(), timeoutMs, sentPub ? "ADB allow-prompt timeout" : "ADB handshake timeout");
      } catch (err) {
        if (err && err.code === "ADB_CORRUPT_HEADER" && resyncs < 3) {
          resyncs++;
          this._log("warn", "adb-handshake-resync", { attempt: resyncs });
          this._drainRxBuf();
          await this._sendPacket(A_CNXN, ADB_VERSION, ADB_MAXDATA, banner, true);
          continue;
        }
        throw err;
      }
      if (!p) throw new Error("Disconnected during ADB handshake");
      if (p.cmd === A_CNXN) {
        this.maxData = Math.min(ADB_MAXDATA, p.arg1 || 4096);
        this._log("info", "adb-cnxn", { maxData: this.maxData, banner: dec.decode(p.data).replace(/\0+$/, "") });
        return;
      }
      if (p.cmd === A_AUTH && p.arg0 === AUTH_TOKEN) {
        if (!sentSig) {
          sentSig = true;
          this._log("info", "adb-auth-sign");
          const sig = rsaSignToken(p.data, jwk);
          await this._sendPacket(A_AUTH, AUTH_SIGNATURE, 0, sig, true);
        } else if (!sentPub) {
          sentPub = true;
          this._log("info", "adb-auth-pubkey-prompt");
          if (this.o.onAllowPrompt) this.o.onAllowPrompt();
          const pub = rsaPubKeyToAdb(jwk);
          await this._sendPacket(A_AUTH, AUTH_RSAPUBLICKEY, 0, pub, true);
        }
      } else {
        // Ignore stale packets left over from an earlier host session before our A_CNXN took effect.
        stalePackets++;
        this._log("warn", "adb-handshake-stale", { cmd: p.cmd.toString(16), count: stalePackets });
        if (stalePackets === 8) {
          await this._sendPacket(A_CNXN, ADB_VERSION, ADB_MAXDATA, banner, true);
        } else if (stalePackets > 32) {
          throw new Error("ADB handshake flooded by stale session");
        }
      }
    }
  }

  // Open a short-lived control service (e.g. reverse:forward:...) and collect its response
  _controlCommand(service, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const localId = this._nextLocalId++;
      const chunks = [];
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        this._streams.delete(localId);
        reject(new Error("ADB command timeout: " + service));
      }, timeoutMs);
      const rec = {
        localId,
        remoteId: 0,
        ready: false,
        closed: false,
        queue: [],
        onOpen: () => {},
        onData: (d) => chunks.push(d),
        onClose: () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          let total = 0;
          for (const c of chunks) total += c.byteLength;
          const out = new Uint8Array(total);
          let off = 0;
          for (const c of chunks) { out.set(c, off); off += c.byteLength; }
          resolve(dec.decode(out));
        },
        onError: (err) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(err);
        },
      };
      this._streams.set(localId, rec);
      this._sendPacket(A_OPEN, localId, 0, enc.encode(service + "\0"));
    });
  }

  async _setupReverse() {
    // Clear any stale tunnel on the same port first (ignoring FAIL if none existed)
    try { await this._controlCommand(`reverse:killforward:tcp:${this.o.port}`); } catch (e) { /* ok */ }
    const res = await this._controlCommand(`reverse:forward:tcp:${this.o.port};${this.o.target}`);
    this._log("info", "adb-reverse", { res });
    if (res.startsWith("FAIL")) throw new Error("ADB reverse failed: " + res.slice(8));
  }

  _startKeepalive(ws) {
    this._stopKeepalive();
    const interval = this.o.pingIntervalMs;
    if (!interval || interval <= 0) return;
    const timeout = this.o.clientTimeoutMs || interval * 3;
    this._keepaliveTimer = setInterval(() => {
      if (this.closed || this._ws !== ws || ws.closed) {
        this._stopKeepalive();
        return;
      }
      const idle = Date.now() - ws.lastRxAt;
      if (idle > timeout) {
        this._log("warn", "ws-keepalive-timeout", { idleMs: idle });
        ws.close();
        return;
      }
      this.stats.pings++;
      ws.sendPing(new Uint8Array([0x6c, 0x78])); // "lx"
    }, interval);
  }

  _stopKeepalive() {
    if (this._keepaliveTimer) {
      clearInterval(this._keepaliveTimer);
      this._keepaliveTimer = 0;
    }
  }

  _streamWrite(rec, data) {
    if (this.closed || rec.closed) return;
    // Chunk to maxData (usually 256 KB; WS telemetry frames are < 1 KB)
    for (let off = 0; off < data.byteLength; off += this.maxData) {
      rec.queue.push(data.subarray(off, Math.min(data.byteLength, off + this.maxData)));
    }
    this._flushStream(rec);
  }

  _flushStream(rec) {
    if (!rec.ready || rec.closed || !rec.queue.length) return;
    rec.ready = false;
    const chunk = rec.queue.shift();
    this._sendPacket(A_WRTE, rec.localId, rec.remoteId, chunk);
  }

  _closeStream(rec) {
    if (rec.closed) return;
    rec.closed = true;
    this._streams.delete(rec.localId);
    if (rec.remoteId) this._sendPacket(A_CLSE, rec.localId, rec.remoteId, null);
  }

  _acceptReverseStream(remoteId, service) {
    const localId = this._nextLocalId++;
    const rec = {
      localId,
      remoteId,
      ready: true,
      closed: false,
      queue: [],
      onData: null,
      onClose: null,
    };
    this._streams.set(localId, rec);
    this._log("info", "adb-reverse-accept", { localId, remoteId });

    // Replace any previous WS client cleanly
    if (this._ws) {
      const old = this._ws;
      this._ws = null;
      this._stopKeepalive();
      old.close();
    }

    const ws = new WsOverStream(
      {
        write: (u8) => this._streamWrite(rec, u8),
        close: () => this._closeStream(rec),
      },
      {
        onOpen: () => {
          this._ws = ws;
          this._startKeepalive(ws);
          this._log("info", "ws-client-open", { localId });
          if (this.o.onClientOpen) this.o.onClientOpen(ws);
        },
        onMessage: (data, isBinary) => {
          this.stats.wsMsgs++;
          if (this.o.onMessage) this.o.onMessage(data, isBinary);
        },
        onPong: () => {
          this.stats.pongs++;
        },
        onClose: () => {
          if (this._ws === ws) {
            this._ws = null;
            this._stopKeepalive();
            this._log("info", "ws-client-close", { localId });
            if (this.o.onClientClose) this.o.onClientClose();
          }
        },
      }
    );
    rec.onData = (d) => ws.feed(d);
    rec.onClose = () => ws.close();
    this._sendPacket(A_OKAY, localId, remoteId, null);
    void service;
  }

  async _readLoop() {
    try {
      while (!this.closed) {
        const p = await this._readPacket();
        if (!p) break;
        if (p.cmd === A_OPEN) {
          const svc = dec.decode(p.data).replace(/\0+$/, "");
          if (svc === this.o.target) {
            this._acceptReverseStream(p.arg0, svc);
          } else {
            this._sendPacket(A_CLSE, 0, p.arg0, null);
          }
        } else if (p.cmd === A_OKAY) {
          const rec = this._streams.get(p.arg1);
          if (rec) {
            rec.remoteId = p.arg0;
            rec.ready = true;
            this._flushStream(rec);
          }
        } else if (p.cmd === A_WRTE) {
          const rec = this._streams.get(p.arg1);
          if (rec && !rec.closed) {
            if (rec.onData) rec.onData(p.data);
            if (!rec.closed) this._sendPacket(A_OKAY, rec.localId, rec.remoteId, null);
          } else {
            this._sendPacket(A_CLSE, 0, p.arg0, null);
          }
        } else if (p.cmd === A_CLSE) {
          const rec = this._streams.get(p.arg1);
          if (rec) {
            rec.closed = true;
            this._streams.delete(p.arg1);
            if (rec.onClose) rec.onClose();
            if (p.arg0) this._sendPacket(A_CLSE, p.arg1, p.arg0, null);
          }
        }
      }
    } catch (err) {
      if (!this.closed) {
        this._log("error", "read-loop-error", { msg: err && err.message });
        this.close((err && err.message) || "usb-error");
      }
    }
  }

  sendBinary(u8) {
    if (this._ws) this._ws.sendBinary(u8);
  }

  sendText(str) {
    if (this._ws) this._ws.sendText(str);
  }

  async _cleanup(reason, notifyDisconnect) {
    this.closed = true;
    this.connected = false;
    this._stopKeepalive();
    if (this._usbListener && this._usbListener.removeEventListener) {
      this._usbListener.removeEventListener("disconnect", this._onUsbDisconnect);
      this._usbListener = null;
    }
    if (this._ws) {
      const ws = this._ws;
      this._ws = null;
      ws.close();
    }
    for (const rec of this._streams.values()) {
      rec.closed = true;
      if (rec.onError) rec.onError(new Error(reason || "closed"));
    }
    this._streams.clear();
    const dev = this.device;
    const ep = this.ep;
    this.device = null;
    if (dev) {
      try {
        if (ep && dev.releaseInterface) await dev.releaseInterface(ep.interfaceNumber);
      } catch (e) { /* ignore */ }
      try {
        if (dev.close) await dev.close();
      } catch (e) { /* ignore */ }
    }
    if (notifyDisconnect && this.o.onDisconnect) this.o.onDisconnect(reason || "closed");
  }

  async close(reason) {
    if (this.closed) return;
    await this._cleanup(reason, true);
  }
}
