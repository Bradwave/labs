#!/usr/bin/env node
// Labs · tools/dev-server.mjs
// Local static preview server (zero dependencies): maps /<slug>/… to apps/<slug>/… and serves everything
// else from the repository root, matching the flattened URL layout deployed to labs.matephis.com.
// Usage: node tools/dev-server.mjs [port] [--bind 127.0.0.1]
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { KIT_ROOT, LABS_ROOT } from "./lib.mjs";

const args = process.argv.slice(2);
const bindIdx = args.indexOf("--bind");
const host = bindIdx !== -1 ? args[bindIdx + 1] : process.env.HOST || undefined;
const portArg = args.find((a, i) => !a.startsWith("-") && i !== bindIdx + 1);
const port = Number(portArg || process.env.PORT || 8100);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
};

function safeResolve(base, rel) {
  const full = resolve(base, rel);
  if (full !== base && !full.startsWith(base + sep)) return null;
  return full;
}

function isDir(p) {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export function resolveRequest(pathname) {
  const segs = pathname.split("/").filter(Boolean);
  if (segs.length > 0) {
    const slug = segs[0];
    const appBase = safeResolve(LABS_ROOT, slug);
    if (appBase && isDir(appBase)) {
      return safeResolve(appBase, segs.slice(1).join("/"));
    }
  }
  return safeResolve(KIT_ROOT, segs.join("/"));
}

export function handleRequest(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  let file = resolveRequest(pathname);
  if (!file || !existsSync(file)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  let st = statSync(file);
  if (st.isDirectory()) {
    if (!pathname.endsWith("/")) {
      res.writeHead(301, { Location: `${url.pathname}/${url.search}` });
      res.end();
      return;
    }
    file = join(file, "index.html");
    if (!existsSync(file)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    st = statSync(file);
  }

  const type = MIME[extname(file).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": st.size,
    "Cache-Control": "no-cache",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(file).pipe(res);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const server = createServer(handleRequest);
  server.listen(port, host, () => {
    const addr = host || "localhost";
    console.log(`Labs dev server: http://${addr}:${port}/ (serving apps/<slug>/ at /<slug>/)`);
  });
}
