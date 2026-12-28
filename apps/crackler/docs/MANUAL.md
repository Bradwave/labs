# Using Crackler

The full manual, until the guides inside the lab cover it.

## Step by step

1. **Open video** (or **Test clip**, a ball in free fall with a known g). The dialog shows how much memory the frames need; trim the clip or lower the width if it is over budget. Loading takes about as long as the video lasts and the tab must stay in front.
2. **Clip** tab: choose the first and last frame, the step, and the frame where t = 0.
3. **Calibration** tab: *Place stick* and click the two ends of something of known length, then type the length. Move the origin and turn the axes if you need to (for an inclined plane, *Along the stick*). Drag the handles in the *Calibrate* tool to adjust.
4. **Mark** the object in each frame. The next frame appears by itself. On a phone a magnifier shows above your finger: slide to fine-tune, lift to confirm.
5. **Tracks** tab: add more point masses (colour, marker, mass), show or hide each, and choose the smoothing for velocity and acceleration. Smoothing "none" uses plain differences between neighbouring points; larger values fit a parabola to the points within ± that many points, which hides noise but also quick real changes.
6. **Table** tab: choose columns (n, t, x, y, v<sub>x</sub>, v<sub>y</sub>, v, a<sub>x</sub>, a<sub>y</sub>, a, kinetic energy), click a row to go to its frame, copy it into a spreadsheet (decimal comma in Italian) or download a CSV.
7. **Plot** tab: any quantity against any other, up to four on the vertical axis, automatic or typed limits. Tap or drag over the plot to jump to that frame.
8. **Plot tools** (buttons under the plot):
   - **Slope**: *Tangent* (tap or drag on the plot: a straight line is fitted to the point and its neighbours; choose how many) or *Two points* (tap one, then the other, or drag between them). The value is shown with its unit, for example the slope of v<sub>y</sub>(t) in m/s².
   - **Area**: drag across the plot to choose a range. The shaded area between the curve and y = 0 is the trapezoid sum over the data points, with its unit: the area under v(t) is the displacement, in m.
   - **Fit**: linear, polynomial (degree 2–6), exponential, power law, or your own formula such as `A*exp(-k*x)` (x is the horizontal quantity, any other name is a parameter). *Automatic* finds the best values and shows the equation, R², the uncertainty of each parameter and its unit. *Manual sliders* lets you move the parameters yourself and watch R² change; *Fit starting from these values* then refines them. Drag across the plot first to fit only a range of points.
   - The tools treat the chosen series as y(x). With several series, pick one in the *Series* menu.
9. **Tracks** tab, more tools:
   - *Kinds of track:* **Centre of mass** (weighted by the masses of the point masses you pick; computed, nothing to click), **Vector** (click tail then head in each frame, or attach the tail to a point mass and click only the head; columns V<sub>x</sub>, V<sub>y</sub>, V, θ) and **Vector sum**.
   - **Automatic tracking:** mark the object once, set the pattern size, search distance and match threshold, press *Track*. It follows the pattern frame by frame (normalised cross-correlation, sub-pixel) and stops where the match is too weak; correct that point by hand and run again. The boxes show on the video while the section is open.
   - **Measuring tools:** tape (length), protractor (angle) and circle fitter (centre and radius of a circle through the points of a point mass, e.g. circular motion). Drag their points with the *Calibrate* tool. For an angle against time use a vector from the pivot to the object and plot its angle θ.
10. **Calibration** tab, corrections (each in a foldable section):
   - **Perspective:** click the four corners of a rectangle of known size lying in the plane of the motion, type its width and height. Coordinates are mapped by a homography to that plane. **It is valid only for motion in that plane**: anything moving towards the camera or in another plane is measured wrongly. Only the coordinates are corrected, never the video.
   - **Lens distortion:** radial model r<sub>d</sub> = r<sub>u</sub>(1 + k<sub>1</sub>r<sub>u</sub>² + k<sub>2</sub>r<sub>u</sub>⁴), with r in units of half the image diagonal. Type k<sub>1</sub>, k<sub>2</sub>, or click points along lines that should be straight and press *Estimate k₁*.
   - **Camera motion:** if the camera moved, mark something fixed in the scene with a point mass and choose it as the reference; a second reference also corrects rotation. The calibration lives at the chosen base frame.
