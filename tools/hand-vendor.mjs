#!/usr/bin/env node
// Labs · tools/hand-vendor.mjs
// Refreshes the MediaPipe files that kit/hand/ runs from (DESIGN.md §20: no CDN at run time, so they live in the kit):
//   kit/hand/vendor/vision_bundle.mjs                 the tasks-vision library (ES module)
//   kit/hand/vendor/wasm/vision_wasm_internal.{js,wasm} its WebAssembly (the SIMD build only: every browser the labs
//                                                    support has SIMD, and the other build is 9 MB more)
//   kit/hand/vendor/hand_landmarker.task             the hand model (float16)
//   kit/hand/vendor/VERSION                          what is there, with sizes and SHA-256
// and writes the new sizes into kit/hand/detect.js (used for the progress bar when a server sends no length).
// Usage: node tools/hand-vendor.mjs                 the version in kit/hand/vendor/VERSION (re-download, check)
//        node tools/hand-vendor.mjs 0.10.22         another @mediapipe/tasks-vision version
// Then test a lab with hands in the browser (webcam on, a hand in view), run node tools/sync-kit.mjs and commit.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { KIT_ROOT } from "./lib.mjs";

const DIR = join(KIT_ROOT, "kit", "hand", "vendor");
const VFILE = join(DIR, "VERSION");
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const current = existsSync(VFILE) ? (readFileSync(VFILE, "utf8").match(/tasks-vision (\S+)/) || [])[1] : null;
const version = process.argv[2] || current;
if (!version) {
  console.error("Usage: node tools/hand-vendor.mjs <tasks-vision version>, e.g. 0.10.14");
  process.exit(1);
}
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}`;
const files = [
  ["vision_bundle.mjs", `${CDN}/vision_bundle.mjs`],
  ["wasm/vision_wasm_internal.js", `${CDN}/wasm/vision_wasm_internal.js`],
  ["wasm/vision_wasm_internal.wasm", `${CDN}/wasm/vision_wasm_internal.wasm`],
  ["hand_landmarker.task", MODEL],
];

mkdirSync(join(DIR, "wasm"), { recursive: true });
const lines = [`tasks-vision ${version}`, `model ${MODEL}`, ""];
const sizes = {};
for (const [name, url] of files) {
  process.stdout.write(`${name} … `);
  const r = await fetch(url);
  if (!r.ok) {
    console.error(`HTTP ${r.status} for ${url}`);
    process.exit(1);
  }
  const buf = Buffer.from(await r.arrayBuffer());
  writeFileSync(join(DIR, name), buf);
  const sha = createHash("sha256").update(buf).digest("hex");
  lines.push(`${name}  ${buf.length}  ${sha}`);
  sizes[name] = buf.length;
  console.log(`${(buf.length / 1e6).toFixed(2)} MB`);
}
writeFileSync(VFILE, lines.join("\n") + "\n");

// keep detect.js's fallback sizes in step
const det = join(KIT_ROOT, "kit", "hand", "detect.js");
const src = readFileSync(det, "utf8").replace(
  /const SIZE = \{[^}]*\};/,
  `const SIZE = { wasm: ${sizes["wasm/vision_wasm_internal.wasm"]}, model: ${sizes["hand_landmarker.task"]} };`,
);
writeFileSync(det, src);
console.log(`\nkit/hand/vendor: tasks-vision ${version}. Now try a hand lab with the webcam, then sync, bump the kit and commit.`);
