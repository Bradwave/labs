# Model of Metric Lab

## Metrics

| Metric | Definition |
| --- | --- |
| Manhattan ($L_1$) | $\lvert\Delta x\rvert + \lvert\Delta y\rvert$ |
| Euclidean ($L_2$) | $\sqrt{\Delta x^2 + \Delta y^2}$ |
| Chebyshev ($L_\infty$) | $\max(\lvert\Delta x\rvert, \lvert\Delta y\rvert)$ |
| Minkowski ($L_p$) | $(\lvert\Delta x\rvert^p + \lvert\Delta y\rvert^p)^{1/p}$, with adjustable $p$ |
| Discrete | $0$ if $A = B$, otherwise $1$ |
| Railway (SNCF) | $\lvert AB\rvert$ if $A$, $B$ and the hub $H$ are collinear, otherwise $\lvert AH\rvert + \lvert HB\rvert$ |
| Polygonal norm | $\max_k\, v\cdot u_k$: the unit ball is a regular polygon with an even number of sides |

## Key idea

A locus is the zero set of a scalar field $F(P)$, for example $F = d(P,A) - d(P,B)$ for the bisector. The field is sampled on a pixel grid, curves come from marching squares, and a region is detected when whole cells have $F = 0$ exactly. The same machinery draws every locus, ball, metric interval and intersection.
