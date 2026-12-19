#!/usr/bin/env node
// Labs · tools/apply-palettes.mjs
// Propagates palette tokens from apps.json (the single source of truth) into each kit lab's css/app.css
// and index.html (<meta name="theme-color">), then optionally runs sync-kit.mjs (manifests + home/papers.js).
//
// Usage:
//   node tools/apply-palettes.mjs                  apply to all kit labs (updates css/app.css + index.html)
//   node tools/apply-palettes.mjs pendulum-lab …   apply to selected lab(s) only
//   node tools/apply-palettes.mjs --dry-run        preview changes without writing files
//   node tools/apply-palettes.mjs --sync           also run tools/sync-kit.mjs afterwards
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { KIT_ROOT, loadApps, appDir, pickApps } from "./lib.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run") || args.includes("--check");
const runSync = args.includes("--sync");
const allApps = loadApps();
const bySlug = Object.fromEntries(allApps.map((a) => [a.slug, a]));
const targets = pickApps(args.filter((a) => !a.startsWith("--")));

const TOKENS = ["bg", "surface", "ink", "muted", "accent", "onaccent", "tile2"];

function resolvePalette(app) {
  if (app.palette) return app.palette;
  if (app.sharesPaletteWith && bySlug[app.sharesPaletteWith]?.palette) {
    return bySlug[app.sharesPaletteWith].palette;
  }
  return null;
}

function replaceBlockTokens(block, palette) {
  let out = block;
  for (const key of TOKENS) {
    const val = palette[key];
    if (!val) continue;
    const re = new RegExp(`(--${key}\\s*:\\s*)([^;\\n]+)(;)`, "g");
    out = out.replace(re, `$1${val}$3`);
  }
  return out;
}

function updateAppCss(css, pal) {
  // Replace light tokens in the first :root { ... } block
  let out = css.replace(/(:root\s*\{)([\s\S]*?)(\})/, (_, a, body, b) => a + replaceBlockTokens(body, pal.light) + b);
  // Replace dark tokens in @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }
  out = out.replace(
    /(:root:not\(\[data-theme="light"\]\)\s*\{)([\s\S]*?)(\})/,
    (_, a, body, b) => a + replaceBlockTokens(body, pal.dark) + b
  );
  // Replace dark tokens in :root[data-theme="dark"] { ... }
  out = out.replace(
    /(:root\[data-theme="dark"\]\s*\{)([\s\S]*?)(\})/,
    (_, a, body, b) => a + replaceBlockTokens(body, pal.dark) + b
  );
  return out;
}

function updateHtmlThemeColor(html, pal) {
  let out = html;
  if (pal.light?.bg) {
    out = out.replace(
      /(<meta\s+name="theme-color"\s+media="\(prefers-color-scheme:\s*light\)"\s+content=")([^"]+)(")/i,
      `$1${pal.light.bg}$3`
    );
  }
  if (pal.dark?.bg) {
    out = out.replace(
      /(<meta\s+name="theme-color"\s+media="\(prefers-color-scheme:\s*dark\)"\s+content=")([^"]+)(")/i,
      `$1${pal.dark.bg}$3`
    );
  }
  return out;
}

let changed = 0;
for (const app of targets) {
  if (!app.kit) continue;
  const pal = resolvePalette(app);
  if (!pal?.light || !pal?.dark) continue;
  const dir = appDir(app.slug);
  const cssPath = join(dir, "css/app.css");
  const htmlPath = join(dir, "index.html");
  const touched = [];

  if (existsSync(cssPath)) {
    const oldCss = readFileSync(cssPath, "utf8");
    const newCss = updateAppCss(oldCss, pal);
    if (newCss !== oldCss) {
      touched.push("css/app.css");
      if (!dryRun) writeFileSync(cssPath, newCss);
    }
  }
  if (existsSync(htmlPath)) {
    const oldHtml = readFileSync(htmlPath, "utf8");
    const newHtml = updateHtmlThemeColor(oldHtml, pal);
    if (newHtml !== oldHtml) {
      touched.push("index.html");
      if (!dryRun) writeFileSync(htmlPath, newHtml);
    }
  }
  if (touched.length) {
    changed++;
    console.log(`${dryRun ? "[dry-run] " : ""}${app.slug}: updated ${touched.join(", ")}`);
  }
}

if (!changed) {
  console.log("All kit labs match apps.json palettes.");
} else if (!dryRun && runSync) {
  execFileSync(process.execPath, [join(KIT_ROOT, "tools/sync-kit.mjs")], { stdio: "inherit" });
} else if (!dryRun) {
  console.log(`\nUpdated ${changed} lab(s). Run \`npm run sync\` (or pass --sync) to refresh manifests, SWs, and home/papers.js.`);
}
