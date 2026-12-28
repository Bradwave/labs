# Lab design standard

Version 1.0.0 (2026-12-19; kit 1.0.0). This file is the single source of truth for how the math and physics labs look and behave. All the labs live in one repository (`Bradwave/labs`, served at labs.matephis.com): the shared files that implement this standard are in `kit/`, the list of labs with their names, palettes and descriptions is `apps.json`, and each lab is a folder.

Rules use three words on purpose: **must** (the checker fails), **should** (the checker warns, or a reviewer asks why), **may** (free choice).

Contents: 1 Scope and changes · 2 Identity · 3 Tokens · 4 Layout · 5 Header, info and settings · 6 Components · 7 Language · 8 Theme · 9 Math notation · 10 Plots · 11 Diagrams and vectors · 12 Animation and simulation controls · 13 Accessibility · 14 Storage and links · 15 PWA and offline · 16 Repository and code · 17 XR apps · 18 Prototyping a new lab · 19 Release checklist · 20 Hand tracking

---

## 1. Scope and changes

- Applies to every app listed in `apps.json`. `kind: "2d"` apps follow the whole file; `kind: "xr"` apps follow the XR section (17) plus identity, language, PWA and repository rules.
- **One shared kit.** Every lab loads the kit from `../kit/` (stylesheet `../kit/kit.css`, module `../../kit/kit.js` from `js/`). A kit change reaches every lab at once, so it is checked by CI (tests, `check-app`) before deploying, and seen on `demo.html` first. Each lab's service worker precaches the kit files it uses, so labs keep working offline.
- **Escape hatch: a frozen kit.** A lab that must not follow kit changes (half-migrated, or no longer maintained) may hold a copy in `<lab>/kit/`, declared in `apps.json` as `"kitCopy": "<version>"` and written by `tools/sync-kit.mjs`. Normally no lab uses it.
- **A standalone lab.** To give one lab away as a single file (for a computer without internet, or a prototype), `tools/build-single-file.mjs` inlines the kit; the kit stays in the repository otherwise.
- **The kit stays separable.** `kit/` never imports or reads anything outside its folder, and labs use it only through `kit.css` and `kit.js`: splitting it into its own repository later stays a matter of hours.
- **Changing the standard while prototyping.** A new need is solved inside the app first, with an `x-` prefix on new classes (`.x-stepper`) and a comment `/* x: proposal for the kit */`. When the app moves to Claude Code, each `x-` piece is either promoted (moved into `kit/`, documented here, version bumped, CHANGELOG line) or renamed as app-specific. The checker warns about leftover `x-` classes.
- **Versioning.** `VERSION` follows semver: patch = fixes, minor = new components or rules that existing apps already satisfy, major = a rule that existing apps must change for. Every change gets a line in `CHANGELOG.md`.

## 2. Identity

### Names
- Display name: **"<Topic> Lab"**, two words, English in both languages (it is a name, not a phrase). Coined exceptions recorded in `apps.json`: Crackler, Quadrature.
- Slug: kebab case, `<topic>-lab`. The slug is the folder in this repository, the path on the site (`labs.matephis.com/<slug>/`) and the storage prefix.
- XR versions add ` XR` / `-xr`: Orbit Lab XR, `orbit-lab-xr`.

### Wordmark
- Letter tiles: `h1.word > span`, one tile per letter of the topic, lowercase, 1.32 em squares, 2 px ink border, overlapping by 2 px. Tile roles: `.a` accent fill, `.b` `--tile2` fill, `.k` ink fill (inverted), plain = surface. Two or three coloured tiles per word, never adjacent.
- Followed by the **lab badge**: `<b class="lab">lab</b>`, identical in every app (small ink box, surface text, sits on the baseline). The badge is the family mark; never draw "lab" as tiles.
- XR labs join an accent cell to the badge, inside its frame: `<b class="lab">lab<i class="xr">xr</i></b>` (lowercase, accent fill, `--onaccent` text). One badge, never a second tag beside it; the window in the headset draws it the same way (`kit/xr/window.js`, `tags`).
- One tile may animate once on load (Pendulum swings, Crackler pops). The animation must stop under `prefers-reduced-motion`.
- `aria-label` on the `h1` is the full display name.
- **The landing page is the one exception** (`index.html`): its wordmark is the site's own name, `labs`, as four tiles with no badge, at the header button height. Its one motion is a Newton's cradle (`home/wordmark.js`): while it swings the tiles hang on threads from the top of the window (the threads drop in first and reel back up once the row is still), the `l` tile swings in and the `s` tile swings out, bringing the next lab's `.a`/`.b` colours. It plays on load and on click; under `prefers-reduced-motion` the colours change without motion. The rest of §2 holds (lowercase tiles, `.a`/`.b` roles).

