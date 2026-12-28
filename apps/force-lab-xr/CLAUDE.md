# Force Lab XR

Prototype WebXR lab (Quest Browser and desktop) about **force → acceleration → velocity**: throw a ball and steer it through gates
with force zones and a rubber band. Read `docs/PLAN.md` first (decisions taken with the user, tracks, controls, what is next), then
`../../docs/DESIGN.md` (binding: principles, and where everything is; §17 in the headset) and `../../docs/DEFAULTS.md` (the rest, unless there is a reason). Conventions follow `../surface-lab-xr` and `../orbit-lab-xr`: static site, no build, Three.js **r128**
(`js/three.min.js`, global `THREE`), no remote resources (headsets are offline), ask before installing anything, code comments in Italian,
UI strings in Italian **and** English (`js/strings.js`; track names in `js/tracks.js`). Always say what is **unverified on the Quest**.

Unlike the older XR labs, the 2D page uses the shared kit (`../kit/kit.css`, `../kit/kit.js` via `js/main.js`): header, info, settings, language, theme, PWA.

| File | Role |
|---|---|
| `js/physics.js` | **pure**: forces (uniform zones in N, rubber band that only pulls with rest length + dead zone `slack`, default `BAND.slack`, set by `opt.slack`; weight), fixed step `DT = 1/240` (semi-implicit Euler), ring crossing, target, prediction, split of a, force snapping. |
| `js/tracks.js` | **pure**: the 8 tracks + sandbox (data in stage coordinates, metres), `validate`, `Run` state machine (ready · held · flying · free · done · failed · lost), kicks (`blast`, budget `maxBlasts`), medals, `simulateSolution`, guide path. |
| `js/input.js` | **pure**: `ThrowEstimator` (least squares over a window before release), `Button` (tap / hold with progress), `Stick`, `palmNormal`/`palmUp`, `fist`, `openHand`, `BlastGesture`, `DoubleTap`. |
| `js/xrpanel.js` | **pure layout + canvas drawing**: options and HUD (the page's canvases), palm card, zone menu; hit-test, ray, fingertip `Poke`. In the headset only the zone menu is still shown (the palm card, the gallery card and the options panel are not). |
| `js/pointer.js` | copied unchanged from `surface-lab-xr` (pointer tracker with pre-pinch latch). |
| `../kit/xr/` | shared XR code (DESIGN.md §17): grab of the stage and of the window (no allocation per frame), hand joints as one `InstancedMesh` per hand, renderer flags and foveation, and the kit window (`window.js`), described in `app.js`: in the headset it replaces the HUD, the options panel and the controller gallery. Header: wordmark, `t` and gates (blasts left); tabs Track (the HUD: name, idea, what to do now; in the sandbox gravity and mass; v a F in their colours), Tracks (◀ ▶ name, idea, tools, best, Play; the chosen track turns in 3D above the window), Options (arrows as colour swatches, slow motion, predicted path), More (each force, split a, trail, snap, band dead zone, track size, reset track); Retry (accent), Zone + and Clear zones on every tab; footer: mass and g, medals and best. Every press goes through `doAction` with the kit sound (`runWinItem`). The window starts left of the start pad, facing the player; grab its header or the bar beneath to move it, a second hand scales it. The zone menu stays its own small panel; the old palm card is replaced by the kit palm menu (`kit/xr/menu.js`, with Exit and Labs). Language is not in the window (like the other XR labs). |
| `js/app.js` | THREE scene, zones (`ZoneView`), ball/arrows/trail/band/prediction, XR input (`xrInput`), desktop input, sessions, loop. Test hook `window.__app`. |
| `js/main.js`, `js/strings.js` | kit setup and strings. |
| `sw.js`, `manifest.webmanifest`, icons | generated: `node tools/sync-kit.mjs force-lab-xr`, `node tools/logos.mjs force-lab-xr` (from `logo.svg`). |

Frames: `scene` > `stage` (grabbable: move, rotate, two-hand scale; comfort only) > track, ball, zones, arrows, HUD. **Physics runs in stage
coordinates**: hand positions are converted with `stage.worldToLocal`, so moving or scaling the stage never changes the difficulty (and gravity
turns with the stage). The user stands at the origin facing −z; the start pad is at about (0, 1.2, −0.45).

**Keep it light for students** (v0.2): a new option goes behind "More options" (`buildOptions`, `s.more`) unless every student needs it on every track;
page buttons that cannot be used on the current track are hidden, not disabled; the HUD is the one place for "what to do now" (`msg`) and the
hint under the scene says one thing at a time (`syncHint`). View and keyboard controls live in the info dialog.

Tests: `node tests/physics.test.mjs`, `tracks.test.mjs` (every track's reference `solution` must earn gold), `input.test.mjs`, `panel.test.mjs`
(buttons ≥ 4 cm, no overlaps). When you add a track, give it a `solution`; when you add a panel item, handle its id in `doAction`.
Headless XR checks used so far: in the page, set `__app.SRC[i]` (`kind`, `gp` with `buttons`/`axes`), write `__app.grips[i].matrix` /
`__app.ctrls[i].matrix` (XR controller groups ignore `.position`) and `visible = true`, fake `__app.hands[i].joints`, then call `__app.xrInput(now, dt)` and `__app.physics(dt)`.

Controls (agreed with the user, see the plan): grip = grab/throw ball, move zones and handles, stage knob (Options → Track size scales around the start pad, `scaleAboutStart`); trigger = rubber band (or click a
panel, or drag a handle on the ray), double tap = kick along the ray; A/X tap = new zone, hold = zone menu; B/Y tap = retry (or back to the Track tab from Tracks), hold = the palm menu (`kit/xr/menu.js`) above the controller, B/Y again closes it; stick up = the window's Tracks tab (left/right, trigger away from the window plays,
down goes back to Track). Hands: pinch or fist near the ball = grab; pinch or fist on the knob = move/turn the track (second hand pinching = resize); pinch a handle = drag; pinch with the ray on a panel = click; pinch elsewhere = band;
fist then snapped open = kick along the palm; left palm up towards the eyes 0.3 s = the kit palm menu: Tracks (opens the window's Tracks tab), Reset (retry, no undo), Window (show or hide it; the ✕ right of its grab bar hides it too), Recentre (stage home and the window in front), Labs (the list of XR labs: a tile ends the session and opens that lab, which offers Enter AR/VR) and Exit (held); index fingertip pokes buttons. Button indices (`GP` in `app.js`) and the palm sign are **unverified on the Quest**:
open `?monitor=1`.

## Exceptions

- The numbers are on the left of the stage, not on the right (DESIGN.md §4): the gates of most tracks rise towards the right, and the card would cover them. It is a drawing (`#hudcv`), the same as in the headset, not the legend of the kit. Known to `tools/browser-test.mjs`.
- In the headset (DESIGN.md §17) **A/X** adds a zone, or opens the zone menu when held, and the **stick** opens the tracks (up), goes through them (left, right) and closes them (down). There is no single main parameter, and Tracks is the main action of the palm menu. Decided in `docs/PLAN.md`.
