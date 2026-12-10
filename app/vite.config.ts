import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { statSync } from "node:fs";

const root = fileURLToPath(new URL(".", import.meta.url));
// The engine's size, so the loading screen can show how much of it has arrived.
const wasmBytes = statSync(fileURLToPath(new URL("../node_modules/@relate/relate-wasm/relate_bg.wasm", import.meta.url))).size;

export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  define: { __RELATE_WASM_BYTES__: JSON.stringify(wasmBytes) },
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
});
