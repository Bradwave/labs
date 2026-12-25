// Orbit Lab · pictures.js
// The other view as a small picture (kit: stageViews), drawn by the lab itself at that size.
import { drawSmall, stageViews } from "../../kit/stage.js";
import { drawMainOn } from "./render/canvas-view.js";
import { drawCam } from "./render/ship-cam.js";
import { S } from "./state.js";

// frame() → what the last frame was drawn from
export function initPictures(frame) {
  let last = 0;
  stageViews({
    playing: () => S.playing,
    inks: {
      planet: [1.1, ["--planet", "--planet2", "--accent", "--tile2", "--grav"]],
      ship: [1.1, ["--accent", "--tile2", "--bg", "--grav", "--planet2"]],
    },
    draw(view, to) {
      const F = frame();
      if (!F) return null;
      let on = null;
      return drawSmall(to, {
        begin: (...a) => (on = a),
        draw() {
          const [c, w, h, dpr] = on,
            now = performance.now();
          if (view === "planet") return drawMainOn(c, w, h, dpr, F);
          drawCam(F, S.playing ? Math.min(0.12, (now - last) / 1000) : 0, { c, w, h, dpr });
          last = now;
        },
        end() {},
      });
    },
  });
}
