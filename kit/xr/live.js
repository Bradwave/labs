// kit/xr/live.js · the "Live" button of every XR lab and its dialog (DESIGN.md §17)
//
// On a headset (or a phone with AR): "Share this view" gives a code, a link and its QR code. On any device: type the
// code, or open the link, and follow the headset, as many devices as there are pupils. Each headset has its own code,
// so several can share at the same time on the same network. The work is in net.js, loaded only then.
//
// The code and the role stay in the tab's sessionStorage, so that the headset and its viewers find each other again
// after a reload and when the headset goes to another lab. They end with "Stop", or with the tab.
const KEY = "labs.xr.live"; // { role: "host", code } | { role: "view", code }
const load = () => {
  try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; }
};
const save = (v) => {
  try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch (e) { /* no storage */ }
};

// the code in a link: after the #, so it never reaches the web server
export function arrivalCode(hash) {
  const m = /^#follow=([0-9A-Za-z-]{6,8})$/.exec(hash || "");
  return m ? m[1] : null;
}

export class XRLive {
  constructor(xr) {
    this.xr = xr;
    this.host = null; // NetHost while sharing
    this.code = null; // of the headset we share from or follow
    this.busy = false;
    this.btn = null;
    this.dlg = null;
    this.peer = undefined; // PeerJS options; undefined: its public server
  }
  get kit() { return this.xr.o.kit; }
  get canShare() { return !!(this.xr.ok.ar || this.xr.ok.vr); }
  get following() { return this.xr.spectating && this.xr.spectator.link === "net"; }

  init(after) {
    if (typeof window === "undefined" || typeof RTCPeerConnection === "undefined" || !after || !after.parentNode) return;
    const b = (this.btn = document.createElement("button"));
    b.className = "btn";
    b.type = "button";
    b.id = "liveBtn";
    b.innerHTML = `${this.kit.icon ? this.kit.icon("wifi") : ""}<span class="lbl"></span>`;
    b.addEventListener("click", () => this.open());
    after.parentNode.insertBefore(b, after.nextSibling);
    // a link with a code: taken before the lab reads its own state from the address
    this._takeHash();
    window.addEventListener("hashchange", () => this._takeHash() && this.resume(), true);
    window.addEventListener("pagehide", () => this._pause());
    window.addEventListener("pageshow", (e) => e.persisted && this.resume());
    this.sync();
  }
  _takeHash() {
    const code = arrivalCode(location.hash);
    if (!code) return false;
    save({ role: "view", code });
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
    return true;
  }
  // once the page knows whether it can enter XR; also when it comes back from the browser's cache
  async resume() {
    const r = load();
    if (!r || !this.btn) return;
    if (r.role === "host") {
      if (this.canShare && !this.host) await this._share(r);
    } else await this.follow(r.code);
  }
  _pause() {
    if (this.host) this.host.close(false);
    this.host = null;
    this.xr.sender.attachNet(null);
    if (this.following) this.xr.spectator.disconnect("pagehide");
  }

  _toast(key, params, kind = "warn") {
    const msg = this.kit.t(key, params), p = this.xr.o.page;
    if (this.kit.toast) this.kit.toast(msg, { kind, ms: 4500 });
    else if (p && p.note) p.note.textContent = msg;
  }
  fail(reason) {
    const known = ["net-noroom", "net-full", "net-ended"];
    this._toast("kit.xr." + (known.includes(reason) ? reason : "net-fail"));
  }

  // ---------- the headset ----------
  async share() {
    if (this.busy || this.host) return;
    const { newCode } = await import("./net.js");
    await this._share({ role: "host", code: newCode() });
  }
  async _share(r) {
    this.busy = true;
    try {
      if (this.xr.spectating) await this.xr.stopSpectate();
      const { NetHost } = await import("./net.js");
      const host = new NetHost({
        code: r.code,
        peer: this.peer,
        onChange: () => this.sync(),
        onEnd: (reason) => {
          this.stop();
          this.fail(reason);
        },
      });
      this.host = host;
      this.code = r.code;
      save(r);
      this.xr.sender.attachNet(host);
      await host.start();
    } catch (e) {
      this.stop();
      this.fail("net-fail");
    } finally {
      this.busy = false;
      this.sync(true);
    }
  }
  // stop sharing, for everybody
  stop() {
    if (this.host) this.host.close(true);
    this.host = null;
    this.code = null;
    this.xr.sender.attachNet(null);
    save(null);
    this.sync(true);
  }

