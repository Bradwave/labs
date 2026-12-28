// Labs · home/main.js
// Scalable multi-room 3D pixel-art isometric laboratory (Three.js r128):
// - Cozy themed Wings (Physics, Mathematics, XR Studio) so every room stays readable & fast
// - Semantic zoom for labels: clean bench signs in overview (apparatus titles on hover/search),
//   fading seamlessly to crisp apparatus titles when zoomed in (zero overlap)
// - Global cross-room search with auto-wing switching & smooth camera fly-to
// - World-locked zoom-scaled pixelation, anti-shimmer texel snapping, sprite-stacked props,
//   and automatic pixel-CRT fallback consoles for future apps.

import { initKit, KIT_VERSION, t, getLang, onLang, isDark, onTheme, sound, haptic, toast, setChromeColor } from "../kit/kit.js";
import { ROOMS, SHELF, createLabPlan } from "./benches.js";
import { createApparatus3D } from "./apparatus3d.js";
import { createBox3D } from "./shelf3d.js";
import { buildLabRoom3D, refreshRoomTextTextures } from "./room3d.js";
import { preloadDecorTheme, preloadAllDecorThemes } from "./decor3d.js";
import { createPixelPipeline } from "./pixelpass.js";
import { createLabTransition, prefetchLab } from "./transition.js";
import { getTheme, tv } from "./themes.js";
import { createWordmark } from "./wordmark.js";

const strings = {
  it: {
    searchPlaceholder: "Cerca in tutto il lab… (es. urti, orbita, XR, frattali)",
    searchLabel: "Cerca tra tutti i laboratori",
    searchClear: "Cancella ricerca",
    roomSelector: "Selettore sala",
    prevRoom: "Sala precedente",
    nextRoom: "Sala successiva",
    overviewBtn: "Vista sala",
    mapTitle: "La mappa",
    mapBtn: "La mappa di tutti i lab",
    mapOpen: "Apri",
    mapShow: "Mostra nella sala",
    rotateLeft: "Ruota a sinistra",
    rotateRight: "Ruota a destra",
    pixelScale: "Dimensione pixel",
    offlineSuite: "Tutti i lab offline",
    offlineDone: "Pronti {n}/{total} laboratori anche offline",
    offlineSyncStart: "Salvataggio offline in corso…",
    countAll: "{n} apparati",
    countFiltered: "{shown} di {total}",
    controlsHint: "Trascina per esplorare · Scorri per zoom · Clicca un banco o un apparato",
    controlsTouch: "Trascina per esplorare · Pizzica per zoom · Tocca un banco o un apparato",
    noResults: "Nessun apparato trovato",
    webglFallback: "Il laboratorio 3D richiede WebGL. Scegli un laboratorio qui sotto:",
    title: "Laboratori di matematica e fisica",
    about:
      "Ogni laboratorio è una piccola app che si apre nel browser e si può installare.",
    aboutRoom:
      "Il laboratorio è organizzato in sale tematiche. Usa il selettore in basso per cambiare sala, clicca un banco o scorri per avvicinarti e vedere i titoli degli apparati, usa la ricerca globale per volare in qualsiasi sala, e clicca qualsiasi apparato colorato per aprirlo. Sulla lavagna di ogni sala c'è la mappa di tutti i laboratori, con le idee che li uniscono (tasto M).",
    foot: "Codice libero (MIT) su",
  },
  en: {
    searchPlaceholder: "Search all rooms… (e.g. orbit, collision, XR, fractal)",
    searchLabel: "Search all labs",
    searchClear: "Clear search",
    roomSelector: "Room selector",
    prevRoom: "Previous room",
    nextRoom: "Next room",
    overviewBtn: "Room view",
    mapTitle: "The map",
    mapBtn: "The map of all the labs",
    mapOpen: "Open",
    mapShow: "Show in the room",
    rotateLeft: "Rotate left",
    rotateRight: "Rotate right",
    pixelScale: "Pixel scale",
    offlineSuite: "All labs offline",
    offlineDone: "{n}/{total} labs ready offline",
    offlineSyncStart: "Saving labs for offline use…",
    countAll: "{n} apparatuses",
    countFiltered: "{shown} of {total}",
    controlsHint: "Drag to pan · Right-drag to orbit · Scroll to zoom · Click a bench or apparatus",
    controlsTouch: "Drag to explore · Pinch to zoom · Tap a bench or apparatus",
    noResults: "No matching apparatus",
    webglFallback: "The 3D laboratory requires WebGL. Choose a lab below:",
    title: "Math and physics labs",
    about:
      "Each lab is a small app that opens in the browser and can be installed.",
    aboutRoom:
      "The laboratory is organized into themed rooms. Use the bottom selector to switch rooms, click a bench or zoom in to reveal apparatus titles, use global search to jump to any room, and click any coloured apparatus to open it. The board of every room holds the map of all the labs, with the ideas that link them (key M).",
    foot: "Open source (MIT) at",
  },
};

const PIXEL_PRESETS = [
  { label: "1×", mult: 1.0 },
  { label: "1.3×", mult: 1.32 },
  { label: "0.8×", mult: 0.78 },
];
let pixelPresetIdx = 0;

function cyclePixelPreset() {
  pixelPresetIdx = (pixelPresetIdx + 1) % PIXEL_PRESETS.length;
  sound("tick", pixelPresetIdx / Math.max(1, PIXEL_PRESETS.length - 1));
  if (pixelPass) pixelPass.setPixelSize(computePixelSize(camState.zoom));
  markDirty();
}

// Offline suite status (synced by root /sw.js Tier 2 background cache)
const suiteState = { ready: 0, total: 0, syncing: false, failed: 0, userTriggered: false };
function formatSuiteStatus() {
  if (!suiteState.total) return "…";
  const base = `${suiteState.ready}/${suiteState.total}`;
  return suiteState.syncing ? `${base}…` : suiteState.ready >= suiteState.total ? `${base} ✓` : base;
}
function postSuiteMsg(msg) {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  navigator.serviceWorker.ready
    .then((reg) => {
      const target = navigator.serviceWorker.controller || reg.active;
      if (target) target.postMessage(msg);
    })
    .catch(() => {});
}
function triggerSuiteSync() {
  suiteState.userTriggered = true;
  suiteState.syncing = true;
  toast(t("offlineSyncStart"), { at: "page" });
  postSuiteMsg({ type: "SUITE_SYNC" });
}
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  // the worker starts the download when it activates, but the browser may stop it halfway: the page's message keeps it going
  let resumed = false; // once for each worker, or a lab that cannot be downloaded would be asked for forever
  const resumeSuite = () => {
    resumed = true;
    postSuiteMsg({ type: "SUITE_SYNC", auto: true });
  };
  navigator.serviceWorker.addEventListener("controllerchange", resumeSuite);
  navigator.serviceWorker.addEventListener("message", (e) => {
    const d = e.data;
    if (!d || d.type !== "SUITE_STATUS") return;
    if (!resumed && d.ready < d.total) resumeSuite();
    const wasSyncing = suiteState.syncing;
    suiteState.ready = d.ready || 0;
    suiteState.total = d.total || 0;
    suiteState.syncing = !!d.syncing;
    suiteState.failed = d.failed || 0;
    const valEl = document.querySelector('#kitMenu [data-kit-item="1"] b');
    if (valEl) valEl.textContent = formatSuiteStatus();
    if (wasSyncing && !suiteState.syncing && suiteState.userTriggered && suiteState.total > 0) {
      suiteState.userTriggered = false;
      toast(t("offlineDone", { n: suiteState.ready, total: suiteState.total }), {
        kind: suiteState.failed ? "warn" : "ok",
        at: "page",
      });
    }
  });
  navigator.serviceWorker.ready.then(() => postSuiteMsg({ type: "SUITE_GET_STATUS" })).catch(() => {});
}

initKit({
  slug: "labs",
  name: "Labs",
  version: KIT_VERSION,
  strings,
  sw: true,
  landing: "",
  menu: [
    {
      icon: "palette",
      label: "pixelScale",
      // Italian writes decimals with a comma
      value: () => {
        const label = PIXEL_PRESETS[pixelPresetIdx].label;
        return getLang() === "it" ? label.replace(".", ",") : label;
      },
      keepOpen: true,
      onClick: cyclePixelPreset,
    },
    {
      icon: "download",
      label: "offlineSuite",
      hidden: () => !("serviceWorker" in navigator) || location.protocol === "file:",
      value: formatSuiteStatus,
      keepOpen: true,
      onClick: triggerSuiteSync,
    },
  ],
});

// The opening cover comes right after the kit, so it is drawn in the saved theme's colours
const labTransition = createLabTransition();

const esc = (s) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const reducedMotionQuery =
  typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const isReducedMotion = () => !!(reducedMotionQuery && reducedMotionQuery.matches);

const ISO_YAW = Math.PI / 4;
const ISO_PITCH = Math.atan(1 / Math.sqrt(2));
const CAM_RADIUS = 38;
const BASE_FRUSTUM_H = 19.5;

let apps = [];
let activeRoomId = ROOMS[0].id;
// Rooms in wing order, including annexes opened by new apps (benches.js); set once apps load
let plan = createLabPlan([]);
// The room picker shows wing headings once there are enough rooms to need them
const WING_HEADINGS_FROM = 6;
let layout = null;
let stations = [];
let benchPins = [];
let topicPins = [];
let hitTargets = [];
let room3d = null;
let roomStage = null;
let pixelPass = null;
let sceneRef = null;
let cameraRef = null;
let canvasRef = null;
let pinLayerRef = null;
let wrapRef = null;

