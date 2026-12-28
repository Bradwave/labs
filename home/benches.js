// Labs · home/benches.js
// Rooms of the 3D lab: topical rooms of 4–9 apparatuses on two or three benches, grouped into wings by
// theme (physics, mathematics, XR, generic). A room is only data (title, theme, benches, a few
// decoration choices); its furniture comes from its theme. New apps are placed automatically and
// open annex rooms when their theme runs out of space (createLabPlan).

export const MAX_STATIONS_PER_BENCH = 4;

export const BENCH_W = 7.4;
export const BENCH_D = 2.35;
export const BENCH_TOP_Y = 1.0;

/**
 * The box shelf (docs/LANDING.md, "The box shelf"): small apps ("tier": "box" in apps.json) don't take a bench, they are
 * game boxes in one of the bookcases on the back wall: the only one of a small room, the left-hand one of a large room.
 * It has the size of the bookcase it replaces, and grows by a tier, then (large rooms) by a column, when boxes need it.
 * It is never only boxes: on every tier at least one place is for something else (a plant, an instrument, books).
 */
export const SHELF = { tiers: 4, maxTiers: 5, cols: 3, step: 0.86, tierH: 0.86, tightH: 0.77, base: 0.12, depth: 0.72 };
export const isBox = (app) => app.tier === "box";
const isLarge = (roomWidth) => roomWidth > 17;

/** Where the bookcases stand along the back wall (room3d.js), from the left. The first one is for the boxes; in a large
 * room the other one is a plain bookcase until the first is full. */
export function bookcaseXs(roomWidth) {
  const halfW = roomWidth / 2;
  return isLarge(roomWidth) ? [-halfW + 3.2, halfW - 3.6] : [-halfW + 1.8];
}
/** Boxes that fit in a room of this width: 10 on the only shelf of a small room, 15 on each of the two of a large one. */
export const shelfCapacity = (roomWidth) => SHELF.maxTiers * (isLarge(roomWidth) ? 2 * SHELF.cols : SHELF.cols - 1);
const NARROW = 13.8;

