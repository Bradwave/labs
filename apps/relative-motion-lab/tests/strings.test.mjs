// Relative Motion Lab · tests/strings.test.mjs
// Verifies Italian and English string parity, placeholders, and coverage for presets and motion types.
import test from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { PRESETS } from "../js/presets.js";
import { TYPES } from "../js/motion.js";

const ALLOW_EMPTY = new Set(["pre.custom.shortS", "pre.custom.shortP"]);

test("Italian and English dictionaries share the exact same keys", () => {
  const itKeys = Object.keys(STRINGS.it).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(itKeys, enKeys);
  assert.ok(itKeys.length > 50);
});

test("No unexpected empty strings and matching {placeholders} in both languages", () => {
  const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const key of Object.keys(STRINGS.it)) {
    const itVal = STRINGS.it[key];
    const enVal = STRINGS.en[key];
    assert.equal(typeof itVal, "string", `it.${key} must be a string`);
    assert.equal(typeof enVal, "string", `en.${key} must be a string`);
    if (!ALLOW_EMPTY.has(key)) {
      assert.ok(itVal.trim().length > 0, `it.${key} must not be empty`);
      assert.ok(enVal.trim().length > 0, `en.${key} must not be empty`);
    }
    assert.deepEqual(placeholders(itVal), placeholders(enVal), `placeholder mismatch in ${key}`);
  }
});

test("Every built-in preset and motion type has complete IT and EN strings", () => {
  for (const id of Object.keys(PRESETS)) {
    for (const suffix of ["title", "fromS", "fromP", "shortS", "shortP", "note"]) {
      const k = `pre.${id}.${suffix}`;
      assert.ok(k in STRINGS.it, `missing it.${k}`);
      assert.ok(k in STRINGS.en, `missing en.${k}`);
    }
  }
  for (const typeId of Object.keys(TYPES)) {
    const k = `type.${typeId}`;
    assert.ok(k in STRINGS.it, `missing it.${k}`);
    assert.ok(k in STRINGS.en, `missing en.${k}`);
  }
});
