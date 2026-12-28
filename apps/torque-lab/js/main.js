// Torque Lab · main.js
// The five scenes, from two particles to a falling weight, on the shared page of kit/scenes.js.
import { initScenes } from "../../kit/scenes.js";
import STRINGS from "./strings.js";
import pair from "./scene-pair.js";
import many, { extra as grip } from "./scene-many.js";
import push from "./scene-push.js";
import balance from "./scene-balance.js";
import drop from "./scene-drop.js";

export const APP_VERSION = "1.0.0";

initScenes({
  slug: "torque-lab",
  name: "Torque Lab",
  version: APP_VERSION,
  strings: STRINGS,
  scenes: [pair, many, push, balance, drop],
  speeds: [0.25, 0.5, 1],
  colors: ["f-link"],
  extra: { grip },
});