export const ROOMS = [
  {
    id: "mechanics",
    theme: "physics",
    decor: { portrait: "galileo", counter: "cradle", corner: "incline" },
    title: { it: "Meccanica e moto", en: "Mechanics & motion" },
    benches: [
      {
        id: "forces-collisions",
        code: "01",
        title: { it: "Forze e urti", en: "Forces & collisions" },
        slugs: ["pendulum-lab", "carts-lab", "collision-lab", "impulse-lab"],
      },
      {
        id: "kinematics",
        code: "02",
        title: { it: "Cinematica", en: "Kinematics" },
        slugs: ["motus1d-lab", "relative-motion-lab"],
      },
      {
        id: "rotation",
        code: "03",
        title: { it: "Rotazione", en: "Rotation" },
        slugs: ["torque-lab", "spin-lab", "wheel-lab"],
      },
    ],
  },
  {
    id: "modern",
    theme: "physics",
    decor: { portrait: "curie", counter: "scope", corner: "telescope" },
    title: { it: "Misure, orbite e fasci", en: "Measures, orbits & beams" },
    benches: [
      {
        id: "measurement",
        code: "01",
        title: { it: "Videoanalisi e unità", en: "Video analysis & units" },
        slugs: ["crackler", "units-lab"],
      },
      {
        id: "orbits-beams",
        code: "02",
        title: { it: "Orbite e fasci", en: "Orbits & beams" },
        slugs: ["orbit-lab", "detach-lab"],
      },
    ],
  },
  {
    id: "math",
    theme: "math",
    decor: { portrait: "hilbert" },
    title: { it: "Matematica", en: "Mathematics" },
    benches: [
      {
        id: "measure-space",
        code: "01",
        title: { it: "Aree, distanze e analisi", en: "Areas, metrics & calculus" },
        slugs: ["quadrature", "metric-lab", "derivative-lab", "debt-lab"],
      },
      {
        id: "fractals-series",
        code: "02",
        title: { it: "Frattali e analisi complessa", en: "Fractals & complex analysis" },
        slugs: ["attractor-lab", "sequence-lab", "series-lab", "zeta-lab"],
      },
      {
        id: "curves-signals",
        code: "03",
        title: { it: "Curve e segnali", en: "Curves & signals" },
        slugs: ["epicycle-lab"],
      },
    ],
    // The boxes of the shelf by subject, from the top row down; "pieces" are the objects that stand near them (shelf3d.js)
    topics: [
      { id: "waves", title: { it: "Cerchi e onde", en: "Circles & waves" }, slugs: ["harmonic-lab", "signal-lab", "euler-lab"], pieces: ["gyroscope"] },
      { id: "numbers", title: { it: "Numeri e funzioni", en: "Numbers & functions" }, slugs: ["lattice-lab", "dynagraph", "parabola-lab", "klein-lab"], pieces: ["hourglass", "abacus"] },
      { id: "fractals", title: { it: "Frattali e strutture", en: "Fractals & patterns" }, slugs: ["chaos-lab", "julia-lab", "peano-lab", "turing-lab"], pieces: ["cube", "knot"] },
      { id: "sound", title: { it: "Suono", en: "Sound" }, slugs: ["tuning-lab", "microtone-lab"], pieces: ["metronome"] },
    ],
  },
  {
    id: "xr",
    theme: "xr",
    decor: { portrait: "lovelace" },
    title: { it: "XR Studio", en: "XR Studio" },
    benches: [
      {
        id: "xr-physics-surfaces",
        code: "01",
        title: { it: "Fisica, superfici e segnali", en: "Physics, surfaces & signals" },
        slugs: ["orbit-lab-xr", "force-lab-xr", "surface-lab-xr", "fourier-lab-xr"],
      },
      {
        id: "xr-functions",
        code: "02",
        title: { it: "Funzioni e frattali", en: "Functions & fractals" },
        slugs: ["parameter-lab-xr", "composition-lab-xr", "dynagraph-xr", "attractor-lab-xr"],
      },
    ],
  },
  {
    id: "xr-analysis",
    theme: "xr",
    decor: { portrait: "noether" },
    title: { it: "XR · Analisi e spazio", en: "XR · Analysis & space" },
    benches: [
      {
        id: "xr-limits-prob",
        code: "01",
        title: { it: "Limiti e probabilità", en: "Limits & probability" },
        slugs: ["corridor-lab-xr", "condition-lab-xr"],
      },
      {
        id: "xr-frames-transforms",
        code: "02",
        title: { it: "Riferimenti e trasformazioni", en: "Frames & transforms" },
        slugs: ["frame-lab-xr", "transform-lab-xr"],
      },
    ],
  },
];

const NEW_BENCH_TEMPLATE = {
  id: "arrivals",
  code: "NEW",
  title: { it: "Nuovi apparati", en: "New arrivals" },
};

const SLUG_TO_LOC = new Map();
for (const room of ROOMS) {
  for (const b of room.benches) {
    for (const slug of b.slugs) {
      SLUG_TO_LOC.set(slug, { roomId: room.id, benchId: b.id });
    }
  }
}

/**
 * Wings group the rooms by theme, in this order, in the room picker. Each theme has its own set of
 * furniture and decoration (home/decor-<theme>.js); "generic" is the fallback for anything else.
 */
export const WINGS = [
  { id: "physics", title: { it: "Fisica", en: "Physics" } },
  { id: "math", title: { it: "Matematica", en: "Mathematics" } },
  { id: "xr", title: { it: "XR Studio", en: "XR Studio" } },
  { id: "generic", title: { it: "Officina", en: "Workshop" } },
];

/** New apps of one theme that fit on the arrivals bench of that theme's last room; more open an annex. */
export const ARRIVALS_MAX = MAX_STATIONS_PER_BENCH;
/** Apps per annex room (two benches); more open a second annex. */
export const ANNEX_CAPACITY = MAX_STATIONS_PER_BENCH * 2;

/** Theme an app belongs to when it is not placed by hand: XR first, then subject. */
export function themeOfApp(app) {
  if (app.kind === "xr") return "xr";
  if (app.subject === "mathematics") return "math";
  if (app.subject === "physics") return "physics";
  return "generic";
}

