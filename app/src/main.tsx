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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DataProvider>
      <App />
    </DataProvider>
  </StrictMode>,
);
