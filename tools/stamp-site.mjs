#!/usr/bin/env node
// Labs · tools/stamp-site.mjs
// Stamps built _site/ HTML and JS assets with ?v=<version> so browsers never mix cached HTML, CSS,
// or ES modules across GitHub Pages deploys (where Cache-Control is max-age=600).
// Service worker registrations ("sw.js") and SW precache manifests are left untouched: SW caches
// store canonical URLs (cleanKey) and match with { ignoreSearch: true } for seamless offline use.
// Usage: node tools/stamp-site.mjs <site-dir> <version>
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SKIP_DIRS = new Set([".git", "node_modules", "template"]);
const SKIP_JS_NAMES = new Set(["sw.js", "sw.template.js", "sw-root.template.js", "three.min.js", "qrcode.js"]);

function isStampableUrl(url) {
  if (!url) return false;
  if (/^(?:https?:|\/\/|data:|blob:|mailto:|#)/i.test(url)) return false;
  if (url.includes("?") || url.includes("#")) return false;
  if (/(?:^|\/)sw\.js$/i.test(url)) return false;
  return true;
}

function versionFor(url, v, threeHash) {
  if (threeHash && /(?:^|\/)three\.min\.js$/i.test(url)) return threeHash;
  return v;
}

export function stampJs(src, v, threeHash = v) {
  const add = (pre, url, post) => (isStampableUrl(url) ? `${pre}${url}?v=${versionFor(url, v, threeHash)}${post}` : `${pre}${url}${post}`);
  return src
    .replace(/(\bfrom\s+["'])(\.\.?\/[^"'?#]+\.m?js)(["'])/g, (_, pre, url, post) => add(pre, url, post))
    .replace(/((?:^|[;\n])\s*import\s+["'])(\.\.?\/[^"'?#]+\.m?js)(["'])/g, (_, pre, url, post) => add(pre, url, post))
    .replace(/(\bimport\(\s*["'])(\.\.?\/[^"'?#]+\.m?js)(["']\s*\))/g, (_, pre, url, post) => add(pre, url, post))
    .replace(/(\bnew\s+URL\(\s*["'])(\.\.?\/[^"'?#]+\.m?js)(["']\s*,\s*import\.meta\.url\s*\))/g, (_, pre, url, post) => add(pre, url, post))
    .replace(/(\bfetch\(\s*["'])((?:\.\/)?apps\.json)(["'])/g, (_, pre, url, post) => add(pre, url, post));
}

export function stampHtml(src, v, threeHash = v) {
  // Stamp href/src on <link> and <script> tags pointing to local CSS, JS/MJS, or apps.json
  const tagStamped = src.replace(
    /(<(?:link|script)\b[^>]*?\b(?:href|src)=["'])([^"'?#]+\.(?:css|m?js)|(?:\.\/)?apps\.json)(["'])/gi,
    (m, pre, url, post) => (isStampableUrl(url) ? `${pre}${url}?v=${versionFor(url, v, threeHash)}${post}` : m),
  );
  // Stamp imports/apps.json fetches inside inline <script type="module"> blocks (e.g. demo.html, logos.html)
  return tagStamped.replace(
    /(<script\b[^>]*\btype=["']module["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_, open, body, close) => (body.trim() ? `${open}${stampJs(body, v, threeHash)}${close}` : `${open}${body}${close}`),
  );
}

export function stampSite(siteDir, v) {
  if (!v) throw new Error("stampSite requires a non-empty version string");
  const root = resolve(siteDir);
  const threePath = join(root, "kit", "three.min.js");
  const threeHash = existsSync(threePath)
    ? createHash("sha256").update(readFileSync(threePath)).digest("hex").slice(0, 8)
    : v;

  let htmlCount = 0;
  let jsCount = 0;

  function walk(dir) {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) {
        if (!SKIP_DIRS.has(name) && !name.startsWith(".")) walk(p);
        continue;
      }
      const ext = extname(name).toLowerCase();
      if (ext === ".html") {
        const before = readFileSync(p, "utf8");
        const after = stampHtml(before, v, threeHash);
        if (after !== before) writeFileSync(p, after);
        htmlCount++;
      } else if ((ext === ".js" || ext === ".mjs") && !SKIP_JS_NAMES.has(name)) {
        const before = readFileSync(p, "utf8");
        const after = stampJs(before, v, threeHash);
        if (after !== before) writeFileSync(p, after);
        jsCount++;
      }
    }
  }

  walk(root);
  return { htmlCount, jsCount, threeHash };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [siteDir = "_site", version = process.env.V || process.env.GITHUB_SHA?.slice(0, 7)] = process.argv.slice(2);
  if (!version) {
    console.error("Usage: node tools/stamp-site.mjs <site-dir> <version>");
    process.exit(1);
  }
  const { htmlCount, jsCount, threeHash } = stampSite(siteDir, version);
  console.log(`Stamped ${htmlCount} HTML and ${jsCount} JS files in ${siteDir} (v=${version}, three=${threeHash})`);
}