function annexTitle(wing, n, total) {
  const num = total > 1 ? ` ${n}` : "";
  if (wing.id === "generic") {
    return { it: `Officina · Nuovi arrivi${num}`, en: `Workshop · New arrivals${num}` };
  }
  return { it: `${wing.title.it} · Annesso${num}`, en: `${wing.title.en} · Annex${num}` };
}

/**
 * Places every app in a room and returns the rooms to show, in wing order.
 *
 * - An app listed in ROOMS stays on its bench; `room`/`bench` in apps.json place an app by hand.
 * - Other apps go to the New arrivals bench of the last room of their theme, as long as there are
 *   at most ARRIVALS_MAX of them. Past that (or when the theme has no room yet, e.g. "generic"),
 *   they all move to annex rooms of that theme, which disappear once the apps are given a room.
 */
export function createLabPlan(allApps) {
  const loc = new Map();
  const pending = new Map();
  const boxes = allApps.filter(isBox);

  for (const app of allApps) {
    if (isBox(app)) continue;
    if (app.room && ROOMS.some((r) => r.id === app.room)) {
      const room = ROOMS.find((r) => r.id === app.room);
      const benchId = app.bench && room.benches.some((b) => b.id === app.bench) ? app.bench : NEW_BENCH_TEMPLATE.id;
      loc.set(app.slug, { roomId: room.id, benchId });
      continue;
    }
    const known = SLUG_TO_LOC.get(app.slug);
    if (known) {
      loc.set(app.slug, known);
      continue;
    }
    const theme = themeOfApp(app);
    if (!pending.has(theme)) pending.set(theme, []);
    pending.get(theme).push(app);
  }

  const annexes = [];
  for (const wing of WINGS) {
    const list = pending.get(wing.id);
    if (!list?.length) continue;
    const home = ROOMS.filter((r) => r.theme === wing.id).pop();
    if (home && list.length <= ARRIVALS_MAX) {
      for (const app of list) loc.set(app.slug, { roomId: home.id, benchId: NEW_BENCH_TEMPLATE.id });
      continue;
    }
    const total = Math.ceil(list.length / ANNEX_CAPACITY);
    for (let n = 0; n < total; n++) {
      const id = n ? `annex-${wing.id}-${n + 1}` : `annex-${wing.id}`;
      annexes.push({ id, theme: wing.id, annex: true, title: annexTitle(wing, n + 1, total), benches: [] });
      for (const app of list.slice(n * ANNEX_CAPACITY, (n + 1) * ANNEX_CAPACITY)) {
        loc.set(app.slug, { roomId: id, benchId: NEW_BENCH_TEMPLATE.id });
      }
    }
  }

  // Boxes: on the shelf of their own room ("room" in apps.json), else of the first room of their theme with a free
  // place; past that, a storeroom of the theme with nothing but its shelf
  const shelfLoad = new Map();
  const roomWidthOf = (id) => {
    const load = new Map();
    for (const l of loc.values()) if (l.roomId === id && l.benchId !== "shelf") load.set(l.benchId, (load.get(l.benchId) || 0) + 1);
    // a full bench is split in two (buildRoomLayout)
    const tables = [...load.values()].reduce((s, n) => s + Math.ceil(n / MAX_STATIONS_PER_BENCH), 0);
    return tables > 2 ? 21.4 : NARROW;
  };
  const hasPlace = (id) => (shelfLoad.get(id) || 0) < shelfCapacity(roomWidthOf(id));
  const put = (app, id) => {
    loc.set(app.slug, { roomId: id, benchId: "shelf" });
    shelfLoad.set(id, (shelfLoad.get(id) || 0) + 1);
  };
  const homeless = [];
  for (const app of boxes) {
    if (ROOMS.some((r) => r.id === app.room) && hasPlace(app.room)) put(app, app.room);
    else homeless.push(app);
  }
  for (const app of homeless) {
    const theme = themeOfApp(app);
    const room = [...ROOMS, ...annexes].find((r) => r.theme === theme && hasPlace(r.id));
    if (room) {
      put(app, room.id);
      continue;
    }
    const wing = WINGS.find((w) => w.id === theme);
    const n = annexes.filter((r) => r.store && r.theme === theme).length;
    const id = `store-${theme}${n ? `-${n + 1}` : ""}`;
    annexes.push({ id, theme, annex: true, store: true, title: { it: `${wing.title.it} · Magazzino`, en: `${wing.title.en} · Storeroom` }, benches: [] });
    put(app, id);
  }

  // Unknown themes in ROOMS fall into the generic wing
  const wingOf = (r) => {
    const i = WINGS.findIndex((w) => w.id === r.theme);
    return i < 0 ? WINGS.length - 1 : i;
  };
  // Each room of a wing gets its own paint and floor (themes.js VARIANTS): the n-th room of a
  // wing uses variant n, unless its decor names one.
  const perWing = new Map();
  const rooms = [...ROOMS, ...annexes]
    .map((r, i) => ({ r, i }))
    .sort((a, b) => wingOf(a.r) - wingOf(b.r) || a.i - b.i)
    .map(({ r }) => {
      const w = wingOf(r);
      const n = perWing.get(w) || 0;
      perWing.set(w, n + 1);
      return { ...r, variant: r.decor?.variant ?? n };
    });

  // The door in each room's back wall leads to the next room in the tour (the last one back to the first)
  const doorTo = (room) => {
    if (rooms.length < 2) return null;
    const i = rooms.indexOf(room);
    const j = (i + 1) % rooms.length;
    const next = rooms[j];
    return { id: next.id, code: String(j + 1).padStart(2, "0"), title: next.title, theme: next.theme, variant: next.variant };
  };

  const locate = (app) => loc.get(app.slug) || { roomId: rooms[0].id, benchId: NEW_BENCH_TEMPLATE.id };
  const appsInRoom = (roomId) => allApps.filter((a) => locate(a).roomId === roomId);

  return {
    rooms,
    wings: WINGS,
    wingOf: (room) => WINGS[wingOf(room)],
    locate,
    appsInRoom,
    layout: (roomId) => {
      const room = rooms.find((r) => r.id === roomId) || rooms[0];
      const door = doorTo(room);
      const inRoom = appsInRoom(room.id);
      const plan = buildRoomLayout(room, inRoom.filter((a) => !isBox(a)), locate);
      return { ...plan, shelves: buildShelves(inRoom.filter(isBox), plan), door };
    },
  };
}

