import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import App from "./App";
import { DataProvider } from "./state/data";

// After a new deploy, a tab still running the old version can ask for code files
// that no longer exist. Reload once to pick up the new version (at most once a minute).
window.addEventListener("vite:preloadError", (event) => {
  const key = "fair-reviewer.reloaded-at";
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem(key, String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DataProvider>
      <App />
    </DataProvider>
  </StrictMode>,
);
