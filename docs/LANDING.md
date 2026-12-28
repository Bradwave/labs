# Landing page plan: "the lab"

Draft, 2026-11-09. To be built in its own session. Replaces the placeholder `index.html` (a grid of cards).

## Idea

labs.matephis.com opens on a **physics and maths laboratory seen from the side**: benches, shelves, a board, equipment everywhere. Every lab of the repository has its **station**: a piece of equipment that shows, with a small looping animation, what the lab is about. Each station carries the lab's **wordmark** (the letter tiles and the `lab` badge, as in the lab's own header) as its label, like a sign on the bench. Clicking a station opens the lab.

It should feel like walking into a room full of things to try, not like browsing a catalogue.

## Stations (first ideas, one per lab)

| Lab | Station | Animation |
|---|---|---|
| Pendulum Lab | a stand with a bob on a string | the bob swings (period matching its drawn length) |
| Carts Lab | a rail with two carts and a sensor at each end | the carts collide and bounce, a sensor light blinks |
| Impulse Lab | a force sensor with a ball, a small F(t) screen | the ball hits, the F(t) bump draws and its area fills |
| Motus 1D Lab | a cart on a track with three small graph screens | the cart moves, s–t, v–t, a–t trace in sync |
| Relative Motion Lab | a toy train with a passenger throwing a ball | the ball's path from the ground and from the train |
| Orbit Lab | a globe with a tower | a ship launched sideways falls into orbit |
| Orbit Lab XR | a VR headset on a hook next to the globe | a tiny orbit inside the lens |
| Crackler | a camera on a tripod and a falling ball | dots appear frame by frame along the fall |
| Detach Lab | a beam line with a laser and a detector screen | an atom flies off, hits the detector, a dot appears |
| Quadrature | graph paper with a blob shape | squares fill in, the counter goes up |
| Attractor Lab | a framed canvas | a fractal appears point by point |
| Metric Lab | a city map on the wall | a taxi path, a straight line and a ball in different metrics |
| Units Lab | a balance and a mountain poster | weights move, a flag climbs |
| Surface Lab XR | a 3D surface model under a lamp with a slicing plane | the plane moves, the conic section changes |
| Debt Lab | an upright cobweb board (the debt map against the diagonal) and a stack of coins | a marble steps along the cobweb to the fixed point, the coin stack (the debt) shrinks with each step |
| Condition Lab XR | the unit cube split into probability blocks (B and not B, A and not A) | conditioning on B: the not-B blocks shrink away and B stretches to fill the cube |
| Limit Lab XR | two leaning rods with an interval on each, beads flying from the first to the second | the two intervals close and open together, the beads always land inside |
| Frame Lab XR | a gold ellipse fixed to a round table under a cobalt coordinate frame | the frame turns to line up with the ellipse's axes, then turns back |

The station can borrow from the lab's animated logo (see the roadmap), but it is its own drawing: the logo is a square icon, the station is a piece of the room.

## Layout

- **Desktop:** a wide room, built as a grid of **benches** (zones): Mechanics, Motion, Space, Waves and signals (future), Geometry and numbers, Video and data, XR corner. A bench holds 2–4 stations; adding a lab means adding a station to a bench, never redrawing the room.
- **Phones:** the same benches stacked vertically (one bench per screen width, stations in a row that may scroll sideways). No zooming and panning around a big picture: it is slow and hard to use with a thumb.
- **Header:** the site wordmark, `labs` as four tiles that swing as a Newton's cradle, on threads that drop in for the swing and reel back up after it (DESIGN.md §2, landing exception): each swing, on load and on click, brings in the colours of the next lab in the room. Info and settings as every lab.
- **Opening:** the page first shows one flat colour (the landing's `--bg` in the saved theme, or the lab's own background when coming back from a lab), then the room dithers in evenly over the whole screen in 0.76 s; the wordmark swings once the room is in. Opening a lab dithers the other way, into the lab's background, from the apparatus clicked. Coming back by the lab's home link, the page returns from the browser's cache where it can and the lab's paper retreats into that same apparatus: the opening in reverse.
- **Bench names** are a section rule, like the kit's More line (`.more`): small uppercase Space Mono on the HUD glass under a 2 px `--ink` rule, at the bench's front edge. A bench is an area, so unlike the apparatus pins its name has no box and no shadow. The rule turns `--accent` on hover and on keyboard focus (a bench you flew to is not marked: its name hides while you are there). No number: only rooms are numbered (the selector, the door pin `→ 02`). Clicking a name flies to the bench.
- Below the room: a short intro, and an **"all labs" list** (text, filters by subject) for people who want to find a lab quickly or use a screen reader.