/**
 * Build a cozy, well-proportioned 3D floorplan for a single laboratory wing.
 */
function buildRoomLayout(room, roomApps, locate) {

  const buckets = new Map();
  for (const b of room.benches) buckets.set(b.id, []);
  buckets.set(NEW_BENCH_TEMPLATE.id, []);

  for (const app of roomApps) {
    const { benchId } = locate(app);
    if (!buckets.has(benchId)) buckets.set(NEW_BENCH_TEMPLATE.id, [...(buckets.get(NEW_BENCH_TEMPLATE.id) || []), app]);
    else buckets.get(benchId).push(app);
  }

  const orderIndex = new Map();
  for (const b of room.benches) b.slugs.forEach((s, i) => orderIndex.set(s, i));

  const tables = [];
  for (const def of [...room.benches, NEW_BENCH_TEMPLATE]) {
    const list = buckets.get(def.id);
    if (!list || !list.length) continue;
    list.sort((a, b) => (orderIndex.get(a.slug) ?? 999) - (orderIndex.get(b.slug) ?? 999));

    const chunks = Math.ceil(list.length / MAX_STATIONS_PER_BENCH);
    for (let c = 0; c < chunks; c++) {
      const slice = list.slice(c * MAX_STATIONS_PER_BENCH, (c + 1) * MAX_STATIONS_PER_BENCH);
      const suffix = chunks > 1 ? String.fromCharCode(65 + c) : "";
      tables.push({
        ...def,
        roomId: room.id,
        tableId: suffix ? `${def.id}-${c + 1}` : def.id,
        displayCode: `${def.code}${suffix}`,
        apps: slice,
      });
    }
  }

  const cols = tables.length <= 2 ? 1 : 2;
  const rows = Math.max(1, Math.ceil(tables.length / cols));
  const colSpacing = 9.4;
  const rowSpacing = 5.1;

  const zHalf = ((rows - 1) * rowSpacing) / 2;

  tables.forEach((tb, idx) => {
    const row = Math.floor(idx / cols);
    const itemsInRow = row === rows - 1 ? tables.length - row * cols : cols;
    const colInRow = idx - row * cols;
    const rowXHalf = ((itemsInRow - 1) * colSpacing) / 2;

    tb.x = itemsInRow === 1 ? 0 : colInRow * colSpacing - rowXHalf;
    tb.z = row * rowSpacing - zHalf;
    tb.width = BENCH_W;
    tb.depth = BENCH_D;
    tb.topY = BENCH_TOP_Y;

    const n = tb.apps.length;
    const slotStep = 1.76;
    const hasClutter = n <= 3;
    const totalSlots = hasClutter ? n + 1 : n;
    const startX = -((totalSlots - 1) * slotStep) / 2;

    tb.slots = tb.apps.map((app, i) => ({
      app,
      localX: startX + i * slotStep,
      worldX: tb.x + startX + i * slotStep,
      worldY: tb.topY,
      worldZ: tb.z,
    }));
    tb.clutterLocalX = hasClutter ? startX + n * slotStep : null;
  });

  const roomWidth = cols === 1 ? 13.8 : Math.max(21.4, cols * colSpacing + 4.0);
  const roomDepth = Math.max(13.8, rows * rowSpacing + 5.6);

  return {
    room,
    benches: tables,
    roomWidth,
    roomDepth,
    bounds: {
      minX: -roomWidth / 2,
      maxX: roomWidth / 2,
      minZ: -roomDepth / 2,
      maxZ: roomDepth / 2,
    },
  };
}

