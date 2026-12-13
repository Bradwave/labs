// Condition Lab XR · tests/app.test.mjs
// Verifica la coerenza delle traduzioni IT/EN e la copertura dei preset. Esegui: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { PRESETS } from "../js/prob.js";

test("Italian and English strings have the same keys, none empty", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) {
    for (const [k, v] of Object.entries(STRINGS[l])) {
      assert.ok(typeof v === "string" && v.trim(), `${l}.${k}`);
    }
  }
});

test("Every preset has Italian and English title (pr.*) and question (pq.*) strings", () => {
  for (const p of PRESETS) {
    for (const l of ["it", "en"]) {
      assert.ok(STRINGS[l]["pr." + p.id], `missing ${l}.pr.${p.id}`);
      assert.ok(STRINGS[l]["pq." + p.id], `missing ${l}.pq.${p.id}`);
    }
  }
});