## The box shelf

Small labs (`"tier": "box"`, DESIGN.md §21) do not take a bench. In each room the bookcase left of the board is theirs: the only one of a small room, the first of the two of a large room (`bookcaseXs()` in `home/benches.js`). The one on the right of a large room stays a plain bookcase until the first is full; then it becomes the other shelf.

- **Each box is a game box**: its front is the lab's `favicon.svg` on its brand colour, so a new box needs no drawing for the landing page. Hovering pulls it out of the shelf and shows its name; a click opens it like any station.
- **The shelf has the size of the bookcase it replaces** (4 rows of 3) and adapts: a fifth row when it is needed, a fourth column in large rooms (at most 10 boxes in a small room, 15 on each of the two shelves of a large one), then the boxes go to another room of the same theme, then to a storeroom (`createLabPlan()`).
- **A bookcase with games in it, not a grid.** A row has no fixed places: the boxes stand two or more together, and the stretches between and beside them, different on every row (`MIXES` in `home/benches.js`), are packed from end to end (`fillStretch()` in `home/shelf3d.js`) with the room's own books, upright, in sets, leaning or lying flat. A piece (plant, instrument, toy: `TOPS` and `PIECES`) stands against the books or on a flat pile, never alone in an empty place; bins go at the bottom. On top, two groups, one at each end.
- **Subjects.** The boxes of a room can be listed by subject (`topics` in `ROOMS`, `home/benches.js`; for a new box `"topic"` in `apps.json`). The subjects don't change the places: the boxes, sorted by subject, take them row by row from the top, and a subject that goes on in the next row starts from the side where it was (`seat()`). The objects named in `pieces` stand near their subject.
- **One kind of name per level.** The names of the subjects look like the bench names. Where there is room they stand on the wall beside the shelf, level with their boxes, and cover nothing. Where there is not (a phone), the whole shelf shows the names of the subjects instead of those of the boxes; a press on one comes closer, and there its boxes have their names. Back goes up one level. Pointing at a box or at a subject brings the boxes of the subject a little forward; without a pointer, choosing the subject does.
- **Touch**: while the names of the boxes don't show, a tap on a box comes closer (room, shelf, subject) instead of opening a lab nobody could read the name of.
- The room of a box is `"room"` in `apps.json`. In the list below the room, boxes are listed like the other labs.

## The map of the labs

The board of every room opens the map: all the labs, pinned, and in chalk the **ideas** they share. It is another way to choose, by what a lab is about and what is close to it, beside the rooms (by kind) and the search (by name).

