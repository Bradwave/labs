// Labs kit · xr/renderer.js
// Impostazioni del renderer per il Quest (DESIGN.md §17). Three r128 non ha renderer.xr.setFoveation:
// la foveazione fissa si imposta sul baseLayer che setSession crea.

// opzioni per new THREE.WebGLRenderer: GPU ad alte prestazioni e niente stencil (nessuna app lo usa; con
// l'MSAA risparmia banda di memoria sulla GPU a tile del Quest). Le opzioni dell'app hanno la precedenza.
export function rendererOptions(opts) {
  return Object.assign({ powerPreference: "high-performance", stencil: false }, opts || {});
}

// al posto di renderer.xr.setSession(session): poi foveazione fissa (0 = nessuna, 1 = massima) se c'è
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
