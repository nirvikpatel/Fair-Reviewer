import { m } from "motion/react";
import { TriangleAlert } from "lucide-react";
import { useData } from "../state/data";
import { Logo } from "../components/Logo";
import { LinkButton, buttonClass } from "../components/ui";

export function LoadingScreen() {
  const { step, pct, error, status } = useData();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <Logo />
        {status === "error" ? (
          <div className="mt-8">
            <div className="flex items-center gap-2 font-medium text-conflict">
              <TriangleAlert size={16} /> The graph could not load
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Reloading usually fixes it, for example after the site was updated while this page was open. Fair Reviewer needs a recent browser with WebAssembly and Web Workers.
            </p>
            <div className="mt-4 flex gap-2">
              <button className={buttonClass("primary", "md")} onClick={() => window.location.reload()}>Reload</button>
              <LinkButton href="/">Home page</LinkButton>
            </div>
          </div>
        ) : (
          <div className="mt-8">
            <div className="text-[15px] font-medium">Loading the graph in your browser</div>
            <p className="mt-1 text-sm text-muted-foreground">Relate is starting as WebAssembly and loading real publication records. The first visit downloads the engine (about 3.3 MB); after that it opens from your browser's cache in a few seconds.</p>
            <div className="mt-6 h-1 overflow-hidden rounded-full bg-muted">
              <m.div className="h-full rounded-full bg-foreground" animate={{ width: `${Math.max(4, pct)}%` }} transition={{ duration: 0.3 }} />
            </div>
            <div className="mt-3 flex justify-between font-mono text-xs text-muted-foreground">
              <span className="truncate pr-4">{step}</span>
              <span>{Math.round(pct)}%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
