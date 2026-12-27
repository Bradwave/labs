// Julia Lab · render.js
// The two planes drawn on the GPU, one shader for both; where WebGL is missing, a coarse version on a 2D canvas.

const FRAG = `precision highp float;
uniform vec4 view; // left, top, units per pixel, height in pixels
uniform vec2 c;
uniform float julia, deg, invLog2Deg, steps, look, turn;
uniform vec3 inside, c1, c2, c3;
vec3 ramp(float t){ t = fract(t) * 3.; return t < 1. ? mix(c1, c2, t) : t < 2. ? mix(c2, c3, t - 1.) : mix(c3, c1, t - 2.); }
void main(){
  vec2 p = vec2(view.x + gl_FragCoord.x * view.z, view.y - (view.w - gl_FragCoord.y) * view.z);
  vec2 z = julia > .5 ? p : vec2(0.), k = julia > .5 ? c : p;
  if (julia < .5 && deg < 2.5) {
    float xm = k.x - .25;
    float y2 = k.y * k.y;
    float q = xm * xm + y2;
    if (q * (q + xm) < .25 * y2 || (k.x + 1.) * (k.x + 1.) + y2 < .0625) {
      gl_FragColor = vec4(inside, 1.);
      return;
    }
  }
  float n = -1.;
  if (deg < 2.5) {
    for (int i = 0; i < 1000; i++) {
      if (float(i) >= steps) break;
      float x2 = z.x * z.x, y2 = z.y * z.y;
      z = vec2(x2 - y2 + k.x, 2. * z.x * z.y + k.y);
      float r2 = dot(z, z);
      if (r2 > 256.) { n = float(i) + 1. - (log2(.5 * log2(r2)) - 2.) * invLog2Deg; break; }
    }
  } else {
    for (int i = 0; i < 1000; i++) {
      if (float(i) >= steps) break;
      vec2 w = z;
      for (int j = 1; j < 6; j++) { if (float(j) >= deg) break; w = vec2(w.x * z.x - w.y * z.y, w.x * z.y + w.y * z.x); }
      z = w + k;
      float r2 = dot(z, z);
      if (r2 > 256.) { n = float(i) + 1. - (log2(.5 * log2(r2)) - 2.) * invLog2Deg; break; }
    }
  }
  vec3 col = inside;
  if (n >= 0.) {
    float s = sqrt(max(n, 0.));
    col = look < .5 ? ramp(s * .22 + turn) : look < 1.5 ? (mod(floor(n), 2.) < .5 ? c1 : c2) : mix(c1, c3, clamp(s / 7., 0., 1.));
  }
  gl_FragColor = vec4(col, 1.);
}`;

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const packRGB = (c) => {
  const r = (c[0] * 255) | 0,
    g = (c[1] * 255) | 0,
    b = (c[2] * 255) | 0;
  return LITTLE_ENDIAN ? r | (g << 8) | (b << 16) | (255 << 24) : (r << 24) | (g << 16) | (b << 8) | 255;
};

function escapeScalar(zx, zy, cx, cy, deg, maxSteps, R2) {
  if (deg === 2) {
    for (let i = 0; i <= maxSteps; i++) {
      const x2 = zx * zx,
        y2 = zy * zy;
      if (x2 + y2 > R2) return i;
      zy = 2 * zx * zy + cy;
      zx = x2 - y2 + cx;
    }
    return -1;
  }
  for (let i = 0; i <= maxSteps; i++) {
    if (zx * zx + zy * zy > R2) return i;
    let u = zx,
      v = zy;
    for (let j = 1; j < deg; j++) {
      const nu = u * zx - v * zy;
      v = u * zy + v * zx;
      u = nu;
    }
    zx = u + cx;
    zy = v + cy;
  }
  return -1;
}

export function createRenderer(onRestore) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
  let prog = null;
  const at = {};
  const initGL = () => {
    prog = null;
    if (!gl || gl.isContextLost()) return;
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    prog = p;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const u of ["view", "c", "julia", "deg", "invLog2Deg", "steps", "look", "turn", "inside", "c1", "c2", "c3"]) at[u] = gl.getUniformLocation(prog, u);
  };
  if (gl) {
    initGL();
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      prog = null;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      initGL();
      onRestore?.();
    });
  }
  const flat = document.createElement("canvas"),
    fctx = flat.getContext("2d");
  let flatIm = null,
    flatU32 = null;

  /** Draws a plane into ctx at (l, t, w, h) CSS px; x0, y1 is its top-left corner in units, u the units per CSS px. */
  return function paint(ctx, { l, t, w, h, x0, y1, u, dpr }, o) {
    if (prog && !gl.isContextLost()) {
      const W = Math.max(1, Math.round(w * dpr)),
        H = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      gl.viewport(0, 0, W, H);
      gl.uniform4f(at.view, x0, y1, u / dpr, H);
      gl.uniform2f(at.c, o.c[0], o.c[1]);
      gl.uniform1f(at.deg, o.deg);
      gl.uniform1f(at.invLog2Deg, 1 / Math.log2(o.deg));
      gl.uniform1f(at.steps, o.steps);
      gl.uniform1f(at.look, o.look);
      gl.uniform1f(at.turn, o.turn);
      gl.uniform1f(at.julia, o.julia ? 1 : 0);
      gl.uniform3f(at.inside, o.inside[0], o.inside[1], o.inside[2]);
      gl.uniform3f(at.c1, o.c1[0], o.c1[1], o.c1[2]);
      gl.uniform3f(at.c2, o.c2[0], o.c2[1], o.c2[2]);
      gl.uniform3f(at.c3, o.c3[0], o.c3[1], o.c3[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(canvas, l, t, w, h);
      return;
    }
    const q = 4,
      W = Math.max(1, Math.ceil(w / q)),
      H = Math.max(1, Math.ceil(h / q));
    if (!flatIm || flat.width !== W || flat.height !== H) {
      flat.width = W;
      flat.height = H;
      flatIm = fctx.createImageData(W, H);
      flatU32 = new Uint32Array(flatIm.data.buffer);
    }
    const u32 = flatU32,
      colIn = packRGB(o.inside),
      c0 = packRGB(o.c1),
      c1 = packRGB(o.c2),
      c2 = packRGB(o.c3),
      maxSteps = Math.min(o.steps, 80),
      deg = o.deg,
      step = q * u,
      isJulia = !!o.julia,
      cxJ = o.c[0],
      cyJ = o.c[1],
      rJ = Math.max(2, Math.sqrt(cxJ * cxJ + cyJ * cyJ)),
      R2J = rJ * rJ;
    for (let j = 0, idx = 0; j < H; j++) {
      const py = y1 - (j + 0.5) * step;
      for (let i = 0; i < W; i++, idx++) {
        const px = x0 + (i + 0.5) * step;
        let n;
        if (isJulia) n = escapeScalar(px, py, cxJ, cyJ, deg, maxSteps, R2J);
        else {
          const rM = Math.max(2, Math.sqrt(px * px + py * py));
          n = escapeScalar(0, 0, px, py, deg, maxSteps, rM * rM);
        }
        if (n < 0) u32[idx] = colIn;
        else {
          const m = n % 3;
          u32[idx] = m === 0 ? c0 : m === 1 ? c1 : c2;
        }
      }
    }
    fctx.putImageData(flatIm, 0, 0);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(flat, l, t, W * q, H * q);
    ctx.imageSmoothingEnabled = prevSmooth;
  };
}
