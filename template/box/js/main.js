// __NAME__ · main.js
// A box (DESIGN.md §21): the schema, the drawing and the loop; kit/box.js does the rest. The maths is in model.js.
import { initBox } from "../../kit/box.js";
import STRINGS from "./strings.js";
import { position, velocity } from "./model.js";

const schema = [
  { id: "a", type: "slider", label: "p.a", min: 0.5, max: 4, step: 0.1, decimals: 1, default: 2 },
  // a control looks like what it changes: a dial for an angle (DESIGN.md §6, "Which control")
  { id: "a0", type: "dial", turn: true, label: "p.a0", unit: "°", min: 0, max: 360, step: 5, decimals: 0, default: 0 },
  { id: "v", type: "slider", label: "p.v", min: 0.2, max: 4, step: 0.1, decimals: 1, default: 1 },
  { id: "vec", type: "toggle", label: "lg.vec", default: true },
];

initBox({
  slug: "__SLUG__",
  name: "__NAME__",
  strings: STRINGS,
  schema,
  plane: { x0: -5, x1: 5, y0: -4, y1: 4 },
  playing: true,
  step() {},
  restart(box) { box.time = 0; },
  readout: ({ S, time, fmtNum }) => [["t", fmtNum(time, 2, "s")], ["x", fmtNum(position(S, time)[0], 2)]],
  draw(g, { S, time }) {
    g.grid();
    g.circle(0, 0, S.a, { color: "muted", dash: [5, 4] });
    const [x, y] = position(S, time);
    if (S.vec) {
      const [vx, vy] = velocity(S, time);
      g.arrow(x, y, x + vx, y + vy, { color: "vel" });
    }
    g.dot(x, y, { r: 7 });
  },
});
