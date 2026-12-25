// Labs · home/themes.js
// The room shell for each theme: wall, wood and trim colours, floor, the board on the back wall,
// the clock, how the windows are dressed, and the lighting. Light and dark values are [light, dark].
// The furniture and decoration for each theme are in decor-<theme>.js. Unknown themes use generic.

const PHYSICS = {
  // Cool, bright laboratory: blue-grey plaster, oak benches, a drafting-grid floor
  bg: [0xc9d3dd, 0x111a22],
  wall: [0xe4ebf1, 0x1b2834],
  wainscot: [0xcfd9e3, 0x141e28],
  trim: [0xb8c5d2, 0x263645],
  slab: [0xa3b3c2, 0x18232d],
  oak: [0xd9b88e, 0x6b4f39],
  drawer: [0xc5d0db, 0x22303e],
  sash: [0xf2f5f7, 0x2c3d4e],
  blind: [0xeadfc8, 0x3b3a36],
  shade: [0x3a4958, 0x3a4958],
  floor: "grid",
  board: "whiteboard",
  bezel: [0x5b7189, 0x3a4f64], // its frame: darker than the trim, or a white board is lost on these walls
  clock: "analog",
  // Each window: open fanlight with a plant, or a half-lowered blind
  window: (i) => (i % 2 === 0 ? { fanlight: true, plant: true } : { blind: 0.95 }),
  // Plant on the stand in the front-left corner, and on the sills (in turn) of windows with a plant
  plants: { hero: "monstera", sill: ["pothos", "bonsai"] },
  // Flask, beaker and mug on the spare slot of every other bench (the kits fill the rest)
  glassware: true,
  hemi: { sky: [0xeff6ff, 0x45608a], ground: [0x7b8996, 0x151e28], power: [0.3, 0.45] },
  key: { color: [0xffeccc, 0x95b8f5], power: [0.7, 0.52] },
  fill: [0.1, 0.14],
  lamp: { color: 0xffcf78, power: [0.18, 1.25], cone: 0xffe49e },
  shaft: { color: [0xfff1c9, 0x9fbcf2], opacity: [0.13, 0.07] },
};

const MATH = {
  // Warm study: cream walls over dark wood panelling, walnut furniture, a plank floor, curtains
  bg: [0xd8cdbd, 0x16120f],
  wall: [0xefe5d2, 0x2a2420],
  wainscot: [0xa98059, 0x34261c],
  trim: [0x8f6b4a, 0x4a3526],
  slab: [0xb8a58e, 0x221b16],
  oak: [0xc99a6b, 0x5e412c],
  drawer: [0xb08b67, 0x3d2c20],
  sash: [0xf3ecdf, 0x3a3129],
  blind: [0xeadfc8, 0x3b3a36],
  curtain: [0x4f7a5a, 0x22382a],
  shade: [0x2f5d46, 0x2f5d46],
  floor: "planks",
  board: "chalk",
  clock: "analog",
  window: (i) => (i % 2 === 0 ? { fanlight: true, plant: true, curtains: true } : { curtains: true }),
  plants: { hero: "bonsai", sill: ["pothos"] },
  hemi: { sky: [0xfff3e0, 0x4a4058], ground: [0x8a7560, 0x1d1712], power: [0.3, 0.42] },
  key: { color: [0xffe2b5, 0x9ab0e8], power: [0.7, 0.45] },
  fill: [0.08, 0.1],
  lamp: { color: 0xffb860, power: [0.2, 1.35], cone: 0xffd08a },
  shaft: { color: [0xffe9bf, 0x9fbcf2], opacity: [0.14, 0.06] },
};

const XR = {
  // Dark studio: slate walls, dark acoustic wainscot, white desks, a rubber floor, blackout blinds
  bg: [0xa3afbd, 0x0a0e14],
  wall: [0x66717f, 0x151b24],
  wainscot: [0x47505c, 0x0e1218],
  trim: [0x7c8794, 0x222a35],
  slab: [0x4a525c, 0x0b0e13],
  oak: [0xe9edf1, 0x3d4652],
  drawer: [0x3a424d, 0x171c23],
  sash: [0x39414b, 0x1a2029],
  blind: [0x262b32, 0x101318],
  shade: [0x22272e, 0x22272e],
  floor: "rubber",
  board: "smart",
  bezel: [0x2b313b, 0x181d26],
  clock: "digital",
  window: () => ({ blind: 2.05, blackout: true }),
  plants: { hero: "palm", sill: [] },
  hemi: { sky: [0xe4ecff, 0x34446e], ground: [0x5d6675, 0x0f141b], power: [0.5, 0.42] },
  key: { color: [0xfff1dc, 0x8aa6f0], power: [0.62, 0.34] },
  fill: [0.16, 0.12],
  lamp: { color: 0xcfe6ff, power: [0.22, 1.05], cone: 0xd6ecff },
  shaft: { color: [0xfff1c9, 0x9fbcf2], opacity: [0.1, 0.05] },
};

