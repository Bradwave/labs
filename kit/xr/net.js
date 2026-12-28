// kit/xr/net.js · the live view over the network, as Motus does it: PeerJS and a short code
//
// The headset (NetHost) takes the peer id "labs-xr-<code>"; whoever has the code connects to it, up to MAX_VIEWERS.
// PeerJS's public server only introduces the devices; the packets of spectator.js then go straight from one to the
// other (WebRTC, encrypted). There is no relay: PeerJS closed its free TURN servers in December 2023 (the library still
// lists them), so on a Wi-Fi that keeps devices apart this does not connect. Viewers only watch: the headset reads
// nothing from them but the connection itself. Loaded only when someone shares or follows.

export const MAX_VIEWERS = 30;
const PREFIX = "labs-xr-";
const RETRY_MS = 3000;
const GIVE_UP_MS = 10 * 60 * 1000; // a viewer waits this long for a headset that went away without saying "bye"
const OPEN_MS = 15000;
const MAX_QUEUED = 64 * 1024; // more than this still to send: the viewer is behind, skip what can be skipped

// the code: 6 characters without look-alikes (0 O, 1 I L, U V): 700 million
const ALPHA = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export function newCode() {
  let s = "";
  while (s.length < 6) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 240 && s.length < 6) s += ALPHA[b % 30];
  return s;
}
export function parseCode(text) {
  const s = String(text || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  return s.length === 6 && [...s].every((c) => ALPHA.includes(c)) ? s : null;
}
export const showCode = (c) => `${c.slice(0, 3)}-${c.slice(3)}`;

export class NetError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // "net-noroom" | "net-full" | "net-ended" | "net-fail"
  }
}

async function loadPeer(o) {
  if (o.Peer) return o.Peer; // tests
  if (!globalThis.Peer) await import("./peerjs.min.js");
  return globalThis.Peer;
}

// ---------- the headset ----------
export class NetHost {
  // o: { code, onChange(), onEnd(reason), peer (PeerJS options) } · onHello: a viewer arrived and needs the whole state
  constructor(o) {
    this.o = o;
    this.conns = new Set();
    this.onHello = null;
    this.online = false; // reachable by new viewers; the ones already connected do not need it
    this.closed = false;
    this.peer = null;
    this._t = 0;
  }
  get viewers() { return this.conns.size; }
  // with a full class everything goes a little less often, so that the headset does not do more work
  get slow() { return Math.max(1, this.conns.size / 10); }

  async start() {
    this.Peer = await loadPeer(this.o);
    if (!this.closed) this._open();
  }
  _open() {
    const peer = (this.peer = new this.Peer(PREFIX + this.o.code, this.o.peer));
    peer.on("open", () => {
      this.online = true;
      this._changed();
    });
    peer.on("connection", (c) => this._accept(c));
    // the server went away (or the Wi-Fi blinked): the viewers stay, ask for the same id again
    const again = () => {
      if (this.closed || this.peer !== peer) return;
      this.online = false;
      this._changed();
      clearTimeout(this._t);
      this._t = setTimeout(() => {
        if (this.closed || this.peer !== peer) return;
        if (peer.destroyed) this._open();
        else if (peer.disconnected) peer.reconnect();
      }, RETRY_MS);
    };
    peer.on("disconnected", again);
    peer.on("error", (e) => {
      // "unavailable-id": still taken by our own page of a moment ago (another lab, a reload). Other errors: the same wait
      if (e.type === "browser-incompatible") this._end("net-fail");
      else if (e.type !== "peer-unavailable" && e.type !== "webrtc") again();
    });
  }
  _accept(c) {
    c.on("open", () => {
      if (this.conns.size >= MAX_VIEWERS) {
        c.send('{"t":"full"}');
        setTimeout(() => c.close(), 500);
        return;
      }
      this.conns.add(c);
      if (this.onHello) this.onHello();
      this._changed();
    });
    const off = () => this.conns.delete(c) && this._changed();
    c.on("close", off);
    c.on("error", off);
  }
  _changed() {
    if (!this.closed && this.o.onChange) this.o.onChange();
  }
  _end(reason) {
    this.close();
    if (this.o.onEnd) this.o.onEnd(reason);
  }

