// __NAME__ · model.js
// The maths, with no page and no canvas in it: tested by tests/model.test.mjs.
const angle = (a, v, a0, t) => (a0 * Math.PI) / 180 + (v / a) * t;
export const position = ({ a, v, a0 = 0 }, t) => ((p) => [a * Math.cos(p), a * Math.sin(p)])(angle(a, v, a0, t));
export const velocity = ({ a, v, a0 = 0 }, t) => ((p) => [-v * Math.sin(p), v * Math.cos(p)])(angle(a, v, a0, t));