- **Ways in**: a press on the board, its sign ("The map"), the button beside the room selector, the key M. **Ways out**: the yellow button on the tray under the board, M, Esc, and the browser's Back (while the map is open there is an entry for it in the history, taken back when it is closed in another way). Back from a lab opened there, or a reload, comes back to the map.
- **One movement in, one out.** The camera flies to the board, slow at both ends (`fly()` in `home/main.js`), until the board fills the window, with pixels as large as the map's. There the map takes over: its board is clear until the eraser gets there, so what is wiped off is the room's own board (the marks left are that writing, smeared), the labs show behind the eraser, the frame closes around. On the way out the map stays stuck to the board, moving with the camera (`stepMapLeaving()`), while the room comes out over it through a dither (`setReveal()` in `home/pixelpass.js`). *Show in the room* for a lab of another room changes the room under the map, which then leaves that room's board. With reduced motion there is none of this.
- **The frame** is pixel art (`home/map-frame.js`), as large as the chalk's pixels: mitred wood with its grain, screws, a tray with chalks in the three colours of the lines, their dust and the eraser. The frame has the colour it has in the room (`oak`, `trim` or `bezel` in `home/themes.js`), by day and by night. The way back is on the right of the tray, under the thumb, in line with the one of the room; the eraser and the chalks are on the left.
- **Three kinds of board** (`board` in `home/themes.js`), and the map is on the one of its room. `chalk`: maths. `whiteboard`, metal and markers: physics, a sheet for each room about what is on its benches (`drawPhysicsWhiteboard()` in `home/boards.js`), and the workshop. In the physics rooms its frame is darker than the trim (`bezel`), or a white board is lost on their pale walls; in the dark theme the board is grey, with darker markers: it is not a light. `smart`: the XR studios, a screen with an app on it, one slide per studio (`home/smartboard.js`): a scene with the field of view and the time of the frames; a limit with its corridors, a linear map, a conditional probability. Its main panel moves, ten times a second, and is still with reduced motion; the screen lights the wall. There the map is the next page of the same app: nothing to wipe, the screen turns over in lit pixels from the middle (`screenPage()`), the frame is its case with the pens, the speaker and the camera (`drawCase()`), the lines have the colours of the pens and signals run along those that are lit.
- **What it links** is in `home/map-links.js`: sixteen ideas, each with its labs, its two names and where it sits (physics left, maths right). A new lab is added to the ideas it is about; until then it shows among the "New arrivals". One lab can hang on several ideas, and that is the point of the map: Impulse on forces, collisions and areas.
- **Pointing at a lab** lights its ideas and the labs that share them, and shows what it does, with *Open* and *Show in the room*. On a touch screen the first tap picks, the second opens. Dragging one pulls the others along. Pointing at an idea lights its labs. The search field lights what it finds.
- **Drawing**: the lines are pixel art (`pixelCurve()` in `home/map-art.js`: no doubled corners, steps in order), as large as the pixels of the font of the ideas, Departure Mono (3.7 kB, `home/fonts/`), which nothing else uses. The logos stay as they are everywhere else. The marks on the board stay behind: a few tones close to its colour.
- **The places** are worked out for the window (`home/map-layout.js`): same window, same map. Nothing overlaps, nothing is under the header. On a small board only the logos show, without names.
- **Cost**: the map is got ready before it is asked for, a few milliseconds at a time while nobody touches the room (`warmMap()`; not with data saving on), so the flight to the board has nothing else to do. If it is opened sooner, it is prepared a few milliseconds per frame during the flight. The room is not drawn while the map covers it, and the map draws nothing while it is still (on a smart board, while nothing is lit). The lines are written in the memory of one picture, handed to the canvas once per frame. Where the frames are long by themselves the shadows of the room follow at a third of the pace.

## Rules

- **Style:** the kit's language (tiles, 2 px ink, hard shadows, graph-paper background, Space Mono). Equipment is drawn with ink outlines and palette fills, no gradients, no realism. Each station uses its lab's palette (from `apps.json`) for its fills, so the room is colourful but every colour means "that lab".
- **Physics honesty:** animations obey the physics they show (a pendulum's period, a parabola, a closed orbit). They are decorative but never wrong.
- **Animation:** SVG with CSS keyframes (no canvas loops, no libraries). Loops of 2–8 s, gentle. Only stations on screen animate (IntersectionObserver), everything stops when the tab is hidden, and with `prefers-reduced-motion` each station shows a meaningful still frame. Hover/focus may add a small extra motion.
- **Accessibility:** each station is a link with the lab's name and one-line description (aria-label), reachable with Tab in a sensible order; the animation is `aria-hidden`.
- **Languages and theme:** Italian/English and light/dark from the kit's settings menu; stations are inline SVG so they follow the theme switch.
- **Performance:** first paint under 1 s on a school Chromebook; total page weight (SVG + CSS + JS, without fonts) under ~300 kB; no image files needed.
- **Data:** names, descriptions, palettes, subjects and the "being updated" state from `apps.json`; each station's drawing in `home/stations/<slug>.svg` (or a `station` field pointing to it). A new lab without a station still appears in the list and on a "new arrivals" shelf.

## Open questions for the session

1. Station sketches: draft all and review in one gallery, or one bench at a time?
2. Benches: the grouping above, or by school year / curriculum topic?
3. Should labs still "being updated" appear in the room, or only in the list until migrated?
4. Is the animated logo (square icon) designed before or after the stations? (Recommended: stations first, then logos derived from them.)
5. A short "what is this site" for teachers (Italian first), and credits, on the home page or in the info dialog?

## Steps for the session

1. Agree on benches and the list of stations (this table, refined).
2. Sketch the room layout on desktop and phone (static SVG), review.
3. Draw stations one bench at a time, with their animation and still frame; review in a station gallery.
4. Build `index.html` from `apps.json`: room, list, filters, header, info dialog; kit for settings, language and theme.
5. Check on desktop, phone portrait and short landscape, both themes and languages, reduced motion; measure weight and frame rate.
6. Update DESIGN.md (stations as part of a lab's identity) and MIGRATION.md (a new lab needs a station).
