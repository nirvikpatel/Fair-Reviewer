import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import type { Plugin } from "vite";

/**
 * Ship the Relate engine (9.5 MB of WebAssembly, 3.4 MB gzipped) as small gzipped parts.
 *
 * One 3.4 MB download fails as a whole when a weak connection drops for a moment. Parts of
 * about 400 KB are fetched a few at a time and each one is retried on its own; the browser
 * caches every finished part for a year (they live under /assets/), so a reload after a
 * failure only fetches the parts still missing. The worker joins the parts and decompresses
 * them with the browser's DecompressionStream, then compiles the engine.
 *
 * The worker learns the part URLs from __ENGINE_PARTS__. Part names carry a hash of the
 * engine, so a new engine never mixes with cached parts of an old one.
 *
 * Some networks reach this site's host (Cloudflare workers.dev) far more slowly than the rest
 * of the internet. The same file is published on npm, so the manifest also names its copy on
 * jsDelivr, a public CDN; the worker uses it only when this site is slow, and accepts it only
 * if its SHA-256 matches the engine built here.
 */
export function engineParts(wasmPath: string, partBytes = 400_000): Plugin {
  const wasm = readFileSync(wasmPath);
  const gz = gzipSync(wasm, { level: 9 });
  const hash = createHash("sha256").update(wasm).digest("hex").slice(0, 12);
  const parts: { fileName: string; data: Buffer }[] = [];
  for (let at = 0, i = 0; at < gz.length; at += partBytes, i++) {
    parts.push({ fileName: `assets/relate-${hash}-${String(i).padStart(2, "0")}.bin`, data: gz.subarray(at, at + partBytes) });
  }
  // A checksum per part lets the worker reject a wrong answer (such as the HTML page a CDN can
  // return for a file that has not reached it yet) and fetch that part again past the cache.
  const sha = parts.map((p) => createHash("sha256").update(p.data).digest("hex").slice(0, 16));
  const pkg = JSON.parse(readFileSync(join(dirname(wasmPath), "package.json"), "utf8")) as { name: string; version: string };
  const mirror = `https://cdn.jsdelivr.net/npm/${pkg.name}@${pkg.version}/relate_bg.wasm`;
  const wasmSha = createHash("sha256").update(wasm).digest("hex");
  // Paths are relative: the worker resolves them against the copy of the build it came from.
  const manifest = { urls: parts.map((p) => p.fileName), sha, gzBytes: gz.length, wasmBytes: wasm.length, mirror, wasmSha };
  return {
    name: "relate-engine-parts",
    config: () => ({ define: { __ENGINE_PARTS__: JSON.stringify(manifest) } }),
    generateBundle() {
      for (const p of parts) this.emitFile({ type: "asset", fileName: p.fileName, source: p.data });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const part = parts.find((p) => "/" + p.fileName === req.url);
        if (!part) return next();
        res.setHeader("Content-Type", "application/octet-stream");
        res.end(part.data);
      });
    },
  };
}
