// __NAME__ · model.js
// The maths, with no page and no canvas in it: tested by tests/model.test.mjs.
export const position = ({ a, v }, t) => [a * Math.cos((v / a) * t), a * Math.sin((v / a) * t)];
export const velocity = ({ a, v }, t) => [-v * Math.sin((v / a) * t), v * Math.cos((v / a) * t)];
