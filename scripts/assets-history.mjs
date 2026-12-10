// Keep the previous builds' code files deployed for a few days.
//
// Every build renames the files in app/dist/assets. A browser tab opened before a
// deploy still asks for the old names; if they are gone, the server answers with
// the HTML page and the tab cannot load the next screen. Carrying the old files
// forward lets such tabs keep working until they are reloaded.
//
//   node scripts/assets-history.mjs save      before `vite build` (which empties app/dist)
//   node scripts/assets-history.mjs restore   after it
//
// The history lives in .assets-history/ (git-ignored). Files older than KEEP_DAYS are dropped.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, utimesSync } from "node:fs";
import { join } from "node:path";

const DIST = join("app", "dist", "assets");
const HISTORY = ".assets-history";
const KEEP_DAYS = 7;
const mode = process.argv[2];

mkdirSync(HISTORY, { recursive: true });
const now = Date.now();

if (mode === "save") {
  let saved = 0;
  if (existsSync(DIST)) {
    for (const f of readdirSync(DIST)) {
      const dest = join(HISTORY, f);
      if (!existsSync(dest)) {
        copyFileSync(join(DIST, f), dest);
        saved += 1;
      }
      const t = new Date();
      utimesSync(dest, t, t); // still in use: keep it another KEEP_DAYS
    }
  }
  for (const f of readdirSync(HISTORY)) {
    if (now - statSync(join(HISTORY, f)).mtimeMs > KEEP_DAYS * 86_400_000) unlinkSync(join(HISTORY, f));
  }
  console.log(`assets-history: saved ${saved} new file(s)`);
} else if (mode === "restore") {
  const current = new Set(readdirSync(DIST));
  let restored = 0;
  for (const f of readdirSync(HISTORY)) {
    if (current.has(f)) continue;
    copyFileSync(join(HISTORY, f), join(DIST, f));
    restored += 1;
  }
  console.log(`assets-history: kept ${restored} file(s) from earlier builds`);
} else {
  console.error("usage: node scripts/assets-history.mjs save|restore");
  process.exit(1);
}
