# Changelog

## 0.4.0 · 2026-12-10

- `kit/xr/`, the shared XR code (DESIGN.md §17), opt-in for XR labs: `grab.js` (the grab controller every XR lab copied, now without allocations per frame; same behaviour, checked frame by frame against the old copy), `hands.js` (hand joints as one `InstancedMesh` per hand: 1 draw call instead of 25), `renderer.js` (renderer flags and fixed foveation). `sync-kit` precaches `kit/xr/` for labs with `"kind": "xr"`. Tests in `tests/kit-xr.test.mjs`.
- Attractor Lab XR is the first lab on `kit/xr/` (its own `grab.js` copy is gone; grab sources no longer allocated every frame).

## 0.3.1 · 2026-12-09

- More room between sections: a group title (`h3.grp`) has 28 px above it and 10 px below (was 18 and 8), and More keeps the same 28 px break. A title close to the top (2 px) only at the very top of a pane or card: a box further down that starts with a title (a section shown for one method) keeps the break, so Series and Sequence no longer patch it. The labs that are not on the kit yet (Attractor, Detach, Orbit, Crackler) use the same spacing in their own styles.
- Sliders: the default arrow stands on the groove pointing down at it, in front of the ruler (it was under the ruler, behind the ticks), and sinks into the groove wherever the cap would touch it. The value sticker slides inwards at either end, its point still on the cap, so it never pokes out of the slider and no sideways scrollbar appears.
- Attractor Lab XR: the 3D maps are a row of tiles (colour and number, the one being edited filled with ink, a dashed + adds one), the map's rotations, weight and mirror fold under More, Delete sits next to the map's title; joined stage and phone compositions; AR and VR show only where the browser offers them, otherwise one "Open on a headset" button shows the page's QR code; Play, Step and Clear lead the toolbar as in Pendulum (Play the accent button), AR, VR or the QR button at its end. In the headset the panel is the tabbed window tried in the mockups: wordmark and live dimension, icon tabs Maps / Build / View (the open one folded and joined to the page, as in 2D), Play / Step / Clear on every tab with Play the one accent button, map tiles, a status footer and an ink grab bar; its kit sliders have a raised cap standing 1.2 cm off the panel (it presses down when held) and a floating value sticker; every press on the panel sounds as in 2D (tap, on / off, a page turn for tabs) with a matching controller pulse.

## 0.3.0 · 2026-12-09