  _send(data, must) {
    for (const c of this.conns) {
      const ch = c.dataChannel;
      if (!c.open || !ch || ch.readyState !== "open") continue;
      if (ch.bufferedAmount < MAX_QUEUED) c.send(data);
      else if (must) c.late = true; // it will need the whole state
      if (c.late && ch.bufferedAmount === 0) {
        c.late = false;
        if (this.onHello) this.onHello();
      }
    }
  }
  sendBinary(u8) { this._send(u8, false); }
  sendText(str) { this._send(str, true); }

  // bye: sharing is over (otherwise the headset is only changing page, and the viewers wait for it)
  close(bye) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this._t);
    const peer = this.peer;
    if (bye) this._send('{"t":"bye"}', true);
    this.conns.clear();
    if (peer) bye ? setTimeout(() => peer.destroy(), 300) : peer.destroy();
  }
}

// ---------- a viewer: the same face as AdbReverseWsHost (adb.js), so that XRSpectator does not care ----------
export class NetViewer {
  // o: { code, onClientOpen(), onClientClose(), onMessage(data, isBinary), onDisconnect(reason), peer (PeerJS options) }
  constructor(o) {
    this.o = o;
    this.closed = false;
    this.hasClient = false;
    this.stats = null;
    this.peer = null;
    this.conn = null;
    this._t = 0;
    this._lost = 0; // when the headset went away
  }
  // resolves when connected; rejects with a NetError if nobody shares with this code
  async connect() {
    this.Peer = await loadPeer(this.o);
    await new Promise((resolve, reject) => {
      this._first = (err) => {
        if (!this._first) return;
        this._first = null;
        clearTimeout(this._guard);
        if (err) {
          this.close();
          reject(err);
        } else resolve();
      };
      this._guard = setTimeout(() => this._first && this._first(new NetError("net-fail")), OPEN_MS);
      this._open();
    });
    return true;
  }
  _open() {
    const peer = (this.peer = new this.Peer(this.o.peer));
    peer.on("open", () => !this.hasClient && this._dial());
    peer.on("error", (e) => {
      if (this.peer !== peer || this.hasClient) return; // the direct link does not need the server any more
      if (this._first) this._first(new NetError(e.type === "peer-unavailable" ? "net-noroom" : "net-fail"));
      else this._again();
    });
  }
  _dial() {
    if (this.closed) return;
    const c = (this.conn = this.peer.connect(PREFIX + this.o.code, { reliable: true, serialization: "raw" }));
    c.on("open", () => {
      if (this.conn !== c || this.closed) return;
      this._lost = 0;
      this.hasClient = true;
      if (this._first) this._first();
      this.o.onClientOpen(this);
    });
    c.on("data", (d) => this.conn === c && !this.closed && this._data(d));
    const off = () => {
      if (this.conn !== c || this.closed) return;
      this.conn = null;
      if (this.hasClient) this.o.onClientClose();
      this.hasClient = false;
      if (!this._first) this._again();
    };
    c.on("close", off);
    c.on("error", off);
    if (!this._first) this._guard = setTimeout(() => !c.open && this._again(), OPEN_MS);
  }
  // the headset changes lab, sleeps, or the Wi-Fi blinks: try again until it is back
  _again() {
    if (this.closed) return;
    const now = Date.now();
    if (!this._lost) this._lost = now;
    if (now - this._lost > GIVE_UP_MS) return this.close("net-ended");
    clearTimeout(this._t);
    clearTimeout(this._guard);
    // not all in the same instant
    this._t = setTimeout(() => {
      this.conn = null;
      this.peer.destroy();
      this._open();
    }, RETRY_MS * (0.6 + 0.8 * Math.random()));
  }
  _data(d) {
    if (typeof d !== "string") {
      this.o.onMessage(d instanceof Uint8Array ? d : new Uint8Array(d), true);
    } else if (d === '{"t":"bye"}') this.close("net-ended");
    else if (d === '{"t":"full"}') this.close("net-full");
    else this.o.onMessage(d, false);
  }
  sendText() { /* a viewer only watches */ }
  close(reason) {
    if (this.closed) return;
    this.closed = true;
    this.hasClient = false;
    clearTimeout(this._t);
    clearTimeout(this._guard);
    if (this.peer) this.peer.destroy();
    if (reason && this.o.onDisconnect) this.o.onDisconnect(reason);
  }
}