// LRU cache of built rooms (detaching instead of disposing keeps WebGL shader programs,
// geometries, and procedural textures warm while keeping VRAM/RAM bounded).
const isConstrainedDevice =
  (typeof navigator !== "undefined" &&
    ((navigator.deviceMemory && navigator.deviceMemory <= 4) || !!navigator.connection?.saveData)) ||
  (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
const MAX_CACHED_ROOMS = isConstrainedDevice ? 2 : 3;
const roomCache = new Map();
let activeRoomEntry = null;

const ROOM_STORAGE_KEY = "labs.room";

function saveRoom(roomId) {
  if (!roomId) return;
  try {
    sessionStorage.setItem(ROOM_STORAGE_KEY, roomId);
  } catch (e) {
    /* ignore storage errors */
  }
}

function resolveInitialRoomId(allApps) {
  // 1. If returning from a lab (e.g. via its ⌂ home button), land in that lab's room
  try {
    if (document.referrer) {
      const ref = new URL(document.referrer);
      if (ref.origin === location.origin) {
        const slug = ref.pathname.split("/").filter(Boolean)[0];
        const app = allApps.find((a) => a.slug === slug);
        if (app) return plan.locate(app).roomId;
      }
    }
  } catch (e) {
    /* ignore malformed referrer */
  }
  // 2. Otherwise restore the last visited room from this session
  try {
    const saved = sessionStorage.getItem(ROOM_STORAGE_KEY);
    if (saved && plan.rooms.some((r) => r.id === saved)) return saved;
  } catch (e) {
    /* ignore storage errors */
  }
  return plan.rooms[0].id;
}

function roomBgHex(roomId) {
  const room = plan.rooms.find((r) => r.id === roomId);
  const th = getTheme(room?.theme || "physics", room?.variant || 0);
  return tv(th.bg, isDark());
}
// the status bar (theme-color) wears the room's own background, not the page's --bg under the 3D scene
function syncChromeToRoom(roomId = activeRoomId) {
  if (!roomId) return;
  if (mapCovers) return setChromeColor(labMap.frameColor());
  setChromeColor(`#${roomBgHex(roomId).toString(16).padStart(6, "0")}`);
}

// The `labs` wordmark is a Newton's cradle (home/wordmark.js). Each swing brings in the colours of the next lab
// in the room, as that lab's own wordmark wears them (.a accent, .b tile2). Once on load, then on click.
const wordmark = createWordmark(
  document.getElementById("homeWord"),
  document.querySelector(".top-chrome"),
  () => isReducedMotion(),
);
let wordLab = null;

function readableOn(hex) {
  const h = String(hex).replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#14202b" : "#ffffff";
}

function labTilePair(app) {
  const src = app?.palette ? app : apps.find((b) => b.slug === app?.sharesPaletteWith) || {};
  const pal = src.palette || {};
  const p = (isDark() && pal.dark) || pal.light || {};
  const a = p.accent || "#e8553d";
  const b = p.tile2 || "#ffd23f";
  return { a: { bg: a, fg: p.onaccent || readableOn(a) }, b: { bg: b, fg: readableOn(b) } };
}

function swingWordmark(withSound) {
  const pool = plan.appsInRoom(activeRoomId);
  if (!pool.length) return;
  const app = pool[(pool.indexOf(wordLab) + 1) % pool.length];
  // the clack of the first strike, only when someone clicked (on load there is no sound to play)
  const clack = withSound ? (k) => k === 0 && sound("tap") : null;
  if (wordmark.swing(labTilePair(app), clack)) wordLab = app;
}

// Cached DOM refs & viewport metrics (avoid per-frame layout reads & DOM queries)
const dom = {
  overviewBtn: null,
  hudCount: null,
  searchWrap: null,
  homeHint: null,
  searchResults: null,
  roomMenu: null,
  roomTrigger: null,
  rtCode: null,
  rtName: null,
  rtCnt: null,
};
let hintDismissed = false;
function dismissHint() {
  if (hintDismissed) return;
  hintDismissed = true;
  const el = dom.homeHint || document.getElementById("homeHint");
  el?.classList.add("away");
}
let viewW = window.innerWidth || 960;
let viewH = window.innerHeight || 600;
let canvasRect = { left: 0, top: 0, width: viewW, height: viewH };
let cachedOverviewZoom = 1.0;
let needsRender = true;
let wakeLoop = null;
function markDirty() {
  needsRender = true;
  if (wakeLoop) wakeLoop();
}

// Tactile 3D diorama room-switch animation state
// the room slide: out, then in (seconds); long enough for the directional dither of the background to read
const ROOM_OUT_S = 0.3;
const ROOM_IN_S = 0.5;
const roomAnim = {
  phase: "idle", // "idle" | "out" | "in"
  t: 0,
  dir: 1,
  nextRoomId: null,
  afterSwap: null,
};

let query = "";
let activeBenchId = "overview";
let hoveredTopic = null; // the subject of the shelf whose name is under the pointer
let litTopic = null; // the subject shown together: its boxes come forward, its name has the accent rule
let hoveredSlug = null;
let focusedSlug = null;

const camState = {
  target: new THREE.Vector3(0, 0.9, -0.3),
  goalTarget: new THREE.Vector3(0, 0.9, -0.3),
  yaw: ISO_YAW,
  goalYaw: ISO_YAW,
  pitch: ISO_PITCH,
  goalPitch: ISO_PITCH,
  zoom: 1.0,
  goalZoom: 1.0,
  // 1 at the board, where the pixels are as large as those of the map, whatever the zoom
  atBoard: 0,
  snapWeight: 1.0,
};
const goalAtBoard = () => (activeBenchId === "map" ? 1 : 0);

// A flight: from where the camera is to its goals in a given time, slow at both ends. Everywhere else the camera runs after
// its goals, which starts with a jerk: fine under a hand, not for a long way. It is over as soon as the goals change.
let flight = null; // { ms, t, from, to, near: called just before it lands }
const FLIGHT_NEAR = 0.84; // of its time: less than 2% of the way is left
function fly(ms, near = null) {
  flight = { ms, t: 0, from: null, to: null, near };
  markDirty();
}
function snapCamera() {
  flight = null;
  camState.target.copy(camState.goalTarget);
  camState.yaw = camState.goalYaw;
  camState.pitch = camState.goalPitch;
  camState.zoom = camState.goalZoom;
  camState.atBoard = goalAtBoard();
}
const flightGoals = () => [...camState.goalTarget.toArray(), camState.goalYaw, camState.goalPitch, camState.goalZoom, goalAtBoard()];
/** One step of the flight; false when there is none. */
function stepFlight(dt) {
  const f = flight;
  if (!f) return false;
  f.from ||= [...camState.target.toArray(), camState.yaw, camState.pitch, camState.zoom, camState.atBoard];
  f.to ||= flightGoals();
  if (flightGoals().some((v, i) => v !== f.to[i])) {
    flight = null;
    return false;
  }
  f.t = isReducedMotion() ? 1 : Math.min(1, f.t + (dt * 1000) / f.ms);
  const s = f.t < 0.5 ? 4 * f.t ** 3 : 1 - 4 * (1 - f.t) ** 3,
    [z0, z1] = [f.from[5], f.to[5]],
    z = z0 * (z1 / z0) ** s,
    // the way across is tied to the zoom, so that what we go to moves straight to the middle of the window
    way = Math.abs(z1 / z0 - 1) > 0.05 ? (1 / z0 - 1 / z) / (1 / z0 - 1 / z1) : s,
    at = (i, k) => f.from[i] + (f.to[i] - f.from[i]) * k;
  camState.target.set(at(0, way), at(1, way), at(2, way));
  camState.yaw = at(3, s);
  camState.pitch = at(4, s);
  camState.zoom = z;
  camState.atBoard = at(6, s);
  if (f.near && f.t >= FLIGHT_NEAR) {
    f.near();
    f.near = null;
  }
  if (f.t >= 1) snapCamera();
  return true;
}

function matchesQuery(app, q) {
  if (!q) return true;
  const hay = [
    app.name,
    app.slug,
    app.subject,
    app.subject === "physics" ? "fisica" : "matematica",
    app.kind,
    app.kind === "xr" ? "xr vr ar virtual reality realtà virtuale aumentata" : "",
    app.description?.it,
    app.description?.en,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

function recomputeOverviewZoom() {
  const aspect = viewW / Math.max(1, viewH);
  const span = layout ? Math.max(layout.roomWidth, layout.roomDepth) : 18;
  const fit = 22.5 / Math.max(14.5, span);
  if (aspect < 0.8) cachedOverviewZoom = 0.62 * fit;
  else if (aspect < 1.25) cachedOverviewZoom = 0.84 * fit;
  else cachedOverviewZoom = 0.98 * fit;
  return cachedOverviewZoom;
}

function getOverviewZoom() {
  return cachedOverviewZoom;
}

function computePixelSize(zoom) {
  const baseZoom = Math.max(0.45, cachedOverviewZoom);
  const ratio = Math.max(0.5, zoom / baseZoom);
  const mobileFactor = viewW <= 600 ? 0.85 : 1.0;
  const presetMult = PIXEL_PRESETS[pixelPresetIdx].mult;
  const raw = Math.max(1.35, Math.min(4.8, 1.65 * Math.pow(ratio, 0.62) * mobileFactor * presetMult));
  const k = camState.atBoard;
  return k ? raw ** (1 - k) * (viewW > 900 ? 2 : 1.65) ** k : raw;
}

function flyToOverview(snapImmediate = false, playAudio = false) {
  if (activeBenchId === "map" && !labMap?.isOpen()) fly(MAP_OUT_MS / 2); // called off on the way there
  closeMap();
  if (playAudio && activeBenchId !== "overview") sound("close");
  activeBenchId = "overview";
  // in a small room the bookcase of boxes stands in the far corner: look a little higher to keep it in view
  camState.goalTarget.set(0, layout?.shelves?.length && layout.roomWidth <= 17 ? 1.9 : 0.85, -0.25);
  camState.goalYaw = ISO_YAW;
  camState.goalPitch = ISO_PITCH;
  camState.goalZoom = getOverviewZoom();
  if (snapImmediate) snapCamera();
  markDirty();
  updateZoneButtons();
}

function flyToBench(bench) {
  dismissHint();
  sound("open");
  activeBenchId = bench.tableId;
  camState.goalTarget.set(bench.x, 1.3, bench.z);
  camState.goalYaw = 0.22;
  camState.goalPitch = 0.56;
  const aspect = viewW / Math.max(1, viewH);
  if (bench.id === "shelf") {
    // as close as the whole shelf allows, but never so far that the names of the boxes don't fit
    camState.goalTarget.set(bench.x, bench.topY / 2 + 0.2, bench.z);
    camState.goalYaw = 0.16;
    camState.goalZoom = shelfZoom(bench);
    markDirty();
    updateZoneButtons();
    return;
  }
  camState.goalZoom = Math.max(getOverviewZoom() * 1.65, aspect < 0.85 ? 1.55 : 2.15);
  markDirty();
  updateZoneButtons();
}

// boxes stand closer to each other than apparatuses: their names show, all together, from this zoom on
const BOX_NAME_PX = 104;
const boxNamesZoom = () => (BOX_NAME_PX * BASE_FRUSTUM_H) / (SHELF.step * Math.max(1, viewH));

// From this zoom the whole shelf is in view. With subjects (bench.topics) there are two cases: where there is room for the
// names of the boxes and, beside the shelf, for those of the subjects, both show; elsewhere (a phone) only the subjects
// do, and one of them leads to its boxes (flyToTopic).
const TOPIC_W = 182; // px, the longest name of a subject and some air
function shelfZoom(bench) {
  const fit = (w) => (Math.max(1, w) * BASE_FRUSTUM_H) / (viewH * (bench.width + 0.3)),
    tall = BASE_FRUSTUM_H / (bench.topY + 2.4),
    names = boxNamesZoom();
  if (!bench.topics?.length) return Math.max(names, Math.min(3.4, tall, (viewW * BASE_FRUSTUM_H) / (viewH * (bench.width + 1.2))));
  const beside = fit(viewW - 2 * TOPIC_W);
  return beside >= names && tall >= names * 0.78 ? Math.max(names, Math.min(3.4, tall, beside)) : Math.min(tall, fit(viewW), names * 0.95);
}

// activeBenchId of a subject is "topic:<shelf>:<subject>"
const activeTopic = () => (activeBenchId.startsWith("topic:") ? activeBenchId.split(":")[2] : null);
const topicShelf = () => (activeTopic() ? layout?.shelves?.find((s) => s.tableId === activeBenchId.split(":")[1]) : null);
function flyToTopic(shelf, id) {
  const topic = shelf.topics.find((q) => q.id === id);
  if (!topic) return;
  dismissHint();
  sound("open");
  activeBenchId = `topic:${shelf.tableId}:${id}`;
  hoveredTopic = null; // its name may leave from under a still pointer
  const { x0, x1, y0, y1 } = topic.box;
  camState.goalTarget.set((x0 + x1) / 2, (y0 + y1) / 2, shelf.z);
  camState.goalYaw = 0.16;
  camState.goalPitch = 0.56;
  camState.goalZoom = Math.max(boxNamesZoom(), Math.min(4, BASE_FRUSTUM_H / (y1 - y0 + 2.4), (viewW * BASE_FRUSTUM_H) / (viewH * (x1 - x0 + 0.25))));
  markDirty();
  updateZoneButtons();
}
// one level back: from a subject to its shelf, from anything else to the room
function flyBack() {
  const shelf = topicShelf();
  if (shelf) flyToBench(shelf);
  else flyToOverview(false, true);
}

// ── THE MAP OF THE LABS ── on the board of the room (home/map.js), loaded the first time it is opened. The camera goes to the
// board while the map gets ready, until the board fills the window; there the map takes over, an eraser wiping that very
// board. Once nothing of the room shows, it stops being drawn. On the way back it comes out, dithered, over the map, which
// stays stuck to the board while the camera goes away from it.
let labMap = null;
let mapCovers = false;
let mapCall = 0;
let mapLeaving = null; // { t, from } while the room comes out over the map
const MAP_IN_MS = 1000;
const MAP_OUT_MS = 1100;
const MAP_DISSOLVE_MS = 620;

/** The camera in front of a board, so close that nothing else is seen. */
function aimAtBoard(board) {
  camState.goalTarget.copy(board.center);
  camState.goalYaw = 0;
  camState.goalPitch = 0;
  camState.goalZoom = boardZoom(board);
}
const boardZoom = (board) => 1.03 * Math.max(BASE_FRUSTUM_H / board.height, (viewW * BASE_FRUSTUM_H) / (viewH * board.width));
/** Where the board is in the window from there. */
function boardRect(board) {
  const px = (viewH * boardZoom(board)) / BASE_FRUSTUM_H,
    w = (board.width * px) / 2,
    h = (board.height * px) / 2;
  return { left: viewW / 2 - w, right: viewW / 2 + w, top: viewH / 2 - h, bottom: viewH / 2 + h };
}
async function getLabMap() {
  const { createLabMap } = await import("./map.js");
  return (labMap ||= createLabMap({
    apps,
    lang: getLang,
    words: t,
    sound,
    dark: isDark,
    reduced: isReducedMotion,
    hud: () => [...document.querySelectorAll(".home-word, .search-wrap, .top-actions")],
    onOpen: openLab,
    onShow: showInRoom,
    onBack: () => flyToOverview(false, true),
    onAim: prefetchSoon,
  }));
}
const onBoard = (board) => ({ writing: board.image, kind: board.kind, id: board.id, frame: board.frame, rect: boardRect(board) });

// The map is got ready before it is asked for, a few ms at a time while nobody touches the room: an old phone needs a
// second for it, and during the flight to the board that second is seen. Again when the room, the window, the theme or
// the language change (called by the main loop when it is at rest).
let mapWarm = "";
async function warmMap() {
  const board = room3d?.board,
    key = board && [board.id, viewW, viewH, isDark(), getLang()].join();
  if (!board || key === mapWarm || activeBenchId === "map" || navigator.connection?.saveData) return;
  mapWarm = key;
  let map = null;
  try {
    map = await getLabMap();
    // meanwhile it may have been opened, which stops this
    if (activeBenchId !== "map" && (await map.prepare(onBoard(board), Infinity))) map.gone();
    else mapWarm = "";
  } catch {
    mapWarm = "";
  } finally {
    if (map && !map.isOpen() && activeBenchId !== "map") map.gone();
  }
}
/** atOnce: with no flight, as when the page is opened on the map. */
async function openMap(atOnce = false) {
  atOnce = atOnce === true || isReducedMotion(); // it is also a listener
  const board = room3d?.board;
  if (activeBenchId === "map" || !board || roomAnim.phase !== "idle" || labTransition.isActive()) return;
  endMapLeaving();
  dismissHint();
  if (!atOnce) sound("open");
  activeBenchId = "map";
  aimAtBoard(board);
  const landed = new Promise((near) => {
    if (atOnce) {
      snapCamera();
      near();
    } else {
      fly(MAP_IN_MS, near);
      setTimeout(near, MAP_IN_MS * 4); // whatever happens to the drawing of the room
    }
  });
  setHovered(null);
  markDirty();
  updateZoneButtons();

  const mine = ++mapCall,
    hurry = performance.now() + (atOnce ? 0 : MAP_IN_MS * FLIGHT_NEAR),
    snapKey = () => [viewW, viewH, isDark(), getLang()].join();
  // whatever moves the camera meanwhile (Back, a drag, a search, another room) calls the map off
  const wanted = () => mine === mapCall && activeBenchId === "map" && room3d?.board === board && roomAnim.phase === "idle" && !labTransition.isActive();
  let ready = false;
  let preparedKey = "";
  try {
    await getLabMap();
    if (!wanted()) return;
    preparedKey = snapKey();
    ready = await labMap.prepare(onBoard(board), hurry);
    if (wanted()) await landed;
    if (wanted() && ready && snapKey() !== preparedKey) {
      ready = await labMap.prepare(onBoard(board), 0);
    }
  } catch (err) {
    console.error(err);
  }
  if (!wanted()) {
    if (mine === mapCall) labMap?.close();
    return;
  }
  if (!ready) return flyToOverview();
  renderSearchTray([]);
  if (wrapRef) {
    wrapRef.setAttribute("aria-hidden", "true");
    wrapRef.inert = true;
  }
  labMap.open({
    atOnce,
    covered: () => {
      mapCovers = true;
      syncChromeToRoom();
    },
  });
  if (query.trim()) applySearch(false);
}
/** Leaves the map; the camera then goes wherever its goals are set, from the board. */
function closeMap() {
  if (!labMap) return;
  const wasOpen = labMap.isOpen(),
    hadFocus = labMap.hasFocus();
  labMap.close();
  if (wrapRef) {
    wrapRef.removeAttribute("aria-hidden");
    wrapRef.inert = false;
  }
  if (!wasOpen) return;
  mapCovers = false;
  // the window or the room may have changed under the map
  activeBenchId = "map";
  aimAtBoard(room3d.board);
  snapCamera();
  activeBenchId = "";
  mapLeaving = { t: 0, from: null };
  document.body.classList.remove("at-map");
  document.body.classList.add("from-map");
  if (isReducedMotion()) endMapLeaving();
  else setTimeout((it) => it === mapLeaving && endMapLeaving(), MAP_DISSOLVE_MS * 5, mapLeaving); // if the room can't be drawn
  fly(MAP_OUT_MS);
  if (hadFocus) document.getElementById("mapBtn")?.focus({ preventScroll: true });
  syncChromeToRoom();
  // what was searched on the map stays there
  if (query) clearQuery();
  applySearch(false);
  markDirty();
}
function endMapLeaving() {
  if (!mapLeaving) return;
  mapLeaving = null;
  pixelPass.setReveal(1);
  labMap.gone();
  document.body.classList.remove("from-map", "off-map");
}
/** Before the room is drawn: how much of it is out, and where the map is, stuck to the board. */
function stepMapLeaving(dt) {
  const it = mapLeaving,
    board = room3d.board,
    at = (x, y) => {
      const v = new THREE.Vector3(x, y, 0).add(board.center).project(cameraRef);
      return [(v.x * viewW) / 2, (-v.y * viewH) / 2]; // px from the middle of the window
    },
    o = at(0, 0),
    r = at(1, 0),
    d = at(0, -1),
    now = { o, x: [r[0] - o[0], r[1] - o[1]], y: [d[0] - o[0], d[1] - o[1]] };
  it.from ||= now;
  it.t = Math.min(1, it.t + (dt * 1000) / MAP_DISSOLVE_MS);
  if (!Number.isFinite(it.from.x[0]) || !Number.isFinite(it.from.y[1]) || Math.abs(it.from.x[0]) < 1e-4 || Math.abs(it.from.y[1]) < 1e-4) {
    endMapLeaving();
    return;
  }
  const k = 1 / it.from.x[0],
    q = 1 / it.from.y[1],
    [a, b, c, e] = [now.x[0] * k, now.x[1] * k, now.y[0] * q, now.y[1] * q],
    det = a * e - b * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-4) {
    endMapLeaving();
    return;
  }
  // from a point of the window to one of the map, -1..1 across it
  const back = (x, y) => [((x - o[0]) * e - (y - o[1]) * c) / det / (viewW / 2), ((y - o[1]) * a - (x - o[0]) * b) / det / (viewH / 2)],
    from = back(-viewW / 2, viewH / 2),
    [right, up] = [back(viewW / 2, viewH / 2), back(-viewW / 2, -viewH / 2)];
  labMap.follow(`matrix(${[a, b, c, e, ...o].map((v) => v.toFixed(5)).join()})`);
  pixelPass.setReveal(it.t * it.t * (3 - 2 * it.t), [[right[0] - from[0], right[1] - from[1]], [up[0] - from[0], up[1] - from[1]], from]);
}
async function showInRoom(slug) {
  const app = apps.find((a) => a.slug === slug);
  if (!app) return;
  const { roomId } = plan.locate(app);
  if (roomId !== activeRoomId) {
    // the room is changed under the map, which leaves the board of the new one
    await preloadDecorTheme(plan.rooms.find((r) => r.id === roomId)?.theme || "generic").catch(() => {});
    if (!labMap.isOpen()) return;
    loadRoom(roomId, true);
    activeBenchId = "map";
    aimAtBoard(room3d.board);
    snapCamera();
    fly(MAP_OUT_MS);
  } else closeMap();
  activeBenchId = "";
  const st = stations.find((s) => s.slug === slug);
  if (st) flyToStation(st);
  else flyToOverview();
}

// The browser's Back closes the map, and Forward opens it again: while it is open there is an entry for it in the history,
// taken back when it is closed in another way. It also brings back to the map who opened a lab from it.
let mapEntry = ""; // "on": the entry is the current one; "off": it is being taken back
function syncMapEntry() {
  const on = activeBenchId === "map";
  document.body.classList.toggle("at-map", on);
  if (on && !mapEntry) {
    if (!history.state?.map) history.pushState({ map: true }, "");
    mapEntry = "on";
  } else if (!on && mapEntry === "on") {
    mapEntry = "off";
    history.back();
  }
}
window.addEventListener("popstate", (e) => {
  const reopened = mapEntry === "off"; // or closed: either way what is on the screen is right
  mapEntry = e.state?.map ? "on" : "";
  if (reopened) syncMapEntry();
  else if (mapEntry) openMap();
  else if (activeBenchId === "map") flyToOverview(false, true);
});

const openProjVec = new THREE.Vector3();
function openLab(slug, originX, originY) {
  if (!slug || labTransition.isActive()) return;
  const app = apps.find((a) => a.slug === slug);
  if (app) saveRoom(plan.locate(app).roomId);
  const url = `${slug}/`;
  sound("open");
  haptic("on");

  const st = stations.find((s) => s.slug === slug);
  if (st) {
    // Subtle step-in camera nudge toward the clicked apparatus while the Bayer dither blooms
    const p = st.group.position;
    camState.goalTarget.lerp(new THREE.Vector3(p.x, p.y + 0.5, p.z), 0.25);
    camState.goalZoom = Math.min(4.2, camState.goalZoom * 1.08);
    markDirty();
    if (!Number.isFinite(originX) || !Number.isFinite(originY)) {
      if (cameraRef) {
        openProjVec.set(p.x, p.y + 0.5, p.z).project(cameraRef);
        originX = (openProjVec.x * 0.5 + 0.5) * viewW;
        originY = (-openProjVec.y * 0.5 + 0.5) * viewH;
      }
    }
  }

  labTransition.navigateToLab({
    app,
    allApps: apps,
    url,
    originX,
    originY,
    pixelSize: pixelPass ? pixelPass.getPixelSize() : 2,
  });
}

function flyToStation(st) {
  activeBenchId = "";
  const p = st.group.position;
  camState.goalTarget.set(p.x, p.y + 0.55, p.z);
  camState.goalYaw = ISO_YAW * 0.72;
  camState.goalPitch = 0.52;
  camState.goalZoom = Math.max(getOverviewZoom() * 2.1, 3.1, st.isBox ? boxNamesZoom() : 0);
  markDirty();
  updateZoneButtons();
}

function flyToMatches(matched) {
  if (!matched.length) return;
  if (matched.length === 1) {
    flyToStation(matched[0]);
    return;
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const st of matched) {
    const p = st.group.position;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxZ - minZ, 4.5);
  activeBenchId = "";
  camState.goalTarget.set(cx, 1.2, cz);
  camState.goalPitch = ISO_PITCH;
  camState.goalZoom = Math.min(2.9, Math.max(getOverviewZoom() * 1.45, 16.0 / span));
  markDirty();
  updateZoneButtons();
}

let prefetchTimer = 0;
function prefetchSoon(slug) {
  clearTimeout(prefetchTimer);
  if (slug) prefetchTimer = setTimeout(() => prefetchLab(slug), 100);
}
function setHovered(slug) {
  if (hoveredSlug === slug) return;
  hoveredSlug = slug;
  markDirty();
  if (canvasRef) canvasRef.style.cursor = slug ? "pointer" : "grab";
  prefetchSoon(slug?.startsWith("room:") ? null : slug);
  for (const st of stations) {
    const h = st.slug === slug || st.slug === focusedSlug;
    st.setHovered(h);
    st.pinEl.classList.toggle("hot", h);
  }
}

function renderRoomTabs(highlightId = activeRoomId) {
  const menu = dom.roomMenu || document.getElementById("roomMenu");
  const codeEl = dom.rtCode || document.getElementById("rtCode");
  const nameEl = dom.rtName || document.getElementById("rtName");
  const cntEl = dom.rtCnt || document.getElementById("rtCnt");
  const lang = getLang();

  const rooms = plan.rooms;
  const curIdx = Math.max(0, rooms.findIndex((r) => r.id === highlightId));
  const cur = rooms[curIdx];
  if (codeEl) codeEl.textContent = String(curIdx + 1).padStart(2, "0");
  if (nameEl) nameEl.textContent = cur.title?.[lang] || cur.title?.en || cur.id;
  if (cntEl) cntEl.textContent = `(${plan.appsInRoom(cur.id).length})`;

  if (!menu) return;
  const headings = rooms.length >= WING_HEADINGS_FROM;
  let lastWing = null;
  menu.innerHTML = rooms.map((r, i) => {
    const n = plan.appsInRoom(r.id).length;
    const wing = plan.wingOf(r);
    let head = "";
    if (headings && wing.id !== lastWing) {
      head = `<div class="rm-wing" role="presentation">${esc(wing.title?.[lang] || wing.title?.en || wing.id)}</div>`;
    }
    lastWing = wing.id;
    const label = r.title?.[lang] || r.title?.en || r.id;
    const num = String(i + 1).padStart(2, "0");
    const on = r.id === highlightId;
    return `${head}<button type="button" class="rm-opt" role="option" data-room="${esc(r.id)}" aria-selected="${on}">
      <b class="rm-code">${num}</b>
      <span class="rm-name">${esc(label)}</span>
      <span class="rm-cnt">${n}</span>
    </button>`;
  }).join("");
}

function updateZoneButtons() {
  syncMapEntry();
  const btn = dom.overviewBtn;
  if (!btn) return;
  const awayFromOverview =
    activeBenchId !== "overview" ||
    Math.abs(camState.goalZoom - cachedOverviewZoom) > 0.25 ||
    Math.hypot(camState.goalTarget.x, camState.goalTarget.z + 0.25) > 1.2;
  if (btn.hidden === awayFromOverview) btn.hidden = !awayFromOverview;
  const shelf = topicShelf(),
    text = shelf ? shelf.title[getLang()] || shelf.title.en : t("overviewBtn");
  const lbl = btn.querySelector(".lbl");
  if (lbl.textContent !== text) {
    lbl.textContent = text;
    btn.setAttribute("aria-label", text);
  }
}

function renderZoneBar() {
  updateZoneButtons();
}

function updateHudCount(globalMatchedCount = null) {
  const el = dom.hudCount || document.getElementById("hudCount");
  if (!el) return;
  const wrap = dom.searchWrap || el.closest(".search-wrap");
  const q = query.trim().toLowerCase();
  wrap?.classList.toggle("has-query", !!q);
  if (!q) {
    el.textContent = String(apps.length);
    el.title = t("countAll", { n: apps.length });
    el.classList.remove("empty");
  } else {
    const n = globalMatchedCount ?? apps.filter((a) => matchesQuery(a, q)).length;
    el.textContent = n ? `${n}/${apps.length}` : "0";
    el.title = n ? t("countFiltered", { shown: n, total: apps.length }) : t("noResults");
    el.classList.toggle("empty", !n);
  }
}

function renderSearchTray(globalMatches) {
  const tray = dom.searchResults || document.getElementById("searchResults");
  if (!tray) return;
  const q = query.trim();
  if (!q || !globalMatches.length) {
    tray.hidden = true;
    tray.innerHTML = "";
    return;
  }
  const lang = getLang();
  const roomMap = new Map(plan.rooms.map((r) => [r.id, r.title?.[lang] || r.title?.en || r.id]));
  tray.hidden = false;
  tray.innerHTML = globalMatches
    .slice(0, 8)
    .map((app) => {
      const { roomId } = plan.locate(app);
      const pal = app.palette?.light || apps.find((b) => b.slug === app.sharesPaletteWith)?.palette?.light || {};
      const sw = pal.bg || "#8CCBEB";
      return `<a class="sr-item" href="${esc(app.slug)}/" data-slug="${esc(app.slug)}" data-room="${esc(roomId)}">
        <span class="sr-pip" style="background:${esc(sw)}"></span>
        <span class="sr-name">${esc(app.name)}</span>
        <span class="sr-room">${esc(roomMap.get(roomId) || roomId)}</span>
        <span class="sr-go" aria-hidden="true">↗</span>
      </a>`;
    })
    .join("");
}

function disposeRoomEntry(entry) {
  if (!entry) return;
  entry.room3d?.dispose();
  for (const st of entry.stations) st.dispose?.();
  entry.group?.parent?.remove(entry.group);
  entry.pinWrap?.remove();
}

function syncEntryLang(entry, lang) {
  if (!entry || entry.lang === lang) return;
  entry.lang = lang;
  for (const bp of entry.benchPins) {
    const bTitle = bp.bench.title?.[lang] || bp.bench.title?.en || bp.bench.id;
    bp.el.innerHTML =
      bp.bench.id === "door"
        ? `<b>${esc(bp.bench.displayCode)}</b><span>${esc(bTitle)}</span>`
        : `<span>${esc(bTitle)}</span>`;
    bp.ui.halfW = 0;
    bp.ui.w = 0;
  }
  for (const tp of entry.topicPins) {
    nameTopic(tp, lang);
    tp.ui.w = 0;
  }
  for (const st of entry.stations) {
    const desc = st.app.description?.[lang] || st.app.description?.en || "";
    st.pinEl.setAttribute("aria-label", `${st.app.name} — ${desc}`);
  }
}

function nameTopic({ el, topic }, lang) {
  const title = topic.title[lang] || topic.title.en;
  el.innerHTML = `<span>${esc(title)}</span>`;
  el.setAttribute("aria-label", `${title}: ${topic.slugs.map((s) => apps.find((a) => a.slug === s)?.name || s).join(", ")}`);
}

/**
 * Build (or retrieve from LRU cache) a complete room bundle without mutating the active stage
 * or shared scene lights — safe to call both on demand and during idle pre-warming.
 */
function getOrBuildRoomEntry(roomId) {
  let entry = roomCache.get(roomId);
  if (entry) {
    // Refresh LRU position
    roomCache.delete(roomId);
    roomCache.set(roomId, entry);
    return entry;
  }

  const roomLayout = plan.layout(roomId);
  const lang = getLang();
  const group = new THREE.Group();
  const builtRoom = buildLabRoom3D(sceneRef, roomLayout, lang);
  builtRoom.applyRoomTheme(isDark());
  group.add(builtRoom.root);

  const entryStations = [];
  const entryBenchPins = [];
  const entryTopicPins = [];
  const entryHitTargets = [];
  if (builtRoom.doorHit) entryHitTargets.push(builtRoom.doorHit);

  const pinWrap = document.createElement("div");
  pinWrap.style.cssText = "position:absolute;inset:0;pointer-events:none;";

  // benches with their apparatuses, then the shelf with its boxes
  for (const bench of [...roomLayout.benches, ...roomLayout.shelves]) {
    const onShelf = bench.id === "shelf";
    const bPin = document.createElement("button");
    bPin.type = "button";
    bPin.className = "bench-pin hidden-lod";
    const bTitle = bench.title?.[lang] || bench.title?.en || bench.id;
    bPin.innerHTML = `<span>${esc(bTitle)}</span>`;
    bPin.addEventListener("click", () => flyToBench(bench));
    pinWrap.append(bPin);
    entryBenchPins.push({
      bench,
      el: bPin,
      anchor: new THREE.Vector3(bench.x, onShelf ? 0 : 0.56, bench.z + bench.depth / 2 + (onShelf ? (bench.index ? 0.62 : 1.1) : 0.04)),
      ui: { visible: false, sx: NaN, sy: NaN, z: "" },
    });

    // the names of the subjects of a shelf: like the bench names, one level closer
    for (const topic of bench.topics || []) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "bench-pin topic-pin hidden-lod";
      const tp = { shelf: bench, topic, el, ui: { visible: false, sx: NaN, sy: NaN } };
      nameTopic(tp, lang);
      el.addEventListener("click", () => flyToTopic(bench, topic.id));
      el.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "touch") return;
        hoveredTopic = topic.id;
        markDirty();
      });
      el.addEventListener("pointerleave", () => {
        hoveredTopic = null;
        markDirty();
      });
      el.addEventListener("focus", () => {
        hoveredTopic = topic.id;
        markDirty();
      });
      el.addEventListener("blur", () => {
        if (hoveredTopic === topic.id) hoveredTopic = null;
        markDirty();
      });
      pinWrap.append(el);
      entryTopicPins.push(tp);
    }

    for (const slot of bench.slots) {
      const st = onShelf ? createBox3D(slot.app, apps, markDirty) : createApparatus3D(slot.app, apps);
      st.group.position.set(slot.worldX, slot.worldY, slot.worldZ);
      group.add(st.group);
      entryHitTargets.push(st.hitBox);

      const pin = document.createElement("a");
      st.topic = slot.topic?.id || null;
      pin.className = "lab-pin hidden-lod";
      pin.href = `${slot.app.slug}/`;
      pin.dataset.slug = slot.app.slug;
      pin.style.setProperty("--pin-brand", st.brandHex);
      pin.style.setProperty("--pin-ink", st.inkHex);
      const desc = slot.app.description?.[lang] || slot.app.description?.en || "";
      pin.setAttribute("aria-label", `${slot.app.name} — ${desc}`);
      pin.innerHTML = `<span class="pin-txt">${esc(slot.app.name)}</span><span class="pin-go" aria-hidden="true">↗</span>`;

      pin.addEventListener("mouseenter", () => setHovered(st.slug));
      pin.addEventListener("mouseleave", () => setHovered(null));
      pin.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        const r = pin.getBoundingClientRect();
        openLab(st.slug, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
      });
      pin.addEventListener("focus", () => {
        focusedSlug = st.slug;
        setHovered(st.slug);
        flyToStation(st);
      });
      pin.addEventListener("blur", () => {
        focusedSlug = null;
        setHovered(null);
      });

      pinWrap.append(pin);
      st.pinEl = pin;
      st.isMatch = false;
      st.anchor = new THREE.Vector3(slot.worldX, slot.worldY + 0.04, slot.worldZ + (onShelf ? SHELF.depth / 2 + 0.05 : 0.72));
      st.ui = { visible: false, sx: NaN, sy: NaN, z: "" };
      entryStations.push(st);
    }
  }

  // The map of the labs, under the board that opens it
  entryHitTargets.push(builtRoom.board.hit);
  const mapPin = document.createElement("button");
  mapPin.type = "button";
  mapPin.className = "bench-pin hidden-lod";
  const mapBench = { id: "map", title: { it: strings.it.mapTitle, en: strings.en.mapTitle } };
  mapPin.innerHTML = `<span>${esc(mapBench.title[lang] || mapBench.title.en)}</span>`;
  mapPin.addEventListener("click", openMap);
  pinWrap.append(mapPin);
  entryBenchPins.push({ bench: mapBench, el: mapPin, anchor: builtRoom.board.pin, ui: { visible: false, sx: NaN, sy: NaN, z: "" } });

  // Name of the next room over the door in the back wall; a click walks there, as the door does
  if (roomLayout.door && builtRoom.doorAnchor) {
    const doorBench = { id: "door", tableId: "door", displayCode: `→ ${roomLayout.door.code}`, title: roomLayout.door.title };
    const dPin = document.createElement("button");
    dPin.type = "button";
    dPin.className = "bench-pin door-pin hidden-lod";
    dPin.innerHTML = `<b>${esc(doorBench.displayCode)}</b><span>${esc(doorBench.title?.[lang] || doorBench.title?.en || roomLayout.door.id)}</span>`;
    const target = roomLayout.door.id;
    dPin.addEventListener("click", () => switchRoom(target));
    pinWrap.append(dPin);
    entryBenchPins.push({
      bench: doorBench,
      el: dPin,
      anchor: builtRoom.doorAnchor,
      ui: { visible: false, sx: NaN, sy: NaN, z: "" },
    });
  }

  entry = {
    roomId,
    layout: roomLayout,
    room3d: builtRoom,
    group,
    stations: entryStations,
    benchPins: entryBenchPins,
    topicPins: entryTopicPins,
    hitTargets: entryHitTargets,
    pinWrap,
    lang,
    compiled: false,
  };
  roomCache.set(roomId, entry);

  // Evict least-recently-used inactive room if cache grows past limit (e.g. many annexes)
  if (roomCache.size > MAX_CACHED_ROOMS) {
    for (const [k, old] of roomCache) {
      if (k !== activeRoomId && k !== roomId) {
        roomCache.delete(k);
        disposeRoomEntry(old);
        break;
      }
    }
  }
  return entry;
}