const GENERIC = {
  // Workshop and storeroom: warm grey paint, plywood dado, a concrete floor, a whiteboard
  bg: [0xd0ccc4, 0x141312],
  wall: [0xe3ded5, 0x252321],
  wainscot: [0xcdb58c, 0x3b3226],
  trim: [0xa9a294, 0x3a3731],
  slab: [0xa8a49c, 0x1e1c1a],
  oak: [0xdcc49a, 0x5d4c36],
  drawer: [0x8f9aa3, 0x2c3238],
  sash: [0xf0efe9, 0x35332f],
  blind: [0xeadfc8, 0x3b3a36],
  shade: [0x4b5560, 0x4b5560],
  floor: "concrete",
  board: "whiteboard",
  clock: "analog",
  window: (i) => (i % 2 === 0 ? { fanlight: true, plant: true } : { blind: 0.95 }),
  plants: { hero: "snake", sill: ["pothos"] },
  glassware: true,
  hemi: { sky: [0xf6f3ee, 0x4a5060], ground: [0x8a857c, 0x1a1816], power: [0.32, 0.45] },
  key: { color: [0xfff0d6, 0x95b8f5], power: [0.7, 0.5] },
  fill: [0.1, 0.14],
  lamp: { color: 0xfff0d0, power: [0.18, 1.2], cone: 0xfff0d0 },
  shaft: { color: [0xfff1c9, 0x9fbcf2], opacity: [0.13, 0.07] },
};

export const THEMES = { physics: PHYSICS, math: MATH, xr: XR, generic: GENERIC };

/**
 * Rooms of the same wing take these in turn (room n of a wing uses variant n mod (1 + count)), so
 * neighbouring rooms on one topic share their furniture but not their paint, floor and plants.
 */
const VARIANTS = {
  physics: [
    {
      // Sage-green optics lab with a checkered linoleum floor
      bg: [0xc8d5c9, 0x0f1914],
      wall: [0xe3ece2, 0x1a2620],
      wainscot: [0xbfd0bc, 0x15211a],
      trim: [0x9db39b, 0x2a3b31],
      slab: [0x9fb29e, 0x16201a],
      drawer: [0xc2d0c0, 0x21302a],
      door: [0x7f9a8a, 0x2c4036],
      bezel: [0x587263, 0x38503f],
      floor: "checker",
      plants: { hero: "fiddle", sill: ["cactus", "pothos"] },
    },
  ],
  math: [
    {
      // Library in dusty blue: painted panelling, burgundy curtains, a parquet floor
      bg: [0xcdd4dc, 0x10141a],
      wall: [0xe6e8e6, 0x22262c],
      wainscot: [0x6e869c, 0x1e2a36],
      trim: [0x58708a, 0x2f3e4e],
      slab: [0xa9b0b8, 0x1a1e24],
      curtain: [0x8e3f3c, 0x3f1c1b],
      shade: [0x7b2f2d, 0x7b2f2d],
      door: [0x5d4636, 0x3a2a20],
      floor: "parquet",
      plants: { hero: "fern", sill: ["cactus"] },
    },
  ],
  xr: [
    {
      // Indigo studio
      bg: [0xaeaccc, 0x0c0b18],
      wall: [0x625f86, 0x18162b],
      wainscot: [0x45425f, 0x100f1d],
      trim: [0x7d7aa0, 0x27253e],
      slab: [0x4a4862, 0x0c0b14],
      drawer: [0x3b3950, 0x18172a],
      sash: [0x3c3a52, 0x1b1a2c],
      bezel: [0x322f4a, 0x1a182b],
      plants: { hero: "fiddle", sill: [] },
    },
  ],
  generic: [
    {
      // Workshop in ochre and green
      bg: [0xd8cdb8, 0x16130f],
      wall: [0xefe2c6, 0x2b251c],
      wainscot: [0x7f9278, 0x283126],
      trim: [0x9a8d72, 0x3d3628],
      door: [0x6f8468, 0x2f3a2b],
      floor: "tiles",
      plants: { hero: "fern", sill: ["cactus"] },
    },
  ],
};

export function getTheme(id, variant = 0) {
  const base = THEMES[id] || GENERIC;
  const list = VARIANTS[id] || VARIANTS.generic;
  const n = variant % (list.length + 1);
  return n ? { ...base, ...list[n - 1] } : base;
}

/** Picks the light or dark value of a [light, dark] pair. */
export const tv = (pair, dark) => (Array.isArray(pair) ? pair[dark ? 1 : 0] : pair);
