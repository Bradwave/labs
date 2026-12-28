// Labs kit · xr/window.js
// The floating window of an XR lab (DESIGN.md §17; mock-up in docs/kit-v1/claude_mockups.html, XR section), first
// built in Attractor Lab XR. A canvas texture on a plane, with:
//   header   the lab's tile wordmark on the left, a live value and a sub-line on the right (grab it to move the window)
//   tabs     up to 4, drawn like the kit tabs (closed ones on a veil of the card over the page colour, the open one joined to the body with a
//            folded corner)
//   body     a 4-column grid of buttons, segmented pairs, labels, kit sliders (one accent button at most) and areas
//            the lab draws itself (plots); an area with onTouch is pressed and dragged like a slider
//   footer   a status line on the left and one on the right
//   bar      an ink grab bar under the window (one hand moves and turns it, two hands scale it), tile2 when a hand is near
// Sliders have a raised accent cap 1.2 cm in front of the window and a value sticker while held; they are taken by
// ray + trigger, by a fingertip touching the window on the slider, or by a pinch within 3 cm, move only after 5 mm
// sideways and never jump to where they were touched. Every press plays the kit sound the 2D page would.
//
// The lab describes its window once (items with getters, so the window reads the state when it draws) and calls
// frame() every rendered frame and handle(src) for each input source. THREE r128 is passed in.
//
// Input sources (the lab's own objects, read and written here):
//   { kind: "hand" | "controller", active, down, prevDown, pinch, pos, tip, rayO, rayD, eng, sl, tipZ }
//   pos = pinch point or grip, tip = index fingertip (or a point 3 cm along the ray), eng = what the source is doing
//   ("sl" holding a slider, "ui" pressed a window item, or the lab's own values), sl and tipZ are kept by the window.

import * as Slider from "./slider.js";
import { hasRay } from "./pointer.js";

export { Slider };

// Canvas size and layout of the body grid, in canvas pixels (1024 × 640 for a 0.72 m wide window: 0.7 mm per px)
export const W = 1024,
  H = 640;
export const L = {
  pad: 28, // left and right margin
  colW: 246, // column pitch (4 columns)
  gap: 16, // between columns
  bh: 74, // button height (5.2 cm at the default size)
  slh: 104, // slider row: label + kit slider body
  tabY: 104,
  tabH: 64,
  bodyY: 188,
  rowH: 90,
  footY: 552,
  headH: 96, // the header band also grabs the window
  fold: 26, // the open tab's folded corner
};

// a box on the grid: column 0–3, row 0–3, span in columns, height (a button by default)
export function at(col, row, span, h) {
  span = span || 1;
  return { x: L.pad + col * L.colW, y: L.bodyY + row * L.rowH, w: span * L.colW - L.gap, h: h || L.bh };
}
// one half of a row, for two sliders side by side (0 left, 1 right)
export function half(i, row, h) {
  const w = (4 * L.colW - L.gap - 48) / 2;
  return { x: L.pad + i * (w + 48), y: L.bodyY + row * L.rowH, w, h: h || L.slh };
}
// one half of a segmented pair over `span` columns (0 left, 1 right): the halves share their 4 px border
export function seg(i, col, row, span) {
  const b = at(col, row, span || 2),
    w = b.w / 2;
  return { x: b.x + i * (w - 4), y: b.y, w, h: b.h };
}

const val = (x) => (typeof x === "function" ? x() : x);
const pfont = (n) => `700 ${n}px "Space Mono", monospace`;
const RAD = Math.PI / 180;

