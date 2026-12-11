// Orbit Lab XR · tests/strings.test.mjs
// Italian and English strings: same keys, none empty; every mission and every message of sim.js has its strings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import STRINGS from "../js/strings.js";

const require = createRequire(import.meta.url);
const { MISSIONS, PLANETS } = require("../js/sim.js");

test("Italian and English strings have the same keys, none empty", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) for (const [k, v] of Object.entries(STRINGS[l])) assert.ok(v.trim(), `${l}.${k}`);
});

test("every mission has title, question, three answers, goal, hint and explanation", () => {
  for (const m of MISSIONS) for (const f of ["title", "q", "o0", "o1", "o2", "goal", "hint", "explain"]) assert.ok(STRINGS.it[`m${m.id}.${f}`], `m${m.id}.${f}`);
});

test("every message key used in sim.js exists, and every planet and orbit type has a name", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../js/sim.js", import.meta.url), "utf8");
  const keys = [...src.matchAll(/say\('([\w.]+)'/g)].map((m) => m[1]);
  assert.ok(keys.length >= 6);
  for (const k of keys) assert.ok(STRINGS.it[k], k);
  for (const p of PLANETS) assert.ok(STRINGS.it["pl." + p.id], p.id);
  for (const ty of ["circle", "ellipse", "parabola", "hyperbola", "radial", "stay", "crash"]) assert.ok(STRINGS.it["ty." + ty], ty);
});
