// Prepare and check the Cloudflare Pages copy of the build (see app/asset-host.ts).
//
// The copy holds the same files as app/dist except the page itself, so it can only serve
// files and is never a second address for the app. A 404.html makes a missing file a real
// 404 instead of a page, which the engine download would otherwise have to detect.
//
//   node scripts/pages-assets.mjs            stage app/dist into .pages-assets/
//   npx wrangler pages deploy .pages-assets --project-name fair-reviewer-assets --branch main
//   node scripts/pages-assets.mjs check      wait until the copy serves this build's files
//
// Deploy this copy, and let the check pass, before the Worker: the Worker's page names
// files that must already exist on the copy. (If they do not, the page falls back to this
// site's own files after a few seconds, so a mistake is slow, not broken.)
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIST = join("app", "dist");
const OUT = ".pages-assets";
const ORIGIN = (process.env.FR_ASSET_ORIGIN ?? "https://fair-reviewer-assets.pages.dev").replace(/\/$/, "");

if (!existsSync(join(DIST, "index.html"))) {
  console.error("pages-assets: build the app first (npm run build)");
  process.exit(1);
}

if (process.argv[2] === "check") {
  const html = readFileSync(join(DIST, "index.html"), "utf8");
  const files = [...html.matchAll(/"(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  const parts = [...new Set(files)];
  if (!parts.length) {
    console.error("pages-assets: no files found in app/dist/index.html");
    process.exit(1);
  }
  const deadline = Date.now() + 120_000;
  for (const f of parts) {
    for (;;) {
      const res = await fetch(`${ORIGIN}/${f}`, { headers: { "Accept-Encoding": "br, gzip" } }).catch(() => null);
      const type = res?.headers.get("content-type") || "";
      if (res?.ok && !type.includes("text/html")) {
        console.log(`pages-assets: ${f} ok`);
        break;
      }
      if (Date.now() > deadline) {
        console.error(`pages-assets: ${ORIGIN}/${f} still answers ${res?.status ?? "nothing"}; not deploying the Worker`);
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
} else {
  rmSync(OUT, { recursive: true, force: true });
  cpSync(DIST, OUT, { recursive: true, filter: (src) => src !== join(DIST, "index.html") });
  writeFileSync(join(OUT, "404.html"), "Not found\n");
  console.log(`pages-assets: ${OUT} is ready`);
}
