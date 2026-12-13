// Frame Lab XR · tests/app.test.mjs
// Verifica la parità completa delle stringhe IT/EN e la copertura dei 7 preset.
import { test } from "node:test";
import assert from "node:assert/strict";
import STRINGS from "../js/strings.js";
import { PRESETS } from "../js/frame.js";

test("le stringhe italiane e inglesi hanno le stesse chiavi, nessuna vuota", () => {
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  for (const l of ["it", "en"]) {
    for (const [k, v] of Object.entries(STRINGS[l])) {
      assert.ok(v.trim(), `${l}.${k}`);
    }
  }
});

test("tutti i 7 preset hanno nome e domanda guida tradotti in IT ed EN", () => {
  for (const p of PRESETS) {
    for (const l of ["it", "en"]) {
      assert.ok(STRINGS[l][`pr.${p.id}`], `${l}.pr.${p.id}`);
      assert.ok(STRINGS[l][`pq.${p.id}`], `${l}.pq.${p.id}`);
    }
  }
});
