# Torque Lab · the model

- **Particles** (Pair, Particles): each follows F = ma. A link is a stiff damped spring along the line that joins its two ends, with opposite forces on them. This is the only assumption beside Newton's laws: internal forces are equal, opposite and **central**. From it the internal torques cancel in pairs, so only outside torque changes L. Integration at 1/4000 s; a "rigid" link shakes at 300 rad/s and is damped.
- **Outline**: the same shape moved by the total force and by τ = Iα, with I = Σmr² of the same particles. The tests hold the two within a few parts per thousand.
- **Discs** are concentric rings (`kit/particles.js`), each particle standing for an equal patch, linked to its two neighbours in the ring and to the two nearest inside.
- **A pin** pulls the particles near it along lines that pass through it, so it has no torque about itself.
- **Push**: a plate of 3 kg, seen from above, on a pin without friction. I = M(a² + b²)/12 + Mh².
- **Balance**: torques m·g·x about the support; the bat has its mass spread as the square of its radius.
- **Drop**: a = (mgr − rub)·r/(I + mr²), T = m(g − a). The measured I comes from the time of fall: I = mr²(gt²/2h − 1).
