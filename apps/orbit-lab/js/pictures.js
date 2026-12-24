// Orbit Lab · pictures.js
// The other view as a small picture (kit: stageViews). Both views are always drawn, the small one out of sight.
import { stageViews } from "../../kit/stage.js";
import { camcv, cv } from "./render/canvas-view.js";
import { S } from "./state.js";

export function initPictures() {
  stageViews({
    playing: () => S.playing,
    inks: {
      planet: [1.1, ["--planet", "--planet2", "--accent", "--tile2", "--grav"]],
      ship: [1.1, ["--accent", "--tile2", "--bg", "--grav", "--planet2"]],
    },
    draw(view) {
      const src = view === "ship" ? camcv : cv,
        c = document.createElement("canvas");
      if (!src.width) return null;
      // the ship's picture without the line of text at its top
      const cut = view === "ship" ? Math.min(0.4, 21 / (src.clientHeight || 90)) : 0;
      c.width = src.width * (1 - cut);
      c.height = src.height * (1 - cut);
      c.getContext("2d").drawImage(src, (-src.width * cut) / 2, -src.height * cut);
      return c;
    },
  });
}
