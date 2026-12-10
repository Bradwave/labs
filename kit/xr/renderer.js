// Labs kit · xr/renderer.js
// Renderer settings for the Quest (DESIGN.md §17). Three r128 has no renderer.xr.setFoveation: fixed foveation is
// set on the baseLayer that setSession creates.

// options for new THREE.WebGLRenderer: the high-performance GPU and no stencil (no lab uses one; with MSAA it saves
// memory bandwidth on the Quest's tiled GPU). The lab's own options win.
export function rendererOptions(opts) {
  return Object.assign({ powerPreference: "high-performance", stencil: false }, opts || {});
}

// instead of renderer.xr.setSession(session): then fixed foveation (0 none, 1 most) where the browser has it
export async function startSession(renderer, session, opts) {
  opts = opts || {};
  await renderer.xr.setSession(session);
  setFoveation(session, opts.foveation === undefined ? 1 : opts.foveation);
}

export function setFoveation(session, level) {
  const bl = session && session.renderState && session.renderState.baseLayer;
  if (bl && "fixedFoveation" in bl) bl.fixedFoveation = level;
  return !!(bl && "fixedFoveation" in bl);
}
