import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { BookOpen, LayoutGrid, ListChecks, Menu, MessageSquare, Orbit, ScrollText, ShieldAlert, Terminal, X } from "lucide-react";
import { useData } from "../state/data";
import { href } from "../lib/router";
import { Logo } from "../components/Logo";
import { GithubIcon } from "../components/GithubIcon";
import { Button, cx, Spinner } from "../components/ui";
import { LINKS } from "../content/facts";
import { LoadingScreen } from "./LoadingScreen";

const Overview = lazy(() => import("./Overview"));
const Conflicts = lazy(() => import("./Conflicts"));
const Assign = lazy(() => import("./Assign"));
const RingPage = lazy(() => import("./Ring"));
const Ask = lazy(() => import("./Ask"));
const Query = lazy(() => import("./Query"));
const Audit = lazy(() => import("./Audit"));

const MAIN: { page: string; label: string; icon: ReactNode }[] = [
  { page: "overview", label: "Overview", icon: <LayoutGrid size={16} /> },
  { page: "conflicts", label: "Conflicts", icon: <ShieldAlert size={16} /> },
  { page: "assign", label: "Assignment", icon: <ListChecks size={16} /> },
  { page: "ring", label: "Ring alert", icon: <Orbit size={16} /> },
  { page: "ask", label: "Ask the graph", icon: <MessageSquare size={16} /> },
];
const TOOLS: { page: string; label: string; icon: ReactNode }[] = [
  { page: "query", label: "Cypher console", icon: <Terminal size={16} /> },
  { page: "audit", label: "Audit log", icon: <ScrollText size={16} /> },
];

function NavLink({ page, label, icon, active, badge, onClick }: { page: string; label: string; icon: ReactNode; active: boolean; badge?: ReactNode; onClick?: () => void }) {
  return (
    <a
      href={href(page)}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
        active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <span className={active ? "text-foreground" : ""}>{icon}</span>
      {label}
      {badge && <span className="ml-auto">{badge}</span>}
    </a>
  );
}

function Page({ page, arg, query }: { page: string; arg: string | null; query: URLSearchParams }) {
  switch (page) {
    case "conflicts":
      return <Conflicts arg={arg} query={query} />;
    case "assign":
      return <Assign arg={arg} />;
    case "ring":
      return <RingPage />;
    case "ask":
      return <Ask query={query} />;
    case "query":
      return <Query />;
    case "audit":
      return <Audit />;
    default:
      return <Overview />;
  }
}

export default function Shell({ page, arg, query }: { page: string; arg: string | null; query: URLSearchParams }) {
  const data = useData();
  const [open, setOpen] = useState(false);
  const { start } = data;
  useEffect(() => {
    start();
  }, [start]);

  if (data.status !== "ready") return <LoadingScreen />;
  const info = data.info!;
  const rings = data.analysis!.rings.length;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Logo href="/" />
      </div>
      <nav className="flex flex-col gap-0.5 px-3 pt-2" aria-label="Dashboard">
        {MAIN.map((n) => (
          <NavLink
            key={n.page}
            {...n}
            active={page === n.page}
            onClick={() => setOpen(false)}
            badge={n.page === "ring" && rings ? <span className="rounded bg-loop-soft px-1.5 text-xs font-medium text-loop">{rings}</span> : undefined}
          />
        ))}
        <div className="mt-5 mb-1 px-2.5 text-xs font-medium text-muted-foreground">Tools</div>
        {TOOLS.map((n) => (
          <NavLink key={n.page} {...n} active={page === n.page} onClick={() => setOpen(false)} />
        ))}
        <div className="mt-5 mb-1 px-2.5 text-xs font-medium text-muted-foreground">About</div>
        <a href="/judges" className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent/60 hover:text-foreground">
          <BookOpen size={16} /> For judges
        </a>
        <a href={LINKS.repo} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent/60 hover:text-foreground">
          <GithubIcon size={15} /> Source code
        </a>
      </nav>
      <div className="mt-auto border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-clean" /> Graph loaded in this tab
        </div>
        {info.nodes.toLocaleString()} nodes · {info.relationships.toLocaleString()} relationships
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-subtle">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r bg-background lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-black/30" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r bg-background">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur md:px-8">
          <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            {open ? <X size={16} /> : <Menu size={16} />}
          </Button>
          <div className="min-w-0 text-sm">
            <span className="font-medium">{info.meta.conference.name}</span>
            <span className="text-muted-foreground"> · demo program committee</span>
          </div>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {data.busy && (
              <span className="flex items-center gap-2 text-muted-foreground">
                <Spinner size={13} /> Updating
              </span>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 md:px-8">
          <Suspense fallback={<div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner size={14} /> Loading</div>}>
            <Page page={page} arg={arg} query={query} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
