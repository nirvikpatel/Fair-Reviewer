import { useEffect, useState } from "react";

/**
 * A tiny History-API router.
 *   /                      landing page
 *   /judges                the judge's brief
 *   /app/<page>/<arg>      the dashboard
 * Same-origin <a href="/..."> clicks are handled client-side, so plain links work everywhere.
 */
export type Route = { area: "landing" | "judges" | "app"; page: string; arg: string | null; query: URLSearchParams };

function parse(): Route {
  const { pathname, search } = window.location;
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const query = new URLSearchParams(search);
  if (parts[0] === "judges") return { area: "judges", page: "judges", arg: null, query };
  // /app opens on the Overview (also /app/overview); Ask the graph is /app/ask.
  if (parts[0] === "app") {
    const page = !parts[1] || parts[1] === "home" ? "overview" : parts[1];
    return { area: "app", page, arg: parts.length > 2 ? parts.slice(2).join("/") : null, query };
  }
  return { area: "landing", page: "landing", arg: null, query };
}

const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((l) => l());
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const url = new URL(to, window.location.origin);
  if (url.origin !== window.location.origin) {
    window.location.href = to;
    return;
  }
  const same = url.pathname === window.location.pathname && url.search === window.location.search;
  if (opts.replace) window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  else window.history.pushState(null, "", url.pathname + url.search + url.hash);
  if (url.hash) {
    requestAnimationFrame(() => document.getElementById(url.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }));
  } else if (!same) {
    window.scrollTo({ top: 0 });
  }
  notify();
}

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  window.addEventListener("popstate", notify);
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement | null)?.closest?.("a");
    if (!a || a.target || a.hasAttribute("download")) return;
    const raw = a.getAttribute("href");
    if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return;
    if (/\.(json|png|svg|wasm|rl|csv)$/i.test(raw.split("?")[0])) return;
    e.preventDefault();
    navigate(raw);
  });
}

export function useRoute(): Route {
  install();
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  return route;
}

/** Link to a dashboard page: href("conflicts", key) -> /app/conflicts/<key>. */
export function href(page: string, arg?: string | null, query?: Record<string, string>): string {
  const qs = query ? `?${new URLSearchParams(query).toString()}` : "";
  if (page === "home" || page === "overview") return `/app${qs}`;
  if (page === "ask") return `/app/ask${qs}`;
  return `/app/${page}${arg ? `/${encodeURIComponent(arg)}` : ""}${qs}`;
}

export function go(page: string, arg?: string | null, query?: Record<string, string>) {
  navigate(href(page, arg, query));
}
