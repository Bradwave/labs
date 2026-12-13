// Labs · home/transition.js
// Seamless pixel-art 8x8 Bayer ordered-dither transition between the 3D lab room and individual labs.
// Matches each lab's exact opening background colour (--bg) and 28px graph-paper grid (--bgline)
// so the navigation hands off invisibly to kit.css's ready/enter sequence, with bfcache & return reveal.

import { holdChromeColor } from "../kit/kit.js";
import PAPERS from "./papers.js";

const BAYER8 = new Float32Array(64);
{
  const m = [
    0, 32, 8, 40, 2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ];
  for (let i = 0; i < 64; i++) BAYER8[i] = (m[i] + 0.5) / 64;
}

const darkQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
const reducedQuery =
  typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

const prefetched = new Set();

function parseHexRGB(hex, fallback = [140, 203, 235]) {
  if (!hex || typeof hex !== "string") return fallback;
  const h = hex.replace("#", "").trim();
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  if (h.length >= 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return fallback;
}

/**
 * Determine whether `slug` will render in dark mode when opened, matching kit.js (`<slug>.theme`)
 * falling back to the OS prefers-color-scheme.
 */
function labWillBeDark(slug) {
  try {
    const saved = localStorage.getItem(`${slug}.theme`);
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch (e) {
    /* ignore storage errors */
  }
  return !!(darkQuery && darkQuery.matches);
}

/**
 * Resolve the exact first-paint --bg and 28px graph-paper --bgline of any lab in apps.json.
 * Accounts for sharesPaletteWith and unmigrated labs that still use palette.previous in CSS.
 */
export function resolveLabColors(app, allApps) {
  const src = app?.palette ? app : allApps.find((b) => b.slug === app?.sharesPaletteWith) || {};
  const dark = labWillBeDark(app?.slug || "");
  const mode = dark ? "dark" : "light";
  const pal =
    !app?.kit && src.palette?.previous?.[mode]
      ? src.palette.previous[mode]
      : src.palette?.[mode] || src.palette?.light || {};

  // a kit lab's own paper, read from its stylesheet by tools/sync-kit.mjs (home/papers.js); else the palette
  const paper = app?.kit === true ? PAPERS[app.slug]?.[mode] : null;
  const bg = paper?.bg || pal.bg || (dark ? "#0F171F" : "#C9D3DD");
  const ink = pal.ink || (dark ? "#E8EEF3" : "#14202B");
  const [ir, ig, ib] = parseHexRGB(ink, dark ? [232, 238, 243] : [20, 32, 43]);
  const [br, bgG, bb] = parseHexRGB(bg);
  // Matches kit.css graph-paper line opacity (DESIGN.md §3)
  const grid = paper?.line
    ? paper.line
    : dark
    ? `rgba(${Math.min(255, Math.round(br * 0.45 + 165))}, ${Math.min(255, Math.round(bgG * 0.45 + 165))}, ${Math.min(255, Math.round(bb * 0.45 + 165))}, 0.14)`
    : `rgba(${ir}, ${ig}, ${ib}, 0.12)`;

  return { bg, grid, dark, rgb: [br, bgG, bb] };
}

/**
 * Gently prefetch a lab's HTML on hover so it is hot in cache before the user clicks.
 */
export function prefetchLab(slug) {
  if (!slug || prefetched.has(slug)) return;
  prefetched.add(slug);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.as = "document";
  link.href = `${slug}/`;
  document.head.append(link);
}

/**
 * Create the fullscreen Bayer-dither transition controller.
 */
export function createLabTransition() {
  const overlay = document.getElementById("labTransition");
  const canvas = document.getElementById("labTransitionCanvas");
  const gridEl = document.getElementById("labTransitionGrid");
  const ctx = canvas ? canvas.getContext("2d", { alpha: true }) : null;

  const STORAGE_KEY = "labs.lastTransition";
  let active = false;
  let rafId = 0;
  let lastColors = null;
  let lastOrigin = null; // where the last lab was opened from (fractions of the window), and the pixel size then
  let lastPixelSize = 2;
  let pendingRevealColors = null;
  // the colour of the cover shown at first paint on a fresh visit: the reveal starts from exactly this colour
  let veilBg = "";
  let cachedImg = null;
  let cachedW = 0;
  let cachedH = 0;

  // The paper a lab left on by its home link (kit.js, "kit.leave"), taken once: it is the colour to start from when
  // it names the lab just left, or when it was left moments ago (going back in history can come with no referrer)
  function takeLeftPaper(refSlug = "") {
    try {
      const left = JSON.parse(sessionStorage.getItem("kit.leave") || "null");
      sessionStorage.removeItem("kit.leave");
      const fresh = left && (left.slug === refSlug || Date.now() - (left.t || 0) < 15000);
      return fresh && left.bg && Array.isArray(left.rgb) ? left : null;
    } catch (e) {
      return null; // no storage
    }
  }

  // Hold a solid initial veil immediately while Three.js boots so the room can Bayer-dither in cleanly:
  // - Returning from a lab: hold that lab's exact --bg + graph-paper grid
  // - Fresh visit: hold the landing page's own background colour (--bg)
  try {
    const reduced = !!(reducedQuery && reducedQuery.matches);
    if (!reduced && overlay && canvas && ctx) {
      let refSlug = "";
      if (document.referrer) {
        const ref = new URL(document.referrer);
        if (ref.origin === location.origin) refSlug = ref.pathname.split("/").filter(Boolean)[0] || "";
      }
      let saved = takeLeftPaper(refSlug);
      if (!saved && refSlug) {
        // else the colours saved on the way into that lab
        const raw = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
        if (raw && raw.slug === refSlug && raw.bg && Array.isArray(raw.rgb)) saved = raw;
      }
      if (saved) {
        pendingRevealColors = saved;
        holdChromeColor(saved.bg);
        overlay.hidden = false;
        overlay.style.backgroundColor = saved.bg;
        if (gridEl) {
          gridEl.style.setProperty("--tr-grid", saved.grid || "transparent");
          gridEl.style.opacity = "1";
        }
      }
      if (!saved) {
        const darkNow =
          document.documentElement.dataset.theme === "dark" ||
          (document.documentElement.dataset.theme !== "light" && !!(darkQuery && darkQuery.matches));
        const initBg =
          getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() ||
          (darkNow ? "#0F171F" : "#C9D3DD");
        overlay.hidden = false;
        overlay.style.backgroundColor = initBg;
        veilBg = initBg;
        holdChromeColor(initBg);
      }
    }
  } catch (e) {
    /* ignore storage / URL errors */
  }

  // Detect endianness once for fast Uint32Array RGBA writes
  const isLittleEndian = (() => {
    const buf = new ArrayBuffer(4);
    new Uint32Array(buf)[0] = 0x0a0b0c0d;
    return new Uint8Array(buf)[0] === 0x0d;
  })();

  function packRGBA(r, g, b, a) {
    return isLittleEndian
      ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
      : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
  }

  function ensureCanvas(cellPx) {
    if (!canvas || !ctx) return null;
    const vw = window.innerWidth || 960;
    const vh = window.innerHeight || 600;
    const w = Math.max(80, Math.ceil(vw / cellPx));
    const h = Math.max(60, Math.ceil(vh / cellPx));
    if (w !== cachedW || h !== cachedH || !cachedImg) {
      canvas.width = w;
      canvas.height = h;
      cachedW = w;
      cachedH = h;
      cachedImg = ctx.createImageData(w, h);
    }
    return { w, h, vw, vh, img: cachedImg };
  }

  // wave: how much the distance from the origin delays a cell (0.38: a bloom from the origin; near 0: an even
  // dither over the whole screen)
  // inward: the far cells go first, so a cover retreats into the origin instead of opening from it
  function drawBayerFrame(progress, rgb, oxNorm, oyNorm, cellPx, invert = false, wave = 0.38, inward = false) {
    const info = ensureCanvas(cellPx);
    if (!info) return;
    const { w, h, img } = info;
    const u32 = new Uint32Array(img.data.buffer);
    const fill = packRGBA(rgb[0], rgb[1], rgb[2], 255);

    const ox = oxNorm * w;
    const oy = oyNorm * h;
    // Max distance from origin to any corner
    const maxD = Math.max(
      Math.hypot(ox, oy),
      Math.hypot(w - ox, oy),
      Math.hypot(ox, h - oy),
      Math.hypot(w - ox, h - oy),
      1,
    );
    const invMaxD = 1 / maxD;

    const span = 1 + wave;

    if (progress <= 0) {
      u32.fill(invert ? fill : 0);
      ctx.putImageData(img, 0, 0);
      return;
    }
    if (progress >= 1) {
      u32.fill(invert ? 0 : fill);
      ctx.putImageData(img, 0, 0);
      return;
    }

    const sweep = progress * span;
    for (let y = 0; y < h; y++) {
      const dy = y - oy;
      const dy2 = dy * dy;
      const rowOff = y * w;
      const bRow = (y & 7) << 3;
      for (let x = 0; x < w; x++) {
        const dx = x - ox;
        const r = Math.sqrt(dx * dx + dy2) * invMaxD;
        const d = inward ? 1 - r : r;
        const local = sweep - d * wave;
        const b = BAYER8[bRow + (x & 7)];
        const covered = invert ? local <= b : local > b;
        u32[rowOff + x] = covered ? fill : 0;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function resetImmediate() {
    cancelAnimationFrame(rafId);
    active = false;
    holdChromeColor(null);
    document.documentElement.style.backgroundColor = "";
    document.body.style.backgroundColor = "";
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("active", "fade-only");
    overlay.style.backgroundColor = "";
    overlay.style.opacity = "";
    if (gridEl) {
      gridEl.style.opacity = "0";
      gridEl.style.setProperty("--tr-grid", "transparent");
    }
    if (ctx && cachedW && cachedH) ctx.clearRect(0, 0, cachedW, cachedH);
  }

  /**
   * Play the 8x8 Bayer dither transition into a target lab's background colour, then navigate.
   */
  function navigateToLab({ app, allApps, url, originX, originY, pixelSize = 2 }) {
    if (active || !url) return;
    const colors = resolveLabColors(app, allApps);
    lastColors = colors;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ slug: app?.slug || "", ...colors }));
    } catch (e) {
      /* ignore storage errors */
    }

    // Warm the target document in HTTP cache right as the transition begins
    fetch(url, { credentials: "same-origin", cache: "no-cache" }).catch(() => {});

    if (!overlay || !canvas || !ctx) {
      window.location.href = url;
      return;
    }

    active = true;
    const reduced = !!(reducedQuery && reducedQuery.matches);
    const vw = window.innerWidth || 960;
    const vh = window.innerHeight || 600;
    const oxNorm = Number.isFinite(originX) ? Math.max(0, Math.min(1, originX / vw)) : 0.5;
    const oyNorm = Number.isFinite(originY) ? Math.max(0, Math.min(1, originY / vh)) : 0.5;
    const cellPx = Math.max(3, Math.min(6, Math.round(pixelSize * 2)));
    lastOrigin = { x: oxNorm, y: oyNorm };
    lastPixelSize = pixelSize;

    overlay.hidden = false;
    overlay.classList.add("active");
    if (gridEl) {
      gridEl.style.setProperty("--tr-grid", colors.grid);
      gridEl.style.opacity = "0";
    }

    const finish = () => {
      // Lock root/body background to the exact target --bg so browser handoff never flashes white
      document.documentElement.style.backgroundColor = colors.bg;
      document.body.style.backgroundColor = colors.bg;
      window.location.href = url;
    };

    if (reduced) {
      holdChromeColor(colors.bg);
      overlay.classList.add("fade-only");
      overlay.style.backgroundColor = colors.bg;
      overlay.style.opacity = "0";
      requestAnimationFrame(() => {
        overlay.style.opacity = "1";
        if (gridEl) gridEl.style.opacity = "1";
      });
      setTimeout(finish, 160);
      return;
    }

    const duration = 360;
    const start = performance.now();
    let barHeld = false;

    function step(now) {
      const raw = Math.min(1, (now - start) / duration);
      // Slight ease-in-out so the Bayer pattern opens deliberately and snaps shut cleanly
      const p = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      drawBayerFrame(p, colors.rgb, oxNorm, oyNorm, cellPx, false);
      // the status bar turns to the lab's paper with the cover, half way, not when the lab's page arrives
      if (raw >= 0.5 && !barHeld) {
        barHeld = true;
        holdChromeColor(colors.bg);
      }
      if (gridEl && raw > 0.62) {
        gridEl.style.opacity = String(Math.min(1, (raw - 0.62) / 0.34));
      }
      if (raw < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        if (gridEl) gridEl.style.opacity = "1";
        finish();
      }
    }
    rafId = requestAnimationFrame(step);
  }

  /**
   * Reverse Bayer dither reveal from a lab's background colour back into the 3D room
   * (used on Back navigation / bfcache restore or returning via the ⌂ home button).
   */
  // The reveal is slow and even: the cover dissolves over the whole screen at once, with only a slight lead from
  // the centre, so the room seems to settle in rather than burst out
  const REVEAL_MS = 760;
  const REVEAL_WAVE = 0.12;

  // With an origin (coming back to the apparatus a lab was opened from) the cover retreats into it, the opening's bloom
  // in reverse; without one it dissolves evenly over the whole screen
  function revealFromColors(colors, pixelSize = 2, onDone = null, origin = null) {
    const done = () => {
      resetImmediate();
      onDone?.();
    };
    if (!overlay || !canvas || !ctx || !colors) {
      done();
      return;
    }
    cancelAnimationFrame(rafId);
    active = false;
    document.documentElement.style.backgroundColor = "";
    document.body.style.backgroundColor = "";

    const reduced = !!(reducedQuery && reducedQuery.matches);
    if (reduced) {
      done();
      return;
    }

    const cellPx = Math.max(3, Math.min(6, Math.round(pixelSize * 2)));
    // the status bar keeps the cover's colour until half of it has dissolved
    holdChromeColor(colors.bg);
    let barHeld = true;
    overlay.hidden = false;
    overlay.classList.remove("fade-only", "active");
    overlay.style.backgroundColor = "";
    overlay.style.opacity = "";
    if (gridEl) {
      gridEl.style.setProperty("--tr-grid", colors.grid);
      gridEl.style.opacity = "1";
    }

    function step(now) {
      const raw = Math.min(1, (now - start) / REVEAL_MS);
      const p = 0.5 - 0.5 * Math.cos(raw * Math.PI);
      if (origin) drawBayerFrame(p, colors.rgb, origin.x, origin.y, cellPx, true, 0.38, true);
      else drawBayerFrame(p, colors.rgb, 0.5, 0.5, cellPx, true, REVEAL_WAVE);
      if (gridEl) gridEl.style.opacity = String(Math.max(0, 1 - raw * 2));
      if (barHeld && raw >= 0.5) {
        barHeld = false;
        holdChromeColor(null);
      }
      if (raw < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        done();
      }
    }
    drawBayerFrame(0, colors.rgb, 0.5, 0.5, cellPx, true, REVEAL_WAVE);
    const start = performance.now();
    rafId = requestAnimationFrame(step);
  }

  /**
   * Bayer dither reveal on page open: uses the referring lab's --bg if returning via ⌂,
   * otherwise reveals cleanly from the room's own background colour.
   */
  function revealOnOpen(allApps, fallbackBgHex = null, pixelSize = 2, onDone = null) {
    if (pendingRevealColors) {
      const c = pendingRevealColors;
      pendingRevealColors = null;
      revealFromColors(c, pixelSize, onDone);
      return;
    }
    try {
      if (document.referrer) {
        const ref = new URL(document.referrer);
        if (ref.origin === location.origin) {
          const slug = ref.pathname.split("/").filter(Boolean)[0];
          const app = allApps.find((a) => a.slug === slug);
          if (app) {
            revealFromColors(resolveLabColors(app, allApps), pixelSize, onDone);
            return;
          }
        }
      }
    } catch (e) {
      /* ignore malformed referrer */
    }
    // a fresh visit: start from the very colour of the cover already on screen, so the first frame changes nothing
    const bg =
      veilBg ||
      fallbackBgHex ||
      getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() ||
      "#C9D3DD";
    revealFromColors({ bg, grid: "transparent", rgb: parseHexRGB(bg) }, pixelSize, onDone);
  }

  // Browser Back restoring the page from bfcache: reveal the room again from the lab's colours.
  // A normal load also fires pageshow (persisted false); that one is left to revealOnOpen(), which
  // runs once the room has rendered, so it must not drop the opening veil or cut its reveal short.
  // Coming back from a lab's home link, the lab leaves its exact paper ("kit.leave", kit.js): start from that.
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    const colors = takeLeftPaper() || lastColors;
    if (colors) revealFromColors(colors, lastPixelSize, null, lastOrigin);
    else resetImmediate();
  });

  return {
    navigateToLab,
    revealOnOpen,
    resetImmediate,
    isActive: () => active,
  };
}
