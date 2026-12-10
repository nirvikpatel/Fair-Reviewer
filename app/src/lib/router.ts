import { useEffect, useState } from "react";

export type Route = { page: string; arg: string | null; query: URLSearchParams };

function parse(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path, qs] = raw.split("?");
  const [page, ...rest] = (path || "overview").split("/");
  return { page: page || "overview", arg: rest.length ? decodeURIComponent(rest.join("/")) : null, query: new URLSearchParams(qs || "") };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      document.getElementById("main")?.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function href(page: string, arg?: string | null, query?: Record<string, string>): string {
  const qs = query ? `?${new URLSearchParams(query).toString()}` : "";
  return `#/${page}${arg ? `/${encodeURIComponent(arg)}` : ""}${qs}`;
}

export function go(page: string, arg?: string | null, query?: Record<string, string>) {
  window.location.hash = href(page, arg, query);
}
