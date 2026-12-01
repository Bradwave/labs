// Labs · home/xr.js
// WebXR (immersive-ar passthrough & immersive-vr) tabletop diorama mode for the Labs landing page:
// - Floating Neo-Brutalist 3D canvas panel (DESIGN.md §17) with room switcher, apparatus launcher & utilities
// - 3D hover tooltip plaque above pointed apparatuses
// - One- and two-hand/controller grab, rotate & scale for both the diorama and the floating panel
// - Controller raycast + haptic feedback & hand-tracking fingertip poke / pinch selection.

import { GrabController, pinchUpdate } from "./grab.js?v=0.6.0";

const XR_DEFAULT_SCALE = 0.085;
const XR_MIN_SCALE = 0.035;
const XR_MAX_SCALE = 0.85;
const RAY_LEN = 3.2;

const PANEL_W_M = 0.56;
const PANEL_H_M = 0.45;
const PW = 960;
const PH = Math.round((PW * PANEL_H_M) / PANEL_W_M);

const TIP_W_M = 0.38;
const TIP_H_M = 0.13;
const TW = 640;
const TH = Math.round((TW * TIP_H_M) / TIP_W_M);

const GP = { TRIG: 0, GRIP: 1 };

function truncate(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
  return s + "…";
}

export function createXRController(opts) {
  const {
    renderer,
    scene,
    xrCamera,
    xrDiorama,
    getRooms,
    getActiveRoomId,
    getStations,
    getHitTargets,
    getLayout,
    switchRoom,
    setHovered,
    openApp,
    t,
    getLang,
    isDark,
    setTheme,
    toast,
    arBtn,
    vrBtn,
    xrFallbackBtn,
  } = opts;

  let xrSession = null;
  let xrMode = null; // "immersive-ar" | "immersive-vr" | null
  let placed = false;
  let openingSlug = null;
  const xrOk = { "immersive-ar": false, "immersive-vr": false };

  xrDiorama.userData.grab = { scalable: true, min: XR_MIN_SCALE, max: XR_MAX_SCALE };

  // ── VR STUDIO FLOOR GRID (hidden in AR passthrough and desktop) ──
  const floorGrid = new THREE.GridHelper(16, 32, 0x3a4f63, 0x1e2c3a);
  floorGrid.position.y = 0.002;
  floorGrid.visible = false;
  scene.add(floorGrid);

  // ── DIORAMA GRAB HANDLE (yellow bar at front edge of the miniature lab) ──
  const dioramaBarGroup = new THREE.Group();
  const dioramaBarMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const dioramaBarMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 0.36), dioramaBarMat);
  const dioramaBarOut = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(3.42, 0.38, 0.38)),
    new THREE.LineBasicMaterial({ color: 0x14202b }),
  );
  dioramaBarMesh.add(dioramaBarOut);
  dioramaBarGroup.add(dioramaBarMesh);
  dioramaBarGroup.visible = false;
  xrDiorama.add(dioramaBarGroup);

  function positionDioramaBar() {
    const lay = getLayout();
    const depth = lay ? lay.roomDepth : 13.8;
    dioramaBarGroup.position.set(0, -0.18, depth / 2 + 0.65);
  }
  positionDioramaBar();

  // ── FLOATING 3D CANVAS PANEL (DESIGN.md §17) ──
  const panel = new THREE.Group();
  panel.visible = false;
  panel.userData.grab = { scalable: true, min: 0.55, max: 1.8 };
  scene.add(panel);

  const pCanvas = document.createElement("canvas");
  pCanvas.width = PW;
  pCanvas.height = PH;
  const pCtx = pCanvas.getContext("2d");
  const pTex = new THREE.CanvasTexture(pCanvas);
  pTex.encoding = THREE.sRGBEncoding;

  const pMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PANEL_W_M, PANEL_H_M),
    new THREE.MeshBasicMaterial({ map: pTex }),
  );
  panel.add(pMesh);

  // Hard offset Neo-Brutalist shadow plane behind the panel
  const pShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(PANEL_W_M, PANEL_H_M),
    new THREE.MeshBasicMaterial({ color: 0x0b1218 }),
  );
  pShadow.position.set(0.009, -0.009, -0.004);
  panel.add(pShadow);

  // Yellow grab bar below the panel
  const panelBarMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const panelBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.022), panelBarMat);
  panelBar.position.set(0, -PANEL_H_M / 2 - 0.028, 0.004);
  panelBar.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.182, 0.024, 0.024)),
      new THREE.LineBasicMaterial({ color: 0x14202b }),
    ),
  );
  panel.add(panelBar);

  let panelItems = [];
  let pHoverId = null;
  let hoveredStationSlug = null;
  let pSig = "";

  function panelPalette() {
    const dark = isDark();
    return dark
      ? {
          surface: "#1b2731",
          bg: "#0f171f",
          ink: "#e8eef3",
          muted: "#9fb0bf",
          accent: "#ff7a5c",
          onaccent: "#111a22",
          tile2: "#e9b92a",
          tile2Ink: "#14202b",
          border: "#e8eef3",
          shadow: "#070d14",
        }
      : {
          surface: "#f7f9fb",
          bg: "#c9d3dd",
          ink: "#14202b",
          muted: "#4f5f6e",
          accent: "#e8553d",
          onaccent: "#ffffff",
          tile2: "#ffd23f",
          tile2Ink: "#14202b",
          border: "#14202b",
          shadow: "#14202b",
        };
  }

  function drawPanel(force = false) {
    if (!panel.visible) return;
    const rooms = getRooms();
    const activeRoomId = getActiveRoomId();
    const stations = getStations();
    const lang = getLang();
    const dark = isDark();
    const sig = `${activeRoomId}|${lang}|${dark}|${pHoverId || ""}|${hoveredStationSlug || ""}|${stations.map((s) => s.slug).join(",")}`;
    if (!force && sig === pSig) return;
    pSig = sig;

    const C = panelPalette();
    const ctx = pCtx;
    panelItems = [];

    // Background & outer 4px ink frame
    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, PW, PH);
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, PW - 6, PH - 6);

    // Header bar (y: 0..76)
    ctx.fillStyle = C.ink;
    ctx.fillRect(3, 3, PW - 6, 70);
    ctx.fillStyle = C.surface;
    ctx.font = "700 28px 'Space Mono', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("matephis labs", 26, 39);

    // XR badge pill in header
    ctx.fillStyle = C.tile2;
    ctx.fillRect(268, 20, 56, 36);
    ctx.fillStyle = C.tile2Ink;
    ctx.font = "700 22px 'Space Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(xrMode === "immersive-ar" ? "AR" : "VR", 296, 39);

    // Active room label on right of header
    const curIdx = Math.max(0, rooms.findIndex((r) => r.id === activeRoomId));
    const curRoom = rooms[curIdx] || rooms[0];
    const roomTitle = curRoom?.title?.[lang] || curRoom?.title?.en || "";
    ctx.fillStyle = C.surface;
    ctx.font = "700 22px 'Space Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(truncate(ctx, `${String(curIdx + 1).padStart(2, "0")} · ${roomTitle}`, 580), PW - 24, 39);

    // Helper for Neo-Brutalist buttons
    function drawBtn(id, x, y, w, h, optsBtn) {
      const { label, sub, active, primary, pip, xrBadge, action } = optsBtn;
      const hot = pHoverId === id || (optsBtn.slug && hoveredStationSlug === optsBtn.slug);
      panelItems.push({ id, x, y, w, h, action, slug: optsBtn.slug || null });

      // Hard offset shadow
      ctx.fillStyle = C.shadow;
      ctx.fillRect(x + 4, y + 4, w, h);

      let fill = C.bg;
      let fg = C.ink;
      if (primary) {
        fill = C.accent;
        fg = C.onaccent;
      } else if (hot) {
        fill = C.tile2;
        fg = C.tile2Ink;
      } else if (active) {
        fill = C.ink;
        fg = C.surface;
      }

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = C.border;
      ctx.lineWidth = hot ? 4 : 3;
      ctx.strokeRect(x, y, w, h);

      ctx.textBaseline = "middle";
      if (pip) {
        ctx.fillStyle = hot ? C.surface : pip;
        ctx.fillRect(x + 14, y + h / 2 - 11, 22, 22);
        ctx.strokeStyle = C.border;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 14, y + h / 2 - 11, 22, 22);

        const rightPad = xrBadge ? 84 : 42;
        ctx.fillStyle = fg;
        ctx.font = "700 22px 'Space Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(truncate(ctx, label, w - 48 - rightPad), x + 48, y + h / 2 + 1);

        if (xrBadge) {
          ctx.fillStyle = hot ? C.ink : C.tile2;
          ctx.fillRect(x + w - 74, y + h / 2 - 13, 38, 26);
          ctx.fillStyle = hot ? C.surface : C.tile2Ink;
          ctx.font = "700 16px 'Space Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillText("XR", x + w - 55, y + h / 2 + 1);
        }

        ctx.fillStyle = fg;
        ctx.font = "700 22px 'Space Mono', monospace";
        ctx.textAlign = "right";
        ctx.fillText("↗", x + w - 14, y + h / 2 + 1);
      } else if (sub) {
        ctx.fillStyle = active ? C.tile2 : C.ink;
        ctx.fillRect(x + 10, y + h / 2 - 14, 38, 28);
        ctx.fillStyle = active ? C.tile2Ink : C.surface;
        ctx.font = "700 18px 'Space Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(sub, x + 29, y + h / 2 + 1);

        ctx.fillStyle = fg;
        ctx.font = "700 19px 'Space Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(truncate(ctx, label, w - 64), x + 56, y + h / 2 + 1);
      } else {
        ctx.fillStyle = fg;
        ctx.font = "700 21px 'Space Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(truncate(ctx, label, w - 16), x + w / 2, y + h / 2 + 1);
      }
    }

    // ── ROW 1: ROOM TABS (y: 94..164) ──
    const padX = 24;
    const gap = 14;
    const rCount = rooms.length;
    const rW = (PW - padX * 2 - gap * (rCount - 1)) / rCount;
    rooms.forEach((r, idx) => {
      const rx = padX + idx * (rW + gap);
      const rLabel = (r.title?.[lang] || r.title?.en || r.id).split(/[,&]/)[0].trim();
      drawBtn(`room:${r.id}`, rx, 94, rW, 68, {
        sub: String(idx + 1).padStart(2, "0"),
        label: rLabel,
        active: r.id === activeRoomId,
        action: () => switchRoom(r.id),
      });
    });

    // ── SECTION LABEL ──
    ctx.fillStyle = C.muted;
    ctx.font = "700 18px 'Space Mono', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(t("xrAppsPrompt"), padX, 192);

    // ── ROW 2: APPARATUSES GRID (2 cols × up to 4 rows, y: 214..634) ──
    const cols = 2;
    const rows = Math.max(2, Math.ceil(stations.length / cols));
    const gridTop = 214;
    const gridH = 420;
    const cellGap = 14;
    const cellW = (PW - padX * 2 - cellGap) / cols;
    const cellH = Math.min(92, (gridH - cellGap * (rows - 1)) / rows);

    stations.forEach((st, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = padX + col * (cellW + cellGap);
      const cy = gridTop + row * (cellH + cellGap);
      drawBtn(`app:${st.slug}`, cx, cy, cellW, cellH, {
        label: st.app.name,
        pip: st.brandHex,
        xrBadge: st.app.kind === "xr",
        slug: st.slug,
        action: () => triggerOpen(st.slug),
      });
    });

    // ── ROW 3: BOTTOM UTILITIES (y: 664..740) ──
    const utilY = PH - 96;
    const utilH = 70;
    const utilBtns = [
      { id: "rotL", label: "⟲ 45°", w: 128, action: () => rotateDiorama(-Math.PI / 4) },
      { id: "rotR", label: "⟳ 45°", w: 128, action: () => rotateDiorama(Math.PI / 4) },
      { id: "recenter", label: t("xrRecenter"), w: 210, action: () => placeFromHead() },
      { id: "theme", label: dark ? t("xrLight") : t("xrDark"), w: 194, action: () => toggleTheme() },
      { id: "exit", label: t("xrExit"), w: 196, primary: true, action: () => exitXR() },
    ];
    let ux = padX;
    for (const ub of utilBtns) {
      drawBtn(ub.id, ux, utilY, ub.w, utilH, ub);
      ux += ub.w + 14;
    }

    pTex.needsUpdate = true;
  }

  // ── 3D HOVER TOOLTIP PLAQUE (floats above pointed apparatus on diorama) ──
  const tooltip = new THREE.Group();
  tooltip.visible = false;
  scene.add(tooltip);

  const tipCanvas = document.createElement("canvas");
  tipCanvas.width = TW;
  tipCanvas.height = TH;
  const tipCtx = tipCanvas.getContext("2d");
  const tipTex = new THREE.CanvasTexture(tipCanvas);
  tipTex.encoding = THREE.sRGBEncoding;

  const tipMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(TIP_W_M, TIP_H_M),
    new THREE.MeshBasicMaterial({ map: tipTex }),
  );
  tooltip.add(tipMesh);

  const tipShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(TIP_W_M, TIP_H_M),
    new THREE.MeshBasicMaterial({ color: 0x0b1218 }),
  );
  tipShadow.position.set(0.006, -0.006, -0.003);
  tooltip.add(tipShadow);

  let tipSig = "";
  function drawTooltip(st) {
    if (!st) {
      tooltip.visible = false;
      return;
    }
    tooltip.visible = true;
    const lang = getLang();
    const dark = isDark();
    const sig = `${st.slug}|${lang}|${dark}`;
    if (sig === tipSig) return;
    tipSig = sig;

    const C = panelPalette();
    const ctx = tipCtx;
    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, TW, TH);
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, TW - 6, TH - 6);

    // Color pip
    ctx.fillStyle = st.brandHex || C.accent;
    ctx.fillRect(22, 26, 36, 36);
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 26, 36, 36);

    // App title
    ctx.fillStyle = C.ink;
    ctx.font = "700 32px 'Space Mono', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(truncate(ctx, st.app.name, TW - 140), 74, 46);

    // Open arrow
    ctx.fillStyle = C.accent;
    ctx.font = "700 30px 'Space Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("↗", TW - 24, 46);

    // Description line
    const desc = st.app.description?.[lang] || st.app.description?.en || "";
    ctx.fillStyle = C.muted;
    ctx.font = "400 22px 'Space Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(truncate(ctx, desc, TW - 48), 24, 118);

    // Subtle action hint
    ctx.fillStyle = C.ink;
    ctx.font = "700 20px 'Space Mono', monospace";
    ctx.fillText(t("xrOpenHint"), 24, 168);

    tipTex.needsUpdate = true;
  }

  // ── PANEL & SCENE RAYCAST HELPERS ──
  const _rc = new THREE.Raycaster();
  const _pl = new THREE.Vector3();
  const _wpos = new THREE.Vector3();
  const _barLoc = new THREE.Vector3();
  const _headPos = new THREE.Vector3();
  const _headQuat = new THREE.Quaternion();
  const _tipWorld = new THREE.Vector3();

  function rayPanel(o, d) {
    if (!panel.visible) return null;
    _rc.set(o, d);
    _rc.far = RAY_LEN;
    const hits = _rc.intersectObject(pMesh, false);
    const h = hits[0];
    return h && h.uv ? { u: h.uv.x, v: h.uv.y, d: h.distance, point: h.point } : null;
  }

  function rayApparatus(o, d) {
    const targets = getHitTargets();
    if (!targets || !targets.length) return null;
    _rc.set(o, d);
    _rc.far = RAY_LEN;
    const hits = _rc.intersectObjects(targets, false);
    if (!hits.length) return null;
    const h = hits[0];
    return { slug: h.object.userData.slug, d: h.distance, point: h.point };
  }

  function tipPanel(p) {
    if (!panel.visible) return null;
    _pl.copy(p);
    pMesh.worldToLocal(_pl);
    if (Math.abs(_pl.x) > PANEL_W_M / 2 || Math.abs(_pl.y) > PANEL_H_M / 2) return null;
    return { u: _pl.x / PANEL_W_M + 0.5, v: _pl.y / PANEL_H_M + 0.5, z: _pl.z };
  }

  function itemAt(u, v) {
    const px = u * PW;
    const py = (1 - v) * PH;
    for (const it of panelItems) {
      if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) return it;
    }
    return null;
  }

  function nearPanelBar(worldPos) {
    if (!panel.visible) return false;
    _barLoc.copy(worldPos);
    panelBar.worldToLocal(_barLoc);
    return Math.abs(_barLoc.x) < 0.14 && Math.abs(_barLoc.y) < 0.055 && Math.abs(_barLoc.z) < 0.065;
  }

  function nearDioramaBar(worldPos) {
    if (!dioramaBarGroup.visible) return false;
    _barLoc.copy(worldPos);
    dioramaBarMesh.worldToLocal(_barLoc);
    // Bar is 3.4 × 0.36 × 0.36 in diorama-local units
    return Math.abs(_barLoc.x) < 2.2 && Math.abs(_barLoc.y) < 1.1 && Math.abs(_barLoc.z) < 1.1;
  }

  function nearestStationToPoint(worldPos) {
    const stations = getStations();
    const reach = Math.max(0.055, 0.85 * xrDiorama.scale.x);
    let best = null;
    let bestD = reach;
    for (const st of stations) {
      st.hitBox.getWorldPosition(_wpos);
      const d = _wpos.distanceTo(worldPos);
      if (d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return best;
  }

  // ── WEBXR CONTROLLERS & HANDS ──
  const ctrls = [renderer.xr.getController(0), renderer.xr.getController(1)];
  const grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];
  const hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];

  const SRC = [0, 1].map((i) => ({
    i,
    kind: null,
    gp: null,
    handed: null,
    active: false,
    pos: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    rayO: new THREE.Vector3(),
    rayD: new THREE.Vector3(),
    pinch: false,
    down: false,
    prevDown: false,
    eng: null,
    tipZ: 1,
  }));

  const rayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -RAY_LEN),
  ]);
  const rays = [0, 1].map(
    () =>
      new THREE.Line(
        rayGeo,
        new THREE.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.72 }),
      ),
  );
  const cursors = [0, 1].map(() => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.008, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd23f }),
    );
    m.visible = false;
    scene.add(m);
    return m;
  });

  [0, 1].forEach((i) => {
    scene.add(ctrls[i], grips[i], hands[i]);
    ctrls[i].add(rays[i]);
    rays[i].visible = false;
    ctrls[i].addEventListener("connected", (e) => {
      const s = SRC[i];
      s.kind = e.data && e.data.hand ? "hand" : "controller";
      s.gp = (e.data && e.data.gamepad) || null;
      s.handed = (e.data && e.data.handedness) || null;
    });
    ctrls[i].addEventListener("disconnected", () => {
      const s = SRC[i];
      s.kind = null;
      s.gp = null;
      s.eng = null;
      s.active = false;
      rays[i].visible = false;
      cursors[i].visible = false;
    });
  });

  const jointGeo = new THREE.SphereGeometry(1, 8, 6);
  const jointMat = new THREE.MeshBasicMaterial({ color: 0xf7f9fb });

  function readSource(s) {
    s.active = false;
    s.prevDown = s.down;
    s.down = false;
    if (s.kind === "hand") {
      const J = hands[s.i].joints || {};
      const th = J["thumb-tip"];
      const ix = J["index-finger-tip"];
      if (!th || !ix || !th.visible || !ix.visible) return;
      for (const k in J) {
        const jt = J[k];
        if (!jt.userData.vis) {
          const m = new THREE.Mesh(jointGeo, jointMat);
          jt.add(m);
          jt.userData.vis = m;
        }
        jt.userData.vis.scale.setScalar(jt.jointRadius || 0.008);
      }
      s.pinch = pinchUpdate(s.pinch, th.position.distanceTo(ix.position));
      s.tip.copy(ix.position);
      s.pos.copy(th.position).add(ix.position).multiplyScalar(0.5);
      const wrist = J["wrist"];
      if (wrist && wrist.visible) s.quat.copy(wrist.quaternion);
      s.down = s.pinch;
      s.active = true;
    } else if (s.kind === "controller" && s.gp) {
      const b = s.gp.buttons || [];
      const trig = !!(b[GP.TRIG] && b[GP.TRIG].pressed);
      const grip = !!(b[GP.GRIP] && b[GP.GRIP].pressed);
      grips[s.i].getWorldPosition(s.pos);
      grips[s.i].getWorldQuaternion(s.quat);
      ctrls[s.i].getWorldPosition(s.rayO);
      s.rayD.set(0, 0, -1).transformDirection(ctrls[s.i].matrixWorld);
      s.tip.copy(s.rayO).addScaledVector(s.rayD, 0.03);
      s.down = trig || grip;
      s.active = grips[s.i].visible !== false;
    }
  }

  function buzz(s, strength, ms) {
    const gp = s.gp;
    if (!gp || s.kind !== "controller") return;
    try {
      const a = gp.hapticActuators && gp.hapticActuators[0];
      if (a && a.pulse) a.pulse(strength, ms);
    } catch {
      /* haptics not supported */
    }
  }

  const dioramaGrab = new GrabController(THREE, {});
  const panelGrab = new GrabController(THREE, {});

  // ── ACTIONS ──
  function rotateDiorama(deltaYaw) {
    xrDiorama.rotation.y += deltaYaw;
  }

  function toggleTheme() {
    setTheme(isDark() ? "light" : "dark");
    pSig = "";
    tipSig = "";
    syncSceneBackground();
  }

  async function triggerOpen(slug) {
    if (!slug || openingSlug) return;
    openingSlug = slug;
    if (xrSession) {
      try {
        await xrSession.end();
      } catch {
        /* ignore */
      }
    }
    openApp(slug);
  }

  function exitXR() {
    if (xrSession) xrSession.end();
  }

  function placeFromHead() {
    const xc = renderer.xr.isPresenting ? renderer.xr.getCamera(xrCamera) : xrCamera;
    xc.getWorldPosition(_headPos);
    xc.getWorldQuaternion(_headQuat);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(_headQuat);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    const yaw = Math.atan2(-fwd.x, -fwd.z);
    const headY = Math.max(1.05, _headPos.y);

    // Place the miniature 3D laboratory diorama comfortably on a virtual tabletop in front of the user
    xrDiorama.scale.setScalar(XR_DEFAULT_SCALE);
    xrDiorama.rotation.set(0, yaw, 0);
    xrDiorama.position.copy(_headPos).addScaledVector(fwd, 1.05);
    xrDiorama.position.y = Math.max(0.68, headY - 0.56);

    // Place the floating control panel slightly to the left/front at arm's reach
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    panel.scale.setScalar(1);
    panel.rotation.set(-0.34, yaw + 0.34, 0);
    panel.position.copy(_headPos).addScaledVector(fwd, 0.64).addScaledVector(right, -0.44);
    panel.position.y = Math.max(0.75, headY - 0.24);

    placed = true;
    pSig = "";
  }

  function syncSceneBackground() {
    if (xrMode === "immersive-ar") {
      scene.background = null;
      renderer.setClearAlpha(0);
      floorGrid.visible = false;
    } else if (xrMode === "immersive-vr") {
      scene.background = new THREE.Color(isDark() ? 0x0f171f : 0x1b2731);
      renderer.setClearAlpha(1);
      floorGrid.visible = true;
    } else {
      renderer.setClearAlpha(1);
      floorGrid.visible = false;
    }
  }

  // ── PER-FRAME XR UPDATE ──
  function update(now, dt) {
    if (!placed) placeFromHead();
    SRC.forEach(readSource);

    let nextPanelHover = null;
    let nextStationSlug = null;
    let nearDiorama = false;
    let nearPanel = false;

    for (const s of SRC) {
      rays[s.i].visible = s.active && s.kind === "controller";
      cursors[s.i].visible = false;
      if (!s.active) {
        s.eng = null;
        continue;
      }

      // Gentle thumbstick rotation & scaling of the diorama (controllers only)
      if (s.kind === "controller" && s.gp && s.gp.axes && s.gp.axes.length >= 4 && !s.eng) {
        const ax = s.gp.axes[2] || 0;
        const ay = s.gp.axes[3] || 0;
        if (Math.abs(ax) > 0.35) xrDiorama.rotation.y -= ax * dt * 1.45;
        if (Math.abs(ay) > 0.35) {
          const nextS = Math.max(XR_MIN_SCALE, Math.min(XR_MAX_SCALE, xrDiorama.scale.x * (1 - ay * dt * 0.7)));
          xrDiorama.scale.setScalar(nextS);
        }
      }

      let panelHit = null;
      let appHit = null;

      if (s.kind === "controller") {
        const ph = rayPanel(s.rayO, s.rayD);
        const ah = rayApparatus(s.rayO, s.rayD);
        if (ph && (!ah || ph.d <= ah.d)) {
          panelHit = ph;
          rays[s.i].scale.z = ph.d / RAY_LEN;
          cursors[s.i].position.copy(ph.point);
          cursors[s.i].visible = true;
        } else if (ah) {
          appHit = ah;
          rays[s.i].scale.z = ah.d / RAY_LEN;
          cursors[s.i].position.copy(ah.point);
          cursors[s.i].visible = true;
        } else {
          rays[s.i].scale.z = 1;
        }
      } else if (s.kind === "hand" && !s.pinch) {
        const ph = tipPanel(s.tip);
        if (ph && ph.z > -0.025 && ph.z < 0.085) panelHit = ph;
        else {
          const stNear = nearestStationToPoint(s.tip);
          if (stNear) appHit = { slug: stNear.slug };
        }
      }

      const it = panelHit ? itemAt(panelHit.u, panelHit.v) : null;
      if (it) {
        nextPanelHover = it.id;
        if (it.slug) nextStationSlug = it.slug;
      } else if (appHit) {
        nextStationSlug = appHit.slug;
      }

      const rising = s.down && !s.prevDown;

      // Controller trigger on panel button or apparatus
      if (s.kind === "controller" && rising) {
        if (it) {
          it.action();
          buzz(s, 0.4, 30);
          s.eng = "ui";
        } else if (appHit && !nearDioramaBar(s.pos) && !nearPanelBar(s.pos)) {
          buzz(s, 0.55, 45);
          s.eng = "ui";
          triggerOpen(appHit.slug);
        }
      }

      // Hand fingertip poke on panel button
      if (s.kind === "hand") {
        const z = panelHit ? panelHit.z : 1;
        if (it && s.tipZ > 0.025 && z <= 0.015) it.action();
        s.tipZ = panelHit ? z : 1;
      }

      // Grabbing panel bar, panel title bar, diorama bar, or pinching an apparatus with hand
      if (rising && !s.eng) {
        if (nearPanelBar(s.pos) || (panelHit && !it && (1 - panelHit.v) * PH < 76)) {
          s.eng = "panel";
          buzz(s, 0.45, 35);
        } else if (nearDioramaBar(s.pos)) {
          s.eng = "diorama";
          buzz(s, 0.5, 35);
        } else if (s.kind === "hand") {
          const stNear = nearestStationToPoint(s.pos);
          if (stNear) {
            s.eng = "ui";
            triggerOpen(stNear.slug);
          }
        }
        // Second hand pinching/gripping anywhere scales what the first hand holds
        if (!s.eng) {
          const other = SRC.find((o) => o !== s && (o.eng === "diorama" || o.eng === "panel"));
          if (other) s.eng = other.eng;
        }
      }

      if (!s.down) s.eng = null;
      if (s.eng === "diorama" || (!s.eng && nearDioramaBar(s.pos))) nearDiorama = true;
      if (s.eng === "panel" || (!s.eng && nearPanelBar(s.pos))) nearPanel = true;
    }

    // Update hover states & 3D tooltip plaque
    pHoverId = nextPanelHover;
    hoveredStationSlug = nextStationSlug;
    setHovered(hoveredStationSlug);

    const hoveredSt = hoveredStationSlug ? getStations().find((s) => s.slug === hoveredStationSlug) : null;
    drawTooltip(hoveredSt);
    if (hoveredSt && tooltip.visible) {
      hoveredSt.group.getWorldPosition(_tipWorld);
      const liftY = Math.max(0.14, 1.95 * xrDiorama.scale.x);
      tooltip.position.set(_tipWorld.x, _tipWorld.y + liftY, _tipWorld.z);
      const xc = renderer.xr.getCamera(xrCamera);
      xc.getWorldPosition(_headPos);
      tooltip.lookAt(_headPos);
    }

    // Update grab controllers
    dioramaGrab.update(
      SRC.map((s) => ({
        id: "d" + s.i,
        active: s.active,
        pinching: s.eng === "diorama",
        pos: s.pos.clone(),
        quat: s.quat.clone(),
      })),
      dt,
      () => xrDiorama,
    );
    dioramaBarMesh.scale.setScalar(nearDiorama ? 1.16 : 1);

    panelGrab.update(
      SRC.map((s) => ({
        id: "p" + s.i,
        active: s.active,
        pinching: s.eng === "panel",
        pos: s.pos.clone(),
        quat: s.quat.clone(),
      })),
      dt,
      () => panel,
    );
    panelBar.scale.setScalar(nearPanel ? 1.2 : 1);

    drawPanel(false);
  }

  // ── WEBXR SESSION LIFECYCLE & 2D BUTTONS ──
  function syncButtons() {
    const anySupported = xrOk["immersive-ar"] || xrOk["immersive-vr"];
    if (arBtn) {
      arBtn.hidden = !xrOk["immersive-ar"];
      arBtn.disabled = !!xrSession && xrMode !== "immersive-ar";
      arBtn.textContent = xrMode === "immersive-ar" ? t("xrLeaveShort") : "AR";
    }
    if (vrBtn) {
      vrBtn.hidden = !xrOk["immersive-vr"];
      vrBtn.disabled = !!xrSession && xrMode !== "immersive-vr";
      vrBtn.textContent = xrMode === "immersive-vr" ? t("xrLeaveShort") : "VR";
    }
    if (xrFallbackBtn) {
      xrFallbackBtn.hidden = anySupported;
    }
  }

  async function detectXR() {
    if (navigator.xr && navigator.xr.isSessionSupported) {
      for (const m of ["immersive-ar", "immersive-vr"]) {
        try {
          xrOk[m] = await navigator.xr.isSessionSupported(m);
        } catch {
          xrOk[m] = false;
        }
      }
    }
    syncButtons();
  }

  async function startXR(mode) {
    if (xrSession) {
      xrSession.end();
      return;
    }
    try {
      renderer.xr.setReferenceSpaceType("local-floor");
      const sess = await navigator.xr.requestSession(mode, {
        optionalFeatures: ["local-floor", "hand-tracking"],
      });
      xrSession = sess;
      xrMode = mode;
      placed = false;
      openingSlug = null;

      sess.addEventListener("end", () => {
        xrSession = null;
        xrMode = null;
        placed = false;
        SRC.forEach((s) => (s.eng = null));
        rays.forEach((r) => (r.visible = false));
        cursors.forEach((c) => (c.visible = false));
        panel.visible = false;
        tooltip.visible = false;
        dioramaBarGroup.visible = false;
        floorGrid.visible = false;

        // Reset diorama transform cleanly back to desktop isometric coordinates
        xrDiorama.position.set(0, 0, 0);
        xrDiorama.rotation.set(0, 0, 0);
        xrDiorama.scale.setScalar(1);

        document.body.classList.remove("inxr");
        syncSceneBackground();
        syncButtons();
        opts.onExitXR?.();
      });

      await renderer.xr.setSession(sess);
      document.body.classList.add("inxr");
      panel.visible = true;
      dioramaBarGroup.visible = true;
      positionDioramaBar();
      syncSceneBackground();
      pSig = "";
      tipSig = "";
      drawPanel(true);
      syncButtons();
    } catch (err) {
      xrSession = null;
      xrMode = null;
      syncButtons();
      toast(t("xrFail", { msg: err?.message || "WebXR" }), 3400);
    }
  }

  arBtn?.addEventListener("click", () => startXR("immersive-ar"));
  vrBtn?.addEventListener("click", () => startXR("immersive-vr"));
  xrFallbackBtn?.addEventListener("click", () => {
    toast(t("xrUnavailable"), 3400);
  });

  detectXR();

  return {
    isPresenting: () => renderer.xr.isPresenting,
    getMode: () => xrMode,
    syncSceneBackground,
    invalidatePanel() {
      pSig = "";
      tipSig = "";
      syncButtons();
    },
    onRoomChanged() {
      positionDioramaBar();
      pSig = "";
      tipSig = "";
    },
    update,
  };
}
