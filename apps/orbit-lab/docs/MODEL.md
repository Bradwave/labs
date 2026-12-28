# Model of Orbit Lab

## Physics notes

- Units: $\mu = GM = 1$ and planet radius $R = 1$. The circular speed at the surface is 1, the escape speed is $\sqrt2$, and a surface orbit lasts $2\pi$.
- Motion is two-dimensional in the orbit plane. The planet does not rotate.
- Integration: fourth-order Runge–Kutta with a step proportional to $r^{3/2}$, fixed tick of 0.01, no randomness and no wall-clock time in the core, so replay is exact. Energy drift is about $10^{-11}$ over 100 orbits at $e=0.9$.
- The tower is a drawing only: the ship ignores collisions with it.
- Impact is found by bisection inside the integration step, so the crash point lies on the surface.

## Teacher settings in a link

The level and the features switched on or off in the teacher panel are kept in the browser and in the link, for example `?level=2&h=0.2`.

## Known limitations

- The equal-area wedges are drawn from the recorded trail and look coarse at high speed.
- The ship cam shows the planet only when it falls inside the field of view; far from the planet it is out of frame.
- Mission goals are checked on the state being shown, so scrubbing back can satisfy or lose a goal.
- Keyboard use is complete for the thrusters and time controls, but the canvas itself is not keyboard-pannable.
- Not yet tested on a wide range of real phones and tablets.

## Ideas

- Two-dimensional $\Delta v$ planner (Hohmann transfer helper) at level 3.
- Share a flight as a link (state and thrust events).