/**
 * Mount a laboratory Wing into roomStage (reusing cached room GPU resources for zero-freeze swaps).
 */
let forceShadows = true;

function loadRoom(roomId, snapCamera = false) {
  if (!sceneRef || !roomStage || !pinLayerRef) return;
  activeRoomId = roomId;
  saveRoom(roomId);
  syncChromeToRoom(roomId);
  hoveredSlug = null;
  focusedSlug = null;

  // Build/fetch target room BEFORE detaching old room so shared WebGL programs stay alive
  const entry = getOrBuildRoomEntry(roomId);
  if (activeRoomEntry && activeRoomEntry !== entry) {
    roomStage.remove(activeRoomEntry.group);
    activeRoomEntry.pinWrap.remove();
  }

  activeRoomEntry = entry;
  layout = entry.layout;
  room3d = entry.room3d;
  stations = entry.stations;
  benchPins = entry.benchPins;
  topicPins = entry.topicPins;
  hoveredTopic = null;
  litTopic = null;
  hitTargets = entry.hitTargets;

  recomputeOverviewZoom();
  if (entry.group.parent !== roomStage) roomStage.add(entry.group);
  if (entry.pinWrap.parentNode !== pinLayerRef) pinLayerRef.append(entry.pinWrap);

  const darkNow = isDark();
  room3d.activate(darkNow);
  if (pixelPass) pixelPass.setTheme(darkNow);
  syncEntryLang(entry, getLang());

  for (const bp of benchPins) {
    bp.el.classList.add("hidden-lod");
    bp.ui.visible = false;
    bp.ui.sx = NaN;
    bp.ui.sy = NaN;
    bp.ui.z = "";
  }
  for (const tp of topicPins) {
    tp.el.classList.add("hidden-lod");
    tp.el.classList.remove("on");
    tp.ui.visible = false;
    tp.ui.sx = NaN;
  }
  for (const st of stations) {
    st.setHovered(false);
    st.setKin?.(false);
    st.setSearchState("normal");
    st.isMatch = false;
    st.group.scale.setScalar(1);
    st.pinEl.classList.remove("hot", "match", "dim");
    st.pinEl.classList.add("hidden-lod");
    st.ui.visible = false;
    st.ui.sx = NaN;
    st.ui.sy = NaN;
    st.ui.z = "";
  }

  renderRoomTabs();
  renderZoneBar();
  flyToOverview(snapCamera);
  room3d?.setView(camState.yaw, camState.pitch);
  forceShadows = true;
  markDirty();
}