11. **Table** tab → **Custom columns:** define parameters (name, value, unit) and columns from formulas, for example `0.5*m*v^2`. Formulas can use the quantities of the track (`t x y vx vy v ax ay a ek Vx Vy V Va`), parameters, earlier columns by name and other tracks as `x_B`. New columns appear in the table and in the plot's axis choices.
12. **Models** (Tracks tab → *Add* → Analytic particle or Dynamic particle):
   - **Analytic particle:** type x(t) and y(t), for example `x0 + v0*t` and `-0.5*g*t^2`. It is drawn on the video at the time of each frame, and appears in the table and plots like any track (velocity and acceleration are exact, not smoothed).
   - **Dynamic particle:** type the force components F<sub>x</sub>, F<sub>y</sub> (functions of `t x y vx vy m` and your parameters) and the initial values, choose **Euler** or **RK4**, and compare with a measured track in the plots. *Initial values from this track at this frame* copies position and velocity from a measured track. Examples (free fall, spring, fall with drag) fill in formulas and parameters. With a small step Euler and RK4 agree; with a large one Euler visibly drifts, which is a good lesson in itself.
   - Parameters are the ones of the Table tab (Custom columns): a parameter called `m` replaces the track's mass in the force formulas.
13. **Arrows, trails and labels** (Tracks tab → *Arrows, trails and labels*): velocity, acceleration and net force (m·a) arrows for point masses, centres of mass and model particles, with a size slider for each; trails (all or the last N frames); labels with the values. **Save picture** (also the camera button under the video) exports the current frame with all overlays as a PNG of about 1280 px, with an optional time stamp; handles and boxes are not included.
14. **Clip** tab → **Project**: save your points, calibration and settings as a small `.crackler.json` file (the video is not included). To continue later, load the project, then open the same video: the load dialog repeats the saved trim and size so frame numbers match.

Keys: arrows step (Shift: 10 frames), Space plays, Home and End jump, `M` mark, `C` calibrate, `V` move the view, `N` new track, `1`–`5` tabs, `+` `-` zoom, `F` fit the view, `G` save the frame as a picture, Del deletes the point, Esc cancels a point, Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes, Ctrl/Cmd+S saves the project, Ctrl/Cmd+O opens a video, `?` opens the help. Shortcuts live in `js/ui/shortcuts.js` (plus the arrows in `transport.js`). Mouse wheel zooms, right button drags; two fingers pinch and pan.

## Good footage

Fixed camera, object moving in a plane facing the camera, something of known length in that plane, good light (short shutter). Slow-motion clips work well.

## Limits

- Perspective correction is a flat-plane model. Lens correction is a two-term radial model estimated from straight lines, not a full camera calibration. Camera-motion correction handles shift (and rotation with a second reference), not zoom or tilt.
- Arrow lengths are relative (the longest arrow is a seventh of the picture, times the size slider), not in physical units; the values are in the labels.
- Template matching works on grey levels; it can lose objects that rotate a lot, change size fast, or are occluded. Check the result by playing the video with the marks shown.

- Frames are held uncompressed in memory (about 0.9 MB at 640×360). Defaults: 640 px width, 200 MB budget on phones, up to 800 MB on desktop; adjustable in the load dialog.
- Frame capture needs `requestVideoFrameCallback` (Chrome, Edge, Safari 15.4+, Firefox 132+) and a visible tab.
- Undo covers clip, calibration (including lens, perspective and camera settings), tracks, measuring tools, custom columns, smoothing and the fit/range on the plot, not the view (open tabs, plot axes). It starts afresh when you load another video.
- Autosave keeps work in this browser's storage (see above). It is per browser and device, and clearing site data removes it.
