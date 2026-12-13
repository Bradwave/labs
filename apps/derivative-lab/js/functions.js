// Derivative Lab · functions.js
// The functions of the Secant and Tangent activities, with their exact derivatives (pure, no DOM).
// box: the part of the plane that must stay in view (the plot widens it to fill the canvas, same scale on both axes,
// so the angle of a hand equals the slope it draws). x0: where P starts. kinks: points where f′ does not exist.

export const FUNCS = {
  sq: {
    label: "x^2 / 4",
    f: (x) => (x * x) / 4,
    d: (x) => x / 2,
    box: [-4, 4, -0.4, 4.2],
    x0: 1,
    h: 1.75,
  },
  cube: {
    label: "x^3 / 12 − x",
    f: (x) => (x * x * x) / 12 - x,
    d: (x) => (x * x) / 4 - 1,
    box: [-4, 4, -1.9, 1.9],
    x0: -1,
    h: 1.75,
  },
  sin: {
    label: "sin x",
    f: Math.sin,
    d: Math.cos,
    box: [-6.3, 6.3, -1.4, 1.4],
    x0: 0.75,
    h: 1.75,
  },
  exp: {
    label: "e^x",
    f: Math.exp,
    d: Math.exp,
    box: [-3.5, 1.8, -0.4, 6],
    x0: 0.5,
    h: 0.75,
  },
  abs: {
    label: "|x|",
    f: Math.abs,
    d: (x) => (x > 0 ? 1 : x < 0 ? -1 : NaN),
    box: [-3.5, 3.5, -0.4, 3.6],
    x0: 0,
    h: 1.25,
    kinks: [0],
  },
};
export const FUNC_IDS = Object.keys(FUNCS);

// Is f′ undefined at x (a kink within tol)?
export function isKink(F, x, tol = 1e-9) {
  return (F.kinks || []).some((k) => Math.abs(k - x) <= tol);
}
