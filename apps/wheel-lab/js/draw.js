// Wheel Lab · draw.js
// A wheel seen from the side, turned clockwise by a (it rolls to the right), and the road under it.
export function wheel(g, x, y, R, a, { fill = "tile2", kind = "spokes", width = 2.5, hot = false, blur = 0 } = {}) {
  const px = R * g.sx;
  g.circle(x, y, R, { fill, width: hot ? width + 2.5 : width, color: hot ? "accent" : "ink" });
  if (kind === "hoop") g.circle(x, y, R * 0.8, { fill: "surface", width: width * 0.8 });
  if (kind === "hollow") g.circle(x, y, R * 0.86, { width: 1.5 });
  if (kind === "block") return;
  if (kind === "spokes") g.circle(x, y, R * 0.78, { fill: "surface", width: width * 0.8 });
  const reach = kind === "spokes" || kind === "hoop" ? 0.79 : 0.98,
    n = kind === "spokes" ? 4 : kind === "hoop" ? 3 : 1;
  if (blur) g.circle(x, y, R * reach * 0.9, { fill: "muted", width: 0, color: null, alpha: 0.3 * blur });
  for (let i = 0; i < n; i++) {
    const t = -a + (i * Math.PI) / n;
    g.line([[x - R * reach * Math.cos(t), y - R * reach * Math.sin(t)], [x + R * reach * Math.cos(t), y + R * reach * Math.sin(t)]], { width: px > 40 ? 2.5 : 1.5, alpha: 1 - 0.8 * blur });
  }
  // one spot on the rim, to follow the turning
  if (!blur) g.dot(x + R * 0.89 * Math.cos(-a - Math.PI / 2), y + R * 0.89 * Math.sin(-a - Math.PI / 2), { r: Math.max(2, px * 0.055), fill: "ink", stroke: null });
}
/** The road: a line at height 0 with marks every `gap`, for a view centred on cx. */
export function road(g, { gap = 0.5, y = 0, deep = 0.09 } = {}) {
  g.line([[g.x0 - 1, y], [g.x1 + 1, y]], { width: 3 });
  for (let i = Math.floor(g.x0 / gap); i <= g.x1 / gap + 1; i++) g.line([[i * gap, y], [i * gap - deep, y - deep]], { color: "muted", width: 1.5 });
}
