import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BookOpen, CircleHelp, Database, FlaskConical, LayoutGrid, ListChecks, Menu, MessageSquare, Orbit, ScrollText, Settings, ShieldAlert, Terminal, X,
} from "lucide-react";
import { activeAi, aiLabel, setAiSettingsOpen, useAiSettings } from "../agent/settings";
import { AiSettingsDialog } from "./AiSettings";
import { useData, type Mode } from "../state/data";
import { href, navigate } from "../lib/router";
import { Logo } from "../components/Logo";
import { GithubIcon } from "../components/GithubIcon";
import { Button, cx, Spinner } from "../components/ui";
import { LINKS } from "../content/facts";
import { LoadingScreen } from "./LoadingScreen";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { DemoGuide, OwnGuide } from "./Guides";

const loadAsk = () => import("./Ask");
const loadOverview = () => import("./Overview");
const Overview = lazy(loadOverview);
const Conflicts = lazy(() => import("./Conflicts"));
const Assign = lazy(() => import("./Assign"));
const RingPage = lazy(() => import("./Ring"));
const Ask = lazy(loadAsk);
const Query = lazy(() => import("./Query"));
const Audit = lazy(() => import("./Audit"));
const Setup = lazy(() => import("./Setup"));
// Fetch the first pages' code while the graph loads, instead of after it.
let prefetched = false;
function prefetchPages() {
  if (prefetched) return;
  prefetched = true;
  void loadOverview().catch(() => undefined);
  void loadAsk().catch(() => undefined);
}

/** Pages with wide tables get more of the screen. */
const WIDE = new Set(["conflicts", "assign", "query", "audit"]);

const MAIN: { page: string; label: string; icon: ReactNode }[] = [
  { page: "overview", label: "Overview", icon: <LayoutGrid size={16} /> },
  { page: "ask", label: "Ask the graph", icon: <MessageSquare size={16} /> },
  { page: "conflicts", label: "Conflicts", icon: <ShieldAlert size={16} /> },
  { page: "assign", label: "Assignment", icon: <ListChecks size={16} /> },
  { page: "ring", label: "Ring alert", icon: <Orbit size={16} /> },
];
const TOOLS: { page: string; label: string; icon: ReactNode }[] = [
  { page: "query", label: "Cypher console", icon: <Terminal size={16} /> },
  { page: "audit", label: "Audit log", icon: <ScrollText size={16} /> },
];

const GUIDE_KEY = (m: Mode) => `fair-reviewer.guide.${m}.v1`;
const seen = (m: Mode) => {
  try {
    return Boolean(localStorage.getItem(GUIDE_KEY(m)));
  } catch {
    return true;
  }
};

function NavLink({ page, label, icon, active, badge, disabled, onClick }: {
  page: string; label: string; icon: ReactNode; active: boolean; badge?: ReactNode; disabled?: boolean; onClick?: () => void;
}) {
  const cls = cx(
    "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
    active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
    disabled && "pointer-events-none opacity-45",
  );
  if (disabled) {
    return (
      <span className={cls} aria-disabled="true" title="Build your committee first">
        {icon}
        {label}
      </span>
    );
  }
  return (
    <a href={href(page)} onClick={onClick} aria-current={active ? "page" : undefined} className={cls}>
      <span className={active ? "text-foreground" : ""}>{icon}</span>
      {label}
      {badge && <span className="ml-auto">{badge}</span>}
    </a>
  );
}

