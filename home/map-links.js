// Labs · home/map-links.js
// The ideas that link the labs on the map (home/map.js). A lab hangs on every idea it is about; two labs are related when
// they share one. The maths boxes keep the subjects of their shelf (ROOMS topics, home/benches.js), where "Numbers &
// functions" is two ideas. `at` is where the idea sits on a wide board, 0–1 (turned on its side on a tall screen): physics
// on the left, maths on the right, what they share in the middle, so the map keeps the same geography every time.
export const IDEAS = [
  { id: "motion", at: [0.12, 0.24], title: { it: "Moto", en: "Motion" }, labs: ["motus1d-lab", "motus2d-lab", "relative-motion-lab", "crackler", "reaction-lab", "derivative-lab", "wheel-lab"] },
  { id: "momentum", at: [0.08, 0.62], title: { it: "Urti", en: "Collisions" }, labs: ["carts-lab", "collision-lab", "impulse-lab", "spin-lab"] },
  { id: "forces", at: [0.2, 0.84], title: { it: "Forze", en: "Forces" }, labs: ["pendulum-lab", "force-lab-xr", "impulse-lab", "orbit-lab", "orbit-lab-xr", "torque-lab", "wheel-lab"] },
  { id: "rotation", at: [0.22, 0.44], title: { it: "Rotazione", en: "Rotation" }, labs: ["torque-lab", "spin-lab", "wheel-lab"] },
  { id: "light", at: [0.38, 0.9], title: { it: "Cariche e luce", en: "Charges & light" }, labs: ["field-lab", "wave-lab", "detach-lab"] },
  { id: "frames", at: [0.35, 0.56], title: { it: "Punti di vista", en: "Points of view" }, labs: ["relative-motion-lab", "detach-lab", "frame-lab-xr", "transform-lab-xr"] },
  { id: "measure", at: [0.33, 0.12], title: { it: "Misurare", en: "Measuring" }, labs: ["quadrature", "units-lab", "crackler", "reaction-lab", "metric-lab"] },
  { id: "calculus", at: [0.42, 0.34], title: { it: "Limiti e aree", en: "Limits & areas" }, labs: ["derivative-lab", "corridor-lab-xr", "impulse-lab", "motus1d-lab", "quadrature"] },
  { id: "conics", at: [0.44, 0.7], title: { it: "Coniche", en: "Conics" }, labs: ["parabola-lab", "surface-lab-xr", "frame-lab-xr", "orbit-lab", "orbit-lab-xr"] },
  { id: "functions", at: [0.56, 0.46], title: { it: "Funzioni", en: "Functions" }, labs: ["dynagraph", "dynagraph-xr", "composition-lab-xr", "transform-lab-xr", "parameter-lab-xr", "parabola-lab"] },
  { id: "integers", at: [0.6, 0.12], title: { it: "Numeri interi", en: "Whole numbers" }, labs: ["lattice-lab", "klein-lab", "microtone-lab"] },
  { id: "chance", at: [0.6, 0.88], title: { it: "Caso e incertezza", en: "Chance & uncertainty" }, labs: ["condition-lab-xr", "chaos-lab", "quadrature"] },
  { id: "sound", at: [0.8, 0.1], title: { it: "Suono", en: "Sound" }, labs: ["tuning-lab", "microtone-lab", "harmonic-lab", "signal-lab"] },
  { id: "waves", at: [0.9, 0.34], title: { it: "Cerchi e onde", en: "Circles & waves" }, labs: ["epicycle-lab", "fourier-lab-xr", "signal-lab", "harmonic-lab", "euler-lab"] },
  { id: "complex", at: [0.74, 0.46], title: { it: "Piano complesso", en: "Complex plane" }, labs: ["series-lab", "zeta-lab", "sequence-lab", "euler-lab", "julia-lab", "harmonic-lab"] },
  { id: "iteration", at: [0.75, 0.78], title: { it: "Iterazione", en: "Iteration" }, labs: ["sequence-lab", "debt-lab", "chaos-lab", "julia-lab", "turing-lab", "attractor-lab", "attractor-lab-xr"] },
  { id: "fractals", at: [0.92, 0.72], title: { it: "Frattali e strutture", en: "Fractals & patterns" }, labs: ["attractor-lab", "attractor-lab-xr", "chaos-lab", "julia-lab", "peano-lab", "turing-lab"] },
];

/** Labs that hang on no idea yet: they get one of their own until they are given a better one. */
export const ARRIVALS = { id: "arrivals", at: [0.5, 0.02], title: { it: "Nuovi arrivi", en: "New arrivals" } };

/** The ideas to show for these labs, each with the labs that exist. */
export function ideasFor(apps) {
  const slugs = new Set(apps.map((a) => a.slug)),
    linked = new Set(IDEAS.flatMap((i) => i.labs)),
    alone = apps.filter((a) => !linked.has(a.slug)).map((a) => a.slug);
  return [...IDEAS, { ...ARRIVALS, labs: alone }].map((i) => ({ ...i, labs: i.labs.filter((s) => slugs.has(s)) })).filter((i) => i.labs.length);
}