const TIER_ORDER = [1, 2, 0, 3, 4]; // counted from the top: eye level first
// Where the books and the other things of a row stand among its boxes: [position, share of the free width], where
// position 0 is before the first box, 1 after the last one. A different mix on every row, so that nothing lines up.
const MIXES = [
  [[1, 1]],
  [[0.34, 1]],
  [[0, 0.52], [1, 0.48]],
  [[0, 1]],
  [[0.5, 0.55], [1, 0.45]],
];
/** The bookcases of boxes of a room: one, and in a large room a second one when the first is full. */
function buildShelves(unsorted, plan) {
  if (!unsorted.length) return [];
  // by subject: as listed in the room (ROOMS), or by "topic" in apps.json for a new box; boxes without a subject go last
  const topics = plan.room.topics || [],
    rank = (app) => {
      const known = topics.findIndex((q) => q.slugs.includes(app.slug)),
        t = known >= 0 ? known : topics.findIndex((q) => q.id === app.topic);
      return t < 0 ? [topics.length, 0] : [t, known >= 0 ? topics[t].slugs.indexOf(app.slug) : 99];
    };
  const boxes = unsorted
    .map((app) => ({ app, at: rank(app) }))
    .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1])
    .map(({ app, at }) => ({ app, topic: topics[at[0]] || null }));
  const xs = bookcaseXs(plan.roomWidth),
    cap = shelfCapacity(plan.roomWidth) / xs.length;
  return xs.map((x, i) => buildShelfLayout(boxes.slice(i * cap, i === xs.length - 1 ? undefined : (i + 1) * cap), x, i, plan)).filter(Boolean);
}
/** One bookcase of boxes. A row is a run without empty places: the boxes, two or more together, and between or beside them
 * the stretches (fill) that shelf3d.js packs with books, instruments and bins. Boxes start from eye level. The places
 * don't depend on the subjects: the boxes, sorted by subject, take them row by row from the top. */