/** The one place to choose between the demo and your own data. */
function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const opts: { value: Mode; label: string; icon: ReactNode; title: string }[] = [
    { value: "demo", label: "Demo", icon: <FlaskConical size={14} />, title: "GraphLearn 2027: a demo academic conference on real publication records" },
    { value: "own", label: "Your committee", icon: <Database size={14} />, title: "Check your own conference, journal or grant committee" },
  ];
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Data">
      {opts.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={mode === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors",
            mode === o.value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Page({ page, arg, query, onGuide, sample }: { page: string; arg: string | null; query: URLSearchParams; onGuide: () => void; sample: number }) {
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
    case "setup":
      return <Setup onGuide={onGuide} sample={sample} />;
    default:
      return <Overview />;
  }
}

export default function Shell({ page, arg, query }: { page: string; arg: string | null; query: URLSearchParams }) {
  const data = useData();
  const { mode, setMode, start, restoreOwn, slots } = data;
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState<Mode | null>(null);
  const ai = useAiSettings();
  const [sample, setSample] = useState(0);

  useEffect(prefetchPages, []);
  // /app/setup always shows your own data.
  useEffect(() => {
    if (page === "setup" && mode !== "own") setMode("own");
  }, [page, mode, setMode]);
  // The graph engine starts only here, in the dashboard: the demo graph, or a committee saved in this browser.
  useEffect(() => {
    if (mode === "demo") start();
    else restoreOwn();
  }, [mode, start, restoreOwn]);
  // With no committee built yet, every page of "Your committee" is the setup page.
  useEffect(() => {
    if (mode === "own" && (slots.own.status === "empty" || slots.own.status === "error") && page !== "setup") navigate("/app/setup", { replace: true });
  }, [mode, slots.own.status, page]);
  // Explain each mode once, the first time it is shown.
  useEffect(() => {
    if (mode === "demo" && slots.demo.status !== "ready") return;
    if (!seen(mode)) setGuide(mode);
  }, [mode, slots.demo.status]);

  const closeGuide = useCallback(() => {
    setGuide((g) => {
      if (g) {
        try {
          localStorage.setItem(GUIDE_KEY(g), "1");
        } catch {
          /* private mode */
        }
      }
      return null;
    });
  }, []);

  const switchTo = (m: Mode) => {
    setOpen(false);
    if (m === mode) return;
    setMode(m);
    if (m === "demo" && page === "setup") navigate("/app");
  };

  const demoReady = slots.demo.status === "ready";
  if (mode === "demo" && !demoReady) return <LoadingScreen />;

  const slot = slots[mode];
  const ready = slot.status === "ready" && slot.info && slot.analysis;
  const info = slot.info;
  const rings = slot.analysis?.rings.length || 0;
  const ownName = slots.own.info?.meta.conference.name;

  let content: ReactNode;
  if (page === "setup") content = <Page page="setup" arg={null} query={query} onGuide={() => setGuide("own")} sample={sample} />;
  else if (ready) content = <Page key={`${mode}-${info?.meta.generatedAt}`} page={page} arg={arg} query={query} onGuide={() => setGuide(mode)} sample={sample} />;
  else content = (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner size={14} /> {slot.step || "Opening your committee"}
    </div>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Logo href="/" tagline="stacked" />
      </div>
      <nav className="flex flex-col gap-0.5 px-3 pt-2" aria-label="Dashboard">
        {MAIN.map((n) => (
          <NavLink
            key={n.page}
            {...n}
            active={page === n.page}
            disabled={!ready}
            onClick={() => setOpen(false)}
            badge={n.page === "ring" && rings ? <span className="rounded bg-loop-soft px-1.5 text-xs font-medium text-loop">{rings}</span> : undefined}
          />
        ))}
        <div className="mb-1 mt-5 px-2.5 text-xs font-medium text-muted-foreground">Tools</div>
        {mode === "own" && <NavLink page="setup" label="Your files" icon={<Database size={16} />} active={page === "setup"} onClick={() => setOpen(false)} />}
        {TOOLS.map((n) => (
          <NavLink key={n.page} {...n} active={page === n.page} disabled={!ready} onClick={() => setOpen(false)} />
        ))}
        <div className="mb-1 mt-5 px-2.5 text-xs font-medium text-muted-foreground">About</div>
        <a href="/judges" className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent/60 hover:text-foreground">
          <BookOpen size={16} /> For judges
        </a>
        <a href={LINKS.repo} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent/60 hover:text-foreground">
          <GithubIcon size={15} /> Source code
        </a>
      </nav>
      <div className="mt-auto border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        {ready && info ? (
          <>
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-clean" /> {mode === "demo" ? "Demo graph loaded in this tab" : "Your graph, in this browser only"}
            </div>
            {info.nodes.toLocaleString()} nodes · {info.relationships.toLocaleString()} relationships
          </>
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground" /> No committee loaded yet
          </div>
        )}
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
          <Button variant="ghost" size="sm" className="!px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            {open ? <X size={16} /> : <Menu size={16} />}
          </Button>
          <ModeSwitch mode={mode} onChange={switchTo} />
          <div className="hidden min-w-0 truncate text-sm md:block">
            {mode === "demo" ? (
              <>
                <span className="font-medium">{slots.demo.info?.meta.conference.name}</span>
                <span className="text-muted-foreground"> · demo academic conference on real publication records</span>
              </>
            ) : slots.own.status === "ready" ? (
              <>
                <span className="font-medium">{ownName}</span>
                <span className="text-muted-foreground"> · your committee, with publications from OpenAlex</span>
              </>
            ) : (
              <span className="text-muted-foreground">Check your own conference, journal or grant committee</span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2 text-sm">
            {data.busy && (
              <span className="hidden items-center gap-2 text-muted-foreground sm:flex">
                <Spinner size={13} /> Updating results
              </span>
            )}
            <Button variant="ghost" size="sm" onClick={() => setGuide(mode)} aria-label={mode === "demo" ? "About this demo" : "How to use your own data"}>
              <CircleHelp size={15} /> <span className="hidden sm:inline">Guide</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAiSettingsOpen(true)} aria-label="Settings" title={`Ask the graph uses ${aiLabel(ai)}`}>
              <Settings size={15} /> <span className="hidden sm:inline">Settings</span>
              {activeAi(ai).provider !== "cloudflare" && <span className="h-1.5 w-1.5 rounded-full bg-clean" aria-hidden />}
            </Button>
          </div>
        </header>
        {mode === "demo" && (
          <div className="border-b bg-subtle px-4 py-2 text-[12.5px] leading-snug text-muted-foreground md:px-8" role="note">
            <span className="font-medium text-foreground">Demo data.</span> Researchers, papers and co-authorships are real (OpenAlex). The conference, bids, review scores and
            reported conflicts are simulated, and the ring is made of fictional people. A flag here alleges no misconduct.{" "}
            <a href="/judges#data" className="whitespace-nowrap font-medium text-foreground underline-offset-4 hover:underline">About this data</a>
          </div>
        )}
        <main className={cx("mx-auto px-4 py-8 md:px-8", WIDE.has(page) ? "max-w-[1440px]" : "max-w-6xl")}>
          <ErrorBoundary compact key={`${mode}-${page}`}>
            <Suspense fallback={<div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner size={14} /> Loading</div>}>
              {content}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <DemoGuide
        open={guide === "demo"}
        onClose={closeGuide}
        onUseOwn={() => {
          closeGuide();
          switchTo("own");
        }}
      />
      <OwnGuide
        open={guide === "own"}
        onClose={closeGuide}
        onSample={
          slots.own.status !== "ready"
            ? () => {
                closeGuide();
                if (page !== "setup") navigate("/app/setup");
                setSample((n) => n + 1);
              }
            : undefined
        }
      />
      <AiSettingsDialog />
    </div>
  );
}
