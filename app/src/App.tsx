import { lazy, Suspense, type ReactNode } from "react";
import {
  BookOpen, Bot, Code2, Cpu, LayoutDashboard, Orbit, ScrollText, ShieldAlert, Terminal, UserCheck,
} from "lucide-react";
import { useData } from "./state/data";
import { href, useRoute } from "./lib/router";
import { cx, Spinner } from "./components/ui";
import { Logo } from "./components/Logo";
import { LoadingScreen } from "./components/LoadingScreen";

const Overview = lazy(() => import("./pages/Overview"));
const Conflicts = lazy(() => import("./pages/Conflicts"));
const Assign = lazy(() => import("./pages/Assign"));
const RingPage = lazy(() => import("./pages/Ring"));
const Ask = lazy(() => import("./pages/Ask"));
const Explore = lazy(() => import("./pages/Explore"));
const Audit = lazy(() => import("./pages/Audit"));
const About = lazy(() => import("./pages/About"));

const NAV: { page: string; label: string; icon: ReactNode; hint: string }[] = [
  { page: "overview", label: "Overview", icon: <LayoutDashboard size={17} />, hint: "The story in one screen" },
  { page: "conflicts", label: "Conflicts", icon: <ShieldAlert size={17} />, hint: "Every reviewer-paper conflict, with proof" },
  { page: "assign", label: "Fair assignment", icon: <UserCheck size={17} />, hint: "Best reviewers with no conflicts" },
  { page: "ring", label: "Ring alert", icon: <Orbit size={17} />, hint: "Reviewers favouring each other in a cycle" },
  { page: "ask", label: "Ask the graph", icon: <Bot size={17} />, hint: "AI that can only cite real links" },
  { page: "explore", label: "Cypher console", icon: <Terminal size={17} />, hint: "Run the app's queries yourself" },
  { page: "audit", label: "Audit log", icon: <ScrollText size={17} />, hint: "Every decision, stored in the graph" },
  { page: "about", label: "How it works", icon: <BookOpen size={17} />, hint: "Data, model and limits" },
];

function Page({ page, arg }: { page: string; arg: string | null }) {
  switch (page) {
    case "conflicts":
      return <Conflicts arg={arg} />;
    case "assign":
      return <Assign arg={arg} />;
    case "ring":
      return <RingPage />;
    case "ask":
      return <Ask />;
    case "explore":
      return <Explore />;
    case "audit":
      return <Audit />;
    case "about":
      return <About />;
    default:
      return <Overview />;
  }
}

export default function App() {
  const data = useData();
  const route = useRoute();

  if (data.status !== "ready") return <LoadingScreen />;

  const info = data.info!;
  return (
    <div className="flex h-full">
      <aside className="hidden w-[250px] shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/70 px-3 py-5 lg:flex">
        <a href={href("overview")} className="mb-6 flex items-center gap-2.5 px-2">
          <Logo />
          <div>
            <div className="text-[15px] font-semibold leading-tight text-white">Fair Reviewer</div>
            <div className="text-[11px] text-slate-400">built on Relate by Neo4j</div>
          </div>
        </a>
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {NAV.map((n) => {
            const active = route.page === n.page || (route.page === "" && n.page === "overview");
            return (
              <a
                key={n.page}
                href={href(n.page)}
                title={n.hint}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "group flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors",
                  active ? "bg-brand-500/15 text-white ring-1 ring-inset ring-brand-400/25" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
                )}
              >
                <span className={cx(active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300")}>{n.icon}</span>
                {n.label}
                {n.page === "ring" && data.analysis!.rings.length > 0 && (
                  <span className="ml-auto rounded-full bg-ring-500/20 px-1.5 text-[11px] font-semibold text-ring-300">{data.analysis!.rings.length}</span>
                )}
              </a>
            );
          })}
        </nav>
        <div className="mt-auto space-y-3 px-2 pt-6 text-[12px] text-slate-500">
          <div className="rounded-xl border border-white/[0.06] bg-ink-850/70 p-3">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-slate-300">
              <Cpu size={13} className="text-fair-400" /> Graph runs in this tab
            </div>
            Relate {info.engineVersion || ""} (WebAssembly) · {info.nodes.toLocaleString()} nodes ·{" "}
            {info.relationships.toLocaleString()} relationships · loaded in {(info.loadMs / 1000).toFixed(1)} s
          </div>
          <a className="flex items-center gap-1.5 hover:text-slate-300" href="https://github.com/nirvikpatel/Fair-Reviewer" target="_blank" rel="noreferrer">
            <Code2 size={13} /> Source on GitHub
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-white/[0.06] bg-ink-900/60 px-4 py-3 backdrop-blur md:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-medium text-white">
              {info.meta.conference.name} <span className="text-slate-500">· program committee</span>
            </div>
            <div className="truncate text-[12px] text-slate-500">
              A fictional conference built from real OpenAlex records on "{info.meta.topic.name}"
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {data.busy && (
              <span className="flex items-center gap-2 text-[12px] text-slate-400">
                <Spinner size={13} /> recomputing
              </span>
            )}
            <span className="hidden items-center gap-1.5 rounded-full border border-fair-400/25 bg-fair-500/10 px-2.5 py-1 text-[12px] text-fair-300 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-fair-400" /> Relate engine ready
            </span>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-white/[0.06] px-3 py-2 lg:hidden" aria-label="Main (mobile)">
          {NAV.map((n) => (
            <a key={n.page} href={href(n.page)} className={cx("flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px]", route.page === n.page ? "bg-brand-500/15 text-white" : "text-slate-400")}>
              {n.icon} {n.label}
            </a>
          ))}
        </nav>
        <main id="main" className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1240px] px-4 py-7 md:px-8">
            <Suspense fallback={<div className="flex items-center gap-2 text-slate-400"><Spinner /> Loading…</div>}>
              <Page page={route.page} arg={route.arg} />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
