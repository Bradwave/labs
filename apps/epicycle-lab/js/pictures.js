// Epicycle Lab · pictures.js
// The other view as a small picture (kit: stageViews), drawn by the lab itself at that size.
import { drawSmall, stageViews } from "../../kit/stage.js";
import { S } from "./state.js";
import { draw } from "./view.js";
import { wind } from "./fourier.js";

export function initPictures() {
  let small = null;
  let woundCache = { version: -1, freq: NaN, wound: null, a: 0, b: 0, c: 0, d: 0 };
  stageViews({
    playing: () => S.playing,
    inks: { circles: [1.3, ["--accent", "--ccw", "--cw"]], wind: [1.6, ["--wound", "--accent"]] },
    draw: (view, to) =>
      drawSmall(to, {
        begin(ctx, w, h, dpr) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          small = { ctx, w, h };
          const old = { o: S.o, size: S.size, view: S.view, up: S.up, wound: S.wound, mode: S.mode, snap: S.snap };
          // fewer circles: a picture has to be read at a glance
          S.o = { ...S.o, view, grid: false, drawing: view !== "wind", terms: Math.min(S.o.terms, 5) };
          S.size = { ...S.size, w, h };
          S.up = 0;
          S.view = { x: 0, y: 0, k: (h * 0.94) / S.sheet.h };
          S.mode = "pan";
          S.snap = null;
          if (view === "wind" && S.pts.length) {
            // the wound curve is off centre: frame it
            if (woundCache.version !== S.version || woundCache.freq !== S.o.freq) {
              const wound = wind(S.pts, S.o.freq);
              let a = Infinity,
                b = -Infinity,
                c = Infinity,
                d = -Infinity;
              for (let i = 0; i < wound.length; i++) {
                const p = wound[i];
                if (p.x < a) a = p.x;
                if (p.x > b) b = p.x;
                if (p.y < c) c = p.y;
                if (p.y > d) d = p.y;
              }
              woundCache = { version: S.version, freq: S.o.freq, wound, a, b, c, d };
            }
            S.wound = woundCache.wound;
            const { a, b, c, d } = woundCache;
            S.view = { x: (a + b) / 2, y: (c + d) / 2, k: Math.min((w * 0.88) / (b - a || 1), (h * 0.84) / (d - c || 1)) };
          }
          return old;
        },
        draw: () => draw(small), // no edge of the sheet in a picture
        end: (old) => Object.assign(S, old),
      }),
  });
}
