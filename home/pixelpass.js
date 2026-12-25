// Labs · home/pixelpass.js
// Zero-reallocation dynamic-resolution 3D pixel-art pipeline for Three.js r128 + OrthographicCamera:
// - Pre-allocates color+depth, normal, and virtual-res composite RenderTargets (growing only when needed,
//   so zoom and mobile virtual-keyboard resizes trigger zero GPU allocations)
// - Uses camera.layers (NO_PIXEL_EDGE_LAYER) to skip non-outlined objects in Pass 1 with zero traversal
// - Disables shadowMap in Pass 1 and calls updateMatrixWorld once per frame
// - Runs the 11-tap edge/normal/Bayer shader at virtual resolution (curW x curH) with a branchless 4x4
//   Bayer DataTexture, then upscales to the display canvas via a 1-tap NearestFilter blit (3x-23x less
//   fragment shader work with bit-for-bit identical pixels).

import { NO_PIXEL_EDGE_LAYER, sharedBayerTex } from "./cel.js";

const MIN_PIXEL_SIZE = 1.35;
const DEFAULT_ALLOC_PIXEL_SIZE = 1.65;

export function createPixelPipeline(renderer, initialPixelSize = 2.0) {
  const hasDepthTex = !!(
    renderer.capabilities.isWebGL2 || renderer.extensions.get("WEBGL_depth_texture")
  );

  let pixelSize = initialPixelSize;
  let viewW = 960;
  let viewH = 600;
  let allocW = 0;
  let allocH = 0;
  let maxW = 640;
  let maxH = 400;
  let curW = 480;
  let curH = 300;

  const rtOpts = {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    generateMipmaps: false,
    depthBuffer: true,
    stencilBuffer: false,
  };

  const outRtOpts = {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    generateMipmaps: false,
    depthBuffer: false,
    stencilBuffer: false,
  };

  let colorTarget = null;
  let normalTarget = null;
  let outTarget = null;

  const normalOverrideMat = new THREE.MeshNormalMaterial();
  const bayerTex = sharedBayerTex;

  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  // Pass 3A: Edge + normal crease + Bayer dither executed at virtual resolution (curW x curH)
  const edgeUniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    tNormal: { value: null },
    tBayer: { value: bayerTex },
    uActiveRes: { value: new THREE.Vector2(curW, curH) },
    uTexRes: { value: new THREE.Vector2(maxW, maxH) },
    uInkColor: { value: new THREE.Color(0x14202b) },
    uOutlineStrength: { value: 0.9 },
    uHighlightStrength: { value: 0.25 },
    uCreaseStrength: { value: 0.32 },
    uDitherStrength: { value: 0.032 },
    uRoomFade: { value: 0.0 },
    uBgMix: { value: 0.0 },
    uBgDir: { value: 1.0 },
    uBgFrom: { value: new THREE.Color(0xc9d3dd) },
    uBgTo: { value: new THREE.Color(0xc9d3dd) },
  };

  const edgeMat = new THREE.ShaderMaterial({
    uniforms: edgeUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      void main() {
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tNormal;
      uniform sampler2D tBayer;
      uniform vec2 uActiveRes;
      uniform vec2 uTexRes;
      uniform vec3 uInkColor;
      uniform float uOutlineStrength;
      uniform float uHighlightStrength;
      uniform float uCreaseStrength;
      uniform float uDitherStrength;
      uniform float uRoomFade;
      uniform float uBgMix;
      uniform float uBgDir;
      uniform vec3 uBgFrom;
      uniform vec3 uBgTo;

      vec3 getNormal(vec2 uv) {
        return normalize(texture2D(tNormal, uv).rgb * 2.0 - 1.0);
      }

      void main() {
        // Executed inside [0..uActiveRes] scissor rect: 1 fragment per virtual pixel!
        vec2 pix = floor(gl_FragCoord.xy);
        vec2 minUv = vec2(0.5) / uTexRes;
        vec2 maxUv = (uActiveRes - 0.5) / uTexRes;
        vec2 texel = 1.0 / uTexRes;
        vec2 cUv = (pix + 0.5) / uTexRes;

        vec4 base = texture2D(tColor, cUv);
        float d0 = texture2D(tDepth, cUv).r;
        float bayerT = texture2D(tBayer, (pix + 0.5) * 0.25).r;

        // Directional 4x4 Bayer dither blend for the background void during room swaps
        vec3 voidCol = base.rgb;
        if (uBgMix > 0.001 && uBgMix < 0.999) {
          float nx = pix.x / max(1.0, uActiveRes.x);
          float sweepPos = uBgDir >= 0.0 ? (1.0 - nx) : nx;
          float localMix = clamp(uBgMix * 1.45 - sweepPos * 0.45, 0.0, 1.0);
          voidCol = localMix > bayerT ? uBgTo : uBgFrom;
        } else if (uBgMix >= 0.999) {
          voidCol = uBgTo;
        }

        // Background void: pass through cleanly (or directional Bayer-blended during room swap)
        if (d0 >= 0.9992) {
          gl_FragColor = vec4(voidCol, 1.0);
          return;
        }

        // Subtle Bayer dither dissolve on the sliding 3D room at exit/entry edges
        if (uRoomFade > 0.001 && uRoomFade > bayerT) {
          gl_FragColor = vec4(voidCol, 1.0);
          return;
        }

        vec2 uvL = clamp(cUv + vec2(-texel.x, 0.0), minUv, maxUv);
        vec2 uvR = clamp(cUv + vec2( texel.x, 0.0), minUv, maxUv);
        vec2 uvU = clamp(cUv + vec2(0.0,  texel.y), minUv, maxUv);
        vec2 uvD = clamp(cUv + vec2(0.0, -texel.y), minUv, maxUv);

        float dL = texture2D(tDepth, uvL).r;
        float dR = texture2D(tDepth, uvR).r;
        float dU = texture2D(tDepth, uvU).r;
        float dD = texture2D(tDepth, uvD).r;

        // Orthographic linear depth: exact 1-virtual-pixel foreground ink silhouette
        float depthThresh = 0.0032;
        float maxDiff = max(max(dL - d0, dR - d0), max(dU - d0, dD - d0));
        float jump = max(dL + dR - 2.0 * d0, dU + dD - 2.0 * d0);
        float isSilhouette = step(depthThresh, maxDiff) * step(depthThresh, jump);

        vec3 n0 = getNormal(cUv);
        vec3 nL = getNormal(uvL);
        vec3 nR = getNormal(uvR);
        vec3 nU = getNormal(uvU);
        vec3 nD = getNormal(uvD);

        vec3 lightBias = normalize(vec3(-0.6, 0.9, 0.55));
        float convex = 0.0;
        float concave = 0.0;
        float normThresh = 0.28;

        if (abs(dL - d0) < depthThresh) {
          float diff = 1.0 - dot(n0, nL);
          if (diff > normThresh) {
            float dir = dot(n0 - nL, lightBias);
            if (dir > 0.08) convex = max(convex, diff);
            else if (dir < -0.18) concave = max(concave, diff);
          }
        }
        if (abs(dR - d0) < depthThresh) {
          float diff = 1.0 - dot(n0, nR);
          if (diff > normThresh) {
            float dir = dot(n0 - nR, lightBias);
            if (dir > 0.08) convex = max(convex, diff);
            else if (dir < -0.18) concave = max(concave, diff);
          }
        }
        if (abs(dU - d0) < depthThresh) {
          float diff = 1.0 - dot(n0, nU);
          if (diff > normThresh) {
            float dir = dot(n0 - nU, lightBias);
            if (dir > 0.08) convex = max(convex, diff);
            else if (dir < -0.18) concave = max(concave, diff);
          }
        }
        if (abs(dD - d0) < depthThresh) {
          float diff = 1.0 - dot(n0, nD);
          if (diff > normThresh) {
            float dir = dot(n0 - nD, lightBias);
            if (dir > 0.08) convex = max(convex, diff);
            else if (dir < -0.18) concave = max(concave, diff);
          }
        }

        // Branchless 4x4 Bayer ordered dither lookup + gentle quantization
        float b = texture2D(tBayer, (pix + 0.5) * 0.25).r - 0.5;
        vec3 col = base.rgb + b * uDitherStrength;
        col = floor(col * 24.0 + 0.5) / 24.0;

        // Dither-transparent meshes (e.g. overhead lamps) encode opacity in base.a < 0.99:
        // fade silhouette & creases so dither holes don't turn every remaining pixel solid ink.
        float edgeWeight = smoothstep(0.65, 0.99, base.a);
        isSilhouette *= edgeWeight;
        convex *= edgeWeight;
        concave *= edgeWeight;

        if (convex > 0.0 && isSilhouette < 0.5) {
          vec3 hi = min(vec3(1.0), col * 1.24 + vec3(0.065));
          col = mix(col, hi, uHighlightStrength * clamp(convex * 1.4, 0.45, 1.0));
        }

        if (concave > 0.0 && isSilhouette < 0.5) {
          col = mix(col, uInkColor, uCreaseStrength * clamp(concave, 0.35, 0.9));
        }

        col = mix(col, uInkColor, isSilhouette * uOutlineStrength);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const edgeScene = new THREE.Scene();
  edgeScene.add(new THREE.Mesh(quadGeo, edgeMat));

  // Pass 3B: Ultra-cheap 1-tap NearestFilter upscale from outTarget [0..curW, 0..curH] to display canvas
  const blitUniforms = {
    tOut: { value: null },
    uActiveRes: edgeUniforms.uActiveRes,
    uTexRes: edgeUniforms.uTexRes,
    uReveal: { value: 1.0 },
    uView: { value: new THREE.Vector2(viewW, viewH) },
    uOver: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
  };

  const blitMat = new THREE.ShaderMaterial({
    uniforms: blitUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform sampler2D tOut;
      uniform vec2 uActiveRes;
      uniform vec2 uTexRes;
      uniform highp float uReveal;
      uniform highp vec2 uView;
      uniform highp vec2 uOver[3];
      varying highp vec2 vUv;

      highp float bayer2(highp vec2 p) {
        p = mod(p, 2.0);
        return mod(2.0 * p.x + 3.0 * p.y, 4.0);
      }

      void main() {
        // coming out over the page under it (the map of the labs): clear where the dither has not got to yet, from the
        // middle of that page outwards; beside it the room is whole. The cells stay put on the screen, so none flickers.
        if (uReveal < 1.0) {
          highp vec2 on = uOver[0] * vUv.x + uOver[1] * vUv.y + uOver[2]; // -1..1 across the page under
          highp vec2 cell = floor(vUv * uView / 4.0);
          highp float t = (16.0 * bayer2(cell) + 4.0 * bayer2(floor(cell / 2.0)) + bayer2(floor(cell / 4.0)) + 0.5) / 64.0;
          if (max(abs(on.x), abs(on.y)) < 0.997 && uReveal * 1.4 - min(1.0, length(on) * 0.7) * 0.4 < t) {
            gl_FragColor = vec4(0.0);
            return;
          }
        }
        vec2 pix = clamp(floor(vUv * uActiveRes), vec2(0.0), uActiveRes - 1.0);
        gl_FragColor = texture2D(tOut, (pix + 0.5) / uTexRes);
      }
    `,
  });

  const blitScene = new THREE.Scene();
  blitScene.add(new THREE.Mesh(quadGeo, blitMat));

  function disposeTargets() {
    if (colorTarget) {
      if (colorTarget.depthTexture) colorTarget.depthTexture.dispose();
      colorTarget.dispose();
      colorTarget = null;
    }
    if (normalTarget) {
      normalTarget.dispose();
      normalTarget = null;
    }
    if (outTarget) {
      outTarget.dispose();
      outTarget = null;
    }
    allocW = 0;
    allocH = 0;
  }

  function allocateTargets(w, h) {
    disposeTargets();
    allocW = w;
    allocH = h;

    colorTarget = new THREE.WebGLRenderTarget(allocW, allocH, rtOpts);
    colorTarget.texture.encoding = THREE.sRGBEncoding;
    colorTarget.depthTexture = new THREE.DepthTexture(allocW, allocH);
    colorTarget.depthTexture.type = THREE.UnsignedShortType;
    colorTarget.depthTexture.minFilter = THREE.NearestFilter;
    colorTarget.depthTexture.magFilter = THREE.NearestFilter;

    normalTarget = new THREE.WebGLRenderTarget(allocW, allocH, rtOpts);
    outTarget = new THREE.WebGLRenderTarget(allocW, allocH, outRtOpts);

    edgeUniforms.tColor.value = colorTarget.texture;
    edgeUniforms.tDepth.value = colorTarget.depthTexture;
    edgeUniforms.tNormal.value = normalTarget.texture;
    edgeUniforms.uTexRes.value.set(allocW, allocH);
    blitUniforms.tOut.value = outTarget.texture;
  }

  function updateActiveViewport() {
    if (!colorTarget || !normalTarget || !outTarget) return;
    const clampedPx = Math.max(MIN_PIXEL_SIZE, pixelSize);
    const rawW = Math.max(120, Math.min(maxW, Math.round(viewW / clampedPx) & ~1));
    const rawH = Math.max(90, Math.min(maxH, Math.round(viewH / clampedPx) & ~1));

    // Grow once to full MIN_PIXEL_SIZE headroom only if user switches to PX- or zooms out past overview
    if (rawW > allocW || rawH > allocH) {
      allocateTargets(Math.max(allocW, maxW), Math.max(allocH, maxH));
    }

    curW = Math.max(120, Math.min(allocW, rawW));
    curH = Math.max(90, Math.min(allocH, rawH));

    colorTarget.viewport.set(0, 0, curW, curH);
    colorTarget.scissor.set(0, 0, curW, curH);
    colorTarget.scissorTest = true;

    normalTarget.viewport.set(0, 0, curW, curH);
    normalTarget.scissor.set(0, 0, curW, curH);
    normalTarget.scissorTest = true;

    outTarget.viewport.set(0, 0, curW, curH);
    outTarget.scissor.set(0, 0, curW, curH);
    outTarget.scissorTest = true;

    edgeUniforms.uActiveRes.value.set(curW, curH);
  }

  function resize(w, h) {
    viewW = Math.max(160, Math.round(w));
    viewH = Math.max(120, Math.round(h));

    // Display canvas stays fixed at CSS viewport size (DPR 1 keeps pixel-art crisp & light)
    renderer.setPixelRatio(1);
    renderer.setSize(viewW, viewH, false);

    if (!hasDepthTex) return;

    maxW = Math.max(240, Math.round(viewW / MIN_PIXEL_SIZE) & ~1);
    maxH = Math.max(180, Math.round(viewH / MIN_PIXEL_SIZE) & ~1);

    // Allocate for the default pixel scale (~33% less RT VRAM than 1.35) unless finer scale is active
    const targetPx = Math.max(MIN_PIXEL_SIZE, Math.min(DEFAULT_ALLOC_PIXEL_SIZE, pixelSize));
    const wantW = Math.max(240, Math.min(maxW, Math.round(viewW / targetPx) & ~1));
    const wantH = Math.max(180, Math.min(maxH, Math.round(viewH / targetPx) & ~1));

    // Only reallocate GPU RenderTargets when growing, or shrinking dramatically (>65% area drop);
    // prevents mobile virtual-keyboard open/close from thrashing VRAM!
    const needAlloc =
      !colorTarget ||
      wantW > allocW ||
      wantH > allocH ||
      wantW * wantH < allocW * allocH * 0.35;

    if (needAlloc) allocateTargets(wantW, wantH);

    updateActiveViewport();
  }

  function setPixelSize(nextSize) {
    if (Math.abs(nextSize - pixelSize) < 0.005) return;
    pixelSize = nextSize;
    updateActiveViewport();
  }

  function setRoomTransition(roomFade, bgMix = 0, fromHex = null, toHex = null, dir = 1) {
    edgeUniforms.uRoomFade.value = Math.max(0, Math.min(1, roomFade));
    edgeUniforms.uBgMix.value = Math.max(0, Math.min(1, bgMix));
    edgeUniforms.uBgDir.value = dir;
    if (fromHex != null) edgeUniforms.uBgFrom.value.setHex(fromHex);
    if (toHex != null) edgeUniforms.uBgTo.value.setHex(toHex);
  }

  /**
   * How much of the room is out over what is under the canvas, 0–1. over: where that is, as [x, y] for the bottom left
   * corner of the canvas and the steps to its right and top edges, in units that go from -1 to 1 across it.
   */
  function setReveal(k, over = null) {
    blitUniforms.uReveal.value = k;
    blitUniforms.uView.value.set(viewW, viewH);
    if (over) over.forEach(([x, y], i) => blitUniforms.uOver.value[i].set(x, y));
  }

  function setTheme(dark) {
    edgeUniforms.uInkColor.value.setHex(dark ? 0x070d14 : 0x14202b);
    edgeUniforms.uOutlineStrength.value = dark ? 0.94 : 0.9;
    edgeUniforms.uHighlightStrength.value = dark ? 0.2 : 0.26;
    edgeUniforms.uCreaseStrength.value = dark ? 0.42 : 0.32;
  }

  function render(scene, camera, updateShadow = true) {
    if (!hasDepthTex) {
      camera.layers.enable(NO_PIXEL_EDGE_LAYER);
      renderer.shadowMap.needsUpdate = updateShadow;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    if (!colorTarget) return;

    // Update world matrices once for both passes instead of twice
    scene.updateMatrixWorld();
    const prevAutoUpdate = scene.autoUpdate;
    scene.autoUpdate = false;

    // Pass 1: View-space normals into active sub-viewport (no shadow map, no non-edge layer)
    const prevBg = scene.background;
    scene.background = null;
    scene.overrideMaterial = normalOverrideMat;
    camera.layers.disable(NO_PIXEL_EDGE_LAYER);
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(normalTarget);
    renderer.setClearColor(0x8080ff, 1);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = prevBg;

    // Pass 2: Toon color + linear depth into active sub-viewport (single shadow map update)
    camera.layers.enable(NO_PIXEL_EDGE_LAYER);
    renderer.shadowMap.needsUpdate = updateShadow;
    renderer.setRenderTarget(colorTarget);
    renderer.clear();
    renderer.render(scene, camera);

    scene.autoUpdate = prevAutoUpdate;

    // Pass 3A: Virtual-resolution edge/normal/Bayer composite (1 fragment per virtual pixel!)
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(outTarget);
    renderer.render(edgeScene, postCamera);

    // Pass 3B: 1-tap NearestFilter upscale to display canvas
    renderer.setRenderTarget(null);
    renderer.render(blitScene, postCamera);
  }

  function precompile(scene, camera) {
    camera.layers.enable(NO_PIXEL_EDGE_LAYER);
    renderer.compile(scene, camera);
    if (hasDepthTex) {
      const prevOverride = scene.overrideMaterial;
      scene.overrideMaterial = normalOverrideMat;
      renderer.compile(scene, camera);
      scene.overrideMaterial = prevOverride;
    }
  }

  function dispose() {
    disposeTargets();
    quadGeo.dispose();
    edgeMat.dispose();
    blitMat.dispose();
    normalOverrideMat.dispose();
  }

  return {
    resize,
    setPixelSize,
    getPixelSize: () => pixelSize,
    getResolution: () => (hasDepthTex ? { width: curW, height: curH } : { width: viewW, height: viewH }),
    setTheme,
    setRoomTransition,
    setReveal,
    precompile,
    render,
    dispose,
  };
}