### Palette
- Each app owns one **brand hue**, recorded in `apps.json` (`palette.light` / `palette.dark`). Two apps must not share a hue; a pair like Orbit Lab and Orbit Lab XR shares on purpose (`"sharesPaletteWith"`). Boxes (§21) are the exception: there are more of them than hues.
- The checker compares background hues: closer than 18° with similar lightness is a clash.
- **Dark theme**: the page is the brand colour too, as in light, so the dark theme stays as loud as the light one. The page (`--bg`) takes the hue of the lab's dark cards (`--surface`), so page and cards are one colour family: saturated, at lightness 28 % for blues, purples, magentas, reds and greys, 24 % for greens, about 17 % for sand, orange-brown, yellow and olive (they turn muddy when deep). Then it is darkened until ink is at least 7:1 and muted text 4.5:1 on it. The cards stay deep and dark; the lab's own stage keeps its scene colour. Two labs must not share their dark cards either (Dynagraph XR had Composition XR's).
- Proposed hues for apps that clash today are in `apps.json` under `palette.proposed` and on the swatch board in `demo.html`. They become real only after review.

### Logo, favicon and icons
- **`logo.svg`, the animated logo:** a 120 × 120 tile (6-unit ink border, the lab's light `--bg`) with one small drawing of what the lab is about and **one motion** that sums it up (a bob swinging, carts colliding, a ship in orbit, squares filling a shape). Rules:
  - plain SVG with a `<style>` of CSS keyframes, no script; colours written as attributes (the light palette from `apps.json`): a logo looks the same in both themes, like an app icon;
  - loops of 2–5 s, gentle; the motion is physically right (pendulum rhythm, uniform acceleration as a quadratic ease, closed orbits, equal carts exchanging velocities);
  - the **still frame** is the drawing without its `<style>` (the base attributes): it must read well on its own, because it is used with `prefers-reduced-motion` (the logo includes `@media (prefers-reduced-motion: reduce) { * { animation: none } }`) and becomes the favicon;
  - strokes thick enough to survive 32 px and 16 px (≥ 3 units).
- **`favicon.svg` and PNG icons are generated** from the logo: `node tools/logos.mjs <slug>` writes `favicon.svg` (the still frame) and renders `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (logo inside the safe zone on the brand background) and `apple-touch-icon.png`. Never draw the favicon by hand.
- All logos side by side, moving and still, at every size: `logos.html`.
- **The site's own icon** (the suite PWA and the home page's tab) is the `labs` wordmark as four tiles, 2 × 2, with pixel letters, the `l` tile swinging out on its thread (the home page's Newton's cradle). It is drawn only by `node tools/site-icon.mjs` (filled rectangles, rendered with headless Chrome): `favicon.svg` pixel-exact on 32 × 32 without the swing, the `any` PNGs on a rounded square of paper, the maskable PNG full-bleed with the whole mark inside the 80 % safe circle, `apple-touch-icon.png` full-bleed. The suite manifest lists only the PNGs.
- The logo is the lab's icon. Its place on the home page is a different drawing (a *station*, see `docs/LANDING.md`); the wordmark stays the lab's name in its header.
- **The browser chrome is the paper.** Two `<meta name="theme-color">` tags, each with its `media`: `<meta name="theme-color" media="(prefers-color-scheme: light)" content="<light --bg>">` then `<meta name="theme-color" media="(prefers-color-scheme: dark)" content="<dark --bg>">`. Both need a `media`: the browser uses the first tag that matches, so a light tag without one always wins and the status bar stays light in the dark theme. Once the lab runs, the kit sets both to the `--bg` in use (Auto, Light or Dark, and again when the system switches), so the status bar of an installed lab always matches the page. A page whose visible background is not `--bg` names its colour with `kit.setChromeColor(hex)` (the home page: the room's colour); `kit.holdChromeColor(hex)` holds the bar in another colour during a hand-over (the home page's dither into a lab), `null` gives it back. Manifests carry the dark `--bg` too (`color_scheme_dark`, written by `sync-kit`), for the splash screen and system bars where the browser reads it.

## 3. Tokens

All colours are CSS custom properties on `:root`; dark overrides go under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` **and** `:root[data-theme="dark"] { … }`. Canvas code must not hard-code colours: read them with `readColors()` from the kit.

### Brand tokens (per app, from `apps.json`)
| Token | Role |
|---|---|
| `--bg` | page background (graph paper) |
| `--bgline` | graph-paper lines: `--ink` at 12–15 % (light); in dark the page's hue at lightness 80 % and 15 % opacity |
| `--surface` | cards, dialogs, inputs |
| `--ink` | text, borders, shadows |
| `--muted` | secondary text |
| `--accent` / `--onaccent` | primary buttons, slider thumbs, active toggles, section headings |
| `--tile2` | second wordmark colour, highlights |
| `--gridline` | dotted separators, plot grid |

### Physics tokens (identical in every app)
Students learn one colour language across the labs. These values are defined in `kit/kit.css` and an app must not redefine them.

| Token | Quantity | Light | Dark |
|---|---|---|---|
| `--pos` | position, displacement, weight | `#2350D8` | `#86A6FF` |
| `--vel` | velocity | `#0F9A63` | `#3DDC97` |
| `--acc` | acceleration | `#B42BA0` | `#F27ADF` |
| `--force` | force (generic), tension, impulse | `#E2412A` | `#FF7C60` |
| `--mom` | momentum | `#6E3FE0` | `#B59CFF` |
| `--ek` | kinetic energy | `#C27400` | `#FFC15A` |
| `--ep` | potential energy | `#1592B8` | `#6FD3F0` |
| `--neg` / `--pos-sign` | negative / positive values in tables | `#E2412A` / `#0F9A63` | `#FF7C60` / `#3DDC97` |

Other forces (normal, friction, drag) use the app's own tokens, named `--f-normal`, `--f-friction`, `--f-drag`, and should stay in the red–orange family.

### Shape, type, spacing
- Borders 2 px `--ink` (1.5 px for chips and plot frames). **No border radius anywhere** except dots and circles that represent physical objects.
- Shadows are hard: cards `6px 6px 0 var(--ink)` (4 px on phones), buttons `3px 3px 0`, small controls `2px 2px 0`. No blur.
- Scrollbars are the kit's: an accent thumb framed in ink, on the surface colour. A row of chips that slides (`.slide`) has none.
- Fonts, bundled in `kit/fonts/`: **Space Mono** 400/700 (`--font-mono`) for everything, canvases included; **Unbounded Black** (`--font-display`) only as a loud display face, a few words at a time: group titles (14 px, uppercase), dialog headings, stickers, and `.kit-display` for a lab's own titles. It is wide: keep titles short. Body 14 px / 1.45. Control text 12.5 px bold. Notes 11.5 px. Numbers use `font-variant-numeric: tabular-nums`.
- Spacing scale: 4, 6, 8, 10, 12, 16, 22, 28 px. Gaps between cards 22 px desktop, 10 px phones. A section in a panel opens with its group title 28 px below the section before (10 px under the title), clearly more than the 10 px between controls, so sections read as blocks; More is the same break.

## 4. Layout

Breakpoints are fixed for every app:

| Name | Media query | Layout |
|---|---|---|
| desktop | default | header; grid `minmax(0,1fr) | minmax(330px,440px)`, max width 1400 px |
| phone portrait | `(max-width: 920px) and (orientation: portrait)` | app bar; stage on top, panel below at `clamp(220px, 38dvh, 560px)` (with phone compositions: no app bar, see below) |
| short landscape | `(max-height: 600px) and (orientation: landscape)` | no header; two columns, panel `minmax(290px,380px)`; info and settings buttons at the end of the tab row |
| narrow | `(max-width: 540px)` | tighter tabs; buttons with an icon hide their `.lbl` |
| touch | `(pointer: coarse)` | every hit target at least 44 × 44 px |

- **Stage column**: one card, filled by the view; the controls lie on it (see The stage).
- **Panel column**: folder tabs (`.tabs`) over one `.tabpane.card` that scrolls internally (`overscroll-behavior: contain`). The page itself does not scroll on desktop or in short landscape.
- **Phone compositions (kit 0.3, opt-in, piloted on Pendulum Lab)**: link `../kit/phone.css` and call `initCompositions({ rest, split })` from `../kit/phone.js`. In phone portrait there is no app bar (the gear ends the tab row, after ⤢; the menu carries the wordmark and About), the play controls sit right under the experiment inside the stage card, and the screen takes one of three compositions: **Watch** (stage only), **Work** (stage and the open panel, one split for every tab, so switching tabs never changes the panel's height), **Edit** (the panel, with the stage as a 96 px live monitor). A tab opens the panel and tapping the open tab again closes it (no mark: the chevron only means "expand here", as on More and on a graph header); the full-screen button ⤢ at the end of the tab row moves to Edit and, as ⤡, back (tapping the monitor also comes back); a text field moves to Edit; Back steps down. Scrolling never changes the composition. In Watch the tabs close into a row of their own; the settings sheet sits on a scrim. A move between compositions lays the page out once and then glides by `translate` (260 ms): never animate the height of the stage, or every frame resizes and redraws the canvas. A lab's canvas must survive a resize without a blank frame: set its size only when it changes, and redraw at once (Pendulum's `view.js`). Keep a tab's first screen useful in Work: the main content (a graph) first, its options folded behind one header row (on every screen size). A lab opens at rest, always the same way, on the first visit too: nothing opens or closes by itself. Design notes: `docs/kit-v1/ui_audit_claude.md` §0.1.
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
- **Show, don't explain**: what does not apply is hidden (a switch's settings while it is off) or faded (`.na`), a swatch only marks a quantity drawn in that colour, and a note never repeats what a preset, a hint on the canvas or a label already says.
- Safe areas: side padding is `max(16px, env(safe-area-inset-left))` (8 px on phones); top and bottom use `env(safe-area-inset-*)`.
- Apps whose main view is a form or a game (Units Lab) may scroll the page, but keep the header, cards and components.

## 5. Header, info and settings

### Desktop
```
[wordmark tiles][lab]                              [⌂] [ⓘ] [⚙]
```
- Left: the wordmark. **No tagline under it.** The one-line description goes to `<meta name="description">`, the manifest, the info dialog and the landing page (`apps.json` → `description`).
- Right: `#infoBtn` and `#settingsBtn`, in that order, and before them the kit's own ⌂ (all the labs, a link to the landing page in the same tab; the lab writes nothing for it). Nothing else lives in the header: share, scenes, levels, reset and import/export go in the settings menu or the toolbar.

### Phone portrait: the app bar
A 48 px bar: smaller wordmark (tiles 22 px), the same two buttons (40 px), no ⌂: on phones "All labs" is an item of the settings menu. The app keeps its identity when installed and there is no browser bar. With phone compositions (§4) there is no app bar at all: the gear ends the tab row and the menu carries the wordmark and About.

### Short landscape
The header is hidden; `#infoBtn` and `#settingsBtn` are cloned by the kit to the end of the tab row (`.tabs .kit-mini`).

### Settings menu (gear)
Built by `kit.js`, always in this order:
0. only where they are not in the header: the wordmark and **About** (phone compositions), **All labs** (wherever ⌂ is not on screen), then a divider
1. **Language**: segmented `IT | EN`
2. **Theme**: segmented `Auto | Light | Dark` (icons + labels)
3. **Sounds**: `On | Off`, on by default (§6, Sounds and haptics)
4. **Vibration**: `On | Off`, on by default, only on a phone that can buzz
5. **Animated previews**: `On | Off`, on by default, only where the pictures of the other views move (§4)
6. divider, then the app's own items (each: icon, label, optional value on the right), e.g. share link, scenes, import, export, level, reset
7. divider, **Install app** (only when the browser offers it), **version** line (`v1.4.0 · kit 0.3.1`)

It opens under the gear on desktop and as a bottom sheet on phones; closes on outside click, Escape and after an item runs.

### Info dialog
`<dialog id="info">`: wordmark, one-paragraph description, "How it works" sections, keyboard shortcuts (hidden on touch), credits, privacy line ("Everything runs on this device; nothing is uploaded."), licence, version, link to the landing page.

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

## 7. Language

- Every lab is in **Italian and English**. Default: Italian if `navigator.language` starts with `it`, else English; the choice is stored in `<slug>.lang`.
- All strings live in `js/strings.js` as `{ it: {…}, en: {…} }` with the **same keys** in both (the checker compares them). The kit merges its own strings (`kit.*`).
- Markup: `data-i18n` (text), `data-i18n-html`, `data-i18n-title`, `data-i18n-aria`, `data-i18n-placeholder`. JS: `t(key, params)` with `{name}` placeholders.
- `<html lang>` follows the current language. Static text in HTML is the Italian version (no flash for most users).
- Keys are lowercase with dots by area: `tab.motion`, `help.title`, `err.badNumber`.
- Units and symbols are the same in both languages; decimal separator follows the language.

## 8. Theme

- Three states, `auto` (follows the system), `light`, `dark`; stored in `<slug>.theme`; applied as `data-theme` on `<html>` (absent in auto).
- Canvas and SVG drawing: call `kit.readColors()` (returns every token) and redraw on `kit.onTheme(fn)`.
- **Nobody else darkens our pages.** Some browsers and extensions recolour a light page by themselves, all but the canvases. Three things ask them not to: `color-scheme: only light` in `kit.css` (a lab never sets `color-scheme` itself), and in the head of every page `<meta name="color-scheme" content="light dark">` and `<meta name="darkreader-lock">`. The inversion of colours of the system and the night mode of some browsers can't be refused.
- Both themes must pass contrast checks: text on surface ≥ 4.5:1, ink on bg ≥ 3:1, accent on surface ≥ 3:1.

## 9. Math notation

- Labels, axes, readouts and table headers use **mathtext** (`kit/mathtext.js`, from Crackler): `v_x`, `a_{max}`, `m/s^2`, `\theta`, `\Delta s`. It renders to HTML (`<i>`, `<sub>`, `<sup>`), SVG tspans and canvas Unicode from one source string.
- Variables italic, units and numbers upright, Greek from the markup (`\omega`), minus sign `−` (U+2212), multiplication `·` or `×`, scientific notation `3,2 × 10⁻⁴` (`kit.fmtSci`). mathtext does not italicise variables yet: planned for kit 0.2.
- Real formulas (fractions, roots, integrals) only in help and info text: render with a **local** KaTeX copy (`kit/katex/`, loaded on demand). No CDN, no MathJax.

## 10. Plots

- **Frame**: plot area with a 1.5 px ink border; grid in `--gridline`; axes through zero in ink 1.5 px when zero is in range.
- **Ticks**: `kit.niceTicks(min, max, n≈5–8)`; labels 11 px muted, decimal separator by language; no more than 3 significant digits on tick labels.
- **Axis labels**: quantity and unit as `v (m/s)` in mathtext, at the end of each axis.
- **Series**: the physics colour of the quantity (`--pos`, `--vel`, …); continuous curves 2 px; **sampled data** as 4 px square markers (data-logger look) optionally joined by a 1 px line; fits and predictions dashed `6 4`.
- **Legend**: chips (`.lg`) above the plot, which also toggle series.
- **Cursor and readout**: a vertical hairline follows the pointer or the simulation time; values in a `.readout` box.
- **Areas** (∫, Δ): fill in the series colour at 18 % opacity, outlined; rectangles for Riemann sums with 1 px ink edges.
- **Export**: CSV with a header row of quantities and units; in Italian use `;` as separator and decimal comma so it opens directly in Excel.
- **Shared plot helper (`kit/plot.js`)**: provides `computeBounds`, `prepCanvas`, `drawPlot`, `bindPlotScrub`, and locale-aware `exportCSV` following all rules above. New labs should import it from `../../kit/plot.js`; existing labs may keep custom canvas renderers as long as they follow the rules above.
- **Declarative control schema (`kit/schema.js`)**: optional single source of truth for controls, of every kind in §6 (`renderControls` with Essentials/More fold, changed chips, Basic/Full teacher lock, URL hash codec, and `toXRItems` for `XRWindow`).

- **Sharpness**: a canvas has one pixel for each pixel of the screen. Use `kit.fitCanvas(cv)` (exact size, up to 3 per px, `{ ctx, w, h, dpr }`) or, for a renderer of your own, `kit.pixelRatio(w, h)`. Never cap at 2: most phones are at 3, and thin lines and small numbers go soft. Only WebGL scenes and per-pixel images may use less.

## 11. Diagrams and vectors

- Vectors: shaft 2.5 px (3 px on phones), filled triangular head 10 × 8 px, colour of the quantity. Components dashed `4 3` in the same colour at 70 % opacity.
- **Turning**: ω, α, τ and L take the colours of v, a, F and p, drawn as curved arrows (`g.turn()` in `kit/box.js`) round the axis they turn about, never as straight ones.
- Labels next to the head, mathtext, 12 px bold, with a 3 px `--surface` halo (stroke) so they read over anything.
- Objects: fills from `--tile2`/`--accent`, ink 2 px outlines, no gradients (except the sky in an explicit camera view).
- Ghosts, predictions, trails: dashed or 35 % opacity; never a new hue.
- Reference frames and axes: ink, 1.5 px, labelled `x`, `y` in italics; moving frames in the accent colour.

## 12. Animation and simulation controls

- Transport in the console, always in this order: **Play/Pause** (primary), **Step**, **Reset**, the speed (`.seg[data-menu]`: `¼× ½× 1× 2×` or similar), the time slider with `t = 1,25 s`. Without a slider the time is a number of the legend.
- Keyboard: Space play/pause, → step, R reset, L wide stage (put the key in `aria-keyshortcuts`: the tooltip shows it; in panels, shown as `<kbd>` hints, hidden on touch).
- Simulation time is separate from screen time (fixed physics step, rendering at display rate); the time shown is simulation time.
- UI transitions 150 ms (controls) and 250 ms (panels, toasts), `ease-out`; the entrance (§6, Feel) about a second. Under `prefers-reduced-motion`: no UI transitions, no wordmark animation, the entrance only fades; the simulation itself still runs.

## 13. Accessibility

- Visible focus: 4 px outline in `--focus`, 2 px offset (`:focus-visible`): electric blue (`#0050ff`) in light, yellow (`#ffd60a`) in dark, a colour in no palette so it never reads as an ink edge or a hard shadow. On a tab (cut to its fold) it sits inside the border. Safari moves Tab only through text fields and pop-up menus unless Settings → Advanced → "Press Tab to highlight each item" is on (or Option-Tab): that is the browser, not the lab.
- Touch targets ≥ 44 px on coarse pointers.
- Tabs use `role=tablist/tab/tabpanel` and arrow keys; the settings menu uses `aria-expanded`/`aria-controls`; toggles use `aria-pressed`.
- Every icon-only button has `aria-label` (translated).
- Canvas content that matters has a text alternative (the readout, the table, or `aria-label` on the canvas).

## 14. Storage and links

- localStorage keys: `<slug>.<name>` (`metric-lab.lang`, `units-lab.v2`). The kit uses `lang`, `theme`, `wide`, `quiet` and `quietLow` in each lab. Every access goes through `kit.store` (try/catch, the app works without storage).
- Shareable state lives in the URL hash (`#v=10&L=30`) and is parsed defensively; the settings menu offers "Copy link" when an app supports it, and next to it "Show QR code" (`showQR()` from the kit, offline, kit 0.2).
- A new hash key never changes what an old link opens: read keys with defaults that reproduce the old state, and write them only when they differ from the default.

## 15. PWA and offline

- Every lab is installable as a singular PWA and works 100% offline, and the root landing page (`labs.matephis.com/`) is also an installable suite PWA containing the home room plus all labs:
  - `manifest.webmanifest` generated by `tools/sync-kit.mjs` from `apps.json` for every lab (and at the root for the full suite), each with its own `id: "./"`, `start_url: "./"`, and `scope: "./"`;
  - per-lab `sw.js` generated from `kit/sw.template.js` and root `sw.js` from `kit/sw-root.template.js`: shared `labs-kit-<kitHash>` cache for `kit/` (including shared `kit/three.min.js`) and per-lab `<slug>-<appHash>` caches reused with zero duplication between the root suite PWA and singular lab PWAs; **network first** (`3.5 s` navigation / `8 s` asset timeout) with scoped cache fallback offline, `{ updateViaCache: "none" }` registrations, and deploy-time `?v=<sha>` asset stamping across the whole site (`tools/stamp-site.mjs`);
  - the kit shows a toast "Updated: reload" when a new version takes over; the root settings menu shows live offline readiness (`ready/total`) and lets teachers trigger an on-demand sync.
- **No external requests**: no Google Fonts, no CDNs, no analytics. Fonts, inline SVG icons, MathML/KaTeX and Three.js travel locally with the app.

## 16. Repository and code

```
apps/<slug>/
  index.html            static markup, info dialog
  manifest.webmanifest  generated
  sw.js                 generated
  favicon.svg  icon-192.png  icon-512.png  icon-maskable-512.png  apple-touch-icon.png
  css/app.css           app styles only (tokens + app components)
  js/main.js            entry point; js/strings.js; one concern per file
  tests/                node --test
  docs/                 MODEL.md; docs/dev/ for plans and notes
  README.md  LICENSE  CLAUDE.md
```
Repository-wide files live only at the root: `.gitignore`, `.github/workflows/`, `.claude/launch.json` (one preview server for all the labs, port 8100, mapping `/<slug>/` to `apps/<slug>/`), `package.json`. Live deploys flatten `apps/<slug>/` to `/<slug>/` so every lab loads the shared kit at `../kit/`.
- Vanilla ES modules, no build step, no runtime dependencies. (Impulse Lab keeps six classic scripts after an ES-module boot file: an accepted exception, see its CLAUDE.md.)
- Each JS file starts with `// <App> · <file>.js` and one line on what it owns.
- Formatting: Prettier defaults with `printWidth: 110`, double quotes. Physics and maths in pure modules (no DOM) with tests.
- `CLAUDE.md` in every lab starts by pointing to this file: "Follow `../../docs/DESIGN.md`."
- LICENSE: MIT, "Copyright (c) <year> Matteo Bramardi".
- No screenshots in the repository: they go stale at every visible change and each new take stays in the git history. The live lab is the picture: the root README links to every one.
- README sections: what it is · features · run locally (`node tools/dev-server.mjs` in the repository root, then `/<slug>/`) · structure · licence. Footer line "Vibecoded with Claude, with <3."

## 17. XR apps

The XR labs run in the Quest Browser and on desktop. They share:
- names, slugs, palette (the XR twin shares its 2D app's palette), favicon and icons, physics tokens, Italian/English, PWA files, repository layout and licence;
- the 2D page around the XR session follows the header rule (wordmark, info, settings);
- inside XR, panels follow the same look in 3D: flat cards, 2 px ink borders, hard offset "shadow" plane, Space Mono rendered to canvas textures, accent buttons; hit targets at least 4 cm at arm's length.
They do not follow sections 4 and 6 inside the immersive view.

Shared XR code lives in `kit/xr/` (ES modules, Three.js r128 passed in, never imported by `kit.js`); XR labs import it as `../../kit/xr/…` from `js/`, and `sync-kit` precaches it for labs with `"kind": "xr"`:
- `grab.js`: `GrabController` (one hand moves and turns, a second hand scales and turns; world pose converted back to local; no allocation per frame, so pass the same source objects every frame) and `pinchUpdate` (hysteresis);
- `hands.js`: `HandJoints`, the 25 joints of a hand as one `InstancedMesh` (one draw call), child of `renderer.xr.getHand(i)`;
- `renderer.js`: `rendererOptions` (high-performance GPU, no stencil) and `startSession` (`setSession` plus fixed foveation, which r128 has no API for);
- `window.js`: `XRWindow`, the floating window: header (tile wordmark, live value, sub-line; grabbing it moves the window), up to 4 tabs drawn like the kit's (folded corner on the open one), a 4-column body (`at(col, row, span)`, `half`, `seg`; buttons 74 px = 5.2 cm, one accent button), footer, ink grab bar (tile2 when a hand is near; one hand moves, two scale). The lab describes its items once with getters; `frame()` redraws when its `sig()` changes, `handle(src)` does ray + trigger, fingertip presses (crossing from 2.5 cm to 1.5 cm), pinches on sliders and the header, and plays the kit sound of each press. Kit sliders have a raised cap and a value sticker; they move only after 5 mm and never jump. Plots go in as areas the lab draws itself (a touch or a drag on one, by fingertip or ray, calls the lab: Fourier's spectrum and Parameter's discussion bar set f and k this way); a button can be a colour swatch. With 4 tabs they share the width of the window. Put the actions every tab needs in row 0, with the one accent button. With `hide: true` a 4 cm ✕ right of the grab bar hides the window (the menu's Window brings it back);
- `slider.js`: the kit slider, sticker, cap face and kit icons drawn on a canvas (used by `window.js`);
- `menu.js`: `XRMenu`, the palm menu and the one input map of every XR lab. The menu is a 22 cm card of six buttons: the lab's focal action (Play, Sweep; Force: Tracks), Reset (Undo for 5 s where the lab can undo it), Window (show or hide the window), Recentre, Labs (the list of XR labs, below) and Exit (held 0.6 s, a frame fills round the button). It opens when the left palm is turned up towards the eyes and looked at for 0.3 s (12 cm out of the palm, following it), or when B/Y is held (14 cm above the controller, staying there so the same ray can press it). It closes when the palm turns away or the hand is lost, on a pinch or grab, after an action (Reset and Window keep it open), on ✕ and on B/Y; it does not reopen until the palm has turned away. The hand that holds it up cannot press it: the other fingertip or a ray does. `PalmGate`, `HoldButton` and `StickMap` are the pieces (hysteresis, tap or hold, dead zone and flicks). Buttons on a controller, the same in every lab: **A/X** the focal action, **B/Y** tap Reset (Undo while it lasts), B/Y held the menu, **stick ↕** the main parameter, **stick ↔** previous or next example; the stick is left alone while the controller holds something. A lab can keep a button for itself (`buttons: { a: false }`; Force keeps A/X for zones and its stick for the tracks). Call `menu.update(now, dt, head)` after reading the sources and `menu.handle(src, now)` before the window's: while it returns a hit the lab skips that source.
- `app.js`: `XRApp`, the shell every XR lab runs in. It reads hands and controllers into one source each (`xr.SRC`: kind, handedness, position, pinch or trigger, fingertip, ray, buttons), draws the rays and the hand joints, pulses the controllers, gives the head pose, runs the page's AR / VR / "Open on a headset" buttons and the session (`inxr` on the body, the kit strings `kit.xr.ar|vr|leave|headset|fail`), builds the palm menu, places the stage and the window in front of the viewer (the window always 0.72 m to the left, turned towards the viewer: the same place in every lab) and runs one input frame in a fixed order: the menu, the menu card, the window, grabbing the window (bar or header) or the stage (the lab's `base`), the lab's own objects, the two grab controllers. The lab keeps its scene and maths and gives hooks: `place(f)`, `start(mode)`, `end()`, `grab(s)`, `move(s, dt)`, `release(s)` (true keeps a drag), `near(p)`, `after(near, dt)`, `shares(eng)` (what a second hand joins), `beforeStart(mode)` (inside the tap: unlock audio). A lab with input of its own passes `sources` and runs its own frame (Force XR: throws, the band, zones) and still gets the page, the session and the menu;
- `labs.js`: the XR labs from `apps.json` (slug, name, light colours), generated by `sync-kit` so that `kit/` never reads outside its folder. The menu's **Labs** opens a list card with one tile per lab in its own colours and All labs: a tile ends the session and opens that lab with `?xr=ar|vr`; there `XRApp` offers one big Enter AR / Enter VR button, because a browser starts an XR session only after a tap;
- `draw.js`: `XRDraw`, the shared 3D vocabulary: thick lines (`segs`, instanced cylinders), labels (sprites with a halo in the scene colour), arrows, round dots and axes (a line, round ticks without numbers, the name), all coloured by palette role; `repaint()` after a theme change.
- `adb.js`: zero-dependency WebUSB ADB reverse tunnel (`tcp:8765`) + RFC 6455 WebSocket server with packet-aligned bulk-IN reads, USB stall recovery, and Ping/Pong keepalive, lazily imported on the PC only when following a headset over USB-C (no PC install, no Meta login on the PC, no network required; never loaded on the Quest). Add `?debug=usb` to any XR lab URL for a live diagnostic overlay (`xr.usbDiag()`).
- `spectator.js`: binary pose codec (zero per-frame allocations, `int16` 0.5 mm hand joints), adaptive Quest `XRSender` (30 Hz moving / 2 Hz still, backpressure guard, dirty-checked state sync) and PC `XRSpectator` (1st-person smoothed POV and 3rd-person orbit with visor/frustum avatar, instanced hands, rays and floating `XRWindow`). Every XR lab passes `sync: { sig, get, apply, placeCamera }` to `XRApp` and calls `xr.frameSync(now, dt, frameN)` each frame. Multiple tabs/PWAs coordinate exclusive USB access via `BroadcastChannel`.

All twelve XR labs use all of it (Force XR keeps the zone menu next to the zone and its own input frame). A new XR lab starts from `template/xr` (`node tools/new-app.mjs <slug>` picks it for `"kind": "xr"`): a stage, an axis with a grabbable ball, a window with two tabs, the shell and the draw helpers, about 300 lines to replace. Tests: `tests/kit-xr.test.mjs`, `tests/kit-xr-spectator.test.mjs`.

## 18. Prototyping a new lab

1. **Cowork, any device**: start from `template/single-file.html` (the kit inlined in one file, fonts included, about 290 kB) and this document. Focus on the physics and the teaching; use only kit components; new needs get `x-` classes.
2. **Identity**: pick the name and slug, add the app to `apps.json` with a palette that passes `node tools/check-palettes.mjs`, and draw its animated `logo.svg` (§2).
3. **Claude Code**: `node tools/new-app.mjs <slug>` creates the folder from `template/` and writes its manifest and service worker; draw the lab's `logo.svg` (§2), then `node tools/logos.mjs <slug>` makes the favicon and PNG icons from it. Then port the prototype into modules, move physics into pure tested modules, and resolve every `x-` piece (section 1).
4. **Release**: `node tools/sync-kit.mjs <slug>` (refreshes the manifest and the service worker's file list and cache name), then the checklist below passes; pushing to `main` deploys after CI.

### Tools
| Command | Does |
|---|---|
| `node tools/dev-server.mjs` | local preview server on port 8100 (maps `/<slug>/` to `apps/<slug>/`) |
| `node tools/check-app.mjs <slug>` / `--all` | conformance report (§19) |
| `node tools/check-palettes.mjs [--proposed]` | hue clashes and contrast across the labs |
| `node tools/apply-palettes.mjs [--sync]` (`npm run palettes:apply`) | propagates palette tokens from `apps.json` into lab CSS, HTML and PWAs |
| `node tools/sync-kit.mjs [slug…]` | regenerates manifest and service worker (and a frozen kit copy, for labs that pin one) |
| `node tools/test-all.mjs` | runs the kit tests and every lab's tests (as CI does) |
| `node tools/new-app.mjs <slug>` | new lab from `template/` (`template/xr/` for XR labs, `template/box/` for boxes) |
| `node tools/logos.mjs [slug…]` | `favicon.svg` (the logo's still frame) and the PNG icons from `logo.svg` |
| `node tools/make-icons.mjs <slug>` | PNG icons from `favicon.svg` (macOS `sips`; called by `logos.mjs`) |
| `node tools/build-single-file.mjs [app-folder out.html]` | one-file build: the Cowork starter, or a prototype to share |
| `node --test tests/` | kit unit tests |

Existing labs are brought in line with `MIGRATION.md` (one lab per session).

## 19. Release checklist

`node tools/check-app.mjs <slug>` checks the starred items.

- [ ] ★ name, title, `aria-label`, manifest name agree with `apps.json`
- [ ] ★ favicon, icons, light + dark `theme-color`, `color-scheme` and `darkreader-lock` metas, manifest and service worker present
- [ ] ★ no external URLs in HTML, CSS or JS
- [ ] ★ loads the shared `../kit/` (or a declared frozen copy), joined `.stage.card.joined`, and `../kit/phone.css` + `initCompositions()` on tabbed labs
- [ ] ★ header has only the wordmark, `#infoBtn` and `#settingsBtn`; no `.tag-line`
- [ ] ★ no `type=number`; every `select` inside `.sel`; checkboxes only as `.chk`
- [ ] ★ `strings.js` has the same keys in `it` and `en`; `data-i18n` used in markup
- [ ] ★ storage keys start with the slug
- [ ] ★ LICENSE, README, `.gitignore`, `CLAUDE.md`, `tests/` (not `test/`)
- [ ] ★ no leftover `x-` classes
- [ ] works at 375 × 812 portrait, 812 × 375 landscape and 1440 × 900, both themes
- [ ] ★ stage controls in their places (§4): `.quick` holds only switches, one `.primary`, no tools or zoom in the toolbar (`tests/stage-controls.test.mjs`)
- [ ] nothing to read or press is under the console, also with the panel open on a phone
- [ ] the stage redraws when it is widened (L)
- [ ] sliders can be scrolled past on a phone without changing
- [ ] installs and opens offline
- [ ] Italian strings read naturally (reviewed by Matteo)

## 20. Hand tracking

A lab may use the webcam to follow the user's hands. The shared code is in `kit/hand/` (ES modules, never imported by `kit.js`). A lab that uses it has `"hands": true` in `apps.json`, and `sync-kit` then precaches `kit/hand/*.js`. The binaries in `kit/hand/vendor/` are about 17 MB and are not precached: the browser downloads them the first time the camera starts, and the service worker keeps them from then on.

- **Optional, never required.** Every activity must also work with the mouse, touch and the keyboard. The tracker treats the pointer as a hand (pressed = pinch), so one code path serves both.
- **Loaded only on request.** Nothing heavy loads until the user presses the camera button (`#camBtn`, `.primary`, icon `hand`). The button shows the loading percentage. `stop()` ends the camera and terminates the worker, which frees the model's memory.
- **Local and private.** No frame leaves the device; the Hands pane says so (`kit.hand.privacy`). There are no external requests: MediaPipe tasks-vision and the hand model are vendored (`node tools/hand-vendor.mjs [version]` updates them and their sizes).
- **Light on CPU and memory.** Detection runs in a module worker, one frame at a time: a frame that arrives while the last one is still being read is skipped, never queued. The camera runs at 640 × 480, the SIMD wasm only, GPU delegate with a CPU fallback, one hand unless the lab needs two. If the worker cannot start, detection falls back to the main thread.
- **Pieces:**
  - `tracker.js`: `HandTracker` gives each frame a list of `TrackedHand` in the lab's canvas pixels, with stable ids. Each hand has smoothed landmarks (One Euro filters), pinch with hysteresis (measured on the raw points, so it is never late), `pinchStart` / `pinchEnd`, tip and palm velocity, and the hand's axis. The camera is mirrored, and an equal-scale region of the frame maps onto the canvas, so a hand's angle on screen is its angle in the air. Errors carry a `code` (`insecure`, `denied`, `nocam`, `busy`, `load`), and each has a kit string `kit.hand.err.<code>`.
  - `pose.js`: features of the 21 landmarks: size, pinch, extended fingers, pointing, open hand, fist, axis (PCA), `screenSlope`.
  - `filters.js`: `OneEuro`, `Velocity` (least squares over a short window), `lsSlope`.
  - `ui.js`: the shared interface. `cameraButton`, `handSettings` (a pane with switches for the preview and the skeleton, smoothing low / mid / high, optional one or two hands, a status line and the privacy note; stored as `hand.*`), `cameraPreview` (`.kit-cam`, a small mirrored video in the canvas corner) and `drawHands` (an ink skeleton at 35 % plus the pinch ring).
- **Layout.** Hand settings go in their own panel tab, **Hands** (icon `hand`). The camera preview sits in the bottom-right corner of the stage. The hint teaches both the hand gesture and the pointer gesture, and its text depends on whether the camera is on.
- **Checks.** Run `node --test tests/kit-hand.test.mjs` (filters, pose and mapping on a synthetic hand) and `node tools/hand-smoke.mjs` (headless Chrome with a fake camera; `--main`, `--two`). Real hands are checked by a person in front of a webcam.

## 21. Boxes

A **box** is a small lab: one idea, one view, one panel. It stands as a game box on the shelf of a room of the landing page instead of taking a bench (`LANDING.md`, "The box shelf"), so there can be many. Everything in this document holds for it: names, wordmark, header, theme, Italian and English, PWA, repository layout, checklist. What changes is how much of it has to be written.

- **When.** A lab that needs its own instruments, several linked views or video is a full lab. An app that can be explained in one sentence and used without reading is a box. A box that grows becomes a full lab: remove `"tier"` from `apps.json`, give it a bench and an apparatus.
- **In `apps.json`**: `"tier": "box"` and `"room"` (the shelf it stands on). No `bench`. In a room whose shelf has subjects (`LANDING.md`), also `"topic"`.
- **Palette.** Boxes may share a hue with another lab: `check-palettes` checks only their contrast. Two boxes on the same shelf should still look different.
- **Start** with `node tools/new-app.mjs <slug>`, which uses `template/box/`.
- **Files**: `js/model.js` (the maths, no DOM and no import from the kit, so that Node can test it), `js/main.js` (one call to `initBox()`), `js/strings.js`, `tests/model.test.mjs`, `logo.svg`. `css/app.css` is almost empty.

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

### The Data tab
After the controls a box may have a tab **Data** (`data-tab="data"`, string `box.data`): what the view cannot say at a glance, measured. A chart (`<canvas class="boxchart" id="…">`), a table (`.boxtable` > `table.ptable`; `tr.cur` is the row of now, `tr[data-row]` can be pressed), a sentence that reads the result in plain words.

- It answers a question ("does it grow as foretold?", "how many notes are best?"); it does not repeat the readout.
- A chart or a row that can change the view does: press the chart to choose *n*, press a row to go back to that recipe.
- Attempts, places and recipes stay on the device (`store.setJSON`), can be deleted one by one or cleared with an undo, and never enter a link. Say so where it matters.
- Statistics are honest: how many attempts, how wide the spread, and "too few to tell" when it is so.
- `saveFile(name, data, type)` gives any other file (a Scala scale, for instance).

Two more modules, for any lab: `kit/tone.js` (notes, chords and samples with Web Audio, started by a gesture) and `kit/expr.js` (formulas typed by the user, compiled without `eval`).

### Style of a box
- The first sight is already something: a pattern, a curve, a chord to play; never an empty stage.
- The view answers the finger directly: what looks movable is a handle.
- **No idea tab.** The idea is in the info dialog, before "How to use it" (`<h3 data-i18n="box.idea">`): three or four short paragraphs: the question, the reason, what to look at, and something to try (`<p class="try">`). A tab is for what you use while you look at the view.
- When a box has more than one view, the views share their cursors and line up their axes, so the same instant or frequency can be found in all of them (Signal Lab).
- Credits to the app it comes from go in `CLAUDE.md`, with what was changed in the model.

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