/**
 * Animated 3D diorama swap between laboratory wings (slides & dips out, swaps room,
 * glides in with staggered apparatus pop-in; instant under prefers-reduced-motion).
 */
let kitReadyPromise = Promise.resolve();
let roomSwapSeq = 0;

function switchRoom(targetRoomId, afterSwap = null) {
  if (targetRoomId === activeRoomId && roomAnim.phase === "idle") {
    afterSwap?.();
    return;
  }
  dismissHint();
  sound("page");
  const seq = ++roomSwapSeq;
  const targetRoom = plan.rooms.find((r) => r.id === targetRoomId);
  const targetTheme = targetRoom?.theme || "generic";
  kitReadyPromise = preloadDecorTheme(targetTheme).catch(() => {});

  if (isReducedMotion()) {
    kitReadyPromise.then(() => {
      if (seq !== roomSwapSeq) return;
      loadRoom(targetRoomId, true);
      afterSwap?.();
    });
    return;
  }
  const curIdx = plan.rooms.findIndex((r) => r.id === activeRoomId);
  const nextIdx = plan.rooms.findIndex((r) => r.id === targetRoomId);
  roomAnim.dir = nextIdx >= curIdx ? 1 : -1;
  roomAnim.nextRoomId = targetRoomId;
  roomAnim.afterSwap = afterSwap;
  roomAnim.bgFrom = roomBgHex(activeRoomId);
  roomAnim.bgTo = roomBgHex(targetRoomId);
  renderRoomTabs(targetRoomId);
  pinLayerRef?.classList.add("swapping");
  markDirty();
  if (roomAnim.phase !== "out") {
    roomAnim.phase = "out";
    roomAnim.t = 0;
  }
}