  // ---------- a viewer ----------
  async follow(text) {
    if (this.busy) return false;
    this.busy = true;
    try {
      const { parseCode } = await import("./net.js");
      const code = parseCode(text);
      if (!code) {
        save(null);
        this._toast("kit.xr.badCode");
        return false;
      }
      if (this.following && this.code === code) return true;
      if (this.host) this.stop();
      if (this.xr.spectating) await this.xr.stopSpectate();
      this.code = code;
      save({ role: "view", code });
      const sp = this.xr._ensureSpectator();
      this.xr._ensureSpecBar();
      await sp.connectNet({ code, peer: this.peer });
      if (this.dlg) this.dlg.close();
      return true;
    } catch (e) {
      this.forget();
      this.fail(e && e.code);
      return false;
    } finally {
      this.busy = false;
      this.xr.syncButtons();
    }
  }
  // no longer following (pressed by the user, or the headset stopped sharing)
  forget() {
    if (this.host) return;
    this.code = null;
    save(null);
  }
  onSpectator(st, detail) {
    if (st === "idle" && !["user", "nav", "pagehide", "connect-failed"].includes(detail)) {
      this.forget();
      if (detail) this.fail(detail);
    }
  }

  // ---------- the button, the menu in the headset, the dialog ----------
  // for the palm menu: the code and how many follow, so that the wearer can read it out
  note() {
    return this.host && this._show ? `${this._show(this.code)} · ${this.host.viewers}` : "";
  }
  sync(redraw) {
    const b = this.btn;
    if (!b) return;
    const on = !!this.host || this.following, n = this.host ? this.host.viewers : 0;
    b.hidden = !!this.xr.session;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
    b.title = this.kit.t("kit.xr.liveTip");
    b.querySelector(".lbl").textContent = this.kit.t("kit.xr.liveBtn") + (this.host ? ` · ${n}` : "");
    if (!this._show && this.code) import("./net.js").then((m) => (this._show = m.showCode));
    if (!this.dlg || !this.dlg.open) return;
    if (redraw) this._draw();
    else this._count();
  }
  open() {
    if (!this.dlg) {
      const d = (this.dlg = document.createElement("dialog"));
      d.className = "kit-qr kit-live";
      d.addEventListener("click", (e) => {
        if (e.target === d || e.target.closest("[data-close]")) d.close();
      });
      document.body.append(d);
    }
    this._draw();
    this.dlg.showModal();
  }
  link() {
    return `${location.origin}${location.pathname}#follow=${this.code}`;
  }
  _count() {
    const el = this.dlg.querySelector(".who");
    if (!el || !this.host) return;
    el.textContent = this.kit.t(this.host.online ? "kit.xr.watching" : "kit.xr.netRetry", { n: this.host.viewers });
  }
  async _draw() {
    const d = this.dlg, t = this.kit.t, icon = this.kit.icon || (() => ""), sound = this.kit.sound || (() => {});
    const head = `<button class="icon-btn dlg-close" type="button" data-close aria-label="${t("kit.close")}">${icon("close")}</button><h2>${t("kit.xr.liveBtn")}</h2>`;
    const foot = `<p class="qrnote priv">${t("kit.xr.livePrivacy")}</p>`;
    if (this.code && (this.host || this.following)) {
      const code = this.code;
      const [{ showCode }, { qrSVG }] = await Promise.all([import("./net.js"), import("../qr.js")]);
      if (this.code !== code) return;
      const url = this.link();
      d.innerHTML =
        head +
        `<p class="code">${showCode(code)}</p><div class="qrbox">${qrSVG(url, { title: url })}</div>` +
        `<p class="qrnote">${t("kit.xr.liveJoin")}</p><p class="qrurl">${url}</p>` +
        (this.host ? `<p class="who" role="status"></p>` : "") +
        `<button class="btn" type="button" data-stop><span class="lbl">${t(this.host ? "kit.xr.stopShare" : "kit.xr.unfollow")}</span></button>` + foot;
      this._count();
      d.querySelector("[data-stop]").addEventListener("click", () => {
        sound("off");
        d.close();
        if (this.host) this.stop();
        else this.xr.stopSpectate();
      });
      return;
    }
    d.innerHTML =
      head +
      (this.canShare ? `<p class="qrnote">${t("kit.xr.shareNote")}</p><button class="btn primary" type="button" data-share>${icon("wifi")}<span class="lbl">${t("kit.xr.share")}</span></button>` : "") +
      `<form class="join"><label class="qrnote" for="liveCode">${t("kit.xr.joinNote")}</label>` +
      `<div class="row"><input class="field" id="liveCode" type="text" inputmode="text" placeholder="K7M-4QP" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false">` +
      `<button class="btn${this.canShare ? "" : " primary"}" type="submit"><span class="lbl">${t("kit.xr.join")}</span></button></div></form>` + foot;
    const go = d.querySelector("[data-share]");
    if (go) go.addEventListener("click", () => {
      go.disabled = true;
      sound("on");
      this.share();
    });
    const form = d.querySelector("form"), inp = form.querySelector("input");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const b = form.querySelector("button");
      b.disabled = true;
      inp.setAttribute("aria-invalid", String(!(await this.follow(inp.value))));
      b.disabled = false;
    });
    inp.addEventListener("input", () => inp.removeAttribute("aria-invalid"));
    if (!this.canShare) requestAnimationFrame(() => inp.focus());
  }
}
