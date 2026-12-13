// Derivative Lab · state.js
// The lab's shared state: the activity, the function, the switches; what a link carries (#a=…&f=…&m=…&g=…).
export const DEFAULTS = {
  act: "sec", // sec · tan · mot
  fn: "sq",
  mode: "guide", // Tangent: guide (f′ appears where you pass) · test (f′ hidden until shown)
  target: "restGo", // Motion
  snap: true, // Secant: x₀ on quarters
  tan: false, // Secant: true tangent · Tangent: true tangent at P
  legs: true, // Secant: h and Δy
  mh: true, // Secant: the plot of the quotient against h
  v: true, // Motion: velocity plot
  a: false, // Motion: acceleration plot
};
export const S = { ...DEFAULTS };

const KEYS = { a: "act", f: "fn", m: "mode", g: "target" };
export function fromHash(hash, valid) {
  const q = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  for (const [k, name] of Object.entries(KEYS)) {
    const v = q.get(k);
    if (v != null && valid[name]?.includes(v)) S[name] = v;
  }
}
export function toHash() {
  const q = new URLSearchParams();
  for (const [k, name] of Object.entries(KEYS)) if (S[name] !== DEFAULTS[name]) q.set(k, S[name]);
  const s = q.toString();
  return s ? "#" + s : "";
}
