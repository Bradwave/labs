// Julia Lab · render.js
// The two planes drawn on the GPU, one shader for both; where WebGL is missing, a coarse version on a 2D canvas.
import { escape } from "./model.js";

const FRAG = `precision highp float;
uniform vec4 view; // left, top, units per pixel, height in pixels
uniform vec2 c;
uniform float julia, deg, steps, look, turn;
uniform vec3 inside, c1, c2, c3;
vec3 ramp(float t){ t = fract(t) * 3.; return t < 1. ? mix(c1, c2, t) : t < 2. ? mix(c2, c3, t - 1.) : mix(c3, c1, t - 2.); }
void main(){
  vec2 p = vec2(view.x + gl_FragCoord.x * view.z, view.y - (view.w - gl_FragCoord.y) * view.z);
  vec2 z = julia > .5 ? p : vec2(0.), k = julia > .5 ? c : p;
  float n = -1.;
  for (int i = 0; i < 1000; i++) {
    if (float(i) >= steps) break;
    vec2 w = z;
    for (int j = 1; j < 6; j++) { if (float(j) >= deg) break; w = vec2(w.x * z.x - w.y * z.y, w.x * z.y + w.y * z.x); }
    z = w + k;
    if (dot(z, z) > 256.) { n = float(i) + 1. - log(log(length(z)) / log(16.)) / log(deg); break; }
  }
  vec3 col = inside;
  if (n >= 0.) {
    float s = sqrt(max(n, 0.));
    col = look < .5 ? ramp(s * .22 + turn) : look < 1.5 ? (mod(floor(n), 2.) < .5 ? c1 : c2) : mix(c1, c3, clamp(s / 7., 0., 1.));
  }
  gl_FragColor = vec4(col, 1.);
}`;

export function createRenderer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { antialias: false, preserveDrawingBuffer: true, alpha: false });
  let prog = null;
  const at = {};
  if (gl) {
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, "a");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) prog = null;
    else {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const u of ["view", "c", "julia", "deg", "steps", "look", "turn", "inside", "c1", "c2", "c3"]) at[u] = gl.getUniformLocation(prog, u);
    }
  }
  const flat = document.createElement("canvas"),
    fctx = flat.getContext("2d");

  /** Draws a plane into ctx at (l, t, w, h) CSS px; x0, y1 is its top-left corner in units, u the units per CSS px. */
  return function paint(ctx, { l, t, w, h, x0, y1, u, dpr }, o) {
    if (prog) {
      const W = Math.max(1, Math.round(w * dpr)),
        H = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
      gl.viewport(0, 0, W, H);
      gl.uniform4f(at.view, x0, y1, u / dpr, H);
      gl.uniform2f(at.c, ...o.c);
      for (const k of ["deg", "steps", "look", "turn"]) gl.uniform1f(at[k], o[k]);
      gl.uniform1f(at.julia, o.julia ? 1 : 0);
      for (const k of ["inside", "c1", "c2", "c3"]) gl.uniform3f(at[k], ...o[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(canvas, l, t, w, h);
      return;
    }
    const q = 4,
      W = Math.ceil(w / q),
      H = Math.ceil(h / q);
    Object.assign(flat, { width: W, height: H });
    const img = fctx.createImageData(W, H);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const p = [x0 + (i + 0.5) * q * u, y1 - (j + 0.5) * q * u],
          n = o.julia ? escape(p, o.c, o.deg, Math.min(o.steps, 80)) : escape([0, 0], p, o.deg, Math.min(o.steps, 80)),
          col = n < 0 ? o.inside : [o.c1, o.c2, o.c3][n % 3];
        img.data.set([col[0] * 255, col[1] * 255, col[2] * 255, 255], (j * W + i) * 4);
      }
    fctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(flat, l, t, W * q, H * q);
  };
}
