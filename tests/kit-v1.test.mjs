// Tests for kit/plot.js and kit/schema.js (Kit 1.0)
import test from "node:test";
import assert from "node:assert/strict";
import { computeBounds, exportCSV } from "../kit/plot.js";
import { defaultState, isChanged, changedControls, encodeSchemaState, decodeSchemaState, toXRItems } from "../kit/schema.js";

test("plot: computeBounds handles arrays, objects, padding, and constant series", () => {
  const [lo, hi] = computeBounds([{ points: [{ x: 0, y: 10 }, { x: 2, y: 20 }] }], "y", 0.1);
  assert.ok(Math.abs(lo - 9) < 1e-9 && Math.abs(hi - 21) < 1e-9);
  const [cLo, cHi] = computeBounds([{ points: [[0, 5], [1, 5]] }], "y");
  assert.ok(cLo < 5 && cHi > 5, "constant series gets non-zero span");
  assert.deepEqual(computeBounds([], "y"), [0, 1]);
});

test("plot: exportCSV formats Italian (; + comma) and English (, + dot) cleanly", () => {
  const itCsv = exportCSV({ headers: ["t (s)", "v (m/s)"], rows: [[0, 1.25], [0.5, -3.5]], language: "it" });
  assert.equal(itCsv, "t (s);v (m/s)\n0;1,25\n0,5;-3,5");
  const enCsv = exportCSV({ headers: ["t (s)", "v (m/s)"], rows: [[0, 1.25], [0.5, -3.5]], language: "en" });
  assert.equal(enCsv, "t (s),v (m/s)\n0,1.25\n0.5,-3.5");
});

const SAMPLE_SCHEMA = [
  { id: "m", type: "slider", label: "Mass", unit: "kg", min: 0.1, max: 5, step: 0.1, default: 1, level: "essential", tab: "setup" },
  { id: "g", type: "slider", label: "Gravity", unit: "m/s²", min: 0, max: 30, step: 0.01, default: 9.81, level: "essential", tab: "setup" },
  { id: "drag", type: "toggle", label: "Air drag", default: false, level: "more", tab: "setup" },
  { id: "c", type: "slider", label: "Drag coeff", min: 0, max: 1, step: 0.05, default: 0.1, level: "more", tab: "setup", showWhen: (s) => s.drag },
  { id: "mode", type: "seg", label: "Model", options: [{ v: "rod", label: "Rod" }, { v: "string", label: "String" }], default: "rod", level: "essential", tab: "setup" },
];

test("schema: defaultState, changedControls, showWhen, and URL hash roundtrip with teacher lock", () => {
  const st = defaultState(SAMPLE_SCHEMA);
  assert.deepEqual(st, { m: 1, g: 9.81, drag: false, c: 0.1, mode: "rod" });
  assert.equal(encodeSchemaState(SAMPLE_SCHEMA, st), "");

  st.m = 2.5;
  st.drag = true;
  st.c = 0.4;
  st.mode = "string";
  assert.equal(isChanged(SAMPLE_SCHEMA[0], st.m), true);
  const moreChg = changedControls(SAMPLE_SCHEMA, st, { onlyMore: true }).map((c) => c.id);
  assert.deepEqual(moreChg, ["drag", "c"]);

  const hash = encodeSchemaState(SAMPLE_SCHEMA, st, { level: "basic" });
  assert.match(hash, /level=basic/);
  assert.match(hash, /m=2\.5/);
  assert.match(hash, /drag=1/);
  assert.match(hash, /mode=string/);

  const decoded = decodeSchemaState(SAMPLE_SCHEMA, "#" + hash);
  assert.equal(decoded.level, "basic");
  assert.deepEqual(decoded.state, st);

  // Clamping out-of-range values and ignoring unknown options
  const clamped = decodeSchemaState(SAMPLE_SCHEMA, "#m=999&mode=bogus");
  assert.equal(clamped.state.m, 5);
  assert.equal(clamped.state.mode, "rod");
});

test("schema: toXRItems adapts schema into XRWindow items respecting showWhen and includeMore", () => {
  const st = defaultState(SAMPLE_SCHEMA);
  const essentialOnly = toXRItems(SAMPLE_SCHEMA, st, { translate: (k) => k, includeMore: false });
  assert.deepEqual(essentialOnly.map((i) => i.id), ["m", "g", "mode"]);
  assert.equal(essentialOnly[0].type, "slider");
  assert.equal(essentialOnly[2].type, "seg");

  // With drag=false, c is hidden by showWhen; toggling drag via XR item reveals c
  const allBefore = toXRItems(SAMPLE_SCHEMA, st, { translate: (k) => k });
  assert.deepEqual(allBefore.map((i) => i.id), ["m", "g", "drag", "mode"]);
  allBefore.find((i) => i.id === "drag").tap();
  assert.equal(st.drag, true);
  const allAfter = toXRItems(SAMPLE_SCHEMA, st, { translate: (k) => k });
  assert.deepEqual(allAfter.map((i) => i.id), ["m", "g", "drag", "c", "mode"]);
});
