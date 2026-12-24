# The stage: the view is the card

Why the controls of the main view are where they are. Applied in kit 1.1.0 to every lab with a stage; the rules are in
`docs/DESIGN.md` §4. This page keeps the reasons.

## What was wrong

- Controls sat above and below the view, so there was no single place to look for one.
- Switches (show the forces) and commands (play, zoom) looked the same.
- The numbers were in one place, and the arrows they measure were switched on in another.
- Tabs for the views say that there is another one, but not what it shows.
- In the last mockup everything was on the view, but in boxes inside boxes: card, frame, console, group, button. It broke at 1280×720, and the legend was the heaviest thing on the screen.

## The layout

The view fills its card to the edge. The card's own border and shadow are the only frame. Each side of it has one job:

| Side | What | The question it answers |
| --- | --- | --- |
| Left | small pictures of the other views, then the tools | where do I look from, and what does my hand do? |
| Right | the legend: numbers and what is shown | what am I looking at? |
| Bottom | the console: play, step, reset, speed, time, zoom and fit | what happens now? |

A lab has only the parts it needs: Zeta and Pendulum have no tools, Crackler has no other view.

**Tools are a palette, not a part of the bar.** Epicycle's bar had 14 buttons in a row, because it mixed running time with what the pointer does. Draw, select, erase, move, undo and redo are now a column on the left, as in drawing programs. Crackler's console went from two rows to one. Zoom in and out have no button any more, as in the other labs: the wheel, a pinch, + and − do it, and fit stays.

**Epicycle's slider is on the console**, like Orbit's time: the number of circles N, or the frequency n in the winding view. The panel keeps the exact value. A number shown beside a slider is not repeated in the legend.

**One raised button.** The main action (Play, Launch, Next zero) stands alone, in the lab's colour, with the hard shadow. It is the only thing on the view that has one, so the shadow means "press this first". Everything else is one flat strip, with thin lines between the groups. On a dark view the shadow turns white.

**Orbit's main button says Launch** until the ship is flying, then it is Pause. The second Launch in the panel is gone.

**The legend** shows the numbers and the switches that are on. The others are behind "7 more". The folded corner says that the sheet folds.

**One press folds everything.** Press the numbers, or the corner, and all that lies on the view folds to what you would miss most: the first two numbers, the tool in use, the names of the other views. Press again and it opens. Folded, everything still works: the tool opens the other tools and folds again when you choose one, a name shows its picture when you point at it, and pressing it changes view. On a phone with the panel open the view starts folded. It is one state for all, so there is one thing to learn and no button in a bar. The console never folds.

A switch you have just turned off stays in place until the pointer leaves, in case it was a mistake.

**The pictures** are printed as a dither in the lab's own colours: the paper and ink of the theme, and the colours the view is drawn with (blue liquid, purple winding, the pink and blue series). A coloured line never turns black, or white in the dark. They move with the lab, ten times a second, and stop when it is paused. Point at one and it is in full colour, at full speed. One picture takes 2 to 3 ms to redraw on this Mac and about 9 ms with the processor slowed six times. At ten a second the labs keep 60 frames a second in both cases. Redrawing at every frame, Pendulum fell to 50 on the slow one. Press it and the view on screen breaks up into dots, from the picture outwards, with a front in the colour of the page, and leaves the new one. Nothing slides or grows. In Pendulum the camera flies from one view to the other, as it does today. With reduced motion the view just changes.

**Messages have one place**, over the console: first the hint, which goes when you act on the view, then the lab's messages and Orbit's note on how the flight ended. They used to land on the numbers.

**While you drag**, only what the pointer comes close to fades. The numbers stay readable.

**Axes stay in sight.** Zeta's console sits above its bottom axis. Sequence's plot and Crackler's video end above the console, so that the ruler in the video can be clicked.

**Narrow views and phones** keep the same places. The console is as wide as what it holds. With a time slider it takes two lines, and the main button is as tall as both. Zoom in and out give way to pinch and the wheel; fit stays. When the panel is open and the view is low, it starts folded.

## Weak points

- Each lab has to be told how much room the console takes, so that its drawing stays clear of it.
- Sequence and Series have three pictures, and they cover some of the numbers on the vertical axis.
- With the panel open on a phone, the console alone takes two lines of a low view.
- In the first second or two on a phone, the panel shows and folds by itself, and a tap on a tab in that moment is undone. It did this before too.
