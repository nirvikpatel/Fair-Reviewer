import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";

/**
 * Serve the app's files from a second Cloudflare host while the page stays on workers.dev.
 *
 * Some networks reach Cloudflare's workers.dev addresses through a far location (Airtel and Jio
 * in India were measured reaching it in Paris, Singapore or Newark, with connections that take
 * seconds or time out), while the same networks reach Cloudflare Pages in their own city. The
 * build is therefore deployed twice: to the Worker (which serves the page and /api/*) and, without
 * the page, to a Pages project (scripts/pages-assets.mjs).
 *
 * This plugin replaces the page's script and stylesheet tags with a small loader. The loader
 * fetches the styles and code from the Pages copy; if that copy fails, or has not started the app
 * after `waitMs`, it loads the same files from this site. The build uses a relative base, so every
 * file the code loads afterwards (chunks, fonts, the worker, the engine parts, the demo graph)
 * comes from the same copy as the code.
 *
 * The loader is an inline script, so its SHA-256 goes into the Content-Security-Policy in
 * app/public/_headers (placeholder __LOADER_HASH__), next to the Pages origin (__ASSET_ORIGIN__).
 * With an empty origin the loader only uses this site.
 */
export function assetHost(origin: string, waitMs = 8000): Plugin {
  let outDir = "";
  let hash = "";
  return {
    name: "fair-reviewer-asset-host",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const take = (re: RegExp) => {
          const found: string[] = [];
          html = html.replace(re, (_m, path: string) => {
            found.push(path);
            return "";
          });
          return found;
        };
        const js = take(/\s*<script type="module" crossorigin src="(?:\.?\/)?([^"]+)"><\/script>/g);
        const pre = take(/\s*<link rel="modulepreload" crossorigin href="(?:\.?\/)?([^"]+)"\s*\/?>/g);
        const css = take(/\s*<link rel="stylesheet" crossorigin href="(?:\.?\/)?([^"]+)"\s*\/?>/g);
        if (js.length !== 1) throw new Error(`asset-host: expected one entry script in index.html, found ${js.length}`);
        const bases = origin ? [`${origin.replace(/\/$/, "")}/`, "/"] : ["/"];
        const code =
          `(function(){var B=${JSON.stringify(bases)},C=${JSON.stringify(css)},J=${JSON.stringify(js[0])},P=${JSON.stringify(pre)},W=${waitMs};` +
          `function add(n,a){var e=document.createElement(n);e.crossOrigin="anonymous";for(var k in a)e[k]=a[k];document.head.appendChild(e);return e}` +
          `function load(i){var b=B[i],more=i+1<B.length,over=0,left=C.length,t=more?setTimeout(next,W):0;` +
          `function next(){if(over)return;over=1;clearTimeout(t);if(more)load(i+1);else{var r=document.querySelector("#root>div");if(r)r.textContent="Fair Reviewer could not load. Check the connection and reload the page."}}` +
          `function run(){if(over)return;var s=add("script",{type:"module",src:b+J});s.onload=function(){over=1;clearTimeout(t)};s.onerror=next}` +
          `add("link",{rel:"modulepreload",href:b+J});for(var j=0;j<P.length;j++)add("link",{rel:"modulepreload",href:b+P[j]});` +
          `for(var c=0;c<C.length;c++){var l=add("link",{rel:"stylesheet",href:b+C[c]});l.onload=function(){if(!--left)run()};l.onerror=next}` +
          `if(!left)run()}load(0)})();`;
        hash = createHash("sha256").update(code).digest("base64");
        // Files left in the page (the icon) stay on this site, from any route.
        html = html.replace(/(href|src)="\.\//g, '$1="/');
        return html.replace("</head>", `  <script>${code}</script>\n  </head>`);
      },
    },
    closeBundle() {
      const file = join(outDir, "_headers");
      const text = readFileSync(file, "utf8");
      if (!text.includes("__LOADER_HASH__")) throw new Error("asset-host: app/public/_headers has no __LOADER_HASH__ placeholder");
      writeFileSync(file, text.replaceAll("__ASSET_ORIGIN__", origin.replace(/\/$/, "")).replaceAll("__LOADER_HASH__", `'sha256-${hash}'`));
    },
  };
}