function buildShelfLayout(boxes, x, index, { roomDepth }) {
  if (!boxes.length) return null;
  const n = boxes.length;
  const cols = n > SHELF.maxTiers * (SHELF.cols - 1) ? SHELF.cols + 1 : SHELF.cols;
  const tiers = Math.min(SHELF.maxTiers, Math.max(SHELF.tiers, Math.ceil(n / (cols - 1))));
  const tierH = tiers > SHELF.tiers ? SHELF.tightH : SHELF.tierH;
  const width = cols * SHELF.step + 0.02;
  const z = -roomDepth / 2 + 0.5;
  const used = Math.min(tiers, Math.ceil(n / 2));
  const places = [],
    fill = [];
  for (let k = 0; k < tiers; k++) {
    const count = k < used ? Math.floor(n / used) + (k < n % used ? 1 : 0) : 0;
    const row = tiers - 1 - TIER_ORDER[k],
      worldY = SHELF.base + row * tierH;
    const gaps = Array(count + 1).fill(0),
      spare = width - count * SHELF.step;
    for (const [at, share] of MIXES[k]) gaps[Math.round(at * count)] += share * spare;
    let left = x - width / 2;
    gaps.forEach((gap, i) => {
      if (gap > 0) fill.push({ x0: left, x1: left + gap, worldY, row });
      left += gap;
      if (i === count) return;
      places.push({ worldX: left + SHELF.step / 2, worldY, worldZ: z + 0.04, row });
      left += SHELF.step;
    });
  }
  const slots = seat(boxes, places);
  // a stretch takes the subject of the box next to it, for the objects that stand there
  for (const f of fill) {
    const near = slots.filter((s) => s.row === f.row).sort((a, b) => gapTo(a, f) - gapTo(b, f))[0];
    f.topic = near?.topic || null;
  }
  return {
    id: "shelf",
    tableId: index ? `shelf-${index + 1}` : "shelf",
    title: index ? { it: "L'altro scaffale", en: "The other shelf" } : { it: "Lo scaffale", en: "The shelf" },
    index,
    x,
    z,
    cols,
    tiers,
    tierH,
    width,
    depth: SHELF.depth,
    topY: SHELF.base + tiers * tierH,
    slots,
    fill,
    topics: topicLabels(slots, x),
  };
}
const gapTo = (slot, f) => Math.max(f.x0 - slot.worldX, slot.worldX - f.x1);
const mean = (list, key) => list.reduce((s, v) => s + v[key], 0) / list.length;

/** Boxes sorted by subject into the places, row by row from the top. A subject that goes on in the next row starts it from
 * the side where it was, so that its boxes stay together. */
function seat(boxes, places) {
  const slots = [];
  let next = 0,
    above = [];
  for (const row of [...new Set(places.map((q) => q.row))].sort((a, b) => b - a)) {
    const here = places.filter((q) => q.row === row).sort((a, b) => a.worldX - b.worldX);
    let some = boxes.slice(next, (next += here.length));
    const on = some[0]?.topic,
      same = some.filter((b) => b.topic === on).length,
      up = above.filter((s) => s.topic === on);
    if (on && up.length && same < some.length) {
      const away = (part) => Math.abs(mean(part, "worldX") - mean(up, "worldX"));
      if (away(here.slice(-same)) < away(here.slice(0, same)) - 1e-6) some = [...some.slice(same), ...some.slice(0, same)];
    }
    above = some.map((b, i) => ({ ...b, ...here[i] }));
    slots.push(...above);
  }
  return slots;
}

/** Where the name of each subject goes: beside the shelf, level with its boxes and on their side (side, sideY), or, where
 * there is no room for that (a phone), under its fullest row (x, y). One subject alone needs no name. */
function topicLabels(slots, shelfX) {
  const topics = [...new Set(slots.map((s) => s.topic).filter(Boolean))];
  if (topics.length < 2) return [];
  const lean = (t) => {
    const d = mean(slots.filter((s) => s.topic === t), "worldX") - shelfX;
    return Math.abs(d) < 0.1 ? 0 : Math.sign(d);
  };
  return topics.map((t, i) => {
    const own = slots.filter((s) => s.topic === t),
      rows = [...new Set(own.map((s) => s.row))].map((row) => own.filter((s) => s.row === row)),
      full = rows.reduce((a, b) => (b.length > a.length ? b : a));
    return {
      id: t.id,
      title: t.title,
      slugs: own.map((s) => s.app.slug),
      side: lean(t) || -(topics[i + 1] ? lean(topics[i + 1]) : 0) || 1, // in the middle: away from the next one
      sideY: mean(rows.map((q) => q[0]), "worldY") + SHELF.tightH / 2,
      x: mean(full, "worldX"),
      y: full[0].worldY,
      box: {
        x0: Math.min(...own.map((s) => s.worldX)) - SHELF.step / 2,
        x1: Math.max(...own.map((s) => s.worldX)) + SHELF.step / 2,
        y0: Math.min(...own.map((s) => s.worldY)),
        y1: Math.max(...own.map((s) => s.worldY)) + SHELF.tightH,
      },
    };
  });
}
