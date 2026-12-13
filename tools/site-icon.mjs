#!/usr/bin/env node
// Labs · tools/site-icon.mjs
// The icon of the site and of its suite PWA (labs.matephis.com): the `labs` wordmark as four tiles, 2 x 2, with pixel
// letters (the home page is pixel art); the `l` tile swings out on its thread, as in the home page's Newton's cradle
// (home/wordmark.js). Everything is filled rectangles: no fonts and no strokes, so every renderer draws it the same.
// Writes, at the repository root:
//   favicon.svg            pixel-exact on a 32 x 32 grid (no swing, no paper: legible at 16 and 32 px in a tab)
//   icon-192.png, icon-512.png   purpose "any": the mark on a rounded square of paper (desktop installs, menus)
//   icon-maskable-512.png  full-bleed paper, the mark inside the 80 % safe circle (Android crops it to any shape)
//   apple-touch-icon.png   180 px, full-bleed paper (iOS rounds the corners itself)
// The PNGs are rendered with headless Chrome (CHROME=/path/to/chrome to override).
// Usage: node tools/site-icon.mjs            then node tools/sync-kit.mjs
//        node tools/site-icon.mjs --svg      print the 512 px maskable SVG and stop
import { writeFileSync, mkdtempSync, rmSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { KIT_ROOT } from "./lib.mjs";

// the home page's light palette (home/home.css)
const C = { bg: "#C9D3DD", ink: "#14202B", accent: "#E8553D", tile2: "#FFD23F", surface: "#F7F9FB", line: "rgba(20,32,43,0.10)" };

// 5 x 7 pixel lowercase letters
const GLYPHS = {
  l: ["##...", ".#...", ".#...", ".#...", ".#...", ".#...", ".###."],
  a: [".....", ".....", "####.", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
};
// the tiles in reading order, as the home wordmark wears them: l accent, a paper, b highlight, s ink
const TILES = [
  ["l", C.accent, C.ink],
  ["a", C.surface, C.ink],
  ["b", C.tile2, C.ink],
  ["s", C.ink, C.surface],
];

const n = (v) => +v.toFixed(2);
const rect = (x, y, w, h, fill) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>`;

function letter(ch, ox, oy, p, fill) {
  let s = "";
  GLYPHS[ch].forEach((row, j) => {
    for (let i = 0; i < 5; ) {
      if (row[i] !== "#") {
        i++;
        continue;
      }
      let k = i;
      while (k < 5 && row[k] === "#") k++;
      s += rect(ox + i * p, oy + j * p, (k - i) * p, p, fill);
      i = k;
    }
  });
  return s;
}

// a tile: hard shadow (d), ink border (b), fill, letter (pixel p); the l's stem is its 2nd column: half a pixel right
function tile(x, y, T, [ch, fill, ink], { b, d, p }) {
  const ox = x + (T - 5 * p) / 2 + (ch === "l" ? p / 2 : 0);
  const oy = y + (T - 7 * p) / 2;
  return rect(x + d, y + d, T, T, C.ink) + rect(x, y, T, T, C.ink) + rect(x + b, y + b, T - 2 * b, T - 2 * b, fill) + letter(ch, ox, oy, p, ink);
}

// graph paper (the labs' 28 px grid, here 16 lines across), centred
function paper(S, rx) {
  const step = S / 16,
    w = step * 0.09;
  let g = "";
  for (let v = (S / 2) % step; v < S; v += step) g += rect(v - w / 2, 0, w, S, C.line) + rect(0, v - w / 2, S, w, C.line);
  if (!rx) return rect(0, 0, S, S, C.bg) + g;
  return `<defs><clipPath id="p"><rect width="${S}" height="${S}" rx="${rx}"/></clipPath></defs><g clip-path="url(#p)">${rect(0, 0, S, S, C.bg)}${g}</g>`;
}

// the mark on an S x S icon; k scales it (1: the block of tiles spans about 54 % of the side)
export function icon(S, { k = 1, rx = 0 } = {}) {
  const T = 0.245 * S * k,
    gap = 0.022 * S * k,
    d = 0.026 * S * k,
    b = 0.016 * S * k,
    p = Math.round(T * 0.11 * 4) / 4;
  const block = 2 * T + gap + d;
  // the swing reaches up and left: the block sits a little right and down so the whole mark is centred
  const x0 = (S - block) / 2 + 0.012 * S * k,
    y0 = (S - block) / 2 + 0.045 * S * k;
  let s = paper(S, rx);
  TILES.forEach((t, i) => {
    const x = x0 + (i % 2) * (T + gap),
      y = y0 + Math.floor(i / 2) * (T + gap);
    if (t[0] !== "l") {
      s += tile(x, y, T, t, { b, d, p });
      return;
    }
    // the l swings 15° out from a pin above its top centre, on a thread as thick as a border
    const px = x + T / 2,
      py = y - 0.1 * S * k,
      pin = 0.044 * S * k;
    s += `<g transform="rotate(15 ${n(px)} ${n(py)})">${rect(px - b * 0.45, py, b * 0.9, y - py + b, C.ink)}${tile(x, y, T, t, { b, d, p })}</g>`;
    s += rect(px - pin / 2, py - pin / 2, pin, pin, C.ink);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">${s}</svg>`;
}

// favicon: pixel-exact on 32 x 32, still (no swing) and with no paper, so it stays legible in a browser tab
export function favicon() {
  let s = "";
  TILES.forEach(([ch, fill, ink], i) => {
    const x = 1 + (i % 2) * 15,
      y = 1 + Math.floor(i / 2) * 15;
    s += rect(x + 1, y + 1, 14, 14, C.ink) + rect(x, y, 14, 14, C.ink) + rect(x + 1, y + 1, 12, 12, fill);
    s += letter(ch, x + (ch === "l" ? 5 : 4), y + 3, 1, ink);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">${s}</svg>\n`;
}

const jobs = [
  // name, size, svg ("any" icons have transparent corners outside their rounded square)
  ["icon-512.png", 512, icon(512, { k: 1, rx: 512 * 0.2 })],
  ["icon-192.png", 192, icon(192, { k: 1, rx: 192 * 0.2 })],
  // k 0.9: the swung tile's far corner and the pin stay inside the 80 % safe circle (radius 194 of 205 at 512 px)
  ["icon-maskable-512.png", 512, icon(512, { k: 0.9 })],
  ["apple-touch-icon.png", 180, icon(180, { k: 1.02 })],
];

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (process.argv.includes("--svg")) {
    process.stdout.write(jobs[2][2] + "\n");
    process.exit(0);
  }
  const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (!existsSync(CHROME)) {
    console.error(`site-icon needs Google Chrome (not found at ${CHROME}; set CHROME=/path/to/chrome)`);
    process.exit(1);
  }
  writeFileSync(join(KIT_ROOT, "favicon.svg"), favicon());
  const tmp = mkdtempSync(join(tmpdir(), "labs-icon-"));
  try {
    for (const [name, size, svg] of jobs) {
      const page = join(tmp, name + ".html");
      writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`);
      const out = join(KIT_ROOT, name);
      execFileSync(
        CHROME,
        ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${join(tmp, "profile")}`, "--default-background-color=00000000", `--window-size=${size},${size}`, `--screenshot=${out}`, `file://${page}`],
        { stdio: "ignore" },
      );
      if (!existsSync(out) || statSync(out).size === 0) throw new Error(`Chrome wrote no ${name}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`favicon.svg, ${jobs.map((j) => j[0]).join(", ")}: written; now run node tools/sync-kit.mjs`);
}
