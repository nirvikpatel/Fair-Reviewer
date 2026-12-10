import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import App from "./App";
import { DataProvider } from "./state/data";
import { reloadForNewVersion } from "./lib/recover";

// After a new deploy, a tab still running the old version can ask for code files
// that no longer exist. Reload to pick up the new version; if that is not allowed
// any more, the error reaches the page's error boundary, which explains it.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadForNewVersion()) event.preventDefault();
});

// The page's loader (app/asset-host.ts) may start this site's copy of the code when the Pages
// copy is slow; if both arrive, only the first one runs the app.
const boot = window as Window & { __fairReviewerStarted?: boolean };
if (!boot.__fairReviewerStarted) {
  boot.__fairReviewerStarted = true;
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <DataProvider>
        <App />
      </DataProvider>
    </StrictMode>,
  );
}