export class XRWindow {
  // opts: {
  //   palette: () => ({ C, name }) — C has card, ink, bg, muted, accent, onaccent, tile2; name "light" | "dark"
  //   icon: (name) => the kit icon's SVG body (kit.icon), t: kit strings, sound: kit sound, buzz(src, k, ms)
  //   word: [[letter, role]] the wordmark tiles (role "k" ink, "a" accent, "b" tile2, "" card), tags: ["lab", "xr"]
  //   tabs: [{ id, icon, label }] (label is a string key), tab: the first open tab
  //   items: [{ id, kind ("button" default, "seg", "label", "slider", "area"), tab, show(), box, label, icon, on, off, focal, color,
  //            tri (−1 ◀, 1 ▶), silent (the press clicks a page control that plays its own sound), slider: { lbl,
  //            min, max, step, def, get, set, fmt }, and for kind "area": draw(c, box, api), onTouch(px, py, src)
  //            (canvas pixels; called on the press and on every frame of the drag) }] — label, icon, on, off may be functions
  //   extra: [{ tab, draw(c, api), hit(px, py) → item | null }] — custom pieces (Attractor's map tiles)
  //   head: () => ({ value, sub }), foot: () => ({ left, right, rightColor })
  //   sig: () => a string that changes when anything the lab draws changes
  //   onPress(item, src) → the sound cue ("tap", "on", "off", "pick", …) or null
  //   sources: the lab's input sources, meters (0.72), grab: { min, max } scale limits, reduceMotion()
  //   hide: true adds the ✕ right of the grab bar (it hides the window; onHide() is called) }
  constructor(THREE, opts) {
    this.T = THREE;
    this.o = opts;
    this.items = opts.items;
    this.tabs = opts.tabs || [];
    this.tab = opts.tab || (this.tabs[0] && this.tabs[0].id) || null;
    this.extra = opts.extra || [];
    this.hover = null;
    this.held = null; // id of the slider being held
    this.sig = "";
    this.lastTick = 0;
    this.PM = opts.meters || 0.72;
    this.PMH = (this.PM * H) / W;
    this.MPP = this.PM / W; // metres per canvas pixel
    const mk = opts.makeCanvas || (() => document.createElement("canvas"));
    // tab items come first, so a tab wins over anything under it; up to 3 at a 320 px pitch, 4 across the window
    const pitch = this.tabs.length > 3 ? (W - 2 * L.pad - 4) / 4 : 320;
    this.tabItems = this.tabs.map((tb, i) => ({
      id: "tab:" + tb.id,
      kind: "tab",
      tabId: tb.id,
      ic: tb.icon,
      lbl: tb.label,
      x: L.pad + i * pitch,
      y: L.tabY,
      w: pitch + 4,
      h: L.tabH,
    }));
    for (const it of this.items) if (it.box) Object.assign(it, it.box);
    this.sl = {};
    for (const it of this.items) if (it.kind === "slider") this.sl[it.id] = it.slider;

    const PM = this.PM,
      PMH = this.PMH;
    this.canvas = mk();
    this.canvas.width = W;
    this.canvas.height = H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.anisotropy = 4;
    const g = (this.group = new THREE.Group());
    g.rotation.order = "YXZ";
    g.userData.grab = { scalable: true, min: (opts.grab && opts.grab.min) || 0.5, max: (opts.grab && opts.grab.max) || 1.8 };
    g.visible = false;
    // opaque: the canvas is filled (C.card), so the depth test discards what is behind
    this.mesh = new THREE.Mesh(new THREE.PlaneBufferGeometry(PM, PMH), new THREE.MeshBasicMaterial({ map: this.tex }));
    const shadow = new THREE.Mesh(
      new THREE.PlaneBufferGeometry(PM, PMH),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 })
    );
    shadow.position.set(0.008, -0.008, -0.004);
    // the grab bar under the window (like the window bar on Quest and visionOS, in the kit's style)
    this.bar = new THREE.Group();
    this.barMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.bar.add(new THREE.Mesh(new THREE.BoxBufferGeometry(0.24, 0.028, 0.016), this.barMat));
    const gcv = mk();
    gcv.width = 256;
    gcv.height = 32;
    const gc = gcv.getContext && gcv.getContext("2d");
    if (gc) {
      gc.fillStyle = "#fff";
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) gc.fillRect(64 + i * 14, 8 + j * 12, 6, 6);
    }
    this.gripMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gcv), transparent: true });
    const grip = new THREE.Mesh(new THREE.PlaneBufferGeometry(0.24, 0.03), this.gripMat);
    grip.position.z = 0.0085;
    this.bar.add(grip);
    this.bar.position.set(0, -PMH / 2 - 0.032, 0.005);
    g.add(shadow, this.mesh, this.bar);
    this.barHot = null;
    // the hide button right of the bar (opts.hide): ✕ hides the window, never ends the session; the palm menu's
    // Window brings it back
    this.hideBtn = null;
    if (opts.hide) {
      const hcv = mk();
      hcv.width = hcv.height = 64;
      this.hideCv = hcv;
      this.hideTex = new THREE.CanvasTexture(hcv);
      this.hideFace = new THREE.MeshBasicMaterial({ map: this.hideTex });
      this.hideInk = new THREE.MeshBasicMaterial({ color: 0x000000 });
      const S = 0.04;
      this.hideBtn = new THREE.Mesh(new THREE.BoxBufferGeometry(S, S, 0.016), [this.hideInk, this.hideInk, this.hideInk, this.hideInk, this.hideFace, this.hideInk]);
      this.hideBtn.position.set(0.12 + 0.03 + S / 2, this.bar.position.y, 0.005);
      g.add(this.hideBtn);
      this.hideHot = null;
    }

    // raised slider caps: a thin accent box 1.2 cm in front of the window (its shadow is drawn on the canvas); it grows
    // when pointed at, and held it sinks to 5 mm and slides on its shadow, like the pressed 2D cap
    this.CAP_D = 0.008;
    this.capCv = mk();
    this.capTex = new THREE.CanvasTexture(this.capCv);
    this.capTex.anisotropy = 4;
    this.capInk = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.capFace = new THREE.MeshBasicMaterial({ map: this.capTex });
    this.capPal = "";
    this.caps = {};

    // the value sticker (DESIGN.md §6, slider): while a slider is held its value rides above the cap on a sticker
    // 2.6 cm in front of the window, tilted 4°, popping in with a small bounce; the geometry's origin is its tip
    const STK = Slider.STICKER;
    this.scv = mk();
    this.scv.width = STK.W * STK.R;
    this.scv.height = STK.H * STK.R;
    this.stex = new THREE.CanvasTexture(this.scv);
    this.stex.anisotropy = 4;
    const sgeo = new THREE.PlaneBufferGeometry(STK.W * this.MPP, STK.H * this.MPP);
    sgeo.translate(0, (STK.H / 2 - STK.TIP) * this.MPP, 0);
    this.sticker = new THREE.Mesh(sgeo, new THREE.MeshBasicMaterial({ map: this.stex, transparent: true, depthWrite: false }));
    this.sticker.rotation.z = -4 * RAD;
    this.sticker.renderOrder = 2;
    this.sticker.visible = false;
    g.add(this.sticker);
    this.stk = { on: false, t0: 0, t1: 0, text: "", pal: "" };

    this._rc = new THREE.Raycaster();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._bl = new THREE.Vector3();
    this.paint();
  }

  get visible() {
    return this.group.visible;
  }
  set visible(v) {
    this.group.visible = v;
    if (v) this.sig = "";
  }

  // the palette changed (or the window should be redrawn for any other reason)
  invalidate() {
    this.sig = "";
  }
  // colours of the 3D parts; call after a palette change
  paint() {
    const { C } = this.o.palette();
    this.barHot = null;
    this.setBarHot(false);
    if (this.hideBtn) {
      const hc = this.hideCv.getContext && this.hideCv.getContext("2d");
      if (hc) {
        hc.fillStyle = C.card;
        hc.fillRect(0, 0, 64, 64);
        hc.strokeStyle = C.ink;
        hc.lineWidth = 6;
        hc.strokeRect(3, 3, 58, 58);
        Slider.drawIcon(hc, this.o.icon("close"), 16, 16, 32, C.ink);
      }
      this.hideTex.needsUpdate = true;
      this.hideInk.color.set(C.ink);
      this.hideHot = null;
    }
    this.capInk.color.set(C.ink);
    this.sig = "";
  }

  shown(it) {
    return (!it.tab || it.tab === this.tab) && (!it.show || it.show());
  }

  // ---------- drawing ----------
  drawWordmark(c, x, y, s) {
    const { C } = this.o.palette(),
      word = this.o.word || [];
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = pfont(Math.round(s * 0.62));
    word.forEach(([ch, role], i) => {
      const tx = x + i * (s - 4);
      c.fillStyle = role === "a" ? C.accent : role === "b" ? C.tile2 : role === "k" ? C.ink : C.card;
      c.fillRect(tx, y, s, s);
      c.strokeStyle = C.ink;
      c.lineWidth = 4;
      c.strokeRect(tx + 2, y + 2, s - 4, s - 4);
      c.fillStyle = role === "a" ? C.onaccent : role === "b" ? "#111" : role === "k" ? C.card : C.ink;
      c.fillText(ch, tx + s / 2, y + s / 2 + 1);
    });
    let bx = x + word.length * (s - 4) + 10;
    c.font = pfont(Math.round(s * 0.42));
    // one badge, as on the page: the first tag on ink, the next ones ("xr") in accent cells inside the ink frame,
    // with the badge's accent shadow
    const tags = this.o.tags || ["lab", "xr"],
      th = Math.round(s * 0.6),
      ty = y + s - th,
      ws = tags.map((tag) => c.measureText(tag).width + 16),
      bw = ws.reduce((a, b) => a + b, 0);
    c.fillStyle = C.accent;
    c.fillRect(bx + 4, ty + 4, bw, th);
    c.fillStyle = C.ink;
    c.fillRect(bx, ty, bw, th);
    tags.forEach((tag, i) => {
      const tw = ws[i];
      if (i) {
        c.fillStyle = C.accent;
        c.fillRect(bx, ty + 4, tw - 4, th - 8);
      }
      c.fillStyle = i ? C.onaccent : C.card;
      c.fillText(tag, bx + tw / 2 - (i ? 2 : 0), ty + th / 2 + 1);
      bx += tw;
    });
  }

  // a button: o = { label, ic (a kit icon), on (ink), focal (accent with a shadow), off (dimmed), tri (◀ −1, ▶ 1),
  // color (a swatch: filled with that colour, dark text) }
  drawBtn(c, it, o) {
    const { C } = this.o.palette(),
      hov = !o.off && this.hover === it.id,
      fill = o.color || (o.focal ? C.accent : o.on ? C.ink : C.card),
      fg = o.color ? "#111" : o.focal ? C.onaccent : o.on ? C.card : C.ink;
    c.save();
    if (o.off) c.globalAlpha = 0.4;
    if (o.focal) {
      c.fillStyle = C.ink;
      c.fillRect(it.x + 7, it.y + 7, it.w, it.h);
    }
    c.fillStyle = fill;
    c.fillRect(it.x, it.y, it.w, it.h);
    c.strokeStyle = C.ink;
    c.lineWidth = hov ? 8 : 4;
    c.strokeRect(it.x + c.lineWidth / 2, it.y + c.lineWidth / 2, it.w - c.lineWidth, it.h - c.lineWidth);
    c.font = pfont(o.label && o.label.length > 11 ? 22 : 26);
    c.textBaseline = "middle";
    const isz = 30,
      tw = o.label ? Math.min(c.measureText(o.label).width, it.w - (o.ic ? isz + 34 : 20)) : 0,
      gap = o.ic && o.label ? 12 : 0,
      x0 = it.x + (it.w - ((o.ic ? isz : 0) + gap + tw)) / 2,
      cy = it.y + it.h / 2;
    if (o.ic) Slider.drawIcon(c, this.o.icon(o.ic), x0, cy - isz / 2, isz, fg);
    if (o.tri) {
      // ◀ ▶ drawn, not characters
      const d = o.tri,
        mx = it.x + it.w / 2;
      c.fillStyle = fg;
      c.beginPath();
      c.moveTo(mx - 11 * d, cy - 15);
      c.lineTo(mx + 11 * d, cy);
      c.lineTo(mx - 11 * d, cy + 15);
      c.closePath();
      c.fill();
    }
    if (o.label) {
      c.fillStyle = fg;
      c.textAlign = "left";
      c.fillText(o.label, x0 + (o.ic ? isz + gap : 0), cy + 1, tw);
    }
    c.restore();
  }

  // a tab like the kit's: closed ones on a light veil of the card over the page colour, with faded words; the open one is card, with no bottom
  // border (it joins the body) and the top right corner folded (the kit's dog-ear)
  drawTab(c, it, on) {
    const { C } = this.o.palette(),
      { x, y, w, h } = it,
      FOLD = L.fold,
      hov = !on && this.hover === it.id,
      label = this.o.t(it.lbl);
    c.save();
    if (on) {
      c.beginPath();
      c.moveTo(x, y + h);
      c.lineTo(x, y);
      c.lineTo(x + w - FOLD, y);
      c.lineTo(x + w, y + FOLD);
      c.lineTo(x + w, y + h);
      c.closePath();
      c.fillStyle = C.card;
      c.fill();
      // borders: left, top, right (none below)
      c.fillStyle = C.ink;
      c.fillRect(x, y, 4, h);
      c.fillRect(x, y, w - FOLD, 4);
      c.fillRect(x + w - 4, y + FOLD, 4, h - FOLD);
      // the flap: the back of the card, a little darker, with the fold line
      c.beginPath();
      c.moveTo(x + w - FOLD, y);
      c.lineTo(x + w - FOLD, y + FOLD);
      c.lineTo(x + w, y + FOLD);
      c.closePath();
      c.fillStyle = Slider.mix(C.card, C.ink, 0.78);
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = C.ink;
      c.lineJoin = "miter";
      c.beginPath();
      c.moveTo(x + w - FOLD + 2, y);
      c.lineTo(x + w - FOLD + 2, y + FOLD - 2);
      c.lineTo(x + w, y + FOLD - 2);
      c.moveTo(x + w - FOLD, y + 1);
      c.lineTo(x + w - 1, y + FOLD);
      c.stroke();
    } else {
      c.fillStyle = Slider.mix(C.card, C.bg || C.scene, 0.25); // the same veil as the page's closed tabs (kit.css)
      c.fillRect(x, y + 6, w, h - 10);
      // the bottom border is the body's top border
      const lw = hov ? 8 : 4;
      c.strokeStyle = C.ink;
      c.lineWidth = lw;
      c.strokeRect(x + lw / 2, y + 6 + lw / 2, w - lw, h - 6 - lw);
    }
    const fg = on ? C.ink : Slider.mix(C.ink, Slider.mix(C.card, C.bg || C.scene, 0.25), 0.65);
    c.font = pfont(26);
    c.textBaseline = "middle";
    c.textAlign = "left";
    const tw = Math.min(c.measureText(label).width, w - (on ? FOLD : 0) - 70),
      x0 = x + (w - (on ? FOLD / 2 : 0) - (30 + 12 + tw)) / 2,
      cy = y + (on ? h / 2 : h / 2 + 4);
    Slider.drawIcon(c, this.o.icon(it.ic), x0, cy - 15, 30, fg);
    c.fillStyle = fg;
    c.fillText(label, x0 + 42, cy + 1, tw);
    c.restore();
  }

  draw() {
    const { C, name } = this.o.palette(),
      dark = name === "dark",
      c = this.canvas.getContext("2d");
    c.clearRect(0, 0, W, H);
    c.fillStyle = C.card;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = C.ink;
    c.lineWidth = 8;
    // the page colour behind the tabs (as on the 2D page: the tabs sit on top of the open card)
    c.fillStyle = C.bg || C.scene;
    c.fillRect(0, 0, W, L.tabY + L.tabH);
    c.fillStyle = C.ink;
    c.fillRect(0, L.tabY + L.tabH - 4, W, 4);
    c.strokeRect(4, 4, W - 8, H - 8);

    // header: wordmark on the left, the live value and its sub-line on the right
    this.drawWordmark(c, L.pad, 26, 46);
    const hd = this.o.head ? this.o.head() : {};
    c.textBaseline = "alphabetic";
    c.textAlign = "right";
    c.fillStyle = C.ink;
    c.font = pfont(40);
    if (hd.value) c.fillText(hd.value, W - L.pad, 58, 600); // never over the wordmark
    c.fillStyle = dark ? C.muted : C.ink;
    c.font = pfont(21);
    if (hd.sub) c.fillText(hd.sub, W - L.pad, 86, 420);

    for (const it of this.tabItems) this.drawTab(c, it, it.tabId === this.tab);
    for (const it of this.items) {
      if (!this.shown(it)) continue;
      if (it.kind === "slider") {
        const d = it.slider;
        Slider.drawSlider(c, it, {
          label: this.o.t(d.lbl),
          value: d.fmt(d.get()),
          p: Slider.toP(d, d.get()),
          d: Slider.toP(d, d.def),
          held: this.held === it.id,
          hover: this.hover === it.id,
          dark,
          raised: true,
          C: { card: C.card, ink: C.ink, muted: C.muted, accent: C.accent },
        });
        continue;
      }
      if (it.kind === "area") {
        it.draw(c, it, { C, dark, hover: this.hover === it.id, font: pfont, mix: Slider.mix });
        continue;
      }
      if (it.kind === "label") {
        // text in a thin frame, not a button
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.strokeRect(it.x + 1.5, it.y + 1.5, it.w - 3, it.h - 3);
        c.fillStyle = C.ink;
        c.font = pfont(26);
        c.textAlign = "left";
        c.textBaseline = "middle";
        c.fillText(val(it.label) || "", it.x + 22, it.y + it.h / 2 + 1, it.w - 44);
        continue;
      }
      this.drawBtn(c, it, { label: val(it.label), ic: val(it.icon), on: !!val(it.on), off: !!val(it.off), focal: !!it.focal, tri: it.tri, color: val(it.color) });
    }
    const api = { C, dark, hover: this.hover, font: pfont, mix: Slider.mix };
    for (const ex of this.extra) if (!ex.tab || ex.tab === this.tab) ex.draw(c, api);

    // footer: status on the left and on the right
    c.fillStyle = C.ink;
    c.fillRect(8, L.footY, W - 16, 4);
    const ft = this.o.foot ? this.o.foot() : {};
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillStyle = C.muted;
    c.font = pfont(21);
    const fy = L.footY + (H - 8 - L.footY) / 2 + 2;
    if (ft.left) c.fillText(ft.left, L.pad, fy, 470);
    c.textAlign = "right";
    c.fillStyle = ft.rightColor || C.accent;
    if (ft.right) c.fillText(ft.right, W - L.pad, fy, 470);
    this.tex.needsUpdate = true;
  }

  // every rendered frame in the headset: redraw when something changed (one frame in three, one in two while a
  // slider is held), move the caps and the sticker
  frame(now, frameN) {
    const s = this.o.sig() + "|" + this.tab + "|" + this.hover + "|" + this.held + "|" + this.o.palette().name;
    if (s !== this.sig && (frameN % (this.held ? 2 : 3) === 0 || this.sig === "")) {
      this.sig = s;
      this.draw();
    }
    this.stickerFrame(now);
    this.capsFrame();
  }

  capFor(id) {
    if (!this.caps[id]) {
      const T = this.T,
        geo = new T.BoxBufferGeometry(Slider.CAP.W * this.MPP, Slider.CAP.H * this.MPP, this.CAP_D),
        m = new T.Mesh(geo, [this.capInk, this.capInk, this.capInk, this.capInk, this.capFace, this.capInk]);
      m.renderOrder = 1;
      this.group.add(m);
      this.caps[id] = m;
    }
    return this.caps[id];
  }

  capsFrame() {
    const { C, name } = this.o.palette();
    if (this.capPal !== name) {
      this.capPal = name;
      Slider.drawCapFace(this.capCv, C);
      this.capTex.needsUpdate = true;
      this.capInk.color.set(C.ink);
    }
    for (const it of this.items) {
      if (it.kind !== "slider") continue;
      const m = this.capFor(it.id),
        on = this.group.visible && this.shown(it);
      m.visible = on;
      if (!on) continue;
      const d = it.slider,
        g = Slider.geom(it),
        held = this.held === it.id,
        sink = held ? 2 * Slider.K : 0,
        cx = g.x0 + Slider.toP(d, d.get()) * (g.x1 - g.x0) + sink,
        cy = g.capTop + Slider.CAP.H / 2 + sink;
      m.position.set((cx / W - 0.5) * this.PM, (0.5 - cy / H) * this.PMH, (held ? 0.005 : 0.012) - this.CAP_D / 2);
      m.scale.setScalar(!held && this.hover === it.id ? 1.12 : 1);
    }
  }

  stickerFrame(now) {
    const sticker = this.sticker,
      stk = this.stk,
      rm = this.o.reduceMotion ? this.o.reduceMotion() : false;
    if (!this.held && !sticker.visible) return;
    if (this.held) {
      const it = this.byId(this.held),
        d = it.slider,
        g = Slider.geom(it),
        cx = g.x0 + Slider.toP(d, d.get()) * (g.x1 - g.x0),
        txt = d.fmt(d.get()),
        { C, name } = this.o.palette();
      if (!stk.on) {
        stk.on = true;
        stk.t0 = now;
      }
      if (txt !== stk.text || name !== stk.pal) {
        stk.text = txt;
        stk.pal = name;
        Slider.drawSticker(this.scv, txt, C);
        this.stex.needsUpdate = true;
      }
      // the tip on the cap (which, held, sinks 2 px of the 2D slider)
      sticker.position.set(((cx + 2 * Slider.K) / W) * this.PM - this.PM / 2, this.PMH / 2 - ((g.capTop + 2 * Slider.K) / H) * this.PMH, 0.026);
    } else if (stk.on) {
      stk.on = false;
      stk.t1 = now;
    }
    const m = sticker.material;
    if (stk.on) {
      // the kit's cubic-bezier(0.34, 1.7, 0.64, 1), approximated with an easeOutBack
      const x = rm ? 1 : Math.min(1, (now - stk.t0) / 220),
        k = 2.6,
        e = 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
      sticker.scale.setScalar(0.6 + 0.4 * e);
      m.opacity = rm ? 1 : Math.min(1, (now - stk.t0) / 100);
      sticker.visible = true;
    } else {
      const f = rm ? 0 : 1 - (now - stk.t1) / 100;
      m.opacity = Math.max(0, f);
      if (f <= 0) sticker.visible = false;
    }
  }

  byId(id) {
    for (const it of this.items) if (it.id === id) return it;
    return null;
  }

  // ---------- where a hand or a ray meets the window ----------
  // the item at (u, v) on the window (0–1, v up), or null: tabs, then items, then the extras
  itemAt(u, v) {
    const px = u * W,
      py = (1 - v) * H;
    const inBox = (it) => px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h;
    for (const it of this.tabItems) if (inBox(it)) return it;
    for (const it of this.items) if (it.kind !== "label" && !(it.kind === "area" && !it.onTouch) && this.shown(it) && inBox(it)) return it;
    for (const ex of this.extra) {
      if (ex.tab && ex.tab !== this.tab) continue;
      const h = ex.hit(px, py);
      if (h) return h;
    }
    return null;
  }
  // in the header band (grabbing there moves the window)
  inHead(hit) {
    return !!hit && (1 - hit.v) * H < L.headH;
  }
  // a ray (origin, unit direction) on the window: { u, v, d } or null
  rayHit(o, d) {
    if (!this.group.visible) return null;
    this._rc.set(o, d);
    this._rc.far = 3;
    const h = this._rc.intersectObject(this.mesh)[0];
    return h && h.uv ? { u: h.uv.x, v: h.uv.y, d: h.distance } : null;
  }
  // a point (fingertip) over the window: { u, v, z } (z in metres in front of it) or null
  tipHit(p) {
    if (!this.group.visible) return null;
    const l = this.mesh.worldToLocal(this._v.copy(p));
    if (Math.abs(l.x) > this.PM / 2 || Math.abs(l.y) > this.PMH / 2) return null;
    return { u: l.x / this.PM + 0.5, v: l.y / this.PMH + 0.5, z: l.z };
  }
  local(p) {
    return this.mesh.worldToLocal(this._v.copy(p));
  }
  // u (0–1 along the window) where a ray meets the window's plane, even outside the window
  rayU(o, d) {
    const lo = this.mesh.worldToLocal(this._v.copy(o));
    const ld = this.mesh.worldToLocal(this._v2.copy(o).add(d)).sub(lo);
    if (Math.abs(ld.z) < 1e-6) return null;
    const k = -lo.z / ld.z;
    return k > 0 ? (lo.x + k * ld.x) / this.PM + 0.5 : null;
  }

  // ---------- grab bar ----------
  nearBar(p) {
    if (!this.group.visible) return false;
    const l = this.bar.worldToLocal(this._bl.copy(p));
    // a generous zone around the bar (in the bar's own coordinates)
    return Math.abs(l.x) < 0.16 && Math.abs(l.y) < 0.06 && Math.abs(l.z) < 0.07;
  }
  setBarHot(on) {
    if (on === this.barHot) return;
    this.barHot = on;
    const { C } = this.o.palette();
    this.bar.scale.setScalar(on ? 1.12 : 1);
    this.barMat.color.set(on ? C.tile2 : C.ink);
    this.gripMat.color.set(on ? C.ink : C.card);
  }

  // a hand at the window: its fingertip or its pinch within 10 cm in front of it (then it touches, and does not point)
  touching(s) {
    if (!this.group.visible) return false;
    for (const p of [s.tip, s.pos]) {
      const l = this.tipHit(p);
      if (l && l.z > -0.04 && l.z < 0.1) return true;
    }
    const z = this.hideTip(s.tip);
    return this.nearBar(s.pos) || (z !== null && z > -0.04 && z < 0.1);
  }

  // ---------- the hide button ----------
  // the ray's distance to the button, or null
  hideRay(o, d) {
    if (!this.hideBtn || !this.group.visible) return null;
    this._rc.set(o, d);
    this._rc.far = 3;
    const h = this._rc.intersectObject(this.hideBtn)[0];
    return h ? h.distance : null;
  }
  // a fingertip over the button: z in metres in front of its face, or null
  hideTip(p) {
    if (!this.hideBtn || !this.group.visible || !p) return null;
    const l = this.hideBtn.worldToLocal(this._v.copy(p));
    return Math.abs(l.x) < 0.03 && Math.abs(l.y) < 0.03 ? l.z - 0.008 : null;
  }
  // a ray + trigger (or a hand's beam + pinch) or a fingertip crossing its face (from 2.5 cm to 1 cm) hides the window
  hideHandle(s) {
    if (!this.hideBtn || !this.group.visible) return null;
    let on = false,
      d = 0;
    if (hasRay(s)) {
      s.hideZ = 1;
      const r = this.hideRay(s.rayO, s.rayD);
      if (r !== null) {
        on = true;
        d = r;
        if (s.down && !s.prevDown) this.hide(s);
      }
    } else if (s.kind === "hand" && !s.pinch) {
      const z = this.hideTip(s.tip);
      if (z !== null && z > -0.02 && z < 0.08) {
        on = true;
        if ((s.hideZ === undefined || s.hideZ > 0.025) && z <= 0.01) this.hide(s);
      }
      s.hideZ = z === null ? 1 : z;
    }
    this.setHideHot(on);
    return on ? { hit: { u: -1, v: -1, d, z: 0 }, it: null, rising: false, hide: true } : null;
  }
  hide(s) {
    this.visible = false;
    this.setHideHot(false);
    if (s && hasRay(s)) {
      s.eng = "ui";
      this.o.buzz(s, 0.35, 20);
    }
    this.o.sound("off");
    if (this.o.onHide) this.o.onHide();
  }
  setHideHot(on) {
    if (!this.hideBtn || on === this.hideHot) return;
    this.hideHot = on;
    this.hideBtn.scale.setScalar(on ? 1.15 : 1);
  }

  // ---------- presses ----------
  // an item pressed: tabs switch here, off items do nothing; returns the sound cue (also for the controller pulse)
  press(it, src) {
    if (!it || val(it.off)) return null;
    if (it.kind === "tab") {
      if (it.tabId === this.tab) return null;
      this.tab = it.tabId;
      this.o.sound("page");
      return "page";
    }
    const cue = this.o.onPress(it, src);
    if (cue && !it.silent) this.o.sound(cue);
    return cue;
  }

  // ---------- sliders: take, drag, ticks ----------
  // Like the kit's slider guard on touch: taken only from the slider (ray + trigger, a fingertip touching the window,
  // or a pinch close by), the value moves only after 5 mm sideways, and it never jumps to where it was touched: the
  // cap stays under the hand (offset fixed when taken), also coming back from beyond an end. A tick (higher towards
  // the top) and a short pulse at each twentieth; a clunk at the ends.
  slStart(s, it, u, mode) {
    const d = it.slider,
      g = Slider.geom(it),
      p = Slider.toP(d, d.get());
    s.sl = { id: it.id, mode, us: u, off: (g.x0 + p * (g.x1 - g.x0)) / W - u, moved: false, det: Math.round(p * 20) };
    s.eng = "sl";
    this.held = it.id;
    this.o.buzz(s, 0.3, 20);
  }
  slMove(s, u) {
    const h = s.sl;
    if (!h || u == null || !isFinite(u)) return;
    if (!h.moved && Math.abs(u - h.us) * this.PM < 0.005) return;
    h.moved = true;
    const it = this.byId(h.id),
      d = it.slider,
      g = Slider.geom(it),
      v = Slider.fromP(d, Math.min(1, Math.max(0, ((u + h.off) * W - g.x0) / (g.x1 - g.x0))));
    if (v !== d.get()) d.set(v);
    const p = Slider.toP(d, d.get()),
      det = Math.round(p * 20);
    if (det === h.det) return;
    h.det = det;
    const now = performance.now();
    if (p <= 0 || p >= 1) {
      this.o.sound("stop");
      this.o.buzz(s, 0.7, 25);
    } else if (now - this.lastTick > 30) {
      this.lastTick = now;
      this.o.sound("tick", p);
      this.o.buzz(s, 0.15, 6);
    }
  }
  slEnd(s) {
    s.sl = null;
    s.eng = null;
    if (!this.o.sources.some((o) => o.eng === "sl")) this.held = null;
  }
  // one frame of a source holding a slider: follows the hand or the ray, lets go when the hold ends
  slFollow(s) {
    if (s.sl.mode === "ray") {
      if (!s.down) this.slEnd(s);
      else this.slMove(s, this.rayU(s.rayO, s.rayD));
      return;
    }
    const pinch = s.sl.mode === "pinch",
      l = this.local(pinch ? s.pos : s.tip);
    if (!pinch) s.tipZ = l.z;
    // the fingertip leaves the window (4 cm), or the pinch opens
    if (pinch ? !s.pinch : l.z > 0.04) this.slEnd(s);
    else this.slMove(s, l.x / this.PM + 0.5);
  }
  // ---------- areas: a press starts a drag that follows the ray or the fingertip ----------
  areaStart(s, it, hit) {
    s.area = it;
    s.areaRay = hasRay(s);
    s.eng = "area";
    this.o.buzz(s, 0.3, 20);
    it.onTouch(hit.u * W, (1 - hit.v) * H, s);
  }
  areaEnd(s) {
    s.area = null;
    s.eng = null;
  }
  // one frame of a source dragging in an area: a ray while the trigger or the pinch is held, a fingertip within 4 cm of it
  areaFollow(s, ray) {
    const it = s.area;
    if (s.areaRay) {
      if (!s.down) return this.areaEnd(s);
      if (ray) it.onTouch(ray.u * W, (1 - ray.v) * H, s);
      return;
    }
    const l = this.local(s.tip);
    // a pinch, the finger 4 cm away from the window (in front or pushed through it), or 4 cm (60 px) off the area ends
    // the drag: before, sliding off the plot or through the window left the hand dragging, deaf to every other button
    if (s.pinch || Math.abs(l.z) > 0.04) return this.areaEnd(s);
    const px = (l.x / this.PM + 0.5) * W,
      py = (0.5 - l.y / this.PMH) * H,
      m = 60;
    if (px < it.x - m || px > it.x + it.w + m || py < it.y - m || py > it.y + it.h + m) return this.areaEnd(s);
    it.onTouch(Math.min(it.x + it.w, Math.max(it.x, px)), Math.min(it.y + it.h, Math.max(it.y, py)), s);
  }

  // every source that stops being tracked
  release(s) {
    if (s.eng === "sl") this.slEnd(s);
    if (s.eng === "area") this.areaEnd(s);
  }
  // when the session ends
  reset() {
    for (const s of this.o.sources) s.sl = s.area = null;
    this.held = null;
    this.hover = null;
    this.group.visible = false;
  }

  // ---------- one input source on the window ----------
  // Call once per frame for each active source, after hover = null at the start of the frame. Returns
  // { busy: true, hit } while the source holds a slider (nothing else to do for it), otherwise { hit, it, rising }:
  // hit = where the ray or fingertip meets the window ({ u, v, d | z }) or null, it = the item there.
  // Presses: controller ray + trigger or grip (rising edge), the beam of a hand + a pinch (s.aim, pointer.js), a
  // fingertip crossing the window (from 2.5 cm in front to 1.5 cm), a pinch within 3 cm of a slider.
  handle(s) {
    const hd = this.hideHandle(s);
    if (hd) return hd;
    if (s.eng === "area") {
      const ray = s.areaRay ? this.rayHit(s.rayO, s.rayD) : null;
      this.areaFollow(s, ray);
      if (s.eng === "area") {
        this.hover = s.area.id;
        return { busy: true, hit: ray, it: null, rising: false };
      }
    }
    if (s.eng === "sl") {
      const ray = s.sl.mode === "ray" ? this.rayHit(s.rayO, s.rayD) : null; // for the ray's length
      this.slFollow(s);
      if (s.eng === "sl") {
        this.hover = this.held;
        return { busy: true, hit: ray, it: null, rising: false };
      }
    }
    let hit = null;
    const byRay = hasRay(s);
    if (byRay) hit = this.rayHit(s.rayO, s.rayD);
    else if (s.kind === "hand" && !s.pinch) {
      const h = this.tipHit(s.tip);
      if (h && h.z > -0.02 && h.z < 0.08) hit = h;
    }
    const it = hit ? this.itemAt(hit.u, hit.v) : null;
    if (it) this.hover = it.id;
    const rising = s.down && !s.prevDown;
    if (byRay && rising && it) {
      if (it.kind === "slider") this.slStart(s, it, hit.u, "ray");
      else if (it.kind === "area") this.areaStart(s, it, hit);
      else {
        const cue = this.press(it, s);
        // the controller pulse like the kit's haptics: firmer for on, short for tap and page, none when off
        if (cue) this.o.buzz(s, cue === "on" ? 0.6 : 0.35, cue === "on" ? 35 : 20);
        s.eng = "ui";
      }
    }
    if (byRay) s.tipZ = 1; // a finger that comes closer later has to cross the window to press
    else if (s.kind === "hand") {
      const z = hit ? hit.z : 1;
      if (it && s.tipZ > 0.025 && z <= 0.015) {
        if (it.kind === "slider") this.slStart(s, it, hit.u, "poke");
        else if (it.kind === "area") this.areaStart(s, it, hit);
        else this.press(it, s);
      }
      s.tipZ = hit ? z : 1;
      // a pinch near a slider (within 3 cm of the window) takes it like a knob; a pinch on the header is returned as
      // the hit, so the lab can let it grab the window (a pinching hand has no fingertip hit)
      if (rising && !s.eng) {
        const l = this.tipHit(s.pos),
          near = l && l.z > -0.03 && l.z < 0.05,
          si = near ? this.itemAt(l.u, l.v) : null;
        if (si && si.kind === "slider") this.slStart(s, si, l.u, "pinch");
        else if (near && !hit && this.inHead(l)) hit = l;
      }
    }
    return { hit, it, rising };
  }
}

