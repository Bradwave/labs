# How Quadrature counts

- **Automatic count.** Every grid square is classified with its exact coverage:
  - $A_{min}$: squares fully inside the shape
  - $A_{border}$: squares crossed by the border
  - $A_{max} = A_{min} + A_{border}$
  - $\bar A = (A_{min} + A_{max})/2$, $\delta = (A_{max} - A_{min})/2$, result $\bar A \pm \delta$
  - $A_{est}$: inside squares plus border squares covered at least as much as a chosen threshold (50% by default)
- **Manual mode.** The view zooms to each border square in turn and the student decides whether to count it. Borderline squares (coverage below 5% or above 95%) also ask whether they belong to $A_{min}$ or $A_{max}$. At the end, crosses mark disagreements with the automatic count.
- **Series.** Repeat the measurement with the shape shifted and rotated under the grid. Table, mean, standard deviation, $\sigma/\sqrt N$, semi-dispersion, histogram with a Gaussian of the same mean and $\sigma$, dot strip, CSV export to the clipboard.

## How the counting works

Each ring of the shape is walked edge by edge across the grid (Amanatides–Woo traversal) to find the squares the border crosses. For each of those, every ring is clipped to the square (Sutherland–Hodgman) and the signed areas are summed, holes counting negatively, which gives the exact covered fraction. Squares the border does not touch are classified by a scanline even-odd test on their centres.
