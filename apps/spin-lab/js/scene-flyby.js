// Spin Lab · scene-flyby.js
// A puck in a straight line has angular momentum about any point off its path. It can hand it over to a door or to a rod.
import { flight, momenta, LEN } from "./spin.js";
import { sizeOf, centreMark, pinMark, knob, clamp } from "../../kit/figures.js";
import { sound } from "../../kit/kit.js";

const X = 0.7;
let time = 0,
  f = null,
  struck = false;
const build = (S) => (f = flight({ kind: S.ft, m: S.fm, v: S.fv, M: S.fM, b: S.ft === "door" ? S.fb : S.fb - LEN / 2, e: S.fstick ? 0 : S.fe, X }));
const now = () => f.at(time);
const point = (S) => [S.fx, S.fy];
const L = (S) => {
  const q = momenta(now(), S.fm, S.fM, point(S));
  return { ...q, all: q.puck + q.target };
};
const counted = (S) => L(S)[S.ft === "none" ? "puck" : S.fs];
const round = (v) => Math.round(v * 100) / 100;

export default {
  id: "flyby",
  icon: '<path d="M2 8h9M17 3v18"/><circle class="f" cx="13" cy="8" r="2.500"/><circle cx="17" cy="21" r="1.500"/>',
  auto: false,
  plane: { x0: -2.3, x1: 2.1, y0: -1.35, y1: 1.35 },
  schema: [
    { id: "ft", type: "seg", label: "p.target", options: ["none", "door", "rod"].map((v) => ({ v, label: `ft.${v}` })), default: "none" },
    { id: "fb", type: "slider", label: "p.fb", unit: "m", min: 0.05, max: 1.6, step: 0.05, decimals: 2, default: 1.3 },
    { id: "fv", type: "slider", label: "p.v", unit: "m/s", min: 0.5, max: 4, step: 0.1, decimals: 1, default: 1.5 },
    { id: "fstick", type: "toggle", label: "p.stick", default: false, showWhen: (s) => s.ft !== "none" },
    { id: "fe", type: "slider", label: "p.e", min: 0.1, max: 1, step: 0.05, decimals: 2, default: 0.5, level: "more", showWhen: (s) => s.ft !== "none" && !s.fstick },
    { id: "fs", type: "seg", label: "p.sys", options: ["all", "puck", "target"].map((v) => ({ v, label: `fs.${v}` })), default: "all", live: true, showWhen: (s) => s.ft !== "none" },
    { id: "fm", type: "slider", label: "p.puck", unit: "kg", min: 0.5, max: 4, step: 0.5, decimals: 1, default: 1, level: "more" },
    { id: "fM", type: "slider", label: "p.M", unit: "kg", min: 0.5, max: 8, step: 0.5, decimals: 1, default: 3, level: "more", showWhen: (s) => s.ft !== "none" },
    { id: "fx", type: "slider", label: "p.Px", unit: "m", min: -2, max: 2, step: 0.05, decimals: 2, default: 0, live: true, level: "more" },
    { id: "fy", type: "slider", label: "p.Py", unit: "m", min: -1.2, max: 1.2, step: 0.05, decimals: 2, default: -0.8, live: true, level: "more" },
    { id: "fD", type: "toggle", label: "lg.arm", default: true },
    { id: "fA", type: "toggle", label: "lg.areas", default: false },
    { id: "fV", type: "toggle", label: "lg.vel", default: true },
    { id: "fH", type: "toggle", label: "lg.hinge", default: true, showWhen: (s) => s.ft === "door" },
  ],
  legend: [
    { key: "fD", color: "accent" },
    { key: "fV", color: "vel" },
    { key: "fA", color: "tile2" },
    { key: "fH", color: "force" },
  ],
  presets: [
    { label: "pre.straight", set: "" },
    { label: "pre.areas", set: "fA=1&fy=-0.4&fv=1.5" },
    { label: "pre.door", set: "ft=door&fx=0.7&fy=-0.8&fv=3" },
    { label: "pre.rod", set: "ft=rod&fx=0&fy=-0.4&fv=3&fM=2" },
    { label: "pre.sweet", set: "ft=door&fb=1.05&fx=-0.6&fy=0.9&fv=3" },
  ],
  note: "n.flyby",
  reset(S) {
    time = 0;
    struck = false;
    build(S);
  },
  time: () => time,
  over(S) {
    if (time > 12) return true;
    const { puck, target } = now(),
      off = Math.abs(puck.x) > 3.2;
    return off && (!target || Math.abs(target.th) > 2.6 || Math.abs(target.x) > 2.8 || target.w === 0);
  },
  step(dt, S) {
    time += dt;
    if (!struck && time >= f.T) {
      struck = true;
      sound("stop");
    }
  },
  log(S) {
    const q = L(S),
      { puck, target } = now();
    return { L: S.ft === "none" ? q.puck : q[S.fs], Lp: q.puck, Lt: q.target, p: S.fm * puck.vx + (target ? S.fM * target.vx : 0) };
  },
  readout(S, { fmtNum }) {
    const { puck, target } = now(),
      P = point(S),
      v = Math.hypot(puck.vx, puck.vy),
      d = v ? Math.abs((puck.x - P[0]) * puck.vy - (puck.y - P[1]) * puck.vx) / v : 0,
      out = [
        ["d", fmtNum(d, 2, "m")],
        ["v", fmtNum(v, 2, "m/s")],
        ["L", fmtNum(counted(S), 2, "kg·m²/s")],
      ];
    if (target) out.push(["\\omega", fmtNum(target.w, 2, "rad/s")]);
    return out;
  },
  handles(S) {
    const out = [{ id: "P", x: S.fx, y: S.fy, r: 22 }];
    if (time === 0) out.push({ id: "puck", x: now().puck.x, y: f.y, r: 22 });
    return out;
  },
  move(id, x, y, S, box) {
    if (id === "P") {
      // it snaps to the hinge, the middle of the rod, the path
      const to = S.ft === "door" ? f.hinge : [X, 0],
        near = S.ft !== "none" && Math.hypot(x - to[0], y - to[1]) < 0.09;
      S.fx = near ? to[0] : round(clamp(x, -2, 2));
      S.fy = near ? to[1] : Math.abs(y - f.y) < 0.05 ? round(f.y) : round(clamp(y, -1.2, 1.2));
    } else {
      S.fb = clamp(Math.round((y + LEN / 2) / 0.05) * 0.05, 0.05, 1.6);
      build(S);
    }
    box.sync();
  },
  draw(g, S, box) {
    const z = sizeOf(box),
      open = !box.veil,
      { ctx } = g,
      P = point(S),
      { puck, target, hit } = now(),
      dim = (who) => (S.ft === "none" || S.fs === "all" || S.fs === who || !open ? 1 : 0.3);
    g.grid({ axes: false, labels: false, dx: 0.5, dy: 0.5 });
    // the path
    g.line([[-9, f.y], [9, f.y]], { color: "muted", width: 1.5, dash: [7, 6] });
    if (S.fA && open) {
      // equal times, equal areas
      const every = 0.25,
        end = Math.min(time, f.T);
      for (let i = 0; i * every < end; i++) {
        const a = f.at(i * every).puck,
          b = f.at(Math.min((i + 1) * every, end)).puck;
        g.line([P, [a.x, a.y], [b.x, b.y]], { close: true, fill: i % 2 ? "tile2" : "accent", width: 1, alpha: i % 2 ? 0.75 : 0.4 });
      }
    }
    if (target) {
      const c = Math.cos(target.th),
        s = Math.sin(target.th),
        put = (x, y) => [target.x + x * c - y * s, target.y + x * s + y * c],
        h = LEN / 2,
        w = 0.035 + 0.006 * S.fM;
      ctx.globalAlpha = dim("target");
      g.line([put(-w, -h), put(w, -h), put(w, h), put(-w, h)], { close: true, fill: "tile2", width: 2.5 });
      if (S.ft === "rod") centreMark(g, target.x, target.y, 7 * z);
      ctx.globalAlpha = 1;
      if (S.ft === "door") pinMark(g, ...f.hinge, 9 * z);
      if (open && hit && Math.abs(target.w) > 0.02) g.turn(...(S.ft === "door" ? f.hinge : [target.x, target.y]), 34 * z, target.th + 1.2, clamp(target.w / 2, -4.4, 4.4), { color: "vel", width: 3.5, head: 13, label: "\\omega", size: 15 });
      // what the hinge does during the impact, kept in view for a moment
      if (open && S.fH && S.ft === "door" && hit && time - f.T < 1.2) {
        const H = f.q.H;
        if (Math.abs(H) > 0.05) g.vec(...f.hinge, H, 0, { k: 0.3 * g.sx, color: "force", width: 4.5, head: 15, label: "F" });
        else g.text(box.t("sweet"), f.hinge[0], f.hinge[1], { dy: 30, align: "center", color: "force", size: 13 });
      }
    }
    if (S.fD && open) {
      const v = Math.hypot(puck.vx, puck.vy);
      if (v > 1e-3) {
        const u = [puck.vx / v, puck.vy / v],
          along = (P[0] - puck.x) * u[0] + (P[1] - puck.y) * u[1],
          foot = [puck.x + along * u[0], puck.y + along * u[1]],
          d = Math.hypot(P[0] - foot[0], P[1] - foot[1]);
        g.line([P, [puck.x, puck.y]], { color: "ink", width: 1.5, dash: [3, 4] });
        g.line([P, foot], { color: "accent", width: 4 });
        if (d > 0.06) g.text("d", (P[0] + foot[0]) / 2, (P[1] + foot[1]) / 2, { dx: 9, dy: 5, color: "accent", size: 15 });
      }
    }
    ctx.globalAlpha = dim("puck");
    if (box.hot === "puck") g.dot(puck.x, puck.y, { r: 24 * z, fill: "surface", stroke: "accent", width: 3 });
    g.dot(puck.x, puck.y, { r: (11 + 4 * Math.cbrt(S.fm)) * z, fill: "accent", width: 2.5 });
    ctx.globalAlpha = 1;
    if (S.fV && (open || time === 0)) g.vec(puck.x, puck.y, puck.vx, puck.vy, { k: 0.22 * g.sx, color: "vel", width: 4, head: 14, label: "v" });
    // the point L is measured from
    knob(g, ...P, box.hot === "P", "ink");
    g.dot(...P, { r: (box.hot === "P" ? 16 : 13) * z, fill: null, stroke: "ink", width: 2 });
    if (!box.mini) g.text("O", ...P, { dx: 18, dy: 16, size: 15, color: "ink" });
    if (open) {
      const v = counted(S);
      if (Math.abs(v) > 0.03) g.turn(...P, 26 * z, 2.4, clamp(v / 1.3, -4.6, 4.6), { color: "mom", width: 4, head: 14, label: "L", size: 15 });
    }
  },
  graphs: [
    { id: "L", title: "g.LO", unit: "L (kg·m²/s)", lines: [{ key: "L", color: "mom", width: 4, label: "g.counted" }, { key: "Lp", color: "accent", dash: [6, 4], label: "fs.puck", when: (S) => S.ft !== "none" }, { key: "Lt", color: "ek", dash: [2, 4], label: "fs.target", when: (S) => S.ft !== "none" }], x1: 4 },
    { id: "p", title: "g.p", unit: "p_x (kg·m/s)", height: 120, lines: [{ key: "p", color: "mom", label: "g.all" }], x1: 4 },
  ],
  questions: [
    { id: "has", set: "", kind: "choice", text: "q.has", options: ["q.has.a", "q.has.b", "q.has.c"], right: 1, why: "y.has", until: 3 },
    { id: "keep", set: "fb=0.3&fy=0.7&fD=0", kind: "sketch", key: "L", color: "mom", label: "L (kg·m²/s)", range: () => ({ x1: 2.6, y0: 0, y1: 4 }), text: "q.keep", why: "y.keep", until: 2.7, go: (S) => (S.fD = true) },
    { id: "where", set: "ft=door&fx=0.7&fy=-0.8&fv=3&fb=0.8", kind: "choice", text: "q.edge", options: ["q.edge.a", "q.edge.b", "q.edge.c"], right: 1, why: "y.edge", until: 2.2, go: (S) => ((S.fb = 1.5), build(S)) },
    { id: "rod", set: "ft=rod&fx=0.7&fy=0&fv=3&fM=2&fb=0.8", kind: "choice", text: "q.rod", options: ["q.rod.a", "q.rod.b"], right: 0, why: "y.rod", until: 2.2 },
  ],
  asks: [
    { id: "L", kind: "sketch", key: "L", color: "mom", label: "L (kg·m²/s)", range: () => ({ x1: 3, y0: -10, y1: 10 }), text: "ask.LO", until: 3 },
    { id: "way", kind: "choice", options: ["q.ccw", "q.cw", "q.nothing"], right: (S) => ((v) => (Math.abs(v) < 0.02 ? 2 : v > 0 ? 0 : 1))(momenta(f.at(0), S.fm, S.fM, point(S)).puck), text: "ask.Lway", until: 2 },
  ],
};
