// Epicycle Lab · edit.js
// The pointer on the sheet: drawing with the lazy brush, continuing a stroke from its ends, erasing, moving and
// resizing strokes and images, panning and zooming. `h` (from main.js): changed(), selected(), view(), save(), used(), record().
import { S, X, Y, world, cur, zoomAt } from "./state.js";
import { pull, eraseEnds, bounds, move, stretch, distanceTo } from "./curve.js";
import { HANDLE, imageBox } from "./view.js";

const SNAP = 15; // px
const near = (p, x, y, r) => Math.hypot(X(p.x) - x, Y(p.y) - y) <= r;

export function initEdit(cv, h) {
  const down = new Map(); // pointers on the canvas: id → { x, y }
  let g = null; // the gesture: { type, … }
  let quiet = null; // where the last stroke ended: no snapping until the pointer has left it

  const at = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pinch = () => {
    const [a, b] = [...down.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  // while the view moves the brush is put away: it would stay behind, where the drag began
  function startPan(p) {
    S.brush = S.snap = null;
    if (S.mode === "pan") h.used("pan"); // before the cursor: it redraws the controls
    cv.style.cursor = "grabbing";
    g = { type: "pan", last: p };
  }
  // an end of the selected stroke close enough to continue it from there
  function findSnap(p) {
    const c = cur();
    if (quiet && Math.hypot(p.x - quiet.x, p.y - quiet.y) > SNAP) quiet = null;
    if (!c || c.preset || quiet || S.mode !== "draw") return null;
    const a = c.points[0],
      b = c.points[c.points.length - 1];
    if (near(b, p.x, p.y, SNAP)) return { end: "end", at: b };
    if (near(a, p.x, p.y, SNAP)) return { end: "start", at: a };
    return null;
  }

  // ---------- drawing ----------
  function startStroke(p) {
    S.snap = findSnap(p);
    const s = S.snap;
    const from = s ? { x: X(s.at.x), y: Y(s.at.y) } : p;
    S.brush = { ...from };
    S.stroke = { points: [world(from.x, from.y)], size: s ? cur().size : S.o.size };
    g = { type: "draw", extend: s ? s.end : null, last: performance.now() };
    requestAnimationFrame(brushLoop);
  }
  // one point a frame, so the points are close where the hand is slow
  function brushLoop(now) {
    if (g?.type !== "draw") return;
    const dt = Math.min(0.1, Math.max(0, now - g.last) / 1000);
    g.last = now;
    const b = pull(S.brush, S.pointer, S.o.radius, S.o.follow, dt);
    if (b !== S.brush) {
      const q = S.stroke.points,
        w = world(b.x, b.y),
        z = q[q.length - 1];
      S.brush = b;
      if (Math.hypot(w.x - z.x, w.y - z.y) * S.view.k > 0.2) q.push(w);
      h.view();
    }
    requestAnimationFrame(brushLoop);
  }
  function endStroke() {
    const q = S.stroke.points,
      c = cur();
    if (q.length > 2) {
      if (g.extend && c) c.points = g.extend === "end" ? c.points.concat(q.slice(1)) : q.slice(1).reverse().concat(c.points);
      else {
        // an untouched ready-made drawing gives way to the first stroke
        S.curves = S.curves.filter((k) => !k.preset);
        S.curves.push({ points: q, size: S.stroke.size });
        S.sel = S.curves.length - 1;
        S.img = -1;
      }
      quiet = { ...S.brush };
      S.stroke = null;
      S.t = 0;
      h.selected();
      h.save();
      h.used("draw");
    }
    S.stroke = S.snap = null;
  }

  // ---------- erasing ----------
  function erase(p) {
    const w = world(p.x, p.y),
      r = S.o.eraser / S.view.k,
      sel = cur();
    let hit = false;
    S.curves = S.curves.filter((c) => {
      const q = eraseEnds(c.points, w, r);
      if (q === c.points) return true;
      hit = true;
      c.points = q;
      delete c.preset;
      return q.length > 1;
    });
    if (!hit) return;
    S.sel = S.curves.indexOf(sel);
    if (S.sel < 0) S.sel = S.curves.length - 1;
    h.selected();
    h.used("erase");
  }

  // ---------- selecting ----------
  const boundsMap = new WeakMap();
  const cachedBounds = (pts) => {
    let b = boundsMap.get(pts);
    if (b === undefined) {
      b = bounds(pts);
      boundsMap.set(pts, b);
    }
    return b;
  };
  const onHandle = (b, p) => b && Math.abs(p.x - X(b.x1)) <= HANDLE && Math.abs(p.y - Y(b.y0)) <= HANDLE;
  function find(p) {
    const w = world(p.x, p.y),
      c = cur(),
      m = S.images[S.img];
    if (c && onHandle(cachedBounds(c.points), p)) return { type: "size", c };
    if (m && onHandle(imageBox(m), p)) return { type: "size", m };
    const pad = 12 / S.view.k;
    for (let i = S.curves.length - 1; i >= 0; i--) {
      const pts = S.curves[i].points,
        b = cachedBounds(pts);
      if (!b || w.x < b.x0 - pad || w.x > b.x1 + pad || w.y < b.y0 - pad || w.y > b.y1 + pad) continue;
      if (distanceTo(pts, w) * S.view.k < 12) return { type: "move", c: S.curves[i] };
    }
    for (let i = S.images.length - 1; i >= 0; i--) {
      const b = imageBox(S.images[i]);
      if (w.x >= b.x0 && w.x <= b.x1 && w.y >= b.y0 && w.y <= b.y1) return { type: "move", m: S.images[i] };
    }
    return null;
  }
  function startSelect(p) {
    const prevSel = S.sel,
      prevImg = S.img;
    const f = find(p);
    S.sel = f?.c ? S.curves.indexOf(f.c) : -1;
    S.img = f?.m ? S.images.indexOf(f.m) : -1;
    if (!f) startPan(p);
    else {
      const b = f.c ? cachedBounds(f.c.points) : imageBox(f.m);
      g = { ...f, from: world(p.x, p.y), b, points: f.c?.points, moved: false, nonUniform: false, base: null };
    }
    if (S.sel !== prevSel || S.img !== prevImg) h.selected();
  }
  function dragSelect(p, keep) {
    const w = world(p.x, p.y),
      dx = w.x - g.from.x,
      dy = w.y - g.from.y,
      b = g.b;
    if (!g.moved && Math.hypot(dx, dy) * S.view.k < 3) return;
    if (!g.moved && g.c && h.beginTransform) g.base = h.beginTransform();
    g.moved = true;
    if (g.type === "move") {
      if (g.c) {
        g.c.points = move(g.points, dx, dy);
        delete g.c.preset;
        if (g.base && h.transform) h.transform(g.base, "move", { dx, dy });
        else h.changed();
      } else {
        Object.assign(g.m, { x: b.x0 + dx, y: b.y1 + dy });
        S.imagesMoved = true;
      }
    } else {
      const bw = Math.max(1e-6, b.x1 - b.x0),
        bh = Math.max(1e-6, b.y1 - b.y0),
        least = 10 / S.view.k;
      const sx = Math.max(least, bw + dx) / bw,
        sy = keep ? sx : Math.max(least, bh - dy) / bh;
      if (g.c) {
        g.nonUniform = Math.abs(sx - sy) > 1e-12;
        g.c.points = stretch(g.points, b.x0, b.y1, sx, sy);
        delete g.c.preset;
        if (g.base && h.transform) h.transform(g.base, "size", { ox: b.x0, oy: b.y1, sx, sy });
        else h.changed();
      } else {
        Object.assign(g.m, { w: bw * sx, h: bh * sy });
        S.imagesMoved = true;
      }
    }
    h.view();
    h.used("select");
  }

  // ---------- events ----------
  cv.addEventListener("pointerdown", (e) => {
    const p = at(e);
    if (e.pointerType === "mouse" && e.button > 1) return;
    e.preventDefault();
    // whatever was being typed is finished: the boxes follow the drawing again
    if (document.activeElement?.matches("input, textarea")) document.activeElement.blur();
    if (!down.size) h.record();
    try {
      cv.setPointerCapture(e.pointerId);
    } catch (err) {
      /* a synthetic pointer */
    }
    down.set(e.pointerId, p);
    if (down.size === 2) {
      // a second finger: whatever the first one had begun is dropped
      S.stroke = S.snap = S.brush = null;
      cv.style.cursor = "";
      g = { type: "pinch", last: pinch() };
      return h.view();
    }
    if (down.size > 2) return;
    S.pointer = p;
    if (S.mode === "pan" || e.button === 1 || e.ctrlKey || e.metaKey) startPan(p);
    else if (S.mode === "draw") startStroke(p);
    else if (S.mode === "erase") {
      S.brush = p;
      g = { type: "erase" };
      erase(p);
    } else startSelect(p);
    h.view();
  });
  cv.addEventListener("pointermove", (e) => {
    const p = at(e);
    if (down.has(e.pointerId)) down.set(e.pointerId, p);
    else if (g) return; // another pointer (a mouse next to a pen) does not steer the gesture
    if (g?.type === "pinch") {
      if (down.size < 2) return;
      const n = pinch();
      S.view.x -= (n.x - g.last.x) / S.view.k;
      S.view.y += (n.y - g.last.y) / S.view.k;
      zoomAt(n.d / g.last.d, n.x, n.y);
      g.last = n;
      S.o.track = false;
      return h.view(true);
    }
    S.pointer = p;
    if (!g) {
      S.brush = p;
      const prevSnap = S.snap;
      S.snap = findSnap(p);
      if (S.mode === "select") {
        const f = find(p);
        cv.style.cursor = f ? (f.type === "size" ? "nwse-resize" : "move") : "grab";
      }
      if ((S.mode === "pan" || S.mode === "select") && S.snap === prevSnap) return;
    } else if (g.type === "pan") {
      S.view.x -= (p.x - g.last.x) / S.view.k;
      S.view.y += (p.y - g.last.y) / S.view.k;
      g.last = p;
      S.o.track = false;
      return h.view(true);
    } else if (g.type === "erase") {
      S.brush = p;
      erase(p);
    } else if (g.type === "move" || g.type === "size") dragSelect(p, e.shiftKey);
    h.view();
  });
  const up = (e) => {
    if (!down.delete(e.pointerId)) return;
    const type = g?.type,
      edited = type && type !== "pan" && type !== "pinch";
    if (type === "pinch") {
      if (down.size) return; // the finger left on the sheet does nothing until it is lifted
    } else if (type === "draw") {
      if (e.type === "pointercancel") S.stroke = S.snap = null;
      else endStroke();
    } else if (type === "size" && g.moved && g.c && g.nonUniform) {
      // Non-uniform scaling may alter closing-segment point counts or amplitude sort order: reconcile once on release.
      h.changed();
    }
    g = null;
    if (type === "pan") cv.style.cursor = S.mode === "select" ? "grab" : "";
    if (e.pointerType !== "mouse") S.brush = S.pointer = null;
    else if (type === "pan") S.brush = S.pointer = at(e);
    h.save();
    if (edited) h.record();
    h.view();
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", () => {
    if (g) return;
    const hadSnap = S.snap !== null;
    S.brush = S.pointer = S.snap = null;
    if (S.mode === "draw" || S.mode === "erase" || hadSnap) h.view();
  });
  cv.addEventListener("contextmenu", (e) => e.ctrlKey && e.preventDefault());
  cv.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (S.stroke) return;
      const p = at(e);
      zoomAt(Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y);
      h.view(true);
      h.save();
    },
    { passive: false },
  );
}
