// Field Lab · guide.js
// The guide (kit/README.md §23): the lines are the force, not the path. `lab` is what main.js lets it see and do.
import { K, SPECIFIC } from "./model.js";

const ORBIT = { r: 1.6, q: 3 }; // the charge in the middle, nC, and how far from it the test charge starts, m
const GM = K * SPECIFIC * ORBIT.q; // as for a planet: the acceleration is GM/r²

export function guide(lab) {
  let flight = null, // the launch being watched
    angle = 0,
    turn = 0; // how far round it has gone
  // follows the test charge around the one in the middle; true after a whole turn
  const round = () => {
    const p = lab.go;
    if (!p) return ((flight = null), false);
    const a = Math.atan2(p.y, p.x);
    if (p !== flight) [flight, turn] = [p, 0];
    else turn += Math.atan2(Math.sin(a - angle), Math.cos(a - angle));
    angle = a;
    return Math.abs(turn) >= 2 * Math.PI;
  };
  const speed = ({ x, y }) => Math.hypot(x, y);
  const fromRest = (said, box) => {
    box.play(false);
    box.time = 0;
    lab.launch(box, 0, 0);
  };
  return {
    minutes: 2,
    steps: [
      {
        title: "gd.1.t",
        text: "gd.1",
        scene: "",
        tell: (box) => (lab.still || (box.running && !speed(lab.v0)) ? "gd.1.slow" : "gd.1.n"),
        mark: () => ({ ...(lab.go || lab.start), r: 24, to: [0.9, -0.8] }),
        done: (box) => box.running && speed(lab.v0) > 0,
        settle: 2200,
        show: (box) => lab.launch(box, 1.4, -1.2),
      },
      {
        title: "gd.2.t",
        text: "gd.2",
        scene: "at=-0.7,0.72",
        start: () => lab.markLine(true),
        mark: () => ({ ...lab.start, r: 22 }),
        ask: [["line", "gd.2.line"], ["off", "gd.2.off"]],
      },
      {
        title: "gd.3.t",
        text: (said) => (said === "off" ? "gd.3.yes" : "gd.3.no"),
        start: fromRest,
        // far enough to see it, then it stops there
        ready: (box) => (lab.landed || box.time > 1.35) && (box.play(false), true),
      },
      {
        title: "gd.4.t",
        text: "gd.4",
        // it starts with too little velocity, already to the side: ▶ at once, and it falls
        scene: `ch=0,0,${ORBIT.q}&s=-1&at=${ORBIT.r},0&v0=0,0.5`,
        start: () => lab.markLine(false),
        mark: (box) => (lab.go && !lab.landed ? null : { ...lab.knob(box), r: 20 }),
        tell() {
          const p = lab.go;
          if (!p) return null;
          const r = Math.hypot(p.x, p.y);
          if (lab.landed && r < 1) return "gd.4.slow";
          return (p.vx ** 2 + p.vy ** 2) / 2 > GM / r && r > 2.2 ? "gd.4.fast" : null;
        },
        done: round,
        show: (box) => lab.launch(box, 0, Math.sqrt(GM / ORBIT.r)),
        won: { title: "gd.5.t", text: "gd.5" },
      },
    ],
  };
}
