#!/usr/bin/env node
// Labs · tools/readme.mjs
// Writes the tables of labs in the root README.md (between <!-- labs:start --> and <!-- labs:end -->) from apps.json:
// one table per subject, the name with its link, what the lab does, XR. Run it after adding a lab or changing a description.
// Usage: node tools/readme.mjs          write
//        node tools/readme.mjs --check  only say if it is out of date (as test-all and CI do)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { KIT_ROOT, loadApps } from "./lib.mjs";

const SITE = "https://labs.matephis.com";
const SUBJECTS = [["physics", "Physics"], ["mathematics", "Mathematics"]];
const apps = loadApps();
const lost = apps.filter((a) => !SUBJECTS.some(([id]) => id === a.subject));
if (lost.length) throw new Error(`no table for the subject of ${lost.map((a) => a.slug).join(", ")}`);

const text = (s) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const table = ([id, title]) => {
  const rows = apps
    .filter((a) => a.subject === id)
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((a) => `| [${a.name}](${SITE}/${a.slug}/) | ${text(a.description.en)} | ${a.kind === "xr" ? "✓" : ""} |`);
  return `### ${title}\n\n| Lab | What you can do | Headset |\n|---|---|:-:|\n${rows.join("\n")}`;
};
const list = `<!-- labs:start (written by tools/readme.mjs from apps.json: do not edit by hand) -->\n${SUBJECTS.map(table).join("\n\n")}\n<!-- labs:end -->`;

const path = join(KIT_ROOT, "README.md");
const s = readFileSync(path, "utf8");
const marks = /<!-- labs:start[\s\S]*?<!-- labs:end -->/;
if (!marks.test(s)) throw new Error("README.md has no <!-- labs:start --> … <!-- labs:end --> markers");
const out = s.replace(marks, () => list);
if (process.argv.includes("--check")) {
  if (out !== s) {
    console.error("README.md is out of date: run node tools/readme.mjs");
    process.exitCode = 1;
  } else console.log("README.md is up to date");
} else {
  writeFileSync(path, out);
  console.log(`README.md: ${apps.length} labs`);
}
