# The kit

The code every lab shares, and how to use it. The rules it serves are in [`docs/DESIGN.md`](../docs/DESIGN.md) (binding) and [`docs/DEFAULTS.md`](../docs/DEFAULTS.md); the section numbers are common to all these files. XR: [`xr/README.md`](xr/README.md). Hand tracking: [`hand/README.md`](hand/README.md).

## 1. Sharing and changing it

- **One shared kit.** Every lab loads the kit from `../kit/` (stylesheet `../kit/kit.css`, module `../../kit/kit.js` from `js/`). A kit change reaches every lab at once, so it is checked by CI (tests, `check-app`) before deploying, and seen on `demo.html` first. Each lab's service worker precaches the kit files it uses, so labs keep working offline.
- **Escape hatch: a frozen kit.** A lab that must not follow kit changes (half-migrated, or no longer maintained) may hold a copy in `<lab>/kit/`, declared in `apps.json` as `"kitCopy": "<version>"` and written by `tools/sync-kit.mjs`. Normally no lab uses it.
- **A standalone lab.** To give one lab away as a single file (for a computer without internet, or a prototype), `tools/build-single-file.mjs` inlines the kit; the kit stays in the repository otherwise.
- **The kit stays separable.** `kit/` never imports or reads anything outside its folder, and labs use it only through `kit.css` and `kit.js`: splitting it into its own repository later stays a matter of hours.
- **Changing the standard while prototyping.** A new need is solved inside the app first, with an `x-` prefix on new classes (`.x-stepper`) and a comment `/* x: proposal for the kit */`. When the app moves to Claude Code, each `x-` piece is either promoted (moved into `kit/`, documented here, version bumped, CHANGELOG line) or renamed as app-specific. The checker warns about leftover `x-` classes.
- **Versioning.** `VERSION` follows semver: patch = fixes, minor = new components or rules that existing apps already satisfy, major = a rule that existing apps must change for. Every change gets a line in `CHANGELOG.md`.

## 4. The stage and the layout

- **Joined stage**: `<section class="stage card joined">`. The view is the card: no frame inside the frame. A lab shows two cards: the experiment and the panel. Inside a card, frames are 1.5 px with no shadow (graphs, header rows); 2 px and a shadow are for cards and buttons.
- **The stage (kit 1.1)**: each side of the view has one job. The lab writes plain blocks in its HTML and `kit/stage.js` lays them out when `initKit()` runs; elements and ids stay the lab's.

  | Side | Question | What the lab writes | Never |
  |---|---|---|---|
  | bottom, the **console** | what happens now? | `.toolbar`: one `.primary` button, then step, Reset, the speed (`.seg[data-menu]`: one key that goes through the speeds), a choice that is not a speed (`.seg[data-menu="list"]`: a list). `.timeline`: the slider and its `<b>`. `.viewctl` in the canvas: fit, follow | switches, tools, + and − (class `zoom`: hidden; the wheel, a pinch and the keys do it) |
  | left, the **other views** and the **palette** | where do I look from, what does my hand do? | `.seg[data-views]` in the toolbar; `.tools` in the canvas: draw, select, erase, move, then undo and redo | commands that run the experiment |
  | right, the **legend** | what am I looking at? | `.readout` (`<span>` name, `<b>` value) and `.quick`: switches (`.lg`) only, each with a swatch in the colour of the thing (`--c`) | commands, setup |
  | panel | how is it set up? | everything else | |

  - **One raised button.** `.primary` is the only thing on the view with a hard shadow (`--cast`: white on a view that is always dark). Everything else in the console is one flat strip, in groups; `data-group` (`rec run set speed time look xr`) puts a button in another group, `data-away` hides one that something else stands for. Buttons are icons; `.says` keeps the word of an action no icon can say (Launch, Next zero).
  - **The legend** shows the numbers and the switches that are on; the others are behind "3 more". `data-num="v"` on a switch puts the number called v on its line; `data-for="id"` makes an entry stand for a switch or a choice in the panel (`data-on="value"`); `data-legend` brings in any other block; `data-raw` keeps the lab's own markup, `data-free` leaves the readout where it is. Width: `--legend-w`. A number beside the slider is not repeated.
  - **Folding.** One press on the numbers or on the folded corner folds all that lies on the view, and one opens it. Remembered per lab. A low view on a phone starts folded. The console never folds.
  - **Pictures of the other views**: `stageViews({ draw, playing, inks })` prints them as a dither in the lab's colours, ten times a second while the lab runs (settings menu: **Animated previews**). Draw them on `paper()` or with `drawSmall()`, never on the canvas of the page: reading it back stops the page. A picture has no words. Aim for 3 ms or less each. Views that look alike, or that cannot be drawn small, stay a list of names.
  - **Room.** `stageRoom()` and `onStageRoom(fn)` give the height the console covers, also in CSS as `--up`. Axes, scale bars and anything to press must stay above it: class `above` on `.canvas-wrap` ends the canvas there, or the lab fits its drawing in what is left. Register `onStageRoom` after the lab can draw.
  - **Messages** (the hint, toasts) have one place, over the console. During a drag only what the pointer comes close to fades.