- Release: `demo.html` shows every 0.3 piece (joined stage, quick chips, slider defaults, preset stamp, phone compositions, and an Effects tab to try each toast kind, each sound and the entrance); `template/` starts new labs on the joined stage with phone compositions and slider defaults; `tools/build-single-file.mjs` inlines `phone.css` and `phone.js` when a lab links them; DESIGN.md reorganised (Feel, Sounds and haptics, the settings menu's rows, the component table brought up to date) and MIGRATION.md has the steps for adopting 0.3.
- The entrance waits only on pages with a kit layout (a header followed by `.layout`), so a page that borrows `kit.css` without `initKit()` (the landing page) shows at once; it waits for the kit's own fonts by name.
- Pendulum: the names on the canvas arrows (T push, spring→A, ∥ rope, F centrifugal, ball→rope…) follow the language.

- `kit/phone.js` and `kit/phone.css`, opt-in: phone portrait compositions Watch, Work and Edit (DESIGN.md §4). `initCompositions({ rest, split, monitor })` after `initKit()` (`split`: one stage share for every tab, so the panel keeps its height when switching tabs); the toolbar becomes the dock, tabs open the panel and the open tab closes it, the full-screen button ⤢/⤡ at the end of the tab row (or a text field) moves to Edit with the stage as a live monitor, Back steps down, a first visit shows the panel once. Every rule needs `html.kit-comp`, so labs that do not opt in are unchanged. Both files are precached by `sync-kit`.
- Joined stage in `kit.css`: `.stage.card.joined` holds toolbar, canvas and chips in one card, divided by lines. With compositions, phones in portrait hide the app bar: the gear ends the tab row, the menu shows the wordmark and an About item (`kit.js`), and the play controls sit under the canvas.
- Narrow screens (≤ 540 px): every tab keeps its label and drops its icon, so the tab row keeps its shape; if the labels do not fit, `.tabs.tight` brings back icons with only the open tab labelled.
- Chips (`.lg`): off is a dashed edge and a faint swatch, no longer a faded chip, so off reads differently from unavailable (`[disabled]`, faded).
- Slide rows (`.slide`, `slide(el)` in `kit.js`): one row of chips that slides, with a fade at the edge that has more; used by the quick toggles (Pendulum, Impulse) and the presets, which are now chips like `.lg`.
- Scrollbars in the kit's style for every lab (from Impulse Lab): accent thumb framed in ink; slide rows have none and slide with the mouse wheel too.
- Short landscape: the info and settings copy goes into the toolbar when a lab has no tab row; on narrow screens only buttons with an icon drop their label.
- Touch: no tap highlight (`-webkit-tap-highlight-color: transparent`); tabs, chips, segments, menu items, More and switches get a pressed shade on touch screens, and `:focus-visible` keeps the keyboard ring.
- Phones in portrait: the settings sheet has a scrim behind it; in Watch the closed tabs form a row of their own, with no line under them.
- Sounds (`sound(name)`, `soundOn()`, `setSound()` in `kit.js`), chiptune rather than chime: a noise clack for presses, square-wave blips on/off for switches and chips, open/close for the phone panel, `done` for labs; a Sounds row in the settings menu, one setting for every lab, on by default at a measured quiet level (peaks 22 to 27 dB under full scale, about 20 dB under music; no volume slider, the device's volume is the volume); on iOS they follow the silent switch.
- Haptics on phones (`haptic(name)`, `hapticOn()`, `setHaptic()`, `canHaptic()`): a short buzz for switches, chips, segments, dropdown picks, slider ticks (at most one per 40 ms) and slider ends; `navigator.vibrate` on Android, a hidden native switch on iPhones (iOS 18+). A Vibration row in the settings menu, on by default, shown only where the device can buzz.
- Unavailable here (`.tg.na`, `.lg.na`): faded but still switchable, instead of a hint saying where it applies. The phone monitor shows the shrink icon instead of a text label.
- Fun, in the neo-brutalist spirit: toasts are crooked yellow stickers that pop in; switch knobs snap past and back; segments and presets press in; a chip that is on stands up with a hard shadow; stickers have shaped contours (the toast is an equipment label whose ink block says the kind of message: `i`, `✓`, or hazard stripes for a warning; the canvas hint a note with a folded corner). No hover-only effects. Nothing moves with reduced motion.
- Sounds also for dropdowns (a clack to open, a pick to choose) and sliders (a tick per twentieth of the range, pitched by the value, a clunk at the ends); `sound(name, arg)`.
- Display face: Unbounded Black (bundled, OFL) for group titles (14 px), dialog headings and stickers (`--font-display`, `.kit-display`); Space Mono stays the font of everything else.
- `toast(msg, ms, kind)`: kind `info` (default, `i`), `ok` (`✓`), `warn` (`!`, a limit or a refusal) or `error` (hazard stripes, something failed); `ms` may also be `{ ms, kind, title }`, and a title (a preset's name) goes on its own line in the display face with the text below in Space Mono. Old calls keep working.
- One press for everything raised (`.btn`, `.icon-btn`, dropdowns, the phone's full-screen button): it sinks by the depth of its own shadow (`--lift`), so the small 2 px buttons no longer jump 3 px, and a dropdown's chevron sinks with it. The ⚙ no longer stays pressed while its menu is open.
- `--stage-pad`: the side inset of a stage's rows (10 px, 6 px on phones and short landscape); the toolbar uses it, and a lab's own row under the stage (a chip row) should too, so the first chip lines up with the first button. Pendulum and Impulse do.
- The way back to all the labs: an icon by Info in the header on wide screens (`.kit-home`, a link to `landing` in the same tab), an "All labs" item in the settings menu wherever that icon is not on screen (phones, short landscape).
- Toasts land where the eye is: on a wide screen at the top of the stage's canvas, over an element with `{ at: el }` (the panel, for something done there), or at the top of the window with `{ at: "page" }` (installed, updated, QR). Phone compositions keep the top of the screen.
- The canvas hint falls away when the lab adds `.away` (once its gesture has been used). Pendulum: after the first throw; the Ball frame has no hint, its toast says it.
- Sliders show an open hand (`grab`), a closed one while held (`grabbing`).
- The open tab no longer sinks 2 px below the others (its `min-height` kept it from growing into the panel's edge): it is 2 px taller, top in line, and its top corner is folded down, a dog-ear like the hint's, marking the page you are on. Not in the phone's Watch, where no tab is open.
- An entrance instead of pop-in: until the lab is ready (fonts loaded, and two frames after `initKit()` so the lab's own start-up has run) the header and the blocks of `.layout` wait unseen; then `html.kit-ready` / `html.kit-enter` bring them in one after the other (header, stage, panel, 75 ms apart; on phones with compositions, where the panel has no box, its tab row and pane), rising 18 px onto their places with a slight overshoot. Only opacity and `translate` move, so layout and the lab's measurements are final while they wait. If the script fails they show after 3 s anyway; with reduced motion they only fade.
- Closed tabs are the pages behind: their words fade to 55 % and the border stays ink, instead of the whole tab at 85 % opacity, so the open one stands out.
- Paper sounds for tabs: `page` (a rustle rising through three noise grains) when a tab opens or switches, `pageShut` (falling, then a soft pat) when the phone's open tab is tapped to close the panel; the full-screen button and Back keep `open`/`close`. Noise grains may sweep their band (`f2`), and these two keep their highs (low-pass at 9 kHz). Levelled to the other sounds by measurement.
- Sliders: a 10 px groove framed in ink and filled with the accent up to the value, a fat 16 × 28 cap with a grip line, a ruler of 20 ticks (a long one every quarter) on the exact positions of the cap, an arrow at the default (`data-default`, or `markDefaults()` once the lab has set its starting values) that sinks away while the cap stands on it and pops back when it leaves, and, while it is dragged (finger, pen or mouse), the value as a sticker above the cap while the label's value steps back. In dark the cap's shadow is the panel's colour, a gap cut out of the groove (a light shadow glowed, a dark one looked black). `sliders(root)` wires sliders added later; values set in code move the fill too.
- Presets: the one in use wears a spiky stamp with a tick (`.presets .btn.stamped`, set by the lab) until a setting changes.
- Setup panel components in `kit.css`: `.presets`, `.changed > .chg`, `.more` (DESIGN.md §6, shown in `demo.html`).
- Pilot: Pendulum Lab, whose Setup now has presets (Simple, Damped, Resonance, Kapitza, Two pendulums), the essentials, changed chips and More, whose stage is joined, whose phone dock cycles the four speeds with one button and whose Graphs page shows the graph first (a header row, the colours and the count of the chosen quantities, folds the chooser on every screen size), whose presets play a short fanfare, whose Lab/Ball switch keeps its words on phones, whose Show switches fade when they do not apply to the view (no more "Lab view" hints), whose Setup hides a switch's settings while it is off and drops the notes the presets and the canvas hint already say, whose frames inside the cards are 1.5 px and whose quick chips fade at the edge that has more.

## 0.2.0 · 2026-11-18

- `kit/qr.js`: QR codes with no dependencies (byte mode UTF-8, level M or L, versions 1–13, automatic mask), `qrMatrix(text)` and `qrSVG(text, opts)`. Checked against the Reed–Solomon example of the standard and decoded with a real reader for every version range and mask. New tool `tools/qr.mjs <url> [out.svg]` for worksheets.
- `showQR(url = location.href)` in `kit.js`: a dialog with the QR code of the page, black on white in both themes and large enough to project; icon `qr`, strings `kit.qr`, `kit.qrNote`, `kit.qrFail`. Apps add `{ icon: "qr", label: "kit.qr", onClick: () => showQR() }` next to their share item (Collision Lab and `demo.html` do). `qr.js` is loaded on first use and precached by `sync-kit` for offline use; in a single-file build it is not available and the item shows a toast.

## Unreleased · 2026-11-09

- One repository for all the labs (`Bradwave/labs`): the kit lives at `kit/` and every lab loads it from `../kit/` instead of holding a copy; `sync-kit` now writes only the manifest and the service worker (whose precache list and cache name include the shared kit files), plus a frozen copy for labs that pin one (`kitCopy`).
- New tools: `test-all` (kit and lab tests, conformance check; used by CI), `screenshot` (headless Chrome over the DevTools protocol), `readme` (gallery from apps.json).
- `apps.json`: test command per lab. Info dialog's "More labs" link points to the labs home page (`../`).
- GitHub Actions: test, then deploy to Pages.

## 0.1.0 · 2026-11-07 (draft)

Impulse Lab (2026-11-09): icons pencil, drop, ball, impact, image.

Pilot on Pendulum Lab (2026-11-08): new icons (copy, waves, up, launch, axes, target, layers, help), 18 px icons in segmented controls, tabs and chips, steppers keep the decimals the user typed; proposed palettes approved.

First version, extracted from Crackler, Pendulum Lab, Quadrature and Motus 1D Lab.

- DESIGN.md: identity, tokens (shared physics colours), layout and breakpoints, header with info and settings, components, language, theme, math notation, plots, diagrams, animation, accessibility, storage, PWA, repository, XR apps, prototyping workflow, release checklist.
- kit.css: base, physics tokens, header and app bar, layout, buttons, segmented, styled select (with `appearance: base-select` where supported), switch, checkbox and radio, slider, number input with stepper, chips, tabs, menu, dialog, table, toast; phone portrait, short landscape, narrow and touch rules.
- kit.js: `initKit`, Italian/English strings and `t()`, theme auto/light/dark, settings menu (bottom sheet on phones), info dialog, slider guard for touch, `parseNum`/`fmtNum`/`fmtSci`/`niceTicks`, number steppers, toast, `store` with the slug prefix, `readColors`, service worker registration and install prompt, inline SVG icons.
- mathtext.js from Crackler.
- Space Mono bundled.
- Tools: check-app, check-palettes, sync-kit, new-app, make-icons, build-single-file.
- apps.json with the 14 labs; proposed palettes for the 7 clashing apps.
- template/ and template/single-file.html; demo.html.
