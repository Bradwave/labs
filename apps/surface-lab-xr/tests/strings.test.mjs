// Surface Lab XR · tests/strings.test.mjs
// Italiano e inglese con le stesse chiavi, nessuna vuota; ogni superficie, famiglia e lezione ha il suo nome nelle due lingue.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import STRINGS from "../js/strings.js";
const require = createRequire(import.meta.url);
const Core = require("../js/core.js"), SceneIO = require("../js/scene.js");

test("Italian and English strings have the same keys, none empty", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) for (const [k, v] of Object.entries(STRINGS[l])) assert.ok(String(v).trim(), `${l}.${k}`);
});
test("every preset, group and lesson has a name in both languages", () => {
  for (const p of Core.PRESETS) assert.ok(STRINGS.en["pr." + p.id], "pr." + p.id);
  Core.GROUPS.forEach((g, i) => assert.ok(STRINGS.en["gr." + i], "gr." + i));
  for (const l of SceneIO.LESSONS) assert.ok(STRINGS.en["ls." + l.id], "ls." + l.id);
  for (const l of SceneIO.LESSONS) for (const g of ["it", "en"]) assert.ok(STRINGS[g]["ln." + l.id], g + " ln." + l.id);
});
