import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { engineParts } from "./engine-parts";
import { assetHost } from "./asset-host";

const root = fileURLToPath(new URL(".", import.meta.url));
const wasmPath = fileURLToPath(new URL("../node_modules/@relate/relate-wasm/relate_bg.wasm", import.meta.url));
/** The Cloudflare Pages copy of the build (see app/asset-host.ts). Set FR_ASSET_ORIGIN="" to use only this site. */
const assetOrigin = process.env.FR_ASSET_ORIGIN ?? "https://fair-reviewer-assets.pages.dev";

export default defineConfig(({ command }) => ({
  root,
  // Relative in the build, so every file loads the next ones from the copy it came from.
  base: command === "build" ? "./" : "/",
  plugins: [react(), tailwindcss(), engineParts(wasmPath), assetHost(assetOrigin)],
  // The Relate WASM package resolves its .wasm next to relate.js; keep it out of pre-bundling.
  optimizeDeps: { exclude: ["@relate/relate-wasm"] },
  worker: { format: "es" },
  server: {
    fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] },
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
}));
