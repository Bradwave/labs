// Wheel Lab · main.js
// The five scenes, from a wheel that rolls to a car, on the shared page of kit/scenes.js.
import { initScenes } from "../../kit/scenes.js";
import STRINGS from "./strings.js";
import roll from "./scene-roll.js";
import grip from "./scene-grip.js";
import slope from "./scene-slope.js";
import real from "./scene-real.js";
import car, { listen } from "./scene-car.js";

export const APP_VERSION = "1.0.0";

const box = initScenes({
  slug: "wheel-lab",
  name: "Wheel Lab",
  version: APP_VERSION,
  strings: STRINGS,
  scenes: [roll, grip, slope, real, car],
  speeds: [0.25, 1, 4],
  colors: ["f-normal", "f-drag"],
});
listen(box, () => box.S.scene === "car");