function applySearch(shouldFly = true) {
  const q = query.trim().toLowerCase();
  const globalMatches = q ? apps.filter((a) => matchesQuery(a, q)) : [];
  if (labMap?.isOpen()) {
    labMap.search(q ? (a) => matchesQuery(a, q) : null);
    updateHudCount(globalMatches.length);
    return;
  }
  renderSearchTray(globalMatches);
  updateHudCount(globalMatches.length);

  // If search matches exist ONLY in another room, animate smoothly into that wing!
  if (q && globalMatches.length) {
    const inCurrent = globalMatches.some((a) => plan.locate(a).roomId === activeRoomId);
    if (!inCurrent) {
      const targetRoomId = plan.locate(globalMatches[0]).roomId;
      switchRoom(targetRoomId, () => applySearch(shouldFly));
      return;
    }
  }

  const matchedHere = [];
  for (const st of stations) {
    const ok = matchesQuery(st.app, q);
    if (!q) {
      st.setSearchState("normal");
      st.isMatch = false;
      st.pinEl.classList.remove("match", "dim");
    } else if (ok) {
      st.setSearchState("match");
      st.isMatch = true;
      st.pinEl.classList.add("match");
      st.pinEl.classList.remove("dim");
      matchedHere.push(st);
    } else {
      st.setSearchState("dim");
      st.isMatch = false;
      st.pinEl.classList.add("dim");
      st.pinEl.classList.remove("match");
    }
  }
  markDirty();

  if (shouldFly) {
    if (!q) flyToOverview();
    else if (matchedHere.length) flyToMatches(matchedHere);
  }
}

function renderFallbackLinks(allApps) {
  labTransition.resetImmediate();
  document.body.classList.add("no-webgl");
  const stage = document.getElementById("sceneWrap");
  stage.innerHTML = `<div class="webgl-fallback card">
    <p>${esc(t("webglFallback"))}</p>
    <div class="fb-grid">${allApps
      .map((a) => `<a class="btn" href="${esc(a.slug)}/">${esc(a.name)} ↗</a>`)
      .join("")}</div>
  </div>`;
}

/**
 * Pins sit on whole pixels: a pin at a fractional position anti-aliases its border and its hard shadow separately,
 * and the scene shows through the seam as a hairline. measurePin fixes the pin's size to whole pixels (run it when
 * the pin's content or state changes its size); pinTransform puts its anchor point (ax, ay as fractions of the size)
 * on (sx, sy), rounded.
 */
function measurePin(el, ui) {
  el.style.width = "";
  el.style.height = "";
  const r = el.getBoundingClientRect();
  ui.w = Math.ceil(r.width);
  ui.h = Math.ceil(r.height);
  el.style.width = `${ui.w}px`;
  el.style.height = `${ui.h}px`;
}
function pinTransform(ui, sx, sy, ax, ay) {
  return `translate3d(${Math.round(sx - ui.w * ax)}px, ${Math.round(sy - ui.h * ay)}px, 0)`;
}