- **Wide stage (kit 1.1)**: » at the end of the tab row, or **L**, folds the panel into its strip of tab icons and gives the stage the window; a tab brings the panel back on its page, the open tab folds it. Remembered per lab. The key L is the kit's in every lab. A canvas must follow a resize (`ResizeObserver`) and keep the middle of its view in the middle.
- **Phone compositions (kit 0.3, opt-in, piloted on Pendulum Lab)**: link `../kit/phone.css` and call `initCompositions({ rest, split })` from `../kit/phone.js`. In phone portrait there is no app bar (the gear ends the tab row, after ⤢; the menu carries the wordmark and About), the play controls sit right under the experiment inside the stage card, and the screen takes one of three compositions: **Watch** (stage only), **Work** (stage and the open panel, one split for every tab, so switching tabs never changes the panel's height), **Edit** (the panel, with the stage as a 96 px live monitor). A tab opens the panel and tapping the open tab again closes it (no mark: the chevron only means "expand here", as on More and on a graph header); the full-screen button ⤢ at the end of the tab row moves to Edit and, as ⤡, back (tapping the monitor also comes back); a text field moves to Edit; Back steps down. Scrolling never changes the composition. In Watch the tabs close into a row of their own; the settings sheet sits on a scrim. A move between compositions lays the page out once and then glides by `translate` (260 ms): never animate the height of the stage, or every frame resizes and redraws the canvas. A lab's canvas must survive a resize without a blank frame: set its size only when it changes, and redraw at once (Pendulum's `view.js`). Keep a tab's first screen useful in Work: the main content (a graph) first, its options folded behind one header row (on every screen size). A lab opens at rest, always the same way, on the first visit too: nothing opens or closes by itself.
- Safe areas: side padding is `max(16px, env(safe-area-inset-left))` (8 px on phones); top and bottom use `env(safe-area-inset-*)`.

## 6. Components

All classes below are defined in `kit/kit.css`; `demo.html` shows each one in both themes.

| Component | Markup | Rules |
|---|---|---|
| Card | `.card` | surface, 2 px border, 6 px shadow |
| Button | `button.btn` (+ `.primary`, `.on`, `.ic`) | 36 px tall (44 on touch); pressed, it sinks by the depth of its shadow (`--lift`) and the shadow goes; label in `.lbl` so it can hide on phones; icon first |
| Icon button | `button.icon-btn` | 42 px square; must have `aria-label` |
| Segmented | `.seg` (+ `.small`) > `button` | one choice from **2–4** options. Active = ink fill. Labels short (≤ 10 characters). On phones more than 4 options must become a select. Never wraps: `white-space: nowrap` |
| Select | `label.sel > select` | for 5+ options or long labels. Closed box styled like `.btn` with a chevron; the open list stays native (best on phones). Progressive enhancement: `appearance: base-select` where supported |
| Switch | `button.tg[aria-pressed]` with `.txt` and `.box` | every on/off setting in panels. Label + optional `<small>` hint |
| Checkbox | `label.chk > input[type=checkbox] + span` | only inside lists and tables where a switch row is too big. Square box, ink tick, accent fill when checked |
| Unavailable here | `.tg.na`, `.lg.na` | a switch or chip that cannot show in the current view or setup: faded, still switchable. Say it with the state, not with a hint such as "lab view only" |
| Slide row | `.slide` (any row of chips) | one row that slides sideways: the presets. `kit.js` fades the edge that has more (`slide(el)` for rows added later); no scrollbar: it slides by swipe, trackpad or mouse wheel |
| Presets | `.presets.slide > button.btn` | ready-made setups at the top of Setup (≤ 6, short names), chips shaped like `.lg` but solid (actions, not toggles): each starts from the default and shows a toast |
| Changed chips | `.changed > .chg` (label, `<b>value</b>`, ✕ button) | below the essentials: one dashed chip for every setting not at its default, even when it is folded under More; ✕ puts it back. Empty = hidden |
| More | `button.more[aria-expanded] > .mt + .ms + chevron`, then a `hidden` box | folds everything beyond the essentials (≤ 5–6 controls stay open). `.ms` lists what is inside |
| Slider | `.ctl > label (text + <b>value</b>) + input[type=range]` | 10 px groove filled with the accent up to the value, fat 16 × 28 accent cap with a grip line, a ruler of 20 ticks, an arrow at the default (`data-default` or `kit.markDefaults()`). While it is dragged (finger, pen or mouse, not the keyboard), the value rides above the cap as a sticker (it copies the label's `<b>`) and the label's value steps back. Must be guarded (below). Value shown bold on the right with units |
| Dial | schema `type: "dial"` | an angle (`turn: true`): goes all the way round, anticlockwise from the right, clicks into the quarters, points where the finger is; `axis: true` for a direction without a sense. Or a knob: drag right or up for more, double click for the default. In rows (`.dials`), up to four; the value under it is dragged or typed |
| Live equation | schema `type: "formula"`, `parts(state)` | an equation whose numbers are the controls: drag a number sideways (Shift: finer), tap it to type, arrow keys. Dotted underline, accent or the colour of the quantity. Its numbers are ordinary schema entries with `within: "<id of the formula>"` |
| Pad | schema `type: "pad"`, `x`, `y` | two numbers that make one point, on a small plane; `polar: true` for length and angle; `draw(p, state)` puts the curve, the map or the region behind the point |
| Stepper | schema `type: "stepper"` | a count: −, +, and up to 12 blocks to press or run a finger over; held down, it goes on |
| Band | schema `type: "band"`, `get`, `put` | an interval: two ends, and the piece between them moves whole |
| Number line | schema `type: "number"` | a label and a number to drag or type, one line: secondary values |
| Number | `.num > span + input[type=text][inputmode=decimal]` (+ `data-step`) | **never `type=number`**. Accepts comma or point, Unicode minus, spaces. With `data-step` the kit adds − / + buttons. Invalid input: red border, value kept, toast with the reason |
| Chip | `button.lg` (+ `.on`) | legends and toggles (in the stage: a row of the legend, §4); elsewhere: on, it stands up on a hard shadow; off, a dashed edge and a faint swatch (unavailable is `.na`, faded) |
| Tabs | `.tabs > button.tab[role=tab][data-tab=<id>]` + `.tabpane.card#pane-<id>[role=tabpanel]`, wired by `initTabs()` | icon + `.t` label; tabs never drop their icon: a row that does not fit becomes `.tabs.tight` (set by `kit.js`, at any width): icons only, and the open tab keeps its label. In an XR lab the page has the same tabs as the headset window. The open tab (`aria-selected="true"` or `.on`) is the page in front: it joins the pane and its top corner is folded down; the closed ones are the pages behind: a 25 % veil of the card over the page colour, words at 65 % ink (at least 3:1 on every palette, kit 0.6.3; the XR window's tabs too). A tab turns a page (paper sound) |
| Toast | `kit.toast(msg, ms \| { ms, kind, title, at })` | a sticker shaped like an equipment label, 2.4 s. `kind`: `info` (`i`, default), `ok` (`✓`), `warn` (`!`, a limit or a refusal), `error` (hazard stripes, something failed). `title` (a preset's name) goes on its own line in the display face. Where: top of the canvas on a wide screen; `at: el` over that element (the panel, for something done there); `at: "page"` top of the window (installed, updated) |
| Hint | `.hint` | a note with a folded corner at the bottom left of the canvas, teaching one gesture; the lab adds `.away` once the gesture has been used and it falls off. Hidden on phones |
| Readout | `.readout` | boxed key/value grid over the canvas, tabular numbers |
| Camera preview | `.kit-cam` (+ `.mirror`) on a `<video>` | hand-tracking labs only (§20): small 4:3 video at the bottom right of the stage, 1.5 px ink border, mirrored like the hand mapping; `hidden` when the camera is off or the preview is switched off |
| Dialog | `<dialog>` | 2 px border, 6 px shadow, max 660 px; `h2` 22 px, `h3` accent 13 px |
| Menu | `.menu.card` | rows with icon, label, value; dotted separators |
| Table | `.ptable` | sticky header, tabular numbers, current row highlighted |

### Which control
A control should look like the thing it changes; the reader then sees what the number *is* before reading its name. In this order:

1. **On the view itself**, when the quantity is somewhere in it: a handle on the point, the peak, the edge. The panel then holds the exact value.
2. **In its equation**, when it is a coefficient: a live equation. Seeing 3 turn into −2 inside y = 3x + 1 teaches more than a slider called "slope".
3. **A dial** for angles and phases; a knob for a short row of small parameters of the same thing.
4. **A pad** when two numbers make one point (a vector, a complex number, a place on a map of regimes). Draw the map behind it.
5. **A stepper** for small whole numbers. **A band** for an interval.
6. **A slider** for the rest: one free quantity over a range, where "how far along" is the point (time, speed, zoom).

One panel mixes two or three kinds, never all of them. Never two controls for the same number unless both are the same schema entry. A picture beside the control (the wave on the card of a component, the ellipse on the pad) is worth more than a hint.

### Slider guard (touch)
`kit.guardSliders()` is on by default. On touch, a slider only changes once the finger has moved **8 px sideways and more sideways than vertically**; a vertical swipe that starts on a slider scrolls the panel instead, and a tap on the track does not jump the value. Mouse, pen and keyboard are unaffected. Sliders have `touch-action: pan-y`.

### Feel
Neo-brutalism is meant to be fun, and the fun is in the hands, not on the canvas (the physics is the show there):
- **Stickers**: toasts, the canvas hint and the preset stamp are stickers with shaped contours, slightly crooked; knobs snap past and back; chips stand up when on; the preset in use wears a stamp until a setting changes. Every sticker pops in whenever it appears, the first time too: a toast made and shown at once (Pendulum's "Released at rest" at start-up), a hint that gets its text back or is shown again, a stamp put on a preset. Its from-state is in the `@starting-style` block at the end of `kit.css` (after every sticker's own rules, so it wins by its place); a new sticker needs a line there as well as its transition.
- **Presses**: everything raised sinks by the depth of its own shadow (`--lift`, one rule in the kit: a new raised button sets `--lift` and gets it). No hover-only effects: phones never see them.
- **Entrance**: nothing pops in while a lab builds itself. The kit holds the header and the layout's blocks unseen until the lab is ready (the kit's fonts loaded, the lab's start-up after `initKit()` done), then, after a moment on the paper (0.16 s, so plots and canvases paint first), they rise onto their places one after the other with a small overshoot, under a second in all (`html.kit-ready`, `html.kit-enter`), while each of them materialises out of the paper in an ordered dither (4 px cells, the 8×8 Bayer order of the labs home page) with the same delay and length as its glide: the dither travels the way the block moves, up through the stage and the panel, down through the header, with a wide fade zone (0.75 of the block's height, 160–560 px). It is a CSS mask on each block that moves only by whole Bayer tiles (32 px), so the pattern stays put and each pixel appears once, with no shimmer; it is removed as soon as the block is in. The same entrance plays when the browser brings a lab back from its cache (Back or Forward). Leaving by the kit's home links (the home button, the menu's All labs) plays the entrance in reverse: the blocks drop out, last one first (`html.kit-leave`), each dithering away from its far side as it sinks (about 0.5 s in all); the lab's paper is left in `sessionStorage` (`kit.leave`) so the home page starts from it, and when the home page is the previous page in the tab's history the browser goes back to it (restored from its cache at once) instead of loading it again. A toast asked for while the lab is coming in waits until the blocks are in place. A lab needs nothing for it beyond calling `initKit()` at start-up; if the script fails, the page shows after 8 s anyway.
- **Loading**: a lab that is not ready 0.35 s after its paper appears says so: three blank tiles of the wordmark (`.a`, `.b`, `.k` colours, 18 px, ink border, touching as in the wordmark) come up in the middle of the paper and hop one after the other (1.05 s cycle, 0.13 s apart). They are drawn by `kit.css` alone (pseudo-elements of `html` and `body`, only on a page with a kit layout), so they are on screen with the paper, before any script has arrived, and they move only by opacity and translate, one animation per property (a second opacity animation takes them off the compositor), so they keep hopping while the lab's scripts keep the main thread busy. When the lab is ready they fade (0.15 s, `html.kit-unload`) during the moment on the bare paper, and the entrance follows as usual; a lab that is ready sooner never shows them. With reduced motion they come up without hopping. `replayEntrance({ loading: ms })` shows them on demand (`demo.html`, Effects).
- **Opening and closing, on every device**: the same rules everywhere, the only difference being which boxes come in.
  1. *Nothing shows before its turn.* Every box on screen is the header or a child of `.layout`; a box with no box of its own (`display: contents`, the panel of a phone composition) comes in as its children (the tab row, then the pane). A lab must not put visible things outside `.top` and `.layout` (floating buttons, overlays): they would show before the rest. Dialogs, sheets and toasts open later and are exempt.
  2. *Order and timing*: header 40 ms, stage 80 ms, panel (or tab row) 120–190 ms, pane 230 ms; each glides 0.72 s with the dither travelling with it; everything is in by about 1 s. Leaving: the reverse, about 0.5 s.
  3. *The paper is continuous.* From the home page to a lab and back, the screen is never another colour than the lab's `--bg` or the room's: the home page dithers into the lab's paper and grid before it navigates, the lab starts on that paper, and the status bar changes with the cover, half way through, not when the next page arrives.
  4. *Motion never gives the loading away*: a lab's dither follows the wall clock, as its CSS glide does, so the two never drift apart on a slow phone; the home page's room slide (0.3 s out, 0.5 s in) steps at most 1/30 s per frame and not at all in the frame that builds the next room, so a slow frame slows it rather than skipping part of it.
- **Reduced motion**: none of this moves (the entrance only fades, no dither); the simulation still runs.

### Sounds and haptics
- **Sounds** come from the kit (`sound(name)`), synthesised, no files. On by default and quiet: every sound peaks 22 to 27 dB under full scale, about 20 dB under music at the same volume, slider ticks 8 dB lower. The device's volume is the only volume: no volume slider, only Sounds on/off in the menu; on iPhones the silent switch mutes them.
- **Vocabulary**, chiptune rather than chime, with paper for the pages: a clack per press (`tap`); a page turning when a tab opens or switches (`page`) and laid down when the phone's open tab closes (`pageShut`); `on`/`off` for switches, chips and segments; `open`/`close` when the phone panel is moved by its other controls; a clack and a `pick` for dropdowns; a `tick` at each twentieth of a slider (higher towards the top) and a clunk (`stop`) at its ends; `done` for a lab's own success.
- A lab adds its own only for real events (a collision, a release, a preset), never for continuous changes. `data-kit-sound` on an element or an ancestor silences the kit's sounds there.
- **Haptics** (`haptic(name)`): on phones the same moments buzz under the finger: switches, chips and segments, a dropdown's pick, slider ticks and ends; never plain presses, panels or the simulation. Android uses `navigator.vibrate`; an iPhone with iOS 18 or later gets the system tap of a hidden native switch. Vibration has its own menu row, shown only where the phone can buzz.

### Numbers in Italian
`kit.parseNum("0,5")` → 0.5; `kit.fmtNum(x, digits)` writes a decimal comma in Italian and a point in English, a real minus sign (−), and a thin space before units in readouts (`3,2 m/s`).

## 15. PWA and offline

- Every lab is installable as a singular PWA and works 100% offline, and the root landing page (`labs.matephis.com/`) is also an installable suite PWA containing the home room plus all labs:
  - `manifest.webmanifest` generated by `tools/sync-kit.mjs` from `apps.json` for every lab (and at the root for the full suite), each with its own `id: "./"`, `start_url: "./"`, and `scope: "./"`;
  - per-lab `sw.js` generated from `kit/sw.template.js` and root `sw.js` from `kit/sw-root.template.js`: shared `labs-kit-<kitHash>` cache for `kit/` (including shared `kit/three.min.js`) and per-lab `<slug>-<appHash>` caches reused with zero duplication between the root suite PWA and singular lab PWAs; **network first** (`3.5 s` navigation / `8 s` asset timeout) with scoped cache fallback offline, `{ updateViaCache: "none" }` registrations, and deploy-time `?v=<sha>` asset stamping across the whole site (`tools/stamp-site.mjs`);
  - the kit shows a toast "Updated: reload" when a new version takes over; the root settings menu shows live offline readiness (`ready/total`) and lets teachers trigger an on-demand sync.
- **No external requests**: no Google Fonts, no CDNs, no analytics. Fonts, inline SVG icons, MathML/KaTeX and Three.js travel locally with the app.

## 21. Boxes

### `kit/box.js`
`initBox(spec)` starts the page: header, settings, tabs, controls from a schema (`kit/schema.js`), legend, readout, main button, step and reset, keyboard, pan and zoom, saved state, links and QR codes that hold the state, PNG export, reduced motion.

| In `spec` | What it is |
|---|---|
| `slug`, `name`, `strings`, `schema` | the lab, and its controls; `showWhen: (S) => …` hides a control that has no use now |
| `plane`, `home({ S, w, h })` | the coordinates of the view and the region shown at the start; `plane: null` means px, with y down |
| `draw(g, box)` | draws the view. `g` has `line`, `curve`, `dot`, `circle`, `text`… in the coordinates of the plane and with colours by token name |
| `step(dt, box)`, `playing`, `press`, `restart`, `stepOnce` | the clock, if there is one |
| `change(id, box, from)` | a control changed (`null`: everything did); `from`: the formula, pad or band it was moved on |
| `handles`, `move`, `drop`, `tap`, `hover`, `drag`, `wheel`, `key` | what a finger, a mouse or a key can do |
| `readout(box)` | rows `[label, value]` of the legend |
| `extra` | state that no control shows (points, formulas) but links must hold |
| `init(box)` | once, when the page is ready. Read what the device remembers here (`store.getJSON`), never while the module loads: the store does not know the lab yet |
| `charts` | the charts of the panel, `{ canvasId: { range(box), draw(f, box), pick?(x, y, box, phase) } }`. `range` gives `{ x0, x1, y0, y1, labelX, labelY, logX, logY, dx, dy }`, or `null` to hide the chart; on a logarithmic axis the units are powers of ten. `draw` has the same words as the view. `pick` answers a press on the chart |
| `csv(box)` | `{ name, headers, rows, decimals }`: adds "Save the data" to the settings menu and to a button `#csvBtn` |

`box.frame(rect, range)` gives a small chart inside the view with the same drawing words. `box.up` is the height the console covers.

Two more modules, for any lab: `kit/tone.js` (notes, chords and samples with Web Audio, started by a gesture) and `kit/expr.js` (formulas typed by the user, compiled without `eval`).

## 22. Labs with scenes, and Predict

A **lab with scenes** has several views of one subject behind one page (Torque, Spin and Wheel Lab). `initScenes(lab)` in `kit/scenes.js` starts it on top of `initBox()`: the pictures of the other scenes on the view, the tabs **Controls · Graphs · Predict**, legend, readout, links that hold the scene and its state.

- **A scene is one file**, `js/scene-<id>.js`, that exports one object: `schema`, `presets`, `legend`, `plane`, `reset`, `step`, `draw`, `readout`, `log` and `graphs`, and what a finger can do (`handles`, `move`, `drag`, `tap`). The whole list is at the top of `initScenes()`. The physics stays in modules without a page, with tests.
- **Something to grab in every scene**, and a sentence (`h.<id>`) that says what. Three to six presets with short names.
- Names of scenes are short (12 letters): on a phone they are the only thing left of the pictures.
- Bars on the view (`drawBars()`) compare quantities of the same kind; on a small stage they give way to the readout.

### Predict
Explore and Predict use the same scenes. In **Predict** the student commits to an answer, runs the scene, and sees the answer beside what happened. This only works if nothing gives the answer away: while a question is open `box.veil` is true, and `draw` must hide every arrow, bar, trail and number that tells it.

- Five kinds of answer: `choice`, `way` (which way along a line, or zero), `arrow` (a direction to draw), `mark` (a place to put a flag), `sketch` (a graph by hand). Prefer the last four to `choice`: they ask for a picture, not for a word.
- Judged as a teacher would: a sketch by its shape, an arrow by its direction, with an "almost". The wrong answer gets the same explanation as the right one, never a score.
- **One question, one idea people get wrong.** Three to five for each scene. The explanation (`why`) says the reason in two or three sentences, and *What if…?* opens the same situation in Explore.
- **Questions by the teacher** come from `asks`: templates that work in any setup of the scene. *Hide and predict* turns the scene as it is now into a question, shared by link or QR code. It holds no names and no answers of students.
- `node --test` covers the judges (`tests/kit-scenes.test.mjs`). A new question is tried in the page: the option marked right must be the one the simulation gives.

## 23. The guide

Three or four steps on the real view that take a student to one idea of the lab: **do** something, **predict**, see **why**, **use** it. `initGuide(spec)` in `kit/guide.js`; a box passes `guide: { minutes, steps }` to `initBox()`. The steps are data in the lab's `js/guide.js`, the words in `strings.js` (`gd.*`). The whole list of fields is at the top of `initGuide()`.

| Kind of step | What makes it one | Goes on |
|---|---|---|
| do | `done()`, and `show()` for who can't | by itself, once done |
| predict | `ask: [[id, key], …]`, two or three answers | with an answer; the view and the main button are held until then |
| why | neither | with Next. `ready()` keeps the words back until the view has shown it |

- **One idea, and one people get wrong.** Not a tour of the buttons: what the buttons do is in the tooltips and in the info dialog.
- **The view answers, not the card.** Run what the student predicted, stop it at the moment that matters, and only then say why, in two or three sentences. The words are the same whatever the answer was: no score. `{said}` is the answer given.
- **Nothing gives the answer away** while the question is open: hide that arrow or number in `start()`.
- **`start()` sets the whole scene.** The student may have changed anything in the step before.
- **`mark()`** gives what to touch, and `to` where the finger goes. The arrow must work: following it does the step.
- **`tell()`** says what went wrong when a try fails ("your finger had stopped"), or how far it still is.
- **`save()` and `restore(state)`** hold everything `start()` touches: ✕ gives the lab back as it was. At the end the last scene stays, with a button to go back when the student had changed something before. A box does this by itself.
- The card goes over the console, and over the panel on a phone on its side. What a lab fits in its view must follow `onStageRoom()`: the card counts as covered room.
- Short: a text is at most four lines on a desktop. The card keeps the height of the tallest step, so one long text costs the view room in all of them.

`tools/browser-test.mjs` plays every guide at two sizes and in both languages: it follows the arrows with a real press, tries "Show me" where there is no arrow, and checks that the card covers neither console, legend nor what the ring marks. A guide with a missing word or a step that can't be done says so in the console, which fails the test.
