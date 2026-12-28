// Spin Lab · main.js
// The four scenes, from a skater to a satellite, on the shared page of kit/scenes.js.
import { initScenes } from "../../kit/scenes.js";
import STRINGS from "./strings.js";
import skater from "./scene-skater.js";
import discs from "./scene-discs.js";
import flyby from "./scene-flyby.js";
import satellite from "./scene-satellite.js";

export const APP_VERSION = "1.0.0";

initScenes({
  slug: "spin-lab",
  name: "Spin Lab",
  version: APP_VERSION,
  strings: STRINGS,
  scenes: [skater, discs, flyby, satellite],
  speeds: [0.25, 0.5, 1],
  colors: ["f-hand"],
});