function bootScene(allApps, initialRoomId) {
  const wrap = document.getElementById("sceneWrap");
  wrapRef = wrap;
  canvasRef = document.getElementById("labCanvas");
  pinLayerRef = document.getElementById("pinLayer");
  dom.overviewBtn = document.getElementById("overviewBtn");
  dom.hudCount = document.getElementById("hudCount");
  dom.searchWrap = document.querySelector(".search-wrap");
  dom.homeHint = document.getElementById("homeHint");
  dom.searchResults = document.getElementById("searchResults");
  dom.roomMenu = document.getElementById("roomMenu");
  dom.roomTrigger = document.getElementById("roomTrigger");
  dom.rtCode = document.getElementById("rtCode");
  dom.rtName = document.getElementById("rtName");
  dom.rtCnt = document.getElementById("rtCnt");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvasRef, antialias: false, alpha: true, powerPreference: "default" });
  } catch (e) {
    renderFallbackLinks(allApps);
    return;
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  // Skip synchronous gl.getProgramInfoLog / gl.getShaderInfoLog pipeline stalls on first shader link
  renderer.debug.checkShaderErrors = false;

  let contextLost = false;
  canvasRef.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextLost = true;
  });
  canvasRef.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    roomCache.clear();
    activeRoomEntry = null;
    roomStage.clear();
    pinLayerRef.innerHTML = "";
    pixelPass.resize(viewW, viewH);
    forceShadows = true;
    loadRoom(activeRoomId, true);
    markDirty();
  });

  sceneRef = new THREE.Scene();
  roomStage = new THREE.Group();
  sceneRef.add(roomStage);
  const camera = new THREE.OrthographicCamera(-12, 12, 10, -10, 4, 88);
  cameraRef = camera;

  pixelPass = createPixelPipeline(renderer, 1.65);

  let frustumW = 24;
  let frustumH = BASE_FRUSTUM_H;
  function resize() {
    viewW = wrap.clientWidth || window.innerWidth;
    viewH = wrap.clientHeight || window.innerHeight;
    canvasRect = canvasRef.getBoundingClientRect();
    const aspect = viewW / Math.max(1, viewH);
    frustumH = BASE_FRUSTUM_H;
    frustumW = frustumH * aspect;
    camera.left = -frustumW / 2;
    camera.right = frustumW / 2;
    camera.top = frustumH / 2;
    camera.bottom = -frustumH / 2;
    camera.updateProjectionMatrix();
    recomputeOverviewZoom();
    if (activeBenchId === "map" && room3d?.board) {
      aimAtBoard(room3d.board);
      if (!flight) snapCamera();
    } else if (activeBenchId === "overview") {
      camState.goalZoom = cachedOverviewZoom;
      if (!flight) snapCamera();
      updateZoneButtons();
    }
    pixelPass.resize(viewW, viewH);
    markDirty();
  }
  resize();
  loadRoom(initialRoomId || plan.rooms[0].id, true);
  updateHudCount();
  window.addEventListener("resize", resize);

  // Bayer dither reveal once the first 3D frame is queued (from referring lab --bg or room --bg)
  const openBg = `#${roomBgHex(activeRoomId).toString(16).padStart(6, "0")}`;
  // the wordmark's one motion on load comes once the reveal has finished
  requestAnimationFrame(() => {
    const reveal = () => labTransition.revealOnOpen(allApps, openBg, pixelPass.getPixelSize(), () => swingWordmark(false));
    // the page was on the map (a reload, or Back from a lab opened there)
    if (history.state?.map) openMap(true).finally(reveal);
    else reveal();
  });

  // Refresh text-bearing canvas textures once Space Mono finishes loading
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      refreshRoomTextTextures();
      markDirty();
    });
  }

  // Silently prefetch non-initial theme kits; on desktop with headroom, warm at most MAX_CACHED_ROOMS - 1
  // adjacent rooms during idle time so switches stay instant without bloating WebGL RAM/VRAM on mobile.
  const scheduleIdle = (fn, timeout = 2500) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout });
    else setTimeout(fn, 250);
  };
  const warmLimit = isConstrainedDevice ? 0 : Math.max(0, MAX_CACHED_ROOMS - 1);
  const warmQueue = plan.rooms
    .map((r) => r.id)
    .filter((id) => id !== activeRoomId)
    .slice(0, warmLimit);
  function warmNextRoom() {
    if (!warmQueue.length || roomCache.size >= MAX_CACHED_ROOMS) return;
    if (document.hidden || contextLost || roomAnim.phase !== "idle" || pointerMode !== null) {
      setTimeout(() => scheduleIdle(warmNextRoom, 2000), 350);
      return;
    }
    const nextId = warmQueue.shift();
    if (roomCache.has(nextId)) {
      scheduleIdle(warmNextRoom, 1500);
      return;
    }
    const targetRoom = plan.rooms.find((r) => r.id === nextId);
    preloadDecorTheme(targetRoom?.theme || "generic")
      .then(() => {
        if (document.hidden || contextLost || roomCache.size >= MAX_CACHED_ROOMS) return;
        const entry = getOrBuildRoomEntry(nextId);
        if (!entry.compiled && cameraRef) {
          // Temporarily attach to sceneRef solely for renderer.compile() (no draw calls, zero flicker)
          const wasAttached = entry.group.parent !== null;
          if (!wasAttached) sceneRef.add(entry.group);
          pixelPass.precompile(sceneRef, cameraRef);
          if (!wasAttached) sceneRef.remove(entry.group);
          entry.compiled = true;
        }
      })
      .catch(() => {})
      .finally(() => {
        if (warmQueue.length && roomCache.size < MAX_CACHED_ROOMS) setTimeout(() => scheduleIdle(warmNextRoom, 2000), 120);
      });
  }
  scheduleIdle(() => {
    preloadAllDecorThemes();
    if (warmQueue.length) setTimeout(() => scheduleIdle(warmNextRoom, 2000), 180);
  }, 1500);

  // Scalable Room Switcher: ◀ [ Kit Drop-Up Room Menu ] ▶ (triggers tactile 3D diorama swap)
  const roomTrigger = document.getElementById("roomTrigger");
  const roomMenu = document.getElementById("roomMenu");
  const roomPicker = document.getElementById("roomPicker");

  const closeRoomMenu = (refocus = false) => {
    if (!roomMenu || roomMenu.hidden) return;
    roomMenu.hidden = true;
    roomTrigger?.setAttribute("aria-expanded", "false");
    if (refocus) roomTrigger?.focus({ preventScroll: true });
  };
  const openRoomMenu = () => {
    if (!roomMenu) return;
    dismissHint();
    roomMenu.hidden = false;
    roomTrigger?.setAttribute("aria-expanded", "true");
    const activeOpt = roomMenu.querySelector('[aria-selected="true"]') || roomMenu.querySelector(".rm-opt");
    activeOpt?.focus({ preventScroll: true });
  };

  const stepRoom = (delta) => {
    closeRoomMenu(false);
    const baseId = roomAnim.phase === "out" && roomAnim.nextRoomId ? roomAnim.nextRoomId : activeRoomId;
    const rooms = plan.rooms;
    const idx = rooms.findIndex((r) => r.id === baseId);
    const next = rooms[(idx + delta + rooms.length) % rooms.length];
    switchRoom(next.id, () => {
      if (query.trim()) applySearch(false);
    });
  };
  document.getElementById("prevRoomBtn")?.addEventListener("click", () => stepRoom(-1));
  document.getElementById("nextRoomBtn")?.addEventListener("click", () => stepRoom(1));

  roomTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (roomMenu.hidden) openRoomMenu();
    else closeRoomMenu(false);
  });
  roomMenu?.addEventListener("click", (e) => {
    const opt = e.target.closest(".rm-opt[data-room]");
    if (!opt) return;
    sound("pick");
    haptic("pick");
    // Refocus trigger for keyboard activation (detail === 0), not mouse/touch tap
    closeRoomMenu(e.detail === 0);
    switchRoom(opt.dataset.room, () => {
      if (query.trim()) applySearch(false);
    });
  });
  roomMenu?.addEventListener("keydown", (e) => {
    const opts = [...roomMenu.querySelectorAll(".rm-opt")];
    const i = opts.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      opts[(i + 1) % opts.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      opts[(i - 1 + opts.length) % opts.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      opts[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      opts[opts.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeRoomMenu(true);
    }
  });
  document.addEventListener("click", (e) => {
    if (roomMenu && !roomMenu.hidden && !roomPicker?.contains(e.target)) closeRoomMenu(false);
  });
  document.getElementById("overviewBtn")?.addEventListener("click", flyBack);
  document.getElementById("mapBtn")?.addEventListener("click", openMap);

  // Clicking the wordmark swings the cradle again and goes back to the room view
  document.getElementById("homeWord")?.addEventListener("click", () => {
    const wasMap = activeBenchId === "map" || labMap?.isOpen();
    if (activeBenchId !== "overview") flyToOverview(false, false);
    if (wasMap) requestAnimationFrame(() => swingWordmark(true));
    else swingWordmark(true);
  });

  // Search tray hover preview & dithered lab launch
  const searchTrayEl = document.getElementById("searchResults");
  searchTrayEl?.addEventListener("mouseover", (e) => {
    const item = e.target.closest(".sr-item");
    if (!item) return;
    prefetchLab(item.dataset.slug);
    if (item.dataset.room === activeRoomId) setHovered(item.dataset.slug);
  });
  searchTrayEl?.addEventListener("mouseleave", () => setHovered(null));
  searchTrayEl?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const item = e.target.closest(".sr-item");
    if (!item) return;
    e.preventDefault();
    const r = item.getBoundingClientRect();
    openLab(item.dataset.slug, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
  });

  // ── CAMERA CONTROLS ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const keys = new Set();
  const leaveMapFlight = () => {
    if (activeBenchId === "map") {
      activeBenchId = "";
      updateZoneButtons();
    }
  };

  let pointerMode = null;
  let lastX = 0;
  let lastY = 0;
  let dragMoved = 0;
  const activeTouches = new Map();
  let lastPinchDist = 0;
  let lastPinchAngle = 0;
  let lastMidX = 0;
  let lastMidY = 0;
  let pinchTwistAccum = 0;
  let pinchTwistUnlocked = false;
  const PINCH_TWIST_DEADZONE = 0.14; // ~8° deliberate twist before yaw unlocks (keeps pinch-zoom straight)

  function beginTwoFingerGesture() {
    pointerMode = "pinch";
    const [a, b] = [...activeTouches.values()];
    lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
    lastPinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
    lastMidX = (a.x + b.x) * 0.5;
    lastMidY = (a.y + b.y) * 0.5;
    pinchTwistAccum = 0;
    pinchTwistUnlocked = false;
    dragMoved = 99;
  }

  function clampCamera() {
    if (!layout) return;
    const b = layout.bounds;
    camState.goalTarget.x = Math.max(b.minX + 1.5, Math.min(b.maxX - 1.5, camState.goalTarget.x));
    camState.goalTarget.z = Math.max(b.minZ + 1.5, Math.min(b.maxZ - 1.5, camState.goalTarget.z));
    camState.goalPitch = Math.max(0.32, Math.min(1.15, camState.goalPitch));
    camState.goalZoom = Math.max(0.55, Math.min(Math.max(4.2, boxNamesZoom()), camState.goalZoom));
  }

  function panByPixels(dx, dy) {
    const worldPerPx = frustumH / (Math.max(1, viewH) * camState.zoom);
    const sinY = Math.sin(camState.yaw);
    const cosY = Math.cos(camState.yaw);
    const pitchBoost = 1 / Math.max(0.35, Math.sin(camState.pitch));
    camState.goalTarget.x += (-dx * cosY - dy * sinY * pitchBoost) * worldPerPx;
    camState.goalTarget.z += (dx * sinY - dy * cosY * pitchBoost) * worldPerPx;
    activeBenchId = "";
    markDirty();
    updateZoneButtons();
    clampCamera();
  }

  function pickAtClient(cx, cy) {
    const r = canvasRect;
    if (!r.width || !r.height) return null;
    ndc.x = ((cx - r.left) / r.width) * 2 - 1;
    ndc.y = -((cy - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    return hits.length ? hits[0].object.userData.slug : null;
  }

  // Throttle hover raycasting to once per rAF
  let hoverPending = false;
  let hoverClientX = 0;
  let hoverClientY = 0;

  canvasRef.addEventListener("contextmenu", (e) => e.preventDefault());

  canvasRef.addEventListener("pointerdown", (e) => {
    canvasRef.setPointerCapture(e.pointerId);
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    markDirty();

    if (activeTouches.size === 2) {
      beginTwoFingerGesture();
      return;
    }

    pointerMode = e.button === 2 || e.shiftKey || e.altKey ? "orbit" : "pan";
    lastX = e.clientX;
    lastY = e.clientY;
    dragMoved = 0;
    canvasRef.style.cursor = "grabbing";
  });

  canvasRef.addEventListener("pointermove", (e) => {
    if (activeTouches.has(e.pointerId)) {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointerMode === "pinch" && activeTouches.size === 2) {
      const [a, b] = [...activeTouches.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;

      // Anchor point under both fingers (midpoint pan + pinch zoom)
      panByPixels(midX - lastMidX, midY - lastMidY);
      if (lastPinchDist > 0) camState.goalZoom *= d / Math.max(10, lastPinchDist);

      // Two-finger twist rotates the room WITH your fingers (+dAng matches screen CW -> room CW)
      if (d > 24) {
        let dAng = ang - lastPinchAngle;
        if (dAng > Math.PI) dAng -= Math.PI * 2;
        if (dAng < -Math.PI) dAng += Math.PI * 2;
        if (!pinchTwistUnlocked) {
          pinchTwistAccum += dAng;
          if (Math.abs(pinchTwistAccum) > PINCH_TWIST_DEADZONE) {
            pinchTwistUnlocked = true;
            // Apply only the overshoot past the deadzone for a seamless start
            const excess = pinchTwistAccum - Math.sign(pinchTwistAccum) * PINCH_TWIST_DEADZONE;
            camState.goalYaw += excess;
          }
        } else {
          camState.goalYaw += dAng;
        }
        lastPinchAngle = ang;
      }

      lastPinchDist = d;
      lastMidX = midX;
      lastMidY = midY;
      clampCamera();
      markDirty();
      updateZoneButtons();
      return;
    }

    if (pointerMode === "pan") {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragMoved += Math.hypot(dx, dy);
      if (dragMoved > 16) dismissHint();
      panByPixels(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;
      return;
    }

    if (pointerMode === "orbit") {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragMoved += Math.hypot(dx, dy);
      leaveMapFlight();
      camState.goalYaw -= dx * 0.0065;
      camState.goalPitch += dy * 0.0055;
      clampCamera();
      markDirty();
      lastX = e.clientX;
      lastY = e.clientY;
      return;
    }

    if (e.pointerType !== "touch") {
      hoverClientX = e.clientX;
      hoverClientY = e.clientY;
      hoverPending = true;
    }
  });

  function endPointer(e) {
    // Only pointerup (never pointercancel from OS edge-swipes/notifications!) can trigger navigation
    const wasTap = e.type === "pointerup" && pointerMode === "pan" && dragMoved < 10 && activeTouches.size <= 1;
    activeTouches.delete(e.pointerId);
    if (activeTouches.size === 0) {
      pointerMode = null;
      canvasRef.style.cursor = hoveredSlug ? "pointer" : "grab";
    } else if (activeTouches.size === 2) {
      // Re-anchor cleanly if a 3rd finger lifts back to 2
      beginTwoFingerGesture();
    } else if (pointerMode === "pinch" && activeTouches.size === 1) {
      // Smooth pinch-to-pan handoff when lifting one finger
      const [rem] = activeTouches.values();
      pointerMode = "pan";
      lastX = rem.x;
      lastY = rem.y;
      dragMoved = 99;
    }
    if (wasTap) {
      const slug = pickAtClient(e.clientX, e.clientY);
      if (slug === "room:map") openMap();
      else if (slug?.startsWith("room:")) switchRoom(slug.slice(5));
      else if (slug) {
        // a finger can't hover to read a name: while the names of the boxes don't show, a tap comes closer instead
        const st = e.pointerType === "touch" && stations.find((s) => s.slug === slug);
        const near = st?.isBox && camState.zoom < boxNamesZoom() * 0.97;
        const shelf = near && layout.shelves.find((s) => s.slots.some((q) => q.app.slug === slug));
        if (!shelf) openLab(slug, e.clientX, e.clientY);
        else if (!shelf.inFocus) flyToBench(shelf);
        else if (st.topic) flyToTopic(shelf, st.topic);
        else flyToStation(st);
      }
    }
  }
  canvasRef.addEventListener("pointerup", endPointer);
  canvasRef.addEventListener("pointercancel", endPointer);

  canvasRef.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      dismissHint();
      leaveMapFlight();
      if (activeTopic()) activeBenchId = ""; // the names of all the boxes again
      camState.goalZoom *= 1 - Math.sign(e.deltaY) * Math.min(0.15, Math.abs(e.deltaY) * 0.0014);
      clampCamera();
      markDirty();
      updateZoneButtons();
    },
    { passive: false },
  );

  // Esc closes what is on top: with the settings menu, room picker, or a dialog open it is theirs (seen here before they close)
  let escTaken = false;
  window.addEventListener("keydown", () => (escTaken = !!document.querySelector("dialog[open], .menu:not([hidden]), .room-menu:not([hidden])")), true);
  window.addEventListener("keydown", (e) => {
    if (document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (labMap?.isOpen() || activeBenchId === "map" || k === "m") {
      if (escTaken || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (k === "escape" && labMap?.isOpen() && labMap.clearPin?.()) return;
      if (k === "m" && !labMap?.isOpen() && activeBenchId !== "map") openMap();
      else if (["m", "escape", "r"].includes(k)) flyToOverview(false, true);
      return;
    }
    if (escTaken || e.ctrlKey || e.metaKey || e.altKey) return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      keys.add(k);
      markDirty();
    } else if (k === "escape") {
      flyBack();
    } else if (k === "r") {
      flyToOverview(false, true);
    } else if (k === "q") {
      leaveMapFlight();
      camState.goalYaw -= Math.PI / 4;
      markDirty();
    } else if (k === "e") {
      leaveMapFlight();
      camState.goalYaw += Math.PI / 4;
      markDirty();
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  document.getElementById("rotLeftBtn")?.addEventListener("click", () => {
    leaveMapFlight();
    camState.goalYaw -= Math.PI / 4;
    markDirty();
  });
  document.getElementById("rotRightBtn")?.addEventListener("click", () => {
    leaveMapFlight();
    camState.goalYaw += Math.PI / 4;
    markDirty();
  });

  onTheme((dark) => {
    labMap?.refresh();
    syncChromeToRoom();
    room3d?.applyTheme(dark);
    pixelPass.setTheme(dark);
    if (wordLab) wordmark.set(labTilePair(wordLab));
    markDirty();
  });
  onLang((newLang) => {
    room3d?.updateLanguage(newLang);
    renderRoomTabs();
    renderZoneBar();
    updateHudCount();
    if (query.trim() && !labMap?.isOpen()) renderSearchTray(apps.filter((a) => matchesQuery(a, query.trim().toLowerCase())));
    syncEntryLang(activeRoomEntry, newLang);
    labMap?.refresh();
    markDirty();
  });

  // ── MAIN RENDER LOOP (60fps active, 30fps idle diorama, 0 Hz when hidden/reduced-motion settled) ──
  const proj = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camFwd = new THREE.Vector3();
  const snappedTarget = new THREE.Vector3();

  const ACTIVE_FRAME_MS = 15.5; // Caps 120Hz/144Hz displays to 60fps during interaction
  const IDLE_FRAME_MS = 32.5;   // Drops to 30fps when camera & pointer are idle (~50% less GPU/battery)
  let lastRender = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let swappingAwait = false;
  let rafId = 0;
  // How long the frames of this device are, on average, and whether they are too long. Then the shadows, a third of the
  // drawing, follow what moves at a third of the pace; a fast device draws them every time.
  let lastBeat = 0,
    beat = 16,
    slow = false,
    shadowAge = 0;
  let restedSince = 0; // since when nobody touches the room

  function ensureLoop() {
    if (!rafId && !document.hidden && !contextLost) {
      lastTime = lastBeat = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }
  wakeLoop = ensureLoop;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      keys.clear();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      needsRender = true;
      ensureLoop();
    }
  });

  function tick(now) {
    rafId = 0;
    // nothing to draw under the map either: closing it wakes the loop (markDirty)
    if (document.hidden || contextLost || mapCovers) {
      lastTime = now;
      return;
    }

    const reduced = isReducedMotion();
    const camMoving =
      keys.size > 0 ||
      roomAnim.phase !== "idle" ||
      camState.target.distanceToSquared(camState.goalTarget) > 1e-6 ||
      Math.abs(camState.goalZoom - camState.zoom) > 1e-4 ||
      Math.abs(camState.goalYaw - camState.yaw) > 1e-4 ||
      Math.abs(camState.goalPitch - camState.pitch) > 1e-4 ||
      Math.abs(goalAtBoard() - camState.atBoard) > 1e-3 ||
      !!flight ||
      !!mapLeaving;
    const active = camMoving || needsRender || pointerMode !== null || hoverPending;

    // Under prefers-reduced-motion, stop rAF completely once settled (markDirty wakes it on interaction)
    if (reduced && !active) return;

    rafId = requestAnimationFrame(tick);

    beat += (Math.min(60, now - lastBeat) - beat) * 0.05;
    lastBeat = now;
    if (slow ? beat < 19 : beat > 24) slow = !slow;
    if (active) restedSince = now;
    else if (now - restedSince > 1500 && !labTransition.isActive()) warmMap();

    // Adaptive frame pacing: 60fps when interacting, 30fps while idling
    const minMs = active ? ACTIVE_FRAME_MS : IDLE_FRAME_MS;
    if (now - lastRender < minMs) return;
    lastRender = now;

    if (hoverPending) {
      hoverPending = false;
      setHovered(pickAtClient(hoverClientX, hoverClientY));
    }

    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;

    if (!reduced) elapsed += dt;

    if (keys.size) {
      const move = (dt * 9.5) / Math.max(0.5, camState.zoom);
      const sinY = Math.sin(camState.yaw);
      const cosY = Math.cos(camState.yaw);
      let mx = 0, mz = 0;
      if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
      if (keys.has("d") || keys.has("arrowright")) mx += 1;
      if (keys.has("w") || keys.has("arrowup")) mz -= 1;
      if (keys.has("s") || keys.has("arrowdown")) mz += 1;
      if (mx || mz) {
        camState.goalTarget.x += (mx * cosY + mz * sinY) * move;
        camState.goalTarget.z += (-mx * sinY + mz * cosY) * move;
        activeBenchId = "";
        updateZoneButtons();
        clampCamera();
      }
    }

    // a slow frame slows the flight down, instead of skipping a part of it
    if (!stepFlight(Math.min(dt, 1 / 30))) {
      const ease = Math.min(1, dt * 8.0);
      camState.target.lerp(camState.goalTarget, ease);
      camState.yaw += (camState.goalYaw - camState.yaw) * ease;
      camState.pitch += (camState.goalPitch - camState.pitch) * ease;
      camState.zoom += (camState.goalZoom - camState.zoom) * ease;
      camState.atBoard += (goalAtBoard() - camState.atBoard) * ease;
      if (Math.abs(goalAtBoard() - camState.atBoard) < 1e-3) camState.atBoard = goalAtBoard();
    }

    if (Math.abs(camera.zoom - camState.zoom) > 1e-5) {
      camera.zoom = camState.zoom;
      camera.updateProjectionMatrix();
    }

    pixelPass.setPixelSize(computePixelSize(camState.zoom));

    const horiz = Math.cos(camState.pitch) * CAM_RADIUS;
    camera.position.set(
      camState.target.x + Math.sin(camState.yaw) * horiz,
      camState.target.y + Math.sin(camState.pitch) * CAM_RADIUS,
      camState.target.z + Math.cos(camState.yaw) * horiz,
    );
    camera.lookAt(camState.target);
    camera.updateMatrixWorld();

    const zoomOrOrbitActive =
      roomAnim.phase !== "idle" ||
      Math.abs(camState.goalZoom - camState.zoom) > 0.003 ||
      Math.abs(camState.goalYaw - camState.yaw) > 0.002 ||
      Math.abs(camState.goalPitch - camState.pitch) > 0.002 ||
      pointerMode === "pinch" ||
      pointerMode === "orbit";
    const targetSnap = zoomOrOrbitActive ? 0 : 1;
    camState.snapWeight += (targetSnap - camState.snapWeight) * Math.min(1, dt * (zoomOrOrbitActive ? 18 : 7));

    camera.matrixWorld.extractBasis(camRight, camUp, camFwd);

    if (camState.snapWeight > 0.01) {
      const { width: pxW, height: pxH } = pixelPass.getResolution();
      const texelW = frustumW / (camera.zoom * Math.max(1, pxW));
      const texelH = frustumH / (camera.zoom * Math.max(1, pxH));
      const rx = camState.target.dot(camRight);
      const ry = camState.target.dot(camUp);
      const snapDx = (Math.round(rx / texelW) * texelW - rx) * camState.snapWeight;
      const snapDy = (Math.round(ry / texelH) * texelH - ry) * camState.snapWeight;

      snappedTarget.copy(camState.target).addScaledVector(camRight, snapDx).addScaledVector(camUp, snapDy);
      camera.position.addScaledVector(camRight, snapDx).addScaledVector(camUp, snapDy);
      camera.lookAt(snappedTarget);
      camera.updateMatrixWorld();
    }

    room3d?.setView(camState.yaw, camState.pitch);
    const zoomRatio = camState.zoom / Math.max(0.45, cachedOverviewZoom);
    const lampsMoving = room3d?.updateLamps(camera, zoomRatio, dt, reduced) || false;
    room3d?.update(elapsed, reduced);
    const hot = hoveredSlug || focusedSlug,
      lit = hoveredTopic || (hot && stations.find((s) => s.slug === hot)?.topic) || activeTopic();
    if (lit !== litTopic) {
      litTopic = lit;
      for (const st of stations) st.setKin?.(!!lit && st.topic === lit);
      for (const tp of topicPins) tp.el.classList.toggle("on", tp.topic.id === lit);
    }
    for (const st of stations) st.update(elapsed, dt, reduced);

    const completeRoomSwap = (nextId, cb) => {
      loadRoom(nextId, true);
      cb?.();
      roomAnim.phase = "in";
      roomAnim.t = 0;
      roomAnim.fresh = true;
      const enterDist = roomAnim.dir * 13.5;
      roomStage.position.set(camRight.x * enterDist, -0.9, camRight.z * enterDist);
      roomStage.rotation.y = roomAnim.dir * 0.08;
      roomStage.scale.setScalar(0.94);
      pixelPass.setRoomTransition(0.85, 0.5, roomAnim.bgFrom, roomAnim.bgTo, roomAnim.dir);
      markDirty();
    };

    // ── 3D DIORAMA SLIDE + DIRECTIONAL BAYER DITHER ROOM SWAP ──
    // the slide's clock: at most a 30 fps step, and none in the frame after the swap (building the next room makes
    // that frame long), so a slow frame slows the slide instead of skipping part of it and the dither stays visible
    const roomDt = roomAnim.fresh ? 0 : Math.min(dt, 1 / 30);
    roomAnim.fresh = false;
    if (roomAnim.phase === "out") {
      roomAnim.t += roomDt;
      const u = Math.min(1, roomAnim.t / ROOM_OUT_S);
      const easeIn = u * u * u;
      const slideDist = -roomAnim.dir * easeIn * 13.5;
      roomStage.position.set(camRight.x * slideDist, -easeIn * 0.95, camRight.z * slideDist);
      roomStage.rotation.y = -roomAnim.dir * easeIn * 0.08;
      roomStage.scale.setScalar(1 - easeIn * 0.06);
      // Directional Bayer wipe across the background (0 -> 0.5) + subtle dither dissolve as room exits
      pixelPass.setRoomTransition(easeIn * 0.85, u * 0.5, roomAnim.bgFrom, roomAnim.bgTo, roomAnim.dir);
      if (u >= 1 && !swappingAwait) {
        const nextId = roomAnim.nextRoomId;
        if (roomCache.has(nextId)) {
          const cb = roomAnim.afterSwap;
          roomAnim.afterSwap = null;
          completeRoomSwap(nextId, cb);
        } else {
          const seq = roomSwapSeq;
          swappingAwait = true;
          kitReadyPromise.then(() => {
            swappingAwait = false;
            if (seq !== roomSwapSeq) return;
            const latestId = roomAnim.nextRoomId || nextId;
            const cb = roomAnim.afterSwap;
            roomAnim.afterSwap = null;
            completeRoomSwap(latestId, cb);
          });
        }
      }
    } else if (roomAnim.phase === "in") {
      roomAnim.t += roomDt;
      const u = Math.min(1, roomAnim.t / ROOM_IN_S);
      const inv = 1 - u;
      const easeOut = 1 - inv * inv * inv;
      const slideDist = roomAnim.dir * (1 - easeOut) * 13.5;
      roomStage.position.set(camRight.x * slideDist, -(1 - easeOut) * 0.9, camRight.z * slideDist);
      roomStage.rotation.y = roomAnim.dir * (1 - easeOut) * 0.08;
      roomStage.scale.setScalar(0.94 + 0.06 * easeOut);
      // Finish directional Bayer background sweep (0.5 -> 1.0) + dither incoming room crisp into view
      pixelPass.setRoomTransition(Math.pow(1 - u, 2) * 0.85, 0.5 + u * 0.5, roomAnim.bgFrom, roomAnim.bgTo, roomAnim.dir);

      if (u >= 1) {
        roomStage.position.set(0, 0, 0);
        roomStage.rotation.set(0, 0, 0);
        roomStage.scale.setScalar(1);
        pixelPass.setRoomTransition(0, 0);
        roomAnim.phase = "idle";
        pinLayerRef?.classList.remove("swapping");
      }
    }

    if (mapLeaving) stepMapLeaving(Math.min(dt, 1 / 30));
    const shadows = forceShadows || !slow || roomAnim.phase !== "idle" || ++shadowAge > 2;
    forceShadows = false;
    if (shadows) shadowAge = 0;
    pixelPass.render(sceneRef, camera, shadows);
    needsRender = lampsMoving;
    if (mapLeaving?.t >= 1) endMapLeaving();
    else if (mapLeaving) document.body.classList.add("off-map"); // over the map, now that it is clear

    // ── SEMANTIC ZOOM LABEL VISIBILITY (dirty-checked: 0 DOM writes when camera is stationary!) ──
    const w = viewW;
    const h = viewH;
    const zoomedIn = camState.zoom >= cachedOverviewZoom * 1.38;
    const boxNames = camState.zoom >= boxNamesZoom() * 0.97;
    const hasSearch = query.trim().length > 0;
    const isSwapping = roomAnim.phase !== "idle";

    for (const bp of benchPins) {
      const ui = bp.ui;
      proj.copy(bp.anchor).project(camera);
      const inView =
        !isSwapping &&
        !zoomedIn &&
        !hasSearch &&
        proj.z > -1 &&
        proj.z < 1 &&
        proj.x > -1.06 &&
        proj.x < 1.06 &&
        proj.y > -1.06 &&
        proj.y < 1.06;
      if (!inView) {
        if (ui.visible) {
          bp.el.classList.add("hidden-lod");
          ui.visible = false;
        }
        continue;
      }
      let sx = Math.round((proj.x * 0.5 + 0.5) * w * 2) / 2;
      const sy = Math.round((-proj.y * 0.5 + 0.5) * h * 2) / 2;
      const z = String(Math.max(1, Math.round((1 - proj.z) * 10)));
      if (!ui.visible) {
        bp.el.classList.remove("hidden-lod");
        ui.visible = true;
      }
      if (!ui.w) {
        measurePin(bp.el, ui);
        ui.halfW = ui.w * 0.5 + 10;
        ui.sx = NaN;
      }
      // Keep edge-adjacent pins (the back-wall door sign, the map on a phone) cleanly inside the viewport
      if ((bp.bench.id === "door" || bp.bench.id === "map") && ui.halfW) {
        sx = Math.max(ui.halfW, Math.min(w - ui.halfW, sx));
      }
      if (sx !== ui.sx || sy !== ui.sy) {
        bp.el.style.transform = pinTransform(ui, sx, sy, 0.5, 0.5);
        ui.sx = sx;
        ui.sy = sy;
      }
      if (z !== ui.z) {
        bp.el.style.zIndex = z;
        ui.z = z;
      }
    }

    // ── the subjects of the shelf ── beside it where there is room, else under their boxes while these have no names
    for (const shelf of layout?.shelves || []) {
      proj.set(shelf.x, shelf.topY / 2, shelf.z).project(camera);
      shelf.inFocus = !isSwapping && zoomedIn && !hasSearch && Math.abs(proj.x) < 0.5 && Math.abs(proj.y) < 0.55;
    }
    let besideShelf = null,
      besideFits = false,
      edgeL = 0,
      edgeR = 0;
    for (const tp of topicPins) {
      const { ui, shelf, topic } = tp;
      if (shelf !== besideShelf) {
        besideShelf = shelf;
        edgeL = Infinity;
        edgeR = -Infinity;
        for (const dx of [-1, 1])
          for (const dz of [-1, 1]) {
            proj.set(shelf.x + dx * (shelf.width / 2 + 0.1), shelf.topY / 2, shelf.z + (dz * shelf.depth) / 2).project(camera);
            const px = (proj.x * 0.5 + 0.5) * w;
            edgeL = Math.min(edgeL, px);
            edgeR = Math.max(edgeR, px);
          }
        besideFits = edgeL >= TOPIC_W - 8 && w - edgeR >= TOPIC_W - 8;
      }
      if (!shelf.inFocus || (!besideFits && boxNames)) {
        if (hoveredTopic === topic.id) hoveredTopic = null;
        if (ui.visible) {
          tp.el.classList.add("hidden-lod");
          ui.visible = false;
        }
        continue;
      }
      if (!ui.visible) {
        tp.el.classList.remove("hidden-lod");
        ui.visible = true;
      }
      if (!ui.w) {
        measurePin(tp.el, ui);
        ui.sx = NaN;
      }
      if (besideFits) proj.set(shelf.x + topic.side * (shelf.width / 2), topic.sideY, shelf.z + shelf.depth / 2).project(camera);
      else proj.set(topic.x, topic.y + 0.04, shelf.z + shelf.depth / 2).project(camera);
      const sx = besideFits ? (topic.side < 0 ? edgeL - 10 : edgeR + 10) : (proj.x * 0.5 + 0.5) * w,
        sy = (-proj.y * 0.5 + 0.5) * h,
        ax = besideFits ? (topic.side < 0 ? 1 : 0) : 0.5;
      if (Math.abs(sx - ui.sx) + Math.abs(sy - ui.sy) > 0.4 || ax !== ui.ax || Number.isNaN(ui.sx)) {
        tp.el.style.transform = pinTransform(ui, sx, sy, ax, besideFits ? 0.5 : 0.18);
        ui.sx = sx;
        ui.sy = sy;
        ui.ax = ax;
      }
    }
    const onlyTopic = activeTopic();

    for (const st of stations) {
      const ui = st.ui;
      const isHot = st.slug === hoveredSlug || st.slug === focusedSlug;
      const shouldShow = (st.isBox ? boxNames && (!onlyTopic || st.topic === onlyTopic) : zoomedIn) || isHot || st.isMatch;

      if (!shouldShow) {
        if (ui.visible) {
          st.pinEl.classList.add("hidden-lod");
          ui.visible = false;
        }
        continue;
      }

      proj.copy(st.anchor).project(camera);
      const inView =
        proj.z > -1 &&
        proj.z < 1 &&
        proj.x > -1.08 &&
        proj.x < 1.08 &&
        proj.y > -1.08 &&
        proj.y < 1.08;
      if (!inView) {
        if (ui.visible) {
          st.pinEl.classList.add("hidden-lod");
          ui.visible = false;
        }
        continue;
      }
      const sx = Math.round((proj.x * 0.5 + 0.5) * w * 2) / 2;
      const sy = Math.round((-proj.y * 0.5 + 0.5) * h * 2) / 2;
      const z = isHot ? "35" : String(Math.round((1 - proj.z) * 20));
      if (!ui.visible) {
        st.pinEl.classList.remove("hidden-lod");
        ui.visible = true;
      }
      const look = `${isHot}|${st.isMatch}`;
      if (!ui.w || look !== ui.look) {
        ui.look = look;
        measurePin(st.pinEl, ui);
        ui.sx = NaN;
      }
      if (sx !== ui.sx || sy !== ui.sy) {
        st.pinEl.style.transform = pinTransform(ui, sx, sy, 0.5, 0.18);
        ui.sx = sx;
        ui.sy = sy;
      }
      if (z !== ui.z) {
        st.pinEl.style.zIndex = z;
        ui.z = z;
      }
    }
  }

  ensureLoop();
}

// ── WIRE GLOBAL CROSS-ROOM SEARCH ──
const searchInput = document.getElementById("searchInput");
const searchClear = document.getElementById("searchClear");

function clearQuery() {
  query = "";
  searchInput.value = "";
  searchClear.hidden = true;
}

searchInput.addEventListener("input", () => {
  query = searchInput.value;
  searchClear.hidden = !query;
  applySearch(true);
});
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const q = query.trim().toLowerCase();
    const matched = apps.filter((a) => matchesQuery(a, q));
    if (matched.length === 1) {
      openLab(matched[0].slug, ...(labMap?.isOpen() ? labMap.where(matched[0].slug) : []));
    } else if (matched.length > 1) {
      applySearch(true);
    }
  } else if (e.key === "Escape") {
    e.stopPropagation();
    clearQuery();
    searchInput.blur();
    applySearch(true);
  }
});
searchClear.addEventListener("click", () => {
  clearQuery();
  searchInput.focus();
  applySearch(true);
});

fetch("apps.json")
  .then((r) => r.json())
  .then(async (data) => {
    apps = data.apps || [];
    plan = createLabPlan(apps);
    const initialRoomId = resolveInitialRoomId(apps);
    const initialRoom = plan.rooms.find((r) => r.id === initialRoomId);
    if (initialRoom?.theme && initialRoom.theme !== "physics") {
      await preloadDecorTheme(initialRoom.theme).catch(() => {});
    }
    try {
      bootScene(apps, initialRoomId);
    } catch (err) {
      // never leave the opening veil over a page that failed to start
      labTransition.resetImmediate();
      throw err;
    }
  })
  .catch(() => labTransition.resetImmediate());
